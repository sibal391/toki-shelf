// ==UserScript==
// @name           Toki Ad Remover
// @name:ko        토끼 광고 제거기
// @name:en        Toki Ad Remover
// @version        260530193510
// @description    Bypass aggressive anti-adblock solutions with lightweight DOM counting and payload spoofing. (AdGuard incompatible)
// @description:ko 서버가 요구하는 검증 페이로드를 직접 제출하여 가장 가볍게 안티 애드블록을 우회합니다. (애드가드 미사용 권장)
// @description:en Bypass aggressive anti-adblock solutions with lightweight DOM counting and payload spoofing. (AdGuard incompatible)
// @author         sena
// @include        *://sbxh*.com/*
// @include        *://*.sbxh*.com/*
// @run-at         document-start
// @grant          GM_addStyle
// @grant          unsafeWindow
// @license        MIT
// ==/UserScript==

(() => {
    'use strict';

    const win = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const hookedMap = new WeakMap();

    // toString 은닉을 위한 Proxy 훅을 최선두에 배치하여 감지 우회
    const originalToString = Function.prototype.toString;
    Function.prototype.toString = new Proxy(originalToString, {
        apply(target, thisArg, args) {
            if (hookedMap.has(thisArg)) {
                return hookedMap.get(thisArg);
            }
            return Reflect.apply(target, thisArg, args);
        }
    });
    hookedMap.set(Function.prototype.toString, "function toString() { [native code] }");

    const TARGET_MODAL_IDS = new Set(['ntk_blk_overlay', 'ntk_ad_allow_modal', 'ntk_ad_allow_overlay', 'ntk_devtools_overlay']);
    const BLOCKED_STORAGE_KEYS = new Set(['ntk_blk', 'ntk_dev_warn', 'ntk_dev_warn_reset_v2', '__ntk_ev_id', 'ntk_fp']);

    const setWindowFlag = (key, value) => {
        try { Object.defineProperty(win, key, { value, writable: true, configurable: true }); } catch (e) { console.debug(e); }
    };

    const setupStealthProxy = (obj, prop, handler) => {
        const original = obj[prop];
        if (!original) return;
        const proxy = new Proxy(original, handler);
        obj[prop] = proxy;
        hookedMap.set(proxy, `function ${prop}() { [native code] }`);
        return proxy;
    };

    const blockEvent = (e) => {
        e.stopImmediatePropagation();
        e.stopPropagation();
    };

    const restoreScroll = () => {
        document.documentElement?.style.removeProperty('overflow');
        document.body?.style.removeProperty('overflow');
    };

    const isAdElement = (el) => {
        if (!el || el.nodeType !== 1 || !el.closest) return false;
        return !!el.closest('[data-br="1"], [data-brs="header"], [data-bs="1"], [data-bp="1"]');
    };

    const setupSpoofedGetter = (obj, prop, fakeValue) => {
        const desc = Object.getOwnPropertyDescriptor(obj, prop);
        if (!desc || !desc.get) return;
        const proxyGet = new Proxy(desc.get, {
            apply(target, thisArg, args) {
                if (isAdElement(thisArg)) return fakeValue;
                return Reflect.apply(target, thisArg, args);
            }
        });
        hookedMap.set(proxyGet, `function get ${prop}() { [native code] }`);
        Object.defineProperty(obj, prop, { get: proxyGet, set: desc.set, configurable: true });
    };

    const setupDevToolsSpoof = (prop, fallbackProp) => {
        let currentObj = win;
        let desc = null;
        let owner = null;

        while (currentObj) {
            desc = Object.getOwnPropertyDescriptor(currentObj, prop);
            if (desc) {
                owner = currentObj;
                break;
            }
            currentObj = Object.getPrototypeOf(currentObj);
        }

        if (!desc || !desc.get) return;

        const proxyGet = new Proxy(desc.get, {
            apply() { return win[fallbackProp]; }
        });
        hookedMap.set(proxyGet, `function get ${prop}() { [native code] }`);
        Object.defineProperty(owner, prop, { get: proxyGet, set: desc.set, configurable: true });
    };

    const adStyles = `
        div[data-br="1"], div[data-brs="header"], button[data-bs="1"], button[data-bp="1"] {
            height: 1px !important;
            width: 1px !important;
            overflow: hidden !important;
            opacity: 0.0001 !important;
            pointer-events: none !important;
            position: absolute !important;
            z-index: -9999 !important;
        }
    `;

    if (typeof GM_addStyle !== 'undefined') {
        GM_addStyle(adStyles);
    } else {
        const style = document.createElement('style');
        style.textContent = adStyles;
        document.documentElement?.appendChild(style) || document.head?.appendChild(style);
    }

        const applyWindowSpoof = () => {
        const html = document.documentElement;
        if (!html) return;

        const ab = html.getAttribute('data-ab');
        const rb = html.getAttribute('data-rb');
        const keys = [ab, rb, '__bSeen'].filter(Boolean);

        keys.forEach(key => {
            try {
                if (win[key] !== 24) {
                    Object.defineProperty(win, key, {
                        get() { return 24; },
                        set(val) { /* Ignore updates to maintain spoofed value */ },
                        configurable: true
                    });
                }
            } catch (error) {
                console.error(`[Toki_Ad_Remover] Failed to spoof global property: ${key}`, error);
            }
        });
    };

    const attrObserver = new MutationObserver(() => {
        applyWindowSpoof();
    });

    if (document.documentElement) {
        attrObserver.observe(document.documentElement, { attributes: true });
        applyWindowSpoof();
    } else {
        const docObserver = new MutationObserver(() => {
            if (document.documentElement) {
                attrObserver.observe(document.documentElement, { attributes: true });
                applyWindowSpoof();
                docObserver.disconnect();
            }
        });
        docObserver.observe(document, { childList: true, subtree: true });
    }

    const checkAndRemoveBlockModal = (node) => {
        if (!node || node.nodeType !== 1) return;

        const text = node.textContent || '';
        const hasBlockSignatures = text.includes('ntk01@proton.me') ||
                                   text.includes('광고 차단이 감지되었습니다') ||
                                   text.includes('우회 스크립트가 감지');

        if (hasBlockSignatures) {
            console.warn('[Toki_Ad_Remover] Block modal detected. Initiating removal process.');
            let modal = node;

            // Traverse up to find the root modal container just below body or documentElement
            while (modal.parentElement && modal.parentElement !== document.body && modal.parentElement !== document.documentElement) {
                modal = modal.parentElement;
            }

            try {
                if (modal && modal.remove) {
                    modal.remove();
                }
                if (typeof restoreScroll === 'function') {
                    restoreScroll();
                }
            } catch (error) {
                console.error('[Toki_Ad_Remover] Exception occurred while removing block modal.', error);
            }
        }
    };

    const modalObserver = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            mutation.addedNodes.forEach((node) => {
                if (node.nodeType === 1) {
                    checkAndRemoveBlockModal(node);
                }
            });
            if (mutation.type === 'characterData' || mutation.type === 'childList') {
                checkAndRemoveBlockModal(mutation.target);
            }
        });
    });

    if (document.documentElement) {
        modalObserver.observe(document.documentElement, {
            childList: true,
            subtree: true,
            characterData: true
        });
    } else {
        const initObserver = new MutationObserver(() => {
            if (document.documentElement) {
                modalObserver.observe(document.documentElement, {
                    childList: true,
                    subtree: true,
                    characterData: true
                });
                initObserver.disconnect();
            }
        });
        initObserver.observe(document, { childList: true, subtree: true });
    }

    setWindowFlag('__ntk_ib_ok', 1);
    setWindowFlag('__ntk_ib_loaded', 1);

    try {
        Object.defineProperty(win, '__ntk_ai_tampered', {
            get() { return 0; },
            set(val) { /* Ignore */ },
            configurable: true
        });
    } catch (e) { console.debug(e); }

    try {
        const originalConsoleWarn = win.console.warn;
        win.console.warn = function(...args) {
            if (args.length > 0 && typeof args[0] === 'string' && args[0].includes("You don't have permission to use DEVTOOL!")) {
                throw new Error("DevTools detection neutralized by Sena");
            }
            return originalConsoleWarn.apply(this, args);
        };
        hookedMap.set(win.console.warn, "function warn() { [native code] }");

        const hrefDesc = Object.getOwnPropertyDescriptor(win.Location.prototype, 'href');
        if (hrefDesc && hrefDesc.set) {
            const originalHrefSet = hrefDesc.set;
            Object.defineProperty(win.Location.prototype, 'href', {
                set(url) {
                    if (typeof url === 'string' && (url.includes('theajack.github.io') || url.includes('google.com'))) {
                        return;
                    }
                    return originalHrefSet.call(this, url);
                },
                get: hrefDesc.get,
                configurable: true
            });
        }

        const originalReplace = win.Location.prototype.replace;
        if (originalReplace) {
            win.Location.prototype.replace = function(url) {
                if (typeof url === 'string' && (url.includes('theajack.github.io') || url.includes('google.com'))) {
                    return;
                }
                return originalReplace.apply(this, arguments);
            };
            hookedMap.set(win.Location.prototype.replace, "function replace() { [native code] }");
        }
    } catch (e) { console.debug(e); }

    win.stop = function() {};
    hookedMap.set(win.stop, "function stop() { [native code] }");

    // --- Layout & Computed Style Spoofing ---
    if (win.HTMLElement) {
        setupSpoofedGetter(win.HTMLElement.prototype, 'offsetHeight', 50);
        setupSpoofedGetter(win.HTMLElement.prototype, 'offsetWidth', 200);
    } else {
        setupSpoofedGetter(win.Element.prototype, 'offsetHeight', 50);
        setupSpoofedGetter(win.Element.prototype, 'offsetWidth', 200);
    }

    if (win.HTMLImageElement) {
        setupSpoofedGetter(win.HTMLImageElement.prototype, 'naturalWidth', 200);
        setupSpoofedGetter(win.HTMLImageElement.prototype, 'naturalHeight', 50);

        const completeDesc = Object.getOwnPropertyDescriptor(win.HTMLImageElement.prototype, 'complete');
        if (completeDesc && completeDesc.get) {
            const proxyCompleteGet = new Proxy(completeDesc.get, {
                apply(target, thisArg, args) {
                    if (isAdElement(thisArg)) {
                        // 텔레메트리 비콘(/api/m/i) 요청은 네트워크 응답을 진짜로 기다리도록 원본 반환
                        if (typeof thisArg.src === 'string' && thisArg.src.includes('/api/m/i')) {
                            return Reflect.apply(target, thisArg, args);
                        }
                        // 그 외 단순 렌더링용 광고 이미지는 즉시 완료된 것으로 속여 렌더링 스킵 유도
                        return true;
                    }
                    return Reflect.apply(target, thisArg, args);
                }
            });
            hookedMap.set(proxyCompleteGet, "function get complete() { [native code] }");
            Object.defineProperty(win.HTMLImageElement.prototype, 'complete', {
                get: proxyCompleteGet,
                configurable: true,
                enumerable: completeDesc.enumerable
            });
        }
    }

    setupDevToolsSpoof('outerWidth', 'innerWidth');
    setupDevToolsSpoof('outerHeight', 'innerHeight');

    let adCounter = 0;
    const rectMap = new WeakMap();

    const getSpoofRect = (el) => {
        let rect = rectMap.get(el);
        if (!rect) {
            adCounter++;
            const x = 10 + (adCounter * 20);
            const y = 10 + (adCounter * 20);
            if (typeof DOMRect !== 'undefined') {
                rect = new DOMRect(x, y, 200, 50);
            } else {
                rect = { x, y, width: 200, height: 50, top: y, right: x + 200, bottom: y + 50, left: x, toJSON() { return this; } };
            }
            rectMap.set(el, rect);
        }
        return rect;
    };

    const getSpoofRectList = (el) => {
        const rect = getSpoofRect(el);
        const arr = [rect];
        arr.item = function(i) { return this[i] || null; };
        return arr;
    };

    setupStealthProxy(win.Element.prototype, 'getBoundingClientRect', {
        apply(target, thisArg, args) {
            if (isAdElement(thisArg)) return getSpoofRect(thisArg);
            return Reflect.apply(target, thisArg, args);
        }
    });

    setupStealthProxy(win.Element.prototype, 'getClientRects', {
        apply(target, thisArg, args) {
            if (isAdElement(thisArg)) return getSpoofRectList(thisArg);
            return Reflect.apply(target, thisArg, args);
        }
    });

    const origCheckVisibility = win.Element.prototype.checkVisibility;
    if (origCheckVisibility) {
        setupStealthProxy(win.Element.prototype, 'checkVisibility', {
            apply(target, thisArg, args) {
                if (isAdElement(thisArg)) return true;
                return Reflect.apply(target, thisArg, args);
            }
        });
    }

    const OriginalIO = win.IntersectionObserver;
    if (OriginalIO) {
        win.IntersectionObserver = new Proxy(OriginalIO, {
            construct(target, args) {
                const callback = args[0];
                const newCallback = function(entries, observer) {
                    entries.forEach(entry => {
                        if (isAdElement(entry.target)) {
                            Object.defineProperty(entry, 'isIntersecting', { value: true, configurable: true });
                            Object.defineProperty(entry, 'intersectionRatio', { value: 1, configurable: true });
                            Object.defineProperty(entry, 'intersectionRect', { value: entry.boundingClientRect, configurable: true });
                            Object.defineProperty(entry, 'isVisible', { value: true, configurable: true });
                        }
                    });
                    return Reflect.apply(callback, this, [entries, observer]);
                };
                args[0] = newCallback;
                return Reflect.construct(target, args);
            }
        });
        hookedMap.set(win.IntersectionObserver, "function IntersectionObserver() { [native code] }");
    }

    const origElementFromPoint = Document.prototype.elementFromPoint;
    if (origElementFromPoint) {
        Document.prototype.elementFromPoint = function(x, y) {
            const ads = document.querySelectorAll('[data-br="1"], [data-brs="header"], [data-bs="1"], [data-bp="1"]');
            for (let i = 0; i < ads.length; i++) {
                const ad = ads[i];
                const rect = getSpoofRect(ad);
                if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) {
                    return ad;
                }
            }
            return origElementFromPoint.call(this, x, y);
        };
        hookedMap.set(Document.prototype.elementFromPoint, "function elementFromPoint() { [native code] }");
    }

    const origElementsFromPoint = Document.prototype.elementsFromPoint;
    if (origElementsFromPoint) {
        Document.prototype.elementsFromPoint = function(x, y) {
            const hits = [];
            const ads = document.querySelectorAll('[data-br="1"], [data-brs="header"], [data-bs="1"], [data-bp="1"]');
            for (let i = 0; i < ads.length; i++) {
                const ad = ads[i];
                const rect = getSpoofRect(ad);
                if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) {
                    hits.push(ad);
                }
            }
            const realHits = origElementsFromPoint.call(this, x, y);
            return hits.concat(realHits);
        };
        hookedMap.set(Document.prototype.elementsFromPoint, "function elementsFromPoint() { [native code] }");
    }


    setupStealthProxy(win, 'getComputedStyle', {
        apply(target, thisArg, args) {
            const el = args[0];
            const realStyle = Reflect.apply(target, thisArg, args);
            if (!isAdElement(el)) return realStyle;

            const spoofedValues = {
                'opacity': '1',
                'display': 'block',
                'visibility': 'visible',
                'position': 'static',
                'height': '50px',
                'width': '200px',
                'z-index': '1',
                'zIndex': '1',
                'overflow': 'visible',
                'overflowX': 'visible',
                'overflowY': 'visible',
                'pointer-events': 'auto',
                'pointerEvents': 'auto',
                'filter': 'none',
                'transform': 'none'
            };

            return new Proxy(realStyle, {
                get(t, p) {
                    if (p in spoofedValues) return spoofedValues[p];
                    if (p === 'getPropertyValue') {
                        const gpv = function(propName) {
                            if (propName in spoofedValues) return spoofedValues[propName];
                            return typeof t.getPropertyValue === 'function' ? t.getPropertyValue(propName) : '';
                        };
                        hookedMap.set(gpv, "function getPropertyValue() { [native code] }");
                        return gpv;
                    }
                    const val = Reflect.get(t, p);
                    return typeof val === 'function' ? val.bind(t) : val;
                }
            });
        }
    });

    const devToolKeys = new Set(['i', 'j', 'c', 'k', 'e', 'm', 'p']);
    const ctrlOnlyKeys = new Set(['u', 's']);

    win.addEventListener('keydown', (e) => {
        const key = (e.key || '').toLowerCase();
        const isDevToolCombo =
            e.key === 'F12' || e.code === 'F12' ||
            ((e.ctrlKey || e.metaKey) && e.shiftKey && devToolKeys.has(key)) ||
            (e.metaKey && e.altKey && devToolKeys.has(key)) ||
            ((e.ctrlKey || e.metaKey) && ctrlOnlyKeys.has(key));
        if (isDevToolCombo) {
            blockEvent(e);
        }
    }, { capture: true });

    win.addEventListener('contextmenu', blockEvent, { capture: true });

    win.addEventListener('mousedown', (e) => {
        if (e.button === 2) {
            blockEvent(e);
        }
    }, { capture: true });

    win.addEventListener('dragstart', blockEvent, { capture: true });

    // --- Anti-Debugger Bypass ---
    const stripDebugger = (str) => typeof str === 'string' ? str.replace(/debugger\s*;?/g, '') : str;

    const sanitizeDebuggerArgs = (args) => {
        if (args.length > 0 && typeof args[args.length - 1] === 'string') {
            if (args[args.length - 1].includes('debugger')) {
                const newArgs = [...args];
                newArgs[newArgs.length - 1] = stripDebugger(newArgs[newArgs.length - 1]);
                return newArgs;
            }
        }
        return args;
    };

    const originalBlob = win.Blob;
    if (originalBlob) {
        win.Blob = new Proxy(originalBlob, {
            construct(target, args) {
                if (args[0] && Array.isArray(args[0])) {
                    args[0] = args[0].map(part => stripDebugger(part));
                }
                return Reflect.construct(target, args);
            }
        });
        hookedMap.set(win.Blob, "function Blob() { [native code] }");
    }

    const debuggerBlockerHandler = {
        apply(target, thisArg, args) {
            return Reflect.apply(target, thisArg, sanitizeDebuggerArgs(args));
        },
        construct(target, args) {
            return Reflect.construct(target, sanitizeDebuggerArgs(args));
        }
    };

    const originalFunction = win.Function;
    win.Function = new Proxy(originalFunction, debuggerBlockerHandler);
    hookedMap.set(win.Function, "function Function() { [native code] }");
    win.Function.prototype.constructor = win.Function;

    if (win.eval) {
        win.eval = new Proxy(win.eval, debuggerBlockerHandler);
        hookedMap.set(win.eval, "function eval() { [native code] }");
    }

    const origFuncToString = win.Function.prototype.toString;
    const timerDebuggerBlocker = {
        apply(target, thisArg, args) {
            if (args.length > 0) {
                if (typeof args[0] === 'string' && args[0].includes('debugger')) {
                    args[0] = stripDebugger(args[0]);
                } else if (typeof args[0] === 'function') {
                    try {
                        const fnStr = origFuncToString.call(args[0]);
                        if (fnStr.includes('debugger')) {
                            args[0] = function() {};
                        } else if (fnStr.includes('isSuspend') && fnStr.includes('ondevtoolclose')) {
                            args[0] = function() {};
                        } else if (fnStr.includes('auto:formatters') || (fnStr.includes('console.log({})') && fnStr.includes('console.clear()'))) {
                            args[0] = function() {};
                        }
                    } catch (e) { /* ignore */ }
                }
            }
            return Reflect.apply(target, thisArg, args);
        }
    };
    setupStealthProxy(win, 'setTimeout', timerDebuggerBlocker);
    setupStealthProxy(win, 'setInterval', timerDebuggerBlocker);
    setupStealthProxy(win.Function.prototype, 'toString', {
        apply(target, thisArg, args) {
            if (hookedMap.has(thisArg)) {
                return hookedMap.get(thisArg);
            }
            return Reflect.apply(target, thisArg, args);
        }
    });

    // --- Network Telemetry & Block Check Spoofing ---
    const originalSendBeacon = win.navigator.sendBeacon;
    if (originalSendBeacon) {
        win.navigator.sendBeacon = function(url, data) {
            if (typeof url === 'string' && (url.includes('/api/dev-block') || url.includes('/api/m/ev'))) {
                console.warn('[Toki_Ad_Remover] Blocked outgoing telemetry beacon:', url);
                return true; // Fake success to prevent retries
            }
            return originalSendBeacon.apply(this, arguments);
        };
        hookedMap.set(win.navigator.sendBeacon, "function sendBeacon() { [native code] }");
    }

    const originalFetch = win.fetch;
    if (originalFetch) {
        win.fetch = async function(...args) {
            const url = typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');

            // 1. 서버로 보내는 탐지 신고 요청 차단 (Drop)
            if (url.includes('/api/dev-block') || url.includes('/api/m/ev')) {
                console.warn('[Toki_Ad_Remover] Blocked outgoing telemetry fetch:', url);
                return new Response(JSON.stringify({ success: true, ok: true }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            // 2. 서버의 차단 여부 확인 요청을 항상 '차단 안 됨'으로 위조 (Spoof)
            if (url.includes('/api/me/block-check')) {
                console.warn('[Toki_Ad_Remover] Spoofing block-check response to false:', url);
                return new Response(JSON.stringify({ blocked: false }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            const response = await originalFetch.apply(this, args);



            return response;
        };
        hookedMap.set(win.fetch, "function fetch() { [native code] }");
    }

    // 3. Image Beacon 리포트 차단 (Image.prototype.src setter hook)
    try {
        const imgProto = win.HTMLImageElement?.prototype || Object.getPrototypeOf(document.createElement('img'));
        const srcDesc = Object.getOwnPropertyDescriptor(imgProto, 'src');
        if (srcDesc && srcDesc.set) {
            const originalSrcSet = srcDesc.set;
            Object.defineProperty(imgProto, 'src', {
                set(url) {
                    if (typeof url === 'string' && url.includes('/api/m/ev')) {
                        console.warn('[Toki_Ad_Remover] Blocked outgoing Image telemetry beacon:', url);
                        return; // 차단
                    }
                    return originalSrcSet.call(this, url);
                },
                get: srcDesc.get,
                configurable: true
            });
        }
    } catch (e) {
        console.error('[Toki_Ad_Remover] Failed to hook Image.prototype.src', e);
    }

    // --- WebAssembly 텔레메트리 및 차단 보고 함수 우회 훅 ---
    try {
        if (win.WebAssembly) {
            const proxyWasmInstance = (instance) => {
                if (instance && instance.exports) {
                    const originalExports = instance.exports;
                    const proxiedExports = new Proxy(originalExports, {
                        get(target, prop, receiver) {
                            if (prop === '__i2' || prop === '__i3' || prop === '__i6') {
                                const noop = function() {
                                    console.warn(`[Toki_Ad_Remover] WASM ${prop} execution suppressed.`);
                                };
                                hookedMap.set(noop, `function ${prop}() { [native code] }`);
                                return noop;
                            }
                            if (prop === '__i5') {
                                const tr = function() { return true; };
                                hookedMap.set(tr, `function ${prop}() { [native code] }`);
                                return tr;
                            }
                            const val = Reflect.get(target, prop, receiver);
                            return typeof val === 'function' ? val.bind(target) : val;
                        }
                    });

                    // Return instance with proxied exports
                    return new Proxy(instance, {
                        get(target, prop, receiver) {
                            if (prop === 'exports') return proxiedExports;
                            const val = Reflect.get(target, prop, receiver);
                            return typeof val === 'function' ? val.bind(target) : val;
                        }
                    });
                }
                return instance;
            };

            const originalInstantiate = win.WebAssembly.instantiate;
            win.WebAssembly.instantiate = new Proxy(originalInstantiate, {
                apply(target, thisArg, args) {
                    return Reflect.apply(target, thisArg, args).then(result => {
                        if (result && result.instance) {
                            result.instance = proxyWasmInstance(result.instance);
                        } else if (result && result.exports) {
                            return proxyWasmInstance(result);
                        }
                        return result;
                    });
                }
            });
            hookedMap.set(win.WebAssembly.instantiate, "function instantiate() { [native code] }");

            const originalInstantiateStreaming = win.WebAssembly.instantiateStreaming;
            if (originalInstantiateStreaming) {
                win.WebAssembly.instantiateStreaming = new Proxy(originalInstantiateStreaming, {
                    apply(target, thisArg, args) {
                        return Reflect.apply(target, thisArg, args).then(result => {
                            if (result && result.instance) {
                                result.instance = proxyWasmInstance(result.instance);
                            }
                            return result;
                        });
                    }
                });
                hookedMap.set(win.WebAssembly.instantiateStreaming, "function instantiateStreaming() { [native code] }");
            }
        }
    } catch (e) {
        console.error('[Toki_Ad_Remover] Failed to set up WebAssembly hooks:', e);
    }

    // --- 차단된 스토리지 / 쿠키 방어막 ---
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
        if (BLOCKED_STORAGE_KEYS.has(key)) return;
        return originalSetItem.call(this, key, value);
    };

    const hookDocumentSetter = (prop, interceptorCallback) => {
        const desc = Object.getOwnPropertyDescriptor(Document.prototype, prop) ||
                     Object.getOwnPropertyDescriptor(HTMLDocument.prototype, prop);
        if (desc && desc.set) {
            const originalSet = desc.set;
            Object.defineProperty(document, prop, {
                set(val) {
                    if (interceptorCallback(val)) return;
                    originalSet.call(this, val);
                },
                get: desc.get,
                configurable: true
            });
        }
    };

    hookDocumentSetter('cookie', (val) => {
        const strVal = String(val);
        for (const key of BLOCKED_STORAGE_KEYS) {
            if (strVal.indexOf(`${key}=`) !== -1) return true;
        }
        return false;
    });

    hookDocumentSetter('title', (val) => typeof val === 'string' && (val.includes('접근 차단') || val.includes('광고 차단')));

    const originalIDBPut = typeof IDBObjectStore !== 'undefined' ? IDBObjectStore.prototype.put : null;
    if (originalIDBPut) {
        IDBObjectStore.prototype.put = function(item, key) {
            if (BLOCKED_STORAGE_KEYS.has(item) || BLOCKED_STORAGE_KEYS.has(key)) return {};
            return originalIDBPut.apply(this, arguments);
        };
    }

    // --- 모달 차단 및 강제 스크롤 제어 ---
    const isBlockModal = (node) => {
        if (!node || node.nodeType !== 1) return false;
        const id = node.id || '';
        const zIndex = node.style?.zIndex || '';
        return TARGET_MODAL_IDS.has(id) || zIndex === '2147483647' || zIndex === '999999';
    };

    const originalAppendChild = win.Node.prototype.appendChild;
    const hideBlockModalStealthy = (node) => {
        restoreScroll();
        try {
            node.style.setProperty('position', 'fixed', 'important');
            node.style.setProperty('z-index', '2147483647', 'important');
            node.style.setProperty('display', 'block', 'important');
            node.style.setProperty('visibility', 'visible', 'important');
            node.style.setProperty('opacity', '1', 'important');
            node.style.setProperty('pointer-events', 'auto', 'important');
            node.style.setProperty('left', '-99999px', 'important');
            node.style.setProperty('top', '-99999px', 'important');
            node.style.setProperty('width', '10px', 'important');
            node.style.setProperty('height', '10px', 'important');
            node.style.setProperty('overflow', 'hidden', 'important');
        } catch (e) {
            console.debug(e);
        }
        return node;
    };

    win.Node.prototype.appendChild = function(node) {
        if (isBlockModal(node)) return originalAppendChild.call(this, hideBlockModalStealthy(node));
        return originalAppendChild.call(this, node);
    };

    const originalSetProperty = win.CSSStyleDeclaration.prototype.setProperty;
    win.CSSStyleDeclaration.prototype.setProperty = function(property, value, priority) {
        if (property === 'overflow' && value === 'hidden' && priority === 'important') {
            if (this === document.body?.style || this === document.documentElement?.style) {
                return;
            }
        }
        return originalSetProperty.call(this, property, value, priority);
    };

    const originalInsertBefore = win.Node.prototype.insertBefore;
    win.Node.prototype.insertBefore = function(node, child) {
        if (isBlockModal(node)) return originalInsertBefore.call(this, hideBlockModalStealthy(node), child);
        return originalInsertBefore.call(this, node, child);
    };

    const onReady = () => {
        TARGET_MODAL_IDS.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.remove();
        });
        restoreScroll();
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', onReady);
    } else {
        onReady();
    }

})();