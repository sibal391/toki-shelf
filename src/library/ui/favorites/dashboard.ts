import { active } from '@/site/active';
import { createElement } from 'preact';
import { TokiStore } from '../../services/store';
import { TokiStorage } from '@/platform/storage';
import { TokiPreferences } from '../../services/preferences';
import { TokiGist } from '../../services/gist-sync';
import { subscribeScan, type ScanMessage } from '../../services/scanner';
import { scanSummary } from '../../services/scan-status';
import { isFavoritesPage } from '@/site/route';
import { ID_BOOKMARKS_WRAPPER } from '../../domain/constants';
import { DIRTY_KEY } from '../../domain/storage-keys';
import { initializeSeen } from '../../services/update-badges';
import { mountIntoShadowHost } from '../shadow-host';
import { DashboardApp } from './DashboardApp';
import { bookmarksSignal, reviewOpenSignal, scanUiSignal, syncAttention, syncSignalsFromStorage } from '../state/ui-signals';
import { showToast } from '../common/toast';

let unsubscribeScanListener: (() => void) | null = null;

export async function renderFavoritesPage(): Promise<void> {
  if (!isFavoritesPage(location.pathname)) return;

  const mainContainer = active('main.container') ?? active('main');
  if (!mainContainer) return;

  reviewOpenSignal.value = location.hash === '#check-works';
  renderFavoritesList();

  TokiStorage.setItem(DIRTY_KEY, '0');

  if (TokiGist.getMode() && !TokiStore.state.isSyncing) {
    await TokiGist.checkAndRecoverSync();
    await TokiGist.pull();
    syncSignalsFromStorage();
    TokiStorage.setItem(DIRTY_KEY, '0');
  }
}

export function renderFavoritesList(): void {
  const mainContainer = active('main.container') ?? active('main');
  if (!mainContainer) return;

  let wrapper = mainContainer.querySelector<HTMLElement>('#' + ID_BOOKMARKS_WRAPPER);
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.id = ID_BOOKMARKS_WRAPPER;
    mainContainer.appendChild(wrapper);
  }

  syncSignalsFromStorage();
  initializeSeen(bookmarksSignal.value);
  mountIntoShadowHost(wrapper, createElement(DashboardApp, null));
}

export function initScanSubscriber(): void {
  if (unsubscribeScanListener) return;

  const resetButton = () => {
    scanUiSignal.value = { phase: 'idle', label: '스캔' };
  };
  unsubscribeScanListener = subscribeScan((msg: ScanMessage) => {
    const isAuto = msg.scanType === 'auto';
    if (msg.type === 'PROGRESS') {
      scanUiSignal.value = {
        phase: 'scanning',
        label: `${isAuto ? '자동 확인' : '스캔 중'} (${msg.current}/${msg.total})`,
        current: msg.current,
        total: msg.total
      };
      return;
    }
    resetButton();
    syncAttention();
    if (isFavoritesPage(location.pathname) && document.getElementById(ID_BOOKMARKS_WRAPPER)) {
      TokiStorage.setItem(DIRTY_KEY, '0');
    }
    // Incomplete runs already published their reason. Quiet auto checks should
    // neither announce a clean result nor lock the button for a success timer.
    if (msg.incomplete || msg.abortedByWaf) return;
    const hasUpdates = !!msg.count || !!msg.recovered;
    if (isAuto && (!hasUpdates || !TokiPreferences.getAutoScanNotice())) return;
    const mode = isAuto ? '자동' : msg.selected ? '선택' : msg.scanType === 'force' || msg.force ? '전체' : '스마트';
    showToast(`${mode} 스캔 완료 · ${scanSummary(msg)}`, hasUpdates ? 'success' : 'default',
      msg.uncollected || msg.missing ? 'attention' : undefined);
  }, resetButton);
}
