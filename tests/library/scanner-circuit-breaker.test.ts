import { BURST, REQUEST_INTERVAL, renewalProbability, retryDelay, scanPriority } from '@/library/services/scan-policy';
import { SCAN_LEASE_KEY, STORAGE_KEY } from '@/library/domain/storage-keys';
import { TokiStorage } from '@/platform/storage';
import { TokiGist } from '@/library/services/gist-sync';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokiStore } from '@/library/services/store';
import { TokiScanner } from '@/library/services/scanner';
import { SCAN_COOLDOWN_UNTIL_KEY, SCAN_QUEUE_KEY } from '@/library/domain/storage-keys';
import type { RuntimeBookmark } from '@/library/domain/bookmark';

function makeWork(id: string): RuntimeBookmark {
  return {
    id,
    title: `작품 ${id}`,
    author: '',
    genres: '',
    url: `/manhwa/${id}`,
    thumb: '',
    status: 'ongoing',
    firstEpLink: `/manhwa/${id}/ep1`,
    latestEp: '1화',
    lastReadEp: '1화',
    lastReadEpLink: `/manhwa/${id}/ep1`,
    lastReadAt: 1000,
    nextEp: null,
    nextEpLink: null,
    addedAt: 1000,
    latestUpdatedAt: 1000,
    exactUpdatedAt: 1000,
    parsedUpdatedAt: 1000,
    lastScannedAt: null,
    paidEps: [],
    paidToFreeTransitionAt: 0,
    isMissing: false
  };
}

describe('Scanner WAF Circuit Breaker', () => {
  beforeEach(() => {
    localStorage.clear();
    TokiStore.invalidateCache();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('trips circuit breaker immediately on 403/Cloudflare block and preserves remaining queue', async () => {
    const manhwa: Record<string, RuntimeBookmark> = {};
    for (let i = 1; i <= 12; i++) {
      manhwa[`w${i}`] = makeWork(`w${i}`);
    }
    TokiStore.saveBookmarks({ manhwa, webtoon: {}, novel: {}, anime: {} });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response('<html><head><title>Just a moment...</title></head><body>Ray ID: 123</body></html>', {
        status: 403
      })
    );

    await TokiScanner.runBackgroundScan('auto');

    // Should stop after initial worker wave instead of hammering all 12 items
    expect(fetchSpy.mock.calls.length).toBeLessThanOrEqual(5);
    expect(TokiScanner.isCoolingDown()).toBe(true);
    expect(Number(localStorage.getItem(SCAN_COOLDOWN_UNTIL_KEY))).toBeGreaterThan(Date.now());

    const remainingQueue = JSON.parse(localStorage.getItem(SCAN_QUEUE_KEY) || '[]') as unknown[];
    expect(remainingQueue.length).toBeGreaterThanOrEqual(8);
  });

  const populate = (n: number) => {
    const manhwa: Record<string,RuntimeBookmark> = {};
    for (let i=1; i<=n; i++) manhwa['w' + i] = makeWork('w' + i);
    TokiStore.saveBookmarks({ manhwa, webtoon:{}, novel:{}, anime:{} });
  };
  const result = (id: string, ep = 1) => new Response('<h1 class="hero-v2-title">책</h1>' +
    '<a class="ep-row-v2-link" href="/manhwa/' + id + '/ep' + ep + '"><strong>' + ep + '화</strong></a>');

  it('honours Retry-After, stops queued work and preserves in-flight and waiting keys', async () => {
    populate(11);
    const start = Date.now();
    const fetch = vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response('later',{status:429,headers:{'Retry-After':'1800'}}));
    await TokiScanner.runBackgroundScan('force');
    expect(fetch.mock.calls.length).toBeLessThanOrEqual(BURST);
    expect(Number(localStorage.getItem(SCAN_COOLDOWN_UNTIL_KEY))).toBeGreaterThanOrEqual(start+1_800_000);
    expect(JSON.parse(localStorage.getItem(SCAN_QUEUE_KEY)!)).toHaveLength(11);
    expect(retryDelay(new Date(51000).toUTCString(),1000)).toBe(50000);
  });

  it('applies the same HTTP budget to pagers and stops on a blocked later page', async () => {
    populate(1);
    const fetch = vi.spyOn(globalThis,'fetch')
      .mockResolvedValueOnce(new Response('<div class="episode-pager"><a href="?epage=2" class="pager-num">2</a></div>'))
      .mockResolvedValueOnce(new Response('',{status:429}));
    await TokiScanner.runBackgroundScan('force');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(TokiScanner.isCoolingDown()).toBe(true);
    expect(JSON.parse(localStorage.getItem(SCAN_QUEUE_KEY)!)).toHaveLength(1);
  });

  it('ramps up from two requests on a small healthy scan and batches storage writes', async () => {
    vi.useFakeTimers();
    const n = 24;
    populate(n);
    let active = 0, peak = 0;
    const starts: number[] = [];
    const writes = vi.spyOn(TokiStorage,'setItem');
    const fetch = vi.spyOn(globalThis,'fetch').mockImplementation(async path => {
      starts.push(performance.now());
      peak = Math.max(peak,++active);
      await new Promise(resolve => setTimeout(resolve,850));
      active--;
      return result(String(path).split('/')[2]);
    });
    const run = TokiScanner.runBackgroundScan('force');
    await vi.runAllTimersAsync();
    await run;
    expect(fetch).toHaveBeenCalledTimes(n);
    expect(starts.filter(time=>time<850)).toHaveLength(2);
    expect(peak).toBe(10);
    for (const [i, start] of starts.entries()) expect(i+1).toBeLessThanOrEqual(BURST + Math.floor(start/REQUEST_INTERVAL));
    expect(localStorage.getItem(SCAN_QUEUE_KEY)).toBeNull();
    const commits = writes.mock.calls.filter(c => c[0] === STORAGE_KEY).length;
    expect(commits).toBeLessThan(n/2);
    const oldDuration = 7150; // Recorded 2.2.0 result with the same 24 responses.
    const newDuration = starts.at(-1)! + 850;
    expect(newDuration).toBeLessThan(oldDuration);
    console.log('Local scan ·', n, 'requests · 2.2.0',oldDuration,'ms · current',newDuration,'ms ·',commits,'library writes');
  });

  it('retains a concurrent reset, drops a deleted key and de-duplicates a persisted queue', async () => {
    populate(2);
    const q = [{category:'manhwa',id:'w1'},{category:'manhwa',id:'w2'}];
    localStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify([...q,...q]));
    const pending = Promise.withResolvers<void>();
    const fetch = vi.spyOn(globalThis,'fetch').mockImplementation(async path => {
      await pending.promise;
      return result(String(path).split('/')[2],2);
    });
    const scan = TokiScanner.runBackgroundScan('auto');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const marks = TokiStore.getBookmarks();
    delete marks.manhwa.w1;
    Object.assign(marks.manhwa.w2, {lastReadEp:null,lastReadEpLink:null,lastReadAt:null});
    TokiStore.saveBookmarks(marks);
    pending.resolve();
    await scan;
    expect(TokiStore.getWork('manhwa','w1')).toBeUndefined();
    expect(TokiStore.getWork('manhwa','w2')).toMatchObject({latestEp:'2화',lastReadEp:null,lastReadAt:null});
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each(['security','lease'])('drops late results if %s changes', async reason => {
    populate(1);
    vi.spyOn(globalThis,'fetch').mockImplementation(async () => {
      if (reason === 'security') TokiGist.setSecurityMode(true);
      else localStorage.setItem(SCAN_LEASE_KEY, JSON.stringify({ownerId:'other',expiresAt:Date.now()+50000}));
      return result('w1',2);
    });
    await TokiScanner.runBackgroundScan('force');
    expect(TokiStore.getWork('manhwa','w1')!.latestEp).toBe('1화');
    expect(JSON.parse(localStorage.getItem(SCAN_QUEUE_KEY)!)).toHaveLength(1);
  });

  it('stops on three consecutive server errors and never stores an empty result', async () => {
    vi.useFakeTimers();
    populate(8);
    const spy = vi.spyOn(globalThis,'fetch').mockImplementation(async () => new Response('',{status:503}));
    const scan = TokiScanner.runBackgroundScan('force');
    await vi.runAllTimersAsync();
    await scan;
    expect(spy.mock.calls.length).toBe(3);
    expect(TokiScanner.isCoolingDown()).toBe(true);
    expect(JSON.parse(localStorage.getItem(SCAN_QUEUE_KEY)!)).toHaveLength(8);
  });

  it('prioritizes overdue work and keeps the experimental renewal score bounded', () => {
    const now = Date.now();
    const regular = {...makeWork('a'), lastScannedAt:now-86_400_000, exactUpdatedAt:now-7*86_400_000};
    const overdue = {...makeWork('b'),lastReadEp:null,lastScannedAt:now-8*86_400_000};
    expect(scanPriority(overdue,now)).toBeGreaterThan(scanPriority(regular,now));
    expect(renewalProbability(7,1,7,3)).toBeGreaterThan(renewalProbability(2,1,7,3));
    expect(renewalProbability(10,0,7,3)).toBe(0);
    expect(renewalProbability(70,7,7,3)).toBeLessThanOrEqual(1);
  });
});
