import { getTranslation } from '@/domain/i18n';
import type { PageItemState } from '@/domain/types';
import {
  computePageLayout,
  computeWebtoonContainerWidthCss,
  getCurrentMiddleFromScroller,
  restoreScrollerToMiddle,
  syncHostWindowToMiddle
} from '@/services/scroll-geometry';
import type { ViewerStore } from '@/services/store';
import viewerCss from '@/styles/viewer.css?inline';
import {
  SVG_ARROW_LEFT,
  SVG_ARROW_RIGHT,
  SVG_CLOSE,
  SVG_DOWNLOAD,
  SVG_ERROR_CIRCLE,
  SVG_FULLSCREEN,
  SVG_SETTINGS
} from './icons';
import { SettingsModalView } from './settings-modal';
import { ViewerToastManager } from './toast';

export interface ViewerDomHandlers {
  onToggleImmersive: () => void;
  onExitImmersive: () => void;
  onDownload: () => void;
  onRetryPage: (index: number) => void;
  onScrollMiddleChange?: (middle: number) => void;
}

interface PageDomRefs {
  slotEl: HTMLElement;
  imgEl: HTMLImageElement;
  spinnerEl: HTMLElement | null;
  errorEl: HTMLElement | null;
}

export class ViewerDom {
  readonly hostEl: HTMLElement;
  readonly shadowRoot: ShadowRoot;
  readonly rootEl: HTMLElement;
  readonly scrollerEl: HTMLElement;
  readonly pagesEl: HTMLElement;
  readonly toast: ViewerToastManager;
  readonly settingsModal: SettingsModalView;

  private readonly centerStatusEl: HTMLElement;
  private readonly pcControlsEl: HTMLElement;
  private readonly pcFullscreenBtn: HTMLButtonElement;
  private readonly mobileBarEl: HTMLElement;
  private readonly mobileModeBtn: HTMLButtonElement;
  private readonly leftSeriesBtn: HTMLButtonElement;
  private readonly rightSeriesBtn: HTMLButtonElement;
  private readonly bodyLockStyleEl: HTMLStyleElement;

  private pageRefs: PageDomRefs[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private scrollSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private lastScrollSyncAt = 0;

  constructor(
    private readonly store: ViewerStore,
    private readonly handlers: ViewerDomHandlers
  ) {
    this.bodyLockStyleEl = document.createElement('style');
    this.bodyLockStyleEl.id = 'toki-viewer-body-lock';
    this.bodyLockStyleEl.textContent = 'html, body { overflow: hidden !important; }';

    this.hostEl = document.createElement('div');
    this.hostEl.id = 'toki-viewer-shadow-host';
    this.shadowRoot = this.hostEl.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = viewerCss;
    this.shadowRoot.appendChild(styleEl);

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'vcv-root';

    this.scrollerEl = document.createElement('div');
    this.scrollerEl.className = 'vcv-scroller is-page-mode';
    this.scrollerEl.tabIndex = 0;

    this.pagesEl = document.createElement('div');
    this.pagesEl.className = 'vcv-pages';
    this.scrollerEl.appendChild(this.pagesEl);

    this.centerStatusEl = document.createElement('div');
    this.centerStatusEl.className = 'vcv-center-status';
    this.centerStatusEl.style.display = 'none';

    // Desktop Left-Bottom Controls + Right-Bottom Fullscreen
    this.pcControlsEl = document.createElement('div');
    this.pcControlsEl.className = 'vcv-pc-left-bottom';

    const pcSettingsBtn = document.createElement('button');
    pcSettingsBtn.type = 'button';
    pcSettingsBtn.className = 'vcv-icon-btn';
    pcSettingsBtn.innerHTML = SVG_SETTINGS;
    pcSettingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.store.setSettingsOpen(!this.store.getIsSettingsOpen());
    });

    const pcDownloadBtn = document.createElement('button');
    pcDownloadBtn.type = 'button';
    pcDownloadBtn.className = 'vcv-icon-btn';
    pcDownloadBtn.innerHTML = SVG_DOWNLOAD;
    pcDownloadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.onDownload();
    });

    this.pcControlsEl.append(pcSettingsBtn, pcDownloadBtn);

    this.pcFullscreenBtn = document.createElement('button');
    this.pcFullscreenBtn.type = 'button';
    this.pcFullscreenBtn.className = 'vcv-icon-btn vcv-pc-fullscreen-btn';
    this.pcFullscreenBtn.innerHTML = SVG_FULLSCREEN;
    this.pcFullscreenBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.onToggleImmersive();
    });

    // Mobile Bottom Bar
    this.mobileBarEl = document.createElement('div');
    this.mobileBarEl.className = 'vcv-mobile-bar';

    const mobCloseBtn = document.createElement('button');
    mobCloseBtn.type = 'button';
    mobCloseBtn.className = 'vcv-mobile-action-btn';
    mobCloseBtn.innerHTML = SVG_CLOSE;
    mobCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.onExitImmersive();
    });

    const mobSettingsBtn = document.createElement('button');
    mobSettingsBtn.type = 'button';
    mobSettingsBtn.className = 'vcv-mobile-action-btn';
    mobSettingsBtn.innerHTML = SVG_SETTINGS;
    mobSettingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.store.setSettingsOpen(true);
    });

    const mobDownloadBtn = document.createElement('button');
    mobDownloadBtn.type = 'button';
    mobDownloadBtn.className = 'vcv-mobile-action-btn';
    mobDownloadBtn.innerHTML = SVG_DOWNLOAD;
    mobDownloadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.onDownload();
    });

    this.mobileModeBtn = document.createElement('button');
    this.mobileModeBtn.type = 'button';
    this.mobileModeBtn.className = 'vcv-mobile-action-btn';
    this.mobileModeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const prefs = this.store.getPreferences();
      if (prefs.webtoonMode) {
        const nextAuto = !prefs.webtoonAutoScroll;
        this.store.setPreference('webtoonAutoScroll', nextAuto);
        this.toast.show(`Auto Scroll: ${nextAuto ? 'ON' : 'OFF'}`, 'info', 600);
      } else {
        const nextSingle = !this.store.getEffectiveForceSinglePage();
        const savedMiddle = this.store.getScrollMiddle();
        this.store.setPreference('forceSinglePage', nextSingle);
        requestAnimationFrame(() => {
          restoreScrollerToMiddle(this.scrollerEl, savedMiddle);
        });
      }
    });

    this.mobileBarEl.append(mobCloseBtn, mobSettingsBtn, mobDownloadBtn, this.mobileModeBtn);

    // Left / Right Series Buttons
    this.leftSeriesBtn = document.createElement('button');
    this.leftSeriesBtn.type = 'button';
    this.leftSeriesBtn.className = 'vcv-side-btn is-left is-desktop';
    this.leftSeriesBtn.innerHTML = SVG_ARROW_LEFT;
    this.leftSeriesBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nav = this.store.getSeriesNav();
      if (nav.hasPrevious && nav.onPrevious) {
        this.store.setMobileMenuOpen(false);
        nav.onPrevious();
      }
    });
    this.leftSeriesBtn.addEventListener('wheel', (e) => {
      this.scrollerEl.scrollBy({ top: e.deltaY });
    });

    this.rightSeriesBtn = document.createElement('button');
    this.rightSeriesBtn.type = 'button';
    this.rightSeriesBtn.className = 'vcv-side-btn is-right is-desktop';
    this.rightSeriesBtn.innerHTML = SVG_ARROW_RIGHT;
    this.rightSeriesBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nav = this.store.getSeriesNav();
      if (nav.hasNext && nav.onNext) {
        this.store.setMobileMenuOpen(false);
        nav.onNext();
      }
    });
    this.rightSeriesBtn.addEventListener('wheel', (e) => {
      this.scrollerEl.scrollBy({ top: e.deltaY });
    });

    this.rootEl.append(
      this.scrollerEl,
      this.leftSeriesBtn,
      this.rightSeriesBtn,
      this.centerStatusEl,
      this.pcControlsEl,
      this.pcFullscreenBtn,
      this.mobileBarEl
    );

    this.toast = new ViewerToastManager(this.rootEl);
    this.settingsModal = new SettingsModalView(this.rootEl, this.store, () => {
      this.focusScroller();
    });

    this.shadowRoot.appendChild(this.rootEl);
    this.ensureMounted();

    this.bindStoreSubscriptions();
    this.setupScrollAndResizeTracking();
    this.syncAllVisuals();
  }

  ensureMounted(): void {
    if (!this.hostEl.isConnected && document.body) {
      document.body.prepend(this.hostEl);
    }
  }

  focusScroller(): void {
    if (this.store.getIsImmersive()) {
      this.scrollerEl.focus({ preventScroll: true });
    }
  }

  private bindStoreSubscriptions(): void {
    this.store.subscribe('mode', () => this.syncModeVisuals());
    this.store.subscribe('status', () => this.syncStatusVisuals());
    this.store.subscribe('preferences', (changedKey) => {
      const savedMiddle = this.store.getScrollMiddle();
      this.syncPreferencesVisuals();
      this.updateAllPageLayouts();
      if (
        changedKey === 'singlePageCount' ||
        changedKey === 'forceSinglePage' ||
        changedKey === 'webtoonMode' ||
        changedKey === 'webtoonWidth'
      ) {
        requestAnimationFrame(() => {
          restoreScrollerToMiddle(this.scrollerEl, savedMiddle);
        });
      }
    });
    this.store.subscribe('pages', () => this.rebuildPagesDom());
    this.store.subscribe('page-item', (idx) => {
      if (typeof idx === 'number') {
        this.updateSinglePageDom(idx);
      }
    });
    this.store.subscribe('series', () => this.syncSeriesButtons());
    this.store.subscribe('overlay', () => this.syncOverlayVisuals());
  }

  private setupScrollAndResizeTracking(): void {
    this.scrollerEl.addEventListener(
      'scroll',
      () => {
        if (!this.store.getIsImmersive()) return;
        const now = Date.now();
        if (now - this.lastScrollSyncAt >= 100) {
          this.lastScrollSyncAt = now;
          this.recordAndSyncScroll();
        }
        if (this.scrollSyncTimer) clearTimeout(this.scrollSyncTimer);
        this.scrollSyncTimer = setTimeout(() => {
          this.lastScrollSyncAt = Date.now();
          this.recordAndSyncScroll();
          this.scrollSyncTimer = null;
        }, 120);
      },
      { passive: true }
    );

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.store.getIsImmersive()) return;
        const rect = this.scrollerEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const changed = this.store.setViewportSize(rect.width, rect.height);
          if (changed) {
            const savedMiddle = this.store.getScrollMiddle();
            this.updateAllPageLayouts();
            restoreScrollerToMiddle(this.scrollerEl, savedMiddle);
          }
        }
      });
      this.resizeObserver.observe(this.scrollerEl);
    }
  }

  private recordAndSyncScroll(): void {
    const middle = getCurrentMiddleFromScroller(this.scrollerEl, this.store.getScrollMiddle());
    if (middle === null) return;
    this.store.setScrollMiddle(middle);
    this.handlers.onScrollMiddleChange?.(middle);
    if (this.store.getEffectiveUIMode() === 'desktop') {
      syncHostWindowToMiddle(middle, this.store.getPages().length);
    }
  }

  private syncAllVisuals(): void {
    this.syncModeVisuals();
    this.syncPreferencesVisuals();
    this.syncStatusVisuals();
    this.syncSeriesButtons();
    this.syncOverlayVisuals();
  }

  private syncModeVisuals(): void {
    this.ensureMounted();
    const isImmersive = this.store.getIsImmersive();
    const mode = this.store.getViewerMode();

    this.hostEl.classList.toggle('is-active', isImmersive);
    if (mode === 'window') {
      if (!this.bodyLockStyleEl.isConnected) {
        document.head.appendChild(this.bodyLockStyleEl);
      }
    } else {
      this.bodyLockStyleEl.remove();
    }

    if (isImmersive) {
      requestAnimationFrame(() => {
        const rect = this.scrollerEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          this.store.setViewportSize(rect.width, rect.height);
          this.updateAllPageLayouts();
        }
      });
    }
  }

  private syncPreferencesVisuals(): void {
    const prefs = this.store.getPreferences();
    const uiMode = this.store.getEffectiveUIMode();

    this.rootEl.style.backgroundColor = prefs.backgroundColor;
    this.scrollerEl.classList.toggle('is-webtoon-mode', prefs.webtoonMode);
    this.scrollerEl.classList.toggle('is-page-mode', !prefs.webtoonMode);

    this.pagesEl.classList.toggle('is-webtoon', prefs.webtoonMode);
    this.pagesEl.classList.toggle('is-ltr', prefs.pageDirection === 'leftToRight' || prefs.webtoonMode);

    if (prefs.webtoonMode) {
      const widthCss = computeWebtoonContainerWidthCss(prefs.webtoonWidth, uiMode);
      this.pagesEl.style.setProperty('--webtoon-width', widthCss);
    } else {
      this.pagesEl.style.removeProperty('--webtoon-width');
    }

    this.syncOverlayVisuals();
    this.syncSeriesButtons();
  }

  private syncStatusVisuals(): void {
    const status = this.store.getStatus();
    const customMsg = this.store.getStatusMessage();
    const strings = getTranslation();

    if (status === 'loading') {
      this.centerStatusEl.style.display = 'block';
      this.centerStatusEl.textContent = customMsg || strings.loading;
    } else if (status === 'error') {
      this.centerStatusEl.style.display = 'block';
      this.centerStatusEl.textContent = customMsg || strings.failedToLoadImage;
    } else {
      this.centerStatusEl.style.display = 'none';
    }

    this.syncOverlayVisuals();
  }

  private syncOverlayVisuals(): void {
    const uiMode = this.store.getEffectiveUIMode();
    const status = this.store.getStatus();
    const prefs = this.store.getPreferences();
    const isMobileMenuOpen = this.store.getIsMobileMenuOpen();
    const forceSinglePage = this.store.getEffectiveForceSinglePage();

    if (uiMode === 'desktop') {
      this.pcControlsEl.style.display = status === 'complete' ? 'flex' : 'none';
      this.pcFullscreenBtn.style.display = 'flex';
      this.mobileBarEl.style.display = 'none';
      this.mobileBarEl.classList.remove('is-open');
    } else {
      this.pcControlsEl.style.display = 'none';
      this.pcFullscreenBtn.style.display = 'none';
      this.mobileBarEl.style.display = 'flex';
      this.mobileBarEl.classList.toggle('is-open', isMobileMenuOpen);

      if (prefs.webtoonMode) {
        this.mobileModeBtn.textContent = 'AUTO';
        this.mobileModeBtn.classList.toggle('is-active', prefs.webtoonAutoScroll);
      } else {
        this.mobileModeBtn.textContent = forceSinglePage ? '1P' : '2P';
        this.mobileModeBtn.classList.toggle('is-active', forceSinglePage);
      }
    }

    this.syncSeriesButtons();
  }

  private syncSeriesButtons(): void {
    const nav = this.store.getSeriesNav();
    const uiMode = this.store.getEffectiveUIMode();
    const isMobileMenuOpen = this.store.getIsMobileMenuOpen();

    const visibleForMode = uiMode === 'desktop' || (uiMode === 'mobile' && isMobileMenuOpen);

    this.leftSeriesBtn.className = `vcv-side-btn is-left ${uiMode === 'mobile' ? 'is-mobile' : 'is-desktop'}`;
    this.rightSeriesBtn.className = `vcv-side-btn is-right ${uiMode === 'mobile' ? 'is-mobile' : 'is-desktop'}`;

    this.leftSeriesBtn.style.display = visibleForMode && nav.onPrevious ? 'flex' : 'none';
    this.rightSeriesBtn.style.display = visibleForMode && nav.onNext ? 'flex' : 'none';

    this.leftSeriesBtn.disabled = !nav.hasPrevious;
    this.rightSeriesBtn.disabled = !nav.hasNext;
  }

  private rebuildPagesDom(): void {
    const pages = this.store.getPages();
    this.pagesEl.innerHTML = '';
    this.pageRefs = [];

    const frag = document.createDocumentFragment();
    for (const page of pages) {
      const slotEl = document.createElement('div');
      slotEl.className = 'vcv-page';

      const imgEl = document.createElement('img');
      imgEl.alt = `page ${page.index + 1}`;
      imgEl.draggable = false;
      imgEl.decoding = 'async';
      imgEl.loading = 'eager';
      imgEl.className = 'is-hidden';

      const spinnerEl = this.createSpinnerEl();
      slotEl.append(spinnerEl, imgEl);
      frag.appendChild(slotEl);

      this.pageRefs.push({
        slotEl,
        imgEl,
        spinnerEl,
        errorEl: null
      });
      this.applyPageLayoutAndStatus(page.index);
    }

    this.pagesEl.appendChild(frag);
  }

  private updateSinglePageDom(index: number): void {
    this.applyPageLayoutAndStatus(index);
  }

  private updateAllPageLayouts(): void {
    const pages = this.store.getPages();
    for (let i = 0; i < pages.length; i++) {
      this.applyPageLayoutAndStatus(i);
    }
  }

  private applyPageLayoutAndStatus(index: number): void {
    const ref = this.pageRefs[index];
    const page = this.store.getPages()[index];
    if (!ref || !page) return;

    const prefs = this.store.getPreferences();
    const forceSinglePage = this.store.getEffectiveForceSinglePage();
    const { width: vw, height: vh } = this.store.getViewportSize();

    const layout = computePageLayout({
      page,
      prefs,
      forceSinglePage,
      viewportWidth: vw,
      viewportHeight: vh
    });

    ref.slotEl.classList.toggle('is-webtoon', prefs.webtoonMode);
    ref.slotEl.classList.toggle('is-full-width', layout.fullWidth);
    ref.slotEl.style.height = layout.heightCss;
    ref.slotEl.style.minHeight = layout.minHeightCss;
    ref.slotEl.style.aspectRatio = layout.aspectRatioCss;

    ref.imgEl.classList.toggle('is-original', layout.shouldBeOriginalSize && !prefs.webtoonMode);

    if (page.status === 'complete') {
      ref.spinnerEl?.remove();
      ref.spinnerEl = null;
      ref.errorEl?.remove();
      ref.errorEl = null;

      if (ref.imgEl.getAttribute('src') !== page.url) {
        ref.imgEl.src = page.url;
      }
      ref.imgEl.classList.remove('is-hidden');
    } else if (page.status === 'error') {
      ref.spinnerEl?.remove();
      ref.spinnerEl = null;
      ref.imgEl.classList.add('is-hidden');

      if (!ref.errorEl) {
        ref.errorEl = this.createErrorCardEl(page);
        ref.slotEl.appendChild(ref.errorEl);
      }
    } else {
      ref.errorEl?.remove();
      ref.errorEl = null;
      ref.imgEl.classList.add('is-hidden');

      if (!ref.spinnerEl) {
        ref.spinnerEl = this.createSpinnerEl();
        ref.slotEl.prepend(ref.spinnerEl);
      }
    }
  }

  private createSpinnerEl(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'vcv-spinner';
    el.innerHTML = '<span></span><span></span><span></span>';
    return el;
  }

  private createErrorCardEl(page: PageItemState): HTMLElement {
    const strings = getTranslation();
    const card = document.createElement('div');
    card.className = 'vcv-error-card';

    const iconWrap = document.createElement('div');
    iconWrap.innerHTML = SVG_ERROR_CIRCLE;

    const msg = document.createElement('div');
    msg.textContent = strings.failedToLoadImage;

    const urlText = document.createElement('div');
    urlText.className = 'vcv-error-url';
    urlText.textContent = page.triedUrls.join('\n');

    card.append(iconWrap, msg, urlText);
    card.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.onRetryPage(page.index);
    });
    return card;
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    if (this.scrollSyncTimer) clearTimeout(this.scrollSyncTimer);
    this.bodyLockStyleEl.remove();
    this.hostEl.remove();
  }
}
