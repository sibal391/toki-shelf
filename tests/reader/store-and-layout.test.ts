import { beforeEach, describe, expect, it } from 'vitest';
import { computePageLayout, computeWebtoonContainerWidthCss } from '@/reader/services/scroll-geometry';
import { ViewerStore } from '@/reader/services/store';
import { ViewerDom } from '@/reader/ui/viewer-dom';

describe('ViewerStore, PC/Mobile Dualization, and 1P/2P Layout Fix', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
  });

  it('resolves 1P/2P layout accurately when toggling forceSinglePage (curing Mobile 1P/2P dead-button bug)', () => {
    const store = new ViewerStore('ntk-manga', { pageDirection: 'rightToLeft' });
    store.setPreference('uiMode', 'mobile');
    expect(store.getEffectiveUIMode()).toBe('mobile');
    // Mobile defaults to 1P (forceSinglePage = true)
    expect(store.getEffectiveForceSinglePage()).toBe(true);

    const samplePage2 = {
      index: 2,
      url: 'https://img.example.com/3.jpg',
      status: 'complete' as const,
      naturalWidth: 720,
      naturalHeight: 1024,
      retryCount: 0,
      triedUrls: ['https://img.example.com/3.jpg']
    };

    const layout1P = computePageLayout({
      page: samplePage2,
      prefs: store.getPreferences(),
      forceSinglePage: store.getEffectiveForceSinglePage(),
      viewportWidth: 900,
      viewportHeight: 600
    });
    expect(layout1P.fullWidth).toBe(true);

    // Toggle to 2P mode
    store.setPreference('forceSinglePage', false);
    expect(store.getEffectiveForceSinglePage()).toBe(false);

    const layout2P = computePageLayout({
      page: samplePage2,
      prefs: store.getPreferences(),
      forceSinglePage: store.getEffectiveForceSinglePage(),
      viewportWidth: 900,
      viewportHeight: 600
    });
    expect(layout2P.fullWidth).toBe(false);
  });

  it('updates globalKeyMap and elementKeyMap dynamically when ArrowLeft/ArrowRight are rebound', () => {
    const store = new ViewerStore('ntk-manga');
    expect(store.getGlobalKeyMap().get('ArrowLeft')).toBe('previousSeries');

    // User removes ArrowLeft from previousSeries and binds it to previousPage
    store.setActionKeyBindings('previousSeries', ['KeyH']);
    store.setActionKeyBindings('previousPage', ['KeyK', 'ArrowUp', 'PageUp', 'ArrowLeft']);

    expect(store.getGlobalKeyMap().has('ArrowLeft')).toBe(false);
    expect(store.getElementKeyMap().get('ArrowLeft')).toBe('previousPage');
  });

  it('computes adaptive webtoon width formula per UI mode', () => {
    expect(computeWebtoonContainerWidthCss(100, 'desktop')).toBe('min(100%, 800px)');
    expect(computeWebtoonContainerWidthCss(150, 'desktop')).toBe('1200px');
    expect(computeWebtoonContainerWidthCss(80, 'mobile')).toBe('80%');
  });

  it('mounts encapsulated Shadow DOM, locks body scroll only in window mode, and wires Mobile 1P/2P button', () => {
    const store = new ViewerStore('ntk-manga');
    store.setPreference('uiMode', 'mobile');

    const dom = new ViewerDom(store, {
      onToggleImmersive: () => {},
      onExitImmersive: () => {},
      onDownload: () => {},
      onRetryPage: () => {}
    });

    expect(dom.hostEl.shadowRoot).not.toBeNull();
    expect(document.getElementById('toki-viewer-body-lock')).toBeNull();

    // Enter window-immersive mode -> body scroll lock style injected
    store.setModeFlags({ isImmersive: true, isFullscreen: false });
    expect(document.getElementById('toki-viewer-body-lock')).not.toBeNull();

    // Mobile bar 4th button should show "1P" and toggle to "2P" on click
    const mobileBtns = dom.shadowRoot.querySelectorAll('.vcv-mobile-action-btn');
    const modeBtn = mobileBtns[3] as HTMLButtonElement;
    expect(modeBtn.textContent).toBe('1P');

    modeBtn.click();
    expect(modeBtn.textContent).toBe('2P');
    expect(store.getEffectiveForceSinglePage()).toBe(false);

    // Exit immersive mode -> body scroll lock removed
    store.setModeFlags({ isImmersive: false });
    expect(document.getElementById('toki-viewer-body-lock')).toBeNull();

    dom.dispose();
  });
});
