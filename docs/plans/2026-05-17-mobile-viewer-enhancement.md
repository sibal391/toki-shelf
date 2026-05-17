# Mobile Viewer Enhancement Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 모바일 뷰어의 설정 UI를 단순화하고 조작성을 극대화하기 위해, 단축키 탭 제거, 설정 입력방식을 넘버 인풋에서 터치 친화적 슬라이더로 변경, 스크롤 배율 버그 픽스, 그리고 이동 가능한 이전/다음 회차가 없을 때 이동 버튼에 비활성화 피드백을 추가합니다.

**Architecture:** 
1. **설정창 단일화 및 단순화**: 대화상자(`ViewerDialog`)에서 Headless UI `TabGroup`을 제거하고 오직 `SettingsTab`만 단일 렌더링되도록 수정하며 무용지물인 `KeyBindingsTab` 코드를 완전히 제거합니다.
2. **슬라이더 기반 설정**: `SettingsTab` 내의 배속 및 Friction 입력을 `input[type="range"]` 슬라이더로 교체하고, 미세 조작 스트레스를 방지하기 위해 배속 범위(`0.5`~`3.0`, step `0.1`)와 Friction 범위(`0.50`~`0.98`, step `0.01`)를 잠금 적용합니다.
3. **가로 배율 버그 픽스**: 이미지 배율 상태인 `webtoonWidth`를 최상위 부모인 `OverlayScroller` 컴포넌트의 인라인 스타일 `--webtoon-width` 변수로 바인딩하여, CSS 상속 메커니즘을 통해 하위 모든 이미지(`Image$1`) 너비가 실시간 자동 조절되도록 합니다.
4. **회차 이동 비활성화 시각 피드백**: 유저스크립트로부터 전달받은 `hasPreviousSeries` 및 `hasNextSeries` 옵션을 기반으로, 이동 가능한 회차가 존재하지 않을 경우 `SideSeriesButtons` 컴포넌트 내의 화살표 버튼에 `opacity: 0.35`, `filter: grayscale(1)`, `pointer-events: none` 스타일을 적용해 비활성화 상태를 보여줍니다.

**Tech Stack:** JavaScript (ES6+), React 19, Jotai (State Management), Stitches (@stitches/react), Tampermonkey (UserScript environment)

---

### Task 1: 스크롤 배율(--webtoon-width) 버그 디버깅 및 CSS 변수 바인딩 주입

**Files:**
- Modify: `libraries/vim_comic_viewer.mobile.js:3430-3450`

**Step 1: Write the validation logic / test representation**
`InnerViewer` 렌더링 시 `webtoonWidth` 상태가 정상적으로 `OverlayScroller`의 인라인 스타일에 `--webtoon-width` 변수로 반영되어 들어가는지 확인합니다.

```javascript
// Test/Verification plan:
// InnerViewer가 렌더링될 때 webtoonWidthAtom(기본값 100)을 구독하며,
// OverlayScroller DOM 엘리먼트에 style 속성으로 {"--webtoon-width": "100%"}가 포함되는지 검증한다.
// 슬라이더를 조정하여 webtoonWidth가 80으로 변경될 시 {"--webtoon-width": "80%"}로 돔 스타일이 리액티브하게 동적 동기화되는지 검증한다.
```

**Step 2: Verify existing state fails**
기존 코드에서는 `OverlayScroller`에 `--webtoon-width` 스타일을 전혀 넘겨주지 않으므로, 슬라이더 변경 시에도 이미지 가로 배율 변경이 무반응임을 확인합니다.

**Step 3: Write minimal implementation**
`libraries/vim_comic_viewer.mobile.js`의 `InnerViewer` 컴포넌트 리턴부 내 `OverlayScroller`에 `--webtoon-width` CSS 커스텀 변수를 주입합니다.

```javascript
// Before (Line 3435 부근):
			 (0, react_jsx_runtime.jsx)(OverlayScroller, {
				tabIndex: 0,
				ref: setScrollElement,
				fullscreen: isFullscreen,
				webtoon: webtoonMode,
				onClick: (0, jotai.useSetAtom)(navigateAtom),
				onMouseDown: (0, jotai.useSetAtom)(blockSelectionAtom),
				...otherProps,
				children:  (0, react_jsx_runtime.jsx)(Pages, {

// After (Line 3435 부근):
			 (0, react_jsx_runtime.jsx)(OverlayScroller, {
				tabIndex: 0,
				ref: setScrollElement,
				fullscreen: isFullscreen,
				webtoon: webtoonMode,
				onClick: (0, jotai.useSetAtom)(navigateAtom),
				onMouseDown: (0, jotai.useSetAtom)(blockSelectionAtom),
				style: {
					...otherProps.style,
					"--webtoon-width": `${webtoonWidth}%`
				},
				...otherProps,
				children:  (0, react_jsx_runtime.jsx)(Pages, {
```

**Step 4: Verify implementation passes**
- 뷰어 모드를 켜고 가로 배율 슬라이더를 100%에서 70%로 내렸을 때 만화 이미지 너비가 CSS 상속에 의해 즉각 70%로 축소되는지 브라우저 상에서 육안 확인 및 요소 검사(Inspect Element)를 통해 `--webtoon-width` 스타일 속성이 잘 주입되었는지 확인합니다.

**Step 5: Commit**
```bash
git add libraries/vim_comic_viewer.mobile.js
git commit -m "fix(viewer): bind --webtoon-width CSS custom property to OverlayScroller style for dynamic image resizing"
```

---

### Task 2: 설정 모달 단순화 (단축키 설정 탭 및 UI 완벽 제거)

**Files:**
- Modify: `libraries/vim_comic_viewer.mobile.js:2723-2764` (ViewerDialog 구조 해제)
- Modify: `libraries/vim_comic_viewer.mobile.js:2210-2273` (KeyBindingsTab 컴포넌트 완전 삭제)

**Step 1: Write the validation logic**
대화상자 `ViewerDialog` 마운트 시 Headless UI의 `TabGroup` 및 단축키 설정 탭(`KeyBindingsTab`) 관련 돔 노드가 렌더링 트리에서 완전히 사라졌는지 검증합니다.

```javascript
// Test/Verification plan:
// ViewerDialog가 렌더링될 때 strings.keyBindings (단축키 탭 헤더) 텍스트 및 <kbd> 관련 노드가 화면에 노출되지 않는지 검증한다.
// 탭 없이 SettingsTab 컴포넌트의 단일 인스턴스 내용만 팝업 다이얼로그 바디 내에 즉각 렌더링되는지 검증한다.
```

**Step 2: Verify existing state fails**
기존 코드에서는 팝업 다이얼로그에 '설정'과 '단축키'라는 두 가지 탭 헤더가 렌더링되고 있으며 터치 피로를 유발함을 확인합니다.

**Step 3: Write minimal implementation**
`libraries/vim_comic_viewer.mobile.js`의 `ViewerDialog`에서 `TabGroup` 구조를 걷어내고 오직 `SettingsTab`만 직접 렌더링되게 리팩토링합니다. 또한 더 이상 쓰이지 않는 `KeyBindingsTab` 컴포넌트 함수를 완전히 삭제(Remove)합니다.

```javascript
// Before (Line 2746-2760 부근):
				(0, react_jsx_runtime.jsx)(Dialog, {
					children: (0, react_jsx_runtime.jsxs)(_headlessui_react.TabGroup, { children: [ (0, react_jsx_runtime.jsxs)(_headlessui_react.TabList, {
						as: StyledTabList,
						children: [ (0, react_jsx_runtime.jsx)(_headlessui_react.Tab, {
							as: PlainTab,
							children: strings.settings
						}),  (0, react_jsx_runtime.jsx)(_headlessui_react.Tab, {
							as: PlainTab,
							children: strings.keyBindings
						})]
					}),  (0, react_jsx_runtime.jsxs)(_headlessui_react.TabPanels, {
						as: StyledTabPanels,
						children: [ (0, react_jsx_runtime.jsx)(_headlessui_react.TabPanel, { children:  (0, react_jsx_runtime.jsx)(SettingsTab, {}) }),  (0, react_jsx_runtime.jsx)(_headlessui_react.TabPanel, { children:  (0, react_jsx_runtime.jsx)(KeyBindingsTab, {}) })]
					})] })
				})

// After (Line 2746-2760 부근):
				(0, react_jsx_runtime.jsx)(Dialog, {
					children: (0, react_jsx_runtime.jsx)(SettingsTab, {})
				})
```
그리고 2210~2273라인에 위치한 `function KeyBindingsTab() { ... }` 컴포넌트 정의 및 이에 종속된 미사용 헬퍼 함수가 있다면 완벽히 들어내 삭제(Delete)합니다.

**Step 4: Verify implementation passes**
- 모바일 뷰어 설정 모달을 열었을 때, 상단 탭 헤더 없이 오직 단일 설정 창(`SettingsTab`)만 깔끔하고 시원하게 화면에 채워지는지 확인합니다.

**Step 5: Commit**
```bash
git add libraries/vim_comic_viewer.mobile.js
git commit -m "refactor(viewer): simplify ViewerDialog layout by removing TabGroup and deleting useless KeyBindingsTab"
```

---

### Task 3: 수치 입력 필드(Number Input)를 정밀 슬라이더(Slider)로 전환

**Files:**
- Modify: `libraries/vim_comic_viewer.mobile.js:2514-2550` (SettingsTab 입력 폼)

**Step 1: Write the validation logic**
`SettingsTab` 내의 스크롤 속도 및 Friction 인풋 태그의 타입이 `number`에서 `range`로 바뀌고 지정된 최대/최소/스텝 스펙이 올바르게 브라우저 속성으로 잡혀 들어가는지 검사합니다.

```javascript
// Test/Verification plan:
// 속도 입력 필드의 type 속성이 "range"인지, min="0.5", max="3.0", step="0.1" 인지 검증한다.
// Friction 입력 필드의 type 속성이 "range"인지, min="0.50", max="0.98", step="0.01" 인지 검증한다.
// 슬라이더를 스와이프했을 때 연동된 Jotai atom 값이 안전하게 갱신되며, 슬라이더 옆 레이블에 현재 수치가 즉각 텍스트로 표출되는지 검증한다.
```

**Step 2: Verify existing state fails**
기존 코드에는 `webtoonScrollSpeed`와 `webtoonFriction` 필드가 `type="number"`로 선언되어 있어 수동 키보드 팝업이 뜨고 터치 입력이 불가능함을 확인합니다.

**Step 3: Write minimal implementation**
`libraries/vim_comic_viewer.mobile.js`의 `SettingsTab` 컴포넌트 내 스크롤 설정 조작 부분을 슬라이더(`range`)로 수정하고 실시간 레이블 수치를 동반 출력하게 작성합니다.

```javascript
// Before (Line 2514-2544 부근):
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsx)(ConfigLabel, {
				htmlFor: webtoonSpeedInputId,
				children: strings.webtoonSpeed
			}),  (0, react_jsx_runtime.jsx)("input", {
				type: "number",
				min: 0.1,
				step: 0.1,
				id: webtoonSpeedInputId,
				value: webtoonScrollSpeed,
				onChange: (event) => {
					setWebtoonScrollSpeed(event.currentTarget.valueAsNumber || 1);
				}
			})] }),  (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsx)(ConfigLabel, {
				htmlFor: webtoonFrictionInputId,
				children: strings.webtoonFriction
			}),  (0, react_jsx_runtime.jsx)("input", {
				type: "number",
				min: 0.05,
				max: 0.99,
				step: 0.01,
				id: webtoonFrictionInputId,
				value: webtoonFriction,
				onChange: (event) => {
					setWebtoonFriction(event.currentTarget.valueAsNumber || 0.85);
				}
			})] })

// After (Line 2514-2544 부근):
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsxs)(ConfigLabel, {
				htmlFor: webtoonSpeedInputId,
				children: [
					strings.webtoonSpeed,
					": ",
					webtoonScrollSpeed.toFixed(1),
					"x"
				]
			}),  (0, react_jsx_runtime.jsx)("input", {
				type: "range",
				min: 0.5,
				max: 3.0,
				step: 0.1,
				id: webtoonSpeedInputId,
				value: webtoonScrollSpeed,
				onChange: (event) => {
					setWebtoonScrollSpeed(event.currentTarget.valueAsNumber || 1.0);
				}
			})] }),  (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsxs)(ConfigLabel, {
				htmlFor: webtoonFrictionInputId,
				children: [
					strings.webtoonFriction,
					": ",
					webtoonFriction.toFixed(2)
				]
			}),  (0, react_jsx_runtime.jsx)("input", {
				type: "range",
				min: 0.50,
				max: 0.98,
				step: 0.01,
				id: webtoonFrictionInputId,
				value: webtoonFriction,
				onChange: (event) => {
					setWebtoonFriction(event.currentTarget.valueAsNumber || 0.85);
				}
			})] })
```

**Step 4: Verify implementation passes**
- 모바일 뷰어 설정창에서 스크롤 속도 및 Friction 조작 슬라이더가 둥글둥글한 바 형태로 렌더링되는지 확인합니다.
- 슬라이더를 손가락으로 드래그할 때 실시간으로 `1.2x`, `0.87` 처럼 텍스트 수치가 역동적으로 변하며, 실제 스크롤 물리 감각이 즉시 변경되는지 확인합니다.

**Step 5: Commit**
```bash
git add libraries/vim_comic_viewer.mobile.js
git commit -m "feat(viewer): replace number inputs with touch-friendly sliders for scroll speed and friction"
```

---

### Task 4: 회차 이동 버튼 활성/비활성화 상태 수집 및 뷰어 연동

**Files:**
- Modify: `scripts/toki_viewer.mobile.user.js:188-203`, `204-215` (유저스크립트의 옵션 전달부)
- Modify: `libraries/vim_comic_viewer.mobile.js:1475-1499` (setViewerOptionsAtom의 옵션 복사부)

**Step 1: Write the validation logic**
유저스크립트가 실행될 때 뉴토끼 DOM 상태로부터 회차 이동 가용성(`hasPreviousSeries`, `hasNextSeries`)을 올바르게 캡처하여 뷰어 `viewerOptionsAtom` 상태로 리액티브하게 동기화해 주는지 검사합니다.

```javascript
// Test/Verification plan:
// 뉴토끼 웹툰 뷰어 화면에서 첫 화에 진입했을 때, 
// document.querySelector(".vw-act[aria-label='이전화']") 결과가 null인 것을 감지하여
// viewer.setOptions 호출 시 hasPreviousSeries: false, hasNextSeries: true 가 성공적으로 바인딩되는지 검증한다.
// SPA 화 이동 등으로 injectViewerButton 및 onNavigate가 수행될 때 이 비활성화 상태 플래그들이 갱신되는지 확인한다.
```

**Step 2: Verify existing state fails**
기존 유저스크립트에서는 회차 이동 함수의 바인딩 존재 여부(`goPreviousEpisode$1` 객체)만 넘겨주어, 뷰어는 첫 화나 막화 여부를 알지 못해 항상 이전/다음 버튼을 활성화된 상태로 노출함을 확인합니다.

**Step 3: Write minimal implementation**
1. `scripts/toki_viewer.mobile.user.js` 내 뷰어 기동 시점과 SPA 페이지 전환 시점에 이전/다음화 존재 유무 불리언 값을 동적으로 파악해 주입하도록 소스코드를 확장합니다.

```javascript
// toki_viewer.mobile.user.js - injectViewerButton 내 (Line 188-203 부근):
				button.addEventListener("click", async (e) => {
					e.preventDefault();
					e.stopPropagation();
					if (!viewer) {
						viewer = await createViewer();
					}
					// Update option state before opening
					await viewer.setOptions({
						source: comicSource$1,
						hasPreviousSeries: !!document.querySelector(".vw-act[aria-label='이전화']"),
						hasNextSeries: !!document.querySelector(".vw-act[aria-label='다음화']"),
						...commonOptions
					});
					await viewer.setImmersive(true);
				});

// toki_viewer.mobile.user.js - onNavigate 내 (Line 196-201 부근):
			viewer.setScriptPreferences({
				manualPreset: `ntk-${isManga ? "manga" : "webtoon"}`,
				preferences: { pageDirection: isManga ? "rightToLeft" : "leftToRight" }
			});
			await viewer.setOptions({
				source: comicSource$1,
				hasPreviousSeries: !!document.querySelector(".vw-act[aria-label='이전화']"),
				hasNextSeries: !!document.querySelector(".vw-act[aria-label='다음화']"),
				...commonOptions
			});

// toki_viewer.mobile.user.js - createViewer 내 (Line 205-210 부근):
async function createViewer() {
	const viewer = await (0, vim_comic_viewer.initialize)({
		source: comicSource$1,
		hasPreviousSeries: !!document.querySelector(".vw-act[aria-label='이전화']"),
		hasNextSeries: !!document.querySelector(".vw-act[aria-label='다음화']"),
		...commonOptions
	});
```

2. `libraries/vim_comic_viewer.mobile.js`에서 `setViewerOptionsAtom`이 `hasPreviousSeries` 및 `hasNextSeries` 필드 속성을 안전하게 받아오도록 주입합니다.

```javascript
// vim_comic_viewer.mobile.js - setViewerOptionsAtom 내 (Line 1481-1492 부근):
		const wrappedOptions = {
			...options,
			hasPreviousSeries: options.hasPreviousSeries,
			hasNextSeries: options.hasNextSeries,
			onNextSeries: options.onNextSeries ? async () => {
				set(isMobileMenuOpenAtom, false);
				await options.onNextSeries?.();
			} : undefined,
			onPreviousSeries: options.onPreviousSeries ? async () => {
				set(isMobileMenuOpenAtom, false);
				await options.onPreviousSeries?.();
			} : undefined
		};
```

**Step 4: Verify implementation passes**
- 유저스크립트 실행 중 `GM.getValue` 등으로 뷰어 옵션 바인딩을 로그 추적하여 `hasPreviousSeries` / `hasNextSeries` 불리언이 현재 화의 DOM에 맞춰 `true` 또는 `false`로 정확히 매핑되는지 콘솔 로그 상으로 검증합니다.

**Step 5: Commit**
```bash
git add scripts/toki_viewer.mobile.user.js libraries/vim_comic_viewer.mobile.js
git commit -m "feat(viewer): track and pass hasPreviousSeries/hasNextSeries options from userscript to viewer engine"
```

---

### Task 5: 회차 이동 화살표 버튼 비활성화 UI 피드백 적용

**Files:**
- Modify: `libraries/vim_comic_viewer.mobile.js:3307-3352` (SideSeriesButtons 컴포넌트 및 스타일)

**Step 1: Write the validation logic**
`hasPreviousSeries === false` 일 때 `LeftSideHiddenButton`에 비활성화 시각 효과 스타일 속성(grayscale, opacity 0.35, pointer-events none)이 주입되며, 강제로 클릭하려고 해도 클릭 리스너 실행이 원천 차단되는지 검사합니다.

```javascript
// Test/Verification plan:
// hasPreviousSeries가 false일 때, LeftSideHiddenButton 요소에 style 클래스 또는 variant로
// opacity: 0.35, filter: grayscale(1), pointer-events: none, cursor: not-allowed가 입혀지는지 검증한다.
// 해당 엘리먼트를 손가락으로 연타해도 onClick 핸들러가 절대 호출되지 않고 화면에 조작 피드백 스케일 효과가 일지 않는지 확인한다.
```

**Step 2: Verify existing state fails**
기존에는 이전/다음 화가 없을 경우에도 똑같은 선명도(opacity 1.0)와 클릭 스케일 효과를 띄고 있어 터치 시 불필요하게 이전 시리즈 전환 동작을 호출(결국 네이티브 돔이 없어 동작하지 않지만 UX 혼선을 초래)했음을 확인합니다.

**Step 3: Write minimal implementation**
`libraries/vim_comic_viewer.mobile.js`의 `SideSeriesButtons` 렌더링 시 조건부 `disabled` 스타일 variant를 적용하고 터치 전파를 차단합니다.

먼저, `LeftSideHiddenButton` 및 `RightSideHiddenButton` 스타일에 `disabled` variant를 추가로 선언합니다.

```javascript
// SideButton 스타일 variant 추가 정의 (Line 3249-3306 부근):
const sideButtonCss = {
	// ... 기존 스타일 그대로 유지
	variants: {
		touchDevice: { true: { transition: "unset" } },
		disabled: {
			true: {
				opacity: "0.35 !important",
				filter: "grayscale(1) !important",
				pointerEvents: "none !important",
				cursor: "not-allowed !important",
				transform: "translateY(-50%) scale(1) !important", // 클릭 스케일 방지
				boxShadow: "none !important"
			}
		}
	}
};
```
(이때 `LeftSideHiddenButton`과 `RightSideHiddenButton`은 `sideButtonCss`를 상속(spread)하고 있으므로 자동으로 `disabled` variant가 함께 컴파일됩니다.)

그 다음 `SideSeriesButtons`에서 옵션 값을 구독하여 각 버튼에 `disabled` 여부를 주입합니다.

```javascript
// SideSeriesButtons 구현 리팩토링 (Line 3307-3352 부근):
function SideSeriesButtons() {
	const options = (0, jotai.useAtomValue)(viewerOptionsAtom);
	const { onNextSeries, onPreviousSeries, hasPreviousSeries, hasNextSeries } = options;
	const scrollElement = (0, jotai.useAtomValue)(scrollElementAtom);
	const swipeRatio = useHorizontalSwipe({
		element: scrollElement,
		onPrevious: onPreviousSeries,
		onNext: onNextSeries
	});
	const isTouchDevice = navigator.maxTouchPoints > 0;
	const isMenuOpen = (0, jotai.useAtomValue)(isMobileMenuOpenAtom);
	function forwardWheelEvent(event) {
		scrollElement?.scrollBy({ top: event.deltaY });
	}
	const showOnAndroid = isAndroid && isMenuOpen;
	const showOnPC = !isAndroid;

	// hasPreviousSeries/hasNextSeries의 기본값은 true (명시적으로 false가 주입될 때만 비활성화)
	const prevDisabled = hasPreviousSeries === false;
	const nextDisabled = hasNextSeries === false;

	return  (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { 
		children: [
			onPreviousSeries && (showOnPC || showOnAndroid) && (0, react_jsx_runtime.jsx)(LeftSideHiddenButton, {
				isMobile: isAndroid,
				disabled: prevDisabled,
				onClick: (e) => { 
					e.stopPropagation(); 
					if (prevDisabled) return;
					onPreviousSeries(); 
				},
				onWheel: forwardWheelEvent,
				touchDevice: isTouchDevice,
				children: (0, react_jsx_runtime.jsx)(FlexCenter, {
					style: isAndroid ? { transform: "translateX(0)", backgroundColor: "transparent" } : (swipeRatio <= 0 ? {} : { transform: `translateX(${swipeRatio * 40 - 60}%)` }),
					children: (0, react_jsx_runtime.jsx)(LeftArrow, {
						height: "5vmin",
						width: "5vmin"
					})
				})
			}), 
			onNextSeries && (showOnPC || showOnAndroid) && (0, react_jsx_runtime.jsx)(RightSideHiddenButton, {
				isMobile: isAndroid,
				disabled: nextDisabled,
				onClick: (e) => { 
					e.stopPropagation(); 
					if (nextDisabled) return;
					onNextSeries(); 
				},
				onWheel: forwardWheelEvent,
				touchDevice: isTouchDevice,
				children: (0, react_jsx_runtime.jsx)(FlexCenter, {
					style: isAndroid ? { transform: "translateX(0)", backgroundColor: "transparent" } : (swipeRatio >= 0 ? {} : { transform: `translateX(${swipeRatio * 40 + 60}%)` }),
					children: (0, react_jsx_runtime.jsx)(RightArrow, {
						height: "5vmin",
						width: "5vmin"
					})
				})
			}) 
		] 
	});
}
```

**Step 4: Verify implementation passes**
- 첫 화나 마지막 화에서 탭을 더블클릭하여 오버레이 메뉴를 띄웠을 때, 이동 불가능한 방향의 사이드바 화살표 뱃지가 아름다운 반투명 회색조(`opacity 0.35`, `grayscale(1)`)로 렌더링되며, 클릭 시 스케일 축소 인터랙션이 발생하지 않고 무반응으로 철저히 차단되는지 조작하여 검증합니다.

**Step 5: Commit**
```bash
git add libraries/vim_comic_viewer.mobile.js
git commit -m "feat(viewer): apply grayscale and opacity visual feedback to disabled series navigation buttons"
```
