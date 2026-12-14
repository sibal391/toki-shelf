import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { extractRscSeriesDetail, extractRscViewerContext } from '@/library/parsers/next-rsc';

describe('NextRscAdapter (__next_f Flight Payload Parser)', () => {
  it('extracts all infinite-scroll episodes, exact ISO timestamps, scheduled and maintenance states in 0 extra fetches', () => {
    const now = Date.parse('2026-06-01T00:00:00Z');
    const futureIso = '2026-06-05T15:00:00.000Z';
    const readyIso = '2026-05-31T09:30:45.123Z';
    const maintIso = '2026-05-25T03:00:00.000Z';

    // Simulate streamed multi-chunk self.__next_f.push([1, "..."]) splitting a single JSON line
    const flightPayload = JSON.stringify([
      '$',
      '$L1f',
      null,
      {
        sourceWorkId: 'u-work-999',
        workTitle: '무한스크롤 장편 만화',
        thumb: 'https://cdn.example.com/cover.jpg',
        episodes: [
          {
            id: 103,
            sourceEpisodeId: 'ep-103',
            number: 103,
            epLabel: '103',
            title: '무한스크롤 장편 만화 - 103화',
            imagesStatus: 2,
            availableAt: futureIso
          },
          {
            id: 102,
            sourceEpisodeId: 'ep-102',
            number: 102,
            epLabel: '102',
            title: '102화',
            imagesStatus: 3,
            publishedAt: maintIso
          },
          {
            id: 101,
            sourceEpisodeId: 'ep-101',
            number: 101,
            epLabel: '101',
            title: '101화',
            imagesStatus: 2,
            publishedAt: readyIso
          },
          {
            id: 1,
            sourceEpisodeId: 'ep-1',
            number: 1,
            epLabel: '1',
            title: '1화',
            imagesStatus: 2,
            publishedAt: '2025-01-01T00:00:00.000Z'
          }
        ]
      }
    ]);

    const fullLine = `1c:${flightPayload}\n`;
    const half = Math.floor(fullLine.length / 2);
    const chunkA = JSON.stringify(fullLine.slice(0, half));
    const chunkB = JSON.stringify(fullLine.slice(half));

    const html = `
      <!DOCTYPE html>
      <html>
        <body>
          <script>self.__next_f.push([1,${chunkA}])</script>
          <script>self.__next_f.push([1,${chunkB}])</script>
        </body>
      </html>
    `;

    const result = extractRscSeriesDetail(html, 'manhwa', 'u-work-999', now);
    expect(result).not.toBeNull();
    expect(result!.workTitle).toBe('무한스크롤 장편 만화');
    expect(result!.firstEpLink).toBe('/manhwa/u-work-999/ep-1');
    expect(result!.episodes).toHaveLength(4);

    // Ep 103: future availableAt => scheduled / paid
    expect(result!.episodes[0]).toMatchObject({
      label: '103화',
      isPaid: true,
      isDisabled: false,
      href: null
    });

    // Ep 102: imagesStatus === 3 => maintenance (#disabled)
    expect(result!.episodes[1]).toMatchObject({
      label: '102화',
      isPaid: false,
      isDisabled: true,
      href: '#disabled'
    });

    // Ep 101: ready with exact millisecond timestamp preserved
    expect(result!.episodes[2]).toMatchObject({
      label: '101화',
      isPaid: false,
      isDisabled: false,
      href: '/manhwa/u-work-999/ep-101',
      publishedAt: Date.parse(readyIso)
    });
  });

  it('resolves viewer episode context on both initial SSR load and SPA episode transitions (plus live captured fixture if present)', () => {
    const capturedDir = path.resolve(
      import.meta.dirname,
      '../../resource/devtool-source/sbxh3.com/manhwa/u-mpjnh012-2yzf'
    );

    if (fs.existsSync(capturedDir)) {
      const files = fs.readdirSync(capturedDir);
      if (files.length > 0) {
        const realHtml = fs.readFileSync(path.join(capturedDir, files[0]), 'utf8');

        // 1) Initial SSR episode (11화: u-mplna31z-o8xi -> next should be 12화: u-mplna7qx-09y5)
        const ssrCtx = extractRscViewerContext(realHtml, 'manhwa', 'u-mpjnh012-2yzf', 'u-mplna31z-o8xi');
        expect(ssrCtx).not.toBeNull();
        expect(ssrCtx!.workTitle).toBe('카메라, 시작해도 될까요?');
        expect(ssrCtx!.currentEpLabel).toBe('11화');
        expect(ssrCtx!.latestEpLabel).toBe('12화');
        expect(ssrCtx!.nextEpLabel).toBe('12화');
        expect(ssrCtx!.nextEpLink).toBe('/manhwa/u-mpjnh012-2yzf/u-mplna7qx-09y5');

        // 2) Simulated SPA client-side transition to 12화 (same SSR scripts, URL changed to u-mplna7qx-09y5)
        const spaCtx = extractRscViewerContext(realHtml, 'manhwa', 'u-mpjnh012-2yzf', 'u-mplna7qx-09y5');
        expect(spaCtx).not.toBeNull();
        expect(spaCtx!.currentEpLabel).toBe('12화');
        expect(spaCtx!.nextEpLabel).toBeNull();
        expect(spaCtx!.nextEpLink).toBeNull();
        return;
      }
    }

    // Fallback self-contained assertion when gitignored resource/ folder is absent
    const viewerFlight = `5:${JSON.stringify([
      '$',
      '$L2e',
      null,
      {
        workTitle: '테스트 만화',
        sourceWorkId: 'w-abc',
        episodeId: 'ep-10',
        epLabel: '10화',
        allEpisodes: [
          { sourceEpisodeId: 'ep-11', title: '11화', epNo: 11, active: false },
          { sourceEpisodeId: 'ep-10', title: '10화', epNo: 10, active: true },
          { sourceEpisodeId: 'ep-9', title: '9화', epNo: 9, active: false }
        ]
      }
    ])}\n`;
    const html = `<script>self.__next_f.push([1,${JSON.stringify(viewerFlight)}])</script>`;
    const ctx = extractRscViewerContext(html, 'manhwa', 'w-abc', 'ep-10');
    expect(ctx?.nextEpLink).toBe('/manhwa/w-abc/ep-11');
  });

  it('resolves modern viewer RSC payload without allEpisodes and prefers explicit epTitle over ordinal epLabel', () => {
    const flight = `9:${JSON.stringify([
      '$',
      '$L69',
      null,
      {
        workTitle: '신들에게 주워진 남자',
        sourceWorkId: '7467',
        episodeId: 'u-mxmeya3i-dvz1',
        epLabel: '153',
        epTitle: '신들에게 주워진 남자 54-1화',
        nextEpId: 'u-next-1'
      }
    ])}\n`;
    const html = `<script>self.__next_f.push([1,${JSON.stringify(flight)}])</script>`;
    const ctx = extractRscViewerContext(html, 'manhwa', '7467', 'u-mxmeya3i-dvz1');
    expect(ctx).not.toBeNull();
    expect(ctx).toMatchObject({
      workTitle: '신들에게 주워진 남자',
      currentEpLabel: '54-1화',
      currentEpLink: '/manhwa/7467/u-mxmeya3i-dvz1',
      nextEpLink: '/manhwa/7467/u-next-1'
    });

    const proseFlight = `9:${JSON.stringify([
      '$',
      '$L69',
      null,
      {
        workTitle: '신들에게 주워진 남자',
        sourceWorkId: '7467',
        episodeId: 'u-prose-54',
        epLabel: '54',
        epTitle: '신들에게 주워진 남자 - 마침내 1',
        nextEpId: 'u-next-55'
      }
    ])}\n`;
    const proseHtml = `<script>self.__next_f.push([1,${JSON.stringify(proseFlight)}])</script>`;
    const proseCtx = extractRscViewerContext(proseHtml, 'manhwa', '7467', 'u-prose-54');
    expect(proseCtx).toMatchObject({
      workTitle: '신들에게 주워진 남자',
      currentEpLabel: '54화',
      currentEpLink: '/manhwa/7467/u-prose-54',
      nextEpLink: '/manhwa/7467/u-next-55'
    });
  });
});
