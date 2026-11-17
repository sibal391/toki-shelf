import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { TokiStore } from '../../services/store';
import { TokiStorage } from '../../infra/gm-storage';
import { TokiPreferences, type DashboardViewMode } from '../../services/preferences';
import { TokiGist } from '../../services/gist-sync';
import { TokiScanner } from '../../services/scanner';
import { formatDateTime } from '../../parsers/date';
import { sanitizeHref, sanitizeImageSrc } from '../../parsers/sanitize';
import { CATEGORIES, type Category } from '../../domain/constants';
import { DIRTY_KEY, FAV_LAST_VIEWED_KEY } from '../../domain/storage-keys';
import type { BookmarkStats, DashboardBookmarkItem } from '../../domain/bookmark';
import type { TimerHandle } from '../../domain/sync';
import {
  activeTabSignal,
  bookmarksSignal,
  compactViewportSignal,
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
  syncEnabledSignal,
  syncSignalsFromStorage,
  viewModeSignal
} from '../state/ui-signals';
import {
  IconArrowDown,
  IconArrowUp,
  IconBookOpen,
  IconCheck,
  IconChevronDown,
  IconCloud,
  IconFeather,
  IconFilter,
  IconFolder,
  IconGrid,
  IconList,
  IconLock,
  IconPin,
  IconPlay,
  IconRefresh,
  IconRotateCcw,
  IconSearch,
  IconShield,
  IconTrash,
  IconX,
  IconZap
} from '../common/Icons';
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

interface ExtendedStats extends BookmarkStats {
  up: number;
}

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
    if (filter.val === 'up') return Boolean(item.hasNewUp);
    if (filter.val === 'unread') return isUnread;
    if (filter.val === 'reading') return isReading;
    if (filter.val === 'ongoing') return !isCompleted;
    if (filter.val === 'completed') return isCompleted;
  }
  return cardGenres.includes(filter.val);
}

export function DashboardApp() {
  const allMarks = bookmarksSignal.value;
  const isCompact = compactViewportSignal.value;
  const activeTab = activeTabSignal.value;
  const viewMode = viewModeSignal.value;
  const searchQuery = searchQuerySignal.value;
  const filterMode = filterModeSignal.value;
  const selectedStates = selectedStatesSignal.value;
  const selectedGenres = selectedGenresSignal.value;
  const currentSort = sortPrefSignal.value;
  const sortAsc = sortAscSignal.value;
  const pinUpMode = pinUpSignal.value;
  const pinClrMode = pinClrSignal.value;
  const isSecMode = securityModeSignal.value;
  const isSyncEnabled = syncEnabledSignal.value;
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

  useEffect(() => {
    if (!genreOpen && !sortOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGenreOpen(false);
        setSortOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [genreOpen, sortOpen]);

  const lastFavViewAt = parseInt(TokiStorage.getItem(FAV_LAST_VIEWED_KEY) || '0', 10) || 0;

  const { markList, totalByCat, upCounts, stats, sortedGenres } = useMemo(() => {
    const upCnt: Record<Category, number> = { manhwa: 0, webtoon: 0, novel: 0 };
    const totCnt: Record<Category, number> = { manhwa: 0, webtoon: 0, novel: 0 };
    const listByCat: Record<Category, DashboardBookmarkItem[]> = { manhwa: [], webtoon: [], novel: [] };
    const now = Date.now();

    for (const cat of CATEGORIES) {
      const list = Object.values(allMarks[cat] || {});
      totCnt[cat] = list.length;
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
    const st: ExtendedStats = {
      total: activeList.length,
      up: 0,
      ongoing: 0,
      completed: 0,
      unread: 0,
      reading: 0
    };
    for (const m of activeList) {
      if (m.hasNewUp) st.up++;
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
      totalByCat: totCnt,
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

  const hasActiveFilter =
    selectedStates.length > 0 || selectedGenres.length > 0 || searchQuery.trim().length > 0;

  const handleRootClick = (e: MouseEvent) => {
    const target = e.target as Node | null;
    if (!target) return;
    if (!isCompact && genreOpen && genreDropdownRef.current && !genreDropdownRef.current.contains(target)) {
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

  const handleSetViewMode = (mode: DashboardViewMode) => {
    viewModeSignal.value = mode;
    TokiPreferences.setViewMode(mode);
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

  const togglePinUp = () => {
    const next = !pinUpSignal.value;
    pinUpSignal.value = next;
    TokiPreferences.setPinUp(next);
  };

  const togglePinClr = () => {
    const next = !pinClrSignal.value;
    pinClrSignal.value = next;
    TokiPreferences.setPinClr(next);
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
    }, 450);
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
      startManualScan('force', '전체 강제 스캔 중...');
    }, 950);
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
      startManualScan('force', '전체 강제 스캔 중...');
    } else {
      startManualScan('smart', '스마트 스캔 중...');
    }
  };

  const stopHostKeys = (e: Event) => {
    e.stopPropagation();
  };

  const scanProgressPct =
    scanUi.phase === 'scanning' && scanUi.total && scanUi.total > 0
      ? Math.min(100, Math.max(4, Math.round(((scanUi.current || 0) / scanUi.total) * 100)))
      : 0;

  const renderSearchBox = () => (
    <div className="toki-search-wrap">
      <span className="toki-search-icon">
        <IconSearch size={14} />
      </span>
      <input
        ref={searchInputRef}
        type="text"
        className="toki-search-input"
        placeholder="제목 · 작가 검색..."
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
          aria-label="검색어 지우기"
          onClick={(e) => {
            e.preventDefault();
            searchQuerySignal.value = '';
            if (!isCompact) searchInputRef.current?.focus();
          }}
        >
          <IconX size={11} />
        </button>
      ) : null}
    </div>
  );

  const renderStatFilterChips = () => (
    <div className="toki-stat-chips" role="group" aria-label="상태 필터 및 통계">
      <button
        type="button"
        className={`toki-stat-chip ${!hasActiveFilter ? 'active' : ''}`}
        onClick={resetFilters}
      >
        <span>전체</span>
        <span className="chip-num">{stats.total}</span>
      </button>
      {(
        [
          ['up', 'UP 신작', stats.up, 'chip-up'],
          ['reading', '읽는중', stats.reading, 'chip-reading'],
          ['unread', '안읽음', stats.unread, 'chip-unread'],
          ['ongoing', '연재', stats.ongoing, 'chip-ongoing'],
          ['completed', '완결', stats.completed, 'chip-completed']
        ] as const
      ).map(([val, label, count, colorClass]) => {
        const active = selectedStates.includes(val);
        return (
          <button
            key={val}
            type="button"
            className={`toki-stat-chip state-toggle ${colorClass} ${active ? 'active' : ''}`}
            aria-pressed={active}
            onClick={() => toggleStateFilter(val)}
          >
            <span>{label}</span>
            <span className="chip-num">{count}</span>
          </button>
        );
      })}
    </div>
  );

  const renderScanControl = () => {
    const scanPhaseClass =
      scanUi.phase === 'scanning'
        ? 'scanning'
        : scanUi.phase === 'done-updated'
          ? 'done-updated'
          : '';

    return (
      <div className="toki-scan-split">
        <button
          type="button"
          id="checkUpdatesBtn"
          disabled={scanUi.phase !== 'idle'}
          className={`toki-scan-btn ${isPressingScan ? 'pressing' : ''} ${scanPhaseClass}`}
          title="클릭: 스마트 스캔 · 길게 누르기 또는 우측 번개: 전체 강제 스캔"
          onMouseDown={handleScanPointerDown}
          onTouchStart={handleScanPointerDown}
          onMouseUp={handleScanPointerCancel}
          onMouseLeave={handleScanPointerCancel}
          onTouchEnd={handleScanPointerCancel}
          onTouchCancel={handleScanPointerCancel}
          onClick={handleScanClick}
          onContextMenu={(e) => e.preventDefault()}
        >
          <span className="scan-icon">
            <IconRefresh size={14} />
          </span>
          <span className="btn-text">{scanUi.label}</span>
        </button>
        <button
          type="button"
          className="toki-scan-force-btn"
          disabled={scanUi.phase !== 'idle'}
          title="전체 강제 스캔 (모든 북마크 재검사)"
          aria-label="전체 강제 스캔"
          onClick={(e) => {
            e.stopPropagation();
            startManualScan('force', '전체 강제 스캔 중...');
          }}
        >
          <IconZap size={13} />
        </button>
        {scanUi.phase === 'scanning' && scanProgressPct > 0 ? (
          <div className="toki-scan-progress-track">
            <div className="toki-scan-progress-fill" style={{ width: `${scanProgressPct}%` }} />
          </div>
        ) : null}
      </div>
    );
  };

  const visibleGenreList = sortedGenres.filter((g) => availableGenres.has(g));

  return (
    <div
      className="toki-dashboard-shell"
      onClick={handleRootClick}
      onContextMenu={(e) => {
        if (!isCompact) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('button') || target?.closest('.toki-btn') || target?.closest('select')) {
          e.preventDefault();
        }
      }}
    >
      {/* Row 1: Category Segmented Control + Sync & Scan Actions */}
      <div className="toki-top-bar">
        <div className="toki-category-tabs" role="tablist">
          {(
            [
              ['manhwa', '만화', <IconBookOpen size={15} className="toki-tab-icon" />],
              ['webtoon', '웹툰', <IconZap size={14} className="toki-tab-icon" />],
              ['novel', '소설', <IconFeather size={14} className="toki-tab-icon" />]
            ] as const
          ).map(([cat, label, icon]) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={activeTab === cat}
              className={`toki-tab-btn ${activeTab === cat ? 'active' : ''}`}
              onClick={() => handleSelectTab(cat)}
            >
              {icon}
              <span>{label}</span>
              <span className="tab-count">{totalByCat[cat]}</span>
              {upCounts[cat] > 0 ? <span className="tab-badge has-up">+{upCounts[cat]}</span> : null}
            </button>
          ))}
        </div>

        <div className="toki-utility-group">
          <button
            type="button"
            className={`toki-util-btn ${isSecMode ? 'sec-mode' : ''}`}
            onClick={() => showGistSettingsModal()}
          >
            {isSecMode ? <IconShield size={15} /> : <IconCloud size={15} />}
            <span>{isSecMode ? '보안 브릿지' : '동기화 · 백업'}</span>
            <span
              className={`toki-status-dot ${isSecMode ? 'sec' : isSyncEnabled ? 'online' : ''}`}
              title={
                isSecMode
                  ? '보안 시설 모드 (외부 통신 차단)'
                  : isSyncEnabled
                    ? 'GitHub Gist 동기화 연결됨'
                    : '로컬 저장 전용'
              }
            />
          </button>
          {renderScanControl()}
        </div>
      </div>

      {/* Row 2: Unified Interactive Filter & Sort Toolbar */}
      <div className="toki-toolbar-card">
        {isCompact ? (
          <>
            {renderSearchBox()}
            {renderStatFilterChips()}
            <div className="toki-mobile-controls-grid">
              <div className="toki-mobile-ctrl-row">
                <button
                  type="button"
                  className={`toki-ctrl-btn toki-mobile-genre-btn ${selectedGenres.length > 0 ? 'active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setGenreOpen(true);
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
                    <IconFilter size={13} />
                    <span>{selectedGenres.length > 0 ? `장르 (${selectedGenres.length})` : '장르 선택'}</span>
                  </span>
                  <IconChevronDown size={13} />
                </button>

                <select
                  className="toki-sort-native"
                  value={currentSort}
                  aria-label="정렬 기준"
                  onChange={(e) => handleSortChange((e.currentTarget as HTMLSelectElement).value)}
                >
                  <option value="siteUpdateDesc">최근 업데이트순</option>
                  <option value="readDesc">최근 열람순</option>
                  <option value="addedDesc">최근 등록순</option>
                  <option value="titleAsc">가나다순</option>
                </select>

                <button
                  type="button"
                  className="toki-ctrl-btn"
                  style={{ width: '38px', padding: 0, flexShrink: 0 }}
                  title={sortAsc ? '오름차순 정렬 중' : '내림차순 정렬 중'}
                  aria-label={sortAsc ? '오름차순' : '내림차순'}
                  onClick={toggleSortDir}
                >
                  {sortAsc ? <IconArrowUp size={15} /> : <IconArrowDown size={15} />}
                </button>
              </div>

              <div className="toki-mobile-pin-row">
                <button
                  type="button"
                  className={`toki-ctrl-btn pin-up ${pinUpMode ? 'active' : ''}`}
                  aria-pressed={pinUpMode}
                  onClick={togglePinUp}
                >
                  <IconPin size={13} />
                  <span>UP 상단</span>
                </button>
                <button
                  type="button"
                  className={`toki-ctrl-btn pin-clr ${pinClrMode ? 'active' : ''}`}
                  aria-pressed={pinClrMode}
                  onClick={togglePinClr}
                >
                  <IconCheck size={13} />
                  <span>완독 하단</span>
                </button>
                {selectedStates.length + selectedGenres.length >= 2 ? (
                  <button
                    type="button"
                    className={`toki-ctrl-btn mode-toggle ${filterMode === 'OR' ? 'or-mode' : ''}`}
                    style={{ flex: '0 0 auto', padding: '0 10px' }}
                    onClick={() => {
                      filterModeSignal.value = filterMode === 'AND' ? 'OR' : 'AND';
                    }}
                  >
                    <span>{filterMode}</span>
                  </button>
                ) : null}
                {hasActiveFilter ? (
                  <button
                    type="button"
                    className="toki-ctrl-btn reset-btn"
                    style={{ flex: '0 0 auto', padding: '0 10px' }}
                    onClick={resetFilters}
                  >
                    <IconRotateCcw size={13} />
                    <span>초기화</span>
                  </button>
                ) : null}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="toki-toolbar-tier">
              {renderStatFilterChips()}
              {renderSearchBox()}
            </div>
            <div className="toki-toolbar-divider" />
            <div className="toki-toolbar-tier">
              <div className="toki-refine-left">
                <div className="toki-dropdown" ref={genreDropdownRef}>
                  <button
                    type="button"
                    className={`toki-ctrl-btn ${selectedGenres.length > 0 ? 'active' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setGenreOpen((prev) => !prev);
                    }}
                  >
                    <IconFilter size={13} />
                    <span>
                      {selectedGenres.length > 0 ? `장르 선택 (${selectedGenres.length})` : '장르 선택'}
                    </span>
                    <IconChevronDown size={13} />
                  </button>
                  <div className={`toki-dropdown-menu toki-genre-popover ${genreOpen ? 'show' : ''}`}>
                    {visibleGenreList.length === 0 ? (
                      <div
                        style={{
                          gridColumn: '1 / -1',
                          textAlign: 'center',
                          padding: '18px 8px',
                          fontSize: '12.5px',
                          color: 'var(--toki-text-muted)'
                        }}
                      >
                        선택 가능한 장르 태그가 없습니다.
                      </div>
                    ) : (
                      visibleGenreList.map((g) => {
                        const active = selectedGenres.includes(g);
                        return (
                          <button
                            key={g}
                            type="button"
                            className={`toki-genre-item ${active ? 'active' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleGenreFilter(g);
                            }}
                          >
                            {active ? <IconCheck size={12} /> : null}
                            <span>{g}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className={`toki-ctrl-btn mode-toggle ${filterMode === 'OR' ? 'or-mode' : ''}`}
                  title={
                    filterMode === 'AND'
                      ? '현재 교집합(AND): 선택한 조건을 모두 만족하는 작품만 표시'
                      : '현재 합집합(OR): 선택한 조건 중 하나라도 만족하면 표시'
                  }
                  onClick={() => {
                    filterModeSignal.value = filterMode === 'AND' ? 'OR' : 'AND';
                  }}
                >
                  <span>{filterMode === 'AND' ? 'AND 교집합' : 'OR 합집합'}</span>
                </button>

                {hasActiveFilter ? (
                  <>
                    <button type="button" className="toki-ctrl-btn reset-btn" onClick={resetFilters}>
                      <IconRotateCcw size={13} />
                      <span>필터 초기화</span>
                    </button>
                    <span className="toki-result-summary">
                      {visibleItems.length} / {stats.total}건
                    </span>
                  </>
                ) : null}
              </div>

              <div className="toki-refine-right">
                <div className="toki-dropdown" ref={sortDropdownRef}>
                  <button
                    type="button"
                    className="toki-ctrl-btn toki-select-trigger"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSortOpen((prev) => !prev);
                    }}
                  >
                    <span>{SORT_LABELS[currentSort] || '최근 업데이트순'}</span>
                    <IconChevronDown size={13} />
                  </button>
                  <div className={`toki-dropdown-menu toki-sort-popover ${sortOpen ? 'show' : ''}`}>
                    {Object.entries(SORT_LABELS).map(([val, label]) => (
                      <div
                        key={val}
                        className={`toki-sort-item ${currentSort === val ? 'active' : ''}`}
                        onClick={() => handleSortChange(val)}
                      >
                        <span>{label}</span>
                        {currentSort === val ? <IconCheck size={13} /> : null}
                      </div>
                    ))}
                  </div>
                </div>

                <button type="button" className="toki-ctrl-btn" onClick={toggleSortDir}>
                  {sortAsc ? <IconArrowUp size={13} /> : <IconArrowDown size={13} />}
                  <span>{sortAsc ? '오름차순' : '내림차순'}</span>
                </button>

                <button
                  type="button"
                  className={`toki-ctrl-btn pin-up ${pinUpMode ? 'active' : ''}`}
                  aria-pressed={pinUpMode}
                  title="새 회차(UP)가 있는 작품을 목록 최상단에 고정"
                  onClick={togglePinUp}
                >
                  <IconPin size={13} />
                  <span>UP 상단</span>
                </button>

                <button
                  type="button"
                  className={`toki-ctrl-btn pin-clr ${pinClrMode ? 'active' : ''}`}
                  aria-pressed={pinClrMode}
                  title="최신화까지 모두 읽은(완독) 작품을 목록 하단으로 이동"
                  onClick={togglePinClr}
                >
                  <IconCheck size={13} />
                  <span>완독 하단</span>
                </button>

                <div className="toki-view-switch" role="group" aria-label="카드 보기 방식">
                  <button
                    type="button"
                    className={`toki-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                    title="2열 카드 그리드 보기"
                    onClick={() => handleSetViewMode('grid')}
                  >
                    <IconGrid size={13} />
                    <span>2열</span>
                  </button>
                  <button
                    type="button"
                    className={`toki-view-btn ${viewMode === 'list' ? 'active' : ''}`}
                    title="1열 컴팩트 리스트 보기"
                    onClick={() => handleSetViewMode('list')}
                  >
                    <IconList size={13} />
                    <span>1열</span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Mobile Genre Bottom Sheet */}
      {isCompact && genreOpen ? (
        <div
          className="toki-genre-sheet-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGenreOpen(false);
          }}
        >
          <div className="toki-genre-sheet">
            <div className="toki-sheet-handle" />
            <div className="toki-modal-head-row" style={{ marginBottom: 0 }}>
              <span style={{ fontSize: '16px', fontWeight: 800, color: 'var(--toki-text)' }}>
                장르 필터 {selectedGenres.length > 0 ? `(${selectedGenres.length}개 선택됨)` : ''}
              </span>
              <button
                type="button"
                className="toki-icon-close-btn"
                aria-label="닫기"
                onClick={() => setGenreOpen(false)}
              >
                <IconX size={15} />
              </button>
            </div>
            <div className="toki-genre-sheet-grid">
              {visibleGenreList.map((g) => {
                const active = selectedGenres.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    className={`toki-genre-item ${active ? 'active' : ''}`}
                    onClick={() => toggleGenreFilter(g)}
                  >
                    {active ? <IconCheck size={12} /> : null}
                    <span>{g}</span>
                  </button>
                );
              })}
            </div>
            <div className="toki-modal-btns">
              {selectedGenres.length > 0 ? (
                <button
                  type="button"
                  className="toki-modal-btn cancel"
                  onClick={() => {
                    selectedGenresSignal.value = [];
                  }}
                >
                  장르 초기화
                </button>
              ) : null}
              <button
                type="button"
                className="toki-modal-btn primary"
                onClick={() => setGenreOpen(false)}
              >
                적용 완료 ({visibleItems.length}건)
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Row 3: Bookmark Cards */}
      <div style={{ minHeight: '65vh' }}>
        {markList.length === 0 ? (
          <div className="toki-empty-box">
            <div className="toki-empty-icon">
              <IconFolder size={24} />
            </div>
            <div className="toki-empty-title">저장된 북마크가 없습니다</div>
            <div className="toki-empty-sub">
              작품 상세 페이지에서 북마크 추가 버튼을 누르면 이곳에서 새 회차를 자동 추적합니다.
            </div>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="toki-empty-box">
            <div className="toki-empty-icon">
              <IconSearch size={24} />
            </div>
            <div className="toki-empty-title">조건에 맞는 작품이 없습니다</div>
            <div className="toki-empty-sub">검색어나 선택한 상태·장르 필터를 조정해 보세요.</div>
            <button type="button" className="toki-ctrl-btn reset-btn" onClick={resetFilters}>
              <IconRotateCcw size={13} />
              <span>필터 초기화</span>
            </button>
          </div>
        ) : (
          <div className={`toki-card-grid ${!isCompact && viewMode === 'grid' ? 'mode-grid' : 'mode-list'}`}>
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
  const siteDateText = displayTime ? formatDateTime(displayTime) : '';
  const readDateText = m.lastReadAt ? formatDateTime(m.lastReadAt) : '';

  const cardStateClass = isMissing
    ? 'is-missing'
    : m.hasNewUp
      ? 'has-up'
      : m.isClr
        ? 'is-clr'
        : '';

  return (
    <div className={`toki-card ${cardStateClass}`}>
      <div className="toki-card-head">
        <a
          className="toki-card-top"
          href={isMissing ? '#' : safeUrl}
          onClick={(e) => {
            if (isMissing) e.preventDefault();
          }}
        >
          <div className="toki-thumb">
            {safeThumb ? (
              <img src={safeThumb} alt="" loading="lazy" />
            ) : (
              <IconBookOpen size={22} />
            )}
          </div>
          <div className="toki-info">
            <div className="toki-title-row">
              <span
                className={`toki-badge ${m.status === 'completed' ? 'status-completed' : 'status-ongoing'}`}
              >
                {m.status === 'completed' ? '완결' : '연재'}
              </span>
              {isMissing ? (
                <span className="toki-missing-badge">주소 끊김</span>
              ) : m.hasNewUp ? (
                <span className="toki-up-badge">UP</span>
              ) : m.isClr ? (
                <span className="toki-clr-badge">완독</span>
              ) : null}
              {m.paidEps && m.paidEps.length > 0 ? (
                <span className="toki-paid-pill">
                  <IconLock size={11} />
                  <span>유료 {m.paidEps.length}</span>
                </span>
              ) : null}
            </div>

            <div className="toki-title">
              <span className="title-text">{m.title}</span>
            </div>

            {m.author || m.genres ? (
              <div className="toki-submeta-row">
                {m.author ? <span className="toki-author">{m.author}</span> : null}
                {m.author && m.genres ? <span style={{ color: 'var(--toki-border-strong)' }}>·</span> : null}
                {m.genres ? <span className="toki-genre">{m.genres}</span> : null}
              </div>
            ) : null}

            <div className="toki-meta-box">
              <div className="toki-meta-row">
                <span className="toki-meta-label">최신</span>
                <strong className="toki-ep-latest">{m.latestEp || '없음'}</strong>
                {siteDateText ? <span className="toki-date-sub">{siteDateText}</span> : null}
              </div>
              <div className="toki-meta-row">
                <span className="toki-meta-label">열람</span>
                <strong className="toki-ep-read">{m.lastReadEp || '기록없음'}</strong>
                {readDateText ? <span className="toki-date-sub">{readDateText}</span> : null}
              </div>
            </div>
          </div>
        </a>

        <button
          type="button"
          className="toki-card-del-btn"
          title="북마크 삭제"
          aria-label="북마크 삭제"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            props.onDelete();
          }}
        >
          <IconTrash size={15} />
        </button>
      </div>

      <div className="toki-actions">
        {isMissing ? (
          <button
            type="button"
            className="toki-btn toki-btn-primary"
            style={{ flex: 1 }}
            onClick={props.onRecover}
          >
            <IconSearch size={14} />
            <span className="btn-label">새 주소로 데이터 승계</span>
          </button>
        ) : !m.lastReadEpLink && !m.lastReadEp ? (
          <a href={safeFirstUrl} className="toki-btn toki-btn-start">
            <IconPlay size={12} />
            <span className="btn-label">첫화부터 보기</span>
          </a>
        ) : m.isClr ? (
          <>
            <a href={safeLastReadUrl} className="toki-btn toki-btn-secondary">
              <span className="btn-label">이어보기 ({m.lastReadEp})</span>
            </a>
            <span className="toki-btn toki-btn-done" aria-disabled="true">
              <IconCheck size={13} />
              <span className="btn-label">정주행 완료</span>
            </span>
          </>
        ) : m.nextEpLink === '#disabled' ? (
          <>
            <a href={safeLastReadUrl} className="toki-btn toki-btn-secondary">
              <span className="btn-label">이어보기 ({m.lastReadEp})</span>
            </a>
            <span className="toki-btn toki-btn-done" style={{ cursor: 'not-allowed' }} aria-disabled="true">
              <span className="btn-label">
                {m.nextEp === '다음화' ? '다음화 점검 중' : `점검 중 (${m.nextEp})`}
              </span>
            </span>
          </>
        ) : (
          <>
            <a href={safeLastReadUrl} className="toki-btn toki-btn-secondary">
              <span className="btn-label">이어보기 ({m.lastReadEp})</span>
            </a>
            <a href={safeNextUrl} className="toki-btn toki-btn-primary">
              <IconPlay size={12} />
              <span className="btn-label">
                {m.nextEp
                  ? m.nextEp === '다음화'
                    ? '다음화 보기'
                    : `다음화 보기 (${m.nextEp})`
                  : '다음화 보기'}
              </span>
            </a>
          </>
        )}
      </div>
    </div>
  );
}
