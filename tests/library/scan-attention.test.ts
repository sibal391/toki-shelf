import { render } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SCAN_QUEUE_KEY, SECURITY_MODE_KEY } from '@/library/domain/storage-keys';
import { attentionList, updateAttention } from '@/library/services/attention';
import { seed } from '@/library/services/shelf-actions';
import { TokiStore } from '@/library/services/store';
import { TokiScanner } from '@/library/services/scanner';
import { initScanSubscriber, renderFavoritesList } from '@/library/ui/favorites/dashboard';
import { bindStoreToSignals, reviewOpenSignal, toastsSignal } from '@/library/ui/state/ui-signals';
import { ensureOverlayHostMounted } from '@/library/ui/modals/OverlayHost';
import { cancelPendingRemovals, removeSelected } from '@/library/ui/common/remove';
import { getRawBackupJson } from '@/library/services/backup';

const pending = '<h1 class="hero-v2-title">검사</h1><div class="ep-section" id="episodes"><div class="ep-empty"><div class="t">회차 정보가 아직 수집되지 않았습니다</div></div></div>';
const good = (path:string)=>new Response(path.startsWith('/anime/')
  ? `<a class="ani-ep-link" href="${path}/1"><span class="ani-ep-num">1화</span></a>`
  : `<a class="ep-row-v2-link" href="${path}/1"><strong>1화</strong></a>`);
const issues = ()=>attentionList(TokiStore.getBookmarks());
const overlay = ()=>document.querySelector('#toki-overlay-host')!.shadowRoot!;
const shelf = ()=>document.querySelector('#my-local-bookmarks')!.shadowRoot!;
const click = (selector:string, root=shelf()) => root.querySelector<HTMLElement>(selector)!.click();
const settle = ()=>vi.advanceTimersByTimeAsync(50);
beforeEach(()=>{
  vi.useFakeTimers();
  localStorage.clear();
  TokiStore.invalidateCache();
  history.replaceState(null,'','/favorites');
  document.body.innerHTML='<main class="container"></main>';
  reviewOpenSignal.value=false;
  toastsSignal.value=[];
  const marks = TokiStore.getBookmarks();
  for (const id of ['a','b','c']) marks.manhwa[id] = seed({category:'manhwa',workId:id},id,1000);
  marks.anime.d = seed({category:'anime',workId:'d'},'d',1000);
  TokiStore.saveBookmarks(marks);
  bindStoreToSignals();
  initScanSubscriber();
  ensureOverlayHostMounted();
  renderFavoritesList();
});
afterEach(()=>{
  cancelPendingRemovals();
  render(null,shelf());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
async function scan() {
  const run = TokiScanner.runBackgroundScan('force');
  await vi.advanceTimersByTimeAsync(400);
  await run;
}
it('classifies only confirmed results, limits retries to the selection and preserves unrelated failures',async()=>{
  const fetch = vi.spyOn(globalThis,'fetch').mockImplementation(async path=>{
    if(path==='/manhwa/a') return new Response(pending);
    if(path==='/manhwa/b') return new Response('<main>loading</main>');
    if(path==='/anime/d') return new Response('',{status:404});
    return good(String(path));
  });
  await scan();
  expect(issues().map(t=>[t.workId,t.kind])).toEqual([['a','uncollected'],['b','failed'],['d','missing']]);
  expect(getRawBackupJson().content).not.toMatch(/uncollected|failed/);
  expect(shelf().querySelector('.review-toggle')?.textContent).toContain('3');
  click('.review-toggle');
  await settle();
  expect(shelf().querySelectorAll('.review-row')).toHaveLength(3);
  expect(shelf().querySelector('.review-row a')?.getAttribute('href')).toBe('/manhwa/a');
  expect(shelf().querySelector('.review-row button')?.textContent).toContain('주소 복구');
  click('.review-filters button:nth-child(2)');
  await settle();
  expect(shelf().querySelectorAll('.review-row')).toHaveLength(1);
  click('.review-actions input');
  await settle();
  fetch.mockClear().mockImplementation(async path=>good(String(path)));
  const queue = localStorage.getItem(SCAN_QUEUE_KEY);
  localStorage.setItem(SECURITY_MODE_KEY,'true');
  click('.review-actions button');
  await settle();
  expect(fetch).not.toHaveBeenCalled();
  localStorage.removeItem(SECURITY_MODE_KEY);
  click('.review-actions button');
  await settle();
  expect(fetch.mock.calls.map(([path])=>path)).toEqual(['/manhwa/a']);
  expect(JSON.parse(localStorage.getItem(SCAN_QUEUE_KEY)!)).toEqual(JSON.parse(queue!));
  expect(issues().map(t=>t.workId)).toEqual(['b','d']);
  expect(shelf().querySelectorAll('.review-row')).toHaveLength(2);
  await scan();
  expect(issues()).toEqual([]);
  expect(shelf().querySelector('.review-toggle')).toBeNull();
  expect(shelf().querySelector('.toki-card-grid')).toBeTruthy();
});
it('opens the list from a toast and deletes only explicitly confirmed works in one library write',async()=>{
  vi.spyOn(globalThis,'fetch').mockImplementation(async path=>path==='/manhwa/c'?good(String(path)):new Response(pending));
  await scan();
  click('.toki-toast',overlay());
  await settle();
  click('[aria-label="a 선택"]');
  click('[aria-label="d 선택"]');
  await settle();
  click('.review-delete');
  await settle();
  expect(overlay().querySelector('dialog')?.textContent).toContain('2개');
  click('dialog .cancel',overlay());
  await settle();
  expect(issues()).toHaveLength(3);
  const save=vi.spyOn(TokiStore,'saveBookmarks');
  click('.review-delete');
  await settle();
  click('dialog .confirm',overlay());
  await settle();
  expect(save).toHaveBeenCalledTimes(1);
  expect(Object.keys(TokiStore.getBookmarks().manhwa)).toEqual(['b','c']);
  expect(TokiStore.getDeletedBookmarks().anime.d).toBeGreaterThan(0);
  expect(TokiStore.getDeletedBookmarks().manhwa.a).toBeGreaterThan(0);
  expect(issues().map(t=>t.workId)).toEqual(['b']);
});
it.each(['readded','recovered','leave'])('cancels the entire selection after %s during confirmation',async change=>{
  vi.spyOn(globalThis,'fetch').mockImplementation(async()=>new Response(pending));
  await scan();
  const removal=removeSelected(issues());
  await settle();
  const marks=TokiStore.getBookmarks();
  if (change==='leave') cancelPendingRemovals();
  else {
    if (change==='readded') { marks.anime.d.addedAt++; TokiStore.saveBookmarks(marks); }
    else updateAttention(marks,new Map([[marks.anime.d,null]]));
    click('dialog .confirm',overlay());
  }
  expect(await removal).toBe(false);
  expect(TokiStore.has('manhwa','a')).toBe(true);
  expect(TokiStore.has('anime','d')).toBe(true);
});
