import { useEffect, useRef, useState } from 'preact/hooks';
import { TokiStorage } from '../../infra/gm-storage';
import { TokiGist } from '../../services/gist-sync';
import { TokiPreferences } from '../../services/preferences';
import {
  buildSyncPayload,
  exportSyncText,
  getLastSyncAnchorTimestamp,
  importSyncText
} from '../../services/backup';
import { formatDateTime } from '../../parsers/date';
import { DIRTY_KEY } from '../../domain/storage-keys';
import type { ExportSyncTextResult, SyncScope } from '../../domain/sync';
import {
  compactViewportSignal,
  securityModeSignal,
  storeRevisionSignal,
  syncEnabledSignal,
  syncModalOpenSignal,
  syncSignalsFromStorage
} from '../state/ui-signals';
import {
  IconBell,
  IconCheck,
  IconCloud,
  IconCopy,
  IconDownload,
  IconFolder,
  IconLink,
  IconShield,
  IconUpload,
  IconX
} from '../common/Icons';
import { showToast } from '../common/toast';
import { downloadBackupFile, openBackupFileImport, showConfirm, showImportDialog } from '../common/modal';

function formatCountdown(ms: number): string {
  const totalSecs = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function resolveGistErrorMessage(err: unknown): string {
  const errObj = err && typeof err === 'object' ? (err as { status?: number; message?: string }) : {};
  if (errObj.status === 401) {
    return '인증 실패: 유효하지 않거나 만료된 GitHub 토큰입니다.';
  }
  if (errObj.status === 403) {
    return TokiGist.isRateLimited()
      ? 'GitHub API 호출 한도가 일시 소진되었습니다. 잠시 후 다시 시도하세요.'
      : '권한 거부(403): 토큰에 gist 권한(Scope)이 체크되어 있는지 확인하세요.';
  }
  if (errObj.status === 429) {
    return '요청이 너무 많습니다(429). 잠시 후 다시 시도하세요.';
  }
  return `연결 오류: ${errObj.message || '토큰 권한 또는 네트워크 상태를 확인하세요.'}`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback below
    }
  }
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}

export function SyncCenterModal() {
  const isOpen = syncModalOpenSignal.value;
  if (!isOpen) return null;

  return <SyncCenterModalBody onClose={() => (syncModalOpenSignal.value = false)} />;
}

function SyncCenterModalBody(props: { onClose: () => void }) {
  const _rev = storeRevisionSignal.value;
  void _rev;

  const isCompact = compactViewportSignal.value;
  const isSecMode = securityModeSignal.value;
  const isSync = syncEnabledSignal.value;

  const [scope, setScope] = useState<SyncScope>('delta_auto');
  const [syncText, setSyncText] = useState<string>('');
  const [exportStats, setExportStats] = useState<ExportSyncTextResult | null>(null);
  const [autoPushAfterImport, setAutoPushAfterImport] = useState<boolean>(true);
  const [tokenInput, setTokenInput] = useState<string>('');
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [autoNotice, setAutoNotice] = useState<boolean>(() => TokiPreferences.getAutoScanNotice());
  const [nowTick, setNowTick] = useState<number>(() => TokiGist.getNow());

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const tokenInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTick(TokiGist.getNow());
      if (TokiGist.isFallbackMode() && !TokiGist.isRateLimited() && TokiGist.getMode()) {
        void TokiGist.checkAndRecoverSync();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const stopHostKeys = (e: KeyboardEvent) => {
    e.stopPropagation();
  };

  const anchorTs = getLastSyncAnchorTimestamp();
  const anchorText = anchorTs > 0 ? formatDateTime(anchorTs) : '기록 없음 (전체 내보내기 자동 전환)';

  const previewPayload = buildSyncPayload(scope);
  const { isDelta, sinceTimestamp, workCount, deletedCount } = previewPayload._meta;

  const rate = TokiGist.getRateLimit();
  const showRateBox = isSync && TokiGist.hasToken() && rate.remaining !== -1;
  const isRateLimited = TokiGist.isRateLimited();

  const tokenPlaceholder = TokiGist.hasToken()
    ? isCompact
      ? `저장됨 (${TokiGist.getMaskedToken()}) · 변경 시 입력`
      : `저장된 토큰 (${TokiGist.getMaskedToken()}) — 변경 시 새 토큰 입력`
    : 'GitHub Access Token (ghp_...)';

  const connectBtnLabel = isConnecting
    ? '연결 확인 중...'
    : isCompact
      ? '토큰 검증 및 Gist 동기화 연결'
      : '토큰 연결';

  const handleGenerateCode = async () => {
    try {
      const res = await exportSyncText(scope);
      setSyncText(res.code);
      setExportStats(res);
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
        textareaRef.current?.select();
      });

      const copied = await copyTextToClipboard(res.code);
      showToast(
        copied
          ? `압축 텍스트 코드(${res.compressedLength.toLocaleString()}자)가 클립보드에 복사되었습니다.`
          : '압축 코드가 생성되었습니다. 텍스트를 복사해 전달하세요.',
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '오류';
      showToast(`코드 생성 실패: ${msg}`, 'error');
    }
  };

  const handlePasteClipboard = async () => {
    if (!navigator.clipboard?.readText) {
      showToast('브라우저 권한상 자동 붙여넣기가 지원되지 않습니다. 직접 붙여넣어 주세요.', 'error');
      textareaRef.current?.focus();
      return;
    }
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        showToast('클립보드가 비어 있습니다.', 'error');
        return;
      }
      setSyncText(clipText.trim());
      showToast('클립보드에서 코드를 붙여넣었습니다.', 'success');
    } catch {
      showToast('클립보드 읽기 권한이 거부되었습니다. 직접 붙여넣어 주세요.', 'error');
      textareaRef.current?.focus();
    }
  };

  const handleImportCode = async (mode: 'smart_merge' | 'overwrite') => {
    const raw = syncText.trim();
    if (!raw) {
      showToast('복원할 압축 코드(TM1:...) 또는 JSON 텍스트를 먼저 입력창에 붙여넣으세요.', 'error');
      textareaRef.current?.focus();
      return;
    }

    if (mode === 'overwrite') {
      const ok = await showConfirm(
        '덮어쓰기 확인',
        '전체 데이터 코드는 기존 북마크를 덮어쓰며, 변경분(Delta) 코드는 충돌 항목을 가져온 코드 기준으로 강제 덮어씁니다. 계속하시겠습니까?'
      );
      if (!ok) return;
    }

    try {
      const res = await importSyncText(raw, mode);
      syncSignalsFromStorage();

      if (autoPushAfterImport && TokiGist.getMode() && !TokiGist.isSecurityMode()) {
        TokiGist.push(true);
      }

      const deltaTag = res.isDelta ? '변경분 ' : '';
      const delTag = res.deletedAppliedCount > 0 ? `, 삭제 ${res.deletedAppliedCount}건 반영` : '';
      showToast(
        mode === 'smart_merge'
          ? `${deltaTag}스마트 병합 완료! (작품 ${res.importedWorkCount}건 병합${delTag} / 총 ${res.totalWorkCount}개)`
          : `${deltaTag}덮어쓰기 복원 완료! (총 ${res.totalWorkCount}개 작품)`,
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '데이터 형식을 확인하세요.';
      showToast(`코드 복원 실패: ${msg}`, 'error');
    }
  };

  const handleSecurityToggle = () => {
    const next = !isSecMode;
    TokiGist.setSecurityMode(next);
    syncSignalsFromStorage();
    showToast(
      next
        ? '보안 시설 모드가 활성화되었습니다. 모든 외부 Gist API 통신이 차단됩니다.'
        : '보안 시설 모드가 해제되었습니다.',
      'success'
    );
  };

  const handleAutoNoticeToggle = () => {
    const next = !autoNotice;
    setAutoNotice(next);
    TokiPreferences.setAutoScanNotice(next);
    showToast(
      next ? '자동 스캔 알림이 활성화되었습니다.' : '자동 스캔 알림이 비활성화되었습니다.',
      'success'
    );
  };

  const applyInitialSync = async (opts: { token: string; gistId?: string; mode: 'merge' | 'overwrite' | 'fresh' }) => {
    TokiGist.setCredentials(opts.token, opts.gistId);
    TokiGist.enable();
    const pullSuccess = await TokiGist.pull({
      forceOverwrite: opts.mode === 'overwrite',
      waitLock: true,
      ignoreETag: true
    });
    if (!pullSuccess) {
      TokiGist.disable();
      setIsConnecting(false);
      syncSignalsFromStorage();
      showToast('초기 동기화 실패: 네트워크 또는 토큰 권한을 확인하세요.', 'error');
      return;
    }
    if (opts.mode !== 'overwrite') {
      TokiGist.push(true);
    }
    setTokenInput('');
    setIsConnecting(false);
    TokiStorage.setItem(DIRTY_KEY, '1');
    syncSignalsFromStorage();

    const msgMap = {
      merge: '웹 동기화 연결 성공 (데이터 병합 완료)!',
      overwrite: '웹 동기화 연결 성공 (로컬 데이터 덮어쓰기 완료)!',
      fresh: '웹 동기화 연결 성공!'
    };
    showToast(msgMap[opts.mode], 'success');
  };

  const handleToggleOrConnect = async () => {
    if (isSecMode || isConnecting) return;

    if (TokiGist.getMode()) {
      if (await showConfirm('동기화 해제', '연결을 해제하시겠습니까? 저장된 토큰 정보가 제거됩니다.')) {
        TokiGist.disable();
        setTokenInput('');
        syncSignalsFromStorage();
        showToast('동기화 비활성화됨');
      }
      return;
    }

    const effectiveToken = TokiGist.sanitizeToken(tokenInput) || TokiGist.getToken();
    if (!effectiveToken) {
      showToast('GitHub Access Token(ghp_...)을 먼저 입력하세요.', 'error');
      tokenInputRef.current?.focus();
      return;
    }

    setIsConnecting(true);
    TokiGist.setCredentials(effectiveToken, undefined);

    try {
      const { gistId, remoteBookmarkCount } = await TokiGist.inspectRemoteGist();
      if (gistId && remoteBookmarkCount > 0) {
        const modeChoice = await showImportDialog();
        if (modeChoice === 'merge' || modeChoice === 'overwrite') {
          await applyInitialSync({ token: effectiveToken, gistId, mode: modeChoice });
        } else {
          TokiGist.disable();
          setIsConnecting(false);
          syncSignalsFromStorage();
          showToast('연동이 취소되었습니다.');
        }
      } else {
        await applyInitialSync({ token: effectiveToken, gistId: gistId ?? undefined, mode: 'fresh' });
      }
    } catch (err: unknown) {
      TokiGist.disable();
      setIsConnecting(false);
      syncSignalsFromStorage();
      showToast(resolveGistErrorMessage(err), 'error');
    }
  };

  const handleManualPull = async () => {
    const typed = TokiGist.sanitizeToken(tokenInput);
    if (typed && typed !== TokiGist.getToken()) {
      TokiGist.setCredentials(typed, undefined);
      setTokenInput('');
    }
    showToast('서버에서 데이터를 가져오는 중...');
    const success = await TokiGist.pull({ waitLock: true });
    setNowTick(TokiGist.getNow());
    syncSignalsFromStorage();
    if (success) {
      showToast('다운로드 완료!', 'success');
    } else {
      showToast('다운로드 실패: 토큰 권한 또는 네트워크 확인', 'error');
    }
  };

  const handleManualPush = () => {
    const typed = TokiGist.sanitizeToken(tokenInput);
    if (typed && typed !== TokiGist.getToken()) {
      TokiGist.setCredentials(typed, undefined);
      setTokenInput('');
    }
    TokiGist.push(true);
    setTimeout(() => {
      setNowTick(TokiGist.getNow());
      syncSignalsFromStorage();
    }, 600);
  };

  return (
    <div
      className="toki-sync-modal-bg"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div className="toki-sync-modal-box" onKeyDown={stopHostKeys} onKeyUp={stopHostKeys}>
        <div className="toki-sync-modal-head">
          <div className="toki-sheet-handle" />

          <div className="toki-sync-title">
            <div className="toki-sync-title-left">
              <IconCloud size={19} />
              <span>동기화 및 백업 센터</span>
            </div>
            <div className="toki-sync-title-right">
              <button
                type="button"
                className={`toki-ctrl-btn ${isSecMode ? 'active' : ''}`}
                style={{
                  height: '32px',
                  padding: '0 10px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  borderColor: isSecMode ? 'rgba(217, 119, 6, 0.5)' : undefined,
                  background: isSecMode ? 'var(--toki-amber-soft)' : undefined,
                  color: isSecMode ? 'var(--toki-amber)' : undefined
                }}
                aria-pressed={isSecMode}
                onClick={handleSecurityToggle}
              >
                <IconShield size={13} />
                <span>보안 모드</span>
              </button>
              <button
                type="button"
                className="toki-icon-close-btn"
                aria-label="닫기"
                onClick={props.onClose}
              >
                <IconX size={15} />
              </button>
            </div>
          </div>
        </div>

        <div className="toki-sync-modal-body">
          <div className={`toki-sec-banner ${isSecMode ? 'active' : ''}`}>
          {isSecMode ? (
            <>
              <b>보안 시설 모드 작동 중</b> — DLP 감시 환경을 위해 외부 Gist API 통신을 0패킷으로 차단합니다. 아래 압축 텍스트 브릿지를 사용하세요.
            </>
          ) : (
            <>
              파일 업로드가 제한된 환경에서는 우측 상단 <b>보안 모드</b>를 켜고 아래 압축 텍스트 코드로 안전하게 기기 간 동기화하세요.
            </>
          )}
        </div>

        <div className="toki-sync-section">
          <div className="toki-sync-section-header">
            <span className="toki-sync-section-title">
              <IconCopy size={14} />
              <span>압축 텍스트 브릿지 & 파일 백업</span>
            </span>
            <span className="toki-sync-section-sub">기준: {anchorText}</span>
          </div>

          <div className="toki-transfer-field">
            <div className="toki-export-controls">
              <select
                className="toki-sync-input toki-export-select"
                value={scope}
                onChange={(e) => setScope((e.currentTarget as HTMLSelectElement).value as SyncScope)}
              >
                <option value="delta_auto">변경분만 (마지막 동기화 이후 · 권장)</option>
                <option value="delta_12h">최근 12시간 이내 변경분</option>
                <option value="delta_24h">최근 24시간 이내 변경분</option>
                <option value="delta_7d">최근 7일 이내 변경분</option>
                <option value="full">전체 북마크 데이터 (Full)</option>
              </select>
              <div className="toki-export-btn-group">
                <button type="button" className="toki-sync-btn primary" onClick={() => void handleGenerateCode()}>
                  <IconCopy size={13} />
                  <span>코드 생성·복사</span>
                </button>
                <button
                  type="button"
                  className="toki-sync-btn"
                  title="JSON 파일로 기기에 저장"
                  onClick={() => downloadBackupFile()}
                >
                  <IconDownload size={13} />
                  <span>파일 저장</span>
                </button>
              </div>
            </div>
            <div className="toki-transfer-hint">
              {isDelta && sinceTimestamp > 0 ? (
                <>
                  선택 범위 대상: 작품 <b>{workCount}개</b> / 삭제 기록 <b>{deletedCount}개</b>{' '}
                  <span style={{ opacity: 0.8 }}>({formatDateTime(sinceTimestamp)} 이후 변경분)</span>
                </>
              ) : (
                <>
                  선택 범위 대상: 전체 작품 <b>{workCount}개</b> / 삭제 기록 <b>{deletedCount}개</b>
                </>
              )}
            </div>
          </div>

          {exportStats && (
            <div className="toki-transfer-stats">
              <b>압축 완료:</b> 작품 <b>{exportStats.workCount}개</b>
              {exportStats.deletedCount > 0 ? (
                <>
                  , 삭제 <b>{exportStats.deletedCount}개</b>
                </>
              ) : null}{' '}
              | 원본 {exportStats.rawLength.toLocaleString()}자 →{' '}
              <b>{exportStats.compressedLength.toLocaleString()}자</b> ({exportStats.compressionRatio}% 절감)
            </div>
          )}

          <div className="toki-transfer-field">
            <div className="toki-transfer-label-row">
              <label className="toki-transfer-label">
                압축 코드 (<code>TM1:...</code>) 또는 JSON 입출력창
              </label>
              <button type="button" className="toki-mini-btn" onClick={() => void handlePasteClipboard()}>
                <IconCopy size={12} />
                <span>붙여넣기</span>
              </button>
            </div>
            <textarea
              ref={textareaRef}
              className="toki-transfer-textarea"
              value={syncText}
              onInput={(e) => setSyncText((e.currentTarget as HTMLTextAreaElement).value)}
              placeholder={
                '위 [코드 생성·복사]를 누르면 압축 코드가 생성됩니다.\n다른 기기에서 가져올 때는 여기에 TM1:... 코드나 JSON을 붙여넣고 아래 복원 버튼을 누르세요.'
              }
            />
          </div>

          {isSync && !isSecMode && (
            <label className="toki-transfer-check">
              <input
                type="checkbox"
                checked={autoPushAfterImport}
                onChange={(e) => setAutoPushAfterImport((e.currentTarget as HTMLInputElement).checked)}
              />
              <span>코드 복원 후 연결된 GitHub Gist에도 즉시 푸시</span>
            </label>
          )}

          <div className="toki-transfer-btn-row">
            <button
              type="button"
              className="toki-sync-btn success btn-merge"
              onClick={() => void handleImportCode('smart_merge')}
            >
              <IconCheck size={14} />
              <span>스마트 병합 복원 (권장)</span>
            </button>
            <button
              type="button"
              className="toki-sync-btn btn-sub"
              onClick={() => void handleImportCode('overwrite')}
            >
              <span>덮어쓰기</span>
            </button>
            <button
              type="button"
              className="toki-sync-btn btn-sub"
              title="백업 파일(.json/.txt)에서 불러오기"
              onClick={() => openBackupFileImport()}
            >
              <IconFolder size={13} />
              <span>파일 열기</span>
            </button>
          </div>
        </div>

        <div
          className="toki-sync-section"
          style={{
            marginBottom: '14px',
            opacity: isSecMode ? 0.45 : 1,
            pointerEvents: isSecMode ? 'none' : 'auto'
          }}
        >
          <div className="toki-sync-section-header" style={{ marginBottom: '8px' }}>
            <span className="toki-sync-section-title">
              <IconCloud size={14} />
              <span>GitHub Gist 자동 웹 동기화</span>
            </span>
            <button
              type="button"
              className={`status-toggle ${isSync ? 'on' : ''}`}
              title="클릭하여 연결 상태 전환"
              onClick={() => void handleToggleOrConnect()}
            >
              {isSecMode
                ? '보안 차단됨'
                : isConnecting
                  ? '연결 확인 중...'
                  : isSync
                    ? '연결됨 (해제)'
                    : '미연결 (연결)'}
            </button>
          </div>

          <details style={{ marginBottom: '8px', fontSize: '11.5px', lineHeight: 1.5, cursor: 'pointer' }}>
            <summary style={{ fontWeight: 700, color: 'var(--toki-text-sub)' }}>
              GitHub Personal Access Token (classic) 발급 방법
            </summary>
            <ol style={{ paddingLeft: '18px', margin: '6px 0', color: 'var(--toki-text-sub)', fontSize: '11px' }}>
              <li>GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)</li>
              <li>
                Generate new token → <b>gist</b> 권한 체크 후 발급된 토큰 입력
              </li>
            </ol>
          </details>

          <div className="toki-gist-controls">
            <input
              ref={tokenInputRef}
              type="password"
              className="toki-sync-input toki-token-field"
              placeholder={tokenPlaceholder}
              value={tokenInput}
              disabled={isSecMode}
              autocomplete="off"
              spellcheck={false}
              onInput={(e) => setTokenInput((e.currentTarget as HTMLInputElement).value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (!isSync) void handleToggleOrConnect();
                  else void handleManualPull();
                }
              }}
            />
            <div className="toki-gist-action-group">
              {isSync ? (
                <>
                  <button
                    type="button"
                    className="toki-sync-btn primary"
                    disabled={isSecMode || isRateLimited || isConnecting}
                    onClick={() => void handleManualPull()}
                  >
                    <IconDownload size={13} />
                    <span>지금 풀</span>
                  </button>
                  <button
                    type="button"
                    className="toki-sync-btn success"
                    disabled={isSecMode || isRateLimited || isConnecting}
                    onClick={handleManualPush}
                  >
                    <IconUpload size={13} />
                    <span>지금 푸시</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="toki-sync-btn primary"
                  disabled={isSecMode || isConnecting}
                  onClick={() => void handleToggleOrConnect()}
                >
                  <IconLink size={13} />
                  <span>{connectBtnLabel}</span>
                </button>
              )}
            </div>
          </div>

          {showRateBox && (
            <div
              style={{
                padding: '9px 12px',
                background: 'var(--toki-bg)',
                border: '1px solid var(--toki-border)',
                borderLeft: isRateLimited ? '3.5px solid var(--toki-brand)' : '3.5px solid var(--toki-blue)',
                borderRadius: '8px',
                fontSize: '11.5px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap'
                }}
              >
                <div style={{ fontWeight: 700, color: 'var(--toki-text-sub)' }}>
                  API 잔여 한도:{' '}
                  <span style={{ color: 'var(--toki-text)', fontWeight: 800 }}>
                    {rate.remaining.toLocaleString()} / {rate.limit.toLocaleString()}
                  </span>
                </div>
                <div style={{ fontWeight: 700, color: 'var(--toki-text-sub)' }}>
                  상태:{' '}
                  {isRateLimited ? (
                    <>
                      <span style={{ color: 'var(--toki-brand)', fontWeight: 800 }}>
                        ~ {formatCountdown(rate.reset - nowTick)}
                      </span>{' '}
                      (한도 초과 대기)
                    </>
                  ) : rate.reset > nowTick ? (
                    <>
                      <span style={{ color: 'var(--toki-green)', fontWeight: 800 }}>정상</span> (리셋 ~{' '}
                      {formatCountdown(rate.reset - nowTick)})
                    </>
                  ) : (
                    <span style={{ color: 'var(--toki-green)', fontWeight: 800 }}>충전 완료</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        </div>

        <div className="toki-sync-footer">
          <button
            type="button"
            className={`toki-ctrl-btn ${autoNotice ? 'active' : ''}`}
            aria-pressed={autoNotice}
            onClick={handleAutoNoticeToggle}
          >
            <IconBell size={13} />
            <span>백그라운드 스캔 알림 {autoNotice ? 'ON' : 'OFF'}</span>
          </button>
          <button type="button" className="toki-sync-btn cancel toki-close-btn" onClick={props.onClose}>
            <span>닫기</span>
          </button>
        </div>
      </div>
    </div>
  );
}
