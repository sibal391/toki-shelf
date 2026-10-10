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

export async function fetchAllEpisodeElementsAsync(doc: Document): Promise<Element[]> {
  const selector = '.ep-list-v2 .ep-row-v2-link, .nd-ep-list .nd-ep-row-link, .ep-row-v2-link, .novel-eps li a, .serial-list .list-item a.item-subject, .list-wrap .list-item a.item-subject';
  let allElements = Array.from(doc.querySelectorAll(selector));

  const pagerLinks = Array.from(doc.querySelectorAll('.pager-window--desktop a.pager-num, .serial-page a, .list-page a, ul.pagination a, .pagination a'))
    .map((a) => (a as HTMLAnchorElement).href)
    .filter((href) => href !== window.location.href && !href.endsWith('#disabled') && !href.endsWith('#'));

  const uniquePagerLinks = [...new Set(pagerLinks)];

  for (const url of uniquePagerLinks) {
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      const htmlText = await response.text();
      const pageDoc = new DOMParser().parseFromString(htmlText, 'text/html');
      const elements = Array.from(pageDoc.querySelectorAll(selector));
      allElements = allElements.concat(elements);
      await new Promise((resolve) => setTimeout(resolve, 300));
    } catch (e) {
      console.error('Failed to fetch pagination:', e);
    }
  }

  const seenHref = new Set<string>();
  const uniqueElements = allElements.filter((el) => {
    const href = el.getAttribute('href');
    if (!href || seenHref.has(href)) return false;
    seenHref.add(href);
    return true;
  });

  return uniqueElements.sort((a, b) => {
    const getNo = (el: Element): number => {
      const noEl = el.querySelector('.ep-row-v2-no, .ne-num, .nd-ep-num, .wr-num') || el.closest('.list-item')?.querySelector('.wr-num');
      if (noEl) return parseInt(noEl.textContent?.trim() || '0', 10) || 0;
      const text = el.querySelector('.ep-row-v2-title strong, .ne-title, .nd-ep-row strong, .item-subject')?.textContent || el.textContent || '';
      const match = text.match(/(\d+)/);
      return match ? parseInt(match[0], 10) : 0;
    };
    return getNo(b) - getNo(a);
  });
}
