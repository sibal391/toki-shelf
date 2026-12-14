import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { RuntimeBookmark } from '@/library/domain/bookmark';
import { seed } from '@/library/services/reading';
import { TokiStore } from '@/library/services/store';
import { connectPages } from '@/pages';
import { readerDiagnostics } from '@/reader/diagnostics';

const comic = '/webtoon/w/current';
const next = '/webtoon/w/next';
const novel = '/novel/w/108';
const frame = () => new Promise<void>(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
let stop: (() => void) | undefined;

function start(path: string, html: string, prior: Partial<RuntimeBookmark> = {}) {
  const category = path === novel ? 'novel' : 'webtoon';
  const items = TokiStore.getBookmarks();
  items[category].w = { ...seed({ category, workId: 'w' }, '정원', 500), ...prior };
  TokiStore.saveBookmarks(items);
  history.replaceState(null, '', path);
  document.body.innerHTML = html;
  const saves = vi.spyOn(TokiStore, 'saveBookmarks');
  stop = connectPages();
  return { saves, current: () => TokiStore.getWork(category, 'w')! };
}

function viewer(label = '', actions = '') {
  return `<div class="vw-root">
    <div class="vw-top-actions"></div>
    <div class="vw-imgs"><img src="https://cdn.test/w/1.webp" alt="page 1"></div>
    <div class="vw-bot-meta"><span>${label}</span></div>
    <div class="vw-bot-actions">${actions}</div>
    <div class="vw-eplist-wrap"></div>
  </div>`;
}

async function showOriginal() {
  const image = document.querySelector('.vw-imgs img')!;
  Object.defineProperties(image, { complete: { value: true }, naturalWidth: { value: 850 } });
  image.dispatchEvent(new Event('load'));
  await frame();
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  TokiStore.invalidateCache();
});

afterEach(() => {
  stop?.();
  stop = undefined;
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it('ignores a previous novel heading until the same node updates after the URL', async () => {
  const { saves, current } = start(novel, '<main><h1 class="ne-h1">정원 108화</h1><nav class="ne-nav"></nav></main>');
  expect(current().lastReadEp).toBe('108화');
  history.pushState(null, '', '/novel/w/109');
  window.dispatchEvent(new PopStateEvent('popstate'));
  await frame();
  expect(current().lastReadEpLink).toBe(novel);
  document.querySelector('.ne-h1')!.firstChild!.nodeValue = '정원 109화';
  await frame();
  expect(current()).toMatchObject({ lastReadEpLink: '/novel/w/109', lastReadEp: '109화' });
  expect(saves).toHaveBeenCalledTimes(2);
});

it('does not attach the next novel page to the previous route when the DOM changes first', async () => {
  const { saves, current } = start(novel, `<main>
    <h1 class="ne-h1">정원 108화</h1><nav class="ne-nav"><a rel="next" href="/novel/w/109">다음화</a></nav>
  </main>`);
  document.querySelector('.ne-h1')!.textContent = '정원 109화';
  document.querySelector('.ne-nav a')!.setAttribute('href', '/novel/w/110');
  await frame();
  expect(current()).toMatchObject({ lastReadEpLink: novel, nextEpLink: '/novel/w/109' });
  history.pushState(null, '', '/novel/w/109');
  window.dispatchEvent(new PopStateEvent('popstate'));
  await frame();
  expect(current()).toMatchObject({ lastReadEp: '109화', lastReadEpLink: '/novel/w/109', nextEpLink: '/novel/w/110' });
  expect(saves).toHaveBeenCalledTimes(2);
});

it('uses the active novel next control only for a matching destination and caption', async () => {
  const { current } = start(novel, `<main>
    <h1 class="ne-h1">정원 시즌5 446화</h1>
    <nav class="ne-nav">
      <a data-ntk-next-link href="/novel/w/other">이전화</a>
      <a data-ntk-next-link href="/novel/other/109">다음화 ›</a>
      <a data-ntk-next-link href="/novel/w/108">다음화 ›</a>
      <a data-ntk-next-link hidden href="/novel/w/hidden">다음화 ›</a>
    </nav>
    <nav class="ne-nav"><a data-ntk-next-link="" href="/novel/w/109">다음화 ›</a></nav>
  </main>`);
  expect(current()).toMatchObject({
    lastReadEp: '시즌5 446화', nextEpLink: '/novel/w/109', nextEp: '다음화', latestEp: ''
  });
});

it('records a novel before the nav mounts and fills in the link without moving the progress clock', async () => {
  const { saves, current } = start(novel, '<main><h1 class="ne-h1">정원 108화</h1></main>');
  const { lastReadAt, progAt } = current();
  expect(lastReadAt).toBeTruthy();
  expect(current().latestEp).toBe('');
  document.querySelector('main')!.insertAdjacentHTML('beforeend',
    '<nav class="ne-nav"><a data-ntk-next-link href="#">다음화 ›</a></nav>');
  await frame();
  expect(saves).toHaveBeenCalledOnce();
  document.querySelector('.ne-nav a')!.setAttribute('href', '/novel/w/109');
  await frame();
  expect(current()).toMatchObject({ nextEpLink: '/novel/w/109', lastReadAt, progAt });
  expect(saves).toHaveBeenCalledTimes(2);
});

it('keeps a known next episode on revisit through absent controls until an explicit end', async () => {
  const { saves, current } = start(comic, viewer('정원 405화'), {
    lastReadEpLink: comic, lastReadEp: '405화', lastReadAt: 1000,
    nextEpLink: next, nextEp: '외전 1화', latestEp: '410화'
  });
  await showOriginal();
  expect(current()).toMatchObject({ nextEpLink: next, nextEp: '외전 1화', latestEp: '410화' });
  const { lastReadAt, progAt } = current();
  document.querySelector('.vw-bot-actions')!.insertAdjacentHTML('beforeend',
    '<button disabled class="vw-act" aria-label="다음화 없음"></button>');
  await frame();
  expect(current()).toMatchObject({ nextEpLink: null, nextEp: null, latestEp: '405화', lastReadAt, progAt });
  expect(saves).toHaveBeenCalledTimes(2);
});

it('completes the destination and its actual title in separate frames without a second visit', async () => {
  const { saves, current } = start(comic, viewer('정원 405화'), {
    lastReadEpLink: '/webtoon/w/previous', lastReadEp: '404화', nextEpLink: comic, nextEp: '405화'
  });
  await showOriginal();
  const { lastReadAt, progAt } = current();
  expect(current()).toMatchObject({ lastReadEp: '405화', nextEpLink: null, latestEp: '' });
  document.querySelector('.vw-bot-actions')!.insertAdjacentHTML('beforeend',
    `<a class="vw-act" aria-label="다음화" href="${next}">다음화</a>`);
  await frame();
  expect(current()).toMatchObject({ nextEpLink: next, nextEp: '다음화', lastReadAt, progAt });
  document.querySelector('.vw-eplist-wrap')!.innerHTML = `
    <a href="/webtoon/other/next"><span class="ep-tt">가짜 90화</span></a>
    <a href="${next}"><span class="ep-no">398화</span><span class="ep-tt">정원 406화</span></a>`;
  await frame();
  document.querySelector('.vw-top-actions')!.replaceChildren();
  await frame();
  expect(current()).toMatchObject({ nextEpLink: next, nextEp: '406화', lastReadAt, progAt });
  expect(saves).toHaveBeenCalledTimes(3);
});

it('retains evidence of immersive presentation when the heading arrives after decode', async () => {
  const { saves, current } = start(comic, viewer(), { lastReadEp: '404화', lastReadEpLink: '/webtoon/w/prev' });
  document.querySelector<HTMLButtonElement>('.ts-open')!.click();
  const ui = document.querySelector('#toki-viewer-shadow-host')!.shadowRoot!;
  const image = ui.querySelector<HTMLImageElement>('.vcv-page img')!;
  Object.defineProperties(image, { naturalWidth: { value: 850 }, naturalHeight: { value: 1212 } });
  image.getBoundingClientRect = () => new DOMRect(0, 0, 500, 700);
  image.decode = async () => {};
  image.dispatchEvent(new Event('load'));
  await frame();
  expect(readerDiagnostics.summary()).toContain('visible × 1');
  expect(current().lastReadEp).toBe('404화');
  document.querySelector('.vw-bot-meta span')!.textContent = '정원 405화';
  await frame();
  expect(current()).toMatchObject({ lastReadEp: '405화', lastReadEpLink: comic });
  expect(saves).toHaveBeenCalledOnce();
});

it('corrects a cached current label from the exact menu entry without advancing the progress clock', async () => {
  const { saves, current } = start(comic, viewer(), {
    lastReadEpLink: '/webtoon/w/previous', lastReadEp: '404화', nextEpLink: comic, nextEp: '405화'
  });
  await showOriginal();
  const { lastReadAt, progAt } = current();
  expect(current().lastReadEp).toBe('405화');
  document.querySelector('.vw-eplist-wrap')!.innerHTML = `
    <a href="/webtoon/other/current"><span class="ep-tt">다른 작품 1화</span></a>
    <a href="${comic}"><span class="ep-no">397화</span><span class="ep-tt">정원 시즌2 405화</span></a>`;
  await frame();
  expect(current()).toMatchObject({ lastReadEp: '시즌2 405화', lastReadAt, progAt });
  expect(saves).toHaveBeenCalledTimes(2);
});

it('replaces a stale cached ordinal with the exact next title when the menu opens', async () => {
  const { saves, current } = start(comic, viewer('정원 405화'), {
    lastReadEpLink: comic, lastReadEp: '405화', nextEpLink: next, nextEp: '398화'
  });
  await showOriginal();
  const { lastReadAt, progAt } = current();
  document.querySelector('.vw-eplist-wrap')!.innerHTML = `
    <a href="${next}"><span class="ep-no">398화</span><span class="ep-tt">정원 406화</span></a>`;
  await frame();
  expect(current()).toMatchObject({ nextEpLink: next, nextEp: '406화', lastReadAt, progAt });
  expect(saves).toHaveBeenCalledTimes(2);
});

it('uses catalog improvements made during the wait instead of restoring the original generic label', async () => {
  const { current } = start(comic, viewer(), {
    lastReadEpLink: comic, lastReadEp: '405화', nextEpLink: next, nextEp: '다음화'
  });
  await showOriginal();
  const items = TokiStore.getBookmarks();
  items.webtoon.w.nextEp = '외전 1화';
  TokiStore.saveBookmarks(items, { source: 'scanner' });
  document.querySelector('.vw-bot-meta span')!.textContent = '405화';
  await frame();
  expect(current()).toMatchObject({ lastReadEpLink: comic, nextEpLink: next, nextEp: '외전 1화' });
});

it('leaves newer progress from another tab intact while waiting for the title', async () => {
  const { saves, current } = start(comic, viewer());
  await showOriginal();
  expect(saves).not.toHaveBeenCalled();
  const items = TokiStore.getBookmarks();
  Object.assign(items.webtoon.w, { lastReadEp: '410화', lastReadEpLink: '/webtoon/w/later', lastReadAt: Date.now() });
  TokiStore.saveBookmarks(items);
  document.querySelector('.vw-bot-meta span')!.textContent = '정원 405화';
  await frame();
  expect(current()).toMatchObject({ lastReadEp: '410화', lastReadEpLink: '/webtoon/w/later' });
  expect(saves).toHaveBeenCalledOnce();
});

it('discards pending presentation when navigation wins the race with the episode title', async () => {
  const { saves, current } = start(comic, viewer());
  await showOriginal();
  history.pushState(null, '', next);
  document.body.innerHTML = viewer('정원 406화');
  await frame();
  expect(saves).not.toHaveBeenCalled();
  await showOriginal();
  expect(current()).toMatchObject({ lastReadEpLink: next, lastReadEp: '406화' });
  expect(saves).toHaveBeenCalledOnce();
});

it('does not patch a later visit from another tab even at the same address', async () => {
  const { saves, current } = start(comic, viewer('정원 405화'));
  await showOriginal();
  const items = TokiStore.getBookmarks();
  items.webtoon.w.lastReadAt = current().lastReadAt! + 1000;
  TokiStore.saveBookmarks(items);
  document.querySelector('.vw-bot-actions')!.insertAdjacentHTML('beforeend',
    `<a class="vw-act" aria-label="다음화" href="${next}">다음화</a>`);
  await frame();
  expect(current()).toMatchObject({ lastReadAt: items.webtoon.w.lastReadAt, nextEpLink: null });
  expect(saves).toHaveBeenCalledTimes(2);
});

it('uses work-verified breadcrumb strong over subtitle-only novel heading, guards SPA staleness, and mounts buttons in both nav bars', async () => {
  const { saves, current } = start(novel, `<main>
    <div class="crumb"><a href="/">홈</a> › <a href="/novel">소설</a> › <a href="/novel/w">'화산귀환'</a> › <strong>1화</strong></div>
    <h1 class="ne-h1">이게 뭐가 어떻게 돌아가는 상황이야? (1)</h1>
    <nav class="ne-nav"><a data-ntk-next-link="" href="/novel/w/109">다음화 ›</a></nav>
    <nav class="ne-nav"><a class="btn btn--primary" data-ntk-next-link="" href="/novel/w/109">다음화 ›</a></nav>
  </main>`);
  expect(current()).toMatchObject({ lastReadEp: '1화', lastReadEpLink: novel, nextEpLink: '/novel/w/109' });
  const navButtons = document.querySelectorAll('.ne-nav button.btn.btn--outline.ts-read');
  expect(navButtons).toHaveLength(2);
  expect(document.querySelectorAll('.ne-nav a.btn.btn--outline.ts-read')).toHaveLength(2);

  // Also test unparenthesized multi-part subtitle ("마침내 1") on SPA transition:
  // URL changes before React mutates .crumb strong from 1화 to 2화 -> must wait for .crumb strong.
  history.pushState(null, '', '/novel/w/109');
  window.dispatchEvent(new PopStateEvent('popstate'));
  await frame();
  expect(current().lastReadEpLink).toBe(novel);
  document.querySelector('.ne-h1')!.textContent = '마침내 1';
  await frame();
  expect(current().lastReadEpLink).toBe(novel);
  document.querySelector('.crumb strong')!.firstChild!.nodeValue = '2화';
  await frame();
  expect(current()).toMatchObject({ lastReadEpLink: '/novel/w/109', lastReadEp: '2화' });
  expect(saves).toHaveBeenCalledTimes(2);
});
