# Mobile Viewer Optimization & Refactoring Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.
> This plan serves as the definitive strict reference and criteria when applying @[/simplify-code] safe-fixes.

**Goal:** Clean up pervasive AI Vibe coding patterns, eliminate redundant Jotai state dependencies, streamline SPA DOM querying via MutationObserver, and prune dead key-binding configuration structures inside the TamperViewer mobile library and user scripts.

**Architecture:** 
1. Replace scattered interval timer loops in `toki_viewer.mobile.user.js` with a robust unified `MutationObserver` layout tracker.
2. Streamline scroll element forwarding in `vim_comic_viewer.mobile.js` to avoid multi-layered Jotai atom recalculation and render churn.
3. Clean up dead preferences and preferencesPreset atoms relating to deprecated key-bindings (YAGNI).

**Tech Stack:** JavaScript (ES6+), React 19, Headless UI, Jotai, Stitches CSS, Tampermonkey API.

---

### Task 1: Streamline SPA Button Injection via MutationObserver

**Goal:** Eliminate un-orchestrated polling intervals (`for` loops with 50 iterations) and 250ms hardcoded timeouts during SPA page transitions by utilizing a centralized `MutationObserver`.

**Files:**
- Modify: `scripts/toki_viewer.mobile.user.js`

**Step 1: Write mock structure for validation**
Ensure standard DOM verification functions operate reliably.

**Step 2: Implement reactive DOM observing**
- Remove: L98-111 `tryHookNtk` loop.
- Remove: L139-143 `injectViewerButton` loop and interval checks.
- Remove: L193 `setTimeout(injectViewerButton, 250)` hardcoded delay.
- Implement: A clean `MutationObserver` that monitors the body or `.vw-bot-layout` container, dynamically mounting the viewer trigger button the exact millisecond the host node appears.

**Code Reference:**
```javascript
// Reactive trigger injector with strict memory cleanup guard
let activeLayoutObserver = null;
function setupViewerObserver() {
	if (activeLayoutObserver) {
		activeLayoutObserver.disconnect();
	}
	activeLayoutObserver = new MutationObserver((mutations, obs) => {
		const container = document.querySelector(".vw-bot-layout");
		if (container) {
			if (!container.querySelector(".vw-bot-viewer-trigger")) {
				injectViewerButtonDirect(container);
			}
			// Disconnect once successfully injected to save CPU cycles
			obs.disconnect();
			activeLayoutObserver = null;
		}
	});
	activeLayoutObserver.observe(document.body, { childList: true, subtree: true });
}
```

**Step 3: Commit**
```bash
git add scripts/toki_viewer.mobile.user.js
git commit -m "refactor(ntk): replace polling intervals with unified MutationObserver"
```

---

### Task 2: Simplify Jotai scrollElement Dependency Graph

**Goal:** Eliminate redundant `scrollElementStateAtom` and double-indirection atom bindings to reduce rendering overhead.

**Files:**
- Modify: `libraries/vim_comic_viewer.mobile.js:1239-1250`

**Step 1: Simplify scroll element state definitions**
- Replace: `scrollElementStateAtom` and `scrollElementAtom` with a unified and optimized single reference atom to prevent double-hop subscription updates.

**Code Reference:**
```javascript
// Before
const scrollElementStateAtom = (0, jotai.atom)(null);
const scrollElementAtom = (0, jotai.atom)((get) => get(scrollElementStateAtom)?.div ?? null);

// After
const scrollElementAtom = (0, jotai.atom)(null);
```
Ensure all callers that used `set(scrollElementStateAtom, value)` are updated to directly set the DOM element in `scrollElementAtom` (typically the `.div` element from OverlayScrollbars).

**Step 2: Verify caller bindings**
Scan all components subscribing to `scrollElementAtom` to ensure they receive the direct container node without intermediate object lookup.

**Step 3: Commit**
```bash
git add libraries/vim_comic_viewer.mobile.js
git commit -m "refactor(viewer): flatten scrollElement Jotai dependency atom chain"
```

---

### Task 3: Prune Dead Key-Binding Configuration Atoms & Clean YAGNI

**Goal:** Clean up dead script preference structures, key-binding defaults, and residual properties left over from Task 2's key-binding screen removal.

**Files:**
- Modify: `libraries/vim_comic_viewer.mobile.js`

**Step 1: Locate residual key-binding structures**
Search for preferences definitions (such as `keyBindings`, `pageDirection`, etc.) and isolate dead states that are no longer modified or read.

**Step 2: Clean up unused atoms**
- Prune configuration states that were solely referenced by the deleted `KeyBindingsTab` view.
- Maintain simple and pure defaults for mobile viewport operations (e.g., pure swipe and tap navigation).

**Step 3: Commit**
```bash
git add libraries/vim_comic_viewer.mobile.js
git commit -m "refactor(viewer): prune dead keybinding state atoms and clean configuration debt"
```

---

### Task 4: Enhance Series Navigation Active Verification (Defensive Guard)

**Goal:** Ensure `SideSeriesButtons` always queries active state dynamically during navigation to prevent button sync lag on slow-loading SPA pages.

**Files:**
- Modify: `libraries/vim_comic_viewer.mobile.js`
- Modify: `scripts/toki_viewer.mobile.user.js`

**Step 1: Dynamic Option Refinement**
- Implement a double-check guard inside `SideSeriesButtons` to actively query availability in addition to the static Jotai atom state options passed down.
- Maintain backwards compatibility so that if options are omitted, navigation works as normal.

**Step 2: Commit**
```bash
git add libraries/vim_comic_viewer.mobile.js scripts/toki_viewer.mobile.user.js
git commit -m "refactor(viewer): secure double-guard logic for series button disabled states"
```
