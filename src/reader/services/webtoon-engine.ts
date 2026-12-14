import { readerDiagnostics } from '../diagnostics';
import type { ViewerStore } from './store';

export class WebtoonScrollEngine {
  private scroller: HTMLElement | null = null;
  private rafId: number | null = null;
  private velocity = 0;
  private targetTop?: number;
  private lastFrameTime = 0;
  private fingers = false;
  private waiting = false;
  private touchPointers = new Set<number>();
  private resumeTimer?: ReturnType<typeof setTimeout>;
  private events?: AbortController;
  private wakePending = false;
  private heldDirections = new Set<'next' | 'prev'>();
  private wakeLock: WakeLockSentinel | null = null;
  private readonly unsubscribe: (() => void)[];

  constructor(private readonly store: ViewerStore) {
    this.unsubscribe = (['preferences', 'mode', 'overlay', 'status'] as const)
      .map(topic => store.subscribe(topic, () => this.syncLifecycle()));
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  attach(scroller: HTMLElement): void {
    if (this.scroller === scroller) return;
    this.detach();
    this.scroller = scroller;
    this.events = new AbortController();
    const options = { passive: true, signal: this.events.signal };
    scroller.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') return;
      this.touchPointers.add(event.pointerId);
      this.yieldToUser();
    }, options);
    const finish = (event: PointerEvent) => {
      if (this.touchPointers.delete(event.pointerId)) this.waitForRest();
    };
    window.addEventListener('pointerup', finish, options);
    window.addEventListener('pointercancel', finish, options);
    scroller.addEventListener('touchstart', () => {
      this.fingers = true;
      this.yieldToUser();
    }, options);
    const lift = (event: TouchEvent) => {
      this.fingers = !!event.touches?.length;
      this.waitForRest();
    };
    scroller.addEventListener('touchend', lift, options);
    scroller.addEventListener('touchcancel', lift, options);
    scroller.addEventListener('wheel', () => { this.yieldToUser(); this.waitForRest(); }, options);
    scroller.addEventListener('scroll', () => { if (this.waiting) this.waitForRest(); }, options);
    scroller.addEventListener('scrollend', () => { if (this.waiting) this.waitForRest(90); }, options);
    window.addEventListener('blur', () => this.clearKeyHolds(), options);
    window.visualViewport?.addEventListener('resize', this.handleVisibilityChange, options);
    this.syncLifecycle();
  }

  detach(): void {
    this.events?.abort();
    this.scroller = null;
    this.resetInteraction();
    this.stopLoop();
    this.releaseWakeLock();
  }

  dispose(): void {
    this.detach();
    for (const unsubscribe of this.unsubscribe) unsubscribe();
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
    this.yieldToUser();
    this.waitForRest();
    this.scroller.scrollBy({ top: direction === 'next' ? step : -step, behavior: 'smooth' });
  }

  clearKeyHolds(): void {
    this.heldDirections.clear();
  }

  private isActiveWebtoon(): boolean {
    const prefs = this.store.getPreferences();
    return Boolean(this.scroller && this.store.getIsImmersive() && prefs.webtoonMode && !document.hidden &&
      !this.store.getIsSettingsOpen() && this.store.getStatus() === 'complete' && (window.visualViewport?.scale ?? 1) <= 1.01);
  }

  private syncLifecycle(): void {
    const prefs = this.store.getPreferences();
    const active = this.isActiveWebtoon();
    if (!active) {
      if (!this.store.getIsImmersive() || document.hidden) this.resetInteraction();
      this.heldDirections.clear();
      this.velocity = 0;
      this.targetTop = undefined;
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

  private handleVisibilityChange = (): void => this.syncLifecycle();

  private async requestWakeLock(): Promise<void> {
    if (this.wakeLock || this.wakePending || !('wakeLock' in navigator)) return;
    this.wakePending = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!this.isActiveWebtoon() || !this.store.getPreferences().webtoonAutoScroll) {
        await lock.release();
        return;
      }
      this.wakeLock = lock;
      lock.addEventListener('release', () => {
        if (this.wakeLock === lock) this.wakeLock = null;
      });
    } catch { /* Reading remains available without a wake lock. */ }
    finally { this.wakePending = false; }
  }

  private releaseWakeLock(): void {
    if (this.wakeLock) {
      this.wakeLock.release().catch(() => {});
      this.wakeLock = null;
    }
  }

  private resetInteraction(): void {
    clearTimeout(this.resumeTimer);
    this.fingers = this.waiting = false;
    this.touchPointers.clear();
  }

  private yieldToUser(): void {
    clearTimeout(this.resumeTimer);
    this.waiting = true;
    this.stopLoop();
    this.heldDirections.clear();
    this.velocity = 0;
    this.targetTop = undefined;
  }

  private waitForRest(ms = 210): void {
    if (!this.waiting || this.fingers || this.touchPointers.size) return;
    clearTimeout(this.resumeTimer);
    this.resumeTimer = setTimeout(() => {
      this.waiting = false;
      this.syncLifecycle();
    }, ms);
  }

  private ensureLoopRunning(): void {
    if (this.rafId !== null || this.waiting || !this.isActiveWebtoon()) return;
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
    if (prefs.webtoonAutoScroll) readerDiagnostics.sampleFrame(now - this.lastFrameTime);
    const dt = Math.min(Math.max(0, now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    let targetVelocity = 0;
    if (this.heldDirections.has('next')) {
      targetVelocity = 1200 * prefs.webtoonScrollSpeed;
    } else if (this.heldDirections.has('prev')) {
      targetVelocity = -1200 * prefs.webtoonScrollSpeed;
    } else if (prefs.webtoonAutoScroll) {
      targetVelocity = 400 * prefs.webtoonScrollSpeed;
    }

    // Exact integral of dv/dt = k(target - v). Preserve fractional pixels at 90/120 Hz.
    const k = -60 * Math.log(targetVelocity ? .85 : Math.max(.01, Math.min(.999, prefs.webtoonFriction)));
    const gain = -Math.expm1(-k * dt);
    const distance = targetVelocity * dt + (this.velocity - targetVelocity) * gain / k;
    this.velocity += (targetVelocity - this.velocity) * gain;
    // CSS pixels do not necessarily land on device pixels. Integrate absolute position
    // so rounding a scroll command cannot accumulate into a different reading speed.
    const actual = this.scroller.scrollTop;
    if (this.targetTop == null || Math.abs(this.targetTop - actual) > 1) this.targetTop = actual;
    this.targetTop += distance;
    if (Math.abs(distance) > .001) {
      this.scroller.scrollTo({top: this.targetTop, behavior:'instant'});
    }
    const shouldContinue =
      prefs.webtoonAutoScroll || this.heldDirections.size > 0 || Math.abs(this.velocity) > 0.1;
    if (shouldContinue) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.velocity = 0;
      this.targetTop = undefined;
    }
  };
}
