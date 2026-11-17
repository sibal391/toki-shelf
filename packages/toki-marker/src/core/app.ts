import '../styles/marker.css';
import { TokiStorage } from '../infra/gm-storage';
import { subscribeNotice } from '../infra/event-bus';
import { TokiGist, registerEmptyPushConfirmHandler } from '../services/gist-sync';
import { TokiScanner } from '../services/scanner';
import { isFavoritesPage } from '../parsers/url';
import { setupPageObserver } from './page-observer';
import { routePage } from './router';
import { initScanSubscriber, renderFavoritesPage } from '../ui/favorites/dashboard';
import { showToast } from '../ui/common/toast';
import { showConfirm } from '../ui/common/modal';
import { DIRTY_KEY, GIST_UNPUSHED_KEY } from '../domain/storage-keys';

export const TokiApp = {
  init: async function (): Promise<void> {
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
      const scanBtn = document.getElementById('checkUpdatesBtn');
      if (scanBtn && (scanBtn.classList.contains('pressing') || scanBtn.classList.contains('scanning'))) {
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
      if (TokiStorage.getItem(GIST_UNPUSHED_KEY) === 'true') {
        TokiGist.push(true);
      }
    } else if (document.visibilityState === 'visible') {
      void TokiGist.checkNeedPull()
        .then((need) => (need ? TokiGist.pull() : false))
        .then((pulled) => {
          if (pulled && isFavoritesPage(location.pathname) && !document.getElementById('toki-sync-loading')) {
            const dirty = TokiStorage.getItem(DIRTY_KEY);
            if (dirty && dirty !== '0') void renderFavoritesPage();
          }
        })
        .catch(() => {});
    }
  });
}
