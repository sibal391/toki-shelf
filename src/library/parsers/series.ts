import { canonicalWorkId } from '../domain/identity';
import { activeIn, isActive } from '@/site/active';
import type { Category } from '../domain/constants';
import type { RuntimeBookmark, SearchSeriesCandidate } from '../domain/bookmark';
import type { ScanMode } from '../domain/sync';
import { getNormalizedPath } from '@/site/route';
import { parseExactUpdatedAt, parseSiteDateToTimestamp } from './date';
import { EPISODE_ITEM_SELECTOR, extractFirstEpLink, findFallbackNextEp, type ParsedEpisode } from './episode';

const KST_OFFSET_MS = 9 * 3_600_000;
const DAY_MS = 86_400_000;

export interface SeriesPageSnapshot {
  title: string;
  author: string;
  genres: string;
  thumb: string;
  status: string;
  firstEpLink: string | null;
  episodes: ParsedEpisode[];
}

export interface PageAnomalyStatus {
  is404: boolean;
  isBlocked: boolean;
}

export function detectSeriesPageAnomaly(status: number, doc: Document, htmlText: string): PageAnomalyStatus {
  const isBlocked =
    status === 403 ||
    status === 429 ||
    htmlText.includes('cf-browser-verification') ||
    htmlText.includes('Ray ID:') ||
    doc.title.includes('Just a moment');

  const is404 =
    !isBlocked &&
    (status === 404 ||
      doc.title.includes('404:') ||
      htmlText.includes('작품을 찾을 수 없습니다') ||
      (!activeIn(doc, '.hero-v2-title, .nd-title, .nd-info h1, .novel-title') &&
        doc.title.includes('찾을 수 없')));

  return { is404, isBlocked };
}

// Only the detail page's explicit empty state is a usable negative response.
// A loading shell, an unrelated empty widget or a broken row must remain retryable.
export function hasUncollectedNotice(doc: Document, expectedPath: string): boolean {
  const notice = activeIn(doc, '#episodes.ep-section > .ep-empty > .t');
  if (notice?.textContent?.trim() !== '회차 정보가 아직 수집되지 않았습니다' ||
      !activeIn(doc, '.hero-v2-title, .nd-title, .nd-info h1') || activeIn(doc, EPISODE_ITEM_SELECTOR)) return false;
  const count = activeIn(doc, '#episodes .ep-section-count')?.textContent;
  if (count && /[1-9]/.test(count)) return false;
  // Newtoki may advertise a different canonical host. Compare only the work path.
  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
  return !canonical || getNormalizedPath(canonical) === expectedPath;
}

export function extractAuthor(htmlString?: string, docTitle?: string, doc?: Document): string {
  if (doc) {
    const modernAuthor = activeIn(doc, '.hero-v2-author, .nd-author, .nd-meta a[href*="field=author"]')?.textContent?.trim();
    if (modernAuthor) return modernAuthor;
  }

  let rawTitle = docTitle || '';
  if (htmlString) {
    const titleMatch = htmlString.match(/<title>([^<]+)<\/title>/i);
    if (titleMatch) rawTitle = titleMatch[1];
  }
  const match = rawTitle.match(/^(.*?)\s*-\s*([^|]+?)\s*\|\s*뉴토끼/);
  if (match) {
    const candidate = match[2].trim();
    return /화$|권$|프롤로그|완결|단편|예고편|^\d/.test(candidate) ? '' : candidate;
  }
  return '';
}

export function parseSeriesTitle(doc: Document): string {
  const titleEl = activeIn(doc, '.hero-v2-title, .nd-title, .nd-info h1, .crumb strong');
  const raw = titleEl ? (titleEl.textContent || '').trim() : doc.title.split('|')[0].trim();
  return raw.replace(/\s+(일반웹툰|성인웹툰|BL\/GL|완결웹툰|일본만화|만화)$/i, '').trim();
}

export function parseSeriesGenres(doc: Document): string {
  const genreEls = doc.querySelectorAll('.hero-v2-tags .hero-v2-tag, .nd-tags .nd-tag, .nd-genres .nd-genre');
  if (genreEls.length > 0) {
    return Array.from(genreEls).filter(isActive)
      .map((el) => (el.textContent || '').trim().replace(/\s+/g, ''))
      .filter(Boolean)
      .join(' ');
  }

  return '';
}

export function parseSeriesThumb(doc: Document, baseOrigin?: string): string {
  const origin = baseOrigin ?? doc.location?.origin ?? 'https://localhost';
  const thumbEl = activeIn(doc, '.hero-v2-thumb img, .nd-thumb img');
  let newThumb = '';
  if (thumbEl) {
    newThumb = thumbEl.getAttribute('src') || thumbEl.getAttribute('data-src') || '';
  }
  if (!newThumb) {
    const metaOg = activeIn(doc, 'meta[property="og:image"]');
    if (metaOg) newThumb = metaOg.getAttribute('content') || '';
  }
  if (!newThumb || newThumb.startsWith('data:')) return '';
  if (newThumb.startsWith('//')) return `https:${newThumb}`;
  if (newThumb.startsWith('/')) {
    try {
      return new URL(newThumb, origin).href;
    } catch {
      return newThumb;
    }
  }
  return newThumb;
}

export function parseStatus(doc: Document): string {
  const badges = Array.from(
    doc.querySelectorAll('.hero-v2-badges .pill-status, .nd-badges .pill-status, .nd-thumb .nv-badge, .novel-detail .nv-badge')
  ).filter(isActive);
  return badges.some(
    (el) => el.classList.contains('completed') || el.classList.contains('nv-badge--done') || (el.textContent || '').includes('완결')
  )
    ? 'completed'
    : 'ongoing';
}

export function getCleanTitle(title?: string): string {
  if (!title) return '';
  return title
    .replace(/\[단독\]|\(완결\)|\[.*?\]|\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .join(' ');
}

export function normalizeTitleForComparison(title?: string): string {
  if (!title) return '';
  return title
    .replace(/\[단독\]|\(완결\)|\[.*?\]|\(.*?\)/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase();
}

export function findUnambiguousRecoveryMatch(
  results: SearchSeriesCandidate[],
  targetTitle: string
): SearchSeriesCandidate | null {
  if (results.length === 0) return null;

  const trimmedTarget = targetTitle.trim();
  if (!trimmedTarget) return null;

  const exactMatches = results.filter((r) => r.title?.trim() === trimmedTarget);
  if (exactMatches.length === 1) return exactMatches[0];

  const normalizedTarget = normalizeTitleForComparison(targetTitle);
  if (normalizedTarget) {
    const normalizedMatches = results.filter((r) => normalizeTitleForComparison(r.title) === normalizedTarget);
    if (normalizedMatches.length === 1) return normalizedMatches[0];
  }

  return null;
}

export function buildSeriesSnapshotFromDoc(
  doc: Document,
  htmlText: string,
  episodes: ParsedEpisode[],
  baseOrigin?: string
): SeriesPageSnapshot {
  return {
    title: parseSeriesTitle(doc),
    author: activeIn(doc, '.ani-eps') ? '' : extractAuthor(htmlText, doc.title, doc),
    genres: parseSeriesGenres(doc),
    thumb: parseSeriesThumb(doc, baseOrigin),
    status: parseStatus(doc),
    firstEpLink: extractFirstEpLink(doc, episodes),
    episodes
  };
}

export function findEpisodeIndex(
  episodes: ParsedEpisode[],
  lastReadEpLink: string | null | undefined,
  lastReadEp: string | null | undefined,
  baseOrigin?: string
): number {
  if (lastReadEpLink && lastReadEpLink !== '#disabled') {
    const targetPath = getNormalizedPath(lastReadEpLink, baseOrigin);
    if (targetPath) {
      // The crawler already canonicalizes same-work links. Avoid constructing a
      // URL for each row on every progress and next-label lookup.
      const exact = episodes.findIndex(ep => ep.href === targetPath);
      if (exact !== -1) return exact;
      return episodes.findIndex(
        (ep) => Boolean(ep.href && ep.href !== '#disabled' && getNormalizedPath(ep.href, baseOrigin) === targetPath)
      );
    }
    return -1;
  }
  if (lastReadEp) {
    const first = episodes.findIndex(ep => ep.label === lastReadEp);
    return first >= 0 && first === episodes.findLastIndex(ep => ep.label === lastReadEp) ? first : -1;
  }
  return -1;
}

export function applySeriesSnapshotToBookmark(
  base: RuntimeBookmark,
  snapshot: SeriesPageSnapshot,
  options: { scanType?: ScanMode; now?: number; baseOrigin?: string; updateTitle?: boolean } = {}
): { bookmark: RuntimeBookmark; hasNewEp: boolean } {
  const now = options.now ?? Date.now();
  const scanType = options.scanType ?? 'force';
  const m: RuntimeBookmark = {
    ...base,
    paidEps: [...(base.paidEps || [])]
  };

  if (options.updateTitle && snapshot.title) {
    m.title = snapshot.title;
  }
  m.status = snapshot.status || m.status || 'ongoing';
  m.lastScannedAt = now;

  if (!m.genres && snapshot.genres) {
    m.genres = snapshot.genres;
  }
  if (!m.author && snapshot.author) {
    m.author = snapshot.author;
  }
  if (snapshot.firstEpLink) {
    m.firstEpLink = snapshot.firstEpLink;
  }
  if (snapshot.thumb && m.thumb !== snapshot.thumb) {
    m.thumb = snapshot.thumb;
  }

  const allEps = snapshot.episodes;
  const freeEps = allEps.filter((ep) => !ep.isPaid);
  const paidEpsList = allEps.filter((ep) => ep.isPaid);
  const fetchedPaidEps = paidEpsList.map((ep) => ep.label);

  let hasNewEp = false;

  if (freeEps.length > 0) {
    // Latest readable (or latest free-tier) episode is freeEps[0]
    const latestFree = freeEps[0];
    const fetchedLatestEp = latestFree.label;
    const baseDateTs =
      latestFree.publishedAt !== undefined
        ? latestFree.publishedAt
        : parseSiteDateToTimestamp(latestFree.dateText, now);
    const exactTime =
      latestFree.publishedAt !== undefined ? latestFree.publishedAt : parseExactUpdatedAt(baseDateTs, now);

    const isNewEp = Boolean(fetchedLatestEp) && fetchedLatestEp !== m.latestEp;
    const isPaidToFree = isNewEp && Boolean(m.paidEps && m.paidEps.includes(fetchedLatestEp));

    if (isPaidToFree) {
      m.paidToFreeTransitionAt = now;
    }
    m.paidEps = fetchedPaidEps;

    if (isNewEp) {
      m.latestEp = fetchedLatestEp;
      m.latestUpdatedAt = now;
      m.exactUpdatedAt = exactTime !== null ? exactTime : now;
      m.parsedUpdatedAt = exactTime || baseDateTs || now;
      hasNewEp = true;
    } else if (scanType === 'force' || !m.exactUpdatedAt) {
      m.latestEp = fetchedLatestEp;
      if (!m.exactUpdatedAt && baseDateTs) {
        m.exactUpdatedAt = exactTime !== null ? exactTime : baseDateTs;
        m.parsedUpdatedAt = exactTime || baseDateTs;
      } else if (scanType === 'force' && baseDateTs) {
        const oldDay = Math.floor(((m.exactUpdatedAt || 0) + KST_OFFSET_MS) / DAY_MS);
        const newDay = Math.floor((baseDateTs + KST_OFFSET_MS) / DAY_MS);
        if (oldDay !== newDay || latestFree.publishedAt !== undefined) {
          m.exactUpdatedAt = exactTime !== null ? exactTime : baseDateTs;
          m.parsedUpdatedAt = exactTime || baseDateTs;
        }
      } else if (!m.parsedUpdatedAt && baseDateTs) {
        m.parsedUpdatedAt = baseDateTs;
      }
    }

    if (m.lastReadEpLink || m.lastReadEp) {
      // A title/label match alone must not move a time offset to another cut.
      const fallbackLabel = m.playback ? null : m.lastReadEp;
      const allEpsIdx = findEpisodeIndex(allEps, m.lastReadEpLink, fallbackLabel, options.baseOrigin);
      if (allEpsIdx !== -1) {
        const matchedAll = allEps[allEpsIdx];
        m.lastReadEp = matchedAll.label;
        if (matchedAll.href && matchedAll.href !== '#disabled') {
          m.lastReadEpLink = matchedAll.href;
        }
      }

      const freeLastIdx = findEpisodeIndex(freeEps, m.lastReadEpLink, fallbackLabel, options.baseOrigin);
      const nextIndex = findEpisodeIndex(freeEps, m.nextEpLink, null, options.baseOrigin);
      const confirmed = freeEps[nextIndex];
      if (confirmed && confirmed.label && confirmed.href !== m.lastReadEpLink) {
        m.nextEp = confirmed.label;
      } else if (freeLastIdx > 0) {
        const nextEpEntry = freeEps[freeLastIdx - 1];
        m.nextEp = nextEpEntry.label;
        m.nextEpLink = nextEpEntry.isDisabled ? '#disabled' : nextEpEntry.href;
      } else if (freeLastIdx === 0 && (!m.nextEpLink || m.nextEpLink === '#disabled')) {
        m.nextEp = null;
        m.nextEpLink = null;
      } else if (freeLastIdx === -1 && allEpsIdx >= 0 && m.lastReadEp) {
        const fallback = findFallbackNextEp(allEps, freeEps, allEpsIdx);
        m.nextEp = fallback.nextEp;
        m.nextEpLink = fallback.nextEpLink;
      }
    }
  } else if (allEps.length) {
    m.paidEps = fetchedPaidEps;
  }

  return { bookmark: m, hasNewEp };
}

export function parseSearchResultsFromDoc(doc: Document, category: Category): SearchSeriesCandidate[] {
  const cards = doc.querySelectorAll(
    `.search-results-grid a[href*="/${category}/"], main a[href*="/${category}/"]`
  );

  const found: SearchSeriesCandidate[] = [];
  const uniqueUrls = new Set<string>();

  cards.forEach((a) => {
    const url = a.getAttribute('href');
    if (!url) return;
    const [, type, segment, extra] = url.split(/[?#]/,1)[0].replace(/\/$/, '').split('/');
    const id = canonicalWorkId(segment);
    if (!url.startsWith('/') || type !== category || extra !== undefined || !id) return;
    const cleanPath = '/' + category + '/' + id;
    if (uniqueUrls.has(cleanPath)) return;

    const titleEl = a.querySelector('.title, .post-title, strong, h3, .search-title, .subject');
    if (!titleEl && !a.classList.contains('card')) return;
    const titleText = (titleEl || a).textContent?.trim();
    if (!titleText) return;

    const imgNode =
      a.querySelector('img.search-thumb-img') || a.querySelector('img:not(.platform-icon)') || a.querySelector('img');
    const thumb = imgNode ? imgNode.getAttribute('src') || imgNode.getAttribute('data-src') || '' : '';

    const kindBadge = a.querySelector('.kind-badge');
    const kind = kindBadge ? kindBadge.textContent?.trim() || '' : '';

    const genreEl = a.querySelector('.genre');
    const genre = genreEl ? genreEl.textContent?.trim() || '' : '';

    const epEl = a.querySelector('.ep');
    const ep = epEl ? epEl.textContent?.trim() || '' : '';

    uniqueUrls.add(cleanPath);
    found.push({ url: cleanPath, title: titleText, thumb, kind, genre, ep });
  });

  return found;
}
