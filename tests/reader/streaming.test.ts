import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readChapter, excludeStale } from '@/site/chapter';
import { ConcurrentImageQueue, prefetchOffsets } from '@/reader/services/image-queue';
import { WebtoonScrollEngine } from '@/reader/services/webtoon-engine';
import { ViewerStore } from '@/reader/services/store';
import { ViewerInputController } from '@/reader/core/input-controller';
import { ViewerDom } from '@/reader/ui/viewer-dom';

beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it('re-evaluates picture/currentSrc, repeated URLs and delayed slots without mixing generations', () => {
  document.body.innerHTML = '<main class="vw-imgs"><picture><source srcset="https://cdn.test/hd"><img alt="page 1" srcset="https://cdn.test/s 1x"></picture><div data-page="2"></div><img alt="page 3" src="https://cdn.test/s"></main>';
  const before = readChapter(document.body)!;
  expect(before.urls).toEqual(['https://cdn.test/s','','https://cdn.test/s']);
  const img = document.querySelector('img')!;
  Object.defineProperty(img, 'currentSrc', { value: 'https://cdn.test/hd' });
  const after = readChapter(document.body)!;
  expect(after.urls[0]).toBe('https://cdn.test/hd');
  expect(excludeStale(after, before)?.urls).toEqual(['https://cdn.test/hd','','']);
  expect(excludeStale(before, before)).toBeNull();
});

it('discards a delayed decode, tolerates a failed middle page, and retains distinct repeated URLs', async () => {
  const imgs = Array.from({length:3}, () => document.createElement('img'));
  const deferred = Promise.withResolvers<void>();
  const onLoaded = vi.fn(), onError = vi.fn();
  const q = new ConcurrentImageQueue({ onLoaded, onError }, 3, index => imgs[index]);
  for (const img of imgs) {
    Object.defineProperties(img, {naturalWidth:{value:100}, naturalHeight:{value:100}});
    img.decode = () => Promise.resolve();
  }
  imgs[0].decode = () => deferred.promise;
  const same = 'https://cdn.test/src';
  q.loadChapter([same,same,same]);
  imgs[0].dispatchEvent(new Event('load'));
  imgs[1].dispatchEvent(new Event('error'));
  imgs[2].dispatchEvent(new Event('load'));
  await Promise.resolve();
  expect(onError).toHaveBeenCalledWith(1,same,0);
  expect(onLoaded.mock.calls[0][0].index).toBe(2);
  q.loadChapter(['https://cdn.test/new']);
  deferred.resolve();
  await Promise.resolve();
  expect(onLoaded).toHaveBeenCalledTimes(1);
  q.cancel();
});
it.each(['leftToRight','rightToLeft'] as const)('turns exactly one page after a %s swipe starting on an image', pageDirection => {
  const store = new ViewerStore('swipe', {uiMode:'mobile', pageDirection});
  const dom = new ViewerDom(store, { onDownload:vi.fn(), onRetryPage:vi.fn(), onToggleImmersive:vi.fn(), onExitImmersive:vi.fn() });
  const controller = new ViewerInputController(store, {onDownload:vi.fn(),onNavigateSeries:vi.fn(),onRetryFailed:vi.fn(),onToggleImmersive:vi.fn(),onToggleFullscreenPref:vi.fn()},()=>dom,()=>null);
  controller.attachDom(dom);
  dom.scrollerEl.getBoundingClientRect = () => new DOMRect(0,0,360,800);
  Object.defineProperty(dom.scrollerEl,'clientWidth',{value:360});
  const first = document.createElement('div'), second = document.createElement('div');
  const img = document.createElement('img');
  first.append(img);
  dom.pagesEl.append(first,second);
  first.getBoundingClientRect = () => new DOMRect(0,0,360,800);
  second.getBoundingClientRect = () => new DOMRect(0,800,360,800);
  second.scrollIntoView = vi.fn();
  const x = pageDirection === 'leftToRight' ? 40 : 310;
  for (const type of ['pointerdown','pointermove','lostpointercapture','pointerup']) {
    img.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:4,isPrimary:true,pointerType:'touch',clientX:type==='pointerdown'?180:x}));
  }
  img.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x}));
  expect(second.scrollIntoView).toHaveBeenCalledTimes(1);
  controller.dispose();
  dom.dispose();
});

it('limits look-ahead by speed, observed latency and decoded bytes', () => {
  expect(prefetchOffsets(0, .1, 1, 30)).toEqual([0,1,2,-1]);
  expect(prefetchOffsets(-8, 1, 1, 30)).toHaveLength(12);
  expect(prefetchOffsets(-8, 1, 5, 15)).toEqual([-0,-1,-2]);
});

function scrolling() {
  const store = new ViewerStore('motion',{webtoonMode:true, webtoonAutoScroll:true});
  store.setModeFlags({ isImmersive: true });
  store.setStatus('complete');
  const el = document.createElement('div');
  let travel = 0;
  // Simulate a browser that rounds scroll offsets at 125% scaling.
  el.scrollTo = ((opts: ScrollToOptions) => {
    travel = Math.round((opts.top ?? 0) * 1.25) / 1.25;
    el.scrollTop = travel;
  }) as HTMLElement['scrollTo'];
  document.body.append(el);
  const engine = new WebtoonScrollEngine(store);
  engine.attach(el);
  return { el, engine, distance: () => travel };
}

it('never fights a touch, native inertia, a second finger or a cancelled pointer', () => {
  vi.useFakeTimers();
  const {el,engine,distance} = scrolling();
  vi.advanceTimersByTime(350);
  const before = distance();
  expect(before).toBeGreaterThan(0);
  el.dispatchEvent(new Event('touchstart'));
  el.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',pointerId:1}));
  el.dispatchEvent(new PointerEvent('pointercancel',{pointerType:'touch',pointerId:1,bubbles:true}));
  vi.advanceTimersByTime(400);
  el.dispatchEvent(new Event('touchend'));
  for (let i=0;i<10;i++) { vi.advanceTimersByTime(80); el.dispatchEvent(new Event('scroll')); }
  el.dispatchEvent(new Event('scrollend'));
  vi.advanceTimersByTime(50);
  el.dispatchEvent(new Event('touchstart'));
  vi.advanceTimersByTime(350);
  expect(distance()).toBe(before);
  el.dispatchEvent(new Event('touchend'));
  vi.advanceTimersByTime(450);
  expect(distance()).toBeGreaterThan(before);
  engine.dispose();
});

it.each([60,90,120])('integrates a fixed distance over 5s at %i Hz', hz => {
  vi.spyOn(performance, 'now').mockReturnValue(0);
  let next: FrameRequestCallback | undefined;
  vi.spyOn(window,'requestAnimationFrame').mockImplementation(fn => {next = fn; return 1;});
  const {engine,distance} = scrolling();
  const start = performance.now();
  for (let i=1;i<=hz*5;i++) next?.(start + 1000*i/hz);
  expect(Math.abs(distance() - 1959)).toBeLessThanOrEqual(1);
  engine.dispose();
});

it('uses one mobile centre tap for controls and never turns on a cancelled gesture', () => {
  const store = new ViewerStore('mobile',{uiMode:'mobile'});
  const dom = new ViewerDom(store, { onDownload:vi.fn(), onRetryPage:vi.fn(), onToggleImmersive:vi.fn(), onExitImmersive:vi.fn() });
  const controller = new ViewerInputController(store, {onDownload:vi.fn(),onNavigateSeries:vi.fn(),onRetryFailed:vi.fn(),onToggleImmersive:vi.fn(),onToggleFullscreenPref:vi.fn()},()=>dom,()=>null);
  controller.attachDom(dom);
  const el = dom.scrollerEl;
  Object.defineProperty(el, 'clientWidth', {value:360});
  const tap = () => el.dispatchEvent(new MouseEvent('click',{clientX:180}));
  tap();
  expect(store.getIsMobileMenuOpen()).toBe(true);
  for (const [type,x] of [['pointerdown',80],['pointermove',220],['pointercancel',220]] as const) {
    el.dispatchEvent(new PointerEvent(type,{pointerId:9,isPrimary:true,pointerType:'touch',clientX:x}));
  }
  tap();
  expect(store.getIsMobileMenuOpen()).toBe(true);
  controller.dispose();
  dom.dispose();
});
it('fills short visible strips beyond the speculative window and releases distant decoded images', async () => {
  const active = new Map<number,HTMLImageElement>();
  const evicted: number[] = [];
  const q = new ConcurrentImageQueue({
    onLoaded:vi.fn(), onError:vi.fn(), onRelease:i=>evicted.push(i)
  },3,index=>{
    const img = document.createElement('img');
    Object.defineProperties(img, {naturalWidth:{value:2048},naturalHeight:{value:2048}});
    img.decode = async () => {};
    active.set(index,img);
    return img;
  });
  q.configure(true);
  q.loadChapter(Array.from({length:100},(_,i)=>'https://cdn.test/page'+i));
  q.setVisibleIndices([0,1,2,3,4,5,6]);
  for (const img of active.values()) { img.dispatchEvent(new Event('load')); await Promise.resolve(); }
  expect(active.size).toBe(7);
  expect(evicted).toEqual([]);
  q.setVisibleIndices([40,41]);
  q.setFocusIndex(40);
  expect(active.has(40)).toBe(true);
  expect(evicted.length).toBeGreaterThanOrEqual(3);
  q.cancel();
});
