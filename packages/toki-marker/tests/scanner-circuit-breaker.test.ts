import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokiStore } from '../src/services/store';
import { TokiScanner } from '../src/services/scanner';
import { SCAN_COOLDOWN_UNTIL_KEY, SCAN_QUEUE_KEY } from '../src/domain/storage-keys';
import type { RuntimeBookmark } from '../src/domain/bookmark';

function makeWork(id: string): RuntimeBookmark {
  return {
    id,
    title: `작품 ${id}`,
    author: '',
    genres: '',
    url: `/manhwa/${id}`,
    thumb: '',
    status: 'ongoing',
    firstEpLink: `/manhwa/${id}/ep1`,
    latestEp: '1화',
    lastReadEp: '1화',
    lastReadEpLink: `/manhwa/${id}/ep1`,
    lastReadAt: 1000,
    nextEp: null,
    nextEpLink: null,
    addedAt: 1000,
    latestUpdatedAt: 1000,
    exactUpdatedAt: 1000,
    parsedUpdatedAt: 1000,
    lastScannedAt: null,
    paidEps: [],
    paidToFreeTransitionAt: 0,
    isMissing: false
  };
}

describe('Scanner WAF Circuit Breaker', () => {
  beforeEach(() => {
    localStorage.clear();
    TokiStore.invalidateCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('trips circuit breaker immediately on 403/Cloudflare block and preserves remaining queue', async () => {
    const manhwa: Record<string, RuntimeBookmark> = {};
    for (let i = 1; i <= 12; i++) {
      manhwa[`w${i}`] = makeWork(`w${i}`);
    }
    TokiStore.saveBookmarks({ manhwa, webtoon: {}, novel: {} });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response('<html><head><title>Just a moment...</title></head><body>Ray ID: 123</body></html>', {
        status: 403
      })
    );

    await TokiScanner.executeScan('auto');

    // Should stop after initial worker wave instead of hammering all 12 items
    expect(fetchSpy.mock.calls.length).toBeLessThanOrEqual(5);
    expect(TokiScanner.isCoolingDown()).toBe(true);
    expect(Number(localStorage.getItem(SCAN_COOLDOWN_UNTIL_KEY))).toBeGreaterThan(Date.now());

    const remainingQueue = JSON.parse(localStorage.getItem(SCAN_QUEUE_KEY) || '[]') as unknown[];
    expect(remainingQueue.length).toBeGreaterThanOrEqual(8);
  });
});
