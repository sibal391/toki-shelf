export const ID_BOOKMARKS_WRAPPER = 'my-local-bookmarks';

export const CATEGORIES = ['manhwa', 'webtoon', 'novel', 'anime'] as const;
export type Category = (typeof CATEGORIES)[number];

export function isValidCategory(val: unknown): val is Category {
  return typeof val === 'string' && (CATEGORIES as readonly string[]).includes(val);
}
