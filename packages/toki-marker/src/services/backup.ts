import { TokiStorage } from '../storage/gm-storage';
import { TokiStore } from './store';
import { TokiDBMapper } from '../storage/db-mapper';
import { TokiPreferences } from './preferences';
import { TokiGist } from './gist-sync';
import { ensureStructure } from '../parser/series-parser';
import { getEffectiveTime } from '../parser/date-parser';
import { showToast } from '../ui/common/toast';
import { showImportDialog } from '../ui/common/modal';
import { STORAGE_KEY, SYNC_AT_KEY, TEXT_BRIDGE_AT_KEY, DIRTY_KEY } from '../config/storage-keys';
import { CATEGORIES } from '../config/constants';
import type { BookmarkCollection } from '../types/bookmark';
import type {
  CategoryTimestampMap,
  ExportSyncTextResult,
  ImportSyncTextResult,
  SyncScope,
  TokiSyncPayload,
  TokiSyncPreferences
} from '../types/sync';

function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    chunks.push(String.fromCharCode.apply(null, Array.from(slice)));
  }
  return btoa(chunks.join(''));
}

function base64ToUint8(base64: string): Uint8Array<ArrayBuffer> {
  const clean = base64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function compressToSyncCode(jsonString: string): Promise<string> {
  const rawBytes = new TextEncoder().encode(jsonString);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      writer.write(rawBytes);
      writer.close();
      const compressedBuf = await new Response(cs.readable).arrayBuffer();
      return 'TM1:' + uint8ToBase64(new Uint8Array(compressedBuf));
    } catch (err) {
      console.warn('[Backup] CompressionStream failed, falling back to TM0:', err);
    }
  }
  return 'TM0:' + uint8ToBase64(rawBytes);
}

export async function decompressFromSyncCode(rawInput: string): Promise<string> {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    throw new Error('입력된 동기화 코드가 비어 있습니다.');
  }

  if (trimmed.startsWith('{')) {
    return trimmed;
  }

  const compact = trimmed.replace(/\s+/g, '');
  if (compact.startsWith('TM1:')) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('현재 브라우저에서 DecompressionStream을 지원하지 않습니다.');
    }
    const compressedBytes = base64ToUint8(compact.slice(4));
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressedBytes);
    writer.close();
    const decompressedBuf = await new Response(ds.readable).arrayBuffer();
    return new TextDecoder().decode(decompressedBuf);
  }

  if (compact.startsWith('TM0:')) {
    const bytes = base64ToUint8(compact.slice(4));
    return new TextDecoder().decode(bytes);
  }

  throw new Error('인식할 수 없는 코드 형식입니다. (TM1:, TM0: 또는 JSON 형식이어야 합니다)');
}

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
  if (typeof prefs.lastTab === 'string' && prefs.lastTab) {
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
  const parsed = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('올바르지 않은 북마크 데이터 구조입니다.');
  }

  const isEnvelope = Boolean(parsed._meta && parsed.bookmarks && typeof parsed.bookmarks === 'object');
  const isDelta = isEnvelope ? Boolean(parsed._meta.isDelta) : false;
  const rawBookmarks = isEnvelope ? parsed.bookmarks : parsed;
  const incomingDeleted: Partial<CategoryTimestampMap> = isEnvelope && parsed.deleted ? parsed.deleted : {};
  const incomingMutated: Partial<CategoryTimestampMap> = isEnvelope && parsed.mutated ? parsed.mutated : {};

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
  const prefsUpdated = isEnvelope ? applyImportedPreferences(parsed.prefs) : false;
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

export function exportData(): void {
  const data = TokiStorage.getItem(STORAGE_KEY) || '{}';
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const pad = (n: number) => n.toString().padStart(2, '0');
  const now = new Date();
  a.download = `toki_bookmarks_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
  showToast('💾 JSON 파일로 백업되었습니다.', 'success');
}

export function importData(onSuccess?: () => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,.txt';
  input.onchange = (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = (event.target?.result as string) || '';
        const action = await showImportDialog();
        if (!action) return;

        const mode = action === 'overwrite' ? 'overwrite' : 'smart_merge';
        const result = await importSyncText(text, mode);

        if (TokiGist.getMode() && !TokiGist.isSecurityMode()) {
          TokiGist.push(true);
        }

        showToast(
          mode === 'overwrite'
            ? `✅ 덮어쓰기 완료 (총 ${result.totalWorkCount}개 작품)`
            : `✅ 스마트 병합 완료 (반영 ${result.importedWorkCount}건 / 총 ${result.totalWorkCount}개 작품)`,
          'success'
        );
        if (onSuccess) onSuccess();
      } catch (err: any) {
        console.error('[Backup] File import failed:', err);
        showToast(`❌ 올바르지 않은 백업 파일입니다: ${err?.message || '파싱 오류'}`, 'error');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}
