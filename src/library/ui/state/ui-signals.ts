import { signal } from '@preact/signals';
import type { Category } from '../../domain/constants';
import type { BookmarkCollection } from '../../domain/bookmark';
import { TokiStore } from '../../services/store';
import { TokiPreferences, type DashboardViewMode } from '../../services/preferences';
import { TokiGist } from '../../services/gist-sync';
import { readAttention } from '../../services/attention';
import { SCAN_ATTENTION_KEY } from '../../domain/storage-keys';
import { TokiStorage } from '@/platform/storage';

export type ThemeMode = 'light' | 'dark';

export interface ToastItem {
  id: number;
  message: string;
  type: 'default' | 'success' | 'error';
  hiding: boolean;
  action?: 'attention';
}

export type DialogRequest =
  | {
      kind: 'confirm';
      title: string;
      desc: string;
      resolve: (confirmed: boolean) => void;
    }
  | {
      kind: 'import';
      resolve: (choice: 'merge' | 'overwrite' | null) => void;
    };

export interface ScanButtonUiState {
  phase: 'idle' | 'scanning';
  label: string;
  current?: number;
  total?: number;
}

export function detectCompactViewport(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    const narrow = window.matchMedia('(max-width: 768px)').matches;
    if (narrow) return true;
    if (window.innerWidth > 768) return false;
  }
  return typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent);
}

export const themeSignal = signal<ThemeMode>('light');
export const compactViewportSignal = signal<boolean>(detectCompactViewport());
export const bookmarksSignal = signal<BookmarkCollection>(TokiStore.getBookmarks());
export const attentionSignal = signal(readAttention());
export const reviewOpenSignal = signal(false);

export function syncAttention(): void {
  const next = readAttention();
  if (JSON.stringify(attentionSignal.peek()) !== JSON.stringify(next)) attentionSignal.value = next;
}
export const storeRevisionSignal = signal<number>(0);

export const activeTabSignal = signal<Category>(TokiPreferences.getLastTab());
export const viewModeSignal = signal<DashboardViewMode>(TokiPreferences.getViewMode());
export const searchQuerySignal = signal<string>('');
export const filterModeSignal = signal<'AND' | 'OR'>('AND');
export const selectedStatesSignal = signal<string[]>([]);
export const selectedGenresSignal = signal<string[]>([]);

export const sortPrefSignal = signal<string>(TokiPreferences.getSortPref());
export const sortAscSignal = signal<boolean>(TokiPreferences.getSortAsc());
export const pinUpSignal = signal<boolean>(TokiPreferences.getPinUp());
export const pinClrSignal = signal<boolean>(TokiPreferences.getPinClr());

export const securityModeSignal = signal<boolean>(TokiGist.isSecurityMode());
export const syncEnabledSignal = signal<boolean>(TokiGist.getMode());

export const scanUiSignal = signal<ScanButtonUiState>({ phase: 'idle', label: '스캔' });
export const syncModalOpenSignal = signal<boolean>(false);
export const recoveryTargetSignal = signal<{ id: string; category: Category } | null>(null);
export const dialogQueueSignal = signal<DialogRequest[]>([]);
export const toastsSignal = signal<ToastItem[]>([]);

let storeSubscribed = false;

export function syncSignalsFromStorage(): void {
  syncAttention();
  bookmarksSignal.value = TokiStore.getBookmarks();
  activeTabSignal.value = TokiPreferences.getLastTab();
  viewModeSignal.value = TokiPreferences.getViewMode();
  sortPrefSignal.value = TokiPreferences.getSortPref();
  sortAscSignal.value = TokiPreferences.getSortAsc();
  pinUpSignal.value = TokiPreferences.getPinUp();
  pinClrSignal.value = TokiPreferences.getPinClr();
  securityModeSignal.value = TokiGist.isSecurityMode();
  syncEnabledSignal.value = TokiGist.getMode();
  storeRevisionSignal.value++;
}

export function bindStoreToSignals(): void {
  if (storeSubscribed) return;
  storeSubscribed = true;
  TokiStorage.subscribeKey(SCAN_ATTENTION_KEY, syncAttention);
  TokiStore.subscribe(change => {
    // A scan timestamp affects the backup preview but no card or reader control.
    if (change !== 'scan-time') bookmarksSignal.value = TokiStore.getBookmarks();
    storeRevisionSignal.value++;
  });
}
