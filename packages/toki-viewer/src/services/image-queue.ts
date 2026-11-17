export interface ImageLoadResult {
  index: number;
  url: string;
  width: number;
  height: number;
}

export interface ImageQueueCallbacks {
  onLoaded: (result: ImageLoadResult) => void;
  onError: (index: number, url: string, retryCount: number) => void;
}

interface QueueTask {
  index: number;
  url: string;
  retryCount: number;
  isRetry: boolean;
}

const MAX_RETRY_COUNT = 3;

/**
 * Viewport-First Priority Image Queue:
 * Prioritizes explicit retries first, then schedules pending pages by directional reading proximity
 * to the active viewport page (`focusIndex`, biasing forward pages `k, k+1, k+2` ahead of `k-1`).
 */
export class ConcurrentImageQueue {
  private queue: QueueTask[] = [];
  private activeCount = 0;
  private generation = 0;
  private focusIndex = 0;
  private urls: string[] = [];
  private retryCounts = new Map<number, number>();
  private completedIndices = new Set<number>();
  private inFlightIndices = new Set<number>();

  constructor(
    private readonly callbacks: ImageQueueCallbacks,
    private readonly maxConcurrency: number = 3
  ) {}

  loadChapter(urls: string[], initialFocusIndex = 0): void {
    this.cancel();
    this.focusIndex = Math.max(0, Math.min(urls.length - 1, initialFocusIndex));
    this.urls = [...urls];
    this.queue = urls.map((url, index) => ({
      index,
      url,
      retryCount: 0,
      isRetry: false
    }));
    this.drain();
  }

  setFocusIndex(index: number): void {
    if (!Number.isFinite(index)) return;
    this.focusIndex = Math.max(0, Math.floor(index));
  }

  getFocusIndex(): number {
    return this.focusIndex;
  }

  cancel(): void {
    this.generation++;
    this.queue = [];
    this.activeCount = 0;
    this.focusIndex = 0;
    this.retryCounts.clear();
    this.completedIndices.clear();
    this.inFlightIndices.clear();
  }

  retryPage(index: number): void {
    if (index < 0 || index >= this.urls.length) return;
    if (this.completedIndices.has(index) || this.inFlightIndices.has(index)) return;

    const currentRetries = this.retryCounts.get(index) ?? 0;
    if (currentRetries >= MAX_RETRY_COUNT) {
      this.callbacks.onError(index, this.urls[index], currentRetries);
      return;
    }

    const nextRetry = currentRetries + 1;
    this.retryCounts.set(index, nextRetry);

    this.queue = this.queue.filter((t) => t.index !== index);
    this.queue.unshift({
      index,
      url: this.urls[index],
      retryCount: nextRetry,
      isRetry: true
    });
    this.drain();
  }

  retryAllFailed(): void {
    for (let i = 0; i < this.urls.length; i++) {
      if (!this.completedIndices.has(i) && !this.inFlightIndices.has(i)) {
        const queued = this.queue.some((t) => t.index === i);
        if (!queued) {
          this.retryCounts.set(i, 0);
          this.queue.push({
            index: i,
            url: this.urls[i],
            retryCount: 0,
            isRetry: true
          });
        }
      }
    }
    this.drain();
  }

  private computePriorityCost(task: QueueTask): number {
    if (task.isRetry && task.retryCount > 0) {
      return -1000 + task.retryCount;
    }
    const delta = task.index - this.focusIndex;
    if (delta >= 0) {
      return delta;
    }
    // Slight forward bias: load focus, focus+1, focus+2 before focus-1
    return Math.abs(delta) * 2 + 0.5;
  }

  private dequeueBestTask(): QueueTask | undefined {
    if (this.queue.length === 0) return undefined;

    let bestIdx = 0;
    let bestCost = this.computePriorityCost(this.queue[0]);

    for (let i = 1; i < this.queue.length; i++) {
      const cost = this.computePriorityCost(this.queue[i]);
      if (cost < bestCost) {
        bestCost = cost;
        bestIdx = i;
        if (bestCost <= -999) break;
      }
    }

    const [picked] = this.queue.splice(bestIdx, 1);
    return picked;
  }

  private drain(): void {
    const gen = this.generation;
    while (this.activeCount < this.maxConcurrency && this.queue.length > 0) {
      const task = this.dequeueBestTask();
      if (!task) break;
      if (this.completedIndices.has(task.index)) continue;

      this.activeCount++;
      this.inFlightIndices.add(task.index);

      const img = new Image();
      img.decoding = 'async';

      img.onload = () => {
        if (gen !== this.generation) return;
        this.activeCount--;
        this.inFlightIndices.delete(task.index);
        this.completedIndices.add(task.index);
        this.callbacks.onLoaded({
          index: task.index,
          url: task.url,
          width: img.naturalWidth,
          height: img.naturalHeight
        });
        this.drain();
      };

      img.onerror = () => {
        if (gen !== this.generation) return;
        this.activeCount--;
        this.inFlightIndices.delete(task.index);
        this.callbacks.onError(task.index, task.url, task.retryCount);
        this.drain();
      };

      if (task.isRetry && task.retryCount > 0) {
        const sep = task.url.includes('?') ? '&' : '?';
        img.src = `${task.url}${sep}_retry=${task.retryCount}`;
      } else {
        img.src = task.url;
      }
    }
  }
}
