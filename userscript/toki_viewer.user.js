// ==UserScript==
// @name            토끼 뷰어
// @name:ko         토끼 뷰어
// @name:en         Toki Viewer
// @version         261117174500
// @author          nanikit & sena
// @description     PC와 모바일 환경에 자동 최적화되는 뉴토끼·마나토끼 통합 만화·웹툰 뷰어 (단축키 i / 상단 📖 버튼)
// @description:ko  PC와 모바일 환경에 자동 최적화되는 뉴토끼·마나토끼 통합 만화·웹툰 뷰어 (단축키 i / 상단 📖 버튼)
// @description:en  Unified PC & Mobile comic/webtoon reader for Newtoki & Manatoki (press i or tap 📖)
// @license         MIT
// @include         *://sbxh*.com/*
// @include         *://*.sbxh*.com/*
// @include         *://toki*.com/*
// @include         *://*.toki*.com/*
// @include         *://*.newtoki*.org/*
// @include         *://newtoki*.org/*
// @include         *://*.manatoki*.org/*
// @include         *://manatoki*.org/*
// @connect         *
// @grant           GM_addValueChangeListener
// @grant           GM_deleteValue
// @grant           GM_getValue
// @grant           GM_removeValueChangeListener
// @grant           GM_setValue
// @grant           GM_xmlhttpRequest
// @grant           unsafeWindow
// ==/UserScript==

(function() {
	"use strict";
	var WAS_IMMERSIVE_SESSION_KEY = "vim_comic_viewer.was_immersive";
	var PREF_KEY_PREFIX = "vim_comic_viewer.preferences";
	var KEYBINDINGS_KEY_PREFIX = "vim_comic_viewer.keybindings";
	var TOKI_VIEWER_NAVIGATE_EVENT = "toki:viewer-navigate";
	var RESERVED_CATEGORY_SLUGS = new Set([
		"updates",
		"new",
		"ing",
		"completed",
		"adult",
		"bl",
		"rank",
		"list",
		"search",
		"genre"
	]);
	var DEFAULT_PREFERENCES = {
		backgroundColor: "#eeeeee",
		singlePageCount: 1,
		forceSinglePage: null,
		maxZoomOutExponent: 3,
		maxZoomInExponent: 3,
		webtoonMaxZoomOutExponent: 7,
		webtoonMaxZoomInExponent: 7,
		pageDirection: "rightToLeft",
		isFullscreenPreferred: false,
		fullscreenNoticeCount: 0,
		webtoonMode: false,
		webtoonScrollSpeed: 1,
		webtoonFriction: .85,
		webtoonWidth: 100,
		webtoonAutoScroll: false,
		uiMode: "auto"
	};
	var DEFAULT_KEY_BINDINGS = {
		toggleViewer: [
			"KeyI",
			"Numpad0",
			"Enter"
		],
		nextPage: [
			"KeyJ",
			"ArrowDown",
			"KeyQ",
			"PageDown"
		],
		previousPage: [
			"KeyK",
			"ArrowUp",
			"PageUp"
		],
		nextSeries: [
			"KeyL",
			"ArrowRight",
			"KeyW"
		],
		previousSeries: ["KeyH", "ArrowLeft"],
		download: ["Semicolon"],
		refresh: ["Quote"],
		decreaseSinglePageCount: ["Comma"],
		increaseSinglePageCount: ["Period"],
		anchorSinglePageCount: ["Slash"],
		speedUp: ["BracketRight"],
		speedDown: ["BracketLeft"],
		toggleAutoScroll: ["KeyS"],
		increaseWidth: ["Equal"],
		decreaseWidth: ["Minus"]
	};
	var GLOBAL_ACTIONS = [
		"toggleViewer",
		"nextSeries",
		"previousSeries"
	];
	var ELEMENT_ACTIONS = [
		"nextPage",
		"previousPage",
		"download",
		"refresh",
		"decreaseSinglePageCount",
		"increaseSinglePageCount",
		"anchorSinglePageCount",
		"speedUp",
		"speedDown",
		"toggleAutoScroll",
		"increaseWidth",
		"decreaseWidth"
	];
	var COMMON_BINDING_ACTIONS = [
		"toggleViewer",
		"download",
		"refresh",
		"nextSeries",
		"previousSeries"
	];
	var PAGE_BINDING_ACTIONS = [
		"nextPage",
		"previousPage",
		"increaseSinglePageCount",
		"decreaseSinglePageCount",
		"anchorSinglePageCount"
	];
	var WEBTOON_BINDING_ACTIONS = [
		"speedUp",
		"speedDown",
		"toggleAutoScroll",
		"increaseWidth",
		"decreaseWidth"
	];
	var KEY_CODE_DISPLAY_NAMES = {
		KeyI: "i",
		KeyJ: "j",
		KeyK: "k",
		KeyU: "u",
		KeyH: "h",
		KeyL: "l",
		KeyQ: "q",
		KeyW: "w",
		KeyS: "s",
		Numpad0: "NumPad0",
		Enter: "Enter⏎",
		ArrowUp: "↑",
		ArrowDown: "↓",
		ArrowLeft: "←",
		ArrowRight: "→",
		PageUp: "PgUp",
		PageDown: "PgDown",
		Semicolon: ";",
		Comma: ",",
		Period: ".",
		Slash: "/",
		Quote: "'",
		BracketRight: "]",
		BracketLeft: "[",
		Equal: "=",
		Minus: "-"
	};
	function getKeyDisplayName(code) {
		return KEY_CODE_DISPLAY_NAMES[code] ?? code;
	}
	var AD_OR_CHROME_SELECTOR = [
		"[data-br]",
		"[data-brs]",
		"[data-bs]",
		"[data-bp]",
		"header",
		"footer",
		"#comments-anchor",
		".cs-section",
		".vw-top",
		".vw-bot-actions",
		".vw-bot-mini",
		".vw-bot-layout",
		".vw-eplist"
	].join(", ");
	var NOISE_URL_KEYWORDS = [
		"toon_category",
		"logo",
		"banner",
		"avatar",
		"thumb",
		"favicon",
		"icon",
		"ad_",
		"widget",
		"partner",
		"google",
		"analytics",
		"popup",
		"loading"
	];
	function getNormalizedPathname(urlOrPath, baseOrigin) {
		if (!urlOrPath || typeof urlOrPath !== "string") return "";
		try {
			const origin = baseOrigin || (typeof location !== "undefined" ? location.origin : "https://example.com");
			return new URL(urlOrPath, origin).pathname.replace(/\/+$/, "");
		} catch {
			return urlOrPath.split("?")[0].split("#")[0].replace(/\/+$/, "");
		}
	}
	function parseComicEpisodeRoute(urlOrPath) {
		const pathname = getNormalizedPathname(urlOrPath);
		if (!pathname) return null;
		const match = pathname.match(/^\/(manhwa|webtoon)\/([^/?#]+)\/([^/?#]+)$/i);
		if (!match) return null;
		const category = match[1].toLowerCase();
		const workId = match[2];
		const episodeId = match[3];
		if (RESERVED_CATEGORY_SLUGS.has(workId.toLowerCase())) return null;
		return {
			pathname,
			category,
			workId,
			episodeId
		};
	}
	function isComicEpisodePath(urlOrPath) {
		return parseComicEpisodeRoute(urlOrPath) !== null;
	}
	function isAdOrChromeElement(el) {
		if (!el) return true;
		return Boolean(el.closest(AD_OR_CHROME_SELECTOR));
	}
	function filterNoiseImageUrls(urls) {
		const seen = new Set();
		const filtered = [];
		for (const raw of urls) {
			if (!raw || typeof raw !== "string") continue;
			const trimmed = raw.trim();
			if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) continue;
			if (seen.has(trimmed)) continue;
			const lower = trimmed.toLowerCase();
			if (NOISE_URL_KEYWORDS.some((kw) => lower.includes(kw))) continue;
			seen.add(trimmed);
			filtered.push(trimmed);
		}
		return filtered;
	}
	function toBase64Url(bytes) {
		let bin = "";
		for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
		return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
	}
	var legacyAdapter = {
		name: "legacy-theme",
		isMatch(doc = document) {
			return Boolean(doc.querySelector(".theme-viewer-wrap, #theme-viewer-data, .theme-viewer-nav, .theme-viewer-images"));
		},
		extractImages(doc = document) {
			const imgElements = Array.from(doc.querySelectorAll(".theme-viewer-images img, [data-theme-viewer-images] img")).filter((img) => !isAdOrChromeElement(img));
			if (imgElements.length === 0) return { state: "pending" };
			const urls = filterNoiseImageUrls(imgElements.map((el) => el.dataset.src || el.getAttribute("src") || el.src).filter(Boolean));
			return urls.length > 0 ? {
				state: "ready",
				urls
			} : { state: "pending" };
		},
		getNavigationButton(label, doc = document) {
			const target = Array.from(doc.querySelectorAll(".theme-viewer-nav a, .theme-viewer-nav button")).find((el) => el.innerText?.trim() === label || el.textContent?.trim() === label);
			if (!target || target.tagName !== "A") return null;
			const anchor = target;
			return anchor.classList.contains("disabled") || anchor.hasAttribute("disabled") || anchor.getAttribute("aria-disabled") === "true" ? null : anchor;
		},
		async fetchSeriesUrls(targetUrl) {
			try {
				const pageRes = await fetch(targetUrl, { credentials: "same-origin" });
				if (!pageRes.ok) return null;
				const html = await pageRes.text();
				const doc = new DOMParser().parseFromString(html, "text/html");
				const cleanStatic = filterNoiseImageUrls(Array.from(doc.querySelectorAll(".theme-viewer-images img, [data-theme-viewer-images] img")).filter((img) => !isAdOrChromeElement(img)).map((el) => el.getAttribute("data-src") || el.getAttribute("src") || "").filter(Boolean));
				if (cleanStatic.length > 0) return {
					urls: cleanStatic,
					doc
				};
				const dataEl = doc.getElementById("theme-viewer-data");
				if (!dataEl?.textContent) return null;
				const cfg = JSON.parse(dataEl.textContent);
				const randomBytes = new Uint8Array(24);
				crypto.getRandomValues(randomBytes);
				const nonce = toBase64Url(randomBytes);
				const apiPath = cfg.imageApiPath || (targetUrl.includes("/manhwa/") ? "/api/manhwa-images" : "/api/webtoon-images");
				const apiData = await (await fetch(apiPath, {
					method: "POST",
					credentials: "same-origin",
					headers: {
						"content-type": "application/json",
						"x-images-client": "viewer-v1"
					},
					body: JSON.stringify({
						workId: cfg.sourceWorkId,
						episodeId: cfg.episodeId,
						token: cfg.token,
						nonce,
						proof: ""
					})
				})).json();
				if (apiData?.ok && Array.isArray(apiData.images)) {
					const urls = filterNoiseImageUrls(apiData.images.map((item) => item.src || ""));
					if (urls.length > 0) return {
						urls,
						doc
					};
				}
			} catch (err) {
				console.warn("[TokiViewer] Legacy in-place series fetch failed:", err);
			}
			return null;
		},
		applySeriesDom(seriesData, targetUrl) {
			const currentNavs = document.querySelectorAll(".theme-viewer-nav");
			const newNavs = seriesData.doc.querySelectorAll(".theme-viewer-nav");
			if (currentNavs.length > 0 && newNavs.length > 0) {
				const count = Math.min(currentNavs.length, newNavs.length);
				for (let i = 0; i < count; i++) {
					const existingMarkerBtn = currentNavs[i].querySelector(".toki-go-bookmark, #toki-go-bookmark");
					currentNavs[i].innerHTML = newNavs[i].innerHTML;
					if (existingMarkerBtn) {
						const siteBookmark = currentNavs[i].querySelector(".theme-viewer-bookmark-btn");
						if (siteBookmark) currentNavs[i].replaceChild(existingMarkerBtn, siteBookmark);
						else currentNavs[i].appendChild(existingMarkerBtn);
					}
				}
			}
			if (seriesData.doc.title) document.title = seriesData.doc.title;
			history.pushState(null, "", targetUrl);
			window.dispatchEvent(new PopStateEvent("popstate"));
		},
		getActionContainer(doc = document) {
			const nav = doc.querySelector(".theme-viewer-nav");
			if (nav) {
				nav.style.position = "relative";
				nav.style.zIndex = "1050";
			}
			return nav;
		},
		getBounceTarget(doc = document) {
			return doc.querySelector(".theme-viewer-wrap, .theme-viewer-images") || doc.body;
		},
		decorateTriggerButton(button) {
			button.className = "btn btn-blue btn-sm vw-top-viewer-trigger";
			button.style.marginRight = "6px";
			button.style.verticalAlign = "middle";
		}
	};
	function getHostWindow() {
		if (typeof unsafeWindow !== "undefined" && unsafeWindow) return unsafeWindow;
		return window;
	}
	var GmBridge = {
		get(key, defaultValue) {
			try {
				if (typeof GM_getValue === "function") {
					const val = GM_getValue(key, void 0);
					return val !== void 0 ? val : defaultValue;
				}
				if (typeof localStorage !== "undefined") {
					const raw = localStorage.getItem(key);
					if (raw === null) return defaultValue;
					try {
						return JSON.parse(raw);
					} catch {
						return raw;
					}
				}
			} catch {}
			return defaultValue;
		},
		set(key, value) {
			try {
				if (typeof GM_setValue === "function") {
					GM_setValue(key, value);
					return;
				}
				if (typeof localStorage !== "undefined") localStorage.setItem(key, JSON.stringify(value));
			} catch (err) {
				console.error(`[TokiViewer] Failed to persist ${key}:`, err);
			}
		},
		remove(key) {
			try {
				if (typeof GM_deleteValue === "function") {
					GM_deleteValue(key);
					return;
				}
				if (typeof localStorage !== "undefined") localStorage.removeItem(key);
			} catch (err) {
				console.error(`[TokiViewer] Failed to delete ${key}:`, err);
			}
		},
		watch(key, callback) {
			if (typeof GM_addValueChangeListener === "function") {
				const id = GM_addValueChangeListener(key, (_name, _oldVal, newVal) => {
					callback(newVal);
				});
				return () => {
					if (typeof GM_removeValueChangeListener === "function") GM_removeValueChangeListener(id);
				};
			}
			return () => {};
		},
		isCrossOriginFetchAvailable() {
			return typeof GM_xmlhttpRequest === "function";
		},
		fetchBlobIgnoringCors(url, signal) {
			return new Promise((resolve, reject) => {
				if (signal?.aborted) {
					reject(new DOMException("Download aborted", "AbortError"));
					return;
				}
				if (typeof GM_xmlhttpRequest !== "function") {
					reject(new Error("GM_xmlhttpRequest is unavailable for cross-origin fetch"));
					return;
				}
				let settled = false;
				const req = GM_xmlhttpRequest({
					method: "GET",
					url,
					responseType: "blob",
					headers: { referer: `${location.origin}/` },
					onload: (res) => {
						if (settled) return;
						settled = true;
						signal?.removeEventListener("abort", onAbort);
						if (res.status >= 200 && res.status < 300 && res.response instanceof Blob) resolve(res.response);
						else reject(new Error(`HTTP ${res.status} ${res.statusText || ""} for ${url}`.trim()));
					},
					onerror: (err) => {
						if (settled) return;
						settled = true;
						signal?.removeEventListener("abort", onAbort);
						reject(err instanceof Error ? err : new Error(`GM network error for ${url}`));
					},
					onabort: () => {
						if (settled) return;
						settled = true;
						signal?.removeEventListener("abort", onAbort);
						reject(new DOMException("Download aborted", "AbortError"));
					}
				});
				const onAbort = () => {
					if (settled) return;
					settled = true;
					try {
						req?.abort?.();
					} catch {}
					reject(new DOMException("Download aborted", "AbortError"));
				};
				signal?.addEventListener("abort", onAbort, { once: true });
			});
		},
		getWasImmersive() {
			try {
				return sessionStorage.getItem(WAS_IMMERSIVE_SESSION_KEY) === "true";
			} catch {
				return false;
			}
		},
		setWasImmersive(active) {
			try {
				sessionStorage.setItem(WAS_IMMERSIVE_SESSION_KEY, active ? "true" : "false");
			} catch {}
		}
	};
	var FIBER_TARGET_SELECTORS = [
		".vw-imgs",
		".vw-spread",
		".vw-root",
		".vw-main"
	];
	function resolveFiberTarget(doc) {
		const docsToSearch = [];
		if (typeof document !== "undefined" && doc === document) try {
			const hostDoc = getHostWindow().document;
			if (hostDoc && hostDoc !== doc) docsToSearch.push(hostDoc);
		} catch {}
		docsToSearch.push(doc);
		for (const currentDoc of docsToSearch) for (const sel of FIBER_TARGET_SELECTORS) {
			const el = currentDoc.querySelector(sel);
			if (!el) continue;
			const unwrapped = el.wrappedJSObject;
			if (unwrapped && Object.keys(unwrapped).some((k) => k.startsWith("__reactFiber$"))) return unwrapped;
			const raw = el;
			if (Object.keys(raw).some((k) => k.startsWith("__reactFiber$"))) return raw;
		}
		return null;
	}
	function extractFromReactFiber(doc) {
		const target = resolveFiberTarget(doc);
		if (!target) return null;
		const fiberKey = Object.keys(target).find((key) => key.startsWith("__reactFiber$"));
		if (!fiberKey) return null;
		let node = target[fiberKey] ?? null;
		while (node) {
			let hook = node.memoizedState;
			while (hook && typeof hook === "object") {
				const val = hook.memoizedState;
				if (Array.isArray(val) && val.length > 0) {
					const first = val[0];
					if (first && typeof first === "object" && "page" in first && ("src" in first || "width" in first)) {
						const sorted = [...val].sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
						const readyUrls = [];
						for (const entry of sorted) if (typeof entry.src === "string" && entry.src.startsWith("http")) readyUrls.push(entry.src);
						if (readyUrls.length < sorted.length) return { state: "pending" };
						return {
							state: "ready",
							urls: readyUrls
						};
					}
				}
				hook = hook.next ?? null;
			}
			node = node.return ?? null;
		}
		return null;
	}
	var modernAdapter = {
		name: "modern-spa",
		isMatch(doc = document) {
			return Boolean(doc.querySelector(".vw-root, .vw-main, .vw-imgs, .vw-spread, .vw-top-actions") || doc.querySelector("main.container"));
		},
		extractImages(doc = document) {
			if (doc.querySelector(".vw-empty")) return { state: "maintenance" };
			const fiberResult = extractFromReactFiber(doc);
			if (fiberResult) return fiberResult;
			if (doc.querySelector(".vw-main .novel-loading, .vw-root .novel-loading")) return { state: "pending" };
			const vwImgs = doc.querySelector(".vw-imgs");
			if (vwImgs) {
				if (vwImgs.querySelectorAll("[aria-hidden='true']").length > 0) return { state: "pending" };
				const imgs = Array.from(vwImgs.querySelectorAll("img")).filter((img) => !isAdOrChromeElement(img));
				if (vwImgs.children.length > imgs.length) return { state: "pending" };
				const cleanUrls = filterNoiseImageUrls(imgs.map((img) => img.dataset.src || img.getAttribute("src") || img.src).filter(Boolean));
				if (cleanUrls.length > 0) return {
					state: "ready",
					urls: cleanUrls
				};
			}
			return { state: "pending" };
		},
		getNavigationButton(label, doc = document) {
			const el = doc.querySelector(`.vw-act[aria-label='${label}']`);
			if (!el) return null;
			return el instanceof HTMLButtonElement && el.disabled || el.classList.contains("vw-act--disabled") || el.getAttribute("aria-disabled") === "true" ? null : el;
		},
		getActionContainer(doc = document) {
			return doc.querySelector(".vw-top-actions");
		},
		getBounceTarget(doc = document) {
			return doc.querySelector(".vw-imgs") || doc.querySelector(".vw-spread") || doc.querySelector("main.vw-main") || doc.querySelector("main.container") || doc.body;
		},
		decorateTriggerButton(button) {
			button.className = "vw-icon vw-top-viewer-trigger";
		}
	};
	var SITE_ADAPTERS = [legacyAdapter, modernAdapter];
	function resolveSiteAdapter(doc = document) {
		for (const adapter of SITE_ADAPTERS) if (adapter.isMatch(doc)) return adapter;
		return modernAdapter;
	}
	var KO_STRINGS = {
		locale: "ko",
		settings: "설정",
		keyBindings: "단축키",
		pageModeLabel: "페이지 모드",
		scrollModeLabel: "스크롤 모드",
		uiModeLabel: "인터페이스 모드",
		uiModeAuto: "자동",
		uiModeDesktop: "PC",
		uiModeMobile: "모바일",
		forceSinglePageLabel: "1장 강제 보기 (1P)",
		maxZoomOut: "최대 축소",
		maxZoomIn: "최대 확대",
		singlePageCount: "표지 한쪽 페이지 수",
		backgroundColor: "배경색",
		leftToRight: "왼쪽부터 보기",
		useFullScreen: "전체 화면",
		reset: "초기화",
		doYouReallyWantToReset: "정말 초기화하시겠어요?",
		resetToDefault: "기본값으로",
		pressKey: "키를 누르세요...",
		loading: "로딩 중...",
		failedToLoadImage: "이미지를 불러오지 못했습니다.",
		maintenanceDetected: "점검 중이거나 이미지 오류 회차입니다.",
		downloading: "다운로드 중...",
		cancel: "취소",
		downloadComplete: "다운로드 완료",
		errorOccurredWhileDownloading: "다운로드 도중 오류가 발생했습니다.",
		webtoonSpeed: "웹툰 스크롤 배속",
		webtoonAutoScroll: "웹툰 자동 스크롤",
		webtoonFriction: "웹툰 스크롤 부드러움",
		webtoonWidth: "이미지 가로 너비",
		toggleViewer: "뷰어 전환",
		nextPage: "다음 페이지",
		previousPage: "이전 페이지",
		nextSeries: "다음 시리즈",
		previousSeries: "이전 시리즈",
		download: "다운로드",
		refresh: "오류 이미지 새로고침",
		increaseSinglePageCount: "한쪽 페이지 수 늘리기",
		decreaseSinglePageCount: "한쪽 페이지 수 줄이기",
		anchorSinglePageCount: "현재 페이지 전까지 한쪽 페이지로 설정",
		speedUp: "스크롤 속도 증가",
		speedDown: "스크롤 속도 감소",
		toggleAutoScroll: "자동 스크롤 전환",
		increaseWidth: "이미지 너비 확대",
		decreaseWidth: "이미지 너비 축소"
	};
	var EN_STRINGS = {
		locale: "en",
		settings: "Settings",
		keyBindings: "Key bindings",
		pageModeLabel: "Page mode",
		scrollModeLabel: "Scroll mode",
		uiModeLabel: "UI mode",
		uiModeAuto: "Auto",
		uiModeDesktop: "PC",
		uiModeMobile: "Mobile",
		forceSinglePageLabel: "Force single page (1P)",
		maxZoomOut: "Maximum zoom out",
		maxZoomIn: "Maximum zoom in",
		singlePageCount: "Cover single page count",
		backgroundColor: "Background color",
		leftToRight: "Left to right",
		useFullScreen: "Use full screen",
		reset: "Reset",
		doYouReallyWantToReset: "Do you really want to reset?",
		resetToDefault: "Reset to default",
		pressKey: "Press a key...",
		loading: "Loading...",
		failedToLoadImage: "Failed to load image.",
		maintenanceDetected: "Episode is under maintenance or unavailable.",
		downloading: "Downloading...",
		cancel: "CANCEL",
		downloadComplete: "Download complete.",
		errorOccurredWhileDownloading: "Error occurred while downloading.",
		webtoonSpeed: "Scroll speed",
		webtoonAutoScroll: "Auto scroll",
		webtoonFriction: "Scroll friction",
		webtoonWidth: "Image width",
		toggleViewer: "Toggle viewer",
		nextPage: "Next page",
		previousPage: "Previous page",
		nextSeries: "Next series",
		previousSeries: "Previous series",
		download: "Download",
		refresh: "Refresh failed images",
		increaseSinglePageCount: "Increase single page count",
		decreaseSinglePageCount: "Decrease single page count",
		anchorSinglePageCount: "Set single page view until before current page",
		speedUp: "Increase speed",
		speedDown: "Decrease speed",
		toggleAutoScroll: "Toggle auto scroll",
		increaseWidth: "Increase image width",
		decreaseWidth: "Decrease image width"
	};
	function getTranslation() {
		if (typeof navigator !== "undefined" && Array.isArray(navigator.languages)) for (const lang of navigator.languages) {
			const prefix = lang.split("-")[0]?.toLowerCase();
			if (prefix === "ko") return KO_STRINGS;
			if (prefix === "en") return EN_STRINGS;
		}
		return KO_STRINGS;
	}
	var CRC32_TABLE = (() => {
		const table = new Uint32Array(256);
		for (let i = 0; i < 256; i++) {
			let c = i;
			for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 3988292384 ^ c >>> 1 : c >>> 1;
			table[i] = c >>> 0;
		}
		return table;
	})();
	function computeCrc32(bytes) {
		let crc = 4294967295;
		for (let i = 0; i < bytes.length; i++) crc = CRC32_TABLE[(crc ^ bytes[i]) & 255] ^ crc >>> 8;
		return (crc ^ 4294967295) >>> 0;
	}
	function toDosDateTime(date = new Date()) {
		const year = Math.max(1980, date.getFullYear());
		const month = date.getMonth() + 1;
		const day = date.getDate();
		const hours = date.getHours();
		const minutes = date.getMinutes();
		const seconds = Math.floor(date.getSeconds() / 2);
		return {
			dosTime: hours << 11 | minutes << 5 | seconds,
			dosDate: year - 1980 << 9 | month << 5 | day
		};
	}
	function buildStoreZip(entries, timestamp = new Date()) {
		const encoder = new TextEncoder();
		const { dosTime, dosDate } = toDosDateTime(timestamp);
		const UTF8_FLAG = 2048;
		const prepared = entries.map((entry) => {
			const nameBytes = encoder.encode(entry.name);
			const crc = computeCrc32(entry.data);
			return {
				nameBytes,
				data: entry.data,
				crc,
				size: entry.data.byteLength
			};
		});
		let localTotalSize = 0;
		let centralTotalSize = 0;
		for (const item of prepared) {
			localTotalSize += 30 + item.nameBytes.byteLength + item.size;
			centralTotalSize += 46 + item.nameBytes.byteLength;
		}
		const totalSize = localTotalSize + centralTotalSize + 22;
		const buffer = new ArrayBuffer(totalSize);
		const out = new Uint8Array(buffer);
		const view = new DataView(buffer);
		const offsets = [];
		let cursor = 0;
		for (const item of prepared) {
			offsets.push(cursor);
			view.setUint32(cursor, 67324752, true);
			view.setUint16(cursor + 4, 20, true);
			view.setUint16(cursor + 6, UTF8_FLAG, true);
			view.setUint16(cursor + 8, 0, true);
			view.setUint16(cursor + 10, dosTime, true);
			view.setUint16(cursor + 12, dosDate, true);
			view.setUint32(cursor + 14, item.crc, true);
			view.setUint32(cursor + 18, item.size, true);
			view.setUint32(cursor + 22, item.size, true);
			view.setUint16(cursor + 26, item.nameBytes.byteLength, true);
			view.setUint16(cursor + 28, 0, true);
			cursor += 30;
			out.set(item.nameBytes, cursor);
			cursor += item.nameBytes.byteLength;
			out.set(item.data, cursor);
			cursor += item.size;
		}
		const centralDirStart = cursor;
		for (let i = 0; i < prepared.length; i++) {
			const item = prepared[i];
			view.setUint32(cursor, 33639248, true);
			view.setUint16(cursor + 4, 20, true);
			view.setUint16(cursor + 6, 20, true);
			view.setUint16(cursor + 8, UTF8_FLAG, true);
			view.setUint16(cursor + 10, 0, true);
			view.setUint16(cursor + 12, dosTime, true);
			view.setUint16(cursor + 14, dosDate, true);
			view.setUint32(cursor + 16, item.crc, true);
			view.setUint32(cursor + 20, item.size, true);
			view.setUint32(cursor + 24, item.size, true);
			view.setUint16(cursor + 28, item.nameBytes.byteLength, true);
			view.setUint16(cursor + 30, 0, true);
			view.setUint16(cursor + 32, 0, true);
			view.setUint16(cursor + 34, 0, true);
			view.setUint16(cursor + 36, 0, true);
			view.setUint32(cursor + 38, 0, true);
			view.setUint32(cursor + 42, offsets[i], true);
			cursor += 46;
			out.set(item.nameBytes, cursor);
			cursor += item.nameBytes.byteLength;
		}
		const centralDirSize = cursor - centralDirStart;
		view.setUint32(cursor, 101010256, true);
		view.setUint16(cursor + 4, 0, true);
		view.setUint16(cursor + 6, 0, true);
		view.setUint16(cursor + 8, prepared.length, true);
		view.setUint16(cursor + 10, prepared.length, true);
		view.setUint32(cursor + 12, centralDirSize, true);
		view.setUint32(cursor + 16, centralDirStart, true);
		view.setUint16(cursor + 20, 0, true);
		return out;
	}
	function guessMediaExtension(bytes, fallbackUrl) {
		if (bytes.length >= 12) {
			if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return ".jpg";
			if (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) return ".png";
			if (bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80) return ".webp";
			if (bytes[0] === 71 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 56) return ".gif";
			if (bytes[4] === 102 && bytes[5] === 116 && bytes[6] === 121 && bytes[7] === 112 && bytes[8] === 97 && bytes[9] === 118 && bytes[10] === 105 && bytes[11] === 102) return ".avif";
		}
		if (!fallbackUrl) return ".txt";
		const extMatch = fallbackUrl.match(/\.([a-z0-9]{3,4})(?=[?#]|$)/i);
		return extMatch ? `.${extMatch[1].toLowerCase()}` : ".jpg";
	}
	function sanitizeArchiveFilename(title) {
		return title.replace(/[<>:"/\\|?*\x00-\x1f]+/g, "").trim() || "download";
	}
	var MAX_DOWNLOAD_RETRIES = 3;
	var DOWNLOAD_CONCURRENCY = 4;
	async function fetchSingleBlob(url, signal) {
		try {
			const res = await fetch(url, { signal });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return await res.blob();
		} catch (err) {
			if (signal.aborted) throw err;
			if (GmBridge.isCrossOriginFetchAvailable()) return await GmBridge.fetchBlobIgnoringCors(url, signal);
			throw err;
		}
	}
	async function fetchPageWithRetry(url, signal) {
		const errors = [];
		for (let attempt = 0; attempt < MAX_DOWNLOAD_RETRIES; attempt++) {
			if (signal.aborted) throw new DOMException("Download aborted", "AbortError");
			try {
				const blob = await fetchSingleBlob(attempt === 0 ? url : `${url}${url.includes("?") ? "&" : "?"}_dl_retry=${attempt}`, signal);
				return {
					ok: true,
					bytes: new Uint8Array(await blob.arrayBuffer())
				};
			} catch (err) {
				if (signal.aborted) throw new DOMException("Download aborted", "AbortError");
				errors.push(String(err));
			}
		}
		return {
			ok: false,
			errorLog: errors.join("\n\n")
		};
	}
	var ChapterDownloader = class {
		activeAborter = null;
		cancel() {
			this.activeAborter?.abort();
			this.activeAborter = null;
		}
		async downloadAndSave(urls, onProgress) {
			if (urls.length === 0) return false;
			this.activeAborter?.abort();
			const aborter = new AbortController();
			this.activeAborter = aborter;
			const total = urls.length;
			const padDigits = Math.max(2, Math.floor(Math.log10(total)) + 1);
			let started = 0;
			let settled = 0;
			let rejected = 0;
			const emit = (status) => {
				onProgress?.({
					total,
					started,
					settled,
					rejected,
					status
				});
			};
			const confirmUnload = (e) => {
				e.preventDefault();
				e.returnValue = "";
			};
			window.addEventListener("beforeunload", confirmUnload);
			try {
				emit("ongoing");
				const results = new Array(total);
				let nextIdx = 0;
				const worker = async () => {
					while (nextIdx < total) {
						if (aborter.signal.aborted) return;
						const idx = nextIdx++;
						const url = urls[idx];
						started++;
						emit("ongoing");
						const outcome = await fetchPageWithRetry(url, aborter.signal);
						settled++;
						if (outcome.ok) {
							const ext = guessMediaExtension(outcome.bytes, url);
							const filename = `${String(idx + 1).padStart(padDigits, "0")}${ext}`;
							results[idx] = {
								name: filename,
								data: outcome.bytes
							};
						} else {
							rejected++;
							const errBytes = new TextEncoder().encode(outcome.errorLog);
							const filename = `${String(idx + 1).padStart(padDigits, "0")}_error.txt`;
							results[idx] = {
								name: filename,
								data: errBytes
							};
						}
						emit("ongoing");
					}
				};
				const workers = [];
				for (let i = 0; i < Math.min(DOWNLOAD_CONCURRENCY, total); i++) workers.push(worker());
				await Promise.all(workers);
				if (aborter.signal.aborted) {
					emit("cancelled");
					return false;
				}
				const zipBytes = buildStoreZip(results);
				emit("complete");
				await triggerBrowserSave(new Blob([zipBytes], { type: "application/zip" }), `${sanitizeArchiveFilename(document.title)}.zip`);
				return true;
			} catch (err) {
				if (aborter.signal.aborted || err instanceof DOMException && err.name === "AbortError") {
					emit("cancelled");
					return false;
				}
				console.error("[TokiViewer] Download failed:", err);
				emit("error");
				return false;
			} finally {
				window.removeEventListener("beforeunload", confirmUnload);
				if (this.activeAborter === aborter) this.activeAborter = null;
			}
		}
	};
	async function triggerBrowserSave(blob, filename) {
		const objectUrl = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = objectUrl;
		anchor.download = filename;
		anchor.rel = "noopener";
		anchor.style.display = "none";
		document.body.appendChild(anchor);
		anchor.click();
		anchor.remove();
		setTimeout(() => {
			URL.revokeObjectURL(objectUrl);
		}, 4e4);
	}
	var MAX_RETRY_COUNT = 3;
	var ConcurrentImageQueue = class {
		callbacks;
		maxConcurrency;
		queue = [];
		activeCount = 0;
		generation = 0;
		focusIndex = 0;
		urls = [];
		retryCounts = new Map();
		completedIndices = new Set();
		inFlightIndices = new Set();
		constructor(callbacks, maxConcurrency = 3) {
			this.callbacks = callbacks;
			this.maxConcurrency = maxConcurrency;
		}
		loadChapter(urls, initialFocusIndex = 0) {
			this.cancel();
			this.focusIndex = Math.max(0, Math.min(urls.length - 1, initialFocusIndex));
			this.urls = [...urls];
			this.queue = urls.map((url, index) => ({
				index,
				url,
				retryCount: 0,
				isRetry: false
			}));
			this.drain();
		}
		setFocusIndex(index) {
			if (!Number.isFinite(index)) return;
			this.focusIndex = Math.max(0, Math.floor(index));
		}
		getFocusIndex() {
			return this.focusIndex;
		}
		cancel() {
			this.generation++;
			this.queue = [];
			this.activeCount = 0;
			this.focusIndex = 0;
			this.retryCounts.clear();
			this.completedIndices.clear();
			this.inFlightIndices.clear();
		}
		retryPage(index) {
			if (index < 0 || index >= this.urls.length) return;
			if (this.completedIndices.has(index) || this.inFlightIndices.has(index)) return;
			const currentRetries = this.retryCounts.get(index) ?? 0;
			if (currentRetries >= MAX_RETRY_COUNT) {
				this.callbacks.onError(index, this.urls[index], currentRetries);
				return;
			}
			const nextRetry = currentRetries + 1;
			this.retryCounts.set(index, nextRetry);
			this.queue = this.queue.filter((t) => t.index !== index);
			this.queue.unshift({
				index,
				url: this.urls[index],
				retryCount: nextRetry,
				isRetry: true
			});
			this.drain();
		}
		retryAllFailed() {
			for (let i = 0; i < this.urls.length; i++) if (!this.completedIndices.has(i) && !this.inFlightIndices.has(i)) {
				if (!this.queue.some((t) => t.index === i)) {
					this.retryCounts.set(i, 0);
					this.queue.push({
						index: i,
						url: this.urls[i],
						retryCount: 0,
						isRetry: true
					});
				}
			}
			this.drain();
		}
		computePriorityCost(task) {
			if (task.isRetry && task.retryCount > 0) return -1e3 + task.retryCount;
			const delta = task.index - this.focusIndex;
			if (delta >= 0) return delta;
			return Math.abs(delta) * 2 + .5;
		}
		dequeueBestTask() {
			if (this.queue.length === 0) return void 0;
			let bestIdx = 0;
			let bestCost = this.computePriorityCost(this.queue[0]);
			for (let i = 1; i < this.queue.length; i++) {
				const cost = this.computePriorityCost(this.queue[i]);
				if (cost < bestCost) {
					bestCost = cost;
					bestIdx = i;
					if (bestCost <= -999) break;
				}
			}
			const [picked] = this.queue.splice(bestIdx, 1);
			return picked;
		}
		drain() {
			const gen = this.generation;
			while (this.activeCount < this.maxConcurrency && this.queue.length > 0) {
				const task = this.dequeueBestTask();
				if (!task) break;
				if (this.completedIndices.has(task.index)) continue;
				this.activeCount++;
				this.inFlightIndices.add(task.index);
				const img = new Image();
				img.decoding = "async";
				img.onload = () => {
					if (gen !== this.generation) return;
					this.activeCount--;
					this.inFlightIndices.delete(task.index);
					this.completedIndices.add(task.index);
					this.callbacks.onLoaded({
						index: task.index,
						url: task.url,
						width: img.naturalWidth,
						height: img.naturalHeight
					});
					this.drain();
				};
				img.onerror = () => {
					if (gen !== this.generation) return;
					this.activeCount--;
					this.inFlightIndices.delete(task.index);
					this.callbacks.onError(task.index, task.url, task.retryCount);
					this.drain();
				};
				if (task.isRetry && task.retryCount > 0) {
					const sep = task.url.includes("?") ? "&" : "?";
					img.src = `${task.url}${sep}_retry=${task.retryCount}`;
				} else img.src = task.url;
			}
		}
	};
	function computePageLayout(params) {
		const { page, prefs, forceSinglePage, viewportWidth, viewportHeight } = params;
		const { webtoonMode, singlePageCount } = prefs;
		const maxZoomInExp = webtoonMode ? prefs.webtoonMaxZoomInExponent : prefs.maxZoomInExponent;
		const maxZoomOutExp = webtoonMode ? prefs.webtoonMaxZoomOutExponent : prefs.maxZoomOutExponent;
		const vWidth = viewportWidth > 0 ? viewportWidth : window.innerWidth || 1;
		const vHeight = viewportHeight > 0 ? viewportHeight : window.innerHeight || 1;
		const { naturalWidth: w, naturalHeight: h } = page;
		let ratio = 1;
		if (w > 0 || h > 0) ratio = webtoonMode ? w / vWidth : Math.max(h / vHeight, w / vWidth);
		const minZoomRatio = Math.sqrt(2) ** maxZoomOutExp;
		const maxZoomRatio = Math.sqrt(2) ** maxZoomInExp;
		const shouldBeOriginalSize = minZoomRatio < ratio || ratio < 1 / maxZoomRatio;
		const canMessUpRow = shouldBeOriginalSize && w > 0 && h > 0 && w > h;
		const fullWidth = !webtoonMode && (forceSinglePage || page.index < singlePageCount || canMessUpRow);
		const heightStr = viewportHeight > 0 ? `${viewportHeight}px` : "100vh";
		let heightCss = heightStr;
		let minHeightCss = "";
		if (webtoonMode) heightCss = "auto";
		else if (shouldBeOriginalSize) {
			minHeightCss = heightStr;
			heightCss = "auto";
		}
		const aspectRatioCss = page.status !== "complete" ? w > 0 && h > 0 ? `${w} / ${h}` : "3 / 4" : "";
		return {
			fullWidth,
			shouldBeOriginalSize,
			heightCss,
			minHeightCss,
			aspectRatioCss
		};
	}
	function computeWebtoonContainerWidthCss(webtoonWidth, uiMode) {
		if (uiMode === "mobile") return `${webtoonWidth}%`;
		const px = webtoonWidth * 8;
		return webtoonWidth <= 100 ? `min(100%, ${px}px)` : `${px}px`;
	}
	function getPageElements(scroller) {
		const pagesWrap = scroller.firstElementChild;
		if (!pagesWrap) return [];
		return Array.from(pagesWrap.children);
	}
	function findCenterCrossingRow(elements, viewportHeight) {
		const n = elements.length;
		if (n === 0) return [];
		const center = viewportHeight / 2;
		let lo = 0;
		let hi = n - 1;
		let hitIdx = -1;
		while (lo <= hi) {
			const mid = lo + hi >>> 1;
			const rect = elements[mid].getBoundingClientRect();
			if (rect.y <= center && rect.y + rect.height >= center) {
				hitIdx = mid;
				break;
			}
			if (rect.y > center) hi = mid - 1;
			else lo = mid + 1;
		}
		if (hitIdx === -1) return [];
		const row = [{
			page: elements[hitIdx],
			rect: elements[hitIdx].getBoundingClientRect()
		}];
		for (let i = hitIdx - 1; i >= 0; i--) {
			const rect = elements[i].getBoundingClientRect();
			if (rect.y <= center && rect.y + rect.height >= center) row.unshift({
				page: elements[i],
				rect
			});
			else if (rect.y + rect.height < center) break;
		}
		for (let i = hitIdx + 1; i < n; i++) {
			const rect = elements[i].getBoundingClientRect();
			if (rect.y <= center && rect.y + rect.height >= center) row.push({
				page: elements[i],
				rect
			});
			else if (rect.y > center) break;
		}
		return row;
	}
	function selectColumnFromRow(row, allElements, previousMiddle) {
		if (row.length === 0) return void 0;
		const first = row.find((r) => r.page === allElements[0]);
		if (first) return first;
		const last = row.find((r) => r.page === allElements[allElements.length - 1]);
		if (last) return last;
		const half = Math.floor(row.length / 2);
		if (row.length % 2 === 1) return row[half];
		const candidate = row[half]?.page;
		if (!candidate) return void 0;
		return previousMiddle < allElements.indexOf(candidate) ? row[half - 1] : row[half];
	}
	function getCurrentMiddleFromScroller(scroller, previousMiddle) {
		const elements = getPageElements(scroller);
		if (elements.length === 0) return null;
		const viewportHeight = scroller.getBoundingClientRect().height;
		if (viewportHeight <= 0) return null;
		const selected = selectColumnFromRow(findCenterCrossingRow(elements, viewportHeight), elements, previousMiddle);
		if (!selected) return null;
		const center = viewportHeight / 2;
		const ratio = selected.rect.height > 0 ? 1 - (selected.rect.y + selected.rect.height - center) / selected.rect.height : 0;
		return elements.indexOf(selected.page) + ratio;
	}
	function getAbovePageIndex(scroller) {
		const elements = getPageElements(scroller);
		if (elements.length === 0) return void 0;
		const firstInRow = findCenterCrossingRow(elements, scroller.clientHeight)[0]?.page;
		return firstInRow ? elements.indexOf(firstInRow) : void 0;
	}
	function restoreScrollerToMiddle(scroller, middle) {
		const target = getPageElements(scroller)[Math.floor(middle)];
		if (!target || scroller.clientHeight < 1) return;
		const scrollerHeight = scroller.getBoundingClientRect().height;
		const pageRect = target.getBoundingClientRect();
		const fraction = middle - Math.floor(middle);
		const deltaY = pageRect.y + pageRect.height * fraction - scrollerHeight / 2;
		if (Number.isFinite(deltaY) && Math.abs(deltaY) > .5) scroller.scrollBy({
			top: deltaY,
			behavior: "instant"
		});
	}
	function goToNextArea(scroller) {
		const middle = getCurrentMiddleFromScroller(scroller, 0);
		if (middle === null) return;
		const currentPage = getPageElements(scroller)[Math.floor(middle)];
		if (!currentPage) return;
		const { height: viewerHeight, bottom: viewerBottom } = scroller.getBoundingClientRect();
		const ignorableHeight = viewerHeight * .05;
		const { bottom: pageBottom } = currentPage.getBoundingClientRect();
		const remainingHeight = pageBottom - viewerBottom;
		if (remainingHeight > ignorableHeight) {
			const divisor = Math.ceil(remainingHeight / viewerHeight);
			const yDiff = Math.ceil(remainingHeight / divisor);
			scroller.scrollBy({
				top: yDiff,
				behavior: "instant"
			});
		} else goToNextRow(currentPage);
	}
	function goToPreviousArea(scroller) {
		const middle = getCurrentMiddleFromScroller(scroller, Infinity);
		if (middle === null) return;
		const currentPage = getPageElements(scroller)[Math.floor(middle)];
		if (!currentPage) return;
		const { height: viewerHeight, top: viewerTop } = scroller.getBoundingClientRect();
		const ignorableHeight = viewerHeight * .05;
		const { top: pageTop } = currentPage.getBoundingClientRect();
		const remainingHeight = viewerTop - pageTop;
		if (remainingHeight > ignorableHeight) {
			const divisor = Math.ceil(remainingHeight / viewerHeight);
			const yDiff = -Math.ceil(remainingHeight / divisor);
			scroller.scrollBy({
				top: yDiff,
				behavior: "instant"
			});
		} else goToPreviousRow(currentPage);
	}
	function goToNextRow(currentPage) {
		const currentBottom = currentPage.getBoundingClientRect().bottom - .01;
		let cursor = currentPage;
		while (cursor.nextElementSibling) {
			cursor = cursor.nextElementSibling;
			if (currentBottom <= cursor.getBoundingClientRect().top) {
				cursor.scrollIntoView({
					behavior: "instant",
					block: "start"
				});
				return;
			}
		}
		cursor.scrollIntoView({
			behavior: "instant",
			block: "end"
		});
	}
	function goToPreviousRow(currentPage) {
		const currentTop = currentPage.getBoundingClientRect().top + .01;
		let cursor = currentPage;
		while (cursor.previousElementSibling) {
			cursor = cursor.previousElementSibling;
			if (cursor.getBoundingClientRect().bottom <= currentTop) {
				cursor.scrollIntoView({
					behavior: "instant",
					block: "end"
				});
				return;
			}
		}
		cursor.scrollIntoView({
			behavior: "instant",
			block: "start"
		});
	}
	function getHostPageElements() {
		const vwImgs = document.querySelector(".vw-imgs");
		if (vwImgs && vwImgs.children.length > 0) return Array.from(vwImgs.children);
		const legacyImgs = document.querySelectorAll(".theme-viewer-images img, [data-theme-viewer-images] img");
		return Array.from(legacyImgs);
	}
	function computeViewerMiddleFromHostWindow() {
		if ((window.scrollY || document.documentElement.scrollTop || 0) < 100) return 0;
		const hostElements = getHostPageElements();
		if (hostElements.length === 0) return 0;
		const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
		const hit = findCenterCrossingRow(hostElements, viewportHeight)[0];
		if (hit && hit.rect.height > 0) {
			const center = viewportHeight / 2;
			const idx = hostElements.indexOf(hit.page);
			const ratio = 1 - (hit.rect.y + hit.rect.height - center) / hit.rect.height;
			const snapped = Math.abs(ratio - .5) < .1 ? .5 : ratio;
			return Math.max(0, idx) + Math.max(0, Math.min(1, snapped));
		}
		return 0;
	}
	function syncHostWindowToMiddle(middle, totalPages) {
		if (totalPages <= 0) return;
		const pageIndex = Math.max(0, Math.min(totalPages - 1, Math.floor(middle)));
		const fraction = middle - Math.floor(middle);
		const target = getHostPageElements()[pageIndex];
		if (target) {
			const rect = target.getBoundingClientRect();
			if (rect.height > 0) {
				const targetTop = window.scrollY + rect.y + rect.height * fraction - window.innerHeight / 2;
				window.scrollTo({
					top: Math.max(0, targetTop),
					behavior: "instant"
				});
				return;
			}
		}
		const estimatedTop = middle / totalPages * document.documentElement.scrollHeight;
		window.scrollTo({
			top: Math.max(0, estimatedTop),
			behavior: "instant"
		});
	}
	function detectMobileFormFactor() {
		if (typeof navigator === "undefined") return false;
		const ua = navigator.userAgent || "";
		if (/Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua)) return true;
		if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
			const isCoarse = window.matchMedia("(pointer: coarse)").matches;
			const isNoHover = window.matchMedia("(hover: none)").matches;
			const narrowViewport = Math.min(window.innerWidth || 1920, window.screen?.width || 1920) <= 1024;
			if (isCoarse && (isNoHover || narrowViewport)) return true;
		}
		return false;
	}
	function resolveEffectiveUIMode(preference = "auto") {
		if (preference === "desktop" || preference === "mobile") return preference;
		return detectMobileFormFactor() ? "mobile" : "desktop";
	}
	function resolveEffectiveForceSinglePage(forceSinglePagePref, effectiveUIMode) {
		if (typeof forceSinglePagePref === "boolean") return forceSinglePagePref;
		return effectiveUIMode === "mobile";
	}
	var PREF_KEYS = Object.keys(DEFAULT_PREFERENCES);
	var ViewerStore = class {
		preset = "default";
		scriptDefaults = {};
		storedPrefs = {};
		storedKeyBindings = {};
		unwatchFns = [];
		isImmersive = false;
		isFullscreen = false;
		status = "idle";
		statusMessage = "";
		pages = [];
		seriesNav = {
			hasPrevious: false,
			hasNext: false
		};
		isSettingsOpen = false;
		isMobileMenuOpen = false;
		scrollMiddle = 0;
		viewportSize = {
			width: 0,
			height: 0
		};
		listeners = new Map();
		constructor(initialPreset = "default", scriptDefaults = {}) {
			this.setPreset(initialPreset, scriptDefaults);
		}
		subscribe(topic, listener) {
			let set = this.listeners.get(topic);
			if (!set) {
				set = new Set();
				this.listeners.set(topic, set);
			}
			set.add(listener);
			return () => {
				set?.delete(listener);
			};
		}
		emit(topic, payload) {
			const set = this.listeners.get(topic);
			if (!set) return;
			for (const fn of set) fn(payload);
		}
		setPreset(preset, scriptDefaults = {}) {
			this.disposeWatchers();
			this.preset = preset;
			this.scriptDefaults = { ...scriptDefaults };
			this.storedPrefs = {};
			for (const key of PREF_KEYS) {
				const storageKey = `${PREF_KEY_PREFIX}.${this.preset}.${key}`;
				const val = GmBridge.get(storageKey, void 0);
				if (val !== void 0) this.storedPrefs[key] = val;
				const unwatch = GmBridge.watch(storageKey, (newVal) => {
					if (newVal === void 0) delete this.storedPrefs[key];
					else this.storedPrefs[key] = newVal;
					this.emit("preferences", key);
				});
				this.unwatchFns.push(unwatch);
			}
			const kbKey = `${KEYBINDINGS_KEY_PREFIX}.${this.preset}`;
			const storedKb = GmBridge.get(kbKey, void 0);
			this.storedKeyBindings = storedKb && typeof storedKb === "object" ? { ...storedKb } : {};
			this.unwatchFns.push(GmBridge.watch(kbKey, (newKb) => {
				this.storedKeyBindings = newKb && typeof newKb === "object" ? { ...newKb } : {};
				this.emit("keybindings");
			}));
			this.emit("preferences");
			this.emit("keybindings");
		}
		disposeWatchers() {
			for (const unwatch of this.unwatchFns) unwatch();
			this.unwatchFns = [];
		}
		getPreferences() {
			return {
				...DEFAULT_PREFERENCES,
				...this.scriptDefaults,
				...this.storedPrefs
			};
		}
		getEffectiveUIMode() {
			return resolveEffectiveUIMode(this.getPreferences().uiMode);
		}
		getEffectiveForceSinglePage() {
			return resolveEffectiveForceSinglePage(this.getPreferences().forceSinglePage, this.getEffectiveUIMode());
		}
		setPreference(key, value) {
			const storageKey = `${PREF_KEY_PREFIX}.${this.preset}.${key}`;
			this.storedPrefs[key] = value;
			GmBridge.set(storageKey, value);
			this.emit("preferences", key);
		}
		resetAllPreferences() {
			for (const key of PREF_KEYS) {
				const storageKey = `${PREF_KEY_PREFIX}.${this.preset}.${key}`;
				delete this.storedPrefs[key];
				GmBridge.remove(storageKey);
			}
			this.emit("preferences");
		}
		getKeyBindings() {
			const merged = { ...DEFAULT_KEY_BINDINGS };
			for (const [action, keys] of Object.entries(this.storedKeyBindings)) if (Array.isArray(keys)) merged[action] = [...keys];
			return merged;
		}
		setActionKeyBindings(action, keys) {
			const kbKey = `${KEYBINDINGS_KEY_PREFIX}.${this.preset}`;
			this.storedKeyBindings = {
				...this.storedKeyBindings,
				[action]: [...keys]
			};
			GmBridge.set(kbKey, this.storedKeyBindings);
			this.emit("keybindings");
		}
		resetAllKeyBindings() {
			const kbKey = `${KEYBINDINGS_KEY_PREFIX}.${this.preset}`;
			this.storedKeyBindings = {};
			GmBridge.remove(kbKey);
			this.emit("keybindings");
		}
		getGlobalKeyMap() {
			const bindings = this.getKeyBindings();
			const map = new Map();
			for (const action of GLOBAL_ACTIONS) for (const code of bindings[action] || []) map.set(code, action);
			return map;
		}
		getElementKeyMap() {
			const bindings = this.getKeyBindings();
			const map = new Map();
			for (const action of ELEMENT_ACTIONS) for (const code of bindings[action] || []) map.set(code, action);
			return map;
		}
		getViewerMode() {
			if (this.isFullscreen) return "fullscreen";
			if (this.isImmersive) return "window";
			return "normal";
		}
		getIsImmersive() {
			return this.isImmersive;
		}
		getIsFullscreen() {
			return this.isFullscreen;
		}
		setModeFlags(flags) {
			const prevMode = this.getViewerMode();
			const prevImmersive = this.isImmersive;
			const prevFullscreen = this.isFullscreen;
			if (flags.isImmersive !== void 0) {
				this.isImmersive = flags.isImmersive;
				GmBridge.setWasImmersive(flags.isImmersive);
				if (!flags.isImmersive) {
					this.isMobileMenuOpen = false;
					this.isSettingsOpen = false;
				}
			}
			if (flags.isFullscreen !== void 0) this.isFullscreen = flags.isFullscreen;
			if (prevMode !== this.getViewerMode() || prevImmersive !== this.isImmersive || prevFullscreen !== this.isFullscreen) {
				this.emit("mode");
				this.emit("overlay");
			}
		}
		getStatus() {
			return this.status;
		}
		getStatusMessage() {
			return this.statusMessage;
		}
		setStatus(status, message = "") {
			if (this.status === status && this.statusMessage === message) return;
			this.status = status;
			this.statusMessage = message;
			this.emit("status");
		}
		getPages() {
			return this.pages;
		}
		setPages(urls) {
			this.pages = urls.map((url, index) => ({
				index,
				url,
				status: "loading",
				naturalWidth: 0,
				naturalHeight: 0,
				retryCount: 0,
				triedUrls: [url]
			}));
			this.emit("pages");
		}
		updatePageItem(index, patch) {
			const current = this.pages[index];
			if (!current) return;
			this.pages[index] = {
				...current,
				...patch
			};
			this.emit("page-item", index);
		}
		getSeriesNav() {
			return this.seriesNav;
		}
		setSeriesNav(nav) {
			this.seriesNav = nav;
			this.emit("series");
		}
		getIsSettingsOpen() {
			return this.isSettingsOpen;
		}
		setSettingsOpen(open) {
			if (this.isSettingsOpen === open) return;
			this.isSettingsOpen = open;
			this.emit("overlay");
		}
		getIsMobileMenuOpen() {
			return this.isMobileMenuOpen;
		}
		setMobileMenuOpen(open) {
			if (this.isMobileMenuOpen === open) return;
			this.isMobileMenuOpen = open;
			this.emit("overlay");
		}
		toggleMobileMenu() {
			this.setMobileMenuOpen(!this.isMobileMenuOpen);
		}
		getScrollMiddle() {
			return this.scrollMiddle;
		}
		setScrollMiddle(middle) {
			this.scrollMiddle = middle;
		}
		getViewportSize() {
			return this.viewportSize;
		}
		setViewportSize(width, height) {
			if (this.viewportSize.width === width && this.viewportSize.height === height) return false;
			this.viewportSize = {
				width,
				height
			};
			return true;
		}
	};
	var WebtoonScrollEngine = class {
		store;
		scroller = null;
		rafId = null;
		velocity = 0;
		subpixelAccumulator = 0;
		lastFrameTime = 0;
		isTouching = false;
		heldDirections = new Set();
		wakeLock = null;
		unsubStore = null;
		constructor(store) {
			this.store = store;
			this.unsubStore = this.store.subscribe("preferences", () => {
				this.syncLifecycle();
			});
			this.store.subscribe("mode", () => {
				this.syncLifecycle();
			});
			document.addEventListener("visibilitychange", this.handleVisibilityChange);
		}
		attach(scroller) {
			if (this.scroller === scroller) return;
			this.detach();
			this.scroller = scroller;
			scroller.addEventListener("wheel", this.handleWheel, { passive: false });
			scroller.addEventListener("touchstart", this.handleTouchStart, { passive: true });
			scroller.addEventListener("touchend", this.handleTouchEnd, { passive: true });
			scroller.addEventListener("touchcancel", this.handleTouchEnd, { passive: true });
			this.syncLifecycle();
		}
		detach() {
			if (this.scroller) {
				this.scroller.removeEventListener("wheel", this.handleWheel);
				this.scroller.removeEventListener("touchstart", this.handleTouchStart);
				this.scroller.removeEventListener("touchend", this.handleTouchEnd);
				this.scroller.removeEventListener("touchcancel", this.handleTouchEnd);
				this.scroller = null;
			}
			this.stopLoop();
			this.releaseWakeLock();
		}
		dispose() {
			this.detach();
			this.unsubStore?.();
			document.removeEventListener("visibilitychange", this.handleVisibilityChange);
		}
		setKeyHold(direction, pressed, isRepeat) {
			const prefs = this.store.getPreferences();
			if (!prefs.webtoonMode || !this.store.getIsImmersive()) return;
			if (pressed) {
				if (!isRepeat) this.velocity += (direction === "next" ? 15 : -15) * prefs.webtoonScrollSpeed;
				this.heldDirections.add(direction);
				this.ensureLoopRunning();
			} else this.heldDirections.delete(direction);
		}
		nudgeScroll(direction) {
			if (!this.store.getPreferences().webtoonMode || !this.scroller) return;
			const step = (this.scroller.clientHeight || window.innerHeight) * .75;
			this.scroller.scrollBy({
				top: direction === "next" ? step : -step,
				behavior: "smooth"
			});
		}
		clearKeyHolds() {
			this.heldDirections.clear();
		}
		isActiveWebtoon() {
			const prefs = this.store.getPreferences();
			return Boolean(this.scroller && this.store.getIsImmersive() && prefs.webtoonMode);
		}
		syncLifecycle() {
			const prefs = this.store.getPreferences();
			if (!this.isActiveWebtoon()) {
				this.heldDirections.clear();
				this.velocity = 0;
				this.subpixelAccumulator = 0;
				this.stopLoop();
				this.releaseWakeLock();
				return;
			}
			if (prefs.webtoonAutoScroll) {
				this.requestWakeLock();
				this.ensureLoopRunning();
			} else {
				this.releaseWakeLock();
				if (this.heldDirections.size === 0 && Math.abs(this.velocity) < .1) this.stopLoop();
			}
		}
		handleVisibilityChange = () => {
			if (document.visibilityState === "visible") {
				const prefs = this.store.getPreferences();
				if (this.isActiveWebtoon() && prefs.webtoonAutoScroll) this.requestWakeLock();
			}
		};
		async requestWakeLock() {
			if (this.wakeLock || !("wakeLock" in navigator)) return;
			try {
				this.wakeLock = await navigator.wakeLock.request("screen");
				this.wakeLock.addEventListener("release", () => {
					this.wakeLock = null;
				});
			} catch {}
		}
		releaseWakeLock() {
			if (this.wakeLock) {
				this.wakeLock.release().catch(() => {});
				this.wakeLock = null;
			}
		}
		handleTouchStart = () => {
			this.isTouching = true;
			this.velocity = 0;
			this.subpixelAccumulator = 0;
		};
		handleTouchEnd = () => {
			this.isTouching = false;
			if (this.isActiveWebtoon() && this.store.getPreferences().webtoonAutoScroll) this.ensureLoopRunning();
		};
		handleWheel = (event) => {
			if (!this.isActiveWebtoon() || event.ctrlKey) return;
			const prefs = this.store.getPreferences();
			if (this.store.getEffectiveUIMode() === "desktop" && !prefs.webtoonAutoScroll) return;
			event.preventDefault();
			if (!this.isTouching) {
				let dy = event.deltaY;
				if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) dy *= 33.33;
				else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) dy *= 100;
				const dampened = Math.sign(dy) * Math.pow(Math.abs(dy), .85) * 1.2;
				this.velocity += dampened;
				this.ensureLoopRunning();
			}
		};
		ensureLoopRunning() {
			if (this.rafId !== null) return;
			this.lastFrameTime = performance.now();
			this.rafId = requestAnimationFrame(this.tick);
		}
		stopLoop() {
			if (this.rafId !== null) {
				cancelAnimationFrame(this.rafId);
				this.rafId = null;
			}
		}
		tick = (now) => {
			this.rafId = null;
			if (!this.scroller || !this.isActiveWebtoon()) return;
			const prefs = this.store.getPreferences();
			const dt = Math.min((now - this.lastFrameTime) / 1e3, .05);
			this.lastFrameTime = now;
			let targetVelocity = 0;
			if (this.heldDirections.has("next")) targetVelocity = 1200 * prefs.webtoonScrollSpeed;
			else if (this.heldDirections.has("prev")) targetVelocity = -1200 * prefs.webtoonScrollSpeed;
			else if (prefs.webtoonAutoScroll && !this.isTouching) targetVelocity = 400 * prefs.webtoonScrollSpeed;
			const lerpFactor = 1 - Math.pow(.85, dt * 60);
			if (targetVelocity !== 0) this.velocity += (targetVelocity - this.velocity) * lerpFactor;
			else if (!this.isTouching) this.velocity *= Math.pow(prefs.webtoonFriction, dt * 60);
			if (!this.isTouching && Math.abs(this.velocity) > .1) {
				this.subpixelAccumulator += this.velocity * dt;
				const intDelta = Math.trunc(this.subpixelAccumulator);
				if (intDelta !== 0) {
					this.scroller.scrollBy(0, intDelta);
					this.subpixelAccumulator -= intDelta;
				}
			} else if (this.isTouching) {
				this.velocity = 0;
				this.subpixelAccumulator = 0;
			}
			if (prefs.webtoonAutoScroll || this.heldDirections.size > 0 || Math.abs(this.velocity) > .1) this.rafId = requestAnimationFrame(this.tick);
			else {
				this.velocity = 0;
				this.subpixelAccumulator = 0;
			}
		};
	};
	var TRIGGER_BTN_CLASS = "vw-top-viewer-trigger";
	function injectHostTriggerButton(onOpenViewer) {
		const adapter = resolveSiteAdapter();
		const container = adapter.getActionContainer();
		if (!container) return;
		if (container.querySelector(`.${TRIGGER_BTN_CLASS}`)) return;
		const wrap = document.createElement("div");
		wrap.className = "vw-viewer-wrap";
		wrap.style.display = "inline-block";
		wrap.style.verticalAlign = "middle";
		const button = document.createElement("button");
		button.type = "button";
		button.title = "뷰어 모드";
		button.setAttribute("aria-label", "뷰어 모드");
		button.textContent = "📖";
		adapter.decorateTriggerButton(button);
		button.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			onOpenViewer();
		});
		wrap.appendChild(button);
		container.prepend(wrap);
	}
	function playBoundaryBounce(directionLabel, scrollerIfActive) {
		const adapter = resolveSiteAdapter();
		const target = scrollerIfActive || document.fullscreenElement || adapter.getBounceTarget();
		const offsetPx = directionLabel === "다음화" ? 10 : -10;
		target?.animate?.([
			{ transform: "translateX(0)" },
			{ transform: `translateX(${offsetPx}px)` },
			{ transform: `translateX(${offsetPx / -2}px)` },
			{ transform: "translateX(0)" }
		], {
			duration: 300,
			easing: "ease-out"
		});
	}
	var viewer_default = ":host{all:initial;z-index:2147483640;pointer-events:none;color:#0f172a;width:0;height:0;font-family:Pretendard,-apple-system,BlinkMacSystemFont,Apple SD Gothic Neo,Noto Sans KR,sans-serif;font-size:16px;position:fixed;inset:0}:host(.is-active){pointer-events:auto;width:100vw;height:100dvh}*,:before,:after{box-sizing:border-box}.vcv-root{-webkit-user-select:none;user-select:none;width:100%;height:100%;display:none;position:relative;overflow:hidden}:host(.is-active) .vcv-root{display:block}.vcv-root :focus-visible{outline:none}.vcv-scroller{will-change:scroll-position;width:100%;height:100%;position:relative}.vcv-scroller.is-page-mode{scrollbar-width:none!important;touch-action:none!important;overflow:hidden!important}.vcv-scroller.is-page-mode::-webkit-scrollbar{display:none}.vcv-scroller.is-webtoon-mode{-webkit-overflow-scrolling:touch;touch-action:pan-y;scrollbar-width:thin;scrollbar-color:#64748b8c transparent;overflow-x:auto;overflow-y:auto!important}.vcv-scroller.is-webtoon-mode::-webkit-scrollbar{width:8px;height:8px}.vcv-scroller.is-webtoon-mode::-webkit-scrollbar-thumb{background:#0f172a73;border:1px solid #ffffff80;border-radius:4px}.vcv-pages{flex-flow:row-reverse wrap;justify-content:center;align-items:center;margin:0;padding:0;display:flex}.vcv-pages.is-ltr{flex-flow:wrap}.vcv-pages.is-webtoon{flex-flow:column;width:100%}.vcv-page{flex-shrink:0;justify-content:center;align-items:center;max-width:100%;height:100vh;display:flex;position:relative}.vcv-page.is-full-width{width:100%}.vcv-page.is-webtoon{flex-direction:column;width:100%;max-width:none;height:auto;margin:0 auto;padding:0}.vcv-page img{object-fit:contain;-webkit-user-drag:none;max-width:100%;height:100%;display:block;position:relative}.vcv-page img.is-original{height:auto;max-height:none}.vcv-page.is-webtoon img{height:auto;width:var(--webtoon-width,100%);object-fit:contain;max-width:none}.vcv-page img.is-hidden{display:none}.vcv-spinner{pointer-events:none;justify-content:center;align-items:center;margin:auto;display:flex;position:absolute;inset:0}.vcv-spinner span{background:#94a3b8d9;border-radius:4px;width:12px;height:36px;margin:0 4px;animation:1.1s cubic-bezier(0,.5,.5,1) infinite vcv-pulse;display:inline-block;box-shadow:0 0 6px #0003}.vcv-spinner span:first-child{animation-delay:-.24s}.vcv-spinner span:nth-child(2){animation-delay:-.12s}.vcv-spinner span:nth-child(3){animation-delay:0s}@keyframes vcv-pulse{0%{opacity:1;transform:scaleY(1.4)}50%,to{opacity:.55;transform:scaleY(.75)}}.vcv-error-card{color:#7f1d1d;cursor:pointer;word-break:break-all;text-align:center;background:#ffffffeb;border-radius:12px;flex-direction:column;justify-content:center;align-items:center;gap:8px;max-width:85vw;margin:1rem;padding:1.25rem 1.5rem;display:flex;box-shadow:0 4px 16px #0000002e}.vcv-error-card:hover{background:#fff}.vcv-error-card svg{fill:#dc2626;width:44px;height:44px}.vcv-error-url{color:#64748b;max-width:60ch;font-size:12px}.vcv-center-status{color:#fff;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);pointer-events:none;text-align:center;z-index:10;background:#0f172ac7;border-radius:12px;padding:14px 24px;font-size:1.5rem;font-weight:700;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%)}.vcv-icon-btn{cursor:pointer;color:#0f172a;background:0 0;border:none;justify-content:center;align-items:center;padding:0;display:flex}.vcv-icon-btn svg{opacity:.5;filter:drop-shadow(0 0 1.5px #fff)drop-shadow(0 0 1.5px #fff);pointer-events:none;width:38px;height:38px;transition:opacity .15s,transform .15s}.vcv-icon-btn:hover svg,.vcv-icon-btn:focus-visible svg{opacity:1;transform:scale(1.1)}.vcv-pc-left-bottom{z-index:20;flex-direction:column;align-items:center;gap:14px;display:flex;position:absolute;bottom:1.5%;left:1%}.vcv-pc-fullscreen-btn{z-index:20;position:absolute;bottom:1.5%;right:1%}.vcv-side-btn{cursor:pointer;z-index:15;background:0 0;border:none;justify-content:center;align-items:center;display:flex;position:absolute}.vcv-side-btn.is-desktop{width:9%;height:calc(100% - 64px);top:0;bottom:64px}.vcv-side-btn.is-desktop.is-left{left:0}.vcv-side-btn.is-desktop.is-right{right:0}.vcv-side-btn.is-desktop svg{opacity:.5;filter:drop-shadow(0 0 1.5px #fff)drop-shadow(0 0 1.5px #fff);width:3vmin;min-width:24px;height:3vmin;min-height:24px;transition:transform .2s ease-in-out,opacity .2s}.vcv-side-btn.is-desktop.is-left:not(:hover) svg{transform:translate(-60%)}.vcv-side-btn.is-desktop.is-left:hover svg{opacity:.95;transform:translate(-15%)}.vcv-side-btn.is-desktop.is-right:not(:hover) svg{transform:translate(60%)}.vcv-side-btn.is-desktop.is-right:hover svg{opacity:.95;transform:translate(15%)}.vcv-side-btn:disabled{pointer-events:none;opacity:.3!important;cursor:not-allowed!important}.vcv-side-btn.is-mobile{-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);z-index:30;color:#fff;background:#0f172a8c;width:48px;height:80px;transition:opacity .25s,transform .15s;top:50%;transform:translateY(-50%);box-shadow:0 4px 12px #00000047}.vcv-side-btn.is-mobile.is-left{border-radius:0 30px 30px 0;left:0}.vcv-side-btn.is-mobile.is-right{border-radius:30px 0 0 30px;right:0}.vcv-side-btn.is-mobile:active{background:#0f172acc;transform:translateY(-50%)scale(.95)}.vcv-side-btn.is-mobile svg{color:#fff;fill:currentColor;width:22px;height:22px}.vcv-mobile-bar{-webkit-backdrop-filter:blur(20px);z-index:35;opacity:0;pointer-events:none;background:#0f172adb;border:1px solid #ffffff24;border-radius:20px;justify-content:space-evenly;align-items:center;width:90%;max-width:480px;height:68px;padding:0 10px;transition:transform .3s cubic-bezier(.4,0,.2,1),opacity .25s;display:flex;position:absolute;bottom:20px;left:50%;transform:translate(-50%)translateY(110px);box-shadow:0 10px 32px #0006}.vcv-mobile-bar.is-open{opacity:1;pointer-events:auto;transform:translate(-50%)translateY(0)}.vcv-mobile-action-btn{color:#f1f5f9;cursor:pointer;background:#ffffff12;border:1px solid #ffffff1f;border-radius:14px;justify-content:center;align-items:center;width:48px;height:48px;font-size:13px;font-weight:800;transition:transform .12s,background .15s,border-color .15s;display:flex}.vcv-mobile-action-btn svg{color:#fff;width:22px;height:22px}.vcv-mobile-action-btn:active{transform:scale(.91)}.vcv-mobile-action-btn.is-active{color:#fff;background:#3b82f66b;border-color:#60a5fa}.vcv-backdrop{z-index:50;background:#0000008c;justify-content:center;align-items:center;padding:16px;display:flex;position:absolute;inset:0}.vcv-dialog-wrap{flex-direction:column;width:min(500px,92vw);max-height:88vh;display:flex;position:relative}.vcv-dialog-close{color:#334155;cursor:pointer;z-index:2;background:#fff;border:2px solid #334155;border-radius:50%;justify-content:center;align-items:center;width:36px;height:36px;font-size:20px;font-weight:800;line-height:1;transition:all .2s;display:flex;position:absolute;top:-14px;right:-14px;box-shadow:0 4px 10px #0000002e}.vcv-dialog-close:hover{color:#fff;background:#ef4444;border-color:#ef4444;transform:rotate(90deg)scale(1.08)}.vcv-dialog{color:#0f172a;background:#fff;border-radius:16px;max-height:88vh;padding:22px;overflow-y:auto;box-shadow:0 20px 50px #00000059}.vcv-tabs{gap:8px;margin-bottom:16px;display:flex}.vcv-tab-btn{color:#64748b;cursor:pointer;background:0 0;border:1px solid #0000;border-radius:10px;flex:1;padding:8px 12px;font-size:16px;font-weight:700}.vcv-tab-btn.is-selected{color:#0f172a;background:#f8fafc;border-color:#0f172a}.vcv-segmented{background:#f1f5f9;border:1px solid #e2e8f0;border-radius:12px;gap:6px;margin-bottom:16px;padding:4px;display:flex}.vcv-seg-btn{color:#64748b;cursor:pointer;background:0 0;border:none;border-radius:8px;flex:1;padding:9px 10px;font-size:14px;font-weight:700;transition:all .15s}.vcv-seg-btn.is-active{color:#fff;background:#3b82f6;box-shadow:0 2px 6px #3b82f666}.vcv-config-sheet{flex-direction:column;gap:12px;display:flex}.vcv-config-row{justify-content:space-between;align-items:center;gap:12px;min-height:34px;display:flex}.vcv-config-label{color:#1e293b;flex:1.6;font-size:14.5px;font-weight:600}.vcv-config-control{flex:1;justify-content:flex-end;align-items:center;display:flex}.vcv-input-num{text-align:center;border:1px solid #cbd5e1;border-radius:6px;width:96px;padding:5px 8px;font-size:14px}.vcv-input-range{cursor:pointer;width:120px}.vcv-input-color{cursor:pointer;background:#fff;border:1px solid #cbd5e1;border-radius:6px;width:56px;height:30px;padding:2px}.vcv-mini-seg{background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;gap:3px;padding:3px;display:inline-flex}.vcv-mini-seg button{color:#475569;cursor:pointer;background:0 0;border:none;border-radius:6px;padding:4px 8px;font-size:12px;font-weight:700}.vcv-mini-seg button.is-active{color:#fff;background:#0f172a}.vcv-switch{width:50px;height:26px;display:inline-block;position:relative}.vcv-switch input{opacity:0;width:0;height:0}.vcv-switch-slider{cursor:pointer;background-color:#94a3b8;border-radius:26px;transition:all .22s;position:absolute;inset:0}.vcv-switch-slider:before{content:\"\";background-color:#fff;border-radius:50%;width:20px;height:20px;transition:all .22s;position:absolute;bottom:3px;left:3px}.vcv-switch input:checked+.vcv-switch-slider{background-color:#22c55e}.vcv-switch input:checked+.vcv-switch-slider:before{transform:translate(24px)}.vcv-reset-btn{color:#ef4444;cursor:pointer;background:0 0;border:1px solid #ef4444;border-radius:8px;margin-top:6px;padding:8px 12px;font-size:13.5px;font-weight:700;transition:background .15s}.vcv-reset-btn:hover{background:#fef2f2}.vcv-kb-list{flex-direction:column;gap:8px;display:flex}.vcv-kb-row{border-bottom:1px solid #f1f5f9;align-items:center;gap:8px;padding:6px 0;display:flex}.vcv-kb-name{color:#334155;flex:0 0 42%;font-size:13.5px;font-weight:600}.vcv-kb-keys{flex-wrap:wrap;flex:1;align-items:center;gap:5px;display:flex}.vcv-kb-badge{background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;align-items:center;gap:4px;padding:3px 7px;font-size:12.5px;font-weight:600;display:inline-flex}.vcv-kb-badge.is-listening{color:#854d0e;background:#fef9c3;border-color:#eab308}.vcv-kb-remove{color:#64748b;cursor:pointer;background:0 0;border:none;padding:0 2px;font-size:14px;line-height:1}.vcv-kb-remove:hover{color:#dc2626}.vcv-kb-add{color:#64748b;cursor:pointer;background:0 0;border:1px dashed #94a3b8;border-radius:6px;padding:2px 8px;font-size:13px}.vcv-kb-add:hover{color:#16a34a;background:#f0fdf4;border-color:#22c55e}.vcv-kb-reset-one{color:#64748b;cursor:pointer;background:0 0;border:none;padding:2px 6px;font-size:15px}.vcv-kb-reset-one:hover{color:#0f172a}.vcv-toast-stack{z-index:60;pointer-events:none;flex-direction:column;gap:10px;max-width:min(360px,90vw);display:flex;position:absolute;top:16px;right:16px}.vcv-toast{pointer-events:auto;color:#f8fafc;background:#0f172aeb;border-left:4px solid #3b82f6;border-radius:12px;flex-direction:column;gap:8px;padding:12px 16px;font-size:13.5px;font-weight:600;display:flex;box-shadow:0 8px 24px #0000004d}.vcv-toast.is-success{border-left-color:#22c55e}.vcv-toast.is-warning{border-left-color:#f59e0b}.vcv-toast.is-error{border-left-color:#ef4444}.vcv-toast-row{justify-content:space-between;align-items:center;gap:12px;display:flex}.vcv-toast-cancel{color:#fff;cursor:pointer;background:#ffffff1a;border:1px solid #ffffff40;border-radius:6px;padding:4px 10px;font-size:12px;font-weight:700}.vcv-toast-cancel:hover{background:#ef4444a6}.vcv-progress-track{background:#ffffff2e;border-radius:3px;width:100%;height:6px;overflow:hidden}.vcv-progress-fill{background:#3b82f6;width:0%;height:100%;transition:width .15s}";
	var SVG_SETTINGS = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="12" cy="12" r="3"></circle>
  <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"></path>
</svg>`;
	var SVG_DOWNLOAD = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"></path>
  <polyline points="7 10 12 15 17 10"></polyline>
  <line x1="12" y1="15" x2="12" y2="3"></line>
</svg>`;
	var SVG_FULLSCREEN = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
  <polyline points="15 3 21 3 21 9"></polyline>
  <polyline points="9 21 3 21 3 15"></polyline>
  <line x1="21" y1="3" x2="14" y2="10"></line>
  <line x1="3" y1="21" x2="10" y2="14"></line>
</svg>`;
	var SVG_CLOSE = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
  <line x1="18" y1="6" x2="6" y2="18"></line>
  <line x1="6" y1="6" x2="18" y2="18"></line>
</svg>`;
	var SVG_ARROW_LEFT = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
  <polyline points="15 18 9 12 15 6"></polyline>
</svg>`;
	var SVG_ARROW_RIGHT = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
  <polyline points="9 18 15 12 9 6"></polyline>
</svg>`;
	var SVG_ERROR_CIRCLE = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="12" cy="12" r="10"></circle>
  <line x1="15" y1="9" x2="9" y2="15"></line>
  <line x1="9" y1="9" x2="15" y2="15"></line>
</svg>`;
	function formatZoomMultiplier(exponent) {
		const val = Math.sqrt(2) ** exponent;
		return !Number.isFinite(val) ? "∞" : `${val.toPrecision(2)}x`;
	}
	var SettingsModalView = class {
		rootEl;
		store;
		onClosed;
		backdropEl = null;
		activeTab = "settings";
		isConfirmingReset = false;
		editingAction = null;
		keyCaptureCleanup = null;
		constructor(rootEl, store, onClosed) {
			this.rootEl = rootEl;
			this.store = store;
			this.onClosed = onClosed;
			this.store.subscribe("overlay", () => this.syncVisibility());
			this.store.subscribe("preferences", () => {
				if (this.backdropEl) this.renderContent();
			});
			this.store.subscribe("keybindings", () => {
				if (this.backdropEl && this.activeTab === "keybindings") this.renderContent();
			});
		}
		syncVisibility() {
			const shouldOpen = this.store.getIsSettingsOpen();
			if (shouldOpen && !this.backdropEl) this.mount();
			else if (!shouldOpen && this.backdropEl) this.unmount();
		}
		mount() {
			this.isConfirmingReset = false;
			this.editingAction = null;
			const backdrop = document.createElement("div");
			backdrop.className = "vcv-backdrop";
			backdrop.addEventListener("click", (e) => {
				if (e.target === backdrop) this.close();
			});
			this.backdropEl = backdrop;
			this.rootEl.appendChild(backdrop);
			this.renderContent();
		}
		unmount() {
			this.clearKeyCapture();
			this.backdropEl?.remove();
			this.backdropEl = null;
			this.editingAction = null;
			this.isConfirmingReset = false;
		}
		close() {
			this.store.setSettingsOpen(false);
			this.onClosed();
		}
		isListeningForKey() {
			return this.editingAction !== null;
		}
		clearKeyCapture() {
			this.keyCaptureCleanup?.();
			this.keyCaptureCleanup = null;
		}
		startKeyCapture(action) {
			this.clearKeyCapture();
			this.editingAction = action;
			this.renderContent();
			const handler = (event) => {
				event.preventDefault();
				event.stopPropagation();
				event.stopImmediatePropagation();
				if (event.code !== "Escape") {
					const current = this.store.getKeyBindings()[action] || [];
					if (!current.includes(event.code)) this.store.setActionKeyBindings(action, [...current, event.code]);
				}
				this.editingAction = null;
				this.clearKeyCapture();
				this.renderContent();
			};
			window.addEventListener("keydown", handler, { capture: true });
			this.keyCaptureCleanup = () => {
				window.removeEventListener("keydown", handler, { capture: true });
			};
		}
		renderContent() {
			if (!this.backdropEl) return;
			const strings = getTranslation();
			const uiMode = this.store.getEffectiveUIMode();
			if (uiMode === "mobile" && this.activeTab === "keybindings") this.activeTab = "settings";
			this.backdropEl.innerHTML = "";
			const wrap = document.createElement("div");
			wrap.className = "vcv-dialog-wrap";
			wrap.addEventListener("click", (e) => e.stopPropagation());
			const closeBtn = document.createElement("button");
			closeBtn.type = "button";
			closeBtn.className = "vcv-dialog-close";
			closeBtn.textContent = "×";
			closeBtn.addEventListener("click", () => this.close());
			const dialog = document.createElement("div");
			dialog.className = "vcv-dialog";
			if (uiMode === "desktop") {
				const tabs = document.createElement("div");
				tabs.className = "vcv-tabs";
				const tabSettings = document.createElement("button");
				tabSettings.type = "button";
				tabSettings.className = `vcv-tab-btn ${this.activeTab === "settings" ? "is-selected" : ""}`;
				tabSettings.textContent = strings.settings;
				tabSettings.addEventListener("click", () => {
					this.clearKeyCapture();
					this.editingAction = null;
					this.activeTab = "settings";
					this.renderContent();
				});
				const tabKb = document.createElement("button");
				tabKb.type = "button";
				tabKb.className = `vcv-tab-btn ${this.activeTab === "keybindings" ? "is-selected" : ""}`;
				tabKb.textContent = strings.keyBindings;
				tabKb.addEventListener("click", () => {
					this.activeTab = "keybindings";
					this.renderContent();
				});
				tabs.append(tabSettings, tabKb);
				dialog.appendChild(tabs);
			}
			if (this.activeTab === "settings") dialog.appendChild(this.buildSettingsSheet());
			else dialog.appendChild(this.buildKeyBindingsSheet());
			wrap.append(closeBtn, dialog);
			this.backdropEl.appendChild(wrap);
		}
		buildSettingsSheet() {
			const strings = getTranslation();
			const prefs = this.store.getPreferences();
			const uiMode = this.store.getEffectiveUIMode();
			const forceSinglePage = this.store.getEffectiveForceSinglePage();
			const sheet = document.createElement("div");
			sheet.className = "vcv-config-sheet";
			const modeSeg = document.createElement("div");
			modeSeg.className = "vcv-segmented";
			const pageBtn = document.createElement("button");
			pageBtn.type = "button";
			pageBtn.className = `vcv-seg-btn ${!prefs.webtoonMode ? "is-active" : ""}`;
			pageBtn.textContent = strings.pageModeLabel;
			pageBtn.addEventListener("click", () => this.store.setPreference("webtoonMode", false));
			const scrollBtn = document.createElement("button");
			scrollBtn.type = "button";
			scrollBtn.className = `vcv-seg-btn ${prefs.webtoonMode ? "is-active" : ""}`;
			scrollBtn.textContent = strings.scrollModeLabel;
			scrollBtn.addEventListener("click", () => this.store.setPreference("webtoonMode", true));
			modeSeg.append(pageBtn, scrollBtn);
			sheet.appendChild(modeSeg);
			if (!prefs.webtoonMode) {
				sheet.appendChild(this.createToggleRow(strings.forceSinglePageLabel, forceSinglePage, (checked) => {
					this.store.setPreference("forceSinglePage", checked);
				}));
				if (!forceSinglePage) sheet.appendChild(this.createNumberRow(strings.singlePageCount, prefs.singlePageCount, 0, 999, 1, (val) => {
					this.store.setPreference("singlePageCount", Math.max(0, Math.round(val)));
				}));
				sheet.appendChild(this.createNumberRow(`${strings.maxZoomOut}: ${formatZoomMultiplier(prefs.maxZoomOutExponent)}`, prefs.maxZoomOutExponent, 0, 20, .1, (val) => this.store.setPreference("maxZoomOutExponent", Math.max(0, val))));
				sheet.appendChild(this.createNumberRow(`${strings.maxZoomIn}: ${formatZoomMultiplier(prefs.maxZoomInExponent)}`, prefs.maxZoomInExponent, 0, 20, .1, (val) => this.store.setPreference("maxZoomInExponent", Math.max(0, val))));
				sheet.appendChild(this.createToggleRow(strings.leftToRight, prefs.pageDirection === "leftToRight", (checked) => {
					this.store.setPreference("pageDirection", checked ? "leftToRight" : "rightToLeft");
				}));
			} else {
				sheet.appendChild(this.createRangeOrNumberRow({
					label: `${strings.webtoonSpeed}: ${prefs.webtoonScrollSpeed.toFixed(2)}x`,
					value: prefs.webtoonScrollSpeed,
					min: .25,
					max: 5,
					step: .25,
					useRange: uiMode === "mobile",
					onChange: (val) => this.store.setPreference("webtoonScrollSpeed", val || 1)
				}));
				sheet.appendChild(this.createToggleRow(strings.webtoonAutoScroll, prefs.webtoonAutoScroll, (checked) => {
					this.store.setPreference("webtoonAutoScroll", checked);
				}));
				sheet.appendChild(this.createRangeOrNumberRow({
					label: `${strings.webtoonWidth}: ${prefs.webtoonWidth}%`,
					value: prefs.webtoonWidth,
					min: 30,
					max: 200,
					step: 10,
					useRange: true,
					onChange: (val) => this.store.setPreference("webtoonWidth", val || 100)
				}));
				sheet.appendChild(this.createRangeOrNumberRow({
					label: `${strings.webtoonFriction}: ${prefs.webtoonFriction.toFixed(2)}`,
					value: prefs.webtoonFriction,
					min: .1,
					max: .99,
					step: .01,
					useRange: uiMode === "mobile",
					onChange: (val) => this.store.setPreference("webtoonFriction", val || .85)
				}));
			}
			const colorRow = document.createElement("div");
			colorRow.className = "vcv-config-row";
			const colorLabel = document.createElement("span");
			colorLabel.className = "vcv-config-label";
			colorLabel.textContent = strings.backgroundColor;
			const colorCtrl = document.createElement("div");
			colorCtrl.className = "vcv-config-control";
			const colorInput = document.createElement("input");
			colorInput.type = "color";
			colorInput.className = "vcv-input-color";
			colorInput.value = prefs.backgroundColor;
			colorInput.addEventListener("input", () => {
				this.store.setPreference("backgroundColor", colorInput.value);
			});
			colorCtrl.appendChild(colorInput);
			colorRow.append(colorLabel, colorCtrl);
			sheet.appendChild(colorRow);
			sheet.appendChild(this.createToggleRow(strings.useFullScreen, prefs.isFullscreenPreferred, (checked) => {
				this.store.setPreference("isFullscreenPreferred", checked);
			}));
			const uiRow = document.createElement("div");
			uiRow.className = "vcv-config-row";
			const uiLabel = document.createElement("span");
			uiLabel.className = "vcv-config-label";
			uiLabel.textContent = strings.uiModeLabel;
			const uiCtrl = document.createElement("div");
			uiCtrl.className = "vcv-config-control";
			const miniSeg = document.createElement("div");
			miniSeg.className = "vcv-mini-seg";
			const modes = [
				{
					key: "auto",
					text: strings.uiModeAuto
				},
				{
					key: "desktop",
					text: strings.uiModeDesktop
				},
				{
					key: "mobile",
					text: strings.uiModeMobile
				}
			];
			for (const m of modes) {
				const b = document.createElement("button");
				b.type = "button";
				b.className = prefs.uiMode === m.key ? "is-active" : "";
				b.textContent = m.text;
				b.addEventListener("click", () => this.store.setPreference("uiMode", m.key));
				miniSeg.appendChild(b);
			}
			uiCtrl.appendChild(miniSeg);
			uiRow.append(uiLabel, uiCtrl);
			sheet.appendChild(uiRow);
			const resetBtn = document.createElement("button");
			resetBtn.type = "button";
			resetBtn.className = "vcv-reset-btn";
			resetBtn.textContent = this.isConfirmingReset ? strings.doYouReallyWantToReset : strings.reset;
			resetBtn.addEventListener("click", () => {
				if (!this.isConfirmingReset) {
					this.isConfirmingReset = true;
					resetBtn.textContent = strings.doYouReallyWantToReset;
					return;
				}
				this.isConfirmingReset = false;
				this.store.resetAllPreferences();
			});
			sheet.appendChild(resetBtn);
			return sheet;
		}
		buildKeyBindingsSheet() {
			const strings = getTranslation();
			const prefs = this.store.getPreferences();
			const bindings = this.store.getKeyBindings();
			const container = document.createElement("div");
			container.className = "vcv-config-sheet";
			const list = document.createElement("div");
			list.className = "vcv-kb-list";
			const visibleActions = [...COMMON_BINDING_ACTIONS, ...prefs.webtoonMode ? WEBTOON_BINDING_ACTIONS : PAGE_BINDING_ACTIONS];
			for (const action of visibleActions) {
				const row = document.createElement("div");
				row.className = "vcv-kb-row";
				const nameEl = document.createElement("span");
				nameEl.className = "vcv-kb-name";
				nameEl.textContent = strings[action] ?? action;
				const keysWrap = document.createElement("div");
				keysWrap.className = "vcv-kb-keys";
				for (const code of bindings[action] || []) {
					const badge = document.createElement("span");
					badge.className = "vcv-kb-badge";
					const kbd = document.createElement("kbd");
					kbd.textContent = getKeyDisplayName(code);
					const rmBtn = document.createElement("button");
					rmBtn.type = "button";
					rmBtn.className = "vcv-kb-remove";
					rmBtn.textContent = "×";
					rmBtn.addEventListener("click", () => {
						const updated = (bindings[action] || []).filter((k) => k !== code);
						this.store.setActionKeyBindings(action, updated);
					});
					badge.append(kbd, rmBtn);
					keysWrap.appendChild(badge);
				}
				if (this.editingAction === action) {
					const listening = document.createElement("span");
					listening.className = "vcv-kb-badge is-listening";
					listening.textContent = strings.pressKey;
					keysWrap.appendChild(listening);
				} else {
					const addBtn = document.createElement("button");
					addBtn.type = "button";
					addBtn.className = "vcv-kb-add";
					addBtn.textContent = "+";
					addBtn.addEventListener("click", () => this.startKeyCapture(action));
					keysWrap.appendChild(addBtn);
				}
				const resetOne = document.createElement("button");
				resetOne.type = "button";
				resetOne.className = "vcv-kb-reset-one";
				resetOne.title = strings.resetToDefault;
				resetOne.textContent = "↺";
				resetOne.addEventListener("click", () => {
					this.store.setActionKeyBindings(action, DEFAULT_KEY_BINDINGS[action]);
				});
				row.append(nameEl, keysWrap, resetOne);
				list.appendChild(row);
			}
			const resetAll = document.createElement("button");
			resetAll.type = "button";
			resetAll.className = "vcv-reset-btn";
			resetAll.style.alignSelf = "flex-start";
			resetAll.textContent = strings.resetToDefault;
			resetAll.addEventListener("click", () => {
				this.store.resetAllKeyBindings();
			});
			container.append(list, resetAll);
			return container;
		}
		createToggleRow(labelText, checked, onChange) {
			const row = document.createElement("div");
			row.className = "vcv-config-row";
			const label = document.createElement("span");
			label.className = "vcv-config-label";
			label.textContent = labelText;
			const ctrl = document.createElement("div");
			ctrl.className = "vcv-config-control";
			const sw = document.createElement("label");
			sw.className = "vcv-switch";
			const input = document.createElement("input");
			input.type = "checkbox";
			input.checked = checked;
			input.addEventListener("change", () => onChange(input.checked));
			const slider = document.createElement("span");
			slider.className = "vcv-switch-slider";
			sw.append(input, slider);
			ctrl.appendChild(sw);
			row.append(label, ctrl);
			return row;
		}
		createNumberRow(labelText, value, min, max, step, onChange) {
			return this.createRangeOrNumberRow({
				label: labelText,
				value,
				min,
				max,
				step,
				useRange: false,
				onChange
			});
		}
		createRangeOrNumberRow(opts) {
			const row = document.createElement("div");
			row.className = "vcv-config-row";
			const labelEl = document.createElement("span");
			labelEl.className = "vcv-config-label";
			labelEl.textContent = opts.label;
			const ctrl = document.createElement("div");
			ctrl.className = "vcv-config-control";
			const input = document.createElement("input");
			input.type = opts.useRange ? "range" : "number";
			input.className = opts.useRange ? "vcv-input-range" : "vcv-input-num";
			input.min = String(opts.min);
			input.max = String(opts.max);
			input.step = String(opts.step);
			input.value = String(opts.value);
			input.addEventListener("change", () => {
				const parsed = input.valueAsNumber;
				if (!Number.isNaN(parsed)) opts.onChange(Math.min(opts.max, Math.max(opts.min, parsed)));
			});
			ctrl.appendChild(input);
			row.append(labelEl, ctrl);
			return row;
		}
	};
	var ViewerToastManager = class {
		stackEl;
		downloadToastEl = null;
		downloadFillEl = null;
		downloadLabelEl = null;
		constructor(parent) {
			this.stackEl = document.createElement("div");
			this.stackEl.className = "vcv-toast-stack";
			parent.appendChild(this.stackEl);
		}
		show(message, tone = "info", durationMs = 900) {
			const el = document.createElement("div");
			el.className = `vcv-toast is-${tone}`;
			el.textContent = message;
			this.stackEl.appendChild(el);
			setTimeout(() => {
				el.remove();
			}, durationMs);
		}
		updateDownloadProgress(event, onCancel) {
			const strings = getTranslation();
			if (event.status === "cancelled") {
				this.clearDownloadToast();
				return;
			}
			if (event.status === "error") {
				this.clearDownloadToast();
				this.show(strings.errorOccurredWhileDownloading, "error", 2600);
				return;
			}
			if (event.status === "complete") {
				this.clearDownloadToast();
				this.show(strings.downloadComplete, "success", 1500);
				return;
			}
			if (!this.downloadToastEl) {
				const toast = document.createElement("div");
				toast.className = "vcv-toast is-info";
				const row = document.createElement("div");
				row.className = "vcv-toast-row";
				const label = document.createElement("span");
				label.textContent = strings.downloading;
				const cancelBtn = document.createElement("button");
				cancelBtn.type = "button";
				cancelBtn.className = "vcv-toast-cancel";
				cancelBtn.textContent = strings.cancel;
				cancelBtn.addEventListener("click", (e) => {
					e.stopPropagation();
					onCancel();
				});
				row.append(label, cancelBtn);
				const track = document.createElement("div");
				track.className = "vcv-progress-track";
				const fill = document.createElement("div");
				fill.className = "vcv-progress-fill";
				track.appendChild(fill);
				toast.append(row, track);
				this.stackEl.appendChild(toast);
				this.downloadToastEl = toast;
				this.downloadFillEl = fill;
				this.downloadLabelEl = label;
			}
			const progressRatio = event.total > 0 ? event.started / event.total * .1 + event.settled / event.total * .9 : 0;
			const pct = Math.min(99, Math.max(2, Math.round(progressRatio * 100)));
			if (this.downloadFillEl) this.downloadFillEl.style.width = `${pct}%`;
			if (this.downloadLabelEl) this.downloadLabelEl.textContent = `${strings.downloading} (${event.settled}/${event.total})`;
			if (this.downloadToastEl && event.rejected > 0) this.downloadToastEl.className = "vcv-toast is-warning";
		}
		clearDownloadToast() {
			this.downloadToastEl?.remove();
			this.downloadToastEl = null;
			this.downloadFillEl = null;
			this.downloadLabelEl = null;
		}
	};
	var ViewerDom = class {
		store;
		handlers;
		hostEl;
		shadowRoot;
		rootEl;
		scrollerEl;
		pagesEl;
		toast;
		settingsModal;
		centerStatusEl;
		pcControlsEl;
		pcFullscreenBtn;
		mobileBarEl;
		mobileModeBtn;
		leftSeriesBtn;
		rightSeriesBtn;
		bodyLockStyleEl;
		pageRefs = [];
		resizeObserver = null;
		scrollSyncTimer = null;
		lastScrollSyncAt = 0;
		constructor(store, handlers) {
			this.store = store;
			this.handlers = handlers;
			this.bodyLockStyleEl = document.createElement("style");
			this.bodyLockStyleEl.id = "toki-viewer-body-lock";
			this.bodyLockStyleEl.textContent = "html, body { overflow: hidden !important; }";
			this.hostEl = document.createElement("div");
			this.hostEl.id = "toki-viewer-shadow-host";
			this.shadowRoot = this.hostEl.attachShadow({ mode: "open" });
			const styleEl = document.createElement("style");
			styleEl.textContent = viewer_default;
			this.shadowRoot.appendChild(styleEl);
			this.rootEl = document.createElement("div");
			this.rootEl.className = "vcv-root";
			this.scrollerEl = document.createElement("div");
			this.scrollerEl.className = "vcv-scroller is-page-mode";
			this.scrollerEl.tabIndex = 0;
			this.pagesEl = document.createElement("div");
			this.pagesEl.className = "vcv-pages";
			this.scrollerEl.appendChild(this.pagesEl);
			this.centerStatusEl = document.createElement("div");
			this.centerStatusEl.className = "vcv-center-status";
			this.centerStatusEl.style.display = "none";
			this.pcControlsEl = document.createElement("div");
			this.pcControlsEl.className = "vcv-pc-left-bottom";
			const pcSettingsBtn = document.createElement("button");
			pcSettingsBtn.type = "button";
			pcSettingsBtn.className = "vcv-icon-btn";
			pcSettingsBtn.innerHTML = SVG_SETTINGS;
			pcSettingsBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.store.setSettingsOpen(!this.store.getIsSettingsOpen());
			});
			const pcDownloadBtn = document.createElement("button");
			pcDownloadBtn.type = "button";
			pcDownloadBtn.className = "vcv-icon-btn";
			pcDownloadBtn.innerHTML = SVG_DOWNLOAD;
			pcDownloadBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.handlers.onDownload();
			});
			this.pcControlsEl.append(pcSettingsBtn, pcDownloadBtn);
			this.pcFullscreenBtn = document.createElement("button");
			this.pcFullscreenBtn.type = "button";
			this.pcFullscreenBtn.className = "vcv-icon-btn vcv-pc-fullscreen-btn";
			this.pcFullscreenBtn.innerHTML = SVG_FULLSCREEN;
			this.pcFullscreenBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.handlers.onToggleImmersive();
			});
			this.mobileBarEl = document.createElement("div");
			this.mobileBarEl.className = "vcv-mobile-bar";
			const mobCloseBtn = document.createElement("button");
			mobCloseBtn.type = "button";
			mobCloseBtn.className = "vcv-mobile-action-btn";
			mobCloseBtn.innerHTML = SVG_CLOSE;
			mobCloseBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.handlers.onExitImmersive();
			});
			const mobSettingsBtn = document.createElement("button");
			mobSettingsBtn.type = "button";
			mobSettingsBtn.className = "vcv-mobile-action-btn";
			mobSettingsBtn.innerHTML = SVG_SETTINGS;
			mobSettingsBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.store.setSettingsOpen(true);
			});
			const mobDownloadBtn = document.createElement("button");
			mobDownloadBtn.type = "button";
			mobDownloadBtn.className = "vcv-mobile-action-btn";
			mobDownloadBtn.innerHTML = SVG_DOWNLOAD;
			mobDownloadBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.handlers.onDownload();
			});
			this.mobileModeBtn = document.createElement("button");
			this.mobileModeBtn.type = "button";
			this.mobileModeBtn.className = "vcv-mobile-action-btn";
			this.mobileModeBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				const prefs = this.store.getPreferences();
				if (prefs.webtoonMode) {
					const nextAuto = !prefs.webtoonAutoScroll;
					this.store.setPreference("webtoonAutoScroll", nextAuto);
					this.toast.show(`Auto Scroll: ${nextAuto ? "ON" : "OFF"}`, "info", 600);
				} else {
					const nextSingle = !this.store.getEffectiveForceSinglePage();
					const savedMiddle = this.store.getScrollMiddle();
					this.store.setPreference("forceSinglePage", nextSingle);
					requestAnimationFrame(() => {
						restoreScrollerToMiddle(this.scrollerEl, savedMiddle);
					});
				}
			});
			this.mobileBarEl.append(mobCloseBtn, mobSettingsBtn, mobDownloadBtn, this.mobileModeBtn);
			this.leftSeriesBtn = document.createElement("button");
			this.leftSeriesBtn.type = "button";
			this.leftSeriesBtn.className = "vcv-side-btn is-left is-desktop";
			this.leftSeriesBtn.innerHTML = SVG_ARROW_LEFT;
			this.leftSeriesBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				const nav = this.store.getSeriesNav();
				if (nav.hasPrevious && nav.onPrevious) {
					this.store.setMobileMenuOpen(false);
					nav.onPrevious();
				}
			});
			this.leftSeriesBtn.addEventListener("wheel", (e) => {
				this.scrollerEl.scrollBy({ top: e.deltaY });
			});
			this.rightSeriesBtn = document.createElement("button");
			this.rightSeriesBtn.type = "button";
			this.rightSeriesBtn.className = "vcv-side-btn is-right is-desktop";
			this.rightSeriesBtn.innerHTML = SVG_ARROW_RIGHT;
			this.rightSeriesBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				const nav = this.store.getSeriesNav();
				if (nav.hasNext && nav.onNext) {
					this.store.setMobileMenuOpen(false);
					nav.onNext();
				}
			});
			this.rightSeriesBtn.addEventListener("wheel", (e) => {
				this.scrollerEl.scrollBy({ top: e.deltaY });
			});
			this.rootEl.append(this.scrollerEl, this.leftSeriesBtn, this.rightSeriesBtn, this.centerStatusEl, this.pcControlsEl, this.pcFullscreenBtn, this.mobileBarEl);
			this.toast = new ViewerToastManager(this.rootEl);
			this.settingsModal = new SettingsModalView(this.rootEl, this.store, () => {
				this.focusScroller();
			});
			this.shadowRoot.appendChild(this.rootEl);
			this.ensureMounted();
			this.bindStoreSubscriptions();
			this.setupScrollAndResizeTracking();
			this.syncAllVisuals();
		}
		ensureMounted() {
			if (!this.hostEl.isConnected && document.body) document.body.prepend(this.hostEl);
		}
		focusScroller() {
			if (this.store.getIsImmersive()) this.scrollerEl.focus({ preventScroll: true });
		}
		bindStoreSubscriptions() {
			this.store.subscribe("mode", () => this.syncModeVisuals());
			this.store.subscribe("status", () => this.syncStatusVisuals());
			this.store.subscribe("preferences", (changedKey) => {
				const savedMiddle = this.store.getScrollMiddle();
				this.syncPreferencesVisuals();
				this.updateAllPageLayouts();
				if (changedKey === "singlePageCount" || changedKey === "forceSinglePage" || changedKey === "webtoonMode" || changedKey === "webtoonWidth") requestAnimationFrame(() => {
					restoreScrollerToMiddle(this.scrollerEl, savedMiddle);
				});
			});
			this.store.subscribe("pages", () => this.rebuildPagesDom());
			this.store.subscribe("page-item", (idx) => {
				if (typeof idx === "number") this.updateSinglePageDom(idx);
			});
			this.store.subscribe("series", () => this.syncSeriesButtons());
			this.store.subscribe("overlay", () => this.syncOverlayVisuals());
		}
		setupScrollAndResizeTracking() {
			this.scrollerEl.addEventListener("scroll", () => {
				if (!this.store.getIsImmersive()) return;
				const now = Date.now();
				if (now - this.lastScrollSyncAt >= 100) {
					this.lastScrollSyncAt = now;
					this.recordAndSyncScroll();
				}
				if (this.scrollSyncTimer) clearTimeout(this.scrollSyncTimer);
				this.scrollSyncTimer = setTimeout(() => {
					this.lastScrollSyncAt = Date.now();
					this.recordAndSyncScroll();
					this.scrollSyncTimer = null;
				}, 120);
			}, { passive: true });
			if (typeof ResizeObserver !== "undefined") {
				this.resizeObserver = new ResizeObserver(() => {
					if (!this.store.getIsImmersive()) return;
					const rect = this.scrollerEl.getBoundingClientRect();
					if (rect.width > 0 && rect.height > 0) {
						if (this.store.setViewportSize(rect.width, rect.height)) {
							const savedMiddle = this.store.getScrollMiddle();
							this.updateAllPageLayouts();
							restoreScrollerToMiddle(this.scrollerEl, savedMiddle);
						}
					}
				});
				this.resizeObserver.observe(this.scrollerEl);
			}
		}
		recordAndSyncScroll() {
			const middle = getCurrentMiddleFromScroller(this.scrollerEl, this.store.getScrollMiddle());
			if (middle === null) return;
			this.store.setScrollMiddle(middle);
			this.handlers.onScrollMiddleChange?.(middle);
			if (this.store.getEffectiveUIMode() === "desktop") syncHostWindowToMiddle(middle, this.store.getPages().length);
		}
		syncAllVisuals() {
			this.syncModeVisuals();
			this.syncPreferencesVisuals();
			this.syncStatusVisuals();
			this.syncSeriesButtons();
			this.syncOverlayVisuals();
		}
		syncModeVisuals() {
			this.ensureMounted();
			const isImmersive = this.store.getIsImmersive();
			const mode = this.store.getViewerMode();
			this.hostEl.classList.toggle("is-active", isImmersive);
			if (mode === "window") {
				if (!this.bodyLockStyleEl.isConnected) document.head.appendChild(this.bodyLockStyleEl);
			} else this.bodyLockStyleEl.remove();
			if (isImmersive) requestAnimationFrame(() => {
				const rect = this.scrollerEl.getBoundingClientRect();
				if (rect.width > 0 && rect.height > 0) {
					this.store.setViewportSize(rect.width, rect.height);
					this.updateAllPageLayouts();
				}
			});
		}
		syncPreferencesVisuals() {
			const prefs = this.store.getPreferences();
			const uiMode = this.store.getEffectiveUIMode();
			this.rootEl.style.backgroundColor = prefs.backgroundColor;
			this.scrollerEl.classList.toggle("is-webtoon-mode", prefs.webtoonMode);
			this.scrollerEl.classList.toggle("is-page-mode", !prefs.webtoonMode);
			this.pagesEl.classList.toggle("is-webtoon", prefs.webtoonMode);
			this.pagesEl.classList.toggle("is-ltr", prefs.pageDirection === "leftToRight" || prefs.webtoonMode);
			if (prefs.webtoonMode) {
				const widthCss = computeWebtoonContainerWidthCss(prefs.webtoonWidth, uiMode);
				this.pagesEl.style.setProperty("--webtoon-width", widthCss);
			} else this.pagesEl.style.removeProperty("--webtoon-width");
			this.syncOverlayVisuals();
			this.syncSeriesButtons();
		}
		syncStatusVisuals() {
			const status = this.store.getStatus();
			const customMsg = this.store.getStatusMessage();
			const strings = getTranslation();
			if (status === "loading") {
				this.centerStatusEl.style.display = "block";
				this.centerStatusEl.textContent = customMsg || strings.loading;
			} else if (status === "error") {
				this.centerStatusEl.style.display = "block";
				this.centerStatusEl.textContent = customMsg || strings.failedToLoadImage;
			} else this.centerStatusEl.style.display = "none";
			this.syncOverlayVisuals();
		}
		syncOverlayVisuals() {
			const uiMode = this.store.getEffectiveUIMode();
			const status = this.store.getStatus();
			const prefs = this.store.getPreferences();
			const isMobileMenuOpen = this.store.getIsMobileMenuOpen();
			const forceSinglePage = this.store.getEffectiveForceSinglePage();
			if (uiMode === "desktop") {
				this.pcControlsEl.style.display = status === "complete" ? "flex" : "none";
				this.pcFullscreenBtn.style.display = "flex";
				this.mobileBarEl.style.display = "none";
				this.mobileBarEl.classList.remove("is-open");
			} else {
				this.pcControlsEl.style.display = "none";
				this.pcFullscreenBtn.style.display = "none";
				this.mobileBarEl.style.display = "flex";
				this.mobileBarEl.classList.toggle("is-open", isMobileMenuOpen);
				if (prefs.webtoonMode) {
					this.mobileModeBtn.textContent = "AUTO";
					this.mobileModeBtn.classList.toggle("is-active", prefs.webtoonAutoScroll);
				} else {
					this.mobileModeBtn.textContent = forceSinglePage ? "1P" : "2P";
					this.mobileModeBtn.classList.toggle("is-active", forceSinglePage);
				}
			}
			this.syncSeriesButtons();
		}
		syncSeriesButtons() {
			const nav = this.store.getSeriesNav();
			const uiMode = this.store.getEffectiveUIMode();
			const isMobileMenuOpen = this.store.getIsMobileMenuOpen();
			const visibleForMode = uiMode === "desktop" || uiMode === "mobile" && isMobileMenuOpen;
			this.leftSeriesBtn.className = `vcv-side-btn is-left ${uiMode === "mobile" ? "is-mobile" : "is-desktop"}`;
			this.rightSeriesBtn.className = `vcv-side-btn is-right ${uiMode === "mobile" ? "is-mobile" : "is-desktop"}`;
			this.leftSeriesBtn.style.display = visibleForMode && nav.onPrevious ? "flex" : "none";
			this.rightSeriesBtn.style.display = visibleForMode && nav.onNext ? "flex" : "none";
			this.leftSeriesBtn.disabled = !nav.hasPrevious;
			this.rightSeriesBtn.disabled = !nav.hasNext;
		}
		rebuildPagesDom() {
			const pages = this.store.getPages();
			this.pagesEl.innerHTML = "";
			this.pageRefs = [];
			const frag = document.createDocumentFragment();
			for (const page of pages) {
				const slotEl = document.createElement("div");
				slotEl.className = "vcv-page";
				const imgEl = document.createElement("img");
				imgEl.alt = `page ${page.index + 1}`;
				imgEl.draggable = false;
				imgEl.decoding = "async";
				imgEl.loading = "eager";
				imgEl.className = "is-hidden";
				const spinnerEl = this.createSpinnerEl();
				slotEl.append(spinnerEl, imgEl);
				frag.appendChild(slotEl);
				this.pageRefs.push({
					slotEl,
					imgEl,
					spinnerEl,
					errorEl: null
				});
				this.applyPageLayoutAndStatus(page.index);
			}
			this.pagesEl.appendChild(frag);
		}
		updateSinglePageDom(index) {
			this.applyPageLayoutAndStatus(index);
		}
		updateAllPageLayouts() {
			const pages = this.store.getPages();
			for (let i = 0; i < pages.length; i++) this.applyPageLayoutAndStatus(i);
		}
		applyPageLayoutAndStatus(index) {
			const ref = this.pageRefs[index];
			const page = this.store.getPages()[index];
			if (!ref || !page) return;
			const prefs = this.store.getPreferences();
			const forceSinglePage = this.store.getEffectiveForceSinglePage();
			const { width: vw, height: vh } = this.store.getViewportSize();
			const layout = computePageLayout({
				page,
				prefs,
				forceSinglePage,
				viewportWidth: vw,
				viewportHeight: vh
			});
			ref.slotEl.classList.toggle("is-webtoon", prefs.webtoonMode);
			ref.slotEl.classList.toggle("is-full-width", layout.fullWidth);
			ref.slotEl.style.height = layout.heightCss;
			ref.slotEl.style.minHeight = layout.minHeightCss;
			ref.slotEl.style.aspectRatio = layout.aspectRatioCss;
			ref.imgEl.classList.toggle("is-original", layout.shouldBeOriginalSize && !prefs.webtoonMode);
			if (page.status === "complete") {
				ref.spinnerEl?.remove();
				ref.spinnerEl = null;
				ref.errorEl?.remove();
				ref.errorEl = null;
				if (ref.imgEl.getAttribute("src") !== page.url) ref.imgEl.src = page.url;
				ref.imgEl.classList.remove("is-hidden");
			} else if (page.status === "error") {
				ref.spinnerEl?.remove();
				ref.spinnerEl = null;
				ref.imgEl.classList.add("is-hidden");
				if (!ref.errorEl) {
					ref.errorEl = this.createErrorCardEl(page);
					ref.slotEl.appendChild(ref.errorEl);
				}
			} else {
				ref.errorEl?.remove();
				ref.errorEl = null;
				ref.imgEl.classList.add("is-hidden");
				if (!ref.spinnerEl) {
					ref.spinnerEl = this.createSpinnerEl();
					ref.slotEl.prepend(ref.spinnerEl);
				}
			}
		}
		createSpinnerEl() {
			const el = document.createElement("div");
			el.className = "vcv-spinner";
			el.innerHTML = "<span></span><span></span><span></span>";
			return el;
		}
		createErrorCardEl(page) {
			const strings = getTranslation();
			const card = document.createElement("div");
			card.className = "vcv-error-card";
			const iconWrap = document.createElement("div");
			iconWrap.innerHTML = SVG_ERROR_CIRCLE;
			const msg = document.createElement("div");
			msg.textContent = strings.failedToLoadImage;
			const urlText = document.createElement("div");
			urlText.className = "vcv-error-url";
			urlText.textContent = page.triedUrls.join("\n");
			card.append(iconWrap, msg, urlText);
			card.addEventListener("click", (e) => {
				e.stopPropagation();
				this.handlers.onRetryPage(page.index);
			});
			return card;
		}
		dispose() {
			this.resizeObserver?.disconnect();
			if (this.scrollSyncTimer) clearTimeout(this.scrollSyncTimer);
			this.bodyLockStyleEl.remove();
			this.hostEl.remove();
		}
	};
	function isTypingInInput(event) {
		const path = typeof event.composedPath === "function" ? event.composedPath() : [event.target];
		for (const node of path) {
			if (!(node instanceof HTMLElement)) continue;
			const tag = node.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || node.isContentEditable) return true;
		}
		return false;
	}
	var ViewerInputController = class {
		store;
		actions;
		getDom;
		getWebtoonEngine;
		wheelAccumulator = 0;
		lastWheelTime = 0;
		lastMobileTapTime = 0;
		lastVolumeTime = 0;
		lastVolumeCode = null;
		domAttached = false;
		constructor(store, actions, getDom, getWebtoonEngine) {
			this.store = store;
			this.actions = actions;
			this.getDom = getDom;
			this.getWebtoonEngine = getWebtoonEngine;
			window.addEventListener("keydown", this.handleWindowKeyDown, { capture: true });
			window.addEventListener("keyup", this.handleWindowKeyUp, { capture: true });
		}
		attachDom(dom) {
			if (this.domAttached) return;
			this.domAttached = true;
			dom.scrollerEl.addEventListener("wheel", this.handleScrollerWheel, {
				passive: false,
				capture: true
			});
			dom.scrollerEl.addEventListener("mousedown", this.handleScrollerMouseDown);
			dom.scrollerEl.addEventListener("click", this.handleScrollerClick);
		}
		dispose() {
			window.removeEventListener("keydown", this.handleWindowKeyDown, { capture: true });
			window.removeEventListener("keyup", this.handleWindowKeyUp, { capture: true });
			const dom = this.getDom();
			if (dom && this.domAttached) {
				dom.scrollerEl.removeEventListener("wheel", this.handleScrollerWheel, { capture: true });
				dom.scrollerEl.removeEventListener("mousedown", this.handleScrollerMouseDown);
				dom.scrollerEl.removeEventListener("click", this.handleScrollerClick);
				this.domAttached = false;
			}
		}
		handleWindowKeyDown = (event) => {
			const dom = this.getDom();
			if (dom?.settingsModal.isListeningForKey()) return;
			if (event.code === "Escape" && this.store.getIsSettingsOpen()) {
				event.preventDefault();
				event.stopPropagation();
				event.stopImmediatePropagation();
				dom?.settingsModal.close();
				return;
			}
			if (event.ctrlKey || event.altKey || event.metaKey || isTypingInInput(event)) return;
			if (this.store.getIsImmersive() && (event.code === "VolumeUp" || event.code === "VolumeDown")) {
				this.handleVolumeKey(event);
				return;
			}
			if (!this.store.getIsImmersive() && !isComicEpisodePath(location.pathname)) return;
			const globalAction = this.store.getGlobalKeyMap().get(event.code);
			if (globalAction) {
				if (globalAction === "toggleViewer") {
					if (event.shiftKey) this.actions.onToggleFullscreenPref();
					else this.actions.onToggleImmersive();
					event.preventDefault();
					event.stopPropagation();
					event.stopImmediatePropagation();
					return;
				}
				if (!event.shiftKey && this.executeAction(globalAction, event)) {
					event.preventDefault();
					event.stopPropagation();
					event.stopImmediatePropagation();
					return;
				}
			}
			if (!this.store.getIsImmersive() || event.shiftKey) return;
			const elementAction = this.store.getElementKeyMap().get(event.code);
			if (elementAction && this.executeAction(elementAction, event)) {
				event.preventDefault();
				event.stopPropagation();
				event.stopImmediatePropagation();
			}
		};
		handleWindowKeyUp = (event) => {
			if (!this.store.getIsImmersive()) return;
			if (!this.store.getPreferences().webtoonMode) return;
			const bindings = this.store.getKeyBindings();
			if (bindings.nextPage.includes(event.code)) this.getWebtoonEngine()?.setKeyHold("next", false, false);
			else if (bindings.previousPage.includes(event.code)) this.getWebtoonEngine()?.setKeyHold("prev", false, false);
		};
		handleVolumeKey(event) {
			const isUp = event.code === "VolumeUp";
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			const now = Date.now();
			if (this.lastVolumeCode === event.code && now - this.lastVolumeTime < 300) {
				this.lastVolumeTime = 0;
				this.lastVolumeCode = null;
				this.actions.onNavigateSeries(isUp ? "이전화" : "다음화");
				return;
			}
			this.lastVolumeTime = now;
			this.lastVolumeCode = event.code;
			if (this.store.getPreferences().webtoonMode) this.getWebtoonEngine()?.nudgeScroll(isUp ? "prev" : "next");
			else {
				const dom = this.getDom();
				if (dom) {
					if (isUp) goToPreviousArea(dom.scrollerEl);
					else goToNextArea(dom.scrollerEl);
				}
			}
		}
		executeAction(action, event) {
			const dom = this.getDom();
			const prefs = this.store.getPreferences();
			switch (action) {
				case "nextPage":
					if (prefs.webtoonMode) this.getWebtoonEngine()?.setKeyHold("next", true, Boolean(event?.repeat));
					else if (dom) goToNextArea(dom.scrollerEl);
					return true;
				case "previousPage":
					if (prefs.webtoonMode) this.getWebtoonEngine()?.setKeyHold("prev", true, Boolean(event?.repeat));
					else if (dom) goToPreviousArea(dom.scrollerEl);
					return true;
				case "previousSeries":
					this.actions.onNavigateSeries("이전화");
					return true;
				case "nextSeries":
					this.actions.onNavigateSeries("다음화");
					return true;
				case "download":
					this.actions.onDownload();
					return true;
				case "refresh":
					this.actions.onRetryFailed();
					return true;
				case "decreaseSinglePageCount":
					this.store.setPreference("forceSinglePage", false);
					this.store.setPreference("singlePageCount", Math.max(0, prefs.singlePageCount - 1));
					return true;
				case "increaseSinglePageCount":
					this.store.setPreference("forceSinglePage", false);
					this.store.setPreference("singlePageCount", prefs.singlePageCount + 1);
					return true;
				case "anchorSinglePageCount": {
					if (!dom) return false;
					const aboveIdx = getAbovePageIndex(dom.scrollerEl);
					if (aboveIdx !== void 0) {
						this.store.setPreference("forceSinglePage", false);
						this.store.setPreference("singlePageCount", aboveIdx);
					}
					return true;
				}
				case "speedUp": {
					const next = Math.min(5, prefs.webtoonScrollSpeed + .25);
					this.store.setPreference("webtoonScrollSpeed", next);
					dom?.toast.show(`Scroll Speed: ${next.toFixed(2)}x`, "info", 550);
					return true;
				}
				case "speedDown": {
					const next = Math.max(.25, prefs.webtoonScrollSpeed - .25);
					this.store.setPreference("webtoonScrollSpeed", next);
					dom?.toast.show(`Scroll Speed: ${next.toFixed(2)}x`, "info", 550);
					return true;
				}
				case "toggleAutoScroll": {
					const next = !prefs.webtoonAutoScroll;
					this.store.setPreference("webtoonAutoScroll", next);
					dom?.toast.show(`Auto Scroll: ${next ? "ON" : "OFF"}`, "info", 550);
					return true;
				}
				case "increaseWidth": {
					const next = Math.min(200, prefs.webtoonWidth + 10);
					this.store.setPreference("webtoonWidth", next);
					dom?.toast.show(`너비: ${next}%`, "info", 550);
					return true;
				}
				case "decreaseWidth": {
					const next = Math.max(30, prefs.webtoonWidth - 10);
					this.store.setPreference("webtoonWidth", next);
					dom?.toast.show(`너비: ${next}%`, "info", 550);
					return true;
				}
				case "toggleViewer":
					this.actions.onToggleImmersive();
					return true;
			}
		}
		handleScrollerWheel = (event) => {
			if (this.store.getPreferences().webtoonMode || event.ctrlKey) return;
			const dom = this.getDom();
			if (!dom) return;
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			const now = Date.now();
			if (now - this.lastWheelTime > 150) this.wheelAccumulator = 0;
			this.lastWheelTime = now;
			let delta = event.deltaY;
			if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) delta *= 33.33;
			else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) delta *= 100;
			this.wheelAccumulator += delta;
			let pagesToMove = 0;
			while (this.wheelAccumulator >= 60) {
				pagesToMove++;
				this.wheelAccumulator -= 100;
			}
			while (this.wheelAccumulator <= -60) {
				pagesToMove--;
				this.wheelAccumulator += 100;
			}
			if (pagesToMove > 0) for (let i = 0; i < pagesToMove; i++) goToNextArea(dom.scrollerEl);
			else if (pagesToMove < 0) for (let i = 0; i < -pagesToMove; i++) goToPreviousArea(dom.scrollerEl);
		};
		handleScrollerMouseDown = (event) => {
			if (event.detail >= 2) event.preventDefault();
			if (event.buttons === 3) {
				event.preventDefault();
				this.actions.onToggleImmersive();
			}
		};
		handleScrollerClick = (event) => {
			const dom = this.getDom();
			if (!dom) return;
			const prefs = this.store.getPreferences();
			const uiMode = this.store.getEffectiveUIMode();
			const scroller = dom.scrollerEl;
			if (uiMode === "mobile") {
				const width = scroller.clientWidth || window.innerWidth || 1;
				const xRatio = event.clientX / width;
				const isCenterZone = xRatio >= .425 && xRatio <= .575;
				const now = Date.now();
				if (now - this.lastMobileTapTime < 300 && isCenterZone) {
					this.store.toggleMobileMenu();
					this.lastMobileTapTime = 0;
					event.preventDefault();
					event.stopPropagation();
					return;
				}
				this.lastMobileTapTime = now;
				if (isCenterZone) {
					event.preventDefault();
					event.stopPropagation();
					return;
				}
				if (prefs.webtoonMode) return;
				event.preventDefault();
				event.stopPropagation();
				if (xRatio < .425) goToPreviousArea(scroller);
				else goToNextArea(scroller);
				return;
			}
			if (prefs.webtoonMode || event.button !== 0) return;
			const height = scroller.clientHeight || window.innerHeight;
			if (!height) return;
			event.preventDefault();
			if (event.clientY < height / 2) goToPreviousArea(scroller);
			else goToNextArea(scroller);
		};
	};
	function observeRouteChanges(onNavigateSuccess, onNavigateStart, onNavigateError) {
		const safeSuccess = () => setTimeout(onNavigateSuccess, 0);
		const navApi = window.navigation;
		if (navApi && typeof navApi.addEventListener === "function") {
			const handleStart = (e) => {
				if (!onNavigateStart) return;
				try {
					const destUrl = e.destination?.url;
					if (destUrl) {
						const parsed = new URL(destUrl, location.origin);
						if (parsed.pathname !== location.pathname) onNavigateStart(parsed.pathname);
					}
				} catch {
					onNavigateStart();
				}
			};
			const handleError = () => {
				onNavigateError?.();
			};
			navApi.addEventListener("navigate", handleStart);
			navApi.addEventListener("navigatesuccess", safeSuccess);
			navApi.addEventListener("navigateerror", handleError);
			return () => {
				navApi.removeEventListener("navigate", handleStart);
				navApi.removeEventListener("navigatesuccess", safeSuccess);
				navApi.removeEventListener("navigateerror", handleError);
			};
		}
		const origPushState = history.pushState;
		const origReplaceState = history.replaceState;
		history.pushState = function(...args) {
			origPushState.apply(history, args);
			safeSuccess();
		};
		history.replaceState = function(...args) {
			origReplaceState.apply(history, args);
			safeSuccess();
		};
		window.addEventListener("popstate", safeSuccess);
		return () => {
			history.pushState = origPushState;
			history.replaceState = origReplaceState;
			window.removeEventListener("popstate", safeSuccess);
		};
	}
	function createDebouncedDomObserver(callback, debounceMs = 120) {
		let timer = null;
		const trigger = () => {
			if (timer) clearTimeout(timer);
			timer = setTimeout(() => {
				timer = null;
				callback();
			}, debounceMs);
		};
		const observer = new MutationObserver(trigger);
		if (document.body) observer.observe(document.body, {
			childList: true,
			subtree: true
		});
		callback();
		return () => {
			if (timer) clearTimeout(timer);
			observer.disconnect();
		};
	}
	var MAX_SOURCE_POLL_ATTEMPTS = 150;
	var SOURCE_POLL_INTERVAL_MS = 200;
	function sleep(ms) {
		return new Promise((resolve) => setTimeout(resolve, ms));
	}
	var TokiViewerApp = class {
		store;
		dom = null;
		imageQueue = null;
		webtoonEngine = null;
		downloader = new ChapterDownloader();
		inputController = null;
		loadedPathname = "";
		loadedUrls = [];
		loadGeneration = 0;
		isNavigatingSeries = false;
		isBeforeUnload = false;
		gestureRestoreCleanup = null;
		constructor() {
			this.store = new ViewerStore("ntk-manga", { pageDirection: "rightToLeft" });
		}
		init() {
			this.syncPresetWithRoute(location.pathname);
			this.inputController = new ViewerInputController(this.store, {
				onToggleImmersive: () => void this.toggleImmersive(),
				onToggleFullscreenPref: () => void this.toggleFullscreenPreference(),
				onDownload: () => void this.downloadCurrentChapter(),
				onRetryFailed: () => this.retryFailedPages(),
				onNavigateSeries: (dir) => void this.navigateSeries(dir)
			}, () => this.dom, () => this.webtoonEngine);
			document.addEventListener("fullscreenchange", this.handleFullscreenChange);
			window.addEventListener("beforeunload", this.handleBeforeUnload);
			this.store.subscribe("preferences", (changedKey) => {
				if (changedKey === "isFullscreenPreferred" && this.store.getIsImmersive()) {
					const wantFullscreen = this.store.getPreferences().isFullscreenPreferred;
					this.applyFullscreenState(wantFullscreen);
				}
			});
			createDebouncedDomObserver(() => {
				if (isComicEpisodePath(location.pathname)) {
					injectHostTriggerButton(() => void this.openImmersive());
					this.refreshSeriesAvailability();
				}
			}, 120);
			observeRouteChanges(() => void this.handleRouteChanged(), (destPathname) => {
				if (!this.isNavigatingSeries && destPathname && destPathname !== this.loadedPathname && isComicEpisodePath(destPathname) && this.store.getIsImmersive()) {
					this.store.setStatus("loading");
					this.store.setPages([]);
				}
			}, () => {
				if (this.store.getIsImmersive()) this.ensureChapterLoaded(location.pathname, true);
			});
			if (isComicEpisodePath(location.pathname) && GmBridge.getWasImmersive()) {
				window.scrollTo({
					top: 0,
					behavior: "instant"
				});
				this.openImmersive({ fromAutoRestore: true });
			}
		}
		ensureDomInitialized() {
			if (this.dom) {
				this.dom.ensureMounted();
				return this.dom;
			}
			const dom = new ViewerDom(this.store, {
				onToggleImmersive: () => void this.toggleImmersive(),
				onExitImmersive: () => void this.closeImmersive(),
				onDownload: () => void this.downloadCurrentChapter(),
				onRetryPage: (idx) => this.retrySinglePage(idx),
				onScrollMiddleChange: (middle) => this.imageQueue?.setFocusIndex(Math.floor(middle))
			});
			this.imageQueue = new ConcurrentImageQueue({
				onLoaded: ({ index, url, width, height }) => {
					this.store.updatePageItem(index, {
						url,
						status: "complete",
						naturalWidth: width,
						naturalHeight: height
					});
				},
				onError: (index, url, retryCount) => {
					const prev = this.store.getPages()[index];
					const tried = prev ? Array.from(new Set([...prev.triedUrls, url])) : [url];
					this.store.updatePageItem(index, {
						status: "error",
						retryCount,
						triedUrls: tried
					});
				}
			}, 3);
			this.webtoonEngine = new WebtoonScrollEngine(this.store);
			this.webtoonEngine.attach(dom.scrollerEl);
			this.inputController?.attachDom(dom);
			this.dom = dom;
			return dom;
		}
		syncPresetWithRoute(pathname) {
			const route = parseComicEpisodeRoute(pathname);
			if (!route) return;
			const isManga = route.category === "manhwa";
			this.store.setPreset(`ntk-${isManga ? "manga" : "webtoon"}`, { pageDirection: isManga ? "rightToLeft" : "leftToRight" });
		}
		refreshSeriesAvailability() {
			const adapter = resolveSiteAdapter();
			const hasPrev = Boolean(adapter.getNavigationButton("이전화"));
			const hasNext = Boolean(adapter.getNavigationButton("다음화"));
			this.store.setSeriesNav({
				hasPrevious: hasPrev,
				hasNext,
				onPrevious: () => this.navigateSeries("이전화"),
				onNext: () => this.navigateSeries("다음화")
			});
		}
		async openImmersive(opts) {
			if (!isComicEpisodePath(location.pathname)) return;
			this.syncPresetWithRoute(location.pathname);
			const dom = this.ensureDomInitialized();
			const initialMiddle = opts?.fromAutoRestore ? 0 : computeViewerMiddleFromHostWindow();
			this.store.setScrollMiddle(initialMiddle);
			this.store.setModeFlags({ isImmersive: true });
			await this.ensureChapterLoaded(location.pathname, false);
			requestAnimationFrame(() => {
				if (initialMiddle > 0) restoreScrollerToMiddle(dom.scrollerEl, initialMiddle);
				else dom.scrollerEl.scrollTo({
					top: 0,
					left: 0,
					behavior: "instant"
				});
				dom.focusScroller();
			});
			if (this.store.getPreferences().isFullscreenPreferred) {
				if (!await this.applyFullscreenState(true)) this.armOneShotFullscreenRestore();
			}
		}
		async closeImmersive() {
			this.clearGestureRestore();
			if (!this.store.getIsImmersive()) return;
			if (this.dom) {
				const liveMiddle = getCurrentMiddleFromScroller(this.dom.scrollerEl, this.store.getScrollMiddle());
				if (liveMiddle !== null) this.store.setScrollMiddle(liveMiddle);
			}
			const finalMiddle = this.store.getScrollMiddle();
			const pageCount = this.store.getPages().length;
			if (document.fullscreenElement === this.dom?.hostEl) try {
				await document.exitFullscreen();
			} catch {}
			this.store.setModeFlags({
				isImmersive: false,
				isFullscreen: false
			});
			syncHostWindowToMiddle(finalMiddle, pageCount);
		}
		async toggleImmersive() {
			if (this.store.getViewerMode() === "window" && this.store.getPreferences().isFullscreenPreferred) {
				await this.applyFullscreenState(true);
				return;
			}
			if (this.store.getIsImmersive()) await this.closeImmersive();
			else await this.openImmersive();
		}
		async toggleFullscreenPreference() {
			const next = !this.store.getPreferences().isFullscreenPreferred;
			this.store.setPreference("isFullscreenPreferred", next);
			if (!this.store.getIsImmersive()) await this.openImmersive();
		}
		async applyFullscreenState(wantFullscreen) {
			const dom = this.dom;
			if (!dom) return false;
			if (!wantFullscreen) {
				if (document.fullscreenElement === dom.hostEl) try {
					await document.exitFullscreen();
				} catch {}
				this.store.setModeFlags({ isFullscreen: false });
				return true;
			}
			if (document.fullscreenElement === dom.hostEl) {
				this.store.setModeFlags({ isFullscreen: true });
				return true;
			}
			try {
				dom.ensureMounted();
				await dom.hostEl.requestFullscreen?.();
				const active = document.fullscreenElement === dom.hostEl;
				this.store.setModeFlags({ isFullscreen: active });
				return active;
			} catch {
				this.store.setModeFlags({ isFullscreen: false });
				return false;
			}
		}
		armOneShotFullscreenRestore() {
			this.clearGestureRestore();
			const restore = () => {
				this.clearGestureRestore();
				if (this.store.getIsImmersive() && this.store.getPreferences().isFullscreenPreferred && !document.fullscreenElement) this.applyFullscreenState(true);
			};
			window.addEventListener("pointerdown", restore, {
				capture: true,
				once: true
			});
			window.addEventListener("keydown", restore, {
				capture: true,
				once: true
			});
			this.gestureRestoreCleanup = () => {
				window.removeEventListener("pointerdown", restore, { capture: true });
				window.removeEventListener("keydown", restore, { capture: true });
			};
		}
		clearGestureRestore() {
			this.gestureRestoreCleanup?.();
			this.gestureRestoreCleanup = null;
		}
		handleFullscreenChange = () => {
			const isFs = Boolean(this.dom && document.fullscreenElement === this.dom.hostEl);
			const wasImmersive = this.store.getIsImmersive();
			const fsPreferred = this.store.getPreferences().isFullscreenPreferred;
			if (wasImmersive && !isFs && fsPreferred && !this.isBeforeUnload) {
				const finalMiddle = this.store.getScrollMiddle();
				const pageCount = this.store.getPages().length;
				this.store.setModeFlags({
					isImmersive: false,
					isFullscreen: false
				});
				syncHostWindowToMiddle(finalMiddle, pageCount);
				return;
			}
			this.store.setModeFlags({ isFullscreen: isFs });
		};
		handleBeforeUnload = () => {
			this.isBeforeUnload = true;
			setTimeout(() => {
				this.isBeforeUnload = false;
			}, 600);
		};
		async handleRouteChanged() {
			if (this.isNavigatingSeries) return;
			if (!isComicEpisodePath(location.pathname)) {
				if (this.store.getIsImmersive()) await this.closeImmersive();
				return;
			}
			this.syncPresetWithRoute(location.pathname);
			injectHostTriggerButton(() => void this.openImmersive());
			this.refreshSeriesAvailability();
			if (this.store.getIsImmersive() || GmBridge.getWasImmersive()) {
				const dom = this.ensureDomInitialized();
				const needsReload = this.loadedPathname !== location.pathname || this.loadedUrls.length === 0;
				this.store.setModeFlags({ isImmersive: true });
				if (needsReload) {
					this.store.setScrollMiddle(0);
					await this.ensureChapterLoaded(location.pathname, true);
					dom.scrollerEl.scrollTo({
						top: 0,
						left: 0,
						behavior: "instant"
					});
				}
				dom.focusScroller();
				if (this.store.getPreferences().isFullscreenPreferred && !document.fullscreenElement) {
					if (!await this.applyFullscreenState(true)) this.armOneShotFullscreenRestore();
				}
			}
		}
		async ensureChapterLoaded(targetPathname, forceReload) {
			if (!forceReload && this.loadedPathname === targetPathname && this.loadedUrls.length > 0) {
				this.refreshSeriesAvailability();
				return;
			}
			const myGen = ++this.loadGeneration;
			this.store.setStatus("loading");
			this.store.setPages([]);
			this.imageQueue?.cancel();
			const previousUrls = this.loadedPathname !== targetPathname ? this.loadedUrls : [];
			const strings = getTranslation();
			for (let attempt = 0; attempt < MAX_SOURCE_POLL_ATTEMPTS; attempt++) {
				if (myGen !== this.loadGeneration) return;
				const extraction = resolveSiteAdapter().extractImages();
				if (extraction.state === "maintenance") {
					this.store.setStatus("error", strings.maintenanceDetected);
					this.refreshSeriesAvailability();
					return;
				}
				if (extraction.state === "ready" && extraction.urls.length > 0) {
					if (!(previousUrls.length > 0 && extraction.urls.length === previousUrls.length && extraction.urls.every((u, idx) => u === previousUrls[idx]))) {
						this.applyChapterUrls(targetPathname, extraction.urls);
						return;
					}
				}
				await sleep(SOURCE_POLL_INTERVAL_MS);
			}
			if (myGen === this.loadGeneration) {
				this.store.setStatus("error", strings.failedToLoadImage);
				this.refreshSeriesAvailability();
			}
		}
		applyChapterUrls(pathname, urls) {
			this.loadedPathname = pathname;
			this.loadedUrls = [...urls];
			this.store.setPages(urls);
			this.store.setStatus("complete");
			this.refreshSeriesAvailability();
			const initialFocus = Math.max(0, Math.floor(this.store.getScrollMiddle()));
			this.imageQueue?.loadChapter(urls, initialFocus);
			this.emitNavigateBridgeEvent();
		}
		async navigateSeries(direction) {
			if (this.isNavigatingSeries) return;
			const adapter = resolveSiteAdapter();
			const button = adapter.getNavigationButton(direction);
			if (!button) {
				playBoundaryBounce(direction, this.store.getIsImmersive() ? this.dom?.scrollerEl : null);
				return;
			}
			const isActive = this.store.getIsImmersive() || GmBridge.getWasImmersive();
			if (isActive && adapter.fetchSeriesUrls && adapter.applySeriesDom && button instanceof HTMLAnchorElement && button.href) {
				this.isNavigatingSeries = true;
				this.store.setStatus("loading");
				this.store.setPages([]);
				try {
					const seriesData = await adapter.fetchSeriesUrls(button.href);
					if (seriesData && seriesData.urls.length > 0) {
						adapter.applySeriesDom(seriesData, button.href);
						injectHostTriggerButton(() => void this.openImmersive());
						this.syncPresetWithRoute(location.pathname);
						this.store.setScrollMiddle(0);
						this.applyChapterUrls(location.pathname, seriesData.urls);
						const dom = this.ensureDomInitialized();
						dom.scrollerEl.scrollTo({
							top: 0,
							left: 0,
							behavior: "instant"
						});
						dom.focusScroller();
						this.isNavigatingSeries = false;
						return;
					}
				} catch (err) {
					console.warn("[TokiViewer] In-place series transition failed, falling back to link click:", err);
				} finally {
					this.isNavigatingSeries = false;
				}
			}
			if (isActive) {
				GmBridge.setWasImmersive(true);
				this.store.setStatus("loading");
				this.store.setPages([]);
			}
			button.click();
		}
		emitNavigateBridgeEvent() {
			const route = parseComicEpisodeRoute(location.pathname);
			if (!route) return;
			const detail = {
				pathname: route.pathname,
				category: route.category,
				workId: route.workId,
				episodeId: route.episodeId,
				documentTitle: document.title
			};
			window.dispatchEvent(new CustomEvent(TOKI_VIEWER_NAVIGATE_EVENT, { detail }));
		}
		retrySinglePage(index) {
			const page = this.store.getPages()[index];
			if (!page || page.status === "complete") return;
			this.store.updatePageItem(index, { status: "loading" });
			this.imageQueue?.retryPage(index);
		}
		retryFailedPages() {
			const pages = this.store.getPages();
			for (const p of pages) if (p.status !== "complete") this.store.updatePageItem(p.index, { status: "loading" });
			this.imageQueue?.retryAllFailed();
		}
		async downloadCurrentChapter() {
			const dom = this.ensureDomInitialized();
			if (this.loadedUrls.length === 0) await this.ensureChapterLoaded(location.pathname, false);
			if (this.loadedUrls.length === 0) return;
			await this.downloader.downloadAndSave(this.loadedUrls, (progress) => {
				dom.toast.updateDownloadProgress(progress, () => this.downloader.cancel());
			});
		}
	};
	new TokiViewerApp().init();
})();
