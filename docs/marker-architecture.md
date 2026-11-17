# Toki Marker 헌법 및 아키텍처 명세 (`@tamper-viewer/toki-marker`)

## 1. 목적 함수(`Why`) 및 최상위 불변식(Constitutional Invariants)

`@tamper-viewer/toki-marker`(`packages/toki-marker` → `userscript/toki_marker.user.js`)는 도메인이 수시로 변경되는 웹툰·만화·소설 플랫폼(뉴토끼·마나토끼 계열) 위에서 **비로그인 로컬 퍼스트(Local-First) 열람 트래킹, CRDT 멀티디바이스 Gist 동기화, DLP 보안 시설 무패킷 압축 텍스트 브릿지(`TM1:`)**를 단일 IIFE 번들로 제공하는 유저스크립트이다.

| 불변식 ID | 하드 불변식 (Hard Invariant) | 위반 시 실패 양상 (Failure Boundary) |
| :--- | :--- | :--- |
| **INV-1 (Strict Sandbox Isolation)** | `@grant unsafeWindow` 및 호스트 `window` 전역 프로퍼티 노출을 일절 금지한다. 외부 네트워크 `@connect`는 `api.github.com`, `gist.githubusercontent.com` 2개 도메인으로만 제한하며, DOM에는 토큰 평문(`ghp_...`)을 절대 기록하지 않는다(`TokenCodec.mask`만 표시). | 호스트 페이지 스크립트/WASM에 의한 GitHub PAT 탈취 또는 `GM_xmlhttpRequest` 대리 호출(Privilege Escalation) |
| **INV-2 (DLP 0-Packet Hard Gate)** | `SECURITY_MODE_KEY === 'true'`(보안 시설 모드) 활성화 시 `TokiGist.getMode()`는 항상 `false`를 반환하고, `TokiGist.requestRaw` 입구에서 즉시 예외를 던져 **외부 HTTP 패킷 송출 0건**을 물리적으로 보장한다. 외부 CDN(`@require`/`@resource`) 역시 일절 사용하지 않는다. | 반도체 FAB 등 DLP 감시망에서의 비인가 외부 API/클라우드 트래픽 탐지 |
| **INV-3 (Shadow DOM & Non-Destructive Host Mount)** | 대시보드(`#my-local-bookmarks`)와 전역 모달·토스트(`#toki-overlay-host`)는 Open Shadow Root 내부에서 `Preact + @preact/signals`로만 렌더링한다. 호스트 페이지(상세 `.hero-v2-actions`, 뷰어 `.vw-bot-actions`) 주입 시에는 React 관리 노드를 `replaceChild`/`removeChild`로 파괴하지 않고 `display: none` 비파괴 은닉 + 별도 형제 노드를 삽입한다. | 호스트 CSS 역침투(`!important` 충돌), DOM XSS, 또는 React 19 Fiber 리컨실리에이션 `NotFoundError` 크래시 |
| **INV-4 (Commutative CRDT Sync Envelope v3)** | Gist(`toki_bookmarks_sync.json`), `TM1:` 텍스트 브릿지, JSON 파일 백업은 모두 단일 `TokiSyncEnvelopeV3` 스키마를 공유한다. 병합 함수 `joinBookmarkState`는 `lastSyncAt` 추측 없이 교환법칙($A \sqcup B = B \sqcup A$)·결합법칙·멱등성을 만족하며, 사용자 의도 클럭(`userActivityClock = max(addedAt, progAt, lastReadAt)`)이 묘비(`tombstones`)보다 작을 때만 삭제를 적용한다. | 오프라인 추가 북마크 증발, 백그라운드 스캔(`catAt`)으로 인한 삭제 작품 좀비 부활, 기기 간 열람 초기화 미전파 |
| **INV-5 (WAF-Safe Scanner & Strict Recovery)** | 백그라운드 스캐너는 크로스-오리진 GM 리스 락(`SCAN_LEASE_KEY`) 하에서 동작하며, `403`/`429`/Cloudflare 챌린지 또는 연속 5xx 감지 즉시 서킷 브레이커를 트립해 잔여 큐를 보존하고 쿨다운(`SCAN_COOLDOWN_UNTIL_KEY`)에 진입한다. 404 자동 승계는 정규화 제목이 정확히 일치하는 단일 후보일 때만 허용한다. | Cloudflare 차단 상태에서의 무한 자기-DDoS 재시도 루프 또는 무관한 단일 검색 결과로의 북마크 오폭 덮어쓰기 |

---

## 2. 단방향 5계층 모듈 DAG (`packages/toki-marker/src/`)

역방향 참조 및 순환 의존성(Cycle)은 금지된다: `core → {ui, services, parsers, infra, domain}`, `ui → {services, parsers, infra, domain}`, `services → {parsers, infra, domain}`, `infra → {parsers, domain}`, `parsers → {domain}`. `services`와 `parsers`에서 `ui`를 참조하는 것은 엄격히 금지된다.

```mermaid
flowchart TD
    Entry["index.ts"] --> Core["L5 Core<br/>app.ts · router.ts · page-observer.ts"]
    Core --> UI["L4 Shadow & Host UI<br/>shadow-host.tsx · state/ui-signals.ts · common/Icons.tsx<br/>favorites/DashboardApp.tsx · favorites/dashboard.ts<br/>modals/OverlayHost.tsx · modals/SyncCenterModal.tsx · modals/RecoveryModal.tsx<br/>injection/detail-button.ts · injection/viewer-button.ts"]
    Core --> Services["L3 Headless Services<br/>store.ts · crdt-merge.ts · db-mapper.ts<br/>gist-sync.ts · backup.ts · scanner.ts · preferences.ts"]
    UI --> Services
    Services --> Infra["L2 Infra Adapters<br/>gm-storage.ts · site-crawler.ts · compression.ts · token-codec.ts · event-bus.ts"]
    Infra --> Parsers["L1 Pure Parsers (Zero Network IO)<br/>next-rsc.ts · series.ts · episode.ts · date.ts · url.ts · sanitize.ts"]
    Services --> Parsers
    UI --> Parsers
    Parsers --> Domain["L0 Domain<br/>constants.ts · storage-keys.ts · bookmark.ts · sync.ts"]
    Infra --> Domain
    Services --> Domain
    UI --> Domain
```

| 계층 | 파일 | 단일 책임 및 핵심 계약 |
| :--- | :--- | :--- |
| **L0 Domain** | `constants.ts`, `storage-keys.ts`, `bookmark.ts`, `sync.ts` | 순수 타입·상수·스토리지 키·`TokiSyncEnvelopeV3` 스키마. IO 및 DOM 조작 금지 |
| **L1 Parsers** | `next-rsc.ts`, `series.ts`, `episode.ts`, `date.ts`, `url.ts`, `sanitize.ts` | **100% 무네트워크 순수 변환 함수**. Next.js `__next_f` Flight 스트림 AST 추출기(`NextRscAdapter`), 구형/신형 HTML 파서(`LegacyDomAdapter`), 날짜·회차 정규화, XSS/URL 새니타이저 |
| **L2 Infra** | `gm-storage.ts`, `site-crawler.ts`, `compression.ts`, `token-codec.ts`, `event-bus.ts` | `GM_*` 스토리지 + `GM_addValueChangeListener` 크로스-도메인 구독 + 리스 락, Dual-Adapter 페이지 크롤러, `CompressionStream`(`deflate-raw`) `TM1:` 코덱, 헤드리스 이벤트 버스 |
| **L3 Services** | `store.ts`, `crdt-merge.ts`, `db-mapper.ts`, `gist-sync.ts`, `backup.ts`, `scanner.ts`, `preferences.ts` | 인메모리 캐시 스토어 + 배치 플러시, CRDT v3 병합기(v1/v2 하위호환 언패커 포함), `ETag`(`If-None-Match` → `304` 무과금) 단일 패스 Gist 동기화, 서킷 브레이커 스캐너 |
| **L4 UI** | `shadow-host.tsx`, `ui-signals.ts`, `Icons.tsx`, `DashboardApp.tsx`, `SyncCenterModal.tsx`, `RecoveryModal.tsx`, `OverlayHost.tsx`, `detail-button.ts`, `viewer-button.ts` | Shadow DOM 테마(`data-theme`)·반응형 뷰포트(`matchMedia`) 미러링, 벡터 SVG 아이콘 시스템, Preact + Signals 반응형 대시보드(2열 그리드/1열 리스트)/모달/바텀시트/토스트, 호스트 상세·뷰어 비파괴 버튼 마운트 |
| **L5 Core** | `app.ts`, `router.ts`, `page-observer.ts` | 부트스트랩 오케스트레이션, `Navigation API` + `popstate` + `toki:viewer-navigate` 브릿지 + 경량 경로 감시 라우터 |

---

## 3. 핵심 런타임 메커니즘 및 대수적 불변식

### 3.1 Dual-Adapter 수집 파이프라인 (`NextRscAdapter` → `LegacyDomAdapter`)
1. **신형 Next.js App Router (`sbxh*.com`, `toki*.com`)**:
   - **상세 페이지 (`extractRscSeriesDetail`)**: HTML 내 모든 `self.__next_f.push([1, "..."])` 청크를 연결·복원하여 `EpisodeList`의 전체 `episodes` 배열을 단일 패스로 추출한다. 클라이언트 무한 스크롤(`IntersectionObserver`)로 인해 초기 `<ul>` DOM에 렌더링되지 않은 수백 개 과거 회차, 밀리초 단위 정확한 ISO 시각(`availableAt ?? publishedAt ?? createdAt`), 예약 공개(`availableAt > now` → `isPaid: true`), 점검/오류(`imagesStatus !== 2` → `isDisabled: true`, `#disabled`)를 추가 네트워크 요청 0회로 100% 복원한다.
   - **뷰어 페이지 (`extractRscViewerContext`)**: 뷰어 문서의 `__next_f` 내 `allEpisodes` 배열에서 현재 `episodeId`의 라벨, 최신화, 직후 회차(`nextEpLink`)를 즉시(<1ms) 계산하여 상세 페이지 재요청(`fetch('/manhwa/' + workId)`)을 완전히 생략한다(동일 작품 내 SPA 회차 이동 시에도 유효).
2. **구형 SSR / 소설 폴백 (`LegacyDomAdapter`)**:
   - `__next_f` 페이로드가 없는 구형 그누보드/PHP 미러(`newtoki*.org`, `manatoki*.org`) 및 일부 소설 페이지에서는 `parseDocumentEpisodes` + 페이지네이션 순회로 자동 폴백한다.

### 3.2 CRDT 상태 병합 대수 (`crdt-merge.ts`)
각 작품 레코드 $x$는 두 개의 직교 LWW(Last-Writer-Wins) 클럭을 가진다:
- **진도 클럭** $C_{\text{prog}}(x) = \max(x.\text{progAt}, x.\text{lastReadAt})$: 사용자의 회차 열람 또는 명시적 진도 초기화 시에만 갱신된다.
- **카탈로그 클럭** $C_{\text{cat}}(x) = \max(x.\text{catAt}, x.\text{exactUpdatedAt}, x.\text{latestUpdatedAt}, x.\text{addedAt})$: 스캐너 및 메타데이터 파싱 시 갱신된다.
- **사용자 의도 클럭** $C_{\text{user}}(x) = \max(x.\text{addedAt}, C_{\text{prog}}(x))$: 백그라운드 스캐너(`catAt`)와 무관한 순수 사용자 소유권 시각이다.

두 상태 $(B_A, T_A)$와 $(B_B, T_B)$의 병합 $(B', T') = (B_A, T_A) \sqcup (B_B, T_B)$는 각 키 $k$에 대해 다음과 같이 정의된다:
1. $t_k = \max(T_A[k] ?? 0, T_B[k] ?? 0)$
2. 후보 레코드 $m_k = B_A[k] \oplus B_B[k]$ (양쪽 존재 시 진도 필드는 $C_{\text{prog}}$ 승자, 카탈로그 필드는 $C_{\text{cat}}$ 승자, `addedAt`은 $\min$ 선택; 한쪽만 존재 시 해당 레코드)
3. 판정: $t_k > C_{\text{user}}(m_k)$이면 $T'[k] = t_k$ (삭제 확정), 그렇지 않으면 $B'[k] = m_k$ (생존 확정).

### 3.3 조건부 `ETag` Gist 동기화 및 인메모리 배치 스토어
- **Single-Pass Conditional Pull**: `TokiGist.pull()`은 저장된 `GIST_ETAG_KEY`를 `If-None-Match` 헤더로 전송한다. 원격 Gist가 변경되지 않았으면 GitHub API가 `304 Not Modified`를 반환하여 **API 레이트 리밋 쿼터 차감 0**으로 즉시 종료되며, `200 OK`일 때만 단일 응답에서 곧바로 CRDT 병합을 수행한다.
- **크로스-도메인 멀티탭 일관성**: `TokiStore`는 인메모리 스냅샷에서 $O(1)$로 읽기를 처리하고, 스캔 중에는 `batchFlush`(250ms 코얼레싱 + `pagehide`/스캔 종료 즉시 플러시)로 직렬화 오버헤드를 제거한다. `GM_addValueChangeListener`를 통해 `sbxh*.com` 탭과 `manatoki*.org` 탭 간에도 실시간으로 캐시 무효화 및 UI 시그널 갱신이 전파된다.

---

## 4. 패키지 간 연동 및 검증 명령어

### 4.1 `Toki Viewer` ↔ `Toki Marker` 이벤트 브리지
- `page-observer.ts`는 `Navigation API`(`navigatesuccess`), `popstate`, 경량 경로 비교와 함께 `toki-viewer`가 In-Place/SPA 회차 전환 시 발행하는 `toki:viewer-navigate` 커스텀 이벤트를 수신하여 열람 회차(`lastReadEp`)를 누락 없이 즉시 갱신한다.

### 4.2 검증 및 빌드 파이프라인
```powershell
# 타입 검증 (strict: true, 브라우저/테스트 분리 검증, 0 errors)
npm run typecheck:marker

# 단위·불변식·실증 픽스처·Shadow UI 테스트 (Vitest + happy-dom)
npm run test:marker

# 프로덕션 단일 유저스크립트 빌드 (-> userscript/toki_marker.user.js)
npm run build:marker
```
