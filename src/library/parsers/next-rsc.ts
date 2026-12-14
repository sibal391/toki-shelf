import { canonicalWorkId, validEpisodeId } from '../domain/identity';
import type { Category } from '../domain/constants';
import { extractExplicitEp, extractShortEp, type ParsedEpisode } from './episode';

interface RscDetailEpisodeRaw {
  id?: string | number;
  sourceEpisodeId: string;
  number: number;
  epLabel?: string | null;
  title?: string | null;
  imagesStatus?: number;
  availableAt?: string | null;
  publishedAt?: string | null;
  createdAt?: string | null;
}

interface RscDetailNode {
  sourceWorkId: string;
  workTitle?: string;
  thumb?: string;
  episodes: RscDetailEpisodeRaw[];
}

interface RscViewerEpisodeRaw {
  sourceEpisodeId: string;
  title?: string;
  epNo: number;
  active?: boolean;
}

interface RscViewerNode {
  sourceWorkId: string;
  workTitle?: string;
  episodeId?: string;
  epLabel?: string;
  epTitle?: string;
  episodeNumber?: number;
  prevEpId?: string | null;
  nextEpId?: string | null;
  allEpisodes: RscViewerEpisodeRaw[];
}

export interface RscSeriesDetailResult {
  sourceWorkId: string;
  workTitle: string;
  thumb: string;
  episodes: ParsedEpisode[];
  firstEpLink: string | null;
}

export interface RscViewerContextResult {
  sourceWorkId: string;
  workTitle: string;
  currentEpLabel: string;
  currentEpLink: string;
  latestEpLabel: string;
  nextEpLabel: string | null;
  nextEpLink: string | null;
  firstEpLink: string | null;
}

const SPECIAL_EP_PREFIX_RE =
  /(외전|번외편|번외|특별편|특별\s*편|특별화|단편|프롤로그|에필로그)\s*(\d+(?:[.\-]\d+)?)?\s*(화)?/;

function formatRscEpisodeLabel(ep: RscDetailEpisodeRaw, workTitle?: string): string {
  let rawTitle = typeof ep.title === 'string' ? ep.title.trim() : '';
  if (workTitle && rawTitle.startsWith(workTitle)) {
    rawTitle = rawTitle.slice(workTitle.length).trim();
    if (rawTitle.startsWith('-')) rawTitle = rawTitle.slice(1).trim();
  }

  // The list ordinal and epLabel can be 295 while the title says 244화.
  if (/\d\s*화/.test(rawTitle)) return extractShortEp(rawTitle);

  const volMatch = rawTitle.match(/(\d+(?:[.\-]\d+)?)\s*권/);
  if (volMatch) return `${volMatch[1]}권`;

  if (typeof ep.epLabel === 'string' && /^[\d.\-]+$/.test(ep.epLabel.trim())) {
    return `${ep.epLabel.trim()}화`;
  }

  const specialMatch = rawTitle.match(SPECIAL_EP_PREFIX_RE);
  if (specialMatch) {
    const prefix = specialMatch[1].replace(/\s+/g, '');
    return specialMatch[2] ? `${prefix} ${specialMatch[2]}화` : prefix;
  }

  if (rawTitle) {
    const fallback = extractShortEp(rawTitle);
    if (fallback) return fallback;
  }

  return '';
}

function formatKstShortDate(ms: number): string {
  const kst = new Date(ms + 9 * 3_600_000);
  const yy = String(kst.getUTCFullYear()).slice(2);
  const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(kst.getUTCDate()).padStart(2, '0');
  return `${yy}.${mm}.${dd}`;
}

export function extractNextFlightPayloads(source: string | Document): unknown[] {
  let scriptConcat = '';
  if (typeof source === 'string') {
    scriptConcat = source;
  } else {
    const scripts = source.querySelectorAll('script');
    const parts: string[] = [];
    scripts.forEach((s) => {
      const txt = s.textContent || '';
      if (txt.includes('__next_f')) parts.push(txt);
    });
    scriptConcat = parts.join('\n');
  }

  if (!scriptConcat.includes('__next_f')) return [];

  // Reconstruct full Flight text stream from all self.__next_f.push([1, "..."]) chunks
  let flightStream = '';
  const pushRegex = /__next_f\.push\(\[\s*1\s*,\s*("(?:\\.|[^"\\])*")\s*\]\)/g;
  let match: RegExpExecArray | null;
  while ((match = pushRegex.exec(scriptConcat)) !== null) {
    try {
      const chunk = JSON.parse(match[1]) as unknown;
      if (typeof chunk === 'string') {
        flightStream += chunk;
      }
    } catch {
      // skip malformed string chunk
    }
  }

  if (!flightStream) return [];

  const payloads: unknown[] = [];
  const lines = flightStream.split('\n');
  for (const line of lines) {
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0 || colonIdx > 16) continue;
    const body = line.slice(colonIdx + 1).trim();
    if (!body.startsWith('[') && !body.startsWith('{')) continue;

    // Fast filter: only parse JSON lines containing episode/work keys
    if (
      !body.includes('"sourceWorkId"') &&
      !body.includes('"episodes"') &&
      !body.includes('"allEpisodes"')
    ) {
      continue;
    }

    try {
      payloads.push(JSON.parse(body));
    } catch {
      // ignore non-JSON or truncated Flight rows
    }
  }

  return payloads;
}

function walkJsonTree(root: unknown, visitor: (obj: Record<string, unknown>) => boolean, maxDepth = 40): void {
  const stack: Array<{ node: unknown; depth: number }> = [{ node: root, depth: 0 }];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const { node, depth } = current;
    if (!node || typeof node !== 'object' || depth > maxDepth) continue;

    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        stack.push({ node: node[i], depth: depth + 1 });
      }
      continue;
    }

    const record = node as Record<string, unknown>;
    if (visitor(record)) return;

    for (const val of Object.values(record)) {
      if (val && typeof val === 'object') {
        stack.push({ node: val, depth: depth + 1 });
      }
    }
  }
}

function isRscDetailNode(obj: Record<string, unknown>): obj is Record<string, unknown> & RscDetailNode {
  if (typeof obj.sourceWorkId !== 'string' || !Array.isArray(obj.episodes)) return false;
  if (obj.episodes.length === 0) return true;
  const sample = obj.episodes[0] as Record<string, unknown> | null;
  return Boolean(sample && typeof sample === 'object' && typeof sample.sourceEpisodeId === 'string');
}

function isRscViewerNode(obj: Record<string, unknown>): obj is Record<string, unknown> & RscViewerNode {
  if (typeof obj.sourceWorkId !== 'string' || !Array.isArray(obj.allEpisodes)) return false;
  if (obj.allEpisodes.length === 0) return false;
  const sample = obj.allEpisodes[0] as Record<string, unknown> | null;
  return Boolean(sample && typeof sample === 'object' && typeof sample.sourceEpisodeId === 'string');
}

export function extractRscSeriesDetail(
  source: string | Document,
  category: Category,
  expectedWorkId?: string,
  now: number = Date.now()
): RscSeriesDetailResult | null {
  const payloads = extractNextFlightPayloads(source);
  if (payloads.length === 0) return null;

  let matchedNode: RscDetailNode | null = null;
  for (const payload of payloads) {
    walkJsonTree(payload, (obj) => {
      if (isRscDetailNode(obj)) {
        if (!expectedWorkId || canonicalWorkId(obj.sourceWorkId) === canonicalWorkId(expectedWorkId)) {
          matchedNode = obj;
          return true;
        }
      }
      return false;
    });
    if (matchedNode) break;
  }

  if (!matchedNode) return null;
  const node: RscDetailNode = matchedNode;
  const workId = canonicalWorkId(node.sourceWorkId);
  if (!workId) return null;
  const workTitle = typeof node.workTitle === 'string' ? node.workTitle.trim() : '';
  const thumb = typeof node.thumb === 'string' ? node.thumb.trim() : '';

  const episodes: ParsedEpisode[] = [];
  const seenIds = new Set<string>();

  for (const ep of node.episodes) {
    if (!ep || !validEpisodeId(ep.sourceEpisodeId)) continue;
    if (seenIds.has(ep.sourceEpisodeId)) continue;
    seenIds.add(ep.sourceEpisodeId);

    const label = formatRscEpisodeLabel(ep, workTitle);
    // A list ordinal alone cannot be displayed as an episode number.
    if (!label) return null;
    const availTs = ep.availableAt ? Date.parse(ep.availableAt) : Number.NaN;
    const isScheduled = Number.isFinite(availTs) && availTs > now;
    const isReady = (ep.imagesStatus === undefined || ep.imagesStatus === 2) && !isScheduled;
    const isPaid = isScheduled;
    const isDisabled = !isPaid && !isReady;

    const rawDateStr = ep.availableAt ?? ep.publishedAt ?? ep.createdAt ?? '';
    const exactMs = rawDateStr ? Date.parse(rawDateStr) : Number.NaN;
    const hasExactMs = Number.isFinite(exactMs) && exactMs > 0;

    const epPath = `/${category}/${workId}/${ep.sourceEpisodeId}`;

    episodes.push({
      key: isDisabled ? `seq:${ep.number}:${ep.sourceEpisodeId}` : `href:${epPath}`,
      label,
      href: isDisabled ? '#disabled' : isPaid ? null : epPath,
      sequence: typeof ep.number === 'number' && Number.isFinite(ep.number) ? ep.number : null,
      dateText: hasExactMs ? formatKstShortDate(exactMs) : '',
      publishedAt: hasExactMs ? exactMs : undefined,
      isPaid,
      isDisabled
    });
  }

  episodes.sort((a, b) => {
    if (a.sequence !== null && b.sequence !== null && a.sequence !== b.sequence) {
      return b.sequence - a.sequence;
    }
    return 0;
  });

  let firstEpLink: string | null = null;
  for (let i = episodes.length - 1; i >= 0; i--) {
    const candidateHref = episodes[i].href;
    if (candidateHref && candidateHref !== '#disabled') {
      firstEpLink = candidateHref;
      break;
    }
  }

  return {
    sourceWorkId: workId,
    workTitle,
    thumb,
    episodes,
    firstEpLink
  };
}

function formatViewerDirectLabel(epTitle: unknown, epLabel: unknown, workTitle: string): string {
  let stripped = typeof epTitle === 'string' ? epTitle.trim() : '';
  if (stripped && workTitle && stripped.startsWith(workTitle)) {
    stripped = stripped.slice(workTitle.length).trim().replace(/^-\s*/, '');
  }
  if (stripped) {
    const explicitTitle = extractExplicitEp(stripped);
    if (explicitTitle) return explicitTitle;
  }
  if (typeof epLabel === 'string' && epLabel.trim()) {
    const trimmed = epLabel.trim();
    if (/^[\d.\-]+$/.test(trimmed)) return `${trimmed}화`;
    return extractExplicitEp(trimmed) || extractShortEp(trimmed);
  }
  if (stripped) return extractExplicitEp(stripped) || extractShortEp(stripped);
  return '';
}

export function extractRscViewerContext(
  source: string | Document,
  category: Category,
  expectedWorkId: string,
  currentEpisodeId: string
): RscViewerContextResult | null {
  const payloads = extractNextFlightPayloads(source);
  if (payloads.length === 0) return null;

  const workId = canonicalWorkId(expectedWorkId);
  if (!workId || !validEpisodeId(currentEpisodeId)) return null;
  let matchedNode: RscViewerNode | null = null;
  let currentOnly: RscViewerContextResult | null = null;
  for (const payload of payloads) {
    walkJsonTree(payload, (obj) => {
      if (canonicalWorkId(obj.sourceWorkId) !== workId) return false;
      if (obj.episodeId === currentEpisodeId && (typeof obj.epLabel === 'string' || typeof obj.epTitle === 'string')) {
        const wTitle = typeof obj.workTitle === 'string' ? obj.workTitle.trim() : '';
        const currentEpLabel = formatViewerDirectLabel(obj.epTitle, obj.epLabel, wTitle);
        if (currentEpLabel) {
          const next = obj.nextEpId;
          currentOnly = {
            sourceWorkId: workId, workTitle: wTitle,
            currentEpLabel, currentEpLink: `/${category}/${workId}/${currentEpisodeId}`,
            nextEpLink: validEpisodeId(next) && next !== currentEpisodeId ? `/${category}/${workId}/${next}` : null,
            nextEpLabel: null, firstEpLink: null, latestEpLabel: ''
          };
        }
      }
      if (isRscViewerNode(obj)) {
        matchedNode = obj;
        return true;
      }
      return false;
    });
    if (matchedNode) break;
  }

  if (!matchedNode) return currentOnly;
  const node: RscViewerNode = matchedNode;

  const sortedEps = node.allEpisodes.filter(ep => ep && validEpisodeId(ep.sourceEpisodeId) &&
    typeof ep.epNo === 'number').sort((a, b) => (b.epNo ?? 0) - (a.epNo ?? 0));
  if (sortedEps.length === 0) return currentOnly;

  const currentIdx = sortedEps.findIndex((ep) => ep.sourceEpisodeId === currentEpisodeId);
  if (currentIdx === -1) return currentOnly;

  const formatViewerEp = (ep: RscViewerEpisodeRaw): string => {
    if (typeof ep.title === 'string' && ep.title.trim()) {
      const title = node.workTitle && ep.title.startsWith(node.workTitle) ? ep.title.slice(node.workTitle.length) : ep.title;
      const parsed = extractShortEp(title.trim().replace(/^-\s*/, ''));
      if (parsed) return parsed;
    }
    return '';
  };

  const currentEntry = sortedEps[currentIdx];
  const currentEpLabel =
    node.episodeId === currentEpisodeId && typeof node.epLabel === 'string' &&
    !(typeof currentEntry.title === 'string' && currentEntry.title.includes('화'))
      ? extractShortEp(node.epLabel) || formatViewerEp(currentEntry)
      : formatViewerEp(currentEntry);

  const latestEpLabel = formatViewerEp(sortedEps[0]);
  const nextEntry = currentIdx > 0 ? sortedEps[currentIdx - 1] : null;
  const firstEntry = sortedEps[sortedEps.length - 1];

  return {
    sourceWorkId: workId,
    workTitle: typeof node.workTitle === 'string' ? node.workTitle.trim() : '',
    currentEpLabel,
    currentEpLink: `/${category}/${workId}/${currentEpisodeId}`,
    latestEpLabel,
    nextEpLabel: nextEntry ? formatViewerEp(nextEntry) || null : null,
    nextEpLink: nextEntry ? `/${category}/${workId}/${nextEntry.sourceEpisodeId}` : null,
    firstEpLink: firstEntry ? `/${category}/${workId}/${firstEntry.sourceEpisodeId}` : null
  };
}
