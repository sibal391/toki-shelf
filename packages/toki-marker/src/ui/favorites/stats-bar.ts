export interface BookmarkStats {
  total: number;
  ongoing: number;
  completed: number;
  reading: number;
  unread: number;
}

export function buildStatsBarHtml(stats: BookmarkStats): string {
  return `
    <div class="toki-stats-grid">
      <div class="toki-stat-item total"><span class="label">📚 전체</span><span class="value">${stats.total}</span></div>
      <div class="toki-stat-item ongoing"><span class="label">▶ 연재중</span><span class="value" style="color:#0984e3">${stats.ongoing}</span></div>
      <div class="toki-stat-item completed"><span class="label">🏁 완결</span><span class="value" style="color:#e1b12c">${stats.completed}</span></div>
      <div class="toki-stat-item reading"><span class="label">📖 읽는중</span><span class="value" style="color:#00b894">${stats.reading}</span></div>
      <div class="toki-stat-item unread"><span class="label">📦 안읽음</span><span class="value" style="color:#ff7675">${stats.unread}</span></div>
    </div>
  `;
}
