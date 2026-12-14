import type { Playback } from '../domain/bookmark';
import type { Episode } from '@/site/route';
import { episodeLink } from '@/site/route';
import { TokiStore } from './store';
import { saveUserBookmarks, seed } from './shelf-actions';

export function formatPlayback(seconds: number): string {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

export interface AnimeInfo {
  title: string;
  label: string;
  next: string | null;
  nextLabel: string | null;
}

export function playbackOf(episodeId: string, video: HTMLVideoElement, ended = video.ended): Playback {
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
  const seconds = Number.isFinite(video.currentTime) ? Math.max(0, video.currentTime) : 0;
  return { episodeId, seconds: Math.min(seconds, duration ?? Infinity), duration, completed: ended };
}

// One current episode per saved work. A reset travels with the progress clock.
export function recordPlayback(ep: Episode, info: AnimeInfo, progress: Playback | null,
                               explicit = false, sync = false): boolean {
  if (ep.category !== 'anime' || !info.title || !info.label || (progress && progress.episodeId !== ep.episodeId)) return false;
  const marks = TokiStore.getBookmarks();
  const previous = marks.anime[ep.workId];
  if (!previous && !explicit) return false;
  const now = Date.now();
  const item = previous ?? seed(ep, info.title, now);
  item.lastReadEp = info.label;
  item.lastReadEpLink = ep.pathname;
  item.lastReadAt = now;
  item.playback = progress ?? undefined;
  const next = episodeLink(info.next, ep);
  const known = next && next === item.nextEpLink ? item.nextEp : null;
  item.nextEpLink = next === ep.pathname ? null : next;
  item.nextEp = item.nextEpLink ? info.nextLabel || known || '다음화' : null;
  if (!item.nextEpLink) item.latestEp = info.label;
  marks.anime[ep.workId] = item;
  saveUserBookmarks(marks,sync);
  return true;
}
