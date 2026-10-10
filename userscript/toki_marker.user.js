// ==UserScript==
// @name           토끼 마커
// @name:ko        토끼 마커
// @name:en        Toki Marker
// @version        261010204600
// @description    비로그인 상태에서 뉴토끼의 북마크를 로컬스토리지 및 Gist와 연동하여 관리하는 스크립트입니다.
// @description:ko 비로그인 상태에서 뉴토끼의 북마크를 로컬스토리지 및 Gist와 연동하여 관리하는 스크립트입니다.
// @description:en Manage Newtoki bookmarks without logging in, syncing them with localStorage and GitHub Gist.
// @author         gemini
// @license        MIT
// @include        *://sbxh*.com/*
// @include        *://toki*.com/*
// @include        *://*.newtoki*.org/*
// @include        *://newtoki*.org/*
// @include        *://*.manatoki*.org/*
// @include        *://manatoki*.org/*
// @grant          GM_xmlhttpRequest
// @grant          GM_getValue
// @grant          GM_setValue
// @grant          GM_deleteValue
// @downloadURL    https://update.greasyfork.org/scripts/578316/TokiMarker.user.js
// @updateURL      https://update.greasyfork.org/scripts/578316/TokiMarker.meta.js
// ==/UserScript==

(function() {
    'use strict';

    
    const TokiStore = {};
    const TokiScanner = {};
    const TokiView = {};
    const TokiApp = {
    init: async function() {
        const style = document.createElement('style');
    style.innerHTML = `
        :root, [data-theme="light"] {
          --toki-bg: #fff; --toki-bg-sub: #f8f9fa; --toki-bg-input: #fff;
          --toki-border: #e9ecef; --toki-border-light: #eee; --toki-border-dashed: #dcdde1;
          --toki-text: #2d3436; --toki-text-sub: #636e72; --toki-text-muted: #a4b0be; --toki-text-label: #b2bec3;
          --toki-card-shadow: 0 1px 3px rgba(0,0,0,0.04);
          --toki-highlight-bg: #ffebeb; --toki-highlight-border: #ffcccc;
          --toki-empty-bg: #f8f9fa; --toki-delete-bg: #f1f2f6;
          --toki-clr-pin-bg: #f1f2f6; --toki-clr-pin-border: #dfe6e9; --toki-clr-pin-hover: #e2e6e9;
          --toki-clr-card-bg: #f1f5f9; --toki-clr-card-border: #cbd5e1;
          --toki-pin-bg: #ffebeb; --toki-pin-hover: #ffe3e3;
          --toki-genre-bg: #f8f9fa; --toki-genre-border: #e9ecef; --toki-genre-hover: #e2e6e9;
          --toki-filter-bg: #fff; --toki-filter-border: #dcdde1; --toki-filter-hover: #f1f2f6;
          --toki-dropdown-bg: white; --toki-dropdown-shadow: 0 4px 12px rgba(0,0,0,0.15);
          --toki-done-bg: #64748b; --toki-done-text: #ffffff;
          --toki-modal-bg: #fff; --toki-modal-cancel: #dfe6e9;
          --toki-missing-bg: rgba(255, 107, 129, 0.1); --toki-missing-border: #ff4757;
        }
        [data-theme="dark"] {
          --toki-bg: #1e1e2e; --toki-bg-sub: #181825; --toki-bg-input: #11111b;
          --toki-border: #313244; --toki-border-light: #313244; --toki-border-dashed: #45475a;
          --toki-text: #cdd6f4; --toki-text-sub: #a6adc8; --toki-text-muted: #6c7086; --toki-text-label: #585b70;
          --toki-card-shadow: 0 1px 3px rgba(0,0,0,0.3);
          --toki-highlight-bg: #3b1c2a; --toki-highlight-border: #5a3040;
          --toki-empty-bg: #181825; --toki-delete-bg: #313244;
          --toki-clr-pin-bg: #313244; --toki-clr-pin-border: #45475a; --toki-clr-pin-hover: #45475a;
          --toki-clr-card-bg: #1e293b; --toki-clr-card-border: #334155;
          --toki-pin-bg: #3b1c2a; --toki-pin-hover: #3a2030;
          --toki-genre-bg: #181825; --toki-genre-border: #313244; --toki-genre-hover: #45475a;
          --toki-filter-bg: #1e1e2e; --toki-filter-border: #45475a; --toki-filter-hover: #313244;
          --toki-dropdown-bg: #1e1e2e; --toki-dropdown-shadow: 0 4px 12px rgba(0,0,0,0.5);
          --toki-done-bg: #475569; --toki-done-text: #f8fafc;
          --toki-modal-bg: #1e1e2e; --toki-modal-cancel: #313244;
        }

        @keyframes pulseUP { 0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(255, 71, 87, 0.7); } 70% { transform: scale(1.05); box-shadow: 0 0 0 4px rgba(255, 71, 87, 0); } 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(255, 71, 87, 0); } }
        @keyframes toastFadeIn { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes modalFadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes modalSlideIn { from { opacity: 0; transform: translateY(-20px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes alertPulse { 0% { border-color: rgba(255, 71, 87, 0.4); box-shadow: 0 0 0 0 rgba(255, 71, 87, 0.2); } 50% { border-color: rgba(255, 71, 87, 1); box-shadow: 0 0 0 4px rgba(255, 71, 87, 0); } 100% { border-color: rgba(255, 71, 87, 0.4); box-shadow: 0 0 0 0 rgba(255, 71, 87, 0); } }
        @keyframes spin { 100% { transform: rotate(360deg); } }

        .toki-up-badge { display: inline-flex; align-items: center; justify-content: center; background-color: #ff4757; color: white; border-radius: 4px; padding: 0 5px; height: 18px; font-size: 11px; font-weight: 900; animation: pulseUP 2s infinite; flex-shrink: 0; white-space: nowrap; line-height: 1; }
        .toki-clr-badge { display: inline-flex; align-items: center; justify-content: center; background-color: var(--toki-done-bg); color: var(--toki-done-text); border-radius: 4px; padding: 0 5px; height: 18px; font-size: 11px; font-weight: 900; flex-shrink: 0; white-space: nowrap; line-height: 1; }
        .toki-missing-badge { display: inline-flex; align-items: center; justify-content: center; background-color: #ff4757; color: white; border-radius: 4px; padding: 0 5px; height: 18px; font-size: 11px; font-weight: 900; flex-shrink: 0; white-space: nowrap; line-height: 1; margin-right: 6px; }
        .toki-card.is-missing { background: var(--toki-missing-bg) !important; border-color: var(--toki-missing-border) !important; animation: alertPulse 2.5s infinite; }
        .toki-card.is-clr { background: var(--toki-clr-card-bg) !important; border-color: var(--toki-clr-card-border) !important; }
        .toki-recovery-modal { background: var(--toki-modal-bg); border-radius: 12px; width: 400px; max-width: 90%; padding: 24px; box-shadow: 0 10px 25px rgba(0,0,0,0.2); animation: modalSlideIn 0.3s forwards; text-align: left; }
        .toki-recovery-modal .toki-spinner { width: 40px; height: 40px; border: 4px solid var(--toki-border); border-top-color: #ff4757; border-radius: 50%; animation: spin 1s linear infinite; margin: 20px auto; }
        .toki-recovery-item { display: flex; gap: 12px; padding: 12px; border: 1px solid var(--toki-border); border-radius: 8px; margin-bottom: 8px; cursor: pointer; transition: 0.2s; background: var(--toki-bg-sub); }
        @media (hover: hover) { .toki-recovery-item:hover { border-color: #ff4757; background: rgba(255, 71, 87, 0.05); transform: translateY(-2px); } }
        .toki-control-bar { display: flex; justify-content: space-between; align-items: center; background: var(--toki-bg-sub); padding: 12px 16px; border-radius: 8px; margin: 15px 0 25px 0; border: 1px solid var(--toki-border); box-shadow: var(--toki-card-shadow); flex-wrap: wrap; gap: 10px; }
        .toki-card { background: var(--toki-bg); border-radius: 8px; margin-bottom: 12px; padding: 12px; border: 1px solid var(--toki-border-light); box-shadow: var(--toki-card-shadow); display: flex; flex-direction: column; gap: 12px; }
        .toki-card-top { display: flex; text-decoration: none; color: inherit; align-items: center; }
        .toki-thumb { border-radius: 6px; overflow: hidden; width: 80px; height: 100px; flex-shrink: 0; background: var(--toki-delete-bg); }
        .toki-thumb img { width: 100%; height: 100%; object-fit: cover; }
        .toki-info { width: 100%; padding-left: 15px; display: flex; flex-direction: column; justify-content: center; }
        .toki-title { font-size: 16px; margin-bottom: 4px; display: flex; align-items: center; font-weight: 800; color: var(--toki-text); gap: 6px; }
        .toki-genre { font-size: 11.5px; color: var(--toki-text-muted); margin-bottom: 4px; font-weight: 500; }
        .toki-author { font-size: 12px; color: var(--toki-text-sub); margin-bottom: 4px; font-weight: 600; }
        .toki-meta-box { display: flex; flex-direction: column; gap: 4px; }
        .toki-meta-row { font-size: 13px; color: var(--toki-text-sub); display: flex; align-items: center; }
        .toki-date-sub { font-size: 11px; color: var(--toki-text-muted); margin-left: 6px; }
        .toki-actions { display: flex; gap: 8px; width: 100%; }
        .toki-btn { padding: 10px 0; border-radius: 6px; font-size: 13px; font-weight: bold; text-align: center; text-decoration: none; cursor: pointer; border: none; transition: filter 0.2s; display: flex; justify-content: center; align-items: center; }
        @media (hover: hover) { .toki-btn:hover { filter: brightness(0.95); color: white; } }

        #toki-toast-container { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 10000001; display: flex; flex-direction: column-reverse; gap: 10px; align-items: center; }
        .toki-toast { background: rgba(45, 52, 54, 0.95); color: white; padding: 12px 24px; border-radius: 50px; font-size: 14px; font-weight: bold; box-shadow: 0 4px 15px rgba(0,0,0,0.2); animation: toastFadeIn 0.3s ease-out; pointer-events: none; backdrop-filter: blur(5px); border: 1px solid rgba(255,255,255,0.1); white-space: nowrap; transition: opacity 0.2s, transform 0.2s; width: max-content; min-width: 160px; text-align: center; }
        .toki-toast.success { background: rgba(0, 184, 148, 0.95); }
        .toki-toast.error { background: rgba(255, 71, 87, 0.95); }
        .toki-toast.hiding { opacity: 0; transform: translateY(10px); }

        .toki-modal-backdrop { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 10000000; display: flex; align-items: center; justify-content: center; animation: modalFadeIn 0.2s; backdrop-filter: blur(2px); }
        .toki-modal { background: var(--toki-modal-bg); border-radius: 12px; width: 320px; max-width: 90%; padding: 24px; box-shadow: 0 10px 25px rgba(0,0,0,0.2); animation: modalSlideIn 0.3s forwards; text-align: center; }
        .toki-modal-title { font-size: 18px; font-weight: 800; color: var(--toki-text); margin-bottom: 10px; }
        .toki-modal-desc { font-size: 14px; color: var(--toki-text-sub); margin-bottom: 20px; line-height: 1.5; }
        .toki-modal-btns { display: flex; gap: 10px; justify-content: center; }
        .toki-modal-btn { flex: 1; padding: 10px; border-radius: 8px; font-size: 14px; font-weight: bold; cursor: pointer; border: none; }
        .toki-modal-btn.cancel { background: #dfe6e9; color: #2d3436; }
        @media (hover: hover) { .toki-modal-btn.cancel:hover { background: #b2bec3; } }
        .toki-modal-btn.confirm { background: #ff4757; color: white; }
        .toki-modal-btn.primary { background: #0984e3; color: white; }

        .toki-filter-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .toki-filter-btn { padding: 6px 12px; border-radius: 20px; font-size: 13px; font-weight: bold; cursor: pointer; border: 1px solid var(--toki-filter-border); background: var(--toki-filter-bg); color: var(--toki-text-sub); transition: 0.2s; display: flex; align-items: center; gap: 6px; user-select: none; }
        @media (hover: hover) { .toki-filter-btn:hover { background: var(--toki-filter-hover); } }
        .toki-filter-btn.active { background: #0984e3; color: white; border-color: #0984e3; }
        .toki-filter-btn.reset { background: #ff7675; color: white; border-color: #ff7675; }
        @media (hover: hover) { .toki-filter-btn.reset:hover { background: #d63031; } }
        .toki-dropdown { position: relative; }
        .toki-dropdown-menu { position: absolute; top: 100%; left: 0; margin-top: 5px; background: var(--toki-dropdown-bg); border: 1px solid var(--toki-filter-border); border-radius: 8px; box-shadow: var(--toki-dropdown-shadow); width: 600px; max-width: 90vw; max-height: 400px; overflow-y: auto; z-index: 100; display: none; padding: 12px; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 6px; }
        .toki-dropdown-menu.show { display: grid; }
        .toki-genre-item { padding: 6px 8px; font-size: 12px; font-weight: bold; cursor: pointer; border-radius: 6px; display: flex; align-items: center; justify-content: center; gap: 4px; background: var(--toki-genre-bg); border: 1px solid var(--toki-genre-border); color: var(--toki-text-sub); transition: 0.15s; }
        @media (hover: hover) { .toki-genre-item:hover { background: var(--toki-genre-hover); } }
        .toki-genre-item.active { background: #0984e3; color: white; border-color: #0984e3; }
        .toki-genre-item.active .chk { display: inline-block; }
        .toki-genre-item .chk { display: none; margin-right: 2px; }
        .toki-mode-btn { padding: 6px 12px; border-radius: 20px; font-size: 13px; font-weight: 900; cursor: pointer; border: 1px solid #2d3436; background: #2d3436; color: white; transition: 0.2s; display: flex; align-items: center; gap: 6px; user-select: none; }
        @media (hover: hover) { .toki-mode-btn:hover { background: #636e72; border-color: #636e72; } }
        .toki-mode-btn.or-mode { background: #00b894; border-color: #00b894; }
        @media (hover: hover) { .toki-mode-btn.or-mode:hover { background: #55efc4; border-color: #55efc4; } }

        .toki-pin-toggle { font-size:13px; font-weight:800; color:#ff4757; display:flex; align-items:center; gap:4px; cursor:pointer; background:var(--toki-pin-bg); padding:6px 10px; border-radius:6px; border:1px solid var(--toki-highlight-border); user-select:none; transition:0.2s; }
        @media (hover: hover) { .toki-pin-toggle:hover { background:var(--toki-pin-hover); } }
        .toki-pin-toggle input { cursor: pointer; margin: 0; }
        .toki-pin-toggle.clr-pin { color:var(--toki-text-sub); background:var(--toki-clr-pin-bg); border-color:var(--toki-clr-pin-border); }
        @media (hover: hover) { .toki-pin-toggle.clr-pin:hover { background:var(--toki-clr-pin-hover); } }
        .toki-pin-toggle:has(input:checked) { border-color: #ff4757; background: rgba(255, 71, 87, 0.05); }
        .toki-pin-toggle.clr-pin:has(input:checked) { border-color: #00b894; background: rgba(0, 184, 148, 0.05); }

        .toki-sync-modal-bg { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.6); z-index: 2000001; display: flex; align-items: center; justify-content: center; backdrop-filter: blur(4px); animation: modalFadeIn 0.2s; }
        .toki-sync-modal-box { position: relative; background: var(--toki-modal-bg); border-radius: 16px; width: 380px; max-width: 90%; padding: 28px; box-shadow: 0 15px 35px rgba(0,0,0,0.3); animation: modalSlideIn 0.3s forwards; }
        .toki-sync-title { font-size: 20px; font-weight: 900; color: var(--toki-text); margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between; }
        .toki-sync-title .status-toggle { font-size: 11px; padding: 4px 12px; border-radius: 20px; background: #dfe6e9; color: #636e72; cursor: pointer; transition: 0.2s; border: 1px solid #b2bec3; user-select: none; }
        @media (hover: hover) { .toki-sync-title .status-toggle:hover { background: #b2bec3; } }
        .toki-sync-title .status-toggle.on { background: #00b894; color: white; border-color: #00b894; }
        @media (hover: hover) { .toki-sync-title .status-toggle.on:hover { background: #00a383; } }
        .toki-sync-desc { font-size: 13.5px; color: var(--toki-text-sub); margin-bottom: 20px; line-height: 1.6; text-align: left; }
        .toki-sync-input { width: 100%; padding: 12px; border-radius: 8px; border: 1px solid var(--toki-filter-border); background: var(--toki-bg-input); color: var(--toki-text); margin-bottom: 20px; font-family: monospace; font-size: 13px; box-sizing: border-box; }
        .toki-sync-btns { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
        .toki-sync-btn { padding: 12px 5px; border-radius: 8px; font-size: 13px; font-weight: bold; cursor: pointer; border: none; transition: 0.2s; background: var(--toki-bg-sub); color: var(--toki-text-sub); border: 1px solid var(--toki-border); }
        .toki-sync-btn.primary { background: #0984e3; color: white; border-color: #0984e3; }
        .toki-sync-btn.success { background: #00b894; color: white; border-color: #00b894; }
        .toki-sync-btn.cancel { background: #f1f2f6; color: #2d3436; border: 1px solid #dfe6e9; }
        @media (hover: hover) { .toki-sync-btn:hover { opacity: 0.9; transform: translateY(-1px); } }
        .toki-sync-btn:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

        .toki-stats-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-bottom: 15px; padding: 0 5px; }
        .toki-stat-item { background: var(--toki-bg-sub); border: 1px solid var(--toki-border); border-radius: 10px; padding: 10px 5px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
        .toki-stat-item .label { font-size: 11px; font-weight: 800; color: var(--toki-text-muted); }
        .toki-stat-item .value { font-size: 15px; font-weight: 900; color: var(--toki-text); }

        .toki-pc .toki-card { border-radius: 8px; transition: all 0.2s; }
        @media (hover: hover) { .toki-pc .toki-card:hover { border-color: #0984e3; transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.1); } }
        .toki-pc .toki-actions { display: flex; gap: 10px; width: 100%; margin-top: 5px; }
        .toki-pc .toki-btn-main { flex: 1; }
        .toki-pc .toki-btn-sub { flex: 1; }
        .toki-pc .toki-btn-del { flex: 0 0 85px; background: var(--toki-delete-bg) !important; color: var(--toki-text-sub) !important; }
        .toki-pc .btn-import, .toki-pc .btn-export { background: #2d3436 !important; color: white !important; }
        .toki-pc .toki-title .title-text { flex: none; }
        .toki-pc #sortSelect { height: 32px; font-size: 13px; border-color: var(--toki-filter-border); transition: border-color 0.2s; }
        .toki-pc #sortSelect:focus { border-color: #0984e3; }

        .toki-mobile .toki-category-tabs { gap: 6px; padding: 4px; margin-bottom: 12px; border-radius: 10px; }
        .toki-mobile .toki-tab-btn { padding: 10px 4px; font-size: 13px; gap: 4px; border-radius: 8px; }
        .toki-mobile .tab-badge.has-up { font-size: 9.5px; padding: 1px 4px; }
        .toki-mobile .toki-stats-grid { grid-template-columns: repeat(4, 1fr); }
        .toki-mobile .toki-stat-item.total { grid-column: span 4; flex-direction: row; justify-content: space-between; padding: 12px 20px; }
        .toki-mobile .toki-control-bar { padding: 14px; margin: 10px 0; flex-direction: column; align-items: stretch; gap: 12px; border-radius: 12px; }
        .toki-mobile .toki-filter-bar { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
        .toki-mobile .toki-filter-btn, .toki-mobile .toki-mode-btn, .toki-mobile .toki-dropdown { width: 100%; justify-content: center; padding: 10px 0; font-size: 12px; }
        .toki-mobile #btnFilterReset { grid-column: span 1; }
        .toki-mobile #btnFilterMode { grid-column: span 1; }
        .toki-mobile .toki-dropdown { grid-column: span 2; }
        .toki-mobile .state-toggle { grid-column: span 1; }
        .toki-mobile #sortDirBtn .toki-icon-blue { color: #0984e3 !important; font-weight: 900; }

        .toki-mobile .toki-sort-row { display: flex; flex-direction: column; gap: 10px; padding-top: 5px; border-top: 1px dashed var(--toki-border); }
        .toki-mobile .toki-sort-main { display: flex; gap: 8px; align-items: center; }
        .toki-mobile #sortSelect { flex: 1; height: 44px; border-radius: 6px; border: 1px solid var(--toki-filter-border); background: var(--toki-bg-input); color: var(--toki-text); font-weight: bold; }
        .toki-mobile #sortDirBtn { width: 100px; height: 44px; margin-right: 0 !important; }
        .toki-mobile .toki-pin-group { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .toki-mobile .toki-pin-toggle { justify-content: center; padding: 12px; height: 48px; font-size: 12px; box-sizing: border-box; border-width: 2px; }
        .toki-mobile .toki-pin-toggle input { width: 18px; height: 18px; }
        .toki-mobile .toki-sync-group { display: flex; flex-direction: column; gap: 8px; }
        .toki-mobile .toki-action-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .toki-mobile .toki-action-row button { height: 48px; font-size: 13px; border-radius: 8px; font-weight: 800; border: none; color: white; cursor: pointer; }
        .toki-mobile .btn-import, .toki-mobile .btn-export { background: #2d3436 !important; }
        .toki-mobile #syncSettingsBtn { background: #4b6584 !important; }
        .toki-mobile #checkUpdatesBtn { box-shadow: 0 2px 5px rgba(9, 132, 227, 0.3); }
        .toki-mobile .toki-sync-group button { width: 100%; margin: 0; }
        .toki-mobile button, .toki-mobile .toki-btn, .toki-mobile .toki-pin-toggle, .toki-mobile select { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; touch-action: manipulation; transition: transform 0.2s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.2s ease; }
        @media (hover: none) {
            .toki-mobile button:active, .toki-mobile .toki-btn:active, .toki-mobile .toki-pin-toggle:active {
                transform: scale(0.95);
                opacity: 0.7;
                transition: transform 0.05s ease, opacity 0.05s ease;
            }
            .toki-scan-btn:active { transform: none; opacity: 1; } /* ScanBtn has its own JS driven scale */
        }
        
        .toki-scan-btn { transition: transform 0.4s cubic-bezier(0.25, 1, 0.5, 1), background-color 0.4s ease; will-change: transform; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; touch-action: manipulation; background-color: #0984e3 !important; }
        .toki-scan-btn.pressing { transform: scale(0.95); background-color: #0652dd !important; }
        .toki-scan-btn .scan-icon { display: inline-block; transition: transform 1s linear; }
        .toki-scan-btn.pressing .scan-icon { transform: rotate(360deg); }
        .toki-scan-btn.scanning .scan-icon { animation: toki-spin 1s linear infinite; }
        @keyframes toki-spin { 100% { transform: rotate(360deg); } }
        .toki-scan-btn .btn-text { display: inline-block; transition: opacity 0.2s ease; }
        .toki-scan-btn.fade-out .btn-text { opacity: 0; }

        .toki-mobile .toki-card { padding: 12px; border-radius: 12px; }
        .toki-mobile .toki-thumb { width: 75px; height: 100px; }
        .toki-mobile .toki-title { font-size: 16px; line-height: 1.4; }
        .toki-mobile .toki-actions { display: flex !important; gap: 8px !important; align-items: stretch !important; margin-top: 12px; }
        .toki-mobile .toki-actions .toki-btn { padding: 14px 0 !important; border-radius: 10px !important; font-size: 12px !important; height: 52px !important; display: flex !important; align-items: center !important; justify-content: center !important; margin: 0 !important; }
        .toki-mobile .toki-actions .toki-btn-main, .toki-mobile .toki-actions .toki-btn-sub { flex: 1 !important; }
        .toki-mobile .toki-actions .toki-btn-del { flex: 0 0 75px !important; background: var(--toki-delete-bg) !important; border: 1px solid var(--toki-border) !important; color: var(--toki-text-sub) !important; font-weight: bold; }
        .toki-mobile .toki-dropdown-menu { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 90%; max-width: 420px; max-height: 85vh; grid-template-columns: repeat(2, 1fr); gap: 12px; padding: 24px; border-radius: 24px; z-index: 2000000; box-shadow: 0 0 0 9999px rgba(0,0,0,0.75), 0 25px 50px rgba(0,0,0,0.5); overflow-y: auto; }
        .toki-mobile .toki-genre-item { padding: 14px 8px; font-size: 14px; border-radius: 10px; }
        .toki-mobile-close { grid-column: 1 / -1 !important; margin-top: 15px !important; background: #2d3436 !important; color: white !important; padding: 16px !important; border-radius: 12px !important; text-align: center !important; font-weight: 800 !important; font-size: 15px !important; box-shadow: 0 4px 10px rgba(0,0,0,0.2) !important; cursor: pointer; }

        .toki-sort-item { padding: 10px 15px; font-size: 13px; font-weight: 700; cursor: pointer; color: var(--toki-text-sub); border-radius: 6px; transition: 0.2s; }
        @media (hover: hover) { .toki-sort-item:hover { background: var(--toki-bg-sub); color: #0984e3; } }
        .toki-sort-item.active { background: #0984e3; color: white; }
        .toki-icon-blue { display: none; }
        .toki-title { display: flex; align-items: center; gap: 6px; word-break: keep-all; line-height: 1.4; }
        .toki-title .title-text { flex: 1; }

        .toki-search-wrap {
          position: relative;
          display: flex;
          align-items: center;
          background: var(--toki-bg-input);
          border: 1px solid var(--toki-filter-border);
          border-radius: 6px;
          padding: 0 10px;
          height: 34px;
          transition: border-color 0.2s, box-shadow 0.2s;
        }
        .toki-search-wrap:focus-within {
          border-color: #0984e3;
          box-shadow: 0 0 0 3px rgba(9, 132, 227, 0.15);
        }
        .toki-search-icon {
          font-size: 13px;
          color: var(--toki-text-muted);
          margin-right: 8px;
          user-select: none;
        }
        #toki-search-input {
          border: none;
          background: transparent;
          color: var(--toki-text);
          font-size: 13px;
          font-weight: 600;
          outline: none;
          width: 180px;
          padding: 0;
          height: 100%;
        }
        #toki-search-input::placeholder {
          color: var(--toki-text-muted);
          font-weight: 500;
        }
        .toki-search-clear {
          border: none;
          background: transparent;
          color: var(--toki-text-muted);
          font-size: 12px;
          font-weight: bold;
          cursor: pointer;
          padding: 0 4px;
          margin-left: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: color 0.2s;
        }
        @media (hover: hover) {
        .toki-search-clear:hover {
          color: #ff4757;
        }
        }

        .toki-mobile .toki-search-wrap {
          height: 44px;
          border-radius: 8px;
          margin-bottom: 8px;
          width: 100%;
          box-sizing: border-box;
        }
        .toki-mobile #toki-search-input {
          font-size: 14px;
          width: 100%;
        }
        .toki-mobile .toki-search-icon {
          font-size: 15px;
        }
        .toki-mobile .toki-search-clear {
          font-size: 14px;
          padding: 0 8px;
        }

        .my-local-fav-heart {
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          background: rgba(0, 0, 0, 0.4) !important;
          border-radius: 50% !important;
          width: 38px !important;
          height: 38px !important;
          padding: 0 !important;
          transition: background-color 0.2s, transform 0.2s !important;
          z-index: 10 !important;
        }
        @media (hover: hover) {
        .my-local-fav-heart:hover {
          background: rgba(0, 0, 0, 0.6) !important;
          transform: scale(1.1) !important;
        }
        }
        .my-local-fav-heart svg {
          transition: transform 0.2s, fill 0.2s, stroke 0.2s !important;
        }
        .my-local-fav-heart:active svg {
          transform: scale(0.8) !important;
        }

        .toki-category-tabs {
            display: flex;
            gap: 12px;
            margin-bottom: 20px;
            padding: 6px;
            background: var(--toki-bg-sub);
            border-radius: 12px;
            border: 1px solid var(--toki-border);
        }
        .toki-tab-btn {
            flex: 1;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 12px 16px;
            border: none;
            background: transparent;
            color: var(--toki-text-sub);
            font-size: 14.5px;
            font-weight: 800;
            cursor: pointer;
            border-radius: 9px;
            transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
        }
        @media (hover: hover) {
        .toki-tab-btn:hover {
            background: var(--toki-bg);
            color: var(--toki-text);
            transform: translateY(-1px);
        }
        }
        .toki-tab-btn.active {
            background: rgba(9, 132, 227, 0.12);
            color: #0984e3 !important;
            box-shadow: 0 4px 12px rgba(9, 132, 227, 0.2);
            border: 1px solid rgba(9, 132, 227, 0.4);
        }
        .tab-badge {
            display: none;
            font-size: 10px;
            font-weight: 900;
            padding: 2px 6px;
            border-radius: 10px;
            background: var(--toki-border);
            color: var(--toki-text-muted);
        }
        .tab-badge.has-up {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            background: #ff4757;
            color: white !important;
            font-size: 10.5px;
            border-radius: 10px;
            box-shadow: 0 2px 6px rgba(255, 71, 87, 0.4);
            animation: pulseUP 2s infinite;
        }
    `;
    document.head.appendChild(style);

        let currentPath = location.pathname;

    const observer = new MutationObserver(() => {
        clearTimeout(TokiStore.state.debounceTimer);
        TokiStore.state.debounceTimer = setTimeout(() => {
            const newPath = location.pathname;
            const isDetail = /^\/(manhwa|webtoon|novel)\/[^/]+$/i.test(newPath);

            if (newPath !== currentPath) {
                currentPath = newPath;
                TokiView.injectViewerUI();
                if (isDetail) TokiView.injectManhwaButton();
                if (newPath === '/favorites') TokiView.renderFavoritesPage();
                return;
            }

            if (isViewerPage()) {
                if (!isViewerUIApplied()) TokiView.injectViewerUI();
            } else if (isDetail) {
                if (!document.getElementById(ID_MANHWA_BTN)) TokiView.injectManhwaButton();
            } else if (newPath === '/favorites') {
                const dirty = TokiStorage.getItem(DIRTY_KEY);
                if (!document.getElementById(ID_BOOKMARKS_WRAPPER) || dirty !== '0') {
                    TokiView.renderFavoritesPage();
                }
            }
        }, 150);
    });

    observer.observe(document.body, { childList: true, subtree: true });

    document.addEventListener('click', (e) => {
        const genreDropdown = document.getElementById('genreDropdown');
        const genreBtn = document.getElementById('btnFilterGenre');
        const sortDropdown = document.getElementById('sortDropdown');
        const sortBtn = document.getElementById('btnSortSelect');

        if (genreDropdown && genreBtn && !genreDropdown.contains(e.target) && e.target !== genreBtn) {
            genreDropdown.classList.remove('show');
        }
        if (sortDropdown && sortBtn && !sortDropdown.contains(e.target) && e.target !== sortBtn) {
            sortDropdown.classList.remove('show');
        }
    });

    TokiView.injectViewerUI();
    if (/^\/(manhwa|webtoon|novel)\/[^/]+$/i.test(location.pathname)) TokiView.injectManhwaButton();
    if (location.pathname === '/favorites') await TokiView.renderFavoritesPage();
    }
};


    TokiView.showRecoveryModal = async function(id, category, btnElement) {
        const marks = TokiStore.getBookmarks();
        const m = marks[category] && marks[category][id];
        if (!m) return;

        const cleanTitle = TokiParser.getCleanTitle(m.title);

        const originalBtnText = btnElement ? btnElement.innerHTML : '';
        if (btnElement) {
            btnElement.innerHTML = `<span class="toki-spinner" style="width:14px;height:14px;border-width:2px;display:inline-block;vertical-align:middle;margin-right:5px;border-top-color:white;border-left-color:white;"></span>검색 중...`;
            btnElement.style.pointerEvents = 'none';
            btnElement.style.opacity = '0.7';
        }

        try {
            let results = [];
            
            const exactQuery = cleanTitle.replace(/\s+/g, '_');
            results = await TokiParser.searchSeries(exactQuery, category, 'exact', true);

            if (results.length === 0) {
                results = await TokiParser.searchSeries(cleanTitle, category, '', true);
            }

            if (results.length === 0) {
                const tokens = cleanTitle.split(/\s+/);
                while (tokens.length > 1 && results.length === 0) {
                    tokens.pop();
                    results = await TokiParser.searchSeries(tokens.join(' '), category, '', true);
                }
            }

            if (btnElement) {
                btnElement.innerHTML = originalBtnText;
                btnElement.style.pointerEvents = 'auto';
                btnElement.style.opacity = '1';
            }

            let modal = document.getElementById('toki-recovery-modal-wrap');
            if (modal) modal.remove();
            
            modal = document.createElement('div');
            modal.id = 'toki-recovery-modal-wrap';
            modal.className = 'toki-modal-backdrop';
            modal.innerHTML = `
                <div class="toki-recovery-modal">
                    <div class="toki-modal-title">주소 복구 (데이터 승계)</div>
                    <div class="toki-modal-desc">
                        <strong>${m.title}</strong><br>
                        승계할 작품을 선택해주세요.
                    </div>
                    <div id="toki-recovery-results" style="max-height: 300px; overflow-y: auto; overflow-x: hidden; margin-bottom: 20px; padding: 2px;">
                        <div class="toki-spinner"></div>
                    </div>
                    <div class="toki-modal-btns">
                        <button id="toki-recovery-close-btn" class="toki-modal-btn cancel">닫기</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            document.getElementById('toki-recovery-close-btn').addEventListener('click', () => {
                const m = document.getElementById('toki-recovery-modal-wrap');
                if (m) m.remove();
            });

            let resultsHtml = '';
            if (results.length === 0) {
                resultsHtml = `<div style="text-align:center; padding: 20px; color:var(--toki-text-sub);">검색 결과가 없습니다.<br>제목이 완전히 변경된 경우 새로 북마크해주세요.</div>`;
            } else {
                results.forEach(r => {
                    const encodedUrl = encodeURIComponent(r.url);
                    const kindHtml = r.kind ? `<span style="font-size:10px; background:#0984e3; color:white; border-radius:4px; padding:2px 5px; margin-right:6px; font-weight:800; display:inline-block; vertical-align:middle; line-height:1;">${r.kind}</span>` : '';
                    const genreHtml = r.genre ? `<div style="font-size:11px; color:var(--toki-text-sub); margin-bottom:4px; word-break:keep-all;">${r.genre}</div>` : '';
                    const paidHtml = (r.paidEpsLength && r.paidEpsLength > 0) ? `<div style="font-size:11px; color:#ff7675; font-weight:bold; margin-bottom:4px;">[🔒 유료 대기: ${r.paidEpsLength}개]</div>` : '';
                    const epHtml = r.ep ? `<strong style="font-size:11px; color:#ff4757;">📡 업데이트: ${r.ep}</strong>` : '';

                    resultsHtml += `
                        <div class="toki-recovery-item" data-url="${encodedUrl}" style="align-items:center;">
                            <div style="width:65px; height:90px; border-radius:6px; overflow:hidden; flex-shrink:0; background:var(--toki-border); box-shadow:0 2px 4px rgba(0,0,0,0.15);">
                                ${r.thumb ? `<img src="${r.thumb}" style="width:100%; height:100%; object-fit:cover;">` : ''}
                            </div>
                            <div style="display:flex; flex-direction:column; justify-content:center; flex-grow:1;">
                                <div style="font-weight:bold; font-size:15px; color:var(--toki-text); margin-bottom:6px; line-height:1.4;">
                                    ${kindHtml}<span style="word-break:keep-all; vertical-align:middle;">${r.title}</span>
                                </div>
                                ${genreHtml}
                                ${paidHtml}
                                <div style="display:flex; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:4px;">
                                    ${epHtml}
                                </div>
                                <div style="font-size:12px; color:#ff4757; font-weight:bold;">↳ 이 작품으로 데이터 승계 ➔</div>
                            </div>
                        </div>
                    `;
                });
            }
            document.getElementById('toki-recovery-results').innerHTML = resultsHtml;
            
            document.querySelectorAll('.toki-recovery-item').forEach(item => {
                item.addEventListener('click', () => {
                    if (typeof TokiView.performMigration === 'function') {
                        TokiView.performMigration(id, category, item.getAttribute('data-url'));
                    }
                });
            });

        } catch (e) {
            document.getElementById('toki-recovery-results').innerHTML = `<div style="text-align:center; color:#ff4757; padding: 20px;">검색 중 오류가 발생했습니다.</div>`;
        }
    };

    TokiView.performMigration = async function(oldId, category, encodedNewUrl, btnElement = null) {
        const newUrl = decodeURIComponent(encodedNewUrl);
        const marks = TokiStore.getBookmarks();
        const oldM = marks[category] && marks[category][oldId];
        if (!oldM) return;

        const confirmed = await TokiUI.confirm('주소 복구 (데이터 승계)', '기존 열람 기록을 이 작품으로 승계하시겠습니까?');
        if (!confirmed) return;

        const resultsContainer = document.getElementById('toki-recovery-results');
        if (resultsContainer) {
            resultsContainer.innerHTML = `
                <div class="toki-spinner"></div>
                <div style="text-align:center; color:var(--toki-text-sub); font-size:13px;">에피소드 링크 재매핑 중...</div>
            `;
        }

        try {
            const res = await fetch(newUrl);
            const text = await res.text();
            const parser = new DOMParser();
            const doc = parser.parseFromString(text, 'text/html');

            const newIdMatch = newUrl.match(new RegExp(`/${category}/([0-9]+)`));
            if (!newIdMatch) throw new Error("Invalid new URL format");
            const newId = newIdMatch[1];

            const newM = JSON.parse(JSON.stringify(oldM));
            newM.id = newId;
            newM.url = newUrl;
            newM.isMissing = false;
            
            const oldLatestEp = newM.latestEp;
            await TokiParser.parseSeriesPage(doc, text, category, newM, 'force');
            if (newM.latestEp !== oldLatestEp) {
                newM.latestUpdatedAt = Date.now();
            }
            
            const freshMarks = TokiStore.getBookmarks();
            if (!freshMarks[category]) freshMarks[category] = {};
            freshMarks[category][newId] = newM;
            if (newId !== oldId) {
                delete freshMarks[category][oldId];
            }
            
            TokiStore.saveBookmarks(freshMarks);
            document.getElementById('toki-recovery-modal-wrap').remove();
            
            if (typeof TokiView.renderFavoritesList === 'function') TokiView.renderFavoritesList();
            
            const toast = document.createElement('div');
            toast.className = 'toki-toast success';
            toast.innerText = '성공적으로 복구되었습니다!';
            let container = document.getElementById('toki-toast-container');
            if (!container) {
                container = document.createElement('div');
                container.id = 'toki-toast-container';
                document.body.appendChild(container);
            }
            container.appendChild(toast);
            setTimeout(() => {
                toast.classList.add('hiding');
                setTimeout(() => toast.remove(), 200);
            }, 3000);

        } catch (e) {
            console.error(e);
            resultsContainer.innerHTML = `<div style="text-align:center; color:#ff4757; padding: 20px;">승계 처리 중 오류가 발생했습니다.</div>`;
        }
    };

    const TokiStorage = {
        getItem: key => GM_getValue(key, null),
        setItem: GM_setValue,
        removeItem: GM_deleteValue
    };

    const STORAGE_KEY = 'toki_bookmarks';
    const PREF_KEY = 'toki_sort_pref';
    const PIN_UP_KEY = 'toki_pin_up';
    const PIN_CLR_KEY = 'toki_pin_clr';
    const SORT_ASC_KEY = 'toki_sort_asc';
    const SCAN_QUEUE_KEY = 'toki_scan_queue';
    const SYNC_AT_KEY = 'toki_last_sync_at';
    const REMOTE_AT_KEY = 'toki_last_remote_at';
    const DIRTY_KEY = 'toki_dirty_count';
    
    let pushDebounceTimer = null;
    TokiScanner.syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('toki_update_sync') : null;

    const ID_BOOKMARKS_WRAPPER = 'my-local-bookmarks';
    const ID_MANHWA_BTN = 'my-local-btn';
    const ID_VIEWER_UI = 'toki-go-bookmark';

    TokiStore.state = {
        filters: { states: [], genres: [] },
        filterMode: 'AND',
        searchQuery: '',
        activeTab: (() => {
            const saved = TokiStorage.getItem('toki_fav_last_tab');
            return (saved && saved !== 'all') ? saved : 'manhwa';
        })(),
        isScanning: false,
        isSyncing: false,
        btnTimeout: null,
        debounceTimer: null,
        isPushing: false
    };

    const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);

    const TokiParser = {
        getEffectiveTime: (m) => Math.max(
            m.exactUpdatedAt || 0, 
            m.parsedUpdatedAt || 0, 
            m.latestUpdatedAt || 0, 
            m.lastReadAt || 0, 
            m.addedAt || 0
        ),

        formatDateTime: (ts) => {
            if (!ts) return "";
            const d = new Date(ts + 9 * 60 * 60 * 1000);
            const pad = n => n.toString().padStart(2, '0');
            return `${String(d.getUTCFullYear()).slice(2)}.${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
        },

        getCategoryFromUrl: (url) => {
            if (!url) return 'manhwa';
            const m = url.match(/\/(manhwa|webtoon|novel)\//i) || url.match(/\/(manhwa|webtoon|novel)$/i);
            return m ? m[1].toLowerCase() : 'manhwa';
        },

        extractAuthor: (htmlString, docTitle) => {
            let rawTitle = docTitle || "";
            if (htmlString) {
                const titleMatch = htmlString.match(/<title>([^<]+)<\/title>/i);
                if (titleMatch) rawTitle = titleMatch[1];
            }
            const match = rawTitle.match(/^(.*?)\s*-\s*([^|]+?)\s*\|\s*뉴토끼$/);
            if (match) {
                const candidate = match[2].trim();
                return /화$|프롤로그|완결|단편|예고편|^\d/.test(candidate) ? "" : candidate;
            }
            return "";
        },

        getCleanTitle: title => {
            if (!title) return "";
            return title.replace(/\[단독\]|\(완결\)|\[.*?\]|\(.*?\)/g, '').trim().split(/\s+/).slice(0, 3).join(' ');
        },

        getNormalizedPath: (url) => {
            if (!url || typeof url !== 'string') return "";
            try {
                const parsed = new URL(url, location.origin);
                return parsed.pathname.replace(/\/$/, "");
            } catch(e) {
                return url.split('?')[0].split('#')[0].replace(/\/$/, "");
            }
        },

        getRelativeUrl: (url) => {
            if (!url || typeof url !== 'string') return url;
            try {
                if (url.startsWith('http')) {
                    const parsed = new URL(url);
                    if (parsed.hostname === location.hostname) {
                        return parsed.pathname + parsed.search + parsed.hash;
                    }
                }
            } catch(e) {}
            return url;
        },

        ensureStructure: (data) => {
            if (!data || typeof data !== 'object' || Array.isArray(data)) {
                return { manhwa: {}, webtoon: {}, novel: {} };
            }
            const cleanUrls = (obj) => {
                if (!obj) return;
                for (const k in obj) {
                    const item = obj[k];
                    if (item && typeof item === 'object') {
                        ['url', 'firstEpLink', 'lastReadEpLink', 'nextEpLink', 'thumb'].forEach(prop => {
                            if (item[prop]) item[prop] = TokiParser.getRelativeUrl(item[prop]);
                        });
                    }
                }
            };
            const result = {
                manhwa: data.manhwa || {},
                webtoon: data.webtoon || {},
                novel: data.novel || {}
            };
            cleanUrls(result.manhwa);
            cleanUrls(result.webtoon);
            cleanUrls(result.novel);
            return result;
        },

        validateSchema: data => {
            if (!data || typeof data !== 'object') return false;
            return ['manhwa', 'webtoon', 'novel'].some(k => k in data && typeof data[k] === 'object' && !Array.isArray(data[k]));
        },

        searchSeries: async function(query, category, matchType = '', fetchDetails = true) {
            const searchUrl = `/search?q=${encodeURIComponent(query)}&kind=${category}${matchType ? '&match=' + matchType : ''}`;
            const res = await fetch(searchUrl);
            const text = await res.text();
            const doc = new DOMParser().parseFromString(text, 'text/html');
            const cards = doc.querySelectorAll('a[href*="/' + category + '/"]');
            
            const found = [];
            const uniqueUrls = new Set();
            cards.forEach(a => {
                const url = a.getAttribute('href');
                if (uniqueUrls.has(url)) return;
                const segments = url.split('/').filter(Boolean);
                if (segments.length > 2) return;
                const titleEl = a.querySelector('.title, .post-title, strong, h3, .search-title, .subject') || a;
                let titleText = titleEl.textContent.trim();
                if (!titleText) return;

                const imgNode = a.querySelector('img.search-thumb-img') || a.querySelector('img:not(.platform-icon)') || a.querySelector('img');
                const thumb = imgNode ? (imgNode.getAttribute('src') || imgNode.getAttribute('data-src')) : '';

                const kindBadge = a.querySelector('.kind-badge');
                const kind = kindBadge ? kindBadge.textContent.trim() : '';

                const genreEl = a.querySelector('.genre');
                const genre = genreEl ? genreEl.textContent.trim() : '';

                const epEl = a.querySelector('.ep');
                const ep = epEl ? epEl.textContent.trim() : '';

                uniqueUrls.add(url);
                found.push({ url, title: titleText, thumb, kind, genre, ep });
            });
            
            if (fetchDetails) {
                const fetchPromises = found.slice(0, 5).map(async (r) => {
                    try {
                        const pageRes = await fetch(r.url);
                        const pageText = await pageRes.text();
                        const pageDoc = new DOMParser().parseFromString(pageText, 'text/html');
                        
                        const tempM = {};
                        await TokiParser.parseSeriesPage(pageDoc, pageText, category, tempM, 'force');
                        
                        r.ep = tempM.latestEp || '';
                        r.paidEpsLength = tempM.paidEps?.length || 0;
                        if (tempM.genres) r.genre = tempM.genres;
                    } catch(e) {}
                });
                await Promise.all(fetchPromises);
            }
            
            return found;
        },

        findFallbackNextEp: function(allEps, epList, targetEpText, getNodeText) {
            const epIdx = allEps.findIndex(el => getNodeText(el) === targetEpText);
            const epSet = new Set(epList);
            const fallbackEp = epIdx > 0 
                ? allEps.slice(0, epIdx).reverse().find(el => epSet.has(el)) 
                : null;

            let nextEpLink = null;
            if (fallbackEp) {
                if (fallbackEp.classList.contains('is-disabled') || fallbackEp.getAttribute('aria-disabled') === 'true') {
                    nextEpLink = '#disabled';
                } else {
                    nextEpLink = fallbackEp.getAttribute('href');
                }
            }

            return {
                nextEp: fallbackEp ? getNodeText(fallbackEp) : null,
                nextEpLink: nextEpLink
            };
        },

        fetchAllEpisodeElementsAsync: async function(doc) {
            let allElements = Array.from(doc.querySelectorAll('.ep-list-v2 .ep-row-v2-link, .nd-ep-list .nd-ep-row-link, .ep-row-v2-link, .novel-eps li a, .serial-list .list-item a.item-subject, .list-wrap .list-item a.item-subject'));
            
            const pagerLinks = Array.from(doc.querySelectorAll('.pager-window--desktop a.pager-num, .serial-page a, .list-page a, ul.pagination a, .pagination a'))
                .map(a => a.href)
                .filter(href => href !== window.location.href && !href.endsWith('#disabled') && !href.endsWith('#'));

            const uniquePagerLinks = [...new Set(pagerLinks)];
            
            for (const url of uniquePagerLinks) {
                try {
                    const response = await fetch(url);
                    if (!response.ok) continue;
                    const htmlText = await response.text();
                    const pageDoc = new DOMParser().parseFromString(htmlText, 'text/html');
                    const elements = Array.from(pageDoc.querySelectorAll('.ep-list-v2 .ep-row-v2-link, .nd-ep-list .nd-ep-row-link, .ep-row-v2-link, .novel-eps li a, .serial-list .list-item a.item-subject, .list-wrap .list-item a.item-subject'));
                    allElements = allElements.concat(elements);
                    await new Promise(resolve => setTimeout(resolve, 300));
                } catch (e) {
                    console.error('Failed to fetch pagination:', e);
                }
            }
            
            const seenHref = new Set();
            const uniqueElements = allElements.filter(el => {
                const href = el.getAttribute('href');
                if (!href || seenHref.has(href)) return false;
                seenHref.add(href);
                return true;
            });
            
            return uniqueElements.sort((a, b) => {
                const getNo = el => {
                    const noEl = el.querySelector('.ep-row-v2-no, .ne-num, .nd-ep-num, .wr-num') || el.closest('.list-item')?.querySelector('.wr-num');
                    if (noEl) return parseInt(noEl.textContent.trim(), 10) || 0;
                    const text = el.querySelector('.ep-row-v2-title strong, .ne-title, .nd-ep-row strong, .item-subject')?.textContent || el.textContent;
                    const match = text.match(/(\d+)/);
                    return match ? parseInt(match[0], 10) : 0;
                };
                return getNo(b) - getNo(a);
            });
        },

        parseSeriesPage: async function(doc, text, category, m, scanType = 'force') {
            const allEps = await TokiParser.fetchAllEpisodeElementsAsync(doc);
            const epList = allEps.filter(el => !el.querySelector('.ep-price-badge, .ne-price-badge') && !el.textContent.includes('🔒'));
            const paidEpsList = allEps.filter(el => el.querySelector('.ep-price-badge, .ne-price-badge') || el.textContent.includes('🔒'));
            const genreEls = doc.querySelectorAll('.hero-v2-tags .hero-v2-tag, .nd-tags .nd-tag, .nd-genres .nd-genre');

            if (typeof parseStatus === 'function') m.status = parseStatus(doc);
            m.lastScannedAt = Date.now();
            if (!m.genres && genreEls.length > 0) {
                m.genres = Array.from(genreEls).map(el => el.innerText.trim().replace(/\s+/g, '')).join(' ');
            } else if (!m.genres) {
                const legacyGenreRow = Array.from(doc.querySelectorAll('.theme-detail-info-row')).find(r => r.innerText.includes('장르'));
                if (legacyGenreRow) {
                    const val = legacyGenreRow.querySelector('.theme-detail-info-value');
                    if (val) m.genres = val.innerText.trim();
                }
            }

            if (!m.author) m.author = TokiParser.extractAuthor(text, doc.title);

            const getEpNode = (el) => {
                if (category === 'novel') return el.querySelector('.ne-title') || el.querySelector('.ne-num') || el;
                return el.querySelector('.ne-title, .ep-row-v2-title strong, .nd-ep-row strong, .ep-row-v2-link strong, .ne-num, .ep-row-v2-title, .item-subject') || el;
            };

            const exShortEp = (str) => typeof TokiParser.extractShortEp === 'function' ? TokiParser.extractShortEp(str) : str;
            const fetchedPaidEps = paidEpsList.map(el => exShortEp(getEpNode(el).textContent));
            
            const firstEpBtn = doc.querySelector('.cta-ghost, .nd-first-ep, .nd-actions .btn--primary, .theme-detail-actions button[onclick*="location.href"]');
            if (firstEpBtn) {
                const onclickAttr = firstEpBtn.getAttribute('onclick');
                const onclickMatch = onclickAttr ? onclickAttr.match(/location\.href\s*=\s*['"]([^'"]+)['"]/) : null;
                m.firstEpLink = onclickMatch ? onclickMatch[1] : firstEpBtn.getAttribute('href');
            } else if (allEps.length > 0) {
                m.firstEpLink = allEps[allEps.length - 1].getAttribute('href');
            }

            let hasNewEp = false;

            if (epList.length > 0) {
                const epNode = getEpNode(epList[0]);
                const fetchedLatestEp = epNode ? exShortEp(epNode.textContent) : '';
                const fetchedLatestLink = epList[0].getAttribute('href');
                const latestDateEl = epList[0].querySelector('.ep-row-v2-date, .nd-ep-row-date, .ne-date, .wr-date') || epList[0].closest('.list-item')?.querySelector('.wr-date');
                const fetchedDate = latestDateEl ? latestDateEl.innerText.trim() : '';

                let newParsedDate = typeof parseSiteDateToTimestamp === 'function' ? parseSiteDateToTimestamp(fetchedDate) : 0;
                let exactTime = null;
                if (typeof TokiParser.parseExactUpdatedAt === 'function') exactTime = TokiParser.parseExactUpdatedAt(newParsedDate);
                if (exactTime) newParsedDate = exactTime;

                const isNewEp = (fetchedLatestEp !== m.latestEp);
                const isPaidToFree = isNewEp && m.paidEps && m.paidEps.includes(fetchedLatestEp);

                if (isPaidToFree) m.paidToFreeTransitionAt = Date.now();
                m.paidEps = fetchedPaidEps;

                if (scanType === 'force' || isNewEp || !m.exactUpdatedAt) {
                    m.latestEp = fetchedLatestEp;
                    m.exactUpdatedAt = exactTime !== null ? exactTime : 0;
                    m.parsedUpdatedAt = newParsedDate;
                    
                    if (isNewEp) hasNewEp = true;
                }

                if (m.lastReadEpLink || m.lastReadEp) {
                    const findEpIndex = (list) => {
                        let idx = -1;
                        if (m.lastReadEpLink) {
                            idx = list.findIndex(el => {
                                const href = el.getAttribute('href');
                                return href && TokiParser.getNormalizedPath(href) === TokiParser.getNormalizedPath(m.lastReadEpLink);
                            });
                        }
                        if (idx === -1 && m.lastReadEp) {
                            idx = list.findIndex(el => exShortEp(getEpNode(el).textContent) === m.lastReadEp);
                        }
                        return idx;
                    };

                    const allEpsIdx = findEpIndex(allEps);
                    if (allEpsIdx !== -1) {
                        m.lastReadEp = exShortEp(getEpNode(allEps[allEpsIdx]).textContent);
                        m.lastReadEpLink = allEps[allEpsIdx].getAttribute('href');
                    }

                    const freeLastIdx = findEpIndex(epList);

                    if (freeLastIdx > 0) {
                        const nextEl = epList[freeLastIdx - 1];
                        m.nextEp = exShortEp(getEpNode(nextEl).textContent);
                        const href = nextEl.getAttribute('href');
                        m.nextEpLink = (nextEl.classList.contains('is-disabled') || nextEl.getAttribute('aria-disabled') === 'true') ? '#disabled' : href;
                    } else if (freeLastIdx === 0) {
                        m.nextEp = null; 
                        m.nextEpLink = null;
                    } else if (freeLastIdx === -1 && m.lastReadEp) {
                        const fallback = TokiParser.findFallbackNextEp(allEps, epList, m.lastReadEp, el => exShortEp(getEpNode(el).textContent));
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
            
            const thumbEl = doc.querySelector('.hero-v2-thumb img, .nd-thumb img');
            let newThumb = '';
            if (thumbEl) {
                newThumb = thumbEl.getAttribute('src') || thumbEl.getAttribute('data-src') || '';
            }
            if (!newThumb) {
                const metaOg = doc.querySelector('meta[property=\"og:image\"]');
                if (metaOg) newThumb = metaOg.getAttribute('content') || '';
            }
            if (newThumb && !newThumb.startsWith('data:')) {
                if (newThumb.startsWith('//')) {
                    newThumb = 'https:' + newThumb;
                } else if (newThumb.startsWith('/')) {
                    newThumb = new URL(newThumb, location.origin).href;
                }
                if (m.thumb !== newThumb) m.thumb = newThumb;
            }
            
            return hasNewEp;
        }
    };

    

    const TokiUI = {
        toast: function(msg, type = 'default') {
            let container = document.getElementById('toki-toast-container');
            if (!container) {
                container = document.createElement('div');
                container.id = 'toki-toast-container';
                document.body.appendChild(container);
            }
            const toast = document.createElement('div');
            toast.className = `toki-toast ${type}`;
            toast.innerText = msg;
            container.appendChild(toast);
            setTimeout(() => {
                toast.classList.add('hiding');
                setTimeout(() => toast.remove(), 200);
            }, 2500);
        },
        confirm: function(title, desc = "") {
            return new Promise(resolve => {
                const backdrop = document.createElement('div');
                backdrop.className = 'toki-modal-backdrop';
                backdrop.innerHTML = `
                    <div class="toki-modal">
                        <div class="toki-modal-title">${title}</div>
                        ${desc ? `<div class="toki-modal-desc">${desc}</div>` : ''}
                        <div class="toki-modal-btns">
                            <button class="toki-modal-btn cancel" id="toki-modal-cancel">취소</button>
                            <button class="toki-modal-btn confirm" id="toki-modal-ok">확인</button>
                        </div>
                    </div>
                `;
                document.body.appendChild(backdrop);
                backdrop.querySelector('#toki-modal-ok').onclick = () => { backdrop.remove(); resolve(true); };
                backdrop.querySelector('#toki-modal-cancel').onclick = () => { backdrop.remove(); resolve(false); };
            });
        },
        importDialog: function() {
            return new Promise(resolve => {
                const backdrop = document.createElement('div');
                backdrop.className = 'toki-modal-backdrop';
                backdrop.innerHTML = `
                    <div class="toki-modal" style="width:360px;">
                        <div class="toki-modal-title">가져오기 설정</div>
                        <div class="toki-modal-desc">
                            <b>병합</b>: 기존 북마크를 유지하며 합침<br>
                            <b>덮어쓰기</b>: 기존 북마크를 모두 삭제함
                        </div>
                        <div class="toki-modal-btns" style="flex-direction:column;">
                            <button class="toki-modal-btn primary" id="toki-import-merge">기존 데이터에 병합</button>
                            <button class="toki-modal-btn confirm" id="toki-import-overwrite">기존 데이터 덮어쓰기</button>
                            <button class="toki-modal-btn cancel" id="toki-import-cancel">취소</button>
                        </div>
                    </div>
                `;
                document.body.appendChild(backdrop);
                backdrop.querySelector('#toki-import-merge').onclick = () => { backdrop.remove(); resolve('merge'); };
                backdrop.querySelector('#toki-import-overwrite').onclick = () => { backdrop.remove(); resolve('overwrite'); };
                backdrop.querySelector('#toki-import-cancel').onclick = () => { backdrop.remove(); resolve(null); };
            });
        }
    };

    const TokiDBMapper = {
        serialize: function(data) {
            const categories = ['manhwa', 'webtoon', 'novel'];
            const serialized = { manhwa: {}, webtoon: {}, novel: {} };

            for (const cat of categories) {
                const catData = data[cat] || {};
                for (const workId in catData) {
                    const runtimeObj = catData[workId];
                    if (!runtimeObj) continue;

                    const extractId = (link) => link ? link.split('/').pop() : undefined;

                    const storedObj = {
                        title: runtimeObj.title,
                        author: runtimeObj.author || undefined,
                        genres: runtimeObj.genres || undefined,
                        thumb: runtimeObj.thumb || undefined,
                        status: runtimeObj.status,
                        
                        firstEpId: extractId(runtimeObj.firstEpLink),
                        latestEp: runtimeObj.latestEp,
                        
                        lastReadEp: runtimeObj.lastReadEp || undefined,
                        lastReadEpId: runtimeObj.lastReadEpLink ? extractId(runtimeObj.lastReadEpLink) : undefined,
                        nextEp: runtimeObj.nextEp || undefined,
                        nextEpId: runtimeObj.nextEpLink ? extractId(runtimeObj.nextEpLink) : undefined,
                        
                        addedAt: runtimeObj.addedAt,
                        lastReadAt: runtimeObj.lastReadAt || undefined,
                        lastScannedAt: runtimeObj.lastScannedAt,
                        latestUpdatedAt: runtimeObj.latestUpdatedAt,
                        updatedAt: runtimeObj.exactUpdatedAt || runtimeObj.parsedUpdatedAt || 0,
                        
                        paidEps: (runtimeObj.paidEps && runtimeObj.paidEps.length > 0) ? runtimeObj.paidEps : undefined,
                        paidToFreeAt: runtimeObj.paidToFreeTransitionAt || undefined,
                        isMissing: runtimeObj.isMissing || undefined
                    };
                    
                    Object.keys(storedObj).forEach(key => storedObj[key] === undefined && delete storedObj[key]);

                    serialized[cat][workId] = storedObj;
                }
            }
            return serialized;
        },

        deserialize: function(storedData) {
            if (!storedData || typeof storedData !== 'object') {
                return { manhwa: {}, webtoon: {}, novel: {} };
            }

            const categories = ['manhwa', 'webtoon', 'novel'];
            const deserialized = { manhwa: {}, webtoon: {}, novel: {} };

            for (const cat of categories) {
                const catData = storedData[cat] || {};
                for (const workId in catData) {
                    const storedObj = catData[workId];
                    if (!storedObj) continue;

                    if ('url' in storedObj || 'id' in storedObj) {
                        deserialized[cat][workId] = storedObj;
                        continue;
                    }

                    const getFullLink = (epId) => {
                        if (epId === '#disabled') return '#disabled';
                        return epId ? `/${cat}/${workId}/${epId}` : null;
                    };

                    const runtimeObj = {
                        id: workId,
                        title: storedObj.title,
                        author: storedObj.author || "",
                        genres: storedObj.genres || "",
                        url: `/${cat}/${workId}`,
                        thumb: storedObj.thumb || "",
                        latestEp: storedObj.latestEp,
                        firstEpLink: getFullLink(storedObj.firstEpId),
                        lastReadEp: storedObj.lastReadEp || null,
                        lastReadEpLink: getFullLink(storedObj.lastReadEpId),
                        lastReadAt: storedObj.lastReadAt || null,
                        nextEp: storedObj.nextEp || null,
                        nextEpLink: getFullLink(storedObj.nextEpId),
                        addedAt: storedObj.addedAt,
                        latestUpdatedAt: storedObj.latestUpdatedAt,
                        exactUpdatedAt: storedObj.updatedAt || 0,
                        parsedUpdatedAt: storedObj.updatedAt || 0,
                        status: storedObj.status,
                        lastScannedAt: storedObj.lastScannedAt || null,
                        paidEps: storedObj.paidEps || [],
                        paidToFreeTransitionAt: storedObj.paidToFreeAt || 0,
                        isMissing: storedObj.isMissing || false
                    };

                    deserialized[cat][workId] = runtimeObj;
                }
            }
            return deserialized;
        }
    };

    TokiStore.getBookmarks = function() {
        try {
            const raw = TokiStorage.getItem(STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : null;
            const mapped = TokiDBMapper.deserialize(parsed);
            return TokiParser.ensureStructure(mapped);
        } catch (e) {
            return { manhwa: {}, webtoon: {}, novel: {} };
        }
    }

    TokiStore.saveBookmarks = function(data, opts) {
        const newStructured = TokiParser.ensureStructure(data);
        const oldRaw = TokiStorage.getItem(STORAGE_KEY);
        let hasCoreChanges = false;

        if (oldRaw && !(opts && opts.silent)) {
            try {
                const parsedOld = JSON.parse(oldRaw);
                const oldDeserialized = TokiDBMapper.deserialize(parsedOld);
                const oldStructured = TokiParser.ensureStructure(oldDeserialized);
                const categories = ['manhwa', 'webtoon', 'novel'];
                
                for (const cat of categories) {
                    const oldCat = oldStructured[cat] || {};
                    const newCat = newStructured[cat] || {};
                    const oldKeys = Object.keys(oldCat);
                    const newKeys = Object.keys(newCat);

                    if (oldKeys.length !== newKeys.length) {
                        hasCoreChanges = true;
                        break;
                    }

                    for (const id of newKeys) {
                        if (!oldCat[id]) {
                            hasCoreChanges = true;
                            break;
                        }

                        const oldItem = oldCat[id];
                        const newItem = newCat[id];

                        if (
                            oldItem.title !== newItem.title ||
                            oldItem.author !== newItem.author ||
                            oldItem.status !== newItem.status ||
                            oldItem.lastReadEp !== newItem.lastReadEp ||
                            oldItem.lastReadEpLink !== newItem.lastReadEpLink ||
                            oldItem.latestEp !== newItem.latestEp ||

                            oldItem.nextEp !== newItem.nextEp ||
                            oldItem.nextEpLink !== newItem.nextEpLink ||
                            oldItem.url !== newItem.url ||
                            oldItem.firstEpLink !== newItem.firstEpLink
                        ) {
                            hasCoreChanges = true;
                            break;
                        }
                    }
                    if (hasCoreChanges) break;
                }
            } catch (diffErr) {
                console.error('Diff calculation failed:', diffErr);
                hasCoreChanges = true;
            }
        } else if (!oldRaw) {
            hasCoreChanges = true;
        }

        const serialized = TokiDBMapper.serialize(newStructured);
        TokiStorage.setItem(STORAGE_KEY, JSON.stringify(serialized));

        if (hasCoreChanges && !(opts && opts.silent)) {
            const dc = parseInt(TokiStorage.getItem(DIRTY_KEY) || '0');
            TokiStorage.setItem(DIRTY_KEY, (dc + 1).toString());
            TokiStorage.setItem('toki_unpushed_changes', 'true');
            if (typeof TokiGist !== 'undefined' && TokiGist.isFallbackMode()) {
                TokiStorage.setItem('toki_offline_dirty', 'true');
            }
        }
    }

    TokiStore.getPref = function() { 
        return TokiStorage.getItem(PREF_KEY) || 'siteUpdateDesc'; 
    }

    // Base64 obfuscation for token fallback safety
    const TokiCrypt = {
        encrypt: function(text) {
            if (!text) return '';
            try { return btoa(text); } catch(e) { return ''; }
        },
        decrypt: function(encoded) {
            if (!encoded) return '';
            try { 
                const decoded = atob(encoded);
                if (/[^\x20-\x7E]/.test(decoded)) return '';
                return decoded;
            } catch(e) { return ''; }
        }
    };

    const TokiGist = {
        _executeLocked: async function(operationName, taskCallback) {
            if (!navigator.locks) {
                return await taskCallback();
            }
            return await navigator.locks.request('toki_global_sync_lock', { mode: 'exclusive', ifAvailable: true }, async (lock) => {
                if (!lock) {
                    console.warn(`[Sync] ${operationName} is blocked by another process.`);
                    return false;
                }
                return await taskCallback();
            });
        },
        getToken: () => TokiCrypt.decrypt(TokiStorage.getItem('toki_gh_token')),
        getGistId: () => TokiStorage.getItem('toki_gist_id'),
        getMode: () => TokiStorage.getItem('toki_sync_mode') === 'true',

        setCredentials: function(token, gistId) {
            TokiStorage.setItem('toki_gh_token', TokiCrypt.encrypt(token));
            if (gistId) TokiStorage.setItem('toki_gist_id', gistId);
            TokiStorage.removeItem('toki_rate_limit_remaining');
            TokiStorage.removeItem('toki_rate_limit_reset');
            TokiStorage.removeItem('toki_rate_limit_limit');
        },
        enable: () => TokiStorage.setItem('toki_sync_mode', 'true'),
        disable: () => { 
            TokiStorage.removeItem('toki_sync_mode'); 
            TokiStorage.removeItem('toki_gh_token'); 
            TokiStorage.removeItem('toki_gist_id'); 
            TokiStorage.removeItem('toki_sync_fallback');
            TokiStorage.removeItem('toki_offline_dirty');
            TokiStorage.removeItem('toki_rate_limit_remaining');
            TokiStorage.removeItem('toki_rate_limit_reset');
            TokiStorage.removeItem('toki_rate_limit_limit');
        },

        headers: function() {
            return {
                'Authorization': `Bearer ${this.getToken()}`,
                'Accept': 'application/vnd.github.v3+json',
                'Content-Type': 'application/json',
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                'Pragma': 'no-cache',
                'Expires': '0',
                'X-GitHub-Api-Version': '2022-11-28'
            };
        },

        updateRateLimit: function(headersStr) {
            if (!headersStr) return;
            const headers = {};
            headersStr.split(/[\r\n]+/).forEach(line => {
                const parts = line.split(':');
                if (parts.length >= 2) {
                    const key = parts[0].trim().toLowerCase();
                    const val = parts.slice(1).join(':').trim();
                    headers[key] = val;
                }
            });

            const dateStr = headers['date'];
            if (dateStr) {
                const serverTime = new Date(dateStr).getTime();
                if (!isNaN(serverTime)) {
                    TokiStorage.setItem('toki_clock_offset', (serverTime - Date.now()).toString());
                }
            }
            
            const remaining = headers['x-ratelimit-remaining'];
            const reset = headers['x-ratelimit-reset'];
            const limit = headers['x-ratelimit-limit'];

            if (limit !== undefined) {
                const limitVal = parseInt(limit);
                if (this.getMode() && this.getToken() && limitVal <= 100) {
                    return;
                }
                TokiStorage.setItem('toki_rate_limit_limit', limit);
            }

            const currentReset = parseInt(TokiStorage.getItem('toki_rate_limit_reset') || '0');
            const currentRemaining = parseInt(TokiStorage.getItem('toki_rate_limit_remaining') || '5000');

            if (reset !== undefined && remaining !== undefined) {
                const newReset = parseInt(reset);
                const newRemaining = parseInt(remaining);
                if (newReset > currentReset || (newReset === currentReset && newRemaining <= currentRemaining)) {
                    TokiStorage.setItem('toki_rate_limit_remaining', remaining);
                    TokiStorage.setItem('toki_rate_limit_reset', reset);
                }
            }

            if (remaining === '0') {
                this.enterOfflineFallback(true);
            }
        },

        getNow: function() {
            const offset = parseInt(TokiStorage.getItem('toki_clock_offset') || '0');
            return Date.now() + offset;
        },

        getRateLimit: function() {
            const rawRemaining = TokiStorage.getItem('toki_rate_limit_remaining');
            const rawReset = TokiStorage.getItem('toki_rate_limit_reset');
            const rawLimit = TokiStorage.getItem('toki_rate_limit_limit');
            
            return {
                remaining: rawRemaining ? parseInt(rawRemaining) : -1,
                reset: rawReset ? parseInt(rawReset) * 1000 : 0,
                limit: rawLimit ? parseInt(rawLimit) : -1
            };
        },

        isFallbackMode: () => TokiStorage.getItem('toki_sync_fallback') === 'true',

        enterOfflineFallback: function(isRateLimit = false) {
            TokiStorage.setItem('toki_sync_fallback', 'true');
            if (isRateLimit) {
                console.warn('[TokiGist] Gist API rate limit exceeded. Dynamic offline fallback engaged.');
            } else {
                console.warn('[TokiGist] Server/Network failure detected. Temporary offline fallback engaged.');
            }
        },

        exitOfflineFallback: function() {
            TokiStorage.removeItem('toki_sync_fallback');
            console.log('[TokiGist] Restored online sync mode.');
        },

        checkAndRecoverSync: async function() {
            if (!this.getMode() || !this.getToken()) return;
            
            const rate = this.getRateLimit();
            const now = this.getNow();

            if (this.isFallbackMode()) {
                if (now >= rate.reset || rate.remaining > 0) {
                    this.exitOfflineFallback();
                    if (TokiStorage.getItem('toki_offline_dirty') === 'true') {
                        TokiStorage.removeItem('toki_offline_dirty');
                        await this.push(false);
                    } else {
                        await this.pull();
                    }
                }
            }
        },

        request: function(opts) {
            return new Promise((resolve, reject) => {
                if (typeof GM_xmlhttpRequest === 'undefined') {
                    return reject(new Error('GM_xmlhttpRequest is not available. Check script permissions.'));
                }
                GM_xmlhttpRequest({
                    method: opts.method || 'GET',
                    url: opts.url,
                    headers: opts.headers ? Object.assign(this.headers(), opts.headers) : this.headers(),
                    data: opts.data ? JSON.stringify(opts.data) : null,
                    onload: (res) => {
                        if (res.responseHeaders) {
                            TokiGist.updateRateLimit(res.responseHeaders);
                        }
                        if (res.status >= 200 && res.status < 300) {
                            try { resolve(JSON.parse(res.responseText)); }
                            catch(e) { reject(new Error('Invalid JSON response from Gist API')); }
                        } else {
                            if (res.status === 403 || res.status === 429) {
                                TokiGist.enterOfflineFallback(true);
                            } else if (res.status >= 500) {
                                TokiGist.enterOfflineFallback(false);
                            }
                            reject({ status: res.status, message: res.statusText || 'API Error', responseHeaders: res.responseHeaders });
                        }
                    },
                    onerror: (err) => {
                        TokiGist.enterOfflineFallback(false);
                        reject(err);
                    }
                });
            });
        },

        pull: async function(options = { forceOverwrite: false }) {
            return await this._executeLocked('PULL', async () => {
                return await this._corePull(options);
            });
        },

        _corePull: async function(options = { forceOverwrite: false }) {
            if (!this.getMode() || !this.getToken()) return false;
            
            TokiStore.state.isSyncing = true;
            try {
                await this.checkAndRecoverSync();
                
                const rate = this.getRateLimit();
            if (this.isFallbackMode() && this.getNow() < rate.reset) {
                return false;
            }

            try {
                let gistId = this.getGistId();
                if (!gistId) {
                    const gists = await this.request({ url: 'https://api.github.com/gists' });
                    const found = gists.find(g => g.files['toki_bookmarks_sync.json']);
                    if (found) {
                        gistId = found.id;
                        this.setCredentials(this.getToken(), gistId);
                    } else {
                        const newGist = await this.request({
                            method: 'POST',
                            url: 'https://api.github.com/gists',
                            data: { description: "Newtoki Bookmark Sync", public: false, files: { 'toki_bookmarks_sync.json': { content: JSON.stringify(TokiStore.getBookmarks()) } } }
                        });
                        this.setCredentials(this.getToken(), newGist.id);
                        TokiStorage.setItem(REMOTE_AT_KEY, newGist.updated_at);
                        return true;
                    }
                }

                const data = await this.request({ url: `https://api.github.com/gists/${gistId}` });
                const file = data.files['toki_bookmarks_sync.json'];
                if (!file) throw new Error('File not found in Gist');

                let content = file.content;
                if (file.truncated || !content) {
                    content = await this.request({ url: `${file.raw_url}?cb=${Date.now()}` });
                }

                let remoteData = {};
                try {
                    const parsedData = TokiParser.ensureStructure(JSON.parse(content || '{}'));
                    remoteData = TokiDBMapper.deserialize(parsedData);
                    if (!TokiParser.validateSchema(remoteData)) {
                        throw new Error('Invalid schema format');
                    }
                } catch(parseErr) {
                    console.error('Broken Gist JSON data:', parseErr);
                    if (typeof TokiUI !== 'undefined') {
                        TokiUI.toast('❌ 서버 동기화 실패: 원격 데이터 구조가 올바르지 않습니다.', 'error');
                    }
                    throw parseErr;
                }
                const remoteUpdatedAt = data.updated_at;

                const localData = TokiStore.getBookmarks();
                const localNovelCount = Object.keys(localData.novel || {}).length;
                const localManhwaCount = Object.keys(localData.manhwa || {}).length;
                const localWebtoonCount = Object.keys(localData.webtoon || {}).length;
                const isLocalEmpty = (localNovelCount + localManhwaCount + localWebtoonCount) === 0;

                let merged = {
                    manhwa: { ...localData.manhwa },
                    webtoon: { ...localData.webtoon },
                    novel: { ...localData.novel }
                };
                let hasChanges = false;
                const lastSyncAt = parseInt(TokiStorage.getItem(SYNC_AT_KEY) || '0');
                const categories = ['manhwa', 'webtoon', 'novel'];

                for (const cat of categories) {
                    const remoteCatData = remoteData[cat] || {};
                    const localCatData = localData[cat] || {};

                    for (const [key, remoteItem] of Object.entries(remoteCatData)) {
                        const localItem = localCatData[key];
                        if (!localItem) {
                            const remoteTime = TokiParser.getEffectiveTime(remoteItem);
                            if (!options.forceOverwrite && isLocalEmpty === false && lastSyncAt > 0 && remoteTime <= lastSyncAt) {
                                hasChanges = true;
                            } else {
                                merged[cat][key] = remoteItem;
                                hasChanges = true;
                            }
                        } else {
                            if (options.forceOverwrite) {
                                merged[cat][key] = remoteItem;
                                hasChanges = true;
                            } else {
                                const localReadTime = localItem.lastReadAt || 0;
                                const remoteReadTime = remoteItem.lastReadAt || 0;
                                const localUpdateTime = Math.max(localItem.exactUpdatedAt || 0, localItem.parsedUpdatedAt || 0, localItem.latestUpdatedAt || 0, localItem.addedAt || 0);
                                const remoteUpdateTime = Math.max(remoteItem.exactUpdatedAt || 0, remoteItem.parsedUpdatedAt || 0, remoteItem.latestUpdatedAt || 0, remoteItem.addedAt || 0);

                                let itemChanged = false;
                                const mergedItem = { ...localItem };

                                if (remoteReadTime > localReadTime) {
                                    mergedItem.lastReadEp = remoteItem.lastReadEp;
                                    mergedItem.lastReadEpLink = remoteItem.lastReadEpLink;
                                    mergedItem.lastReadAt = remoteItem.lastReadAt;
                                    mergedItem.nextEp = remoteItem.nextEp;
                                    mergedItem.nextEpLink = remoteItem.nextEpLink;
                                    itemChanged = true;
                                } else if (remoteReadTime === localReadTime && remoteUpdateTime > localUpdateTime) {
                                    if (remoteItem.nextEpLink && !localItem.nextEpLink) {
                                        mergedItem.nextEp = remoteItem.nextEp;
                                        mergedItem.nextEpLink = remoteItem.nextEpLink;
                                        itemChanged = true;
                                    }
                                }

                                if (remoteUpdateTime > localUpdateTime) {
                                    mergedItem.latestEp = remoteItem.latestEp;

                                    mergedItem.exactUpdatedAt = remoteItem.exactUpdatedAt;
                                    mergedItem.parsedUpdatedAt = remoteItem.parsedUpdatedAt;
                                    mergedItem.latestUpdatedAt = remoteItem.latestUpdatedAt;
                                    mergedItem.status = remoteItem.status || localItem.status;
                                    mergedItem.genres = remoteItem.genres || localItem.genres;
                                    mergedItem.author = remoteItem.author || localItem.author;
                                    mergedItem.thumb = remoteItem.thumb || localItem.thumb;
                                    itemChanged = true;
                                }

                                if (itemChanged) {
                                    merged[cat][key] = mergedItem;
                                    hasChanges = true;
                                }
                            }
                        }
                    }

                    if (!options.forceOverwrite && !isLocalEmpty) {
                        for (const key of Object.keys(localCatData)) {
                            if (!remoteCatData[key]) {
                                const localItem = localCatData[key];
                                const addedTime = localItem.addedAt || 0;
                                if (lastSyncAt > 0 && addedTime < lastSyncAt) {
                                    delete merged[cat][key];
                                    hasChanges = true;
                                }
                            }
                        }
                    }
                }

                if (hasChanges || options.forceOverwrite) {
                    TokiStore.saveBookmarks(merged, { silent: true });
                }

                TokiStorage.setItem(REMOTE_AT_KEY, remoteUpdatedAt);   

                if (TokiStorage.getItem('toki_unpushed_changes') !== 'true') {
                    TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
                }
                return true;
            } catch(e) {
                console.error('Gist Pull Error:', e);
                return false;
            }
            } finally {
                TokiStore.state.isSyncing = false;
            }
        },

        checkNeedPull: async function() {
            if (!this.getMode() || !this.getToken() || !this.getGistId()) return false;
            
            const rate = this.getRateLimit();
            if (this.isFallbackMode() && this.getNow() < rate.reset) {
                return false;
            }

            try {
                const lastRemoteAt = TokiStorage.getItem(REMOTE_AT_KEY);
                const headers = {};
                if (lastRemoteAt) {
                    const date = new Date(lastRemoteAt);
                    if (!isNaN(date.getTime())) {
                        headers['If-Modified-Since'] = date.toUTCString();
                    }
                }

                const data = await this.request({ 
                    url: `https://api.github.com/gists/${this.getGistId()}`,
                    headers: headers
                });
                
                const remoteUpdatedAt = data.updated_at;
                return remoteUpdatedAt !== lastRemoteAt;
            } catch (e) {
                if (e.status === 304) {
                    return false;
                }
                console.error('Failed to check remote update status:', e);
                return false;
            }
        },

        push: function(force = false) {
            const self = this;
            if (!self.getMode() || !self.getToken()) return;

            const rate = self.getRateLimit();
            if (self.isFallbackMode() && self.getNow() < rate.reset) {
                const diff = rate.reset - self.getNow();
                const mins = Math.floor(diff / 60000);
                const secs = Math.floor((diff % 60000) / 1000);
                if (force) {
                    TokiUI.toast(`⚠️ API 할당량 초과: 대기 중 (${mins}분 ${secs}초 남음)`, 'error');
                }
                return;
            }

            if (pushDebounceTimer) clearTimeout(pushDebounceTimer);

            const executePush = async (isManual = false) => {
                if (TokiStore.state.isPushing) {
                    pushDebounceTimer = setTimeout(() => self.push(false), 5000);
                    return;
                }

                return await self._executeLocked('PUSH', async () => {
                    TokiStore.state.isPushing = true;
                    try {
                        let remoteBookmarkCount = 0;
                        let hasFetchedRemote = false;

                        if (!self.getGistId()) {
                            const success = await self._corePull();
                            if (!success) {
                                if (isManual) TokiUI.toast('❌ Gist를 찾거나 생성할 수 없습니다.', 'error');
                                return;
                            }
                        } else {
                            const needPull = await self.checkNeedPull();
                            if (needPull) {
                                await self._corePull();
                            }

                            const localData = TokiStore.getBookmarks();
                            const localBookmarkCount = ['novel', 'manhwa', 'webtoon'].reduce((sum, cat) => sum + Object.keys(localData[cat] || {}).length, 0);

                            if (localBookmarkCount === 0) {
                                try {
                                    const data = await self.request({ url: `https://api.github.com/gists/${self.getGistId()}` });
                                    const file = data.files['toki_bookmarks_sync.json'];
                                    if (file) {
                                        let content = file.content;
                                        if (file.truncated || !content) {
                                            content = await self.request({ url: `${file.raw_url}?cb=${Date.now()}` });
                                        }
                                        const parsed = JSON.parse(content || '{}');
                                        remoteBookmarkCount = ['novel', 'manhwa', 'webtoon'].reduce((sum, cat) => sum + Object.keys(parsed[cat] || {}).length, 0);
                                        hasFetchedRemote = true;
                                    }
                                } catch (remoteErr) {
                                    console.error('Failed to get remote counts:', remoteErr);
                                }
                            }

                            // Safety Guard: Avoid overwriting existing remote backup with 0 local items
                            if (localBookmarkCount === 0 && hasFetchedRemote && remoteBookmarkCount > 0) {
                                if (isManual) {
                                    const userConfirmed = await TokiUI.confirm(
                                        '⚠️ 빈 데이터 업로드 경고',
                                        `현재 로컬(기기)의 북마크가 0개이지만, 백업 서버(Gist)에는 ${remoteBookmarkCount}개의 북마크가 저장되어 있습니다.\n\n정말로 서버의 백업 데이터를 모두 삭제하고 초기화하시겠습니까?`
                                    );
                                    if (!userConfirmed) {
                                        TokiUI.toast('❌ 업로드가 취소되었습니다. 서버 데이터 보호됨.', 'error');
                                        return;
                                    }
                                } else {
                                    console.warn('Background push cancelled to protect remote data.');
                                    return;
                                }
                            }
                        }

                        if (isManual) TokiUI.toast('☁️ 서버에 북마크를 업로드 중...');

                        const dataToPush = TokiDBMapper.serialize(TokiStore.getBookmarks());
                        const data = await self.request({
                            method: 'PATCH',
                            url: `https://api.github.com/gists/${self.getGistId()}`,
                            data: { files: { 'toki_bookmarks_sync.json': { content: JSON.stringify(dataToPush) } } }
                        });
                        
                        TokiStorage.setItem(REMOTE_AT_KEY, data.updated_at);
                        TokiStorage.setItem(DIRTY_KEY, '0');
                        TokiStorage.setItem('toki_last_push_time', Date.now().toString());
                        TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
                        TokiStorage.removeItem('toki_unpushed_changes');

                        if (isManual) TokiUI.toast('✅ 업로드 완료!', 'success');
                    } catch(e) {
                        console.error('Gist Push Error:', e);
                        if (isManual) {
                            if (e.status === 403 || e.status === 429) {
                                const r = self.getRateLimit();
                                const diff = r.reset - self.getNow();
                                const mins = Math.max(0, Math.floor(diff / 60000));
                                const secs = Math.max(0, Math.floor((diff % 60000) / 1000));
                                TokiUI.toast(`⚠️ 할당량 소진: ${mins}분 ${secs}초 후 다시 시도하세요.`, 'error');
                            } else {
                                TokiUI.toast('❌ 업로드 실패: 토큰 또는 권한 확인', 'error');
                            }
                        }
                    } finally {
                        TokiStore.state.isPushing = false;
                    }
                });
            };

            const now = Date.now();
            const lastPush = parseInt(TokiStorage.getItem('toki_last_push_time') || '0');
            const MIN_PUSH_INTERVAL = 10000;

            if (force) {
                executePush(true);
            } else {
                const remaining = MIN_PUSH_INTERVAL - (now - lastPush);
                if (remaining <= 0) {
                    pushDebounceTimer = setTimeout(() => executePush(false), 1000);
                } else {
                    pushDebounceTimer = setTimeout(() => executePush(false), Math.max(3000, remaining));
                }
            }
        },

        showSettingsModal: function() {
            const oldModal = document.querySelector('.toki-sync-modal-bg');
            if (oldModal) oldModal.remove();

            const isSync = this.getMode();
            const bg = document.createElement('div');
            bg.className = 'toki-sync-modal-bg';
            bg.innerHTML = `
                <div class="toki-sync-modal-box">
                    <div class="toki-sync-title">
                        ☁️ 웹 동기화
                        <span class="status-toggle ${isSync ? 'on' : ''}" id="toki-sync-toggle" title="클릭하여 연결 상태 전환">
                            ${isSync ? '연결됨' : '미연결'}
                        </span>
                    </div>
                    <div class="toki-sync-desc">
                        GitHub Gist를 활용해 기기간 북마크를 공유합니다.
                    </div>
                    <details style="margin-bottom:15px; font-size:12px; line-height:1.6; cursor:pointer;">
                        <summary style="font-weight:bold; margin-bottom:4px; color:var(--toki-text-sub);">📖 토큰 발급 방법 (Classic)</summary>
                        <ol style="padding-left:18px; margin:8px 0; color:var(--toki-text-sub); font-size:11px;">
                            <li>GitHub Settings → Developer settings</li>
                            <li>Personal access tokens → Tokens (classic)</li>
                            <li>Generate new token → <b>gist</b> 권한 체크 ✅</li>
                        </ol>
                    </details>
                    <input type="password" id="toki-sync-token" class="toki-sync-input" placeholder="GitHub Access Token (classic)" value="${this.getToken() || ''}">
                    
                    <div id="toki-sync-rate-status" style="margin-bottom:15px; padding:12px; background:var(--toki-bg-sub); border:1px solid var(--toki-border); border-radius:8px; font-size:12px; display:none; box-sizing:border-box; transition: all 0.3s ease;">
                        <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-weight:bold; color:var(--toki-text-sub); white-space:nowrap; gap:8px;">
                            <span style="flex-shrink:0;">요청 제한 잔여:</span>
                            <span id="toki-rate-remaining-val" style="white-space:nowrap; text-align:right;">-</span>
                        </div>
                        <div style="display:flex; justify-content:space-between; font-weight:bold; color:var(--toki-text-sub); white-space:nowrap; gap:8px;">
                            <span style="flex-shrink:0;">제한 리셋 대기:</span>
                            <span id="toki-rate-reset-val" style="white-space:nowrap; text-align:right;">-</span>
                        </div>
                    </div>

                    <div style="margin-bottom:20px; display:flex; align-items:center; justify-content:space-between; font-size:13px; font-weight:bold; color:var(--toki-text-sub);">
                        <span>🔔 자동 스캔 알림 받기</span>
                        <label class="toki-pin-toggle" style="padding:4px 8px; border-radius:6px; font-size:12px; margin:0;">
                            <input type="checkbox" id="toki-auto-notice-toggle" ${TokiStorage.getItem('toki_auto_scan_notice') !== 'false' ? 'checked' : ''}> 활성화
                        </label>
                    </div>
                    <div class="toki-sync-btns">
                        <button class="toki-sync-btn cancel" id="toki-sync-close">닫기</button>
                        <button class="toki-sync-btn primary" id="toki-sync-pull" ${!isSync ? 'disabled' : ''}>지금 풀</button>
                        <button class="toki-sync-btn success" id="toki-sync-push" ${!isSync ? 'disabled' : ''}>지금 푸시</button>
                    </div>
                </div>
            `;
            document.body.appendChild(bg);

            let rateTimer = null;

            const close = () => {
                if (rateTimer) clearInterval(rateTimer);
                bg.remove();
            };
            bg.onclick = (e) => { if(e.target === bg) close(); };
            document.getElementById('toki-sync-close').onclick = close;

            const formatDuration = (ms) => {
                const totalSecs = Math.max(0, Math.floor(ms / 1000));
                const hrs = Math.floor(totalSecs / 3600);
                const mins = Math.floor((totalSecs % 3600) / 60);
                const secs = totalSecs % 60;
                const pad = n => n.toString().padStart(2, '0');
                if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
                return `${pad(mins)}:${pad(secs)}`;
            };

            const updateRateUI = () => {
                const statusDiv = document.getElementById('toki-sync-rate-status');
                const remSpan = document.getElementById('toki-rate-remaining-val');
                const resetSpan = document.getElementById('toki-rate-reset-val');
                const btnPull = document.getElementById('toki-sync-pull');
                const btnPush = document.getElementById('toki-sync-push');
                if (!statusDiv || !remSpan || !resetSpan) return;

                const isSyncEnabled = this.getMode();
                if (!isSyncEnabled || !this.getToken()) {
                    statusDiv.style.display = 'none';
                    return;
                }

                const rate = this.getRateLimit();
                if (rate.remaining === -1) {
                    statusDiv.style.display = 'none';
                    return;
                }

                statusDiv.style.display = 'block';
                remSpan.innerText = `${rate.remaining} / ${rate.limit}`;
                
                const now = this.getNow();
                if (this.isFallbackMode() && now < rate.reset) {
                    statusDiv.style.borderLeft = '4px solid #ff4757';
                    const diff = rate.reset - now;
                    resetSpan.innerHTML = `<span style="color:#ff4757; font-weight:900;">⌛ ~ ${formatDuration(diff)}</span> (로컬 모드)`;
                    if (btnPull) btnPull.disabled = true;
                    if (btnPush) btnPush.disabled = true;
                } else {
                    statusDiv.style.borderLeft = '4px solid #0984e3';
                    if (rate.reset > now) {
                        const diff = rate.reset - now;
                        resetSpan.innerHTML = `<span style="color:#2ed573; font-weight:900;">✅ 정상</span> (⌛ ~ ${formatDuration(diff)})`;
                    } else {
                        resetSpan.innerHTML = `<span style="color:#2ed573; font-weight:900;">✅ 충전 완료</span>`;
                    }
                    if (this.isFallbackMode()) {
                        this.checkAndRecoverSync();
                    }
                    if (btnPull) btnPull.disabled = false;
                    if (btnPush) btnPush.disabled = false;
                }
            };

            updateRateUI();
            rateTimer = setInterval(updateRateUI, 1000);

            document.getElementById('toki-auto-notice-toggle').onchange = (e) => {
                TokiStorage.setItem('toki_auto_scan_notice', e.target.checked ? 'true' : 'false');
                TokiUI.toast(e.target.checked ? '🔔 자동 스캔 알림이 활성화되었습니다.' : '🔕 자동 스캔 알림이 비활성화되었습니다.', 'success');
            };

            document.getElementById('toki-sync-toggle').onclick = async () => {
                const tokenInput = document.getElementById('toki-sync-token').value.trim();
                if (this.getMode()) {
                    if (await TokiUI.confirm('⚠️ 동기화 해제', '연결을 해제하시겠습니까? 토큰 정보가 삭제됩니다.')) {
                        this.disable();
                        TokiUI.toast('동기화 비활성화됨');
                        close();
                    }
                } else {
                    if (!tokenInput) return TokiUI.toast('토큰을 먼저 입력하세요.', 'error');

                    const btnToggle = document.getElementById('toki-sync-toggle');
                    btnToggle.innerText = '연결 중...';
                    
                    this.setCredentials(tokenInput, null);

                    try {
                        const gists = await this.request({ url: 'https://api.github.com/gists' });
                        const foundGist = gists.find(g => g.files['toki_bookmarks_sync.json']);
                        
                        let remoteBookmarkCount = 0;
                        if (foundGist) {
                            const data = await this.request({ url: `https://api.github.com/gists/${foundGist.id}` });
                            const file = data.files['toki_bookmarks_sync.json'];
                            if (file) {
                                let content = file.content;
                                if (file.truncated || !content) {
                                    content = await this.request({ url: file.raw_url });
                                }
                                const parsed = JSON.parse(content || '{}');
                                const remoteNovel = Object.keys(parsed.novel || {}).length;
                                const remoteManhwa = Object.keys(parsed.manhwa || {}).length;
                                const remoteWebtoon = Object.keys(parsed.webtoon || {}).length;
                                remoteBookmarkCount = remoteNovel + remoteManhwa + remoteWebtoon;
                            }
                        }

                        if (foundGist && remoteBookmarkCount > 0) {
                            const modeChoice = await TokiUI.importDialog();
                            if (modeChoice === 'merge') {
                                this.setCredentials(tokenInput, foundGist.id);
                                this.enable();
                                const pullSuccess = await this.pull({ forceOverwrite: false });
                                if (pullSuccess) {
                                    this.push(true);
                                    TokiUI.toast('웹 동기화 연결 성공 (데이터 병합 완료)!', 'success');
                                    TokiStorage.setItem(DIRTY_KEY, '1');
                                    if (typeof TokiView.renderFavoritesList === 'function') TokiView.renderFavoritesList();
                                    close();
                                } else {
                                    this.disable();
                                    TokiUI.toast('❌ 데이터 병합 실패: 네트워크 확인', 'error');
                                    btnToggle.innerText = '미연결';
                                }
                            } else if (modeChoice === 'overwrite') {
                                this.setCredentials(tokenInput, foundGist.id);
                                this.enable();
                                const pullSuccess = await this.pull({ forceOverwrite: true });
                                if (pullSuccess) {
                                    TokiUI.toast('웹 동기화 연결 성공 (로컬 데이터 덮어쓰기 완료)!', 'success');
                                    TokiStorage.setItem(DIRTY_KEY, '1');
                                    if (typeof TokiView.renderFavoritesList === 'function') TokiView.renderFavoritesList();
                                    close();
                                } else {
                                    this.disable();
                                    TokiUI.toast('❌ 데이터 오버라이트 실패: 네트워크 확인', 'error');
                                    btnToggle.innerText = '미연결';
                                }
                            } else {
                                this.disable();
                                btnToggle.innerText = '미연결';
                                TokiUI.toast('연동이 취소되었습니다.');
                            }
                        } else {
                            this.enable();
                            const success = await this.pull();
                            if (success) {
                                TokiUI.toast('웹 동기화 연결 성공!', 'success');
                                this.push(true); 
                                TokiStorage.setItem(DIRTY_KEY, '1');
                                if (typeof TokiView.renderFavoritesList === 'function') TokiView.renderFavoritesList();
                                close();
                            } else {
                                this.disable();
                                TokiUI.toast('오류: 토큰 권한 또는 네트워크 확인', 'error');
                                btnToggle.innerText = '미연결';
                            }
                        }
                    } catch (err) {
                        console.error('Initial bind failed:', err);
                        this.disable();
                        TokiUI.toast('오류: 토큰 권한 또는 네트워크 확인', 'error');
                        btnToggle.innerText = '미연결';
                    }
                }
            };

            document.getElementById('toki-sync-pull').onclick = async () => {
                const token = document.getElementById('toki-sync-token').value.trim();
                if (token) this.setCredentials(token, null);

                TokiUI.toast('☁️ 서버에서 데이터를 가져오는 중...');
                const success = await this.pull();
                if (success) {
                    TokiUI.toast('✅ 다운로드 완료!', 'success');
                    if (typeof TokiView.renderFavoritesList === 'function') TokiView.renderFavoritesList();
                } else {
                    TokiUI.toast('❌ 다운로드 실패', 'error');
                }
            };

            document.getElementById('toki-sync-push').onclick = () => {
                const token = document.getElementById('toki-sync-token').value.trim();
                if (token) this.setCredentials(token, null);
                this.push(true);
            };
        }
    };

    TokiStore.setPref = function(pref) { 
        TokiStorage.setItem(PREF_KEY, pref); 
    }

    // Dynamic SWR Cache TTL calculation
    function getTTL(m) {
        let lastUpdated = Math.max(m.exactUpdatedAt || 0, m.parsedUpdatedAt || 0, m.latestUpdatedAt || 0, m.addedAt || 0);
        if (!lastUpdated) lastUpdated = Date.now();

        const daysSinceUpdate = (Date.now() - lastUpdated) / (1000 * 60 * 60 * 24);

        if (m.status === 'completed') {
            if (daysSinceUpdate <= 90) return 7 * 24 * 60 * 60 * 1000;
            if (daysSinceUpdate <= 365) return 30 * 24 * 60 * 60 * 1000;
            return Infinity;
        }

        const isReading = m.lastReadEp != null;

        if (isReading) {
            if (daysSinceUpdate <= 1) return 1 * 60 * 60 * 1000;
            if (daysSinceUpdate <= 7) return 6 * 60 * 60 * 1000;
            return 24 * 60 * 60 * 1000;
        } else {
            if (daysSinceUpdate <= 7) return 12 * 60 * 60 * 1000;
            return 24 * 60 * 60 * 1000;
        }
    }

    // Extract precise update timestamps from JSON embedded inside HTML
    TokiParser.parseExactUpdatedAt = function(baseTimestamp) {
        if (!baseTimestamp) return null;
        
        const KST_OFFSET = 9 * 3600000;
        const DAY_MS = 86400000;
        
        if ((baseTimestamp + KST_OFFSET) % DAY_MS === 0) {
            const timeOfDay = (Date.now() + KST_OFFSET) % DAY_MS;
            return baseTimestamp + timeOfDay;
        }
        
        return baseTimestamp;
    }

    function parseStatus(doc) {
        const statusEl = doc.querySelector('.hero-v2-badges .pill-status');
        if (statusEl) {
            return statusEl.classList.contains('completed') ? 'completed' : 'ongoing';
        }
        return 'ongoing';
    }

    function parseSiteDateToTimestamp(dateStr) {
        if (!dateStr) return 0;
        const now = Date.now();
        if (dateStr.includes('초 전')) return now - parseInt(dateStr) * 1000;
        if (dateStr.includes('분 전')) return now - parseInt(dateStr) * 60 * 1000;
        if (dateStr.includes('시간 전')) return now - parseInt(dateStr) * 3600 * 1000;
        if (dateStr.includes('일 전')) return now - parseInt(dateStr) * 86400 * 1000;
        if (dateStr.includes('어제')) return now - 86400 * 1000;

        const parts = dateStr.split(/[\.\-]/);
        if (parts.length >= 2) {
            let year, month, day;
            if (parts.length === 3) {
                year = parseInt(parts[0]);
                if (year < 100) year += 2000;
                month = parseInt(parts[1]) - 1;
                day = parseInt(parts[2]);
            } else {
                const d = new Date(now + 9 * 60 * 60 * 1000);
                year = d.getUTCFullYear();
                month = parseInt(parts[0]) - 1;
                day = parseInt(parts[1]);
            }
            const dUtc = new Date(Date.UTC(year, month, day, 0, 0, 0));
            return dUtc.getTime() - 9 * 60 * 60 * 1000;
        }
        return now;
    }

    function formatDateTime(ts) {
        return TokiParser.formatDateTime(ts);
    }

    TokiParser.extractShortEp = function(text) {
        if (!text) return "";
        
        const prefixMatch = text.match(/(외전|특별편|단편|번외|시즌\s*\d+)(?:\s*(?:제\s*)?(\d+(?:[\.\-~]\d+)?)\s*(화|권)?)?/);
        const standardMatch = text.match(/(?:제\s*)?(\d+(?:[\.\-~]\d+)?)\s*(화|권)/);
        const specialMatch = text.match(/(프롤로그|에필로그|후기|최종화|마지막화)/);

        if (prefixMatch && prefixMatch[2]) {
            const prefix = prefixMatch[1].replace(/\s+/g, '');
            const unit = prefixMatch[3] || '화';
            return prefix + ' ' + prefixMatch[2] + unit;
        }

        if (standardMatch) {
            return standardMatch[1] + standardMatch[2];
        }

        if (prefixMatch) {
            return prefixMatch[1].replace(/\s+/g, '');
        }

        if (specialMatch) {
            return specialMatch[1];
        }

        const lastWord = text.trim().split(' ').pop();
        if (/^\d+(?:[\.\-~]\d+)?$/.test(lastWord)) return lastWord + '화';
        
        const fallbackText = text.split('-')[0].split('|')[0].trim();
        return fallbackText.length > 20 ? fallbackText.substring(0, 20) + '...' : fallbackText;
    }

    const removeTokiLocalBookmark = async function(id, category, e) {
        if (e && e.preventDefault) e.stopPropagation();
        const isConfirmed = await TokiUI.confirm('북마크 삭제', '해당 작품을 로컬 북마크에서 완전히 삭제합니다.');
        if (isConfirmed) {
            const marks = TokiStore.getBookmarks();
            const cat = category || 'manhwa';
            if (marks[cat] && marks[cat][id]) {
                delete marks[cat][id];
                TokiStore.saveBookmarks(marks);
                if (typeof TokiGist !== 'undefined') TokiGist.push();
                TokiUI.toast('작품이 삭제되었습니다.');
            }

            if (typeof TokiView.renderFavoritesList === 'function') TokiView.renderFavoritesList();
            TokiStorage.setItem(DIRTY_KEY, '0');
        }
    };

    function exportData() {
        const data = TokiStorage.getItem(STORAGE_KEY) || '{}';
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; 
        const pad = n => n.toString().padStart(2, '0');
        const now = new Date();
        a.download = `toki_bookmarks_${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;
        document.body.appendChild(a); 
        a.click(); 
        document.body.removeChild(a); 
        URL.revokeObjectURL(url);
        TokiUI.toast('데이터가 백업되었습니다.', 'success');
    }

    function importData() {
        const input = document.createElement('input'); 
        input.type = 'file'; 
        input.accept = '.json';
        input.onchange = e => {
            const file = e.target.files[0]; 
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const parsed = JSON.parse(event.target.result);
                    if (typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();

                    const sanitizedData = TokiParser.ensureStructure(parsed);
                    const runtimeData = TokiDBMapper.deserialize(sanitizedData);
                    const now = Date.now();
                    const categories = ['manhwa', 'webtoon', 'novel'];

                    for (const cat of categories) {
                        for (const key of Object.keys(runtimeData[cat])) {
                            const item = runtimeData[cat][key];
                            if (!item.addedAt) item.addedAt = now;
                            if (!item.latestUpdatedAt) item.latestUpdatedAt = now;
                        }
                    }

                    const action = await TokiUI.importDialog();
                    if (!action) return;
                    if (action === 'overwrite') {
                        TokiStore.saveBookmarks(runtimeData);
                        TokiUI.toast('데이터 덮어쓰기 완료', 'success');
                    } else if (action === 'merge') {
                        const local = TokiStore.getBookmarks();
                        const merged = {
                            manhwa: Object.assign({}, local.manhwa, runtimeData.manhwa),
                            webtoon: Object.assign({}, local.webtoon, runtimeData.webtoon),
                            novel: Object.assign({}, local.novel, runtimeData.novel)
                        };
                        TokiStore.saveBookmarks(merged);
                        TokiUI.toast('데이터 병합 완료', 'success');
                    }
                    TokiView.renderFavoritesList();
                } catch(err) { 
                    TokiUI.toast('올바르지 않은 파일입니다.', 'error'); 
                }
            };
            reader.readAsText(file);
        };
        input.click();
    }

    function isViewerPage() {
        return /^\/(manhwa|webtoon|novel)\/[^/]+\/[^/?#]+/.test(location.pathname);
    }

    function isViewerUIApplied() {
        const botActions = document.querySelector('.vw-bot-actions');
        if (!botActions) {
            const legacyNav = document.querySelector('.theme-viewer-nav');
            if (legacyNav) {
                const hasBookmarkBtn = !!legacyNav.querySelector(`.toki-go-bookmark, #${ID_VIEWER_UI}`);
                const hasSiteBookmark = !!legacyNav.querySelector('.theme-viewer-bookmark-btn');
                return hasBookmarkBtn && !hasSiteBookmark;
            }
            return true;
        }

        const checkText = (el, txt) => el.innerText.includes(txt) || el.getAttribute('aria-label')?.includes(txt) || el.title?.includes(txt);
        const findBtn = txt => Array.from(botActions.children).find(el => checkText(el, txt));

        if (findBtn('책갈피')) return false;

        const favLink = botActions.querySelector(`#${ID_VIEWER_UI}`);
        if (!favLink) return false;

        const children = Array.from(botActions.children);
        const prevBtn = findBtn('이전화');
        const listBtn = findBtn('목록');
        const nextBtn = findBtn('다음화');

        if (prevBtn && children.indexOf(prevBtn) > children.indexOf(favLink)) return false;
        if (listBtn && children.indexOf(favLink) > children.indexOf(listBtn)) return false;
        if (nextBtn && children.indexOf(listBtn) > children.indexOf(nextBtn)) return false;

        return true;
    }

    TokiView.injectViewerUI = async function() {
        if (!location.pathname.match(/^\/(manhwa|webtoon|novel)\/[^/]+\/[^/?#]+/)) return;
        if (TokiStore.state.isInjectingViewer) return;
        TokiStore.state.isInjectingViewer = true;

        try {
            if (typeof TokiGist !== 'undefined' && TokiGist.getMode()) {
                await TokiGist.pull();
            }

            const match = location.pathname.match(/^\/(manhwa|webtoon|novel)\/([^/]+)\/([^/?#]+)$/);
        if (match) {
            const category = match[1];
            const workId = match[2];
            const fallbackTitle = document.title.split('|')[0].trim();
            const shortEp = TokiParser.extractShortEp(fallbackTitle);
            
            const processMarks = () => {
                let marks = TokiStore.getBookmarks();
                if (marks[category] && marks[category][workId]) {

                    marks[category][workId].lastReadEp = shortEp;
                    marks[category][workId].lastReadEpLink = location.pathname;
                    marks[category][workId].lastReadAt = Date.now();

                    TokiStore.saveBookmarks(marks);
                    if (typeof TokiGist !== 'undefined') TokiGist.push();
                }
            };

            if (navigator.locks) {
                await navigator.locks.request('toki_global_sync_lock', async () => {
                    processMarks();
                });
            } else {
                processMarks();
            }

                fetch(`/${category}/${workId}`).then(res => res.text()).then(async text => {
                    const doc = new DOMParser().parseFromString(text, 'text/html');
                    const allEps = await TokiParser.fetchAllEpisodeElementsAsync(doc);
                    const isPaid = el => el.querySelector('.ep-price-badge, .ne-price-badge') || el.textContent.includes('🔒');
                    const epList = allEps.filter(el => !isPaid(el));
                    const paidEpsList = allEps.filter(isPaid);
                    
                    const currentPath = location.pathname;
                    let lastIdx = epList.findIndex(el => {
                        const href = el.getAttribute('href');
                        return href && TokiParser.getNormalizedPath(href) === TokiParser.getNormalizedPath(currentPath);
                    });

                    const getEpNode = (el) => {
                        if (category === 'novel') {
                            return el.querySelector('.ne-title') || el.querySelector('.ne-num') || el;
                        }
                        return el.querySelector('.ne-title, .ep-row-v2-title strong, .ep-row-v2-title, .ne-num') || el;
                    };

                    if (lastIdx === -1) {
                        lastIdx = epList.findIndex(el => {
                            const titleNode = getEpNode(el);
                            return TokiParser.extractShortEp(titleNode.textContent) === shortEp;
                        });
                    }

                    const updatedMarks = TokiStore.getBookmarks();
                    if (updatedMarks[category] && updatedMarks[category][workId]) {
                        const m = updatedMarks[category][workId];
                        const fetchedPaidEps = paidEpsList.map(el => TokiParser.extractShortEp(getEpNode(el).textContent));
                        const fetchedLatestFreeEp = epList.length > 0 ? TokiParser.extractShortEp(getEpNode(epList[0]).textContent) : '';
                        
                        const isNewEp = (fetchedLatestFreeEp !== m.latestEp);
                        const isPaidToFree = isNewEp && m.paidEps && m.paidEps.includes(fetchedLatestFreeEp);
                        
                        if (isPaidToFree) {
                            m.paidToFreeTransitionAt = Date.now();
                        }
                        m.paidEps = fetchedPaidEps;
                        if (lastIdx !== -1) {
                            const currNode = getEpNode(epList[lastIdx]);
                            updatedMarks[category][workId].lastReadEp = TokiParser.extractShortEp(currNode.textContent);
                        }

                        if (lastIdx > 0) {
                            const nextEl = epList[lastIdx - 1];
                            const nextNode = getEpNode(nextEl);

                            updatedMarks[category][workId].nextEp = TokiParser.extractShortEp(nextNode.textContent);
                            const href = nextEl.getAttribute('href');
                            updatedMarks[category][workId].nextEpLink = (nextEl.classList.contains('is-disabled') || nextEl.getAttribute('aria-disabled') === 'true') ? '#disabled' : href;
                        } else if (lastIdx === 0) {
                            updatedMarks[category][workId].nextEp = null;
                            updatedMarks[category][workId].nextEpLink = null;
                        } else if (lastIdx === -1 && updatedMarks[category][workId].lastReadEp) {
                            const fallback = TokiParser.findFallbackNextEp(allEps, epList, updatedMarks[category][workId].lastReadEp, el => TokiParser.extractShortEp(getEpNode(el).textContent));
                            updatedMarks[category][workId].nextEp = fallback.nextEp;
                            updatedMarks[category][workId].nextEpLink = fallback.nextEpLink;
                        }
                        TokiStore.saveBookmarks(updatedMarks);
                        if (typeof TokiGist !== 'undefined') TokiGist.push();
                    }
                }).catch(() => {});

            const novelNav = document.querySelector('.ne-nav');
            if (novelNav && category === 'novel') {
                const originalBtn = novelNav.querySelector('.bookmark-btn');
                if (originalBtn) {
                    originalBtn.style.display = 'none';
                    
                    let customBtn = document.getElementById('toki-novel-bookmark-btn');
                    if (!customBtn) {
                        customBtn = document.createElement('button');
                        customBtn.id = 'toki-novel-bookmark-btn';
                        customBtn.type = 'button';
                        customBtn.className = 'btn btn--outline bookmark-btn-custom';
                        customBtn.style.borderColor = '#ff4757';
                        customBtn.style.color = '#ff4757';
                        customBtn.style.display = 'inline-flex';
                        customBtn.style.alignItems = 'center';
                        customBtn.style.gap = '6px';
                        customBtn.style.cursor = 'pointer';
                        
                        const marks = TokiStore.getBookmarks();
                        if (!marks['novel']) marks['novel'] = {};
                        const novelMark = marks['novel'][workId];
                        const fallbackTitle = document.title.split('|')[0].trim();
                        const currentEpText = document.querySelector('.ne-h1')?.innerText.trim() || fallbackTitle;
                        const isCurrentEpMarked = novelMark && (novelMark.lastReadEp === TokiParser.extractShortEp(currentEpText) || novelMark.lastReadEpLink === location.pathname);

                        customBtn.innerHTML = `
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="${isCurrentEpMarked ? '#ff4757' : 'none'}" stroke="#ff4757" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                            </svg>
                            <span>${isCurrentEpMarked ? '책갈피 완료' : '책갈피 저장'}</span>
                        `;
                        
                        originalBtn.parentNode.insertBefore(customBtn, originalBtn.nextSibling);
                        
                        customBtn.onclick = async () => {
                            const _marks = TokiStore.getBookmarks();
                            if (!_marks['novel']) _marks['novel'] = {};
                            const now = Date.now();
                            const _currentEpText = document.querySelector('.ne-h1')?.innerText.trim() || TokiParser.extractShortEp(document.title);
                            
                            if (!_marks['novel'][workId]) {
                                const novelTitle = document.querySelector('.crumb strong')?.innerText.trim() || document.title.split('-')[0].trim();
                                
                                _marks['novel'][workId] = {
                                    id: workId,
                                    title: novelTitle,
                                    author: TokiParser.extractAuthor(document.documentElement.innerHTML, document.title),
                                    genres: "",
                                    url: `/novel/${workId}`,
                                    thumb: "", 
                                    latestEp: _currentEpText,

                                    firstEpLink: `/novel/${workId}`,
                                    lastReadEp: _currentEpText,
                                    lastReadEpLink: location.pathname,
                                    lastReadAt: now,
                                    nextEp: null,
                                    nextEpLink: null,
                                    addedAt: now,
                                    latestUpdatedAt: now,
                                    status: 'ongoing'
                                };
                                TokiUI.toast('소설을 로컬 북마크에 추가하고 책갈피를 꽂았습니다!', 'success');
                            } else {
                                _marks['novel'][workId].lastReadEp = TokiParser.extractShortEp(_currentEpText);
                                _marks['novel'][workId].lastReadEpLink = location.pathname;
                                _marks['novel'][workId].lastReadAt = now;
                                TokiUI.toast('회차 책갈피 저장이 완료되었습니다.', 'success');
                            }
                            
                            TokiStore.saveBookmarks(_marks);
                            if (typeof TokiGist !== 'undefined') TokiGist.push();
                            
                            customBtn.querySelector('svg').setAttribute('fill', '#ff4757');
                            customBtn.querySelector('span').innerText = '책갈피 완료';
                        };
                    }
                }
            }
        }

        const botActions = document.querySelector('.vw-bot-actions');
        if (botActions) {
            const siteBookmarkBtn = Array.from(botActions.children).find(el => el.innerText.includes('책갈피') || el.getAttribute('aria-label')?.includes('책갈피') || el.title?.includes('책갈피'));

            let favLink = botActions.querySelector(`#${ID_VIEWER_UI}`);
            if (!favLink) {
                const globalFavLink = document.getElementById(ID_VIEWER_UI);
                if (globalFavLink && globalFavLink.isConnected) {
                    favLink = globalFavLink;
                } else {
                    favLink = document.createElement('a');
                    favLink.className = 'vw-act';
                    favLink.id = ID_VIEWER_UI;
                    favLink.href = '/favorites';
                    favLink.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg><span>북마크</span>`;
                }
            }

            if (siteBookmarkBtn) {
                botActions.replaceChild(favLink, siteBookmarkBtn);
            } else if (!favLink.parentNode) {
                const listBtn = Array.from(botActions.children).find(el => el.innerText.includes('목록') || el.getAttribute('aria-label')?.includes('목록') || el.title?.includes('목록'));
                if (listBtn) botActions.insertBefore(favLink, listBtn);
                else botActions.appendChild(favLink);
            }
        } else {
            const legacyNavs = document.querySelectorAll('.theme-viewer-nav');
            if (legacyNavs.length > 0) {
                legacyNavs.forEach((nav, idx) => {
                    if (nav.querySelector(`.toki-go-bookmark, #${ID_VIEWER_UI}`)) return;
                    nav.style.position = 'relative';
                    nav.style.zIndex = '1050';

                    const siteBookmarkBtn = Array.from(nav.children).find(el => 
                        el.classList.contains('theme-viewer-bookmark-btn') || 
                        el.innerText.includes('책갈피') || 
                        el.getAttribute('aria-label')?.includes('책갈피') || 
                        el.title?.includes('책갈피')
                    );

                    const favLink = document.createElement('a');
                    favLink.className = 'btn btn-white btn-sm toki-go-bookmark';
                    if (idx === 0) favLink.id = ID_VIEWER_UI;
                    favLink.href = '/favorites';
                    favLink.style.marginLeft = '4px';
                    favLink.innerHTML = `<i class="fa fa-star" style="color:#ffd700; margin-right:3px;"></i><span>북마크</span>`;

                    if (siteBookmarkBtn) {
                        nav.replaceChild(favLink, siteBookmarkBtn);
                    } else {
                        const listBtn = Array.from(nav.children).find(el => el.innerText.includes('목록'));
                        if (listBtn) {
                            nav.insertBefore(favLink, listBtn.nextSibling);
                        } else {
                            nav.appendChild(favLink);
                        }
                    }
                });
            }
        }
        } finally {
            TokiStore.state.isInjectingViewer = false;
        }
    }

    TokiView.injectManhwaButton = function() {
        if (!/^\/(manhwa|webtoon|novel)\/[^/]+$/i.test(location.pathname)) return;
        const pathParts = location.pathname.split('/');
        if (pathParts.length !== 3) return;
        const category = pathParts[1];
        const workId = pathParts[2];
        const isNovel = category === 'novel';
        const isLegacyTheme = !!document.querySelector('.theme-detail-actions, .theme-detail-info, .view-wrap');

        const actionBoxSelector = isLegacyTheme
            ? '.theme-detail-actions'
            : (isNovel ? '.nd-actions' : '.hero-v2-actions');
        const thumbContainerSelector = isLegacyTheme
            ? '.view-img'
            : (isNovel ? '.nd-thumb' : '.hero-v2-thumb');

        let localBtn = document.getElementById(ID_MANHWA_BTN);
        const actionBox = document.querySelector(actionBoxSelector);
        if (actionBox && !localBtn) {
            const originalFav = actionBox.querySelector('.cta-fav, .nd-fav, .theme-detail-bookmark-btn');
            if (originalFav && originalFav.style.display !== 'none') originalFav.style.display = 'none';

            const mainCtaBtn = actionBox.querySelector('.cta-primary, .nd-primary, .btn-primary, button[onclick*="location.href"]');
            const marks = TokiStore.getBookmarks();
            if (mainCtaBtn && marks[category] && marks[category][workId]) {
                const item = marks[category][workId];
                const targetLink = item.nextEpLink || item.lastReadEpLink;
                const epText = item.nextEp === '다음화' ? '다음화' : (item.nextEp || item.lastReadEp);
                if (targetLink && epText) {
                    if (mainCtaBtn.tagName === 'A') {
                        mainCtaBtn.setAttribute('href', targetLink);
                    } else {
                        mainCtaBtn.setAttribute('onclick', `location.href='${targetLink}'`);
                    }
                    if (isLegacyTheme) {
                        mainCtaBtn.className = 'btn btn-blue btn-sm';
                        mainCtaBtn.innerHTML = `<i class="fa fa-play"></i> 이어보기 (${epText})`;
                    } else {
                        mainCtaBtn.innerHTML = `<span class="ic">▶</span><span class="t">이어보기</span><span class="s">${epText}</span>`;
                    }
                }
            }

            localBtn = document.createElement('button');
            localBtn.id = ID_MANHWA_BTN;
            localBtn.type = 'button';
            if (isLegacyTheme) {
                localBtn.className = 'btn btn-white btn-sm';
                localBtn.style.marginRight = '4px';
            } else {
                localBtn.className = 'cta cta-fav';
                localBtn.style.border = isNovel ? '1px solid var(--toki-border)' : 'none';
            }
            localBtn.style.cursor = 'pointer';
            if (isLegacyTheme && mainCtaBtn) {
                actionBox.insertBefore(localBtn, mainCtaBtn);
            } else {
                actionBox.appendChild(localBtn);
            }
        }

        const ID_THUMB_BTN = 'my-local-thumb-btn';
        let thumbBtn = document.getElementById(ID_THUMB_BTN);
        const thumbContainer = document.querySelector(thumbContainerSelector);
        if (thumbContainer && !thumbBtn) {
            const originalFavHeart = thumbContainer.querySelector('.fav-heart, .nd-fav-heart');
            if (originalFavHeart) originalFavHeart.style.display = 'none';

            thumbBtn = document.createElement('button');
            thumbBtn.id = ID_THUMB_BTN;
            thumbBtn.type = 'button';
            thumbBtn.className = 'fav-heart my-local-fav-heart';
            thumbBtn.style.border = 'none';
            thumbBtn.style.cursor = 'pointer';
            
            if (isNovel || isLegacyTheme) {
                thumbBtn.style.position = 'absolute';
                thumbBtn.style.bottom = '10px';
                thumbBtn.style.right = '10px';
                if (window.getComputedStyle(thumbContainer).position === 'static') {
                    thumbContainer.style.position = 'relative';
                }
            }
            
            thumbContainer.appendChild(thumbBtn);
        }

        const updateAllButtonsUI = () => {
            const _marks = TokiStore.getBookmarks();
            const isMarked = !!(_marks[category] && _marks[category][workId]);

            if (localBtn) {
                if (isLegacyTheme) {
                    localBtn.className = isMarked ? 'btn btn-danger btn-sm' : 'btn btn-white btn-sm';
                    localBtn.innerHTML = `<i class="fa fa-bookmark"></i> <span>${isMarked ? '북마크 취소' : '북마크 추가'}</span>`;
                } else if (isNovel) {
                    localBtn.className = 'cta cta-fav';
                    localBtn.innerHTML = `
                        <span class="ic">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="${isMarked ? '#ff4757' : 'none'}" stroke="${isMarked ? '#ff4757' : 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                            </svg>
                        </span>
                        <span class="t">${isMarked ? '북마크 완료' : '북마크'}</span>
                    `;
                    localBtn.style.color = isMarked ? '#ff4757' : 'inherit';
                    localBtn.style.backgroundColor = isMarked ? 'rgba(255, 71, 87, 0.05)' : 'transparent';
                    localBtn.style.border = isMarked ? '1px solid #ff4757' : '1px solid var(--toki-border)';
                } else {
                    localBtn.className = isMarked ? 'cta cta-primary' : 'cta cta-ghost';
                    localBtn.innerHTML = `<span class="ic">${isMarked ? '⭐' : '☆'}</span><span class="t">${isMarked ? '북마크 취소' : '북마크 추가'}</span>`;
                    localBtn.style.backgroundColor = isMarked ? '#ff4757' : '';
                    localBtn.style.color = isMarked ? '#ffffff' : '';
                    localBtn.style.border = isMarked ? 'none' : '';
                }
            }

            if (thumbBtn) {
                thumbBtn.innerHTML = isMarked ? `
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="#ffd700" stroke="#ffd700" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                    </svg>
                ` : `
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                    </svg>
                `;
            }
        };
        updateAllButtonsUI();

        const toggleBookmark = async () => {
            const _marks = TokiStore.getBookmarks();
            if (_marks[category] && _marks[category][workId]) {
                const confirmDelete = await TokiUI.confirm('북마크 해제', '해당 작품을 로컬 북마크에서 제거합니다.');
                if (confirmDelete) {
                    delete _marks[category][workId];
                    TokiUI.toast('작품이 북마크에서 제외되었습니다.');
                } else return;
            } else {
                const titleEl = document.querySelector('.theme-detail-title-line, .hero-v2-title, .nd-title, .crumb strong');
                let title = titleEl ? titleEl.innerText.trim() : document.title.split('|')[0].trim();
                title = title.replace(/\s+(일반웹툰|성인웹툰|BL\/GL|완결웹툰|일본만화|만화)$/i, '').trim();

                const thumbEl = document.querySelector('.hero-v2-thumb img, .nd-thumb img, .view-img img');
                const thumb = thumbEl ? thumbEl.src : '';
                
                const genreEls = document.querySelectorAll('.hero-v2-tags .hero-v2-tag, .nd-tags .nd-tag, .nd-genres .nd-genre');
                let genres = Array.from(genreEls).map(el => el.innerText.trim().replace(/\s+/g, '')).join(' ');
                if (!genres) {
                    const legacyGenreRow = Array.from(document.querySelectorAll('.theme-detail-info-row')).find(r => r.innerText.includes('장르'));
                    if (legacyGenreRow) {
                        const val = legacyGenreRow.querySelector('.theme-detail-info-value');
                        if (val) genres = val.innerText.trim();
                    }
                }

                const allEpItems = await TokiParser.fetchAllEpisodeElementsAsync(document);
                const epItems = allEpItems.filter(el => !el.querySelector('.ep-price-badge, .ne-price-badge') && !el.textContent.includes('🔒'));
                const paidEpItems = allEpItems.filter(el => el.querySelector('.ep-price-badge, .ne-price-badge') || el.textContent.includes('🔒'));
                
                const freeEpItem = epItems.length > 0 ? epItems[0] : null;
                const getEpNode = (el) => el.querySelector('.ne-title, .ep-row-v2-title strong, .nd-ep-row strong, .ep-row-v2-link strong, .ne-num, .item-subject') || el;
                
                const paidEps = paidEpItems.map(el => TokiParser.extractShortEp(getEpNode(el).textContent));
                
                const latestEpEl = freeEpItem ? getEpNode(freeEpItem) : document.querySelector('.theme-detail-meta-item.is-episode .theme-detail-meta-value');
                const latestEp = latestEpEl ? TokiParser.extractShortEp(latestEpEl.textContent) : '';
                const latestDateEl = freeEpItem ? (freeEpItem.querySelector('.ep-row-v2-date, .nd-ep-row-date, .ne-date, .wr-date') || freeEpItem.closest('.list-item')?.querySelector('.wr-date')) : null;
                const latestDate = latestDateEl ? latestDateEl.innerText.trim() : '';
                
                const firstEpBtn = document.querySelector('.cta-ghost, .nd-first-ep, .nd-actions .btn--primary, .theme-detail-actions button[onclick*="location.href"]');
                let firstEpLink = '';
                if (firstEpBtn) {
                    const onclickAttr = firstEpBtn.getAttribute('onclick');
                    const onclickMatch = onclickAttr ? onclickAttr.match(/location\.href\s*=\s*['"]([^'"]+)['"]/) : null;
                    firstEpLink = onclickMatch ? onclickMatch[1] : (firstEpBtn.getAttribute('href') || '');
                }
                if (!firstEpLink && allEpItems.length > 0) {
                    firstEpLink = allEpItems[allEpItems.length - 1].getAttribute('href') || '';
                }

                let author = '';
                const legacyAuthorRow = Array.from(document.querySelectorAll('.theme-detail-info-row')).find(r => r.innerText.includes('작가'));
                if (legacyAuthorRow) {
                    const val = legacyAuthorRow.querySelector('.theme-detail-info-value');
                    if (val) author = val.innerText.trim();
                }
                if (!author) {
                    author = TokiParser.extractAuthor(document.documentElement.innerHTML, document.title);
                }

                const now = Date.now();
                const parsedLatestDate = parseSiteDateToTimestamp(latestDate);
                const exactTime = TokiParser.parseExactUpdatedAt(parsedLatestDate);
                _marks[category][workId] = {
                    id: workId, title: title, author: author, genres: genres, url: location.pathname, thumb: thumb,
                    latestEp: latestEp, firstEpLink: firstEpLink,
                    lastReadEp: null, lastReadEpLink: null, lastReadAt: null, nextEp: null, nextEpLink: null,
                    exactUpdatedAt: exactTime, parsedUpdatedAt: exactTime || parsedLatestDate,
                    addedAt: now, latestUpdatedAt: now, paidToFreeTransitionAt: 0, paidEps: paidEps, status: parseStatus(document)
                };
                TokiUI.toast('성공적으로 북마크에 등록되었습니다.', 'success');
            }
            TokiStore.saveBookmarks(_marks);
            if (typeof TokiGist !== 'undefined') TokiGist.push();
            updateAllButtonsUI();
        };

        if (localBtn) localBtn.onclick = toggleBookmark;
        if (thumbBtn) thumbBtn.onclick = toggleBookmark;
    }

    TokiScanner.runBackgroundScan = async function(scanType = 'auto') {
        if (TokiStore.state.isScanning) {
            if (scanType !== 'auto') TokiUI.toast('이미 스캔 중입니다.', 'error');
            return;
        }
        TokiStore.state.isScanning = true;
        try {
            if (!navigator.locks) {
                await TokiScanner.executeScan(scanType);
            } else {
                await new Promise((resolve, reject) => {
                    navigator.locks.request('toki_bg_scan_lock', { ifAvailable: true }, async (lock) => {
                        if (!lock) {
                            if (scanType !== 'auto') TokiUI.toast('다른 탭에서 이미 스캔 중입니다.', 'error');
                            resolve();
                            return;
                        }
                        try {
                            await TokiScanner.executeScan(scanType);
                            resolve();
                        } catch(e) {
                            reject(e);
                        }
                    });
                });
            }
        } finally {
            TokiStore.state.isScanning = false;
        }
    }

    TokiScanner.executeScan = async function(scanType) {
        TokiStore.state.isScanning = true;
        const currentMarks = TokiStore.getBookmarks();
        let queue = [];
        try {
            queue = JSON.parse(TokiStorage.getItem(SCAN_QUEUE_KEY) || '[]');
        } catch(e) { queue = []; }

        if (queue.length === 0) {
            const now = Date.now();
            const categories = ['manhwa', 'webtoon', 'novel'];
            for (const cat of categories) {
                const catMarks = currentMarks[cat] || {};
                for (const key of Object.keys(catMarks)) {
                    const m = catMarks[key];
                    if (scanType === 'force') {
                        queue.push({ id: key, category: cat });
                        continue;
                    }

                    if (scanType === 'smart') {
                        if (m.status === 'completed') continue;
                        const isReading = m.lastReadEp != null;
                        if (isReading) {
                            queue.push({ id: key, category: cat });
                            continue;
                        }
                    }

                    const nextScan = (m.lastScannedAt || 0) + getTTL(m);
                    if (now >= nextScan) {
                        queue.push({ id: key, category: cat });
                    }
                }
            }
            TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
        }

        const totalKeys = queue.length;
        if (totalKeys === 0) {
            dispatchSync({ type: 'DONE', count: 0, force: scanType === 'force', scanType: scanType, totalKeys: 0 });
            return;
        }

        let updateCount = 0;
        let recoveredCount = 0;
        let originalTotal = parseInt(TokiStorage.getItem('toki_scan_total') || totalKeys);
        if (queue.length === totalKeys) {
            TokiStorage.setItem('toki_scan_total', totalKeys);
            originalTotal = totalKeys;
        }

        const processItem = async () => {
            let q = [];
            try {
                q = JSON.parse(TokiStorage.getItem(SCAN_QUEUE_KEY) || '[]');
            } catch(e) { q = []; }
            if (q.length === 0) return;
            const item = q.shift();
            TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(q));

            const latestMarks = TokiStore.getBookmarks();
            const m = latestMarks[item.category]?.[item.id];
            if (!m) return;

            const scannedIdx = originalTotal - q.length;
            dispatchSync({ type: 'PROGRESS', current: scannedIdx, total: originalTotal });

            let autoMigrated = false;

            try {
                const res = await fetch(m.url, { cache: 'no-store' });
                if (res.status >= 500) throw new Error('Server error: ' + res.status);
                const text = await res.text();
                const parser = new DOMParser();
                const doc = parser.parseFromString(text, 'text/html');

                const is404 = res.status === 404 || 
                              doc.title.includes('404:') || 
                              text.includes('작품을 찾을 수 없습니다') ||
                              (!doc.querySelector('.hero-v2-title, .nd-title, .novel-title') && doc.title.includes('찾을 수 없'));
                
                const isCaptcha = text.includes('cf-browser-verification') || 
                                  text.includes('Ray ID:') || 
                                  doc.title.includes('Just a moment');
                                  
                if (isCaptcha || res.status === 403) {
                    throw new Error('Captcha or forbidden detected');
                }
                
                if (is404) {
                    const cleanTitle = TokiParser.getCleanTitle(m.title);
                    const exactQuery = cleanTitle.replace(/\s+/g, '_');
                    
                    try {
                        const results = await TokiParser.searchSeries(exactQuery, item.category, 'exact', false);
                        if (results.length === 1) {
                            const r = results[0];
                            const newRes = await fetch(r.url);
                            const newText = await newRes.text();
                            const newDoc = new DOMParser().parseFromString(newText, 'text/html');
                            
                            const urlSegments = r.url.split('/').filter(Boolean);
                            const newId = urlSegments[urlSegments.length - 1].split('?')[0];
                            const oldId = item.id;
                            
                            let newM = { ...m };
                            newM.id = newId;
                            newM.url = r.url;
                            newM.isMissing = false;
                            
                            const oldLatestEp = newM.latestEp;
                            await TokiParser.parseSeriesPage(newDoc, newText, item.category, newM, 'force');
                            if (newM.latestEp !== oldLatestEp) {
                                newM.latestUpdatedAt = Date.now();
                                updateCount++;
                            }
                            
                            const currentMarks = TokiStore.getBookmarks();
                            currentMarks[item.category][newId] = newM;
                            if (newId !== oldId) {
                                delete currentMarks[item.category][oldId];
                            }
                            TokiStore.saveBookmarks(currentMarks);
                            
                            recoveredCount++;
                            autoMigrated = true;
                        } else {
                            m.isMissing = true;
                            m.lastScannedAt = Date.now();
                        }
                    } catch(e) {
                        m.isMissing = true;
                        m.lastScannedAt = Date.now();
                    }
                } else {
                    if (m.isMissing === true) m.isMissing = false;
                    const isNewEp = await TokiParser.parseSeriesPage(doc, text, item.category, m, scanType);
                    if (isNewEp) {
                        updateCount++;
                    }
                } // End of is404 else block
            } catch(e) {
                console.error('Scan failed for title:', m.title);
            }

            await new Promise(resolve => setTimeout(resolve, 300));

            if (!autoMigrated) {
                const currentLatestMarks = TokiStore.getBookmarks();
                if (currentLatestMarks[item.category]?.[item.id]) {
                    const latest = currentLatestMarks[item.category][item.id];
                    const isUserReadDuringScan = (latest.lastReadAt || 0) > (m.lastReadAt || 0);

                    currentLatestMarks[item.category][item.id] = {
                        ...m,
                        lastReadEp: isUserReadDuringScan ? latest.lastReadEp : m.lastReadEp,
                        lastReadEpLink: isUserReadDuringScan ? latest.lastReadEpLink : m.lastReadEpLink,
                        lastReadAt: isUserReadDuringScan ? latest.lastReadAt : m.lastReadAt,
                        nextEp: isUserReadDuringScan ? latest.nextEp : m.nextEp,
                        nextEpLink: isUserReadDuringScan ? latest.nextEpLink : m.nextEpLink
                    };
                    TokiStore.saveBookmarks(currentLatestMarks);
                }
            }
        };

        const enqueue = async () => {
            while (true) {
                let q = [];
                try { q = JSON.parse(TokiStorage.getItem(SCAN_QUEUE_KEY) || '[]'); } catch(e) {}
                if (q.length === 0) break;
                await processItem();
            }
        };

        const activePromises = [];
        const CONCURRENCY_LIMIT = 15;
        for (let i = 0; i < CONCURRENCY_LIMIT; i++) { activePromises.push(enqueue()); }
        await Promise.allSettled(activePromises);

        let finalQ = [];
        try {
            finalQ = JSON.parse(TokiStorage.getItem(SCAN_QUEUE_KEY) || '[]');
        } catch(e) { finalQ = []; }
        if (finalQ.length === 0) {
            TokiStorage.removeItem('toki_scan_total');
            if (TokiGist.getMode()) TokiGist.push();
            TokiStore.state.isScanning = false;
            dispatchSync({ type: 'DONE', count: updateCount, recovered: recoveredCount, force: scanType === 'force', scanType: scanType, totalKeys: totalKeys });
        }
    }

    function updateScanUI(msg) {
        const btn = document.getElementById('checkUpdatesBtn');
        const showAutoNotice = TokiStorage.getItem('toki_auto_scan_notice') !== 'false';

        if (msg.type === 'PROGRESS') {
            TokiStore.state.isScanning = true;
            if (btn) {
                if (TokiStore.state.btnTimeout) { clearTimeout(TokiStore.state.btnTimeout); TokiStore.state.btnTimeout = null; }
                btn.disabled = true;
                btn.style.background = '#b2bec3';
                btn.classList.add('scanning');
                const textSpan = btn.querySelector('.btn-text');
                if (textSpan) textSpan.textContent = `스캔 중... (${msg.current}/${msg.total})`;
                else btn.innerText = `스캔 중... (${msg.current}/${msg.total})`;
            }
        } else if (msg.type === 'DONE') {
            TokiStore.state.isScanning = false;
            const isAuto = msg.scanType === 'auto';

            if (msg.count > 0 || msg.recovered > 0) {
                const parts = [];
                if (msg.count > 0) parts.push(`신규 ${msg.count}건`);
                if (msg.recovered > 0) parts.push(`자동 복구 ${msg.recovered}건`);
                const displayStr = parts.join(' / ');
                
                let toastMsg = '';
                if (msg.count > 0 && msg.recovered > 0) {
                    toastMsg = `새로운 회차가 ${msg.count}건 업데이트되고, ${msg.recovered}건의 주소가 자동 복구되었습니다.`;
                } else if (msg.count > 0) {
                    toastMsg = `새로운 회차가 ${msg.count}건 업데이트되었습니다.`;
                } else if (msg.recovered > 0) {
                    toastMsg = `${msg.recovered}건의 주소가 자동 복구되었습니다.`;
                }

                if (!isAuto || showAutoNotice) {
                    TokiUI.toast(toastMsg, 'success');
                }
                if (btn) {
                    if (TokiStore.state.btnTimeout) clearTimeout(TokiStore.state.btnTimeout);
                    btn.classList.remove('scanning');
                    const textSpan = btn.querySelector('.btn-text');
                    if (textSpan) textSpan.textContent = `완료! (${displayStr}) 🎉`;
                    else btn.innerText = `완료! (${displayStr}) 🎉`;
                    btn.style.background = '#00b894';
                    TokiStore.state.btnTimeout = setTimeout(() => { TokiView.renderFavoritesList(); }, 1500);
                }
            } else {
                if (msg.force) {
                    TokiUI.toast('모든 북마크가 최신 상태입니다.');
                } else if (!isAuto) {
                    if (location.pathname !== '/favorites') {
                        TokiUI.toast('백그라운드 북마크 스캔 완료 (최신상태 유지중)', 'success');
                    }
                }

                if (btn) {
                    if (TokiStore.state.btnTimeout) clearTimeout(TokiStore.state.btnTimeout);
                    btn.classList.remove('scanning');
                    const textSpan = btn.querySelector('.btn-text');
                    if (textSpan) textSpan.textContent = '모두 최신입니다 ✨';
                    else btn.innerText = '모두 최신입니다 ✨';
                    btn.style.background = '#0984e3';
                    TokiStore.state.btnTimeout = setTimeout(() => { 
                        if (textSpan) textSpan.textContent = '스캔';
                        else btn.innerText = '🔄 스캔'; 
                        btn.disabled = false; 
                    }, 3000);
                }
            }
        }
    }

    function dispatchSync(msg) {
        updateScanUI(msg);
        if (TokiScanner.syncChannel) TokiScanner.syncChannel.postMessage(msg);
    }

    if (TokiScanner.syncChannel) {
        TokiScanner.syncChannel.onmessage = (e) => updateScanUI(e.data);
    }

    TokiView.applyFilters = function() {
        const searchInput = document.getElementById('toki-search-input');
        const cards = document.querySelectorAll('.toki-card');
        const { states, genres } = TokiStore.state.filters;

        const normalizeString = (str) => (str || '').toLowerCase().replace(/\s+/g, '');
        const searchQueryNormalized = normalizeString(TokiStore.state.searchQuery);

        let visibleGenres = new Set();
        let matchCount = 0;

        const evaluateFilter = (f, isUnread, isReading, isCompleted, cardGenres) => {
            if (f.type === 'state') {
                if (f.val === 'unread') return isUnread;
                if (f.val === 'reading') return isReading;
                if (f.val === 'ongoing') return !isCompleted;
                if (f.val === 'completed') return isCompleted;
            }
            return cardGenres.includes(f.val);
        };

        const filters = [
            ...states.map(s => ({ type: 'state', val: s })),
            ...genres.map(g => ({ type: 'genre', val: g }))
        ];

        cards.forEach(card => {
            const isCompleted = card.dataset.status === 'completed';
            const isReading = card.dataset.reading === 'true';
            const isUnread = card.dataset.reading === 'false';
            const cardGenres = card.dataset.genres ? card.dataset.genres.split(' ') : [];

            const cardTitleNormalized = normalizeString(card.dataset.title);
            const cardAuthorNormalized = normalizeString(card.dataset.author);
            const matchesSearch = !searchQueryNormalized || cardTitleNormalized.includes(searchQueryNormalized) || cardAuthorNormalized.includes(searchQueryNormalized);

            const finalMatch = filters.length === 0 || (
                TokiStore.state.filterMode === 'AND'
                    ? filters.every(f => evaluateFilter(f, isUnread, isReading, isCompleted, cardGenres))
                    : filters.some(f => evaluateFilter(f, isUnread, isReading, isCompleted, cardGenres))
            );

            const show = finalMatch && matchesSearch;
            card.style.display = show ? 'flex' : 'none';
            if (show) {
                cardGenres.forEach(g => g && visibleGenres.add(g));
                matchCount++;
            }
        });

        const emptyState = document.getElementById('toki-search-empty');
        if (emptyState) {
            emptyState.style.display = matchCount === 0 ? 'block' : 'none';
        }

        const btnGenre = document.getElementById('btnFilterGenre');
        if (btnGenre) {
            btnGenre.classList.toggle('active', genres.length > 0);
            btnGenre.innerHTML = genres.length > 0 ? `장르 선택 (${genres.length}) ▾` : '장르 선택 ▾';
        }

        document.querySelectorAll('.toki-genre-item').forEach(item => {
            const val = item.dataset.val;
            item.style.display = (!visibleGenres.has(val) && !TokiStore.state.filters.genres.includes(val)) ? 'none' : 'flex';
        });
    }

    TokiView.renderFavoritesPage = async function() {
        if (location.pathname !== '/favorites') return;
        if (TokiStore.state.isScanning) return;
        const mainContainer = document.querySelector('.at-content, main.container, .content-wrapper, main');
        if (!mainContainer) return;

        const emptyState = document.querySelector('.ep-empty');
        if (emptyState && emptyState.style.display !== 'none') emptyState.style.display = 'none';
        const legacyFavSection = document.querySelector('section.theme-bookmark-page');
        if (legacyFavSection && legacyFavSection.style.display !== 'none') legacyFavSection.style.display = 'none';
        if (document.getElementById('toki-sync-loading')) return;

        if (TokiGist.getMode() && !TokiStore.state.isSyncing) {
            TokiStore.state.isSyncing = true;
            await TokiGist.checkAndRecoverSync();
            const needPull = await TokiGist.checkNeedPull();
            if (needPull) {
                TokiUI.toast('☁️ 새로운 데이터가 확인되어 동기화합니다...');
                const success = await TokiGist.pull();
                if (success) {
                    TokiUI.toast('✅ 동기화 완료!', 'success');
                    TokiStorage.setItem(DIRTY_KEY, '1');
                    TokiView.renderFavoritesList();
                }
            }
            TokiStore.state.isSyncing = false;
        }

        const dirtyCount = parseInt(TokiStorage.getItem(DIRTY_KEY) || '-1');
        if (document.getElementById('my-local-bookmarks') && dirtyCount === 0) {
            TokiStorage.setItem('toki_fav_last_viewed', Date.now());
            return;
        }
        TokiStorage.setItem(DIRTY_KEY, '0');
        TokiStorage.setItem('toki_fav_last_viewed', Date.now());

        const pageHeading = document.querySelector('.page-top h1, .page-title h2, .page-title a');
        if (pageHeading) pageHeading.innerHTML = '<span class="em" style="color:#ff4757;">★</span>로컬 북마크';
        const pageDesc = document.querySelector('.page-top .desc, .page-title .page-desc');
        if (pageDesc) pageDesc.innerText = '개인정보 보호를 위해 기기에 안전하게 저장된 트래커입니다.';

        TokiView.renderFavoritesList();
    }

    TokiView.renderFavoritesList = function() {
        const lastFavViewAt = parseInt(TokiStorage.getItem('toki_fav_last_viewed') || '0');
        const ONE_DAY = 24 * 60 * 60 * 1000;

        const mainContainer = document.querySelector('.at-content, main.container, .content-wrapper, main');
        let wrapper = document.getElementById(ID_BOOKMARKS_WRAPPER);
        if (!wrapper) {
            wrapper = document.createElement('div');
            wrapper.id = ID_BOOKMARKS_WRAPPER;
            if (isMobile) {
                wrapper.classList.add('toki-mobile');
                wrapper.addEventListener('contextmenu', (e) => {
                    if (e.target.closest('button') || e.target.closest('.toki-pin-toggle') || e.target.closest('.toki-btn') || e.target.closest('select')) {
                        e.preventDefault();
                    }
                });
            }
            else wrapper.classList.add('toki-pc');
            wrapper.style.maxWidth = isMobile ? '100%' : '1200px';
            mainContainer.appendChild(wrapper);
        }

        const allMarks = TokiStore.getBookmarks();
        const counts = { all: 0, manhwa: 0, webtoon: 0, novel: 0 };
        const upCounts = { all: 0, manhwa: 0, webtoon: 0, novel: 0 };

        const listByCategory = { manhwa: [], webtoon: [], novel: [] };
        for (const cat of ['manhwa', 'webtoon', 'novel']) {
            const list = Object.values(allMarks[cat] || {});
            counts[cat] = list.length;
            counts.all += list.length;

            list.forEach(m => {
                m.category = cat;
                const lastInteraction = Math.max(m.lastReadAt || 0, m.addedAt || 0);
                const updateTime = Math.max(m.exactUpdatedAt || 0, m.parsedUpdatedAt || 0, m.latestUpdatedAt || 0, m.paidToFreeTransitionAt || 0, m.addedAt || 0);
                const isRead = !!m.lastReadEp;

                if (updateTime > lastInteraction) {
                    if (isRead) {
                        m.hasNewUp = m.latestEp !== m.lastReadEp;
                    } else {
                        const hasSeenUpdate = lastFavViewAt > updateTime;
                        const isOneDayOld = (Date.now() - updateTime) >= ONE_DAY;
                        m.hasNewUp = !(hasSeenUpdate && isOneDayOld);
                    }
                } else {
                    m.hasNewUp = false;
                }

                m.isClr = m.latestEp && m.latestEp === m.lastReadEp && !m.hasNewUp;

                if (m.hasNewUp) {
                    upCounts[cat]++;
                    upCounts.all++;
                }
                listByCategory[cat].push(m);
            });
        }

        let markList = listByCategory[TokiStore.state.activeTab] || [];

        const currentSort = TokiStore.getPref();
        const rawPinUp = TokiStorage.getItem(PIN_UP_KEY);
        const pinUpMode = (rawPinUp === false || rawPinUp === 'false') ? false : true;
        const rawPinClr = TokiStorage.getItem(PIN_CLR_KEY);
        const pinClrMode = (rawPinClr === false || rawPinClr === 'false') ? false : true;
        const rawSortAsc = TokiStorage.getItem(SORT_ASC_KEY);
        const sortAsc = (rawSortAsc === true || rawSortAsc === 'true');

        markList.sort((a, b) => {
            const aMissing = !!a.isMissing;
            const bMissing = !!b.isMissing;
            if (aMissing !== bMissing) return aMissing ? -1 : 1;

            const aUp = !!a.hasNewUp;
            const bUp = !!b.hasNewUp;
            if (pinUpMode && aUp !== bUp) return aUp ? -1 : 1;

            const aClr = !!a.isClr;
            const bClr = !!b.isClr;
            if (pinClrMode && aClr !== bClr) return aClr ? 1 : -1;

            const getSortTime = (x) => x.exactUpdatedAt || x.parsedUpdatedAt || x.latestUpdatedAt || x.addedAt || 0;

            let cmp = 0;
            if (currentSort === 'siteUpdateDesc') {
                cmp = getSortTime(a) - getSortTime(b);
            } else if (currentSort === 'readDesc') {
                cmp = (a.lastReadAt || 0) - (b.lastReadAt || 0);
                if (cmp === 0) {
                    cmp = getSortTime(a) - getSortTime(b);
                    if (cmp === 0) {
                        cmp = (a.addedAt || 0) - (b.addedAt || 0);
                    }
                }
            } else if (currentSort === 'addedDesc') {
                cmp = (a.addedAt || 0) - (b.addedAt || 0);
            } else if (currentSort === 'titleAsc') {
                cmp = b.title.localeCompare(a.title);
            }
            return sortAsc ? cmp : -cmp;
        });

        const allGenres = new Set();
        markList.forEach(m => { 
            if (m.genres) {
                m.genres.split(' ').forEach(g => { if (g) allGenres.add(g); });
            }
        });
        const sortedGenres = Array.from(allGenres).sort();

        const stats = { total: markList.length, ongoing: 0, completed: 0, unread: 0, reading: 0 };
        markList.forEach(m => {
            if (m.status === 'completed') stats.completed++; else stats.ongoing++;
            if (m.lastReadEp) stats.reading++; else stats.unread++;
        });

        let html = `
            <div class="toki-stats-grid">
                <div class="toki-stat-item total"><span class="label">📚 전체</span><span class="value">${stats.total}</span></div>
                <div class="toki-stat-item ongoing"><span class="label">▶ 연재중</span><span class="value" style="color:#0984e3">${stats.ongoing}</span></div>
                <div class="toki-stat-item completed"><span class="label">🏁 완결</span><span class="value" style="color:#e1b12c">${stats.completed}</span></div>
                <div class="toki-stat-item reading"><span class="label">📖 읽는중</span><span class="value" style="color:#00b894">${stats.reading}</span></div>
                <div class="toki-stat-item unread"><span class="label">📦 안읽음</span><span class="value" style="color:#ff7675">${stats.unread}</span></div>
            </div>
        `;

        html += `
            <div class="toki-category-tabs">
                <button class="toki-tab-btn ${TokiStore.state.activeTab === 'manhwa' ? 'active' : ''}" data-category="manhwa">
                    🌸 만화 ${upCounts.manhwa > 0 ? `<span class="tab-badge has-up">${upCounts.manhwa}</span>` : ''}
                </button>
                <button class="toki-tab-btn ${TokiStore.state.activeTab === 'webtoon' ? 'active' : ''}" data-category="webtoon">
                    ⚡ 웹툰 ${upCounts.webtoon > 0 ? `<span class="tab-badge has-up">${upCounts.webtoon}</span>` : ''}
                </button>
                <button class="toki-tab-btn ${TokiStore.state.activeTab === 'novel' ? 'active' : ''}" data-category="novel">
                    ✍️ 소설 ${upCounts.novel > 0 ? `<span class="tab-badge has-up">${upCounts.novel}</span>` : ''}
                </button>
            </div>
        `;

        if (isMobile) {
            html += `
                <div class="toki-control-bar" style="margin-bottom:10px;">
                    <div class="toki-search-wrap">
                        <span class="toki-search-icon">🔍</span>
                        <input type="text" id="toki-search-input" placeholder="제목/작가 검색..." value="${TokiStore.state.searchQuery || ''}" autocomplete="off">
                        <button id="toki-search-clear" class="toki-search-clear" style="display: ${TokiStore.state.searchQuery ? 'flex' : 'none'};">✕</button>
                    </div>
                    <div class="toki-filter-bar">
                        <button id="btnFilterReset" class="toki-filter-btn reset">↺ 초기화</button>
                        <button id="btnFilterMode" class="toki-mode-btn ${TokiStore.state.filterMode === 'OR' ? 'or-mode' : ''}">${TokiStore.state.filterMode} 🔄</button>
                        <div class="toki-dropdown">
                            <button id="btnFilterGenre" class="toki-filter-btn">장르 선택 ▾</button>
                            <div id="genreDropdown" class="toki-dropdown-menu">
                                ${sortedGenres.map(g => `<div class="toki-genre-item" data-val="${g}"><span class="chk">✓</span> ${g}</div>`).join('')}
                                <div class="toki-mobile-close" id="btnCloseGenre">선택 완료 및 닫기</div>
                            </div>
                        </div>
                        <button class="toki-filter-btn state-toggle" data-val="unread"><div class="chk"></div>안읽음</button>
                        <button class="toki-filter-btn state-toggle" data-val="reading"><div class="chk"></div>읽는중</button>
                        <button class="toki-filter-btn state-toggle" data-val="ongoing"><div class="chk"></div>연재</button>
                        <button class="toki-filter-btn state-toggle" data-val="completed"><div class="chk"></div>완결</button>
                    </div>
                    <div class="toki-sort-row">
                        <div class="toki-sort-main">
                            <select id="sortSelect">
                                <option value="siteUpdateDesc" ${currentSort === 'siteUpdateDesc' ? 'selected' : ''}>최근 업데이트순</option>
                                <option value="readDesc" ${currentSort === 'readDesc' ? 'selected' : ''}>최근 열람순</option>
                                <option value="addedDesc" ${currentSort === 'addedDesc' ? 'selected' : ''}>최근 등록순</option>
                                <option value="titleAsc" ${currentSort === 'titleAsc' ? 'selected' : ''}>가나다순</option>
                            </select>
                            <button id="sortDirBtn" class="toki-btn">
                                ${sortAsc ? '🔼 오름차순' : '🔽 내림차순'}
                            </button>
                        </div>
                        <div class="toki-pin-group">
                            <label class="toki-pin-toggle">
                                <input type="checkbox" id="pinUpCheck" ${pinUpMode ? 'checked' : ''}> 📌 UP 고정
                            </label>
                            <label class="toki-pin-toggle clr-pin">
                                <input type="checkbox" id="pinClrCheck" ${pinClrMode ? 'checked' : ''}> ⬇️ CLR 고정
                            </label>
                        </div>
                    </div>
                    <div class="toki-sync-group">
                        <div class="toki-action-row">
                            <button id="importDataBtn" class="btn-import">가져오기</button>
                            <button id="exportDataBtn" class="btn-export">내보내기</button>
                        </div>
                        <div class="toki-action-row">
                            <button id="syncSettingsBtn">☁️ 웹 동기화</button>
                            <button id="checkUpdatesBtn" class="toki-scan-btn"><span class="scan-icon">🔄</span> <span class="btn-text">스캔</span></button>
                        </div>
                    </div>
                </div>
            `;
        } else {
            html += `
                <div class="toki-control-bar" style="margin-bottom:10px;">
                    <div class="toki-filter-bar">
                        <button id="btnFilterReset" class="toki-filter-btn reset">↺ 초기화</button>
                        <button id="btnFilterMode" class="toki-mode-btn ${TokiStore.state.filterMode === 'OR' ? 'or-mode' : ''}">${TokiStore.state.filterMode} 🔄</button>
                        <div class="toki-dropdown">
                            <button id="btnFilterGenre" class="toki-filter-btn">장르 선택 ▾</button>
                            <div id="genreDropdown" class="toki-dropdown-menu">
                                ${sortedGenres.map(g => `<div class="toki-genre-item" data-val="${g}"><span class="chk">✓</span> ${g}</div>`).join('')}
                            </div>
                        </div>
                        <button class="toki-filter-btn state-toggle" data-val="unread"><div class="chk"></div>안읽음</button>
                        <button class="toki-filter-btn state-toggle" data-val="reading"><div class="chk"></div>읽는중</button>
                        <button class="toki-filter-btn state-toggle" data-val="ongoing"><div class="chk"></div>연재</button>
                        <button class="toki-filter-btn state-toggle" data-val="completed"><div class="chk"></div>완결</button>
                    </div>
                    <div style="flex-grow:1"></div>
                    <div class="toki-search-wrap">
                        <span class="toki-search-icon">🔍</span>
                        <input type="text" id="toki-search-input" placeholder="제목/작가 검색..." value="${TokiStore.state.searchQuery || ''}" autocomplete="off">
                        <button id="toki-search-clear" class="toki-search-clear" style="display: ${TokiStore.state.searchQuery ? 'flex' : 'none'};">✕</button>
                    </div>
                </div>
                <div class="toki-control-bar" style="margin-top:0;">
                    <div class="toki-dropdown">
                        <button id="btnSortSelect" class="toki-filter-btn" style="min-width:140px; justify-content:space-between;">
                            ${({siteUpdateDesc:'최근 업데이트순', readDesc:'최근 열람순', addedDesc:'최근 등록순', titleAsc:'가나다순'})[currentSort]} ▾
                        </button>
                        <div id="sortDropdown" class="toki-dropdown-menu" style="width:160px; grid-template-columns: 1fr;">
                            <div class="toki-sort-item ${currentSort === 'siteUpdateDesc' ? 'active' : ''}" data-val="siteUpdateDesc">최근 업데이트순</div>
                            <div class="toki-sort-item ${currentSort === 'readDesc' ? 'active' : ''}" data-val="readDesc">최근 열람순</div>
                            <div class="toki-sort-item ${currentSort === 'addedDesc' ? 'active' : ''}" data-val="addedDesc">최근 등록순</div>
                            <div class="toki-sort-item ${currentSort === 'titleAsc' ? 'active' : ''}" data-val="titleAsc">가나다순</div>
                        </div>
                    </div>
                    <button id="sortDirBtn" class="toki-btn" style="padding:6px 10px; font-size:12px; background:var(--toki-bg); border:1px solid var(--toki-filter-border); color:var(--toki-text); margin:0 5px;">
                        ${sortAsc ? '🔼 오름차순' : '🔽 내림차순'}
                    </button>
                    <label class="toki-pin-toggle" style="margin-right:5px;">
                        <input type="checkbox" id="pinUpCheck" ${pinUpMode ? 'checked' : ''}> 📌 UP 고정
                    </label>
                    <label class="toki-pin-toggle clr-pin">
                        <input type="checkbox" id="pinClrCheck" ${pinClrMode ? 'checked' : ''}> ⬇️ CLR 고정
                    </label>
                    <div style="flex-grow:1"></div>
                    <div class="toki-sync-group" style="display:flex; gap:8px;">
                        <button id="syncSettingsBtn" style="padding:8px 12px; background:#4b6584; color:white; border:none; border-radius:6px; font-weight:bold; cursor:pointer; font-size:12px;">☁️ 웹 동기화</button>
                        <button id="importDataBtn" class="btn-import" style="padding:8px 12px; background:#2d3436; color:white; border:none; border-radius:6px; font-weight:bold; cursor:pointer; font-size:12px;">가져오기</button>
                        <button id="exportDataBtn" class="btn-export" style="padding:8px 12px; background:#2d3436; color:white; border:none; border-radius:6px; font-weight:bold; cursor:pointer; font-size:12px;">내보내기</button>
                        <button id="checkUpdatesBtn" class="toki-scan-btn" style="padding:8px 16px; background:#0984e3; color:white; border:none; border-radius:6px; font-weight:bold; cursor:pointer; box-shadow:0 2px 5px rgba(9, 132, 227, 0.3);"><span class="scan-icon">🔄</span> <span class="btn-text">스캔</span></button>
                    </div>
                </div>
            `;
        }

        html += `<div style="min-height: 85vh;">`;

        if (markList.length === 0) {
            html += `
                <div style="text-align:center; padding:80px 0; background:var(--toki-empty-bg); border-radius:12px; border:1px dashed var(--toki-border-dashed);">
                    <div style="font-size:50px; margin-bottom:15px; opacity:0.5;">📁</div>
                    <div style="font-size:18px; font-weight:bold; color:var(--toki-text-sub);">표시할 북마크가 비어있습니다.</div>
                </div>
            `;
        } else {
            html += `<div id="toki-card-list-wrap" style="display:flex; flex-direction:column;">`;
            markList.forEach(m => {
                const isMissing = m.isMissing === true;
                const badgeHtml = isMissing ? `<span class="toki-missing-badge">주소 끊김</span>` : (m.hasNewUp ? `<span class="toki-up-badge">UP</span>` : (m.isClr ? `<span class="toki-clr-badge">CLR</span>` : ''));
                const paidInfo = (m.paidEps && m.paidEps.length > 0) ? `<div class="toki-genre" style="color:#ff7675; font-weight:bold; margin-top:2px;">[🔒 유료 대기: ${m.paidEps.length}개]</div>` : '';
                const genreHtml = (m.genres ? `<div class="toki-genre">${m.genres}</div>` : '') + paidInfo;
                const authorHtml = m.author ? `<div class="toki-author">✍️ ${m.author}</div>` : '';
                const displayTime = m.exactUpdatedAt || m.parsedUpdatedAt;
                const siteDateText = displayTime ? `(${formatDateTime(displayTime)})` : '';
                const readDateText = m.lastReadAt ? `(${formatDateTime(m.lastReadAt)})` : '';
                const statusBadge = m.status === 'completed'
                    ? `<span style="font-size:10px; background:#e1b12c; color:white; border-radius:4px; padding:0 5px; height:18px; display:inline-flex; align-items:center; justify-content:center; font-weight:800; line-height:1; flex-shrink:0;">완결</span>`
                    : `<span style="font-size:10px; background:#0984e3; color:white; border-radius:4px; padding:0 5px; height:18px; display:inline-flex; align-items:center; justify-content:center; font-weight:800; line-height:1; flex-shrink:0;">연재</span>`;

                let actionBtns = '';
                if (isMissing) {
                    actionBtns = `<button data-id="${m.id}" data-category="${m.category}" class="toki-btn toki-btn-main toki-recovery-btn" style="background:#ff4757; color:white; border:none; width:100%;">🔍 새 주소로 데이터 승계</button>`;
                } else if (!m.lastReadEpLink && !m.lastReadEp) {
                    actionBtns = `<a href="${m.firstEpLink || m.url}" class="toki-btn toki-btn-main" style="background:#00b894; color:white;">첫화부터 보기</a>`;
                } else if (m.isClr) {
                    actionBtns = `
                        <a href="${m.lastReadEpLink || m.url}" class="toki-btn toki-btn-main" style="background:#0984e3; color:white;">이어보기 (${m.lastReadEp})</a>
                        <a href="#" class="toki-btn toki-btn-sub toki-no-action-btn" style="background:var(--toki-done-bg); color:var(--toki-done-text); cursor:default;">정주행 완료</a>
                    `;
                } else if (m.nextEpLink === '#disabled') {
                    const nextText = m.nextEp === '다음화' ? '다음화 점검 중' : `다음화 점검 중 (${m.nextEp})`;
                    actionBtns = `
                        <a href="${m.lastReadEpLink || m.url}" class="toki-btn toki-btn-main" style="background:#0984e3; color:white;">이어보기 (${m.lastReadEp})</a>
                        <a href="#" class="toki-btn toki-btn-sub toki-no-action-btn" style="background:var(--toki-done-bg); color:var(--toki-done-text); cursor:not-allowed;">${nextText}</a>
                    `;
                } else {
                    const nextText = m.nextEp ? (m.nextEp === '다음화' ? '다음화 보기' : `다음화 보기 (${m.nextEp})`) : '다음화 보기';
                    const nextTargetUrl = m.nextEpLink || m.url;
                    actionBtns = `
                        <a href="${m.lastReadEpLink || m.url}" class="toki-btn toki-btn-main" style="background:#0984e3; color:white;">이어보기 (${m.lastReadEp})</a>
                        <a href="${nextTargetUrl}" class="toki-btn toki-btn-sub" style="background:#ff4757; color:white;">${nextText}</a>
                    `;
                }

                html += `
                <div class="toki-card ${isMissing ? 'is-missing' : (m.isClr ? 'is-clr' : '')}" id="bookmark-${m.id}" data-title="${m.title.replace(/"/g, '&quot;')}" data-author="${m.author ? m.author.replace(/"/g, '&quot;') : ''}" data-status="${m.status}" data-reading="${m.lastReadEp != null}" data-genres="${m.genres}" style="${(!isMissing && m.hasNewUp) ? 'background:var(--toki-highlight-bg); border-color:var(--toki-highlight-border);' : ''}">
                    <a class="toki-card-top" ${isMissing ? 'href="#" class="toki-card-top toki-no-action-btn"' : `href="${m.url}"`}>
                        <div class="toki-thumb">
                            <img src="${m.thumb}" alt="thumb">
                        </div>
                        <div class="toki-info">
                            <div class="toki-title">
                                ${statusBadge}
                                <span class="title-text" style="word-break:keep-all;">${m.title}</span>
                                ${badgeHtml}
                            </div>
                            ${genreHtml}
                            ${authorHtml}
                            <div class="toki-meta-box">
                                <div class="toki-meta-row">📡 업데이트: <strong style="color:#ff4757; margin-left:5px;">${m.latestEp || '없음'}</strong> <span class="toki-date-sub">${siteDateText}</span></div>
                                <div class="toki-meta-row">👀 마지막 열람: <strong style="color:#00b894; margin-left:5px;">${m.lastReadEp || '기록없음'}</strong> <span class="toki-date-sub">${readDateText}</span></div>
                            </div>
                        </div>
                    </a>
                    <div class="toki-actions">
                        ${actionBtns}
                        <a href="#" data-id="${m.id}" data-category="${m.category}" class="toki-btn toki-btn-del toki-del-btn">삭제</a>
                    </div>
                </div>`;
            });
            html += `</div>`;
            
            html += `
                <div id="toki-search-empty" style="display:none; text-align:center; padding:80px 0; background:var(--toki-empty-bg); border-radius:12px; border:1px dashed var(--toki-border-dashed);">
                    <div style="font-size:50px; margin-bottom:15px; opacity:0.5;">🔍</div>
                    <div style="font-size:18px; font-weight:bold; color:var(--toki-text-sub);">검색 결과가 없습니다.</div>
                </div>
            `;
        }

        html += `</div>`;

        const activeId = document.activeElement ? document.activeElement.id : null;
        const cursorStart = document.activeElement && document.activeElement.id === 'toki-search-input' ? document.activeElement.selectionStart : null;
        const cursorEnd = document.activeElement && document.activeElement.id === 'toki-search-input' ? document.activeElement.selectionEnd : null;

        wrapper.innerHTML = html;

        if (activeId) {
            const el = document.getElementById(activeId);
            if (el) {
                el.focus();
                if (activeId === 'toki-search-input' && cursorStart !== null) {
                    el.setSelectionRange(cursorStart, cursorEnd);
                }
            }
        }

        if (!wrapper.dataset.listener) {
            wrapper.addEventListener('click', async (e) => {
                if (e.target.closest('a[href="#"]') || e.target.closest('.toki-no-action-btn') || e.target.closest('.toki-del-btn')) {
                    e.preventDefault();
                }
                const delBtn = e.target.closest('.toki-del-btn');
                if (delBtn) {
                    const id = delBtn.getAttribute('data-id');
                    const category = delBtn.getAttribute('data-category');
                    await removeTokiLocalBookmark(id, category, e);
                }
                
                const recBtn = e.target.closest('.toki-recovery-btn');
                if (recBtn) {
                    const id = recBtn.getAttribute('data-id');
                    const category = recBtn.getAttribute('data-category');
                    if (typeof TokiView.showRecoveryModal === 'function') {
                        TokiView.showRecoveryModal(id, category, recBtn);
                    }
                }
            });
            wrapper.dataset.listener = 'true';
        }

        TokiView.applyFilters();

        document.querySelectorAll('.toki-tab-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                TokiStore.state.activeTab = this.dataset.category;
                TokiStorage.setItem('toki_fav_last_tab', TokiStore.state.activeTab);
                TokiView.renderFavoritesList();
            });
        });

        const searchInput = document.getElementById('toki-search-input');
        const searchClear = document.getElementById('toki-search-clear');

        if (searchInput && searchClear) {
            const preventSiteInterference = (e) => e.stopPropagation();
            searchInput.addEventListener('keydown', (e) => {
                preventSiteInterference(e);
                if (e.key === 'Enter') e.target.blur();
            });
            searchInput.addEventListener('keyup', preventSiteInterference);
            searchInput.addEventListener('keypress', preventSiteInterference);

            searchInput.addEventListener('input', (e) => {
                preventSiteInterference(e);
                TokiStore.state.searchQuery = e.target.value;
                searchClear.style.display = TokiStore.state.searchQuery ? 'flex' : 'none';
                
                const currentScrollY = window.scrollY;
                TokiView.applyFilters();
                window.scrollTo(0, currentScrollY);
            });

            searchClear.addEventListener('click', (e) => {
                e.preventDefault();
                searchInput.value = '';
                TokiStore.state.searchQuery = '';
                searchClear.style.display = 'none';
                
                const currentScrollY = window.scrollY;
                TokiView.applyFilters();
                window.scrollTo(0, currentScrollY);
                
                if (!isMobile) searchInput.focus();
            });
        }

        const btnFilterMode = document.getElementById('btnFilterMode');
        btnFilterMode.addEventListener('click', () => {
            TokiStore.state.filterMode = TokiStore.state.filterMode === 'AND' ? 'OR' : 'AND';
            btnFilterMode.innerText = `${TokiStore.state.filterMode} 🔄`;
            if (TokiStore.state.filterMode === 'OR') btnFilterMode.classList.add('or-mode');
            else btnFilterMode.classList.remove('or-mode');
            TokiView.applyFilters();
        });

        document.querySelectorAll('.state-toggle').forEach(btn => {
            const val = btn.dataset.val;
            if (TokiStore.state.filters.states.includes(val)) btn.classList.add('active');
            btn.addEventListener('click', function() {
                this.classList.toggle('active');
                if (this.classList.contains('active')) TokiStore.state.filters.states.push(val);
                else TokiStore.state.filters.states = TokiStore.state.filters.states.filter(v => v !== val);
                TokiView.applyFilters();
            });
        });

        const genreDropdown = document.getElementById('genreDropdown');
        const genreBtn = document.getElementById('btnFilterGenre');
        genreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            genreDropdown.classList.toggle('show');
        });

        const btnCloseGenre = document.getElementById('btnCloseGenre');
        if (btnCloseGenre) {
            btnCloseGenre.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                genreDropdown.classList.remove('show');
            });
        }

        document.querySelectorAll('.toki-genre-item').forEach(item => {
            const val = item.dataset.val;
            if (TokiStore.state.filters.genres.includes(val)) item.classList.add('active');

            item.addEventListener('click', (e) => {
                e.stopPropagation();
                item.classList.toggle('active');
                const isActive = item.classList.contains('active');
                if (isActive && !TokiStore.state.filters.genres.includes(val)) TokiStore.state.filters.genres.push(val);
                else if (!isActive) TokiStore.state.filters.genres = TokiStore.state.filters.genres.filter(v => v !== val);
                TokiView.applyFilters();
            });
        });

        document.getElementById('btnFilterReset').addEventListener('click', () => {
            TokiStore.state.filters = { states: [], genres: [] };
            TokiStore.state.searchQuery = '';
            const sInput = document.getElementById('toki-search-input');
            const sClear = document.getElementById('toki-search-clear');
            if (sInput) sInput.value = '';
            if (sClear) sClear.style.display = 'none';
            document.querySelectorAll('.state-toggle').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.toki-genre-item').forEach(b => b.classList.remove('active'));
            TokiView.applyFilters();
        });

        const sortDropdown = document.getElementById('sortDropdown');
        const sortBtn = document.getElementById('btnSortSelect');
        if (sortBtn && sortDropdown) {
            sortBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                sortDropdown.classList.toggle('show');
            });
            document.querySelectorAll('.toki-sort-item').forEach(item => {
                item.addEventListener('click', () => {
                    TokiStore.setPref(item.dataset.val);
                    TokiView.renderFavoritesList();
                });
            });
        }

        const sortSelect = document.getElementById('sortSelect');
        if (sortSelect) sortSelect.addEventListener('change', function() { TokiStore.setPref(this.value); TokiView.renderFavoritesList(); });
        document.getElementById('sortDirBtn').addEventListener('click', function() { const rawSortAsc = TokiStorage.getItem(SORT_ASC_KEY); const currentAsc = (rawSortAsc === true || rawSortAsc === 'true'); TokiStorage.setItem(SORT_ASC_KEY, (!currentAsc).toString()); TokiView.renderFavoritesList(); });
        document.getElementById('pinUpCheck').addEventListener('change', function() { TokiStorage.setItem(PIN_UP_KEY, this.checked); TokiView.renderFavoritesList(); });
        document.getElementById('pinClrCheck').addEventListener('change', function() { TokiStorage.setItem(PIN_CLR_KEY, this.checked); TokiView.renderFavoritesList(); });
        document.getElementById('syncSettingsBtn').addEventListener('click', () => TokiGist.showSettingsModal());
        const scanBtn = document.getElementById('checkUpdatesBtn');
        let pressTimer;
        let isLongPress = false;
        let isPressed = false;

        const triggerForceScan = () => {
            if (TokiStore.state.isScanning) { TokiUI.toast('이미 스캔 중입니다.', 'error'); return; }
            isLongPress = true;
            if (navigator.vibrate) navigator.vibrate(40);
            
            scanBtn.classList.remove('pressing');
            scanBtn.disabled = true;
            scanBtn.classList.add('scanning');
            
            const textSpan = scanBtn.querySelector('.btn-text');
            if (textSpan) textSpan.textContent = '포스 모드 실행';
            else scanBtn.innerText = '포스 모드 실행';
            
            setTimeout(() => {
                TokiStorage.removeItem(SCAN_QUEUE_KEY);
                TokiScanner.runBackgroundScan('force');
            }, 600);
        };

        const startPress = (e) => {
            if (e.type === 'mousedown' && e.button !== 0) return;
            if (TokiStore.state.isScanning) return;
            isPressed = true;
            isLongPress = false;
            scanBtn.classList.add('pressing');
            pressTimer = setTimeout(triggerForceScan, 1000);
        };

        const cancelPress = () => {
            if (!isPressed) return;
            isPressed = false;
            scanBtn.classList.remove('pressing');
            clearTimeout(pressTimer);
        };

        const executeClick = (e) => {
            if (isLongPress) return;
            if (TokiStore.state.isScanning) { TokiUI.toast('이미 스캔 중입니다.', 'error'); return; }
            
            if (e.shiftKey) {
                triggerForceScan();
            } else {
                scanBtn.disabled = true;
                scanBtn.classList.add('scanning');
                const textSpan = scanBtn.querySelector('.btn-text');
                if (textSpan) textSpan.textContent = '스마트 모드 실행';
                else scanBtn.innerText = '스마트 모드 실행';
                
                setTimeout(() => {
                    TokiStorage.removeItem(SCAN_QUEUE_KEY);
                    TokiScanner.runBackgroundScan('smart');
                }, 600);
            }
        };

        scanBtn.addEventListener('mousedown', startPress);
        scanBtn.addEventListener('touchstart', startPress, {passive: true});
        scanBtn.addEventListener('mouseup', cancelPress);
        scanBtn.addEventListener('mouseleave', cancelPress);
        scanBtn.addEventListener('touchend', cancelPress);
        scanBtn.addEventListener('touchcancel', cancelPress);
        scanBtn.addEventListener('click', executeClick);
        scanBtn.addEventListener('contextmenu', (e) => { e.preventDefault(); });
        document.getElementById('exportDataBtn').addEventListener('click', exportData);
        document.getElementById('importDataBtn').addEventListener('click', importData);
    }

    if (typeof window !== 'undefined') {
        window.TokiStore = TokiStore;
        window.TokiView = TokiView;
        window.TokiParser = TokiParser;
        window.TokiScanner = TokiScanner;
        window.TokiApp = TokiApp;
        window.TokiCrypt = TokiCrypt;
        window.TokiGist = TokiGist;
    }
    
    window.addEventListener('visibilitychange', () => {
        if (typeof TokiGist !== 'undefined' && TokiGist.getMode()) {
            if (document.visibilityState === 'hidden') {
                if (TokiStorage.getItem('toki_unpushed_changes') === 'true') {
                    TokiGist.push(true);
                }
            } else if (document.visibilityState === 'visible') {
                TokiGist.pull().then(success => {
                    if (success && location.pathname === '/favorites' && !document.getElementById('toki-sync-loading')) {
                        const dirty = TokiStorage.getItem(DIRTY_KEY);
                        if (dirty !== '0') TokiView.renderFavoritesPage();
                    }
                });
            }
        }
    });

    (async () => {
        await TokiApp.init();
        if (typeof TokiGist !== 'undefined' && TokiGist.getMode()) {
            await TokiGist.pull();
        }
        if (typeof TokiScanner !== 'undefined') {
            TokiScanner.runBackgroundScan('auto');
        }
    })();
})();