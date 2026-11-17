import { dialogQueueSignal, syncSignalsFromStorage } from '../state/ui-signals';
import { getRawBackupJson, importSyncText } from '../../services/backup';
import { TokiGist } from '../../services/gist-sync';
import { showToast } from './toast';

export function showConfirm(title: string, desc: string = ''): Promise<boolean> {
  return new Promise((resolve) => {
    dialogQueueSignal.value = [
      ...dialogQueueSignal.value,
      { kind: 'confirm', title, desc, resolve }
    ];
  });
}

export function showImportDialog(): Promise<'merge' | 'overwrite' | null> {
  return new Promise((resolve) => {
    dialogQueueSignal.value = [
      ...dialogQueueSignal.value,
      { kind: 'import', resolve }
    ];
  });
}

export function downloadBackupFile(): void {
  const { filename, content } = getRawBackupJson();
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('💾 JSON 파일로 백업되었습니다.', 'success');
}

export function openBackupFileImport(onSuccess?: () => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,.txt';
  input.onchange = (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = (event.target?.result as string) || '';
        const action = await showImportDialog();
        if (!action) return;

        const mode = action === 'overwrite' ? 'overwrite' : 'smart_merge';
        const result = await importSyncText(text, mode);
        syncSignalsFromStorage();

        if (TokiGist.getMode() && !TokiGist.isSecurityMode()) {
          TokiGist.push(true);
        }

        showToast(
          mode === 'overwrite'
            ? `✅ 덮어쓰기 완료 (총 ${result.totalWorkCount}개 작품)`
            : `✅ 스마트 병합 완료 (반영 ${result.importedWorkCount}건 / 총 ${result.totalWorkCount}개 작품)`,
          'success'
        );
        if (onSuccess) onSuccess();
      } catch (err: unknown) {
        console.error('[Backup] File import failed:', err);
        const msg = err instanceof Error ? err.message : '파싱 오류';
        showToast(`❌ 올바르지 않은 백업 파일입니다: ${msg}`, 'error');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}
