import { TokiStore } from '../../services/store';
import { TokiGist } from '../../services/gist-sync';
import { crawlSeriesSnapshotFromDoc } from '../../infra/site-crawler';
import { extractShortEp, hasFirstEpButton } from '../../parsers/episode';
import { applySeriesSnapshotToBookmark } from '../../parsers/series';
import { escapeHtml, sanitizeHref } from '../../parsers/sanitize';
import { parseDetailRoute } from '../../parsers/url';
import { showToast } from '../common/toast';
import { showConfirm } from '../common/modal';
import { ID_MANHWA_BTN, ID_THUMB_BTN } from '../../domain/constants';
import type { RuntimeBookmark } from '../../domain/bookmark';

const ID_CONTINUE_CTA = 'toki-continue-cta';

export function injectManhwaButton(): void {
  const route = parseDetailRoute(location.pathname);
  if (!route) return;

  const { category, workId } = route;
  const isNovel = category === 'novel';
  const isLegacyTheme = Boolean(document.querySelector('.theme-detail-actions, .theme-detail-info, .view-wrap'));

  const actionBoxSelector = isLegacyTheme
    ? '.theme-detail-actions'
    : isNovel
      ? '.nd-actions'
      : '.hero-v2-actions';
  const thumbContainerSelector = isLegacyTheme
    ? '.view-img'
    : isNovel
      ? '.nd-thumb'
      : '.hero-v2-thumb';

  const actionBox = document.querySelector(actionBoxSelector);
  let localBtn = document.getElementById(ID_MANHWA_BTN) as HTMLButtonElement | null;

  if (actionBox) {
    const originalFav = actionBox.querySelector('.cta-fav:not(#my-local-btn), .nd-fav, .theme-detail-bookmark-btn') as HTMLElement | null;
    if (originalFav && originalFav.style.display !== 'none') {
      originalFav.style.display = 'none';
    }

    const hostMainCta = actionBox.querySelector(
      `.cta-primary:not(#${ID_CONTINUE_CTA}), .nd-primary:not(#${ID_CONTINUE_CTA}), .btn-primary:not(#${ID_CONTINUE_CTA}), button[onclick*="location.href"]`
    ) as HTMLElement | null;

    if (!localBtn) {
      localBtn = document.createElement('button');
      localBtn.id = ID_MANHWA_BTN;
      localBtn.type = 'button';
      if (isLegacyTheme) {
        localBtn.className = 'btn btn-white btn-sm';
        localBtn.style.marginRight = '4px';
      } else {
        localBtn.className = 'cta cta-fav';
        localBtn.style.border = isNovel ? '1px solid var(--toki-border)' : 'none';
      }
      localBtn.style.cursor = 'pointer';
      if (isLegacyTheme && hostMainCta) {
        actionBox.insertBefore(localBtn, hostMainCta);
      } else {
        actionBox.appendChild(localBtn);
      }
    }

    // Non-destructively hide React-owned <Link> CTA when bookmarked progress exists,
    // inserting a dedicated anchor so Next.js <Link> closure cannot hijack left-clicks to Episode 1.
    const syncContinueCta = () => {
      const marks = TokiStore.getBookmarks();
      const item = marks[category]?.[workId];
      const rawTarget = item ? item.nextEpLink || item.lastReadEpLink : null;
      const targetLink = rawTarget && rawTarget !== '#disabled' ? sanitizeHref(rawTarget, '') : '';
      const epText = item ? (item.nextEp === '다음화' ? '다음화' : item.nextEp || item.lastReadEp) : null;

      let continueCta = document.getElementById(ID_CONTINUE_CTA) as HTMLAnchorElement | null;

      if (hostMainCta && targetLink && epText) {
        hostMainCta.style.display = 'none';
        if (!continueCta) {
          continueCta = document.createElement('a');
          continueCta.id = ID_CONTINUE_CTA;
          hostMainCta.parentNode?.insertBefore(continueCta, hostMainCta);
        }
        continueCta.href = targetLink;
        if (isLegacyTheme) {
          continueCta.className = 'btn btn-blue btn-sm';
          continueCta.innerHTML = `<i class="fa fa-play"></i> 이어보기 (${escapeHtml(epText)})`;
        } else {
          continueCta.className = isNovel ? 'cta nd-primary' : 'cta cta-primary';
          continueCta.innerHTML = `<span class="ic">▶</span><span class="t">이어보기</span><span class="s">${escapeHtml(epText)}</span>`;
        }
      } else {
        if (continueCta) continueCta.remove();
        if (hostMainCta && hostMainCta.style.display === 'none') {
          hostMainCta.style.display = '';
        }
      }
    };

    syncContinueCta();
  }

  let thumbBtn = document.getElementById(ID_THUMB_BTN) as HTMLButtonElement | null;
  const thumbContainer = document.querySelector(thumbContainerSelector) as HTMLElement | null;
  if (thumbContainer && !thumbBtn) {
    const originalFavHeart = thumbContainer.querySelector(
      `.fav-heart:not(#${ID_THUMB_BTN}), .nd-fav-heart`
    ) as HTMLElement | null;
    if (originalFavHeart) originalFavHeart.style.display = 'none';

    thumbBtn = document.createElement('button');
    thumbBtn.id = ID_THUMB_BTN;
    thumbBtn.type = 'button';
    thumbBtn.className = 'fav-heart my-local-fav-heart';
    thumbBtn.style.border = 'none';
    thumbBtn.style.cursor = 'pointer';

    if (isNovel || isLegacyTheme) {
      thumbBtn.style.position = 'absolute';
      thumbBtn.style.bottom = '10px';
      thumbBtn.style.right = '10px';
      if (window.getComputedStyle(thumbContainer).position === 'static') {
        thumbContainer.style.position = 'relative';
      }
    }

    thumbContainer.appendChild(thumbBtn);
  }

  const updateAllButtonsUI = () => {
    const marks = TokiStore.getBookmarks();
    const isMarked = Boolean(marks[category]?.[workId]);

    if (localBtn) {
      if (isLegacyTheme) {
        localBtn.className = isMarked ? 'btn btn-danger btn-sm' : 'btn btn-white btn-sm';
        localBtn.innerHTML = `<i class="fa fa-bookmark"></i> <span>${isMarked ? '북마크 취소' : '북마크 추가'}</span>`;
      } else if (isNovel) {
        localBtn.className = 'cta cta-fav';
        localBtn.innerHTML = `
          <span class="ic">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="${isMarked ? '#ff4757' : 'none'}" stroke="${isMarked ? '#ff4757' : 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
          </span>
          <span class="t">${isMarked ? '북마크 완료' : '북마크'}</span>
        `;
        localBtn.style.color = isMarked ? '#ff4757' : 'inherit';
        localBtn.style.backgroundColor = isMarked ? 'rgba(255, 71, 87, 0.05)' : 'transparent';
        localBtn.style.border = isMarked ? '1px solid #ff4757' : '1px solid var(--toki-border)';
      } else {
        localBtn.className = isMarked ? 'cta cta-primary' : 'cta cta-ghost';
        localBtn.innerHTML = `<span class="ic">${isMarked ? '⭐' : '☆'}</span><span class="t">${isMarked ? '북마크 취소' : '북마크 추가'}</span>`;
        localBtn.style.backgroundColor = isMarked ? '#ff4757' : '';
        localBtn.style.color = isMarked ? '#ffffff' : '';
        localBtn.style.border = isMarked ? 'none' : '';
      }
    }

    if (thumbBtn) {
      thumbBtn.innerHTML = isMarked
        ? `
          <svg width="22" height="22" viewBox="0 0 24 24" fill="#ffd700" stroke="#ffd700" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
          </svg>
        `
        : `
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
          </svg>
        `;
    }
  };
  updateAllButtonsUI();

  const toggleBookmark = async () => {
    const marks = TokiStore.getBookmarks();
    if (marks[category]?.[workId]) {
      const confirmDelete = await showConfirm('북마크 해제', '해당 작품을 로컬 북마크에서 제거합니다.');
      if (!confirmDelete) return;
      delete marks[category][workId];
      showToast('작품이 북마크에서 제외되었습니다.');
    } else {
      const canStopOnPage1 = hasFirstEpButton(document);
      const snapshot = await crawlSeriesSnapshotFromDoc(
        document,
        document.documentElement.innerHTML,
        category,
        { shouldStopPaging: () => canStopOnPage1 }
      );

      const legacyLatestEl = document.querySelector('.theme-detail-meta-item.is-episode .theme-detail-meta-value');
      const fallbackLatestEp = legacyLatestEl ? extractShortEp(legacyLatestEl.textContent) : '';
      const now = Date.now();

      const seedBookmark: RuntimeBookmark = {
        id: workId,
        title: snapshot.title || workId,
        author: snapshot.author,
        genres: snapshot.genres,
        url: location.pathname,
        thumb: snapshot.thumb,
        latestEp: fallbackLatestEp,
        firstEpLink: snapshot.firstEpLink,
        lastReadEp: null,
        lastReadEpLink: null,
        lastReadAt: null,
        nextEp: null,
        nextEpLink: null,
        exactUpdatedAt: 0,
        parsedUpdatedAt: 0,
        addedAt: now,
        latestUpdatedAt: now,
        paidToFreeTransitionAt: 0,
        paidEps: [],
        status: snapshot.status,
        lastScannedAt: null,
        isMissing: false
      };

      const { bookmark } = applySeriesSnapshotToBookmark(seedBookmark, snapshot, {
        scanType: 'force',
        now
      });
      bookmark.latestUpdatedAt = now;
      bookmark.lastScannedAt = null;

      marks[category][workId] = bookmark;
      showToast('성공적으로 북마크에 등록되었습니다.', 'success');
    }

    TokiStore.saveBookmarks(marks);
    TokiGist.push();
    injectManhwaButton();
  };

  if (localBtn) localBtn.onclick = () => void toggleBookmark();
  if (thumbBtn) thumbBtn.onclick = () => void toggleBookmark();
}
