import type { Category } from './constants';
import type { StoredBookmarkCollection } from './bookmark';

export type TimerHandle = ReturnType<typeof setTimeout> | null;
export type ScanMode = 'auto' | 'force' | 'smart';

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
 * Unified Sync Envelope v4 shared identically across GitHub Gist, TM1 Text Bridge, and File Backup.
 */
export interface TokiSyncEnvelopeV4 {
  _meta: {
    app: 'toki-shelf';
    version: 4;
    scope: SyncScope;
    isDelta: boolean;
    sinceTimestamp: number;
    exportedAt: number;
    workCount: number;
    deletedCount: number;
  };
  bookmarks: StoredBookmarkCollection;
  tombstones?: Partial<CategoryTimestampMap>;
  prefs?: TokiSyncPreferences;
}

export type TokiSyncPayload = TokiSyncEnvelopeV4;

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
  ownerId?: string;
  current?: number;
  total?: number;
  count?: number;
  recovered?: number;
  uncollected?: number;
  missing?: number;
  selected?: boolean;
  force?: boolean;
  scanType?: ScanMode;
  totalKeys?: number;
  incomplete?: boolean;
  /** Received from older tabs still running 2.2.1 or earlier. */
  abortedByWaf?: boolean;
}
