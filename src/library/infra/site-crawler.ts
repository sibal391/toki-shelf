import { episodeLink } from '@/site/route';
import { siteRequest } from '@/platform/network';
import type { Category } from '../domain/constants';
import type { SearchSeriesCandidate } from '../domain/bookmark';
import {
  deduplicateAndSortParsedEpisodes,
  extractPagerUrls,
  firstEpisodeButtonLink,
  hasMoreNovelRows,
  parseDocumentEpisodes,
  type ParsedEpisode
} from '../parsers/episode';
import { extractRscSeriesDetail } from '../parsers/next-rsc';
import {
  buildSeriesSnapshotFromDoc,
  detectSeriesPageAnomaly,
  hasUncollectedNotice,
  parseSearchResultsFromDoc,
  type PageAnomalyStatus,
  type SeriesPageSnapshot
} from '../parsers/series';

export class SitePausedError extends Error {}
type Page = { status: number; ok: boolean; html: string };
export type RequestPage = (url: string, init?: RequestInit) => Promise<Page>;

export async function readPage(response: Response): Promise<Page> {
  const {status, ok} = response;
  return {status, ok, html: ok || status === 404 ? await response.text() : ''};
}

const requestPage: RequestPage = async (url, init) => readPage(await siteRequest(url, init));

export interface FetchEpisodesPagingOptions {
  request?: RequestPage;
  currentUrl?: string;
  baseOrigin?: string;
  expectedWorkId?: string;
  pagingDelayMs?: number;
  knownFirstEpLink?: string | null;
  shouldStopPaging?: (episodes: ParsedEpisode[], firstEpLink: string | null) => boolean;
}

export async function fetchAllParsedEpisodes(
  doc: Document,
  category: Category,
  options?: FetchEpisodesPagingOptions
): Promise<{episodes:ParsedEpisode[]; firstEpLink:string | null}> {
  const parseRows = (page: Document) => parseDocumentEpisodes(page, category, options?.baseOrigin, options?.expectedWorkId);
  let accumulated = parseRows(doc);
  const pagerUrls = extractPagerUrls(doc, options?.currentUrl, options?.baseOrigin);
  const work = options?.expectedWorkId && {category,workId:options.expectedWorkId};
  // An incomplete page's oldest visible row is not necessarily the first episode.
  const explicit = work ? episodeLink(firstEpisodeButtonLink(doc), work, options?.baseOrigin) : null;
  const firstEpLink = explicit ?? (work && pagerUrls.length
    ? episodeLink(options?.knownFirstEpLink, work, options?.baseOrigin) : null);
  if (options?.shouldStopPaging?.(accumulated, firstEpLink)) {
    return {episodes:accumulated, firstEpLink};
  }
  const delayMs = options?.pagingDelayMs ?? 300;

  for (const url of pagerUrls) {
    try {
      const response = await (options?.request ?? requestPage)(url);
      if (response.status === 403 || response.status === 429) throw new SitePausedError();
      if (!response.ok) break;
      const htmlText = response.html;
      const pageDoc = new DOMParser().parseFromString(htmlText, 'text/html');
      if (detectSeriesPageAnomaly(response.status, pageDoc, htmlText).isBlocked) throw new SitePausedError();
      const pageEpisodes = parseRows(pageDoc);
      accumulated = deduplicateAndSortParsedEpisodes(accumulated.concat(pageEpisodes));

      if (options?.shouldStopPaging?.(accumulated, firstEpLink)) {
        break;
      }

      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    } catch (e) {
      if (options?.request || e instanceof SitePausedError) throw e;
      console.warn('[Toki Shelf] 회차 목록 갱신 중단', e);
      break;
    }
  }

  return {episodes:accumulated, firstEpLink};
}

export async function crawlSeriesSnapshotFromDoc(
  doc: Document,
  htmlText: string,
  category: Category,
  options?: FetchEpisodesPagingOptions
): Promise<SeriesPageSnapshot> {
  const rscDetail = category === 'anime' ? null : extractRscSeriesDetail(htmlText || doc, category, options?.expectedWorkId);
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

  const {episodes, firstEpLink} = await fetchAllParsedEpisodes(doc, category, options);
  const snapshot = buildSeriesSnapshotFromDoc(doc, htmlText, episodes, options?.baseOrigin);
  if (options?.expectedWorkId) {
    const work = {category, workId: options.expectedWorkId};
    snapshot.firstEpLink = firstEpLink ?? episodeLink(snapshot.firstEpLink, work, options.baseOrigin) ??
      (category === 'novel' && hasMoreNovelRows(doc) ? null :
        episodes.findLast(ep => ep.href && ep.href !== '#disabled')?.href ?? null);
  }
  return snapshot;
}

export interface FetchedSeriesPageResult {
  status: number;
  anomaly: PageAnomalyStatus;
  uncollected: boolean;
  snapshot: SeriesPageSnapshot | null;
}

export async function fetchAndParseSeriesPage(
  url: string,
  category: Category,
  options?: FetchEpisodesPagingOptions & { cache?: RequestCache }
): Promise<FetchedSeriesPageResult> {
  const res = await (options?.request ?? requestPage)(url, { cache: options?.cache ?? 'no-store' });
  if (res.status >= 500) {
    throw new Error(`Server error: ${res.status}`);
  }
  const htmlText = res.html;
  const doc = new DOMParser().parseFromString(htmlText, 'text/html');
  const anomaly = detectSeriesPageAnomaly(res.status, doc, htmlText);

  if (anomaly.isBlocked || anomaly.is404) {
    return { status: res.status, anomaly, uncollected: false, snapshot: null };
  }

  const origin = options?.baseOrigin ?? (typeof location !== 'undefined' ? location.origin : 'https://localhost');
  const resolvedUrl = new URL(url, origin).href;
  const segments = new URL(resolvedUrl).pathname.split('/').filter(Boolean);
  const inferredWorkId = options?.expectedWorkId ?? (segments.length >= 2 ? segments[1] : undefined);

  const snapshot = await crawlSeriesSnapshotFromDoc(doc, htmlText, category, {
    ...options,
    baseOrigin: origin,
    currentUrl: resolvedUrl,
    expectedWorkId: inferredWorkId
  });

  const uncollected = res.status === 200 && snapshot.episodes.length === 0 && !!inferredWorkId &&
    hasUncollectedNotice(doc, `/${category}/${inferredWorkId}`);
  return { status: res.status, anomaly, uncollected, snapshot };
}

export async function searchSeriesOnSite(
  query: string,
  category: Category,
  options?: { matchType?: string; fetchDetails?: boolean; request?: RequestPage }
): Promise<SearchSeriesCandidate[]> {
  const matchType = options?.matchType ?? '';
  const fetchDetails = options?.fetchDetails ?? true;
  const searchUrl = `/search?q=${encodeURIComponent(query)}&kind=${category}${matchType ? `&match=${matchType}` : ''}`;

  const res = await (options?.request ?? requestPage)(searchUrl);
  if (res.status === 403 || res.status === 429) throw new SitePausedError();
  if (!res.ok) return [];
  const htmlText = res.html;
  const doc = new DOMParser().parseFromString(htmlText, 'text/html');
  if (detectSeriesPageAnomaly(res.status, doc, htmlText).isBlocked) throw new SitePausedError();
  const found = parseSearchResultsFromDoc(doc, category);

  if (fetchDetails && found.length > 0) {
    const topSlice = found.slice(0, 5);
    await Promise.all(
      topSlice.map(async (candidate) => {
        try {
          const detailResult = await fetchAndParseSeriesPage(candidate.url, category, {
            request: options?.request, shouldStopPaging: () => true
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
