// Newtoki keeps the previous page in <body> with inline display:none on soft navigation.
// The fading reader controls have opacity:0, so measuring their opacity is incorrect.
export function isActive(element: Element): boolean {
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (node instanceof HTMLElement && (node.hidden || node.inert || node.style.display === 'none')) {
      return false;
    }
  }
  return true;
}

export function active<T extends Element = HTMLElement>(selector: string, scope: ParentNode = document): T | null {
  for (const element of scope.querySelectorAll<T>(selector)) {
    if (!isActive(element)) continue;
    if (element.isConnected && element.ownerDocument === document &&
        element.matches('main,.vw-root,.vw-empty,.vw-imgs,.vw-spread,.viewer-loading,.novel-loading,.ani-ep-header')) {
      if (getComputedStyle(element).display === 'none') continue;
    }
    return element;
  }
  return null;
}

export function activeIn(doc: Document, selector: string): Element | null {
  return active(selector, doc);
}
