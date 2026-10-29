import type { RuntimeBookmark } from '../types/bookmark';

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
  const d = new Date(ts + 9 * 60 * 60 * 1000);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${String(d.getUTCFullYear()).slice(2)}.${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function parseExactUpdatedAt(baseTimestamp: number | null | undefined): number | null {
  if (!baseTimestamp) return null;

  const KST_OFFSET = 9 * 3600000;
  const DAY_MS = 86400000;

  if ((baseTimestamp + KST_OFFSET) % DAY_MS === 0) {
    const timeOfDay = (Date.now() + KST_OFFSET) % DAY_MS;
    return baseTimestamp + timeOfDay;
  }

  return baseTimestamp;
}

export function parseSiteDateToTimestamp(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const now = Date.now();
  if (dateStr.includes('초 전')) return now - parseInt(dateStr, 10) * 1000;
  if (dateStr.includes('분 전')) return now - parseInt(dateStr, 10) * 60 * 1000;
  if (dateStr.includes('시간 전')) return now - parseInt(dateStr, 10) * 3600 * 1000;
  if (dateStr.includes('일 전')) return now - parseInt(dateStr, 10) * 86400 * 1000;
  if (dateStr.includes('어제')) return now - 86400 * 1000;

  const parts = dateStr
    .split(/[\.\-]/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    let year: number, month: number, day: number;
    if (parts.length === 3) {
      year = parseInt(parts[0], 10);
      if (year < 100) year += 2000;
      month = parseInt(parts[1], 10) - 1;
      day = parseInt(parts[2], 10);
    } else {
      const d = new Date(now + 9 * 60 * 60 * 1000);
      year = d.getUTCFullYear();
      month = parseInt(parts[0], 10) - 1;
      day = parseInt(parts[1], 10);
    }
    const dUtc = new Date(Date.UTC(year, month, day, 0, 0, 0));
    return dUtc.getTime() - 9 * 60 * 60 * 1000;
  }
  return now;
}

export function getTTL(m: RuntimeBookmark): number {
  let lastUpdated = Math.max(m.exactUpdatedAt || 0, m.parsedUpdatedAt || 0, m.latestUpdatedAt || 0, m.addedAt || 0);
  if (!lastUpdated) lastUpdated = Date.now();

  const daysSinceUpdate = (Date.now() - lastUpdated) / (1000 * 60 * 60 * 24);

  if (m.status === 'completed') {
    if (daysSinceUpdate <= 90) return 7 * 24 * 60 * 60 * 1000;
    if (daysSinceUpdate <= 365) return 30 * 24 * 60 * 60 * 1000;
    return Infinity;
  }

  const isReading = m.lastReadEp != null;

  if (isReading) {
    if (daysSinceUpdate <= 1) return 1 * 60 * 60 * 1000;
    if (daysSinceUpdate <= 7) return 6 * 60 * 60 * 1000;
    return 24 * 60 * 60 * 1000;
  } else {
    if (daysSinceUpdate <= 7) return 12 * 60 * 60 * 1000;
    return 24 * 60 * 60 * 1000;
  }
}
