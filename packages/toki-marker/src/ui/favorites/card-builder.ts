import { formatDateTime } from '../../parsers/date';
import { escapeHtml, sanitizeHref, sanitizeImageSrc } from '../../parsers/sanitize';
import type { DashboardBookmarkItem } from '../../domain/bookmark';

export type { DashboardBookmarkItem };

export function buildCardHtml(m: DashboardBookmarkItem): string {
  const isMissing = m.isMissing === true;
  const badgeHtml = isMissing
    ? `<span class="toki-missing-badge">주소 끊김</span>`
    : m.hasNewUp
      ? `<span class="toki-up-badge">UP</span>`
      : m.isClr
        ? `<span class="toki-clr-badge">CLR</span>`
        : '';

  const paidInfo =
    m.paidEps && m.paidEps.length > 0
      ? `<div class="toki-genre" style="color:#ff7675; font-weight:bold; margin-top:2px;">[🔒 유료 대기: ${m.paidEps.length}개]</div>`
      : '';
  const genreHtml = (m.genres ? `<div class="toki-genre">${escapeHtml(m.genres)}</div>` : '') + paidInfo;
  const authorHtml = m.author ? `<div class="toki-author">✍️ ${escapeHtml(m.author)}</div>` : '';
  const displayTime = m.exactUpdatedAt || m.parsedUpdatedAt;
  const siteDateText = displayTime ? `(${escapeHtml(formatDateTime(displayTime))})` : '';
  const readDateText = m.lastReadAt ? `(${escapeHtml(formatDateTime(m.lastReadAt))})` : '';

  const statusBadge =
    m.status === 'completed'
      ? `<span style="font-size:10px; background:#e1b12c; color:white; border-radius:4px; padding:0 5px; height:18px; display:inline-flex; align-items:center; justify-content:center; font-weight:800; line-height:1; flex-shrink:0;">완결</span>`
      : `<span style="font-size:10px; background:#0984e3; color:white; border-radius:4px; padding:0 5px; height:18px; display:inline-flex; align-items:center; justify-content:center; font-weight:800; line-height:1; flex-shrink:0;">연재</span>`;

  const safeUrl = sanitizeHref(m.url);
  const safeFirstUrl = sanitizeHref(m.firstEpLink || m.url);
  const safeLastReadUrl = sanitizeHref(m.lastReadEpLink || m.url);
  const safeNextUrl = sanitizeHref(m.nextEpLink || m.url);
  const safeThumb = sanitizeImageSrc(m.thumb);
  const safeLastReadLabel = escapeHtml(m.lastReadEp || '');
  const safeNextLabel = escapeHtml(m.nextEp || '');

  let actionBtns = '';
  if (isMissing) {
    actionBtns = `<button type="button" data-id="${escapeHtml(m.id)}" data-category="${escapeHtml(m.category)}" class="toki-btn toki-btn-main toki-recovery-btn" style="background:#ff4757; color:white; border:none; width:100%;">🔍 새 주소로 데이터 승계</button>`;
  } else if (!m.lastReadEpLink && !m.lastReadEp) {
    actionBtns = `<a href="${escapeHtml(safeFirstUrl)}" class="toki-btn toki-btn-main" style="background:#00b894; color:white;">첫화부터 보기</a>`;
  } else if (m.isClr) {
    actionBtns = `
      <a href="${escapeHtml(safeLastReadUrl)}" class="toki-btn toki-btn-main" style="background:#0984e3; color:white;">이어보기 (${safeLastReadLabel})</a>
      <a href="#" class="toki-btn toki-btn-sub toki-no-action-btn" style="background:var(--toki-done-bg); color:var(--toki-done-text); cursor:default;">정주행 완료</a>
    `;
  } else if (m.nextEpLink === '#disabled') {
    const nextText = m.nextEp === '다음화' ? '다음화 점검 중' : `다음화 점검 중 (${safeNextLabel})`;
    actionBtns = `
      <a href="${escapeHtml(safeLastReadUrl)}" class="toki-btn toki-btn-main" style="background:#0984e3; color:white;">이어보기 (${safeLastReadLabel})</a>
      <a href="#" class="toki-btn toki-btn-sub toki-no-action-btn" style="background:var(--toki-done-bg); color:var(--toki-done-text); cursor:not-allowed;">${nextText}</a>
    `;
  } else {
    const nextText = m.nextEp
      ? m.nextEp === '다음화'
        ? '다음화 보기'
        : `다음화 보기 (${safeNextLabel})`
      : '다음화 보기';
    actionBtns = `
      <a href="${escapeHtml(safeLastReadUrl)}" class="toki-btn toki-btn-main" style="background:#0984e3; color:white;">이어보기 (${safeLastReadLabel})</a>
      <a href="${escapeHtml(safeNextUrl)}" class="toki-btn toki-btn-sub" style="background:#ff4757; color:white;">${nextText}</a>
    `;
  }

  const highlightStyle =
    !isMissing && m.hasNewUp ? 'background:var(--toki-highlight-bg); border-color:var(--toki-highlight-border);' : '';

  return `
    <div class="toki-card ${isMissing ? 'is-missing' : m.isClr ? 'is-clr' : ''}" id="bookmark-${escapeHtml(m.id)}" data-title="${escapeHtml(m.title)}" data-author="${escapeHtml(m.author)}" data-status="${escapeHtml(m.status)}" data-reading="${m.lastReadEp != null}" data-genres="${escapeHtml(m.genres)}" style="${highlightStyle}">
      <a class="${isMissing ? 'toki-card-top toki-no-action-btn' : 'toki-card-top'}" href="${isMissing ? '#' : escapeHtml(safeUrl)}">
        <div class="toki-thumb">
          <img src="${escapeHtml(safeThumb)}" alt="thumb" loading="lazy">
        </div>
        <div class="toki-info">
          <div class="toki-title">
            ${statusBadge}
            <span class="title-text" style="word-break:keep-all;">${escapeHtml(m.title)}</span>
            ${badgeHtml}
          </div>
          ${genreHtml}
          ${authorHtml}
          <div class="toki-meta-box">
            <div class="toki-meta-row">📡 업데이트: <strong style="color:#ff4757; margin-left:5px;">${escapeHtml(m.latestEp || '없음')}</strong> <span class="toki-date-sub">${siteDateText}</span></div>
            <div class="toki-meta-row">👀 마지막 열람: <strong style="color:#00b894; margin-left:5px;">${escapeHtml(m.lastReadEp || '기록없음')}</strong> <span class="toki-date-sub">${readDateText}</span></div>
          </div>
        </div>
      </a>
      <div class="toki-actions">
        ${actionBtns}
        <a href="#" data-id="${escapeHtml(m.id)}" data-category="${escapeHtml(m.category)}" class="toki-btn toki-btn-del toki-del-btn">삭제</a>
      </div>
    </div>
  `;
}
