export type ComicCategory = 'manhwa' | 'webtoon';

export type UIModePreference = 'auto' | 'desktop' | 'mobile';
export type EffectiveUIMode = 'desktop' | 'mobile';

export type PageDirection = 'rightToLeft' | 'leftToRight';
export type ViewerMode = 'normal' | 'window' | 'fullscreen';
export type ViewerStatus = 'idle' | 'loading' | 'complete' | 'error';
export type PageLoadStatus = 'loading' | 'complete' | 'error';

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

export interface ExtractedSeriesResult {
  urls: string[];
  doc: Document;
}

export type ImageExtractionResult =
  | { state: 'ready'; urls: string[] }
  | { state: 'pending' }
  | { state: 'maintenance' }
  | { state: 'empty' };

export interface SiteAdapter {
  readonly name: 'modern-spa' | 'legacy-theme';
  isMatch(doc?: Document): boolean;
  extractImages(doc?: Document): ImageExtractionResult;
  getNavigationButton(label: '이전화' | '다음화', doc?: Document): HTMLAnchorElement | HTMLButtonElement | null;
  getActionContainer(doc?: Document): HTMLElement | null;
  getBounceTarget(doc?: Document): HTMLElement;
  decorateTriggerButton(button: HTMLButtonElement): void;
  fetchSeriesUrls?(targetUrl: string): Promise<ExtractedSeriesResult | null>;
  applySeriesDom?(seriesData: ExtractedSeriesResult, targetUrl: string): void;
}

export interface TokiViewerNavigateDetail {
  pathname: string;
  category: ComicCategory;
  workId: string;
  episodeId: string;
  documentTitle?: string;
}
