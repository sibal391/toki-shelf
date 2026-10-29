import type { Category } from '../config/constants';

const EPISODE_LINK_SELECTOR =
  '.ep-list-v2 .ep-row-v2-link, .nd-ep-list .nd-ep-row-link, .ep-row-v2-link, .novel-eps li a, .serial-list .list-item a.item-subject, .list-wrap .list-item a.item-subject';

const PAGER_LINK_SELECTOR =
  '.pager-window--desktop a.pager-num, .serial-page a, .list-page a, ul.pagination a, .pagination a';

const EPISODE_DATE_SELECTOR = '.ep-row-v2-date, .nd-ep-row-date, .ne-date, .wr-date';

const FIRST_EP_BUTTON_SELECTOR =
  '.cta-ghost, .nd-first-ep, .nd-actions .btn--primary, .theme-detail-actions button[onclick*="location.href"]';

export interface FetchEpisodesOptions {
  shouldStopPaging?: (elements: Element[]) => boolean;
}

export function extractShortEp(text: string | null | undefined): string {
  if (!text) return '';

  const prefixMatch = text.match(/(외전|특별편|단편|번외|시즌\s*\d+)(?:\s*(?:제\s*)?(\d+(?:[\.\-~]\d+)?)\s*(화|권)?)?/);
  const standardMatch = text.match(/(?:제\s*)?(\d+(?:[\.\-~]\d+)?)\s*(화|권)/);
  const specialMatch = text.match(/(프롤로그|에필로그|후기|최종화|마지막화)/);

  if (prefixMatch && prefixMatch[2]) {
    const prefix = prefixMatch[1].replace(/\s+/g, '');
    const unit = prefixMatch[3] || '화';
    return prefix + ' ' + prefixMatch[2] + unit;
  }

  if (standardMatch) {
    return standardMatch[1] + standardMatch[2];
  }

  if (prefixMatch) {
    return prefixMatch[1].replace(/\s+/g, '');
  }

  if (specialMatch) {
    return specialMatch[1];
  }

  const lastWord = text.trim().split(' ').pop();
  if (lastWord && /^\d+(?:[\.\-~]\d+)?$/.test(lastWord)) return lastWord + '화';

  const fallbackText = text.split('-')[0].split('|')[0].trim();
  return fallbackText.length > 20 ? fallbackText.substring(0, 20) + '...' : fallbackText;
}

export function isPaidEpisodeElement(el: Element): boolean {
  const row = el.closest('li, .novel-ep-row, .list-item');
  const hasPriceBadge = Boolean(
    el.querySelector('.ep-price-badge, .ne-price-badge') ||
      row?.querySelector('.ep-price-badge, .ne-price-badge')
  );
  return hasPriceBadge || Boolean(el.textContent?.includes('🔒'));
}

export function getEpisodeTitleElement(el: Element, category?: Category): Element {
  if (category === 'novel') {
    return el.querySelector('.ne-title') || el.querySelector('.ne-num') || el;
  }
  return (
    el.querySelector(
      '.ne-title, .ep-row-v2-title strong, .nd-ep-row strong, .ep-row-v2-link strong, .ne-num, .ep-row-v2-title, .item-subject'
    ) || el
  );
}

export function extractEpisodeLabel(el: Element, category?: Category): string {
  return extractShortEp(getEpisodeTitleElement(el, category).textContent);
}

export function extractEpisodeDateText(el: Element): string {
  const dateEl =
    el.querySelector(EPISODE_DATE_SELECTOR) ||
    el.closest('li, .novel-ep-row, .list-item')?.querySelector(EPISODE_DATE_SELECTOR);
  return dateEl ? (dateEl.textContent || '').trim() : '';
}

export function hasFirstEpButton(doc: Document): boolean {
  return Boolean(doc.querySelector(FIRST_EP_BUTTON_SELECTOR));
}

export function extractFirstEpLink(doc: Document, allEps: Element[]): string | null {
  const firstEpBtn = doc.querySelector(FIRST_EP_BUTTON_SELECTOR);
  if (firstEpBtn) {
    const onclickAttr = firstEpBtn.getAttribute('onclick');
    const onclickMatch = onclickAttr ? onclickAttr.match(/location\.href\s*=\s*['"]([^'"]+)['"]/) : null;
    const btnHref = onclickMatch ? onclickMatch[1] : firstEpBtn.getAttribute('href');
    if (btnHref) return btnHref;
  }
  if (allEps.length > 0) {
    return allEps[allEps.length - 1].getAttribute('href');
  }
  return null;
}

export function findFallbackNextEp(
  allEps: Element[],
  epList: Element[],
  targetEpText: string,
  getNodeText: (el: Element) => string
): { nextEp: string | null; nextEpLink: string | null } {
  const epIdx = allEps.findIndex((el) => getNodeText(el) === targetEpText);
  const epSet = new Set(epList);
  const fallbackEp = epIdx > 0 ? allEps.slice(0, epIdx).reverse().find((el) => epSet.has(el)) : null;

  let nextEpLink: string | null = null;
  if (fallbackEp) {
    if (fallbackEp.classList.contains('is-disabled') || fallbackEp.getAttribute('aria-disabled') === 'true') {
      nextEpLink = '#disabled';
    } else {
      nextEpLink = fallbackEp.getAttribute('href');
    }
  }

  return {
    nextEp: fallbackEp ? getNodeText(fallbackEp) : null,
    nextEpLink
  };
}

function getEpisodeSequenceNumber(el: Element): number | null {
  const row = el.closest('[data-episode-number], [data-ep]');
  if (row) {
    const rawSeq = row.getAttribute('data-episode-number') || row.getAttribute('data-ep');
    if (rawSeq) {
      const parsed = parseFloat(rawSeq);
      if (!Number.isNaN(parsed)) return parsed;
    }
  }

  const legacyNoEl = el.closest('.list-item')?.querySelector('.wr-num') || el.querySelector('.wr-num');
  if (legacyNoEl) {
    const parsed = parseInt(legacyNoEl.textContent?.trim() || '', 10);
    if (!Number.isNaN(parsed)) return parsed;
  }

  return null;
}

function deduplicateAndSortEpisodes(elements: Element[]): Element[] {
  const seenHref = new Set<string>();
  const uniqueElements = elements.filter((el) => {
    const href = el.getAttribute('href');
    if (!href || seenHref.has(href)) return false;
    seenHref.add(href);
    return true;
  });

  return uniqueElements.sort((a, b) => {
    const seqA = getEpisodeSequenceNumber(a);
    const seqB = getEpisodeSequenceNumber(b);
    if (seqA !== null && seqB !== null && seqA !== seqB) {
      return seqB - seqA;
    }
    return 0;
  });
}

function extractPagerUrls(doc: Document): string[] {
  const rawLinks = Array.from(doc.querySelectorAll(PAGER_LINK_SELECTOR))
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
        return new URL(href, location.origin).href;
      } catch {
        return '';
      }
    })
    .filter((href) => Boolean(href) && href !== window.location.href);

  return [...new Set(rawLinks)];
}

export async function fetchAllEpisodeElementsAsync(
  doc: Document,
  options?: FetchEpisodesOptions
): Promise<Element[]> {
  let accumulatedElements = deduplicateAndSortEpisodes(Array.from(doc.querySelectorAll(EPISODE_LINK_SELECTOR)));

  if (options?.shouldStopPaging?.(accumulatedElements)) {
    return accumulatedElements;
  }

  const pagerUrls = extractPagerUrls(doc);

  for (const url of pagerUrls) {
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      const htmlText = await response.text();
      const pageDoc = new DOMParser().parseFromString(htmlText, 'text/html');
      const pageElements = Array.from(pageDoc.querySelectorAll(EPISODE_LINK_SELECTOR));
      accumulatedElements = deduplicateAndSortEpisodes(accumulatedElements.concat(pageElements));

      if (options?.shouldStopPaging?.(accumulatedElements)) {
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, 300));
    } catch (e) {
      console.error('Failed to fetch pagination:', e);
    }
  }

  return accumulatedElements;
}
