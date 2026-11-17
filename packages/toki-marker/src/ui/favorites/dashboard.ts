import { TokiStore } from '../../services/store';
import { TokiStorage } from '../../infra/gm-storage';
import { TokiPreferences } from '../../services/preferences';
import { TokiGist } from '../../services/gist-sync';
import { TokiScanner, subscribeScan, type ScanMessage } from '../../services/scanner';
import { escapeHtml } from '../../parsers/sanitize';
import { isFavoritesPage, isValidCategory } from '../../parsers/url';
import { showToast } from '../common/toast';
import { showConfirm } from '../common/modal';
import { showRecoveryModal } from '../recovery/recovery-modal';
import { showGistSettingsModal } from '../common/gist-settings-modal';
import { buildStatsBarHtml, type BookmarkStats } from './stats-bar';
import { buildCardHtml, type DashboardBookmarkItem } from './card-builder';
import { applyFilters } from './filter-bar';
import { CATEGORIES, ID_BOOKMARKS_WRAPPER, isMobile, type Category } from '../../domain/constants';
import { DIRTY_KEY, FAV_LAST_VIEWED_KEY } from '../../domain/storage-keys';
import type { TimerHandle } from '../../domain/sync';

let unsubscribeScanListener: (() => void) | null = null;
let outsideDropdownBound = false;

function ensureDropdownDismissListener(): void {
  if (outsideDropdownBound || typeof document === 'undefined') return;
  outsideDropdownBound = true;
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const genreDropdown = document.getElementById('genreDropdown');
    const genreBtn = document.getElementById('btnFilterGenre');
    const sortDropdown = document.getElementById('sortDropdown');
    const sortBtn = document.getElementById('btnSortSelect');

    if (genreDropdown && genreBtn && !genreDropdown.contains(target) && target !== genreBtn) {
      genreDropdown.classList.remove('show');
    }
    if (sortDropdown && sortBtn && !sortDropdown.contains(target) && target !== sortBtn) {
      sortDropdown.classList.remove('show');
    }
  });
}

function isScanUiBusy(): boolean {
  const scanBtn = document.getElementById('checkUpdatesBtn');
  return (
    TokiStore.state.isScanning ||
    Boolean(scanBtn && (scanBtn.classList.contains('pressing') || scanBtn.classList.contains('scanning')))
  );
}

export async function renderFavoritesPage(): Promise<void> {
  if (!isFavoritesPage(location.pathname)) return;
  ensureDropdownDismissListener();

  if (isScanUiBusy() && document.getElementById(ID_BOOKMARKS_WRAPPER)) return;
  const mainContainer = document.querySelector('.at-content, main.container, .content-wrapper, main');
  if (!mainContainer) return;

  const emptyState = document.querySelector('.ep-empty') as HTMLElement | null;
  if (emptyState && emptyState.style.display !== 'none') emptyState.style.display = 'none';
  const legacyFavSection = document.querySelector('section.theme-bookmark-page') as HTMLElement | null;
  if (legacyFavSection && legacyFavSection.style.display !== 'none') legacyFavSection.style.display = 'none';
  if (document.getElementById('toki-sync-loading')) return;

  if (TokiGist.getMode() && !TokiStore.state.isSyncing) {
    TokiStore.state.isSyncing = true;
    try {
      await TokiGist.checkAndRecoverSync();
      const needPull = await TokiGist.checkNeedPull();
      if (needPull) {
        showToast('☁️ 새로운 데이터가 확인되어 동기화합니다...');
        const success = await TokiGist.pull();
        if (success) {
          showToast('✅ 동기화 완료!', 'success');
          TokiStorage.setItem(DIRTY_KEY, '1');
          renderFavoritesList();
        }
      }
    } finally {
      TokiStore.state.isSyncing = false;
    }
  }

  if (isScanUiBusy() && document.getElementById(ID_BOOKMARKS_WRAPPER)) return;

  const dirtyCount = parseInt(TokiStorage.getItem(DIRTY_KEY) || '-1', 10);
  if (document.getElementById(ID_BOOKMARKS_WRAPPER) && dirtyCount === 0) {
    TokiStorage.setItem(FAV_LAST_VIEWED_KEY, Date.now().toString());
    return;
  }
  TokiStorage.setItem(DIRTY_KEY, '0');
  TokiStorage.setItem(FAV_LAST_VIEWED_KEY, Date.now().toString());

  const pageHeading = document.querySelector('.page-top h1, .page-title h2, .page-title a');
  if (pageHeading) pageHeading.innerHTML = '<span class="em" style="color:#ff4757;">★</span>로컬 북마크';
  const pageDesc = document.querySelector('.page-top .desc, .page-title .page-desc') as HTMLElement | null;
  if (pageDesc) pageDesc.textContent = '개인정보 보호를 위해 기기에 안전하게 저장된 트래커입니다.';

  renderFavoritesList();
}

export function renderFavoritesList(): void {
  const lastFavViewAt = parseInt(TokiStorage.getItem(FAV_LAST_VIEWED_KEY) || '0', 10) || 0;
  const ONE_DAY = 24 * 60 * 60 * 1000;

  const mainContainer = document.querySelector('.at-content, main.container, .content-wrapper, main');
  if (!mainContainer) return;

  let wrapper = document.getElementById(ID_BOOKMARKS_WRAPPER);
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.id = ID_BOOKMARKS_WRAPPER;
    if (isMobile) {
      wrapper.classList.add('toki-mobile');
      wrapper.addEventListener('contextmenu', (e) => {
        const target = e.target as HTMLElement;
        if (
          target.closest('button') ||
          target.closest('.toki-pin-toggle') ||
          target.closest('.toki-btn') ||
          target.closest('select')
        ) {
          e.preventDefault();
        }
      });
    } else {
      wrapper.classList.add('toki-pc');
    }
    wrapper.style.maxWidth = isMobile ? '100%' : '1200px';
    mainContainer.appendChild(wrapper);
  }

  const allMarks = TokiStore.getBookmarks();
  const counts: Record<string, number> = { all: 0, manhwa: 0, webtoon: 0, novel: 0 };
  const upCounts: Record<string, number> = { all: 0, manhwa: 0, webtoon: 0, novel: 0 };

  const listByCategory: Record<Category, DashboardBookmarkItem[]> = { manhwa: [], webtoon: [], novel: [] };

  for (const cat of CATEGORIES) {
    const list = Object.values(allMarks[cat] || {});
    counts[cat] = list.length;
    counts.all += list.length;

    list.forEach((m) => {
      const item: DashboardBookmarkItem = { ...m, category: cat };
      const lastInteraction = Math.max(item.lastReadAt || 0, item.addedAt || 0);
      const updateTime = Math.max(
        item.exactUpdatedAt || 0,
        item.parsedUpdatedAt || 0,
        item.latestUpdatedAt || 0,
        item.paidToFreeTransitionAt || 0,
        item.addedAt || 0
      );
      const isRead = Boolean(item.lastReadEp);

      if (updateTime > lastInteraction) {
        if (isRead) {
          item.hasNewUp = item.latestEp !== item.lastReadEp;
        } else {
          const hasSeenUpdate = lastFavViewAt > updateTime;
          const isOneDayOld = Date.now() - updateTime >= ONE_DAY;
          item.hasNewUp = !(hasSeenUpdate && isOneDayOld);
        }
      } else {
        item.hasNewUp = false;
      }

      item.isClr = Boolean(item.latestEp && item.latestEp === item.lastReadEp && !item.hasNewUp);

      if (item.hasNewUp) {
        upCounts[cat]++;
        upCounts.all++;
      }
      listByCategory[cat].push(item);
    });
  }

  const activeTab = TokiStore.state.activeTab;
  const markList = listByCategory[activeTab] || [];

  const currentSort = TokiPreferences.getSortPref();
  const pinUpMode = TokiPreferences.getPinUp();
  const pinClrMode = TokiPreferences.getPinClr();
  const sortAsc = TokiPreferences.getSortAsc();

  markList.sort((a, b) => {
    const aMissing = Boolean(a.isMissing);
    const bMissing = Boolean(b.isMissing);
    if (aMissing !== bMissing) return aMissing ? -1 : 1;

    const aUp = Boolean(a.hasNewUp);
    const bUp = Boolean(b.hasNewUp);
    if (pinUpMode && aUp !== bUp) return aUp ? -1 : 1;

    const aClr = Boolean(a.isClr);
    const bClr = Boolean(b.isClr);
    if (pinClrMode && aClr !== bClr) return aClr ? 1 : -1;

    const getSortTime = (x: DashboardBookmarkItem) =>
      x.exactUpdatedAt || x.parsedUpdatedAt || x.latestUpdatedAt || x.addedAt || 0;

    let cmp = 0;
    if (currentSort === 'siteUpdateDesc') {
      cmp = getSortTime(a) - getSortTime(b);
    } else if (currentSort === 'readDesc') {
      cmp = (a.lastReadAt || 0) - (b.lastReadAt || 0);
      if (cmp === 0) {
        cmp = getSortTime(a) - getSortTime(b);
        if (cmp === 0) {
          cmp = (a.addedAt || 0) - (b.addedAt || 0);
        }
      }
    } else if (currentSort === 'addedDesc') {
      cmp = (a.addedAt || 0) - (b.addedAt || 0);
    } else if (currentSort === 'titleAsc') {
      cmp = b.title.localeCompare(a.title);
    }
    return sortAsc ? cmp : -cmp;
  });

  const allGenres = new Set<string>();
  markList.forEach((m) => {
    if (m.genres) {
      m.genres.split(' ').forEach((g) => {
        if (g) allGenres.add(g);
      });
    }
  });
  const sortedGenres = Array.from(allGenres).sort();

  const stats: BookmarkStats = { total: markList.length, ongoing: 0, completed: 0, unread: 0, reading: 0 };
  markList.forEach((m) => {
    if (m.status === 'completed') stats.completed++;
    else stats.ongoing++;
    if (m.lastReadEp) stats.reading++;
    else stats.unread++;
  });

  const safeSearchQuery = escapeHtml(TokiStore.state.searchQuery || '');
  const genreOptionsHtml = sortedGenres
    .map((g) => `<div class="toki-genre-item" data-val="${escapeHtml(g)}"><span class="chk">✓</span> ${escapeHtml(g)}</div>`)
    .join('');

  let html = buildStatsBarHtml(stats);

  html += `
    <div class="toki-category-tabs">
      <button type="button" class="toki-tab-btn ${activeTab === 'manhwa' ? 'active' : ''}" data-category="manhwa">
        🌸 만화 ${upCounts.manhwa > 0 ? `<span class="tab-badge has-up">${upCounts.manhwa}</span>` : ''}
      </button>
      <button type="button" class="toki-tab-btn ${activeTab === 'webtoon' ? 'active' : ''}" data-category="webtoon">
        ⚡ 웹툰 ${upCounts.webtoon > 0 ? `<span class="tab-badge has-up">${upCounts.webtoon}</span>` : ''}
      </button>
      <button type="button" class="toki-tab-btn ${activeTab === 'novel' ? 'active' : ''}" data-category="novel">
        ✍️ 소설 ${upCounts.novel > 0 ? `<span class="tab-badge has-up">${upCounts.novel}</span>` : ''}
      </button>
    </div>
  `;

  if (isMobile) {
    html += `
      <div class="toki-control-bar" style="margin-bottom:10px;">
        <div class="toki-search-wrap">
          <span class="toki-search-icon">🔍</span>
          <input type="text" id="toki-search-input" placeholder="제목/작가 검색..." value="${safeSearchQuery}" autocomplete="off">
          <button type="button" id="toki-search-clear" class="toki-search-clear" style="display: ${TokiStore.state.searchQuery ? 'flex' : 'none'};">✕</button>
        </div>
        <div class="toki-filter-bar">
          <button type="button" id="btnFilterReset" class="toki-filter-btn reset">↺ 초기화</button>
          <button type="button" id="btnFilterMode" class="toki-mode-btn ${TokiStore.state.filterMode === 'OR' ? 'or-mode' : ''}">${TokiStore.state.filterMode} 🔄</button>
          <div class="toki-dropdown">
            <button type="button" id="btnFilterGenre" class="toki-filter-btn">장르 선택 ▾</button>
            <div id="genreDropdown" class="toki-dropdown-menu">
              ${genreOptionsHtml}
              <div class="toki-mobile-close" id="btnCloseGenre">선택 완료 및 닫기</div>
            </div>
          </div>
          <button type="button" class="toki-filter-btn state-toggle" data-val="unread"><div class="chk"></div>안읽음</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="reading"><div class="chk"></div>읽는중</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="ongoing"><div class="chk"></div>연재</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="completed"><div class="chk"></div>완결</button>
        </div>
        <div class="toki-sort-row">
          <div class="toki-sort-main">
            <select id="sortSelect">
              <option value="siteUpdateDesc" ${currentSort === 'siteUpdateDesc' ? 'selected' : ''}>최근 업데이트순</option>
              <option value="readDesc" ${currentSort === 'readDesc' ? 'selected' : ''}>최근 열람순</option>
              <option value="addedDesc" ${currentSort === 'addedDesc' ? 'selected' : ''}>최근 등록순</option>
              <option value="titleAsc" ${currentSort === 'titleAsc' ? 'selected' : ''}>가나다순</option>
            </select>
            <button type="button" id="sortDirBtn" class="toki-btn">
              ${sortAsc ? '🔼 오름차순' : '🔽 내림차순'}
            </button>
          </div>
          <div class="toki-pin-group">
            <label class="toki-pin-toggle">
              <input type="checkbox" id="pinUpCheck" ${pinUpMode ? 'checked' : ''}> 📌 UP 고정
            </label>
            <label class="toki-pin-toggle clr-pin">
              <input type="checkbox" id="pinClrCheck" ${pinClrMode ? 'checked' : ''}> ⬇️ CLR 고정
            </label>
          </div>
        </div>
        <div class="toki-sync-group">
          <div class="toki-action-row">
            <button type="button" id="syncSettingsBtn" style="${TokiGist.isSecurityMode() ? 'background:#d35400 !important;' : ''}">${TokiGist.isSecurityMode() ? '🔒 보안 · 텍스트 동기화' : '☁️ 동기화 · 백업'}</button>
            <button type="button" id="checkUpdatesBtn" class="toki-scan-btn"><span class="scan-icon">🔄</span> <span class="btn-text">스캔</span></button>
          </div>
        </div>
      </div>
    `;
  } else {
    html += `
      <div class="toki-control-bar" style="margin-bottom:10px;">
        <div class="toki-filter-bar">
          <button type="button" id="btnFilterReset" class="toki-filter-btn reset">↺ 초기화</button>
          <button type="button" id="btnFilterMode" class="toki-mode-btn ${TokiStore.state.filterMode === 'OR' ? 'or-mode' : ''}">${TokiStore.state.filterMode} 🔄</button>
          <div class="toki-dropdown">
            <button type="button" id="btnFilterGenre" class="toki-filter-btn">장르 선택 ▾</button>
            <div id="genreDropdown" class="toki-dropdown-menu">
              ${genreOptionsHtml}
            </div>
          </div>
          <button type="button" class="toki-filter-btn state-toggle" data-val="unread"><div class="chk"></div>안읽음</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="reading"><div class="chk"></div>읽는중</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="ongoing"><div class="chk"></div>연재</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="completed"><div class="chk"></div>완결</button>
        </div>
        <div style="flex-grow:1"></div>
        <div class="toki-search-wrap">
          <span class="toki-search-icon">🔍</span>
          <input type="text" id="toki-search-input" placeholder="제목/작가 검색..." value="${safeSearchQuery}" autocomplete="off">
          <button type="button" id="toki-search-clear" class="toki-search-clear" style="display: ${TokiStore.state.searchQuery ? 'flex' : 'none'};">✕</button>
        </div>
      </div>
      <div class="toki-control-bar" style="margin-top:0;">
        <div class="toki-dropdown">
          <button type="button" id="btnSortSelect" class="toki-filter-btn" style="min-width:140px; justify-content:space-between;">
            ${({ siteUpdateDesc: '최근 업데이트순', readDesc: '최근 열람순', addedDesc: '최근 등록순', titleAsc: '가나다순' } as Record<string, string>)[currentSort] || '최근 업데이트순'} ▾
          </button>
          <div id="sortDropdown" class="toki-dropdown-menu" style="width:160px; grid-template-columns: 1fr;">
            <div class="toki-sort-item ${currentSort === 'siteUpdateDesc' ? 'active' : ''}" data-val="siteUpdateDesc">최근 업데이트순</div>
            <div class="toki-sort-item ${currentSort === 'readDesc' ? 'active' : ''}" data-val="readDesc">최근 열람순</div>
            <div class="toki-sort-item ${currentSort === 'addedDesc' ? 'active' : ''}" data-val="addedDesc">최근 등록순</div>
            <div class="toki-sort-item ${currentSort === 'titleAsc' ? 'active' : ''}" data-val="titleAsc">가나다순</div>
          </div>
        </div>
        <button type="button" id="sortDirBtn" class="toki-btn" style="padding:6px 10px; font-size:12px; background:var(--toki-bg); border:1px solid var(--toki-filter-border); color:var(--toki-text); margin:0 5px;">
          ${sortAsc ? '🔼 오름차순' : '🔽 내림차순'}
        </button>
        <label class="toki-pin-toggle" style="margin-right:5px;">
          <input type="checkbox" id="pinUpCheck" ${pinUpMode ? 'checked' : ''}> 📌 UP 고정
        </label>
        <label class="toki-pin-toggle clr-pin">
          <input type="checkbox" id="pinClrCheck" ${pinClrMode ? 'checked' : ''}> ⬇️ CLR 고정
        </label>
        <div style="flex-grow:1"></div>
        <div class="toki-sync-group" style="display:flex; gap:8px;">
          <button type="button" id="syncSettingsBtn" style="padding:8px 14px; background:${TokiGist.isSecurityMode() ? '#d35400' : '#4b6584'}; color:white; border:none; border-radius:6px; font-weight:bold; cursor:pointer; font-size:12.5px;">${TokiGist.isSecurityMode() ? '🔒 보안 · 텍스트 동기화' : '☁️ 동기화 · 백업'}</button>
          <button type="button" id="checkUpdatesBtn" class="toki-scan-btn" style="padding:8px 16px; background:#0984e3; color:white; border:none; border-radius:6px; font-weight:bold; cursor:pointer; box-shadow:0 2px 5px rgba(9, 132, 227, 0.3);"><span class="scan-icon">🔄</span> <span class="btn-text">스캔</span></button>
        </div>
      </div>
    `;
  }

  html += `<div style="min-height: 85vh;">`;

  if (markList.length === 0) {
    html += `
      <div style="text-align:center; padding:80px 0; background:var(--toki-empty-bg); border-radius:12px; border:1px dashed var(--toki-border-dashed);">
        <div style="font-size:50px; margin-bottom:15px; opacity:0.5;">📁</div>
        <div style="font-size:18px; font-weight:bold; color:var(--toki-text-sub);">표시할 북마크가 비어있습니다.</div>
      </div>
    `;
  } else {
    html += `<div id="toki-card-list-wrap" style="display:flex; flex-direction:column;">`;
    markList.forEach((m) => {
      html += buildCardHtml(m);
    });
    html += `</div>`;
    html += `
      <div id="toki-search-empty" style="display:none; text-align:center; padding:80px 0; background:var(--toki-empty-bg); border-radius:12px; border:1px dashed var(--toki-border-dashed);">
        <div style="font-size:50px; margin-bottom:15px; opacity:0.5;">🔍</div>
        <div style="font-size:18px; font-weight:bold; color:var(--toki-text-sub);">검색 결과가 없습니다.</div>
      </div>
    `;
  }

  html += `</div>`;

  const activeId = document.activeElement ? document.activeElement.id : null;
  const cursorStart =
    document.activeElement && document.activeElement.id === 'toki-search-input'
      ? (document.activeElement as HTMLInputElement).selectionStart
      : null;
  const cursorEnd =
    document.activeElement && document.activeElement.id === 'toki-search-input'
      ? (document.activeElement as HTMLInputElement).selectionEnd
      : null;

  wrapper.innerHTML = html;

  if (activeId) {
    const el = document.getElementById(activeId);
    if (el) {
      el.focus();
      if (activeId === 'toki-search-input' && cursorStart !== null) {
        (el as HTMLInputElement).setSelectionRange(cursorStart, cursorEnd);
      }
    }
  }

  bindDashboardEvents(wrapper);
  applyFilters();
}

function bindDashboardEvents(wrapper: HTMLElement): void {
  if (!wrapper.dataset.listener) {
    wrapper.addEventListener('click', async (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('a[href="#"]') || target.closest('.toki-no-action-btn') || target.closest('.toki-del-btn')) {
        e.preventDefault();
      }
      const delBtn = target.closest('.toki-del-btn');
      if (delBtn) {
        const id = delBtn.getAttribute('data-id') || '';
        const rawCat = delBtn.getAttribute('data-category');
        const category: Category = isValidCategory(rawCat) ? rawCat : 'manhwa';
        const isConfirmed = await showConfirm('북마크 삭제', '해당 작품을 로컬 북마크에서 완전히 삭제합니다.');
        if (isConfirmed) {
          const marks = TokiStore.getBookmarks();
          if (marks[category] && marks[category][id]) {
            delete marks[category][id];
            TokiStore.saveBookmarks(marks);
            TokiGist.push();
            showToast('작품이 삭제되었습니다.');
          }
          renderFavoritesList();
          TokiStorage.setItem(DIRTY_KEY, '0');
        }
      }

      const recBtn = target.closest('.toki-recovery-btn') as HTMLElement | null;
      if (recBtn) {
        const id = recBtn.getAttribute('data-id') || '';
        const rawCat = recBtn.getAttribute('data-category');
        const category: Category = isValidCategory(rawCat) ? rawCat : 'manhwa';
        void showRecoveryModal(id, category, recBtn, () => renderFavoritesList());
      }
    });
    wrapper.dataset.listener = 'true';
  }

  document.querySelectorAll('.toki-tab-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const el = e.currentTarget as HTMLElement;
      const cat = isValidCategory(el.dataset.category) ? el.dataset.category : 'manhwa';
      TokiStore.state.activeTab = cat;
      TokiPreferences.setLastTab(cat);
      renderFavoritesList();
    });
  });

  const searchInput = document.getElementById('toki-search-input') as HTMLInputElement | null;
  const searchClear = document.getElementById('toki-search-clear') as HTMLButtonElement | null;

  if (searchInput && searchClear) {
    const preventSiteInterference = (e: Event) => e.stopPropagation();
    searchInput.addEventListener('keydown', (e) => {
      preventSiteInterference(e);
      if (e.key === 'Enter') (e.target as HTMLElement).blur();
    });
    searchInput.addEventListener('keyup', preventSiteInterference);
    searchInput.addEventListener('keypress', preventSiteInterference);

    searchInput.addEventListener('input', (e) => {
      preventSiteInterference(e);
      TokiStore.state.searchQuery = (e.target as HTMLInputElement).value;
      searchClear.style.display = TokiStore.state.searchQuery ? 'flex' : 'none';

      const currentScrollY = window.scrollY;
      applyFilters();
      window.scrollTo(0, currentScrollY);
    });

    searchClear.addEventListener('click', (e) => {
      e.preventDefault();
      searchInput.value = '';
      TokiStore.state.searchQuery = '';
      searchClear.style.display = 'none';

      const currentScrollY = window.scrollY;
      applyFilters();
      window.scrollTo(0, currentScrollY);

      if (!isMobile) searchInput.focus();
    });
  }

  const btnFilterMode = document.getElementById('btnFilterMode');
  btnFilterMode?.addEventListener('click', () => {
    TokiStore.state.filterMode = TokiStore.state.filterMode === 'AND' ? 'OR' : 'AND';
    btnFilterMode.textContent = `${TokiStore.state.filterMode} 🔄`;
    btnFilterMode.classList.toggle('or-mode', TokiStore.state.filterMode === 'OR');
    applyFilters();
  });

  document.querySelectorAll('.state-toggle').forEach((btn) => {
    const el = btn as HTMLElement;
    const val = el.dataset.val || '';
    if (TokiStore.state.filters.states.includes(val)) el.classList.add('active');
    el.addEventListener('click', (e) => {
      const targetBtn = e.currentTarget as HTMLElement;
      targetBtn.classList.toggle('active');
      if (targetBtn.classList.contains('active')) {
        if (!TokiStore.state.filters.states.includes(val)) {
          TokiStore.state.filters.states.push(val);
        }
      } else {
        TokiStore.state.filters.states = TokiStore.state.filters.states.filter((v) => v !== val);
      }
      applyFilters();
    });
  });

  const genreDropdown = document.getElementById('genreDropdown');
  const genreBtn = document.getElementById('btnFilterGenre');
  genreBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    genreDropdown?.classList.toggle('show');
  });

  document.getElementById('btnCloseGenre')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    genreDropdown?.classList.remove('show');
  });

  document.querySelectorAll('.toki-genre-item').forEach((item) => {
    const el = item as HTMLElement;
    const val = el.dataset.val || '';
    if (TokiStore.state.filters.genres.includes(val)) el.classList.add('active');

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      el.classList.toggle('active');
      const isActive = el.classList.contains('active');
      if (isActive && !TokiStore.state.filters.genres.includes(val)) {
        TokiStore.state.filters.genres.push(val);
      } else if (!isActive) {
        TokiStore.state.filters.genres = TokiStore.state.filters.genres.filter((v) => v !== val);
      }
      applyFilters();
    });
  });

  document.getElementById('btnFilterReset')?.addEventListener('click', () => {
    TokiStore.state.filters = { states: [], genres: [] };
    TokiStore.state.searchQuery = '';
    const sInput = document.getElementById('toki-search-input') as HTMLInputElement | null;
    const sClear = document.getElementById('toki-search-clear');
    if (sInput) sInput.value = '';
    if (sClear) sClear.style.display = 'none';
    document.querySelectorAll('.state-toggle').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.toki-genre-item').forEach((b) => b.classList.remove('active'));
    applyFilters();
  });

  const sortDropdown = document.getElementById('sortDropdown');
  const sortBtn = document.getElementById('btnSortSelect');
  if (sortBtn && sortDropdown) {
    sortBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      sortDropdown.classList.toggle('show');
    });
    document.querySelectorAll('.toki-sort-item').forEach((item) => {
      item.addEventListener('click', () => {
        TokiPreferences.setSortPref((item as HTMLElement).dataset.val || 'siteUpdateDesc');
        renderFavoritesList();
      });
    });
  }

  document.getElementById('sortSelect')?.addEventListener('change', (e) => {
    TokiPreferences.setSortPref((e.currentTarget as HTMLSelectElement).value);
    renderFavoritesList();
  });

  document.getElementById('sortDirBtn')?.addEventListener('click', () => {
    TokiPreferences.setSortAsc(!TokiPreferences.getSortAsc());
    renderFavoritesList();
  });

  document.getElementById('pinUpCheck')?.addEventListener('change', (e) => {
    TokiPreferences.setPinUp((e.currentTarget as HTMLInputElement).checked);
    renderFavoritesList();
  });

  document.getElementById('pinClrCheck')?.addEventListener('change', (e) => {
    TokiPreferences.setPinClr((e.currentTarget as HTMLInputElement).checked);
    renderFavoritesList();
  });

  document.getElementById('syncSettingsBtn')?.addEventListener('click', () => {
    showGistSettingsModal(() => renderFavoritesList());
  });

  setupScanButton();
}

function setupScanButton(): void {
  const scanBtn = document.getElementById('checkUpdatesBtn') as HTMLButtonElement | null;
  if (!scanBtn) return;

  let pressTimer: TimerHandle = null;
  let isLongPress = false;
  let isPressed = false;

  const startManualScan = (mode: 'force' | 'smart', label: string) => {
    if (pressTimer) clearTimeout(pressTimer);
    isPressed = false;
    scanBtn.classList.remove('pressing');
    if (TokiStore.state.isScanning || scanBtn.disabled || scanBtn.classList.contains('scanning')) {
      showToast('이미 스캔 중입니다.', 'error');
      return;
    }
    if (mode === 'force' && navigator.vibrate) navigator.vibrate(40);
    scanBtn.disabled = true;
    scanBtn.classList.add('scanning');
    const textSpan = scanBtn.querySelector('.btn-text');
    if (textSpan) textSpan.textContent = label;
    else scanBtn.textContent = label;
    setTimeout(async () => {
      await TokiScanner.runBackgroundScan(mode);
      if (!TokiStore.state.isScanning && scanBtn.classList.contains('scanning')) {
        scanBtn.classList.remove('scanning');
        resetScanButtonIdleState(scanBtn);
      }
    }, 600);
  };

  const triggerForceScan = () => {
    isLongPress = true;
    startManualScan('force', '포스 모드 실행');
  };

  const startPress = (e: MouseEvent | TouchEvent) => {
    if (e.type === 'mousedown' && (e as MouseEvent).button !== 0) return;
    if (TokiStore.state.isScanning || scanBtn.disabled || scanBtn.classList.contains('scanning')) return;
    if (pressTimer) clearTimeout(pressTimer);
    isPressed = true;
    isLongPress = false;
    scanBtn.classList.add('pressing');
    pressTimer = setTimeout(triggerForceScan, 1000);
  };

  const cancelPress = () => {
    if (!isPressed) return;
    isPressed = false;
    scanBtn.classList.remove('pressing');
    if (pressTimer) clearTimeout(pressTimer);
  };

  const executeClick = (e: MouseEvent) => {
    if (isLongPress) {
      isLongPress = false;
      return;
    }
    if (e.shiftKey) {
      triggerForceScan();
    } else {
      startManualScan('smart', '스마트 모드 실행');
    }
  };

  scanBtn.addEventListener('mousedown', startPress);
  scanBtn.addEventListener('touchstart', startPress, { passive: true });
  scanBtn.addEventListener('mouseup', cancelPress);
  scanBtn.addEventListener('mouseleave', cancelPress);
  scanBtn.addEventListener('touchend', cancelPress);
  scanBtn.addEventListener('touchcancel', cancelPress);
  scanBtn.addEventListener('click', executeClick);
  scanBtn.addEventListener('contextmenu', (e) => e.preventDefault());

  initScanSubscriber();
}

function resetScanButtonIdleState(btn: HTMLButtonElement): void {
  const textSpan = btn.querySelector('.btn-text');
  if (textSpan) textSpan.textContent = '스캔';
  else btn.textContent = '🔄 스캔';
  btn.style.background = '#0984e3';
  btn.disabled = false;
}

export function initScanSubscriber(): void {
  if (unsubscribeScanListener) return;

  unsubscribeScanListener = subscribeScan((msg: ScanMessage) => {
    const showAutoNotice = TokiPreferences.getAutoScanNotice();

    if (msg.type === 'PROGRESS') {
      TokiStore.state.isScanning = true;
      const btn = document.getElementById('checkUpdatesBtn') as HTMLButtonElement | null;
      if (btn) {
        if (TokiStore.state.btnTimeout) {
          clearTimeout(TokiStore.state.btnTimeout);
          TokiStore.state.btnTimeout = null;
        }
        btn.disabled = true;
        btn.style.background = '#b2bec3';
        btn.classList.add('scanning');
        const textSpan = btn.querySelector('.btn-text');
        const label = `스캔 중... (${msg.current}/${msg.total})`;
        if (textSpan) textSpan.textContent = label;
        else btn.textContent = label;
      }
    } else if (msg.type === 'DONE') {
      TokiStore.state.isScanning = false;
      const isAuto = msg.scanType === 'auto';
      const hasUpdates = (msg.count || 0) > 0 || (msg.recovered || 0) > 0;
      const isOnFavorites = isFavoritesPage(location.pathname) && Boolean(document.getElementById(ID_BOOKMARKS_WRAPPER));

      if (isOnFavorites && (hasUpdates || TokiStorage.getItem(DIRTY_KEY) !== '0')) {
        TokiStorage.setItem(DIRTY_KEY, '0');
        renderFavoritesList();
      } else if (isOnFavorites) {
        TokiStorage.setItem(DIRTY_KEY, '0');
      }

      const btn = document.getElementById('checkUpdatesBtn') as HTMLButtonElement | null;

      if (msg.abortedByWaf) {
        if (btn) {
          btn.classList.remove('scanning');
          resetScanButtonIdleState(btn);
        }
        return;
      }

      if (hasUpdates) {
        const parts: string[] = [];
        if ((msg.count || 0) > 0) parts.push(`신규 ${msg.count}건`);
        if ((msg.recovered || 0) > 0) parts.push(`자동 복구 ${msg.recovered}건`);
        const displayStr = parts.join(' / ');

        let toastMsg = '';
        if ((msg.count || 0) > 0 && (msg.recovered || 0) > 0) {
          toastMsg = `새로운 회차가 ${msg.count}건 업데이트되고, ${msg.recovered}건의 주소가 자동 복구되었습니다.`;
        } else if ((msg.count || 0) > 0) {
          toastMsg = `새로운 회차가 ${msg.count}건 업데이트되었습니다.`;
        } else if ((msg.recovered || 0) > 0) {
          toastMsg = `${msg.recovered}건의 주소가 자동 복구되었습니다.`;
        }

        if (!isAuto || showAutoNotice) {
          showToast(toastMsg, 'success');
        }
        if (btn) {
          if (TokiStore.state.btnTimeout) clearTimeout(TokiStore.state.btnTimeout);
          btn.disabled = true;
          btn.classList.remove('scanning');
          const textSpan = btn.querySelector('.btn-text');
          const doneLabel = `완료! (${displayStr}) 🎉`;
          if (textSpan) textSpan.textContent = doneLabel;
          else btn.textContent = doneLabel;
          btn.style.background = '#00b894';
          TokiStore.state.btnTimeout = setTimeout(() => {
            const currentBtn = document.getElementById('checkUpdatesBtn') as HTMLButtonElement | null;
            if (currentBtn) resetScanButtonIdleState(currentBtn);
          }, 2000);
        }
      } else {
        if (msg.force) {
          showToast('모든 북마크가 최신 상태입니다.');
        } else if (!isAuto && !isFavoritesPage(location.pathname)) {
          showToast('백그라운드 북마크 스캔 완료 (최신상태 유지중)', 'success');
        }

        if (btn && (!isAuto || (msg.totalKeys || 0) > 0)) {
          if (TokiStore.state.btnTimeout) clearTimeout(TokiStore.state.btnTimeout);
          btn.disabled = true;
          btn.classList.remove('scanning');
          const textSpan = btn.querySelector('.btn-text');
          if (textSpan) textSpan.textContent = '모두 최신입니다 ✨';
          else btn.textContent = '모두 최신입니다 ✨';
          btn.style.background = '#0984e3';
          TokiStore.state.btnTimeout = setTimeout(() => {
            const currentBtn = document.getElementById('checkUpdatesBtn') as HTMLButtonElement | null;
            if (currentBtn) resetScanButtonIdleState(currentBtn);
          }, 3000);
        }
      }
    }
  });
}
