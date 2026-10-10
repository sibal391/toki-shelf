// ==UserScript==
// @name           토끼 뷰어 모바일
// @name:ko        토끼 뷰어 모바일
// @name:en        toki viewer mobile
// @description    모바일 화면에 최적화된 터치 기반 뷰어
// @description:ko 모바일 화면에 최적화된 터치 기반 뷰어
// @description:en Touch-based viewer optimized for mobile screens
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
// @resource       link:vim_comic_viewer        https://gist.githubusercontent.com/sibal391/8ffe4735f34190560773681b358845c2/raw/vim_comic_viewer_mobile.js
// @resource       overlayscrollbars-css        https://cdn.jsdelivr.net/npm/overlayscrollbars@2.10.0/styles/overlayscrollbars.min.css
// @resource       react-toastify-css           https://cdn.jsdelivr.net/npm/react-toastify@10.0.5/dist/ReactToastify.css
// ==/UserScript==
'use strict';

if (typeof GM !== 'undefined' && GM.getResourceText) {
	const originalGetResourceText = GM.getResourceText.bind(GM);
	GM.getResourceText = (...args) => Promise.resolve(originalGetResourceText(...args));
}

define('main', (require, exports, module) => {
	const vim_comic_viewer = require('vim_comic_viewer');
	const initialPath = location.pathname;
	let lastExtractedPath = location.pathname;
	let lastExtractedUrls = [];

	const isWebtoonPath = (path) => {
		if (!path || typeof path !== 'string') return false;
		try {
			const pathname = path.startsWith('http://') || path.startsWith('https://')
				? new URL(path).pathname
				: path;
			return /^\/(manhwa|webtoon)\/[\w-]+\/[\w-]+/.test(pathname);
		} catch {
			return false;
		}
	};

	const MAX_RETRY_COUNT = 150;
	const RETRY_INTERVAL_MS = 200;

	function createImage(src, props = {}) {
		const image = new Image();
		Object.assign(image, props);
		image.src = src;
		return image;
	}

	function toB64Url(bytes) {
		let bin = '';
		for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
		return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
	}

	function createQueueSource(urls, maxConcurrency = 3) {
		const queue = [];
		let activeCount = 0;

		const runQueue = () => {
			while (activeCount < maxConcurrency && queue.length > 0) {
				const item = queue.shift();
				activeCount++;
				const img = createImage(item.src, item.props);
				const finish = () => {
					activeCount--;
					runQueue();
				};
				img.onload = () => {
					item.resolve(img);
					finish();
				};
				img.onerror = (e) => {
					item.reject(e);
					finish();
				};
			}
		};

		return urls.map((src) => (props) => new Promise((resolve, reject) => {
			queue.push({ src, props, resolve, reject });
			runQueue();
		}));
	}

	function onNavigate(callback, onStart, onError) {
		const safeCallback = () => setTimeout(callback, 0);
		const { navigation } = window;
		if (typeof navigation !== 'undefined') {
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
			if (onStart) navigation.addEventListener('navigate', handleNavigate);
			navigation.addEventListener('navigatesuccess', safeCallback);
			if (onError) navigation.addEventListener('navigateerror', onError);
			return () => {
				if (onStart) navigation.removeEventListener('navigate', handleNavigate);
				navigation.removeEventListener('navigatesuccess', safeCallback);
				if (onError) navigation.removeEventListener('navigateerror', onError);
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
		addEventListener('popstate', callback);
		return () => {
			history.pushState = originalPushState;
			history.replaceState = originalReplaceState;
			removeEventListener('popstate', callback);
		};
	}

	function showLoading(destPath) {
		if (destPath && typeof destPath === 'string' && !isWebtoonPath(destPath)) return;
		if (ntkViewer) {
			ntkViewer.setOptions({ source: () => new Promise(() => {}) }).catch(() => {});
		}
	}

	function restoreSource() {
		if (ntkViewer) {
			ntkViewer.setOptions({ source: getSourceFunction() }).catch(() => {});
		}
	}

	const getBounceTarget = () => {
		const adapter = resolveSiteAdapter();
		return document.fullscreenElement || adapter.getBounceTarget();
	};

	const playBoundaryBounce = (label) => {
		const target = getBounceTarget();
		const direction = label === '다음화' ? 10 : -10;

		target?.animate?.([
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
		if (!ntkViewer) return false;
		return sessionStorage.getItem('vim_comic_viewer.was_immersive') === 'true' || !!document.fullscreenElement;
	}

	function updateSeriesDom(seriesData, targetUrl) {
		const currentNavs = document.querySelectorAll('.theme-viewer-nav');
		const newNavs = seriesData.doc.querySelectorAll('.theme-viewer-nav');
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
		history.pushState(null, '', targetUrl);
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
		const active = isViewerActive();

		if (active && ntkViewer && adapter.fetchSeriesUrls && button.href) {
			isNavigatingSeries = true;
			showLoading(button.href);
			try {
				const seriesData = await adapter.fetchSeriesUrls(button.href);
				if (seriesData && seriesData.urls && seriesData.urls.length > 0) {
					updateSeriesDom(seriesData, button.href);
					lastPath = location.pathname;
					lastExtractedPath = location.pathname;
					lastExtractedUrls = seriesData.urls;

					await ntkViewer.setOptions({
						source: () => createQueueSource(seriesData.urls, 3),
						...getSeriesOptions()
					});

					setTimeout(() => {
						window.scrollTo({ top: 0, behavior: 'instant' });
					}, 50);

					isNavigatingSeries = false;
					return;
				}
			} catch (err) {
				console.warn('In-place series navigation error, falling back:', err);
			} finally {
				isNavigatingSeries = false;
			}
		}

		showLoading();
		button.click();
	};

	const isNavigateDisabled = (label) => !getNavigationButton(label);

	function getSeriesOptions() {
		return {
			onPreviousSeries: () => navigateSeries('이전화'),
			onNextSeries: () => navigateSeries('다음화'),
			hasPreviousSeries: !isNavigateDisabled('이전화'),
			hasNextSeries: !isNavigateDisabled('다음화')
		};
	}

	let ntkViewer = null;
	let activeLayoutObserver = null;

	const restoreImmersive = async () => {
		if (ntkViewer && !document.fullscreenElement) {
			try {
				await ntkViewer.setImmersive(true);
			} catch (e) {}
		}
		window.removeEventListener('touchstart', restoreImmersive, { capture: true });
		window.removeEventListener('click', restoreImmersive, { capture: true });
	};

	function injectViewerButtonDirect(container) {
		if (container.querySelector('.vw-top-viewer-trigger')) return;

		const adapter = resolveSiteAdapter();
		const wrap = document.createElement('div');
		wrap.className = 'vw-viewer-wrap';
		wrap.style.display = 'inline-block';
		wrap.style.verticalAlign = 'middle';

		const button = document.createElement('button');
		button.type = 'button';
		button.title = '뷰어 모드';
		button.setAttribute('aria-label', '뷰어 모드');
		button.innerHTML = '📖';
		adapter.decorateTriggerButton(button);

		button.addEventListener('click', async (e) => {
			e.preventDefault();
			e.stopPropagation();
			if (!ntkViewer) {
				ntkViewer = await createViewer();
			}
			await ntkViewer.setImmersive(true);
		});

		wrap.appendChild(button);
		container.prepend(wrap);
	}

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

	async function hookNtk() {
		window.addEventListener("keydown", (event) => {
			if (event.ctrlKey || event.shiftKey || event.altKey || vim_comic_viewer.utils.isTyping(event)) return;
			
			if (event.key === "ArrowLeft") {
				event.preventDefault();
				event.stopImmediatePropagation();
				getSeriesOptions().onPreviousSeries();
			} else if (event.key === "ArrowRight") {
				event.preventDefault();
				event.stopImmediatePropagation();
				getSeriesOptions().onNextSeries();
			}
		}, { capture: true });

		const wasImmersive = sessionStorage.getItem('vim_comic_viewer.was_immersive') === 'true';
		if (wasImmersive) {
			window.scrollTo(0, 0);
			createViewer().then((v) => {
				ntkViewer = v;
				ntkViewer.setImmersive(true).catch(() => {
					window.addEventListener('touchstart', restoreImmersive, { capture: true, once: true });
					window.addEventListener('click', restoreImmersive, { capture: true, once: true });
				});
			});
		}

		setupViewerObserver();

		onNavigate(async () => {
			setupViewerObserver();
			setTimeout(setupViewerObserver, 200);
			setTimeout(setupViewerObserver, 1000);

			if (ntkViewer) {
				const wasImmersive = sessionStorage.getItem('vim_comic_viewer.was_immersive') === 'true';
				if (wasImmersive) {
					window.scrollTo({ top: 0, behavior: 'instant' });
					
					const updateViewer = async () => {
						await ntkViewer.setOptions({
							source: getSourceFunction(),
							...getSeriesOptions()
						});
					};

					const adapter = resolveSiteAdapter();
					const container = adapter.getActionContainer();
					if (container) {
						updateViewer();
					} else {
						const observer = new MutationObserver((_, obs) => {
							const freshContainer = adapter.getActionContainer();
							if (freshContainer) {
								obs.disconnect();
								updateViewer();
							}
						});
						observer.observe(document.body, { childList: true, subtree: true });
					}
				} else {
					try {
						await ntkViewer.setImmersive(false);
					} catch (e) {
						console.debug('[TokiViewer] Failed to exit immersive mode:', e);
					}
					ntkViewer = null;
				}
			}
		}, showLoading, restoreSource);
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

	async function createViewer() {
		const viewer = await vim_comic_viewer.initialize({
			source: getSourceFunction(),
			...getSeriesOptions()
		});
		const isManga = location.pathname.includes('manhwa');
		viewer.setScriptPreferences({
			manualPreset: `ntk-${isManga ? 'manga' : 'webtoon'}`,
			preferences: { pageDirection: isManga ? 'rightToLeft' : 'leftToRight' }
		});
		return viewer;
	}

	const modernAdapter = {
		name: 'modern-spa',
		isMatch: () => !!(document.querySelector('.vw-root, .vw-main, .vw-imgs, .c-ADXBy, .vw-top-actions') || document.querySelector('main.container')),
		extractUrls: () => getNtkImageUrls(),
		getNavigationButton: (label) => {
			const button = document.querySelector(`.vw-act[aria-label='${label}']`);
			return (button && !button.disabled) ? button : null;
		},
		getActionContainer: () => document.querySelector('.vw-top-actions'),
		getBounceTarget: () => document.querySelector('.vw-imgs') || document.querySelector('main.container') || document.querySelector('main') || document.body,
		isMaintenance: () => !!document.querySelector('.vw-empty'),
		decorateTriggerButton: (button) => {
			button.className = 'vw-icon vw-top-viewer-trigger';
		}
	};

	const legacyAdapter = {
		name: 'legacy-theme',
		isMatch: () => !!(document.querySelector('.theme-viewer-wrap, #theme-viewer-data, .theme-viewer-nav, .theme-viewer-images')),
		extractUrls: () => {
			const imageElements = document.querySelectorAll('.theme-viewer-images img, [data-theme-viewer-images] img');
			if (!imageElements.length) return [];
			return Array.from(imageElements)
				.map((el) => el.dataset.src || el.src)
				.filter(Boolean);
		},
		getNavigationButton: (label) => {
			const navButtons = Array.from(document.querySelectorAll('.theme-viewer-nav a, .theme-viewer-nav button'));
			const target = navButtons.find((el) => el.innerText.trim() === label);
			if (!target) return null;
			const isDisabled = target.disabled || target.classList.contains('disabled') || target.hasAttribute('disabled');
			if (isDisabled || target.tagName !== 'A') return null;
			return target;
		},
		fetchSeriesUrls: async (targetUrl) => {
			try {
				const pageRes = await fetch(targetUrl);
				if (!pageRes.ok) return null;
				const html = await pageRes.text();
				const doc = new DOMParser().parseFromString(html, 'text/html');

				const staticImgs = Array.from(doc.querySelectorAll('.theme-viewer-images img, [data-theme-viewer-images] img'))
					.map((el) => el.dataset.src || el.src)
					.filter(Boolean);
				if (staticImgs.length > 0) {
					return { urls: staticImgs, doc };
				}

				const dataEl = doc.getElementById('theme-viewer-data');
				if (!dataEl) return null;
				const cfg = JSON.parse(dataEl.textContent || '{}');

				const a = new Uint8Array(24);
				crypto.getRandomValues(a);
				const nonce = toB64Url(a);

				const bodyObj = {
					workId: cfg.sourceWorkId,
					episodeId: cfg.episodeId,
					token: cfg.token,
					nonce: nonce,
					proof: ''
				};

				const apiPath = cfg.imageApiPath || (targetUrl.includes('/manhwa/') ? '/api/manhwa-images' : '/api/webtoon-images');
				const apiRes = await fetch(apiPath, {
					method: 'POST',
					headers: {
						'content-type': 'application/json',
						'x-images-client': 'viewer-v1'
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
				console.warn('Legacy in-place series fetch failed:', err);
			}
			return null;
		},
		getActionContainer: () => {
			const nav = document.querySelector('.theme-viewer-nav');
			if (nav) {
				nav.style.position = 'relative';
				nav.style.zIndex = '1050';
			}
			return nav;
		},
		getBounceTarget: () => document.querySelector('.theme-viewer-wrap, .theme-viewer-images') || document.body,
		isMaintenance: () => false,
		decorateTriggerButton: (button) => {
			button.className = 'btn btn-blue btn-sm vw-top-viewer-trigger';
			button.style.marginRight = '6px';
			button.style.verticalAlign = 'middle';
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
		for (let i = 0; i < MAX_RETRY_COUNT; i++) {
			const adapter = resolveSiteAdapter();
			const urls = adapter.extractUrls();
			if (urls.length) {
				return createQueueSource(urls, 3);
			}
			if (adapter.isMaintenance()) {
				throw new Error('Maintenance page detected.');
			}
			await vim_comic_viewer.utils.timeout(RETRY_INTERVAL_MS);
		}
		return [];
	}

	/**
	 * Extracts image paths from Next.js server-side hydration payload (__next_f)
	 */
	function getUrlsFromNextF() {
		if (location.pathname !== initialPath) return [];
		try {
			const nextF = (unsafeWindow?.self?.__next_f) || (window.self?.__next_f) || (window.__next_f);
			if (!Array.isArray(nextF)) return [];

			const urls = [];
			for (let i = nextF.length - 1; i >= 0; i--) {
				const item = nextF[i];
				if (!Array.isArray(item)) continue;
				const chunkStr = typeof item[1] === 'string' ? item[1] : (typeof item[0] === 'string' ? item[0] : '');
				if (!chunkStr || (!chunkStr.includes('"images":') && !chunkStr.includes('images":'))) continue;

				const match = chunkStr.match(/\\?"images\\?"\s*:\s*(\[.*?\])/) || chunkStr.match(/"images"\s*:\s*(\[.*?\])/);
				if (match) {
					let jsonStr = match[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\').replace(/\\/g, '');
					const closeIdx = jsonStr.lastIndexOf(']');
					if (closeIdx !== -1) {
						jsonStr = jsonStr.substring(0, closeIdx + 1);
					}
					try {
						const images = JSON.parse(jsonStr);
						if (Array.isArray(images) && images.length > 0) {
							let found = false;
							for (const img of images) {
								if (img?.src) {
									urls.unshift(img.src);
									found = true;
								}
							}
							if (found) break;
						}
					} catch (e) {
						console.debug('[TokiViewer] Failed to parse images chunk from __next_f:', e);
					}
				}
			}

			if (urls.length === 0) {
				for (let i = nextF.length - 1; i >= 0; i--) {
					const item = nextF[i];
					if (!Array.isArray(item)) continue;
					const chunkStr = typeof item[1] === 'string' ? item[1] : (typeof item[0] === 'string' ? item[0] : '');
					if (!chunkStr) continue;
					
					const urlMatches = chunkStr.match(/https?:\/\/[^\s"'`\\>]+?\.(?:jpg|jpeg|png|webp)/g);
					if (urlMatches) {
						let found = false;
						for (let rawUrl of urlMatches) {
							rawUrl = rawUrl.replace(/\\/g, '');
							if (['board_uploads', 'toonflix', 'toon_category'].some(kw => rawUrl.includes(kw))) {
								if (!urls.includes(rawUrl)) {
									urls.unshift(rawUrl);
									found = true;
								}
							}
						}
						if (found) break;
					}
				}
			}

			if (urls.length > 0) {
				return [...new Set(urls)];
			}
		} catch (err) {
			console.debug('[TokiViewer] Error extracting URLs from __next_f:', err);
		}
		return [];
	}

	/**
	 * Extracts image paths from script elements (e.g. Next.js inline configurations)
	 */
	function getUrlsFromNextData() {
		if (location.pathname !== initialPath) return [];
		
		for (const script of document.querySelectorAll('script')) {
			const content = script.textContent || '';
			if (!content.includes('"images":') && !content.includes('images":')) continue;
			
			try {
				const match = content.match(/\\?"images\\?"\s*:\s*(\[.*?\])/) || content.match(/"images"\s*:\s*(\[.*?\])/);
				if (match) {
					let jsonStr = match[1];
					if (jsonStr.includes('\\"')) jsonStr = jsonStr.replace(/\\"/g, '"');
					if (jsonStr.includes('\\\\')) jsonStr = jsonStr.replace(/\\\\/g, '\\');
					
					const images = JSON.parse(jsonStr);
					if (Array.isArray(images) && images.length > 0) {
						const urls = images.map(img => img?.src).filter(Boolean);
						if (urls.length > 0) return urls;
					}
				}
			} catch (e) {
				console.debug('[TokiViewer] Failed to parse script JSON images:', e);
			}
		}

		try {
			const html = document.documentElement.outerHTML;
			const match = html.match(/\\?"images\\?"\s*:\s*(\[.*?\])/) || html.match(/"images"\s*:\s*(\[.*?\])/);
			if (match) {
				let jsonStr = match[1];
				if (jsonStr.includes('\\"')) jsonStr = jsonStr.replace(/\\"/g, '"');
				jsonStr = jsonStr.replace(/\\/g, '');
				const closeBracketIdx = jsonStr.indexOf(']');
				if (closeBracketIdx !== -1) {
					jsonStr = jsonStr.substring(0, closeBracketIdx + 1);
				}
				const images = JSON.parse(jsonStr);
				if (Array.isArray(images) && images.length > 0) {
					const urls = images.map(img => img?.src).filter(Boolean);
					if (urls.length > 0) return urls;
				}
			}
		} catch (e) {
			console.debug('[TokiViewer] Failed to parse HTML regex images:', e);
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
							return []; // API fetch not yet complete, still missing some src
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

	function filterNoiseImageUrls(urls) {
		const noiseKeywords = [
			'toon_category', 'logo', 'banner', 'avatar', 'thumb',
			'favicon', 'icon', 'ad_', 'widget', 'partner',
			'google', 'analytics', 'popup', 'loading'
		];
		return urls.filter((url) => {
			if (!url) return false;
			const lowerUrl = url.toLowerCase();
			return !noiseKeywords.some((kw) => lowerUrl.includes(kw));
		});
	}

	function extractFallbackImageUrlsFromDom() {
		const placeholders = document.querySelectorAll(".vw-imgs [aria-hidden='true'], .c-ADXBy [aria-hidden='true']");
		if (placeholders.length > 0) return null; // Still loading

		const urls = [];
		const selectors = [
			'.vw-imgs img', 'div.view-padding img', '.c-ADXBy img', '.c-cWVoJO img',
			'.view-content img', 'div.view-body img', '.view-img img', 'main.vw-main img',
			'div.vw-root img', 'div.toon-view img'
		];

		for (const sel of selectors) {
			try {
				document.querySelectorAll(sel).forEach((el) => {
					const src = el.getAttribute('src') || el.src || el.getAttribute('data-src') || el.getAttribute('data-original') || (el.dataset && Object.values(el.dataset)[0]);
					if (typeof src === 'string' && src.startsWith('http') && !urls.includes(src)) {
						urls.push(src);
					}
				});
			} catch (e) {
				console.debug('[TokiViewer] Error scanning selector:', sel, e);
			}
		}

		if (urls.length === 0) {
			try {
				document.querySelectorAll('img').forEach((img) => {
					const src = img.getAttribute('src') || img.src || img.getAttribute('data-src') || (img.dataset && Object.values(img.dataset)[0]);
					if (typeof src === 'string' && src.startsWith('http')) {
						const lowerSrc = src.toLowerCase();
						if (['board_uploads', 'toonflix', 'toon_category', 'data/file', 'data/toon'].some((kw) => lowerSrc.includes(kw))) {
							if (!urls.includes(src)) urls.push(src);
						}
					}
				});
			} catch (e) {
				console.debug('[TokiViewer] Error scanning generic img fallback:', e);
			}
		}

		return urls;
	}

	function getNtkImageUrls() {
		const reactUrls = getReactImages();
		if (reactUrls) return reactUrls;

		let urls = [];
		const nextFUrls = getUrlsFromNextF();
		if (nextFUrls && nextFUrls.length > 0) {
			urls.push(...nextFUrls);
		}

		const scriptUrls = getUrlsFromNextData();
		if (scriptUrls && scriptUrls.length > 0) {
			for (const u of scriptUrls) {
				if (!urls.includes(u)) urls.push(u);
			}
		}

		if (urls.length === 0) {
			const domUrls = extractFallbackImageUrlsFromDom();
			if (domUrls === null) return []; // Still loading
			urls.push(...domUrls);
		}

		const finalUrls = filterNoiseImageUrls(urls);

		if (location.pathname !== lastExtractedPath) {
			if (finalUrls.length === lastExtractedUrls.length && finalUrls.every((u, i) => u === lastExtractedUrls[i])) {
				return [];
			}
			lastExtractedPath = location.pathname;
			lastExtractedUrls = finalUrls;
		} else if (finalUrls.length > 0) {
			lastExtractedUrls = finalUrls;
		}

		return finalUrls;
	}

	async function main() {
		await hookNtk();
	}

	main();
});

define('tampermonkey_grants', function() {
	if (typeof GM !== 'undefined' && GM.getResourceText) {
		const originalGetResourceText = GM.getResourceText.bind(GM);
		GM.getResourceText = (...args) => Promise.resolve(originalGetResourceText(...args));
	}
	Object.assign(this.window, { GM, unsafeWindow });
});

requirejs.config({ deps: ['tampermonkey_grants'] });
load();

function fetchText(url) {
	return new Promise((resolve, reject) => {
		GM.xmlHttpRequest({
			method: 'GET',
			url,
			onload: (response) => {
				if (response.status === 200 && response.responseText) {
					resolve(response.responseText);
				} else {
					reject(new Error(`HTTP ${response.status}`));
				}
			},
			onerror: reject
		});
	});
}

async function updateLibraryBackground(url) {
	if (!url) return;
	try {
		const latestCode = await fetchLatestLibraryCode(url);
		if (latestCode) {
			await updateCachedLibrary(latestCode);
		}
	} catch (e) {
		console.error('[TokiViewer] Library update failed:', e);
	}
}

async function fetchLatestLibraryCode(url) {
	const gistIdMatch = url.match(/\/([a-f0-9]{32})\/raw\//);
	if (gistIdMatch) {
		const gistId = gistIdMatch[1];
		const filename = url.split('/').pop();
		const apiUrl = `https://api.github.com/gists/${gistId}?t=${Date.now()}`;
		try {
			const jsonText = await fetchText(apiUrl);
			const gistData = JSON.parse(jsonText);
			const fileData = gistData.files?.[filename];
			if (fileData?.content?.trim().length > 100) {
				return fileData.content;
			}
		} catch (e) {
			console.error('[TokiViewer] Failed to fetch or parse library metadata:', e);
		}
	}

	const gistUrl = url + (url.includes('?') ? '&' : '?') + 't=' + Date.now();
	const text = await fetchText(gistUrl);
	return text.trim().length > 100 ? text : null;
}

async function updateCachedLibrary(latestCode) {
	const currentCached = await GM.getValue('vim_comic_viewer_mobile_cached_code');
	if (latestCode !== currentCached) {
		await GM.setValue('vim_comic_viewer_mobile_cached_code', latestCode);
		console.log('[TokiViewer] Mobile library updated.');
	}
}

async function load() {
	if (typeof GM === "undefined" || !GM?.info?.script?.resources) {
		require(['main'], () => {}, console.error);
		return;
	}
	const links = GM.info.script.resources.filter(x => x.name.startsWith('link:'));
	await Promise.all(links.map(async ({ name, url }) => {
		let script;
		if (name === 'link:vim_comic_viewer') {
			script = await GM.getValue('vim_comic_viewer_mobile_cached_code') || await GM.getResourceText(name);
			updateLibraryBackground(url);
		} else {
			script = await GM.getResourceText(name);
		}
		define(name.replace('link:', ''), Function('require', 'exports', 'module', script));
	}));
	require(['main'], () => {}, console.error);
}