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

export class ConcurrentImageQueue {
  private queue: QueueTask[] = [];
  private activeCount = 0;
  private generation = 0;
  private urls: string[] = [];
  private retryCounts = new Map<number, number>();
  private completedIndices = new Set<number>();
  private inFlightIndices = new Set<number>();

  constructor(
    private readonly callbacks: ImageQueueCallbacks,
    private readonly maxConcurrency: number = 3
  ) {}

  loadChapter(urls: string[]): void {
    this.cancel();
    this.urls = [...urls];
    this.queue = urls.map((url, index) => ({
      index,
      url,
      retryCount: 0,
      isRetry: false
    }));
    this.drain();
  }

  cancel(): void {
    this.generation++;
    this.queue = [];
    this.activeCount = 0;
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

    // Remove existing queued entry for same index if present, then priority-unshift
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

  private drain(): void {
    const gen = this.generation;
    while (this.activeCount < this.maxConcurrency && this.queue.length > 0) {
      const task = this.queue.shift();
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

      // Cache-busting on explicit error retry only
      if (task.isRetry && task.retryCount > 0) {
        const sep = task.url.includes('?') ? '&' : '?';
        img.src = `${task.url}${sep}_retry=${task.retryCount}`;
      } else {
        img.src = task.url;
      }
    }
  }
}
