import type { BookmarkCollection, RuntimeBookmark } from '../domain/bookmark';
import { CATEGORIES } from '../domain/constants';
import { LEGACY_SHELF_VISIT_KEY, SEEN_UPDATES_KEY } from '../domain/storage-keys';
import { TokiStorage } from '@/platform/storage';

type Seen = Record<string,string>;
const updated = (m: RuntimeBookmark) => Math.max(m.exactUpdatedAt, m.parsedUpdatedAt,
  m.latestUpdatedAt, m.paidToFreeTransitionAt, m.addedAt);
export const badgeDeadline = (m: RuntimeBookmark) => updated(m) + 86_400_000;
const version = (m: RuntimeBookmark) => JSON.stringify([m.addedAt, updated(m), m.latestEp]);

export function readSeen(): Seen {
  const value = TokiStorage.getItem<Seen>(SEEN_UPDATES_KEY);
  return value && typeof value === 'object' && !Array.isArray(value) ? {...value} : {};
}

// Preserve only badges already expired at the legacy visit. Time spent away
// between the last visit and installing the upgrade must not consume new UPs.
export function initializeSeen(marks: BookmarkCollection, now = Date.now()): void {
  if (TokiStorage.getItem(SEEN_UPDATES_KEY) !== null) return;
  const lastVisit = Number(TokiStorage.getItem(LEGACY_SHELF_VISIT_KEY));
  const initial: Seen = {};
  if (Number.isSafeInteger(lastVisit) && lastVisit > 0 && lastVisit <= now) {
    for (const category of CATEGORIES) for (const m of Object.values(marks[category])) {
      if (!m.lastReadEp && badgeDeadline(m) <= lastVisit && hasUpdate(m,{},lastVisit)) initial[m.url] = version(m);
    }
  }
  TokiStorage.setItem(SEEN_UPDATES_KEY,initial);
}

export function seenUpdate(m: RuntimeBookmark, seen: Seen) {
  return seen[m.url] === version(m);
}

export function hasUpdate(m: RuntimeBookmark, seen: Seen, now: number): boolean {
  if (updated(m) <= Math.max(m.lastReadAt ?? 0,m.addedAt)) return false;
  if (m.lastReadEp) return m.latestEp !== m.lastReadEp;
  return now < badgeDeadline(m) || !seenUpdate(m,seen);
}

export function recordExposure(marks: BookmarkCollection, exposed: RuntimeBookmark[]) {
  const stored = readSeen();
  const next: Seen = {};
  for (const category of CATEGORIES) for (const m of Object.values(marks[category])) {
    if (stored[m.url] && !m.lastReadEp) next[m.url] = stored[m.url];
  }
  for (const m of exposed) next[m.url] = version(m);
  TokiStorage.setItem(SEEN_UPDATES_KEY,next);
}
