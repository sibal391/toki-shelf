import type { Category } from './constants';

export type SeriesStatus = 'ongoing' | 'completed' | string;

export interface Playback {
  episodeId: string;
  seconds: number;
  duration: number | null;
  completed: boolean;
}

export interface RuntimeBookmark {
  playback?: Playback;
  id: string;
  title: string;
  author: string;
  genres: string;
  url: string;
  thumb: string;
  status: SeriesStatus;
  firstEpLink: string | null;
  latestEp: string;
  lastReadEp: string | null;
  lastReadEpLink: string | null;
  lastReadAt: number | null;
  nextEp: string | null;
  nextEpLink: string | null;
  addedAt: number;
  latestUpdatedAt: number;
  exactUpdatedAt: number;
  parsedUpdatedAt: number;
  lastScannedAt: number | null;
  paidEps: string[];
  paidToFreeTransitionAt: number;
  isMissing: boolean;
  /** User reading progress / explicit-reset LWW clock (never bumped by background scanner) */
  progAt?: number;
  /** Catalog metadata LWW clock */
  catAt?: number;
}

export interface StoredBookmark {
  playback?: Playback;
  title: string;
  author?: string;
  genres?: string;
  thumb?: string;
  status: SeriesStatus;
  firstEpId?: string;
  latestEp: string;
  lastReadEp?: string;
  lastReadEpId?: string;
  nextEp?: string;
  nextEpId?: string;
  addedAt: number;
  lastReadAt?: number;
  lastScannedAt?: number;
  latestUpdatedAt: number;
  updatedAt: number;
  paidEps?: string[];
  paidToFreeAt?: number;
  isMissing?: boolean;
  progAt?: number;
  catAt?: number;
}

export type BookmarkCategoryMap<T> = {
  [K in Category]: Record<string, T>;
};

export type BookmarkCollection = BookmarkCategoryMap<RuntimeBookmark>;
export type StoredBookmarkCollection = BookmarkCategoryMap<StoredBookmark>;

export interface BookmarkStats {
  total: number;
  ongoing: number;
  completed: number;
  reading: number;
  unread: number;
}

export type DashboardBookmarkItem = RuntimeBookmark & {
  hasNewUp?: boolean;
  isClr?: boolean;
  category: Category;
};

export interface SearchSeriesCandidate {
  url: string;
  title: string;
  thumb: string;
  kind: string;
  genre: string;
  ep: string;
  paidEpsLength?: number;
}
