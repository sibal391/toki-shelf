import { isComicEpisodePath } from '@/adapters';
import type { ViewerAction } from '@/domain/types';
import {
  getAbovePageIndex,
  goToNextArea,
  goToPreviousArea
} from '@/services/scroll-geometry';
import type { ViewerStore } from '@/services/store';
import type { WebtoonScrollEngine } from '@/services/webtoon-engine';
import type { ViewerDom } from '@/ui/viewer-dom';

export interface InputActionCallbacks {
  onToggleImmersive: () => void;
  onToggleFullscreenPref: () => void;
  onDownload: () => void;
  onRetryFailed: () => void;
  onNavigateSeries: (direction: '이전화' | '다음화') => void;
}

function isTypingInInput(event: Event): boolean {
  const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
  for (const node of path) {
    if (!(node instanceof HTMLElement)) continue;
    const tag = node.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || node.isContentEditable) {
      return true;
    }
  }
  return false;
}

export class ViewerInputController {
  private wheelAccumulator = 0;
  private lastWheelTime = 0;
  private lastMobileTapTime = 0;
  private lastVolumeTime = 0;
  private lastVolumeCode: string | null = null;
  private domAttached = false;

  constructor(
    private readonly store: ViewerStore,
    private readonly actions: InputActionCallbacks,
    private getDom: () => ViewerDom | null,
    private getWebtoonEngine: () => WebtoonScrollEngine | null
  ) {
    window.addEventListener('keydown', this.handleWindowKeyDown, { capture: true });
    window.addEventListener('keyup', this.handleWindowKeyUp, { capture: true });
  }

  attachDom(dom: ViewerDom): void {
    if (this.domAttached) return;
    this.domAttached = true;

    dom.scrollerEl.addEventListener('wheel', this.handleScrollerWheel, { passive: false, capture: true });
    dom.scrollerEl.addEventListener('mousedown', this.handleScrollerMouseDown);
    dom.scrollerEl.addEventListener('click', this.handleScrollerClick);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleWindowKeyDown, { capture: true });
    window.removeEventListener('keyup', this.handleWindowKeyUp, { capture: true });
    const dom = this.getDom();
    if (dom && this.domAttached) {
      dom.scrollerEl.removeEventListener('wheel', this.handleScrollerWheel, { capture: true });
      dom.scrollerEl.removeEventListener('mousedown', this.handleScrollerMouseDown);
      dom.scrollerEl.removeEventListener('click', this.handleScrollerClick);
      this.domAttached = false;
    }
  }

  private handleWindowKeyDown = (event: KeyboardEvent): void => {
    const dom = this.getDom();
    if (dom?.settingsModal.isListeningForKey()) return;

    if (event.code === 'Escape' && this.store.getIsSettingsOpen()) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      dom?.settingsModal.close();
      return;
    }

    if (event.ctrlKey || event.altKey || event.metaKey || isTypingInInput(event)) {
      return;
    }

    // Android hardware volume keys when viewer is active
    if (this.store.getIsImmersive() && (event.code === 'VolumeUp' || event.code === 'VolumeDown')) {
      this.handleVolumeKey(event);
      return;
    }

    // Only respond to global shortcuts on valid comic episode routes or when viewer is already open
    if (!this.store.getIsImmersive() && !isComicEpisodePath(location.pathname)) {
      return;
    }

    const globalAction = this.store.getGlobalKeyMap().get(event.code);
    if (globalAction) {
      if (globalAction === 'toggleViewer') {
        if (event.shiftKey) {
          this.actions.onToggleFullscreenPref();
        } else {
          this.actions.onToggleImmersive();
        }
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        return;
      }
      if (!event.shiftKey && this.executeAction(globalAction, event)) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        return;
      }
    }

    if (!this.store.getIsImmersive() || event.shiftKey) {
      return;
    }

    const elementAction = this.store.getElementKeyMap().get(event.code);
    if (elementAction && this.executeAction(elementAction, event)) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }
  };

  private handleWindowKeyUp = (event: KeyboardEvent): void => {
    if (!this.store.getIsImmersive()) return;
    const prefs = this.store.getPreferences();
    if (!prefs.webtoonMode) return;

    const bindings = this.store.getKeyBindings();
    if (bindings.nextPage.includes(event.code)) {
      this.getWebtoonEngine()?.setKeyHold('next', false, false);
    } else if (bindings.previousPage.includes(event.code)) {
      this.getWebtoonEngine()?.setKeyHold('prev', false, false);
    }
  };

  private handleVolumeKey(event: KeyboardEvent): void {
    const isUp = event.code === 'VolumeUp';
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    const now = Date.now();
    const isDouble = this.lastVolumeCode === event.code && now - this.lastVolumeTime < 300;

    if (isDouble) {
      this.lastVolumeTime = 0;
      this.lastVolumeCode = null;
      this.actions.onNavigateSeries(isUp ? '이전화' : '다음화');
      return;
    }

    this.lastVolumeTime = now;
    this.lastVolumeCode = event.code;

    const prefs = this.store.getPreferences();
    if (prefs.webtoonMode) {
      this.getWebtoonEngine()?.nudgeScroll(isUp ? 'prev' : 'next');
    } else {
      const dom = this.getDom();
      if (dom) {
        if (isUp) goToPreviousArea(dom.scrollerEl);
        else goToNextArea(dom.scrollerEl);
      }
    }
  }

  private executeAction(action: ViewerAction, event?: KeyboardEvent): boolean {
    const dom = this.getDom();
    const prefs = this.store.getPreferences();

    switch (action) {
      case 'nextPage':
        if (prefs.webtoonMode) {
          this.getWebtoonEngine()?.setKeyHold('next', true, Boolean(event?.repeat));
        } else if (dom) {
          goToNextArea(dom.scrollerEl);
        }
        return true;

      case 'previousPage':
        if (prefs.webtoonMode) {
          this.getWebtoonEngine()?.setKeyHold('prev', true, Boolean(event?.repeat));
        } else if (dom) {
          goToPreviousArea(dom.scrollerEl);
        }
        return true;

      case 'previousSeries':
        this.actions.onNavigateSeries('이전화');
        return true;

      case 'nextSeries':
        this.actions.onNavigateSeries('다음화');
        return true;

      case 'download':
        this.actions.onDownload();
        return true;

      case 'refresh':
        this.actions.onRetryFailed();
        return true;

      case 'decreaseSinglePageCount':
        this.store.setPreference('forceSinglePage', false);
        this.store.setPreference('singlePageCount', Math.max(0, prefs.singlePageCount - 1));
        return true;

      case 'increaseSinglePageCount':
        this.store.setPreference('forceSinglePage', false);
        this.store.setPreference('singlePageCount', prefs.singlePageCount + 1);
        return true;

      case 'anchorSinglePageCount': {
        if (!dom) return false;
        const aboveIdx = getAbovePageIndex(dom.scrollerEl);
        if (aboveIdx !== undefined) {
          this.store.setPreference('forceSinglePage', false);
          this.store.setPreference('singlePageCount', aboveIdx);
        }
        return true;
      }

      case 'speedUp': {
        const next = Math.min(5, prefs.webtoonScrollSpeed + 0.25);
        this.store.setPreference('webtoonScrollSpeed', next);
        dom?.toast.show(`Scroll Speed: ${next.toFixed(2)}x`, 'info', 550);
        return true;
      }

      case 'speedDown': {
        const next = Math.max(0.25, prefs.webtoonScrollSpeed - 0.25);
        this.store.setPreference('webtoonScrollSpeed', next);
        dom?.toast.show(`Scroll Speed: ${next.toFixed(2)}x`, 'info', 550);
        return true;
      }

      case 'toggleAutoScroll': {
        const next = !prefs.webtoonAutoScroll;
        this.store.setPreference('webtoonAutoScroll', next);
        dom?.toast.show(`Auto Scroll: ${next ? 'ON' : 'OFF'}`, 'info', 550);
        return true;
      }

      case 'increaseWidth': {
        const next = Math.min(200, prefs.webtoonWidth + 10);
        this.store.setPreference('webtoonWidth', next);
        dom?.toast.show(`너비: ${next}%`, 'info', 550);
        return true;
      }

      case 'decreaseWidth': {
        const next = Math.max(30, prefs.webtoonWidth - 10);
        this.store.setPreference('webtoonWidth', next);
        dom?.toast.show(`너비: ${next}%`, 'info', 550);
        return true;
      }

      case 'toggleViewer':
        this.actions.onToggleImmersive();
        return true;
    }
  }

  private handleScrollerWheel = (event: WheelEvent): void => {
    const prefs = this.store.getPreferences();
    if (prefs.webtoonMode || event.ctrlKey) return;

    const dom = this.getDom();
    if (!dom) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    const now = Date.now();
    if (now - this.lastWheelTime > 150) {
      this.wheelAccumulator = 0;
    }
    this.lastWheelTime = now;

    let delta = event.deltaY;
    if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
      delta *= 33.33;
    } else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
      delta *= 100;
    }

    this.wheelAccumulator += delta;
    let pagesToMove = 0;
    while (this.wheelAccumulator >= 60) {
      pagesToMove++;
      this.wheelAccumulator -= 100;
    }
    while (this.wheelAccumulator <= -60) {
      pagesToMove--;
      this.wheelAccumulator += 100;
    }

    if (pagesToMove > 0) {
      for (let i = 0; i < pagesToMove; i++) goToNextArea(dom.scrollerEl);
    } else if (pagesToMove < 0) {
      for (let i = 0; i < -pagesToMove; i++) goToPreviousArea(dom.scrollerEl);
    }
  };

  private handleScrollerMouseDown = (event: MouseEvent): void => {
    if (event.detail >= 2) {
      event.preventDefault();
    }
    // Desktop left+right mouse chord toggles viewer
    if (event.buttons === 3) {
      event.preventDefault();
      this.actions.onToggleImmersive();
    }
  };

  private handleScrollerClick = (event: MouseEvent): void => {
    const dom = this.getDom();
    if (!dom) return;

    const prefs = this.store.getPreferences();
    const uiMode = this.store.getEffectiveUIMode();
    const scroller = dom.scrollerEl;

    if (uiMode === 'mobile') {
      const width = scroller.clientWidth || window.innerWidth || 1;
      const xRatio = event.clientX / width;
      const isCenterZone = xRatio >= 0.425 && xRatio <= 0.575;
      const now = Date.now();

      if (now - this.lastMobileTapTime < 300 && isCenterZone) {
        this.store.toggleMobileMenu();
        this.lastMobileTapTime = 0;
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      this.lastMobileTapTime = now;

      if (isCenterZone) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      if (prefs.webtoonMode) return;

      event.preventDefault();
      event.stopPropagation();
      if (xRatio < 0.425) {
        goToPreviousArea(scroller);
      } else {
        goToNextArea(scroller);
      }
      return;
    }

    // Desktop click navigation in Page Mode
    if (prefs.webtoonMode || event.button !== 0) return;
    const height = scroller.clientHeight || window.innerHeight;
    if (!height) return;

    event.preventDefault();
    if (event.clientY < height / 2) {
      goToPreviousArea(scroller);
    } else {
      goToNextArea(scroller);
    }
  };
}
