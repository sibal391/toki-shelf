import { routePage } from './router';

let currentPath = location.pathname;
let debounceTimer: any = null;

export function setupPageObserver(): void {
  const observer = new MutationObserver(() => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      const newPath = location.pathname;
      if (newPath !== currentPath) {
        currentPath = newPath;
        await routePage(true);
        return;
      }
      await routePage(false);
    }, 150);
  });

  observer.observe(document.body, { childList: true, subtree: true });

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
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
