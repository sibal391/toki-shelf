import type { ImageExtractionResult, SiteAdapter } from '@/domain/types';
import { getHostWindow } from '@/infra/gm-bridge';
import { filterNoiseImageUrls, isAdOrChromeElement } from './url-guard';

interface ReactImageEntry {
  page?: number;
  src?: string | null;
  width?: number | null;
  height?: number | null;
}

interface FiberHookState {
  memoizedState?: unknown;
  next?: FiberHookState | null;
}

interface FiberNode {
  memoizedState?: FiberHookState | null;
  return?: FiberNode | null;
}

const FIBER_TARGET_SELECTORS = ['.vw-imgs', '.vw-spread', '.vw-root', '.vw-main'];

function resolveFiberTarget(doc: Document): Record<string, unknown> | null {
  const docsToSearch: Document[] = [];
  if (typeof document !== 'undefined' && doc === document) {
    try {
      const hostDoc = getHostWindow().document;
      if (hostDoc && hostDoc !== doc) {
        docsToSearch.push(hostDoc);
      }
    } catch {
      // Ignore cross-world access errors
    }
  }
  docsToSearch.push(doc);

  for (const currentDoc of docsToSearch) {
    for (const sel of FIBER_TARGET_SELECTORS) {
      const el = currentDoc.querySelector(sel);
      if (!el) continue;
      const unwrapped = (el as unknown as { wrappedJSObject?: Record<string, unknown> }).wrappedJSObject;
      if (unwrapped && Object.keys(unwrapped).some((k) => k.startsWith('__reactFiber$'))) {
        return unwrapped;
      }
      const raw = el as unknown as Record<string, unknown>;
      if (Object.keys(raw).some((k) => k.startsWith('__reactFiber$'))) {
        return raw;
      }
    }
  }
  return null;
}

function extractFromReactFiber(doc: Document): ImageExtractionResult | null {
  const target = resolveFiberTarget(doc);
  if (!target) return null;

  const fiberKey = Object.keys(target).find((key) => key.startsWith('__reactFiber$'));
  if (!fiberKey) return null;

  let node = (target[fiberKey] as FiberNode | undefined) ?? null;
  while (node) {
    let hook = node.memoizedState;
    while (hook && typeof hook === 'object') {
      const val = hook.memoizedState;
      if (Array.isArray(val) && val.length > 0) {
        const first = val[0] as ReactImageEntry | null;
        if (first && typeof first === 'object' && 'page' in first && ('src' in first || 'width' in first)) {
          const sorted = [...(val as ReactImageEntry[])].sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
          const readyUrls: string[] = [];
          for (const entry of sorted) {
            if (typeof entry.src === 'string' && entry.src.startsWith('http')) {
              readyUrls.push(entry.src);
            }
          }
          if (readyUrls.length < sorted.length) {
            return { state: 'pending' };
          }
          return { state: 'ready', urls: readyUrls };
        }
      }
      hook = hook.next ?? null;
    }
    node = node.return ?? null;
  }

  return null;
}

export const modernAdapter: SiteAdapter = {
  name: 'modern-spa',

  isMatch(doc: Document = document): boolean {
    return Boolean(
      doc.querySelector('.vw-root, .vw-main, .vw-imgs, .vw-spread, .vw-top-actions') ||
        doc.querySelector('main.container')
    );
  },

  extractImages(doc: Document = document): ImageExtractionResult {
    if (doc.querySelector('.vw-empty')) {
      return { state: 'maintenance' };
    }

    const fiberResult = extractFromReactFiber(doc);
    if (fiberResult) {
      return fiberResult;
    }

    // While SSR or API loading state is shown, never scrape DOM (prevents ad banner contamination)
    if (doc.querySelector('.vw-main .novel-loading, .vw-root .novel-loading')) {
      return { state: 'pending' };
    }

    const vwImgs = doc.querySelector('.vw-imgs');
    if (vwImgs) {
      const placeholders = vwImgs.querySelectorAll("[aria-hidden='true']");
      if (placeholders.length > 0) {
        return { state: 'pending' };
      }

      const imgs = Array.from(vwImgs.querySelectorAll('img')).filter((img) => !isAdOrChromeElement(img));
      // If IntersectionObserver placeholders exist as non-img children, wait unless all slots have imgs
      if (vwImgs.children.length > imgs.length) {
        return { state: 'pending' };
      }

      const rawUrls = imgs.map((img) => img.dataset.src || img.getAttribute('src') || img.src).filter(Boolean);
      const cleanUrls = filterNoiseImageUrls(rawUrls);
      if (cleanUrls.length > 0) {
        return { state: 'ready', urls: cleanUrls };
      }
    }

    return { state: 'pending' };
  },

  getNavigationButton(label: '이전화' | '다음화', doc: Document = document): HTMLAnchorElement | HTMLButtonElement | null {
    const el = doc.querySelector(`.vw-act[aria-label='${label}']`) as HTMLAnchorElement | HTMLButtonElement | null;
    if (!el) return null;
    const isDisabled =
      (el instanceof HTMLButtonElement && el.disabled) ||
      el.classList.contains('vw-act--disabled') ||
      el.getAttribute('aria-disabled') === 'true';
    return isDisabled ? null : el;
  },

  getActionContainer(doc: Document = document): HTMLElement | null {
    return doc.querySelector('.vw-top-actions') as HTMLElement | null;
  },

  getBounceTarget(doc: Document = document): HTMLElement {
    return (
      (doc.querySelector('.vw-imgs') as HTMLElement | null) ||
      (doc.querySelector('.vw-spread') as HTMLElement | null) ||
      (doc.querySelector('main.vw-main') as HTMLElement | null) ||
      (doc.querySelector('main.container') as HTMLElement | null) ||
      doc.body
    );
  },

  decorateTriggerButton(button: HTMLButtonElement): void {
    button.className = 'vw-icon vw-top-viewer-trigger';
  }
};
