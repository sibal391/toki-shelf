import { isDetailPage, isFavoritesPage, isViewerPage, isViewerUIApplied } from '../parser/url-parser';
import { injectViewerUI } from '../ui/injection/viewer-button';
import { injectManhwaButton } from '../ui/injection/detail-button';
import { renderFavoritesPage } from '../ui/favorites/dashboard';
import { TokiStorage } from '../storage/gm-storage';
import { ID_BOOKMARKS_WRAPPER, ID_MANHWA_BTN } from '../config/constants';
import { DIRTY_KEY } from '../config/storage-keys';

export async function routePage(force: boolean = false): Promise<void> {
  if (isViewerPage()) {
    if (force || !isViewerUIApplied()) {
      await injectViewerUI();
    }
  } else if (isDetailPage()) {
    if (force || !document.getElementById(ID_MANHWA_BTN)) {
      injectManhwaButton();
    }
  } else if (isFavoritesPage()) {
    const dirty = TokiStorage.getItem(DIRTY_KEY);
    if (force || !document.getElementById(ID_BOOKMARKS_WRAPPER) || dirty !== '0') {
      await renderFavoritesPage();
    }
  }
}
