import { CATEGORIES, type Category } from '../domain/constants';

export function isValidCategory(val: string | null | undefined): val is Category {
  return Boolean(val && (CATEGORIES as readonly string[]).includes(val));
}

export function getCategoryFromUrl(url: string | null | undefined): Category {
  if (!url) return 'manhwa';
  const m = url.match(/\/(manhwa|webtoon|novel)\//i) || url.match(/\/(manhwa|webtoon|novel)$/i);
  return m ? (m[1].toLowerCase() as Category) : 'manhwa';
}

export function getNormalizedPath(url: string | null | undefined, baseOrigin?: string): string {
  if (!url || typeof url !== 'string') return '';
  const origin = baseOrigin ?? (typeof location !== 'undefined' ? location.origin : 'https://localhost');
  try {
    const parsed = new URL(url, origin);
    return parsed.pathname.replace(/\/$/, '');
  } catch {
    return url.split('?')[0].split('#')[0].replace(/\/$/, '');
  }
}

export function getRelativeUrl(url: string | null | undefined, currentHostname?: string): string {
  if (!url || typeof url !== 'string') return url || '';
  const host = currentHostname ?? (typeof location !== 'undefined' ? location.hostname : '');
  try {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      const parsed = new URL(url);
      if (host && parsed.hostname === host) {
        return parsed.pathname + parsed.search + parsed.hash;
      }
    }
  } catch {
    // preserve raw URL on parse failure
  }
  return url;
}

export function parseViewerRoute(pathname: string): { category: Category; workId: string; episodeId: string } | null {
  const m = pathname.match(/^\/(manhwa|webtoon|novel)\/([^/?#]+)\/([^/?#]+)\/?$/i);
  if (!m) return null;
  return {
    category: m[1].toLowerCase() as Category,
    workId: m[2],
    episodeId: m[3]
  };
}

export function parseDetailRoute(pathname: string): { category: Category; workId: string } | null {
  const m = pathname.match(/^\/(manhwa|webtoon|novel)\/([^/?#]+)\/?$/i);
  if (!m) return null;
  return {
    category: m[1].toLowerCase() as Category,
    workId: m[2]
  };
}

export function isViewerPage(pathname: string = location.pathname): boolean {
  return parseViewerRoute(pathname) !== null;
}

export function isDetailPage(pathname: string = location.pathname): boolean {
  return parseDetailRoute(pathname) !== null;
}

export function isFavoritesPage(pathname: string = location.pathname): boolean {
  return pathname === '/favorites' || pathname === '/favorites/';
}
