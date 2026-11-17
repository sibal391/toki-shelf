import { TokiStorage } from '../infra/gm-storage';
import { TokiDBMapper } from './db-mapper';
import {
  createEmptyTimestampMap,
  joinBookmarkState,
  normalizeTimestampMap
} from './crdt-merge';
import { ensureStructure } from '../parsers/series';
import { CATEGORIES } from '../domain/constants';
import {
  DELETED_BOOKMARKS_KEY,
  DIRTY_KEY,
  GIST_OFFLINE_DIRTY_KEY,
  GIST_UNPUSHED_KEY,
  MUTATED_BOOKMARKS_KEY,
  STORAGE_KEY
} from '../domain/storage-keys';
import { TokiPreferences } from './preferences';
import type { BookmarkCollection, RuntimeBookmark } from '../domain/bookmark';
import type { AppState, CategoryTimestampMap, TimerHandle } from '../domain/sync';

const TOMBSTONE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const BATCH_FLUSH_DELAY_MS = 250;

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

export function hasItemChanged(oldItem: RuntimeBookmark, newItem: RuntimeBookmark): boolean {
  return hasProgressChanged(oldItem, newItem) || hasCatalogChanged(oldItem, newItem);
}

function cloneBookmarkCollection(source: BookmarkCollection): BookmarkCollection {
  const result: BookmarkCollection = { manhwa: {}, webtoon: {}, novel: {} };
  for (const cat of CATEGORIES) {
    const catObj = source[cat] || {};
    for (const [id, item] of Object.entries(catObj)) {
      result[cat][id] = {
        ...item,
        paidEps: item.paidEps ? [...item.paidEps] : []
      };
    }
  }
  return result;
}

export interface MergeBookmarkOptions {
  forceOverwrite?: boolean;
  isDelta?: boolean;
  isGistPull?: boolean;
  lastSyncAt?: number;
  incomingDeleted?: Partial<CategoryTimestampMap>;
  incomingMutated?: Partial<CategoryTimestampMap>;
}

export interface MergeBookmarkResult {
  merged: BookmarkCollection;
  hasChanges: boolean;
  deletedAppliedCount: number;
}

export interface SaveBookmarkOptions {
  silent?: boolean;
  isFallbackMode?: boolean;
  source?: 'user' | 'scanner' | 'sync';
  batchFlush?: boolean;
}

type StoreChangeListener = () => void;

let memoryCache: BookmarkCollection | null = null;
let cachedStorageSnapshot: string | null = null;
let tombstonesCache: CategoryTimestampMap | null = null;
let cachedTombstonesSnapshot: string | null = null;
let batchFlushTimer: TimerHandle = null;
let crossTabListenersBound = false;

const storeListeners = new Set<StoreChangeListener>();

function notifyStoreListeners(): void {
  storeListeners.forEach((fn) => fn());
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

function loadBookmarksIntoMemory(): BookmarkCollection {
  const raw = TokiStorage.getItem(STORAGE_KEY);
  if (memoryCache && raw === cachedStorageSnapshot) {
    return memoryCache;
  }
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const mapped = TokiDBMapper.deserialize(parsed);
    memoryCache = ensureStructure(mapped);
    cachedStorageSnapshot = raw;
  } catch {
    memoryCache = { manhwa: {}, webtoon: {}, novel: {} };
    cachedStorageSnapshot = raw;
  }
  return memoryCache;
}

function loadTombstonesIntoMemory(): CategoryTimestampMap {
  const raw = TokiStorage.getItem(DELETED_BOOKMARKS_KEY);
  if (tombstonesCache && raw === cachedTombstonesSnapshot) {
    return tombstonesCache;
  }
  try {
    tombstonesCache = normalizeTimestampMap(raw ? JSON.parse(raw) : null);
    cachedTombstonesSnapshot = raw;
  } catch {
    tombstonesCache = createEmptyTimestampMap();
    cachedTombstonesSnapshot = raw;
  }
  return tombstonesCache;
}

function flushMemoryToStorage(): void {
  if (batchFlushTimer) {
    clearTimeout(batchFlushTimer);
    batchFlushTimer = null;
  }
  if (memoryCache) {
    const serialized = JSON.stringify(TokiDBMapper.serialize(memoryCache));
    cachedStorageSnapshot = serialized;
    TokiStorage.setItem(STORAGE_KEY, serialized);
  }
  if (tombstonesCache) {
    const cleaned = pruneTombstones(tombstonesCache);
    tombstonesCache = cleaned;
    const rawTombs = JSON.stringify(cleaned);
    cachedTombstonesSnapshot = rawTombs;
    TokiStorage.setItem(DELETED_BOOKMARKS_KEY, rawTombs);
  }
}

export const appState: AppState = {
  filters: { states: [], genres: [] },
  filterMode: 'AND',
  searchQuery: '',
  activeTab: TokiPreferences.getLastTab(),
  isScanning: false,
  isSyncing: false,
  btnTimeout: null,
  debounceTimer: null,
  isPushing: false
};

export const TokiStore = {
  state: appState,

  subscribe: (listener: StoreChangeListener): (() => void) => {
    storeListeners.add(listener);
    return () => {
      storeListeners.delete(listener);
    };
  },

  initCrossTabSync: (): void => {
    if (crossTabListenersBound) return;
    crossTabListenersBound = true;

    TokiStorage.subscribeKey(STORAGE_KEY, (newVal, remote) => {
      if (remote && newVal !== cachedStorageSnapshot) {
        memoryCache = null;
        cachedStorageSnapshot = null;
        loadBookmarksIntoMemory();
        notifyStoreListeners();
      }
    });

    TokiStorage.subscribeKey(DELETED_BOOKMARKS_KEY, (newVal, remote) => {
      if (remote && newVal !== cachedTombstonesSnapshot) {
        tombstonesCache = null;
        cachedTombstonesSnapshot = null;
        loadTombstonesIntoMemory();
      }
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => flushMemoryToStorage());
    }
  },

  invalidateCache: (): void => {
    memoryCache = null;
    cachedStorageSnapshot = null;
    tombstonesCache = null;
    cachedTombstonesSnapshot = null;
  },

  flushPersistence: (): void => {
    flushMemoryToStorage();
  },

  getBookmarks: (): BookmarkCollection => {
    return cloneBookmarkCollection(loadBookmarksIntoMemory());
  },

  getDeletedBookmarks: (): CategoryTimestampMap => {
    return normalizeTimestampMap(loadTombstonesIntoMemory());
  },

  getMutatedBookmarks: (): CategoryTimestampMap => {
    try {
      const raw = TokiStorage.getItem(MUTATED_BOOKMARKS_KEY);
      return normalizeTimestampMap(raw ? JSON.parse(raw) : null);
    } catch {
      return createEmptyTimestampMap();
    }
  },

  saveBookmarkMetadata: (deletedMap: CategoryTimestampMap, mutatedMap?: CategoryTimestampMap): void => {
    const cleaned = pruneTombstones(deletedMap);
    tombstonesCache = cleaned;
    const rawTombs = JSON.stringify(cleaned);
    cachedTombstonesSnapshot = rawTombs;
    TokiStorage.setItem(DELETED_BOOKMARKS_KEY, rawTombs);
    if (mutatedMap) {
      TokiStorage.setItem(MUTATED_BOOKMARKS_KEY, JSON.stringify(mutatedMap));
    }
  },

  saveBookmarks: (data: BookmarkCollection, opts?: SaveBookmarkOptions): void => {
    const newStructured = ensureStructure(cloneBookmarkCollection(data));
    const oldStructured = loadBookmarksIntoMemory();
    const tombstones = normalizeTimestampMap(loadTombstonesIntoMemory());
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
            tombstones[cat][id] = now;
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
            nextItem.progAt = Math.max(now, nextItem.lastReadAt || 0);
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

    memoryCache = newStructured;
    tombstonesCache = pruneTombstones(tombstones, now);

    if (opts?.batchFlush) {
      if (!batchFlushTimer) {
        batchFlushTimer = setTimeout(() => flushMemoryToStorage(), BATCH_FLUSH_DELAY_MS);
      }
    } else {
      flushMemoryToStorage();
    }

    if (hasCoreChanges && !opts?.silent) {
      const dc = parseInt(TokiStorage.getItem(DIRTY_KEY) || '0', 10) || 0;
      TokiStorage.setItem(DIRTY_KEY, (dc + 1).toString());
      TokiStorage.setItem(GIST_UNPUSHED_KEY, 'true');
      if (opts?.isFallbackMode) {
        TokiStorage.setItem(GIST_OFFLINE_DIRTY_KEY, 'true');
      }
    }

    if (hasCoreChanges || scanTimestampChanged) {
      notifyStoreListeners();
    }
  },

  mergeBookmarkCollections: (
    localData: BookmarkCollection,
    remoteData: BookmarkCollection,
    options: MergeBookmarkOptions = {}
  ): MergeBookmarkResult => {
    const localTombstones = TokiStore.getDeletedBookmarks();

    // Upgrade incoming v2 mutated clocks onto remoteData if passed separately
    if (options.incomingMutated) {
      const mutMap = normalizeTimestampMap(options.incomingMutated);
      for (const cat of CATEGORIES) {
        for (const [id, ts] of Object.entries(mutMap[cat])) {
          const rItem = remoteData[cat]?.[id];
          if (rItem && ts > 0) {
            rItem.catAt = Math.max(rItem.catAt || 0, ts);
            if (!rItem.lastReadEp && ts > (rItem.progAt || 0)) {
              rItem.progAt = ts;
            }
          }
        }
      }
    }

    const { merged, tombstones, hasChanges, deletedAppliedCount } = joinBookmarkState(
      localData,
      localTombstones,
      remoteData,
      options.incomingDeleted,
      {
        forceOverwrite: options.forceOverwrite,
        isDelta: options.isDelta
      }
    );

    TokiStore.saveBookmarkMetadata(tombstones);
    return { merged, hasChanges, deletedAppliedCount };
  }
};
