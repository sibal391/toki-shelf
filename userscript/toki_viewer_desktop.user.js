// ==UserScript==
// @name           토끼 뷰어
// @name:ko        토끼 뷰어
// @name:en        toki viewer
// @description    i,j,k 키를 눌러보세요
// @description:ko i,j,k 키를 눌러보세요
// @description:en press i to open
// @version        261011021300
// @include        *://sbxh*.com/*
// @include        *://toki*.com/*
// @include        *://*.newtoki*.org/*
// @include        *://newtoki*.org/*
// @include        *://*.manatoki*.org/*
// @include        *://manatoki*.org/*
// @author         nanikit & gemini
// @license        MIT
// @connect        *
// @grant          GM.addValueChangeListener
// @grant          GM.deleteValue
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
// payload: unsafeWindow.process={env:{NODE_ENV:"production"}}
// @resource       link:vcv-inject-node-env     data:text/plain;base64,dW5zYWZlV2luZG93LnByb2Nlc3M9e2Vudjp7Tk9ERV9FTlY6InByb2R1Y3Rpb24ifX0=
// @resource       link:vim_comic_viewer        https://gist.githubusercontent.com/sibal391/34fdab93ae6e4957e802444baaeab8bf/raw/vim_comic_viewer_desktop.js
// @resource       overlayscrollbars-css        https://cdn.jsdelivr.net/npm/overlayscrollbars@2.10.0/styles/overlayscrollbars.min.css
// @resource       react-toastify-css           https://cdn.jsdelivr.net/npm/react-toastify@10.0.5/dist/ReactToastify.css
// ==/UserScript==
"use strict";

if (typeof GM !== "undefined" && GM.getResourceText) {
	const originalGetResourceText = GM.getResourceText.bind(GM);
	GM.getResourceText = (...args) => Promise.resolve(originalGetResourceText(...args));
}

define("main", (require, exports, module) => {
	const vim_comic_viewer = require("vim_comic_viewer");
	const initialPath = location.pathname;
	let lastExtractedPath = location.pathname;
	let lastExtractedUrls = [];

	const isWebtoonPath = (path) => {
		if (!path || typeof path !== "string") return false;
		try {
			const pathname = path.startsWith("http://") || path.startsWith("https://")
				? new URL(path).pathname
				: path;
			return /^\/(manhwa|webtoon)\/[\w-]+\/[\w-]+/.test(pathname);
		} catch {
			return false;
		}
	};

	function createImage(src, props = {}) {
		const image = new Image();
		Object.assign(image, props);
		image.src = src;
		return image;
	}

	function toB64Url(bytes) {
		let bin = "";
		for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
		return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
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

		const getBounceTarget = () => {
			if (viewer && viewer.container && viewer.container.clientWidth > 0 && viewer.container.clientHeight > 0) {
				const viewport = viewer.container.querySelector("div[data-overlayscrollbars-viewport]");
				if (viewport) return viewport;
			}
			const adapter = resolveSiteAdapter();
			return document.fullscreenElement || adapter.getBounceTarget();
		};

		const playBoundaryBounce = (label) => {
			const target = getBounceTarget();
			const direction = label === "다음화" ? 10 : -10;
			
			target.animate([
				{ transform: 'translateX(0)' },
				{ transform: `translateX(${direction}px)` },
				{ transform: `translateX(${direction / -2}px)` },
				{ transform: 'translateX(0)' }
			], { duration: 300, easing: 'ease-out' });
		};

		const getNavigationButton = (label) => {
			const adapter = resolveSiteAdapter();
			return adapter.getNavigationButton(label);
		};

		function isViewerActive() {
			if (!viewer) return false;
			return viewer.viewerMode === "window" || viewer.viewerMode === "fullscreen" || !!document.fullscreenElement;
		}

		function syncViewerActiveState() {
			if (isViewerActive()) {
				sessionStorage.setItem("ntk_viewer_active", "true");
			} else {
				sessionStorage.removeItem("ntk_viewer_active");
			}
		}

		async function waitForViewerReady(v, maxWaitMs = 2500) {
			const start = Date.now();
			while (Date.now() - start < maxWaitMs) {
				const viewport = v?.container?.querySelector("div[data-overlayscrollbars-viewport]");
				if (viewport) return viewport;
				await new Promise((r) => setTimeout(r, 50));
			}
			return null;
		}

		function updateSeriesDom(seriesData, targetUrl) {
			const currentNavs = document.querySelectorAll(".theme-viewer-nav");
			const newNavs = seriesData.doc.querySelectorAll(".theme-viewer-nav");
			if (currentNavs.length > 0 && newNavs.length > 0) {
				for (let i = 0; i < Math.min(currentNavs.length, newNavs.length); i++) {
					currentNavs[i].innerHTML = newNavs[i].innerHTML;
				}
			}
			const adapter = resolveSiteAdapter();
			const container = adapter.getActionContainer();
			if (container) {
				injectViewerButtonDirect(container);
			}
			if (seriesData.doc.title) {
				document.title = seriesData.doc.title;
			}
			history.pushState(null, "", targetUrl);
		}

		let isNavigatingSeries = false;

		const navigateSeries = async (label) => {
			if (isNavigatingSeries) return;
			const button = getNavigationButton(label);
			if (!button) {
				playBoundaryBounce(label);
				return;
			}

			const adapter = resolveSiteAdapter();
			const active = isViewerActive() || sessionStorage.getItem("ntk_viewer_active") === "true";

			if (active && viewer && adapter.fetchSeriesUrls && button.href) {
				isNavigatingSeries = true;
				showLoading(button.href);
				try {
					const seriesData = await adapter.fetchSeriesUrls(button.href);
					if (seriesData && seriesData.urls && seriesData.urls.length > 0) {
						updateSeriesDom(seriesData, button.href);
						lastPath = location.pathname;
						lastExtractedPath = location.pathname;
						lastExtractedUrls = seriesData.urls;

						await viewer.setOptions({
							source: () => createQueueSource(seriesData.urls, 3),
							...getNtkOptions()
						});

						setTimeout(() => {
							const container = viewer.container?.querySelector("div[data-overlayscrollbars-viewport]");
							if (container) {
								container.scrollTo({ top: 0, behavior: "instant" });
								container.focus();
							}
						}, 50);

						sessionStorage.setItem("ntk_viewer_active", "true");
						isNavigatingSeries = false;
						return;
					}
				} catch (err) {
					console.warn("In-place series navigation error, falling back:", err);
				} finally {
					isNavigatingSeries = false;
				}
			}

			if (active) {
				sessionStorage.setItem("ntk_viewer_active", "true");
			}
			showLoading();
			button.click();
		};

		const isNavigateDisabled = (label) => !getNavigationButton(label);

		const staticOptions = {
			onPreviousSeries: () => navigateSeries("이전화"),
			onNextSeries: () => navigateSeries("다음화")
		};

		const getNtkOptions = () => ({
			...staticOptions,
			onPreviousSeriesDisabled: isNavigateDisabled("이전화"),
			onNextSeriesDisabled: isNavigateDisabled("다음화")
		});

		window.addEventListener("keydown", (event) => {
			if (event.ctrlKey || event.shiftKey || event.altKey || vim_comic_viewer.utils.isTyping(event)) return;
			
			if (event.key === "ArrowLeft") {
				event.preventDefault();
				event.stopImmediatePropagation();
				navigateSeries("이전화");
			} else if (event.key === "ArrowRight") {
				event.preventDefault();
				event.stopImmediatePropagation();
				navigateSeries("다음화");
			}
		}, { capture: true });

		document.addEventListener("fullscreenchange", () => {
			setTimeout(syncViewerActiveState, 100);
		});

		const restoreImmersive = async (event) => {
			if (event && event.cancelable) {
				event.preventDefault();
				event.stopPropagation();
			}
			if (viewer && !document.fullscreenElement) {
				try {
					await viewer.setImmersive(true);
					sessionStorage.setItem("ntk_viewer_active", "true");
				} catch (error) {
					console.error("Failed to restore immersive mode:", error);
				}
			}
			window.removeEventListener("mousedown", restoreImmersive, { capture: true });
			window.removeEventListener("keydown", restoreImmersive, { capture: true });
		};

		function injectViewerButtonDirect(container) {
			if (container.querySelector(".vw-top-viewer-trigger")) return;

			const adapter = resolveSiteAdapter();
			const wrap = document.createElement("div");
			wrap.className = "vw-viewer-wrap";
			wrap.style.display = "inline-block";
			wrap.style.verticalAlign = "middle";

			const button = document.createElement("button");
			button.type = "button";
			button.title = "뷰어 모드";
			button.setAttribute("aria-label", "뷰어 모드");
			button.innerHTML = "📖";
			adapter.decorateTriggerButton(button);

			button.addEventListener("click", async (e) => {
				e.preventDefault();
				e.stopPropagation();
				if (!viewer) {
					viewer = await createNtkViewer(getNtkOptions());
				}
				await waitForViewerReady(viewer);
				await viewer.setImmersive(true);
				sessionStorage.setItem("ntk_viewer_active", "true");
			});

			wrap.appendChild(button);
			container.prepend(wrap);
		}

		let activeLayoutObserver = null;
		function setupViewerObserver() {
			const tryInject = () => {
				const adapter = resolveSiteAdapter();
				const container = adapter.getActionContainer();
				if (container) {
					injectViewerButtonDirect(container);
				}
			};

			if (!activeLayoutObserver) {
				activeLayoutObserver = new MutationObserver(tryInject);
				activeLayoutObserver.observe(document.body, { childList: true, subtree: true });
			}
			tryInject();
		}

		async function refresh() {
			const currentPath = location.pathname;
			if (lastPath === currentPath) return;
			if (!isWebtoonPath(currentPath)) return;

			lastPath = currentPath;
			const isFullscreenBefore = !!document.fullscreenElement;

			if (!viewer) {
				viewer = await createNtkViewer(getNtkOptions());
				if (sessionStorage.getItem("ntk_viewer_active") === "true") {
					await waitForViewerReady(viewer);
					try {
						await viewer.setImmersive(true);
						sessionStorage.setItem("ntk_viewer_active", "true");
					} catch (error) {
						window.addEventListener("mousedown", restoreImmersive, { capture: true, once: true });
						window.addEventListener("keydown", restoreImmersive, { capture: true, once: true });
					}
					if (!document.fullscreenElement) {
						window.addEventListener("mousedown", restoreImmersive, { capture: true, once: true });
						window.addEventListener("keydown", restoreImmersive, { capture: true, once: true });
					}
				}
			} else {
				restoreViewerElement(viewer);
				await viewer.setOptions({
					source: getSourceFunction(),
					...getNtkOptions()
				});
				
				setTimeout(() => {
					const container = viewer.container?.querySelector("div[data-overlayscrollbars-viewport]");
					if (container) {
						container.scrollTo({ top: 0, behavior: "instant" });
						container.focus();
					}
				}, 50);

				const wasImmersiveBefore = isFullscreenBefore || viewer.viewerMode === "window" || viewer.viewerMode === "fullscreen" || sessionStorage.getItem("ntk_viewer_active") === "true";
				if (wasImmersiveBefore) {
					try {
						await viewer.setImmersive(true);
						sessionStorage.setItem("ntk_viewer_active", "true");
					} catch (error) {
						window.addEventListener("mousedown", restoreImmersive, { capture: true, once: true });
						window.addEventListener("keydown", restoreImmersive, { capture: true, once: true });
					}
					if (!document.fullscreenElement) {
						window.addEventListener("mousedown", restoreImmersive, { capture: true, once: true });
						window.addEventListener("keydown", restoreImmersive, { capture: true, once: true });
					}
				}
			}
		}

		setupViewerObserver();
		await refresh();
		
		onNavigate(() => {
			setupViewerObserver();
			setTimeout(setupViewerObserver, 200);
			setTimeout(setupViewerObserver, 1000);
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

	const modernAdapter = {
		name: "modern-spa",
		isMatch: () => !!(document.querySelector(".vw-root, .vw-main, .vw-imgs, .c-ADXBy, .vw-top-actions") || document.querySelector("main.container")),
		extractUrls: () => {
			let urls = getReactImages();
			if (!urls || urls.length === 0) {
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
						console.warn("Failed to extract image URLs from script:", error);
					}
				}

				const placeholders = document.querySelectorAll(".vw-imgs [aria-hidden='true'], .c-ADXBy [aria-hidden='true']");
				const domUrls = placeholders.length > 0 ? [] : [...document.querySelectorAll(".vw-imgs img, .c-ADXBy img")]
					.map((element) => element.dataset.src || element.src)
					.filter(Boolean);

				urls = nextUrls.length > domUrls.length ? nextUrls : domUrls;
			}
			return urls || [];
		},
		getNavigationButton: (label) => {
			const button = document.querySelector(`.vw-act[aria-label='${label}']`);
			return (button && !button.disabled) ? button : null;
		},
		getActionContainer: () => document.querySelector(".vw-top-actions"),
		getBounceTarget: () => document.querySelector(".vw-imgs") || document.querySelector("main.container") || document.querySelector("main") || document.body,
		isMaintenance: () => !!document.querySelector(".vw-empty"),
		decorateTriggerButton: (button) => {
			button.className = "vw-icon vw-top-viewer-trigger";
		}
	};

	const legacyAdapter = {
		name: "legacy-theme",
		isMatch: () => !!(document.querySelector(".theme-viewer-wrap, #theme-viewer-data, .theme-viewer-nav, .theme-viewer-images")),
		extractUrls: () => {
			const imageElements = document.querySelectorAll(".theme-viewer-images img, [data-theme-viewer-images] img");
			if (!imageElements.length) return [];
			return Array.from(imageElements)
				.map((el) => el.dataset.src || el.src)
				.filter(Boolean);
		},
		getNavigationButton: (label) => {
			const navButtons = Array.from(document.querySelectorAll(".theme-viewer-nav a, .theme-viewer-nav button"));
			const target = navButtons.find((el) => el.innerText.trim() === label);
			if (!target) return null;
			const isDisabled = target.disabled || target.classList.contains("disabled") || target.hasAttribute("disabled");
			if (isDisabled || target.tagName !== "A") return null;
			return target;
		},
		fetchSeriesUrls: async (targetUrl) => {
			try {
				const pageRes = await fetch(targetUrl);
				if (!pageRes.ok) return null;
				const html = await pageRes.text();
				const doc = new DOMParser().parseFromString(html, "text/html");

				const staticImgs = Array.from(doc.querySelectorAll(".theme-viewer-images img, [data-theme-viewer-images] img"))
					.map((el) => el.dataset.src || el.src)
					.filter(Boolean);
				if (staticImgs.length > 0) {
					return { urls: staticImgs, doc };
				}

				const dataEl = doc.getElementById("theme-viewer-data");
				if (!dataEl) return null;
				const cfg = JSON.parse(dataEl.textContent || "{}");

				const a = new Uint8Array(24);
				crypto.getRandomValues(a);
				const nonce = toB64Url(a);

				const bodyObj = {
					workId: cfg.sourceWorkId,
					episodeId: cfg.episodeId,
					token: cfg.token,
					nonce: nonce,
					proof: ""
				};

				const apiPath = cfg.imageApiPath || (targetUrl.includes("/manhwa/") ? "/api/manhwa-images" : "/api/webtoon-images");
				const apiRes = await fetch(apiPath, {
					method: "POST",
					headers: {
						"content-type": "application/json",
						"x-images-client": "viewer-v1"
					},
					body: JSON.stringify(bodyObj)
				});

				const apiData = await apiRes.json();
				if (apiData && apiData.ok && Array.isArray(apiData.images)) {
					const urls = apiData.images.map((img) => img.src).filter(Boolean);
					if (urls.length > 0) {
						return { urls, doc };
					}
				}
			} catch (err) {
				console.warn("Legacy in-place series fetch failed:", err);
			}
			return null;
		},
		getActionContainer: () => {
			const nav = document.querySelector(".theme-viewer-nav");
			if (nav) {
				nav.style.position = "relative";
				nav.style.zIndex = "1050";
			}
			return nav;
		},
		getBounceTarget: () => document.querySelector(".theme-viewer-wrap, .theme-viewer-images") || document.body,
		isMaintenance: () => false,
		decorateTriggerButton: (button) => {
			button.className = "btn btn-blue btn-sm vw-top-viewer-trigger";
			button.style.marginRight = "6px";
			button.style.verticalAlign = "middle";
		}
	};

	const siteAdapters = [legacyAdapter, modernAdapter];
	function resolveSiteAdapter() {
		for (const adapter of siteAdapters) {
			if (adapter.isMatch()) return adapter;
		}
		return modernAdapter;
	}

	async function getNtkComicSource() {
		const MAX_RETRY_COUNT = 150;
		const RETRY_INTERVAL_MS = 200;
		
		for (let i = 0; i < MAX_RETRY_COUNT; i++) {
			const urls = extractNtkUrls();
			if (urls.length) {
				return createQueueSource(urls, 3);
			}
			const adapter = resolveSiteAdapter();
			if (adapter.isMaintenance()) {
				throw new Error("Maintenance page detected.");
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
							return [];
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
		const adapter = resolveSiteAdapter();
		let urls = adapter.extractUrls();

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
		await hookNtk();
	}

	main();
});

define("tampermonkey_grants", function() {
	if (typeof GM !== "undefined" && GM.getResourceText) {
		const originalGetResourceText = GM.getResourceText.bind(GM);
		GM.getResourceText = (...args) => Promise.resolve(originalGetResourceText(...args));
	}
	Object.assign(this.window, { GM, unsafeWindow });
});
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
	if (typeof GM === "undefined" || !GM?.info?.script?.resources) {
		require(["main"], () => {}, console.error);
		return;
	}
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