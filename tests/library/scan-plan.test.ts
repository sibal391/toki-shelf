import { expect, it } from 'vitest';
import type { BookmarkCollection } from '@/library/domain/bookmark';
import { getTTL } from '@/library/parsers/date';
import { deferListFailure, planScan, type ScanWork } from '@/library/services/scan-plan';
import { elapsedIntervals, scanPriority } from '@/library/services/scan-policy';
import { seed } from '@/library/services/shelf-actions';

const now = Date.UTC(2026, 11, 14);
const hour = 3_600_000;
const day = 24 * hour;
const work = (id: string, addedAt = now) => seed({category:'manhwa', workId:id},'검사',addedAt);
const shelf = (manhwa: BookmarkCollection['manhwa']): BookmarkCollection => ({manhwa,webtoon:{},anime:{},novel:{}});

it.each([
  ['ongoing',true,1,hour],
  ['ongoing',true,7,6*hour],
  ['ongoing',false,7,12*hour],
  ['completed',false,90,7*day],
  ['completed',true,365,30*day]
] as const)('keeps the next deadline across the %s reading=%s age boundary at day %i', (status,reading,age,ttl)=>{
  const published = now - age*day;
  const item = {...work('a',published),status,lastReadEp:reading?'1화':null,lastScannedAt:now-ttl};
  const plan = (at: number) => planScan('auto',shelf({a:item}),null,at).queue;
  expect(getTTL(item,now)).toBe(ttl);
  expect(plan(now-1)).toHaveLength(0);
  expect(plan(now)).toHaveLength(1);
  expect(plan(now+1)).toHaveLength(1);
  expect(elapsedIntervals(item,now+1)).toBeGreaterThan(1);
  item.lastScannedAt = now+1;
  expect(getTTL(item,now+1)).toBeGreaterThan(ttl);
  expect(plan(now+2)).toHaveLength(0);
});

it('ranks overdue works first, keeps the weekly signal symmetric and uses a finite archive interval',()=>{
  const archive = {...work('archive',now-500*day),status:'completed',lastScannedAt:now-90*day};
  const weekly = {...work('week',now-8*day),lastScannedAt:now-day,exactUpdatedAt:now-7*day};
  const early = {...weekly,exactUpdatedAt:weekly.exactUpdatedAt+hour};
  const late = {...weekly,exactUpdatedAt:weekly.exactUpdatedAt-hour};
  const overdue = {...work('late',now-30*day),lastScannedAt:now-3*day};
  expect(getTTL(archive, now)).toBe(90*day);
  expect(scanPriority(early,now)).toBeCloseTo(scanPriority(late,now));
  expect(scanPriority(weekly,now)).toBeGreaterThan(scanPriority(early,now));
  expect(elapsedIntervals(work('new'),now)).toBe(1);
  const {queue} = planScan('auto',shelf({archive,week:weekly,late:overdue,new:work('new')}),null,now);
  expect(queue.map(w=>w.id)).toEqual(['late','week','new','archive']);
});

it('doubles a failed list delay up to six hours and retains it across manual and automatic planning',()=>{
  const item = {...work('a'),nextEpLink:'/manhwa/a/next',lastReadAt:now,lastScannedAt:now-1};
  const marks = shelf({a:item});
  let queued: ScanWork = {category:'manhwa',id:'a'};
  let at = now;
  for (const minutes of [15,30,60,120,240,360,360]) {
    deferListFailure(queued, at);
    const raw = JSON.stringify([queued]);
    at += minutes*60_000;
    expect(queued.retryAt).toBe(at);
    expect(planScan('auto',marks,raw,at-1)).toEqual({queue:[],deferred:[queued]});
    expect(planScan('smart',marks,raw,at-1).queue).toEqual([queued]);
    expect(planScan('force',marks,raw,at-1).queue).toEqual([queued]);
    const due = planScan('auto',marks,raw,at);
    expect(due).toEqual({queue:[queued],deferred:[]});
    queued = due.queue[0];
  }
});

it('preserves interrupted full-scan work across a smart scan without carrying over its denominator',()=>{
  const books = shelf({a:{...work('a'),status:'completed',lastScannedAt:now}, b:work('b')});
  const pending = {category:'manhwa',id:'a'};
  const raw = JSON.stringify([pending,pending,{category:'manhwa',id:'deleted'}]);
  const smart = planScan('smart',books,raw,now);
  expect(smart).toEqual({queue:[{category:'manhwa',id:'b'}],deferred:[pending]});
  books.manhwa.b.lastScannedAt = now;
  expect(planScan('auto',books,JSON.stringify(smart.deferred),now)).toEqual({queue:[pending],deferred:[]});
});
