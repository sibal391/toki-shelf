import { AnimeBar } from './anime';
import { render, type ComponentChild } from 'preact';
import { IconBookOpen, IconCheck, IconPlay, IconPin } from '@/library/ui/common/Icons';
import { bookmarksSignal } from '@/library/ui/state/ui-signals';
import { removeFromShelf } from '@/library/ui/common/remove';
import { showToast } from '@/library/ui/common/toast';
import { TokiStore } from '@/library/services/store';
import { saveWork } from '@/library/services/shelf-actions';
import { crawlSeriesSnapshotFromDoc } from '@/library/infra/site-crawler';
import { active, isActive } from './active';
import { episodeLink, getNormalizedPath, type Episode, type Route, type Work } from './route';

type Detail = Extract<Route, { kind: 'detail' }>;

export class Controls {
  private currentVideo: HTMLVideoElement | null = null;
  private slots = new Map<string, HTMLElement>();

  private mount(container: HTMLElement | null, type: string, content: ComponentChild, first = false): void {
    if (!container) return;
    let slot = this.slots.get(type);
    if (slot?.parentElement === container && slot.childElementCount) return;
    if (slot) this.remove(slot);
    slot = document.createElement('span');
    slot.dataset.tokiSlot = type;
    slot.style.display = 'contents';
    if (first) container.prepend(slot);
    else container.append(slot);
    this.slots.set(type, slot);
    render(content, slot);
  }

  private remove(slot: HTMLElement): void {
    render(null, slot);
    slot.remove();
  }

  reset(): void {
    for (const slot of this.slots.values()) this.remove(slot);
    this.slots.clear();
    this.currentVideo = null;
  }

  header(): void {
    const header = active('header .container.row') ?? active('header .right');
    this.mount(header, 'library', <a class="ts-library" href="/favorites" aria-label="토끼책장">
      <IconBookOpen size={17}/><span>토끼책장</span></a>);
  }

  detail(route: Detail): void {
    const novel = route.category === 'novel';
    const box = active(novel ? '.nd-actions' : '.hero-v2-actions');
    if (!box) return;
    const first = box.querySelector(route.category === 'anime' ? 'a.cta-primary' : 'a.cta-ghost, a.nd-first-ep, a.btn--primary');
    if (first && !episodeLink(first.getAttribute('href'), route)) return;
    const toggle = async () => {
      try {
        const { category, workId } = route;
        if (TokiStore.has(category,workId)) {
          if (await removeFromShelf(route)) showToast('책장에서 뺐어요.');
        } else {
          const snapshot = await crawlSeriesSnapshotFromDoc(document, '', category, {
            expectedWorkId: workId, shouldStopPaging: () => true
          });
          if (getNormalizedPath(location.pathname) !== route.pathname) return;
          if (!snapshot.title || (!snapshot.firstEpLink && !snapshot.episodes.length)) {
            showToast('작품 정보를 아직 읽지 못했어요.', 'error');
            return;
          }
          saveWork(route, snapshot);
          showToast('토끼책장에 담았어요.', 'success');
        }
      } catch (error) {
        console.error('[Toki Shelf]', error);
        showToast('책장에 변경 내용을 저장하지 못했어요.', 'error');
      }
    };
    this.mount(box, 'detail', <DetailButtons work={route} toggle={toggle}/>);
    this.mount(active(novel ? '.nd-thumb' : '.hero-v2-thumb'), 'cover',
      <DetailButtons work={route} toggle={toggle} cover/>);
  }

  anime(ep: Episode, root: HTMLElement): void {
    const video = active<HTMLVideoElement>('.ani-player video', root);
    const container = active('.ani-ep-header', root);
    if (this.currentVideo !== video) {
      const prior = this.slots.get('anime');
      if (prior) { this.remove(prior); this.slots.delete('anime'); }
      this.currentVideo = video;
    }
    this.mount(container, 'anime', <AnimeBar ep={ep} root={root} video={video}/>);
  }

  episode(route: Episode, root: HTMLElement, open: () => void, save: () => void): void {
    const novel = route.category === 'novel';
    if (!novel) this.mount(active('.vw-top-actions', root), 'reader',
      <button type="button" class="vw-icon ts-open" aria-label="리더 열기" title="리더 열기 (I)" onClick={open}>
        <IconBookOpen size={21}/>
      </button>, true);
    if (novel) {
      const navs = Array.from(root.ownerDocument.querySelectorAll<HTMLElement>('.ne-nav')).filter(isActive);
      this.mount(navs[0] ?? null, 'progress', <EpisodeActions episode={route} save={save} novel/>);
      if (navs[1]) this.mount(navs[1], 'progress-bottom', <EpisodeActions episode={route} save={save} novel/>);
    } else {
      this.mount(active('.vw-bot-actions', root), 'progress', <EpisodeActions episode={route} save={save}/>);
    }
  }
}

function isSaved(work: Work) {
  return Boolean(bookmarksSignal.value[work.category][work.workId]);
}

function DetailButtons({ work, toggle, cover }: {work: Work; toggle: () => void; cover?: boolean}) {
  const item = bookmarksSignal.value[work.category][work.workId];
  const next = work.category === 'anime' && !item?.playback?.completed ? null : episodeLink(item?.nextEpLink, work);
  const link = next ?? episodeLink(item?.lastReadEpLink, work);
  const saved = Boolean(item);
  return <>
    {!cover && link && <a class="cta ts-continue" href={link}>
      <IconPlay size={15}/>이어보기 <small>{next ? item.nextEp : item.lastReadEp}</small>
    </a>}
    <button type="button" aria-pressed={saved} onClick={e => { e.stopPropagation(); toggle(); }}
      aria-label={saved ? '책장에서 빼기' : '책장에 담기'} title={saved ? '책장에서 빼기' : '책장에 담기'} class={cover ? 'ts-cover' : 'cta ts-mark'}>
      {saved ? <IconCheck size={18}/> : <IconPin size={18}/>}
      {!cover && (saved ? '책장에서 빼기' : '책장에 담기')}
    </button>
  </>;
}

function EpisodeActions({ episode, save, novel }: {episode: Episode; save: () => void; novel?: boolean}) {
  const saved = isSaved(episode);
  const cls = novel ? 'btn btn--outline ts-read' : 'vw-act ts-read';
  const size = novel ? 16 : 20;
  return <>
    <button type="button" class={cls} aria-pressed={saved} onClick={e => {e.stopPropagation(); save();}}
      aria-label={saved ? '책장에서 빼기' : '책장에 담기'} title={saved ? '책장에서 빼기' : '현재 회차를 책장에 저장'}>
      {saved ? <IconCheck size={size}/> : <IconPin size={size}/>}<span>{saved ? '해제' : '담기'}</span>
    </button>
    <a class={cls} href="/favorites" onClick={e => e.stopPropagation()}><IconBookOpen size={size}/><span>책장</span></a>
  </>;
}
