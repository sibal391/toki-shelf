import { TokiStore } from '../../services/store';

export function applyFilters(): void {
  const cards = document.querySelectorAll('.toki-card') as NodeListOf<HTMLElement>;
  const { states, genres } = TokiStore.state.filters;

  const normalizeString = (str?: string) => (str || '').toLowerCase().replace(/\s+/g, '');
  const searchQueryNormalized = normalizeString(TokiStore.state.searchQuery);

  const visibleGenres = new Set<string>();
  let matchCount = 0;

  const evaluateFilter = (
    f: { type: string; val: string },
    isUnread: boolean,
    isReading: boolean,
    isCompleted: boolean,
    cardGenres: string[]
  ): boolean => {
    if (f.type === 'state') {
      if (f.val === 'unread') return isUnread;
      if (f.val === 'reading') return isReading;
      if (f.val === 'ongoing') return !isCompleted;
      if (f.val === 'completed') return isCompleted;
    }
    return cardGenres.includes(f.val);
  };

  const filters = [
    ...states.map((s) => ({ type: 'state', val: s })),
    ...genres.map((g) => ({ type: 'genre', val: g }))
  ];

  cards.forEach((card) => {
    const isCompleted = card.dataset.status === 'completed';
    const isReading = card.dataset.reading === 'true';
    const isUnread = card.dataset.reading === 'false';
    const cardGenres = card.dataset.genres ? card.dataset.genres.split(' ') : [];

    const cardTitleNormalized = normalizeString(card.dataset.title);
    const cardAuthorNormalized = normalizeString(card.dataset.author);
    const matchesSearch =
      !searchQueryNormalized ||
      cardTitleNormalized.includes(searchQueryNormalized) ||
      cardAuthorNormalized.includes(searchQueryNormalized);

    const finalMatch =
      filters.length === 0 ||
      (TokiStore.state.filterMode === 'AND'
        ? filters.every((f) => evaluateFilter(f, isUnread, isReading, isCompleted, cardGenres))
        : filters.some((f) => evaluateFilter(f, isUnread, isReading, isCompleted, cardGenres)));

    const show = finalMatch && matchesSearch;
    card.style.display = show ? 'flex' : 'none';
    if (show) {
      cardGenres.forEach((g) => g && visibleGenres.add(g));
      matchCount++;
    }
  });

  const emptyState = document.getElementById('toki-search-empty');
  if (emptyState) {
    emptyState.style.display = matchCount === 0 ? 'block' : 'none';
  }

  const btnGenre = document.getElementById('btnFilterGenre');
  if (btnGenre) {
    btnGenre.classList.toggle('active', genres.length > 0);
    btnGenre.textContent = genres.length > 0 ? `장르 선택 (${genres.length}) ▾` : '장르 선택 ▾';
  }

  document.querySelectorAll('.toki-genre-item').forEach((item) => {
    const el = item as HTMLElement;
    const val = el.dataset.val || '';
    el.style.display = !visibleGenres.has(val) && !TokiStore.state.filters.genres.includes(val) ? 'none' : 'flex';
  });
}
