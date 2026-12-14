import { active, isActive } from './active';
import { bannerSelector } from './comfort';
import { episodeLink, getNormalizedPath, type Episode } from './route';

export type Direction = '이전화' | '다음화';
export interface PageSource {
  key: string;
  node: HTMLElement;
  image: HTMLImageElement | null;
  url: string;
  width: number;
  height: number;
}

export interface Spread {
  group: number;
  groups: number;
  single: boolean;
  leadingBlank: boolean;
  rtl: boolean | null;
}

export interface Chapter {
  slots: PageSource[];
  range?: {
    first: number; last: number;
    head: HTMLElement | null; tail: HTMLElement | null;
    final: boolean;
    spread?: Spread | 'unknown';
  };
  root: HTMLElement;
  container: HTMLElement;
  urls: string[];
}

export function readerRoot(episode: Episode): HTMLElement | null {
  if (episode.category === 'novel') {
    const nav = active('.ne-nav');
    return active('.ne-h1')?.closest('main') ?? nav?.closest('main') ?? nav;
  }
  if (episode.category === 'anime') return null;
  const root = active('.vw-root');
  if (!root) return null;
  const back = root.querySelector('a.vw-back, a.vw-act[aria-label="목록"]');
  if (back && getNormalizedPath(back.getAttribute('href')) !== `/${episode.category}/${episode.workId}`) return null;
  // Soft navigation updates the URL before replacing the old controls.
  return (['다음화', '이전화'] as const).some(dir =>
    getNormalizedPath(navigationButton(root, dir)?.getAttribute('href')) === episode.pathname
  ) ? null : root;
}

export function navigationButton(root: ParentNode, direction: Direction): HTMLAnchorElement | HTMLButtonElement | null {
  const node = active<HTMLAnchorElement | HTMLButtonElement>(`a.vw-act[aria-label="${direction}"], button.vw-act[aria-label="${direction}"]`, root);
  if (!node || node.matches(':disabled, .vw-act--disabled, [aria-disabled="true"]')) return null;
  return node;
}

export function chapterButton(episode: Episode, direction: Direction) {
  const root = readerRoot(episode);
  if (!root) return null;
  const node = navigationButton(root, direction);
  if (node instanceof HTMLAnchorElement && !episodeLink(node.getAttribute('href'), episode)) return null;
  return node;
}

const excluded = bannerSelector + ',.vw-eplist,.cs-section,header,footer,[data-br],[data-bs],[data-bp]';
const identities = new WeakMap<HTMLElement, number>();
let nextIdentity = 0;

function source(img: HTMLImageElement | null): string {
  if (!img) return '';
  // A reused spread image can retain the old currentSrc until its new src has loaded.
  const responsive = img.hasAttribute('srcset') || img.closest('picture');
  const candidates = [img.dataset.src, responsive ? img.currentSrc : '', img.getAttribute('src'),
    img.getAttribute('srcset')?.trim().match(/^([^\s,]+)(?:\s|,|$)/)?.[1]];
  for (const value of candidates) {
    if (!value?.trim() || value.startsWith('#')) continue;
    const url = URL.parse(value, img.baseURI);
    if (url && (url.protocol === 'https:' || url.protocol === 'blob:') && !url.username && !url.password) return url.href;
  }
  return '';
}

function collectSlots(container: HTMLElement): PageSource[] {
  const slots: (PageSource & {order: number})[] = [];
  const numbered = new Set<number>();
  for (const node of container.querySelectorAll<HTMLElement>('img, [data-page]')) {
    if (node.closest(excluded) || !isActive(node)) continue;
    const image = node instanceof HTMLImageElement ? node : null;
    if (!image && (node.querySelector('img,[data-page]') || !/^\d+$/.test(node.dataset.page ?? ''))) continue;
    const wrapper = node.closest<HTMLElement>('[data-page]');
    const order = Number(image?.alt.match(/^page\s+(\d+)$/i)?.[1] ?? wrapper?.dataset.page);
    const url = source(image);
    // /board_uploads/ also serves actual manga. The placement and page metadata distinguish it.
    const path = url ? URL.parse(url)?.pathname ?? '' : '';
    if (/\/banners?\//i.test(path)) continue;
    if (/\/board_uploads\//i.test(path) && !Number.isSafeInteger(order) &&
        !image?.classList.contains('viewer-ratio-img')) continue;
    let key: string;
    if (Number.isSafeInteger(order) && order >= 0 && !numbered.has(order)) {
      key = 'p' + order;
      numbered.add(order);
    } else {
      if (!identities.has(node)) identities.set(node, ++nextIdentity);
      key = 'n' + identities.get(node);
    }
    const ratio = node.style.getPropertyValue('--viewer-img-ratio').match(/([\d.]+)\s*\/\s*([\d.]+)/);
    const width = image?.naturalWidth || Number(node.getAttribute('width')) || Number(ratio?.[1]) || 0;
    const height = image?.naturalHeight || Number(node.getAttribute('height')) || Number(ratio?.[2]) || 0;
    slots.push({ key, node, image, url, order, width, height });
  }
  if (numbered.size === slots.length) slots.sort((a, b) => a.order - b.order);
  return slots;
}

export function readChapter(root: HTMLElement): Chapter | null {
  if (active('.novel-loading, .viewer-loading, .vw-empty', root)) return null;
  const container = active('.vw-imgs, .vw-spread, .vw-spread--single, .vw-spread-pair', root);
  if (!container) return null;
  const slots = collectSlots(container);
  return slots.length ? { root, container, slots, urls: slots.map(slot => slot.url) } : null;
}

// During a soft navigation old and new sources can temporarily share one container.
export function excludeStale(chapter: Chapter, previous: Chapter): Chapter | null {
  if (chapter.container !== previous.container) return chapter;
  const before = new Map(previous.slots.map(s => [s.node, s.url]));
  const slots = chapter.slots.map(s => before.get(s.node) === s.url ? { ...s, url: '' } : s);
  return slots.some(s => s.url) ? { ...chapter, slots, urls: slots.map(s => s.url) } : null;
}
