import type { RuntimeBookmark } from '../domain/bookmark';

const KST_OFFSET_MS = 9 * 3_600_000;
const DAY_MS = 86_400_000;
const FUTURE_ROLLOVER_GRACE_MS = 36 * 3_600_000;

export function getEffectiveTime(m: RuntimeBookmark): number {
  return Math.max(
    m.exactUpdatedAt || 0,
    m.parsedUpdatedAt || 0,
    m.latestUpdatedAt || 0,
    m.lastReadAt || 0,
    m.addedAt || 0
  );
}

export function formatDateTime(ts: number | null | undefined): string {
  if (!ts) return '';
  const d = new Date(ts + KST_OFFSET_MS);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${String(d.getUTCFullYear()).slice(2)}.${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function parseExactUpdatedAt(baseTimestamp: number | null | undefined, now: number = Date.now()): number | null {
  if (!baseTimestamp) return null;

  if ((baseTimestamp + KST_OFFSET_MS) % DAY_MS === 0) {
    const timeOfDay = (now + KST_OFFSET_MS) % DAY_MS;
    return baseTimestamp + timeOfDay;
  }

  return baseTimestamp;
}

export function parseSiteDateToTimestamp(dateStr: string | null | undefined, now: number = Date.now()): number {
  if (!dateStr) return 0;
  const trimmed = dateStr.trim();
  if (!trimmed) return 0;

  if (trimmed.includes('방금')) return now;
  if (trimmed.includes('초 전')) {
    const n = parseInt(trimmed, 10);
    return Number.isFinite(n) ? now - n * 1000 : 0;
  }
  if (trimmed.includes('분 전')) {
    const n = parseInt(trimmed, 10);
    return Number.isFinite(n) ? now - n * 60 * 1000 : 0;
  }
  if (trimmed.includes('시간 전')) {
    const n = parseInt(trimmed, 10);
    return Number.isFinite(n) ? now - n * 3_600_000 : 0;
  }
  if (trimmed.includes('일 전')) {
    const n = parseInt(trimmed, 10);
    return Number.isFinite(n) ? now - n * DAY_MS : 0;
  }
  if (trimmed.includes('어제')) return now - DAY_MS;

  // Support ISO 8601 strings directly when available
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const isoTs = Date.parse(trimmed);
    return Number.isNaN(isoTs) ? 0 : isoTs;
  }

  const numericMatch = trimmed.match(/(?:(\d{2,4})[.\-/]\s*)?(\d{1,2})[.\-/]\s*(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!numericMatch) return 0;

  const hasExplicitYear = Boolean(numericMatch[1]);
  let year: number;
  if (hasExplicitYear) {
    year = parseInt(numericMatch[1], 10);
    if (year < 100) year += 2000;
  } else {
    const kstNow = new Date(now + KST_OFFSET_MS);
    year = kstNow.getUTCFullYear();
  }

  const month = parseInt(numericMatch[2], 10) - 1;
  const day = parseInt(numericMatch[3], 10);
  const hour = numericMatch[4] !== undefined ? parseInt(numericMatch[4], 10) : 0;
  const minute = numericMatch[5] !== undefined ? parseInt(numericMatch[5], 10) : 0;

  if (month < 0 || month > 11 || day < 1 || day > 31) return 0;

  let candidateTs = Date.UTC(year, month, day, hour, minute, 0) - KST_OFFSET_MS;

  // Guard year-boundary rollover (e.g., "12.31" parsed on Jan 1 KST without explicit year)
  if (!hasExplicitYear && candidateTs > now + FUTURE_ROLLOVER_GRACE_MS) {
    candidateTs = Date.UTC(year - 1, month, day, hour, minute, 0) - KST_OFFSET_MS;
  }

  return candidateTs;
}

export function getTTL(m: RuntimeBookmark, now: number = Date.now()): number {
  let lastUpdated = Math.max(
    m.exactUpdatedAt || 0,
    m.parsedUpdatedAt || 0,
    m.latestUpdatedAt || 0,
    m.addedAt || 0
  );
  if (!lastUpdated) lastUpdated = now;

  // Choose the next interval at the last check. Recomputing it as the work
  // ages could make an already due work disappear at the 1/7/90/365-day boundary.
  const checkedAt = Math.min(m.lastScannedAt ?? now, now);
  const daysSinceUpdate = Math.max(0, checkedAt - lastUpdated) / DAY_MS;

  if (m.status === 'completed') {
    if (daysSinceUpdate <= 90) return 7 * DAY_MS;
    if (daysSinceUpdate <= 365) return 30 * DAY_MS;
    // Even an archived title may get an epilogue. Recheck at most once per quarter.
    return 90 * DAY_MS;
  }

  const isReading = m.lastReadEp != null;
  if (isReading) {
    if (daysSinceUpdate <= 1) return 1 * 3_600_000;
    if (daysSinceUpdate <= 7) return 6 * 3_600_000;
    return DAY_MS;
  }

  if (daysSinceUpdate <= 7) return 12 * 3_600_000;
  return DAY_MS;
}
