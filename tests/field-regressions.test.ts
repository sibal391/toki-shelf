import { ViewerToastManager } from '@/reader/ui/toast';
import { TokiScanner } from '@/library/services/scanner';
import { seed } from '@/library/services/reading';
import { TokiGist } from '@/library/services/gist-sync';
import { joinBookmarkRecords } from '@/library/services/crdt-merge';
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { connectPages } from '@/pages';
import { readChapter } from '@/site/chapter';
import { TokiStore } from '@/library/services/store';
import { ensureOverlayHostMounted } from '@/library/ui/modals/OverlayHost';
import { bindStoreToSignals, syncSignalsFromStorage, dialogQueueSignal, toastsSignal } from '@/library/ui/state/ui-signals';

const path = '/manhwa/34647/u-mxkvr3fd-5794';
const next = '/manhwa/34647/u-mxm24ed2-tbh3';
const img = (n: number) => '<img class="viewer-ratio-img" alt="page '+n+'" style="--viewer-img-ratio:850 / 1212" src="https://cdn.test/board_uploads/art/'+n+'.webp">';
const gap = (n: number) => '<div aria-hidden="true" style="height:'+n*1027+'px; overflow-anchor:none"></div>';
const chapter = (content: string) => `<div class="vw-root vw-dark">
  <div class="vw-top-actions"><button class="vw-icon">⚙</button></div>
  <a href="/manhwa/34647" class="vw-back"></a><div class="vw-work">정원</div>
  <div class="vw-ep"><span class="vw-ep-progress">397/398</span><span>405</span></div>
  <main class="vw-main"><div class="vw-imgs vw-imgs--single">${content}</div></main>
  <div class="vw-bot-meta"><strong>정원</strong><span>405화</span></div>
  <div class="vw-bot-actions"><a class="vw-act" aria-label="다음화" href="${next}">다음화</a></div>
  <div class="vw-eplist-wrap"></div></div>`;
const frame = () => new Promise<void>(resolve => requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
const get = <T extends HTMLElement=HTMLElement>(sel:string, parent:ParentNode=document) => parent.querySelector<T>(sel)!;
const ui = () => get('#toki-viewer-shadow-host').shadowRoot!;
const overlay = () => get('#toki-overlay-host')?.shadowRoot;
let stop: (()=>void) | undefined;
beforeEach(()=>{
  document.body.replaceChildren();
  localStorage.clear();
  sessionStorage.clear();
  dialogQueueSignal.value = [];
  toastsSignal.value = [];
  TokiStore.invalidateCache();
  bindStoreToSignals();
  syncSignalsFromStorage();
  history.replaceState(null,'',path);
});
afterEach(()=>{ stop?.(); stop=undefined; vi.useRealTimers(); vi.restoreAllMocks(); });

it('accepts numbered board uploads but excludes actual banners, comments and decorative graphics',()=>{
  document.body.innerHTML=chapter(img(1)+'<div data-br="1">'+img(8)+'</div><section class="cs-section">'+img(3)+'</section>'+
    '<img src="https://cdn.test/board_uploads/decoration.png"><img src="https://cdn.test/banners/promo.png">');
  expect(readChapter(get('.vw-root'))?.urls).toEqual(['https://cdn.test/board_uploads/art/1.webp']);
});

it('retains pages across the host switching its five-page window to pages 6–8 and back',async()=>{
  document.body.innerHTML=chapter([1,2,3,4,5].map(img).join('')+gap(3));
  stop=connectPages();
  get('.ts-open').click();
  await frame();
  const first = get<HTMLImageElement>('.vcv-page img',ui());
  expect(first?.src).toContain('/board_uploads/art/1.webp');
  get('.vw-imgs').innerHTML=gap(5)+[6,7,8].map(img).join('');
  await frame();
  expect(ui().querySelectorAll('.vcv-page')).toHaveLength(8);
  expect(get('.vcv-page img',ui())).toBe(first);
  expect(ui().querySelectorAll('.is-pending')).toHaveLength(0);
  get('.vw-imgs').innerHTML=[1,2,3,4,5].map(img).join('')+gap(3);
  await frame();
  expect(ui().querySelectorAll('.vcv-page')).toHaveLength(8);
  expect(ui().querySelectorAll('.is-pending')).toHaveLength(0);
});

it('remounts the confirmation host after anime hydration and removes only on confirmation',async()=>{
  history.replaceState(null,'','/anime/21431');
  ensureOverlayHostMounted();
  document.body.innerHTML='<h1 class="hero-v2-title">정원 애니</h1><div class="hero-v2-thumb"></div><div class="hero-v2-actions"><a class="cta-primary" href="/anime/21431/11">11</a></div><a class="ani-ep-link" href="/anime/21431/11"><span class="ani-ep-num">11</span></a>';
  stop=connectPages();
  get('.ts-mark').click();
  await frame();
  expect(TokiStore.has('anime','21431')).toBe(true);
  get('.ts-cover').click();
  await frame();
  expect(overlay()?.querySelector('.toki-modal-btn.cancel')).toBeTruthy();
  get('.toki-modal-btn.cancel',overlay()!).click();
  await frame();
  expect(TokiStore.has('anime','21431')).toBe(true);
  get('.ts-mark').click();
  await frame();
  get('.toki-modal-btn.confirm',overlay()!).click();
  await frame();
  expect(TokiStore.has('anime','21431')).toBe(false);
  expect(get('.ts-cover').getAttribute('aria-pressed')).toBe('false');
  expect(TokiStore.getDeletedBookmarks().anime['21431']).toBeGreaterThan(0);
});

it('can toggle from both bars, including with a pending image. Shows the title, not the list ordinal',async()=>{
  document.body.innerHTML=chapter(img(1));
  get('.vw-eplist-wrap').innerHTML='<a href="'+next+'"><span class="ep-no">398화</span><span class="ep-tt">406화</span></a>';
  stop=connectPages();
  get('button.ts-read').click();
  await frame();
  expect(TokiStore.getWork('manhwa','34647')).toMatchObject({lastReadEp:'405화',nextEp:'406화', nextEpLink:next});
  get('.ts-open').click();
  const page=get<HTMLImageElement>('.vcv-page img',ui());
  Object.defineProperties(page,{naturalWidth:{value:850},naturalHeight:{value:1212}});
  page.getBoundingClientRect=()=>new DOMRect(0,0,500,700);
  page.decode=async()=>{};
  page.dispatchEvent(new Event('load'));
  await frame();
  const saved=get('.vcv-strip button[aria-pressed]',ui());
  expect(saved.getAttribute('aria-pressed')).toBe('true');
  saved.click();
  await frame();
  get('.toki-modal-btn.confirm',overlay()!).click();
  await frame();
  expect(saved.getAttribute('aria-pressed')).toBe('false');
  expect(get('button.ts-read').getAttribute('aria-pressed')).toBe('false');
  saved.click();
  await frame();
  expect(TokiStore.has('manhwa','34647')).toBe(true);
  get('button.ts-read').click();
  await frame();
  get('.toki-modal-btn.confirm',overlay()!).click();
  await frame();
  expect(TokiStore.has('manhwa','34647')).toBe(false);
});

it('can save from a loading view, remembers a late special label and does not overwrite it on a revisit', async () => {
  document.body.innerHTML=chapter('<div class="viewer-loading"></div>');
  stop=connectPages();
  get('button.ts-read').click();
  await frame();
  const saved=TokiStore.getWork('manhwa','34647')!;
  expect(saved.nextEpLink).toBe(next);
  get('.vw-eplist-wrap').innerHTML='<a href="/manhwa/999/123"><span class="ep-tt">111화</span></a>'+
    '<a href="'+next+'"><span class="ep-no">398화</span><span class="ep-tt">외전 1화</span></a>';
  await frame();
  const updated=TokiStore.getWork('manhwa','34647')!;
  expect(updated.nextEp).toBe('외전 1화');
  expect(updated.lastReadAt).toBe(saved.lastReadAt);
  expect(joinBookmarkRecords(updated,{...saved,progAt:Date.now()+1,catAt:Date.now()+1}).nextEp).toBe('외전 1화');
  stop();
  document.body.innerHTML=chapter(img(1));
  const original=get('.vw-imgs img');
  Object.defineProperties(original,{complete:{value:true},naturalWidth:{value:850}});
  stop=connectPages();
  await frame();
  expect(TokiStore.getWork('manhwa','34647')?.nextEp).toBe('외전 1화');
});

it('enriches a missing next label before TTL, displays it on the shelf and observes security mode', async () => {
  const now=Date.now();
  const item=seed({category:'webtoon',workId:'title'},'테스트',now-12000);
  Object.assign(item,{lastReadEp:'108화',lastReadEpLink:'/webtoon/title/cur',lastReadAt:now-5000,
    nextEp:'다음화',nextEpLink:'/webtoon/title/after',latestEp:'110화',lastScannedAt:now-6000});
  const marks=TokiStore.getBookmarks();
  marks.webtoon.title=item;
  TokiStore.saveBookmarks(marks);
  const body=['latest','after','cur'].map((id,i)=>'<a class="ep-row-v2-link" href="/webtoon/title/'+id+
    '"><span class="ep-row-v2-no">'+(128-i)+'</span><span class="ep-row-v2-title">정원 '+(110-i)+'화</span></a>').join('');
  const request=vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response(body));
  TokiGist.setSecurityMode(true);
  await TokiScanner.runBackgroundScan('auto');
  expect(request).not.toHaveBeenCalled();
  TokiGist.setSecurityMode(false);
  await TokiScanner.runBackgroundScan('auto');
  await TokiScanner.runBackgroundScan('auto');
  expect(request).toHaveBeenCalledTimes(1);
  expect(TokiStore.getWork('webtoon','title')?.nextEp).toBe('109화');
  history.replaceState(null,'','/favorites');
  document.body.innerHTML='<main class="container"></main>';
  stop=connectPages();
  await frame();
  const shelf=get('#my-local-bookmarks').shadowRoot!;
  shelf.querySelectorAll<HTMLButtonElement>('[role=tab]')[1].click();
  await frame();
  expect(get('.toki-actions .toki-btn-primary',shelf).textContent).toContain('다음화 보기 (109화)');
  expect(get('.toki-actions .toki-btn-primary',shelf).getAttribute('href')).toBe('/webtoon/title/after');
});

it('makes a double click a single confirmation and prevents deletion after navigating',async()=>{
  document.body.innerHTML=chapter(img(1));
  stop=connectPages();
  get('button.ts-read').click();
  await frame();
  get('button.ts-read').click();
  get('button.ts-read').click();
  await frame();
  expect(dialogQueueSignal.value).toHaveLength(1);
  history.replaceState(null,'',next);
  get('.toki-modal-btn.confirm',overlay()!).click();
  await frame();
  expect(TokiStore.has('manhwa','34647')).toBe(true);
  expect(dialogQueueSignal.value).toHaveLength(0);
});

it('discards the old removal prompt on a round trip, including a frame-coalesced visit',async()=>{
  document.body.innerHTML=chapter(img(1));
  stop=connectPages();
  get('button.ts-read').click();
  await frame();
  const saved = TokiStore.getWork('manhwa','34647');
  for (const immediate of [false,true]) {
    get('button.ts-read').click();
    await frame();
    expect(dialogQueueSignal.value).toHaveLength(1);
    history.pushState(null,'',next);
    window.dispatchEvent(new PopStateEvent('popstate'));
    if (!immediate) await frame();
    history.pushState(null,'',path);
    window.dispatchEvent(new PopStateEvent('popstate'));
    await frame();
    expect(dialogQueueSignal.value).toHaveLength(0);
    expect(overlay()?.querySelector('dialog[open]')).toBeNull();
    expect(TokiStore.getWork('manhwa','34647')).toEqual(saved);
  }
  get('button.ts-read').click();
  await frame();
  get('.toki-modal-btn.confirm',overlay()!).click();
  await frame();
  expect(TokiStore.has('manhwa','34647')).toBe(false);
});

it('dismisses messages independently and can hide, restore and cancel download progress',()=>{
  vi.useFakeTimers();
  const toast = new ViewerToastManager(document.body);
  const cancel = vi.fn();
  const task={total:10,started:4,settled:3,rejected:0,status:'ongoing' as const};
  toast.show('저장됨','success');
  toast.show('저장됨','success');
  expect(document.querySelectorAll('button.vcv-toast')).toHaveLength(1);
  toast.updateDownloadProgress(task,cancel);
  get('[aria-label="진행 알림만 숨기기"]').click();
  expect(get('div.vcv-toast').hidden).toBe(true);
  expect(cancel).not.toHaveBeenCalled();
  toast.updateDownloadProgress({...task,settled:4},cancel);
  expect(get('div.vcv-toast').hidden).toBe(true);
  expect(toast.revealDownload()).toBe(true);
  expect(get('div.vcv-toast').hidden).toBe(false);
  get('.vcv-toast-cancel').click();
  expect(cancel).toHaveBeenCalledOnce();
  toast.updateDownloadProgress({...task,status:'cancelled'},cancel);
  vi.advanceTimersByTime(1000);
  expect(document.querySelectorAll('.vcv-toast')).toHaveLength(0);
});
