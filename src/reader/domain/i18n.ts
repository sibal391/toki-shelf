import type { ViewerAction } from './types';

export interface TranslationStrings extends Record<ViewerAction, string> {
  locale: 'ko' | 'en';
  settings: string;
  keyBindings: string;
  pageModeLabel: string;
  scrollModeLabel: string;
  uiModeLabel: string;
  uiModeAuto: string;
  uiModeDesktop: string;
  uiModeMobile: string;
  forceSinglePageLabel: string;
  maxZoomOut: string;
  maxZoomIn: string;
  singlePageCount: string;
  backgroundColor: string;
  leftToRight: string;
  useFullScreen: string;
  reset: string;
  doYouReallyWantToReset: string;
  resetToDefault: string;
  pressKey: string;
  loading: string;
  failedToLoadImage: string;
  maintenanceDetected: string;
  downloading: string;
  cancel: string;
  downloadComplete: string;
  errorOccurredWhileDownloading: string;
  webtoonSpeed: string;
  webtoonAutoScroll: string;
  webtoonFriction: string;
  webtoonWidth: string;
}

export const KO_STRINGS: TranslationStrings = {
  locale: 'ko',
  settings: '설정',
  keyBindings: '단축키',
  pageModeLabel: '만화 · 쪽 보기',
  scrollModeLabel: '웹툰 · 세로 읽기',
  uiModeLabel: '인터페이스 모드',
  uiModeAuto: '자동',
  uiModeDesktop: 'PC',
  uiModeMobile: '모바일',
  forceSinglePageLabel: '한 쪽씩 보기',
  maxZoomOut: '최대 축소',
  maxZoomIn: '최대 확대',
  singlePageCount: '앞에서 한 쪽씩 볼 장수',
  backgroundColor: '배경색',
  leftToRight: '왼쪽부터 보기',
  useFullScreen: '전체 화면',
  reset: '초기화',
  doYouReallyWantToReset: '정말 초기화하시겠어요?',
  resetToDefault: '기본값으로',
  pressKey: '키를 누르세요...',
  loading: '로딩 중...',
  failedToLoadImage: '이미지를 불러오지 못했습니다.',
  maintenanceDetected: '점검 중이거나 이미지 오류 회차입니다.',
  downloading: '다운로드 중...',
  cancel: '취소',
  downloadComplete: '다운로드 완료',
  errorOccurredWhileDownloading: '다운로드 도중 오류가 발생했습니다.',
  webtoonSpeed: '웹툰 스크롤 배속',
  webtoonAutoScroll: '웹툰 자동 스크롤',
  webtoonFriction: '웹툰 스크롤 부드러움',
  webtoonWidth: '이미지 가로 너비',
  toggleViewer: '뷰어 전환',
  nextPage: '다음 페이지',
  previousPage: '이전 페이지',
  nextSeries: '다음 시리즈',
  previousSeries: '이전 시리즈',
  download: '다운로드',
  refresh: '오류 이미지 새로고침',
  increaseSinglePageCount: '한쪽 페이지 수 늘리기',
  decreaseSinglePageCount: '한쪽 페이지 수 줄이기',
  anchorSinglePageCount: '현재 페이지 전까지 한쪽 페이지로 설정',
  speedUp: '스크롤 속도 증가',
  speedDown: '스크롤 속도 감소',
  toggleAutoScroll: '자동 스크롤 전환',
  increaseWidth: '이미지 너비 확대',
  decreaseWidth: '이미지 너비 축소'
};

export const EN_STRINGS: TranslationStrings = {
  locale: 'en',
  settings: 'Settings',
  keyBindings: 'Key bindings',
  pageModeLabel: 'Page mode',
  scrollModeLabel: 'Scroll mode',
  uiModeLabel: 'UI mode',
  uiModeAuto: 'Auto',
  uiModeDesktop: 'PC',
  uiModeMobile: 'Mobile',
  forceSinglePageLabel: 'Force single page (1P)',
  maxZoomOut: 'Maximum zoom out',
  maxZoomIn: 'Maximum zoom in',
  singlePageCount: 'Cover single page count',
  backgroundColor: 'Background color',
  leftToRight: 'Left to right',
  useFullScreen: 'Use full screen',
  reset: 'Reset',
  doYouReallyWantToReset: 'Do you really want to reset?',
  resetToDefault: 'Reset to default',
  pressKey: 'Press a key...',
  loading: 'Loading...',
  failedToLoadImage: 'Failed to load image.',
  maintenanceDetected: 'Episode is under maintenance or unavailable.',
  downloading: 'Downloading...',
  cancel: 'CANCEL',
  downloadComplete: 'Download complete.',
  errorOccurredWhileDownloading: 'Error occurred while downloading.',
  webtoonSpeed: 'Scroll speed',
  webtoonAutoScroll: 'Auto scroll',
  webtoonFriction: 'Scroll friction',
  webtoonWidth: 'Image width',
  toggleViewer: 'Toggle viewer',
  nextPage: 'Next page',
  previousPage: 'Previous page',
  nextSeries: 'Next series',
  previousSeries: 'Previous series',
  download: 'Download',
  refresh: 'Refresh failed images',
  increaseSinglePageCount: 'Increase single page count',
  decreaseSinglePageCount: 'Decrease single page count',
  anchorSinglePageCount: 'Set single page view until before current page',
  speedUp: 'Increase speed',
  speedDown: 'Decrease speed',
  toggleAutoScroll: 'Toggle auto scroll',
  increaseWidth: 'Increase image width',
  decreaseWidth: 'Decrease image width'
};

export function getTranslation(): TranslationStrings {
  if (typeof navigator !== 'undefined' && Array.isArray(navigator.languages)) {
    for (const lang of navigator.languages) {
      const prefix = lang.split('-')[0]?.toLowerCase();
      if (prefix === 'ko') return KO_STRINGS;
      if (prefix === 'en') return EN_STRINGS;
    }
  }
  return KO_STRINGS;
}
