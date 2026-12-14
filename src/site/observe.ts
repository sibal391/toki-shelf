import { parseRoute, type Route } from './route';

// Coalesce DOM hydration and same-document history changes into one read per frame.
// No polling and no patches to history or site-owned APIs.
export function observePages(render: (route: Route, changed: boolean) => void, leave?: () => void): () => void {
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  let current: Route | undefined;
  let left = false;
  let frame = 0;
  function update() {
    frame = 0;
    const route = parseRoute(location.pathname);
    const changed = left || current?.pathname !== route.pathname;
    if (changed && current && !left) leave?.();
    left = false;
    if (changed) current = route;
    render(current ?? route, changed);
  }
  const schedule = () => { frame ||= requestAnimationFrame(update); };
  // Never let a pending confirmation outlive its visit, even when the browser
  // goes back to the same pathname before the next animation frame.
  const invalidate = () => {
    if (!left && current) leave?.();
    left = true;
  };
  const navigate = () => {
    if (current?.pathname !== parseRoute(location.pathname).pathname) invalidate();
    schedule();
  };
  const nav = (window as Window & { navigation?: EventTarget }).navigation;
  nav?.addEventListener('currententrychange', navigate, options);
  nav?.addEventListener('navigatesuccess', navigate, options);
  window.addEventListener('popstate', navigate, options);
  window.addEventListener('pagehide', invalidate, options);
  window.addEventListener('pageshow', schedule, options);
  const onMedia = (event: Event) => {
    if (event.target instanceof HTMLImageElement && event.target.closest('.vw-imgs,.vw-spread')) schedule();
  };
  document.addEventListener('load', onMedia, { ...options, capture: true });
  document.addEventListener('error', onMedia, { ...options, capture: true });
  window.addEventListener('resize', schedule, options);
  document.addEventListener('visibilitychange', schedule, options);
  const observer = new MutationObserver(records => {
    if (frame) return;
    for (const record of records) {
      const target = record.target;
      if (record.type === 'characterData' && !target.parentElement?.closest(
          '.crumb,.ne-h1,.ne-nav,.vw-bot-meta,.vw-spread-pageno,.ep-tt,.ani-ep-h1-ep,.novel-eps,.novel-ep-row,.nd-ep-list')) continue;
      if (target instanceof Element && target.closest('[data-toki-slot]')) continue;
      if (record.type === 'attributes' && target instanceof Element) {
        if (record.attributeName === 'style' &&
            !target.matches('body > *,main,.vw-root,.vw-main,.vw-imgs,.vw-imgs *,.vw-spread,.vw-spread *,.hero-v2')) continue;
        if (target.closest('.art-video-player,.cs-section,.vw-bot-progress,.vw-ep-progress')) continue;
        if (!target.matches('body > *,main,.hero-v2,.vw-root,.vw-root *,.ani-ep-header *, .ani-ep-nav *, .ani-player,' +
          '.crumb,.crumb *,.ne-h1,.ne-nav,.ne-nav *,.novel-eps a,.novel-ep-row *,.nd-ep-list a')) continue;
      }
      if (record.type === 'childList' && target instanceof Element &&
          target.closest('.cs-section,[data-br],.vw-bot-progress,.vw-ep-progress,.art-bottom,.art-layers')) continue;
      schedule();
      return;
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData:true,
    attributeFilter: ['class','src','srcset','sizes','media','type','data-src','alt','data-page','href',
      'hidden','inert','style','disabled','aria-disabled','aria-hidden','aria-label','aria-pressed','rel','data-ntk-next-link'] });
  update();
  return () => {
    invalidate();
    lifetime.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
}
