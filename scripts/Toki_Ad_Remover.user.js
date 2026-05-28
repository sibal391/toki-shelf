// ==UserScript==
// @name           Toki Ad Remover
// @name:ko        토끼 광고 제거기
// @name:en        Toki Ad Remover
// @version        260527221500
// @description    Bypass aggressive anti-adblock solutions with lightweight DOM counting and payload spoofing. (AdGuard incompatible)
// @description:ko 서버가 요구하는 검증 페이로드를 직접 제출하여 가장 가볍게 안티 애드블록을 우회합니다. (애드가드 미사용 권장)
// @description:en Bypass aggressive anti-adblock solutions with lightweight DOM counting and payload spoofing. (AdGuard incompatible)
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

    const TARGET_MODAL_IDS = new Set(['ntk_blk_overlay', 'ntk_ad_allow_modal', 'ntk_devtools_overlay']);
    const BLOCKED_STORAGE_KEYS = new Set(['ntk_blk', 'ntk_dev_warn']);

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

    setWindowFlag('__ntk_ib_ok', 1);
    setWindowFlag('__ntk_ib_loaded', 1);

    try {
        Object.defineProperty(win, 'devtoolsFormatters', {
            get() { return undefined; },
            set() { return true; },
            configurable: false
        });
    } catch (e) { console.debug(e); }

    win.stop = function() {};
    hookedMap.set(win.stop, "function stop() { [native code] }");

    // --- Layout & Computed Style Spoofing ---
    setupSpoofedGetter(win.Element.prototype, 'offsetHeight', 50);
    setupSpoofedGetter(win.Element.prototype, 'offsetWidth', 200);
    if (win.HTMLImageElement) {
        setupSpoofedGetter(win.HTMLImageElement.prototype, 'naturalWidth', 200);
        setupSpoofedGetter(win.HTMLImageElement.prototype, 'naturalHeight', 50);
        setupSpoofedGetter(win.HTMLImageElement.prototype, 'complete', true);
    }

    setupDevToolsSpoof('outerWidth', 'innerWidth');
    setupDevToolsSpoof('outerHeight', 'innerHeight');

    const spoofRect = { x: 10, y: 10, width: 200, height: 50, top: 10, right: 210, bottom: 60, left: 10, toJSON() { return this; } };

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

    // --- Global Counter Spoofing (Lightweight) ---
    const originalDefineProperty = Object.defineProperty;
    win.Object.defineProperty = new Proxy(originalDefineProperty, {
        apply(target, thisArg, args) {
            if (args[1] === '__bSeen') {
                if (args[2]) args[2].value = 24;
            }
            return Reflect.apply(target, thisArg, args);
        }
    });
    hookedMap.set(win.Object.defineProperty, "function defineProperty() { [native code] }");

    win.__bSeen = 24;
    new MutationObserver(() => {
        const root = document.documentElement;
        if (root) {
            const k1 = root.getAttribute('data-ab');
            const k2 = root.getAttribute('data-rb');
            if (k1) win[k1] = 24;
            if (k2) win[k2] = 24;
        }
    }).observe(document, { childList: true });

    // --- API Hijacking (Fetch Intercept & DOM Math) ---
    const originalFetch = win.fetch;
    win.fetch = async function(resource, init) {
        let url = '';
        if (typeof resource === 'string') {
            url = resource;
        } else if (resource && typeof resource.url === 'string') {
            url = resource.url;
        }

        if (url.includes('/api/ad/challenge')) {
            try {
                const response = await originalFetch.apply(this, arguments);
                const clone = response.clone();
                const data = await clone.json().catch(() => null);
                
                if (data && data.challenge) {
                    const { token, scope, slotNonces, minSeen } = data.challenge;
                    const nonces = slotNonces || [];
                    
                    // [Prof. Euler / Sena's Rigor] LTL Safety: AG(DOM_Ready V calcTotal_Execution)
                    // Ensure the DOM tree containing ads is fully parsed before counting.
                    if (document.readyState === 'loading') {
                        await new Promise(resolve => {
                            win.addEventListener('DOMContentLoaded', resolve, { once: true });
                        });
                    }
                    
                    // 렌더링된 광고 슬롯을 실시간으로 계산
                    let calcTotal = 0;
                    let calcVisible = 0;
                    
                    document.querySelectorAll('[data-br="1"]').forEach(m => {
                        const n = parseInt(m.getAttribute("data-br-n") || "0", 10);
                        if (n > 0) {
                            calcTotal += n;
                            const buttons = Array.from(m.children).filter(el => el.tagName === "BUTTON").slice(0, n);
                            for (const p of buttons) {
                                if (p.querySelector('img') || p.hasAttribute('data-bs') || p.textContent?.trim() || p.querySelector('svg')) {
                                    calcVisible += 1;
                                }
                            }
                        }
                    });

                    // 계산 실패 시 Fallback (기본 nonces 길이 또는 4)
                    const expectedTotal = calcTotal > 0 ? calcTotal : (nonces.length > 0 ? nonces.length : 4);
                    let expectedVisible = calcVisible > 0 ? calcVisible : (nonces.length > 0 ? nonces.length : 4);
                    
                    // 서버가 최소로 요구하는 노출값 검증 (부족하면 강제로 맞춤)
                    const requiredMin = minSeen || 0;
                    if (expectedVisible < requiredMin) {
                        expectedVisible = requiredMin;
                    }

                    const payload = {
                        challengeToken: token,
                        total: expectedTotal,
                        visible: expectedVisible,
                        path: scope,
                        slotNonces: nonces
                    };

                    const ackRes = await originalFetch.call(win, '/api/ad/ack', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                        credentials: 'include',
                        cache: 'no-store'
                    }).catch(() => null);

                    if (ackRes && ackRes.ok) {
                        try { win.__ntk_ad_ack_scope = scope; } catch (e) { console.debug(e); }
                        win.dispatchEvent(new CustomEvent('ntk-ad-ack-ready', { detail: { scope: scope } }));
                    }
                }
                return response;
            } catch (e) {
                console.debug(e);
            }
        }
        return originalFetch.apply(this, arguments);
    };
    hookedMap.set(win.fetch, "function fetch() { [native code] }");
    // ---------------------------------------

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

    const originalToString = win.Function.prototype.toString;
    const timerDebuggerBlocker = {
        apply(target, thisArg, args) {
            if (args.length > 0) {
                if (typeof args[0] === 'string' && args[0].includes('debugger')) {
                    args[0] = stripDebugger(args[0]);
                } else if (typeof args[0] === 'function') {
                    try {
                        const fnStr = originalToString.call(args[0]);
                        if (fnStr.includes('debugger')) args[0] = function() {};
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

    hookDocumentSetter('title', (val) => typeof val === 'string' && val.includes('접근 차단'));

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
    let ntkSandbox = null;
    const discardBlockedNode = (node) => {
        restoreScroll();
        if (!ntkSandbox) {
            ntkSandbox = document.createElement('div');
            // DOM 트리에 추가하지 않고 분리된(detached) 상태로 유지 (메모리 및 DOM 충돌 방지)
        }
        return originalAppendChild.call(ntkSandbox, node);
    };

    win.Node.prototype.appendChild = function(node) {
        if (isBlockModal(node)) return discardBlockedNode(node);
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
        if (isBlockModal(node)) return discardBlockedNode(node);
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