import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewerInputController } from '@/reader/core/input-controller';
import { ConcurrentImageQueue } from '@/reader/services/image-queue';
import { findCenterCrossingRow } from '@/reader/services/scroll-geometry';
import { ViewerStore } from '@/reader/services/store';

interface ControlledMockImage {
  src: string;
  decoding: string;
  naturalWidth: number;
  naturalHeight: number;
  onload: (() => void) | null;
  onerror: (() => void) | null;
}

describe('Reader loading and input', () => {
  const OriginalImage = globalThis.Image;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    history.replaceState(null, '', '/webtoon/100/1');
  });

  afterEach(() => {
    globalThis.Image = OriginalImage;
    vi.restoreAllMocks();
  });

  it('schedules images Viewport-First around focusIndex, retargets on scroll, and prioritizes retries', () => {
    const requestedSrcs: string[] = [];
    const pendingBySrc = new Map<string, ControlledMockImage>();

    class MockImage implements ControlledMockImage {
      private _src = '';
      decoding = 'async';
      naturalWidth = 800;
      naturalHeight = 1200;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      get src(): string {
        return this._src;
      }

      set src(value: string) {
        this._src = value;
        requestedSrcs.push(value);
        pendingBySrc.set(value, this);
      }
    }

    globalThis.Image = MockImage as unknown as typeof Image;

    const loadedIndices: number[] = [];
    const errorIndices: number[] = [];
    const queue = new ConcurrentImageQueue(
      {
        onLoaded: ({ index }) => loadedIndices.push(index),
        onError: (index) => errorIndices.push(index)
      },
      3
    );

    const urls = Array.from({ length: 100 }, (_, i) => `https://cdn.example.com/p/${i}.webp`);

    // User opens viewer midway through chapter at page 50
    queue.loadChapter(urls, 50);

    // Concurrency=3 must immediately start 50 (cost 0), 51 (cost 1), 52 (cost 2) — NOT 0, 1, 2!
    expect(requestedSrcs).toEqual([urls[50], urls[51], urls[52]]);

    // Finish 50 -> next closest is 49 (|-1|*2 + 0.5 = 2.5 < 53's cost 3)
    pendingBySrc.get(urls[50])?.onload?.();
    expect(loadedIndices).toEqual([50]);
    expect(requestedSrcs[3]).toBe(urls[49]);

    // User scrolls rapidly to page 85 -> dynamic retargeting!
    queue.setFocusIndex(85);
    pendingBySrc.get(urls[51])?.onload?.();
    expect(requestedSrcs[4]).toBe(urls[85]);

    // Simulate error on page 85 and explicit retry jumping ahead of normal queue
    const failedImg = pendingBySrc.get(urls[85]);
    failedImg?.onerror?.();
    expect(errorIndices).toEqual([85]);

    queue.retryPage(85);
    // Free a slot by finishing 52 -> retry of 85 must fire immediately with cache-busting _retry=1
    pendingBySrc.get(urls[52])?.onload?.();
    expect(requestedSrcs[requestedSrcs.length - 1]).toBe(`${urls[85]}?_retry=1`);
  });

  it('bounds prefetch on long chapters and invalidates pending loads on exit', () => {
    const created: HTMLImageElement[] = [];
    const loaded = vi.fn();
    const queue = new ConcurrentImageQueue({ onLoaded: loaded, onError: vi.fn() }, 3, () => {
      const img = document.createElement('img');
      Object.defineProperties(img, {naturalWidth:{value:300}, naturalHeight:{value:400}});
      Object.defineProperty(img, 'decode', {value:undefined});
      created.push(img);
      return img;
    });
    queue.loadChapter(Array.from({length: 2000}, (_, i) => 'https://cdn.test/' + i), 800);
    expect(created).toHaveLength(3);
    for (const img of created) img.dispatchEvent(new Event('load'));
    expect(created).toHaveLength(12);
    queue.setFocusIndex(1500);
    expect(created[12].src).toBe('https://cdn.test/1500');
    const late = created[12].onload;
    queue.cancel();
    late?.call(created[12], new Event('load'));
    expect(loaded).toHaveBeenCalledTimes(12);
    expect(created[12].getAttribute('src')).toBeNull();
  });

  it('locates center-crossing 1P and 2P flex rows in O(log N) layout reads', () => {
    let rectReadCount = 0;

    // Build 200 pages arranged as 100 2-page spread rows, each 600px tall; viewport height = 600px (center = 300px)
    // Suppose row 63 (pages 126 and 127) spans y = [100, 700], crossing center = 300.
    const elements = Array.from({ length: 200 }, (_, idx) => {
      const el = document.createElement('div');
      const rowIdx = Math.floor(idx / 2);
      const y = (rowIdx - 63) * 600 + 100;
      el.getBoundingClientRect = () => {
        rectReadCount++;
        return {
          x: (idx % 2) * 400,
          y,
          top: y,
          bottom: y + 600,
          left: (idx % 2) * 400,
          right: (idx % 2) * 400 + 400,
          width: 400,
          height: 600,
          toJSON: () => ({})
        } as DOMRect;
      };
      return el;
    });

    const row = findCenterCrossingRow(elements, 600);
    expect(row.map((r) => r.page)).toEqual([elements[126], elements[127]]);
    // Binary search over 200 items (~8 probes) + neighbor expansion (~3 probes) << 200 linear scans
    expect(rectReadCount).toBeLessThanOrEqual(14);
  });

  it('intercepts shortcuts in capture phase and preempts host bubble keydown listeners (preserving Fullscreen SPA)', () => {
    const store = new ViewerStore('ntk-webtoon');
    store.setModeFlags({ isImmersive: true });

    let navigatedDir: '이전화' | '다음화' | null = null;
    const controller = new ViewerInputController(
      store,
      {
        onToggleImmersive: () => {},
        onToggleFullscreenPref: () => {},
        onDownload: () => {},
        onRetryFailed: () => {},
        onNavigateSeries: (dir) => {
          navigatedDir = dir;
        }
      },
      () => null,
      () => null
    );

    // Simulate Newtoki's bubble-phase window keydown listener that triggers hard reload via location.assign
    const hostBubbleListener = vi.fn();
    window.addEventListener('keydown', hostBubbleListener);

    const arrowEvent = new KeyboardEvent('keydown', {
      code: 'ArrowRight',
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true
    });
    window.dispatchEvent(arrowEvent);

    expect(navigatedDir).toBe('다음화');
    expect(arrowEvent.defaultPrevented).toBe(true);
    expect(hostBubbleListener).not.toHaveBeenCalled();

    window.removeEventListener('keydown', hostBubbleListener);
    controller.dispose();
  });

});
