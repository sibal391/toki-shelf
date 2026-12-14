import { parseRoute, type Work } from '@/site/route';
import { parseDocumentEpisodes } from '../parsers/episode';
import { findEpisodeIndex } from '../parsers/series';
import { TokiStore } from './store';

// The novel detail view appends older rows in place. Only complete a destination
// when the relevant link becomes visible. A partial list is not a full scan.
export function completeNovelList(work: Work, doc: Document): void {
  const item = TokiStore.getWork('novel',work.workId);
  if (!item?.lastReadEpLink || item.nextEpLink === '#disabled' ||
      (item.nextEpLink && item.nextEp && item.nextEp !== '다음화')) return;
  // Avoid cloning and parsing the entire list on unrelated page changes when
  // the saved episode is still outside the host's rendered window.
  const target = parseRoute(item.nextEpLink || item.lastReadEpLink);
  if (target.kind !== 'episode' || target.category !== 'novel' || target.workId !== work.workId ||
      !doc.querySelector(`a[href*="/${target.episodeId}"]`)) return;
  const rows = parseDocumentEpisodes(doc, 'novel', doc.location?.origin, work.workId).filter(ep=>!ep.isPaid);
  const index = findEpisodeIndex(rows,target.pathname,null);
  if (index < 0) return;
  const next = rows[item.nextEpLink ? index : index-1];
  if (!next?.href || !next.label || next.href === item.lastReadEpLink) return;
  const marks = TokiStore.getBookmarks();
  const current = marks.novel[work.workId];
  if (!current || current.addedAt !== item.addedAt || current.lastReadEpLink !== item.lastReadEpLink ||
      current.nextEpLink !== item.nextEpLink || current.nextEp !== item.nextEp) return;
  current.nextEp = next.label;
  current.nextEpLink = next.href;
  TokiStore.saveBookmarks(marks, {source:'scanner'});
}
