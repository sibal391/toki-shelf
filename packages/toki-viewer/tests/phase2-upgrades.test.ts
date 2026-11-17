import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { legacyAdapter } from '@/adapters/legacy-adapter';
import { TokiViewerApp } from '@/core/app';
import { ViewerInputController } from '@/core/input-controller';
import { TOKI_VIEWER_NAVIGATE_EVENT } from '@/domain/defaults';
import type { TokiViewerNavigateDetail } from '@/domain/types';
import { ConcurrentImageQueue } from '@/services/image-queue';
import { findCenterCrossingRow } from '@/services/scroll-geometry';
import { ViewerStore } from '@/services/store';

interface ControlledMockImage {
  src: string;
  decoding: string;
  naturalWidth: number;
  naturalHeight: number;
  onload: (() => void) | null;
  onerror: (() => void) | null;
}

describe('Phase 2 High-Ceiling Runtime Upgrades', () => {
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

  it('bridges legacy in-place navigation via popstate + toki:viewer-navigate without duplicate reload', async () => {
    // Prevent real Image network requests inside jsdom
    class InstantMockImage {
      src = '';
      decoding = 'async';
      naturalWidth = 720;
      naturalHeight = 1080;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
    }
    globalThis.Image = InstantMockImage as unknown as typeof Image;

    history.replaceState(null, '', '/webtoon/777/10');
    document.title = '테스트 웹툰 10화';
    document.body.innerHTML = `
      <div class="theme-viewer-wrap">
        <div class="theme-viewer-nav">
          <a href="/webtoon/777/9">이전화</a>
          <button class="toki-go-bookmark" id="toki-go-bookmark">책갈피</button>
          <a href="/webtoon/777/11">다음화</a>
        </div>
        <div class="theme-viewer-images">
          <img src="https://cdn.example.com/ep10/1.jpg" />
        </div>
      </div>
    `;

    const nextHtml = `
      <!doctype html>
      <html>
        <head><title>테스트 웹툰 11화</title></head>
        <body>
          <div class="theme-viewer-nav">
            <a href="/webtoon/777/10">이전화</a>
            <button class="theme-viewer-bookmark-btn">기본북마크</button>
            <a href="/webtoon/777/12">다음화</a>
          </div>
          <div class="theme-viewer-images">
            <img src="https://cdn.example.com/ep11/1.jpg" />
            <img src="https://cdn.example.com/ep11/2.jpg" />
          </div>
        </body>
      </html>
    `;

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(nextHtml, { status: 200, headers: { 'content-type': 'text/html' } })
    );

    const popstateSpy = vi.fn();
    const bridgeEvents: TokiViewerNavigateDetail[] = [];
    window.addEventListener('popstate', popstateSpy);
    window.addEventListener(TOKI_VIEWER_NAVIGATE_EVENT, (ev) => {
      bridgeEvents.push((ev as CustomEvent<TokiViewerNavigateDetail>).detail);
    });

    const app = new TokiViewerApp();
    app.init();
    await app.openImmersive();

    expect(bridgeEvents).toHaveLength(1);
    expect(bridgeEvents[0]).toMatchObject({
      pathname: '/webtoon/777/10',
      category: 'webtoon',
      workId: '777',
      episodeId: '10'
    });

    await app.navigateSeries('다음화');

    expect(location.pathname).toBe('/webtoon/777/11');
    expect(document.title).toBe('테스트 웹툰 11화');
    // Toki Marker bookmark button preserved across nav innerHTML replacement
    expect(document.getElementById('toki-go-bookmark')).not.toBeNull();
    // popstate fired once for Toki Marker's page-observer
    expect(popstateSpy).toHaveBeenCalledTimes(1);
    // toki:viewer-navigate fired exactly once for ep 11 (no duplicate reload from popstate)
    expect(bridgeEvents).toHaveLength(2);
    expect(bridgeEvents[1]).toEqual({
      pathname: '/webtoon/777/11',
      category: 'webtoon',
      workId: '777',
      episodeId: '11',
      documentTitle: '테스트 웹툰 11화'
    });
    expect(app.store.getPages().map((p) => p.url)).toEqual([
      'https://cdn.example.com/ep11/1.jpg',
      'https://cdn.example.com/ep11/2.jpg'
    ]);
    expect(legacyAdapter.getNavigationButton('다음화')?.getAttribute('href')).toBe('/webtoon/777/12');
  });
});
