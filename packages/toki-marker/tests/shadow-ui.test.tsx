import { beforeEach, describe, expect, it } from 'vitest';
import { TokiStore } from '../src/services/store';
import { renderFavoritesList } from '../src/ui/favorites/dashboard';
import { syncSignalsFromStorage } from '../src/ui/state/ui-signals';
import { TOKI_VIEWER_NAVIGATE_EVENT, setupPageObserver } from '../src/core/page-observer';
import { ID_BOOKMARKS_WRAPPER } from '../src/domain/constants';

describe('Shadow DOM + Preact Dashboard Rendering & XSS Isolation', () => {
  beforeEach(() => {
    localStorage.clear();
    TokiStore.invalidateCache();
    document.body.innerHTML = '<main class="container"></main>';
  });

  it('renders bookmarks inside isolated Shadow Root and neutralizes raw HTML in titles/queries', () => {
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
    // Ensure no injected <img onerror=...> element was created from the title
    expect(shadow.querySelectorAll('img[onerror]').length).toBe(0);

    // Malicious javascript: URL must be sanitized to '#'
    const cardTopLink = shadow.querySelector('.toki-card-top') as HTMLAnchorElement | null;
    expect(cardTopLink?.getAttribute('href')).toBe('#');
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
