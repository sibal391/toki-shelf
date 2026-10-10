import { TokiStorage } from '../storage/gm-storage';
import {
  PREF_KEY,
  PIN_UP_KEY,
  PIN_CLR_KEY,
  SORT_ASC_KEY,
  FAV_LAST_TAB_KEY
} from '../config/storage-keys';

export const TokiPreferences = {
  getSortPref: (): string => TokiStorage.getItem(PREF_KEY) || 'siteUpdateDesc',
  setSortPref: (pref: string): void => TokiStorage.setItem(PREF_KEY, pref),

  getPinUp: (): boolean => TokiStorage.getItem(PIN_UP_KEY) !== 'false',
  setPinUp: (val: boolean): void => TokiStorage.setItem(PIN_UP_KEY, val ? 'true' : 'false'),

  getPinClr: (): boolean => TokiStorage.getItem(PIN_CLR_KEY) === 'true',
  setPinClr: (val: boolean): void => TokiStorage.setItem(PIN_CLR_KEY, val ? 'true' : 'false'),

  getSortAsc: (): boolean => TokiStorage.getItem(SORT_ASC_KEY) === 'true',
  setSortAsc: (val: boolean): void => TokiStorage.setItem(SORT_ASC_KEY, val ? 'true' : 'false'),

  getLastTab: (): string => {
    const saved = TokiStorage.getItem(FAV_LAST_TAB_KEY);
    return saved && saved !== 'all' ? saved : 'manhwa';
  },
  setLastTab: (tab: string): void => TokiStorage.setItem(FAV_LAST_TAB_KEY, tab)
};
