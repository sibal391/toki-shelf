declare function GM_getValue<T>(key: string, defaultValue?: T): T;
declare function GM_setValue<T>(key: string, value: T): void;
declare function GM_deleteValue(key: string): void;
declare function GM_addValueChangeListener(
  name: string,
  callback: (name: string, oldValue: unknown, newValue: unknown, remote: boolean) => void
): number | string;
declare function GM_removeValueChangeListener(listenerId: number | string): void;

export type StorageKeyChangeCallback = (newValue: string | null, remote: boolean) => void;

interface LeaseRecord {
  ownerId: string;
  expiresAt: number;
}

const TAB_INSTANCE_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

export const TokiStorage = {
  tabId: TAB_INSTANCE_ID,

  getItem: <T = string>(key: string, fallback: T | null = null): T | null =>
    GM_getValue<T | null>(key, fallback) ?? fallback,
  setItem: <T>(key: string, value: T): void => GM_setValue(key, value),
  removeItem: (key: string): void => GM_deleteValue(key),

  subscribeKey: (key: string, callback: StorageKeyChangeCallback): (() => void) => {
    const id = GM_addValueChangeListener(key, (_name, _oldVal, value, remote) => {
      callback(value == null ? null : String(value), remote);
    });
    return () => GM_removeValueChangeListener(id);
  },

  // Changes in this tab have already been applied by the writer.
  watch<T>(key: string, apply: (value: T | undefined) => void): () => void {
    const id = GM_addValueChangeListener(key, (_name, _old, value, remote) => {
      if (remote) apply(value as T | undefined);
    });
    return () => GM_removeValueChangeListener(id);
  },

  getActiveLease: (leaseKey: string, now: number = Date.now()): LeaseRecord | null => {
    const raw = TokiStorage.getItem(leaseKey);
    if (!raw) return null;
    try {
      const current = JSON.parse(raw) as LeaseRecord | null;
      return current && typeof current.ownerId === 'string' && current.ownerId && Number.isFinite(current.expiresAt) &&
        current.expiresAt > now ? current : null;
    } catch { return null; }
  },

  tryAcquireLease: (leaseKey: string, ttlMs: number = 25_000, now: number = Date.now()): boolean => {
    const current = TokiStorage.getActiveLease(leaseKey, now);
    if (current && current.ownerId !== TAB_INSTANCE_ID) return false;
    const next: LeaseRecord = { ownerId: TAB_INSTANCE_ID, expiresAt: now + ttlMs };
    TokiStorage.setItem(leaseKey, JSON.stringify(next));
    return true;
  },

  ownsLease: (leaseKey: string, now: number = Date.now()): boolean => {
    try {
      return TokiStorage.getActiveLease(leaseKey, now)?.ownerId === TAB_INSTANCE_ID;
    } catch { return false; }
  },

  renewLease: (leaseKey: string, ttlMs: number = 25_000, now: number = Date.now()): boolean => {
    if (!TokiStorage.ownsLease(leaseKey, now)) return false;
    TokiStorage.setItem(leaseKey, JSON.stringify({ ownerId: TAB_INSTANCE_ID, expiresAt: now + ttlMs }));
    return true;
  },

  releaseLease: (leaseKey: string): void => {
    const raw = TokiStorage.getItem(leaseKey);
    if (!raw) return;
    try {
      const current = JSON.parse(raw) as LeaseRecord;
      if (!current || current.ownerId === TAB_INSTANCE_ID) {
        TokiStorage.removeItem(leaseKey);
      }
    } catch {
      TokiStorage.removeItem(leaseKey);
    }
  }
};
