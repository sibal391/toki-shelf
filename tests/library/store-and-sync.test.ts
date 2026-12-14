import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokiStore } from '@/library/services/store';
import { TokiGist } from '@/library/services/gist-sync';
import {
  compressToSyncCode,
  decompressFromSyncCode,
  exportSyncText,
  getRawBackupJson,
  importSyncText
} from '@/library/services/backup';
import { GIST_UNPUSHED_KEY, TEXT_BRIDGE_AT_KEY } from '@/library/domain/storage-keys';
import type { BookmarkCollection, RuntimeBookmark } from '@/library/domain/bookmark';

function createBookmark(overrides: Partial<RuntimeBookmark> = {}): RuntimeBookmark {
  const url = overrides.url ?? '/manhwa/' + (overrides.id ?? 'w1');
  return {
    id: 'w1',
    title: '작품 1',
    author: '작가 1',
    genres: '판타지 액션',
    url,
    thumb: 'https://cdn.example.com/t1.jpg',
    status: 'ongoing',
    firstEpLink: url + '/ep1',
    latestEp: '10화',
    lastReadEp: '5화',
    lastReadEpLink: url + '/ep5',
    lastReadAt: 10_000,
    nextEp: '6화',
    nextEpLink: url + '/ep6',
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
      novel: {}, anime: {}
    };
    TokiStore.saveBookmarks(initial);
    localStorage.setItem('toki_dirty_count', '0');

    const shifted: BookmarkCollection = {
      manhwa: { w1: createBookmark({ paidEps: ['12화', '13화'] }) },
      webtoon: {},
      novel: {}, anime: {}
    };
    TokiStore.saveBookmarks(shifted);

    expect(localStorage.getItem('toki_dirty_count')).toBe('1');
    expect(TokiStore.getBookmarks().manhwa.w1.paidEps).toEqual(['12화', '13화']);
  });

  it('roundtrips bookmarks and tombstones through compressed TM1/TM0 sync text', async () => {
    const data: BookmarkCollection = {
      manhwa: { w1: createBookmark({ id: 'w1', title: '만화 A' }) },
      webtoon: { w2: createBookmark({ id: 'w2', title: '웹툰 B', url: '/webtoon/w2' }) },
      novel: {}, anime: {}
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
      novel: {}, anime: {}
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

  it('compresses and decompresses large incompressible payloads and 0-HWM streams without deadlock', async () => {
    // 1. Large high-entropy payload (>64KB) that deadlocked sequential writer.write()+close() even in Node
    let noise = '';
    for (let i = 0; i < 5500; i++) {
      noise += `${((i * 2654435761) >>> 0).toString(36)}-${((i * 1597334677) >>> 0).toString(36)}|`;
    }
    const largeJson = JSON.stringify({ manhwa: { big: { title: noise } }, webtoon: {}, novel: {}, anime: {} });
    expect(largeJson.length).toBeGreaterThan(64_000);

    const code = await compressToSyncCode(largeJson);
    expect(code.startsWith('TM1:')).toBe(true);
    const decoded = await decompressFromSyncCode(code);
    expect(decoded).toBe(largeJson);

    // 2. Simulate Chromium/WHATWG TransformStream with default readableHighWaterMark = 0 on tiny input
    const origCS = globalThis.CompressionStream;
    const origDS = globalThis.DecompressionStream;
    class StrictZeroHwmStream extends TransformStream<Uint8Array, Uint8Array> {
      constructor() {
        super(undefined, { highWaterMark: 1 }, { highWaterMark: 0 });
      }
    }
    (globalThis as unknown as { CompressionStream: unknown }).CompressionStream = StrictZeroHwmStream;
    (globalThis as unknown as { DecompressionStream: unknown }).DecompressionStream = StrictZeroHwmStream;
    try {
      const tiny = '{"manhwa":{}}';
      const tinyCode = await compressToSyncCode(tiny);
      expect(tinyCode.startsWith('TM1:')).toBe(true);
      expect(await decompressFromSyncCode(tinyCode)).toBe(tiny);
    } finally {
      (globalThis as unknown as { CompressionStream: unknown }).CompressionStream = origCS;
      (globalThis as unknown as { DecompressionStream: unknown }).DecompressionStream = origDS;
    }

    // 3. Corrupted TM1 base64 / deflate stream rejects cleanly instead of hanging
    await expect(decompressFromSyncCode('TM1:!!!not-base64!!!')).rejects.toThrow(/압축 코드/);
    await expect(decompressFromSyncCode('TM1:////////AA==')).rejects.toThrow(/압축 해제/);
  });

  it('preserves original CRDT progAt/catAt and tombstone timestamps during text-bridge import', async () => {
    const base = Date.now() - 60_000;
    const oldTs = base;
    const incomingProgAt = base + 15_000;
    const incomingCatAt = base + 18_000;
    const incomingDelAt = base + 20_000;

    TokiStore.saveBookmarks(
      {
        manhwa: {
          keepWork: createBookmark({
            id: 'keepWork',
            lastReadEp: '2화',
            addedAt: oldTs - 5_000,
            lastReadAt: oldTs,
            latestUpdatedAt: oldTs,
            exactUpdatedAt: oldTs,
            parsedUpdatedAt: oldTs,
            progAt: oldTs,
            catAt: oldTs
          }),
          delWork: createBookmark({
            id: 'delWork',
            addedAt: oldTs - 5_000,
            lastReadAt: oldTs - 5_000,
            progAt: oldTs - 5_000,
            catAt: oldTs - 5_000
          })
        },
        webtoon: {},
        novel: {}, anime: {}
      },
      { silent: true }
    );

    const incomingEnvelope = {
      _meta: {
        app: 'toki-marker',
        version: 3,
        scope: 'delta_auto',
        isDelta: true,
        sinceTimestamp: oldTs,
        exportedAt: base + 25_000,
        workCount: 1,
        deletedCount: 1
      },
      bookmarks: {
        manhwa: {
          keepWork: {
            title: '작품 1',
            status: 'ongoing',
            latestEp: '12화',
            lastReadEp: '8화',
            lastReadEpId: 'ep8',
            addedAt: oldTs - 5_000,
            lastReadAt: incomingProgAt,
            latestUpdatedAt: incomingCatAt,
            updatedAt: incomingCatAt,
            progAt: incomingProgAt,
            catAt: incomingCatAt
          }
        },
        webtoon: {},
        novel: {}
      },
      tombstones: {
        manhwa: { delWork: incomingDelAt },
        webtoon: {},
        novel: {}
      }
    };

    const code = await compressToSyncCode(JSON.stringify(incomingEnvelope));
    const res = await importSyncText(code, 'smart_merge');
    expect(res.deletedAppliedCount).toBe(1);

    const marks = TokiStore.getBookmarks();
    expect(marks.manhwa.keepWork.lastReadEp).toBe('8화');
    // Must retain original CRDT timestamps (not stamped with Date.now())
    expect(marks.manhwa.keepWork.progAt).toBe(incomingProgAt);
    expect(marks.manhwa.keepWork.catAt).toBe(incomingCatAt);
    expect(marks.manhwa.delWork).toBeUndefined();
    expect(TokiStore.getDeletedBookmarks().manhwa.delWork).toBe(incomingDelAt);
    expect(localStorage.getItem(GIST_UNPUSHED_KEY)).toBe('true');
  });

  it('rejects unrelated or empty JSON on overwrite so existing bookmarks are never wiped', async () => {
    TokiStore.saveBookmarks({
      manhwa: { w1: createBookmark({ id: 'w1', title: '소중한 작품' }) },
      webtoon: {},
      novel: {}, anime: {}
    });

    await expect(importSyncText('{"hello":"world"}', 'overwrite')).rejects.toThrow(/올바르지 않은/);
    await expect(importSyncText('{}', 'overwrite')).rejects.toThrow(/올바르지 않은/);
    await expect(importSyncText('{"_meta":{"app":"other"},"bookmarks":{}}', 'overwrite')).rejects.toThrow(/토끼 마커/);

    expect(TokiStore.getBookmarks().manhwa.w1?.title).toBe('소중한 작품');
  });

  it('does not overwrite TEXT_BRIDGE_AT_KEY on JSON file backup or empty delta export', async () => {
    TokiStore.saveBookmarks({
      manhwa: {
        oldWork: createBookmark({
          id: 'oldWork',
          addedAt: 1_000,
          lastReadAt: 2_000,
          latestUpdatedAt: 2_000,
          exactUpdatedAt: 2_000,
          parsedUpdatedAt: 2_000,
          lastScannedAt: 2_000,
          progAt: 2_000,
          catAt: 2_000
        })
      },
      webtoon: {},
      novel: {}, anime: {}
    });

    const futureAnchor = String(Date.now() + 60_000);
    localStorage.setItem(TEXT_BRIDGE_AT_KEY, futureAnchor);

    // Local JSON file backup must preserve text-bridge anchor
    const rawBackup = getRawBackupJson();
    expect(rawBackup.filename.endsWith('.json')).toBe(true);
    expect(localStorage.getItem(TEXT_BRIDGE_AT_KEY)).toBe(futureAnchor);

    // Empty delta export must not advance anchor
    const emptyDelta = await exportSyncText('delta_auto');
    expect(emptyDelta.workCount).toBe(0);
    expect(emptyDelta.deletedCount).toBe(0);
    expect(localStorage.getItem(TEXT_BRIDGE_AT_KEY)).toBe(futureAnchor);
  });
});
