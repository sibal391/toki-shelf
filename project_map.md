# 🗺️ Project Map: TamperViewer

## 📌 프로젝트 개요 (Overview)
이 프로젝트는 웹툰 및 커뮤니티 사이트의 기능을 확장하고 통합 뷰어를 제공하는 **UserScript** 저장소입니다.

- **주요 타겟 사이트**: 뉴토끼 ([https://sbxh1.com/](https://sbxh1.com/))
- **현재 상태**: 뉴토끼 전용 스크립트 고도화 및 분석에 집중하고 있습니다.

> [!IMPORTANT]
> 사이트의 DOM 구조 변화에 대응하기 위해 실제 페이지의 HTML 스냅샷을 보관하고 분석하는 프로세스를 포함합니다.

---

## 📂 디렉토리 구조 (Directory Catalogue)

### 1. `scripts/` - 유저스크립트 소스
- `뉴토끼 로컬 북마크.user.js`: 주력 스크립트로, 로컬 데이터와 연동하여 북마크 기능을 제공합니다.

### 2. `libraries/` - 핵심 라이브러리
- `vim_comic_viewer.custom.js`: 모든 뷰어의 기반이 되는 커스텀 렌더링 엔진입니다.

### 3. `html/` - DOM 분석용 스냅샷 저장소
이 폴더는 사이트 분석 및 디버깅을 위해 실제 페이지의 HTML 코드를 저장하는 용도입니다.

- **`html/뉴토끼/`**: 뉴토끼 사이트의 다양한 상태를 캡처한 핵심 데이터.
  - `노로그인_북마크탭.html`: 비로그인 시의 북마크 UI 구조 분석용.
  - `뉴토끼_만화_본문_*.html`: 실제 만화 이미지 노출 방식 및 뷰어 삽입 포인트 분석용.
  - `뉴토끼_만화_회차_*.html`: 회차 목록 및 네비게이션 구조 분석용.
  - `뉴토끼_만화_카테고리_업데이트.html`: 업데이트 목록 파싱 로직 테스트용.

---

## 🚀 유지보수 전략 (Maintenance)

### 🔍 DOM 구조 분석 및 대응
1. 사이트 작동이 이상할 경우, 브라우저에서 해당 페이지의 HTML을 저장하여 `html/뉴토끼/` 폴더에 업데이트합니다.
2. 저장된 스냅샷과 현재 `scripts/`의 파싱 로직을 비교하여 수정 사항을 도출합니다.
3. `vim_comic_viewer` 라이브러리와의 호환성을 테스트합니다.

---

## 🔗 참조 (Key References)
- **뉴토끼 스냅샷 폴더**: [html/뉴토끼/](file:///c:/Users/aeg95/Downloads/Projects/TamperViewer/html/%EB%89%B4%ED%8%EB%81%BC/)
- **핵심 엔진**: [libraries/vim_comic_viewer.custom.js](file:///c:/Users/aeg95/Downloads/Projects/TamperViewer/libraries/vim_comic_viewer.custom.js)

---
*Created by Antigravity (Sena) - "Precision in analysis, strength in foundation."*
