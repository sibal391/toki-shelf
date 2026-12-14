import { effect } from '@preact/signals';
import { useCallback, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import type { BookmarkCollection, DashboardBookmarkItem } from '../../domain/bookmark';
import { CATEGORIES, type Category } from '../../domain/constants';
import { badgeDeadline, readSeen, recordExposure, seenUpdate } from '../../services/update-badges';
import { dialogQueueSignal, recoveryTargetSignal, syncModalOpenSignal } from '../state/ui-signals';
import { showToast } from '../common/toast';

// A badge already older than a day stays in place during its first viewing.
// Consume that exposure on a later visit or tab change, so the list does not
// move out from under the pointer while the user scrolls.
export function useSeenUpdates(marks: BookmarkCollection, category: Category, reviewing: boolean) {
  const [tick,setTick] = useState(0);
  const [revision,changed] = useState(0);
  const refresh = useCallback(()=>changed(n=>n+1),[]);
  const seen = useMemo(readSeen,[category,reviewing,tick]);
  useLayoutEffect(()=>{
    let timer: ReturnType<typeof setTimeout>;
    let next = Infinity;
    function schedule(at: number) {
      const delay = at - Date.now();
      if (delay <= 0 || at >= next) return;
      next = at;
      clearTimeout(timer);
      timer = setTimeout(()=>setTick(n=>n+1),Math.min(delay,2_147_483_647));
    }
    const recorded = readSeen();
    for (const cat of CATEGORIES) for (const m of Object.values(marks[cat])) {
      if (!m.lastReadEp && seenUpdate(m,recorded)) schedule(badgeDeadline(m));
    }
    const onReturn = () => { if (!document.hidden) setTick(n=>n+1); };
    document.addEventListener('visibilitychange',onReturn);
    return ()=>{
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',onReturn);
    };
  },[seen,marks,revision]);
  return {seen,refresh};
}

export function observeBadges(root: HTMLElement, items: DashboardBookmarkItem[], marks: BookmarkCollection, refresh: ()=>void) {
  if (typeof IntersectionObserver === 'undefined') return;
  const byPath = new Map(items.filter(m=>m.hasNewUp && !m.lastReadEp).map(m=>[m.url,m]));
  const badges = new Map<Element,DashboardBookmarkItem>();
  const seen = readSeen();
  root.querySelectorAll<HTMLElement>('.toki-up-badge').forEach(node=>{
    const item = byPath.get(node.dataset.work ?? '');
    if (item && !seenUpdate(item,seen)) badges.set(node,item);
  });
  if (!badges.size) return;
  return effect(()=>{
    if (syncModalOpenSignal.value || recoveryTargetSignal.value || dialogQueueSignal.value.length) return;
    const visible = new Map<Element,number>();
    let timer: ReturnType<typeof setTimeout>;
    let disposed = false;
    const schedule = () => {
      clearTimeout(timer);
      if (visible.size) timer = setTimeout(flush, Math.max(0,Math.min(...visible.values())-Date.now()));
    };
    const flush = () => {
      if (disposed || document.hidden || !root.isConnected) return;
      const exposed: DashboardBookmarkItem[] = [];
      for (const [node,at] of visible) {
        if (at > Date.now()) continue;
        visible.delete(node);
        if (!node.isConnected) continue;
        observer.unobserve(node);
        exposed.push(badges.get(node)!);
      }
      if (exposed.length) {
        try {
          recordExposure(marks,exposed);
          if (exposed.some(item=>badgeDeadline(item)>Date.now())) refresh();
        } catch { showToast('UP 확인 기록을 저장하지 못했어요.','error'); }
      }
      schedule();
    };
    const observer = new IntersectionObserver(entries=>{
      if (disposed || document.hidden) return;
      for (const e of entries) {
        if (e.isIntersecting && e.intersectionRatio >= .5) visible.set(e.target,Date.now()+800);
        else visible.delete(e.target);
      }
      schedule();
    },{threshold:.5});
    const restart = () => {
      observer.disconnect();
      visible.clear();
      clearTimeout(timer);
      if (!document.hidden) badges.forEach((_,node)=>observer.observe(node));
    };
    restart();
    document.addEventListener('visibilitychange',restart);
    return ()=>{
      disposed = true;
      document.removeEventListener('visibilitychange',restart);
      observer.disconnect();
      clearTimeout(timer);
    };
  });
}
