import { syncModalOpenSignal, syncSignalsFromStorage } from '../state/ui-signals';
import { ensureOverlayHostMounted } from '../modals/OverlayHost';

export function showGistSettingsModal(): void {
  syncSignalsFromStorage();
  ensureOverlayHostMounted();
  syncModalOpenSignal.value = true;
}
