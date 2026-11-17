import type { EffectiveUIMode, PageItemState, ViewerPreferences } from '@/domain/types';

export interface ComputedPageLayout {
  fullWidth: boolean;
  shouldBeOriginalSize: boolean;
  heightCss: string;
  minHeightCss: string;
  aspectRatioCss: string;
}

export function computePageLayout(params: {
  page: PageItemState;
  prefs: ViewerPreferences;
  forceSinglePage: boolean;
  viewportWidth: number;
  viewportHeight: number;
}): ComputedPageLayout {
  const { page, prefs, forceSinglePage, viewportWidth, viewportHeight } = params;
  const { webtoonMode, singlePageCount } = prefs;
  const maxZoomInExp = webtoonMode ? prefs.webtoonMaxZoomInExponent : prefs.maxZoomInExponent;
  const maxZoomOutExp = webtoonMode ? prefs.webtoonMaxZoomOutExponent : prefs.maxZoomOutExponent;

  const vWidth = viewportWidth > 0 ? viewportWidth : window.innerWidth || 1;
  const vHeight = viewportHeight > 0 ? viewportHeight : window.innerHeight || 1;

  const { naturalWidth: w, naturalHeight: h } = page;
  let ratio = 1;
  if (w > 0 || h > 0) {
    ratio = webtoonMode ? w / vWidth : Math.max(h / vHeight, w / vWidth);
  }

  const minZoomRatio = Math.sqrt(2) ** maxZoomOutExp;
  const maxZoomRatio = Math.sqrt(2) ** maxZoomInExp;
  const shouldBeOriginalSize = minZoomRatio < ratio || ratio < 1 / maxZoomRatio;

  const canMessUpRow = shouldBeOriginalSize && w > 0 && h > 0 && w > h;
  const fullWidth =
    !webtoonMode && (forceSinglePage || page.index < singlePageCount || canMessUpRow);

  const heightStr = viewportHeight > 0 ? `${viewportHeight}px` : '100vh';

  let heightCss = heightStr;
  let minHeightCss = '';
  if (webtoonMode) {
    heightCss = 'auto';
  } else if (shouldBeOriginalSize) {
    minHeightCss = heightStr;
    heightCss = 'auto';
  }

  const aspectRatioCss =
    page.status !== 'complete' ? (w > 0 && h > 0 ? `${w} / ${h}` : '3 / 4') : '';

  return {
    fullWidth,
    shouldBeOriginalSize,
    heightCss,
    minHeightCss,
    aspectRatioCss
  };
}

export function computeWebtoonContainerWidthCss(webtoonWidth: number, uiMode: EffectiveUIMode): string {
  if (uiMode === 'mobile') {
    return `${webtoonWidth}%`;
  }
  const px = webtoonWidth * 8;
  return webtoonWidth <= 100 ? `min(100%, ${px}px)` : `${px}px`;
}

function getPageElements(scroller: HTMLElement): HTMLElement[] {
  const pagesWrap = scroller.firstElementChild;
  if (!pagesWrap) return [];
  return Array.from(pagesWrap.children) as HTMLElement[];
}

/**
 * O(log N) binary-search row finder exploiting monotonic vertical flow of flex rows.
 * Reduces per-scroll-frame layout reads from N calls to ~log2(N) + 2 calls on long webtoons.
 */
export function findCenterCrossingRow(
  elements: HTMLElement[],
  viewportHeight: number
): Array<{ page: HTMLElement; rect: DOMRect }> {
  const n = elements.length;
  if (n === 0) return [];
  const center = viewportHeight / 2;

  let lo = 0;
  let hi = n - 1;
  let hitIdx = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const rect = elements[mid].getBoundingClientRect();
    if (rect.y <= center && rect.y + rect.height >= center) {
      hitIdx = mid;
      break;
    }
    if (rect.y > center) {
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  if (hitIdx === -1) return [];

  const hitItem = { page: elements[hitIdx], rect: elements[hitIdx].getBoundingClientRect() };
  const row: Array<{ page: HTMLElement; rect: DOMRect }> = [hitItem];

  // Expand to adjacent siblings sharing the same horizontal flex row (at most 1-2 items in 2P mode)
  for (let i = hitIdx - 1; i >= 0; i--) {
    const rect = elements[i].getBoundingClientRect();
    if (rect.y <= center && rect.y + rect.height >= center) {
      row.unshift({ page: elements[i], rect });
    } else if (rect.y + rect.height < center) {
      break;
    }
  }

  for (let i = hitIdx + 1; i < n; i++) {
    const rect = elements[i].getBoundingClientRect();
    if (rect.y <= center && rect.y + rect.height >= center) {
      row.push({ page: elements[i], rect });
    } else if (rect.y > center) {
      break;
    }
  }

  return row;
}

function selectColumnFromRow(
  row: Array<{ page: HTMLElement; rect: DOMRect }>,
  allElements: HTMLElement[],
  previousMiddle: number
): { page: HTMLElement; rect: DOMRect } | undefined {
  if (row.length === 0) return undefined;
  const first = row.find((r) => r.page === allElements[0]);
  if (first) return first;
  const last = row.find((r) => r.page === allElements[allElements.length - 1]);
  if (last) return last;

  const half = Math.floor(row.length / 2);
  if (row.length % 2 === 1) return row[half];
  const candidate = row[half]?.page;
  if (!candidate) return undefined;
  return previousMiddle < allElements.indexOf(candidate) ? row[half - 1] : row[half];
}

export function getCurrentMiddleFromScroller(scroller: HTMLElement, previousMiddle: number): number | null {
  const elements = getPageElements(scroller);
  if (elements.length === 0) return null;
  const viewportHeight = scroller.getBoundingClientRect().height;
  if (viewportHeight <= 0) return null;

  const row = findCenterCrossingRow(elements, viewportHeight);
  const selected = selectColumnFromRow(row, elements, previousMiddle);
  if (!selected) return null;

  const center = viewportHeight / 2;
  const ratio = selected.rect.height > 0 ? 1 - (selected.rect.y + selected.rect.height - center) / selected.rect.height : 0;
  return elements.indexOf(selected.page) + ratio;
}

export function getAbovePageIndex(scroller: HTMLElement): number | undefined {
  const elements = getPageElements(scroller);
  if (elements.length === 0) return undefined;
  const row = findCenterCrossingRow(elements, scroller.clientHeight);
  const firstInRow = row[0]?.page;
  return firstInRow ? elements.indexOf(firstInRow) : undefined;
}

export function restoreScrollerToMiddle(scroller: HTMLElement, middle: number): void {
  const elements = getPageElements(scroller);
  const target = elements[Math.floor(middle)];
  if (!target || scroller.clientHeight < 1) return;

  const scrollerHeight = scroller.getBoundingClientRect().height;
  const pageRect = target.getBoundingClientRect();
  const fraction = middle - Math.floor(middle);
  const deltaY = pageRect.y + pageRect.height * fraction - scrollerHeight / 2;
  if (Number.isFinite(deltaY) && Math.abs(deltaY) > 0.5) {
    scroller.scrollBy({ top: deltaY, behavior: 'instant' });
  }
}

export function goToNextArea(scroller: HTMLElement): void {
  const middle = getCurrentMiddleFromScroller(scroller, 0);
  if (middle === null) return;
  const elements = getPageElements(scroller);
  const currentPage = elements[Math.floor(middle)];
  if (!currentPage) return;

  const { height: viewerHeight, bottom: viewerBottom } = scroller.getBoundingClientRect();
  const ignorableHeight = viewerHeight * 0.05;
  const { bottom: pageBottom } = currentPage.getBoundingClientRect();
  const remainingHeight = pageBottom - viewerBottom;

  if (remainingHeight > ignorableHeight) {
    const divisor = Math.ceil(remainingHeight / viewerHeight);
    const yDiff = Math.ceil(remainingHeight / divisor);
    scroller.scrollBy({ top: yDiff, behavior: 'instant' });
  } else {
    goToNextRow(currentPage);
  }
}

export function goToPreviousArea(scroller: HTMLElement): void {
  const middle = getCurrentMiddleFromScroller(scroller, Infinity);
  if (middle === null) return;
  const elements = getPageElements(scroller);
  const currentPage = elements[Math.floor(middle)];
  if (!currentPage) return;

  const { height: viewerHeight, top: viewerTop } = scroller.getBoundingClientRect();
  const ignorableHeight = viewerHeight * 0.05;
  const { top: pageTop } = currentPage.getBoundingClientRect();
  const remainingHeight = viewerTop - pageTop;

  if (remainingHeight > ignorableHeight) {
    const divisor = Math.ceil(remainingHeight / viewerHeight);
    const yDiff = -Math.ceil(remainingHeight / divisor);
    scroller.scrollBy({ top: yDiff, behavior: 'instant' });
  } else {
    goToPreviousRow(currentPage);
  }
}

function goToNextRow(currentPage: HTMLElement): void {
  const currentBottom = currentPage.getBoundingClientRect().bottom - 0.01;
  let cursor: Element | null = currentPage;
  while (cursor.nextElementSibling) {
    cursor = cursor.nextElementSibling;
    if (currentBottom <= cursor.getBoundingClientRect().top) {
      cursor.scrollIntoView({ behavior: 'instant', block: 'start' });
      return;
    }
  }
  cursor.scrollIntoView({ behavior: 'instant', block: 'end' });
}

function goToPreviousRow(currentPage: HTMLElement): void {
  const currentTop = currentPage.getBoundingClientRect().top + 0.01;
  let cursor: Element | null = currentPage;
  while (cursor.previousElementSibling) {
    cursor = cursor.previousElementSibling;
    if (cursor.getBoundingClientRect().bottom <= currentTop) {
      cursor.scrollIntoView({ behavior: 'instant', block: 'end' });
      return;
    }
  }
  cursor.scrollIntoView({ behavior: 'instant', block: 'start' });
}

function getHostPageElements(): HTMLElement[] {
  const vwImgs = document.querySelector('.vw-imgs');
  if (vwImgs && vwImgs.children.length > 0) {
    return Array.from(vwImgs.children) as HTMLElement[];
  }
  const legacyImgs = document.querySelectorAll('.theme-viewer-images img, [data-theme-viewer-images] img');
  return Array.from(legacyImgs) as HTMLElement[];
}

export function computeViewerMiddleFromHostWindow(): number {
  const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
  if (scrollTop < 100) {
    return 0;
  }

  const hostElements = getHostPageElements();
  if (hostElements.length === 0) {
    return 0;
  }

  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  const row = findCenterCrossingRow(hostElements, viewportHeight);
  const hit = row[0];
  if (hit && hit.rect.height > 0) {
    const center = viewportHeight / 2;
    const idx = hostElements.indexOf(hit.page);
    const ratio = 1 - (hit.rect.y + hit.rect.height - center) / hit.rect.height;
    const snapped = Math.abs(ratio - 0.5) < 0.1 ? 0.5 : ratio;
    return Math.max(0, idx) + Math.max(0, Math.min(1, snapped));
  }

  return 0;
}

export function syncHostWindowToMiddle(middle: number, totalPages: number): void {
  if (totalPages <= 0) return;
  const pageIndex = Math.max(0, Math.min(totalPages - 1, Math.floor(middle)));
  const fraction = middle - Math.floor(middle);

  const hostElements = getHostPageElements();
  const target = hostElements[pageIndex];
  if (target) {
    const rect = target.getBoundingClientRect();
    if (rect.height > 0) {
      const targetTop = window.scrollY + rect.y + rect.height * fraction - window.innerHeight / 2;
      window.scrollTo({ top: Math.max(0, targetTop), behavior: 'instant' });
      return;
    }
  }

  // Fallback proportional estimation when lazy host placeholders have not expanded yet
  const estimatedRatio = middle / totalPages;
  const estimatedTop = estimatedRatio * document.documentElement.scrollHeight;
  window.scrollTo({ top: Math.max(0, estimatedTop), behavior: 'instant' });
}
