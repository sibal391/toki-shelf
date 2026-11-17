import { syncModalOpenSignal } from '../state/ui-signals';
import { ensureOverlayHostMounted } from '../modals/OverlayHost';

export function showGistSettingsModal(): void {
  ensureOverlayHostMounted();
  syncModalOpenSignal.value = true;
}
