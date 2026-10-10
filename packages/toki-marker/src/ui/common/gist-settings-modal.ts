import { TokiStorage } from '../../storage/gm-storage';
import { TokiGist } from '../../services/gist-sync';
import { showToast } from './toast';
import { showConfirm, showImportDialog } from './modal';
import { DIRTY_KEY } from '../../config/storage-keys';

export function showGistSettingsModal(onListRefresh?: () => void): void {
  const oldModal = document.querySelector('.toki-sync-modal-bg');
  if (oldModal) oldModal.remove();

  const isSync = TokiGist.getMode();
  const bg = document.createElement('div');
  bg.className = 'toki-sync-modal-bg';
  bg.innerHTML = `
    <div class="toki-sync-modal-box">
      <div class="toki-sync-title">
        ☁️ 웹 동기화
        <span class="status-toggle ${isSync ? 'on' : ''}" id="toki-sync-toggle" title="클릭하여 연결 상태 전환">
          ${isSync ? '연결됨' : '미연결'}
        </span>
      </div>
      <div class="toki-sync-desc">
        GitHub Gist를 활용해 기기간 북마크를 공유합니다.
      </div>
      <details style="margin-bottom:15px; font-size:12px; line-height:1.6; cursor:pointer;">
        <summary style="font-weight:bold; margin-bottom:4px; color:var(--toki-text-sub);">📖 토큰 발급 방법 (Classic)</summary>
        <ol style="padding-left:18px; margin:8px 0; color:var(--toki-text-sub); font-size:11px;">
          <li>GitHub Settings → Developer settings</li>
          <li>Personal access tokens → Tokens (classic)</li>
          <li>Generate new token → <b>gist</b> 권한 체크 ✅</li>
        </ol>
      </details>
      <input type="password" id="toki-sync-token" class="toki-sync-input" placeholder="GitHub Access Token (classic)" value="${TokiGist.getToken() || ''}">
      
      <div id="toki-sync-rate-status" style="margin-bottom:15px; padding:12px; background:var(--toki-bg-sub); border:1px solid var(--toki-border); border-radius:8px; font-size:12px; display:none; box-sizing:border-box; transition: all 0.3s ease;">
        <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-weight:bold; color:var(--toki-text-sub); white-space:nowrap; gap:8px;">
          <span style="flex-shrink:0;">요청 제한 잔여:</span>
          <span id="toki-rate-remaining-val" style="white-space:nowrap; text-align:right;">-</span>
        </div>
        <div style="display:flex; justify-content:space-between; font-weight:bold; color:var(--toki-text-sub); white-space:nowrap; gap:8px;">
          <span style="flex-shrink:0;">제한 리셋 대기:</span>
          <span id="toki-rate-reset-val" style="white-space:nowrap; text-align:right;">-</span>
        </div>
      </div>

      <div style="margin-bottom:20px; display:flex; align-items:center; justify-content:space-between; font-size:13px; font-weight:bold; color:var(--toki-text-sub);">
        <span>🔔 자동 스캔 알림 받기</span>
        <label class="toki-pin-toggle" style="padding:4px 8px; border-radius:6px; font-size:12px; margin:0;">
          <input type="checkbox" id="toki-auto-notice-toggle" ${TokiStorage.getItem('toki_auto_scan_notice') !== 'false' ? 'checked' : ''}> 활성화
        </label>
      </div>
      <div class="toki-sync-btns">
        <button class="toki-sync-btn cancel" id="toki-sync-close">닫기</button>
        <button class="toki-sync-btn primary" id="toki-sync-pull" ${!isSync ? 'disabled' : ''}>지금 풀</button>
        <button class="toki-sync-btn success" id="toki-sync-push" ${!isSync ? 'disabled' : ''}>지금 푸시</button>
      </div>
    </div>
  `;
  document.body.appendChild(bg);

  let rateTimer: any = null;

  const close = () => {
    if (rateTimer) clearInterval(rateTimer);
    bg.remove();
  };
  bg.onclick = (e) => {
    if (e.target === bg) close();
  };
  document.getElementById('toki-sync-close')?.addEventListener('click', close);

  const formatDuration = (ms: number) => {
    const totalSecs = Math.max(0, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    return `${pad(mins)}:${pad(secs)}`;
  };

  const updateRateUI = () => {
    const statusDiv = document.getElementById('toki-sync-rate-status');
    const remSpan = document.getElementById('toki-rate-remaining-val');
    const resetSpan = document.getElementById('toki-rate-reset-val');
    const btnPull = document.getElementById('toki-sync-pull') as HTMLButtonElement | null;
    const btnPush = document.getElementById('toki-sync-push') as HTMLButtonElement | null;
    if (!statusDiv || !remSpan || !resetSpan) return;

    const isSyncEnabled = TokiGist.getMode();
    if (!isSyncEnabled || !TokiGist.getToken()) {
      statusDiv.style.display = 'none';
      return;
    }

    const rate = TokiGist.getRateLimit();
    if (rate.remaining === -1) {
      statusDiv.style.display = 'none';
      return;
    }

    statusDiv.style.display = 'block';
    remSpan.innerText = `${rate.remaining} / ${rate.limit}`;

    const now = TokiGist.getNow();
    if (TokiGist.isFallbackMode() && now < rate.reset) {
      statusDiv.style.borderLeft = '4px solid #ff4757';
      const diff = rate.reset - now;
      resetSpan.innerHTML = `<span style="color:#ff4757; font-weight:900;">⌛ ~ ${formatDuration(diff)}</span> (로컬 모드)`;
      if (btnPull) btnPull.disabled = true;
      if (btnPush) btnPush.disabled = true;
    } else {
      statusDiv.style.borderLeft = '4px solid #0984e3';
      if (rate.reset > now) {
        const diff = rate.reset - now;
        resetSpan.innerHTML = `<span style="color:#2ed573; font-weight:900;">✅ 정상</span> (⌛ ~ ${formatDuration(diff)})`;
      } else {
        resetSpan.innerHTML = `<span style="color:#2ed573; font-weight:900;">✅ 충전 완료</span>`;
      }
      if (TokiGist.isFallbackMode()) {
        TokiGist.checkAndRecoverSync();
      }
      if (btnPull) btnPull.disabled = false;
      if (btnPush) btnPush.disabled = false;
    }
  };

  updateRateUI();
  rateTimer = setInterval(updateRateUI, 1000);

  document.getElementById('toki-auto-notice-toggle')?.addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    TokiStorage.setItem('toki_auto_scan_notice', checked ? 'true' : 'false');
    showToast(checked ? '🔔 자동 스캔 알림이 활성화되었습니다.' : '🔕 자동 스캔 알림이 비활성화되었습니다.', 'success');
  });

  document.getElementById('toki-sync-toggle')?.addEventListener('click', async () => {
    const tokenInput = (document.getElementById('toki-sync-token') as HTMLInputElement).value.trim();
    if (TokiGist.getMode()) {
      if (await showConfirm('⚠️ 동기화 해제', '연결을 해제하시겠습니까? 토큰 정보가 삭제됩니다.')) {
        TokiGist.disable();
        showToast('동기화 비활성화됨');
        close();
      }
    } else {
      if (!tokenInput) return showToast('토큰을 먼저 입력하세요.', 'error');

      const btnToggle = document.getElementById('toki-sync-toggle')!;
      btnToggle.innerText = '연결 중...';

      TokiGist.setCredentials(tokenInput, undefined);

      try {
        const gists = await TokiGist.request<any[]>({ url: 'https://api.github.com/gists' });
        const foundGist = gists.find((g) => g.files['toki_bookmarks_sync.json']);

        let remoteBookmarkCount = 0;
        if (foundGist) {
          const data = await TokiGist.request({ url: `https://api.github.com/gists/${foundGist.id}` });
          const file = data.files['toki_bookmarks_sync.json'];
          if (file) {
            let content = file.content;
            if (file.truncated || !content) {
              content = await TokiGist.request({ url: file.raw_url });
            }
            const parsed = JSON.parse(content || '{}');
            const remoteNovel = Object.keys(parsed.novel || {}).length;
            const remoteManhwa = Object.keys(parsed.manhwa || {}).length;
            const remoteWebtoon = Object.keys(parsed.webtoon || {}).length;
            remoteBookmarkCount = remoteNovel + remoteManhwa + remoteWebtoon;
          }
        }

        if (foundGist && remoteBookmarkCount > 0) {
          const modeChoice = await showImportDialog();
          if (modeChoice === 'merge') {
            TokiGist.setCredentials(tokenInput, foundGist.id);
            TokiGist.enable();
            const pullSuccess = await TokiGist.pull({ forceOverwrite: false });
            if (pullSuccess) {
              TokiGist.push(true);
              showToast('웹 동기화 연결 성공 (데이터 병합 완료)!', 'success');
              TokiStorage.setItem(DIRTY_KEY, '1');
              if (onListRefresh) onListRefresh();
              close();
            } else {
              TokiGist.disable();
              showToast('❌ 데이터 병합 실패: 네트워크 확인', 'error');
              btnToggle.innerText = '미연결';
            }
          } else if (modeChoice === 'overwrite') {
            TokiGist.setCredentials(tokenInput, foundGist.id);
            TokiGist.enable();
            const pullSuccess = await TokiGist.pull({ forceOverwrite: true });
            if (pullSuccess) {
              showToast('웹 동기화 연결 성공 (로컬 데이터 덮어쓰기 완료)!', 'success');
              TokiStorage.setItem(DIRTY_KEY, '1');
              if (onListRefresh) onListRefresh();
              close();
            } else {
              TokiGist.disable();
              showToast('❌ 데이터 오버라이트 실패: 네트워크 확인', 'error');
              btnToggle.innerText = '미연결';
            }
          } else {
            TokiGist.disable();
            btnToggle.innerText = '미연결';
            showToast('연동이 취소되었습니다.');
          }
        } else {
          TokiGist.enable();
          const success = await TokiGist.pull();
          if (success) {
            showToast('웹 동기화 연결 성공!', 'success');
            TokiGist.push(true);
            TokiStorage.setItem(DIRTY_KEY, '1');
            if (onListRefresh) onListRefresh();
            close();
          } else {
            TokiGist.disable();
            showToast('오류: 토큰 권한 또는 네트워크 확인', 'error');
            btnToggle.innerText = '미연결';
          }
        }
      } catch (err) {
        console.error('Initial bind failed:', err);
        TokiGist.disable();
        showToast('오류: 토큰 권한 또는 네트워크 확인', 'error');
        btnToggle.innerText = '미연결';
      }
    }
  });

  document.getElementById('toki-sync-pull')?.addEventListener('click', async () => {
    const token = (document.getElementById('toki-sync-token') as HTMLInputElement).value.trim();
    if (token) TokiGist.setCredentials(token, undefined);

    showToast('☁️ 서버에서 데이터를 가져오는 중...');
    const success = await TokiGist.pull();
    if (success) {
      showToast('✅ 다운로드 완료!', 'success');
      if (onListRefresh) onListRefresh();
    } else {
      showToast('❌ 다운로드 실패', 'error');
    }
  });

  document.getElementById('toki-sync-push')?.addEventListener('click', () => {
    const token = (document.getElementById('toki-sync-token') as HTMLInputElement).value.trim();
    if (token) TokiGist.setCredentials(token, undefined);
    TokiGist.push(true);
  });
}
