import type { ExtractedSeriesResult, ImageExtractionResult, SiteAdapter } from '@/domain/types';
import { filterNoiseImageUrls, isAdOrChromeElement, toBase64Url } from './url-guard';

interface LegacyViewerDataConfig {
  sourceWorkId?: string;
  episodeId?: string;
  token?: string;
  imageApiPath?: string;
}

export const legacyAdapter: SiteAdapter = {
  name: 'legacy-theme',

  isMatch(doc: Document = document): boolean {
    return Boolean(
      doc.querySelector('.theme-viewer-wrap, #theme-viewer-data, .theme-viewer-nav, .theme-viewer-images')
    );
  },

  extractImages(doc: Document = document): ImageExtractionResult {
    const imgElements = Array.from(
      doc.querySelectorAll('.theme-viewer-images img, [data-theme-viewer-images] img')
    ).filter((img) => !isAdOrChromeElement(img));

    if (imgElements.length === 0) {
      return { state: 'pending' };
    }

    const rawUrls = imgElements
      .map((el) => (el as HTMLImageElement).dataset.src || el.getAttribute('src') || (el as HTMLImageElement).src)
      .filter(Boolean);
    const urls = filterNoiseImageUrls(rawUrls);
    return urls.length > 0 ? { state: 'ready', urls } : { state: 'pending' };
  },

  getNavigationButton(label: '이전화' | '다음화', doc: Document = document): HTMLAnchorElement | HTMLButtonElement | null {
    const navButtons = Array.from(doc.querySelectorAll('.theme-viewer-nav a, .theme-viewer-nav button'));
    const target = navButtons.find((el) => (el as HTMLElement).innerText?.trim() === label || el.textContent?.trim() === label);
    if (!target || target.tagName !== 'A') return null;

    const anchor = target as HTMLAnchorElement;
    const isDisabled =
      anchor.classList.contains('disabled') ||
      anchor.hasAttribute('disabled') ||
      anchor.getAttribute('aria-disabled') === 'true';
    return isDisabled ? null : anchor;
  },

  async fetchSeriesUrls(targetUrl: string): Promise<ExtractedSeriesResult | null> {
    try {
      const pageRes = await fetch(targetUrl, { credentials: 'same-origin' });
      if (!pageRes.ok) return null;
      const html = await pageRes.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');

      const staticImgs = Array.from(
        doc.querySelectorAll('.theme-viewer-images img, [data-theme-viewer-images] img')
      )
        .filter((img) => !isAdOrChromeElement(img))
        .map((el) => el.getAttribute('data-src') || el.getAttribute('src') || '')
        .filter(Boolean);

      const cleanStatic = filterNoiseImageUrls(staticImgs);
      if (cleanStatic.length > 0) {
        return { urls: cleanStatic, doc };
      }

      const dataEl = doc.getElementById('theme-viewer-data');
      if (!dataEl?.textContent) return null;
      const cfg = JSON.parse(dataEl.textContent) as LegacyViewerDataConfig;

      const randomBytes = new Uint8Array(24);
      crypto.getRandomValues(randomBytes);
      const nonce = toBase64Url(randomBytes);

      const apiPath =
        cfg.imageApiPath || (targetUrl.includes('/manhwa/') ? '/api/manhwa-images' : '/api/webtoon-images');
      const apiRes = await fetch(apiPath, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          'x-images-client': 'viewer-v1'
        },
        body: JSON.stringify({
          workId: cfg.sourceWorkId,
          episodeId: cfg.episodeId,
          token: cfg.token,
          nonce,
          proof: ''
        })
      });

      const apiData = (await apiRes.json()) as { ok?: boolean; images?: Array<{ src?: string }> };
      if (apiData?.ok && Array.isArray(apiData.images)) {
        const urls = filterNoiseImageUrls(apiData.images.map((item) => item.src || ''));
        if (urls.length > 0) {
          return { urls, doc };
        }
      }
    } catch (err) {
      console.warn('[TokiViewer] Legacy in-place series fetch failed:', err);
    }
    return null;
  },

  applySeriesDom(seriesData: ExtractedSeriesResult, targetUrl: string): void {
    const currentNavs = document.querySelectorAll('.theme-viewer-nav');
    const newNavs = seriesData.doc.querySelectorAll('.theme-viewer-nav');
    if (currentNavs.length > 0 && newNavs.length > 0) {
      const count = Math.min(currentNavs.length, newNavs.length);
      for (let i = 0; i < count; i++) {
        const existingMarkerBtn = currentNavs[i].querySelector('.toki-go-bookmark, #toki-go-bookmark');
        currentNavs[i].innerHTML = newNavs[i].innerHTML;
        if (existingMarkerBtn) {
          const siteBookmark = currentNavs[i].querySelector('.theme-viewer-bookmark-btn');
          if (siteBookmark) {
            currentNavs[i].replaceChild(existingMarkerBtn, siteBookmark);
          } else {
            currentNavs[i].appendChild(existingMarkerBtn);
          }
        }
      }
    }
    if (seriesData.doc.title) {
      document.title = seriesData.doc.title;
    }
    history.pushState(null, '', targetUrl);
    window.dispatchEvent(new PopStateEvent('popstate'));
  },

  getActionContainer(doc: Document = document): HTMLElement | null {
    const nav = doc.querySelector('.theme-viewer-nav') as HTMLElement | null;
    if (nav) {
      nav.style.position = 'relative';
      nav.style.zIndex = '1050';
    }
    return nav;
  },

  getBounceTarget(doc: Document = document): HTMLElement {
    return (doc.querySelector('.theme-viewer-wrap, .theme-viewer-images') as HTMLElement | null) || doc.body;
  },

  decorateTriggerButton(button: HTMLButtonElement): void {
    button.className = 'btn btn-blue btn-sm vw-top-viewer-trigger';
    button.style.marginRight = '6px';
    button.style.verticalAlign = 'middle';
  }
};
