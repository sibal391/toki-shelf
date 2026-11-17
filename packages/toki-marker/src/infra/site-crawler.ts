import type { Category } from '../domain/constants';
import type { SearchSeriesCandidate } from '../domain/bookmark';
import {
  deduplicateAndSortParsedEpisodes,
  extractPagerUrls,
  parseDocumentEpisodes,
  type ParsedEpisode
} from '../parsers/episode';
import { extractRscSeriesDetail } from '../parsers/next-rsc';
import {
  buildSeriesSnapshotFromDoc,
  detectSeriesPageAnomaly,
  parseSearchResultsFromDoc,
  type PageAnomalyStatus,
  type SeriesPageSnapshot
} from '../parsers/series';

export interface FetchEpisodesPagingOptions {
  currentUrl?: string;
  baseOrigin?: string;
  expectedWorkId?: string;
  pagingDelayMs?: number;
  shouldStopPaging?: (episodes: ParsedEpisode[]) => boolean;
}

export async function fetchAllParsedEpisodes(
  doc: Document,
  category: Category,
  options?: FetchEpisodesPagingOptions
): Promise<ParsedEpisode[]> {
  let accumulated = parseDocumentEpisodes(doc, category, options?.baseOrigin);

  if (options?.shouldStopPaging?.(accumulated)) {
    return accumulated;
  }

  const pagerUrls = extractPagerUrls(doc, options?.currentUrl, options?.baseOrigin);
  const delayMs = options?.pagingDelayMs ?? 300;

  for (const url of pagerUrls) {
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      const htmlText = await response.text();
      const pageDoc = new DOMParser().parseFromString(htmlText, 'text/html');
      const pageEpisodes = parseDocumentEpisodes(pageDoc, category, options?.baseOrigin);
      accumulated = deduplicateAndSortParsedEpisodes(accumulated.concat(pageEpisodes));

      if (options?.shouldStopPaging?.(accumulated)) {
        break;
      }

      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    } catch (e) {
      console.error('[SiteCrawler] Failed to fetch pagination:', e);
    }
  }

  return accumulated;
}

/**
 * Dual-Adapter extraction:
 * 1) Modern Next.js App Router (`NextRscAdapter`): extracts ALL infinite-scroll episodes,
 *    exact ISO timestamps, and scheduled/maintenance states from `__next_f` in 0 extra requests.
 * 2) Classic SSR / Gnuboard (`LegacyDomAdapter`): falls back to DOM scraping + pagination.
 */
export async function crawlSeriesSnapshotFromDoc(
  doc: Document,
  htmlText: string,
  category: Category,
  options?: FetchEpisodesPagingOptions
): Promise<SeriesPageSnapshot> {
  const rscDetail = extractRscSeriesDetail(htmlText || doc, category, options?.expectedWorkId);
  if (rscDetail && rscDetail.episodes.length > 0) {
    const domSnapshot = buildSeriesSnapshotFromDoc(doc, htmlText, rscDetail.episodes, options?.baseOrigin);
    return {
      ...domSnapshot,
      title: rscDetail.workTitle || domSnapshot.title,
      thumb: rscDetail.thumb || domSnapshot.thumb,
      firstEpLink: rscDetail.firstEpLink || domSnapshot.firstEpLink,
      episodes: rscDetail.episodes
    };
  }

  const episodes = await fetchAllParsedEpisodes(doc, category, options);
  return buildSeriesSnapshotFromDoc(doc, htmlText, episodes, options?.baseOrigin);
}

export interface FetchedSeriesPageResult {
  status: number;
  anomaly: PageAnomalyStatus;
  snapshot: SeriesPageSnapshot | null;
}

export async function fetchAndParseSeriesPage(
  url: string,
  category: Category,
  options?: FetchEpisodesPagingOptions & { cache?: RequestCache }
): Promise<FetchedSeriesPageResult> {
  const res = await fetch(url, { cache: options?.cache ?? 'no-store' });
  if (res.status >= 500) {
    throw new Error(`Server error: ${res.status}`);
  }
  const htmlText = await res.text();
  const doc = new DOMParser().parseFromString(htmlText, 'text/html');
  const anomaly = detectSeriesPageAnomaly(res.status, doc, htmlText);

  if (anomaly.isBlocked || anomaly.is404) {
    return { status: res.status, anomaly, snapshot: null };
  }

  const origin = options?.baseOrigin ?? (typeof location !== 'undefined' ? location.origin : 'https://localhost');
  const resolvedUrl = new URL(url, origin).href;
  const segments = new URL(resolvedUrl).pathname.split('/').filter(Boolean);
  const inferredWorkId = options?.expectedWorkId ?? (segments.length >= 2 ? segments[1] : undefined);

  const snapshot = await crawlSeriesSnapshotFromDoc(doc, htmlText, category, {
    ...options,
    currentUrl: resolvedUrl,
    expectedWorkId: inferredWorkId
  });

  return { status: res.status, anomaly, snapshot };
}

export async function searchSeriesOnSite(
  query: string,
  category: Category,
  options?: { matchType?: string; fetchDetails?: boolean }
): Promise<SearchSeriesCandidate[]> {
  const matchType = options?.matchType ?? '';
  const fetchDetails = options?.fetchDetails ?? true;
  const searchUrl = `/search?q=${encodeURIComponent(query)}&kind=${category}${matchType ? `&match=${matchType}` : ''}`;

  const res = await fetch(searchUrl);
  if (!res.ok) return [];
  const htmlText = await res.text();
  const doc = new DOMParser().parseFromString(htmlText, 'text/html');
  const found = parseSearchResultsFromDoc(doc, category);

  if (fetchDetails && found.length > 0) {
    const topSlice = found.slice(0, 5);
    await Promise.all(
      topSlice.map(async (candidate) => {
        try {
          const detailResult = await fetchAndParseSeriesPage(candidate.url, category, {
            shouldStopPaging: () => true
          });
          if (detailResult.snapshot) {
            const freeEps = detailResult.snapshot.episodes.filter((ep) => !ep.isPaid);
            const paidEps = detailResult.snapshot.episodes.filter((ep) => ep.isPaid);
            candidate.ep = freeEps[0]?.label || '';
            candidate.paidEpsLength = paidEps.length;
            if (detailResult.snapshot.genres) {
              candidate.genre = detailResult.snapshot.genres;
            }
          }
        } catch {
          // ignore per-candidate detail enrichment failures
        }
      })
    );
  }

  return found;
}
