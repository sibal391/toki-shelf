export function playBoundaryBounce(direction: '이전화' | '다음화', target?: HTMLElement | null): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const distance = direction === '다음화' ? 10 : -10;
  target?.animate?.(
    [{ transform: 'none' }, { transform: `translateX(${distance}px)` }, { transform: 'none' }],
    { duration: 220, easing: 'ease-out' }
  );
}
