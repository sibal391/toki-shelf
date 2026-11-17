import { render, type ComponentChild } from 'preact';
import markerCssText from '../styles/marker.css?inline';
import { isMobile } from '../domain/constants';
import { themeSignal, type ThemeMode } from './state/ui-signals';

let themeObserverBound = false;

export function detectHostTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  const rootAttr = document.documentElement.getAttribute('data-theme');
  if (rootAttr === 'dark') return 'dark';
  if (document.documentElement.classList.contains('dark') || document.body?.classList.contains('dark')) {
    return 'dark';
  }
  return 'light';
}

export function initHostThemeObserver(): void {
  if (themeObserverBound || typeof document === 'undefined') return;
  themeObserverBound = true;
  themeSignal.value = detectHostTheme();

  const obs = new MutationObserver(() => {
    const next = detectHostTheme();
    if (themeSignal.value !== next) {
      themeSignal.value = next;
    }
  });
  obs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'class']
  });
}

export function ShadowShell(props: { children: ComponentChild }) {
  const theme = themeSignal.value;
  const deviceClass = isMobile ? 'toki-mobile' : 'toki-pc';

  return (
    <div className={`toki-shadow-root ${deviceClass}`} data-theme={theme}>
      <style>{markerCssText}</style>
      {props.children}
    </div>
  );
}

export function mountIntoShadowHost(hostElement: HTMLElement, vnode: ComponentChild): ShadowRoot {
  const shadow = hostElement.shadowRoot ?? hostElement.attachShadow({ mode: 'open' });
  render(<ShadowShell>{vnode}</ShadowShell>, shadow);
  return shadow;
}
