import type { Category } from '../../domain/constants';
import { recoveryTargetSignal } from '../state/ui-signals';
import { ensureOverlayHostMounted } from '../modals/OverlayHost';

export function showRecoveryModal(id: string, category: Category): void {
  ensureOverlayHostMounted();
  recoveryTargetSignal.value = { id, category };
}
