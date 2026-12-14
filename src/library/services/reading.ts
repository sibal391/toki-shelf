import type { RuntimeBookmark } from '../domain/bookmark';
import { TokiStore } from './store';
import { seed, saveUserBookmarks } from './shelf-actions';
import { extractExplicitEp, extractShortEp } from '../parsers/episode';
import { extractRscViewerContext } from '../parsers/next-rsc';
import { episodeLink, type Episode } from '@/site/route';
import { episodeView, episodeWorkTitle, menuLabel, type EpisodeView } from '../parsers/episode-view';

export { seed, saveWork } from './shelf-actions';

function sameProgress(item: RuntimeBookmark | undefined, expected: RuntimeBookmark | undefined): boolean {
  return !!item && !!expected && item.addedAt === expected.addedAt && item.progAt === expected.progAt &&
    item.lastReadAt === expected.lastReadAt && item.lastReadEpLink === expected.lastReadEpLink;
}

function knownLabel(label: string | null | undefined): string | null {
  return label && label !== '다음화' ? label : null;
}

function readingDetails(ep: Episode, root: HTMLElement, view: EpisodeView, item: RuntimeBookmark | undefined, first: boolean) {
  const { category, workId, episodeId, pathname } = ep;
  const info = first ? extractRscViewerContext(root.ownerDocument, category, workId, episodeId) : null;
  const fallback = first
    ? info?.currentEpLabel || (item?.nextEpLink === pathname && knownLabel(item.nextEp))
    : item?.lastReadEp;
  const current = extractExplicitEp(view.text) || menuLabel(root, ep, pathname) || fallback || extractShortEp(view.text);
  if (!current) return null;

  // A previously saved link describes the current page only on a revisit.
  const savedLink = item?.lastReadEpLink === pathname ? item.nextEpLink : null;
  const known = savedLink === '#disabled' ? savedLink : episodeLink(savedLink, ep);
  const next = view.next === undefined ? known ?? episodeLink(info?.nextEpLink, ep) : view.next;
  const nextEpLink = next === pathname ? null : next;
  const saved = nextEpLink === item?.nextEpLink ? knownLabel(item.nextEp) : null;
  const label = nextEpLink && nextEpLink !== '#disabled' ? knownLabel(menuLabel(root, ep, nextEpLink)) : null;
  const nextEp = nextEpLink
    ? label || saved || (nextEpLink === info?.nextEpLink && info.nextEpLabel) || '다음화'
    : null;
  return {
    current, nextEpLink, nextEp,
    latest: view.next === null ? current : info?.latestEpLabel,
    title: info?.workTitle,
    firstLink: episodeLink(info?.firstEpLink, ep)
  };
}

// Presentation and metadata can arrive in either order. Only the first write advances progress.
export class ReadingVisit {
  private expected: RuntimeBookmark | undefined;
  private previous?: EpisodeView;
  private view?: EpisodeView;
  private seenAt?: number;
  private recorded = false;

  constructor(readonly episode: Episode, previous?: ReadingVisit) {
    this.expected = TokiStore.getWork(episode.category, episode.workId);
    if (previous && previous.episode.pathname !== episode.pathname) this.previous = previous.view;
  }

  update(root: HTMLElement, event: 'observe' | 'present' | 'save'): boolean {
    const ep = this.episode;
    const { category, workId, pathname } = ep;
    const view = episodeView(ep, root);
    if (event === 'present' && category !== 'novel') this.seenAt ??= Date.now();

    // During soft navigation the URL can precede the heading, or vice versa.
    if (view.heading && this.previous?.heading === view.heading) {
      if (this.previous.text === view.text) return false;
      if (this.previous.next === view.next) view.next = undefined;
    } else if (view.text) this.previous = undefined;
    if (this.recorded && this.view?.text && view.text && this.view.text !== view.text) return false;
    if (view.text || !this.view) this.view = view;
    if (category === 'novel') {
      if (!view.text) return false;
      this.seenAt ??= Date.now();
    }

    const create = event === 'save';
    const first = create || !this.recorded;
    const readAt = create ? Date.now() : this.seenAt;
    if (readAt === undefined || (!create && !this.expected)) return false;
    // A scan can fill a label without changing progress while the heading is pending.
    const source = first ? TokiStore.getWork(category, workId) : this.expected;
    if (create ? !!source : !sameProgress(source, this.expected)) return false;
    const details = readingDetails(ep, root, view, source, first);
    if (!details) return false;
    const { current, nextEpLink, nextEp, latest } = details;
    if (!first && source && source.lastReadEp === current && source.nextEpLink === nextEpLink &&
        source.nextEp === nextEp && (!latest || source.latestEp === latest)) return false;

    const marks = TokiStore.getBookmarks();
    const existing = marks[category][workId];
    if (create ? !!existing : !sameProgress(existing, this.expected)) return false;
    if (existing && (existing.lastReadEp !== source?.lastReadEp ||
        existing.nextEpLink !== source.nextEpLink || existing.nextEp !== source.nextEp)) return false;
    const now = Date.now();
    const item = existing ?? seed(ep, episodeWorkTitle(ep, root) || details.title || workId, now);
    if (first) {
      item.lastReadEpLink = pathname;
      item.lastReadAt = readAt;
      item.firstEpLink ??= details.firstLink;
    }
    item.lastReadEp = current;
    item.nextEpLink = nextEpLink;
    item.nextEp = nextEp;
    if (latest && item.latestEp !== latest) {
      if (item.paidEps.includes(latest)) item.paidToFreeTransitionAt = now;
      item.latestEp = latest;
      item.latestUpdatedAt = now;
    }
    marks[category][workId] = item;
    if (first) saveUserBookmarks(marks);
    else TokiStore.saveBookmarks(marks, {source:'scanner'});
    this.expected = TokiStore.getWork(category, workId);
    this.seenAt = readAt;
    this.recorded = true;
    return first;
  }
}
