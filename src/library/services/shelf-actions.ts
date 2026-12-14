import type { Work } from '@/site/route';
import { forgetPosition } from '@/reader/position';
import { emitNotice } from '../infra/event-bus';
import type { BookmarkCollection, RuntimeBookmark } from '../domain/bookmark';
import { applySeriesSnapshotToBookmark, type SeriesPageSnapshot } from '../parsers/series';
import { TokiStore } from './store';
import { TokiGist } from './gist-sync';
import { issueKind, readAttention, updateAttention, type AttentionItem } from './attention';

// Persist before scheduling a push. Periodic playback checkpoints can defer the push.
export function saveUserBookmarks(marks: BookmarkCollection, sync = true): void {
  TokiStore.saveBookmarks(marks, {source:'user'});
  if (sync) void TokiGist.push();
}

export function seed(work: Work, title: string, now: number): RuntimeBookmark {
  return {
    id: work.workId, title, author: '', genres: '', thumb: '', url: `/${work.category}/${work.workId}`,
    latestEp: '', firstEpLink: null, lastReadEp: null, lastReadEpLink: null, lastReadAt: null,
    nextEp: null, nextEpLink: null, exactUpdatedAt: 0, parsedUpdatedAt: 0, addedAt: now,
    latestUpdatedAt: now, paidToFreeTransitionAt: 0, paidEps: [], status: 'ongoing',
    lastScannedAt: null, isMissing: false
  };
}

export function saveWork(work: Work, snapshot: SeriesPageSnapshot): void {
  const marks = TokiStore.getBookmarks();
  if (marks[work.category][work.workId]) return;
  const now = Date.now();
  const item = seed(work, snapshot.title || work.workId, now);
  const { bookmark } = applySeriesSnapshotToBookmark(item, snapshot, { scanType: 'force', now });
  marks[work.category][work.workId] = { ...bookmark, lastScannedAt: null };
  saveUserBookmarks(marks);
}

export function deleteWork(work: Work, addedAt: number): boolean {
  return deleteWorks([{category:work.category,workId:work.workId,addedAt}]);
}

export function deleteWorks(targets: readonly (Work & {addedAt: number; kind?: AttentionItem['kind']})[]): boolean {
  if (!targets.length) return false;
  const marks = TokiStore.getBookmarks();
  const records = readAttention();
  for (const {category,workId,addedAt,kind} of targets) {
    const current = marks[category][workId];
    if (!current || current.addedAt !== addedAt || (kind && issueKind(current,records) !== kind)) return false;
    delete marks[category][workId];
  }
  saveUserBookmarks(marks);
  try {
    updateAttention(marks,new Map());
    for (const {category,workId} of targets) forgetPosition({category,workId});
  } catch {
    emitNotice('작품은 삭제했지만 이 기기의 추가 기록을 지우지 못했어요.', 'error');
  }
  return true;
}
