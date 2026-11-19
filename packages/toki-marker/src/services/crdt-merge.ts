import { CATEGORIES } from '../domain/constants';
import type { BookmarkCollection, RuntimeBookmark } from '../domain/bookmark';
import type { CategoryTimestampMap, TokiSyncPreferences } from '../domain/sync';
import { ensureStructure } from '../parsers/series';
import { TokiDBMapper } from './db-mapper';

export interface UnpackedSyncEnvelope {
  version: number;
  isEnvelope: boolean;
  isDelta: boolean;
  bookmarks: BookmarkCollection;
  tombstones: CategoryTimestampMap;
  prefs?: TokiSyncPreferences;
}

export function createEmptyTimestampMap(): CategoryTimestampMap {
  return { manhwa: {}, webtoon: {}, novel: {} };
}

export function normalizeTimestampMap(raw: unknown): CategoryTimestampMap {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<CategoryTimestampMap>) : {};
  return {
    manhwa: obj.manhwa && typeof obj.manhwa === 'object' ? { ...obj.manhwa } : {},
    webtoon: obj.webtoon && typeof obj.webtoon === 'object' ? { ...obj.webtoon } : {},
    novel: obj.novel && typeof obj.novel === 'object' ? { ...obj.novel } : {}
  };
}

export interface UnpackSyncEnvelopeOptions {
  allowEmptyObject?: boolean;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

/**
 * Unpacks v1 (raw StoredBookmarkCollection), v2 (deleted + mutated), or v3 (CRDT tombstones + progAt/catAt)
 * into a canonical runtime representation without losing legacy state.
 */
export function unpackSyncEnvelope(
  parsed: unknown,
  options: UnpackSyncEnvelopeOptions = {}
): UnpackedSyncEnvelope {
  if (!isPlainObject(parsed)) {
    throw new Error('올바르지 않은 북마크 데이터 구조입니다.');
  }

  const obj = parsed;
  const hasMeta = '_meta' in obj;
  const hasBookmarks = 'bookmarks' in obj;
  const isEnvelope = isPlainObject(obj._meta) && isPlainObject(obj.bookmarks);

  if (hasMeta || hasBookmarks) {
    if (!isEnvelope) {
      throw new Error('올바르지 않은 동기화 봉투(Envelope) 구조입니다.');
    }
    const metaObj = obj._meta as Record<string, unknown>;
    if (metaObj.app !== undefined && metaObj.app !== 'toki-marker') {
      throw new Error('토끼 마커 동기화 데이터가 아닙니다.');
    }
    const bookmarksObj = obj.bookmarks as Record<string, unknown>;
    for (const cat of CATEGORIES) {
      if (cat in bookmarksObj && bookmarksObj[cat] !== undefined && !isPlainObject(bookmarksObj[cat])) {
        throw new Error('올바르지 않은 북마크 카테고리 구조입니다.');
      }
    }
  } else {
    const keys = Object.keys(obj);
    if (keys.length === 0) {
      if (!options.allowEmptyObject) {
        throw new Error('올바르지 않은 북마크 데이터 구조입니다.');
      }
    } else {
      const hasValidCategory = CATEGORIES.some((cat) => isPlainObject(obj[cat]));
      const hasInvalidCategory = CATEGORIES.some(
        (cat) => cat in obj && obj[cat] !== undefined && !isPlainObject(obj[cat])
      );
      if (!hasValidCategory || hasInvalidCategory) {
        throw new Error('올바르지 않은 북마크 데이터 구조입니다.');
      }
    }
  }

  const meta = isEnvelope ? (obj._meta as { version?: number; isDelta?: boolean }) : null;
  const version = meta?.version ?? 1;
  const isDelta = Boolean(meta?.isDelta);

  const rawBookmarks = isEnvelope ? obj.bookmarks : obj;
  const deserialized = TokiDBMapper.deserialize(rawBookmarks);
  const bookmarks = ensureStructure(deserialized);

  // Merge `tombstones` (v3) and `deleted` (v2 alias)
  const rawTombstones = normalizeTimestampMap(isEnvelope ? obj.tombstones : null);
  const rawDeleted = normalizeTimestampMap(isEnvelope ? obj.deleted : null);
  const tombstones = createEmptyTimestampMap();

  for (const cat of CATEGORIES) {
    for (const [id, ts] of Object.entries(rawTombstones[cat])) {
      if (ts > 0) tombstones[cat][id] = ts;
    }
    for (const [id, ts] of Object.entries(rawDeleted[cat])) {
      if (ts > (tombstones[cat][id] || 0)) tombstones[cat][id] = ts;
    }
  }

  // Upgrade v2 `mutated` map into item-level progAt / catAt clocks
  if (isEnvelope && obj.mutated && typeof obj.mutated === 'object') {
    const mutatedMap = normalizeTimestampMap(obj.mutated);
    for (const cat of CATEGORIES) {
      for (const [id, mutTs] of Object.entries(mutatedMap[cat])) {
        const item = bookmarks[cat][id];
        if (item && mutTs > 0) {
          item.catAt = Math.max(item.catAt || 0, mutTs);
          if (!item.lastReadEp && mutTs > (item.progAt || 0)) {
            item.progAt = mutTs;
          }
        }
      }
    }
  }

  const prefs =
    isEnvelope && obj.prefs && typeof obj.prefs === 'object'
      ? (obj.prefs as TokiSyncPreferences)
      : undefined;

  return {
    version,
    isEnvelope,
    isDelta,
    bookmarks,
    tombstones,
    prefs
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

/**
 * Commutative, associative, idempotent CRDT join of two live RuntimeBookmark records.
 */
export function joinBookmarkRecords(a: RuntimeBookmark, b: RuntimeBookmark): RuntimeBookmark {
  const progA = getProgressClock(a);
  const progB = getProgressClock(b);

  // Deterministic tie-breaker when progA === progB so join(a, b) === join(b, a)
  const aWinsProgress =
    progA !== progB
      ? progA > progB
      : (a.lastReadAt || 0) !== (b.lastReadAt || 0)
        ? (a.lastReadAt || 0) > (b.lastReadAt || 0)
        : (a.lastReadEp || '') >= (b.lastReadEp || '');

  const progWinner = aWinsProgress ? a : b;

  const catA = getCatalogClock(a);
  const catB = getCatalogClock(b);
  const aWinsCatalog =
    catA !== catB
      ? catA > catB
      : (a.exactUpdatedAt || 0) !== (b.exactUpdatedAt || 0)
        ? (a.exactUpdatedAt || 0) > (b.exactUpdatedAt || 0)
        : (a.latestEp || '') >= (b.latestEp || '');

  const catWinner = aWinsCatalog ? a : b;
  const catLoser = aWinsCatalog ? b : a;

  const minAddedAt = Math.min(a.addedAt || Infinity, b.addedAt || Infinity);
  const addedAt = minAddedAt === Infinity ? 0 : minAddedAt;

  let nextEp = progWinner.nextEp;
  let nextEpLink = progWinner.nextEpLink;

  // If both devices are on the exact same read episode, prefer fresher catalog's nextEpLink
  if (
    a.lastReadEp &&
    a.lastReadEp === b.lastReadEp &&
    catWinner.nextEpLink &&
    (!nextEpLink || catWinner !== progWinner)
  ) {
    nextEp = catWinner.nextEp;
    nextEpLink = catWinner.nextEpLink;
  }

  const latestEp = catWinner.latestEp || catLoser.latestEp;
  const lastReadEp = progWinner.lastReadEp;

  // Invariant: if user has caught up to latest free episode, nextEp must be null
  if (latestEp && lastReadEp && latestEp === lastReadEp) {
    nextEp = null;
    nextEpLink = null;
  }

  const paidEps =
    catWinner.paidEps && catWinner.paidEps.length > 0
      ? [...catWinner.paidEps]
      : catLoser.paidEps && catLoser.paidEps.length > 0
        ? [...catLoser.paidEps]
        : [];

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
      novel: { ...remoteBookmarks.novel }
    };
    return {
      merged: clonedBookmarks,
      tombstones: normRemoteTombstones,
      hasChanges: true,
      deletedAppliedCount: 0
    };
  }

  const merged: BookmarkCollection = { manhwa: {}, webtoon: {}, novel: {} };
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
