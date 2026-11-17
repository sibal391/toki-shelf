# Toki Viewer 헌법 및 아키텍처 명세 (`@tamper-viewer/toki-viewer`)

## 1. 목적 함수(`Why`) 및 최상위 불변식(Constitutional Invariants)

`@tamper-viewer/toki-viewer`(`packages/toki-viewer` → `userscript/toki_viewer.user.js`)는 뉴토끼·마나토끼의 신형 Next.js App Router(`sbxh*.com`, `toki*.com`) 및 구형 SSR 테마(`newtoki*.org`, `manatoki*.org`) 위에서 동작하는 **외부 런타임 의존성 0개(Zero External Runtime Dependency) PC·모바일 통합 만화·웹툰 뷰어**이다.

| 불변식 ID | 하드 불변식 (Hard Invariant) | 위반 시 실패 양상 (Failure Boundary) |
| :--- | :--- | :--- |
| **INV-1 (Zero External Fetch)** | `@require`·`@resource`·외부 CDN/Gist 런타임 로드를 일절 금지하며 단일 IIFE 번들로 완결한다. | CSP 차단, Gist 레이트리밋, AMD `define.amd` 전역 오염 발생 |
| **INV-2 (Shadow DOM Isolation)** | 뷰어 오버레이 DOM·CSS 전체는 `#toki-viewer-shadow-host`의 Open Shadow Root 내부에만 마운트한다. 호스트 DOM 변경은 상단 트리거 버튼(`.vw-top-viewer-trigger`)과 창 모드 스크롤 잠금 `<style id="toki-viewer-body-lock">` 2종으로 한정한다. | 호스트 CSS(`img { max-width }`, `z-index`) 역침투 또는 페이지 기본 스크롤 마비 |
| **INV-3 (Read-Only Sandbox Bridge)** | 유저스크립트 Isolated World 유지(`@grant GM_*`, `@grant unsafeWindow`). `unsafeWindow`에는 프로퍼티 기록·함수 노출을 절대 금지하며, `modern-adapter.ts`에서 페이지 월드 DOM 노드의 `__reactFiber$`·`wrappedJSObject` 읽기 전용 탐색에만 사용한다. | 악성 호스트 스크립트의 `GM_xmlhttpRequest` 권한 탈취(Privilege Escalation) |
| **INV-4 (Lazy Mount & Idle Cost = 0)** | 비뷰어 라우트(목록·작품홈·검색)에서는 이미지 큐·뷰어 DOM·스크롤 엔진을 생성하지 않는다. 회차 뷰어 진입 시에도 사용자가 `i` / `📖`로 열거나 직전 회차에서 몰입 상태(`vim_comic_viewer.was_immersive = "true"`)였을 때만 활성화한다. | 목록 탐색 시 불필요한 메모리 점유 및 호스트 레이아웃 간섭 |
| **INV-5 (Ad-Gate Safe Extraction)** | 호스트의 `AdAckBeacon` / `ad_guard.wasm` / `/api/manhwa-images` 서명 흐름을 우회·변조하지 않고, 호스트가 정상 복호화한 React Fiber 상태(`state === 'ready'`, `complete !== false`) 또는 정제된 DOM 이미지만 추출한다. | 서버 측 비정상 요청 감지·IP 차단 또는 로딩 전 도박 배너 28장 오인 추출 |

---

## 2. 단방향 5계층 모듈 DAG (`packages/toki-viewer/src/`)

역방향 참조 및 순환 의존성(Cycle)은 금지된다: `core → {ui, services, adapters, infra, domain}`, `ui → {services, domain}`, `services → {infra, domain}`, `adapters → {infra, domain}`, `infra → {domain}`.

```mermaid
flowchart TD
    Entry["index.ts"] --> Core["L5 Core<br/>app.ts · input-controller.ts · navigation.ts"]
    Core --> UI["L4 Shadow UI<br/>viewer-dom.ts · settings-modal.ts · toast.ts · trigger-button.ts · icons.ts"]
    Core --> Services["L3 Services<br/>store.ts · image-queue.ts · scroll-geometry.ts · webtoon-engine.ts · downloader.ts"]
    Core --> Adapters["L2 Site Adapters<br/>index.ts · modern-adapter.ts · legacy-adapter.ts · url-guard.ts"]
    UI --> Services
    Services --> Infra["L1 Infra<br/>gm-bridge.ts · zip-builder.ts"]
    Adapters --> Infra
    UI --> Domain["L0 Domain<br/>types.ts · defaults.ts · device.ts · i18n.ts"]
    Services --> Domain
    Adapters --> Domain
    Infra --> Domain
```

| 계층 | 파일 | 단일 책임 및 핵심 계약 |
| :--- | :--- | :--- |
| **L0 Domain** | `types.ts`, `defaults.ts`, `device.ts`, `i18n.ts` | 순수 타입·상수·기하/포인터 폼팩터 판별(`detectDeviceUIMode`)·다국어 사전. DOM 변경 및 `GM_*` 호출 금지 |
| **L1 Infra** | `gm-bridge.ts`, `zip-builder.ts` | 동기 `GM_getValue`/`GM_setValue` + 탭 간 `GM_addValueChangeListener` 래퍼, `GM_xmlhttpRequest` 바이너리 페처, 순수 TS CRC32 + PKZIP Store(`compression = 0`) 빌더 |
| **L2 Adapters** | `url-guard.ts`, `modern-adapter.ts`, `legacy-adapter.ts`, `index.ts` | 라우트 정규식 판별(`parseComicEpisodeRoute`), 배너·플레이스홀더 URL 필터, 신형 Fiber/DOM 추출기, 구형 SSR/In-place 패처 |
| **L3 Services** | `store.ts`, `image-queue.ts`, `scroll-geometry.ts`, `webtoon-engine.ts`, `downloader.ts` | 토픽 기반 반응형 스토어, Viewport-First 우선순위 이미지 큐, `O(log N)` 이진 탐색 스크롤 기하 엔진, 60fps rAF 웹툰 스크롤러, 병렬 ZIP 다운로더 |
| **L4 UI** | `viewer-dom.ts`, `settings-modal.ts`, `toast.ts`, `trigger-button.ts`, `icons.ts` | Shadow DOM 렌더링, 인덱스 단위 슬롯 부분 갱신(`page-item`), PC 좌하단 컨트롤 / 모바일 하단 도크 동적 전환 |
| **L5 Core** | `app.ts`, `input-controller.ts`, `navigation.ts` | 몰입/전체화면 상태 머신, 캡처 단계(`capture: true`) 입력 선점기, SPA/In-place 라우트 감시 및 `toki:viewer-navigate` 브리지 발행 |

---

## 3. 핵심 런타임 메커니즘 및 대수적 불변식

### 3.1 PC / 모바일 환경 적응형 이원화 결정식
- 유효 UI 모드 결정 함수:
  $$\text{EffectiveUIMode} = \begin{cases} \text{prefs.uiMode} & \text{if } \text{prefs.uiMode} \in \{\text{'desktop'}, \text{'mobile'}\} \\ \text{detectDeviceUIMode()} & \text{if } \text{prefs.uiMode} = \text{'auto'} \end{cases}$$
- `detectDeviceUIMode()`: `navigator.userAgentData.mobile` ∨ 모바일 UA 정규식 ∨ `(pointer: coarse && maxTouchPoints > 0 && min(vw, vh) <= 960)`이면 `'mobile'`, 그 외 `'desktop'`.
- 1P/2P 단면 강제 기본값(`forceSinglePage`):
  $$\text{EffectiveForceSinglePage} = \text{prefs.forceSinglePage} ?? (\text{EffectiveUIMode} === \text{'mobile'})$$
  사용자가 설정 모달 또는 모바일 하단 바 `1P`/`2P` 버튼을 토글하면 `prefs.forceSinglePage`가 명시적 `boolean`으로 저장되어 `singlePageCount`보다 우선 적용된다.
- 웹툰 컨테이너 폭 공식(`computeWebtoonContainerWidthCss`):
  - `mobile`: `${webtoonWidth}%` (`30% ~ 200%`)
  - `desktop`: `webtoonWidth <= 100 ? min(100%, ${webtoonWidth * 8}px) : ${webtoonWidth * 8}px` (`800px` 기본, `>100%` 시 뷰포트 폭 초과 확대 허용)

### 3.2 신형 뉴토끼(`modernAdapter`) 추출 상태 머신 및 배너 방어벽
신형 사이트(`sbxh*.com`)의 초기 SSR HTML 및 `__next_f` 페이로드에는 본문 이미지 대신 도박 배너 28장(`[data-br="1"]`, `[data-bs="1"]`, `i.toonflix.app/board_uploads/*.png`)과 `.novel-loading` 스피너만 존재하며, `AdAckBeacon` 완료 후 `/api/manhwa-images` 응답으로 React `images` 상태가 수화(Hydration)된다.

```mermaid
stateDiagram-v2
    [*] --> CheckMaintenance: extractImages()
    CheckMaintenance --> Maintenance: 점검 텍스트 + .vw-imgs 부재
    CheckMaintenance --> InspectFiber: 정상 페이지
    InspectFiber --> Pending: Fiber images 미완성 (complete === false / novel-loading 존재)
    InspectFiber --> Ready: Fiber images 확보 & 노이즈 필터 통과
    InspectFiber --> InspectCleanDom: 샌드박스 경계로 Fiber 미접근 & novel-loading 소멸
    InspectCleanDom --> Ready: .vw-imgs img (not [data-br]/[data-bs]/[data-bp]) 확보
    InspectCleanDom --> Pending: 유효 원고 0장
```

- **탐색 우선순위 불변식**: `findFiberTarget`은 반드시 `['.vw-imgs', '.vw-spread', '.vw-root', '.vw-main']` 순차 루프로 가장 안쪽 컨테이너부터 매칭해야 한다. 단일 결합 셀렉터 `querySelector('.vw-imgs, .vw-root')`는 DOM 전위 순회(Pre-order) 특성상 상위 `.vw-root`를 먼저 반환하여 하위 컴포넌트의 Fiber `memoizedState` 탐색 깊이를 초과시킬 수 있다.

### 3.3 Viewport-First 우선순위 이미지 큐 (`ConcurrentImageQueue`)
동시성 $C = 3$ 슬롯이 빌 때마다 대기열 작업 $t$ 중 비용 함수 $\text{Cost}(t)$가 최소인 작업을 디큐한다($f = \text{focusIndex}$):

$$\text{Cost}(t) = \begin{cases} -1000 + t.\text{retryCount} & \text{if } t.\text{isRetry} \land t.\text{retryCount} > 0 \\ t.\text{index} - f & \text{if } t.\text{index} \ge f \\ 2 \cdot |t.\text{index} - f| + 0.5 & \text{if } t.\text{index} < f \end{cases}$$

- 수동 재시도(`retryPage`)가 최우선 실행되며(`_retry=N` 캐시 우회 쿼리 부착), 일반 로딩은 현재 보고 있는 페이지 $f, f+1, f+2$를 직전 페이지 $f-1$(비용 $2.5$)보다 먼저 로드한다.
- 사용자가 스크롤할 때마다 `ViewerDom.recordAndSyncScroll` → `imageQueue.setFocusIndex(Math.floor(middle))`로 $f$가 실시간 갱신된다.

### 3.4 `O(log N)` 스크롤 기하 엔진 (`scroll-geometry.ts`)
- 플렉스 행(`vcv-page`)들의 세로 좌표(`rect.y`)는 인덱스 증가에 따라 단조 비감소(Monotonic Non-Decreasing)한다.
- `findCenterCrossingRow(elements, viewportHeight)`는 이진 탐색으로 뷰포트 중앙선 $y_c = H / 2$를 가로지르는 요소를 $\lceil \log_2 N \rceil$ 회 이하의 `getBoundingClientRect()` 호출로 찾은 뒤, 좌우 인접 형제만 확장하여 2P 스프레드 행 전체를 반환한다.

### 3.5 캡처 단계 키 선점 및 무중단 Fullscreen SPA 회차 이동
- 신형 뉴토끼 호스트 번들은 `window` 버블 단계 `keydown` 리스너에서 `ArrowLeft`/`ArrowRight` 입력 시 `window.location.assign(...)`(전체 페이지 하드 리로드 → 브라우저 Fullscreen 강제 종료)을 호출한다.
- 반면 `.vw-act[aria-label="다음화"]` 앵커 클릭은 Next.js `<Link>` 소프트 SPA 라우팅(`history.pushState`)을 수행하므로 `document.body` 직속 `#toki-viewer-shadow-host`의 Fullscreen 세션이 끊기지 않고 유지된다.
- 따라서 `ViewerInputController`는 반드시 `window.addEventListener('keydown', ..., { capture: true })`로 등록하고 처리된 단축키마다 `event.stopImmediatePropagation()`을 호출해 호스트의 하드 리로드 리스너를 원천 차단한 뒤 `adapter.getNavigationButton(dir).click()`(신형) 또는 `fetchSeriesUrls` In-place 교체(구형)를 실행한다.

---

## 4. 패키지 간 이벤트 브리지 계약 (`Toki Viewer` ↔ `Toki Marker`)

`toki-viewer`와 `toki-marker`는 런타임 코드 결합 없이 브라우저 표준 이벤트 2종으로만 동기화된다:

1. **표준 라우팅 이벤트**:
   - 신형 SPA 이동 시 Next.js 라우터가 `Navigation API`(`navigatesuccess`) 및 History 상태를 갱신한다.
   - 구형 In-place 회차 이동 시 `legacyAdapter.applySeriesDom`이 `history.pushState(null, '', targetUrl)` 직후 `window.dispatchEvent(new PopStateEvent('popstate'))`를 발행하여 `toki-marker`의 `page-observer`가 즉시 `lastReadEp`를 갱신하도록 보장한다.
   - 구형 `.theme-viewer-nav` 교체 시 기존 `.toki-go-bookmark` / `#toki-go-bookmark` 노드를 보존·재이식한다.
2. **명시적 커스텀 이벤트 (`toki:viewer-navigate`)**:
   - 원고 배열 로드가 완료될 때마다(`applyChapterUrls`) `window`에 `CustomEvent<TokiViewerNavigateDetail>('toki:viewer-navigate')`를 1회 발행한다.
   ```ts
   interface TokiViewerNavigateDetail {
     pathname: string;              // 예: "/webtoon/12345/67"
     category: 'webtoon' | 'manhwa';
     workId: string;
     episodeId: string;
     documentTitle: string;
   }
   ```

---

## 5. 스토리지 스키마 호환성 및 검증 명령어

### 5.1 GM 스토리지 키 (기존 설정 100% 하위 호환)
- `vim_comic_viewer.preferences.ntk-manga` / `vim_comic_viewer.preferences.ntk-webtoon`: JSON 직렬화 `Partial<ViewerPreferences>` (`uiMode`, `forceSinglePage` 확장 필드 포함)
- `vim_comic_viewer.keybindings.ntk-manga` / `vim_comic_viewer.keybindings.ntk-webtoon`: JSON 직렬화 `Partial<KeyBindingsMap>`
- `sessionStorage['vim_comic_viewer.was_immersive']`: 하드 리로드 폴백 시 몰입 세션 자동 복원 플래그 (`"true"` / `"false"`)

### 5.2 검증 및 빌드 파이프라인
```powershell
# 타입 검증 (strict: true, 0 errors)
npm run typecheck:viewer

# 단위·통합 불변식 테스트 (Vitest + jsdom)
npm run test:viewer

# 프로덕션 단일 유저스크립트 번들 빌드 (-> userscript/toki_viewer.user.js)
npm run build:viewer
```
