import type { PageSource } from '@/site/chapter';
import { immersiveSession } from '../session';
import {
  DEFAULT_KEY_BINDINGS,
  DEFAULT_PREFERENCES,
  ELEMENT_ACTIONS,
  GLOBAL_ACTIONS,
  KEYBINDINGS_KEY_PREFIX,
  PREF_KEY_PREFIX
} from '@/reader/domain/defaults';
import { resolveEffectiveForceSinglePage, resolveEffectiveUIMode } from '@/reader/domain/device';
import type {
  EffectiveUIMode,
  KeyBindings,
  PageItemState,
  SeriesNavigationState,
  ViewerAction,
  ViewerMode,
  ViewerPreferences,
  ViewerStatus
} from '@/reader/domain/types';
import { TokiStorage } from '@/platform/storage';

export type StoreTopic =
  | 'mode'
  | 'status'
  | 'preferences'
  | 'keybindings'
  | 'pages'
  | 'page-item'
  | 'series'
  | 'overlay';

type TopicListener = (payload?: unknown) => void;

const PREF_KEYS = Object.keys(DEFAULT_PREFERENCES) as Array<keyof ViewerPreferences>;

export class ViewerStore {
  private preset = '';
  private scriptDefaults: Partial<ViewerPreferences> = {};
  private storedPrefs: Partial<ViewerPreferences> = {};
  private storedKeyBindings: Partial<KeyBindings> = {};
  private unwatchFns: Array<() => void> = [];

  private isImmersive = false;
  private isFullscreen = false;
  private status: ViewerStatus = 'idle';
  private statusMessage = '';
  private pages: PageItemState[] = [];
  private seriesNav: SeriesNavigationState = { hasPrevious: false, hasNext: false };
  private isSettingsOpen = false;
  private isMobileMenuOpen = false;
  private scrollMiddle = 0;
  private viewportSize = { width: 0, height: 0 };

  private listeners = new Map<StoreTopic, Set<TopicListener>>();

  constructor(initialPreset = 'default', scriptDefaults: Partial<ViewerPreferences> = {}) {
    this.setPreset(initialPreset, scriptDefaults);
  }

  subscribe(topic: StoreTopic, listener: TopicListener): () => void {
    let set = this.listeners.get(topic);
    if (!set) {
      set = new Set();
      this.listeners.set(topic, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  private emit(topic: StoreTopic, payload?: unknown): void {
    const set = this.listeners.get(topic);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  }

  setPreset(preset: string, scriptDefaults: Partial<ViewerPreferences> = {}): void {
    if (this.preset === preset) return;
    this.disposeWatchers();
    this.preset = preset;
    this.scriptDefaults = { ...scriptDefaults };
    this.storedPrefs = {};

    for (const key of PREF_KEYS) {
      const storageKey = `${PREF_KEY_PREFIX}.${this.preset}.${key}`;
      const val = TokiStorage.getItem<ViewerPreferences[typeof key] | undefined>(storageKey, undefined);
      if (val != null) {
        (this.storedPrefs as Record<string, unknown>)[key] = val;
      }
      const unwatch = TokiStorage.watch<ViewerPreferences[typeof key]>(storageKey, (newVal) => {
        if (newVal === undefined) {
          delete this.storedPrefs[key];
        } else {
          (this.storedPrefs as Record<string, unknown>)[key] = newVal;
        }
        this.emit('preferences', key);
      });
      this.unwatchFns.push(unwatch);
    }

    const kbKey = `${KEYBINDINGS_KEY_PREFIX}.${this.preset}`;
    const storedKb = TokiStorage.getItem<Partial<KeyBindings> | undefined>(kbKey, undefined);
    this.storedKeyBindings = storedKb && typeof storedKb === 'object' ? { ...storedKb } : {};
    this.unwatchFns.push(
      TokiStorage.watch<Partial<KeyBindings>>(kbKey, (newKb) => {
        this.storedKeyBindings = newKb && typeof newKb === 'object' ? { ...newKb } : {};
        this.emit('keybindings');
      })
    );

    this.emit('preferences');
    this.emit('keybindings');
  }

  disposeWatchers(): void {
    this.preset = '';
    for (const unwatch of this.unwatchFns) {
      unwatch();
    }
    this.unwatchFns = [];
  }

  getPreferences(): ViewerPreferences {
    return {
      ...DEFAULT_PREFERENCES,
      ...this.scriptDefaults,
      ...this.storedPrefs
    };
  }

  getEffectiveUIMode(): EffectiveUIMode {
    return resolveEffectiveUIMode(this.getPreferences().uiMode);
  }

  getEffectiveForceSinglePage(): boolean {
    const prefs = this.getPreferences();
    return resolveEffectiveForceSinglePage(prefs.forceSinglePage, this.getEffectiveUIMode());
  }

  setPreference<K extends keyof ViewerPreferences>(key: K, value: ViewerPreferences[K]): void {
    const storageKey = `${PREF_KEY_PREFIX}.${this.preset}.${key}`;
    this.storedPrefs[key] = value;
    TokiStorage.setItem(storageKey, value);
    this.emit('preferences', key);
  }

  resetAllPreferences(): void {
    for (const key of PREF_KEYS) {
      const storageKey = `${PREF_KEY_PREFIX}.${this.preset}.${key}`;
      delete this.storedPrefs[key];
      TokiStorage.removeItem(storageKey);
    }
    this.emit('preferences');
  }

  getKeyBindings(): KeyBindings {
    const merged = { ...DEFAULT_KEY_BINDINGS };
    for (const [action, keys] of Object.entries(this.storedKeyBindings)) {
      if (Array.isArray(keys)) {
        merged[action as ViewerAction] = [...keys];
      }
    }
    return merged;
  }

  setActionKeyBindings(action: ViewerAction, keys: string[]): void {
    const kbKey = `${KEYBINDINGS_KEY_PREFIX}.${this.preset}`;
    this.storedKeyBindings = {
      ...this.storedKeyBindings,
      [action]: [...keys]
    };
    TokiStorage.setItem(kbKey, this.storedKeyBindings);
    this.emit('keybindings');
  }

  resetAllKeyBindings(): void {
    const kbKey = `${KEYBINDINGS_KEY_PREFIX}.${this.preset}`;
    this.storedKeyBindings = {};
    TokiStorage.removeItem(kbKey);
    this.emit('keybindings');
  }

  getGlobalKeyMap(): Map<string, ViewerAction> {
    const bindings = this.getKeyBindings();
    const map = new Map<string, ViewerAction>();
    for (const action of GLOBAL_ACTIONS) {
      for (const code of bindings[action] || []) {
        map.set(code, action);
      }
    }
    return map;
  }

  getElementKeyMap(): Map<string, ViewerAction> {
    const bindings = this.getKeyBindings();
    const map = new Map<string, ViewerAction>();
    for (const action of ELEMENT_ACTIONS) {
      for (const code of bindings[action] || []) {
        map.set(code, action);
      }
    }
    return map;
  }

  getViewerMode(): ViewerMode {
    if (this.isFullscreen) return 'fullscreen';
    if (this.isImmersive) return 'window';
    return 'normal';
  }

  getIsImmersive(): boolean {
    return this.isImmersive;
  }

  getIsFullscreen(): boolean {
    return this.isFullscreen;
  }

  setModeFlags(flags: { isImmersive?: boolean; isFullscreen?: boolean }): void {
    const prevMode = this.getViewerMode();
    const prevImmersive = this.isImmersive;
    const prevFullscreen = this.isFullscreen;

    if (flags.isImmersive !== undefined) {
      this.isImmersive = flags.isImmersive;
      immersiveSession.set(flags.isImmersive);
      if (!flags.isImmersive) {
        this.isMobileMenuOpen = false;
        this.isSettingsOpen = false;
      }
    }
    if (flags.isFullscreen !== undefined) {
      this.isFullscreen = flags.isFullscreen;
    }

    if (
      prevMode !== this.getViewerMode() ||
      prevImmersive !== this.isImmersive ||
      prevFullscreen !== this.isFullscreen
    ) {
      this.emit('mode');
      this.emit('overlay');
    }
  }

  getStatus(): ViewerStatus {
    return this.status;
  }

  getStatusMessage(): string {
    return this.statusMessage;
  }

  setStatus(status: ViewerStatus, message = ''): void {
    if (this.status === status && this.statusMessage === message) return;
    this.status = status;
    this.statusMessage = message;
    this.emit('status');
  }

  getPages(): readonly PageItemState[] {
    return this.pages;
  }

  setPages(slots: readonly PageSource[]): void {
    const prior = new Map(this.pages.map(page => [page.key, page]));
    this.pages = slots.map(({ key, url, width, height }, index) => {
      const old = prior.get(key);
      if (old && old.url === url) {
        old.index = index;
        if (old.status !== 'complete' && width && height) {
          old.naturalWidth = width;
          old.naturalHeight = height;
        }
        return old;
      }
      return {
        index, key, url, status: url ? 'loading' : 'pending',
        naturalWidth: width, naturalHeight: height, retryCount: 0, triedUrls: []
      };
    });
    this.emit('pages');
  }

  updatePageItem(index: number, patch: Partial<PageItemState>): void {
    const current = this.pages[index];
    if (!current) return;
    this.pages[index] = { ...current, ...patch };
    this.emit('page-item', index);
  }

  getSeriesNav(): SeriesNavigationState {
    return this.seriesNav;
  }

  setSeriesNav(nav: SeriesNavigationState): void {
    this.seriesNav = nav;
    this.emit('series');
  }

  getIsSettingsOpen(): boolean {
    return this.isSettingsOpen;
  }

  setSettingsOpen(open: boolean): void {
    if (this.isSettingsOpen === open) return;
    this.isSettingsOpen = open;
    this.emit('overlay');
  }

  getIsMobileMenuOpen(): boolean {
    return this.isMobileMenuOpen;
  }

  setMobileMenuOpen(open: boolean): void {
    if (this.isMobileMenuOpen === open) return;
    this.isMobileMenuOpen = open;
    this.emit('overlay');
  }

  toggleMobileMenu(): void {
    this.setMobileMenuOpen(!this.isMobileMenuOpen);
  }

  getScrollMiddle(): number {
    return this.scrollMiddle;
  }

  setScrollMiddle(middle: number): void {
    this.scrollMiddle = middle;
  }

  getViewportSize(): { width: number; height: number } {
    return this.viewportSize;
  }

  setViewportSize(width: number, height: number): boolean {
    if (this.viewportSize.width === width && this.viewportSize.height === height) {
      return false;
    }
    this.viewportSize = { width, height };
    return true;
  }
}
