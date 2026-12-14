import { pendingPageNear, scrollOriginal } from '@/site/page-window';
import { sameSpreadLayout, turnSpread } from '@/site/spread';
import { readerDiagnostics as trace } from './diagnostics';
import { chapterButton, readerRoot, type Chapter, type Direction, type Spread } from '@/site/chapter';
import { getNormalizedPath, type Episode } from '@/site/route';
import { restricted } from '@/platform/network';
import { immersiveSession } from './session';
import { checkpoint, remember } from './position';
import { ChapterDownloader } from './services/downloader';
import { ConcurrentImageQueue } from './services/image-queue';
import {
  computeViewerMiddleFromHostWindow,
  getCurrentMiddleFromScroller,
  restoreScrollerToMiddle,
  syncHostWindowToMiddle
} from './services/scroll-geometry';
import { ViewerStore } from './services/store';
import { WebtoonScrollEngine } from './services/webtoon-engine';
import { playBoundaryBounce } from './ui/trigger-button';
import { ViewerDom } from './ui/viewer-dom';
import { ViewerInputController } from './core/input-controller';

interface LibraryActions {
  presented: (ep: Episode) => void;
  saved: (ep: Episode) => boolean;
  toggle: (ep: Episode) => Promise<string | null>;
}

function provisional(chapter: Chapter | null) {
  const range = chapter?.range;
  return range?.spread === 'unknown' ? 'unknown' : !!range && !range.final;
}

export class Reader {
  readonly store: ViewerStore;
  private dom: ViewerDom | null = null;
  private imageQueue: ConcurrentImageQueue | null = null;
  private webtoonEngine: WebtoonScrollEngine | null = null;
  private readonly downloader = new ChapterDownloader();
  private readonly inputController: ViewerInputController;
  private episode: Episode;
  private chapter: Chapter | null = null;
  private waitTimer?: ReturnType<typeof setTimeout>;
  private saveTimer?: ReturnType<typeof setTimeout>;
  private restoreFrame = 0;
  private requestedPage = '';
  private turn?: { from: Spread; next: number; timer: ReturnType<typeof setTimeout> };
  private visible: number[] = [];
  private downloadGeneration = 0;
  private pendingMiddle = 0;
  private issue = '';

  constructor(ep: Episode, private readonly library: LibraryActions) {
    this.episode = ep;
    this.store = new ViewerStore(ep.category, this.defaults());
    this.inputController = new ViewerInputController(
      this.store, {
        onToggleImmersive: () => void this.toggleImmersive(),
        onToggleFullscreenPref: () => this.toggleFullscreenPreference(),
        onDownload: () => void this.downloadCurrentChapter(),
        onRetryFailed: () => this.retryFailedPages(),
        onNavigateSeries: dir => this.navigateSeries(dir)
      },
      () => this.dom, () => this.webtoonEngine
    );
    this.store.subscribe('preferences', key => {
      if (key === 'isFullscreenPreferred' && this.store.getIsImmersive()) {
        void this.applyFullscreenState(this.store.getPreferences().isFullscreenPreferred);
      }
    });
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    window.addEventListener('pagehide', this.flushOnHide);
    if (immersiveSession.get()) this.openImmersive();
  }

  private flushOnHide = () => this.flushPosition();
  private onFullscreenChange = () => {
      if (!this.dom) return;
      const active = document.fullscreenElement === this.dom.hostEl;
      if (this.store.getIsFullscreen() && !active && this.store.getPreferences().isFullscreenPreferred) {
        this.closeImmersive();
      } else {
        this.store.setModeFlags({ isFullscreen: active });
      }
  };

  dispose(): void {
    this.leave();
    this.inputController.dispose();
    this.webtoonEngine?.dispose();
    this.dom?.dispose();
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    window.removeEventListener('pagehide', this.flushOnHide);
  }

  isOpen(): boolean { return this.store.getIsImmersive(); }

  ensureMounted(): void {
    if (!this.dom || !this.isOpen()) return;
    if (!this.dom.hostEl.isConnected) trace.mark('remount');
    this.dom.ensureMounted();
    this.dom.checkPresentation();
  }

  private defaults() {
    const webtoonMode = this.episode.category === 'webtoon';
    return { webtoonMode, pageDirection: webtoonMode ? 'leftToRight' as const : 'rightToLeft' as const };
  }

  leave(): void {
    this.flushPosition();
    this.closeImmersive(false);
    this.downloader.cancel();
    this.chapter = null;
    this.store.disposeWatchers();
  }

  begin(ep: Episode): void {
    this.flushPosition();
    this.downloader.cancel();
    this.imageQueue?.cancel();
    cancelAnimationFrame(this.restoreFrame);
    this.episode = ep;
    this.requestedPage = '';
    this.clearTurn();
    this.visible = [];
    this.chapter = null;
    this.issue = '';
    this.store.setPreset(ep.category, this.defaults());
    this.store.setScrollMiddle(0);
    this.pendingMiddle = 0;
    this.store.setPages([]);
    this.store.setSeriesNav({ hasNext: false, hasPrevious: false });
    if (this.store.getIsImmersive()) this.waitForContent();
  }

  receive(chapter: Chapter | null, issue = ''): void {
    const previous = this.chapter;
    this.issue = issue;
    const hasPrevious = !!chapterButton(this.episode, '이전화');
    const hasNext = !!chapterButton(this.episode, '다음화');
    const nav = this.store.getSeriesNav();
    if (nav.hasNext !== hasNext || nav.hasPrevious !== hasPrevious) {
      this.store.setSeriesNav({
        hasPrevious, hasNext,
        onPrevious: () => this.navigateSeries('이전화'),
        onNext: () => this.navigateSeries('다음화')
      });
    }
    if (!chapter) {
      this.clearTurn();
      this.visible = [];
      this.requestedPage = '';
      if (this.chapter) {
        this.pendingMiddle = this.store.getScrollMiddle();
        cancelAnimationFrame(this.restoreFrame);
        this.imageQueue?.cancel();
        this.store.setPages([]);
        this.chapter = null;
        if (this.isOpen() && !issue) this.waitForContent();
      }
      if (issue && this.store.getIsImmersive()) {
        clearTimeout(this.waitTimer);
        this.store.setStatus('error', issue);
      }
      return;
    }
    this.chapter = chapter;
    trace.sources(chapter.urls);
    this.dom?.setProvisional(provisional(chapter));
    if (!this.isOpen()) return;
    const unchanged = previous && previous.slots.length === chapter.slots.length && previous.slots.every((p,i) => {
      const q = chapter.slots[i];
      if (p.key !== q.key || p.url !== q.url) return false;
      return this.store.getPages()[i]?.status === 'complete' || (p.width === q.width && p.height === q.height);
    }) && this.store.getPages().length;
    if (!unchanged) this.display(previous);

    // A jump may cross several groups, including groups already in the cache.
    // Continue only after the original viewer confirms exactly the requested step.
    const turn = this.turn;
    const spread = chapter.range?.spread;
    if (!turn) return;
    if (!spread || spread === 'unknown' || chapter.root !== previous?.root || !sameSpreadLayout(spread, turn.from)) {
      this.clearTurn();
    } else if (spread.group !== turn.from.group) {
      this.clearTurn();
      if (spread.group === turn.next) this.revealPending(this.store.getScrollMiddle());
    }
  }

  private waitForContent(): void {
    clearTimeout(this.waitTimer);
    if (this.issue) return this.store.setStatus('error', this.issue);
    this.store.setStatus('loading', '원본에서 첫 장을 기다리고 있어요');
    this.waitTimer = setTimeout(() => {
      this.store.setStatus('error', '아직 본문이 없어요. 원본을 확인하거나 그대로 기다려 주세요.');
    }, 8000);
  }

  private display(previous: Chapter | null): void {
    const chapter = this.chapter;
    const dom = this.dom;
    if (!chapter || !dom) return;
    if (restricted()) {
      clearTimeout(this.waitTimer);
      this.imageQueue?.cancel();
      this.store.setPages([]);
      this.store.setStatus('error', '보안 모드에서는 원본에서 읽을 수 있어요.');
      return;
    }
    clearTimeout(this.waitTimer);
    const { urls, slots } = chapter;
    let middle = previous ? this.store.getScrollMiddle() : this.pendingMiddle;
    const readyIndex = urls.findIndex(Boolean);
    const spread = chapter.range?.spread;
    if (!previous && spread && !middle) middle = computeViewerMiddleFromHostWindow(chapter);
    const firstAvailable = !spread && readyIndex > 0 && this.store.getStatus() !== 'complete';
    if (middle < 1 && firstAvailable) middle = readyIndex + .5;
    const key = previous?.slots[Math.floor(middle)]?.key;
    const target = key ? slots.findIndex(s => s.key === key) : -1;
    const position = target >= 0 ? target + (middle % 1) : Math.max(0, Math.min(middle, slots.length - .001));
    this.store.setScrollMiddle(position);
    this.store.setPages(slots);
    if (!previous || !this.store.getPages().some(page => page.status === 'complete')) this.store.setStatus('rendering');
    this.syncSaved();
    const prior = spread !== 'unknown' && this.library.saved(this.episode) ? checkpoint(this.episode, urls.length, slots) : null;
    dom.setResume(prior !== null && position < 1 ? prior : null);
    this.imageQueue?.configure(this.store.getEffectiveUIMode() === 'mobile');
    this.imageQueue?.reconcile(slots, position);
    if (!previous || position !== middle || firstAvailable) this.jump(position);
    if (spread === 'unknown' && previous?.range?.spread !== 'unknown') this.showSpreadHint();
  }

  private showSpreadHint(): void {
    this.dom?.toast.show('원본에서 1장 세로 보기로 바꾸면 전체를 읽을 수 있어요.', 'info', 4000);
  }

  private clearTurn(): void {
    clearTimeout(this.turn?.timer);
    this.turn = undefined;
  }

  private failedTurn(): void {
    this.clearTurn();
    const chapter = this.chapter;
    if (!this.isOpen() || !chapter?.range?.spread || restricted() ||
        this.episode.pathname !== getNormalizedPath(location.pathname) || readerRoot(this.episode) !== chapter.root) return;
    this.showSpreadHint();
    const focus = Math.floor(this.store.getScrollMiddle());
    if (!chapter.urls[focus] && focus !== chapter.range.first) {
      this.visible = [];
      this.jump(chapter.range.first + .5);
    }
  }

  private revealPending(middle: number, visible: number[] = []): void {
    const chapter = this.chapter;
    if (!chapter?.range || !this.isOpen() || !chapter.container.isConnected ||
        this.episode.pathname !== getNormalizedPath(location.pathname)) return;
    const spread = chapter.range.spread;
    if (this.turn || (spread && this.restoreFrame)) return;
    if (spread === 'unknown') {
      if (!chapter.urls[Math.floor(middle)]) this.failedTurn();
      return;
    }
    if (spread) {
      // IntersectionObserver also counts a neighbouring row touching the viewport
      // at a single edge. Only turn for a second sheet actually displayed beside us.
      visible = this.visible.filter(i => {
        if (chapter.urls[i]) return false;
        const rect = this.dom?.pageImage(i)?.parentElement?.getBoundingClientRect();
        return rect && rect.height > 0 && rect.bottom > .5 && rect.top < innerHeight - .5;
      });
    }
    const index = pendingPageNear(chapter, middle, visible);
    if (index === undefined) { this.requestedPage = ''; return; }
    const token = [chapter.range.first,chapter.range.last,index].join('/');
    if (token === this.requestedPage || restricted() || readerRoot(this.episode) !== chapter.root) return;
    this.requestedPage = token;
    if (spread) {
      const next = turnSpread(chapter, index);
      if (next === undefined) return this.failedTurn();
      this.turn = {from:spread, next, timer:setTimeout(() => this.failedTurn(), 1600)};
    } else scrollOriginal(chapter, index + .5);
  }

  private jump(middle: number): void {
    cancelAnimationFrame(this.restoreFrame);
    this.store.setScrollMiddle(middle);
    this.dom?.updatePosition();
    this.imageQueue?.setFocusIndex(Math.floor(middle));
    this.restoreFrame = requestAnimationFrame(() => {
      this.restoreFrame = 0;
      const dom = this.dom;
      if (!dom || !this.store.getIsImmersive()) return;
      if (middle > 0) restoreScrollerToMiddle(dom.scrollerEl, middle);
      else dom.scrollerEl.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      this.revealPending(middle);
      dom.checkPresentation();
    });
  }

  syncSaved(): void {
    this.dom?.setSaved(this.library.saved(this.episode));
  }

  private flushPosition(): void {
    clearTimeout(this.saveTimer);
    if (!this.store.getIsImmersive() || !this.chapter || !this.library.saved(this.episode) ||
        (this.chapter.range?.spread && !this.chapter.range.final)) return;
    const middle = this.store.getScrollMiddle();
    if (middle >= 1 && this.store.getStatus() === 'complete' &&
        this.store.getPages()[Math.floor(middle)]?.status === 'complete') {
      remember(this.episode, this.chapter.urls.length, middle, this.chapter.slots[Math.floor(middle)]?.key);
    }
  }

  private async toggleSaved(): Promise<void> {
    const episode = this.episode;
    const message = await this.library.toggle(episode);
    if (!message || episode !== this.episode || !this.isOpen()) return;
    this.syncSaved();
    this.flushPosition();
    this.dom?.toast.show(message, 'info', 1400);
  }

  openImmersive(): void {
    if (this.episode.pathname !== getNormalizedPath(location.pathname)) return;
    // A session restore may have already presented this chapter. Reopening it
    // would reset the status without a second presentation event to finish it.
    if (this.isOpen()) {
      this.ensureMounted();
      return;
    }
    trace.mark('open');
    const dom = this.ensureDomInitialized();
    this.requestedPage = '';
    this.pendingMiddle = this.chapter ? computeViewerMiddleFromHostWindow(this.chapter) : 0;
    dom.setProvisional(provisional(this.chapter));
    this.store.setStatus('idle');
    this.store.setModeFlags({ isImmersive: true });
    if (this.store.getPreferences().isFullscreenPreferred) void this.applyFullscreenState(true);
    if (this.chapter) this.display(null);
    else this.waitForContent();
    dom.focusScroller();
  }

  closeImmersive(sync = true): void {
    this.clearTurn();
    this.visible = [];
    clearTimeout(this.waitTimer);
    cancelAnimationFrame(this.restoreFrame);
    if (!this.store.getIsImmersive()) return;
    const count = this.store.getPages().length;
    if (this.dom && sync && count) {
      const middle = getCurrentMiddleFromScroller(this.dom.scrollerEl, this.store.getScrollMiddle());
      if (middle !== null) this.store.setScrollMiddle(middle);
      this.flushPosition();
    }
    this.store.setModeFlags({ isImmersive: false, isFullscreen: false });
    if (document.fullscreenElement === this.dom?.hostEl) void document.exitFullscreen().catch(() => {});
    this.imageQueue?.cancel();
    if (sync && count && this.chapter && this.store.getStatus() === 'complete') {
      syncHostWindowToMiddle(this.store.getScrollMiddle(), this.chapter);
    }
    this.store.setPages([]);
    this.store.setStatus('idle');
  }

  private toggleImmersive(): void {
    if (this.store.getIsImmersive()) this.closeImmersive();
    else this.openImmersive();
  }

  private toggleFullscreenPreference(): void {
    this.store.setPreference('isFullscreenPreferred', !this.store.getPreferences().isFullscreenPreferred);
    if (!this.store.getIsImmersive()) this.openImmersive();
  }

  private navigateSeries(dir: Direction): void {
    const button = chapterButton(this.episode, dir);
    if (!button) {
      playBoundaryBounce(dir, this.store.getIsImmersive() ? this.dom?.scrollerEl : readerRoot(this.episode));
      return;
    }
    // Keep the current pages if the site cancels the transition.
    button.click();
  }

  private async downloadCurrentChapter(): Promise<void> {
    if (this.dom?.toast.revealDownload()) return;
    if (!this.chapter || restricted() || this.store.getStatus() !== 'complete' ||
        this.episode.pathname !== getNormalizedPath(location.pathname) || readerRoot(this.episode) !== this.chapter.root) return;
    if ((this.chapter.range && !this.chapter.range.final) || this.chapter.urls.some(url => !url)) {
      this.dom?.toast.show('준비되지 않은 쪽이 있어요.', 'warning');
      return;
    }
    const episode = this.episode;
    const generation = ++this.downloadGeneration;
    await this.downloader.downloadAndSave(this.chapter.urls, progress => {
      if (generation === this.downloadGeneration && episode === this.episode && this.isOpen()) {
        this.dom?.toast.updateDownloadProgress(progress, () => this.downloader.cancel());
      }
    });
  }

  private ensureDomInitialized(): ViewerDom {
    if (this.dom) {
      this.dom.ensureMounted();
      return this.dom;
    }

    const dom = new ViewerDom(this.store, {
      onToggleImmersive: () => void this.applyFullscreenState(!this.store.getIsFullscreen()),
      onExitImmersive: () => void this.closeImmersive(),
      onDownload: () => void this.downloadCurrentChapter(),
      onRetryPage: (idx) => this.retrySinglePage(idx),
      onVisible: indices => {
        this.visible = indices;
        this.imageQueue?.setVisibleIndices(indices);
        this.revealPending(this.store.getScrollMiddle(), indices);
      },
      onPresented: () => {
        if (!this.isOpen() || !this.chapter || readerRoot(this.episode) !== this.chapter.root ||
            this.episode.pathname !== getNormalizedPath(location.pathname)) return false;
        trace.mark('visible');
        this.store.setStatus('complete');
        this.library.presented(this.episode);
        return true;
      },
      onSave: () => void this.toggleSaved(),
      onJump: middle => this.jump(middle),
      onScrollMiddleChange: middle => {
        this.revealPending(middle);
        this.imageQueue?.setFocusIndex(Math.floor(middle));
        clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => this.flushPosition(), 450);
      }
    });

    this.imageQueue = new ConcurrentImageQueue(
      {
        onStage: stage => trace.mark(stage),
        onRelease: index => {
          dom.pageImage(index)?.removeAttribute('src');
          this.store.updatePageItem(index, {status: 'loading'});
        },
        onLoaded: ({ index, width, height }) => {
          this.store.updatePageItem(index, {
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
      3,
      index => dom.pageImage(index)
    );

    this.webtoonEngine = new WebtoonScrollEngine(this.store);
    this.webtoonEngine.attach(dom.scrollerEl);
    this.inputController?.attachDom(dom);

    this.dom = dom;
    return dom;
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

  private retrySinglePage(index: number): void {
    const page = this.store.getPages()[index];
    if (!page || page.status !== 'error') return;
    this.store.updatePageItem(index, { status: 'loading' });
    this.imageQueue?.retryPage(index);
  }

  private retryFailedPages(): void {
    const pages = this.store.getPages();
    for (const p of pages) {
      if (p.status === 'error') {
        this.store.updatePageItem(p.index, { status: 'loading' });
      }
    }
    this.imageQueue?.retryAllFailed();
  }

}
