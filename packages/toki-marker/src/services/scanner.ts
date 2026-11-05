import { TokiStorage } from '../storage/gm-storage';
import { TokiStore } from './store';
import { TokiGist } from './gist-sync';
import { getTTL } from '../parser/date-parser';
import { getCleanTitle, normalizeTitleForComparison, parseSeriesPage, searchSeries } from '../parser/series-parser';
import { showToast } from '../ui/common/toast';
import { SCAN_QUEUE_KEY } from '../config/storage-keys';
import { CATEGORIES, type Category } from '../config/constants';
import type { RuntimeBookmark } from '../types/bookmark';

export interface ScanMessage {
  type: 'PROGRESS' | 'DONE';
  current?: number;
  total?: number;
  count?: number;
  recovered?: number;
  force?: boolean;
  scanType?: string;
  totalKeys?: number;
}

type ScanListener = (msg: ScanMessage) => void;

const listeners: Set<ScanListener> = new Set();
const syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('toki_update_sync') : null;

if (syncChannel) {
  syncChannel.onmessage = (e) => {
    dispatchSync(e.data, false);
  };
}

export function subscribeScan(listener: ScanListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function dispatchSync(msg: ScanMessage, broadcast: boolean = true): void {
  listeners.forEach((fn) => fn(msg));
  if (broadcast && syncChannel) {
    syncChannel.postMessage(msg);
  }
}

function findUnambiguousRecoveryMatch(results: any[], targetTitle: string): any | null {
  if (results.length === 0) return null;
  if (results.length === 1) return results[0];

  const trimmedTarget = targetTitle.trim();
  const exactMatches = results.filter((r) => r.title?.trim() === trimmedTarget);
  if (exactMatches.length === 1) return exactMatches[0];

  const normalizedTarget = normalizeTitleForComparison(targetTitle);
  if (normalizedTarget) {
    const normalizedMatches = results.filter((r) => normalizeTitleForComparison(r.title) === normalizedTarget);
    if (normalizedMatches.length === 1) return normalizedMatches[0];
  }

  return null;
}

export const TokiScanner = {
  syncChannel,

  runBackgroundScan: async function (scanType: 'auto' | 'force' | 'smart' = 'auto'): Promise<void> {
    if (TokiStore.state.isScanning) {
      if (scanType !== 'auto') showToast('이미 스캔 중입니다.', 'error');
      return;
    }
    TokiStore.state.isScanning = true;
    try {
      if (!navigator.locks) {
        await this.executeScan(scanType);
      } else {
        await new Promise<void>((resolve, reject) => {
          navigator.locks.request('toki_bg_scan_lock', { ifAvailable: true }, async (lock) => {
            if (!lock) {
              if (scanType !== 'auto') showToast('다른 탭에서 이미 스캔 중입니다.', 'error');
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
      TokiStore.state.isScanning = false;
    }
  },

  executeScan: async function (scanType: 'auto' | 'force' | 'smart'): Promise<void> {
    TokiStore.state.isScanning = true;
    const currentMarks = TokiStore.getBookmarks();
    let queue: { id: string; category: Category }[] = [];

    if (scanType === 'force' || scanType === 'smart') {
      TokiStorage.removeItem(SCAN_QUEUE_KEY);
      TokiStorage.removeItem('toki_scan_total');
    } else {
      try {
        queue = JSON.parse(TokiStorage.getItem(SCAN_QUEUE_KEY) || '[]');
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
            const isReading = m.lastReadEp != null;
            if (isReading) {
              queue.push({ id: key, category: cat });
              continue;
            }
          }

          const nextScan = (m.lastScannedAt || 0) + getTTL(m);
          if (now >= nextScan) {
            queue.push({ id: key, category: cat });
          }
        }
      }
    }

    const totalKeys = queue.length;
    if (totalKeys === 0) {
      TokiStorage.removeItem(SCAN_QUEUE_KEY);
      TokiStorage.removeItem('toki_scan_total');
      dispatchSync({ type: 'DONE', count: 0, force: scanType === 'force', scanType, totalKeys: 0 });
      return;
    }

    if (isFreshQueue) {
      TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
    }

    let updateCount = 0;
    let recoveredCount = 0;
    const savedTotal = parseInt(TokiStorage.getItem('toki_scan_total') || '0', 10);
    let originalTotal = isFreshQueue || !savedTotal ? totalKeys : Math.max(savedTotal, totalKeys);
    if (isFreshQueue || !savedTotal) {
      TokiStorage.setItem('toki_scan_total', String(originalTotal));
    }

    let completedCount = Math.max(0, originalTotal - totalKeys);
    dispatchSync({ type: 'PROGRESS', current: completedCount, total: originalTotal });

    const processItem = async (item: { id: string; category: Category }) => {
      const latestMarks = TokiStore.getBookmarks();
      const m = latestMarks[item.category]?.[item.id];
      if (!m) {
        completedCount++;
        dispatchSync({ type: 'PROGRESS', current: Math.min(completedCount, originalTotal), total: originalTotal });
        return;
      }

      let autoMigrated = false;

      try {
        const res = await fetch(m.url, { cache: 'no-store' });
        if (res.status >= 500) throw new Error('Server error: ' + res.status);
        const text = await res.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(text, 'text/html');

        const is404 =
          res.status === 404 ||
          doc.title.includes('404:') ||
          text.includes('작품을 찾을 수 없습니다') ||
          (!doc.querySelector('.hero-v2-title, .nd-title, .novel-title') && doc.title.includes('찾을 수 없'));

        const isCaptcha =
          text.includes('cf-browser-verification') ||
          text.includes('Ray ID:') ||
          doc.title.includes('Just a moment');

        if (isCaptcha || res.status === 403) {
          throw new Error('Captcha or forbidden detected');
        }

        if (is404) {
          const cleanTitle = getCleanTitle(m.title);

          try {
            const results = await searchSeries(cleanTitle, item.category, '', false);
            const matched = findUnambiguousRecoveryMatch(results, m.title);
            if (matched) {
              const newRes = await fetch(matched.url);
              const newText = await newRes.text();
              const newDoc = new DOMParser().parseFromString(newText, 'text/html');

              const urlSegments = matched.url.split('/').filter(Boolean);
              const newId = urlSegments[urlSegments.length - 1].split('?')[0];
              const oldId = item.id;

              const newM: RuntimeBookmark = { ...m, id: newId, url: matched.url, isMissing: false };
              const oldLatestEp = newM.latestEp;
              await parseSeriesPage(newDoc, newText, item.category, newM, 'force');
              if (newM.latestEp !== oldLatestEp) {
                newM.latestUpdatedAt = Date.now();
                updateCount++;
              }

              const marks = TokiStore.getBookmarks();
              marks[item.category][newId] = newM;
              if (newId !== oldId) {
                delete marks[item.category][oldId];
              }
              TokiStore.saveBookmarks(marks);

              recoveredCount++;
              autoMigrated = true;
            } else {
              m.isMissing = true;
              m.lastScannedAt = Date.now();
            }
          } catch {
            m.isMissing = true;
            m.lastScannedAt = Date.now();
          }
        } else {
          if (m.isMissing === true) m.isMissing = false;
          const isNewEp = await parseSeriesPage(doc, text, item.category, m, scanType);
          if (isNewEp) {
            updateCount++;
          }
        }
      } catch {
        console.error('Scan failed for title:', m.title);
      }

      if (!autoMigrated) {
        const currentLatestMarks = TokiStore.getBookmarks();
        if (currentLatestMarks[item.category]?.[item.id]) {
          const latest = currentLatestMarks[item.category][item.id];
          const isUserReadDuringScan = (latest.lastReadAt || 0) > (m.lastReadAt || 0);

          currentLatestMarks[item.category][item.id] = {
            ...m,
            lastReadEp: isUserReadDuringScan ? latest.lastReadEp : m.lastReadEp,
            lastReadEpLink: isUserReadDuringScan ? latest.lastReadEpLink : m.lastReadEpLink,
            lastReadAt: isUserReadDuringScan ? latest.lastReadAt : m.lastReadAt,
            nextEp: isUserReadDuringScan ? latest.nextEp : m.nextEp,
            nextEpLink: isUserReadDuringScan ? latest.nextEpLink : m.nextEpLink
          };
          TokiStore.saveBookmarks(currentLatestMarks);
        }
      }

      completedCount++;
      dispatchSync({ type: 'PROGRESS', current: Math.min(completedCount, originalTotal), total: originalTotal });

      await new Promise((resolve) => setTimeout(resolve, 300));
    };

    const enqueue = async () => {
      while (queue.length > 0) {
        const nextTarget = queue.shift();
        if (!nextTarget) break;
        await processItem(nextTarget);
        if (queue.length > 0) {
          TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
        }
      }
    };

    const activePromises = [];
    const CONCURRENCY_LIMIT = 15;
    for (let i = 0; i < CONCURRENCY_LIMIT; i++) {
      activePromises.push(enqueue());
    }
    await Promise.allSettled(activePromises);

    if (queue.length === 0) {
      TokiStorage.removeItem(SCAN_QUEUE_KEY);
      TokiStorage.removeItem('toki_scan_total');
      if (TokiGist.getMode()) TokiGist.push();
      TokiStore.state.isScanning = false;
      dispatchSync({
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
