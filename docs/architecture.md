# TamperViewer 아키텍처 및 모듈 계통도 (Architecture & Hierarchy)

본 문서는 TamperViewer 프로젝트의 모노레포 구조 및 모듈화된 유저스크립트(`packages/toki-marker`)의 계층별 아키텍처와 의존성 계통도를 정의합니다.

---

## 1. 모노레포 전체 구조 (Monorepo Layout)

```
TamperViewer/
├── package.json                          # 루트 npm 워크스페이스 관리 ("packages/*")
├── tsconfig.json                         # 전역 TypeScript 설정 및 Path Alias (@/*)
├── docs/
│   └── architecture.md                   # 시스템 아키텍처 및 계통도 (본 문서)
├── packages/
│   ├── toki-marker/                      # [전환 완료] 토끼마커 모듈형 소스
│   │   ├── package.json                  # 패키지 빌드 스크립트 및 버전 메타데이터
│   │   ├── vite.config.ts                # vite-plugin-monkey 빌드 및 헤더 설정
│   │   └── src/                          # 8대 계층 TypeScript 소스 코드
│   ├── toki-viewer-desktop/              # [예정] 데스크톱 뷰어 모듈
│   ├── toki-viewer-mobile/               # [예정] 모바일 뷰어 모듈
│   ├── toki-ad-remover/                  # [예정] 광고 제거 모듈
│   └── toki-devtools-unlocker/           # [예정] 개발자도구 잠금 해제 모듈
└── userscript/                           # 빌드 산출물 배포 디렉터리
    ├── toki_marker.user.js               # vite-plugin-monkey 빌드 최종본 (배포용)
    ├── toki_viewer_desktop.user.js
    ├── toki_viewer_mobile.user.js
    ├── Toki_Ad_Remover.user.js
    └── Toki_DevTools_Unlocker.user.js
```

---

## 2. 토끼마커(Toki Marker) 8대 계층 계통도 (Dependency Hierarchy)

토끼마커는 관심사 분리(Separation of Concerns)와 단방향 의존성 흐름을 엄격히 준수하여 8개 계층으로 구조화되어 있습니다.

```mermaid
flowchart TD
    subgraph L8["Layer 8: Entry & Lifecycle"]
        Entry["src/index.ts<br/>(엔트리포인트)"] --> App["src/core/app.ts<br/>(앱 오케스트레이션)"]
        App --> Router["src/core/router.ts<br/>(페이지 라우터)"]
        App --> Observer["src/core/page-observer.ts<br/>(SPA DOM 감시)"]
    end

    subgraph L7["Layer 7: UI Components"]
        UI_Viewer["src/ui/injection/viewer-button.ts<br/>(뷰어 내 북마크 주입)"]
        UI_Detail["src/ui/injection/detail-button.ts<br/>(작품 상세 이어보기 버튼)"]
        UI_Fav["src/ui/favorites/dashboard.ts<br/>(즐겨찾기 대시보드)"]
        UI_Filter["src/ui/favorites/filter-bar.ts<br/>(필터 및 탭 제어)"]
        UI_Card["src/ui/favorites/card-builder.ts<br/>(카드 HTML 렌더링)"]
        UI_Stats["src/ui/favorites/stats-bar.ts<br/>(스캔/동기화 상태바)"]
        UI_Modal["src/ui/common/modal.ts<br/>(공통 모달)"]
        UI_Toast["src/ui/common/toast.ts<br/>(알림 토스트)"]
        UI_GistModal["src/ui/common/gist-settings-modal.ts<br/>(Gist 설정창)"]
        UI_Recovery["src/ui/recovery/recovery-modal.ts<br/>(미승계 복구 모달)"]

        UI_Fav --> UI_Filter
        UI_Fav --> UI_Card
        UI_Fav --> UI_Stats
    end

    subgraph L6["Layer 6: Services & Business Logic"]
        Store["src/services/store.ts<br/>(북마크 메모리/캐시 관리)"]
        Scanner["src/services/scanner.ts<br/>(동시성 15 큐 최신화 스캐너)"]
        GistSync["src/services/gist-sync.ts<br/>(Gist Web Locks 동기화)"]
        Backup["src/services/backup.ts<br/>(스냅샷 백업 및 복원)"]
        Prefs["src/services/preferences.ts<br/>(사용자 설정 관리)"]
    end

    subgraph L5["Layer 5: Pure Parsers"]
        SeriesParser["src/parser/series-parser.ts<br/>(작품 파서)"]
        EpParser["src/parser/episode-parser.ts<br/>(회차 번호 파서)"]
        DateParser["src/parser/date-parser.ts<br/>(상대 시간 파서)"]
        UrlParser["src/parser/url-parser.ts<br/>(URL 및 카테고리 판별)"]
    end

    subgraph L4["Layer 4: Storage Abstraction"]
        GMStorage["src/storage/gm-storage.ts<br/>(GM_* API 추상화)"]
        Crypto["src/storage/crypto.ts<br/>(AES 암호화/복호화)"]
        DbMapper["src/storage/db-mapper.ts<br/>(직렬화/역직렬화)"]
    end

    subgraph L3["Layer 3: Types & Contracts"]
        TypeBookmark["src/types/bookmark.ts<br/>(BookmarkItem, DB 스키마)"]
        TypeSync["src/types/sync.ts<br/>(GistPayload, 동기화 상태)"]
    end

    subgraph L2["Layer 2: Constants & Configuration"]
        ConstIDs["src/config/constants.ts<br/>(DOM ID, CSS 클래스)"]
        ConstKeys["src/config/storage-keys.ts<br/>(스토리지 키 일원화)"]
    end

    subgraph L1["Layer 1: Design & Styles"]
        StyleCSS["src/styles/marker.css<br/>(독립 스타일시트)"]
    end

    Router --> UI_Viewer
    Router --> UI_Detail
    Router --> UI_Fav
    UI_Viewer --> Store
    UI_Detail --> Store
    UI_Fav --> Store
    UI_Fav --> Scanner
    UI_Fav --> GistSync
    Scanner --> Store
    Scanner --> EpParser
    GistSync --> DbMapper
    GistSync --> Crypto
    Store --> DbMapper
    DbMapper --> GMStorage
    App --> StyleCSS
```

---

## 3. 계층별 상세 역할 (Layer Details)

| 계층 | 주요 모듈 | 역할 및 설계 의도 |
| :--- | :--- | :--- |
| **L1. Styles** | `marker.css` | 370줄에 달하던 인라인 문자열 스타일을 완전 분리. 빌드 타임에 Vite가 파싱하여 유저스크립트 헤더 하단에 압축 주입(`_css`) |
| **L2. Config** | `constants.ts`, `storage-keys.ts` | 하드코딩된 DOM 선택자, ID, 스토리지 키 불변 상수를 일원화하여 오탈자 및 변경 리스크 차단 |
| **L3. Types** | `bookmark.ts`, `sync.ts` | 북마크 항목(`BookmarkItem`), 카테고리(`CategoryKey`), Gist 페이로드 인터페이스 엄격 정의 |
| **L4. Storage** | `gm-storage.ts`, `crypto.ts`, `db-mapper.ts` | Tampermonkey `GM_getValue`/`GM_setValue` 격리 래퍼, AES Gist 암호화, 데이터 직렬화 전담 |
| **L5. Parsers** | `url-parser.ts`, `date-parser.ts`, `episode-parser.ts`, `series-parser.ts` | 사이트 DOM 의존성을 격리한 순수 함수 단위 파서. 회차 번호 추출 및 상대 시간(예: '3시간 전') 파싱 |
| **L6. Services** | `store.ts`, `gist-sync.ts`, `scanner.ts`, `backup.ts` | 핵심 비즈니스 로직. 동시성 15 제한 비동기 큐 스캐너, `navigator.locks` 기반 Gist 동시성 제어, BroadcastChannel 탭 간 동기화 |
| **L7. UI** | `dashboard.ts`, `viewer-button.ts`, `detail-button.ts`, `modal.ts` | 즐겨찾기 대시보드 렌더링(608줄 거대 함수를 4개 모듈로 세분화) 및 뷰어/상세 페이지 내 버튼 동적 주입 |
| **L8. Core** | `router.ts`, `page-observer.ts`, `app.ts`, `index.ts` | MutationObserver 기반 동적 DOM 감시, URL 해시 및 경로 라우팅, `unsafeWindow` 전역 네임스페이스 하위 호환성 노출 |

---

## 4. 하위 호환성 및 외부 인터페이스 (Public Interfaces)

타 스크립트(토끼뷰어 등) 및 브라우저 콘솔 디버깅과의 호환성을 위해 `unsafeWindow`에 다음 인터페이스를 완벽히 노출합니다:
- `unsafeWindow.TokiStore`: 북마크 CRUD 및 실시간 변경 이벤트 리스너
- `unsafeWindow.TokiView`: 뷰어/상세/대시보드 UI 주입 및 렌더링 트리거
- `unsafeWindow.TokiParser`: 회차 및 작품 파싱 유틸리티
- `unsafeWindow.TokiGist`: Gist 클라우드 동기화(Push/Pull/설정) 인스턴스
- `unsafeWindow.TokiScanner`: 전 회차 비동기 스캐너 인스턴스
- `unsafeWindow.TokiStorage`: GM 스토리지 추상화 계층
