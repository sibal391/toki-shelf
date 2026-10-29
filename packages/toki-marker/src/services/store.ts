import { TokiStorage } from '../storage/gm-storage';
import { TokiDBMapper } from '../storage/db-mapper';
import { ensureStructure } from '../parser/series-parser';
import { CATEGORIES, type Category } from '../config/constants';
import { STORAGE_KEY, DIRTY_KEY, GIST_UNPUSHED_KEY, GIST_OFFLINE_DIRTY_KEY } from '../config/storage-keys';
import { TokiPreferences } from './preferences';
import type { BookmarkCollection, RuntimeBookmark } from '../types/bookmark';
import type { AppState } from '../types/sync';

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
      const parsed = raw ? JSON.parse(raw) : null;
      const mapped = TokiDBMapper.deserialize(parsed);
      return ensureStructure(mapped);
    } catch {
      return { manhwa: {}, webtoon: {}, novel: {} };
    }
  },

  saveBookmarks: (data: BookmarkCollection, opts?: { silent?: boolean; isFallbackMode?: boolean }): void => {
    const newStructured = ensureStructure(data);
    const oldRaw = TokiStorage.getItem(STORAGE_KEY);
    let hasCoreChanges = false;

    if (oldRaw && !(opts && opts.silent)) {
      try {
        const parsedOld = JSON.parse(oldRaw);
        const oldDeserialized = TokiDBMapper.deserialize(parsedOld);
        const oldStructured = ensureStructure(oldDeserialized);

        for (const cat of CATEGORIES) {
          const oldCat = oldStructured[cat] || {};
          const newCat = newStructured[cat] || {};
          const oldKeys = Object.keys(oldCat);
          const newKeys = Object.keys(newCat);

          if (oldKeys.length !== newKeys.length) {
            hasCoreChanges = true;
            break;
          }

          for (const id of newKeys) {
            if (!oldCat[id]) {
              hasCoreChanges = true;
              break;
            }

            const oldItem = oldCat[id];
            const newItem = newCat[id];

            if (
              oldItem.title !== newItem.title ||
              oldItem.author !== newItem.author ||
              oldItem.status !== newItem.status ||
              oldItem.lastReadEp !== newItem.lastReadEp ||
              oldItem.lastReadEpLink !== newItem.lastReadEpLink ||
              oldItem.latestEp !== newItem.latestEp ||
              oldItem.nextEp !== newItem.nextEp ||
              oldItem.nextEpLink !== newItem.nextEpLink ||
              oldItem.url !== newItem.url ||
              oldItem.firstEpLink !== newItem.firstEpLink ||
              Boolean(oldItem.isMissing) !== Boolean(newItem.isMissing) ||
              (oldItem.paidToFreeTransitionAt || 0) !== (newItem.paidToFreeTransitionAt || 0) ||
              (oldItem.paidEps?.length || 0) !== (newItem.paidEps?.length || 0)
            ) {
              hasCoreChanges = true;
              break;
            }
          }
          if (hasCoreChanges) break;
        }
      } catch (diffErr) {
        console.error('Diff calculation failed:', diffErr);
        hasCoreChanges = true;
      }
    } else if (!oldRaw) {
      hasCoreChanges = true;
    }

    const serialized = TokiDBMapper.serialize(newStructured);
    TokiStorage.setItem(STORAGE_KEY, JSON.stringify(serialized));

    if (hasCoreChanges && !(opts && opts.silent)) {
      const dc = parseInt(TokiStorage.getItem(DIRTY_KEY) || '0', 10);
      TokiStorage.setItem(DIRTY_KEY, (dc + 1).toString());
      TokiStorage.setItem(GIST_UNPUSHED_KEY, 'true');
      if (opts?.isFallbackMode) {
        TokiStorage.setItem(GIST_OFFLINE_DIRTY_KEY, 'true');
      }
    }
  }
};
