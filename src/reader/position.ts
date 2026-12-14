import { TokiStorage } from '@/platform/storage';
import type { Episode, Work } from '@/site/route';

interface Position {
  chapter: string;
  count: number;
  pageKey?: string;
  middle: number;
}

// One checkpoint per saved work, local to this script. No image URLs or device identifiers.
const key = (ep: Work) => `reader.position.${ep.category}.${ep.workId}`;

export function forgetPosition(work: Work): void {
  if (work.category === 'webtoon' || work.category === 'manhwa') TokiStorage.removeItem(key(work));
}

export function remember(ep: Episode, count: number, middle: number, keyAtCenter?: string): void {
  if (!count || !Number.isFinite(middle) || middle < 0 || middle >= count) return;
  const pageKey = keyAtCenter && /^p\d+$/.test(keyAtCenter) ? keyAtCenter : undefined;
  TokiStorage.setItem<Position>(key(ep), { chapter: ep.episodeId, count, middle, pageKey });
}

export function checkpoint(ep: Episode, count: number, slots?: readonly {key:string}[]): number | null {
  const value = TokiStorage.getItem<Position>(key(ep));
  if (!value || value.chapter !== ep.episodeId || !Number.isFinite(value.middle) ||
      value.middle < 1 || value.middle >= value.count) return null;
  if (value.pageKey && slots) {
    const index = slots.findIndex(page => page.key === value.pageKey);
    return index < 0 ? null : index + value.middle % 1;
  }
  return value.count === count ? value.middle : null;
}
