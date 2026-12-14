import { expect, it, vi } from 'vitest';
import { start } from '@/app';
import { seed } from '@/library/services/shelf-actions';
import { TokiStore } from '@/library/services/store';
import { scanUiSignal, toastsSignal } from '@/library/ui/state/ui-signals';

it('checks due works on the visible 15-minute timer, pauses when hidden and coalesces return events',async()=>{
  vi.useFakeTimers();
  try {
    const minute = 60_000;
    const now = Date.now();
    const marks = TokiStore.getBookmarks();
    for (const id of ['reading','unread']) {
      marks.manhwa[id] = {...seed({category:'manhwa',workId:id},'검사',now-60*minute),
        lastScannedAt:now-45*minute,latestEp:'1화',lastReadEp:id==='reading'?'1화':null};
    }
    TokiStore.saveBookmarks(marks);
    const hidden = vi.spyOn(document,'hidden','get').mockReturnValue(false);
    const fetch = vi.spyOn(globalThis,'fetch').mockImplementation(async path=>new Response(
      `<a class="ep-row-v2-link" href="${path}/e2"><strong>2화</strong></a>
       <a class="ep-row-v2-link" href="${path}/e1"><strong>1화</strong></a>`));
    start();
    await vi.advanceTimersByTimeAsync(1500 + 15*minute - 1);
    expect(fetch).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch.mock.calls.map(([path])=>path)).toEqual(['/manhwa/reading']);
    expect(TokiStore.getWork('manhwa','reading')?.nextEp).toBe('2화');
    expect(toastsSignal.value[0].message).toContain('자동 스캔 완료');
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(2*60*minute);
    expect(fetch).toHaveBeenCalledTimes(1);
    hidden.mockReturnValue(false);
    window.dispatchEvent(new Event('pageshow'));
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1499);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch.mock.calls.map(([path])=>path)).toEqual(['/manhwa/reading','/manhwa/reading']);
    expect(scanUiSignal.value.phase).toBe('idle');
    expect(toastsSignal.value).toEqual([]);
  } finally {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});
