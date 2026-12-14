import { active, isActive } from '@/site/active';
import { episodeLink, parseRoute, type Episode } from '@/site/route';
import { extractExplicitEp, extractShortEp, PREFIXED_EP_RE } from './episode';

export interface EpisodeView {
  heading: HTMLElement | null;
  text: string;
  // A missing control is inconclusive. Only an explicit end has a null destination.
  next: string | null | undefined;
}

function destination(ep: Episode, root: HTMLElement): EpisodeView['next'] {
  const novel = ep.category === 'novel';
  const links = novel ? '.ne-nav a[href]' : 'a.vw-act[aria-label="다음화"][href]';
  for (const a of root.querySelectorAll(links)) {
    if (!isActive(a) || a.matches('[aria-disabled="true"], .vw-act--disabled')) continue;
    if (novel && !a.matches('[rel~="next"], [aria-label="다음화"]')) {
      if (!a.hasAttribute('data-ntk-next-link') || !/^다음\s*화\s*[›»>→]?$/.test(a.textContent?.trim() ?? '')) continue;
    }
    const path = episodeLink(a.getAttribute('href'), ep, root.ownerDocument.location?.origin);
    if (path && path !== ep.pathname) return path;
  }
  const end = novel ? '.ne-nav [aria-label="다음화 없음"]'
    : '[aria-label="다음화 없음"],.vw-act[aria-disabled="true"][aria-label="다음화"]';
  return active(end, root) ? null : undefined;
}

function novelCrumbHeading(ep: Episode, doc: Document): HTMLElement | null {
  const origin = doc.location?.origin;
  for (const crumb of doc.querySelectorAll('.crumb')) {
    if (!isActive(crumb)) continue;
    const matchesWork = Array.from(crumb.querySelectorAll('a[href]')).some((link) => {
      if (!isActive(link)) return false;
      const href = link.getAttribute('href');
      if (!href || URL.parse(href, origin)?.origin !== origin) return false;
      const target = parseRoute(href, origin);
      return target.kind === 'detail' && target.category === ep.category && target.workId === ep.workId;
    });
    if (matchesWork) {
      const strong = active('strong', crumb);
      if (strong) return strong;
    }
  }
  return null;
}

export function episodeView(ep: Episode, root: HTMLElement): EpisodeView {
  const next = destination(ep, root);
  if (ep.category !== 'novel') {
    const heading = active('.vw-bot-meta span', root);
    return { heading, text: heading?.textContent?.trim() ?? '', next };
  }
  const doc = root.ownerDocument;
  const scope = root.matches('.ne-nav') ? doc : root;
  const h1 = active('.ne-h1', scope);
  if (!h1) return { heading: null, text: '', next };
  const crumb = novelCrumbHeading(ep, doc);
  const crumbText = crumb?.textContent?.trim() ?? '';
  const crumbEp = extractExplicitEp(crumbText);
  const h1Text = h1.textContent?.trim() ?? '';
  const heading =
    crumb && crumbEp && !(PREFIXED_EP_RE.test(h1Text) && !PREFIXED_EP_RE.test(crumbText))
      ? crumb
      : h1;
  return { heading, text: heading.textContent?.trim() ?? '', next };
}

export function episodeWorkTitle(ep: Episode, root: HTMLElement): string {
  if (ep.category !== 'novel') return active('.vw-work', root)?.textContent?.trim() ?? '';
  const origin = root.ownerDocument.location?.origin;
  for (const link of root.ownerDocument.querySelectorAll('.crumb a[href]')) {
    if (!isActive(link)) continue;
    const href = link.getAttribute('href');
    if (!href || URL.parse(href, origin)?.origin !== origin) continue;
    const target = parseRoute(href, origin);
    if (target.kind === 'detail' && target.category === ep.category && target.workId === ep.workId) {
      return link.textContent?.trim() ?? '';
    }
  }
  return '';
}

// .ep-no is a list ordinal. The actual label belongs to the link with this exact destination.
export function menuLabel(root: HTMLElement, ep: Episode, path: string): string | null {
  const id = path.slice(path.lastIndexOf('/') + 1);
  for (const a of root.querySelectorAll('.vw-eplist-wrap a[href], .vw-eplist a[href]')) {
    const href = a.getAttribute('href');
    if (!href?.includes(id) || episodeLink(href, ep, root.ownerDocument.location?.origin) !== path) continue;
    const title = active('.ep-tt', a)?.textContent?.trim();
    if (title) return extractShortEp(title);
  }
  return null;
}
