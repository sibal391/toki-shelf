// Session storage carries just the display mode, never account or library data.
const key = 'toki-shelf.immersive';
export const immersiveSession = {
  get(): boolean {
    try { return sessionStorage.getItem(key) === '1'; } catch { return false; }
  },
  set(active: boolean): void {
    try {
      if (active) sessionStorage.setItem(key, '1');
      else sessionStorage.removeItem(key);
    } catch { /* The reader still works in tabs with disabled session storage. */ }
  }
};
