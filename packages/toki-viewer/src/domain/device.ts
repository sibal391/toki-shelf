import type { EffectiveUIMode, UIModePreference } from './types';

/**
 * Determines whether the device is physically a mobile/tablet form factor,
 * avoiding false positives on touchscreen-equipped desktop/laptop PCs.
 */
export function detectMobileFormFactor(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua)) {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    const isNoHover = window.matchMedia('(hover: none)').matches;
    const narrowViewport = Math.min(window.innerWidth || 1920, window.screen?.width || 1920) <= 1024;
    if (isCoarse && (isNoHover || narrowViewport)) {
      return true;
    }
  }
  return false;
}

export function resolveEffectiveUIMode(preference: UIModePreference = 'auto'): EffectiveUIMode {
  if (preference === 'desktop' || preference === 'mobile') {
    return preference;
  }
  return detectMobileFormFactor() ? 'mobile' : 'desktop';
}

export function resolveEffectiveForceSinglePage(
  forceSinglePagePref: boolean | null,
  effectiveUIMode: EffectiveUIMode
): boolean {
  if (typeof forceSinglePagePref === 'boolean') {
    return forceSinglePagePref;
  }
  return effectiveUIMode === 'mobile';
}
