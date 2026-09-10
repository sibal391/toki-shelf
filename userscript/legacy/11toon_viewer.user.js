// ==UserScript==
// @name           11툰 뷰어
// @name:ko        11툰 뷰어
// @name:en        11toon viewer
// @description    i,j,k 키를 눌러보세요
// @description:ko i,j,k 키를 눌러보세요
// @description:en press i to open
// @version        260428001500
// @match          https://*.com/bbs/*
// @match          https://*.net/bbs/*
// @author         Miyu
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
// payload: unsafeWindow.process={env:{NODE_ENV:"production"}}
// @resource       link:vcv-inject-node-env     data:text/plain;base64,dW5zYWZlV2luZG93LnByb2Nlc3M9e2Vudjp7Tk9ERV9FTlY6InByb2R1Y3Rpb24ifX0=
// @resource       link:vim_comic_viewer        file:///C:/Users/aeg95/Downloads/Projects/TamperViewer/libraries/vim_comic_viewer.custom.js
// @resource       overlayscrollbars-css        https://cdn.jsdelivr.net/npm/overlayscrollbars@2.10.0/styles/overlayscrollbars.min.css
// @resource       react-toastify-css           https://cdn.jsdelivr.net/npm/react-toastify@10.0.5/dist/ReactToastify.css
// ==/UserScript==
"use strict";

let currentController = null;

function showToast(message) {
    let toast = document.getElementById("viewer-toast");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "viewer-toast";
        toast.className = "viewer-toast";
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    
    if (toast.timeoutId) clearTimeout(toast.timeoutId);
    toast.timeoutId = setTimeout(() => {
        toast.classList.remove("show");
    }, 2000);
}

function saveViewerState() {
    const isViewerActive = document.querySelector("div[data-overlayscrollbars-viewport]") !== null;
    if (isViewerActive) {
        sessionStorage.setItem("auto_open_viewer", "true");
    }
}

function goPreviousEpisode() {
    saveViewerState();
    const btn = document.querySelector(".left-episode.prev");
    if (btn) {
        btn.click();
        return true;
    }
    showToast("이전 화가 없습니다.");
    return false;
}

function goNextEpisode() {
    saveViewerState();
    const btn = document.querySelector(".right-episode.next");
    if (btn) {
        btn.click();
        return true;
    }
    showToast("다음 화가 없습니다.");
    return false;
}

function registerGlobalHotkeys() {
    addEventListener("keydown", (event) => {
        const { ctrlKey, shiftKey, altKey } = event;
        if (ctrlKey || shiftKey || altKey) return;
        
        const target = event.target;
        if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) return;
        
        const isViewerActive = document.querySelector("div[data-overlayscrollbars-viewport]") !== null;
        if (isViewerActive) return;

        let handled = false;
        switch (event.key) {
            case "h":
            case "ArrowLeft":
                handled = goPreviousEpisode();
                break;
            case "l":
            case "ArrowRight":
            case "w":
                handled = goNextEpisode();
                break;
        }
        
        if (handled) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, { capture: true });
}

registerGlobalHotkeys();

define("main", (require, exports, module) => {
    const vim_comic_viewer = require("vim_comic_viewer");

    async function main() {
        const source = await comicSource();
        if (!source || source.length === 0) return; 
        
        injectWebtoonCss();
        registerEpisodeNavigator();
        
        const controller = await (0, vim_comic_viewer.initialize)({
            source: () => source.map((url) => () => createImage(url)),
            onPreviousSeries: goPreviousEpisode,
            onNextSeries: goNextEpisode
        });

        currentController = controller;
        injectViewerButton(controller);
        
        // Simple Restore Logic
        const shouldOpen = sessionStorage.getItem("auto_open_viewer");
        if (shouldOpen === "true") {
            sessionStorage.removeItem("auto_open_viewer");
            controller.setImmersive(true);
        }
    }

    function injectViewerButton(controller) {
        const container = document.querySelector(".updown-btn");
        if (!container) return;
        
        const wrapper = document.createElement("div");
        wrapper.innerHTML = `<button style="border:4px solid #000; border-radius:8px; padding:2px 9px; background:#fff; font-weight:bold; color:#000; cursor:pointer;" class="btn btn-primary btn-lg">뷰어<br>모드</button>`;
        
        const btn = wrapper.firstElementChild;
        btn.addEventListener("click", async () => {
            await controller.setImmersive(true);
        });
        
        container.prepend(wrapper);
    }

    async function comicSource() {
        const img_list = typeof unsafeWindow !== "undefined" ? unsafeWindow.img_list : undefined;
        const img_list_2 = typeof unsafeWindow !== "undefined" ? unsafeWindow.img_list_2 : undefined;
        const urls = (img_list && img_list.length > 0) ? img_list : (img_list_2 || []);
        return urls;
    }

    function registerEpisodeNavigator() {
        addEventListener("keydown", async (event) => {
            const { ctrlKey, shiftKey, altKey } = event;
            if (ctrlKey || shiftKey || altKey || vim_comic_viewer.utils.isTyping(event)) return;
            switch (event.key) {
                case "t":
                    document.getElementById("contents-wrapper")?.scrollIntoView({ block: "start" });
                    break;
                case "m":
                    document.querySelector(".cmt_btn")?.scrollIntoView({ block: "center" });
                    break;
            }
        });
    }

    function injectWebtoonCss() {
        const style = document.createElement("style");
        style.innerHTML = `
            body.webtoon-mode-active img[src] {
                height: auto !important;
                width: auto !important;
                max-width: 100% !important;
                display: block !important;
                margin: 0 auto !important;
                object-fit: contain !important;
                image-rendering: -webkit-optimize-contrast;
            }
            body.webtoon-mode-active div[data-overlayscrollbars-viewport] > div > div > div {
                height: auto !important;
                min-height: 0 !important;
                display: block !important;
                padding: 0 !important;
                margin: 0 !important;
                font-size: 0 !important;
                line-height: 0 !important;
                background: none !important;
            }
            body.webtoon-mode-active div[data-overlayscrollbars-viewport] > div > div {
                display: block !important;
                padding: 0 !important;
                margin: 0 !important;
                line-height: 0 !important;
                font-size: 0 !important;
            }
            .viewer-toast {
                position: fixed;
                bottom: 20px;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(0, 0, 0, 0.8);
                color: white;
                padding: 10px 20px;
                border-radius: 20px;
                font-size: 14px;
                font-weight: bold;
                z-index: 999999;
                opacity: 0;
                transition: opacity 0.3s ease-in-out;
                pointer-events: none;
            }
            .viewer-toast.show {
                opacity: 1;
            }
        `;
        document.head.appendChild(style);
    }

    function createImage(src) {
        const image = new Image();
        image.src = src;
        return image;
    }

    main();
});

define("tampermonkey_grants", function() { Object.assign(this.window, { GM, unsafeWindow }); });
requirejs.config({ deps: ["tampermonkey_grants"] });
load();

async function load() {
  const links = GM.info.script.resources.filter(x => x.name.startsWith("link:"));
  await Promise.all(links.map(async ({ name }) => {
    const script = await GM.getResourceText(name);
    define(name.replace("link:", ""), Function("require", "exports", "module", script));
  }));
  require(["main"], () => {}, console.error);
}
