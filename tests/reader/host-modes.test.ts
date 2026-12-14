import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectPages } from '@/pages';
import { SECURITY_MODE_KEY } from '@/library/domain/storage-keys';
import { Reader } from '@/reader/reader';
import { ChapterDownloader } from '@/reader/services/downloader';
import { computeViewerMiddleFromHostWindow } from '@/reader/services/scroll-geometry';
import { readChapter, type Chapter } from '@/site/chapter';
import { mergePageWindow } from '@/site/page-window';
import { turnSpread } from '@/site/spread';
import { parseRoute, type Episode } from '@/site/route';

const path = '/manhwa/34647/u-mxkvr3fd-5794';
const next = '/manhwa/34647/u-mxm24ed2-tbh3';
const ep = parseRoute(path) as Episode;
const url = (page: number) => 'https://cdn.test/board_uploads/chapter/art-' + page + '.webp?raw=1';
const img = (page: number) => `<img class="viewer-ratio-img" alt="page ${page}" src="${url(page)}">`;
const blank = '<div class="vw-spread-blank" aria-hidden="true"></div>';
const spacer = (height: number) => `<div aria-hidden="true" style="height:${height}px"></div>`;
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
const root = () => document.querySelector<HTMLElement>('.vw-root')!;
const main = () => document.querySelector('main')!;
const snapshot = (last: Chapter | null = null) => mergePageWindow(readChapter(root())!, last);
const ui = () => document.getElementById('toki-viewer-shadow-host')!.shadowRoot!;
const slider = () => ui().querySelector<HTMLInputElement>('[aria-label="페이지 이동"]')!;
const label = () => ui().querySelector('output')!.textContent;
let stop: (() => void) | undefined;

beforeEach(() => {
  history.replaceState(null, '', path);
  localStorage.clear();
  sessionStorage.clear();
  document.body.innerHTML = `<div class="vw-root">
    <a class="vw-back" href="/manhwa/34647"></a><div class="vw-top-actions"></div>
    <div class="vw-ep"><span class="vw-ep-progress">397/398</span><span>405</span></div>
    <main class="vw-main"></main><div class="vw-bot-layout"></div>
    <div class="vw-bot-actions"><a class="vw-act" aria-label="다음화" href="${next}">다음화</a></div>
  </div>`;
});
afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

// The horizontal reader exposes only the current group. Its counter counts
// groups, and an optional first blank shifts every pair by one page.
function mountSpread(mode: 'single' | 'rtl' | 'ltr', initial: number, count = 8, offset = 0) {
  const single = mode === 'single';
  const groups = single ? count : Math.ceil((count + offset) / 2);
  let current = initial;
  const seen: number[] = [];
  const spread = document.createElement('div');
  spread.className = 'vw-spread' + (single ? ' vw-spread--single' : '');
  spread.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 700);
  main().replaceChildren(spread);
  root().querySelector('.vw-bot-layout')!.innerHTML = single ?
    '<button class="vw-bot-shift" aria-label="가로 페이지 모드 전환" aria-pressed="true"></button>' :
    `<button class="vw-bot-shift" aria-label="페이지 방향 전환" aria-pressed="${mode === 'rtl'}"></button>`;
  const render = () => {
    const first = single ? current : current * 2 - 1 - offset;
    const pages = single ? [first] : [first, first + 1];
    if (mode === 'rtl') pages.reverse();
    spread.innerHTML = `<div class="vw-spread-pair${single ? ' vw-spread-pair--single' : ''}">${pages
      .map(page => page < 1 || page > count ? blank : img(page)).join('')}</div>
      <div class="vw-spread-pageno" aria-live="polite">${current} / ${groups}</div>`;
  };
  render();
  spread.addEventListener('click', event => {
    const forward = (event.clientX > 700) !== (mode === 'rtl');
    current += forward ? 1 : -1;
    seen.push(current);
    if (current >= 1 && current <= groups) render();
  });
  return { spread, seen };
}

function open() {
  stop = connectPages();
  root().querySelector<HTMLElement>('.ts-open')!.click();
}

function selectPage(page: number) {
  slider().focus();
  slider().value = String(page);
  slider().dispatchEvent(new Event('input', { bubbles: true }));
}

async function jump(page: number) {
  selectPage(page);
  for (let i = 0; i < 12; i++) await frame();
}

async function present(page: number) {
  const image = Array.from(ui().querySelectorAll('img')).find(el => el.src === url(page))!;
  expect(image).toBeDefined();
  Object.defineProperties(image,{naturalWidth:{value:850},naturalHeight:{value:1212}});
  image.decode = async () => {};
  image.getBoundingClientRect = () => new DOMRect(0,0,500,700);
  image.dispatchEvent(new Event('load'));
  await frame();
}

describe('host page windows', () => {
  it('keeps all eight numbered slots in vertical mode before and after reaching the end', () => {
    main().innerHTML = `<div class="vw-imgs vw-imgs--single">${[1,2,3,4,5].map(img).join('')}${spacer(3079.91)}</div>`;
    for (const el of main().querySelectorAll('img')) el.getBoundingClientRect = () => new DOMRect(0, 0, 720, 1027);
    const initial = snapshot();
    expect(initial.urls).toHaveLength(8);
    expect(initial.range?.final).toBe(false);
    main().firstElementChild!.innerHTML = spacer(5135) + [6,7,8].map(img).join('');
    const end = snapshot(initial);
    expect(end.urls).toEqual([1,2,3,4,5,6,7,8].map(url));
    expect(end.range?.final).toBe(true);
  });

  it('opens at the actual second page even at scrollY=0 and uses real host taps up to End', async () => {
    const { seen } = mountSpread('single', 2);
    const chapter = snapshot();
    expect(chapter.urls).toEqual(['',url(2),'','','','','','']);
    expect(computeViewerMiddleFromHostWindow(chapter)).toBe(1.5);
    open();
    await frame();
    expect(label()).toBe('2 / 8');
    expect(seen).toEqual([]);
    await jump(8);
    expect(seen).toEqual([3,4,5,6,7,8]);
    expect(label()).toBe('8 / 8');
    expect(ui().activeElement).toBe(slider());
    await jump(1);
    expect(seen.slice(6)).toEqual([7,6,5,4,3,2,1]);
    expect(ui().querySelectorAll('.is-pending')).toHaveLength(0);
    expect(location.pathname).toBe(path);
  });

  it.each(['rtl','ltr'] as const)('sorts %s pairs and verifies the actual final page before reporting a total', async mode => {
    const { seen } = mountSpread(mode, 1);
    const download = vi.spyOn(ChapterDownloader.prototype, 'downloadAndSave').mockResolvedValue(true);
    open();
    expect(label()).toBe('1 / 8 예상');
    expect(ui().querySelector<HTMLImageElement>('.vcv-page img')?.src).toBe(url(1));
    await present(1);
    const save = ui().querySelector<HTMLElement>('[aria-label="회차 저장"]')!;
    save.click();
    expect(download).not.toHaveBeenCalled();
    await jump(8);
    expect(seen).toEqual([2,3,4]);
    expect(label()).toBe('8 / 8');
    expect(ui().querySelectorAll('.is-pending')).toHaveLength(0);
    expect(root().querySelector('.vw-bot-shift')?.getAttribute('aria-pressed')).toBe(String(mode === 'rtl'));
    expect(location.pathname).toBe(path);
    save.click();
    expect(download).toHaveBeenCalledWith([1,2,3,4,5,6,7,8].map(url), expect.any(Function));
  });

  it.each([[7,0],[8,1]])('handles a blank final half-page (pages=%i, leading blank=%i)', async (count,offset) => {
    const { seen } = mountSpread('rtl', 1, count, offset);
    open();
    expect(label()).toBe(`1 / ${count + 1} 예상`);
    await jump(count + 1);
    expect(seen.at(-1)).toBe(Math.ceil((count + offset) / 2));
    expect(label()).toBe(`${count} / ${count}`);
    expect(ui().querySelectorAll('.is-pending')).toHaveLength(0);
  });

  it('keeps the current page readable without an authoritative counter and never downloads a fragment', async () => {
    const { seen, spread } = mountSpread('single', 2);
    spread.querySelector('.vw-spread-pageno')!.remove();
    const download = vi.spyOn(ChapterDownloader.prototype, 'downloadAndSave').mockResolvedValue(true);
    const reader = new Reader(ep, {presented:vi.fn(),saved:() => true,toggle:async () => null});
    stop = () => reader.dispose();
    reader.receive(snapshot());
    reader.openImmersive();
    await frame();
    await present(2);
    expect(reader.store.getStatus()).toBe('complete');
    ui().querySelector<HTMLElement>('[aria-label="회차 저장"]')!.click();
    expect(download).not.toHaveBeenCalled();
    expect(label()).toBe('2 / ?');
    expect(slider().getAttribute('aria-valuetext')).toBe('2 / ?');
    expect(seen).toEqual([]);
  });

  it('uses the displayed group when opening before the host finishes loading, and on reopening a cached page', async () => {
    main().innerHTML = '<div class="viewer-loading"></div>';
    open();
    const { seen } = mountSpread('single', 2);
    await frame();
    await frame();
    expect(label()).toBe('2 / 8');
    await jump(8);
    ui().querySelector<HTMLElement>('.vcv-strip [aria-label="리더 닫기"]')!.click();
    root().querySelector<HTMLElement>('.ts-open')!.click();
    expect(label()).toBe('8 / 8');
    expect(seen).toEqual([3,4,5,6,7,8]);
  });

  it('keeps a presented reader ready if a second open follows session restoration', async () => {
    sessionStorage.setItem('toki-shelf.immersive','1');
    main().innerHTML = '<div class="vw-imgs">' + img(1) + '</div>';
    stop = connectPages();
    await present(1);
    const strip = ui().querySelector('.vcv-strip')!;
    const first = ui().querySelector('img');
    expect(strip.classList.contains('waiting')).toBe(false);
    root().querySelector<HTMLElement>('.ts-open')!.click();
    await frame();
    expect(strip.classList.contains('waiting')).toBe(false);
    expect(ui().querySelector('img')).toBe(first);
  });

  it('reopens the same route across vertical, single, and paired layouts without carrying a false total', async () => {
    main().innerHTML = '<div class="vw-imgs">' + Array.from({length:8},(_,i)=>img(i+1)).join('') + '</div>';
    open();
    const close = () => ui().querySelector<HTMLElement>('.vcv-strip [aria-label="리더 닫기"]')!.click();
    const reopen = async () => {
      await frame();
      await frame();
      expect(root().querySelectorAll('.ts-open')).toHaveLength(1);
      root().querySelector<HTMLElement>('.ts-open')!.click();
      await frame();
    };
    expect(label()).toBe('1 / 8');
    close();
    mountSpread('single',2);
    await reopen();
    expect(label()).toBe('2 / 8');
    close();
    mountSpread('rtl',1);
    await reopen();
    expect(label()).toBe('1 / 8 예상');
    await jump(8);
    expect(label()).toBe('8 / 8');
    expect(location.pathname).toBe(path);
  });

  it('does not carry a reused image’s previous currentSrc into the new page number', () => {
    const { spread } = mountSpread('single', 1);
    const initial = snapshot();
    const image = spread.querySelector('img')!;
    Object.defineProperty(image, 'currentSrc', {value:url(1)});
    image.src = url(2);
    image.alt = 'page 2';
    spread.querySelector('.vw-spread-pageno')!.textContent = '2 / 8';
    expect(snapshot(initial).urls.slice(0,3)).toEqual([url(1),url(2),'']);
  });

  it('stops a pending jump when the original route changes, even with the same container', async () => {
    const { seen, spread } = mountSpread('single', 1);
    spread.addEventListener('click', () => {
      history.pushState(null, '', next);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, {once:true});
    open();
    await jump(8);
    expect(seen).toEqual([2]);
    expect(ui().querySelectorAll('.vcv-page')).toHaveLength(0);
    root().querySelector('.vw-act')!.removeAttribute('href');
    spread.querySelector('img')!.src = 'https://cdn.test/next/cover.webp';
    spread.querySelector('img')!.alt = 'page 1';
    spread.querySelector('.vw-spread-pageno')!.textContent = '1 / 4';
    await frame();
    await frame();
    expect(label()).toBe('1 / 4');
    expect(ui().querySelector<HTMLImageElement>('.vcv-page img')?.src).toBe('https://cdn.test/next/cover.webp');
    expect(ui().querySelectorAll('.is-pending')).toHaveLength(3);
    expect(seen).toEqual([2]);
  });

  it('stops at a stale or inconsistent counter instead of tapping a boundary', () => {
    const { seen, spread } = mountSpread('rtl', 1);
    const initial = snapshot();
    expect(turnSpread(initial, -1)).toBeUndefined();
    expect(turnSpread(initial, 8)).toBeUndefined();
    const counter = spread.querySelector('.vw-spread-pageno')!;
    for (const malformed of ['4 / 4', '1 / 0', '1 / 4097', '0 / 4', '1 / 4 화']) {
      counter.textContent = malformed;
      expect(turnSpread(initial, 7)).toBeUndefined();
      expect(snapshot().range?.final).toBe(false);
    }
    counter.textContent = '1 / 4';
    root().querySelector('.vw-bot-shift')!.setAttribute('aria-pressed','false');
    expect(turnSpread(initial, 7)).toBeUndefined();
    expect(seen).toEqual([]);
  });

  it('stops driving the host if security mode is enabled mid-jump', async () => {
    const { seen, spread } = mountSpread('single', 2);
    spread.addEventListener('click', () => localStorage.setItem(SECURITY_MODE_KEY, 'true'), {once:true});
    open();
    await jump(8);
    expect(seen).toEqual([3]);
    expect(ui().querySelectorAll('.vcv-page')).toHaveLength(0);
    expect(ui().textContent).toContain('보안 모드');
  });

  it('does not repeat ignored taps and releases the pending request for a later user action', () => {
    vi.useFakeTimers();
    const { seen, spread } = mountSpread('single', 1);
    const ignore = vi.fn((event: Event) => event.stopImmediatePropagation());
    spread.addEventListener('click', ignore, {capture:true, once:true});
    const reader = new Reader(ep, {presented:vi.fn(),saved:() => false,toggle:async () => null});
    stop = () => reader.dispose();
    reader.receive(snapshot());
    reader.openImmersive();
    selectPage(8);
    vi.advanceTimersByTime(2200);
    expect(ignore).toHaveBeenCalledOnce();
    expect(seen).toEqual([]);
    expect(ui().textContent).toContain('1장 세로 보기');
    expect(label()).toBe('1 / 8');
    selectPage(3);
    vi.advanceTimersByTime(50);
    expect(seen).toEqual([2]);
    reader.closeImmersive();
    reader.receive(snapshot());
    vi.advanceTimersByTime(2200);
    expect(seen).toEqual([2]);
  });
});
