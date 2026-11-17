// Wrapper around Tampermonkey/Violentmonkey GM storage functions with test/browser fallback

declare function GM_getValue<T>(key: string, defaultValue?: T): T;
declare function GM_setValue<T>(key: string, value: T): void;
declare function GM_deleteValue(key: string): void;

export const TokiStorage = {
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
  }
};
