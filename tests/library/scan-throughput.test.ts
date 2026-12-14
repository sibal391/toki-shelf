import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TokiStore } from '@/library/services/store';
import { subscribeScan, TokiScanner } from '@/library/services/scanner';
import { seed } from '@/library/services/shelf-actions';
import { SCAN_QUEUE_KEY, STORAGE_KEY } from '@/library/domain/storage-keys';
import { TokiStorage } from '@/platform/storage';
import { MAX_WORKERS, REQUEST_INTERVAL, BURST, RequestBudget } from '@/library/services/scan-policy';
import { bindStoreToSignals, bookmarksSignal, syncSignalsFromStorage } from '@/library/ui/state/ui-signals';

beforeEach(() => {
  localStorage.clear();
  TokiStore.invalidateCache();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function populate(size: number) {
  const marks = TokiStore.getBookmarks();
  for (let i=0; i<size; i++) {
    const id = String(i);
    const work = seed({category:'manhwa',workId:id}, '테스트 '+id, 1000);
    marks.manhwa[id] = {...work, latestEp:'1화', firstEpLink:work.url+'/first'};
  }
  TokiStore.saveBookmarks(marks);
}

const row = (path:string, id:string, label:string) =>
  `<a class="ep-row-v2-link" href="${path}/${id}"><strong>${label}</strong></a>`;

// Time to headers and time to consume HTML are distinct. Use the real queue,
// DOM parser, storage and progress logic, but never send a request to the site.
it.each([350,1000])('scans %i works with 850 ms responses', async size => {
  populate(size);
  bindStoreToSignals();
  syncSignalsFromStorage();
  const cards = bookmarksSignal.value;
  const progress: number[] = [];
  const unsubscribe = subscribeScan(msg => { if (msg.type === 'PROGRESS') progress.push(msg.current!); });
  const calls = new Set<string>();
  let peak = 0, active = 0, writes = 0;
  const save = TokiStorage.setItem;
  vi.spyOn(TokiStorage,'setItem').mockImplementation((key,value)=>{
    if (key === STORAGE_KEY) writes++;
    save(key,value);
  });
  const wait = (ms:number) => new Promise(resolve=>setTimeout(resolve,ms));
  const fetch = vi.spyOn(globalThis,'fetch').mockImplementation(async input=>{
    const path = String(input);
    calls.add(path);
    peak = Math.max(peak,++active);
    await wait(250);
    const response = new Response(row(path,'first','1화'));
    const text = response.text.bind(response);
    response.text = async () => {
      await wait(600);
      active--;
      return text();
    };
    return response;
  });
  const start = performance.now();
  const scan = TokiScanner.runBackgroundScan('force');
  await vi.runAllTimersAsync();
  await scan;
  unsubscribe();
  const elapsed = performance.now()-start;
  console.log('Local scan', {size,ms:elapsed,peak,writes,requests:fetch.mock.calls.length});
  expect(fetch).toHaveBeenCalledTimes(size);
  expect(calls.size).toBe(size);
  expect(progress.at(-1)).toBe(size);
  expect(progress.length).toBeGreaterThan(writes);
  expect(progress).toEqual(progress.toSorted((a,b)=>a-b));
  expect(bookmarksSignal.value === cards).toBe(true);
  expect(localStorage.getItem(SCAN_QUEUE_KEY)).toBeNull();
  TokiStore.invalidateCache();
  expect(Object.values(TokiStore.getBookmarks().manhwa).filter(item=>item.lastScannedAt)).toHaveLength(size);
  expect(peak).toBe(15);
  expect(elapsed).toBeLessThan(size * 70 + 3000);
  expect(writes).toBeLessThanOrEqual(Math.ceil(size / 15));
}, 30000);

it('stops paging only when the first link and reading destination are accounted for', async () => {
  populate(3);
  const marks = TokiStore.getBookmarks();
  marks.manhwa[0].firstEpLink = null;
  for (const id of [1,2]) {
    Object.assign(marks.manhwa[id], {lastReadEp:'1화', lastReadEpLink:'/manhwa/'+id+'/first'});
  }
  Object.assign(marks.manhwa[1],{nextEp:'다음화',nextEpLink:'/manhwa/1/second'});
  TokiStore.saveBookmarks(marks);
  const requested: string[] = [];
  vi.spyOn(globalThis,'fetch').mockImplementation(async input=>{
    const path = String(input);
    requested.push(path);
    if (path.includes('?')) return new Response(row(path.split('?')[0],'first','1화'));
    const first = path.endsWith('0') ? '<a class="cta-ghost" href="'+path+'/first">첫화</a>' : '';
    return new Response(first + row(path,'second','2화') +
      '<div class="episode-pager"><a class="pager-num" href="?epage=2">2</a></div>');
  });
  const scan = TokiScanner.runBackgroundScan('smart');
  await vi.runAllTimersAsync();
  await scan;
  expect(requested.filter(path=>path.includes('?'))).toEqual(['/manhwa/2?epage=2']);
  const saved = TokiStore.getBookmarks().manhwa;
  for (const [id, item] of Object.entries(saved)) {
    expect(item.firstEpLink).toBe('/manhwa/'+id+'/first');
    expect(item.latestEp).toBe('2화');
    if (id !== '0') expect(item.nextEpLink).toBe('/manhwa/'+id+'/second');
  }
});

it('paces fast responses and holds the initial concurrency through the response body', async()=>{
  populate(80);
  const starts: number[] = [];
  vi.spyOn(globalThis,'fetch').mockImplementation(async input=>{
    starts.push(performance.now());
    const response = new Response();
    response.text = async () => {
      if (starts.length <= BURST) await new Promise(r=>setTimeout(r,700));
      return row(String(input),'first','1화');
    };
    return response;
  });
  const scan = TokiScanner.runBackgroundScan('force');
  await vi.advanceTimersByTimeAsync(699);
  expect(starts).toHaveLength(BURST);
  await vi.runAllTimersAsync();
  await scan;
  expect(starts).toHaveLength(80);
  for (let i=0;i<starts.length;i++) {
    for (let j=i+BURST;j<starts.length;j++) {
      if (j-i+1 > BURST + Math.floor((starts[j]-starts[i])/REQUEST_INTERVAL)) throw Error('request burst');
    }
  }
});

it.each([false,true])('backs off after errors or a slow response and cancels queued starts (slow=%s)', async slow=>{
  const controller = new AbortController();
  const budget = new RequestBudget(controller.signal);
  await budget.take();
  await budget.take();
  budget.release(slow,slow ? 4500 : 100);
  const started = vi.fn();
  const next = budget.take().then(started);
  await vi.advanceTimersByTimeAsync(500);
  expect(started).not.toHaveBeenCalled();
  budget.release(true,100);
  await next;
  const pending = Array.from({length:MAX_WORKERS},()=>budget.take());
  controller.abort();
  const results = await Promise.allSettled(pending);
  expect(results.every(r=>r.status==='rejected')).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it('stops a busy scan on 429, then resumes only uncommitted works after the cooldown', async()=>{
  populate(120);
  const before = Date.now();
  const calls: string[] = [];
  let stopped = false;
  vi.spyOn(globalThis,'fetch').mockImplementation(async input=>{
    const path = String(input);
    calls.push(path);
    const n = calls.length;
    await new Promise(r=>setTimeout(r,850));
    if (!stopped && n===55) {
      stopped = true;
      return new Response('',{status:429,headers:{'Retry-After':'1200'}});
    }
    return new Response(row(path,'first','1화'));
  });
  const run = TokiScanner.runBackgroundScan('force');
  await vi.runAllTimersAsync();
  await run;
  expect(stopped).toBe(true);
  expect(calls.length).toBeLessThanOrEqual(54+MAX_WORKERS);
  const pending = JSON.parse(localStorage.getItem(SCAN_QUEUE_KEY)!) as Array<{id:string}>;
  const committed = Object.values(TokiStore.getBookmarks().manhwa).filter(item=>item.lastScannedAt);
  expect(committed.length).toBeGreaterThan(0);
  expect(pending.length + committed.length).toBe(120);
  calls.length=0;
  vi.setSystemTime(before + 1199_000);
  await TokiScanner.runBackgroundScan('auto');
  expect(calls).toHaveLength(0);
  vi.setSystemTime(before + 1250_000);
  const resume = TokiScanner.runBackgroundScan('auto');
  await vi.runAllTimersAsync();
  await resume;
  expect(calls.toSorted()).toEqual(pending.map(item=>'/manhwa/'+item.id).sort());
  expect(localStorage.getItem(SCAN_QUEUE_KEY)).toBeNull();
});
