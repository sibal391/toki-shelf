import '../styles/light-dom.css';
import { TokiStorage } from '../infra/gm-storage';
import { subscribeNotice } from '../infra/event-bus';
import { TokiStore } from '../services/store';
import { TokiGist, registerEmptyPushConfirmHandler } from '../services/gist-sync';
import { TokiScanner } from '../services/scanner';
import { setupPageObserver } from './page-observer';
import { routePage } from './router';
import { initScanSubscriber } from '../ui/favorites/dashboard';
import { initHostThemeObserver } from '../ui/shadow-host';
import { bindStoreToSignals, scanUiSignal, syncSignalsFromStorage } from '../ui/state/ui-signals';
import { ensureOverlayHostMounted } from '../ui/modals/OverlayHost';
import { showToast } from '../ui/common/toast';
import { showConfirm } from '../ui/common/modal';
import { GIST_UNPUSHED_KEY } from '../domain/storage-keys';

export const TokiApp = {
  init: async function (): Promise<void> {
    TokiStore.initCrossTabSync();
    bindStoreToSignals();
    initHostThemeObserver();
    ensureOverlayHostMounted();

    subscribeNotice(({ message, type }) => {
      showToast(message, type);
    });

    registerEmptyPushConfirmHandler((remoteCount) =>
      showConfirm(
        '⚠️ 빈 데이터 업로드 경고',
        `현재 로컬(기기)의 북마크가 0개이지만, 백업 서버(Gist)에는 ${remoteCount}개의 북마크가 저장되어 있습니다.\n\n정말로 서버의 백업 데이터를 모두 삭제하고 초기화하시겠습니까?`
      )
    );

    initScanSubscriber();
    setupVisibilitySync();
    setupPageObserver();
    await routePage(true);

    setTimeout(() => {
      if (TokiStore.state.isScanning || scanUiSignal.value.phase === 'scanning') {
        return;
      }
      void TokiScanner.runBackgroundScan('auto');
    }, 1500);
  }
};

function setupVisibilitySync(): void {
  window.addEventListener('visibilitychange', () => {
    if (!TokiGist.getMode()) return;

    if (document.visibilityState === 'hidden') {
      TokiStore.flushPersistence();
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
