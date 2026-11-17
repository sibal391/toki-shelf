import { TokiStorage } from '../infra/gm-storage';
import { compressToSyncCode, decompressFromSyncCode } from '../infra/compression';
import { TokiStore } from './store';
import { TokiDBMapper } from './db-mapper';
import { TokiPreferences } from './preferences';
import { ensureStructure } from '../parsers/series';
import { getEffectiveTime } from '../parsers/date';
import { isValidCategory } from '../parsers/url';
import { DIRTY_KEY, STORAGE_KEY, SYNC_AT_KEY, TEXT_BRIDGE_AT_KEY } from '../domain/storage-keys';
import { CATEGORIES } from '../domain/constants';
import type { BookmarkCollection } from '../domain/bookmark';
import type {
  CategoryTimestampMap,
  ExportSyncTextResult,
  ImportSyncTextResult,
  SyncScope,
  TokiSyncPayload,
  TokiSyncPreferences
} from '../domain/sync';

export { compressToSyncCode, decompressFromSyncCode };

export function getLastSyncAnchorTimestamp(): number {
  const lastGistSync = parseInt(TokiStorage.getItem(SYNC_AT_KEY) || '0', 10) || 0;
  const lastTextBridge = parseInt(TokiStorage.getItem(TEXT_BRIDGE_AT_KEY) || '0', 10) || 0;
  return Math.max(lastGistSync, lastTextBridge);
}

export function resolveScopeSinceTimestamp(scope: SyncScope): { isDelta: boolean; sinceTimestamp: number } {
  const now = Date.now();
  switch (scope) {
    case 'delta_12h':
      return { isDelta: true, sinceTimestamp: now - 12 * 3600 * 1000 };
    case 'delta_24h':
      return { isDelta: true, sinceTimestamp: now - 24 * 3600 * 1000 };
    case 'delta_7d':
      return { isDelta: true, sinceTimestamp: now - 7 * 24 * 3600 * 1000 };
    case 'delta_auto': {
      const anchor = getLastSyncAnchorTimestamp();
      if (anchor > 0) {
        return { isDelta: true, sinceTimestamp: anchor };
      }
      return { isDelta: false, sinceTimestamp: 0 };
    }
    case 'full':
    default:
      return { isDelta: false, sinceTimestamp: 0 };
  }
}

export function buildSyncPayload(scope: SyncScope = 'delta_auto'): TokiSyncPayload {
  const bookmarks = TokiStore.getBookmarks();
  const deletedMap = TokiStore.getDeletedBookmarks();
  const mutatedMap = TokiStore.getMutatedBookmarks();
  const { isDelta, sinceTimestamp } = resolveScopeSinceTimestamp(scope);

  const filteredBookmarks: BookmarkCollection = {
    manhwa: {},
    webtoon: {},
    novel: {}
  };
  const filteredDeleted: Partial<CategoryTimestampMap> = {};
  const filteredMutated: Partial<CategoryTimestampMap> = {};

  let workCount = 0;
  let deletedCount = 0;

  for (const cat of CATEGORIES) {
    const catMarks = bookmarks[cat] || {};
    const catMutated = mutatedMap[cat] || {};
    const catDeleted = deletedMap[cat] || {};

    for (const [id, item] of Object.entries(catMarks)) {
      const mutTs = catMutated[id] || 0;
      const itemLastActive = Math.max(getEffectiveTime(item), item.lastScannedAt || 0, mutTs);

      if (!isDelta || itemLastActive >= sinceTimestamp) {
        filteredBookmarks[cat][id] = item;
        workCount++;
        if (mutTs > 0) {
          if (!filteredMutated[cat]) filteredMutated[cat] = {};
          filteredMutated[cat]![id] = mutTs;
        }
      }
    }

    for (const [delId, delTs] of Object.entries(catDeleted)) {
      if (!delTs) continue;
      if (!isDelta || delTs >= sinceTimestamp) {
        if (!filteredDeleted[cat]) filteredDeleted[cat] = {};
        filteredDeleted[cat]![delId] = delTs;
        deletedCount++;
      }
    }
  }

  const prefs: TokiSyncPreferences = {
    sort: TokiPreferences.getSortPref(),
    pinUp: TokiPreferences.getPinUp(),
    pinClr: TokiPreferences.getPinClr(),
    sortAsc: TokiPreferences.getSortAsc(),
    lastTab: TokiPreferences.getLastTab()
  };

  return {
    _meta: {
      app: 'toki-marker',
      version: 2,
      scope,
      isDelta,
      sinceTimestamp,
      exportedAt: Date.now(),
      workCount,
      deletedCount
    },
    bookmarks: TokiDBMapper.serialize(filteredBookmarks),
    deleted: deletedCount > 0 ? filteredDeleted : undefined,
    mutated: Object.keys(filteredMutated).length > 0 ? filteredMutated : undefined,
    prefs
  };
}

export async function exportSyncText(scope: SyncScope = 'delta_auto'): Promise<ExportSyncTextResult> {
  const payload = buildSyncPayload(scope);
  const rawJson = JSON.stringify(payload);
  const code = await compressToSyncCode(rawJson);

  TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());

  const rawLength = rawJson.length;
  const compressedLength = code.length;
  const compressionRatio = rawLength > 0 ? Math.max(0, Math.round((1 - compressedLength / rawLength) * 100)) : 0;

  return {
    code,
    scope,
    isDelta: payload._meta.isDelta,
    sinceTimestamp: payload._meta.sinceTimestamp,
    workCount: payload._meta.workCount,
    deletedCount: payload._meta.deletedCount,
    rawLength,
    compressedLength,
    compressionRatio
  };
}

function applyImportedPreferences(prefs?: TokiSyncPreferences): boolean {
  if (!prefs || typeof prefs !== 'object') return false;
  let updated = false;
  if (typeof prefs.sort === 'string' && prefs.sort) {
    TokiPreferences.setSortPref(prefs.sort);
    updated = true;
  }
  if (typeof prefs.pinUp === 'boolean') {
    TokiPreferences.setPinUp(prefs.pinUp);
    updated = true;
  }
  if (typeof prefs.pinClr === 'boolean') {
    TokiPreferences.setPinClr(prefs.pinClr);
    updated = true;
  }
  if (typeof prefs.sortAsc === 'boolean') {
    TokiPreferences.setSortAsc(prefs.sortAsc);
    updated = true;
  }
  if (typeof prefs.lastTab === 'string' && isValidCategory(prefs.lastTab)) {
    TokiPreferences.setLastTab(prefs.lastTab);
    TokiStore.state.activeTab = prefs.lastTab;
    updated = true;
  }
  return updated;
}

export async function importSyncText(
  rawText: string,
  mode: 'smart_merge' | 'overwrite' = 'smart_merge'
): Promise<ImportSyncTextResult> {
  const jsonStr = await decompressFromSyncCode(rawText);
  const parsed: unknown = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('올바르지 않은 북마크 데이터 구조입니다.');
  }

  const obj = parsed as Record<string, unknown>;
  const isEnvelope = Boolean(obj._meta && obj.bookmarks && typeof obj.bookmarks === 'object');
  const metaObj = isEnvelope && typeof obj._meta === 'object' ? (obj._meta as { isDelta?: boolean }) : null;
  const isDelta = Boolean(metaObj?.isDelta);
  const rawBookmarks = isEnvelope ? obj.bookmarks : obj;
  const incomingDeleted = (isEnvelope && obj.deleted ? obj.deleted : {}) as Partial<CategoryTimestampMap>;
  const incomingMutated = (isEnvelope && obj.mutated ? obj.mutated : {}) as Partial<CategoryTimestampMap>;

  const sanitizedData = ensureStructure(rawBookmarks);
  const runtimeData = TokiDBMapper.deserialize(sanitizedData);
  const now = Date.now();

  let importedWorkCount = 0;
  for (const cat of CATEGORIES) {
    for (const key of Object.keys(runtimeData[cat] || {})) {
      const item = runtimeData[cat][key];
      if (!item.addedAt) item.addedAt = now;
      if (!item.latestUpdatedAt) item.latestUpdatedAt = now;
      importedWorkCount++;
    }
  }

  const localData = TokiStore.getBookmarks();
  let finalBookmarks: BookmarkCollection;
  let deletedAppliedCount = 0;

  if (mode === 'overwrite') {
    if (isDelta) {
      const { merged, deletedAppliedCount: delCount } = TokiStore.mergeBookmarkCollections(localData, runtimeData, {
        forceOverwrite: true,
        incomingDeleted,
        incomingMutated
      });
      finalBookmarks = merged;
      deletedAppliedCount = delCount;
    } else {
      finalBookmarks = runtimeData;
    }
  } else {
    const { merged, deletedAppliedCount: delCount } = TokiStore.mergeBookmarkCollections(localData, runtimeData, {
      forceOverwrite: false,
      incomingDeleted,
      incomingMutated
    });
    finalBookmarks = merged;
    deletedAppliedCount = delCount;
  }

  TokiStore.saveBookmarks(finalBookmarks);
  const prefsUpdated = isEnvelope
    ? applyImportedPreferences(obj.prefs as TokiSyncPreferences | undefined)
    : false;
  TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
  TokiStorage.setItem(DIRTY_KEY, '1');

  const totalWorkCount = CATEGORIES.reduce((sum, cat) => sum + Object.keys(finalBookmarks[cat] || {}).length, 0);

  return {
    mode,
    isDelta,
    importedWorkCount,
    deletedAppliedCount,
    totalWorkCount,
    prefsUpdated
  };
}

export function getRawBackupJson(): { filename: string; content: string } {
  const content = TokiStorage.getItem(STORAGE_KEY) || '{}';
  const pad = (n: number) => n.toString().padStart(2, '0');
  const now = new Date();
  const filename = `toki_bookmarks_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;
  TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
  return { filename, content };
}
