import { afterEach, expect, it, vi } from 'vitest';
import { connectPages } from '@/pages';
import { seed } from '@/library/services/reading';
import { TokiStore } from '@/library/services/store';
import { applySeriesSnapshotToBookmark } from '@/library/parsers/series';
import { extractRscViewerContext } from '@/library/parsers/next-rsc';
import { joinBookmarkRecords } from '@/library/services/crdt-merge';
import { crawlSeriesSnapshotFromDoc } from '@/library/infra/site-crawler';

const base = {
  ...seed({category:'novel',workId:'w'},'정원',100), lastReadAt:200, progAt:200,
  lastReadEp:'90화',lastReadEpLink:'/novel/w/90',nextEp:'다음화',nextEpLink:'/novel/w/91',
  latestEp:'200화'
};
function rows(start: number, length: number) {
  return Array.from({length},(_,i)=>{
    const n = start-i;
    return `<li><a href="/novel/w/${n}"><span class="ne-title">${n === 120 ? 90 : n}화</span></a></li>`;
  }).join('');
}
const detail = `<main><div class="nd-actions"></div><ul class="novel-eps">${rows(200,100)}</ul>
  <button>이전 회차 더 보기</button></main>`;
const frame = () => new Promise<void>(resolve => requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
afterEach(()=>{ localStorage.clear(); TokiStore.invalidateCache(); vi.restoreAllMocks(); document.body.replaceChildren(); });

it('keeps the original ID when a partial list contains a different episode with the same name',async()=>{
  const doc = new DOMParser().parseFromString(detail,'text/html');
  const snap = await crawlSeriesSnapshotFromDoc(doc,'','novel',{expectedWorkId:'w'});
  expect(snap.episodes).toHaveLength(100);
  const result = applySeriesSnapshotToBookmark(base,snap).bookmark;
  expect(result.lastReadEpLink).toBe(base.lastReadEpLink);
  expect(result.nextEpLink).toBe(base.nextEpLink);
  expect(result.firstEpLink).toBeNull();
});

it('uses a user-expanded novel list on the same route to fill progress without issuing a request', async()=>{
  const request = vi.spyOn(globalThis,'fetch');
  history.replaceState(null,'','/novel/w');
  document.body.innerHTML = detail;
  const marks = TokiStore.getBookmarks();
  marks.novel.w = {...base,nextEp:null,nextEpLink:null};
  TokiStore.saveBookmarks(marks);
  const before = TokiStore.getWork('novel','w')!;
  const stop = connectPages();
  try {
    await frame();
    expect(TokiStore.getWork('novel','w')?.nextEpLink).toBeNull();
    document.querySelector('.novel-eps')!.insertAdjacentHTML('beforeend',rows(100,100));
    await frame();
    expect(TokiStore.getWork('novel','w')).toMatchObject({
      nextEp:'91화',nextEpLink:'/novel/w/91',lastReadEpLink:base.lastReadEpLink,
      progAt:before.progAt,lastReadAt:before.lastReadAt
    });
    expect(request).not.toHaveBeenCalled();
  } finally { stop(); }
});

it('does not join same-title episodes from different IDs or erase a known destination based on a label',()=>{
  const peer = {...base,lastReadEpLink:'/novel/w/other',nextEpLink:'/novel/w/different',nextEp:'92화',
    progAt:101,lastReadAt:101,catAt:999,latestEp:'90화'};
  for (const joined of [joinBookmarkRecords(base,peer),joinBookmarkRecords(peer,base)]) {
    expect(joined).toMatchObject({lastReadEpLink:base.lastReadEpLink,nextEpLink:base.nextEpLink});
  }
});

it('uses only matching RSC destinations and never treats a list ordinal as a chapter label',()=>{
  const read = (data:object) => extractRscViewerContext(
    `<script>self.__next_f.push([1,${JSON.stringify('1:'+JSON.stringify(data)+'\n')}])</script>`,
    'manhwa','w','this');
  const data={sourceWorkId:'w',episodeId:'this',epLabel:'405화',nextEpId:'next'};
  expect(read(data)).toMatchObject({currentEpLabel:'405화',nextEpLink:'/manhwa/w/next',nextEpLabel:null});
  expect(read({...data,sourceWorkId:'other'})).toBeNull();
  expect(read({...data,episodeId:'other'})).toBeNull();
  expect(read({...data,allEpisodes:[
    {sourceEpisodeId:'this',epNo:397},{sourceEpisodeId:'next',epNo:398}
  ]})).toMatchObject({currentEpLabel:'405화',nextEpLink:'/manhwa/w/next',nextEpLabel:null});
});
