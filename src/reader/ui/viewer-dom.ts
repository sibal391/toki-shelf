import { getTranslation } from '@/reader/domain/i18n';
import type { PageItemState } from '@/reader/domain/types';
import {
  computePageLayout,
  computeWebtoonContainerWidthCss,
  getCurrentMiddleFromScroller,
  restoreScrollerToMiddle
} from '@/reader/services/scroll-geometry';
import type { ViewerStore } from '@/reader/services/store';
import viewerCss from '@/reader/styles/viewer.css?inline';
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
  onVisible?: (indices: number[]) => void;
  onPresented?: (index: number) => boolean;
  onSave?: () => void;
  onJump?: (middle: number) => void;
  onRetryPage: (index: number) => void;
  onScrollMiddleChange?: (middle: number) => void;
}

interface PageDomRefs {
  key: string;
  source: string;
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

  private readonly saveButton = document.createElement('button');
  private readonly resumeButton = document.createElement('button');
  private readonly progress = document.createElement('input');
  private readonly pageLabel = document.createElement('output');
  private readonly strip = document.createElement('div');

  private readonly modeButton = document.createElement('button');
  private readonly original = document.createElement('button');
  private keyboardFocus = false;
  private hideTimer?: ReturnType<typeof setTimeout>;
  private presented = false;
  private provisional: boolean | 'unknown' = false;
  private presentationFrame = 0;
  private layoutFrame = 0;
  private pageRefs: PageDomRefs[] = [];
  private readonly visibleSlots = new Set<HTMLElement>();
  private visibilityObserver?: IntersectionObserver;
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

    // Desktop tools share the position strip.
    this.pcControlsEl = document.createElement('div');
    this.pcControlsEl.className = 'vcv-pc-tools';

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
        this.toast.show(nextAuto ? '자동스크롤 켬' : '자동스크롤 끔', 'info', 600);
      } else {
        const nextSingle = !this.store.getEffectiveForceSinglePage();
        this.store.setPreference('forceSinglePage', nextSingle);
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
      this.mobileBarEl
    );

    this.centerStatusEl.setAttribute('role', 'status');
    for (const [button, name] of [
      [pcSettingsBtn, '읽기 설정'], [mobSettingsBtn, '읽기 설정'], [mobCloseBtn, '리더 닫기'],
      [pcDownloadBtn, '회차 저장'], [mobDownloadBtn, '회차 저장'], [this.pcFullscreenBtn, '전체 화면 전환']
    ] as const) {
      button.setAttribute('aria-label', name);
      button.title = name;
    }
    this.strip.className = 'vcv-strip';
    this.progress.type = 'range';
    this.progress.min = '1';
    this.progress.setAttribute('aria-label', '페이지 이동');
    this.progress.oninput = () => {
      this.wakeTools();
      this.updatePositionLabel();
      this.handlers.onJump?.(Number(this.progress.value) - 0.5);
    };
    this.saveButton.type = 'button';
    this.saveButton.onclick = () => { this.wakeTools(); this.handlers.onSave?.(); };
    this.resumeButton.className = 'vcv-resume';
    this.resumeButton.type = 'button';
    this.resumeButton.hidden = true;
    const close = document.createElement('button');
    close.type = 'button';
    close.innerHTML = SVG_CLOSE;
    close.setAttribute('aria-label', '리더 닫기');
    close.title = '닫기 (Esc)';
    close.onclick = () => this.handlers.onExitImmersive();
    this.modeButton.type = this.original.type = 'button';
    this.modeButton.className = 'vcv-mode';
    this.modeButton.onclick = () => this.store.setPreference('webtoonMode', !this.store.getPreferences().webtoonMode);
    this.original.textContent = '원본 보기';
    this.original.onclick = () => this.handlers.onExitImmersive();
    this.leftSeriesBtn.setAttribute('aria-label', '이전화');
    this.rightSeriesBtn.setAttribute('aria-label', '다음화');
    this.strip.append(this.original, this.modeButton, this.saveButton, this.progress, this.pageLabel,
      this.pcControlsEl, this.pcFullscreenBtn, close);
    this.strip.setAttribute('role','group');
    this.strip.setAttribute('aria-label','읽기 도구');
    this.rootEl.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse') this.wakeTools();
    }, {passive:true});
    for (const name of ['pointerdown', 'pointerup', 'pointercancel']) {
      this.rootEl.addEventListener(name, () => {
        this.keyboardFocus = false;
        this.wakeTools();
      }, {passive:true});
    }
    this.rootEl.addEventListener('focusin', () => this.wakeTools());
    this.rootEl.addEventListener('focusout', () => this.wakeTools());
    this.rootEl.append(this.strip, this.resumeButton);
    this.scrollerEl.setAttribute('aria-label', '읽기 화면 · 모바일은 중앙을 눌러 메뉴 열기');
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

  prepareKeyboardInput(code: string): void {
    this.keyboardFocus = true;
    this.wakeTools();
    if (code !== 'Tab' || this.store.getIsSettingsOpen()) return;
    if (this.store.getEffectiveUIMode() === 'mobile') this.store.setMobileMenuOpen(true);

    // A tall page can intersect the scroller while its action is still offscreen.
    // Check the button itself just before the browser chooses the next tab stop.
    const viewport = this.scrollerEl.getBoundingClientRect();
    const slots = this.visibleSlots.size ? this.visibleSlots : this.pagesEl.children;
    for (const slot of slots) {
      const action = slot.querySelector('button');
      if (!action) continue;
      const rect = action.getBoundingClientRect();
      action.tabIndex = rect.width > 0 && rect.height > 0 &&
        rect.top >= viewport.top && rect.bottom <= viewport.bottom &&
        rect.left >= viewport.left && rect.right <= viewport.right ? 0 : -1;
    }
  }

  private wakeTools(): void {
    this.rootEl.classList.remove('is-reading');
    clearTimeout(this.hideTimer);
    if (!this.store.getIsImmersive() || this.store.getStatus() !== 'complete' || this.store.getIsSettingsOpen()) return;
    this.hideTimer = setTimeout(() => {
      if (this.rootEl.querySelector('.vcv-strip :active') ||
          (this.keyboardFocus && this.shadowRoot.activeElement?.matches('button, input, select, textarea'))) return;
      if (this.shadowRoot.activeElement && this.strip.contains(this.shadowRoot.activeElement)) this.focusScroller();
      if (this.store.getIsMobileMenuOpen()) this.store.setMobileMenuOpen(false);
      this.rootEl.classList.add('is-reading');
    }, this.store.getEffectiveUIMode() === 'mobile' ? 3500 : 1800);
  }

  pageImage(index: number): HTMLImageElement | undefined {
    return this.pageRefs[index]?.imgEl;
  }

  setResume(middle: number | null): void {
    if (middle === null) this.restoreFocusBeforeRemoval(this.resumeButton);
    this.resumeButton.hidden = middle === null;
    if (middle === null) return;
    this.resumeButton.textContent = (Math.floor(middle) + 1) + '쪽부터 이어 읽기';
    this.resumeButton.onclick = () => {
      this.setResume(null);
      this.handlers.onJump?.(middle);
    };
  }

  setSaved(saved: boolean): void {
    this.saveButton.setAttribute('aria-pressed', String(saved));
    this.saveButton.textContent = saved ? '책장에서 빼기' : '책장에 담기';
    this.saveButton.title = this.saveButton.textContent;
    if (!saved) this.setResume(null);
  }

  setProvisional(value: boolean | 'unknown'): void {
    if (this.provisional === value) return;
    this.provisional = value;
    this.updatePosition();
  }

  updatePosition(): void {
    const total = this.store.getPages().length;
    if (!total) return;
    const page = Math.min(total, Math.floor(this.store.getScrollMiddle()) + 1);
    if (this.progress.max !== String(total)) this.progress.max = String(total);
    if (this.progress.value !== String(page)) this.progress.value = String(page);
    this.updatePositionLabel();
    if (page > 1 && !this.resumeButton.hidden) this.setResume(null);
  }

  private updatePositionLabel(): void {
    const total = this.provisional === 'unknown' ? '?' : this.progress.max + (this.provisional ? ' 예상' : '');
    const label = this.progress.value + ' / ' + total;
    if (this.pageLabel.textContent === label) return;
    this.pageLabel.textContent = label;
    this.progress.setAttribute('aria-valuetext', label);
  }

  ensureMounted(): void {
    if (!this.hostEl.isConnected && document.body) {
      document.body.append(this.hostEl);
    }
    if (this.store.getViewerMode() === 'window' && !this.bodyLockStyleEl.isConnected) {
      document.head.append(this.bodyLockStyleEl);
    }
  }

  focusScroller(): void {
    if (this.store.getIsImmersive()) {
      this.scrollerEl.focus({ preventScroll: true });
    }
  }

  private restoreFocusBeforeRemoval(container: HTMLElement | null): void {
    if (container?.contains(this.shadowRoot.activeElement)) this.focusScroller();
  }

  private bindStoreSubscriptions(): void {
    this.store.subscribe('mode', () => this.syncModeVisuals());
    this.store.subscribe('status', () => this.syncStatusVisuals());
    this.store.subscribe('preferences', (changedKey) => {
      const savedMiddle = this.store.getScrollMiddle();
      this.syncPreferencesVisuals();
      if (
        !changedKey || changedKey === 'uiMode' || changedKey === 'pageDirection' ||
        String(changedKey).includes('Zoom') || changedKey === 'singlePageCount' ||
        changedKey === 'forceSinglePage' ||
        changedKey === 'webtoonMode' ||
        changedKey === 'webtoonWidth'
      ) {
        this.updateAllPageLayouts();
        cancelAnimationFrame(this.layoutFrame);
        this.layoutFrame = requestAnimationFrame(() => {
          if (this.store.getIsImmersive()) restoreScrollerToMiddle(this.scrollerEl, savedMiddle);
        });
      }
    });
    this.store.subscribe('pages', () => this.reconcilePages());
    this.store.subscribe('page-item', (idx) => {
      if (typeof idx === 'number') {
        this.applyPageLayoutAndStatus(idx);
        this.checkPresentation();
      }
    });
    this.store.subscribe('series', () => this.syncSeriesButtons());
    this.store.subscribe('overlay', () => {
      this.syncOverlayVisuals();
      this.wakeTools();
    });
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

    if (typeof IntersectionObserver !== 'undefined') {
      this.visibilityObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const slot = entry.target as HTMLElement;
          if (entry.isIntersecting && slot.parentElement === this.pagesEl) this.visibleSlots.add(slot);
          else {
            this.visibleSlots.delete(slot);
            const action = slot.querySelector('button');
            if (action) action.tabIndex = -1;
          }
        }
        this.reportVisible();
        this.checkPresentation();
      }, {root:this.scrollerEl});
    }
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

  private reportVisible(): void {
    this.handlers.onVisible?.(Array.from(this.visibleSlots, el => Number(el.dataset.index)));
  }

  private recordAndSyncScroll(): void {
    const middle = getCurrentMiddleFromScroller(this.scrollerEl, this.store.getScrollMiddle());
    if (middle === null) return;
    this.store.setScrollMiddle(middle);
    this.updatePosition();
    this.checkPresentation();
    this.handlers.onScrollMiddleChange?.(middle);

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

    this.modeButton.textContent = prefs.webtoonMode ? '웹툰' : '만화';
    this.modeButton.title = prefs.webtoonMode ? '만화 모드로 전환' : '웹툰 모드로 전환';
    this.modeButton.setAttribute('aria-label', this.modeButton.title);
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
    this.wakeTools();
  }

  private syncOverlayVisuals(): void {
    const uiMode = this.store.getEffectiveUIMode();
    const status = this.store.getStatus();
    const prefs = this.store.getPreferences();
    const isMobileMenuOpen = this.store.getIsMobileMenuOpen();
    const forceSinglePage = this.store.getEffectiveForceSinglePage();

    const ready = status === 'complete';
    const usable = ready || status === 'rendering';
    this.modeButton.hidden = !usable;
    this.original.hidden = ready;
    this.strip.hidden = ready && uiMode === 'mobile' && !isMobileMenuOpen;
    this.strip.classList.toggle('is-mobile', uiMode === 'mobile');
    this.strip.classList.toggle('waiting', !ready);
    this.progress.hidden = this.pageLabel.hidden = !usable;
    this.saveButton.hidden = !ready;
    if (!usable) this.resumeButton.hidden = true;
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
        this.mobileModeBtn.textContent = '자동';
        this.mobileModeBtn.setAttribute('aria-label', '자동스크롤');
        this.mobileModeBtn.setAttribute('aria-pressed', String(prefs.webtoonAutoScroll));
        this.mobileModeBtn.classList.toggle('is-active', prefs.webtoonAutoScroll);
      } else {
        this.mobileModeBtn.textContent = forceSinglePage ? '1P' : '2P';
        this.mobileModeBtn.setAttribute('aria-label', forceSinglePage ? '두 쪽 보기' : '한 쪽 보기');
        this.mobileModeBtn.removeAttribute('aria-pressed');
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

  private reconcilePages(): void {
    const pages = this.store.getPages();
    const old = new Map(this.pageRefs.map(ref => [ref.key, ref]));
    if (!pages.length) {
      this.presented = false;
      this.toast.reset();
      this.setResume(null);
      cancelAnimationFrame(this.presentationFrame);
      cancelAnimationFrame(this.layoutFrame);
      this.presentationFrame = 0;
      if (this.scrollSyncTimer) clearTimeout(this.scrollSyncTimer);
      this.visibilityObserver?.disconnect();
      this.visibleSlots.clear();
      this.restoreFocusBeforeRemoval(this.pagesEl);
      this.pagesEl.replaceChildren();
      this.pageRefs = [];
      return;
    }
    if (!pages.some(page => page.status === 'complete')) this.presented = false;
    this.updatePosition();
    this.pageRefs = pages.map(page => {
      const prior = old.get(page.key);
      if (prior && (prior.source === page.url || !prior.source)) {
        prior.source = page.url;
        old.delete(page.key);
        return prior;
      }
      const slotEl = document.createElement('div');
      slotEl.className = 'vcv-page';
      const imgEl = document.createElement('img');
      imgEl.draggable = false;
      imgEl.decoding = 'async';
      imgEl.className = 'is-hidden';
      slotEl.append(imgEl);
      return { key: page.key, source: page.url, slotEl, imgEl, spinnerEl: null, errorEl: null };
    });
    for (const ref of old.values()) {
      this.visibilityObserver?.unobserve(ref.slotEl);
      this.visibleSlots.delete(ref.slotEl);
      this.restoreFocusBeforeRemoval(ref.slotEl);
      ref.slotEl.remove();
    }
    for (const [index, ref] of this.pageRefs.entries()) {
      ref.imgEl.alt = 'page ' + (index + 1);
      ref.slotEl.dataset.index = String(index);
      const current = this.pagesEl.children[index] ?? null;
      if (current !== ref.slotEl) {
        this.pagesEl.insertBefore(ref.slotEl, current);
        this.visibilityObserver?.observe(ref.slotEl);
      }
      this.applyPageLayoutAndStatus(index);
    }
    this.checkPresentation();
  }

  // This is a visibility candidate after layout, not a hardware presentation timestamp.
  checkPresentation(): void {
    if (this.presented || this.presentationFrame || !this.store.getIsImmersive()) return;
    this.presentationFrame = requestAnimationFrame(() => {
      this.presentationFrame = 0;
      if (document.hidden || !this.hostEl.isConnected || !this.store.getIsImmersive()) return;
      for (const page of this.store.getPages()) {
        if (page.status !== 'complete') continue;
        const img = this.pageImage(page.index);
        if (!img?.naturalWidth || !img.isConnected) continue;
        const rect = img.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight &&
            rect.right > 0 && rect.left < innerWidth) {
          this.presented = this.handlers.onPresented?.(page.index) ?? true;
          return;
        }
      }
    });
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
    const isPair = !prefs.webtoonMode && !layout.fullWidth;
    const left = (index - prefs.singlePageCount) % 2 === (prefs.pageDirection === 'leftToRight' ? 0 : 1);
    ref.slotEl.classList.toggle('is-pair-left', isPair && left);
    ref.slotEl.classList.toggle('is-pair-right', isPair && !left);
    ref.slotEl.style.height = layout.heightCss;
    ref.slotEl.style.minHeight = layout.minHeightCss;
    ref.slotEl.style.aspectRatio = layout.aspectRatioCss;

    ref.imgEl.classList.toggle('is-original', layout.shouldBeOriginalSize && !prefs.webtoonMode);

    if (page.status === 'complete') {
      this.restoreFocusBeforeRemoval(ref.spinnerEl ?? ref.errorEl);
      ref.spinnerEl?.remove();
      ref.spinnerEl = null;
      ref.errorEl?.remove();
      ref.errorEl = null;

      ref.imgEl.classList.remove('is-hidden');
    } else if (page.status === 'error') {
      this.restoreFocusBeforeRemoval(ref.spinnerEl);
      ref.spinnerEl?.remove();
      ref.spinnerEl = null;
      ref.imgEl.classList.add('is-hidden');

      if (!ref.errorEl) {
        ref.errorEl = this.createErrorCardEl(page);
        ref.slotEl.appendChild(ref.errorEl);
      }
    } else {
      this.restoreFocusBeforeRemoval(ref.errorEl);
      ref.errorEl?.remove();
      ref.errorEl = null;
      ref.imgEl.classList.add('is-hidden');

      if (!ref.spinnerEl || ref.spinnerEl.classList.contains('is-pending') !== !page.url) {
        this.restoreFocusBeforeRemoval(ref.spinnerEl);
        ref.spinnerEl?.remove();
        ref.spinnerEl = this.createSpinnerEl();
        if (!page.url) {
          ref.spinnerEl.classList.add('is-pending');
          ref.spinnerEl.textContent = '원본에서 이 쪽을 준비 중이에요';
          const exit = document.createElement('button');
          exit.tabIndex = -1;
          exit.textContent = '원본에서 확인';
          exit.onclick = e => { e.stopPropagation(); this.handlers.onExitImmersive(); };
          ref.spinnerEl.append(exit);
        }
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

    const action = document.createElement('button');
    action.tabIndex = -1;
    action.textContent = page.retryCount >= 3 ? '원본에서 확인' : '다시 시도';
    card.append(iconWrap, msg, action);
    card.addEventListener('click', (e) => {
      e.stopPropagation();
      if (page.retryCount >= 3) this.handlers.onExitImmersive();
      else this.handlers.onRetryPage(page.index);
    });
    return card;
  }

  dispose(): void {
    cancelAnimationFrame(this.presentationFrame);
    cancelAnimationFrame(this.layoutFrame);
    clearTimeout(this.hideTimer);
    this.toast.reset();
    this.visibilityObserver?.disconnect();
    this.resizeObserver?.disconnect();
    if (this.scrollSyncTimer) clearTimeout(this.scrollSyncTimer);
    this.bodyLockStyleEl.remove();
    this.hostEl.remove();
  }
}
