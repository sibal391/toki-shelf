import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { TokiStore } from '../../services/store';
import { TokiStorage } from '../../infra/gm-storage';
import { TokiPreferences } from '../../services/preferences';
import { TokiGist } from '../../services/gist-sync';
import { TokiScanner } from '../../services/scanner';
import { formatDateTime } from '../../parsers/date';
import { sanitizeHref, sanitizeImageSrc } from '../../parsers/sanitize';
import { CATEGORIES, isMobile, type Category } from '../../domain/constants';
import { DIRTY_KEY, FAV_LAST_VIEWED_KEY } from '../../domain/storage-keys';
import type { BookmarkStats, DashboardBookmarkItem } from '../../domain/bookmark';
import type { TimerHandle } from '../../domain/sync';
import {
  activeTabSignal,
  bookmarksSignal,
  filterModeSignal,
  pinClrSignal,
  pinUpSignal,
  scanUiSignal,
  searchQuerySignal,
  securityModeSignal,
  selectedGenresSignal,
  selectedStatesSignal,
  sortAscSignal,
  sortPrefSignal,
  syncSignalsFromStorage
} from '../state/ui-signals';
import { showToast } from '../common/toast';
import { showConfirm } from '../common/modal';
import { showGistSettingsModal } from '../common/gist-settings-modal';
import { showRecoveryModal } from '../recovery/recovery-modal';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const SORT_LABELS: Record<string, string> = {
  siteUpdateDesc: '최근 업데이트순',
  readDesc: '최근 열람순',
  addedDesc: '최근 등록순',
  titleAsc: '가나다순'
};

function normalizeSearchStr(str?: string): string {
  return (str || '').toLowerCase().replace(/\s+/g, '');
}

function evaluateCardFilter(
  filter: { type: 'state' | 'genre'; val: string },
  item: DashboardBookmarkItem,
  cardGenres: string[]
): boolean {
  const isCompleted = item.status === 'completed';
  const isReading = Boolean(item.lastReadEp);
  const isUnread = !isReading;

  if (filter.type === 'state') {
    if (filter.val === 'unread') return isUnread;
    if (filter.val === 'reading') return isReading;
    if (filter.val === 'ongoing') return !isCompleted;
    if (filter.val === 'completed') return isCompleted;
  }
  return cardGenres.includes(filter.val);
}

export function DashboardApp() {
  const allMarks = bookmarksSignal.value;
  const activeTab = activeTabSignal.value;
  const searchQuery = searchQuerySignal.value;
  const filterMode = filterModeSignal.value;
  const selectedStates = selectedStatesSignal.value;
  const selectedGenres = selectedGenresSignal.value;
  const currentSort = sortPrefSignal.value;
  const sortAsc = sortAscSignal.value;
  const pinUpMode = pinUpSignal.value;
  const pinClrMode = pinClrSignal.value;
  const isSecMode = securityModeSignal.value;
  const scanUi = scanUiSignal.value;

  const [genreOpen, setGenreOpen] = useState<boolean>(false);
  const [sortOpen, setSortOpen] = useState<boolean>(false);
  const [isPressingScan, setIsPressingScan] = useState<boolean>(false);

  const genreDropdownRef = useRef<HTMLDivElement>(null);
  const sortDropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pressTimerRef = useRef<TimerHandle>(null);
  const isLongPressRef = useRef<boolean>(false);
  const isPressedRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    };
  }, []);

  const lastFavViewAt = parseInt(TokiStorage.getItem(FAV_LAST_VIEWED_KEY) || '0', 10) || 0;

  const { markList, upCounts, stats, sortedGenres } = useMemo(() => {
    const upCnt: Record<Category, number> = { manhwa: 0, webtoon: 0, novel: 0 };
    const listByCat: Record<Category, DashboardBookmarkItem[]> = { manhwa: [], webtoon: [], novel: [] };
    const now = Date.now();

    for (const cat of CATEGORIES) {
      const list = Object.values(allMarks[cat] || {});
      for (const m of list) {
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
            const isOneDayOld = now - updateTime >= ONE_DAY_MS;
            item.hasNewUp = !(hasSeenUpdate && isOneDayOld);
          }
        } else {
          item.hasNewUp = false;
        }

        item.isClr = Boolean(item.latestEp && item.latestEp === item.lastReadEp && !item.hasNewUp);
        if (item.hasNewUp) {
          upCnt[cat]++;
        }
        listByCat[cat].push(item);
      }
    }

    const activeList = [...(listByCat[activeTab] || [])];
    activeList.sort((a, b) => {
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

    const genreSet = new Set<string>();
    const st: BookmarkStats = { total: activeList.length, ongoing: 0, completed: 0, unread: 0, reading: 0 };
    for (const m of activeList) {
      if (m.status === 'completed') st.completed++;
      else st.ongoing++;
      if (m.lastReadEp) st.reading++;
      else st.unread++;

      if (m.genres) {
        m.genres.split(' ').forEach((g) => {
          if (g) genreSet.add(g);
        });
      }
    }

    return {
      markList: activeList,
      upCounts: upCnt,
      stats: st,
      sortedGenres: Array.from(genreSet).sort()
    };
  }, [allMarks, activeTab, currentSort, sortAsc, pinUpMode, pinClrMode, lastFavViewAt]);

  const { visibleItems, availableGenres } = useMemo(() => {
    const queryNorm = normalizeSearchStr(searchQuery);
    const activeFilters: Array<{ type: 'state' | 'genre'; val: string }> = [
      ...selectedStates.map((s) => ({ type: 'state' as const, val: s })),
      ...selectedGenres.map((g) => ({ type: 'genre' as const, val: g }))
    ];

    const visGenres = new Set<string>(selectedGenres);
    const matched: DashboardBookmarkItem[] = [];

    for (const item of markList) {
      const cardGenres = item.genres ? item.genres.split(' ').filter(Boolean) : [];
      const matchesSearch =
        !queryNorm ||
        normalizeSearchStr(item.title).includes(queryNorm) ||
        normalizeSearchStr(item.author).includes(queryNorm);

      const matchesFilter =
        activeFilters.length === 0 ||
        (filterMode === 'AND'
          ? activeFilters.every((f) => evaluateCardFilter(f, item, cardGenres))
          : activeFilters.some((f) => evaluateCardFilter(f, item, cardGenres)));

      if (matchesSearch && matchesFilter) {
        matched.push(item);
        cardGenres.forEach((g) => visGenres.add(g));
      }
    }

    return { visibleItems: matched, availableGenres: visGenres };
  }, [markList, searchQuery, filterMode, selectedStates, selectedGenres]);

  const handleRootClick = (e: MouseEvent) => {
    const target = e.target as Node | null;
    if (!target) return;
    if (genreOpen && genreDropdownRef.current && !genreDropdownRef.current.contains(target)) {
      setGenreOpen(false);
    }
    if (sortOpen && sortDropdownRef.current && !sortDropdownRef.current.contains(target)) {
      setSortOpen(false);
    }
  };

  const handleSelectTab = (cat: Category) => {
    activeTabSignal.value = cat;
    TokiStore.state.activeTab = cat;
    TokiPreferences.setLastTab(cat);
  };

  const toggleStateFilter = (val: string) => {
    const current = selectedStatesSignal.value;
    selectedStatesSignal.value = current.includes(val)
      ? current.filter((v) => v !== val)
      : [...current, val];
  };

  const toggleGenreFilter = (val: string) => {
    const current = selectedGenresSignal.value;
    selectedGenresSignal.value = current.includes(val)
      ? current.filter((v) => v !== val)
      : [...current, val];
  };

  const resetFilters = () => {
    selectedStatesSignal.value = [];
    selectedGenresSignal.value = [];
    searchQuerySignal.value = '';
  };

  const handleSortChange = (nextSort: string) => {
    sortPrefSignal.value = nextSort;
    TokiPreferences.setSortPref(nextSort);
    setSortOpen(false);
  };

  const toggleSortDir = () => {
    const next = !sortAscSignal.value;
    sortAscSignal.value = next;
    TokiPreferences.setSortAsc(next);
  };

  const handleDeleteBookmark = async (id: string, category: Category) => {
    const confirmed = await showConfirm('북마크 삭제', '해당 작품을 로컬 북마크에서 완전히 삭제합니다.');
    if (!confirmed) return;

    const marks = TokiStore.getBookmarks();
    if (marks[category]?.[id]) {
      delete marks[category][id];
      TokiStore.saveBookmarks(marks);
      TokiStorage.setItem(DIRTY_KEY, '0');
      syncSignalsFromStorage();
      TokiGist.push();
      showToast('작품이 삭제되었습니다.');
    }
  };

  // Scan button micro-interaction (short click = smart, Shift+click or 1s hold = force)
  const startManualScan = (mode: 'force' | 'smart', label: string) => {
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    isPressedRef.current = false;
    setIsPressingScan(false);

    if (TokiStore.state.isScanning || scanUiSignal.value.phase === 'scanning') {
      showToast('이미 스캔 중입니다.', 'error');
      return;
    }
    if (mode === 'force' && navigator.vibrate) navigator.vibrate(40);

    scanUiSignal.value = { phase: 'scanning', label };
    setTimeout(async () => {
      await TokiScanner.runBackgroundScan(mode);
      if (!TokiStore.state.isScanning && scanUiSignal.value.phase === 'scanning') {
        scanUiSignal.value = { phase: 'idle', label: '스캔' };
      }
    }, 600);
  };

  const handleScanPointerDown = (e: MouseEvent | TouchEvent) => {
    if (e.type === 'mousedown' && (e as MouseEvent).button !== 0) return;
    if (TokiStore.state.isScanning || scanUiSignal.value.phase !== 'idle') return;
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    isPressedRef.current = true;
    isLongPressRef.current = false;
    setIsPressingScan(true);
    pressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      startManualScan('force', '포스 모드 실행');
    }, 1000);
  };

  const handleScanPointerCancel = () => {
    if (!isPressedRef.current) return;
    isPressedRef.current = false;
    setIsPressingScan(false);
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
  };

  const handleScanClick = (e: MouseEvent) => {
    if (isLongPressRef.current) {
      isLongPressRef.current = false;
      return;
    }
    if (e.shiftKey) {
      startManualScan('force', '포스 모드 실행');
    } else {
      startManualScan('smart', '스마트 모드 실행');
    }
  };

  const stopHostKeys = (e: Event) => {
    e.stopPropagation();
  };

  const scanBtnBg =
    scanUi.phase === 'scanning'
      ? '#b2bec3'
      : scanUi.phase === 'done-updated'
        ? '#00b894'
        : '#0984e3';

  const renderSearchBox = () => (
    <div className="toki-search-wrap">
      <span className="toki-search-icon">🔍</span>
      <input
        ref={searchInputRef}
        type="text"
        className="toki-search-input"
        placeholder="제목/작가 검색..."
        value={searchQuery}
        autocomplete="off"
        onKeyDown={(e) => {
          stopHostKeys(e);
          if (e.key === 'Enter') (e.currentTarget as HTMLElement).blur();
        }}
        onKeyUp={stopHostKeys}
        onKeyPress={stopHostKeys}
        onInput={(e) => {
          stopHostKeys(e);
          searchQuerySignal.value = (e.currentTarget as HTMLInputElement).value;
        }}
      />
      {searchQuery ? (
        <button
          type="button"
          className="toki-search-clear"
          onClick={(e) => {
            e.preventDefault();
            searchQuerySignal.value = '';
            if (!isMobile) searchInputRef.current?.focus();
          }}
        >
          ✕
        </button>
      ) : null}
    </div>
  );

  const renderFilterButtons = () => (
    <div className="toki-filter-bar">
      <button type="button" className="toki-filter-btn reset" onClick={resetFilters}>
        ↺ 초기화
      </button>
      <button
        type="button"
        className={`toki-mode-btn ${filterMode === 'OR' ? 'or-mode' : ''}`}
        onClick={() => {
          filterModeSignal.value = filterMode === 'AND' ? 'OR' : 'AND';
        }}
      >
        {filterMode} 🔄
      </button>
      <div className="toki-dropdown" ref={genreDropdownRef}>
        <button
          type="button"
          className={`toki-filter-btn ${selectedGenres.length > 0 ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            setGenreOpen((prev) => !prev);
          }}
        >
          {selectedGenres.length > 0 ? `장르 선택 (${selectedGenres.length}) ▾` : '장르 선택 ▾'}
        </button>
        <div className={`toki-dropdown-menu ${genreOpen ? 'show' : ''}`}>
          {sortedGenres
            .filter((g) => availableGenres.has(g))
            .map((g) => {
              const active = selectedGenres.includes(g);
              return (
                <div
                  key={g}
                  className={`toki-genre-item ${active ? 'active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleGenreFilter(g);
                  }}
                >
                  <span className="chk">✓</span> {g}
                </div>
              );
            })}
          {isMobile && (
            <div
              className="toki-mobile-close"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setGenreOpen(false);
              }}
            >
              선택 완료 및 닫기
            </div>
          )}
        </div>
      </div>
      {(
        [
          ['unread', '안읽음'],
          ['reading', '읽는중'],
          ['ongoing', '연재'],
          ['completed', '완결']
        ] as const
      ).map(([val, label]) => (
        <button
          key={val}
          type="button"
          className={`toki-filter-btn state-toggle ${selectedStates.includes(val) ? 'active' : ''}`}
          onClick={() => toggleStateFilter(val)}
        >
          <div className="chk" />
          {label}
        </button>
      ))}
    </div>
  );

  const renderScanButton = (extraStyle?: Record<string, string | number>) => (
    <button
      type="button"
      id="checkUpdatesBtn"
      disabled={scanUi.phase !== 'idle'}
      className={`toki-scan-btn ${isPressingScan ? 'pressing' : ''} ${scanUi.phase === 'scanning' ? 'scanning' : ''}`}
      style={{
        backgroundColor: scanBtnBg,
        color: 'white',
        border: 'none',
        borderRadius: '6px',
        fontWeight: 'bold',
        cursor: scanUi.phase === 'idle' ? 'pointer' : 'default',
        ...extraStyle
      }}
      onMouseDown={handleScanPointerDown}
      onTouchStart={handleScanPointerDown}
      onMouseUp={handleScanPointerCancel}
      onMouseLeave={handleScanPointerCancel}
      onTouchEnd={handleScanPointerCancel}
      onTouchCancel={handleScanPointerCancel}
      onClick={handleScanClick}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="scan-icon">🔄</span> <span className="btn-text">{scanUi.label}</span>
    </button>
  );

  return (
    <div
      style={{ maxWidth: isMobile ? '100%' : '1200px' }}
      onClick={handleRootClick}
      onContextMenu={(e) => {
        if (!isMobile) return;
        const target = e.target as HTMLElement | null;
        if (
          target?.closest('button') ||
          target?.closest('.toki-pin-toggle') ||
          target?.closest('.toki-btn') ||
          target?.closest('select')
        ) {
          e.preventDefault();
        }
      }}
    >
      <div className="toki-stats-grid">
        <div className="toki-stat-item total">
          <span className="label">📚 전체</span>
          <span className="value">{stats.total}</span>
        </div>
        <div className="toki-stat-item ongoing">
          <span className="label">▶ 연재중</span>
          <span className="value" style={{ color: '#0984e3' }}>
            {stats.ongoing}
          </span>
        </div>
        <div className="toki-stat-item completed">
          <span className="label">🏁 완결</span>
          <span className="value" style={{ color: '#e1b12c' }}>
            {stats.completed}
          </span>
        </div>
        <div className="toki-stat-item reading">
          <span className="label">📖 읽는중</span>
          <span className="value" style={{ color: '#00b894' }}>
            {stats.reading}
          </span>
        </div>
        <div className="toki-stat-item unread">
          <span className="label">📦 안읽음</span>
          <span className="value" style={{ color: '#ff7675' }}>
            {stats.unread}
          </span>
        </div>
      </div>

      <div className="toki-category-tabs">
        {(
          [
            ['manhwa', '🌸 만화'],
            ['webtoon', '⚡ 웹툰'],
            ['novel', '✍️ 소설']
          ] as const
        ).map(([cat, label]) => (
          <button
            key={cat}
            type="button"
            className={`toki-tab-btn ${activeTab === cat ? 'active' : ''}`}
            onClick={() => handleSelectTab(cat)}
          >
            {label}{' '}
            {upCounts[cat] > 0 ? <span className="tab-badge has-up">{upCounts[cat]}</span> : null}
          </button>
        ))}
      </div>

      {isMobile ? (
        <div className="toki-control-bar" style={{ marginBottom: '10px' }}>
          {renderSearchBox()}
          {renderFilterButtons()}
          <div className="toki-sort-row">
            <div className="toki-sort-main">
              <select
                className="toki-sort-select"
                value={currentSort}
                onChange={(e) => handleSortChange((e.currentTarget as HTMLSelectElement).value)}
              >
                <option value="siteUpdateDesc">최근 업데이트순</option>
                <option value="readDesc">최근 열람순</option>
                <option value="addedDesc">최근 등록순</option>
                <option value="titleAsc">가나다순</option>
              </select>
              <button type="button" className="toki-btn toki-sort-dir-btn" onClick={toggleSortDir}>
                {sortAsc ? '🔼 오름차순' : '🔽 내림차순'}
              </button>
            </div>
            <div className="toki-pin-group">
              <label className="toki-pin-toggle">
                <input
                  type="checkbox"
                  checked={pinUpMode}
                  onChange={(e) => {
                    const checked = (e.currentTarget as HTMLInputElement).checked;
                    pinUpSignal.value = checked;
                    TokiPreferences.setPinUp(checked);
                  }}
                />{' '}
                📌 UP 고정
              </label>
              <label className="toki-pin-toggle clr-pin">
                <input
                  type="checkbox"
                  checked={pinClrMode}
                  onChange={(e) => {
                    const checked = (e.currentTarget as HTMLInputElement).checked;
                    pinClrSignal.value = checked;
                    TokiPreferences.setPinClr(checked);
                  }}
                />{' '}
                ⬇️ CLR 고정
              </label>
            </div>
          </div>
          <div className="toki-sync-group">
            <div className="toki-action-row">
              <button
                type="button"
                style={{ background: isSecMode ? '#d35400' : '#4b6584' }}
                onClick={() => showGistSettingsModal()}
              >
                {isSecMode ? '🔒 보안 · 텍스트 동기화' : '☁️ 동기화 · 백업'}
              </button>
              {renderScanButton()}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="toki-control-bar" style={{ marginBottom: '10px' }}>
            {renderFilterButtons()}
            <div style={{ flexGrow: 1 }} />
            {renderSearchBox()}
          </div>
          <div className="toki-control-bar" style={{ marginTop: 0 }}>
            <div className="toki-dropdown" ref={sortDropdownRef}>
              <button
                type="button"
                className="toki-filter-btn"
                style={{ minWidth: '140px', justifyContent: 'space-between' }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSortOpen((prev) => !prev);
                }}
              >
                {SORT_LABELS[currentSort] || '최근 업데이트순'} ▾
              </button>
              <div
                className={`toki-dropdown-menu ${sortOpen ? 'show' : ''}`}
                style={{ width: '160px', gridTemplateColumns: '1fr' }}
              >
                {Object.entries(SORT_LABELS).map(([val, label]) => (
                  <div
                    key={val}
                    className={`toki-sort-item ${currentSort === val ? 'active' : ''}`}
                    onClick={() => handleSortChange(val)}
                  >
                    {label}
                  </div>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="toki-btn"
              style={{
                padding: '6px 10px',
                fontSize: '12px',
                background: 'var(--toki-bg)',
                border: '1px solid var(--toki-filter-border)',
                color: 'var(--toki-text)',
                margin: '0 5px'
              }}
              onClick={toggleSortDir}
            >
              {sortAsc ? '🔼 오름차순' : '🔽 내림차순'}
            </button>
            <label className="toki-pin-toggle" style={{ marginRight: '5px' }}>
              <input
                type="checkbox"
                checked={pinUpMode}
                onChange={(e) => {
                  const checked = (e.currentTarget as HTMLInputElement).checked;
                  pinUpSignal.value = checked;
                  TokiPreferences.setPinUp(checked);
                }}
              />{' '}
              📌 UP 고정
            </label>
            <label className="toki-pin-toggle clr-pin">
              <input
                type="checkbox"
                checked={pinClrMode}
                onChange={(e) => {
                  const checked = (e.currentTarget as HTMLInputElement).checked;
                  pinClrSignal.value = checked;
                  TokiPreferences.setPinClr(checked);
                }}
              />{' '}
              ⬇️ CLR 고정
            </label>
            <div style={{ flexGrow: 1 }} />
            <div className="toki-sync-group" style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                style={{
                  padding: '8px 14px',
                  background: isSecMode ? '#d35400' : '#4b6584',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  fontSize: '12.5px'
                }}
                onClick={() => showGistSettingsModal()}
              >
                {isSecMode ? '🔒 보안 · 텍스트 동기화' : '☁️ 동기화 · 백업'}
              </button>
              {renderScanButton({ padding: '8px 16px' })}
            </div>
          </div>
        </>
      )}

      <div style={{ minHeight: '85vh' }}>
        {markList.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '80px 0',
              background: 'var(--toki-empty-bg)',
              borderRadius: '12px',
              border: '1px dashed var(--toki-border-dashed)'
            }}
          >
            <div style={{ fontSize: '50px', marginBottom: '15px', opacity: 0.5 }}>📁</div>
            <div style={{ fontSize: '18px', fontWeight: 'bold', color: 'var(--toki-text-sub)' }}>
              표시할 북마크가 비어있습니다.
            </div>
          </div>
        ) : visibleItems.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '80px 0',
              background: 'var(--toki-empty-bg)',
              borderRadius: '12px',
              border: '1px dashed var(--toki-border-dashed)'
            }}
          >
            <div style={{ fontSize: '50px', marginBottom: '15px', opacity: 0.5 }}>🔍</div>
            <div style={{ fontSize: '18px', fontWeight: 'bold', color: 'var(--toki-text-sub)' }}>
              검색 결과가 없습니다.
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {visibleItems.map((m) => (
              <BookmarkCard
                key={`${m.category}:${m.id}`}
                item={m}
                onDelete={() => void handleDeleteBookmark(m.id, m.category)}
                onRecover={() => showRecoveryModal(m.id, m.category)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function BookmarkCard(props: {
  item: DashboardBookmarkItem;
  onDelete: () => void;
  onRecover: () => void;
}) {
  const m = props.item;
  const isMissing = m.isMissing === true;
  const safeUrl = sanitizeHref(m.url);
  const safeFirstUrl = sanitizeHref(m.firstEpLink || m.url);
  const safeLastReadUrl = sanitizeHref(m.lastReadEpLink || m.url);
  const safeNextUrl = sanitizeHref(m.nextEpLink || m.url);
  const safeThumb = sanitizeImageSrc(m.thumb);

  const displayTime = m.exactUpdatedAt || m.parsedUpdatedAt;
  const siteDateText = displayTime ? `(${formatDateTime(displayTime)})` : '';
  const readDateText = m.lastReadAt ? `(${formatDateTime(m.lastReadAt)})` : '';

  const cardStateClass = isMissing
    ? 'is-missing'
    : m.hasNewUp
      ? 'has-up'
      : m.isClr
        ? 'is-clr'
        : '';

  return (
    <div className={`toki-card ${cardStateClass}`}>
      <a
        className="toki-card-top"
        href={isMissing ? '#' : safeUrl}
        onClick={(e) => {
          if (isMissing) e.preventDefault();
        }}
      >
        <div className="toki-thumb">
          {safeThumb ? <img src={safeThumb} alt="thumb" loading="lazy" /> : null}
        </div>
        <div className="toki-info">
          <div className="toki-title">
            <span
              style={{
                fontSize: '10px',
                background: m.status === 'completed' ? '#e1b12c' : '#0984e3',
                color: 'white',
                borderRadius: '4px',
                padding: '0 5px',
                height: '18px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                lineHeight: 1,
                flexShrink: 0
              }}
            >
              {m.status === 'completed' ? '완결' : '연재'}
            </span>
            <span className="title-text" style={{ wordBreak: 'keep-all' }}>
              {m.title}
            </span>
            {isMissing ? (
              <span className="toki-missing-badge">주소 끊김</span>
            ) : m.hasNewUp ? (
              <span className="toki-up-badge">UP</span>
            ) : m.isClr ? (
              <span className="toki-clr-badge">CLR</span>
            ) : null}
          </div>

          {m.genres ? <div className="toki-genre">{m.genres}</div> : null}
          {m.paidEps && m.paidEps.length > 0 ? (
            <div className="toki-genre" style={{ color: '#ff7675', fontWeight: 'bold', marginTop: '2px' }}>
              [🔒 유료 대기: {m.paidEps.length}개]
            </div>
          ) : null}
          {m.author ? <div className="toki-author">✍️ {m.author}</div> : null}

          <div className="toki-meta-box">
            <div className="toki-meta-row">
              📡 업데이트:{' '}
              <strong style={{ color: '#ff4757', marginLeft: '5px' }}>{m.latestEp || '없음'}</strong>{' '}
              <span className="toki-date-sub">{siteDateText}</span>
            </div>
            <div className="toki-meta-row">
              👀 마지막 열람:{' '}
              <strong style={{ color: '#00b894', marginLeft: '5px' }}>{m.lastReadEp || '기록없음'}</strong>{' '}
              <span className="toki-date-sub">{readDateText}</span>
            </div>
          </div>
        </div>
      </a>

      <div className="toki-actions">
        {isMissing ? (
          <button
            type="button"
            className="toki-btn toki-btn-main"
            style={{ background: '#ff4757', color: 'white', border: 'none', width: '100%' }}
            onClick={props.onRecover}
          >
            🔍 새 주소로 데이터 승계
          </button>
        ) : !m.lastReadEpLink && !m.lastReadEp ? (
          <a
            href={safeFirstUrl}
            className="toki-btn toki-btn-main"
            style={{ background: '#00b894', color: 'white' }}
          >
            첫화부터 보기
          </a>
        ) : m.isClr ? (
          <>
            <a
              href={safeLastReadUrl}
              className="toki-btn toki-btn-main"
              style={{ background: '#0984e3', color: 'white' }}
            >
              이어보기 ({m.lastReadEp})
            </a>
            <a
              href="#"
              className="toki-btn toki-btn-sub"
              style={{ background: 'var(--toki-done-bg)', color: 'var(--toki-done-text)', cursor: 'default' }}
              onClick={(e) => e.preventDefault()}
            >
              정주행 완료
            </a>
          </>
        ) : m.nextEpLink === '#disabled' ? (
          <>
            <a
              href={safeLastReadUrl}
              className="toki-btn toki-btn-main"
              style={{ background: '#0984e3', color: 'white' }}
            >
              이어보기 ({m.lastReadEp})
            </a>
            <a
              href="#"
              className="toki-btn toki-btn-sub"
              style={{ background: 'var(--toki-done-bg)', color: 'var(--toki-done-text)', cursor: 'not-allowed' }}
              onClick={(e) => e.preventDefault()}
            >
              {m.nextEp === '다음화' ? '다음화 점검 중' : `다음화 점검 중 (${m.nextEp})`}
            </a>
          </>
        ) : (
          <>
            <a
              href={safeLastReadUrl}
              className="toki-btn toki-btn-main"
              style={{ background: '#0984e3', color: 'white' }}
            >
              이어보기 ({m.lastReadEp})
            </a>
            <a
              href={safeNextUrl}
              className="toki-btn toki-btn-sub"
              style={{ background: '#ff4757', color: 'white' }}
            >
              {m.nextEp
                ? m.nextEp === '다음화'
                  ? '다음화 보기'
                  : `다음화 보기 (${m.nextEp})`
                : '다음화 보기'}
            </a>
          </>
        )}

        <a
          href="#"
          className="toki-btn toki-btn-del"
          onClick={(e) => {
            e.preventDefault();
            props.onDelete();
          }}
        >
          삭제
        </a>
      </div>
    </div>
  );
}
