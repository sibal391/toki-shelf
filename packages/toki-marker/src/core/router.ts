import { isDetailPage, isFavoritesPage, isViewerPage } from '../parsers/url';
import { injectViewerUI, isViewerUIApplied, resetViewerRecordedPath } from '../ui/injection/viewer-button';
import { injectManhwaButton } from '../ui/injection/detail-button';
import { renderFavoritesPage } from '../ui/favorites/dashboard';
import { TokiStorage } from '../infra/gm-storage';
import { ID_BOOKMARKS_WRAPPER, ID_MANHWA_BTN } from '../domain/constants';
import { DIRTY_KEY } from '../domain/storage-keys';

export async function routePage(force: boolean = false): Promise<void> {
  const pathname = location.pathname;

  if (isViewerPage(pathname)) {
    if (force || !isViewerUIApplied()) {
      await injectViewerUI();
    }
    return;
  }

  resetViewerRecordedPath();

  if (isDetailPage(pathname)) {
    if (force || !document.getElementById(ID_MANHWA_BTN)) {
      injectManhwaButton();
    }
  } else if (isFavoritesPage(pathname)) {
    const dirty = TokiStorage.getItem(DIRTY_KEY);
    if (force || !document.getElementById(ID_BOOKMARKS_WRAPPER) || (dirty !== null && dirty !== '0')) {
      await renderFavoritesPage();
    }
  }
}
