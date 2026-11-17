import { toastsSignal } from '../state/ui-signals';

let nextToastId = 1;

export function showToast(msg: string, type: 'default' | 'success' | 'error' = 'default'): void {
  if (typeof document === 'undefined') return;
  const id = nextToastId++;
  toastsSignal.value = [...toastsSignal.value, { id, message: msg, type, hiding: false }];

  setTimeout(() => {
    toastsSignal.value = toastsSignal.value.map((t) => (t.id === id ? { ...t, hiding: true } : t));
    setTimeout(() => {
      toastsSignal.value = toastsSignal.value.filter((t) => t.id !== id);
    }, 200);
  }, 2500);
}
