export interface AppState {
  filters: { states: string[]; genres: string[] };
  filterMode: 'AND' | 'OR';
  searchQuery: string;
  activeTab: string;
  isScanning: boolean;
  isSyncing: boolean;
  btnTimeout: any;
  debounceTimer: any;
  isPushing: boolean;
}

export interface GistFile {
  content: string;
}

export interface GistResponse {
  id: string;
  files: Record<string, GistFile>;
  updated_at: string;
}
