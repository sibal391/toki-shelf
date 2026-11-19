import { TokiStorage } from '../infra/gm-storage';
import { compressToSyncCode, decompressFromSyncCode } from '../infra/compression';
import { TokiStore } from './store';
import { TokiDBMapper } from './db-mapper';
import { TokiPreferences } from './preferences';
import { unpackSyncEnvelope } from './crdt-merge';
import { getEffectiveTime } from '../parsers/date';
import { isValidCategory } from '../parsers/url';
import {
  DIRTY_KEY,
  GIST_FALLBACK_KEY,
  GIST_OFFLINE_DIRTY_KEY,
  GIST_UNPUSHED_KEY,
  SYNC_AT_KEY,
  TEXT_BRIDGE_AT_KEY
} from '../domain/storage-keys';
import { CATEGORIES } from '../domain/constants';
import type { BookmarkCollection } from '../domain/bookmark';
import type {
  CategoryTimestampMap,
  ExportSyncTextResult,
  ImportSyncTextResult,
  SyncScope,
  SyncScopePreview,
  TokiSyncEnvelopeV3,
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

export function getSyncScopePreview(scope: SyncScope = 'delta_auto'): SyncScopePreview {
  const bookmarks = TokiStore.getBookmarks();
  const deletedMap = TokiStore.getDeletedBookmarks();
  const { isDelta, sinceTimestamp } = resolveScopeSinceTimestamp(scope);

  let workCount = 0;
  let deletedCount = 0;

  for (const cat of CATEGORIES) {
    const catMarks = bookmarks[cat] || {};
    const catDeleted = deletedMap[cat] || {};

    for (const item of Object.values(catMarks)) {
      const itemLastActive = Math.max(
        getEffectiveTime(item),
        item.lastScannedAt || 0,
        item.progAt || 0,
        item.catAt || 0
      );

      if (!isDelta || itemLastActive >= sinceTimestamp) {
        workCount++;
      }
    }

    for (const delTs of Object.values(catDeleted)) {
      if (!delTs) continue;
      if (!isDelta || delTs >= sinceTimestamp) {
        deletedCount++;
      }
    }
  }

  return {
    scope,
    isDelta,
    sinceTimestamp,
    workCount,
    deletedCount
  };
}

export function buildSyncPayload(scope: SyncScope = 'delta_auto'): TokiSyncEnvelopeV3 {
  const bookmarks = TokiStore.getBookmarks();
  const deletedMap = TokiStore.getDeletedBookmarks();
  const { isDelta, sinceTimestamp } = resolveScopeSinceTimestamp(scope);

  const filteredBookmarks: BookmarkCollection = {
    manhwa: {},
    webtoon: {},
    novel: {}
  };
  const filteredTombstones: Partial<CategoryTimestampMap> = {};

  let workCount = 0;
  let deletedCount = 0;

  for (const cat of CATEGORIES) {
    const catMarks = bookmarks[cat] || {};
    const catDeleted = deletedMap[cat] || {};

    for (const [id, item] of Object.entries(catMarks)) {
      const itemLastActive = Math.max(
        getEffectiveTime(item),
        item.lastScannedAt || 0,
        item.progAt || 0,
        item.catAt || 0
      );

      if (!isDelta || itemLastActive >= sinceTimestamp) {
        filteredBookmarks[cat][id] = item;
        workCount++;
      }
    }

    for (const [delId, delTs] of Object.entries(catDeleted)) {
      if (!delTs) continue;
      if (!isDelta || delTs >= sinceTimestamp) {
        if (!filteredTombstones[cat]) filteredTombstones[cat] = {};
        filteredTombstones[cat]![delId] = delTs;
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
      version: 3,
      scope,
      isDelta,
      sinceTimestamp,
      exportedAt: Date.now(),
      workCount,
      deletedCount
    },
    bookmarks: TokiDBMapper.serialize(filteredBookmarks),
    tombstones: deletedCount > 0 ? filteredTombstones : undefined,
    deleted: deletedCount > 0 ? filteredTombstones : undefined,
    prefs
  };
}

export async function exportSyncText(scope: SyncScope = 'delta_auto'): Promise<ExportSyncTextResult> {
  const payload = buildSyncPayload(scope);
  const rawJson = JSON.stringify(payload);
  const code = await compressToSyncCode(rawJson);

  if (payload._meta.workCount > 0 || payload._meta.deletedCount > 0) {
    TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
  }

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

export function applyImportedPreferences(prefs?: TokiSyncPreferences): boolean {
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
  const unpacked = unpackSyncEnvelope(parsed);
  const now = Date.now();

  let importedWorkCount = 0;
  for (const cat of CATEGORIES) {
    for (const key of Object.keys(unpacked.bookmarks[cat] || {})) {
      const item = unpacked.bookmarks[cat][key];
      if (!item.addedAt) item.addedAt = now;
      if (!item.latestUpdatedAt) item.latestUpdatedAt = now;
      importedWorkCount++;
    }
  }

  const localData = TokiStore.getBookmarks();
  const { merged, hasChanges, deletedAppliedCount } = TokiStore.mergeBookmarkCollections(
    localData,
    unpacked.bookmarks,
    {
      forceOverwrite: mode === 'overwrite',
      isDelta: unpacked.isDelta,
      incomingDeleted: unpacked.tombstones
    }
  );

  // Preserve original CRDT progAt/catAt timestamps and tombstone clocks without stamping Date.now()
  TokiStore.saveBookmarks(merged, { silent: true, source: 'sync' });
  const prefsUpdated = unpacked.isEnvelope ? applyImportedPreferences(unpacked.prefs) : false;
  TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
  if (hasChanges || mode === 'overwrite' || prefsUpdated) {
    TokiStorage.setItem(DIRTY_KEY, '1');
    TokiStorage.setItem(GIST_UNPUSHED_KEY, 'true');
    if (TokiStorage.getItem(GIST_FALLBACK_KEY) === 'true') {
      TokiStorage.setItem(GIST_OFFLINE_DIRTY_KEY, 'true');
    }
  }

  const totalWorkCount = CATEGORIES.reduce((sum, cat) => sum + Object.keys(merged[cat] || {}).length, 0);

  return {
    mode,
    isDelta: unpacked.isDelta,
    importedWorkCount,
    deletedAppliedCount,
    totalWorkCount,
    prefsUpdated
  };
}

export function getRawBackupJson(): { filename: string; content: string } {
  TokiStore.flushPersistence();
  const fullEnvelope = buildSyncPayload('full');
  const content = JSON.stringify(fullEnvelope, null, 2);
  const pad = (n: number) => n.toString().padStart(2, '0');
  const now = new Date();
  const filename = `toki_bookmarks_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;
  return { filename, content };
}
