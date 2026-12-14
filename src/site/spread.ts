import { active } from './active';
import { readChapter, type Chapter, type Spread } from './chapter';

export function sameSpreadLayout(a: Spread, b: Spread): boolean {
  return a.groups === b.groups && a.single === b.single && a.leadingBlank === b.leadingBlank;
}

// A horizontal counter measures groups. Its denominator alone cannot distinguish
// eight pages from seven pages and a blank. Page numbers are one-based.
export function readSpread({root, container, slots}: Chapter): Spread | 'unknown' | undefined {
  if (!container.matches('.vw-spread, .vw-spread--single, .vw-spread-pair')) return;
  const pair = container.matches('.vw-spread-pair') ? container : active('.vw-spread-pair', container);
  const single = container.matches('.vw-spread--single') || !!pair?.matches('.vw-spread-pair--single');
  const counter = active('.vw-spread-pageno', container);
  if (!pair && !single && !counter && slots.length > 2) return; // Legacy full list.
  const match = counter?.textContent?.match(/^\s*(\d{1,4})\s*\/\s*(\d{1,4})\s*$/);
  if (!match) return 'unknown';
  const group = Number(match[1]);
  const groups = Number(match[2]);
  if (!group || group > groups || groups > (single ? 4096 : 2048)) return 'unknown';
  if (single) {
    if (slots.length !== 1 || slots[0].key !== 'p' + group) return 'unknown';
    return {group, groups, single, leadingBlank:false, rtl:false};
  }

  const blank = pair && active('.vw-spread-blank', pair);
  if (!pair || slots.length + (blank ? 1 : 0) !== 2 || (blank && group !== 1 && group !== groups)) return 'unknown';
  const leadingBlank = (group === 1 && !!blank && groups > 1) || slots[0].key === 'p' + (2*group - 2);
  const first = Math.max(1, 2*group - 1 - Number(leadingBlank));
  if (!slots.every((slot,i) => slot.key === 'p' + (first+i) && pair.contains(slot.node))) return 'unknown';

  // The displayed page order confirms the direction unless one half is blank.
  const pressed = active('.vw-bot-shift[aria-label="페이지 방향 전환"]', root)?.getAttribute('aria-pressed');
  let rtl = pressed === 'true' ? true : pressed === 'false' ? false : null;
  if (!blank) {
    const reverse = !!(slots[0].node.compareDocumentPosition(slots[1].node) & Node.DOCUMENT_POSITION_PRECEDING);
    rtl = rtl === null || rtl === reverse ? reverse : null;
  }
  return {group, groups, single, leadingBlank, rtl};
}

// Tap exactly one side of the site's spread, never its episode navigation.
// The next step requires a new DOM snapshot acknowledging this change.
export function turnSpread(chapter: Chapter, index: number): number | undefined {
  const {container, range} = chapter;
  const spread = range?.spread;
  if (!spread || spread === 'unknown' || spread.rtl === null ||
      index < 0 || index >= chapter.slots.length || (index >= range.first && index <= range.last)) return;
  const forward = index > range.last;
  const next = spread.group + (forward ? 1 : -1);
  if (next < 1 || next > spread.groups) return;
  const fresh = readChapter(chapter.root);
  if (!fresh || fresh.container !== container || fresh.urls.some((url,i) => !url || url !== chapter.urls[range.first+i])) return;
  const live = readSpread(fresh);
  if (!live || live === 'unknown' || live.group !== spread.group || live.rtl !== spread.rtl ||
      !sameSpreadLayout(live, spread)) return;
  const rect = container.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  container.dispatchEvent(new MouseEvent('click', {
    bubbles: true, cancelable: true, view: window,
    clientX: rect.left + rect.width * (forward !== spread.rtl ? .85 : .15),
    clientY: rect.top + rect.height / 2
  }));
  return next;
}
