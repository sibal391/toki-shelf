import type { Chapter, PageSource } from './chapter';
import { readSpread, sameSpreadLayout } from './spread';

// The manga reader replaces offscreen ranges with empty, measured spacer elements.
// Retain addresses and dimensions for this visit only. Never synthesize an image URL.
function spacer(el: Element | null): HTMLElement | null {
  return el instanceof HTMLElement && el.matches('div[aria-hidden="true"]:empty') &&
    el.style.height.endsWith('px') && parseFloat(el.style.height) > 0 ? el : null;
}

function heightPerPage(slot: PageSource): number {
  const rect = slot.node.getBoundingClientRect();
  return rect.height || (slot.width > 0 && rect.width > 0 ? slot.height * rect.width / slot.width : 0);
}

export function mergePageWindow(chapter: Chapter, previous: Chapter | null): Chapter {
  const {container, slots} = chapter;
  if (!slots.length) return chapter;
  const spread = readSpread(chapter);
  const head = spread ? null : spacer(container.firstElementChild);
  const tail = spread ? null : spacer(container.lastElementChild);
  if (!spread && !head && !tail) return chapter;
  const first = Number(slots[0].key.slice(1)) - 1;
  const last = first + slots.length - 1;
  if (first < 0 || last > 4095 || (!spread && !head && first > 0) ||
      !slots.every((slot,i) => slot.key === 'p' + (first+i+1))) {
    if (!spread) return chapter;
    return {...chapter, range:{first:0,last:slots.length-1,head,tail,final:false,spread:'unknown'}};
  }
  let prior = previous?.root === chapter.root && previous.range ? previous : null;
  const old = prior?.range?.spread;
  let final: boolean;
  let count: number;
  if (spread) {
    if (!old || old === 'unknown' || spread === 'unknown' || !sameSpreadLayout(old, spread)) prior = null;
    if (spread === 'unknown') {
      final = false;
      count = last + 1;
    } else {
      const end = spread.group === spread.groups;
      final = spread.single || end || !!prior?.range?.final;
      count = spread.single ? spread.groups : end ? last+1 :
        prior?.range?.final ? prior.slots.length : spread.groups*2 - Number(spread.leadingBlank);
    }
  } else {
    if (old) prior = null;
    final = !tail || !!prior?.range?.final;
    const height = heightPerPage(slots[slots.length - 1]);
    const estimate = tail && height > 0 ? Math.round(parseFloat(tail.style.height) / height) : 0;
    // The last real page, once seen, takes precedence over the estimated remaining height.
    count = !tail ? last+1 : Math.max(last+2, prior?.slots.length ?? 0,
      final ? 0 : Math.min(4096,last+1+Math.max(1,estimate)));
  }
  const pages = Array.from({length:count}, (_,i): PageSource => {
    if (i >= first && i <= last) return slots[i-first];
    const key = 'p'+(i+1);
    const known = prior?.slots[i];
    const size = known ?? slots[0];
    return {key, node:(i < first ? head : tail) ?? container, image:null,
      width:size.width, height:size.height, url:known?.key === key ? known.url : ''};
  });
  return {...chapter, range:{first,last,head,tail,final,spread}, slots:pages, urls:pages.map(p=>p.url)};
}

// When the reader reaches the edge of a virtual window, let the host render the
// next range through its normal scroll path. This also maps a jump back to the original.
export function scrollOriginal(chapter: Chapter, middle: number): void {
  if (chapter.range?.spread) return;
  const index = Math.floor(middle);
  const slot = chapter.slots[index];
  if (!slot?.node.isConnected) return;
  const rect = slot.node.getBoundingClientRect();
  if (rect.height <= 0) return;
  const r = chapter.range;
  let fraction = middle-index;
  if (r && index < r.first) fraction = middle/r.first;
  if (r && index > r.last) fraction = (middle-r.last-1)/(chapter.slots.length-r.last-1);
  const top = window.scrollY + rect.top + rect.height * fraction - window.innerHeight/2;
  window.scrollTo({top:Math.max(0, top), behavior:'instant'});
}

export function pendingPageNear(chapter: Chapter, center: number, visible: number[] = []): number | undefined {
  const range = chapter.range;
  if (!range) return;
  const focus = Math.floor(center);
  const candidates = range.spread ? [focus, ...visible] : [focus, ...visible, focus+1, focus+2, focus-1];
  for (const i of candidates) {
    if (i >= 0 && i < chapter.slots.length && !chapter.slots[i].url && (i < range.first || i > range.last)) return i;
  }
  return undefined;
}
