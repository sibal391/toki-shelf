// ==UserScript==
// @name           vim comic viewer
// @name:ko        vim comic viewer
// @description    Universal comic reader
// @description:ko 만화 뷰어 라이브러리
// @version        2600531102634
// @namespace      local.vim_comic_viewer
// @exclude        *
// @match          http://unused-field.space/
// @author         nanikit & gemini
// @license        MIT
// @grant          GM.addValueChangeListener
// @grant          GM.getValue
// @grant          GM.removeValueChangeListener
// @grant          GM.setValue
// @grant          GM.xmlHttpRequest
// @grant          unsafeWindow
// @resource       link:@headlessui/react       https://cdn.jsdelivr.net/npm/@headlessui/react@2.2.1/dist/headlessui.prod.cjs
// @resource       link:@stitches/react         https://cdn.jsdelivr.net/npm/@stitches/react@1.3.1-1/dist/index.cjs
// @resource       link:clsx                    https://cdn.jsdelivr.net/npm/clsx@2.1.1/dist/clsx.js
// @resource       link:fflate                  https://cdn.jsdelivr.net/npm/fflate@0.8.2/lib/browser.cjs
// @resource       link:jotai                   https://cdn.jsdelivr.net/npm/jotai@2.10.0/index.js
// @resource       link:jotai/react             https://cdn.jsdelivr.net/npm/jotai@2.10.0/react.js
// @resource       link:jotai/react/utils       https://cdn.jsdelivr.net/npm/jotai@2.10.0/react/utils.js
// @resource       link:jotai/utils             https://cdn.jsdelivr.net/npm/jotai@2.10.0/utils.js
// @resource       link:jotai/vanilla           https://cdn.jsdelivr.net/npm/jotai@2.10.0/vanilla.js
// @resource       link:jotai/vanilla/utils     https://cdn.jsdelivr.net/npm/jotai@2.10.0/vanilla/utils.js
// @resource       link:jotai-cache             https://cdn.jsdelivr.net/npm/jotai-cache@0.5.0/dist/cjs/atomWithCache.js
// @resource       link:overlayscrollbars       https://cdn.jsdelivr.net/npm/overlayscrollbars@2.10.0/overlayscrollbars.cjs
// @resource       link:overlayscrollbars-react https://cdn.jsdelivr.net/npm/overlayscrollbars-react@0.5.6/overlayscrollbars-react.cjs.js
// @resource       link:react                   https://cdn.jsdelivr.net/npm/react@19.0.0/cjs/react.production.js
// @resource       link:react/jsx-runtime       https://cdn.jsdelivr.net/npm/react@19.0.0/cjs/react-jsx-runtime.production.js
// @resource       link:react-dom               https://cdn.jsdelivr.net/npm/react-dom@19.0.0/cjs/react-dom.production.js
// @resource       link:react-dom/client        https://cdn.jsdelivr.net/npm/react-dom@19.0.0/cjs/react-dom-client.production.js
// @resource       link:react-toastify          https://cdn.jsdelivr.net/npm/react-toastify@10.0.5/dist/react-toastify.js
// @resource       link:scheduler               https://cdn.jsdelivr.net/npm/scheduler@0.23.2/cjs/scheduler.production.min.js
// @resource       link:vcv-inject-node-env     data:,unsafeWindow.process=%7Benv:%7BNODE_ENV:%22production%22%7D%7D
// @resource       overlayscrollbars-css        https://cdn.jsdelivr.net/npm/overlayscrollbars@2.10.0/styles/overlayscrollbars.min.css
// @resource       react-toastify-css           https://cdn.jsdelivr.net/npm/react-toastify@10.0.5/dist/ReactToastify.css
// ==/UserScript==
"use strict";

Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) {
		__defProp(target, name, {
			get: all[name],
			enumerable: true
		});
	}
	if (!no_symbols) {
		__defProp(target, Symbol.toStringTag, { value: "Module" });
	}
	return target;
};
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") {
		for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
			key = keys[i];
			if (!__hasOwnProp.call(to, key) && key !== except) {
				__defProp(to, key, {
					get: ((k) => from[k]).bind(null, key),
					enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
				});
			}
		}
	}
	return to;
};
var __reExport = (target, mod, secondTarget) => (__copyProps(target, mod, "default"), secondTarget && __copyProps(secondTarget, mod, "default"));
require("vcv-inject-node-env");
let _stitches_react = require("@stitches/react");
let jotai = require("jotai");
let jotai_cache = require("jotai-cache");
let jotai_utils = require("jotai/utils");
let _headlessui_react = require("@headlessui/react");
let react = require("react");
let react_dom_client = require("react-dom/client");
let react_jsx_runtime = require("react/jsx-runtime");
let react_toastify = require("react-toastify");
function deferred() {
	let methods;
	let state = "pending";
	const promise = new Promise((resolve, reject) => {
		methods = {
			async resolve(value) {
				await value;
				state = "fulfilled";
				resolve(value);
			},
			reject(reason) {
				state = "rejected";
				reject(reason);
			}
		};
	});
	Object.defineProperty(promise, "state", { get: () => state });
	return Object.assign(promise, methods);
}
function throttle(fn, timeframe) {
	let lastExecution = NaN;
	let flush = null;
	const throttled = ((...args) => {
		flush = () => {
			try {
				fn.call(throttled, ...args);
			} finally {
				lastExecution = Date.now();
				flush = null;
			}
		};
		if (throttled.throttling) return;
		flush?.();
	});
	throttled.clear = () => {
		lastExecution = NaN;
	};
	throttled.flush = () => {
		lastExecution = NaN;
		flush?.();
		throttled.clear();
	};
	Object.defineProperties(throttled, {
		throttling: { get: () => Date.now() - lastExecution <= timeframe },
		lastExecution: { get: () => lastExecution }
	});
	return throttled;
}
var deps_exports =  __exportAll({
	Dialog: () => _headlessui_react.Dialog,
	Fragment: () => react.Fragment,
	Provider: () => jotai.Provider,
	RESET: () => jotai_utils.RESET,
	Tab: () => _headlessui_react.Tab,
	atom: () => jotai.atom,
	atomWithCache: () => jotai_cache.atomWithCache,
	atomWithStorage: () => jotai_utils.atomWithStorage,
	createContext: () => react.createContext,
	createJSONStorage: () => jotai_utils.createJSONStorage,
	createRef: () => react.createRef,
	createRoot: () => react_dom_client.createRoot,
	createStitches: () => _stitches_react.createStitches,
	createStore: () => jotai.createStore,
	deferred: () => deferred,
	forwardRef: () => react.forwardRef,
	loadable: () => jotai_utils.loadable,
	selectAtom: () => jotai_utils.selectAtom,
	splitAtom: () => jotai_utils.splitAtom,
	throttle: () => throttle,
	useAtom: () => jotai.useAtom,
	useAtomValue: () => jotai.useAtomValue,
	useCallback: () => react.useCallback,
	useEffect: () => react.useEffect,
	useId: () => react.useId,
	useImperativeHandle: () => react.useImperativeHandle,
	useLayoutEffect: () => react.useLayoutEffect,
	useMemo: () => react.useMemo,
	useReducer: () => react.useReducer,
	useRef: () => react.useRef,
	useSetAtom: () => jotai.useSetAtom,
	useState: () => react.useState,
	useStore: () => jotai.useStore
});
__reExport(deps_exports, require("fflate"));
const rootAtom = (0, jotai.atom)(null);
const viewerOptionsAtom = (0, jotai.atom)({});
const viewerStatusAtom = (0, jotai.atom)("idle");
const isAndroid = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 0);
const isMobileMenuOpenAtom = (0, jotai.atom)(false);
const mobileSinglePageAtom = (0, jotai.atom)(true);

var en_default = {
	"@@locale": "en",
	settings: "Settings",
	help: "Help",
	maxZoomOut: "Maximum zoom out",
	maxZoomIn: "Maximum zoom in",
	singlePageCount: "single page count",
	backgroundColor: "Background color",
	leftToRight: "Left to right",
	reset: "Reset",
	doYouReallyWantToReset: "Do you really want to reset?",
	errorIsOccurred: "Error is occurred.",
	failedToLoadImage: "Failed to load image.",
	loading: "Loading...",
	fullScreenRestorationGuide: "Enter full screen yourself if you want to keep the viewer open in full screen.",
	useFullScreen: "Use full screen",
	downloading: "Downloading...",
	cancel: "CANCEL",
	downloadComplete: "Download complete.",
	errorOccurredWhileDownloading: "Error occurred while downloading.",
	keyBindings: "Key bindings",
	toggleViewer: "Toggle viewer",
	toggleFullscreenSetting: "Toggle fullscreen setting",
	nextPage: "Next page",
	previousPage: "Previous page",
	nextSeries: "Next series",
	previousSeries: "Previous series",
	download: "Download",
	refresh: "Refresh",
	increaseSinglePageCount: "Increase single page count",
	decreaseSinglePageCount: "Decrease single page count",
	anchorSinglePageCount: "Set single page view until before current page",
	pressKey: "Press a key...",
	resetToDefault: "Reset to default",
	webtoonMode: "Webtoon mode",
	webtoonSpeed: "Scroll speed",
	webtoonAutoScroll: "Auto scroll",
	webtoonFriction: "Scroll friction",
	webtoonWidth: "Image width",
	speedUp: "Increase speed",
	speedDown: "Decrease speed",
	toggleAutoScroll: "Toggle auto scroll",
	increaseWidth: "Increase image width",
	decreaseWidth: "Decrease image width"
};
var ko_default = {
	"@@locale": "ko",
	settings: "설정",
	help: "도움말",
	maxZoomOut: "최대 축소",
	maxZoomIn: "최대 확대",
	singlePageCount: "한쪽 페이지 수",
	backgroundColor: "배경색",
	leftToRight: "왼쪽부터 보기",
	reset: "초기화",
	doYouReallyWantToReset: "정말 초기화하시겠어요?",
	errorIsOccurred: "에러가 발생했습니다.",
	failedToLoadImage: "이미지를 불러오지 못했습니다.",
	loading: "로딩 중...",
	fullScreenRestorationGuide: "뷰어 전체 화면을 유지하려면 직접 전체 화면을 켜 주세요 (F11).",
	useFullScreen: "전체 화면",
	downloading: "다운로드 중...",
	cancel: "취소",
	downloadComplete: "다운로드 완료",
	errorOccurredWhileDownloading: "다운로드 도중 오류가 발생했습니다",
	keyBindings: "단축키",
	toggleViewer: "뷰어 전환",
	toggleFullscreenSetting: "전체화면 설정 전환",
	nextPage: "다음 페이지",
	previousPage: "이전 페이지",
	nextSeries: "다음 시리즈",
	previousSeries: "이전 시리즈",
	download: "다운로드",
	refresh: "새로고침",
	increaseSinglePageCount: "한쪽 페이지 수 늘리기",
	decreaseSinglePageCount: "한쪽 페이지 수 줄이기",
	anchorSinglePageCount: "현재 페이지 전까지 한쪽 페이지로 설정",
	pressKey: "키를 누르세요...",
	resetToDefault: "기본값으로",
	webtoonMode: "웹툰 모드 활성화",
	webtoonSpeed: "웹툰 스크롤 배속",
	webtoonAutoScroll: "웹툰 자동 스크롤",
	webtoonFriction: "웹툰 스크롤 부드러움",
	webtoonWidth: "이미지 가로 너비",
	speedUp: "스크롤 속도 증가",
	speedDown: "스크롤 속도 감소",
	toggleAutoScroll: "자동 스크롤 전환",
	increaseWidth: "이미지 너비 확대",
	decreaseWidth: "이미지 너비 축소"
};
const translations = {
	en: en_default,
	ko: ko_default
};
const i18nStringsAtom = (0, jotai.atom)(getLanguage());
const i18nAtom = (0, jotai.atom)((get) => get(i18nStringsAtom), (_get, set) => {
	set(i18nStringsAtom, getLanguage());
});
i18nAtom.onMount = (set) => {
	addEventListener("languagechange", set);
	return () => {
		removeEventListener("languagechange", set);
	};
};
function getLanguage() {
	for (const language of navigator.languages) {
		const locale = language.split("-")[0];
		if (!locale) continue;
		const translation = translations[locale];
		if (translation) return translation;
	}
	return en_default;
}
const { styled, keyframes } = (0, _stitches_react.createStitches)({});
function DownloadCancel({ onClick }) {
	const strings = (0, jotai.useAtomValue)(i18nAtom);
	return  (0, react_jsx_runtime.jsxs)(SpaceBetween, { children: [ (0, react_jsx_runtime.jsx)("p", { children: strings.downloading }),  (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		onClick,
		children: strings.cancel
	})] });
}
const SpaceBetween = styled("div", {
	display: "flex",
	flexFlow: "row nowrap",
	justifyContent: "space-between"
});
const MAX_RETRY_COUNT = 3;
const MAX_SAME_URL_RETRY_COUNT = 2;
function normalizeMediaElement(source) {
	if (source.isConnected) return source.cloneNode(true);
	return source;
}
async function* getMediaIterable({ media, initialCause = "load" }) {
	let previous;
	let retryCount = 0;
	let sameUrlRetryCount = 0;
	while (sameUrlRetryCount <= MAX_SAME_URL_RETRY_COUNT && retryCount <= MAX_RETRY_COUNT) {
		const url = getUrl(await media({ cause: retryCount > 0 ? "error" : initialCause }));
		yield url;
		retryCount++;
		if (previous === url) {
			sameUrlRetryCount++;
			continue;
		}
		previous = url;
	}
}
function getUrl(source) {
	return normalizeMediaElement(source).src;
}
const isGmFetchAvailable = typeof GM.xmlHttpRequest === "function";
async function gmFetch(url, init) {
	const method = init?.body ? "POST" : "GET";
	return await GM.xmlHttpRequest({
		method,
		url,
		headers: {
			referer: `${location.origin}/`,
			...init?.headers
		},
		responseType: init?.type === "text" ? void 0 : init?.type,
		data: init?.body
	});
}
async function download(comic, options) {
	const { onError, onProgress, signal } = options || {};
	let startedCount = 0;
	let resolvedCount = 0;
	let rejectedCount = 0;
	let status = "ongoing";
	const pages = await comic();
	const digit = Math.floor(Math.log10(pages.length)) + 1;
	return archiveWithReport();
	async function archiveWithReport() {
		const result = await Promise.all(pages.map((page) => downloadWithReport(page)));
		if (signal?.aborted) {
			reportProgress({ transition: "cancelled" });
			signal.throwIfAborted();
		}
		const pairs = await Promise.all(result.map(toPair));
		const data = Object.assign({}, ...pairs);
		const value = deferred();
		const abort = (0, deps_exports.zip)(data, { level: 0 }, (error, array) => {
			if (error) {
				reportProgress({ transition: "error" });
				value.reject(error);
			} else {
				reportProgress({ transition: "complete" });
				value.resolve(array);
			}
		});
		signal?.addEventListener("abort", abort, { once: true });
		return value;
	}
	async function downloadWithReport(source) {
		const errors = [];
		startedCount++;
		reportProgress();
		for await (const event of downloadImage({ media: source })) {
			if ("error" in event) {
				errors.push(event.error);
				onError?.(event.error);
				continue;
			}
			if (event.url) resolvedCount++;
			else rejectedCount++;
			reportProgress();
			return event;
		}
		return {
			url: "",
			blob: new Blob([errors.map((x) => `${x}`).join("\n\n")])
		};
	}
	async function* downloadImage({ media }) {
		const mediaParams = {
			media,
			initialCause: "download"
		};
		for await (const url of getMediaIterable(mediaParams)) {
			if (signal?.aborted) break;
			try {
				yield {
					url,
					blob: await fetchBlobWithCacheIfPossible(url, signal)
				};
			} catch (error) {
				yield await fetchBlobIgnoringCors(url, {
					signal,
					fetchError: error
				});
			}
		}
	}
	async function toPair({ url, blob }, index) {
		const array = new Uint8Array(await blob.arrayBuffer());
		return { [`${`${index}`.padStart(digit, "0")}${guessExtension(array) ?? getExtension(url)}`]: array };
	}
	function reportProgress({ transition } = {}) {
		if (status !== "ongoing") return;
		if (transition) status = transition;
		onProgress?.({
			total: pages.length,
			started: startedCount,
			settled: resolvedCount + rejectedCount,
			rejected: rejectedCount,
			status
		});
	}
}
function getExtension(url) {
	if (!url) return ".txt";
	return url.match(/\.[^/?#]{3,4}?(?=[?#]|$)/)?.[0] || ".jpg";
}
function guessExtension(array) {
	const { 0: a, 1: b, 2: c, 3: d } = array;
	if (a === 255 && b === 216 && c === 255) return ".jpg";
	if (a === 137 && b === 80 && c === 78 && d === 71) return ".png";
	if (a === 82 && b === 73 && c === 70 && d === 70) return ".webp";
	if (a === 71 && b === 73 && c === 70 && d === 56) return ".gif";
}
async function fetchBlobWithCacheIfPossible(url, signal) {
	return await (await fetch(url, { signal })).blob();
}
async function fetchBlobIgnoringCors(url, { signal, fetchError }) {
	if (isCrossOrigin(url) && !isGmFetchAvailable) return { error: new Error("It could be a CORS issue but cannot use GM.xmlhttpRequest", { cause: fetchError }) };
	try {
		const response = await gmFetch(url, {
			signal,
			type: "blob"
		});
		if (response.status >= 400) {
			const body = await response.response.text();
			const message = `failed to load ${url} with HTTP ${response.status} ${response.statusText}\n${body}`;
			return { error: new Error(message) };
		}
		return {
			url,
			blob: response.response
		};
	} catch (error) {
		if (isGmCancelled(error)) return { error:  new Error("download aborted") };
		else return { error: fetchError };
	}
}
function isCrossOrigin(url) {
	return new URL(url).origin !== location.origin;
}
function isGmCancelled(error) {
	return error instanceof Function;
}
var utils_exports =  __exportAll({
	getSafeFileName: () => getSafeFileName,
	insertCss: () => insertCss,
	isTyping: () => isTyping,
	save: () => save,
	saveAs: () => saveAs,
	timeout: () => timeout,
	waitDomContent: () => waitDomContent
});
const timeout = (millisecond) => new Promise((resolve) => setTimeout(resolve, millisecond));
const waitDomContent = (document) => document.readyState === "loading" ? new Promise((r) => document.addEventListener("readystatechange", r, { once: true })) : true;
const insertCss = (css) => {
	const style = document.createElement("style");
	style.innerHTML = css;
	document.head.append(style);
};
const isTyping = (event) => event.target?.tagName?.match?.(/INPUT|TEXTAREA/) || event.target?.isContentEditable;
const saveAs = async (blob, name) => {
	const a = document.createElement("a");
	a.download = name;
	a.rel = "noopener";
	a.href = URL.createObjectURL(blob);
	a.click();
	await timeout(4e4);
	URL.revokeObjectURL(a.href);
};
const getSafeFileName = (str) => {
	return str.replace(/[<>:"/\\|?*\x00-\x1f]+/gi, "").trim() || "download";
};
const save = (blob) => {
	return saveAs(blob, `${getSafeFileName(document.title)}.zip`);
};
GM.getResourceText("react-toastify-css").then(insertCss);
const aborterAtom = (0, jotai.atom)(null);
const cancelDownloadAtom = (0, jotai.atom)(null, (get) => {
	get(aborterAtom)?.abort();
});
const startDownloadAtom = (0, jotai.atom)(null, async (get, set, options) => {
	const aborter = new AbortController();
	set(aborterAtom, (previous) => {
		previous?.abort();
		return aborter;
	});
	const viewerOptions = get(viewerOptionsAtom);
	const source = options?.source ?? viewerOptions.source;
	if (!source) return;
	let toastId = null;
	addEventListener("beforeunload", confirmDownloadAbort);
	try {
		toastId = (0, react_toastify.toast)( (0, react_jsx_runtime.jsx)(DownloadCancel, { onClick: aborter.abort }), {
			autoClose: false,
			progress: 0
		});
		return await download(source, {
			onProgress: reportProgress,
			onError: logIfNotAborted,
			signal: aborter.signal
		});
	} finally {
		removeEventListener("beforeunload", confirmDownloadAbort);
	}
	async function reportProgress(event) {
		if (!toastId) return;
		const { total, started, settled, rejected, status } = event;
		const value = started / total * .1 + settled / total * .89;
		switch (status) {
			case "ongoing":
				react_toastify.toast.update(toastId, {
					type: rejected > 0 ? "warning" : "default",
					progress: value
				});
				break;
			case "complete":
				react_toastify.toast.update(toastId, {
					type: "success",
					render: get(i18nAtom).downloadComplete,
					progress: .9999
				});
				await timeout(1e3);
				react_toastify.toast.done(toastId);
				break;
			case "error":
				react_toastify.toast.update(toastId, {
					type: "error",
					render: get(i18nAtom).errorOccurredWhileDownloading,
					progress: 0
				});
				break;
			case "cancelled":
				react_toastify.toast.done(toastId);
				break;
		}
	}
});
const downloadAndSaveAtom = (0, jotai.atom)(null, async (_get, set, options) => {
	const zip = await set(startDownloadAtom, options);
	if (zip) await save(new Blob([zip]));
});
function logIfNotAborted(error) {
	if (isNotAbort(error)) console.error(error);
}
function isNotAbort(error) {
	return !/aborted/i.test(`${error}`);
}
function confirmDownloadAbort(event) {
	event.preventDefault();
	event.returnValue = "";
}
const gmStorage = {
	getItem: GM.getValue,
	setItem: GM.setValue,
	removeItem: (key) => GM.deleteValue(key),
	subscribe: (key, callback) => {
		const idPromise = GM.addValueChangeListener(key, (_key, _oldValue, newValue) => callback(newValue));
		return async () => {
			const id = await idPromise;
			await GM.removeValueChangeListener(id);
		};
	}
};
function atomWithGmValue(key, defaultValue) {
	return (0, jotai_utils.atomWithStorage)(key, defaultValue, gmStorage, { getOnInit: true });
}
const jsonSessionStorage = (0, jotai_utils.createJSONStorage)(() => sessionStorage);
function atomWithSession(key, defaultValue) {
	return (0, jotai_utils.atomWithStorage)(key, defaultValue, jsonSessionStorage, { getOnInit: true });
}
const defaultPreferences = {
	backgroundColor: "#eeeeee",
	singlePageCount: 1,
	maxZoomOutExponent: 3,
	maxZoomInExponent: 3,
	webtoonMaxZoomOutExponent: 7,
	webtoonMaxZoomInExponent: 7,
	pageDirection: "rightToLeft",
	isFullscreenPreferred: false,
	fullscreenNoticeCount: 0,
	webtoonMode: false,
	webtoonScrollSpeed: 1.0,
	webtoonFriction: 0.85,
	webtoonWidth: 100,
	webtoonAutoScroll: false,
	mobileSinglePage: true
};


const scriptPreferencesAtom = (0, jotai.atom)({});

const preferencesPresetAtom = (0, jotai.atom)("default");
const [backgroundColorAtom] = atomWithPreferences("backgroundColor");
const [webtoonModeAtom] = atomWithPreferences("webtoonMode");
const [webtoonScrollSpeedAtom] = atomWithPreferences("webtoonScrollSpeed");
const [webtoonFrictionAtom] = atomWithPreferences("webtoonFriction");
const [webtoonWidthAtom] = atomWithPreferences("webtoonWidth");
const [webtoonAutoScrollAtom] = atomWithPreferences("webtoonAutoScroll");
const [singlePageCountStorageAtom] = atomWithPreferences("singlePageCount");


const [maxZoomOutExponentAtom] = atomWithPreferences("maxZoomOutExponent");
const [maxZoomInExponentAtom] = atomWithPreferences("maxZoomInExponent");
const [webtoonMaxZoomOutExponentAtom] = atomWithPreferences("webtoonMaxZoomOutExponent");
const [webtoonMaxZoomInExponentAtom] = atomWithPreferences("webtoonMaxZoomInExponent");
const [pageDirectionAtom] = atomWithPreferences("pageDirection");
const [isFullscreenPreferredAtom] = atomWithPreferences("isFullscreenPreferred");
const [fullscreenNoticeCountAtom] = atomWithPreferences("fullscreenNoticeCount");

const wasImmersiveAtom = atomWithSession("vim_comic_viewer.was_immersive", false);
function atomWithPreferences(key) {
	const asyncAtomAtom = (0, jotai.atom)((get) => {
		return atomWithGmValue(`vim_comic_viewer.preferences.${get(preferencesPresetAtom)}.${key}`, void 0);
	});
	const cacheAtom = (0, jotai_cache.atomWithCache)((get) => get(get(asyncAtomAtom)));
	const manualAtom = (0, jotai.atom)((get) => get(cacheAtom), updater);
	const loadableAtom = (0, jotai_utils.loadable)(manualAtom);
	return [(0, jotai.atom)((get) => {
		const value = get(loadableAtom);
		if (value.state === "hasData" && value.data !== void 0) return value.data;
		return get(scriptPreferencesAtom)[key] ?? defaultPreferences[key];
	}, updater), manualAtom];
	function updater(get, set, update) {
		return set(get(asyncAtomAtom), (value) => typeof update === "function" ? Promise.resolve(value).then(update) : update);
	}
}
const globalCss = document.createElement("style");
globalCss.innerHTML = `html, body {
  overflow: hidden;
}`;
function ensureViewerConnected(element) {
	if (!element) return;
	if (element.isConnected) return;
	let topDetached = element;
	while (topDetached.parentElement && topDetached.parentElement !== document.body) {
		topDetached = topDetached.parentElement;
	}
	document.body.prepend(topDetached);
}
function hideBodyScrollBar(doHide) {
	if (doHide) document.head.append(globalCss);
	else globalCss.remove();
}
async function setFullscreenElement(element) {
	if (element) {
		if (element.isConnected) await element.requestFullscreen?.();
	} else {
		await document.exitFullscreen?.();
	}
}
function focusWithoutScroll(element) {
	element?.focus({ preventScroll: true });
}
const fullscreenElementAtom = (0, jotai.atom)(null);
const viewerElementAtom = (0, jotai.atom)(null);
const isViewerFullscreenAtom = (0, jotai.atom)((get) => {
	const viewerElement = get(viewerElementAtom);
	return !!viewerElement && viewerElement === get(fullscreenElementAtom);
});
const isImmersiveAtom = (0, jotai.atom)(false);
const isViewerImmersiveAtom = (0, jotai.atom)((get) => get(isImmersiveAtom));
const scrollBarStyleFactorAtom = (0, jotai.atom)((get) => ({
	fullscreenElement: get(fullscreenElementAtom),
	viewerElement: get(viewerElementAtom)
}), (get, set, factors) => {
	const { fullscreenElement, viewerElement, isImmersive } = factors;
	if (fullscreenElement !== void 0) set(fullscreenElementAtom, fullscreenElement);
	if (viewerElement !== void 0) set(viewerElementAtom, viewerElement);
	if (isImmersive !== void 0) {
		set(wasImmersiveAtom, isImmersive);
		set(isImmersiveAtom, isImmersive);
	}
	hideBodyScrollBar(!get(isViewerFullscreenAtom) && get(isImmersiveAtom));
});
const viewerFullscreenAtom = (0, jotai.atom)((get) => {
	get(isFullscreenPreferredAtom);
	return get(isViewerFullscreenAtom);
}, async (get, _set, value) => {
	const element = value ? get(viewerElementAtom) : null;
	ensureViewerConnected(element);
	const { fullscreenElement } = get(scrollBarStyleFactorAtom);
	if (element === fullscreenElement) return true;
	if (element && !element.isConnected) return false;
	const fullscreenChange = new Promise((resolve) => {
		addEventListener("fullscreenchange", resolve, { once: true });
	});
	try {
		await setFullscreenElement(element);
		await fullscreenChange;
		return true;
	} catch (error) {
		if (isUserGesturePermissionError(error)) return false;
		throw error;
	}
});
const transitionDeferredAtom = (0, jotai.atom)({});
const transitionLockAtom = (0, jotai.atom)(null, async (get, set) => {
	const { deferred: previousLock } = get(transitionDeferredAtom);
	const lock = deferred();
	set(transitionDeferredAtom, { deferred: lock });
	await previousLock;
	return { deferred: lock };
});
const isFullscreenPreferredSettingsAtom = (0, jotai.atom)((get) => get(isFullscreenPreferredAtom), async (get, set, value) => {
	const promise = set(isFullscreenPreferredAtom, value);
	const appliedValue = value === jotai_utils.RESET ? (await promise, get(isFullscreenPreferredAtom)) : value;
	const lock = await set(transitionLockAtom);
	try {
		const wasImmersive = get(wasImmersiveAtom);
		await set(viewerFullscreenAtom, appliedValue && wasImmersive);
	} finally {
		lock.deferred.resolve();
	}
});

const maxSizeStateAtom = (0, jotai.atom)({
	width: screen.width,
	height: screen.height
});
const maxSizeAtom = (0, jotai.atom)((get) => get(maxSizeStateAtom), (get, set, size) => {
	const current = get(maxSizeStateAtom);
	if (size.width <= current.width && size.height <= current.height) return;
	set(maxSizeStateAtom, {
		width: Math.max(size.width, current.width),
		height: Math.max(size.height, current.height)
	});
});
const pageAtomsAtom = (0, jotai.atom)([]);
const refreshMediaSourceAtom = (0, jotai.atom)(null, async (get, set, params) => {
	const { source } = get(viewerOptionsAtom);
	if (!source) return;
	const resolvers = await source();
	if (source !== get(viewerOptionsAtom).source) return;
	if (!Array.isArray(resolvers)) throw new Error(`Invalid comic source, expected array, got ${typeof resolvers}`);
	if (params.cause === "load" && params.index === void 0) set(pageAtomsAtom, resolvers.map((media, index) => createPageAtom({
		resolver: media,
		index,
		set
	})));
	if (params.index !== void 0) return resolvers[params.index];
});
function createPageAtom(params) {
	const { resolver, index, set } = params;
	const triedUrls =  new Set();
	let tryCount = 0;
	let div = null;
	let sourceElement = null;
	const stateAtom = (0, jotai.atom)({
		status: "loading",
		source: new Image()
	});
	const loadAtom = (0, jotai.atom)(null, async (get, set, cause) => {
		if (isComplete()) return;
		if (!resolver) {
			set(stateAtom, {
				status: "error",
				urls: [],
				source: new Image()
			});
			return;
		}
		if (cause === "load") {
			tryCount = 0;
			triedUrls.clear();
		}
		set(stateAtom, {
			status: "loading",
			source: new Image()
		});
		let loadedSource;
		try {
			tryCount++;
			loadedSource = await resolver({ cause });
		} catch (error) {
			console.error(error);
			set(stateAtom, (previous) => ({
				...previous,
				status: "error",
				urls: Array.from(triedUrls)
			}));
			return;
		}
		sourceElement = loadedSource.isConnected ? loadedSource : null;
		const source = normalizeMediaElement(loadedSource);
		// Force set src attribute so that it reflects in attributes map for offline new Image() objects
		if (source instanceof HTMLImageElement && !source.getAttribute("src") && source.src) {
			source.setAttribute("src", source.src);
		}
		triedUrls.add(source.src);
		if (source instanceof HTMLImageElement && source.srcset) {
			const urls = source.srcset.split(",").flatMap((x) => {
				const url = x.split(/\s+/)[0];
				return url ? [url] : [];
			});
			for (const url of urls) triedUrls.add(url);
		}
		set(stateAtom, {
			status: "loading",
			source
		});
		function isComplete() {
			return get(stateAtom).status === "complete";
		}
	});
	const aggregateAtom = (0, jotai.atom)((get) => {
		const state = get(stateAtom);
		const scrollElementSize = get(scrollElementSizeAtom);
		const compactWidthIndex = get(singlePageCountAtom);
		const webtoonMode = get(webtoonModeAtom);
		const maxZoomInExponent = get(webtoonMode ? webtoonMaxZoomInExponentAtom : maxZoomInExponentAtom);
		const maxZoomOutExponent = get(webtoonMode ? webtoonMaxZoomOutExponentAtom : maxZoomOutExponentAtom);
		const source = state.source;
		const width = source instanceof HTMLImageElement ? source.naturalWidth : source instanceof HTMLVideoElement ? source.videoWidth : void 0;
		const height = source instanceof HTMLImageElement ? source.naturalHeight : source instanceof HTMLVideoElement ? source.videoHeight : void 0;
		const ratio = getImageToViewerSizeRatio({
			viewerSize: scrollElementSize,
			imgSize: {
				width,
				height
			},
			webtoonMode
		});
		const shouldBeOriginalSize = shouldMediaBeOriginalSize({
			maxZoomInExponent,
			maxZoomOutExponent,
			mediaRatio: ratio
		});
		const canMessUpRow = shouldBeOriginalSize && width && height && width > height;
		const filteredAttributes = Object.fromEntries([...source.attributes].map(({ name, value }) => [name, value]).filter(([name]) => !["width", "height", "style", "loading"].includes(name)));
		const mediaProps = {
			...filteredAttributes,
			src: source.src,
			onError: reload
		};
		const divCss = {
			...webtoonMode ? {
				height: "auto"
			} : (shouldBeOriginalSize ? {
				minHeight: scrollElementSize.height || "100vh",
				height: "auto"
			} : {
				height: scrollElementSize.height || "100vh"
			}),
			...state.status !== "complete" ? {
				aspectRatio: width && height ? `${width} / ${height}` : "3 / 4"
			} : {}
		};
		return {
			index,
			state,
			mediaKey: tryCount,
			div,
			setDiv: (newDiv) => {
				div = newDiv;
			},
			sourceElement,
			reloadAtom: loadAtom,
			fullWidth: !webtoonMode && (index < compactWidthIndex || canMessUpRow),
			shouldBeOriginalSize,
			divCss,
			imageProps: source && source instanceof HTMLImageElement ? {
				...mediaProps,
				loading: "eager",
				decoding: "async",
				onLoad: setCompleteState
			} : void 0,
			videoProps: source instanceof HTMLVideoElement ? {
				controls: true,
				autoPlay: true,
				loop: true,
				muted: true,
				...mediaProps,
				onLoadedMetadata: setCompleteState
			} : void 0
		};
	});
	async function reload() {
		if (tryCount >= MAX_RETRY_COUNT) {
			set(stateAtom, (previous) => ({
				...previous,
				status: "error",
				urls: [...new Set(triedUrls)]
			}));
			return;
		}
		await set(loadAtom, "error");
	}
	function setCompleteState(event) {
		const element = event.currentTarget;
		set(stateAtom, {
			status: "complete",
			source: element
		});
	}
	set(loadAtom, "load");
	return aggregateAtom;
}
function getImageToViewerSizeRatio({ viewerSize, imgSize, webtoonMode }) {
	if (!imgSize.height && !imgSize.width) return 1;
	
	const vWidth = viewerSize.width > 0 ? viewerSize.width : 1;
	const vHeight = viewerSize.height > 0 ? viewerSize.height : 1;

	if (webtoonMode) return (imgSize.width ?? 0) / vWidth;
	return Math.max((imgSize.height ?? 0) / vHeight, (imgSize.width ?? 0) / vWidth);
}
function shouldMediaBeOriginalSize({ maxZoomOutExponent, maxZoomInExponent, mediaRatio }) {
	const minZoomRatio = Math.sqrt(2) ** maxZoomOutExponent;
	const maxZoomRatio = Math.sqrt(2) ** maxZoomInExponent;
	return minZoomRatio < mediaRatio || mediaRatio < 1 / maxZoomRatio;
}
const beforeRepaintAtom = (0, jotai.atom)({});
function getCurrentRow({ elements, viewportHeight }) {
	if (!elements.length) return;
	const scrollCenter = viewportHeight / 2;
	return elements.map((page) => ({
		page,
		rect: page.getBoundingClientRect()
	})).filter(isCenterCrossing);
	function isCenterCrossing({ rect: { y, height } }) {
		return y <= scrollCenter && y + height >= scrollCenter;
	}
}
function isVisible(element) {
	if ("checkVisibility" in element) return element.checkVisibility();
	const { x, y, width, height } = element.getBoundingClientRect();
	return document.elementsFromPoint(x + width / 2, y + height / 2).includes(element);
}
function hasNoticeableDifference(middle, lastMiddle) {
	return Math.abs(middle - lastMiddle) > .01;
}
function getInPageRatio({ page, viewportHeight }) {
	const scrollCenter = viewportHeight / 2;
	const { y, height } = page.rect;
	return 1 - (y + height - scrollCenter) / height;
}
function getScrollPage(middle, container) {
	const element = getPagesFromScrollElement(container)?.item(Math.floor(middle));
	return element instanceof HTMLElement ? element : null;
}
function getCurrentMiddleFromScrollElement({ scrollElement, previousMiddle }) {
	const elements = getPagesFromScrollElement(scrollElement);
	if (!elements || !scrollElement) return null;
	return getPageScroll({
		elements: [...elements],
		viewportHeight: scrollElement.getBoundingClientRect().height,
		previousMiddle
	});
}
function getNewSizeIfResized({ scrollElement, previousSize }) {
	if (!scrollElement) return;
	const { width, height } = scrollElement.getBoundingClientRect();
	const scrollHeight = scrollElement.scrollHeight;
	const { width: previousWidth, height: previousHeight, scrollHeight: previousScrollHeight } = previousSize;
	return previousWidth === 0 || previousHeight === 0 || previousWidth !== width || previousHeight !== height || previousScrollHeight !== scrollHeight ? {
		width,
		height,
		scrollHeight
	} : void 0;
}


function goToPreviousArea(scrollElement) {
	const page = getCurrentPageFromScrollElement({
		scrollElement,
		previousMiddle: Infinity
	});
	if (!page || !scrollElement) return;
	const { height: viewerHeight, top: viewerTop } = scrollElement.getBoundingClientRect();
	const ignorableHeight = viewerHeight * .05;
	const { top: pageTop } = page.getBoundingClientRect();
	const remainingHeight = viewerTop - pageTop;
	if (remainingHeight > ignorableHeight) {
		const divisor = Math.ceil(remainingHeight / viewerHeight);
		const yDiff = -Math.ceil(remainingHeight / divisor);
		scrollElement.scrollBy({ top: yDiff });
	} else goToPreviousRow(page);
}
function goToNextArea(scrollElement) {
	const page = getCurrentPageFromScrollElement({
		scrollElement,
		previousMiddle: 0
	});
	if (!page || !scrollElement) return;
	const { height: viewerHeight, bottom: viewerBottom } = scrollElement.getBoundingClientRect();
	const ignorableHeight = viewerHeight * .05;
	const { bottom: pageBottom } = page.getBoundingClientRect();
	const remainingHeight = pageBottom - viewerBottom;
	if (remainingHeight > ignorableHeight) {
		const divisor = Math.ceil(remainingHeight / viewerHeight);
		const yDiff = Math.ceil(remainingHeight / divisor);
		scrollElement.scrollBy({ top: yDiff });
	} else goToNextRow(page);
}
function toWindowScroll({ middle, lastMiddle, noSyncScroll, forFullscreen, scrollElement, forceSync }) {
	if (noSyncScroll || (!forceSync && !forFullscreen && !hasNoticeableDifference(middle, lastMiddle))) return;
	const page = getScrollPage(middle, scrollElement);
	const src = page?.querySelector("img[src], video[src]")?.src;
	if (!src) return;
	let original = findOriginElement(src, page);
	if (!original) {
		const pageIndex = Math.floor(middle);
		const vwImgsContainer = document.querySelector(".vw-imgs");
		if (vwImgsContainer && pageIndex >= 0 && pageIndex < vwImgsContainer.children.length) {
			const candidate = vwImgsContainer.children[pageIndex];
			if (candidate && !page?.contains(candidate)) {
				original = candidate;
			}
		}
	}
	if (!original) {
		if (forFullscreen && scrollElement) {
			const children = getPagesFromScrollElement(scrollElement);
			if (children && children.length > 0) {
				const totalPages = children.length;
				const estimatedRatio = middle / totalPages;
				const estimatedTop = estimatedRatio * document.documentElement.scrollHeight;
				window.scroll({
					behavior: "instant",
					top: estimatedTop
				});
				setTimeout(() => {
					const freshOriginal = findOriginElement(src, page);
					if (freshOriginal) {
						const freshRect = freshOriginal.getBoundingClientRect();
						const ratio = middle - Math.floor(middle);
						const preciseTop = window.scrollY + freshRect.y + freshRect.height * ratio - window.innerHeight / 2;
						window.scroll({
							behavior: "instant",
							top: preciseTop
						});
					}
				}, 50);
				return estimatedTop;
			}
		}
		return;
	}
	const rect = original.getBoundingClientRect();
	const ratio = middle - Math.floor(middle);
	return scrollY + rect.y + rect.height * ratio - innerHeight / 2;
}
function getYDifferenceFromPrevious({ scrollable, middle }) {
	const page = getScrollPage(middle, scrollable);
	if (!page || !scrollable || scrollable.clientHeight < 1) return;
	const { height: scrollableHeight } = scrollable.getBoundingClientRect();
	const { y: pageY, height: pageHeight } = page.getBoundingClientRect();
	return pageY + pageHeight * (middle - Math.floor(middle)) - scrollableHeight / 2;
}
function getAbovePageIndex(scrollElement) {
	const children = getPagesFromScrollElement(scrollElement);
	if (!children || !scrollElement) return;
	const elements = [...children];
	const firstPage = getCurrentRow({
		elements,
		viewportHeight: scrollElement.clientHeight
	})?.[0]?.page;
	return firstPage ? elements.indexOf(firstPage) : void 0;
}
function findOriginElement(src, page) {
	const fileName = src.split("/").pop()?.split("?")[0];
	const originals = [...document.querySelectorAll(`img[src*="${fileName}"], video[src*="${fileName}"]`)].filter((media) => media.src === src && media.parentElement !== page && isVisible(media));
	if (originals.length === 1) return originals[0];
	const visibleLinks = [...document.querySelectorAll(`a[href*="${fileName}"]`)].filter(isVisible);
	if (visibleLinks.length === 1) return visibleLinks[0];
	if (typeof unsafeWindow !== "undefined") {
		const originUrls = unsafeWindow.img_list && unsafeWindow.img_list.length > 0 ? unsafeWindow.img_list : (unsafeWindow.img_list_2 || []);
		if (originUrls.length > 0) {
			const originIndex = originUrls.findIndex(u => u === src || u.endsWith(fileName));
			if (originIndex !== -1) {
				const container = document.querySelector(".view-content");
				if (container) {
					const allCanvases = container.querySelectorAll("canvas");
					if (allCanvases.length > 0) {
						const sliceCount = Math.round(allCanvases.length / originUrls.length);
						if (sliceCount >= 1) {
							const targetCanvas = allCanvases[originIndex * sliceCount];
							if (targetCanvas) return targetCanvas;
						}
					}
					const allLazyImgs = container.querySelectorAll("img.lazyload");
					if (allLazyImgs.length === originUrls.length) {
						const targetImg = allLazyImgs[originIndex];
						if (targetImg) return targetImg;
					} else {
						const allImgs = container.querySelectorAll("img");
						if (allImgs.length === originUrls.length) {
							const targetImg = allImgs[originIndex];
							if (targetImg) return targetImg;
						}
					}
				}
			}
		}
	}
}
function goToNextRow(currentPage) {
	const currentPageBottom = currentPage.getBoundingClientRect().bottom - .01;
	let page = currentPage;
	while (page.nextElementSibling) {
		page = page.nextElementSibling;
		if (currentPageBottom <= page.getBoundingClientRect().top) {
			page.scrollIntoView({
				behavior: "instant",
				block: "start"
			});
			return;
		}
	}
	page.scrollIntoView({
		behavior: "instant",
		block: "end"
	});
}
function goToPreviousRow(currentPage) {
	const currentPageTop = currentPage.getBoundingClientRect().top + .01;
	let page = currentPage;
	while (page.previousElementSibling) {
		page = page.previousElementSibling;
		if (page.getBoundingClientRect().bottom <= currentPageTop) {
			page.scrollIntoView({
				behavior: "instant",
				block: "end"
			});
			return;
		}
	}
	page.scrollIntoView({
		behavior: "instant",
		block: "start"
	});
}
function getCurrentPageFromScrollElement({ scrollElement, previousMiddle }) {
	const middle = getCurrentMiddleFromScrollElement({
		scrollElement,
		previousMiddle
	});
	if (!middle || !scrollElement) return null;
	return getScrollPage(middle, scrollElement);
}
function getPageScroll(params) {
	const currentPage = getCurrentPageFromElements(params);
	return currentPage ? getMiddle(currentPage) : void 0;
	function getMiddle(page) {
		const { viewportHeight, elements } = params;
		const ratio = getInPageRatio({
			page,
			viewportHeight
		});
		return elements.indexOf(page.page) + ratio;
	}
}
function getCurrentPageFromElements({ elements, viewportHeight, previousMiddle }) {
	const currentRow = getCurrentRow({
		elements,
		viewportHeight
	});
	if (!currentRow) return;
	return selectColumn(currentRow);
	function selectColumn(row) {
		const firstPage = row.find(({ page }) => page === elements[0]);
		if (firstPage) return firstPage;
		const lastPage = row.find(({ page }) => page === elements.at(-1));
		if (lastPage) return lastPage;
		const half = Math.floor(row.length / 2);
		if (row.length % 2 === 1) return row[half];
		const page = row[half]?.page;
		if (!page) return;
		return previousMiddle < elements.indexOf(page) ? row[half - 1] : row[half];
	}
}
function getPagesFromScrollElement(scrollElement) {
	return scrollElement?.firstElementChild?.children;
}
function toViewerScroll({ scrollable, lastWindowToViewerMiddle, noSyncScroll, mediaElements }) {
	if (lastWindowToViewerMiddle === "reset") return 0;
	const lastMiddle = lastWindowToViewerMiddle === "notFound" ? 0 : lastWindowToViewerMiddle;
	if (!scrollable || noSyncScroll) return;
	const viewerMedia = [...scrollable.querySelectorAll("img[src], video[src]")];
	const urlToViewerPages =  new Map();
	for (const media of viewerMedia) urlToViewerPages.set(media.src, media);
	const urls = [...urlToViewerPages.keys()];
	const visibleSiteMedia = [...new Set([...getUrlMedia(urls), ...mediaElements])].filter((medium) => !viewerMedia.includes(medium) && isVisible(medium));
	const viewportHeight = visualViewport?.height ?? innerHeight;
	const currentRow = getCurrentRow({
		elements: visibleSiteMedia,
		viewportHeight
	});
	if (!currentRow) return;
	const indexed = currentRow.map((sized) => [sized, getUrlIndex(sized.page, urls)]);
	const last = lastMiddle - .5;
	const [page, index] = indexed.sort((a, b) => Math.abs(a[1] - last) - Math.abs(b[1] - last))[0] ?? [];
	if (!page || index === void 0) return;
	const pageRatio = getInPageRatio({
		page,
		viewportHeight
	});
	const snappedRatio = Math.abs(pageRatio - .5) < .1 ? .5 : pageRatio;
	if (!hasNoticeableDifference(index + snappedRatio, lastMiddle)) return;
	return index + snappedRatio;
}
function getUrlMedia(urls) {
	return [...document.querySelectorAll("img, video, canvas")].filter((medium) => getUrlIndex(medium, urls) !== -1);
}
function getUrlIndex(medium, urls) {
	if (medium instanceof HTMLImageElement) {
		const img = medium;
		const parent = img.parentElement;
		const imgUrlIndex = urls.findIndex((x) => x === img.src || (img.dataset.original && x.endsWith(img.dataset.original.split("/").pop().split("?")[0])));
		const pictureUrlIndex = parent instanceof HTMLPictureElement ? getUrlIndexFromSrcset(parent, urls) : -1;
		return imgUrlIndex === -1 ? pictureUrlIndex : imgUrlIndex;
	} else if (medium instanceof HTMLVideoElement) {
		const video = medium;
		const videoUrlIndex = urls.findIndex((x) => x === video.src);
		const srcsetUrlIndex = getUrlIndexFromSrcset(video, urls);
		return videoUrlIndex === -1 ? srcsetUrlIndex : videoUrlIndex;
	} else if (medium instanceof HTMLCanvasElement) {
		if (typeof unsafeWindow !== "undefined") {
			const originUrls = unsafeWindow.img_list && unsafeWindow.img_list.length > 0 ? unsafeWindow.img_list : (unsafeWindow.img_list_2 || []);
			if (originUrls.length > 0) {
				const container = medium.closest(".view-content");
				if (container) {
					const allCanvases = container.querySelectorAll("canvas");
					let canvasIndex = -1;
					for (let i = 0; i < allCanvases.length; i++) {
						if (allCanvases[i] === medium) { canvasIndex = i; break; }
					}
					if (canvasIndex !== -1) {
						const sliceCount = Math.round(allCanvases.length / originUrls.length);
						if (sliceCount >= 1) {
							const originIndex = Math.floor(canvasIndex / sliceCount);
							const originUrl = originUrls[originIndex];
							if (originUrl) {
								const fileName = originUrl.split("/").pop().split("?")[0];
								const viewerIndex = urls.findIndex(x => x === originUrl || x.endsWith(fileName));
								if (viewerIndex !== -1) return viewerIndex;
							}
						}
					}
				}
			}
		}
	}
	return -1;
}
function getUrlIndexFromSrcset(media, urls) {
	for (const url of getUrlsFromSources(media)) {
		const index = urls.findIndex((x) => x === url);
		if (index !== -1) return index;
	}
	return -1;
}
function getUrlsFromSources(picture) {
	return [...picture.querySelectorAll("source")].flatMap((x) => getSrcFromSrcset(x.srcset));
}
function getSrcFromSrcset(srcset) {
	return srcset.split(",").map((x) => x.split(/\s+/)[0]).filter((x) => x !== void 0);
}
let activeResizeObserver = null;
const scrollElementAtom = (0, jotai.atom)(null);
const scrollElementSizeAtom = (0, jotai.atom)({
	width: 0,
	height: 0,
	scrollHeight: 0
});
const pageScrollMiddleAtom = (0, jotai.atom)(.5);
const lastViewerToWindowMiddleAtom = (0, jotai.atom)(-1);

const lastWindowToViewerMiddleAtom = (0, jotai.atom)("reset");
const transferWindowScrollToViewerAtom = (0, jotai.atom)(null, (get, set) => {
	const options = get(viewerOptionsAtom);
	
	if ((window.scrollY || document.documentElement.scrollTop) < 100) {
		set(lastWindowToViewerMiddleAtom, "reset");
		set(pageScrollMiddleAtom, 0);
		return;
	}

	const middle = toViewerScroll({
		scrollable: get(scrollElementAtom),
		lastWindowToViewerMiddle: get(lastWindowToViewerMiddleAtom),
		noSyncScroll: options.noSyncScroll ?? false,
		mediaElements: options.mediaElements || get(pageAtomsAtom).map((atom) => get(atom).sourceElement).filter((x) => x !== null)
	});
	set(lastWindowToViewerMiddleAtom, middle ?? "notFound");
	if (typeof middle === "number") {
		set(pageScrollMiddleAtom, middle);
		set(lastViewerToWindowMiddleAtom, middle);
	}
});
const transferViewerScrollToWindowAtom = (0, jotai.atom)(null, (get, set, { forFullscreen } = {}) => {
	if (isAndroid && !forFullscreen) return;
	const middle = get(pageScrollMiddleAtom);
	const scrollElement = get(scrollElementAtom);
	const options = get(viewerOptionsAtom);
	const mediaElements = options.mediaElements || get(pageAtomsAtom).map((atom) => get(atom).sourceElement).filter((x) => x !== null);
	
	const top = toWindowScroll({
		middle,
		lastMiddle: get(lastViewerToWindowMiddleAtom),
		scrollElement,
		noSyncScroll: options.noSyncScroll ?? false,
		forFullscreen,
		mediaElements,
		forceSync: true
	});
	
	if (top !== void 0) {
		set(lastViewerToWindowMiddleAtom, middle);
		set(lastWindowToViewerMiddleAtom, middle);
		
		window.scroll({ behavior: "instant", top });

		const page = getScrollPage(middle, scrollElement);
		const src = page?.querySelector("img[src], video[src]")?.src;
		
		if (src) {
			let attempts = 0;
			const correctionInterval = setInterval(() => {
				attempts++;
				let original = findOriginElement(src, page);
				
				if (!original) {
					const pageIndex = Math.floor(middle);
					const vwImgsContainer = document.querySelector(".vw-imgs");
					if (vwImgsContainer && pageIndex >= 0 && pageIndex < vwImgsContainer.children.length) {
						const candidate = vwImgsContainer.children[pageIndex];
						if (candidate && !page?.contains(candidate)) {
							original = candidate;
						}
					}
				}
				
				if (original) {
					const rect = original.getBoundingClientRect();
					const ratio = middle - Math.floor(middle);
					const exactTop = window.scrollY + rect.y + rect.height * ratio - window.innerHeight / 2;
					
					if (Math.abs(window.scrollY - exactTop) > 10) {
						window.scroll({ behavior: "instant", top: exactTop });
					}
				}
				
				if (attempts >= 10) { 
					cleanup();
				}
			}, 50);

			const cleanup = () => {
				clearInterval(correctionInterval);
				window.removeEventListener("touchstart", cleanup);
				window.removeEventListener("wheel", cleanup);
				window.removeEventListener("mousedown", cleanup);
				window.removeEventListener("keydown", cleanup);
			};

			window.addEventListener("touchstart", cleanup, { once: true, passive: true });
			window.addEventListener("wheel", cleanup, { once: true, passive: true });
			window.addEventListener("mousedown", cleanup, { once: true, passive: true });
			window.addEventListener("keydown", cleanup, { once: true, passive: true });
		}
	}
});
const performSyncAtom = (0, jotai.atom)(null, (get, set) => {
	const scrollElement = get(scrollElementAtom);
	if (!scrollElement || !get(isViewerImmersiveAtom)) return;

	if (set(correctScrollAtom)) return;
	const middle = getCurrentMiddleFromScrollElement({
		scrollElement,
		previousMiddle: get(pageScrollMiddleAtom)
	});
	if (middle) {
		set(pageScrollMiddleAtom, middle);
		set(transferViewerScrollToWindowAtom);
	}
});
let syncTimeout = null;
let lastSyncTime = 0;

const synchronizeScrollAtom = (0, jotai.atom)(null, (get, set) => {
	const now = Date.now();
	if (now - lastSyncTime > 120) {
		lastSyncTime = now;
		set(performSyncAtom);
	}
	
	if (syncTimeout) {
		clearTimeout(syncTimeout);
	}
	
	syncTimeout = setTimeout(() => {
		lastSyncTime = Date.now();
		set(performSyncAtom);
		syncTimeout = null;
	}, 120);
});
const correctScrollAtom = (0, jotai.atom)(null, (get, set) => {
	const newSize = getNewSizeIfResized({
		scrollElement: get(scrollElementAtom),
		previousSize: get(scrollElementSizeAtom)
	});
	if (!newSize) return false;
	set(scrollElementSizeAtom, newSize);
	set(restoreScrollAtom);
	return true;
});
const restoreScrollAtom = (0, jotai.atom)(null, (get, set) => {
	const middle = get(pageScrollMiddleAtom);
	const scrollable = get(scrollElementAtom);
	const restored = getYDifferenceFromPrevious({
		scrollable,
		middle
	});
	if (restored != null) {
		scrollable?.scrollBy({ top: restored });
		set(beforeRepaintAtom, { task: () => set(correctScrollAtom) });
	}
});
const goNextAtom = (0, jotai.atom)(null, (get) => {
	goToNextArea(get(scrollElementAtom));
});
const goPreviousAtom = (0, jotai.atom)(null, (get) => {
	goToPreviousArea(get(scrollElementAtom));
});
const lastClickTimeAtom = (0, jotai.atom)(0);
const navigateAtom = (0, jotai.atom)(null, (get, set, event) => {
	const now = Date.now();
	const lastClickTime = get(lastClickTimeAtom);
	const scrollElement = get(scrollElementAtom);
	if (!scrollElement) return;

	const webtoonMode = get(webtoonModeAtom);
	const width = scrollElement.clientWidth;
	const xRatio = event.clientX / width;
	const isCenter = xRatio >= 0.425 && xRatio <= 0.575;

	// 더블탭 감지 (300ms 이내에 다시 탭)
	if (now - lastClickTime < 300) {
		if (isCenter) {
			set(isMobileMenuOpenAtom, (prev) => !prev);
			event.preventDefault();
			event.stopPropagation();
			set(lastClickTimeAtom, 0); // 더블탭 처리 완료 후 시간 초기화 (고스트/트리플탭 방지)
			return;
		}
	}

	set(lastClickTimeAtom, now);

	// 중앙 15% 비터치(무시) 영역 싱글탭은 아무 동작도 하지 않고 무시
	if (isCenter) {
		event.preventDefault();
		event.stopPropagation();
		return;
	}

	// 웹툰 모드에서는 스크롤 조작에 집중하기 위해 양 끝 싱글탭 이동을 하지 않음
	if (webtoonMode) return;

	// 중앙 15% 영역을 제외한 나머지 영역 (좌 42.5%, 우 42.5%) 싱글탭 시 페이지 이동
	event.preventDefault();
	event.stopPropagation();
	if (xRatio < 0.425) {
		goToPreviousArea(scrollElement);
	} else if (xRatio > 0.575) {
		goToNextArea(scrollElement);
	}
});
const singlePageCountAtom = (0, jotai.atom)((get) => {
	return get(singlePageCountStorageAtom);
}, async (get, set, value) => {
	const clampedValue = typeof value === "number" ? Math.max(0, value) : value;
	const middle = get(pageScrollMiddleAtom);
	const scrollElement = get(scrollElementAtom);
	await set(singlePageCountStorageAtom, clampedValue);
	set(beforeRepaintAtom, { task: () => {
		const yDifference = getYDifferenceFromPrevious({
			scrollable: scrollElement,
			middle
		});
		if (yDifference != null) scrollElement?.scrollBy({ top: yDifference });
		set(pageScrollMiddleAtom, middle);
	} });
});

const anchorSinglePageCountAtom = (0, jotai.atom)(null, (get, set) => {
	const abovePageIndex = getAbovePageIndex(get(scrollElementAtom));
	if (abovePageIndex !== void 0) set(singlePageCountAtom, abovePageIndex);
});
const externalFocusElementAtom = (0, jotai.atom)(null);
const setViewerImmersiveAtom = (0, jotai.atom)(null, async (get, set, value) => {
	if (!value && get(isViewerImmersiveAtom)) {
		const scrollElement = get(scrollElementAtom);
		if (scrollElement) {
			const middle = getCurrentMiddleFromScrollElement({
				scrollElement,
				previousMiddle: get(pageScrollMiddleAtom)
			});
			if (middle) set(pageScrollMiddleAtom, middle);
		}
	}
	const lock = await set(transitionLockAtom);
	try {
		await transactImmersive(get, set, value);
	} finally {
		lock.deferred.resolve();
	}
});
async function transactImmersive(get, set, value) {
	const viewerEl = get(viewerElementAtom);
	ensureViewerConnected(viewerEl);
	if (get(isViewerImmersiveAtom) === value) return;
	if (value) {
		set(externalFocusElementAtom, (previous) => previous ? previous : document.activeElement);
		set(transferWindowScrollToViewerAtom);
	}
	set(scrollBarStyleFactorAtom, { isImmersive: value });
	const scrollable = get(scrollElementAtom);
	if (!value && !scrollable) return;
	try {
		if (get(isFullscreenPreferredAtom)) {
			await set(viewerFullscreenAtom, value);
		}
	} finally {
		if (value) focusWithoutScroll(scrollable);
		else {
			set(transferViewerScrollToWindowAtom, { forFullscreen: true });
			focusWithoutScroll(get(externalFocusElementAtom));
		}
	}
}
const isBeforeUnloadAtom = (0, jotai.atom)(false);
const beforeUnloadAtom = (0, jotai.atom)(null, async (_get, set) => {
	set(isBeforeUnloadAtom, true);
	await waitUnloadFinishRoughly();
	set(isBeforeUnloadAtom, false);
});
beforeUnloadAtom.onMount = (set) => {
	addEventListener("beforeunload", set);
	return () => removeEventListener("beforeunload", set);
};
const fullscreenSynchronizationAtom = (0, jotai.atom)((get) => {
	get(isBeforeUnloadAtom);
	return get(scrollBarStyleFactorAtom).fullscreenElement;
}, (get, set, element) => {
	const isFullscreenPreferred = get(isFullscreenPreferredAtom);
	const isFullscreen = element === get(scrollBarStyleFactorAtom).viewerElement;
	const isViewerFullscreenExit = get(isViewerImmersiveAtom) && !isFullscreen;
	const isNavigationExit = get(isBeforeUnloadAtom);

	if (isFullscreenPreferred && isViewerFullscreenExit && !isNavigationExit) {
		set(setViewerImmersiveAtom, false);
		set(scrollBarStyleFactorAtom, { fullscreenElement: element });
	} else {
		set(scrollBarStyleFactorAtom, { fullscreenElement: element });
	}
});
fullscreenSynchronizationAtom.onMount = (set) => {
	const notify = () => set(document.fullscreenElement ?? null);
	document.addEventListener("fullscreenchange", notify);
	return () => document.removeEventListener("fullscreenchange", notify);
};
const setViewerElementAtom = (0, jotai.atom)(null, (_get, set, element) => {
	set(scrollBarStyleFactorAtom, { viewerElement: element });
});
const viewerModeAtom = (0, jotai.atom)((get) => {
	const isFullscreen = get(viewerFullscreenAtom);
	const isImmersive = get(isViewerImmersiveAtom);
	return isFullscreen ? "fullscreen" : isImmersive ? "window" : "normal";
});
const setViewerOptionsAtom = (0, jotai.atom)(null, async (get, set, options) => {
	try {
		const { source } = options;
		const previousOptions = get(viewerOptionsAtom);
		if (!(source && source !== previousOptions.source)) return;
		set(viewerStatusAtom, "loading");
		set(pageAtomsAtom, []);
		set(pageScrollMiddleAtom, 0);
		const wrappedOptions = {
			...options,
			onNextSeries: options.onNextSeries ? async () => {
				set(isMobileMenuOpenAtom, false);
				await options.onNextSeries?.();
			} : undefined,
			onPreviousSeries: options.onPreviousSeries ? async () => {
				set(isMobileMenuOpenAtom, false);
				await options.onPreviousSeries?.();
			} : undefined
		};
		set(viewerOptionsAtom, wrappedOptions);
		await set(refreshMediaSourceAtom, { cause: "load" });
		set(lastWindowToViewerMiddleAtom, "reset");
		set(viewerStatusAtom, "complete");
	} catch (error) {
		set(viewerStatusAtom, "error");
		throw error;
	}
});

const reloadErroredAtom = (0, jotai.atom)(null, (get, set) => {
	stop();
	for (const page of get(pageAtomsAtom).map(get)) if (page.state.status !== "complete") set(page.reloadAtom, "load");
});
const toggleImmersiveAtom = (0, jotai.atom)(null, async (get, set, value) => {
	if (value === false) {
		await set(setViewerImmersiveAtom, false);
		return;
	}
	if (get(viewerModeAtom) === "window" && get(isFullscreenPreferredAtom)) {
		await set(viewerFullscreenAtom, true);
		return;
	}
	await set(setViewerImmersiveAtom, !get(isViewerImmersiveAtom));
});
const toggleFullscreenAtom = (0, jotai.atom)(null, async (get, set) => {
	set(isFullscreenPreferredSettingsAtom, !get(isFullscreenPreferredSettingsAtom));
	if (get(viewerModeAtom) === "normal") await set(setViewerImmersiveAtom, true);
});
const speedUpAtom = (0, jotai.atom)(null, (get, set) => {
	const current = get(webtoonScrollSpeedAtom);
	const next = Math.min(5, current + 0.25);
	set(webtoonScrollSpeedAtom, next);
	(0, react_toastify.toast)(`Scroll Speed: ${next.toFixed(2)}x`, { autoClose: 500, type: "info" });
});
const speedDownAtom = (0, jotai.atom)(null, (get, set) => {
	const current = get(webtoonScrollSpeedAtom);
	const next = Math.max(0.25, current - 0.25);
	set(webtoonScrollSpeedAtom, next);
	(0, react_toastify.toast)(`Scroll Speed: ${next.toFixed(2)}x`, { autoClose: 500, type: "info" });
});
const toggleAutoScrollAtom = (0, jotai.atom)(null, (get, set) => {
	const current = get(webtoonAutoScrollAtom);
	set(webtoonAutoScrollAtom, !current);
	(0, react_toastify.toast)(`Auto Scroll: ${!current ? "ON" : "OFF"}`, { autoClose: 500, type: "info" });
});
const increaseWidthAtom = (0, jotai.atom)(null, (get, set) => {
	const current = get(webtoonWidthAtom);
	const next = Math.min(200, current + 10);
	set(webtoonWidthAtom, next);
	(0, react_toastify.toast)(`너비: ${next}%`, { autoClose: 500, type: "info" });
});
const decreaseWidthAtom = (0, jotai.atom)(null, (get, set) => {
	const current = get(webtoonWidthAtom);
	const next = Math.max(30, current - 10);
	set(webtoonWidthAtom, next);
	(0, react_toastify.toast)(`너비: ${next}%`, { autoClose: 500, type: "info" });
});
const blockSelectionAtom = (0, jotai.atom)(null, (_get, set, event) => {
	if (event.detail >= 2) event.preventDefault();
	if (event.buttons === 3) {
		set(toggleImmersiveAtom);
		event.preventDefault();
	}
});

async function waitUnloadFinishRoughly() {
	for (let i = 0; i < 5; i++) await timeout(100);
}
const keyBindingsAtom = (0, jotai.atom)({});
const globalKeyToActionAtom = (0, jotai.atom)(new Map());
const elementKeyToActionAtom = (0, jotai.atom)(new Map());
const controllerPrimitiveAtom = (0, jotai.atom)(null);
const controllerAtom = (0, jotai.atom)((get) => get(controllerPrimitiveAtom), (get, set) => {
	const existing = get(controllerPrimitiveAtom);
	if (existing) return existing;
	const controller = new Controller(get, set);
	set(controllerPrimitiveAtom, controller);
	return controller;
});
controllerAtom.onMount = (set) => void set();
const effectivePreferencesAtom = (0, jotai.atom)((get) => ({
	backgroundColor: get(backgroundColorAtom),
	singlePageCount: get(singlePageCountStorageAtom),
	maxZoomOutExponent: get(maxZoomOutExponentAtom),
	maxZoomInExponent: get(maxZoomInExponentAtom),
	webtoonMaxZoomOutExponent: get(webtoonMaxZoomOutExponentAtom),
	webtoonMaxZoomInExponent: get(webtoonMaxZoomInExponentAtom),
	pageDirection: get(pageDirectionAtom),
	isFullscreenPreferred: get(isFullscreenPreferredAtom),
	fullscreenNoticeCount: get(fullscreenNoticeCountAtom),
	webtoonMode: get(webtoonModeAtom),
	webtoonScrollSpeed: get(webtoonScrollSpeedAtom),
	webtoonFriction: get(webtoonFrictionAtom),
	webtoonAutoScroll: get(webtoonAutoScrollAtom),
	webtoonWidth: get(webtoonWidthAtom)
}), (get, set, update) => {
	if (typeof update === "function") return updatePreferences(update(get(effectivePreferencesAtom)));
	return updatePreferences(update);
	function updatePreferences(preferences) {
		return Promise.all([
			updateIfDefined(backgroundColorAtom, preferences.backgroundColor),
			updateIfDefined(singlePageCountAtom, preferences.singlePageCount),
			updateIfDefined(maxZoomOutExponentAtom, preferences.maxZoomOutExponent),
			updateIfDefined(maxZoomInExponentAtom, preferences.maxZoomInExponent),
			updateIfDefined(webtoonMaxZoomOutExponentAtom, preferences.webtoonMaxZoomOutExponent),
			updateIfDefined(webtoonMaxZoomInExponentAtom, preferences.webtoonMaxZoomInExponent),
			updateIfDefined(pageDirectionAtom, preferences.pageDirection),
			updateIfDefined(isFullscreenPreferredAtom, preferences.isFullscreenPreferred),
			updateIfDefined(fullscreenNoticeCountAtom, preferences.fullscreenNoticeCount),
			updateIfDefined(webtoonModeAtom, preferences.webtoonMode),
			updateIfDefined(webtoonScrollSpeedAtom, preferences.webtoonScrollSpeed),
			updateIfDefined(webtoonFrictionAtom, preferences.webtoonFriction),
			updateIfDefined(webtoonAutoScrollAtom, preferences.webtoonAutoScroll),
			updateIfDefined(webtoonWidthAtom, preferences.webtoonWidth)
		]);
	}
	function updateIfDefined(atom, value) {
		return value !== void 0 ? set(atom, value) : Promise.resolve();
	}
});
var Controller = class {
	currentElementKeyHandler = null;
	constructor(get, set) {
		this.get = get;
		this.set = set;
		// Mobile touch-centric YAGNI optimization: key events registration bypassed
		this.elementKeyHandler = null;
	}

	get options() {
		return this.get(viewerOptionsAtom);
	}
	get status() {
		return this.get(viewerStatusAtom);
	}
	get container() {
		return this.get(scrollBarStyleFactorAtom).viewerElement;
	}
	downloader = {
		download: (options) => this.set(startDownloadAtom, options),
		downloadAndSave: (options) => this.set(downloadAndSaveAtom, options),
		cancel: () => this.set(cancelDownloadAtom)
	};
	get pages() {
		return this.get(pageAtomsAtom).map(this.get);
	}
	get viewerMode() {
		return this.get(viewerModeAtom);
	}
	get effectivePreferences() {
		return this.get(effectivePreferencesAtom);
	}
	set elementKeyHandler(handler) {
		const { currentElementKeyHandler, container } = this;
		const scrollable = this.container?.querySelector("div[data-overlayscrollbars-viewport]");
		if (currentElementKeyHandler) {
			container?.removeEventListener("keydown", currentElementKeyHandler);
			scrollable?.removeEventListener("keydown", currentElementKeyHandler);
		}
		this.currentElementKeyHandler = handler;
		if (handler) {
			container?.addEventListener("keydown", handler);
			scrollable?.addEventListener("keydown", handler);
		}
	}
	setOptions = (value) => {
		return this.set(setViewerOptionsAtom, value);
	};
	goPrevious = () => {
		this.set(goPreviousAtom);
	};
	goNext = () => {
		this.set(goNextAtom);
	};
	setManualPreferences = (value) => {
		return this.set(effectivePreferencesAtom, value);
	};
	setScriptPreferences = ({ manualPreset, preferences }) => {
		if (manualPreset) this.set(preferencesPresetAtom, manualPreset);
		if (preferences) this.set(scriptPreferencesAtom, preferences);
	};
	setImmersive = (value) => {
		return this.set(setViewerImmersiveAtom, value);
	};
	setIsFullscreenPreferred = (value) => {
		return this.set(isFullscreenPreferredSettingsAtom, value);
	};
	toggleImmersive = () => {
		this.set(toggleImmersiveAtom);
	};
	toggleFullscreen = () => {
		this.set(toggleFullscreenAtom);
	};
	reloadErrored = () => {
		this.set(reloadErroredAtom);
	};
	unmount = () => {
		return this.get(rootAtom)?.unmount();
	};

	_targetVelocity = 0;
	_currentVelocity = 0;
	_scrollRaf = null;

	_startScrollLoop(el) {
		if (this._scrollRaf) return;
		const isWindow = el === window;

		const loop = () => {
			this._currentVelocity += (this._targetVelocity - this._currentVelocity) * 0.15;
			if (Math.abs(this._currentVelocity) < 0.1 && this._targetVelocity === 0) {
				this._currentVelocity = 0;
				this._scrollRaf = null;
				return;
			}
			if (isWindow) window.scrollBy(0, this._currentVelocity);
			else el.scrollBy(0, this._currentVelocity);
			this._scrollRaf = requestAnimationFrame(loop);
		};
		this._scrollRaf = requestAnimationFrame(loop);
	}

	_lastVolumeTime = 0;
	_lastVolumeKey = null;

	androidVolumeKeyHandler = (event) => {
		const isUp = event.code === "VolumeUp";
		const isDown = event.code === "VolumeDown";
		if (!isUp && !isDown) return;

		event.preventDefault();
		const now = Date.now();
		const isDoubleClick = this._lastVolumeKey === event.code && (now - this._lastVolumeTime) < 300;
		
		if (isDoubleClick) {
			if (isUp) this.executeAction("previousSeries");
			else this.executeAction("nextSeries");
			this._lastVolumeTime = 0;
			this._lastVolumeKey = null;
		} else {
			if (isUp) this.goPrevious();
			else this.goNext();
			this._lastVolumeTime = now;
			this._lastVolumeKey = event.code;
		}
	};

	defaultGlobalKeyUpHandler = () => {

	};

	defaultElementKeyHandler = (event) => {
		if (maybeNotHotkey(event)) return false;
		const isHandled = this.handleElementKey(event);
		if (isHandled) {
			event.stopPropagation();
			event.preventDefault();
		}
		return isHandled;
	};
	defaultGlobalKeyHandler = (event) => {
		if (maybeNotHotkey(event)) return false;
		const action = this.get(globalKeyToActionAtom).get(event.code);
		if (!action) return false;
		if (action === "toggleViewer") {
			if (event.shiftKey) this.toggleFullscreen();
			else this.toggleImmersive();
			event.preventDefault();
			return true;
		}
		return this.executeAction(action);
	};
	handleElementKey(event) {
		const action = this.get(elementKeyToActionAtom).get(event.code);
		if (!action) return false;
		return this.executeAction(action);
	}
	executeAction(action) {
		switch (action) {
			case "nextPage":
				this.goNext();
				return true;
			case "previousPage":
				this.goPrevious();
				return true;
			case "previousSeries":
				if (this.options.onPreviousSeries) {
					this.options.onPreviousSeries();
					return true;
				}
				return false;
			case "nextSeries":
				if (this.options.onNextSeries) {
					this.options.onNextSeries();
					return true;
				}
				return false;
			case "download":
				this.downloader?.downloadAndSave();
				return true;
			case "decreaseSinglePageCount":
				this.addSinglePageCount(-1);
				return true;
			case "increaseSinglePageCount":
				this.addSinglePageCount(1);
				return true;
			case "anchorSinglePageCount":
				this.set(anchorSinglePageCountAtom);
				return true;
			case "refresh":
				this.reloadErrored();
				return true;
			case "speedUp":
				this.set(speedUpAtom);
				return true;
			case "speedDown":
				this.set(speedDownAtom);
				return true;
			case "toggleAutoScroll":
				this.set(toggleAutoScrollAtom);
				return true;
			case "increaseWidth":
				this.set(increaseWidthAtom);
				return true;
			case "decreaseWidth":
				this.set(decreaseWidthAtom);
				return true;
			default: return false;
		}
	}
	async addSinglePageCount(diff) {
		await this.setManualPreferences((preferences) => ({
			...preferences,
			singlePageCount: this.effectivePreferences.singlePageCount + diff
		}));
	}
};
function maybeNotHotkey(event) {
	const { ctrlKey, altKey, metaKey } = event;
	return ctrlKey || altKey || metaKey || isTyping(event);
}
const setScrollElementAtom = (0, jotai.atom)(null, async (get, set, div) => {
	const previousDiv = get(scrollElementAtom);
	if (previousDiv === div) return;
	if (activeResizeObserver) {
		activeResizeObserver.disconnect();
		activeResizeObserver = null;
	}
	if (div === null) {
		set(scrollElementAtom, null);
		return;
	}
	let scrollAccumulator = 0;
	let lastWheelTime = 0;
	div.addEventListener("wheel", navigateWithWheel, { passive: false, capture: true });
	function navigateWithWheel(event) {
		const isWebtoon = get(webtoonModeAtom);
		if (isWebtoon) return;

		event.preventDefault();
		event.stopPropagation();
		event.stopImmediatePropagation();

		const now = Date.now();
		if (now - lastWheelTime > 150) {
			scrollAccumulator = 0;
		}
		lastWheelTime = now;

		let delta = event.deltaY;
		if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
			delta *= 33.33;
		} else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
			delta *= 100;
		}

		scrollAccumulator += delta;
		let pagesToMove = 0;
		while (scrollAccumulator >= 60) {
			pagesToMove++;
			scrollAccumulator -= 100;
		}
		while (scrollAccumulator <= -60) {
			pagesToMove--;
			scrollAccumulator += 100;
		}

		if (pagesToMove > 0) {
			for (let i = 0; i < pagesToMove; i++) set(goNextAtom);
		} else if (pagesToMove < 0) {
			for (let i = 0; i < -pagesToMove; i++) set(goPreviousAtom);
		}
	}
	ensureViewerConnected(get(viewerElementAtom));
	if (div && !div.isConnected) {
		const connected = await new Promise((resolve) => {
			const startTime = Date.now();
			const MAX_WAIT = 3000;
			const check = () => {
				if (div.isConnected) {
					resolve(true);
				} else if (Date.now() - startTime > MAX_WAIT) {
					resolve(false);
				} else {
					requestAnimationFrame(check);
				}
			};
			requestAnimationFrame(check);
		});
		if (!connected) return;
	}
	const setScrollElementSize = () => {
		set(maxSizeAtom, div.getBoundingClientRect());
		set(correctScrollAtom);
	};
	activeResizeObserver = new ResizeObserver(setScrollElementSize);
	activeResizeObserver.observe(div);
	activeResizeObserver.observe(div.firstElementChild);
	set(scrollElementAtom, div);
	setScrollElementSize();
	if (get(wasImmersiveAtom) && !get(isViewerImmersiveAtom)) {
		await set(setViewerImmersiveAtom, true);
	}
	return () => {
		div.removeEventListener("wheel", navigateWithWheel);
	};
});
const Svg = styled("svg", {
	opacity: "50%",
	filter: "drop-shadow(0 0 1px white) drop-shadow(0 0 1px white)",
	color: "black"
});
const SharpSvg = styled("svg", {
	color: "white",
	width: "24px",
	height: "24px"
});
const downloadCss = { width: "40px" };
const fullscreenCss = {
	position: "absolute",
	right: "1%",
	bottom: "1%"
};
const IconButton = styled("button", {
	display: "flex",
	padding: 0,
	border: "none",
	background: "transparent",
	cursor: "pointer",
	"& > svg": { pointerEvents: "none" },
	"&:hover > svg": {
		opacity: "100%",
		transform: "scale(1.1)"
	},
	"&:focus > svg": { opacity: "100%" }
});
const DownloadButton = (props) =>  (0, react_jsx_runtime.jsx)(IconButton, {
	...props,
	children:  (0, react_jsx_runtime.jsx)(Svg, {
		version: "1.1",
		xmlns: "http://www.w3.org/2000/svg",
		x: "0px",
		y: "0px",
		viewBox: "0 -34.51 122.88 122.87",
		css: downloadCss,
		children:  (0, react_jsx_runtime.jsx)("g", { children:  (0, react_jsx_runtime.jsx)("path", { d: "M58.29,42.08V3.12C58.29,1.4,59.7,0,61.44,0s3.15,1.4,3.15,3.12v38.96L79.1,29.4c1.3-1.14,3.28-1.02,4.43,0.27 s1.03,3.25-0.27,4.39L63.52,51.3c-1.21,1.06-3.01,1.03-4.18-0.02L39.62,34.06c-1.3-1.14-1.42-3.1-0.27-4.39 c1.15-1.28,3.13-1.4,4.43-0.27L58.29,42.08L58.29,42.08L58.29,42.08z M0.09,47.43c-0.43-1.77,0.66-3.55,2.43-3.98 c1.77-0.43,3.55,0.66,3.98,2.43c1.03,4.26,1.76,7.93,2.43,11.3c3.17,15.99,4.87,24.57,27.15,24.57h52.55 c20.82,0,22.51-9.07,25.32-24.09c0.67-3.6,1.4-7.5,2.44-11.78c0.43-1.77,2.21-2.86,3.98-2.43c1.77,0.43,2.85,2.21,2.43,3.98 c-0.98,4.02-1.7,7.88-2.36,11.45c-3.44,18.38-5.51,29.48-31.8,29.48H36.07C8.37,88.36,6.3,77.92,2.44,58.45 C1.71,54.77,0.98,51.08,0.09,47.43L0.09,47.43z" }) })
	})
});
const FullscreenButton = (props) =>  (0, react_jsx_runtime.jsx)(IconButton, {
	css: fullscreenCss,
	...props,
	children:  (0, react_jsx_runtime.jsx)(Svg, {
		version: "1.1",
		xmlns: "http://www.w3.org/2000/svg",
		x: "0px",
		y: "0px",
		viewBox: "0 0 122.88 122.87",
		width: "40px",
		children:  (0, react_jsx_runtime.jsx)("g", { children:  (0, react_jsx_runtime.jsx)("path", { d: "M122.88,77.63v41.12c0,2.28-1.85,4.12-4.12,4.12H77.33v-9.62h35.95c0-12.34,0-23.27,0-35.62H122.88L122.88,77.63z M77.39,9.53V0h41.37c2.28,0,4.12,1.85,4.12,4.12v41.18h-9.63V9.53H77.39L77.39,9.53z M9.63,45.24H0V4.12C0,1.85,1.85,0,4.12,0h41 v9.64H9.63V45.24L9.63,45.24z M45.07,113.27v9.6H4.12c-2.28,0-4.12-1.85-4.12-4.13V77.57h9.63v35.71H45.07L45.07,113.27z" }) })
	})
});
const ErrorIcon = styled("svg", {
	width: "10vmin",
	height: "10vmin",
	fill: "hsl(0, 50%, 20%)",
	margin: "2rem"
});
const CircledX = (props) => {
	return  (0, react_jsx_runtime.jsx)(ErrorIcon, {
		x: "0px",
		y: "0px",
		viewBox: "0 0 122.881 122.88",
		"enable-background": "new 0 0 122.881 122.88",
		...props,
		children:  (0, react_jsx_runtime.jsx)("g", { children:  (0, react_jsx_runtime.jsx)("path", { d: "M61.44,0c16.966,0,32.326,6.877,43.445,17.996c11.119,11.118,17.996,26.479,17.996,43.444 c0,16.967-6.877,32.326-17.996,43.444C93.766,116.003,78.406,122.88,61.44,122.88c-16.966,0-32.326-6.877-43.444-17.996 C6.877,93.766,0,78.406,0,61.439c0-16.965,6.877-32.326,17.996-43.444C29.114,6.877,44.474,0,61.44,0L61.44,0z M80.16,37.369 c1.301-1.302,3.412-1.302,4.713,0c1.301,1.301,1.301,3.411,0,4.713L65.512,61.444l19.361,19.362c1.301,1.301,1.301,3.411,0,4.713 c-1.301,1.301-3.412,1.301-4.713,0L60.798,66.157L41.436,85.52c-1.301,1.301-3.412,1.301-4.713,0c-1.301-1.302-1.301-3.412,0-4.713 l19.363-19.362L36.723,42.082c-1.301-1.302-1.301-3.412,0-4.713c1.301-1.302,3.412-1.302,4.713,0l19.363,19.362L80.16,37.369 L80.16,37.369z M100.172,22.708C90.26,12.796,76.566,6.666,61.44,6.666c-15.126,0-28.819,6.13-38.731,16.042 C12.797,32.62,6.666,46.314,6.666,61.439c0,15.126,6.131,28.82,16.042,38.732c9.912,9.911,23.605,16.042,38.731,16.042 c15.126,0,28.82-6.131,38.732-16.042c9.912-9.912,16.043-23.606,16.043-38.732C116.215,46.314,110.084,32.62,100.172,22.708 L100.172,22.708z" }) })
	});
};
const SettingsButton = (props) => {
	return  (0, react_jsx_runtime.jsx)(IconButton, {
		...props,
		children:  (0, react_jsx_runtime.jsxs)(Svg, {
			fill: "none",
			stroke: "currentColor",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			strokeWidth: 2,
			viewBox: "0 0 24 24",
			height: "40px",
			width: "40px",
			children: [ (0, react_jsx_runtime.jsx)("path", { d: "M15 12 A3 3 0 0 1 12 15 A3 3 0 0 1 9 12 A3 3 0 0 1 15 12 z" }),  (0, react_jsx_runtime.jsx)("path", { d: "M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" })]
		})
	});
};
const RightArrow = (props) => {
	return  (0, react_jsx_runtime.jsx)(Svg, {
		viewBox: "0 0 330 330",
		...props,
		children:  (0, react_jsx_runtime.jsx)("path", { d: "M250.606,154.389l-150-149.996c-5.857-5.858-15.355-5.858-21.213,0.001\n	c-5.857,5.858-5.857,15.355,0.001,21.213l139.393,139.39L79.393,304.394c-5.857,5.858-5.857,15.355,0.001,21.213\n	C82.322,328.536,86.161,330,90,330s7.678-1.464,10.607-4.394l149.999-150.004c2.814-2.813,4.394-6.628,4.394-10.606\n	C255,161.018,253.42,157.202,250.606,154.389z" })
	});
};
const LeftArrow = (props) => {
	return  (0, react_jsx_runtime.jsx)(RightArrow, {
		...props,
		transform: "rotate(180)"
	});
};
const Container$1 = styled("div", {
	position: "relative",
	height: "100%",
	overflow: "hidden",
	userSelect: "none",
	fontFamily: "Pretendard, NanumGothic, sans-serif",
	fontSize: "16px",
	color: "black",
	"& *:focus-visible": { outline: "none" },
	variants: { immersive: { true: {
		position: "fixed",
		top: 0,
		bottom: 0,
		left: 0,
		right: 0
	} } }
});
const OverlayScroller = styled("div", {
	position: "relative",
	width: "100%",
	height: "100%",
	willChange: "scroll-position",
	"& .os-scrollbar": { zIndex: 1 },
	"& .os-scrollbar-handle": {
		backdropFilter: "brightness(0.5)",
		background: "none",
		border: "#fff8 1px solid"
	},
	variants: {
		fullscreen: {
			true: {
				position: "fixed",
				top: 0,
				bottom: 0
			}
		},
		webtoon: {
			true: {
				overflow: "auto !important",
				"-webkit-overflow-scrolling": "touch !important",
				touchAction: "pan-y !important"
			},
			false: {
				overflow: "hidden !important",
				"-webkit-overflow-scrolling": "none !important",
				touchAction: "none !important"
			}
		}
	}
});
GM.getResourceText("overlayscrollbars-css").then(insertCss);
const Backdrop = styled("div", {
	position: "absolute",
	zIndex: 10000001,
	top: 0,
	left: 0,
	width: "100%",
	height: "100%",
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
	background: "rgba(0, 0, 0, 0.5)",
	transition: "0.2s",
	variants: { isOpen: {
		true: {
			opacity: 1,
			pointerEvents: "auto"
		},
		false: {
			opacity: 0,
			pointerEvents: "none"
		}
	} }
});
const Dialog = styled("div", {
	position: "relative",
	padding: "2em",
	background: "white",
	color: "black",
	borderRadius: "1em",
	boxShadow: "0 0 2em rgba(0, 0, 0, 0.5)",
	maxWidth: "90vw",
	maxHeight: "90vh",
	overflowY: "auto",
	"&::-webkit-scrollbar": {
		width: "8px"
	},
	"&::-webkit-scrollbar-thumb": {
		background: "#cbd5e1",
		borderRadius: "4px"
	},
	"&::-webkit-scrollbar-thumb:hover": {
		background: "#94a3b8"
	}
});

const ModeSwitcher = styled("div", {
	display: "flex",
	gap: "10px",
	marginBottom: "20px",
	padding: "5px",
	background: "#f8fafc",
	borderRadius: "12px",
	border: "1px solid #e2e8f0",
});
const ModeButton = styled("button", {
	flex: 1,
	padding: "10px",
	border: "none",
	borderRadius: "8px",
	cursor: "pointer",
	fontSize: "0.95em",
	fontWeight: "bold",
	transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
	variants: {
		active: {
			true: {
				background: "#3b82f6",
				color: "white",
				boxShadow: "0 4px 6px -1px rgba(59, 130, 246, 0.5)",
			},
			false: {
				background: "transparent",
				color: "#64748b",
				"&:hover": { background: "#f1f5f9", color: "#334155" },
			},
		},
	},
});
function SettingsTab() {
	const [maxZoomOutExponent, setMaxZoomOutExponent] = (0, jotai.useAtom)(maxZoomOutExponentAtom);
	const [maxZoomInExponent, setMaxZoomInExponent] = (0, jotai.useAtom)(maxZoomInExponentAtom);
	const [webtoonMaxZoomOutExponent, setWebtoonMaxZoomOutExponent] = (0, jotai.useAtom)(webtoonMaxZoomOutExponentAtom);
	const [webtoonMaxZoomInExponent, setWebtoonMaxZoomInExponent] = (0, jotai.useAtom)(webtoonMaxZoomInExponentAtom);
	const [singlePageCount, setSinglePageCount] = (0, jotai.useAtom)(singlePageCountAtom);
	const [backgroundColor, setBackgroundColor] = (0, jotai.useAtom)(backgroundColorAtom);
	const [pageDirection, setPageDirection] = (0, jotai.useAtom)(pageDirectionAtom);
	const [isFullscreenPreferred, setIsFullscreenPreferred] = (0, jotai.useAtom)(isFullscreenPreferredSettingsAtom);
	const [webtoonMode, setWebtoonMode] = (0, jotai.useAtom)(webtoonModeAtom);
	const [webtoonScrollSpeed, setWebtoonScrollSpeed] = (0, jotai.useAtom)(webtoonScrollSpeedAtom);
	const [webtoonAutoScroll, setWebtoonAutoScroll] = (0, jotai.useAtom)(webtoonAutoScrollAtom);
	const [webtoonFriction, setWebtoonFriction] = (0, jotai.useAtom)(webtoonFrictionAtom);
	const [webtoonWidth, setWebtoonWidth] = (0, jotai.useAtom)(webtoonWidthAtom);
	const zoomOutExponentInputId = (0, react.useId)();
	const zoomInExponentInputId = (0, react.useId)();
	const singlePageCountInputId = (0, react.useId)();
	const colorInputId = (0, react.useId)();
	const pageDirectionInputId = (0, react.useId)();
	const fullscreenInputId = (0, react.useId)();
	const webtoonSpeedInputId = (0, react.useId)();
	const webtoonAutoScrollInputId = (0, react.useId)();
	const webtoonFrictionInputId = (0, react.useId)();
	const webtoonWidthInputId = (0, react.useId)();
	const webtoonZoomOutExponentInputId = (0, react.useId)();
	const webtoonZoomInExponentInputId = (0, react.useId)();
	const strings = (0, jotai.useAtomValue)(i18nAtom);
	const [isResetConfirming, setResetConfirming] = (0, react.useState)(false);
	const maxZoomOut = formatMultiplier(maxZoomOutExponent);
	const maxZoomIn = formatMultiplier(maxZoomInExponent);
	const webtoonMaxZoomOut = formatMultiplier(webtoonMaxZoomOutExponent);
	const webtoonMaxZoomIn = formatMultiplier(webtoonMaxZoomInExponent);
	function tryReset() {
		if (!isResetConfirming) {
			setResetConfirming(true);
			return;
		}
		setMaxZoomInExponent(jotai_utils.RESET);
		setMaxZoomOutExponent(jotai_utils.RESET);
		setWebtoonMaxZoomInExponent(jotai_utils.RESET);
		setWebtoonMaxZoomOutExponent(jotai_utils.RESET);
		setSinglePageCount(jotai_utils.RESET);
		setBackgroundColor(jotai_utils.RESET);
		setPageDirection(jotai_utils.RESET);
		setIsFullscreenPreferred(jotai_utils.RESET);
		setWebtoonMode(jotai_utils.RESET);
		setWebtoonScrollSpeed(jotai_utils.RESET);
		setWebtoonAutoScroll(jotai_utils.RESET);
		setWebtoonFriction(jotai_utils.RESET);
		setWebtoonWidth(jotai_utils.RESET);
		setResetConfirming(false);
	}
	return  (0, react_jsx_runtime.jsxs)(ConfigSheet, { children: [
		 (0, react_jsx_runtime.jsxs)(ModeSwitcher, { children: [
			 (0, react_jsx_runtime.jsx)(ModeButton, {
				active: !webtoonMode,
				onClick: () => setWebtoonMode(false),
				children: "페이지 모드"
			}),
			 (0, react_jsx_runtime.jsx)(ModeButton, {
				active: webtoonMode,
				onClick: () => setWebtoonMode(true),
				children: "스크롤 모드"
			})
		] }),
		!webtoonMode &&  (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsxs)(ConfigLabel, {
				htmlFor: zoomOutExponentInputId,
				children: [
					strings.maxZoomOut,
					": ",
					maxZoomOut
				]
			}),  (0, react_jsx_runtime.jsx)("input", {
				type: "number",
				min: 0,
				step: .1,
				id: zoomOutExponentInputId,
				value: maxZoomOutExponent,
				onChange: (event) => {
					setMaxZoomOutExponent(event.currentTarget.valueAsNumber || 0);
				}
			})] }),
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsxs)(ConfigLabel, {
				htmlFor: zoomInExponentInputId,
				children: [
					strings.maxZoomIn,
					": ",
					maxZoomIn
				]
			}),  (0, react_jsx_runtime.jsx)("input", {
				type: "number",
				min: 0,
				step: .1,
				id: zoomInExponentInputId,
				value: maxZoomInExponent,
				onChange: (event) => {
					setMaxZoomInExponent(event.currentTarget.valueAsNumber || 0);
				}
			})] }),
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsx)(ConfigLabel, {
				htmlFor: singlePageCountInputId,
				children: strings.singlePageCount
			}),  (0, react_jsx_runtime.jsx)("input", {
				type: "number",
				min: 0,
				step: 1,
				id: singlePageCountInputId,
				value: singlePageCount,
				onChange: (event) => {
					setSinglePageCount(event.currentTarget.valueAsNumber || 0);
				}
			})] }),
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsx)("p", { children: strings.leftToRight }),  (0, react_jsx_runtime.jsxs)(Toggle, { children: [ (0, react_jsx_runtime.jsx)(HiddenInput, {
				type: "checkbox",
				id: pageDirectionInputId,
				checked: pageDirection === "leftToRight",
				onChange: (event) => {
					setPageDirection(event.currentTarget.checked ? "leftToRight" : "rightToLeft");
				}
			}),  (0, react_jsx_runtime.jsx)("label", {
				htmlFor: pageDirectionInputId,
				children: strings.leftToRight
			})] })] })
		] }),
		webtoonMode &&  (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsxs)(ConfigLabel, {
				htmlFor: webtoonZoomOutExponentInputId,
				children: [
					strings.maxZoomOut,
					": ",
					webtoonMaxZoomOut
				]
			}),  (0, react_jsx_runtime.jsx)("input", {
				type: "number",
				min: 0,
				step: .1,
				id: webtoonZoomOutExponentInputId,
				value: webtoonMaxZoomOutExponent,
				onChange: (event) => {
					setWebtoonMaxZoomOutExponent(event.currentTarget.valueAsNumber || 0);
				}
			})] }),
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsxs)(ConfigLabel, {
				htmlFor: webtoonZoomInExponentInputId,
				children: [
					strings.maxZoomIn,
					": ",
					webtoonMaxZoomIn
				]
			}),  (0, react_jsx_runtime.jsx)("input", {
				type: "number",
				min: 0,
				step: .1,
				id: webtoonZoomInExponentInputId,
				value: webtoonMaxZoomInExponent,
				onChange: (event) => {
					setWebtoonMaxZoomInExponent(event.currentTarget.valueAsNumber || 0);
				}
			})] }),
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
			})] }),
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsx)("p", { children: strings.webtoonAutoScroll }),  (0, react_jsx_runtime.jsxs)(Toggle, { children: [ (0, react_jsx_runtime.jsx)(HiddenInput, {
				type: "checkbox",
				id: webtoonAutoScrollInputId,
				checked: webtoonAutoScroll,
				onChange: (event) => {
					setWebtoonAutoScroll(event.currentTarget.checked);
				}
			}),  (0, react_jsx_runtime.jsx)("label", {
				htmlFor: webtoonAutoScrollInputId,
				children: "활성화"
			})] })] }),
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsxs)(ConfigLabel, {
				htmlFor: webtoonWidthInputId,
				children: [
					strings.webtoonWidth,
					": ",
					webtoonWidth,
					"%"
				]
			}),  (0, react_jsx_runtime.jsx)("input", {
				type: "range",
				min: 30,
				max: 200,
				step: 10,
				id: webtoonWidthInputId,
				value: webtoonWidth,
				onChange: (event) => {
					setWebtoonWidth(event.currentTarget.valueAsNumber || 100);
				}
			})] }),
			 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsxs)(ConfigLabel, {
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
		] }),
		 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsx)(ConfigLabel, {
			htmlFor: colorInputId,
			children: strings.backgroundColor
		}),  (0, react_jsx_runtime.jsx)(ColorInput, {
			type: "color",
			id: colorInputId,
			value: backgroundColor,
			onChange: (event) => {
				setBackgroundColor(event.currentTarget.value);
			}
		})] }),
		 (0, react_jsx_runtime.jsxs)(ConfigRow, { children: [ (0, react_jsx_runtime.jsx)("p", { children: strings.useFullScreen }),  (0, react_jsx_runtime.jsxs)(Toggle, { children: [ (0, react_jsx_runtime.jsx)(HiddenInput, {
			type: "checkbox",
			id: fullscreenInputId,
			checked: isFullscreenPreferred,
			onChange: (event) => {
				setIsFullscreenPreferred(event.currentTarget.checked);
			}
		}),  (0, react_jsx_runtime.jsx)("label", {
			htmlFor: fullscreenInputId,
			children: strings.useFullScreen
		})] })] }),
		 (0, react_jsx_runtime.jsx)(ResetButton, {
			onClick: tryReset,
			children: isResetConfirming ? strings.doYouReallyWantToReset : strings.reset
		})
	] });
}
function formatMultiplier(maxZoomOutExponent) {
	return Math.sqrt(2) ** maxZoomOutExponent === Infinity ? "∞" : `${(Math.sqrt(2) ** maxZoomOutExponent).toPrecision(2)}x`;
}
const ConfigLabel = styled("label", { margin: 0 });
const ResetButton = styled("button", {
	padding: "0.2em 0.5em",
	background: "none",
	border: "red 1px solid",
	borderRadius: "0.2em",
	color: "red",
	cursor: "pointer",
	transition: "0.3s",
	"&:hover": { background: "#ffe0e0" }
});
const ColorInput = styled("input", { height: "1.5em" });
const ConfigRow = styled("div", {
	display: "flex",
	alignItems: "center",
	justifyContent: "space-between",
	gap: "10%",
	"&& > *": {
		fontSize: "1em",
		fontWeight: "medium",
		minWidth: 0
	},
	"& > input": {
		appearance: "meter",
		border: "gray 1px solid",
		borderRadius: "0.2em",
		textAlign: "center"
	},
	":first-child": { flex: "2 1 0" },
	":nth-child(2)": { flex: "1 1 0" }
});
const HiddenInput = styled("input", {
	opacity: 0,
	width: 0,
	height: 0
});
const Toggle = styled("span", {
	"--width": "60px",
	"label": {
		position: "relative",
		display: "inline-flex",
		margin: 0,
		width: "var(--width)",
		height: "calc(var(--width) / 2)",
		borderRadius: "calc(var(--width) / 2)",
		cursor: "pointer",
		textIndent: "-9999px",
		background: "grey"
	},
	"label:after": {
		position: "absolute",
		top: "calc(var(--width) * 0.025)",
		left: "calc(var(--width) * 0.025)",
		width: "calc(var(--width) * 0.45)",
		height: "calc(var(--width) * 0.45)",
		borderRadius: "calc(var(--width) * 0.45)",
		content: "",
		background: "#fff",
		transition: "0.3s"
	},
	"input:checked + label": { background: "#bada55" },
	"input:checked + label:after": {
		left: "calc(var(--width) * 0.975)",
		transform: "translateX(-100%)"
	},
	"label:active:after": { width: "calc(var(--width) * 0.65)" }
});
const ConfigSheet = styled("div", {
	display: "flex",
	flexFlow: "column nowrap",
	alignItems: "stretch",
	gap: "0.8em"
});
const DialogWrapper = styled("div", {
	position: "relative",
	maxWidth: "90vw",
	maxHeight: "90vh",
	display: "flex",
	flexDirection: "column"
});
const CloseButton = styled("button", {
	position: "absolute",
	top: "-1.2em",
	right: "-1.2em",
	width: "2.4em",
	height: "2.4em",
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
	background: "white",
	border: "2px solid #334155",
	borderRadius: "50%",
	color: "#334155",
	fontSize: "1.2em",
	fontWeight: "bold",
	cursor: "pointer",
	transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
	zIndex: 10000001,
	boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
	"&:hover": {
		background: "#ef4444",
		color: "white",
		borderColor: "#ef4444",
		transform: "rotate(90deg) scale(1.1)"
	},
	"&:active": {
		transform: "rotate(90deg) scale(0.95)"
	}
});
function ViewerDialog({ onClose }) {
	const [isOpen, setIsOpen] = (0, react.useState)(false);
	
	(0, react.useEffect)(() => {
		setIsOpen(true);
	}, []);

	const handleClose = async () => {
		setIsOpen(false);
		await timeout(200);
		onClose?.();
	};

	return  (0, react_jsx_runtime.jsx)(Backdrop, {
		isOpen,
		onClick: (e) => { if (e.target === e.currentTarget) handleClose(); },
		children: (0, react_jsx_runtime.jsxs)(DialogWrapper, {
			children: [
				(0, react_jsx_runtime.jsx)(CloseButton, { 
					onClick: (e) => { e.stopPropagation(); handleClose(); }, 
					children: "×" 
				}),
				(0, react_jsx_runtime.jsx)(Dialog, {
					children: (0, react_jsx_runtime.jsx)(SettingsTab, {})
				})
			]
		})
	});
}
const LeftBottomFloat = styled("div", {
	position: "absolute",
	bottom: "1%",
	left: "1%",
	display: "flex",
	flexFlow: "column"
});
const MenuActions = styled("div", {
	display: "flex",
	flexFlow: "column nowrap",
	alignItems: "center",
	gap: "16px"
});
function LeftBottomControl() {
	const downloadAndSave = (0, jotai.useSetAtom)(downloadAndSaveAtom);
	const [isOpen, setIsOpen] = (0, react.useState)(false);
	const scrollable = (0, jotai.useAtomValue)(scrollElementAtom);
	const closeDialog = () => {
		setIsOpen(false);
		scrollable?.focus();
	};
	if (isAndroid) return null;
	return  (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [ (0, react_jsx_runtime.jsx)(LeftBottomFloat, { children:  (0, react_jsx_runtime.jsxs)(MenuActions, { children: [ (0, react_jsx_runtime.jsx)(SettingsButton, { onClick: () => setIsOpen((value) => !value) }),  (0, react_jsx_runtime.jsx)(DownloadButton, { onClick: () => downloadAndSave() })] }) }), isOpen &&  (0, react_jsx_runtime.jsx)(ViewerDialog, { onClose: closeDialog })] });
}

const MobileBottomBar = styled("div", {
	position: "absolute",
	bottom: "20px",
	left: "50%",
	transform: "translateX(-50%)",
	width: "90%",
	maxWidth: "500px",
	height: "70px",
	background: "rgba(15, 15, 15, 0.8)",
	backdropFilter: "blur(20px)",
	border: "1px solid rgba(255, 255, 255, 0.1)",
	borderRadius: "20px",
	display: "flex",
	alignItems: "center",
	justifyContent: "space-evenly",
	padding: "0 10px",
	boxShadow: "0 8px 32px 0 rgba(0, 0, 0, 0.37)",
	zIndex: 10000000,
	transition: "all 0.4s cubic-bezier(0.4, 0, 0.2, 1)",
	opacity: 0,
	pointerEvents: "none",
	marginBottom: "-100px",
	variants: {
		isOpen: {
			true: {
				opacity: 1,
				pointerEvents: "auto",
				marginBottom: "0px"
			}
		}
	}
});

const MobileActionBtn = styled("button", {
	background: "rgba(255, 255, 255, 0.05)",
	border: "1px solid rgba(255, 255, 255, 0.1)",
	borderRadius: "14px",
	color: "#E2E8F0",
	width: "48px",
	height: "48px",
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
	cursor: "pointer",
	"& svg": { width: "24px", height: "24px", color: "white", opacity: 0.8 },
	"&:active": { transform: "scale(0.9)" },
	variants: {
		active: {
			true: { background: "rgba(59, 130, 246, 0.4)", borderColor: "#60A5FA" }
		}
	}
});

const CloseIcon = (props) => (0, react_jsx_runtime.jsx)(SharpSvg, {
	viewBox: "0 0 24 24",
	fill: "none",
	stroke: "currentColor",
	strokeWidth: 2,
	strokeLinecap: "round",
	strokeLinejoin: "round",
	...props,
	children: (0, react_jsx_runtime.jsx)("path", { d: "M18 6L6 18M6 6l12 12" })
});
const SettingsIcon = (props) => (0, react_jsx_runtime.jsx)(SharpSvg, {
	viewBox: "0 0 24 24",
	fill: "none",
	stroke: "currentColor",
	strokeWidth: 2,
	strokeLinecap: "round",
	strokeLinejoin: "round",
	...props,
	children: (0, react_jsx_runtime.jsx)("path", { d: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" })
});
const DownloadIcon = (props) => (0, react_jsx_runtime.jsx)(SharpSvg, {
	viewBox: "0 0 24 24",
	fill: "none",
	stroke: "currentColor",
	strokeWidth: 2,
	strokeLinecap: "round",
	strokeLinejoin: "round",
	...props,
	children: (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		(0, react_jsx_runtime.jsx)("path", { d: "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" }),
		(0, react_jsx_runtime.jsx)("polyline", { points: "7 10 12 15 17 10" }),
		(0, react_jsx_runtime.jsx)("line", { x1: 12, y1: 15, x2: 12, y2: 3 })
	] })
});
function MobileOverlay() {
	const [isOpen] = (0, jotai.useAtom)(isMobileMenuOpenAtom);
	const [singlePage, setSinglePage] = (0, jotai.useAtom)(mobileSinglePageAtom);
	const webtoonMode = (0, jotai.useAtomValue)(webtoonModeAtom);
	const toggleAutoScroll = (0, jotai.useSetAtom)(toggleAutoScrollAtom);
	const autoScroll = (0, jotai.useAtomValue)(webtoonAutoScrollAtom);
	const downloadAndSave = (0, jotai.useSetAtom)(downloadAndSaveAtom);
	const toggleImmersive = (0, jotai.useSetAtom)(toggleImmersiveAtom);
	const [isSettingsOpen, setIsSettingsOpen] = (0, react.useState)(false);

	if (!isAndroid) return null;

	return (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, {
		children: [
			(0, react_jsx_runtime.jsxs)(MobileBottomBar, {
				isOpen,
				children: [
					(0, react_jsx_runtime.jsx)(MobileActionBtn, {
						onClick: (e) => { e.stopPropagation(); toggleImmersive(false); },
						children: (0, react_jsx_runtime.jsx)(CloseIcon, {})
					}),
					(0, react_jsx_runtime.jsx)(MobileActionBtn, {
						onClick: (e) => { e.stopPropagation(); setIsSettingsOpen(true); },
						children: (0, react_jsx_runtime.jsx)(SettingsIcon, {})
					}),
					(0, react_jsx_runtime.jsx)(MobileActionBtn, {
						onClick: (e) => { e.stopPropagation(); downloadAndSave(); },
						children: (0, react_jsx_runtime.jsx)(DownloadIcon, {})
					}),
					!webtoonMode && (0, react_jsx_runtime.jsx)(MobileActionBtn, {
						active: singlePage,
						onClick: (e) => { e.stopPropagation(); setSinglePage(!singlePage); },
						children: (0, react_jsx_runtime.jsx)("span", { 
							style: { fontSize: "14px", fontWeight: "bold" }, 
							children: singlePage ? "1P" : "2P" 
						})
					}),
					webtoonMode && (0, react_jsx_runtime.jsx)(MobileActionBtn, {
						active: autoScroll,
						onClick: (e) => { e.stopPropagation(); toggleAutoScroll(); },
						children: (0, react_jsx_runtime.jsx)("span", { 
							style: { fontSize: "12px", fontWeight: "bold" }, 
							children: "AUTO" 
						})
					})
				]
			}),
			isSettingsOpen && (0, react_jsx_runtime.jsx)(ViewerDialog, { 
				onClose: () => setIsSettingsOpen(false) 
			})
		]
	});
}

const SpinnerContainer = styled("div", {
	position: "absolute",
	left: "0",
	top: "0",
	right: "0",
	bottom: "0",
	margin: "auto",
	display: "flex",
	justifyContent: "center",
	alignItems: "center",
	div: {
		display: "inline-block",
		width: "16px",
		margin: "0 4px",
		background: "#fff",
		animation: `${keyframes({
			"0%": {
				top: "8px",
				height: "64px"
			},
			"50%": {
				top: "24px",
				height: "32px"
			},
			"100%": {
				top: "24px",
				height: "32px"
			}
		})} 1.2s cubic-bezier(0, 0.5, 0.5, 1) infinite`
	},
	"div:nth-child(1)": { "animation-delay": "-0.24s" },
	"div:nth-child(2)": { "animation-delay": "-0.12s" },
	"div:nth-child(3)": { "animation-delay": "0" }
});
const Spinner = () =>  (0, react_jsx_runtime.jsxs)(SpinnerContainer, { children: [
	 (0, react_jsx_runtime.jsx)("div", {}),
	 (0, react_jsx_runtime.jsx)("div", {}),
	 (0, react_jsx_runtime.jsx)("div", {})
] });
const Overlay = styled("div", {
	position: "relative",
	maxWidth: "100%",
	height: "100vh",
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
	"@media print": { margin: 0 },
	variants: {
		fullWidth: { true: { width: "100%" } },
		webtoon: { true: { height: "auto", display: "flex", flexDirection: "column", alignItems: "center", margin: "0 auto", padding: 0, maxWidth: "none", width: "100%" } }
	}
});
const LinkColumn = styled("div", {
	display: "flex",
	flexFlow: "column nowrap",
	alignItems: "center",
	justifyContent: "center",
	cursor: "pointer",
	boxShadow: "1px 1px 3px",
	padding: "1rem 1.5rem",
	transition: "box-shadow 1s easeOutExpo",
	lineBreak: "anywhere",
	"&:hover": { boxShadow: "2px 2px 5px" },
	"&:active": { boxShadow: "0 0 2px" }
});
const Image$1 = styled("img", {
	position: "relative",
	height: "100%",
	maxWidth: "100%",
	objectFit: "contain",
	variants: {
		originalSize: { true: { maxHeight: "100%", height: "auto" } },
		webtoon: { true: { height: "auto", width: "var(--webtoon-width, 100%)", maxWidth: "100%", display: "block", objectFit: "contain" } }
	}
});
const Video = styled("video", {
	position: "relative",
	height: "100%",
	maxWidth: "100%",
	objectFit: "contain",
	variants: {
		originalSize: { true: { maxHeight: "100%", height: "auto" } },
		webtoon: { true: { height: "auto", width: "var(--webtoon-width, 100%)", maxWidth: "100%", display: "block", objectFit: "contain" } }
	}
});
function Page({
	atom,
	webtoon
}) {
	const { imageProps, videoProps, mediaKey, fullWidth, reloadAtom, shouldBeOriginalSize, divCss, state: pageState, setDiv } = (0, jotai.useAtomValue)(atom);
	const strings = (0, jotai.useAtomValue)(i18nAtom);
	const reload = (0, jotai.useSetAtom)(reloadAtom);
	const { status } = pageState;
	const reloadErrored = async (event) => {
		event.stopPropagation();
		await reload("error");
	};
	return  (0, react_jsx_runtime.jsxs)(Overlay, {
		ref: setDiv,
		css: divCss,
		fullWidth,
		webtoon,
		children: [
			status === "loading" &&  (0, react_jsx_runtime.jsx)(Spinner, {}),
			status === "error" &&  (0, react_jsx_runtime.jsxs)(LinkColumn, {
				onClick: reloadErrored,
				children: [
					 (0, react_jsx_runtime.jsx)(CircledX, {}),
					 (0, react_jsx_runtime.jsx)("p", { children: strings.failedToLoadImage }),
					 (0, react_jsx_runtime.jsx)("p", { children: pageState.urls?.join("\n") })
				]
			}),
			videoProps &&  (0, react_jsx_runtime.jsx)(Video, {
				originalSize: shouldBeOriginalSize,
				webtoon,
				...videoProps
			}, mediaKey),
			imageProps &&  (0, react_jsx_runtime.jsx)(Image$1, {
				originalSize: shouldBeOriginalSize,
				webtoon,
				...imageProps
			}, mediaKey)
		]
	});
}
function useHorizontalSwipe({ element, onPrevious, onNext }) {
	const [swipeRatio, setSwipeRatio] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		if (!element || !onPrevious && !onNext) return;
		let lastX = null;
		let lastRatio = 0;
		let startTouch = null;
		const addTouchIfClean = (event) => {
			const newTouch = event.touches[0];
			if (startTouch !== null || !newTouch) return;
			startTouch = {
				identifier: newTouch.identifier,
				x: newTouch.clientX,
				y: newTouch.clientY,
				scrollTop: element.scrollTop
			};
			lastX = newTouch.clientX;
		};
		const throttledSetSwipeRatio = throttle(setSwipeRatio, 1e3 / 60);
		const updateSwipeRatio = (event) => {
			const continuedTouch = [...event.changedTouches].find((touch) => touch.identifier === startTouch?.identifier);
			if (!continuedTouch || !startTouch || !lastX) return;
			if (element.scrollTop !== startTouch.scrollTop) {
				resetTouch();
				return;
			}
			const ratioDelta = (continuedTouch.clientX - lastX) / 200;
			lastRatio = Math.max(-1, Math.min(lastRatio + ratioDelta, 1));
			throttledSetSwipeRatio(lastRatio);
			lastX = continuedTouch.clientX;
			if (Math.abs(continuedTouch.clientX - startTouch.x) > Math.abs(continuedTouch.clientY - startTouch.y)) event.preventDefault();
		};
		const resetSwipeRatioIfReleased = (event) => {
			if ([...event.touches].find((touch) => touch.identifier === startTouch?.identifier)) return;
			if (Math.abs(lastRatio) < .7) {
				resetTouch();
				return;
			}
			if (lastRatio > 0) onPrevious?.();
			else onNext?.();
			resetTouch();
		};
		function resetTouch() {
			startTouch = null;
			lastX = null;
			lastRatio = 0;
			throttledSetSwipeRatio(0);
			throttledSetSwipeRatio.flush();
		}
		element.addEventListener("touchend", resetSwipeRatioIfReleased);
		element.addEventListener("touchcancel", resetSwipeRatioIfReleased);
		element.addEventListener("touchmove", updateSwipeRatio, { passive: false });
		element.addEventListener("touchstart", addTouchIfClean, { passive: true });
		return () => {
			element.removeEventListener("touchstart", addTouchIfClean);
			element.removeEventListener("touchmove", updateSwipeRatio);
			element.removeEventListener("touchcancel", resetSwipeRatioIfReleased);
			element.removeEventListener("touchend", resetSwipeRatioIfReleased);
		};
	}, [element]);
	return swipeRatio;
}
function useWebtoonEngine({ viewport, active }) {
	const speed = (0, jotai.useAtomValue)(webtoonScrollSpeedAtom);
	const friction = (0, jotai.useAtomValue)(webtoonFrictionAtom);
	const isAutoScrolling = (0, jotai.useAtomValue)(webtoonAutoScrollAtom);
	const bindings = (0, jotai.useAtomValue)(keyBindingsAtom);
	const velocityRef = (0, react.useRef)(0);
	const accumulatorRef = (0, react.useRef)(0);
	const rafIdRef = (0, react.useRef)(null);
	const keysPressedRef = (0, react.useRef)(new Set());
	const isTouchingRef = (0, react.useRef)(false);

	(0, react.useEffect)(() => {
		if (!active || !isAutoScrolling || !('wakeLock' in navigator)) return;

		let wakeLock = null;
		let isCancelled = false;

		const requestWakeLock = async () => {
			try {
				const lock = await navigator.wakeLock.request('screen');
				if (isCancelled) {
					lock.release().catch(() => {});
				} else {
					wakeLock = lock;
				}
			} catch (err) {
			}
		};

		const handleVisibilityChange = () => {
			if (document.visibilityState === 'visible' && !isCancelled) {
				requestWakeLock();
			}
		};

		requestWakeLock();
		document.addEventListener('visibilitychange', handleVisibilityChange);

		return () => {
			isCancelled = true;
			document.removeEventListener('visibilitychange', handleVisibilityChange);
			if (wakeLock !== null) {
				wakeLock.release().catch(() => {});
				wakeLock = null;
			}
		};
	}, [active, isAutoScrolling]);

	(0, react.useLayoutEffect)(() => {
		if (!viewport || !active) return;

		const handleWheel = (e) => {
			if (e.ctrlKey) return;
			if (isAutoScrolling && !isTouchingRef.current) {
				e.preventDefault();
				velocityRef.current += e.deltaY * 0.5;
			}
		};

		const handleTouchStart = () => { 
			isTouchingRef.current = true;
			velocityRef.current = 0; 
		};

		const handleTouchEnd = () => { 
			isTouchingRef.current = false; 
		};

		const handleKey = (e) => {
			if (isTyping(e)) return;
			const isNext = bindings.nextPage?.includes(e.code);
			const isPrev = bindings.previousPage?.includes(e.code);
			
			if (isNext || isPrev) {
				if (e.type === "keydown") {
					if (!e.repeat) {
						velocityRef.current += (isNext ? 15 : -15) * speed;
					}
					keysPressedRef.current.add(isNext ? "next" : "prev");
				} else {
					keysPressedRef.current.delete(isNext ? "next" : "prev");
				}
				e.preventDefault();
				e.stopPropagation();
			}
		};

		let lastTime = performance.now();
		
		const update = (time) => {
			const dt = Math.min((time - lastTime) / 1000, 0.05);
			lastTime = time;

			let targetVelocity = 0;
			if (keysPressedRef.current.has("next")) targetVelocity = 1200 * speed;
			else if (keysPressedRef.current.has("prev")) targetVelocity = -1200 * speed;
			else if (isAutoScrolling && !isTouchingRef.current) targetVelocity = 400 * speed;

			const lerpFactor = 1 - Math.pow(1 - 0.15, dt * 60);
			velocityRef.current += (targetVelocity - velocityRef.current) * lerpFactor;

			if ((!isAutoScrolling || isTouchingRef.current) && keysPressedRef.current.size === 0) {
				velocityRef.current *= Math.pow(friction, dt * 60);
			}

			if (Math.abs(velocityRef.current) > 0.1 && !isTouchingRef.current) {
				accumulatorRef.current += velocityRef.current * dt;
				const intDelta = Math.trunc(accumulatorRef.current);
				if (intDelta !== 0) {
					viewport.scrollBy(0, intDelta);
					accumulatorRef.current -= intDelta;
				}
			} else if (isTouchingRef.current) {
				velocityRef.current = 0;
				accumulatorRef.current = 0;
			}

			rafIdRef.current = requestAnimationFrame(update);
		};

		viewport.addEventListener("wheel", handleWheel, { passive: isAutoScrolling ? false : true });
		viewport.addEventListener("touchstart", handleTouchStart, { passive: true });
		viewport.addEventListener("touchend", handleTouchEnd, { passive: true });
		viewport.addEventListener("touchcancel", handleTouchEnd, { passive: true });
		window.addEventListener("keydown", handleKey, { capture: true });
		window.addEventListener("keyup", handleKey, { capture: true });
		rafIdRef.current = requestAnimationFrame(update);

		return () => {
			viewport.removeEventListener("wheel", handleWheel);
			viewport.removeEventListener("touchstart", handleTouchStart);
			viewport.removeEventListener("touchend", handleTouchEnd);
			viewport.removeEventListener("touchcancel", handleTouchEnd);
			window.removeEventListener("keydown", handleKey, { capture: true });
			window.removeEventListener("keyup", handleKey, { capture: true });
			cancelAnimationFrame(rafIdRef.current);
		};
	}, [viewport, active, speed, friction, isAutoScrolling, bindings]);
}
const sideButtonCss = {
	position: "absolute",
	top: 0,
	width: "10%",
	height: "100%",
	border: "none",
	backgroundColor: "transparent",
	zIndex: 20000000,
	"& > *": { transition: "transform 0.2s ease-in-out" },
	variants: { touchDevice: { true: { transition: "unset" } } }
};
const FlexCenter = styled("div", {
	display: "flex",
	justifyContent: "center",
	alignItems: "center",
	width: "100%",
	height: "100%"
});
const LeftSideHiddenButton = styled("button", {
	...sideButtonCss,
	left: 0,
	"&:not(:hover) > *": { transform: "translateX(-60%)" },
	"&:hover > *, &:focus > *, &:focus-visible > *": { transform: "translateX(-20%)" },
	variants: {
		touchDevice: { true: { transition: "unset" } },
		isMobile: {
			true: {
				height: "80px",
				width: "48px",
				top: "50%",
				transform: "translateY(-50%)",
				borderTopRightRadius: "30px",
				borderBottomRightRadius: "30px",
				borderTopLeftRadius: 0,
				borderBottomLeftRadius: 0,
				backgroundColor: "rgba(0, 0, 0, 0.4)",
				backdropFilter: "blur(4px)",
				boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
				"&:active": {
					backgroundColor: "rgba(0, 0, 0, 0.6)",
					transform: "translateY(-50%) scale(0.95)"
				},
				"& > *": { transform: "none !important" }
			}
		},
		disabled: {
			true: {
				opacity: "0.35 !important",
				filter: "grayscale(1) !important",
				pointerEvents: "none !important",
				cursor: "default !important"
			}
		}
	}
});
const RightSideHiddenButton = styled("button", {
	...sideButtonCss,
	right: 0,
	"&:not(:hover) > *": { transform: "translateX(60%)" },
	"&:hover > *, &:focus > *, &:focus-visible > *": { transform: "translateX(20%)" },
	variants: {
		touchDevice: { true: { transition: "unset" } },
		isMobile: {
			true: {
				height: "80px",
				width: "48px",
				top: "50%",
				transform: "translateY(-50%)",
				borderTopLeftRadius: "30px",
				borderBottomLeftRadius: "30px",
				borderTopRightRadius: 0,
				borderBottomRightRadius: 0,
				backgroundColor: "rgba(0, 0, 0, 0.4)",
				backdropFilter: "blur(4px)",
				boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
				"&:active": {
					backgroundColor: "rgba(0, 0, 0, 0.6)",
					transform: "translateY(-50%) scale(0.95)"
				},
				"& > *": { transform: "none !important" }
			}
		},
		disabled: {
			true: {
				opacity: "0.35 !important",
				filter: "grayscale(1) !important",
				pointerEvents: "none !important",
				cursor: "default !important"
			}
		}
	}
});
function SideSeriesButtons() {
	const { onNextSeries, onPreviousSeries, hasPreviousSeries, hasNextSeries } = (0, jotai.useAtomValue)(viewerOptionsAtom);
	const scrollElement = (0, jotai.useAtomValue)(scrollElementAtom);
	const prevDisabled = hasPreviousSeries === false || (
		typeof document !== "undefined" && 
		!document.querySelector(".vw-act[aria-label='이전화']") &&
		!document.getElementById("goPrevBtn")
	);
	const nextDisabled = hasNextSeries === false || (
		typeof document !== "undefined" && 
		!document.querySelector(".vw-act[aria-label='다음화']") &&
		!document.getElementById("goNextBtn")
	);
	const swipeRatio = useHorizontalSwipe({
		element: scrollElement,
		onPrevious: prevDisabled ? undefined : onPreviousSeries,
		onNext: nextDisabled ? undefined : onNextSeries
	});
	const isTouchDevice = navigator.maxTouchPoints > 0;
	const isMenuOpen = (0, jotai.useAtomValue)(isMobileMenuOpenAtom);
	function forwardWheelEvent(event) {
		scrollElement?.scrollBy({ top: event.deltaY });
	}
	const showOnAndroid = isAndroid && isMenuOpen;
	const showOnPC = !isAndroid;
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
const Pages = styled("div", {
	display: "flex",
	justifyContent: "center",
	alignItems: "center",
	flexFlow: "row-reverse wrap",
	overflowY: "auto",
	variants: { ltr: { true: { flexFlow: "row wrap" } } }
});
const CenterText = styled("p", {
	position: "absolute",
	top: "50%",
	left: "50%",
	transform: "translate(-50%, -50%)",
	fontSize: "2em"
});
function InnerViewer(props) {
	const { options, onInitialized, ...otherProps } = props;
	const isFullscreen = (0, jotai.useAtomValue)(viewerFullscreenAtom);
	const setViewerFullscreen = (0, jotai.useSetAtom)(viewerFullscreenAtom);
	const isFullscreenPreferred = (0, jotai.useAtomValue)(isFullscreenPreferredSettingsAtom);
	const backgroundColor = (0, jotai.useAtomValue)(backgroundColorAtom);
	const webtoonMode = (0, jotai.useAtomValue)(webtoonModeAtom);
	const webtoonWidth = (0, jotai.useAtomValue)(webtoonWidthAtom);
	const status = (0, jotai.useAtomValue)(viewerStatusAtom);
	const pageDirection = (0, jotai.useAtomValue)(pageDirectionAtom);
	const strings = (0, jotai.useAtomValue)(i18nAtom);
	const mode = (0, jotai.useAtomValue)(viewerModeAtom);
	const setScrollElement = (0, jotai.useSetAtom)(setScrollElementAtom);
	const setViewerOptions = (0, jotai.useSetAtom)(setViewerOptionsAtom);
	const pageAtoms = (0, jotai.useAtomValue)(pageAtomsAtom);
	(0, jotai.useAtomValue)(fullscreenSynchronizationAtom);

	const controller = (0, jotai.useAtomValue)(controllerAtom);
	const containerRef = (0, react.useRef)(null);
	const setViewerElement = (0, jotai.useSetAtom)(setViewerElementAtom);
	const scrollable = (0, jotai.useAtomValue)(scrollElementAtom);
	useWebtoonEngine({ viewport: scrollable, active: webtoonMode });
	const handleRef = (el) => {
		containerRef.current = el;
		setViewerElement(el);
	};
	(0, react.useEffect)(() => {
		const rootEl = containerRef.current?.parentElement;
		if (rootEl) {
			if (mode === "window") {
				rootEl.style.width = "100%";
				rootEl.style.height = "100%";
			} else {
				rootEl.style.width = "0";
				rootEl.style.height = "0";
			}
		}
	}, [mode]);
	(0, react.useEffect)(() => {
		if (controller) onInitialized?.(controller);
	}, [controller, onInitialized]);
	(0, react.useEffect)(() => {
		document.body.classList.toggle("vcv-webtoon-active", webtoonMode);
	}, [webtoonMode]);
	(0, react.useEffect)(() => {
		setViewerOptions(options);
	}, [options]);

	(0, react.useEffect)(() => {
		if (isFullscreen || mode !== "window" || !isFullscreenPreferred) return;
		const restoreFullscreen = async () => {
			await setViewerFullscreen(true);
		};
		window.addEventListener("mousedown", restoreFullscreen, { capture: true, once: true });
		window.addEventListener("keydown", restoreFullscreen, { capture: true, once: true });
		window.addEventListener("wheel", restoreFullscreen, { capture: true, once: true });
		return () => {
			window.removeEventListener("mousedown", restoreFullscreen, { capture: true });
			window.removeEventListener("keydown", restoreFullscreen, { capture: true });
			window.removeEventListener("wheel", restoreFullscreen, { capture: true });
		};
	}, [isFullscreen, mode, isFullscreenPreferred, setViewerFullscreen]);
	return  (0, react_jsx_runtime.jsxs)(Container$1, {
		ref: handleRef,
		css: { backgroundColor },
		immersive: mode === "window",
		children: [
			 (0, react_jsx_runtime.jsx)(OverlayScroller, {
				tabIndex: 0,
				ref: setScrollElement,
				fullscreen: isFullscreen,
				webtoon: webtoonMode,
				onClick: (0, jotai.useSetAtom)(navigateAtom),
				onMouseDown: (0, jotai.useSetAtom)(blockSelectionAtom),
				onScroll: (0, jotai.useSetAtom)(synchronizeScrollAtom),
				style: {
					...otherProps.style,
					"--webtoon-width": `${webtoonWidth}%`
				},
				...otherProps,
				children:  (0, react_jsx_runtime.jsx)(Pages, {
					ltr: pageDirection === "leftToRight" || webtoonMode,
					children: pageAtoms.map((atom) =>  (0, react_jsx_runtime.jsx)(Page, {
						atom,
						webtoon: webtoonMode
					}, `${atom}`))
				})
			}),
			status === "loading" &&  (0, react_jsx_runtime.jsx)(CenterText, { children: strings.loading }),
			status === "error" &&  (0, react_jsx_runtime.jsx)(CenterText, { children: strings.errorIsOccurred }),
			status === "complete" &&  (0, react_jsx_runtime.jsx)(LeftBottomControl, {}),
			isAndroid && (0, react_jsx_runtime.jsx)(MobileOverlay, {}),
			 (0, react_jsx_runtime.jsx)(SideSeriesButtons, {}),
			 !isAndroid && (0, react_jsx_runtime.jsx)(FullscreenButton, { onClick: (0, jotai.useSetAtom)(toggleImmersiveAtom) }),
			 (0, react_jsx_runtime.jsx)(react_toastify.ToastContainer, {})
		]
	});
}
function initialize(options) {
	const store = (0, jotai.createStore)();
	const root = (0, react_dom_client.createRoot)(getDefaultRoot());
	store.set(rootAtom, root);
	return new Promise((resolve) => root.render( (0, react_jsx_runtime.jsx)(jotai.Provider, {
		store,
		children:  (0, react_jsx_runtime.jsx)(InnerViewer, {
			options,
			onInitialized: resolve
		})
	})));
}
const Viewer = (0, react.forwardRef)(({ options, onInitialized }) => {
	return  (0, react_jsx_runtime.jsx)(jotai.Provider, {
		store: (0, react.useMemo)(jotai.createStore, []),
		children:  (0, react_jsx_runtime.jsx)(InnerViewer, {
			options,
			onInitialized
		})
	});
});
function getDefaultRoot() {
	const div = document.createElement("div");
	div.setAttribute("style", "width: 0; height: 0; z-index: 9999999; position: fixed;");
	document.body.prepend(div);
	return div;
}
exports.Viewer = Viewer;
exports.download = download;
exports.initialize = initialize;
Object.defineProperty(exports, 'utils', {
  enumerable: true,
  get: function () {
    return utils_exports;
  }
});