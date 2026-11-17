export const ID_BOOKMARKS_WRAPPER = 'my-local-bookmarks';
export const ID_MANHWA_BTN = 'my-local-btn';
export const ID_THUMB_BTN = 'my-local-thumb-btn';
export const ID_VIEWER_UI = 'toki-go-bookmark';
export const ID_NOVEL_BOOKMARK_BTN = 'toki-novel-bookmark-btn';

export const CATEGORIES = ['manhwa', 'webtoon', 'novel'] as const;
export type Category = (typeof CATEGORIES)[number];

export function checkIsMobile(ua?: string): boolean {
  const agent = ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  return /Android|iPhone|iPad/i.test(agent);
}

export const isMobile = checkIsMobile();
