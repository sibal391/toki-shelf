# 그레시포크 · GitHub 자동 배포 절차

그레시포크(Greasy Fork)는 별도 쓰기용 REST API 토큰을 제공하지 않으며, **GitHub 저장소의 Raw URL 동기화 + Push 웹훅(Webhook)**으로 코드·설명글·변경 내역을 자동 반영한다. 성인 사이트 대상 스크립트로 분류될 경우 계정과 기능이 동일한 자매 사이트 **Sleazy Fork(`sleazyfork.org`)**에서 같은 절차로 운영한다.

## 1. 최초 1회 연동 설정 (사용자 작업)

1. **GitHub 저장소 준비**: 공개(Public) GitHub 저장소를 만들고 로컬 저장소를 `main` 브랜치로 푸시한다. (개인 백업 `dist/`, `*.bak`와 내부 세션 메모 `docs/handoff-*.md`, `docs/next-session-prompt.txt`, `docs/research/`는 `.gitignore`로 제외되어 있다.)
2. **스크립트 최초 등록**: Greasy Fork(또는 Sleazy Fork) 로그인 → 사용자 페이지의 **스크립트 등록(Post a script)**에서 첫 버전은 `userscript/toki-shelf.user.js` 코드와 `README.md` 본문(마크다운 선택)을 넣어 게시한다.
3. **소스 자동 동기화 연결**: 게시된 스크립트의 **관리(Admin)** 탭에서 아래 Raw 주소를 입력하고 동기화 방식을 **자동(웹훅)**으로 저장한다.
   - 스크립트 코드 동기화 URL: `https://raw.githubusercontent.com/sibal391/toki-shelf/main/userscript/toki-shelf.user.js`
   - 추가 정보(설명글) 동기화 URL: `https://raw.githubusercontent.com/sibal391/toki-shelf/main/docs/greasyfork.html` (형식: HTML)
4. **GitHub Webhook 등록**: Greasy Fork 내 내 계정 **웹훅 설정(Webhook info)** 안내 페이지에 표시되는 **Payload URL**과 **Secret**을 확인한 뒤, GitHub 저장소의 `Settings → Webhooks → Add webhook`에 그대로 입력한다.
   - Content type: `application/json`
   - Which events: `Just the push event`

## 2. 이후 버전 업데이트 절차 (에이전트 실행 기준)

기능 수정이나 사이트 대응 후 새 버전을 배포할 때는 아래 순서를 지킨다.

1. `package.json`의 `"version"`을 올린다(예: `2.3.0` → `2.3.1`). `vite.config.ts`가 이 값을 읽어 유저스크립트 헤더의 `@version`에 자동 주입한다.
2. 루트에서 `npm run check`를 실행해 전체 테스트, 타입 검사, `userscript/toki-shelf.user.js` 재빌드 및 번들 스모크 검사를 통과시킨다.
3. 사용자 조작법이나 필수 안내가 바뀐 경우 `README.md`(GitHub용)와 `docs/greasyfork.html`(그레시포크 HTML 동기화용)을 함께 갱신하고, 버전별 변경 요약은 `CHANGELOG.md` 최상단에 기록한다.
4. 변경 파일과 새로 빌드된 `userscript/toki-shelf.user.js`를 함께 커밋하고 `git push`한다. **Greasy Fork 웹훅은 Git 커밋 메시지를 해당 버전의 업데이트 내역(체인지로그)으로 기록**하므로, 배포 커밋 메시지는 한국어 사용자 변경 요약으로 명확히 작성한다.
