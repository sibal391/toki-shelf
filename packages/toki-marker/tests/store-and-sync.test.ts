import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokiStore } from '../src/services/store';
import { TokiGist } from '../src/services/gist-sync';
import { exportSyncText, importSyncText } from '../src/services/backup';
import type { BookmarkCollection, RuntimeBookmark } from '../src/domain/bookmark';

function createBookmark(overrides: Partial<RuntimeBookmark> = {}): RuntimeBookmark {
  return {
    id: 'w1',
    title: '작품 1',
    author: '작가 1',
    genres: '판타지 액션',
    url: '/manhwa/w1',
    thumb: 'https://cdn.example.com/t1.jpg',
    status: 'ongoing',
    firstEpLink: '/manhwa/w1/ep1',
    latestEp: '10화',
    lastReadEp: '5화',
    lastReadEpLink: '/manhwa/w1/ep5',
    lastReadAt: 10_000,
    nextEp: '6화',
    nextEpLink: '/manhwa/w1/ep6',
    addedAt: 5_000,
    latestUpdatedAt: 9_000,
    exactUpdatedAt: 9_000,
    parsedUpdatedAt: 9_000,
    lastScannedAt: 9_500,
    paidEps: ['11화', '12화'],
    paidToFreeTransitionAt: 0,
    isMissing: false,
    ...overrides
  };
}

describe('Store, Backup Compression & Security Mode Gate', () => {
  beforeEach(() => {
    localStorage.clear();
    TokiStore.invalidateCache();
  });

  it('detects paidEps element changes even when array length stays constant', () => {
    const initial: BookmarkCollection = {
      manhwa: { w1: createBookmark({ paidEps: ['11화', '12화'] }) },
      webtoon: {},
      novel: {}
    };
    TokiStore.saveBookmarks(initial);
    localStorage.setItem('toki_dirty_count', '0');

    const shifted: BookmarkCollection = {
      manhwa: { w1: createBookmark({ paidEps: ['12화', '13화'] }) },
      webtoon: {},
      novel: {}
    };
    TokiStore.saveBookmarks(shifted);

    expect(localStorage.getItem('toki_dirty_count')).toBe('1');
    expect(TokiStore.getBookmarks().manhwa.w1.paidEps).toEqual(['12화', '13화']);
  });

  it('roundtrips bookmarks and tombstones through compressed TM1/TM0 sync text', async () => {
    const data: BookmarkCollection = {
      manhwa: { w1: createBookmark({ id: 'w1', title: '만화 A' }) },
      webtoon: { w2: createBookmark({ id: 'w2', title: '웹툰 B', url: '/webtoon/w2' }) },
      novel: {}
    };
    TokiStore.saveBookmarks(data);

    // Delete w2 to record a tombstone
    delete data.webtoon.w2;
    TokiStore.saveBookmarks(data);

    const exported = await exportSyncText('full');
    expect(exported.code.startsWith('TM1:') || exported.code.startsWith('TM0:')).toBe(true);
    expect(exported.workCount).toBe(1);
    expect(exported.deletedCount).toBe(1);

    // Simulate second device that saved w2 earlier (before deletion on first device)
    localStorage.clear();
    TokiStore.invalidateCache();
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    TokiStore.saveBookmarks({
      manhwa: {},
      webtoon: { w2: createBookmark({ id: 'w2', title: '웹툰 B', url: '/webtoon/w2', addedAt: 1_000, lastReadAt: 1_000 }) },
      novel: {}
    });
    vi.useRealTimers();

    const imported = await importSyncText(exported.code, 'smart_merge');
    expect(imported.totalWorkCount).toBe(1);
    expect(imported.deletedAppliedCount).toBe(1);

    const finalMarks = TokiStore.getBookmarks();
    expect(finalMarks.manhwa.w1.title).toBe('만화 A');
    expect(finalMarks.webtoon.w2).toBeUndefined();
  });

  it('enforces 0-packet hard gate when DLP Security Mode is enabled', async () => {
    const gmXhrSpy = vi.fn();
    (globalThis as Record<string, unknown>).GM_xmlhttpRequest = gmXhrSpy;

    TokiGist.setCredentials('ghp_testSecretToken1234567890', 'gist_123');
    TokiGist.enable();
    TokiGist.setSecurityMode(true);

    expect(TokiGist.getMode()).toBe(false);
    await expect(TokiGist.request({ url: 'https://api.github.com/gists' })).rejects.toThrow(/보안 시설 모드/);
    expect(await TokiGist.pull()).toBe(false);
    TokiGist.push(true);

    expect(gmXhrSpy).not.toHaveBeenCalled();
    delete (globalThis as Record<string, unknown>).GM_xmlhttpRequest;
  });
});
