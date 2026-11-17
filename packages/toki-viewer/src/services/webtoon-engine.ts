import type { ViewerStore } from './store';

export class WebtoonScrollEngine {
  private scroller: HTMLElement | null = null;
  private rafId: number | null = null;
  private velocity = 0;
  private subpixelAccumulator = 0;
  private lastFrameTime = 0;
  private isTouching = false;
  private heldDirections = new Set<'next' | 'prev'>();
  private wakeLock: WakeLockSentinel | null = null;
  private unsubStore: (() => void) | null = null;

  constructor(private readonly store: ViewerStore) {
    this.unsubStore = this.store.subscribe('preferences', () => {
      this.syncLifecycle();
    });
    this.store.subscribe('mode', () => {
      this.syncLifecycle();
    });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  attach(scroller: HTMLElement): void {
    if (this.scroller === scroller) return;
    this.detach();
    this.scroller = scroller;
    scroller.addEventListener('wheel', this.handleWheel, { passive: false });
    scroller.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    scroller.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    scroller.addEventListener('touchcancel', this.handleTouchEnd, { passive: true });
    this.syncLifecycle();
  }

  detach(): void {
    if (this.scroller) {
      this.scroller.removeEventListener('wheel', this.handleWheel);
      this.scroller.removeEventListener('touchstart', this.handleTouchStart);
      this.scroller.removeEventListener('touchend', this.handleTouchEnd);
      this.scroller.removeEventListener('touchcancel', this.handleTouchEnd);
      this.scroller = null;
    }
    this.stopLoop();
    this.releaseWakeLock();
  }

  dispose(): void {
    this.detach();
    this.unsubStore?.();
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  setKeyHold(direction: 'next' | 'prev', pressed: boolean, isRepeat: boolean): void {
    const prefs = this.store.getPreferences();
    if (!prefs.webtoonMode || !this.store.getIsImmersive()) return;

    if (pressed) {
      if (!isRepeat) {
        this.velocity += (direction === 'next' ? 15 : -15) * prefs.webtoonScrollSpeed;
      }
      this.heldDirections.add(direction);
      this.ensureLoopRunning();
    } else {
      this.heldDirections.delete(direction);
    }
  }

  nudgeScroll(direction: 'next' | 'prev'): void {
    const prefs = this.store.getPreferences();
    if (!prefs.webtoonMode || !this.scroller) return;
    const step = (this.scroller.clientHeight || window.innerHeight) * 0.75;
    this.scroller.scrollBy({ top: direction === 'next' ? step : -step, behavior: 'smooth' });
  }

  clearKeyHolds(): void {
    this.heldDirections.clear();
  }

  private isActiveWebtoon(): boolean {
    const prefs = this.store.getPreferences();
    return Boolean(this.scroller && this.store.getIsImmersive() && prefs.webtoonMode);
  }

  private syncLifecycle(): void {
    const prefs = this.store.getPreferences();
    const active = this.isActiveWebtoon();
    if (!active) {
      this.heldDirections.clear();
      this.velocity = 0;
      this.subpixelAccumulator = 0;
      this.stopLoop();
      this.releaseWakeLock();
      return;
    }

    if (prefs.webtoonAutoScroll) {
      this.requestWakeLock();
      this.ensureLoopRunning();
    } else {
      this.releaseWakeLock();
      if (this.heldDirections.size === 0 && Math.abs(this.velocity) < 0.1) {
        this.stopLoop();
      }
    }
  }

  private handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') {
      const prefs = this.store.getPreferences();
      if (this.isActiveWebtoon() && prefs.webtoonAutoScroll) {
        this.requestWakeLock();
      }
    }
  };

  private async requestWakeLock(): Promise<void> {
    if (this.wakeLock || !('wakeLock' in navigator)) return;
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
      this.wakeLock.addEventListener('release', () => {
        this.wakeLock = null;
      });
    } catch {
      // Ignore WakeLock permission rejections
    }
  }

  private releaseWakeLock(): void {
    if (this.wakeLock) {
      this.wakeLock.release().catch(() => {});
      this.wakeLock = null;
    }
  }

  private handleTouchStart = (): void => {
    this.isTouching = true;
    this.velocity = 0;
    this.subpixelAccumulator = 0;
  };

  private handleTouchEnd = (): void => {
    this.isTouching = false;
    if (this.isActiveWebtoon() && this.store.getPreferences().webtoonAutoScroll) {
      this.ensureLoopRunning();
    }
  };

  private handleWheel = (event: WheelEvent): void => {
    if (!this.isActiveWebtoon() || event.ctrlKey) return;
    const prefs = this.store.getPreferences();
    const uiMode = this.store.getEffectiveUIMode();

    // On desktop without auto-scroll, allow native smooth wheel scrolling unless auto-scrolling or mobile physics
    if (uiMode === 'desktop' && !prefs.webtoonAutoScroll) {
      return;
    }

    event.preventDefault();
    if (!this.isTouching) {
      let dy = event.deltaY;
      if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) dy *= 33.33;
      else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) dy *= 100;

      const dampened = Math.sign(dy) * Math.pow(Math.abs(dy), 0.85) * 1.2;
      this.velocity += dampened;
      this.ensureLoopRunning();
    }
  };

  private ensureLoopRunning(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private tick = (now: number): void => {
    this.rafId = null;
    if (!this.scroller || !this.isActiveWebtoon()) return;

    const prefs = this.store.getPreferences();
    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    let targetVelocity = 0;
    if (this.heldDirections.has('next')) {
      targetVelocity = 1200 * prefs.webtoonScrollSpeed;
    } else if (this.heldDirections.has('prev')) {
      targetVelocity = -1200 * prefs.webtoonScrollSpeed;
    } else if (prefs.webtoonAutoScroll && !this.isTouching) {
      targetVelocity = 400 * prefs.webtoonScrollSpeed;
    }

    const lerpFactor = 1 - Math.pow(1 - 0.15, dt * 60);
    if (targetVelocity !== 0) {
      this.velocity += (targetVelocity - this.velocity) * lerpFactor;
    } else if (!this.isTouching) {
      this.velocity *= Math.pow(prefs.webtoonFriction, dt * 60);
    }

    if (!this.isTouching && Math.abs(this.velocity) > 0.1) {
      this.subpixelAccumulator += this.velocity * dt;
      const intDelta = Math.trunc(this.subpixelAccumulator);
      if (intDelta !== 0) {
        this.scroller.scrollBy(0, intDelta);
        this.subpixelAccumulator -= intDelta;
      }
    } else if (this.isTouching) {
      this.velocity = 0;
      this.subpixelAccumulator = 0;
    }

    const shouldContinue =
      prefs.webtoonAutoScroll || this.heldDirections.size > 0 || Math.abs(this.velocity) > 0.1;
    if (shouldContinue) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.velocity = 0;
      this.subpixelAccumulator = 0;
    }
  };
}
