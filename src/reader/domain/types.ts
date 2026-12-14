export type ComicCategory = 'manhwa' | 'webtoon';

export type UIModePreference = 'auto' | 'desktop' | 'mobile';
export type EffectiveUIMode = 'desktop' | 'mobile';

export type PageDirection = 'rightToLeft' | 'leftToRight';
export type ViewerMode = 'normal' | 'window' | 'fullscreen';
export type ViewerStatus = 'idle' | 'loading' | 'rendering' | 'complete' | 'error';
export type PageLoadStatus = 'pending' | 'loading' | 'complete' | 'error';

export type ViewerAction =
  | 'toggleViewer'
  | 'nextPage'
  | 'previousPage'
  | 'nextSeries'
  | 'previousSeries'
  | 'download'
  | 'refresh'
  | 'decreaseSinglePageCount'
  | 'increaseSinglePageCount'
  | 'anchorSinglePageCount'
  | 'speedUp'
  | 'speedDown'
  | 'toggleAutoScroll'
  | 'increaseWidth'
  | 'decreaseWidth';

export type KeyBindings = Record<ViewerAction, string[]>;

export interface ViewerPreferences {
  backgroundColor: string;
  singlePageCount: number;
  forceSinglePage: boolean | null;
  maxZoomOutExponent: number;
  maxZoomInExponent: number;
  webtoonMaxZoomOutExponent: number;
  webtoonMaxZoomInExponent: number;
  pageDirection: PageDirection;
  isFullscreenPreferred: boolean;
  fullscreenNoticeCount: number;
  webtoonMode: boolean;
  webtoonScrollSpeed: number;
  webtoonFriction: number;
  webtoonWidth: number;
  webtoonAutoScroll: boolean;
  uiMode: UIModePreference;
}

export interface PageItemState {
  key: string;
  index: number;
  url: string;
  status: PageLoadStatus;
  naturalWidth: number;
  naturalHeight: number;
  retryCount: number;
  triedUrls: string[];
}

export interface SeriesNavigationState {
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious?: () => void | Promise<void>;
  onNext?: () => void | Promise<void>;
}

export interface DownloadProgressEvent {
  total: number;
  started: number;
  settled: number;
  rejected: number;
  status: 'ongoing' | 'complete' | 'error' | 'cancelled';
}
