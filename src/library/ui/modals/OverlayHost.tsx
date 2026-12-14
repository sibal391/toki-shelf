import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import {
  dialogQueueSignal,
  recoveryTargetSignal,
  reviewOpenSignal,
  syncModalOpenSignal,
  toastsSignal
} from '../state/ui-signals';
import { mountIntoShadowHost } from '../shadow-host';
import { SyncCenterModal } from './SyncCenterModal';
import { RecoveryModal } from './RecoveryModal';
import { isFavoritesPage } from '@/site/route';
import { ID_BOOKMARKS_WRAPPER } from '../../domain/constants';

const ID_OVERLAY_HOST = 'toki-overlay-host';

function DialogModal() {
  const queue = dialogQueueSignal.value;
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el || el.open || !el.isConnected) return;
    el.showModal();
    el.querySelector<HTMLButtonElement>('.cancel')?.focus({preventScroll:true});
    return () => el.close();
  }, [queue[0]]);
  if (queue.length === 0) return null;

  const active = queue[0];
  const popActive = () => {
    dialogQueueSignal.value = dialogQueueSignal.value.slice(1);
  };

  if (active.kind === 'confirm') {
    return (
      <dialog ref={dialog} aria-label={active.title}
        onCancel={e => {e.preventDefault(); popActive(); active.resolve(false);}}
        className="toki-modal-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            popActive();
            active.resolve(false);
          }
        }}
      >
        <div className="toki-modal">
          <div className="toki-modal-title">{active.title}</div>
          {active.desc ? <div className="toki-modal-desc">{active.desc}</div> : null}
          <div className="toki-modal-btns">
            <button
              type="button"
              className="toki-modal-btn cancel"
              onClick={() => {
                popActive();
                active.resolve(false);
              }}
            >
              <span>취소</span>
            </button>
            <button
              type="button"
              className="toki-modal-btn confirm"
              onClick={() => {
                popActive();
                active.resolve(true);
              }}
            >
              <span>확인</span>
            </button>
          </div>
        </div>
      </dialog>
    );
  }

  return (
    <dialog ref={dialog} aria-label="가져오기 설정"
      onCancel={e => {e.preventDefault(); popActive(); active.resolve(null);}}
      className="toki-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          popActive();
          active.resolve(null);
        }
      }}
    >
      <div className="toki-modal" style={{ width: '360px' }}>
        <div className="toki-modal-title">가져오기 설정</div>
        <div className="toki-modal-desc">
          <b>병합</b>: 기존 북마크를 유지하며 합침
          <br />
          <b>덮어쓰기</b>: 기존 북마크를 모두 삭제함
        </div>
        <div className="toki-modal-btns is-column">
          <button
            type="button"
            className="toki-modal-btn primary"
            onClick={() => {
              popActive();
              active.resolve('merge');
            }}
          >
            <span>기존 데이터에 병합</span>
          </button>
          <button
            type="button"
            className="toki-modal-btn confirm"
            onClick={() => {
              popActive();
              active.resolve('overwrite');
            }}
          >
            <span>기존 데이터 덮어쓰기</span>
          </button>
          <button
            type="button"
            className="toki-modal-btn cancel"
            onClick={() => {
              popActive();
              active.resolve(null);
            }}
          >
            <span>취소</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}

function ToastStack() {
  const toasts = toastsSignal.value;
  if (toasts.length === 0) return null;

  return (
    <div className="toki-toast-container" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} type="button" title={t.action ? '확인 필요 목록 열기' : '알림 닫기'} className={`toki-toast ${t.type} ${t.hiding ? 'hiding' : ''}`}
          onClick={() => {
            toastsSignal.value = toastsSignal.value.filter(item => item.id !== t.id);
            if (t.action !== 'attention') return;
            if (!isFavoritesPage(location.pathname)) return location.assign('/favorites#check-works');
            reviewOpenSignal.value = true;
            document.getElementById(ID_BOOKMARKS_WRAPPER)?.scrollIntoView?.({block:'start'});
          }}>
          {t.message}
          {t.action && <strong>목록 보기</strong>}
        </button>
      ))}
    </div>
  );
}

function OverlayRootApp() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.code !== 'Escape') return;
      if (dialogQueueSignal.value.length > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const top = dialogQueueSignal.value[0];
        dialogQueueSignal.value = dialogQueueSignal.value.slice(1);
        if (top.kind === 'confirm') top.resolve(false);
        else top.resolve(null);
        return;
      }
      if (recoveryTargetSignal.value) {
        recoveryTargetSignal.value = null;
        return;
      }
      if (syncModalOpenSignal.value) {
        syncModalOpenSignal.value = false;
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  return (
    <>
      <SyncCenterModal />
      <RecoveryModal />
      <DialogModal />
      <ToastStack />
    </>
  );
}

let overlay: HTMLDivElement | undefined;
export function ensureOverlayHostMounted(): void {
  if (typeof document === 'undefined' || !document.body) return;
  if (overlay?.isConnected && overlay.shadowRoot?.firstElementChild) return;
  if (!overlay || overlay.ownerDocument !== document) {
    overlay = document.createElement('div');
    overlay.id = ID_OVERLAY_HOST;
  }
  if (!overlay.isConnected) document.body.appendChild(overlay);
  if (!overlay.shadowRoot?.firstElementChild) mountIntoShadowHost(overlay, <OverlayRootApp />);
  const dialog = overlay.shadowRoot?.querySelector('dialog');
  if (dialog && !dialog.matches(':modal')) {
    if (dialog.open) dialog.close();
    dialog.showModal();
  }
}
