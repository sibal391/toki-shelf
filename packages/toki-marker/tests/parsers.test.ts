import { describe, expect, it } from 'vitest';
import { extractShortEp, parseDocumentEpisodes } from '../src/parsers/episode';
import { parseSiteDateToTimestamp } from '../src/parsers/date';
import {
  applySeriesSnapshotToBookmark,
  buildSeriesSnapshotFromDoc,
  findUnambiguousRecoveryMatch
} from '../src/parsers/series';
import { escapeHtml, sanitizeHref, sanitizeImageSrc } from '../src/parsers/sanitize';
import type { RuntimeBookmark } from '../src/domain/bookmark';

describe('Episode & Date Pure Parsers', () => {
  it('normalizes diverse Korean episode labels accurately', () => {
    expect(extractShortEp('전지적 독자 시점 제 142화')).toBe('142화');
    expect(extractShortEp('전생슬 12.5권 - 특전')).toBe('12.5권');
    expect(extractShortEp('시즌 2 15화')).toBe('시즌2 15화');
    expect(extractShortEp('외전 3')).toBe('외전 3화');
    expect(extractShortEp('프롤로그 - 시작')).toBe('프롤로그');
    expect(extractShortEp('제목만 있는 에피소드 88')).toBe('88화');
  });

  it('prevents MM.DD year-rollover future timestamp corruption on Jan 1 KST', () => {
    // 2027-01-01 01:00:00 KST = 2026-12-31 16:00:00 UTC
    const jan1Kst = Date.UTC(2026, 11, 31, 16, 0, 0);
    const parsed = parseSiteDateToTimestamp('12.31', jan1Kst);
    // Expected: 2026-12-31 00:00:00 KST = 2026-12-30 15:00:00 UTC (NOT 2027-12-31!)
    expect(parsed).toBe(Date.UTC(2026, 11, 30, 15, 0, 0));
    expect(parsed).toBeLessThanOrEqual(jan1Kst);
  });

  it('returns 0 instead of Date.now() for non-date strings', () => {
    expect(parseSiteDateToTimestamp('알 수 없음', 1_700_000_000_000)).toBe(0);
    expect(parseSiteDateToTimestamp('', 1_700_000_000_000)).toBe(0);
  });

  it('preserves v2 disabled maintenance rows and scheduled paid rows without href', () => {
    const html = `
      <!DOCTYPE html>
      <html>
        <head><title>테스트 작품 - 홍길동 | 뉴토끼</title></head>
        <body>
          <h1 class="hero-v2-title">테스트 작품</h1>
          <div class="hero-v2-badges"><span class="pill-status">연재중</span></div>
          <ul class="ep-list-v2">
            <li>
              <div class="ep-row-v2-link is-disabled" role="button" aria-disabled="true">
                <div class="ep-row-v2-thumb"><span class="ep-row-v2-no">13</span><span class="ep-row-v2-lock">⏰</span></div>
                <div class="ep-row-v2-body">
                  <div class="ep-row-v2-title"><strong>13화</strong></div>
                  <div class="ep-row-v2-meta">
                    <span class="ep-badge-scheduled">⏰ 05.31 00:00 공개</span>
                    <span class="ep-row-v2-date">26.05.31</span>
                  </div>
                </div>
              </div>
            </li>
            <li>
              <div class="ep-row-v2-link is-disabled" role="button" aria-disabled="true">
                <div class="ep-row-v2-thumb"><span class="ep-row-v2-no">12</span><span class="ep-row-v2-lock">✕</span></div>
                <div class="ep-row-v2-body">
                  <div class="ep-row-v2-title"><strong>12화</strong></div>
                  <div class="ep-row-v2-meta">
                    <span class="ep-badge-failed">수정중</span>
                    <span class="ep-row-v2-date">26.05.24</span>
                  </div>
                </div>
              </div>
            </li>
            <li>
              <a href="/manhwa/work-1/ep-11" class="ep-row-v2-link">
                <div class="ep-row-v2-thumb"><span class="ep-row-v2-no">11</span></div>
                <div class="ep-row-v2-body">
                  <div class="ep-row-v2-title"><strong>11화</strong></div>
                  <div class="ep-row-v2-meta"><span class="ep-row-v2-date">26.05.17</span></div>
                </div>
              </a>
            </li>
          </ul>
        </body>
      </html>
    `;

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const episodes = parseDocumentEpisodes(doc, 'manhwa', 'https://sbxh3.com');

    expect(episodes).toHaveLength(3);
    expect(episodes[0]).toMatchObject({ label: '13화', isPaid: true, isDisabled: false });
    expect(episodes[1]).toMatchObject({ label: '12화', isPaid: false, isDisabled: true, href: '#disabled' });
    expect(episodes[2]).toMatchObject({ label: '11화', isPaid: false, isDisabled: false, href: '/manhwa/work-1/ep-11' });

    const snapshot = buildSeriesSnapshotFromDoc(doc, html, episodes, 'https://sbxh3.com');
    const baseBookmark: RuntimeBookmark = {
      id: 'work-1',
      title: '테스트 작품',
      author: '',
      genres: '',
      url: '/manhwa/work-1',
      thumb: '',
      status: 'ongoing',
      firstEpLink: '/manhwa/work-1/ep-11',
      latestEp: '11화',
      lastReadEp: '11화',
      lastReadEpLink: '/manhwa/work-1/ep-11',
      lastReadAt: 1000,
      nextEp: null,
      nextEpLink: null,
      addedAt: 1000,
      latestUpdatedAt: 1000,
      exactUpdatedAt: 1000,
      parsedUpdatedAt: 1000,
      lastScannedAt: null,
      paidEps: [],
      paidToFreeTransitionAt: 0,
      isMissing: false
    };

    const { bookmark } = applySeriesSnapshotToBookmark(baseBookmark, snapshot, {
      scanType: 'force',
      baseOrigin: 'https://sbxh3.com'
    });

    expect(bookmark.author).toBe('홍길동');
    expect(bookmark.paidEps).toEqual(['13화']);
    expect(bookmark.nextEp).toBe('12화');
    expect(bookmark.nextEpLink).toBe('#disabled');
  });

  it('rejects single search candidate when title does not match target title', () => {
    const unrelatedSingleResult = [
      {
        url: '/manhwa/other-work',
        title: '용사 파티의 요리사',
        thumb: '',
        kind: '만화',
        genre: '판타지',
        ep: '10화'
      }
    ];
    expect(findUnambiguousRecoveryMatch(unrelatedSingleResult, '용사 파티의 귀환')).toBeNull();

    const matchingSingleResult = [
      {
        url: '/manhwa/recovered-work',
        title: '[단독] 용사 파티의 귀환 (완결)',
        thumb: '',
        kind: '만화',
        genre: '판타지',
        ep: '50화'
      }
    ];
    expect(findUnambiguousRecoveryMatch(matchingSingleResult, '용사 파티의 귀환')?.url).toBe('/manhwa/recovered-work');
  });

  it('neutralizes XSS payloads in HTML and URL sanitizers', () => {
    expect(escapeHtml('"><img src=x onerror=alert(1)>')).toBe('&quot;&gt;&lt;img src=x onerror=alert(1)&gt;');
    expect(sanitizeHref('javascript:alert(1)')).toBe('#');
    expect(sanitizeHref('data:text/html,<script>alert(1)</script>')).toBe('#');
    expect(sanitizeHref('//evil.example.com/phish')).toBe('#');
    expect(sanitizeHref('/manhwa/u-123/ep-1')).toBe('/manhwa/u-123/ep-1');
    expect(sanitizeHref('#disabled')).toBe('#disabled');
    expect(sanitizeImageSrc('javascript:alert(1)')).toBe('');
    expect(sanitizeImageSrc('//cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
  });
});
