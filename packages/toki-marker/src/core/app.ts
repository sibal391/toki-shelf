import '../styles/marker.css';
import { unsafeWindow } from 'vite-plugin-monkey/dist/client';
import { TokiStore } from '../services/store';
import { TokiStorage } from '../storage/gm-storage';
import { TokiCrypt } from '../storage/crypto';
import { TokiGist } from '../services/gist-sync';
import { TokiScanner } from '../services/scanner';
import { setupPageObserver } from './page-observer';
import { routePage } from './router';
import { initScanSubscriber, renderFavoritesPage, renderFavoritesList } from '../ui/favorites/dashboard';
import { injectViewerUI } from '../ui/injection/viewer-button';
import { injectManhwaButton } from '../ui/injection/detail-button';
import { showRecoveryModal, performMigration } from '../ui/recovery/recovery-modal';
import { applyFilters } from '../ui/favorites/filter-bar';
import * as TokiParser from '../parser/series-parser';
import * as DateParser from '../parser/date-parser';
import * as EpisodeParser from '../parser/episode-parser';
import * as UrlParser from '../parser/url-parser';
import { DIRTY_KEY, GIST_UNPUSHED_KEY } from '../config/storage-keys';

export const TokiApp = {
  init: async function (): Promise<void> {
    exposeGlobals();
    initScanSubscriber();
    setupVisibilitySync();
    setupPageObserver();
    await routePage(true);
    setTimeout(() => {
      const scanBtn = document.getElementById('checkUpdatesBtn');
      if (scanBtn && (scanBtn.classList.contains('pressing') || scanBtn.classList.contains('scanning'))) {
        return;
      }
      TokiScanner.runBackgroundScan('auto');
    }, 1500);
  }
};

function setupVisibilitySync(): void {
  window.addEventListener('visibilitychange', () => {
    if (TokiGist.getMode()) {
      if (document.visibilityState === 'hidden') {
        if (TokiStorage.getItem(GIST_UNPUSHED_KEY) === 'true') {
          TokiGist.push(true);
        }
      } else if (document.visibilityState === 'visible') {
        TokiGist.pull().then((success) => {
          if (success && location.pathname === '/favorites' && !document.getElementById('toki-sync-loading')) {
            const dirty = TokiStorage.getItem(DIRTY_KEY);
            if (dirty !== '0') renderFavoritesPage();
          }
        });
      }
    }
  });
}

function exposeGlobals(): void {
  const win = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  (win as any).TokiStore = TokiStore;
  (win as any).TokiStorage = TokiStorage;
  (win as any).TokiCrypt = TokiCrypt;
  (win as any).TokiGist = TokiGist;
  (win as any).TokiScanner = TokiScanner;
  (win as any).TokiApp = TokiApp;
  (win as any).TokiView = {
    injectViewerUI,
    injectManhwaButton,
    renderFavoritesPage,
    renderFavoritesList,
    applyFilters,
    showRecoveryModal,
    performMigration
  };
  (win as any).TokiParser = {
    ...TokiParser,
    ...DateParser,
    ...EpisodeParser,
    ...UrlParser
  };
}
