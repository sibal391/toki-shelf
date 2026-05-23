// ==UserScript==
// @name           Toki Ad Remover
// @name:ko        토끼 광고 제거기
// @name:en        Toki Ad Remover
// @version        260523120500
// @description    Bypass aggressive anti-adblock solutions using native API spoofing and visual masking.
// @description:ko 네이티브 API 스푸핑 및 시각적 마스크를 사용하여 고도의 안티 애드블록 솔루션을 우회합니다.
// @description:en Bypass aggressive anti-adblock solutions using native API spoofing and visual masking.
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

    // Identifies elements used by anti-adblock scripts for layout verification
    const isAdElement = (el) => {
        if (!el || !el.dataset) return false;
        const ds = el.dataset;
        return !!(ds.br || ds.bs || ds.bp || ds.brs);
    };

    // Keep elements rendered but visually hidden to bypass anti-adblock layouts checks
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

    // --- Stealth Proxy Engine ---

    // Spoof toString to mask proxy wrappers from anti-adblock integrity checks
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

    // Create a transparent proxy for native functions to bypass signature checks
    const setupStealthProxy = (obj, prop, handler) => {
        const original = obj[prop];
        if (!original) return;
        const proxy = new Proxy(original, handler);
        obj[prop] = proxy;
        hookedMap.set(proxy, `function ${prop}() { [native code] }`);
    };

    // Intercept element property getters and return spoofed values if target is an ad placeholder
    const setupSpoofedGetter = (obj, prop, fakeValue) => {
        const desc = Object.getOwnPropertyDescriptor(obj, prop);
        if (!desc || !desc.get) return;
        const proxyGet = new Proxy(desc.get, {
            apply(target, thisArg, args) {
                if (isAdElement(thisArg)) {
                    return fakeValue;
                }
                return Reflect.apply(target, thisArg, args);
            }
        });
        hookedMap.set(proxyGet, `function get ${prop}() { [native code] }`);
        Object.defineProperty(obj, prop, {
            get: proxyGet,
            set: desc.set,
            configurable: true
        });
    };

    // --- DevTools Detection Mitigation ---

    // Prevent detection via viewport-to-outer dimension ratio checks (zoom/devtools open)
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
            apply() {
                return win[fallbackProp];
            }
        });
        hookedMap.set(proxyGet, `function get ${prop}() { [native code] }`);
        Object.defineProperty(owner, prop, {
            get: proxyGet,
            set: desc.set,
            configurable: true
        });
    };

    setupDevToolsSpoof('outerWidth', 'innerWidth');
    setupDevToolsSpoof('outerHeight', 'innerHeight');

    // --- Time Delta & Debugger Bypass ---

    let timeOffset = 0;
    const originalDateNow = win.Date.now;
    const originalPerfNow = win.performance ? win.performance.now.bind(win.performance) : originalDateNow;
    
    let lastRealDate = originalDateNow();
    let lastRealPerf = originalPerfNow();

    const updateTimeOffset = (realDate, realPerf) => {
        const delta = realDate - lastRealDate;
        if (delta > 500) {
            timeOffset += (delta - 16); 
        }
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

    // --- Console & Evaluation Protection ---

    ['log', 'debug', 'info', 'warn', 'error', 'dir', 'table', 'clear'].forEach(method => {
        if (win.console && win.console[method]) {
            setupStealthProxy(win.console, method, {
                apply(target, thisArg, args) {
                    const safeArgs = args.map(arg => {
                        if (typeof arg === 'object' && arg !== null || typeof arg === 'function') {
                            try {
                                return Object.prototype.toString.call(arg);
                            } catch (e) {
                                return '[object Object]';
                            }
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
                        if (fnStr.includes('debugger')) {
                            args[0] = function() {}; 
                        }
                    } catch (e) {}
                }
            }
            return Reflect.apply(target, thisArg, args);
        }
    };
    setupStealthProxy(win, 'setTimeout', timerDebuggerBlocker);
    setupStealthProxy(win, 'setInterval', timerDebuggerBlocker);

    // --- DOM & Layout Spoofing ---

    setupSpoofedGetter(win.Element.prototype, 'offsetHeight', 100);
    setupSpoofedGetter(win.Element.prototype, 'offsetWidth', 380);
    setupSpoofedGetter(win.HTMLImageElement.prototype, 'naturalWidth', 380);
    setupSpoofedGetter(win.HTMLImageElement.prototype, 'naturalHeight', 100);

    setupStealthProxy(win.Element.prototype, 'getBoundingClientRect', {
        apply(target, thisArg, args) {
            if (isAdElement(thisArg)) {
                return { x: 10, y: 10, width: 380, height: 100, top: 10, right: 390, bottom: 110, left: 10 };
            }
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
                'height': '100px',
                'width': '380px',
                'z-index': '1',
                'zIndex': '1'
            };

            return new Proxy(realStyle, {
                get(t, p) {
                    if (p in spoofedValues) return spoofedValues[p];
                    if (p === 'getPropertyValue') {
                        const gpv = function(propName) {
                            if (propName in spoofedValues) return spoofedValues[propName];
                            return t.getPropertyValue(propName);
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

    // --- Canvas Pixel-Verification Bypass ---

    setupStealthProxy(win.CanvasRenderingContext2D.prototype, 'getImageData', {
        apply(target, thisArg, args) {
            const imageData = Reflect.apply(target, thisArg, args);
            let isBlank = true;

            // Sample pixels to verify if the defense script is checking for a blocked canvas
            const sampleLimit = Math.min(imageData.data.length, 400);
            for (let i = 0; i < sampleLimit; i += 4) {
                if (imageData.data[i + 3] !== 0) {
                    isBlank = false;
                    break;
                }
            }

            // Fill with pseudo-random noise if the canvas is blocked/blank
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

    // --- Dynamic Integrity & Attribute Bypass ---

    const originalDefineProperty = Object.defineProperty;
    win.Object.defineProperty = new Proxy(originalDefineProperty, {
        apply(target, thisArg, args) {
            if (args[1] === '__bSeen') {
                args[2].value = 24;
            }
            return Reflect.apply(target, thisArg, args);
        }
    });
    hookedMap.set(win.Object.defineProperty, "function defineProperty() { [native code] }");

    new MutationObserver(() => {
        const root = document.documentElement;
        if (root) {
            const k1 = root.getAttribute('data-ab');
            const k2 = root.getAttribute('data-rb');
            if (k1) win[k1] = 24;
            if (k2) win[k2] = 24;
            win.__bSeen = 24;
        }
    }).observe(document, { childList: true, subtree: true });

})();