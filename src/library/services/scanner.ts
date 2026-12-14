import { MAX_WORKERS, RequestBudget, retryDelay } from './scan-policy';
import { deferListFailure, planScan, type ScanWork } from './scan-plan';
import { updateAttention, type AttentionItem } from './attention';
import { describeIssue, saveScanIncident, scanDeadline, scanSummary, scanWait, type ScanCause, type ScanIssue } from './scan-status';
import { parseRoute } from '@/site/route';
import { restricted, siteRequest } from '@/platform/network';
import { TokiStorage } from '@/platform/storage';
import { dispatchScanEvent, emitNotice, subscribeScanEvent } from '../infra/event-bus';
import { fetchAndParseSeriesPage, readPage, searchSeriesOnSite, SitePausedError, type RequestPage } from '../infra/site-crawler';
import { recoveredBookmark } from './recovery';
import { TokiStore } from './store';
import { TokiGist } from './gist-sync';
import {
  applySeriesSnapshotToBookmark,
  findEpisodeIndex,
  findUnambiguousRecoveryMatch,
  type SeriesPageSnapshot,
  getCleanTitle
} from '../parsers/series';
import {
  SCAN_COOLDOWN_UNTIL_KEY,
  SCAN_LEASE_KEY,
  SCAN_QUEUE_KEY,
  SCAN_TOTAL_KEY
} from '../domain/storage-keys';
import type { RuntimeBookmark } from '../domain/bookmark';
import type { ScanMessage, ScanMode } from '../domain/sync';

export { dispatchScanEvent as dispatchSync };
export type { ScanMessage };

const SITE_COOLDOWN_MS = 10 * 60 * 1000;
const SERVER_REST_MS = 60_000;
const SCAN_LEASE_TTL_MS = 30_000;
type Patch = { key: ScanWork; base: RuntimeBookmark; snapshot: SeriesPageSnapshot | 'uncollected' | null; replacement?: string };

class ScanFailure extends Error {
  constructor(readonly cause: ScanCause, readonly status?: number) {
    super(cause);
  }
}

// Broadcast progress only describes the other tab. The GM lease determines how
// long that description remains useful if the tab goes away before sending DONE.
export function subscribeScan(listener: (msg: ScanMessage) => void, onExpired?: () => void): () => void {
  let remoteOwner: string | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  function clearRemote() {
    clearTimeout(deadline);
    remoteOwner = undefined;
  }
  function schedule(expiresAt: number) {
    clearTimeout(deadline);
    deadline = setTimeout(recheck, Math.min(SCAN_LEASE_TTL_MS, expiresAt - Date.now()));
  }
  function recheck() {
    if (!remoteOwner) return;
    const lease = TokiStorage.getActiveLease(SCAN_LEASE_KEY);
    if (lease?.ownerId === remoteOwner) return schedule(lease.expiresAt);
    clearRemote();
    onExpired?.();
  }
  const unsubscribe = subscribeScanEvent((msg, remote) => {
    if (remote) {
      if (TokiStore.state.isScanning) return;
      const lease = TokiStorage.getActiveLease(SCAN_LEASE_KEY);
      if (msg.type === 'PROGRESS') {
        if (!lease || lease.ownerId === TokiStorage.tabId || (msg.ownerId && msg.ownerId !== lease.ownerId)) return;
        remoteOwner = lease.ownerId;
        schedule(lease.expiresAt);
      } else {
        // DONE can arrive after its sender released the lease, or after another tab took it.
        if (!remoteOwner || (msg.ownerId && msg.ownerId !== remoteOwner) || (lease && lease.ownerId !== remoteOwner)) return;
        clearRemote();
      }
    } else clearRemote();
    listener(msg);
  });
  window.addEventListener('pageshow', recheck);
  document.addEventListener('visibilitychange', recheck);
  return () => {
    unsubscribe();
    clearRemote();
    window.removeEventListener('pageshow', recheck);
    document.removeEventListener('visibilitychange', recheck);
  };
}

export const TokiScanner = {
  isCoolingDown: () => scanDeadline() > 0,

  runBackgroundScan: async function (scanType: ScanMode = 'auto', selection?: readonly AttentionItem[]): Promise<void> {
    if (restricted()) {
      if (scanType !== 'auto') emitNotice('보안 모드에서는 새 회차 확인을 쉬어요.');
      return;
    }
    const wait = scanWait();
    if (wait) {
      if (scanType !== 'auto') emitNotice(wait.message);
      return;
    }

    if (TokiStore.state.isScanning) {
      if (scanType !== 'auto') emitNotice('이미 스캔 중입니다.', 'error');
      return;
    }

    if (!TokiStorage.tryAcquireLease(SCAN_LEASE_KEY, SCAN_LEASE_TTL_MS)) {
      if (scanType !== 'auto') emitNotice('다른 탭에서 이미 스캔 중입니다.', 'error');
      return;
    }

    TokiStore.state.isScanning = true;
    try {
      if (!navigator.locks) await scan(scanType, selection);
      else await navigator.locks.request('toki_bg_scan_lock', { ifAvailable: true }, async lock => {
        if (lock) await scan(scanType, selection);
        else if (scanType !== 'auto') emitNotice('다른 탭에서 이미 스캔 중입니다.', 'error');
      });
    } catch {
      emitNotice('스캔을 마치지 못했어요. 남은 작품은 다시 확인할 수 있어요.', 'error');
      dispatchScanEvent({type:'DONE', count:0, scanType, incomplete:true});
    } finally {
      TokiStorage.releaseLease(SCAN_LEASE_KEY);
      TokiStore.state.isScanning = false;
    }
  }
};

async function scan(scanType: ScanMode, selection?: readonly AttentionItem[]) {
  let savedQueue = TokiStorage.getItem(SCAN_QUEUE_KEY);
  const {queue, deferred} = planScan(scanType, TokiStore.getBookmarks(), savedQueue, Date.now(), selection);
  const totalKeys = queue.length;
  const remaining = new Set(queue); // Includes all dispatched, uncommitted work.
  const persist = () => {
    if (!TokiStorage.ownsLease(SCAN_LEASE_KEY)) return;
    const next = remaining.size || deferred.length ? JSON.stringify([...remaining, ...deferred]) : null;
    if (next === savedQueue) return;
    if (next) TokiStorage.setItem(SCAN_QUEUE_KEY, next);
    else TokiStorage.removeItem(SCAN_QUEUE_KEY);
    savedQueue = next;
  };
  // Older versions persisted the size of an unrelated, already finished run.
  if (TokiStorage.getItem(SCAN_TOTAL_KEY) !== null) TokiStorage.removeItem(SCAN_TOTAL_KEY);
  persist();
  if (!totalKeys) {
    if (scanType !== 'auto') dispatchScanEvent({type:'DONE', scanType, totalKeys, count:0,selected:!!selection});
    return;
  }
  const pending: Patch[] = [];
  const observations = new Map<RuntimeBookmark, 'failed' | 'uncollected' | null>();
  const batchSize = Math.min(48, Math.max(6, Math.ceil(totalKeys / 12)));
  const flushInterval = totalKeys >= 100 ? 2000 : 1000;
  const abort = new AbortController();
  const budget = new RequestBudget(abort.signal);
  let count = 0, recovered = 0, uncollected = 0, missing = 0;
  let cursor = 0, requests = 0, inspected = 0, reported = -1;
  let serverErrors = 0, connectionErrors = 0, failures = 0;
  let issue: ScanIssue | undefined;
  let until = 0;
  let lastCommit = performance.now();
  let lastProgress = lastCommit;
  let renewAt = Date.now() + 8000;

  // Attempts in this run drive the progress bar. The durable queue separately
  // tracks uncommitted results, failed lists and work deferred to a later run.
  const reportProgress = () => {
    if (reported === inspected) return;
    reported = inspected;
    lastProgress = performance.now();
    dispatchScanEvent({type:'PROGRESS', scanType, current:inspected, total:totalKeys});
  };

  const canCommit = () => !restricted() && TokiStorage.ownsLease(SCAN_LEASE_KEY);
  const live = () => !abort.signal.aborted && canCommit();
  const check = () => {
    if (!live() || TokiScanner.isCoolingDown()) {
      abort.abort();
      throw new SitePausedError();
    }
  };
  // Stopping this run and placing a durable hold on all tabs are separate decisions.
  const stop = (reason: ScanIssue, delay = 0) => {
    if (abort.signal.aborted) return;
    issue = reason;
    if (delay > 0) {
      until = Math.max(scanDeadline(), Date.now() + delay);
      TokiStorage.setItem(SCAN_COOLDOWN_UNTIL_KEY, String(until));
    }
    abort.abort();
  };
  const request: RequestPage = async (path, init) => {
    check();
    await budget.take();
    const start = performance.now();
    let success = false;
    try {
      check();
      // check() still checks ownership on each request. Renew with enough
      // headroom for the 18s request timeout without a GM write on every start.
      if (Date.now() >= renewAt) {
        if (!TokiStorage.renewLease(SCAN_LEASE_KEY, SCAN_LEASE_TTL_MS)) {
          abort.abort();
          throw new Error('스캔 소유권 만료');
        }
        renewAt = Date.now() + 8000;
      }
      const timeout = AbortSignal.timeout(18_000);
      const signal = AbortSignal.any([abort.signal, timeout]);
      const connectionIssue = (err: unknown) => {
        // DOM exceptions from the browser can belong to a different JavaScript realm.
        const timedOut = timeout.aborted || (err !== null && typeof err === 'object' &&
          'name' in err && err.name === 'TimeoutError');
        return new ScanFailure(timedOut ? 'timeout' : 'network');
      };
      requests++;
      const response = await siteRequest(path, {...init, signal}).catch(err => { throw connectionIssue(err); });
      check();
      const {status} = response;
      if (status === 403 || status === 429 || (status === 503 && response.headers.has('Retry-After'))) {
        const cause = status === 403 ? 'access' : status === 429 ? 'rate' : 'server';
        stop({cause,status}, Math.max(SITE_COOLDOWN_MS, retryDelay(response.headers.get('Retry-After'), Date.now())));
        throw new SitePausedError();
      }
      if (!response.ok && status !== 404) throw new ScanFailure(status >= 500 ? 'server' : 'http',status);
      // fetch resolves at headers. Keep the permit until the HTML has arrived.
      const page = await readPage(response).catch(err => { throw connectionIssue(err); });
      check();
      success = true;
      return page;
    } finally { budget.release(success, performance.now() - start); }
  };

  const commit = () => {
    if ((!pending.length && !observations.size) || !canCommit()) return;
    const marks = TokiStore.getBookmarks();
    let additions = 0, migrations = 0;
    for (const {key, base, snapshot, replacement} of pending) {
      const group = marks[key.category];
      const current = group[key.id];
      if (!current || current.addedAt !== base.addedAt || current.url !== base.url) continue;
      observations.set(current, snapshot === 'uncollected' ? 'uncollected' : null);
      if (snapshot === 'uncollected' || snapshot === null) {
        // Neither an explicit empty list nor a missing work replaces saved episodes.
        if (snapshot === 'uncollected') uncollected++;
        else missing++;
        current.isMissing = snapshot === null;
        current.lastScannedAt = Date.now();
        continue;
      }
      const id = replacement ?? key.id;
      if (id !== key.id && group[id]) continue;
      const result = replacement
        ? recoveredBookmark(current, {category:key.category,workId:id}, snapshot)
        : applySeriesSnapshotToBookmark({...current, isMissing:false}, snapshot, {scanType});
      if (!result) {
        missing++;
        current.isMissing = true;
        current.lastScannedAt = Date.now();
        continue;
      }
      const next = result.bookmark;
      if (base.progAt !== current.progAt || base.lastReadAt !== current.lastReadAt) {
        if (replacement) continue;
        // A concurrent read/reset owns these fields, even if the new page was missing from our partial snapshot.
        next.lastReadEp = current.lastReadEp;
        next.lastReadEpLink = current.lastReadEpLink;
        next.nextEp = current.nextEp;
        next.nextEpLink = current.nextEpLink;
      }
      if (id !== key.id) { delete group[key.id]; migrations++; }
      group[id] = next;
      if (result.hasNewEp) additions++;
    }
    if (pending.length) TokiStore.saveBookmarks(marks, {source:'scanner'});
    updateAttention(marks,observations);
    observations.clear();
    for (const patch of pending) remaining.delete(patch.key);
    pending.length = 0;
    lastCommit = performance.now();
    count += additions;
    recovered += migrations;
    persist();
    reportProgress();
  };

  async function inspect(key: ScanWork, base: RuntimeBookmark): Promise<Patch> {
    const opts = {request, pagingDelayMs: 0};
    const page = await fetchAndParseSeriesPage(base.url, key.category, {
      ...opts, expectedWorkId:key.id, knownFirstEpLink:base.firstEpLink,
      shouldStopPaging: (episodes, first) => !!first && episodes.length > 0 && (
        (!base.lastReadEpLink && !base.lastReadEp) ||
        findEpisodeIndex(episodes,base.lastReadEpLink,base.lastReadEp) >= 0 ||
        (!!base.nextEpLink && base.nextEpLink !== '#disabled' &&
          episodes.some(ep => !ep.isPaid && ep.href === base.nextEpLink))
      )
    });
    check();
    if (page.anomaly.isBlocked) throw new SitePausedError();
    if (!page.anomaly.is404) {
      if (page.uncollected) return {key, base, snapshot:'uncollected'};
      if (!page.snapshot?.episodes.length) throw new ScanFailure('list',page.status);
      return {key, base, snapshot:page.snapshot};
    }
    // Titles of different anime editions often differ only by a parenthesis.
    if (key.category !== 'anime') {
      const found = await searchSeriesOnSite(getCleanTitle(base.title), key.category, {request, fetchDetails:false});
      const match = findUnambiguousRecoveryMatch(found, base.title);
      const route = match && parseRoute(match.url);
      if (route?.kind === 'detail' && route.category === key.category && route.workId !== key.id) {
        const recoveredPage = await fetchAndParseSeriesPage(route.pathname, key.category, opts);
        if (recoveredPage.anomaly.isBlocked) throw new SitePausedError();
        if (recoveredPage.snapshot?.episodes.length) return {key, base, snapshot: recoveredPage.snapshot, replacement:route.workId};
      }
    }
    return {key, base, snapshot:null};
  }

  async function worker() {
    while (cursor < queue.length && live()) {
      const key = queue[cursor++];
      const base = TokiStore.getWork(key.category, key.id);
      if (!base) { remaining.delete(key); inspected++; continue; }
      let patch: Patch;
      try {
        patch = await inspect(key, base);
        check();
        serverErrors = connectionErrors = 0;
      } catch (err) {
        if (!live()) { abort.abort(); return; }
        remaining.delete(key);
        remaining.add(key);
        if (err instanceof SitePausedError) {
          stop({cause:'verification'}, SITE_COOLDOWN_MS);
          return;
        }
        if (!(err instanceof ScanFailure)) {
          stop({cause:'internal'});
          return;
        }
        issue = {cause:err.cause, status:err.status};
        observations.set(base,'failed');
        failures++;
        inspected++;
        if (err.cause === 'list') deferListFailure(key, Date.now());
        if (performance.now() - lastProgress >= 300) reportProgress();
        serverErrors = err.cause === 'server' ? serverErrors + 1 : 0;
        connectionErrors = err.cause === 'network' || err.cause === 'timeout' ? connectionErrors + 1 : 0;
        if (serverErrors >= 3) stop(issue, SERVER_REST_MS);
        else if (connectionErrors >= 3) stop(issue);
        continue;
      }
      inspected++;
      pending.push(patch);
      if (pending.length >= batchSize || performance.now() - lastCommit >= flushInterval ||
          (!count && patch.snapshot && patch.snapshot !== 'uncollected' &&
            patch.snapshot.episodes.find(e => !e.isPaid)?.label !== base.latestEp)) commit();
      else if (performance.now() - lastProgress >= 300) reportProgress();
    }
  }

  const suspend = () => {
    try { commit(); persist(); } finally { abort.abort(); }
  };
  const stopHidden = () => { if (document.hidden && scanType === 'auto') suspend(); };
  reportProgress();
  window.addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', stopHidden);
  try {
    await Promise.all(Array.from({length:Math.min(MAX_WORKERS,totalKeys)}, worker));
    // Flush only results accepted before a failure. Aborted responses never
    // enter pending, and an ownership/security change still vetoes the write.
    if (live() || issue) commit();
    persist();
    if (live()) reportProgress();
    const result: ScanMessage = {type:'DONE', count, recovered, uncollected, missing, selected:!!selection, force:scanType === 'force',
      scanType, totalKeys, incomplete: abort.signal.aborted || remaining.size > 0};
    if (issue && canCommit()) {
      saveScanIncident({...issue,at:Date.now(),mode:scanType,requests,remaining:remaining.size,total:totalKeys,until});
      if (scanType !== 'auto') {
        const reason = scanWait()?.message ?? describeIssue(issue);
        const hasIssues = uncollected || missing || failures;
        emitNotice(`${reason} · ${scanSummary(result, remaining.size)}`,'error',hasIssues ? 'attention' : undefined);
      }
    }
    if (live() && TokiGist.getMode()) void TokiGist.push();
    dispatchScanEvent(result);
  } finally {
    abort.abort();
    window.removeEventListener('pagehide', suspend);
    document.removeEventListener('visibilitychange', stopHidden);
  }
}
