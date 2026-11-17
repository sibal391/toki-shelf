import type { Category } from '../domain/constants';
import type { SearchSeriesCandidate } from '../domain/bookmark';
import {
  deduplicateAndSortParsedEpisodes,
  extractPagerUrls,
  parseDocumentEpisodes,
  type ParsedEpisode
} from '../parsers/episode';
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

export async function crawlSeriesSnapshotFromDoc(
  doc: Document,
  htmlText: string,
  category: Category,
  options?: FetchEpisodesPagingOptions
): Promise<SeriesPageSnapshot> {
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

  const resolvedUrl = new URL(url, options?.baseOrigin ?? location.origin).href;
  const snapshot = await crawlSeriesSnapshotFromDoc(doc, htmlText, category, {
    ...options,
    currentUrl: resolvedUrl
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
