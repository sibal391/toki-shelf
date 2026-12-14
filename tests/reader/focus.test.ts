import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ViewerInputController } from '@/reader/core/input-controller';
import { ViewerStore } from '@/reader/services/store';
import { ViewerDom } from '@/reader/ui/viewer-dom';

let store: ViewerStore;
let dom: ViewerDom;
let controller: ViewerInputController;
const actions = {
  onNavigateSeries: vi.fn(), onToggleImmersive: vi.fn(), onToggleFullscreenPref: vi.fn(),
  onRetryFailed: vi.fn(), onDownload: vi.fn(), onRetryPage: vi.fn(), onExitImmersive: vi.fn(), onJump: vi.fn()
};
const site = vi.fn();
function key(target: Element, code: string, type = 'keydown') {
  const event = new KeyboardEvent(type, { code, key: code, composed: true, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}
function page(n: number, url = '') {
  return { key: 'p' + n, url, image: null, node: document.createElement('div'), width: 720, height: 1000 };
}
const slider = () => dom.rootEl.querySelector<HTMLInputElement>('input[type=range]')!;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '', '/manhwa/demo/1');
  store = new ViewerStore('focus', { uiMode: 'desktop' });
  dom = new ViewerDom(store, actions);
  controller = new ViewerInputController(store, actions, () => dom, () => null);
  controller.attachDom(dom);
  store.setModeFlags({isImmersive: true});
  store.setPages([page(1, 'one'), page(2, 'two'), page(3)]);
  store.setStatus('complete');
  dom.focusScroller();
  for (const type of ['keydown', 'keyup']) {
    document.addEventListener(type, site, true);
    window.addEventListener(type, site);
  }
});

afterEach(() => {
  for (const type of ['keydown', 'keyup']) {
    document.removeEventListener(type, site, true);
    window.removeEventListener(type, site);
  }
  controller.dispose();
  dom.dispose();
  store.disposeWatchers();
  document.body.replaceChildren();
  vi.clearAllMocks();
  vi.useRealTimers();
});

it('keeps native slider and button keys out of site listeners and reader shortcuts', () => {
  const range = slider();
  range.focus();
  for (const code of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageDown', 'Tab']) {
    expect(key(range, code).defaultPrevented).toBe(false);
    expect(key(range, code, 'keyup').defaultPrevented).toBe(false);
  }
  range.value = '2';
  range.dispatchEvent(new Event('input', { bubbles: true }));
  expect(actions.onJump).toHaveBeenCalledWith(1.5);
  expect(dom.shadowRoot.activeElement).toBe(range);
  const mode = dom.rootEl.querySelector<HTMLButtonElement>('.vcv-mode')!;
  expect(key(mode, 'Enter').defaultPrevented).toBe(false);
  expect(actions.onToggleImmersive).not.toHaveBeenCalled();
  expect(actions.onNavigateSeries).not.toHaveBeenCalled();
  expect(site).not.toHaveBeenCalled();
  expect(key(dom.scrollerEl, 'ArrowRight').defaultPrevented).toBe(true);
  key(dom.scrollerEl, 'ArrowRight', 'keyup');
  expect(actions.onNavigateSeries).toHaveBeenCalledExactlyOnceWith('다음화');
  expect(site).not.toHaveBeenCalled();
});

it('keeps settings inputs native, lets Escape close settings then reader, and leaves site inputs alone', () => {
  store.setSettingsOpen(true);
  const input = dom.rootEl.querySelector<HTMLInputElement>('.vcv-dialog input[type=number]')!;
  input.focus();
  expect(key(input, 'ArrowRight').defaultPrevented).toBe(false);
  expect(site).not.toHaveBeenCalled();
  expect(key(input, 'Escape').defaultPrevented).toBe(true);
  expect(store.getIsSettingsOpen()).toBe(false);
  expect(dom.shadowRoot.activeElement).toBe(dom.scrollerEl);
  expect(key(dom.scrollerEl, 'Escape').defaultPrevented).toBe(true);
  expect(actions.onToggleImmersive).toHaveBeenCalledTimes(1);
  const comment = document.createElement('textarea');
  document.body.append(comment);
  expect(key(comment, 'ArrowRight').defaultPrevented).toBe(false);
  expect(site).toHaveBeenCalledTimes(2);
  expect(actions.onNavigateSeries).not.toHaveBeenCalled();
});

it('keeps keyboard focus through the auto-hide delay and reveals the mobile tools on Tab', () => {
  vi.useFakeTimers();
  const range = slider();
  range.focus();
  key(range, 'ArrowLeft');
  vi.advanceTimersByTime(2000);
  expect(dom.shadowRoot.activeElement).toBe(range);
  expect(dom.rootEl.classList.contains('is-reading')).toBe(false);
  dom.focusScroller();
  store.setPreference('uiMode', 'mobile');
  expect(store.getIsMobileMenuOpen()).toBe(false);
  expect(key(dom.scrollerEl, 'Tab').defaultPrevented).toBe(false);
  expect(store.getIsMobileMenuOpen()).toBe(true);
});

it('preserves settings shortcut capture and lets Escape cancel the capture alone', () => {
  store.setSettingsOpen(true);
  dom.rootEl.querySelectorAll<HTMLButtonElement>('.vcv-tab-btn')[1].click();
  dom.rootEl.querySelector<HTMLButtonElement>('.vcv-kb-add')!.click();
  expect(dom.settingsModal.isListeningForKey()).toBe(true);
  expect(key(dom.scrollerEl, 'Escape').defaultPrevented).toBe(true);
  expect(dom.settingsModal.isListeningForKey()).toBe(false);
  expect(store.getIsSettingsOpen()).toBe(true);
  expect(site).not.toHaveBeenCalled();
});

it('keeps known, estimated and unknown totals consistent while using the slider', () => {
  const range = slider();
  for (const [certainty, expected] of [[false, '2 / 3'], [true, '2 / 3 예상'], ['unknown', '2 / ?']] as const) {
    dom.setProvisional(certainty);
    range.value = '2';
    range.dispatchEvent(new Event('input'));
    expect(range.getAttribute('aria-valuetext')).toBe(expected);
    expect(dom.rootEl.querySelector('output')?.textContent).toBe(expected);
  }
  store.setPages([page(1), page(2), page(3), page(4)]);
  expect(range.max).toBe('4');
  expect(range.getAttribute('aria-valuetext')).toBe('1 / ?');
});

it('skips offscreen pending and error buttons and keeps visible actions accessible on Tab', () => {
  store.updatePageItem(1, {status: 'error'});
  const retry = dom.pagesEl.querySelector<HTMLButtonElement>('.vcv-error-card button')!;
  const exit = dom.pagesEl.querySelector<HTMLButtonElement>('.is-pending button')!;
  dom.scrollerEl.getBoundingClientRect = () => new DOMRect(0, 0, 360, 800);
  retry.getBoundingClientRect = () => new DOMRect(90, 801, 180, 44);
  exit.getBoundingClientRect = () => new DOMRect(90, 1600, 180, 44);
  expect(key(dom.scrollerEl, 'Tab').defaultPrevented).toBe(false);
  expect([retry.tabIndex, exit.tabIndex]).toEqual([-1, -1]);
  retry.getBoundingClientRect = () => new DOMRect(90, 400, 180, 44);
  key(dom.scrollerEl, 'Tab');
  expect([retry.tabIndex, exit.tabIndex]).toEqual([0, -1]);
  retry.click();
  expect(actions.onRetryPage).toHaveBeenCalledWith(1);
  retry.getBoundingClientRect = () => new DOMRect(90, -100, 180, 44);
  exit.getBoundingClientRect = () => new DOMRect(90, 400, 180, 44);
  key(dom.scrollerEl, 'Tab');
  expect([retry.tabIndex, exit.tabIndex]).toEqual([-1, 0]);
  exit.click();
  expect(actions.onExitImmersive).toHaveBeenCalledTimes(1);
});

it('restores focus when a page action disappears without stealing focus from other controls', () => {
  dom.pagesEl.querySelector<HTMLButtonElement>('.is-pending button')!.focus();
  store.setPages([page(1, 'one'), page(2, 'two'), page(3, 'three')]);
  expect(dom.shadowRoot.activeElement).toBe(dom.scrollerEl);
  store.updatePageItem(2, {status: 'error'});
  dom.pagesEl.querySelector<HTMLButtonElement>('.vcv-error-card button')!.focus();
  store.updatePageItem(2, {status: 'loading'});
  expect(dom.shadowRoot.activeElement).toBe(dom.scrollerEl);
  store.setPages([page(1, 'one'), page(2)]);
  slider().focus();
  store.setPages([page(1, 'one')]);
  expect(dom.shadowRoot.activeElement).toBe(slider());
  store.setPages([page(1)]);
  dom.pagesEl.querySelector<HTMLButtonElement>('.is-pending button')!.focus();
  store.setPages([]);
  expect(dom.shadowRoot.activeElement).toBe(dom.scrollerEl);
});
