// Userscript storage & cross-origin synchronization adapter (GM_* + localStorage fallback)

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

  getItem: <T = string>(key: string, defaultValue: T | null = null): T | null => {
    try {
      if (typeof GM_getValue !== 'undefined') {
        const val = GM_getValue<T | null>(key, defaultValue);
        return val !== undefined ? val : defaultValue;
      }
      if (typeof localStorage !== 'undefined') {
        const val = localStorage.getItem(key);
        return val !== null ? (val as unknown as T) : defaultValue;
      }
      return defaultValue;
    } catch {
      return defaultValue;
    }
  },

  setItem: <T>(key: string, value: T): void => {
    try {
      if (typeof GM_setValue !== 'undefined') {
        GM_setValue(key, value);
      } else if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, String(value));
      }
    } catch (e) {
      console.error(`[TokiStorage] Failed to set ${key}:`, e);
    }
  },

  removeItem: (key: string): void => {
    try {
      if (typeof GM_deleteValue !== 'undefined') {
        GM_deleteValue(key);
      } else if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(key);
      }
    } catch (e) {
      console.error(`[TokiStorage] Failed to remove ${key}:`, e);
    }
  },

  subscribeKey: (key: string, callback: StorageKeyChangeCallback): (() => void) => {
    if (typeof GM_addValueChangeListener !== 'undefined') {
      try {
        const id = GM_addValueChangeListener(key, (_name, _oldVal, newVal, remote) => {
          const normalized = newVal === null || newVal === undefined ? null : String(newVal);
          callback(normalized, Boolean(remote));
        });
        return () => {
          try {
            if (typeof GM_removeValueChangeListener !== 'undefined') {
              GM_removeValueChangeListener(id);
            }
          } catch {
            // ignore listener cleanup errors
          }
        };
      } catch {
        // fallback to window storage event below
      }
    }

    if (typeof window !== 'undefined') {
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) {
          callback(e.newValue, true);
        }
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    }

    return () => {};
  },

  /**
   * Cross-origin lease lock backed by script-scoped GM storage so tabs on different
   * mirror domains (e.g. sbxh3.com + manatoki*.org) coordinate safely.
   */
  tryAcquireLease: (leaseKey: string, ttlMs: number = 25_000, now: number = Date.now()): boolean => {
    const raw = TokiStorage.getItem(leaseKey);
    if (raw) {
      try {
        const current = JSON.parse(raw) as LeaseRecord;
        if (current && current.ownerId !== TAB_INSTANCE_ID && current.expiresAt > now) {
          return false;
        }
      } catch {
        // overwrite corrupted lease
      }
    }
    const next: LeaseRecord = { ownerId: TAB_INSTANCE_ID, expiresAt: now + ttlMs };
    TokiStorage.setItem(leaseKey, JSON.stringify(next));
    return true;
  },

  renewLease: (leaseKey: string, ttlMs: number = 25_000, now: number = Date.now()): boolean => {
    const raw = TokiStorage.getItem(leaseKey);
    if (raw) {
      try {
        const current = JSON.parse(raw) as LeaseRecord;
        if (current && current.ownerId !== TAB_INSTANCE_ID && current.expiresAt > now) {
          return false;
        }
      } catch {
        // proceed to write lease
      }
    }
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
