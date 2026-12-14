import { toastsSignal } from '../state/ui-signals';

let nextToastId = 1;

export function showToast(msg: string, type: 'default' | 'success' | 'error' = 'default', action?: 'attention'): void {
  if (typeof document === 'undefined') return;
  const id = nextToastId++;
  toastsSignal.value = [...toastsSignal.value.filter(t => t.message !== msg && !t.hiding).slice(-1),
    { id, message: msg, type, hiding: false, action }];

  setTimeout(() => {
    toastsSignal.value = toastsSignal.value.map((t) => (t.id === id ? { ...t, hiding: true } : t));
    setTimeout(() => {
      toastsSignal.value = toastsSignal.value.filter((t) => t.id !== id);
    }, 200);
  }, action ? 6000 : 2500);
}
