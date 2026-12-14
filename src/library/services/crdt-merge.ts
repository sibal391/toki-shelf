import { CATEGORIES } from '../domain/constants';
import type { BookmarkCollection, RuntimeBookmark } from '../domain/bookmark';
import type { CategoryTimestampMap, TokiSyncPreferences } from '../domain/sync';
import { canonicalWorkId } from '../domain/identity';
import { TokiDBMapper } from './db-mapper';

export interface UnpackedSyncEnvelope {
  isDelta: boolean;
  bookmarks: BookmarkCollection;
  tombstones: CategoryTimestampMap;
  prefs?: TokiSyncPreferences;
}

export function createEmptyTimestampMap(): CategoryTimestampMap {
  return { manhwa: {}, webtoon: {}, novel: {}, anime: {} };
}

export function normalizeTimestampMap(raw: unknown): CategoryTimestampMap {
  const result = createEmptyTimestampMap();
  if (raw == null) return result;
  if (!isRecord(raw)) throw new Error('잘못된 삭제 기록입니다.');
  for (const cat of CATEGORIES) {
    const entries = raw[cat] ?? {};
    if (!isRecord(entries)) throw new Error('잘못된 삭제 분류입니다.');
    for (const [key, timestamp] of Object.entries(entries)) {
      const id = canonicalWorkId(key);
      if (!id || Object.hasOwn(result[cat],id) || typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp < 0) {
        throw new Error('잘못된 삭제 시각입니다.');
      }
      result[cat][id] = timestamp;
    }
  }
  return result;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

// Read v3 imports, write v4 to a separate remote file.
// Never interpret an unknown or partial backup as an empty library.
export function unpackSyncEnvelope(data: unknown): UnpackedSyncEnvelope {
  if (!isRecord(data) || !isRecord(data._meta) || !isRecord(data.bookmarks)) {
    throw new Error('올바르지 않은 북마크 백업입니다.');
  }
  const meta = data._meta;
  const legacy = meta.app === 'toki-marker' && meta.version === 3;
  const current = meta.app === 'toki-shelf' && meta.version === 4;
  if ((!legacy && !current) || typeof meta.isDelta !== 'boolean' ||
      (legacy && ('anime' in data.bookmarks || (isRecord(data.tombstones) && 'anime' in data.tombstones)))) {
    throw new Error('토끼 마커 v3 또는 토끼책장 백업을 선택하세요.');
  }
  const bookmarks = TokiDBMapper.deserialize(data.bookmarks, legacy);
  const tombstones = normalizeTimestampMap(data.tombstones);
  const count = (map: BookmarkCollection | CategoryTimestampMap) =>
    CATEGORIES.reduce((sum, cat) => sum + Object.keys(map[cat]).length, 0);
  if (count(bookmarks) !== meta.workCount || count(tombstones) !== meta.deletedCount) {
    throw new Error('백업에 기록된 작품 수 또는 삭제 수와 내용이 일치하지 않습니다.');
  }
  return {
    isDelta: meta.isDelta,
    bookmarks, tombstones,
    prefs: isRecord(data.prefs) ? data.prefs : undefined
  };
}

/**
 * Clock representing explicit user ownership/activity (bookmarking, reading, or progress reset).
 * Background scanner updates (`catAt`) intentionally do NOT advance this clock, so a background
 * scan on Device B can never resurrect a bookmark explicitly deleted on Device A.
 */
export function getUserActivityClock(item: RuntimeBookmark): number {
  return Math.max(item.addedAt || 0, item.progAt || 0, item.lastReadAt || 0);
}

function getProgressClock(item: RuntimeBookmark): number {
  return Math.max(item.progAt || 0, item.lastReadAt || 0);
}

function getCatalogClock(item: RuntimeBookmark): number {
  return Math.max(
    item.catAt || 0,
    item.exactUpdatedAt || 0,
    item.parsedUpdatedAt || 0,
    item.latestUpdatedAt || 0,
    item.addedAt || 0
  );
}

function catalogKey(item: RuntimeBookmark): string {
  return JSON.stringify([item.latestEp, item.title, item.author, item.genres, item.thumb, item.url,
    item.status, item.isMissing, item.firstEpLink, item.paidEps, item.parsedUpdatedAt]);
}

export function joinBookmarkRecords(a: RuntimeBookmark, b: RuntimeBookmark): RuntimeBookmark {
  const progA = getProgressClock(a);
  const progB = getProgressClock(b);

  // Deterministic tie-breaker when progA === progB so join(a, b) === join(b, a)
  const aWinsProgress =
    progA !== progB
      ? progA > progB
      : (a.lastReadAt || 0) !== (b.lastReadAt || 0)
        ? (a.lastReadAt || 0) > (b.lastReadAt || 0)
        : JSON.stringify([a.lastReadEp, a.lastReadEpLink, a.nextEp, a.nextEpLink, a.playback]) >=
          JSON.stringify([b.lastReadEp, b.lastReadEpLink, b.nextEp, b.nextEpLink, b.playback]);

  const progWinner = aWinsProgress ? a : b;

  const catA = getCatalogClock(a);
  const catB = getCatalogClock(b);
  const aWinsCatalog =
    catA !== catB
      ? catA > catB
      : (a.exactUpdatedAt || 0) !== (b.exactUpdatedAt || 0)
        ? (a.exactUpdatedAt || 0) > (b.exactUpdatedAt || 0)
        : catalogKey(a) >= catalogKey(b);

  const catWinner = aWinsCatalog ? a : b;
  const catLoser = aWinsCatalog ? b : a;

  const minAddedAt = Math.min(a.addedAt || Infinity, b.addedAt || Infinity);
  const addedAt = minAddedAt === Infinity ? 0 : minAddedAt;

  let nextEp = progWinner.nextEp;
  let nextEpLink = progWinner.nextEpLink;

  // If both devices are on the exact same read episode, prefer fresher catalog's nextEpLink
  if (
    a.lastReadEpLink && a.lastReadEpLink !== '#disabled' &&
    a.lastReadEpLink === b.lastReadEpLink &&
    catA !== catB && catWinner.nextEpLink &&
    (!nextEpLink || catWinner !== progWinner)
  ) {
    nextEp = catWinner.nextEp;
    nextEpLink = catWinner.nextEpLink;
  }

  if (nextEpLink && (!nextEp || nextEp === '다음화')) {
    const known = [catWinner, catLoser].find(item => item.nextEpLink === nextEpLink && item.nextEp && item.nextEp !== '다음화');
    if (known) nextEp = known.nextEp;
  }

  const latestEp = catWinner.latestEp || catLoser.latestEp;
  const lastReadEp = progWinner.lastReadEp;

  // Display labels can repeat across editions. An explicit destination is stronger evidence.
  const paidEps = [...(catWinner.paidEps ?? [])];

  return {
    id: catWinner.id || catLoser.id,
    title: catWinner.title || catLoser.title,
    author: catWinner.author || catLoser.author,
    genres: catWinner.genres || catLoser.genres,
    url: catWinner.url || catLoser.url,
    thumb: catWinner.thumb || catLoser.thumb,
    status: catWinner.status || catLoser.status,
    firstEpLink: catWinner.firstEpLink || catLoser.firstEpLink,
    latestEp,
    lastReadEp,
    lastReadEpLink: progWinner.lastReadEpLink,
    playback: progWinner.playback,
    lastReadAt: progWinner.lastReadAt,
    nextEp,
    nextEpLink,
    addedAt,
    latestUpdatedAt: Math.max(a.latestUpdatedAt || 0, b.latestUpdatedAt || 0),
    exactUpdatedAt: catWinner.exactUpdatedAt || catLoser.exactUpdatedAt || 0,
    parsedUpdatedAt: catWinner.parsedUpdatedAt || catLoser.parsedUpdatedAt || 0,
    lastScannedAt:
      Math.max(a.lastScannedAt || 0, b.lastScannedAt || 0) > 0
        ? Math.max(a.lastScannedAt || 0, b.lastScannedAt || 0)
        : null,
    paidEps,
    paidToFreeTransitionAt: Math.max(a.paidToFreeTransitionAt || 0, b.paidToFreeTransitionAt || 0),
    isMissing: catWinner.isMissing,
    progAt: Math.max(progA, progB),
    catAt: Math.max(catA, catB)
  };
}

export interface CrdtMergeOptions {
  forceOverwrite?: boolean;
  isDelta?: boolean;
}

export interface CrdtMergeResult {
  merged: BookmarkCollection;
  tombstones: CategoryTimestampMap;
  hasChanges: boolean;
  deletedAppliedCount: number;
}

export function joinBookmarkState(
  localBookmarks: BookmarkCollection,
  localTombstones: CategoryTimestampMap,
  remoteBookmarks: BookmarkCollection,
  remoteTombstones: Partial<CategoryTimestampMap> = {},
  options: CrdtMergeOptions = {}
): CrdtMergeResult {
  const normRemoteTombstones = normalizeTimestampMap(remoteTombstones);

  // Full overwrite replaces entire state cleanly
  if (options.forceOverwrite && !options.isDelta) {
    const clonedBookmarks: BookmarkCollection = {
      manhwa: { ...remoteBookmarks.manhwa },
      webtoon: { ...remoteBookmarks.webtoon },
      novel: { ...remoteBookmarks.novel },
      anime: { ...remoteBookmarks.anime }
    };
    return {
      merged: clonedBookmarks,
      tombstones: normRemoteTombstones,
      hasChanges: true,
      deletedAppliedCount: 0
    };
  }

  const merged: BookmarkCollection = { manhwa: {}, webtoon: {}, novel: {}, anime: {} };
  const mergedTombstones = createEmptyTimestampMap();
  let deletedAppliedCount = 0;

  for (const cat of CATEGORIES) {
    const lCat = localBookmarks[cat] || {};
    const rCat = remoteBookmarks[cat] || {};
    const lTombs = localTombstones[cat] || {};
    const rTombs = normRemoteTombstones[cat] || {};

    const allKeys = new Set<string>([
      ...Object.keys(lCat),
      ...Object.keys(rCat),
      ...Object.keys(lTombs),
      ...Object.keys(rTombs)
    ]);

    for (const key of allKeys) {
      const lItem = lCat[key];
      const rItem = rCat[key];
      const lDel = lTombs[key] || 0;
      const rDel = rTombs[key] || 0;
      const maxDel = Math.max(lDel, rDel);

      if (options.forceOverwrite && options.isDelta) {
        if (rItem) {
          merged[cat][key] = { ...rItem };
          continue;
        }
        if (rDel > 0) {
          if (lItem) deletedAppliedCount++;
          mergedTombstones[cat][key] = maxDel;
          continue;
        }
      }

      const candidate =
        lItem && rItem
          ? joinBookmarkRecords(lItem, rItem)
          : lItem
            ? { ...lItem }
            : rItem
              ? { ...rItem }
              : null;

      if (!candidate) {
        if (maxDel > 0) {
          mergedTombstones[cat][key] = maxDel;
        }
        continue;
      }

      const userClock = getUserActivityClock(candidate);
      if (maxDel > userClock) {
        if (lItem) deletedAppliedCount++;
        mergedTombstones[cat][key] = maxDel;
      } else {
        merged[cat][key] = candidate;
      }
    }
  }

  const hasChanges =
    deletedAppliedCount > 0 ||
    JSON.stringify(TokiDBMapper.serialize(localBookmarks)) !== JSON.stringify(TokiDBMapper.serialize(merged)) ||
    JSON.stringify(localTombstones) !== JSON.stringify(mergedTombstones);

  return {
    merged,
    tombstones: mergedTombstones,
    hasChanges,
    deletedAppliedCount
  };
}
