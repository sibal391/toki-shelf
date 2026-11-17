import { TokiStore } from '../../services/store';
import { TokiGist } from '../../services/gist-sync';
import { fetchAndParseSeriesPage, searchSeriesOnSite } from '../../infra/site-crawler';
import { applySeriesSnapshotToBookmark, getCleanTitle } from '../../parsers/series';
import { escapeHtml, sanitizeImageSrc } from '../../parsers/sanitize';
import { showConfirm } from '../common/modal';
import { showToast } from '../common/toast';
import { isMobile, type Category } from '../../domain/constants';
import type { RuntimeBookmark } from '../../domain/bookmark';

export async function showRecoveryModal(
  id: string,
  category: Category,
  btnElement: HTMLElement | null,
  onMigrated?: () => void
): Promise<void> {
  const marks = TokiStore.getBookmarks();
  const m = marks[category]?.[id];
  if (!m) return;

  const cleanTitle = getCleanTitle(m.title);

  const originalBtnHtml = btnElement ? btnElement.innerHTML : '';
  if (btnElement) {
    btnElement.innerHTML = `<span class="toki-spinner" style="width:14px;height:14px;border-width:2px;display:inline-block;vertical-align:middle;margin-right:5px;border-top-color:white;border-left-color:white;"></span>검색 중...`;
    btnElement.style.pointerEvents = 'none';
    btnElement.style.opacity = '0.7';
  }

  try {
    let results = await searchSeriesOnSite(cleanTitle, category, { fetchDetails: true });

    if (results.length === 0) {
      const tokens = cleanTitle.split(/\s+/);
      while (tokens.length > 1 && results.length === 0) {
        tokens.pop();
        results = await searchSeriesOnSite(tokens.join(' '), category, { fetchDetails: true });
      }
    }

    if (btnElement) {
      btnElement.innerHTML = originalBtnHtml;
      btnElement.style.pointerEvents = 'auto';
      btnElement.style.opacity = '1';
    }

    document.getElementById('toki-recovery-modal-wrap')?.remove();

    const modal = document.createElement('div');
    modal.id = 'toki-recovery-modal-wrap';
    modal.className = `toki-modal-backdrop ${isMobile ? 'toki-mobile' : 'toki-pc'}`;
    modal.innerHTML = `
      <div class="toki-recovery-modal">
        <div class="toki-modal-title">주소 복구 (데이터 승계)</div>
        <div class="toki-modal-desc">
          <strong>${escapeHtml(m.title)}</strong><br>
          승계할 작품을 선택해주세요.
        </div>
        <div id="toki-recovery-results" style="max-height: 300px; overflow-y: auto; overflow-x: hidden; margin-bottom: 20px; padding: 2px;">
          <div class="toki-spinner"></div>
        </div>
        <div class="toki-modal-btns">
          <button type="button" id="toki-recovery-close-btn" class="toki-modal-btn cancel">닫기</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('toki-recovery-close-btn')?.addEventListener('click', () => {
      document.getElementById('toki-recovery-modal-wrap')?.remove();
    });

    let resultsHtml = '';
    if (results.length === 0) {
      resultsHtml = `<div style="text-align:center; padding: 20px; color:var(--toki-text-sub);">검색 결과가 없습니다.<br>제목이 완전히 변경된 경우 새로 북마크해주세요.</div>`;
    } else {
      results.forEach((r) => {
        const encodedUrl = encodeURIComponent(r.url);
        const safeThumb = sanitizeImageSrc(r.thumb);
        const kindHtml = r.kind
          ? `<span style="font-size:10px; background:#0984e3; color:white; border-radius:4px; padding:2px 5px; margin-right:6px; font-weight:800; display:inline-block; vertical-align:middle; line-height:1;">${escapeHtml(r.kind)}</span>`
          : '';
        const genreHtml = r.genre
          ? `<div style="font-size:11px; color:var(--toki-text-sub); margin-bottom:4px; word-break:keep-all;">${escapeHtml(r.genre)}</div>`
          : '';
        const paidHtml =
          r.paidEpsLength && r.paidEpsLength > 0
            ? `<div style="font-size:11px; color:#ff7675; font-weight:bold; margin-bottom:4px;">[🔒 유료 대기: ${r.paidEpsLength}개]</div>`
            : '';
        const epHtml = r.ep ? `<strong style="font-size:11px; color:#ff4757;">📡 업데이트: ${escapeHtml(r.ep)}</strong>` : '';

        resultsHtml += `
          <div class="toki-recovery-item" data-url="${escapeHtml(encodedUrl)}" style="align-items:center;">
            <div style="width:65px; height:90px; border-radius:6px; overflow:hidden; flex-shrink:0; background:var(--toki-border); box-shadow:0 2px 4px rgba(0,0,0,0.15);">
              ${safeThumb ? `<img src="${escapeHtml(safeThumb)}" style="width:100%; height:100%; object-fit:cover;" alt="">` : ''}
            </div>
            <div style="display:flex; flex-direction:column; justify-content:center; flex-grow:1;">
              <div style="font-weight:bold; font-size:15px; color:var(--toki-text); margin-bottom:6px; line-height:1.4;">
                ${kindHtml}<span style="word-break:keep-all; vertical-align:middle;">${escapeHtml(r.title)}</span>
              </div>
              ${genreHtml}
              ${paidHtml}
              <div style="display:flex; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:4px;">
                ${epHtml}
              </div>
              <div style="font-size:12px; color:#ff4757; font-weight:bold;">↳ 이 작품으로 데이터 승계 ➔</div>
            </div>
          </div>
        `;
      });
    }

    const containerEl = document.getElementById('toki-recovery-results');
    if (containerEl) containerEl.innerHTML = resultsHtml;

    document.querySelectorAll('.toki-recovery-item').forEach((item) => {
      item.addEventListener('click', () => {
        void performMigration(id, category, item.getAttribute('data-url') || '', onMigrated);
      });
    });
  } catch {
    if (btnElement) {
      btnElement.innerHTML = originalBtnHtml;
      btnElement.style.pointerEvents = 'auto';
      btnElement.style.opacity = '1';
    }
    const containerEl = document.getElementById('toki-recovery-results');
    if (containerEl) {
      containerEl.innerHTML = `<div style="text-align:center; color:#ff4757; padding: 20px;">검색 중 오류가 발생했습니다.</div>`;
    }
  }
}

export async function performMigration(
  oldId: string,
  category: Category,
  encodedNewUrl: string,
  onMigrated?: () => void
): Promise<void> {
  const newUrl = decodeURIComponent(encodedNewUrl);
  const marks = TokiStore.getBookmarks();
  const oldM = marks[category]?.[oldId];
  if (!oldM) return;

  const confirmed = await showConfirm('주소 복구 (데이터 승계)', '기존 열람 기록을 이 작품으로 승계하시겠습니까?');
  if (!confirmed) return;

  const resultsContainer = document.getElementById('toki-recovery-results');
  if (resultsContainer) {
    resultsContainer.innerHTML = `
      <div class="toki-spinner"></div>
      <div style="text-align:center; color:var(--toki-text-sub); font-size:13px;">에피소드 링크 재매핑 중...</div>
    `;
  }

  try {
    const newIdMatch = newUrl.match(new RegExp(`/${category}/([^/?#]+)`));
    if (!newIdMatch) throw new Error('Invalid new URL format');
    const newId = newIdMatch[1];

    const pageResult = await fetchAndParseSeriesPage(newUrl, category);
    if (!pageResult.snapshot) {
      throw new Error('Failed to load target series page');
    }

    const candidateBase: RuntimeBookmark = {
      ...oldM,
      paidEps: [...(oldM.paidEps || [])],
      id: newId,
      url: newUrl,
      isMissing: false
    };

    const { bookmark: newM } = applySeriesSnapshotToBookmark(candidateBase, pageResult.snapshot, {
      scanType: 'force',
      updateTitle: true
    });

    const freshMarks = TokiStore.getBookmarks();
    freshMarks[category][newId] = newM;
    if (newId !== oldId) {
      delete freshMarks[category][oldId];
    }

    TokiStore.saveBookmarks(freshMarks);
    TokiGist.push();
    document.getElementById('toki-recovery-modal-wrap')?.remove();

    if (onMigrated) onMigrated();
    showToast('성공적으로 복구되었습니다!', 'success');
  } catch (e) {
    console.error('[RecoveryModal] Migration failed:', e);
    if (resultsContainer) {
      resultsContainer.innerHTML = `<div style="text-align:center; color:#ff4757; padding: 20px;">승계 처리 중 오류가 발생했습니다.</div>`;
    }
  }
}
