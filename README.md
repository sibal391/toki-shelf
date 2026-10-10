# TamperViewer

뉴토끼 및 마나토끼 웹 환경을 개선하고 북마크, 뷰어 편의기능을 제공하는 고성능 유저스크립트 모음 및 모노레포 프로젝트입니다.

---

## 📌 주요 유저스크립트 현황

| 스크립트 | 대상 패키지 | 배포 파일 | 현재 상태 |
| :--- | :--- | :--- | :--- |
| **토끼 마커 (Toki Marker)** | `packages/toki-marker` | `userscript/toki_marker.user.js` | ✅ **Vite 모듈화 완료** |
| **토끼 뷰어 데스크톱 (Toki Viewer Desktop)** | `packages/toki-viewer-desktop` (예정) | `userscript/toki_viewer_desktop.user.js` | ⏳ 모듈화 전환 대기 |
| **토끼 뷰어 모바일 (Toki Viewer Mobile)** | `packages/toki-viewer-mobile` (예정) | `userscript/toki_viewer_mobile.user.js` | ⏳ 모듈화 전환 대기 |
| **광고 제거기 (Toki Ad Remover)** | `packages/toki-ad-remover` (예정) | `userscript/Toki_Ad_Remover.user.js` | ⏳ 모듈화 전환 대기 |
| **개발자 도구 잠금 해제기 (DevTools Unlocker)** | `packages/toki-devtools-unlocker` (예정) | `userscript/Toki_DevTools_Unlocker.user.js` | ⏳ 모듈화 전환 대기 |

---

## 🏗️ 아키텍처 및 계통도

본 프로젝트는 수천 줄 규모의 유저스크립트 스파게티 코드를 해소하고 유지보수성을 극대화하기 위해 **`npm workspaces` + `vite-plugin-monkey`** 기반의 모노레포로 전환되었습니다.

- **상세 계통도 및 레이어 설계:** [docs/architecture.md](docs/architecture.md) 참고
- **8대 계층 아키텍처:**
  1. `styles/`: 독립 CSS 분리
  2. `config/`: 불변 상수 및 스토리지 키
  3. `types/`: 엄격한 TypeScript 타입 인터페이스
  4. `storage/`: GM 스토리지 및 AES 암호화 추상화
  5. `parser/`: 순수 함수 파서 (에피소드, 날짜, URL)
  6. `services/`: 핵심 비즈니스 로직 (Gist Web Locks, 동시성 15 큐 스캐너)
  7. `ui/`: 대시보드 및 DOM 주입 컴포넌트
  8. `core/`: 라이프사이클 및 전역 인터페이스 노출

---

## 🚀 개발 및 빌드 (Development & Build)

### 요구사항
- Node.js 20+
- npm 10+

### 설치
```bash
npm install
```

### 전체 타입 검사
```bash
npx tsc --noEmit
```

### 스크립트별 빌드
```bash
# 토끼마커 빌드 (산출물: userscript/toki_marker.user.js)
npm run build:marker
```

---

## 📜 라이선스
MIT License
