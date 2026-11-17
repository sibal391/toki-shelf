import { TokiStorage } from '../infra/gm-storage';
import type { Category } from '../domain/constants';
import { isValidCategory } from '../parsers/url';
import {
  AUTO_SCAN_NOTICE_KEY,
  FAV_LAST_TAB_KEY,
  PIN_CLR_KEY,
  PIN_UP_KEY,
  PREF_KEY,
  SORT_ASC_KEY
} from '../domain/storage-keys';

export const TokiPreferences = {
  getSortPref: (): string => TokiStorage.getItem(PREF_KEY) || 'siteUpdateDesc',
  setSortPref: (pref: string): void => TokiStorage.setItem(PREF_KEY, pref),

  getPinUp: (): boolean => TokiStorage.getItem(PIN_UP_KEY) !== 'false',
  setPinUp: (val: boolean): void => TokiStorage.setItem(PIN_UP_KEY, val ? 'true' : 'false'),

  getPinClr: (): boolean => TokiStorage.getItem(PIN_CLR_KEY) === 'true',
  setPinClr: (val: boolean): void => TokiStorage.setItem(PIN_CLR_KEY, val ? 'true' : 'false'),

  getSortAsc: (): boolean => TokiStorage.getItem(SORT_ASC_KEY) === 'true',
  setSortAsc: (val: boolean): void => TokiStorage.setItem(SORT_ASC_KEY, val ? 'true' : 'false'),

  getLastTab: (): Category => {
    const saved = TokiStorage.getItem(FAV_LAST_TAB_KEY);
    return isValidCategory(saved) ? saved : 'manhwa';
  },
  setLastTab: (tab: Category): void => TokiStorage.setItem(FAV_LAST_TAB_KEY, tab),

  getAutoScanNotice: (): boolean => TokiStorage.getItem(AUTO_SCAN_NOTICE_KEY) !== 'false',
  setAutoScanNotice: (enabled: boolean): void =>
    TokiStorage.setItem(AUTO_SCAN_NOTICE_KEY, enabled ? 'true' : 'false')
};
