import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { TokiStorage } from '../../infra/gm-storage';
import { TokiGist } from '../../services/gist-sync';
import { TokiPreferences } from '../../services/preferences';
import {
  exportSyncText,
  getLastSyncAnchorTimestamp,
  getSyncScopePreview,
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

declare function GM_setClipboard(data: string, info?: string | { type?: string; mimetype?: string }): void;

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
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to userscript / DOM fallback
    }
  }
  if (typeof GM_setClipboard === 'function') {
    try {
      GM_setClipboard(text, 'text');
      return true;
    } catch {
      // fall through to DOM fallback
    }
  }
  if (typeof document !== 'undefined' && document.body) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    try {
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      ta.remove();
    }
  }
  return false;
}

function GistRateLimitCard(props: {
  isSync: boolean;
  hasToken: boolean;
  revision: number;
  onRecovered: () => void;
}) {
  void props.revision;
  const [nowTick, setNowTick] = useState<number>(() => TokiGist.getNow());
  const wasRateLimitedRef = useRef<boolean>(TokiGist.isRateLimited());
  const onRecoveredRef = useRef(props.onRecovered);
  onRecoveredRef.current = props.onRecovered;

  const rate = TokiGist.getRateLimit();
  const isRateLimited = TokiGist.isRateLimited();
  const isFallback = TokiGist.isFallbackMode();
  const needsTick = props.isSync && props.hasToken && (rate.reset > nowTick || isFallback);

  useEffect(() => {
    setNowTick(TokiGist.getNow());
    wasRateLimitedRef.current = TokiGist.isRateLimited();
  }, [props.isSync, props.hasToken, props.revision]);

  useEffect(() => {
    if (!needsTick) return;
    const timer = setInterval(() => {
      setNowTick(TokiGist.getNow());
      const nowLimited = TokiGist.isRateLimited();
      const crossedReset = wasRateLimitedRef.current && !nowLimited;
      wasRateLimitedRef.current = nowLimited;

      if (TokiGist.isFallbackMode() && !nowLimited && TokiGist.getMode()) {
        void TokiGist.checkAndRecoverSync({ ignoreBackoff: crossedReset }).then((recovered) => {
          if (recovered) {
            onRecoveredRef.current();
          }
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [needsTick]);

  const showRateBox = props.isSync && props.hasToken && rate.remaining !== -1;
  if (!showRateBox) return null;

  return (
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
  );
}

export function SyncCenterModal() {
  const isOpen = syncModalOpenSignal.value;
  if (!isOpen) return null;

  return <SyncCenterModalBody onClose={() => (syncModalOpenSignal.value = false)} />;
}

function SyncCenterModalBody(props: { onClose: () => void }) {
  const rev = storeRevisionSignal.value;

  const isCompact = compactViewportSignal.value;
  const isSecMode = securityModeSignal.value;
  const isSync = syncEnabledSignal.value;

  const [scope, setScope] = useState<SyncScope>('delta_auto');
  const [syncText, setSyncText] = useState<string>('');
  const [exportStats, setExportStats] = useState<ExportSyncTextResult | null>(null);
  const [autoPushAfterImport, setAutoPushAfterImport] = useState<boolean>(true);
  const [tokenInput, setTokenInput] = useState<string>('');
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [isPulling, setIsPulling] = useState<boolean>(false);
  const [isPushing, setIsPushing] = useState<boolean>(false);
  const [rateRevision, setRateRevision] = useState<number>(0);
  const [autoNotice, setAutoNotice] = useState<boolean>(() => TokiPreferences.getAutoScanNotice());

  const scopeSelectRef = useRef<HTMLSelectElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const tokenInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef<boolean>(true);
  const backdropPointerDownRef = useRef<boolean>(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stopHostKeys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return;
    e.stopPropagation();
  };

  const anchorTs = getLastSyncAnchorTimestamp();
  const anchorText = anchorTs > 0 ? formatDateTime(anchorTs) : '기록 없음 (전체 내보내기 자동 전환)';

  const preview = useMemo(() => getSyncScopePreview(scope), [scope, rev, anchorTs]);
  const { isDelta, sinceTimestamp, workCount, deletedCount } = preview;

  const hasToken = TokiGist.hasToken();
  const isRateLimited = TokiGist.isRateLimited();
  const isGistBusy = isConnecting || isPulling || isPushing;

  const tokenPlaceholder = hasToken
    ? isCompact
      ? `저장됨 (${TokiGist.getMaskedToken()}) · 변경 시 입력`
      : `토큰 저장됨 (${TokiGist.getMaskedToken()}) · 변경 시 입력`
    : 'GitHub Access Token (ghp_...)';

  const connectBtnLabel = isConnecting
    ? '연결 확인 중...'
    : isCompact
      ? '토큰 검증 및 Gist 동기화 연결'
      : '토큰 연결';

  const handleSyncRecovered = () => {
    if (!mountedRef.current) return;
    syncSignalsFromStorage();
    setRateRevision((n) => n + 1);
  };

  const handleGenerateCode = async () => {
    if (isGenerating) return;

    const currentPreview = getSyncScopePreview(scope);
    if (currentPreview.workCount === 0 && currentPreview.deletedCount === 0) {
      if (currentPreview.isDelta) {
        showToast(
          "선택한 범위에 변경된 항목이 없습니다. 전체 백업이 필요하면 범위를 '전체 북마크 데이터 (Full)'로 변경하세요."
        );
        scopeSelectRef.current?.focus();
      } else {
        showToast('내보낼 북마크나 삭제 기록이 없습니다.');
      }
      return;
    }

    setIsGenerating(true);
    try {
      const res = await exportSyncText(scope);
      if (!mountedRef.current) return;
      setSyncText(res.code);
      setExportStats(res);
      syncSignalsFromStorage();
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
        textareaRef.current?.select();
      });

      const copied = await copyTextToClipboard(res.code);
      showToast(
        copied
          ? `압축 텍스트 코드(${res.compressedLength.toLocaleString()}자)가 클립보드에 복사되었습니다.`
          : '압축 코드가 생성되었습니다. 텍스트를 직접 복사해 전달하세요.',
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '오류';
      showToast(`코드 생성 실패: ${msg}`, 'error');
    } finally {
      if (mountedRef.current) {
        setIsGenerating(false);
      }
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
      if (!mountedRef.current) return;
      if (!clipText.trim()) {
        showToast('클립보드가 비어 있습니다.', 'error');
        return;
      }
      setSyncText(clipText.trim());
      setExportStats(null);
      showToast('클립보드에서 코드를 붙여넣었습니다.', 'success');
    } catch {
      showToast('클립보드 읽기 권한이 거부되었습니다. 직접 붙여넣어 주세요.', 'error');
      textareaRef.current?.focus();
    }
  };

  const handleImportCode = async (mode: 'smart_merge' | 'overwrite') => {
    if (isImporting) return;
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
      if (!ok || !mountedRef.current) return;
    }

    setIsImporting(true);
    try {
      const res = await importSyncText(raw, mode);
      if (mountedRef.current) {
        setExportStats(null);
      }
      syncSignalsFromStorage();

      if (autoPushAfterImport && TokiGist.getMode() && !TokiGist.isSecurityMode()) {
        void TokiGist.push(true, { skipPrePull: mode === 'overwrite' && !res.isDelta }).then(() => {
          if (mountedRef.current) {
            syncSignalsFromStorage();
            setRateRevision((n) => n + 1);
          }
        });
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
    } finally {
      if (mountedRef.current) {
        setIsImporting(false);
      }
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

  const applyInitialSync = async (opts: {
    token: string;
    gistId?: string;
    mode: 'merge' | 'overwrite' | 'fresh';
  }) => {
    TokiGist.setCredentials(opts.token, opts.gistId);
    TokiGist.enable();
    const pullSuccess = await TokiGist.pull({
      forceOverwrite: opts.mode === 'overwrite',
      waitLock: true,
      ignoreETag: true
    });
    if (!pullSuccess) {
      const err = TokiGist.getLastError();
      TokiGist.disable();
      if (mountedRef.current) setIsConnecting(false);
      syncSignalsFromStorage();
      showToast(
        err ? resolveGistErrorMessage(err) : '초기 동기화 실패: 네트워크 또는 토큰 권한을 확인하세요.',
        'error'
      );
      return;
    }

    const shouldPushMerged =
      opts.mode === 'merge' || (opts.mode === 'fresh' && !TokiGist.didLastPullCreateGist());
    if (shouldPushMerged) {
      await TokiGist.push(true, { quiet: true });
    }

    if (mountedRef.current) {
      setTokenInput('');
      setIsConnecting(false);
      setRateRevision((n) => n + 1);
    }
    TokiStorage.setItem(DIRTY_KEY, '0');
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
        if (mountedRef.current) {
          setTokenInput('');
          setRateRevision((n) => n + 1);
        }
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

    const prevSnapshot = TokiGist.snapshotCredentials();
    setIsConnecting(true);
    TokiGist.setCredentials(effectiveToken, undefined);

    try {
      const { gistId, remoteBookmarkCount } = await TokiGist.inspectRemoteGist();
      if (!mountedRef.current) {
        TokiGist.restoreCredentials(prevSnapshot);
        return;
      }

      if (gistId && remoteBookmarkCount > 0) {
        const modeChoice = await showImportDialog();
        if (!mountedRef.current) {
          TokiGist.restoreCredentials(prevSnapshot);
          return;
        }
        if (modeChoice === 'merge' || modeChoice === 'overwrite') {
          await applyInitialSync({ token: effectiveToken, gistId, mode: modeChoice });
        } else {
          TokiGist.restoreCredentials(prevSnapshot);
          setIsConnecting(false);
          syncSignalsFromStorage();
          showToast('연동이 취소되었습니다.');
        }
      } else {
        await applyInitialSync({ token: effectiveToken, gistId: gistId ?? undefined, mode: 'fresh' });
      }
    } catch (err: unknown) {
      TokiGist.restoreCredentials(prevSnapshot);
      if (mountedRef.current) {
        setIsConnecting(false);
        setRateRevision((n) => n + 1);
      }
      syncSignalsFromStorage();
      showToast(resolveGistErrorMessage(err), 'error');
    }
  };

  const handleManualPull = async () => {
    if (isSecMode || isGistBusy || isRateLimited) return;

    const typed = TokiGist.sanitizeToken(tokenInput);
    const isTokenSwap = Boolean(typed && typed !== TokiGist.getToken());
    const prevSnapshot = isTokenSwap ? TokiGist.snapshotCredentials() : null;

    if (isTokenSwap) {
      TokiGist.setCredentials(typed, undefined);
    }

    setIsPulling(true);
    showToast('서버에서 데이터를 가져오는 중...');
    try {
      const success = await TokiGist.pull({ waitLock: true });
      if (success) {
        if (mountedRef.current && isTokenSwap) {
          setTokenInput('');
        }
        syncSignalsFromStorage();
        if (mountedRef.current) setRateRevision((n) => n + 1);
        showToast(isTokenSwap ? '새 토큰으로 다운로드를 완료했습니다!' : '다운로드 완료!', 'success');
      } else {
        const err = TokiGist.getLastError();
        if (prevSnapshot) {
          TokiGist.restoreCredentials(prevSnapshot);
        }
        syncSignalsFromStorage();
        if (mountedRef.current) setRateRevision((n) => n + 1);
        showToast(
          err ? resolveGistErrorMessage(err) : '다운로드 실패: 토큰 권한 또는 네트워크 확인',
          'error'
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsPulling(false);
      }
    }
  };

  const handleManualPush = async () => {
    if (isSecMode || isGistBusy || isRateLimited) return;

    const typed = TokiGist.sanitizeToken(tokenInput);
    const isTokenSwap = Boolean(typed && typed !== TokiGist.getToken());
    const prevSnapshot = isTokenSwap ? TokiGist.snapshotCredentials() : null;

    if (isTokenSwap) {
      TokiGist.setCredentials(typed, undefined);
    }

    setIsPushing(true);
    try {
      const success = await TokiGist.push(true, { quiet: isTokenSwap });
      if (success) {
        if (mountedRef.current && isTokenSwap) {
          setTokenInput('');
        }
        if (isTokenSwap) {
          showToast('새 토큰으로 업로드를 완료했습니다!', 'success');
        }
      } else if (prevSnapshot) {
        const err = TokiGist.getLastError();
        TokiGist.restoreCredentials(prevSnapshot);
        showToast(
          err ? resolveGistErrorMessage(err) : '업로드 실패: 새 토큰 권한을 확인하세요.',
          'error'
        );
      }
      syncSignalsFromStorage();
      if (mountedRef.current) {
        setRateRevision((n) => n + 1);
      }
    } finally {
      if (mountedRef.current) {
        setIsPushing(false);
      }
    }
  };

  return (
    <div
      className="toki-sync-modal-bg"
      onPointerDown={(e) => {
        backdropPointerDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropPointerDownRef.current && e.target === e.currentTarget) {
          props.onClose();
        }
        backdropPointerDownRef.current = false;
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
                  ref={scopeSelectRef}
                  className="toki-sync-input toki-export-select"
                  value={scope}
                  onChange={(e) => {
                    setScope((e.currentTarget as HTMLSelectElement).value as SyncScope);
                    setExportStats(null);
                  }}
                >
                  <option value="delta_auto">변경분만 (동기화 이후 · 권장)</option>
                  <option value="delta_12h">최근 12시간 이내 변경분</option>
                  <option value="delta_24h">최근 24시간 이내 변경분</option>
                  <option value="delta_7d">최근 7일 이내 변경분</option>
                  <option value="full">전체 북마크 데이터 (Full)</option>
                </select>
                <div className="toki-export-btn-group">
                  <button
                    type="button"
                    className="toki-sync-btn primary"
                    disabled={isGenerating}
                    onClick={() => void handleGenerateCode()}
                  >
                    <IconCopy size={13} />
                    <span>{isGenerating ? '생성 중...' : '코드 생성·복사'}</span>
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
                onInput={(e) => {
                  setSyncText((e.currentTarget as HTMLTextAreaElement).value);
                  if (exportStats) setExportStats(null);
                }}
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
                <span>코드·파일 복원 후 연결된 GitHub Gist에도 즉시 푸시</span>
              </label>
            )}

            <div className="toki-transfer-btn-row">
              <button
                type="button"
                className="toki-sync-btn success btn-merge"
                disabled={isImporting}
                onClick={() => void handleImportCode('smart_merge')}
              >
                <IconCheck size={14} />
                <span>{isImporting ? '복원 중...' : '스마트 병합 복원 (권장)'}</span>
              </button>
              <button
                type="button"
                className="toki-sync-btn btn-sub"
                disabled={isImporting}
                onClick={() => void handleImportCode('overwrite')}
              >
                <span>덮어쓰기</span>
              </button>
              <button
                type="button"
                className="toki-sync-btn btn-sub"
                title="백업 파일(.json/.txt)에서 불러오기"
                disabled={isImporting}
                onClick={() =>
                  openBackupFileImport({
                    autoPushToGist: autoPushAfterImport,
                    onSuccess: () => {
                      if (mountedRef.current) {
                        setExportStats(null);
                        setRateRevision((n) => n + 1);
                      }
                    }
                  })
                }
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
                disabled={isSecMode || isConnecting}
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
                      disabled={isSecMode || isRateLimited || isGistBusy}
                      onClick={() => void handleManualPull()}
                    >
                      <IconDownload size={13} />
                      <span>{isPulling ? '풀 중...' : '지금 풀'}</span>
                    </button>
                    <button
                      type="button"
                      className="toki-sync-btn success"
                      disabled={isSecMode || isRateLimited || isGistBusy}
                      onClick={() => void handleManualPush()}
                    >
                      <IconUpload size={13} />
                      <span>{isPushing ? '푸시 중...' : '지금 푸시'}</span>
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

            <GistRateLimitCard
              isSync={isSync}
              hasToken={hasToken}
              revision={rateRevision}
              onRecovered={handleSyncRecovered}
            />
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
