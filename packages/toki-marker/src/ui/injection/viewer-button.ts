import { TokiStore } from '../../services/store';
import { TokiGist } from '../../services/gist-sync';
import { extractAuthor } from '../../parser/series-parser';
import {
  extractEpisodeLabel,
  extractShortEp,
  fetchAllEpisodeElementsAsync,
  findFallbackNextEp,
  isPaidEpisodeElement
} from '../../parser/episode-parser';
import { getNormalizedPath } from '../../parser/url-parser';
import { showToast } from '../common/toast';
import { ID_VIEWER_UI, type Category } from '../../config/constants';
import type { RuntimeBookmark } from '../../types/bookmark';

let isInjectingViewer = false;

export async function injectViewerUI(): Promise<void> {
  if (!location.pathname.match(/^\/(manhwa|webtoon|novel)\/[^/]+\/[^/?#]+/)) return;
  if (isInjectingViewer) return;
  isInjectingViewer = true;

  try {
    if (TokiGist.getMode()) {
      await TokiGist.pull();
    }

    const match = location.pathname.match(/^\/(manhwa|webtoon|novel)\/([^/]+)\/([^/?#]+)$/);
    if (match) {
      const category = match[1] as Category;
      const workId = match[2];
      const novelHeading = category === 'novel' ? (document.querySelector('.ne-h1') as HTMLElement | null)?.innerText.trim() : '';
      const fallbackTitle = novelHeading || document.title.split('|')[0].trim();
      const shortEp = extractShortEp(fallbackTitle);

      const processMarks = () => {
        const marks = TokiStore.getBookmarks();
        if (marks[category] && marks[category][workId]) {
          marks[category][workId].lastReadEp = shortEp;
          marks[category][workId].lastReadEpLink = location.pathname;
          marks[category][workId].lastReadAt = Date.now();

          TokiStore.saveBookmarks(marks);
          TokiGist.push();
        }
      };

      if (navigator.locks) {
        await navigator.locks.request('toki_global_sync_lock', async () => {
          processMarks();
        });
      } else {
        processMarks();
      }

      fetch(`/${category}/${workId}`)
        .then((res) => res.text())
        .then(async (text) => {
          const doc = new DOMParser().parseFromString(text, 'text/html');
          const currentPath = location.pathname;
          const normalizedCurrentPath = getNormalizedPath(currentPath);

          const hasCurrentEp = (elements: Element[]): boolean =>
            elements.some((el) => {
              const href = el.getAttribute('href');
              if (href && getNormalizedPath(href) === normalizedCurrentPath) return true;
              return extractEpisodeLabel(el, category) === shortEp;
            });

          const allEps = await fetchAllEpisodeElementsAsync(doc, {
            shouldStopPaging: hasCurrentEp
          });
          const epList = allEps.filter((el) => !isPaidEpisodeElement(el));
          const paidEpsList = allEps.filter((el) => isPaidEpisodeElement(el));

          let lastIdx = epList.findIndex((el) => {
            const href = el.getAttribute('href');
            return Boolean(href && getNormalizedPath(href) === normalizedCurrentPath);
          });

          if (lastIdx === -1) {
            lastIdx = epList.findIndex((el) => extractEpisodeLabel(el, category) === shortEp);
          }

          const updatedMarks = TokiStore.getBookmarks();
          if (updatedMarks[category] && updatedMarks[category][workId]) {
            const m = updatedMarks[category][workId];
            const fetchedPaidEps = paidEpsList.map((el) => extractEpisodeLabel(el, category));
            const fetchedLatestFreeEp = epList.length > 0 ? extractEpisodeLabel(epList[0], category) : '';

            const isNewEp = Boolean(fetchedLatestFreeEp) && fetchedLatestFreeEp !== m.latestEp;
            const isPaidToFree = isNewEp && m.paidEps && m.paidEps.includes(fetchedLatestFreeEp);

            if (isPaidToFree) {
              m.paidToFreeTransitionAt = Date.now();
            }
            m.paidEps = fetchedPaidEps;
            if (lastIdx !== -1) {
              updatedMarks[category][workId].lastReadEp = extractEpisodeLabel(epList[lastIdx], category);
            }

            if (lastIdx > 0) {
              const nextEl = epList[lastIdx - 1];
              updatedMarks[category][workId].nextEp = extractEpisodeLabel(nextEl, category);
              const href = nextEl.getAttribute('href');
              updatedMarks[category][workId].nextEpLink =
                nextEl.classList.contains('is-disabled') || nextEl.getAttribute('aria-disabled') === 'true'
                  ? '#disabled'
                  : href;
            } else if (lastIdx === 0) {
              updatedMarks[category][workId].nextEp = null;
              updatedMarks[category][workId].nextEpLink = null;
            } else if (lastIdx === -1 && updatedMarks[category][workId].lastReadEp) {
              const fallback = findFallbackNextEp(
                allEps,
                epList,
                updatedMarks[category][workId].lastReadEp!,
                (el) => extractEpisodeLabel(el, category)
              );
              updatedMarks[category][workId].nextEp = fallback.nextEp;
              updatedMarks[category][workId].nextEpLink = fallback.nextEpLink;
            }

            TokiStore.saveBookmarks(updatedMarks);
            TokiGist.push();
          }
        })
        .catch(() => {});

      const novelNav = document.querySelector('.ne-nav');
      if (novelNav && category === 'novel') {
        const originalBtn = novelNav.querySelector('.bookmark-btn') as HTMLElement | null;
        if (originalBtn) {
          originalBtn.style.display = 'none';

          let customBtn = document.getElementById('toki-novel-bookmark-btn') as HTMLButtonElement | null;
          if (!customBtn) {
            customBtn = document.createElement('button');
            customBtn.id = 'toki-novel-bookmark-btn';
            customBtn.type = 'button';
            customBtn.className = 'btn btn--outline bookmark-btn-custom';
            customBtn.style.borderColor = '#ff4757';
            customBtn.style.color = '#ff4757';
            customBtn.style.display = 'inline-flex';
            customBtn.style.alignItems = 'center';
            customBtn.style.gap = '6px';
            customBtn.style.cursor = 'pointer';

            const marks = TokiStore.getBookmarks();
            if (!marks['novel']) marks['novel'] = {};
            const novelMark = marks['novel'][workId];
            const currentEpText = (document.querySelector('.ne-h1') as HTMLElement)?.innerText.trim() || fallbackTitle;
            const isCurrentEpMarked =
              novelMark &&
              (novelMark.lastReadEp === extractShortEp(currentEpText) ||
                novelMark.lastReadEpLink === location.pathname);

            customBtn.innerHTML = `
              <svg width="16" height="16" viewBox="0 0 24 24" fill="${isCurrentEpMarked ? '#ff4757' : 'none'}" stroke="#ff4757" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
              </svg>
              <span>${isCurrentEpMarked ? '책갈피 완료' : '책갈피 저장'}</span>
            `;

            originalBtn.parentNode?.insertBefore(customBtn, originalBtn.nextSibling);

            customBtn.onclick = async () => {
              const _marks = TokiStore.getBookmarks();
              if (!_marks['novel']) _marks['novel'] = {};
              const now = Date.now();
              const _currentEpText =
                (document.querySelector('.ne-h1') as HTMLElement)?.innerText.trim() || extractShortEp(document.title);

              if (!_marks['novel'][workId]) {
                const novelTitle =
                  (document.querySelector(`.crumb a[href^="/novel/${workId}"]`) as HTMLElement)?.innerText.trim() ||
                  (document.querySelector('.crumb strong') as HTMLElement)?.innerText.trim() ||
                  document.title.split('-')[0].trim();

                _marks['novel'][workId] = {
                  id: workId,
                  title: novelTitle,
                  author: extractAuthor(document.documentElement.innerHTML, document.title),
                  genres: '',
                  url: `/novel/${workId}`,
                  thumb: '',
                  latestEp: extractShortEp(_currentEpText),
                  firstEpLink: null,
                  lastReadEp: extractShortEp(_currentEpText),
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
                _marks['novel'][workId].lastReadEp = extractShortEp(_currentEpText);
                _marks['novel'][workId].lastReadEpLink = location.pathname;
                _marks['novel'][workId].lastReadAt = now;
                showToast('회차 책갈피 저장이 완료되었습니다.', 'success');
              }

              TokiStore.saveBookmarks(_marks);
              TokiGist.push();

              customBtn!.querySelector('svg')?.setAttribute('fill', '#ff4757');
              const span = customBtn!.querySelector('span');
              if (span) span.innerText = '책갈피 완료';
            };
          }
        }
      }
    }

    const botActions = document.querySelector('.vw-bot-actions');
    if (botActions) {
      const siteBookmarkBtn = Array.from(botActions.children).find((el) => {
        const text = (el as HTMLElement).innerText || '';
        const label = el.getAttribute('aria-label') || '';
        const title = (el as HTMLElement).title || '';
        return text.includes('책갈피') || label.includes('책갈피') || title.includes('책갈피');
      });

      let favLink = botActions.querySelector(`#${ID_VIEWER_UI}`) as HTMLAnchorElement | null;
      if (!favLink) {
        const globalFavLink = document.getElementById(ID_VIEWER_UI) as HTMLAnchorElement | null;
        if (globalFavLink && globalFavLink.isConnected) {
          favLink = globalFavLink;
        } else {
          favLink = document.createElement('a');
          favLink.className = 'vw-act';
          favLink.id = ID_VIEWER_UI;
          favLink.href = '/favorites';
          favLink.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg><span>북마크</span>`;
        }
      }

      if (siteBookmarkBtn) {
        botActions.replaceChild(favLink, siteBookmarkBtn);
      } else if (!favLink.parentNode) {
        const listBtn = Array.from(botActions.children).find((el) => {
          const text = (el as HTMLElement).innerText || '';
          const label = el.getAttribute('aria-label') || '';
          const title = (el as HTMLElement).title || '';
          return text.includes('목록') || label.includes('목록') || title.includes('목록');
        });
        if (listBtn) botActions.insertBefore(favLink, listBtn);
        else botActions.appendChild(favLink);
      }
    } else {
      const legacyNavs = document.querySelectorAll('.theme-viewer-nav');
      if (legacyNavs.length > 0) {
        legacyNavs.forEach((nav, idx) => {
          if (nav.querySelector(`.toki-go-bookmark, #${ID_VIEWER_UI}`)) return;
          (nav as HTMLElement).style.position = 'relative';
          (nav as HTMLElement).style.zIndex = '1050';

          const siteBookmarkBtn = Array.from(nav.children).find((el) => {
            const text = (el as HTMLElement).innerText || '';
            const label = el.getAttribute('aria-label') || '';
            const title = (el as HTMLElement).title || '';
            return (
              el.classList.contains('theme-viewer-bookmark-btn') ||
              text.includes('책갈피') ||
              label.includes('책갈피') ||
              title.includes('책갈피')
            );
          });

          const favLink = document.createElement('a');
          favLink.className = 'btn btn-white btn-sm toki-go-bookmark';
          if (idx === 0) favLink.id = ID_VIEWER_UI;
          favLink.href = '/favorites';
          favLink.style.marginLeft = '4px';
          favLink.innerHTML = `<i class="fa fa-star" style="color:#ffd700; margin-right:3px;"></i><span>북마크</span>`;

          if (siteBookmarkBtn) {
            nav.replaceChild(favLink, siteBookmarkBtn);
          } else {
            const listBtn = Array.from(nav.children).find((el) => (el as HTMLElement).innerText.includes('목록'));
            if (listBtn) {
              nav.insertBefore(favLink, listBtn.nextSibling);
            } else {
              nav.appendChild(favLink);
            }
          }
        });
      }
    }
  } finally {
    isInjectingViewer = false;
  }
}
