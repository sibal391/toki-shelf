type Stage = 'root' | 'open' | 'remount' | 'request' | 'load' | 'decode' | 'visible' | 'error' | 'record';

// In-memory totals for a single visit. Never store source addresses or reading history.
class ReaderDiagnostics {
  private started = performance.now();
  private counts = new Map<Stage, { count: number; firstMs: number }>();
  private readonly frames = new Float32Array(1200);
  private samples = 0;
  private slots = 0;
  private pending = 0;

  reset() {
    this.counts.clear();
    this.samples = 0;
    this.started = performance.now();
    this.pending = this.slots = 0;
  }

  sources(urls: string[]) {
    this.slots = urls.length;
    this.pending = urls.filter(url => !url).length;
  }

  mark(stage: Stage) {
    const entry = this.counts.get(stage);
    if (entry) entry.count++;
    else this.counts.set(stage, {count: 1, firstMs: Math.round(performance.now() - this.started)});
  }

  sampleFrame(elapsed: number) {
    if (elapsed > 0) this.frames[this.samples++ % this.frames.length] = elapsed;
  }

  summary() {
    const frames = this.frames.slice(0, this.samples).sort();
    const ms = (p: number) => frames[Math.ceil(p * frames.length) - 1].toFixed(1) + 'ms';
    const frameSummary = frames.length
      ? ['자동스크롤 프레임 간격 ' + frames.length + '개', 'p95 ' + ms(.95) + ' · p99 ' + ms(.99) + ' · 최장 ' + ms(1)]
      : [];
    return ['토끼책장 · 현재 회차 진단', '쪽 ' + this.slots + ' · 원본 대기 ' + this.pending,
      ...frameSummary,
      ...Array.from(this.counts, ([stage, item]) => stage + ' × ' + item.count + ' (첫 발생 +' + item.firstMs + 'ms)')].join('\n');
  }
}

export const readerDiagnostics = new ReaderDiagnostics();
