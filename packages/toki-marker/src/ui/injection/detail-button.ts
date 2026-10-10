import { TokiStore } from '../../services/store';
import { TokiGist } from '../../services/gist-sync';
import { extractAuthor, parseStatus } from '../../parser/series-parser';
import { extractShortEp, fetchAllEpisodeElementsAsync } from '../../parser/episode-parser';
import { parseExactUpdatedAt, parseSiteDateToTimestamp } from '../../parser/date-parser';
import { showToast } from '../common/toast';
import { showConfirm } from '../common/modal';
import { ID_MANHWA_BTN, type Category } from '../../config/constants';
import type { RuntimeBookmark } from '../../types/bookmark';

export function injectManhwaButton(): void {
  if (!/^\/(manhwa|webtoon|novel)\/[^/]+$/i.test(location.pathname)) return;
  const pathParts = location.pathname.split('/');
  if (pathParts.length !== 3) return;
  const category = pathParts[1] as Category;
  const workId = pathParts[2];
  const isNovel = category === 'novel';
  const isLegacyTheme = !!document.querySelector('.theme-detail-actions, .theme-detail-info, .view-wrap');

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

  let localBtn = document.getElementById(ID_MANHWA_BTN) as HTMLButtonElement | null;
  const actionBox = document.querySelector(actionBoxSelector);
  if (actionBox && !localBtn) {
    const originalFav = actionBox.querySelector('.cta-fav, .nd-fav, .theme-detail-bookmark-btn') as HTMLElement | null;
    if (originalFav && originalFav.style.display !== 'none') originalFav.style.display = 'none';

    const mainCtaBtn = actionBox.querySelector(
      '.cta-primary, .nd-primary, .btn-primary, button[onclick*="location.href"]'
    );
    const marks = TokiStore.getBookmarks();
    if (mainCtaBtn && marks[category] && marks[category][workId]) {
      const item = marks[category][workId];
      const targetLink = item.nextEpLink || item.lastReadEpLink;
      const epText = item.nextEp === '다음화' ? '다음화' : item.nextEp || item.lastReadEp;
      if (targetLink && epText) {
        if (mainCtaBtn.tagName === 'A') {
          mainCtaBtn.setAttribute('href', targetLink);
        } else {
          mainCtaBtn.setAttribute('onclick', `location.href='${targetLink}'`);
        }
        if (isLegacyTheme) {
          mainCtaBtn.className = 'btn btn-blue btn-sm';
          mainCtaBtn.innerHTML = `<i class="fa fa-play"></i> 이어보기 (${epText})`;
        } else {
          mainCtaBtn.innerHTML = `<span class="ic">▶</span><span class="t">이어보기</span><span class="s">${epText}</span>`;
        }
      }
    }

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
    if (isLegacyTheme && mainCtaBtn) {
      actionBox.insertBefore(localBtn, mainCtaBtn);
    } else {
      actionBox.appendChild(localBtn);
    }
  }

  const ID_THUMB_BTN = 'my-local-thumb-btn';
  let thumbBtn = document.getElementById(ID_THUMB_BTN) as HTMLButtonElement | null;
  const thumbContainer = document.querySelector(thumbContainerSelector) as HTMLElement | null;
  if (thumbContainer && !thumbBtn) {
    const originalFavHeart = thumbContainer.querySelector('.fav-heart, .nd-fav-heart') as HTMLElement | null;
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
    const _marks = TokiStore.getBookmarks();
    const isMarked = !!(_marks[category] && _marks[category][workId]);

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
    const _marks = TokiStore.getBookmarks();
    if (_marks[category] && _marks[category][workId]) {
      const confirmDelete = await showConfirm('북마크 해제', '해당 작품을 로컬 북마크에서 제거합니다.');
      if (confirmDelete) {
        delete _marks[category][workId];
        showToast('작품이 북마크에서 제외되었습니다.');
      } else return;
    } else {
      const titleEl = document.querySelector(
        '.theme-detail-title-line, .hero-v2-title, .nd-title, .crumb strong'
      ) as HTMLElement | null;
      let title = titleEl ? titleEl.innerText.trim() : document.title.split('|')[0].trim();
      title = title.replace(/\s+(일반웹툰|성인웹툰|BL\/GL|완결웹툰|일본만화|만화)$/i, '').trim();

      const thumbEl = document.querySelector(
        '.hero-v2-thumb img, .nd-thumb img, .view-img img'
      ) as HTMLImageElement | null;
      const thumb = thumbEl ? thumbEl.src : '';

      const genreEls = document.querySelectorAll(
        '.hero-v2-tags .hero-v2-tag, .nd-tags .nd-tag, .nd-genres .nd-genre'
      );
      let genres = Array.from(genreEls)
        .map((el) => (el as HTMLElement).innerText.trim().replace(/\s+/g, ''))
        .join(' ');
      if (!genres) {
        const legacyGenreRow = Array.from(document.querySelectorAll('.theme-detail-info-row')).find((r) =>
          (r as HTMLElement).innerText.includes('장르')
        );
        if (legacyGenreRow) {
          const val = legacyGenreRow.querySelector('.theme-detail-info-value');
          if (val) genres = (val as HTMLElement).innerText.trim();
        }
      }

      const allEpItems = await fetchAllEpisodeElementsAsync(document);
      const epItems = allEpItems.filter(
        (el) => !el.querySelector('.ep-price-badge, .ne-price-badge') && !el.textContent?.includes('🔒')
      );
      const paidEpItems = allEpItems.filter(
        (el) => el.querySelector('.ep-price-badge, .ne-price-badge') || el.textContent?.includes('🔒')
      );

      const freeEpItem = epItems.length > 0 ? epItems[0] : null;
      const getEpNode = (el: Element) =>
        el.querySelector(
          '.ne-title, .ep-row-v2-title strong, .nd-ep-row strong, .ep-row-v2-link strong, .ne-num, .item-subject'
        ) || el;

      const paidEps = paidEpItems.map((el) => extractShortEp(getEpNode(el).textContent));

      const latestEpEl = freeEpItem
        ? getEpNode(freeEpItem)
        : document.querySelector('.theme-detail-meta-item.is-episode .theme-detail-meta-value');
      const latestEp = latestEpEl ? extractShortEp(latestEpEl.textContent) : '';
      const latestDateEl = freeEpItem
        ? freeEpItem.querySelector('.ep-row-v2-date, .nd-ep-row-date, .ne-date, .wr-date') ||
          freeEpItem.closest('.list-item')?.querySelector('.wr-date')
        : null;
      const latestDate = latestDateEl ? (latestDateEl as HTMLElement).innerText.trim() : '';

      const firstEpBtn = document.querySelector(
        '.cta-ghost, .nd-first-ep, .nd-actions .btn--primary, .theme-detail-actions button[onclick*="location.href"]'
      );
      let firstEpLink = '';
      if (firstEpBtn) {
        const onclickAttr = firstEpBtn.getAttribute('onclick');
        const onclickMatch = onclickAttr ? onclickAttr.match(/location\.href\s*=\s*['"]([^'"]+)['"]/) : null;
        firstEpLink = onclickMatch ? onclickMatch[1] : firstEpBtn.getAttribute('href') || '';
      }
      if (!firstEpLink && allEpItems.length > 0) {
        firstEpLink = allEpItems[allEpItems.length - 1].getAttribute('href') || '';
      }

      let author = '';
      const legacyAuthorRow = Array.from(document.querySelectorAll('.theme-detail-info-row')).find((r) =>
        (r as HTMLElement).innerText.includes('작가')
      );
      if (legacyAuthorRow) {
        const val = legacyAuthorRow.querySelector('.theme-detail-info-value');
        if (val) author = (val as HTMLElement).innerText.trim();
      }
      if (!author) {
        author = extractAuthor(document.documentElement.innerHTML, document.title);
      }

      const now = Date.now();
      const parsedLatestDate = parseSiteDateToTimestamp(latestDate);
      const exactTime = parseExactUpdatedAt(parsedLatestDate);
      _marks[category][workId] = {
        id: workId,
        title,
        author,
        genres,
        url: location.pathname,
        thumb,
        latestEp,
        firstEpLink,
        lastReadEp: null,
        lastReadEpLink: null,
        lastReadAt: null,
        nextEp: null,
        nextEpLink: null,
        exactUpdatedAt: exactTime || 0,
        parsedUpdatedAt: exactTime || parsedLatestDate,
        addedAt: now,
        latestUpdatedAt: now,
        paidToFreeTransitionAt: 0,
        paidEps,
        status: parseStatus(document),
        lastScannedAt: null,
        isMissing: false
      };
      showToast('성공적으로 북마크에 등록되었습니다.', 'success');
    }
    TokiStore.saveBookmarks(_marks);
    TokiGist.push();
    updateAllButtonsUI();
  };

  if (localBtn) localBtn.onclick = toggleBookmark;
  if (thumbBtn) thumbBtn.onclick = toggleBookmark;
}
