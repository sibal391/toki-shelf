import type { KeyBindings, ViewerAction, ViewerPreferences } from './types';

export const WAS_IMMERSIVE_SESSION_KEY = 'vim_comic_viewer.was_immersive';
export const PREF_KEY_PREFIX = 'vim_comic_viewer.preferences';
export const KEYBINDINGS_KEY_PREFIX = 'vim_comic_viewer.keybindings';

export const TOKI_VIEWER_NAVIGATE_EVENT = 'toki:viewer-navigate';

export const RESERVED_CATEGORY_SLUGS = new Set([
  'updates',
  'new',
  'ing',
  'completed',
  'adult',
  'bl',
  'rank',
  'list',
  'search',
  'genre'
]);

export const DEFAULT_PREFERENCES: ViewerPreferences = {
  backgroundColor: '#eeeeee',
  singlePageCount: 1,
  forceSinglePage: null,
  maxZoomOutExponent: 3,
  maxZoomInExponent: 3,
  webtoonMaxZoomOutExponent: 7,
  webtoonMaxZoomInExponent: 7,
  pageDirection: 'rightToLeft',
  isFullscreenPreferred: false,
  fullscreenNoticeCount: 0,
  webtoonMode: false,
  webtoonScrollSpeed: 1.0,
  webtoonFriction: 0.85,
  webtoonWidth: 100,
  webtoonAutoScroll: false,
  uiMode: 'auto'
};

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  toggleViewer: ['KeyI', 'Numpad0', 'Enter'],
  nextPage: ['KeyJ', 'ArrowDown', 'KeyQ', 'PageDown'],
  previousPage: ['KeyK', 'ArrowUp', 'PageUp'],
  nextSeries: ['KeyL', 'ArrowRight', 'KeyW'],
  previousSeries: ['KeyH', 'ArrowLeft'],
  download: ['Semicolon'],
  refresh: ['Quote'],
  decreaseSinglePageCount: ['Comma'],
  increaseSinglePageCount: ['Period'],
  anchorSinglePageCount: ['Slash'],
  speedUp: ['BracketRight'],
  speedDown: ['BracketLeft'],
  toggleAutoScroll: ['KeyS'],
  increaseWidth: ['Equal'],
  decreaseWidth: ['Minus']
};

export const GLOBAL_ACTIONS: ViewerAction[] = ['toggleViewer', 'nextSeries', 'previousSeries'];

export const ELEMENT_ACTIONS: ViewerAction[] = [
  'nextPage',
  'previousPage',
  'download',
  'refresh',
  'decreaseSinglePageCount',
  'increaseSinglePageCount',
  'anchorSinglePageCount',
  'speedUp',
  'speedDown',
  'toggleAutoScroll',
  'increaseWidth',
  'decreaseWidth'
];

export const COMMON_BINDING_ACTIONS: ViewerAction[] = [
  'toggleViewer',
  'download',
  'refresh',
  'nextSeries',
  'previousSeries'
];

export const PAGE_BINDING_ACTIONS: ViewerAction[] = [
  'nextPage',
  'previousPage',
  'increaseSinglePageCount',
  'decreaseSinglePageCount',
  'anchorSinglePageCount'
];

export const WEBTOON_BINDING_ACTIONS: ViewerAction[] = [
  'speedUp',
  'speedDown',
  'toggleAutoScroll',
  'increaseWidth',
  'decreaseWidth'
];

export const KEY_CODE_DISPLAY_NAMES: Record<string, string> = {
  KeyI: 'i',
  KeyJ: 'j',
  KeyK: 'k',
  KeyU: 'u',
  KeyH: 'h',
  KeyL: 'l',
  KeyQ: 'q',
  KeyW: 'w',
  KeyS: 's',
  Numpad0: 'NumPad0',
  Enter: 'Enter⏎',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  PageUp: 'PgUp',
  PageDown: 'PgDown',
  Semicolon: ';',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Quote: "'",
  BracketRight: ']',
  BracketLeft: '[',
  Equal: '=',
  Minus: '-'
};

export function getKeyDisplayName(code: string): string {
  return KEY_CODE_DISPLAY_NAMES[code] ?? code;
}
