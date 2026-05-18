// ==UserScript==
// @name           토끼 뷰어 모바일
// @name:ko        토끼 뷰어 모바일
// @name:en        toki viewer mobile
// @description    모바일 화면에 최적화된 터치 기반 뷰어
// @description:ko 모바일 화면에 최적화된 터치 기반 뷰어
// @description:en Touch-based viewer optimized for mobile screens
// @version        260516223500
// @match          https://*.net/bbs/*
// @match          https://*.net/comic/*
// @match          https://*.com/webtoon/*
// @match          https://*.com/novel/*
// @match          https://*.com/bbs/*
// @match          https://*.com/end/*
// @match          https://*.com/manhwa/*
// @match          https://*.com/manhwa-end/*
// @author         nanikit & Sena
// @namespace      https://greasyfork.org/ko/users/713014-nanikit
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
// @resource       link:vim_comic_viewer        https://gist.githubusercontent.com/sibal391/8ffe4735f34190560773681b358845c2/raw/vim_comic_viewer.mobile.js
// @resource       overlayscrollbars-css        https://cdn.jsdelivr.net/npm/overlayscrollbars@2.10.0/styles/overlayscrollbars.min.css
// @resource       react-toastify-css           https://cdn.jsdelivr.net/npm/react-toastify@10.0.5/dist/ReactToastify.css
// ==/UserScript==
"use strict";

define("main", (require, exports, module) => {
let vim_comic_viewer = require("vim_comic_viewer");
function createImage(src, props) {
	const image = new Image();
	Object.assign(image, props);
	image.src = src;
	return image;
}
function onNavigate(callback) {
	const safeCallback = () => setTimeout(callback, 0);
	const { navigation } = window;
	if (typeof navigation !== "undefined") {
		navigation.addEventListener("navigatesuccess", safeCallback);
		return () => navigation.removeEventListener("navigatesuccess", safeCallback);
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
	addEventListener("popstate", callback);
	return () => {
		history.pushState = originalPushState;
		history.replaceState = originalReplaceState;
		removeEventListener("popstate", callback);
	};
}
function getSeriesOptions() {
	return {
		onPreviousSeries: goPreviousEpisode$1,
		onNextSeries: goNextEpisode$1,
		hasPreviousSeries: !!document.querySelector(".vw-act[aria-label='이전화']"),
		hasNextSeries: !!document.querySelector(".vw-act[aria-label='다음화']")
	};
}
async function tryHookNtk() {
	if (location.href.includes("newtoki") || document.querySelector("title")?.textContent.includes("뉴토끼")) {
		await hookNtk();
		return;
	}
	// Light immediate event fallback or rapid check
	const checkTitle = () => {
		if (document.querySelector("title")?.textContent.includes("뉴토끼")) {
			hookNtk();
			return true;
		}
		return false;
	};
	if (!checkTitle()) {
		const titleObserver = new MutationObserver((_, obs) => {
			if (checkTitle()) {
				obs.disconnect();
			}
		});
		titleObserver.observe(document.head || document.documentElement, { childList: true, subtree: true });
	}
}
async function hookNtk() {
	let viewer = null;
	let activeLayoutObserver = null;

	const restoreImmersive = async () => {
		if (viewer && !document.fullscreenElement) {
			try {
				await viewer.setImmersive(true);
				console.log("[Sena] Immersive mode restored via user gesture.");
			} catch (e) {
				console.error("[Sena] Failed to restore via gesture:", e);
			}
		}
		window.removeEventListener("touchstart", restoreImmersive, { capture: true });
		window.removeEventListener("click", restoreImmersive, { capture: true });
	};

	// Detect if immersive mode was active in previous session and register restoration on first touch/click
	const wasImmersive = sessionStorage.getItem("vim_comic_viewer.was_immersive") === "true";
	if (wasImmersive) {
		console.log("[Sena] Immersive session detected. Pre-initializing viewer to restore on first user interaction...");
		createViewer().then((v) => {
			viewer = v;
			window.addEventListener("touchstart", restoreImmersive, { capture: true, once: true });
			window.addEventListener("click", restoreImmersive, { capture: true, once: true });
		});
	}

	function injectViewerButtonDirect(container) {
		if (container.querySelector(".vw-bot-viewer-trigger")) return;

		const button = document.createElement("button");
		button.type = "button";
		button.className = "vw-bot-viewer-trigger";
		button.title = "뷰어 모드";
		button.setAttribute("aria-label", "뷰어 모드");
		button.innerHTML = "📖";
		
		button.setAttribute("style", `
			background: transparent !important;
			color: inherit !important;
			font-size: 16px !important;
			border: none !important;
			cursor: pointer !important;
			padding: 0 12px !important;
			display: inline-flex !important;
			align-items: center !important;
			justify-content: center !important;
			height: 100% !important;
			transition: transform 0.1s ease !important;
		`);

		button.addEventListener("touchstart", () => {
			button.style.transform = "scale(0.9)";
		});
		button.addEventListener("touchend", () => {
			button.style.transform = "scale(1)";
		});

		button.addEventListener("click", async (e) => {
			e.preventDefault();
			e.stopPropagation();
			if (!viewer) {
				viewer = await createViewer();
			}
			await viewer.setImmersive(true);
		});

		container.appendChild(button);
		console.log("[Sena] Minimalist Mobile Viewer button injected successfully into .vw-bot-layout");
	}

	function setupViewerObserver() {
		if (activeLayoutObserver) {
			activeLayoutObserver.disconnect();
		}
		
		const initialContainer = document.querySelector(".vw-bot-layout");
		if (initialContainer) {
			injectViewerButtonDirect(initialContainer);
			return;
		}

		activeLayoutObserver = new MutationObserver((_, obs) => {
			const container = document.querySelector(".vw-bot-layout");
			if (container) {
				injectViewerButtonDirect(container);
				obs.disconnect();
				if (activeLayoutObserver === obs) {
					activeLayoutObserver = null;
				}
			}
		});
		activeLayoutObserver.observe(document.body, { childList: true, subtree: true });
	}

	setupViewerObserver();

	onNavigate(async () => {
		setupViewerObserver();
		if (viewer) {
			const isManga = location.pathname.includes("manhwa");
			viewer.setScriptPreferences({
				manualPreset: `ntk-${isManga ? "manga" : "webtoon"}`,
				preferences: { pageDirection: isManga ? "rightToLeft" : "leftToRight" }
			});
			await viewer.setOptions({
				source: comicSource$1,
				...getSeriesOptions()
			});
			console.log("[Sena] SPA Navigation detected. Viewer media source updated successfully.");
		}
	});
}
async function createViewer() {
	const viewer = await (0, vim_comic_viewer.initialize)({
		source: comicSource$1,
		...getSeriesOptions()
	});
	const isManga = location.pathname.includes("manhwa");
	viewer.setScriptPreferences({
		manualPreset: `ntk-${isManga ? "manga" : "webtoon"}`,
		preferences: { pageDirection: isManga ? "rightToLeft" : "leftToRight" }
	});
	return viewer;
}
function goPreviousEpisode$1() {
	document.querySelector(".vw-act[aria-label='이전화']")?.click?.();
}
function goNextEpisode$1() {
	document.querySelector(".vw-act[aria-label='다음화']")?.click?.();
}
async function comicSource$1() {
	for (let i = 0; i < 30; i++) {
		const urls = getUrls$1();
		if (urls.length) {
			return urls.map((url) => () => createImage(url));
		}
		await vim_comic_viewer.utils.timeout(200);
	}
	return [];
}
function getUrlsFromNextF() {
	try {
		const nextF = (unsafeWindow && unsafeWindow.self && unsafeWindow.self.__next_f) || 
		              (window.self && window.self.__next_f) || 
		              (window.__next_f);
		if (!nextF || !Array.isArray(nextF)) return [];
		
		const urls = [];
		for (const item of nextF) {
			if (!Array.isArray(item)) continue;
			const chunkStr = typeof item[1] === "string" ? item[1] : (typeof item[0] === "string" ? item[0] : "");
			if (!chunkStr || (!chunkStr.includes('"images":') && !chunkStr.includes('images":'))) continue;
			
			const match = chunkStr.match(/\\?"images\\?"\s*:\s*(\[.*?\])/) || 
			              chunkStr.match(/"images"\s*:\s*(\[.*?\])/);
			if (match) {
				let jsonStr = match[1];
				jsonStr = jsonStr.replace(/\\"/g, '"').replace(/\\\\/g, '\\').replace(/\\/g, '');
				const closeIdx = jsonStr.lastIndexOf(']');
				if (closeIdx !== -1) {
					jsonStr = jsonStr.substring(0, closeIdx + 1);
				}
				try {
					const images = JSON.parse(jsonStr);
					if (Array.isArray(images)) {
						for (const img of images) {
							if (img && img.src) {
								urls.push(img.src);
							}
						}
					}
				} catch (e) {
					// Ignored, fallback will handle
				}
			}
		}
		
		// Fallback: extract any toonflix/uploads URL from nextF chunks via regex
		if (urls.length === 0) {
			for (const item of nextF) {
				if (!Array.isArray(item)) continue;
				const chunkStr = typeof item[1] === "string" ? item[1] : (typeof item[0] === "string" ? item[0] : "");
				if (!chunkStr) continue;
				const urlMatches = chunkStr.match(/https?:\/\/[^\s"'`\\>]+?\.(?:jpg|jpeg|png|webp)/g);
				if (urlMatches) {
					for (let rawUrl of urlMatches) {
						rawUrl = rawUrl.replace(/\\/g, '');
						if (rawUrl.includes('board_uploads') || rawUrl.includes('toonflix') || rawUrl.includes('toon_category')) {
							if (!urls.includes(rawUrl)) {
								urls.push(rawUrl);
							}
						}
					}
				}
			}
		}
		
		if (urls.length > 0) {
			console.log("[Sena] Extracted", urls.length, "urls from self.__next_f successfully!");
			return [...new Set(urls)];
		}
	} catch (err) {
		console.error("[Sena] Error parsing self.__next_f:", err);
	}
	return [];
}

function getUrlsFromNextData() {
	const scripts = Array.from(document.querySelectorAll("script"));
	for (const script of scripts) {
		const content = script.textContent || "";
		if (content.includes('"images":') || content.includes('images":')) {
			try {
				const match = content.match(/\\?"images\\?"\s*:\s*(\[.*?\])/) || 
				              content.match(/"images"\s*:\s*(\[.*?\])/);
				if (match) {
					let jsonStr = match[1];
					if (jsonStr.includes('\\"')) {
						jsonStr = jsonStr.replace(/\\"/g, '"');
					}
					if (jsonStr.includes('\\\\')) {
						jsonStr = jsonStr.replace(/\\\\/g, '\\');
					}
					const images = JSON.parse(jsonStr);
					if (Array.isArray(images) && images.length > 0) {
						const urls = images.map(img => img.src).filter(Boolean);
						if (urls.length > 0) {
							console.log("[Sena] Successfully extracted", urls.length, "images from Next.js state JSON!");
							return urls;
						}
					}
				}
			} catch (e) {
				console.error("[Sena] Failed to parse images from script block JSON:", e);
			}
		}
	}
	
	try {
		const html = document.documentElement.outerHTML;
		const match = html.match(/\\?"images\\?"\s*:\s*(\[.*?\])/) || 
		              html.match(/"images"\s*:\s*(\[.*?\])/);
		if (match) {
			let jsonStr = match[1];
			if (jsonStr.includes('\\"')) {
				jsonStr = jsonStr.replace(/\\"/g, '"');
			}
			jsonStr = jsonStr.replace(/\\/g, ''); 
			const closeBracketIdx = jsonStr.indexOf(']');
			if (closeBracketIdx !== -1) {
				jsonStr = jsonStr.substring(0, closeBracketIdx + 1);
			}
			const images = JSON.parse(jsonStr);
			if (Array.isArray(images) && images.length > 0) {
				const urls = images.map(img => img.src).filter(Boolean);
				if (urls.length > 0) {
					console.log("[Sena] Extracted", urls.length, "images via outerHTML fallback regex!");
					return urls;
				}
			}
		}
	} catch (e) {
		console.error("[Sena] Fallback regex parsing failed:", e);
	}
	
	return [];
}

function getUrls$1() {
	const urls = [];

	// 1. Extract from Next.js self.__next_f memory array
	const nextFUrls = getUrlsFromNextF();
	if (nextFUrls && nextFUrls.length > 0) {
		nextFUrls.forEach(u => urls.push(u));
	}

	// 2. Extract from Next.js state JSON scripts
	const scriptUrls = getUrlsFromNextData();
	if (scriptUrls && scriptUrls.length > 0) {
		scriptUrls.forEach(u => {
			if (!urls.includes(u)) urls.push(u);
		});
	}

	// IF we successfully found high-quality URLs via memory/JSON parser, 
	// WE MUST SKIP the DOM/selector scanners completely to prevent sidebar ads and banners contamination!
	if (urls.length === 0) {
		console.log("[Sena] Next.js parser returned 0 images, executing DOM fallback scanners...");
		// 3. Scan all possible DOM selectors in HTML for image elements
		const selectors = [
			".vw-imgs img",
			"div.view-padding img",
			".c-ADXBy img",
			".c-cWVoJO img",
			".view-content img",
			"div.view-body img",
			".view-img img",
			"main.vw-main img",
			"div.vw-root img",
			"div.toon-view img"
		];

		selectors.forEach(sel => {
			try {
				const elements = document.querySelectorAll(sel);
				elements.forEach(el => {
					const srcCandidate = el.getAttribute("src") || el.src || 
					                     el.getAttribute("data-src") || 
					                     el.getAttribute("data-original") || 
					                     (el.dataset && Object.values(el.dataset)[0]);
					if (srcCandidate && typeof srcCandidate === "string" && srcCandidate.startsWith("http")) {
						if (!urls.includes(srcCandidate)) {
							urls.push(srcCandidate);
						}
					}
				});
			} catch (e) {
				// Ignored
			}
		});

		// 4. Fallback: inspect ALL <img> tags on page ONLY if primary methods collected nothing
		if (urls.length === 0) {
			try {
				const allImgs = document.querySelectorAll("img");
				allImgs.forEach(img => {
					const src = img.getAttribute("src") || img.src || 
					            img.getAttribute("data-src") || 
					            (img.dataset && Object.values(img.dataset)[0]);
					if (src && typeof src === "string" && src.startsWith("http")) {
						const lowerSrc = src.toLowerCase();
						if (
							lowerSrc.includes("board_uploads") || 
							lowerSrc.includes("toonflix") || 
							lowerSrc.includes("toon_category") || 
							lowerSrc.includes("data/file") ||
							lowerSrc.includes("data/toon")
						) {
							if (!urls.includes(src)) {
								urls.push(src);
							}
						}
					}
				});
			} catch (e) {
				// Ignored
			}
		}
	} else {
		console.log("[Sena] Successfully bypassed DOM scanners. Next.js parser secured", urls.length, "clean images.");
	}

	// 5. Apply high-precision cleaner filter to exclude all ads, logos, and banners
	// Note: DO NOT block 'board_uploads' because original manga cuts are located there!
	const cleanUrls = urls.filter(url => {
		if (!url) return false;
		const lowerUrl = url.toLowerCase();
		const isAd = 
			lowerUrl.includes("toon_category") ||
			lowerUrl.includes("logo") ||
			lowerUrl.includes("banner") ||
			lowerUrl.includes("avatar") ||
			lowerUrl.includes("thumb") ||
			lowerUrl.includes("favicon") ||
			lowerUrl.includes("icon") ||
			lowerUrl.includes("ad_") ||
			lowerUrl.includes("widget") ||
			lowerUrl.includes("partner") ||
			lowerUrl.includes("google") ||
			lowerUrl.includes("analytics") ||
			lowerUrl.includes("popup") ||
			lowerUrl.includes("loading");
		return !isAd;
	});

	console.log("[Sena] Hybrid parser successfully aggregated total", cleanUrls.length, "images after filtering out ads!");
	return cleanUrls;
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
	markVisitedLinks();
	registerEpisodeNavigator();
	const buttons = duplicateViewerButton();
	const source = await comicSource();
	const controller = await (0, vim_comic_viewer.initialize)({
		source: () => source.map((url) => () => createImage(url)),
		onPreviousSeries: goPreviousEpisode,
		onNextSeries: goNextEpisode
	});
	controller.setScriptPreferences({
		manualPreset: origin,
		preferences: { pageDirection: origin === "manatoki" ? "rightToLeft" : "leftToRight" }
	});
	for (const button of buttons) button.addEventListener("click", async (e) => {
		e.preventDefault();
		await controller.setImmersive(true);
	});
}
function getOrigin() {
	return [
		"manatoki",
		"booktoki"
	].find(originIncludes) ?? "unknown";
}
function originIncludes(str) {
	return location.origin.includes(str);
}
function duplicateViewerButton() {
	const template = document.createElement("template");
	template.innerHTML = `<a class="show_viewer mobile_viewer_btn" alt="뷰어로 보기" style="
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 10px 16px;
		background: #3b82f6;
		color: white !important;
		border-radius: 8px;
		font-weight: bold;
		font-size: 14px;
		text-decoration: none;
		box-shadow: 0 4px 6px rgba(59, 130, 246, 0.3);
		margin-right: 8px;
	">
    <i class="ion-ios-book" aria-hidden="true" style="margin-right: 6px; font-size: 16px;"></i> 뷰어 모드
  </a>`;
	const templateButton = template.content.firstElementChild;
	const buttons = [];
	const divs = document.querySelectorAll(".toon-nav");
	for (const div of divs) {
		const button = templateButton.cloneNode(true);
		div.prepend(button);
		buttons.push(button);
	}
	return buttons;
}
async function comicSource() {
	while (true) {
		const urls = getUrls();
		if (urls.length) return urls;
		await vim_comic_viewer.utils.timeout(200);
	}
}
function goPreviousEpisode() {
	document.getElementById("goPrevBtn")?.click?.();
}
function goNextEpisode() {
	document.getElementById("goNextBtn")?.click?.();
}
function registerEpisodeNavigator() {
	// 모바일에서는 단축키 대신 제스처와 터치UI를 사용하므로 키 리스너 등록 생략 가능
}
function getUrls() {
	return [...document.querySelectorAll("div.view-padding img")].flatMap(getUrl);
}
function getUrl(image) {
	if (image.offsetParent === null) return [];
	const data = Object.values(image.dataset);
	return data.length ? data : [image.src];
}
async function markVisitedLinks() {
	const links = document.querySelectorAll(".post-row a");
	const visitedLinks = new Set(await GM.getValue("visitedPaths", []));
	for (const link of links) {
		const url = link.getAttribute("href");
		if (!url) return;
		const path = new URL(url).pathname;
		if (visitedLinks.has(path)) link.style.color = "#e2e2e2";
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
load()

async function load() {
  const links = GM.info.script.resources.filter(x => x.name.startsWith("link:"));
  await Promise.all(links.map(async ({ name, url }) => {
    let script;
    if (name === "link:vim_comic_viewer") {
      const cached = await GM.getValue("vim_comic_viewer_mobile_cached_code");
      if (cached) {
        script = cached;
      } else {
        script = await GM.getResourceText(name);
      }
      if (url) {
        const gistIdMatch = url.match(/\/([a-f0-9]{32})\/raw\//);
        if (gistIdMatch) {
          const gistId = gistIdMatch[1];
          const filename = url.split("/").pop();
          const apiUrl = `https://api.github.com/gists/${gistId}?t=${Date.now()}`;
          GM.xmlHttpRequest({
            method: "GET",
            url: apiUrl,
            onload: async (response) => {
              if (response.status === 200 && response.responseText) {
                try {
                  const gistData = JSON.parse(response.responseText);
                  const fileData = gistData.files && gistData.files[filename];
                  if (fileData && fileData.content && fileData.content.trim().length > 100) {
                    const latestCode = fileData.content;
                    const currentCached = await GM.getValue("vim_comic_viewer_mobile_cached_code");
                    if (latestCode !== currentCached) {
                      await GM.setValue("vim_comic_viewer_mobile_cached_code", latestCode);
                      console.log("[TamperViewer] Mobile Library auto-updated to the latest Gist version (API)! Changes will apply on the next page load.");
                    }
                    return;
                  }
                } catch (e) {
                  console.error("[TamperViewer] Failed to parse Gist API response:", e);
                }
              }
              fallbackRequest();
            },
            onerror: () => fallbackRequest()
          });
        } else {
          fallbackRequest();
        }

        function fallbackRequest() {
          const gistUrl = url + (url.includes("?") ? "&" : "?") + "t=" + Date.now();
          GM.xmlHttpRequest({
            method: "GET",
            url: gistUrl,
            onload: async (response) => {
              if (response.status === 200 && response.responseText && response.responseText.trim().length > 100) {
                const currentCached = await GM.getValue("vim_comic_viewer_mobile_cached_code");
                if (response.responseText !== currentCached) {
                  await GM.setValue("vim_comic_viewer_mobile_cached_code", response.responseText);
                  console.log("[TamperViewer] Mobile Library auto-updated via fallback raw Gist! Changes will apply on the next page load.");
                }
              }
            }
          });
        }
      }
    } else {
      script = await GM.getResourceText(name);
    }
    define(name.replace("link:", ""), Function("require", "exports", "module", script));
  }));
  require(["main"], () => {}, console.error);
}
