import type { Category } from '../config/constants';
import type { BookmarkCollection, RuntimeBookmark } from '../types/bookmark';
import { getNormalizedPath, getRelativeUrl } from './url-parser';
import { parseExactUpdatedAt, parseSiteDateToTimestamp } from './date-parser';
import {
  extractEpisodeDateText,
  extractEpisodeLabel,
  extractFirstEpLink,
  fetchAllEpisodeElementsAsync,
  findFallbackNextEp,
  hasFirstEpButton,
  isPaidEpisodeElement
} from './episode-parser';

const RESERVED_CATEGORY_SLUGS = new Set([
  'updates',
  'new',
  'ing',
  'completed',
  'adult',
  'bl',
  'rank',
  'list',
  'search',
  'genre'
]);

export function extractAuthor(htmlString?: string, docTitle?: string): string {
  let rawTitle = docTitle || '';
  if (htmlString) {
    const titleMatch = htmlString.match(/<title>([^<]+)<\/title>/i);
    if (titleMatch) rawTitle = titleMatch[1];
  }
  const match = rawTitle.match(/^(.*?)\s*-\s*([^|]+?)\s*\|\s*뉴토끼$/);
  if (match) {
    const candidate = match[2].trim();
    return /화$|프롤로그|완결|단편|예고편|^\d/.test(candidate) ? '' : candidate;
  }
  return '';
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

export function parseStatus(doc: Document): string {
  const statusEl = doc.querySelector('.hero-v2-badges .pill-status');
  if (statusEl) {
    return statusEl.classList.contains('completed') ? 'completed' : 'ongoing';
  }
  return 'ongoing';
}

export function ensureStructure(data: any): BookmarkCollection {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { manhwa: {}, webtoon: {}, novel: {} };
  }
  const cleanUrls = (obj: Record<string, any>) => {
    if (!obj) return;
    for (const k in obj) {
      const item = obj[k];
      if (item && typeof item === 'object') {
        ['url', 'firstEpLink', 'lastReadEpLink', 'nextEpLink', 'thumb'].forEach((prop) => {
          if (item[prop]) item[prop] = getRelativeUrl(item[prop]);
        });
      }
    }
  };
  const result: BookmarkCollection = {
    manhwa: data.manhwa || {},
    webtoon: data.webtoon || {},
    novel: data.novel || {}
  };
  cleanUrls(result.manhwa);
  cleanUrls(result.webtoon);
  cleanUrls(result.novel);
  return result;
}

export async function parseSeriesPage(
  doc: Document,
  text: string,
  category: Category,
  m: Partial<RuntimeBookmark>,
  scanType: string = 'force'
): Promise<boolean> {
  const findEpIndex = (list: Element[]): number => {
    let idx = -1;
    if (m.lastReadEpLink) {
      const targetPath = getNormalizedPath(m.lastReadEpLink);
      idx = list.findIndex((el) => {
        const href = el.getAttribute('href');
        return Boolean(href && getNormalizedPath(href) === targetPath);
      });
    }
    if (idx === -1 && m.lastReadEp) {
      idx = list.findIndex((el) => extractEpisodeLabel(el, category) === m.lastReadEp);
    }
    return idx;
  };

  const canStopWithoutLastEp = hasFirstEpButton(doc) || Boolean(m.firstEpLink);
  const allEps = await fetchAllEpisodeElementsAsync(doc, {
    shouldStopPaging: (elements) => {
      if (!canStopWithoutLastEp) return false;
      if (!m.lastReadEpLink && !m.lastReadEp) return true;
      return findEpIndex(elements) !== -1;
    }
  });

  const epList = allEps.filter((el) => !isPaidEpisodeElement(el));
  const paidEpsList = allEps.filter((el) => isPaidEpisodeElement(el));
  const genreEls = doc.querySelectorAll('.hero-v2-tags .hero-v2-tag, .nd-tags .nd-tag, .nd-genres .nd-genre');

  m.status = parseStatus(doc);
  m.lastScannedAt = Date.now();
  if (!m.genres && genreEls.length > 0) {
    m.genres = Array.from(genreEls)
      .map((el) => (el.textContent || '').trim().replace(/\s+/g, ''))
      .join(' ');
  } else if (!m.genres) {
    const legacyGenreRow = Array.from(doc.querySelectorAll('.theme-detail-info-row')).find((r) =>
      (r.textContent || '').includes('장르')
    );
    if (legacyGenreRow) {
      const val = legacyGenreRow.querySelector('.theme-detail-info-value');
      if (val) m.genres = (val.textContent || '').trim();
    }
  }

  if (!m.author) m.author = extractAuthor(text, doc.title);

  const fetchedPaidEps = paidEpsList.map((el) => extractEpisodeLabel(el, category));
  const extractedFirstLink = extractFirstEpLink(doc, allEps);
  if (extractedFirstLink) {
    m.firstEpLink = extractedFirstLink;
  }

  let hasNewEp = false;

  if (epList.length > 0) {
    const fetchedLatestEp = extractEpisodeLabel(epList[0], category);
    const fetchedDate = extractEpisodeDateText(epList[0]);

    const baseDateTs = parseSiteDateToTimestamp(fetchedDate);
    const exactTime = parseExactUpdatedAt(baseDateTs);

    const isNewEp = Boolean(fetchedLatestEp) && fetchedLatestEp !== m.latestEp;
    const isPaidToFree = isNewEp && Boolean(m.paidEps && m.paidEps.includes(fetchedLatestEp));

    if (isPaidToFree) m.paidToFreeTransitionAt = Date.now();
    m.paidEps = fetchedPaidEps;

    if (isNewEp) {
      const now = Date.now();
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
        const KST_OFFSET = 9 * 3600000;
        const DAY_MS = 86400000;
        const oldDay = Math.floor(((m.exactUpdatedAt || 0) + KST_OFFSET) / DAY_MS);
        const newDay = Math.floor((baseDateTs + KST_OFFSET) / DAY_MS);
        if (oldDay !== newDay) {
          m.exactUpdatedAt = exactTime !== null ? exactTime : baseDateTs;
          m.parsedUpdatedAt = exactTime || baseDateTs;
        }
      } else if (!m.parsedUpdatedAt && baseDateTs) {
        m.parsedUpdatedAt = baseDateTs;
      }
    }

    if (m.lastReadEpLink || m.lastReadEp) {
      const allEpsIdx = findEpIndex(allEps);
      if (allEpsIdx !== -1) {
        m.lastReadEp = extractEpisodeLabel(allEps[allEpsIdx], category);
        m.lastReadEpLink = allEps[allEpsIdx].getAttribute('href');
      }

      const freeLastIdx = findEpIndex(epList);

      if (freeLastIdx > 0) {
        const nextEl = epList[freeLastIdx - 1];
        m.nextEp = extractEpisodeLabel(nextEl, category);
        const href = nextEl.getAttribute('href');
        m.nextEpLink =
          nextEl.classList.contains('is-disabled') || nextEl.getAttribute('aria-disabled') === 'true'
            ? '#disabled'
            : href;
      } else if (freeLastIdx === 0) {
        m.nextEp = null;
        m.nextEpLink = null;
      } else if (freeLastIdx === -1 && m.lastReadEp) {
        const fallback = findFallbackNextEp(allEps, epList, m.lastReadEp, (el) =>
          extractEpisodeLabel(el, category)
        );
        m.nextEp = fallback.nextEp;
        m.nextEpLink = fallback.nextEpLink;
      }
    }
  } else {
    m.paidEps = fetchedPaidEps;
    if (m.lastReadEp && allEps.length === 0) {
      m.lastReadEpLink = null;
      m.nextEpLink = null;
    }
  }

  const thumbEl = doc.querySelector('.hero-v2-thumb img, .nd-thumb img');
  let newThumb = '';
  if (thumbEl) {
    newThumb = thumbEl.getAttribute('src') || thumbEl.getAttribute('data-src') || '';
  }
  if (!newThumb) {
    const metaOg = doc.querySelector('meta[property="og:image"]');
    if (metaOg) newThumb = metaOg.getAttribute('content') || '';
  }
  if (newThumb && !newThumb.startsWith('data:')) {
    if (newThumb.startsWith('//')) {
      newThumb = 'https:' + newThumb;
    } else if (newThumb.startsWith('/')) {
      newThumb = new URL(newThumb, location.origin).href;
    }
    if (m.thumb !== newThumb) m.thumb = newThumb;
  }

  return hasNewEp;
}

export async function searchSeries(
  query: string,
  category: Category,
  matchType: string = '',
  fetchDetails: boolean = true
): Promise<any[]> {
  const searchUrl = `/search?q=${encodeURIComponent(query)}&kind=${category}${matchType ? '&match=' + matchType : ''}`;
  const res = await fetch(searchUrl);
  const text = await res.text();
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const cards = doc.querySelectorAll(
    `.search-results-grid a[href*="/${category}/"], main a[href*="/${category}/"], .list-wrap a[href*="/${category}/"], .serial-list a[href*="/${category}/"]`
  );

  const found: any[] = [];
  const uniqueUrls = new Set<string>();
  cards.forEach((a) => {
    const url = a.getAttribute('href');
    if (!url || uniqueUrls.has(url)) return;
    const cleanPath = url.split('?')[0].split('#')[0];
    const segments = cleanPath.split('/').filter(Boolean);
    if (segments.length !== 2 || segments[0] !== category) return;
    if (RESERVED_CATEGORY_SLUGS.has(segments[1].toLowerCase())) return;

    const titleEl = a.querySelector('.title, .post-title, strong, h3, .search-title, .subject');
    if (!titleEl && !a.classList.contains('card')) return;
    const titleText = (titleEl || a).textContent?.trim();
    if (!titleText) return;

    const imgNode =
      a.querySelector('img.search-thumb-img') || a.querySelector('img:not(.platform-icon)') || a.querySelector('img');
    const thumb = imgNode ? imgNode.getAttribute('src') || imgNode.getAttribute('data-src') || '' : '';

    const kindBadge = a.querySelector('.kind-badge');
    const kind = kindBadge ? kindBadge.textContent?.trim() : '';

    const genreEl = a.querySelector('.genre');
    const genre = genreEl ? genreEl.textContent?.trim() : '';

    const epEl = a.querySelector('.ep');
    const ep = epEl ? epEl.textContent?.trim() : '';

    uniqueUrls.add(cleanPath);
    found.push({ url: cleanPath, title: titleText, thumb, kind, genre, ep });
  });

  if (fetchDetails) {
    const fetchPromises = found.slice(0, 5).map(async (r) => {
      try {
        const pageRes = await fetch(r.url);
        const pageText = await pageRes.text();
        const pageDoc = new DOMParser().parseFromString(pageText, 'text/html');

        const tempM: Partial<RuntimeBookmark> = {};
        await parseSeriesPage(pageDoc, pageText, category, tempM, 'force');

        r.ep = tempM.latestEp || '';
        r.paidEpsLength = tempM.paidEps?.length || 0;
        if (tempM.genres) r.genre = tempM.genres;
      } catch {}
    });
    await Promise.all(fetchPromises);
  }

  return found;
}
