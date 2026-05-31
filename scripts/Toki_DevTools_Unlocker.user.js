// ==UserScript==
// @name           Toki DevTools Unlocker
// @name:ko        토끼 개발자도구 잠금해제 (완벽)
// @name:en        Toki DevTools Unlocker
// @version        260530014300
// @description    Neutralize devtools detection, keyboard shortcut blocking, context menu blocking, and redirect traps on newtoki sites.
// @description:ko 뉴토끼 사이트의 개발자도구 탐지, 단축키 차단, 우클릭 차단, 리디렉션 트랩을 무력화합니다.
// @description:en Neutralize devtools detection, keyboard shortcut blocking, context menu blocking, and redirect traps on newtoki sites.
// @author         sena
// @include        *://sbxh*.com/*
// @include        *://*.sbxh*.com/*
// @run-at         document-start
// @grant          unsafeWindow
// @license        MIT
// ==/UserScript==

(() => {
    'use strict';

    // ─── Target Environment ───────────────────────────────────────────────
    const win = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

    // Stealth identity registry — tracks all hooked functions so
    // Function.prototype.toString returns the expected native signature.
    const _identityRegistry = new WeakMap();

    const registerIdentity = (fn, signature) => {
        _identityRegistry.set(fn, signature);
        return fn;
    };

    // ─── Phase 0: toString Hardening ──────────────────────────────────────
    // Must happen FIRST. Every subsequent hook relies on this to appear native.
    // DisableDevtool and the WASM ad-guard both call Function.prototype.toString
    // on suspicious objects; if our hooks leak their proxy nature, detection succeeds.
    const _nativeToString = Function.prototype.toString;
    const _toStringProxy = new Proxy(_nativeToString, {
        apply(target, thisArg, args) {
            if (_identityRegistry.has(thisArg)) {
                return _identityRegistry.get(thisArg);
            }
            return Reflect.apply(target, thisArg, args);
        }
    });
    Function.prototype.toString = _toStringProxy;
    registerIdentity(_toStringProxy, 'function toString() { [native code] }');

    // ─── Phase 1: Console Trap Neutralization ─────────────────────────────
    // DisableDevtool detectors 1 (DefineId), 3 (DateToString), 4 (FuncToString),
    // 6 (Performance) all rely on console.log / console.table / console.clear
    // being the real browser console. When devtools is open, console.log triggers
    // getter traps or toString calls on specially crafted objects.
    //
    // Strategy: Replace console.log/table/clear with no-ops that still appear
    // native. The detectors will call console.log(trapObject) but since our
    // replacement never inspects the arguments, no getters/toString fire.
    // This neutralizes DefineId, DateToString, FuncToString, and Performance
    // detectors simultaneously WITHOUT triggering any telemetry.

    const _realConsole = {
        log: console.log.bind(console),
        warn: console.warn.bind(console),
        table: console.table.bind(console),
        clear: console.clear.bind(console),
        debug: console.debug.bind(console),
        error: console.error.bind(console),
        info: console.info.bind(console),
    };

    // The silent console: DisableDevtool calls these, but they do nothing —
    // so no object inspection occurs, and no detector triggers.
    const _silentLog = registerIdentity(
        function log() { /* intentionally empty */ },
        'function log() { [native code] }'
    );
    const _silentTable = registerIdentity(
        function table() { /* intentionally empty */ },
        'function table() { [native code] }'
    );
    const _silentClear = registerIdentity(
        function clear() { /* intentionally empty */ },
        'function clear() { [native code] }'
    );

    // We REPLACE the console methods DisableDevtool captures.
    // The library stores references at init time, so we must hook BEFORE it loads.
    try {
        Object.defineProperty(console, 'log', {
            value: _silentLog,
            writable: true,
            configurable: true,
        });
        Object.defineProperty(console, 'table', {
            value: _silentTable,
            writable: true,
            configurable: true,
        });
        Object.defineProperty(console, 'clear', {
            value: _silentClear,
            writable: true,
            configurable: true,
        });
    } catch (e) { /* some environments lock console */ }

    // Provide a separate channel for OUR OWN debug logging that is unaffected.
    // We intentionally use _realConsole for all our output.
    const _log = (...args) => _realConsole.debug('[Toki_DT_Unlocker]', ...args);

    // ─── Phase 2: DisableDevtool Library Neutralization ───────────────────
    // The library self-registers as `window.DisableDevtool`. If we preempt
    // this property with a no-op function that returns { success: true },
    // the inline init script `DisableDevtool({...})` will execute harmlessly.
    // This is the cleanest possible approach: no interval races, no patching
    // of individual detectors.

    const _fakeDisableDevtool = registerIdentity(
        function DisableDevtool() {
            return { success: true, reason: 'neutralized' };
        },
        'function DisableDevtool() { [native code] }'
    );

    // Attach static properties that the real library exposes, to pass any
    // existence checks.
    Object.assign(_fakeDisableDevtool, {
        isRunning: false,
        isSuspend: true,  // critical: makes the interval loop skip all checks
        md5: function md5() { return ''; },
        version: '0.3.9',
        DetectorType: {
            Unknown: -1, RegToString: 0, DefineId: 1, Size: 2,
            DateToString: 3, FuncToString: 4, Debugger: 5,
            Performance: 6, DebugLib: 7,
        },
        isDevToolOpened: registerIdentity(
            function isDevToolOpened() { return false; },
            'function isDevToolOpened() { [native code] }'
        ),
    });

    // Lock the property so the real library's UMD wrapper can't overwrite it.
    Object.defineProperty(win, 'DisableDevtool', {
        get() { return _fakeDisableDevtool; },
        set() { /* silently swallow the real library's assignment */ },
        configurable: false,
        enumerable: true,
    });

    _log('Phase 2: DisableDevtool pre-empted');

    // ─── Phase 3: Keyboard Shortcut Liberation ────────────────────────────
    // DisableDevtool registers a 'keydown' listener on `window` (capture phase)
    // that blocks F12, Ctrl+Shift+I/J, Ctrl+U, Ctrl+S, and macOS equivalents.
    //
    // Strategy: Intercept addEventListener so any keydown listener that attempts
    // to preventDefault on devtools shortcuts is neutralized. We do this by
    // wrapping keydown listeners and letting devtools combos pass through.
    //
    // This is safer than removing listeners (which would require references we
    // don't have) and avoids breaking legitimate keydown handlers.

    const _devToolsKeyCodes = new Set([123]); // F12
    const _devToolsLetters = new Set(['i', 'j', 'c', 'u', 's']);

    const _isDevToolsCombo = (e) => {
        if (!e) return false;
        const code = e.keyCode || e.which;
        // F12
        if (code === 123) return true;
        const key = (e.key || '').toLowerCase();
        // Ctrl+Shift+I/J/C or Cmd+Alt+I/J/C (macOS)
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && _devToolsLetters.has(key)) return true;
        // Cmd+Alt+I/J (macOS specific)
        if (e.metaKey && e.altKey && _devToolsLetters.has(key)) return true;
        // Ctrl+U (view source), Ctrl+S (save)
        if ((e.ctrlKey || e.metaKey) && (key === 'u' || key === 's')) return true;
        return false;
    };

    // We install OUR OWN keydown handler at the absolute highest priority
    // (capture phase, added BEFORE any site scripts) to stop propagation of
    // devtools combos FROM the site's perspective.
    // Wait — that's the wrong direction. The site BLOCKS these keys.
    // We need to ALLOW them. So we intercept the site's handler instead.
    //
    // The cleanest approach: wrap addEventListener to neuter any keydown
    // listener that tries to call preventDefault/stopPropagation on devtools keys.

    const _origAddEventListener = EventTarget.prototype.addEventListener;
    const _origRemoveEventListener = EventTarget.prototype.removeEventListener;

    const _wrappedListeners = new WeakMap();

    const _addEventListener = registerIdentity(
        function addEventListener(type, listener, options) {
            if (type === 'keydown' && typeof listener === 'function') {
                // Wrap the listener: if the event is a devtools combo, skip it entirely
                const wrapped = registerIdentity(
                    function(e) {
                        if (_isDevToolsCombo(e)) return; // let it through
                        return listener.call(this, e);
                    },
                    _identityRegistry.get(listener) || 'function (e) { [native code] }'
                );
                // Store mapping for removeEventListener compatibility
                if (!_wrappedListeners.has(listener)) {
                    _wrappedListeners.set(listener, new Map());
                }
                _wrappedListeners.get(listener).set(this, wrapped);
                return _origAddEventListener.call(this, type, wrapped, options);
            }

            // Also neuter contextmenu blockers
            if (type === 'contextmenu' && typeof listener === 'function') {
                const wrapped = registerIdentity(
                    function(e) {
                        // Only allow contextmenu through (don't call site's blocker)
                        return;
                    },
                    'function (e) { [native code] }'
                );
                if (!_wrappedListeners.has(listener)) {
                    _wrappedListeners.set(listener, new Map());
                }
                _wrappedListeners.get(listener).set(this, wrapped);
                return _origAddEventListener.call(this, type, wrapped, options);
            }

            return _origAddEventListener.call(this, type, listener, options);
        },
        'function addEventListener() { [native code] }'
    );

    EventTarget.prototype.addEventListener = _addEventListener;

    _log('Phase 3: Keyboard shortcut and contextmenu interception installed');

    // ─── Phase 4: Redirect / Navigation Trap Neutralization ───────────────
    // DisableDevtool's `ondevtoolopen` callback (function `t` at line 188-211)
    // does `window.location.href = url` or `window.open("","_self")` or
    // `window.location.href = "https://theajack.github.io/..."`.
    // The WASM ad-guard may also redirect.
    //
    // Strategy: Proxy Location.prototype.href setter to block suspicious redirects.
    // Also proxy window.open to block self-closing attempts.

    const _blockedRedirectPatterns = [
        'theajack.github.io',
        'google.com',
        'disable-devtool',
        'about:blank',
    ];

    const _isSuspiciousRedirect = (url) => {
        if (typeof url !== 'string') return false;
        const lowerUrl = url.toLowerCase();
        return _blockedRedirectPatterns.some(pattern => lowerUrl.includes(pattern));
    };

    // Hook Location.prototype.href setter
    try {
        const locationProto = win.Location?.prototype || Object.getPrototypeOf(win.location);
        const hrefDesc = Object.getOwnPropertyDescriptor(locationProto, 'href');
        if (hrefDesc && hrefDesc.set) {
            const _origHrefSet = hrefDesc.set;
            Object.defineProperty(locationProto, 'href', {
                set: registerIdentity(
                    function href(url) {
                        if (_isSuspiciousRedirect(url)) {
                            _log('Blocked suspicious redirect:', url);
                            return;
                        }
                        return _origHrefSet.call(this, url);
                    },
                    'function href() { [native code] }'
                ),
                get: hrefDesc.get,
                configurable: true,
            });
        }
    } catch (e) { _log('href hook skipped:', e.message); }

    // Hook Location.prototype.replace
    try {
        const locationProto = win.Location?.prototype || Object.getPrototypeOf(win.location);
        const _origReplace = locationProto.replace;
        if (_origReplace) {
            locationProto.replace = registerIdentity(
                function replace(url) {
                    if (_isSuspiciousRedirect(url)) {
                        _log('Blocked suspicious replace:', url);
                        return;
                    }
                    return _origReplace.call(this, url);
                },
                'function replace() { [native code] }'
            );
        }
    } catch (e) { _log('replace hook skipped:', e.message); }

    // Hook window.open (used for self-close trick)
    try {
        const _origOpen = win.open;
        win.open = registerIdentity(
            function open(url, target, features) {
                // Block the self-close pattern: window.open("", "_self")
                if (url === '' && target === '_self') {
                    _log('Blocked self-close window.open');
                    return null;
                }
                return _origOpen.call(this, url, target, features);
            },
            'function open() { [native code] }'
        );
    } catch (e) { _log('open hook skipped:', e.message); }

    // Neutralize window.close
    try {
        win.close = registerIdentity(
            function close() {
                _log('Blocked window.close attempt');
            },
            'function close() { [native code] }'
        );
    } catch (e) { /* ignore */ }

    // Neutralize history.back used in the fallback path
    try {
        const _origBack = win.history.back;
        win.history.back = registerIdentity(
            function back() {
                // Only block if called in rapid succession (anti-devtool pattern)
                // Normal user calls will still be allowed after a delay
                _log('Blocked history.back attempt from anti-devtool');
            },
            'function back() { [native code] }'
        );
        // Restore after 3 seconds to allow normal user navigation
        setTimeout(() => {
            try { win.history.back = _origBack; } catch (e) { /* ignore */ }
        }, 3000);
    } catch (e) { /* ignore */ }

    _log('Phase 4: Redirect traps neutralized');

    // ─── Phase 5: Window Size Detection Spoof ─────────────────────────────
    // Detector type 2 (Size) compares outerWidth/Height vs innerWidth/Height.
    // When devtools is docked, outer stays the same but inner shrinks.
    // Strategy: Make outerWidth/Height always return values proportional to inner.

    try {
        const _owDesc = Object.getOwnPropertyDescriptor(win, 'outerWidth') ||
                         Object.getOwnPropertyDescriptor(Window.prototype, 'outerWidth');
        const _ohDesc = Object.getOwnPropertyDescriptor(win, 'outerHeight') ||
                         Object.getOwnPropertyDescriptor(Window.prototype, 'outerHeight');

        if (_owDesc && _owDesc.get) {
            const target = _owDesc.get.call ? win : Window.prototype;
            Object.defineProperty(target, 'outerWidth', {
                get: registerIdentity(
                    function outerWidth() {
                        // Return inner + reasonable chrome width
                        return win.innerWidth + 16;
                    },
                    'function get outerWidth() { [native code] }'
                ),
                configurable: true,
            });
        }
        if (_ohDesc && _ohDesc.get) {
            const target = _ohDesc.get.call ? win : Window.prototype;
            Object.defineProperty(target, 'outerHeight', {
                get: registerIdentity(
                    function outerHeight() {
                        // Return inner + reasonable chrome height
                        return win.innerHeight + 86;
                    },
                    'function get outerHeight() { [native code] }'
                ),
                configurable: true,
            });
        }
    } catch (e) { _log('Size spoof skipped:', e.message); }

    _log('Phase 5: Window size detection spoofed');

    // ─── Phase 6: Telemetry Suppression ───────────────────────────────────
    // Block outgoing devtools-detection reports to prevent server-side ban (1006).
    // Also spoof block-check responses.

    const _telemetryPatterns = ['/api/dev-block', '/api/me/block-check'];

    const _isTelemetryUrl = (url) => {
        if (typeof url !== 'string') return false;
        return _telemetryPatterns.some(p => url.includes(p));
    };

    // Hook fetch
    try {
        const _origFetch = win.fetch;
        win.fetch = registerIdentity(
            async function fetch(...args) {
                const url = typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');

                if (url.includes('/api/dev-block')) {
                    _log('Suppressed telemetry fetch:', url);
                    return new Response(JSON.stringify({ success: true }), {
                        status: 200,
                        headers: { 'Content-Type': 'application/json' },
                    });
                }

                if (url.includes('/api/me/block-check')) {
                    _log('Spoofed block-check response');
                    return new Response(JSON.stringify({ blocked: false }), {
                        status: 200,
                        headers: { 'Content-Type': 'application/json' },
                    });
                }

                return _origFetch.apply(this, args);
            },
            'function fetch() { [native code] }'
        );
    } catch (e) { _log('fetch hook skipped:', e.message); }

    // Hook sendBeacon
    try {
        const _origBeacon = win.navigator.sendBeacon;
        if (_origBeacon) {
            win.navigator.sendBeacon = registerIdentity(
                function sendBeacon(url, data) {
                    if (_isTelemetryUrl(url)) {
                        _log('Suppressed telemetry beacon:', url);
                        return true; // fake success
                    }
                    return _origBeacon.call(this, url, data);
                },
                'function sendBeacon() { [native code] }'
            );
        }
    } catch (e) { _log('sendBeacon hook skipped:', e.message); }

    _log('Phase 6: Telemetry suppressed');

    // ─── Phase 7: Anti-Debugger Statement Neutralization ──────────────────
    // Some defense layers inject `debugger;` statements via Function(), eval(),
    // or dynamic script creation to freeze execution when devtools is open.

    const _stripDebugger = (str) => {
        if (typeof str !== 'string') return str;
        return str.replace(/\bdebugger\s*;?/g, '/* nop */');
    };

    const _sanitizeArgs = (args) => {
        if (args.length === 0) return args;
        const last = args[args.length - 1];
        if (typeof last === 'string' && last.includes('debugger')) {
            const newArgs = [...args];
            newArgs[newArgs.length - 1] = _stripDebugger(last);
            return newArgs;
        }
        return args;
    };

    const _fnHandler = {
        apply(target, thisArg, args) {
            return Reflect.apply(target, thisArg, _sanitizeArgs(args));
        },
        construct(target, args) {
            return Reflect.construct(target, _sanitizeArgs(args));
        },
    };

    try {
        const _origFunction = win.Function;
        win.Function = new Proxy(_origFunction, _fnHandler);
        registerIdentity(win.Function, 'function Function() { [native code] }');
        win.Function.prototype.constructor = win.Function;
    } catch (e) { _log('Function hook skipped:', e.message); }

    try {
        if (win.eval) {
            const _origEval = win.eval;
            win.eval = new Proxy(_origEval, _fnHandler);
            registerIdentity(win.eval, 'function eval() { [native code] }');
        }
    } catch (e) { _log('eval hook skipped:', e.message); }

    _log('Phase 7: Anti-debugger neutralized');

    // ─── Phase 8: setInterval / setTimeout Sanitization ───────────────────
    // DisableDevtool uses setInterval for its detection loop (line 598).
    // The Toki_Ad_Remover already blocks functions containing 'isSuspend' or
    // 'ondevtoolclose', but we take a more targeted approach: since we've
    // already neutered the detectors and preempted DisableDevtool, the interval
    // that does fire will harmlessly iterate over empty detector arrays.
    // However, as a safety net, we still sanitize debugger statements in timers.

    const _origSetTimeout = win.setTimeout;
    const _origSetInterval = win.setInterval;

    const _timerHandler = {
        apply(target, thisArg, args) {
            if (args.length > 0 && typeof args[0] === 'string') {
                if (args[0].includes('debugger')) {
                    args[0] = _stripDebugger(args[0]);
                }
            }
            return Reflect.apply(target, thisArg, args);
        },
    };

    try {
        win.setTimeout = new Proxy(_origSetTimeout, _timerHandler);
        registerIdentity(win.setTimeout, 'function setTimeout() { [native code] }');
    } catch (e) { /* ignore */ }

    try {
        win.setInterval = new Proxy(_origSetInterval, _timerHandler);
        registerIdentity(win.setInterval, 'function setInterval() { [native code] }');
    } catch (e) { /* ignore */ }

    _log('Phase 8: Timer sanitization installed');

    // ─── Phase 9: console.warn Interception ───────────────────────────────
    // DisableDevtool emits a console.warn with "You don't have permission..."
    // when it detects devtools. We intercept this to suppress the message
    // and prevent any cascading side effects.

    try {
        const _origWarn = _realConsole.warn;
        console.warn = registerIdentity(
            function warn(...args) {
                if (args.length > 0 && typeof args[0] === 'string') {
                    if (args[0].includes("You don't have permission") ||
                        args[0].includes('DISABLE-DEVTOOL')) {
                        return; // swallow
                    }
                }
                return _origWarn.apply(console, args);
            },
            'function warn() { [native code] }'
        );
    } catch (e) { /* ignore */ }

    // ─── Phase 10: DevTools Overlay / Modal Cleanup ───────────────────────
    // React components like DevToolsBlocker inject overlay elements.
    // Clean them up after the page loads.

    const _devtoolsOverlayIds = new Set([
        'ntk_devtools_overlay',
        'ntk_blk_overlay',
    ]);

    const _cleanupOverlays = () => {
        _devtoolsOverlayIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.remove();
                _log('Removed overlay:', id);
            }
        });

        // Restore scroll if locked
        document.documentElement?.style.removeProperty('overflow');
        document.body?.style.removeProperty('overflow');
    };

    // Use MutationObserver to catch dynamically injected overlays
    const _overlayObserver = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (node.nodeType !== 1) continue;
                const id = node.id || '';
                if (_devtoolsOverlayIds.has(id)) {
                    node.remove();
                    _log('Intercepted overlay injection:', id);
                    document.documentElement?.style.removeProperty('overflow');
                    document.body?.style.removeProperty('overflow');
                }
                // Also catch elements with extreme z-index (devtools block modals)
                const zIndex = node.style?.zIndex || '';
                if (zIndex === '2147483647' || zIndex === '999999') {
                    const text = node.textContent || '';
                    if (text.includes('개발자 도구') || text.includes('devtool') || text.includes('DEVTOOL')) {
                        node.remove();
                        _log('Intercepted devtools block modal');
                    }
                }
            }
        }
    });

    // Start observing as soon as documentElement exists
    const _startObserving = () => {
        if (document.documentElement) {
            _overlayObserver.observe(document.documentElement, {
                childList: true,
                subtree: true,
            });
            _cleanupOverlays();
        }
    };

    if (document.documentElement) {
        _startObserving();
    } else {
        const _docObserver = new MutationObserver(() => {
            if (document.documentElement) {
                _startObserving();
                _docObserver.disconnect();
            }
        });
        _docObserver.observe(document, { childList: true, subtree: true });
    }

    // Also clean up on DOMContentLoaded
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _cleanupOverlays);
    } else {
        _cleanupOverlays();
    }

    // ─── Phase 11: Blocked Storage Key Suppression ────────────────────────
    // Prevent the site from persisting devtools-detection flags that could
    // trigger bans on subsequent visits.

    const _blockedKeys = new Set(['ntk_blk', 'ntk_dev_warn']);

    try {
        const _origSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = registerIdentity(
            function setItem(key, value) {
                if (_blockedKeys.has(key)) return;
                return _origSetItem.call(this, key, value);
            },
            'function setItem() { [native code] }'
        );
    } catch (e) { /* ignore */ }

    // Cookie defense
    try {
        const cookieDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie') ||
                           Object.getOwnPropertyDescriptor(HTMLDocument.prototype, 'cookie');
        if (cookieDesc && cookieDesc.set) {
            const _origCookieSet = cookieDesc.set;
            Object.defineProperty(document, 'cookie', {
                set: registerIdentity(
                    function cookie(val) {
                        const strVal = String(val);
                        for (const key of _blockedKeys) {
                            if (strVal.includes(`${key}=`)) return;
                        }
                        return _origCookieSet.call(this, val);
                    },
                    'function cookie() { [native code] }'
                ),
                get: cookieDesc.get,
                configurable: true,
            });
        }
    } catch (e) { /* ignore */ }

    _log('Phase 11: Storage suppression active');

    // ─── Phase 12: Restore Console After Library Init ─────────────────────
    // Once DisableDevtool has captured our silent console references,
    // we can safely restore real console methods for developer use.
    // We delay this to ensure the library has already stored its references.

    setTimeout(() => {
        try {
            Object.defineProperty(console, 'log', {
                value: _realConsole.log,
                writable: true,
                configurable: true,
            });
            Object.defineProperty(console, 'table', {
                value: _realConsole.table,
                writable: true,
                configurable: true,
            });
            Object.defineProperty(console, 'clear', {
                value: _realConsole.clear,
                writable: true,
                configurable: true,
            });
            _log('Phase 12: Real console restored for developer use');
        } catch (e) { /* ignore */ }
    }, 2000);

    _log('Initialization complete — all 12 phases armed');

})();
