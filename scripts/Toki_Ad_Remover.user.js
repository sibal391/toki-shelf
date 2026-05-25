// ==UserScript==
// @name           Toki Ad Remover
// @name:ko        토끼 광고 제거기
// @name:en        Toki Ad Remover
// @version        260525031000
// @description    Bypass aggressive anti-adblock solutions using native API spoofing, visual masking, and full DevTools unblocking. (AdGuard incompatible)
// @description:ko 네이티브 API 스푸핑, 시각적 마스크, 개발자도구 완전 해제를 사용하여 고도의 안티 애드블록 솔루션을 우회합니다. (애드가드 미사용 권장)
// @description:en Bypass aggressive anti-adblock solutions using native API spoofing, visual masking, and full DevTools unblocking. (AdGuard incompatible)
// @author         gemini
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

    // Visual Masking
    const isAdElement = (el) => {
        if (!el || el.nodeType !== 1 || !el.closest) return false;
        try {
            return el.closest('[data-br="1"], [data-brs="header"], [data-bs="1"], [data-bp="1"]') !== null;
        } catch (e) {
            return false;
        }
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

    // Pre-set Validation Flags
    try { Object.defineProperty(win, '__ntk_ib_ok', { value: 1, writable: true, configurable: true }); } catch {}
    try { Object.defineProperty(win, '__ntk_ib_loaded', { value: 1, writable: true, configurable: true }); } catch {}
    // Impression Pixel Spoofing (Handle Adblocker blocks)
    const OriginalImage = win.Image;
    win.Image = new Proxy(OriginalImage, {
        construct(target, args) {
            const img = Reflect.construct(target, args);
            img.addEventListener('error', (e) => {
                e.stopImmediatePropagation();
                setTimeout(() => {
                    try {
                        img.dispatchEvent(new Event('load'));
                    } catch (err) {}
                }, 10);
            });
            return img;
        }
    });
    hookedMap.set(win.Image, "function Image() { [native code] }");

    const originalCreateElement = win.Document.prototype.createElement;
    win.Document.prototype.createElement = new Proxy(originalCreateElement, {
        apply(target, thisArg, args) {
            const el = Reflect.apply(target, thisArg, args);
            if (args[0] && typeof args[0] === 'string' && args[0].toLowerCase() === 'img') {
                el.addEventListener('error', (e) => {
                    e.stopImmediatePropagation();
                    setTimeout(() => {
                        try { el.dispatchEvent(new Event('load')); } catch (err) {}
                    }, 10);
                });
            }
            return el;
        }
    });
    hookedMap.set(win.Document.prototype.createElement, "function createElement() { [native code] }");

    // Disable DevTools Formatters & window.stop()
    try {
        Object.defineProperty(win, 'devtoolsFormatters', {
            get() { return undefined; },
            set() { return true; },
            configurable: false
        });
    } catch {}

    win.stop = function() {};
    hookedMap.set(win.stop, "function stop() { [native code] }");

    // Event Unblocking (Absolute Capture Phase on Window)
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
            e.stopImmediatePropagation();
            e.stopPropagation();
        }
    }, { capture: true });

    win.addEventListener('contextmenu', (e) => {
        e.stopImmediatePropagation();
        e.stopPropagation();
    }, { capture: true });
    
    win.addEventListener('mousedown', (e) => {
        // Block site from detecting right clicks
        if (e.button === 2) {
            e.stopImmediatePropagation();
            e.stopPropagation();
        }
    }, { capture: true });

    win.addEventListener('dragstart', (e) => {
        e.stopImmediatePropagation();
        e.stopPropagation();
    }, { capture: true });

    // Blob & Worker Interception (Defeat Web Worker debugger loops)
    const originalBlob = win.Blob;
    if (originalBlob) {
        win.Blob = new Proxy(originalBlob, {
            construct(target, args) {
                if (args[0] && Array.isArray(args[0])) {
                    args[0] = args[0].map(part => {
                        if (typeof part === 'string') {
                            return part.replace(/debugger\s*;/g, '').replace(/debugger/g, '');
                        }
                        return part;
                    });
                }
                return Reflect.construct(target, args);
            }
        });
        hookedMap.set(win.Blob, "function Blob() { [native code] }");
    }

    // Stealth Proxy Engine
    const originalToString = win.Function.prototype.toString;
    win.Function.prototype.toString = new Proxy(originalToString, {
        apply(target, thisArg, args) {
            if (hookedMap.has(thisArg)) {
                return hookedMap.get(thisArg);
            }
            return Reflect.apply(target, thisArg, args);
        }
    });
    hookedMap.set(win.Function.prototype.toString, "function toString() { [native code] }");

    const setupStealthProxy = (obj, prop, handler) => {
        const original = obj[prop];
        if (!original) return;
        const proxy = new Proxy(original, handler);
        obj[prop] = proxy;
        hookedMap.set(proxy, `function ${prop}() { [native code] }`);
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

    // DevTools Viewport Spoofing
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

    setupDevToolsSpoof('outerWidth', 'innerWidth');
    setupDevToolsSpoof('outerHeight', 'innerHeight');

    // Time Delta & Debugger Bypass
    let timeOffset = 0;
    const originalDateNow = win.Date.now;
    const originalPerfNow = win.performance ? win.performance.now.bind(win.performance) : originalDateNow;

    let lastRealDate = originalDateNow();
    let lastRealPerf = originalPerfNow();

    const updateTimeOffset = (realDate, realPerf) => {
        const delta = realDate - lastRealDate;
        if (delta > 500) timeOffset += (delta - 16);
        lastRealDate = realDate;
        lastRealPerf = realPerf;
    };

    if (win.performance) {
        setupStealthProxy(win.performance, 'now', {
            apply(target, thisArg, args) {
                const currentPerf = Reflect.apply(target, thisArg, args);
                const currentDate = originalDateNow();
                updateTimeOffset(currentDate, currentPerf);
                return currentPerf - timeOffset;
            }
        });
    }

    const originalDate = win.Date;
    win.Date = new Proxy(originalDate, {
        construct(target, args) {
            if (args.length === 0) {
                const currentDate = originalDateNow();
                const currentPerf = originalPerfNow();
                updateTimeOffset(currentDate, currentPerf);
                return Reflect.construct(target, [currentDate - timeOffset]);
            }
            return Reflect.construct(target, args);
        },
        apply(target, thisArg, args) {
            return Reflect.apply(target, thisArg, args);
        }
    });
    hookedMap.set(win.Date, "function Date() { [native code] }");

    win.Date.now = new Proxy(originalDateNow, {
        apply(target, thisArg, args) {
            const currentDate = Reflect.apply(target, thisArg, args);
            const currentPerf = originalPerfNow();
            updateTimeOffset(currentDate, currentPerf);
            return currentDate - timeOffset;
        }
    });
    hookedMap.set(win.Date.now, "function now() { [native code] }");

    // Console & Evaluation Protection
    ['log', 'debug', 'info', 'warn', 'error', 'dir', 'table'].forEach(method => {
        if (win.console && win.console[method]) {
            setupStealthProxy(win.console, method, {
                apply(target, thisArg, args) {
                    const safeArgs = args.map(arg => {
                        if (typeof arg === 'object' && arg !== null || typeof arg === 'function') {
                            try { return Object.prototype.toString.call(arg); }
                            catch (e) { return '[object Object]'; }
                        }
                        return arg;
                    });
                    return Reflect.apply(target, thisArg, safeArgs);
                }
            });
        }
    });
    


    const debuggerBlockerHandler = {
        apply(target, thisArg, args) {
            if (args.length > 0 && typeof args[args.length - 1] === 'string') {
                if (args[args.length - 1].includes('debugger')) {
                    const newArgs = [...args];
                    newArgs[newArgs.length - 1] = newArgs[newArgs.length - 1].replace(/debugger\s*;/g, '').replace(/debugger/g, '');
                    return Reflect.apply(target, thisArg, newArgs);
                }
            }
            return Reflect.apply(target, thisArg, args);
        },
        construct(target, args) {
            if (args.length > 0 && typeof args[args.length - 1] === 'string') {
                if (args[args.length - 1].includes('debugger')) {
                    const newArgs = [...args];
                    newArgs[newArgs.length - 1] = newArgs[newArgs.length - 1].replace(/debugger\s*;/g, '').replace(/debugger/g, '');
                    return Reflect.construct(target, newArgs);
                }
            }
            return Reflect.construct(target, args);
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

    const timerDebuggerBlocker = {
        apply(target, thisArg, args) {
            if (args.length > 0) {
                if (typeof args[0] === 'string' && args[0].includes('debugger')) {
                    args[0] = args[0].replace(/debugger\s*;/g, '').replace(/debugger/g, '');
                } else if (typeof args[0] === 'function') {
                    try {
                        const fnStr = originalToString.call(args[0]);
                        if (fnStr.includes('debugger')) args[0] = function() {};
                    } catch (e) {}
                }
            }
            return Reflect.apply(target, thisArg, args);
        }
    };
    setupStealthProxy(win, 'setTimeout', timerDebuggerBlocker);
    setupStealthProxy(win, 'setInterval', timerDebuggerBlocker);

    // DOM & Layout Spoofing
    setupSpoofedGetter(win.Element.prototype, 'offsetHeight', 50);
    setupSpoofedGetter(win.Element.prototype, 'offsetWidth', 200);
    setupSpoofedGetter(win.HTMLImageElement.prototype, 'naturalWidth', 200);
    setupSpoofedGetter(win.HTMLImageElement.prototype, 'naturalHeight', 50);
    setupSpoofedGetter(win.HTMLImageElement.prototype, 'complete', true);

    const spoofRect = { x: 10, y: 10, width: 200, height: 50, top: 10, right: 210, bottom: 60, left: 10 };

    setupStealthProxy(win.Element.prototype, 'getBoundingClientRect', {
        apply(target, thisArg, args) {
            if (isAdElement(thisArg)) return spoofRect;
            return Reflect.apply(target, thisArg, args);
        }
    });

    setupStealthProxy(win.Element.prototype, 'getClientRects', {
        apply(target, thisArg, args) {
            if (isAdElement(thisArg)) return [spoofRect];
            return Reflect.apply(target, thisArg, args);
        }
    });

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

    // Shadow DOM Neutralization
    const shadowRoots = new WeakMap();
    setupStealthProxy(win.Element.prototype, 'attachShadow', {
        apply(target, thisArg, args) {
            if (args[0] && args[0].mode === 'closed') {
                args[0] = Object.assign({}, args[0], { mode: 'open' });
            }
            const root = Reflect.apply(target, thisArg, args);
            shadowRoots.set(thisArg, root);
            return root;
        }
    });

    // Canvas Pixel-Verification Bypass
    setupStealthProxy(win.CanvasRenderingContext2D.prototype, 'getImageData', {
        apply(target, thisArg, args) {
            const imageData = Reflect.apply(target, thisArg, args);
            let isBlank = true;

            const sampleLimit = Math.min(imageData.data.length, 400);
            for (let i = 0; i < sampleLimit; i += 4) {
                if (imageData.data[i + 3] !== 0) {
                    isBlank = false;
                    break;
                }
            }

            if (isBlank) {
                const data = imageData.data;
                for (let i = 0; i < data.length; i += 4) {
                    data[i] = Math.floor(Math.random() * 255);
                    data[i + 1] = Math.floor(Math.random() * 255);
                    data[i + 2] = Math.floor(Math.random() * 255);
                    data[i + 3] = 255;
                }
            }
            return imageData;
        }
    });

    const originalDefineProperty = Object.defineProperty;
    win.Object.defineProperty = new Proxy(originalDefineProperty, {
        apply(target, thisArg, args) {
            if (args[1] === '__bSeen') args[2].value = 24;
            return Reflect.apply(target, thisArg, args);
        }
    });
    hookedMap.set(win.Object.defineProperty, "function defineProperty() { [native code] }");

    // Proactive Block State Defense
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
        if (key === 'ntk_blk' || key === 'ntk_dev_warn') return;
        return originalSetItem.call(this, key, value);
    };

    const cookieDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie') ||
                       Object.getOwnPropertyDescriptor(HTMLDocument.prototype, 'cookie');
    if (cookieDesc && cookieDesc.set) {
        const originalCookieSet = cookieDesc.set;
        Object.defineProperty(document, 'cookie', {
            set(val) {
                if (val.indexOf('ntk_blk=') !== -1) return;
                originalCookieSet.call(this, val);
            },
            get: cookieDesc.get,
            configurable: true
        });
    }

    // Title Change Interception (Block "접근 차단" title change)
    const titleDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'title') || Object.getOwnPropertyDescriptor(HTMLDocument.prototype, 'title');
    if (titleDesc && titleDesc.set) {
        const originalTitleSet = titleDesc.set;
        Object.defineProperty(document, 'title', {
            set(val) {
                if (typeof val === 'string' && val.includes('접근 차단')) return;
                originalTitleSet.call(this, val);
            },
            get: titleDesc.get,
            configurable: true
        });
    }

    const originalIDBPut = IDBObjectStore.prototype.put;
    if (typeof IDBObjectStore !== 'undefined') {
        IDBObjectStore.prototype.put = function(item, key) {
            if (item === 'ntk_blk' || key === 'ntk_blk') return {};
            return originalIDBPut.apply(this, arguments);
        };
    }

    // Preemptive Strike: Abort Anti-Adblock Execution
    const isBlockModal = (node) => {
        if (!node || node.nodeType !== 1) return false;
        const id = node.id || '';
        const zIndex = node.style?.zIndex || '';

        return id === 'ntk_blk_overlay' ||
               id === 'ntk_ad_allow_modal' ||
               id === 'ntk_devtools_overlay' || 
               zIndex === '2147483647' ||
               zIndex === '999999';
    };

    const originalAppendChild = win.Node.prototype.appendChild;
    win.Node.prototype.appendChild = function(node) {
        if (isBlockModal(node)) {
            // NewToki Anti-Adblock fallback cleanup
            document.documentElement?.style?.removeProperty('overflow');
            if (document.body) document.body.style.removeProperty('overflow');
            const fragment = document.createDocumentFragment();
            return originalAppendChild.call(fragment, node);
        }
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
        if (isBlockModal(node)) {
            const fragment = document.createDocumentFragment();
            return originalAppendChild.call(fragment, node);
        }
        return originalInsertBefore.call(this, node, child);
    };

    // Zero-Delay Surgical Strike Observer
    new MutationObserver((mutations) => {
        // 1. Maintain Ad Baseline Counters
        const root = document.documentElement;
        if (root) {
            const k1 = root.getAttribute('data-ab');
            const k2 = root.getAttribute('data-rb');
            if (k1) win[k1] = 24;
            if (k2) win[k2] = 24;
            win.__bSeen = 24;
        }

        // 2. High-Performance Interception (O(1) execution)
        let overlayRemoved = false;
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (node.nodeType === 1) { // Node.ELEMENT_NODE
                    const id = node.id || '';
                    const zIndex = node.style?.zIndex || '';
                    const role = node.getAttribute('role') || '';

                    if (
                        id === 'ntk_blk_overlay' ||
                        id === 'ntk_ad_allow_modal' ||
                        id === 'ntk_devtools_overlay' ||
                        zIndex === '2147483647' ||
                        zIndex === '999999'
                    ) {
                        if (node.style) {
                            node.style.setProperty('display', 'none', 'important');
                            node.style.setProperty('pointer-events', 'none', 'important');
                        }
                        overlayRemoved = true;
                    }
                }
            }
        }

        // 3. Restore scrolling if overlay was blocked
        if (overlayRemoved) {
            document.documentElement?.style.removeProperty('overflow');
            document.body?.style.removeProperty('overflow');
        }
    }).observe(document, { childList: true, subtree: true });

    // Initial Sweep for hardcoded elements
    const onReady = () => {
        ['ntk_blk_overlay', 'ntk_ad_allow_modal'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.remove();
        });
        document.documentElement?.style.removeProperty('overflow');
        document.body?.style.removeProperty('overflow');
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', onReady);
    } else {
        onReady();
    }

})();