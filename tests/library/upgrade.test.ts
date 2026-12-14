import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TokiStore } from '@/library/services/store';
import { getRawBackupJson, exportSyncText, importSyncText } from '@/library/services/backup';
import { TokiGist } from '@/library/services/gist-sync';
import { GIST_UNPUSHED_KEY, STORAGE_KEY } from '@/library/domain/storage-keys';
import { joinBookmarkRecords } from '@/library/services/crdt-merge';
import { TokiStorage } from '@/platform/storage';
import { applySeriesSnapshotToBookmark } from '@/library/parsers/series';

const time = Date.now() - 50_000;
const record = {
  title: '정원', author: '유리', status: 'ongoing', genres: '모험', firstEpId: 'p1',
  latestEp: '4화', lastReadEp: '2화', lastReadEpId: 'p2', nextEp: '3화', nextEpId: 'p3',
  addedAt: time - 10000, lastReadAt: time, updatedAt: time, latestUpdatedAt: time,
  paidEps: ['5화'], progAt: time, catAt: time
};
const backup = {
  _meta: { app:'toki-marker', version:3, isDelta:false, workCount:3, deletedCount:1,
    exportedAt:time, sinceTimestamp:0, scope:'full' },
  bookmarks: { manhwa:{ 'w-1':record }, webtoon:{ '123':record }, novel:{ w3:record } },
  tombstones: { manhwa:{ gone:time } }, deleted: { manhwa:{ gone:time } }
};
const json = JSON.stringify(backup);

beforeEach(() => {
  localStorage.clear();
  TokiStore.invalidateCache();
});
afterEach(() => {
  TokiGist.disable();
  vi.restoreAllMocks();
  delete (globalThis as Record<string, unknown>).GM_xmlhttpRequest;
});

it('roundtrips the v3 fixture through all three categories, deletion clocks, GM reload, JSON and text', async () => {
  await importSyncText(json);
  TokiStore.invalidateCache();
  const output = JSON.parse(getRawBackupJson().content);
  expect(output._meta).toMatchObject({app:'toki-shelf', version:4});
  expect(output.bookmarks).toEqual({...backup.bookmarks, anime:{}});
  expect(output.tombstones).toEqual(backup.tombstones);
  const text = await exportSyncText('full');
  localStorage.clear();
  TokiStore.invalidateCache();
  expect((await importSyncText(text.code)).totalWorkCount).toBe(3);
  expect(TokiStore.getBookmarks().webtoon['123'].lastReadEpLink).toBe('/webtoon/123/p2');
  expect(JSON.parse(getRawBackupJson().content).bookmarks).toEqual({...backup.bookmarks, anime:{}});
  expect(TokiStore.getDeletedBookmarks().manhwa.gone).toBe(time);
});

it('rejects partial files, invalid IDs, invalid clocks and future schemas before overwrite', async () => {
  await importSyncText(json);
  const original = localStorage.getItem(STORAGE_KEY);
  for (const invalid of [
    { ...backup, bookmarks:{ manhwa:{}, novel:{} } },
    { ...backup, bookmarks:{ ...backup.bookmarks, novel:{ w3:{ ...record, nextEpId:'../other' } } } },
    { ...backup, tombstones:{ manhwa:{ gone:'unknown' } } },
    { ...backup, _meta:{ ...backup._meta, workCount:2 } },
    { ...backup, _meta:{ ...backup._meta, version:4 } }
  ]) {
    await expect(importSyncText(JSON.stringify(invalid), 'overwrite')).rejects.toThrow();
    expect(localStorage.getItem(STORAGE_KEY)).toBe(original);
  }
});

it('publishes records and deletion clocks in one write and keeps the prior cache on failure', async () => {
  await importSyncText(json);
  const marks = TokiStore.getBookmarks();
  const before = localStorage.getItem(STORAGE_KEY);
  delete marks.manhwa['w-1'];
  const spy = vi.spyOn(TokiStorage,'setItem').mockImplementationOnce(() => { throw new Error('quota'); });
  expect(() => TokiStore.saveBookmarks(marks)).toThrow('quota');
  expect(TokiStore.has('manhwa','w-1')).toBe(true);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
  spy.mockClear();
  TokiStore.saveBookmarks(marks);
  expect(spy.mock.calls.filter(call => call[0] === STORAGE_KEY)).toHaveLength(1);
  TokiStore.invalidateCache();
  expect(TokiStore.has('manhwa','w-1')).toBe(false);
  expect(TokiStore.getDeletedBookmarks().manhwa['w-1']).toBeGreaterThan(time);
});

it('retains progress on incomplete catalog response and resolves equal clocks identically', async () => {
  await importSyncText(json);
  const item = TokiStore.getBookmarks().novel.w3;
  const snapshot = { author:'', genres:'', thumb:'', firstEpLink:null, status:'ongoing', title:'', episodes:[] };
  expect(applySeriesSnapshotToBookmark(item, snapshot).bookmark).toMatchObject({
    lastReadEpLink:'/novel/w3/p2', nextEpLink:'/novel/w3/p3', paidEps:['5화']
  });
  const other = { ...item, title:'가', nextEpLink:'/novel/w3/p4', paidEps:[] };
  expect(joinBookmarkRecords(other,item)).toEqual(joinBookmarkRecords(item,other));
  expect(joinBookmarkRecords(item,{ ...other, catAt:time+1 }).paidEps).toEqual([]);
});

it('never PATCHes a damaged remote file or remembers its ETag', async () => {
  await importSyncText(json);
  TokiGist.setCredentials('mock-test-data', 'test-gist');
  TokiGist.enable();
  const methods: string[] = [];
  vi.spyOn(console,'error').mockImplementation(() => {});
  vi.stubGlobal('GM_xmlhttpRequest', (req: {method:string; onload: (response: unknown)=>void}) => {
    methods.push(req.method);
    req.onload({ status:200, responseHeaders:'etag: "broken"',
      responseText: JSON.stringify({ files: { 'toki_shelf_v4.json': {content:'{"bad":true}'} } }) });
  });
  expect(await TokiGist.push(true)).toBe(false);
  expect(methods).toEqual(['GET']);
  expect(TokiGist.getETag()).toBeNull();
  expect(TokiStorage.getItem(GIST_UNPUSHED_KEY)).toBe('true');
});

it('keeps changes made while a sync upload was pending', async () => {
  await importSyncText(json);
  TokiGist.setCredentials('mock-test-data', 'test-gist');
  TokiGist.enable();
  vi.stubGlobal('GM_xmlhttpRequest', (req: {onload: (response: unknown)=>void}) => {
    const marks = TokiStore.getBookmarks();
    marks.novel.w3.title = '새 제목';
    TokiStore.saveBookmarks(marks);
    req.onload({status:200, responseText:'{}'});
  });
  expect(await TokiGist.push(true,{skipPrePull:true})).toBe(true);
  expect(TokiStorage.getItem(GIST_UNPUSHED_KEY)).toBe('true');
  TokiGist.setSecurityMode(true);
});
it('reads the previous local value once, isolates the new schema and leaves old sync off', () => {
  const old = JSON.stringify({version:1,bookmarks:backup.bookmarks,tombstones:backup.tombstones});
  localStorage.setItem('shelf.library',old);
  localStorage.setItem('toki_sync_mode','true');
  expect(TokiGist.getMode()).toBe(false);
  const data = TokiStore.getBookmarks();
  expect(data.anime).toEqual({});
  expect(data.manhwa['w-1'].lastReadEp).toBe('2화');
  TokiStore.saveBookmarks(data);
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).version).toBe(2);
  expect(localStorage.getItem('shelf.library')).toBe(old);
  expect(TokiStore.getDeletedBookmarks().manhwa.gone).toBe(time);
});
