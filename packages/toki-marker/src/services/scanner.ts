import { TokiStorage } from '../infra/gm-storage';
import { dispatchScanEvent, emitNotice, subscribeScanEvent } from '../infra/event-bus';
import { fetchAndParseSeriesPage, searchSeriesOnSite } from '../infra/site-crawler';
import { TokiStore } from './store';
import { TokiGist } from './gist-sync';
import { getTTL } from '../parsers/date';
import {
  applySeriesSnapshotToBookmark,
  findEpisodeIndex,
  findUnambiguousRecoveryMatch,
  getCleanTitle
} from '../parsers/series';
import {
  SCAN_COOLDOWN_UNTIL_KEY,
  SCAN_LEASE_KEY,
  SCAN_QUEUE_KEY,
  SCAN_TOTAL_KEY
} from '../domain/storage-keys';
import { CATEGORIES, type Category } from '../domain/constants';
import type { RuntimeBookmark } from '../domain/bookmark';
import type { ScanMessage, ScanMode } from '../domain/sync';

export { subscribeScanEvent as subscribeScan, dispatchScanEvent as dispatchSync };
export type { ScanMessage };

const WAF_COOLDOWN_MS = 10 * 60 * 1000;
const SCAN_LEASE_TTL_MS = 30_000;
const CONCURRENCY_LIMIT = 5;

export const TokiScanner = {
  isCoolingDown: (): boolean => {
    const until = parseInt(TokiStorage.getItem(SCAN_COOLDOWN_UNTIL_KEY) || '0', 10) || 0;
    return until > Date.now();
  },

  runBackgroundScan: async function (scanType: ScanMode = 'auto'): Promise<void> {
    if (scanType === 'auto' && this.isCoolingDown()) {
      return;
    }

    if (TokiStore.state.isScanning) {
      if (scanType !== 'auto') emitNotice('이미 스캔 중입니다.', 'error');
      return;
    }

    // Cross-origin GM storage lease lock prevents collisions across sbxh*.com + manatoki*.org tabs
    if (!TokiStorage.tryAcquireLease(SCAN_LEASE_KEY, SCAN_LEASE_TTL_MS)) {
      if (scanType !== 'auto') emitNotice('다른 탭에서 이미 스캔 중입니다.', 'error');
      return;
    }

    TokiStore.state.isScanning = true;
    try {
      if (typeof navigator === 'undefined' || !navigator.locks) {
        await this.executeScan(scanType);
      } else {
        await new Promise<void>((resolve, reject) => {
          navigator.locks.request('toki_bg_scan_lock', { ifAvailable: true }, async (lock) => {
            if (!lock) {
              if (scanType !== 'auto') emitNotice('다른 탭에서 이미 스캔 중입니다.', 'error');
              resolve();
              return;
            }
            try {
              await this.executeScan(scanType);
              resolve();
            } catch (e) {
              reject(e);
            }
          });
        });
      }
    } finally {
      TokiStore.flushPersistence();
      TokiStorage.releaseLease(SCAN_LEASE_KEY);
      TokiStore.state.isScanning = false;
    }
  },

  executeScan: async function (scanType: ScanMode): Promise<void> {
    TokiStore.state.isScanning = true;
    if (scanType !== 'auto') {
      TokiStorage.removeItem(SCAN_COOLDOWN_UNTIL_KEY);
    }

    const currentMarks = TokiStore.getBookmarks();
    let queue: { id: string; category: Category }[] = [];

    if (scanType === 'force' || scanType === 'smart') {
      TokiStorage.removeItem(SCAN_QUEUE_KEY);
      TokiStorage.removeItem(SCAN_TOTAL_KEY);
    } else {
      try {
        const parsed: unknown = JSON.parse(TokiStorage.getItem(SCAN_QUEUE_KEY) || '[]');
        queue = Array.isArray(parsed) ? (parsed as { id: string; category: Category }[]) : [];
      } catch {
        queue = [];
      }
    }

    const isFreshQueue = queue.length === 0;

    if (isFreshQueue) {
      const now = Date.now();
      for (const cat of CATEGORIES) {
        const catMarks = currentMarks[cat] || {};
        for (const key of Object.keys(catMarks)) {
          const m = catMarks[key];
          if (scanType === 'force') {
            queue.push({ id: key, category: cat });
            continue;
          }

          if (scanType === 'smart') {
            if (m.status === 'completed') continue;
            if (m.lastReadEp != null) {
              queue.push({ id: key, category: cat });
              continue;
            }
          }

          const nextScan = (m.lastScannedAt || 0) + getTTL(m, now);
          if (now >= nextScan) {
            queue.push({ id: key, category: cat });
          }
        }
      }
    }

    const totalKeys = queue.length;
    if (totalKeys === 0) {
      TokiStorage.removeItem(SCAN_QUEUE_KEY);
      TokiStorage.removeItem(SCAN_TOTAL_KEY);
      dispatchScanEvent({ type: 'DONE', count: 0, force: scanType === 'force', scanType, totalKeys: 0 });
      return;
    }

    if (isFreshQueue) {
      TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
    }

    let updateCount = 0;
    let recoveredCount = 0;
    let abortedByWaf = false;
    let consecutiveServerErrors = 0;
    let itemsSinceQueuePersist = 0;

    const savedTotal = parseInt(TokiStorage.getItem(SCAN_TOTAL_KEY) || '0', 10) || 0;
    const originalTotal = isFreshQueue || !savedTotal ? totalKeys : Math.max(savedTotal, totalKeys);
    if (isFreshQueue || !savedTotal) {
      TokiStorage.setItem(SCAN_TOTAL_KEY, String(originalTotal));
    }

    let completedCount = Math.max(0, originalTotal - totalKeys);
    dispatchScanEvent({ type: 'PROGRESS', current: completedCount, total: originalTotal });

    const processItem = async (item: { id: string; category: Category }): Promise<boolean> => {
      TokiStorage.renewLease(SCAN_LEASE_KEY, SCAN_LEASE_TTL_MS);

      const latestMarks = TokiStore.getBookmarks();
      const m = latestMarks[item.category]?.[item.id];
      if (!m) {
        completedCount++;
        dispatchScanEvent({ type: 'PROGRESS', current: Math.min(completedCount, originalTotal), total: originalTotal });
        return true;
      }

      let autoMigrated = false;
      let updatedItem: RuntimeBookmark = { ...m };

      try {
        const canStopEarly = Boolean(m.firstEpLink);
        const pageResult = await fetchAndParseSeriesPage(m.url, item.category, {
          expectedWorkId: item.id,
          shouldStopPaging: (episodes) => {
            if (!canStopEarly) return false;
            if (!m.lastReadEpLink && !m.lastReadEp) return true;
            return findEpisodeIndex(episodes, m.lastReadEpLink, m.lastReadEp) !== -1;
          }
        });

        consecutiveServerErrors = 0;

        if (pageResult.anomaly.isBlocked) {
          abortedByWaf = true;
          TokiStorage.setItem(SCAN_COOLDOWN_UNTIL_KEY, String(Date.now() + WAF_COOLDOWN_MS));
          return false;
        }

        if (pageResult.anomaly.is404) {
          const cleanTitle = getCleanTitle(m.title);
          try {
            const results = await searchSeriesOnSite(cleanTitle, item.category, { fetchDetails: false });
            const matched = findUnambiguousRecoveryMatch(results, m.title);
            if (matched) {
              const recoveredPage = await fetchAndParseSeriesPage(matched.url, item.category);
              if (recoveredPage.snapshot) {
                const urlSegments = matched.url.split('/').filter(Boolean);
                const newId = urlSegments[urlSegments.length - 1].split('?')[0];
                const oldId = item.id;

                const candidateBase: RuntimeBookmark = {
                  ...m,
                  id: newId,
                  url: matched.url,
                  isMissing: false
                };
                const { bookmark: migratedBookmark, hasNewEp } = applySeriesSnapshotToBookmark(
                  candidateBase,
                  recoveredPage.snapshot,
                  { scanType: 'force', updateTitle: true }
                );
                if (hasNewEp) {
                  updateCount++;
                }

                const marks = TokiStore.getBookmarks();
                marks[item.category][newId] = migratedBookmark;
                if (newId !== oldId) {
                  delete marks[item.category][oldId];
                }
                TokiStore.saveBookmarks(marks, { source: 'scanner', batchFlush: true });

                recoveredCount++;
                autoMigrated = true;
              } else {
                updatedItem.isMissing = true;
                updatedItem.lastScannedAt = Date.now();
              }
            } else {
              updatedItem.isMissing = true;
              updatedItem.lastScannedAt = Date.now();
            }
          } catch {
            updatedItem.isMissing = true;
            updatedItem.lastScannedAt = Date.now();
          }
        } else if (pageResult.snapshot) {
          updatedItem.isMissing = false;
          const applied = applySeriesSnapshotToBookmark(updatedItem, pageResult.snapshot, { scanType });
          updatedItem = applied.bookmark;
          if (applied.hasNewEp) {
            updateCount++;
          }
        }
      } catch (err) {
        consecutiveServerErrors++;
        console.error('[TokiScanner] Scan failed for title:', m.title, err);
        if (consecutiveServerErrors >= 3) {
          abortedByWaf = true;
          TokiStorage.setItem(SCAN_COOLDOWN_UNTIL_KEY, String(Date.now() + WAF_COOLDOWN_MS));
          return false;
        }
      }

      if (!autoMigrated) {
        const currentLatestMarks = TokiStore.getBookmarks();
        if (currentLatestMarks[item.category]?.[item.id]) {
          const latest = currentLatestMarks[item.category][item.id];
          const isUserReadDuringScan = (latest.lastReadAt || 0) > (m.lastReadAt || 0);

          currentLatestMarks[item.category][item.id] = {
            ...updatedItem,
            lastReadEp: isUserReadDuringScan ? latest.lastReadEp : updatedItem.lastReadEp,
            lastReadEpLink: isUserReadDuringScan ? latest.lastReadEpLink : updatedItem.lastReadEpLink,
            lastReadAt: isUserReadDuringScan ? latest.lastReadAt : updatedItem.lastReadAt,
            nextEp: isUserReadDuringScan ? latest.nextEp : updatedItem.nextEp,
            nextEpLink: isUserReadDuringScan ? latest.nextEpLink : updatedItem.nextEpLink,
            progAt: isUserReadDuringScan ? latest.progAt : updatedItem.progAt
          };
          TokiStore.saveBookmarks(currentLatestMarks, { source: 'scanner', batchFlush: true });
        }
      }

      completedCount++;
      itemsSinceQueuePersist++;
      dispatchScanEvent({ type: 'PROGRESS', current: Math.min(completedCount, originalTotal), total: originalTotal });

      const jitterMs = 250 + Math.floor(Math.random() * 150);
      await new Promise((resolve) => setTimeout(resolve, jitterMs));
      return true;
    };

    const enqueue = async () => {
      while (queue.length > 0 && !abortedByWaf) {
        const nextTarget = queue.shift();
        if (!nextTarget) break;
        const ok = await processItem(nextTarget);
        if (!ok) {
          queue.unshift(nextTarget);
          TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
          break;
        }
        if (queue.length > 0 && itemsSinceQueuePersist >= 5) {
          itemsSinceQueuePersist = 0;
          TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
        }
      }
    };

    const workerCount = Math.min(CONCURRENCY_LIMIT, queue.length);
    const activePromises: Promise<void>[] = [];
    for (let i = 0; i < workerCount; i++) {
      activePromises.push(enqueue());
    }
    await Promise.allSettled(activePromises);

    TokiStore.flushPersistence();
    TokiStore.state.isScanning = false;

    if (abortedByWaf) {
      TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
      if (scanType !== 'auto') {
        emitNotice('⚠️ 사이트 보안 제한(WAF)이 감지되어 스캔을 일시 중단했습니다. 잠시 후 이어서 진행됩니다.', 'error');
      }
      dispatchScanEvent({
        type: 'DONE',
        count: updateCount,
        recovered: recoveredCount,
        force: scanType === 'force',
        scanType,
        totalKeys,
        abortedByWaf: true
      });
      return;
    }

    if (queue.length === 0) {
      TokiStorage.removeItem(SCAN_QUEUE_KEY);
      TokiStorage.removeItem(SCAN_TOTAL_KEY);
      if (TokiGist.getMode()) TokiGist.push();
      dispatchScanEvent({
        type: 'DONE',
        count: updateCount,
        recovered: recoveredCount,
        force: scanType === 'force',
        scanType,
        totalKeys
      });
    }
  }
};
