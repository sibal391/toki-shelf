interface NavigationNavigateEvent extends Event {
  destination?: { url?: string };
}

interface BrowserNavigationApi extends EventTarget {
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

export function observeRouteChanges(
  onNavigateSuccess: () => void,
  onNavigateStart?: (destPathname?: string) => void,
  onNavigateError?: () => void
): () => void {
  const safeSuccess = () => setTimeout(onNavigateSuccess, 0);
  const navApi = (window as unknown as { navigation?: BrowserNavigationApi }).navigation;

  if (navApi && typeof navApi.addEventListener === 'function') {
    const handleStart = (e: Event) => {
      if (!onNavigateStart) return;
      try {
        const destUrl = (e as NavigationNavigateEvent).destination?.url;
        if (destUrl) {
          const parsed = new URL(destUrl, location.origin);
          if (parsed.pathname !== location.pathname) {
            onNavigateStart(parsed.pathname);
          }
        }
      } catch {
        onNavigateStart();
      }
    };

    const handleError = () => {
      onNavigateError?.();
    };

    navApi.addEventListener('navigate', handleStart);
    navApi.addEventListener('navigatesuccess', safeSuccess);
    navApi.addEventListener('navigateerror', handleError);

    return () => {
      navApi.removeEventListener('navigate', handleStart);
      navApi.removeEventListener('navigatesuccess', safeSuccess);
      navApi.removeEventListener('navigateerror', handleError);
    };
  }

  const origPushState = history.pushState;
  const origReplaceState = history.replaceState;

  history.pushState = function (...args: Parameters<History['pushState']>) {
    origPushState.apply(history, args);
    safeSuccess();
  };

  history.replaceState = function (...args: Parameters<History['replaceState']>) {
    origReplaceState.apply(history, args);
    safeSuccess();
  };

  window.addEventListener('popstate', safeSuccess);

  return () => {
    history.pushState = origPushState;
    history.replaceState = origReplaceState;
    window.removeEventListener('popstate', safeSuccess);
  };
}

export function createDebouncedDomObserver(callback: () => void, debounceMs = 120): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      callback();
    }, debounceMs);
  };

  const observer = new MutationObserver(trigger);
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
  callback();

  return () => {
    if (timer) clearTimeout(timer);
    observer.disconnect();
  };
}
