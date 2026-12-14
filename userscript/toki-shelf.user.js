// ==UserScript==
// @name            토끼책장
// @name:en         Toki Shelf
// @namespace       toki-shelf
// @version         2.3.0
// @author          gemini
// @description     만화·웹툰 리더와 소설·애니 서재. 새 회차를 확인하고 읽던 쪽과 재생 위치를 이어 보세요.
// @description:en  Violentmonkey comic/webtoon reader and unified shelf for manga, webtoon, novel, and anime with Gist sync.
// @license         MIT
// @include         /^https:\/\/(?:www\.)?toki[0-9]+\.com\//
// @connect         api.github.com
// @connect         gist.githubusercontent.com
// @grant           GM_addValueChangeListener
// @grant           GM_deleteValue
// @grant           GM_getValue
// @grant           GM_registerMenuCommand
// @grant           GM_removeValueChangeListener
// @grant           GM_setClipboard
// @grant           GM_setValue
// @grant           GM_xmlhttpRequest
// @inject-into     content
// @run-at          document-start
// @noframes
// ==/UserScript==

(function() {
	"use strict";
	var controls_default = ":is(.hero-v2-actions,.nd-actions):has(>[data-toki-slot=detail])>:is(.cta-fav,.nd-fav),:is(.hero-v2-actions,.nd-actions):has(.ts-continue)>:is(.cta-primary,.nd-primary),:is(.hero-v2-thumb,.nd-thumb):has(>[data-toki-slot=cover])>:is(.fav-heart,.nd-fav-heart),:is(.vw-bot-actions,.ne-nav):has(>[data-toki-slot^=progress])>:is([aria-label*=책갈피],.bookmark-btn),main:has(>#my-local-bookmarks)>:is(.page-top,.ep-empty){display:none!important}[data-toki-slot] :where(button,a):not(.vw-act,.vw-icon){cursor:pointer;white-space:nowrap;justify-content:center;align-items:center;gap:6px;text-decoration:none;display:inline-flex}[data-toki-slot] svg{pointer-events:none;flex:none;display:block}.vw-root [data-toki-slot] :is(.vw-act,.vw-icon){cursor:pointer;font-family:inherit}.vw-root [data-toki-slot] .vw-act{white-space:nowrap;flex-direction:column;justify-content:center;align-items:center;gap:2px;text-decoration:none;display:inline-flex}.vw-root [data-toki-slot] .vw-act svg{stroke-width:2px;width:20px;height:20px}.vw-root [data-toki-slot] .ts-open svg{stroke-width:2px;width:21px;height:21px}.vw-top-actions:has(.ts-open) .vw-icon{font-variant-emoji:text}.vw-root [data-toki-slot] .ts-read[aria-pressed=true]{color:#ff727d}.ne-nav [data-toki-slot] .ts-read[aria-pressed=true]{color:#e83746;border-color:#e8374666}[data-toki-slot] .ts-library,.ts-anime .ts-mark,.ts-anime .ts-continue{color:#a92c47;background:#fff2f5;border:1px solid #dd506c54;border-radius:11px;min-height:38px;padding:0 14px;font-size:14px;font-weight:700;line-height:1.3}[data-toki-slot] .ts-cover{z-index:3;color:#fff;background:#161c2cce;border:1px solid #ffffff70;border-radius:50%;width:42px;height:42px;position:absolute;inset:auto 10px 10px auto}[data-toki-slot] :is(.ts-mark,.ts-cover)[aria-pressed=true],.ts-anime .ts-continue{color:#fff;background:#343640}[data-toki-slot=detail] :is(.ts-mark,.ts-continue){border-radius:14px;min-height:44px;padding-inline:16px;font-family:inherit;font-size:15px;font-weight:700}[data-toki-slot=detail] .ts-mark:not([aria-pressed=true]){color:inherit;background:#80808821;border:1px solid #80808838}[data-toki-slot=detail] .ts-mark[aria-pressed=true]{border:1px solid #ffffff30}[data-toki-slot=detail] .ts-continue{color:#fff;background:#e83746}[data-toki-slot] .ts-continue small{background:#ffffff26;border-radius:5px;padding:3px 6px}[data-toki-slot] :is(button,a):hover{filter:brightness(1.08)}[data-toki-slot] :is(button,a):focus-visible{outline-offset:3px;outline:2px solid #fa637e}@media (width<=768px){[data-toki-slot] .ts-library{padding:0 10px}[data-toki-slot] .ts-library span{display:none}.vw-bot-actions [data-toki-slot] .ts-read{min-width:0;padding-inline:4px}.vw-bot-actions:has(.ts-read){max-width:calc(100vw - 12px)}.vw-bot-actions:has(.ts-read) .vw-act{flex:auto;min-width:0}[data-toki-slot=detail] :is(.ts-mark,.ts-continue){padding-inline:12px;font-size:14px}}[data-toki-slot] .ts-anime{flex-wrap:wrap;align-items:center;gap:6px;margin-block:12px 2px;font:600 14px/1.4 system-ui,sans-serif;display:flex}[data-toki-slot] .ts-anime :is(button,select,a){min-height:42px;font:inherit;white-space:nowrap;border-radius:11px;padding:0 12px}[data-toki-slot] .ts-anime :is(button:not([class]),select){color:#fff;cursor:pointer;background:#303442;border:1px solid #ffffff24}[data-toki-slot] .ts-anime :disabled{opacity:.5}@media (width<=540px){[data-toki-slot] .ts-anime{gap:5px;font-size:13px}[data-toki-slot] .ts-anime :is(button,select,a){flex:1 0 auto;min-height:44px;padding:0 10px}.hero-v2-actions:has(.ts-mark){flex-wrap:wrap}}";
	var TAB_INSTANCE_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
	var TokiStorage = {
		tabId: TAB_INSTANCE_ID,
		getItem: (key, fallback = null) => GM_getValue(key, fallback) ?? fallback,
		setItem: (key, value) => GM_setValue(key, value),
		removeItem: (key) => GM_deleteValue(key),
		subscribeKey: (key, callback) => {
			const id = GM_addValueChangeListener(key, (_name, _oldVal, value, remote) => {
				callback(value == null ? null : String(value), remote);
			});
			return () => GM_removeValueChangeListener(id);
		},
		watch(key, apply) {
			const id = GM_addValueChangeListener(key, (_name, _old, value, remote) => {
				if (remote) apply(value);
			});
			return () => GM_removeValueChangeListener(id);
		},
		getActiveLease: (leaseKey, now = Date.now()) => {
			const raw = TokiStorage.getItem(leaseKey);
			if (!raw) return null;
			try {
				const current = JSON.parse(raw);
				return current && typeof current.ownerId === "string" && current.ownerId && Number.isFinite(current.expiresAt) && current.expiresAt > now ? current : null;
			} catch {
				return null;
			}
		},
		tryAcquireLease: (leaseKey, ttlMs = 25e3, now = Date.now()) => {
			const current = TokiStorage.getActiveLease(leaseKey, now);
			if (current && current.ownerId !== TAB_INSTANCE_ID) return false;
			const next = {
				ownerId: TAB_INSTANCE_ID,
				expiresAt: now + ttlMs
			};
			TokiStorage.setItem(leaseKey, JSON.stringify(next));
			return true;
		},
		ownsLease: (leaseKey, now = Date.now()) => {
			try {
				return TokiStorage.getActiveLease(leaseKey, now)?.ownerId === TAB_INSTANCE_ID;
			} catch {
				return false;
			}
		},
		renewLease: (leaseKey, ttlMs = 25e3, now = Date.now()) => {
			if (!TokiStorage.ownsLease(leaseKey, now)) return false;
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
		if (e.data?.type === "PROGRESS" || e.data?.type === "DONE") dispatchScanEvent(e.data, false);
	};
	function subscribeNotice(listener) {
		noticeListeners.add(listener);
		return () => {
			noticeListeners.delete(listener);
		};
	}
	function emitNotice(message, type = "default", action) {
		const event = {
			message,
			type,
			action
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
		scanListeners.forEach((fn) => fn(msg, !broadcast));
		if (broadcast && syncChannel) try {
			syncChannel.postMessage({
				...msg,
				ownerId: TokiStorage.tabId
			});
		} catch {}
	}
	var reserved = new Set([
		"updates",
		"end",
		"popular",
		"all",
		"latest",
		"ranking",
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
	function canonicalWorkId(value) {
		if (typeof value !== "string") return null;
		let slug;
		try {
			slug = decodeURIComponent(value);
		} catch {
			return null;
		}
		if (!/^[a-zA-Z0-9\p{Script=Hangul}][a-zA-Z0-9_\p{Script=Hangul}-]*$/u.test(slug) || slug in Object.prototype || reserved.has(slug.toLowerCase())) return null;
		return encodeURIComponent(slug);
	}
	function validEpisodeId(value) {
		return typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(value) && !(value in Object.prototype);
	}
	var ID_BOOKMARKS_WRAPPER = "my-local-bookmarks";
	var CATEGORIES = [
		"manhwa",
		"webtoon",
		"novel",
		"anime"
	];
	function isValidCategory(val) {
		return typeof val === "string" && CATEGORIES.includes(val);
	}
	function validateRecord(cat, raw) {
		if (!raw || typeof raw !== "object" || Array.isArray(raw) || typeof raw.title !== "string" || !raw.title.trim() || "url" in raw || "id" in raw) throw new Error("올바르지 않은 작품 정보입니다.");
		for (const field of [
			"author",
			"genres",
			"status",
			"thumb",
			"latestEp",
			"lastReadEp",
			"nextEp"
		]) if (raw[field] != null && typeof raw[field] !== "string") throw new Error("잘못된 문자열 필드 " + field);
		for (const field of [
			"lastReadEpId",
			"nextEpId",
			"firstEpId"
		]) {
			const value = raw[field];
			if (value != null && value !== "#disabled" && !validEpisodeId(value)) throw new Error("잘못된 회차 ID");
		}
		for (const field of [
			"addedAt",
			"updatedAt",
			"latestUpdatedAt",
			"lastReadAt",
			"lastScannedAt",
			"progAt",
			"catAt",
			"paidToFreeAt"
		]) {
			const value = raw[field];
			if (value != null && (typeof value !== "number" || !Number.isFinite(value) || value < 0)) throw new Error("잘못된 시각 필드 " + field);
		}
		if (raw.paidEps != null && (!Array.isArray(raw.paidEps) || raw.paidEps.some((ep) => typeof ep !== "string"))) throw new Error("잘못된 공개 예정 회차 정보입니다.");
		if (raw.playback !== void 0) {
			const p = raw.playback;
			if (cat !== "anime" || !p || typeof p !== "object" || !validEpisodeId(p.episodeId) || p.episodeId !== raw.lastReadEpId || typeof p.completed !== "boolean" || typeof p.seconds !== "number" || !Number.isFinite(p.seconds) || p.seconds < 0 || p.duration !== null && (typeof p.duration !== "number" || !Number.isFinite(p.duration) || p.duration <= 0 || p.seconds > p.duration)) throw new Error("잘못된 애니 재생 기록입니다.");
		}
	}
	var TokiDBMapper = {
		serialize: (data) => {
			const serialized = {
				manhwa: {},
				webtoon: {},
				novel: {},
				anime: {}
			};
			for (const cat of CATEGORIES) {
				const catData = data[cat] || {};
				for (const workId of Object.keys(catData)) {
					const runtimeObj = catData[workId];
					if (!runtimeObj || workId !== canonicalWorkId(workId) || runtimeObj.id !== workId || runtimeObj.url !== `/${cat}/${workId}`) throw new Error("잘못된 작품 주소입니다.");
					const extractId = (link) => {
						if (!link) return void 0;
						if (link === "#disabled") return "#disabled";
						const [, category, key, episode, extra] = link.split(/[?#]/, 1)[0].replace(/\/$/, "").split("/");
						if (!link.startsWith("/") || extra !== void 0 || category !== cat || canonicalWorkId(key) !== workId || !validEpisodeId(episode)) throw new Error("작품과 회차 주소가 일치하지 않습니다.");
						return episode;
					};
					const storedObj = {
						title: runtimeObj.title,
						playback: cat === "anime" ? runtimeObj.playback : void 0,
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
					validateRecord(cat, storedObj);
					serialized[cat][workId] = storedObj;
				}
			}
			return serialized;
		},
		deserialize: (storedData, legacy = false) => {
			if (!storedData || typeof storedData !== "object" || Array.isArray(storedData)) throw new Error("올바르지 않은 서재 데이터입니다.");
			const record = storedData;
			const deserialized = {
				manhwa: {},
				webtoon: {},
				novel: {},
				anime: {}
			};
			for (const cat of CATEGORIES) {
				if (cat === "anime" && legacy && record[cat] === void 0) continue;
				const catData = record[cat];
				if (!catData || typeof catData !== "object" || Array.isArray(catData)) throw new Error("잘못된 서재 분류입니다.");
				for (const [key, raw] of Object.entries(catData)) {
					const workId = canonicalWorkId(key);
					if (!workId) throw new Error("잘못된 작품 ID입니다.");
					if (Object.hasOwn(deserialized[cat], workId)) throw new Error("같은 작품을 가리키는 주소가 중복됩니다.");
					validateRecord(cat, raw);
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
						playback: storedObj.playback && {
							episodeId: storedObj.playback.episodeId,
							seconds: storedObj.playback.seconds,
							duration: storedObj.playback.duration,
							completed: storedObj.playback.completed
						},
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
	function createEmptyTimestampMap() {
		return {
			manhwa: {},
			webtoon: {},
			novel: {},
			anime: {}
		};
	}
	function normalizeTimestampMap(raw) {
		const result = createEmptyTimestampMap();
		if (raw == null) return result;
		if (!isRecord(raw)) throw new Error("잘못된 삭제 기록입니다.");
		for (const cat of CATEGORIES) {
			const entries = raw[cat] ?? {};
			if (!isRecord(entries)) throw new Error("잘못된 삭제 분류입니다.");
			for (const [key, timestamp] of Object.entries(entries)) {
				const id = canonicalWorkId(key);
				if (!id || Object.hasOwn(result[cat], id) || typeof timestamp !== "number" || !Number.isFinite(timestamp) || timestamp < 0) throw new Error("잘못된 삭제 시각입니다.");
				result[cat][id] = timestamp;
			}
		}
		return result;
	}
	function isRecord(val) {
		return Boolean(val && typeof val === "object" && !Array.isArray(val));
	}
	function unpackSyncEnvelope(data) {
		if (!isRecord(data) || !isRecord(data._meta) || !isRecord(data.bookmarks)) throw new Error("올바르지 않은 북마크 백업입니다.");
		const meta = data._meta;
		const legacy = meta.app === "toki-marker" && meta.version === 3;
		const current = meta.app === "toki-shelf" && meta.version === 4;
		if (!legacy && !current || typeof meta.isDelta !== "boolean" || legacy && ("anime" in data.bookmarks || isRecord(data.tombstones) && "anime" in data.tombstones)) throw new Error("토끼 마커 v3 또는 토끼책장 백업을 선택하세요.");
		const bookmarks = TokiDBMapper.deserialize(data.bookmarks, legacy);
		const tombstones = normalizeTimestampMap(data.tombstones);
		const count = (map) => CATEGORIES.reduce((sum, cat) => sum + Object.keys(map[cat]).length, 0);
		if (count(bookmarks) !== meta.workCount || count(tombstones) !== meta.deletedCount) throw new Error("백업에 기록된 작품 수 또는 삭제 수와 내용이 일치하지 않습니다.");
		return {
			isDelta: meta.isDelta,
			bookmarks,
			tombstones,
			prefs: isRecord(data.prefs) ? data.prefs : void 0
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
	function catalogKey(item) {
		return JSON.stringify([
			item.latestEp,
			item.title,
			item.author,
			item.genres,
			item.thumb,
			item.url,
			item.status,
			item.isMissing,
			item.firstEpLink,
			item.paidEps,
			item.parsedUpdatedAt
		]);
	}
	function joinBookmarkRecords(a, b) {
		const progA = getProgressClock(a);
		const progB = getProgressClock(b);
		const progWinner = (progA !== progB ? progA > progB : (a.lastReadAt || 0) !== (b.lastReadAt || 0) ? (a.lastReadAt || 0) > (b.lastReadAt || 0) : JSON.stringify([
			a.lastReadEp,
			a.lastReadEpLink,
			a.nextEp,
			a.nextEpLink,
			a.playback
		]) >= JSON.stringify([
			b.lastReadEp,
			b.lastReadEpLink,
			b.nextEp,
			b.nextEpLink,
			b.playback
		])) ? a : b;
		const catA = getCatalogClock(a);
		const catB = getCatalogClock(b);
		const aWinsCatalog = catA !== catB ? catA > catB : (a.exactUpdatedAt || 0) !== (b.exactUpdatedAt || 0) ? (a.exactUpdatedAt || 0) > (b.exactUpdatedAt || 0) : catalogKey(a) >= catalogKey(b);
		const catWinner = aWinsCatalog ? a : b;
		const catLoser = aWinsCatalog ? b : a;
		const minAddedAt = Math.min(a.addedAt || 1e400, b.addedAt || 1e400);
		const addedAt = minAddedAt === 1e400 ? 0 : minAddedAt;
		let nextEp = progWinner.nextEp;
		let nextEpLink = progWinner.nextEpLink;
		if (a.lastReadEpLink && a.lastReadEpLink !== "#disabled" && a.lastReadEpLink === b.lastReadEpLink && catA !== catB && catWinner.nextEpLink && (!nextEpLink || catWinner !== progWinner)) {
			nextEp = catWinner.nextEp;
			nextEpLink = catWinner.nextEpLink;
		}
		if (nextEpLink && (!nextEp || nextEp === "다음화")) {
			const known = [catWinner, catLoser].find((item) => item.nextEpLink === nextEpLink && item.nextEp && item.nextEp !== "다음화");
			if (known) nextEp = known.nextEp;
		}
		const latestEp = catWinner.latestEp || catLoser.latestEp;
		const lastReadEp = progWinner.lastReadEp;
		const paidEps = [...catWinner.paidEps ?? []];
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
			playback: progWinner.playback,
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
				novel: { ...remoteBookmarks.novel },
				anime: { ...remoteBookmarks.anime }
			},
			tombstones: normRemoteTombstones,
			hasChanges: true,
			deletedAppliedCount: 0
		};
		const merged = {
			manhwa: {},
			webtoon: {},
			novel: {},
			anime: {}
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
	var sitePattern = /^https:\/\/(?:www\.)?toki[0-9]+\.com\//;
	function relativeSiteLink(value, currentHostname) {
		if (!/^https?:\/\//.test(value)) return value;
		const url = URL.parse(value);
		if (!url || url.hostname !== currentHostname && !sitePattern.test(url.href)) return value;
		return url.pathname + url.search + url.hash;
	}
	var STORAGE_KEY = "shelf.library.v2";
	var PREF_KEY = "toki_sort_pref";
	var PIN_UP_KEY = "toki_pin_up";
	var PIN_CLR_KEY = "toki_pin_clr";
	var SORT_ASC_KEY = "toki_sort_asc";
	var SCAN_QUEUE_KEY = "toki_scan_queue_v4";
	var SCAN_TOTAL_KEY = "toki_scan_total_v4";
	var SCAN_COOLDOWN_UNTIL_KEY = "toki_scan_cooldown_until";
	var SCAN_ISSUE_KEY = "shelf.scan.lastIssue";
	var SCAN_LEASE_KEY = "toki_scan_lease";
	var SYNC_AT_KEY = "toki_last_sync_at_v4";
	var REMOTE_AT_KEY = "toki_last_remote_at_v4";
	var DIRTY_KEY = "toki_dirty_count";
	var GIST_TOKEN_KEY = "toki_gh_token_v4";
	var GIST_ID_KEY = "toki_gist_id_v4";
	var GIST_ETAG_KEY = "toki_gist_etag_v4";
	var GIST_SYNC_MODE_KEY = "toki_sync_mode_v4";
	var GIST_FALLBACK_KEY = "toki_sync_fallback_v4";
	var GIST_OFFLINE_DIRTY_KEY = "toki_offline_dirty";
	var GIST_UNPUSHED_KEY = "toki_unpushed_changes_v4";
	var GIST_RATE_REMAINING_KEY = "toki_rate_limit_remaining";
	var GIST_RATE_RESET_KEY = "toki_rate_limit_reset";
	var GIST_RATE_LIMIT_KEY = "toki_rate_limit_limit";
	var FAV_LAST_TAB_KEY = "toki_fav_last_tab";
	var SEEN_UPDATES_KEY = "shelf.seenUpdates";
	var LEGACY_SHELF_VISIT_KEY = "toki_fav_last_viewed";
	var SCAN_ATTENTION_KEY = "shelf.scan.attention";
	var FAV_VIEW_MODE_KEY = "toki_fav_view_mode";
	var CLOCK_OFFSET_KEY = "toki_clock_offset";
	var LAST_PUSH_TIME_KEY = "toki_last_push_time";
	var AUTO_SCAN_NOTICE_KEY = "toki_auto_scan_notice";
	var SECURITY_MODE_KEY = "toki_security_mode";
	var TEXT_BRIDGE_AT_KEY = "toki_last_text_bridge_at_v4";
	var TOMBSTONE_RETENTION_MS = 7776e6;
	function areStringArraysEqual(a, b) {
		const arrA = a || [];
		const arrB = b || [];
		if (arrA.length !== arrB.length) return false;
		for (let i = 0; i < arrA.length; i++) if (arrA[i] !== arrB[i]) return false;
		return true;
	}
	function hasProgressChanged(oldItem, newItem) {
		return JSON.stringify(oldItem.playback) !== JSON.stringify(newItem.playback) || oldItem.lastReadEp !== newItem.lastReadEp || oldItem.lastReadEpLink !== newItem.lastReadEpLink || (oldItem.lastReadAt || 0) !== (newItem.lastReadAt || 0);
	}
	function hasCatalogChanged(oldItem, newItem) {
		return oldItem.title !== newItem.title || oldItem.author !== newItem.author || oldItem.status !== newItem.status || oldItem.latestEp !== newItem.latestEp || (oldItem.latestUpdatedAt || 0) !== (newItem.latestUpdatedAt || 0) || (oldItem.exactUpdatedAt || 0) !== (newItem.exactUpdatedAt || 0) || oldItem.nextEp !== newItem.nextEp || oldItem.nextEpLink !== newItem.nextEpLink || oldItem.url !== newItem.url || oldItem.firstEpLink !== newItem.firstEpLink || oldItem.genres !== newItem.genres || oldItem.thumb !== newItem.thumb || Boolean(oldItem.isMissing) !== Boolean(newItem.isMissing) || (oldItem.paidToFreeTransitionAt || 0) !== (newItem.paidToFreeTransitionAt || 0) || !areStringArraysEqual(oldItem.paidEps, newItem.paidEps);
	}
	function cloneBookmarkCollection(source, hostname) {
		const result = {
			manhwa: {},
			webtoon: {},
			novel: {},
			anime: {}
		};
		for (const cat of CATEGORIES) {
			const catObj = source[cat] || {};
			for (const [id, item] of Object.entries(catObj)) {
				result[cat][id] = {
					...item,
					playback: item.playback && { ...item.playback },
					paidEps: item.paidEps ? [...item.paidEps] : []
				};
				if (hostname) {
					const copy = result[cat][id];
					for (const field of [
						"url",
						"firstEpLink",
						"lastReadEpLink",
						"nextEpLink",
						"thumb"
					]) {
						const value = copy[field];
						if (value) copy[field] = relativeSiteLink(value, hostname);
					}
				}
			}
		}
		return result;
	}
	var cache;
	var snapshot = null;
	var crossTabListenersBound = false;
	var storeListeners = new Set();
	function notifyStoreListeners(change = "library") {
		storeListeners.forEach((fn) => fn(change));
	}
	function pruneTombstones(map, now = Date.now()) {
		const cutoff = now - TOMBSTONE_RETENTION_MS;
		const cleaned = createEmptyTimestampMap();
		for (const cat of CATEGORIES) for (const [id, ts] of Object.entries(map[cat] || {})) if (ts && ts >= cutoff) cleaned[cat][id] = ts;
		return cleaned;
	}
	function load() {
		const current = TokiStorage.getItem(STORAGE_KEY);
		const raw = current ?? TokiStorage.getItem("shelf.library");
		if (cache && raw === snapshot) return cache;
		let next;
		if (raw === null) next = {
			bookmarks: {
				manhwa: {},
				webtoon: {},
				novel: {},
				anime: {}
			},
			tombstones: createEmptyTimestampMap()
		};
		else {
			const data = JSON.parse(raw);
			if (data?.version !== (current == null ? 1 : 2) || !data.bookmarks || !data.tombstones) throw new Error("토끼책장 저장 형식을 확인할 수 없습니다. 원본을 보존합니다.");
			next = {
				bookmarks: TokiDBMapper.deserialize(data.bookmarks, current === null),
				tombstones: normalizeTimestampMap(data.tombstones)
			};
		}
		snapshot = raw;
		return cache = next;
	}
	function persist(bookmarks, tombstones) {
		const next = JSON.stringify({
			version: 2,
			bookmarks: TokiDBMapper.serialize(bookmarks),
			tombstones
		});
		if (snapshot === next) return;
		TokiStorage.setItem(STORAGE_KEY, next);
		snapshot = next;
		cache = {
			bookmarks,
			tombstones
		};
	}
	var TokiStore = {
		state: {
			isScanning: false,
			isSyncing: false,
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
			TokiStorage.subscribeKey(STORAGE_KEY, (value, remote) => {
				if (!remote || value === snapshot) return;
				cache = void 0;
				notifyStoreListeners();
			});
		},
		invalidateCache() {
			cache = void 0;
			snapshot = null;
		},
		has: (category, workId) => Object.hasOwn(load().bookmarks[category], workId),
		getWork(category, id) {
			const item = load().bookmarks[category][id];
			return item && {
				...item,
				playback: item.playback && { ...item.playback },
				paidEps: [...item.paidEps]
			};
		},
		getBookmarks: () => cloneBookmarkCollection(load().bookmarks),
		getDeletedBookmarks: () => normalizeTimestampMap(load().tombstones),
		saveBookmarks: (data, opts) => {
			const newStructured = cloneBookmarkCollection(data, location.hostname);
			const oldStructured = load().bookmarks;
			const tombstones = normalizeTimestampMap(opts?.tombstones ?? load().tombstones);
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
						const old = oldCat[id];
						tombstones[cat][id] = Math.max(now, Math.max(old.addedAt, old.progAt ?? 0, old.lastReadAt ?? 0) + 1);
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
							if (source !== "scanner") nextItem.progAt = Math.max(now, nextItem.lastReadAt || 0, (prevItem.progAt ?? 0) + 1);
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
			persist(newStructured, pruneTombstones(tombstones, now));
			if (hasCoreChanges && !opts?.silent) {
				const dc = parseInt(TokiStorage.getItem("toki_dirty_count") || "0", 10) || 0;
				TokiStorage.setItem(DIRTY_KEY, (dc + 1).toString());
				TokiStorage.setItem(GIST_UNPUSHED_KEY, "true");
				if (opts?.isFallbackMode) TokiStorage.setItem(GIST_OFFLINE_DIRTY_KEY, "true");
			}
			if (hasCoreChanges || scanTimestampChanged || opts?.source === "sync") notifyStoreListeners(source === "scanner" && !hasCoreChanges ? "scan-time" : "library");
		},
		merge(remote, incoming, options) {
			const local = load();
			const result = joinBookmarkState(local.bookmarks, local.tombstones, remote, incoming, options);
			if (result.hasChanges || options.forceOverwrite) TokiStore.saveBookmarks(result.merged, {
				silent: true,
				source: "sync",
				tombstones: result.tombstones
			});
			return result;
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
		if ("toBase64" in bytes && typeof bytes.toBase64 === "function") return bytes.toBase64();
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
			if ("fromBase64" in Uint8Array && typeof Uint8Array.fromBase64 === "function") return Uint8Array.fromBase64(clean);
			binary = atob(clean);
		} catch {
			throw new Error("손상되었거나 올바르지 않은 압축 코드입니다.");
		}
		const bytes = new Uint8Array(new ArrayBuffer(binary.length));
		for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
		return bytes;
	}
	async function transformBytesWithStream(bytes, stream) {
		const output = new Blob([bytes]).stream().pipeThrough(stream);
		return new Uint8Array(await new Response(output).arrayBuffer());
	}
	async function compressToSyncCode(jsonString) {
		const rawBytes = new TextEncoder().encode(jsonString);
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
		const checkedAt = Math.min(m.lastScannedAt ?? now, now);
		const daysSinceUpdate = Math.max(0, checkedAt - lastUpdated) / DAY_MS$1;
		if (m.status === "completed") {
			if (daysSinceUpdate <= 90) return 7 * DAY_MS$1;
			if (daysSinceUpdate <= 365) return 30 * DAY_MS$1;
			return 90 * DAY_MS$1;
		}
		if (m.lastReadEp != null) {
			if (daysSinceUpdate <= 1) return 36e5;
			if (daysSinceUpdate <= 7) return 216e5;
			return DAY_MS$1;
		}
		if (daysSinceUpdate <= 7) return 432e5;
		return DAY_MS$1;
	}
	function getLastSyncAnchorTimestamp() {
		const lastGistSync = parseInt(TokiStorage.getItem("toki_last_sync_at_v4") || "0", 10) || 0;
		const lastTextBridge = parseInt(TokiStorage.getItem("toki_last_text_bridge_at_v4") || "0", 10) || 0;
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
			novel: {},
			anime: {}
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
				app: "toki-shelf",
				version: 4,
				scope,
				isDelta,
				sinceTimestamp,
				exportedAt: Date.now(),
				workCount,
				deletedCount
			},
			bookmarks: TokiDBMapper.serialize(filteredBookmarks),
			tombstones: deletedCount > 0 ? filteredTombstones : void 0,
			prefs
		};
	}
	async function exportSyncText(scope = "delta_auto") {
		const payload = buildSyncPayload(scope);
		const rawJson = JSON.stringify(payload);
		const code = await compressToSyncCode(rawJson);
		if (payload._meta.workCount > 0 || payload._meta.deletedCount > 0) TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, String(payload._meta.exportedAt));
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
		const { merged, hasChanges, deletedAppliedCount } = TokiStore.merge(unpacked.bookmarks, unpacked.tombstones, {
			forceOverwrite: mode === "overwrite",
			isDelta: unpacked.isDelta
		});
		const prefsUpdated = applyImportedPreferences(unpacked.prefs);
		TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
		if (hasChanges || mode === "overwrite" || prefsUpdated) {
			TokiStorage.setItem(DIRTY_KEY, "1");
			TokiStorage.setItem(GIST_UNPUSHED_KEY, "true");
			if (TokiStorage.getItem("toki_sync_fallback_v4") === "true") TokiStorage.setItem(GIST_OFFLINE_DIRTY_KEY, "true");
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
		const fullEnvelope = buildSyncPayload("full");
		const content = JSON.stringify(fullEnvelope, null, 2);
		const pad = (n) => n.toString().padStart(2, "0");
		const now = new Date();
		return {
			filename: `toki_shelf_v4_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`,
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
				const endpoint = URL.parse(opts.url);
				const allowedOrigin = opts.omitAuth ? "https://gist.githubusercontent.com" : "https://api.github.com";
				if (!endpoint || endpoint.origin !== allowedOrigin || endpoint.username || endpoint.password) return reject(new Error("허용되지 않은 동기화 주소입니다."));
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
			const foundGist = Array.isArray(gists) ? gists.find((g) => g.files && g.files["toki_shelf_v4.json"]) : void 0;
			if (!foundGist) return {
				gistId: null,
				remoteBookmarkCount: 0
			};
			const file = (await this.requestRaw({ url: `https://api.github.com/gists/${foundGist.id}` })).data?.files?.["toki_shelf_v4.json"];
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
						const found = Array.isArray(gists) ? gists.find((g) => g.files && g.files["toki_shelf_v4.json"]) : void 0;
						if (found) {
							gistId = found.id;
							this.setCredentials(this.getToken(), gistId);
						} else {
							const snapshot = TokiStorage.getItem(STORAGE_KEY);
							const initialEnvelope = buildSyncPayload("full");
							const createdRes = await this.requestRaw({
								method: "POST",
								url: "https://api.github.com/gists",
								data: {
									description: "Toki Shelf v4",
									public: false,
									files: { "toki_shelf_v4.json": { content: JSON.stringify(initialEnvelope) } }
								}
							});
							const newGist = createdRes.data;
							this.setCredentials(this.getToken(), newGist.id);
							if (createdRes.etag) TokiStorage.setItem(GIST_ETAG_KEY, createdRes.etag);
							TokiStorage.setItem(REMOTE_AT_KEY, newGist.updated_at);
							if (TokiStorage.getItem("shelf.library.v2") !== snapshot) {
								pendingQueuedPush = true;
								lastPullCreatedGist = true;
								return true;
							}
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
						if (TokiStorage.getItem("toki_unpushed_changes_v4") !== "true") TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
						return true;
					}
					const data = rawRes.data;
					const file = data.files["toki_shelf_v4.json"];
					if (!file) throw new Error("File not found in Gist");
					let unpacked;
					try {
						unpacked = unpackSyncEnvelope(await this.fetchGistFileRawObject(file));
					} catch (parseErr) {
						console.error("[TokiGist] Broken Gist JSON data:", parseErr);
						emitNotice("❌ 서버 동기화 실패: 원격 데이터 구조가 올바르지 않습니다.", "error");
						throw parseErr;
					}
					const { hasChanges } = TokiStore.merge(unpacked.bookmarks, unpacked.tombstones, {
						forceOverwrite: options.forceOverwrite,
						isDelta: unpacked.isDelta
					});
					if (hasChanges || options.forceOverwrite) TokiStorage.setItem(DIRTY_KEY, "1");
					if (unpacked.prefs) applyImportedPreferences(unpacked.prefs);
					if (rawRes.etag) TokiStorage.setItem(GIST_ETAG_KEY, rawRes.etag);
					TokiStorage.setItem(REMOTE_AT_KEY, data.updated_at);
					if (TokiStorage.getItem("toki_unpushed_changes_v4") !== "true") TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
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
				let acquired = false;
				const lockResult = await this._executeLocked("PUSH", async () => {
					acquired = true;
					TokiStore.state.isPushing = true;
					pendingQueuedPush = false;
					lastSyncError = null;
					const shouldEmitNotice = isManual && !opts.quiet;
					try {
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
							if (!await this._corePull({ forceOverwrite: false })) {
								if (shouldEmitNotice) emitNotice("원격 데이터를 확인하지 못해 업로드를 중지했어요.", "error");
								return false;
							}
							const localData = TokiStore.getBookmarks();
							if (CATEGORIES.reduce((sum, cat) => sum + Object.keys(localData[cat] || {}).length, 0) === 0) try {
								const file = (await this.requestRaw({ url: `https://api.github.com/gists/${this.getGistId()}` })).data?.files["toki_shelf_v4.json"];
								if (file) {
									const unpacked = unpackSyncEnvelope(await this.fetchGistFileRawObject(file));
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
								return false;
							}
						}
						if (shouldEmitNotice) emitNotice("☁️ 서버에 북마크를 업로드 중...");
						const snapshot = TokiStorage.getItem(STORAGE_KEY);
						const envelopeToPush = buildSyncPayload("full");
						const patchRes = await this.requestRaw({
							method: "PATCH",
							url: `https://api.github.com/gists/${this.getGistId()}`,
							data: { files: { "toki_shelf_v4.json": { content: JSON.stringify(envelopeToPush) } } }
						});
						if (patchRes.etag) TokiStorage.setItem(GIST_ETAG_KEY, patchRes.etag);
						if (patchRes.data?.updated_at) TokiStorage.setItem(REMOTE_AT_KEY, patchRes.data.updated_at);
						if (TokiStorage.getItem("shelf.library.v2") !== snapshot) {
							pendingQueuedPush = true;
							return true;
						}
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
				if (!acquired && lockResult === false && !isManual && !this.isSecurityMode()) pushDebounceTimer = setTimeout(() => void this.push(false), 2500);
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
	var DAY = 864e5;
	var WEEK = 7 * DAY;
	var AUTO_SCAN_INTERVAL = 9e5;
	function elapsedIntervals(item, now) {
		const intervals = Math.max(0, now - (item.lastScannedAt ?? item.addedAt)) / getTTL(item, now);
		return item.lastScannedAt == null ? Math.max(1, intervals) : intervals;
	}
	function scanPriority(item, now, due = elapsedIntervals(item, now)) {
		if (due >= 3) return 100 + due;
		const published = item.exactUpdatedAt || item.parsedUpdatedAt;
		const age = published ? Math.max(0, now - published) : 0;
		const phase = Math.min(age % WEEK, WEEK - age % WEEK);
		const periodic = age >= 5 * DAY && age <= 4 * WEEK ? Math.exp(-.5 * (phase / (.5 * DAY)) ** 2) : 0;
		return due + 2 * Number(!!item.lastReadEp) + periodic + Number(!!item.paidEps.length) - Number(item.status === "completed");
	}
	var BACKOFF_INTERVAL = 250;
	var SLOW_RESPONSE_MS = 4e3;
	var RequestBudget = class {
		signal;
		active = 0;
		limit = 2;
		interval = 50;
		tokens = 2;
		last = performance.now();
		healthy = 0;
		queue = [];
		timer;
		constructor(signal) {
			this.signal = signal;
			signal.addEventListener("abort", () => {
				clearTimeout(this.timer);
				for (const waiter of this.queue.splice(0)) waiter.reject(signal.reason);
			}, { once: true });
		}
		take() {
			this.signal.throwIfAborted();
			return new Promise((resolve, reject) => {
				this.queue.push({
					resolve,
					reject
				});
				this.drain();
			});
		}
		release(success, durationMs) {
			this.active--;
			if (this.signal.aborted) return;
			if (!success || durationMs > SLOW_RESPONSE_MS) {
				this.limit = Math.max(1, Math.floor(this.limit / 2));
				this.healthy = 0;
				this.interval = BACKOFF_INTERVAL;
				this.tokens = 0;
				this.last = performance.now();
				clearTimeout(this.timer);
				this.timer = void 0;
			} else if (this.interval === 50 || ++this.healthy >= 3) {
				this.limit = Math.min(15, this.limit + 1);
				this.interval = Math.max(50, this.interval / 2);
				this.healthy = 0;
			}
			this.drain();
		}
		drain() {
			if (this.timer !== void 0 || !this.queue.length || this.active >= this.limit) return;
			const now = performance.now();
			this.tokens = Math.min(2, this.tokens + (now - this.last) / this.interval);
			this.last = now;
			while (this.queue.length && this.active < this.limit && this.tokens >= 1) {
				this.tokens--;
				this.active++;
				this.queue.shift().resolve();
			}
			if (this.queue.length && this.active < this.limit) this.timer = setTimeout(() => {
				this.timer = void 0;
				this.drain();
			}, Math.max(1, Math.ceil((1 - this.tokens) * this.interval)));
		}
	};
	function retryDelay(header, now) {
		if (!header) return 0;
		const ms = /^\d+$/.test(header.trim()) ? Number(header) * 1e3 : Date.parse(header) - now;
		return Number.isFinite(ms) ? Math.max(0, ms) : 0;
	}
	var MAX_RETRY_MS = 216e5;
	var MAX_FAILURES = 1 + Math.ceil(Math.log2(MAX_RETRY_MS / AUTO_SCAN_INTERVAL));
	function deferListFailure(work, now) {
		work.failures = Math.min(MAX_FAILURES, (work.failures ?? 0) + 1);
		work.retryAt = now + Math.min(MAX_RETRY_MS, AUTO_SCAN_INTERVAL * 2 ** (work.failures - 1));
	}
	function readQueue(raw, marks, now) {
		const saved = new Map();
		let entries;
		try {
			entries = JSON.parse(raw || "[]");
		} catch {
			return saved;
		}
		if (!Array.isArray(entries)) return saved;
		for (const entry of entries) {
			const id = canonicalWorkId(entry?.id);
			const category = entry?.category;
			if (!id || !isValidCategory(category) || !marks[category][id]) continue;
			const work = {
				category,
				id
			};
			if (Number.isSafeInteger(entry.retryAt) && entry.retryAt > 0 && entry.retryAt <= now + MAX_RETRY_MS && Number.isInteger(entry.failures) && entry.failures >= 1 && entry.failures <= MAX_FAILURES) {
				work.retryAt = entry.retryAt;
				work.failures = entry.failures;
			}
			saved.set(category + "/" + id, work);
		}
		return saved;
	}
	function planScan(mode, marks, raw, now, selection) {
		const saved = readQueue(raw, marks, now);
		if (selection) {
			const queue = new Map();
			for (const { category, workId: id, addedAt } of selection) {
				if (marks[category][id]?.addedAt !== addedAt) continue;
				const key = category + "/" + id;
				if (queue.has(key)) continue;
				queue.set(key, saved.get(key) ?? {
					category,
					id
				});
				saved.delete(key);
			}
			return {
				queue: [...queue.values()],
				deferred: [...saved.values()]
			};
		}
		const resumed = [];
		const deferred = [];
		const ranked = [];
		if (mode === "auto") {
			for (const work of saved.values()) if (!work.retryAt) resumed.push(work);
		}
		for (const category of CATEGORIES) for (const [id, item] of Object.entries(marks[category])) {
			const previous = saved.get(category + "/" + id);
			if (mode === "auto" && previous) {
				if (!previous.retryAt) continue;
				if (previous.retryAt > now) {
					deferred.push(previous);
					continue;
				}
			}
			const needsLabel = !!item.nextEpLink && item.nextEpLink !== "#disabled" && (!item.nextEp || item.nextEp === "다음화") && (item.lastReadAt ?? 0) > (item.lastScannedAt ?? 0);
			const due = elapsedIntervals(item, now);
			const eligible = due >= 1 || !!previous?.retryAt;
			if (mode === "force" || needsLabel || (mode === "auto" ? eligible : item.status !== "completed" && (eligible || item.lastReadEp != null))) ranked.push({
				work: previous ?? {
					id,
					category
				},
				score: scanPriority(item, now, due) + (needsLabel ? 10 : 0)
			});
			else if (previous) deferred.push(previous);
		}
		return {
			queue: resumed.concat(ranked.sort((a, b) => b.score - a.score).map((entry) => entry.work)),
			deferred
		};
	}
	function readAttention() {
		const raw = TokiStorage.getItem(SCAN_ATTENTION_KEY);
		return raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : {};
	}
	function issueKind(item, records) {
		if (item.isMissing) return "missing";
		const record = records[item.url];
		if (record?.addedAt === item.addedAt && (record.kind === "failed" || record.kind === "uncollected")) return record.kind;
	}
	function attentionList(marks, records = readAttention()) {
		const items = [];
		for (const category of CATEGORIES) for (const item of Object.values(marks[category])) {
			const kind = issueKind(item, records);
			if (kind) items.push({
				category,
				workId: item.id,
				addedAt: item.addedAt,
				title: item.title,
				kind
			});
		}
		return items;
	}
	function updateAttention(marks, changes) {
		const records = readAttention();
		const next = {};
		const live = new Map();
		for (const category of CATEGORIES) for (const item of Object.values(marks[category])) {
			if (item.isMissing) continue;
			live.set(item.url, item.addedAt);
			const record = records[item.url];
			if (record?.addedAt === item.addedAt) next[item.url] = record;
		}
		for (const [item, kind] of changes) {
			if (live.get(item.url) !== item.addedAt) continue;
			if (kind) next[item.url] = {
				addedAt: item.addedAt,
				kind
			};
			else delete next[item.url];
		}
		if (JSON.stringify(next) !== JSON.stringify(records)) TokiStorage.setItem(SCAN_ATTENTION_KEY, next);
	}
	var labels$1 = {
		access: "사이트 접근 거부",
		rate: "사이트 요청 제한",
		verification: "사이트 확인 화면",
		server: "서버 응답 오류",
		http: "작품 조회 오류",
		network: "네트워크 연결 실패",
		timeout: "응답 시간 초과",
		list: "회차 목록을 읽지 못함",
		internal: "스캔 처리 오류"
	};
	function describeIssue(issue) {
		return labels$1[issue.cause] + (issue.status ? ` (HTTP ${issue.status})` : "");
	}
	function scanSummary(result, remaining = 0) {
		const { totalKeys = 0, count = 0, recovered = 0, uncollected = 0, missing = 0 } = result;
		const checked = totalKeys - uncollected - missing - remaining;
		const parts = [];
		if (checked > 0) parts.push(`${checked}개 확인`);
		if (count) parts.push(`${count}개 작품에 새 회차`);
		else if (checked > 0 && !remaining) parts.push("새 회차 없음");
		if (recovered) parts.push(`주소 복구 ${recovered}개`);
		if (uncollected) parts.push(`사이트 미수집 ${uncollected}개`);
		if (missing) parts.push(`작품을 찾지 못함 ${missing}개`);
		if (remaining) parts.push(`미확인 ${remaining}개`);
		return parts.join(" · ") || "확인할 작품이 없어요.";
	}
	function saveScanIncident(incident) {
		TokiStorage.setItem(SCAN_ISSUE_KEY, JSON.stringify(incident));
	}
	function lastIncident() {
		try {
			const item = JSON.parse(TokiStorage.getItem("shelf.scan.lastIssue") || "null");
			if (!item || !Object.hasOwn(labels$1, item.cause) || ![
				"auto",
				"smart",
				"force"
			].includes(item.mode) || ![
				item.at,
				item.until,
				item.requests,
				item.remaining,
				item.total,
				item.status ?? 0
			].every(Number.isFinite)) return null;
			return item;
		} catch {
			return null;
		}
	}
	function scanDeadline() {
		const value = Number(TokiStorage.getItem(SCAN_COOLDOWN_UNTIL_KEY));
		return Number.isSafeInteger(value) && value > Date.now() ? value : 0;
	}
	function scanWait() {
		const until = scanDeadline();
		if (!until) return null;
		const item = lastIncident();
		const reason = item?.until === until ? describeIssue(item) : "이전 스캔 대기 (원인 기록 없음)";
		const seconds = Math.max(1, Math.ceil((until - Date.now()) / 1e3));
		const min = Math.floor(seconds / 60);
		const sec = seconds % 60;
		const left = [min && min + "분", sec && sec + "초"].filter(Boolean).join(" ");
		return {
			label: `대기 ${min}:${String(sec).padStart(2, "0")}`,
			message: `${reason} · ${left} 후 다시 확인할 수 있어요.`
		};
	}
	function scanDiagnostics() {
		const item = lastIncident();
		const lines = ["토끼책장 · 스캔 진단", scanWait()?.message ?? "현재 스캔 대기 없음"];
		if (!item) return [...lines, "저장된 오류 기록 없음"].join("\n");
		const mode = {
			auto: "자동",
			smart: "일반",
			force: "전체"
		}[item.mode];
		lines.push(`마지막 오류 · ${new Date(item.at).toLocaleString("ko-KR")} · ${mode} 스캔`, describeIssue(item), `요청 ${item.requests}회 · 대상 ${item.total}개 중 미확인 ${item.remaining}개`);
		return lines.join("\n");
	}
	function getNormalizedPath(url, baseOrigin) {
		if (!url || typeof url !== "string") return "";
		const origin = baseOrigin ?? "https://localhost";
		try {
			const input = url.split(/[?#]/, 1)[0];
			if (/[\\\u0000-\u001f\u007f]/.test(input) || /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(input)) return "";
			const parts = new URL(url, origin).pathname.replace(/\/$/, "").split("/");
			if (isValidCategory(parts[1]) && parts[2]) parts[2] = canonicalWorkId(parts[2]) ?? parts[2];
			return parts.join("/");
		} catch {
			return "";
		}
	}
	function parseRoute(path, origin) {
		const pathname = getNormalizedPath(path, origin);
		if (pathname === "/favorites") return {
			kind: "shelf",
			pathname
		};
		const [, category, workId, episodeId, extra] = pathname.split("/");
		if (extra === void 0 && isValidCategory(category) && canonicalWorkId(workId)) {
			if (episodeId === void 0) return {
				kind: "detail",
				pathname,
				category,
				workId
			};
			if (validEpisodeId(episodeId)) return {
				kind: "episode",
				pathname,
				category,
				workId,
				episodeId
			};
		}
		return {
			kind: "other",
			pathname
		};
	}
	function isComic(category) {
		return category === "webtoon" || category === "manhwa";
	}
	function isComicEpisodePath(path) {
		const route = parseRoute(path);
		return route.kind === "episode" && isComic(route.category);
	}
	function isFavoritesPage(path) {
		return parseRoute(path).kind === "shelf";
	}
	function episodeLink(href, work, origin = location.origin) {
		if (!href || href.startsWith("#")) return null;
		const url = URL.parse(href, origin);
		if (!url || url.origin !== origin || url.username || url.password) return null;
		const route = parseRoute(href, origin);
		return route.kind === "episode" && route.category === work.category && route.workId === canonicalWorkId(work.workId) ? route.pathname : null;
	}
	var restricted = () => TokiStorage.getItem(SECURITY_MODE_KEY) === "true";
	function siteRequest(path, init) {
		const url = new URL(path, location.origin);
		if (restricted()) throw new Error("보안 모드에서는 추가 요청이 중지됩니다.");
		if (url.origin !== location.origin) throw new Error("다른 사이트로 요청할 수 없습니다.");
		return fetch(url.pathname + url.search, {
			...init,
			mode: "same-origin",
			redirect: "error"
		});
	}
	function isActive(element) {
		for (let node = element; node; node = node.parentElement) if (node instanceof HTMLElement && (node.hidden || node.inert || node.style.display === "none")) return false;
		return true;
	}
	function active(selector, scope = document) {
		for (const element of scope.querySelectorAll(selector)) {
			if (!isActive(element)) continue;
			if (element.isConnected && element.ownerDocument === document && element.matches("main,.vw-root,.vw-empty,.vw-imgs,.vw-spread,.viewer-loading,.novel-loading,.ani-ep-header")) {
				if (getComputedStyle(element).display === "none") continue;
			}
			return element;
		}
		return null;
	}
	function activeIn(doc, selector) {
		return active(selector, doc);
	}
	var EPISODE_ITEM_SELECTOR = ".ep-list-v2 .ep-row-v2-link, .nd-ep-list .nd-ep-row-link, .ep-row-v2-link, .novel-ep-row a.novel-ep-link, .novel-eps li a, .novel-eps li.novel-ep-row, .ani-ep-link";
	var PAGER_LINK_SELECTOR = ".pager-window--desktop a.pager-num, .episode-pager a.pager-num";
	var EPISODE_DATE_SELECTOR = ".ep-row-v2-date, .nd-ep-row-date, .ne-date, .ani-ep-meta";
	var FIRST_EP_BUTTON_SELECTOR = ".cta-ghost, .nd-first-ep, .nd-actions .btn--primary";
	var MAINTENANCE_BADGE_SELECTOR = ".ep-badge-inprog, .ep-badge-failed, .ep-badge-pending";
	var PAID_OR_SCHEDULED_BADGE_SELECTOR = ".ep-price-badge, .ne-price-badge, .ep-badge-scheduled";
	var PREFIXED_EP_RE = /(외전|특별편|단편|번외편|번외|시즌\s*\d+)\s*(?:제\s*)?\d+(?:[.\-~]\d+)?\s*(?:화|권)/;
	function extractExplicitEp(text) {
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
		return "";
	}
	function extractShortEp(text) {
		if (!text) return "";
		const explicit = extractExplicitEp(text);
		if (explicit) return explicit;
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
		const v2NoEl = el.querySelector(".ep-row-v2-no, .ne-num, .ani-ep-num") || el.closest("li, .novel-ep-row")?.querySelector(".ep-row-v2-no, .ne-num, .ani-ep-num");
		if (v2NoEl) {
			const parsed = parseFloat(v2NoEl.textContent?.trim() || "");
			if (!Number.isNaN(parsed)) return parsed;
		}
		return null;
	}
	function isMaintenanceEpisodeElement(el) {
		const row = el.closest("li, .novel-ep-row");
		return Boolean(el.querySelector(MAINTENANCE_BADGE_SELECTOR) || row?.querySelector(MAINTENANCE_BADGE_SELECTOR));
	}
	function isPaidEpisodeElement(el) {
		const row = el.closest("li, .novel-ep-row");
		if (Boolean(el.querySelector(PAID_OR_SCHEDULED_BADGE_SELECTOR) || row?.querySelector(PAID_OR_SCHEDULED_BADGE_SELECTOR))) return true;
		if (isMaintenanceEpisodeElement(el)) return false;
		if ((el.querySelector(".ep-row-v2-lock")?.textContent || "").trim().includes("⏰")) return true;
		if (el.classList.contains("ep-row-v2-link") && el.classList.contains("is-disabled")) return false;
		return Boolean(el.textContent?.includes("🔒"));
	}
	function getEpisodeTitleElement(el, category) {
		if (category === "anime") return el.querySelector(".ani-ep-num, .ani-ep-title") ?? el;
		if (category === "novel") return el.querySelector(".ne-title") || el.querySelector(".ne-num") || el;
		return el.querySelector(".ne-title, .ep-row-v2-title strong, .nd-ep-row strong, .ep-row-v2-link strong, .ne-num, .ep-row-v2-title") || el;
	}
	var EPISODE_TITLE_BADGE_SELECTOR = ".ep-badge-up,.ep-price-badge,.ep-badge-scheduled";
	function cleanEpisodeNodeText(node) {
		if (!node) return "";
		if (!node.querySelector(EPISODE_TITLE_BADGE_SELECTOR)) return (node.textContent || "").trim();
		const clone = node.cloneNode(true);
		clone.querySelectorAll(EPISODE_TITLE_BADGE_SELECTOR).forEach((badge) => badge.remove());
		return (clone.textContent || "").trim();
	}
	function extractEpisodeLabel(el, category) {
		if (category !== "anime") {
			const numEl = el.querySelector(".ne-num");
			const titleEl = el.querySelector(".ne-title");
			if (numEl || titleEl) {
				const numText = cleanEpisodeNodeText(numEl);
				const titleText = cleanEpisodeNodeText(titleEl);
				const numEp = extractExplicitEp(numText);
				const titleEp = extractExplicitEp(titleText);
				if (titleEp && (!numEp || PREFIXED_EP_RE.test(titleText) && !PREFIXED_EP_RE.test(numText))) return titleEp;
				if (numEp) return numEp;
				return extractShortEp(titleText || numText);
			}
		}
		return extractShortEp(cleanEpisodeNodeText(getEpisodeTitleElement(el, category)));
	}
	function extractEpisodeDateText(el) {
		const dateEl = el.querySelector(EPISODE_DATE_SELECTOR) || el.closest("li, .novel-ep-row")?.querySelector(EPISODE_DATE_SELECTOR);
		return dateEl ? (dateEl.textContent || "").trim() : "";
	}
	function parseDocumentEpisodes(doc, category, baseOrigin, expectedWorkId) {
		const origin = baseOrigin ?? doc.location?.origin ?? "https://localhost";
		const rawNodes = Array.from(doc.querySelectorAll(EPISODE_ITEM_SELECTOR)).filter(isActive);
		const episodes = [];
		for (const rawEl of rawNodes) {
			if (category && category === "anime" !== rawEl.matches(".ani-ep-link")) continue;
			if (rawEl.matches("li.novel-ep-row") && rawEl.querySelector("a")) continue;
			const label = extractEpisodeLabel(rawEl, category);
			if (!label) continue;
			const rawHref = rawEl.getAttribute("href")?.trim() || null;
			const hasExplicitDisable = rawEl.classList.contains("is-disabled") || rawEl.getAttribute("aria-disabled") === "true" || rawHref === "#disabled" || rawHref === "#";
			const isPaid = isPaidEpisodeElement(rawEl);
			const isDisabled = !isPaid && (hasExplicitDisable || !rawHref || isMaintenanceEpisodeElement(rawEl));
			let cleanHref = !isDisabled && rawHref && rawHref !== "#" ? rawHref : null;
			if (category && expectedWorkId && cleanHref) {
				cleanHref = episodeLink(cleanHref, {
					category,
					workId: expectedWorkId
				}, origin);
				if (!cleanHref) continue;
			}
			const sequence = getEpisodeSequenceNumber(rawEl);
			const dateText = extractEpisodeDateText(rawEl);
			const normalizedHref = cleanHref ? expectedWorkId && category ? cleanHref : getNormalizedPath(cleanHref, origin) : "";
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
	function hasMoreNovelRows(doc) {
		return Array.from(doc.querySelectorAll("button")).some((el) => isActive(el) && /^이전\s*회차\s*더\s*보기/.test(el.textContent?.trim() ?? ""));
	}
	function firstEpisodeButtonLink(doc) {
		const href = activeIn(doc, FIRST_EP_BUTTON_SELECTOR)?.getAttribute("href");
		return href && href !== "#" && href !== "#disabled" ? href : null;
	}
	function extractFirstEpLink(doc, allEps) {
		const explicit = firstEpisodeButtonLink(doc);
		if (explicit) return explicit;
		if (hasMoreNovelRows(doc)) return null;
		for (let i = allEps.length - 1; i >= 0; i--) {
			const href = allEps[i].href;
			if (href && href !== "#disabled") return href;
		}
		return null;
	}
	function findFallbackNextEp(allEps, freeEps, epIdx) {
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
		const origin = baseOrigin ?? doc.location?.origin ?? "https://localhost";
		const currentHref = currentUrl ?? doc.location?.href ?? origin;
		const rawLinks = Array.from(doc.querySelectorAll(PAGER_LINK_SELECTOR)).filter(isActive).filter((a) => !a.classList.contains("is-active") && a.getAttribute("aria-current") !== "page").map((a) => a.getAttribute("href") || "").filter((href) => Boolean(href) && !href.endsWith("#disabled") && !href.endsWith("#") && !/[?&]epage=1(?:&|$)/.test(href)).map((href) => {
			try {
				const page = new URL(currentHref, origin);
				const link = new URL(href, page);
				if (link.origin !== page.origin || link.pathname !== page.pathname || !/^\d+$/.test(link.searchParams.get("epage") ?? "")) return "";
				return link.href;
			} catch {
				return "";
			}
		}).filter((href) => Boolean(href) && href !== currentHref);
		return [...new Set(rawLinks)];
	}
	var SPECIAL_EP_PREFIX_RE = /(외전|번외편|번외|특별편|특별\s*편|특별화|단편|프롤로그|에필로그)\s*(\d+(?:[.\-]\d+)?)?\s*(화)?/;
	function formatRscEpisodeLabel(ep, workTitle) {
		let rawTitle = typeof ep.title === "string" ? ep.title.trim() : "";
		if (workTitle && rawTitle.startsWith(workTitle)) {
			rawTitle = rawTitle.slice(workTitle.length).trim();
			if (rawTitle.startsWith("-")) rawTitle = rawTitle.slice(1).trim();
		}
		if (/\d\s*화/.test(rawTitle)) return extractShortEp(rawTitle);
		const volMatch = rawTitle.match(/(\d+(?:[.\-]\d+)?)\s*권/);
		if (volMatch) return `${volMatch[1]}권`;
		if (typeof ep.epLabel === "string" && /^[\d.\-]+$/.test(ep.epLabel.trim())) return `${ep.epLabel.trim()}화`;
		const specialMatch = rawTitle.match(SPECIAL_EP_PREFIX_RE);
		if (specialMatch) {
			const prefix = specialMatch[1].replace(/\s+/g, "");
			return specialMatch[2] ? `${prefix} ${specialMatch[2]}화` : prefix;
		}
		if (rawTitle) {
			const fallback = extractShortEp(rawTitle);
			if (fallback) return fallback;
		}
		return "";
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
					if (!expectedWorkId || canonicalWorkId(obj.sourceWorkId) === canonicalWorkId(expectedWorkId)) {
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
		const workId = canonicalWorkId(node.sourceWorkId);
		if (!workId) return null;
		const workTitle = typeof node.workTitle === "string" ? node.workTitle.trim() : "";
		const thumb = typeof node.thumb === "string" ? node.thumb.trim() : "";
		const episodes = [];
		const seenIds = new Set();
		for (const ep of node.episodes) {
			if (!ep || !validEpisodeId(ep.sourceEpisodeId)) continue;
			if (seenIds.has(ep.sourceEpisodeId)) continue;
			seenIds.add(ep.sourceEpisodeId);
			const label = formatRscEpisodeLabel(ep, workTitle);
			if (!label) return null;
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
	function formatViewerDirectLabel(epTitle, epLabel, workTitle) {
		let stripped = typeof epTitle === "string" ? epTitle.trim() : "";
		if (stripped && workTitle && stripped.startsWith(workTitle)) stripped = stripped.slice(workTitle.length).trim().replace(/^-\s*/, "");
		if (stripped) {
			const explicitTitle = extractExplicitEp(stripped);
			if (explicitTitle) return explicitTitle;
		}
		if (typeof epLabel === "string" && epLabel.trim()) {
			const trimmed = epLabel.trim();
			if (/^[\d.\-]+$/.test(trimmed)) return `${trimmed}화`;
			return extractExplicitEp(trimmed) || extractShortEp(trimmed);
		}
		if (stripped) return extractExplicitEp(stripped) || extractShortEp(stripped);
		return "";
	}
	function extractRscViewerContext(source, category, expectedWorkId, currentEpisodeId) {
		const payloads = extractNextFlightPayloads(source);
		if (payloads.length === 0) return null;
		const workId = canonicalWorkId(expectedWorkId);
		if (!workId || !validEpisodeId(currentEpisodeId)) return null;
		let matchedNode = null;
		let currentOnly = null;
		for (const payload of payloads) {
			walkJsonTree(payload, (obj) => {
				if (canonicalWorkId(obj.sourceWorkId) !== workId) return false;
				if (obj.episodeId === currentEpisodeId && (typeof obj.epLabel === "string" || typeof obj.epTitle === "string")) {
					const wTitle = typeof obj.workTitle === "string" ? obj.workTitle.trim() : "";
					const currentEpLabel = formatViewerDirectLabel(obj.epTitle, obj.epLabel, wTitle);
					if (currentEpLabel) {
						const next = obj.nextEpId;
						currentOnly = {
							sourceWorkId: workId,
							workTitle: wTitle,
							currentEpLabel,
							currentEpLink: `/${category}/${workId}/${currentEpisodeId}`,
							nextEpLink: validEpisodeId(next) && next !== currentEpisodeId ? `/${category}/${workId}/${next}` : null,
							nextEpLabel: null,
							firstEpLink: null,
							latestEpLabel: ""
						};
					}
				}
				if (isRscViewerNode(obj)) {
					matchedNode = obj;
					return true;
				}
				return false;
			});
			if (matchedNode) break;
		}
		if (!matchedNode) return currentOnly;
		const node = matchedNode;
		const sortedEps = node.allEpisodes.filter((ep) => ep && validEpisodeId(ep.sourceEpisodeId) && typeof ep.epNo === "number").sort((a, b) => (b.epNo ?? 0) - (a.epNo ?? 0));
		if (sortedEps.length === 0) return currentOnly;
		const currentIdx = sortedEps.findIndex((ep) => ep.sourceEpisodeId === currentEpisodeId);
		if (currentIdx === -1) return currentOnly;
		const formatViewerEp = (ep) => {
			if (typeof ep.title === "string" && ep.title.trim()) {
				const parsed = extractShortEp((node.workTitle && ep.title.startsWith(node.workTitle) ? ep.title.slice(node.workTitle.length) : ep.title).trim().replace(/^-\s*/, ""));
				if (parsed) return parsed;
			}
			return "";
		};
		const currentEntry = sortedEps[currentIdx];
		const currentEpLabel = node.episodeId === currentEpisodeId && typeof node.epLabel === "string" && !(typeof currentEntry.title === "string" && currentEntry.title.includes("화")) ? extractShortEp(node.epLabel) || formatViewerEp(currentEntry) : formatViewerEp(currentEntry);
		const latestEpLabel = formatViewerEp(sortedEps[0]);
		const nextEntry = currentIdx > 0 ? sortedEps[currentIdx - 1] : null;
		const firstEntry = sortedEps[sortedEps.length - 1];
		return {
			sourceWorkId: workId,
			workTitle: typeof node.workTitle === "string" ? node.workTitle.trim() : "",
			currentEpLabel,
			currentEpLink: `/${category}/${workId}/${currentEpisodeId}`,
			latestEpLabel,
			nextEpLabel: nextEntry ? formatViewerEp(nextEntry) || null : null,
			nextEpLink: nextEntry ? `/${category}/${workId}/${nextEntry.sourceEpisodeId}` : null,
			firstEpLink: firstEntry ? `/${category}/${workId}/${firstEntry.sourceEpisodeId}` : null
		};
	}
	var KST_OFFSET_MS = 324e5;
	var DAY_MS = 864e5;
	function detectSeriesPageAnomaly(status, doc, htmlText) {
		const isBlocked = status === 403 || status === 429 || htmlText.includes("cf-browser-verification") || htmlText.includes("Ray ID:") || doc.title.includes("Just a moment");
		return {
			is404: !isBlocked && (status === 404 || doc.title.includes("404:") || htmlText.includes("작품을 찾을 수 없습니다") || !activeIn(doc, ".hero-v2-title, .nd-title, .nd-info h1, .novel-title") && doc.title.includes("찾을 수 없")),
			isBlocked
		};
	}
	function hasUncollectedNotice(doc, expectedPath) {
		if (activeIn(doc, "#episodes.ep-section > .ep-empty > .t")?.textContent?.trim() !== "회차 정보가 아직 수집되지 않았습니다" || !activeIn(doc, ".hero-v2-title, .nd-title, .nd-info h1") || activeIn(doc, ".ep-list-v2 .ep-row-v2-link, .nd-ep-list .nd-ep-row-link, .ep-row-v2-link, .novel-ep-row a.novel-ep-link, .novel-eps li a, .novel-eps li.novel-ep-row, .ani-ep-link")) return false;
		const count = activeIn(doc, "#episodes .ep-section-count")?.textContent;
		if (count && /[1-9]/.test(count)) return false;
		const canonical = doc.querySelector("link[rel=\"canonical\"]")?.getAttribute("href");
		return !canonical || getNormalizedPath(canonical) === expectedPath;
	}
	function extractAuthor(htmlString, docTitle, doc) {
		if (doc) {
			const modernAuthor = activeIn(doc, ".hero-v2-author, .nd-author, .nd-meta a[href*=\"field=author\"]")?.textContent?.trim();
			if (modernAuthor) return modernAuthor;
		}
		let rawTitle = docTitle || "";
		if (htmlString) {
			const titleMatch = htmlString.match(/<title>([^<]+)<\/title>/i);
			if (titleMatch) rawTitle = titleMatch[1];
		}
		const match = rawTitle.match(/^(.*?)\s*-\s*([^|]+?)\s*\|\s*뉴토끼/);
		if (match) {
			const candidate = match[2].trim();
			return /화$|권$|프롤로그|완결|단편|예고편|^\d/.test(candidate) ? "" : candidate;
		}
		return "";
	}
	function parseSeriesTitle(doc) {
		const titleEl = activeIn(doc, ".hero-v2-title, .nd-title, .nd-info h1, .crumb strong");
		return (titleEl ? (titleEl.textContent || "").trim() : doc.title.split("|")[0].trim()).replace(/\s+(일반웹툰|성인웹툰|BL\/GL|완결웹툰|일본만화|만화)$/i, "").trim();
	}
	function parseSeriesGenres(doc) {
		const genreEls = doc.querySelectorAll(".hero-v2-tags .hero-v2-tag, .nd-tags .nd-tag, .nd-genres .nd-genre");
		if (genreEls.length > 0) return Array.from(genreEls).filter(isActive).map((el) => (el.textContent || "").trim().replace(/\s+/g, "")).filter(Boolean).join(" ");
		return "";
	}
	function parseSeriesThumb(doc, baseOrigin) {
		const origin = baseOrigin ?? doc.location?.origin ?? "https://localhost";
		const thumbEl = activeIn(doc, ".hero-v2-thumb img, .nd-thumb img");
		let newThumb = "";
		if (thumbEl) newThumb = thumbEl.getAttribute("src") || thumbEl.getAttribute("data-src") || "";
		if (!newThumb) {
			const metaOg = activeIn(doc, "meta[property=\"og:image\"]");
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
		return Array.from(doc.querySelectorAll(".hero-v2-badges .pill-status, .nd-badges .pill-status, .nd-thumb .nv-badge, .novel-detail .nv-badge")).filter(isActive).some((el) => el.classList.contains("completed") || el.classList.contains("nv-badge--done") || (el.textContent || "").includes("완결")) ? "completed" : "ongoing";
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
	function buildSeriesSnapshotFromDoc(doc, htmlText, episodes, baseOrigin) {
		return {
			title: parseSeriesTitle(doc),
			author: activeIn(doc, ".ani-eps") ? "" : extractAuthor(htmlText, doc.title, doc),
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
				const exact = episodes.findIndex((ep) => ep.href === targetPath);
				if (exact !== -1) return exact;
				return episodes.findIndex((ep) => Boolean(ep.href && ep.href !== "#disabled" && getNormalizedPath(ep.href, baseOrigin) === targetPath));
			}
			return -1;
		}
		if (lastReadEp) {
			const first = episodes.findIndex((ep) => ep.label === lastReadEp);
			return first >= 0 && first === episodes.findLastIndex((ep) => ep.label === lastReadEp) ? first : -1;
		}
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
				const fallbackLabel = m.playback ? null : m.lastReadEp;
				const allEpsIdx = findEpisodeIndex(allEps, m.lastReadEpLink, fallbackLabel, options.baseOrigin);
				if (allEpsIdx !== -1) {
					const matchedAll = allEps[allEpsIdx];
					m.lastReadEp = matchedAll.label;
					if (matchedAll.href && matchedAll.href !== "#disabled") m.lastReadEpLink = matchedAll.href;
				}
				const freeLastIdx = findEpisodeIndex(freeEps, m.lastReadEpLink, fallbackLabel, options.baseOrigin);
				const confirmed = freeEps[findEpisodeIndex(freeEps, m.nextEpLink, null, options.baseOrigin)];
				if (confirmed && confirmed.label && confirmed.href !== m.lastReadEpLink) m.nextEp = confirmed.label;
				else if (freeLastIdx > 0) {
					const nextEpEntry = freeEps[freeLastIdx - 1];
					m.nextEp = nextEpEntry.label;
					m.nextEpLink = nextEpEntry.isDisabled ? "#disabled" : nextEpEntry.href;
				} else if (freeLastIdx === 0 && (!m.nextEpLink || m.nextEpLink === "#disabled")) {
					m.nextEp = null;
					m.nextEpLink = null;
				} else if (freeLastIdx === -1 && allEpsIdx >= 0 && m.lastReadEp) {
					const fallback = findFallbackNextEp(allEps, freeEps, allEpsIdx);
					m.nextEp = fallback.nextEp;
					m.nextEpLink = fallback.nextEpLink;
				}
			}
		} else if (allEps.length) m.paidEps = fetchedPaidEps;
		return {
			bookmark: m,
			hasNewEp
		};
	}
	function parseSearchResultsFromDoc(doc, category) {
		const cards = doc.querySelectorAll(`.search-results-grid a[href*="/${category}/"], main a[href*="/${category}/"]`);
		const found = [];
		const uniqueUrls = new Set();
		cards.forEach((a) => {
			const url = a.getAttribute("href");
			if (!url) return;
			const [, type, segment, extra] = url.split(/[?#]/, 1)[0].replace(/\/$/, "").split("/");
			const id = canonicalWorkId(segment);
			if (!url.startsWith("/") || type !== category || extra !== void 0 || !id) return;
			const cleanPath = "/" + category + "/" + id;
			if (uniqueUrls.has(cleanPath)) return;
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
	var SitePausedError = class extends Error {};
	async function readPage(response) {
		const { status, ok } = response;
		return {
			status,
			ok,
			html: ok || status === 404 ? await response.text() : ""
		};
	}
	var requestPage = async (url, init) => readPage(await siteRequest(url, init));
	async function fetchAllParsedEpisodes(doc, category, options) {
		const parseRows = (page) => parseDocumentEpisodes(page, category, options?.baseOrigin, options?.expectedWorkId);
		let accumulated = parseRows(doc);
		const pagerUrls = extractPagerUrls(doc, options?.currentUrl, options?.baseOrigin);
		const work = options?.expectedWorkId && {
			category,
			workId: options.expectedWorkId
		};
		const firstEpLink = (work ? episodeLink(firstEpisodeButtonLink(doc), work, options?.baseOrigin) : null) ?? (work && pagerUrls.length ? episodeLink(options?.knownFirstEpLink, work, options?.baseOrigin) : null);
		if (options?.shouldStopPaging?.(accumulated, firstEpLink)) return {
			episodes: accumulated,
			firstEpLink
		};
		const delayMs = options?.pagingDelayMs ?? 300;
		for (const url of pagerUrls) try {
			const response = await (options?.request ?? requestPage)(url);
			if (response.status === 403 || response.status === 429) throw new SitePausedError();
			if (!response.ok) break;
			const htmlText = response.html;
			const pageDoc = new DOMParser().parseFromString(htmlText, "text/html");
			if (detectSeriesPageAnomaly(response.status, pageDoc, htmlText).isBlocked) throw new SitePausedError();
			const pageEpisodes = parseRows(pageDoc);
			accumulated = deduplicateAndSortParsedEpisodes(accumulated.concat(pageEpisodes));
			if (options?.shouldStopPaging?.(accumulated, firstEpLink)) break;
			if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
		} catch (e) {
			if (options?.request || e instanceof SitePausedError) throw e;
			console.warn("[Toki Shelf] 회차 목록 갱신 중단", e);
			break;
		}
		return {
			episodes: accumulated,
			firstEpLink
		};
	}
	async function crawlSeriesSnapshotFromDoc(doc, htmlText, category, options) {
		const rscDetail = category === "anime" ? null : extractRscSeriesDetail(htmlText || doc, category, options?.expectedWorkId);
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
		const { episodes, firstEpLink } = await fetchAllParsedEpisodes(doc, category, options);
		const snapshot = buildSeriesSnapshotFromDoc(doc, htmlText, episodes, options?.baseOrigin);
		if (options?.expectedWorkId) {
			const work = {
				category,
				workId: options.expectedWorkId
			};
			snapshot.firstEpLink = firstEpLink ?? episodeLink(snapshot.firstEpLink, work, options.baseOrigin) ?? (category === "novel" && hasMoreNovelRows(doc) ? null : episodes.findLast((ep) => ep.href && ep.href !== "#disabled")?.href ?? null);
		}
		return snapshot;
	}
	async function fetchAndParseSeriesPage(url, category, options) {
		const res = await (options?.request ?? requestPage)(url, { cache: options?.cache ?? "no-store" });
		if (res.status >= 500) throw new Error(`Server error: ${res.status}`);
		const htmlText = res.html;
		const doc = new DOMParser().parseFromString(htmlText, "text/html");
		const anomaly = detectSeriesPageAnomaly(res.status, doc, htmlText);
		if (anomaly.isBlocked || anomaly.is404) return {
			status: res.status,
			anomaly,
			uncollected: false,
			snapshot: null
		};
		const origin = options?.baseOrigin ?? (typeof location !== "undefined" ? location.origin : "https://localhost");
		const resolvedUrl = new URL(url, origin).href;
		const segments = new URL(resolvedUrl).pathname.split("/").filter(Boolean);
		const inferredWorkId = options?.expectedWorkId ?? (segments.length >= 2 ? segments[1] : void 0);
		const snapshot = await crawlSeriesSnapshotFromDoc(doc, htmlText, category, {
			...options,
			baseOrigin: origin,
			currentUrl: resolvedUrl,
			expectedWorkId: inferredWorkId
		});
		const uncollected = res.status === 200 && snapshot.episodes.length === 0 && !!inferredWorkId && hasUncollectedNotice(doc, `/${category}/${inferredWorkId}`);
		return {
			status: res.status,
			anomaly,
			uncollected,
			snapshot
		};
	}
	async function searchSeriesOnSite(query, category, options) {
		const matchType = options?.matchType ?? "";
		const fetchDetails = options?.fetchDetails ?? true;
		const searchUrl = `/search?q=${encodeURIComponent(query)}&kind=${category}${matchType ? `&match=${matchType}` : ""}`;
		const res = await (options?.request ?? requestPage)(searchUrl);
		if (res.status === 403 || res.status === 429) throw new SitePausedError();
		if (!res.ok) return [];
		const htmlText = res.html;
		const doc = new DOMParser().parseFromString(htmlText, "text/html");
		if (detectSeriesPageAnomaly(res.status, doc, htmlText).isBlocked) throw new SitePausedError();
		const found = parseSearchResultsFromDoc(doc, category);
		if (fetchDetails && found.length > 0) {
			const topSlice = found.slice(0, 5);
			await Promise.all(topSlice.map(async (candidate) => {
				try {
					const detailResult = await fetchAndParseSeriesPage(candidate.url, category, {
						request: options?.request,
						shouldStopPaging: () => true
					});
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
	var key$2 = (ep) => `reader.position.${ep.category}.${ep.workId}`;
	function forgetPosition(work) {
		if (work.category === "webtoon" || work.category === "manhwa") TokiStorage.removeItem(key$2(work));
	}
	function remember(ep, count, middle, keyAtCenter) {
		if (!count || !Number.isFinite(middle) || middle < 0 || middle >= count) return;
		const pageKey = keyAtCenter && /^p\d+$/.test(keyAtCenter) ? keyAtCenter : void 0;
		TokiStorage.setItem(key$2(ep), {
			chapter: ep.episodeId,
			count,
			middle,
			pageKey
		});
	}
	function checkpoint(ep, count, slots) {
		const value = TokiStorage.getItem(key$2(ep));
		if (!value || value.chapter !== ep.episodeId || !Number.isFinite(value.middle) || value.middle < 1 || value.middle >= value.count) return null;
		if (value.pageKey && slots) {
			const index = slots.findIndex((page) => page.key === value.pageKey);
			return index < 0 ? null : index + value.middle % 1;
		}
		return value.count === count ? value.middle : null;
	}
	function saveUserBookmarks(marks, sync = true) {
		TokiStore.saveBookmarks(marks, { source: "user" });
		if (sync) TokiGist.push();
	}
	function seed(work, title, now) {
		return {
			id: work.workId,
			title,
			author: "",
			genres: "",
			thumb: "",
			url: `/${work.category}/${work.workId}`,
			latestEp: "",
			firstEpLink: null,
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
			status: "ongoing",
			lastScannedAt: null,
			isMissing: false
		};
	}
	function saveWork(work, snapshot) {
		const marks = TokiStore.getBookmarks();
		if (marks[work.category][work.workId]) return;
		const now = Date.now();
		const { bookmark } = applySeriesSnapshotToBookmark(seed(work, snapshot.title || work.workId, now), snapshot, {
			scanType: "force",
			now
		});
		marks[work.category][work.workId] = {
			...bookmark,
			lastScannedAt: null
		};
		saveUserBookmarks(marks);
	}
	function deleteWork(work, addedAt) {
		return deleteWorks([{
			category: work.category,
			workId: work.workId,
			addedAt
		}]);
	}
	function deleteWorks(targets) {
		if (!targets.length) return false;
		const marks = TokiStore.getBookmarks();
		const records = readAttention();
		for (const { category, workId, addedAt, kind } of targets) {
			const current = marks[category][workId];
			if (!current || current.addedAt !== addedAt || kind && issueKind(current, records) !== kind) return false;
			delete marks[category][workId];
		}
		saveUserBookmarks(marks);
		try {
			updateAttention(marks, new Map());
			for (const { category, workId } of targets) forgetPosition({
				category,
				workId
			});
		} catch {
			emitNotice("작품은 삭제했지만 이 기기의 추가 기록을 지우지 못했어요.", "error");
		}
		return true;
	}
	function recoveredBookmark(current, target, snapshot) {
		const { category, workId } = target;
		const url = "/" + category + "/" + workId;
		if (!snapshot.episodes.length) return null;
		const base = {
			...current,
			id: workId,
			url,
			isMissing: false
		};
		if (current.id !== workId) {
			base.firstEpLink = snapshot.firstEpLink;
			base.nextEp = base.nextEpLink = null;
			if (current.lastReadEpLink || current.lastReadEp || current.playback) {
				const previous = parseRoute(current.lastReadEpLink ?? "");
				if (previous.kind !== "episode" || previous.category !== category || previous.workId !== current.id) return null;
				const found = snapshot.episodes.find((ep) => ep.href === url + "/" + previous.episodeId);
				if (!found?.href || current.lastReadEp && found.label !== current.lastReadEp) return null;
				base.lastReadEpLink = found.href;
			}
		}
		return applySeriesSnapshotToBookmark(base, snapshot, {
			scanType: "force",
			updateTitle: true
		});
	}
	async function recoverWork(work, addedAt, candidate, signal) {
		if (signal.aborted) return "changed";
		if (!candidate.startsWith("/" + work.category + "/")) return "unverified";
		const target = parseRoute(candidate);
		if (target.kind !== "detail" || target.category !== work.category) return "unverified";
		const { snapshot } = await fetchAndParseSeriesPage(target.pathname, work.category, { expectedWorkId: target.workId });
		if (!snapshot) return "unverified";
		const marks = TokiStore.getBookmarks();
		const group = marks[work.category];
		const current = group[work.workId];
		if (signal.aborted || !current || current.addedAt !== addedAt || target.workId !== work.workId && group[target.workId]) return "changed";
		const result = recoveredBookmark(current, target, snapshot);
		if (!result) return "unverified";
		if (target.workId !== work.workId) delete group[work.workId];
		group[target.workId] = result.bookmark;
		saveUserBookmarks(marks);
		return "saved";
	}
	var SITE_COOLDOWN_MS = 6e5;
	var SERVER_REST_MS = 6e4;
	var SCAN_LEASE_TTL_MS = 3e4;
	var ScanFailure = class extends Error {
		cause;
		status;
		constructor(cause, status) {
			super(cause);
			this.cause = cause;
			this.status = status;
		}
	};
	function subscribeScan(listener, onExpired) {
		let remoteOwner;
		let deadline;
		function clearRemote() {
			clearTimeout(deadline);
			remoteOwner = void 0;
		}
		function schedule(expiresAt) {
			clearTimeout(deadline);
			deadline = setTimeout(recheck, Math.min(SCAN_LEASE_TTL_MS, expiresAt - Date.now()));
		}
		function recheck() {
			if (!remoteOwner) return;
			const lease = TokiStorage.getActiveLease(SCAN_LEASE_KEY);
			if (lease?.ownerId === remoteOwner) return schedule(lease.expiresAt);
			clearRemote();
			onExpired?.();
		}
		const unsubscribe = subscribeScanEvent((msg, remote) => {
			if (remote) {
				if (TokiStore.state.isScanning) return;
				const lease = TokiStorage.getActiveLease(SCAN_LEASE_KEY);
				if (msg.type === "PROGRESS") {
					if (!lease || lease.ownerId === TokiStorage.tabId || msg.ownerId && msg.ownerId !== lease.ownerId) return;
					remoteOwner = lease.ownerId;
					schedule(lease.expiresAt);
				} else {
					if (!remoteOwner || msg.ownerId && msg.ownerId !== remoteOwner || lease && lease.ownerId !== remoteOwner) return;
					clearRemote();
				}
			} else clearRemote();
			listener(msg);
		});
		window.addEventListener("pageshow", recheck);
		document.addEventListener("visibilitychange", recheck);
		return () => {
			unsubscribe();
			clearRemote();
			window.removeEventListener("pageshow", recheck);
			document.removeEventListener("visibilitychange", recheck);
		};
	}
	var TokiScanner = {
		isCoolingDown: () => scanDeadline() > 0,
		runBackgroundScan: async function(scanType = "auto", selection) {
			if (restricted()) {
				if (scanType !== "auto") emitNotice("보안 모드에서는 새 회차 확인을 쉬어요.");
				return;
			}
			const wait = scanWait();
			if (wait) {
				if (scanType !== "auto") emitNotice(wait.message);
				return;
			}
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
				if (!navigator.locks) await scan(scanType, selection);
				else await navigator.locks.request("toki_bg_scan_lock", { ifAvailable: true }, async (lock) => {
					if (lock) await scan(scanType, selection);
					else if (scanType !== "auto") emitNotice("다른 탭에서 이미 스캔 중입니다.", "error");
				});
			} catch {
				emitNotice("스캔을 마치지 못했어요. 남은 작품은 다시 확인할 수 있어요.", "error");
				dispatchScanEvent({
					type: "DONE",
					count: 0,
					scanType,
					incomplete: true
				});
			} finally {
				TokiStorage.releaseLease(SCAN_LEASE_KEY);
				TokiStore.state.isScanning = false;
			}
		}
	};
	async function scan(scanType, selection) {
		let savedQueue = TokiStorage.getItem(SCAN_QUEUE_KEY);
		const { queue, deferred } = planScan(scanType, TokiStore.getBookmarks(), savedQueue, Date.now(), selection);
		const totalKeys = queue.length;
		const remaining = new Set(queue);
		const persist = () => {
			if (!TokiStorage.ownsLease("toki_scan_lease")) return;
			const next = remaining.size || deferred.length ? JSON.stringify([...remaining, ...deferred]) : null;
			if (next === savedQueue) return;
			if (next) TokiStorage.setItem(SCAN_QUEUE_KEY, next);
			else TokiStorage.removeItem(SCAN_QUEUE_KEY);
			savedQueue = next;
		};
		if (TokiStorage.getItem("toki_scan_total_v4") !== null) TokiStorage.removeItem(SCAN_TOTAL_KEY);
		persist();
		if (!totalKeys) {
			if (scanType !== "auto") dispatchScanEvent({
				type: "DONE",
				scanType,
				totalKeys,
				count: 0,
				selected: !!selection
			});
			return;
		}
		const pending = [];
		const observations = new Map();
		const batchSize = Math.min(48, Math.max(6, Math.ceil(totalKeys / 12)));
		const flushInterval = totalKeys >= 100 ? 2e3 : 1e3;
		const abort = new AbortController();
		const budget = new RequestBudget(abort.signal);
		let count = 0, recovered = 0, uncollected = 0, missing = 0;
		let cursor = 0, requests = 0, inspected = 0, reported = -1;
		let serverErrors = 0, connectionErrors = 0, failures = 0;
		let issue;
		let until = 0;
		let lastCommit = performance.now();
		let lastProgress = lastCommit;
		let renewAt = Date.now() + 8e3;
		const reportProgress = () => {
			if (reported === inspected) return;
			reported = inspected;
			lastProgress = performance.now();
			dispatchScanEvent({
				type: "PROGRESS",
				scanType,
				current: inspected,
				total: totalKeys
			});
		};
		const canCommit = () => !restricted() && TokiStorage.ownsLease("toki_scan_lease");
		const live = () => !abort.signal.aborted && canCommit();
		const check = () => {
			if (!live() || TokiScanner.isCoolingDown()) {
				abort.abort();
				throw new SitePausedError();
			}
		};
		const stop = (reason, delay = 0) => {
			if (abort.signal.aborted) return;
			issue = reason;
			if (delay > 0) {
				until = Math.max(scanDeadline(), Date.now() + delay);
				TokiStorage.setItem(SCAN_COOLDOWN_UNTIL_KEY, String(until));
			}
			abort.abort();
		};
		const request = async (path, init) => {
			check();
			await budget.take();
			const start = performance.now();
			let success = false;
			try {
				check();
				if (Date.now() >= renewAt) {
					if (!TokiStorage.renewLease("toki_scan_lease", SCAN_LEASE_TTL_MS)) {
						abort.abort();
						throw new Error("스캔 소유권 만료");
					}
					renewAt = Date.now() + 8e3;
				}
				const timeout = AbortSignal.timeout(18e3);
				const signal = AbortSignal.any([abort.signal, timeout]);
				const connectionIssue = (err) => {
					return new ScanFailure(timeout.aborted || err !== null && typeof err === "object" && "name" in err && err.name === "TimeoutError" ? "timeout" : "network");
				};
				requests++;
				const response = await siteRequest(path, {
					...init,
					signal
				}).catch((err) => {
					throw connectionIssue(err);
				});
				check();
				const { status } = response;
				if (status === 403 || status === 429 || status === 503 && response.headers.has("Retry-After")) {
					stop({
						cause: status === 403 ? "access" : status === 429 ? "rate" : "server",
						status
					}, Math.max(SITE_COOLDOWN_MS, retryDelay(response.headers.get("Retry-After"), Date.now())));
					throw new SitePausedError();
				}
				if (!response.ok && status !== 404) throw new ScanFailure(status >= 500 ? "server" : "http", status);
				const page = await readPage(response).catch((err) => {
					throw connectionIssue(err);
				});
				check();
				success = true;
				return page;
			} finally {
				budget.release(success, performance.now() - start);
			}
		};
		const commit = () => {
			if (!pending.length && !observations.size || !canCommit()) return;
			const marks = TokiStore.getBookmarks();
			let additions = 0, migrations = 0;
			for (const { key, base, snapshot, replacement } of pending) {
				const group = marks[key.category];
				const current = group[key.id];
				if (!current || current.addedAt !== base.addedAt || current.url !== base.url) continue;
				observations.set(current, snapshot === "uncollected" ? "uncollected" : null);
				if (snapshot === "uncollected" || snapshot === null) {
					if (snapshot === "uncollected") uncollected++;
					else missing++;
					current.isMissing = snapshot === null;
					current.lastScannedAt = Date.now();
					continue;
				}
				const id = replacement ?? key.id;
				if (id !== key.id && group[id]) continue;
				const result = replacement ? recoveredBookmark(current, {
					category: key.category,
					workId: id
				}, snapshot) : applySeriesSnapshotToBookmark({
					...current,
					isMissing: false
				}, snapshot, { scanType });
				if (!result) {
					missing++;
					current.isMissing = true;
					current.lastScannedAt = Date.now();
					continue;
				}
				const next = result.bookmark;
				if (base.progAt !== current.progAt || base.lastReadAt !== current.lastReadAt) {
					if (replacement) continue;
					next.lastReadEp = current.lastReadEp;
					next.lastReadEpLink = current.lastReadEpLink;
					next.nextEp = current.nextEp;
					next.nextEpLink = current.nextEpLink;
				}
				if (id !== key.id) {
					delete group[key.id];
					migrations++;
				}
				group[id] = next;
				if (result.hasNewEp) additions++;
			}
			if (pending.length) TokiStore.saveBookmarks(marks, { source: "scanner" });
			updateAttention(marks, observations);
			observations.clear();
			for (const patch of pending) remaining.delete(patch.key);
			pending.length = 0;
			lastCommit = performance.now();
			count += additions;
			recovered += migrations;
			persist();
			reportProgress();
		};
		async function inspect(key, base) {
			const opts = {
				request,
				pagingDelayMs: 0
			};
			const page = await fetchAndParseSeriesPage(base.url, key.category, {
				...opts,
				expectedWorkId: key.id,
				knownFirstEpLink: base.firstEpLink,
				shouldStopPaging: (episodes, first) => !!first && episodes.length > 0 && (!base.lastReadEpLink && !base.lastReadEp || findEpisodeIndex(episodes, base.lastReadEpLink, base.lastReadEp) >= 0 || !!base.nextEpLink && base.nextEpLink !== "#disabled" && episodes.some((ep) => !ep.isPaid && ep.href === base.nextEpLink))
			});
			check();
			if (page.anomaly.isBlocked) throw new SitePausedError();
			if (!page.anomaly.is404) {
				if (page.uncollected) return {
					key,
					base,
					snapshot: "uncollected"
				};
				if (!page.snapshot?.episodes.length) throw new ScanFailure("list", page.status);
				return {
					key,
					base,
					snapshot: page.snapshot
				};
			}
			if (key.category !== "anime") {
				const match = findUnambiguousRecoveryMatch(await searchSeriesOnSite(getCleanTitle(base.title), key.category, {
					request,
					fetchDetails: false
				}), base.title);
				const route = match && parseRoute(match.url);
				if (route?.kind === "detail" && route.category === key.category && route.workId !== key.id) {
					const recoveredPage = await fetchAndParseSeriesPage(route.pathname, key.category, opts);
					if (recoveredPage.anomaly.isBlocked) throw new SitePausedError();
					if (recoveredPage.snapshot?.episodes.length) return {
						key,
						base,
						snapshot: recoveredPage.snapshot,
						replacement: route.workId
					};
				}
			}
			return {
				key,
				base,
				snapshot: null
			};
		}
		async function worker() {
			while (cursor < queue.length && live()) {
				const key = queue[cursor++];
				const base = TokiStore.getWork(key.category, key.id);
				if (!base) {
					remaining.delete(key);
					inspected++;
					continue;
				}
				let patch;
				try {
					patch = await inspect(key, base);
					check();
					serverErrors = connectionErrors = 0;
				} catch (err) {
					if (!live()) {
						abort.abort();
						return;
					}
					remaining.delete(key);
					remaining.add(key);
					if (err instanceof SitePausedError) {
						stop({ cause: "verification" }, SITE_COOLDOWN_MS);
						return;
					}
					if (!(err instanceof ScanFailure)) {
						stop({ cause: "internal" });
						return;
					}
					issue = {
						cause: err.cause,
						status: err.status
					};
					observations.set(base, "failed");
					failures++;
					inspected++;
					if (err.cause === "list") deferListFailure(key, Date.now());
					if (performance.now() - lastProgress >= 300) reportProgress();
					serverErrors = err.cause === "server" ? serverErrors + 1 : 0;
					connectionErrors = err.cause === "network" || err.cause === "timeout" ? connectionErrors + 1 : 0;
					if (serverErrors >= 3) stop(issue, SERVER_REST_MS);
					else if (connectionErrors >= 3) stop(issue);
					continue;
				}
				inspected++;
				pending.push(patch);
				if (pending.length >= batchSize || performance.now() - lastCommit >= flushInterval || !count && patch.snapshot && patch.snapshot !== "uncollected" && patch.snapshot.episodes.find((e) => !e.isPaid)?.label !== base.latestEp) commit();
				else if (performance.now() - lastProgress >= 300) reportProgress();
			}
		}
		const suspend = () => {
			try {
				commit();
				persist();
			} finally {
				abort.abort();
			}
		};
		const stopHidden = () => {
			if (document.hidden && scanType === "auto") suspend();
		};
		reportProgress();
		window.addEventListener("pagehide", suspend);
		document.addEventListener("visibilitychange", stopHidden);
		try {
			await Promise.all(Array.from({ length: Math.min(15, totalKeys) }, worker));
			if (live() || issue) commit();
			persist();
			if (live()) reportProgress();
			const result = {
				type: "DONE",
				count,
				recovered,
				uncollected,
				missing,
				selected: !!selection,
				force: scanType === "force",
				scanType,
				totalKeys,
				incomplete: abort.signal.aborted || remaining.size > 0
			};
			if (issue && canCommit()) {
				saveScanIncident({
					...issue,
					at: Date.now(),
					mode: scanType,
					requests,
					remaining: remaining.size,
					total: totalKeys,
					until
				});
				if (scanType !== "auto") {
					const reason = scanWait()?.message ?? describeIssue(issue);
					const hasIssues = uncollected || missing || failures;
					emitNotice(`${reason} · ${scanSummary(result, remaining.size)}`, "error", hasIssues ? "attention" : void 0);
				}
			}
			if (live() && TokiGist.getMode()) TokiGist.push();
			dispatchScanEvent(result);
		} finally {
			abort.abort();
			window.removeEventListener("pagehide", suspend);
			document.removeEventListener("visibilitychange", stopHidden);
		}
	}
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
		} else l = r.__e = F$2(u.__e, r, u, i, f, o, e, c, a, t);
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
	function F$2(t, r, u, i, f, o, e, l, c, a) {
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
	function F$1(n, u) {
		var i = y$2(t$1++, 4);
		!a$2.__s && E(i.__H, u) && (i.__P = !1, i.__ = n, i.u = u, r$1.__h.push(i));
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
	function b$2(n, t) {
		return f$2 = 8, w$2(function() {
			return n;
		}, t);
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
		return typeof navigator !== "undefined" && /Android|iPhone|iPad/i.test(navigator.userAgent);
	}
	var themeSignal = y$1("light");
	var compactViewportSignal = y$1(detectCompactViewport());
	var bookmarksSignal = y$1(TokiStore.getBookmarks());
	var attentionSignal = y$1(readAttention());
	var reviewOpenSignal = y$1(false);
	function syncAttention() {
		const next = readAttention();
		if (JSON.stringify(attentionSignal.peek()) !== JSON.stringify(next)) attentionSignal.value = next;
	}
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
		syncAttention();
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
		TokiStorage.subscribeKey(SCAN_ATTENTION_KEY, syncAttention);
		TokiStore.subscribe((change) => {
			if (change !== "scan-time") bookmarksSignal.value = TokiStore.getBookmarks();
			storeRevisionSignal.value++;
		});
	}
	var marker_default = ":host,.toki-shadow-root,[data-theme=light]{--toki-bg:#fff;--toki-bg-sub:#f4f6f8;--toki-bg-elevated:#fff;--toki-bg-input:#fff;--toki-bg-muted-btn:#f1f3f6;--toki-bg-muted-btn-hover:#e5e9ef;--toki-border:#e5e7eb;--toki-border-strong:#d1d5db;--toki-border-dashed:#cbd5e1;--toki-text:#1f232b;--toki-text-sub:#4b5563;--toki-text-muted:#8b93a3;--toki-brand:#e63946;--toki-brand-hover:#d62839;--toki-brand-soft:#e6394614;--toki-brand-border:#e6394647;--toki-blue:#2563eb;--toki-blue-hover:#1d4ed8;--toki-blue-soft:#2563eb17;--toki-blue-border:#2563eb47;--toki-green:#10b981;--toki-green-hover:#059669;--toki-green-soft:#10b9811a;--toki-amber:#d97706;--toki-amber-soft:#d977061a;--toki-card-shadow:0 1px 2px #0f172a0a, 0 4px 12px #0f172a08;--toki-card-hover-shadow:0 8px 22px #0f172a14;--toki-up-card-bg:#ffeef2;--toki-up-card-border:#f9b8c6;--toki-up-card-hover-border:#f48ca4;--toki-up-card-shadow:0 3px 12px #f43f5e14, 0 1px 2px #f43f5e0d;--toki-up-card-hover-shadow:0 8px 22px #f43f5e24;--toki-up-sub-btn-bg:#fffffff0;--toki-up-sub-btn-border:#f5c2ce;--toki-up-sub-btn-hover-bg:#fff;--toki-up-del-bg:#ffffffb8;--toki-up-accent:#f43f5e;--toki-up-accent-hover:#e11d48;--toki-clr-card-bg:#f3f6fa;--toki-clr-card-border:#e2e8f0;--toki-done-bg:#eef2f6;--toki-done-text:#64748b;--toki-dropdown-bg:#fff;--toki-dropdown-shadow:0 12px 32px #0f172a24, 0 2px 6px #0f172a0f;--toki-modal-bg:#fff;--toki-modal-cancel:#eef2f6;--toki-missing-bg:#e639460f;--toki-missing-border:#e63946;--toki-select-chevron:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\");--lightningcss-light:initial;--lightningcss-dark: ;color-scheme:light}.toki-shadow-root[data-theme=dark],[data-theme=dark]{--toki-bg:#1b1e26;--toki-bg-sub:#14171f;--toki-bg-elevated:#232733;--toki-bg-input:#12151c;--toki-bg-muted-btn:#262b38;--toki-bg-muted-btn-hover:#303646;--toki-border:#2c3242;--toki-border-strong:#3b4256;--toki-border-dashed:#3b4256;--toki-text:#f1f5f9;--toki-text-sub:#94a3b8;--toki-text-muted:#64748b;--toki-brand:#ff5463;--toki-brand-hover:#ff3b4d;--toki-brand-soft:#ff546324;--toki-brand-border:#ff54635c;--toki-blue:#3b82f6;--toki-blue-hover:#60a5fa;--toki-blue-soft:#3b82f629;--toki-blue-border:#3b82f661;--toki-green:#10b981;--toki-green-hover:#34d399;--toki-green-soft:#10b98129;--toki-amber:#f59e0b;--toki-amber-soft:#f59e0b29;--toki-card-shadow:0 2px 8px #00000047;--toki-card-hover-shadow:0 10px 26px #0000006b;--toki-up-card-bg:#2c1e28;--toki-up-card-border:#fb718573;--toki-up-card-hover-border:#fb7185b8;--toki-up-card-shadow:0 4px 16px #f43f5e24;--toki-up-card-hover-shadow:0 10px 26px #f43f5e3d;--toki-up-sub-btn-bg:#ffffff14;--toki-up-sub-btn-border:#fb71854d;--toki-up-sub-btn-hover-bg:#ffffff24;--toki-up-del-bg:#ffffff12;--toki-up-accent:#fb7185;--toki-up-accent-hover:#f43f5e;--toki-clr-card-bg:#151821;--toki-clr-card-border:#252a37;--toki-done-bg:#252a37;--toki-done-text:#94a3b8;--toki-dropdown-bg:#212530;--toki-dropdown-shadow:0 16px 38px #0000008c;--toki-modal-bg:#1e222d;--toki-modal-cancel:#2a3040;--toki-missing-bg:#ff54631f;--toki-missing-border:#ff5463;--toki-select-chevron:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\");--lightningcss-light: ;--lightningcss-dark:initial;color-scheme:dark}.toki-shadow-root,.toki-shadow-root *,.toki-shadow-root :before,.toki-shadow-root :after{box-sizing:border-box}.toki-shadow-root{color:var(--toki-text);letter-spacing:-.015em;-webkit-font-smoothing:antialiased;text-rendering:optimizelegibility;font-family:Pretendard Variable,Pretendard,-apple-system,BlinkMacSystemFont,Apple SD Gothic Neo,Noto Sans KR,Malgun Gothic,Segoe UI,sans-serif;line-height:1.4}.toki-shadow-root svg{flex-shrink:0;display:block}.toki-shadow-root button,.toki-shadow-root input,.toki-shadow-root select,.toki-shadow-root textarea{letter-spacing:inherit;margin:0;font-family:inherit}.toki-shadow-root button{appearance:none;vertical-align:middle;justify-content:center;align-items:center;line-height:1;display:inline-flex}@keyframes pulseUP{0%{box-shadow:0 0 #e6394673}70%{box-shadow:0 0 0 5px #e6394600}to{box-shadow:0 0 #e6394600}}@keyframes toastFadeIn{0%{opacity:0;transform:translateY(14px)scale(.97)}to{opacity:1;transform:translateY(0)scale(1)}}@keyframes modalFadeIn{0%{opacity:0}to{opacity:1}}@keyframes modalSlideIn{0%{opacity:0;transform:translateY(-12px)scale(.98)}to{opacity:1;transform:translateY(0)scale(1)}}@keyframes sheetSlideUp{0%{opacity:0;transform:translateY(28px)}to{opacity:1;transform:translateY(0)}}@keyframes alertPulse{0%,to{border-color:#e6394673}50%{border-color:#e63946}}@keyframes toki-spin{to{transform:rotate(360deg)}}.toki-dashboard-shell{width:100%;max-width:1240px;margin:0 auto}.toki-top-bar{justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;display:flex}.toki-category-tabs{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:12px;align-items:center;gap:4px;min-width:0;padding:4px;display:inline-flex}.toki-tab-btn{height:38px;color:var(--toki-text-sub);cursor:pointer;white-space:nowrap;background:0 0;border:1px solid #0000;border-radius:9px;gap:7px;padding:0 16px;font-size:14px;font-weight:700;transition:background-color .16s,color .16s,box-shadow .16s,border-color .16s}@media (hover:hover){.toki-tab-btn:hover:not(.active){color:var(--toki-text);background:#80808012}}.toki-tab-btn.active{background:var(--toki-bg-elevated);color:var(--toki-text);border-color:var(--toki-border);font-weight:800;box-shadow:0 2px 8px #0f172a12}.toki-tab-btn.active .toki-tab-icon{color:var(--toki-brand)}.tab-count{background:var(--toki-bg-muted-btn);height:19px;color:var(--toki-text-muted);border-radius:999px;justify-content:center;align-items:center;padding:0 6px;font-size:11px;font-weight:700;line-height:1;display:inline-flex}.toki-tab-btn.active .tab-count{background:var(--toki-blue-soft);color:var(--toki-blue)}.tab-badge.has-up{background:var(--toki-brand);color:#fff;border-radius:999px;justify-content:center;align-items:center;min-width:20px;height:19px;padding:0 6px;font-size:11px;font-weight:800;line-height:1;animation:2.2s infinite pulseUP;display:inline-flex}.toki-utility-group{flex-shrink:0;align-items:center;gap:8px;display:flex}.toki-util-btn{cursor:pointer;border:1px solid var(--toki-border);background:var(--toki-bg);height:38px;color:var(--toki-text);white-space:nowrap;border-radius:10px;gap:7px;padding:0 14px;font-size:13px;font-weight:700;transition:background-color .16s,border-color .16s,transform .12s;box-shadow:0 1px 2px #0f172a0a}@media (hover:hover){.toki-util-btn:hover{background:var(--toki-bg-sub);border-color:var(--toki-border-strong)}}.toki-util-btn.sec-mode{background:var(--toki-amber-soft);color:var(--toki-amber);border-color:#d9770673}.toki-status-dot{background:var(--toki-text-muted);border-radius:50%;flex-shrink:0;width:7px;height:7px}.toki-status-dot.online{background:var(--toki-green);box-shadow:0 0 0 3px var(--toki-green-soft)}.toki-status-dot.sec{background:var(--toki-amber)}.toki-scan-split{border-radius:10px;align-items:stretch;height:38px;display:inline-flex;position:relative;overflow:hidden;box-shadow:0 2px 8px #2563eb3d}.toki-scan-btn{background:var(--toki-blue);color:#fff;cursor:pointer;white-space:nowrap;-webkit-user-select:none;user-select:none;touch-action:manipulation;border:none;gap:7px;height:100%;padding:0 14px;font-size:13px;font-weight:700;transition:background-color .18s,transform .15s;position:relative}@media (hover:hover){.toki-scan-btn:hover:not(:disabled){background:var(--toki-blue-hover)}}.toki-scan-btn.pressing{background:#1e40af}.toki-scan-btn.scanning{cursor:default;background:#475569}.toki-scan-btn .scan-icon{justify-content:center;align-items:center;display:inline-flex}.toki-scan-btn.scanning .scan-icon svg{animation:.9s linear infinite toki-spin}.toki-scan-force-btn{background:var(--toki-blue);color:#ffffffeb;cursor:pointer;border:none;border-left:1px solid #ffffff38;width:34px;height:100%;padding:0;transition:background-color .18s}@media (hover:hover){.toki-scan-force-btn:hover:not(:disabled){color:#fff;background:#1e40af}}.toki-scan-force-btn:disabled{opacity:.65;cursor:default;background:#475569}.toki-scan-progress-track{pointer-events:none;background:#ffffff38;height:3px;position:absolute;bottom:0;left:0;right:0}.toki-scan-progress-fill{background:#38bdf8;height:100%;transition:width .2s}.toki-toolbar-card{background:var(--toki-bg);border:1px solid var(--toki-border);box-shadow:var(--toki-card-shadow);border-radius:14px;flex-direction:column;gap:10px;margin-bottom:16px;padding:12px 14px;display:flex}.toki-toolbar-tier{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;display:flex}.toki-toolbar-divider{background:var(--toki-border);opacity:.7;height:1px}.toki-stat-chips{flex-wrap:wrap;align-items:center;gap:6px;min-width:0;display:flex}.toki-stat-chip{border:1px solid var(--toki-border);background:var(--toki-bg-sub);height:34px;color:var(--toki-text-sub);cursor:pointer;white-space:nowrap;-webkit-user-select:none;user-select:none;border-radius:999px;gap:6px;padding:0 11px;font-size:12.5px;font-weight:700;transition:all .15s}@media (hover:hover){.toki-stat-chip:hover:not(.active){border-color:var(--toki-border-strong);background:var(--toki-bg-muted-btn);color:var(--toki-text)}}.toki-stat-chip .chip-num{font-variant-numeric:tabular-nums;color:var(--toki-text);font-weight:800}.toki-stat-chip.chip-up .chip-num{color:var(--toki-brand)}.toki-stat-chip.chip-reading .chip-num{color:var(--toki-green)}.toki-stat-chip.chip-ongoing .chip-num{color:var(--toki-blue)}.toki-stat-chip.chip-completed .chip-num{color:var(--toki-amber)}.toki-stat-chip.active{background:var(--toki-text);border-color:var(--toki-text);color:var(--toki-bg)}.toki-stat-chip.active .chip-num{color:var(--toki-bg);opacity:.9}.toki-stat-chip.chip-up.active{background:var(--toki-brand);border-color:var(--toki-brand);color:#fff}.toki-stat-chip.chip-up.active .chip-num{color:#fff}.toki-search-wrap{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:9px;align-items:center;gap:7px;width:240px;height:34px;padding:0 10px;transition:border-color .16s,box-shadow .16s,background-color .16s;display:flex;position:relative}.toki-search-wrap:focus-within{background:var(--toki-bg-input);border-color:var(--toki-blue);box-shadow:0 0 0 3px var(--toki-blue-soft)}.toki-search-icon{color:var(--toki-text-muted);align-items:center;display:inline-flex}.toki-search-input{color:var(--toki-text);background:0 0;border:none;outline:none;flex:1;min-width:0;height:100%;padding:0;font-size:13px;font-weight:600}.toki-search-input::placeholder{color:var(--toki-text-muted);font-weight:500}.toki-search-clear{background:var(--toki-bg-muted-btn);width:20px;height:20px;color:var(--toki-text-sub);cursor:pointer;border:none;border-radius:50%;flex-shrink:0;padding:0}@media (hover:hover){.toki-search-clear:hover{background:var(--toki-brand);color:#fff}}.toki-refine-left,.toki-refine-right{flex-wrap:wrap;align-items:center;gap:7px;display:flex}.toki-ctrl-btn{cursor:pointer;border:1px solid var(--toki-border);background:var(--toki-bg);height:34px;color:var(--toki-text-sub);white-space:nowrap;-webkit-user-select:none;user-select:none;border-radius:8px;gap:6px;padding:0 11px;font-size:12.5px;font-weight:700;transition:all .15s}@media (hover:hover){.toki-ctrl-btn:hover{background:var(--toki-bg-sub);color:var(--toki-text);border-color:var(--toki-border-strong)}}.toki-ctrl-btn.active{background:var(--toki-blue-soft);border-color:var(--toki-blue-border);color:var(--toki-blue)}.toki-ctrl-btn.pin-up.active{background:var(--toki-brand-soft);border-color:var(--toki-brand-border);color:var(--toki-brand)}.toki-ctrl-btn.pin-clr.active{background:var(--toki-green-soft);color:var(--toki-green);border-color:#10b98159}.toki-ctrl-btn.mode-toggle{background:var(--toki-bg-sub);color:var(--toki-text);font-weight:800}.toki-ctrl-btn.mode-toggle.or-mode{background:var(--toki-green-soft);color:var(--toki-green);border-color:#10b98159}.toki-ctrl-btn.reset-btn{color:var(--toki-brand);border-color:var(--toki-brand-border);background:var(--toki-brand-soft)}@media (hover:hover){.toki-ctrl-btn.reset-btn:hover{background:var(--toki-brand);color:#fff}}.toki-result-summary{color:var(--toki-text-muted);font-variant-numeric:tabular-nums;padding:0 4px;font-size:12px;font-weight:700}.toki-view-switch{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:8px;align-items:center;height:34px;padding:2px;display:inline-flex}.toki-view-btn{height:28px;color:var(--toki-text-muted);cursor:pointer;background:0 0;border:none;border-radius:6px;gap:5px;padding:0 9px;font-size:12px;font-weight:700;transition:all .14s}.toki-view-btn.active{background:var(--toki-bg-elevated);color:var(--toki-text);box-shadow:0 1px 3px #00000014}.toki-dropdown{display:inline-flex;position:relative}.toki-select-trigger{justify-content:space-between;min-width:136px}.toki-dropdown-menu{background:var(--toki-dropdown-bg);border:1px solid var(--toki-border);box-shadow:var(--toki-dropdown-shadow);z-index:120;border-radius:12px;padding:12px;display:none;position:absolute;top:calc(100% + 6px);left:0}.toki-dropdown-menu.show{display:grid}.toki-genre-popover{grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:6px;width:540px;max-width:90vw;max-height:360px;overflow-y:auto}.toki-sort-popover{grid-template-columns:1fr;gap:2px;width:164px;padding:6px;left:auto;right:0}.toki-genre-item{cursor:pointer;background:var(--toki-bg-sub);border:1px solid var(--toki-border);height:32px;color:var(--toki-text-sub);white-space:nowrap;text-overflow:ellipsis;border-radius:7px;justify-content:center;align-items:center;gap:5px;padding:0 8px;font-size:12px;font-weight:700;transition:all .14s;display:inline-flex;overflow:hidden}@media (hover:hover){.toki-genre-item:hover:not(.active){background:var(--toki-bg-muted-btn);color:var(--toki-text)}}.toki-genre-item.active{background:var(--toki-blue);border-color:var(--toki-blue);color:#fff}.toki-sort-item{cursor:pointer;height:34px;color:var(--toki-text-sub);border-radius:7px;justify-content:space-between;align-items:center;padding:0 10px;font-size:12.5px;font-weight:700;transition:background-color .14s,color .14s;display:flex}@media (hover:hover){.toki-sort-item:hover:not(.active){background:var(--toki-bg-sub);color:var(--toki-text)}}.toki-sort-item.active{background:var(--toki-blue-soft);color:var(--toki-blue)}.toki-card-grid{grid-template-columns:1fr;gap:12px;display:grid}.toki-pc .toki-card-grid.mode-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}@media (width<=960px){.toki-pc .toki-card-grid.mode-grid{grid-template-columns:1fr}}.toki-card{background:var(--toki-bg);border:1px solid var(--toki-border);box-shadow:var(--toki-card-shadow);border-radius:14px;flex-direction:column;justify-content:space-between;gap:12px;min-width:0;padding:14px;transition:border-color .18s,box-shadow .18s,transform .18s;display:flex;position:relative}@media (hover:hover){.toki-pc .toki-card:hover{border-color:var(--toki-border-strong);box-shadow:var(--toki-card-hover-shadow);transform:translateY(-1px)}}.toki-card.has-up{background:var(--toki-up-card-bg);border:1.5px solid var(--toki-up-card-border);box-shadow:var(--toki-up-card-shadow)}@media (hover:hover){.toki-pc .toki-card.has-up:hover{border-color:var(--toki-up-card-hover-border);box-shadow:var(--toki-up-card-hover-shadow)}}.toki-card.has-up .toki-thumb{border-color:var(--toki-up-sub-btn-border)}.toki-card.has-up .toki-btn-secondary{background:var(--toki-up-sub-btn-bg);border-color:var(--toki-up-sub-btn-border)}@media (hover:hover){.toki-card.has-up .toki-btn-secondary:hover{background:var(--toki-up-sub-btn-hover-bg);border-color:var(--toki-up-card-hover-border)}}.toki-card.has-up .toki-btn-primary{background:var(--toki-up-accent);box-shadow:0 3px 10px #f43f5e38}@media (hover:hover){.toki-card.has-up .toki-btn-primary:hover{background:var(--toki-up-accent-hover)}}.toki-card.is-clr{background:var(--toki-clr-card-bg);border-color:var(--toki-clr-card-border)}.toki-card.is-missing{background:var(--toki-missing-bg);border-color:var(--toki-missing-border);animation:2.5s infinite alertPulse}.toki-pc .toki-card-grid.mode-list .toki-card{flex-direction:row;align-items:center;gap:18px;padding:12px 16px}.toki-pc .toki-card-grid.mode-list .toki-card-head{flex:1;min-width:0;padding-right:0}.toki-pc .toki-card-grid.mode-list .toki-meta-box{flex-flow:wrap;gap:6px 16px}.toki-pc .toki-card-grid.mode-list .toki-actions{flex:none;align-items:center;width:auto}.toki-pc .toki-card-grid.mode-list .toki-actions .toki-btn{flex:none;min-width:146px;padding:0 16px}.toki-card-head{align-items:flex-start;gap:10px;min-width:0;display:flex;position:relative}.toki-card-top{min-width:0;color:inherit;flex:1;align-items:flex-start;gap:13px;text-decoration:none;display:flex}.toki-thumb{background:var(--toki-bg-muted-btn);border:1px solid var(--toki-border);width:74px;height:98px;color:var(--toki-text-muted);border-radius:8px;flex-shrink:0;justify-content:center;align-items:center;display:flex;overflow:hidden}.toki-thumb img{object-fit:cover;width:100%;height:100%;display:block}.toki-info{flex-direction:column;flex:1;gap:4px;min-width:0;display:flex}.toki-title-row{flex-wrap:wrap;align-items:center;gap:6px;min-width:0;display:flex}.toki-title{color:var(--toki-text);align-items:center;gap:6px;min-width:0;font-size:15.5px;font-weight:800;line-height:1.35;display:flex}.toki-title .title-text{word-break:keep-all;overflow-wrap:anywhere;-webkit-line-clamp:2;-webkit-box-orient:vertical;min-width:0;display:-webkit-box;overflow:hidden}@media (hover:hover){.toki-card-top:hover .title-text{color:var(--toki-brand)}}.toki-badge{white-space:nowrap;border-radius:5px;flex-shrink:0;justify-content:center;align-items:center;height:20px;padding:0 6px;font-size:11px;font-weight:800;line-height:1;display:inline-flex}.toki-badge.status-ongoing{background:var(--toki-blue-soft);color:var(--toki-blue)}.toki-badge.status-completed{background:var(--toki-amber-soft);color:var(--toki-amber)}.toki-up-badge{background:var(--toki-up-accent);color:#fff;white-space:nowrap;border-radius:999px;flex-shrink:0;justify-content:center;align-items:center;height:20px;padding:0 7.5px;font-size:10.5px;font-weight:900;line-height:1;animation:2.4s infinite pulseUP;display:inline-flex}.toki-clr-badge{background:var(--toki-done-bg);height:20px;color:var(--toki-done-text);white-space:nowrap;border-radius:5px;flex-shrink:0;justify-content:center;align-items:center;padding:0 6px;font-size:10.5px;font-weight:800;line-height:1;display:inline-flex}.toki-missing-badge{background:var(--toki-brand);color:#fff;white-space:nowrap;border-radius:5px;flex-shrink:0;justify-content:center;align-items:center;height:20px;padding:0 6px;font-size:10.5px;font-weight:800;line-height:1;display:inline-flex}.toki-submeta-row{color:var(--toki-text-sub);flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;line-height:1.3;display:flex}.toki-author{color:var(--toki-text-sub);font-weight:700}.toki-genre{color:var(--toki-text-muted);text-overflow:ellipsis;white-space:nowrap;max-width:100%;font-size:11.5px;font-weight:500;overflow:hidden}.toki-paid-pill{background:var(--toki-brand-soft);height:19px;color:var(--toki-brand);border-radius:4px;align-items:center;gap:3px;padding:0 6px;font-size:11px;font-weight:700;line-height:1;display:inline-flex}.toki-meta-box{flex-direction:column;gap:3px;margin-top:2px;display:flex}.toki-meta-row{color:var(--toki-text-sub);white-space:nowrap;text-overflow:ellipsis;align-items:center;gap:5px;font-size:12.5px;line-height:1.3;display:flex;overflow:hidden}.toki-meta-label{color:var(--toki-text-muted);font-size:12px;font-weight:600}.toki-ep-latest{color:var(--toki-brand);font-weight:800}.toki-ep-read{color:var(--toki-green);font-weight:800}.toki-date-sub{color:var(--toki-text-muted);font-variant-numeric:tabular-nums;font-size:11px}.toki-card-del-btn{width:32px;height:32px;color:var(--toki-text-muted);cursor:pointer;background:0 0;border:1px solid #0000;border-radius:8px;flex-shrink:0;padding:0;transition:background-color .15s,color .15s,border-color .15s}@media (hover:hover){.toki-card-del-btn:hover{background:var(--toki-brand-soft);border-color:var(--toki-brand-border);color:var(--toki-brand)}}.toki-actions{align-items:center;gap:8px;width:100%;display:flex}.toki-btn{text-align:center;cursor:pointer;white-space:nowrap;border:1px solid #0000;border-radius:9px;justify-content:center;align-items:center;gap:6px;min-width:0;height:38px;padding:0 14px;font-size:13px;font-weight:700;line-height:1;text-decoration:none;transition:background-color .16s,border-color .16s,color .16s,filter .16s,transform .12s;display:inline-flex}.toki-btn .btn-label{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.toki-btn-secondary{background:var(--toki-bg-muted-btn);border-color:var(--toki-border);color:var(--toki-text);flex:1}@media (hover:hover){.toki-btn-secondary:hover{background:var(--toki-bg-muted-btn-hover);border-color:var(--toki-border-strong)}}.toki-btn-primary{background:var(--toki-brand);color:#fff;flex:1.25;box-shadow:0 2px 8px #e6394638}@media (hover:hover){.toki-btn-primary:hover{background:var(--toki-brand-hover);color:#fff}}.toki-btn-start{background:var(--toki-blue);color:#fff;flex:1;box-shadow:0 2px 8px #2563eb33}@media (hover:hover){.toki-btn-start:hover{background:var(--toki-blue-hover);color:#fff}}.toki-btn-done{background:var(--toki-done-bg);color:var(--toki-done-text);cursor:default;flex:1}.toki-empty-box{text-align:center;background:var(--toki-bg);border:1px dashed var(--toki-border-dashed);border-radius:14px;flex-direction:column;align-items:center;gap:10px;padding:68px 20px;display:flex}.toki-empty-icon{background:var(--toki-bg-sub);width:52px;height:52px;color:var(--toki-text-muted);border-radius:14px;justify-content:center;align-items:center;display:flex}.toki-empty-title{color:var(--toki-text);font-size:16px;font-weight:800}.toki-empty-sub{color:var(--toki-text-muted);font-size:13px}.toki-toast-container{bottom:calc(22px + env(safe-area-inset-bottom,0px));z-index:2147483646;pointer-events:none;flex-direction:column-reverse;align-items:center;gap:8px;width:max-content;max-width:92vw;display:flex;position:fixed;left:50%;transform:translate(-50%)}.toki-toast{pointer-events:auto;cursor:pointer;color:#fff;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);white-space:normal;word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance;text-align:center;background:#181c24f0;border:1px solid #ffffff1a;border-radius:999px;max-width:90vw;padding:11px 20px;font-size:13.5px;font-weight:700;line-height:1.3;transition:opacity .2s,transform .2s;animation:.22s ease-out toastFadeIn;box-shadow:0 8px 24px #0000003d}.toki-toast.error{color:#ffd3d3}.toki-toast strong{color:#a5dcff;text-underline-offset:3px;flex:none;margin-left:12px;text-decoration:underline}.toki-toast.hiding{opacity:0;transform:translateY(10px)}dialog.toki-modal-backdrop{width:100%;max-width:none;height:100%;max-height:none;color:inherit;overscroll-behavior:contain;border:0;margin:0}dialog.toki-modal-backdrop:not([open]){display:none}dialog.toki-modal-backdrop::backdrop{background:0 0}.toki-modal-backdrop,.toki-sync-modal-bg{z-index:2147483645;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);background:#0f121a94;justify-content:center;align-items:center;padding:16px;animation:.18s ease-out modalFadeIn;display:flex;position:fixed;inset:0}.toki-sync-modal-bg{z-index:2147483644}.toki-modal{background:var(--toki-modal-bg);border:1px solid var(--toki-border);text-align:center;border-radius:16px;width:340px;max-width:100%;padding:22px;animation:.22s ease-out forwards modalSlideIn;box-shadow:0 20px 45px #00000047}.toki-modal-title{color:var(--toki-text);margin-bottom:8px;font-size:17px;font-weight:800}.toki-modal-desc{overflow-wrap:anywhere;max-height:45dvh;color:var(--toki-text-sub);white-space:pre-line;margin-bottom:18px;font-size:13.5px;line-height:1.55;overflow:auto}.toki-modal-btns{justify-content:center;gap:8px;display:flex}.toki-modal-btns.is-column{flex-direction:column}.toki-modal-btn{cursor:pointer;border:none;border-radius:10px;flex:1;gap:6px;height:42px;min-height:42px;padding:0 14px;font-size:13.5px;font-weight:700}.toki-modal-btns.is-column .toki-modal-btn{flex:none;width:100%;height:44px;min-height:44px}.toki-modal-btn.cancel{background:var(--toki-modal-cancel);color:var(--toki-text)}.toki-modal-btn.confirm{background:var(--toki-brand);color:#fff}.toki-modal-btn.primary{background:var(--toki-blue);color:#fff}.toki-recovery-modal{background:var(--toki-modal-bg);border:1px solid var(--toki-border);text-align:left;border-radius:16px;width:440px;max-width:100%;max-height:min(85dvh,100% - 24px);padding:22px;animation:.22s ease-out forwards modalSlideIn;overflow-y:auto;box-shadow:0 20px 45px #00000047}.toki-modal-head-row{justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;display:flex}.toki-icon-close-btn{background:var(--toki-bg-sub);width:32px;height:32px;color:var(--toki-text-sub);cursor:pointer;border:1px solid #0000;border-radius:8px;flex-shrink:0;padding:0}@media (hover:hover){.toki-icon-close-btn:hover{background:var(--toki-bg-muted-btn-hover);color:var(--toki-text)}}.toki-recovery-modal .toki-spinner{border:3.5px solid var(--toki-border);border-top-color:var(--toki-brand);border-radius:50%;width:36px;height:36px;margin:22px auto;animation:.9s linear infinite toki-spin}.toki-recovery-item{border:1px solid var(--toki-border);cursor:pointer;background:var(--toki-bg-sub);border-radius:10px;align-items:center;gap:12px;margin-bottom:8px;padding:11px;transition:border-color .16s,background-color .16s,transform .16s;display:flex}@media (hover:hover){.toki-recovery-item:hover{border-color:var(--toki-brand);background:var(--toki-brand-soft);transform:translateY(-1px)}}.toki-sync-modal-box{background:var(--toki-modal-bg);border:1px solid var(--toki-border);text-align:left;border-radius:18px;flex-direction:column;width:544px;max-width:100%;max-height:min(88dvh,100% - 24px);padding:18px 22px;animation:.22s ease-out forwards modalSlideIn;display:flex;position:relative;overflow:hidden;box-shadow:0 20px 50px #00000052}.toki-sync-modal-head{border-bottom:1px solid var(--toki-border);flex-shrink:0;padding-bottom:10px}.toki-sync-modal-body{overscroll-behavior:contain;flex:auto;min-height:0;padding:12px 0 4px;overflow-y:auto}.toki-sheet-handle{display:none}.toki-sync-title{color:var(--toki-text);justify-content:space-between;align-items:center;gap:8px;margin-bottom:0;font-size:17.5px;font-weight:800;display:flex}.toki-sync-title-left{align-items:center;gap:8px;min-width:0;display:flex}.toki-sync-title-right{flex-shrink:0;align-items:center;gap:6px;display:flex}.toki-sec-banner{background:var(--toki-bg-sub);border:1px solid var(--toki-border);color:var(--toki-text-sub);border-radius:10px;margin-bottom:12px;padding:10px 12px;font-size:12px;line-height:1.5}.toki-sec-banner.active{background:var(--toki-amber-soft);color:var(--toki-amber);border-color:#d9770673;font-weight:600}.toki-sync-section{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:12px;margin-bottom:12px;padding:14px;transition:opacity .2s}.toki-sync-section-header{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;display:flex}.toki-sync-section-title{color:var(--toki-text);align-items:center;gap:6px;font-size:13.5px;font-weight:800;display:inline-flex}.toki-sync-section-sub{color:var(--toki-text-muted);font-size:11px;font-weight:600}.toki-sync-input{border:1px solid var(--toki-border-strong);background:var(--toki-bg-input);width:100%;height:38px;min-height:38px;color:var(--toki-text);border-radius:8px;flex-shrink:0;padding:0 12px;font-size:13px;line-height:normal}.toki-sync-btn{cursor:pointer;background:var(--toki-bg);height:38px;color:var(--toki-text);border:1px solid var(--toki-border-strong);white-space:nowrap;border-radius:8px;gap:6px;padding:0 12px;font-size:12.5px;font-weight:700;transition:all .15s}.toki-sync-btn.primary{background:var(--toki-blue);color:#fff;border-color:var(--toki-blue)}.toki-sync-btn.success{background:var(--toki-green);color:#fff;border-color:var(--toki-green)}.toki-sync-btn.cancel{background:var(--toki-modal-cancel);color:var(--toki-text);border-color:var(--toki-border)}@media (hover:hover){.toki-sync-btn:hover:not(:disabled){filter:brightness(.96)}}.toki-sync-btn:disabled{opacity:.5;cursor:not-allowed}.status-toggle{background:var(--toki-bg-muted-btn);height:28px;color:var(--toki-text-sub);border:1px solid var(--toki-border-strong);cursor:pointer;white-space:nowrap;border-radius:999px;padding:0 11px;font-size:11.5px;font-weight:700}.status-toggle.on{background:var(--toki-green-soft);color:var(--toki-green);border-color:#10b98166}.toki-transfer-field{margin-bottom:8px}.toki-transfer-label-row{justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;display:flex}.toki-transfer-label{color:var(--toki-text);font-size:12px;font-weight:700}.toki-transfer-hint{color:var(--toki-text-sub);margin-top:6px;font-size:11.5px;line-height:1.45}.toki-transfer-textarea{border:1px solid var(--toki-border-strong);background:var(--toki-bg-input);width:100%;height:86px;color:var(--toki-text);resize:vertical;word-break:break-all;border-radius:8px;padding:10px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}.toki-transfer-textarea:focus{border-color:var(--toki-blue);outline:none}.toki-transfer-stats{color:var(--toki-green);background:var(--toki-green-soft);border:1px solid #10b9814d;border-radius:8px;margin-bottom:10px;padding:8px 10px;font-size:12px}.toki-transfer-btn-row{gap:8px;margin-top:6px;display:flex}.toki-transfer-btn-row .btn-merge{flex:1.4}.toki-transfer-btn-row .btn-sub{flex:.85}.toki-transfer-check{color:var(--toki-text-sub);cursor:pointer;-webkit-user-select:none;user-select:none;align-items:center;gap:7px;margin:4px 0 6px;font-size:12px;font-weight:600;display:inline-flex}.toki-mini-btn{border:1px solid var(--toki-border-strong);background:var(--toki-bg);height:28px;color:var(--toki-text-sub);cursor:pointer;border-radius:6px;gap:5px;padding:0 10px;font-size:11.5px;font-weight:700}@media (hover:hover){.toki-mini-btn:hover{border-color:var(--toki-blue);color:var(--toki-blue)}}.toki-export-controls,.toki-gist-controls{align-items:center;gap:8px;display:flex}.toki-export-select{appearance:none;background-image:var(--toki-select-chevron);background-position:right 11px center;background-repeat:no-repeat;flex:1;min-width:0;padding-right:32px;font-weight:600}.toki-export-btn-group,.toki-gist-action-group{flex-shrink:0;gap:6px;display:flex}.toki-gist-controls{margin-bottom:8px}.toki-gist-controls .toki-token-field{flex:1;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}.toki-gist-controls .toki-token-field:placeholder-shown{font-family:inherit}.toki-sync-footer{border-top:1px solid var(--toki-border);flex-shrink:0;justify-content:space-between;align-items:center;gap:10px;padding-top:10px;display:flex}.toki-sync-footer .toki-close-btn{padding:0 22px}.toki-mobile button,.toki-mobile .toki-btn,.toki-mobile select{-webkit-tap-highlight-color:transparent;touch-action:manipulation}@media (hover:none){.toki-mobile .toki-btn:active,.toki-mobile .toki-ctrl-btn:active,.toki-mobile .toki-stat-chip:active,.toki-mobile .toki-util-btn:active{opacity:.85;transform:scale(.97)}}.toki-mobile .toki-top-bar{flex-direction:column;align-items:stretch;gap:8px;margin-bottom:10px}.toki-mobile .toki-category-tabs{width:100%;display:flex}.toki-mobile .toki-tab-btn{flex:1;gap:4px;height:42px;padding:0 6px;font-size:13.5px}.toki-mobile .toki-tab-icon{display:none}.toki-mobile .toki-utility-group{grid-template-columns:1fr 1.15fr;gap:8px;width:100%;display:grid}.toki-mobile .toki-util-btn,.toki-mobile .toki-scan-split{width:100%;height:42px}.toki-mobile .toki-scan-btn{flex:1}.toki-mobile .toki-scan-force-btn{width:40px}.toki-mobile .toki-toolbar-card{border-radius:12px;gap:8px;margin-bottom:12px;padding:10px 12px}.toki-mobile .toki-search-wrap{border-radius:9px;width:100%;height:40px}.toki-mobile .toki-search-input{font-size:14px}.toki-mobile .toki-stat-chips{-webkit-overflow-scrolling:touch;scrollbar-width:none;flex-wrap:nowrap;margin:0 -4px;padding:0 4px 2px;overflow-x:auto}.toki-mobile .toki-stat-chips::-webkit-scrollbar{display:none}.toki-mobile .toki-stat-chip{flex-shrink:0;height:36px;padding:0 12px;font-size:12.5px}.toki-mobile .toki-mobile-controls-grid{flex-direction:column;gap:7px;width:100%;display:flex}.toki-mobile .toki-mobile-ctrl-row{align-items:center;gap:6px;width:100%;display:flex}.toki-mobile .toki-sort-native{border:1px solid var(--toki-border);background-color:var(--toki-bg-sub);background-image:var(--toki-select-chevron);appearance:none;min-width:0;height:38px;min-height:38px;color:var(--toki-text);background-position:right 10px center;background-repeat:no-repeat;border-radius:8px;flex:1.25;padding:0 30px 0 10px;font-size:12.5px;font-weight:700}.toki-mobile .toki-mobile-ctrl-row .toki-ctrl-btn{height:38px}.toki-mobile .toki-mobile-genre-btn{flex:1;justify-content:space-between;min-width:0}.toki-mobile .toki-mobile-pin-row{flex-wrap:wrap;align-items:center;gap:6px;width:100%;display:flex}.toki-mobile .toki-mobile-pin-row .toki-ctrl-btn{flex:1;height:36px;padding:0 8px;font-size:12px}.toki-mobile .toki-card{border-radius:13px;gap:10px;padding:12px}.toki-mobile .toki-thumb{width:72px;height:96px}.toki-mobile .toki-title{font-size:15px}.toki-mobile .toki-card-del-btn{background:var(--toki-bg-sub);width:34px;height:34px}.toki-mobile .toki-card.has-up .toki-card-del-btn{background:var(--toki-up-del-bg)}.toki-mobile .toki-actions{gap:8px}.toki-mobile .toki-actions .toki-btn{border-radius:10px;height:44px;font-size:13px}.toki-genre-sheet-backdrop{z-index:2147483644;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);background:#0f121a94;justify-content:center;align-items:flex-end;animation:.16s ease-out modalFadeIn;display:flex;position:fixed;inset:0}.toki-genre-sheet{background:var(--toki-modal-bg);width:100%;max-height:min(84dvh,100% - 16px);padding:12px 16px calc(16px + env(safe-area-inset-bottom,0px));overscroll-behavior:contain;border-radius:20px 20px 0 0;flex-direction:column;gap:12px;animation:.22s cubic-bezier(.22,1,.36,1) forwards sheetSlideUp;display:flex}.toki-genre-sheet-grid{flex:auto;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;min-height:0;padding:2px 0;display:grid;overflow-y:auto}.toki-genre-sheet-grid .toki-genre-item{border-radius:9px;height:40px;font-size:13px}.toki-mobile .toki-modal{width:340px;max-width:100%;padding:22px 18px}.toki-mobile .toki-modal-btn{height:46px;min-height:46px;font-size:14px}.toki-mobile .toki-modal-btns.is-column .toki-modal-btn{flex:none;width:100%;height:48px;min-height:48px}.toki-mobile .toki-sync-modal-bg{align-items:flex-end;padding:0}.toki-mobile .toki-sync-modal-box{width:100%;max-width:100%;max-height:min(86dvh,100% - 16px);padding:10px 16px calc(16px + env(safe-area-inset-bottom,0px));border-bottom:none;border-radius:20px 20px 0 0;animation:.24s cubic-bezier(.22,1,.36,1) forwards sheetSlideUp}.toki-mobile .toki-sync-title{font-size:16.5px}.toki-mobile .toki-sheet-handle{background:var(--toki-border-strong);border-radius:999px;flex-shrink:0;width:40px;height:4px;margin:0 auto 10px;display:block}.toki-mobile .toki-export-controls,.toki-mobile .toki-gist-controls{flex-direction:column;align-items:stretch}.toki-mobile .toki-sync-input,.toki-mobile .toki-export-select,.toki-mobile .toki-gist-controls .toki-token-field{border-radius:10px;flex:none;width:100%;height:44px;min-height:44px;font-size:13.5px}.toki-mobile .toki-export-btn-group{grid-template-columns:1.3fr 1fr;gap:8px;display:grid}.toki-mobile .toki-gist-action-group{grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;display:grid}.toki-mobile .toki-sync-btn{height:44px;font-size:13px}.toki-mobile .toki-transfer-btn-row{grid-template-columns:1fr 1fr;gap:8px;display:grid}.toki-mobile .toki-transfer-btn-row .btn-merge{grid-column:1/-1;height:46px}.toki-mobile .toki-sync-footer{grid-template-columns:1.35fr 1fr;gap:8px;display:grid}.toki-mobile .toki-sync-footer .toki-ctrl-btn,.toki-mobile .toki-sync-footer .toki-close-btn{width:100%;height:44px}.shelf-head,.shelf-head h1,.shelf-recent,.shelf-import{color:var(--toki-text);align-items:center;gap:12px;display:flex}.shelf-head{justify-content:space-between;margin:16px 0 22px}.shelf-heading,.review-head,.review-actions,.review-row,.review-filters,.review-panel label{align-items:center;gap:10px;display:flex}.shelf-heading,.review-actions,.review-filters{flex-wrap:wrap}.review-toggle{background:var(--toki-amber-soft);color:var(--toki-amber);cursor:pointer;border:1px solid;border-radius:18px;gap:6px;padding:8px 12px;font-size:13px;font-weight:750}.review-toggle[aria-pressed=true]{background:var(--toki-amber);color:var(--toki-bg)}.review-panel{gap:14px;padding:20px}.review-head,.review-row{justify-content:space-between}.review-head h2{margin:0;font-size:18px}.review-head b,.review-row .uncollected{color:var(--toki-amber)}.review-panel p{color:var(--toki-text-sub);word-break:keep-all;margin:0;font-size:13px;line-height:1.55}.review-actions{background:var(--toki-bg-sub);border-radius:10px;padding:10px 12px}.review-panel label{cursor:pointer;overflow-wrap:anywhere;flex:1;font-size:14px;font-weight:650}.review-panel input[type=checkbox]{accent-color:var(--toki-blue);flex-shrink:0;width:17px;height:17px}.review-panel .review-delete,.review-row .missing{color:var(--toki-brand)}.review-panel button:disabled{opacity:.5;cursor:default}.review-row{padding:4px 12px}.review-row+.review-row{border-top:1px solid var(--toki-border);padding-top:16px}.review-row small{color:var(--toki-text-sub);margin-bottom:4px;font-size:12px;display:block}.review-row small b{margin-right:10px}.review-row .failed,.review-row a{color:var(--toki-blue)}.review-row a{padding:8px 0;font-size:13px;font-weight:700;text-decoration:none}.review-row a:hover{text-decoration:underline}.toki-mobile .review-actions label{flex-basis:100%}.toki-mobile .review-actions button{flex:1}.toki-mobile .review-row{padding-inline:3px}.toki-mobile .review-panel{padding:14px}.shelf-head h1{letter-spacing:-1.1px;flex-shrink:0;margin:0;font-size:26px;font-weight:820;line-height:1.25}.shelf-head h1 svg{color:#cf3c5c}.shelf-recent,.shelf-import{background:var(--toki-bg-sub);border:1px solid var(--toki-border);min-width:0;font:inherit;cursor:pointer;white-space:nowrap;border-radius:14px;padding:12px 16px;font-size:14px;text-decoration:none;transition:border-color .16s}.shelf-recent strong{text-overflow:ellipsis;max-width:min(40vw,380px);overflow:hidden}.shelf-recent span{color:var(--toki-text-sub);border-right:1px solid var(--toki-border-strong);padding-right:12px;font-size:12px}.shelf-recent b,.shelf-recent svg{color:var(--toki-brand-hover)}.shelf-recent svg{flex-shrink:0}.shelf-recent:hover,.shelf-import:hover{border-color:var(--toki-brand)}.shelf-import{margin:10px auto;font-weight:700}.toki-mobile .shelf-head{flex-direction:column;align-items:stretch;margin:6px 0 12px}.toki-mobile .shelf-head h1{gap:9px;font-size:22px}.toki-mobile .shelf-head h1 svg{width:34px;height:34px}.toki-mobile .shelf-recent{gap:8px;padding:12px;font-size:13px}.toki-mobile .shelf-recent strong{flex:1;max-width:none}.toki-dashboard-shell :is(a,button):focus-visible{outline:2px solid var(--toki-brand);outline-offset:2px}@media (prefers-reduced-motion:reduce){.toki-shadow-root *{transition:none!important;animation:none!important}}.toki-mobile .toki-transfer-label-row .toki-mini-btn{white-space:nowrap;flex-shrink:0}@media (width<=340px){.toki-mobile .toki-mobile-ctrl-row{grid-template-columns:minmax(0,1fr) auto;display:grid}.toki-mobile .toki-mobile-genre-btn{grid-column:1/-1}.toki-mobile .toki-mobile-pin-row .toki-ctrl-btn{padding-inline:4px}.toki-mobile .toki-card-actions{flex-wrap:wrap}}.toki-mobile .toki-category-tabs{grid-template-columns:repeat(4,minmax(0,1fr));display:grid}.toki-mobile .toki-tab-btn{min-width:0;min-height:44px;padding:0 3px}@media (width<=520px){.toki-mobile .toki-category-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}}";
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
			"stroke-width": "2.2",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.4",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.6",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.3",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.2",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "1.6",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.2",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.3",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.3",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.2",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "1.5",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
			"stroke-width": "2.1",
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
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
	var nextToastId = 1;
	function showToast(msg, type = "default", action) {
		if (typeof document === "undefined") return;
		const id = nextToastId++;
		toastsSignal.value = [...toastsSignal.value.filter((t) => t.message !== msg && !t.hiding).slice(-1), {
			id,
			message: msg,
			type,
			hiding: false,
			action
		}];
		setTimeout(() => {
			toastsSignal.value = toastsSignal.value.map((t) => t.id === id ? {
				...t,
				hiding: true
			} : t);
			setTimeout(() => {
				toastsSignal.value = toastsSignal.value.filter((t) => t.id !== id);
			}, 200);
		}, action ? 6e3 : 2500);
	}
	function showConfirm(title, desc = "", signal) {
		return new Promise((resolve) => {
			if (signal?.aborted) return resolve(false);
			const cancel = () => {
				dialogQueueSignal.value = dialogQueueSignal.value.filter((dialog) => dialog !== request);
				resolve(false);
			};
			const request = {
				kind: "confirm",
				title,
				desc,
				resolve: (confirmed) => {
					signal?.removeEventListener("abort", cancel);
					resolve(confirmed);
				}
			};
			signal?.addEventListener("abort", cancel, { once: true });
			dialogQueueSignal.value = [...dialogQueueSignal.value, request];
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
		const autoPushToGist = resolvedOpts.autoPushToGist ?? false;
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
		const [autoPushAfterImport, setAutoPushAfterImport] = d$2(false);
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
			showToast(next ? "보안 시설 모드가 활성화되었습니다. 추가 네트워크 요청을 중지합니다." : "보안 시설 모드가 해제되었습니다.", "success");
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
								children: isSecMode ? a($, { children: [a("b", { children: "보안 모드 사용 중" }), " · Gist, 새 회차 확인, 리더의 추가 요청을 중지했어요. 사이트 자체 통신은 계속됩니다."] }) : a($, { children: "개인 서재는 브라우저에 저장돼요. 다른 기기로 옮길 때 파일이나 압축 코드를 사용할 수 있어요." })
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
		const bookmark = TokiStore.getWork(props.category, props.id);
		const lifetime = w$2(() => new AbortController(), [props.category, props.id]);
		A$1(() => () => lifetime.abort(), [lifetime]);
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
			if (!await showConfirm("주소 복구 (데이터 승계)", "기존 열람 기록을 이 작품으로 승계하시겠습니까?", lifetime.signal) || lifetime.signal.aborted) return;
			setStatus("migrating");
			try {
				const result = await recoverWork({
					category: props.category,
					workId: props.id
				}, bookmark.addedAt, newUrl, lifetime.signal);
				if (lifetime.signal.aborted) return;
				if (result !== "saved") {
					setStatus("error");
					showToast(result === "changed" ? "책장이 변경됐어요. 저장된 작품을 다시 확인해 주세요." : "같은 작품과 회차인지 확인할 수 없어 기존 기록을 유지했어요.", "error");
					return;
				}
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
								const safeThumb = restricted() ? "" : sanitizeImageSrc(r.thumb);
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
		const dialog = T(null);
		F$1(() => {
			const el = dialog.current;
			if (!el || el.open || !el.isConnected) return;
			el.showModal();
			el.querySelector(".cancel")?.focus({ preventScroll: true });
			return () => el.close();
		}, [queue[0]]);
		if (queue.length === 0) return null;
		const active = queue[0];
		const popActive = () => {
			dialogQueueSignal.value = dialogQueueSignal.value.slice(1);
		};
		if (active.kind === "confirm") return a("dialog", {
			ref: dialog,
			"aria-label": active.title,
			onCancel: (e) => {
				e.preventDefault();
				popActive();
				active.resolve(false);
			},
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
		return a("dialog", {
			ref: dialog,
			"aria-label": "가져오기 설정",
			onCancel: (e) => {
				e.preventDefault();
				popActive();
				active.resolve(null);
			},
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
			"aria-live": "polite",
			children: toasts.map((t) => a("button", {
				type: "button",
				title: t.action ? "확인 필요 목록 열기" : "알림 닫기",
				className: `toki-toast ${t.type} ${t.hiding ? "hiding" : ""}`,
				onClick: () => {
					toastsSignal.value = toastsSignal.value.filter((item) => item.id !== t.id);
					if (t.action !== "attention") return;
					if (!isFavoritesPage(location.pathname)) return location.assign("/favorites#check-works");
					reviewOpenSignal.value = true;
					document.getElementById(ID_BOOKMARKS_WRAPPER)?.scrollIntoView?.({ block: "start" });
				},
				children: [t.message, t.action && a("strong", { children: "목록 보기" })]
			}, t.id))
		});
	}
	function OverlayRootApp() {
		A$1(() => {
			const onKeyDown = (e) => {
				if (e.key !== "Escape" && e.code !== "Escape") return;
				if (dialogQueueSignal.value.length > 0) {
					e.preventDefault();
					e.stopImmediatePropagation();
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
			window.addEventListener("keydown", onKeyDown, true);
			return () => window.removeEventListener("keydown", onKeyDown, true);
		}, []);
		return a($, { children: [
			a(SyncCenterModal, {}),
			a(RecoveryModal, {}),
			a(DialogModal, {}),
			a(ToastStack, {})
		] });
	}
	var overlay;
	function ensureOverlayHostMounted() {
		if (typeof document === "undefined" || !document.body) return;
		if (overlay?.isConnected && overlay.shadowRoot?.firstElementChild) return;
		if (!overlay || overlay.ownerDocument !== document) {
			overlay = document.createElement("div");
			overlay.id = ID_OVERLAY_HOST;
		}
		if (!overlay.isConnected) document.body.appendChild(overlay);
		if (!overlay.shadowRoot?.firstElementChild) mountIntoShadowHost(overlay, a(OverlayRootApp, {}));
		const dialog = overlay.shadowRoot?.querySelector("dialog");
		if (dialog && !dialog.matches(":modal")) {
			if (dialog.open) dialog.close();
			dialog.showModal();
		}
	}
	var pending = new Set();
	var visit = new AbortController();
	function cancelPendingRemovals() {
		visit.abort();
		visit = new AbortController();
	}
	async function removeSelected(targets) {
		const keys = targets.map((t) => t.category + "/" + t.workId);
		if (!keys.length || keys.some((key) => pending.has(key))) return false;
		keys.forEach((key) => pending.add(key));
		const { signal } = visit;
		const page = getNormalizedPath(location.pathname);
		try {
			ensureOverlayHostMounted();
			const titles = targets.slice(0, 5).map((t) => "「" + t.title + "」").join("\n");
			const more = targets.length > 5 ? `\n외 ${targets.length - 5}개` : "";
			if (!await showConfirm(`선택한 ${targets.length}개를 책장에서 뺄까요?`, `${titles}${more}\n\n선택한 작품과 저장한 진도가 함께 삭제돼요.`, signal) || signal.aborted || getNormalizedPath(location.pathname) !== page) return false;
			if (TokiStorage.getActiveLease("toki_scan_lease") || !deleteWorks(targets)) {
				showToast("스캔 중이거나 목록이 바뀌어 삭제하지 않았어요. 다시 확인해 주세요.");
				return false;
			}
			return true;
		} finally {
			keys.forEach((key) => pending.delete(key));
		}
	}
	async function removeFromShelf(work) {
		const { category, workId } = work;
		const key = category + "/" + workId;
		if (pending.has(key)) return false;
		const before = TokiStore.getWork(category, workId);
		if (!before) return false;
		pending.add(key);
		const { signal } = visit;
		const page = getNormalizedPath(location.pathname);
		try {
			ensureOverlayHostMounted();
			if (!await showConfirm("책장에서 빼기", "「" + before.title + "」과 함께 저장한 진도를 지울까요?", signal) || signal.aborted || getNormalizedPath(location.pathname) !== page) return false;
			return deleteWork(work, before.addedAt);
		} finally {
			pending.delete(key);
		}
	}
	var ReaderDiagnostics = class {
		started = performance.now();
		counts = new Map();
		frames = new Float32Array(1200);
		samples = 0;
		slots = 0;
		pending = 0;
		reset() {
			this.counts.clear();
			this.samples = 0;
			this.started = performance.now();
			this.pending = this.slots = 0;
		}
		sources(urls) {
			this.slots = urls.length;
			this.pending = urls.filter((url) => !url).length;
		}
		mark(stage) {
			const entry = this.counts.get(stage);
			if (entry) entry.count++;
			else this.counts.set(stage, {
				count: 1,
				firstMs: Math.round(performance.now() - this.started)
			});
		}
		sampleFrame(elapsed) {
			if (elapsed > 0) this.frames[this.samples++ % this.frames.length] = elapsed;
		}
		summary() {
			const frames = this.frames.slice(0, this.samples).sort();
			const ms = (p) => frames[Math.ceil(p * frames.length) - 1].toFixed(1) + "ms";
			const frameSummary = frames.length ? ["자동스크롤 프레임 간격 " + frames.length + "개", "p95 " + ms(.95) + " · p99 " + ms(.99) + " · 최장 " + ms(1)] : [];
			return [
				"토끼책장 · 현재 회차 진단",
				"쪽 " + this.slots + " · 원본 대기 " + this.pending,
				...frameSummary,
				...Array.from(this.counts, ([stage, item]) => stage + " × " + item.count + " (첫 발생 +" + item.firstMs + "ms)")
			].join("\n");
		}
	};
	var readerDiagnostics = new ReaderDiagnostics();
	var FILTER = "shelf.hideBanners";
	var SHORTCUTS = "shelf.browserKeys";
	var bannerSelector = [
		"section[data-br=\"1\"]",
		"div[data-br=\"1\"]",
		"[data-brs=\"header\"]",
		"button[data-bs=\"1\"]",
		"button[data-bp=\"1\"]",
		"button[data-banner-id][data-banner-link]"
	].join(",");
	function browserShortcut(e) {
		if (e.isComposing) return false;
		return e.key === "F12" || e.code === "F12" || e.ctrlKey && e.shiftKey && !e.metaKey && !e.altKey && [
			"KeyI",
			"KeyJ",
			"KeyC"
		].includes(e.code) || e.metaKey && e.altKey && !e.ctrlKey && !e.shiftKey && [
			"KeyI",
			"KeyJ",
			"KeyC"
		].includes(e.code);
	}
	function installComfort() {
		const style = document.createElement("style");
		style.id = "toki-shelf-banners";
		style.textContent = bannerSelector + "{display:none!important}";
		const enabled = (key) => TokiStorage.getItem(key) !== "off";
		let keys = enabled(SHORTCUTS);
		const refresh = () => {
			keys = enabled(SHORTCUTS);
			if (!enabled(FILTER)) style.remove();
			else if (!style.isConnected) (document.head ?? document.documentElement)?.append(style);
		};
		refresh();
		document.addEventListener("DOMContentLoaded", refresh, { once: true });
		window.addEventListener("keydown", (event) => {
			if (keys && browserShortcut(event)) event.stopImmediatePropagation();
		}, { capture: true });
		window.addEventListener("contextmenu", (event) => {
			if (keys && !(event.target instanceof Element && event.target.closest("#my-local-bookmarks, #toki-overlay-host"))) event.stopImmediatePropagation();
		}, { capture: true });
		for (const [key, label] of [[FILTER, "광고 배너 숨기기"], [SHORTCUTS, "브라우저 단축키·우클릭"]]) {
			TokiStorage.subscribeKey(key, refresh);
			GM_registerMenuCommand(label + " 켜기 / 끄기", () => {
				TokiStorage.setItem(key, enabled(key) ? "off" : "on");
				refresh();
			});
		}
		GM_registerMenuCommand("토끼책장 리더 진단", () => window.alert(readerDiagnostics.summary()));
		GM_registerMenuCommand("토끼책장 스캔 진단", () => window.alert(scanDiagnostics()));
		GM_registerMenuCommand("토끼책장 열기", () => location.assign("/favorites"));
	}
	function readerRoot(episode) {
		if (episode.category === "novel") {
			const nav = active(".ne-nav");
			return active(".ne-h1")?.closest("main") ?? nav?.closest("main") ?? nav;
		}
		if (episode.category === "anime") return null;
		const root = active(".vw-root");
		if (!root) return null;
		const back = root.querySelector("a.vw-back, a.vw-act[aria-label=\"목록\"]");
		if (back && getNormalizedPath(back.getAttribute("href")) !== `/${episode.category}/${episode.workId}`) return null;
		return ["다음화", "이전화"].some((dir) => getNormalizedPath(navigationButton(root, dir)?.getAttribute("href")) === episode.pathname) ? null : root;
	}
	function navigationButton(root, direction) {
		const node = active(`a.vw-act[aria-label="${direction}"], button.vw-act[aria-label="${direction}"]`, root);
		if (!node || node.matches(":disabled, .vw-act--disabled, [aria-disabled=\"true\"]")) return null;
		return node;
	}
	function chapterButton(episode, direction) {
		const root = readerRoot(episode);
		if (!root) return null;
		const node = navigationButton(root, direction);
		if (node instanceof HTMLAnchorElement && !episodeLink(node.getAttribute("href"), episode)) return null;
		return node;
	}
	var excluded = bannerSelector + ",.vw-eplist,.cs-section,header,footer,[data-br],[data-bs],[data-bp]";
	var identities = new WeakMap();
	var nextIdentity = 0;
	function source(img) {
		if (!img) return "";
		const responsive = img.hasAttribute("srcset") || img.closest("picture");
		const candidates = [
			img.dataset.src,
			responsive ? img.currentSrc : "",
			img.getAttribute("src"),
			img.getAttribute("srcset")?.trim().match(/^([^\s,]+)(?:\s|,|$)/)?.[1]
		];
		for (const value of candidates) {
			if (!value?.trim() || value.startsWith("#")) continue;
			const url = URL.parse(value, img.baseURI);
			if (url && (url.protocol === "https:" || url.protocol === "blob:") && !url.username && !url.password) return url.href;
		}
		return "";
	}
	function collectSlots(container) {
		const slots = [];
		const numbered = new Set();
		for (const node of container.querySelectorAll("img, [data-page]")) {
			if (node.closest(excluded) || !isActive(node)) continue;
			const image = node instanceof HTMLImageElement ? node : null;
			if (!image && (node.querySelector("img,[data-page]") || !/^\d+$/.test(node.dataset.page ?? ""))) continue;
			const wrapper = node.closest("[data-page]");
			const order = Number(image?.alt.match(/^page\s+(\d+)$/i)?.[1] ?? wrapper?.dataset.page);
			const url = source(image);
			const path = url ? URL.parse(url)?.pathname ?? "" : "";
			if (/\/banners?\//i.test(path)) continue;
			if (/\/board_uploads\//i.test(path) && !Number.isSafeInteger(order) && !image?.classList.contains("viewer-ratio-img")) continue;
			let key;
			if (Number.isSafeInteger(order) && order >= 0 && !numbered.has(order)) {
				key = "p" + order;
				numbered.add(order);
			} else {
				if (!identities.has(node)) identities.set(node, ++nextIdentity);
				key = "n" + identities.get(node);
			}
			const ratio = node.style.getPropertyValue("--viewer-img-ratio").match(/([\d.]+)\s*\/\s*([\d.]+)/);
			const width = image?.naturalWidth || Number(node.getAttribute("width")) || Number(ratio?.[1]) || 0;
			const height = image?.naturalHeight || Number(node.getAttribute("height")) || Number(ratio?.[2]) || 0;
			slots.push({
				key,
				node,
				image,
				url,
				order,
				width,
				height
			});
		}
		if (numbered.size === slots.length) slots.sort((a, b) => a.order - b.order);
		return slots;
	}
	function readChapter(root) {
		if (active(".novel-loading, .viewer-loading, .vw-empty", root)) return null;
		const container = active(".vw-imgs, .vw-spread, .vw-spread--single, .vw-spread-pair", root);
		if (!container) return null;
		const slots = collectSlots(container);
		return slots.length ? {
			root,
			container,
			slots,
			urls: slots.map((slot) => slot.url)
		} : null;
	}
	function excludeStale(chapter, previous) {
		if (chapter.container !== previous.container) return chapter;
		const before = new Map(previous.slots.map((s) => [s.node, s.url]));
		const slots = chapter.slots.map((s) => before.get(s.node) === s.url ? {
			...s,
			url: ""
		} : s);
		return slots.some((s) => s.url) ? {
			...chapter,
			slots,
			urls: slots.map((s) => s.url)
		} : null;
	}
	function sameSpreadLayout(a, b) {
		return a.groups === b.groups && a.single === b.single && a.leadingBlank === b.leadingBlank;
	}
	function readSpread({ root, container, slots }) {
		if (!container.matches(".vw-spread, .vw-spread--single, .vw-spread-pair")) return;
		const pair = container.matches(".vw-spread-pair") ? container : active(".vw-spread-pair", container);
		const single = container.matches(".vw-spread--single") || !!pair?.matches(".vw-spread-pair--single");
		const counter = active(".vw-spread-pageno", container);
		if (!pair && !single && !counter && slots.length > 2) return;
		const match = counter?.textContent?.match(/^\s*(\d{1,4})\s*\/\s*(\d{1,4})\s*$/);
		if (!match) return "unknown";
		const group = Number(match[1]);
		const groups = Number(match[2]);
		if (!group || group > groups || groups > (single ? 4096 : 2048)) return "unknown";
		if (single) {
			if (slots.length !== 1 || slots[0].key !== "p" + group) return "unknown";
			return {
				group,
				groups,
				single,
				leadingBlank: false,
				rtl: false
			};
		}
		const blank = pair && active(".vw-spread-blank", pair);
		if (!pair || slots.length + (blank ? 1 : 0) !== 2 || blank && group !== 1 && group !== groups) return "unknown";
		const leadingBlank = group === 1 && !!blank && groups > 1 || slots[0].key === "p" + (2 * group - 2);
		const first = Math.max(1, 2 * group - 1 - Number(leadingBlank));
		if (!slots.every((slot, i) => slot.key === "p" + (first + i) && pair.contains(slot.node))) return "unknown";
		const pressed = active(".vw-bot-shift[aria-label=\"페이지 방향 전환\"]", root)?.getAttribute("aria-pressed");
		let rtl = pressed === "true" ? true : pressed === "false" ? false : null;
		if (!blank) {
			const reverse = !!(slots[0].node.compareDocumentPosition(slots[1].node) & Node.DOCUMENT_POSITION_PRECEDING);
			rtl = rtl === null || rtl === reverse ? reverse : null;
		}
		return {
			group,
			groups,
			single,
			leadingBlank,
			rtl
		};
	}
	function turnSpread(chapter, index) {
		const { container, range } = chapter;
		const spread = range?.spread;
		if (!spread || spread === "unknown" || spread.rtl === null || index < 0 || index >= chapter.slots.length || index >= range.first && index <= range.last) return;
		const forward = index > range.last;
		const next = spread.group + (forward ? 1 : -1);
		if (next < 1 || next > spread.groups) return;
		const fresh = readChapter(chapter.root);
		if (!fresh || fresh.container !== container || fresh.urls.some((url, i) => !url || url !== chapter.urls[range.first + i])) return;
		const live = readSpread(fresh);
		if (!live || live === "unknown" || live.group !== spread.group || live.rtl !== spread.rtl || !sameSpreadLayout(live, spread)) return;
		const rect = container.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return;
		container.dispatchEvent(new MouseEvent("click", {
			bubbles: true,
			cancelable: true,
			view: window,
			clientX: rect.left + rect.width * (forward !== spread.rtl ? .85 : .15),
			clientY: rect.top + rect.height / 2
		}));
		return next;
	}
	function spacer(el) {
		return el instanceof HTMLElement && el.matches("div[aria-hidden=\"true\"]:empty") && el.style.height.endsWith("px") && parseFloat(el.style.height) > 0 ? el : null;
	}
	function heightPerPage(slot) {
		const rect = slot.node.getBoundingClientRect();
		return rect.height || (slot.width > 0 && rect.width > 0 ? slot.height * rect.width / slot.width : 0);
	}
	function mergePageWindow(chapter, previous) {
		const { container, slots } = chapter;
		if (!slots.length) return chapter;
		const spread = readSpread(chapter);
		const head = spread ? null : spacer(container.firstElementChild);
		const tail = spread ? null : spacer(container.lastElementChild);
		if (!spread && !head && !tail) return chapter;
		const first = Number(slots[0].key.slice(1)) - 1;
		const last = first + slots.length - 1;
		if (first < 0 || last > 4095 || !spread && !head && first > 0 || !slots.every((slot, i) => slot.key === "p" + (first + i + 1))) {
			if (!spread) return chapter;
			return {
				...chapter,
				range: {
					first: 0,
					last: slots.length - 1,
					head,
					tail,
					final: false,
					spread: "unknown"
				}
			};
		}
		let prior = previous?.root === chapter.root && previous.range ? previous : null;
		const old = prior?.range?.spread;
		let final;
		let count;
		if (spread) {
			if (!old || old === "unknown" || spread === "unknown" || !sameSpreadLayout(old, spread)) prior = null;
			if (spread === "unknown") {
				final = false;
				count = last + 1;
			} else {
				const end = spread.group === spread.groups;
				final = spread.single || end || !!prior?.range?.final;
				count = spread.single ? spread.groups : end ? last + 1 : prior?.range?.final ? prior.slots.length : spread.groups * 2 - Number(spread.leadingBlank);
			}
		} else {
			if (old) prior = null;
			final = !tail || !!prior?.range?.final;
			const height = heightPerPage(slots[slots.length - 1]);
			const estimate = tail && height > 0 ? Math.round(parseFloat(tail.style.height) / height) : 0;
			count = !tail ? last + 1 : Math.max(last + 2, prior?.slots.length ?? 0, final ? 0 : Math.min(4096, last + 1 + Math.max(1, estimate)));
		}
		const pages = Array.from({ length: count }, (_, i) => {
			if (i >= first && i <= last) return slots[i - first];
			const key = "p" + (i + 1);
			const known = prior?.slots[i];
			const size = known ?? slots[0];
			return {
				key,
				node: (i < first ? head : tail) ?? container,
				image: null,
				width: size.width,
				height: size.height,
				url: known?.key === key ? known.url : ""
			};
		});
		return {
			...chapter,
			range: {
				first,
				last,
				head,
				tail,
				final,
				spread
			},
			slots: pages,
			urls: pages.map((p) => p.url)
		};
	}
	function scrollOriginal(chapter, middle) {
		if (chapter.range?.spread) return;
		const index = Math.floor(middle);
		const slot = chapter.slots[index];
		if (!slot?.node.isConnected) return;
		const rect = slot.node.getBoundingClientRect();
		if (rect.height <= 0) return;
		const r = chapter.range;
		let fraction = middle - index;
		if (r && index < r.first) fraction = middle / r.first;
		if (r && index > r.last) fraction = (middle - r.last - 1) / (chapter.slots.length - r.last - 1);
		const top = window.scrollY + rect.top + rect.height * fraction - window.innerHeight / 2;
		window.scrollTo({
			top: Math.max(0, top),
			behavior: "instant"
		});
	}
	function pendingPageNear(chapter, center, visible = []) {
		const range = chapter.range;
		if (!range) return;
		const focus = Math.floor(center);
		const candidates = range.spread ? [focus, ...visible] : [
			focus,
			...visible,
			focus + 1,
			focus + 2,
			focus - 1
		];
		for (const i of candidates) if (i >= 0 && i < chapter.slots.length && !chapter.slots[i].url && (i < range.first || i > range.last)) return i;
	}
	function formatPlayback(seconds) {
		const whole = Math.floor(seconds);
		return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
	}
	function playbackOf(episodeId, video, ended = video.ended) {
		const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
		const seconds = Number.isFinite(video.currentTime) ? Math.max(0, video.currentTime) : 0;
		return {
			episodeId,
			seconds: Math.min(seconds, duration ?? 1e400),
			duration,
			completed: ended
		};
	}
	function recordPlayback(ep, info, progress, explicit = false, sync = false) {
		if (ep.category !== "anime" || !info.title || !info.label || progress && progress.episodeId !== ep.episodeId) return false;
		const marks = TokiStore.getBookmarks();
		const previous = marks.anime[ep.workId];
		if (!previous && !explicit) return false;
		const now = Date.now();
		const item = previous ?? seed(ep, info.title, now);
		item.lastReadEp = info.label;
		item.lastReadEpLink = ep.pathname;
		item.lastReadAt = now;
		item.playback = progress ?? void 0;
		const next = episodeLink(info.next, ep);
		const known = next && next === item.nextEpLink ? item.nextEp : null;
		item.nextEpLink = next === ep.pathname ? null : next;
		item.nextEp = item.nextEpLink ? info.nextLabel || known || "다음화" : null;
		if (!item.nextEpLink) item.latestEp = info.label;
		marks.anime[ep.workId] = item;
		saveUserBookmarks(marks, sync);
		return true;
	}
	function animeRoot(ep) {
		const link = active(".ani-ep-h1-title");
		const root = link?.closest("main");
		if (!link || !root || getNormalizedPath(link.href) !== "/anime/" + ep.workId) return null;
		const number = active(".ani-ep-h1-ep", root)?.textContent?.trim() ?? "";
		if (!number || /^\d+$/.test(ep.episodeId) && /^\d+$/.test(number) && Number(number) !== Number(ep.episodeId)) return null;
		if (Array.from(root.querySelectorAll(".ani-ep-nav-prev, .ani-ep-nav-next")).some((a) => getNormalizedPath(a.getAttribute("href")) === ep.pathname)) return null;
		return root;
	}
	function animeInfo(root) {
		const next = active(".ani-ep-nav-next", root);
		const number = next?.textContent?.match(/\(([^)]+)\)/)?.[1];
		return {
			title: active(".ani-ep-h1-title", root)?.textContent?.trim() ?? "",
			label: extractShortEp(active(".ani-ep-h1-ep", root)?.textContent),
			next: next?.getAttribute("href") ?? null,
			nextLabel: number ? extractShortEp(number) : null
		};
	}
	function AnimeBar({ ep, root, video }) {
		const item = bookmarksSignal.value.anime[ep.workId];
		const prior = item?.playback?.episodeId === ep.episodeId ? item.playback : void 0;
		const resume = prior && !prior.completed && prior.seconds >= 1 ? prior.seconds : 0;
		const [paused, setPaused] = d$2(video?.paused ?? true);
		const [speed, setSpeed] = d$2(video?.playbackRate ?? 1);
		const [ready, setReady] = d$2(!!video?.readyState);
		const current = () => ep.pathname === getNormalizedPath(location.pathname) && animeRoot(ep) === root && video === active(".ani-player video", root);
		const save = (explicit = false, sync = false, completed = false) => {
			if (!current()) return;
			try {
				const progress = video && video.readyState ? playbackOf(ep.episodeId, video, completed || video.ended) : prior ?? null;
				if (recordPlayback(ep, animeInfo(root), progress, explicit, sync) && explicit) showToast("이 회차를 책장에 저장했어요.", "success");
			} catch {
				showToast("재생 기록을 저장하지 못했어요.", "error");
			}
		};
		F$1(() => {
			if (!video) return;
			const lifetime = new AbortController();
			const options = { signal: lifetime.signal };
			let playing = !video.paused;
			let last = performance.now();
			let touched = false;
			const flush = (sync = false, ended = false) => {
				if (!touched || !video.readyState || !ended && !video.currentTime) return;
				save(false, sync, ended);
				touched = false;
				last = performance.now();
			};
			video.addEventListener("loadedmetadata", () => setReady(true), options);
			video.addEventListener("emptied", () => {
				touched = playing = false;
				setReady(false);
			}, options);
			video.addEventListener("play", () => {
				playing = true;
				setPaused(false);
			}, options);
			video.addEventListener("ratechange", () => setSpeed(video.playbackRate), options);
			video.addEventListener("timeupdate", () => {
				if (!playing) return;
				touched = true;
				if (performance.now() - last >= 15e3) flush();
			}, options);
			video.addEventListener("seeked", () => {
				touched = true;
			}, options);
			video.addEventListener("pause", () => {
				playing = false;
				setPaused(true);
				flush(true);
			}, options);
			video.addEventListener("ended", () => {
				touched = true;
				flush(true, true);
			}, options);
			window.addEventListener("pagehide", () => flush(), options);
			document.addEventListener("visibilitychange", () => {
				if (document.hidden) flush();
			}, options);
			active(".ani-ep-nav", root)?.addEventListener("click", () => flush(true), {
				signal: lifetime.signal,
				capture: true
			});
			return () => lifetime.abort();
		}, [
			video,
			ep.pathname,
			root
		]);
		function seek(seconds) {
			if (!video || !current() || !video.readyState) return;
			try {
				video.currentTime = Math.max(0, Math.min(seconds, Number.isFinite(video.duration) ? video.duration : seconds));
			} catch {
				showToast("기존 플레이어에서 이동할 수 없는 구간이에요.");
			}
		}
		function play() {
			if (video && current()) video.play().catch(() => showToast("플레이어에서 재생을 눌러 주세요."));
		}
		return a("div", {
			class: "ts-anime",
			role: "group",
			"aria-label": "애니 시청 도구",
			children: [
				a("a", {
					href: "/favorites",
					class: "ts-library",
					children: "책장"
				}),
				a("button", {
					type: "button",
					class: "ts-mark",
					"aria-pressed": !!item,
					onClick: async (e) => {
						e.stopPropagation();
						if (!current()) return;
						if (!item) {
							save(true, true);
							return;
						}
						try {
							if (await removeFromShelf(ep)) showToast("책장에서 뺐어요.");
						} catch {
							showToast("책장을 변경하지 못했어요.", "error");
						}
					},
					children: item ? "책장에서 빼기" : "책장에 담기"
				}),
				item && a("button", {
					type: "button",
					onClick: () => save(true, true),
					children: video ? "지금 위치 저장" : "이 회차 저장"
				}),
				video && a($, { children: [
					resume > 0 && a("button", {
						class: "ts-continue",
						disabled: !ready,
						type: "button",
						onClick: () => {
							seek(resume);
							play();
						},
						children: [formatPlayback(resume), " 이어보기"]
					}),
					a("button", {
						type: "button",
						onClick: () => seek(video.currentTime - 10),
						disabled: !ready,
						children: "−10초"
					}),
					a("button", {
						type: "button",
						onClick: () => {
							if (video.paused) play();
							else video.pause();
						},
						children: paused ? "재생" : "정지"
					}),
					a("button", {
						type: "button",
						onClick: () => seek(video.currentTime + 10),
						disabled: !ready,
						children: "+10초"
					}),
					a("select", {
						"aria-label": "재생 속도",
						value: speed,
						onChange: (e) => {
							video.playbackRate = Number(e.currentTarget.value);
						},
						children: [
							.75,
							1,
							1.25,
							1.5,
							1.75,
							2
						].map((n) => a("option", {
							value: n,
							children: [n, "×"]
						}))
					}),
					prior && a("button", {
						type: "button",
						disabled: !ready,
						onClick: () => {
							if (!current()) return;
							video.pause();
							seek(0);
							recordPlayback(ep, animeInfo(root), null, false, true);
						},
						children: "처음부터"
					})
				] }),
				!video && a("small", { children: "재생 위치는 기존 플레이어에서 확인해 주세요." })
			]
		});
	}
	var Controls = class {
		currentVideo = null;
		slots = new Map();
		mount(container, type, content, first = false) {
			if (!container) return;
			let slot = this.slots.get(type);
			if (slot?.parentElement === container && slot.childElementCount) return;
			if (slot) this.remove(slot);
			slot = document.createElement("span");
			slot.dataset.tokiSlot = type;
			slot.style.display = "contents";
			if (first) container.prepend(slot);
			else container.append(slot);
			this.slots.set(type, slot);
			Q(content, slot);
		}
		remove(slot) {
			Q(null, slot);
			slot.remove();
		}
		reset() {
			for (const slot of this.slots.values()) this.remove(slot);
			this.slots.clear();
			this.currentVideo = null;
		}
		header() {
			const header = active("header .container.row") ?? active("header .right");
			this.mount(header, "library", a("a", {
				class: "ts-library",
				href: "/favorites",
				"aria-label": "토끼책장",
				children: [a(IconBookOpen, { size: 17 }), a("span", { children: "토끼책장" })]
			}));
		}
		detail(route) {
			const novel = route.category === "novel";
			const box = active(novel ? ".nd-actions" : ".hero-v2-actions");
			if (!box) return;
			const first = box.querySelector(route.category === "anime" ? "a.cta-primary" : "a.cta-ghost, a.nd-first-ep, a.btn--primary");
			if (first && !episodeLink(first.getAttribute("href"), route)) return;
			const toggle = async () => {
				try {
					const { category, workId } = route;
					if (TokiStore.has(category, workId)) {
						if (await removeFromShelf(route)) showToast("책장에서 뺐어요.");
					} else {
						const snapshot = await crawlSeriesSnapshotFromDoc(document, "", category, {
							expectedWorkId: workId,
							shouldStopPaging: () => true
						});
						if (getNormalizedPath(location.pathname) !== route.pathname) return;
						if (!snapshot.title || !snapshot.firstEpLink && !snapshot.episodes.length) {
							showToast("작품 정보를 아직 읽지 못했어요.", "error");
							return;
						}
						saveWork(route, snapshot);
						showToast("토끼책장에 담았어요.", "success");
					}
				} catch (error) {
					console.error("[Toki Shelf]", error);
					showToast("책장에 변경 내용을 저장하지 못했어요.", "error");
				}
			};
			this.mount(box, "detail", a(DetailButtons, {
				work: route,
				toggle
			}));
			this.mount(active(novel ? ".nd-thumb" : ".hero-v2-thumb"), "cover", a(DetailButtons, {
				work: route,
				toggle,
				cover: true
			}));
		}
		anime(ep, root) {
			const video = active(".ani-player video", root);
			const container = active(".ani-ep-header", root);
			if (this.currentVideo !== video) {
				const prior = this.slots.get("anime");
				if (prior) {
					this.remove(prior);
					this.slots.delete("anime");
				}
				this.currentVideo = video;
			}
			this.mount(container, "anime", a(AnimeBar, {
				ep,
				root,
				video
			}));
		}
		episode(route, root, open, save) {
			const novel = route.category === "novel";
			if (!novel) this.mount(active(".vw-top-actions", root), "reader", a("button", {
				type: "button",
				class: "vw-icon ts-open",
				"aria-label": "리더 열기",
				title: "리더 열기 (I)",
				onClick: open,
				children: a(IconBookOpen, { size: 21 })
			}), true);
			if (novel) {
				const navs = Array.from(root.ownerDocument.querySelectorAll(".ne-nav")).filter(isActive);
				this.mount(navs[0] ?? null, "progress", a(EpisodeActions, {
					episode: route,
					save,
					novel: true
				}));
				if (navs[1]) this.mount(navs[1], "progress-bottom", a(EpisodeActions, {
					episode: route,
					save,
					novel: true
				}));
			} else this.mount(active(".vw-bot-actions", root), "progress", a(EpisodeActions, {
				episode: route,
				save
			}));
		}
	};
	function isSaved(work) {
		return Boolean(bookmarksSignal.value[work.category][work.workId]);
	}
	function DetailButtons({ work, toggle, cover }) {
		const item = bookmarksSignal.value[work.category][work.workId];
		const next = work.category === "anime" && !item?.playback?.completed ? null : episodeLink(item?.nextEpLink, work);
		const link = next ?? episodeLink(item?.lastReadEpLink, work);
		const saved = Boolean(item);
		return a($, { children: [!cover && link && a("a", {
			class: "cta ts-continue",
			href: link,
			children: [
				a(IconPlay, { size: 15 }),
				"이어보기 ",
				a("small", { children: next ? item.nextEp : item.lastReadEp })
			]
		}), a("button", {
			type: "button",
			"aria-pressed": saved,
			onClick: (e) => {
				e.stopPropagation();
				toggle();
			},
			"aria-label": saved ? "책장에서 빼기" : "책장에 담기",
			title: saved ? "책장에서 빼기" : "책장에 담기",
			class: cover ? "ts-cover" : "cta ts-mark",
			children: [saved ? a(IconCheck, { size: 18 }) : a(IconPin, { size: 18 }), !cover && (saved ? "책장에서 빼기" : "책장에 담기")]
		})] });
	}
	function EpisodeActions({ episode, save, novel }) {
		const saved = isSaved(episode);
		const cls = novel ? "btn btn--outline ts-read" : "vw-act ts-read";
		const size = novel ? 16 : 20;
		return a($, { children: [a("button", {
			type: "button",
			class: cls,
			"aria-pressed": saved,
			onClick: (e) => {
				e.stopPropagation();
				save();
			},
			"aria-label": saved ? "책장에서 빼기" : "책장에 담기",
			title: saved ? "책장에서 빼기" : "현재 회차를 책장에 저장",
			children: [saved ? a(IconCheck, { size }) : a(IconPin, { size }), a("span", { children: saved ? "해제" : "담기" })]
		}), a("a", {
			class: cls,
			href: "/favorites",
			onClick: (e) => e.stopPropagation(),
			children: [a(IconBookOpen, { size }), a("span", { children: "책장" })]
		})] });
	}
	function observePages(render, leave) {
		const lifetime = new AbortController();
		const options = { signal: lifetime.signal };
		let current;
		let left = false;
		let frame = 0;
		function update() {
			frame = 0;
			const route = parseRoute(location.pathname);
			const changed = left || current?.pathname !== route.pathname;
			if (changed && current && !left) leave?.();
			left = false;
			if (changed) current = route;
			render(current ?? route, changed);
		}
		const schedule = () => {
			frame ||= requestAnimationFrame(update);
		};
		const invalidate = () => {
			if (!left && current) leave?.();
			left = true;
		};
		const navigate = () => {
			if (current?.pathname !== parseRoute(location.pathname).pathname) invalidate();
			schedule();
		};
		const nav = window.navigation;
		nav?.addEventListener("currententrychange", navigate, options);
		nav?.addEventListener("navigatesuccess", navigate, options);
		window.addEventListener("popstate", navigate, options);
		window.addEventListener("pagehide", invalidate, options);
		window.addEventListener("pageshow", schedule, options);
		const onMedia = (event) => {
			if (event.target instanceof HTMLImageElement && event.target.closest(".vw-imgs,.vw-spread")) schedule();
		};
		document.addEventListener("load", onMedia, {
			...options,
			capture: true
		});
		document.addEventListener("error", onMedia, {
			...options,
			capture: true
		});
		window.addEventListener("resize", schedule, options);
		document.addEventListener("visibilitychange", schedule, options);
		const observer = new MutationObserver((records) => {
			if (frame) return;
			for (const record of records) {
				const target = record.target;
				if (record.type === "characterData" && !target.parentElement?.closest(".crumb,.ne-h1,.ne-nav,.vw-bot-meta,.vw-spread-pageno,.ep-tt,.ani-ep-h1-ep,.novel-eps,.novel-ep-row,.nd-ep-list")) continue;
				if (target instanceof Element && target.closest("[data-toki-slot]")) continue;
				if (record.type === "attributes" && target instanceof Element) {
					if (record.attributeName === "style" && !target.matches("body > *,main,.vw-root,.vw-main,.vw-imgs,.vw-imgs *,.vw-spread,.vw-spread *,.hero-v2")) continue;
					if (target.closest(".art-video-player,.cs-section,.vw-bot-progress,.vw-ep-progress")) continue;
					if (!target.matches("body > *,main,.hero-v2,.vw-root,.vw-root *,.ani-ep-header *, .ani-ep-nav *, .ani-player,.crumb,.crumb *,.ne-h1,.ne-nav,.ne-nav *,.novel-eps a,.novel-ep-row *,.nd-ep-list a")) continue;
				}
				if (record.type === "childList" && target instanceof Element && target.closest(".cs-section,[data-br],.vw-bot-progress,.vw-ep-progress,.art-bottom,.art-layers")) continue;
				schedule();
				return;
			}
		});
		observer.observe(document.documentElement, {
			subtree: true,
			childList: true,
			attributes: true,
			characterData: true,
			attributeFilter: [
				"class",
				"src",
				"srcset",
				"sizes",
				"media",
				"type",
				"data-src",
				"alt",
				"data-page",
				"href",
				"hidden",
				"inert",
				"style",
				"disabled",
				"aria-disabled",
				"aria-hidden",
				"aria-label",
				"aria-pressed",
				"rel",
				"data-ntk-next-link"
			]
		});
		update();
		return () => {
			invalidate();
			lifetime.abort();
			observer.disconnect();
			cancelAnimationFrame(frame);
		};
	}
	var key$1 = "toki-shelf.immersive";
	var immersiveSession = {
		get() {
			try {
				return sessionStorage.getItem(key$1) === "1";
			} catch {
				return false;
			}
		},
		set(active) {
			try {
				if (active) sessionStorage.setItem(key$1, "1");
				else sessionStorage.removeItem(key$1);
			} catch {}
		}
	};
	var CRC32_TABLE = (() => {
		const table = new Uint32Array(256);
		for (let i = 0; i < 256; i++) {
			let c = i;
			for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ c >>> 1 : c >>> 1;
			table[i] = c >>> 0;
		}
		return table;
	})();
	function computeCrc32(bytes) {
		let crc = 0xffffffff;
		for (let i = 0; i < bytes.length; i++) crc = CRC32_TABLE[(crc ^ bytes[i]) & 255] ^ crc >>> 8;
		return (crc ^ 0xffffffff) >>> 0;
	}
	function toDosDateTime(date = new Date()) {
		const year = Math.max(1980, date.getFullYear());
		const month = date.getMonth() + 1;
		const day = date.getDate();
		const hours = date.getHours();
		const minutes = date.getMinutes();
		const seconds = Math.floor(date.getSeconds() / 2);
		return {
			dosTime: hours << 11 | minutes << 5 | seconds,
			dosDate: year - 1980 << 9 | month << 5 | day
		};
	}
	function buildStoreZip(entries, timestamp = new Date()) {
		const encoder = new TextEncoder();
		const { dosTime, dosDate } = toDosDateTime(timestamp);
		const UTF8_FLAG = 2048;
		const prepared = entries.map((entry) => {
			const nameBytes = encoder.encode(entry.name);
			const crc = computeCrc32(entry.data);
			return {
				nameBytes,
				data: entry.data,
				crc,
				size: entry.data.byteLength
			};
		});
		let localTotalSize = 0;
		let centralTotalSize = 0;
		for (const item of prepared) {
			localTotalSize += 30 + item.nameBytes.byteLength + item.size;
			centralTotalSize += 46 + item.nameBytes.byteLength;
		}
		const totalSize = localTotalSize + centralTotalSize + 22;
		const buffer = new ArrayBuffer(totalSize);
		const out = new Uint8Array(buffer);
		const view = new DataView(buffer);
		const offsets = [];
		let cursor = 0;
		for (const item of prepared) {
			offsets.push(cursor);
			view.setUint32(cursor, 67324752, true);
			view.setUint16(cursor + 4, 20, true);
			view.setUint16(cursor + 6, UTF8_FLAG, true);
			view.setUint16(cursor + 8, 0, true);
			view.setUint16(cursor + 10, dosTime, true);
			view.setUint16(cursor + 12, dosDate, true);
			view.setUint32(cursor + 14, item.crc, true);
			view.setUint32(cursor + 18, item.size, true);
			view.setUint32(cursor + 22, item.size, true);
			view.setUint16(cursor + 26, item.nameBytes.byteLength, true);
			view.setUint16(cursor + 28, 0, true);
			cursor += 30;
			out.set(item.nameBytes, cursor);
			cursor += item.nameBytes.byteLength;
			out.set(item.data, cursor);
			cursor += item.size;
		}
		const centralDirStart = cursor;
		for (let i = 0; i < prepared.length; i++) {
			const item = prepared[i];
			view.setUint32(cursor, 33639248, true);
			view.setUint16(cursor + 4, 20, true);
			view.setUint16(cursor + 6, 20, true);
			view.setUint16(cursor + 8, UTF8_FLAG, true);
			view.setUint16(cursor + 10, 0, true);
			view.setUint16(cursor + 12, dosTime, true);
			view.setUint16(cursor + 14, dosDate, true);
			view.setUint32(cursor + 16, item.crc, true);
			view.setUint32(cursor + 20, item.size, true);
			view.setUint32(cursor + 24, item.size, true);
			view.setUint16(cursor + 28, item.nameBytes.byteLength, true);
			view.setUint16(cursor + 30, 0, true);
			view.setUint16(cursor + 32, 0, true);
			view.setUint16(cursor + 34, 0, true);
			view.setUint16(cursor + 36, 0, true);
			view.setUint32(cursor + 38, 0, true);
			view.setUint32(cursor + 42, offsets[i], true);
			cursor += 46;
			out.set(item.nameBytes, cursor);
			cursor += item.nameBytes.byteLength;
		}
		const centralDirSize = cursor - centralDirStart;
		view.setUint32(cursor, 0x6054b50, true);
		view.setUint16(cursor + 4, 0, true);
		view.setUint16(cursor + 6, 0, true);
		view.setUint16(cursor + 8, prepared.length, true);
		view.setUint16(cursor + 10, prepared.length, true);
		view.setUint32(cursor + 12, centralDirSize, true);
		view.setUint32(cursor + 16, centralDirStart, true);
		view.setUint16(cursor + 20, 0, true);
		return out;
	}
	function guessMediaExtension(bytes, fallbackUrl) {
		if (bytes.length >= 12) {
			if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return ".jpg";
			if (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) return ".png";
			if (bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80) return ".webp";
			if (bytes[0] === 71 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 56) return ".gif";
			if (bytes[4] === 102 && bytes[5] === 116 && bytes[6] === 121 && bytes[7] === 112 && bytes[8] === 97 && bytes[9] === 118 && bytes[10] === 105 && bytes[11] === 102) return ".avif";
		}
		if (!fallbackUrl) return ".txt";
		const extMatch = fallbackUrl.match(/\.([a-z0-9]{3,4})(?=[?#]|$)/i);
		return extMatch ? `.${extMatch[1].toLowerCase()}` : ".jpg";
	}
	function sanitizeArchiveFilename(title) {
		return title.replace(/[<>:"/\\|?*\x00-\x1f]+/g, "").trim() || "download";
	}
	var MAX_DOWNLOAD_RETRIES = 3;
	var DOWNLOAD_CONCURRENCY = 4;
	async function fetchSingleBlob(url, signal) {
		if (restricted()) throw new Error("보안 모드에서 저장을 중지했습니다.");
		const res = await fetch(url, {
			signal,
			credentials: "omit"
		});
		if (!res.ok) throw new Error("HTTP " + res.status);
		const blob = await res.blob();
		if (!blob.size || /^(text\/|application\/json)/i.test(blob.type)) throw new Error("이미지 응답을 확인할 수 없습니다.");
		return blob;
	}
	async function fetchPageWithRetry(url, signal) {
		for (let attempt = 0; attempt < MAX_DOWNLOAD_RETRIES; attempt++) {
			if (signal.aborted) throw new DOMException("Download aborted", "AbortError");
			try {
				const blob = await fetchSingleBlob(url, signal);
				return new Uint8Array(await blob.arrayBuffer());
			} catch {
				if (signal.aborted) throw new DOMException("Download aborted", "AbortError");
				if (restricted()) break;
			}
		}
		return null;
	}
	var ChapterDownloader = class {
		activeAborter = null;
		cancel() {
			this.activeAborter?.abort();
			this.activeAborter = null;
		}
		async downloadAndSave(urls, onProgress) {
			if (urls.length === 0) return false;
			this.activeAborter?.abort();
			const aborter = new AbortController();
			this.activeAborter = aborter;
			const total = urls.length;
			const padDigits = Math.max(2, Math.floor(Math.log10(total)) + 1);
			let started = 0;
			let settled = 0;
			let rejected = 0;
			const emit = (status) => {
				onProgress?.({
					total,
					started,
					settled,
					rejected,
					status
				});
			};
			const confirmUnload = (e) => {
				e.preventDefault();
				e.returnValue = "";
			};
			window.addEventListener("beforeunload", confirmUnload);
			try {
				emit("ongoing");
				const results = new Array(total);
				let nextIdx = 0;
				const worker = async () => {
					while (nextIdx < total) {
						if (aborter.signal.aborted) return;
						const idx = nextIdx++;
						const url = urls[idx];
						started++;
						emit("ongoing");
						const bytes = await fetchPageWithRetry(url, aborter.signal);
						settled++;
						if (bytes) {
							const ext = guessMediaExtension(bytes, url);
							const filename = `${String(idx + 1).padStart(padDigits, "0")}${ext}`;
							results[idx] = {
								name: filename,
								data: bytes
							};
						} else rejected++;
						emit("ongoing");
					}
				};
				const workers = [];
				for (let i = 0; i < Math.min(DOWNLOAD_CONCURRENCY, total); i++) workers.push(worker());
				await Promise.all(workers);
				if (aborter.signal.aborted) {
					emit("cancelled");
					return false;
				}
				if (rejected > 0) {
					emit("error");
					return false;
				}
				const zipBytes = buildStoreZip(results);
				await triggerBrowserSave(new Blob([zipBytes], { type: "application/zip" }), `${sanitizeArchiveFilename(document.title)}.zip`);
				emit("complete");
				return true;
			} catch (err) {
				if (aborter.signal.aborted || err instanceof DOMException && err.name === "AbortError") {
					emit("cancelled");
					return false;
				}
				console.error("[TokiViewer] Download failed:", err);
				emit("error");
				return false;
			} finally {
				window.removeEventListener("beforeunload", confirmUnload);
				if (this.activeAborter === aborter) this.activeAborter = null;
			}
		}
	};
	async function triggerBrowserSave(blob, filename) {
		const objectUrl = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = objectUrl;
		anchor.download = filename;
		anchor.rel = "noopener";
		anchor.style.display = "none";
		document.body.appendChild(anchor);
		anchor.click();
		anchor.remove();
		setTimeout(() => {
			URL.revokeObjectURL(objectUrl);
		}, 4e4);
	}
	var MAX_RETRIES = 3;
	var MAX_DECODING = 2;
	var MIB = 1048576;
	function prefetchOffsets(speed, latency, averageBytes, budget) {
		const capacity = Math.max(3, Math.min(12, Math.floor(budget / Math.max(1, averageBytes))));
		const ahead = Math.min(8, Math.max(2, Math.ceil(Math.abs(speed) * latency) + 2));
		const direction = speed < 0 ? -1 : 1;
		return [
			0,
			1,
			2,
			-1,
			3,
			4,
			-2,
			5,
			6,
			-3,
			7,
			8
		].filter((n) => n <= ahead && n >= -Math.ceil(ahead / 3)).slice(0, capacity).map((n) => n * direction);
	}
	var ConcurrentImageQueue = class {
		callbacks;
		maxConcurrency;
		imageForPage;
		jobs = [];
		focusIndex = 0;
		running = new Set();
		decoding = new Set();
		decodeQueue = new Map();
		retries = new Set();
		focusedAt = 0;
		speed = 0;
		samples = [];
		avgBytes = 4 * MIB;
		retained = 0;
		ready = new Set();
		budget = 128 * MIB;
		adaptive = false;
		window = [];
		visible = [];
		starts = [];
		wake;
		constructor(callbacks, maxConcurrency = 3, imageForPage) {
			this.callbacks = callbacks;
			this.maxConcurrency = maxConcurrency;
			this.imageForPage = imageForPage;
		}
		loadChapter(urls, focus = 0) {
			this.cancel();
			this.reconcile(urls.map((url, i) => ({
				key: String(i),
				url
			})), focus);
		}
		configure(mobile) {
			this.adaptive = true;
			this.budget = (mobile ? 64 : 128) * MIB;
		}
		reconcile(sources, focus) {
			const old = new Map(this.jobs.map((job) => [job.key, job]));
			this.jobs = sources.map(({ key, url }, index) => {
				const previous = old.get(key);
				if (previous?.url === url) {
					old.delete(key);
					previous.index = index;
					return previous;
				}
				return {
					key,
					url,
					index,
					phase: "idle",
					bytes: 0,
					attempt: 0
				};
			});
			for (const job of old.values()) this.drop(job);
			this.setFocusIndex(focus, true);
		}
		setVisibleIndices(indices) {
			this.visible = indices.filter((i) => !!this.jobs[i]);
			this.trim();
			this.drain();
		}
		setFocusIndex(index, force = false) {
			if (!Number.isFinite(index)) return;
			const focus = Math.max(0, Math.min(this.jobs.length - 1, Math.floor(index)));
			if (!force && focus === this.focusIndex) return;
			const now = performance.now();
			if (this.focusedAt && focus !== this.focusIndex) this.speed = (focus - this.focusIndex) * 1e3 / Math.max(40, now - this.focusedAt);
			this.focusedAt = now;
			this.focusIndex = focus;
			const latency = this.samples.toSorted((a, b) => a - b)[Math.ceil(this.samples.length * .95) - 1] ?? .65;
			this.window = prefetchOffsets(this.adaptive ? this.speed : 10, this.adaptive ? latency : 1, this.avgBytes, this.budget).map((offset) => focus + offset);
			for (const job of this.running) if (Math.abs(job.index - focus) > 12 && !job.attempt && this.adaptive) this.drop(job);
			this.trim();
			this.drain();
		}
		cancel() {
			clearTimeout(this.wake);
			this.wake = void 0;
			for (const job of this.jobs) this.drop(job);
			this.jobs = [];
			this.window = [];
			this.visible = [];
			this.starts = [];
			this.focusedAt = this.speed = 0;
		}
		retryPage(index) {
			const job = this.jobs[index];
			if (job?.phase !== "error") return;
			if (job.attempt >= MAX_RETRIES || restricted()) {
				this.callbacks.onError(index, job.url, job.attempt);
				return;
			}
			this.retries.add(job);
			this.drain();
		}
		retryAllFailed() {
			for (const job of this.jobs) if (job.phase === "error") this.retryPage(job.index);
		}
		drop(job) {
			job.abort?.();
			this.running.delete(job);
			this.decoding.delete(job);
			this.decodeQueue.delete(job);
			this.retries.delete(job);
			this.ready.delete(job);
			this.retained -= job.bytes;
			job.bytes = 0;
			job.phase = "idle";
		}
		trim() {
			if (!this.adaptive || this.retained <= this.budget && this.ready.size <= 32) return;
			const distance = (job) => Math.abs(job.index - this.focusIndex);
			for (const job of [...this.ready].sort((a, b) => distance(b) - distance(a))) {
				if (this.retained <= this.budget && this.ready.size <= 32) break;
				if (distance(job) <= 1 || this.window.includes(job.index) || this.visible.includes(job.index)) continue;
				this.drop(job);
				this.callbacks.onRelease?.(job.index);
			}
		}
		drain() {
			while (this.decoding.size < MAX_DECODING && this.decodeQueue.size) {
				const entry = this.decodeQueue.entries().next().value;
				if (!entry) break;
				this.decodeQueue.delete(entry[0]);
				this.decoding.add(entry[0]);
				entry[1]();
			}
			if (restricted()) return;
			while (this.running.size < this.maxConcurrency) {
				const offsets = [
					this.focusIndex,
					...this.visible,
					...this.window
				];
				const job = this.retries.values().next().value ?? offsets.map((i) => this.jobs[i]).find((j) => j?.url && j.phase === "idle");
				if (!job) return;
				const now = performance.now();
				if (this.adaptive) {
					this.starts = this.starts.filter((t) => now - t < 1e3);
					if (this.starts.length >= 12) {
						this.wake ??= setTimeout(() => {
							this.wake = void 0;
							this.drain();
						}, Math.ceil(this.starts[0] + 1e3 - now));
						return;
					}
					this.starts.push(now);
				}
				if (this.retries.delete(job)) job.attempt++;
				this.start(job, now);
			}
		}
		start(job, started) {
			const img = this.imageForPage?.(job.index) ?? new Image();
			this.running.add(job);
			job.phase = "fetch";
			img.fetchPriority = job.index === this.focusIndex ? "high" : "auto";
			img.decoding = "async";
			let valid = true;
			const deadline = setTimeout(() => finish(false), 18e3);
			const release = () => {
				valid = false;
				clearTimeout(deadline);
				img.onload = img.onerror = null;
				job.abort = void 0;
			};
			job.abort = () => {
				release();
				img.removeAttribute?.("src");
			};
			const finish = (ok) => {
				if (!valid) return;
				release();
				this.running.delete(job);
				this.decoding.delete(job);
				this.decodeQueue.delete(job);
				if (ok) {
					job.phase = "ready";
					this.samples.push((performance.now() - started) / 1e3);
					if (this.samples.length > 32) this.samples.shift();
					job.bytes = img.naturalWidth * img.naturalHeight * 4;
					this.retained += job.bytes;
					this.ready.add(job);
					if (job.bytes > 0) this.avgBytes += (job.bytes - this.avgBytes) * .25;
					this.callbacks.onLoaded({
						index: job.index,
						url: job.url,
						width: img.naturalWidth,
						height: img.naturalHeight
					});
					this.trim();
				} else {
					job.phase = "error";
					this.callbacks.onStage?.("error");
					this.callbacks.onError(job.index, job.url, job.attempt);
				}
				this.drain();
			};
			img.onload = () => {
				if (!valid || job.phase !== "fetch") return;
				this.callbacks.onStage?.("load");
				if (!img.naturalWidth || !img.naturalHeight) return finish(false);
				if (typeof img.decode !== "function") return finish(true);
				job.phase = "decode";
				this.decodeQueue.set(job, () => {
					img.decode().then(() => {
						if (!valid) return;
						this.callbacks.onStage?.("decode");
						finish(true);
					}, () => finish(false));
				});
				this.drain();
			};
			img.onerror = () => finish(false);
			this.callbacks.onStage?.("request");
			const { url, attempt } = job;
			img.src = attempt && !/[?#]/.test(url) && !url.startsWith("blob:") ? url + "?_retry=" + attempt : url;
		}
	};
	function computePageLayout(params) {
		const { page, prefs, forceSinglePage, viewportWidth, viewportHeight } = params;
		const { webtoonMode, singlePageCount } = prefs;
		const maxZoomInExp = webtoonMode ? prefs.webtoonMaxZoomInExponent : prefs.maxZoomInExponent;
		const maxZoomOutExp = webtoonMode ? prefs.webtoonMaxZoomOutExponent : prefs.maxZoomOutExponent;
		const vWidth = viewportWidth > 0 ? viewportWidth : window.innerWidth || 1;
		const vHeight = viewportHeight > 0 ? viewportHeight : window.innerHeight || 1;
		const { naturalWidth: w, naturalHeight: h } = page;
		let ratio = 1;
		if (w > 0 || h > 0) ratio = webtoonMode ? w / vWidth : Math.max(h / vHeight, w / vWidth);
		const minZoomRatio = Math.sqrt(2) ** maxZoomOutExp;
		const maxZoomRatio = Math.sqrt(2) ** maxZoomInExp;
		const shouldBeOriginalSize = minZoomRatio < ratio || ratio < 1 / maxZoomRatio;
		const canMessUpRow = shouldBeOriginalSize && w > 0 && h > 0 && w > h;
		const fullWidth = !webtoonMode && (forceSinglePage || page.index < singlePageCount || canMessUpRow);
		const heightStr = viewportHeight > 0 ? `${viewportHeight}px` : "100vh";
		let heightCss = heightStr;
		let minHeightCss = "";
		if (webtoonMode) heightCss = "auto";
		else if (shouldBeOriginalSize) {
			minHeightCss = heightStr;
			heightCss = "auto";
		}
		const aspectRatioCss = webtoonMode || page.status !== "complete" ? w > 0 && h > 0 ? `${w} / ${h}` : "3 / 4" : "";
		return {
			fullWidth,
			shouldBeOriginalSize,
			heightCss,
			minHeightCss,
			aspectRatioCss
		};
	}
	function computeWebtoonContainerWidthCss(webtoonWidth, uiMode) {
		if (uiMode === "mobile") return `${webtoonWidth}%`;
		const px = webtoonWidth * 8;
		return webtoonWidth <= 100 ? `min(100%, ${px}px)` : `${px}px`;
	}
	function getPageElements(scroller) {
		return scroller.firstElementChild?.children ?? [];
	}
	function indexOfPage(elements, page) {
		const index = Number(page.dataset.index);
		return elements[index] === page ? index : Array.prototype.indexOf.call(elements, page);
	}
	function findCenterCrossingRow(elements, viewportHeight) {
		const n = elements.length;
		if (n === 0) return [];
		const center = viewportHeight / 2;
		let lo = 0;
		let hi = n - 1;
		let hitIdx = -1;
		while (lo <= hi) {
			const mid = lo + hi >>> 1;
			const rect = elements[mid].getBoundingClientRect();
			if (rect.y <= center && rect.y + rect.height >= center) {
				hitIdx = mid;
				break;
			}
			if (rect.y > center) hi = mid - 1;
			else lo = mid + 1;
		}
		if (hitIdx === -1) return [];
		const row = [{
			page: elements[hitIdx],
			rect: elements[hitIdx].getBoundingClientRect()
		}];
		for (let i = hitIdx - 1; i >= 0; i--) {
			const rect = elements[i].getBoundingClientRect();
			if (rect.y <= center && rect.y + rect.height >= center) row.unshift({
				page: elements[i],
				rect
			});
			else if (rect.y + rect.height < center) break;
		}
		for (let i = hitIdx + 1; i < n; i++) {
			const rect = elements[i].getBoundingClientRect();
			if (rect.y <= center && rect.y + rect.height >= center) row.push({
				page: elements[i],
				rect
			});
			else if (rect.y > center) break;
		}
		return row;
	}
	function selectColumnFromRow(row, allElements, previousMiddle) {
		if (row.length === 0) return void 0;
		const anchor = allElements[Math.floor(previousMiddle)];
		const same = row.find((r) => r.page === anchor);
		if (same) return same;
		const first = row.find((r) => r.page === allElements[0]);
		if (first) return first;
		const last = row.find((r) => r.page === allElements[allElements.length - 1]);
		if (last) return last;
		const half = Math.floor(row.length / 2);
		if (row.length % 2 === 1) return row[half];
		const candidate = row[half]?.page;
		if (!candidate) return void 0;
		return previousMiddle < indexOfPage(allElements, candidate) ? row[half - 1] : row[half];
	}
	function getCurrentMiddleFromScroller(scroller, previousMiddle) {
		const elements = getPageElements(scroller);
		if (elements.length === 0) return null;
		const viewportHeight = scroller.getBoundingClientRect().height;
		if (viewportHeight <= 0) return null;
		const selected = selectColumnFromRow(findCenterCrossingRow(elements, viewportHeight), elements, previousMiddle);
		if (!selected) return null;
		const center = viewportHeight / 2;
		const ratio = selected.rect.height > 0 ? 1 - (selected.rect.y + selected.rect.height - center) / selected.rect.height : 0;
		return indexOfPage(elements, selected.page) + Math.max(0, Math.min(.99999, ratio));
	}
	function getAbovePageIndex(scroller) {
		const elements = getPageElements(scroller);
		if (elements.length === 0) return void 0;
		const firstInRow = findCenterCrossingRow(elements, scroller.clientHeight)[0]?.page;
		return firstInRow ? indexOfPage(elements, firstInRow) : void 0;
	}
	function restoreScrollerToMiddle(scroller, middle) {
		const target = getPageElements(scroller)[Math.floor(middle)];
		if (!target || scroller.clientHeight < 1) return;
		const scrollerHeight = scroller.getBoundingClientRect().height;
		const pageRect = target.getBoundingClientRect();
		const fraction = scroller.classList.contains("is-page-mode") && pageRect.height <= scrollerHeight + 1 ? .5 : middle - Math.floor(middle);
		const deltaY = pageRect.y + pageRect.height * fraction - scrollerHeight / 2;
		if (Number.isFinite(deltaY) && Math.abs(deltaY) > .5) scroller.scrollBy({
			top: deltaY,
			behavior: "instant"
		});
	}
	function goToNextArea(scroller) {
		const middle = getCurrentMiddleFromScroller(scroller, 0);
		if (middle === null) return;
		const currentPage = getPageElements(scroller)[Math.floor(middle)];
		if (!currentPage) return;
		const { height: viewerHeight, bottom: viewerBottom } = scroller.getBoundingClientRect();
		const ignorableHeight = viewerHeight * .05;
		const { bottom: pageBottom } = currentPage.getBoundingClientRect();
		const remainingHeight = pageBottom - viewerBottom;
		if (remainingHeight > ignorableHeight) {
			const divisor = Math.ceil(remainingHeight / viewerHeight);
			const yDiff = Math.ceil(remainingHeight / divisor);
			scroller.scrollBy({
				top: yDiff,
				behavior: "instant"
			});
		} else goToNextRow(currentPage);
	}
	function goToPreviousArea(scroller) {
		const middle = getCurrentMiddleFromScroller(scroller, 1e400);
		if (middle === null) return;
		const currentPage = getPageElements(scroller)[Math.floor(middle)];
		if (!currentPage) return;
		const { height: viewerHeight, top: viewerTop } = scroller.getBoundingClientRect();
		const ignorableHeight = viewerHeight * .05;
		const { top: pageTop } = currentPage.getBoundingClientRect();
		const remainingHeight = viewerTop - pageTop;
		if (remainingHeight > ignorableHeight) {
			const divisor = Math.ceil(remainingHeight / viewerHeight);
			const yDiff = -Math.ceil(remainingHeight / divisor);
			scroller.scrollBy({
				top: yDiff,
				behavior: "instant"
			});
		} else goToPreviousRow(currentPage);
	}
	function goToNextRow(currentPage) {
		const currentBottom = currentPage.getBoundingClientRect().bottom - .01;
		let cursor = currentPage;
		while (cursor.nextElementSibling) {
			cursor = cursor.nextElementSibling;
			if (currentBottom <= cursor.getBoundingClientRect().top) {
				cursor.scrollIntoView({
					behavior: "instant",
					block: "start"
				});
				return;
			}
		}
		cursor.scrollIntoView({
			behavior: "instant",
			block: "end"
		});
	}
	function goToPreviousRow(currentPage) {
		const currentTop = currentPage.getBoundingClientRect().top + .01;
		let cursor = currentPage;
		while (cursor.previousElementSibling) {
			cursor = cursor.previousElementSibling;
			if (cursor.getBoundingClientRect().bottom <= currentTop) {
				cursor.scrollIntoView({
					behavior: "instant",
					block: "end"
				});
				return;
			}
		}
		cursor.scrollIntoView({
			behavior: "instant",
			block: "start"
		});
	}
	function computeViewerMiddleFromHostWindow(chapter) {
		if (chapter.range?.spread) return chapter.range.first + .5;
		if ((window.scrollY || document.documentElement.scrollTop || 0) < 100) return 0;
		const offset = chapter.range?.first ?? 0;
		const hostElements = chapter.slots.slice(offset, chapter.range ? chapter.range.last + 1 : void 0).map((s) => s.node);
		if (hostElements.length === 0) return 0;
		const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
		const hit = findCenterCrossingRow(hostElements, viewportHeight)[0];
		if (hit && hit.rect.height > 0) {
			const center = viewportHeight / 2;
			const idx = hostElements.indexOf(hit.page);
			const ratio = 1 - (hit.rect.y + hit.rect.height - center) / hit.rect.height;
			const snapped = Math.abs(ratio - .5) < .1 ? .5 : ratio;
			return offset + Math.max(0, idx) + Math.max(0, Math.min(.999, snapped));
		}
		return chapter.range ? chapter.range.last + .5 : 0;
	}
	function syncHostWindowToMiddle(middle, chapter) {
		scrollOriginal(chapter, middle);
	}
	var PREF_KEY_PREFIX = "reader.preferences";
	var KEYBINDINGS_KEY_PREFIX = "reader.keys";
	var DEFAULT_PREFERENCES = {
		backgroundColor: "#eeeeee",
		singlePageCount: 1,
		forceSinglePage: null,
		maxZoomOutExponent: 3,
		maxZoomInExponent: 3,
		webtoonMaxZoomOutExponent: 7,
		webtoonMaxZoomInExponent: 7,
		pageDirection: "rightToLeft",
		isFullscreenPreferred: false,
		fullscreenNoticeCount: 0,
		webtoonMode: false,
		webtoonScrollSpeed: 1,
		webtoonFriction: .85,
		webtoonWidth: 100,
		webtoonAutoScroll: false,
		uiMode: "auto"
	};
	var DEFAULT_KEY_BINDINGS = {
		toggleViewer: [
			"KeyI",
			"Numpad0",
			"Enter"
		],
		nextPage: [
			"KeyJ",
			"ArrowDown",
			"KeyQ",
			"PageDown"
		],
		previousPage: [
			"KeyK",
			"ArrowUp",
			"PageUp"
		],
		nextSeries: [
			"KeyL",
			"ArrowRight",
			"KeyW"
		],
		previousSeries: ["KeyH", "ArrowLeft"],
		download: ["Semicolon"],
		refresh: ["Quote"],
		decreaseSinglePageCount: ["Comma"],
		increaseSinglePageCount: ["Period"],
		anchorSinglePageCount: ["Slash"],
		speedUp: ["BracketRight"],
		speedDown: ["BracketLeft"],
		toggleAutoScroll: ["KeyS"],
		increaseWidth: ["Equal"],
		decreaseWidth: ["Minus"]
	};
	var GLOBAL_ACTIONS = [
		"toggleViewer",
		"nextSeries",
		"previousSeries"
	];
	var ELEMENT_ACTIONS = [
		"nextPage",
		"previousPage",
		"download",
		"refresh",
		"decreaseSinglePageCount",
		"increaseSinglePageCount",
		"anchorSinglePageCount",
		"speedUp",
		"speedDown",
		"toggleAutoScroll",
		"increaseWidth",
		"decreaseWidth"
	];
	var COMMON_BINDING_ACTIONS = [
		"toggleViewer",
		"download",
		"refresh",
		"nextSeries",
		"previousSeries"
	];
	var PAGE_BINDING_ACTIONS = [
		"nextPage",
		"previousPage",
		"increaseSinglePageCount",
		"decreaseSinglePageCount",
		"anchorSinglePageCount"
	];
	var WEBTOON_BINDING_ACTIONS = [
		"speedUp",
		"speedDown",
		"toggleAutoScroll",
		"increaseWidth",
		"decreaseWidth"
	];
	var KEY_CODE_DISPLAY_NAMES = {
		KeyI: "i",
		KeyJ: "j",
		KeyK: "k",
		KeyU: "u",
		KeyH: "h",
		KeyL: "l",
		KeyQ: "q",
		KeyW: "w",
		KeyS: "s",
		Numpad0: "NumPad0",
		Enter: "Enter⏎",
		ArrowUp: "↑",
		ArrowDown: "↓",
		ArrowLeft: "←",
		ArrowRight: "→",
		PageUp: "PgUp",
		PageDown: "PgDown",
		Semicolon: ";",
		Comma: ",",
		Period: ".",
		Slash: "/",
		Quote: "'",
		BracketRight: "]",
		BracketLeft: "[",
		Equal: "=",
		Minus: "-"
	};
	function getKeyDisplayName(code) {
		return KEY_CODE_DISPLAY_NAMES[code] ?? code;
	}
	function detectMobileFormFactor() {
		if (typeof navigator === "undefined") return false;
		const ua = navigator.userAgent || "";
		if (/Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua)) return true;
		if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
			const isCoarse = window.matchMedia("(pointer: coarse)").matches;
			const isNoHover = window.matchMedia("(hover: none)").matches;
			const narrowViewport = Math.min(window.innerWidth || 1920, window.screen?.width || 1920) <= 1024;
			if (isCoarse && (isNoHover || narrowViewport)) return true;
		}
		return false;
	}
	function resolveEffectiveUIMode(preference = "auto") {
		if (preference === "desktop" || preference === "mobile") return preference;
		return detectMobileFormFactor() ? "mobile" : "desktop";
	}
	function resolveEffectiveForceSinglePage(forceSinglePagePref, effectiveUIMode) {
		if (typeof forceSinglePagePref === "boolean") return forceSinglePagePref;
		return effectiveUIMode === "mobile";
	}
	var PREF_KEYS = Object.keys(DEFAULT_PREFERENCES);
	var ViewerStore = class {
		preset = "";
		scriptDefaults = {};
		storedPrefs = {};
		storedKeyBindings = {};
		unwatchFns = [];
		isImmersive = false;
		isFullscreen = false;
		status = "idle";
		statusMessage = "";
		pages = [];
		seriesNav = {
			hasPrevious: false,
			hasNext: false
		};
		isSettingsOpen = false;
		isMobileMenuOpen = false;
		scrollMiddle = 0;
		viewportSize = {
			width: 0,
			height: 0
		};
		listeners = new Map();
		constructor(initialPreset = "default", scriptDefaults = {}) {
			this.setPreset(initialPreset, scriptDefaults);
		}
		subscribe(topic, listener) {
			let set = this.listeners.get(topic);
			if (!set) {
				set = new Set();
				this.listeners.set(topic, set);
			}
			set.add(listener);
			return () => {
				set?.delete(listener);
			};
		}
		emit(topic, payload) {
			const set = this.listeners.get(topic);
			if (!set) return;
			for (const fn of set) fn(payload);
		}
		setPreset(preset, scriptDefaults = {}) {
			if (this.preset === preset) return;
			this.disposeWatchers();
			this.preset = preset;
			this.scriptDefaults = { ...scriptDefaults };
			this.storedPrefs = {};
			for (const key of PREF_KEYS) {
				const storageKey = `${PREF_KEY_PREFIX}.${this.preset}.${key}`;
				const val = TokiStorage.getItem(storageKey, void 0);
				if (val != null) this.storedPrefs[key] = val;
				const unwatch = TokiStorage.watch(storageKey, (newVal) => {
					if (newVal === void 0) delete this.storedPrefs[key];
					else this.storedPrefs[key] = newVal;
					this.emit("preferences", key);
				});
				this.unwatchFns.push(unwatch);
			}
			const kbKey = `${KEYBINDINGS_KEY_PREFIX}.${this.preset}`;
			const storedKb = TokiStorage.getItem(kbKey, void 0);
			this.storedKeyBindings = storedKb && typeof storedKb === "object" ? { ...storedKb } : {};
			this.unwatchFns.push(TokiStorage.watch(kbKey, (newKb) => {
				this.storedKeyBindings = newKb && typeof newKb === "object" ? { ...newKb } : {};
				this.emit("keybindings");
			}));
			this.emit("preferences");
			this.emit("keybindings");
		}
		disposeWatchers() {
			this.preset = "";
			for (const unwatch of this.unwatchFns) unwatch();
			this.unwatchFns = [];
		}
		getPreferences() {
			return {
				...DEFAULT_PREFERENCES,
				...this.scriptDefaults,
				...this.storedPrefs
			};
		}
		getEffectiveUIMode() {
			return resolveEffectiveUIMode(this.getPreferences().uiMode);
		}
		getEffectiveForceSinglePage() {
			return resolveEffectiveForceSinglePage(this.getPreferences().forceSinglePage, this.getEffectiveUIMode());
		}
		setPreference(key, value) {
			const storageKey = `${PREF_KEY_PREFIX}.${this.preset}.${key}`;
			this.storedPrefs[key] = value;
			TokiStorage.setItem(storageKey, value);
			this.emit("preferences", key);
		}
		resetAllPreferences() {
			for (const key of PREF_KEYS) {
				const storageKey = `${PREF_KEY_PREFIX}.${this.preset}.${key}`;
				delete this.storedPrefs[key];
				TokiStorage.removeItem(storageKey);
			}
			this.emit("preferences");
		}
		getKeyBindings() {
			const merged = { ...DEFAULT_KEY_BINDINGS };
			for (const [action, keys] of Object.entries(this.storedKeyBindings)) if (Array.isArray(keys)) merged[action] = [...keys];
			return merged;
		}
		setActionKeyBindings(action, keys) {
			const kbKey = `${KEYBINDINGS_KEY_PREFIX}.${this.preset}`;
			this.storedKeyBindings = {
				...this.storedKeyBindings,
				[action]: [...keys]
			};
			TokiStorage.setItem(kbKey, this.storedKeyBindings);
			this.emit("keybindings");
		}
		resetAllKeyBindings() {
			const kbKey = `${KEYBINDINGS_KEY_PREFIX}.${this.preset}`;
			this.storedKeyBindings = {};
			TokiStorage.removeItem(kbKey);
			this.emit("keybindings");
		}
		getGlobalKeyMap() {
			const bindings = this.getKeyBindings();
			const map = new Map();
			for (const action of GLOBAL_ACTIONS) for (const code of bindings[action] || []) map.set(code, action);
			return map;
		}
		getElementKeyMap() {
			const bindings = this.getKeyBindings();
			const map = new Map();
			for (const action of ELEMENT_ACTIONS) for (const code of bindings[action] || []) map.set(code, action);
			return map;
		}
		getViewerMode() {
			if (this.isFullscreen) return "fullscreen";
			if (this.isImmersive) return "window";
			return "normal";
		}
		getIsImmersive() {
			return this.isImmersive;
		}
		getIsFullscreen() {
			return this.isFullscreen;
		}
		setModeFlags(flags) {
			const prevMode = this.getViewerMode();
			const prevImmersive = this.isImmersive;
			const prevFullscreen = this.isFullscreen;
			if (flags.isImmersive !== void 0) {
				this.isImmersive = flags.isImmersive;
				immersiveSession.set(flags.isImmersive);
				if (!flags.isImmersive) {
					this.isMobileMenuOpen = false;
					this.isSettingsOpen = false;
				}
			}
			if (flags.isFullscreen !== void 0) this.isFullscreen = flags.isFullscreen;
			if (prevMode !== this.getViewerMode() || prevImmersive !== this.isImmersive || prevFullscreen !== this.isFullscreen) {
				this.emit("mode");
				this.emit("overlay");
			}
		}
		getStatus() {
			return this.status;
		}
		getStatusMessage() {
			return this.statusMessage;
		}
		setStatus(status, message = "") {
			if (this.status === status && this.statusMessage === message) return;
			this.status = status;
			this.statusMessage = message;
			this.emit("status");
		}
		getPages() {
			return this.pages;
		}
		setPages(slots) {
			const prior = new Map(this.pages.map((page) => [page.key, page]));
			this.pages = slots.map(({ key, url, width, height }, index) => {
				const old = prior.get(key);
				if (old && old.url === url) {
					old.index = index;
					if (old.status !== "complete" && width && height) {
						old.naturalWidth = width;
						old.naturalHeight = height;
					}
					return old;
				}
				return {
					index,
					key,
					url,
					status: url ? "loading" : "pending",
					naturalWidth: width,
					naturalHeight: height,
					retryCount: 0,
					triedUrls: []
				};
			});
			this.emit("pages");
		}
		updatePageItem(index, patch) {
			const current = this.pages[index];
			if (!current) return;
			this.pages[index] = {
				...current,
				...patch
			};
			this.emit("page-item", index);
		}
		getSeriesNav() {
			return this.seriesNav;
		}
		setSeriesNav(nav) {
			this.seriesNav = nav;
			this.emit("series");
		}
		getIsSettingsOpen() {
			return this.isSettingsOpen;
		}
		setSettingsOpen(open) {
			if (this.isSettingsOpen === open) return;
			this.isSettingsOpen = open;
			this.emit("overlay");
		}
		getIsMobileMenuOpen() {
			return this.isMobileMenuOpen;
		}
		setMobileMenuOpen(open) {
			if (this.isMobileMenuOpen === open) return;
			this.isMobileMenuOpen = open;
			this.emit("overlay");
		}
		toggleMobileMenu() {
			this.setMobileMenuOpen(!this.isMobileMenuOpen);
		}
		getScrollMiddle() {
			return this.scrollMiddle;
		}
		setScrollMiddle(middle) {
			this.scrollMiddle = middle;
		}
		getViewportSize() {
			return this.viewportSize;
		}
		setViewportSize(width, height) {
			if (this.viewportSize.width === width && this.viewportSize.height === height) return false;
			this.viewportSize = {
				width,
				height
			};
			return true;
		}
	};
	var WebtoonScrollEngine = class {
		store;
		scroller = null;
		rafId = null;
		velocity = 0;
		targetTop;
		lastFrameTime = 0;
		fingers = false;
		waiting = false;
		touchPointers = new Set();
		resumeTimer;
		events;
		wakePending = false;
		heldDirections = new Set();
		wakeLock = null;
		unsubscribe;
		constructor(store) {
			this.store = store;
			this.unsubscribe = [
				"preferences",
				"mode",
				"overlay",
				"status"
			].map((topic) => store.subscribe(topic, () => this.syncLifecycle()));
			document.addEventListener("visibilitychange", this.handleVisibilityChange);
		}
		attach(scroller) {
			if (this.scroller === scroller) return;
			this.detach();
			this.scroller = scroller;
			this.events = new AbortController();
			const options = {
				passive: true,
				signal: this.events.signal
			};
			scroller.addEventListener("pointerdown", (event) => {
				if (event.pointerType === "mouse") return;
				this.touchPointers.add(event.pointerId);
				this.yieldToUser();
			}, options);
			const finish = (event) => {
				if (this.touchPointers.delete(event.pointerId)) this.waitForRest();
			};
			window.addEventListener("pointerup", finish, options);
			window.addEventListener("pointercancel", finish, options);
			scroller.addEventListener("touchstart", () => {
				this.fingers = true;
				this.yieldToUser();
			}, options);
			const lift = (event) => {
				this.fingers = !!event.touches?.length;
				this.waitForRest();
			};
			scroller.addEventListener("touchend", lift, options);
			scroller.addEventListener("touchcancel", lift, options);
			scroller.addEventListener("wheel", () => {
				this.yieldToUser();
				this.waitForRest();
			}, options);
			scroller.addEventListener("scroll", () => {
				if (this.waiting) this.waitForRest();
			}, options);
			scroller.addEventListener("scrollend", () => {
				if (this.waiting) this.waitForRest(90);
			}, options);
			window.addEventListener("blur", () => this.clearKeyHolds(), options);
			window.visualViewport?.addEventListener("resize", this.handleVisibilityChange, options);
			this.syncLifecycle();
		}
		detach() {
			this.events?.abort();
			this.scroller = null;
			this.resetInteraction();
			this.stopLoop();
			this.releaseWakeLock();
		}
		dispose() {
			this.detach();
			for (const unsubscribe of this.unsubscribe) unsubscribe();
			document.removeEventListener("visibilitychange", this.handleVisibilityChange);
		}
		setKeyHold(direction, pressed, isRepeat) {
			const prefs = this.store.getPreferences();
			if (!prefs.webtoonMode || !this.store.getIsImmersive()) return;
			if (pressed) {
				if (!isRepeat) this.velocity += (direction === "next" ? 15 : -15) * prefs.webtoonScrollSpeed;
				this.heldDirections.add(direction);
				this.ensureLoopRunning();
			} else this.heldDirections.delete(direction);
		}
		nudgeScroll(direction) {
			if (!this.store.getPreferences().webtoonMode || !this.scroller) return;
			const step = (this.scroller.clientHeight || window.innerHeight) * .75;
			this.yieldToUser();
			this.waitForRest();
			this.scroller.scrollBy({
				top: direction === "next" ? step : -step,
				behavior: "smooth"
			});
		}
		clearKeyHolds() {
			this.heldDirections.clear();
		}
		isActiveWebtoon() {
			const prefs = this.store.getPreferences();
			return Boolean(this.scroller && this.store.getIsImmersive() && prefs.webtoonMode && !document.hidden && !this.store.getIsSettingsOpen() && this.store.getStatus() === "complete" && (window.visualViewport?.scale ?? 1) <= 1.01);
		}
		syncLifecycle() {
			const prefs = this.store.getPreferences();
			if (!this.isActiveWebtoon()) {
				if (!this.store.getIsImmersive() || document.hidden) this.resetInteraction();
				this.heldDirections.clear();
				this.velocity = 0;
				this.targetTop = void 0;
				this.stopLoop();
				this.releaseWakeLock();
				return;
			}
			if (prefs.webtoonAutoScroll) {
				this.requestWakeLock();
				this.ensureLoopRunning();
			} else {
				this.releaseWakeLock();
				if (this.heldDirections.size === 0 && Math.abs(this.velocity) < .1) this.stopLoop();
			}
		}
		handleVisibilityChange = () => this.syncLifecycle();
		async requestWakeLock() {
			if (this.wakeLock || this.wakePending || !("wakeLock" in navigator)) return;
			this.wakePending = true;
			try {
				const lock = await navigator.wakeLock.request("screen");
				if (!this.isActiveWebtoon() || !this.store.getPreferences().webtoonAutoScroll) {
					await lock.release();
					return;
				}
				this.wakeLock = lock;
				lock.addEventListener("release", () => {
					if (this.wakeLock === lock) this.wakeLock = null;
				});
			} catch {} finally {
				this.wakePending = false;
			}
		}
		releaseWakeLock() {
			if (this.wakeLock) {
				this.wakeLock.release().catch(() => {});
				this.wakeLock = null;
			}
		}
		resetInteraction() {
			clearTimeout(this.resumeTimer);
			this.fingers = this.waiting = false;
			this.touchPointers.clear();
		}
		yieldToUser() {
			clearTimeout(this.resumeTimer);
			this.waiting = true;
			this.stopLoop();
			this.heldDirections.clear();
			this.velocity = 0;
			this.targetTop = void 0;
		}
		waitForRest(ms = 210) {
			if (!this.waiting || this.fingers || this.touchPointers.size) return;
			clearTimeout(this.resumeTimer);
			this.resumeTimer = setTimeout(() => {
				this.waiting = false;
				this.syncLifecycle();
			}, ms);
		}
		ensureLoopRunning() {
			if (this.rafId !== null || this.waiting || !this.isActiveWebtoon()) return;
			this.lastFrameTime = performance.now();
			this.rafId = requestAnimationFrame(this.tick);
		}
		stopLoop() {
			if (this.rafId !== null) {
				cancelAnimationFrame(this.rafId);
				this.rafId = null;
			}
		}
		tick = (now) => {
			this.rafId = null;
			if (!this.scroller || !this.isActiveWebtoon()) return;
			const prefs = this.store.getPreferences();
			if (prefs.webtoonAutoScroll) readerDiagnostics.sampleFrame(now - this.lastFrameTime);
			const dt = Math.min(Math.max(0, now - this.lastFrameTime) / 1e3, .05);
			this.lastFrameTime = now;
			let targetVelocity = 0;
			if (this.heldDirections.has("next")) targetVelocity = 1200 * prefs.webtoonScrollSpeed;
			else if (this.heldDirections.has("prev")) targetVelocity = -1200 * prefs.webtoonScrollSpeed;
			else if (prefs.webtoonAutoScroll) targetVelocity = 400 * prefs.webtoonScrollSpeed;
			const k = -60 * Math.log(targetVelocity ? .85 : Math.max(.01, Math.min(.999, prefs.webtoonFriction)));
			const gain = -Math.expm1(-k * dt);
			const distance = targetVelocity * dt + (this.velocity - targetVelocity) * gain / k;
			this.velocity += (targetVelocity - this.velocity) * gain;
			const actual = this.scroller.scrollTop;
			if (this.targetTop == null || Math.abs(this.targetTop - actual) > 1) this.targetTop = actual;
			this.targetTop += distance;
			if (Math.abs(distance) > .001) this.scroller.scrollTo({
				top: this.targetTop,
				behavior: "instant"
			});
			if (prefs.webtoonAutoScroll || this.heldDirections.size > 0 || Math.abs(this.velocity) > .1) this.rafId = requestAnimationFrame(this.tick);
			else {
				this.velocity = 0;
				this.targetTop = void 0;
			}
		};
	};
	function playBoundaryBounce(direction, target) {
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const distance = direction === "다음화" ? 10 : -10;
		target?.animate?.([
			{ transform: "none" },
			{ transform: `translateX(${distance}px)` },
			{ transform: "none" }
		], {
			duration: 220,
			easing: "ease-out"
		});
	}
	var KO_STRINGS = {
		locale: "ko",
		settings: "설정",
		keyBindings: "단축키",
		pageModeLabel: "만화 · 쪽 보기",
		scrollModeLabel: "웹툰 · 세로 읽기",
		uiModeLabel: "인터페이스 모드",
		uiModeAuto: "자동",
		uiModeDesktop: "PC",
		uiModeMobile: "모바일",
		forceSinglePageLabel: "한 쪽씩 보기",
		maxZoomOut: "최대 축소",
		maxZoomIn: "최대 확대",
		singlePageCount: "앞에서 한 쪽씩 볼 장수",
		backgroundColor: "배경색",
		leftToRight: "왼쪽부터 보기",
		useFullScreen: "전체 화면",
		reset: "초기화",
		doYouReallyWantToReset: "정말 초기화하시겠어요?",
		resetToDefault: "기본값으로",
		pressKey: "키를 누르세요...",
		loading: "로딩 중...",
		failedToLoadImage: "이미지를 불러오지 못했습니다.",
		maintenanceDetected: "점검 중이거나 이미지 오류 회차입니다.",
		downloading: "다운로드 중...",
		cancel: "취소",
		downloadComplete: "다운로드 완료",
		errorOccurredWhileDownloading: "다운로드 도중 오류가 발생했습니다.",
		webtoonSpeed: "웹툰 스크롤 배속",
		webtoonAutoScroll: "웹툰 자동 스크롤",
		webtoonFriction: "웹툰 스크롤 부드러움",
		webtoonWidth: "이미지 가로 너비",
		toggleViewer: "뷰어 전환",
		nextPage: "다음 페이지",
		previousPage: "이전 페이지",
		nextSeries: "다음 시리즈",
		previousSeries: "이전 시리즈",
		download: "다운로드",
		refresh: "오류 이미지 새로고침",
		increaseSinglePageCount: "한쪽 페이지 수 늘리기",
		decreaseSinglePageCount: "한쪽 페이지 수 줄이기",
		anchorSinglePageCount: "현재 페이지 전까지 한쪽 페이지로 설정",
		speedUp: "스크롤 속도 증가",
		speedDown: "스크롤 속도 감소",
		toggleAutoScroll: "자동 스크롤 전환",
		increaseWidth: "이미지 너비 확대",
		decreaseWidth: "이미지 너비 축소"
	};
	var EN_STRINGS = {
		locale: "en",
		settings: "Settings",
		keyBindings: "Key bindings",
		pageModeLabel: "Page mode",
		scrollModeLabel: "Scroll mode",
		uiModeLabel: "UI mode",
		uiModeAuto: "Auto",
		uiModeDesktop: "PC",
		uiModeMobile: "Mobile",
		forceSinglePageLabel: "Force single page (1P)",
		maxZoomOut: "Maximum zoom out",
		maxZoomIn: "Maximum zoom in",
		singlePageCount: "Cover single page count",
		backgroundColor: "Background color",
		leftToRight: "Left to right",
		useFullScreen: "Use full screen",
		reset: "Reset",
		doYouReallyWantToReset: "Do you really want to reset?",
		resetToDefault: "Reset to default",
		pressKey: "Press a key...",
		loading: "Loading...",
		failedToLoadImage: "Failed to load image.",
		maintenanceDetected: "Episode is under maintenance or unavailable.",
		downloading: "Downloading...",
		cancel: "CANCEL",
		downloadComplete: "Download complete.",
		errorOccurredWhileDownloading: "Error occurred while downloading.",
		webtoonSpeed: "Scroll speed",
		webtoonAutoScroll: "Auto scroll",
		webtoonFriction: "Scroll friction",
		webtoonWidth: "Image width",
		toggleViewer: "Toggle viewer",
		nextPage: "Next page",
		previousPage: "Previous page",
		nextSeries: "Next series",
		previousSeries: "Previous series",
		download: "Download",
		refresh: "Refresh failed images",
		increaseSinglePageCount: "Increase single page count",
		decreaseSinglePageCount: "Decrease single page count",
		anchorSinglePageCount: "Set single page view until before current page",
		speedUp: "Increase speed",
		speedDown: "Decrease speed",
		toggleAutoScroll: "Toggle auto scroll",
		increaseWidth: "Increase image width",
		decreaseWidth: "Decrease image width"
	};
	function getTranslation() {
		if (typeof navigator !== "undefined" && Array.isArray(navigator.languages)) for (const lang of navigator.languages) {
			const prefix = lang.split("-")[0]?.toLowerCase();
			if (prefix === "ko") return KO_STRINGS;
			if (prefix === "en") return EN_STRINGS;
		}
		return KO_STRINGS;
	}
	var viewer_default = ":host{all:initial;z-index:2147483640;pointer-events:none;color:#0f172a;width:0;height:0;font-family:Pretendard,-apple-system,BlinkMacSystemFont,Apple SD Gothic Neo,Noto Sans KR,sans-serif;font-size:16px;position:fixed;inset:0}:host(.is-active){pointer-events:auto;width:100vw;height:100dvh}*,:before,:after{box-sizing:border-box}.vcv-root{-webkit-user-select:none;user-select:none;width:100%;height:100%;display:none;position:relative;overflow:hidden}:host(.is-active) .vcv-root{display:block}.vcv-root :is(button,input,select):focus-visible{outline-offset:2px;outline:2px solid #e9496b}.vcv-scroller{overscroll-behavior:contain;width:100%;height:100%;position:relative}.vcv-scroller.is-page-mode{scrollbar-width:none;touch-action:pan-y pinch-zoom;scroll-snap-type:y proximity;overflow:hidden auto}.vcv-scroller.is-page-mode::-webkit-scrollbar{display:none}.vcv-scroller.is-webtoon-mode{-webkit-overflow-scrolling:touch;touch-action:pan-y pinch-zoom;scrollbar-width:thin;scrollbar-color:#64748b8c transparent;overflow-x:auto;overflow-y:auto!important}.vcv-scroller.is-webtoon-mode::-webkit-scrollbar{width:8px;height:8px}.vcv-scroller.is-webtoon-mode::-webkit-scrollbar-thumb{background:#0f172a73;border:1px solid #ffffff80;border-radius:4px}.vcv-pages{flex-flow:row-reverse wrap;justify-content:center;align-items:center;margin:0;padding:0;display:flex}.vcv-pages.is-ltr{flex-flow:wrap}.vcv-pages.is-webtoon{flex-flow:column;width:100%}.vcv-page{scroll-snap-align:start;flex-shrink:0;justify-content:center;align-items:center;width:50%;min-width:0;max-width:100%;height:100vh;display:flex;position:relative}.vcv-page.is-full-width{width:100%}.vcv-page.is-webtoon{width:var(--webtoon-width,100%);content-visibility:auto;contain-intrinsic-block-size:auto none;scroll-snap-align:none;flex-direction:column;max-width:none;height:auto;margin:0 auto;padding:0}.vcv-page img{object-fit:contain;-webkit-user-drag:none;min-width:0;max-width:100%;height:100%;display:block;position:relative}.vcv-page.is-pair-left{justify-content:flex-end}.vcv-page.is-pair-right{justify-content:flex-start}.vcv-page.is-pair-left img{object-position:right center}.vcv-page.is-pair-right img{object-position:left center}.vcv-page img.is-original{height:auto;max-height:none}.vcv-page.is-webtoon img{object-fit:contain;width:100%;max-width:none;height:auto}.vcv-page img.is-hidden{display:none}.vcv-spinner{pointer-events:none;justify-content:center;align-items:center;margin:auto;display:flex;position:absolute;inset:0}.vcv-spinner span{background:#94a3b8d9;border-radius:4px;width:12px;height:36px;margin:0 4px;animation:1.1s cubic-bezier(0,.5,.5,1) infinite vcv-pulse;display:inline-block;box-shadow:0 0 6px #0003}.vcv-spinner span:first-child{animation-delay:-.24s}.vcv-spinner span:nth-child(2){animation-delay:-.12s}.vcv-spinner span:nth-child(3){animation-delay:0s}@keyframes vcv-pulse{0%{opacity:1;transform:scaleY(1.4)}50%,to{opacity:.55;transform:scaleY(.75)}}.vcv-error-card{color:#7f1d1d;cursor:pointer;word-break:break-all;text-align:center;background:#ffffffeb;border-radius:12px;flex-direction:column;justify-content:center;align-items:center;gap:8px;max-width:85vw;margin:1rem;padding:1.25rem 1.5rem;display:flex;box-shadow:0 4px 16px #0000002e}.vcv-error-card:hover{background:#fff}.vcv-error-card svg{fill:#dc2626;width:44px;height:44px}.vcv-spinner.is-pending{color:#fff;pointer-events:auto;background:#1c202ded;border-radius:15px;flex-direction:column;gap:12px;width:fit-content;max-width:95%;height:fit-content;padding:16px;font-size:14px}.vcv-spinner button,.vcv-error-card button{color:#fff;cursor:pointer;background:#b52949;border:0;border-radius:12px;min-height:44px;padding:0 14px;font:600 14px system-ui}.vcv-center-status{color:#fff;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);pointer-events:none;text-align:center;z-index:10;background:#0f172ac7;border-radius:12px;padding:14px 24px;font-size:1.5rem;font-weight:700;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%)}.vcv-pc-tools{border-inline-start:1px solid #ffffff28;align-items:center;gap:1px;padding-inline-start:6px}.vcv-strip .vcv-icon-btn{justify-content:center;align-items:center;display:flex}.vcv-strip .vcv-icon-btn svg{pointer-events:none;width:19px;height:19px}.vcv-strip,.vcv-side-btn,.vcv-resume{transition:opacity .16s}.vcv-root.is-reading :is(.vcv-strip,.vcv-side-btn,.vcv-resume){pointer-events:none;opacity:0!important}.vcv-root.is-reading .vcv-scroller{cursor:none}.vcv-side-btn{cursor:pointer;z-index:15;background:0 0;border:none;justify-content:center;align-items:center;display:flex;position:absolute}.vcv-side-btn.is-desktop{color:#fafafa;background:#16171ba6;border-radius:14px;width:44px;height:56px;top:50%;transform:translateY(-50%)}.vcv-side-btn.is-desktop:hover{background:#16171be6}.vcv-side-btn.is-desktop.is-left{left:14px}.vcv-side-btn.is-desktop.is-right{right:14px}.vcv-side-btn.is-desktop svg{width:22px;height:22px}.vcv-side-btn:disabled{visibility:hidden;pointer-events:none;cursor:not-allowed!important}.vcv-side-btn.is-mobile{-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);z-index:30;color:#fff;background:#0f172a8c;width:48px;height:80px;transition:opacity .25s,transform .15s;top:50%;transform:translateY(-50%);box-shadow:0 4px 12px #00000047}.vcv-side-btn.is-mobile.is-left{border-radius:0 30px 30px 0;left:0}.vcv-side-btn.is-mobile.is-right{border-radius:30px 0 0 30px;right:0}.vcv-side-btn.is-mobile:active{background:#0f172acc;transform:translateY(-50%)scale(.95)}.vcv-side-btn.is-mobile svg{color:#fff;fill:none;width:22px;height:22px}.vcv-mobile-bar{-webkit-backdrop-filter:blur(20px);z-index:35;opacity:0;pointer-events:none;background:#1b1c20f0;border:1px solid #ffffff24;border-radius:20px;justify-content:space-evenly;align-items:center;width:90%;max-width:480px;height:68px;padding:0 10px;transition:transform .3s cubic-bezier(.4,0,.2,1),opacity .25s;display:flex;position:absolute;bottom:20px;left:50%;transform:translate(-50%)translateY(110px);box-shadow:0 10px 32px #0006}.vcv-mobile-bar.is-open{opacity:1;pointer-events:auto;transform:translate(-50%)translateY(0)}.vcv-mobile-action-btn{color:#f1f5f9;cursor:pointer;background:#ffffff12;border:1px solid #ffffff1f;border-radius:14px;justify-content:center;align-items:center;width:48px;height:48px;font-size:13px;font-weight:800;transition:transform .12s,background .15s,border-color .15s;display:flex}.vcv-mobile-action-btn svg{color:#fff;width:22px;height:22px}.vcv-mobile-action-btn:active{transform:scale(.91)}.vcv-mobile-action-btn.is-active{color:#202126;background:#f4f4f5;border-color:#fff}.vcv-backdrop{z-index:50;background:#0000008c;justify-content:center;align-items:center;padding:16px;display:flex;position:absolute;inset:0}.vcv-dialog-wrap{flex-direction:column;width:min(500px,92vw);max-height:88vh;display:flex;position:relative}.vcv-dialog-close{color:#334155;cursor:pointer;z-index:2;background:#fff;border:2px solid #334155;border-radius:50%;justify-content:center;align-items:center;width:36px;height:36px;font-size:20px;font-weight:800;line-height:1;transition:all .2s;display:flex;position:absolute;top:-14px;right:-14px;box-shadow:0 4px 10px #0000002e}.vcv-dialog-close:hover{color:#fff;background:#ef4444;border-color:#ef4444;transform:rotate(90deg)scale(1.08)}.vcv-dialog{color:#0f172a;background:#fff;border-radius:16px;max-height:88vh;padding:22px;overflow-y:auto;box-shadow:0 20px 50px #00000059}.vcv-tabs{gap:8px;margin-bottom:16px;display:flex}.vcv-tab-btn{color:#64748b;cursor:pointer;background:0 0;border:1px solid #0000;border-radius:10px;flex:1;padding:8px 12px;font-size:16px;font-weight:700}.vcv-tab-btn.is-selected{color:#0f172a;background:#f8fafc;border-color:#0f172a}.vcv-segmented{background:#f1f5f9;border:1px solid #e2e8f0;border-radius:12px;gap:6px;margin-bottom:16px;padding:4px;display:flex}.vcv-seg-btn{color:#64748b;cursor:pointer;background:0 0;border:none;border-radius:8px;flex:1;padding:9px 10px;font-size:14px;font-weight:700;transition:all .15s}.vcv-seg-btn.is-active{color:#fff;background:#3b82f6;box-shadow:0 2px 6px #3b82f666}.vcv-config-sheet{flex-direction:column;gap:12px;display:flex}.vcv-config-row{justify-content:space-between;align-items:center;gap:12px;min-height:34px;display:flex}.vcv-config-label{color:#1e293b;flex:1.6;font-size:14.5px;font-weight:600}.vcv-config-control{flex:1;justify-content:flex-end;align-items:center;display:flex}.vcv-input-num{text-align:center;border:1px solid #cbd5e1;border-radius:6px;width:96px;padding:5px 8px;font-size:14px}.vcv-input-range{cursor:pointer;width:120px}.vcv-input-color{cursor:pointer;background:#fff;border:1px solid #cbd5e1;border-radius:6px;width:56px;height:30px;padding:2px}.vcv-mini-seg{background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;gap:3px;padding:3px;display:inline-flex}.vcv-mini-seg button{color:#475569;cursor:pointer;background:0 0;border:none;border-radius:6px;padding:4px 8px;font-size:12px;font-weight:700}.vcv-mini-seg button.is-active{color:#fff;background:#0f172a}.vcv-switch{width:50px;height:26px;display:inline-block;position:relative}.vcv-switch input{opacity:0;width:0;height:0}.vcv-switch-slider{cursor:pointer;background-color:#94a3b8;border-radius:26px;transition:all .22s;position:absolute;inset:0}.vcv-switch-slider:before{content:\"\";background-color:#fff;border-radius:50%;width:20px;height:20px;transition:all .22s;position:absolute;bottom:3px;left:3px}.vcv-switch input:checked+.vcv-switch-slider{background-color:#22c55e}.vcv-switch input:checked+.vcv-switch-slider:before{transform:translate(24px)}.vcv-reset-btn{color:#ef4444;cursor:pointer;background:0 0;border:1px solid #ef4444;border-radius:8px;margin-top:6px;padding:8px 12px;font-size:13.5px;font-weight:700;transition:background .15s}.vcv-reset-btn:hover{background:#fef2f2}.vcv-kb-list{flex-direction:column;gap:8px;display:flex}.vcv-kb-row{border-bottom:1px solid #f1f5f9;align-items:center;gap:8px;padding:6px 0;display:flex}.vcv-kb-name{color:#334155;flex:0 0 42%;font-size:13.5px;font-weight:600}.vcv-kb-keys{flex-wrap:wrap;flex:1;align-items:center;gap:5px;display:flex}.vcv-kb-badge{background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;align-items:center;gap:4px;padding:3px 7px;font-size:12.5px;font-weight:600;display:inline-flex}.vcv-kb-badge.is-listening{color:#854d0e;background:#fef9c3;border-color:#eab308}.vcv-kb-remove{color:#64748b;cursor:pointer;background:0 0;border:none;padding:0 2px;font-size:14px;line-height:1}.vcv-kb-remove:hover{color:#dc2626}.vcv-kb-add{color:#64748b;cursor:pointer;background:0 0;border:1px dashed #94a3b8;border-radius:6px;padding:2px 8px;font-size:13px}.vcv-kb-add:hover{color:#16a34a;background:#f0fdf4;border-color:#22c55e}.vcv-kb-reset-one{color:#64748b;cursor:pointer;background:0 0;border:none;padding:2px 6px;font-size:15px}.vcv-kb-reset-one:hover{color:#0f172a}.vcv-toast-stack{z-index:60;pointer-events:none;flex-direction:column;gap:10px;max-width:min(360px,90vw);display:flex;position:absolute;top:16px;right:16px}.vcv-toast{pointer-events:auto;color:#f6f6f7;background:#1d1e22f0;border:1px solid #ffffff1c;border-radius:14px;flex-direction:column;gap:8px;padding:10px 14px;font:500 13px/1.5 system-ui,sans-serif;display:flex;box-shadow:0 3px 14px #0002}button.vcv-toast{cursor:pointer}.vcv-toast[hidden]{display:none}.vcv-toast.is-error{color:#ffd8d8}.vcv-toast-row{justify-content:space-between;align-items:center;gap:12px;display:flex}.vcv-toast-cancel{color:#fff;cursor:pointer;background:#ffffff1a;border:1px solid #ffffff40;border-radius:6px;padding:4px 10px;font-size:12px;font-weight:700}.vcv-toast-cancel:hover{background:#ef4444a6}.vcv-progress-track{background:#ffffff2e;border-radius:3px;width:100%;height:3px;overflow:hidden}.vcv-progress-fill{background:#ebebee;width:0%;height:100%;transition:width .15s}.vcv-strip,.vcv-resume{z-index:36;box-sizing:border-box;color:#fff;white-space:nowrap;background:#1b1c20f0;border:1px solid #ffffff30;border-radius:16px;max-width:calc(100% - 24px);font:600 13px/1.4 system-ui,sans-serif;position:absolute;left:50%;transform:translate(-50%);box-shadow:0 5px 24px #090b112b}.vcv-strip:not([hidden]){bottom:max(16px, env(safe-area-inset-bottom));align-items:center;gap:4px;padding:4px 6px;display:flex}.vcv-strip.is-mobile:not(.waiting){bottom:calc(102px + env(safe-area-inset-bottom))}.vcv-strip input{accent-color:#ebebef;cursor:pointer;width:clamp(50px,24vw,260px);min-width:32px}.vcv-strip output{font-variant-numeric:tabular-nums;color:#e6e6e9;padding-inline:6px;font-size:12px}.vcv-strip button{height:38px;font:inherit;color:inherit;cursor:pointer;background:0 0;border:0;border-radius:11px;padding:0 10px}.vcv-strip button:hover{background:#ffffff18}.vcv-strip button[aria-pressed]{color:#f0f0f2;background:#ffffff17}.vcv-strip button[aria-pressed=false]{color:#202126;background:#f3f3f5}.vcv-strip button[aria-pressed]:hover{filter:brightness(.92)}.vcv-strip svg{vertical-align:middle;width:17px;height:17px}.vcv-resume{top:max(16px, env(safe-area-inset-top));cursor:pointer;padding:12px 22px}.vcv-mobile-bar{bottom:calc(20px + env(safe-area-inset-bottom))}.vcv-center-status{word-break:keep-all;width:max-content;max-width:78%;font-size:16px;line-height:1.6}@media (prefers-reduced-motion:reduce){.vcv-root *{transition:none!important;animation:none!important}}.vcv-strip button.vcv-mode{color:#fff;background:#ffffff12}.vcv-strip.is-mobile:not(.waiting) button:last-child{display:none}.vcv-strip.is-mobile output{padding-inline:2px}.vcv-strip [hidden]{display:none}.vcv-strip.is-mobile button{flex-shrink:0;min-width:max-content;height:44px;padding-inline:7px}.vcv-strip.is-mobile button:last-child{min-width:40px}.vcv-strip.is-mobile{gap:5px}.vcv-strip.is-mobile input{flex:95px;max-width:25vw}.vcv-strip.is-mobile.waiting{bottom:calc(16px + env(safe-area-inset-bottom))}.vcv-strip.is-mobile.waiting .vcv-mode{display:none}.vcv-mobile-bar:not(.is-open){visibility:hidden}.vcv-strip.is-mobile:not(.waiting){justify-content:space-between;width:min(94vw,420px)}.vcv-strip.is-mobile:not(.waiting) input{max-width:none}.vcv-mobile-bar{width:calc(100% - 24px)}@media (width<=370px){.vcv-strip.is-mobile{gap:3px;max-width:calc(100% - 8px);font-size:12px}.vcv-strip.is-mobile button{padding-inline:5px}}@media (width<=640px){.vcv-strip:not(.is-mobile){flex-wrap:wrap;justify-content:center;gap:2px;width:max-content}.vcv-strip:not(.is-mobile) button{padding-inline:7px}.vcv-strip:not(.is-mobile) input{flex:54px}}";
	var SVG_SETTINGS = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="12" cy="12" r="3"></circle>
  <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"></path>
</svg>`;
	var SVG_DOWNLOAD = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"></path>
  <polyline points="7 10 12 15 17 10"></polyline>
  <line x1="12" y1="15" x2="12" y2="3"></line>
</svg>`;
	var SVG_FULLSCREEN = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
  <polyline points="15 3 21 3 21 9"></polyline>
  <polyline points="9 21 3 21 3 15"></polyline>
  <line x1="21" y1="3" x2="14" y2="10"></line>
  <line x1="3" y1="21" x2="10" y2="14"></line>
</svg>`;
	var SVG_CLOSE = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
  <line x1="18" y1="6" x2="6" y2="18"></line>
  <line x1="6" y1="6" x2="18" y2="18"></line>
</svg>`;
	var SVG_ARROW_LEFT = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
  <polyline points="15 18 9 12 15 6"></polyline>
</svg>`;
	var SVG_ARROW_RIGHT = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
  <polyline points="9 18 15 12 9 6"></polyline>
</svg>`;
	var SVG_ERROR_CIRCLE = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="12" cy="12" r="10"></circle>
  <line x1="15" y1="9" x2="9" y2="15"></line>
  <line x1="9" y1="9" x2="15" y2="15"></line>
</svg>`;
	function formatZoomMultiplier(exponent) {
		const val = Math.sqrt(2) ** exponent;
		return !Number.isFinite(val) ? "∞" : `${val.toPrecision(2)}x`;
	}
	var SettingsModalView = class {
		rootEl;
		store;
		onClosed;
		backdropEl = null;
		activeTab = "settings";
		isConfirmingReset = false;
		editingAction = null;
		keyCaptureCleanup = null;
		constructor(rootEl, store, onClosed) {
			this.rootEl = rootEl;
			this.store = store;
			this.onClosed = onClosed;
			this.store.subscribe("overlay", () => this.syncVisibility());
			this.store.subscribe("preferences", () => {
				if (this.backdropEl) this.renderContent();
			});
			this.store.subscribe("keybindings", () => {
				if (this.backdropEl && this.activeTab === "keybindings") this.renderContent();
			});
		}
		syncVisibility() {
			const shouldOpen = this.store.getIsSettingsOpen();
			if (shouldOpen && !this.backdropEl) this.mount();
			else if (!shouldOpen && this.backdropEl) this.unmount();
		}
		mount() {
			this.isConfirmingReset = false;
			this.editingAction = null;
			const backdrop = document.createElement("div");
			backdrop.className = "vcv-backdrop";
			backdrop.addEventListener("click", (e) => {
				if (e.target === backdrop) this.close();
			});
			this.backdropEl = backdrop;
			this.rootEl.appendChild(backdrop);
			this.renderContent();
		}
		unmount() {
			this.clearKeyCapture();
			this.backdropEl?.remove();
			this.backdropEl = null;
			this.editingAction = null;
			this.isConfirmingReset = false;
		}
		close() {
			this.store.setSettingsOpen(false);
			this.onClosed();
		}
		isListeningForKey() {
			return this.editingAction !== null;
		}
		clearKeyCapture() {
			this.keyCaptureCleanup?.();
			this.keyCaptureCleanup = null;
		}
		startKeyCapture(action) {
			this.clearKeyCapture();
			this.editingAction = action;
			this.renderContent();
			const handler = (event) => {
				event.preventDefault();
				event.stopPropagation();
				event.stopImmediatePropagation();
				if (event.code !== "Escape") {
					const current = this.store.getKeyBindings()[action] || [];
					if (!current.includes(event.code)) this.store.setActionKeyBindings(action, [...current, event.code]);
				}
				this.editingAction = null;
				this.clearKeyCapture();
				this.renderContent();
			};
			window.addEventListener("keydown", handler, { capture: true });
			this.keyCaptureCleanup = () => {
				window.removeEventListener("keydown", handler, { capture: true });
			};
		}
		renderContent() {
			if (!this.backdropEl) return;
			const strings = getTranslation();
			const uiMode = this.store.getEffectiveUIMode();
			if (uiMode === "mobile" && this.activeTab === "keybindings") this.activeTab = "settings";
			this.backdropEl.innerHTML = "";
			const wrap = document.createElement("div");
			wrap.className = "vcv-dialog-wrap";
			wrap.addEventListener("click", (e) => e.stopPropagation());
			const closeBtn = document.createElement("button");
			closeBtn.type = "button";
			closeBtn.className = "vcv-dialog-close";
			closeBtn.textContent = "×";
			closeBtn.addEventListener("click", () => this.close());
			const dialog = document.createElement("div");
			dialog.className = "vcv-dialog";
			if (uiMode === "desktop") {
				const tabs = document.createElement("div");
				tabs.className = "vcv-tabs";
				const tabSettings = document.createElement("button");
				tabSettings.type = "button";
				tabSettings.className = `vcv-tab-btn ${this.activeTab === "settings" ? "is-selected" : ""}`;
				tabSettings.textContent = strings.settings;
				tabSettings.addEventListener("click", () => {
					this.clearKeyCapture();
					this.editingAction = null;
					this.activeTab = "settings";
					this.renderContent();
				});
				const tabKb = document.createElement("button");
				tabKb.type = "button";
				tabKb.className = `vcv-tab-btn ${this.activeTab === "keybindings" ? "is-selected" : ""}`;
				tabKb.textContent = strings.keyBindings;
				tabKb.addEventListener("click", () => {
					this.activeTab = "keybindings";
					this.renderContent();
				});
				tabs.append(tabSettings, tabKb);
				dialog.appendChild(tabs);
			}
			if (this.activeTab === "settings") dialog.appendChild(this.buildSettingsSheet());
			else dialog.appendChild(this.buildKeyBindingsSheet());
			wrap.append(closeBtn, dialog);
			this.backdropEl.appendChild(wrap);
		}
		buildSettingsSheet() {
			const strings = getTranslation();
			const prefs = this.store.getPreferences();
			const uiMode = this.store.getEffectiveUIMode();
			const forceSinglePage = this.store.getEffectiveForceSinglePage();
			const sheet = document.createElement("div");
			sheet.className = "vcv-config-sheet";
			const modeSeg = document.createElement("div");
			modeSeg.className = "vcv-segmented";
			const pageBtn = document.createElement("button");
			pageBtn.type = "button";
			pageBtn.className = `vcv-seg-btn ${!prefs.webtoonMode ? "is-active" : ""}`;
			pageBtn.textContent = strings.pageModeLabel;
			pageBtn.addEventListener("click", () => this.store.setPreference("webtoonMode", false));
			const scrollBtn = document.createElement("button");
			scrollBtn.type = "button";
			scrollBtn.className = `vcv-seg-btn ${prefs.webtoonMode ? "is-active" : ""}`;
			scrollBtn.textContent = strings.scrollModeLabel;
			scrollBtn.addEventListener("click", () => this.store.setPreference("webtoonMode", true));
			modeSeg.append(pageBtn, scrollBtn);
			sheet.appendChild(modeSeg);
			if (!prefs.webtoonMode) {
				sheet.appendChild(this.createToggleRow(strings.forceSinglePageLabel, forceSinglePage, (checked) => {
					this.store.setPreference("forceSinglePage", checked);
				}));
				if (!forceSinglePage) sheet.appendChild(this.createNumberRow(strings.singlePageCount, prefs.singlePageCount, 0, 999, 1, (val) => {
					this.store.setPreference("singlePageCount", Math.max(0, Math.round(val)));
				}));
				sheet.appendChild(this.createNumberRow(`${strings.maxZoomOut}: ${formatZoomMultiplier(prefs.maxZoomOutExponent)}`, prefs.maxZoomOutExponent, 0, 20, .1, (val) => this.store.setPreference("maxZoomOutExponent", Math.max(0, val))));
				sheet.appendChild(this.createNumberRow(`${strings.maxZoomIn}: ${formatZoomMultiplier(prefs.maxZoomInExponent)}`, prefs.maxZoomInExponent, 0, 20, .1, (val) => this.store.setPreference("maxZoomInExponent", Math.max(0, val))));
				sheet.appendChild(this.createToggleRow(strings.leftToRight, prefs.pageDirection === "leftToRight", (checked) => {
					this.store.setPreference("pageDirection", checked ? "leftToRight" : "rightToLeft");
				}));
			} else {
				sheet.appendChild(this.createRangeOrNumberRow({
					label: `${strings.webtoonSpeed}: ${prefs.webtoonScrollSpeed.toFixed(2)}x`,
					value: prefs.webtoonScrollSpeed,
					min: .25,
					max: 5,
					step: .25,
					useRange: uiMode === "mobile",
					onChange: (val) => this.store.setPreference("webtoonScrollSpeed", val || 1)
				}));
				sheet.appendChild(this.createToggleRow(strings.webtoonAutoScroll, prefs.webtoonAutoScroll, (checked) => {
					this.store.setPreference("webtoonAutoScroll", checked);
				}));
				sheet.appendChild(this.createRangeOrNumberRow({
					label: `${strings.webtoonWidth}: ${prefs.webtoonWidth}%`,
					value: prefs.webtoonWidth,
					min: 30,
					max: 200,
					step: 10,
					useRange: true,
					onChange: (val) => this.store.setPreference("webtoonWidth", val || 100)
				}));
				sheet.appendChild(this.createRangeOrNumberRow({
					label: `${strings.webtoonFriction}: ${prefs.webtoonFriction.toFixed(2)}`,
					value: prefs.webtoonFriction,
					min: .1,
					max: .99,
					step: .01,
					useRange: uiMode === "mobile",
					onChange: (val) => this.store.setPreference("webtoonFriction", val || .85)
				}));
			}
			const colorRow = document.createElement("div");
			colorRow.className = "vcv-config-row";
			const colorLabel = document.createElement("span");
			colorLabel.className = "vcv-config-label";
			colorLabel.textContent = strings.backgroundColor;
			const colorCtrl = document.createElement("div");
			colorCtrl.className = "vcv-config-control";
			const colorInput = document.createElement("input");
			colorInput.type = "color";
			colorInput.className = "vcv-input-color";
			colorInput.value = prefs.backgroundColor;
			colorInput.addEventListener("input", () => {
				this.store.setPreference("backgroundColor", colorInput.value);
			});
			colorCtrl.appendChild(colorInput);
			colorRow.append(colorLabel, colorCtrl);
			sheet.appendChild(colorRow);
			sheet.appendChild(this.createToggleRow(strings.useFullScreen, prefs.isFullscreenPreferred, (checked) => {
				this.store.setPreference("isFullscreenPreferred", checked);
			}));
			const uiRow = document.createElement("div");
			uiRow.className = "vcv-config-row";
			const uiLabel = document.createElement("span");
			uiLabel.className = "vcv-config-label";
			uiLabel.textContent = strings.uiModeLabel;
			const uiCtrl = document.createElement("div");
			uiCtrl.className = "vcv-config-control";
			const miniSeg = document.createElement("div");
			miniSeg.className = "vcv-mini-seg";
			const modes = [
				{
					key: "auto",
					text: strings.uiModeAuto
				},
				{
					key: "desktop",
					text: strings.uiModeDesktop
				},
				{
					key: "mobile",
					text: strings.uiModeMobile
				}
			];
			for (const m of modes) {
				const b = document.createElement("button");
				b.type = "button";
				b.className = prefs.uiMode === m.key ? "is-active" : "";
				b.textContent = m.text;
				b.addEventListener("click", () => this.store.setPreference("uiMode", m.key));
				miniSeg.appendChild(b);
			}
			uiCtrl.appendChild(miniSeg);
			uiRow.append(uiLabel, uiCtrl);
			sheet.appendChild(uiRow);
			const resetBtn = document.createElement("button");
			resetBtn.type = "button";
			resetBtn.className = "vcv-reset-btn";
			resetBtn.textContent = this.isConfirmingReset ? strings.doYouReallyWantToReset : strings.reset;
			resetBtn.addEventListener("click", () => {
				if (!this.isConfirmingReset) {
					this.isConfirmingReset = true;
					resetBtn.textContent = strings.doYouReallyWantToReset;
					return;
				}
				this.isConfirmingReset = false;
				this.store.resetAllPreferences();
			});
			sheet.appendChild(resetBtn);
			return sheet;
		}
		buildKeyBindingsSheet() {
			const strings = getTranslation();
			const prefs = this.store.getPreferences();
			const bindings = this.store.getKeyBindings();
			const container = document.createElement("div");
			container.className = "vcv-config-sheet";
			const list = document.createElement("div");
			list.className = "vcv-kb-list";
			const visibleActions = [...COMMON_BINDING_ACTIONS, ...prefs.webtoonMode ? WEBTOON_BINDING_ACTIONS : PAGE_BINDING_ACTIONS];
			for (const action of visibleActions) {
				const row = document.createElement("div");
				row.className = "vcv-kb-row";
				const nameEl = document.createElement("span");
				nameEl.className = "vcv-kb-name";
				nameEl.textContent = strings[action] ?? action;
				const keysWrap = document.createElement("div");
				keysWrap.className = "vcv-kb-keys";
				for (const code of bindings[action] || []) {
					const badge = document.createElement("span");
					badge.className = "vcv-kb-badge";
					const kbd = document.createElement("kbd");
					kbd.textContent = getKeyDisplayName(code);
					const rmBtn = document.createElement("button");
					rmBtn.type = "button";
					rmBtn.className = "vcv-kb-remove";
					rmBtn.textContent = "×";
					rmBtn.addEventListener("click", () => {
						const updated = (bindings[action] || []).filter((k) => k !== code);
						this.store.setActionKeyBindings(action, updated);
					});
					badge.append(kbd, rmBtn);
					keysWrap.appendChild(badge);
				}
				if (this.editingAction === action) {
					const listening = document.createElement("span");
					listening.className = "vcv-kb-badge is-listening";
					listening.textContent = strings.pressKey;
					keysWrap.appendChild(listening);
				} else {
					const addBtn = document.createElement("button");
					addBtn.type = "button";
					addBtn.className = "vcv-kb-add";
					addBtn.textContent = "+";
					addBtn.addEventListener("click", () => this.startKeyCapture(action));
					keysWrap.appendChild(addBtn);
				}
				const resetOne = document.createElement("button");
				resetOne.type = "button";
				resetOne.className = "vcv-kb-reset-one";
				resetOne.title = strings.resetToDefault;
				resetOne.textContent = "↺";
				resetOne.addEventListener("click", () => {
					this.store.setActionKeyBindings(action, DEFAULT_KEY_BINDINGS[action]);
				});
				row.append(nameEl, keysWrap, resetOne);
				list.appendChild(row);
			}
			const resetAll = document.createElement("button");
			resetAll.type = "button";
			resetAll.className = "vcv-reset-btn";
			resetAll.style.alignSelf = "flex-start";
			resetAll.textContent = strings.resetToDefault;
			resetAll.addEventListener("click", () => {
				this.store.resetAllKeyBindings();
			});
			container.append(list, resetAll);
			return container;
		}
		createToggleRow(labelText, checked, onChange) {
			const row = document.createElement("div");
			row.className = "vcv-config-row";
			const label = document.createElement("span");
			label.className = "vcv-config-label";
			label.textContent = labelText;
			const ctrl = document.createElement("div");
			ctrl.className = "vcv-config-control";
			const sw = document.createElement("label");
			sw.className = "vcv-switch";
			const input = document.createElement("input");
			input.type = "checkbox";
			input.checked = checked;
			input.addEventListener("change", () => onChange(input.checked));
			const slider = document.createElement("span");
			slider.className = "vcv-switch-slider";
			sw.append(input, slider);
			ctrl.appendChild(sw);
			row.append(label, ctrl);
			return row;
		}
		createNumberRow(labelText, value, min, max, step, onChange) {
			return this.createRangeOrNumberRow({
				label: labelText,
				value,
				min,
				max,
				step,
				useRange: false,
				onChange
			});
		}
		createRangeOrNumberRow(opts) {
			const row = document.createElement("div");
			row.className = "vcv-config-row";
			const labelEl = document.createElement("span");
			labelEl.className = "vcv-config-label";
			labelEl.textContent = opts.label;
			const ctrl = document.createElement("div");
			ctrl.className = "vcv-config-control";
			const input = document.createElement("input");
			input.type = opts.useRange ? "range" : "number";
			input.className = opts.useRange ? "vcv-input-range" : "vcv-input-num";
			input.min = String(opts.min);
			input.max = String(opts.max);
			input.step = String(opts.step);
			input.value = String(opts.value);
			input.addEventListener("change", () => {
				const parsed = input.valueAsNumber;
				if (!Number.isNaN(parsed)) opts.onChange(Math.min(opts.max, Math.max(opts.min, parsed)));
			});
			ctrl.appendChild(input);
			row.append(labelEl, ctrl);
			return row;
		}
	};
	var ViewerToastManager = class {
		stackEl;
		message;
		timer;
		downloadToastEl = null;
		downloadFillEl = null;
		downloadLabelEl = null;
		constructor(parent) {
			this.stackEl = document.createElement("div");
			this.stackEl.className = "vcv-toast-stack";
			this.stackEl.setAttribute("aria-live", "polite");
			parent.appendChild(this.stackEl);
		}
		show(message, tone = "info", durationMs = 900) {
			clearTimeout(this.timer);
			this.message?.remove();
			const el = document.createElement("button");
			this.message = el;
			el.type = "button";
			el.className = "vcv-toast is-" + tone;
			el.textContent = message;
			el.title = "알림 닫기";
			el.onclick = () => el.remove();
			this.stackEl.appendChild(el);
			this.timer = setTimeout(() => el.remove(), durationMs);
		}
		updateDownloadProgress(event, onCancel) {
			const strings = getTranslation();
			if (event.status === "cancelled") {
				this.clearDownloadToast();
				return;
			}
			if (event.status === "error") {
				this.clearDownloadToast();
				this.show(event.rejected ? `이미지 ${event.rejected}장을 받지 못해 ZIP을 저장하지 않았어요.` : strings.errorOccurredWhileDownloading, "error", 3200);
				return;
			}
			if (event.status === "complete") {
				this.clearDownloadToast();
				this.show(strings.downloadComplete, "success", 1500);
				return;
			}
			if (!this.downloadToastEl) {
				const toast = document.createElement("div");
				toast.className = "vcv-toast is-info";
				const row = document.createElement("div");
				row.className = "vcv-toast-row";
				const label = document.createElement("span");
				label.textContent = strings.downloading;
				const cancelBtn = document.createElement("button");
				cancelBtn.type = "button";
				cancelBtn.className = "vcv-toast-cancel";
				cancelBtn.textContent = strings.cancel;
				cancelBtn.addEventListener("click", (e) => {
					e.stopPropagation();
					onCancel();
				});
				const hide = document.createElement("button");
				hide.type = "button";
				hide.className = "vcv-toast-cancel";
				hide.textContent = "×";
				hide.title = "진행 알림만 숨기기";
				hide.setAttribute("aria-label", hide.title);
				hide.onclick = () => {
					toast.hidden = true;
				};
				row.append(label, cancelBtn, hide);
				const track = document.createElement("div");
				track.className = "vcv-progress-track";
				const fill = document.createElement("div");
				fill.className = "vcv-progress-fill";
				track.appendChild(fill);
				toast.append(row, track);
				this.stackEl.appendChild(toast);
				this.downloadToastEl = toast;
				this.downloadFillEl = fill;
				this.downloadLabelEl = label;
			}
			const progressRatio = event.total > 0 ? event.started / event.total * .1 + event.settled / event.total * .9 : 0;
			const pct = Math.min(99, Math.max(2, Math.round(progressRatio * 100)));
			if (this.downloadFillEl) this.downloadFillEl.style.width = `${pct}%`;
			if (this.downloadLabelEl) this.downloadLabelEl.textContent = `${strings.downloading} (${event.settled}/${event.total})`;
			if (this.downloadToastEl && event.rejected > 0) this.downloadToastEl.className = "vcv-toast is-warning";
		}
		revealDownload() {
			if (!this.downloadToastEl) return false;
			this.downloadToastEl.hidden = false;
			return true;
		}
		reset() {
			clearTimeout(this.timer);
			this.message?.remove();
			this.clearDownloadToast();
		}
		clearDownloadToast() {
			this.downloadToastEl?.remove();
			this.downloadToastEl = null;
			this.downloadFillEl = null;
			this.downloadLabelEl = null;
		}
	};
	var ViewerDom = class {
		store;
		handlers;
		hostEl;
		shadowRoot;
		rootEl;
		scrollerEl;
		pagesEl;
		toast;
		settingsModal;
		centerStatusEl;
		pcControlsEl;
		pcFullscreenBtn;
		mobileBarEl;
		mobileModeBtn;
		leftSeriesBtn;
		rightSeriesBtn;
		bodyLockStyleEl;
		saveButton = document.createElement("button");
		resumeButton = document.createElement("button");
		progress = document.createElement("input");
		pageLabel = document.createElement("output");
		strip = document.createElement("div");
		modeButton = document.createElement("button");
		original = document.createElement("button");
		keyboardFocus = false;
		hideTimer;
		presented = false;
		provisional = false;
		presentationFrame = 0;
		layoutFrame = 0;
		pageRefs = [];
		visibleSlots = new Set();
		visibilityObserver;
		resizeObserver = null;
		scrollSyncTimer = null;
		lastScrollSyncAt = 0;
		constructor(store, handlers) {
			this.store = store;
			this.handlers = handlers;
			this.bodyLockStyleEl = document.createElement("style");
			this.bodyLockStyleEl.id = "toki-viewer-body-lock";
			this.bodyLockStyleEl.textContent = "html, body { overflow: hidden !important; }";
			this.hostEl = document.createElement("div");
			this.hostEl.id = "toki-viewer-shadow-host";
			this.shadowRoot = this.hostEl.attachShadow({ mode: "open" });
			const styleEl = document.createElement("style");
			styleEl.textContent = viewer_default;
			this.shadowRoot.appendChild(styleEl);
			this.rootEl = document.createElement("div");
			this.rootEl.className = "vcv-root";
			this.scrollerEl = document.createElement("div");
			this.scrollerEl.className = "vcv-scroller is-page-mode";
			this.scrollerEl.tabIndex = 0;
			this.pagesEl = document.createElement("div");
			this.pagesEl.className = "vcv-pages";
			this.scrollerEl.appendChild(this.pagesEl);
			this.centerStatusEl = document.createElement("div");
			this.centerStatusEl.className = "vcv-center-status";
			this.centerStatusEl.style.display = "none";
			this.pcControlsEl = document.createElement("div");
			this.pcControlsEl.className = "vcv-pc-tools";
			const pcSettingsBtn = document.createElement("button");
			pcSettingsBtn.type = "button";
			pcSettingsBtn.className = "vcv-icon-btn";
			pcSettingsBtn.innerHTML = SVG_SETTINGS;
			pcSettingsBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.store.setSettingsOpen(!this.store.getIsSettingsOpen());
			});
			const pcDownloadBtn = document.createElement("button");
			pcDownloadBtn.type = "button";
			pcDownloadBtn.className = "vcv-icon-btn";
			pcDownloadBtn.innerHTML = SVG_DOWNLOAD;
			pcDownloadBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.handlers.onDownload();
			});
			this.pcControlsEl.append(pcSettingsBtn, pcDownloadBtn);
			this.pcFullscreenBtn = document.createElement("button");
			this.pcFullscreenBtn.type = "button";
			this.pcFullscreenBtn.className = "vcv-icon-btn vcv-pc-fullscreen-btn";
			this.pcFullscreenBtn.innerHTML = SVG_FULLSCREEN;
			this.pcFullscreenBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.handlers.onToggleImmersive();
			});
			this.mobileBarEl = document.createElement("div");
			this.mobileBarEl.className = "vcv-mobile-bar";
			const mobCloseBtn = document.createElement("button");
			mobCloseBtn.type = "button";
			mobCloseBtn.className = "vcv-mobile-action-btn";
			mobCloseBtn.innerHTML = SVG_CLOSE;
			mobCloseBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.handlers.onExitImmersive();
			});
			const mobSettingsBtn = document.createElement("button");
			mobSettingsBtn.type = "button";
			mobSettingsBtn.className = "vcv-mobile-action-btn";
			mobSettingsBtn.innerHTML = SVG_SETTINGS;
			mobSettingsBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.store.setSettingsOpen(true);
			});
			const mobDownloadBtn = document.createElement("button");
			mobDownloadBtn.type = "button";
			mobDownloadBtn.className = "vcv-mobile-action-btn";
			mobDownloadBtn.innerHTML = SVG_DOWNLOAD;
			mobDownloadBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.handlers.onDownload();
			});
			this.mobileModeBtn = document.createElement("button");
			this.mobileModeBtn.type = "button";
			this.mobileModeBtn.className = "vcv-mobile-action-btn";
			this.mobileModeBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				const prefs = this.store.getPreferences();
				if (prefs.webtoonMode) {
					const nextAuto = !prefs.webtoonAutoScroll;
					this.store.setPreference("webtoonAutoScroll", nextAuto);
					this.toast.show(nextAuto ? "자동스크롤 켬" : "자동스크롤 끔", "info", 600);
				} else {
					const nextSingle = !this.store.getEffectiveForceSinglePage();
					this.store.setPreference("forceSinglePage", nextSingle);
				}
			});
			this.mobileBarEl.append(mobCloseBtn, mobSettingsBtn, mobDownloadBtn, this.mobileModeBtn);
			this.leftSeriesBtn = document.createElement("button");
			this.leftSeriesBtn.type = "button";
			this.leftSeriesBtn.className = "vcv-side-btn is-left is-desktop";
			this.leftSeriesBtn.innerHTML = SVG_ARROW_LEFT;
			this.leftSeriesBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				const nav = this.store.getSeriesNav();
				if (nav.hasPrevious && nav.onPrevious) {
					this.store.setMobileMenuOpen(false);
					nav.onPrevious();
				}
			});
			this.leftSeriesBtn.addEventListener("wheel", (e) => {
				this.scrollerEl.scrollBy({ top: e.deltaY });
			});
			this.rightSeriesBtn = document.createElement("button");
			this.rightSeriesBtn.type = "button";
			this.rightSeriesBtn.className = "vcv-side-btn is-right is-desktop";
			this.rightSeriesBtn.innerHTML = SVG_ARROW_RIGHT;
			this.rightSeriesBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				const nav = this.store.getSeriesNav();
				if (nav.hasNext && nav.onNext) {
					this.store.setMobileMenuOpen(false);
					nav.onNext();
				}
			});
			this.rightSeriesBtn.addEventListener("wheel", (e) => {
				this.scrollerEl.scrollBy({ top: e.deltaY });
			});
			this.rootEl.append(this.scrollerEl, this.leftSeriesBtn, this.rightSeriesBtn, this.centerStatusEl, this.mobileBarEl);
			this.centerStatusEl.setAttribute("role", "status");
			for (const [button, name] of [
				[pcSettingsBtn, "읽기 설정"],
				[mobSettingsBtn, "읽기 설정"],
				[mobCloseBtn, "리더 닫기"],
				[pcDownloadBtn, "회차 저장"],
				[mobDownloadBtn, "회차 저장"],
				[this.pcFullscreenBtn, "전체 화면 전환"]
			]) {
				button.setAttribute("aria-label", name);
				button.title = name;
			}
			this.strip.className = "vcv-strip";
			this.progress.type = "range";
			this.progress.min = "1";
			this.progress.setAttribute("aria-label", "페이지 이동");
			this.progress.oninput = () => {
				this.wakeTools();
				this.updatePositionLabel();
				this.handlers.onJump?.(Number(this.progress.value) - .5);
			};
			this.saveButton.type = "button";
			this.saveButton.onclick = () => {
				this.wakeTools();
				this.handlers.onSave?.();
			};
			this.resumeButton.className = "vcv-resume";
			this.resumeButton.type = "button";
			this.resumeButton.hidden = true;
			const close = document.createElement("button");
			close.type = "button";
			close.innerHTML = SVG_CLOSE;
			close.setAttribute("aria-label", "리더 닫기");
			close.title = "닫기 (Esc)";
			close.onclick = () => this.handlers.onExitImmersive();
			this.modeButton.type = this.original.type = "button";
			this.modeButton.className = "vcv-mode";
			this.modeButton.onclick = () => this.store.setPreference("webtoonMode", !this.store.getPreferences().webtoonMode);
			this.original.textContent = "원본 보기";
			this.original.onclick = () => this.handlers.onExitImmersive();
			this.leftSeriesBtn.setAttribute("aria-label", "이전화");
			this.rightSeriesBtn.setAttribute("aria-label", "다음화");
			this.strip.append(this.original, this.modeButton, this.saveButton, this.progress, this.pageLabel, this.pcControlsEl, this.pcFullscreenBtn, close);
			this.strip.setAttribute("role", "group");
			this.strip.setAttribute("aria-label", "읽기 도구");
			this.rootEl.addEventListener("pointermove", (event) => {
				if (event.pointerType === "mouse") this.wakeTools();
			}, { passive: true });
			for (const name of [
				"pointerdown",
				"pointerup",
				"pointercancel"
			]) this.rootEl.addEventListener(name, () => {
				this.keyboardFocus = false;
				this.wakeTools();
			}, { passive: true });
			this.rootEl.addEventListener("focusin", () => this.wakeTools());
			this.rootEl.addEventListener("focusout", () => this.wakeTools());
			this.rootEl.append(this.strip, this.resumeButton);
			this.scrollerEl.setAttribute("aria-label", "읽기 화면 · 모바일은 중앙을 눌러 메뉴 열기");
			this.toast = new ViewerToastManager(this.rootEl);
			this.settingsModal = new SettingsModalView(this.rootEl, this.store, () => {
				this.focusScroller();
			});
			this.shadowRoot.appendChild(this.rootEl);
			this.ensureMounted();
			this.bindStoreSubscriptions();
			this.setupScrollAndResizeTracking();
			this.syncAllVisuals();
		}
		prepareKeyboardInput(code) {
			this.keyboardFocus = true;
			this.wakeTools();
			if (code !== "Tab" || this.store.getIsSettingsOpen()) return;
			if (this.store.getEffectiveUIMode() === "mobile") this.store.setMobileMenuOpen(true);
			const viewport = this.scrollerEl.getBoundingClientRect();
			const slots = this.visibleSlots.size ? this.visibleSlots : this.pagesEl.children;
			for (const slot of slots) {
				const action = slot.querySelector("button");
				if (!action) continue;
				const rect = action.getBoundingClientRect();
				action.tabIndex = rect.width > 0 && rect.height > 0 && rect.top >= viewport.top && rect.bottom <= viewport.bottom && rect.left >= viewport.left && rect.right <= viewport.right ? 0 : -1;
			}
		}
		wakeTools() {
			this.rootEl.classList.remove("is-reading");
			clearTimeout(this.hideTimer);
			if (!this.store.getIsImmersive() || this.store.getStatus() !== "complete" || this.store.getIsSettingsOpen()) return;
			this.hideTimer = setTimeout(() => {
				if (this.rootEl.querySelector(".vcv-strip :active") || this.keyboardFocus && this.shadowRoot.activeElement?.matches("button, input, select, textarea")) return;
				if (this.shadowRoot.activeElement && this.strip.contains(this.shadowRoot.activeElement)) this.focusScroller();
				if (this.store.getIsMobileMenuOpen()) this.store.setMobileMenuOpen(false);
				this.rootEl.classList.add("is-reading");
			}, this.store.getEffectiveUIMode() === "mobile" ? 3500 : 1800);
		}
		pageImage(index) {
			return this.pageRefs[index]?.imgEl;
		}
		setResume(middle) {
			if (middle === null) this.restoreFocusBeforeRemoval(this.resumeButton);
			this.resumeButton.hidden = middle === null;
			if (middle === null) return;
			this.resumeButton.textContent = Math.floor(middle) + 1 + "쪽부터 이어 읽기";
			this.resumeButton.onclick = () => {
				this.setResume(null);
				this.handlers.onJump?.(middle);
			};
		}
		setSaved(saved) {
			this.saveButton.setAttribute("aria-pressed", String(saved));
			this.saveButton.textContent = saved ? "책장에서 빼기" : "책장에 담기";
			this.saveButton.title = this.saveButton.textContent;
			if (!saved) this.setResume(null);
		}
		setProvisional(value) {
			if (this.provisional === value) return;
			this.provisional = value;
			this.updatePosition();
		}
		updatePosition() {
			const total = this.store.getPages().length;
			if (!total) return;
			const page = Math.min(total, Math.floor(this.store.getScrollMiddle()) + 1);
			if (this.progress.max !== String(total)) this.progress.max = String(total);
			if (this.progress.value !== String(page)) this.progress.value = String(page);
			this.updatePositionLabel();
			if (page > 1 && !this.resumeButton.hidden) this.setResume(null);
		}
		updatePositionLabel() {
			const total = this.provisional === "unknown" ? "?" : this.progress.max + (this.provisional ? " 예상" : "");
			const label = this.progress.value + " / " + total;
			if (this.pageLabel.textContent === label) return;
			this.pageLabel.textContent = label;
			this.progress.setAttribute("aria-valuetext", label);
		}
		ensureMounted() {
			if (!this.hostEl.isConnected && document.body) document.body.append(this.hostEl);
			if (this.store.getViewerMode() === "window" && !this.bodyLockStyleEl.isConnected) document.head.append(this.bodyLockStyleEl);
		}
		focusScroller() {
			if (this.store.getIsImmersive()) this.scrollerEl.focus({ preventScroll: true });
		}
		restoreFocusBeforeRemoval(container) {
			if (container?.contains(this.shadowRoot.activeElement)) this.focusScroller();
		}
		bindStoreSubscriptions() {
			this.store.subscribe("mode", () => this.syncModeVisuals());
			this.store.subscribe("status", () => this.syncStatusVisuals());
			this.store.subscribe("preferences", (changedKey) => {
				const savedMiddle = this.store.getScrollMiddle();
				this.syncPreferencesVisuals();
				if (!changedKey || changedKey === "uiMode" || changedKey === "pageDirection" || String(changedKey).includes("Zoom") || changedKey === "singlePageCount" || changedKey === "forceSinglePage" || changedKey === "webtoonMode" || changedKey === "webtoonWidth") {
					this.updateAllPageLayouts();
					cancelAnimationFrame(this.layoutFrame);
					this.layoutFrame = requestAnimationFrame(() => {
						if (this.store.getIsImmersive()) restoreScrollerToMiddle(this.scrollerEl, savedMiddle);
					});
				}
			});
			this.store.subscribe("pages", () => this.reconcilePages());
			this.store.subscribe("page-item", (idx) => {
				if (typeof idx === "number") {
					this.applyPageLayoutAndStatus(idx);
					this.checkPresentation();
				}
			});
			this.store.subscribe("series", () => this.syncSeriesButtons());
			this.store.subscribe("overlay", () => {
				this.syncOverlayVisuals();
				this.wakeTools();
			});
		}
		setupScrollAndResizeTracking() {
			this.scrollerEl.addEventListener("scroll", () => {
				if (!this.store.getIsImmersive()) return;
				const now = Date.now();
				if (now - this.lastScrollSyncAt >= 100) {
					this.lastScrollSyncAt = now;
					this.recordAndSyncScroll();
				}
				if (this.scrollSyncTimer) clearTimeout(this.scrollSyncTimer);
				this.scrollSyncTimer = setTimeout(() => {
					this.lastScrollSyncAt = Date.now();
					this.recordAndSyncScroll();
					this.scrollSyncTimer = null;
				}, 120);
			}, { passive: true });
			if (typeof IntersectionObserver !== "undefined") this.visibilityObserver = new IntersectionObserver((entries) => {
				for (const entry of entries) {
					const slot = entry.target;
					if (entry.isIntersecting && slot.parentElement === this.pagesEl) this.visibleSlots.add(slot);
					else {
						this.visibleSlots.delete(slot);
						const action = slot.querySelector("button");
						if (action) action.tabIndex = -1;
					}
				}
				this.reportVisible();
				this.checkPresentation();
			}, { root: this.scrollerEl });
			if (typeof ResizeObserver !== "undefined") {
				this.resizeObserver = new ResizeObserver(() => {
					if (!this.store.getIsImmersive()) return;
					const rect = this.scrollerEl.getBoundingClientRect();
					if (rect.width > 0 && rect.height > 0) {
						if (this.store.setViewportSize(rect.width, rect.height)) {
							const savedMiddle = this.store.getScrollMiddle();
							this.updateAllPageLayouts();
							restoreScrollerToMiddle(this.scrollerEl, savedMiddle);
						}
					}
				});
				this.resizeObserver.observe(this.scrollerEl);
			}
		}
		reportVisible() {
			this.handlers.onVisible?.(Array.from(this.visibleSlots, (el) => Number(el.dataset.index)));
		}
		recordAndSyncScroll() {
			const middle = getCurrentMiddleFromScroller(this.scrollerEl, this.store.getScrollMiddle());
			if (middle === null) return;
			this.store.setScrollMiddle(middle);
			this.updatePosition();
			this.checkPresentation();
			this.handlers.onScrollMiddleChange?.(middle);
		}
		syncAllVisuals() {
			this.syncModeVisuals();
			this.syncPreferencesVisuals();
			this.syncStatusVisuals();
			this.syncSeriesButtons();
			this.syncOverlayVisuals();
		}
		syncModeVisuals() {
			this.ensureMounted();
			const isImmersive = this.store.getIsImmersive();
			const mode = this.store.getViewerMode();
			this.hostEl.classList.toggle("is-active", isImmersive);
			if (mode === "window") {
				if (!this.bodyLockStyleEl.isConnected) document.head.appendChild(this.bodyLockStyleEl);
			} else this.bodyLockStyleEl.remove();
			if (isImmersive) requestAnimationFrame(() => {
				const rect = this.scrollerEl.getBoundingClientRect();
				if (rect.width > 0 && rect.height > 0) {
					this.store.setViewportSize(rect.width, rect.height);
					this.updateAllPageLayouts();
				}
			});
		}
		syncPreferencesVisuals() {
			const prefs = this.store.getPreferences();
			const uiMode = this.store.getEffectiveUIMode();
			this.modeButton.textContent = prefs.webtoonMode ? "웹툰" : "만화";
			this.modeButton.title = prefs.webtoonMode ? "만화 모드로 전환" : "웹툰 모드로 전환";
			this.modeButton.setAttribute("aria-label", this.modeButton.title);
			this.rootEl.style.backgroundColor = prefs.backgroundColor;
			this.scrollerEl.classList.toggle("is-webtoon-mode", prefs.webtoonMode);
			this.scrollerEl.classList.toggle("is-page-mode", !prefs.webtoonMode);
			this.pagesEl.classList.toggle("is-webtoon", prefs.webtoonMode);
			this.pagesEl.classList.toggle("is-ltr", prefs.pageDirection === "leftToRight" || prefs.webtoonMode);
			if (prefs.webtoonMode) {
				const widthCss = computeWebtoonContainerWidthCss(prefs.webtoonWidth, uiMode);
				this.pagesEl.style.setProperty("--webtoon-width", widthCss);
			} else this.pagesEl.style.removeProperty("--webtoon-width");
			this.syncOverlayVisuals();
			this.syncSeriesButtons();
		}
		syncStatusVisuals() {
			const status = this.store.getStatus();
			const customMsg = this.store.getStatusMessage();
			const strings = getTranslation();
			if (status === "loading") {
				this.centerStatusEl.style.display = "block";
				this.centerStatusEl.textContent = customMsg || strings.loading;
			} else if (status === "error") {
				this.centerStatusEl.style.display = "block";
				this.centerStatusEl.textContent = customMsg || strings.failedToLoadImage;
			} else this.centerStatusEl.style.display = "none";
			this.syncOverlayVisuals();
			this.wakeTools();
		}
		syncOverlayVisuals() {
			const uiMode = this.store.getEffectiveUIMode();
			const status = this.store.getStatus();
			const prefs = this.store.getPreferences();
			const isMobileMenuOpen = this.store.getIsMobileMenuOpen();
			const forceSinglePage = this.store.getEffectiveForceSinglePage();
			const ready = status === "complete";
			const usable = ready || status === "rendering";
			this.modeButton.hidden = !usable;
			this.original.hidden = ready;
			this.strip.hidden = ready && uiMode === "mobile" && !isMobileMenuOpen;
			this.strip.classList.toggle("is-mobile", uiMode === "mobile");
			this.strip.classList.toggle("waiting", !ready);
			this.progress.hidden = this.pageLabel.hidden = !usable;
			this.saveButton.hidden = !ready;
			if (!usable) this.resumeButton.hidden = true;
			if (uiMode === "desktop") {
				this.pcControlsEl.style.display = status === "complete" ? "flex" : "none";
				this.pcFullscreenBtn.style.display = "flex";
				this.mobileBarEl.style.display = "none";
				this.mobileBarEl.classList.remove("is-open");
			} else {
				this.pcControlsEl.style.display = "none";
				this.pcFullscreenBtn.style.display = "none";
				this.mobileBarEl.style.display = "flex";
				this.mobileBarEl.classList.toggle("is-open", isMobileMenuOpen);
				if (prefs.webtoonMode) {
					this.mobileModeBtn.textContent = "자동";
					this.mobileModeBtn.setAttribute("aria-label", "자동스크롤");
					this.mobileModeBtn.setAttribute("aria-pressed", String(prefs.webtoonAutoScroll));
					this.mobileModeBtn.classList.toggle("is-active", prefs.webtoonAutoScroll);
				} else {
					this.mobileModeBtn.textContent = forceSinglePage ? "1P" : "2P";
					this.mobileModeBtn.setAttribute("aria-label", forceSinglePage ? "두 쪽 보기" : "한 쪽 보기");
					this.mobileModeBtn.removeAttribute("aria-pressed");
					this.mobileModeBtn.classList.toggle("is-active", forceSinglePage);
				}
			}
			this.syncSeriesButtons();
		}
		syncSeriesButtons() {
			const nav = this.store.getSeriesNav();
			const uiMode = this.store.getEffectiveUIMode();
			const isMobileMenuOpen = this.store.getIsMobileMenuOpen();
			const visibleForMode = uiMode === "desktop" || uiMode === "mobile" && isMobileMenuOpen;
			this.leftSeriesBtn.className = `vcv-side-btn is-left ${uiMode === "mobile" ? "is-mobile" : "is-desktop"}`;
			this.rightSeriesBtn.className = `vcv-side-btn is-right ${uiMode === "mobile" ? "is-mobile" : "is-desktop"}`;
			this.leftSeriesBtn.style.display = visibleForMode && nav.onPrevious ? "flex" : "none";
			this.rightSeriesBtn.style.display = visibleForMode && nav.onNext ? "flex" : "none";
			this.leftSeriesBtn.disabled = !nav.hasPrevious;
			this.rightSeriesBtn.disabled = !nav.hasNext;
		}
		reconcilePages() {
			const pages = this.store.getPages();
			const old = new Map(this.pageRefs.map((ref) => [ref.key, ref]));
			if (!pages.length) {
				this.presented = false;
				this.toast.reset();
				this.setResume(null);
				cancelAnimationFrame(this.presentationFrame);
				cancelAnimationFrame(this.layoutFrame);
				this.presentationFrame = 0;
				if (this.scrollSyncTimer) clearTimeout(this.scrollSyncTimer);
				this.visibilityObserver?.disconnect();
				this.visibleSlots.clear();
				this.restoreFocusBeforeRemoval(this.pagesEl);
				this.pagesEl.replaceChildren();
				this.pageRefs = [];
				return;
			}
			if (!pages.some((page) => page.status === "complete")) this.presented = false;
			this.updatePosition();
			this.pageRefs = pages.map((page) => {
				const prior = old.get(page.key);
				if (prior && (prior.source === page.url || !prior.source)) {
					prior.source = page.url;
					old.delete(page.key);
					return prior;
				}
				const slotEl = document.createElement("div");
				slotEl.className = "vcv-page";
				const imgEl = document.createElement("img");
				imgEl.draggable = false;
				imgEl.decoding = "async";
				imgEl.className = "is-hidden";
				slotEl.append(imgEl);
				return {
					key: page.key,
					source: page.url,
					slotEl,
					imgEl,
					spinnerEl: null,
					errorEl: null
				};
			});
			for (const ref of old.values()) {
				this.visibilityObserver?.unobserve(ref.slotEl);
				this.visibleSlots.delete(ref.slotEl);
				this.restoreFocusBeforeRemoval(ref.slotEl);
				ref.slotEl.remove();
			}
			for (const [index, ref] of this.pageRefs.entries()) {
				ref.imgEl.alt = "page " + (index + 1);
				ref.slotEl.dataset.index = String(index);
				const current = this.pagesEl.children[index] ?? null;
				if (current !== ref.slotEl) {
					this.pagesEl.insertBefore(ref.slotEl, current);
					this.visibilityObserver?.observe(ref.slotEl);
				}
				this.applyPageLayoutAndStatus(index);
			}
			this.checkPresentation();
		}
		checkPresentation() {
			if (this.presented || this.presentationFrame || !this.store.getIsImmersive()) return;
			this.presentationFrame = requestAnimationFrame(() => {
				this.presentationFrame = 0;
				if (document.hidden || !this.hostEl.isConnected || !this.store.getIsImmersive()) return;
				for (const page of this.store.getPages()) {
					if (page.status !== "complete") continue;
					const img = this.pageImage(page.index);
					if (!img?.naturalWidth || !img.isConnected) continue;
					const rect = img.getBoundingClientRect();
					if (rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth) {
						this.presented = this.handlers.onPresented?.(page.index) ?? true;
						return;
					}
				}
			});
		}
		updateAllPageLayouts() {
			const pages = this.store.getPages();
			for (let i = 0; i < pages.length; i++) this.applyPageLayoutAndStatus(i);
		}
		applyPageLayoutAndStatus(index) {
			const ref = this.pageRefs[index];
			const page = this.store.getPages()[index];
			if (!ref || !page) return;
			const prefs = this.store.getPreferences();
			const forceSinglePage = this.store.getEffectiveForceSinglePage();
			const { width: vw, height: vh } = this.store.getViewportSize();
			const layout = computePageLayout({
				page,
				prefs,
				forceSinglePage,
				viewportWidth: vw,
				viewportHeight: vh
			});
			ref.slotEl.classList.toggle("is-webtoon", prefs.webtoonMode);
			ref.slotEl.classList.toggle("is-full-width", layout.fullWidth);
			const isPair = !prefs.webtoonMode && !layout.fullWidth;
			const left = (index - prefs.singlePageCount) % 2 === (prefs.pageDirection === "leftToRight" ? 0 : 1);
			ref.slotEl.classList.toggle("is-pair-left", isPair && left);
			ref.slotEl.classList.toggle("is-pair-right", isPair && !left);
			ref.slotEl.style.height = layout.heightCss;
			ref.slotEl.style.minHeight = layout.minHeightCss;
			ref.slotEl.style.aspectRatio = layout.aspectRatioCss;
			ref.imgEl.classList.toggle("is-original", layout.shouldBeOriginalSize && !prefs.webtoonMode);
			if (page.status === "complete") {
				this.restoreFocusBeforeRemoval(ref.spinnerEl ?? ref.errorEl);
				ref.spinnerEl?.remove();
				ref.spinnerEl = null;
				ref.errorEl?.remove();
				ref.errorEl = null;
				ref.imgEl.classList.remove("is-hidden");
			} else if (page.status === "error") {
				this.restoreFocusBeforeRemoval(ref.spinnerEl);
				ref.spinnerEl?.remove();
				ref.spinnerEl = null;
				ref.imgEl.classList.add("is-hidden");
				if (!ref.errorEl) {
					ref.errorEl = this.createErrorCardEl(page);
					ref.slotEl.appendChild(ref.errorEl);
				}
			} else {
				this.restoreFocusBeforeRemoval(ref.errorEl);
				ref.errorEl?.remove();
				ref.errorEl = null;
				ref.imgEl.classList.add("is-hidden");
				if (!ref.spinnerEl || ref.spinnerEl.classList.contains("is-pending") !== !page.url) {
					this.restoreFocusBeforeRemoval(ref.spinnerEl);
					ref.spinnerEl?.remove();
					ref.spinnerEl = this.createSpinnerEl();
					if (!page.url) {
						ref.spinnerEl.classList.add("is-pending");
						ref.spinnerEl.textContent = "원본에서 이 쪽을 준비 중이에요";
						const exit = document.createElement("button");
						exit.tabIndex = -1;
						exit.textContent = "원본에서 확인";
						exit.onclick = (e) => {
							e.stopPropagation();
							this.handlers.onExitImmersive();
						};
						ref.spinnerEl.append(exit);
					}
					ref.slotEl.prepend(ref.spinnerEl);
				}
			}
		}
		createSpinnerEl() {
			const el = document.createElement("div");
			el.className = "vcv-spinner";
			el.innerHTML = "<span></span><span></span><span></span>";
			return el;
		}
		createErrorCardEl(page) {
			const strings = getTranslation();
			const card = document.createElement("div");
			card.className = "vcv-error-card";
			const iconWrap = document.createElement("div");
			iconWrap.innerHTML = SVG_ERROR_CIRCLE;
			const msg = document.createElement("div");
			msg.textContent = strings.failedToLoadImage;
			const action = document.createElement("button");
			action.tabIndex = -1;
			action.textContent = page.retryCount >= 3 ? "원본에서 확인" : "다시 시도";
			card.append(iconWrap, msg, action);
			card.addEventListener("click", (e) => {
				e.stopPropagation();
				if (page.retryCount >= 3) this.handlers.onExitImmersive();
				else this.handlers.onRetryPage(page.index);
			});
			return card;
		}
		dispose() {
			cancelAnimationFrame(this.presentationFrame);
			cancelAnimationFrame(this.layoutFrame);
			clearTimeout(this.hideTimer);
			this.toast.reset();
			this.visibilityObserver?.disconnect();
			this.resizeObserver?.disconnect();
			if (this.scrollSyncTimer) clearTimeout(this.scrollSyncTimer);
			this.bodyLockStyleEl.remove();
			this.hostEl.remove();
		}
	};
	function isControl(path) {
		return path.some((node) => node instanceof HTMLElement && (node.isContentEditable || node.matches("a,button,[role=\"button\"],input,textarea,select")));
	}
	var ViewerInputController = class {
		store;
		actions;
		getDom;
		getWebtoonEngine;
		wheelAccumulator = 0;
		lastWheelTime = 0;
		pointer;
		suppressClickUntil = 0;
		gestures;
		lastVolumeTime = 0;
		lastVolumeCode = null;
		domAttached = false;
		constructor(store, actions, getDom, getWebtoonEngine) {
			this.store = store;
			this.actions = actions;
			this.getDom = getDom;
			this.getWebtoonEngine = getWebtoonEngine;
			window.addEventListener("keydown", this.handleWindowKeyDown, { capture: true });
			window.addEventListener("keyup", this.handleWindowKeyUp, { capture: true });
		}
		attachDom(dom) {
			if (this.domAttached) return;
			this.domAttached = true;
			this.gestures = new AbortController();
			const options = {
				signal: this.gestures.signal,
				passive: true
			};
			const scroller = dom.scrollerEl;
			const cancel = () => {
				if (this.pointer) this.suppressClickUntil = performance.now() + 360;
				this.pointer = void 0;
				dom.pagesEl.style.removeProperty("translate");
			};
			scroller.addEventListener("pointerdown", (e) => {
				if (e.pointerType === "mouse" || this.store.getPreferences().webtoonMode) return;
				if (!e.isPrimary || this.pointer || (window.visualViewport?.scale ?? 1) > 1.01) return cancel();
				this.suppressClickUntil = 0;
				this.pointer = {
					id: e.pointerId,
					x: e.clientX,
					y: e.clientY,
					start: e.timeStamp,
					horizontal: false
				};
			}, options);
			scroller.addEventListener("pointermove", (e) => {
				const start = this.pointer;
				if (!start || e.pointerId !== start.id) return;
				const dx = e.clientX - start.x;
				const dy = e.clientY - start.y;
				if (!start.horizontal) {
					if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
					if (Math.abs(dx) < 1.3 * Math.abs(dy)) return cancel();
					start.horizontal = true;
					if (e.isTrusted && !(e.target instanceof Element && e.target.hasPointerCapture(e.pointerId))) scroller.setPointerCapture?.(e.pointerId);
				}
				dom.pagesEl.style.translate = Math.sign(dx) * Math.min(Math.abs(dx) * .65, 92) + "px 0";
			}, options);
			scroller.addEventListener("pointerup", (e) => {
				const start = this.pointer;
				if (!start || start.id !== e.pointerId) return;
				if (!start.horizontal) {
					this.pointer = void 0;
					return;
				}
				const dx = e.clientX - start.x;
				const speed = Math.abs(dx) / Math.max(1, e.timeStamp - start.start);
				cancel();
				if (Math.abs(dx) < Math.min(80, scroller.clientWidth * .15) && !(Math.abs(dx) >= 22 && speed >= .45)) return;
				this.turn(scroller, dx < 0);
			}, options);
			scroller.addEventListener("pointercancel", cancel, options);
			scroller.addEventListener("lostpointercapture", (event) => {
				if (event.target === scroller && event.pointerId === this.pointer?.id) cancel();
			}, options);
			window.addEventListener("blur", cancel, options);
			dom.scrollerEl.addEventListener("wheel", this.handleScrollerWheel, {
				passive: false,
				capture: true
			});
			dom.scrollerEl.addEventListener("mousedown", this.handleScrollerMouseDown);
			dom.scrollerEl.addEventListener("click", this.handleScrollerClick);
		}
		turn(scroller, right) {
			if (right === (this.store.getPreferences().pageDirection === "leftToRight")) goToNextArea(scroller);
			else goToPreviousArea(scroller);
		}
		dispose() {
			this.gestures?.abort();
			window.removeEventListener("keydown", this.handleWindowKeyDown, { capture: true });
			window.removeEventListener("keyup", this.handleWindowKeyUp, { capture: true });
			const dom = this.getDom();
			if (dom && this.domAttached) {
				dom.scrollerEl.removeEventListener("wheel", this.handleScrollerWheel, { capture: true });
				dom.scrollerEl.removeEventListener("mousedown", this.handleScrollerMouseDown);
				dom.scrollerEl.removeEventListener("click", this.handleScrollerClick);
				this.domAttached = false;
			}
		}
		handleWindowKeyDown = (event) => {
			const dom = this.getDom();
			if (dom?.settingsModal.isListeningForKey() || document.getElementById("toki-overlay-host")?.shadowRoot?.querySelector("dialog[open]")) return;
			const path = event.composedPath();
			if (dom && this.store.getIsImmersive() && path.includes(dom.rootEl)) {
				event.stopImmediatePropagation();
				if (event.code === "Tab" || path[0] !== dom.scrollerEl) dom.prepareKeyboardInput(event.code);
			}
			if (event.code === "Escape" && this.store.getIsSettingsOpen()) {
				event.preventDefault();
				event.stopPropagation();
				event.stopImmediatePropagation();
				dom?.settingsModal.close();
				return;
			}
			if (event.isComposing || event.defaultPrevented || this.store.getIsSettingsOpen()) return;
			if (event.code === "Escape" && this.store.getIsImmersive()) {
				event.preventDefault();
				event.stopImmediatePropagation();
				this.actions.onToggleImmersive();
				return;
			}
			if (event.ctrlKey || event.altKey || event.metaKey || isControl(path)) return;
			if (this.store.getIsImmersive() && (event.code === "VolumeUp" || event.code === "VolumeDown")) {
				this.handleVolumeKey(event);
				return;
			}
			if (!this.store.getIsImmersive() && !isComicEpisodePath(location.pathname)) return;
			const globalAction = this.store.getGlobalKeyMap().get(event.code);
			if (globalAction) {
				if (globalAction === "toggleViewer") {
					if (event.shiftKey) this.actions.onToggleFullscreenPref();
					else this.actions.onToggleImmersive();
					event.preventDefault();
					event.stopPropagation();
					event.stopImmediatePropagation();
					return;
				}
				if (!event.shiftKey && this.executeAction(globalAction, event)) {
					event.preventDefault();
					event.stopPropagation();
					event.stopImmediatePropagation();
					return;
				}
			}
			if (!this.store.getIsImmersive() || event.shiftKey) return;
			const elementAction = this.store.getElementKeyMap().get(event.code);
			if (elementAction && this.executeAction(elementAction, event)) {
				event.preventDefault();
				event.stopPropagation();
				event.stopImmediatePropagation();
			}
		};
		handleWindowKeyUp = (event) => {
			if (!this.store.getIsImmersive()) return;
			const dom = this.getDom();
			if (dom && event.composedPath().includes(dom.rootEl)) event.stopImmediatePropagation();
			if (!this.store.getPreferences().webtoonMode) return;
			const bindings = this.store.getKeyBindings();
			if (bindings.nextPage.includes(event.code)) this.getWebtoonEngine()?.setKeyHold("next", false, false);
			else if (bindings.previousPage.includes(event.code)) this.getWebtoonEngine()?.setKeyHold("prev", false, false);
		};
		handleVolumeKey(event) {
			const isUp = event.code === "VolumeUp";
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			const now = Date.now();
			if (this.lastVolumeCode === event.code && now - this.lastVolumeTime < 300) {
				this.lastVolumeTime = 0;
				this.lastVolumeCode = null;
				this.actions.onNavigateSeries(isUp ? "이전화" : "다음화");
				return;
			}
			this.lastVolumeTime = now;
			this.lastVolumeCode = event.code;
			if (this.store.getPreferences().webtoonMode) this.getWebtoonEngine()?.nudgeScroll(isUp ? "prev" : "next");
			else {
				const dom = this.getDom();
				if (dom) {
					if (isUp) goToPreviousArea(dom.scrollerEl);
					else goToNextArea(dom.scrollerEl);
				}
			}
		}
		executeAction(action, event) {
			const dom = this.getDom();
			const prefs = this.store.getPreferences();
			switch (action) {
				case "nextPage":
					if (prefs.webtoonMode) this.getWebtoonEngine()?.setKeyHold("next", true, Boolean(event?.repeat));
					else if (dom) goToNextArea(dom.scrollerEl);
					return true;
				case "previousPage":
					if (prefs.webtoonMode) this.getWebtoonEngine()?.setKeyHold("prev", true, Boolean(event?.repeat));
					else if (dom) goToPreviousArea(dom.scrollerEl);
					return true;
				case "previousSeries":
					this.actions.onNavigateSeries("이전화");
					return true;
				case "nextSeries":
					this.actions.onNavigateSeries("다음화");
					return true;
				case "download":
					this.actions.onDownload();
					return true;
				case "refresh":
					this.actions.onRetryFailed();
					return true;
				case "decreaseSinglePageCount":
					this.store.setPreference("forceSinglePage", false);
					this.store.setPreference("singlePageCount", Math.max(0, prefs.singlePageCount - 1));
					return true;
				case "increaseSinglePageCount":
					this.store.setPreference("forceSinglePage", false);
					this.store.setPreference("singlePageCount", prefs.singlePageCount + 1);
					return true;
				case "anchorSinglePageCount": {
					if (!dom) return false;
					const aboveIdx = getAbovePageIndex(dom.scrollerEl);
					if (aboveIdx !== void 0) {
						this.store.setPreference("forceSinglePage", false);
						this.store.setPreference("singlePageCount", aboveIdx);
					}
					return true;
				}
				case "speedUp": {
					const next = Math.min(5, prefs.webtoonScrollSpeed + .25);
					this.store.setPreference("webtoonScrollSpeed", next);
					dom?.toast.show(`자동스크롤 ${next.toFixed(2)}x`, "info", 550);
					return true;
				}
				case "speedDown": {
					const next = Math.max(.25, prefs.webtoonScrollSpeed - .25);
					this.store.setPreference("webtoonScrollSpeed", next);
					dom?.toast.show(`자동스크롤 ${next.toFixed(2)}x`, "info", 550);
					return true;
				}
				case "toggleAutoScroll": {
					const next = !prefs.webtoonAutoScroll;
					this.store.setPreference("webtoonAutoScroll", next);
					dom?.toast.show(next ? "자동스크롤 켬" : "자동스크롤 끔", "info", 550);
					return true;
				}
				case "increaseWidth": {
					const next = Math.min(200, prefs.webtoonWidth + 10);
					this.store.setPreference("webtoonWidth", next);
					dom?.toast.show(`너비: ${next}%`, "info", 550);
					return true;
				}
				case "decreaseWidth": {
					const next = Math.max(30, prefs.webtoonWidth - 10);
					this.store.setPreference("webtoonWidth", next);
					dom?.toast.show(`너비: ${next}%`, "info", 550);
					return true;
				}
				case "toggleViewer":
					this.actions.onToggleImmersive();
					return true;
			}
		}
		handleScrollerWheel = (event) => {
			if (this.store.getPreferences().webtoonMode || event.ctrlKey) return;
			const dom = this.getDom();
			if (!dom) return;
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			const now = Date.now();
			if (now - this.lastWheelTime > 150) this.wheelAccumulator = 0;
			this.lastWheelTime = now;
			let delta = event.deltaY;
			if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) delta *= 33.33;
			else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) delta *= 100;
			this.wheelAccumulator += delta;
			let pagesToMove = 0;
			while (this.wheelAccumulator >= 60) {
				pagesToMove++;
				this.wheelAccumulator -= 100;
			}
			while (this.wheelAccumulator <= -60) {
				pagesToMove--;
				this.wheelAccumulator += 100;
			}
			if (pagesToMove > 0) for (let i = 0; i < pagesToMove; i++) goToNextArea(dom.scrollerEl);
			else if (pagesToMove < 0) for (let i = 0; i < -pagesToMove; i++) goToPreviousArea(dom.scrollerEl);
		};
		handleScrollerMouseDown = (event) => {
			if (event.detail >= 2) event.preventDefault();
			if (event.buttons === 3) {
				event.preventDefault();
				this.actions.onToggleImmersive();
			}
		};
		handleScrollerClick = (event) => {
			const dom = this.getDom();
			if (!dom) return;
			const prefs = this.store.getPreferences();
			const uiMode = this.store.getEffectiveUIMode();
			const scroller = dom.scrollerEl;
			if (performance.now() < this.suppressClickUntil || (window.visualViewport?.scale ?? 1) > 1.01) return;
			if (uiMode === "mobile" || "pointerType" in event && event.pointerType === "touch") {
				const width = scroller.clientWidth || window.innerWidth || 1;
				const xRatio = event.clientX / width;
				const isCenterZone = xRatio >= .32 && xRatio <= .68;
				if (prefs.webtoonMode && !isCenterZone) return;
				event.preventDefault();
				event.stopPropagation();
				if (isCenterZone && uiMode === "mobile") this.store.toggleMobileMenu();
				else if (!prefs.webtoonMode && !isCenterZone) this.turn(scroller, xRatio > .5);
				return;
			}
			if (prefs.webtoonMode || event.button !== 0) return;
			const height = scroller.clientHeight || window.innerHeight;
			if (!height) return;
			event.preventDefault();
			if (event.clientY < height / 2) goToPreviousArea(scroller);
			else goToNextArea(scroller);
		};
	};
	function provisional(chapter) {
		const range = chapter?.range;
		return range?.spread === "unknown" ? "unknown" : !!range && !range.final;
	}
	var Reader = class {
		library;
		store;
		dom = null;
		imageQueue = null;
		webtoonEngine = null;
		downloader = new ChapterDownloader();
		inputController;
		episode;
		chapter = null;
		waitTimer;
		saveTimer;
		restoreFrame = 0;
		requestedPage = "";
		turn;
		visible = [];
		downloadGeneration = 0;
		pendingMiddle = 0;
		issue = "";
		constructor(ep, library) {
			this.library = library;
			this.episode = ep;
			this.store = new ViewerStore(ep.category, this.defaults());
			this.inputController = new ViewerInputController(this.store, {
				onToggleImmersive: () => void this.toggleImmersive(),
				onToggleFullscreenPref: () => this.toggleFullscreenPreference(),
				onDownload: () => void this.downloadCurrentChapter(),
				onRetryFailed: () => this.retryFailedPages(),
				onNavigateSeries: (dir) => this.navigateSeries(dir)
			}, () => this.dom, () => this.webtoonEngine);
			this.store.subscribe("preferences", (key) => {
				if (key === "isFullscreenPreferred" && this.store.getIsImmersive()) this.applyFullscreenState(this.store.getPreferences().isFullscreenPreferred);
			});
			document.addEventListener("fullscreenchange", this.onFullscreenChange);
			window.addEventListener("pagehide", this.flushOnHide);
			if (immersiveSession.get()) this.openImmersive();
		}
		flushOnHide = () => this.flushPosition();
		onFullscreenChange = () => {
			if (!this.dom) return;
			const active = document.fullscreenElement === this.dom.hostEl;
			if (this.store.getIsFullscreen() && !active && this.store.getPreferences().isFullscreenPreferred) this.closeImmersive();
			else this.store.setModeFlags({ isFullscreen: active });
		};
		dispose() {
			this.leave();
			this.inputController.dispose();
			this.webtoonEngine?.dispose();
			this.dom?.dispose();
			document.removeEventListener("fullscreenchange", this.onFullscreenChange);
			window.removeEventListener("pagehide", this.flushOnHide);
		}
		isOpen() {
			return this.store.getIsImmersive();
		}
		ensureMounted() {
			if (!this.dom || !this.isOpen()) return;
			if (!this.dom.hostEl.isConnected) readerDiagnostics.mark("remount");
			this.dom.ensureMounted();
			this.dom.checkPresentation();
		}
		defaults() {
			const webtoonMode = this.episode.category === "webtoon";
			return {
				webtoonMode,
				pageDirection: webtoonMode ? "leftToRight" : "rightToLeft"
			};
		}
		leave() {
			this.flushPosition();
			this.closeImmersive(false);
			this.downloader.cancel();
			this.chapter = null;
			this.store.disposeWatchers();
		}
		begin(ep) {
			this.flushPosition();
			this.downloader.cancel();
			this.imageQueue?.cancel();
			cancelAnimationFrame(this.restoreFrame);
			this.episode = ep;
			this.requestedPage = "";
			this.clearTurn();
			this.visible = [];
			this.chapter = null;
			this.issue = "";
			this.store.setPreset(ep.category, this.defaults());
			this.store.setScrollMiddle(0);
			this.pendingMiddle = 0;
			this.store.setPages([]);
			this.store.setSeriesNav({
				hasNext: false,
				hasPrevious: false
			});
			if (this.store.getIsImmersive()) this.waitForContent();
		}
		receive(chapter, issue = "") {
			const previous = this.chapter;
			this.issue = issue;
			const hasPrevious = !!chapterButton(this.episode, "이전화");
			const hasNext = !!chapterButton(this.episode, "다음화");
			const nav = this.store.getSeriesNav();
			if (nav.hasNext !== hasNext || nav.hasPrevious !== hasPrevious) this.store.setSeriesNav({
				hasPrevious,
				hasNext,
				onPrevious: () => this.navigateSeries("이전화"),
				onNext: () => this.navigateSeries("다음화")
			});
			if (!chapter) {
				this.clearTurn();
				this.visible = [];
				this.requestedPage = "";
				if (this.chapter) {
					this.pendingMiddle = this.store.getScrollMiddle();
					cancelAnimationFrame(this.restoreFrame);
					this.imageQueue?.cancel();
					this.store.setPages([]);
					this.chapter = null;
					if (this.isOpen() && !issue) this.waitForContent();
				}
				if (issue && this.store.getIsImmersive()) {
					clearTimeout(this.waitTimer);
					this.store.setStatus("error", issue);
				}
				return;
			}
			this.chapter = chapter;
			readerDiagnostics.sources(chapter.urls);
			this.dom?.setProvisional(provisional(chapter));
			if (!this.isOpen()) return;
			if (!(previous && previous.slots.length === chapter.slots.length && previous.slots.every((p, i) => {
				const q = chapter.slots[i];
				if (p.key !== q.key || p.url !== q.url) return false;
				return this.store.getPages()[i]?.status === "complete" || p.width === q.width && p.height === q.height;
			}) && this.store.getPages().length)) this.display(previous);
			const turn = this.turn;
			const spread = chapter.range?.spread;
			if (!turn) return;
			if (!spread || spread === "unknown" || chapter.root !== previous?.root || !sameSpreadLayout(spread, turn.from)) this.clearTurn();
			else if (spread.group !== turn.from.group) {
				this.clearTurn();
				if (spread.group === turn.next) this.revealPending(this.store.getScrollMiddle());
			}
		}
		waitForContent() {
			clearTimeout(this.waitTimer);
			if (this.issue) return this.store.setStatus("error", this.issue);
			this.store.setStatus("loading", "원본에서 첫 장을 기다리고 있어요");
			this.waitTimer = setTimeout(() => {
				this.store.setStatus("error", "아직 본문이 없어요. 원본을 확인하거나 그대로 기다려 주세요.");
			}, 8e3);
		}
		display(previous) {
			const chapter = this.chapter;
			const dom = this.dom;
			if (!chapter || !dom) return;
			if (restricted()) {
				clearTimeout(this.waitTimer);
				this.imageQueue?.cancel();
				this.store.setPages([]);
				this.store.setStatus("error", "보안 모드에서는 원본에서 읽을 수 있어요.");
				return;
			}
			clearTimeout(this.waitTimer);
			const { urls, slots } = chapter;
			let middle = previous ? this.store.getScrollMiddle() : this.pendingMiddle;
			const readyIndex = urls.findIndex(Boolean);
			const spread = chapter.range?.spread;
			if (!previous && spread && !middle) middle = computeViewerMiddleFromHostWindow(chapter);
			const firstAvailable = !spread && readyIndex > 0 && this.store.getStatus() !== "complete";
			if (middle < 1 && firstAvailable) middle = readyIndex + .5;
			const key = previous?.slots[Math.floor(middle)]?.key;
			const target = key ? slots.findIndex((s) => s.key === key) : -1;
			const position = target >= 0 ? target + middle % 1 : Math.max(0, Math.min(middle, slots.length - .001));
			this.store.setScrollMiddle(position);
			this.store.setPages(slots);
			if (!previous || !this.store.getPages().some((page) => page.status === "complete")) this.store.setStatus("rendering");
			this.syncSaved();
			const prior = spread !== "unknown" && this.library.saved(this.episode) ? checkpoint(this.episode, urls.length, slots) : null;
			dom.setResume(prior !== null && position < 1 ? prior : null);
			this.imageQueue?.configure(this.store.getEffectiveUIMode() === "mobile");
			this.imageQueue?.reconcile(slots, position);
			if (!previous || position !== middle || firstAvailable) this.jump(position);
			if (spread === "unknown" && previous?.range?.spread !== "unknown") this.showSpreadHint();
		}
		showSpreadHint() {
			this.dom?.toast.show("원본에서 1장 세로 보기로 바꾸면 전체를 읽을 수 있어요.", "info", 4e3);
		}
		clearTurn() {
			clearTimeout(this.turn?.timer);
			this.turn = void 0;
		}
		failedTurn() {
			this.clearTurn();
			const chapter = this.chapter;
			if (!this.isOpen() || !chapter?.range?.spread || restricted() || this.episode.pathname !== getNormalizedPath(location.pathname) || readerRoot(this.episode) !== chapter.root) return;
			this.showSpreadHint();
			const focus = Math.floor(this.store.getScrollMiddle());
			if (!chapter.urls[focus] && focus !== chapter.range.first) {
				this.visible = [];
				this.jump(chapter.range.first + .5);
			}
		}
		revealPending(middle, visible = []) {
			const chapter = this.chapter;
			if (!chapter?.range || !this.isOpen() || !chapter.container.isConnected || this.episode.pathname !== getNormalizedPath(location.pathname)) return;
			const spread = chapter.range.spread;
			if (this.turn || spread && this.restoreFrame) return;
			if (spread === "unknown") {
				if (!chapter.urls[Math.floor(middle)]) this.failedTurn();
				return;
			}
			if (spread) visible = this.visible.filter((i) => {
				if (chapter.urls[i]) return false;
				const rect = this.dom?.pageImage(i)?.parentElement?.getBoundingClientRect();
				return rect && rect.height > 0 && rect.bottom > .5 && rect.top < innerHeight - .5;
			});
			const index = pendingPageNear(chapter, middle, visible);
			if (index === void 0) {
				this.requestedPage = "";
				return;
			}
			const token = [
				chapter.range.first,
				chapter.range.last,
				index
			].join("/");
			if (token === this.requestedPage || restricted() || readerRoot(this.episode) !== chapter.root) return;
			this.requestedPage = token;
			if (spread) {
				const next = turnSpread(chapter, index);
				if (next === void 0) return this.failedTurn();
				this.turn = {
					from: spread,
					next,
					timer: setTimeout(() => this.failedTurn(), 1600)
				};
			} else scrollOriginal(chapter, index + .5);
		}
		jump(middle) {
			cancelAnimationFrame(this.restoreFrame);
			this.store.setScrollMiddle(middle);
			this.dom?.updatePosition();
			this.imageQueue?.setFocusIndex(Math.floor(middle));
			this.restoreFrame = requestAnimationFrame(() => {
				this.restoreFrame = 0;
				const dom = this.dom;
				if (!dom || !this.store.getIsImmersive()) return;
				if (middle > 0) restoreScrollerToMiddle(dom.scrollerEl, middle);
				else dom.scrollerEl.scrollTo({
					top: 0,
					left: 0,
					behavior: "instant"
				});
				this.revealPending(middle);
				dom.checkPresentation();
			});
		}
		syncSaved() {
			this.dom?.setSaved(this.library.saved(this.episode));
		}
		flushPosition() {
			clearTimeout(this.saveTimer);
			if (!this.store.getIsImmersive() || !this.chapter || !this.library.saved(this.episode) || this.chapter.range?.spread && !this.chapter.range.final) return;
			const middle = this.store.getScrollMiddle();
			if (middle >= 1 && this.store.getStatus() === "complete" && this.store.getPages()[Math.floor(middle)]?.status === "complete") remember(this.episode, this.chapter.urls.length, middle, this.chapter.slots[Math.floor(middle)]?.key);
		}
		async toggleSaved() {
			const episode = this.episode;
			const message = await this.library.toggle(episode);
			if (!message || episode !== this.episode || !this.isOpen()) return;
			this.syncSaved();
			this.flushPosition();
			this.dom?.toast.show(message, "info", 1400);
		}
		openImmersive() {
			if (this.episode.pathname !== getNormalizedPath(location.pathname)) return;
			if (this.isOpen()) {
				this.ensureMounted();
				return;
			}
			readerDiagnostics.mark("open");
			const dom = this.ensureDomInitialized();
			this.requestedPage = "";
			this.pendingMiddle = this.chapter ? computeViewerMiddleFromHostWindow(this.chapter) : 0;
			dom.setProvisional(provisional(this.chapter));
			this.store.setStatus("idle");
			this.store.setModeFlags({ isImmersive: true });
			if (this.store.getPreferences().isFullscreenPreferred) this.applyFullscreenState(true);
			if (this.chapter) this.display(null);
			else this.waitForContent();
			dom.focusScroller();
		}
		closeImmersive(sync = true) {
			this.clearTurn();
			this.visible = [];
			clearTimeout(this.waitTimer);
			cancelAnimationFrame(this.restoreFrame);
			if (!this.store.getIsImmersive()) return;
			const count = this.store.getPages().length;
			if (this.dom && sync && count) {
				const middle = getCurrentMiddleFromScroller(this.dom.scrollerEl, this.store.getScrollMiddle());
				if (middle !== null) this.store.setScrollMiddle(middle);
				this.flushPosition();
			}
			this.store.setModeFlags({
				isImmersive: false,
				isFullscreen: false
			});
			if (document.fullscreenElement === this.dom?.hostEl) document.exitFullscreen().catch(() => {});
			this.imageQueue?.cancel();
			if (sync && count && this.chapter && this.store.getStatus() === "complete") syncHostWindowToMiddle(this.store.getScrollMiddle(), this.chapter);
			this.store.setPages([]);
			this.store.setStatus("idle");
		}
		toggleImmersive() {
			if (this.store.getIsImmersive()) this.closeImmersive();
			else this.openImmersive();
		}
		toggleFullscreenPreference() {
			this.store.setPreference("isFullscreenPreferred", !this.store.getPreferences().isFullscreenPreferred);
			if (!this.store.getIsImmersive()) this.openImmersive();
		}
		navigateSeries(dir) {
			const button = chapterButton(this.episode, dir);
			if (!button) {
				playBoundaryBounce(dir, this.store.getIsImmersive() ? this.dom?.scrollerEl : readerRoot(this.episode));
				return;
			}
			button.click();
		}
		async downloadCurrentChapter() {
			if (this.dom?.toast.revealDownload()) return;
			if (!this.chapter || restricted() || this.store.getStatus() !== "complete" || this.episode.pathname !== getNormalizedPath(location.pathname) || readerRoot(this.episode) !== this.chapter.root) return;
			if (this.chapter.range && !this.chapter.range.final || this.chapter.urls.some((url) => !url)) {
				this.dom?.toast.show("준비되지 않은 쪽이 있어요.", "warning");
				return;
			}
			const episode = this.episode;
			const generation = ++this.downloadGeneration;
			await this.downloader.downloadAndSave(this.chapter.urls, (progress) => {
				if (generation === this.downloadGeneration && episode === this.episode && this.isOpen()) this.dom?.toast.updateDownloadProgress(progress, () => this.downloader.cancel());
			});
		}
		ensureDomInitialized() {
			if (this.dom) {
				this.dom.ensureMounted();
				return this.dom;
			}
			const dom = new ViewerDom(this.store, {
				onToggleImmersive: () => void this.applyFullscreenState(!this.store.getIsFullscreen()),
				onExitImmersive: () => void this.closeImmersive(),
				onDownload: () => void this.downloadCurrentChapter(),
				onRetryPage: (idx) => this.retrySinglePage(idx),
				onVisible: (indices) => {
					this.visible = indices;
					this.imageQueue?.setVisibleIndices(indices);
					this.revealPending(this.store.getScrollMiddle(), indices);
				},
				onPresented: () => {
					if (!this.isOpen() || !this.chapter || readerRoot(this.episode) !== this.chapter.root || this.episode.pathname !== getNormalizedPath(location.pathname)) return false;
					readerDiagnostics.mark("visible");
					this.store.setStatus("complete");
					this.library.presented(this.episode);
					return true;
				},
				onSave: () => void this.toggleSaved(),
				onJump: (middle) => this.jump(middle),
				onScrollMiddleChange: (middle) => {
					this.revealPending(middle);
					this.imageQueue?.setFocusIndex(Math.floor(middle));
					clearTimeout(this.saveTimer);
					this.saveTimer = setTimeout(() => this.flushPosition(), 450);
				}
			});
			this.imageQueue = new ConcurrentImageQueue({
				onStage: (stage) => readerDiagnostics.mark(stage),
				onRelease: (index) => {
					dom.pageImage(index)?.removeAttribute("src");
					this.store.updatePageItem(index, { status: "loading" });
				},
				onLoaded: ({ index, width, height }) => {
					this.store.updatePageItem(index, {
						status: "complete",
						naturalWidth: width,
						naturalHeight: height
					});
				},
				onError: (index, url, retryCount) => {
					const prev = this.store.getPages()[index];
					const tried = prev ? Array.from(new Set([...prev.triedUrls, url])) : [url];
					this.store.updatePageItem(index, {
						status: "error",
						retryCount,
						triedUrls: tried
					});
				}
			}, 3, (index) => dom.pageImage(index));
			this.webtoonEngine = new WebtoonScrollEngine(this.store);
			this.webtoonEngine.attach(dom.scrollerEl);
			this.inputController?.attachDom(dom);
			this.dom = dom;
			return dom;
		}
		async applyFullscreenState(wantFullscreen) {
			const dom = this.dom;
			if (!dom) return false;
			if (!wantFullscreen) {
				if (document.fullscreenElement === dom.hostEl) try {
					await document.exitFullscreen();
				} catch {}
				this.store.setModeFlags({ isFullscreen: false });
				return true;
			}
			if (document.fullscreenElement === dom.hostEl) {
				this.store.setModeFlags({ isFullscreen: true });
				return true;
			}
			try {
				dom.ensureMounted();
				await dom.hostEl.requestFullscreen?.();
				const active = document.fullscreenElement === dom.hostEl;
				this.store.setModeFlags({ isFullscreen: active });
				return active;
			} catch {
				this.store.setModeFlags({ isFullscreen: false });
				return false;
			}
		}
		retrySinglePage(index) {
			const page = this.store.getPages()[index];
			if (!page || page.status !== "error") return;
			this.store.updatePageItem(index, { status: "loading" });
			this.imageQueue?.retryPage(index);
		}
		retryFailedPages() {
			const pages = this.store.getPages();
			for (const p of pages) if (p.status === "error") this.store.updatePageItem(p.index, { status: "loading" });
			this.imageQueue?.retryAllFailed();
		}
	};
	function destination(ep, root) {
		const novel = ep.category === "novel";
		const links = novel ? ".ne-nav a[href]" : "a.vw-act[aria-label=\"다음화\"][href]";
		for (const a of root.querySelectorAll(links)) {
			if (!isActive(a) || a.matches("[aria-disabled=\"true\"], .vw-act--disabled")) continue;
			if (novel && !a.matches("[rel~=\"next\"], [aria-label=\"다음화\"]")) {
				if (!a.hasAttribute("data-ntk-next-link") || !/^다음\s*화\s*[›»>→]?$/.test(a.textContent?.trim() ?? "")) continue;
			}
			const path = episodeLink(a.getAttribute("href"), ep, root.ownerDocument.location?.origin);
			if (path && path !== ep.pathname) return path;
		}
		return active(novel ? ".ne-nav [aria-label=\"다음화 없음\"]" : "[aria-label=\"다음화 없음\"],.vw-act[aria-disabled=\"true\"][aria-label=\"다음화\"]", root) ? null : void 0;
	}
	function novelCrumbHeading(ep, doc) {
		const origin = doc.location?.origin;
		for (const crumb of doc.querySelectorAll(".crumb")) {
			if (!isActive(crumb)) continue;
			if (Array.from(crumb.querySelectorAll("a[href]")).some((link) => {
				if (!isActive(link)) return false;
				const href = link.getAttribute("href");
				if (!href || URL.parse(href, origin)?.origin !== origin) return false;
				const target = parseRoute(href, origin);
				return target.kind === "detail" && target.category === ep.category && target.workId === ep.workId;
			})) {
				const strong = active("strong", crumb);
				if (strong) return strong;
			}
		}
		return null;
	}
	function episodeView(ep, root) {
		const next = destination(ep, root);
		if (ep.category !== "novel") {
			const heading = active(".vw-bot-meta span", root);
			return {
				heading,
				text: heading?.textContent?.trim() ?? "",
				next
			};
		}
		const doc = root.ownerDocument;
		const h1 = active(".ne-h1", root.matches(".ne-nav") ? doc : root);
		if (!h1) return {
			heading: null,
			text: "",
			next
		};
		const crumb = novelCrumbHeading(ep, doc);
		const crumbText = crumb?.textContent?.trim() ?? "";
		const crumbEp = extractExplicitEp(crumbText);
		const h1Text = h1.textContent?.trim() ?? "";
		const heading = crumb && crumbEp && !(PREFIXED_EP_RE.test(h1Text) && !PREFIXED_EP_RE.test(crumbText)) ? crumb : h1;
		return {
			heading,
			text: heading.textContent?.trim() ?? "",
			next
		};
	}
	function episodeWorkTitle(ep, root) {
		if (ep.category !== "novel") return active(".vw-work", root)?.textContent?.trim() ?? "";
		const origin = root.ownerDocument.location?.origin;
		for (const link of root.ownerDocument.querySelectorAll(".crumb a[href]")) {
			if (!isActive(link)) continue;
			const href = link.getAttribute("href");
			if (!href || URL.parse(href, origin)?.origin !== origin) continue;
			const target = parseRoute(href, origin);
			if (target.kind === "detail" && target.category === ep.category && target.workId === ep.workId) return link.textContent?.trim() ?? "";
		}
		return "";
	}
	function menuLabel(root, ep, path) {
		const id = path.slice(path.lastIndexOf("/") + 1);
		for (const a of root.querySelectorAll(".vw-eplist-wrap a[href], .vw-eplist a[href]")) {
			const href = a.getAttribute("href");
			if (!href?.includes(id) || episodeLink(href, ep, root.ownerDocument.location?.origin) !== path) continue;
			const title = active(".ep-tt", a)?.textContent?.trim();
			if (title) return extractShortEp(title);
		}
		return null;
	}
	function sameProgress(item, expected) {
		return !!item && !!expected && item.addedAt === expected.addedAt && item.progAt === expected.progAt && item.lastReadAt === expected.lastReadAt && item.lastReadEpLink === expected.lastReadEpLink;
	}
	function knownLabel(label) {
		return label && label !== "다음화" ? label : null;
	}
	function readingDetails(ep, root, view, item, first) {
		const { category, workId, episodeId, pathname } = ep;
		const info = first ? extractRscViewerContext(root.ownerDocument, category, workId, episodeId) : null;
		const fallback = first ? info?.currentEpLabel || item?.nextEpLink === pathname && knownLabel(item.nextEp) : item?.lastReadEp;
		const current = extractExplicitEp(view.text) || menuLabel(root, ep, pathname) || fallback || extractShortEp(view.text);
		if (!current) return null;
		const savedLink = item?.lastReadEpLink === pathname ? item.nextEpLink : null;
		const known = savedLink === "#disabled" ? savedLink : episodeLink(savedLink, ep);
		const next = view.next === void 0 ? known ?? episodeLink(info?.nextEpLink, ep) : view.next;
		const nextEpLink = next === pathname ? null : next;
		const saved = nextEpLink === item?.nextEpLink ? knownLabel(item.nextEp) : null;
		const label = nextEpLink && nextEpLink !== "#disabled" ? knownLabel(menuLabel(root, ep, nextEpLink)) : null;
		return {
			current,
			nextEpLink,
			nextEp: nextEpLink ? label || saved || nextEpLink === info?.nextEpLink && info.nextEpLabel || "다음화" : null,
			latest: view.next === null ? current : info?.latestEpLabel,
			title: info?.workTitle,
			firstLink: episodeLink(info?.firstEpLink, ep)
		};
	}
	var ReadingVisit = class {
		episode;
		expected;
		previous;
		view;
		seenAt;
		recorded = false;
		constructor(episode, previous) {
			this.episode = episode;
			this.expected = TokiStore.getWork(episode.category, episode.workId);
			if (previous && previous.episode.pathname !== episode.pathname) this.previous = previous.view;
		}
		update(root, event) {
			const ep = this.episode;
			const { category, workId, pathname } = ep;
			const view = episodeView(ep, root);
			if (event === "present" && category !== "novel") this.seenAt ??= Date.now();
			if (view.heading && this.previous?.heading === view.heading) {
				if (this.previous.text === view.text) return false;
				if (this.previous.next === view.next) view.next = void 0;
			} else if (view.text) this.previous = void 0;
			if (this.recorded && this.view?.text && view.text && this.view.text !== view.text) return false;
			if (view.text || !this.view) this.view = view;
			if (category === "novel") {
				if (!view.text) return false;
				this.seenAt ??= Date.now();
			}
			const create = event === "save";
			const first = create || !this.recorded;
			const readAt = create ? Date.now() : this.seenAt;
			if (readAt === void 0 || !create && !this.expected) return false;
			const source = first ? TokiStore.getWork(category, workId) : this.expected;
			if (create ? !!source : !sameProgress(source, this.expected)) return false;
			const details = readingDetails(ep, root, view, source, first);
			if (!details) return false;
			const { current, nextEpLink, nextEp, latest } = details;
			if (!first && source && source.lastReadEp === current && source.nextEpLink === nextEpLink && source.nextEp === nextEp && (!latest || source.latestEp === latest)) return false;
			const marks = TokiStore.getBookmarks();
			const existing = marks[category][workId];
			if (create ? !!existing : !sameProgress(existing, this.expected)) return false;
			if (existing && (existing.lastReadEp !== source?.lastReadEp || existing.nextEpLink !== source.nextEpLink || existing.nextEp !== source.nextEp)) return false;
			const now = Date.now();
			const item = existing ?? seed(ep, episodeWorkTitle(ep, root) || details.title || workId, now);
			if (first) {
				item.lastReadEpLink = pathname;
				item.lastReadAt = readAt;
				item.firstEpLink ??= details.firstLink;
			}
			item.lastReadEp = current;
			item.nextEpLink = nextEpLink;
			item.nextEp = nextEp;
			if (latest && item.latestEp !== latest) {
				if (item.paidEps.includes(latest)) item.paidToFreeTransitionAt = now;
				item.latestEp = latest;
				item.latestUpdatedAt = now;
			}
			marks[category][workId] = item;
			if (first) saveUserBookmarks(marks);
			else TokiStore.saveBookmarks(marks, { source: "scanner" });
			this.expected = TokiStore.getWork(category, workId);
			this.seenAt = readAt;
			this.recorded = true;
			return first;
		}
	};
	function completeNovelList(work, doc) {
		const item = TokiStore.getWork("novel", work.workId);
		if (!item?.lastReadEpLink || item.nextEpLink === "#disabled" || item.nextEpLink && item.nextEp && item.nextEp !== "다음화") return;
		const target = parseRoute(item.nextEpLink || item.lastReadEpLink);
		if (target.kind !== "episode" || target.category !== "novel" || target.workId !== work.workId || !doc.querySelector(`a[href*="/${target.episodeId}"]`)) return;
		const rows = parseDocumentEpisodes(doc, "novel", doc.location?.origin, work.workId).filter((ep) => !ep.isPaid);
		const index = findEpisodeIndex(rows, target.pathname, null);
		if (index < 0) return;
		const next = rows[item.nextEpLink ? index : index - 1];
		if (!next?.href || !next.label || next.href === item.lastReadEpLink) return;
		const marks = TokiStore.getBookmarks();
		const current = marks.novel[work.workId];
		if (!current || current.addedAt !== item.addedAt || current.lastReadEpLink !== item.lastReadEpLink || current.nextEpLink !== item.nextEpLink || current.nextEp !== item.nextEp) return;
		current.nextEp = next.label;
		current.nextEpLink = next.href;
		TokiStore.saveBookmarks(marks, { source: "scanner" });
	}
	var updated = (m) => Math.max(m.exactUpdatedAt, m.parsedUpdatedAt, m.latestUpdatedAt, m.paidToFreeTransitionAt, m.addedAt);
	var badgeDeadline = (m) => updated(m) + 864e5;
	var version = (m) => JSON.stringify([
		m.addedAt,
		updated(m),
		m.latestEp
	]);
	function readSeen() {
		const value = TokiStorage.getItem(SEEN_UPDATES_KEY);
		return value && typeof value === "object" && !Array.isArray(value) ? { ...value } : {};
	}
	function initializeSeen(marks, now = Date.now()) {
		if (TokiStorage.getItem("shelf.seenUpdates") !== null) return;
		const lastVisit = Number(TokiStorage.getItem(LEGACY_SHELF_VISIT_KEY));
		const initial = {};
		if (Number.isSafeInteger(lastVisit) && lastVisit > 0 && lastVisit <= now) {
			for (const category of CATEGORIES) for (const m of Object.values(marks[category])) if (!m.lastReadEp && badgeDeadline(m) <= lastVisit && hasUpdate(m, {}, lastVisit)) initial[m.url] = version(m);
		}
		TokiStorage.setItem(SEEN_UPDATES_KEY, initial);
	}
	function seenUpdate(m, seen) {
		return seen[m.url] === version(m);
	}
	function hasUpdate(m, seen, now) {
		if (updated(m) <= Math.max(m.lastReadAt ?? 0, m.addedAt)) return false;
		if (m.lastReadEp) return m.latestEp !== m.lastReadEp;
		return now < badgeDeadline(m) || !seenUpdate(m, seen);
	}
	function recordExposure(marks, exposed) {
		const stored = readSeen();
		const next = {};
		for (const category of CATEGORIES) for (const m of Object.values(marks[category])) if (stored[m.url] && !m.lastReadEp) next[m.url] = stored[m.url];
		for (const m of exposed) next[m.url] = version(m);
		TokiStorage.setItem(SEEN_UPDATES_KEY, next);
	}
	function useSeenUpdates(marks, category, reviewing) {
		const [tick, setTick] = d$2(0);
		const [revision, changed] = d$2(0);
		const refresh = b$2(() => changed((n) => n + 1), []);
		const seen = w$2(readSeen, [
			category,
			reviewing,
			tick
		]);
		F$1(() => {
			let timer;
			let next = 1e400;
			function schedule(at) {
				const delay = at - Date.now();
				if (delay <= 0 || at >= next) return;
				next = at;
				clearTimeout(timer);
				timer = setTimeout(() => setTick((n) => n + 1), Math.min(delay, 0x7fffffff));
			}
			const recorded = readSeen();
			for (const cat of CATEGORIES) for (const m of Object.values(marks[cat])) if (!m.lastReadEp && seenUpdate(m, recorded)) schedule(badgeDeadline(m));
			const onReturn = () => {
				if (!document.hidden) setTick((n) => n + 1);
			};
			document.addEventListener("visibilitychange", onReturn);
			return () => {
				clearTimeout(timer);
				document.removeEventListener("visibilitychange", onReturn);
			};
		}, [
			seen,
			marks,
			revision
		]);
		return {
			seen,
			refresh
		};
	}
	function observeBadges(root, items, marks, refresh) {
		if (typeof IntersectionObserver === "undefined") return;
		const byPath = new Map(items.filter((m) => m.hasNewUp && !m.lastReadEp).map((m) => [m.url, m]));
		const badges = new Map();
		const seen = readSeen();
		root.querySelectorAll(".toki-up-badge").forEach((node) => {
			const item = byPath.get(node.dataset.work ?? "");
			if (item && !seenUpdate(item, seen)) badges.set(node, item);
		});
		if (!badges.size) return;
		return x(() => {
			if (syncModalOpenSignal.value || recoveryTargetSignal.value || dialogQueueSignal.value.length) return;
			const visible = new Map();
			let timer;
			let disposed = false;
			const schedule = () => {
				clearTimeout(timer);
				if (visible.size) timer = setTimeout(flush, Math.max(0, Math.min(...visible.values()) - Date.now()));
			};
			const flush = () => {
				if (disposed || document.hidden || !root.isConnected) return;
				const exposed = [];
				for (const [node, at] of visible) {
					if (at > Date.now()) continue;
					visible.delete(node);
					if (!node.isConnected) continue;
					observer.unobserve(node);
					exposed.push(badges.get(node));
				}
				if (exposed.length) try {
					recordExposure(marks, exposed);
					if (exposed.some((item) => badgeDeadline(item) > Date.now())) refresh();
				} catch {
					showToast("UP 확인 기록을 저장하지 못했어요.", "error");
				}
				schedule();
			};
			const observer = new IntersectionObserver((entries) => {
				if (disposed || document.hidden) return;
				for (const e of entries) if (e.isIntersecting && e.intersectionRatio >= .5) visible.set(e.target, Date.now() + 800);
				else visible.delete(e.target);
				schedule();
			}, { threshold: .5 });
			const restart = () => {
				observer.disconnect();
				visible.clear();
				clearTimeout(timer);
				if (!document.hidden) badges.forEach((_, node) => observer.observe(node));
			};
			restart();
			document.addEventListener("visibilitychange", restart);
			return () => {
				disposed = true;
				document.removeEventListener("visibilitychange", restart);
				observer.disconnect();
				clearTimeout(timer);
			};
		});
	}
	function showRecoveryModal(id, category) {
		ensureOverlayHostMounted();
		recoveryTargetSignal.value = {
			id,
			category
		};
	}
	var labels = {
		uncollected: "회차 미수집",
		missing: "주소 끊김",
		failed: "확인 실패"
	};
	var categories = {
		manhwa: "만화",
		webtoon: "웹툰",
		novel: "소설",
		anime: "애니"
	};
	var filters = [
		"uncollected",
		"missing",
		"failed"
	];
	var key = (t) => [
		t.category,
		t.workId,
		t.addedAt,
		t.kind
	].join(":");
	function AttentionPanel({ items }) {
		const [filter, setFilter] = d$2("all");
		const [checked, setChecked] = d$2(new Set());
		const [confirming, setConfirming] = d$2(false);
		const busy = confirming || scanUiSignal.value.phase === "scanning";
		const rows = items.filter((t) => filter === "all" || filter === t.kind);
		const selected = rows.filter((t) => checked.has(key(t)));
		const all = selected.length === rows.length && !!rows.length;
		F$1(() => {
			if (!rows.length) setFilter("all");
			setChecked((previous) => {
				const next = new Set(rows.map(key).filter((k) => previous.has(k)));
				return next.size === previous.size ? previous : next;
			});
		}, [items, filter]);
		const remove = async () => {
			setConfirming(true);
			try {
				if (await removeSelected(selected)) showToast(`선택한 ${selected.length}개를 책장에서 뺐어요.`);
			} catch {
				showToast("책장을 변경하지 못했어요.", "error");
			} finally {
				setConfirming(false);
			}
		};
		return a("section", {
			className: "toki-toolbar-card review-panel",
			"aria-label": "확인 필요 목록",
			children: [
				a("div", {
					className: "review-head",
					children: [a("h2", { children: ["확인 필요 ", a("b", { children: items.length })] }), a("button", {
						type: "button",
						className: "toki-ctrl-btn",
						onClick: () => {
							reviewOpenSignal.value = false;
						},
						children: [a(IconX, { size: 14 }), " 목록 닫기"]
					})]
				}),
				a("p", { children: "모든 분류에서 확인이 필요한 작품을 모았어요. 회차 미수집은 원본에 회차 목록이 없는 상태예요." }),
				a("div", {
					className: "review-filters",
					children: ["all", ...filters].map((kind) => {
						const n = kind === "all" ? items.length : items.filter((t) => t.kind === kind).length;
						return n ? a("button", {
							type: "button",
							className: `toki-stat-chip ${filter === kind ? "active" : ""}`,
							"aria-pressed": filter === kind,
							onClick: () => {
								setFilter(kind);
								setChecked(new Set());
							},
							children: [
								kind === "all" ? "전체" : labels[kind],
								" ",
								a("span", {
									className: "chip-num",
									children: n
								})
							]
						}, kind) : null;
					})
				}),
				a("div", {
					className: "review-actions",
					children: [
						a("label", { children: [
							a("input", {
								type: "checkbox",
								checked: all,
								onChange: () => setChecked(new Set(all ? [] : rows.map(key)))
							}),
							"전체 선택 (",
							selected.length,
							")"
						] }),
						a("button", {
							type: "button",
							className: "toki-ctrl-btn",
							disabled: busy || !selected.length,
							onClick: () => void TokiScanner.runBackgroundScan("force", selected),
							children: [a(IconRefresh, { size: 14 }), " 선택 재스캔"]
						}),
						a("button", {
							type: "button",
							className: "toki-ctrl-btn review-delete",
							disabled: busy || !selected.length,
							onClick: () => void remove(),
							children: [a(IconTrash, { size: 14 }), " 선택 삭제"]
						})
					]
				}),
				rows.map((t) => a("div", {
					className: "review-row",
					children: [a("label", { children: [a("input", {
						type: "checkbox",
						"aria-label": t.title + " 선택",
						checked: checked.has(key(t)),
						onChange: (e) => {
							const on = e.currentTarget.checked;
							setChecked((previous) => {
								const next = new Set(previous);
								if (on) next.add(key(t));
								else next.delete(key(t));
								return next;
							});
						}
					}), a("span", { children: [a("small", { children: [a("b", {
						className: t.kind,
						children: labels[t.kind]
					}), categories[t.category]] }), t.title] })] }), t.kind === "missing" ? a("button", {
						className: "toki-ctrl-btn",
						type: "button",
						disabled: busy,
						onClick: () => showRecoveryModal(t.workId, t.category),
						children: "주소 복구"
					}) : a("a", {
						href: `/${t.category}/${t.workId}`,
						target: "_blank",
						rel: "noopener noreferrer",
						children: "원본 보기 ↗"
					})]
				}, key(t)))
			]
		});
	}
	function showGistSettingsModal() {
		syncSignalsFromStorage();
		ensureOverlayHostMounted();
		syncModalOpenSignal.value = true;
	}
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
		const observations = attentionSignal.value;
		const issues = w$2(() => attentionList(allMarks, observations), [allMarks, observations]);
		const reviewRequested = reviewOpenSignal.value;
		const reviewing = reviewRequested && issues.length > 0;
		A$1(() => {
			if (!issues.length && reviewRequested) reviewOpenSignal.value = false;
		}, [issues.length, reviewRequested]);
		const recent = w$2(() => {
			return CATEGORIES.flatMap((cat) => Object.values(allMarks[cat])).reduce((previous, item) => {
				if (item.isMissing || !item.lastReadAt || !item.lastReadEpLink || !item.lastReadEp || !item.lastReadEpLink.startsWith(item.url + "/")) return previous;
				return !previous || item.lastReadAt > (previous.lastReadAt ?? 0) ? item : previous;
			}, null);
		}, [allMarks]);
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
		const [genreOpen, setGenreOpen] = d$2(false);
		const [sortOpen, setSortOpen] = d$2(false);
		const genreDropdownRef = T(null);
		const sortDropdownRef = T(null);
		const searchInputRef = T(null);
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
		const grid = T(null);
		const { seen, refresh } = useSeenUpdates(allMarks, activeTab, reviewing);
		const { markList, totalByCat, upCounts, stats, sortedGenres } = w$2(() => {
			const upCnt = {
				manhwa: 0,
				webtoon: 0,
				novel: 0,
				anime: 0
			};
			const totCnt = {
				manhwa: 0,
				webtoon: 0,
				novel: 0,
				anime: 0
			};
			const listByCat = {
				manhwa: [],
				webtoon: [],
				novel: [],
				anime: []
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
					item.hasNewUp = !item.isMissing && hasUpdate(item, seen, now);
					item.isClr = Boolean(!item.nextEpLink && (cat !== "anime" || item.playback?.completed) && item.latestEp && item.latestEp === item.lastReadEp && !item.hasNewUp);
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
			seen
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
		F$1(() => {
			if (!grid.current || reviewing || genreOpen || sortOpen) return;
			return observeBadges(grid.current, visibleItems, allMarks, refresh);
		}, [
			visibleItems,
			allMarks,
			reviewing,
			genreOpen,
			sortOpen,
			refresh
		]);
		const hasActiveFilter = selectedStates.length > 0 || selectedGenres.length > 0 || searchQuery.trim().length > 0;
		const handleRootClick = (e) => {
			const target = e.target;
			if (!target) return;
			if (!isCompact && genreOpen && genreDropdownRef.current && !genreDropdownRef.current.contains(target)) setGenreOpen(false);
			if (sortOpen && sortDropdownRef.current && !sortDropdownRef.current.contains(target)) setSortOpen(false);
		};
		const handleSelectTab = (cat) => {
			reviewOpenSignal.value = false;
			activeTabSignal.value = cat;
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
			try {
				if (!await removeFromShelf({
					category,
					workId: id
				})) return;
				TokiStorage.setItem(DIRTY_KEY, "0");
				showToast("책장에서 뺐어요.");
			} catch {
				showToast("책장을 변경하지 못했어요.", "error");
			}
		};
		const stopHostKeys = (e) => {
			e.stopPropagation();
		};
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
				a("header", {
					className: "shelf-head",
					children: [a("div", {
						className: "shelf-heading",
						children: [a("h1", { children: [a("svg", {
							viewBox: "0 0 44 44",
							width: "42",
							height: "42",
							fill: "none",
							"aria-hidden": "true",
							children: [a("rect", {
								width: "44",
								height: "44",
								rx: "14",
								fill: "currentColor"
							}), a("g", {
								stroke: "white",
								"stroke-width": "2.4",
								"stroke-linejoin": "round",
								"stroke-linecap": "round",
								children: [a("path", { d: "M22 23Q16 19 9 20v12q7-1 13 3 6-4 13-3V20q-7-1-13 3v12" }), a("path", { d: "M17 16c-5-12 2-12 3 0m4 0c1-12 8-12 3 0" })]
							})]
						}), a("span", { children: "토끼책장" })] }), issues.length > 0 && a("button", {
							type: "button",
							className: "review-toggle",
							"aria-pressed": reviewing,
							onClick: () => {
								reviewOpenSignal.value = !reviewing;
							},
							children: ["확인 필요 ", a("b", { children: issues.length })]
						})]
					}), recent && a("a", {
						className: "shelf-recent",
						href: sanitizeHref(recent.lastReadEpLink),
						children: [
							a("span", { children: "이어 읽기" }),
							a("strong", { children: recent.title }),
							a("b", { children: recent.lastReadEp }),
							a(IconPlay, { size: 13 })
						]
					})]
				}),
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
							],
							[
								"anime",
								"애니",
								a(IconPlay, {
									size: 14,
									className: "toki-tab-icon"
								})
							]
						].map(([cat, label, icon]) => a("button", {
							type: "button",
							role: "tab",
							"aria-selected": !reviewing && activeTab === cat,
							className: `toki-tab-btn ${!reviewing && activeTab === cat ? "active" : ""}`,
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
						}), a(ScanControl, {})]
					})]
				}),
				reviewing ? a(AttentionPanel, { items: issues }) : a($, { children: [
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
									children: "아직 담은 작품이 없어요"
								}),
								a("div", {
									className: "toki-empty-sub",
									children: "작품이나 리더에서 ‘책장에 담기’를 누르면 읽은 회차를 여기에 기록해요."
								}),
								a("div", { children: a("button", {
									type: "button",
									className: "shelf-import",
									onClick: () => openBackupFileImport({ autoPushToGist: false }),
									children: [a(IconFolder, { size: 16 }), " 기존 백업 불러오기"]
								}) })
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
							ref: grid,
							className: `toki-card-grid ${!isCompact && viewMode === "grid" ? "mode-grid" : "mode-list"}`,
							children: visibleItems.map((m) => a(BookmarkCard, {
								item: m,
								onDelete: () => void handleDeleteBookmark(m.id, m.category),
								onRecover: () => showRecoveryModal(m.id, m.category)
							}, `${m.category}:${m.id}`))
						})
					})
				] })
			]
		});
	}
	function ScanControl() {
		const scanUi = scanUiSignal.value;
		const [wait, setWait] = d$2(scanWait);
		A$1(() => {
			if (scanUi.phase !== "idle") return;
			let timer;
			const update = () => {
				clearTimeout(timer);
				const next = scanWait();
				setWait(next);
				if (next && !document.hidden) timer = setTimeout(update, 1e3);
			};
			const unsubscribe = TokiStorage.subscribeKey(SCAN_COOLDOWN_UNTIL_KEY, update);
			document.addEventListener("visibilitychange", update);
			update();
			return () => {
				clearTimeout(timer);
				document.removeEventListener("visibilitychange", update);
				unsubscribe();
			};
		}, [scanUi.phase]);
		const hold = scanUi.phase === "idle" ? wait : null;
		const [isPressingScan, setIsPressingScan] = d$2(false);
		const pressTimerRef = T(null);
		const isLongPressRef = T(false);
		const isPressedRef = T(false);
		A$1(() => {
			return () => {
				if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
			};
		}, []);
		const startManualScan = (mode) => {
			if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
			isPressedRef.current = false;
			setIsPressingScan(false);
			if (TokiStore.state.isScanning || scanUiSignal.value.phase === "scanning") {
				showToast("이미 스캔 중입니다.", "error");
				return;
			}
			const currentWait = scanWait();
			if (currentWait) {
				setWait(currentWait);
				showToast(currentWait.message);
				return;
			}
			if (mode === "force" && navigator.vibrate) navigator.vibrate(40);
			TokiScanner.runBackgroundScan(mode);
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
				startManualScan("force");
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
			startManualScan(e.shiftKey ? "force" : "smart");
		};
		const scanProgressPct = scanUi.phase === "scanning" && scanUi.total && scanUi.total > 0 ? Math.min(100, (scanUi.current || 0) / scanUi.total * 100) : 0;
		return a("div", {
			className: "toki-scan-split",
			children: [
				a("button", {
					type: "button",
					id: "checkUpdatesBtn",
					disabled: scanUi.phase !== "idle",
					className: `toki-scan-btn ${isPressingScan ? "pressing" : ""} ${scanUi.phase}`,
					title: hold?.message ?? "클릭: 스마트 스캔 · 길게 누르기 또는 우측 번개: 전체 강제 스캔",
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
						children: hold?.label ?? scanUi.label
					})]
				}),
				a("button", {
					type: "button",
					className: "toki-scan-force-btn",
					disabled: scanUi.phase !== "idle",
					title: hold?.message ?? "전체 강제 스캔 (모든 북마크 재검사)",
					"aria-label": "전체 강제 스캔",
					onClick: (e) => {
						e.stopPropagation();
						startManualScan("force");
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
	}
	function BookmarkCard(props) {
		const m = props.item;
		const isMissing = m.isMissing === true;
		const safeUrl = sanitizeHref(m.url);
		const safeFirstUrl = sanitizeHref(m.firstEpLink || m.url);
		const safeLastReadUrl = sanitizeHref(m.lastReadEpLink || m.url);
		const safeNextUrl = sanitizeHref(m.nextEpLink || m.url);
		const label = m.nextEp && m.nextEp !== "다음화" ? m.nextEp : "";
		const resume = m.playback?.completed ? "다시 보기" : "이어보기";
		const safeThumb = securityModeSignal.value ? "" : sanitizeImageSrc(m.thumb);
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
										"data-work": m.url,
										children: "UP"
									}) : m.isClr ? a("span", {
										className: "toki-clr-badge",
										children: m.category === "anime" ? "시청 완료" : "완독"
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
											children: [m.lastReadEp || "기록없음", m.playback && !m.playback.completed ? " · " + formatPlayback(m.playback.seconds) : ""]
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
						children: m.firstEpLink ? "첫화부터 보기" : "회차 목록"
					})]
				}) : a($, { children: [a("a", {
					href: safeLastReadUrl,
					className: "toki-btn toki-btn-secondary",
					children: a("span", {
						className: "btn-label",
						children: [
							resume,
							" (",
							m.lastReadEp,
							")"
						]
					})
				}), m.nextEpLink === "#disabled" ? a("span", {
					className: "toki-btn toki-btn-done",
					"aria-disabled": "true",
					children: a("span", {
						className: "btn-label",
						children: label ? "점검 중 (" + label + ")" : "다음화 점검 중"
					})
				}) : m.nextEpLink ? a("a", {
					href: safeNextUrl,
					className: "toki-btn toki-btn-primary",
					children: [a(IconPlay, { size: 12 }), a("span", {
						className: "btn-label",
						children: label ? "다음화 보기 (" + label + ")" : "다음화 보기"
					})]
				}) : m.isClr ? a("span", {
					className: "toki-btn toki-btn-done",
					"aria-disabled": "true",
					children: [a(IconCheck, { size: 13 }), a("span", {
						className: "btn-label",
						children: m.category === "anime" ? "시청 완료" : "정주행 완료"
					})]
				}) : a("a", {
					href: safeUrl,
					className: "toki-btn toki-btn-secondary",
					children: "회차 목록"
				})] })
			})]
		});
	}
	var unsubscribeScanListener = null;
	async function renderFavoritesPage() {
		if (!isFavoritesPage(location.pathname)) return;
		if (!(active("main.container") ?? active("main"))) return;
		reviewOpenSignal.value = location.hash === "#check-works";
		renderFavoritesList();
		TokiStorage.setItem(DIRTY_KEY, "0");
		if (TokiGist.getMode() && !TokiStore.state.isSyncing) {
			await TokiGist.checkAndRecoverSync();
			await TokiGist.pull();
			syncSignalsFromStorage();
			TokiStorage.setItem(DIRTY_KEY, "0");
		}
	}
	function renderFavoritesList() {
		const mainContainer = active("main.container") ?? active("main");
		if (!mainContainer) return;
		let wrapper = mainContainer.querySelector("#" + ID_BOOKMARKS_WRAPPER);
		if (!wrapper) {
			wrapper = document.createElement("div");
			wrapper.id = ID_BOOKMARKS_WRAPPER;
			mainContainer.appendChild(wrapper);
		}
		syncSignalsFromStorage();
		initializeSeen(bookmarksSignal.value);
		mountIntoShadowHost(wrapper, k$2(DashboardApp, null));
	}
	function initScanSubscriber() {
		if (unsubscribeScanListener) return;
		const resetButton = () => {
			scanUiSignal.value = {
				phase: "idle",
				label: "스캔"
			};
		};
		unsubscribeScanListener = subscribeScan((msg) => {
			const isAuto = msg.scanType === "auto";
			if (msg.type === "PROGRESS") {
				scanUiSignal.value = {
					phase: "scanning",
					label: `${isAuto ? "자동 확인" : "스캔 중"} (${msg.current}/${msg.total})`,
					current: msg.current,
					total: msg.total
				};
				return;
			}
			resetButton();
			syncAttention();
			if (isFavoritesPage(location.pathname) && document.getElementById("my-local-bookmarks")) TokiStorage.setItem(DIRTY_KEY, "0");
			if (msg.incomplete || msg.abortedByWaf) return;
			const hasUpdates = !!msg.count || !!msg.recovered;
			if (isAuto && (!hasUpdates || !TokiPreferences.getAutoScanNotice())) return;
			showToast(`${isAuto ? "자동" : msg.selected ? "선택" : msg.scanType === "force" || msg.force ? "전체" : "스마트"} 스캔 완료 · ${scanSummary(msg)}`, hasUpdates ? "success" : "default", msg.uncollected || msg.missing ? "attention" : void 0);
		}, resetButton);
	}
	function connectPages() {
		const controls = new Controls();
		let reader;
		let visit;
		let shelf = null;
		let previous = null;
		let last = null;
		let lastEpisode = "";
		let previousEpisode = "";
		const current = (ep) => visit?.episode === ep && ep.pathname === parseRoute(location.pathname).pathname;
		const observeReading = (root, presented) => {
			if (visit?.update(root, presented ? "present" : "observe")) readerDiagnostics.mark("record");
		};
		const library = {
			presented: (ep) => {
				if (last && current(ep) && lastEpisode === ep.pathname && last.root === readerRoot(ep)) observeReading(last.root, true);
			},
			saved: (ep) => TokiStore.has(ep.category, ep.workId),
			toggle: async (ep) => {
				if (!visit || !current(ep)) return null;
				try {
					if (TokiStore.has(ep.category, ep.workId)) {
						if (!await removeFromShelf(ep)) return null;
						return "책장에서 뺐어요.";
					}
					const root = readerRoot(ep);
					if (!root || isComic(ep.category) && previous && !last) return "회차 정보가 준비되면 다시 눌러 주세요.";
					return visit.update(root, "save") ? "책장에 담았어요." : "회차 정보를 읽지 못했어요.";
				} catch {
					return "책장에 변경 내용을 저장하지 못했어요.";
				}
			}
		};
		const unsubscribe = TokiStore.subscribe(() => reader?.syncSaved());
		const clearShelf = () => {
			if (shelf?.shadowRoot) Q(null, shelf.shadowRoot);
			shelf?.remove();
			shelf = null;
		};
		const stop = observePages((route, changed) => {
			if (changed) {
				readerDiagnostics.reset();
				controls.reset();
				clearShelf();
				visit = route.kind === "episode" && route.category !== "anime" ? new ReadingVisit(route, visit) : void 0;
				if (last) {
					previous = last;
					previousEpisode = lastEpisode;
				}
				last = null;
				if (route.kind === "episode" && isComic(route.category)) {
					if (reader) reader.begin(route);
					else reader = new Reader(route, library);
				} else {
					previous = null;
					reader?.leave();
					immersiveSession.set(false);
				}
			}
			ensureOverlayHostMounted();
			reader?.ensureMounted();
			if (route.kind !== "episode" || route.category === "anime") controls.header();
			if (route.kind === "shelf") {
				const main = active("main.container") ?? active("main");
				if (main && (!shelf?.isConnected || shelf.parentElement !== main)) {
					clearShelf();
					renderFavoritesPage().catch(() => showToast("서재를 갱신하지 못했어요.", "error"));
					shelf = main.querySelector("#" + ID_BOOKMARKS_WRAPPER);
				}
				return;
			}
			if (route.kind === "detail") {
				controls.detail(route);
				if (route.category === "novel") completeNovelList(route, document);
			}
			if (route.kind !== "episode") return;
			if (route.category === "anime") {
				const main = animeRoot(route);
				if (main) controls.anime(route, main);
				return;
			}
			const root = readerRoot(route);
			if (!root) {
				if (isComic(route.category) && last && !last.root.isConnected) {
					last = null;
					reader?.receive(null);
				}
				return;
			}
			if (!last || last.root !== root) readerDiagnostics.mark("root");
			controls.episode(route, root, () => reader?.openImmersive(), async () => {
				const message = await library.toggle(route);
				if (message) showToast(message);
			});
			if (route.category !== "novel") {
				let chapter = readChapter(root);
				if (!chapter) {
					const issue = active(".vw-empty", root) ? "점검 중인 회차예요." : "";
					last = null;
					reader?.receive(null, issue);
					observeReading(root, false);
					return;
				}
				if (previous && previousEpisode !== route.pathname && previous.container === chapter.container) {
					chapter = excludeStale(chapter, previous);
					if (!chapter) return;
				} else if (previous && previousEpisode === route.pathname) previous = null;
				if (previous?.container !== chapter.container) previous = null;
				chapter = mergePageWindow(chapter, last);
				last = chapter;
				lastEpisode = route.pathname;
				reader?.receive(chapter);
				observeReading(root, !reader?.isOpen() && chapter.slots.some((s) => s.url && s.image?.complete && s.image.naturalWidth > 0));
				return;
			}
			observeReading(root, true);
		}, () => {
			cancelPendingRemovals();
			recoveryTargetSignal.value = null;
		});
		return () => {
			stop();
			unsubscribe();
			controls.reset();
			clearShelf();
			reader?.dispose();
		};
	}
	function start() {
		const style = document.createElement("style");
		style.textContent = controls_default;
		document.head.append(style);
		TokiStore.initCrossTabSync();
		bindStoreToSignals();
		initHostThemeObserver();
		ensureOverlayHostMounted();
		subscribeNotice(({ message, type, action }) => {
			showToast(message, type, action);
		});
		registerEmptyPushConfirmHandler((remoteCount) => showConfirm("⚠️ 빈 데이터 업로드 경고", `현재 로컬(기기)의 북마크가 0개이지만, 백업 서버(Gist)에는 ${remoteCount}개의 북마크가 저장되어 있습니다.\n\n정말로 서버의 백업 데이터를 모두 삭제하고 초기화하시겠습니까?`));
		initScanSubscriber();
		setupVisibilitySync();
		connectPages();
		let timer;
		const schedule = (delay) => {
			clearTimeout(timer);
			if (document.hidden) return;
			timer = setTimeout(async () => {
				try {
					if (!document.hidden) await TokiScanner.runBackgroundScan("auto");
				} finally {
					schedule(AUTO_SCAN_INTERVAL);
				}
			}, delay);
		};
		document.addEventListener("visibilitychange", () => schedule(1500));
		window.addEventListener("pageshow", () => schedule(1500));
		schedule(1500);
	}
	function setupVisibilitySync() {
		document.addEventListener("visibilitychange", () => {
			if (!TokiGist.getMode()) return;
			if (document.visibilityState === "hidden") {
				if (TokiStorage.getItem("toki_unpushed_changes_v4") === "true") TokiGist.push(true);
			} else if (document.visibilityState === "visible") TokiGist.pull().then((pulled) => {
				if (pulled) syncSignalsFromStorage();
			}).catch(() => {});
		});
	}
	if (window.top === window && sitePattern.test(location.href)) {
		installComfort();
		if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
		else start();
	}
})();
