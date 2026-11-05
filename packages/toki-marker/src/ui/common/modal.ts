import { isMobile } from '../../config/constants';

export function showConfirm(title: string, desc: string = ''): Promise<boolean> {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = `toki-modal-backdrop ${isMobile ? 'toki-mobile' : 'toki-pc'}`;
    backdrop.innerHTML = `
      <div class="toki-modal">
        <div class="toki-modal-title">${title}</div>
        ${desc ? `<div class="toki-modal-desc">${desc}</div>` : ''}
        <div class="toki-modal-btns">
          <button class="toki-modal-btn cancel" id="toki-modal-cancel">취소</button>
          <button class="toki-modal-btn confirm" id="toki-modal-ok">확인</button>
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
          <button class="toki-modal-btn primary" id="toki-import-merge">기존 데이터에 병합</button>
          <button class="toki-modal-btn confirm" id="toki-import-overwrite">기존 데이터 덮어쓰기</button>
          <button class="toki-modal-btn cancel" id="toki-import-cancel">취소</button>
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
