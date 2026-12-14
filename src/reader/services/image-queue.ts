import { restricted } from '@/platform/network';

export interface ImageLoadResult {
  index: number;
  url: string;
  width: number;
  height: number;
}

export interface ImageQueueCallbacks {
  onLoaded: (result: ImageLoadResult) => void;
  onError: (index: number, url: string, retryCount: number) => void;
  onRelease?: (index: number) => void;
  onStage?: (stage: 'request' | 'load' | 'decode' | 'error') => void;
}

type Job = {
  key: string;
  index: number;
  url: string;
  phase: 'idle' | 'fetch' | 'decode' | 'ready' | 'error';
  attempt: number;
  bytes: number;
  abort?: () => void;
};

const MAX_RETRIES = 3;
const MAX_DECODING = 2;
const MIB = 1024 * 1024;

export function prefetchOffsets(speed: number, latency: number, averageBytes: number, budget: number) {
  // speed is measured in logical pages per second, latency in seconds.
  const capacity = Math.max(3, Math.min(12, Math.floor(budget / Math.max(1, averageBytes))));
  const ahead = Math.min(8, Math.max(2, Math.ceil(Math.abs(speed) * latency) + 2));
  const direction = speed < 0 ? -1 : 1;
  const offsets = [0, 1, 2, -1, 3, 4, -2, 5, 6, -3, 7, 8];
  return offsets.filter(n => n <= ahead && n >= -Math.ceil(ahead / 3))
    .slice(0, capacity).map(n => n * direction);
}

// Each job belongs to one slot, not one URL. Retain in-flight decodes across inserts.
export class ConcurrentImageQueue {
  private jobs: Job[] = [];
  private focusIndex = 0;
  private running = new Set<Job>();
  private decoding = new Set<Job>();
  private decodeQueue = new Map<Job, () => void>();
  private retries = new Set<Job>();
  private focusedAt = 0;
  private speed = 0;
  private samples: number[] = [];
  private avgBytes = 4 * MIB;
  private retained = 0;
  private ready = new Set<Job>();
  private budget = 128 * MIB;
  private adaptive = false;
  private window: number[] = [];
  private visible: number[] = [];
  private starts: number[] = [];
  private wake?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly callbacks: ImageQueueCallbacks,
    private readonly maxConcurrency = 3,
    private readonly imageForPage?: (index: number) => HTMLImageElement | undefined
  ) {}

  loadChapter(urls: readonly string[], focus = 0): void {
    this.cancel();
    this.reconcile(urls.map((url, i) => ({key: String(i), url})), focus);
  }

  configure(mobile: boolean): void {
    this.adaptive = true;
    this.budget = (mobile ? 64 : 128) * MIB;
  }

  reconcile(sources: readonly {key: string; url: string}[], focus: number): void {
    const old = new Map(this.jobs.map(job => [job.key, job]));
    this.jobs = sources.map(({key, url}, index) => {
      const previous = old.get(key);
      if (previous?.url === url) {
        old.delete(key);
        previous.index = index;
        return previous;
      }
      return {key, url, index, phase: 'idle', bytes: 0, attempt: 0};
    });
    for (const job of old.values()) this.drop(job);
    this.setFocusIndex(focus, true);
  }

  setVisibleIndices(indices: number[]): void {
    this.visible = indices.filter(i => !!this.jobs[i]);
    this.trim();
    this.drain();
  }

  setFocusIndex(index: number, force = false): void {
    if (!Number.isFinite(index)) return;
    const focus = Math.max(0, Math.min(this.jobs.length - 1, Math.floor(index)));
    if (!force && focus === this.focusIndex) return;
    const now = performance.now();
    if (this.focusedAt && focus !== this.focusIndex) {
      this.speed = (focus - this.focusIndex) * 1000 / Math.max(40, now - this.focusedAt);
    }
    this.focusedAt = now;
    this.focusIndex = focus;
    const latency = this.samples.toSorted((a,b) => a - b)[Math.ceil(this.samples.length * .95) - 1] ?? .65;
    this.window = prefetchOffsets(this.adaptive ? this.speed : 10, this.adaptive ? latency : 1,
      this.avgBytes, this.budget).map(offset => focus + offset);
    for (const job of this.running) {
      if (Math.abs(job.index - focus) > 12 && !job.attempt && this.adaptive) this.drop(job);
    }
    this.trim();
    this.drain();
  }

  cancel(): void {
    clearTimeout(this.wake);
    this.wake = undefined;
    for (const job of this.jobs) this.drop(job);
    this.jobs = [];
    this.window = [];
    this.visible = [];
    this.starts = [];
    this.focusedAt = this.speed = 0;
  }

  retryPage(index: number): void {
    const job = this.jobs[index];
    if (job?.phase !== 'error') return;
    if (job.attempt >= MAX_RETRIES || restricted()) {
      this.callbacks.onError(index, job.url, job.attempt);
      return;
    }
    this.retries.add(job);
    this.drain();
  }

  retryAllFailed(): void {
    for (const job of this.jobs) if (job.phase === 'error') this.retryPage(job.index);
  }

  private drop(job: Job): void {
    job.abort?.();
    this.running.delete(job);
    this.decoding.delete(job);
    this.decodeQueue.delete(job);
    this.retries.delete(job);
    this.ready.delete(job);
    this.retained -= job.bytes;
    job.bytes = 0;
    job.phase = 'idle';
  }

  private trim(): void {
    if (!this.adaptive || this.retained <= this.budget && this.ready.size <= 32) return;
    const distance = (job: Job) => Math.abs(job.index - this.focusIndex);
    for (const job of [...this.ready].sort((a,b) => distance(b) - distance(a))) {
      if (this.retained <= this.budget && this.ready.size <= 32) break;
      if (distance(job) <= 1 || this.window.includes(job.index) || this.visible.includes(job.index)) continue;
      this.drop(job);
      this.callbacks.onRelease?.(job.index);
    }
  }

  private drain(): void {
    while (this.decoding.size < MAX_DECODING && this.decodeQueue.size) {
      const entry = this.decodeQueue.entries().next().value;
      if (!entry) break;
      this.decodeQueue.delete(entry[0]);
      this.decoding.add(entry[0]);
      entry[1]();
    }
    if (restricted()) return;
    while (this.running.size < this.maxConcurrency) {
      const offsets = [this.focusIndex, ...this.visible, ...this.window];
      const job = this.retries.values().next().value ?? offsets.map(i => this.jobs[i])
        .find(j => j?.url && j.phase === 'idle');
      if (!job) return;
      const now = performance.now();
      if (this.adaptive) {
        this.starts = this.starts.filter(t => now - t < 1000);
        if (this.starts.length >= 12) {
          this.wake ??= setTimeout(() => { this.wake = undefined; this.drain(); }, Math.ceil(this.starts[0] + 1000 - now));
          return;
        }
        this.starts.push(now);
      }
      if (this.retries.delete(job)) job.attempt++;
      this.start(job, now);
    }
  }

  private start(job: Job, started: number): void {
    const img = this.imageForPage?.(job.index) ?? new Image();
    this.running.add(job);
    job.phase = 'fetch';
    img.fetchPriority = job.index === this.focusIndex ? 'high' : 'auto';
    img.decoding = 'async';
    let valid = true;
    const deadline = setTimeout(() => finish(false), 18000);
    const release = () => {
      valid = false;
      clearTimeout(deadline);
      img.onload = img.onerror = null;
      job.abort = undefined;
    };
    job.abort = () => { release(); img.removeAttribute?.('src'); };
    const finish = (ok: boolean) => {
      if (!valid) return;
      release();
      this.running.delete(job);
      this.decoding.delete(job);
      this.decodeQueue.delete(job);
      if (ok) {
        job.phase = 'ready';
        this.samples.push((performance.now() - started) / 1000);
        if (this.samples.length > 32) this.samples.shift();
        job.bytes = img.naturalWidth * img.naturalHeight * 4;
        this.retained += job.bytes;
        this.ready.add(job);
        if (job.bytes > 0) this.avgBytes += (job.bytes - this.avgBytes) * .25;
        this.callbacks.onLoaded({index:job.index, url:job.url, width:img.naturalWidth, height:img.naturalHeight});
        this.trim();
      } else {
        job.phase = 'error';
        this.callbacks.onStage?.('error');
        this.callbacks.onError(job.index, job.url, job.attempt);
      }
      this.drain();
    };
    img.onload = () => {
      if (!valid || job.phase !== 'fetch') return;
      this.callbacks.onStage?.('load');
      if (!img.naturalWidth || !img.naturalHeight) return finish(false);
      if (typeof img.decode !== 'function') return finish(true);
      job.phase = 'decode';
      this.decodeQueue.set(job, () => {
        void img.decode().then(() => {
          if (!valid) return;
          this.callbacks.onStage?.('decode');
          finish(true);
        }, () => finish(false));
      });
      this.drain();
    };
    img.onerror = () => finish(false);
    this.callbacks.onStage?.('request');
    const { url, attempt } = job;
    img.src = attempt && !/[?#]/.test(url) && !url.startsWith('blob:') ? url + '?_retry=' + attempt : url;
  }
}
