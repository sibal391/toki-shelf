import { TokiStorage } from '@/platform/storage';
import { TokiDBMapper } from './db-mapper';
import {
  createEmptyTimestampMap,
  joinBookmarkState,
  normalizeTimestampMap
} from './crdt-merge';
import { relativeSiteLink } from '@/site/hosts';
import { CATEGORIES, type Category } from '../domain/constants';
import {
  DIRTY_KEY,
  GIST_OFFLINE_DIRTY_KEY,
  GIST_UNPUSHED_KEY,
  OLD_LIBRARY_KEY,
  STORAGE_KEY
} from '../domain/storage-keys';
import type { BookmarkCollection, RuntimeBookmark } from '../domain/bookmark';
import type { CategoryTimestampMap } from '../domain/sync';

const TOMBSTONE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

function areStringArraysEqual(a?: string[], b?: string[]): boolean {
  const arrA = a || [];
  const arrB = b || [];
  if (arrA.length !== arrB.length) return false;
  for (let i = 0; i < arrA.length; i++) {
    if (arrA[i] !== arrB[i]) return false;
  }
  return true;
}

function hasProgressChanged(oldItem: RuntimeBookmark, newItem: RuntimeBookmark): boolean {
  return (
    JSON.stringify(oldItem.playback) !== JSON.stringify(newItem.playback) ||
    oldItem.lastReadEp !== newItem.lastReadEp ||
    oldItem.lastReadEpLink !== newItem.lastReadEpLink ||
    (oldItem.lastReadAt || 0) !== (newItem.lastReadAt || 0)
  );
}

function hasCatalogChanged(oldItem: RuntimeBookmark, newItem: RuntimeBookmark): boolean {
  return (
    oldItem.title !== newItem.title ||
    oldItem.author !== newItem.author ||
    oldItem.status !== newItem.status ||
    oldItem.latestEp !== newItem.latestEp ||
    (oldItem.latestUpdatedAt || 0) !== (newItem.latestUpdatedAt || 0) ||
    (oldItem.exactUpdatedAt || 0) !== (newItem.exactUpdatedAt || 0) ||
    oldItem.nextEp !== newItem.nextEp ||
    oldItem.nextEpLink !== newItem.nextEpLink ||
    oldItem.url !== newItem.url ||
    oldItem.firstEpLink !== newItem.firstEpLink ||
    oldItem.genres !== newItem.genres ||
    oldItem.thumb !== newItem.thumb ||
    Boolean(oldItem.isMissing) !== Boolean(newItem.isMissing) ||
    (oldItem.paidToFreeTransitionAt || 0) !== (newItem.paidToFreeTransitionAt || 0) ||
    !areStringArraysEqual(oldItem.paidEps, newItem.paidEps)
  );
}

function cloneBookmarkCollection(source: BookmarkCollection, hostname?: string): BookmarkCollection {
  const result: BookmarkCollection = { manhwa: {}, webtoon: {}, novel: {}, anime: {} };
  for (const cat of CATEGORIES) {
    const catObj = source[cat] || {};
    for (const [id, item] of Object.entries(catObj)) {
      result[cat][id] = {
        ...item,
        playback: item.playback && {...item.playback},
        paidEps: item.paidEps ? [...item.paidEps] : []
      };
      if (hostname) {
        const copy = result[cat][id];
        for (const field of ['url','firstEpLink','lastReadEpLink','nextEpLink','thumb'] as const) {
          const value = copy[field];
          if (value) copy[field] = relativeSiteLink(value, hostname);
        }
      }
    }
  }
  return result;
}

export interface SaveBookmarkOptions {
  silent?: boolean;
  isFallbackMode?: boolean;
  source?: 'user' | 'scanner' | 'sync';
  tombstones?: CategoryTimestampMap;
}

type StoreChange = 'library' | 'scan-time';
type StoreChangeListener = (change: StoreChange) => void;

interface Library {
  bookmarks: BookmarkCollection;
  tombstones: CategoryTimestampMap;
}

let cache: Library | undefined;
let snapshot: string | null = null;
let crossTabListenersBound = false;

const storeListeners = new Set<StoreChangeListener>();

function notifyStoreListeners(change: StoreChange = 'library'): void {
  storeListeners.forEach((fn) => fn(change));
}

function pruneTombstones(map: CategoryTimestampMap, now: number = Date.now()): CategoryTimestampMap {
  const cutoff = now - TOMBSTONE_RETENTION_MS;
  const cleaned = createEmptyTimestampMap();
  for (const cat of CATEGORIES) {
    for (const [id, ts] of Object.entries(map[cat] || {})) {
      if (ts && ts >= cutoff) {
        cleaned[cat][id] = ts;
      }
    }
  }
  return cleaned;
}

// Bookmarks and deletion clocks form a single durable value. An invalid snapshot
// must never be turned into an empty library on pagehide or on the next write.
function load(): Library {
  const current = TokiStorage.getItem(STORAGE_KEY);
  const raw = current ?? TokiStorage.getItem(OLD_LIBRARY_KEY);
  if (cache && raw === snapshot) return cache;
  let next: Library;
  if (raw === null) {
    next = { bookmarks: { manhwa: {}, webtoon: {}, novel: {}, anime: {} }, tombstones: createEmptyTimestampMap() };
  } else {
    const data = JSON.parse(raw);
    if (data?.version !== (current == null ? 1 : 2) || !data.bookmarks || !data.tombstones) {
      throw new Error('토끼책장 저장 형식을 확인할 수 없습니다. 원본을 보존합니다.');
    }
    next = {
      bookmarks: TokiDBMapper.deserialize(data.bookmarks, current === null),
      tombstones: normalizeTimestampMap(data.tombstones)
    };
  }
  snapshot = raw;
  return cache = next;
}

function persist(bookmarks: BookmarkCollection, tombstones: CategoryTimestampMap): void {
  const next = JSON.stringify({ version: 2, bookmarks: TokiDBMapper.serialize(bookmarks), tombstones });
  if (snapshot === next) return;
  TokiStorage.setItem(STORAGE_KEY, next);
  snapshot = next;
  cache = { bookmarks, tombstones };
}

export const TokiStore = {
  state: { isScanning:false, isSyncing:false, isPushing:false },

  subscribe: (listener: StoreChangeListener): (() => void) => {
    storeListeners.add(listener);
    return () => {
      storeListeners.delete(listener);
    };
  },

  initCrossTabSync: (): void => {
    if (crossTabListenersBound) return;
    crossTabListenersBound = true;

    TokiStorage.subscribeKey(STORAGE_KEY, (value, remote) => {
      if (!remote || value === snapshot) return;
      cache = undefined;
      notifyStoreListeners();
    });
  },

  invalidateCache(): void {
    cache = undefined;
    snapshot = null;
  },

  has: (category: Category, workId: string): boolean =>
    Object.hasOwn(load().bookmarks[category], workId),

  getWork(category: Category, id: string): RuntimeBookmark | undefined {
    const item = load().bookmarks[category][id];
    return item && { ...item, playback: item.playback && {...item.playback}, paidEps: [...item.paidEps] };
  },

  getBookmarks: (): BookmarkCollection => cloneBookmarkCollection(load().bookmarks),
  getDeletedBookmarks: (): CategoryTimestampMap => normalizeTimestampMap(load().tombstones),

  saveBookmarks: (data: BookmarkCollection, opts?: SaveBookmarkOptions): void => {
    const newStructured = cloneBookmarkCollection(data, location.hostname);
    const oldStructured = load().bookmarks;
    const tombstones = normalizeTimestampMap(opts?.tombstones ?? load().tombstones);
    const source = opts?.source ?? 'user';
    const now = Date.now();

    let hasCoreChanges = false;
    let scanTimestampChanged = false;

    for (const cat of CATEGORIES) {
      const oldCat = oldStructured[cat] || {};
      const newCat = newStructured[cat] || {};
      const oldKeys = Object.keys(oldCat);
      const newKeys = Object.keys(newCat);

      if (oldKeys.length !== newKeys.length) {
        hasCoreChanges = true;
      }

      if (!opts?.silent) {
        for (const id of oldKeys) {
          if (!newCat[id]) {
            const old = oldCat[id];
            tombstones[cat][id] = Math.max(now, Math.max(old.addedAt, old.progAt ?? 0, old.lastReadAt ?? 0) + 1);
            hasCoreChanges = true;
          }
        }
      }

      for (const id of newKeys) {
        const nextItem = newCat[id];
        const prevItem = oldCat[id];

        if (!prevItem) {
          hasCoreChanges = true;
          if (!opts?.silent) {
            nextItem.catAt = Math.max(nextItem.catAt || 0, now);
            if (source === 'user') {
              nextItem.progAt = Math.max(nextItem.progAt || 0, nextItem.lastReadAt || 0, nextItem.addedAt || now);
            }
            delete tombstones[cat][id];
          }
          continue;
        }

        const progDiff = hasProgressChanged(prevItem, nextItem);
        const catDiff = hasCatalogChanged(prevItem, nextItem);

        if (progDiff) {
          hasCoreChanges = true;
          if (!opts?.silent) {
            if (source !== 'scanner') nextItem.progAt = Math.max(now, nextItem.lastReadAt || 0, (prevItem.progAt ?? 0) + 1);
            delete tombstones[cat][id];
          }
        } else if (nextItem.progAt === undefined) {
          nextItem.progAt = prevItem.progAt ?? (prevItem.lastReadAt || 0);
        }

        if (catDiff) {
          hasCoreChanges = true;
          if (!opts?.silent) {
            nextItem.catAt = now;
          }
        } else if (nextItem.catAt === undefined) {
          nextItem.catAt =
            prevItem.catAt ??
            Math.max(prevItem.exactUpdatedAt || 0, prevItem.latestUpdatedAt || 0, prevItem.addedAt || 0);
        }

        if ((prevItem.lastScannedAt || 0) !== (nextItem.lastScannedAt || 0)) {
          scanTimestampChanged = true;
        }
      }
    }

    persist(newStructured, pruneTombstones(tombstones, now));

    if (hasCoreChanges && !opts?.silent) {
      const dc = parseInt(TokiStorage.getItem(DIRTY_KEY) || '0', 10) || 0;
      TokiStorage.setItem(DIRTY_KEY, (dc + 1).toString());
      TokiStorage.setItem(GIST_UNPUSHED_KEY, 'true');
      if (opts?.isFallbackMode) {
        TokiStorage.setItem(GIST_OFFLINE_DIRTY_KEY, 'true');
      }
    }

    if (hasCoreChanges || scanTimestampChanged || opts?.source === 'sync') {
      notifyStoreListeners(source === 'scanner' && !hasCoreChanges ? 'scan-time' : 'library');
    }
  },

  merge(remote: BookmarkCollection, incoming: CategoryTimestampMap, options: {forceOverwrite?: boolean; isDelta?: boolean}) {
    const local = load();
    const result = joinBookmarkState(local.bookmarks, local.tombstones, remote, incoming, options);
    if (result.hasChanges || options.forceOverwrite) {
      TokiStore.saveBookmarks(result.merged, { silent: true, source: 'sync', tombstones: result.tombstones });
    }
    return result;
  }
};
