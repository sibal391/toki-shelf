import { createElement } from 'preact';
import { TokiStore } from '../../services/store';
import { TokiStorage } from '../../infra/gm-storage';
import { TokiPreferences } from '../../services/preferences';
import { TokiGist } from '../../services/gist-sync';
import { subscribeScan, type ScanMessage } from '../../services/scanner';
import { isFavoritesPage } from '../../parsers/url';
import { ID_BOOKMARKS_WRAPPER } from '../../domain/constants';
import { DIRTY_KEY, FAV_LAST_VIEWED_KEY } from '../../domain/storage-keys';
import { mountIntoShadowHost } from '../shadow-host';
import { DashboardApp } from './DashboardApp';
import { scanUiSignal, syncSignalsFromStorage } from '../state/ui-signals';
import { showToast } from '../common/toast';

let unsubscribeScanListener: (() => void) | null = null;

export async function renderFavoritesPage(): Promise<void> {
  if (!isFavoritesPage(location.pathname)) return;

  const mainContainer = document.querySelector('.at-content, main.container, .content-wrapper, main');
  if (!mainContainer) return;

  const emptyState = document.querySelector('.ep-empty') as HTMLElement | null;
  if (emptyState && emptyState.style.display !== 'none') emptyState.style.display = 'none';
  const legacyFavSection = document.querySelector('section.theme-bookmark-page') as HTMLElement | null;
  if (legacyFavSection && legacyFavSection.style.display !== 'none') legacyFavSection.style.display = 'none';

  const pageHeading = document.querySelector('.page-top h1, .page-title h2, .page-title a');
  if (pageHeading) pageHeading.innerHTML = '<span class="em" style="color:#ff4757;">★</span>로컬 북마크';
  const pageDesc = document.querySelector('.page-top .desc, .page-title .page-desc') as HTMLElement | null;
  if (pageDesc) pageDesc.textContent = '개인정보 보호를 위해 기기에 안전하게 저장된 트래커입니다.';

  renderFavoritesList();

  TokiStorage.setItem(DIRTY_KEY, '0');
  TokiStorage.setItem(FAV_LAST_VIEWED_KEY, Date.now().toString());

  if (TokiGist.getMode() && !TokiStore.state.isSyncing) {
    await TokiGist.checkAndRecoverSync();
    await TokiGist.pull();
    syncSignalsFromStorage();
    TokiStorage.setItem(DIRTY_KEY, '0');
  }
}

export function renderFavoritesList(): void {
  const mainContainer = document.querySelector('.at-content, main.container, .content-wrapper, main');
  if (!mainContainer) return;

  let wrapper = document.getElementById(ID_BOOKMARKS_WRAPPER);
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.id = ID_BOOKMARKS_WRAPPER;
    mainContainer.appendChild(wrapper);
  }

  syncSignalsFromStorage();
  mountIntoShadowHost(wrapper, createElement(DashboardApp, null));
}

export function initScanSubscriber(): void {
  if (unsubscribeScanListener) return;

  unsubscribeScanListener = subscribeScan((msg: ScanMessage) => {
    const showAutoNotice = TokiPreferences.getAutoScanNotice();

    if (msg.type === 'PROGRESS') {
      TokiStore.state.isScanning = true;
      if (TokiStore.state.btnTimeout) {
        clearTimeout(TokiStore.state.btnTimeout);
        TokiStore.state.btnTimeout = null;
      }
      scanUiSignal.value = {
        phase: 'scanning',
        label: `스캔 중 (${msg.current}/${msg.total})`,
        current: msg.current,
        total: msg.total
      };
    } else if (msg.type === 'DONE') {
      TokiStore.state.isScanning = false;
      const isAuto = msg.scanType === 'auto';
      const hasUpdates = (msg.count || 0) > 0 || (msg.recovered || 0) > 0;
      const isOnFavorites =
        isFavoritesPage(location.pathname) && Boolean(document.getElementById(ID_BOOKMARKS_WRAPPER));

      if (isOnFavorites) {
        TokiStorage.setItem(DIRTY_KEY, '0');
      }
      syncSignalsFromStorage();

      if (msg.abortedByWaf) {
        scanUiSignal.value = { phase: 'idle', label: '스캔' };
        return;
      }

      if (hasUpdates) {
        const parts: string[] = [];
        if ((msg.count || 0) > 0) parts.push(`신규 ${msg.count}건`);
        if ((msg.recovered || 0) > 0) parts.push(`자동 복구 ${msg.recovered}건`);
        const displayStr = parts.join(' / ');

        let toastMsg = '';
        if ((msg.count || 0) > 0 && (msg.recovered || 0) > 0) {
          toastMsg = `새로운 회차가 ${msg.count}건 업데이트되고, ${msg.recovered}건의 주소가 자동 복구되었습니다.`;
        } else if ((msg.count || 0) > 0) {
          toastMsg = `새로운 회차가 ${msg.count}건 업데이트되었습니다.`;
        } else if ((msg.recovered || 0) > 0) {
          toastMsg = `${msg.recovered}건의 주소가 자동 복구되었습니다.`;
        }

        if (!isAuto || showAutoNotice) {
          showToast(toastMsg, 'success');
        }

        if (TokiStore.state.btnTimeout) clearTimeout(TokiStore.state.btnTimeout);
        scanUiSignal.value = {
          phase: 'done-updated',
          label: `완료! (${displayStr}) 🎉`
        };
        TokiStore.state.btnTimeout = setTimeout(() => {
          scanUiSignal.value = { phase: 'idle', label: '스캔' };
        }, 2000);
      } else {
        if (msg.force) {
          showToast('모든 북마크가 최신 상태입니다.');
        } else if (!isAuto && !isFavoritesPage(location.pathname)) {
          showToast('백그라운드 북마크 스캔 완료 (최신상태 유지중)', 'success');
        }

        if (!isAuto || (msg.totalKeys || 0) > 0) {
          if (TokiStore.state.btnTimeout) clearTimeout(TokiStore.state.btnTimeout);
          scanUiSignal.value = {
            phase: 'done-clean',
            label: '모두 최신입니다 ✨'
          };
          TokiStore.state.btnTimeout = setTimeout(() => {
            scanUiSignal.value = { phase: 'idle', label: '스캔' };
          }, 3000);
        } else {
          scanUiSignal.value = { phase: 'idle', label: '스캔' };
        }
      }
    }
  });
}
