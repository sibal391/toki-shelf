import { canonicalWorkId, validEpisodeId } from '@/library/domain/identity';
import { isValidCategory, type Category } from '@/library/domain/constants';

export function getNormalizedPath(url: string | null | undefined, baseOrigin?: string): string {
  if (!url || typeof url !== 'string') return '';
  const origin = baseOrigin ?? 'https://localhost';
  try {
    // URL resolves dot segments and drops some controls before pathname is available.
    const input = url.split(/[?#]/,1)[0];
    if (/[\\\u0000-\u001f\u007f]/.test(input) || /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(input)) return '';
    const parts = new URL(url, origin).pathname.replace(/\/$/, '').split('/');
    if (isValidCategory(parts[1]) && parts[2]) parts[2] = canonicalWorkId(parts[2]) ?? parts[2];
    return parts.join('/');
  } catch {
    return '';
  }
}

export type Work = { category: Category; workId: string };
export type Episode = Work & { kind: 'episode'; pathname: string; episodeId: string };
export type Route = Episode | (Work & { kind: 'detail'; pathname: string }) |
  { kind: 'shelf' | 'other'; pathname: string };

export function parseRoute(path: string, origin?: string): Route {
  const pathname = getNormalizedPath(path, origin);
  if (pathname === '/favorites') return { kind: 'shelf', pathname };
  const [, category, workId, episodeId, extra] = pathname.split('/');
  if (extra === undefined && isValidCategory(category) && canonicalWorkId(workId)) {
    if (episodeId === undefined) return { kind: 'detail', pathname, category, workId };
    if (validEpisodeId(episodeId)) return { kind: 'episode', pathname, category, workId, episodeId };
  }
  return { kind: 'other', pathname };
}

export function isComic(category: Category): category is 'webtoon' | 'manhwa' {
  return category === 'webtoon' || category === 'manhwa';
}

export function isComicEpisodePath(path: string): boolean {
  const route = parseRoute(path);
  return route.kind === 'episode' && isComic(route.category);
}

export function isFavoritesPage(path: string): boolean {
  return parseRoute(path).kind === 'shelf';
}

// A login prompt, an unrelated work and a link off site are never "next".
export function episodeLink(href: string | null | undefined, work: Work, origin = location.origin): string | null {
  if (!href || href.startsWith('#')) return null;
  const url = URL.parse(href, origin);
  if (!url || url.origin !== origin || url.username || url.password) return null;
  const route = parseRoute(href, origin);
  return route.kind === 'episode' && route.category === work.category && route.workId === canonicalWorkId(work.workId)
    ? route.pathname : null;
}
