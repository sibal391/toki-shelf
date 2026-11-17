import { routePage } from './router';
import { isDetailPage, isFavoritesPage, isViewerPage } from '../parsers/url';
import { ID_BOOKMARKS_WRAPPER, ID_MANHWA_BTN } from '../domain/constants';
import { isViewerUIApplied } from '../ui/injection/viewer-button';
import type { TimerHandle } from '../domain/sync';

interface BrowserNavigation {
  addEventListener: (type: string, listener: () => void) => void;
}

let currentPath = location.pathname;
let debounceTimer: TimerHandle = null;

function needsDomMountForCurrentRoute(pathname: string): boolean {
  if (isViewerPage(pathname)) return !isViewerUIApplied();
  if (isDetailPage(pathname)) return !document.getElementById(ID_MANHWA_BTN);
  if (isFavoritesPage(pathname)) return !document.getElementById(ID_BOOKMARKS_WRAPPER);
  return false;
}

function scheduleRouteCheck(force: boolean): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    const newPath = location.pathname;
    if (newPath !== currentPath) {
      currentPath = newPath;
      void routePage(true);
      return;
    }
    if (force || needsDomMountForCurrentRoute(newPath)) {
      void routePage(force);
    }
  }, 80);
}

export const TOKI_VIEWER_NAVIGATE_EVENT = 'toki:viewer-navigate';

export function setupPageObserver(): void {
  const nav = (window as unknown as { navigation?: BrowserNavigation }).navigation;
  if (nav && typeof nav.addEventListener === 'function') {
    nav.addEventListener('navigatesuccess', () => {
      scheduleRouteCheck(true);
    });
  }

  window.addEventListener('popstate', () => {
    scheduleRouteCheck(true);
  });

  window.addEventListener(TOKI_VIEWER_NAVIGATE_EVENT, () => {
    scheduleRouteCheck(true);
  });

  document.addEventListener(TOKI_VIEWER_NAVIGATE_EVENT, () => {
    scheduleRouteCheck(true);
  });

  // Lightweight fallback observer: ignores self-mutations unless URL changed or host unmounted our container
  const observer = new MutationObserver(() => {
    const newPath = location.pathname;
    if (newPath !== currentPath || needsDomMountForCurrentRoute(newPath)) {
      scheduleRouteCheck(false);
    }
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
}
