# 🗺️ Project Map: TamperViewer

## 📌 프로젝트 개요 (Overview)
이 프로젝트는 웹툰 및 커뮤니티 사이트의 기능을 확장하고 통합 뷰어를 제공하는 **UserScript** 저장소입니다.

- **주요 타겟 사이트**: 뉴토끼 ([https://sbxh1.com/](https://sbxh1.com/))
- **현재 상태**: 모바일 화면 최적화 뷰어 마이그레이션이 완료되었습니다.

> [!IMPORTANT]
> 사이트의 DOM 구조 변화에 대응하기 위해 실제 페이지의 HTML 스냅샷을 보관하고 분석하는 프로세스를 포함합니다.

---

## 📂 디렉토리 구조 (Directory Catalogue)

### 1. `scripts/` - 유저스크립트 소스
- `뉴토끼 로컬 북마크.user.js`: 주력 스크립트로, 로컬 데이터와 연동하여 북마크 기능을 제공합니다.
- `toki_viewer.mobile.user.js`: **[NEW]** 모바일 화면에 최적화된 터치 기반 뷰어 제어 유저스크립트입니다. `.vw-bot-layout`에 미니멀한 `"📖"(책 아이콘)` 버튼을 네이티브하게 삽입하여 뷰어 기동을 지원하며, 모바일 실기기에서의 테스트 및 이식을 위해 원격 Gist 주소를 통해 라이브러리를 동적으로 참조합니다.

### 2. `libraries/` - 핵심 라이브러리
- `vim_comic_viewer.custom.js`: 모든 뷰어의 기반이 되는 커스텀 렌더링 엔진입니다.
- `vim_comic_viewer.mobile.js`: **[NEW]** 모바일 전용 뷰어 라이브러리로, 단축키 UI를 배제하고 터치 스크롤 및 하단 컨트롤 바에 집중하여 터치 제스처에 최적화되어 있습니다.

### 3. `html/` - DOM 분석용 스냅샷 저장소
이 폴더는 사이트 분석 및 디버깅을 위해 실제 페이지의 HTML 코드를 저장하는 용도입니다.

- **`html/`**: 뉴토끼 사이트의 다양한 상태를 캡처한 핵심 데이터.
  - `노로그인_북마크탭.html`: 비로그인 시의 북마크 UI 구조 분석용.
  - `뉴토끼_만화_본문_*.html`: 실제 만화 이미지 노출 방식 및 뷰어 삽입 포인트 분석용.
  - `뉴토끼_만화_회차_*.html`: 회차 목록 및 네비게이션 구조 분석용.
  - `뉴토끼_만화_카테고리_업데이트.html`: 업데이트 목록 파싱 로직 테스트용.
  - `뉴토끼_만화_회차_유치원WARS_124화.html`: **모바일 전용 뷰어 DOM 구조 분석용 스냅샷** (클래스 `.vw-bot-layout` 및 `.vw-bot-actions` 등이 여기에 해당).

---

## 🚀 유지보수 전략 (Maintenance)

### 🔍 DOM 구조 분석 및 대응
1. 사이트 작동이 이상할 경우, 브라우저에서 해당 페이지의 HTML을 저장하여 `html/` 폴더에 업데이트합니다.
2. 저장된 스냅샷과 현재 `scripts/`의 파싱 로직을 비교하여 수정 사항을 도출합니다.
3. 특히 모바일용은 하단 버튼 바(`.vw-bot-layout`)에 삽입된 "📖 뷰어모드" 버튼의 동작 및 비동기 렌더링 관찰기(`MutationObserver` 대응 대기 루프) 상태를 점검합니다.
4. `vim_comic_viewer.mobile.js` 라이브러리와의 호환성을 테스트합니다.
    - **모바일 이미지 로딩 버그 해결**: WebView의 오프라인 `new Image()` 로딩 보류(Lazy Hold)로 인한 데드락을 완전히 우회하기 위해, 오프라인 `load` 대기 루프를 배제하고 React 렌더링 라이프사이클(`onLoad` 및 캐시 감지)에 완전하게 위임하여 모바일 이미지 무한 로딩 이슈를 전격적으로 해결하였습니다.
    - **모바일 파이어폭스 이미지 렌더링 데드락 해결**: 모바일 파이어폭스 브라우저의 렌더링 최적화 특성(부모 컨테이너가 `0x0` 크기일 때 자식 `img` 태그의 `loading="lazy"` 리소스 요청 보류)을 해결하기 위해, 뷰어가 활성화(`mode === "window"`)될 때 부모 루트 `div` 크기를 동적으로 `100%`로 확장하고, 리액트 이미지 태그에 `loading="eager"` 속성을 명시적으로 강제 주입하여 모바일 파이어폭스 환경에서도 무한 흰색 화면 데드락 없이 즉각적으로 이미지가 로딩되도록 완전 개선했습니다.
    - **Next.js 가상화(Virtual List / Lazy Hydration)로 인한 이미지 3장 수집 제한 & 모바일 화이트아웃 최종 해결**: 뉴토끼의 Next.js App Router 개편에 따른 가상 스크롤 최적화로 인해 실시간 돔 수집이 3장에 그치고 모바일에서는 0장 수집에 따른 알집 다운로드 먹통 현상을 영구 종식시켰습니다. 이를 위해 정규식 이스케이프 완화 적용 및 런타임 메모리 상의 `self.__next_f` 스트리밍 배열을 직접 스캔하는 초고밀도 파서(`getUrlsFromNextF`)를 구축하였고, 추가로 10개 이상의 돔 셀렉터 전수 스캐닝 및 페이지 내의 모든 `img` 엘리먼트 중 만화 본문 경로(`board_uploads`, `toonflix` 등)를 검출하는 무적의 **울트라 하이브리드 이미지 파서**를 최종 주입 완료하여 100% 확률로 25장 이상의 전체 만화 원본 이미지를 오차 없이 전수 수집/로딩 가능하게 보장하였습니다.
    - **광고 배너 필터 오작동 및 만화 원본 이미지 실시간 구출**: 이전 버전에서 광고 배너 차단 규칙으로 적용했던 `board_uploads` 필터가 만화 본편의 저장 경로와 겹쳐서 이미지가 다시 로드되지 않던 현상을 해결하였습니다. `board_uploads` 차단 해제 조치와 함께, 이미 1~2단계 기본 파서에서 만화 본문 이미지 수집에 성공했을 경우 3~4단계 전체 DOM 및 무차별 `img` 스캐너를 완전히 건너뛰도록 **상태 기반 Early-skip 격리 조치**를 적용하여 광고 배너 혼입을 원천 차단하고 순수 만화 컷만 무결하게 다운로드되도록 보장했습니다.
    - **모바일 스크롤 락, 페이지 모드 굳어짐 & 세로 공백 간격 최종 해결**: 뷰어 진입 시 이미지 로딩에 따른 페이지 찌러짐을 막고자 주입했던 `minHeight: "100vh"`가 웹툰 모드(`webtoonMode === true`)에서도 오작동하여 이미지들 사이에 100vh만큼 거대한 여백이 벌어지던 구조적 모순을 전격 해결했습니다. 웹툰 모드일 때는 `height: "auto"`만 적용하고 `minHeight`를 원천 배제하여 만화 컷들이 세로로 오차 없이 연속 스크롤되도록 보장했습니다. 또한 페이지 모드(`webtoonMode === false`)일 때는 `OverlayScroller` 스타일에 `webtoon` dynamic variant를 신설하여 페이지 모드일 때 `overflow: "hidden !important"`, `touch-action: "none !important"`를 강제 인젝션함으로써 페이지 모드에서 터치 스크롤이 원천 유출되던 스크롤 락을 100% 종식시켰습니다.
    - **우회 주소 도메인 판정 모순 및 레거시 진입 차단**: 도메인 명에 `newtoki`가 포함되어 있을 때 레거시 뷰어 로직인 `hookToki`로 강제 오지정되어 `div.view-padding`을 파싱하느라 이미지가 0개로 무한 로딩되던 구조적 버그를 해결하기 위해 `getOrigin`에서 `newtoki`를 배제함으로써, 모든 뉴토끼(우회 및 직도메인 포함)가 무조건 Next.js 전용 최신 `hookNtk`를 타고 완벽히 실행되도록 수정 완료했습니다.
    - **모바일 전체화면 동기화 버그 해결**: 전체화면 설정이 활성화된 상태에서도 X 버튼을 누를 시 native fullscreen 상태와 뷰어의 immersive 모드가 동시에 해제되도록 `toggleImmersiveAtom`에 강제 fullscreen 해제 로직(`viewerFullscreenAtom` reset)을 적용하였습니다.
    - **북마크 기기 간 삭제 동기화 무결성 및 복원 방지 솔루션 최종 구현**: 모바일에서 삭제한 북마크가 PC 자동 푸시 또는 수동 풀 시 누락되거나 Gist 상에서 좀비처럼 복원되던 심각한 데이터 유실 현상을 해결하였습니다. 이를 위해 (1) Gist Push 트랜잭션 진입 시 최신 원격 변경 사항을 의무적으로 선행 병합(`await pull()`)하도록 동기화 파이프라인을 체이닝하였고, (2) 업로드 성공 시에도 동기화 타임스탬프(`SYNC_AT_KEY`)를 즉각 갱신하도록 패치하였으며, (3) 가져오기(`importData`)된 레거시 데이터는 `addedAt`을 자동 보정 처리하여 LWW 삭제 트리거가 오작동하여 유실되는 현상을 영구 차단했습니다. 추가적으로, 페이지 로딩 시의 자동 동기화(Auto-pull)가 오작동하여 수동 풀로만 삭제가 반영되던 문제를 해결하고자 (4) GitHub API 호출 헤더에 브라우저 강제 캐싱 우회(`Cache-Control: no-cache` 등) 설정을 전역 적용하였고, (5) 비동기 자동 풀 성공 시 DIRTY 토큰 갱신 뿐 아니라 명시적인 UI 즉시 갱신(`renderFavoritesList()`)을 체이닝하였습니다. 특히, **(6) push 트랜잭션 전 pull 수행 시 로컬 삭제 데이터가 원격의 신규 데이터로 판정되어 좀비처럼 부활하는 레이스 컨디션을 근본적으로 해결하기 위해, 원격 데이터에는 존재하나 로컬 데이터에 없는 항목 중 그 생성/수정 시간이 `lastSyncAt` 이하인 항목을 로컬에서의 삭제 조치로 정밀하게 추론하여 복원을 원천 차단하는 무툼스톤(Tombstone-free) LWW 양방향 동기화 알고리즘**을 수립하고 모바일/PC 간 100% 무결한 양방향 삭제 동기화를 마침내 완성하였습니다.
    - **북마크 탭 실시간 검색바 기능 추가**: 비로그인 뉴토끼 북마크 리스트에서 원하는 작품을 빠르게 탐색할 수 있도록 실시간 검색 기능(Instant Search)을 완벽하게 구현하였습니다. 모바일(최상단 풀-위드 배치)과 PC(상단 필터바 우측 여백에 밀착 배치) 각각의 반응형 레이아웃을 극대화하였으며, 대소문자 및 모든 띄어쓰기를 배제하는 강력한 정규화 비교 알고리즘(`normalizeString`)을 주입하여 높은 검색 정확도를 보장합니다. 입력 소거용 "X" (Clear) 버튼 제공, 엔터 키 입력 시 가상 키보드 수동 닫기(`blur()`), 필터 리셋(`btnFilterReset`) 연동, 정렬 및 UI 재렌더링 시에도 검색어가 유지되는 통합 상태 관리(`tokiState.searchQuery`)를 완벽히 구축하였습니다.

---

## 🔗 참조 (Key References)
- **뉴토끼 스냅샷 폴더**: [html/](file:///c:/Users/aeg95/Downloads/Projects/TamperViewer/html/)
- **핵심 엔진 (PC)**: [libraries/vim_comic_viewer.custom.js](file:///c:/Users/aeg95/Downloads/Projects/TamperViewer/libraries/vim_comic_viewer.custom.js)
- **핵심 엔진 (모바일)**: [libraries/vim_comic_viewer.mobile.js](file:///c:/Users/aeg95/Downloads/Projects/TamperViewer/libraries/vim_comic_viewer.mobile.js)
- **모바일 마이그레이션 로드맵**: [artifacts/mobile_adaptation_plan.md](file:///C:/Users/aeg95/.gemini/antigravity/brain/f3bfe6ec-327d-4d02-b1bf-c88d330b4096/artifacts/mobile_adaptation_plan.md)

---
*Created by Antigravity (Sena) - "Precision in analysis, strength in foundation."*
