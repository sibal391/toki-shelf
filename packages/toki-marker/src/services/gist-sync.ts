import { TokiStorage } from '../storage/gm-storage';
import { TokiCrypt } from '../storage/crypto';
import { TokiDBMapper } from '../storage/db-mapper';
import { TokiStore } from './store';
import { ensureStructure, getCleanTitle } from '../parser/series-parser';
import { getEffectiveTime } from '../parser/date-parser';
import { showToast } from '../ui/common/toast';
import { showConfirm } from '../ui/common/modal';
import {
  GIST_TOKEN_KEY,
  GIST_ID_KEY,
  GIST_SYNC_MODE_KEY,
  GIST_FALLBACK_KEY,
  GIST_OFFLINE_DIRTY_KEY,
  GIST_UNPUSHED_KEY,
  GIST_RATE_REMAINING_KEY,
  GIST_RATE_RESET_KEY,
  GIST_RATE_LIMIT_KEY,
  REMOTE_AT_KEY,
  SYNC_AT_KEY,
  DIRTY_KEY
} from '../config/storage-keys';
import type { BookmarkCollection, RuntimeBookmark } from '../types/bookmark';

declare function GM_xmlhttpRequest(details: {
  method?: string;
  url: string;
  headers?: Record<string, string>;
  data?: string | null;
  onload?: (response: { status: number; statusText: string; responseText: string; responseHeaders?: string }) => void;
  onerror?: (error: any) => void;
}): void;

let pushDebounceTimer: any = null;

export const TokiGist = {
  _executeLocked: async function <T>(operationName: string, taskCallback: () => Promise<T>): Promise<T | false> {
    if (!navigator.locks) {
      return await taskCallback();
    }
    return await navigator.locks.request('toki_global_sync_lock', { mode: 'exclusive', ifAvailable: true }, async (lock) => {
      if (!lock) {
        console.warn(`[Sync] ${operationName} is blocked by another process.`);
        return false;
      }
      return await taskCallback();
    });
  },

  getToken: (): string => TokiCrypt.decrypt(TokiStorage.getItem(GIST_TOKEN_KEY)),
  getGistId: (): string | null => TokiStorage.getItem(GIST_ID_KEY),
  getMode: (): boolean => TokiStorage.getItem(GIST_SYNC_MODE_KEY) === 'true',

  setCredentials: (token: string, gistId?: string): void => {
    TokiStorage.setItem(GIST_TOKEN_KEY, TokiCrypt.encrypt(token));
    if (gistId) TokiStorage.setItem(GIST_ID_KEY, gistId);
    TokiStorage.removeItem(GIST_RATE_REMAINING_KEY);
    TokiStorage.removeItem(GIST_RATE_RESET_KEY);
    TokiStorage.removeItem(GIST_RATE_LIMIT_KEY);
  },

  enable: (): void => TokiStorage.setItem(GIST_SYNC_MODE_KEY, 'true'),
  disable: (): void => {
    TokiStorage.removeItem(GIST_SYNC_MODE_KEY);
    TokiStorage.removeItem(GIST_TOKEN_KEY);
    TokiStorage.removeItem(GIST_ID_KEY);
    TokiStorage.removeItem(GIST_FALLBACK_KEY);
    TokiStorage.removeItem(GIST_OFFLINE_DIRTY_KEY);
    TokiStorage.removeItem(GIST_RATE_REMAINING_KEY);
    TokiStorage.removeItem(GIST_RATE_RESET_KEY);
    TokiStorage.removeItem(GIST_RATE_LIMIT_KEY);
  },

  headers: function (): Record<string, string> {
    return {
      Authorization: `Bearer ${this.getToken()}`,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
      'X-GitHub-Api-Version': '2022-11-28'
    };
  },

  updateRateLimit: function (headersStr?: string): void {
    if (!headersStr) return;
    const headers: Record<string, string> = {};
    headersStr.split(/[\r\n]+/).forEach((line) => {
      const parts = line.split(':');
      if (parts.length >= 2) {
        const key = parts[0].trim().toLowerCase();
        const val = parts.slice(1).join(':').trim();
        headers[key] = val;
      }
    });

    const dateStr = headers['date'];
    if (dateStr) {
      const serverTime = new Date(dateStr).getTime();
      if (!isNaN(serverTime)) {
        TokiStorage.setItem('toki_clock_offset', (serverTime - Date.now()).toString());
      }
    }

    const remaining = headers['x-ratelimit-remaining'];
    const reset = headers['x-ratelimit-reset'];
    const limit = headers['x-ratelimit-limit'];

    if (limit !== undefined) {
      const limitVal = parseInt(limit, 10);
      if (this.getMode() && this.getToken() && limitVal <= 100) {
        return;
      }
      TokiStorage.setItem(GIST_RATE_LIMIT_KEY, limit);
    }

    const currentReset = parseInt(TokiStorage.getItem(GIST_RATE_RESET_KEY) || '0', 10);
    const currentRemaining = parseInt(TokiStorage.getItem(GIST_RATE_REMAINING_KEY) || '5000', 10);

    if (reset !== undefined && remaining !== undefined) {
      const newReset = parseInt(reset, 10);
      const newRemaining = parseInt(remaining, 10);
      if (newReset > currentReset || (newReset === currentReset && newRemaining <= currentRemaining)) {
        TokiStorage.setItem(GIST_RATE_REMAINING_KEY, remaining);
        TokiStorage.setItem(GIST_RATE_RESET_KEY, reset);
      }
    }

    if (remaining === '0') {
      this.enterOfflineFallback(true);
    }
  },

  getNow: (): number => {
    const offset = parseInt(TokiStorage.getItem('toki_clock_offset') || '0', 10);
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
    console.log('[TokiGist] Restored online sync mode.');
  },

  checkAndRecoverSync: async function (): Promise<void> {
    if (!this.getMode() || !this.getToken()) return;

    const rate = this.getRateLimit();
    const now = this.getNow();

    if (this.isFallbackMode()) {
      if (now >= rate.reset || rate.remaining > 0) {
        this.exitOfflineFallback();
        if (TokiStorage.getItem(GIST_OFFLINE_DIRTY_KEY) === 'true') {
          TokiStorage.removeItem(GIST_OFFLINE_DIRTY_KEY);
          await this.push(false);
        } else {
          await this.pull();
        }
      }
    }
  },

  request: function <T = any>(opts: { method?: string; url: string; headers?: Record<string, string>; data?: any }): Promise<T> {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest === 'undefined') {
        return reject(new Error('GM_xmlhttpRequest is not available. Check script permissions.'));
      }
      GM_xmlhttpRequest({
        method: opts.method || 'GET',
        url: opts.url,
        headers: opts.headers ? Object.assign(this.headers(), opts.headers) : this.headers(),
        data: opts.data ? JSON.stringify(opts.data) : null,
        onload: (res) => {
          if (res.responseHeaders) {
            this.updateRateLimit(res.responseHeaders);
          }
          if (res.status >= 200 && res.status < 300) {
            try {
              resolve(JSON.parse(res.responseText));
            } catch {
              reject(new Error('Invalid JSON response from Gist API'));
            }
          } else {
            if (res.status === 403 || res.status === 429) {
              this.enterOfflineFallback(true);
            } else if (res.status >= 500) {
              this.enterOfflineFallback(false);
            }
            reject({ status: res.status, message: res.statusText || 'API Error', responseHeaders: res.responseHeaders });
          }
        },
        onerror: (err) => {
          this.enterOfflineFallback(false);
          reject(err);
        }
      });
    });
  },

  pull: async function (options = { forceOverwrite: false }): Promise<boolean | false> {
    return await this._executeLocked('PULL', async () => {
      return await this._corePull(options);
    });
  },

  _corePull: async function (options = { forceOverwrite: false }): Promise<boolean> {
    if (!this.getMode() || !this.getToken()) return false;

    TokiStore.state.isSyncing = true;
    try {
      await this.checkAndRecoverSync();

      const rate = this.getRateLimit();
      if (this.isFallbackMode() && this.getNow() < rate.reset) {
        return false;
      }

      try {
        let gistId = this.getGistId();
        if (!gistId) {
          const gists = (await this.request({ url: 'https://api.github.com/gists' })) as any[];
          const found = gists.find((g: any) => g.files['toki_bookmarks_sync.json']);
          if (found) {
            gistId = found.id;
            this.setCredentials(this.getToken(), gistId);
          } else {
            const newGist = await this.request({
              method: 'POST',
              url: 'https://api.github.com/gists',
              data: {
                description: 'Newtoki Bookmark Sync',
                public: false,
                files: { 'toki_bookmarks_sync.json': { content: JSON.stringify(TokiStore.getBookmarks()) } }
              }
            });
            this.setCredentials(this.getToken(), newGist.id);
            TokiStorage.setItem(REMOTE_AT_KEY, newGist.updated_at);
            return true;
          }
        }

        const data = await this.request({ url: `https://api.github.com/gists/${gistId}` });
        const file = data.files['toki_bookmarks_sync.json'];
        if (!file) throw new Error('File not found in Gist');

        let content = file.content;
        if (file.truncated || !content) {
          content = await this.request({ url: `${file.raw_url}?cb=${Date.now()}` });
        }

        let remoteData: BookmarkCollection;
        try {
          const parsedData = ensureStructure(JSON.parse(content || '{}'));
          remoteData = TokiDBMapper.deserialize(parsedData);
        } catch (parseErr) {
          console.error('Broken Gist JSON data:', parseErr);
          showToast('❌ 서버 동기화 실패: 원격 데이터 구조가 올바르지 않습니다.', 'error');
          throw parseErr;
        }

        const remoteUpdatedAt = data.updated_at;
        const localData = TokiStore.getBookmarks();
        const localNovelCount = Object.keys(localData.novel || {}).length;
        const localManhwaCount = Object.keys(localData.manhwa || {}).length;
        const localWebtoonCount = Object.keys(localData.webtoon || {}).length;
        const isLocalEmpty = localNovelCount + localManhwaCount + localWebtoonCount === 0;

        const merged: BookmarkCollection = {
          manhwa: { ...localData.manhwa },
          webtoon: { ...localData.webtoon },
          novel: { ...localData.novel }
        };
        let hasChanges = false;
        const lastSyncAt = parseInt(TokiStorage.getItem(SYNC_AT_KEY) || '0', 10);
        const categories: (keyof BookmarkCollection)[] = ['manhwa', 'webtoon', 'novel'];

        for (const cat of categories) {
          const remoteCatData = remoteData[cat] || {};
          const localCatData = localData[cat] || {};

          for (const [key, remoteItem] of Object.entries(remoteCatData)) {
            const localItem = localCatData[key];
            if (!localItem) {
              const remoteTime = getEffectiveTime(remoteItem);
              if (!options.forceOverwrite && isLocalEmpty === false && lastSyncAt > 0 && remoteTime <= lastSyncAt) {
                hasChanges = true;
              } else {
                merged[cat][key] = remoteItem;
                hasChanges = true;
              }
            } else {
              if (options.forceOverwrite) {
                merged[cat][key] = remoteItem;
                hasChanges = true;
              } else {
                const localReadTime = localItem.lastReadAt || 0;
                const remoteReadTime = remoteItem.lastReadAt || 0;
                const localUpdateTime = Math.max(
                  localItem.exactUpdatedAt || 0,
                  localItem.parsedUpdatedAt || 0,
                  localItem.latestUpdatedAt || 0,
                  localItem.addedAt || 0
                );
                const remoteUpdateTime = Math.max(
                  remoteItem.exactUpdatedAt || 0,
                  remoteItem.parsedUpdatedAt || 0,
                  remoteItem.latestUpdatedAt || 0,
                  remoteItem.addedAt || 0
                );

                let itemChanged = false;
                const mergedItem = { ...localItem };

                if (remoteReadTime > localReadTime) {
                  mergedItem.lastReadEp = remoteItem.lastReadEp;
                  mergedItem.lastReadEpLink = remoteItem.lastReadEpLink;
                  mergedItem.lastReadAt = remoteItem.lastReadAt;
                  mergedItem.nextEp = remoteItem.nextEp;
                  mergedItem.nextEpLink = remoteItem.nextEpLink;
                  itemChanged = true;
                } else if (remoteReadTime === localReadTime && remoteUpdateTime > localUpdateTime) {
                  if (remoteItem.nextEpLink && !localItem.nextEpLink) {
                    mergedItem.nextEp = remoteItem.nextEp;
                    mergedItem.nextEpLink = remoteItem.nextEpLink;
                    itemChanged = true;
                  }
                }

                if (remoteUpdateTime > localUpdateTime) {
                  mergedItem.latestEp = remoteItem.latestEp;
                  mergedItem.exactUpdatedAt = remoteItem.exactUpdatedAt;
                  mergedItem.parsedUpdatedAt = remoteItem.parsedUpdatedAt;
                  mergedItem.latestUpdatedAt = remoteItem.latestUpdatedAt;
                  mergedItem.status = remoteItem.status || localItem.status;
                  mergedItem.genres = remoteItem.genres || localItem.genres;
                  mergedItem.author = remoteItem.author || localItem.author;
                  mergedItem.thumb = remoteItem.thumb || localItem.thumb;
                  itemChanged = true;
                }

                if (itemChanged) {
                  merged[cat][key] = mergedItem;
                  hasChanges = true;
                }
              }
            }
          }

          if (!options.forceOverwrite && !isLocalEmpty) {
            for (const key of Object.keys(localCatData)) {
              if (!remoteCatData[key]) {
                const localItem = localCatData[key];
                const addedTime = localItem.addedAt || 0;
                if (lastSyncAt > 0 && addedTime < lastSyncAt) {
                  delete merged[cat][key];
                  hasChanges = true;
                }
              }
            }
          }
        }

        if (hasChanges || options.forceOverwrite) {
          TokiStore.saveBookmarks(merged, { silent: true });
        }

        TokiStorage.setItem(REMOTE_AT_KEY, remoteUpdatedAt);

        if (TokiStorage.getItem(GIST_UNPUSHED_KEY) !== 'true') {
          TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
        }
        return true;
      } catch (e) {
        console.error('Gist Pull Error:', e);
        return false;
      }
    } finally {
      TokiStore.state.isSyncing = false;
    }
  },

  checkNeedPull: async function (): Promise<boolean> {
    if (!this.getMode() || !this.getToken() || !this.getGistId()) return false;

    const rate = this.getRateLimit();
    if (this.isFallbackMode() && this.getNow() < rate.reset) {
      return false;
    }

    try {
      const lastRemoteAt = TokiStorage.getItem(REMOTE_AT_KEY);
      const headers: Record<string, string> = {};
      if (lastRemoteAt) {
        const date = new Date(lastRemoteAt);
        if (!isNaN(date.getTime())) {
          headers['If-Modified-Since'] = date.toUTCString();
        }
      }

      const data = await this.request({
        url: `https://api.github.com/gists/${this.getGistId()}`,
        headers
      });

      const remoteUpdatedAt = data.updated_at;
      return remoteUpdatedAt !== lastRemoteAt;
    } catch (e: any) {
      if (e.status === 304) {
        return false;
      }
      console.error('Failed to check remote update status:', e);
      return false;
    }
  },

  push: function (force: boolean = false): void {
    if (!this.getMode() || !this.getToken()) return;

    const rate = this.getRateLimit();
    if (this.isFallbackMode() && this.getNow() < rate.reset) {
      const diff = rate.reset - this.getNow();
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      if (force) {
        showToast(`⚠️ API 할당량 초과: 대기 중 (${mins}분 ${secs}초 남음)`, 'error');
      }
      return;
    }

    if (pushDebounceTimer) clearTimeout(pushDebounceTimer);

    const executePush = async (isManual: boolean = false) => {
      if (TokiStore.state.isPushing) {
        pushDebounceTimer = setTimeout(() => this.push(false), 5000);
        return;
      }

      return await this._executeLocked('PUSH', async () => {
        TokiStore.state.isPushing = true;
        try {
          let remoteBookmarkCount = 0;
          let hasFetchedRemote = false;

          if (!this.getGistId()) {
            const success = await this._corePull();
            if (!success) {
              if (isManual) showToast('❌ Gist를 찾거나 생성할 수 없습니다.', 'error');
              return;
            }
          } else {
            const needPull = await this.checkNeedPull();
            if (needPull) {
              await this._corePull();
            }

            const localData = TokiStore.getBookmarks();
            const localBookmarkCount = ['novel', 'manhwa', 'webtoon'].reduce(
              (sum, cat) => sum + Object.keys((localData as any)[cat] || {}).length,
              0
            );

            if (localBookmarkCount === 0) {
              try {
                const data = await this.request({ url: `https://api.github.com/gists/${this.getGistId()}` });
                const file = data.files['toki_bookmarks_sync.json'];
                if (file) {
                  let content = file.content;
                  if (file.truncated || !content) {
                    content = await this.request({ url: `${file.raw_url}?cb=${Date.now()}` });
                  }
                  const parsed = JSON.parse(content || '{}');
                  remoteBookmarkCount = ['novel', 'manhwa', 'webtoon'].reduce(
                    (sum, cat) => sum + Object.keys(parsed[cat] || {}).length,
                    0
                  );
                  hasFetchedRemote = true;
                }
              } catch (remoteErr) {
                console.error('Failed to get remote counts:', remoteErr);
              }
            }

            if (localBookmarkCount === 0 && hasFetchedRemote && remoteBookmarkCount > 0) {
              if (isManual) {
                const userConfirmed = await showConfirm(
                  '⚠️ 빈 데이터 업로드 경고',
                  `현재 로컬(기기)의 북마크가 0개이지만, 백업 서버(Gist)에는 ${remoteBookmarkCount}개의 북마크가 저장되어 있습니다.\n\n정말로 서버의 백업 데이터를 모두 삭제하고 초기화하시겠습니까?`
                );
                if (!userConfirmed) {
                  showToast('❌ 업로드가 취소되었습니다. 서버 데이터 보호됨.', 'error');
                  return;
                }
              } else {
                console.warn('Background push cancelled to protect remote data.');
                return;
              }
            }
          }

          if (isManual) showToast('☁️ 서버에 북마크를 업로드 중...');

          const dataToPush = TokiDBMapper.serialize(TokiStore.getBookmarks());
          const data = await this.request({
            method: 'PATCH',
            url: `https://api.github.com/gists/${this.getGistId()}`,
            data: { files: { 'toki_bookmarks_sync.json': { content: JSON.stringify(dataToPush) } } }
          });

          TokiStorage.setItem(REMOTE_AT_KEY, data.updated_at);
          TokiStorage.setItem(DIRTY_KEY, '0');
          TokiStorage.setItem('toki_last_push_time', Date.now().toString());
          TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
          TokiStorage.removeItem(GIST_UNPUSHED_KEY);

          if (isManual) showToast('✅ 업로드 완료!', 'success');
        } catch (e: any) {
          console.error('Gist Push Error:', e);
          if (isManual) {
            if (e.status === 403 || e.status === 429) {
              const r = this.getRateLimit();
              const diff = r.reset - this.getNow();
              const mins = Math.max(0, Math.floor(diff / 60000));
              const secs = Math.max(0, Math.floor((diff % 60000) / 1000));
              showToast(`⚠️ 할당량 소진: ${mins}분 ${secs}초 후 다시 시도하세요.`, 'error');
            } else {
              showToast('❌ 업로드 실패: 토큰 또는 권한 확인', 'error');
            }
          }
        } finally {
          TokiStore.state.isPushing = false;
        }
      });
    };

    const now = Date.now();
    const lastPush = parseInt(TokiStorage.getItem('toki_last_push_time') || '0', 10);
    const MIN_PUSH_INTERVAL = 10000;

    if (force) {
      executePush(true);
    } else {
      const remaining = MIN_PUSH_INTERVAL - (now - lastPush);
      if (remaining <= 0) {
        pushDebounceTimer = setTimeout(() => executePush(false), 1000);
      } else {
        pushDebounceTimer = setTimeout(() => executePush(false), Math.max(3000, remaining));
      }
    }
  }
};
