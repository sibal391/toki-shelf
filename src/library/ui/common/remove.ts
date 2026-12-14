import { TokiStore } from '../../services/store';
import { deleteWork, deleteWorks } from '../../services/shelf-actions';
import type { AttentionItem } from '../../services/attention';
import { TokiStorage } from '@/platform/storage';
import { SCAN_LEASE_KEY } from '../../domain/storage-keys';
import { showToast } from './toast';
import { getNormalizedPath, type Work } from '@/site/route';
import { showConfirm } from './modal';
import { ensureOverlayHostMounted } from '../modals/OverlayHost';

const pending = new Set<string>();
let visit = new AbortController();

export function cancelPendingRemovals(): void {
  visit.abort();
  visit = new AbortController();
}

export async function removeSelected(targets: readonly AttentionItem[]): Promise<boolean> {
  const keys = targets.map(t=>t.category+'/'+t.workId);
  if (!keys.length || keys.some(key=>pending.has(key))) return false;
  keys.forEach(key=>pending.add(key));
  const {signal} = visit;
  const page = getNormalizedPath(location.pathname);
  try {
    ensureOverlayHostMounted();
    const titles = targets.slice(0,5).map(t=>'「'+t.title+'」').join('\n');
    const more = targets.length > 5 ? `\n외 ${targets.length-5}개` : '';
    const ok = await showConfirm(`선택한 ${targets.length}개를 책장에서 뺄까요?`,
      `${titles}${more}\n\n선택한 작품과 저장한 진도가 함께 삭제돼요.`, signal);
    if (!ok || signal.aborted || getNormalizedPath(location.pathname) !== page) return false;
    if (TokiStorage.getActiveLease(SCAN_LEASE_KEY) || !deleteWorks(targets)) {
      showToast('스캔 중이거나 목록이 바뀌어 삭제하지 않았어요. 다시 확인해 주세요.');
      return false;
    }
    return true;
  } finally { keys.forEach(key=>pending.delete(key)); }
}

// All entry points use the same confirmation and deletion clocks. Never act on
// a later visit or on a replacement bookmark after an asynchronous confirmation.
export async function removeFromShelf(work: Work): Promise<boolean> {
  const {category,workId} = work;
  const key = category + '/' + workId;
  if (pending.has(key)) return false;
  const before = TokiStore.getWork(category,workId);
  if (!before) return false;
  pending.add(key);
  const { signal } = visit;
  const page = getNormalizedPath(location.pathname);
  try {
    ensureOverlayHostMounted();
    const ok = await showConfirm('책장에서 빼기', '「' + before.title + '」과 함께 저장한 진도를 지울까요?', signal);
    if (!ok || signal.aborted || getNormalizedPath(location.pathname) !== page) return false;
    return deleteWork(work,before.addedAt);
  } finally {
    pending.delete(key);
  }
}
