// ==UserScript==
// @name           토끼 뷰어
// @name:ko        토끼 뷰어
// @name:en        toki viewer
// @description    i,j,k 키를 눌러보세요
// @description:ko i,j,k 키를 눌러보세요
// @description:en press i to open
// @version        260624232510
// @include        *://sbxh*.com/*
// @include        *://toki*.com/*
// @author         nanikit & gemini
// @license        MIT
// @connect        *
// @grant          GM.addValueChangeListener
// @grant          GM.getResourceText
// @grant          GM.getValue
// @grant          GM.removeValueChangeListener
// @grant          GM.setValue
// @grant          GM.xmlHttpRequest
// @grant          unsafeWindow
// @require        https://cdn.jsdelivr.net/npm/requirejs@2.3.6/require.js
// @resource       link:@headlessui/react       https://cdn.jsdelivr.net/npm/@headlessui/react@2.2.1/dist/headlessui.prod.cjs
// @resource       link:@stitches/react         https://cdn.jsdelivr.net/npm/@stitches/react@1.3.1-1/dist/index.cjs
// @resource       link:clsx                    https://cdn.jsdelivr.net/npm/clsx@2.1.1/dist/clsx.js
// @resource       link:fflate                  https://cdn.jsdelivr.net/npm/fflate@0.8.2/lib/browser.cjs
// @resource       link:jotai                   https://cdn.jsdelivr.net/npm/jotai@2.10.0/index.js
// @resource       link:jotai-cache             https://cdn.jsdelivr.net/npm/jotai-cache@0.5.0/dist/cjs/atomWithCache.js
// @resource       link:jotai/react             https://cdn.jsdelivr.net/npm/jotai@2.10.0/react.js
// @resource       link:jotai/react/utils       https://cdn.jsdelivr.net/npm/jotai@2.10.0/react/utils.js
// @resource       link:jotai/utils             https://cdn.jsdelivr.net/npm/jotai@2.10.0/utils.js
// @resource       link:jotai/vanilla           https://cdn.jsdelivr.net/npm/jotai@2.10.0/vanilla.js
// @resource       link:jotai/vanilla/utils     https://cdn.jsdelivr.net/npm/jotai@2.10.0/vanilla/utils.js
// @resource       link:overlayscrollbars       https://cdn.jsdelivr.net/npm/overlayscrollbars@2.10.0/overlayscrollbars.cjs
// @resource       link:overlayscrollbars-react https://cdn.jsdelivr.net/npm/overlayscrollbars-react@0.5.6/overlayscrollbars-react.cjs.js
// @resource       link:react                   https://cdn.jsdelivr.net/npm/react@19.0.0/cjs/react.production.js
// @resource       link:react-dom               https://cdn.jsdelivr.net/npm/react-dom@19.0.0/cjs/react-dom.production.js
// @resource       link:react-dom/client        https://cdn.jsdelivr.net/npm/react-dom@19.0.0/cjs/react-dom-client.production.js
// @resource       link:react-toastify          https://cdn.jsdelivr.net/npm/react-toastify@10.0.5/dist/react-toastify.js
// @resource       link:react/jsx-runtime       https://cdn.jsdelivr.net/npm/react@19.0.0/cjs/react-jsx-runtime.production.js
// @resource       link:scheduler               https://cdn.jsdelivr.net/npm/scheduler@0.23.2/cjs/scheduler.production.min.js
// @resource       link:vcv-inject-node-env     data:,unsafeWindow.process=%7Benv:%7BNODE_ENV:%22production%22%7D%7D
// @resource       link:vim_comic_viewer        https://gist.githubusercontent.com/sibal391/34fdab93ae6e4957e802444baaeab8bf/raw/vim_comic_viewer_desktop.js
// @resource       overlayscrollbars-css        https://cdn.jsdelivr.net/npm/overlayscrollbars@2.10.0/styles/overlayscrollbars.min.css
// @resource       react-toastify-css           https://cdn.jsdelivr.net/npm/react-toastify@10.0.5/dist/ReactToastify.css
// ==/UserScript==
"use strict";

define("main", (require, exports, module) => {
	const vim_comic_viewer = require("vim_comic_viewer");
	const initialPath = location.pathname;
	let lastExtractedPath = location.pathname;
	let lastExtractedUrls = [];

	const isWebtoonPath = (path) => /^\/(manhwa|webtoon)\/[\w-]+\/[\w-]+/.test(path);

	function createImage(src, props = {}) {
		const image = new Image();
		Object.assign(image, props);
		image.src = src;
		return image;
	}

	function createQueueSource(urls, maxConcurrency = 3) {
		const queue = [];
		let activeCount = 0;

		const runQueue = () => {
			while (activeCount < maxConcurrency && queue.length > 0) {
				const item = queue.shift();
				activeCount++;

				const img = new Image();
				img.onload = () => {
					activeCount--;
					item.resolve(img);
					runQueue();
				};
				img.onerror = () => {
					activeCount--;
					item.reject(new Error(`Failed to load image: ${item.url}`));
					runQueue();
				};
				img.src = item.url;
			}
		};

		return urls.map((url) => {
			let promise = null;
			return ({ cause } = {}) => {
				if (cause === "error") {
					promise = null;
					return promise = new Promise((resolve, reject) => {
						queue.unshift({ url, resolve, reject });
						runQueue();
					});
				}
				if (!promise) {
					promise = new Promise((resolve, reject) => {
						queue.push({ url, resolve, reject });
						runQueue();
					});
				}
				return promise;
			};
		});
	}

	function onNavigate(callback, onStart, onError) {
		const safeCallback = () => setTimeout(callback, 0);
		const { navigation } = window;
		if (typeof navigation !== "undefined") {
			const handleNavigate = (e) => {
				try {
					const destUrl = new URL(e.destination.url);
					if (destUrl.pathname !== location.pathname) {
						onStart(destUrl.pathname);
					}
				} catch (err) {
					onStart();
				}
			};
			if (onStart) navigation.addEventListener("navigate", handleNavigate);
			navigation.addEventListener("navigatesuccess", safeCallback);
			if (onError) navigation.addEventListener("navigateerror", onError);
			return () => {
				if (onStart) navigation.removeEventListener("navigate", handleNavigate);
				navigation.removeEventListener("navigatesuccess", safeCallback);
				if (onError) navigation.removeEventListener("navigateerror", onError);
			};
		}
		return hookHistoryApi(safeCallback);
	}

	function hookHistoryApi(callback) {
		const originalPushState = history.pushState;
		history.pushState = function(...args) {
			originalPushState.apply(history, args);
			callback();
		};
		const originalReplaceState = history.replaceState;
		history.replaceState = function(...args) {
			originalReplaceState.apply(history, args);
			callback();
		};
		window.addEventListener("popstate", callback);
		return () => {
			history.pushState = originalPushState;
			history.replaceState = originalReplaceState;
			window.removeEventListener("popstate", callback);
		};
	}



	async function tryHookNtk() {
		if (location.href.includes("newtoki")) {
			await hookNtk();
			return;
		}
		for (let i = 0; i < 50; i++) {
			const title = document.querySelector("title");
			if (title?.textContent.includes("뉴토끼")) {
				await hookNtk();
				return;
			}
			await vim_comic_viewer.utils.timeout(100);
		}
	}

	async function hookNtk() {
		let viewer = null;
		let lastPath = "";

		const showLoading = (destPath) => {
			if (destPath && typeof destPath === "string" && !isWebtoonPath(destPath)) return;
			if (viewer) viewer.setOptions({ source: () => new Promise(() => {}) }).catch(() => {});
		};
		const restoreSource = () => {
			if (viewer) viewer.setOptions({ source: getSourceFunction() }).catch(() => {});
		};

		const ntkOptions = {
			onPreviousSeries: () => {
				showLoading();
				document.querySelector(".vw-act[aria-label='이전화']")?.click?.();
			},
			onNextSeries: () => {
				showLoading();
				document.querySelector(".vw-act[aria-label='다음화']")?.click?.();
			}
		};

		window.addEventListener("keydown", (event) => {
			if (event.ctrlKey || event.shiftKey || event.altKey || vim_comic_viewer.utils.isTyping(event)) return;
			
			if (event.key === "ArrowLeft") {
				event.preventDefault();
				event.stopImmediatePropagation();
				ntkOptions.onPreviousSeries();
			} else if (event.key === "ArrowRight") {
				event.preventDefault();
				event.stopImmediatePropagation();
				ntkOptions.onNextSeries();
			}
		}, { capture: true });

		const restoreImmersive = async (event) => {
			if (event && event.cancelable) {
				event.preventDefault();
				event.stopPropagation();
			}
			if (viewer && !document.fullscreenElement) {
				try {
					await viewer.setImmersive(true);
				} catch (error) {
					console.error("Failed to restore immersive mode:", error);
				}
			}
			window.removeEventListener("mousedown", restoreImmersive, { capture: true });
			window.removeEventListener("keydown", restoreImmersive, { capture: true });
		};

		async function refresh() {
			const currentPath = location.pathname;
			if (lastPath === currentPath) return;
			if (!isWebtoonPath(currentPath)) return;

			lastPath = currentPath;
			const isFullscreenBefore = !!document.fullscreenElement;

			if (!viewer) {
				viewer = await createNtkViewer(ntkOptions);
			} else {
				restoreViewerElement(viewer);
				await viewer.setOptions({
					source: getSourceFunction(),
					...ntkOptions
				});
				
				setTimeout(() => {
					const container = viewer.container?.querySelector("div[data-overlayscrollbars-viewport]");
					if (container) {
						container.scrollTo({ top: 0, behavior: "instant" });
						container.focus();
					}
				}, 50);

				const wasImmersiveBefore = isFullscreenBefore || viewer.viewerMode === "window" || viewer.viewerMode === "fullscreen";
				if (wasImmersiveBefore) {
					viewer.setImmersive(true).catch(() => {
						window.addEventListener("mousedown", restoreImmersive, { capture: true, once: true });
						window.addEventListener("keydown", restoreImmersive, { capture: true, once: true });
					});
				}
			}
		}

		await refresh();
		
		onNavigate(() => {
			setTimeout(refresh, 200);
			setTimeout(refresh, 1000);
		}, showLoading, restoreSource);
	}

	function restoreViewerElement(viewer) {
		try {
			if (viewer.container?.parentElement && !document.body.contains(viewer.container.parentElement)) {
				document.body.prepend(viewer.container.parentElement);
			}
		} catch (error) {
			console.error("Failed to restore viewer element:", error);
		}
	}

	let cachedSourcePath = null;
	let cachedSourceFunc = null;

	function getSourceFunction() {
		if (cachedSourcePath !== location.pathname) {
			cachedSourcePath = location.pathname;
			cachedSourceFunc = () => getNtkComicSource();
		}
		return cachedSourceFunc;
	}

	async function createNtkViewer(options) {
		const viewer = await (0, vim_comic_viewer.initialize)({
			source: getSourceFunction(),
			...options
		});
		const isManga = location.pathname.includes("manhwa");
		viewer.setScriptPreferences({
			manualPreset: `ntk-${isManga ? "manga" : "webtoon"}`,
			preferences: { pageDirection: isManga ? "rightToLeft" : "leftToRight" }
		});
		return viewer;
	}

	async function getNtkComicSource() {
		const MAX_RETRY_COUNT = 150;
		const RETRY_INTERVAL_MS = 200;
		
		for (let i = 0; i < MAX_RETRY_COUNT; i++) {
			const urls = extractNtkUrls();
			if (urls.length) {
				return createQueueSource(urls, 3);
			}
			await vim_comic_viewer.utils.timeout(RETRY_INTERVAL_MS);
		}
		return [];
	}

	function getReactImages() {
		const el = document.querySelector(".vw-imgs") || document.querySelector(".vw-root") || document.querySelector(".vw-main") || document.querySelector(".c-ADXBy");
		if (!el) return null;
		const fiberKey = Object.keys(el).find(k => k.startsWith("__reactFiber$"));
		if (!fiberKey) return null;
		let node = el[fiberKey];
		while (node) {
			let state = node.memoizedState;
			while (state) {
				const val = state.memoizedState;
				if (Array.isArray(val) && val.length > 0) {
					const first = val[0];
					if (first && typeof first === 'object' && 'page' in first && ('src' in first || 'width' in first)) {
						const reactUrls = [];
						for (const item of val) {
							if (item.src) reactUrls.push(item.src);
						}
						if (reactUrls.length < val.length) {
							return []; // API fetch not yet complete, still missing some src
						}
						return reactUrls;
					}
				}
				state = state.next;
			}
			node = node.return;
		}
		return null;
	}

	function extractNtkUrls() {
		let urls = getReactImages();

		if (!urls) {
			let nextUrls = [];

			if (location.pathname === initialPath) {
				try {
					for (const script of document.querySelectorAll("script")) {
						const text = script.textContent;
						if (!text) continue;
						
						const imagesBlockMatch = text.match(/(?:\\"|")images(?:\\"|"):\s*\[(.*?)\]/);
						if (imagesBlockMatch && imagesBlockMatch[1]) {
							const block = imagesBlockMatch[1];
							const srcRegex = /(?:\\"|")src(?:\\"|"):\s*(?:\\"|")(https?:\/\/[^\\]+?)(?:\\"|")/g;
							const extUrls = [];
							let match;

							while ((match = srcRegex.exec(block)) !== null) {
								extUrls.push(match[1]);
							}

							if (extUrls.length > nextUrls.length) {
								nextUrls = extUrls;
							}
						}
					}
				} catch (error) {
					console.warn("Failed to extract image URLs from state:", error);
				}
			}

			const placeholders = document.querySelectorAll(".vw-imgs [aria-hidden='true'], .c-ADXBy [aria-hidden='true']");
			const domUrls = placeholders.length > 0 ? [] : [...document.querySelectorAll(".vw-imgs img, .c-ADXBy img")]
				.map((element) => element.dataset.src || element.src)
				.filter(Boolean);

			urls = nextUrls.length > domUrls.length ? nextUrls : domUrls;
		}

		if (location.pathname !== lastExtractedPath) {
			if (urls.length === lastExtractedUrls.length && urls.every((u, i) => u === lastExtractedUrls[i])) {
				return [];
			}
			lastExtractedPath = location.pathname;
			lastExtractedUrls = urls;
		} else if (urls.length > 0) {
			lastExtractedUrls = urls;
		}

		return urls;
	}

	async function main() {
		const origin = getOrigin();
		if (origin === "unknown") {
			await tryHookNtk();
			return;
		}
		await hookToki(origin);
	}

	async function hookToki(origin) {
		await markVisitedLinks();
		registerEpisodeNavigator();
		const buttons = injectViewerButtons();
		const source = await getTokiComicSource();
		const controller = await (0, vim_comic_viewer.initialize)({
			source: () => createQueueSource(source, 3),
			onPreviousSeries: () => document.getElementById("goPrevBtn")?.click?.(),
			onNextSeries: () => document.getElementById("goNextBtn")?.click?.()
		});
		controller.setScriptPreferences({
			manualPreset: origin,
			preferences: { pageDirection: origin === "manatoki" ? "rightToLeft" : "leftToRight" }
		});
		for (const button of buttons) {
			button.addEventListener("click", async () => {
				await controller.setImmersive(true);
			});
		}
	}

	function getOrigin() {
		return ["manatoki", "newtoki", "booktoki"].find(o => location.origin.includes(o)) ?? "unknown";
	}

	function injectViewerButtons() {
		const template = document.createElement("template");
		template.innerHTML = `<a class="show_viewer" alt="뷰어로 보기"><i class="ion-ios-book at-tip" aria-hidden="true" style="color: blue;"></i></a>`;
		const templateButton = template.content.firstElementChild;
		
		const buttons = [];
		const navContainers = document.querySelectorAll(".toon-nav");
		for (const nav of navContainers) {
			const button = templateButton.cloneNode(true);
			nav.prepend(button);
			buttons.push(button);
		}
		return buttons;
	}

	async function getTokiComicSource() {
		while (true) {
			const urls = extractTokiUrls();
			if (urls.length) return urls;
			await vim_comic_viewer.utils.timeout(200);
		}
	}

	function registerEpisodeNavigator() {
		window.addEventListener("keydown", (event) => {
			if (event.ctrlKey || event.shiftKey || event.altKey || vim_comic_viewer.utils.isTyping(event)) return;
			
			switch (event.key) {
				case "t":
					document.getElementById("sticky-wrapper")?.scrollIntoView({ block: "center" });
					break;
				case "m":
					document.querySelector(".view-good")?.scrollIntoView({ block: "center" });
					break;
				case "ArrowLeft":
					event.preventDefault();
					event.stopImmediatePropagation();
					document.getElementById("goPrevBtn")?.click?.();
					break;
				case "ArrowRight":
					event.preventDefault();
					event.stopImmediatePropagation();
					document.getElementById("goNextBtn")?.click?.();
					break;
			}
		}, { capture: true });
	}

	function extractTokiUrls() {
		return [...document.querySelectorAll("div.view-padding img")].flatMap(image => {
			if (image.offsetParent === null) return [];
			const data = Object.values(image.dataset);
			return data.length ? data : [image.src];
		});
	}

	async function markVisitedLinks() {
		const links = document.querySelectorAll(".post-row a");
		const visitedLinks = new Set(await GM.getValue("visitedPaths", []));
		for (const link of links) {
			const url = link.getAttribute("href");
			if (!url) continue;
			
			const path = new URL(url, location.origin).pathname;
			if (visitedLinks.has(path)) {
				link.style.color = "#e2e2e2";
			}
			
			link.addEventListener("click", async () => {
				visitedLinks.add(path);
				await GM.setValue("visitedPaths", [...visitedLinks]);
			});
		}
	}

	main();
});

define("tampermonkey_grants", function() { Object.assign(this.window, { GM, unsafeWindow }); });
requirejs.config({ deps: ["tampermonkey_grants"] });
load();

function fetchUrl(url) {
	return new Promise((resolve, reject) => {
		GM.xmlHttpRequest({
			method: "GET",
			url: url,
			onload: resolve,
			onerror: reject
		});
	});
}

async function fetchAndCacheGist(url) {
	const gistIdMatch = url.match(/\/([a-f0-9]{32})\/raw\//);
	let latestCode = null;

	if (gistIdMatch) {
		const gistId = gistIdMatch[1];
		const filename = url.split("/").pop();
		const apiUrl = `https://api.github.com/gists/${gistId}?t=${Date.now()}`;
		
		try {
			const response = await fetchUrl(apiUrl);
			if (response.status === 200 && response.responseText) {
				const gistData = JSON.parse(response.responseText);
				const fileData = gistData.files && gistData.files[filename];
				if (fileData?.content && fileData.content.trim().length > 100) {
					latestCode = fileData.content;
				}
			}
		} catch (e) {
			console.error("Gist API polling failure:", e);
		}
	}
	
	if (!latestCode) {
		const gistUrl = url + (url.includes("?") ? "&" : "?") + "t=" + Date.now();
		try {
			const response = await fetchUrl(gistUrl);
			if (response.status === 200 && response.responseText?.trim().length > 100) {
				latestCode = response.responseText;
			}
		} catch (e) {
			console.error("Gist fallback polling failure:", e);
		}
	}

	if (latestCode) {
		const currentCached = await GM.getValue("vim_comic_viewer_cached_code");
		if (latestCode !== currentCached) {
			await GM.setValue("vim_comic_viewer_cached_code", latestCode);
		}
	}
}

async function load() {
	const links = GM.info.script.resources.filter(x => x.name.startsWith("link:"));
	await Promise.all(links.map(async ({ name, url }) => {
		let script;
		if (name === "link:vim_comic_viewer") {
			script = await GM.getValue("vim_comic_viewer_cached_code");
			if (!script) {
				script = await GM.getResourceText(name);
			}
			if (url) {
				fetchAndCacheGist(url).catch(console.error);
			}
		} else {
			script = await GM.getResourceText(name);
		}
		define(name.replace("link:", ""), Function("require", "exports", "module", script));
	}));
	require(["main"], () => {}, console.error);
}