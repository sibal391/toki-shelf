# TamperViewer

뉴토끼 및 마나토끼 웹 환경을 개선하고 로컬 퍼스트 북마크 트래킹과 고성능 만화·웹툰 뷰어를 제공하는 유저스크립트 모노레포 프로젝트입니다.

---

## 📌 주요 유저스크립트 현황

| 스크립트 | 대상 패키지 | 배포 산출물 | 아키텍처 상태 |
| :--- | :--- | :--- | :--- |
| **토끼 마커 (Toki Marker)** | `packages/toki-marker` | `userscript/toki_marker.user.js` | ✅ **CRDT v3 · Next RSC 어댑터 · Shadow DOM (Preact)** |
| **토끼 뷰어 (Toki Viewer)** | `packages/toki-viewer` | `userscript/toki_viewer.user.js` | ✅ **PC·모바일 통합 · 무의존성 TS · Shadow DOM** |
| **레거시 유틸 스크립트** | - | `userscript/legacy/*.user.js` | 📦 아카이브 |

---

## 🏗️ 아키텍처 명세

- **모노레포 개요**: [docs/architecture.md](docs/architecture.md)
- **토끼 마커 상세 명세**: [docs/marker-architecture.md](docs/marker-architecture.md) (`packages/toki-marker/AGENTS.md`)
- **토끼 뷰어 상세 명세**: [docs/viewer-architecture.md](docs/viewer-architecture.md)

---

## 🚀 개발, 검증 및 빌드 (Development & Verification)

### 요구사항
- Node.js 20+
- npm 10+

### 의존성 설치
```bash
npm install
```

### 토끼 마커 (`@tamper-viewer/toki-marker`)
```bash
# 엄격 타입 검사 (strict: true)
npm run typecheck:marker

# 단위·픽스처·CRDT·Shadow UI 테스트 (Vitest)
npm run test:marker

# 배포용 유저스크립트 빌드 (산출물: userscript/toki_marker.user.js)
npm run build:marker
```

### 토끼 뷰어 (`@tamper-viewer/toki-viewer`)
```bash
npm run typecheck:viewer
npm run test:viewer
npm run build:viewer
```

---

## 📜 라이선스
MIT License
