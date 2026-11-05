import { TokiStorage } from '../../storage/gm-storage';
import { TokiGist } from '../../services/gist-sync';
import {
  buildSyncPayload,
  exportData,
  exportSyncText,
   getLastSyncAnchorTimestamp,
  importData,
  importSyncText
} from '../../services/backup';
import { formatDateTime } from '../../parser/date-parser';
import { showToast } from './toast';
import { showConfirm, showImportDialog } from './modal';
import { AUTO_SCAN_NOTICE_KEY, DIRTY_KEY } from '../../config/storage-keys';
import type { SyncScope } from '../../types/sync';

export function showGistSettingsModal(onListRefresh?: () => void): void {
  const oldModal = document.querySelector('.toki-sync-modal-bg');
  if (oldModal) oldModal.remove();

  const isSecMode = TokiGist.isSecurityMode();
  const isSync = TokiGist.getMode();
  const anchorTs = getLastSyncAnchorTimestamp();
  const anchorText = anchorTs > 0 ? formatDateTime(anchorTs) : '기록 없음 (전체 내보내기로 자동 전환)';

  const bg = document.createElement('div');
  bg.className = 'toki-sync-modal-bg';
  bg.innerHTML = `
    <div class="toki-sync-modal-box toki-unified-sync-modal">
      <div class="toki-sync-title" style="margin-bottom:8px;">
        <span>☁️ 동기화 및 백업 센터</span>
        <label class="toki-pin-toggle ${isSecMode ? 'sec-active' : ''}" style="padding:5px 10px; border-radius:20px; font-size:12px; margin:0; flex-shrink:0; border-color:${isSecMode ? '#e67e22' : 'var(--toki-border)'}; background:${isSecMode ? 'rgba(230, 126, 34, 0.14)' : 'var(--toki-bg-sub)'}; color:${isSecMode ? '#e67e22' : 'var(--toki-text-sub)'};">
          <input type="checkbox" id="toki-sec-mode-toggle" ${isSecMode ? 'checked' : ''}> 🔒 보안 시설 모드
        </label>
      </div>
      <div class="toki-sec-banner ${isSecMode ? 'active' : ''}" id="toki-sec-banner" style="margin-bottom:14px; padding:9px 12px;">
        <div style="font-size:11.5px; color:${isSecMode ? '#d35400' : 'var(--toki-text-sub)'}; font-weight:${isSecMode ? '700' : '500'}; line-height:1.45;">
          ${
            isSecMode
              ? '🔒 <b>보안 시설 모드 작동 중</b> — 반도체 FAB 등 DLP 감시 환경을 위해 외부 Gist API 통신을 0패킷으로 완벽 차단합니다. 아래 압축 텍스트 브릿지를 사용하세요.'
              : '💡 파일 업로드가 제한된 보안 PC(FAB 등)에서는 우측 상단 <b>🔒 보안 시설 모드</b>를 켜고 아래 압축 텍스트 코드로 안전하게 동기화하세요.'
          }
        </div>
      </div>

      <!-- Section 1: No-File Compressed Text Bridge & File Backup -->
      <div class="toki-sync-section">
        <div class="toki-sync-section-header">
          <span class="toki-sync-section-title">📋 무파일 압축 텍스트 브릿지 & 파일 백업</span>
          <span class="toki-sync-section-sub">기준: ${anchorText}</span>
        </div>

        <div class="toki-transfer-field" style="margin-bottom:8px;">
          <div style="display:flex; gap:8px; align-items:center;">
            <select id="toki-export-scope" class="toki-sync-input" style="margin-bottom:0; padding:8px 10px; font-family:inherit; font-weight:700; font-size:12.5px; flex:1;">
              <option value="delta_auto" selected>⚡ 변경분만 (마지막 동기화 이후 · 권장)</option>
              <option value="delta_12h">🕒 최근 12시간 이내 변경분</option>
              <option value="delta_24h">📅 최근 24시간 이내 변경분</option>
              <option value="delta_7d">🗓️ 최근 7일 이내 변경분</option>
              <option value="full">📦 전체 북마크 데이터 (Full)</option>
            </select>
            <button type="button" class="toki-sync-btn primary" id="toki-btn-gen-code" style="padding:8px 12px; white-space:nowrap; flex-shrink:0;">
              📋 코드 생성·복사
            </button>
            <button type="button" class="toki-sync-btn" id="toki-btn-export-file" style="padding:8px 10px; white-space:nowrap; flex-shrink:0;" title="JSON 파일로 기기에 저장">
              💾 파일 저장
            </button>
          </div>
          <div id="toki-export-preview" class="toki-transfer-hint" style="margin-top:5px;"></div>
        </div>

        <div id="toki-export-stats" class="toki-transfer-stats" style="display:none;"></div>

        <div class="toki-transfer-field" style="margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <label class="toki-transfer-label" style="margin:0; font-size:12px;">압축 코드 (` +
    '`TM1:...`' +
    `) 또는 JSON 입출력창</label>
            <button type="button" class="toki-mini-btn" id="toki-btn-paste-clip">📋 클립보드 붙여넣기</button>
          </div>
          <textarea id="toki-sync-textarea" class="toki-transfer-textarea" style="height:84px; margin-bottom:0;" placeholder="위 [📋 코드 생성·복사]를 누르면 압축 코드가 생성됩니다.&#10;다른 기기에서 가져올 때는 여기에 TM1:... 코드나 JSON을 붙여넣고 아래 복원 버튼을 누르세요."></textarea>
        </div>

        ${
          isSync && !isSecMode
            ? `
        <label class="toki-transfer-check" style="margin:4px 0 8px 0;">
          <input type="checkbox" id="toki-import-autopush" checked>
          <span>코드 복원 후 연결된 GitHub Gist에도 즉시 푸시</span>
        </label>
        `
            : ''
        }

        <div class="toki-transfer-btn-row">
          <button type="button" class="toki-sync-btn success" id="toki-btn-import-merge" style="flex:1.4; padding:9px 8px;">
            ✨ 스마트 병합 복원 (권장)
          </button>
          <button type="button" class="toki-sync-btn" id="toki-btn-import-overwrite" style="flex:0.8; padding:9px 6px;">
            ⚠️ 덮어쓰기
          </button>
          <button type="button" class="toki-sync-btn" id="toki-btn-import-file" style="flex:0.8; padding:9px 6px;" title="백업 파일(.json/.txt)에서 불러오기">
            📂 파일 열기
          </button>
        </div>
      </div>

      <!-- Section 2: GitHub Gist Auto Web Sync -->
      <div class="toki-sync-section" id="toki-gist-controls-wrap" style="margin-bottom:14px; ${isSecMode ? 'opacity:0.45; pointer-events:none;' : ''}">
        <div class="toki-sync-section-header" style="margin-bottom:8px;">
          <span class="toki-sync-section-title">☁️ GitHub Gist 자동 웹 동기화</span>
          <span class="status-toggle ${isSync ? 'on' : ''}" id="toki-sync-toggle" title="클릭하여 연결 상태 전환">
            ${isSecMode ? '🔒 보안 차단됨' : isSync ? '연결됨 (클릭 시 해제)' : '미연결 (클릭 시 연결)'}
          </span>
        </div>

        <details style="margin-bottom:8px; font-size:11.5px; line-height:1.5; cursor:pointer;">
          <summary style="font-weight:bold; color:var(--toki-text-sub);">📖 GitHub Personal Access Token (classic) 발급 방법</summary>
          <ol style="padding-left:18px; margin:6px 0; color:var(--toki-text-sub); font-size:11px;">
            <li>GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)</li>
            <li>Generate new token → <b>gist</b> 권한 체크 ✅ 후 발급된 토큰 입력</li>
          </ol>
        </details>

        <div style="display:flex; gap:8px; align-items:center; margin-bottom:8px;">
          <input type="password" id="toki-sync-token" class="toki-sync-input" style="margin-bottom:0; padding:9px 10px; flex:1;" placeholder="GitHub Access Token (ghp_...)" value="${TokiGist.getToken() || ''}" ${isSecMode ? 'disabled' : ''}>
          <button type="button" class="toki-sync-btn primary" id="toki-sync-pull" style="padding:9px 12px; white-space:nowrap;" ${!isSync || isSecMode ? 'disabled' : ''}>⬇️ 지금 풀</button>
          <button type="button" class="toki-sync-btn success" id="toki-sync-push" style="padding:9px 12px; white-space:nowrap;" ${!isSync || isSecMode ? 'disabled' : ''}>⬆️ 지금 푸시</button>
        </div>

        <div id="toki-sync-rate-status" style="padding:9px 12px; background:var(--toki-bg); border:1px solid var(--toki-border); border-radius:8px; font-size:11.5px; display:none; box-sizing:border-box;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
            <div style=" font-weight:bold; color:var(--toki-text-sub);">
              API 잔여 한도: <span id="toki-rate-remaining-val" style="color:var(--toki-text); font-weight:900;">-</span>
            </div>
            <div style="font-weight:bold; color:var(--toki-text-sub);">
              상태: <span id="toki-rate-reset-val">-</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding-top:4px;">
        <label class="toki-pin-toggle" style="padding:6px 10px; border-radius:6px; font-size:12px; margin:0; color:var(--toki-text-sub); background:var(--toki-bg-sub); border-color:var(--toki-border);">
          <input type="checkbox" id="toki-auto-notice-toggle" ${TokiStorage.getItem(AUTO_SCAN_NOTICE_KEY) !== 'false' ? 'checked' : ''}> 🔔 백그라운드 스캔 알림
        </label>
        <button type="button" class="toki-sync-btn cancel" id="toki-sync-close" style="padding:9px 24px;">닫기</button>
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

  // --- Section 1 Logic: Text Bridge & File Backup ---
  const scopeSelect = document.getElementById('toki-export-scope') as HTMLSelectElement | null;
  const previewEl = document.getElementById('toki-export-preview');
  const statsEl = document.getElementById('toki-export-stats');
  const codeArea = document.getElementById('toki-sync-textarea') as HTMLTextAreaElement | null;

  const updateScopePreview = () => {
    if (!scopeSelect || !previewEl) return;
    const scope = (scopeSelect.value || 'delta_auto') as SyncScope;
    const payload = buildSyncPayload(scope);
    const { isDelta, sinceTimestamp, workCount, deletedCount } = payload._meta;
    if (isDelta && sinceTimestamp > 0) {
      previewEl.innerHTML = `선택 범위 대상: 작품 <b>${workCount}개</b> / 삭제 기록 <b>${deletedCount}개</b> <span style="opacity:0.8;">(${formatDateTime(sinceTimestamp)} 이후 변경분)</span>`;
    } else {
      previewEl.innerHTML = `선택 범위 대상: 전체 작품 <b>${workCount}개</b> / 삭제 기록 <b>${deletedCount}개</b>`;
    }
  };

  scopeSelect?.addEventListener('change', updateScopePreview);
  updateScopePreview();

  document.getElementById('toki-btn-gen-code')?.addEventListener('click', async () => {
    if (!scopeSelect || !codeArea) return;
    const scope = (scopeSelect.value || 'delta_auto') as SyncScope;
    try {
      const res = await exportSyncText(scope);
      codeArea.value = res.code;
      codeArea.focus();
      codeArea.select();

      if (statsEl) {
        statsEl.style.display = 'block';
        statsEl.innerHTML =
          `✅ <b>압축 완료:</b> 작품 <b>${res.workCount}개</b>` +
          (res.deletedCount > 0 ? `, 삭제 <b>${res.deletedCount}개</b>` : '') +
          ` | 원본 ${res.rawLength.toLocaleString()}자 → <b>${res.compressedLength.toLocaleString()}자</b> (${res.compressionRatio}% 절감)`;
      }

      let copied = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(res.code);
          copied = true;
        } catch {
          copied = false;
        }
      }
      if (!copied) {
        try {
          copied = document.execCommand('copy');
        } catch {
          copied = false;
        }
      }

      showToast(
        copied
          ? `📋 압축 텍스트 코드(${res.compressedLength.toLocaleString()}자)가 클립보드에 복사되었습니다!`
          : '📋 압축 코드가 생성되었습니다. 텍스트를 복사해 전달하세요.',
        'success'
      );
    } catch (err: any) {
      console.error('[SyncModal] Export code failed:', err);
      showToast(`❌ 코드 생성 실패: ${err?.message || '오류'}`, 'error');
    }
  });

  document.getElementById('toki-btn-export-file')?.addEventListener('click', () => {
    exportData();
  });

  document.getElementById('toki-btn-paste-clip')?.addEventListener('click', async () => {
    if (!codeArea) return;
    if (!navigator.clipboard?.readText) {
      showToast('브라우저 권한상 자동 붙여넣기가 지원되지 않습니다. 직접 붙여넣어 주세요.', 'error');
      codeArea.focus();
      return;
    }
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        showToast('클립보드가 비어 있습니다.', 'error');
        return;
      }
      codeArea.value = clipText.trim();
      showToast('📋 클립보드에서 코드를 붙여넣었습니다.', 'success');
    } catch {
      showToast('클립보드 읽기 권한이 거부되었습니다. 직접 Ctrl+V로 붙여넣어 주세요.', 'error');
      codeArea.focus();
    }
  });

  const runTextImport = async (mode: 'smart_merge' | 'overwrite') => {
    if (!codeArea) return;
    const rawText = codeArea.value.trim();
    if (!rawText) {
      showToast('복원할 압축 코드(TM1:...) 또는 JSON 텍스트를 먼저 입력창에 붙여넣으세요.', 'error');
      codeArea.focus();
      return;
    }

    if (mode === 'overwrite') {
      const ok = await showConfirm(
        '⚠️ 덮어쓰기 확인',
        '전체 데이터 코드는 기존 북마크를 덮어쓰며, 변경분(Delta) 코드는 충돌 항목을 가져온 코드 기준으로 강제 덮어씁니다. 계속하시겠습니까?'
      );
      if (!ok) return;
    }

    try {
      const res = await importSyncText(rawText, mode);
      const autoPushEl = document.getElementById('toki-import-autopush') as HTMLInputElement | null;
      if (autoPushEl?.checked && TokiGist.getMode() && !TokiGist.isSecurityMode()) {
        TokiGist.push(true);
      }

      const deltaTag = res.isDelta ? '변경분 ' : '';
      const delTag = res.deletedAppliedCount > 0 ? `, 삭제 ${res.deletedAppliedCount}건 반영` : '';
      showToast(
        mode === 'smart_merge'
          ? `✅ ${deltaTag}스마트 병합 완료! (작품 ${res.importedWorkCount}건 병합${delTag} / 총 ${res.totalWorkCount}개)`
          : `✅ ${deltaTag}덮어쓰기 복원 완료! (총 ${res.totalWorkCount}개 작품)`,
        'success'
      );

      updateScopePreview();
      if (onListRefresh) onListRefresh();
    } catch (err: any) {
      console.error('[SyncModal] Import code failed:', err);
      showToast(`❌ 코드 복원 실패: ${err?.message || '데이터 형식을 확인하세요.'}`, 'error');
    }
  };

  document.getElementById('toki-btn-import-merge')?.addEventListener('click', () => runTextImport('smart_merge'));
  document.getElementById('toki-btn-import-overwrite')?.addEventListener('click', () => runTextImport('overwrite'));
  document.getElementById('toki-btn-import-file')?.addEventListener('click', () => {
    importData(() => {
      updateScopePreview();
      if (onListRefresh) onListRefresh();
    });
  });

  // --- Section 2 Logic: GitHub Gist Rate Limit & Sync ---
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
    remSpan.innerText = `${rate.remaining.toLocaleString()} / ${rate.limit.toLocaleString()}`;

    const now = TokiGist.getNow();
    if (TokiGist.isFallbackMode() && now < rate.reset) {
      statusDiv.style.borderLeft = '4px solid #ff4757';
      const diff = rate.reset - now;
      resetSpan.innerHTML = `<span style="color:#ff4757; font-weight:900;">⌛ ~ ${formatDuration(diff)}</span> (한도 초과 대기)`;
      if (btnPull) btnPull.disabled = true;
      if (btnPush) btnPush.disabled = true;
    } else {
      statusDiv.style.borderLeft = '4px solid #0984e3';
      if (rate.reset > now) {
        const diff = rate.reset - now;
        resetSpan.innerHTML = `<span style="color:#2ed573; font-weight:900;">✅ 정상</span> (리셋 ⌛ ~ ${formatDuration(diff)})`;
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
    TokiStorage.setItem(AUTO_SCAN_NOTICE_KEY, checked ? 'true' : 'false');
    showToast(checked ? '🔔 자동 스캔 알림이 활성화되었습니다.' : '🔕 자동 스캔 알림이 비활성화되었습니다.', 'success');
  });

  document.getElementById('toki-sec-mode-toggle')?.addEventListener('change', (e) => {
    const enabled = (e.target as HTMLInputElement).checked;
    TokiGist.setSecurityMode(enabled);
    showToast(
      enabled
        ? '🔒 보안 시설 모드가 활성화되었습니다. 모든 외부 Gist API 통신이 차단됩니다.'
        : '🔓 보안 시설 모드가 해제되었습니다.',
      'success'
    );
    if (onListRefresh) onListRefresh();
    close();
    showGistSettingsModal(onListRefresh);
  });

  document.getElementById('toki-sync-toggle')?.addEventListener('click', async () => {
    if (TokiGist.isSecurityMode()) return;
    const tokenInput = (document.getElementById('toki-sync-token') as HTMLInputElement).value.trim();
    if (TokiGist.getMode()) {
      if (await showConfirm('⚠️ 동기화 해제', '연결을 해제하시겠습니까? 토큰 정보가 삭제됩니다.')) {
        TokiGist.disable();
        showToast('동기화 비활성화됨');
        if (onListRefresh) onListRefresh();
        close();
        showGistSettingsModal(onListRefresh);
      }
    } else {
      if (!tokenInput) return showToast('토큰을 먼저 입력하세요.', 'error');

      const btnToggle = document.getElementById('toki-sync-toggle')!;
      btnToggle.innerText = '연결 중...';

      TokiGist.setCredentials(tokenInput, undefined);

      try {
        const gists = await TokiGist.request<any[]>({ url: 'https://api.github.com/gists' });
        const foundGist = gists.find((g) => g.files && g.files['toki_bookmarks_sync.json']);

        let remoteBookmarkCount = 0;
        if (foundGist) {
          const data = await TokiGist.request({ url: `https://api.github.com/gists/${foundGist.id}` });
          const file = data.files && data.files['toki_bookmarks_sync.json'];
          if (file) {
            const content = await TokiGist.fetchGistFileContent(file);
            const parsed = JSON.parse(content || '{}');
            const bookmarkRoot = parsed._meta && parsed.bookmarks ? parsed.bookmarks : parsed;
            const remoteNovel = Object.keys(bookmarkRoot.novel || {}).length;
            const remoteManhwa = Object.keys(bookmarkRoot.manhwa || {}).length;
            const remoteWebtoon = Object.keys(bookmarkRoot.webtoon || {}).length;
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
              showGistSettingsModal(onListRefresh);
            } else {
              TokiGist.disable();
              showToast('❌ 데이터 병합 실패: 네트워크 확인', 'error');
              btnToggle.innerText = '미연결 (클릭 시 연결)';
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
              showGistSettingsModal(onListRefresh);
            } else {
              TokiGist.disable();
              showToast('❌ 데이터 오버라이트 실패: 네트워크 확인', 'error');
              btnToggle.innerText = '미연결 (클릭 시 연결)';
            }
          } else {
            TokiGist.disable();
            btnToggle.innerText = '미연결 (클릭 시 연결)';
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
            showGistSettingsModal(onListRefresh);
          } else {
            TokiGist.disable();
            showToast('오류: 토큰 권한 또는 네트워크 확인', 'error');
            btnToggle.innerText = '미연결 (클릭 시 연결)';
          }
        }
      } catch (err) {
        console.error('Initial bind failed:', err);
        TokiGist.disable();
        showToast('오류: 토큰 권한 또는 네트워크 확인', 'error');
        btnToggle.innerText = '미연결 (클릭 시 연결)';
      }
    }
  });

  document.getElementById('toki-sync-pull')?.addEventListener('click', async () => {
    const token = (document.getElementById('toki-sync-token') as HTMLInputElement).value.trim();
    if (token && token !== TokiGist.getToken()) {
      TokiGist.setCredentials(token, undefined);
    }

    showToast('☁️ 서버에서 데이터를 가져오는 중...');
    const success = await TokiGist.pull();
    updateRateUI();
    updateScopePreview();
    if (success) {
      showToast('✅ 다운로드 완료!', 'success');
      if (onListRefresh) onListRefresh();
    } else {
      showToast('❌ 다운로드 실패', 'error');
    }
  });

  document.getElementById('toki-sync-push')?.addEventListener('click', () => {
    const token = (document.getElementById('toki-sync-token') as HTMLInputElement).value.trim();
    if (token && token !== TokiGist.getToken()) {
      TokiGist.setCredentials(token, undefined);
    }
    TokiGist.push(true);
    setTimeout(() => {
      updateRateUI();
      updateScopePreview();
    }, 600);
  });
}
