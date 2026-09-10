// ==UserScript==
// @name           디시 뷰어
// @name:ko        디시 뷰어
// @name:en        dc inside viewer
// @description    i,j,k 키를 눌러보세요
// @description:ko i,j,k 키를 눌러보세요
// @description:en press i to open
// @version        260430160105
// @match          https://gall.dcinside.com/board/view/*
// @match          https://gall.dcinside.com/mgallery/board/view/*
// @match          https://gall.dcinside.com/mini/board/view/*
// @author         nanikit
// @namespace      https://greasyfork.org/ko/users/713014-nanikit
// @license        MIT
// @connect        dcinside.com
// @connect        dcinside.co.kr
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
// payload: unsafeWindow.process={env:{NODE_ENV:"production"}}
// @resource       link:vcv-inject-node-env     data:text/plain;base64,dW5zYWZlV2luZG93LnByb2Nlc3M9e2Vudjp7Tk9ERV9FTlY6InByb2R1Y3Rpb24ifX0=
// @resource       link:vim_comic_viewer        https://update.greasyfork.org/scripts/417893/1762153/vim%20comic%20viewer.js
// @resource       overlayscrollbars-css        https://cdn.jsdelivr.net/npm/overlayscrollbars@2.10.0/styles/overlayscrollbars.min.css
// @resource       react-toastify-css           https://cdn.jsdelivr.net/npm/react-toastify@10.0.5/dist/ReactToastify.css
// ==/UserScript==
"use strict";

define("main", (require, exports, module) => {
let vim_comic_viewer = require("vim_comic_viewer");
async function main() {
	const viewer = await (0, vim_comic_viewer.initialize)({ source: comicSource });
	addEventListener("keydown", (event) => {
		switch (event.key) {
			case "m":
				goToCommentIfEligible(event);
				break;
			default:
				forwardEvent(event, viewer);
				break;
		}
	}, { capture: true });
}
function forwardEvent(event, viewer) {
	if (viewer.defaultGlobalKeyHandler(event)) {
		event.stopPropagation();
		return;
	}
	if (getAncestors(event.target).includes(viewer.container)) {
		if (viewer.defaultElementKeyHandler(event)) event.stopPropagation();
	}
}
function goToCommentIfEligible(event) {
	if (isCaptureTargetEvent(event)) {
		const cmt = document.querySelector("#focus_cmt") || document.querySelector(".view_comment");
		if (cmt) cmt.scrollIntoView({ block: "center" });
	}
}
function getAncestors(element) {
	const ancestors = [];
	let cursor = element;
	while (cursor) {
		ancestors.push(cursor);
		cursor = cursor.parentElement;
	}
	return ancestors;
}
function isCaptureTargetEvent(event) {
	const { ctrlKey, altKey, shiftKey } = event;
	return !(ctrlKey || altKey || shiftKey || vim_comic_viewer.utils.isTyping(event));
}
async function comicSource() {
	return (await searchMedia()).map((imgOrVideo) => (params) => getAdaptiveLink(imgOrVideo, params));
	function getAdaptiveLink(imgOrVideo, { cause }) {
		if (imgOrVideo.tagName === "VIDEO" || cause === "download") return imgOrVideo;
		const img = imgOrVideo;
		const originalSrc = img.getAttribute("data-original") || img.src;
		if (!originalSrc) return img;
		const adaptive = new Image();
		adaptive.src = originalSrc;
		return adaptive;
	}
}
async function searchMedia() {
	while (true) {
		const writeDiv = document.querySelector(".write_div");
		if (!writeDiv) {
			await vim_comic_viewer.utils.timeout(100);
			continue;
		}
		const media = [...writeDiv.querySelectorAll("img, video")];
		const filtered = media.filter(x => {
			if (x.classList.contains('dccon') || x.classList.contains('written_dccon') || x.classList.contains('txc-image-loading')) return false;
			const src = x.getAttribute('data-original') || x.src || x.getAttribute('data-src');
			if (!src || src.includes('dccon.php') || src.includes('gallview_loading_ori.gif')) return false;
			return true;
		});

		// 스마트 스크롤 동기화: 백그라운드에서 지연 로딩 강제 해제
		// 뷰어가 활성화될 때 네이티브 DOM의 텅 빈 높이를 팽창시켜, 뷰어 종료 시 스크롤 좌표가 어긋나는 것을 방지합니다.
		requestAnimationFrame(() => {
			filtered.forEach((img, index) => {
				const originalSrc = img.getAttribute('data-original');
				if (originalSrc && img.src.includes('gallview_loading_ori.gif')) {
					setTimeout(() => {
						img.src = originalSrc;
						img.classList.remove('lazy');
						// 디시인사이드 특유의 래퍼 숨김 해제
						if (img.parentElement && img.parentElement.style.display === 'none') {
							img.parentElement.style.display = '';
						}
					}, Math.min(index * 50, 3000)); // 최대 3초 내로 모든 로드를 분산 트리거
				}
			});
		});

		return filtered;
	}
}
main();


});

define("tampermonkey_grants", function() { Object.assign(this.window, { GM, unsafeWindow }); });
requirejs.config({ deps: ["tampermonkey_grants"] });
load()

async function load() {
  const links = GM.info.script.resources.filter(x => x.name.startsWith("link:"));
  await Promise.all(links.map(async ({ name }) => {
    const script = await GM.getResourceText(name)
    define(name.replace("link:", ""), Function("require", "exports", "module", script))
  }));
  require(["main"], () => {}, console.error);
}
