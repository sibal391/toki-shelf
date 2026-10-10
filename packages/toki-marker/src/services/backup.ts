import { TokiStorage } from '../storage/gm-storage';
import { TokiStore } from './store';
import { TokiDBMapper } from '../storage/db-mapper';
import { ensureStructure } from '../parser/series-parser';
import { showToast } from '../ui/common/toast';
import { showImportDialog } from '../ui/common/modal';
import { STORAGE_KEY } from '../config/storage-keys';
import { CATEGORIES } from '../config/constants';
import type { BookmarkCollection } from '../types/bookmark';

export function exportData(): void {
  const data = TokiStorage.getItem(STORAGE_KEY) || '{}';
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const pad = (n: number) => n.toString().padStart(2, '0');
  const now = new Date();
  a.download = `toki_bookmarks_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('데이터가 백업되었습니다.', 'success');
}

export function importData(onSuccess?: () => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        if (typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid JSON');

        const sanitizedData = ensureStructure(parsed);
        const runtimeData = TokiDBMapper.deserialize(sanitizedData);
        const now = Date.now();

        for (const cat of CATEGORIES) {
          for (const key of Object.keys(runtimeData[cat])) {
            const item = runtimeData[cat][key];
            if (!item.addedAt) item.addedAt = now;
            if (!item.latestUpdatedAt) item.latestUpdatedAt = now;
          }
        }

        const action = await showImportDialog();
        if (!action) return;

        if (action === 'overwrite') {
          TokiStore.saveBookmarks(runtimeData);
          showToast('데이터 덮어쓰기 완료', 'success');
        } else if (action === 'merge') {
          const local = TokiStore.getBookmarks();
          const merged: BookmarkCollection = {
            manhwa: Object.assign({}, local.manhwa, runtimeData.manhwa),
            webtoon: Object.assign({}, local.webtoon, runtimeData.webtoon),
            novel: Object.assign({}, local.novel, runtimeData.novel)
          };
          TokiStore.saveBookmarks(merged);
          showToast('데이터 병합 완료', 'success');
        }

        if (onSuccess) onSuccess();
      } catch {
        showToast('올바르지 않은 파일입니다.', 'error');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}
