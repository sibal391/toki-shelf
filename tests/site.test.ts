import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readChapter, readerRoot, chapterButton } from '@/site/chapter';
import { active } from '@/site/active';
import { bannerSelector, browserShortcut, installComfort } from '@/site/comfort';
import { episodeLink, parseRoute, type Episode } from '@/site/route';
import { sitePattern } from '@/site/hosts';
import { checkpoint, remember } from '@/reader/position';
import { extractPagerUrls, parseDocumentEpisodes } from '@/library/parsers/episode';
import { extractRscSeriesDetail } from '@/library/parsers/next-rsc';
import { connectPages } from '@/pages';
import { TokiStore } from '@/library/services/store';
import { bindStoreToSignals, syncSignalsFromStorage } from '@/library/ui/state/ui-signals';
import { TokiGist } from '@/library/services/gist-sync';
import { TokiScanner } from '@/library/services/scanner';
import { siteRequest } from '@/platform/network';

const ep: Episode = { kind: 'episode', pathname: '/webtoon/501/kp-1', category: 'webtoon', workId: '501', episodeId: 'kp-1' };
const banners = `<section data-br="1" data-brs="header">${'<button data-bs="1" data-banner-id="7" data-banner-link="https://example.test"><img src="/banner.png"/></button>'.repeat(28)}</section>`;
const viewer = (n: number, contents: string) => `<div class="vw-root">
  <a class="vw-back" href="/webtoon/501"></a><div class="vw-work">정원</div>
  <div class="vw-top-actions"></div><div class="vw-bot-meta"><span>${n}화</span></div>
  <main class="vw-main">${contents}</main>
  <div class="vw-bot-actions">
    <button class="vw-act" disabled aria-label="이전화 없음"></button>
    <a class="vw-act" href="/webtoon/501/kp-${n+1}" aria-label="다음화"></a>
  </div></div>`;
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const page = (n: number) => `<div class="vw-imgs"><img alt="page 1" src="https://cdn.test/p${n}.webp"></div>`;

beforeEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  sessionStorage.clear();
  TokiStore.invalidateCache();
  history.replaceState(null, '', ep.pathname);
});
afterEach(() => vi.restoreAllMocks());

describe('Newtoki page contracts', () => {
  it('only installs for numbered Newtoki hosts and rejects adjacent sites', () => {
    for (const name of ['toki39.com','www.toki45.com']) expect(sitePattern.test('https://' + name + '/')).toBe(true);
    for (const name of ['tokitime.com','toki39.com.example','manatoki39.org','sbxh3.com']) {
      expect(sitePattern.test('https://' + name + '/')).toBe(false);
    }
  });

  it('uses a single route contract for catalog, detail, shelf and reader', () => {
    expect(parseRoute(ep.pathname + '/?from=home')).toEqual(ep);
    expect(parseRoute('/manhwa/u-abc-12')).toMatchObject({kind:'detail', workId:'u-abc-12'});
    expect(parseRoute('/novel/55/9')).toMatchObject({kind:'episode',category:'novel'});
    expect(parseRoute('/favorites/').kind).toBe('shelf');
    for (const path of ['/manhwa/updates','/novel/search/foo','/webtoon/genre/1','/webtoon/a/b/c','/manhwa/__proto__','/manhwa/constructor','/other/1/2']) {
      expect(parseRoute(path).kind).toBe('other');
    }
    expect(episodeLink('https://wrong.test/webtoon/501/2', ep)).toBeNull();
    expect(episodeLink('/webtoon/502/kp-2', ep)).toBeNull();
    expect(episodeLink('/webtoon/501/kp-2', ep)).toBe('/webtoon/501/kp-2');
  });

  it('ignores 28 banners and decorative spacers while respecting maintenance', () => {
    document.body.innerHTML = viewer(1, banners + '<div class="novel-loading"></div>');
    const root = readerRoot(ep)!;
    expect(root.querySelectorAll('[data-bs]')).toHaveLength(28);
    expect(readChapter(root)).toBeNull();
    root.querySelector('main')!.innerHTML = '<div class="vw-imgs"><div aria-hidden="true"></div><img src="https://cdn.test/one"></div>';
    expect(readChapter(root)?.urls).toEqual(['https://cdn.test/one']);
    root.querySelector('main')!.innerHTML = '<div class="vw-empty"></div>' + page(1);
    expect(readChapter(root)).toBeNull();
  });

  it('uses active DOM slots in spread order with repeated images and intact query strings', () => {
    document.body.innerHTML = '<main style="display:none">' + viewer(1, page(99)) + '</main>' +
      viewer(1, `<div class="vw-spread"><img alt="page 3" src="https://cdn.test/last"/>
        <img alt="page 2" data-src="https://cdn.test/art?ref=icon"/>
        <img alt="page 1" src="https://cdn.test/art?ref=icon"/>${banners}</div>`);
    expect(readChapter(readerRoot(ep)!)?.urls).toEqual(['https://cdn.test/art?ref=icon','https://cdn.test/art?ref=icon','https://cdn.test/last']);
    expect(chapterButton(ep, '이전화')).toBeNull();
    expect(chapterButton(ep, '다음화')?.getAttribute('href')).toEqual('/webtoon/501/kp-2');
    expect(readerRoot({ ...ep, pathname: '/webtoon/501/kp-2', episodeId: 'kp-2' })).toBeNull();
  });

  it('distinguishes displayed title 244화 from ordinal 295 and follows only same-work pager links', () => {
    document.body.innerHTML = `<main style="display: none"><a class="ep-row-v2-link" href="/webtoon/300/321">이전 작품</a></main>
      <main><a class="ep-row-v2-link" href="/webtoon/501/tkor016-1278933">
        <span class="ep-row-v2-no">295</span>
        <span class="ep-row-v2-title"><i class="ep-badge-up">UP</i>정원 244화</span></a>
        <nav class="episode-pager">${['?epage=2','?epage=2','/webtoon/333?epage=3','https://else.test/webtoon/501?epage=4'].map(href =>
        '<a class="pager-num" href="'+href+'"></a>').join('')}</nav></main>`;
    const list = parseDocumentEpisodes(document, 'webtoon');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({label:'244화', sequence:295});
    const payload = JSON.stringify({sourceWorkId:'501',workTitle:'정원',
      episodes:[{sourceEpisodeId:'tkor016-1278933',title:'정원 244화',epLabel:'295',number:295}]});
    const script = 'self.__next_f.push([1,' + JSON.stringify('1:' + payload + '\n') + '])';
    expect(extractRscSeriesDetail(script, 'webtoon', '501')?.episodes[0].label).toBe('244화');
    expect(extractPagerUrls(document, 'https://toki39.com/webtoon/501')).toEqual(['https://toki39.com/webtoon/501?epage=2']);
  });

  it('checkpoints stay with the saved episode and its original page count', () => {
    remember(ep, 40, 15.6);
    expect(checkpoint(ep, 40)).toBe(15.6);
    expect(checkpoint(ep, 41)).toBeNull();
    expect(checkpoint({...ep, episodeId:'kp-2'}, 40)).toBeNull();
    remember(ep, 3, 1.35, 'p3');
    expect(checkpoint(ep, 4, ['p1','p2','p3','p4'].map(key => ({key})))).toBeCloseTo(2.35);
    expect(checkpoint(ep, 3, [{key:'p1'}, {key:'p2'}, {key:'p4'}])).toBeNull();
  });
});

describe('Connected shelf and reader', () => {
  it('renders progressively, preserves slots and recovers on a class-only mutation', async () => {
    document.body.innerHTML = viewer(1, '<div class="novel-loading"></div><div class="vw-imgs"></div>');
    const stop = connectPages();
    try {
      active('.ts-open')!.click();
      const ui = active('#toki-viewer-shadow-host')!.shadowRoot!;
      const images = () => Array.from(ui.querySelectorAll<HTMLImageElement>('.vcv-page img'));
      const container = active('.vw-imgs')!;
      container.innerHTML = '<img alt="page 1" src="https://cdn.test/a"><div data-page="2"></div><img alt="page 3"><span aria-hidden="true"></span>';
      await frame();
      active('.novel-loading')!.className = '';
      await frame();
      expect(images()).toHaveLength(3);
      const first = images()[0];
      expect(first.src).toBe('https://cdn.test/a');
      const second = images()[1];
      expect(second.hasAttribute('src')).toBe(false);
      active('[data-page]')!.innerHTML = '<img src="https://cdn.test/b">';
      container.querySelectorAll('img')[2].src = 'https://cdn.test/a';
      await frame();
      expect(images().map(i => i.src)).toEqual(['https://cdn.test/a','https://cdn.test/b','https://cdn.test/a']);
      expect(images()[0]).toBe(first);
      expect(images()[1]).toBe(second);
      ui.host.remove();
      await frame();
      expect(active('#toki-viewer-shadow-host')).toBe(ui.host);
      expect(images()[0]).toBe(first);
      expect(document.querySelectorAll('#toki-viewer-body-lock')).toHaveLength(1);
    } finally { stop(); }
  });

  it('adds a work, waits for actual content, records once, and ignores stale SPA frames and remounts', async () => {
    history.replaceState(null, '', '/webtoon/501');
    document.body.innerHTML = `<h1 class="hero-v2-title">정원</h1>
      <div class="hero-v2-actions"><a href="/webtoon/501/kp-1" class="cta-ghost">첫화</a><button class="cta-fav">원본</button></div>
      <main><a class="ep-row-v2-link" href="/webtoon/501/kp-1"><strong>1화</strong></a></main>`;
    const network = vi.spyOn(globalThis, 'fetch');
    bindStoreToSignals();
    syncSignalsFromStorage();
    const stop = connectPages();
    try {
      const original = active('.cta-fav')!;
      active('.ts-mark')!.click();
      await frame();
      expect(original.isConnected).toBe(true);
      expect(TokiStore.getBookmarks().webtoon['501'].title).toBe('정원');
      history.pushState(null, '', ep.pathname);
      document.body.innerHTML = viewer(1, banners + '<div class="novel-loading"></div>');
      await frame();
      expect(TokiStore.getBookmarks().webtoon['501'].lastReadAt).toBeNull();
      const saves = vi.spyOn(TokiStore, 'saveBookmarks');
      active('main')!.innerHTML = page(1);
      const first = active('.vw-imgs img')!;
      Object.defineProperties(first, {complete:{value:true}, naturalWidth:{value:800}});
      first.dispatchEvent(new Event('load'));
      await frame();
      expect(TokiStore.getBookmarks().webtoon['501']).toMatchObject({lastReadEp:'1화',nextEpLink:'/webtoon/501/kp-2'});
      window.dispatchEvent(new PopStateEvent('popstate'));
      active('.vw-top-actions')!.replaceChildren();
      await frame();
      expect(document.querySelectorAll('.ts-open')).toHaveLength(1);
      expect(saves).toHaveBeenCalledTimes(1);
      active('.ts-open')!.click();
      const host = document.querySelector('#toki-viewer-shadow-host')!;
      expect(host.classList.contains('is-active')).toBe(true);
      expect(host.shadowRoot?.querySelector('.vcv-scroller')?.classList.contains('is-webtoon-mode')).toBe(true);
      history.pushState(null, '', '/webtoon/501/kp-2');
      window.dispatchEvent(new PopStateEvent('popstate'));
      await frame();
      expect(saves).toHaveBeenCalledTimes(1);
      document.querySelector('.vw-root')!.outerHTML = viewer(2, page(2));
      await frame();
      expect(saves).toHaveBeenCalledTimes(1);
      const image = host.shadowRoot!.querySelector('img')!;
      Object.defineProperties(image, {naturalWidth:{value:800}, naturalHeight:{value:1200}});
      image.decode = async () => {};
      image.getBoundingClientRect = () => new DOMRect(0,0,700,1000);
      image.dispatchEvent(new Event('load'));
      await frame();
      expect(saves).toHaveBeenCalledTimes(2);
      expect(TokiStore.getBookmarks().webtoon['501']).toMatchObject({lastReadEp:'2화',nextEpLink:'/webtoon/501/kp-3'});
      expect(host.shadowRoot?.querySelector('img')?.src).toContain('p2.webp');
      window.dispatchEvent(new KeyboardEvent('keydown', {code:'Escape'}));
      expect(host.classList.contains('is-active')).toBe(false);
      expect(document.querySelector('#toki-viewer-body-lock')).toBeNull();
      expect(network).not.toHaveBeenCalled();
    } finally { stop(); }
  });

  it('does not fetch when the library is in restricted mode', async () => {
    TokiGist.setSecurityMode(true);
    const network = vi.spyOn(globalThis, 'fetch');
    await TokiScanner.runBackgroundScan('force');
    expect(() => siteRequest('/webtoon/501')).toThrow(/보안 모드/);
    expect(network).not.toHaveBeenCalled();
    TokiGist.setSecurityMode(false);
    expect(() => siteRequest('https://example.test/')).toThrow(/다른 사이트/);
  });

  it('offers reversible cosmetic filtering and leaves ordinary typing and the browser default action intact', () => {
    const menus = new Map<string, () => void>();
    vi.stubGlobal('GM_registerMenuCommand', (name: string, run: () => void) => menus.set(name, run));
    document.body.innerHTML = banners + '<img class="cover"><button class="normal">작품</button>';
    installComfort();
    expect(document.querySelectorAll(bannerSelector)).toHaveLength(29);
    expect(document.querySelector('.cover')!.closest(bannerSelector)).toBeNull();
    const toggle = [...menus].find(([name]) => name.includes('배너'))![1];
    expect(document.getElementById('toki-shelf-banners')).not.toBeNull();
    toggle();
    expect(document.getElementById('toki-shelf-banners')).toBeNull();
    expect(document.querySelectorAll('button[data-bs]')).toHaveLength(28);
    const inspect = new KeyboardEvent('keydown', {code:'F12', cancelable:true});
    expect(browserShortcut(inspect)).toBe(true);
    expect(browserShortcut(new KeyboardEvent('keydown', {code:'KeyI'}))).toBe(false);
    expect(browserShortcut(new KeyboardEvent('keydown', {code:'KeyC',ctrlKey:true}))).toBe(false);
    window.dispatchEvent(inspect);
    expect(inspect.defaultPrevented).toBe(false);
  });
});
