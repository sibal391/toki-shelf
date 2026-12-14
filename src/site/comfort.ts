import { readerDiagnostics } from '@/reader/diagnostics';
import { scanDiagnostics } from '@/library/services/scan-status';
import { TokiStorage } from '@/platform/storage';

declare function GM_registerMenuCommand(title: string, handler: () => void): void;

const FILTER = 'shelf.hideBanners';
const SHORTCUTS = 'shelf.browserKeys';

// Only sponsored slots, never the surrounding reader, cover, comments or navigation.
export const bannerSelector = [
  'section[data-br="1"]', 'div[data-br="1"]', '[data-brs="header"]',
  'button[data-bs="1"]', 'button[data-bp="1"]', 'button[data-banner-id][data-banner-link]'
].join(',');

export function browserShortcut(e: KeyboardEvent): boolean {
  if (e.isComposing) return false;
  return e.key === 'F12' || e.code === 'F12' ||
    (e.ctrlKey && e.shiftKey && !e.metaKey && !e.altKey && ['KeyI','KeyJ','KeyC'].includes(e.code)) ||
    (e.metaKey && e.altKey && !e.ctrlKey && !e.shiftKey && ['KeyI','KeyJ','KeyC'].includes(e.code));
}

export function installComfort(): void {
  const style = document.createElement('style');
  style.id = 'toki-shelf-banners';
  style.textContent = bannerSelector + '{display:none!important}';
  const enabled = (key: string) => TokiStorage.getItem(key) !== 'off';
  let keys = enabled(SHORTCUTS);
  const refresh = () => {
    keys = enabled(SHORTCUTS);
    if (!enabled(FILTER)) style.remove();
    else if (!style.isConnected) (document.head ?? document.documentElement)?.append(style);
  };
  refresh();
  document.addEventListener('DOMContentLoaded', refresh, { once: true });

  // Preserve native browser actions. Never cancel the default action or change page APIs.
  window.addEventListener('keydown', event => {
    if (keys && browserShortcut(event)) event.stopImmediatePropagation();
  }, { capture: true });
  window.addEventListener('contextmenu', event => {
    if (keys && !(event.target instanceof Element && event.target.closest('#my-local-bookmarks, #toki-overlay-host'))) event.stopImmediatePropagation();
  }, { capture: true });

  for (const [key, label] of [[FILTER, '광고 배너 숨기기'], [SHORTCUTS, '브라우저 단축키·우클릭']]) {
    TokiStorage.subscribeKey(key, refresh);
    GM_registerMenuCommand(label + ' 켜기 / 끄기', () => {
      TokiStorage.setItem(key, enabled(key) ? 'off' : 'on');
      refresh();
    });
  }
  GM_registerMenuCommand('토끼책장 리더 진단', () => window.alert(readerDiagnostics.summary()));
  GM_registerMenuCommand('토끼책장 스캔 진단', () => window.alert(scanDiagnostics()));
  GM_registerMenuCommand('토끼책장 열기', () => location.assign('/favorites'));
}
