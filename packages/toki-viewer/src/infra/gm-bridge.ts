import { WAS_IMMERSIVE_SESSION_KEY } from '@/domain/defaults';

declare function GM_getValue<T>(key: string, defaultValue?: T): T;
declare function GM_setValue<T>(key: string, value: T): void;
declare function GM_deleteValue(key: string): void;
declare function GM_addValueChangeListener(
  key: string,
  callback: (name: string, oldValue: unknown, newValue: unknown, remote: boolean) => void
): number | string;
declare function GM_removeValueChangeListener(listenerId: number | string): void;
declare function GM_xmlhttpRequest(details: {
  method?: string;
  url: string;
  headers?: Record<string, string>;
  responseType?: 'blob' | 'arraybuffer' | 'text';
  onload?: (res: { status: number; statusText: string; response: unknown; responseText?: string }) => void;
  onerror?: (err: unknown) => void;
  onabort?: () => void;
}): { abort?: () => void } | void;
declare const unsafeWindow: Window & typeof globalThis;

export function getHostWindow(): Window & typeof globalThis {
  if (typeof unsafeWindow !== 'undefined' && unsafeWindow) {
    return unsafeWindow;
  }
  return window;
}

export const GmBridge = {
  get<T>(key: string, defaultValue: T): T {
    try {
      if (typeof GM_getValue === 'function') {
        const val = GM_getValue<T | undefined>(key, undefined);
        return val !== undefined ? val : defaultValue;
      }
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(key);
        if (raw === null) return defaultValue;
        try {
          return JSON.parse(raw) as T;
        } catch {
          return raw as unknown as T;
        }
      }
    } catch {
      // Ignore storage access errors
    }
    return defaultValue;
  },

  set<T>(key: string, value: T): void {
    try {
      if (typeof GM_setValue === 'function') {
        GM_setValue(key, value);
        return;
      }
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, JSON.stringify(value));
      }
    } catch (err) {
      console.error(`[TokiViewer] Failed to persist ${key}:`, err);
    }
  },

  remove(key: string): void {
    try {
      if (typeof GM_deleteValue === 'function') {
        GM_deleteValue(key);
        return;
      }
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(key);
      }
    } catch (err) {
      console.error(`[TokiViewer] Failed to delete ${key}:`, err);
    }
  },

  watch<T>(key: string, callback: (newValue: T | undefined) => void): () => void {
    if (typeof GM_addValueChangeListener === 'function') {
      const id = GM_addValueChangeListener(key, (_name, _oldVal, newVal) => {
        callback(newVal as T | undefined);
      });
      return () => {
        if (typeof GM_removeValueChangeListener === 'function') {
          GM_removeValueChangeListener(id);
        }
      };
    }
    return () => {};
  },

  isCrossOriginFetchAvailable(): boolean {
    return typeof GM_xmlhttpRequest === 'function';
  },

  fetchBlobIgnoringCors(url: string, signal?: AbortSignal): Promise<Blob> {
    return new Promise<Blob>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Download aborted', 'AbortError'));
        return;
      }
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('GM_xmlhttpRequest is unavailable for cross-origin fetch'));
        return;
      }

      let settled = false;
      const req = GM_xmlhttpRequest({
        method: 'GET',
        url,
        responseType: 'blob',
        headers: {
          referer: `${location.origin}/`
        },
        onload: (res) => {
          if (settled) return;
          settled = true;
          signal?.removeEventListener('abort', onAbort);
          if (res.status >= 200 && res.status < 300 && res.response instanceof Blob) {
            resolve(res.response);
          } else {
            reject(new Error(`HTTP ${res.status} ${res.statusText || ''} for ${url}`.trim()));
          }
        },
        onerror: (err) => {
          if (settled) return;
          settled = true;
          signal?.removeEventListener('abort', onAbort);
          reject(err instanceof Error ? err : new Error(`GM network error for ${url}`));
        },
        onabort: () => {
          if (settled) return;
          settled = true;
          signal?.removeEventListener('abort', onAbort);
          reject(new DOMException('Download aborted', 'AbortError'));
        }
      });

      const onAbort = () => {
        if (settled) return;
        settled = true;
        try {
          req?.abort?.();
        } catch {
          // Ignore abort errors
        }
        reject(new DOMException('Download aborted', 'AbortError'));
      };

      signal?.addEventListener('abort', onAbort, { once: true });
    });
  },

  getWasImmersive(): boolean {
    try {
      const raw = sessionStorage.getItem(WAS_IMMERSIVE_SESSION_KEY);
      return raw === 'true';
    } catch {
      return false;
    }
  },

  setWasImmersive(active: boolean): void {
    try {
      sessionStorage.setItem(WAS_IMMERSIVE_SESSION_KEY, active ? 'true' : 'false');
    } catch {
      // Ignore sessionStorage errors
    }
  }
};
