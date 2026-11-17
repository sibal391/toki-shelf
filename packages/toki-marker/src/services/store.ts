import { TokiStorage } from '../infra/gm-storage';
import { TokiDBMapper } from './db-mapper';
import { ensureStructure } from '../parsers/series';
import { getEffectiveTime } from '../parsers/date';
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
import type { AppState, CategoryTimestampMap } from '../domain/sync';

const TOMBSTONE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

function ensureCategoryMap(raw: unknown): CategoryTimestampMap {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<CategoryTimestampMap>) : {};
  return {
    manhwa: obj.manhwa && typeof obj.manhwa === 'object' ? { ...obj.manhwa } : {},
    webtoon: obj.webtoon && typeof obj.webtoon === 'object' ? { ...obj.webtoon } : {},
    novel: obj.novel && typeof obj.novel === 'object' ? { ...obj.novel } : {}
  };
}

function areStringArraysEqual(a?: string[], b?: string[]): boolean {
  const arrA = a || [];
  const arrB = b || [];
  if (arrA.length !== arrB.length) return false;
  for (let i = 0; i < arrA.length; i++) {
    if (arrA[i] !== arrB[i]) return false;
  }
  return true;
}

export function hasItemChanged(oldItem: RuntimeBookmark, newItem: RuntimeBookmark): boolean {
  return (
    oldItem.title !== newItem.title ||
    oldItem.author !== newItem.author ||
    oldItem.status !== newItem.status ||
    oldItem.lastReadEp !== newItem.lastReadEp ||
    oldItem.lastReadEpLink !== newItem.lastReadEpLink ||
    (oldItem.lastReadAt || 0) !== (newItem.lastReadAt || 0) ||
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

export interface MergeBookmarkOptions {
  forceOverwrite?: boolean;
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

  getBookmarks: (): BookmarkCollection => {
    try {
      const raw = TokiStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      const mapped = TokiDBMapper.deserialize(parsed);
      return ensureStructure(mapped);
    } catch {
      return { manhwa: {}, webtoon: {}, novel: {} };
    }
  },

  getDeletedBookmarks: (): CategoryTimestampMap => {
    try {
      const raw = TokiStorage.getItem(DELETED_BOOKMARKS_KEY);
      return ensureCategoryMap(raw ? JSON.parse(raw) : null);
    } catch {
      return { manhwa: {}, webtoon: {}, novel: {} };
    }
  },

  getMutatedBookmarks: (): CategoryTimestampMap => {
    try {
      const raw = TokiStorage.getItem(MUTATED_BOOKMARKS_KEY);
      return ensureCategoryMap(raw ? JSON.parse(raw) : null);
    } catch {
      return { manhwa: {}, webtoon: {}, novel: {} };
    }
  },

  saveBookmarkMetadata: (deletedMap: CategoryTimestampMap, mutatedMap: CategoryTimestampMap): void => {
    const cutoff = Date.now() - TOMBSTONE_RETENTION_MS;
    for (const cat of CATEGORIES) {
      for (const [id, ts] of Object.entries(deletedMap[cat] || {})) {
        if (!ts || ts < cutoff) {
          delete deletedMap[cat][id];
        }
      }
    }
    TokiStorage.setItem(DELETED_BOOKMARKS_KEY, JSON.stringify(deletedMap));
    TokiStorage.setItem(MUTATED_BOOKMARKS_KEY, JSON.stringify(mutatedMap));
  },

  saveBookmarks: (data: BookmarkCollection, opts?: { silent?: boolean; isFallbackMode?: boolean }): void => {
    const newStructured = ensureStructure(data);
    const oldRaw = TokiStorage.getItem(STORAGE_KEY);
    let hasCoreChanges = false;
    const now = Date.now();

    const deletedMap = TokiStore.getDeletedBookmarks();
    const mutatedMap = TokiStore.getMutatedBookmarks();
    let metaChanged = false;

    if (oldRaw) {
      try {
        const parsedOld: unknown = JSON.parse(oldRaw);
        const oldDeserialized = TokiDBMapper.deserialize(parsedOld);
        const oldStructured = ensureStructure(oldDeserialized);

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
                deletedMap[cat][id] = now;
                delete mutatedMap[cat][id];
                metaChanged = true;
                hasCoreChanges = true;
              }
            }
          }

          for (const id of newKeys) {
            if (!oldCat[id]) {
              hasCoreChanges = true;
              if (!opts?.silent) {
                mutatedMap[cat][id] = now;
                delete deletedMap[cat][id];
                metaChanged = true;
              }
              continue;
            }

            if (hasItemChanged(oldCat[id], newCat[id])) {
              hasCoreChanges = true;
              if (!opts?.silent) {
                mutatedMap[cat][id] = now;
                delete deletedMap[cat][id];
                metaChanged = true;
              }
            }
          }
        }
      } catch (diffErr) {
        console.error('[TokiStore] Diff calculation failed:', diffErr);
        hasCoreChanges = true;
      }
    } else {
      hasCoreChanges = true;
      if (!opts?.silent) {
        for (const cat of CATEGORIES) {
          for (const id of Object.keys(newStructured[cat] || {})) {
            mutatedMap[cat][id] = now;
            delete deletedMap[cat][id];
            metaChanged = true;
          }
        }
      }
    }

    if (metaChanged) {
      TokiStore.saveBookmarkMetadata(deletedMap, mutatedMap);
    }

    const serialized = TokiDBMapper.serialize(newStructured);
    TokiStorage.setItem(STORAGE_KEY, JSON.stringify(serialized));

    if (hasCoreChanges && !opts?.silent) {
      const dc = parseInt(TokiStorage.getItem(DIRTY_KEY) || '0', 10) || 0;
      TokiStorage.setItem(DIRTY_KEY, (dc + 1).toString());
      TokiStorage.setItem(GIST_UNPUSHED_KEY, 'true');
      if (opts?.isFallbackMode) {
        TokiStorage.setItem(GIST_OFFLINE_DIRTY_KEY, 'true');
      }
    }
  },

  mergeBookmarkCollections: (
    localData: BookmarkCollection,
    remoteData: BookmarkCollection,
    options: MergeBookmarkOptions = {}
  ): MergeBookmarkResult => {
    const localDeleted = TokiStore.getDeletedBookmarks();
    const localMutated = TokiStore.getMutatedBookmarks();
    const remoteDeleted = options.incomingDeleted || {};
    const remoteMutated = options.incomingMutated || {};
    const lastSyncAt = options.lastSyncAt || 0;

    const isLocalEmpty =
      Object.keys(localData.novel || {}).length +
        Object.keys(localData.manhwa || {}).length +
        Object.keys(localData.webtoon || {}).length ===
      0;

    const merged: BookmarkCollection = {
      manhwa: { ...localData.manhwa },
      webtoon: { ...localData.webtoon },
      novel: { ...localData.novel }
    };

    let hasChanges = false;
    let deletedAppliedCount = 0;

    for (const cat of CATEGORIES) {
      const remoteCatData = remoteData[cat] || {};
      const localCatData = localData[cat] || {};

      for (const [key, remoteItem] of Object.entries(remoteCatData)) {
        const localItem = localCatData[key];
        const lDelTs = localDeleted[cat]?.[key] || 0;
        const rMutTs = remoteMutated[cat]?.[key] || 0;
        const remoteActivityTime = Math.max(getEffectiveTime(remoteItem), rMutTs);

        if (!localItem) {
          if (!options.forceOverwrite && lDelTs > remoteActivityTime) {
            hasChanges = true;
            continue;
          }
          if (
            options.isGistPull &&
            !options.forceOverwrite &&
            !isLocalEmpty &&
            lastSyncAt > 0 &&
            remoteActivityTime <= lastSyncAt
          ) {
            hasChanges = true;
          } else {
            merged[cat][key] = { ...remoteItem };
            delete localDeleted[cat][key];
            if (rMutTs > (localMutated[cat][key] || 0)) {
              localMutated[cat][key] = rMutTs;
            }
            hasChanges = true;
          }
        } else if (options.forceOverwrite) {
          merged[cat][key] = { ...remoteItem };
          delete localDeleted[cat][key];
          hasChanges = true;
        } else {
          const localReadTime = localItem.lastReadAt || 0;
          const remoteReadTime = remoteItem.lastReadAt || 0;
          const lMutTs = localMutated[cat]?.[key] || 0;

          const localUpdateTime = Math.max(
            localItem.exactUpdatedAt || 0,
            localItem.parsedUpdatedAt || 0,
            localItem.latestUpdatedAt || 0,
            localItem.addedAt || 0
          );
          const remoteUpdateTime = Math.max(
            remoteItem.exactUpdatedAt || 0,
            remoteItem.parsedUpdatedAt || 0,
            remoteItem.latestUpdatedAt || 0,
            remoteItem.addedAt || 0
          );

          let itemChanged = false;
          const mergedItem: RuntimeBookmark = { ...localItem };

          const isRemoteExplicitReset =
            !remoteItem.lastReadEp && Boolean(localItem.lastReadEp) && rMutTs > localReadTime && rMutTs > lMutTs;
          const isLocalExplicitReset =
            !localItem.lastReadEp && Boolean(remoteItem.lastReadEp) && lMutTs > remoteReadTime && lMutTs > rMutTs;

          if (isRemoteExplicitReset) {
            mergedItem.lastReadEp = null;
            mergedItem.lastReadEpLink = null;
            mergedItem.lastReadAt = null;
            mergedItem.nextEp = null;
            mergedItem.nextEpLink = null;
            itemChanged = true;
          } else if (!isLocalExplicitReset && remoteReadTime > localReadTime) {
            mergedItem.lastReadEp = remoteItem.lastReadEp;
            mergedItem.lastReadEpLink = remoteItem.lastReadEpLink;
            mergedItem.lastReadAt = remoteItem.lastReadAt;
            mergedItem.nextEp = remoteItem.nextEp;
            mergedItem.nextEpLink = remoteItem.nextEpLink;
            itemChanged = true;
          } else if (!isLocalExplicitReset && remoteReadTime === localReadTime && remoteUpdateTime > localUpdateTime) {
            if (remoteItem.nextEpLink && !localItem.nextEpLink) {
              mergedItem.nextEp = remoteItem.nextEp;
              mergedItem.nextEpLink = remoteItem.nextEpLink;
              itemChanged = true;
            }
          }

          if (remoteUpdateTime > localUpdateTime) {
            mergedItem.latestEp = remoteItem.latestEp;
            mergedItem.exactUpdatedAt = remoteItem.exactUpdatedAt;
            mergedItem.parsedUpdatedAt = remoteItem.parsedUpdatedAt;
            mergedItem.latestUpdatedAt = remoteItem.latestUpdatedAt;
            mergedItem.status = remoteItem.status || localItem.status;
            mergedItem.genres = remoteItem.genres || localItem.genres;
            mergedItem.author = remoteItem.author || localItem.author;
            mergedItem.thumb = remoteItem.thumb || localItem.thumb;
            mergedItem.url = remoteItem.url || localItem.url;
            mergedItem.firstEpLink = remoteItem.firstEpLink || localItem.firstEpLink;
            if (remoteItem.paidEps && remoteItem.paidEps.length > 0) {
              mergedItem.paidEps = remoteItem.paidEps;
            }
            if ((remoteItem.paidToFreeTransitionAt || 0) > (localItem.paidToFreeTransitionAt || 0)) {
              mergedItem.paidToFreeTransitionAt = remoteItem.paidToFreeTransitionAt;
            }
            itemChanged = true;
          } else {
            if (!mergedItem.genres && remoteItem.genres) {
              mergedItem.genres = remoteItem.genres;
              itemChanged = true;
            }
            if (!mergedItem.author && remoteItem.author) {
              mergedItem.author = remoteItem.author;
              itemChanged = true;
            }
            if (!mergedItem.thumb && remoteItem.thumb) {
              mergedItem.thumb = remoteItem.thumb;
              itemChanged = true;
            }
            if (!mergedItem.firstEpLink && remoteItem.firstEpLink) {
              mergedItem.firstEpLink = remoteItem.firstEpLink;
              itemChanged = true;
            }
          }

          if (mergedItem.latestEp && mergedItem.lastReadEp && mergedItem.latestEp === mergedItem.lastReadEp) {
            if (mergedItem.nextEp !== null || mergedItem.nextEpLink !== null) {
              mergedItem.nextEp = null;
              mergedItem.nextEpLink = null;
              itemChanged = true;
            }
          }

          const minAddedAt = Math.min(localItem.addedAt || Infinity, remoteItem.addedAt || Infinity);
          if (minAddedAt !== Infinity && minAddedAt !== mergedItem.addedAt) {
            mergedItem.addedAt = minAddedAt;
            itemChanged = true;
          }

          if (itemChanged) {
            merged[cat][key] = mergedItem;
            hasChanges = true;
          }
          if (rMutTs > lMutTs) {
            localMutated[cat][key] = rMutTs;
          }
        }
      }

      const rCatDeleted = remoteDeleted[cat] || {};
      for (const [delKey, rDelTs] of Object.entries(rCatDeleted)) {
        if (!rDelTs) continue;
        const localItem = merged[cat][delKey];
        if (localItem) {
          const lMutTs = localMutated[cat]?.[delKey] || 0;
          const localActivityTime = Math.max(localItem.lastReadAt || 0, localItem.addedAt || 0, lMutTs);
          if (rDelTs > localActivityTime) {
            delete merged[cat][delKey];
            localDeleted[cat][delKey] = Math.max(localDeleted[cat]?.[delKey] || 0, rDelTs);
            delete localMutated[cat][delKey];
            deletedAppliedCount++;
            hasChanges = true;
          }
        } else {
          localDeleted[cat][delKey] = Math.max(localDeleted[cat]?.[delKey] || 0, rDelTs);
        }
      }

      if (options.isGistPull && !options.forceOverwrite && !isLocalEmpty) {
        for (const key of Object.keys(localCatData)) {
          if (!remoteCatData[key] && merged[cat][key]) {
            const localItem = localCatData[key];
            const addedTime = localItem.addedAt || 0;
            const lMutTs = localMutated[cat]?.[key] || 0;
            if (lastSyncAt > 0 && addedTime < lastSyncAt && lMutTs < lastSyncAt) {
              delete merged[cat][key];
              deletedAppliedCount++;
              hasChanges = true;
            }
          }
        }
      }
    }

    TokiStore.saveBookmarkMetadata(localDeleted, localMutated);
    return { merged, hasChanges, deletedAppliedCount };
  }
};
