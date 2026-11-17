import { beforeEach, describe, expect, it } from 'vitest';
import { TokiStore } from '../src/services/store';
import { TokiPreferences } from '../src/services/preferences';
import { renderFavoritesList } from '../src/ui/favorites/dashboard';
import { ensureOverlayHostMounted } from '../src/ui/modals/OverlayHost';
import { showImportDialog } from '../src/ui/common/modal';
import {
  compactViewportSignal,
  selectedGenresSignal,
  selectedStatesSignal,
  syncModalOpenSignal,
  syncSignalsFromStorage
} from '../src/ui/state/ui-signals';
import { TOKI_VIEWER_NAVIGATE_EVENT, setupPageObserver } from '../src/core/page-observer';
import { ID_BOOKMARKS_WRAPPER } from '../src/domain/constants';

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
    TokiStore.saveBookmarks({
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
      novel: {}
    });

    syncSignalsFromStorage();
    renderFavoritesList();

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
      novel: {}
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

  it('synchronizes lastReadEp and nextEpLink on toki:viewer-navigate bridge event with zero network fetch', async () => {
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
      novel: {}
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
      <div class="vw-bot-actions"><button aria-label="책갈피">책갈피</button></div>
      <script>self.__next_f.push([1,${JSON.stringify(flight)}])</script>
    `;

    setupPageObserver();
    history.pushState(null, '', '/manhwa/w-bridge/ep-2');
    window.dispatchEvent(new CustomEvent(TOKI_VIEWER_NAVIGATE_EVENT, { detail: { pathname: '/manhwa/w-bridge/ep-2' } }));

    await new Promise((r) => setTimeout(r, 120));

    const updated = TokiStore.getBookmarks().manhwa['w-bridge'];
    expect(updated.lastReadEp).toBe('2화');
    expect(updated.lastReadEpLink).toBe('/manhwa/w-bridge/ep-2');
    expect(updated.nextEp).toBe('3화');
    expect(updated.nextEpLink).toBe('/manhwa/w-bridge/ep-3');
  });
});
