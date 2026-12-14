import { ensureOverlayHostMounted } from './library/ui/modals/OverlayHost';
import { cancelPendingRemovals, removeFromShelf } from './library/ui/common/remove';
import { recoveryTargetSignal } from './library/ui/state/ui-signals';
import { mergePageWindow } from './site/page-window';
import { animeRoot } from './site/anime';
import { readerDiagnostics as trace } from './reader/diagnostics';
import { render } from 'preact';
import { active } from './site/active';
import { Controls } from './site/controls';
import { excludeStale, readChapter, readerRoot, type Chapter } from './site/chapter';
import { observePages } from './site/observe';
import { type Episode, parseRoute, isComic } from './site/route';
import { Reader } from './reader/reader';
import { immersiveSession } from './reader/session';
import { ReadingVisit } from './library/services/reading';
import { TokiStore } from './library/services/store';
import { completeNovelList } from './library/services/novel-list';
import { showToast } from './library/ui/common/toast';
import { renderFavoritesPage } from './library/ui/favorites/dashboard';
import { ID_BOOKMARKS_WRAPPER } from './library/domain/constants';

export function connectPages(): () => void {
  const controls = new Controls();
  let reader: Reader | undefined;
  let visit: ReadingVisit | undefined;
  let shelf: HTMLElement | null = null;
  let previous: Chapter | null = null;
  let last: Chapter | null = null;
  let lastEpisode = '';
  let previousEpisode = '';

  const current = (ep: Episode) => visit?.episode === ep && ep.pathname === parseRoute(location.pathname).pathname;
  const observeReading = (root: HTMLElement, presented: boolean) => {
    if (visit?.update(root, presented ? 'present' : 'observe')) trace.mark('record');
  };
  const library = {
    presented: (ep: Episode) => {
      if (last && current(ep) && lastEpisode === ep.pathname && last.root === readerRoot(ep)) {
        observeReading(last.root, true);
      }
    },
    saved: (ep: Episode) => TokiStore.has(ep.category, ep.workId),
    toggle: async (ep: Episode) => {
      if (!visit || !current(ep)) return null;
      try {
        if (TokiStore.has(ep.category, ep.workId)) {
          if (!await removeFromShelf(ep)) return null;
          return '책장에서 뺐어요.';
        }
        const root = readerRoot(ep);
        if (!root || (isComic(ep.category) && previous && !last)) return '회차 정보가 준비되면 다시 눌러 주세요.';
        // Explicit saves depend on the episode identity. Image loading is independent.
        return visit.update(root, 'save') ? '책장에 담았어요.' : '회차 정보를 읽지 못했어요.';
      } catch { return '책장에 변경 내용을 저장하지 못했어요.'; }
    }
  };
  const unsubscribe = TokiStore.subscribe(() => reader?.syncSaved());
  const clearShelf = () => {
    if (shelf?.shadowRoot) render(null, shelf.shadowRoot);
    shelf?.remove();
    shelf = null;
  };

  const stop = observePages((route, changed) => {
    if (changed) {
      trace.reset();
      controls.reset();
      clearShelf();
      visit = route.kind === 'episode' && route.category !== 'anime' ? new ReadingVisit(route, visit) : undefined;
      if (last) { previous = last; previousEpisode = lastEpisode; }
      last = null;
      if (route.kind === 'episode' && isComic(route.category)) {
        if (reader) reader.begin(route);
        else reader = new Reader(route, library);
      } else {
        previous = null;
        reader?.leave();
        immersiveSession.set(false);
      }
    }
    ensureOverlayHostMounted();
    reader?.ensureMounted();
    if (route.kind !== 'episode' || route.category === 'anime') controls.header();
    if (route.kind === 'shelf') {
      const main = active('main.container') ?? active('main');
      if (main && (!shelf?.isConnected || shelf.parentElement !== main)) {
        clearShelf();
        void renderFavoritesPage().catch(() => showToast('서재를 갱신하지 못했어요.', 'error'));
        shelf = main.querySelector('#' + ID_BOOKMARKS_WRAPPER);
      }
      return;
    }
    if (route.kind === 'detail') {
      controls.detail(route);
      if (route.category === 'novel') completeNovelList(route, document);
    }
    if (route.kind !== 'episode') return;
    if (route.category === 'anime') {
      const main = animeRoot(route);
      if (main) controls.anime(route, main);
      return;
    }
    const root = readerRoot(route);
    if (!root) {
      if (isComic(route.category) && last && !last.root.isConnected) {
        last = null;
        reader?.receive(null);
      }
      return;
    }
    if (!last || last.root !== root) trace.mark('root');
    controls.episode(route, root, () => reader?.openImmersive(), async () => {
      const message = await library.toggle(route);
      if (message) showToast(message);
    });
    if (route.category !== 'novel') {
      let chapter = readChapter(root);
      if (!chapter) {
        const issue = active('.vw-empty', root) ? '점검 중인 회차예요.' : '';
        last = null;
        reader?.receive(null, issue);
        observeReading(root, false);
        return;
      }
      if (previous && previousEpisode !== route.pathname && previous.container === chapter.container) {
        chapter = excludeStale(chapter, previous);
        if (!chapter) return;
      } else if (previous && previousEpisode === route.pathname) previous = null;
      if (previous?.container !== chapter.container) previous = null;
      chapter = mergePageWindow(chapter, last);
      last = chapter;
      lastEpisode = route.pathname;
      reader?.receive(chapter);
      observeReading(root, !reader?.isOpen() && chapter.slots.some(s => s.url && s.image?.complete && s.image.naturalWidth > 0));
      return;
    }
    observeReading(root, true);
  }, () => {
    cancelPendingRemovals();
    recoveryTargetSignal.value = null;
  });
  return () => {
    stop();
    unsubscribe();
    controls.reset();
    clearShelf();
    reader?.dispose();
  };
}
