import { useLayoutEffect, useState } from 'preact/hooks';
import type { AttentionItem, IssueKind } from '../../services/attention';
import { TokiScanner } from '../../services/scanner';
import { reviewOpenSignal, scanUiSignal } from '../state/ui-signals';
import { removeSelected } from '../common/remove';
import { showToast } from '../common/toast';
import { showRecoveryModal } from '../recovery/recovery-modal';
import { IconRefresh, IconTrash, IconX } from '../common/Icons';

const labels = {uncollected:'회차 미수집',missing:'주소 끊김',failed:'확인 실패'};
const categories = {manhwa:'만화',webtoon:'웹툰',novel:'소설',anime:'애니'};
const filters = ['uncollected','missing','failed'] as const;
const key = (t: AttentionItem) => [t.category,t.workId,t.addedAt,t.kind].join(':');

export function AttentionPanel({items}: {items: AttentionItem[]}) {
  const [filter,setFilter] = useState<IssueKind | 'all'>('all');
  const [checked,setChecked] = useState(new Set<string>());
  const [confirming,setConfirming] = useState(false);
  const busy = confirming || scanUiSignal.value.phase === 'scanning';
  const rows = items.filter(t=>filter==='all' || filter===t.kind);
  const selected = rows.filter(t=>checked.has(key(t)));
  const all = selected.length === rows.length && !!rows.length;
  useLayoutEffect(()=>{
    if (!rows.length) setFilter('all');
    setChecked(previous=>{
      const next = new Set(rows.map(key).filter(k=>previous.has(k)));
      return next.size===previous.size ? previous : next;
    });
  },[items,filter]);
  const remove = async () => {
    setConfirming(true);
    try {
      if (await removeSelected(selected)) showToast(`선택한 ${selected.length}개를 책장에서 뺐어요.`);
    } catch { showToast('책장을 변경하지 못했어요.','error'); }
    finally { setConfirming(false); }
  };
  return <section className="toki-toolbar-card review-panel" aria-label="확인 필요 목록">
    <div className="review-head">
      <h2>확인 필요 <b>{items.length}</b></h2>
      <button type="button" className="toki-ctrl-btn" onClick={()=>{reviewOpenSignal.value=false;}}>
        <IconX size={14}/> 목록 닫기
      </button>
    </div>
    <p>모든 분류에서 확인이 필요한 작품을 모았어요. 회차 미수집은 원본에 회차 목록이 없는 상태예요.</p>
    <div className="review-filters">
      {(['all',...filters] as const).map(kind=>{
        const n = kind==='all' ? items.length : items.filter(t=>t.kind===kind).length;
        return n ? <button key={kind} type="button" className={`toki-stat-chip ${filter===kind?'active':''}`}
          aria-pressed={filter===kind} onClick={()=>{setFilter(kind); setChecked(new Set());}}>
          {kind==='all'?'전체':labels[kind]} <span className="chip-num">{n}</span>
        </button> : null;
      })}
    </div>
    <div className="review-actions">
      <label><input type="checkbox" checked={all} onChange={()=>setChecked(new Set(all?[]:rows.map(key)))}/>
        전체 선택 ({selected.length})</label>
      <button type="button" className="toki-ctrl-btn" disabled={busy || !selected.length}
        onClick={()=>void TokiScanner.runBackgroundScan('force',selected)}>
        <IconRefresh size={14}/> 선택 재스캔
      </button>
      <button type="button" className="toki-ctrl-btn review-delete" disabled={busy || !selected.length}
        onClick={()=>void remove()}><IconTrash size={14}/> 선택 삭제</button>
    </div>
    {rows.map(t=><div key={key(t)} className="review-row">
      <label><input type="checkbox" aria-label={t.title+' 선택'} checked={checked.has(key(t))}
        onChange={e=>{
          const on = e.currentTarget.checked;
          setChecked(previous=>{
            const next = new Set(previous);
            if (on) next.add(key(t)); else next.delete(key(t));
            return next;
          });
        }}/>
        <span><small><b className={t.kind}>{labels[t.kind]}</b>{categories[t.category]}</small>{t.title}</span>
      </label>
      {t.kind==='missing' ? <button className="toki-ctrl-btn" type="button" disabled={busy}
        onClick={()=>showRecoveryModal(t.workId,t.category)}>주소 복구</button>
        : <a href={`/${t.category}/${t.workId}`} target="_blank" rel="noopener noreferrer">원본 보기 ↗</a>}
    </div>)}
  </section>;
}
