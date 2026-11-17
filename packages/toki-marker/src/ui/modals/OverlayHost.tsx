import { useEffect } from 'preact/hooks';
import {
  dialogQueueSignal,
  recoveryTargetSignal,
  syncModalOpenSignal,
  toastsSignal
} from '../state/ui-signals';
import { mountIntoShadowHost } from '../shadow-host';
import { SyncCenterModal } from './SyncCenterModal';
import { RecoveryModal } from './RecoveryModal';

const ID_OVERLAY_HOST = 'toki-overlay-host';

function DialogModal() {
  const queue = dialogQueueSignal.value;
  if (queue.length === 0) return null;

  const active = queue[0];
  const popActive = () => {
    dialogQueueSignal.value = dialogQueueSignal.value.slice(1);
  };

  if (active.kind === 'confirm') {
    return (
      <div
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
      </div>
    );
  }

  return (
    <div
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
        <div className="toki-modal-btns" style={{ flexDirection: 'column' }}>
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
    </div>
  );
}

function ToastStack() {
  const toasts = toastsSignal.value;
  if (toasts.length === 0) return null;

  return (
    <div className="toki-toast-container">
      {toasts.map((t) => (
        <div key={t.id} className={`toki-toast ${t.type} ${t.hiding ? 'hiding' : ''}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

function OverlayRootApp() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (dialogQueueSignal.value.length > 0) {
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
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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

export function ensureOverlayHostMounted(): void {
  if (typeof document === 'undefined' || !document.body) return;
  let host = document.getElementById(ID_OVERLAY_HOST);
  if (!host) {
    host = document.createElement('div');
    host.id = ID_OVERLAY_HOST;
    document.body.appendChild(host);
  }
  mountIntoShadowHost(host, <OverlayRootApp />);
}
