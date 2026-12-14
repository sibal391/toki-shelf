import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { episodeLink, parseRoute } from '@/site/route';
import { getRawBackupJson, importSyncText } from '@/library/services/backup';
import { TokiStore } from '@/library/services/store';
import { SCAN_QUEUE_KEY, STORAGE_KEY } from '@/library/domain/storage-keys';
import { TokiScanner } from '@/library/services/scanner';
import { parseSearchResultsFromDoc } from '@/library/parsers/series';
import { crawlSeriesSnapshotFromDoc } from '@/library/infra/site-crawler';
import { extractRscViewerContext } from '@/library/parsers/next-rsc';
import { recoverWork } from '@/library/services/recovery';

const raw = '경계선-네이버';
const id = encodeURIComponent(raw);
const time = Date.now() - 5000;
const work = { category:'webtoon', workId:id } as const;
const record = { title:'정원', addedAt:time, latestUpdatedAt:time, lastScannedAt:time,
  lastReadEpId:'e1', lastReadEp:'1화', lastReadAt:time, nextEpId:'e2', nextEp:'2화', firstEpId:'e1' };
function file(keys: string[]) {
  return JSON.stringify({
    _meta:{app:'toki-marker',version:3,isDelta:false,workCount:keys.length,deletedCount:1},
    bookmarks:{manhwa:{},webtoon:Object.fromEntries(keys.map(k=>[k,record])),novel:{}},
    tombstones:{novel:{[raw]:time}}
  });
}
beforeEach(() => { localStorage.clear(); TokiStore.invalidateCache(); });
afterEach(() => vi.restoreAllMocks());

it('reopens a recovered Korean work, keeps its progress and refuses an unconfirmed replacement', async () => {
  await importSyncText(file(['old']),'overwrite');
  const original = localStorage.getItem(STORAGE_KEY);
  const run = (key: string) => recoverWork({category:'webtoon',workId:'old'},time,'/webtoon/'+key,new AbortController().signal);
  const mock = (ep:string) => new Response(`<h1 class="hero-v2-title">정원</h1>
    <a class="ep-row-v2-link" href="/webtoon/${raw}/e2"><strong>2화</strong></a>
    <a class="ep-row-v2-link" href="/webtoon/${raw}/${ep}"><strong>1화</strong></a>`);
  vi.spyOn(globalThis,'fetch').mockResolvedValueOnce(mock('different')).mockResolvedValueOnce(mock('e1'));
  expect(await run(id)).toBe('unverified');
  expect(localStorage.getItem(STORAGE_KEY)).toBe(original);
  expect(await run(raw)).toBe('saved');
  TokiStore.invalidateCache();
  expect(TokiStore.getWork('webtoon',id)).toMatchObject({
    lastReadEpLink:'/webtoon/'+id+'/e1',nextEpLink:'/webtoon/'+id+'/e2',lastReadAt:time
  });
  expect(TokiStore.getDeletedBookmarks().webtoon.old).toBeGreaterThan(time);
});

it('uses one encoded work key for DOM, browser, search and RSC links', async () => {
  for (const key of [raw, id, id.toLowerCase()]) {
    expect(parseRoute('/webtoon/'+key)).toMatchObject({...work,kind:'detail',pathname:'/webtoon/'+id});
    expect(episodeLink('/webtoon/'+key+'/e2',work)).toBe('/webtoon/'+id+'/e2');
  }
  const doc = new DOMParser().parseFromString(`<main>
    <a class="card" href="/webtoon/${raw}"><strong>정원</strong></a>
    <a class="card" href="/webtoon/${id}"><strong>정원</strong></a>
    <a class="cta-ghost" href="/webtoon/other/e0">다른 작품</a>
    <a class="ep-row-v2-link" href="/webtoon/${raw}/e1"><strong>1화</strong></a>
    <a class="ep-row-v2-link" href="https://else.test/webtoon/${raw}/e2"><strong>2화</strong></a>
  </main>`, 'text/html');
  expect(parseSearchResultsFromDoc(doc,'webtoon').map(e=>e.url)).toEqual(['/webtoon/'+id]);
  const snap = await crawlSeriesSnapshotFromDoc(doc,'','webtoon',{expectedWorkId:id});
  expect(snap.episodes.map(ep=>ep.href)).toEqual(['/webtoon/'+id+'/e1']);
  expect(snap.firstEpLink).toBe('/webtoon/'+id+'/e1');
  const data = {sourceWorkId:raw,allEpisodes:[{sourceEpisodeId:'e1',epNo:4,title:'1화'}]};
  const script = `<script>self.__next_f.push([1,${JSON.stringify('1:'+JSON.stringify(data)+'\n')}])</script>`;
  expect(extractRscViewerContext(script,'webtoon',id,'e1')?.currentEpLink).toBe('/webtoon/'+id+'/e1');
});

it('restores 345 works, reloads and exports, resumes a queued work and records a deletion', async () => {
  const keys = Array.from({length:344},(_,i)=>'w-'+i).concat(id);
  expect((await importSyncText(file(keys),'overwrite')).totalWorkCount).toBe(345);
  TokiStore.invalidateCache();
  const exported = JSON.parse(getRawBackupJson().content);
  expect(exported._meta.workCount).toBe(345);
  expect(exported.bookmarks.webtoon[id]).toMatchObject(record);
  expect(exported.tombstones.novel[id]).toBe(time);
  localStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify([work, {category:'webtoon',id:raw},{category:'webtoon',id}]));
  const request = vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response(
    `<a class="ep-row-v2-link" href="/webtoon/${raw}/e2"><strong>2화</strong></a>`));
  await TokiScanner.runBackgroundScan('auto');
  expect(request.mock.calls.map(args=>args[0])).toEqual(['/webtoon/'+id]);
  expect(localStorage.getItem(SCAN_QUEUE_KEY)).toBeNull();
  const books = TokiStore.getBookmarks();
  delete books.webtoon[id];
  TokiStore.saveBookmarks(books);
  TokiStore.invalidateCache();
  expect(TokiStore.getDeletedBookmarks().webtoon[id]).toBeGreaterThan(time);
  expect(TokiStore.has('webtoon',id)).toBe(false);
});

it('rejects ambiguous keys, malformed escapes, path separators and invalid episode IDs before writing', async () => {
  await importSyncText(file([raw]),'overwrite');
  const previous = localStorage.getItem(STORAGE_KEY);
  expect(TokiStore.has('webtoon',id)).toBe(true);
  for (const bad of ['a/b','a%2Fb','a%5cb','%252F','a%23b','%EC%','%FF','%00','constructor','__proto__','..']) {
    await expect(importSyncText(file([bad]),'overwrite')).rejects.toThrow();
    expect(episodeLink('/webtoon/'+bad+'/e1',work)).toBeNull();
  }
  await expect(importSyncText(file([raw,id]),'overwrite')).rejects.toThrow();
  expect(parseRoute('/webtoon/'+id+'/'+raw).kind).toBe('other');
  expect(parseRoute('/webtoon/'+id+'/%252f').kind).toBe('other');
  expect(episodeLink('/webtoon/other/e1', work)).toBeNull();
  expect(episodeLink('/webtoon/other/../'+id+'/e1',work)).toBeNull();
  const books = TokiStore.getBookmarks();
  books.webtoon[id].nextEpLink = '/webtoon/other/e2';
  expect(()=>TokiStore.saveBookmarks(books)).toThrow();
  expect(localStorage.getItem(STORAGE_KEY)).toBe(previous);
});
