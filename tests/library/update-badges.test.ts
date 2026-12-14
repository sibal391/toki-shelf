import { render } from 'preact';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TokiStore } from '@/library/services/store';
import { seed } from '@/library/services/shelf-actions';
import { hasUpdate, initializeSeen, readSeen, recordExposure } from '@/library/services/update-badges';
import { LEGACY_SHELF_VISIT_KEY, SEEN_UPDATES_KEY } from '@/library/domain/storage-keys';
import { renderFavoritesList } from '@/library/ui/favorites/dashboard';
import { syncModalOpenSignal } from '@/library/ui/state/ui-signals';
import { getRawBackupJson } from '@/library/services/backup';

const day = 86_400_000;
const now = Date.UTC(2026,11,14);
const shelf = ()=>document.querySelector('#my-local-bookmarks')!.shadowRoot!;
const shown = ()=>Array.from(shelf().querySelectorAll<HTMLElement>('.toki-up-badge'),badge=>badge.dataset.work);
function tab(index:number) {
  shelf().querySelectorAll<HTMLButtonElement>('[role=tab]')[index].click();
  return vi.advanceTimersByTimeAsync(20);
}

// Supply only the browser intersection measurements. Drive the shipped component,
// visibility events, timers and per-installation GM adapter together.
class Viewport {
  static current: Viewport;
  targets = new Set<Element>();
  constructor(private report: (entries: {target:Element;intersectionRatio:number;isIntersecting:boolean}[])=>void) {
    Viewport.current = this;
  }
  observe(el: Element){ this.targets.add(el); }
  unobserve(el: Element){ this.targets.delete(el); }
  disconnect(){ this.targets.clear(); }
  expose(id:string,ratio=1){
    const target=shelf().querySelector(`[data-work="/manhwa/${id}"]`)!;
    expect(this.targets.has(target)).toBe(true);
    this.report([{target,intersectionRatio:ratio,isIntersecting:ratio>0}]);
  }
}

beforeEach(()=>{
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.stubGlobal('IntersectionObserver',Viewport);
  localStorage.clear();
  TokiStore.invalidateCache();
  const marks=TokiStore.getBookmarks();
  for(const [category,id] of [['manhwa','old'],['manhwa','below'],['manhwa','recent'],['webtoon','other']] as const) {
    marks[category][id] = {...seed({category,workId:id},id,now-5*day),latestEp:'2화',
      latestUpdatedAt:now-2*day,exactUpdatedAt:id==='recent'? now-day+5000 : now-2*day};
  }
  TokiStore.saveBookmarks(marks);
  document.body.innerHTML='<main class="container"></main>';
  renderFavoritesList();
});
afterEach(()=>{
  render(null,shelf());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
afterAll(()=>{ vi.unstubAllGlobals(); });

it('preserves previously cleared badges once without expiring those still visible on the old shelf',()=>{
  localStorage.removeItem(SEEN_UPDATES_KEY);
  localStorage.setItem(LEGACY_SHELF_VISIT_KEY,String(now-day));
  const marks=TokiStore.getBookmarks();
  marks.manhwa.below.latestUpdatedAt=now-day-3600000;
  initializeSeen(marks);
  expect(hasUpdate(marks.manhwa.old,readSeen(),now)).toBe(false);
  expect(hasUpdate(marks.manhwa.below,readSeen(),now)).toBe(true);
  expect(hasUpdate(marks.manhwa.recent,readSeen(),now)).toBe(true);
  localStorage.setItem(LEGACY_SHELF_VISIT_KEY,String(now));
  marks.manhwa.old.latestUpdatedAt=now-1000;
  initializeSeen(marks,now+2*day);
  expect(hasUpdate(marks.manhwa.old,readSeen(),now+2*day)).toBe(true);
  expect(hasUpdate(marks.manhwa.below,readSeen(),now+2*day)).toBe(true);
});

it('acknowledges only the exposed update, keeping the first view stable and the unvisited category intact',async()=>{
  expect(shown()).toHaveLength(3);
  const before=getRawBackupJson().content;
  Viewport.current.expose('old',.5);
  await vi.advanceTimersByTimeAsync(800);
  expect(shown()).toHaveLength(3);
  expect(Object.keys(readSeen())).toEqual(['/manhwa/old']);
  expect(JSON.parse(getRawBackupJson().content).bookmarks).toEqual(JSON.parse(before).bookmarks);
  await tab(1);
  expect(shown()).toEqual(['/webtoon/other']);
  await tab(0);
  expect(shown()).toEqual(['/manhwa/recent','/manhwa/below']);
});

it('does not count fast scrolling, hidden tabs, or time under a modal',async()=>{
  const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(false);
  Viewport.current.expose('old');
  await vi.advanceTimersByTimeAsync(799);
  Viewport.current.expose('old',.49);
  await vi.advanceTimersByTimeAsync(1000);
  Viewport.current.expose('old');
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(1000);
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(20);
  Viewport.current.expose('old');
  syncModalOpenSignal.value=true;
  await vi.advanceTimersByTimeAsync(1000);
  syncModalOpenSignal.value=false;
  expect(readSeen()).toEqual({});
});

it('expires a seen badge after 24 hours from the update even on a stationary dashboard',async()=>{
  Viewport.current.expose('recent');
  await vi.advanceTimersByTimeAsync(4999);
  expect(shown()).toContain('/manhwa/recent');
  await vi.advanceTimersByTimeAsync(1);
  expect(shown()).not.toContain('/manhwa/recent');
  expect(shown()).toContain('/manhwa/below');
});

it('treats another release or registration as unseen and keeps read-work rules independent',()=>{
  const marks=TokiStore.getBookmarks();
  const item=marks.manhwa.old;
  recordExposure(marks,[item]);
  const seen=readSeen();
  expect(hasUpdate(item,seen,now)).toBe(false);
  expect(hasUpdate({...item,latestEp:'3화'},seen,now)).toBe(true);
  expect(hasUpdate({...item,addedAt:item.addedAt+1},seen,now)).toBe(true);
  expect(hasUpdate({...item,lastReadEp:'1화'},seen,now)).toBe(true);
  expect(hasUpdate({...item,lastReadEp:'2화'},seen,now)).toBe(false);
});
