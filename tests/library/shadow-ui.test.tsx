import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokiStore } from '@/library/services/store';
import { TokiGist } from '@/library/services/gist-sync';
import { TokiPreferences } from '@/library/services/preferences';
import { renderFavoritesList } from '@/library/ui/favorites/dashboard';
import { ensureOverlayHostMounted } from '@/library/ui/modals/OverlayHost';
import { openBackupFileImport, showImportDialog } from '@/library/ui/common/modal';
import {
  compactViewportSignal,
  selectedGenresSignal,
  selectedStatesSignal,
  syncModalOpenSignal,
  syncSignalsFromStorage,
  toastsSignal
} from '@/library/ui/state/ui-signals';
import { connectPages } from '@/pages';
import { ID_BOOKMARKS_WRAPPER } from '@/library/domain/constants';
import { TEXT_BRIDGE_AT_KEY } from '@/library/domain/storage-keys';

describe('Shadow DOM + Preact Dashboard Rendering, Responsive Layout & XSS Isolation', () => {
  beforeEach(() => {
    localStorage.clear();
    TokiStore.invalidateCache();
    selectedStatesSignal.value = [];
    selectedGenresSignal.value = [];
    compactViewportSignal.value = false;
    syncModalOpenSignal.value = false;
    document.body.innerHTML = '<main class="container"></main>';
  });

  it('renders bookmarks inside isolated Shadow Root, neutralizes XSS, and has zero phantom alignment spacers', () => {
    const xssTitle = '"><img src=x onerror="window.__xss=1">';
    const books = {
      manhwa: {
        xss1: {
          id: 'xss1',
          title: xssTitle,
          author: '<b>작가</b>',
          genres: '판타지 액션',
          url: 'javascript:alert(1)',
          thumb: 'https://cdn.example.com/thumb.jpg',
          status: 'ongoing',
          firstEpLink: '/manhwa/xss1/ep-1',
          latestEp: '5화',
          lastReadEp: null,
          lastReadEpLink: null,
          lastReadAt: null,
          nextEp: null,
          nextEpLink: null,
          addedAt: 1000,
          latestUpdatedAt: 2000,
          exactUpdatedAt: 2000,
          parsedUpdatedAt: 2000,
          lastScannedAt: null,
          paidEps: ['6화'],
          paidToFreeTransitionAt: 0,
          isMissing: false
        }
      },
      webtoon: {},
      novel: {}, anime: {}
    };
    expect(() => TokiStore.saveBookmarks(books)).toThrow(/작품 주소/);
    // Exercise the independent UI guard even when a malformed link never reaches disk.
    vi.spyOn(TokiStore, 'getBookmarks').mockReturnValueOnce(books);
    renderFavoritesList();
    vi.mocked(TokiStore.getBookmarks).mockRestore();

    const host = document.getElementById(ID_BOOKMARKS_WRAPPER);
    expect(host).not.toBeNull();
    expect(host!.shadowRoot).not.toBeNull();

    // Light DOM outside shadowRoot contains zero bookmark markup
    expect(host!.innerHTML).toBe('');

    const shadow = host!.shadowRoot!;
    const titleSpan = shadow.querySelector('.title-text');
    expect(titleSpan?.textContent).toBe(xssTitle);
    expect(shadow.querySelectorAll('img[onerror]').length).toBe(0);

    // Ensure phantom empty .chk spacers that caused +6px horizontal text offset are completely gone
    expect(shadow.querySelectorAll('.state-toggle .chk').length).toBe(0);

    // Malicious javascript: URL must be sanitized to '#'
    const cardTopLink = shadow.querySelector('.toki-card-top') as HTMLAnchorElement | null;
    expect(cardTopLink?.getAttribute('href')).toBe('#');

    // Delete button is a sibling of <a.toki-card-top>, never nested inside <a>
    const delBtn = shadow.querySelector('.toki-card-del-btn');
    expect(delBtn).not.toBeNull();
    expect(cardTopLink?.contains(delBtn!)).toBe(false);
  });

  it('supports interactive UP/state stat chips, PC grid/list toggle, reactive mobile switch, and Escape modal close', async () => {
    const now = Date.now();
    TokiStore.saveBookmarks({
      manhwa: {
        upWork: {
          id: 'upWork',
          title: '업데이트된 작품',
          author: '작가A',
          genres: '판타지',
          url: '/manhwa/upWork',
          thumb: '',
          status: 'ongoing',
          firstEpLink: '/manhwa/upWork/1',
          latestEp: '10화',
          lastReadEp: '9화',
          lastReadEpLink: '/manhwa/upWork/9',
          lastReadAt: now - 10_000,
          nextEp: '10화',
          nextEpLink: '/manhwa/upWork/10',
          addedAt: now - 50_000,
          latestUpdatedAt: now,
          exactUpdatedAt: now,
          parsedUpdatedAt: now,
          lastScannedAt: now,
          paidEps: [],
          paidToFreeTransitionAt: 0,
          isMissing: false
        },
        clrWork: {
          id: 'clrWork',
          title: '정주행 완료 작품',
          author: '작가B',
          genres: '일상',
          url: '/manhwa/clrWork',
          thumb: '',
          status: 'completed',
          firstEpLink: '/manhwa/clrWork/1',
          latestEp: '20화',
          lastReadEp: '20화',
          lastReadEpLink: '/manhwa/clrWork/20',
          lastReadAt: now,
          nextEp: null,
          nextEpLink: null,
          addedAt: now - 60_000,
          latestUpdatedAt: now - 20_000,
          exactUpdatedAt: now - 20_000,
          parsedUpdatedAt: now - 20_000,
          lastScannedAt: now,
          paidEps: [],
          paidToFreeTransitionAt: 0,
          isMissing: false
        }
      },
      webtoon: {},
      novel: {}, anime: {}
    });

    syncSignalsFromStorage();
    ensureOverlayHostMounted();
    renderFavoritesList();

    const shadow = document.getElementById(ID_BOOKMARKS_WRAPPER)!.shadowRoot!;
    expect(shadow.querySelector('.toki-shadow-root')?.classList.contains('toki-pc')).toBe(true);
    expect(shadow.querySelector('.toki-card-grid')?.classList.contains('mode-grid')).toBe(true);
    expect(shadow.querySelectorAll('.toki-card').length).toBe(2);

    // Filter by UP chip -> only upWork remains
    const upChip = shadow.querySelector('.toki-stat-chip.chip-up') as HTMLButtonElement;
    expect(upChip.textContent).toContain('1');
    upChip.click();
    await new Promise((r) => setTimeout(r, 10));
    expect(shadow.querySelectorAll('.toki-card').length).toBe(1);
    expect(shadow.querySelector('.title-text')?.textContent).toBe('업데이트된 작품');

    // Switch PC view mode from 2-column grid to 1-column compact list
    const viewBtns = shadow.querySelectorAll('.toki-view-btn');
    (viewBtns[1] as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 10));
    expect(TokiPreferences.getViewMode()).toBe('list');
    expect(shadow.querySelector('.toki-card-grid')?.classList.contains('mode-list')).toBe(true);

    // Switch reactively to compact smartphone viewport
    compactViewportSignal.value = true;
    await new Promise((r) => setTimeout(r, 10));
    expect(shadow.querySelector('.toki-shadow-root')?.classList.contains('toki-mobile')).toBe(true);
    expect(shadow.querySelector('select.toki-sort-native')).not.toBeNull();

    // Open Sync modal and verify 3-part header/body/footer sheet structure & Escape close
    syncModalOpenSignal.value = true;
    await new Promise((r) => setTimeout(r, 10));
    const overlayShadow = document.getElementById('toki-overlay-host')!.shadowRoot!;
    expect(overlayShadow.querySelector('.toki-sync-modal-box')).not.toBeNull();
    expect(overlayShadow.querySelector('.toki-sync-modal-head')).not.toBeNull();
    expect(overlayShadow.querySelector('.toki-sync-modal-body')).not.toBeNull();
    expect(overlayShadow.querySelector('.toki-sync-footer')).not.toBeNull();

    // Open stacked Import Dialog and verify column buttons use non-collapsing .is-column class
    const importPromise = showImportDialog();
    await new Promise((r) => setTimeout(r, 10));
    const importBtnWrap = overlayShadow.querySelector('.toki-modal-btns.is-column');
    expect(importBtnWrap).not.toBeNull();
    (importBtnWrap!.querySelector('.toki-modal-btn.cancel') as HTMLButtonElement).click();
    expect(await importPromise).toBeNull();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await new Promise((r) => setTimeout(r, 10));
    expect(syncModalOpenSignal.value).toBe(false);
    expect(overlayShadow.querySelector('.toki-sync-modal-box')).toBeNull();
  });

  it('synchronizes lastReadEp and nextEpLink once on a rendered SPA episode with zero network fetch', async () => {
    TokiStore.saveBookmarks({
      manhwa: {
        'w-bridge': {
          id: 'w-bridge',
          title: '브리지 테스트 만화',
          author: '작가',
          genres: '판타지',
          url: '/manhwa/w-bridge',
          thumb: '',
          status: 'ongoing',
          firstEpLink: '/manhwa/w-bridge/ep-1',
          latestEp: '3화',
          lastReadEp: '1화',
          lastReadEpLink: '/manhwa/w-bridge/ep-1',
          lastReadAt: 1000,
          nextEp: '2화',
          nextEpLink: '/manhwa/w-bridge/ep-2',
          addedAt: 1000,
          latestUpdatedAt: 1000,
          exactUpdatedAt: 1000,
          parsedUpdatedAt: 1000,
          lastScannedAt: null,
          paidEps: [],
          paidToFreeTransitionAt: 0,
          isMissing: false
        }
      },
      webtoon: {},
      novel: {}, anime: {}
    });

    const flight = `5:${JSON.stringify([
      '$',
      '$L2e',
      null,
      {
        workTitle: '브리지 테스트 만화',
        sourceWorkId: 'w-bridge',
        episodeId: 'ep-1',
        epLabel: '1화',
        allEpisodes: [
          { sourceEpisodeId: 'ep-3', title: '3화', epNo: 3, active: false },
          { sourceEpisodeId: 'ep-2', title: '2화', epNo: 2, active: false },
          { sourceEpisodeId: 'ep-1', title: '1화', epNo: 1, active: true }
        ]
      }
    ])}\n`;

    document.body.innerHTML = `
      <div class="vw-root"><div class="vw-bot-actions"><button aria-label="책갈피">책갈피</button></div><div class="vw-imgs"><img src="https://example.test/p1.webp"></div></div>
      <script>self.__next_f.push([1,${JSON.stringify(flight)}])</script>
    `;

    const stop = connectPages();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    history.pushState(null, '', '/manhwa/w-bridge/ep-2');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    expect(TokiStore.getBookmarks().manhwa['w-bridge'].lastReadEp).toBe('1화');
    const current = document.querySelector<HTMLImageElement>('.vw-imgs img')!;
    current.src = 'https://example.test/p2.webp';
    Object.defineProperties(current, { complete: {value:true}, naturalWidth: {value:800} });
    current.dispatchEvent(new Event('load'));
    await new Promise((r) => setTimeout(r, 60));
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    stop();

    const updated = TokiStore.getBookmarks().manhwa['w-bridge'];
    expect(updated.lastReadEp).toBe('2화');
    expect(updated.lastReadEpLink).toBe('/manhwa/w-bridge/ep-2');
    expect(updated.nextEp).toBe('3화');
    expect(updated.nextEpLink).toBe('/manhwa/w-bridge/ep-3');
  });

  it('handles SyncCenterModal code generation, clipboard fallback, empty delta guidance, Escape from focused inputs, and drag-out backdrop guard', async () => {
    toastsSignal.value = [];
    TokiGist.disable();

    TokiStore.saveBookmarks({
      manhwa: {
        syncWork: {
          id: 'syncWork',
          title: '동기화 테스트 작품',
          author: '작가',
          genres: '판타지',
          url: '/manhwa/syncWork',
          thumb: '',
          status: 'ongoing',
          firstEpLink: '/manhwa/syncWork/1',
          latestEp: '5화',
          lastReadEp: '3화',
          lastReadEpLink: '/manhwa/syncWork/3',
          lastReadAt: 10_000,
          nextEp: '4화',
          nextEpLink: '/manhwa/syncWork/4',
          addedAt: 5_000,
          latestUpdatedAt: 10_000,
          exactUpdatedAt: 10_000,
          parsedUpdatedAt: 10_000,
          lastScannedAt: 10_000,
          paidEps: [],
          paidToFreeTransitionAt: 0,
          isMissing: false,
          progAt: 10_000,
          catAt: 10_000
        }
      },
      webtoon: {},
      novel: {}, anime: {}
    });

    // Set anchor in future so default delta_auto has 0 items
    const futureAnchor = String(Date.now() + 60_000);
    localStorage.setItem(TEXT_BRIDGE_AT_KEY, futureAnchor);

    // Force navigator.clipboard.writeText failure to verify GM_setClipboard fallback chain
    const origClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn().mockRejectedValue(new Error('Permission denied'))
      }
    });

    const gmClipboardSpy = vi.fn();
    (globalThis as Record<string, unknown>).GM_setClipboard = gmClipboardSpy;

    try {
      syncSignalsFromStorage();
      ensureOverlayHostMounted();
      syncModalOpenSignal.value = true;
      await new Promise((r) => setTimeout(r, 20));

      const overlayShadow = document.getElementById('toki-overlay-host')!.shadowRoot!;
      const generateBtn = Array.from(overlayShadow.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('코드 생성·복사')
      ) as HTMLButtonElement;
      const textarea = overlayShadow.querySelector('.toki-transfer-textarea') as HTMLTextAreaElement;
      const scopeSelect = overlayShadow.querySelector('.toki-export-select') as HTMLSelectElement;

      // 1. Clicking Generate on 0-item delta shows guidance toast and preserves empty textarea & anchor
      generateBtn.click();
      await new Promise((r) => setTimeout(r, 20));
      expect(textarea.value).toBe('');
      expect(localStorage.getItem(TEXT_BRIDGE_AT_KEY)).toBe(futureAnchor);
      expect(toastsSignal.value.some((t) => t.message.includes('변경된 항목이 없습니다'))).toBe(true);

      // 2. Switch scope to 'full' and click Generate -> populates TM1 code, renders stats, copies via GM_setClipboard fallback
      scopeSelect.value = 'full';
      scopeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 15));

      generateBtn.click();
      await new Promise((r) => setTimeout(r, 50));

      expect(textarea.value.startsWith('TM1:')).toBe(true);
      expect(overlayShadow.querySelector('.toki-transfer-stats')).not.toBeNull();
      expect(gmClipboardSpy).toHaveBeenCalledWith(textarea.value, 'text');

      // 3. Changing scope clears stale export stats banner
      scopeSelect.value = 'delta_12h';
      scopeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 15));
      expect(overlayShadow.querySelector('.toki-transfer-stats')).toBeNull();

      // 4. Dragging from inside modal to backdrop must NOT close modal
      const modalBox = overlayShadow.querySelector('.toki-sync-modal-box') as HTMLElement;
      const backdrop = overlayShadow.querySelector('.toki-sync-modal-bg') as HTMLElement;
      modalBox.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 10));
      expect(syncModalOpenSignal.value).toBe(true);

      // 5. Pressing Escape while focused inside textarea inside modal box MUST close modal
      textarea.focus();
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
      await new Promise((r) => setTimeout(r, 15));
      expect(syncModalOpenSignal.value).toBe(false);
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: origClipboard
      });
      delete (globalThis as Record<string, unknown>).GM_setClipboard;
    }
  });

  it('respects autoPushToGist: false when importing a backup file via openBackupFileImport', async () => {
    const gmXhrSpy = vi.fn();
    (globalThis as Record<string, unknown>).GM_xmlhttpRequest = gmXhrSpy;

    TokiGist.setCredentials('ghp_validToken1234567890', 'gist-1');
    TokiGist.enable();
    TokiGist.setSecurityMode(false);
    ensureOverlayHostMounted();

    const backupJson = JSON.stringify({
      _meta: {
        app: 'toki-marker',
        version: 3,
        scope: 'full',
        isDelta: false,
        sinceTimestamp: 0,
        exportedAt: 20_000,
        workCount: 1,
        deletedCount: 0
      },
      bookmarks: {
        manhwa: {
          fileWork: {
            title: '파일에서 불러온 작품',
            status: 'ongoing',
            latestEp: '7화',
            addedAt: 10_000,
            latestUpdatedAt: 15_000,
            updatedAt: 15_000,
            progAt: 10_000,
            catAt: 15_000
          }
        },
        webtoon: {},
        novel: {}
      }
    });

    const origClick = HTMLInputElement.prototype.click;
    let createdInput: HTMLInputElement | null = null;
    HTMLInputElement.prototype.click = function () {
      createdInput = this;
    };

    try {
      openBackupFileImport({ autoPushToGist: false });
      expect(createdInput).not.toBeNull();

      const fakeFile = new File([backupJson], 'backup.json', { type: 'application/json' });
      Object.defineProperty(createdInput!, 'files', {
        configurable: true,
        value: [fakeFile]
      });
      createdInput!.dispatchEvent(new Event('change'));
      await new Promise((r) => setTimeout(r, 40));

      const overlayShadow = document.getElementById('toki-overlay-host')!.shadowRoot!;
      const mergeBtn = overlayShadow.querySelector('.toki-modal-btn.primary') as HTMLButtonElement;
      expect(mergeBtn).not.toBeNull();
      mergeBtn.click();
      await new Promise((r) => setTimeout(r, 50));

      expect(TokiStore.getBookmarks().manhwa.fileWork?.title).toBe('파일에서 불러온 작품');
      expect(gmXhrSpy).not.toHaveBeenCalled();
    } finally {
      HTMLInputElement.prototype.click = origClick;
      TokiGist.disable();
      delete (globalThis as Record<string, unknown>).GM_xmlhttpRequest;
    }
  });
});
