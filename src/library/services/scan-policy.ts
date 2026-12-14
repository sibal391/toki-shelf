import type { RuntimeBookmark } from '../domain/bookmark';
import { getTTL } from '../parsers/date';

const DAY = 86_400_000;
const WEEK = 7 * DAY;
export const AUTO_SCAN_INTERVAL = 15 * 60_000;

// Use the same clock and denominator for eligibility and ranking. A new work
// is immediately eligible without treating its wait as time since 1970.
export function elapsedIntervals(item: RuntimeBookmark, now: number): number {
  const elapsed = Math.max(0, now - (item.lastScannedAt ?? item.addedAt));
  const intervals = elapsed / getTTL(item, now);
  return item.lastScannedAt == null ? Math.max(1, intervals) : intervals;
}

// Deadlines outrank popularity. The weekly signal is a tie breaker, not a published timestamp.
export function scanPriority(item: RuntimeBookmark, now: number, due = elapsedIntervals(item, now)): number {
  if (due >= 3) return 100 + due;
  const published = item.exactUpdatedAt || item.parsedUpdatedAt;
  const age = published ? Math.max(0, now - published) : 0;
  const phase = Math.min(age % WEEK, WEEK - age % WEEK);
  const periodic = age >= 5 * DAY && age <= 4 * WEEK ? Math.exp(-.5 * (phase / (.5 * DAY)) ** 2) : 0;
  return due + 2 * Number(!!item.lastReadEp) + periodic +
    Number(!!item.paidEps.length) - Number(item.status === 'completed');
}

// For offline comparison only. Condition on the last negative check, not on the present.
// A Weibull renewal model with a known last release. Unknown times must not train this model.
export function renewalProbability(age: number, elapsed: number, period: number, shape: number): number {
  if (age <= 0 || elapsed <= 0 || period <= 0 || shape <= 0) return 0;
  const cumulative = (t: number) => (Math.max(0, t) / period) ** shape;
  return -Math.expm1(cumulative(age - elapsed) - cumulative(age));
}

// Concurrency bounds outstanding downloads. The separate start rate prevents
// short responses (including pagers and recovery) from causing request bursts.
export const MAX_WORKERS = 15;
export const REQUEST_INTERVAL = 50;
export const BURST = 2;
const BACKOFF_INTERVAL = 250;
const SLOW_RESPONSE_MS = 4000;

export class RequestBudget {
  private active = 0;
  private limit = BURST;
  private interval = REQUEST_INTERVAL;
  private tokens = BURST;
  private last = performance.now();
  private healthy = 0;
  private queue: {resolve: () => void; reject: (reason: unknown) => void}[] = [];
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly signal: AbortSignal) {
    signal.addEventListener('abort', () => {
      clearTimeout(this.timer);
      for (const waiter of this.queue.splice(0)) waiter.reject(signal.reason);
    }, {once:true});
  }

  take(): Promise<void> {
    this.signal.throwIfAborted();
    return new Promise<void>((resolve,reject) => {
      this.queue.push({resolve,reject});
      this.drain();
    });
  }

  release(success: boolean, durationMs: number): void {
    this.active--;
    if (this.signal.aborted) return;
    if (!success || durationMs > SLOW_RESPONSE_MS) {
      this.limit = Math.max(1, Math.floor(this.limit / 2));
      this.healthy = 0;
      this.interval = BACKOFF_INTERVAL;
      this.tokens = 0;
      this.last = performance.now();
      clearTimeout(this.timer);
      this.timer = undefined;
    } else if (this.interval === REQUEST_INTERVAL || ++this.healthy >= 3) {
      this.limit = Math.min(MAX_WORKERS, this.limit + 1);
      this.interval = Math.max(REQUEST_INTERVAL, this.interval / 2);
      this.healthy = 0;
    }
    this.drain();
  }

  // One FIFO and one wake-up for the whole scan, even with 15 pending workers.
  private drain(): void {
    if (this.timer !== undefined || !this.queue.length || this.active >= this.limit) return;
    const now = performance.now();
    this.tokens = Math.min(BURST, this.tokens + (now - this.last) / this.interval);
    this.last = now;
    while (this.queue.length && this.active < this.limit && this.tokens >= 1) {
      this.tokens--;
      this.active++;
      this.queue.shift()!.resolve();
    }
    if (this.queue.length && this.active < this.limit) {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.drain();
      }, Math.max(1, Math.ceil((1 - this.tokens) * this.interval)));
    }
  }
}

export function retryDelay(header: string | null, now: number): number {
  if (!header) return 0;
  const ms = /^\d+$/.test(header.trim()) ? Number(header) * 1000 : Date.parse(header) - now;
  return Number.isFinite(ms) ? Math.max(0, ms) : 0;
}
