import controlsCss from './site/controls.css?inline';
import { TokiStorage } from './platform/storage';
import { subscribeNotice } from './library/infra/event-bus';
import { TokiStore } from './library/services/store';
import { TokiGist, registerEmptyPushConfirmHandler } from './library/services/gist-sync';
import { TokiScanner } from './library/services/scanner';
import { AUTO_SCAN_INTERVAL } from './library/services/scan-policy';
import { connectPages } from './pages';
import { initScanSubscriber } from './library/ui/favorites/dashboard';
import { initHostThemeObserver } from './library/ui/shadow-host';
import { bindStoreToSignals, syncSignalsFromStorage } from './library/ui/state/ui-signals';
import { ensureOverlayHostMounted } from './library/ui/modals/OverlayHost';
import { showToast } from './library/ui/common/toast';
import { showConfirm } from './library/ui/common/modal';
import { GIST_UNPUSHED_KEY } from './library/domain/storage-keys';

export function start(): void {
  const style = document.createElement('style');
  style.textContent = controlsCss;
  document.head.append(style);
  TokiStore.initCrossTabSync();
  bindStoreToSignals();
  initHostThemeObserver();
  ensureOverlayHostMounted();

  subscribeNotice(({ message, type, action }) => {
    showToast(message, type, action);
  });

  registerEmptyPushConfirmHandler((remoteCount) =>
    showConfirm(
      '⚠️ 빈 데이터 업로드 경고',
      `현재 로컬(기기)의 북마크가 0개이지만, 백업 서버(Gist)에는 ${remoteCount}개의 북마크가 저장되어 있습니다.\n\n정말로 서버의 백업 데이터를 모두 삭제하고 초기화하시겠습니까?`
    )
  );

  initScanSubscriber();
  setupVisibilitySync();
  connectPages();

  let timer: ReturnType<typeof setTimeout>;
  const schedule = (delay: number) => {
    clearTimeout(timer);
    if (document.hidden) return;
    timer = setTimeout(async () => {
      try {
        if (!document.hidden) await TokiScanner.runBackgroundScan('auto');
      } finally { schedule(AUTO_SCAN_INTERVAL); }
    }, delay);
  };
  document.addEventListener('visibilitychange', () => schedule(1500));
  window.addEventListener('pageshow', () => schedule(1500));
  schedule(1500);
}

function setupVisibilitySync(): void {
  document.addEventListener('visibilitychange', () => {
    if (!TokiGist.getMode()) return;
    if (document.visibilityState === 'hidden') {
      if (TokiStorage.getItem(GIST_UNPUSHED_KEY) === 'true') {
        TokiGist.push(true);
      }
    } else if (document.visibilityState === 'visible') {
      void TokiGist.pull()
        .then((pulled) => {
          if (pulled) {
            syncSignalsFromStorage();
          }
        })
        .catch(() => {});
    }
  });
}
