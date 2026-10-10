export const ID_BOOKMARKS_WRAPPER = 'my-local-bookmarks';
export const ID_MANHWA_BTN = 'my-local-btn';
export const ID_VIEWER_UI = 'toki-go-bookmark';

export const CATEGORIES = ['manhwa', 'webtoon', 'novel'] as const;
export type Category = (typeof CATEGORIES)[number];

export const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
