import type { Category } from '../config/constants';

export interface RuntimeBookmark {
  id: string;
  title: string;
  author: string;
  genres: string;
  url: string;
  thumb: string;
  status: string;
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
}

export interface StoredBookmark {
  title: string;
  author?: string;
  genres?: string;
  thumb?: string;
  status: string;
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
}

export type BookmarkCategoryMap<T> = {
  [K in Category]: Record<string, T>;
};

export type BookmarkCollection = BookmarkCategoryMap<RuntimeBookmark>;
export type StoredBookmarkCollection = BookmarkCategoryMap<StoredBookmark>;
