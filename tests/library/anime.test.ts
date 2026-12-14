import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { connectPages } from '@/pages';
import { isComicEpisodePath, parseRoute, type Episode } from '@/site/route';
import { TokiStore } from '@/library/services/store';
import { bindStoreToSignals, syncSignalsFromStorage } from '@/library/ui/state/ui-signals';
import { TokiScanner } from '@/library/services/scanner';
import { getRawBackupJson, exportSyncText, importSyncText } from '@/library/services/backup';
import { joinBookmarkRecords } from '@/library/services/crdt-merge';
import { formatPlayback, playbackOf } from '@/library/services/playback';
import { applySeriesSnapshotToBookmark } from '@/library/parsers/series';
import { animeRoot } from '@/site/anime';

const detail = (latest = 10) => `<section class="hero-v2"><h1 class="hero-v2-title">아홉 이닝 2쿨 (자막)</h1>
  <div class="hero-v2-actions"><a class="cta-primary" href="/anime/901/${latest}">최신화 보기</a></div></section>
  <main><section class="ani-eps"><ul class="ani-eps-grid">${[latest, 9, 1].map(i =>
    '<li class="ani-ep-card"><a class="ani-ep-link" href="/anime/901/' + i + '"><span class="ani-ep-num">' + i +
    '</span><div class="ani-ep-title">아홉 이닝 2쿨 ' + i + '화</div><div class="ani-ep-meta"><span>26.12.14</span></div></a></li>').join('')}</ul></section></main>`;
const episode = `<main><section class="ani-ep-header"><h1 class="ani-ep-h1"><a class="ani-ep-h1-title" href="/anime/901">아홉 이닝 2쿨 (자막)</a>
  <span class="ani-ep-h1-ep">9</span></h1></section>
  <div class="ani-player"><video class="art-video"></video></div>
  <nav class="ani-ep-nav"><a class="ani-ep-nav-prev" href="/anime/901/8">이전화 (8)</a>
  <a class="ani-ep-nav-next" href="/anime/901/10">다음화 (10)</a></nav></main>`;
const tick = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const go = (path: string, html: string) => {
  history.pushState(null, '', path);
  document.body.innerHTML = html;
  window.dispatchEvent(new PopStateEvent('popstate'));
};
const button = (name: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.includes(name))!;
let stop: () => void;
beforeEach(() => {
  localStorage.clear();
  TokiStore.invalidateCache();
  bindStoreToSignals();
  syncSignalsFromStorage();
  go('/anime/901',detail());
  stop = connectPages();
});
afterEach(() => {stop(); vi.restoreAllMocks();});

it('adds from the actual anime card structure and scans newly listed episodes once', async () => {
  expect(isComicEpisodePath('/anime/901/9')).toBe(false);
  button('책장에 담기').click();
  await tick();
  expect(TokiStore.getWork('anime','901')).toMatchObject({
    title:'아홉 이닝 2쿨 (자막)', latestEp:'10화',firstEpLink:'/anime/901/1'
  });
  const fetch = vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response(detail(11)));
  await TokiScanner.runBackgroundScan('smart');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(TokiStore.getWork('anime','901')?.latestEp).toBe('11화');
  go('/favorites','<main class="container"></main>');
  await tick();
  const shelf = document.querySelector('#my-local-bookmarks')!.shadowRoot!;
  const tabs = shelf.querySelectorAll<HTMLButtonElement>('[role=tab]');
  expect(tabs).toHaveLength(4);
  tabs[3].click();
  await tick();
  expect(shelf.querySelector('.toki-card')?.textContent).toContain('아홉 이닝');
  expect(shelf.querySelector('.toki-card-top a')).toBeNull();
  expect(shelf.querySelector('.toki-actions a')?.getAttribute('href')).toBe('/anime/901/1');
});

function videoAt(seconds: number) {
  const video = document.querySelector('video')!;
  Object.defineProperties(video,{readyState:{value:1},duration:{value:1400},currentTime:{value:seconds,writable:true}});
  video.play = vi.fn(async () => { video.dispatchEvent(new Event('play')); });
  video.pause = vi.fn(() => { video.dispatchEvent(new Event('pause')); });
  return video;
}

it('records a saved video only on use, resumes at a user gesture, resets and rejects stale events', async () => {
  button('책장에 담기').click();
  await tick();
  go('/anime/901/9',episode);
  const video = videoAt(321.5);
  await tick();
  expect(document.querySelector('.ts-open')).toBeNull();
  expect(TokiStore.getWork('anime','901')?.lastReadAt).toBeNull();
  await video.play();
  video.dispatchEvent(new Event('timeupdate'));
  video.pause();
  await tick();
  expect(TokiStore.getWork('anime','901')).toMatchObject({
    lastReadEp:'9화',lastReadEpLink:'/anime/901/9',nextEp:'10화',nextEpLink:'/anime/901/10',
    playback:{seconds:321.5,episodeId:'9',duration:1400,completed:false}
  });
  video.currentTime = 0;
  button('5:21 이어보기').click();
  expect(video.currentTime).toBe(321.5);
  button('+10초').click();
  expect(video.currentTime).toBe(331.5);
  video.dispatchEvent(new Event('ended'));
  await tick();
  const done = TokiStore.getWork('anime','901')!;
  expect(done.playback?.completed).toBe(true);
  expect(formatPlayback(3661)).toBe('61:01');
  button('처음부터').click();
  expect(video.currentTime).toBe(0);
  const reset = TokiStore.getWork('anime','901')!;
  expect(reset.playback).toBeUndefined();
  expect(joinBookmarkRecords(done,reset).playback).toBeUndefined();
  history.pushState(null,'','/anime/901/10');
  expect(animeRoot(parseRoute(location.pathname) as Episode)).toBeNull();
  video.dispatchEvent(new Event('ended'));
  expect(TokiStore.getWork('anime','901')?.playback).toBeUndefined();
});

it('round-trips playback through a v4 backup and refuses mismatched and non-finite records', async () => {
  go('/anime/901/9',episode);
  const video = videoAt(240);
  await tick();
  button('책장에 담기').click();
  const backup = JSON.parse(getRawBackupJson().content);
  expect(backup._meta.version).toBe(4);
  expect(backup.bookmarks.anime['901'].playback).toEqual(playbackOf('9',video));
  const updated = applySeriesSnapshotToBookmark(TokiStore.getWork('anime','901')!,{
    title:'다른 판본',author:'',genres:'',thumb:'',status:'ongoing',firstEpLink:null,
    episodes:[{key:'new',label:'9화',sequence:9,href:'/anime/901/alt',dateText:'',isDisabled:false,isPaid:false}]
  }).bookmark;
  expect(updated.lastReadEpLink).toBe('/anime/901/9');
  const {code} = await exportSyncText('full');
  localStorage.clear();
  TokiStore.invalidateCache();
  await importSyncText(code);
  expect(TokiStore.getWork('anime','901')!.playback).toEqual(playbackOf('9',video));
  for (const bad of [{episodeId:'8'}, {seconds:-1}, {seconds:Infinity}, {seconds:1444}, {completed:'false'}]) {
    backup.bookmarks.anime['901'].playback = {...playbackOf('9',video),...bad};
    await expect(importSyncText(JSON.stringify(backup),'overwrite')).rejects.toThrow();
  }
  expect(TokiStore.getWork('anime','901')!.playback).toEqual(playbackOf('9',video));
});

it('offers manual marking for an embedded player and binds exactly one bar after mounting the video', async () => {
  go('/anime/901/9',episode.replace('<video class="art-video"></video>', '<div class="embedded-player"></div>'));
  await tick();
  expect(document.querySelector('.ts-anime select')).toBeNull();
  button('책장에 담기').click();
  expect(TokiStore.getWork('anime','901')?.lastReadEp).toBe('9화');
  document.querySelector('.ani-player')!.innerHTML = '<video></video>';
  await tick();
  expect(document.querySelectorAll('.ts-anime select')).toHaveLength(1);
});
it('separates playback updates from removal and ignores late events after confirmation',async()=>{
  go('/anime/901/9',episode);
  const video=videoAt(135);
  await tick();
  button('책장에 담기').click();
  await tick();
  video.currentTime=175;
  button('지금 위치 저장').click();
  expect(TokiStore.getWork('anime','901')?.playback?.seconds).toBe(175);
  button('책장에서 빼기').click();
  await tick();
  document.getElementById('toki-overlay-host')!.shadowRoot!.querySelector<HTMLButtonElement>('button.confirm')!.click();
  await tick();
  video.dispatchEvent(new Event('ended'));
  expect(TokiStore.getWork('anime','901')).toBeUndefined();
  expect(button('책장에 담기')).toBeTruthy();
});
