import { dialogQueueSignal, syncSignalsFromStorage } from '../state/ui-signals';
import { getRawBackupJson, importSyncText } from '../../services/backup';
import { TokiGist } from '../../services/gist-sync';
import { showToast } from './toast';

export function showConfirm(title: string, desc = '', signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(false);
    const cancel = () => {
      dialogQueueSignal.value = dialogQueueSignal.value.filter(dialog => dialog !== request);
      resolve(false);
    };
    const request = { kind: 'confirm' as const, title, desc, resolve: (confirmed: boolean) => {
      signal?.removeEventListener('abort', cancel);
      resolve(confirmed);
    }};
    signal?.addEventListener('abort',cancel,{once:true});
    dialogQueueSignal.value = [...dialogQueueSignal.value, request];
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
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
  showToast('JSON 백업 파일을 저장했습니다.', 'success');
}

export interface OpenBackupFileImportOptions {
  autoPushToGist?: boolean;
  onSuccess?: () => void;
}

export function openBackupFileImport(options?: OpenBackupFileImportOptions | (() => void)): void {
  const resolvedOpts: OpenBackupFileImportOptions =
    typeof options === 'function' ? { onSuccess: options } : options || {};
  const autoPushToGist = resolvedOpts.autoPushToGist ?? false;

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,.txt';
  input.style.display = 'none';

  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    input.remove();
  };

  if (document.body) {
    document.body.appendChild(input);
  }

  input.addEventListener('cancel', cleanup, { once: true });
  input.onchange = (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    cleanup();
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => {
      showToast('백업 파일을 읽는 중 오류가 발생했습니다.', 'error');
    };
    reader.onload = async (event) => {
      try {
        const text = (event.target?.result as string) || '';
        const action = await showImportDialog();
        if (!action) return;

        const mode = action === 'overwrite' ? 'overwrite' : 'smart_merge';
        const result = await importSyncText(text, mode);
        syncSignalsFromStorage();

        if (autoPushToGist && TokiGist.getMode() && !TokiGist.isSecurityMode()) {
          void TokiGist.push(true, { skipPrePull: mode === 'overwrite' && !result.isDelta });
        }

        const deltaTag = result.isDelta ? '변경분 ' : '';
        const delTag = result.deletedAppliedCount > 0 ? `, 삭제 ${result.deletedAppliedCount}건 반영` : '';
        showToast(
          mode === 'overwrite'
            ? `${deltaTag}덮어쓰기 완료! (총 ${result.totalWorkCount}개 작품)`
            : `${deltaTag}스마트 병합 완료! (작품 ${result.importedWorkCount}건 병합${delTag} / 총 ${result.totalWorkCount}개)`,
          'success'
        );
        if (resolvedOpts.onSuccess) resolvedOpts.onSuccess();
      } catch (err: unknown) {
        console.error('[Backup] File import failed:', err);
        const msg = err instanceof Error ? err.message : '파싱 오류';
        showToast(`올바르지 않은 백업 파일입니다: ${msg}`, 'error');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}
