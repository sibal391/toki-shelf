import { render } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ID_BOOKMARKS_WRAPPER } from '@/library/domain/constants';
import { SCAN_COOLDOWN_UNTIL_KEY, SCAN_LEASE_KEY, SCAN_QUEUE_KEY, SECURITY_MODE_KEY } from '@/library/domain/storage-keys';
import { dispatchScanEvent } from '@/library/infra/event-bus';
import { TokiScanner } from '@/library/services/scanner';
import { seed } from '@/library/services/shelf-actions';
import { TokiPreferences } from '@/library/services/preferences';
import { TokiStore } from '@/library/services/store';
import { initScanSubscriber, renderFavoritesList } from '@/library/ui/favorites/dashboard';
import { scanUiSignal, toastsSignal } from '@/library/ui/state/ui-signals';
import { ensureOverlayHostMounted } from '@/library/ui/modals/OverlayHost';
import { TokiStorage } from '@/platform/storage';

function lease(ownerId: string, ttl = 30_000) {
  TokiStorage.setItem(SCAN_LEASE_KEY, JSON.stringify({ownerId, expiresAt: Date.now() + ttl}));
}

function progress(ownerId: string, current = 1) {
  dispatchScanEvent({type:'PROGRESS', ownerId, current, total:8}, false);
}

function done(ownerId: string) {
  dispatchScanEvent({type:'DONE', ownerId, scanType:'auto', totalKeys:8}, false);
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  TokiStore.invalidateCache();
  scanUiSignal.value = {phase:'idle', label:'스캔'};
  toastsSignal.value = [];
  initScanSubscriber();
});

afterEach(() => {
  TokiStorage.removeItem(SCAN_LEASE_KEY);
  window.dispatchEvent(new Event('pageshow'));
  const root = document.getElementById(ID_BOOKMARKS_WRAPPER)?.shadowRoot;
  if (root) render(null, root);
  document.body.replaceChildren();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('re-enables the real scan button when a remote tab disappears without DONE', async () => {
  document.body.innerHTML = '<main class="container"></main>';
  renderFavoritesList();
  const button = document.getElementById(ID_BOOKMARKS_WRAPPER)!.shadowRoot!
    .querySelector<HTMLButtonElement>('#checkUpdatesBtn')!;
  lease('other');
  progress('other');
  await vi.advanceTimersByTimeAsync(29_999);
  expect(button.disabled).toBe(true);
  expect(TokiStore.state.isScanning).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(button.disabled).toBe(false);
  const acquire = vi.spyOn(TokiStorage, 'tryAcquireLease');
  button.click();
  await vi.advanceTimersByTimeAsync(1);
  expect(acquire).toHaveReturnedWith(true);
  expect(TokiStorage.getItem(SCAN_LEASE_KEY)).toBeNull();
});

it('counts down a previous hold, leaves its deadline unchanged when clicked and restores both buttons',async()=>{
  document.body.innerHTML = '<main class="container"></main>';
  const until = Date.now()+3000;
  TokiStorage.setItem(SCAN_COOLDOWN_UNTIL_KEY,String(until));
  renderFavoritesList();
  const root = document.getElementById(ID_BOOKMARKS_WRAPPER)!.shadowRoot!;
  const scan = root.querySelector<HTMLButtonElement>('#checkUpdatesBtn')!;
  const force = root.querySelector<HTMLButtonElement>('.toki-scan-force-btn')!;
  expect(scan.textContent).toContain('대기 0:03');
  expect(scan.title).toContain('이전 스캔');
  const request = vi.spyOn(globalThis,'fetch');
  scan.click();
  force.click();
  await vi.advanceTimersByTimeAsync(1500);
  expect(scan.textContent).toContain('대기 0:02');
  expect(request).not.toHaveBeenCalled();
  expect(TokiStorage.getItem(SCAN_COOLDOWN_UNTIL_KEY)).toBe(String(until));
  await vi.advanceTimersByTimeAsync(1700);
  expect(scan.textContent).toBe('스캔');
  expect(scan.disabled || force.disabled).toBe(false);
});

it('honors lease renewal without more progress and resumes automatic scanning at expiry', async () => {
  lease('other');
  progress('other');
  vi.advanceTimersByTime(20_000);
  lease('other');
  vi.advanceTimersByTime(10_000);
  expect(scanUiSignal.value.phase).toBe('scanning');
  const acquire = vi.spyOn(TokiStorage, 'tryAcquireLease');
  await TokiScanner.runBackgroundScan('auto');
  expect(acquire).toHaveReturnedWith(false);
  vi.advanceTimersByTime(20_000);
  expect(scanUiSignal.value.phase).toBe('idle');
  await TokiScanner.runBackgroundScan('auto');
  expect(acquire).toHaveReturnedWith(true);
  expect(vi.getTimerCount()).toBe(0);
});

it('ignores stale events, clears expiry timers on DONE and relies on the store for bookmark updates', () => {
  const read = vi.spyOn(TokiStore, 'getBookmarks');
  progress('old');
  expect(scanUiSignal.value.phase).toBe('idle');
  lease('old');
  progress('old');
  lease('new');
  progress('new', 4);
  done('old');
  progress('old', 2);
  expect(scanUiSignal.value).toMatchObject({phase:'scanning', current:4});
  TokiStorage.removeItem(SCAN_LEASE_KEY);
  done('new');
  expect(scanUiSignal.value.phase).toBe('idle');
  expect(toastsSignal.value).toHaveLength(0);
  expect(read).not.toHaveBeenCalled();
  vi.advanceTimersByTime(3000);
  expect(scanUiSignal.value.phase).toBe('idle');
  expect(vi.getTimerCount()).toBe(0);
});

it('never lets a late remote DONE unlock a local scan in progress', async () => {
  const shelf = TokiStore.getBookmarks();
  shelf.manhwa.local = {...seed({category:'manhwa',workId:'local'},'검사',Date.now()),latestEp:'1화'};
  TokiStore.saveBookmarks(shelf);
  const response = Promise.withResolvers<Response>();
  const request = vi.spyOn(globalThis,'fetch').mockReturnValue(response.promise);
  const scan = TokiScanner.runBackgroundScan('auto');
  await vi.advanceTimersByTimeAsync(0);
  expect(request).toHaveBeenCalledTimes(1);
  expect(TokiStore.state.isScanning).toBe(true);
  expect(scanUiSignal.value).toMatchObject({phase:'scanning',label:'자동 확인 (0/1)'});
  done('other');
  expect(TokiStore.state.isScanning).toBe(true);
  expect(scanUiSignal.value.phase).toBe('scanning');
  response.resolve(new Response('<a class="ep-row-v2-link" href="/manhwa/local/e1"><strong>1화</strong></a>'));
  await scan;
  expect(TokiStore.state.isScanning).toBe(false);
  expect(scanUiSignal.value.phase).toBe('idle');
  expect(toastsSignal.value).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(0);
});

it('discards stale keys without announcing a scan of deleted works',async()=>{
  TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify([{category:'manhwa',id:'removed'}]));
  const request = vi.spyOn(globalThis,'fetch');
  const readings: string[] = [];
  const stop = scanUiSignal.subscribe(state=>readings.push(state.phase));
  await TokiScanner.runBackgroundScan('auto');
  stop();
  expect(request).not.toHaveBeenCalled();
  expect(readings).not.toContain('scanning');
  expect(toastsSignal.value).toEqual([]);
  expect(TokiStorage.getItem(SCAN_QUEUE_KEY)).toBeNull();
});

it.each(['smart','force'] as const)('shows a single lower toast and immediately unlocks both controls after a clean %s scan', async mode=>{
  history.replaceState(null,'','/favorites');
  document.body.innerHTML = '<main class="container"></main>';
  const books = TokiStore.getBookmarks();
  books.manhwa.a = {...seed({category:'manhwa',workId:'a'},'검사',1000),latestEp:'1화'};
  TokiStore.saveBookmarks(books);
  TokiPreferences.setAutoScanNotice(false);
  ensureOverlayHostMounted();
  renderFavoritesList();
  const root = document.getElementById(ID_BOOKMARKS_WRAPPER)!.shadowRoot!;
  const smart = root.querySelector<HTMLButtonElement>('#checkUpdatesBtn')!;
  const force = root.querySelector<HTMLButtonElement>('.toki-scan-force-btn')!;
  const fetch = vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response(
    '<a class="ep-row-v2-link" href="/manhwa/a/e1"><strong>1화</strong></a>'));
  (mode === 'smart' ? smart : force).click();
  await vi.advanceTimersByTimeAsync(30);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(smart.textContent).toBe('스캔');
  expect(smart.disabled || force.disabled).toBe(false);
  const overlay = document.getElementById('toki-overlay-host')!.shadowRoot!;
  expect(overlay.querySelectorAll('.toki-toast-container .toki-toast')).toHaveLength(1);
  expect(overlay.querySelector('.toki-toast')?.textContent).toBe(
    (mode==='smart'?'스마트':'전체')+' 스캔 완료 · 1개 확인 · 새 회차 없음');
  await vi.advanceTimersByTimeAsync(5000);
  expect(overlay.querySelector('.toki-toast')).toBeNull();
});

it('separates site-uncollected works, incomplete runs and automatic update preferences',()=>{
  dispatchScanEvent({type:'DONE',scanType:'force',totalKeys:345,uncollected:4});
  expect(toastsSignal.value[0].message).toBe('전체 스캔 완료 · 341개 확인 · 새 회차 없음 · 사이트 미수집 4개');
  toastsSignal.value = [];
  dispatchScanEvent({type:'DONE',scanType:'smart',totalKeys:2,incomplete:true});
  dispatchScanEvent({type:'DONE',scanType:'auto',totalKeys:4,uncollected:4});
  TokiPreferences.setAutoScanNotice(false);
  dispatchScanEvent({type:'DONE',scanType:'auto',totalKeys:8,count:2});
  expect(toastsSignal.value).toHaveLength(0);
  TokiPreferences.setAutoScanNotice(true);
  dispatchScanEvent({type:'DONE',scanType:'auto',totalKeys:8,count:2,recovered:1});
  expect(toastsSignal.value[0].message).toContain('2개 작품에 새 회차 · 주소 복구 1개');
  dispatchScanEvent({type:'DONE',scanType:'smart',totalKeys:0});
  expect(toastsSignal.value.at(-1)?.message).toContain('확인할 작품이 없어요');
});

it('rechecks suspended tabs on pageshow without bypassing cooldown or security mode', async () => {
  lease('other');
  progress('other');
  vi.setSystemTime(Date.now() + 31_000);
  window.dispatchEvent(new Event('pageshow'));
  expect(scanUiSignal.value.phase).toBe('idle');
  expect(vi.getTimerCount()).toBe(0);
  const acquire = vi.spyOn(TokiStorage, 'tryAcquireLease');
  TokiStorage.setItem(SCAN_COOLDOWN_UNTIL_KEY, String(Date.now()+1000));
  await TokiScanner.runBackgroundScan('auto');
  vi.advanceTimersByTime(1000);
  TokiStorage.setItem(SECURITY_MODE_KEY, 'true');
  await TokiScanner.runBackgroundScan('auto');
  expect(acquire).not.toHaveBeenCalled();
});
