import { vi } from 'vitest';

// A separate happy-dom origin per suite. The real bundle uses script-private GM storage only.
vi.stubGlobal('GM_getValue', (key: string, fallback: unknown) => {
  const raw = localStorage.getItem(key);
  return raw === null ? fallback : raw.startsWith('@json:') ? JSON.parse(raw.slice(6)) : raw;
});
vi.stubGlobal('GM_setValue', (key: string, value: unknown) =>
  localStorage.setItem(key, typeof value === 'string' ? value : '@json:' + JSON.stringify(value)));
vi.stubGlobal('GM_deleteValue', (key: string) => localStorage.removeItem(key));
vi.stubGlobal('GM_addValueChangeListener', () => 1);
vi.stubGlobal('GM_removeValueChangeListener', () => {});
