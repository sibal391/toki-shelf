import { TokiStorage } from '@/platform/storage';
import { TokenCodec } from '../infra/token-codec';
import { emitNotice } from '../infra/event-bus';
import { TokiStore } from './store';
import { applyImportedPreferences, buildSyncPayload } from './backup';
import { unpackSyncEnvelope } from './crdt-merge';
import { CATEGORIES } from '../domain/constants';
import {
  CLOCK_OFFSET_KEY,
  DIRTY_KEY,
  GIST_ETAG_KEY,
  GIST_FALLBACK_KEY,
  GIST_ID_KEY,
  GIST_OFFLINE_DIRTY_KEY,
  GIST_RATE_LIMIT_KEY,
  GIST_RATE_REMAINING_KEY,
  GIST_RATE_RESET_KEY,
  GIST_SYNC_MODE_KEY,
  GIST_TOKEN_KEY,
  GIST_UNPUSHED_KEY,
  LAST_PUSH_TIME_KEY,
  REMOTE_AT_KEY,
  SECURITY_MODE_KEY,
  STORAGE_KEY,
  SYNC_AT_KEY
} from '../domain/storage-keys';
import type { GistFile, GistResponse, TimerHandle } from '../domain/sync';

declare function GM_xmlhttpRequest(details: {
  method?: string;
  url: string;
  headers?: Record<string, string>;
  data?: string | null;
  onload?: (response: {
    status: number;
    statusText: string;
    responseText: string;
    responseHeaders?: string;
  }) => void;
  onerror?: (error: unknown) => void;
}): void;

export type EmptyPushConfirmHandler = (remoteCount: number) => Promise<boolean>;

interface RawGistHttpResult<T> {
  status: number;
  notModified: boolean;
  etag?: string;
  data?: T;
}

export interface GistCredentialsSnapshot {
  token: string | null;
  gistId: string | null;
  etag: string | null;
  remoteAt: string | null;
  syncMode: string | null;
  fallback: string | null;
  rateLimit: string | null;
  rateRemaining: string | null;
  rateReset: string | null;
}

export interface GistPushOptions {
  skipPrePull?: boolean;
  quiet?: boolean;
}

const RECOVERY_BACKOFF_MS = 30_000;

let pushDebounceTimer: TimerHandle = null;
let pendingQueuedPush = false;
let emptyPushConfirmHandler: EmptyPushConfirmHandler | null = null;
let recoveryInFlight = false;
let lastRecoveryAttemptAt = 0;
let lastPullCreatedGist = false;
let lastSyncError: unknown = null;

export function registerEmptyPushConfirmHandler(handler: EmptyPushConfirmHandler): void {
  emptyPushConfirmHandler = handler;
}

function parseResponseHeaders(headersStr?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!headersStr) return headers;
  headersStr.split(/[\r\n]+/).forEach((line) => {
    const parts = line.split(':');
    if (parts.length >= 2) {
      const key = parts[0].trim().toLowerCase();
      const val = parts.slice(1).join(':').trim();
      headers[key] = val;
    }
  });
  return headers;
}

export const TokiGist = {
  _executeLocked: async function <T>(
    operationName: string,
    taskCallback: () => Promise<T>,
    waitIfBusy: boolean = false
  ): Promise<T | false> {
    if (typeof navigator === 'undefined' || !navigator.locks) {
      return await taskCallback();
    }
    if (waitIfBusy) {
      return await navigator.locks.request('toki_global_sync_lock', { mode: 'exclusive' }, async () => {
        return await taskCallback();
      });
    }
    return await navigator.locks.request(
      'toki_global_sync_lock',
      { mode: 'exclusive', ifAvailable: true },
      async (lock) => {
        if (!lock) {
          console.warn(`[Sync] ${operationName} deferred because another sync holds the lock.`);
          return false;
        }
        return await taskCallback();
      }
    );
  },

  getToken: (): string => TokenCodec.decode(TokiStorage.getItem(GIST_TOKEN_KEY)),
  hasToken: (): boolean => Boolean(TokiGist.getToken()),
  getMaskedToken: (): string => TokenCodec.mask(TokiGist.getToken()),
  getGistId: (): string | null => TokiStorage.getItem(GIST_ID_KEY),
  getETag: (): string | null => TokiStorage.getItem(GIST_ETAG_KEY),

  isSecurityMode: (): boolean => TokiStorage.getItem(SECURITY_MODE_KEY) === 'true',
  setSecurityMode: function (enabled: boolean): void {
    TokiStorage.setItem(SECURITY_MODE_KEY, enabled ? 'true' : 'false');
    if (enabled) {
      pendingQueuedPush = false;
      if (pushDebounceTimer) {
        clearTimeout(pushDebounceTimer);
        pushDebounceTimer = null;
      }
    }
  },

  getRawSyncMode: (): boolean => TokiStorage.getItem(GIST_SYNC_MODE_KEY) === 'true',
  getMode: function (): boolean {
    if (this.isSecurityMode()) return false;
    return TokiStorage.getItem(GIST_SYNC_MODE_KEY) === 'true';
  },

  sanitizeToken: (raw: string): string => raw.trim().replace(/^["']+|["']+$/g, '').trim(),

  setCredentials: function (token: string, gistId?: string): void {
    const cleanToken = this.sanitizeToken(token);
    const prevToken = this.getToken();
    const prevGistId = this.getGistId();
    const isTokenChanged = cleanToken !== prevToken;
    TokiStorage.setItem(GIST_TOKEN_KEY, TokenCodec.encode(cleanToken));
    if (gistId) {
      if (gistId !== prevGistId) {
        TokiStorage.removeItem(GIST_ETAG_KEY);
      }
      TokiStorage.setItem(GIST_ID_KEY, gistId);
    } else if (isTokenChanged) {
      TokiStorage.removeItem(GIST_ID_KEY);
      TokiStorage.removeItem(GIST_ETAG_KEY);
      TokiStorage.removeItem(REMOTE_AT_KEY);
    }
    if (isTokenChanged) {
      TokiStorage.removeItem(GIST_FALLBACK_KEY);
      TokiStorage.removeItem(GIST_RATE_REMAINING_KEY);
      TokiStorage.removeItem(GIST_RATE_RESET_KEY);
      TokiStorage.removeItem(GIST_RATE_LIMIT_KEY);
      lastRecoveryAttemptAt = 0;
      recoveryInFlight = false;
    }
  },

  snapshotCredentials: (): GistCredentialsSnapshot => ({
    token: TokiStorage.getItem(GIST_TOKEN_KEY),
    gistId: TokiStorage.getItem(GIST_ID_KEY),
    etag: TokiStorage.getItem(GIST_ETAG_KEY),
    remoteAt: TokiStorage.getItem(REMOTE_AT_KEY),
    syncMode: TokiStorage.getItem(GIST_SYNC_MODE_KEY),
    fallback: TokiStorage.getItem(GIST_FALLBACK_KEY),
    rateLimit: TokiStorage.getItem(GIST_RATE_LIMIT_KEY),
    rateRemaining: TokiStorage.getItem(GIST_RATE_REMAINING_KEY),
    rateReset: TokiStorage.getItem(GIST_RATE_RESET_KEY)
  }),

  restoreCredentials: (snap: GistCredentialsSnapshot): void => {
    const restoreKey = (key: string, val: string | null) => {
      if (val !== null) TokiStorage.setItem(key, val);
      else TokiStorage.removeItem(key);
    };
    restoreKey(GIST_TOKEN_KEY, snap.token);
    restoreKey(GIST_ID_KEY, snap.gistId);
    restoreKey(GIST_ETAG_KEY, snap.etag);
    restoreKey(REMOTE_AT_KEY, snap.remoteAt);
    restoreKey(GIST_SYNC_MODE_KEY, snap.syncMode);
    restoreKey(GIST_FALLBACK_KEY, snap.fallback);
    restoreKey(GIST_RATE_LIMIT_KEY, snap.rateLimit);
    restoreKey(GIST_RATE_REMAINING_KEY, snap.rateRemaining);
    restoreKey(GIST_RATE_RESET_KEY, snap.rateReset);
    lastRecoveryAttemptAt = 0;
    recoveryInFlight = false;
  },

  getLastError: (): unknown => lastSyncError,
  didLastPullCreateGist: (): boolean => lastPullCreatedGist,
  resetRecoveryBackoff: (): void => {
    lastRecoveryAttemptAt = 0;
    recoveryInFlight = false;
  },

  enable: (): void => TokiStorage.setItem(GIST_SYNC_MODE_KEY, 'true'),
  disable: (): void => {
    TokiStorage.removeItem(GIST_SYNC_MODE_KEY);
    TokiStorage.removeItem(GIST_TOKEN_KEY);
    TokiStorage.removeItem(GIST_ID_KEY);
    TokiStorage.removeItem(GIST_ETAG_KEY);
    TokiStorage.removeItem(GIST_FALLBACK_KEY);
    TokiStorage.removeItem(GIST_OFFLINE_DIRTY_KEY);
    TokiStorage.removeItem(GIST_RATE_REMAINING_KEY);
    TokiStorage.removeItem(GIST_RATE_RESET_KEY);
    TokiStorage.removeItem(GIST_RATE_LIMIT_KEY);
    lastRecoveryAttemptAt = 0;
    recoveryInFlight = false;
  },

  headers: function (opts?: { allowConditionalCache?: boolean; omitAuth?: boolean }): Record<string, string> {
    if (opts?.omitAuth) {
      return {
        Accept: 'application/json, text/plain, */*'
      };
    }
    const base: Record<string, string> = {
      Authorization: `Bearer ${this.getToken()}`,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (!opts?.allowConditionalCache) {
      base['Cache-Control'] = 'no-cache';
    }
    return base;
  },

  updateRateLimit: function (headers: Record<string, string>): void {
    const dateStr = headers['date'];
    if (dateStr) {
      const serverTime = new Date(dateStr).getTime();
      if (!Number.isNaN(serverTime)) {
        TokiStorage.setItem(CLOCK_OFFSET_KEY, (serverTime - Date.now()).toString());
      }
    }

    const remaining = headers['x-ratelimit-remaining'];
    const reset = headers['x-ratelimit-reset'];
    const limit = headers['x-ratelimit-limit'];

    const currentLimit = parseInt(TokiStorage.getItem(GIST_RATE_LIMIT_KEY) || '0', 10);
    let isUpgradedLimit = false;

    if (limit !== undefined) {
      const limitVal = parseInt(limit, 10);
      if (this.getToken() && limitVal <= 100) {
        return;
      }
      if (limitVal > currentLimit) {
        isUpgradedLimit = true;
      }
      TokiStorage.setItem(GIST_RATE_LIMIT_KEY, limit);
    }

    const currentReset = parseInt(TokiStorage.getItem(GIST_RATE_RESET_KEY) || '0', 10);
    const currentRemaining = parseInt(TokiStorage.getItem(GIST_RATE_REMAINING_KEY) || '5000', 10);

    if (reset !== undefined && remaining !== undefined) {
      const newReset = parseInt(reset, 10);
      const newRemaining = parseInt(remaining, 10);
      if (
        isUpgradedLimit ||
        newReset > currentReset ||
        (newReset === currentReset && newRemaining <= currentRemaining)
      ) {
        TokiStorage.setItem(GIST_RATE_REMAINING_KEY, remaining);
        TokiStorage.setItem(GIST_RATE_RESET_KEY, reset);
      }
    }

    if (remaining === '0') {
      this.enterOfflineFallback(true);
    }
  },

  getNow: (): number => {
    const offset = parseInt(TokiStorage.getItem(CLOCK_OFFSET_KEY) || '0', 10) || 0;
    return Date.now() + offset;
  },

  getRateLimit: (): { remaining: number; reset: number; limit: number } => {
    const rawRemaining = TokiStorage.getItem(GIST_RATE_REMAINING_KEY);
    const rawReset = TokiStorage.getItem(GIST_RATE_RESET_KEY);
    const rawLimit = TokiStorage.getItem(GIST_RATE_LIMIT_KEY);

    return {
      remaining: rawRemaining ? parseInt(rawRemaining, 10) : -1,
      reset: rawReset ? parseInt(rawReset, 10) * 1000 : 0,
      limit: rawLimit ? parseInt(rawLimit, 10) : -1
    };
  },

  isFallbackMode: (): boolean => TokiStorage.getItem(GIST_FALLBACK_KEY) === 'true',

  isRateLimited: function (): boolean {
    if (!this.isFallbackMode()) return false;
    const rate = this.getRateLimit();
    return rate.remaining === 0 && rate.reset > 0 && this.getNow() < rate.reset;
  },

  enterOfflineFallback: function (isRateLimit: boolean = false): void {
    TokiStorage.setItem(GIST_FALLBACK_KEY, 'true');
    if (isRateLimit) {
      console.warn('[TokiGist] Gist API rate limit exceeded. Dynamic offline fallback engaged.');
    } else {
      console.warn('[TokiGist] Server/Network failure detected. Temporary offline fallback engaged.');
    }
  },

  exitOfflineFallback: (): void => {
    TokiStorage.removeItem(GIST_FALLBACK_KEY);
  },

  checkAndRecoverSync: async function (opts?: { ignoreBackoff?: boolean }): Promise<boolean> {
    if (!this.getMode() || !this.getToken()) return false;
    if (!this.isFallbackMode() || this.isRateLimited()) return false;
    if (recoveryInFlight) return false;

    const now = Date.now();
    if (!opts?.ignoreBackoff && now - lastRecoveryAttemptAt < RECOVERY_BACKOFF_MS) {
      return false;
    }

    recoveryInFlight = true;
    lastRecoveryAttemptAt = now;
    try {
      this.exitOfflineFallback();
      if (TokiStorage.getItem(GIST_OFFLINE_DIRTY_KEY) === 'true') {
        const pushed = await this.push(true, { quiet: true });
        if (pushed) {
          TokiStorage.removeItem(GIST_OFFLINE_DIRTY_KEY);
        }
        return pushed;
      }
      return await this.pull();
    } finally {
      recoveryInFlight = false;
    }
  },

  requestRaw: function <T = unknown>(opts: {
    method?: string;
    url: string;
    headers?: Record<string, string>;
    data?: unknown;
    ifNoneMatch?: string | null;
    omitAuth?: boolean;
    skipRateLimit?: boolean;
  }): Promise<RawGistHttpResult<T>> {
    return new Promise((resolve, reject) => {
      // Hard 0-packet DLP gate
      if (this.isSecurityMode()) {
        return reject(new Error('보안 시설 모드가 활성화되어 외부 Gist 통신이 차단되었습니다.'));
      }
      const endpoint = URL.parse(opts.url);
      const allowedOrigin = opts.omitAuth ? 'https://gist.githubusercontent.com' : 'https://api.github.com';
      if (!endpoint || endpoint.origin !== allowedOrigin || endpoint.username || endpoint.password) {
        return reject(new Error('허용되지 않은 동기화 주소입니다.'));
      }
      if (typeof GM_xmlhttpRequest === 'undefined') {
        return reject(new Error('GM_xmlhttpRequest is not available. Check script permissions.'));
      }

      const allowConditionalCache = Boolean(opts.ifNoneMatch);
      const baseHeaders = this.headers({ allowConditionalCache, omitAuth: opts.omitAuth });
      if (opts.ifNoneMatch) {
        baseHeaders['If-None-Match'] = opts.ifNoneMatch;
      }

      GM_xmlhttpRequest({
        method: opts.method || 'GET',
        url: opts.url,
        headers: opts.headers ? { ...baseHeaders, ...opts.headers } : baseHeaders,
        data: opts.data ? JSON.stringify(opts.data) : null,
        onload: (res) => {
          const parsedHeaders = parseResponseHeaders(res.responseHeaders);
          if (res.responseHeaders && !opts.skipRateLimit && res.status !== 304) {
            this.updateRateLimit(parsedHeaders);
          }

          if (res.status === 304) {
            if (!opts.omitAuth && this.isFallbackMode() && !this.isRateLimited()) {
              this.exitOfflineFallback();
            }
            resolve({
              status: 304,
              notModified: true,
              etag: parsedHeaders['etag'] || opts.ifNoneMatch || undefined
            });
            return;
          }

          if (res.status >= 200 && res.status < 300) {
            if (!opts.omitAuth && this.isFallbackMode() && !this.isRateLimited()) {
              this.exitOfflineFallback();
            }
            try {
              resolve({
                status: res.status,
                notModified: false,
                etag: parsedHeaders['etag'],
                data: JSON.parse(res.responseText) as T
              });
            } catch {
              reject(new Error('Invalid JSON response from Gist API'));
            }
            return;
          }

          const isQuotaExhausted = res.status === 429 || (res.status === 403 && this.getRateLimit().remaining === 0);
          if (isQuotaExhausted) {
            this.enterOfflineFallback(true);
          } else if (res.status >= 500) {
            this.enterOfflineFallback(false);
          }
          let apiMsg = res.statusText || 'API Error';
          try {
            const errBody = JSON.parse(res.responseText || '{}') as { message?: string };
            if (errBody && typeof errBody.message === 'string') apiMsg = errBody.message;
          } catch {
            // ignore non-JSON error body
          }
          reject({ status: res.status, message: apiMsg, responseHeaders: res.responseHeaders });
        },
        onerror: (err) => {
          this.enterOfflineFallback(false);
          reject(err);
        }
      });
    });
  },

  request: async function <T = unknown>(opts: {
    method?: string;
    url: string;
    headers?: Record<string, string>;
    data?: unknown;
    omitAuth?: boolean;
    skipRateLimit?: boolean;
  }): Promise<T> {
    const raw = await this.requestRaw<T>(opts);
    return raw.data as T;
  },

  fetchGistFileRawObject: async function (file?: GistFile): Promise<unknown> {
    if (!file) return {};
    let rawContent: unknown = file.content;
    if (file.truncated || !rawContent) {
      const rawUrl = file.raw_url ? `${file.raw_url}${file.raw_url.includes('?') ? '&' : '?'}cb=${Date.now()}` : '';
      if (!rawUrl) return {};
      rawContent = await this.request({
        url: rawUrl,
        omitAuth: true,
        skipRateLimit: true
      });
    }
    return typeof rawContent === 'string' ? JSON.parse(rawContent || '{}') : rawContent || {};
  },

  inspectRemoteGist: async function (): Promise<{ gistId: string | null; remoteBookmarkCount: number }> {
    const gists = await this.request<GistResponse[]>({ url: 'https://api.github.com/gists?per_page=100' });
    const foundGist = Array.isArray(gists)
      ? gists.find((g) => g.files && g.files['toki_shelf_v4.json'])
      : undefined;
    if (!foundGist) {
      return { gistId: null, remoteBookmarkCount: 0 };
    }
    const rawRes = await this.requestRaw<GistResponse>({ url: `https://api.github.com/gists/${foundGist.id}` });
    const data = rawRes.data;
    const file = data?.files?.['toki_shelf_v4.json'];
    if (!file) {
      return { gistId: foundGist.id, remoteBookmarkCount: 0 };
    }
    const rawJsonObj = await this.fetchGistFileRawObject(file);
    const unpacked = unpackSyncEnvelope(rawJsonObj);
    const remoteBookmarkCount = CATEGORIES.reduce(
      (sum, cat) => sum + Object.keys(unpacked.bookmarks[cat] || {}).length,
      0
    );
    return { gistId: foundGist.id, remoteBookmarkCount };
  },

  pull: async function (
    options: { forceOverwrite?: boolean; waitLock?: boolean; ignoreETag?: boolean } = {}
  ): Promise<boolean> {
    return await this._executeLocked(
      'PULL',
      async () => {
        return await this._corePull({
          forceOverwrite: Boolean(options.forceOverwrite),
          ignoreETag: Boolean(options.ignoreETag || options.forceOverwrite)
        });
      },
      Boolean(options.waitLock)
    );
  },

  /**
   * Single-pass conditional pull:
   * - Sends `If-None-Match: <ETag>` so unchanged Gists return `304 Not Modified` with ZERO rate-limit cost.
   * - On `200 OK`, unpacks v4 envelope and performs CRDT merge in a single roundtrip.
   */
  _corePull: async function (
    options: { forceOverwrite: boolean; ignoreETag?: boolean } = { forceOverwrite: false }
  ): Promise<boolean> {
    lastPullCreatedGist = false;
    lastSyncError = null;
    if (!this.getMode() || !this.getToken()) return false;

    TokiStore.state.isSyncing = true;
    try {
      if (this.isRateLimited()) {
        lastSyncError = { status: 403, message: 'GitHub API rate limit exceeded' };
        return false;
      }

      try {
        let gistId = this.getGistId();
        if (!gistId) {
          const gists = await this.request<GistResponse[]>({ url: 'https://api.github.com/gists?per_page=100' });
          const found = Array.isArray(gists)
            ? gists.find((g) => g.files && g.files['toki_shelf_v4.json'])
            : undefined;
          if (found) {
            gistId = found.id;
            this.setCredentials(this.getToken(), gistId);
          } else {
            const snapshot = TokiStorage.getItem(STORAGE_KEY);
            const initialEnvelope = buildSyncPayload('full');
            const createdRes = await this.requestRaw<GistResponse>({
              method: 'POST',
              url: 'https://api.github.com/gists',
              data: {
                description: 'Toki Shelf v4',
                public: false,
                files: { 'toki_shelf_v4.json': { content: JSON.stringify(initialEnvelope) } }
              }
            });
            const newGist = createdRes.data!;
            this.setCredentials(this.getToken(), newGist.id);
            if (createdRes.etag) TokiStorage.setItem(GIST_ETAG_KEY, createdRes.etag);
            TokiStorage.setItem(REMOTE_AT_KEY, newGist.updated_at);
            if (TokiStorage.getItem(STORAGE_KEY) !== snapshot) {
              pendingQueuedPush = true;
              lastPullCreatedGist = true;
              return true;
            }
            TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
            TokiStorage.setItem(DIRTY_KEY, '0');
            TokiStorage.removeItem(GIST_UNPUSHED_KEY);
            lastPullCreatedGist = true;
            return true;
          }
        }

        const cachedETag = options.ignoreETag ? null : this.getETag();
        const rawRes = await this.requestRaw<GistResponse>({
          url: `https://api.github.com/gists/${gistId}`,
          ifNoneMatch: cachedETag
        });

        if (rawRes.notModified) {
          if (TokiStorage.getItem(GIST_UNPUSHED_KEY) !== 'true') {
            TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
          }
          return true;
        }

        const data = rawRes.data!;

        const file = data.files['toki_shelf_v4.json'];
        if (!file) throw new Error('File not found in Gist');

        let unpacked;
        try {
          const rawObj = await this.fetchGistFileRawObject(file);
          unpacked = unpackSyncEnvelope(rawObj);
        } catch (parseErr) {
          console.error('[TokiGist] Broken Gist JSON data:', parseErr);
          emitNotice('❌ 서버 동기화 실패: 원격 데이터 구조가 올바르지 않습니다.', 'error');
          throw parseErr;
        }

        const { hasChanges } = TokiStore.merge(unpacked.bookmarks, unpacked.tombstones, {
          forceOverwrite: options.forceOverwrite, isDelta: unpacked.isDelta
        });
        if (hasChanges || options.forceOverwrite) TokiStorage.setItem(DIRTY_KEY, '1');

        if (unpacked.prefs) {
          applyImportedPreferences(unpacked.prefs);
        }

        if (rawRes.etag) TokiStorage.setItem(GIST_ETAG_KEY, rawRes.etag);
        TokiStorage.setItem(REMOTE_AT_KEY, data.updated_at);

        if (TokiStorage.getItem(GIST_UNPUSHED_KEY) !== 'true') {
          TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
        }
        return true;
      } catch (e) {
        lastSyncError = e;
        console.error('[TokiGist] Pull Error:', e);
        return false;
      }
    } finally {
      TokiStore.state.isSyncing = false;
    }
  },

  push: function (force: boolean = false, opts: GistPushOptions = {}): Promise<boolean> {
    if (!this.getMode() || !this.getToken()) return Promise.resolve(false);

    if (this.isRateLimited()) {
      lastSyncError = { status: 403, message: 'GitHub API rate limit exceeded' };
      const rate = this.getRateLimit();
      const diff = rate.reset - this.getNow();
      const mins = Math.max(0, Math.floor(diff / 60000));
      const secs = Math.max(0, Math.floor((diff % 60000) / 1000));
      if (force && !opts.quiet) {
        emitNotice(`⚠️ API 할당량 초과: 대기 중 (${mins}분 ${secs}초 남음)`, 'error');
      }
      return Promise.resolve(false);
    }

    if (pushDebounceTimer) {
      clearTimeout(pushDebounceTimer);
      pushDebounceTimer = null;
    }

    const executePush = async (isManual: boolean = false): Promise<boolean> => {
      if (TokiStore.state.isPushing) {
        pendingQueuedPush = true;
        if (!isManual) {
          pushDebounceTimer = setTimeout(() => void this.push(false), 3000);
          return false;
        }
      }

      let acquired = false;
      const lockResult = await this._executeLocked<boolean>(
        'PUSH',
        async () => {
          acquired = true;
          TokiStore.state.isPushing = true;
          pendingQueuedPush = false;
          lastSyncError = null;
          const shouldEmitNotice = isManual && !opts.quiet;
          try {

            if (!this.getGistId()) {
              const success = await this._corePull({ forceOverwrite: false, ignoreETag: true });
              if (!success) {
                if (shouldEmitNotice) emitNotice('❌ Gist를 찾거나 생성할 수 없습니다.', 'error');
                return false;
              }
              if (lastPullCreatedGist) {
                if (shouldEmitNotice) emitNotice('✅ 업로드 완료!', 'success');
                return true;
              }
            } else if (!opts.skipPrePull) {
              // Single-pass conditional pull before push: 0 quota if ETag matches, CRDT merge if remote changed
              if (!await this._corePull({ forceOverwrite: false })) {
                if (shouldEmitNotice) emitNotice('원격 데이터를 확인하지 못해 업로드를 중지했어요.', 'error');
                return false;
              }

              const localData = TokiStore.getBookmarks();
              const localBookmarkCount = CATEGORIES.reduce(
                (sum, cat) => sum + Object.keys(localData[cat] || {}).length,
                0
              );

              if (localBookmarkCount === 0) {
                try {
                  const inspectRes = await this.requestRaw<GistResponse>({
                    url: `https://api.github.com/gists/${this.getGistId()}`
                  });
                  const file = inspectRes.data?.files['toki_shelf_v4.json'];
                  if (file) {
                    const rawObj = await this.fetchGistFileRawObject(file);
                    const unpacked = unpackSyncEnvelope(rawObj);
                    const remoteCount = CATEGORIES.reduce(
                      (sum, cat) => sum + Object.keys(unpacked.bookmarks[cat] || {}).length,
                      0
                    );
                    if (remoteCount > 0) {
                      if (isManual && emptyPushConfirmHandler) {
                        const userConfirmed = await emptyPushConfirmHandler(remoteCount);
                        if (!userConfirmed) {
                          if (shouldEmitNotice) emitNotice('❌ 업로드가 취소되었습니다. 서버 데이터 보호됨.', 'error');
                          return false;
                        }
                      } else {
                        console.warn('[TokiGist] Background push cancelled to protect non-empty remote data.');
                        return false;
                      }
                    }
                  }
                } catch (remoteErr) {
                  console.error('[TokiGist] Failed to verify remote bookmark count:', remoteErr);
                  return false;
                }
              }
            }

            if (shouldEmitNotice) emitNotice('☁️ 서버에 북마크를 업로드 중...');

            const snapshot = TokiStorage.getItem(STORAGE_KEY);
            const envelopeToPush = buildSyncPayload('full');
            const patchRes = await this.requestRaw<GistResponse>({
              method: 'PATCH',
              url: `https://api.github.com/gists/${this.getGistId()}`,
              data: {
                files: {
                  'toki_shelf_v4.json': { content: JSON.stringify(envelopeToPush) }
                }
              }
            });

            if (patchRes.etag) {
              TokiStorage.setItem(GIST_ETAG_KEY, patchRes.etag);
            }
            if (patchRes.data?.updated_at) {
              TokiStorage.setItem(REMOTE_AT_KEY, patchRes.data.updated_at);
            }
            if (TokiStorage.getItem(STORAGE_KEY) !== snapshot) {
              pendingQueuedPush = true;
              return true;
            }
            TokiStorage.setItem(DIRTY_KEY, '0');
            TokiStorage.setItem(LAST_PUSH_TIME_KEY, Date.now().toString());
            TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
            TokiStorage.removeItem(GIST_UNPUSHED_KEY);
            TokiStorage.removeItem(GIST_OFFLINE_DIRTY_KEY);

            if (shouldEmitNotice) emitNotice('✅ 업로드 완료!', 'success');
            return true;
          } catch (e: unknown) {
            lastSyncError = e;
            console.error('[TokiGist] Push Error:', e);
            if (shouldEmitNotice) {
              const status = e && typeof e === 'object' && 'status' in e ? (e as { status: number }).status : 0;
              if (status === 429 || (status === 403 && this.isRateLimited())) {
                const r = this.getRateLimit();
                const diff = r.reset - this.getNow();
                const mins = Math.max(0, Math.floor(diff / 60000));
                const secs = Math.max(0, Math.floor((diff % 60000) / 1000));
                emitNotice(`⚠️ 할당량 소진: ${mins}분 ${secs}초 후 다시 시도하세요.`, 'error');
              } else {
                emitNotice('❌ 업로드 실패: 토큰 또는 권한 확인', 'error');
              }
            }
            return false;
          } finally {
            TokiStore.state.isPushing = false;
            if (pendingQueuedPush && !this.isSecurityMode()) {
              pendingQueuedPush = false;
              pushDebounceTimer = setTimeout(() => void this.push(false), 1500);
            }
          }
        },
        isManual
      );

      if (!acquired && lockResult === false && !isManual && !this.isSecurityMode()) {
        // Lock was temporarily held by another tab; schedule automatic follow-up push
        pushDebounceTimer = setTimeout(() => void this.push(false), 2500);
      }
      return lockResult === true;
    };

    const now = Date.now();
    const lastPush = parseInt(TokiStorage.getItem(LAST_PUSH_TIME_KEY) || '0', 10) || 0;
    const MIN_PUSH_INTERVAL = 10000;

    if (force) {
      return executePush(true);
    }

    const remaining = MIN_PUSH_INTERVAL - (now - lastPush);
    if (remaining <= 0) {
      pushDebounceTimer = setTimeout(() => void executePush(false), 1000);
    } else {
      pushDebounceTimer = setTimeout(() => void executePush(false), Math.max(3000, remaining));
    }
    return Promise.resolve(false);
  }
};
