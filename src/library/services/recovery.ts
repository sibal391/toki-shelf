import { parseRoute, type Work } from '@/site/route';
import type { RuntimeBookmark } from '../domain/bookmark';
import { fetchAndParseSeriesPage } from '../infra/site-crawler';
import { applySeriesSnapshotToBookmark, type SeriesPageSnapshot } from '../parsers/series';
import { saveUserBookmarks } from './shelf-actions';
import { TokiStore } from './store';

// Both recovery paths need proof that the old progress belongs to the new edition.
// Do not rewrite the work segment on an unverified episode URL.
export function recoveredBookmark(current: RuntimeBookmark, target: Work, snapshot: SeriesPageSnapshot) {
  const {category,workId} = target;
  const url = '/' + category + '/' + workId;
  if (!snapshot.episodes.length) return null;
  const base = { ...current, id:workId, url, isMissing:false };
  if (current.id !== workId) {
    base.firstEpLink = snapshot.firstEpLink;
    base.nextEp = base.nextEpLink = null;
    if (current.lastReadEpLink || current.lastReadEp || current.playback) {
      const previous = parseRoute(current.lastReadEpLink ?? '');
      if (previous.kind !== 'episode' || previous.category !== category || previous.workId !== current.id) return null;
      const found = snapshot.episodes.find(ep => ep.href === url + '/' + previous.episodeId);
      if (!found?.href || (current.lastReadEp && found.label !== current.lastReadEp)) return null;
      base.lastReadEpLink = found.href;
    }
  }
  return applySeriesSnapshotToBookmark(base, snapshot, {scanType:'force',updateTitle:true});
}

export async function recoverWork(work: Work, addedAt: number, candidate: string, signal: AbortSignal) {
  if (signal.aborted) return 'changed';
  if (!candidate.startsWith('/' + work.category + '/')) return 'unverified';
  const target = parseRoute(candidate);
  if (target.kind !== 'detail' || target.category !== work.category) return 'unverified';
  const {snapshot} = await fetchAndParseSeriesPage(target.pathname, work.category, {expectedWorkId:target.workId});
  if (!snapshot) return 'unverified';
  const marks = TokiStore.getBookmarks();
  const group = marks[work.category];
  const current = group[work.workId];
  if (signal.aborted || !current || current.addedAt !== addedAt ||
      (target.workId !== work.workId && group[target.workId])) return 'changed';
  const result = recoveredBookmark(current,target,snapshot);
  if (!result) return 'unverified';
  if (target.workId !== work.workId) delete group[work.workId];
  group[target.workId] = result.bookmark;
  saveUserBookmarks(marks);
  return 'saved';
}
