import { describe, expect, it } from 'vitest';
import {
  isComicEpisodePath,
  legacyAdapter,
  modernAdapter,
  parseComicEpisodeRoute,
  resolveSiteAdapter
} from '@/adapters';

describe('Route Guard & URL Parser', () => {
  it('parses valid manhwa and webtoon episode routes', () => {
    expect(parseComicEpisodeRoute('/manhwa/u-mpjnh012-2yzf/u-mplna31z-o8xi')).toEqual({
      pathname: '/manhwa/u-mpjnh012-2yzf/u-mplna31z-o8xi',
      category: 'manhwa',
      workId: 'u-mpjnh012-2yzf',
      episodeId: 'u-mplna31z-o8xi'
    });
    expect(parseComicEpisodeRoute('https://sbxh3.com/webtoon/12345/67890/?toon=일반웹툰')).toEqual({
      pathname: '/webtoon/12345/67890',
      category: 'webtoon',
      workId: '12345',
      episodeId: '67890'
    });
  });

  it('rejects non-comic routes, detail pages, and reserved category slugs', () => {
    expect(isComicEpisodePath('/manhwa/u-mpjnh012-2yzf')).toBe(false);
    expect(isComicEpisodePath('/novel/u-mpjnh012-2yzf/u-mplna31z-o8xi')).toBe(false);
    expect(isComicEpisodePath('/manhwa/updates/page-1')).toBe(false);
    expect(isComicEpisodePath('/board/free/12345')).toBe(false);
    expect(isComicEpisodePath('/favorites')).toBe(false);
  });
});

describe('Modern Site Adapter (Ad-Banner Contamination & Hydration Guards)', () => {
  it('never scrapes gambling ad banners during pre-hydration SSR loading state', () => {
    const doc = new DOMParser().parseFromString(
      `<!DOCTYPE html><html><body>
        <div class="vw-root vw-dark">
          <header class="vw-top"><div class="vw-top-actions"></div></header>
          <main class="vw-main">
            <section data-br="1" data-brs="header" data-br-n="24">
              <button type="button" data-bs="1">
                <img src="https://i.toonflix.app/board_uploads/2026/05/15/022002_d34186bdb7c4.png" />
              </button>
              <button type="button" data-bs="1">
                <img src="https://i.toonflix.app/board_uploads/2026/05/21/010227_d6d5236625f1.png" />
              </button>
            </section>
            <section data-br="1" data-brs="detail" data-br-n="2">
              <button type="button" data-bs="1">
                <img src="https://i.toonflix.app/board_uploads/2026/05/15/021054_b4af810952cf.png" />
              </button>
            </section>
            <div class="novel-loading">불러오는 중...</div>
          </main>
        </div>
      </body></html>`,
      'text/html'
    );

    expect(resolveSiteAdapter(doc).name).toBe('modern-spa');
    const result = modernAdapter.extractImages(doc);
    expect(result).toEqual({ state: 'pending' });
  });

  it('returns pending when React Fiber images state still has null src entries', () => {
    const doc = new DOMParser().parseFromString(
      `<div class="vw-root"><main class="vw-main"></main></div>`,
      'text/html'
    );
    const root = doc.querySelector('.vw-root') as unknown as Record<string, unknown>;
    root['__reactFiber$xyz123'] = {
      memoizedState: {
        memoizedState: [
          { page: 1, src: 'https://img.example.com/p1.jpg', width: 800, height: 1200 },
          { page: 2, src: null, width: null, height: null }
        ],
        next: null
      },
      return: null
    };

    expect(modernAdapter.extractImages(doc)).toEqual({ state: 'pending' });
  });

  it('extracts and sorts complete React Fiber image URLs by page number even in 2-page spread mode', () => {
    const doc = new DOMParser().parseFromString(
      `<div class="vw-root"><main class="vw-main"><div class="vw-spread"></div></main></div>`,
      'text/html'
    );
    const spread = doc.querySelector('.vw-spread') as unknown as Record<string, unknown>;
    spread['__reactFiber$abc999'] = {
      memoizedState: null,
      return: {
        memoizedState: {
          memoizedState: 'fit',
          next: {
            memoizedState: [
              { page: 2, src: 'https://img.example.com/002.webp', width: 720, height: 1024 },
              { page: 1, src: 'https://img.example.com/001.webp', width: 720, height: 1024 },
              { page: 3, src: 'https://img.example.com/003.webp', width: 720, height: 1024 }
            ],
            next: null
          }
        },
        return: null
      }
    };

    expect(modernAdapter.extractImages(doc)).toEqual({
      state: 'ready',
      urls: [
        'https://img.example.com/001.webp',
        'https://img.example.com/002.webp',
        'https://img.example.com/003.webp'
      ]
    });
  });

  it('detects maintenance state immediately when .vw-empty is rendered', () => {
    const doc = new DOMParser().parseFromString(
      `<div class="vw-root"><main class="vw-main"><div class="vw-empty"><h2>이미지 오류</h2></div></main></div>`,
      'text/html'
    );
    expect(modernAdapter.extractImages(doc)).toEqual({ state: 'maintenance' });
  });
});

describe('Legacy Theme Adapter', () => {
  it('matches legacy theme DOM, extracts data-src images, and resolves navigation links', () => {
    const doc = new DOMParser().parseFromString(
      `<div class="theme-viewer-wrap">
        <div class="theme-viewer-nav">
          <button class="btn disabled">이전화</button>
          <a href="/manhwa/100/102" class="btn">다음화</a>
        </div>
        <div class="theme-viewer-images">
          <img data-src="https://cdn.example.org/ep1/01.jpg" src="" />
          <img data-src="https://cdn.example.org/ep1/02.jpg" src="" />
        </div>
      </div>`,
      'text/html'
    );

    expect(resolveSiteAdapter(doc).name).toBe('legacy-theme');
    expect(legacyAdapter.extractImages(doc)).toEqual({
      state: 'ready',
      urls: ['https://cdn.example.org/ep1/01.jpg', 'https://cdn.example.org/ep1/02.jpg']
    });
    expect(legacyAdapter.getNavigationButton('이전화', doc)).toBeNull();
    expect(legacyAdapter.getNavigationButton('다음화', doc)?.getAttribute('href')).toBe('/manhwa/100/102');
  });
});
