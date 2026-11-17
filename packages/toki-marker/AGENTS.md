# AGENTS.md — `@tamper-viewer/toki-marker`

이 패키지를 수정하는 에이전트는 작업 전 반드시 [docs/marker-architecture.md](../../docs/marker-architecture.md)의 5대 헌법 불변식(`INV-1`~`INV-5`)과 단방향 5계층 DAG를 확인하라.

## 핵심 작업 규율
1. **샌드박스 및 DLP 보안 경계 절대 준수**:
   - `@grant unsafeWindow` 추가 및 `window`/`unsafeWindow` 전역 객체 노출 금지(`INV-1`).
   - 외부 CDN(`@require`, `@resource`) 추가 금지; 모든 런타임 코드는 단일 `userscript/toki_marker.user.js`에 인라인 번들링되어야 한다.
   - `SECURITY_MODE_KEY === 'true'` 상태에서 어떠한 외부 네트워크 요청도 발생해서는 안 된다(`INV-2`).
2. **계층 경계 유지**:
   - `src/parsers/`는 네트워크(`fetch`) 및 스토리지 부수효과가 없는 100% 순수 함수만 포함한다.
   - `src/services/`는 `src/ui/`를 절대 import하지 않으며, 알림은 `src/infra/event-bus.ts`를 통해서만 발행한다.
   - UI 수정은 Shadow DOM 컴포넌트(`src/ui/favorites/DashboardApp.tsx`, `src/ui/modals/*.tsx`)에서 선언적으로 처리하고, 호스트 페이지 DOM 주입(`src/ui/injection/*.ts`) 시 React 소유 노드를 파괴(`replaceChild`/`remove`)하지 않는다(`INV-3`).
3. **필수 검증 게이트**:
   - 코드 변경 후 커밋 전 반드시 아래 3단 검증을 통과시켜라:
     ```powershell
     npm run typecheck:marker
     npm run test:marker
     npm run build:marker
     ```
