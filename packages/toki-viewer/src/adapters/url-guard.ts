import { RESERVED_CATEGORY_SLUGS } from '@/domain/defaults';
import type { ComicCategory } from '@/domain/types';

export interface ParsedComicEpisodeRoute {
  pathname: string;
  category: ComicCategory;
  workId: string;
  episodeId: string;
}

const AD_OR_CHROME_SELECTOR = [
  '[data-br]',
  '[data-brs]',
  '[data-bs]',
  '[data-bp]',
  'header',
  'footer',
  '#comments-anchor',
  '.cs-section',
  '.vw-top',
  '.vw-bot-actions',
  '.vw-bot-mini',
  '.vw-bot-layout',
  '.vw-eplist'
].join(', ');

const NOISE_URL_KEYWORDS = [
  'toon_category',
  'logo',
  'banner',
  'avatar',
  'thumb',
  'favicon',
  'icon',
  'ad_',
  'widget',
  'partner',
  'google',
  'analytics',
  'popup',
  'loading'
];

export function getNormalizedPathname(urlOrPath: string | null | undefined, baseOrigin?: string): string {
  if (!urlOrPath || typeof urlOrPath !== 'string') return '';
  try {
    const origin = baseOrigin || (typeof location !== 'undefined' ? location.origin : 'https://example.com');
    const parsed = new URL(urlOrPath, origin);
    return parsed.pathname.replace(/\/+$/, '');
  } catch {
    return urlOrPath.split('?')[0].split('#')[0].replace(/\/+$/, '');
  }
}

export function parseComicEpisodeRoute(urlOrPath: string | null | undefined): ParsedComicEpisodeRoute | null {
  const pathname = getNormalizedPathname(urlOrPath);
  if (!pathname) return null;
  const match = pathname.match(/^\/(manhwa|webtoon)\/([^/?#]+)\/([^/?#]+)$/i);
  if (!match) return null;
  const category = match[1].toLowerCase() as ComicCategory;
  const workId = match[2];
  const episodeId = match[3];
  if (RESERVED_CATEGORY_SLUGS.has(workId.toLowerCase())) return null;
  return { pathname, category, workId, episodeId };
}

export function isComicEpisodePath(urlOrPath: string | null | undefined): boolean {
  return parseComicEpisodeRoute(urlOrPath) !== null;
}

export function isAdOrChromeElement(el: Element | null): boolean {
  if (!el) return true;
  return Boolean(el.closest(AD_OR_CHROME_SELECTOR));
}

export function filterNoiseImageUrls(urls: string[]): string[] {
  const seen = new Set<string>();
  const filtered: string[] = [];
  for (const raw of urls) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) continue;
    if (seen.has(trimmed)) continue;
    const lower = trimmed.toLowerCase();
    if (NOISE_URL_KEYWORDS.some((kw) => lower.includes(kw))) continue;
    seen.add(trimmed);
    filtered.push(trimmed);
  }
  return filtered;
}

export function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
