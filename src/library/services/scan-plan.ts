import type { BookmarkCollection } from '../domain/bookmark';
import { CATEGORIES, isValidCategory, type Category } from '../domain/constants';
import { canonicalWorkId } from '../domain/identity';
import type { ScanMode } from '../domain/sync';
import { AUTO_SCAN_INTERVAL, elapsedIntervals, scanPriority } from './scan-policy';
import type { AttentionItem } from './attention';

export type ScanWork = { category: Category; id: string; retryAt?: number; failures?: number };
const MAX_RETRY_MS = 6 * 3_600_000;
const MAX_FAILURES = 1 + Math.ceil(Math.log2(MAX_RETRY_MS / AUTO_SCAN_INTERVAL));

export function deferListFailure(work: ScanWork, now: number): void {
  work.failures = Math.min(MAX_FAILURES, (work.failures ?? 0) + 1);
  work.retryAt = now + Math.min(MAX_RETRY_MS, AUTO_SCAN_INTERVAL * 2 ** (work.failures - 1));
}

function readQueue(raw: string | null, marks: BookmarkCollection, now: number) {
  const saved = new Map<string, ScanWork>();
  let entries: unknown;
  try { entries = JSON.parse(raw || '[]'); } catch { return saved; }
  if (!Array.isArray(entries)) return saved;
  for (const entry of entries) {
    const id = canonicalWorkId(entry?.id);
    const category = entry?.category;
    if (!id || !isValidCategory(category) || !marks[category][id]) continue;
    const work: ScanWork = {category, id};
    if (Number.isSafeInteger(entry.retryAt) && entry.retryAt > 0 && entry.retryAt <= now + MAX_RETRY_MS &&
        Number.isInteger(entry.failures) && entry.failures >= 1 && entry.failures <= MAX_FAILURES) {
      work.retryAt = entry.retryAt;
      work.failures = entry.failures;
    }
    saved.set(category + '/' + id, work);
  }
  return saved;
}

// Interrupted work resumes first. A failed list has its own deadline, including
// when it would otherwise be selected again by TTL or by a missing next label.
export function planScan(mode: ScanMode, marks: BookmarkCollection, raw: string | null, now: number, selection?: readonly AttentionItem[]) {
  const saved = readQueue(raw, marks, now);
  if (selection) {
    const queue = new Map<string, ScanWork>();
    for (const {category,workId:id,addedAt} of selection) {
      if (marks[category][id]?.addedAt !== addedAt) continue;
      const key = category + '/' + id;
      if (queue.has(key)) continue;
      queue.set(key, saved.get(key) ?? {category,id});
      saved.delete(key);
    }
    return {queue:[...queue.values()], deferred:[...saved.values()]};
  }
  const resumed: ScanWork[] = [];
  const deferred: ScanWork[] = [];
  const ranked: {work: ScanWork; score: number}[] = [];
  if (mode === 'auto') {
    for (const work of saved.values()) if (!work.retryAt) resumed.push(work);
  }
  for (const category of CATEGORIES) {
    for (const [id, item] of Object.entries(marks[category])) {
      const previous = saved.get(category + '/' + id);
      if (mode === 'auto' && previous) {
        if (!previous.retryAt) continue; // Already in the ordered resume queue.
        if (previous.retryAt > now) { deferred.push(previous); continue; }
      }
      const needsLabel = !!item.nextEpLink && item.nextEpLink !== '#disabled' && (!item.nextEp || item.nextEp === '다음화') &&
        (item.lastReadAt ?? 0) > (item.lastScannedAt ?? 0);
      const due = elapsedIntervals(item, now);
      const eligible = due >= 1 || !!previous?.retryAt;
      const selected = mode === 'force' || needsLabel || (mode === 'auto'
        ? eligible
        : item.status !== 'completed' && (eligible || item.lastReadEp != null));
      if (selected) {
        ranked.push({work:previous ?? {id,category}, score:scanPriority(item, now, due) + (needsLabel ? 10 : 0)});
      } else if (previous) deferred.push(previous);
    }
  }
  const queue = resumed.concat(ranked.sort((a, b) => b.score - a.score).map(entry => entry.work));
  return {queue, deferred};
}
