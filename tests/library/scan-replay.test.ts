import { expect, it } from 'vitest';
import { seed } from '@/library/services/reading';
import { getTTL } from '@/library/parsers/date';
import { elapsedIntervals, renewalProbability, scanPriority } from '@/library/services/scan-policy';

const HOUR = 3_600_000;
const WEEK = 168;
const start = Date.UTC(2026, 8, 1);
const horizon = 5 * WEEK;
type Policy = 'ttl' | 'fifo' | 'weekly' | 'renewal' | 'rolling';

// Replay only synthetic publication times. A policy never observes a release before
// its next successful check. Undiscovered releases count at their censored age.
function replay(n: number, policy: Policy) {
  const works = Array.from({length:n}, (_,i) => {
    const first = (i * 17) % WEEK - WEEK;
    const item = seed({category:'webtoon',workId:String(i)},'demo',start+first*HOUR);
    item.lastScannedAt = start - (i % 23) * HOUR;
    item.exactUpdatedAt = start + first * HOUR;
    if (i % 3) item.lastReadEp = '1화';
    const times: number[] = [];
    let t = first;
    for (let k=0;t < horizon;k++) {
      const interval = [WEEK, WEEK + (i+k)%9-4, 30+((i*13+k*71)%153), 2*WEEK, k%2?1:WEEK, 4*WEEK][i%6];
      t += interval;
      if (t >= 0 && t < horizon) times.push(t);
    }
    return {item, times, index:0, cost:i%31===0?3:1, checks:0};
  });
  const delays: number[] = [];
  let requests=0, missed=0;
  const budget = Math.floor(n / 4);
  const deferred = new Set<typeof works[number]>();
  for (let hour=0;hour<horizon;hour+=6) {
    const now=start+hour*HOUR;
    const ranking = Array.from(deferred, work => ({work, score:Infinity}));
    deferred.clear();
    const carry = new Set(ranking.map(r=>r.work));
    for (const work of works) {
      if (carry.has(work) || (policy === 'ttl' && carry.size)) continue;
      const m = work.item;
      const elapsed = now - m.lastScannedAt!;
      // In 2.2.2 the interval was recomputed at each evaluation, even after
      // the previous deadline had passed. Keep that as a like-for-like control.
      const due = policy === 'rolling' ? elapsed/getTTL({...m,lastScannedAt:now},now) : elapsedIntervals(m,now);
      if (due < 1) continue;
      const rule = scanPriority(m, now, due);
      let score = 0;
      if (policy === 'weekly' || policy === 'rolling') score = rule;
      if (policy === 'renewal') {
        const p = renewalProbability((now-m.exactUpdatedAt)/HOUR,elapsed/HOUR,WEEK,3);
        score = rule >= 100 ? rule : (p*(m.lastReadEp ? 2 : 1) + .05*rule) / work.cost;
      }
      ranking.push({work,score});
    }
    let available=budget;
    for (const {work} of ranking.sort((a,b)=>b.score-a.score)) {
      if (available < work.cost) { deferred.add(work); continue; }
      available -= work.cost;
      requests += work.cost;
      work.item.lastScannedAt=now;
      work.checks++;
      while (work.index<work.times.length && work.times[work.index]<=hour) {
        const released=work.times[work.index++];
        work.item.exactUpdatedAt=start+released*HOUR;
        work.item.latestUpdatedAt=now;
        delays.push(hour-released);
      }

    }
  }
  for (const work of works) for (const hour of work.times.slice(work.index)) {
    delays.push(horizon-hour);
    missed++;
  }
  delays.sort((a,b)=>a-b);
  return {policy, requests, missed, neverChecked:works.filter(w=>!w.checks).length,
    p95Hours:delays[Math.ceil(delays.length*.95)-1],
    meanHours:Math.round(delays.reduce((a,b)=>a+b,0)/delays.length*10)/10};
}

it.each([24,96,345,384])('replays five synthetic weeks with the same request cap for %i works',n=>{
  const results = (['ttl','fifo','weekly','renewal','rolling'] as const).map(policy=>replay(n,policy));
  console.log('Synthetic library', n, JSON.stringify(results));
  for (const item of results) expect(item.requests).toBeLessThanOrEqual(Math.floor(n/4)*horizon/6);
  const [ttl,fifo,weekly,,rolling] = results;
  expect(weekly.requests).toEqual(fifo.requests);
  expect(weekly.requests).toEqual(rolling.requests);
  expect(weekly.neverChecked).toBe(0);
  expect(weekly.p95Hours).toBeLessThanOrEqual(ttl.p95Hours);
  expect(weekly.p95Hours).toBeLessThanOrEqual(rolling.p95Hours);
});
