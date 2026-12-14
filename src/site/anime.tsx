import { removeFromShelf } from '@/library/ui/common/remove';
import { useLayoutEffect, useState } from 'preact/hooks';
import { bookmarksSignal } from '@/library/ui/state/ui-signals';
import { formatPlayback, playbackOf, recordPlayback, type AnimeInfo } from '@/library/services/playback';
import { extractShortEp } from '@/library/parsers/episode';
import { showToast } from '@/library/ui/common/toast';
import { active } from './active';
import { getNormalizedPath, type Episode } from './route';

export function animeRoot(ep: Episode): HTMLElement | null {
  const link = active<HTMLAnchorElement>('.ani-ep-h1-title');
  const root = link?.closest('main');
  if (!link || !root || getNormalizedPath(link.href) !== '/anime/' + ep.workId) return null;
  const number = active('.ani-ep-h1-ep', root)?.textContent?.trim() ?? '';
  if (!number || (/^\d+$/.test(ep.episodeId) && /^\d+$/.test(number) && Number(number) !== Number(ep.episodeId))) return null;
  if (Array.from(root.querySelectorAll('.ani-ep-nav-prev, .ani-ep-nav-next')).some(a =>
    getNormalizedPath(a.getAttribute('href')) === ep.pathname)) return null;
  return root;
}

function animeInfo(root: HTMLElement): AnimeInfo {
  const next = active<HTMLAnchorElement>('.ani-ep-nav-next', root);
  const number = next?.textContent?.match(/\(([^)]+)\)/)?.[1];
  return {
    title: active('.ani-ep-h1-title',root)?.textContent?.trim() ?? '',
    label: extractShortEp(active('.ani-ep-h1-ep',root)?.textContent),
    next: next?.getAttribute('href') ?? null,
    nextLabel: number ? extractShortEp(number) : null
  };
}

interface Props { ep: Episode; root: HTMLElement; video: HTMLVideoElement | null }

export function AnimeBar({ep, root, video}: Props) {
  const item = bookmarksSignal.value.anime[ep.workId];
  const prior = item?.playback?.episodeId === ep.episodeId ? item.playback : undefined;
  const resume = prior && !prior.completed && prior.seconds >= 1 ? prior.seconds : 0;
  const [paused, setPaused] = useState(video?.paused ?? true);
  const [speed, setSpeed] = useState(video?.playbackRate ?? 1);
  const [ready, setReady] = useState(!!video?.readyState);
  const current = () => ep.pathname === getNormalizedPath(location.pathname) && animeRoot(ep) === root &&
    video === active<HTMLVideoElement>('.ani-player video', root);
  const save = (explicit = false, sync = false, completed = false) => {
    if (!current()) return;
    try {
      const progress = video && video.readyState ? playbackOf(ep.episodeId, video, completed || video.ended)
        : prior ?? null;
      if (recordPlayback(ep, animeInfo(root), progress, explicit, sync) && explicit) showToast('이 회차를 책장에 저장했어요.', 'success');
    } catch { showToast('재생 기록을 저장하지 못했어요.', 'error'); }
  };

  useLayoutEffect(() => {
    if (!video) return;
    const lifetime = new AbortController();
    const options = {signal:lifetime.signal};
    let playing = !video.paused;
    let last = performance.now();
    let touched = false;
    const flush = (sync = false, ended = false) => {
      if (!touched || !video.readyState || (!ended && !video.currentTime)) return;
      save(false, sync, ended);
      touched = false;
      last = performance.now();
    };
    video.addEventListener('loadedmetadata', () => setReady(true), options);
    video.addEventListener('emptied', () => { touched = playing = false; setReady(false); }, options);
    video.addEventListener('play', () => { playing = true; setPaused(false); }, options);
    video.addEventListener('ratechange', () => setSpeed(video.playbackRate), options);
    video.addEventListener('timeupdate', () => {
      if (!playing) return;
      touched = true;
      if (performance.now() - last >= 15_000) flush();
    }, options);
    video.addEventListener('seeked', () => { touched = true; }, options);
    video.addEventListener('pause', () => {
      playing = false;
      setPaused(true);
      flush(true);
    }, options);
    video.addEventListener('ended', () => { touched = true; flush(true, true); }, options);
    window.addEventListener('pagehide', () => flush(), options);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); }, options);
    const nav = active('.ani-ep-nav', root);
    nav?.addEventListener('click', () => flush(true), {signal: lifetime.signal, capture:true});
    return () => lifetime.abort();
  }, [video, ep.pathname, root]);

  function seek(seconds: number) {
    if (!video || !current() || !video.readyState) return;
    try {
      video.currentTime = Math.max(0, Math.min(seconds, Number.isFinite(video.duration) ? video.duration : seconds));
    } catch { showToast('기존 플레이어에서 이동할 수 없는 구간이에요.'); }
  }
  function play() {
    if (video && current()) void video.play().catch(() => showToast('플레이어에서 재생을 눌러 주세요.'));
  }
  return <div class="ts-anime" role="group" aria-label="애니 시청 도구">
    <a href="/favorites" class="ts-library">책장</a>
    <button type="button" class="ts-mark" aria-pressed={!!item} onClick={async e => {
      e.stopPropagation();
      if (!current()) return;
      if (!item) { save(true,true); return; }
      try { if (await removeFromShelf(ep)) showToast('책장에서 뺐어요.'); }
      catch { showToast('책장을 변경하지 못했어요.', 'error'); }
    }}>{item ? '책장에서 빼기' : '책장에 담기'}</button>
    {item && <button type="button" onClick={() => save(true,true)}>{video ? '지금 위치 저장' : '이 회차 저장'}</button>}
    {video && <>
      {resume > 0 && <button class="ts-continue" disabled={!ready} type="button"
        onClick={() => { seek(resume); play(); }}>{formatPlayback(resume)} 이어보기</button>}
      <button type="button" onClick={() => seek(video.currentTime - 10)} disabled={!ready}>−10초</button>
      <button type="button" onClick={() => { if (video.paused) play(); else video.pause(); }}>{paused ? '재생' : '정지'}</button>
      <button type="button" onClick={() => seek(video.currentTime + 10)} disabled={!ready}>+10초</button>
      <select aria-label="재생 속도" value={speed} onChange={e => { video.playbackRate = Number(e.currentTarget.value); }}>
        {[.75,1,1.25,1.5,1.75,2].map(n => <option value={n}>{n}×</option>)}
      </select>
      {prior && <button type="button" disabled={!ready} onClick={() => {
        if (!current()) return;
        video.pause();
        seek(0);
        recordPlayback(ep, animeInfo(root), null, false, true);
      }}>처음부터</button>}
    </>}
    {!video && <small>재생 위치는 기존 플레이어에서 확인해 주세요.</small>}
  </div>;
}
