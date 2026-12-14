import { activeIn, isActive } from '@/site/active';
import type { Category } from '../domain/constants';
import { episodeLink, getNormalizedPath } from '@/site/route';

export const EPISODE_ITEM_SELECTOR =
  '.ep-list-v2 .ep-row-v2-link, .nd-ep-list .nd-ep-row-link, .ep-row-v2-link, .novel-ep-row a.novel-ep-link, .novel-eps li a, .novel-eps li.novel-ep-row, .ani-ep-link';

export const PAGER_LINK_SELECTOR =
  '.pager-window--desktop a.pager-num, .episode-pager a.pager-num';

const EPISODE_DATE_SELECTOR = '.ep-row-v2-date, .nd-ep-row-date, .ne-date, .ani-ep-meta';

const FIRST_EP_BUTTON_SELECTOR =
  '.cta-ghost, .nd-first-ep, .nd-actions .btn--primary';

const MAINTENANCE_BADGE_SELECTOR = '.ep-badge-inprog, .ep-badge-failed, .ep-badge-pending';
const PAID_OR_SCHEDULED_BADGE_SELECTOR = '.ep-price-badge, .ne-price-badge, .ep-badge-scheduled';

export interface ParsedEpisode {
  key: string;
  label: string;
  href: string | null;
  sequence: number | null;
  dateText: string;
  publishedAt?: number;
  isPaid: boolean;
  isDisabled: boolean;
}

export const PREFIXED_EP_RE =
  /(외전|특별편|단편|번외편|번외|시즌\s*\d+)\s*(?:제\s*)?\d+(?:[.\-~]\d+)?\s*(?:화|권)/;

export function extractExplicitEp(text: string | null | undefined): string {
  if (!text) return '';

  const prefixMatch = text.match(/(외전|특별편|단편|번외편|번외|시즌\s*\d+)(?:\s*(?:제\s*)?(\d+(?:[.\-~]\d+)?)\s*(화|권)?)?/);
  const standardMatch = text.match(/(?:제\s*)?(\d+(?:[.\-~]\d+)?)\s*(화|권)/);
  const specialMatch = text.match(/(프롤로그|에필로그|후기|최종화|마지막화)/);

  if (prefixMatch && prefixMatch[2]) {
    const prefix = prefixMatch[1].replace(/\s+/g, '');
    const unit = prefixMatch[3] || '화';
    return `${prefix} ${prefixMatch[2]}${unit}`;
  }

  if (standardMatch) {
    return `${standardMatch[1]}${standardMatch[2]}`;
  }

  if (prefixMatch) {
    return prefixMatch[1].replace(/\s+/g, '');
  }

  if (specialMatch) {
    return specialMatch[1];
  }

  return '';
}

export function extractShortEp(text: string | null | undefined): string {
  if (!text) return '';
  const explicit = extractExplicitEp(text);
  if (explicit) return explicit;

  const lastWord = text.trim().split(/\s+/).pop();
  if (lastWord && /^\d+(?:[.\-~]\d+)?$/.test(lastWord)) return `${lastWord}화`;

  const fallbackText = text.split('-')[0].split('|')[0].trim();
  return fallbackText.length > 20 ? `${fallbackText.substring(0, 20)}...` : fallbackText;
}

export function getEpisodeSequenceNumber(el: Element): number | null {
  const row = el.closest('[data-episode-number], [data-ep]');
  if (row) {
    const rawSeq = row.getAttribute('data-episode-number') || row.getAttribute('data-ep');
    if (rawSeq) {
      const parsed = parseFloat(rawSeq);
      if (!Number.isNaN(parsed)) return parsed;
    }
  }

  const v2NoEl =
    el.querySelector('.ep-row-v2-no, .ne-num, .ani-ep-num') ||
    el.closest('li, .novel-ep-row')?.querySelector('.ep-row-v2-no, .ne-num, .ani-ep-num');
  if (v2NoEl) {
    const parsed = parseFloat(v2NoEl.textContent?.trim() || '');
    if (!Number.isNaN(parsed)) return parsed;
  }

  return null;
}

export function isMaintenanceEpisodeElement(el: Element): boolean {
  const row = el.closest('li, .novel-ep-row');
  return Boolean(el.querySelector(MAINTENANCE_BADGE_SELECTOR) || row?.querySelector(MAINTENANCE_BADGE_SELECTOR));
}

export function isPaidEpisodeElement(el: Element): boolean {
  const row = el.closest('li, .novel-ep-row');
  const hasPaidOrScheduledBadge = Boolean(
    el.querySelector(PAID_OR_SCHEDULED_BADGE_SELECTOR) ||
      row?.querySelector(PAID_OR_SCHEDULED_BADGE_SELECTOR)
  );
  if (hasPaidOrScheduledBadge) return true;

  // Distinguish genuine paid lock from v2 maintenance lock (which also renders a lock/cross in .ep-row-v2-lock)
  if (isMaintenanceEpisodeElement(el)) return false;

  const lockText = (el.querySelector('.ep-row-v2-lock')?.textContent || '').trim();
  if (lockText.includes('⏰')) return true;

  // On v2 rows, an unbadged .ep-row-v2-link.is-disabled without scheduled/price badge is a pending/broken image row
  if (el.classList.contains('ep-row-v2-link') && el.classList.contains('is-disabled')) {
    return false;
  }

  return Boolean(el.textContent?.includes('🔒'));
}

export function getEpisodeTitleElement(el: Element, category?: Category): Element {
  if (category === 'anime') return el.querySelector('.ani-ep-num, .ani-ep-title') ?? el;
  if (category === 'novel') {
    return el.querySelector('.ne-title') || el.querySelector('.ne-num') || el;
  }
  return (
    el.querySelector(
      '.ne-title, .ep-row-v2-title strong, .nd-ep-row strong, .ep-row-v2-link strong, .ne-num, .ep-row-v2-title'
    ) || el
  );
}

const EPISODE_TITLE_BADGE_SELECTOR = '.ep-badge-up,.ep-price-badge,.ep-badge-scheduled';

function cleanEpisodeNodeText(node: Element | null): string {
  if (!node) return '';
  if (!node.querySelector(EPISODE_TITLE_BADGE_SELECTOR)) return (node.textContent || '').trim();
  const clone = node.cloneNode(true) as Element;
  clone.querySelectorAll(EPISODE_TITLE_BADGE_SELECTOR).forEach(badge => badge.remove());
  return (clone.textContent || '').trim();
}

export function extractEpisodeLabel(el: Element, category?: Category): string {
  if (category !== 'anime') {
    const numEl = el.querySelector('.ne-num');
    const titleEl = el.querySelector('.ne-title');
    if (numEl || titleEl) {
      const numText = cleanEpisodeNodeText(numEl);
      const titleText = cleanEpisodeNodeText(titleEl);
      const numEp = extractExplicitEp(numText);
      const titleEp = extractExplicitEp(titleText);
      if (titleEp && (!numEp || (PREFIXED_EP_RE.test(titleText) && !PREFIXED_EP_RE.test(numText)))) {
        return titleEp;
      }
      if (numEp) return numEp;
      return extractShortEp(titleText || numText);
    }
  }
  const source = getEpisodeTitleElement(el, category);
  return extractShortEp(cleanEpisodeNodeText(source));
}

export function extractEpisodeDateText(el: Element): string {
  const dateEl =
    el.querySelector(EPISODE_DATE_SELECTOR) ||
    el.closest('li, .novel-ep-row')?.querySelector(EPISODE_DATE_SELECTOR);
  return dateEl ? (dateEl.textContent || '').trim() : '';
}

export function parseDocumentEpisodes(doc: Document, category?: Category, baseOrigin?: string, expectedWorkId?: string): ParsedEpisode[] {
  const origin = baseOrigin ?? doc.location?.origin ?? 'https://localhost';
  const rawNodes = Array.from(doc.querySelectorAll(EPISODE_ITEM_SELECTOR)).filter(isActive);
  const episodes: ParsedEpisode[] = [];

  for (const rawEl of rawNodes) {
    if (category && (category === 'anime') !== rawEl.matches('.ani-ep-link')) continue;
    // If novel-ep-row matched alongside a child <a>, prefer the inner <a> or skip duplicate container
    if (rawEl.matches('li.novel-ep-row') && rawEl.querySelector('a')) {
      continue;
    }

    const label = extractEpisodeLabel(rawEl, category);
    if (!label) continue;

    const rawHref = rawEl.getAttribute('href')?.trim() || null;
    const hasExplicitDisable =
      rawEl.classList.contains('is-disabled') ||
      rawEl.getAttribute('aria-disabled') === 'true' ||
      rawHref === '#disabled' ||
      rawHref === '#';

    const isPaid = isPaidEpisodeElement(rawEl);
    const isDisabled = !isPaid && (hasExplicitDisable || !rawHref || isMaintenanceEpisodeElement(rawEl));
    let cleanHref = !isDisabled && rawHref && rawHref !== '#' ? rawHref : null;
    if (category && expectedWorkId && cleanHref) {
      cleanHref = episodeLink(cleanHref, {category, workId:expectedWorkId}, origin);
      if (!cleanHref) continue;
    }
    const sequence = getEpisodeSequenceNumber(rawEl);
    const dateText = extractEpisodeDateText(rawEl);

    const normalizedHref = cleanHref ? (expectedWorkId && category ? cleanHref : getNormalizedPath(cleanHref, origin)) : '';
    const key = normalizedHref
      ? `href:${normalizedHref}`
      : sequence !== null
        ? `seq:${sequence}:${label}`
        : `label:${label}`;

    episodes.push({
      key,
      label,
      href: isDisabled ? '#disabled' : cleanHref,
      sequence,
      dateText,
      isPaid,
      isDisabled
    });
  }

  return deduplicateAndSortParsedEpisodes(episodes);
}

export function deduplicateAndSortParsedEpisodes(episodes: ParsedEpisode[]): ParsedEpisode[] {
  const seen = new Set<string>();
  const unique: ParsedEpisode[] = [];

  for (const ep of episodes) {
    if (seen.has(ep.key)) continue;
    seen.add(ep.key);
    unique.push(ep);
  }

  return unique.sort((a, b) => {
    if (a.sequence !== null && b.sequence !== null && a.sequence !== b.sequence) {
      return b.sequence - a.sequence;
    }
    return 0;
  });
}

export function hasFirstEpButton(doc: Document): boolean {
  return Boolean(activeIn(doc, FIRST_EP_BUTTON_SELECTOR));
}

export function hasMoreNovelRows(doc: Document): boolean {
  return Array.from(doc.querySelectorAll('button')).some(el =>
    isActive(el) && /^이전\s*회차\s*더\s*보기/.test(el.textContent?.trim() ?? ''));
}

export function firstEpisodeButtonLink(doc: Document): string | null {
  const href = activeIn(doc, FIRST_EP_BUTTON_SELECTOR)?.getAttribute('href');
  return href && href !== '#' && href !== '#disabled' ? href : null;
}

export function extractFirstEpLink(doc: Document, allEps: ParsedEpisode[]): string | null {
  const explicit = firstEpisodeButtonLink(doc);
  if (explicit) return explicit;
  if (hasMoreNovelRows(doc)) return null;
  for (let i = allEps.length - 1; i >= 0; i--) {
    const href = allEps[i].href;
    if (href && href !== '#disabled') return href;
  }
  return null;
}

export function findFallbackNextEp(
  allEps: ParsedEpisode[],
  freeEps: ParsedEpisode[],
  epIdx: number
): { nextEp: string | null; nextEpLink: string | null } {
  if (epIdx <= 0) {
    return { nextEp: null, nextEpLink: null };
  }

  const freeKeys = new Set(freeEps.map((ep) => ep.key));
  for (let i = epIdx - 1; i >= 0; i--) {
    const candidate = allEps[i];
    if (freeKeys.has(candidate.key)) {
      return {
        nextEp: candidate.label,
        nextEpLink: candidate.isDisabled ? '#disabled' : candidate.href
      };
    }
  }

  return { nextEp: null, nextEpLink: null };
}

export function extractPagerUrls(doc: Document, currentUrl?: string, baseOrigin?: string): string[] {
  const origin = baseOrigin ?? doc.location?.origin ?? 'https://localhost';
  const currentHref = currentUrl ?? doc.location?.href ?? origin;

  const rawLinks = Array.from(doc.querySelectorAll(PAGER_LINK_SELECTOR))
    .filter(isActive)
    .filter((a) => !a.classList.contains('is-active') && a.getAttribute('aria-current') !== 'page')
    .map((a) => a.getAttribute('href') || '')
    .filter(
      (href) =>
        Boolean(href) &&
        !href.endsWith('#disabled') &&
        !href.endsWith('#') &&
        !/[?&]epage=1(?:&|$)/.test(href)
    )
    .map((href) => {
      try {
        const page = new URL(currentHref, origin);
        const link = new URL(href, page);
        if (link.origin !== page.origin || link.pathname !== page.pathname || !/^\d+$/.test(link.searchParams.get('epage') ?? '')) return '';
        return link.href;
      } catch {
        return '';
      }
    })
    .filter((href) => Boolean(href) && href !== currentHref);

  return [...new Set(rawLinks)];
}
