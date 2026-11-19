import type { Category } from './constants';
import type { StoredBookmarkCollection } from './bookmark';

export type TimerHandle = ReturnType<typeof setTimeout> | null;
export type ScanMode = 'auto' | 'force' | 'smart';

export interface AppState {
  filters: { states: string[]; genres: string[] };
  filterMode: 'AND' | 'OR';
  searchQuery: string;
  activeTab: Category;
  isScanning: boolean;
  isSyncing: boolean;
  btnTimeout: TimerHandle;
  debounceTimer: TimerHandle;
  isPushing: boolean;
}

export interface GistFile {
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

export interface GistResponse {
  id: string;
  files: Record<string, GistFile | undefined>;
  updated_at: string;
}

export type SyncScope = 'delta_auto' | 'delta_12h' | 'delta_24h' | 'delta_7d' | 'full';

export type CategoryTimestampMap = Record<Category, Record<string, number>>;

export interface TokiSyncPreferences {
  sort?: string;
  pinUp?: boolean;
  pinClr?: boolean;
  sortAsc?: boolean;
  lastTab?: string;
}

/**
 * Unified Sync Envelope v3 shared identically across GitHub Gist, TM1 Text Bridge, and File Backup.
 * Backward-compatible readers accept v1 (bare StoredBookmarkCollection) and v2 (deleted/mutated maps).
 */
export interface TokiSyncEnvelopeV3 {
  _meta: {
    app: 'toki-marker';
    version: 3;
    scope: SyncScope;
    isDelta: boolean;
    sinceTimestamp: number;
    exportedAt: number;
    workCount: number;
    deletedCount: number;
  };
  bookmarks: StoredBookmarkCollection;
  tombstones?: Partial<CategoryTimestampMap>;
  /** Included as alias of tombstones for seamless compatibility with v2 readers */
  deleted?: Partial<CategoryTimestampMap>;
  prefs?: TokiSyncPreferences;
}

export type TokiSyncPayload = TokiSyncEnvelopeV3;

export interface SyncScopePreview {
  scope: SyncScope;
  isDelta: boolean;
  sinceTimestamp: number;
  workCount: number;
  deletedCount: number;
}

export interface ExportSyncTextResult {
  code: string;
  scope: SyncScope;
  isDelta: boolean;
  sinceTimestamp: number;
  workCount: number;
  deletedCount: number;
  rawLength: number;
  compressedLength: number;
  compressionRatio: number;
}

export interface ImportSyncTextResult {
  mode: 'smart_merge' | 'overwrite';
  isDelta: boolean;
  importedWorkCount: number;
  deletedAppliedCount: number;
  totalWorkCount: number;
  prefsUpdated: boolean;
}

export interface ScanMessage {
  type: 'PROGRESS' | 'DONE';
  current?: number;
  total?: number;
  count?: number;
  recovered?: number;
  force?: boolean;
  scanType?: ScanMode;
  totalKeys?: number;
  abortedByWaf?: boolean;
}
