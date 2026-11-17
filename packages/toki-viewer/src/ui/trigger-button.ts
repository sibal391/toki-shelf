import { resolveSiteAdapter } from '@/adapters';

const TRIGGER_BTN_CLASS = 'vw-top-viewer-trigger';

export function injectHostTriggerButton(onOpenViewer: () => void): void {
  const adapter = resolveSiteAdapter();
  const container = adapter.getActionContainer();
  if (!container) return;
  if (container.querySelector(`.${TRIGGER_BTN_CLASS}`)) return;

  const wrap = document.createElement('div');
  wrap.className = 'vw-viewer-wrap';
  wrap.style.display = 'inline-block';
  wrap.style.verticalAlign = 'middle';

  const button = document.createElement('button');
  button.type = 'button';
  button.title = '뷰어 모드';
  button.setAttribute('aria-label', '뷰어 모드');
  button.textContent = '📖';
  adapter.decorateTriggerButton(button);

  button.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onOpenViewer();
  });

  wrap.appendChild(button);
  container.prepend(wrap);
}

export function playBoundaryBounce(directionLabel: '이전화' | '다음화', scrollerIfActive?: HTMLElement | null): void {
  const adapter = resolveSiteAdapter();
  const target =
    scrollerIfActive ||
    (document.fullscreenElement as HTMLElement | null) ||
    adapter.getBounceTarget();
  const offsetPx = directionLabel === '다음화' ? 10 : -10;

  target?.animate?.(
    [
      { transform: 'translateX(0)' },
      { transform: `translateX(${offsetPx}px)` },
      { transform: `translateX(${offsetPx / -2}px)` },
      { transform: 'translateX(0)' }
    ],
    { duration: 300, easing: 'ease-out' }
  );
}
