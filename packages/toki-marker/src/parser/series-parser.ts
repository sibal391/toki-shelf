import type { Category } from '../config/constants';
import type { BookmarkCollection, RuntimeBookmark } from '../types/bookmark';
import { getNormalizedPath, getRelativeUrl } from './url-parser';
import { formatDateTime, parseExactUpdatedAt, parseSiteDateToTimestamp } from './date-parser';
import { extractShortEp, fetchAllEpisodeElementsAsync, findFallbackNextEp } from './episode-parser';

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
  const allEps = await fetchAllEpisodeElementsAsync(doc);
  const epList = allEps.filter((el) => !el.querySelector('.ep-price-badge, .ne-price-badge') && !el.textContent?.includes('🔒'));
  const paidEpsList = allEps.filter((el) => el.querySelector('.ep-price-badge, .ne-price-badge') || el.textContent?.includes('🔒'));
  const genreEls = doc.querySelectorAll('.hero-v2-tags .hero-v2-tag, .nd-tags .nd-tag, .nd-genres .nd-genre');

  m.status = parseStatus(doc);
  m.lastScannedAt = Date.now();
  if (!m.genres && genreEls.length > 0) {
    m.genres = Array.from(genreEls)
      .map((el) => (el as HTMLElement).innerText.trim().replace(/\s+/g, ''))
      .join(' ');
  } else if (!m.genres) {
    const legacyGenreRow = Array.from(doc.querySelectorAll('.theme-detail-info-row')).find((r) => (r as HTMLElement).innerText.includes('장르'));
    if (legacyGenreRow) {
      const val = legacyGenreRow.querySelector('.theme-detail-info-value');
      if (val) m.genres = (val as HTMLElement).innerText.trim();
    }
  }

  if (!m.author) m.author = extractAuthor(text, doc.title);

  const getEpNode = (el: Element): Element => {
    if (category === 'novel') return el.querySelector('.ne-title') || el.querySelector('.ne-num') || el;
    return el.querySelector('.ne-title, .ep-row-v2-title strong, .nd-ep-row strong, .ep-row-v2-link strong, .ne-num, .ep-row-v2-title, .item-subject') || el;
  };

  const fetchedPaidEps = paidEpsList.map((el) => extractShortEp(getEpNode(el).textContent));

  const firstEpBtn = doc.querySelector('.cta-ghost, .nd-first-ep, .nd-actions .btn--primary, .theme-detail-actions button[onclick*="location.href"]');
  if (firstEpBtn) {
    const onclickAttr = firstEpBtn.getAttribute('onclick');
    const onclickMatch = onclickAttr ? onclickAttr.match(/location\.href\s*=\s*['"]([^'"]+)['"]/) : null;
    m.firstEpLink = onclickMatch ? onclickMatch[1] : firstEpBtn.getAttribute('href');
  } else if (allEps.length > 0) {
    m.firstEpLink = allEps[allEps.length - 1].getAttribute('href');
  }

  let hasNewEp = false;

  if (epList.length > 0) {
    const epNode = getEpNode(epList[0]);
    const fetchedLatestEp = epNode ? extractShortEp(epNode.textContent) : '';
    const latestDateEl = epList[0].querySelector('.ep-row-v2-date, .nd-ep-row-date, .ne-date, .wr-date') || epList[0].closest('.list-item')?.querySelector('.wr-date');
    const fetchedDate = latestDateEl ? (latestDateEl as HTMLElement).innerText.trim() : '';

    let newParsedDate = parseSiteDateToTimestamp(fetchedDate);
    const exactTime = parseExactUpdatedAt(newParsedDate);
    if (exactTime) newParsedDate = exactTime;

    const isNewEp = fetchedLatestEp !== m.latestEp;
    const isPaidToFree = isNewEp && m.paidEps && m.paidEps.includes(fetchedLatestEp);

    if (isPaidToFree) m.paidToFreeTransitionAt = Date.now();
    m.paidEps = fetchedPaidEps;

    if (scanType === 'force' || isNewEp || !m.exactUpdatedAt) {
      m.latestEp = fetchedLatestEp;
      m.exactUpdatedAt = exactTime !== null ? exactTime : 0;
      m.parsedUpdatedAt = newParsedDate;

      if (isNewEp) hasNewEp = true;
    }

    if (m.lastReadEpLink || m.lastReadEp) {
      const findEpIndex = (list: Element[]): number => {
        let idx = -1;
        if (m.lastReadEpLink) {
          idx = list.findIndex((el) => {
            const href = el.getAttribute('href');
            return href && getNormalizedPath(href) === getNormalizedPath(m.lastReadEpLink);
          });
        }
        if (idx === -1 && m.lastReadEp) {
          idx = list.findIndex((el) => extractShortEp(getEpNode(el).textContent) === m.lastReadEp);
        }
        return idx;
      };

      const allEpsIdx = findEpIndex(allEps);
      if (allEpsIdx !== -1) {
        m.lastReadEp = extractShortEp(getEpNode(allEps[allEpsIdx]).textContent);
        m.lastReadEpLink = allEps[allEpsIdx].getAttribute('href');
      }

      const freeLastIdx = findEpIndex(epList);

      if (freeLastIdx > 0) {
        const nextEl = epList[freeLastIdx - 1];
        m.nextEp = extractShortEp(getEpNode(nextEl).textContent);
        const href = nextEl.getAttribute('href');
        m.nextEpLink = nextEl.classList.contains('is-disabled') || nextEl.getAttribute('aria-disabled') === 'true' ? '#disabled' : href;
      } else if (freeLastIdx === 0) {
        m.nextEp = null;
        m.nextEpLink = null;
      } else if (freeLastIdx === -1 && m.lastReadEp) {
        const fallback = findFallbackNextEp(allEps, epList, m.lastReadEp, (el) => extractShortEp(getEpNode(el).textContent));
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
  const cards = doc.querySelectorAll('a[href*="/' + category + '/"]');

  const found: any[] = [];
  const uniqueUrls = new Set<string>();
  cards.forEach((a) => {
    const url = a.getAttribute('href');
    if (!url || uniqueUrls.has(url)) return;
    const segments = url.split('/').filter(Boolean);
    if (segments.length > 2) return;
    const titleEl = a.querySelector('.title, .post-title, strong, h3, .search-title, .subject') || a;
    const titleText = titleEl.textContent?.trim();
    if (!titleText) return;

    const imgNode = a.querySelector('img.search-thumb-img') || a.querySelector('img:not(.platform-icon)') || a.querySelector('img');
    const thumb = imgNode ? imgNode.getAttribute('src') || imgNode.getAttribute('data-src') || '' : '';

    const kindBadge = a.querySelector('.kind-badge');
    const kind = kindBadge ? kindBadge.textContent?.trim() : '';

    const genreEl = a.querySelector('.genre');
    const genre = genreEl ? genreEl.textContent?.trim() : '';

    const epEl = a.querySelector('.ep');
    const ep = epEl ? epEl.textContent?.trim() : '';

    uniqueUrls.add(url);
    found.push({ url, title: titleText, thumb, kind, genre, ep });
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
