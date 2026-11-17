import {
  isComicEpisodePath,
  parseComicEpisodeRoute,
  resolveSiteAdapter
} from '@/adapters';
import { TOKI_VIEWER_NAVIGATE_EVENT } from '@/domain/defaults';
import { getTranslation } from '@/domain/i18n';
import type { TokiViewerNavigateDetail } from '@/domain/types';
import { GmBridge } from '@/infra/gm-bridge';
import { ChapterDownloader } from '@/services/downloader';
import { ConcurrentImageQueue } from '@/services/image-queue';
import {
  computeViewerMiddleFromHostWindow,
  getCurrentMiddleFromScroller,
  restoreScrollerToMiddle,
  syncHostWindowToMiddle
} from '@/services/scroll-geometry';
import { ViewerStore } from '@/services/store';
import { WebtoonScrollEngine } from '@/services/webtoon-engine';
import { injectHostTriggerButton, playBoundaryBounce } from '@/ui/trigger-button';
import { ViewerDom } from '@/ui/viewer-dom';
import { ViewerInputController } from './input-controller';
import { createDebouncedDomObserver, observeRouteChanges } from './navigation';

const MAX_SOURCE_POLL_ATTEMPTS = 150;
const SOURCE_POLL_INTERVAL_MS = 200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class TokiViewerApp {
  readonly store: ViewerStore;
  private dom: ViewerDom | null = null;
  private imageQueue: ConcurrentImageQueue | null = null;
  private webtoonEngine: WebtoonScrollEngine | null = null;
  private readonly downloader = new ChapterDownloader();
  private inputController: ViewerInputController | null = null;

  private loadedPathname = '';
  private loadedUrls: string[] = [];
  private loadGeneration = 0;
  private isNavigatingSeries = false;
  private isBeforeUnload = false;
  private gestureRestoreCleanup: (() => void) | null = null;

  constructor() {
    this.store = new ViewerStore('ntk-manga', { pageDirection: 'rightToLeft' });
  }

  init(): void {
    this.syncPresetWithRoute(location.pathname);

    this.inputController = new ViewerInputController(
      this.store,
      {
        onToggleImmersive: () => void this.toggleImmersive(),
        onToggleFullscreenPref: () => void this.toggleFullscreenPreference(),
        onDownload: () => void this.downloadCurrentChapter(),
        onRetryFailed: () => this.retryFailedPages(),
        onNavigateSeries: (dir) => void this.navigateSeries(dir)
      },
      () => this.dom,
      () => this.webtoonEngine
    );

    document.addEventListener('fullscreenchange', this.handleFullscreenChange);
    window.addEventListener('beforeunload', this.handleBeforeUnload);

    this.store.subscribe('preferences', (changedKey) => {
      if (changedKey === 'isFullscreenPreferred' && this.store.getIsImmersive()) {
        const wantFullscreen = this.store.getPreferences().isFullscreenPreferred;
        void this.applyFullscreenState(wantFullscreen);
      }
    });

    createDebouncedDomObserver(() => {
      if (isComicEpisodePath(location.pathname)) {
        injectHostTriggerButton(() => void this.openImmersive());
        this.refreshSeriesAvailability();
      }
    }, 120);

    observeRouteChanges(
      () => void this.handleRouteChanged(),
      (destPathname) => {
        if (
          !this.isNavigatingSeries &&
          destPathname &&
          destPathname !== this.loadedPathname &&
          isComicEpisodePath(destPathname) &&
          this.store.getIsImmersive()
        ) {
          this.store.setStatus('loading');
          this.store.setPages([]);
        }
      },
      () => {
        if (this.store.getIsImmersive()) {
          void this.ensureChapterLoaded(location.pathname, true);
        }
      }
    );

    // Auto-restore immersive session across episode navigations (lazy otherwise!)
    if (isComicEpisodePath(location.pathname) && GmBridge.getWasImmersive()) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      void this.openImmersive({ fromAutoRestore: true });
    }
  }

  private ensureDomInitialized(): ViewerDom {
    if (this.dom) {
      this.dom.ensureMounted();
      return this.dom;
    }

    const dom = new ViewerDom(this.store, {
      onToggleImmersive: () => void this.toggleImmersive(),
      onExitImmersive: () => void this.closeImmersive(),
      onDownload: () => void this.downloadCurrentChapter(),
      onRetryPage: (idx) => this.retrySinglePage(idx),
      onScrollMiddleChange: (middle) => this.imageQueue?.setFocusIndex(Math.floor(middle))
    });

    this.imageQueue = new ConcurrentImageQueue(
      {
        onLoaded: ({ index, url, width, height }) => {
          this.store.updatePageItem(index, {
            url,
            status: 'complete',
            naturalWidth: width,
            naturalHeight: height
          });
        },
        onError: (index, url, retryCount) => {
          const prev = this.store.getPages()[index];
          const tried = prev ? Array.from(new Set([...prev.triedUrls, url])) : [url];
          this.store.updatePageItem(index, {
            status: 'error',
            retryCount,
            triedUrls: tried
          });
        }
      },
      3
    );

    this.webtoonEngine = new WebtoonScrollEngine(this.store);
    this.webtoonEngine.attach(dom.scrollerEl);
    this.inputController?.attachDom(dom);

    this.dom = dom;
    return dom;
  }

  private syncPresetWithRoute(pathname: string): void {
    const route = parseComicEpisodeRoute(pathname);
    if (!route) return;
    const isManga = route.category === 'manhwa';
    this.store.setPreset(`ntk-${isManga ? 'manga' : 'webtoon'}`, {
      pageDirection: isManga ? 'rightToLeft' : 'leftToRight'
    });
  }

  private refreshSeriesAvailability(): void {
    const adapter = resolveSiteAdapter();
    const hasPrev = Boolean(adapter.getNavigationButton('이전화'));
    const hasNext = Boolean(adapter.getNavigationButton('다음화'));
    this.store.setSeriesNav({
      hasPrevious: hasPrev,
      hasNext: hasNext,
      onPrevious: () => this.navigateSeries('이전화'),
      onNext: () => this.navigateSeries('다음화')
    });
  }

  async openImmersive(opts?: { fromAutoRestore?: boolean }): Promise<void> {
    if (!isComicEpisodePath(location.pathname)) return;

    this.syncPresetWithRoute(location.pathname);
    const dom = this.ensureDomInitialized();

    const initialMiddle = opts?.fromAutoRestore ? 0 : computeViewerMiddleFromHostWindow();
    this.store.setScrollMiddle(initialMiddle);
    this.store.setModeFlags({ isImmersive: true });

    await this.ensureChapterLoaded(location.pathname, false);

    requestAnimationFrame(() => {
      if (initialMiddle > 0) {
        restoreScrollerToMiddle(dom.scrollerEl, initialMiddle);
      } else {
        dom.scrollerEl.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
      dom.focusScroller();
    });

    if (this.store.getPreferences().isFullscreenPreferred) {
      const ok = await this.applyFullscreenState(true);
      if (!ok) {
        this.armOneShotFullscreenRestore();
      }
    }
  }

  async closeImmersive(): Promise<void> {
    this.clearGestureRestore();
    if (!this.store.getIsImmersive()) return;

    if (this.dom) {
      const liveMiddle = getCurrentMiddleFromScroller(
        this.dom.scrollerEl,
        this.store.getScrollMiddle()
      );
      if (liveMiddle !== null) {
        this.store.setScrollMiddle(liveMiddle);
      }
    }

    const finalMiddle = this.store.getScrollMiddle();
    const pageCount = this.store.getPages().length;

    if (document.fullscreenElement === this.dom?.hostEl) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore exitFullscreen errors
      }
    }

    this.store.setModeFlags({ isImmersive: false, isFullscreen: false });
    syncHostWindowToMiddle(finalMiddle, pageCount);
  }

  async toggleImmersive(): Promise<void> {
    if (
      this.store.getViewerMode() === 'window' &&
      this.store.getPreferences().isFullscreenPreferred
    ) {
      await this.applyFullscreenState(true);
      return;
    }
    if (this.store.getIsImmersive()) {
      await this.closeImmersive();
    } else {
      await this.openImmersive();
    }
  }

  async toggleFullscreenPreference(): Promise<void> {
    const next = !this.store.getPreferences().isFullscreenPreferred;
    this.store.setPreference('isFullscreenPreferred', next);
    if (!this.store.getIsImmersive()) {
      await this.openImmersive();
    }
  }

  private async applyFullscreenState(wantFullscreen: boolean): Promise<boolean> {
    const dom = this.dom;
    if (!dom) return false;

    if (!wantFullscreen) {
      if (document.fullscreenElement === dom.hostEl) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore
        }
      }
      this.store.setModeFlags({ isFullscreen: false });
      return true;
    }

    if (document.fullscreenElement === dom.hostEl) {
      this.store.setModeFlags({ isFullscreen: true });
      return true;
    }

    try {
      dom.ensureMounted();
      await dom.hostEl.requestFullscreen?.();
      const active = document.fullscreenElement === dom.hostEl;
      this.store.setModeFlags({ isFullscreen: active });
      return active;
    } catch {
      // Safe fallback to window-immersive mode when user gesture has expired
      this.store.setModeFlags({ isFullscreen: false });
      return false;
    }
  }

  private armOneShotFullscreenRestore(): void {
    this.clearGestureRestore();
    const restore = () => {
      this.clearGestureRestore();
      if (
        this.store.getIsImmersive() &&
        this.store.getPreferences().isFullscreenPreferred &&
        !document.fullscreenElement
      ) {
        void this.applyFullscreenState(true);
      }
    };

    window.addEventListener('pointerdown', restore, { capture: true, once: true });
    window.addEventListener('keydown', restore, { capture: true, once: true });
    this.gestureRestoreCleanup = () => {
      window.removeEventListener('pointerdown', restore, { capture: true });
      window.removeEventListener('keydown', restore, { capture: true });
    };
  }

  private clearGestureRestore(): void {
    this.gestureRestoreCleanup?.();
    this.gestureRestoreCleanup = null;
  }

  private handleFullscreenChange = (): void => {
    const isFs = Boolean(this.dom && document.fullscreenElement === this.dom.hostEl);
    const wasImmersive = this.store.getIsImmersive();
    const fsPreferred = this.store.getPreferences().isFullscreenPreferred;

    if (wasImmersive && !isFs && fsPreferred && !this.isBeforeUnload) {
      // User pressed Esc to leave fullscreen -> exit viewer cleanly and sync scroll
      const finalMiddle = this.store.getScrollMiddle();
      const pageCount = this.store.getPages().length;
      this.store.setModeFlags({ isImmersive: false, isFullscreen: false });
      syncHostWindowToMiddle(finalMiddle, pageCount);
      return;
    }

    this.store.setModeFlags({ isFullscreen: isFs });
  };

  private handleBeforeUnload = (): void => {
    this.isBeforeUnload = true;
    setTimeout(() => {
      this.isBeforeUnload = false;
    }, 600);
  };

  private async handleRouteChanged(): Promise<void> {
    if (this.isNavigatingSeries) return;

    if (!isComicEpisodePath(location.pathname)) {
      if (this.store.getIsImmersive()) {
        await this.closeImmersive();
      }
      return;
    }

    this.syncPresetWithRoute(location.pathname);
    injectHostTriggerButton(() => void this.openImmersive());
    this.refreshSeriesAvailability();

    if (this.store.getIsImmersive() || GmBridge.getWasImmersive()) {
      const dom = this.ensureDomInitialized();
      const needsReload =
        this.loadedPathname !== location.pathname || this.loadedUrls.length === 0;

      this.store.setModeFlags({ isImmersive: true });
      if (needsReload) {
        this.store.setScrollMiddle(0);
        await this.ensureChapterLoaded(location.pathname, true);
        dom.scrollerEl.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
      dom.focusScroller();

      if (this.store.getPreferences().isFullscreenPreferred && !document.fullscreenElement) {
        const ok = await this.applyFullscreenState(true);
        if (!ok) {
          this.armOneShotFullscreenRestore();
        }
      }
    }
  }

  private async ensureChapterLoaded(targetPathname: string, forceReload: boolean): Promise<void> {
    if (!forceReload && this.loadedPathname === targetPathname && this.loadedUrls.length > 0) {
      this.refreshSeriesAvailability();
      return;
    }

    const myGen = ++this.loadGeneration;
    this.store.setStatus('loading');
    this.store.setPages([]);
    this.imageQueue?.cancel();

    const previousUrls = this.loadedPathname !== targetPathname ? this.loadedUrls : [];
    const strings = getTranslation();

    for (let attempt = 0; attempt < MAX_SOURCE_POLL_ATTEMPTS; attempt++) {
      if (myGen !== this.loadGeneration) return;

      const adapter = resolveSiteAdapter();
      const extraction = adapter.extractImages();

      if (extraction.state === 'maintenance') {
        this.store.setStatus('error', strings.maintenanceDetected);
        this.refreshSeriesAvailability();
        return;
      }

      if (extraction.state === 'ready' && extraction.urls.length > 0) {
        const isStaleFromPrevEpisode =
          previousUrls.length > 0 &&
          extraction.urls.length === previousUrls.length &&
          extraction.urls.every((u, idx) => u === previousUrls[idx]);

        if (!isStaleFromPrevEpisode) {
          this.applyChapterUrls(targetPathname, extraction.urls);
          return;
        }
      }

      await sleep(SOURCE_POLL_INTERVAL_MS);
    }

    if (myGen === this.loadGeneration) {
      this.store.setStatus('error', strings.failedToLoadImage);
      this.refreshSeriesAvailability();
    }
  }

  private applyChapterUrls(pathname: string, urls: string[]): void {
    this.loadedPathname = pathname;
    this.loadedUrls = [...urls];
    this.store.setPages(urls);
    this.store.setStatus('complete');
    this.refreshSeriesAvailability();
    const initialFocus = Math.max(0, Math.floor(this.store.getScrollMiddle()));
    this.imageQueue?.loadChapter(urls, initialFocus);
    this.emitNavigateBridgeEvent();
  }

  async navigateSeries(direction: '이전화' | '다음화'): Promise<void> {
    if (this.isNavigatingSeries) return;

    const adapter = resolveSiteAdapter();
    const button = adapter.getNavigationButton(direction);
    if (!button) {
      playBoundaryBounce(direction, this.store.getIsImmersive() ? this.dom?.scrollerEl : null);
      return;
    }

    const isActive = this.store.getIsImmersive() || GmBridge.getWasImmersive();

    // In-place series transition when adapter provides fetchSeriesUrls
    if (
      isActive &&
      adapter.fetchSeriesUrls &&
      adapter.applySeriesDom &&
      button instanceof HTMLAnchorElement &&
      button.href
    ) {
      this.isNavigatingSeries = true;
      this.store.setStatus('loading');
      this.store.setPages([]);
      try {
        const seriesData = await adapter.fetchSeriesUrls(button.href);
        if (seriesData && seriesData.urls.length > 0) {
          adapter.applySeriesDom(seriesData, button.href);
          injectHostTriggerButton(() => void this.openImmersive());
          this.syncPresetWithRoute(location.pathname);
          this.store.setScrollMiddle(0);
          this.applyChapterUrls(location.pathname, seriesData.urls);

          const dom = this.ensureDomInitialized();
          dom.scrollerEl.scrollTo({ top: 0, left: 0, behavior: 'instant' });
          dom.focusScroller();

          this.isNavigatingSeries = false;
          return;
        }
      } catch (err) {
        console.warn('[TokiViewer] In-place series transition failed, falling back to link click:', err);
      } finally {
        this.isNavigatingSeries = false;
      }
    }

    if (isActive) {
      GmBridge.setWasImmersive(true);
      this.store.setStatus('loading');
      this.store.setPages([]);
    }
    button.click();
  }

  private emitNavigateBridgeEvent(): void {
    const route = parseComicEpisodeRoute(location.pathname);
    if (!route) return;
    const detail: TokiViewerNavigateDetail = {
      pathname: route.pathname,
      category: route.category,
      workId: route.workId,
      episodeId: route.episodeId,
      documentTitle: document.title
    };
    window.dispatchEvent(new CustomEvent(TOKI_VIEWER_NAVIGATE_EVENT, { detail }));
  }

  private retrySinglePage(index: number): void {
    const page = this.store.getPages()[index];
    if (!page || page.status === 'complete') return;
    this.store.updatePageItem(index, { status: 'loading' });
    this.imageQueue?.retryPage(index);
  }

  private retryFailedPages(): void {
    const pages = this.store.getPages();
    for (const p of pages) {
      if (p.status !== 'complete') {
        this.store.updatePageItem(p.index, { status: 'loading' });
      }
    }
    this.imageQueue?.retryAllFailed();
  }

  async downloadCurrentChapter(): Promise<void> {
    const dom = this.ensureDomInitialized();
    if (this.loadedUrls.length === 0) {
      await this.ensureChapterLoaded(location.pathname, false);
    }
    if (this.loadedUrls.length === 0) return;

    await this.downloader.downloadAndSave(this.loadedUrls, (progress) => {
      dom.toast.updateDownloadProgress(progress, () => this.downloader.cancel());
    });
  }
}
