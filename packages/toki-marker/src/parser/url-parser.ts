import { ID_VIEWER_UI, type Category } from '../config/constants';

export function getCategoryFromUrl(url: string | null | undefined): Category {
  if (!url) return 'manhwa';
  const m = url.match(/\/(manhwa|webtoon|novel)\//i) || url.match(/\/(manhwa|webtoon|novel)$/i);
  return m ? (m[1].toLowerCase() as Category) : 'manhwa';
}

export function getNormalizedPath(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';
  try {
    const parsed = new URL(url, location.origin);
    return parsed.pathname.replace(/\/$/, '');
  } catch {
    return url.split('?')[0].split('#')[0].replace(/\/$/, '');
  }
}

export function getRelativeUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return url || '';
  try {
    if (url.startsWith('http')) {
      const parsed = new URL(url);
      if (parsed.hostname === location.hostname) {
        return parsed.pathname + parsed.search + parsed.hash;
      }
    }
  } catch {}
  return url;
}

export function isViewerPage(): boolean {
  return /^\/(manhwa|webtoon|novel)\/[^/]+\/[^/?#]+/.test(location.pathname);
}

export function isDetailPage(): boolean {
  return /^\/(manhwa|webtoon|novel)\/[^/]+$/i.test(location.pathname);
}

export function isFavoritesPage(): boolean {
  return location.pathname === '/favorites';
}

export function isViewerUIApplied(): boolean {
  const botActions = document.querySelector('.vw-bot-actions');
  if (!botActions) {
    const legacyNav = document.querySelector('.theme-viewer-nav');
    if (legacyNav) {
      const hasBookmarkBtn = !!legacyNav.querySelector(`.toki-go-bookmark, #${ID_VIEWER_UI}`);
      const hasSiteBookmark = !!legacyNav.querySelector('.theme-viewer-bookmark-btn');
      return hasBookmarkBtn && !hasSiteBookmark;
    }
    return true;
  }
  return !!botActions.querySelector(`#${ID_VIEWER_UI}`);
}
