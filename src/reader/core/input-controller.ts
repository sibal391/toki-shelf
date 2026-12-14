import { isComicEpisodePath } from '@/site/route';
import type { ViewerAction } from '@/reader/domain/types';
import {
  getAbovePageIndex,
  goToNextArea,
  goToPreviousArea
} from '@/reader/services/scroll-geometry';
import type { ViewerStore } from '@/reader/services/store';
import type { WebtoonScrollEngine } from '@/reader/services/webtoon-engine';
import type { ViewerDom } from '@/reader/ui/viewer-dom';

export interface InputActionCallbacks {
  onToggleImmersive: () => void;
  onToggleFullscreenPref: () => void;
  onDownload: () => void;
  onRetryFailed: () => void;
  onNavigateSeries: (direction: '이전화' | '다음화') => void;
}

function isControl(path: EventTarget[]): boolean {
  return path.some(node => node instanceof HTMLElement &&
    (node.isContentEditable || node.matches('a,button,[role="button"],input,textarea,select')));
}

export class ViewerInputController {
  private wheelAccumulator = 0;
  private lastWheelTime = 0;
  private pointer?: { id: number; x: number; y: number; start: number; horizontal: boolean };
  private suppressClickUntil = 0;
  private gestures?: AbortController;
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

    this.gestures = new AbortController();
    const options = { signal: this.gestures.signal, passive: true };
    const scroller = dom.scrollerEl;
    const cancel = () => {
      if (this.pointer) this.suppressClickUntil = performance.now() + 360;
      this.pointer = undefined;
      dom.pagesEl.style.removeProperty('translate');
    };
    scroller.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || this.store.getPreferences().webtoonMode) return;
      if (!e.isPrimary || this.pointer || (window.visualViewport?.scale ?? 1) > 1.01) return cancel();
      this.suppressClickUntil = 0;
      this.pointer = {id: e.pointerId, x:e.clientX, y:e.clientY, start:e.timeStamp, horizontal:false};
    }, options);
    scroller.addEventListener('pointermove', e => {
      const start = this.pointer;
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!start.horizontal) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
        if (Math.abs(dx) < 1.3 * Math.abs(dy)) return cancel();
        start.horizontal = true;
        // Touch normally has implicit capture on the image. A transfer would send
        // lostpointercapture from that child while the swipe is still in progress.
        if (e.isTrusted && !(e.target instanceof Element && e.target.hasPointerCapture(e.pointerId))) {
          scroller.setPointerCapture?.(e.pointerId);
        }
      }
      dom.pagesEl.style.translate = Math.sign(dx) * Math.min(Math.abs(dx) * .65, 92) + 'px 0';
    }, options);
    scroller.addEventListener('pointerup', e => {
      const start = this.pointer;
      if (!start || start.id !== e.pointerId) return;
      if (!start.horizontal) { this.pointer = undefined; return; }
      const dx = e.clientX - start.x;
      const speed = Math.abs(dx) / Math.max(1, e.timeStamp - start.start);
      cancel();
      if (Math.abs(dx) < Math.min(80, scroller.clientWidth * .15) && !(Math.abs(dx) >= 22 && speed >= .45)) return;
      this.turn(scroller, dx < 0);
    }, options);
    scroller.addEventListener('pointercancel', cancel, options);
    scroller.addEventListener('lostpointercapture', event => {
      if (event.target === scroller && event.pointerId === this.pointer?.id) cancel();
    }, options);
    window.addEventListener('blur', cancel, options);
    dom.scrollerEl.addEventListener('wheel', this.handleScrollerWheel, { passive: false, capture: true });
    dom.scrollerEl.addEventListener('mousedown', this.handleScrollerMouseDown);
    dom.scrollerEl.addEventListener('click', this.handleScrollerClick);
  }

  private turn(scroller: HTMLElement, right: boolean): void {
    if (right === (this.store.getPreferences().pageDirection === 'leftToRight')) goToNextArea(scroller);
    else goToPreviousArea(scroller);
  }

  dispose(): void {
    this.gestures?.abort();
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
    if (dom?.settingsModal.isListeningForKey() ||
        document.getElementById('toki-overlay-host')?.shadowRoot?.querySelector('dialog[open]')) return;

    const path = event.composedPath();
    if (dom && this.store.getIsImmersive() && path.includes(dom.rootEl)) {
      // A range's native arrow handling needs its default action, while the site's
      // document listeners must never interpret that same arrow as a chapter jump.
      event.stopImmediatePropagation();
      if (event.code === 'Tab' || path[0] !== dom.scrollerEl) {
        dom.prepareKeyboardInput(event.code);
      }
    }

    if (event.code === 'Escape' && this.store.getIsSettingsOpen()) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      dom?.settingsModal.close();
      return;
    }

    if (event.isComposing || event.defaultPrevented || this.store.getIsSettingsOpen()) return;
    if (event.code === 'Escape' && this.store.getIsImmersive()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.actions.onToggleImmersive();
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey || isControl(path)) {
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
    const dom = this.getDom();
    if (dom && event.composedPath().includes(dom.rootEl)) event.stopImmediatePropagation();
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
        dom?.toast.show(`자동스크롤 ${next.toFixed(2)}x`, 'info', 550);
        return true;
      }

      case 'speedDown': {
        const next = Math.max(0.25, prefs.webtoonScrollSpeed - 0.25);
        this.store.setPreference('webtoonScrollSpeed', next);
        dom?.toast.show(`자동스크롤 ${next.toFixed(2)}x`, 'info', 550);
        return true;
      }

      case 'toggleAutoScroll': {
        const next = !prefs.webtoonAutoScroll;
        this.store.setPreference('webtoonAutoScroll', next);
        dom?.toast.show(next ? '자동스크롤 켬' : '자동스크롤 끔', 'info', 550);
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

    if (performance.now() < this.suppressClickUntil || (window.visualViewport?.scale ?? 1) > 1.01) return;
    if (uiMode === 'mobile' || ('pointerType' in event && event.pointerType === 'touch')) {
      const width = scroller.clientWidth || window.innerWidth || 1;
      const xRatio = event.clientX / width;
      const isCenterZone = xRatio >= .32 && xRatio <= .68;
      if (prefs.webtoonMode && !isCenterZone) return;
      event.preventDefault();
      event.stopPropagation();
      if (isCenterZone && uiMode === 'mobile') this.store.toggleMobileMenu();
      else if (!prefs.webtoonMode && !isCenterZone) this.turn(scroller, xRatio > .5);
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
