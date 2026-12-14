import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { subscribeNotice } from '@/library/infra/event-bus';
import { SCAN_COOLDOWN_UNTIL_KEY, SCAN_QUEUE_KEY, SCAN_ISSUE_KEY, SCAN_TOTAL_KEY } from '@/library/domain/storage-keys';
import { scanDiagnostics } from '@/library/services/scan-status';
import { RequestBudget } from '@/library/services/scan-policy';
import { subscribeScan, TokiScanner, type ScanMessage } from '@/library/services/scanner';
import { TokiStore } from '@/library/services/store';
import { seed } from '@/library/services/shelf-actions';

// Detail responses seen in Chrome contain ordinary episode rows even when
// the initial Next.js payload has no sourceEpisodeId fields.
const good = (path: string) => new Response(`<main><h1 class="hero-v2-title">테스트</h1>
  <a class="cta-ghost" href="${path}/one">첫화</a><ul class="ep-list-v2"><li>
    <a class="ep-row-v2-link" href="${path}/two">
    <div class="ep-row-v2-thumb"><span class="ep-row-v2-no">398</span></div>
    <div class="ep-row-v2-body"><div class="ep-row-v2-title"><strong>406화</strong></div>
    <div class="ep-row-v2-meta"><span class="ep-row-v2-date">12.13</span></div></div></a>
  </li></ul></main>`);
const empty = () => new Response('<main><h1 class="hero-v2-title">테스트</h1><div class="viewer-loading"></div></main>');
// Reduced from the site's HTTP 200 detail page. Its canonical host differs from the serving host.
const uncollected = (path: string) => `<link rel="canonical" href="https://mirror.test${path}"/>
  <h1 class="hero-v2-title">테스트</h1><main class="container">
  <div class="ep-section" id="episodes"><div class="ep-section-head"><div class="ep-section-title">
  <h2>전체 회차</h2><span class="ep-section-count"></span></div></div>
  <div class="ep-empty"><div class="emoji">📭</div><div class="t">회차 정보가 아직 수집되지 않았습니다</div>
  <div class="d">곧 회차 목록이 업데이트됩니다.</div></div></div></main>`;
const queued = () => JSON.parse(localStorage.getItem(SCAN_QUEUE_KEY) ?? '[]').length;
const notices: string[] = [];
let stop: () => void;
beforeEach(()=>{
  localStorage.clear();
  TokiStore.invalidateCache();
  vi.useFakeTimers();
  const shelf = TokiStore.getBookmarks();
  for (let n=1; n<=6; n++) {
    const id = 'sample-'+n;
    shelf.webtoon[id] = seed({category:'webtoon',workId:id}, '비공개 제목 '+n, 1000);
  }
  TokiStore.saveBookmarks(shelf);
  notices.length=0;
  stop = subscribeNotice(({message})=>notices.push(message));
});
afterEach(()=>{
  stop();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
async function run(mode: 'smart'|'auto'|'force' = 'smart') {
  const scan = TokiScanner.runBackgroundScan(mode);
  await vi.runAllTimersAsync();
  await scan;
}

it('resumes the four remaining works as a new run and retires explicit uncollected pages without losing history',async()=>{
  const books = TokiStore.getBookmarks();
  for (const item of Object.values(books.webtoon)) {
    Object.assign(item,{lastScannedAt:Date.now(), latestEp:'13화', firstEpLink:item.url+'/one', lastReadEp:'2화',
      lastReadEpLink:item.url+'/two', lastReadAt:2000, nextEp:'3화', nextEpLink:item.url+'/three', paidEps:['14화']});
  }
  TokiStore.saveBookmarks(books);
  const original = TokiStore.getWork('webtoon','sample-1')!;
  const queue = Object.keys(books.webtoon).slice(0,4).map(id=>({category:'webtoon',id}));
  localStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
  localStorage.setItem(SCAN_TOTAL_KEY,'345');
  const events: ScanMessage[] = [];
  const unsubscribe = subscribeScan(msg=>events.push(msg));
  const fetch = vi.spyOn(globalThis,'fetch').mockImplementation(async path=>new Response(uncollected(String(path))));
  vi.advanceTimersByTime(1500);
  await run('auto');
  unsubscribe();
  expect(events[0]).toMatchObject({type:'PROGRESS',scanType:'auto',current:0,total:4});
  expect(events.at(-2)).toMatchObject({type:'PROGRESS',current:4,total:4});
  expect(events.at(-1)).toMatchObject({type:'DONE',totalKeys:4,count:0,uncollected:4,incomplete:false});
  expect(queued()).toBe(0);
  expect(localStorage.getItem(SCAN_TOTAL_KEY)).toBeNull();
  expect(localStorage.getItem(SCAN_ISSUE_KEY)).toBeNull();
  TokiStore.invalidateCache();
  const after = TokiStore.getWork('webtoon','sample-1')!;
  expect(after.lastScannedAt!).toBeGreaterThan(original.lastScannedAt!);
  expect(after).toEqual({...original,lastScannedAt:after.lastScannedAt});
  for (let i=0;i<3;i++) { vi.advanceTimersByTime(1500); await run('auto'); }
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(notices).toEqual([]);
  fetch.mockImplementation(async path=>good(String(path)));
  vi.advanceTimersByTime(86_400_000);
  await run('auto');
  expect(TokiStore.getWork('webtoon','sample-1')?.latestEp).toBe('406화');
});

it('requires the active, matching empty-list notice and prefers valid episodes over a stale notice',async()=>{
  vi.spyOn(globalThis,'fetch').mockImplementation(async input=>{
    const path = String(input);
    const html = uncollected(path);
    switch (path.split('-').at(-1)) {
      case '1': return new Response(html.replace('id="episodes"','id="comments"'));
      case '2': return new Response(html.replace('<main','<main hidden'));
      case '3': return new Response(uncollected('/webtoon/other'));
      case '4': return new Response(html.replace('아직 수집되지 않았습니다','유효하지 않습니다'));
      case '5': return new Response(html.replace('ep-section-count">','ep-section-count">총 47회차'));
      default: return new Response(html+`<a class="ep-row-v2-link" href="${path}/two"><strong>2화</strong></a>`);
    }
  });
  await run('force');
  expect(queued()).toBe(5);
  expect(TokiStore.getWork('webtoon','sample-6')?.latestEp).toBe('2화');
  expect(notices).toHaveLength(1);
  expect(notices[0]).toContain('미확인 5개');
});

it('isolates unknown HTTP 200 lists, backs off only those works and still checks newly due works',async()=>{
  let calls = 0;
  vi.spyOn(globalThis,'fetch').mockImplementation(async path=>++calls<=3 ? empty() : good(String(path)));
  await run();
  expect(calls).toBe(6);
  expect(queued()).toBe(3);
  expect(TokiScanner.isCoolingDown()).toBe(false);
  expect(TokiStore.getWork('webtoon','sample-1')?.lastScannedAt).toBeNull();
  expect(TokiStore.getWork('webtoon','sample-6')?.latestEp).toBe('406화');
  expect(notices.join(' ')).toContain('회차 목록');
  await run('auto');
  expect(calls).toBe(6);
  expect(queued()).toBe(3);
  const books = TokiStore.getBookmarks();
  books.webtoon.extra = seed({category:'webtoon',workId:'extra'},'새 작품',Date.now());
  TokiStore.saveBookmarks(books);
  await run('auto');
  expect(calls).toBe(7);
  expect(queued()).toBe(3);
  vi.advanceTimersByTime(15*60_000);
  await run('auto');
  expect(queued()).toBe(0);
  expect(calls).toBe(10);
});

it('allows a manual retry right after an automatic scan fails to parse',async()=>{
  const fetch = vi.spyOn(globalThis,'fetch').mockImplementation(async ()=>empty());
  await run('auto');
  expect(TokiScanner.isCoolingDown()).toBe(false);
  expect(queued()).toBe(6);
  fetch.mockImplementation(async path=>good(String(path)));
  await run('smart');
  expect(queued()).toBe(0);
  expect(notices.join(' ')).not.toContain('요청이 제한');
});

it.each(['network','timeout'] as const)('stops a broken connection without persisting a rate limit (%s)',async failure=>{
  const fetch = vi.spyOn(globalThis,'fetch').mockRejectedValue(failure==='network' ?
    new TypeError('Failed to fetch https://private.invalid/secret') : {name:'TimeoutError'});
  await run();
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(queued()).toBe(6);
  expect(TokiScanner.isCoolingDown()).toBe(false);
  expect(notices.join(' ')).toContain(failure==='network'?'연결':'시간 초과');
  expect(scanDiagnostics()).toContain('요청 3회');
  expect(localStorage.getItem(SCAN_ISSUE_KEY)).not.toMatch(/private|secret|비공개|sample-|https?:/);
  fetch.mockImplementation(async path=>good(String(path)));
  await run('force');
  expect(queued()).toBe(0);
});

it('does not misreport a local queue exception as a server response',async()=>{
  const fetch = vi.spyOn(globalThis,'fetch');
  const take = vi.spyOn(RequestBudget.prototype,'take').mockRejectedValue(new Error('internal detail'));
  await run();
  expect(fetch).not.toHaveBeenCalled();
  expect(queued()).toBe(6);
  expect(TokiScanner.isCoolingDown()).toBe(false);
  expect(scanDiagnostics()).toContain('스캔 처리 오류');
  expect(scanDiagnostics()).toContain('요청 0회');
  expect(scanDiagnostics()).not.toContain('internal detail');
  take.mockRestore();
  fetch.mockImplementation(async path=>good(String(path)));
  await run();
  expect(queued()).toBe(0);
});

it('keeps already parsed results and the exact remaining queue when a later response pauses the scan',async()=>{
  const books = TokiStore.getBookmarks();
  for (const item of Object.values(books.webtoon)) item.latestEp = '406화';
  TokiStore.saveBookmarks(books);
  let request = 0;
  vi.spyOn(globalThis,'fetch').mockImplementation(async path=>++request===3 ?
    new Response('',{status:429}) : good(String(path)));
  await run();
  expect(queued()).toBe(4);
  TokiStore.invalidateCache();
  expect(Object.values(TokiStore.getBookmarks().webtoon).filter(b=>b.lastScannedAt)).toHaveLength(2);
  expect(scanDiagnostics()).toContain('HTTP 429');
  expect(scanDiagnostics()).toContain('미확인 4개');
});

it('preserves a real site verification page without attributing it to HTTP 429',async()=>{
  vi.spyOn(globalThis,'fetch').mockImplementation(async()=>new Response('<title>Just a moment...</title>'));
  await run();
  expect(TokiScanner.isCoolingDown()).toBe(true);
  expect(scanDiagnostics()).toContain('사이트 확인 화면');
  expect(scanDiagnostics()).not.toContain('429');
});

it.each([[403,'접근'],[429,'요청'],[503,'서버']] as const)('keeps the status and deadline across tabs on HTTP %i',async(status,reason)=>{
  const fetch = vi.spyOn(globalThis,'fetch').mockImplementation(async()=>new Response('',{status,headers:{'Retry-After':'1200'}}));
  await run('auto');
  const until = Number(localStorage.getItem(SCAN_COOLDOWN_UNTIL_KEY));
  expect(until-Date.now()).toBe(1_200_000);
  vi.setSystemTime(until-61_000);
  const count = fetch.mock.calls.length;
  await run('force');
  expect(fetch).toHaveBeenCalledTimes(count);
  expect(Number(localStorage.getItem(SCAN_COOLDOWN_UNTIL_KEY))).toBe(until);
  expect(notices.at(-1)).toContain(String(status));
  expect(notices.at(-1)).toContain(reason);
  expect(notices.at(-1)).toContain('1분 1초');
  vi.setSystemTime(until);
  fetch.mockImplementation(async path=>good(String(path)));
  await run();
  expect(queued()).toBe(0);
});

it('reports an old wait without asserting a server limit or extending it',async()=>{
  const until = Date.now()+27500;
  localStorage.setItem(SCAN_COOLDOWN_UNTIL_KEY,String(until));
  const fetch = vi.spyOn(globalThis,'fetch').mockImplementation(async path=>good(String(path)));
  await run();
  expect(fetch).not.toHaveBeenCalled();
  expect(notices.at(-1)).toContain('이전 스캔');
  expect(notices.at(-1)).toContain('28초');
  expect(notices.at(-1)).not.toContain('요청이 제한');
  vi.setSystemTime(until);
  await run();
  expect(fetch).toHaveBeenCalledTimes(6);
});
