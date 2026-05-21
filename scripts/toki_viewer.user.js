// ==UserScript==
// @name           토끼 뷰어
// @name:ko        토끼 뷰어
// @name:en        toki viewer
// @description    i,j,k 키를 눌러보세요
// @description:ko i,j,k 키를 눌러보세요
// @description:en press i to open
// @version        260511133929
// @match          https://*.net/bbs/*
// @match          https://*.net/comic/*
// @match          https://*.com/webtoon/*
// @match          https://*.com/novel/*
// @match          https://*.com/bbs/*
// @match          https://*.com/end/*
// @match          https://*.com/manhwa/*
// @match          https://*.com/manhwa-end/*
// @author         nanikit & Sena
// @namespace      https://github.com/aeg9560/TamperViewer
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
// @resource       link:vim_comic_viewer        https://gist.githubusercontent.com/sibal391/34fdab93ae6e4957e802444baaeab8bf/raw/vim_comic_viewer.custom.js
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
const commonOptions = {
	onPreviousSeries: goPreviousEpisode$1,
	onNextSeries: goNextEpisode$1
};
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
		if (!/^\/(manhwa|webtoon)\/[\w-]+\/[\w-]+/.test(currentPath)) return;

		lastPath = currentPath;
		const isFullscreenBefore = !!document.fullscreenElement;

		if (!viewer) {
			viewer = await createViewer();
		} else {
			try {
				if (viewer.container && viewer.container.parentElement) {
					if (!document.body.contains(viewer.container.parentElement)) {
						document.body.prepend(viewer.container.parentElement);
					}
				}
			} catch (error) {
				console.error("Failed to restore viewer element:", error);
			}

			await viewer.setOptions({
				source: comicSource$1,
				...commonOptions
			});
			
			setTimeout(() => {
				const container = viewer.container?.querySelector("div[data-overlayscrollbars-viewport]");
				if (container) container.focus();
			}, 50);

			const wasImmersiveBefore = isFullscreenBefore || (viewer && (viewer.viewerMode === "window" || viewer.viewerMode === "fullscreen"));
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
	});
}
async function createViewer() {
	const viewer = await (0, vim_comic_viewer.initialize)({
		source: comicSource$1,
		...commonOptions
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
	// 이 함수는 뷰어가 '리프레시' 필요할 때마다 호출됨
	// 현재 location.pathname에 맞는 이미지를 찾을 때까지 대기
	for (let i = 0; i < 30; i++) {
		const urls = getUrls$1();
		if (urls.length) {
			return urls.map((url) => () => createImage(url, { loading: "lazy" }));
		}
		await vim_comic_viewer.utils.timeout(200);
	}
	return [];
}
function getUrls$1() {
	let nextUrls = [];

	try {
		for (const script of document.querySelectorAll("script")) {
			const text = script.textContent;
			if (!text) continue;
			
			const imagesBlockMatch = text.match(/(?:\\"|")images(?:\\"|"):\s*\[(.*?)\]/);
			if (imagesBlockMatch && imagesBlockMatch[1]) {
				const block = imagesBlockMatch[1];
				const srcRegex = /(?:\\"|")src(?:\\"|"):\s*(?:\\"|")(https?:\/\/[^\\]+?)(?:\\"|")/g;
				const urls = [];
				let match;

				while ((match = srcRegex.exec(block)) !== null) {
					urls.push(match[1]);
				}

				if (urls.length > nextUrls.length) {
					nextUrls = urls;
				}
			}
		}
	} catch (error) {
		console.warn("Failed to extract image URLs from state:", error);
	}

	const domUrls = [...document.querySelectorAll(".vw-imgs img")]
		.map((element) => element.dataset.src || element.src)
		.filter(Boolean);

	return nextUrls.length > domUrls.length ? nextUrls : domUrls;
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
	for (const button of buttons) button.addEventListener("click", async () => {
		await controller.setImmersive(true);
	});
}
function getOrigin() {
	return [
		"manatoki",
		"newtoki",
		"booktoki"
	].find(originIncludes) ?? "unknown";
}
function originIncludes(str) {
	return location.origin.includes(str);
}
function duplicateViewerButton() {
	const template = document.createElement("template");
	template.innerHTML = `<a class="show_viewer" alt="뷰어로 보기">
    <i class="ion-ios-book at-tip" aria-hidden="true" style="color: blue;"></i>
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
	addEventListener("keydown", (event) => {
		const { ctrlKey, shiftKey, altKey } = event;
		if (ctrlKey || shiftKey || altKey || vim_comic_viewer.utils.isTyping(event)) return;
		switch (event.key) {
			case "t":
				document.getElementById("sticky-wrapper")?.scrollIntoView({ block: "center" });
				break;
			case "m":
				document.querySelector(".view-good")?.scrollIntoView({ block: "center" });
				break;
		}
	});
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
      const cached = await GM.getValue("vim_comic_viewer_cached_code");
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
                    const currentCached = await GM.getValue("vim_comic_viewer_cached_code");
                    if (latestCode !== currentCached) {
                      await GM.setValue("vim_comic_viewer_cached_code", latestCode);
                      console.log("[TamperViewer] Library auto-updated to the latest Gist version (API)! Changes will apply on the next page load.");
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
                const currentCached = await GM.getValue("vim_comic_viewer_cached_code");
                if (response.responseText !== currentCached) {
                  await GM.setValue("vim_comic_viewer_cached_code", response.responseText);
                  console.log("[TamperViewer] Library auto-updated via fallback raw Gist! Changes will apply on the next page load.");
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
