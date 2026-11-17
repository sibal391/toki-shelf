import { isMobile } from '../../domain/constants';
import { escapeHtml } from '../../parsers/sanitize';
import { getRawBackupJson, importSyncText } from '../../services/backup';
import { TokiGist } from '../../services/gist-sync';
import { showToast } from './toast';

export function showConfirm(title: string, desc: string = ''): Promise<boolean> {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = `toki-modal-backdrop ${isMobile ? 'toki-mobile' : 'toki-pc'}`;
    const formattedDesc = desc ? escapeHtml(desc).replace(/\n/g, '<br>') : '';
    backdrop.innerHTML = `
      <div class="toki-modal">
        <div class="toki-modal-title">${escapeHtml(title)}</div>
        ${formattedDesc ? `<div class="toki-modal-desc">${formattedDesc}</div>` : ''}
        <div class="toki-modal-btns">
          <button type="button" class="toki-modal-btn cancel" id="toki-modal-cancel">취소</button>
          <button type="button" class="toki-modal-btn confirm" id="toki-modal-ok">확인</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.querySelector('#toki-modal-ok')?.addEventListener('click', () => {
      backdrop.remove();
      resolve(true);
    });
    backdrop.querySelector('#toki-modal-cancel')?.addEventListener('click', () => {
      backdrop.remove();
      resolve(false);
    });
  });
}

export function showImportDialog(): Promise<'merge' | 'overwrite' | null> {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = `toki-modal-backdrop ${isMobile ? 'toki-mobile' : 'toki-pc'}`;
    backdrop.innerHTML = `
      <div class="toki-modal" style="width:360px;">
        <div class="toki-modal-title">가져오기 설정</div>
        <div class="toki-modal-desc">
          <b>병합</b>: 기존 북마크를 유지하며 합침<br>
          <b>덮어쓰기</b>: 기존 북마크를 모두 삭제함
        </div>
        <div class="toki-modal-btns" style="flex-direction:column;">
          <button type="button" class="toki-modal-btn primary" id="toki-import-merge">기존 데이터에 병합</button>
          <button type="button" class="toki-modal-btn confirm" id="toki-import-overwrite">기존 데이터 덮어쓰기</button>
          <button type="button" class="toki-modal-btn cancel" id="toki-import-cancel">취소</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.querySelector('#toki-import-merge')?.addEventListener('click', () => {
      backdrop.remove();
      resolve('merge');
    });
    backdrop.querySelector('#toki-import-overwrite')?.addEventListener('click', () => {
      backdrop.remove();
      resolve('overwrite');
    });
    backdrop.querySelector('#toki-import-cancel')?.addEventListener('click', () => {
      backdrop.remove();
      resolve(null);
    });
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
