// ==UserScript==
// @name            토끼 마커
// @name:ko         토끼 마커
// @name:en         Toki Marker
// @version         261117190700
// @author          gemini
// @description     비로그인 상태에서 뉴토끼의 북마크를 로컬스토리지 및 Gist와 연동하여 관리하는 스크립트입니다.
// @description:ko  비로그인 상태에서 뉴토끼의 북마크를 로컬스토리지 및 Gist와 연동하여 관리하는 스크립트입니다.
// @description:en  Manage Newtoki bookmarks without logging in, syncing them with localStorage and GitHub Gist.
// @license         MIT
// @downloadURL     https://update.greasyfork.org/scripts/578316/TokiMarker.user.js
// @updateURL       https://update.greasyfork.org/scripts/578316/TokiMarker.meta.js
// @include         *://sbxh*.com/*
// @include         *://toki*.com/*
// @include         *://*.newtoki*.org/*
// @include         *://newtoki*.org/*
// @include         *://*.manatoki*.org/*
// @include         *://manatoki*.org/*
// @connect         api.github.com
// @connect         gist.githubusercontent.com
// @grant           GM_addStyle
// @grant           GM_addValueChangeListener
// @grant           GM_deleteValue
// @grant           GM_getValue
// @grant           GM_removeValueChangeListener
// @grant           GM_setClipboard
// @grant           GM_setValue
// @grant           GM_xmlhttpRequest
// ==/UserScript==

(function() {
	"use strict";
	var s$2 = new Set();
	var _css = async (t) => {
		if (s$2.has(t)) return;
		s$2.add(t);
		((c) => {
			if (typeof GM_addStyle === "function") GM_addStyle(c);
			else (document.head || document.documentElement).appendChild(document.createElement("style")).append(c);
		})(t);
	};
	_css(".my-local-fav-heart{-webkit-backdrop-filter:blur(8px)!important;z-index:10!important;background:#0f1218b8!important;border:1px solid #ffffff59!important;border-radius:50%!important;justify-content:center!important;align-items:center!important;width:42px!important;height:42px!important;padding:0!important;line-height:1!important;transition:background-color .18s,transform .18s,border-color .18s,box-shadow .18s!important;display:flex!important;box-shadow:0 4px 12px #00000059!important}.my-local-fav-heart.is-marked{background:#e63946eb!important;border-color:#ffffff80!important;box-shadow:0 6px 18px #e6394673!important}@media (hover:hover){.my-local-fav-heart:hover{transform:scale(1.08)!important}}.my-local-fav-heart svg{flex-shrink:0!important;transition:transform .18s!important;display:block!important}.my-local-fav-heart:active svg{transform:scale(.84)!important}#toki-continue-cta,#my-local-btn{box-sizing:border-box!important;vertical-align:middle!important;justify-content:center!important;align-items:center!important;gap:8px!important;line-height:1!important;text-decoration:none!important;display:inline-flex!important}#toki-continue-cta .ic,#my-local-btn .ic{justify-content:center!important;align-items:center!important;line-height:1!important;display:inline-flex!important}#toki-continue-cta svg,#my-local-btn svg,#toki-go-bookmark svg,#toki-novel-bookmark-btn svg{flex-shrink:0!important;display:block!important}#toki-continue-cta .t,#my-local-btn .t{line-height:1!important}#toki-continue-cta .s{justify-content:center!important;align-items:center!important;height:22px!important;padding:0 8px!important;line-height:1!important;display:inline-flex!important}.nd-actions #my-local-btn{border:1.5px solid var(--line,#e5e7eb)!important;background:var(--panel,#fff)!important;color:var(--ink-2,#4a5160)!important}.nd-actions #my-local-btn.is-on{color:#e63946!important;background:#e6394614!important;border-color:#e639468c!important}html[data-theme=dark] .nd-actions #my-local-btn.is-on{color:#ff6b78!important;background:#ff546324!important;border-color:#ff546399!important}#toki-go-bookmark{text-decoration:none!important}#toki-go-bookmark.is-bookmarked svg{color:#fbbf24!important}#toki-novel-bookmark-btn{box-sizing:border-box!important;border-radius:8px!important;justify-content:center!important;align-items:center!important;gap:6px!important;height:36px!important;padding:0 14px!important;font-weight:700!important;line-height:1!important;display:inline-flex!important}");
	var TAB_INSTANCE_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
	var TokiStorage = {
		tabId: TAB_INSTANCE_ID,
		getItem: (key, defaultValue = null) => {
			try {
				if (typeof GM_getValue !== "undefined") {
					const val = GM_getValue(key, defaultValue);
					return val !== void 0 ? val : defaultValue;
				}
				if (typeof localStorage !== "undefined") {
					const val = localStorage.getItem(key);
					return val !== null ? val : defaultValue;
				}
				return defaultValue;
			} catch {
				return defaultValue;
			}
		},
		setItem: (key, value) => {
			try {
				if (typeof GM_setValue !== "undefined") GM_setValue(key, value);
				else if (typeof localStorage !== "undefined") localStorage.setItem(key, String(value));
			} catch (e) {
				console.error(`[TokiStorage] Failed to set ${key}:`, e);
			}
		},
		removeItem: (key) => {
			try {
				if (typeof GM_deleteValue !== "undefined") GM_deleteValue(key);
				else if (typeof localStorage !== "undefined") localStorage.removeItem(key);
			} catch (e) {
				console.error(`[TokiStorage] Failed to remove ${key}:`, e);
			}
		},
		subscribeKey: (key, callback) => {
			if (typeof GM_addValueChangeListener !== "undefined") try {
				const id = GM_addValueChangeListener(key, (_name, _oldVal, newVal, remote) => {
					callback(newVal === null || newVal === void 0 ? null : String(newVal), Boolean(remote));
				});
				return () => {
					try {
						if (typeof GM_removeValueChangeListener !== "undefined") GM_removeValueChangeListener(id);
					} catch {}
				};
			} catch {}
			if (typeof window !== "undefined") {
				const onStorage = (e) => {
					if (e.key === key) callback(e.newValue, true);
				};
				window.addEventListener("storage", onStorage);
				return () => window.removeEventListener("storage", onStorage);
			}
			return () => {};
		},
		tryAcquireLease: (leaseKey, ttlMs = 25e3, now = Date.now()) => {
			const raw = TokiStorage.getItem(leaseKey);
			if (raw) try {
				const current = JSON.parse(raw);
				if (current && current.ownerId !== TAB_INSTANCE_ID && current.expiresAt > now) return false;
			} catch {}
			const next = {
				ownerId: TAB_INSTANCE_ID,
				expiresAt: now + ttlMs
			};
			TokiStorage.setItem(leaseKey, JSON.stringify(next));
			return true;
		},
		renewLease: (leaseKey, ttlMs = 25e3, now = Date.now()) => {
			const raw = TokiStorage.getItem(leaseKey);
			if (raw) try {
				const current = JSON.parse(raw);
				if (current && current.ownerId !== TAB_INSTANCE_ID && current.expiresAt > now) return false;
			} catch {}
			TokiStorage.setItem(leaseKey, JSON.stringify({
				ownerId: TAB_INSTANCE_ID,
				expiresAt: now + ttlMs
			}));
			return true;
		},
		releaseLease: (leaseKey) => {
			const raw = TokiStorage.getItem(leaseKey);
			if (!raw) return;
			try {
				const current = JSON.parse(raw);
				if (!current || current.ownerId === TAB_INSTANCE_ID) TokiStorage.removeItem(leaseKey);
			} catch {
				TokiStorage.removeItem(leaseKey);
			}
		}
	};
	var noticeListeners = new Set();
	var scanListeners = new Set();
	var syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("toki_update_sync") : null;
	if (syncChannel) syncChannel.onmessage = (e) => {
		if (e.data && typeof e.data === "object" && "type" in e.data) dispatchScanEvent(e.data, false);
	};
	function subscribeNotice(listener) {
		noticeListeners.add(listener);
		return () => {
			noticeListeners.delete(listener);
		};
	}
	function emitNotice(message, type = "default") {
		const event = {
			message,
			type
		};
		noticeListeners.forEach((fn) => fn(event));
	}
	function subscribeScanEvent(listener) {
		scanListeners.add(listener);
		return () => {
			scanListeners.delete(listener);
		};
	}
	function dispatchScanEvent(msg, broadcast = true) {
		scanListeners.forEach((fn) => fn(msg));
		if (broadcast && syncChannel) try {
			syncChannel.postMessage(msg);
		} catch {}
	}
	var ID_BOOKMARKS_WRAPPER = "my-local-bookmarks";
	var ID_MANHWA_BTN = "my-local-btn";
	var ID_THUMB_BTN = "my-local-thumb-btn";
	var ID_VIEWER_UI = "toki-go-bookmark";
	var ID_NOVEL_BOOKMARK_BTN = "toki-novel-bookmark-btn";
	var CATEGORIES = [
		"manhwa",
		"webtoon",
		"novel"
	];
	function checkIsMobile(ua) {
		const agent = ua ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
		return /Android|iPhone|iPad/i.test(agent);
	}
	checkIsMobile();
	var TokiDBMapper = {
		serialize: (data) => {
			const serialized = {
				manhwa: {},
				webtoon: {},
				novel: {}
			};
			for (const cat of CATEGORIES) {
				const catData = data[cat] || {};
				for (const workId of Object.keys(catData)) {
					const runtimeObj = catData[workId];
					if (!runtimeObj) continue;
					const extractId = (link) => {
						if (!link) return void 0;
						if (link === "#disabled") return "#disabled";
						const segments = link.split("?")[0].split("#")[0].split("/").filter(Boolean);
						return segments.length >= 3 ? segments[segments.length - 1] : void 0;
					};
					const storedObj = {
						title: runtimeObj.title,
						author: runtimeObj.author || void 0,
						genres: runtimeObj.genres || void 0,
						thumb: runtimeObj.thumb || void 0,
						status: runtimeObj.status,
						firstEpId: extractId(runtimeObj.firstEpLink),
						latestEp: runtimeObj.latestEp,
						lastReadEp: runtimeObj.lastReadEp || void 0,
						lastReadEpId: runtimeObj.lastReadEpLink ? extractId(runtimeObj.lastReadEpLink) : void 0,
						nextEp: runtimeObj.nextEp || void 0,
						nextEpId: runtimeObj.nextEpLink ? extractId(runtimeObj.nextEpLink) : void 0,
						addedAt: runtimeObj.addedAt,
						lastReadAt: runtimeObj.lastReadAt || void 0,
						lastScannedAt: runtimeObj.lastScannedAt || void 0,
						latestUpdatedAt: runtimeObj.latestUpdatedAt,
						updatedAt: runtimeObj.exactUpdatedAt || runtimeObj.parsedUpdatedAt || 0,
						paidEps: runtimeObj.paidEps && runtimeObj.paidEps.length > 0 ? runtimeObj.paidEps : void 0,
						paidToFreeAt: runtimeObj.paidToFreeTransitionAt || void 0,
						isMissing: runtimeObj.isMissing || void 0,
						progAt: runtimeObj.progAt || void 0,
						catAt: runtimeObj.catAt || void 0
					};
					for (const key of Object.keys(storedObj)) if (storedObj[key] === void 0) delete storedObj[key];
					serialized[cat][workId] = storedObj;
				}
			}
			return serialized;
		},
		deserialize: (storedData) => {
			if (!storedData || typeof storedData !== "object" || Array.isArray(storedData)) return {
				manhwa: {},
				webtoon: {},
				novel: {}
			};
			const record = storedData;
			const deserialized = {
				manhwa: {},
				webtoon: {},
				novel: {}
			};
			for (const cat of CATEGORIES) {
				const catData = record[cat] || {};
				for (const workId of Object.keys(catData)) {
					const raw = catData[workId];
					if (!raw || typeof raw !== "object") continue;
					if ("url" in raw || "id" in raw) {
						const addedAt = typeof raw.addedAt === "number" ? raw.addedAt : 0;
						const lastReadAt = typeof raw.lastReadAt === "number" ? raw.lastReadAt : null;
						const exactUpdatedAt = typeof raw.exactUpdatedAt === "number" ? raw.exactUpdatedAt : 0;
						const latestUpdatedAt = typeof raw.latestUpdatedAt === "number" ? raw.latestUpdatedAt : 0;
						deserialized[cat][workId] = {
							id: typeof raw.id === "string" && raw.id ? raw.id : workId,
							title: typeof raw.title === "string" ? raw.title : workId,
							author: typeof raw.author === "string" ? raw.author : "",
							genres: typeof raw.genres === "string" ? raw.genres : "",
							url: typeof raw.url === "string" && raw.url ? raw.url : `/${cat}/${workId}`,
							thumb: typeof raw.thumb === "string" ? raw.thumb : "",
							status: typeof raw.status === "string" && raw.status ? raw.status : "ongoing",
							firstEpLink: typeof raw.firstEpLink === "string" && raw.firstEpLink ? raw.firstEpLink : null,
							latestEp: typeof raw.latestEp === "string" ? raw.latestEp : "",
							lastReadEp: typeof raw.lastReadEp === "string" && raw.lastReadEp ? raw.lastReadEp : null,
							lastReadEpLink: typeof raw.lastReadEpLink === "string" && raw.lastReadEpLink ? raw.lastReadEpLink : null,
							lastReadAt,
							nextEp: typeof raw.nextEp === "string" && raw.nextEp ? raw.nextEp : null,
							nextEpLink: typeof raw.nextEpLink === "string" && raw.nextEpLink ? raw.nextEpLink : null,
							addedAt,
							latestUpdatedAt,
							exactUpdatedAt,
							parsedUpdatedAt: typeof raw.parsedUpdatedAt === "number" ? raw.parsedUpdatedAt : exactUpdatedAt,
							lastScannedAt: typeof raw.lastScannedAt === "number" ? raw.lastScannedAt : null,
							paidEps: Array.isArray(raw.paidEps) ? raw.paidEps : [],
							paidToFreeTransitionAt: typeof raw.paidToFreeTransitionAt === "number" ? raw.paidToFreeTransitionAt : 0,
							isMissing: Boolean(raw.isMissing),
							progAt: typeof raw.progAt === "number" ? raw.progAt : lastReadAt || 0,
							catAt: typeof raw.catAt === "number" ? raw.catAt : Math.max(exactUpdatedAt, latestUpdatedAt, addedAt)
						};
						continue;
					}
					const storedObj = raw;
					const getFullLink = (epId) => {
						if (epId === "#disabled") return "#disabled";
						return epId ? `/${cat}/${workId}/${epId}` : null;
					};
					const updatedAt = storedObj.updatedAt || 0;
					const latestUpdatedAt = storedObj.latestUpdatedAt || 0;
					const addedAt = storedObj.addedAt || 0;
					const lastReadAt = storedObj.lastReadAt || null;
					const runtimeObj = {
						id: workId,
						title: storedObj.title || workId,
						author: storedObj.author || "",
						genres: storedObj.genres || "",
						url: `/${cat}/${workId}`,
						thumb: storedObj.thumb || "",
						latestEp: storedObj.latestEp || "",
						firstEpLink: getFullLink(storedObj.firstEpId),
						lastReadEp: storedObj.lastReadEp || null,
						lastReadEpLink: getFullLink(storedObj.lastReadEpId),
						lastReadAt,
						nextEp: storedObj.nextEp || null,
						nextEpLink: getFullLink(storedObj.nextEpId),
						addedAt,
						latestUpdatedAt,
						exactUpdatedAt: updatedAt,
						parsedUpdatedAt: updatedAt,
						status: storedObj.status || "ongoing",
						lastScannedAt: storedObj.lastScannedAt || null,
						paidEps: Array.isArray(storedObj.paidEps) ? storedObj.paidEps : [],
						paidToFreeTransitionAt: storedObj.paidToFreeAt || 0,
						isMissing: Boolean(storedObj.isMissing),
						progAt: storedObj.progAt ?? (lastReadAt || 0),
						catAt: storedObj.catAt ?? Math.max(updatedAt, latestUpdatedAt, addedAt)
					};
					deserialized[cat][workId] = runtimeObj;
				}
			}
			return deserialized;
		}
	};
	function isValidCategory(val) {
		return Boolean(val && CATEGORIES.includes(val));
	}
	function getNormalizedPath(url, baseOrigin) {
		if (!url || typeof url !== "string") return "";
		const origin = baseOrigin ?? (typeof location !== "undefined" ? location.origin : "https://localhost");
		try {
			return new URL(url, origin).pathname.replace(/\/$/, "");
		} catch {
			return url.split("?")[0].split("#")[0].replace(/\/$/, "");
		}
	}
	function getRelativeUrl(url, currentHostname) {
		if (!url || typeof url !== "string") return url || "";
		const host = currentHostname ?? (typeof location !== "undefined" ? location.hostname : "");
		try {
			if (url.startsWith("http://") || url.startsWith("https://")) {
				const parsed = new URL(url);
				if (host && parsed.hostname === host) return parsed.pathname + parsed.search + parsed.hash;
			}
		} catch {}
		return url;
	}
	function parseViewerRoute(pathname) {
		const m = pathname.match(/^\/(manhwa|webtoon|novel)\/([^/?#]+)\/([^/?#]+)\/?$/i);
		if (!m) return null;
		return {
			category: m[1].toLowerCase(),
			workId: m[2],
			episodeId: m[3]
		};
	}
	function parseDetailRoute(pathname) {
		const m = pathname.match(/^\/(manhwa|webtoon|novel)\/([^/?#]+)\/?$/i);
		if (!m) return null;
		return {
			category: m[1].toLowerCase(),
			workId: m[2]
		};
	}
	function isViewerPage(pathname = location.pathname) {
		return parseViewerRoute(pathname) !== null;
	}
	function isDetailPage(pathname = location.pathname) {
		return parseDetailRoute(pathname) !== null;
	}
	function isFavoritesPage(pathname = location.pathname) {
		return pathname === "/favorites" || pathname === "/favorites/";
	}
	var KST_OFFSET_MS$1 = 324e5;
	var DAY_MS$1 = 864e5;
	var FUTURE_ROLLOVER_GRACE_MS = 1296e5;
	function getEffectiveTime(m) {
		return Math.max(m.exactUpdatedAt || 0, m.parsedUpdatedAt || 0, m.latestUpdatedAt || 0, m.lastReadAt || 0, m.addedAt || 0);
	}
	function formatDateTime(ts) {
		if (!ts) return "";
		const d = new Date(ts + KST_OFFSET_MS$1);
		const pad = (n) => n.toString().padStart(2, "0");
		return `${String(d.getUTCFullYear()).slice(2)}.${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
	}
	function parseExactUpdatedAt(baseTimestamp, now = Date.now()) {
		if (!baseTimestamp) return null;
		if ((baseTimestamp + KST_OFFSET_MS$1) % DAY_MS$1 === 0) return baseTimestamp + (now + KST_OFFSET_MS$1) % DAY_MS$1;
		return baseTimestamp;
	}
	function parseSiteDateToTimestamp(dateStr, now = Date.now()) {
		if (!dateStr) return 0;
		const trimmed = dateStr.trim();
		if (!trimmed) return 0;
		if (trimmed.includes("방금")) return now;
		if (trimmed.includes("초 전")) {
			const n = parseInt(trimmed, 10);
			return Number.isFinite(n) ? now - n * 1e3 : 0;
		}
		if (trimmed.includes("분 전")) {
			const n = parseInt(trimmed, 10);
			return Number.isFinite(n) ? now - n * 60 * 1e3 : 0;
		}
		if (trimmed.includes("시간 전")) {
			const n = parseInt(trimmed, 10);
			return Number.isFinite(n) ? now - n * 36e5 : 0;
		}
		if (trimmed.includes("일 전")) {
			const n = parseInt(trimmed, 10);
			return Number.isFinite(n) ? now - n * DAY_MS$1 : 0;
		}
		if (trimmed.includes("어제")) return now - DAY_MS$1;
		if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
			const isoTs = Date.parse(trimmed);
			return Number.isNaN(isoTs) ? 0 : isoTs;
		}
		const numericMatch = trimmed.match(/(?:(\d{2,4})[.\-/]\s*)?(\d{1,2})[.\-/]\s*(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/);
		if (!numericMatch) return 0;
		const hasExplicitYear = Boolean(numericMatch[1]);
		let year;
		if (hasExplicitYear) {
			year = parseInt(numericMatch[1], 10);
			if (year < 100) year += 2e3;
		} else year = new Date(now + KST_OFFSET_MS$1).getUTCFullYear();
		const month = parseInt(numericMatch[2], 10) - 1;
		const day = parseInt(numericMatch[3], 10);
		const hour = numericMatch[4] !== void 0 ? parseInt(numericMatch[4], 10) : 0;
		const minute = numericMatch[5] !== void 0 ? parseInt(numericMatch[5], 10) : 0;
		if (month < 0 || month > 11 || day < 1 || day > 31) return 0;
		let candidateTs = Date.UTC(year, month, day, hour, minute, 0) - KST_OFFSET_MS$1;
		if (!hasExplicitYear && candidateTs > now + FUTURE_ROLLOVER_GRACE_MS) candidateTs = Date.UTC(year - 1, month, day, hour, minute, 0) - KST_OFFSET_MS$1;
		return candidateTs;
	}
	function getTTL(m, now = Date.now()) {
		let lastUpdated = Math.max(m.exactUpdatedAt || 0, m.parsedUpdatedAt || 0, m.latestUpdatedAt || 0, m.addedAt || 0);
		if (!lastUpdated) lastUpdated = now;
		const daysSinceUpdate = (now - lastUpdated) / DAY_MS$1;
		if (m.status === "completed") {
			if (daysSinceUpdate <= 90) return 7 * DAY_MS$1;
			if (daysSinceUpdate <= 365) return 30 * DAY_MS$1;
			return Infinity;
		}
		if (m.lastReadEp != null) {
			if (daysSinceUpdate <= 1) return 36e5;
			if (daysSinceUpdate <= 7) return 216e5;
			return DAY_MS$1;
		}
		if (daysSinceUpdate <= 7) return 432e5;
		return DAY_MS$1;
	}
	var EPISODE_ITEM_SELECTOR = ".ep-list-v2 .ep-row-v2-link, .nd-ep-list .nd-ep-row-link, .ep-row-v2-link, .novel-eps li a, .novel-eps li.novel-ep-row, .serial-list .list-item a.item-subject, .list-wrap .list-item a.item-subject";
	var PAGER_LINK_SELECTOR = ".pager-window--desktop a.pager-num, .serial-page a, .list-page a, ul.pagination a, .pagination a";
	var EPISODE_DATE_SELECTOR = ".ep-row-v2-date, .nd-ep-row-date, .ne-date, .wr-date";
	var FIRST_EP_BUTTON_SELECTOR = ".cta-ghost, .nd-first-ep, .nd-actions .btn--primary, .theme-detail-actions button[onclick*=\"location.href\"]";
	var MAINTENANCE_BADGE_SELECTOR = ".ep-badge-inprog, .ep-badge-failed, .ep-badge-pending";
	var PAID_OR_SCHEDULED_BADGE_SELECTOR = ".ep-price-badge, .ne-price-badge, .ep-badge-scheduled";
	function extractShortEp(text) {
		if (!text) return "";
		const prefixMatch = text.match(/(외전|특별편|단편|번외편|번외|시즌\s*\d+)(?:\s*(?:제\s*)?(\d+(?:[.\-~]\d+)?)\s*(화|권)?)?/);
		const standardMatch = text.match(/(?:제\s*)?(\d+(?:[.\-~]\d+)?)\s*(화|권)/);
		const specialMatch = text.match(/(프롤로그|에필로그|후기|최종화|마지막화)/);
		if (prefixMatch && prefixMatch[2]) {
			const prefix = prefixMatch[1].replace(/\s+/g, "");
			const unit = prefixMatch[3] || "화";
			return `${prefix} ${prefixMatch[2]}${unit}`;
		}
		if (standardMatch) return `${standardMatch[1]}${standardMatch[2]}`;
		if (prefixMatch) return prefixMatch[1].replace(/\s+/g, "");
		if (specialMatch) return specialMatch[1];
		const lastWord = text.trim().split(/\s+/).pop();
		if (lastWord && /^\d+(?:[.\-~]\d+)?$/.test(lastWord)) return `${lastWord}화`;
		const fallbackText = text.split("-")[0].split("|")[0].trim();
		return fallbackText.length > 20 ? `${fallbackText.substring(0, 20)}...` : fallbackText;
	}
	function getEpisodeSequenceNumber(el) {
		const row = el.closest("[data-episode-number], [data-ep]");
		if (row) {
			const rawSeq = row.getAttribute("data-episode-number") || row.getAttribute("data-ep");
			if (rawSeq) {
				const parsed = parseFloat(rawSeq);
				if (!Number.isNaN(parsed)) return parsed;
			}
		}
		const v2NoEl = el.querySelector(".ep-row-v2-no, .ne-num") || el.closest("li, .novel-ep-row, .list-item")?.querySelector(".ep-row-v2-no, .wr-num, .ne-num");
		if (v2NoEl) {
			const parsed = parseFloat(v2NoEl.textContent?.trim() || "");
			if (!Number.isNaN(parsed)) return parsed;
		}
		return null;
	}
	function isMaintenanceEpisodeElement(el) {
		const row = el.closest("li, .novel-ep-row, .list-item");
		return Boolean(el.querySelector(MAINTENANCE_BADGE_SELECTOR) || row?.querySelector(MAINTENANCE_BADGE_SELECTOR));
	}
	function isPaidEpisodeElement(el) {
		const row = el.closest("li, .novel-ep-row, .list-item");
		if (Boolean(el.querySelector(PAID_OR_SCHEDULED_BADGE_SELECTOR) || row?.querySelector(PAID_OR_SCHEDULED_BADGE_SELECTOR))) return true;
		if (isMaintenanceEpisodeElement(el)) return false;
		if ((el.querySelector(".ep-row-v2-lock")?.textContent || "").trim().includes("⏰")) return true;
		if (el.classList.contains("ep-row-v2-link") && el.classList.contains("is-disabled")) return false;
		return Boolean(el.textContent?.includes("🔒"));
	}
	function getEpisodeTitleElement(el, category) {
		if (category === "novel") return el.querySelector(".ne-title") || el.querySelector(".ne-num") || el;
		return el.querySelector(".ne-title, .ep-row-v2-title strong, .nd-ep-row strong, .ep-row-v2-link strong, .ne-num, .ep-row-v2-title, .item-subject") || el;
	}
	function extractEpisodeLabel(el, category) {
		return extractShortEp(getEpisodeTitleElement(el, category).textContent);
	}
	function extractEpisodeDateText(el) {
		const dateEl = el.querySelector(EPISODE_DATE_SELECTOR) || el.closest("li, .novel-ep-row, .list-item")?.querySelector(EPISODE_DATE_SELECTOR);
		return dateEl ? (dateEl.textContent || "").trim() : "";
	}
	function parseDocumentEpisodes(doc, category, baseOrigin) {
		const rawNodes = Array.from(doc.querySelectorAll(EPISODE_ITEM_SELECTOR));
		const episodes = [];
		for (const rawEl of rawNodes) {
			if (rawEl.matches("li.novel-ep-row") && rawEl.querySelector("a")) continue;
			const label = extractEpisodeLabel(rawEl, category);
			if (!label) continue;
			const rawHref = rawEl.getAttribute("href")?.trim() || null;
			const hasExplicitDisable = rawEl.classList.contains("is-disabled") || rawEl.getAttribute("aria-disabled") === "true" || rawHref === "#disabled" || rawHref === "#";
			const isPaid = isPaidEpisodeElement(rawEl);
			const isDisabled = !isPaid && (hasExplicitDisable || !rawHref || isMaintenanceEpisodeElement(rawEl));
			const cleanHref = !isDisabled && rawHref && rawHref !== "#" ? rawHref : null;
			const sequence = getEpisodeSequenceNumber(rawEl);
			const dateText = extractEpisodeDateText(rawEl);
			const normalizedHref = cleanHref ? getNormalizedPath(cleanHref, baseOrigin) : "";
			const key = normalizedHref ? `href:${normalizedHref}` : sequence !== null ? `seq:${sequence}:${label}` : `label:${label}`;
			episodes.push({
				key,
				label,
				href: isDisabled ? "#disabled" : cleanHref,
				sequence,
				dateText,
				isPaid,
				isDisabled
			});
		}
		return deduplicateAndSortParsedEpisodes(episodes);
	}
	function deduplicateAndSortParsedEpisodes(episodes) {
		const seen = new Set();
		const unique = [];
		for (const ep of episodes) {
			if (seen.has(ep.key)) continue;
			seen.add(ep.key);
			unique.push(ep);
		}
		return unique.sort((a, b) => {
			if (a.sequence !== null && b.sequence !== null && a.sequence !== b.sequence) return b.sequence - a.sequence;
			return 0;
		});
	}
	function hasFirstEpButton(doc) {
		return Boolean(doc.querySelector(FIRST_EP_BUTTON_SELECTOR));
	}
	function extractFirstEpLink(doc, allEps) {
		const firstEpBtn = doc.querySelector(FIRST_EP_BUTTON_SELECTOR);
		if (firstEpBtn) {
			const onclickAttr = firstEpBtn.getAttribute("onclick");
			const onclickMatch = onclickAttr ? onclickAttr.match(/location\.href\s*=\s*['"]([^'"]+)['"]/) : null;
			const btnHref = onclickMatch ? onclickMatch[1] : firstEpBtn.getAttribute("href");
			if (btnHref && btnHref !== "#" && btnHref !== "#disabled") return btnHref;
		}
		for (let i = allEps.length - 1; i >= 0; i--) {
			const href = allEps[i].href;
			if (href && href !== "#disabled") return href;
		}
		return null;
	}
	function findFallbackNextEp(allEps, freeEps, targetEpLabel) {
		const epIdx = allEps.findIndex((ep) => ep.label === targetEpLabel);
		if (epIdx <= 0) return {
			nextEp: null,
			nextEpLink: null
		};
		const freeKeys = new Set(freeEps.map((ep) => ep.key));
		for (let i = epIdx - 1; i >= 0; i--) {
			const candidate = allEps[i];
			if (freeKeys.has(candidate.key)) return {
				nextEp: candidate.label,
				nextEpLink: candidate.isDisabled ? "#disabled" : candidate.href
			};
		}
		return {
			nextEp: null,
			nextEpLink: null
		};
	}
	function extractPagerUrls(doc, currentUrl, baseOrigin) {
		const origin = baseOrigin ?? (typeof location !== "undefined" ? location.origin : "https://localhost");
		const currentHref = currentUrl ?? (typeof location !== "undefined" ? location.href : origin);
		const rawLinks = Array.from(doc.querySelectorAll(PAGER_LINK_SELECTOR)).filter((a) => !a.classList.contains("is-active") && a.getAttribute("aria-current") !== "page").map((a) => a.getAttribute("href") || "").filter((href) => Boolean(href) && !href.endsWith("#disabled") && !href.endsWith("#") && !/[?&]epage=1(?:&|$)/.test(href)).map((href) => {
			try {
				return new URL(href, origin).href;
			} catch {
				return "";
			}
		}).filter((href) => Boolean(href) && href !== currentHref);
		return [...new Set(rawLinks)];
	}
	var RESERVED_CATEGORY_SLUGS = new Set([
		"updates",
		"new",
		"ing",
		"completed",
		"adult",
		"bl",
		"rank",
		"list",
		"search",
		"genre"
	]);
	var KST_OFFSET_MS = 324e5;
	var DAY_MS = 864e5;
	function detectSeriesPageAnomaly(status, doc, htmlText) {
		const isBlocked = status === 403 || status === 429 || htmlText.includes("cf-browser-verification") || htmlText.includes("Ray ID:") || doc.title.includes("Just a moment");
		return {
			is404: !isBlocked && (status === 404 || doc.title.includes("404:") || htmlText.includes("작품을 찾을 수 없습니다") || !doc.querySelector(".hero-v2-title, .nd-title, .novel-title, .theme-detail-title-line, .view-wrap") && doc.title.includes("찾을 수 없")),
			isBlocked
		};
	}
	function extractAuthor(htmlString, docTitle, doc) {
		if (doc) {
			const legacyAuthorRow = Array.from(doc.querySelectorAll(".theme-detail-info-row")).find((r) => (r.textContent || "").includes("작가"));
			if (legacyAuthorRow) {
				const text = legacyAuthorRow.querySelector(".theme-detail-info-value")?.textContent?.trim();
				if (text) return text;
			}
			const modernAuthor = doc.querySelector(".hero-v2-author, .nd-author")?.textContent?.trim();
			if (modernAuthor) return modernAuthor;
		}
		let rawTitle = docTitle || "";
		if (htmlString) {
			const titleMatch = htmlString.match(/<title>([^<]+)<\/title>/i);
			if (titleMatch) rawTitle = titleMatch[1];
		}
		const match = rawTitle.match(/^(.*?)\s*-\s*([^|]+?)\s*\|\s*(?:뉴토끼|마나토끼)/);
		if (match) {
			const candidate = match[2].trim();
			return /화$|권$|프롤로그|완결|단편|예고편|^\d/.test(candidate) ? "" : candidate;
		}
		return "";
	}
	function parseSeriesTitle(doc) {
		const titleEl = doc.querySelector(".theme-detail-title-line, .hero-v2-title, .nd-title, .crumb strong");
		return (titleEl ? (titleEl.textContent || "").trim() : doc.title.split("|")[0].trim()).replace(/\s+(일반웹툰|성인웹툰|BL\/GL|완결웹툰|일본만화|만화)$/i, "").trim();
	}
	function parseSeriesGenres(doc) {
		const genreEls = doc.querySelectorAll(".hero-v2-tags .hero-v2-tag, .nd-tags .nd-tag, .nd-genres .nd-genre");
		if (genreEls.length > 0) return Array.from(genreEls).map((el) => (el.textContent || "").trim().replace(/\s+/g, "")).filter(Boolean).join(" ");
		const legacyGenreRow = Array.from(doc.querySelectorAll(".theme-detail-info-row")).find((r) => (r.textContent || "").includes("장르"));
		if (legacyGenreRow) {
			const val = legacyGenreRow.querySelector(".theme-detail-info-value");
			if (val) return (val.textContent || "").trim();
		}
		return "";
	}
	function parseSeriesThumb(doc, baseOrigin) {
		const origin = baseOrigin ?? (typeof location !== "undefined" ? location.origin : "https://localhost");
		const thumbEl = doc.querySelector(".hero-v2-thumb img, .nd-thumb img, .view-img img");
		let newThumb = "";
		if (thumbEl) newThumb = thumbEl.getAttribute("src") || thumbEl.getAttribute("data-src") || "";
		if (!newThumb) {
			const metaOg = doc.querySelector("meta[property=\"og:image\"]");
			if (metaOg) newThumb = metaOg.getAttribute("content") || "";
		}
		if (!newThumb || newThumb.startsWith("data:")) return "";
		if (newThumb.startsWith("//")) return `https:${newThumb}`;
		if (newThumb.startsWith("/")) try {
			return new URL(newThumb, origin).href;
		} catch {
			return newThumb;
		}
		return newThumb;
	}
	function parseStatus(doc) {
		const statusEl = doc.querySelector(".hero-v2-badges .pill-status, .nd-badges .pill-status");
		if (statusEl) return statusEl.classList.contains("completed") || (statusEl.textContent || "").includes("완결") ? "completed" : "ongoing";
		return "ongoing";
	}
	function getCleanTitle(title) {
		if (!title) return "";
		return title.replace(/\[단독\]|\(완결\)|\[.*?\]|\(.*?\)/g, "").trim().split(/\s+/).slice(0, 3).join(" ");
	}
	function normalizeTitleForComparison(title) {
		if (!title) return "";
		return title.replace(/\[단독\]|\(완결\)|\[.*?\]|\(.*?\)/g, "").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
	}
	function findUnambiguousRecoveryMatch(results, targetTitle) {
		if (results.length === 0) return null;
		const trimmedTarget = targetTitle.trim();
		if (!trimmedTarget) return null;
		const exactMatches = results.filter((r) => r.title?.trim() === trimmedTarget);
		if (exactMatches.length === 1) return exactMatches[0];
		const normalizedTarget = normalizeTitleForComparison(targetTitle);
		if (normalizedTarget) {
			const normalizedMatches = results.filter((r) => normalizeTitleForComparison(r.title) === normalizedTarget);
			if (normalizedMatches.length === 1) return normalizedMatches[0];
		}
		return null;
	}
	function ensureStructure(data, currentHostname) {
		if (!data || typeof data !== "object" || Array.isArray(data)) return {
			manhwa: {},
			webtoon: {},
			novel: {}
		};
		const record = data;
		const cleanUrls = (obj) => {
			for (const k of Object.keys(obj)) {
				const item = obj[k];
				if (item && typeof item === "object") for (const prop of [
					"url",
					"firstEpLink",
					"lastReadEpLink",
					"nextEpLink",
					"thumb"
				]) {
					const val = item[prop];
					if (typeof val === "string" && val) item[prop] = getRelativeUrl(val, currentHostname);
				}
			}
		};
		const manhwa = record.manhwa && typeof record.manhwa === "object" ? { ...record.manhwa } : {};
		const webtoon = record.webtoon && typeof record.webtoon === "object" ? { ...record.webtoon } : {};
		const novel = record.novel && typeof record.novel === "object" ? { ...record.novel } : {};
		cleanUrls(manhwa);
		cleanUrls(webtoon);
		cleanUrls(novel);
		return {
			manhwa,
			webtoon,
			novel
		};
	}
	function buildSeriesSnapshotFromDoc(doc, htmlText, episodes, baseOrigin) {
		return {
			title: parseSeriesTitle(doc),
			author: extractAuthor(htmlText, doc.title, doc),
			genres: parseSeriesGenres(doc),
			thumb: parseSeriesThumb(doc, baseOrigin),
			status: parseStatus(doc),
			firstEpLink: extractFirstEpLink(doc, episodes),
			episodes
		};
	}
	function findEpisodeIndex(episodes, lastReadEpLink, lastReadEp, baseOrigin) {
		if (lastReadEpLink && lastReadEpLink !== "#disabled") {
			const targetPath = getNormalizedPath(lastReadEpLink, baseOrigin);
			if (targetPath) {
				const byLink = episodes.findIndex((ep) => Boolean(ep.href && ep.href !== "#disabled" && getNormalizedPath(ep.href, baseOrigin) === targetPath));
				if (byLink !== -1) return byLink;
			}
		}
		if (lastReadEp) return episodes.findIndex((ep) => ep.label === lastReadEp);
		return -1;
	}
	function applySeriesSnapshotToBookmark(base, snapshot, options = {}) {
		const now = options.now ?? Date.now();
		const scanType = options.scanType ?? "force";
		const m = {
			...base,
			paidEps: [...base.paidEps || []]
		};
		if (options.updateTitle && snapshot.title) m.title = snapshot.title;
		m.status = snapshot.status || m.status || "ongoing";
		m.lastScannedAt = now;
		if (!m.genres && snapshot.genres) m.genres = snapshot.genres;
		if (!m.author && snapshot.author) m.author = snapshot.author;
		if (snapshot.firstEpLink) m.firstEpLink = snapshot.firstEpLink;
		if (snapshot.thumb && m.thumb !== snapshot.thumb) m.thumb = snapshot.thumb;
		const allEps = snapshot.episodes;
		const freeEps = allEps.filter((ep) => !ep.isPaid);
		const fetchedPaidEps = allEps.filter((ep) => ep.isPaid).map((ep) => ep.label);
		let hasNewEp = false;
		if (freeEps.length > 0) {
			const latestFree = freeEps[0];
			const fetchedLatestEp = latestFree.label;
			const baseDateTs = latestFree.publishedAt !== void 0 ? latestFree.publishedAt : parseSiteDateToTimestamp(latestFree.dateText, now);
			const exactTime = latestFree.publishedAt !== void 0 ? latestFree.publishedAt : parseExactUpdatedAt(baseDateTs, now);
			const isNewEp = Boolean(fetchedLatestEp) && fetchedLatestEp !== m.latestEp;
			if (isNewEp && Boolean(m.paidEps && m.paidEps.includes(fetchedLatestEp))) m.paidToFreeTransitionAt = now;
			m.paidEps = fetchedPaidEps;
			if (isNewEp) {
				m.latestEp = fetchedLatestEp;
				m.latestUpdatedAt = now;
				m.exactUpdatedAt = exactTime !== null ? exactTime : now;
				m.parsedUpdatedAt = exactTime || baseDateTs || now;
				hasNewEp = true;
			} else if (scanType === "force" || !m.exactUpdatedAt) {
				m.latestEp = fetchedLatestEp;
				if (!m.exactUpdatedAt && baseDateTs) {
					m.exactUpdatedAt = exactTime !== null ? exactTime : baseDateTs;
					m.parsedUpdatedAt = exactTime || baseDateTs;
				} else if (scanType === "force" && baseDateTs) {
					if (Math.floor(((m.exactUpdatedAt || 0) + KST_OFFSET_MS) / DAY_MS) !== Math.floor((baseDateTs + KST_OFFSET_MS) / DAY_MS) || latestFree.publishedAt !== void 0) {
						m.exactUpdatedAt = exactTime !== null ? exactTime : baseDateTs;
						m.parsedUpdatedAt = exactTime || baseDateTs;
					}
				} else if (!m.parsedUpdatedAt && baseDateTs) m.parsedUpdatedAt = baseDateTs;
			}
			if (m.lastReadEpLink || m.lastReadEp) {
				const allEpsIdx = findEpisodeIndex(allEps, m.lastReadEpLink, m.lastReadEp, options.baseOrigin);
				if (allEpsIdx !== -1) {
					const matchedAll = allEps[allEpsIdx];
					m.lastReadEp = matchedAll.label;
					if (matchedAll.href && matchedAll.href !== "#disabled") m.lastReadEpLink = matchedAll.href;
				}
				const freeLastIdx = findEpisodeIndex(freeEps, m.lastReadEpLink, m.lastReadEp, options.baseOrigin);
				if (freeLastIdx > 0) {
					const nextEpEntry = freeEps[freeLastIdx - 1];
					m.nextEp = nextEpEntry.label;
					m.nextEpLink = nextEpEntry.isDisabled ? "#disabled" : nextEpEntry.href;
				} else if (freeLastIdx === 0) {
					m.nextEp = null;
					m.nextEpLink = null;
				} else if (freeLastIdx === -1 && m.lastReadEp) {
					const fallback = findFallbackNextEp(allEps, freeEps, m.lastReadEp);
					m.nextEp = fallback.nextEp;
					m.nextEpLink = fallback.nextEpLink;
				}
			}
		} else {
			m.paidEps = fetchedPaidEps;
			if (m.lastReadEp && allEps.length === 0) {
				m.lastReadEpLink = null;
				m.nextEpLink = null;
			}
		}
		return {
			bookmark: m,
			hasNewEp
		};
	}
	function parseSearchResultsFromDoc(doc, category) {
		const cards = doc.querySelectorAll(`.search-results-grid a[href*="/${category}/"], main a[href*="/${category}/"], .list-wrap a[href*="/${category}/"], .serial-list a[href*="/${category}/"]`);
		const found = [];
		const uniqueUrls = new Set();
		cards.forEach((a) => {
			const url = a.getAttribute("href");
			if (!url) return;
			const cleanPath = url.split("?")[0].split("#")[0];
			if (uniqueUrls.has(cleanPath)) return;
			const segments = cleanPath.split("/").filter(Boolean);
			if (segments.length !== 2 || segments[0] !== category) return;
			if (RESERVED_CATEGORY_SLUGS.has(segments[1].toLowerCase())) return;
			const titleEl = a.querySelector(".title, .post-title, strong, h3, .search-title, .subject");
			if (!titleEl && !a.classList.contains("card")) return;
			const titleText = (titleEl || a).textContent?.trim();
			if (!titleText) return;
			const imgNode = a.querySelector("img.search-thumb-img") || a.querySelector("img:not(.platform-icon)") || a.querySelector("img");
			const thumb = imgNode ? imgNode.getAttribute("src") || imgNode.getAttribute("data-src") || "" : "";
			const kindBadge = a.querySelector(".kind-badge");
			const kind = kindBadge ? kindBadge.textContent?.trim() || "" : "";
			const genreEl = a.querySelector(".genre");
			const genre = genreEl ? genreEl.textContent?.trim() || "" : "";
			const epEl = a.querySelector(".ep");
			const ep = epEl ? epEl.textContent?.trim() || "" : "";
			uniqueUrls.add(cleanPath);
			found.push({
				url: cleanPath,
				title: titleText,
				thumb,
				kind,
				genre,
				ep
			});
		});
		return found;
	}
	function createEmptyTimestampMap() {
		return {
			manhwa: {},
			webtoon: {},
			novel: {}
		};
	}
	function normalizeTimestampMap(raw) {
		const obj = raw && typeof raw === "object" ? raw : {};
		return {
			manhwa: obj.manhwa && typeof obj.manhwa === "object" ? { ...obj.manhwa } : {},
			webtoon: obj.webtoon && typeof obj.webtoon === "object" ? { ...obj.webtoon } : {},
			novel: obj.novel && typeof obj.novel === "object" ? { ...obj.novel } : {}
		};
	}
	function isPlainObject(val) {
		return Boolean(val && typeof val === "object" && !Array.isArray(val));
	}
	function unpackSyncEnvelope(parsed, options = {}) {
		if (!isPlainObject(parsed)) throw new Error("올바르지 않은 북마크 데이터 구조입니다.");
		const obj = parsed;
		const hasMeta = "_meta" in obj;
		const hasBookmarks = "bookmarks" in obj;
		const isEnvelope = isPlainObject(obj._meta) && isPlainObject(obj.bookmarks);
		if (hasMeta || hasBookmarks) {
			if (!isEnvelope) throw new Error("올바르지 않은 동기화 봉투(Envelope) 구조입니다.");
			const metaObj = obj._meta;
			if (metaObj.app !== void 0 && metaObj.app !== "toki-marker") throw new Error("토끼 마커 동기화 데이터가 아닙니다.");
			const bookmarksObj = obj.bookmarks;
			for (const cat of CATEGORIES) if (cat in bookmarksObj && bookmarksObj[cat] !== void 0 && !isPlainObject(bookmarksObj[cat])) throw new Error("올바르지 않은 북마크 카테고리 구조입니다.");
		} else if (Object.keys(obj).length === 0) {
			if (!options.allowEmptyObject) throw new Error("올바르지 않은 북마크 데이터 구조입니다.");
		} else {
			const hasValidCategory = CATEGORIES.some((cat) => isPlainObject(obj[cat]));
			const hasInvalidCategory = CATEGORIES.some((cat) => cat in obj && obj[cat] !== void 0 && !isPlainObject(obj[cat]));
			if (!hasValidCategory || hasInvalidCategory) throw new Error("올바르지 않은 북마크 데이터 구조입니다.");
		}
		const meta = isEnvelope ? obj._meta : null;
		const version = meta?.version ?? 1;
		const isDelta = Boolean(meta?.isDelta);
		const rawBookmarks = isEnvelope ? obj.bookmarks : obj;
		const bookmarks = ensureStructure(TokiDBMapper.deserialize(rawBookmarks));
		const rawTombstones = normalizeTimestampMap(isEnvelope ? obj.tombstones : null);
		const rawDeleted = normalizeTimestampMap(isEnvelope ? obj.deleted : null);
		const tombstones = createEmptyTimestampMap();
		for (const cat of CATEGORIES) {
			for (const [id, ts] of Object.entries(rawTombstones[cat])) if (ts > 0) tombstones[cat][id] = ts;
			for (const [id, ts] of Object.entries(rawDeleted[cat])) if (ts > (tombstones[cat][id] || 0)) tombstones[cat][id] = ts;
		}
		if (isEnvelope && obj.mutated && typeof obj.mutated === "object") {
			const mutatedMap = normalizeTimestampMap(obj.mutated);
			for (const cat of CATEGORIES) for (const [id, mutTs] of Object.entries(mutatedMap[cat])) {
				const item = bookmarks[cat][id];
				if (item && mutTs > 0) {
					item.catAt = Math.max(item.catAt || 0, mutTs);
					if (!item.lastReadEp && mutTs > (item.progAt || 0)) item.progAt = mutTs;
				}
			}
		}
		return {
			version,
			isEnvelope,
			isDelta,
			bookmarks,
			tombstones,
			prefs: isEnvelope && obj.prefs && typeof obj.prefs === "object" ? obj.prefs : void 0
		};
	}
	function getUserActivityClock(item) {
		return Math.max(item.addedAt || 0, item.progAt || 0, item.lastReadAt || 0);
	}
	function getProgressClock(item) {
		return Math.max(item.progAt || 0, item.lastReadAt || 0);
	}
	function getCatalogClock(item) {
		return Math.max(item.catAt || 0, item.exactUpdatedAt || 0, item.parsedUpdatedAt || 0, item.latestUpdatedAt || 0, item.addedAt || 0);
	}
	function joinBookmarkRecords(a, b) {
		const progA = getProgressClock(a);
		const progB = getProgressClock(b);
		const progWinner = (progA !== progB ? progA > progB : (a.lastReadAt || 0) !== (b.lastReadAt || 0) ? (a.lastReadAt || 0) > (b.lastReadAt || 0) : (a.lastReadEp || "") >= (b.lastReadEp || "")) ? a : b;
		const catA = getCatalogClock(a);
		const catB = getCatalogClock(b);
		const aWinsCatalog = catA !== catB ? catA > catB : (a.exactUpdatedAt || 0) !== (b.exactUpdatedAt || 0) ? (a.exactUpdatedAt || 0) > (b.exactUpdatedAt || 0) : (a.latestEp || "") >= (b.latestEp || "");
		const catWinner = aWinsCatalog ? a : b;
		const catLoser = aWinsCatalog ? b : a;
		const minAddedAt = Math.min(a.addedAt || Infinity, b.addedAt || Infinity);
		const addedAt = minAddedAt === Infinity ? 0 : minAddedAt;
		let nextEp = progWinner.nextEp;
		let nextEpLink = progWinner.nextEpLink;
		if (a.lastReadEp && a.lastReadEp === b.lastReadEp && catWinner.nextEpLink && (!nextEpLink || catWinner !== progWinner)) {
			nextEp = catWinner.nextEp;
			nextEpLink = catWinner.nextEpLink;
		}
		const latestEp = catWinner.latestEp || catLoser.latestEp;
		const lastReadEp = progWinner.lastReadEp;
		if (latestEp && lastReadEp && latestEp === lastReadEp) {
			nextEp = null;
			nextEpLink = null;
		}
		const paidEps = catWinner.paidEps && catWinner.paidEps.length > 0 ? [...catWinner.paidEps] : catLoser.paidEps && catLoser.paidEps.length > 0 ? [...catLoser.paidEps] : [];
		return {
			id: catWinner.id || catLoser.id,
			title: catWinner.title || catLoser.title,
			author: catWinner.author || catLoser.author,
			genres: catWinner.genres || catLoser.genres,
			url: catWinner.url || catLoser.url,
			thumb: catWinner.thumb || catLoser.thumb,
			status: catWinner.status || catLoser.status,
			firstEpLink: catWinner.firstEpLink || catLoser.firstEpLink,
			latestEp,
			lastReadEp,
			lastReadEpLink: progWinner.lastReadEpLink,
			lastReadAt: progWinner.lastReadAt,
			nextEp,
			nextEpLink,
			addedAt,
			latestUpdatedAt: Math.max(a.latestUpdatedAt || 0, b.latestUpdatedAt || 0),
			exactUpdatedAt: catWinner.exactUpdatedAt || catLoser.exactUpdatedAt || 0,
			parsedUpdatedAt: catWinner.parsedUpdatedAt || catLoser.parsedUpdatedAt || 0,
			lastScannedAt: Math.max(a.lastScannedAt || 0, b.lastScannedAt || 0) > 0 ? Math.max(a.lastScannedAt || 0, b.lastScannedAt || 0) : null,
			paidEps,
			paidToFreeTransitionAt: Math.max(a.paidToFreeTransitionAt || 0, b.paidToFreeTransitionAt || 0),
			isMissing: catWinner.isMissing,
			progAt: Math.max(progA, progB),
			catAt: Math.max(catA, catB)
		};
	}
	function joinBookmarkState(localBookmarks, localTombstones, remoteBookmarks, remoteTombstones = {}, options = {}) {
		const normRemoteTombstones = normalizeTimestampMap(remoteTombstones);
		if (options.forceOverwrite && !options.isDelta) return {
			merged: {
				manhwa: { ...remoteBookmarks.manhwa },
				webtoon: { ...remoteBookmarks.webtoon },
				novel: { ...remoteBookmarks.novel }
			},
			tombstones: normRemoteTombstones,
			hasChanges: true,
			deletedAppliedCount: 0
		};
		const merged = {
			manhwa: {},
			webtoon: {},
			novel: {}
		};
		const mergedTombstones = createEmptyTimestampMap();
		let deletedAppliedCount = 0;
		for (const cat of CATEGORIES) {
			const lCat = localBookmarks[cat] || {};
			const rCat = remoteBookmarks[cat] || {};
			const lTombs = localTombstones[cat] || {};
			const rTombs = normRemoteTombstones[cat] || {};
			const allKeys = new Set([
				...Object.keys(lCat),
				...Object.keys(rCat),
				...Object.keys(lTombs),
				...Object.keys(rTombs)
			]);
			for (const key of allKeys) {
				const lItem = lCat[key];
				const rItem = rCat[key];
				const lDel = lTombs[key] || 0;
				const rDel = rTombs[key] || 0;
				const maxDel = Math.max(lDel, rDel);
				if (options.forceOverwrite && options.isDelta) {
					if (rItem) {
						merged[cat][key] = { ...rItem };
						continue;
					}
					if (rDel > 0) {
						if (lItem) deletedAppliedCount++;
						mergedTombstones[cat][key] = maxDel;
						continue;
					}
				}
				const candidate = lItem && rItem ? joinBookmarkRecords(lItem, rItem) : lItem ? { ...lItem } : rItem ? { ...rItem } : null;
				if (!candidate) {
					if (maxDel > 0) mergedTombstones[cat][key] = maxDel;
					continue;
				}
				if (maxDel > getUserActivityClock(candidate)) {
					if (lItem) deletedAppliedCount++;
					mergedTombstones[cat][key] = maxDel;
				} else merged[cat][key] = candidate;
			}
		}
		return {
			merged,
			tombstones: mergedTombstones,
			hasChanges: deletedAppliedCount > 0 || JSON.stringify(TokiDBMapper.serialize(localBookmarks)) !== JSON.stringify(TokiDBMapper.serialize(merged)) || JSON.stringify(localTombstones) !== JSON.stringify(mergedTombstones),
			deletedAppliedCount
		};
	}
	var STORAGE_KEY = "toki_bookmarks";
	var PREF_KEY = "toki_sort_pref";
	var PIN_UP_KEY = "toki_pin_up";
	var PIN_CLR_KEY = "toki_pin_clr";
	var SORT_ASC_KEY = "toki_sort_asc";
	var SCAN_QUEUE_KEY = "toki_scan_queue";
	var SCAN_TOTAL_KEY = "toki_scan_total";
	var SCAN_COOLDOWN_UNTIL_KEY = "toki_scan_cooldown_until";
	var SCAN_LEASE_KEY = "toki_scan_lease";
	var SYNC_AT_KEY = "toki_last_sync_at";
	var REMOTE_AT_KEY = "toki_last_remote_at";
	var DIRTY_KEY = "toki_dirty_count";
	var GIST_TOKEN_KEY = "toki_gh_token";
	var GIST_ID_KEY = "toki_gist_id";
	var GIST_ETAG_KEY = "toki_gist_etag";
	var GIST_SYNC_MODE_KEY = "toki_sync_mode";
	var GIST_FALLBACK_KEY = "toki_sync_fallback";
	var GIST_OFFLINE_DIRTY_KEY = "toki_offline_dirty";
	var GIST_UNPUSHED_KEY = "toki_unpushed_changes";
	var GIST_RATE_REMAINING_KEY = "toki_rate_limit_remaining";
	var GIST_RATE_RESET_KEY = "toki_rate_limit_reset";
	var GIST_RATE_LIMIT_KEY = "toki_rate_limit_limit";
	var FAV_LAST_TAB_KEY = "toki_fav_last_tab";
	var FAV_LAST_VIEWED_KEY = "toki_fav_last_viewed";
	var FAV_VIEW_MODE_KEY = "toki_fav_view_mode";
	var CLOCK_OFFSET_KEY = "toki_clock_offset";
	var LAST_PUSH_TIME_KEY = "toki_last_push_time";
	var AUTO_SCAN_NOTICE_KEY = "toki_auto_scan_notice";
	var SECURITY_MODE_KEY = "toki_security_mode";
	var TEXT_BRIDGE_AT_KEY = "toki_last_text_bridge_at";
	var DELETED_BOOKMARKS_KEY = "toki_deleted_bookmarks";
	var MUTATED_BOOKMARKS_KEY = "toki_mutated_bookmarks";
	var TokiPreferences = {
		getSortPref: () => TokiStorage.getItem("toki_sort_pref") || "siteUpdateDesc",
		setSortPref: (pref) => TokiStorage.setItem(PREF_KEY, pref),
		getPinUp: () => TokiStorage.getItem(PIN_UP_KEY) !== "false",
		setPinUp: (val) => TokiStorage.setItem(PIN_UP_KEY, val ? "true" : "false"),
		getPinClr: () => TokiStorage.getItem(PIN_CLR_KEY) === "true",
		setPinClr: (val) => TokiStorage.setItem(PIN_CLR_KEY, val ? "true" : "false"),
		getSortAsc: () => TokiStorage.getItem(SORT_ASC_KEY) === "true",
		setSortAsc: (val) => TokiStorage.setItem(SORT_ASC_KEY, val ? "true" : "false"),
		getLastTab: () => {
			const saved = TokiStorage.getItem(FAV_LAST_TAB_KEY);
			return isValidCategory(saved) ? saved : "manhwa";
		},
		setLastTab: (tab) => TokiStorage.setItem(FAV_LAST_TAB_KEY, tab),
		getViewMode: () => {
			return TokiStorage.getItem("toki_fav_view_mode") === "list" ? "list" : "grid";
		},
		setViewMode: (mode) => TokiStorage.setItem(FAV_VIEW_MODE_KEY, mode),
		getAutoScanNotice: () => TokiStorage.getItem(AUTO_SCAN_NOTICE_KEY) !== "false",
		setAutoScanNotice: (enabled) => TokiStorage.setItem(AUTO_SCAN_NOTICE_KEY, enabled ? "true" : "false")
	};
	var TOMBSTONE_RETENTION_MS = 7776e6;
	var BATCH_FLUSH_DELAY_MS = 250;
	function areStringArraysEqual(a, b) {
		const arrA = a || [];
		const arrB = b || [];
		if (arrA.length !== arrB.length) return false;
		for (let i = 0; i < arrA.length; i++) if (arrA[i] !== arrB[i]) return false;
		return true;
	}
	function hasProgressChanged(oldItem, newItem) {
		return oldItem.lastReadEp !== newItem.lastReadEp || oldItem.lastReadEpLink !== newItem.lastReadEpLink || (oldItem.lastReadAt || 0) !== (newItem.lastReadAt || 0);
	}
	function hasCatalogChanged(oldItem, newItem) {
		return oldItem.title !== newItem.title || oldItem.author !== newItem.author || oldItem.status !== newItem.status || oldItem.latestEp !== newItem.latestEp || (oldItem.latestUpdatedAt || 0) !== (newItem.latestUpdatedAt || 0) || (oldItem.exactUpdatedAt || 0) !== (newItem.exactUpdatedAt || 0) || oldItem.nextEp !== newItem.nextEp || oldItem.nextEpLink !== newItem.nextEpLink || oldItem.url !== newItem.url || oldItem.firstEpLink !== newItem.firstEpLink || oldItem.genres !== newItem.genres || oldItem.thumb !== newItem.thumb || Boolean(oldItem.isMissing) !== Boolean(newItem.isMissing) || (oldItem.paidToFreeTransitionAt || 0) !== (newItem.paidToFreeTransitionAt || 0) || !areStringArraysEqual(oldItem.paidEps, newItem.paidEps);
	}
	function cloneBookmarkCollection(source) {
		const result = {
			manhwa: {},
			webtoon: {},
			novel: {}
		};
		for (const cat of CATEGORIES) {
			const catObj = source[cat] || {};
			for (const [id, item] of Object.entries(catObj)) result[cat][id] = {
				...item,
				paidEps: item.paidEps ? [...item.paidEps] : []
			};
		}
		return result;
	}
	var memoryCache = null;
	var cachedStorageSnapshot = null;
	var tombstonesCache = null;
	var cachedTombstonesSnapshot = null;
	var batchFlushTimer = null;
	var crossTabListenersBound = false;
	var storeListeners = new Set();
	function notifyStoreListeners() {
		storeListeners.forEach((fn) => fn());
	}
	function pruneTombstones(map, now = Date.now()) {
		const cutoff = now - TOMBSTONE_RETENTION_MS;
		const cleaned = createEmptyTimestampMap();
		for (const cat of CATEGORIES) for (const [id, ts] of Object.entries(map[cat] || {})) if (ts && ts >= cutoff) cleaned[cat][id] = ts;
		return cleaned;
	}
	function loadBookmarksIntoMemory() {
		const raw = TokiStorage.getItem(STORAGE_KEY);
		if (memoryCache && raw === cachedStorageSnapshot) return memoryCache;
		try {
			const parsed = raw ? JSON.parse(raw) : null;
			memoryCache = ensureStructure(TokiDBMapper.deserialize(parsed));
			cachedStorageSnapshot = raw;
		} catch {
			memoryCache = {
				manhwa: {},
				webtoon: {},
				novel: {}
			};
			cachedStorageSnapshot = raw;
		}
		return memoryCache;
	}
	function loadTombstonesIntoMemory() {
		const raw = TokiStorage.getItem(DELETED_BOOKMARKS_KEY);
		if (tombstonesCache && raw === cachedTombstonesSnapshot) return tombstonesCache;
		try {
			tombstonesCache = normalizeTimestampMap(raw ? JSON.parse(raw) : null);
			cachedTombstonesSnapshot = raw;
		} catch {
			tombstonesCache = createEmptyTimestampMap();
			cachedTombstonesSnapshot = raw;
		}
		return tombstonesCache;
	}
	function flushMemoryToStorage() {
		if (batchFlushTimer) {
			clearTimeout(batchFlushTimer);
			batchFlushTimer = null;
		}
		if (memoryCache) {
			const serialized = JSON.stringify(TokiDBMapper.serialize(memoryCache));
			cachedStorageSnapshot = serialized;
			TokiStorage.setItem(STORAGE_KEY, serialized);
		}
		if (tombstonesCache) {
			const cleaned = pruneTombstones(tombstonesCache);
			tombstonesCache = cleaned;
			const rawTombs = JSON.stringify(cleaned);
			cachedTombstonesSnapshot = rawTombs;
			TokiStorage.setItem(DELETED_BOOKMARKS_KEY, rawTombs);
		}
	}
	var TokiStore = {
		state: {
			filters: {
				states: [],
				genres: []
			},
			filterMode: "AND",
			searchQuery: "",
			activeTab: TokiPreferences.getLastTab(),
			isScanning: false,
			isSyncing: false,
			btnTimeout: null,
			debounceTimer: null,
			isPushing: false
		},
		subscribe: (listener) => {
			storeListeners.add(listener);
			return () => {
				storeListeners.delete(listener);
			};
		},
		initCrossTabSync: () => {
			if (crossTabListenersBound) return;
			crossTabListenersBound = true;
			TokiStorage.subscribeKey(STORAGE_KEY, (newVal, remote) => {
				if (remote && newVal !== cachedStorageSnapshot) {
					memoryCache = null;
					cachedStorageSnapshot = null;
					loadBookmarksIntoMemory();
					notifyStoreListeners();
				}
			});
			TokiStorage.subscribeKey(DELETED_BOOKMARKS_KEY, (newVal, remote) => {
				if (remote && newVal !== cachedTombstonesSnapshot) {
					tombstonesCache = null;
					cachedTombstonesSnapshot = null;
					loadTombstonesIntoMemory();
				}
			});
			if (typeof window !== "undefined") window.addEventListener("pagehide", () => flushMemoryToStorage());
		},
		invalidateCache: () => {
			memoryCache = null;
			cachedStorageSnapshot = null;
			tombstonesCache = null;
			cachedTombstonesSnapshot = null;
		},
		flushPersistence: () => {
			flushMemoryToStorage();
		},
		getBookmarks: () => {
			return cloneBookmarkCollection(loadBookmarksIntoMemory());
		},
		getDeletedBookmarks: () => {
			return normalizeTimestampMap(loadTombstonesIntoMemory());
		},
		getMutatedBookmarks: () => {
			try {
				const raw = TokiStorage.getItem(MUTATED_BOOKMARKS_KEY);
				return normalizeTimestampMap(raw ? JSON.parse(raw) : null);
			} catch {
				return createEmptyTimestampMap();
			}
		},
		saveBookmarkMetadata: (deletedMap, mutatedMap) => {
			const cleaned = pruneTombstones(deletedMap);
			tombstonesCache = cleaned;
			const rawTombs = JSON.stringify(cleaned);
			cachedTombstonesSnapshot = rawTombs;
			TokiStorage.setItem(DELETED_BOOKMARKS_KEY, rawTombs);
			if (mutatedMap) TokiStorage.setItem(MUTATED_BOOKMARKS_KEY, JSON.stringify(mutatedMap));
		},
		saveBookmarks: (data, opts) => {
			const newStructured = ensureStructure(cloneBookmarkCollection(data));
			const oldStructured = loadBookmarksIntoMemory();
			const tombstones = normalizeTimestampMap(loadTombstonesIntoMemory());
			const source = opts?.source ?? "user";
			const now = Date.now();
			let hasCoreChanges = false;
			let scanTimestampChanged = false;
			for (const cat of CATEGORIES) {
				const oldCat = oldStructured[cat] || {};
				const newCat = newStructured[cat] || {};
				const oldKeys = Object.keys(oldCat);
				const newKeys = Object.keys(newCat);
				if (oldKeys.length !== newKeys.length) hasCoreChanges = true;
				if (!opts?.silent) {
					for (const id of oldKeys) if (!newCat[id]) {
						tombstones[cat][id] = now;
						hasCoreChanges = true;
					}
				}
				for (const id of newKeys) {
					const nextItem = newCat[id];
					const prevItem = oldCat[id];
					if (!prevItem) {
						hasCoreChanges = true;
						if (!opts?.silent) {
							nextItem.catAt = Math.max(nextItem.catAt || 0, now);
							if (source === "user") nextItem.progAt = Math.max(nextItem.progAt || 0, nextItem.lastReadAt || 0, nextItem.addedAt || now);
							delete tombstones[cat][id];
						}
						continue;
					}
					const progDiff = hasProgressChanged(prevItem, nextItem);
					const catDiff = hasCatalogChanged(prevItem, nextItem);
					if (progDiff) {
						hasCoreChanges = true;
						if (!opts?.silent) {
							nextItem.progAt = Math.max(now, nextItem.lastReadAt || 0);
							delete tombstones[cat][id];
						}
					} else if (nextItem.progAt === void 0) nextItem.progAt = prevItem.progAt ?? (prevItem.lastReadAt || 0);
					if (catDiff) {
						hasCoreChanges = true;
						if (!opts?.silent) nextItem.catAt = now;
					} else if (nextItem.catAt === void 0) nextItem.catAt = prevItem.catAt ?? Math.max(prevItem.exactUpdatedAt || 0, prevItem.latestUpdatedAt || 0, prevItem.addedAt || 0);
					if ((prevItem.lastScannedAt || 0) !== (nextItem.lastScannedAt || 0)) scanTimestampChanged = true;
				}
			}
			memoryCache = newStructured;
			tombstonesCache = pruneTombstones(tombstones, now);
			if (opts?.batchFlush) {
				if (!batchFlushTimer) batchFlushTimer = setTimeout(() => flushMemoryToStorage(), BATCH_FLUSH_DELAY_MS);
			} else flushMemoryToStorage();
			if (hasCoreChanges && !opts?.silent) {
				const dc = parseInt(TokiStorage.getItem("toki_dirty_count") || "0", 10) || 0;
				TokiStorage.setItem(DIRTY_KEY, (dc + 1).toString());
				TokiStorage.setItem(GIST_UNPUSHED_KEY, "true");
				if (opts?.isFallbackMode) TokiStorage.setItem(GIST_OFFLINE_DIRTY_KEY, "true");
			}
			if (hasCoreChanges || scanTimestampChanged) notifyStoreListeners();
		},
		mergeBookmarkCollections: (localData, remoteData, options = {}) => {
			const localTombstones = TokiStore.getDeletedBookmarks();
			if (options.incomingMutated) {
				const mutMap = normalizeTimestampMap(options.incomingMutated);
				for (const cat of CATEGORIES) for (const [id, ts] of Object.entries(mutMap[cat])) {
					const rItem = remoteData[cat]?.[id];
					if (rItem && ts > 0) {
						rItem.catAt = Math.max(rItem.catAt || 0, ts);
						if (!rItem.lastReadEp && ts > (rItem.progAt || 0)) rItem.progAt = ts;
					}
				}
			}
			const { merged, tombstones, hasChanges, deletedAppliedCount } = joinBookmarkState(localData, localTombstones, remoteData, options.incomingDeleted, {
				forceOverwrite: options.forceOverwrite,
				isDelta: options.isDelta
			});
			TokiStore.saveBookmarkMetadata(tombstones);
			return {
				merged,
				hasChanges,
				deletedAppliedCount
			};
		}
	};
	var TokenCodec = {
		encode: (token) => {
			if (!token) return "";
			try {
				return btoa(token);
			} catch {
				return "";
			}
		},
		decode: (encoded) => {
			if (!encoded) return "";
			try {
				const decoded = atob(encoded);
				if (/[^\x20-\x7E]/.test(decoded)) return "";
				return decoded;
			} catch {
				return "";
			}
		},
		mask: (token) => {
			if (!token) return "";
			if (token.length <= 8) return "••••••••";
			return `${token.slice(0, 4)}${"•".repeat(Math.min(6, token.length - 8))}${token.slice(-4)}`;
		}
	};
	function uint8ToBase64(bytes) {
		const CHUNK_SIZE = 8192;
		const chunks = [];
		for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
			const slice = bytes.subarray(i, i + CHUNK_SIZE);
			chunks.push(String.fromCharCode(...Array.from(slice)));
		}
		return btoa(chunks.join(""));
	}
	function base64ToUint8(base64) {
		const clean = base64.replace(/\s+/g, "");
		let binary;
		try {
			binary = atob(clean);
		} catch {
			throw new Error("손상되었거나 올바르지 않은 압축 코드입니다.");
		}
		const bytes = new Uint8Array(new ArrayBuffer(binary.length));
		for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
		return bytes;
	}
	async function transformBytesWithStream(bytes, stream) {
		const reader = stream.readable.getReader();
		const writer = stream.writable.getWriter();
		const readPromise = (async () => {
			const chunks = [];
			let totalLength = 0;
			try {
				while (true) {
					const { value, done } = await reader.read();
					if (done) break;
					chunks.push(value);
					totalLength += value.byteLength;
				}
			} finally {
				reader.releaseLock();
			}
			const merged = new Uint8Array(new ArrayBuffer(totalLength));
			let offset = 0;
			for (const chunk of chunks) {
				merged.set(chunk, offset);
				offset += chunk.byteLength;
			}
			return merged;
		})();
		const writePromise = (async () => {
			try {
				await writer.write(bytes);
				await writer.close();
			} catch (err) {
				try {
					await writer.abort(err);
				} catch {}
				throw err;
			} finally {
				writer.releaseLock();
			}
		})();
		const [result] = await Promise.all([readPromise, writePromise]);
		return result;
	}
	async function compressToSyncCode(jsonString) {
		const encoded = new TextEncoder().encode(jsonString);
		const rawBytes = new Uint8Array(new ArrayBuffer(encoded.byteLength));
		rawBytes.set(encoded);
		if (typeof CompressionStream !== "undefined") try {
			return `TM1:${uint8ToBase64(await transformBytesWithStream(rawBytes, new CompressionStream("deflate-raw")))}`;
		} catch (err) {
			console.warn("[Compression] CompressionStream failed, falling back to TM0:", err);
		}
		return `TM0:${uint8ToBase64(rawBytes)}`;
	}
	async function decompressFromSyncCode(rawInput) {
		const trimmed = (rawInput || "").trim();
		if (!trimmed) throw new Error("입력된 동기화 코드가 비어 있습니다.");
		if (trimmed.startsWith("{")) return trimmed;
		const compact = trimmed.replace(/\s+/g, "");
		if (compact.startsWith("TM1:")) {
			if (typeof DecompressionStream === "undefined") throw new Error("현재 브라우저에서 DecompressionStream을 지원하지 않습니다.");
			const compressedBytes = base64ToUint8(compact.slice(4));
			try {
				const decompressed = await transformBytesWithStream(compressedBytes, new DecompressionStream("deflate-raw"));
				return new TextDecoder().decode(decompressed);
			} catch {
				throw new Error("압축 해제에 실패했습니다. 코드가 손상되었거나 일부가 누락되었습니다.");
			}
		}
		if (compact.startsWith("TM0:")) {
			const bytes = base64ToUint8(compact.slice(4));
			return new TextDecoder().decode(bytes);
		}
		throw new Error("인식할 수 없는 코드 형식입니다. (TM1:, TM0: 또는 JSON 형식이어야 합니다)");
	}
	function getLastSyncAnchorTimestamp() {
		const lastGistSync = parseInt(TokiStorage.getItem("toki_last_sync_at") || "0", 10) || 0;
		const lastTextBridge = parseInt(TokiStorage.getItem("toki_last_text_bridge_at") || "0", 10) || 0;
		return Math.max(lastGistSync, lastTextBridge);
	}
	function resolveScopeSinceTimestamp(scope) {
		const now = Date.now();
		switch (scope) {
			case "delta_12h": return {
				isDelta: true,
				sinceTimestamp: now - 432e5
			};
			case "delta_24h": return {
				isDelta: true,
				sinceTimestamp: now - 864e5
			};
			case "delta_7d": return {
				isDelta: true,
				sinceTimestamp: now - 6048e5
			};
			case "delta_auto": {
				const anchor = getLastSyncAnchorTimestamp();
				if (anchor > 0) return {
					isDelta: true,
					sinceTimestamp: anchor
				};
				return {
					isDelta: false,
					sinceTimestamp: 0
				};
			}
			default: return {
				isDelta: false,
				sinceTimestamp: 0
			};
		}
	}
	function getSyncScopePreview(scope = "delta_auto") {
		const bookmarks = TokiStore.getBookmarks();
		const deletedMap = TokiStore.getDeletedBookmarks();
		const { isDelta, sinceTimestamp } = resolveScopeSinceTimestamp(scope);
		let workCount = 0;
		let deletedCount = 0;
		for (const cat of CATEGORIES) {
			const catMarks = bookmarks[cat] || {};
			const catDeleted = deletedMap[cat] || {};
			for (const item of Object.values(catMarks)) {
				const itemLastActive = Math.max(getEffectiveTime(item), item.lastScannedAt || 0, item.progAt || 0, item.catAt || 0);
				if (!isDelta || itemLastActive >= sinceTimestamp) workCount++;
			}
			for (const delTs of Object.values(catDeleted)) {
				if (!delTs) continue;
				if (!isDelta || delTs >= sinceTimestamp) deletedCount++;
			}
		}
		return {
			scope,
			isDelta,
			sinceTimestamp,
			workCount,
			deletedCount
		};
	}
	function buildSyncPayload(scope = "delta_auto") {
		const bookmarks = TokiStore.getBookmarks();
		const deletedMap = TokiStore.getDeletedBookmarks();
		const { isDelta, sinceTimestamp } = resolveScopeSinceTimestamp(scope);
		const filteredBookmarks = {
			manhwa: {},
			webtoon: {},
			novel: {}
		};
		const filteredTombstones = {};
		let workCount = 0;
		let deletedCount = 0;
		for (const cat of CATEGORIES) {
			const catMarks = bookmarks[cat] || {};
			const catDeleted = deletedMap[cat] || {};
			for (const [id, item] of Object.entries(catMarks)) {
				const itemLastActive = Math.max(getEffectiveTime(item), item.lastScannedAt || 0, item.progAt || 0, item.catAt || 0);
				if (!isDelta || itemLastActive >= sinceTimestamp) {
					filteredBookmarks[cat][id] = item;
					workCount++;
				}
			}
			for (const [delId, delTs] of Object.entries(catDeleted)) {
				if (!delTs) continue;
				if (!isDelta || delTs >= sinceTimestamp) {
					if (!filteredTombstones[cat]) filteredTombstones[cat] = {};
					filteredTombstones[cat][delId] = delTs;
					deletedCount++;
				}
			}
		}
		const prefs = {
			sort: TokiPreferences.getSortPref(),
			pinUp: TokiPreferences.getPinUp(),
			pinClr: TokiPreferences.getPinClr(),
			sortAsc: TokiPreferences.getSortAsc(),
			lastTab: TokiPreferences.getLastTab()
		};
		return {
			_meta: {
				app: "toki-marker",
				version: 3,
				scope,
				isDelta,
				sinceTimestamp,
				exportedAt: Date.now(),
				workCount,
				deletedCount
			},
			bookmarks: TokiDBMapper.serialize(filteredBookmarks),
			tombstones: deletedCount > 0 ? filteredTombstones : void 0,
			deleted: deletedCount > 0 ? filteredTombstones : void 0,
			prefs
		};
	}
	async function exportSyncText(scope = "delta_auto") {
		const payload = buildSyncPayload(scope);
		const rawJson = JSON.stringify(payload);
		const code = await compressToSyncCode(rawJson);
		if (payload._meta.workCount > 0 || payload._meta.deletedCount > 0) TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
		const rawLength = rawJson.length;
		const compressedLength = code.length;
		const compressionRatio = rawLength > 0 ? Math.max(0, Math.round((1 - compressedLength / rawLength) * 100)) : 0;
		return {
			code,
			scope,
			isDelta: payload._meta.isDelta,
			sinceTimestamp: payload._meta.sinceTimestamp,
			workCount: payload._meta.workCount,
			deletedCount: payload._meta.deletedCount,
			rawLength,
			compressedLength,
			compressionRatio
		};
	}
	function applyImportedPreferences(prefs) {
		if (!prefs || typeof prefs !== "object") return false;
		let updated = false;
		if (typeof prefs.sort === "string" && prefs.sort) {
			TokiPreferences.setSortPref(prefs.sort);
			updated = true;
		}
		if (typeof prefs.pinUp === "boolean") {
			TokiPreferences.setPinUp(prefs.pinUp);
			updated = true;
		}
		if (typeof prefs.pinClr === "boolean") {
			TokiPreferences.setPinClr(prefs.pinClr);
			updated = true;
		}
		if (typeof prefs.sortAsc === "boolean") {
			TokiPreferences.setSortAsc(prefs.sortAsc);
			updated = true;
		}
		if (typeof prefs.lastTab === "string" && isValidCategory(prefs.lastTab)) {
			TokiPreferences.setLastTab(prefs.lastTab);
			TokiStore.state.activeTab = prefs.lastTab;
			updated = true;
		}
		return updated;
	}
	async function importSyncText(rawText, mode = "smart_merge") {
		const jsonStr = await decompressFromSyncCode(rawText);
		const unpacked = unpackSyncEnvelope(JSON.parse(jsonStr));
		const now = Date.now();
		let importedWorkCount = 0;
		for (const cat of CATEGORIES) for (const key of Object.keys(unpacked.bookmarks[cat] || {})) {
			const item = unpacked.bookmarks[cat][key];
			if (!item.addedAt) item.addedAt = now;
			if (!item.latestUpdatedAt) item.latestUpdatedAt = now;
			importedWorkCount++;
		}
		const localData = TokiStore.getBookmarks();
		const { merged, hasChanges, deletedAppliedCount } = TokiStore.mergeBookmarkCollections(localData, unpacked.bookmarks, {
			forceOverwrite: mode === "overwrite",
			isDelta: unpacked.isDelta,
			incomingDeleted: unpacked.tombstones
		});
		TokiStore.saveBookmarks(merged, {
			silent: true,
			source: "sync"
		});
		const prefsUpdated = unpacked.isEnvelope ? applyImportedPreferences(unpacked.prefs) : false;
		TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
		if (hasChanges || mode === "overwrite" || prefsUpdated) {
			TokiStorage.setItem(DIRTY_KEY, "1");
			TokiStorage.setItem(GIST_UNPUSHED_KEY, "true");
			if (TokiStorage.getItem("toki_sync_fallback") === "true") TokiStorage.setItem(GIST_OFFLINE_DIRTY_KEY, "true");
		}
		const totalWorkCount = CATEGORIES.reduce((sum, cat) => sum + Object.keys(merged[cat] || {}).length, 0);
		return {
			mode,
			isDelta: unpacked.isDelta,
			importedWorkCount,
			deletedAppliedCount,
			totalWorkCount,
			prefsUpdated
		};
	}
	function getRawBackupJson() {
		TokiStore.flushPersistence();
		const fullEnvelope = buildSyncPayload("full");
		const content = JSON.stringify(fullEnvelope, null, 2);
		const pad = (n) => n.toString().padStart(2, "0");
		const now = new Date();
		return {
			filename: `toki_bookmarks_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`,
			content
		};
	}
	var RECOVERY_BACKOFF_MS = 3e4;
	var pushDebounceTimer = null;
	var pendingQueuedPush = false;
	var emptyPushConfirmHandler = null;
	var recoveryInFlight = false;
	var lastRecoveryAttemptAt = 0;
	var lastPullCreatedGist = false;
	var lastSyncError = null;
	function registerEmptyPushConfirmHandler(handler) {
		emptyPushConfirmHandler = handler;
	}
	function parseResponseHeaders(headersStr) {
		const headers = {};
		if (!headersStr) return headers;
		headersStr.split(/[\r\n]+/).forEach((line) => {
			const parts = line.split(":");
			if (parts.length >= 2) {
				const key = parts[0].trim().toLowerCase();
				const val = parts.slice(1).join(":").trim();
				headers[key] = val;
			}
		});
		return headers;
	}
	var TokiGist = {
		_executeLocked: async function(operationName, taskCallback, waitIfBusy = false) {
			if (typeof navigator === "undefined" || !navigator.locks) return await taskCallback();
			if (waitIfBusy) return await navigator.locks.request("toki_global_sync_lock", { mode: "exclusive" }, async () => {
				return await taskCallback();
			});
			return await navigator.locks.request("toki_global_sync_lock", {
				mode: "exclusive",
				ifAvailable: true
			}, async (lock) => {
				if (!lock) {
					console.warn(`[Sync] ${operationName} deferred because another sync holds the lock.`);
					return false;
				}
				return await taskCallback();
			});
		},
		getToken: () => TokenCodec.decode(TokiStorage.getItem(GIST_TOKEN_KEY)),
		hasToken: () => Boolean(TokiGist.getToken()),
		getMaskedToken: () => TokenCodec.mask(TokiGist.getToken()),
		getGistId: () => TokiStorage.getItem(GIST_ID_KEY),
		getETag: () => TokiStorage.getItem(GIST_ETAG_KEY),
		isSecurityMode: () => TokiStorage.getItem(SECURITY_MODE_KEY) === "true",
		setSecurityMode: function(enabled) {
			TokiStorage.setItem(SECURITY_MODE_KEY, enabled ? "true" : "false");
			if (enabled) {
				pendingQueuedPush = false;
				if (pushDebounceTimer) {
					clearTimeout(pushDebounceTimer);
					pushDebounceTimer = null;
				}
			}
		},
		getRawSyncMode: () => TokiStorage.getItem(GIST_SYNC_MODE_KEY) === "true",
		getMode: function() {
			if (this.isSecurityMode()) return false;
			return TokiStorage.getItem(GIST_SYNC_MODE_KEY) === "true";
		},
		sanitizeToken: (raw) => raw.trim().replace(/^["']+|["']+$/g, "").trim(),
		setCredentials: function(token, gistId) {
			const cleanToken = this.sanitizeToken(token);
			const prevToken = this.getToken();
			const prevGistId = this.getGistId();
			const isTokenChanged = cleanToken !== prevToken;
			TokiStorage.setItem(GIST_TOKEN_KEY, TokenCodec.encode(cleanToken));
			if (gistId) {
				if (gistId !== prevGistId) TokiStorage.removeItem(GIST_ETAG_KEY);
				TokiStorage.setItem(GIST_ID_KEY, gistId);
			} else if (isTokenChanged) {
				TokiStorage.removeItem(GIST_ID_KEY);
				TokiStorage.removeItem(GIST_ETAG_KEY);
				TokiStorage.removeItem(REMOTE_AT_KEY);
			}
			if (isTokenChanged) {
				TokiStorage.removeItem(GIST_FALLBACK_KEY);
				TokiStorage.removeItem(GIST_RATE_REMAINING_KEY);
				TokiStorage.removeItem(GIST_RATE_RESET_KEY);
				TokiStorage.removeItem(GIST_RATE_LIMIT_KEY);
				lastRecoveryAttemptAt = 0;
				recoveryInFlight = false;
			}
		},
		snapshotCredentials: () => ({
			token: TokiStorage.getItem(GIST_TOKEN_KEY),
			gistId: TokiStorage.getItem(GIST_ID_KEY),
			etag: TokiStorage.getItem(GIST_ETAG_KEY),
			remoteAt: TokiStorage.getItem(REMOTE_AT_KEY),
			syncMode: TokiStorage.getItem(GIST_SYNC_MODE_KEY),
			fallback: TokiStorage.getItem(GIST_FALLBACK_KEY),
			rateLimit: TokiStorage.getItem(GIST_RATE_LIMIT_KEY),
			rateRemaining: TokiStorage.getItem(GIST_RATE_REMAINING_KEY),
			rateReset: TokiStorage.getItem(GIST_RATE_RESET_KEY)
		}),
		restoreCredentials: (snap) => {
			const restoreKey = (key, val) => {
				if (val !== null) TokiStorage.setItem(key, val);
				else TokiStorage.removeItem(key);
			};
			restoreKey(GIST_TOKEN_KEY, snap.token);
			restoreKey(GIST_ID_KEY, snap.gistId);
			restoreKey(GIST_ETAG_KEY, snap.etag);
			restoreKey(REMOTE_AT_KEY, snap.remoteAt);
			restoreKey(GIST_SYNC_MODE_KEY, snap.syncMode);
			restoreKey(GIST_FALLBACK_KEY, snap.fallback);
			restoreKey(GIST_RATE_LIMIT_KEY, snap.rateLimit);
			restoreKey(GIST_RATE_REMAINING_KEY, snap.rateRemaining);
			restoreKey(GIST_RATE_RESET_KEY, snap.rateReset);
			lastRecoveryAttemptAt = 0;
			recoveryInFlight = false;
		},
		getLastError: () => lastSyncError,
		didLastPullCreateGist: () => lastPullCreatedGist,
		resetRecoveryBackoff: () => {
			lastRecoveryAttemptAt = 0;
			recoveryInFlight = false;
		},
		enable: () => TokiStorage.setItem(GIST_SYNC_MODE_KEY, "true"),
		disable: () => {
			TokiStorage.removeItem(GIST_SYNC_MODE_KEY);
			TokiStorage.removeItem(GIST_TOKEN_KEY);
			TokiStorage.removeItem(GIST_ID_KEY);
			TokiStorage.removeItem(GIST_ETAG_KEY);
			TokiStorage.removeItem(GIST_FALLBACK_KEY);
			TokiStorage.removeItem(GIST_OFFLINE_DIRTY_KEY);
			TokiStorage.removeItem(GIST_RATE_REMAINING_KEY);
			TokiStorage.removeItem(GIST_RATE_RESET_KEY);
			TokiStorage.removeItem(GIST_RATE_LIMIT_KEY);
			lastRecoveryAttemptAt = 0;
			recoveryInFlight = false;
		},
		headers: function(opts) {
			if (opts?.omitAuth) return { Accept: "application/json, text/plain, */*" };
			const base = {
				Authorization: `Bearer ${this.getToken()}`,
				Accept: "application/vnd.github.v3+json",
				"Content-Type": "application/json",
				"X-GitHub-Api-Version": "2022-11-28"
			};
			if (!opts?.allowConditionalCache) base["Cache-Control"] = "no-cache";
			return base;
		},
		updateRateLimit: function(headers) {
			const dateStr = headers["date"];
			if (dateStr) {
				const serverTime = new Date(dateStr).getTime();
				if (!Number.isNaN(serverTime)) TokiStorage.setItem(CLOCK_OFFSET_KEY, (serverTime - Date.now()).toString());
			}
			const remaining = headers["x-ratelimit-remaining"];
			const reset = headers["x-ratelimit-reset"];
			const limit = headers["x-ratelimit-limit"];
			const currentLimit = parseInt(TokiStorage.getItem("toki_rate_limit_limit") || "0", 10);
			let isUpgradedLimit = false;
			if (limit !== void 0) {
				const limitVal = parseInt(limit, 10);
				if (this.getToken() && limitVal <= 100) return;
				if (limitVal > currentLimit) isUpgradedLimit = true;
				TokiStorage.setItem(GIST_RATE_LIMIT_KEY, limit);
			}
			const currentReset = parseInt(TokiStorage.getItem("toki_rate_limit_reset") || "0", 10);
			const currentRemaining = parseInt(TokiStorage.getItem("toki_rate_limit_remaining") || "5000", 10);
			if (reset !== void 0 && remaining !== void 0) {
				const newReset = parseInt(reset, 10);
				if (isUpgradedLimit || newReset > currentReset || newReset === currentReset && parseInt(remaining, 10) <= currentRemaining) {
					TokiStorage.setItem(GIST_RATE_REMAINING_KEY, remaining);
					TokiStorage.setItem(GIST_RATE_RESET_KEY, reset);
				}
			}
			if (remaining === "0") this.enterOfflineFallback(true);
		},
		getNow: () => {
			const offset = parseInt(TokiStorage.getItem("toki_clock_offset") || "0", 10) || 0;
			return Date.now() + offset;
		},
		getRateLimit: () => {
			const rawRemaining = TokiStorage.getItem(GIST_RATE_REMAINING_KEY);
			const rawReset = TokiStorage.getItem(GIST_RATE_RESET_KEY);
			const rawLimit = TokiStorage.getItem(GIST_RATE_LIMIT_KEY);
			return {
				remaining: rawRemaining ? parseInt(rawRemaining, 10) : -1,
				reset: rawReset ? parseInt(rawReset, 10) * 1e3 : 0,
				limit: rawLimit ? parseInt(rawLimit, 10) : -1
			};
		},
		isFallbackMode: () => TokiStorage.getItem(GIST_FALLBACK_KEY) === "true",
		isRateLimited: function() {
			if (!this.isFallbackMode()) return false;
			const rate = this.getRateLimit();
			return rate.remaining === 0 && rate.reset > 0 && this.getNow() < rate.reset;
		},
		enterOfflineFallback: function(isRateLimit = false) {
			TokiStorage.setItem(GIST_FALLBACK_KEY, "true");
			if (isRateLimit) console.warn("[TokiGist] Gist API rate limit exceeded. Dynamic offline fallback engaged.");
			else console.warn("[TokiGist] Server/Network failure detected. Temporary offline fallback engaged.");
		},
		exitOfflineFallback: () => {
			TokiStorage.removeItem(GIST_FALLBACK_KEY);
		},
		checkAndRecoverSync: async function(opts) {
			if (!this.getMode() || !this.getToken()) return false;
			if (!this.isFallbackMode() || this.isRateLimited()) return false;
			if (recoveryInFlight) return false;
			const now = Date.now();
			if (!opts?.ignoreBackoff && now - lastRecoveryAttemptAt < RECOVERY_BACKOFF_MS) return false;
			recoveryInFlight = true;
			lastRecoveryAttemptAt = now;
			try {
				this.exitOfflineFallback();
				if (TokiStorage.getItem("toki_offline_dirty") === "true") {
					const pushed = await this.push(true, { quiet: true });
					if (pushed) TokiStorage.removeItem(GIST_OFFLINE_DIRTY_KEY);
					return pushed;
				}
				return await this.pull();
			} finally {
				recoveryInFlight = false;
			}
		},
		requestRaw: function(opts) {
			return new Promise((resolve, reject) => {
				if (this.isSecurityMode()) return reject(new Error("보안 시설 모드가 활성화되어 외부 Gist 통신이 차단되었습니다."));
				if (typeof GM_xmlhttpRequest === "undefined") return reject(new Error("GM_xmlhttpRequest is not available. Check script permissions."));
				const allowConditionalCache = Boolean(opts.ifNoneMatch);
				const baseHeaders = this.headers({
					allowConditionalCache,
					omitAuth: opts.omitAuth
				});
				if (opts.ifNoneMatch) baseHeaders["If-None-Match"] = opts.ifNoneMatch;
				GM_xmlhttpRequest({
					method: opts.method || "GET",
					url: opts.url,
					headers: opts.headers ? {
						...baseHeaders,
						...opts.headers
					} : baseHeaders,
					data: opts.data ? JSON.stringify(opts.data) : null,
					onload: (res) => {
						const parsedHeaders = parseResponseHeaders(res.responseHeaders);
						if (res.responseHeaders && !opts.skipRateLimit && res.status !== 304) this.updateRateLimit(parsedHeaders);
						if (res.status === 304) {
							if (!opts.omitAuth && this.isFallbackMode() && !this.isRateLimited()) this.exitOfflineFallback();
							resolve({
								status: 304,
								notModified: true,
								etag: parsedHeaders["etag"] || opts.ifNoneMatch || void 0
							});
							return;
						}
						if (res.status >= 200 && res.status < 300) {
							if (!opts.omitAuth && this.isFallbackMode() && !this.isRateLimited()) this.exitOfflineFallback();
							try {
								resolve({
									status: res.status,
									notModified: false,
									etag: parsedHeaders["etag"],
									data: JSON.parse(res.responseText)
								});
							} catch {
								reject(new Error("Invalid JSON response from Gist API"));
							}
							return;
						}
						if (res.status === 429 || res.status === 403 && this.getRateLimit().remaining === 0) this.enterOfflineFallback(true);
						else if (res.status >= 500) this.enterOfflineFallback(false);
						let apiMsg = res.statusText || "API Error";
						try {
							const errBody = JSON.parse(res.responseText || "{}");
							if (errBody && typeof errBody.message === "string") apiMsg = errBody.message;
						} catch {}
						reject({
							status: res.status,
							message: apiMsg,
							responseHeaders: res.responseHeaders
						});
					},
					onerror: (err) => {
						this.enterOfflineFallback(false);
						reject(err);
					}
				});
			});
		},
		request: async function(opts) {
			return (await this.requestRaw(opts)).data;
		},
		fetchGistFileRawObject: async function(file) {
			if (!file) return {};
			let rawContent = file.content;
			if (file.truncated || !rawContent) {
				const rawUrl = file.raw_url ? `${file.raw_url}${file.raw_url.includes("?") ? "&" : "?"}cb=${Date.now()}` : "";
				if (!rawUrl) return {};
				rawContent = await this.request({
					url: rawUrl,
					omitAuth: true,
					skipRateLimit: true
				});
			}
			return typeof rawContent === "string" ? JSON.parse(rawContent || "{}") : rawContent || {};
		},
		inspectRemoteGist: async function() {
			const gists = await this.request({ url: "https://api.github.com/gists?per_page=100" });
			const foundGist = Array.isArray(gists) ? gists.find((g) => g.files && g.files["toki_bookmarks_sync.json"]) : void 0;
			if (!foundGist) return {
				gistId: null,
				remoteBookmarkCount: 0
			};
			const rawRes = await this.requestRaw({ url: `https://api.github.com/gists/${foundGist.id}` });
			const data = rawRes.data;
			if (rawRes.etag) TokiStorage.setItem(GIST_ETAG_KEY, rawRes.etag);
			const file = data?.files?.["toki_bookmarks_sync.json"];
			if (!file) return {
				gistId: foundGist.id,
				remoteBookmarkCount: 0
			};
			const unpacked = unpackSyncEnvelope(await this.fetchGistFileRawObject(file), { allowEmptyObject: true });
			const remoteBookmarkCount = CATEGORIES.reduce((sum, cat) => sum + Object.keys(unpacked.bookmarks[cat] || {}).length, 0);
			return {
				gistId: foundGist.id,
				remoteBookmarkCount
			};
		},
		pull: async function(options = {}) {
			return await this._executeLocked("PULL", async () => {
				return await this._corePull({
					forceOverwrite: Boolean(options.forceOverwrite),
					ignoreETag: Boolean(options.ignoreETag || options.forceOverwrite)
				});
			}, Boolean(options.waitLock));
		},
		_corePull: async function(options = { forceOverwrite: false }) {
			lastPullCreatedGist = false;
			lastSyncError = null;
			if (!this.getMode() || !this.getToken()) return false;
			TokiStore.state.isSyncing = true;
			try {
				if (this.isRateLimited()) {
					lastSyncError = {
						status: 403,
						message: "GitHub API rate limit exceeded"
					};
					return false;
				}
				try {
					let gistId = this.getGistId();
					if (!gistId) {
						const gists = await this.request({ url: "https://api.github.com/gists?per_page=100" });
						const found = Array.isArray(gists) ? gists.find((g) => g.files && g.files["toki_bookmarks_sync.json"]) : void 0;
						if (found) {
							gistId = found.id;
							this.setCredentials(this.getToken(), gistId);
						} else {
							TokiStore.flushPersistence();
							const initialEnvelope = buildSyncPayload("full");
							const createdRes = await this.requestRaw({
								method: "POST",
								url: "https://api.github.com/gists",
								data: {
									description: "Newtoki Bookmark Sync",
									public: false,
									files: { "toki_bookmarks_sync.json": { content: JSON.stringify(initialEnvelope) } }
								}
							});
							const newGist = createdRes.data;
							this.setCredentials(this.getToken(), newGist.id);
							if (createdRes.etag) TokiStorage.setItem(GIST_ETAG_KEY, createdRes.etag);
							TokiStorage.setItem(REMOTE_AT_KEY, newGist.updated_at);
							TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
							TokiStorage.setItem(DIRTY_KEY, "0");
							TokiStorage.removeItem(GIST_UNPUSHED_KEY);
							lastPullCreatedGist = true;
							return true;
						}
					}
					const cachedETag = options.ignoreETag ? null : this.getETag();
					const rawRes = await this.requestRaw({
						url: `https://api.github.com/gists/${gistId}`,
						ifNoneMatch: cachedETag
					});
					if (rawRes.notModified) {
						if (TokiStorage.getItem("toki_unpushed_changes") !== "true") TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
						return true;
					}
					const data = rawRes.data;
					if (rawRes.etag) TokiStorage.setItem(GIST_ETAG_KEY, rawRes.etag);
					const file = data.files["toki_bookmarks_sync.json"];
					if (!file) throw new Error("File not found in Gist");
					let unpacked;
					try {
						unpacked = unpackSyncEnvelope(await this.fetchGistFileRawObject(file), { allowEmptyObject: true });
					} catch (parseErr) {
						console.error("[TokiGist] Broken Gist JSON data:", parseErr);
						emitNotice("❌ 서버 동기화 실패: 원격 데이터 구조가 올바르지 않습니다.", "error");
						throw parseErr;
					}
					const localData = TokiStore.getBookmarks();
					const { merged, hasChanges } = TokiStore.mergeBookmarkCollections(localData, unpacked.bookmarks, {
						forceOverwrite: options.forceOverwrite,
						isDelta: false,
						incomingDeleted: unpacked.tombstones
					});
					if (hasChanges || options.forceOverwrite) {
						TokiStore.saveBookmarks(merged, {
							silent: true,
							source: "sync"
						});
						TokiStorage.setItem(DIRTY_KEY, "1");
					}
					if (unpacked.prefs) applyImportedPreferences(unpacked.prefs);
					TokiStorage.setItem(REMOTE_AT_KEY, data.updated_at);
					if (TokiStorage.getItem("toki_unpushed_changes") !== "true") TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
					return true;
				} catch (e) {
					lastSyncError = e;
					console.error("[TokiGist] Pull Error:", e);
					return false;
				}
			} finally {
				TokiStore.state.isSyncing = false;
			}
		},
		push: function(force = false, opts = {}) {
			if (!this.getMode() || !this.getToken()) return Promise.resolve(false);
			if (this.isRateLimited()) {
				lastSyncError = {
					status: 403,
					message: "GitHub API rate limit exceeded"
				};
				const diff = this.getRateLimit().reset - this.getNow();
				const mins = Math.max(0, Math.floor(diff / 6e4));
				const secs = Math.max(0, Math.floor(diff % 6e4 / 1e3));
				if (force && !opts.quiet) emitNotice(`⚠️ API 할당량 초과: 대기 중 (${mins}분 ${secs}초 남음)`, "error");
				return Promise.resolve(false);
			}
			if (pushDebounceTimer) {
				clearTimeout(pushDebounceTimer);
				pushDebounceTimer = null;
			}
			const executePush = async (isManual = false) => {
				if (TokiStore.state.isPushing) {
					pendingQueuedPush = true;
					if (!isManual) {
						pushDebounceTimer = setTimeout(() => void this.push(false), 3e3);
						return false;
					}
				}
				const lockResult = await this._executeLocked("PUSH", async () => {
					TokiStore.state.isPushing = true;
					pendingQueuedPush = false;
					lastSyncError = null;
					const shouldEmitNotice = isManual && !opts.quiet;
					try {
						TokiStore.flushPersistence();
						if (!this.getGistId()) {
							if (!await this._corePull({
								forceOverwrite: false,
								ignoreETag: true
							})) {
								if (shouldEmitNotice) emitNotice("❌ Gist를 찾거나 생성할 수 없습니다.", "error");
								return false;
							}
							if (lastPullCreatedGist) {
								if (shouldEmitNotice) emitNotice("✅ 업로드 완료!", "success");
								return true;
							}
						} else if (!opts.skipPrePull) {
							await this._corePull({ forceOverwrite: false });
							const localData = TokiStore.getBookmarks();
							if (CATEGORIES.reduce((sum, cat) => sum + Object.keys(localData[cat] || {}).length, 0) === 0) try {
								const file = (await this.requestRaw({ url: `https://api.github.com/gists/${this.getGistId()}` })).data?.files["toki_bookmarks_sync.json"];
								if (file) {
									const unpacked = unpackSyncEnvelope(await this.fetchGistFileRawObject(file), { allowEmptyObject: true });
									const remoteCount = CATEGORIES.reduce((sum, cat) => sum + Object.keys(unpacked.bookmarks[cat] || {}).length, 0);
									if (remoteCount > 0) {
										if (isManual && emptyPushConfirmHandler) {
											if (!await emptyPushConfirmHandler(remoteCount)) {
												if (shouldEmitNotice) emitNotice("❌ 업로드가 취소되었습니다. 서버 데이터 보호됨.", "error");
												return false;
											}
										} else {
											console.warn("[TokiGist] Background push cancelled to protect non-empty remote data.");
											return false;
										}
									}
								}
							} catch (remoteErr) {
								console.error("[TokiGist] Failed to verify remote bookmark count:", remoteErr);
							}
						}
						if (shouldEmitNotice) emitNotice("☁️ 서버에 북마크를 업로드 중...");
						const envelopeToPush = buildSyncPayload("full");
						const patchRes = await this.requestRaw({
							method: "PATCH",
							url: `https://api.github.com/gists/${this.getGistId()}`,
							data: { files: { "toki_bookmarks_sync.json": { content: JSON.stringify(envelopeToPush) } } }
						});
						if (patchRes.etag) TokiStorage.setItem(GIST_ETAG_KEY, patchRes.etag);
						if (patchRes.data?.updated_at) TokiStorage.setItem(REMOTE_AT_KEY, patchRes.data.updated_at);
						TokiStorage.setItem(DIRTY_KEY, "0");
						TokiStorage.setItem(LAST_PUSH_TIME_KEY, Date.now().toString());
						TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
						TokiStorage.removeItem(GIST_UNPUSHED_KEY);
						TokiStorage.removeItem(GIST_OFFLINE_DIRTY_KEY);
						if (shouldEmitNotice) emitNotice("✅ 업로드 완료!", "success");
						return true;
					} catch (e) {
						lastSyncError = e;
						console.error("[TokiGist] Push Error:", e);
						if (shouldEmitNotice) {
							const status = e && typeof e === "object" && "status" in e ? e.status : 0;
							if (status === 429 || status === 403 && this.isRateLimited()) {
								const diff = this.getRateLimit().reset - this.getNow();
								emitNotice(`⚠️ 할당량 소진: ${Math.max(0, Math.floor(diff / 6e4))}분 ${Math.max(0, Math.floor(diff % 6e4 / 1e3))}초 후 다시 시도하세요.`, "error");
							} else emitNotice("❌ 업로드 실패: 토큰 또는 권한 확인", "error");
						}
						return false;
					} finally {
						TokiStore.state.isPushing = false;
						if (pendingQueuedPush && !this.isSecurityMode()) {
							pendingQueuedPush = false;
							pushDebounceTimer = setTimeout(() => void this.push(false), 1500);
						}
					}
				}, isManual);
				if (lockResult === false && !isManual && !this.isSecurityMode()) pushDebounceTimer = setTimeout(() => void this.push(false), 2500);
				return lockResult === true;
			};
			const now = Date.now();
			const lastPush = parseInt(TokiStorage.getItem("toki_last_push_time") || "0", 10) || 0;
			const MIN_PUSH_INTERVAL = 1e4;
			if (force) return executePush(true);
			const remaining = MIN_PUSH_INTERVAL - (now - lastPush);
			if (remaining <= 0) pushDebounceTimer = setTimeout(() => void executePush(false), 1e3);
			else pushDebounceTimer = setTimeout(() => void executePush(false), Math.max(3e3, remaining));
			return Promise.resolve(false);
		}
	};
	var SPECIAL_EP_PREFIX_RE = /(외전|번외편|번외|특별편|특별\s*편|특별화|단편|프롤로그|에필로그)\s*(\d+(?:[.\-]\d+)?)?\s*(화)?/;
	function formatRscEpisodeLabel(ep, workTitle) {
		let rawTitle = (ep.title || "").trim();
		if (workTitle && rawTitle.startsWith(workTitle)) {
			rawTitle = rawTitle.slice(workTitle.length).trim();
			if (rawTitle.startsWith("-")) rawTitle = rawTitle.slice(1).trim();
		}
		const volMatch = rawTitle.match(/(\d+(?:[.\-]\d+)?)\s*권/);
		if (volMatch) return `${volMatch[1]}권`;
		if (ep.epLabel && /^[\d.\-]+$/.test(ep.epLabel.trim())) return `${ep.epLabel.trim()}화`;
		const specialMatch = rawTitle.match(SPECIAL_EP_PREFIX_RE);
		if (specialMatch) {
			const prefix = specialMatch[1].replace(/\s+/g, "");
			return specialMatch[2] ? `${prefix} ${specialMatch[2]}화` : prefix;
		}
		const endNumMatch = rawTitle.match(/(\d+(?:[.\-]\d+)?)\s*화\s*(?:\([^)]*\))?\s*$/);
		if (endNumMatch) return `${endNumMatch[1]}화`;
		const startNumMatch = rawTitle.match(/^\s*(\d+(?:[.\-]\d+)?)\s*화/);
		if (startNumMatch) return `${startNumMatch[1]}화`;
		if (rawTitle) {
			const fallback = extractShortEp(rawTitle);
			if (fallback) return fallback;
		}
		return `${ep.number}화`;
	}
	function formatKstShortDate(ms) {
		const kst = new Date(ms + 324e5);
		return `${String(kst.getUTCFullYear()).slice(2)}.${String(kst.getUTCMonth() + 1).padStart(2, "0")}.${String(kst.getUTCDate()).padStart(2, "0")}`;
	}
	function extractNextFlightPayloads(source) {
		let scriptConcat = "";
		if (typeof source === "string") scriptConcat = source;
		else {
			const scripts = source.querySelectorAll("script");
			const parts = [];
			scripts.forEach((s) => {
				const txt = s.textContent || "";
				if (txt.includes("__next_f")) parts.push(txt);
			});
			scriptConcat = parts.join("\n");
		}
		if (!scriptConcat.includes("__next_f")) return [];
		let flightStream = "";
		const pushRegex = /__next_f\.push\(\[\s*1\s*,\s*("(?:\\.|[^"\\])*")\s*\]\)/g;
		let match;
		while ((match = pushRegex.exec(scriptConcat)) !== null) try {
			const chunk = JSON.parse(match[1]);
			if (typeof chunk === "string") flightStream += chunk;
		} catch {}
		if (!flightStream) return [];
		const payloads = [];
		const lines = flightStream.split("\n");
		for (const line of lines) {
			if (!line) continue;
			const colonIdx = line.indexOf(":");
			if (colonIdx <= 0 || colonIdx > 16) continue;
			const body = line.slice(colonIdx + 1).trim();
			if (!body.startsWith("[") && !body.startsWith("{")) continue;
			if (!body.includes("\"sourceWorkId\"") && !body.includes("\"episodes\"") && !body.includes("\"allEpisodes\"")) continue;
			try {
				payloads.push(JSON.parse(body));
			} catch {}
		}
		return payloads;
	}
	function walkJsonTree(root, visitor, maxDepth = 40) {
		const stack = [{
			node: root,
			depth: 0
		}];
		while (stack.length > 0) {
			const { node, depth } = stack.pop();
			if (!node || typeof node !== "object" || depth > maxDepth) continue;
			if (Array.isArray(node)) {
				for (let i = node.length - 1; i >= 0; i--) stack.push({
					node: node[i],
					depth: depth + 1
				});
				continue;
			}
			const record = node;
			if (visitor(record)) return;
			for (const val of Object.values(record)) if (val && typeof val === "object") stack.push({
				node: val,
				depth: depth + 1
			});
		}
	}
	function isRscDetailNode(obj) {
		if (typeof obj.sourceWorkId !== "string" || !Array.isArray(obj.episodes)) return false;
		if (obj.episodes.length === 0) return true;
		const sample = obj.episodes[0];
		return Boolean(sample && typeof sample === "object" && typeof sample.sourceEpisodeId === "string");
	}
	function isRscViewerNode(obj) {
		if (typeof obj.sourceWorkId !== "string" || !Array.isArray(obj.allEpisodes)) return false;
		if (obj.allEpisodes.length === 0) return false;
		const sample = obj.allEpisodes[0];
		return Boolean(sample && typeof sample === "object" && typeof sample.sourceEpisodeId === "string");
	}
	function extractRscSeriesDetail(source, category, expectedWorkId, now = Date.now()) {
		const payloads = extractNextFlightPayloads(source);
		if (payloads.length === 0) return null;
		let matchedNode = null;
		for (const payload of payloads) {
			walkJsonTree(payload, (obj) => {
				if (isRscDetailNode(obj)) {
					if (!expectedWorkId || obj.sourceWorkId === expectedWorkId) {
						matchedNode = obj;
						return true;
					}
				}
				return false;
			});
			if (matchedNode) break;
		}
		if (!matchedNode) return null;
		const node = matchedNode;
		const workId = node.sourceWorkId;
		const workTitle = typeof node.workTitle === "string" ? node.workTitle.trim() : "";
		const thumb = typeof node.thumb === "string" ? node.thumb.trim() : "";
		const episodes = [];
		const seenIds = new Set();
		for (const ep of node.episodes) {
			if (!ep || typeof ep.sourceEpisodeId !== "string") continue;
			if (seenIds.has(ep.sourceEpisodeId)) continue;
			seenIds.add(ep.sourceEpisodeId);
			const label = formatRscEpisodeLabel(ep, workTitle);
			const availTs = ep.availableAt ? Date.parse(ep.availableAt) : NaN;
			const isScheduled = Number.isFinite(availTs) && availTs > now;
			const isReady = (ep.imagesStatus === void 0 || ep.imagesStatus === 2) && !isScheduled;
			const isPaid = isScheduled;
			const isDisabled = !isPaid && !isReady;
			const rawDateStr = ep.availableAt ?? ep.publishedAt ?? ep.createdAt ?? "";
			const exactMs = rawDateStr ? Date.parse(rawDateStr) : NaN;
			const hasExactMs = Number.isFinite(exactMs) && exactMs > 0;
			const epPath = `/${category}/${workId}/${ep.sourceEpisodeId}`;
			episodes.push({
				key: isDisabled ? `seq:${ep.number}:${ep.sourceEpisodeId}` : `href:${epPath}`,
				label,
				href: isDisabled ? "#disabled" : isPaid ? null : epPath,
				sequence: typeof ep.number === "number" && Number.isFinite(ep.number) ? ep.number : null,
				dateText: hasExactMs ? formatKstShortDate(exactMs) : "",
				publishedAt: hasExactMs ? exactMs : void 0,
				isPaid,
				isDisabled
			});
		}
		episodes.sort((a, b) => {
			if (a.sequence !== null && b.sequence !== null && a.sequence !== b.sequence) return b.sequence - a.sequence;
			return 0;
		});
		let firstEpLink = null;
		for (let i = episodes.length - 1; i >= 0; i--) {
			const candidateHref = episodes[i].href;
			if (candidateHref && candidateHref !== "#disabled") {
				firstEpLink = candidateHref;
				break;
			}
		}
		return {
			sourceWorkId: workId,
			workTitle,
			thumb,
			episodes,
			firstEpLink
		};
	}
	function extractRscViewerContext(source, category, expectedWorkId, currentEpisodeId) {
		const payloads = extractNextFlightPayloads(source);
		if (payloads.length === 0) return null;
		let matchedNode = null;
		for (const payload of payloads) {
			walkJsonTree(payload, (obj) => {
				if (isRscViewerNode(obj) && obj.sourceWorkId === expectedWorkId) {
					matchedNode = obj;
					return true;
				}
				return false;
			});
			if (matchedNode) break;
		}
		if (!matchedNode) return null;
		const node = matchedNode;
		const sortedEps = [...node.allEpisodes].sort((a, b) => (b.epNo ?? 0) - (a.epNo ?? 0));
		if (sortedEps.length === 0) return null;
		const currentIdx = sortedEps.findIndex((ep) => ep.sourceEpisodeId === currentEpisodeId);
		if (currentIdx === -1) return null;
		const formatViewerEp = (ep) => {
			if (ep.title) {
				const parsed = extractShortEp(ep.title);
				if (parsed) return parsed;
			}
			return `${ep.epNo}화`;
		};
		const currentEntry = sortedEps[currentIdx];
		const currentEpLabel = node.episodeId === currentEpisodeId && node.epLabel ? extractShortEp(node.epLabel) || formatViewerEp(currentEntry) : formatViewerEp(currentEntry);
		const latestEpLabel = formatViewerEp(sortedEps[0]);
		const nextEntry = currentIdx > 0 ? sortedEps[currentIdx - 1] : null;
		const firstEntry = sortedEps[sortedEps.length - 1];
		return {
			sourceWorkId: expectedWorkId,
			workTitle: typeof node.workTitle === "string" ? node.workTitle.trim() : "",
			currentEpLabel,
			currentEpLink: `/${category}/${expectedWorkId}/${currentEpisodeId}`,
			latestEpLabel,
			nextEpLabel: nextEntry ? formatViewerEp(nextEntry) : null,
			nextEpLink: nextEntry ? `/${category}/${expectedWorkId}/${nextEntry.sourceEpisodeId}` : null,
			firstEpLink: firstEntry ? `/${category}/${expectedWorkId}/${firstEntry.sourceEpisodeId}` : null
		};
	}
	async function fetchAllParsedEpisodes(doc, category, options) {
		let accumulated = parseDocumentEpisodes(doc, category, options?.baseOrigin);
		if (options?.shouldStopPaging?.(accumulated)) return accumulated;
		const pagerUrls = extractPagerUrls(doc, options?.currentUrl, options?.baseOrigin);
		const delayMs = options?.pagingDelayMs ?? 300;
		for (const url of pagerUrls) try {
			const response = await fetch(url);
			if (!response.ok) continue;
			const htmlText = await response.text();
			const pageEpisodes = parseDocumentEpisodes(new DOMParser().parseFromString(htmlText, "text/html"), category, options?.baseOrigin);
			accumulated = deduplicateAndSortParsedEpisodes(accumulated.concat(pageEpisodes));
			if (options?.shouldStopPaging?.(accumulated)) break;
			if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
		} catch (e) {
			console.error("[SiteCrawler] Failed to fetch pagination:", e);
		}
		return accumulated;
	}
	async function crawlSeriesSnapshotFromDoc(doc, htmlText, category, options) {
		const rscDetail = extractRscSeriesDetail(htmlText || doc, category, options?.expectedWorkId);
		if (rscDetail && rscDetail.episodes.length > 0) {
			const domSnapshot = buildSeriesSnapshotFromDoc(doc, htmlText, rscDetail.episodes, options?.baseOrigin);
			return {
				...domSnapshot,
				title: rscDetail.workTitle || domSnapshot.title,
				thumb: rscDetail.thumb || domSnapshot.thumb,
				firstEpLink: rscDetail.firstEpLink || domSnapshot.firstEpLink,
				episodes: rscDetail.episodes
			};
		}
		return buildSeriesSnapshotFromDoc(doc, htmlText, await fetchAllParsedEpisodes(doc, category, options), options?.baseOrigin);
	}
	async function fetchAndParseSeriesPage(url, category, options) {
		const res = await fetch(url, { cache: options?.cache ?? "no-store" });
		if (res.status >= 500) throw new Error(`Server error: ${res.status}`);
		const htmlText = await res.text();
		const doc = new DOMParser().parseFromString(htmlText, "text/html");
		const anomaly = detectSeriesPageAnomaly(res.status, doc, htmlText);
		if (anomaly.isBlocked || anomaly.is404) return {
			status: res.status,
			anomaly,
			snapshot: null
		};
		const origin = options?.baseOrigin ?? (typeof location !== "undefined" ? location.origin : "https://localhost");
		const resolvedUrl = new URL(url, origin).href;
		const segments = new URL(resolvedUrl).pathname.split("/").filter(Boolean);
		const inferredWorkId = options?.expectedWorkId ?? (segments.length >= 2 ? segments[1] : void 0);
		const snapshot = await crawlSeriesSnapshotFromDoc(doc, htmlText, category, {
			...options,
			currentUrl: resolvedUrl,
			expectedWorkId: inferredWorkId
		});
		return {
			status: res.status,
			anomaly,
			snapshot
		};
	}
	async function searchSeriesOnSite(query, category, options) {
		const matchType = options?.matchType ?? "";
		const fetchDetails = options?.fetchDetails ?? true;
		const searchUrl = `/search?q=${encodeURIComponent(query)}&kind=${category}${matchType ? `&match=${matchType}` : ""}`;
		const res = await fetch(searchUrl);
		if (!res.ok) return [];
		const htmlText = await res.text();
		const found = parseSearchResultsFromDoc(new DOMParser().parseFromString(htmlText, "text/html"), category);
		if (fetchDetails && found.length > 0) {
			const topSlice = found.slice(0, 5);
			await Promise.all(topSlice.map(async (candidate) => {
				try {
					const detailResult = await fetchAndParseSeriesPage(candidate.url, category, { shouldStopPaging: () => true });
					if (detailResult.snapshot) {
						const freeEps = detailResult.snapshot.episodes.filter((ep) => !ep.isPaid);
						const paidEps = detailResult.snapshot.episodes.filter((ep) => ep.isPaid);
						candidate.ep = freeEps[0]?.label || "";
						candidate.paidEpsLength = paidEps.length;
						if (detailResult.snapshot.genres) candidate.genre = detailResult.snapshot.genres;
					}
				} catch {}
			}));
		}
		return found;
	}
	var WAF_COOLDOWN_MS = 6e5;
	var SCAN_LEASE_TTL_MS = 3e4;
	var CONCURRENCY_LIMIT = 5;
	var TokiScanner = {
		isCoolingDown: () => {
			return (parseInt(TokiStorage.getItem("toki_scan_cooldown_until") || "0", 10) || 0) > Date.now();
		},
		runBackgroundScan: async function(scanType = "auto") {
			if (scanType === "auto" && this.isCoolingDown()) return;
			if (TokiStore.state.isScanning) {
				if (scanType !== "auto") emitNotice("이미 스캔 중입니다.", "error");
				return;
			}
			if (!TokiStorage.tryAcquireLease("toki_scan_lease", SCAN_LEASE_TTL_MS)) {
				if (scanType !== "auto") emitNotice("다른 탭에서 이미 스캔 중입니다.", "error");
				return;
			}
			TokiStore.state.isScanning = true;
			try {
				if (typeof navigator === "undefined" || !navigator.locks) await this.executeScan(scanType);
				else await new Promise((resolve, reject) => {
					navigator.locks.request("toki_bg_scan_lock", { ifAvailable: true }, async (lock) => {
						if (!lock) {
							if (scanType !== "auto") emitNotice("다른 탭에서 이미 스캔 중입니다.", "error");
							resolve();
							return;
						}
						try {
							await this.executeScan(scanType);
							resolve();
						} catch (e) {
							reject(e);
						}
					});
				});
			} finally {
				TokiStore.flushPersistence();
				TokiStorage.releaseLease(SCAN_LEASE_KEY);
				TokiStore.state.isScanning = false;
			}
		},
		executeScan: async function(scanType) {
			TokiStore.state.isScanning = true;
			if (scanType !== "auto") TokiStorage.removeItem(SCAN_COOLDOWN_UNTIL_KEY);
			const currentMarks = TokiStore.getBookmarks();
			let queue = [];
			if (scanType === "force" || scanType === "smart") {
				TokiStorage.removeItem(SCAN_QUEUE_KEY);
				TokiStorage.removeItem(SCAN_TOTAL_KEY);
			} else try {
				const parsed = JSON.parse(TokiStorage.getItem("toki_scan_queue") || "[]");
				queue = Array.isArray(parsed) ? parsed : [];
			} catch {
				queue = [];
			}
			const isFreshQueue = queue.length === 0;
			if (isFreshQueue) {
				const now = Date.now();
				for (const cat of CATEGORIES) {
					const catMarks = currentMarks[cat] || {};
					for (const key of Object.keys(catMarks)) {
						const m = catMarks[key];
						if (scanType === "force") {
							queue.push({
								id: key,
								category: cat
							});
							continue;
						}
						if (scanType === "smart") {
							if (m.status === "completed") continue;
							if (m.lastReadEp != null) {
								queue.push({
									id: key,
									category: cat
								});
								continue;
							}
						}
						if (now >= (m.lastScannedAt || 0) + getTTL(m, now)) queue.push({
							id: key,
							category: cat
						});
					}
				}
			}
			const totalKeys = queue.length;
			if (totalKeys === 0) {
				TokiStorage.removeItem(SCAN_QUEUE_KEY);
				TokiStorage.removeItem(SCAN_TOTAL_KEY);
				dispatchScanEvent({
					type: "DONE",
					count: 0,
					force: scanType === "force",
					scanType,
					totalKeys: 0
				});
				return;
			}
			if (isFreshQueue) TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
			let updateCount = 0;
			let recoveredCount = 0;
			let abortedByWaf = false;
			let consecutiveServerErrors = 0;
			let itemsSinceQueuePersist = 0;
			const savedTotal = parseInt(TokiStorage.getItem("toki_scan_total") || "0", 10) || 0;
			const originalTotal = isFreshQueue || !savedTotal ? totalKeys : Math.max(savedTotal, totalKeys);
			if (isFreshQueue || !savedTotal) TokiStorage.setItem(SCAN_TOTAL_KEY, String(originalTotal));
			let completedCount = Math.max(0, originalTotal - totalKeys);
			dispatchScanEvent({
				type: "PROGRESS",
				current: completedCount,
				total: originalTotal
			});
			const processItem = async (item) => {
				TokiStorage.renewLease(SCAN_LEASE_KEY, SCAN_LEASE_TTL_MS);
				const m = TokiStore.getBookmarks()[item.category]?.[item.id];
				if (!m) {
					completedCount++;
					dispatchScanEvent({
						type: "PROGRESS",
						current: Math.min(completedCount, originalTotal),
						total: originalTotal
					});
					return true;
				}
				let autoMigrated = false;
				let updatedItem = { ...m };
				try {
					const canStopEarly = Boolean(m.firstEpLink);
					const pageResult = await fetchAndParseSeriesPage(m.url, item.category, {
						expectedWorkId: item.id,
						shouldStopPaging: (episodes) => {
							if (!canStopEarly) return false;
							if (!m.lastReadEpLink && !m.lastReadEp) return true;
							return findEpisodeIndex(episodes, m.lastReadEpLink, m.lastReadEp) !== -1;
						}
					});
					consecutiveServerErrors = 0;
					if (pageResult.anomaly.isBlocked) {
						abortedByWaf = true;
						TokiStorage.setItem(SCAN_COOLDOWN_UNTIL_KEY, String(Date.now() + WAF_COOLDOWN_MS));
						return false;
					}
					if (pageResult.anomaly.is404) {
						const cleanTitle = getCleanTitle(m.title);
						try {
							const matched = findUnambiguousRecoveryMatch(await searchSeriesOnSite(cleanTitle, item.category, { fetchDetails: false }), m.title);
							if (matched) {
								const recoveredPage = await fetchAndParseSeriesPage(matched.url, item.category);
								if (recoveredPage.snapshot) {
									const urlSegments = matched.url.split("/").filter(Boolean);
									const newId = urlSegments[urlSegments.length - 1].split("?")[0];
									const oldId = item.id;
									const { bookmark: migratedBookmark, hasNewEp } = applySeriesSnapshotToBookmark({
										...m,
										id: newId,
										url: matched.url,
										isMissing: false
									}, recoveredPage.snapshot, {
										scanType: "force",
										updateTitle: true
									});
									if (hasNewEp) updateCount++;
									const marks = TokiStore.getBookmarks();
									marks[item.category][newId] = migratedBookmark;
									if (newId !== oldId) delete marks[item.category][oldId];
									TokiStore.saveBookmarks(marks, {
										source: "scanner",
										batchFlush: true
									});
									recoveredCount++;
									autoMigrated = true;
								} else {
									updatedItem.isMissing = true;
									updatedItem.lastScannedAt = Date.now();
								}
							} else {
								updatedItem.isMissing = true;
								updatedItem.lastScannedAt = Date.now();
							}
						} catch {
							updatedItem.isMissing = true;
							updatedItem.lastScannedAt = Date.now();
						}
					} else if (pageResult.snapshot) {
						updatedItem.isMissing = false;
						const applied = applySeriesSnapshotToBookmark(updatedItem, pageResult.snapshot, { scanType });
						updatedItem = applied.bookmark;
						if (applied.hasNewEp) updateCount++;
					}
				} catch (err) {
					consecutiveServerErrors++;
					console.error("[TokiScanner] Scan failed for title:", m.title, err);
					if (consecutiveServerErrors >= 3) {
						abortedByWaf = true;
						TokiStorage.setItem(SCAN_COOLDOWN_UNTIL_KEY, String(Date.now() + WAF_COOLDOWN_MS));
						return false;
					}
				}
				if (!autoMigrated) {
					const currentLatestMarks = TokiStore.getBookmarks();
					if (currentLatestMarks[item.category]?.[item.id]) {
						const latest = currentLatestMarks[item.category][item.id];
						const isUserReadDuringScan = (latest.lastReadAt || 0) > (m.lastReadAt || 0);
						currentLatestMarks[item.category][item.id] = {
							...updatedItem,
							lastReadEp: isUserReadDuringScan ? latest.lastReadEp : updatedItem.lastReadEp,
							lastReadEpLink: isUserReadDuringScan ? latest.lastReadEpLink : updatedItem.lastReadEpLink,
							lastReadAt: isUserReadDuringScan ? latest.lastReadAt : updatedItem.lastReadAt,
							nextEp: isUserReadDuringScan ? latest.nextEp : updatedItem.nextEp,
							nextEpLink: isUserReadDuringScan ? latest.nextEpLink : updatedItem.nextEpLink,
							progAt: isUserReadDuringScan ? latest.progAt : updatedItem.progAt
						};
						TokiStore.saveBookmarks(currentLatestMarks, {
							source: "scanner",
							batchFlush: true
						});
					}
				}
				completedCount++;
				itemsSinceQueuePersist++;
				dispatchScanEvent({
					type: "PROGRESS",
					current: Math.min(completedCount, originalTotal),
					total: originalTotal
				});
				const jitterMs = 250 + Math.floor(Math.random() * 150);
				await new Promise((resolve) => setTimeout(resolve, jitterMs));
				return true;
			};
			const enqueue = async () => {
				while (queue.length > 0 && !abortedByWaf) {
					const nextTarget = queue.shift();
					if (!nextTarget) break;
					if (!await processItem(nextTarget)) {
						queue.unshift(nextTarget);
						TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
						break;
					}
					if (queue.length > 0 && itemsSinceQueuePersist >= 5) {
						itemsSinceQueuePersist = 0;
						TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
					}
				}
			};
			const workerCount = Math.min(CONCURRENCY_LIMIT, queue.length);
			const activePromises = [];
			for (let i = 0; i < workerCount; i++) activePromises.push(enqueue());
			await Promise.allSettled(activePromises);
			TokiStore.flushPersistence();
			TokiStore.state.isScanning = false;
			if (abortedByWaf) {
				TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
				if (scanType !== "auto") emitNotice("⚠️ 사이트 보안 제한(WAF)이 감지되어 스캔을 일시 중단했습니다. 잠시 후 이어서 진행됩니다.", "error");
				dispatchScanEvent({
					type: "DONE",
					count: updateCount,
					recovered: recoveredCount,
					force: scanType === "force",
					scanType,
					totalKeys,
					abortedByWaf: true
				});
				return;
			}
			if (queue.length === 0) {
				TokiStorage.removeItem(SCAN_QUEUE_KEY);
				TokiStorage.removeItem(SCAN_TOTAL_KEY);
				if (TokiGist.getMode()) TokiGist.push();
				dispatchScanEvent({
					type: "DONE",
					count: updateCount,
					recovered: recoveredCount,
					force: scanType === "force",
					scanType,
					totalKeys
				});
			}
		}
	};
	var n$1;
	var t$2;
	var r$2;
	var u$3;
	var i$2;
	var f$3;
	var o$3;
	var e$2;
	var l$2;
	var c$2;
	var a$3;
	var h$3 = Symbol.for("pv");
	var p$3 = {};
	var y$3 = [];
	var v$2 = /^m(i|n|o|s|text|space)$/;
	var w$3 = Array.isArray;
	var d$3 = y$3.slice;
	var _$2 = Object.assign;
	function g$3(n) {
		n && n.parentNode && n.remove();
	}
	function k$2(n, t, r) {
		var u, i, f, o = {}, e = arguments.length;
		for (f in t) "key" == f ? u = t[f] : "ref" == f && "function" != typeof n ? i = t[f] : o[f] = t[f];
		return e > 2 && (o.children = e > 3 ? d$3.call(arguments, 2) : r), m$3(n, o, u, i, null);
	}
	function m$3(r, u, i, f, o) {
		var e = {
			type: r,
			props: u,
			key: i,
			ref: f,
			__k: null,
			__: null,
			__b: 0,
			__e: null,
			__c: null,
			constructor: h$3,
			__v: o || ++t$2,
			__i: -1,
			__u: 0
		};
		return !o && n$1.vnode && n$1.vnode(e), e;
	}
	function $(n) {
		return n.children;
	}
	function x$1(n, t) {
		this.props = n, this.context = t, this.__g = 0;
	}
	function S$1(n, t) {
		if (null == t) return n.__ && S$1(n.__, n.__i + 1);
		for (var r; t < n.__k.length; t++) if ((r = n.__k[t]) && r.__e) return r.__e;
		return "function" != typeof n.type || n.props.__P ? null : S$1(n);
	}
	function C$1(t) {
		var r, u = t.__v, i = u.__e, f = [], o = [], e = t.__P;
		e && ((r = _$2({ constructor: h$3 }, u)).__v = u.__v + 1, n$1.vnode && n$1.vnode(r), z$1(e, r, u, t.__n, e.namespaceURI, 32 & u.__u ? [i] : null, f, i || S$1(u), 32 & u.__u, o), r.__v = u.__v, r.__.__k[r.__i] = r, E$1(f, r, o), u.__ = u.__e = null, r.__e != i && j$1(r));
	}
	function j$1(n) {
		if ((n = n.__) && n.__c && !n.props.__P) return n.__e = null, n.__k.some(function(t) {
			return t && (n.__e = t.__e);
		}), j$1(n);
	}
	function L(t) {
		(8 & t.__g || (t.__g |= 8, u$3.push(t), f$3++)) && i$2 == n$1.debounceRendering || ((i$2 = n$1.debounceRendering) || queueMicrotask)(H);
	}
	function H() {
		try {
			for (var n, t = 1; u$3.length;) u$3.length > t && u$3.sort(o$3), n = u$3.shift(), t = u$3.length, 8 & n.__g && C$1(n);
		} finally {
			(f$3 = u$3.length) && (i$2 || queueMicrotask)(H);
		}
	}
	function I(n, t, r, u, i, f, o, e, l, c, a) {
		var s, h, v, w, d, _, g = u.__k || y$3, k = t.length;
		for (l = q(r, t, g, l, k), s = 0; s < k; s++) null != (v = r.__k[s]) && (h = ~v.__i && g[v.__i] || p$3, v.__i = s, _ = z$1(n, v, h, i, f, o, e, l, c, a), w = v.__e, (h.ref != v.ref || 8 & h.__u) && (h.ref && G$1(h.ref, null, v, h), v.ref && a.push(v.ref, v.__c || w, v)), d = d || w, 4 & v.__u ? (l = A$2(v, l, n, !h.__v), h.__e && (h.__e = null)) : "function" == typeof v.type && void 0 !== _ ? l = _ : w && (l = w.nextSibling), v.__u &= -21);
		return r.__e = d, l;
	}
	function q(n, t, r, u, i) {
		var f, o, e, l, c, a, s, p, y, v = r.length, d = v, _ = 0, g = 0, k = n.__k = Array(i);
		for (f = 0; f < i; f++) null != (o = t[f]) && "boolean" != typeof o && "function" != typeof o ? ("object" != typeof o || o.constructor === String ? o = k[f] = m$3(null, o) : w$3(o) ? o = k[f] = m$3($, { children: o }) : o.constructor === h$3 && o.__b ? o = k[f] = m$3(o.type, o.props, o.key, o.ref, o.__v) : k[f] = o, l = f + _, o.__ = n, o.__b = n.__b + 1, e = null, ~(c = o.__i = P(o, r, l, d)) && (d--, (e = r[c]) && (e.__u |= 2)), e && e.__v ? (o.__u |= 16, c == l - 1 ? _-- : c == l + 1 ? _++ : c != l && (c > l ? _-- : _++, g = 1)) : (~c || (i > v ? _-- : i < v && _++), "function" != typeof o.type && (o.__u |= 4))) : k[f] = null;
		if (g) {
			for (a = [], s = [], f = 0; f < i; f++) if ((o = k[f]) && 16 & o.__u) {
				for (_ = 0, p = a.length; _ < p;) a[y = _ + p >> 1] < o.__i ? _ = y + 1 : p = y;
				a[_] = o.__i, s[f] = _ + 1;
			}
			for (_ = a.length; f--;) s[f] && (s[f] == _ ? _-- : k[f].__u |= 4);
		}
		if (d) for (f = 0; f < v; f++) !(e = r[f]) || 2 & e.__u || (e.__e == u && (u = S$1(e)), J(e, e));
		return u;
	}
	function A$2(n, t, r, u) {
		var i, f, o, e;
		if ("function" == typeof n.type) {
			if (n.props.__P) return t;
			if (i = n.__k) for (f = 0; f < i.length; f++) i[f] && (i[f].__ = n, t = A$2(i[f], t, r, !1));
			return t;
		}
		for (t && !t.parentNode && (t = S$1(n)) && !t.parentNode && (t = null), o = n.__e, e = t; e && 8 == e.nodeType;) e = e.nextSibling;
		for (o != e && (!u && r.moveBefore && o.parentNode ? r.moveBefore(o, t) : r.insertBefore(o, t || null)), t = o; (t = t && t.nextSibling) && 8 == t.nodeType && !t.data.startsWith("$s"););
		return t;
	}
	function P(n, t, r, u) {
		var i, f = n.key, o = n.type, e = t[r], l = e && !(2 & e.__u);
		if (null === e && null == f || l && f == e.key && o == e.type) return r;
		if (u > (l ? 1 : 0)) {
			for (i = r - 1; i >= 0; i--) if ((e = t[i]) && !(2 & e.__u) && f == e.key && o == e.type) return i;
			for (i = r + 1; i < t.length; i++) if ((e = t[i]) && !(2 & e.__u) && f == e.key && o == e.type) return i;
		}
		return -1;
	}
	function T$1(n, t, r) {
		r ??= "", "-" == t[0] ? n.setProperty(t, r) : n[t] = r;
	}
	function N(n, t, r, u, i) {
		var f, o;
		if ("style" == t) if ("string" == typeof r) n.style.cssText = r;
		else {
			if ("string" == typeof u && (n.style.cssText = u = ""), u) for (t in u) r && t in r || T$1(n.style, t);
			if (r) for (t in r) u && r[t] == u[t] || T$1(n.style, t, r[t]);
		}
		else if ("o" == t[0] && "n" == t[1]) "function" != typeof r && (r = null), "function" != typeof u && (u = null), (n.__e || (n.__e = {}))[t] = r, r && u || (o = a$3[t] || (a$3[t] = V(t)), (n.__a || (n.__a = {}))[t] = c$2, f = t != (t = t.replace(l$2, "$1")), (t = t.slice(2))[0] < "a" && (t = t.toLowerCase()), r ? n.addEventListener(t, o, f) : n.removeEventListener(t, o, f));
		else {
			if ("http://www.w3.org/2000/svg" == i) t = t.replace(/xlink(H|:h)/, "h").replace(/sName$/, "s");
			else if ("width" != t && "height" != t && "href" != t && "list" != t && "form" != t && "tabIndex" != t && "download" != t && "rowSpan" != t && "colSpan" != t && "role" != t && "popover" != t && t in n) try {
				n[t] = null == r ? "" : r;
				return;
			} catch (n) {}
			if ("function" == typeof r) return;
			null == r || !1 === r && "-" != t[4] ? n.removeAttribute(t) : n.setAttribute(t, "popover" == t && 1 == r ? "" : r);
		}
	}
	function V(t) {
		return function(r) {
			var u = this.__e;
			if (u) {
				if (u = u[t], null == r[e$2]) r[e$2] = c$2++;
				else if (r[e$2] < this.__a[t]) return;
				return u(n$1.event ? n$1.event(r) : r);
			}
		};
	}
	function z$1(t, r, u, i, f, o, e, l, c, a) {
		var s, p, v, d, k, b, m, M, C, j, L, H, q, A, O, P, T, N, V = r.type;
		if (r.constructor !== h$3) return null;
		128 & u.__u && (c = 32 & u.__u, s = u.__c.__z) && (r.__u |= c, p = o = [], 8 == s.nodeType ? l = B$1(s, o) : o.push(s), l = o[0] || l), (s = n$1.__b) && s(r);
		n: if ("function" == typeof V) {
			v = e.length;
			try {
				if (M = r.props, C = (s = V.prototype) && s.render, j = (s = V.contextType) && i[s.__c], L = s ? j ? j.props.value : s.__ : i, (d = u.__c) ? (r.__c = d, 2 & d.__g && (d.__g |= 1)) : (C ? r.__c = d = new V(M, L) : (r.__c = d = new x$1(M, L), d.constructor = V, d.render = K), j && j.sub(d), d.state || (d.state = {}), d.__n = i, d.__g |= 8, d.__h = [], d.__k = []), C && (d.__s || (d.__s = d.state), V.getDerivedStateFromProps && (d.__s == d.state && (d.__s = _$2({}, d.__s)), _$2(d.__s, V.getDerivedStateFromProps(M, d.__s)))), k = d.props, b = d.state, d.__v = r, u.__c) {
					if (M !== k && C && !V.getDerivedStateFromProps && d.componentWillReceiveProps && d.componentWillReceiveProps(M, L), r.__v == u.__v && !(8 & d.__g) || !(4 & d.__g) && d.shouldComponentUpdate && !1 === d.shouldComponentUpdate(M, d.__s, L)) {
						r.__v != u.__v && (d.props = M, d.state = d.__s, d.__g &= -9), r.__e = u.__e, r.__k = u.__k, r.__k.some(function(n) {
							n && (n.__ = r);
						}), y$3.push.apply(d.__h, d.__k), d.__k = [], d.__h.length && e.push(d), l = S$1(u);
						break n;
					}
					d.componentWillUpdate && d.componentWillUpdate(M, d.__s, L), C && d.componentDidUpdate && d.__h.push(function() {
						d.componentDidUpdate(k, b, m);
					});
				} else C && !V.getDerivedStateFromProps && d.componentWillMount && d.componentWillMount(), C && d.componentDidMount && d.__h.push(d.componentDidMount);
				d.context = L, d.props = M, d.__P = t, d.__g &= -5, H = n$1.__r, q = C ? 25 : 0;
				do
					d.__g &= -9, H && H(r), s = d.render(d.props, d.state = d.__s, d.context);
				while (8 & d.__g && ++q < 25);
				C && (y$3.push.apply(d.__h, d.__k), d.__k = []), d.state = d.__s, d.getChildContext && (i = _$2({}, i, d.getChildContext())), C && u.__c && d.getSnapshotBeforeUpdate && (m = d.getSnapshotBeforeUpdate(k, b)), A = s && s.type === $ && null == s.key ? s.props.children : s, M.__P && (s = l, f = (t = M.__P).namespaceURI, c = o = null, u.props && u.props.__P != t && (u.__k.some(function(n) {
					n && J(n, n);
				}), u.__k = null), l = u.__k ? S$1(u, 0) : null), l = I(t, w$3(A) ? A : [A], r, u, i, f, o, e, l, c, a), M.__P && (r.__e = null, l = s), r.__u &= -161, p && p.some(g$3), d.__h.length && e.push(d), 1 & d.__g && (d.__g &= -4);
			} catch (t) {
				if (e.length = v, r.__v = null, c || o) if (t && t.then) {
					if (r.__u |= 128 | c, o) {
						for (~(T = o.indexOf(l || void 0)) || (T = o.length); (N = o[T - 1]) && 8 == N.nodeType;) T--;
						for (; T < o.length; T++) if (N = o[T]) if (o[T] = null, O) {
							if (N == P) break;
						} else {
							if (8 != N.nodeType) break;
							N.data.startsWith("$s") && (P = B$1(O = N));
						}
					}
					if (!O) {
						for (; l && 8 == l.nodeType && l.nextSibling;) l = l.nextSibling;
						O = l;
					}
					(s = B$1(O = r.__c.__z || (r.__c.__z = O))) ? (r.__e = O, l = s) : r.__e = l, l = l && l.nextSibling;
				} else o && o.some(g$3);
				else r.__e = u.__e;
				r.__k || (r.__k = u.__k || []), t && t.then || D$1(r), n$1.__e(t, r, u);
			}
		} else l = r.__e = F$1(u.__e, r, u, i, f, o, e, c, a, t);
		return (s = n$1.diffed) && s(r), l;
	}
	function B$1(n, t) {
		if (n && 8 == n.nodeType && n.data.startsWith("$s")) for (var r = 1; n = n.nextSibling;) {
			if (8 == n.nodeType) {
				if (n.data.startsWith("$s")) r++;
				else if (n.data.startsWith("/$s") && !--r) return n;
			}
			t && t.push(n);
		}
	}
	function D$1(n) {
		n && (n.__c && (n.__c.__g |= 4), n.__k && n.__k.some(D$1));
	}
	function E$1(t, r, u) {
		for (var i = 0; i < u.length;) G$1(u[i++], u[i++], u[i++]);
		n$1.__c && n$1.__c(r, t), t.some(function(r) {
			try {
				t = r.__h, r.__h = [], t.some(function(n) {
					n.call(r);
				});
			} catch (t) {
				n$1.__e(t, r.__v);
			}
		});
	}
	function F$1(t, r, u, i, f, o, e, l, c, a) {
		var s, h, y, _, k, b, m, M, $ = u.props || p$3, x = r.props, C = r.type;
		if ("svg" == C ? f = "http://www.w3.org/2000/svg" : "math" == C ? f = "http://www.w3.org/1998/Math/MathML" : f || (f = "http://www.w3.org/1999/xhtml"), o) {
			for (s = 0; s < o.length; s++) if ((k = o[s]) && (C ? k.localName == C : 3 == k.nodeType)) {
				t = k, o[s] = null;
				break;
			}
		}
		if (!t) {
			if (M = a.ownerDocument || document, !C) return M.createTextNode(x);
			t = M.createElementNS(f, C, x.is ? x : a), l && (n$1.__m && n$1.__m(r, o), l = !1), o = null;
		}
		if (C) {
			if (a = "template" == C && t.content || t, o = "textarea" == C && null != x.defaultValue ? null : o && d$3.call(a.childNodes), !l && o) for ($ = {}, s = 0; s < t.attributes.length; s++) $[(k = t.attributes[s]).name] = k.value;
			for (s in $) k = $[s], "dangerouslySetInnerHTML" == s ? y = k : "children" == s || s in x || "value" == s && "defaultValue" in x || "checked" == s && "defaultChecked" in x || N(t, s, null, k, f);
			for (s in x) k = x[s], "children" == s ? _ = k : "dangerouslySetInnerHTML" == s ? h = k : "value" == s ? b = k : "checked" == s ? m = k : l && "function" != typeof k || $[s] === k || N(t, s, k, $[s], f);
			h ? (l || y && (h.__html == y.__html || h.__html == t.innerHTML) || (t.innerHTML = h.__html), r.__k = []) : (y && (t.textContent = ""), ("foreignObject" == C || "http://www.w3.org/1998/Math/MathML" == f && v$2.test(C)) && (f = "http://www.w3.org/1999/xhtml"), I(a, w$3(_) ? _ : [_], r, u, i, f, o, e, o ? o[0] : u.__k && S$1(u, 0), l, c), o && o.some(g$3)), l && "textarea" != C || (s = "value", "progress" == C && null == b ? t.removeAttribute(s) : null == b || b === t[s] && ("progress" != C || b) || N(t, s, b, $[s], f), s = "checked", null != m && m != t[s] && N(t, s, m, $[s], f));
		} else $ === x || l && t.data == x || (t.data = x);
		return t;
	}
	function G$1(t, r, u, i) {
		try {
			"function" == typeof t ? r ? r.__x = t(r) || 1 : i && (i = i.__c || i.__e) && (r = i.__x) && (i.__x = null, "function" == typeof r ? r() : t(null)) : t.current = r;
		} catch (t) {
			n$1.__e(t, u);
		}
	}
	function J(t, r, u) {
		var i, f, o, e;
		if (n$1.unmount && n$1.unmount(t), !(i = t.ref) || i.current && i.current != t.__e || G$1(i, null, r, t), i = t.__c) {
			if (i.componentWillUnmount) try {
				i.componentWillUnmount();
			} catch (t) {
				n$1.__e(t, r);
			}
			i.__P = i.__n = null;
		}
		if (i = t.__k) for (e = 0; e < i.length; e++) i[e] && J(i[e], r, "function" != typeof t.type || u && !t.props.__P);
		!u && (i = t.__c) && (i = i.__z) && (f = B$1(i, o = [])) && (i == t.__e && o.some(g$3), g$3(f), g$3(i)), u || g$3(t.__e), t.__e = t.__c = t.__ = null;
	}
	function K(n, t, r) {
		return this.constructor(n, r);
	}
	function Q(t, r) {
		var u, i, f, o;
		n$1.__ && n$1.__(t, r), 9 == r.nodeType && (r = r.documentElement), i = (u = t && 32 & t.__u) ? null : r.__k, r.__k = m$3($, { children: [t] }), f = [], o = [], z$1(r, r.__k, i || p$3, p$3, r.namespaceURI, i ? null : r.firstChild ? d$3.call(r.childNodes) : null, f, i ? i.__e : r.firstChild, u, o), E$1(f, r.__k, o), r.__k.props.children = null;
	}
	n$1 = { __e: function(n, t, r, u) {
		for (var i, o, e; t = t.__;) if ((i = t.__c) && !(1 & i.__g)) {
			i.__g |= 4;
			try {
				if ((e = (o = i.constructor) && o.getDerivedStateFromError) && i.setState(o.getDerivedStateFromError(n)), i.componentDidCatch && (i.componentDidCatch(n, u || {}), e = 1), e && 8 & i.__g) return void (i.__g |= 2);
			} catch (t) {
				n = t;
			}
		}
		throw f$3 = 0, n;
	} }, t$2 = 0, r$2 = function(n) {
		return null != n && n.constructor === h$3;
	}, x$1.prototype.setState = function(n, t) {
		var r = this.__s;
		r && r != this.state || (r = this.__s = _$2({}, this.state)), "function" == typeof n && (n = n(_$2({}, r), this.props)), n && (_$2(r, n), this.__v && (t && this.__k.push(t), L(this)));
	}, x$1.prototype.forceUpdate = function(n) {
		this.__v && (this.__g |= 4, n && this.__h.push(n), L(this));
	}, x$1.prototype.render = $, u$3 = [], f$3 = 0, o$3 = function(n, t) {
		return n.__v.__b - t.__v.__b;
	}, e$2 = Symbol(), l$2 = /(PointerCapture)$|Capture$/i, c$2 = 0, a$3 = {};
	var t$1;
	var r$1;
	var u$2;
	var i$1;
	var o$2 = Object.is;
	var f$2 = 0;
	var c$1 = [];
	var e$1 = [];
	var a$2 = n$1;
	var v$1 = a$2.__b;
	var l$1 = a$2.__r;
	var m$2 = a$2.diffed;
	var h$2 = a$2.__c;
	var s$1 = a$2.unmount;
	var p$2 = a$2.__;
	function y$2(n, t) {
		a$2.__h && a$2.__h(r$1, n, f$2 || t), f$2 = 0;
		var u = r$1.__H || (r$1.__H = {
			__: [],
			__h: []
		});
		return n >= u.__.length && u.__.push({}), u.__[n];
	}
	function d$2(n) {
		return f$2 = 1, _$1(G, n);
	}
	function _$1(n, u, i) {
		var f = y$2(t$1++, 2);
		if (f.t = n, !f.__c && (f.__ = [i ? i(u) : G(void 0, u), function(n) {
			var t = (f.__N || f.__)[0], r = f.t(t, n);
			o$2(t, r) || (f.__N = [r, f.__[1]], f.__c.setState({}));
		}], f.__c = r$1, !r$1.__f)) {
			r$1.__f = !0;
			var c = r$1.shouldComponentUpdate;
			r$1.shouldComponentUpdate = function(n, t, r) {
				var u = this.__H;
				if (!u) return !0;
				var i = !1, f = this.props != n;
				if (u.__.some(function(n) {
					n.__N && (i = !0, o$2(n.__[0], n.__N[0]) || (f = !0));
				}), c) {
					var e = c.call(this, n, t, r);
					return i ? e || f : e;
				}
				return !i || f;
			};
		}
		return f.__;
	}
	function A$1(n, u) {
		var i = y$2(t$1++, 3);
		!a$2.__s && E(i.__H, u) && (i.__P = !0, i.__ = n, i.u = u, r$1.__H.__h.push(i));
	}
	function T(n) {
		return f$2 = 5, w$2(function() {
			return { current: n };
		}, []);
	}
	function w$2(n, r) {
		var u = y$2(t$1++, 7);
		return E(u.__H, r) && (u.__ = n(), u.__H = r), u.__;
	}
	function g$2() {
		var n;
		do {
			for (; n = e$1.shift();) try {
				C(n);
			} catch (t) {
				a$2.__e(t, { __: (n = n.__P) && n.__v });
			}
			for (; n = c$1.shift();) {
				var t = n.__H;
				if (n.__P && t) try {
					t.__h.some(C), t.__h.some(D), t.__h = [];
				} catch (r) {
					t.__h = [], a$2.__e(r, n.__v);
				}
			}
		} while (e$1.length);
	}
	a$2.__b = function(n) {
		r$1 = null, v$1 && v$1(n);
	}, a$2.__ = function(n, t) {
		n && t.__k && t.__k.__m && (n.__m = t.__k.__m), p$2 && p$2(n, t);
	}, a$2.__r = function(n) {
		l$1 && l$1(n), t$1 = 0;
		var i = (r$1 = n.__c).__H;
		i && (u$2 == r$1 ? r$1.__h = [] : (i.__h.some(C), i.__h.some(D), t$1 = 0), i.__h = [], i.__.some(function(n) {
			n.__N && (n.__ = n.__N), n.u = n.__N = void 0;
		})), u$2 = r$1;
	}, a$2.diffed = function(n) {
		m$2 && m$2(n);
		var t = n.__c;
		t && t.__H && (t.__H.__h.length && B(c$1.push(t)), t.__H.__.some(function(n) {
			n.u && (n.__H = n.u);
		})), u$2 = r$1 = null;
	}, a$2.__c = function(n, t) {
		t.some(function(n) {
			try {
				n.__h.some(C), n.__h = n.__h.filter(function(n) {
					return !n.__ || D(n);
				});
			} catch (t) {
				n.__h = [function() {
					throw t;
				}];
			}
		}), h$2 && h$2(n, t);
	}, a$2.unmount = function(n) {
		s$1 && s$1(n);
		var t, r, u = n.__c;
		u && u.__H && (u.__H.__.some(function(u) {
			try {
				if (u.__P && u.__c) {
					if (void 0 === r) {
						for (r = n.__; r && (!r.__c || !r.__c.__P);) r = r.__;
						r = r && r.__c;
					}
					u.__P = r, B(e$1.push(u));
				} else C(u);
			} catch (n) {
				t = n;
			}
		}), u.__H = void 0, t && a$2.__e(t, u.__v));
	};
	var k$1 = "function" == typeof requestAnimationFrame;
	function z(n) {
		var t, r = function() {
			clearTimeout(u), k$1 && cancelAnimationFrame(t), setTimeout(n);
		}, u = setTimeout(r, 35);
		k$1 && (t = requestAnimationFrame(r));
	}
	function B(n) {
		1 != n && i$1 == a$2.requestAnimationFrame || ((i$1 = a$2.requestAnimationFrame) || z)(g$2);
	}
	function C(n) {
		var t = r$1, u = n.__c;
		"function" == typeof u && (n.__c = void 0, u()), r$1 = t;
	}
	function D(n) {
		var t = r$1;
		n.__c = n.__(), r$1 = t;
	}
	function E(n, t) {
		return !n || n.length != t.length || t.some(function(t, r) {
			return !o$2(t, n[r]);
		});
	}
	function G(n, t) {
		return "function" == typeof t ? t(n) : t;
	}
	var i = Symbol.for("preact-signals");
	function t() {
		if (!(v > 1)) {
			var i, t = !1;
			(function() {
				var i = c;
				c = void 0;
				while (void 0 !== i) {
					var t = i.S;
					if (t.v === i.v) {
						for (var r = t.t; void 0 !== r; r = r.x) if (r.i === i.i) r.i = t.i;
					}
					i = i.o;
				}
			})();
			while (void 0 !== h$1) {
				var r = h$1;
				h$1 = void 0;
				s++;
				while (void 0 !== r) {
					var n = r.u;
					r.u = void 0;
					r.f &= -3;
					if (!(8 & r.f) && w$1(r)) try {
						r.c();
					} catch (r) {
						if (!t) {
							i = r;
							t = !0;
						}
					}
					r = n;
				}
			}
			s = 0;
			v--;
			if (t) throw i;
		} else v--;
	}
	function r(i) {
		if (v > 0) return i();
		u$1 = ++e;
		v++;
		try {
			return i();
		} finally {
			t();
		}
	}
	var n;
	var o$1 = void 0;
	function f$1(i) {
		var t = o$1, r = n;
		o$1 = void 0;
		n = void 0;
		try {
			return i();
		} finally {
			o$1 = t;
			n = r;
		}
	}
	var h$1 = void 0;
	var v = 0;
	var s = 0;
	var e = 0;
	var u$1 = 0;
	var c = void 0;
	var a$1 = 0;
	function d$1(i) {
		if (void 0 !== o$1) {
			var t = i.n;
			if (void 0 === t || t.t !== o$1) {
				t = {
					i: 0,
					S: i,
					p: o$1.s,
					n: void 0,
					t: o$1,
					e: void 0,
					x: void 0,
					r: t
				};
				if (void 0 !== o$1.s) o$1.s.n = t;
				o$1.s = t;
				i.n = t;
				if (32 & o$1.f) i.S(t);
				return t;
			} else if (-1 === t.i) {
				t.i = 0;
				if (void 0 !== t.n) {
					t.n.p = t.p;
					if (void 0 !== t.p) t.p.n = t.n;
					t.p = o$1.s;
					t.n = void 0;
					o$1.s.n = t;
					o$1.s = t;
				}
				return t;
			}
		}
	}
	function l(i, t) {
		this.v = i;
		this.i = 0;
		this.n = void 0;
		this.t = void 0;
		this.l = 0;
		this.W = null == t ? void 0 : t.watched;
		this.Z = null == t ? void 0 : t.unwatched;
		this.name = null == t ? void 0 : t.name;
	}
	l.prototype.brand = i;
	l.prototype.h = function() {
		return !0;
	};
	l.prototype.S = function(i) {
		var t = this, r = this.t;
		if (r !== i && void 0 === i.e) {
			i.x = r;
			this.t = i;
			if (void 0 !== r) r.e = i;
			else f$1(function() {
				var i;
				null == (i = t.W) || i.call(t);
			});
		}
	};
	l.prototype.U = function(i) {
		var t = this;
		if (void 0 !== this.t) {
			var r = i.e, n = i.x;
			if (void 0 !== r) {
				r.x = n;
				i.e = void 0;
			}
			if (void 0 !== n) {
				n.e = r;
				i.x = void 0;
			}
			if (i === this.t) {
				this.t = n;
				if (void 0 === n) f$1(function() {
					var i;
					null == (i = t.Z) || i.call(t);
				});
			}
		}
	};
	l.prototype.subscribe = function(i) {
		var t = this;
		return x(function() {
			var r = t.value;
			f$1(function() {
				return i(r);
			});
		}, { name: "sub" });
	};
	l.prototype.valueOf = function() {
		return this.value;
	};
	l.prototype.toString = function() {
		return this.value + "";
	};
	l.prototype.toJSON = function() {
		return this.value;
	};
	l.prototype.peek = function() {
		var i = this;
		return f$1(function() {
			return i.value;
		});
	};
	Object.defineProperty(l.prototype, "value", {
		get: function() {
			var i = d$1(this);
			if (void 0 !== i) i.i = this.i;
			return this.v;
		},
		set: function(i) {
			if (i !== this.v) {
				if (s > 100) throw new Error("Cycle detected");
				(function(i) {
					if (0 !== v && 0 === s) {
						if (i.l !== u$1) {
							i.l = u$1;
							c = {
								S: i,
								v: i.v,
								i: i.i,
								o: c
							};
						}
					}
				})(this);
				this.v = i;
				this.i++;
				a$1++;
				v++;
				try {
					for (var r = this.t; void 0 !== r; r = r.x) r.t.N();
				} finally {
					t();
				}
			}
		}
	});
	function y$1(i, t) {
		return new l(i, t);
	}
	function w$1(i) {
		for (var t = i.s; void 0 !== t; t = t.n) if (t.S.i !== t.i || !t.S.h() || t.S.i !== t.i) return !0;
		return !1;
	}
	function b$1(i) {
		for (var t = i.s; void 0 !== t; t = t.n) {
			var r = t.S.n;
			if (void 0 !== r) t.r = r;
			t.S.n = t;
			t.i = -1;
			if (void 0 === t.n) {
				i.s = t;
				break;
			}
		}
	}
	function _(i) {
		var t = i.s, r = void 0;
		while (void 0 !== t) {
			var n = t.p;
			if (-1 === t.i) {
				t.S.U(t);
				if (void 0 !== n) n.n = t.n;
				if (void 0 !== t.n) t.n.p = n;
			} else r = t;
			t.S.n = t.r;
			if (void 0 !== t.r) t.r = void 0;
			t = n;
		}
		i.s = r;
	}
	function j(i, t) {
		l.call(this, void 0, t);
		this.x = i;
		this.s = void 0;
		this.g = a$1 - 1;
		this.f = 4;
	}
	j.prototype = new l();
	j.prototype.h = function() {
		this.f &= -3;
		if (1 & this.f) return !1;
		if (32 == (36 & this.f)) return !0;
		this.f &= -5;
		if (this.g === a$1) return !0;
		this.g = a$1;
		this.f |= 1;
		if (this.i > 0 && !w$1(this)) {
			this.f &= -2;
			return !0;
		}
		var i = o$1;
		try {
			b$1(this);
			o$1 = this;
			var t = this.x();
			if (16 & this.f || this.v !== t || 0 === this.i) {
				this.v = t;
				this.f &= -17;
				this.i++;
			}
		} catch (i) {
			this.v = i;
			this.f |= 16;
			this.i++;
		}
		o$1 = i;
		_(this);
		this.f &= -2;
		return !0;
	};
	j.prototype.S = function(i) {
		if (void 0 === this.t) {
			this.f |= 36;
			for (var t = this.s; void 0 !== t; t = t.n) t.S.S(t);
		}
		l.prototype.S.call(this, i);
	};
	j.prototype.U = function(i) {
		if (void 0 !== this.t) {
			l.prototype.U.call(this, i);
			if (void 0 === this.t) {
				this.f &= -33;
				for (var t = this.s; void 0 !== t; t = t.n) t.S.U(t);
			}
		}
	};
	j.prototype.N = function() {
		if (!(2 & this.f)) {
			this.f |= 6;
			for (var i = this.t; void 0 !== i; i = i.x) i.t.N();
		}
	};
	Object.defineProperty(j.prototype, "value", { get: function() {
		if (1 & this.f) throw new Error("Cycle detected");
		var i = d$1(this);
		this.h();
		if (void 0 !== i) i.i = this.i;
		if (16 & this.f) throw this.v;
		return this.v;
	} });
	function O(i, t) {
		return new j(i, t);
	}
	function p$1(i) {
		var r = i.j;
		i.j = void 0;
		if ("function" == typeof r) {
			v++;
			var n = o$1;
			o$1 = void 0;
			try {
				r();
			} catch (t) {
				i.f &= -2;
				i.f |= 8;
				g$1(i);
				throw t;
			} finally {
				o$1 = n;
				t();
			}
		}
	}
	function g$1(i) {
		for (var t = i.s; void 0 !== t; t = t.n) t.S.U(t);
		i.x = void 0;
		i.s = void 0;
		p$1(i);
	}
	function S(i) {
		if (o$1 !== this) throw new Error("Out-of-order effect");
		_(this);
		o$1 = i;
		this.f &= -2;
		try {
			if (8 & this.f) g$1(this);
		} finally {
			t();
		}
	}
	function m$1(i, t) {
		this.x = i;
		this.j = void 0;
		this.s = void 0;
		this.u = void 0;
		this.f = 32;
		this.name = null == t ? void 0 : t.name;
		if (n) n.push(this);
	}
	m$1.prototype.c = function() {
		var i = this.S();
		try {
			if (8 & this.f) return;
			if (void 0 === this.x) return;
			var t = this.x();
			if ("function" == typeof t) this.j = t;
		} finally {
			i();
		}
	};
	m$1.prototype.S = function() {
		if (1 & this.f) throw new Error("Cycle detected");
		this.f |= 1;
		this.f &= -9;
		p$1(this);
		b$1(this);
		v++;
		var i = o$1;
		o$1 = this;
		return S.bind(this, i);
	};
	m$1.prototype.N = function() {
		if (!(2 & this.f)) {
			this.f |= 2;
			this.u = h$1;
			h$1 = this;
		}
	};
	m$1.prototype.d = function() {
		this.f |= 8;
		if (!(1 & this.f)) g$1(this);
	};
	m$1.prototype.dispose = function() {
		this.d();
	};
	function x(i, t) {
		var r = new m$1(i, t);
		try {
			r.c();
		} catch (i) {
			r.d();
			throw i;
		}
		var n = r.d.bind(r);
		n[Symbol.dispose] = n;
		return n;
	}
	var h;
	var p;
	var m = "undefined" != typeof window && !!window.__PREACT_SIGNALS_DEVTOOLS__;
	var g = [];
	x(function() {
		h = this.N;
	})();
	function b(i, n) {
		n$1[i] = n.bind(null, n$1[i] || function() {});
	}
	function y(i) {
		if (p) {
			var n = p;
			p = void 0;
			n();
		}
		p = i && i.S();
	}
	function w(i) {
		var n = this, r = i.data, t = useSignal(r);
		t.name = "ReactiveDom";
		t.value = r;
		var e = w$2(function() {
			var i = n, r = n.__v;
			while (r = r.__) if (r.__c) {
				r.__c.__$f |= 4;
				break;
			}
			var o = O(function() {
				var i = t.value.value;
				return 0 === i ? 0 : !0 === i ? "" : i || "";
			}), e = O(function() {
				return !Array.isArray(o.value) && !r$2(o.value);
			}), u = x(function() {
				this.N = M;
				if (e.value) {
					var n = o.value;
					if (i.__v && i.__v.__e && 3 === i.__v.__e.nodeType) i.__v.__e.data = n;
				}
			}), c = n.__$u.d;
			n.__$u.d = function() {
				u();
				c.call(this);
			};
			return [e, o];
		}, []), u = e[0], c = e[1];
		return u.value ? c.peek() : c.value;
	}
	w.displayName = "ReactiveTextNode";
	Object.defineProperties(l.prototype, {
		constructor: {
			configurable: !0,
			value: k$2($, null).constructor
		},
		type: {
			configurable: !0,
			value: w
		},
		props: {
			configurable: !0,
			get: function() {
				var i = this;
				return { data: { get value() {
					return i.value;
				} } };
			}
		},
		__b: {
			configurable: !0,
			value: 1
		}
	});
	b("__b", function(i, n) {
		y();
		if ("string" == typeof n.type) {
			var r, t = n.props;
			for (var f in t) if ("children" !== f) {
				var o = t[f];
				if (o instanceof l) {
					if (!r) n.__np = r = {};
					r[f] = o;
					t[f] = o.peek();
				}
			}
		}
		i(n);
	});
	b("__r", function(i, r) {
		i(r);
		if (r.type !== $) {
			y();
			var t, f = r.__c;
			if (f) {
				f.__$f &= -2;
				if (void 0 === (t = f.__$u)) f.__$u = t = function(i, n) {
					var r;
					x(function() {
						r = this;
					}, { name: n });
					r.c = i;
					return r;
				}(function(i) {
					return function() {
						var n;
						if (m) null == (n = this.y) || n.call(this);
						i.__$f |= 1;
						i.setState({});
					};
				}(f), "function" == typeof r.type ? r.type.displayName || r.type.name : "");
			}
			y(t);
		}
	});
	b("__e", function(i, n, r, t) {
		y();
		i(n, r, t);
	});
	b("diffed", function(i, n) {
		y();
		var r;
		if ("string" == typeof n.type && (r = n.__e)) {
			var t = n.__np, f = n.props, o = r.U;
			if (o) for (var e in o) {
				var u = o[e];
				if (!(void 0 === u || t && e in t)) {
					u.d();
					o[e] = void 0;
				}
			}
			if (t) {
				if (!o) {
					o = {};
					r.U = o;
				}
				for (var a in t) {
					var c = o[a], v = t[a];
					if (void 0 === c) {
						c = k(r, a, v, f);
						o[a] = c;
					} else c.o(v, f);
				}
			}
		}
		i(n);
	});
	function k(i, n, r, t) {
		var f = n in i && void 0 === i.ownerSVGElement, o = y$1(r);
		return {
			o: function(i, n) {
				o.value = i;
				t = n;
			},
			d: x(function() {
				this.N = M;
				var r = o.value.value;
				if (t[n] !== r) {
					t[n] = r;
					if (f) i[n] = r;
					else if (null != r && (!1 !== r || "-" === n[4])) i.setAttribute(n, r);
					else i.removeAttribute(n);
				}
			})
		};
	}
	b("unmount", function(i, n) {
		if ("string" == typeof n.type) {
			var r = n.__e;
			if (r) {
				var t = r.U;
				if (t) {
					r.U = void 0;
					for (var f in t) {
						var o = t[f];
						if (o) o.d();
					}
				}
			}
			var e = n.__np;
			if (e) {
				var u = n.props;
				for (var a in e) u[a] = e[a];
			}
			n.__np = void 0;
		} else {
			var c = n.__c;
			if (c) {
				c.__$f |= 8;
				var v = c.__$u;
				if (v) {
					c.__$u = void 0;
					v.d();
				}
			}
		}
		i(n);
	});
	b("__h", function(i, n, r, t) {
		if (t < 3) n.__$f |= 2;
		i(n, r, t);
	});
	x$1.prototype.shouldComponentUpdate = function(i, n) {
		if (this.__R) return !0;
		var r = this.__$u, t = r && void 0 !== r.s;
		for (var f in n) return !0;
		if (this.__f || "boolean" == typeof this.u && !0 === this.u) {
			var o = 2 & this.__$f;
			if (!(t || o || 4 & this.__$f)) return !0;
			if (1 & this.__$f) return !0;
		} else {
			if (!(t || 4 & this.__$f)) return !0;
			if (3 & this.__$f) return !0;
		}
		for (var e in i) if ("__source" !== e && i[e] !== this.props[e]) return !0;
		for (var u in this.props) if (!(u in i)) return !0;
		return !1;
	};
	function useSignal(i, n) {
		return w$2(function() {
			return y$1(i, n);
		}, []);
	}
	var A = function(i) {
		queueMicrotask(function() {
			queueMicrotask(i);
		});
	};
	function F() {
		r(function() {
			var i;
			while (i = g.shift()) h.call(i);
		});
	}
	function M() {
		if (1 === g.push(this)) (n$1.requestAnimationFrame || A)(F);
	}
	function detectCompactViewport() {
		if (typeof window === "undefined") return false;
		if (typeof window.matchMedia === "function") {
			if (window.matchMedia("(max-width: 768px)").matches) return true;
			if (window.innerWidth > 768) return false;
		}
		return checkIsMobile();
	}
	var themeSignal = y$1("light");
	var compactViewportSignal = y$1(detectCompactViewport());
	var bookmarksSignal = y$1(TokiStore.getBookmarks());
	var storeRevisionSignal = y$1(0);
	var activeTabSignal = y$1(TokiPreferences.getLastTab());
	var viewModeSignal = y$1(TokiPreferences.getViewMode());
	var searchQuerySignal = y$1("");
	var filterModeSignal = y$1("AND");
	var selectedStatesSignal = y$1([]);
	var selectedGenresSignal = y$1([]);
	var sortPrefSignal = y$1(TokiPreferences.getSortPref());
	var sortAscSignal = y$1(TokiPreferences.getSortAsc());
	var pinUpSignal = y$1(TokiPreferences.getPinUp());
	var pinClrSignal = y$1(TokiPreferences.getPinClr());
	var securityModeSignal = y$1(TokiGist.isSecurityMode());
	var syncEnabledSignal = y$1(TokiGist.getMode());
	var scanUiSignal = y$1({
		phase: "idle",
		label: "스캔"
	});
	var syncModalOpenSignal = y$1(false);
	var recoveryTargetSignal = y$1(null);
	var dialogQueueSignal = y$1([]);
	var toastsSignal = y$1([]);
	var storeSubscribed = false;
	function syncSignalsFromStorage() {
		bookmarksSignal.value = TokiStore.getBookmarks();
		activeTabSignal.value = TokiPreferences.getLastTab();
		viewModeSignal.value = TokiPreferences.getViewMode();
		sortPrefSignal.value = TokiPreferences.getSortPref();
		sortAscSignal.value = TokiPreferences.getSortAsc();
		pinUpSignal.value = TokiPreferences.getPinUp();
		pinClrSignal.value = TokiPreferences.getPinClr();
		securityModeSignal.value = TokiGist.isSecurityMode();
		syncEnabledSignal.value = TokiGist.getMode();
		storeRevisionSignal.value++;
	}
	function bindStoreToSignals() {
		if (storeSubscribed) return;
		storeSubscribed = true;
		TokiStore.subscribe(() => {
			bookmarksSignal.value = TokiStore.getBookmarks();
			storeRevisionSignal.value++;
		});
	}
	var nextToastId = 1;
	function showToast(msg, type = "default") {
		if (typeof document === "undefined") return;
		const id = nextToastId++;
		toastsSignal.value = [...toastsSignal.value, {
			id,
			message: msg,
			type,
			hiding: false
		}];
		setTimeout(() => {
			toastsSignal.value = toastsSignal.value.map((t) => t.id === id ? {
				...t,
				hiding: true
			} : t);
			setTimeout(() => {
				toastsSignal.value = toastsSignal.value.filter((t) => t.id !== id);
			}, 200);
		}, 2500);
	}
	var lastRecordedViewerPath = "";
	var lastRemoteCheckAt = 0;
	var VIEWER_REMOTE_CHECK_TTL_MS = 6e4;
	function isViewerUIApplied() {
		const botActions = document.querySelector(".vw-bot-actions");
		if (botActions) return Boolean(botActions.querySelector(`#${ID_VIEWER_UI}`));
		const legacyNav = document.querySelector(".theme-viewer-nav");
		if (legacyNav) return Boolean(legacyNav.querySelector(`.toki-go-bookmark, #${ID_VIEWER_UI}`));
		if (document.querySelector(".ne-nav")) return Boolean(document.getElementById(ID_NOVEL_BOOKMARK_BTN));
		return false;
	}
	function resetViewerRecordedPath() {
		lastRecordedViewerPath = "";
	}
	async function injectViewerUI() {
		const currentPathname = location.pathname;
		const route = parseViewerRoute(currentPathname);
		if (!route) return;
		const { category, workId, episodeId } = route;
		const isNewEpisodeVisit = lastRecordedViewerPath !== currentPathname;
		mountViewerButtons(category, workId, currentPathname);
		if (!isNewEpisodeVisit) return;
		lastRecordedViewerPath = currentPathname;
		const rscContext = extractRscViewerContext(document, category, workId, episodeId);
		const novelHeading = category === "novel" ? document.querySelector(".ne-h1")?.innerText.trim() || "" : "";
		const viewerMetaEp = document.querySelector(".vw-bot-meta span")?.innerText.trim() || "";
		const fallbackTitle = novelHeading || viewerMetaEp || document.title.split("|")[0].trim();
		const shortEp = rscContext?.currentEpLabel || extractShortEp(fallbackTitle);
		const marks = TokiStore.getBookmarks();
		const target = marks[category]?.[workId];
		if (target) {
			const now = Date.now();
			target.lastReadEp = shortEp;
			target.lastReadEpLink = currentPathname;
			target.lastReadAt = now;
			target.progAt = now;
			if (rscContext) {
				if (rscContext.firstEpLink && !target.firstEpLink) target.firstEpLink = rscContext.firstEpLink;
				if (rscContext.latestEpLabel && rscContext.latestEpLabel !== target.latestEp) {
					if (target.paidEps?.includes(rscContext.latestEpLabel)) target.paidToFreeTransitionAt = now;
					target.latestEp = rscContext.latestEpLabel;
					target.latestUpdatedAt = now;
				}
				target.nextEp = rscContext.nextEpLabel;
				target.nextEpLink = rscContext.nextEpLink;
			}
			TokiStore.saveBookmarks(marks, { source: "user" });
			TokiGist.push();
		}
		if (TokiGist.getMode() && Date.now() - lastRemoteCheckAt >= VIEWER_REMOTE_CHECK_TTL_MS) {
			lastRemoteCheckAt = Date.now();
			TokiGist.pull().catch(() => {});
		}
		if (!rscContext && target) {
			const normalizedCurrentPath = getNormalizedPath(currentPathname);
			fetchAndParseSeriesPage(`/${category}/${workId}`, category, {
				expectedWorkId: workId,
				shouldStopPaging: (episodes) => findEpisodeIndex(episodes, normalizedCurrentPath, shortEp) !== -1
			}).then((result) => {
				if (!result.snapshot) return;
				const updatedMarks = TokiStore.getBookmarks();
				const currentBookmark = updatedMarks[category]?.[workId];
				if (!currentBookmark) return;
				const { bookmark } = applySeriesSnapshotToBookmark(currentBookmark, result.snapshot, { scanType: "smart" });
				updatedMarks[category][workId] = bookmark;
				TokiStore.saveBookmarks(updatedMarks, { source: "scanner" });
				TokiGist.push();
			}).catch(() => {});
		}
	}
	function mountViewerButtons(category, workId, currentPathname) {
		if (category === "novel") {
			const novelNav = document.querySelector(".ne-nav");
			const originalBtn = novelNav?.querySelector(".bookmark-btn");
			if (novelNav && originalBtn) {
				originalBtn.style.display = "none";
				let customBtn = document.getElementById(ID_NOVEL_BOOKMARK_BTN);
				if (!customBtn) {
					customBtn = document.createElement("button");
					customBtn.id = ID_NOVEL_BOOKMARK_BTN;
					customBtn.type = "button";
					customBtn.className = "btn btn--outline bookmark-btn-custom";
					customBtn.style.borderColor = "#ff4757";
					customBtn.style.color = "#ff4757";
					customBtn.style.display = "inline-flex";
					customBtn.style.alignItems = "center";
					customBtn.style.gap = "6px";
					customBtn.style.cursor = "pointer";
					originalBtn.parentNode?.insertBefore(customBtn, originalBtn.nextSibling);
				}
				const novelMark = TokiStore.getBookmarks().novel?.[workId];
				const currentEpText = document.querySelector(".ne-h1")?.innerText.trim() || document.title.split("|")[0].trim();
				const isCurrentEpMarked = Boolean(novelMark && (novelMark.lastReadEp === extractShortEp(currentEpText) || novelMark.lastReadEpLink === currentPathname));
				customBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="${isCurrentEpMarked ? "#ff4757" : "none"}" stroke="#ff4757" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
        </svg>
        <span>${isCurrentEpMarked ? "책갈피 완료" : "책갈피 저장"}</span>
      `;
				customBtn.onclick = () => {
					const latestMarks = TokiStore.getBookmarks();
					const now = Date.now();
					const epShort = extractShortEp(document.querySelector(".ne-h1")?.innerText.trim() || extractShortEp(document.title));
					if (!latestMarks.novel[workId]) {
						const novelTitle = document.querySelector(`.crumb a[href^="/novel/${workId}"]`)?.innerText.trim() || document.querySelector(".crumb strong")?.innerText.trim() || document.title.split("-")[0].trim();
						latestMarks.novel[workId] = {
							id: workId,
							title: novelTitle,
							author: extractAuthor(document.documentElement.innerHTML, document.title, document),
							genres: "",
							url: `/novel/${workId}`,
							thumb: "",
							latestEp: epShort,
							firstEpLink: null,
							lastReadEp: epShort,
							lastReadEpLink: location.pathname,
							lastReadAt: now,
							nextEp: null,
							nextEpLink: null,
							addedAt: now,
							latestUpdatedAt: now,
							exactUpdatedAt: 0,
							parsedUpdatedAt: 0,
							status: "ongoing",
							lastScannedAt: null,
							paidEps: [],
							paidToFreeTransitionAt: 0,
							isMissing: false,
							progAt: now,
							catAt: now
						};
						showToast("소설을 로컬 북마크에 추가하고 책갈피를 꽂았습니다!", "success");
					} else {
						latestMarks.novel[workId].lastReadEp = epShort;
						latestMarks.novel[workId].lastReadEpLink = location.pathname;
						latestMarks.novel[workId].lastReadAt = now;
						latestMarks.novel[workId].progAt = now;
						showToast("회차 책갈피 저장이 완료되었습니다.", "success");
					}
					TokiStore.saveBookmarks(latestMarks, { source: "user" });
					TokiGist.push();
					customBtn?.querySelector("svg")?.setAttribute("fill", "#ff4757");
					const span = customBtn?.querySelector("span");
					if (span) span.textContent = "책갈피 완료";
				};
			}
		}
		const botActions = document.querySelector(".vw-bot-actions");
		if (botActions) {
			const siteBookmarkBtn = Array.from(botActions.children).find((el) => {
				if (el.id === "toki-go-bookmark") return false;
				const htmlEl = el;
				const text = htmlEl.innerText || htmlEl.textContent || "";
				const label = el.getAttribute("aria-label") || "";
				const title = htmlEl.title || "";
				return text.includes("책갈피") || label.includes("책갈피") || title.includes("책갈피") || label.includes("북마크") || title.includes("북마크");
			});
			if (siteBookmarkBtn && siteBookmarkBtn.style.display !== "none") siteBookmarkBtn.style.display = "none";
			let favLink = botActions.querySelector(`#${ID_VIEWER_UI}`);
			const isBookmarked = Boolean(TokiStore.getBookmarks()[category]?.[workId]);
			if (!favLink) {
				favLink = document.createElement("a");
				favLink.className = "vw-act";
				favLink.id = ID_VIEWER_UI;
				favLink.href = "/favorites";
				if (siteBookmarkBtn && siteBookmarkBtn.parentNode === botActions) botActions.insertBefore(favLink, siteBookmarkBtn.nextSibling);
				else {
					const listBtn = Array.from(botActions.children).find((el) => {
						const htmlEl = el;
						const text = htmlEl.innerText || htmlEl.textContent || "";
						const label = el.getAttribute("aria-label") || "";
						return text.includes("목록") || label.includes("목록");
					});
					if (listBtn) botActions.insertBefore(favLink, listBtn);
					else botActions.appendChild(favLink);
				}
			}
			favLink.classList.toggle("is-bookmarked", isBookmarked);
			favLink.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="${isBookmarked ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg><span>북마크</span>`;
			return;
		}
		const legacyNavs = document.querySelectorAll(".theme-viewer-nav");
		if (legacyNavs.length > 0) legacyNavs.forEach((nav, idx) => {
			if (nav.querySelector(`.toki-go-bookmark, #toki-go-bookmark`)) return;
			const htmlNav = nav;
			htmlNav.style.position = "relative";
			htmlNav.style.zIndex = "1050";
			const siteBookmarkBtn = Array.from(nav.children).find((el) => {
				const htmlEl = el;
				const text = htmlEl.innerText || htmlEl.textContent || "";
				const label = el.getAttribute("aria-label") || "";
				const title = htmlEl.title || "";
				return el.classList.contains("theme-viewer-bookmark-btn") || text.includes("책갈피") || label.includes("책갈피") || title.includes("책갈피");
			});
			if (siteBookmarkBtn) siteBookmarkBtn.style.display = "none";
			const favLink = document.createElement("a");
			favLink.className = "btn btn-white btn-sm toki-go-bookmark";
			if (idx === 0) favLink.id = ID_VIEWER_UI;
			favLink.href = "/favorites";
			favLink.style.marginLeft = "4px";
			favLink.innerHTML = `<i class="fa fa-star" style="color:#ffd700; margin-right:3px;"></i><span>북마크</span>`;
			if (siteBookmarkBtn && siteBookmarkBtn.parentNode === nav) nav.insertBefore(favLink, siteBookmarkBtn.nextSibling);
			else {
				const listBtn = Array.from(nav.children).find((el) => el.innerText?.includes("목록"));
				if (listBtn) nav.insertBefore(favLink, listBtn.nextSibling);
				else nav.appendChild(favLink);
			}
		});
	}
	var HTML_ESCAPE_MAP = {
		"&": "&amp;",
		"<": "&lt;",
		">": "&gt;",
		"\"": "&quot;",
		"'": "&#39;"
	};
	function escapeHtml(value) {
		if (value === null || value === void 0) return "";
		return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
	}
	function hasControlChars(str) {
		for (let i = 0; i < str.length; i++) {
			const code = str.charCodeAt(i);
			if (code < 32 || code === 127) return true;
		}
		return false;
	}
	function sanitizeHref(url, fallback = "#") {
		if (!url || typeof url !== "string") return fallback;
		const trimmed = url.trim();
		if (!trimmed || hasControlChars(trimmed) || trimmed.includes("\\")) return fallback;
		if (trimmed === "#" || trimmed === "#disabled") return trimmed;
		if (trimmed.startsWith("/")) {
			if (trimmed.startsWith("//")) return fallback;
			return trimmed;
		}
		try {
			const parsed = new URL(trimmed);
			if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
		} catch {
			return fallback;
		}
		return fallback;
	}
	function sanitizeImageSrc(url) {
		if (!url || typeof url !== "string") return "";
		const trimmed = url.trim();
		if (!trimmed || hasControlChars(trimmed) || trimmed.includes("\\")) return "";
		if (trimmed.startsWith("//")) return `https:${trimmed}`;
		if (trimmed.startsWith("/")) return trimmed;
		try {
			const parsed = new URL(trimmed);
			if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
		} catch {
			return "";
		}
		return "";
	}
	function showConfirm(title, desc = "") {
		return new Promise((resolve) => {
			dialogQueueSignal.value = [...dialogQueueSignal.value, {
				kind: "confirm",
				title,
				desc,
				resolve
			}];
		});
	}
	function showImportDialog() {
		return new Promise((resolve) => {
			dialogQueueSignal.value = [...dialogQueueSignal.value, {
				kind: "import",
				resolve
			}];
		});
	}
	function downloadBackupFile() {
		const { filename, content } = getRawBackupJson();
		const blob = new Blob([content], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = filename;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		setTimeout(() => {
			URL.revokeObjectURL(url);
		}, 1e3);
		showToast("JSON 백업 파일을 저장했습니다.", "success");
	}
	function openBackupFileImport(options) {
		const resolvedOpts = typeof options === "function" ? { onSuccess: options } : options || {};
		const autoPushToGist = resolvedOpts.autoPushToGist ?? true;
		const input = document.createElement("input");
		input.type = "file";
		input.accept = ".json,.txt";
		input.style.display = "none";
		let cleanedUp = false;
		const cleanup = () => {
			if (cleanedUp) return;
			cleanedUp = true;
			input.remove();
		};
		if (document.body) document.body.appendChild(input);
		input.addEventListener("cancel", cleanup, { once: true });
		input.onchange = (e) => {
			const file = e.target.files?.[0];
			cleanup();
			if (!file) return;
			const reader = new FileReader();
			reader.onerror = () => {
				showToast("백업 파일을 읽는 중 오류가 발생했습니다.", "error");
			};
			reader.onload = async (event) => {
				try {
					const text = event.target?.result || "";
					const action = await showImportDialog();
					if (!action) return;
					const mode = action === "overwrite" ? "overwrite" : "smart_merge";
					const result = await importSyncText(text, mode);
					syncSignalsFromStorage();
					if (autoPushToGist && TokiGist.getMode() && !TokiGist.isSecurityMode()) TokiGist.push(true, { skipPrePull: mode === "overwrite" && !result.isDelta });
					const deltaTag = result.isDelta ? "변경분 " : "";
					const delTag = result.deletedAppliedCount > 0 ? `, 삭제 ${result.deletedAppliedCount}건 반영` : "";
					showToast(mode === "overwrite" ? `${deltaTag}덮어쓰기 완료! (총 ${result.totalWorkCount}개 작품)` : `${deltaTag}스마트 병합 완료! (작품 ${result.importedWorkCount}건 병합${delTag} / 총 ${result.totalWorkCount}개)`, "success");
					if (resolvedOpts.onSuccess) resolvedOpts.onSuccess();
				} catch (err) {
					console.error("[Backup] File import failed:", err);
					showToast(`올바르지 않은 백업 파일입니다: ${err instanceof Error ? err.message : "파싱 오류"}`, "error");
				}
			};
			reader.readAsText(file);
		};
		input.click();
	}
	var ID_CONTINUE_CTA = "toki-continue-cta";
	var SVG_PLAY = `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>`;
	function renderStarSvg(filled, size = 18, strokeColor = "currentColor") {
		return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${filled ? "currentColor" : "none"}" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
	}
	function injectManhwaButton() {
		const route = parseDetailRoute(location.pathname);
		if (!route) return;
		const { category, workId } = route;
		const isNovel = category === "novel";
		const isLegacyTheme = Boolean(document.querySelector(".theme-detail-actions, .theme-detail-info, .view-wrap"));
		const actionBoxSelector = isLegacyTheme ? ".theme-detail-actions" : isNovel ? ".nd-actions" : ".hero-v2-actions";
		const thumbContainerSelector = isLegacyTheme ? ".view-img" : isNovel ? ".nd-thumb" : ".hero-v2-thumb";
		const actionBox = document.querySelector(actionBoxSelector);
		let localBtn = document.getElementById(ID_MANHWA_BTN);
		if (actionBox) {
			const originalFav = actionBox.querySelector(".cta-fav:not(#my-local-btn), .nd-fav, .theme-detail-bookmark-btn");
			if (originalFav && originalFav.style.display !== "none") originalFav.style.display = "none";
			const hostMainCta = actionBox.querySelector(`.cta-primary:not(#${ID_CONTINUE_CTA}), .nd-primary:not(#${ID_CONTINUE_CTA}), .btn-primary:not(#${ID_CONTINUE_CTA}), button[onclick*="location.href"]`);
			if (!localBtn) {
				localBtn = document.createElement("button");
				localBtn.id = ID_MANHWA_BTN;
				localBtn.type = "button";
				localBtn.className = isLegacyTheme ? "btn btn-white btn-sm" : "cta cta-fav";
				if (isLegacyTheme) localBtn.style.marginRight = "4px";
				localBtn.style.cursor = "pointer";
				if (isLegacyTheme && hostMainCta) actionBox.insertBefore(localBtn, hostMainCta);
				else actionBox.appendChild(localBtn);
			}
			const syncContinueCta = () => {
				const item = TokiStore.getBookmarks()[category]?.[workId];
				const rawTarget = item ? item.nextEpLink || item.lastReadEpLink : null;
				const targetLink = rawTarget && rawTarget !== "#disabled" ? sanitizeHref(rawTarget, "") : "";
				const epText = item ? item.nextEp === "다음화" ? "다음화" : item.nextEp || item.lastReadEp : null;
				let continueCta = document.getElementById(ID_CONTINUE_CTA);
				if (hostMainCta && targetLink && epText) {
					hostMainCta.style.display = "none";
					if (!continueCta) {
						continueCta = document.createElement("a");
						continueCta.id = ID_CONTINUE_CTA;
						hostMainCta.parentNode?.insertBefore(continueCta, hostMainCta);
					}
					continueCta.href = targetLink;
					if (isLegacyTheme) {
						continueCta.className = "btn btn-blue btn-sm";
						continueCta.innerHTML = `<span class="ic">${SVG_PLAY}</span><span class="t">이어보기 (${escapeHtml(epText)})</span>`;
					} else {
						continueCta.className = isNovel ? "cta cta-primary nd-primary" : "cta cta-primary";
						continueCta.innerHTML = `<span class="ic">${SVG_PLAY}</span><span class="t">이어보기</span><span class="s">${escapeHtml(epText)}</span>`;
					}
				} else {
					if (continueCta) continueCta.remove();
					if (hostMainCta && hostMainCta.style.display === "none") hostMainCta.style.display = "";
				}
			};
			syncContinueCta();
		}
		let thumbBtn = document.getElementById(ID_THUMB_BTN);
		const thumbContainer = document.querySelector(thumbContainerSelector);
		if (thumbContainer && !thumbBtn) {
			const originalFavHeart = thumbContainer.querySelector(`.fav-heart:not(#${ID_THUMB_BTN}), .nd-fav-heart`);
			if (originalFavHeart) originalFavHeart.style.display = "none";
			thumbBtn = document.createElement("button");
			thumbBtn.id = ID_THUMB_BTN;
			thumbBtn.type = "button";
			thumbBtn.className = "fav-heart my-local-fav-heart";
			thumbBtn.style.cursor = "pointer";
			thumbBtn.setAttribute("aria-label", "로컬 북마크 토글");
			if (isNovel || isLegacyTheme) {
				thumbBtn.style.position = "absolute";
				thumbBtn.style.bottom = "10px";
				thumbBtn.style.right = "10px";
				if (window.getComputedStyle(thumbContainer).position === "static") thumbContainer.style.position = "relative";
			}
			thumbContainer.appendChild(thumbBtn);
		}
		const updateAllButtonsUI = () => {
			const marks = TokiStore.getBookmarks();
			const isMarked = Boolean(marks[category]?.[workId]);
			if (localBtn) {
				if (isLegacyTheme) {
					localBtn.className = isMarked ? "btn btn-danger btn-sm" : "btn btn-white btn-sm";
					localBtn.innerHTML = `<span class="ic">${renderStarSvg(isMarked, 15)}</span><span class="t">${isMarked ? "북마크됨" : "북마크 추가"}</span>`;
				} else {
					localBtn.className = isMarked ? "cta cta-fav is-on" : "cta cta-fav";
					localBtn.innerHTML = `<span class="ic">${renderStarSvg(isMarked, 18)}</span><span class="t">${isMarked ? "북마크됨" : "북마크 추가"}</span>`;
				}
			}
			if (thumbBtn) {
				thumbBtn.classList.toggle("is-marked", isMarked);
				thumbBtn.innerHTML = isMarked ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="#ffffff" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>` : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
			}
		};
		updateAllButtonsUI();
		const toggleBookmark = async () => {
			const marks = TokiStore.getBookmarks();
			if (marks[category]?.[workId]) {
				if (!await showConfirm("북마크 해제", "해당 작품을 로컬 북마크에서 제거합니다.")) return;
				delete marks[category][workId];
				showToast("작품이 북마크에서 제외되었습니다.");
			} else {
				const canStopOnPage1 = hasFirstEpButton(document);
				const snapshot = await crawlSeriesSnapshotFromDoc(document, document.documentElement.innerHTML, category, { shouldStopPaging: () => canStopOnPage1 });
				const legacyLatestEl = document.querySelector(".theme-detail-meta-item.is-episode .theme-detail-meta-value");
				const fallbackLatestEp = legacyLatestEl ? extractShortEp(legacyLatestEl.textContent) : "";
				const now = Date.now();
				const { bookmark } = applySeriesSnapshotToBookmark({
					id: workId,
					title: snapshot.title || workId,
					author: snapshot.author,
					genres: snapshot.genres,
					url: location.pathname,
					thumb: snapshot.thumb,
					latestEp: fallbackLatestEp,
					firstEpLink: snapshot.firstEpLink,
					lastReadEp: null,
					lastReadEpLink: null,
					lastReadAt: null,
					nextEp: null,
					nextEpLink: null,
					exactUpdatedAt: 0,
					parsedUpdatedAt: 0,
					addedAt: now,
					latestUpdatedAt: now,
					paidToFreeTransitionAt: 0,
					paidEps: [],
					status: snapshot.status,
					lastScannedAt: null,
					isMissing: false
				}, snapshot, {
					scanType: "force",
					now
				});
				bookmark.latestUpdatedAt = now;
				bookmark.lastScannedAt = null;
				marks[category][workId] = bookmark;
				showToast("성공적으로 북마크에 등록되었습니다.", "success");
			}
			TokiStore.saveBookmarks(marks);
			TokiGist.push();
			injectManhwaButton();
		};
		if (localBtn) localBtn.onclick = () => void toggleBookmark();
		if (thumbBtn) thumbBtn.onclick = () => void toggleBookmark();
	}
	var marker_default = ":host,.toki-shadow-root,[data-theme=light]{--toki-bg:#fff;--toki-bg-sub:#f4f6f8;--toki-bg-elevated:#fff;--toki-bg-input:#fff;--toki-bg-muted-btn:#f1f3f6;--toki-bg-muted-btn-hover:#e5e9ef;--toki-border:#e5e7eb;--toki-border-strong:#d1d5db;--toki-border-dashed:#cbd5e1;--toki-text:#1f232b;--toki-text-sub:#4b5563;--toki-text-muted:#8b93a3;--toki-brand:#e63946;--toki-brand-hover:#d62839;--toki-brand-soft:#e6394614;--toki-brand-border:#e6394647;--toki-blue:#2563eb;--toki-blue-hover:#1d4ed8;--toki-blue-soft:#2563eb17;--toki-blue-border:#2563eb47;--toki-green:#10b981;--toki-green-hover:#059669;--toki-green-soft:#10b9811a;--toki-amber:#d97706;--toki-amber-soft:#d977061a;--toki-card-shadow:0 1px 2px #0f172a0a, 0 4px 12px #0f172a08;--toki-card-hover-shadow:0 8px 22px #0f172a14;--toki-up-card-bg:#ffeef2;--toki-up-card-border:#f9b8c6;--toki-up-card-hover-border:#f48ca4;--toki-up-card-shadow:0 3px 12px #f43f5e14, 0 1px 2px #f43f5e0d;--toki-up-card-hover-shadow:0 8px 22px #f43f5e24;--toki-up-sub-btn-bg:#fffffff0;--toki-up-sub-btn-border:#f5c2ce;--toki-up-sub-btn-hover-bg:#fff;--toki-up-del-bg:#ffffffb8;--toki-up-accent:#f43f5e;--toki-up-accent-hover:#e11d48;--toki-clr-card-bg:#f3f6fa;--toki-clr-card-border:#e2e8f0;--toki-done-bg:#eef2f6;--toki-done-text:#64748b;--toki-dropdown-bg:#fff;--toki-dropdown-shadow:0 12px 32px #0f172a24, 0 2px 6px #0f172a0f;--toki-modal-bg:#fff;--toki-modal-cancel:#eef2f6;--toki-missing-bg:#e639460f;--toki-missing-border:#e63946;--toki-select-chevron:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\");--lightningcss-light:initial;--lightningcss-dark: ;color-scheme:light}.toki-shadow-root[data-theme=dark],[data-theme=dark]{--toki-bg:#1b1e26;--toki-bg-sub:#14171f;--toki-bg-elevated:#232733;--toki-bg-input:#12151c;--toki-bg-muted-btn:#262b38;--toki-bg-muted-btn-hover:#303646;--toki-border:#2c3242;--toki-border-strong:#3b4256;--toki-border-dashed:#3b4256;--toki-text:#f1f5f9;--toki-text-sub:#94a3b8;--toki-text-muted:#64748b;--toki-brand:#ff5463;--toki-brand-hover:#ff3b4d;--toki-brand-soft:#ff546324;--toki-brand-border:#ff54635c;--toki-blue:#3b82f6;--toki-blue-hover:#60a5fa;--toki-blue-soft:#3b82f629;--toki-blue-border:#3b82f661;--toki-green:#10b981;--toki-green-hover:#34d399;--toki-green-soft:#10b98129;--toki-amber:#f59e0b;--toki-amber-soft:#f59e0b29;--toki-card-shadow:0 2px 8px #00000047;--toki-card-hover-shadow:0 10px 26px #0000006b;--toki-up-card-bg:#2c1e28;--toki-up-card-border:#fb718573;--toki-up-card-hover-border:#fb7185b8;--toki-up-card-shadow:0 4px 16px #f43f5e24;--toki-up-card-hover-shadow:0 10px 26px #f43f5e3d;--toki-up-sub-btn-bg:#ffffff14;--toki-up-sub-btn-border:#fb71854d;--toki-up-sub-btn-hover-bg:#ffffff24;--toki-up-del-bg:#ffffff12;--toki-up-accent:#fb7185;--toki-up-accent-hover:#f43f5e;--toki-clr-card-bg:#151821;--toki-clr-card-border:#252a37;--toki-done-bg:#252a37;--toki-done-text:#94a3b8;--toki-dropdown-bg:#212530;--toki-dropdown-shadow:0 16px 38px #0000008c;--toki-modal-bg:#1e222d;--toki-modal-cancel:#2a3040;--toki-missing-bg:#ff54631f;--toki-missing-border:#ff5463;--toki-select-chevron:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\");--lightningcss-light: ;--lightningcss-dark:initial;color-scheme:dark}.toki-shadow-root,.toki-shadow-root *,.toki-shadow-root :before,.toki-shadow-root :after{box-sizing:border-box}.toki-shadow-root{color:var(--toki-text);letter-spacing:-.015em;-webkit-font-smoothing:antialiased;text-rendering:optimizelegibility;font-family:Pretendard Variable,Pretendard,-apple-system,BlinkMacSystemFont,Apple SD Gothic Neo,Noto Sans KR,Malgun Gothic,Segoe UI,sans-serif;line-height:1.4}.toki-shadow-root svg{flex-shrink:0;display:block}.toki-shadow-root button,.toki-shadow-root input,.toki-shadow-root select,.toki-shadow-root textarea{letter-spacing:inherit;margin:0;font-family:inherit}.toki-shadow-root button{appearance:none;vertical-align:middle;justify-content:center;align-items:center;line-height:1;display:inline-flex}@keyframes pulseUP{0%{box-shadow:0 0 #e6394673}70%{box-shadow:0 0 0 5px #e6394600}to{box-shadow:0 0 #e6394600}}@keyframes toastFadeIn{0%{opacity:0;transform:translateY(14px)scale(.97)}to{opacity:1;transform:translateY(0)scale(1)}}@keyframes modalFadeIn{0%{opacity:0}to{opacity:1}}@keyframes modalSlideIn{0%{opacity:0;transform:translateY(-12px)scale(.98)}to{opacity:1;transform:translateY(0)scale(1)}}@keyframes sheetSlideUp{0%{opacity:0;transform:translateY(28px)}to{opacity:1;transform:translateY(0)}}@keyframes alertPulse{0%,to{border-color:#e6394673}50%{border-color:#e63946}}@keyframes toki-spin{to{transform:rotate(360deg)}}.toki-dashboard-shell{width:100%;max-width:1240px;margin:0 auto}.toki-top-bar{justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;display:flex}.toki-category-tabs{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:12px;align-items:center;gap:4px;min-width:0;padding:4px;display:inline-flex}.toki-tab-btn{height:38px;color:var(--toki-text-sub);cursor:pointer;white-space:nowrap;background:0 0;border:1px solid #0000;border-radius:9px;gap:7px;padding:0 16px;font-size:14px;font-weight:700;transition:background-color .16s,color .16s,box-shadow .16s,border-color .16s}@media (hover:hover){.toki-tab-btn:hover:not(.active){color:var(--toki-text);background:#80808012}}.toki-tab-btn.active{background:var(--toki-bg-elevated);color:var(--toki-text);border-color:var(--toki-border);font-weight:800;box-shadow:0 2px 8px #0f172a12}.toki-tab-btn.active .toki-tab-icon{color:var(--toki-brand)}.tab-count{background:var(--toki-bg-muted-btn);height:19px;color:var(--toki-text-muted);border-radius:999px;justify-content:center;align-items:center;padding:0 6px;font-size:11px;font-weight:700;line-height:1;display:inline-flex}.toki-tab-btn.active .tab-count{background:var(--toki-blue-soft);color:var(--toki-blue)}.tab-badge.has-up{background:var(--toki-brand);color:#fff;border-radius:999px;justify-content:center;align-items:center;min-width:20px;height:19px;padding:0 6px;font-size:11px;font-weight:800;line-height:1;animation:2.2s infinite pulseUP;display:inline-flex}.toki-utility-group{flex-shrink:0;align-items:center;gap:8px;display:flex}.toki-util-btn{cursor:pointer;border:1px solid var(--toki-border);background:var(--toki-bg);height:38px;color:var(--toki-text);white-space:nowrap;border-radius:10px;gap:7px;padding:0 14px;font-size:13px;font-weight:700;transition:background-color .16s,border-color .16s,transform .12s;box-shadow:0 1px 2px #0f172a0a}@media (hover:hover){.toki-util-btn:hover{background:var(--toki-bg-sub);border-color:var(--toki-border-strong)}}.toki-util-btn.sec-mode{background:var(--toki-amber-soft);color:var(--toki-amber);border-color:#d9770673}.toki-status-dot{background:var(--toki-text-muted);border-radius:50%;flex-shrink:0;width:7px;height:7px}.toki-status-dot.online{background:var(--toki-green);box-shadow:0 0 0 3px var(--toki-green-soft)}.toki-status-dot.sec{background:var(--toki-amber)}.toki-scan-split{border-radius:10px;align-items:stretch;height:38px;display:inline-flex;position:relative;overflow:hidden;box-shadow:0 2px 8px #2563eb3d}.toki-scan-btn{background:var(--toki-blue);color:#fff;cursor:pointer;white-space:nowrap;-webkit-user-select:none;user-select:none;touch-action:manipulation;border:none;gap:7px;height:100%;padding:0 14px;font-size:13px;font-weight:700;transition:background-color .18s,transform .15s;position:relative}@media (hover:hover){.toki-scan-btn:hover:not(:disabled){background:var(--toki-blue-hover)}}.toki-scan-btn.pressing{background:#1e40af}.toki-scan-btn.done-updated{background:var(--toki-green)}.toki-scan-btn.scanning{cursor:default;background:#475569}.toki-scan-btn .scan-icon{justify-content:center;align-items:center;display:inline-flex}.toki-scan-btn.scanning .scan-icon svg{animation:.9s linear infinite toki-spin}.toki-scan-force-btn{background:var(--toki-blue);color:#ffffffeb;cursor:pointer;border:none;border-left:1px solid #ffffff38;width:34px;height:100%;padding:0;transition:background-color .18s}@media (hover:hover){.toki-scan-force-btn:hover:not(:disabled){color:#fff;background:#1e40af}}.toki-scan-force-btn:disabled{opacity:.65;cursor:default;background:#475569}.toki-scan-progress-track{pointer-events:none;background:#ffffff38;height:3px;position:absolute;bottom:0;left:0;right:0}.toki-scan-progress-fill{background:#38bdf8;height:100%;transition:width .2s}.toki-toolbar-card{background:var(--toki-bg);border:1px solid var(--toki-border);box-shadow:var(--toki-card-shadow);border-radius:14px;flex-direction:column;gap:10px;margin-bottom:16px;padding:12px 14px;display:flex}.toki-toolbar-tier{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;display:flex}.toki-toolbar-divider{background:var(--toki-border);opacity:.7;height:1px}.toki-stat-chips{flex-wrap:wrap;align-items:center;gap:6px;min-width:0;display:flex}.toki-stat-chip{border:1px solid var(--toki-border);background:var(--toki-bg-sub);height:34px;color:var(--toki-text-sub);cursor:pointer;white-space:nowrap;-webkit-user-select:none;user-select:none;border-radius:999px;gap:6px;padding:0 11px;font-size:12.5px;font-weight:700;transition:all .15s}@media (hover:hover){.toki-stat-chip:hover:not(.active){border-color:var(--toki-border-strong);background:var(--toki-bg-muted-btn);color:var(--toki-text)}}.toki-stat-chip .chip-num{font-variant-numeric:tabular-nums;color:var(--toki-text);font-weight:800}.toki-stat-chip.chip-up .chip-num{color:var(--toki-brand)}.toki-stat-chip.chip-reading .chip-num{color:var(--toki-green)}.toki-stat-chip.chip-ongoing .chip-num{color:var(--toki-blue)}.toki-stat-chip.chip-completed .chip-num{color:var(--toki-amber)}.toki-stat-chip.active{background:var(--toki-text);border-color:var(--toki-text);color:var(--toki-bg)}.toki-stat-chip.active .chip-num{color:var(--toki-bg);opacity:.9}.toki-stat-chip.chip-up.active{background:var(--toki-brand);border-color:var(--toki-brand);color:#fff}.toki-stat-chip.chip-up.active .chip-num{color:#fff}.toki-search-wrap{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:9px;align-items:center;gap:7px;width:240px;height:34px;padding:0 10px;transition:border-color .16s,box-shadow .16s,background-color .16s;display:flex;position:relative}.toki-search-wrap:focus-within{background:var(--toki-bg-input);border-color:var(--toki-blue);box-shadow:0 0 0 3px var(--toki-blue-soft)}.toki-search-icon{color:var(--toki-text-muted);align-items:center;display:inline-flex}.toki-search-input{color:var(--toki-text);background:0 0;border:none;outline:none;flex:1;min-width:0;height:100%;padding:0;font-size:13px;font-weight:600}.toki-search-input::placeholder{color:var(--toki-text-muted);font-weight:500}.toki-search-clear{background:var(--toki-bg-muted-btn);width:20px;height:20px;color:var(--toki-text-sub);cursor:pointer;border:none;border-radius:50%;flex-shrink:0;padding:0}@media (hover:hover){.toki-search-clear:hover{background:var(--toki-brand);color:#fff}}.toki-refine-left,.toki-refine-right{flex-wrap:wrap;align-items:center;gap:7px;display:flex}.toki-ctrl-btn{cursor:pointer;border:1px solid var(--toki-border);background:var(--toki-bg);height:34px;color:var(--toki-text-sub);white-space:nowrap;-webkit-user-select:none;user-select:none;border-radius:8px;gap:6px;padding:0 11px;font-size:12.5px;font-weight:700;transition:all .15s}@media (hover:hover){.toki-ctrl-btn:hover{background:var(--toki-bg-sub);color:var(--toki-text);border-color:var(--toki-border-strong)}}.toki-ctrl-btn.active{background:var(--toki-blue-soft);border-color:var(--toki-blue-border);color:var(--toki-blue)}.toki-ctrl-btn.pin-up.active{background:var(--toki-brand-soft);border-color:var(--toki-brand-border);color:var(--toki-brand)}.toki-ctrl-btn.pin-clr.active{background:var(--toki-green-soft);color:var(--toki-green);border-color:#10b98159}.toki-ctrl-btn.mode-toggle{background:var(--toki-bg-sub);color:var(--toki-text);font-weight:800}.toki-ctrl-btn.mode-toggle.or-mode{background:var(--toki-green-soft);color:var(--toki-green);border-color:#10b98159}.toki-ctrl-btn.reset-btn{color:var(--toki-brand);border-color:var(--toki-brand-border);background:var(--toki-brand-soft)}@media (hover:hover){.toki-ctrl-btn.reset-btn:hover{background:var(--toki-brand);color:#fff}}.toki-result-summary{color:var(--toki-text-muted);font-variant-numeric:tabular-nums;padding:0 4px;font-size:12px;font-weight:700}.toki-view-switch{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:8px;align-items:center;height:34px;padding:2px;display:inline-flex}.toki-view-btn{height:28px;color:var(--toki-text-muted);cursor:pointer;background:0 0;border:none;border-radius:6px;gap:5px;padding:0 9px;font-size:12px;font-weight:700;transition:all .14s}.toki-view-btn.active{background:var(--toki-bg-elevated);color:var(--toki-text);box-shadow:0 1px 3px #00000014}.toki-dropdown{display:inline-flex;position:relative}.toki-select-trigger{justify-content:space-between;min-width:136px}.toki-dropdown-menu{background:var(--toki-dropdown-bg);border:1px solid var(--toki-border);box-shadow:var(--toki-dropdown-shadow);z-index:120;border-radius:12px;padding:12px;display:none;position:absolute;top:calc(100% + 6px);left:0}.toki-dropdown-menu.show{display:grid}.toki-genre-popover{grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:6px;width:540px;max-width:90vw;max-height:360px;overflow-y:auto}.toki-sort-popover{grid-template-columns:1fr;gap:2px;width:164px;padding:6px;left:auto;right:0}.toki-genre-item{cursor:pointer;background:var(--toki-bg-sub);border:1px solid var(--toki-border);height:32px;color:var(--toki-text-sub);white-space:nowrap;text-overflow:ellipsis;border-radius:7px;justify-content:center;align-items:center;gap:5px;padding:0 8px;font-size:12px;font-weight:700;transition:all .14s;display:inline-flex;overflow:hidden}@media (hover:hover){.toki-genre-item:hover:not(.active){background:var(--toki-bg-muted-btn);color:var(--toki-text)}}.toki-genre-item.active{background:var(--toki-blue);border-color:var(--toki-blue);color:#fff}.toki-sort-item{cursor:pointer;height:34px;color:var(--toki-text-sub);border-radius:7px;justify-content:space-between;align-items:center;padding:0 10px;font-size:12.5px;font-weight:700;transition:background-color .14s,color .14s;display:flex}@media (hover:hover){.toki-sort-item:hover:not(.active){background:var(--toki-bg-sub);color:var(--toki-text)}}.toki-sort-item.active{background:var(--toki-blue-soft);color:var(--toki-blue)}.toki-card-grid{grid-template-columns:1fr;gap:12px;display:grid}.toki-pc .toki-card-grid.mode-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}@media (width<=960px){.toki-pc .toki-card-grid.mode-grid{grid-template-columns:1fr}}.toki-card{background:var(--toki-bg);border:1px solid var(--toki-border);box-shadow:var(--toki-card-shadow);border-radius:14px;flex-direction:column;justify-content:space-between;gap:12px;min-width:0;padding:14px;transition:border-color .18s,box-shadow .18s,transform .18s;display:flex;position:relative}@media (hover:hover){.toki-pc .toki-card:hover{border-color:var(--toki-border-strong);box-shadow:var(--toki-card-hover-shadow);transform:translateY(-1px)}}.toki-card.has-up{background:var(--toki-up-card-bg);border:1.5px solid var(--toki-up-card-border);box-shadow:var(--toki-up-card-shadow)}@media (hover:hover){.toki-pc .toki-card.has-up:hover{border-color:var(--toki-up-card-hover-border);box-shadow:var(--toki-up-card-hover-shadow)}}.toki-card.has-up .toki-thumb{border-color:var(--toki-up-sub-btn-border)}.toki-card.has-up .toki-btn-secondary{background:var(--toki-up-sub-btn-bg);border-color:var(--toki-up-sub-btn-border)}@media (hover:hover){.toki-card.has-up .toki-btn-secondary:hover{background:var(--toki-up-sub-btn-hover-bg);border-color:var(--toki-up-card-hover-border)}}.toki-card.has-up .toki-btn-primary{background:var(--toki-up-accent);box-shadow:0 3px 10px #f43f5e38}@media (hover:hover){.toki-card.has-up .toki-btn-primary:hover{background:var(--toki-up-accent-hover)}}.toki-card.is-clr{background:var(--toki-clr-card-bg);border-color:var(--toki-clr-card-border)}.toki-card.is-missing{background:var(--toki-missing-bg);border-color:var(--toki-missing-border);animation:2.5s infinite alertPulse}.toki-pc .toki-card-grid.mode-list .toki-card{flex-direction:row;align-items:center;gap:18px;padding:12px 16px}.toki-pc .toki-card-grid.mode-list .toki-card-head{flex:1;min-width:0;padding-right:0}.toki-pc .toki-card-grid.mode-list .toki-meta-box{flex-flow:wrap;gap:6px 16px}.toki-pc .toki-card-grid.mode-list .toki-actions{flex:none;align-items:center;width:auto}.toki-pc .toki-card-grid.mode-list .toki-actions .toki-btn{flex:none;min-width:146px;padding:0 16px}.toki-card-head{align-items:flex-start;gap:10px;min-width:0;display:flex;position:relative}.toki-card-top{min-width:0;color:inherit;flex:1;align-items:flex-start;gap:13px;text-decoration:none;display:flex}.toki-thumb{background:var(--toki-bg-muted-btn);border:1px solid var(--toki-border);width:74px;height:98px;color:var(--toki-text-muted);border-radius:8px;flex-shrink:0;justify-content:center;align-items:center;display:flex;overflow:hidden}.toki-thumb img{object-fit:cover;width:100%;height:100%;display:block}.toki-info{flex-direction:column;flex:1;gap:4px;min-width:0;display:flex}.toki-title-row{flex-wrap:wrap;align-items:center;gap:6px;min-width:0;display:flex}.toki-title{color:var(--toki-text);align-items:center;gap:6px;min-width:0;font-size:15.5px;font-weight:800;line-height:1.35;display:flex}.toki-title .title-text{word-break:keep-all;overflow-wrap:anywhere;-webkit-line-clamp:2;-webkit-box-orient:vertical;min-width:0;display:-webkit-box;overflow:hidden}@media (hover:hover){.toki-card-top:hover .title-text{color:var(--toki-brand)}}.toki-badge{white-space:nowrap;border-radius:5px;flex-shrink:0;justify-content:center;align-items:center;height:20px;padding:0 6px;font-size:11px;font-weight:800;line-height:1;display:inline-flex}.toki-badge.status-ongoing{background:var(--toki-blue-soft);color:var(--toki-blue)}.toki-badge.status-completed{background:var(--toki-amber-soft);color:var(--toki-amber)}.toki-up-badge{background:var(--toki-up-accent);color:#fff;white-space:nowrap;border-radius:999px;flex-shrink:0;justify-content:center;align-items:center;height:20px;padding:0 7.5px;font-size:10.5px;font-weight:900;line-height:1;animation:2.4s infinite pulseUP;display:inline-flex}.toki-clr-badge{background:var(--toki-done-bg);height:20px;color:var(--toki-done-text);white-space:nowrap;border-radius:5px;flex-shrink:0;justify-content:center;align-items:center;padding:0 6px;font-size:10.5px;font-weight:800;line-height:1;display:inline-flex}.toki-missing-badge{background:var(--toki-brand);color:#fff;white-space:nowrap;border-radius:5px;flex-shrink:0;justify-content:center;align-items:center;height:20px;padding:0 6px;font-size:10.5px;font-weight:800;line-height:1;display:inline-flex}.toki-submeta-row{color:var(--toki-text-sub);flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;line-height:1.3;display:flex}.toki-author{color:var(--toki-text-sub);font-weight:700}.toki-genre{color:var(--toki-text-muted);text-overflow:ellipsis;white-space:nowrap;max-width:100%;font-size:11.5px;font-weight:500;overflow:hidden}.toki-paid-pill{background:var(--toki-brand-soft);height:19px;color:var(--toki-brand);border-radius:4px;align-items:center;gap:3px;padding:0 6px;font-size:11px;font-weight:700;line-height:1;display:inline-flex}.toki-meta-box{flex-direction:column;gap:3px;margin-top:2px;display:flex}.toki-meta-row{color:var(--toki-text-sub);white-space:nowrap;text-overflow:ellipsis;align-items:center;gap:5px;font-size:12.5px;line-height:1.3;display:flex;overflow:hidden}.toki-meta-label{color:var(--toki-text-muted);font-size:12px;font-weight:600}.toki-ep-latest{color:var(--toki-brand);font-weight:800}.toki-ep-read{color:var(--toki-green);font-weight:800}.toki-date-sub{color:var(--toki-text-muted);font-variant-numeric:tabular-nums;font-size:11px}.toki-card-del-btn{width:32px;height:32px;color:var(--toki-text-muted);cursor:pointer;background:0 0;border:1px solid #0000;border-radius:8px;flex-shrink:0;padding:0;transition:background-color .15s,color .15s,border-color .15s}@media (hover:hover){.toki-card-del-btn:hover{background:var(--toki-brand-soft);border-color:var(--toki-brand-border);color:var(--toki-brand)}}.toki-actions{align-items:center;gap:8px;width:100%;display:flex}.toki-btn{text-align:center;cursor:pointer;white-space:nowrap;border:1px solid #0000;border-radius:9px;justify-content:center;align-items:center;gap:6px;min-width:0;height:38px;padding:0 14px;font-size:13px;font-weight:700;line-height:1;text-decoration:none;transition:background-color .16s,border-color .16s,color .16s,filter .16s,transform .12s;display:inline-flex}.toki-btn .btn-label{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.toki-btn-secondary{background:var(--toki-bg-muted-btn);border-color:var(--toki-border);color:var(--toki-text);flex:1}@media (hover:hover){.toki-btn-secondary:hover{background:var(--toki-bg-muted-btn-hover);border-color:var(--toki-border-strong)}}.toki-btn-primary{background:var(--toki-brand);color:#fff;flex:1.25;box-shadow:0 2px 8px #e6394638}@media (hover:hover){.toki-btn-primary:hover{background:var(--toki-brand-hover);color:#fff}}.toki-btn-start{background:var(--toki-blue);color:#fff;flex:1;box-shadow:0 2px 8px #2563eb33}@media (hover:hover){.toki-btn-start:hover{background:var(--toki-blue-hover);color:#fff}}.toki-btn-done{background:var(--toki-done-bg);color:var(--toki-done-text);cursor:default;flex:1}.toki-empty-box{text-align:center;background:var(--toki-bg);border:1px dashed var(--toki-border-dashed);border-radius:14px;flex-direction:column;align-items:center;gap:10px;padding:68px 20px;display:flex}.toki-empty-icon{background:var(--toki-bg-sub);width:52px;height:52px;color:var(--toki-text-muted);border-radius:14px;justify-content:center;align-items:center;display:flex}.toki-empty-title{color:var(--toki-text);font-size:16px;font-weight:800}.toki-empty-sub{color:var(--toki-text-muted);font-size:13px}.toki-toast-container{bottom:calc(22px + env(safe-area-inset-bottom,0px));z-index:2147483646;pointer-events:none;flex-direction:column-reverse;align-items:center;gap:8px;max-width:92vw;display:flex;position:fixed;left:50%;transform:translate(-50%)}.toki-toast{color:#fff;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);text-align:center;background:#181c24f0;border:1px solid #ffffff1a;border-radius:999px;max-width:90vw;padding:11px 20px;font-size:13.5px;font-weight:700;line-height:1.3;transition:opacity .2s,transform .2s;animation:.22s ease-out toastFadeIn;box-shadow:0 8px 24px #0000003d}.toki-toast.success{background:#10b981f2}.toki-toast.error{background:#e63946f2}.toki-toast.hiding{opacity:0;transform:translateY(10px)}.toki-modal-backdrop,.toki-sync-modal-bg{z-index:2147483645;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);background:#0f121a94;justify-content:center;align-items:center;padding:16px;animation:.18s ease-out modalFadeIn;display:flex;position:fixed;inset:0}.toki-sync-modal-bg{z-index:2147483644}.toki-modal{background:var(--toki-modal-bg);border:1px solid var(--toki-border);text-align:center;border-radius:16px;width:340px;max-width:100%;padding:22px;animation:.22s ease-out forwards modalSlideIn;box-shadow:0 20px 45px #00000047}.toki-modal-title{color:var(--toki-text);margin-bottom:8px;font-size:17px;font-weight:800}.toki-modal-desc{color:var(--toki-text-sub);white-space:pre-line;margin-bottom:18px;font-size:13.5px;line-height:1.55}.toki-modal-btns{justify-content:center;gap:8px;display:flex}.toki-modal-btns.is-column{flex-direction:column}.toki-modal-btn{cursor:pointer;border:none;border-radius:10px;flex:1;gap:6px;height:42px;min-height:42px;padding:0 14px;font-size:13.5px;font-weight:700}.toki-modal-btns.is-column .toki-modal-btn{flex:none;width:100%;height:44px;min-height:44px}.toki-modal-btn.cancel{background:var(--toki-modal-cancel);color:var(--toki-text)}.toki-modal-btn.confirm{background:var(--toki-brand);color:#fff}.toki-modal-btn.primary{background:var(--toki-blue);color:#fff}.toki-recovery-modal{background:var(--toki-modal-bg);border:1px solid var(--toki-border);text-align:left;border-radius:16px;width:440px;max-width:100%;max-height:min(85dvh,100% - 24px);padding:22px;animation:.22s ease-out forwards modalSlideIn;overflow-y:auto;box-shadow:0 20px 45px #00000047}.toki-modal-head-row{justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;display:flex}.toki-icon-close-btn{background:var(--toki-bg-sub);width:32px;height:32px;color:var(--toki-text-sub);cursor:pointer;border:1px solid #0000;border-radius:8px;flex-shrink:0;padding:0}@media (hover:hover){.toki-icon-close-btn:hover{background:var(--toki-bg-muted-btn-hover);color:var(--toki-text)}}.toki-recovery-modal .toki-spinner{border:3.5px solid var(--toki-border);border-top-color:var(--toki-brand);border-radius:50%;width:36px;height:36px;margin:22px auto;animation:.9s linear infinite toki-spin}.toki-recovery-item{border:1px solid var(--toki-border);cursor:pointer;background:var(--toki-bg-sub);border-radius:10px;align-items:center;gap:12px;margin-bottom:8px;padding:11px;transition:border-color .16s,background-color .16s,transform .16s;display:flex}@media (hover:hover){.toki-recovery-item:hover{border-color:var(--toki-brand);background:var(--toki-brand-soft);transform:translateY(-1px)}}.toki-sync-modal-box{background:var(--toki-modal-bg);border:1px solid var(--toki-border);text-align:left;border-radius:18px;flex-direction:column;width:544px;max-width:100%;max-height:min(88dvh,100% - 24px);padding:18px 22px;animation:.22s ease-out forwards modalSlideIn;display:flex;position:relative;overflow:hidden;box-shadow:0 20px 50px #00000052}.toki-sync-modal-head{border-bottom:1px solid var(--toki-border);flex-shrink:0;padding-bottom:10px}.toki-sync-modal-body{overscroll-behavior:contain;flex:auto;min-height:0;padding:12px 0 4px;overflow-y:auto}.toki-sheet-handle{display:none}.toki-sync-title{color:var(--toki-text);justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;font-size:17.5px;font-weight:800;display:flex}.toki-sync-title-left{align-items:center;gap:8px;min-width:0;display:flex}.toki-sync-title-right{flex-shrink:0;align-items:center;gap:6px;display:flex}.toki-sec-banner{background:var(--toki-bg-sub);border:1px solid var(--toki-border);color:var(--toki-text-sub);border-radius:10px;margin-bottom:12px;padding:10px 12px;font-size:12px;line-height:1.5}.toki-sec-banner.active{background:var(--toki-amber-soft);color:var(--toki-amber);border-color:#d9770673;font-weight:600}.toki-sync-section{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:12px;margin-bottom:12px;padding:14px;transition:opacity .2s}.toki-sync-section-header{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;display:flex}.toki-sync-section-title{color:var(--toki-text);align-items:center;gap:6px;font-size:13.5px;font-weight:800;display:inline-flex}.toki-sync-section-sub{color:var(--toki-text-muted);font-size:11px;font-weight:600}.toki-sync-input{border:1px solid var(--toki-border-strong);background:var(--toki-bg-input);width:100%;height:38px;min-height:38px;color:var(--toki-text);border-radius:8px;flex-shrink:0;padding:0 12px;font-size:13px;line-height:normal}.toki-sync-btn{cursor:pointer;background:var(--toki-bg);height:38px;color:var(--toki-text);border:1px solid var(--toki-border-strong);white-space:nowrap;border-radius:8px;gap:6px;padding:0 12px;font-size:12.5px;font-weight:700;transition:all .15s}.toki-sync-btn.primary{background:var(--toki-blue);color:#fff;border-color:var(--toki-blue)}.toki-sync-btn.success{background:var(--toki-green);color:#fff;border-color:var(--toki-green)}.toki-sync-btn.cancel{background:var(--toki-modal-cancel);color:var(--toki-text);border-color:var(--toki-border)}@media (hover:hover){.toki-sync-btn:hover:not(:disabled){filter:brightness(.96)}}.toki-sync-btn:disabled{opacity:.5;cursor:not-allowed}.status-toggle{background:var(--toki-bg-muted-btn);height:28px;color:var(--toki-text-sub);border:1px solid var(--toki-border-strong);cursor:pointer;white-space:nowrap;border-radius:999px;padding:0 11px;font-size:11.5px;font-weight:700}.status-toggle.on{background:var(--toki-green-soft);color:var(--toki-green);border-color:#10b98166}.toki-transfer-field{margin-bottom:8px}.toki-transfer-label-row{justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;display:flex}.toki-transfer-label{color:var(--toki-text);font-size:12px;font-weight:700}.toki-transfer-hint{color:var(--toki-text-sub);margin-top:6px;font-size:11.5px;line-height:1.45}.toki-transfer-textarea{border:1px solid var(--toki-border-strong);background:var(--toki-bg-input);width:100%;height:86px;color:var(--toki-text);resize:vertical;word-break:break-all;border-radius:8px;padding:10px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}.toki-transfer-textarea:focus{border-color:var(--toki-blue);outline:none}.toki-transfer-stats{color:var(--toki-green);background:var(--toki-green-soft);border:1px solid #10b9814d;border-radius:8px;margin-bottom:10px;padding:8px 10px;font-size:12px}.toki-transfer-btn-row{gap:8px;margin-top:6px;display:flex}.toki-transfer-btn-row .btn-merge{flex:1.4}.toki-transfer-btn-row .btn-sub{flex:.85}.toki-transfer-check{color:var(--toki-text-sub);cursor:pointer;-webkit-user-select:none;user-select:none;align-items:center;gap:7px;margin:4px 0 6px;font-size:12px;font-weight:600;display:inline-flex}.toki-mini-btn{border:1px solid var(--toki-border-strong);background:var(--toki-bg);height:28px;color:var(--toki-text-sub);cursor:pointer;border-radius:6px;gap:5px;padding:0 10px;font-size:11.5px;font-weight:700}@media (hover:hover){.toki-mini-btn:hover{border-color:var(--toki-blue);color:var(--toki-blue)}}.toki-export-controls,.toki-gist-controls{align-items:center;gap:8px;display:flex}.toki-export-select{appearance:none;background-image:var(--toki-select-chevron);background-position:right 11px center;background-repeat:no-repeat;flex:1;min-width:0;padding-right:32px;font-weight:600}.toki-export-btn-group,.toki-gist-action-group{flex-shrink:0;gap:6px;display:flex}.toki-gist-controls{margin-bottom:8px}.toki-gist-controls .toki-token-field{flex:1;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}.toki-gist-controls .toki-token-field:placeholder-shown{font-family:inherit}.toki-sync-footer{border-top:1px solid var(--toki-border);flex-shrink:0;justify-content:space-between;align-items:center;gap:10px;padding-top:10px;display:flex}.toki-sync-footer .toki-close-btn{padding:0 22px}.toki-mobile button,.toki-mobile .toki-btn,.toki-mobile select{-webkit-tap-highlight-color:transparent;touch-action:manipulation}@media (hover:none){.toki-mobile .toki-btn:active,.toki-mobile .toki-ctrl-btn:active,.toki-mobile .toki-stat-chip:active,.toki-mobile .toki-util-btn:active{opacity:.85;transform:scale(.97)}}.toki-mobile .toki-top-bar{flex-direction:column;align-items:stretch;gap:8px;margin-bottom:10px}.toki-mobile .toki-category-tabs{width:100%;display:flex}.toki-mobile .toki-tab-btn{flex:1;gap:4px;height:42px;padding:0 6px;font-size:13.5px}.toki-mobile .toki-tab-icon{display:none}.toki-mobile .toki-utility-group{grid-template-columns:1fr 1.15fr;gap:8px;width:100%;display:grid}.toki-mobile .toki-util-btn,.toki-mobile .toki-scan-split{width:100%;height:42px}.toki-mobile .toki-scan-btn{flex:1}.toki-mobile .toki-scan-force-btn{width:40px}.toki-mobile .toki-toolbar-card{border-radius:12px;gap:8px;margin-bottom:12px;padding:10px 12px}.toki-mobile .toki-search-wrap{border-radius:9px;width:100%;height:40px}.toki-mobile .toki-search-input{font-size:14px}.toki-mobile .toki-stat-chips{-webkit-overflow-scrolling:touch;scrollbar-width:none;flex-wrap:nowrap;margin:0 -4px;padding:0 4px 2px;overflow-x:auto}.toki-mobile .toki-stat-chips::-webkit-scrollbar{display:none}.toki-mobile .toki-stat-chip{flex-shrink:0;height:36px;padding:0 12px;font-size:12.5px}.toki-mobile .toki-mobile-controls-grid{flex-direction:column;gap:7px;width:100%;display:flex}.toki-mobile .toki-mobile-ctrl-row{align-items:center;gap:6px;width:100%;display:flex}.toki-mobile .toki-sort-native{border:1px solid var(--toki-border);background-color:var(--toki-bg-sub);background-image:var(--toki-select-chevron);appearance:none;min-width:0;height:38px;min-height:38px;color:var(--toki-text);background-position:right 10px center;background-repeat:no-repeat;border-radius:8px;flex:1.25;padding:0 30px 0 10px;font-size:12.5px;font-weight:700}.toki-mobile .toki-mobile-ctrl-row .toki-ctrl-btn{height:38px}.toki-mobile .toki-mobile-genre-btn{flex:1;justify-content:space-between;min-width:0}.toki-mobile .toki-mobile-pin-row{flex-wrap:wrap;align-items:center;gap:6px;width:100%;display:flex}.toki-mobile .toki-mobile-pin-row .toki-ctrl-btn{flex:1;height:36px;padding:0 8px;font-size:12px}.toki-mobile .toki-card{border-radius:13px;gap:10px;padding:12px}.toki-mobile .toki-thumb{width:72px;height:96px}.toki-mobile .toki-title{font-size:15px}.toki-mobile .toki-card-del-btn{background:var(--toki-bg-sub);width:34px;height:34px}.toki-mobile .toki-card.has-up .toki-card-del-btn{background:var(--toki-up-del-bg)}.toki-mobile .toki-actions{gap:8px}.toki-mobile .toki-actions .toki-btn{border-radius:10px;height:44px;font-size:13px}.toki-genre-sheet-backdrop{z-index:2147483644;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);background:#0f121a94;justify-content:center;align-items:flex-end;animation:.16s ease-out modalFadeIn;display:flex;position:fixed;inset:0}.toki-genre-sheet{background:var(--toki-modal-bg);width:100%;max-height:min(84dvh,100% - 16px);padding:12px 16px calc(16px + env(safe-area-inset-bottom,0px));overscroll-behavior:contain;border-radius:20px 20px 0 0;flex-direction:column;gap:12px;animation:.22s cubic-bezier(.22,1,.36,1) forwards sheetSlideUp;display:flex}.toki-genre-sheet-grid{flex:auto;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;min-height:0;padding:2px 0;display:grid;overflow-y:auto}.toki-genre-sheet-grid .toki-genre-item{border-radius:9px;height:40px;font-size:13px}.toki-mobile .toki-modal{width:340px;max-width:100%;padding:22px 18px}.toki-mobile .toki-modal-btn{height:46px;min-height:46px;font-size:14px}.toki-mobile .toki-modal-btns.is-column .toki-modal-btn{flex:none;width:100%;height:48px;min-height:48px}.toki-mobile .toki-sync-modal-bg{align-items:flex-end;padding:0}.toki-mobile .toki-sync-modal-box{width:100%;max-width:100%;max-height:min(86dvh,100% - 16px);padding:10px 16px calc(16px + env(safe-area-inset-bottom,0px));border-bottom:none;border-radius:20px 20px 0 0;animation:.24s cubic-bezier(.22,1,.36,1) forwards sheetSlideUp}.toki-mobile .toki-sync-title{font-size:16.5px}.toki-mobile .toki-sheet-handle{background:var(--toki-border-strong);border-radius:999px;flex-shrink:0;width:40px;height:4px;margin:0 auto 10px;display:block}.toki-mobile .toki-export-controls,.toki-mobile .toki-gist-controls{flex-direction:column;align-items:stretch}.toki-mobile .toki-sync-input,.toki-mobile .toki-export-select,.toki-mobile .toki-gist-controls .toki-token-field{border-radius:10px;flex:none;width:100%;height:44px;min-height:44px;font-size:13.5px}.toki-mobile .toki-export-btn-group{grid-template-columns:1.3fr 1fr;gap:8px;display:grid}.toki-mobile .toki-gist-action-group{grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;display:grid}.toki-mobile .toki-sync-btn{height:44px;font-size:13px}.toki-mobile .toki-transfer-btn-row{grid-template-columns:1fr 1fr;gap:8px;display:grid}.toki-mobile .toki-transfer-btn-row .btn-merge{grid-column:1/-1;height:46px}.toki-mobile .toki-sync-footer{grid-template-columns:1.35fr 1fr;gap:8px;display:grid}.toki-mobile .toki-sync-footer .toki-ctrl-btn,.toki-mobile .toki-sync-footer .toki-close-btn{width:100%;height:44px}";
	var f = Symbol.for("pv");
	var o = 0;
	Array.isArray;
	function a(t, e, n, u, a, i) {
		e || (e = {});
		var c, l, p = e;
		if ("ref" in p && "function" != typeof t) for (l in p = {}, e) "ref" == l ? c = e[l] : p[l] = e[l];
		var s = {
			type: t,
			props: p,
			key: n,
			ref: c,
			__k: null,
			__: null,
			__b: 0,
			__e: null,
			__c: null,
			constructor: f,
			__v: --o,
			__i: -1,
			__u: 0
		};
		return (a || i) && (s.__source = a, s.__self = i), n$1.vnode && n$1.vnode(s), s;
	}
	var themeObserverBound = false;
	function detectHostTheme() {
		if (typeof document === "undefined") return "light";
		if (document.documentElement.getAttribute("data-theme") === "dark") return "dark";
		if (document.documentElement.classList.contains("dark") || document.body?.classList.contains("dark")) return "dark";
		return "light";
	}
	function initHostThemeObserver() {
		if (themeObserverBound || typeof document === "undefined") return;
		themeObserverBound = true;
		themeSignal.value = detectHostTheme();
		compactViewportSignal.value = detectCompactViewport();
		new MutationObserver(() => {
			const next = detectHostTheme();
			if (themeSignal.value !== next) themeSignal.value = next;
		}).observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["data-theme", "class"]
		});
		if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
			const mq = window.matchMedia("(max-width: 768px)");
			const syncViewport = () => {
				const nextCompact = detectCompactViewport();
				if (compactViewportSignal.value !== nextCompact) compactViewportSignal.value = nextCompact;
			};
			if (typeof mq.addEventListener === "function") mq.addEventListener("change", syncViewport);
			window.addEventListener("resize", syncViewport, { passive: true });
		}
	}
	function ShadowShell(props) {
		const theme = themeSignal.value;
		return a("div", {
			className: `toki-shadow-root ${compactViewportSignal.value ? "toki-mobile" : "toki-pc"}`,
			"data-theme": theme,
			children: [a("style", { children: marker_default }), props.children]
		});
	}
	function mountIntoShadowHost(hostElement, vnode) {
		const shadow = hostElement.shadowRoot ?? hostElement.attachShadow({ mode: "open" });
		Q(a(ShadowShell, { children: vnode }), shadow);
		return shadow;
	}
	function IconSearch({ size = 15, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("circle", {
				cx: "11",
				cy: "11",
				r: "8"
			}), a("path", { d: "m21 21-4.3-4.3" })]
		});
	}
	function IconX({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.4",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("path", { d: "M18 6 6 18" }), a("path", { d: "m6 6 12 12" })]
		});
	}
	function IconCheck({ size = 13, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.6",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: a("path", { d: "M20 6 9 17l-5-5" })
		});
	}
	function IconChevronDown({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.3",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: a("path", { d: "m6 9 6 6 6-6" })
		});
	}
	function IconRefresh({ size = 15, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [
				a("path", { d: "M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" }),
				a("path", { d: "M3 3v5h5" }),
				a("path", { d: "M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" }),
				a("path", { d: "M16 16h5v5" })
			]
		});
	}
	function IconZap({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "currentColor",
			stroke: "currentColor",
			strokeWidth: "1.6",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: a("polygon", { points: "13 2 3 14 12 14 11 22 21 10 12 10 13 2" })
		});
	}
	function IconCloud({ size = 15, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: a("path", { d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" })
		});
	}
	function IconShield({ size = 15, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("path", { d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" }), a("path", { d: "m9 12 2 2 4-4" })]
		});
	}
	function IconRotateCcw({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("path", { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" }), a("path", { d: "M3 3v5h5" })]
		});
	}
	function IconArrowDown({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.3",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("path", { d: "M12 5v14" }), a("path", { d: "m19 12-7 7-7-7" })]
		});
	}
	function IconArrowUp({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.3",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("path", { d: "M12 19V5" }), a("path", { d: "m5 12 7-7 7 7" })]
		});
	}
	function IconPin({ size = 13, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("path", { d: "M12 17v5" }), a("path", { d: "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" })]
		});
	}
	function IconTrash({ size = 15, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [
				a("path", { d: "M3 6h18" }),
				a("path", { d: "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" }),
				a("path", { d: "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" })
			]
		});
	}
	function IconPlay({ size = 13, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "currentColor",
			stroke: "currentColor",
			strokeWidth: "1.5",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: a("polygon", { points: "6 4 20 12 6 20 6 4" })
		});
	}
	function IconGrid({ size = 15, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [
				a("rect", {
					width: "7",
					height: "7",
					x: "3",
					y: "3",
					rx: "1.5"
				}),
				a("rect", {
					width: "7",
					height: "7",
					x: "14",
					y: "3",
					rx: "1.5"
				}),
				a("rect", {
					width: "7",
					height: "7",
					x: "14",
					y: "14",
					rx: "1.5"
				}),
				a("rect", {
					width: "7",
					height: "7",
					x: "3",
					y: "14",
					rx: "1.5"
				})
			]
		});
	}
	function IconList({ size = 15, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [
				a("path", { d: "M8 6h13" }),
				a("path", { d: "M8 12h13" }),
				a("path", { d: "M8 18h13" }),
				a("path", { d: "M3 6h.01" }),
				a("path", { d: "M3 12h.01" }),
				a("path", { d: "M3 18h.01" })
			]
		});
	}
	function IconBookOpen({ size = 15, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("path", { d: "M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" }), a("path", { d: "M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" })]
		});
	}
	function IconFeather({ size = 15, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [
				a("path", { d: "M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1z" }),
				a("path", { d: "M16 8 2 22" }),
				a("path", { d: "M17.5 15H9" })
			]
		});
	}
	function IconFilter({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: a("polygon", { points: "22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" })
		});
	}
	function IconCopy({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("rect", {
				width: "14",
				height: "14",
				x: "8",
				y: "8",
				rx: "2",
				ry: "2"
			}), a("path", { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" })]
		});
	}
	function IconDownload({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [
				a("path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }),
				a("polyline", { points: "7 10 12 15 17 10" }),
				a("line", {
					x1: "12",
					x2: "12",
					y1: "15",
					y2: "3"
				})
			]
		});
	}
	function IconUpload({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [
				a("path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }),
				a("polyline", { points: "17 8 12 3 7 8" }),
				a("line", {
					x1: "12",
					x2: "12",
					y1: "3",
					y2: "15"
				})
			]
		});
	}
	function IconFolder({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: a("path", { d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" })
		});
	}
	function IconBell({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("path", { d: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" }), a("path", { d: "M10.3 21a1.94 1.94 0 0 0 3.4 0" })]
		});
	}
	function IconLink({ size = 14, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("path", { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" }), a("path", { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" })]
		});
	}
	function IconLock({ size = 13, className }) {
		return a("svg", {
			className,
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2.1",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			children: [a("rect", {
				width: "18",
				height: "11",
				x: "3",
				y: "11",
				rx: "2",
				ry: "2"
			}), a("path", { d: "M7 11V7a5 5 0 0 1 10 0v4" })]
		});
	}
	function formatCountdown(ms) {
		const totalSecs = Math.max(0, Math.floor(ms / 1e3));
		const hrs = Math.floor(totalSecs / 3600);
		const mins = Math.floor(totalSecs % 3600 / 60);
		const secs = totalSecs % 60;
		const pad = (n) => n.toString().padStart(2, "0");
		return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
	}
	function resolveGistErrorMessage(err) {
		const errObj = err && typeof err === "object" ? err : {};
		if (errObj.status === 401) return "인증 실패: 유효하지 않거나 만료된 GitHub 토큰입니다.";
		if (errObj.status === 403) return TokiGist.isRateLimited() ? "GitHub API 호출 한도가 일시 소진되었습니다. 잠시 후 다시 시도하세요." : "권한 거부(403): 토큰에 gist 권한(Scope)이 체크되어 있는지 확인하세요.";
		if (errObj.status === 429) return "요청이 너무 많습니다(429). 잠시 후 다시 시도하세요.";
		return `연결 오류: ${errObj.message || "토큰 권한 또는 네트워크 상태를 확인하세요."}`;
	}
	async function copyTextToClipboard(text) {
		if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {}
		if (typeof GM_setClipboard === "function") try {
			GM_setClipboard(text, "text");
			return true;
		} catch {}
		if (typeof document !== "undefined" && document.body) {
			const ta = document.createElement("textarea");
			ta.value = text;
			ta.setAttribute("readonly", "");
			ta.style.position = "fixed";
			ta.style.top = "-9999px";
			ta.style.left = "-9999px";
			ta.style.opacity = "0";
			document.body.appendChild(ta);
			try {
				ta.focus();
				ta.select();
				ta.setSelectionRange(0, text.length);
				return document.execCommand("copy");
			} catch {
				return false;
			} finally {
				ta.remove();
			}
		}
		return false;
	}
	function GistRateLimitCard(props) {
		props.revision;
		const [nowTick, setNowTick] = d$2(() => TokiGist.getNow());
		const wasRateLimitedRef = T(TokiGist.isRateLimited());
		const onRecoveredRef = T(props.onRecovered);
		onRecoveredRef.current = props.onRecovered;
		const rate = TokiGist.getRateLimit();
		const isRateLimited = TokiGist.isRateLimited();
		const isFallback = TokiGist.isFallbackMode();
		const needsTick = props.isSync && props.hasToken && (rate.reset > nowTick || isFallback);
		A$1(() => {
			setNowTick(TokiGist.getNow());
			wasRateLimitedRef.current = TokiGist.isRateLimited();
		}, [
			props.isSync,
			props.hasToken,
			props.revision
		]);
		A$1(() => {
			if (!needsTick) return;
			const timer = setInterval(() => {
				setNowTick(TokiGist.getNow());
				const nowLimited = TokiGist.isRateLimited();
				const crossedReset = wasRateLimitedRef.current && !nowLimited;
				wasRateLimitedRef.current = nowLimited;
				if (TokiGist.isFallbackMode() && !nowLimited && TokiGist.getMode()) TokiGist.checkAndRecoverSync({ ignoreBackoff: crossedReset }).then((recovered) => {
					if (recovered) onRecoveredRef.current();
				});
			}, 1e3);
			return () => clearInterval(timer);
		}, [needsTick]);
		if (!(props.isSync && props.hasToken && rate.remaining !== -1)) return null;
		return a("div", {
			style: {
				padding: "9px 12px",
				background: "var(--toki-bg)",
				border: "1px solid var(--toki-border)",
				borderLeft: isRateLimited ? "3.5px solid var(--toki-brand)" : "3.5px solid var(--toki-blue)",
				borderRadius: "8px",
				fontSize: "11.5px"
			},
			children: a("div", {
				style: {
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					gap: "12px",
					flexWrap: "wrap"
				},
				children: [a("div", {
					style: {
						fontWeight: 700,
						color: "var(--toki-text-sub)"
					},
					children: [
						"API 잔여 한도:",
						" ",
						a("span", {
							style: {
								color: "var(--toki-text)",
								fontWeight: 800
							},
							children: [
								rate.remaining.toLocaleString(),
								" / ",
								rate.limit.toLocaleString()
							]
						})
					]
				}), a("div", {
					style: {
						fontWeight: 700,
						color: "var(--toki-text-sub)"
					},
					children: [
						"상태:",
						" ",
						isRateLimited ? a($, { children: [
							a("span", {
								style: {
									color: "var(--toki-brand)",
									fontWeight: 800
								},
								children: ["~ ", formatCountdown(rate.reset - nowTick)]
							}),
							" ",
							"(한도 초과 대기)"
						] }) : rate.reset > nowTick ? a($, { children: [
							a("span", {
								style: {
									color: "var(--toki-green)",
									fontWeight: 800
								},
								children: "정상"
							}),
							" (리셋 ~",
							" ",
							formatCountdown(rate.reset - nowTick),
							")"
						] }) : a("span", {
							style: {
								color: "var(--toki-green)",
								fontWeight: 800
							},
							children: "충전 완료"
						})
					]
				})]
			})
		});
	}
	function SyncCenterModal() {
		if (!syncModalOpenSignal.value) return null;
		return a(SyncCenterModalBody, { onClose: () => syncModalOpenSignal.value = false });
	}
	function SyncCenterModalBody(props) {
		const rev = storeRevisionSignal.value;
		const isCompact = compactViewportSignal.value;
		const isSecMode = securityModeSignal.value;
		const isSync = syncEnabledSignal.value;
		const [scope, setScope] = d$2("delta_auto");
		const [syncText, setSyncText] = d$2("");
		const [exportStats, setExportStats] = d$2(null);
		const [autoPushAfterImport, setAutoPushAfterImport] = d$2(true);
		const [tokenInput, setTokenInput] = d$2("");
		const [isConnecting, setIsConnecting] = d$2(false);
		const [isGenerating, setIsGenerating] = d$2(false);
		const [isImporting, setIsImporting] = d$2(false);
		const [isPulling, setIsPulling] = d$2(false);
		const [isPushing, setIsPushing] = d$2(false);
		const [rateRevision, setRateRevision] = d$2(0);
		const [autoNotice, setAutoNotice] = d$2(() => TokiPreferences.getAutoScanNotice());
		const scopeSelectRef = T(null);
		const textareaRef = T(null);
		const tokenInputRef = T(null);
		const mountedRef = T(true);
		const backdropPointerDownRef = T(false);
		A$1(() => {
			mountedRef.current = true;
			return () => {
				mountedRef.current = false;
			};
		}, []);
		const stopHostKeys = (e) => {
			if (e.key === "Escape") return;
			e.stopPropagation();
		};
		const anchorTs = getLastSyncAnchorTimestamp();
		const anchorText = anchorTs > 0 ? formatDateTime(anchorTs) : "기록 없음 (전체 내보내기 자동 전환)";
		const { isDelta, sinceTimestamp, workCount, deletedCount } = w$2(() => getSyncScopePreview(scope), [
			scope,
			rev,
			anchorTs
		]);
		const hasToken = TokiGist.hasToken();
		const isRateLimited = TokiGist.isRateLimited();
		const isGistBusy = isConnecting || isPulling || isPushing;
		const tokenPlaceholder = hasToken ? isCompact ? `저장됨 (${TokiGist.getMaskedToken()}) · 변경 시 입력` : `토큰 저장됨 (${TokiGist.getMaskedToken()}) · 변경 시 입력` : "GitHub Access Token (ghp_...)";
		const connectBtnLabel = isConnecting ? "연결 확인 중..." : isCompact ? "토큰 검증 및 Gist 동기화 연결" : "토큰 연결";
		const handleSyncRecovered = () => {
			if (!mountedRef.current) return;
			syncSignalsFromStorage();
			setRateRevision((n) => n + 1);
		};
		const handleGenerateCode = async () => {
			if (isGenerating) return;
			const currentPreview = getSyncScopePreview(scope);
			if (currentPreview.workCount === 0 && currentPreview.deletedCount === 0) {
				if (currentPreview.isDelta) {
					showToast("선택한 범위에 변경된 항목이 없습니다. 전체 백업이 필요하면 범위를 '전체 북마크 데이터 (Full)'로 변경하세요.");
					scopeSelectRef.current?.focus();
				} else showToast("내보낼 북마크나 삭제 기록이 없습니다.");
				return;
			}
			setIsGenerating(true);
			try {
				const res = await exportSyncText(scope);
				if (!mountedRef.current) return;
				setSyncText(res.code);
				setExportStats(res);
				syncSignalsFromStorage();
				requestAnimationFrame(() => {
					textareaRef.current?.focus();
					textareaRef.current?.select();
				});
				showToast(await copyTextToClipboard(res.code) ? `압축 텍스트 코드(${res.compressedLength.toLocaleString()}자)가 클립보드에 복사되었습니다.` : "압축 코드가 생성되었습니다. 텍스트를 직접 복사해 전달하세요.", "success");
			} catch (err) {
				showToast(`코드 생성 실패: ${err instanceof Error ? err.message : "오류"}`, "error");
			} finally {
				if (mountedRef.current) setIsGenerating(false);
			}
		};
		const handlePasteClipboard = async () => {
			if (!navigator.clipboard?.readText) {
				showToast("브라우저 권한상 자동 붙여넣기가 지원되지 않습니다. 직접 붙여넣어 주세요.", "error");
				textareaRef.current?.focus();
				return;
			}
			try {
				const clipText = await navigator.clipboard.readText();
				if (!mountedRef.current) return;
				if (!clipText.trim()) {
					showToast("클립보드가 비어 있습니다.", "error");
					return;
				}
				setSyncText(clipText.trim());
				setExportStats(null);
				showToast("클립보드에서 코드를 붙여넣었습니다.", "success");
			} catch {
				showToast("클립보드 읽기 권한이 거부되었습니다. 직접 붙여넣어 주세요.", "error");
				textareaRef.current?.focus();
			}
		};
		const handleImportCode = async (mode) => {
			if (isImporting) return;
			const raw = syncText.trim();
			if (!raw) {
				showToast("복원할 압축 코드(TM1:...) 또는 JSON 텍스트를 먼저 입력창에 붙여넣으세요.", "error");
				textareaRef.current?.focus();
				return;
			}
			if (mode === "overwrite") {
				if (!await showConfirm("덮어쓰기 확인", "전체 데이터 코드는 기존 북마크를 덮어쓰며, 변경분(Delta) 코드는 충돌 항목을 가져온 코드 기준으로 강제 덮어씁니다. 계속하시겠습니까?") || !mountedRef.current) return;
			}
			setIsImporting(true);
			try {
				const res = await importSyncText(raw, mode);
				if (mountedRef.current) setExportStats(null);
				syncSignalsFromStorage();
				if (autoPushAfterImport && TokiGist.getMode() && !TokiGist.isSecurityMode()) TokiGist.push(true, { skipPrePull: mode === "overwrite" && !res.isDelta }).then(() => {
					if (mountedRef.current) {
						syncSignalsFromStorage();
						setRateRevision((n) => n + 1);
					}
				});
				const deltaTag = res.isDelta ? "변경분 " : "";
				const delTag = res.deletedAppliedCount > 0 ? `, 삭제 ${res.deletedAppliedCount}건 반영` : "";
				showToast(mode === "smart_merge" ? `${deltaTag}스마트 병합 완료! (작품 ${res.importedWorkCount}건 병합${delTag} / 총 ${res.totalWorkCount}개)` : `${deltaTag}덮어쓰기 복원 완료! (총 ${res.totalWorkCount}개 작품)`, "success");
			} catch (err) {
				showToast(`코드 복원 실패: ${err instanceof Error ? err.message : "데이터 형식을 확인하세요."}`, "error");
			} finally {
				if (mountedRef.current) setIsImporting(false);
			}
		};
		const handleSecurityToggle = () => {
			const next = !isSecMode;
			TokiGist.setSecurityMode(next);
			syncSignalsFromStorage();
			showToast(next ? "보안 시설 모드가 활성화되었습니다. 모든 외부 Gist API 통신이 차단됩니다." : "보안 시설 모드가 해제되었습니다.", "success");
		};
		const handleAutoNoticeToggle = () => {
			const next = !autoNotice;
			setAutoNotice(next);
			TokiPreferences.setAutoScanNotice(next);
			showToast(next ? "자동 스캔 알림이 활성화되었습니다." : "자동 스캔 알림이 비활성화되었습니다.", "success");
		};
		const applyInitialSync = async (opts) => {
			TokiGist.setCredentials(opts.token, opts.gistId);
			TokiGist.enable();
			if (!await TokiGist.pull({
				forceOverwrite: opts.mode === "overwrite",
				waitLock: true,
				ignoreETag: true
			})) {
				const err = TokiGist.getLastError();
				TokiGist.disable();
				if (mountedRef.current) setIsConnecting(false);
				syncSignalsFromStorage();
				showToast(err ? resolveGistErrorMessage(err) : "초기 동기화 실패: 네트워크 또는 토큰 권한을 확인하세요.", "error");
				return;
			}
			if (opts.mode === "merge" || opts.mode === "fresh" && !TokiGist.didLastPullCreateGist()) await TokiGist.push(true, { quiet: true });
			if (mountedRef.current) {
				setTokenInput("");
				setIsConnecting(false);
				setRateRevision((n) => n + 1);
			}
			TokiStorage.setItem(DIRTY_KEY, "0");
			syncSignalsFromStorage();
			showToast({
				merge: "웹 동기화 연결 성공 (데이터 병합 완료)!",
				overwrite: "웹 동기화 연결 성공 (로컬 데이터 덮어쓰기 완료)!",
				fresh: "웹 동기화 연결 성공!"
			}[opts.mode], "success");
		};
		const handleToggleOrConnect = async () => {
			if (isSecMode || isConnecting) return;
			if (TokiGist.getMode()) {
				if (await showConfirm("동기화 해제", "연결을 해제하시겠습니까? 저장된 토큰 정보가 제거됩니다.")) {
					TokiGist.disable();
					if (mountedRef.current) {
						setTokenInput("");
						setRateRevision((n) => n + 1);
					}
					syncSignalsFromStorage();
					showToast("동기화 비활성화됨");
				}
				return;
			}
			const effectiveToken = TokiGist.sanitizeToken(tokenInput) || TokiGist.getToken();
			if (!effectiveToken) {
				showToast("GitHub Access Token(ghp_...)을 먼저 입력하세요.", "error");
				tokenInputRef.current?.focus();
				return;
			}
			const prevSnapshot = TokiGist.snapshotCredentials();
			setIsConnecting(true);
			TokiGist.setCredentials(effectiveToken, void 0);
			try {
				const { gistId, remoteBookmarkCount } = await TokiGist.inspectRemoteGist();
				if (!mountedRef.current) {
					TokiGist.restoreCredentials(prevSnapshot);
					return;
				}
				if (gistId && remoteBookmarkCount > 0) {
					const modeChoice = await showImportDialog();
					if (!mountedRef.current) {
						TokiGist.restoreCredentials(prevSnapshot);
						return;
					}
					if (modeChoice === "merge" || modeChoice === "overwrite") await applyInitialSync({
						token: effectiveToken,
						gistId,
						mode: modeChoice
					});
					else {
						TokiGist.restoreCredentials(prevSnapshot);
						setIsConnecting(false);
						syncSignalsFromStorage();
						showToast("연동이 취소되었습니다.");
					}
				} else await applyInitialSync({
					token: effectiveToken,
					gistId: gistId ?? void 0,
					mode: "fresh"
				});
			} catch (err) {
				TokiGist.restoreCredentials(prevSnapshot);
				if (mountedRef.current) {
					setIsConnecting(false);
					setRateRevision((n) => n + 1);
				}
				syncSignalsFromStorage();
				showToast(resolveGistErrorMessage(err), "error");
			}
		};
		const handleManualPull = async () => {
			if (isSecMode || isGistBusy || isRateLimited) return;
			const typed = TokiGist.sanitizeToken(tokenInput);
			const isTokenSwap = Boolean(typed && typed !== TokiGist.getToken());
			const prevSnapshot = isTokenSwap ? TokiGist.snapshotCredentials() : null;
			if (isTokenSwap) TokiGist.setCredentials(typed, void 0);
			setIsPulling(true);
			showToast("서버에서 데이터를 가져오는 중...");
			try {
				if (await TokiGist.pull({ waitLock: true })) {
					if (mountedRef.current && isTokenSwap) setTokenInput("");
					syncSignalsFromStorage();
					if (mountedRef.current) setRateRevision((n) => n + 1);
					showToast(isTokenSwap ? "새 토큰으로 다운로드를 완료했습니다!" : "다운로드 완료!", "success");
				} else {
					const err = TokiGist.getLastError();
					if (prevSnapshot) TokiGist.restoreCredentials(prevSnapshot);
					syncSignalsFromStorage();
					if (mountedRef.current) setRateRevision((n) => n + 1);
					showToast(err ? resolveGistErrorMessage(err) : "다운로드 실패: 토큰 권한 또는 네트워크 확인", "error");
				}
			} finally {
				if (mountedRef.current) setIsPulling(false);
			}
		};
		const handleManualPush = async () => {
			if (isSecMode || isGistBusy || isRateLimited) return;
			const typed = TokiGist.sanitizeToken(tokenInput);
			const isTokenSwap = Boolean(typed && typed !== TokiGist.getToken());
			const prevSnapshot = isTokenSwap ? TokiGist.snapshotCredentials() : null;
			if (isTokenSwap) TokiGist.setCredentials(typed, void 0);
			setIsPushing(true);
			try {
				if (await TokiGist.push(true, { quiet: isTokenSwap })) {
					if (mountedRef.current && isTokenSwap) setTokenInput("");
					if (isTokenSwap) showToast("새 토큰으로 업로드를 완료했습니다!", "success");
				} else if (prevSnapshot) {
					const err = TokiGist.getLastError();
					TokiGist.restoreCredentials(prevSnapshot);
					showToast(err ? resolveGistErrorMessage(err) : "업로드 실패: 새 토큰 권한을 확인하세요.", "error");
				}
				syncSignalsFromStorage();
				if (mountedRef.current) setRateRevision((n) => n + 1);
			} finally {
				if (mountedRef.current) setIsPushing(false);
			}
		};
		return a("div", {
			className: "toki-sync-modal-bg",
			onPointerDown: (e) => {
				backdropPointerDownRef.current = e.target === e.currentTarget;
			},
			onClick: (e) => {
				if (backdropPointerDownRef.current && e.target === e.currentTarget) props.onClose();
				backdropPointerDownRef.current = false;
			},
			children: a("div", {
				className: "toki-sync-modal-box",
				onKeyDown: stopHostKeys,
				onKeyUp: stopHostKeys,
				children: [
					a("div", {
						className: "toki-sync-modal-head",
						children: [a("div", { className: "toki-sheet-handle" }), a("div", {
							className: "toki-sync-title",
							children: [a("div", {
								className: "toki-sync-title-left",
								children: [a(IconCloud, { size: 19 }), a("span", { children: "동기화 및 백업 센터" })]
							}), a("div", {
								className: "toki-sync-title-right",
								children: [a("button", {
									type: "button",
									className: `toki-ctrl-btn ${isSecMode ? "active" : ""}`,
									style: {
										height: "32px",
										padding: "0 10px",
										borderRadius: "999px",
										fontSize: "12px",
										borderColor: isSecMode ? "rgba(217, 119, 6, 0.5)" : void 0,
										background: isSecMode ? "var(--toki-amber-soft)" : void 0,
										color: isSecMode ? "var(--toki-amber)" : void 0
									},
									"aria-pressed": isSecMode,
									onClick: handleSecurityToggle,
									children: [a(IconShield, { size: 13 }), a("span", { children: "보안 모드" })]
								}), a("button", {
									type: "button",
									className: "toki-icon-close-btn",
									"aria-label": "닫기",
									onClick: props.onClose,
									children: a(IconX, { size: 15 })
								})]
							})]
						})]
					}),
					a("div", {
						className: "toki-sync-modal-body",
						children: [
							a("div", {
								className: `toki-sec-banner ${isSecMode ? "active" : ""}`,
								children: isSecMode ? a($, { children: [a("b", { children: "보안 시설 모드 작동 중" }), " — DLP 감시 환경을 위해 외부 Gist API 통신을 0패킷으로 차단합니다. 아래 압축 텍스트 브릿지를 사용하세요."] }) : a($, { children: [
									"파일 업로드가 제한된 환경에서는 우측 상단 ",
									a("b", { children: "보안 모드" }),
									"를 켜고 아래 압축 텍스트 코드로 안전하게 기기 간 동기화하세요."
								] })
							}),
							a("div", {
								className: "toki-sync-section",
								children: [
									a("div", {
										className: "toki-sync-section-header",
										children: [a("span", {
											className: "toki-sync-section-title",
											children: [a(IconCopy, { size: 14 }), a("span", { children: "압축 텍스트 브릿지 & 파일 백업" })]
										}), a("span", {
											className: "toki-sync-section-sub",
											children: ["기준: ", anchorText]
										})]
									}),
									a("div", {
										className: "toki-transfer-field",
										children: [a("div", {
											className: "toki-export-controls",
											children: [a("select", {
												ref: scopeSelectRef,
												className: "toki-sync-input toki-export-select",
												value: scope,
												onChange: (e) => {
													setScope(e.currentTarget.value);
													setExportStats(null);
												},
												children: [
													a("option", {
														value: "delta_auto",
														children: "변경분만 (동기화 이후 · 권장)"
													}),
													a("option", {
														value: "delta_12h",
														children: "최근 12시간 이내 변경분"
													}),
													a("option", {
														value: "delta_24h",
														children: "최근 24시간 이내 변경분"
													}),
													a("option", {
														value: "delta_7d",
														children: "최근 7일 이내 변경분"
													}),
													a("option", {
														value: "full",
														children: "전체 북마크 데이터 (Full)"
													})
												]
											}), a("div", {
												className: "toki-export-btn-group",
												children: [a("button", {
													type: "button",
													className: "toki-sync-btn primary",
													disabled: isGenerating,
													onClick: () => void handleGenerateCode(),
													children: [a(IconCopy, { size: 13 }), a("span", { children: isGenerating ? "생성 중..." : "코드 생성·복사" })]
												}), a("button", {
													type: "button",
													className: "toki-sync-btn",
													title: "JSON 파일로 기기에 저장",
													onClick: () => downloadBackupFile(),
													children: [a(IconDownload, { size: 13 }), a("span", { children: "파일 저장" })]
												})]
											})]
										}), a("div", {
											className: "toki-transfer-hint",
											children: isDelta && sinceTimestamp > 0 ? a($, { children: [
												"선택 범위 대상: 작품 ",
												a("b", { children: [workCount, "개"] }),
												" / 삭제 기록 ",
												a("b", { children: [deletedCount, "개"] }),
												" ",
												a("span", {
													style: { opacity: .8 },
													children: [
														"(",
														formatDateTime(sinceTimestamp),
														" 이후 변경분)"
													]
												})
											] }) : a($, { children: [
												"선택 범위 대상: 전체 작품 ",
												a("b", { children: [workCount, "개"] }),
												" / 삭제 기록 ",
												a("b", { children: [deletedCount, "개"] })
											] })
										})]
									}),
									exportStats && a("div", {
										className: "toki-transfer-stats",
										children: [
											a("b", { children: "압축 완료:" }),
											" 작품 ",
											a("b", { children: [exportStats.workCount, "개"] }),
											exportStats.deletedCount > 0 ? a($, { children: [", 삭제 ", a("b", { children: [exportStats.deletedCount, "개"] })] }) : null,
											" ",
											"| 원본 ",
											exportStats.rawLength.toLocaleString(),
											"자 →",
											" ",
											a("b", { children: [exportStats.compressedLength.toLocaleString(), "자"] }),
											" (",
											exportStats.compressionRatio,
											"% 절감)"
										]
									}),
									a("div", {
										className: "toki-transfer-field",
										children: [a("div", {
											className: "toki-transfer-label-row",
											children: [a("label", {
												className: "toki-transfer-label",
												children: [
													"압축 코드 (",
													a("code", { children: "TM1:..." }),
													") 또는 JSON 입출력창"
												]
											}), a("button", {
												type: "button",
												className: "toki-mini-btn",
												onClick: () => void handlePasteClipboard(),
												children: [a(IconCopy, { size: 12 }), a("span", { children: "붙여넣기" })]
											})]
										}), a("textarea", {
											ref: textareaRef,
											className: "toki-transfer-textarea",
											value: syncText,
											onInput: (e) => {
												setSyncText(e.currentTarget.value);
												if (exportStats) setExportStats(null);
											},
											placeholder: "위 [코드 생성·복사]를 누르면 압축 코드가 생성됩니다.\n다른 기기에서 가져올 때는 여기에 TM1:... 코드나 JSON을 붙여넣고 아래 복원 버튼을 누르세요."
										})]
									}),
									isSync && !isSecMode && a("label", {
										className: "toki-transfer-check",
										children: [a("input", {
											type: "checkbox",
											checked: autoPushAfterImport,
											onChange: (e) => setAutoPushAfterImport(e.currentTarget.checked)
										}), a("span", { children: "코드·파일 복원 후 연결된 GitHub Gist에도 즉시 푸시" })]
									}),
									a("div", {
										className: "toki-transfer-btn-row",
										children: [
											a("button", {
												type: "button",
												className: "toki-sync-btn success btn-merge",
												disabled: isImporting,
												onClick: () => void handleImportCode("smart_merge"),
												children: [a(IconCheck, { size: 14 }), a("span", { children: isImporting ? "복원 중..." : "스마트 병합 복원 (권장)" })]
											}),
											a("button", {
												type: "button",
												className: "toki-sync-btn btn-sub",
												disabled: isImporting,
												onClick: () => void handleImportCode("overwrite"),
												children: a("span", { children: "덮어쓰기" })
											}),
											a("button", {
												type: "button",
												className: "toki-sync-btn btn-sub",
												title: "백업 파일(.json/.txt)에서 불러오기",
												disabled: isImporting,
												onClick: () => openBackupFileImport({
													autoPushToGist: autoPushAfterImport,
													onSuccess: () => {
														if (mountedRef.current) {
															setExportStats(null);
															setRateRevision((n) => n + 1);
														}
													}
												}),
												children: [a(IconFolder, { size: 13 }), a("span", { children: "파일 열기" })]
											})
										]
									})
								]
							}),
							a("div", {
								className: "toki-sync-section",
								style: {
									marginBottom: "14px",
									opacity: isSecMode ? .45 : 1,
									pointerEvents: isSecMode ? "none" : "auto"
								},
								children: [
									a("div", {
										className: "toki-sync-section-header",
										style: { marginBottom: "8px" },
										children: [a("span", {
											className: "toki-sync-section-title",
											children: [a(IconCloud, { size: 14 }), a("span", { children: "GitHub Gist 자동 웹 동기화" })]
										}), a("button", {
											type: "button",
											className: `status-toggle ${isSync ? "on" : ""}`,
											title: "클릭하여 연결 상태 전환",
											disabled: isSecMode || isConnecting,
											onClick: () => void handleToggleOrConnect(),
											children: isSecMode ? "보안 차단됨" : isConnecting ? "연결 확인 중..." : isSync ? "연결됨 (해제)" : "미연결 (연결)"
										})]
									}),
									a("details", {
										style: {
											marginBottom: "8px",
											fontSize: "11.5px",
											lineHeight: 1.5,
											cursor: "pointer"
										},
										children: [a("summary", {
											style: {
												fontWeight: 700,
												color: "var(--toki-text-sub)"
											},
											children: "GitHub Personal Access Token (classic) 발급 방법"
										}), a("ol", {
											style: {
												paddingLeft: "18px",
												margin: "6px 0",
												color: "var(--toki-text-sub)",
												fontSize: "11px"
											},
											children: [a("li", { children: "GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)" }), a("li", { children: [
												"Generate new token → ",
												a("b", { children: "gist" }),
												" 권한 체크 후 발급된 토큰 입력"
											] })]
										})]
									}),
									a("div", {
										className: "toki-gist-controls",
										children: [a("input", {
											ref: tokenInputRef,
											type: "password",
											className: "toki-sync-input toki-token-field",
											placeholder: tokenPlaceholder,
											value: tokenInput,
											disabled: isSecMode,
											autocomplete: "off",
											spellcheck: false,
											onInput: (e) => setTokenInput(e.currentTarget.value),
											onKeyDown: (e) => {
												if (e.key === "Enter") {
													e.preventDefault();
													if (!isSync) handleToggleOrConnect();
													else handleManualPull();
												}
											}
										}), a("div", {
											className: "toki-gist-action-group",
											children: isSync ? a($, { children: [a("button", {
												type: "button",
												className: "toki-sync-btn primary",
												disabled: isSecMode || isRateLimited || isGistBusy,
												onClick: () => void handleManualPull(),
												children: [a(IconDownload, { size: 13 }), a("span", { children: isPulling ? "풀 중..." : "지금 풀" })]
											}), a("button", {
												type: "button",
												className: "toki-sync-btn success",
												disabled: isSecMode || isRateLimited || isGistBusy,
												onClick: () => void handleManualPush(),
												children: [a(IconUpload, { size: 13 }), a("span", { children: isPushing ? "푸시 중..." : "지금 푸시" })]
											})] }) : a("button", {
												type: "button",
												className: "toki-sync-btn primary",
												disabled: isSecMode || isConnecting,
												onClick: () => void handleToggleOrConnect(),
												children: [a(IconLink, { size: 13 }), a("span", { children: connectBtnLabel })]
											})
										})]
									}),
									a(GistRateLimitCard, {
										isSync,
										hasToken,
										revision: rateRevision,
										onRecovered: handleSyncRecovered
									})
								]
							})
						]
					}),
					a("div", {
						className: "toki-sync-footer",
						children: [a("button", {
							type: "button",
							className: `toki-ctrl-btn ${autoNotice ? "active" : ""}`,
							"aria-pressed": autoNotice,
							onClick: handleAutoNoticeToggle,
							children: [a(IconBell, { size: 13 }), a("span", { children: ["백그라운드 스캔 알림 ", autoNotice ? "ON" : "OFF"] })]
						}), a("button", {
							type: "button",
							className: "toki-sync-btn cancel toki-close-btn",
							onClick: props.onClose,
							children: a("span", { children: "닫기" })
						})]
					})
				]
			})
		});
	}
	function RecoveryModal() {
		const target = recoveryTargetSignal.value;
		if (!target) return null;
		return a(RecoveryModalBody, {
			id: target.id,
			category: target.category,
			onClose: () => {
				recoveryTargetSignal.value = null;
			}
		});
	}
	function RecoveryModalBody(props) {
		const [status, setStatus] = d$2("searching");
		const [results, setResults] = d$2([]);
		const bookmark = TokiStore.getBookmarks()[props.category]?.[props.id];
		A$1(() => {
			let cancelled = false;
			if (!bookmark) {
				props.onClose();
				return;
			}
			const runSearch = async () => {
				setStatus("searching");
				try {
					const cleanTitle = getCleanTitle(bookmark.title);
					let found = await searchSeriesOnSite(cleanTitle, props.category, { fetchDetails: true });
					if (found.length === 0) {
						const tokens = cleanTitle.split(/\s+/);
						while (tokens.length > 1 && found.length === 0 && !cancelled) {
							tokens.pop();
							found = await searchSeriesOnSite(tokens.join(" "), props.category, { fetchDetails: true });
						}
					}
					if (!cancelled) {
						setResults(found);
						setStatus("ready");
					}
				} catch {
					if (!cancelled) setStatus("error");
				}
			};
			runSearch();
			return () => {
				cancelled = true;
			};
		}, [props.id, props.category]);
		if (!bookmark) return null;
		const handleSelectCandidate = async (newUrl) => {
			if (!await showConfirm("주소 복구 (데이터 승계)", "기존 열람 기록을 이 작품으로 승계하시겠습니까?")) return;
			setStatus("migrating");
			try {
				const newIdMatch = newUrl.match(new RegExp(`/${props.category}/([^/?#]+)`));
				if (!newIdMatch) throw new Error("Invalid new URL format");
				const newId = newIdMatch[1];
				const pageResult = await fetchAndParseSeriesPage(newUrl, props.category, { expectedWorkId: newId });
				if (!pageResult.snapshot) throw new Error("Failed to load target series page");
				const { bookmark: migrated } = applySeriesSnapshotToBookmark({
					...bookmark,
					paidEps: [...bookmark.paidEps || []],
					id: newId,
					url: newUrl,
					isMissing: false
				}, pageResult.snapshot, {
					scanType: "force",
					updateTitle: true
				});
				const freshMarks = TokiStore.getBookmarks();
				freshMarks[props.category][newId] = migrated;
				if (newId !== props.id) delete freshMarks[props.category][props.id];
				TokiStore.saveBookmarks(freshMarks);
				syncSignalsFromStorage();
				TokiGist.push();
				props.onClose();
				showToast("성공적으로 복구되었습니다!", "success");
			} catch (err) {
				console.error("[RecoveryModal] Migration failed:", err);
				setStatus("error");
			}
		};
		return a("div", {
			className: "toki-modal-backdrop",
			onClick: (e) => {
				if (e.target === e.currentTarget && status !== "migrating") props.onClose();
			},
			children: a("div", {
				className: "toki-recovery-modal",
				children: [
					a("div", {
						className: "toki-modal-head-row",
						children: [a("div", {
							className: "toki-modal-title",
							style: { marginBottom: 0 },
							children: "주소 복구 (데이터 승계)"
						}), a("button", {
							type: "button",
							className: "toki-icon-close-btn",
							"aria-label": "닫기",
							disabled: status === "migrating",
							onClick: props.onClose,
							children: a(IconX, { size: 15 })
						})]
					}),
					a("div", {
						className: "toki-modal-desc",
						style: { marginBottom: "14px" },
						children: [
							a("strong", { children: bookmark.title }),
							a("br", {}),
							"승계할 작품을 선택해 주세요."
						]
					}),
					a("div", {
						style: {
							maxHeight: "320px",
							overflowY: "auto",
							overflowX: "hidden",
							marginBottom: "16px",
							padding: "2px"
						},
						children: [
							status === "searching" && a("div", { className: "toki-spinner" }),
							status === "migrating" && a($, { children: [a("div", { className: "toki-spinner" }), a("div", {
								style: {
									textAlign: "center",
									color: "var(--toki-text-sub)",
									fontSize: "13px"
								},
								children: "에피소드 링크 재매핑 중..."
							})] }),
							status === "error" && a("div", {
								style: {
									textAlign: "center",
									color: "var(--toki-brand)",
									padding: "20px"
								},
								children: "처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요."
							}),
							status === "ready" && results.length === 0 && a("div", {
								style: {
									textAlign: "center",
									padding: "20px",
									color: "var(--toki-text-sub)"
								},
								children: [
									"검색 결과가 없습니다.",
									a("br", {}),
									"제목이 완전히 변경된 경우 새로 북마크해 주세요."
								]
							}),
							status === "ready" && results.map((r) => {
								const safeThumb = sanitizeImageSrc(r.thumb);
								return a("div", {
									className: "toki-recovery-item",
									onClick: () => void handleSelectCandidate(r.url),
									children: [a("div", {
										style: {
											width: "64px",
											height: "88px",
											borderRadius: "7px",
											overflow: "hidden",
											flexShrink: 0,
											background: "var(--toki-bg-muted-btn)",
											border: "1px solid var(--toki-border)",
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
											color: "var(--toki-text-muted)"
										},
										children: safeThumb ? a("img", {
											src: safeThumb,
											alt: "",
											loading: "lazy",
											style: {
												width: "100%",
												height: "100%",
												objectFit: "cover"
											}
										}) : a(IconBookOpen, { size: 20 })
									}), a("div", {
										style: {
											display: "flex",
											flexDirection: "column",
											gap: "4px",
											flex: 1,
											minWidth: 0
										},
										children: [
											a("div", {
												style: {
													display: "flex",
													alignItems: "center",
													gap: "6px",
													flexWrap: "wrap"
												},
												children: [r.kind ? a("span", {
													className: "toki-badge status-ongoing",
													children: r.kind
												}) : null, r.paidEpsLength && r.paidEpsLength > 0 ? a("span", {
													className: "toki-paid-pill",
													children: [a(IconLock, { size: 11 }), a("span", { children: ["유료 ", r.paidEpsLength] })]
												}) : null]
											}),
											a("div", {
												style: {
													fontWeight: 800,
													fontSize: "14.5px",
													color: "var(--toki-text)",
													lineHeight: 1.35,
													wordBreak: "keep-all"
												},
												children: r.title
											}),
											r.genre ? a("div", {
												style: {
													fontSize: "11.5px",
													color: "var(--toki-text-muted)"
												},
												children: r.genre
											}) : null,
											r.ep ? a("div", {
												style: {
													fontSize: "12px",
													color: "var(--toki-brand)",
													fontWeight: 800
												},
												children: ["최신: ", r.ep]
											}) : null,
											a("div", {
												style: {
													fontSize: "12px",
													color: "var(--toki-blue)",
													fontWeight: 700,
													marginTop: "2px"
												},
												children: "이 작품으로 데이터 승계 →"
											})
										]
									})]
								}, r.url);
							})
						]
					}),
					a("div", {
						className: "toki-modal-btns",
						children: a("button", {
							type: "button",
							className: "toki-modal-btn cancel",
							disabled: status === "migrating",
							onClick: props.onClose,
							children: a("span", { children: "닫기" })
						})
					})
				]
			})
		});
	}
	var ID_OVERLAY_HOST = "toki-overlay-host";
	function DialogModal() {
		const queue = dialogQueueSignal.value;
		if (queue.length === 0) return null;
		const active = queue[0];
		const popActive = () => {
			dialogQueueSignal.value = dialogQueueSignal.value.slice(1);
		};
		if (active.kind === "confirm") return a("div", {
			className: "toki-modal-backdrop",
			onClick: (e) => {
				if (e.target === e.currentTarget) {
					popActive();
					active.resolve(false);
				}
			},
			children: a("div", {
				className: "toki-modal",
				children: [
					a("div", {
						className: "toki-modal-title",
						children: active.title
					}),
					active.desc ? a("div", {
						className: "toki-modal-desc",
						children: active.desc
					}) : null,
					a("div", {
						className: "toki-modal-btns",
						children: [a("button", {
							type: "button",
							className: "toki-modal-btn cancel",
							onClick: () => {
								popActive();
								active.resolve(false);
							},
							children: a("span", { children: "취소" })
						}), a("button", {
							type: "button",
							className: "toki-modal-btn confirm",
							onClick: () => {
								popActive();
								active.resolve(true);
							},
							children: a("span", { children: "확인" })
						})]
					})
				]
			})
		});
		return a("div", {
			className: "toki-modal-backdrop",
			onClick: (e) => {
				if (e.target === e.currentTarget) {
					popActive();
					active.resolve(null);
				}
			},
			children: a("div", {
				className: "toki-modal",
				style: { width: "360px" },
				children: [
					a("div", {
						className: "toki-modal-title",
						children: "가져오기 설정"
					}),
					a("div", {
						className: "toki-modal-desc",
						children: [
							a("b", { children: "병합" }),
							": 기존 북마크를 유지하며 합침",
							a("br", {}),
							a("b", { children: "덮어쓰기" }),
							": 기존 북마크를 모두 삭제함"
						]
					}),
					a("div", {
						className: "toki-modal-btns is-column",
						children: [
							a("button", {
								type: "button",
								className: "toki-modal-btn primary",
								onClick: () => {
									popActive();
									active.resolve("merge");
								},
								children: a("span", { children: "기존 데이터에 병합" })
							}),
							a("button", {
								type: "button",
								className: "toki-modal-btn confirm",
								onClick: () => {
									popActive();
									active.resolve("overwrite");
								},
								children: a("span", { children: "기존 데이터 덮어쓰기" })
							}),
							a("button", {
								type: "button",
								className: "toki-modal-btn cancel",
								onClick: () => {
									popActive();
									active.resolve(null);
								},
								children: a("span", { children: "취소" })
							})
						]
					})
				]
			})
		});
	}
	function ToastStack() {
		const toasts = toastsSignal.value;
		if (toasts.length === 0) return null;
		return a("div", {
			className: "toki-toast-container",
			children: toasts.map((t) => a("div", {
				className: `toki-toast ${t.type} ${t.hiding ? "hiding" : ""}`,
				children: t.message
			}, t.id))
		});
	}
	function OverlayRootApp() {
		A$1(() => {
			const onKeyDown = (e) => {
				if (e.key !== "Escape") return;
				if (dialogQueueSignal.value.length > 0) {
					const top = dialogQueueSignal.value[0];
					dialogQueueSignal.value = dialogQueueSignal.value.slice(1);
					if (top.kind === "confirm") top.resolve(false);
					else top.resolve(null);
					return;
				}
				if (recoveryTargetSignal.value) {
					recoveryTargetSignal.value = null;
					return;
				}
				if (syncModalOpenSignal.value) syncModalOpenSignal.value = false;
			};
			window.addEventListener("keydown", onKeyDown);
			return () => window.removeEventListener("keydown", onKeyDown);
		}, []);
		return a($, { children: [
			a(SyncCenterModal, {}),
			a(RecoveryModal, {}),
			a(DialogModal, {}),
			a(ToastStack, {})
		] });
	}
	function ensureOverlayHostMounted() {
		if (typeof document === "undefined" || !document.body) return;
		let host = document.getElementById(ID_OVERLAY_HOST);
		if (!host) {
			host = document.createElement("div");
			host.id = ID_OVERLAY_HOST;
			document.body.appendChild(host);
		}
		mountIntoShadowHost(host, a(OverlayRootApp, {}));
	}
	function showGistSettingsModal() {
		syncSignalsFromStorage();
		ensureOverlayHostMounted();
		syncModalOpenSignal.value = true;
	}
	function showRecoveryModal(id, category) {
		ensureOverlayHostMounted();
		recoveryTargetSignal.value = {
			id,
			category
		};
	}
	var ONE_DAY_MS = 864e5;
	var SORT_LABELS = {
		siteUpdateDesc: "최근 업데이트순",
		readDesc: "최근 열람순",
		addedDesc: "최근 등록순",
		titleAsc: "가나다순"
	};
	function normalizeSearchStr(str) {
		return (str || "").toLowerCase().replace(/\s+/g, "");
	}
	function evaluateCardFilter(filter, item, cardGenres) {
		const isCompleted = item.status === "completed";
		const isReading = Boolean(item.lastReadEp);
		const isUnread = !isReading;
		if (filter.type === "state") {
			if (filter.val === "up") return Boolean(item.hasNewUp);
			if (filter.val === "unread") return isUnread;
			if (filter.val === "reading") return isReading;
			if (filter.val === "ongoing") return !isCompleted;
			if (filter.val === "completed") return isCompleted;
		}
		return cardGenres.includes(filter.val);
	}
	function DashboardApp() {
		const allMarks = bookmarksSignal.value;
		const isCompact = compactViewportSignal.value;
		const activeTab = activeTabSignal.value;
		const viewMode = viewModeSignal.value;
		const searchQuery = searchQuerySignal.value;
		const filterMode = filterModeSignal.value;
		const selectedStates = selectedStatesSignal.value;
		const selectedGenres = selectedGenresSignal.value;
		const currentSort = sortPrefSignal.value;
		const sortAsc = sortAscSignal.value;
		const pinUpMode = pinUpSignal.value;
		const pinClrMode = pinClrSignal.value;
		const isSecMode = securityModeSignal.value;
		const isSyncEnabled = syncEnabledSignal.value;
		const scanUi = scanUiSignal.value;
		const [genreOpen, setGenreOpen] = d$2(false);
		const [sortOpen, setSortOpen] = d$2(false);
		const [isPressingScan, setIsPressingScan] = d$2(false);
		const genreDropdownRef = T(null);
		const sortDropdownRef = T(null);
		const searchInputRef = T(null);
		const pressTimerRef = T(null);
		const isLongPressRef = T(false);
		const isPressedRef = T(false);
		A$1(() => {
			return () => {
				if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
			};
		}, []);
		A$1(() => {
			if (!genreOpen && !sortOpen) return;
			const onKeyDown = (e) => {
				if (e.key === "Escape") {
					setGenreOpen(false);
					setSortOpen(false);
				}
			};
			window.addEventListener("keydown", onKeyDown);
			return () => window.removeEventListener("keydown", onKeyDown);
		}, [genreOpen, sortOpen]);
		const lastFavViewAt = parseInt(TokiStorage.getItem("toki_fav_last_viewed") || "0", 10) || 0;
		const { markList, totalByCat, upCounts, stats, sortedGenres } = w$2(() => {
			const upCnt = {
				manhwa: 0,
				webtoon: 0,
				novel: 0
			};
			const totCnt = {
				manhwa: 0,
				webtoon: 0,
				novel: 0
			};
			const listByCat = {
				manhwa: [],
				webtoon: [],
				novel: []
			};
			const now = Date.now();
			for (const cat of CATEGORIES) {
				const list = Object.values(allMarks[cat] || {});
				totCnt[cat] = list.length;
				for (const m of list) {
					const item = {
						...m,
						category: cat
					};
					const lastInteraction = Math.max(item.lastReadAt || 0, item.addedAt || 0);
					const updateTime = Math.max(item.exactUpdatedAt || 0, item.parsedUpdatedAt || 0, item.latestUpdatedAt || 0, item.paidToFreeTransitionAt || 0, item.addedAt || 0);
					const isRead = Boolean(item.lastReadEp);
					if (updateTime > lastInteraction) {
						if (isRead) item.hasNewUp = item.latestEp !== item.lastReadEp;
						else {
							const hasSeenUpdate = lastFavViewAt > updateTime;
							const isOneDayOld = now - updateTime >= ONE_DAY_MS;
							item.hasNewUp = !(hasSeenUpdate && isOneDayOld);
						}
					} else item.hasNewUp = false;
					item.isClr = Boolean(item.latestEp && item.latestEp === item.lastReadEp && !item.hasNewUp);
					if (item.hasNewUp) upCnt[cat]++;
					listByCat[cat].push(item);
				}
			}
			const activeList = [...listByCat[activeTab] || []];
			activeList.sort((a, b) => {
				const aMissing = Boolean(a.isMissing);
				if (aMissing !== Boolean(b.isMissing)) return aMissing ? -1 : 1;
				const aUp = Boolean(a.hasNewUp);
				const bUp = Boolean(b.hasNewUp);
				if (pinUpMode && aUp !== bUp) return aUp ? -1 : 1;
				const aClr = Boolean(a.isClr);
				const bClr = Boolean(b.isClr);
				if (pinClrMode && aClr !== bClr) return aClr ? 1 : -1;
				const getSortTime = (x) => x.exactUpdatedAt || x.parsedUpdatedAt || x.latestUpdatedAt || x.addedAt || 0;
				let cmp = 0;
				if (currentSort === "siteUpdateDesc") cmp = getSortTime(a) - getSortTime(b);
				else if (currentSort === "readDesc") {
					cmp = (a.lastReadAt || 0) - (b.lastReadAt || 0);
					if (cmp === 0) {
						cmp = getSortTime(a) - getSortTime(b);
						if (cmp === 0) cmp = (a.addedAt || 0) - (b.addedAt || 0);
					}
				} else if (currentSort === "addedDesc") cmp = (a.addedAt || 0) - (b.addedAt || 0);
				else if (currentSort === "titleAsc") cmp = b.title.localeCompare(a.title);
				return sortAsc ? cmp : -cmp;
			});
			const genreSet = new Set();
			const st = {
				total: activeList.length,
				up: 0,
				ongoing: 0,
				completed: 0,
				unread: 0,
				reading: 0
			};
			for (const m of activeList) {
				if (m.hasNewUp) st.up++;
				if (m.status === "completed") st.completed++;
				else st.ongoing++;
				if (m.lastReadEp) st.reading++;
				else st.unread++;
				if (m.genres) m.genres.split(" ").forEach((g) => {
					if (g) genreSet.add(g);
				});
			}
			return {
				markList: activeList,
				totalByCat: totCnt,
				upCounts: upCnt,
				stats: st,
				sortedGenres: Array.from(genreSet).sort()
			};
		}, [
			allMarks,
			activeTab,
			currentSort,
			sortAsc,
			pinUpMode,
			pinClrMode,
			lastFavViewAt
		]);
		const { visibleItems, availableGenres } = w$2(() => {
			const queryNorm = normalizeSearchStr(searchQuery);
			const activeFilters = [...selectedStates.map((s) => ({
				type: "state",
				val: s
			})), ...selectedGenres.map((g) => ({
				type: "genre",
				val: g
			}))];
			const visGenres = new Set(selectedGenres);
			const matched = [];
			for (const item of markList) {
				const cardGenres = item.genres ? item.genres.split(" ").filter(Boolean) : [];
				const matchesSearch = !queryNorm || normalizeSearchStr(item.title).includes(queryNorm) || normalizeSearchStr(item.author).includes(queryNorm);
				const matchesFilter = activeFilters.length === 0 || (filterMode === "AND" ? activeFilters.every((f) => evaluateCardFilter(f, item, cardGenres)) : activeFilters.some((f) => evaluateCardFilter(f, item, cardGenres)));
				if (matchesSearch && matchesFilter) {
					matched.push(item);
					cardGenres.forEach((g) => visGenres.add(g));
				}
			}
			return {
				visibleItems: matched,
				availableGenres: visGenres
			};
		}, [
			markList,
			searchQuery,
			filterMode,
			selectedStates,
			selectedGenres
		]);
		const hasActiveFilter = selectedStates.length > 0 || selectedGenres.length > 0 || searchQuery.trim().length > 0;
		const handleRootClick = (e) => {
			const target = e.target;
			if (!target) return;
			if (!isCompact && genreOpen && genreDropdownRef.current && !genreDropdownRef.current.contains(target)) setGenreOpen(false);
			if (sortOpen && sortDropdownRef.current && !sortDropdownRef.current.contains(target)) setSortOpen(false);
		};
		const handleSelectTab = (cat) => {
			activeTabSignal.value = cat;
			TokiStore.state.activeTab = cat;
			TokiPreferences.setLastTab(cat);
		};
		const handleSetViewMode = (mode) => {
			viewModeSignal.value = mode;
			TokiPreferences.setViewMode(mode);
		};
		const toggleStateFilter = (val) => {
			const current = selectedStatesSignal.value;
			selectedStatesSignal.value = current.includes(val) ? current.filter((v) => v !== val) : [...current, val];
		};
		const toggleGenreFilter = (val) => {
			const current = selectedGenresSignal.value;
			selectedGenresSignal.value = current.includes(val) ? current.filter((v) => v !== val) : [...current, val];
		};
		const resetFilters = () => {
			selectedStatesSignal.value = [];
			selectedGenresSignal.value = [];
			searchQuerySignal.value = "";
		};
		const handleSortChange = (nextSort) => {
			sortPrefSignal.value = nextSort;
			TokiPreferences.setSortPref(nextSort);
			setSortOpen(false);
		};
		const toggleSortDir = () => {
			const next = !sortAscSignal.value;
			sortAscSignal.value = next;
			TokiPreferences.setSortAsc(next);
		};
		const togglePinUp = () => {
			const next = !pinUpSignal.value;
			pinUpSignal.value = next;
			TokiPreferences.setPinUp(next);
		};
		const togglePinClr = () => {
			const next = !pinClrSignal.value;
			pinClrSignal.value = next;
			TokiPreferences.setPinClr(next);
		};
		const handleDeleteBookmark = async (id, category) => {
			if (!await showConfirm("북마크 삭제", "해당 작품을 로컬 북마크에서 완전히 삭제합니다.")) return;
			const marks = TokiStore.getBookmarks();
			if (marks[category]?.[id]) {
				delete marks[category][id];
				TokiStore.saveBookmarks(marks);
				TokiStorage.setItem(DIRTY_KEY, "0");
				syncSignalsFromStorage();
				TokiGist.push();
				showToast("작품이 삭제되었습니다.");
			}
		};
		const startManualScan = (mode, label) => {
			if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
			isPressedRef.current = false;
			setIsPressingScan(false);
			if (TokiStore.state.isScanning || scanUiSignal.value.phase === "scanning") {
				showToast("이미 스캔 중입니다.", "error");
				return;
			}
			if (mode === "force" && navigator.vibrate) navigator.vibrate(40);
			scanUiSignal.value = {
				phase: "scanning",
				label
			};
			setTimeout(async () => {
				await TokiScanner.runBackgroundScan(mode);
				if (!TokiStore.state.isScanning && scanUiSignal.value.phase === "scanning") scanUiSignal.value = {
					phase: "idle",
					label: "스캔"
				};
			}, 450);
		};
		const handleScanPointerDown = (e) => {
			if (e.type === "mousedown" && e.button !== 0) return;
			if (TokiStore.state.isScanning || scanUiSignal.value.phase !== "idle") return;
			if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
			isPressedRef.current = true;
			isLongPressRef.current = false;
			setIsPressingScan(true);
			pressTimerRef.current = setTimeout(() => {
				isLongPressRef.current = true;
				startManualScan("force", "전체 강제 스캔 중...");
			}, 950);
		};
		const handleScanPointerCancel = () => {
			if (!isPressedRef.current) return;
			isPressedRef.current = false;
			setIsPressingScan(false);
			if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
		};
		const handleScanClick = (e) => {
			if (isLongPressRef.current) {
				isLongPressRef.current = false;
				return;
			}
			if (e.shiftKey) startManualScan("force", "전체 강제 스캔 중...");
			else startManualScan("smart", "스마트 스캔 중...");
		};
		const stopHostKeys = (e) => {
			e.stopPropagation();
		};
		const scanProgressPct = scanUi.phase === "scanning" && scanUi.total && scanUi.total > 0 ? Math.min(100, Math.max(4, Math.round((scanUi.current || 0) / scanUi.total * 100))) : 0;
		const renderSearchBox = () => a("div", {
			className: "toki-search-wrap",
			children: [
				a("span", {
					className: "toki-search-icon",
					children: a(IconSearch, { size: 14 })
				}),
				a("input", {
					ref: searchInputRef,
					type: "text",
					className: "toki-search-input",
					placeholder: "제목 · 작가 검색...",
					value: searchQuery,
					autocomplete: "off",
					onKeyDown: (e) => {
						stopHostKeys(e);
						if (e.key === "Enter") e.currentTarget.blur();
					},
					onKeyUp: stopHostKeys,
					onKeyPress: stopHostKeys,
					onInput: (e) => {
						stopHostKeys(e);
						searchQuerySignal.value = e.currentTarget.value;
					}
				}),
				searchQuery ? a("button", {
					type: "button",
					className: "toki-search-clear",
					"aria-label": "검색어 지우기",
					onClick: (e) => {
						e.preventDefault();
						searchQuerySignal.value = "";
						if (!isCompact) searchInputRef.current?.focus();
					},
					children: a(IconX, { size: 11 })
				}) : null
			]
		});
		const renderStatFilterChips = () => a("div", {
			className: "toki-stat-chips",
			role: "group",
			"aria-label": "상태 필터 및 통계",
			children: [a("button", {
				type: "button",
				className: `toki-stat-chip ${!hasActiveFilter ? "active" : ""}`,
				onClick: resetFilters,
				children: [a("span", { children: "전체" }), a("span", {
					className: "chip-num",
					children: stats.total
				})]
			}), [
				[
					"up",
					"UP 신작",
					stats.up,
					"chip-up"
				],
				[
					"reading",
					"읽는중",
					stats.reading,
					"chip-reading"
				],
				[
					"unread",
					"안읽음",
					stats.unread,
					"chip-unread"
				],
				[
					"ongoing",
					"연재",
					stats.ongoing,
					"chip-ongoing"
				],
				[
					"completed",
					"완결",
					stats.completed,
					"chip-completed"
				]
			].map(([val, label, count, colorClass]) => {
				const active = selectedStates.includes(val);
				return a("button", {
					type: "button",
					className: `toki-stat-chip state-toggle ${colorClass} ${active ? "active" : ""}`,
					"aria-pressed": active,
					onClick: () => toggleStateFilter(val),
					children: [a("span", { children: label }), a("span", {
						className: "chip-num",
						children: count
					})]
				}, val);
			})]
		});
		const renderScanControl = () => {
			const scanPhaseClass = scanUi.phase === "scanning" ? "scanning" : scanUi.phase === "done-updated" ? "done-updated" : "";
			return a("div", {
				className: "toki-scan-split",
				children: [
					a("button", {
						type: "button",
						id: "checkUpdatesBtn",
						disabled: scanUi.phase !== "idle",
						className: `toki-scan-btn ${isPressingScan ? "pressing" : ""} ${scanPhaseClass}`,
						title: "클릭: 스마트 스캔 · 길게 누르기 또는 우측 번개: 전체 강제 스캔",
						onMouseDown: handleScanPointerDown,
						onTouchStart: handleScanPointerDown,
						onMouseUp: handleScanPointerCancel,
						onMouseLeave: handleScanPointerCancel,
						onTouchEnd: handleScanPointerCancel,
						onTouchCancel: handleScanPointerCancel,
						onClick: handleScanClick,
						onContextMenu: (e) => e.preventDefault(),
						children: [a("span", {
							className: "scan-icon",
							children: a(IconRefresh, { size: 14 })
						}), a("span", {
							className: "btn-text",
							children: scanUi.label
						})]
					}),
					a("button", {
						type: "button",
						className: "toki-scan-force-btn",
						disabled: scanUi.phase !== "idle",
						title: "전체 강제 스캔 (모든 북마크 재검사)",
						"aria-label": "전체 강제 스캔",
						onClick: (e) => {
							e.stopPropagation();
							startManualScan("force", "전체 강제 스캔 중...");
						},
						children: a(IconZap, { size: 13 })
					}),
					scanUi.phase === "scanning" && scanProgressPct > 0 ? a("div", {
						className: "toki-scan-progress-track",
						children: a("div", {
							className: "toki-scan-progress-fill",
							style: { width: `${scanProgressPct}%` }
						})
					}) : null
				]
			});
		};
		const visibleGenreList = sortedGenres.filter((g) => availableGenres.has(g));
		return a("div", {
			className: "toki-dashboard-shell",
			onClick: handleRootClick,
			onContextMenu: (e) => {
				if (!isCompact) return;
				const target = e.target;
				if (target?.closest("button") || target?.closest(".toki-btn") || target?.closest("select")) e.preventDefault();
			},
			children: [
				a("div", {
					className: "toki-top-bar",
					children: [a("div", {
						className: "toki-category-tabs",
						role: "tablist",
						children: [
							[
								"manhwa",
								"만화",
								a(IconBookOpen, {
									size: 15,
									className: "toki-tab-icon"
								})
							],
							[
								"webtoon",
								"웹툰",
								a(IconZap, {
									size: 14,
									className: "toki-tab-icon"
								})
							],
							[
								"novel",
								"소설",
								a(IconFeather, {
									size: 14,
									className: "toki-tab-icon"
								})
							]
						].map(([cat, label, icon]) => a("button", {
							type: "button",
							role: "tab",
							"aria-selected": activeTab === cat,
							className: `toki-tab-btn ${activeTab === cat ? "active" : ""}`,
							onClick: () => handleSelectTab(cat),
							children: [
								icon,
								a("span", { children: label }),
								a("span", {
									className: "tab-count",
									children: totalByCat[cat]
								}),
								upCounts[cat] > 0 ? a("span", {
									className: "tab-badge has-up",
									children: ["+", upCounts[cat]]
								}) : null
							]
						}, cat))
					}), a("div", {
						className: "toki-utility-group",
						children: [a("button", {
							type: "button",
							className: `toki-util-btn ${isSecMode ? "sec-mode" : ""}`,
							onClick: () => showGistSettingsModal(),
							children: [
								isSecMode ? a(IconShield, { size: 15 }) : a(IconCloud, { size: 15 }),
								a("span", { children: isSecMode ? "보안 브릿지" : "동기화 · 백업" }),
								a("span", {
									className: `toki-status-dot ${isSecMode ? "sec" : isSyncEnabled ? "online" : ""}`,
									title: isSecMode ? "보안 시설 모드 (외부 통신 차단)" : isSyncEnabled ? "GitHub Gist 동기화 연결됨" : "로컬 저장 전용"
								})
							]
						}), renderScanControl()]
					})]
				}),
				a("div", {
					className: "toki-toolbar-card",
					children: isCompact ? a($, { children: [
						renderSearchBox(),
						renderStatFilterChips(),
						a("div", {
							className: "toki-mobile-controls-grid",
							children: [a("div", {
								className: "toki-mobile-ctrl-row",
								children: [
									a("button", {
										type: "button",
										className: `toki-ctrl-btn toki-mobile-genre-btn ${selectedGenres.length > 0 ? "active" : ""}`,
										onClick: (e) => {
											e.stopPropagation();
											setGenreOpen(true);
										},
										children: [a("span", {
											style: {
												display: "inline-flex",
												alignItems: "center",
												gap: "5px",
												minWidth: 0
											},
											children: [a(IconFilter, { size: 13 }), a("span", { children: selectedGenres.length > 0 ? `장르 (${selectedGenres.length})` : "장르 선택" })]
										}), a(IconChevronDown, { size: 13 })]
									}),
									a("select", {
										className: "toki-sort-native",
										value: currentSort,
										"aria-label": "정렬 기준",
										onChange: (e) => handleSortChange(e.currentTarget.value),
										children: [
											a("option", {
												value: "siteUpdateDesc",
												children: "최근 업데이트순"
											}),
											a("option", {
												value: "readDesc",
												children: "최근 열람순"
											}),
											a("option", {
												value: "addedDesc",
												children: "최근 등록순"
											}),
											a("option", {
												value: "titleAsc",
												children: "가나다순"
											})
										]
									}),
									a("button", {
										type: "button",
										className: "toki-ctrl-btn",
										style: {
											width: "38px",
											padding: 0,
											flexShrink: 0
										},
										title: sortAsc ? "오름차순 정렬 중" : "내림차순 정렬 중",
										"aria-label": sortAsc ? "오름차순" : "내림차순",
										onClick: toggleSortDir,
										children: sortAsc ? a(IconArrowUp, { size: 15 }) : a(IconArrowDown, { size: 15 })
									})
								]
							}), a("div", {
								className: "toki-mobile-pin-row",
								children: [
									a("button", {
										type: "button",
										className: `toki-ctrl-btn pin-up ${pinUpMode ? "active" : ""}`,
										"aria-pressed": pinUpMode,
										onClick: togglePinUp,
										children: [a(IconPin, { size: 13 }), a("span", { children: "UP 상단" })]
									}),
									a("button", {
										type: "button",
										className: `toki-ctrl-btn pin-clr ${pinClrMode ? "active" : ""}`,
										"aria-pressed": pinClrMode,
										onClick: togglePinClr,
										children: [a(IconCheck, { size: 13 }), a("span", { children: "완독 하단" })]
									}),
									selectedStates.length + selectedGenres.length >= 2 ? a("button", {
										type: "button",
										className: `toki-ctrl-btn mode-toggle ${filterMode === "OR" ? "or-mode" : ""}`,
										style: {
											flex: "0 0 auto",
											padding: "0 10px"
										},
										onClick: () => {
											filterModeSignal.value = filterMode === "AND" ? "OR" : "AND";
										},
										children: a("span", { children: filterMode })
									}) : null,
									hasActiveFilter ? a("button", {
										type: "button",
										className: "toki-ctrl-btn reset-btn",
										style: {
											flex: "0 0 auto",
											padding: "0 10px"
										},
										onClick: resetFilters,
										children: [a(IconRotateCcw, { size: 13 }), a("span", { children: "초기화" })]
									}) : null
								]
							})]
						})
					] }) : a($, { children: [
						a("div", {
							className: "toki-toolbar-tier",
							children: [renderStatFilterChips(), renderSearchBox()]
						}),
						a("div", { className: "toki-toolbar-divider" }),
						a("div", {
							className: "toki-toolbar-tier",
							children: [a("div", {
								className: "toki-refine-left",
								children: [
									a("div", {
										className: "toki-dropdown",
										ref: genreDropdownRef,
										children: [a("button", {
											type: "button",
											className: `toki-ctrl-btn ${selectedGenres.length > 0 ? "active" : ""}`,
											onClick: (e) => {
												e.stopPropagation();
												setGenreOpen((prev) => !prev);
											},
											children: [
												a(IconFilter, { size: 13 }),
												a("span", { children: selectedGenres.length > 0 ? `장르 선택 (${selectedGenres.length})` : "장르 선택" }),
												a(IconChevronDown, { size: 13 })
											]
										}), a("div", {
											className: `toki-dropdown-menu toki-genre-popover ${genreOpen ? "show" : ""}`,
											children: visibleGenreList.length === 0 ? a("div", {
												style: {
													gridColumn: "1 / -1",
													textAlign: "center",
													padding: "18px 8px",
													fontSize: "12.5px",
													color: "var(--toki-text-muted)"
												},
												children: "선택 가능한 장르 태그가 없습니다."
											}) : visibleGenreList.map((g) => {
												const active = selectedGenres.includes(g);
												return a("button", {
													type: "button",
													className: `toki-genre-item ${active ? "active" : ""}`,
													onClick: (e) => {
														e.stopPropagation();
														toggleGenreFilter(g);
													},
													children: [active ? a(IconCheck, { size: 12 }) : null, a("span", { children: g })]
												}, g);
											})
										})]
									}),
									a("button", {
										type: "button",
										className: `toki-ctrl-btn mode-toggle ${filterMode === "OR" ? "or-mode" : ""}`,
										title: filterMode === "AND" ? "현재 교집합(AND): 선택한 조건을 모두 만족하는 작품만 표시" : "현재 합집합(OR): 선택한 조건 중 하나라도 만족하면 표시",
										onClick: () => {
											filterModeSignal.value = filterMode === "AND" ? "OR" : "AND";
										},
										children: a("span", { children: filterMode === "AND" ? "AND 교집합" : "OR 합집합" })
									}),
									hasActiveFilter ? a($, { children: [a("button", {
										type: "button",
										className: "toki-ctrl-btn reset-btn",
										onClick: resetFilters,
										children: [a(IconRotateCcw, { size: 13 }), a("span", { children: "필터 초기화" })]
									}), a("span", {
										className: "toki-result-summary",
										children: [
											visibleItems.length,
											" / ",
											stats.total,
											"건"
										]
									})] }) : null
								]
							}), a("div", {
								className: "toki-refine-right",
								children: [
									a("div", {
										className: "toki-dropdown",
										ref: sortDropdownRef,
										children: [a("button", {
											type: "button",
											className: "toki-ctrl-btn toki-select-trigger",
											onClick: (e) => {
												e.stopPropagation();
												setSortOpen((prev) => !prev);
											},
											children: [a("span", { children: SORT_LABELS[currentSort] || "최근 업데이트순" }), a(IconChevronDown, { size: 13 })]
										}), a("div", {
											className: `toki-dropdown-menu toki-sort-popover ${sortOpen ? "show" : ""}`,
											children: Object.entries(SORT_LABELS).map(([val, label]) => a("div", {
												className: `toki-sort-item ${currentSort === val ? "active" : ""}`,
												onClick: () => handleSortChange(val),
												children: [a("span", { children: label }), currentSort === val ? a(IconCheck, { size: 13 }) : null]
											}, val))
										})]
									}),
									a("button", {
										type: "button",
										className: "toki-ctrl-btn",
										onClick: toggleSortDir,
										children: [sortAsc ? a(IconArrowUp, { size: 13 }) : a(IconArrowDown, { size: 13 }), a("span", { children: sortAsc ? "오름차순" : "내림차순" })]
									}),
									a("button", {
										type: "button",
										className: `toki-ctrl-btn pin-up ${pinUpMode ? "active" : ""}`,
										"aria-pressed": pinUpMode,
										title: "새 회차(UP)가 있는 작품을 목록 최상단에 고정",
										onClick: togglePinUp,
										children: [a(IconPin, { size: 13 }), a("span", { children: "UP 상단" })]
									}),
									a("button", {
										type: "button",
										className: `toki-ctrl-btn pin-clr ${pinClrMode ? "active" : ""}`,
										"aria-pressed": pinClrMode,
										title: "최신화까지 모두 읽은(완독) 작품을 목록 하단으로 이동",
										onClick: togglePinClr,
										children: [a(IconCheck, { size: 13 }), a("span", { children: "완독 하단" })]
									}),
									a("div", {
										className: "toki-view-switch",
										role: "group",
										"aria-label": "카드 보기 방식",
										children: [a("button", {
											type: "button",
											className: `toki-view-btn ${viewMode === "grid" ? "active" : ""}`,
											title: "2열 카드 그리드 보기",
											onClick: () => handleSetViewMode("grid"),
											children: [a(IconGrid, { size: 13 }), a("span", { children: "2열" })]
										}), a("button", {
											type: "button",
											className: `toki-view-btn ${viewMode === "list" ? "active" : ""}`,
											title: "1열 컴팩트 리스트 보기",
											onClick: () => handleSetViewMode("list"),
											children: [a(IconList, { size: 13 }), a("span", { children: "1열" })]
										})]
									})
								]
							})]
						})
					] })
				}),
				isCompact && genreOpen ? a("div", {
					className: "toki-genre-sheet-backdrop",
					onClick: (e) => {
						if (e.target === e.currentTarget) setGenreOpen(false);
					},
					children: a("div", {
						className: "toki-genre-sheet",
						children: [
							a("div", { className: "toki-sheet-handle" }),
							a("div", {
								className: "toki-modal-head-row",
								style: { marginBottom: 0 },
								children: [a("span", {
									style: {
										fontSize: "16px",
										fontWeight: 800,
										color: "var(--toki-text)"
									},
									children: ["장르 필터 ", selectedGenres.length > 0 ? `(${selectedGenres.length}개 선택됨)` : ""]
								}), a("button", {
									type: "button",
									className: "toki-icon-close-btn",
									"aria-label": "닫기",
									onClick: () => setGenreOpen(false),
									children: a(IconX, { size: 15 })
								})]
							}),
							a("div", {
								className: "toki-genre-sheet-grid",
								children: visibleGenreList.map((g) => {
									const active = selectedGenres.includes(g);
									return a("button", {
										type: "button",
										className: `toki-genre-item ${active ? "active" : ""}`,
										onClick: () => toggleGenreFilter(g),
										children: [active ? a(IconCheck, { size: 12 }) : null, a("span", { children: g })]
									}, g);
								})
							}),
							a("div", {
								className: "toki-modal-btns",
								children: [selectedGenres.length > 0 ? a("button", {
									type: "button",
									className: "toki-modal-btn cancel",
									onClick: () => {
										selectedGenresSignal.value = [];
									},
									children: "장르 초기화"
								}) : null, a("button", {
									type: "button",
									className: "toki-modal-btn primary",
									onClick: () => setGenreOpen(false),
									children: [
										"적용 완료 (",
										visibleItems.length,
										"건)"
									]
								})]
							})
						]
					})
				}) : null,
				a("div", {
					style: { minHeight: "65vh" },
					children: markList.length === 0 ? a("div", {
						className: "toki-empty-box",
						children: [
							a("div", {
								className: "toki-empty-icon",
								children: a(IconFolder, { size: 24 })
							}),
							a("div", {
								className: "toki-empty-title",
								children: "저장된 북마크가 없습니다"
							}),
							a("div", {
								className: "toki-empty-sub",
								children: "작품 상세 페이지에서 북마크 추가 버튼을 누르면 이곳에서 새 회차를 자동 추적합니다."
							})
						]
					}) : visibleItems.length === 0 ? a("div", {
						className: "toki-empty-box",
						children: [
							a("div", {
								className: "toki-empty-icon",
								children: a(IconSearch, { size: 24 })
							}),
							a("div", {
								className: "toki-empty-title",
								children: "조건에 맞는 작품이 없습니다"
							}),
							a("div", {
								className: "toki-empty-sub",
								children: "검색어나 선택한 상태·장르 필터를 조정해 보세요."
							}),
							a("button", {
								type: "button",
								className: "toki-ctrl-btn reset-btn",
								onClick: resetFilters,
								children: [a(IconRotateCcw, { size: 13 }), a("span", { children: "필터 초기화" })]
							})
						]
					}) : a("div", {
						className: `toki-card-grid ${!isCompact && viewMode === "grid" ? "mode-grid" : "mode-list"}`,
						children: visibleItems.map((m) => a(BookmarkCard, {
							item: m,
							onDelete: () => void handleDeleteBookmark(m.id, m.category),
							onRecover: () => showRecoveryModal(m.id, m.category)
						}, `${m.category}:${m.id}`))
					})
				})
			]
		});
	}
	function BookmarkCard(props) {
		const m = props.item;
		const isMissing = m.isMissing === true;
		const safeUrl = sanitizeHref(m.url);
		const safeFirstUrl = sanitizeHref(m.firstEpLink || m.url);
		const safeLastReadUrl = sanitizeHref(m.lastReadEpLink || m.url);
		const safeNextUrl = sanitizeHref(m.nextEpLink || m.url);
		const safeThumb = sanitizeImageSrc(m.thumb);
		const displayTime = m.exactUpdatedAt || m.parsedUpdatedAt;
		const siteDateText = displayTime ? formatDateTime(displayTime) : "";
		const readDateText = m.lastReadAt ? formatDateTime(m.lastReadAt) : "";
		return a("div", {
			className: `toki-card ${isMissing ? "is-missing" : m.hasNewUp ? "has-up" : m.isClr ? "is-clr" : ""}`,
			children: [a("div", {
				className: "toki-card-head",
				children: [a("a", {
					className: "toki-card-top",
					href: isMissing ? "#" : safeUrl,
					onClick: (e) => {
						if (isMissing) e.preventDefault();
					},
					children: [a("div", {
						className: "toki-thumb",
						children: safeThumb ? a("img", {
							src: safeThumb,
							alt: "",
							loading: "lazy"
						}) : a(IconBookOpen, { size: 22 })
					}), a("div", {
						className: "toki-info",
						children: [
							a("div", {
								className: "toki-title-row",
								children: [
									a("span", {
										className: `toki-badge ${m.status === "completed" ? "status-completed" : "status-ongoing"}`,
										children: m.status === "completed" ? "완결" : "연재"
									}),
									isMissing ? a("span", {
										className: "toki-missing-badge",
										children: "주소 끊김"
									}) : m.hasNewUp ? a("span", {
										className: "toki-up-badge",
										children: "UP"
									}) : m.isClr ? a("span", {
										className: "toki-clr-badge",
										children: "완독"
									}) : null,
									m.paidEps && m.paidEps.length > 0 ? a("span", {
										className: "toki-paid-pill",
										children: [a(IconLock, { size: 11 }), a("span", { children: ["유료 ", m.paidEps.length] })]
									}) : null
								]
							}),
							a("div", {
								className: "toki-title",
								children: a("span", {
									className: "title-text",
									children: m.title
								})
							}),
							m.author || m.genres ? a("div", {
								className: "toki-submeta-row",
								children: [
									m.author ? a("span", {
										className: "toki-author",
										children: m.author
									}) : null,
									m.author && m.genres ? a("span", {
										style: { color: "var(--toki-border-strong)" },
										children: "·"
									}) : null,
									m.genres ? a("span", {
										className: "toki-genre",
										children: m.genres
									}) : null
								]
							}) : null,
							a("div", {
								className: "toki-meta-box",
								children: [a("div", {
									className: "toki-meta-row",
									children: [
										a("span", {
											className: "toki-meta-label",
											children: "최신"
										}),
										a("strong", {
											className: "toki-ep-latest",
											children: m.latestEp || "없음"
										}),
										siteDateText ? a("span", {
											className: "toki-date-sub",
											children: siteDateText
										}) : null
									]
								}), a("div", {
									className: "toki-meta-row",
									children: [
										a("span", {
											className: "toki-meta-label",
											children: "열람"
										}),
										a("strong", {
											className: "toki-ep-read",
											children: m.lastReadEp || "기록없음"
										}),
										readDateText ? a("span", {
											className: "toki-date-sub",
											children: readDateText
										}) : null
									]
								})]
							})
						]
					})]
				}), a("button", {
					type: "button",
					className: "toki-card-del-btn",
					title: "북마크 삭제",
					"aria-label": "북마크 삭제",
					onClick: (e) => {
						e.preventDefault();
						e.stopPropagation();
						props.onDelete();
					},
					children: a(IconTrash, { size: 15 })
				})]
			}), a("div", {
				className: "toki-actions",
				children: isMissing ? a("button", {
					type: "button",
					className: "toki-btn toki-btn-primary",
					style: { flex: 1 },
					onClick: props.onRecover,
					children: [a(IconSearch, { size: 14 }), a("span", {
						className: "btn-label",
						children: "새 주소로 데이터 승계"
					})]
				}) : !m.lastReadEpLink && !m.lastReadEp ? a("a", {
					href: safeFirstUrl,
					className: "toki-btn toki-btn-start",
					children: [a(IconPlay, { size: 12 }), a("span", {
						className: "btn-label",
						children: "첫화부터 보기"
					})]
				}) : m.isClr ? a($, { children: [a("a", {
					href: safeLastReadUrl,
					className: "toki-btn toki-btn-secondary",
					children: a("span", {
						className: "btn-label",
						children: [
							"이어보기 (",
							m.lastReadEp,
							")"
						]
					})
				}), a("span", {
					className: "toki-btn toki-btn-done",
					"aria-disabled": "true",
					children: [a(IconCheck, { size: 13 }), a("span", {
						className: "btn-label",
						children: "정주행 완료"
					})]
				})] }) : m.nextEpLink === "#disabled" ? a($, { children: [a("a", {
					href: safeLastReadUrl,
					className: "toki-btn toki-btn-secondary",
					children: a("span", {
						className: "btn-label",
						children: [
							"이어보기 (",
							m.lastReadEp,
							")"
						]
					})
				}), a("span", {
					className: "toki-btn toki-btn-done",
					style: { cursor: "not-allowed" },
					"aria-disabled": "true",
					children: a("span", {
						className: "btn-label",
						children: m.nextEp === "다음화" ? "다음화 점검 중" : `점검 중 (${m.nextEp})`
					})
				})] }) : a($, { children: [a("a", {
					href: safeLastReadUrl,
					className: "toki-btn toki-btn-secondary",
					children: a("span", {
						className: "btn-label",
						children: [
							"이어보기 (",
							m.lastReadEp,
							")"
						]
					})
				}), a("a", {
					href: safeNextUrl,
					className: "toki-btn toki-btn-primary",
					children: [a(IconPlay, { size: 12 }), a("span", {
						className: "btn-label",
						children: m.nextEp ? m.nextEp === "다음화" ? "다음화 보기" : `다음화 보기 (${m.nextEp})` : "다음화 보기"
					})]
				})] })
			})]
		});
	}
	var unsubscribeScanListener = null;
	async function renderFavoritesPage() {
		if (!isFavoritesPage(location.pathname)) return;
		if (!document.querySelector(".at-content, main.container, .content-wrapper, main")) return;
		const emptyState = document.querySelector(".ep-empty");
		if (emptyState && emptyState.style.display !== "none") emptyState.style.display = "none";
		const legacyFavSection = document.querySelector("section.theme-bookmark-page");
		if (legacyFavSection && legacyFavSection.style.display !== "none") legacyFavSection.style.display = "none";
		const pageHeading = document.querySelector(".page-top h1, .page-title h2, .page-title a");
		if (pageHeading) pageHeading.innerHTML = "<span class=\"em\" style=\"color:#ff4757;\">★</span>로컬 북마크";
		const pageDesc = document.querySelector(".page-top .desc, .page-title .page-desc");
		if (pageDesc) pageDesc.textContent = "개인정보 보호를 위해 기기에 안전하게 저장된 트래커입니다.";
		renderFavoritesList();
		TokiStorage.setItem(DIRTY_KEY, "0");
		TokiStorage.setItem(FAV_LAST_VIEWED_KEY, Date.now().toString());
		if (TokiGist.getMode() && !TokiStore.state.isSyncing) {
			await TokiGist.checkAndRecoverSync();
			await TokiGist.pull();
			syncSignalsFromStorage();
			TokiStorage.setItem(DIRTY_KEY, "0");
		}
	}
	function renderFavoritesList() {
		const mainContainer = document.querySelector(".at-content, main.container, .content-wrapper, main");
		if (!mainContainer) return;
		let wrapper = document.getElementById(ID_BOOKMARKS_WRAPPER);
		if (!wrapper) {
			wrapper = document.createElement("div");
			wrapper.id = ID_BOOKMARKS_WRAPPER;
			mainContainer.appendChild(wrapper);
		}
		syncSignalsFromStorage();
		mountIntoShadowHost(wrapper, k$2(DashboardApp, null));
	}
	function initScanSubscriber() {
		if (unsubscribeScanListener) return;
		unsubscribeScanListener = subscribeScanEvent((msg) => {
			const showAutoNotice = TokiPreferences.getAutoScanNotice();
			if (msg.type === "PROGRESS") {
				TokiStore.state.isScanning = true;
				if (TokiStore.state.btnTimeout) {
					clearTimeout(TokiStore.state.btnTimeout);
					TokiStore.state.btnTimeout = null;
				}
				scanUiSignal.value = {
					phase: "scanning",
					label: `스캔 중 (${msg.current}/${msg.total})`,
					current: msg.current,
					total: msg.total
				};
			} else if (msg.type === "DONE") {
				TokiStore.state.isScanning = false;
				const isAuto = msg.scanType === "auto";
				const hasUpdates = (msg.count || 0) > 0 || (msg.recovered || 0) > 0;
				if (isFavoritesPage(location.pathname) && Boolean(document.getElementById("my-local-bookmarks"))) TokiStorage.setItem(DIRTY_KEY, "0");
				syncSignalsFromStorage();
				if (msg.abortedByWaf) {
					scanUiSignal.value = {
						phase: "idle",
						label: "스캔"
					};
					return;
				}
				if (hasUpdates) {
					const parts = [];
					if ((msg.count || 0) > 0) parts.push(`신규 ${msg.count}건`);
					if ((msg.recovered || 0) > 0) parts.push(`자동 복구 ${msg.recovered}건`);
					const displayStr = parts.join(" / ");
					let toastMsg = "";
					if ((msg.count || 0) > 0 && (msg.recovered || 0) > 0) toastMsg = `새로운 회차가 ${msg.count}건 업데이트되고, ${msg.recovered}건의 주소가 자동 복구되었습니다.`;
					else if ((msg.count || 0) > 0) toastMsg = `새로운 회차가 ${msg.count}건 업데이트되었습니다.`;
					else if ((msg.recovered || 0) > 0) toastMsg = `${msg.recovered}건의 주소가 자동 복구되었습니다.`;
					if (!isAuto || showAutoNotice) showToast(toastMsg, "success");
					if (TokiStore.state.btnTimeout) clearTimeout(TokiStore.state.btnTimeout);
					scanUiSignal.value = {
						phase: "done-updated",
						label: `완료! (${displayStr}) 🎉`
					};
					TokiStore.state.btnTimeout = setTimeout(() => {
						scanUiSignal.value = {
							phase: "idle",
							label: "스캔"
						};
					}, 2e3);
				} else {
					if (msg.force) showToast("모든 북마크가 최신 상태입니다.");
					else if (!isAuto && !isFavoritesPage(location.pathname)) showToast("백그라운드 북마크 스캔 완료 (최신상태 유지중)", "success");
					if (!isAuto || (msg.totalKeys || 0) > 0) {
						if (TokiStore.state.btnTimeout) clearTimeout(TokiStore.state.btnTimeout);
						scanUiSignal.value = {
							phase: "done-clean",
							label: "모두 최신입니다 ✨"
						};
						TokiStore.state.btnTimeout = setTimeout(() => {
							scanUiSignal.value = {
								phase: "idle",
								label: "스캔"
							};
						}, 3e3);
					} else scanUiSignal.value = {
						phase: "idle",
						label: "스캔"
					};
				}
			}
		});
	}
	async function routePage(force = false) {
		const pathname = location.pathname;
		if (isViewerPage(pathname)) {
			if (force || !isViewerUIApplied()) await injectViewerUI();
			return;
		}
		resetViewerRecordedPath();
		if (isDetailPage(pathname)) {
			if (force || !document.getElementById("my-local-btn")) injectManhwaButton();
		} else if (isFavoritesPage(pathname)) {
			const dirty = TokiStorage.getItem(DIRTY_KEY);
			if (force || !document.getElementById("my-local-bookmarks") || dirty !== null && dirty !== "0") await renderFavoritesPage();
		}
	}
	var currentPath = location.pathname;
	var debounceTimer = null;
	function needsDomMountForCurrentRoute(pathname) {
		if (isViewerPage(pathname)) return !isViewerUIApplied();
		if (isDetailPage(pathname)) return !document.getElementById(ID_MANHWA_BTN);
		if (isFavoritesPage(pathname)) return !document.getElementById(ID_BOOKMARKS_WRAPPER);
		return false;
	}
	function scheduleRouteCheck(force) {
		if (debounceTimer) clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => {
			const newPath = location.pathname;
			if (newPath !== currentPath) {
				currentPath = newPath;
				routePage(true);
				return;
			}
			if (force || needsDomMountForCurrentRoute(newPath)) routePage(force);
		}, 80);
	}
	var TOKI_VIEWER_NAVIGATE_EVENT = "toki:viewer-navigate";
	function setupPageObserver() {
		const nav = window.navigation;
		if (nav && typeof nav.addEventListener === "function") nav.addEventListener("navigatesuccess", () => {
			scheduleRouteCheck(true);
		});
		window.addEventListener("popstate", () => {
			scheduleRouteCheck(true);
		});
		window.addEventListener(TOKI_VIEWER_NAVIGATE_EVENT, () => {
			scheduleRouteCheck(true);
		});
		document.addEventListener(TOKI_VIEWER_NAVIGATE_EVENT, () => {
			scheduleRouteCheck(true);
		});
		const observer = new MutationObserver(() => {
			const newPath = location.pathname;
			if (newPath !== currentPath || needsDomMountForCurrentRoute(newPath)) scheduleRouteCheck(false);
		});
		if (document.body) observer.observe(document.body, {
			childList: true,
			subtree: true
		});
	}
	var TokiApp = { init: async function() {
		TokiStore.initCrossTabSync();
		bindStoreToSignals();
		initHostThemeObserver();
		ensureOverlayHostMounted();
		subscribeNotice(({ message, type }) => {
			showToast(message, type);
		});
		registerEmptyPushConfirmHandler((remoteCount) => showConfirm("⚠️ 빈 데이터 업로드 경고", `현재 로컬(기기)의 북마크가 0개이지만, 백업 서버(Gist)에는 ${remoteCount}개의 북마크가 저장되어 있습니다.\n\n정말로 서버의 백업 데이터를 모두 삭제하고 초기화하시겠습니까?`));
		initScanSubscriber();
		setupVisibilitySync();
		setupPageObserver();
		await routePage(true);
		setTimeout(() => {
			if (TokiStore.state.isScanning || scanUiSignal.value.phase === "scanning") return;
			TokiScanner.runBackgroundScan("auto");
		}, 1500);
	} };
	function setupVisibilitySync() {
		window.addEventListener("visibilitychange", () => {
			if (!TokiGist.getMode()) return;
			if (document.visibilityState === "hidden") {
				TokiStore.flushPersistence();
				if (TokiStorage.getItem("toki_unpushed_changes") === "true") TokiGist.push(true);
			} else if (document.visibilityState === "visible") TokiGist.pull().then((pulled) => {
				if (pulled) syncSignalsFromStorage();
			}).catch(() => {});
		});
	}
	TokiApp.init().catch((err) => {
		console.error("[TokiMarker] Initialization error:", err);
	});
})();
