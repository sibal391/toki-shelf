// ==UserScript==
// @name            토끼 마커
// @name:ko         토끼 마커
// @name:en         Toki Marker
// @version         261106005300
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
	_css(".my-local-fav-heart{z-index:10!important;background:#00000073!important;border-radius:50%!important;justify-content:center!important;align-items:center!important;width:38px!important;height:38px!important;padding:0!important;transition:background-color .2s,transform .2s!important;display:flex!important}@media (hover:hover){.my-local-fav-heart:hover{background:#000000a6!important;transform:scale(1.1)!important}}.my-local-fav-heart svg{transition:transform .2s,fill .2s,stroke .2s!important}.my-local-fav-heart:active svg{transform:scale(.8)!important}");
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
	var isMobile = checkIsMobile();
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
	function unpackSyncEnvelope(parsed) {
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("올바르지 않은 북마크 데이터 구조입니다.");
		const obj = parsed;
		const isEnvelope = Boolean(obj._meta && obj.bookmarks && typeof obj.bookmarks === "object");
		const meta = isEnvelope && typeof obj._meta === "object" ? obj._meta : null;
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
	var CLOCK_OFFSET_KEY = "toki_clock_offset";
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
			return `${token.slice(0, 4)}${"•".repeat(Math.min(16, token.length - 8))}${token.slice(-4)}`;
		}
	};
	function uint8ToBase64(bytes) {
		const CHUNK_SIZE = 32768;
		const chunks = [];
		for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
			const slice = bytes.subarray(i, i + CHUNK_SIZE);
			chunks.push(String.fromCharCode(...Array.from(slice)));
		}
		return btoa(chunks.join(""));
	}
	function base64ToUint8(base64) {
		const clean = base64.replace(/\s+/g, "");
		const binary = atob(clean);
		const bytes = new Uint8Array(new ArrayBuffer(binary.length));
		for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
		return bytes;
	}
	async function compressToSyncCode(jsonString) {
		const rawBytes = new TextEncoder().encode(jsonString);
		if (typeof CompressionStream !== "undefined") try {
			const cs = new CompressionStream("deflate-raw");
			const writer = cs.writable.getWriter();
			await writer.write(rawBytes);
			await writer.close();
			const compressedBuf = await new Response(cs.readable).arrayBuffer();
			return `TM1:${uint8ToBase64(new Uint8Array(compressedBuf))}`;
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
			const ds = new DecompressionStream("deflate-raw");
			const writer = ds.writable.getWriter();
			await writer.write(compressedBytes);
			await writer.close();
			const decompressedBuf = await new Response(ds.readable).arrayBuffer();
			return new TextDecoder().decode(decompressedBuf);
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
		TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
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
		const { merged, deletedAppliedCount } = TokiStore.mergeBookmarkCollections(localData, unpacked.bookmarks, {
			forceOverwrite: mode === "overwrite",
			isDelta: unpacked.isDelta,
			incomingDeleted: unpacked.tombstones
		});
		TokiStore.saveBookmarks(merged, { source: "sync" });
		const prefsUpdated = unpacked.isEnvelope ? applyImportedPreferences(unpacked.prefs) : false;
		TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
		TokiStorage.setItem(DIRTY_KEY, "1");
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
		const filename = `toki_bookmarks_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;
		TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
		return {
			filename,
			content
		};
	}
	var pushDebounceTimer = null;
	var pendingQueuedPush = false;
	var emptyPushConfirmHandler = null;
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
			}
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
		checkAndRecoverSync: async function() {
			if (!this.getMode() || !this.getToken()) return;
			if (this.isFallbackMode() && !this.isRateLimited()) {
				this.exitOfflineFallback();
				if (TokiStorage.getItem("toki_offline_dirty") === "true") {
					TokiStorage.removeItem(GIST_OFFLINE_DIRTY_KEY);
					this.push(false);
				} else await this.pull();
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
			const unpacked = unpackSyncEnvelope(await this.fetchGistFileRawObject(file));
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
			if (!this.getMode() || !this.getToken()) return false;
			TokiStore.state.isSyncing = true;
			try {
				if (this.isRateLimited()) return false;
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
						unpacked = unpackSyncEnvelope(await this.fetchGistFileRawObject(file));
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
					console.error("[TokiGist] Pull Error:", e);
					return false;
				}
			} finally {
				TokiStore.state.isSyncing = false;
			}
		},
		push: function(force = false) {
			if (!this.getMode() || !this.getToken()) return;
			if (this.isRateLimited()) {
				const diff = this.getRateLimit().reset - this.getNow();
				const mins = Math.max(0, Math.floor(diff / 6e4));
				const secs = Math.max(0, Math.floor(diff % 6e4 / 1e3));
				if (force) emitNotice(`⚠️ API 할당량 초과: 대기 중 (${mins}분 ${secs}초 남음)`, "error");
				return;
			}
			if (pushDebounceTimer) {
				clearTimeout(pushDebounceTimer);
				pushDebounceTimer = null;
			}
			const executePush = async (isManual = false) => {
				if (TokiStore.state.isPushing) {
					pendingQueuedPush = true;
					if (!isManual) {
						pushDebounceTimer = setTimeout(() => this.push(false), 3e3);
						return;
					}
				}
				if (await this._executeLocked("PUSH", async () => {
					TokiStore.state.isPushing = true;
					pendingQueuedPush = false;
					try {
						TokiStore.flushPersistence();
						if (!this.getGistId()) {
							if (!await this._corePull({
								forceOverwrite: false,
								ignoreETag: true
							})) {
								if (isManual) emitNotice("❌ Gist를 찾거나 생성할 수 없습니다.", "error");
								return;
							}
						} else {
							await this._corePull({ forceOverwrite: false });
							const localData = TokiStore.getBookmarks();
							if (CATEGORIES.reduce((sum, cat) => sum + Object.keys(localData[cat] || {}).length, 0) === 0) try {
								const file = (await this.requestRaw({ url: `https://api.github.com/gists/${this.getGistId()}` })).data?.files["toki_bookmarks_sync.json"];
								if (file) {
									const unpacked = unpackSyncEnvelope(await this.fetchGistFileRawObject(file));
									const remoteCount = CATEGORIES.reduce((sum, cat) => sum + Object.keys(unpacked.bookmarks[cat] || {}).length, 0);
									if (remoteCount > 0) {
										if (isManual && emptyPushConfirmHandler) {
											if (!await emptyPushConfirmHandler(remoteCount)) {
												emitNotice("❌ 업로드가 취소되었습니다. 서버 데이터 보호됨.", "error");
												return;
											}
										} else {
											console.warn("[TokiGist] Background push cancelled to protect non-empty remote data.");
											return;
										}
									}
								}
							} catch (remoteErr) {
								console.error("[TokiGist] Failed to verify remote bookmark count:", remoteErr);
							}
						}
						if (isManual) emitNotice("☁️ 서버에 북마크를 업로드 중...");
						const envelopeToPush = buildSyncPayload("full");
						const patchRes = await this.requestRaw({
							method: "PATCH",
							url: `https://api.github.com/gists/${this.getGistId()}`,
							data: { files: { "toki_bookmarks_sync.json": { content: JSON.stringify(envelopeToPush) } } }
						});
						if (patchRes.etag) TokiStorage.setItem("toki_gist_etag", patchRes.etag);
						if (patchRes.data?.updated_at) TokiStorage.setItem("toki_last_remote_at", patchRes.data.updated_at);
						TokiStorage.setItem("toki_dirty_count", "0");
						TokiStorage.setItem("toki_last_push_time", Date.now().toString());
						TokiStorage.setItem("toki_last_sync_at", Date.now().toString());
						TokiStorage.removeItem("toki_unpushed_changes");
						if (isManual) emitNotice("✅ 업로드 완료!", "success");
					} catch (e) {
						console.error("[TokiGist] Push Error:", e);
						if (isManual) {
							const status = e && typeof e === "object" && "status" in e ? e.status : 0;
							if (status === 429 || status === 403 && this.isRateLimited()) {
								const diff = this.getRateLimit().reset - this.getNow();
								emitNotice(`⚠️ 할당량 소진: ${Math.max(0, Math.floor(diff / 6e4))}분 ${Math.max(0, Math.floor(diff % 6e4 / 1e3))}초 후 다시 시도하세요.`, "error");
							} else emitNotice("❌ 업로드 실패: 토큰 또는 권한 확인", "error");
						}
					} finally {
						TokiStore.state.isPushing = false;
						if (pendingQueuedPush && !this.isSecurityMode()) {
							pendingQueuedPush = false;
							pushDebounceTimer = setTimeout(() => this.push(false), 1500);
						}
					}
				}, isManual) === false && !this.isSecurityMode()) pushDebounceTimer = setTimeout(() => this.push(false), 2500);
			};
			const now = Date.now();
			const lastPush = parseInt(TokiStorage.getItem("toki_last_push_time") || "0", 10) || 0;
			const MIN_PUSH_INTERVAL = 1e4;
			if (force) executePush(true);
			else {
				const remaining = MIN_PUSH_INTERVAL - (now - lastPush);
				if (remaining <= 0) pushDebounceTimer = setTimeout(() => void executePush(false), 1e3);
				else pushDebounceTimer = setTimeout(() => void executePush(false), Math.max(3e3, remaining));
			}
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
	var themeSignal = y$1("light");
	var bookmarksSignal = y$1(TokiStore.getBookmarks());
	var storeRevisionSignal = y$1(0);
	var activeTabSignal = y$1(TokiPreferences.getLastTab());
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
			if (!favLink) {
				favLink = document.createElement("a");
				favLink.className = "vw-act";
				favLink.id = ID_VIEWER_UI;
				favLink.href = "/favorites";
				favLink.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg><span>북마크</span>`;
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
		URL.revokeObjectURL(url);
		showToast("💾 JSON 파일로 백업되었습니다.", "success");
	}
	function openBackupFileImport(onSuccess) {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = ".json,.txt";
		input.onchange = (e) => {
			const file = e.target.files?.[0];
			if (!file) return;
			const reader = new FileReader();
			reader.onload = async (event) => {
				try {
					const text = event.target?.result || "";
					const action = await showImportDialog();
					if (!action) return;
					const mode = action === "overwrite" ? "overwrite" : "smart_merge";
					const result = await importSyncText(text, mode);
					syncSignalsFromStorage();
					if (TokiGist.getMode() && !TokiGist.isSecurityMode()) TokiGist.push(true);
					showToast(mode === "overwrite" ? `✅ 덮어쓰기 완료 (총 ${result.totalWorkCount}개 작품)` : `✅ 스마트 병합 완료 (반영 ${result.importedWorkCount}건 / 총 ${result.totalWorkCount}개 작품)`, "success");
					if (onSuccess) onSuccess();
				} catch (err) {
					console.error("[Backup] File import failed:", err);
					showToast(`❌ 올바르지 않은 백업 파일입니다: ${err instanceof Error ? err.message : "파싱 오류"}`, "error");
				}
			};
			reader.readAsText(file);
		};
		input.click();
	}
	var ID_CONTINUE_CTA = "toki-continue-cta";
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
				if (isLegacyTheme) {
					localBtn.className = "btn btn-white btn-sm";
					localBtn.style.marginRight = "4px";
				} else {
					localBtn.className = "cta cta-fav";
					localBtn.style.border = isNovel ? "1px solid var(--toki-border)" : "none";
				}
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
						continueCta.innerHTML = `<i class="fa fa-play"></i> 이어보기 (${escapeHtml(epText)})`;
					} else {
						continueCta.className = isNovel ? "cta nd-primary" : "cta cta-primary";
						continueCta.innerHTML = `<span class="ic">▶</span><span class="t">이어보기</span><span class="s">${escapeHtml(epText)}</span>`;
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
			thumbBtn.style.border = "none";
			thumbBtn.style.cursor = "pointer";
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
					localBtn.innerHTML = `<i class="fa fa-bookmark"></i> <span>${isMarked ? "북마크 취소" : "북마크 추가"}</span>`;
				} else if (isNovel) {
					localBtn.className = "cta cta-fav";
					localBtn.innerHTML = `
          <span class="ic">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="${isMarked ? "#ff4757" : "none"}" stroke="${isMarked ? "#ff4757" : "currentColor"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
          </span>
          <span class="t">${isMarked ? "북마크 완료" : "북마크"}</span>
        `;
					localBtn.style.color = isMarked ? "#ff4757" : "inherit";
					localBtn.style.backgroundColor = isMarked ? "rgba(255, 71, 87, 0.05)" : "transparent";
					localBtn.style.border = isMarked ? "1px solid #ff4757" : "1px solid var(--toki-border)";
				} else {
					localBtn.className = isMarked ? "cta cta-primary" : "cta cta-ghost";
					localBtn.innerHTML = `<span class="ic">${isMarked ? "⭐" : "☆"}</span><span class="t">${isMarked ? "북마크 취소" : "북마크 추가"}</span>`;
					localBtn.style.backgroundColor = isMarked ? "#ff4757" : "";
					localBtn.style.color = isMarked ? "#ffffff" : "";
					localBtn.style.border = isMarked ? "none" : "";
				}
			}
			if (thumbBtn) thumbBtn.innerHTML = isMarked ? `
          <svg width="22" height="22" viewBox="0 0 24 24" fill="#ffd700" stroke="#ffd700" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
          </svg>
        ` : `
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
          </svg>
        `;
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
	var marker_default = ":host,.toki-shadow-root,[data-theme=light]{--toki-bg:#fff;--toki-bg-sub:#f8f9fa;--toki-bg-input:#fff;--toki-border:#e9ecef;--toki-border-light:#eee;--toki-border-dashed:#dcdde1;--toki-text:#2d3436;--toki-text-sub:#636e72;--toki-text-muted:#a4b0be;--toki-text-label:#b2bec3;--toki-card-shadow:0 1px 3px #0000000a;--toki-highlight-bg:#ffebeb;--toki-highlight-border:#fcc;--toki-empty-bg:#f8f9fa;--toki-delete-bg:#f1f2f6;--toki-clr-pin-bg:#f1f2f6;--toki-clr-pin-border:#dfe6e9;--toki-clr-pin-hover:#e2e6e9;--toki-clr-card-bg:#f1f5f9;--toki-clr-card-border:#cbd5e1;--toki-pin-bg:#ffebeb;--toki-pin-hover:#ffe3e3;--toki-genre-bg:#f8f9fa;--toki-genre-border:#e9ecef;--toki-genre-hover:#e2e6e9;--toki-filter-bg:#fff;--toki-filter-border:#dcdde1;--toki-filter-hover:#f1f2f6;--toki-dropdown-bg:white;--toki-dropdown-shadow:0 4px 12px #00000026;--toki-done-bg:#64748b;--toki-done-text:#fff;--toki-modal-bg:#fff;--toki-modal-cancel:#dfe6e9;--toki-missing-bg:#ff6b811a;--toki-missing-border:#ff4757}.toki-shadow-root[data-theme=dark],[data-theme=dark]{--toki-bg:#1e1e2e;--toki-bg-sub:#181825;--toki-bg-input:#11111b;--toki-border:#313244;--toki-border-light:#313244;--toki-border-dashed:#45475a;--toki-text:#cdd6f4;--toki-text-sub:#a6adc8;--toki-text-muted:#6c7086;--toki-text-label:#585b70;--toki-card-shadow:0 1px 3px #0000004d;--toki-highlight-bg:#3b1c2a;--toki-highlight-border:#5a3040;--toki-empty-bg:#181825;--toki-delete-bg:#313244;--toki-clr-pin-bg:#313244;--toki-clr-pin-border:#45475a;--toki-clr-pin-hover:#45475a;--toki-clr-card-bg:#1e293b;--toki-clr-card-border:#334155;--toki-pin-bg:#3b1c2a;--toki-pin-hover:#3a2030;--toki-genre-bg:#181825;--toki-genre-border:#313244;--toki-genre-hover:#45475a;--toki-filter-bg:#1e1e2e;--toki-filter-border:#45475a;--toki-filter-hover:#313244;--toki-dropdown-bg:#1e1e2e;--toki-dropdown-shadow:0 4px 12px #00000080;--toki-done-bg:#475569;--toki-done-text:#f8fafc;--toki-modal-bg:#1e1e2e;--toki-modal-cancel:#313244;--toki-missing-bg:#ff475724;--toki-missing-border:#ff4757}.toki-shadow-root,.toki-shadow-root *,.toki-shadow-root :before,.toki-shadow-root :after{box-sizing:border-box}.toki-shadow-root{color:var(--toki-text);font-family:-apple-system,BlinkMacSystemFont,Pretendard,Noto Sans KR,Malgun Gothic,Segoe UI,Roboto,sans-serif;line-height:1.4}.toki-shadow-root button,.toki-shadow-root input,.toki-shadow-root select,.toki-shadow-root textarea{font-family:inherit}@keyframes pulseUP{0%{transform:scale(1);box-shadow:0 0 #ff4757b3}70%{transform:scale(1.05);box-shadow:0 0 0 4px #ff475700}to{transform:scale(1);box-shadow:0 0 #ff475700}}@keyframes toastFadeIn{0%{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}@keyframes modalFadeIn{0%{opacity:0}to{opacity:1}}@keyframes modalSlideIn{0%{opacity:0;transform:translateY(-20px)}to{opacity:1;transform:translateY(0)}}@keyframes sheetSlideUp{0%{opacity:0;transform:translateY(28px)}to{opacity:1;transform:translateY(0)}}@keyframes alertPulse{0%{border-color:#ff475766;box-shadow:0 0 #ff475733}50%{border-color:#ff4757;box-shadow:0 0 0 4px #ff475700}to{border-color:#ff475766;box-shadow:0 0 #ff475700}}@keyframes spin{to{transform:rotate(360deg)}}@keyframes toki-spin{to{transform:rotate(360deg)}}.toki-up-badge{color:#fff;white-space:nowrap;background-color:#ff4757;border-radius:4px;flex-shrink:0;justify-content:center;align-items:center;height:18px;padding:0 5px;font-size:11px;font-weight:900;line-height:1;animation:2s infinite pulseUP;display:inline-flex}.toki-clr-badge{background-color:var(--toki-done-bg);color:var(--toki-done-text);white-space:nowrap;border-radius:4px;flex-shrink:0;justify-content:center;align-items:center;height:18px;padding:0 5px;font-size:11px;font-weight:900;line-height:1;display:inline-flex}.toki-missing-badge{color:#fff;white-space:nowrap;background-color:#ff4757;border-radius:4px;flex-shrink:0;justify-content:center;align-items:center;height:18px;margin-right:6px;padding:0 5px;font-size:11px;font-weight:900;line-height:1;display:inline-flex}.toki-card{background:var(--toki-bg);border:1px solid var(--toki-border-light);box-shadow:var(--toki-card-shadow);border-radius:8px;flex-direction:column;gap:12px;margin-bottom:12px;padding:12px;display:flex}.toki-card.has-up{background:var(--toki-highlight-bg);border-color:var(--toki-highlight-border)}.toki-card.is-clr{background:var(--toki-clr-card-bg);border-color:var(--toki-clr-card-border)}.toki-card.is-missing{background:var(--toki-missing-bg);border-color:var(--toki-missing-border);animation:2.5s infinite alertPulse}.toki-recovery-modal{background:var(--toki-modal-bg);text-align:left;border-radius:12px;width:400px;max-width:90%;padding:24px;animation:.3s forwards modalSlideIn;box-shadow:0 10px 25px #0003}.toki-recovery-modal .toki-spinner{border:4px solid var(--toki-border);border-top-color:#ff4757;border-radius:50%;width:40px;height:40px;margin:20px auto;animation:1s linear infinite spin}.toki-recovery-item{border:1px solid var(--toki-border);cursor:pointer;background:var(--toki-bg-sub);border-radius:8px;align-items:center;gap:12px;margin-bottom:8px;padding:12px;transition:all .2s;display:flex}@media (hover:hover){.toki-recovery-item:hover{background:#ff47570d;border-color:#ff4757;transform:translateY(-2px)}}.toki-control-bar{background:var(--toki-bg-sub);border:1px solid var(--toki-border);box-shadow:var(--toki-card-shadow);border-radius:8px;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin:15px 0 25px;padding:12px 16px;display:flex}.toki-card-top{color:inherit;align-items:center;text-decoration:none;display:flex}.toki-thumb{background:var(--toki-delete-bg);border-radius:6px;flex-shrink:0;width:80px;height:100px;overflow:hidden}.toki-thumb img{object-fit:cover;width:100%;height:100%}.toki-info{flex-direction:column;justify-content:center;width:100%;padding-left:15px;display:flex}.toki-title{color:var(--toki-text);word-break:keep-all;align-items:center;gap:6px;margin-bottom:4px;font-size:16px;font-weight:800;line-height:1.4;display:flex}.toki-title .title-text{flex:1}.toki-genre{color:var(--toki-text-muted);margin-bottom:4px;font-size:11.5px;font-weight:500}.toki-author{color:var(--toki-text-sub);margin-bottom:4px;font-size:12px;font-weight:600}.toki-meta-box{flex-direction:column;gap:4px;display:flex}.toki-meta-row{color:var(--toki-text-sub);align-items:center;font-size:13px;display:flex}.toki-date-sub{color:var(--toki-text-muted);margin-left:6px;font-size:11px}.toki-actions{gap:8px;width:100%;display:flex}.toki-btn{text-align:center;cursor:pointer;border:none;border-radius:6px;justify-content:center;align-items:center;padding:10px 0;font-size:13px;font-weight:700;text-decoration:none;transition:filter .2s;display:flex}@media (hover:hover){.toki-btn:hover{filter:brightness(.95);color:#fff}}.toki-toast-container{z-index:2147483646;pointer-events:none;flex-direction:column-reverse;align-items:center;gap:10px;display:flex;position:fixed;bottom:20px;left:50%;transform:translate(-50%)}.toki-toast{color:#fff;pointer-events:none;-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);white-space:nowrap;text-align:center;background:#2d3436f2;border:1px solid #ffffff1a;border-radius:50px;width:max-content;min-width:160px;padding:12px 24px;font-size:14px;font-weight:700;transition:opacity .2s,transform .2s;animation:.3s ease-out toastFadeIn;box-shadow:0 4px 15px #0003}.toki-toast.success{background:#00b894f2}.toki-toast.error{background:#ff4757f2}.toki-toast.hiding{opacity:0;transform:translateY(10px)}.toki-modal-backdrop{z-index:2147483645;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);background:#00000080;justify-content:center;align-items:center;width:100%;height:100%;animation:.2s modalFadeIn;display:flex;position:fixed;top:0;left:0}.toki-modal{background:var(--toki-modal-bg);text-align:center;border-radius:12px;width:320px;max-width:90%;padding:24px;animation:.3s forwards modalSlideIn;box-shadow:0 10px 25px #0003}.toki-modal-title{color:var(--toki-text);margin-bottom:10px;font-size:18px;font-weight:800}.toki-modal-desc{color:var(--toki-text-sub);white-space:pre-line;margin-bottom:20px;font-size:14px;line-height:1.5}.toki-modal-btns{justify-content:center;gap:10px;display:flex}.toki-modal-btn{cursor:pointer;border:none;border-radius:8px;flex:1;padding:10px;font-size:14px;font-weight:700}.toki-modal-btn.cancel{color:#2d3436;background:#dfe6e9}@media (hover:hover){.toki-modal-btn.cancel:hover{background:#b2bec3}}.toki-modal-btn.confirm{color:#fff;background:#ff4757}.toki-modal-btn.primary{color:#fff;background:#0984e3}.toki-filter-bar{flex-wrap:wrap;align-items:center;gap:8px;display:flex}.toki-filter-btn{cursor:pointer;border:1px solid var(--toki-filter-border);background:var(--toki-filter-bg);color:var(--toki-text-sub);-webkit-user-select:none;user-select:none;border-radius:20px;align-items:center;gap:6px;padding:6px 12px;font-size:13px;font-weight:700;transition:all .2s;display:flex}@media (hover:hover){.toki-filter-btn:hover{background:var(--toki-filter-hover)}}.toki-filter-btn.active{color:#fff;background:#0984e3;border-color:#0984e3}.toki-filter-btn.reset{color:#fff;background:#ff7675;border-color:#ff7675}@media (hover:hover){.toki-filter-btn.reset:hover{background:#d63031}}.toki-dropdown{position:relative}.toki-dropdown-menu{background:var(--toki-dropdown-bg);border:1px solid var(--toki-filter-border);box-shadow:var(--toki-dropdown-shadow);z-index:100;border-radius:8px;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:6px;width:600px;max-width:90vw;max-height:400px;margin-top:5px;padding:12px;display:none;position:absolute;top:100%;left:0;overflow-y:auto}.toki-dropdown-menu.show{display:grid}.toki-genre-item{cursor:pointer;background:var(--toki-genre-bg);border:1px solid var(--toki-genre-border);color:var(--toki-text-sub);border-radius:6px;justify-content:center;align-items:center;gap:4px;padding:6px 8px;font-size:12px;font-weight:700;transition:all .15s;display:flex}@media (hover:hover){.toki-genre-item:hover{background:var(--toki-genre-hover)}}.toki-genre-item.active{color:#fff;background:#0984e3;border-color:#0984e3}.toki-genre-item.active .chk{display:inline-block}.toki-genre-item .chk{margin-right:2px;display:none}.toki-mode-btn{cursor:pointer;color:#fff;-webkit-user-select:none;user-select:none;background:#2d3436;border:1px solid #2d3436;border-radius:20px;align-items:center;gap:6px;padding:6px 12px;font-size:13px;font-weight:900;transition:all .2s;display:flex}@media (hover:hover){.toki-mode-btn:hover{background:#636e72;border-color:#636e72}}.toki-mode-btn.or-mode{background:#00b894;border-color:#00b894}@media (hover:hover){.toki-mode-btn.or-mode:hover{background:#55efc4;border-color:#55efc4}}.toki-pin-toggle{color:#ff4757;cursor:pointer;background:var(--toki-pin-bg);border:1px solid var(--toki-highlight-border);-webkit-user-select:none;user-select:none;border-radius:6px;align-items:center;gap:4px;padding:6px 10px;font-size:13px;font-weight:800;transition:all .2s;display:flex}@media (hover:hover){.toki-pin-toggle:hover{background:var(--toki-pin-hover)}}.toki-pin-toggle input{cursor:pointer;margin:0}.toki-pin-toggle.clr-pin{color:var(--toki-text-sub);background:var(--toki-clr-pin-bg);border-color:var(--toki-clr-pin-border)}@media (hover:hover){.toki-pin-toggle.clr-pin:hover{background:var(--toki-clr-pin-hover)}}.toki-pin-toggle:has(input:checked){background:#ff47570d;border-color:#ff4757}.toki-pin-toggle.clr-pin:has(input:checked){background:#00b8940d;border-color:#00b894}.toki-sync-modal-bg{z-index:2147483644;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);background:#0009;justify-content:center;align-items:center;width:100%;height:100%;animation:.2s modalFadeIn;display:flex;position:fixed;top:0;left:0}.toki-sync-modal-box{background:var(--toki-modal-bg);border-radius:16px;width:380px;max-width:90%;padding:28px;animation:.3s forwards modalSlideIn;position:relative;box-shadow:0 15px 35px #0000004d}.toki-unified-sync-modal{text-align:left;width:500px;max-width:94%;max-height:92vh;padding:22px;overflow-y:auto}.toki-sync-title{color:var(--toki-text);flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;font-size:19px;font-weight:900;display:flex}.status-toggle{color:#636e72;cursor:pointer;-webkit-user-select:none;user-select:none;white-space:nowrap;background:#dfe6e9;border:1px solid #b2bec3;border-radius:20px;padding:4px 12px;font-size:11px;font-weight:800;transition:all .2s}@media (hover:hover){.status-toggle:hover{color:#2d3436;background:#b2bec3}}.status-toggle.on{color:#fff;background:#00b894;border-color:#00b894}@media (hover:hover){.status-toggle.on:hover{background:#00a383}}.toki-sync-section{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:12px;margin-bottom:12px;padding:14px;transition:opacity .2s}.toki-sync-section-header{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;display:flex}.toki-sync-section-title{color:var(--toki-text);font-size:13.5px;font-weight:900}.toki-sync-section-sub{color:var(--toki-text-sub);font-size:11px;font-weight:600}.toki-sync-input{border:1px solid var(--toki-filter-border);background:var(--toki-bg-input);width:100%;color:var(--toki-text);border-radius:8px;margin-bottom:20px;padding:12px;font-family:monospace;font-size:13px}.toki-sync-btn{cursor:pointer;background:var(--toki-bg);color:var(--toki-text);border:1px solid var(--toki-filter-border);border-radius:8px;padding:12px 5px;font-size:12.5px;font-weight:800;transition:all .2s}.toki-sync-btn.primary{color:#fff;background:#0984e3;border-color:#0984e3}.toki-sync-btn.success{color:#fff;background:#00b894;border-color:#00b894}.toki-sync-btn.cancel{background:var(--toki-modal-cancel);color:var(--toki-text);border:1px solid var(--toki-border)}@media (hover:hover){.toki-sync-btn:hover{opacity:.92;transform:translateY(-1px)}}.toki-sync-btn:disabled{opacity:.5;cursor:not-allowed;transform:none}.toki-sec-banner{background:var(--toki-bg-sub);border:1px solid var(--toki-border);text-align:left;border-radius:10px;margin-bottom:14px;padding:9px 12px;transition:all .2s}.toki-sec-banner.active{background:#e67e2214;border-color:#e67e22}.toki-transfer-field{margin-bottom:8px}.toki-transfer-label-row{justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;display:flex}.toki-transfer-label{color:var(--toki-text);margin:0;font-size:12px;font-weight:800;display:block}.toki-transfer-hint{color:var(--toki-text-sub);margin-top:6px;font-size:11.5px;line-height:1.4}.toki-transfer-textarea{border:1px solid var(--toki-filter-border);background:var(--toki-bg-input);width:100%;height:88px;color:var(--toki-text);resize:vertical;word-break:break-all;border-radius:8px;margin-bottom:0;padding:10px;font-family:monospace;font-size:12px}.toki-transfer-textarea:focus{border-color:#0984e3;outline:none}.toki-transfer-stats{color:#00b894;background:#00b89414;border:1px solid #00b8944d;border-radius:6px;margin-bottom:10px;padding:8px 10px;font-size:12px;line-height:1.4}.toki-transfer-btn-row{gap:8px;margin-top:4px;display:flex}.toki-transfer-btn-row .btn-merge{flex:1.4;padding:9px 8px}.toki-transfer-btn-row .btn-sub{flex:.8;padding:9px 6px}.toki-transfer-check{color:var(--toki-text-sub);cursor:pointer;-webkit-user-select:none;user-select:none;align-items:center;gap:6px;margin:4px 0 8px;font-size:12px;font-weight:700;display:flex}.toki-mini-btn{border:1px solid var(--toki-filter-border);background:var(--toki-bg);color:var(--toki-text);cursor:pointer;border-radius:6px;padding:4px 10px;font-size:11.5px;font-weight:800}@media (hover:hover){.toki-mini-btn:hover{color:#0984e3;border-color:#0984e3}}.toki-sheet-handle{display:none}.toki-export-controls{align-items:center;gap:8px;display:flex}.toki-export-select{flex:1;min-width:0;margin-bottom:0;padding:8px 10px;font-family:inherit;font-size:12.5px;font-weight:700}.toki-export-btn-group{flex-shrink:0;gap:8px;display:flex}.toki-export-btn-group .toki-sync-btn{white-space:nowrap;padding:8px 12px}.toki-gist-controls{align-items:center;gap:8px;margin-bottom:8px;display:flex}.toki-gist-controls .toki-token-field{flex:1;min-width:0;margin-bottom:0;padding:9px 10px}.toki-gist-action-group{flex-shrink:0;gap:8px;display:flex}.toki-gist-action-group .toki-sync-btn{white-space:nowrap;padding:9px 12px}.toki-sync-footer{justify-content:space-between;align-items:center;gap:10px;padding-top:4px;display:flex}.toki-sync-footer .toki-close-btn{padding:9px 24px}.toki-stats-grid{grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:15px;padding:0 5px;display:grid}.toki-stat-item{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:10px;flex-direction:column;justify-content:center;align-items:center;gap:4px;padding:10px 5px;display:flex}.toki-stat-item .label{color:var(--toki-text-muted);font-size:11px;font-weight:800}.toki-stat-item .value{color:var(--toki-text);font-size:15px;font-weight:900}.toki-pc .toki-card{border-radius:8px;transition:all .2s}@media (hover:hover){.toki-pc .toki-card:hover{border-color:#0984e3;transform:translateY(-2px);box-shadow:0 4px 12px #0000001a}}.toki-pc .toki-actions{gap:10px;width:100%;margin-top:5px;display:flex}.toki-pc .toki-btn-main,.toki-pc .toki-btn-sub{flex:1}.toki-pc .toki-btn-del{background:var(--toki-delete-bg);color:var(--toki-text-sub);flex:0 0 85px}.toki-pc .toki-title .title-text{flex:none}.toki-mobile .toki-category-tabs{border-radius:10px;gap:6px;margin-bottom:12px;padding:4px}.toki-mobile .toki-tab-btn{border-radius:8px;gap:4px;padding:10px 4px;font-size:13px}.toki-mobile .tab-badge.has-up{padding:1px 4px;font-size:9.5px}.toki-mobile .toki-stats-grid{grid-template-columns:repeat(4,1fr)}.toki-mobile .toki-stat-item.total{flex-direction:row;grid-column:span 4;justify-content:space-between;padding:12px 20px}.toki-mobile .toki-control-bar{border-radius:12px;flex-direction:column;align-items:stretch;gap:12px;margin:10px 0;padding:14px}.toki-mobile .toki-filter-bar{grid-template-columns:repeat(4,1fr);gap:8px;display:grid}.toki-mobile .toki-filter-btn,.toki-mobile .toki-mode-btn,.toki-mobile .toki-dropdown{justify-content:center;width:100%;padding:10px 0;font-size:12px}.toki-mobile .toki-dropdown{grid-column:span 2}.toki-mobile .state-toggle{grid-column:span 1}.toki-mobile .toki-sort-row{border-top:1px dashed var(--toki-border);flex-direction:column;gap:10px;padding-top:5px;display:flex}.toki-mobile .toki-sort-main{align-items:center;gap:8px;display:flex}.toki-mobile .toki-sort-select{border:1px solid var(--toki-filter-border);background:var(--toki-bg-input);height:44px;color:var(--toki-text);border-radius:6px;flex:1;padding:0 10px;font-weight:700}.toki-mobile .toki-sort-dir-btn{background:var(--toki-bg);border:1px solid var(--toki-filter-border);width:100px;height:44px;color:var(--toki-text)}.toki-mobile .toki-pin-group{grid-template-columns:1fr 1fr;gap:8px;display:grid}.toki-mobile .toki-pin-toggle{border-width:2px;justify-content:center;height:48px;padding:12px;font-size:12px}.toki-mobile .toki-pin-toggle input{width:18px;height:18px}.toki-mobile .toki-sync-group{flex-direction:column;gap:8px;display:flex}.toki-mobile .toki-action-row{grid-template-columns:1fr 1fr;gap:8px;display:grid}.toki-mobile .toki-action-row button{color:#fff;cursor:pointer;border:none;border-radius:8px;width:100%;height:48px;margin:0;font-size:13px;font-weight:800}.toki-mobile button,.toki-mobile .toki-btn,.toki-mobile .toki-pin-toggle,.toki-mobile select{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:transform .2s cubic-bezier(.25,1,.5,1),opacity .2s}@media (hover:none){.toki-mobile button:active,.toki-mobile .toki-btn:active,.toki-mobile .toki-pin-toggle:active{opacity:.7;transition:transform 50ms,opacity 50ms;transform:scale(.95)}.toki-scan-btn:active{opacity:1;transform:none}}.toki-scan-btn{will-change:transform;-webkit-user-select:none;user-select:none;touch-action:manipulation;background-color:#0984e3;transition:transform .4s cubic-bezier(.25,1,.5,1),background-color .4s;box-shadow:0 2px 5px #0984e34d}.toki-scan-btn.pressing{background-color:#0652dd;transform:scale(.95)}.toki-scan-btn .scan-icon{transition:transform 1s linear;display:inline-block}.toki-scan-btn.pressing .scan-icon{transform:rotate(360deg)}.toki-scan-btn.scanning .scan-icon{animation:1s linear infinite toki-spin}.toki-scan-btn .btn-text{transition:opacity .2s;display:inline-block}.toki-mobile .toki-card{border-radius:12px;padding:12px}.toki-mobile .toki-thumb{width:75px;height:100px}.toki-mobile .toki-title{font-size:16px;line-height:1.4}.toki-mobile .toki-actions{align-items:stretch;gap:8px;margin-top:12px;display:flex}.toki-mobile .toki-actions .toki-btn{border-radius:10px;height:52px;margin:0;padding:14px 0;font-size:12px}.toki-mobile .toki-actions .toki-btn-main,.toki-mobile .toki-actions .toki-btn-sub{flex:1}.toki-mobile .toki-actions .toki-btn-del{background:var(--toki-delete-bg);border:1px solid var(--toki-border);color:var(--toki-text-sub);flex:0 0 75px;font-weight:700}.toki-mobile .toki-dropdown-menu{z-index:2147483643;border-radius:24px;grid-template-columns:repeat(2,1fr);gap:12px;width:90%;max-width:420px;max-height:85vh;padding:24px;position:fixed;top:50%;left:50%;overflow-y:auto;transform:translate(-50%,-50%);box-shadow:0 0 0 9999px #000000bf,0 25px 50px #00000080}.toki-mobile .toki-genre-item{border-radius:10px;padding:14px 8px;font-size:14px}.toki-mobile-close{color:#fff;text-align:center;cursor:pointer;background:#2d3436;border-radius:12px;grid-column:1/-1;margin-top:15px;padding:16px;font-size:15px;font-weight:800;box-shadow:0 4px 10px #0003}.toki-mobile .toki-sync-modal-bg{align-items:flex-end}.toki-mobile .toki-unified-sync-modal{width:100%;max-width:100%;max-height:90vh;padding:14px 16px calc(18px + env(safe-area-inset-bottom,0px)) 16px;overscroll-behavior:contain;border-radius:20px 20px 0 0;animation:.25s cubic-bezier(.22,1,.36,1) forwards sheetSlideUp}.toki-mobile .toki-sheet-handle{background:var(--toki-border-dashed);border-radius:999px;width:42px;height:4px;margin:0 auto 12px;display:block}.toki-mobile .toki-sync-title{margin-bottom:10px;font-size:17px}.toki-mobile .toki-sync-title .toki-pin-toggle{border-width:1.5px;border-radius:19px;height:38px;padding:0 12px;font-size:12px}.toki-mobile .toki-sync-section{border-radius:14px;margin-bottom:12px;padding:14px}.toki-mobile .toki-export-controls{flex-direction:column;align-items:stretch;gap:8px}.toki-mobile .toki-export-select{border-radius:10px;width:100%;height:46px;padding:0 12px;font-size:13.5px}.toki-mobile .toki-export-btn-group{grid-template-columns:1.35fr 1fr;gap:8px;width:100%;display:grid}.toki-mobile .toki-export-btn-group .toki-sync-btn{border-radius:10px;height:46px;padding:0 10px;font-size:13px}.toki-mobile .toki-mini-btn{border-radius:8px;min-height:36px;padding:6px 12px;font-size:12px}.toki-mobile .toki-transfer-textarea{border-radius:10px;height:92px;padding:10px 12px;font-size:13px}.toki-mobile .toki-transfer-check{min-height:38px;padding:4px 2px;font-size:12.5px}.toki-mobile .toki-transfer-check input{width:18px;height:18px}.toki-mobile .toki-transfer-btn-row{grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;display:grid}.toki-mobile .toki-transfer-btn-row .btn-merge{border-radius:10px;grid-column:1/-1;height:48px;padding:0 12px;font-size:14px}.toki-mobile .toki-transfer-btn-row .btn-sub{border-radius:10px;height:44px;padding:0 10px;font-size:13px}.toki-mobile .status-toggle{border-radius:17px;align-items:center;min-height:34px;padding:0 12px;font-size:11.5px;display:inline-flex}.toki-mobile .toki-gist-controls{flex-direction:column;align-items:stretch;gap:8px}.toki-mobile .toki-gist-controls .toki-token-field{border-radius:10px;width:100%;height:46px;padding:0 12px;font-size:13.5px}.toki-mobile .toki-gist-action-group{grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;width:100%;display:grid}.toki-mobile .toki-gist-action-group .toki-sync-btn{border-radius:10px;height:46px;padding:0 12px;font-size:13.5px}.toki-mobile .toki-sync-footer{grid-template-columns:1.35fr 1fr;gap:8px;padding-top:6px;display:grid}.toki-mobile .toki-sync-footer .toki-pin-toggle{border-width:1.5px;border-radius:10px;justify-content:center;height:46px;padding:0 10px;font-size:12.5px}.toki-mobile .toki-sync-footer .toki-close-btn{border-radius:10px;width:100%;height:46px;padding:0;font-size:14px}.toki-mobile .toki-modal{border-radius:16px;width:340px;max-width:92%;padding:22px 18px}.toki-mobile .toki-modal-btn{border-radius:10px;min-height:46px;font-size:14px}.toki-sort-item{cursor:pointer;color:var(--toki-text-sub);border-radius:6px;padding:10px 15px;font-size:13px;font-weight:700;transition:all .2s}@media (hover:hover){.toki-sort-item:hover{background:var(--toki-bg-sub);color:#0984e3}}.toki-sort-item.active{color:#fff;background:#0984e3}.toki-search-wrap{background:var(--toki-bg-input);border:1px solid var(--toki-filter-border);border-radius:6px;align-items:center;height:34px;padding:0 10px;transition:border-color .2s,box-shadow .2s;display:flex;position:relative}.toki-search-wrap:focus-within{border-color:#0984e3;box-shadow:0 0 0 3px #0984e326}.toki-search-icon{color:var(--toki-text-muted);-webkit-user-select:none;user-select:none;margin-right:8px;font-size:13px}.toki-search-input{color:var(--toki-text);background:0 0;border:none;outline:none;width:180px;height:100%;padding:0;font-size:13px;font-weight:600}.toki-search-input::placeholder{color:var(--toki-text-muted);font-weight:500}.toki-search-clear{color:var(--toki-text-muted);cursor:pointer;background:0 0;border:none;justify-content:center;align-items:center;margin-left:6px;padding:0 4px;font-size:12px;font-weight:700;transition:color .2s;display:flex}@media (hover:hover){.toki-search-clear:hover{color:#ff4757}}.toki-mobile .toki-search-wrap{border-radius:8px;width:100%;height:44px;margin-bottom:8px}.toki-mobile .toki-search-input{width:100%;font-size:14px}.toki-mobile .toki-search-icon{font-size:15px}.toki-mobile .toki-search-clear{padding:0 8px;font-size:14px}.toki-category-tabs{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:12px;gap:12px;margin-bottom:20px;padding:6px;display:flex}.toki-tab-btn{color:var(--toki-text-sub);cursor:pointer;background:0 0;border:none;border-radius:9px;flex:1;justify-content:center;align-items:center;gap:8px;padding:12px 16px;font-size:14.5px;font-weight:800;transition:all .25s cubic-bezier(.4,0,.2,1);display:flex}@media (hover:hover){.toki-tab-btn:hover{background:var(--toki-bg);color:var(--toki-text);transform:translateY(-1px)}}.toki-tab-btn.active{color:#0984e3;background:#0984e31f;border:1px solid #0984e366;box-shadow:0 4px 12px #0984e333}.tab-badge{background:var(--toki-border);color:var(--toki-text-muted);border-radius:10px;padding:2px 6px;font-size:10px;font-weight:900;display:none}.tab-badge.has-up{color:#fff;background:#ff4757;border-radius:10px;justify-content:center;align-items:center;font-size:10.5px;animation:2s infinite pulseUP;display:inline-flex;box-shadow:0 2px 6px #ff475766}";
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
		new MutationObserver(() => {
			const next = detectHostTheme();
			if (themeSignal.value !== next) themeSignal.value = next;
		}).observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["data-theme", "class"]
		});
	}
	function ShadowShell(props) {
		const theme = themeSignal.value;
		return a("div", {
			className: `toki-shadow-root ${isMobile ? "toki-mobile" : "toki-pc"}`,
			"data-theme": theme,
			children: [a("style", { children: marker_default }), props.children]
		});
	}
	function mountIntoShadowHost(hostElement, vnode) {
		const shadow = hostElement.shadowRoot ?? hostElement.attachShadow({ mode: "open" });
		Q(a(ShadowShell, { children: vnode }), shadow);
		return shadow;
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
		if (errObj.status === 401) return "❌ 인증 실패: 유효하지 않거나 만료된 GitHub 토큰입니다.";
		if (errObj.status === 403) return TokiGist.isRateLimited() ? "⚠️ GitHub API 호출 한도가 일시 소진되었습니다. 잠시 후 다시 시도하세요." : "❌ 권한 거부(403): 토큰에 gist 권한(Scope)이 체크되어 있는지 확인하세요.";
		if (errObj.status === 429) return "⚠️ 요청이 너무 많습니다(429). 잠시 후 다시 시도하세요.";
		return `❌ 연결 오류: ${errObj.message || "토큰 권한 또는 네트워크 상태를 확인하세요."}`;
	}
	async function copyTextToClipboard(text) {
		if (navigator.clipboard?.writeText) try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {}
		try {
			return document.execCommand("copy");
		} catch {
			return false;
		}
	}
	function SyncCenterModal() {
		if (!syncModalOpenSignal.value) return null;
		return a(SyncCenterModalBody, { onClose: () => syncModalOpenSignal.value = false });
	}
	function SyncCenterModalBody(props) {
		storeRevisionSignal.value;
		const isSecMode = securityModeSignal.value;
		const isSync = syncEnabledSignal.value;
		const [scope, setScope] = d$2("delta_auto");
		const [syncText, setSyncText] = d$2("");
		const [exportStats, setExportStats] = d$2(null);
		const [autoPushAfterImport, setAutoPushAfterImport] = d$2(true);
		const [tokenInput, setTokenInput] = d$2("");
		const [isConnecting, setIsConnecting] = d$2(false);
		const [autoNotice, setAutoNotice] = d$2(() => TokiPreferences.getAutoScanNotice());
		const [nowTick, setNowTick] = d$2(() => TokiGist.getNow());
		const textareaRef = T(null);
		const tokenInputRef = T(null);
		A$1(() => {
			const timer = setInterval(() => {
				setNowTick(TokiGist.getNow());
				if (TokiGist.isFallbackMode() && !TokiGist.isRateLimited() && TokiGist.getMode()) TokiGist.checkAndRecoverSync();
			}, 1e3);
			return () => clearInterval(timer);
		}, []);
		const stopHostKeys = (e) => {
			e.stopPropagation();
		};
		const anchorTs = getLastSyncAnchorTimestamp();
		const anchorText = anchorTs > 0 ? formatDateTime(anchorTs) : "기록 없음 (전체 내보내기로 자동 전환)";
		const { isDelta, sinceTimestamp, workCount, deletedCount } = buildSyncPayload(scope)._meta;
		const rate = TokiGist.getRateLimit();
		const showRateBox = isSync && TokiGist.hasToken() && rate.remaining !== -1;
		const isRateLimited = TokiGist.isRateLimited();
		const tokenPlaceholder = TokiGist.hasToken() ? `저장된 토큰 (${TokiGist.getMaskedToken()}) — 변경 시 새 토큰 입력` : "GitHub Access Token (ghp_...)";
		const connectBtnLabel = isConnecting ? "⏳ 연결 확인 중..." : isMobile ? "🔗 토큰 검증 및 Gist 동기화 연결" : "🔗 토큰 연결";
		const handleGenerateCode = async () => {
			try {
				const res = await exportSyncText(scope);
				setSyncText(res.code);
				setExportStats(res);
				requestAnimationFrame(() => {
					textareaRef.current?.focus();
					textareaRef.current?.select();
				});
				showToast(await copyTextToClipboard(res.code) ? `📋 압축 텍스트 코드(${res.compressedLength.toLocaleString()}자)가 클립보드에 복사되었습니다!` : "📋 압축 코드가 생성되었습니다. 텍스트를 복사해 전달하세요.", "success");
			} catch (err) {
				showToast(`❌ 코드 생성 실패: ${err instanceof Error ? err.message : "오류"}`, "error");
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
				if (!clipText.trim()) {
					showToast("클립보드가 비어 있습니다.", "error");
					return;
				}
				setSyncText(clipText.trim());
				showToast("📋 클립보드에서 코드를 붙여넣었습니다.", "success");
			} catch {
				showToast("클립보드 읽기 권한이 거부되었습니다. 직접 붙여넣어 주세요.", "error");
				textareaRef.current?.focus();
			}
		};
		const handleImportCode = async (mode) => {
			const raw = syncText.trim();
			if (!raw) {
				showToast("복원할 압축 코드(TM1:...) 또는 JSON 텍스트를 먼저 입력창에 붙여넣으세요.", "error");
				textareaRef.current?.focus();
				return;
			}
			if (mode === "overwrite") {
				if (!await showConfirm("⚠️ 덮어쓰기 확인", "전체 데이터 코드는 기존 북마크를 덮어쓰며, 변경분(Delta) 코드는 충돌 항목을 가져온 코드 기준으로 강제 덮어씁니다. 계속하시겠습니까?")) return;
			}
			try {
				const res = await importSyncText(raw, mode);
				syncSignalsFromStorage();
				if (autoPushAfterImport && TokiGist.getMode() && !TokiGist.isSecurityMode()) TokiGist.push(true);
				const deltaTag = res.isDelta ? "변경분 " : "";
				const delTag = res.deletedAppliedCount > 0 ? `, 삭제 ${res.deletedAppliedCount}건 반영` : "";
				showToast(mode === "smart_merge" ? `✅ ${deltaTag}스마트 병합 완료! (작품 ${res.importedWorkCount}건 병합${delTag} / 총 ${res.totalWorkCount}개)` : `✅ ${deltaTag}덮어쓰기 복원 완료! (총 ${res.totalWorkCount}개 작품)`, "success");
			} catch (err) {
				showToast(`❌ 코드 복원 실패: ${err instanceof Error ? err.message : "데이터 형식을 확인하세요."}`, "error");
			}
		};
		const handleSecurityToggle = (enabled) => {
			TokiGist.setSecurityMode(enabled);
			syncSignalsFromStorage();
			showToast(enabled ? "🔒 보안 시설 모드가 활성화되었습니다. 모든 외부 Gist API 통신이 차단됩니다." : "🔓 보안 시설 모드가 해제되었습니다.", "success");
		};
		const handleAutoNoticeToggle = (checked) => {
			setAutoNotice(checked);
			TokiPreferences.setAutoScanNotice(checked);
			showToast(checked ? "🔔 자동 스캔 알림이 활성화되었습니다." : "🔕 자동 스캔 알림이 비활성화되었습니다.", "success");
		};
		const applyInitialSync = async (opts) => {
			TokiGist.setCredentials(opts.token, opts.gistId);
			TokiGist.enable();
			if (!await TokiGist.pull({
				forceOverwrite: opts.mode === "overwrite",
				waitLock: true,
				ignoreETag: true
			})) {
				TokiGist.disable();
				setIsConnecting(false);
				syncSignalsFromStorage();
				showToast("❌ 초기 동기화 실패: 네트워크 또는 토큰 권한을 확인하세요.", "error");
				return;
			}
			if (opts.mode !== "overwrite") TokiGist.push(true);
			setTokenInput("");
			setIsConnecting(false);
			TokiStorage.setItem(DIRTY_KEY, "1");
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
				if (await showConfirm("⚠️ 동기화 해제", "연결을 해제하시겠습니까? 토큰 정보가 삭제됩니다.")) {
					TokiGist.disable();
					setTokenInput("");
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
			setIsConnecting(true);
			TokiGist.setCredentials(effectiveToken, void 0);
			try {
				const { gistId, remoteBookmarkCount } = await TokiGist.inspectRemoteGist();
				if (gistId && remoteBookmarkCount > 0) {
					const modeChoice = await showImportDialog();
					if (modeChoice === "merge" || modeChoice === "overwrite") await applyInitialSync({
						token: effectiveToken,
						gistId,
						mode: modeChoice
					});
					else {
						TokiGist.disable();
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
				TokiGist.disable();
				setIsConnecting(false);
				syncSignalsFromStorage();
				showToast(resolveGistErrorMessage(err), "error");
			}
		};
		const handleManualPull = async () => {
			const typed = TokiGist.sanitizeToken(tokenInput);
			if (typed && typed !== TokiGist.getToken()) {
				TokiGist.setCredentials(typed, void 0);
				setTokenInput("");
			}
			showToast("☁️ 서버에서 데이터를 가져오는 중...");
			const success = await TokiGist.pull({ waitLock: true });
			setNowTick(TokiGist.getNow());
			syncSignalsFromStorage();
			if (success) showToast("✅ 다운로드 완료!", "success");
			else showToast("❌ 다운로드 실패: 토큰 권한 또는 네트워크 확인", "error");
		};
		const handleManualPush = () => {
			const typed = TokiGist.sanitizeToken(tokenInput);
			if (typed && typed !== TokiGist.getToken()) {
				TokiGist.setCredentials(typed, void 0);
				setTokenInput("");
			}
			TokiGist.push(true);
			setTimeout(() => {
				setNowTick(TokiGist.getNow());
				syncSignalsFromStorage();
			}, 600);
		};
		return a("div", {
			className: "toki-sync-modal-bg",
			onClick: (e) => {
				if (e.target === e.currentTarget) props.onClose();
			},
			children: a("div", {
				className: "toki-sync-modal-box toki-unified-sync-modal",
				onKeyDown: stopHostKeys,
				onKeyUp: stopHostKeys,
				children: [
					a("div", { className: "toki-sheet-handle" }),
					a("div", {
						className: "toki-sync-title",
						style: { marginBottom: "8px" },
						children: [a("span", { children: "☁️ 동기화 및 백업 센터" }), a("label", {
							className: `toki-pin-toggle ${isSecMode ? "sec-active" : ""}`,
							style: {
								padding: "5px 10px",
								borderRadius: "20px",
								fontSize: "12px",
								margin: 0,
								flexShrink: 0,
								borderColor: isSecMode ? "#e67e22" : "var(--toki-border)",
								background: isSecMode ? "rgba(230, 126, 34, 0.14)" : "var(--toki-bg-sub)",
								color: isSecMode ? "#e67e22" : "var(--toki-text-sub)"
							},
							children: [
								a("input", {
									type: "checkbox",
									checked: isSecMode,
									onChange: (e) => handleSecurityToggle(e.currentTarget.checked)
								}),
								" ",
								"🔒 보안 시설 모드"
							]
						})]
					}),
					a("div", {
						className: `toki-sec-banner ${isSecMode ? "active" : ""}`,
						children: a("div", {
							style: {
								fontSize: "11.5px",
								color: isSecMode ? "#d35400" : "var(--toki-text-sub)",
								fontWeight: isSecMode ? 700 : 500,
								lineHeight: 1.45
							},
							children: isSecMode ? a($, { children: [
								"🔒 ",
								a("b", { children: "보안 시설 모드 작동 중" }),
								" — 반도체 FAB 등 DLP 감시 환경을 위해 외부 Gist API 통신을 0패킷으로 완벽 차단합니다. 아래 압축 텍스트 브릿지를 사용하세요."
							] }) : a($, { children: [
								"💡 파일 업로드가 제한된 보안 PC(FAB 등)에서는 우측 상단 ",
								a("b", { children: "🔒 보안 시설 모드" }),
								"를 켜고 아래 압축 텍스트 코드로 안전하게 동기화하세요."
							] })
						})
					}),
					a("div", {
						className: "toki-sync-section",
						children: [
							a("div", {
								className: "toki-sync-section-header",
								children: [a("span", {
									className: "toki-sync-section-title",
									children: "📋 무파일 압축 텍스트 브릿지 & 파일 백업"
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
										className: "toki-sync-input toki-export-select",
										value: scope,
										onChange: (e) => setScope(e.currentTarget.value),
										children: [
											a("option", {
												value: "delta_auto",
												children: "⚡ 변경분만 (마지막 동기화 이후 · 권장)"
											}),
											a("option", {
												value: "delta_12h",
												children: "🕒 최근 12시간 이내 변경분"
											}),
											a("option", {
												value: "delta_24h",
												children: "📅 최근 24시간 이내 변경분"
											}),
											a("option", {
												value: "delta_7d",
												children: "🗓️ 최근 7일 이내 변경분"
											}),
											a("option", {
												value: "full",
												children: "📦 전체 북마크 데이터 (Full)"
											})
										]
									}), a("div", {
										className: "toki-export-btn-group",
										children: [a("button", {
											type: "button",
											className: "toki-sync-btn primary",
											onClick: () => void handleGenerateCode(),
											children: "📋 코드 생성·복사"
										}), a("button", {
											type: "button",
											className: "toki-sync-btn",
											title: "JSON 파일로 기기에 저장",
											onClick: () => downloadBackupFile(),
											children: "💾 파일 저장"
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
									"✅ ",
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
										children: "📋 클립보드 붙여넣기"
									})]
								}), a("textarea", {
									ref: textareaRef,
									className: "toki-transfer-textarea",
									value: syncText,
									onInput: (e) => setSyncText(e.currentTarget.value),
									placeholder: "위 [📋 코드 생성·복사]를 누르면 압축 코드가 생성됩니다.\n다른 기기에서 가져올 때는 여기에 TM1:... 코드나 JSON을 붙여넣고 아래 복원 버튼을 누르세요."
								})]
							}),
							isSync && !isSecMode && a("label", {
								className: "toki-transfer-check",
								children: [a("input", {
									type: "checkbox",
									checked: autoPushAfterImport,
									onChange: (e) => setAutoPushAfterImport(e.currentTarget.checked)
								}), a("span", { children: "코드 복원 후 연결된 GitHub Gist에도 즉시 푸시" })]
							}),
							a("div", {
								className: "toki-transfer-btn-row",
								children: [
									a("button", {
										type: "button",
										className: "toki-sync-btn success btn-merge",
										onClick: () => void handleImportCode("smart_merge"),
										children: "✨ 스마트 병합 복원 (권장)"
									}),
									a("button", {
										type: "button",
										className: "toki-sync-btn btn-sub",
										onClick: () => void handleImportCode("overwrite"),
										children: "⚠️ 덮어쓰기"
									}),
									a("button", {
										type: "button",
										className: "toki-sync-btn btn-sub",
										title: "백업 파일(.json/.txt)에서 불러오기",
										onClick: () => openBackupFileImport(),
										children: "📂 파일 열기"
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
									children: "☁️ GitHub Gist 자동 웹 동기화"
								}), a("span", {
									className: `status-toggle ${isSync ? "on" : ""}`,
									title: "클릭하여 연결 상태 전환",
									onClick: () => void handleToggleOrConnect(),
									children: isSecMode ? "🔒 보안 차단됨" : isConnecting ? "연결 확인 중..." : isSync ? "연결됨 (클릭 시 해제)" : "미연결 (클릭 시 연결)"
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
										fontWeight: "bold",
										color: "var(--toki-text-sub)"
									},
									children: "📖 GitHub Personal Access Token (classic) 발급 방법"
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
										" 권한 체크 ✅ 후 발급된 토큰 입력"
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
										disabled: isSecMode || isRateLimited || isConnecting,
										onClick: () => void handleManualPull(),
										children: "⬇️ 지금 풀"
									}), a("button", {
										type: "button",
										className: "toki-sync-btn success",
										disabled: isSecMode || isRateLimited || isConnecting,
										onClick: handleManualPush,
										children: "⬆️ 지금 푸시"
									})] }) : a("button", {
										type: "button",
										className: "toki-sync-btn primary",
										disabled: isSecMode || isConnecting,
										onClick: () => void handleToggleOrConnect(),
										children: connectBtnLabel
									})
								})]
							}),
							showRateBox && a("div", {
								style: {
									padding: "9px 12px",
									background: "var(--toki-bg)",
									border: "1px solid var(--toki-border)",
									borderLeft: isRateLimited ? "4px solid #ff4757" : "4px solid #0984e3",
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
											fontWeight: "bold",
											color: "var(--toki-text-sub)"
										},
										children: [
											"API 잔여 한도:",
											" ",
											a("span", {
												style: {
													color: "var(--toki-text)",
													fontWeight: 900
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
											fontWeight: "bold",
											color: "var(--toki-text-sub)"
										},
										children: [
											"상태:",
											" ",
											isRateLimited ? a($, { children: [
												a("span", {
													style: {
														color: "#ff4757",
														fontWeight: 900
													},
													children: ["⌛ ~ ", formatCountdown(rate.reset - nowTick)]
												}),
												" ",
												"(한도 초과 대기)"
											] }) : rate.reset > nowTick ? a($, { children: [
												a("span", {
													style: {
														color: "#2ed573",
														fontWeight: 900
													},
													children: "✅ 정상"
												}),
												" (리셋 ⌛ ~",
												" ",
												formatCountdown(rate.reset - nowTick),
												")"
											] }) : a("span", {
												style: {
													color: "#2ed573",
													fontWeight: 900
												},
												children: "✅ 충전 완료"
											})
										]
									})]
								})
							})
						]
					}),
					a("div", {
						className: "toki-sync-footer",
						children: [a("label", {
							className: "toki-pin-toggle",
							style: {
								padding: "6px 10px",
								borderRadius: "6px",
								fontSize: "12px",
								margin: 0,
								color: "var(--toki-text-sub)",
								background: "var(--toki-bg-sub)",
								borderColor: "var(--toki-border)"
							},
							children: [
								a("input", {
									type: "checkbox",
									checked: autoNotice,
									onChange: (e) => handleAutoNoticeToggle(e.currentTarget.checked)
								}),
								" ",
								"🔔 백그라운드 스캔 알림"
							]
						}), a("button", {
							type: "button",
							className: "toki-sync-btn cancel toki-close-btn",
							onClick: props.onClose,
							children: "닫기"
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
						className: "toki-modal-title",
						children: "주소 복구 (데이터 승계)"
					}),
					a("div", {
						className: "toki-modal-desc",
						children: [
							a("strong", { children: bookmark.title }),
							a("br", {}),
							"승계할 작품을 선택해주세요."
						]
					}),
					a("div", {
						style: {
							maxHeight: "300px",
							overflowY: "auto",
							overflowX: "hidden",
							marginBottom: "20px",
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
									color: "#ff4757",
									padding: "20px"
								},
								children: "처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요."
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
									"제목이 완전히 변경된 경우 새로 북마크해주세요."
								]
							}),
							status === "ready" && results.map((r) => {
								const safeThumb = sanitizeImageSrc(r.thumb);
								return a("div", {
									className: "toki-recovery-item",
									onClick: () => void handleSelectCandidate(r.url),
									children: [a("div", {
										style: {
											width: "65px",
											height: "90px",
											borderRadius: "6px",
											overflow: "hidden",
											flexShrink: 0,
											background: "var(--toki-border)",
											boxShadow: "0 2px 4px rgba(0,0,0,0.15)"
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
										}) : null
									}), a("div", {
										style: {
											display: "flex",
											flexDirection: "column",
											justifyContent: "center",
											flexGrow: 1
										},
										children: [
											a("div", {
												style: {
													fontWeight: "bold",
													fontSize: "15px",
													color: "var(--toki-text)",
													marginBottom: "6px",
													lineHeight: 1.4
												},
												children: [r.kind ? a("span", {
													style: {
														fontSize: "10px",
														background: "#0984e3",
														color: "white",
														borderRadius: "4px",
														padding: "2px 5px",
														marginRight: "6px",
														fontWeight: 800,
														display: "inline-block",
														verticalAlign: "middle",
														lineHeight: 1
													},
													children: r.kind
												}) : null, a("span", {
													style: {
														wordBreak: "keep-all",
														verticalAlign: "middle"
													},
													children: r.title
												})]
											}),
											r.genre ? a("div", {
												style: {
													fontSize: "11px",
													color: "var(--toki-text-sub)",
													marginBottom: "4px",
													wordBreak: "keep-all"
												},
												children: r.genre
											}) : null,
											r.paidEpsLength && r.paidEpsLength > 0 ? a("div", {
												style: {
													fontSize: "11px",
													color: "#ff7675",
													fontWeight: "bold",
													marginBottom: "4px"
												},
												children: [
													"[🔒 유료 대기: ",
													r.paidEpsLength,
													"개]"
												]
											}) : null,
											a("div", {
												style: {
													display: "flex",
													alignItems: "center",
													marginBottom: "8px",
													flexWrap: "wrap",
													gap: "4px"
												},
												children: r.ep ? a("strong", {
													style: {
														fontSize: "11px",
														color: "#ff4757"
													},
													children: ["📡 업데이트: ", r.ep]
												}) : null
											}),
											a("div", {
												style: {
													fontSize: "12px",
													color: "#ff4757",
													fontWeight: "bold"
												},
												children: "↳ 이 작품으로 데이터 승계 ➔"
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
							children: "닫기"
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
							children: "취소"
						}), a("button", {
							type: "button",
							className: "toki-modal-btn confirm",
							onClick: () => {
								popActive();
								active.resolve(true);
							},
							children: "확인"
						})]
					})
				]
			})
		});
		return a("div", {
			className: "toki-modal-backdrop",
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
						className: "toki-modal-btns",
						style: { flexDirection: "column" },
						children: [
							a("button", {
								type: "button",
								className: "toki-modal-btn primary",
								onClick: () => {
									popActive();
									active.resolve("merge");
								},
								children: "기존 데이터에 병합"
							}),
							a("button", {
								type: "button",
								className: "toki-modal-btn confirm",
								onClick: () => {
									popActive();
									active.resolve("overwrite");
								},
								children: "기존 데이터 덮어쓰기"
							}),
							a("button", {
								type: "button",
								className: "toki-modal-btn cancel",
								onClick: () => {
									popActive();
									active.resolve(null);
								},
								children: "취소"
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
			if (filter.val === "unread") return isUnread;
			if (filter.val === "reading") return isReading;
			if (filter.val === "ongoing") return !isCompleted;
			if (filter.val === "completed") return isCompleted;
		}
		return cardGenres.includes(filter.val);
	}
	function DashboardApp() {
		const allMarks = bookmarksSignal.value;
		const activeTab = activeTabSignal.value;
		const searchQuery = searchQuerySignal.value;
		const filterMode = filterModeSignal.value;
		const selectedStates = selectedStatesSignal.value;
		const selectedGenres = selectedGenresSignal.value;
		const currentSort = sortPrefSignal.value;
		const sortAsc = sortAscSignal.value;
		const pinUpMode = pinUpSignal.value;
		const pinClrMode = pinClrSignal.value;
		const isSecMode = securityModeSignal.value;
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
		const lastFavViewAt = parseInt(TokiStorage.getItem("toki_fav_last_viewed") || "0", 10) || 0;
		const { markList, upCounts, stats, sortedGenres } = w$2(() => {
			const upCnt = {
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
				ongoing: 0,
				completed: 0,
				unread: 0,
				reading: 0
			};
			for (const m of activeList) {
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
		const handleRootClick = (e) => {
			const target = e.target;
			if (!target) return;
			if (genreOpen && genreDropdownRef.current && !genreDropdownRef.current.contains(target)) setGenreOpen(false);
			if (sortOpen && sortDropdownRef.current && !sortDropdownRef.current.contains(target)) setSortOpen(false);
		};
		const handleSelectTab = (cat) => {
			activeTabSignal.value = cat;
			TokiStore.state.activeTab = cat;
			TokiPreferences.setLastTab(cat);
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
			}, 600);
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
				startManualScan("force", "포스 모드 실행");
			}, 1e3);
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
			if (e.shiftKey) startManualScan("force", "포스 모드 실행");
			else startManualScan("smart", "스마트 모드 실행");
		};
		const stopHostKeys = (e) => {
			e.stopPropagation();
		};
		const scanBtnBg = scanUi.phase === "scanning" ? "#b2bec3" : scanUi.phase === "done-updated" ? "#00b894" : "#0984e3";
		const renderSearchBox = () => a("div", {
			className: "toki-search-wrap",
			children: [
				a("span", {
					className: "toki-search-icon",
					children: "🔍"
				}),
				a("input", {
					ref: searchInputRef,
					type: "text",
					className: "toki-search-input",
					placeholder: "제목/작가 검색...",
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
					onClick: (e) => {
						e.preventDefault();
						searchQuerySignal.value = "";
						if (!isMobile) searchInputRef.current?.focus();
					},
					children: "✕"
				}) : null
			]
		});
		const renderFilterButtons = () => a("div", {
			className: "toki-filter-bar",
			children: [
				a("button", {
					type: "button",
					className: "toki-filter-btn reset",
					onClick: resetFilters,
					children: "↺ 초기화"
				}),
				a("button", {
					type: "button",
					className: `toki-mode-btn ${filterMode === "OR" ? "or-mode" : ""}`,
					onClick: () => {
						filterModeSignal.value = filterMode === "AND" ? "OR" : "AND";
					},
					children: [filterMode, " 🔄"]
				}),
				a("div", {
					className: "toki-dropdown",
					ref: genreDropdownRef,
					children: [a("button", {
						type: "button",
						className: `toki-filter-btn ${selectedGenres.length > 0 ? "active" : ""}`,
						onClick: (e) => {
							e.stopPropagation();
							setGenreOpen((prev) => !prev);
						},
						children: selectedGenres.length > 0 ? `장르 선택 (${selectedGenres.length}) ▾` : "장르 선택 ▾"
					}), a("div", {
						className: `toki-dropdown-menu ${genreOpen ? "show" : ""}`,
						children: [sortedGenres.filter((g) => availableGenres.has(g)).map((g) => {
							return a("div", {
								className: `toki-genre-item ${selectedGenres.includes(g) ? "active" : ""}`,
								onClick: (e) => {
									e.stopPropagation();
									toggleGenreFilter(g);
								},
								children: [
									a("span", {
										className: "chk",
										children: "✓"
									}),
									" ",
									g
								]
							}, g);
						}), isMobile && a("div", {
							className: "toki-mobile-close",
							onClick: (e) => {
								e.preventDefault();
								e.stopPropagation();
								setGenreOpen(false);
							},
							children: "선택 완료 및 닫기"
						})]
					})]
				}),
				[
					["unread", "안읽음"],
					["reading", "읽는중"],
					["ongoing", "연재"],
					["completed", "완결"]
				].map(([val, label]) => a("button", {
					type: "button",
					className: `toki-filter-btn state-toggle ${selectedStates.includes(val) ? "active" : ""}`,
					onClick: () => toggleStateFilter(val),
					children: [a("div", { className: "chk" }), label]
				}, val))
			]
		});
		const renderScanButton = (extraStyle) => a("button", {
			type: "button",
			id: "checkUpdatesBtn",
			disabled: scanUi.phase !== "idle",
			className: `toki-scan-btn ${isPressingScan ? "pressing" : ""} ${scanUi.phase === "scanning" ? "scanning" : ""}`,
			style: {
				backgroundColor: scanBtnBg,
				color: "white",
				border: "none",
				borderRadius: "6px",
				fontWeight: "bold",
				cursor: scanUi.phase === "idle" ? "pointer" : "default",
				...extraStyle
			},
			onMouseDown: handleScanPointerDown,
			onTouchStart: handleScanPointerDown,
			onMouseUp: handleScanPointerCancel,
			onMouseLeave: handleScanPointerCancel,
			onTouchEnd: handleScanPointerCancel,
			onTouchCancel: handleScanPointerCancel,
			onClick: handleScanClick,
			onContextMenu: (e) => e.preventDefault(),
			children: [
				a("span", {
					className: "scan-icon",
					children: "🔄"
				}),
				" ",
				a("span", {
					className: "btn-text",
					children: scanUi.label
				})
			]
		});
		return a("div", {
			style: { maxWidth: isMobile ? "100%" : "1200px" },
			onClick: handleRootClick,
			onContextMenu: (e) => {
				if (!isMobile) return;
				const target = e.target;
				if (target?.closest("button") || target?.closest(".toki-pin-toggle") || target?.closest(".toki-btn") || target?.closest("select")) e.preventDefault();
			},
			children: [
				a("div", {
					className: "toki-stats-grid",
					children: [
						a("div", {
							className: "toki-stat-item total",
							children: [a("span", {
								className: "label",
								children: "📚 전체"
							}), a("span", {
								className: "value",
								children: stats.total
							})]
						}),
						a("div", {
							className: "toki-stat-item ongoing",
							children: [a("span", {
								className: "label",
								children: "▶ 연재중"
							}), a("span", {
								className: "value",
								style: { color: "#0984e3" },
								children: stats.ongoing
							})]
						}),
						a("div", {
							className: "toki-stat-item completed",
							children: [a("span", {
								className: "label",
								children: "🏁 완결"
							}), a("span", {
								className: "value",
								style: { color: "#e1b12c" },
								children: stats.completed
							})]
						}),
						a("div", {
							className: "toki-stat-item reading",
							children: [a("span", {
								className: "label",
								children: "📖 읽는중"
							}), a("span", {
								className: "value",
								style: { color: "#00b894" },
								children: stats.reading
							})]
						}),
						a("div", {
							className: "toki-stat-item unread",
							children: [a("span", {
								className: "label",
								children: "📦 안읽음"
							}), a("span", {
								className: "value",
								style: { color: "#ff7675" },
								children: stats.unread
							})]
						})
					]
				}),
				a("div", {
					className: "toki-category-tabs",
					children: [
						["manhwa", "🌸 만화"],
						["webtoon", "⚡ 웹툰"],
						["novel", "✍️ 소설"]
					].map(([cat, label]) => a("button", {
						type: "button",
						className: `toki-tab-btn ${activeTab === cat ? "active" : ""}`,
						onClick: () => handleSelectTab(cat),
						children: [
							label,
							" ",
							upCounts[cat] > 0 ? a("span", {
								className: "tab-badge has-up",
								children: upCounts[cat]
							}) : null
						]
					}, cat))
				}),
				isMobile ? a("div", {
					className: "toki-control-bar",
					style: { marginBottom: "10px" },
					children: [
						renderSearchBox(),
						renderFilterButtons(),
						a("div", {
							className: "toki-sort-row",
							children: [a("div", {
								className: "toki-sort-main",
								children: [a("select", {
									className: "toki-sort-select",
									value: currentSort,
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
								}), a("button", {
									type: "button",
									className: "toki-btn toki-sort-dir-btn",
									onClick: toggleSortDir,
									children: sortAsc ? "🔼 오름차순" : "🔽 내림차순"
								})]
							}), a("div", {
								className: "toki-pin-group",
								children: [a("label", {
									className: "toki-pin-toggle",
									children: [
										a("input", {
											type: "checkbox",
											checked: pinUpMode,
											onChange: (e) => {
												const checked = e.currentTarget.checked;
												pinUpSignal.value = checked;
												TokiPreferences.setPinUp(checked);
											}
										}),
										" ",
										"📌 UP 고정"
									]
								}), a("label", {
									className: "toki-pin-toggle clr-pin",
									children: [
										a("input", {
											type: "checkbox",
											checked: pinClrMode,
											onChange: (e) => {
												const checked = e.currentTarget.checked;
												pinClrSignal.value = checked;
												TokiPreferences.setPinClr(checked);
											}
										}),
										" ",
										"⬇️ CLR 고정"
									]
								})]
							})]
						}),
						a("div", {
							className: "toki-sync-group",
							children: a("div", {
								className: "toki-action-row",
								children: [a("button", {
									type: "button",
									style: { background: isSecMode ? "#d35400" : "#4b6584" },
									onClick: () => showGistSettingsModal(),
									children: isSecMode ? "🔒 보안 · 텍스트 동기화" : "☁️ 동기화 · 백업"
								}), renderScanButton()]
							})
						})
					]
				}) : a($, { children: [a("div", {
					className: "toki-control-bar",
					style: { marginBottom: "10px" },
					children: [
						renderFilterButtons(),
						a("div", { style: { flexGrow: 1 } }),
						renderSearchBox()
					]
				}), a("div", {
					className: "toki-control-bar",
					style: { marginTop: 0 },
					children: [
						a("div", {
							className: "toki-dropdown",
							ref: sortDropdownRef,
							children: [a("button", {
								type: "button",
								className: "toki-filter-btn",
								style: {
									minWidth: "140px",
									justifyContent: "space-between"
								},
								onClick: (e) => {
									e.stopPropagation();
									setSortOpen((prev) => !prev);
								},
								children: [SORT_LABELS[currentSort] || "최근 업데이트순", " ▾"]
							}), a("div", {
								className: `toki-dropdown-menu ${sortOpen ? "show" : ""}`,
								style: {
									width: "160px",
									gridTemplateColumns: "1fr"
								},
								children: Object.entries(SORT_LABELS).map(([val, label]) => a("div", {
									className: `toki-sort-item ${currentSort === val ? "active" : ""}`,
									onClick: () => handleSortChange(val),
									children: label
								}, val))
							})]
						}),
						a("button", {
							type: "button",
							className: "toki-btn",
							style: {
								padding: "6px 10px",
								fontSize: "12px",
								background: "var(--toki-bg)",
								border: "1px solid var(--toki-filter-border)",
								color: "var(--toki-text)",
								margin: "0 5px"
							},
							onClick: toggleSortDir,
							children: sortAsc ? "🔼 오름차순" : "🔽 내림차순"
						}),
						a("label", {
							className: "toki-pin-toggle",
							style: { marginRight: "5px" },
							children: [
								a("input", {
									type: "checkbox",
									checked: pinUpMode,
									onChange: (e) => {
										const checked = e.currentTarget.checked;
										pinUpSignal.value = checked;
										TokiPreferences.setPinUp(checked);
									}
								}),
								" ",
								"📌 UP 고정"
							]
						}),
						a("label", {
							className: "toki-pin-toggle clr-pin",
							children: [
								a("input", {
									type: "checkbox",
									checked: pinClrMode,
									onChange: (e) => {
										const checked = e.currentTarget.checked;
										pinClrSignal.value = checked;
										TokiPreferences.setPinClr(checked);
									}
								}),
								" ",
								"⬇️ CLR 고정"
							]
						}),
						a("div", { style: { flexGrow: 1 } }),
						a("div", {
							className: "toki-sync-group",
							style: {
								display: "flex",
								gap: "8px"
							},
							children: [a("button", {
								type: "button",
								style: {
									padding: "8px 14px",
									background: isSecMode ? "#d35400" : "#4b6584",
									color: "white",
									border: "none",
									borderRadius: "6px",
									fontWeight: "bold",
									cursor: "pointer",
									fontSize: "12.5px"
								},
								onClick: () => showGistSettingsModal(),
								children: isSecMode ? "🔒 보안 · 텍스트 동기화" : "☁️ 동기화 · 백업"
							}), renderScanButton({ padding: "8px 16px" })]
						})
					]
				})] }),
				a("div", {
					style: { minHeight: "85vh" },
					children: markList.length === 0 ? a("div", {
						style: {
							textAlign: "center",
							padding: "80px 0",
							background: "var(--toki-empty-bg)",
							borderRadius: "12px",
							border: "1px dashed var(--toki-border-dashed)"
						},
						children: [a("div", {
							style: {
								fontSize: "50px",
								marginBottom: "15px",
								opacity: .5
							},
							children: "📁"
						}), a("div", {
							style: {
								fontSize: "18px",
								fontWeight: "bold",
								color: "var(--toki-text-sub)"
							},
							children: "표시할 북마크가 비어있습니다."
						})]
					}) : visibleItems.length === 0 ? a("div", {
						style: {
							textAlign: "center",
							padding: "80px 0",
							background: "var(--toki-empty-bg)",
							borderRadius: "12px",
							border: "1px dashed var(--toki-border-dashed)"
						},
						children: [a("div", {
							style: {
								fontSize: "50px",
								marginBottom: "15px",
								opacity: .5
							},
							children: "🔍"
						}), a("div", {
							style: {
								fontSize: "18px",
								fontWeight: "bold",
								color: "var(--toki-text-sub)"
							},
							children: "검색 결과가 없습니다."
						})]
					}) : a("div", {
						style: {
							display: "flex",
							flexDirection: "column"
						},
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
		const siteDateText = displayTime ? `(${formatDateTime(displayTime)})` : "";
		const readDateText = m.lastReadAt ? `(${formatDateTime(m.lastReadAt)})` : "";
		return a("div", {
			className: `toki-card ${isMissing ? "is-missing" : m.hasNewUp ? "has-up" : m.isClr ? "is-clr" : ""}`,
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
						alt: "thumb",
						loading: "lazy"
					}) : null
				}), a("div", {
					className: "toki-info",
					children: [
						a("div", {
							className: "toki-title",
							children: [
								a("span", {
									style: {
										fontSize: "10px",
										background: m.status === "completed" ? "#e1b12c" : "#0984e3",
										color: "white",
										borderRadius: "4px",
										padding: "0 5px",
										height: "18px",
										display: "inline-flex",
										alignItems: "center",
										justifyContent: "center",
										fontWeight: 800,
										lineHeight: 1,
										flexShrink: 0
									},
									children: m.status === "completed" ? "완결" : "연재"
								}),
								a("span", {
									className: "title-text",
									style: { wordBreak: "keep-all" },
									children: m.title
								}),
								isMissing ? a("span", {
									className: "toki-missing-badge",
									children: "주소 끊김"
								}) : m.hasNewUp ? a("span", {
									className: "toki-up-badge",
									children: "UP"
								}) : m.isClr ? a("span", {
									className: "toki-clr-badge",
									children: "CLR"
								}) : null
							]
						}),
						m.genres ? a("div", {
							className: "toki-genre",
							children: m.genres
						}) : null,
						m.paidEps && m.paidEps.length > 0 ? a("div", {
							className: "toki-genre",
							style: {
								color: "#ff7675",
								fontWeight: "bold",
								marginTop: "2px"
							},
							children: [
								"[🔒 유료 대기: ",
								m.paidEps.length,
								"개]"
							]
						}) : null,
						m.author ? a("div", {
							className: "toki-author",
							children: ["✍️ ", m.author]
						}) : null,
						a("div", {
							className: "toki-meta-box",
							children: [a("div", {
								className: "toki-meta-row",
								children: [
									"📡 업데이트:",
									" ",
									a("strong", {
										style: {
											color: "#ff4757",
											marginLeft: "5px"
										},
										children: m.latestEp || "없음"
									}),
									" ",
									a("span", {
										className: "toki-date-sub",
										children: siteDateText
									})
								]
							}), a("div", {
								className: "toki-meta-row",
								children: [
									"👀 마지막 열람:",
									" ",
									a("strong", {
										style: {
											color: "#00b894",
											marginLeft: "5px"
										},
										children: m.lastReadEp || "기록없음"
									}),
									" ",
									a("span", {
										className: "toki-date-sub",
										children: readDateText
									})
								]
							})]
						})
					]
				})]
			}), a("div", {
				className: "toki-actions",
				children: [isMissing ? a("button", {
					type: "button",
					className: "toki-btn toki-btn-main",
					style: {
						background: "#ff4757",
						color: "white",
						border: "none",
						width: "100%"
					},
					onClick: props.onRecover,
					children: "🔍 새 주소로 데이터 승계"
				}) : !m.lastReadEpLink && !m.lastReadEp ? a("a", {
					href: safeFirstUrl,
					className: "toki-btn toki-btn-main",
					style: {
						background: "#00b894",
						color: "white"
					},
					children: "첫화부터 보기"
				}) : m.isClr ? a($, { children: [a("a", {
					href: safeLastReadUrl,
					className: "toki-btn toki-btn-main",
					style: {
						background: "#0984e3",
						color: "white"
					},
					children: [
						"이어보기 (",
						m.lastReadEp,
						")"
					]
				}), a("a", {
					href: "#",
					className: "toki-btn toki-btn-sub",
					style: {
						background: "var(--toki-done-bg)",
						color: "var(--toki-done-text)",
						cursor: "default"
					},
					onClick: (e) => e.preventDefault(),
					children: "정주행 완료"
				})] }) : m.nextEpLink === "#disabled" ? a($, { children: [a("a", {
					href: safeLastReadUrl,
					className: "toki-btn toki-btn-main",
					style: {
						background: "#0984e3",
						color: "white"
					},
					children: [
						"이어보기 (",
						m.lastReadEp,
						")"
					]
				}), a("a", {
					href: "#",
					className: "toki-btn toki-btn-sub",
					style: {
						background: "var(--toki-done-bg)",
						color: "var(--toki-done-text)",
						cursor: "not-allowed"
					},
					onClick: (e) => e.preventDefault(),
					children: m.nextEp === "다음화" ? "다음화 점검 중" : `다음화 점검 중 (${m.nextEp})`
				})] }) : a($, { children: [a("a", {
					href: safeLastReadUrl,
					className: "toki-btn toki-btn-main",
					style: {
						background: "#0984e3",
						color: "white"
					},
					children: [
						"이어보기 (",
						m.lastReadEp,
						")"
					]
				}), a("a", {
					href: safeNextUrl,
					className: "toki-btn toki-btn-sub",
					style: {
						background: "#ff4757",
						color: "white"
					},
					children: m.nextEp ? m.nextEp === "다음화" ? "다음화 보기" : `다음화 보기 (${m.nextEp})` : "다음화 보기"
				})] }), a("a", {
					href: "#",
					className: "toki-btn toki-btn-del",
					onClick: (e) => {
						e.preventDefault();
						props.onDelete();
					},
					children: "삭제"
				})]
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
					label: `스캔 중... (${msg.current}/${msg.total})`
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
