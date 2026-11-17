import { TokiStore } from '../../services/store';
import { TokiGist } from '../../services/gist-sync';
import { fetchAndParseSeriesPage } from '../../infra/site-crawler';
import { extractShortEp } from '../../parsers/episode';
import { applySeriesSnapshotToBookmark, extractAuthor, findEpisodeIndex } from '../../parsers/series';
import { getNormalizedPath, parseViewerRoute } from '../../parsers/url';
import { showToast } from '../common/toast';
import { ID_NOVEL_BOOKMARK_BTN, ID_VIEWER_UI } from '../../domain/constants';

let lastRecordedViewerPath = '';
let lastRemoteCheckAt = 0;
const VIEWER_REMOTE_CHECK_TTL_MS = 60_000;

export function isViewerUIApplied(): boolean {
  const botActions = document.querySelector('.vw-bot-actions');
  if (botActions) {
    return Boolean(botActions.querySelector(`#${ID_VIEWER_UI}`));
  }
  const legacyNav = document.querySelector('.theme-viewer-nav');
  if (legacyNav) {
    return Boolean(legacyNav.querySelector(`.toki-go-bookmark, #${ID_VIEWER_UI}`));
  }
  const novelNav = document.querySelector('.ne-nav');
  if (novelNav) {
    return Boolean(document.getElementById(ID_NOVEL_BOOKMARK_BTN));
  }
  return false;
}

export function resetViewerRecordedPath(): void {
  lastRecordedViewerPath = '';
}

export async function injectViewerUI(): Promise<void> {
  const currentPathname = location.pathname;
  const route = parseViewerRoute(currentPathname);
  if (!route) return;

  const { category, workId } = route;
  const isNewEpisodeVisit = lastRecordedViewerPath !== currentPathname;

  // 1. Mount DOM buttons immediately with zero network wait (non-destructive to React 19 Fiber)
  mountViewerButtons(category, workId, currentPathname);

  if (!isNewEpisodeVisit) {
    return;
  }
  lastRecordedViewerPath = currentPathname;

  // 2. Commit local reading progress immediately in <1ms so rapid episode skipping never drops state
  const novelHeading =
    category === 'novel' ? (document.querySelector('.ne-h1') as HTMLElement | null)?.innerText.trim() || '' : '';
  const viewerMetaEp = (document.querySelector('.vw-bot-meta span') as HTMLElement | null)?.innerText.trim() || '';
  const fallbackTitle = novelHeading || viewerMetaEp || document.title.split('|')[0].trim();
  const shortEp = extractShortEp(fallbackTitle);

  const commitImmediateProgress = () => {
    const marks = TokiStore.getBookmarks();
    const target = marks[category]?.[workId];
    if (target) {
      target.lastReadEp = shortEp;
      target.lastReadEpLink = currentPathname;
      target.lastReadAt = Date.now();
      TokiStore.saveBookmarks(marks);
      TokiGist.push();
    }
  };
  commitImmediateProgress();

  // 3. Background non-blocking remote sync check (throttled to avoid burning GitHub API quota on every episode)
  if (TokiGist.getMode() && Date.now() - lastRemoteCheckAt >= VIEWER_REMOTE_CHECK_TTL_MS) {
    lastRemoteCheckAt = Date.now();
    void TokiGist.checkNeedPull()
      .then((need) => (need ? TokiGist.pull() : false))
      .catch(() => {});
  }

  // 4. Asynchronous series detail lookup to resolve exact nextEp / nextEpLink / paidEps
  const normalizedCurrentPath = getNormalizedPath(currentPathname);
  void fetchAndParseSeriesPage(`/${category}/${workId}`, category, {
    shouldStopPaging: (episodes) =>
      findEpisodeIndex(episodes, normalizedCurrentPath, shortEp) !== -1
  })
    .then((result) => {
      if (!result.snapshot) return;
      const updatedMarks = TokiStore.getBookmarks();
      const currentBookmark = updatedMarks[category]?.[workId];
      if (!currentBookmark) return;

      const { bookmark } = applySeriesSnapshotToBookmark(currentBookmark, result.snapshot, {
        scanType: 'smart'
      });
      updatedMarks[category][workId] = bookmark;
      TokiStore.saveBookmarks(updatedMarks);
      TokiGist.push();
    })
    .catch(() => {});
}

function mountViewerButtons(category: 'manhwa' | 'webtoon' | 'novel', workId: string, currentPathname: string): void {
  if (category === 'novel') {
    const novelNav = document.querySelector('.ne-nav');
    const originalBtn = novelNav?.querySelector('.bookmark-btn') as HTMLElement | null;
    if (novelNav && originalBtn) {
      originalBtn.style.display = 'none';

      let customBtn = document.getElementById(ID_NOVEL_BOOKMARK_BTN) as HTMLButtonElement | null;
      if (!customBtn) {
        customBtn = document.createElement('button');
        customBtn.id = ID_NOVEL_BOOKMARK_BTN;
        customBtn.type = 'button';
        customBtn.className = 'btn btn--outline bookmark-btn-custom';
        customBtn.style.borderColor = '#ff4757';
        customBtn.style.color = '#ff4757';
        customBtn.style.display = 'inline-flex';
        customBtn.style.alignItems = 'center';
        customBtn.style.gap = '6px';
        customBtn.style.cursor = 'pointer';
        originalBtn.parentNode?.insertBefore(customBtn, originalBtn.nextSibling);
      }

      const marks = TokiStore.getBookmarks();
      const novelMark = marks.novel?.[workId];
      const currentEpText =
        (document.querySelector('.ne-h1') as HTMLElement | null)?.innerText.trim() ||
        document.title.split('|')[0].trim();
      const isCurrentEpMarked = Boolean(
        novelMark &&
          (novelMark.lastReadEp === extractShortEp(currentEpText) || novelMark.lastReadEpLink === currentPathname)
      );

      customBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="${isCurrentEpMarked ? '#ff4757' : 'none'}" stroke="#ff4757" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
        </svg>
        <span>${isCurrentEpMarked ? '책갈피 완료' : '책갈피 저장'}</span>
      `;

      customBtn.onclick = () => {
        const latestMarks = TokiStore.getBookmarks();
        const now = Date.now();
        const epTitle =
          (document.querySelector('.ne-h1') as HTMLElement | null)?.innerText.trim() ||
          extractShortEp(document.title);
        const epShort = extractShortEp(epTitle);

        if (!latestMarks.novel[workId]) {
          const novelTitle =
            (document.querySelector(`.crumb a[href^="/novel/${workId}"]`) as HTMLElement | null)?.innerText.trim() ||
            (document.querySelector('.crumb strong') as HTMLElement | null)?.innerText.trim() ||
            document.title.split('-')[0].trim();

          latestMarks.novel[workId] = {
            id: workId,
            title: novelTitle,
            author: extractAuthor(document.documentElement.innerHTML, document.title, document),
            genres: '',
            url: `/novel/${workId}`,
            thumb: '',
            latestEp: epShort,
            firstEpLink: null,
            lastReadEp: epShort,
            lastReadEpLink: location.pathname,
            lastReadAt: now,
            nextEp: null,
            nextEpLink: null,
            addedAt: now,
            latestUpdatedAt: now,
            exactUpdatedAt: 0,
            parsedUpdatedAt: 0,
            status: 'ongoing',
            lastScannedAt: null,
            paidEps: [],
            paidToFreeTransitionAt: 0,
            isMissing: false
          };
          showToast('소설을 로컬 북마크에 추가하고 책갈피를 꽂았습니다!', 'success');
        } else {
          latestMarks.novel[workId].lastReadEp = epShort;
          latestMarks.novel[workId].lastReadEpLink = location.pathname;
          latestMarks.novel[workId].lastReadAt = now;
          showToast('회차 책갈피 저장이 완료되었습니다.', 'success');
        }

        TokiStore.saveBookmarks(latestMarks);
        TokiGist.push();

        customBtn?.querySelector('svg')?.setAttribute('fill', '#ff4757');
        const span = customBtn?.querySelector('span');
        if (span) span.textContent = '책갈피 완료';
      };
    }
  }

  const botActions = document.querySelector('.vw-bot-actions');
  if (botActions) {
    const siteBookmarkBtn = Array.from(botActions.children).find((el) => {
      if (el.id === ID_VIEWER_UI) return false;
      const htmlEl = el as HTMLElement;
      const text = htmlEl.innerText || htmlEl.textContent || '';
      const label = el.getAttribute('aria-label') || '';
      const title = htmlEl.title || '';
      return (
        text.includes('책갈피') ||
        label.includes('책갈피') ||
        title.includes('책갈피') ||
        label.includes('북마크') ||
        title.includes('북마크')
      );
    }) as HTMLElement | undefined;

    if (siteBookmarkBtn && siteBookmarkBtn.style.display !== 'none') {
      siteBookmarkBtn.style.display = 'none';
    }

    let favLink = botActions.querySelector(`#${ID_VIEWER_UI}`) as HTMLAnchorElement | null;
    if (!favLink) {
      favLink = document.createElement('a');
      favLink.className = 'vw-act';
      favLink.id = ID_VIEWER_UI;
      favLink.href = '/favorites';
      favLink.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg><span>북마크</span>`;

      if (siteBookmarkBtn && siteBookmarkBtn.parentNode === botActions) {
        botActions.insertBefore(favLink, siteBookmarkBtn.nextSibling);
      } else {
        const listBtn = Array.from(botActions.children).find((el) => {
          const htmlEl = el as HTMLElement;
          const text = htmlEl.innerText || htmlEl.textContent || '';
          const label = el.getAttribute('aria-label') || '';
          return text.includes('목록') || label.includes('목록');
        });
        if (listBtn) botActions.insertBefore(favLink, listBtn);
        else botActions.appendChild(favLink);
      }
    }
    return;
  }

  const legacyNavs = document.querySelectorAll('.theme-viewer-nav');
  if (legacyNavs.length > 0) {
    legacyNavs.forEach((nav, idx) => {
      if (nav.querySelector(`.toki-go-bookmark, #${ID_VIEWER_UI}`)) return;
      const htmlNav = nav as HTMLElement;
      htmlNav.style.position = 'relative';
      htmlNav.style.zIndex = '1050';

      const siteBookmarkBtn = Array.from(nav.children).find((el) => {
        const htmlEl = el as HTMLElement;
        const text = htmlEl.innerText || htmlEl.textContent || '';
        const label = el.getAttribute('aria-label') || '';
        const title = htmlEl.title || '';
        return (
          el.classList.contains('theme-viewer-bookmark-btn') ||
          text.includes('책갈피') ||
          label.includes('책갈피') ||
          title.includes('책갈피')
        );
      }) as HTMLElement | undefined;

      if (siteBookmarkBtn) {
        siteBookmarkBtn.style.display = 'none';
      }

      const favLink = document.createElement('a');
      favLink.className = 'btn btn-white btn-sm toki-go-bookmark';
      if (idx === 0) favLink.id = ID_VIEWER_UI;
      favLink.href = '/favorites';
      favLink.style.marginLeft = '4px';
      favLink.innerHTML = `<i class="fa fa-star" style="color:#ffd700; margin-right:3px;"></i><span>북마크</span>`;

      if (siteBookmarkBtn && siteBookmarkBtn.parentNode === nav) {
        nav.insertBefore(favLink, siteBookmarkBtn.nextSibling);
      } else {
        const listBtn = Array.from(nav.children).find((el) => (el as HTMLElement).innerText?.includes('목록'));
        if (listBtn) nav.insertBefore(favLink, listBtn.nextSibling);
        else nav.appendChild(favLink);
      }
    });
  }
}
