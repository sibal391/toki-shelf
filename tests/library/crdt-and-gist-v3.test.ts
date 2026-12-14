import { beforeEach, describe, expect, it, vi } from 'vitest';
import { joinBookmarkRecords, joinBookmarkState } from '@/library/services/crdt-merge';
import { TokiStore } from '@/library/services/store';
import { TokiGist } from '@/library/services/gist-sync';
import { GIST_ETAG_KEY, SYNC_AT_KEY } from '@/library/domain/storage-keys';
import type { BookmarkCollection, RuntimeBookmark } from '@/library/domain/bookmark';

function makeItem(overrides: Partial<RuntimeBookmark> = {}): RuntimeBookmark {
  return {
    id: 'work-1',
    title: '작품 1',
    author: '작가 A',
    genres: '판타지',
    url: '/manhwa/work-1',
    thumb: 'https://cdn.example.com/1.jpg',
    status: 'ongoing',
    firstEpLink: '/manhwa/work-1/ep-1',
    latestEp: '10화',
    lastReadEp: '5화',
    lastReadEpLink: '/manhwa/work-1/ep-5',
    lastReadAt: 5_000,
    nextEp: '6화',
    nextEpLink: '/manhwa/work-1/ep-6',
    addedAt: 1_000,
    latestUpdatedAt: 4_000,
    exactUpdatedAt: 4_000,
    parsedUpdatedAt: 4_000,
    lastScannedAt: 4_500,
    paidEps: [],
    paidToFreeTransitionAt: 0,
    isMissing: false,
    progAt: 5_000,
    catAt: 4_000,
    ...overrides
  };
}

describe('CRDT Sync Envelope v4 & Single-Pass ETag Gist Sync', () => {
  beforeEach(() => {
    localStorage.clear();
    TokiStore.invalidateCache();
  });

  it('satisfies commutativity and idempotence on concurrent progress + catalog updates', () => {
    // Device A read up to 8화; Device B scanned new 12화 catalog update
    const deviceA = makeItem({
      lastReadEp: '8화',
      lastReadEpLink: '/manhwa/work-1/ep-8',
      lastReadAt: 20_000,
      nextEp: '9화',
      nextEpLink: '/manhwa/work-1/ep-9',
      progAt: 20_000,
      catAt: 4_000
    });

    const deviceB = makeItem({
      latestEp: '12화',
      latestUpdatedAt: 25_000,
      exactUpdatedAt: 25_000,
      parsedUpdatedAt: 25_000,
      paidEps: ['13화'],
      progAt: 5_000,
      catAt: 25_000
    });

    const ab = joinBookmarkRecords(deviceA, deviceB);
    const ba = joinBookmarkRecords(deviceB, deviceA);
    const idempotent = joinBookmarkRecords(ab, deviceB);

    expect(ab).toEqual(ba);
    expect(idempotent).toEqual(ab);
    expect(ab.lastReadEp).toBe('8화');
    expect(ab.latestEp).toBe('12화');
    expect(ab.paidEps).toEqual(['13화']);
  });

  it('preserves offline-added bookmarks regardless of peer lastSyncAt and prevents scanner zombie resurrection', () => {
    // Device A added offlineWork at T=1000 while offline; deleted zombieWork at T=8000
    const remoteBookmarks: BookmarkCollection = {
      manhwa: {
        offlineWork: makeItem({ id: 'offlineWork', addedAt: 1_000, progAt: 1_000, catAt: 1_000 })
      },
      webtoon: {},
      novel: {}, anime: {}
    };
    const remoteTombstones = {
      manhwa: { zombieWork: 8_000 },
      webtoon: {},
      novel: {}, anime: {}
    };

    // Device B synced at T=5000, and its background scanner bumped zombieWork.catAt to T=9000!
    localStorage.setItem(SYNC_AT_KEY, '5000');
    const localBookmarks: BookmarkCollection = {
      manhwa: {
        zombieWork: makeItem({
          id: 'zombieWork',
          addedAt: 1_000,
          lastReadAt: 2_000,
          progAt: 2_000,
          catAt: 9_000 // Scanner touched catalog AFTER deletion on Device A!
        })
      },
      webtoon: {},
      novel: {}, anime: {}
    };

    const result = joinBookmarkState(
      localBookmarks,
      { manhwa: {}, webtoon: {}, novel: {}, anime: {} },
      remoteBookmarks,
      remoteTombstones
    );

    // Offline addition is preserved (NOT wiped by lastSyncAt!)
    expect(result.merged.manhwa.offlineWork).toBeDefined();
    // Deleted work stays dead despite scanner catAt=9000 > delTs=8000!
    expect(result.merged.manhwa.zombieWork).toBeUndefined();
    expect(result.deletedAppliedCount).toBe(1);
  });

  it('propagates explicit reading progress reset across devices via progAt clock', () => {
    const localRead = makeItem({
      lastReadEp: '7화',
      lastReadEpLink: '/manhwa/work-1/ep-7',
      lastReadAt: 10_000,
      progAt: 10_000
    });
    const remoteReset = makeItem({
      lastReadEp: null,
      lastReadEpLink: null,
      lastReadAt: null,
      nextEp: null,
      nextEpLink: null,
      progAt: 15_000
    });

    const joined = joinBookmarkRecords(localRead, remoteReset);
    expect(joined.lastReadEp).toBeNull();
    expect(joined.lastReadAt).toBeNull();
    expect(joined.progAt).toBe(15_000);
  });

  it('sends If-None-Match ETag on Gist pull and handles 304 Not Modified in a single pass', async () => {
    const capturedHeaders: Array<Record<string, string>> = [];

    (globalThis as Record<string, unknown>).GM_xmlhttpRequest = vi.fn((opts: {
      headers?: Record<string, string>;
      onload?: (res: { status: number; statusText: string; responseText: string; responseHeaders?: string }) => void;
    }) => {
      capturedHeaders.push(opts.headers || {});
      if (!opts.headers?.['If-None-Match']) {
        opts.onload?.({
          status: 200,
          statusText: 'OK',
          responseHeaders: 'etag: W/"etag-v4-abc"\r\nx-ratelimit-remaining: 4999\r\nx-ratelimit-limit: 5000',
          responseText: JSON.stringify({
            id: 'gist-1',
            updated_at: '2026-11-17T00:00:00Z',
            files: {
              'toki_shelf_v4.json': {
                content: JSON.stringify({
                  _meta: {
                    app: 'toki-shelf',
                    version: 4,
                    scope: 'full',
                    isDelta: false,
                    sinceTimestamp: 0,
                    exportedAt: 10_000,
                    workCount: 1,
                    deletedCount: 0
                  },
                  bookmarks: {
                    manhwa: {
                      w99: {
                        title: '원격 작품',
                        status: 'ongoing',
                        latestEp: '3화',
                        addedAt: 5_000,
                        latestUpdatedAt: 6_000,
                        updatedAt: 6_000,
                        progAt: 5_000,
                        catAt: 6_000
                      }
                    },
                    webtoon: {},
                    novel: {}, anime: {}
                  }
                })
              }
            }
          })
        });
      } else {
        opts.onload?.({
          status: 304,
          statusText: 'Not Modified',
          responseHeaders: 'etag: W/"etag-v4-abc"',
          responseText: ''
        });
      }
    });

    TokiGist.setCredentials('ghp_validToken1234567890', 'gist-1');
    TokiGist.enable();

    // First pull: 200 OK -> stores ETag and merges remote v4 envelope
    expect(await TokiGist.pull()).toBe(true);
    expect(localStorage.getItem(GIST_ETAG_KEY)).toBe('W/"etag-v4-abc"');
    expect(TokiStore.getBookmarks().manhwa.w99?.title).toBe('원격 작품');

    // Second pull: sends If-None-Match -> receives 304 Not Modified in 1 request!
    expect(await TokiGist.pull()).toBe(true);
    expect(capturedHeaders).toHaveLength(2);
    expect(capturedHeaders[1]['If-None-Match']).toBe('W/"etag-v4-abc"');

    delete (globalThis as Record<string, unknown>).GM_xmlhttpRequest;
  });

  it('throttles offline fallback recovery with backoff to prevent 1-second retry storms', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    let callCount = 0;

    (globalThis as Record<string, unknown>).GM_xmlhttpRequest = vi.fn((opts: {
      onload?: (res: { status: number; statusText: string; responseText: string }) => void;
    }) => {
      callCount++;
      opts.onload?.({ status: 503, statusText: 'Service Unavailable', responseText: '{}' });
    });

    TokiGist.setCredentials('ghp_validToken1234567890', 'gist-1');
    TokiGist.enable();
    TokiGist.enterOfflineFallback(false);

    // First recovery attempt triggers 1 request and re-enters fallback on 503
    expect(await TokiGist.checkAndRecoverSync()).toBe(false);
    expect(callCount).toBe(1);

    // Immediate repeated ticks within 30s backoff must NOT fire additional requests
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(1_000);
      expect(await TokiGist.checkAndRecoverSync()).toBe(false);
    }
    expect(callCount).toBe(1);

    // After 30s backoff expires, next recovery attempt is permitted
    vi.advanceTimersByTime(30_000);
    expect(await TokiGist.checkAndRecoverSync()).toBe(false);
    expect(callCount).toBe(2);

    delete (globalThis as Record<string, unknown>).GM_xmlhttpRequest;
    vi.useRealTimers();
  });

  it('skips pre-pull merge on explicit full overwrite push and restores credentials snapshot cleanly', async () => {
    const methods: string[] = [];
    let patchedPayload = '';

    (globalThis as Record<string, unknown>).GM_xmlhttpRequest = vi.fn((opts: {
      method?: string;
      data?: string | null;
      onload?: (res: { status: number; statusText: string; responseText: string; responseHeaders?: string }) => void;
    }) => {
      methods.push(opts.method || 'GET');
      if (opts.method === 'PATCH') {
        patchedPayload = opts.data || '';
        opts.onload?.({
          status: 200,
          statusText: 'OK',
          responseHeaders: 'etag: W/"etag-after-overwrite"',
          responseText: JSON.stringify({ id: 'gist-1', updated_at: '2026-11-19T00:00:00Z', files: {} })
        });
      }
    });

    TokiGist.setCredentials('ghp_goodToken1234567890', 'gist-1');
    TokiGist.enable();
    localStorage.setItem(GIST_ETAG_KEY, 'W/"old-etag"');

    // Verify snapshot + restore rollback on bad token swap
    const snap = TokiGist.snapshotCredentials();
    TokiGist.setCredentials('ghp_brokenTypoToken0000', undefined);
    expect(TokiGist.getGistId()).toBeNull();
    TokiGist.restoreCredentials(snap);
    expect(TokiGist.getToken()).toBe('ghp_goodToken1234567890');
    expect(TokiGist.getGistId()).toBe('gist-1');
    expect(TokiGist.getETag()).toBe('W/"old-etag"');

    // Save overwritten local state (only work-1) and push with skipPrePull
    TokiStore.saveBookmarks({
      manhwa: { 'work-1': makeItem({ id: 'work-1', title: '복원된 작품' }) },
      webtoon: {},
      novel: {}, anime: {}
    });

    const pushed = await TokiGist.push(true, { skipPrePull: true, quiet: true });
    expect(pushed).toBe(true);
    expect(methods).toEqual(['PATCH']);
    expect(patchedPayload).toContain('복원된 작품');

    delete (globalThis as Record<string, unknown>).GM_xmlhttpRequest;
  });
});
