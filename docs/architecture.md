# TamperViewer 아키텍처 및 모노레포 개요 (Architecture Overview)

본 문서는 `TamperViewer` 모노레포의 전체 레이아웃과 각 유저스크립트 패키지의 아키텍처 명세 진입점을 정의합니다.

---

## 1. 모노레포 디렉터리 구조 (Monorepo Layout)

```text
TamperViewer/
├── package.json                          # 루트 npm workspaces 및 패키지별 스크립트 관리
├── docs/
│   ├── architecture.md                   # 모노레포 전체 구조 및 패키지 인덱스 (본 문서)
│   ├── marker-architecture.md            # 토끼마커 헌법·CRDT·Dual-Adapter·Shadow UI 명세
│   └── viewer-architecture.md            # 토끼뷰어 헌법·기하 엔진·이미지 큐·이벤트 브리지 명세
├── packages/
│   ├── toki-marker/                      # [완료] 토끼마커 (Preact + Signals + Shadow DOM + CRDT v3)
│   │   ├── AGENTS.md                     # 에이전트 작업 헌법 및 검증 게이트
│   │   ├── package.json
│   │   ├── tsconfig.json                 # 순수 브라우저 strict: true 설정
│   │   ├── vite.config.ts                # vite-plugin-monkey 단일 번들 설정
│   │   ├── src/                          # 단방향 5계층 (domain/parsers/infra/services/ui/core)
│   │   └── tests/                        # Vitest + happy-dom 실증 픽스처 및 불변식 테스트
│   └── toki-viewer/                      # [완료] 토끼뷰어 (PC·모바일 통합 순수 TS + Shadow DOM)
│       ├── package.json
│       ├── vite.config.ts
│       ├── src/                          # 단방향 5계층 (domain/infra/adapters/services/ui/core)
│       └── tests/                        # Vitest + jsdom 단위·통합 테스트
└── userscript/                           # GreasyFork / 로컬 설치용 단일 파일 빌드 산출물
    ├── toki_marker.user.js               # 토끼마커 배포 번들
    ├── toki_viewer.user.js               # 토끼뷰어 통합 배포 번들
    └── legacy/                           # 아카이브된 구형 단독 스크립트
```

---

## 2. 패키지별 상세 아키텍처 문서

각 패키지의 헌법적 불변식(Constitutional Invariants), 모듈 DAG, 상태 머신 및 데이터 스키마는 아래 전용 명세서에서 관리합니다.

- **토끼 마커 (`@tamper-viewer/toki-marker`)**: [docs/marker-architecture.md](./marker-architecture.md)
  - **핵심 구조**: `unsafeWindow` 무노출 완전 샌드박스 격리, Next.js `__next_f` RSC 페이로드 + 레거시 DOM Dual-Adapter 수집기, Gist·`TM1:`·파일 백업 통합 CRDT Sync Envelope v3 + `ETag`(`304` 무과금) 동기화, DLP 보안 시설 0-패킷 하드 게이트, Shadow DOM 기반 `Preact + @preact/signals` 선언형 UI.
- **토끼 뷰어 (`@tamper-viewer/toki-viewer`)**: [docs/viewer-architecture.md](./viewer-architecture.md)
  - **핵심 구조**: 외부 런타임 의존성 0개 PC·모바일 적응형 통합 뷰어, Viewport-First 우선순위 이미지 큐, $O(\log N)$ 이진 탐색 스크롤 기하 엔진, 무중단 Fullscreen SPA 회차 이동 및 `toki:viewer-navigate` 이벤트 브리지.

---

## 3. 패키지 간 연동 계약 (`Toki Viewer` ↔ `Toki Marker`)

두 유저스크립트는 전역 네임스페이스(`unsafeWindow`) 오염이나 코드 결합 없이 브라우저 이벤트만으로 느슨하게 연동됩니다.
- **회차 이동 동기화**: `toki-viewer`가 회차 전환 완료 시 `popstate` 및 `CustomEvent('toki:viewer-navigate')`를 발행하면, `toki-marker`의 `page-observer.ts`가 이를 수신하여 즉시 `lastReadEp`와 다음화(`nextEpLink`)를 비블로킹으로 갱신합니다.
