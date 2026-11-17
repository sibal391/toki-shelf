import { useEffect, useState } from 'preact/hooks';
import { TokiStore } from '../../services/store';
import { TokiGist } from '../../services/gist-sync';
import { fetchAndParseSeriesPage, searchSeriesOnSite } from '../../infra/site-crawler';
import { applySeriesSnapshotToBookmark, getCleanTitle } from '../../parsers/series';
import { sanitizeImageSrc } from '../../parsers/sanitize';
import type { Category } from '../../domain/constants';
import type { RuntimeBookmark, SearchSeriesCandidate } from '../../domain/bookmark';
import { recoveryTargetSignal, syncSignalsFromStorage } from '../state/ui-signals';
import { IconBookOpen, IconLock, IconX } from '../common/Icons';
import { showConfirm } from '../common/modal';
import { showToast } from '../common/toast';

export function RecoveryModal() {
  const target = recoveryTargetSignal.value;
  if (!target) return null;

  return (
    <RecoveryModalBody
      id={target.id}
      category={target.category}
      onClose={() => {
        recoveryTargetSignal.value = null;
      }}
    />
  );
}

function RecoveryModalBody(props: { id: string; category: Category; onClose: () => void }) {
  const [status, setStatus] = useState<'searching' | 'ready' | 'migrating' | 'error'>('searching');
  const [results, setResults] = useState<SearchSeriesCandidate[]>([]);

  const marks = TokiStore.getBookmarks();
  const bookmark = marks[props.category]?.[props.id];

  useEffect(() => {
    let cancelled = false;
    if (!bookmark) {
      props.onClose();
      return;
    }

    const runSearch = async () => {
      setStatus('searching');
      try {
        const cleanTitle = getCleanTitle(bookmark.title);
        let found = await searchSeriesOnSite(cleanTitle, props.category, { fetchDetails: true });

        if (found.length === 0) {
          const tokens = cleanTitle.split(/\s+/);
          while (tokens.length > 1 && found.length === 0 && !cancelled) {
            tokens.pop();
            found = await searchSeriesOnSite(tokens.join(' '), props.category, { fetchDetails: true });
          }
        }

        if (!cancelled) {
          setResults(found);
          setStatus('ready');
        }
      } catch {
        if (!cancelled) {
          setStatus('error');
        }
      }
    };

    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [props.id, props.category]);

  if (!bookmark) return null;

  const handleSelectCandidate = async (newUrl: string) => {
    const confirmed = await showConfirm(
      '주소 복구 (데이터 승계)',
      '기존 열람 기록을 이 작품으로 승계하시겠습니까?'
    );
    if (!confirmed) return;

    setStatus('migrating');
    try {
      const newIdMatch = newUrl.match(new RegExp(`/${props.category}/([^/?#]+)`));
      if (!newIdMatch) throw new Error('Invalid new URL format');
      const newId = newIdMatch[1];

      const pageResult = await fetchAndParseSeriesPage(newUrl, props.category, { expectedWorkId: newId });
      if (!pageResult.snapshot) {
        throw new Error('Failed to load target series page');
      }

      const candidateBase: RuntimeBookmark = {
        ...bookmark,
        paidEps: [...(bookmark.paidEps || [])],
        id: newId,
        url: newUrl,
        isMissing: false
      };

      const { bookmark: migrated } = applySeriesSnapshotToBookmark(candidateBase, pageResult.snapshot, {
        scanType: 'force',
        updateTitle: true
      });

      const freshMarks = TokiStore.getBookmarks();
      freshMarks[props.category][newId] = migrated;
      if (newId !== props.id) {
        delete freshMarks[props.category][props.id];
      }

      TokiStore.saveBookmarks(freshMarks);
      syncSignalsFromStorage();
      TokiGist.push();
      props.onClose();
      showToast('성공적으로 복구되었습니다!', 'success');
    } catch (err) {
      console.error('[RecoveryModal] Migration failed:', err);
      setStatus('error');
    }
  };

  return (
    <div
      className="toki-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && status !== 'migrating') props.onClose();
      }}
    >
      <div className="toki-recovery-modal">
        <div className="toki-modal-head-row">
          <div className="toki-modal-title" style={{ marginBottom: 0 }}>
            주소 복구 (데이터 승계)
          </div>
          <button
            type="button"
            className="toki-icon-close-btn"
            aria-label="닫기"
            disabled={status === 'migrating'}
            onClick={props.onClose}
          >
            <IconX size={15} />
          </button>
        </div>

        <div className="toki-modal-desc" style={{ marginBottom: '14px' }}>
          <strong>{bookmark.title}</strong>
          <br />
          승계할 작품을 선택해 주세요.
        </div>

        <div
          style={{
            maxHeight: '320px',
            overflowY: 'auto',
            overflowX: 'hidden',
            marginBottom: '16px',
            padding: '2px'
          }}
        >
          {status === 'searching' && <div className="toki-spinner" />}
          {status === 'migrating' && (
            <>
              <div className="toki-spinner" />
              <div style={{ textAlign: 'center', color: 'var(--toki-text-sub)', fontSize: '13px' }}>
                에피소드 링크 재매핑 중...
              </div>
            </>
          )}
          {status === 'error' && (
            <div style={{ textAlign: 'center', color: 'var(--toki-brand)', padding: '20px' }}>
              처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.
            </div>
          )}
          {status === 'ready' && results.length === 0 && (
            <div style={{ textAlign: 'center', padding: '20px', color: 'var(--toki-text-sub)' }}>
              검색 결과가 없습니다.
              <br />
              제목이 완전히 변경된 경우 새로 북마크해 주세요.
            </div>
          )}
          {status === 'ready' &&
            results.map((r) => {
              const safeThumb = sanitizeImageSrc(r.thumb);
              return (
                <div
                  key={r.url}
                  className="toki-recovery-item"
                  onClick={() => void handleSelectCandidate(r.url)}
                >
                  <div
                    style={{
                      width: '64px',
                      height: '88px',
                      borderRadius: '7px',
                      overflow: 'hidden',
                      flexShrink: 0,
                      background: 'var(--toki-bg-muted-btn)',
                      border: '1px solid var(--toki-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--toki-text-muted)'
                    }}
                  >
                    {safeThumb ? (
                      <img
                        src={safeThumb}
                        alt=""
                        loading="lazy"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <IconBookOpen size={20} />
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        flexWrap: 'wrap'
                      }}
                    >
                      {r.kind ? <span className="toki-badge status-ongoing">{r.kind}</span> : null}
                      {r.paidEpsLength && r.paidEpsLength > 0 ? (
                        <span className="toki-paid-pill">
                          <IconLock size={11} />
                          <span>유료 {r.paidEpsLength}</span>
                        </span>
                      ) : null}
                    </div>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: '14.5px',
                        color: 'var(--toki-text)',
                        lineHeight: 1.35,
                        wordBreak: 'keep-all'
                      }}
                    >
                      {r.title}
                    </div>
                    {r.genre ? (
                      <div style={{ fontSize: '11.5px', color: 'var(--toki-text-muted)' }}>{r.genre}</div>
                    ) : null}
                    {r.ep ? (
                      <div style={{ fontSize: '12px', color: 'var(--toki-brand)', fontWeight: 800 }}>
                        최신: {r.ep}
                      </div>
                    ) : null}
                    <div style={{ fontSize: '12px', color: 'var(--toki-blue)', fontWeight: 700, marginTop: '2px' }}>
                      이 작품으로 데이터 승계 →
                    </div>
                  </div>
                </div>
              );
            })}
        </div>

        <div className="toki-modal-btns">
          <button
            type="button"
            className="toki-modal-btn cancel"
            disabled={status === 'migrating'}
            onClick={props.onClose}
          >
            <span>닫기</span>
          </button>
        </div>
      </div>
    </div>
  );
}
