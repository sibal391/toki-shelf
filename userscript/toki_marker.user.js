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
// @grant           GM_deleteValue
// @grant           GM_getValue
// @grant           GM_setValue
// @grant           GM_xmlhttpRequest
// ==/UserScript==

(function() {
	"use strict";
	var s = new Set();
	var _css = async (t) => {
		if (s.has(t)) return;
		s.add(t);
		((c) => {
			if (typeof GM_addStyle === "function") GM_addStyle(c);
			else (document.head || document.documentElement).appendChild(document.createElement("style")).append(c);
		})(t);
	};
	_css(":root,[data-theme=light]{--toki-bg:#fff;--toki-bg-sub:#f8f9fa;--toki-bg-input:#fff;--toki-border:#e9ecef;--toki-border-light:#eee;--toki-border-dashed:#dcdde1;--toki-text:#2d3436;--toki-text-sub:#636e72;--toki-text-muted:#a4b0be;--toki-text-label:#b2bec3;--toki-card-shadow:0 1px 3px #0000000a;--toki-highlight-bg:#ffebeb;--toki-highlight-border:#fcc;--toki-empty-bg:#f8f9fa;--toki-delete-bg:#f1f2f6;--toki-clr-pin-bg:#f1f2f6;--toki-clr-pin-border:#dfe6e9;--toki-clr-pin-hover:#e2e6e9;--toki-clr-card-bg:#f1f5f9;--toki-clr-card-border:#cbd5e1;--toki-pin-bg:#ffebeb;--toki-pin-hover:#ffe3e3;--toki-genre-bg:#f8f9fa;--toki-genre-border:#e9ecef;--toki-genre-hover:#e2e6e9;--toki-filter-bg:#fff;--toki-filter-border:#dcdde1;--toki-filter-hover:#f1f2f6;--toki-dropdown-bg:white;--toki-dropdown-shadow:0 4px 12px #00000026;--toki-done-bg:#64748b;--toki-done-text:#fff;--toki-modal-bg:#fff;--toki-modal-cancel:#dfe6e9;--toki-missing-bg:#ff6b811a;--toki-missing-border:#ff4757}[data-theme=dark]{--toki-bg:#1e1e2e;--toki-bg-sub:#181825;--toki-bg-input:#11111b;--toki-border:#313244;--toki-border-light:#313244;--toki-border-dashed:#45475a;--toki-text:#cdd6f4;--toki-text-sub:#a6adc8;--toki-text-muted:#6c7086;--toki-text-label:#585b70;--toki-card-shadow:0 1px 3px #0000004d;--toki-highlight-bg:#3b1c2a;--toki-highlight-border:#5a3040;--toki-empty-bg:#181825;--toki-delete-bg:#313244;--toki-clr-pin-bg:#313244;--toki-clr-pin-border:#45475a;--toki-clr-pin-hover:#45475a;--toki-clr-card-bg:#1e293b;--toki-clr-card-border:#334155;--toki-pin-bg:#3b1c2a;--toki-pin-hover:#3a2030;--toki-genre-bg:#181825;--toki-genre-border:#313244;--toki-genre-hover:#45475a;--toki-filter-bg:#1e1e2e;--toki-filter-border:#45475a;--toki-filter-hover:#313244;--toki-dropdown-bg:#1e1e2e;--toki-dropdown-shadow:0 4px 12px #00000080;--toki-done-bg:#475569;--toki-done-text:#f8fafc;--toki-modal-bg:#1e1e2e;--toki-modal-cancel:#313244}@keyframes pulseUP{0%{transform:scale(1);box-shadow:0 0 #ff4757b3}70%{transform:scale(1.05);box-shadow:0 0 0 4px #ff475700}to{transform:scale(1);box-shadow:0 0 #ff475700}}@keyframes toastFadeIn{0%{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}@keyframes modalFadeIn{0%{opacity:0}to{opacity:1}}@keyframes modalSlideIn{0%{opacity:0;transform:translateY(-20px)}to{opacity:1;transform:translateY(0)}}@keyframes sheetSlideUp{0%{opacity:0;transform:translateY(28px)}to{opacity:1;transform:translateY(0)}}@keyframes alertPulse{0%{border-color:#ff475766;box-shadow:0 0 #ff475733}50%{border-color:#ff4757;box-shadow:0 0 0 4px #ff475700}to{border-color:#ff475766;box-shadow:0 0 #ff475700}}@keyframes spin{to{transform:rotate(360deg)}}.toki-up-badge{color:#fff;white-space:nowrap;background-color:#ff4757;border-radius:4px;flex-shrink:0;justify-content:center;align-items:center;height:18px;padding:0 5px;font-size:11px;font-weight:900;line-height:1;animation:2s infinite pulseUP;display:inline-flex}.toki-clr-badge{background-color:var(--toki-done-bg);color:var(--toki-done-text);white-space:nowrap;border-radius:4px;flex-shrink:0;justify-content:center;align-items:center;height:18px;padding:0 5px;font-size:11px;font-weight:900;line-height:1;display:inline-flex}.toki-missing-badge{color:#fff;white-space:nowrap;background-color:#ff4757;border-radius:4px;flex-shrink:0;justify-content:center;align-items:center;height:18px;margin-right:6px;padding:0 5px;font-size:11px;font-weight:900;line-height:1;display:inline-flex}.toki-card.is-missing{animation:2.5s infinite alertPulse;background:var(--toki-missing-bg)!important;border-color:var(--toki-missing-border)!important}.toki-card.is-clr{background:var(--toki-clr-card-bg)!important;border-color:var(--toki-clr-card-border)!important}.toki-recovery-modal{background:var(--toki-modal-bg);text-align:left;border-radius:12px;width:400px;max-width:90%;padding:24px;animation:.3s forwards modalSlideIn;box-shadow:0 10px 25px #0003}.toki-recovery-modal .toki-spinner{border:4px solid var(--toki-border);border-top-color:#ff4757;border-radius:50%;width:40px;height:40px;margin:20px auto;animation:1s linear infinite spin}.toki-recovery-item{border:1px solid var(--toki-border);cursor:pointer;background:var(--toki-bg-sub);border-radius:8px;gap:12px;margin-bottom:8px;padding:12px;transition:all .2s;display:flex}@media (hover:hover){.toki-recovery-item:hover{background:#ff47570d;border-color:#ff4757;transform:translateY(-2px)}}.toki-control-bar{background:var(--toki-bg-sub);border:1px solid var(--toki-border);box-shadow:var(--toki-card-shadow);border-radius:8px;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin:15px 0 25px;padding:12px 16px;display:flex}.toki-card{background:var(--toki-bg);border:1px solid var(--toki-border-light);box-shadow:var(--toki-card-shadow);border-radius:8px;flex-direction:column;gap:12px;margin-bottom:12px;padding:12px;display:flex}.toki-card-top{color:inherit;align-items:center;text-decoration:none;display:flex}.toki-thumb{background:var(--toki-delete-bg);border-radius:6px;flex-shrink:0;width:80px;height:100px;overflow:hidden}.toki-thumb img{object-fit:cover;width:100%;height:100%}.toki-info{flex-direction:column;justify-content:center;width:100%;padding-left:15px;display:flex}.toki-title{color:var(--toki-text);word-break:keep-all;align-items:center;gap:6px;margin-bottom:4px;font-size:16px;font-weight:800;line-height:1.4;display:flex}.toki-title .title-text{flex:1}.toki-genre{color:var(--toki-text-muted);margin-bottom:4px;font-size:11.5px;font-weight:500}.toki-author{color:var(--toki-text-sub);margin-bottom:4px;font-size:12px;font-weight:600}.toki-meta-box{flex-direction:column;gap:4px;display:flex}.toki-meta-row{color:var(--toki-text-sub);align-items:center;font-size:13px;display:flex}.toki-date-sub{color:var(--toki-text-muted);margin-left:6px;font-size:11px}.toki-actions{gap:8px;width:100%;display:flex}.toki-btn{text-align:center;cursor:pointer;border:none;border-radius:6px;justify-content:center;align-items:center;padding:10px 0;font-size:13px;font-weight:700;text-decoration:none;transition:filter .2s;display:flex}@media (hover:hover){.toki-btn:hover{filter:brightness(.95);color:#fff}}#toki-toast-container{z-index:10000001;flex-direction:column-reverse;align-items:center;gap:10px;display:flex;position:fixed;bottom:20px;left:50%;transform:translate(-50%)}.toki-toast{color:#fff;pointer-events:none;-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);white-space:nowrap;text-align:center;background:#2d3436f2;border:1px solid #ffffff1a;border-radius:50px;width:max-content;min-width:160px;padding:12px 24px;font-size:14px;font-weight:700;transition:opacity .2s,transform .2s;animation:.3s ease-out toastFadeIn;box-shadow:0 4px 15px #0003}.toki-toast.success{background:#00b894f2}.toki-toast.error{background:#ff4757f2}.toki-toast.hiding{opacity:0;transform:translateY(10px)}.toki-modal-backdrop{z-index:10000000;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);background:#00000080;justify-content:center;align-items:center;width:100%;height:100%;animation:.2s modalFadeIn;display:flex;position:fixed;top:0;left:0}.toki-modal{background:var(--toki-modal-bg);text-align:center;border-radius:12px;width:320px;max-width:90%;padding:24px;animation:.3s forwards modalSlideIn;box-shadow:0 10px 25px #0003}.toki-modal-title{color:var(--toki-text);margin-bottom:10px;font-size:18px;font-weight:800}.toki-modal-desc{color:var(--toki-text-sub);margin-bottom:20px;font-size:14px;line-height:1.5}.toki-modal-btns{justify-content:center;gap:10px;display:flex}.toki-modal-btn{cursor:pointer;border:none;border-radius:8px;flex:1;padding:10px;font-size:14px;font-weight:700}.toki-modal-btn.cancel{color:#2d3436;background:#dfe6e9}@media (hover:hover){.toki-modal-btn.cancel:hover{background:#b2bec3}}.toki-modal-btn.confirm{color:#fff;background:#ff4757}.toki-modal-btn.primary{color:#fff;background:#0984e3}.toki-filter-bar{flex-wrap:wrap;align-items:center;gap:8px;display:flex}.toki-filter-btn{cursor:pointer;border:1px solid var(--toki-filter-border);background:var(--toki-filter-bg);color:var(--toki-text-sub);-webkit-user-select:none;user-select:none;border-radius:20px;align-items:center;gap:6px;padding:6px 12px;font-size:13px;font-weight:700;transition:all .2s;display:flex}@media (hover:hover){.toki-filter-btn:hover{background:var(--toki-filter-hover)}}.toki-filter-btn.active{color:#fff;background:#0984e3;border-color:#0984e3}.toki-filter-btn.reset{color:#fff;background:#ff7675;border-color:#ff7675}@media (hover:hover){.toki-filter-btn.reset:hover{background:#d63031}}.toki-dropdown{position:relative}.toki-dropdown-menu{background:var(--toki-dropdown-bg);border:1px solid var(--toki-filter-border);box-shadow:var(--toki-dropdown-shadow);z-index:100;border-radius:8px;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:6px;width:600px;max-width:90vw;max-height:400px;margin-top:5px;padding:12px;display:none;position:absolute;top:100%;left:0;overflow-y:auto}.toki-dropdown-menu.show{display:grid}.toki-genre-item{cursor:pointer;background:var(--toki-genre-bg);border:1px solid var(--toki-genre-border);color:var(--toki-text-sub);border-radius:6px;justify-content:center;align-items:center;gap:4px;padding:6px 8px;font-size:12px;font-weight:700;transition:all .15s;display:flex}@media (hover:hover){.toki-genre-item:hover{background:var(--toki-genre-hover)}}.toki-genre-item.active{color:#fff;background:#0984e3;border-color:#0984e3}.toki-genre-item.active .chk{display:inline-block}.toki-genre-item .chk{margin-right:2px;display:none}.toki-mode-btn{cursor:pointer;color:#fff;-webkit-user-select:none;user-select:none;background:#2d3436;border:1px solid #2d3436;border-radius:20px;align-items:center;gap:6px;padding:6px 12px;font-size:13px;font-weight:900;transition:all .2s;display:flex}@media (hover:hover){.toki-mode-btn:hover{background:#636e72;border-color:#636e72}}.toki-mode-btn.or-mode{background:#00b894;border-color:#00b894}@media (hover:hover){.toki-mode-btn.or-mode:hover{background:#55efc4;border-color:#55efc4}}.toki-pin-toggle{color:#ff4757;cursor:pointer;background:var(--toki-pin-bg);border:1px solid var(--toki-highlight-border);-webkit-user-select:none;user-select:none;border-radius:6px;align-items:center;gap:4px;padding:6px 10px;font-size:13px;font-weight:800;transition:all .2s;display:flex}@media (hover:hover){.toki-pin-toggle:hover{background:var(--toki-pin-hover)}}.toki-pin-toggle input{cursor:pointer;margin:0}.toki-pin-toggle.clr-pin{color:var(--toki-text-sub);background:var(--toki-clr-pin-bg);border-color:var(--toki-clr-pin-border)}@media (hover:hover){.toki-pin-toggle.clr-pin:hover{background:var(--toki-clr-pin-hover)}}.toki-pin-toggle:has(input:checked){background:#ff47570d;border-color:#ff4757}.toki-pin-toggle.clr-pin:has(input:checked){background:#00b8940d;border-color:#00b894}.toki-sync-modal-bg{z-index:2000001;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);background:#0009;justify-content:center;align-items:center;width:100%;height:100%;animation:.2s modalFadeIn;display:flex;position:fixed;top:0;left:0}.toki-sync-modal-box{background:var(--toki-modal-bg);border-radius:16px;width:380px;max-width:90%;padding:28px;animation:.3s forwards modalSlideIn;position:relative;box-shadow:0 15px 35px #0000004d}.toki-unified-sync-modal{text-align:left;box-sizing:border-box;width:500px;max-width:94%;max-height:92vh;padding:22px;overflow-y:auto}.toki-sync-title{color:var(--toki-text);flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;font-size:19px;font-weight:900;display:flex}.status-toggle{color:#636e72;cursor:pointer;-webkit-user-select:none;user-select:none;white-space:nowrap;background:#dfe6e9;border:1px solid #b2bec3;border-radius:20px;padding:4px 12px;font-size:11px;font-weight:800;transition:all .2s}@media (hover:hover){.status-toggle:hover{color:#2d3436;background:#b2bec3}}.status-toggle.on{color:#fff;background:#00b894;border-color:#00b894}@media (hover:hover){.status-toggle.on:hover{background:#00a383}}.toki-sync-section{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:12px;margin-bottom:12px;padding:14px;transition:opacity .2s}.toki-sync-section-header{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;display:flex}.toki-sync-section-title{color:var(--toki-text);font-size:13.5px;font-weight:900}.toki-sync-section-sub{color:var(--toki-text-sub);font-size:11px;font-weight:600}.toki-sync-desc{color:var(--toki-text-sub);text-align:left;margin-bottom:20px;font-size:13.5px;line-height:1.6}.toki-sync-input{border:1px solid var(--toki-filter-border);background:var(--toki-bg-input);width:100%;color:var(--toki-text);box-sizing:border-box;border-radius:8px;margin-bottom:20px;padding:12px;font-family:monospace;font-size:13px}.toki-sync-btns{grid-template-columns:repeat(3,1fr);gap:10px;display:grid}.toki-sync-btn{cursor:pointer;background:var(--toki-bg);color:var(--toki-text);border:none;border:1px solid var(--toki-filter-border);border-radius:8px;padding:12px 5px;font-size:12.5px;font-weight:800;transition:all .2s}.toki-sync-btn.primary{color:#fff;background:#0984e3;border-color:#0984e3}.toki-sync-btn.success{color:#fff;background:#00b894;border-color:#00b894}.toki-sync-btn.cancel{background:var(--toki-modal-cancel);color:var(--toki-text);border:1px solid var(--toki-border)}@media (hover:hover){.toki-sync-btn:hover{opacity:.92;transform:translateY(-1px)}}.toki-sync-btn:disabled{opacity:.5;cursor:not-allowed;transform:none}.toki-sec-banner{background:var(--toki-bg-sub);border:1px solid var(--toki-border);text-align:left;border-radius:10px;margin-bottom:16px;padding:12px;transition:all .2s}.toki-sec-banner.active{background:#e67e2214;border-color:#e67e22}.toki-sec-badge{color:#e67e22;background:#e67e2226;border:1px solid #e67e2266;border-radius:20px;padding:4px 10px;font-size:11px;font-weight:800}.toki-transfer-field{margin-bottom:12px}.toki-transfer-label-row{justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;display:flex}.toki-transfer-label{color:var(--toki-text);margin-bottom:6px;font-size:12.5px;font-weight:800;display:block}.toki-transfer-hint{color:var(--toki-text-sub);font-size:11.5px;line-height:1.4}.toki-transfer-textarea{border:1px solid var(--toki-filter-border);background:var(--toki-bg-input);width:100%;height:88px;color:var(--toki-text);resize:vertical;box-sizing:border-box;word-break:break-all;border-radius:8px;margin-bottom:0;padding:10px;font-family:monospace;font-size:12px}.toki-transfer-textarea:focus{border-color:#0984e3;outline:none}.toki-transfer-stats{color:#00b894;background:#00b89414;border:1px solid #00b8944d;border-radius:6px;margin-bottom:10px;padding:8px 10px;font-size:12px;line-height:1.4}.toki-transfer-btn-row{gap:8px;margin-top:4px;display:flex}.toki-transfer-btn-row #toki-btn-import-merge{flex:1.4;padding:9px 8px}.toki-transfer-btn-row #toki-btn-import-overwrite,.toki-transfer-btn-row #toki-btn-import-file{flex:.8;padding:9px 6px}.toki-transfer-check{color:var(--toki-text-sub);cursor:pointer;-webkit-user-select:none;user-select:none;align-items:center;gap:6px;margin:4px 0 8px;font-size:12px;font-weight:700;display:flex}.toki-mini-btn{border:1px solid var(--toki-filter-border);background:var(--toki-bg);color:var(--toki-text);cursor:pointer;border-radius:6px;padding:4px 10px;font-size:11.5px;font-weight:800}@media (hover:hover){.toki-mini-btn:hover{color:#0984e3;border-color:#0984e3}}.toki-sheet-handle{display:none}.toki-export-controls{align-items:center;gap:8px;display:flex}.toki-export-select{flex:1;min-width:0;margin-bottom:0;padding:8px 10px;font-family:inherit;font-size:12.5px;font-weight:700}.toki-export-btn-group{flex-shrink:0;gap:8px;display:flex}.toki-export-btn-group .toki-sync-btn{white-space:nowrap;padding:8px 12px}.toki-gist-controls{align-items:center;gap:8px;margin-bottom:8px;display:flex}.toki-gist-controls #toki-sync-token{flex:1;min-width:0;margin-bottom:0;padding:9px 10px}.toki-gist-action-group{flex-shrink:0;gap:8px;display:flex}.toki-gist-action-group .toki-sync-btn{white-space:nowrap;padding:9px 12px}.toki-sync-footer{justify-content:space-between;align-items:center;gap:10px;padding-top:4px;display:flex}.toki-sync-footer #toki-sync-close{padding:9px 24px}.toki-stats-grid{grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:15px;padding:0 5px;display:grid}.toki-stat-item{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:10px;flex-direction:column;justify-content:center;align-items:center;gap:4px;padding:10px 5px;display:flex}.toki-stat-item .label{color:var(--toki-text-muted);font-size:11px;font-weight:800}.toki-stat-item .value{color:var(--toki-text);font-size:15px;font-weight:900}.toki-pc .toki-card{border-radius:8px;transition:all .2s}@media (hover:hover){.toki-pc .toki-card:hover{border-color:#0984e3;transform:translateY(-2px);box-shadow:0 4px 12px #0000001a}}.toki-pc .toki-actions{gap:10px;width:100%;margin-top:5px;display:flex}.toki-pc .toki-btn-main,.toki-pc .toki-btn-sub{flex:1}.toki-pc .toki-btn-del{flex:0 0 85px;background:var(--toki-delete-bg)!important;color:var(--toki-text-sub)!important}.toki-pc .btn-import,.toki-pc .btn-export{color:#fff!important;background:#2d3436!important}.toki-pc .toki-title .title-text{flex:none}.toki-pc #sortSelect{border-color:var(--toki-filter-border);height:32px;font-size:13px;transition:border-color .2s}.toki-pc #sortSelect:focus{border-color:#0984e3}.toki-mobile .toki-category-tabs{border-radius:10px;gap:6px;margin-bottom:12px;padding:4px}.toki-mobile .toki-tab-btn{border-radius:8px;gap:4px;padding:10px 4px;font-size:13px}.toki-mobile .tab-badge.has-up{padding:1px 4px;font-size:9.5px}.toki-mobile .toki-stats-grid{grid-template-columns:repeat(4,1fr)}.toki-mobile .toki-stat-item.total{flex-direction:row;grid-column:span 4;justify-content:space-between;padding:12px 20px}.toki-mobile .toki-control-bar{border-radius:12px;flex-direction:column;align-items:stretch;gap:12px;margin:10px 0;padding:14px}.toki-mobile .toki-filter-bar{grid-template-columns:repeat(4,1fr);gap:8px;display:grid}.toki-mobile .toki-filter-btn,.toki-mobile .toki-mode-btn,.toki-mobile .toki-dropdown{justify-content:center;width:100%;padding:10px 0;font-size:12px}.toki-mobile #btnFilterReset,.toki-mobile #btnFilterMode{grid-column:span 1}.toki-mobile .toki-dropdown{grid-column:span 2}.toki-mobile .state-toggle{grid-column:span 1}.toki-mobile #sortDirBtn .toki-icon-blue{font-weight:900;color:#0984e3!important}.toki-mobile .toki-sort-row{border-top:1px dashed var(--toki-border);flex-direction:column;gap:10px;padding-top:5px;display:flex}.toki-mobile .toki-sort-main{align-items:center;gap:8px;display:flex}.toki-mobile #sortSelect{border:1px solid var(--toki-filter-border);background:var(--toki-bg-input);height:44px;color:var(--toki-text);border-radius:6px;flex:1;font-weight:700}.toki-mobile #sortDirBtn{width:100px;height:44px;margin-right:0!important}.toki-mobile .toki-pin-group{grid-template-columns:1fr 1fr;gap:8px;display:grid}.toki-mobile .toki-pin-toggle{box-sizing:border-box;border-width:2px;justify-content:center;height:48px;padding:12px;font-size:12px}.toki-mobile .toki-pin-toggle input{width:18px;height:18px}.toki-mobile .toki-sync-group{flex-direction:column;gap:8px;display:flex}.toki-mobile .toki-action-row{grid-template-columns:1fr 1fr;gap:8px;display:grid}.toki-mobile .toki-action-row button{color:#fff;cursor:pointer;border:none;border-radius:8px;height:48px;font-size:13px;font-weight:800}.toki-mobile .btn-import,.toki-mobile .btn-export{background:#2d3436!important}.toki-mobile #syncSettingsBtn{background:#4b6584!important}.toki-mobile #checkUpdatesBtn{box-shadow:0 2px 5px #0984e34d}.toki-mobile .toki-sync-group button{width:100%;margin:0}.toki-mobile button,.toki-mobile .toki-btn,.toki-mobile .toki-pin-toggle,.toki-mobile select{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:transform .2s cubic-bezier(.25,1,.5,1),opacity .2s}@media (hover:none){.toki-mobile button:active,.toki-mobile .toki-btn:active,.toki-mobile .toki-pin-toggle:active{opacity:.7;transition:transform 50ms,opacity 50ms;transform:scale(.95)}.toki-scan-btn:active{opacity:1;transform:none}}.toki-scan-btn{will-change:transform;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:transform .4s cubic-bezier(.25,1,.5,1),background-color .4s;background-color:#0984e3!important}.toki-scan-btn.pressing{transform:scale(.95);background-color:#0652dd!important}.toki-scan-btn .scan-icon{transition:transform 1s linear;display:inline-block}.toki-scan-btn.pressing .scan-icon{transform:rotate(360deg)}.toki-scan-btn.scanning .scan-icon{animation:1s linear infinite toki-spin}@keyframes toki-spin{to{transform:rotate(360deg)}}.toki-scan-btn .btn-text{transition:opacity .2s;display:inline-block}.toki-scan-btn.fade-out .btn-text{opacity:0}.toki-mobile .toki-card{border-radius:12px;padding:12px}.toki-mobile .toki-thumb{width:75px;height:100px}.toki-mobile .toki-title{font-size:16px;line-height:1.4}.toki-mobile .toki-actions{margin-top:12px;align-items:stretch!important;gap:8px!important;display:flex!important}.toki-mobile .toki-actions .toki-btn{border-radius:10px!important;justify-content:center!important;align-items:center!important;height:52px!important;margin:0!important;padding:14px 0!important;font-size:12px!important;display:flex!important}.toki-mobile .toki-actions .toki-btn-main,.toki-mobile .toki-actions .toki-btn-sub{flex:1!important}.toki-mobile .toki-actions .toki-btn-del{font-weight:700;background:var(--toki-delete-bg)!important;border:1px solid var(--toki-border)!important;color:var(--toki-text-sub)!important;flex:0 0 75px!important}.toki-mobile .toki-dropdown-menu{z-index:2000000;border-radius:24px;grid-template-columns:repeat(2,1fr);gap:12px;width:90%;max-width:420px;max-height:85vh;padding:24px;position:fixed;top:50%;left:50%;overflow-y:auto;transform:translate(-50%,-50%);box-shadow:0 0 0 9999px #000000bf,0 25px 50px #00000080}.toki-mobile .toki-genre-item{border-radius:10px;padding:14px 8px;font-size:14px}.toki-mobile-close{cursor:pointer;color:#fff!important;text-align:center!important;background:#2d3436!important;border-radius:12px!important;grid-column:1/-1!important;margin-top:15px!important;padding:16px!important;font-size:15px!important;font-weight:800!important;box-shadow:0 4px 10px #0003!important}.toki-mobile.toki-sync-modal-bg{align-items:flex-end}.toki-mobile .toki-unified-sync-modal{width:100%;max-width:100%;max-height:90vh;padding:14px 16px calc(18px + env(safe-area-inset-bottom,0px)) 16px;overscroll-behavior:contain;border-radius:20px 20px 0 0;animation:.25s cubic-bezier(.22,1,.36,1) forwards sheetSlideUp}.toki-mobile .toki-sheet-handle{background:var(--toki-border-dashed);border-radius:999px;width:42px;height:4px;margin:0 auto 12px;display:block}.toki-mobile .toki-sync-title{margin-bottom:10px;font-size:17px}.toki-mobile .toki-sync-title .toki-pin-toggle{border-width:1.5px;height:38px;border-radius:19px!important;padding:0 12px!important;font-size:12px!important}.toki-mobile .toki-sync-section{border-radius:14px;margin-bottom:12px;padding:14px}.toki-mobile .toki-sync-section-header{margin-bottom:10px}.toki-mobile .toki-export-controls{flex-direction:column;align-items:stretch;gap:8px}.toki-mobile .toki-export-select{border-radius:10px;width:100%;height:46px;padding:0 12px;font-size:13.5px}.toki-mobile .toki-export-btn-group{grid-template-columns:1.35fr 1fr;gap:8px;width:100%;display:grid}.toki-mobile .toki-export-btn-group .toki-sync-btn{border-radius:10px;height:46px;padding:0 10px;font-size:13px}.toki-mobile .toki-mini-btn{border-radius:8px;min-height:36px;padding:6px 12px;font-size:12px}.toki-mobile .toki-transfer-textarea{border-radius:10px;height:92px;padding:10px 12px;font-size:13px}.toki-mobile .toki-transfer-check{min-height:38px;padding:4px 2px;font-size:12.5px}.toki-mobile .toki-transfer-check input{width:18px;height:18px}.toki-mobile .toki-transfer-btn-row{grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;display:grid}.toki-mobile .toki-transfer-btn-row #toki-btn-import-merge{border-radius:10px;grid-column:1/-1;height:48px;padding:0 12px;font-size:14px}.toki-mobile .toki-transfer-btn-row #toki-btn-import-overwrite,.toki-mobile .toki-transfer-btn-row #toki-btn-import-file{border-radius:10px;height:44px;padding:0 10px;font-size:13px}.toki-mobile .status-toggle{border-radius:17px;align-items:center;min-height:34px;padding:0 12px;font-size:11.5px;display:inline-flex}.toki-mobile .toki-gist-controls{flex-direction:column;align-items:stretch;gap:8px}.toki-mobile .toki-gist-controls #toki-sync-token{border-radius:10px;width:100%;height:46px;padding:0 12px;font-size:13.5px}.toki-mobile .toki-gist-action-group{grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;width:100%;display:grid}.toki-mobile .toki-gist-action-group .toki-sync-btn{border-radius:10px;height:46px;padding:0 12px;font-size:13.5px}.toki-mobile .toki-sync-footer{grid-template-columns:1.35fr 1fr;gap:8px;padding-top:6px;display:grid}.toki-mobile .toki-sync-footer .toki-pin-toggle{border-width:1.5px;justify-content:center;height:46px;border-radius:10px!important;padding:0 10px!important;font-size:12.5px!important}.toki-mobile .toki-sync-footer #toki-sync-close{border-radius:10px;width:100%;height:46px;padding:0;font-size:14px}.toki-mobile .toki-modal{border-radius:16px;width:340px;max-width:92%;padding:22px 18px}.toki-mobile .toki-modal-btn{border-radius:10px;min-height:46px;font-size:14px}.toki-sort-item{cursor:pointer;color:var(--toki-text-sub);border-radius:6px;padding:10px 15px;font-size:13px;font-weight:700;transition:all .2s}@media (hover:hover){.toki-sort-item:hover{background:var(--toki-bg-sub);color:#0984e3}}.toki-sort-item.active{color:#fff;background:#0984e3}.toki-icon-blue{display:none}.toki-search-wrap{background:var(--toki-bg-input);border:1px solid var(--toki-filter-border);border-radius:6px;align-items:center;height:34px;padding:0 10px;transition:border-color .2s,box-shadow .2s;display:flex;position:relative}.toki-search-wrap:focus-within{border-color:#0984e3;box-shadow:0 0 0 3px #0984e326}.toki-search-icon{color:var(--toki-text-muted);-webkit-user-select:none;user-select:none;margin-right:8px;font-size:13px}#toki-search-input{color:var(--toki-text);background:0 0;border:none;outline:none;width:180px;height:100%;padding:0;font-size:13px;font-weight:600}#toki-search-input::placeholder{color:var(--toki-text-muted);font-weight:500}.toki-search-clear{color:var(--toki-text-muted);cursor:pointer;background:0 0;border:none;justify-content:center;align-items:center;margin-left:6px;padding:0 4px;font-size:12px;font-weight:700;transition:color .2s;display:flex}@media (hover:hover){.toki-search-clear:hover{color:#ff4757}}.toki-mobile .toki-search-wrap{box-sizing:border-box;border-radius:8px;width:100%;height:44px;margin-bottom:8px}.toki-mobile #toki-search-input{width:100%;font-size:14px}.toki-mobile .toki-search-icon{font-size:15px}.toki-mobile .toki-search-clear{padding:0 8px;font-size:14px}.my-local-fav-heart{z-index:10!important;background:#0006!important;border-radius:50%!important;justify-content:center!important;align-items:center!important;width:38px!important;height:38px!important;padding:0!important;transition:background-color .2s,transform .2s!important;display:flex!important}@media (hover:hover){.my-local-fav-heart:hover{background:#0009!important;transform:scale(1.1)!important}}.my-local-fav-heart svg{transition:transform .2s,fill .2s,stroke .2s!important}.my-local-fav-heart:active svg{transform:scale(.8)!important}.toki-category-tabs{background:var(--toki-bg-sub);border:1px solid var(--toki-border);border-radius:12px;gap:12px;margin-bottom:20px;padding:6px;display:flex}.toki-tab-btn{color:var(--toki-text-sub);cursor:pointer;background:0 0;border:none;border-radius:9px;flex:1;justify-content:center;align-items:center;gap:8px;padding:12px 16px;font-size:14.5px;font-weight:800;transition:all .25s cubic-bezier(.4,0,.2,1);display:flex}@media (hover:hover){.toki-tab-btn:hover{background:var(--toki-bg);color:var(--toki-text);transform:translateY(-1px)}}.toki-tab-btn.active{background:#0984e31f;border:1px solid #0984e366;box-shadow:0 4px 12px #0984e333;color:#0984e3!important}.tab-badge{background:var(--toki-border);color:var(--toki-text-muted);border-radius:10px;padding:2px 6px;font-size:10px;font-weight:900;display:none}.tab-badge.has-up{background:#ff4757;border-radius:10px;justify-content:center;align-items:center;font-size:10.5px;animation:2s infinite pulseUP;display:inline-flex;box-shadow:0 2px 6px #ff475766;color:#fff!important}");
	var TokiStorage = {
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
						isMissing: runtimeObj.isMissing || void 0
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
							lastReadAt: typeof raw.lastReadAt === "number" ? raw.lastReadAt : null,
							nextEp: typeof raw.nextEp === "string" && raw.nextEp ? raw.nextEp : null,
							nextEpLink: typeof raw.nextEpLink === "string" && raw.nextEpLink ? raw.nextEpLink : null,
							addedAt: typeof raw.addedAt === "number" ? raw.addedAt : 0,
							latestUpdatedAt: typeof raw.latestUpdatedAt === "number" ? raw.latestUpdatedAt : 0,
							exactUpdatedAt: typeof raw.exactUpdatedAt === "number" ? raw.exactUpdatedAt : 0,
							parsedUpdatedAt: typeof raw.parsedUpdatedAt === "number" ? raw.parsedUpdatedAt : 0,
							lastScannedAt: typeof raw.lastScannedAt === "number" ? raw.lastScannedAt : null,
							paidEps: Array.isArray(raw.paidEps) ? raw.paidEps : [],
							paidToFreeTransitionAt: typeof raw.paidToFreeTransitionAt === "number" ? raw.paidToFreeTransitionAt : 0,
							isMissing: Boolean(raw.isMissing)
						};
						continue;
					}
					const storedObj = raw;
					const getFullLink = (epId) => {
						if (epId === "#disabled") return "#disabled";
						return epId ? `/${cat}/${workId}/${epId}` : null;
					};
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
						lastReadAt: storedObj.lastReadAt || null,
						nextEp: storedObj.nextEp || null,
						nextEpLink: getFullLink(storedObj.nextEpId),
						addedAt: storedObj.addedAt || 0,
						latestUpdatedAt: storedObj.latestUpdatedAt || 0,
						exactUpdatedAt: storedObj.updatedAt || 0,
						parsedUpdatedAt: storedObj.updatedAt || 0,
						status: storedObj.status || "ongoing",
						lastScannedAt: storedObj.lastScannedAt || null,
						paidEps: Array.isArray(storedObj.paidEps) ? storedObj.paidEps : [],
						paidToFreeTransitionAt: storedObj.paidToFreeAt || 0,
						isMissing: Boolean(storedObj.isMissing)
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
	var STORAGE_KEY = "toki_bookmarks";
	var PREF_KEY = "toki_sort_pref";
	var PIN_UP_KEY = "toki_pin_up";
	var PIN_CLR_KEY = "toki_pin_clr";
	var SORT_ASC_KEY = "toki_sort_asc";
	var SCAN_QUEUE_KEY = "toki_scan_queue";
	var SCAN_TOTAL_KEY = "toki_scan_total";
	var SCAN_COOLDOWN_UNTIL_KEY = "toki_scan_cooldown_until";
	var SYNC_AT_KEY = "toki_last_sync_at";
	var REMOTE_AT_KEY = "toki_last_remote_at";
	var DIRTY_KEY = "toki_dirty_count";
	var GIST_TOKEN_KEY = "toki_gh_token";
	var GIST_ID_KEY = "toki_gist_id";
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
		getAutoScanNotice: () => TokiStorage.getItem(AUTO_SCAN_NOTICE_KEY) !== "false",
		setAutoScanNotice: (enabled) => TokiStorage.setItem(AUTO_SCAN_NOTICE_KEY, enabled ? "true" : "false")
	};
	var TOMBSTONE_RETENTION_MS = 7776e6;
	function ensureCategoryMap(raw) {
		const obj = raw && typeof raw === "object" ? raw : {};
		return {
			manhwa: obj.manhwa && typeof obj.manhwa === "object" ? { ...obj.manhwa } : {},
			webtoon: obj.webtoon && typeof obj.webtoon === "object" ? { ...obj.webtoon } : {},
			novel: obj.novel && typeof obj.novel === "object" ? { ...obj.novel } : {}
		};
	}
	function areStringArraysEqual(a, b) {
		const arrA = a || [];
		const arrB = b || [];
		if (arrA.length !== arrB.length) return false;
		for (let i = 0; i < arrA.length; i++) if (arrA[i] !== arrB[i]) return false;
		return true;
	}
	function hasItemChanged(oldItem, newItem) {
		return oldItem.title !== newItem.title || oldItem.author !== newItem.author || oldItem.status !== newItem.status || oldItem.lastReadEp !== newItem.lastReadEp || oldItem.lastReadEpLink !== newItem.lastReadEpLink || (oldItem.lastReadAt || 0) !== (newItem.lastReadAt || 0) || oldItem.latestEp !== newItem.latestEp || (oldItem.latestUpdatedAt || 0) !== (newItem.latestUpdatedAt || 0) || (oldItem.exactUpdatedAt || 0) !== (newItem.exactUpdatedAt || 0) || oldItem.nextEp !== newItem.nextEp || oldItem.nextEpLink !== newItem.nextEpLink || oldItem.url !== newItem.url || oldItem.firstEpLink !== newItem.firstEpLink || oldItem.genres !== newItem.genres || oldItem.thumb !== newItem.thumb || Boolean(oldItem.isMissing) !== Boolean(newItem.isMissing) || (oldItem.paidToFreeTransitionAt || 0) !== (newItem.paidToFreeTransitionAt || 0) || !areStringArraysEqual(oldItem.paidEps, newItem.paidEps);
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
		getBookmarks: () => {
			try {
				const raw = TokiStorage.getItem(STORAGE_KEY);
				const parsed = raw ? JSON.parse(raw) : null;
				return ensureStructure(TokiDBMapper.deserialize(parsed));
			} catch {
				return {
					manhwa: {},
					webtoon: {},
					novel: {}
				};
			}
		},
		getDeletedBookmarks: () => {
			try {
				const raw = TokiStorage.getItem(DELETED_BOOKMARKS_KEY);
				return ensureCategoryMap(raw ? JSON.parse(raw) : null);
			} catch {
				return {
					manhwa: {},
					webtoon: {},
					novel: {}
				};
			}
		},
		getMutatedBookmarks: () => {
			try {
				const raw = TokiStorage.getItem(MUTATED_BOOKMARKS_KEY);
				return ensureCategoryMap(raw ? JSON.parse(raw) : null);
			} catch {
				return {
					manhwa: {},
					webtoon: {},
					novel: {}
				};
			}
		},
		saveBookmarkMetadata: (deletedMap, mutatedMap) => {
			const cutoff = Date.now() - TOMBSTONE_RETENTION_MS;
			for (const cat of CATEGORIES) for (const [id, ts] of Object.entries(deletedMap[cat] || {})) if (!ts || ts < cutoff) delete deletedMap[cat][id];
			TokiStorage.setItem(DELETED_BOOKMARKS_KEY, JSON.stringify(deletedMap));
			TokiStorage.setItem(MUTATED_BOOKMARKS_KEY, JSON.stringify(mutatedMap));
		},
		saveBookmarks: (data, opts) => {
			const newStructured = ensureStructure(data);
			const oldRaw = TokiStorage.getItem(STORAGE_KEY);
			let hasCoreChanges = false;
			const now = Date.now();
			const deletedMap = TokiStore.getDeletedBookmarks();
			const mutatedMap = TokiStore.getMutatedBookmarks();
			let metaChanged = false;
			if (oldRaw) try {
				const parsedOld = JSON.parse(oldRaw);
				const oldStructured = ensureStructure(TokiDBMapper.deserialize(parsedOld));
				for (const cat of CATEGORIES) {
					const oldCat = oldStructured[cat] || {};
					const newCat = newStructured[cat] || {};
					const oldKeys = Object.keys(oldCat);
					const newKeys = Object.keys(newCat);
					if (oldKeys.length !== newKeys.length) hasCoreChanges = true;
					if (!opts?.silent) {
						for (const id of oldKeys) if (!newCat[id]) {
							deletedMap[cat][id] = now;
							delete mutatedMap[cat][id];
							metaChanged = true;
							hasCoreChanges = true;
						}
					}
					for (const id of newKeys) {
						if (!oldCat[id]) {
							hasCoreChanges = true;
							if (!opts?.silent) {
								mutatedMap[cat][id] = now;
								delete deletedMap[cat][id];
								metaChanged = true;
							}
							continue;
						}
						if (hasItemChanged(oldCat[id], newCat[id])) {
							hasCoreChanges = true;
							if (!opts?.silent) {
								mutatedMap[cat][id] = now;
								delete deletedMap[cat][id];
								metaChanged = true;
							}
						}
					}
				}
			} catch (diffErr) {
				console.error("[TokiStore] Diff calculation failed:", diffErr);
				hasCoreChanges = true;
			}
			else {
				hasCoreChanges = true;
				if (!opts?.silent) for (const cat of CATEGORIES) for (const id of Object.keys(newStructured[cat] || {})) {
					mutatedMap[cat][id] = now;
					delete deletedMap[cat][id];
					metaChanged = true;
				}
			}
			if (metaChanged) TokiStore.saveBookmarkMetadata(deletedMap, mutatedMap);
			const serialized = TokiDBMapper.serialize(newStructured);
			TokiStorage.setItem(STORAGE_KEY, JSON.stringify(serialized));
			if (hasCoreChanges && !opts?.silent) {
				const dc = parseInt(TokiStorage.getItem("toki_dirty_count") || "0", 10) || 0;
				TokiStorage.setItem(DIRTY_KEY, (dc + 1).toString());
				TokiStorage.setItem(GIST_UNPUSHED_KEY, "true");
				if (opts?.isFallbackMode) TokiStorage.setItem(GIST_OFFLINE_DIRTY_KEY, "true");
			}
		},
		mergeBookmarkCollections: (localData, remoteData, options = {}) => {
			const localDeleted = TokiStore.getDeletedBookmarks();
			const localMutated = TokiStore.getMutatedBookmarks();
			const remoteDeleted = options.incomingDeleted || {};
			const remoteMutated = options.incomingMutated || {};
			const lastSyncAt = options.lastSyncAt || 0;
			const isLocalEmpty = Object.keys(localData.novel || {}).length + Object.keys(localData.manhwa || {}).length + Object.keys(localData.webtoon || {}).length === 0;
			const merged = {
				manhwa: { ...localData.manhwa },
				webtoon: { ...localData.webtoon },
				novel: { ...localData.novel }
			};
			let hasChanges = false;
			let deletedAppliedCount = 0;
			for (const cat of CATEGORIES) {
				const remoteCatData = remoteData[cat] || {};
				const localCatData = localData[cat] || {};
				for (const [key, remoteItem] of Object.entries(remoteCatData)) {
					const localItem = localCatData[key];
					const lDelTs = localDeleted[cat]?.[key] || 0;
					const rMutTs = remoteMutated[cat]?.[key] || 0;
					const remoteActivityTime = Math.max(getEffectiveTime(remoteItem), rMutTs);
					if (!localItem) {
						if (!options.forceOverwrite && lDelTs > remoteActivityTime) {
							hasChanges = true;
							continue;
						}
						if (options.isGistPull && !options.forceOverwrite && !isLocalEmpty && lastSyncAt > 0 && remoteActivityTime <= lastSyncAt) hasChanges = true;
						else {
							merged[cat][key] = { ...remoteItem };
							delete localDeleted[cat][key];
							if (rMutTs > (localMutated[cat][key] || 0)) localMutated[cat][key] = rMutTs;
							hasChanges = true;
						}
					} else if (options.forceOverwrite) {
						merged[cat][key] = { ...remoteItem };
						delete localDeleted[cat][key];
						hasChanges = true;
					} else {
						const localReadTime = localItem.lastReadAt || 0;
						const remoteReadTime = remoteItem.lastReadAt || 0;
						const lMutTs = localMutated[cat]?.[key] || 0;
						const localUpdateTime = Math.max(localItem.exactUpdatedAt || 0, localItem.parsedUpdatedAt || 0, localItem.latestUpdatedAt || 0, localItem.addedAt || 0);
						const remoteUpdateTime = Math.max(remoteItem.exactUpdatedAt || 0, remoteItem.parsedUpdatedAt || 0, remoteItem.latestUpdatedAt || 0, remoteItem.addedAt || 0);
						let itemChanged = false;
						const mergedItem = { ...localItem };
						const isRemoteExplicitReset = !remoteItem.lastReadEp && Boolean(localItem.lastReadEp) && rMutTs > localReadTime && rMutTs > lMutTs;
						const isLocalExplicitReset = !localItem.lastReadEp && Boolean(remoteItem.lastReadEp) && lMutTs > remoteReadTime && lMutTs > rMutTs;
						if (isRemoteExplicitReset) {
							mergedItem.lastReadEp = null;
							mergedItem.lastReadEpLink = null;
							mergedItem.lastReadAt = null;
							mergedItem.nextEp = null;
							mergedItem.nextEpLink = null;
							itemChanged = true;
						} else if (!isLocalExplicitReset && remoteReadTime > localReadTime) {
							mergedItem.lastReadEp = remoteItem.lastReadEp;
							mergedItem.lastReadEpLink = remoteItem.lastReadEpLink;
							mergedItem.lastReadAt = remoteItem.lastReadAt;
							mergedItem.nextEp = remoteItem.nextEp;
							mergedItem.nextEpLink = remoteItem.nextEpLink;
							itemChanged = true;
						} else if (!isLocalExplicitReset && remoteReadTime === localReadTime && remoteUpdateTime > localUpdateTime) {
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
							mergedItem.url = remoteItem.url || localItem.url;
							mergedItem.firstEpLink = remoteItem.firstEpLink || localItem.firstEpLink;
							if (remoteItem.paidEps && remoteItem.paidEps.length > 0) mergedItem.paidEps = remoteItem.paidEps;
							if ((remoteItem.paidToFreeTransitionAt || 0) > (localItem.paidToFreeTransitionAt || 0)) mergedItem.paidToFreeTransitionAt = remoteItem.paidToFreeTransitionAt;
							itemChanged = true;
						} else {
							if (!mergedItem.genres && remoteItem.genres) {
								mergedItem.genres = remoteItem.genres;
								itemChanged = true;
							}
							if (!mergedItem.author && remoteItem.author) {
								mergedItem.author = remoteItem.author;
								itemChanged = true;
							}
							if (!mergedItem.thumb && remoteItem.thumb) {
								mergedItem.thumb = remoteItem.thumb;
								itemChanged = true;
							}
							if (!mergedItem.firstEpLink && remoteItem.firstEpLink) {
								mergedItem.firstEpLink = remoteItem.firstEpLink;
								itemChanged = true;
							}
						}
						if (mergedItem.latestEp && mergedItem.lastReadEp && mergedItem.latestEp === mergedItem.lastReadEp) {
							if (mergedItem.nextEp !== null || mergedItem.nextEpLink !== null) {
								mergedItem.nextEp = null;
								mergedItem.nextEpLink = null;
								itemChanged = true;
							}
						}
						const minAddedAt = Math.min(localItem.addedAt || Infinity, remoteItem.addedAt || Infinity);
						if (minAddedAt !== Infinity && minAddedAt !== mergedItem.addedAt) {
							mergedItem.addedAt = minAddedAt;
							itemChanged = true;
						}
						if (itemChanged) {
							merged[cat][key] = mergedItem;
							hasChanges = true;
						}
						if (rMutTs > lMutTs) localMutated[cat][key] = rMutTs;
					}
				}
				const rCatDeleted = remoteDeleted[cat] || {};
				for (const [delKey, rDelTs] of Object.entries(rCatDeleted)) {
					if (!rDelTs) continue;
					const localItem = merged[cat][delKey];
					if (localItem) {
						const lMutTs = localMutated[cat]?.[delKey] || 0;
						if (rDelTs > Math.max(localItem.lastReadAt || 0, localItem.addedAt || 0, lMutTs)) {
							delete merged[cat][delKey];
							localDeleted[cat][delKey] = Math.max(localDeleted[cat]?.[delKey] || 0, rDelTs);
							delete localMutated[cat][delKey];
							deletedAppliedCount++;
							hasChanges = true;
						}
					} else localDeleted[cat][delKey] = Math.max(localDeleted[cat]?.[delKey] || 0, rDelTs);
				}
				if (options.isGistPull && !options.forceOverwrite && !isLocalEmpty) {
					for (const key of Object.keys(localCatData)) if (!remoteCatData[key] && merged[cat][key]) {
						const addedTime = localCatData[key].addedAt || 0;
						const lMutTs = localMutated[cat]?.[key] || 0;
						if (lastSyncAt > 0 && addedTime < lastSyncAt && lMutTs < lastSyncAt) {
							delete merged[cat][key];
							deletedAppliedCount++;
							hasChanges = true;
						}
					}
				}
			}
			TokiStore.saveBookmarkMetadata(localDeleted, localMutated);
			return {
				merged,
				hasChanges,
				deletedAppliedCount
			};
		}
	};
	var pushDebounceTimer = null;
	var emptyPushConfirmHandler = null;
	function registerEmptyPushConfirmHandler(handler) {
		emptyPushConfirmHandler = handler;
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
					console.warn(`[Sync] ${operationName} skipped because another sync holds the lock.`);
					return false;
				}
				return await taskCallback();
			});
		},
		getToken: () => TokenCodec.decode(TokiStorage.getItem(GIST_TOKEN_KEY)),
		hasToken: () => Boolean(TokiGist.getToken()),
		getMaskedToken: () => TokenCodec.mask(TokiGist.getToken()),
		getGistId: () => TokiStorage.getItem(GIST_ID_KEY),
		isSecurityMode: () => TokiStorage.getItem(SECURITY_MODE_KEY) === "true",
		setSecurityMode: function(enabled) {
			TokiStorage.setItem(SECURITY_MODE_KEY, enabled ? "true" : "false");
			if (enabled && pushDebounceTimer) {
				clearTimeout(pushDebounceTimer);
				pushDebounceTimer = null;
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
			const isTokenChanged = cleanToken !== this.getToken();
			TokiStorage.setItem(GIST_TOKEN_KEY, TokenCodec.encode(cleanToken));
			if (gistId) TokiStorage.setItem(GIST_ID_KEY, gistId);
			else if (isTokenChanged) {
				TokiStorage.removeItem(GIST_ID_KEY);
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
			if (!opts?.allowCache) {
				base["Cache-Control"] = "no-cache, no-store, must-revalidate";
				base["Pragma"] = "no-cache";
				base["Expires"] = "0";
			}
			return base;
		},
		updateRateLimit: function(headersStr) {
			if (!headersStr) return;
			const headers = {};
			headersStr.split(/[\r\n]+/).forEach((line) => {
				const parts = line.split(":");
				if (parts.length >= 2) {
					const key = parts[0].trim().toLowerCase();
					const val = parts.slice(1).join(":").trim();
					headers[key] = val;
				}
			});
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
		request: function(opts) {
			return new Promise((resolve, reject) => {
				if (this.isSecurityMode()) return reject(new Error("보안 시설 모드가 활성화되어 외부 Gist 통신이 차단되었습니다."));
				if (typeof GM_xmlhttpRequest === "undefined") return reject(new Error("GM_xmlhttpRequest is not available. Check script permissions."));
				const baseHeaders = this.headers({
					allowCache: opts.allowCache,
					omitAuth: opts.omitAuth
				});
				GM_xmlhttpRequest({
					method: opts.method || "GET",
					url: opts.url,
					headers: opts.headers ? {
						...baseHeaders,
						...opts.headers
					} : baseHeaders,
					data: opts.data ? JSON.stringify(opts.data) : null,
					onload: (res) => {
						if (res.responseHeaders && !opts.skipRateLimit) this.updateRateLimit(res.responseHeaders);
						if (res.status >= 200 && res.status < 300) {
							if (!opts.omitAuth && this.isFallbackMode() && !this.isRateLimited()) this.exitOfflineFallback();
							try {
								resolve(JSON.parse(res.responseText));
							} catch {
								reject(new Error("Invalid JSON response from Gist API"));
							}
						} else {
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
						}
					},
					onerror: (err) => {
						this.enterOfflineFallback(false);
						reject(err);
					}
				});
			});
		},
		fetchGistFileContent: async function(file) {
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
			const parsed = typeof rawContent === "string" ? JSON.parse(rawContent || "{}") : rawContent || {};
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				const obj = parsed;
				if (obj._meta && obj.bookmarks && typeof obj.bookmarks === "object") return obj.bookmarks;
				return obj;
			}
			return {};
		},
		inspectRemoteGist: async function() {
			const gists = await this.request({ url: "https://api.github.com/gists?per_page=100" });
			const foundGist = Array.isArray(gists) ? gists.find((g) => g.files && g.files["toki_bookmarks_sync.json"]) : void 0;
			if (!foundGist) return {
				gistId: null,
				remoteBookmarkCount: 0
			};
			const file = (await this.request({ url: `https://api.github.com/gists/${foundGist.id}` }))?.files?.["toki_bookmarks_sync.json"];
			if (!file) return {
				gistId: foundGist.id,
				remoteBookmarkCount: 0
			};
			const bookmarkRoot = await this.fetchGistFileContent(file);
			const remoteBookmarkCount = CATEGORIES.reduce((sum, cat) => {
				const catObj = bookmarkRoot[cat];
				return sum + (catObj && typeof catObj === "object" ? Object.keys(catObj).length : 0);
			}, 0);
			return {
				gistId: foundGist.id,
				remoteBookmarkCount
			};
		},
		pull: async function(options = {}) {
			return await this._executeLocked("PULL", async () => {
				return await this._corePull({ forceOverwrite: Boolean(options.forceOverwrite) });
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
							const initialData = TokiDBMapper.serialize(TokiStore.getBookmarks());
							const newGist = await this.request({
								method: "POST",
								url: "https://api.github.com/gists",
								data: {
									description: "Newtoki Bookmark Sync",
									public: false,
									files: { "toki_bookmarks_sync.json": { content: JSON.stringify(initialData) } }
								}
							});
							this.setCredentials(this.getToken(), newGist.id);
							TokiStorage.setItem(REMOTE_AT_KEY, newGist.updated_at);
							return true;
						}
					}
					const data = await this.request({ url: `https://api.github.com/gists/${gistId}` });
					const file = data.files["toki_bookmarks_sync.json"];
					if (!file) throw new Error("File not found in Gist");
					let remoteData;
					try {
						const parsedData = ensureStructure(await this.fetchGistFileContent(file));
						remoteData = TokiDBMapper.deserialize(parsedData);
					} catch (parseErr) {
						console.error("[TokiGist] Broken Gist JSON data:", parseErr);
						emitNotice("❌ 서버 동기화 실패: 원격 데이터 구조가 올바르지 않습니다.", "error");
						throw parseErr;
					}
					const remoteUpdatedAt = data.updated_at;
					const localData = TokiStore.getBookmarks();
					const lastSyncAt = parseInt(TokiStorage.getItem("toki_last_sync_at") || "0", 10) || 0;
					const { merged, hasChanges } = TokiStore.mergeBookmarkCollections(localData, remoteData, {
						forceOverwrite: options.forceOverwrite,
						isGistPull: true,
						lastSyncAt
					});
					if (hasChanges || options.forceOverwrite) TokiStore.saveBookmarks(merged, { silent: true });
					TokiStorage.setItem(REMOTE_AT_KEY, remoteUpdatedAt);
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
		checkNeedPull: async function() {
			if (!this.getMode() || !this.getToken() || !this.getGistId()) return false;
			if (this.isRateLimited()) return false;
			try {
				const lastRemoteAt = TokiStorage.getItem(REMOTE_AT_KEY);
				const headers = {};
				if (lastRemoteAt) {
					const date = new Date(lastRemoteAt);
					if (!Number.isNaN(date.getTime())) headers["If-Modified-Since"] = date.toUTCString();
				}
				return (await this.request({
					url: `https://api.github.com/gists/${this.getGistId()}`,
					headers,
					allowCache: Boolean(headers["If-Modified-Since"])
				})).updated_at !== lastRemoteAt;
			} catch (e) {
				if (e && typeof e === "object" && "status" in e && e.status === 304) return false;
				console.error("[TokiGist] Failed to check remote update status:", e);
				return false;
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
				if (TokiStore.state.isPushing && !isManual) {
					pushDebounceTimer = setTimeout(() => this.push(false), 5e3);
					return;
				}
				await this._executeLocked("PUSH", async () => {
					TokiStore.state.isPushing = true;
					try {
						let remoteBookmarkCount = 0;
						let hasFetchedRemote = false;
						if (!this.getGistId()) {
							if (!await this._corePull()) {
								if (isManual) emitNotice("❌ Gist를 찾거나 생성할 수 없습니다.", "error");
								return;
							}
						} else {
							if (await this.checkNeedPull()) await this._corePull();
							const localData = TokiStore.getBookmarks();
							const localBookmarkCount = CATEGORIES.reduce((sum, cat) => sum + Object.keys(localData[cat] || {}).length, 0);
							if (localBookmarkCount === 0) try {
								const file = (await this.request({ url: `https://api.github.com/gists/${this.getGistId()}` })).files["toki_bookmarks_sync.json"];
								if (file) {
									const parsed = await this.fetchGistFileContent(file);
									remoteBookmarkCount = CATEGORIES.reduce((sum, cat) => {
										const catObj = parsed[cat];
										return sum + (catObj && typeof catObj === "object" ? Object.keys(catObj).length : 0);
									}, 0);
									hasFetchedRemote = true;
								}
							} catch (remoteErr) {
								console.error("[TokiGist] Failed to get remote counts:", remoteErr);
							}
							if (localBookmarkCount === 0 && hasFetchedRemote && remoteBookmarkCount > 0) {
								if (isManual && emptyPushConfirmHandler) {
									if (!await emptyPushConfirmHandler(remoteBookmarkCount)) {
										emitNotice("❌ 업로드가 취소되었습니다. 서버 데이터 보호됨.", "error");
										return;
									}
								} else {
									console.warn("[TokiGist] Push cancelled to protect non-empty remote data.");
									return;
								}
							}
						}
						if (isManual) emitNotice("☁️ 서버에 북마크를 업로드 중...");
						const dataToPush = TokiDBMapper.serialize(TokiStore.getBookmarks());
						const data = await this.request({
							method: "PATCH",
							url: `https://api.github.com/gists/${this.getGistId()}`,
							data: { files: { "toki_bookmarks_sync.json": { content: JSON.stringify(dataToPush) } } }
						});
						TokiStorage.setItem(REMOTE_AT_KEY, data.updated_at);
						TokiStorage.setItem(DIRTY_KEY, "0");
						TokiStorage.setItem(LAST_PUSH_TIME_KEY, Date.now().toString());
						TokiStorage.setItem(SYNC_AT_KEY, Date.now().toString());
						TokiStorage.removeItem(GIST_UNPUSHED_KEY);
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
					}
				}, isManual);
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
		const resolvedUrl = new URL(url, options?.baseOrigin ?? location.origin).href;
		const snapshot = await crawlSeriesSnapshotFromDoc(doc, htmlText, category, {
			...options,
			currentUrl: resolvedUrl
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
					const pageResult = await fetchAndParseSeriesPage(m.url, item.category, { shouldStopPaging: (episodes) => {
						if (!canStopEarly) return false;
						if (!m.lastReadEpLink && !m.lastReadEp) return true;
						return findEpisodeIndex(episodes, m.lastReadEpLink, m.lastReadEp) !== -1;
					} });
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
									TokiStore.saveBookmarks(marks);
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
							nextEpLink: isUserReadDuringScan ? latest.nextEpLink : updatedItem.nextEpLink
						};
						TokiStore.saveBookmarks(currentLatestMarks);
					}
				}
				completedCount++;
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
					if (queue.length > 0) TokiStorage.setItem(SCAN_QUEUE_KEY, JSON.stringify(queue));
				}
			};
			const workerCount = Math.min(CONCURRENCY_LIMIT, queue.length);
			const activePromises = [];
			for (let i = 0; i < workerCount; i++) activePromises.push(enqueue());
			await Promise.allSettled(activePromises);
			TokiStore.state.isScanning = false;
			if (abortedByWaf) {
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
	function showToast(msg, type = "default") {
		if (typeof document === "undefined" || !document.body) return;
		let container = document.getElementById("toki-toast-container");
		if (!container) {
			container = document.createElement("div");
			container.id = "toki-toast-container";
			document.body.appendChild(container);
		}
		const toast = document.createElement("div");
		toast.className = `toki-toast ${type}`;
		toast.textContent = msg;
		container.appendChild(toast);
		setTimeout(() => {
			toast.classList.add("hiding");
			setTimeout(() => toast.remove(), 200);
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
		const { category, workId } = route;
		const isNewEpisodeVisit = lastRecordedViewerPath !== currentPathname;
		mountViewerButtons(category, workId, currentPathname);
		if (!isNewEpisodeVisit) return;
		lastRecordedViewerPath = currentPathname;
		const novelHeading = category === "novel" ? document.querySelector(".ne-h1")?.innerText.trim() || "" : "";
		const viewerMetaEp = document.querySelector(".vw-bot-meta span")?.innerText.trim() || "";
		const shortEp = extractShortEp(novelHeading || viewerMetaEp || document.title.split("|")[0].trim());
		const commitImmediateProgress = () => {
			const marks = TokiStore.getBookmarks();
			const target = marks[category]?.[workId];
			if (target) {
				target.lastReadEp = shortEp;
				target.lastReadEpLink = currentPathname;
				target.lastReadAt = Date.now();
				TokiStore.saveBookmarks(marks);
				TokiGist.push();
			}
		};
		commitImmediateProgress();
		if (TokiGist.getMode() && Date.now() - lastRemoteCheckAt >= VIEWER_REMOTE_CHECK_TTL_MS) {
			lastRemoteCheckAt = Date.now();
			TokiGist.checkNeedPull().then((need) => need ? TokiGist.pull() : false).catch(() => {});
		}
		const normalizedCurrentPath = getNormalizedPath(currentPathname);
		fetchAndParseSeriesPage(`/${category}/${workId}`, category, { shouldStopPaging: (episodes) => findEpisodeIndex(episodes, normalizedCurrentPath, shortEp) !== -1 }).then((result) => {
			if (!result.snapshot) return;
			const updatedMarks = TokiStore.getBookmarks();
			const currentBookmark = updatedMarks[category]?.[workId];
			if (!currentBookmark) return;
			const { bookmark } = applySeriesSnapshotToBookmark(currentBookmark, result.snapshot, { scanType: "smart" });
			updatedMarks[category][workId] = bookmark;
			TokiStore.saveBookmarks(updatedMarks);
			TokiGist.push();
		}).catch(() => {});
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
							isMissing: false
						};
						showToast("소설을 로컬 북마크에 추가하고 책갈피를 꽂았습니다!", "success");
					} else {
						latestMarks.novel[workId].lastReadEp = epShort;
						latestMarks.novel[workId].lastReadEpLink = location.pathname;
						latestMarks.novel[workId].lastReadAt = now;
						showToast("회차 책갈피 저장이 완료되었습니다.", "success");
					}
					TokiStore.saveBookmarks(latestMarks);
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
		const mutatedMap = TokiStore.getMutatedBookmarks();
		const { isDelta, sinceTimestamp } = resolveScopeSinceTimestamp(scope);
		const filteredBookmarks = {
			manhwa: {},
			webtoon: {},
			novel: {}
		};
		const filteredDeleted = {};
		const filteredMutated = {};
		let workCount = 0;
		let deletedCount = 0;
		for (const cat of CATEGORIES) {
			const catMarks = bookmarks[cat] || {};
			const catMutated = mutatedMap[cat] || {};
			const catDeleted = deletedMap[cat] || {};
			for (const [id, item] of Object.entries(catMarks)) {
				const mutTs = catMutated[id] || 0;
				const itemLastActive = Math.max(getEffectiveTime(item), item.lastScannedAt || 0, mutTs);
				if (!isDelta || itemLastActive >= sinceTimestamp) {
					filteredBookmarks[cat][id] = item;
					workCount++;
					if (mutTs > 0) {
						if (!filteredMutated[cat]) filteredMutated[cat] = {};
						filteredMutated[cat][id] = mutTs;
					}
				}
			}
			for (const [delId, delTs] of Object.entries(catDeleted)) {
				if (!delTs) continue;
				if (!isDelta || delTs >= sinceTimestamp) {
					if (!filteredDeleted[cat]) filteredDeleted[cat] = {};
					filteredDeleted[cat][delId] = delTs;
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
				version: 2,
				scope,
				isDelta,
				sinceTimestamp,
				exportedAt: Date.now(),
				workCount,
				deletedCount
			},
			bookmarks: TokiDBMapper.serialize(filteredBookmarks),
			deleted: deletedCount > 0 ? filteredDeleted : void 0,
			mutated: Object.keys(filteredMutated).length > 0 ? filteredMutated : void 0,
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
		const parsed = JSON.parse(jsonStr);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("올바르지 않은 북마크 데이터 구조입니다.");
		const obj = parsed;
		const isEnvelope = Boolean(obj._meta && obj.bookmarks && typeof obj.bookmarks === "object");
		const metaObj = isEnvelope && typeof obj._meta === "object" ? obj._meta : null;
		const isDelta = Boolean(metaObj?.isDelta);
		const rawBookmarks = isEnvelope ? obj.bookmarks : obj;
		const incomingDeleted = isEnvelope && obj.deleted ? obj.deleted : {};
		const incomingMutated = isEnvelope && obj.mutated ? obj.mutated : {};
		const sanitizedData = ensureStructure(rawBookmarks);
		const runtimeData = TokiDBMapper.deserialize(sanitizedData);
		const now = Date.now();
		let importedWorkCount = 0;
		for (const cat of CATEGORIES) for (const key of Object.keys(runtimeData[cat] || {})) {
			const item = runtimeData[cat][key];
			if (!item.addedAt) item.addedAt = now;
			if (!item.latestUpdatedAt) item.latestUpdatedAt = now;
			importedWorkCount++;
		}
		const localData = TokiStore.getBookmarks();
		let finalBookmarks;
		let deletedAppliedCount = 0;
		if (mode === "overwrite") {
			if (isDelta) {
				const { merged, deletedAppliedCount: delCount } = TokiStore.mergeBookmarkCollections(localData, runtimeData, {
					forceOverwrite: true,
					incomingDeleted,
					incomingMutated
				});
				finalBookmarks = merged;
				deletedAppliedCount = delCount;
			} else finalBookmarks = runtimeData;
		} else {
			const { merged, deletedAppliedCount: delCount } = TokiStore.mergeBookmarkCollections(localData, runtimeData, {
				forceOverwrite: false,
				incomingDeleted,
				incomingMutated
			});
			finalBookmarks = merged;
			deletedAppliedCount = delCount;
		}
		TokiStore.saveBookmarks(finalBookmarks);
		const prefsUpdated = isEnvelope ? applyImportedPreferences(obj.prefs) : false;
		TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
		TokiStorage.setItem(DIRTY_KEY, "1");
		const totalWorkCount = CATEGORIES.reduce((sum, cat) => sum + Object.keys(finalBookmarks[cat] || {}).length, 0);
		return {
			mode,
			isDelta,
			importedWorkCount,
			deletedAppliedCount,
			totalWorkCount,
			prefsUpdated
		};
	}
	function getRawBackupJson() {
		const content = TokiStorage.getItem("toki_bookmarks") || "{}";
		const pad = (n) => n.toString().padStart(2, "0");
		const now = new Date();
		const filename = `toki_bookmarks_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;
		TokiStorage.setItem(TEXT_BRIDGE_AT_KEY, Date.now().toString());
		return {
			filename,
			content
		};
	}
	function showConfirm(title, desc = "") {
		return new Promise((resolve) => {
			const backdrop = document.createElement("div");
			backdrop.className = `toki-modal-backdrop ${isMobile ? "toki-mobile" : "toki-pc"}`;
			const formattedDesc = desc ? escapeHtml(desc).replace(/\n/g, "<br>") : "";
			backdrop.innerHTML = `
      <div class="toki-modal">
        <div class="toki-modal-title">${escapeHtml(title)}</div>
        ${formattedDesc ? `<div class="toki-modal-desc">${formattedDesc}</div>` : ""}
        <div class="toki-modal-btns">
          <button type="button" class="toki-modal-btn cancel" id="toki-modal-cancel">취소</button>
          <button type="button" class="toki-modal-btn confirm" id="toki-modal-ok">확인</button>
        </div>
      </div>
    `;
			document.body.appendChild(backdrop);
			backdrop.querySelector("#toki-modal-ok")?.addEventListener("click", () => {
				backdrop.remove();
				resolve(true);
			});
			backdrop.querySelector("#toki-modal-cancel")?.addEventListener("click", () => {
				backdrop.remove();
				resolve(false);
			});
		});
	}
	function showImportDialog() {
		return new Promise((resolve) => {
			const backdrop = document.createElement("div");
			backdrop.className = `toki-modal-backdrop ${isMobile ? "toki-mobile" : "toki-pc"}`;
			backdrop.innerHTML = `
      <div class="toki-modal" style="width:360px;">
        <div class="toki-modal-title">가져오기 설정</div>
        <div class="toki-modal-desc">
          <b>병합</b>: 기존 북마크를 유지하며 합침<br>
          <b>덮어쓰기</b>: 기존 북마크를 모두 삭제함
        </div>
        <div class="toki-modal-btns" style="flex-direction:column;">
          <button type="button" class="toki-modal-btn primary" id="toki-import-merge">기존 데이터에 병합</button>
          <button type="button" class="toki-modal-btn confirm" id="toki-import-overwrite">기존 데이터 덮어쓰기</button>
          <button type="button" class="toki-modal-btn cancel" id="toki-import-cancel">취소</button>
        </div>
      </div>
    `;
			document.body.appendChild(backdrop);
			backdrop.querySelector("#toki-import-merge")?.addEventListener("click", () => {
				backdrop.remove();
				resolve("merge");
			});
			backdrop.querySelector("#toki-import-overwrite")?.addEventListener("click", () => {
				backdrop.remove();
				resolve("overwrite");
			});
			backdrop.querySelector("#toki-import-cancel")?.addEventListener("click", () => {
				backdrop.remove();
				resolve(null);
			});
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
	async function showRecoveryModal(id, category, btnElement, onMigrated) {
		const m = TokiStore.getBookmarks()[category]?.[id];
		if (!m) return;
		const cleanTitle = getCleanTitle(m.title);
		const originalBtnHtml = btnElement ? btnElement.innerHTML : "";
		if (btnElement) {
			btnElement.innerHTML = `<span class="toki-spinner" style="width:14px;height:14px;border-width:2px;display:inline-block;vertical-align:middle;margin-right:5px;border-top-color:white;border-left-color:white;"></span>검색 중...`;
			btnElement.style.pointerEvents = "none";
			btnElement.style.opacity = "0.7";
		}
		try {
			let results = await searchSeriesOnSite(cleanTitle, category, { fetchDetails: true });
			if (results.length === 0) {
				const tokens = cleanTitle.split(/\s+/);
				while (tokens.length > 1 && results.length === 0) {
					tokens.pop();
					results = await searchSeriesOnSite(tokens.join(" "), category, { fetchDetails: true });
				}
			}
			if (btnElement) {
				btnElement.innerHTML = originalBtnHtml;
				btnElement.style.pointerEvents = "auto";
				btnElement.style.opacity = "1";
			}
			document.getElementById("toki-recovery-modal-wrap")?.remove();
			const modal = document.createElement("div");
			modal.id = "toki-recovery-modal-wrap";
			modal.className = `toki-modal-backdrop ${isMobile ? "toki-mobile" : "toki-pc"}`;
			modal.innerHTML = `
      <div class="toki-recovery-modal">
        <div class="toki-modal-title">주소 복구 (데이터 승계)</div>
        <div class="toki-modal-desc">
          <strong>${escapeHtml(m.title)}</strong><br>
          승계할 작품을 선택해주세요.
        </div>
        <div id="toki-recovery-results" style="max-height: 300px; overflow-y: auto; overflow-x: hidden; margin-bottom: 20px; padding: 2px;">
          <div class="toki-spinner"></div>
        </div>
        <div class="toki-modal-btns">
          <button type="button" id="toki-recovery-close-btn" class="toki-modal-btn cancel">닫기</button>
        </div>
      </div>
    `;
			document.body.appendChild(modal);
			document.getElementById("toki-recovery-close-btn")?.addEventListener("click", () => {
				document.getElementById("toki-recovery-modal-wrap")?.remove();
			});
			let resultsHtml = "";
			if (results.length === 0) resultsHtml = `<div style="text-align:center; padding: 20px; color:var(--toki-text-sub);">검색 결과가 없습니다.<br>제목이 완전히 변경된 경우 새로 북마크해주세요.</div>`;
			else results.forEach((r) => {
				const encodedUrl = encodeURIComponent(r.url);
				const safeThumb = sanitizeImageSrc(r.thumb);
				const kindHtml = r.kind ? `<span style="font-size:10px; background:#0984e3; color:white; border-radius:4px; padding:2px 5px; margin-right:6px; font-weight:800; display:inline-block; vertical-align:middle; line-height:1;">${escapeHtml(r.kind)}</span>` : "";
				const genreHtml = r.genre ? `<div style="font-size:11px; color:var(--toki-text-sub); margin-bottom:4px; word-break:keep-all;">${escapeHtml(r.genre)}</div>` : "";
				const paidHtml = r.paidEpsLength && r.paidEpsLength > 0 ? `<div style="font-size:11px; color:#ff7675; font-weight:bold; margin-bottom:4px;">[🔒 유료 대기: ${r.paidEpsLength}개]</div>` : "";
				const epHtml = r.ep ? `<strong style="font-size:11px; color:#ff4757;">📡 업데이트: ${escapeHtml(r.ep)}</strong>` : "";
				resultsHtml += `
          <div class="toki-recovery-item" data-url="${escapeHtml(encodedUrl)}" style="align-items:center;">
            <div style="width:65px; height:90px; border-radius:6px; overflow:hidden; flex-shrink:0; background:var(--toki-border); box-shadow:0 2px 4px rgba(0,0,0,0.15);">
              ${safeThumb ? `<img src="${escapeHtml(safeThumb)}" style="width:100%; height:100%; object-fit:cover;" alt="">` : ""}
            </div>
            <div style="display:flex; flex-direction:column; justify-content:center; flex-grow:1;">
              <div style="font-weight:bold; font-size:15px; color:var(--toki-text); margin-bottom:6px; line-height:1.4;">
                ${kindHtml}<span style="word-break:keep-all; vertical-align:middle;">${escapeHtml(r.title)}</span>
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
			const containerEl = document.getElementById("toki-recovery-results");
			if (containerEl) containerEl.innerHTML = resultsHtml;
			document.querySelectorAll(".toki-recovery-item").forEach((item) => {
				item.addEventListener("click", () => {
					performMigration(id, category, item.getAttribute("data-url") || "", onMigrated);
				});
			});
		} catch {
			if (btnElement) {
				btnElement.innerHTML = originalBtnHtml;
				btnElement.style.pointerEvents = "auto";
				btnElement.style.opacity = "1";
			}
			const containerEl = document.getElementById("toki-recovery-results");
			if (containerEl) containerEl.innerHTML = `<div style="text-align:center; color:#ff4757; padding: 20px;">검색 중 오류가 발생했습니다.</div>`;
		}
	}
	async function performMigration(oldId, category, encodedNewUrl, onMigrated) {
		const newUrl = decodeURIComponent(encodedNewUrl);
		const oldM = TokiStore.getBookmarks()[category]?.[oldId];
		if (!oldM) return;
		if (!await showConfirm("주소 복구 (데이터 승계)", "기존 열람 기록을 이 작품으로 승계하시겠습니까?")) return;
		const resultsContainer = document.getElementById("toki-recovery-results");
		if (resultsContainer) resultsContainer.innerHTML = `
      <div class="toki-spinner"></div>
      <div style="text-align:center; color:var(--toki-text-sub); font-size:13px;">에피소드 링크 재매핑 중...</div>
    `;
		try {
			const newIdMatch = newUrl.match(new RegExp(`/${category}/([^/?#]+)`));
			if (!newIdMatch) throw new Error("Invalid new URL format");
			const newId = newIdMatch[1];
			const pageResult = await fetchAndParseSeriesPage(newUrl, category);
			if (!pageResult.snapshot) throw new Error("Failed to load target series page");
			const { bookmark: newM } = applySeriesSnapshotToBookmark({
				...oldM,
				paidEps: [...oldM.paidEps || []],
				id: newId,
				url: newUrl,
				isMissing: false
			}, pageResult.snapshot, {
				scanType: "force",
				updateTitle: true
			});
			const freshMarks = TokiStore.getBookmarks();
			freshMarks[category][newId] = newM;
			if (newId !== oldId) delete freshMarks[category][oldId];
			TokiStore.saveBookmarks(freshMarks);
			TokiGist.push();
			document.getElementById("toki-recovery-modal-wrap")?.remove();
			if (onMigrated) onMigrated();
			showToast("성공적으로 복구되었습니다!", "success");
		} catch (e) {
			console.error("[RecoveryModal] Migration failed:", e);
			if (resultsContainer) resultsContainer.innerHTML = `<div style="text-align:center; color:#ff4757; padding: 20px;">승계 처리 중 오류가 발생했습니다.</div>`;
		}
	}
	var activeModalClose = null;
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
	function buildSyncModalHtml(state) {
		const { isSecMode, isSync, anchorText, tokenPlaceholder, autoNoticeChecked } = state;
		const secToggleStyle = `padding:5px 10px; border-radius:20px; font-size:12px; margin:0; flex-shrink:0; border-color:${isSecMode ? "#e67e22" : "var(--toki-border)"}; background:${isSecMode ? "rgba(230, 126, 34, 0.14)" : "var(--toki-bg-sub)"}; color:${isSecMode ? "#e67e22" : "var(--toki-text-sub)"};`;
		const connectBtnLabel = isMobile ? "🔗 토큰 검증 및 Gist 동기화 연결" : "🔗 토큰 연결";
		return `
    <div class="toki-sync-modal-box toki-unified-sync-modal">
      <div class="toki-sheet-handle"></div>
      <div class="toki-sync-title" style="margin-bottom:8px;">
        <span>☁️ 동기화 및 백업 센터</span>
        <label class="toki-pin-toggle ${isSecMode ? "sec-active" : ""}" style="${secToggleStyle}">
          <input type="checkbox" id="toki-sec-mode-toggle" ${isSecMode ? "checked" : ""}> 🔒 보안 시설 모드
        </label>
      </div>
      <div class="toki-sec-banner ${isSecMode ? "active" : ""}" id="toki-sec-banner" style="margin-bottom:14px; padding:9px 12px;">
        <div style="font-size:11.5px; color:${isSecMode ? "#d35400" : "var(--toki-text-sub)"}; font-weight:${isSecMode ? "700" : "500"}; line-height:1.45;">
          ${isSecMode ? "🔒 <b>보안 시설 모드 작동 중</b> — 반도체 FAB 등 DLP 감시 환경을 위해 외부 Gist API 통신을 0패킷으로 완벽 차단합니다. 아래 압축 텍스트 브릿지를 사용하세요." : "💡 파일 업로드가 제한된 보안 PC(FAB 등)에서는 우측 상단 <b>🔒 보안 시설 모드</b>를 켜고 아래 압축 텍스트 코드로 안전하게 동기화하세요."}
        </div>
      </div>

      <div class="toki-sync-section">
        <div class="toki-sync-section-header">
          <span class="toki-sync-section-title">📋 무파일 압축 텍스트 브릿지 & 파일 백업</span>
          <span class="toki-sync-section-sub">기준: ${escapeHtml(anchorText)}</span>
        </div>

        <div class="toki-transfer-field" style="margin-bottom:8px;">
          <div class="toki-export-controls">
            <select id="toki-export-scope" class="toki-sync-input toki-export-select">
              <option value="delta_auto" selected>⚡ 변경분만 (마지막 동기화 이후 · 권장)</option>
              <option value="delta_12h">🕒 최근 12시간 이내 변경분</option>
              <option value="delta_24h">📅 최근 24시간 이내 변경분</option>
              <option value="delta_7d">🗓️ 최근 7일 이내 변경분</option>
              <option value="full">📦 전체 북마크 데이터 (Full)</option>
            </select>
            <div class="toki-export-btn-group">
              <button type="button" class="toki-sync-btn primary" id="toki-btn-gen-code">
                📋 코드 생성·복사
              </button>
              <button type="button" class="toki-sync-btn" id="toki-btn-export-file" title="JSON 파일로 기기에 저장">
                💾 파일 저장
              </button>
            </div>
          </div>
          <div id="toki-export-preview" class="toki-transfer-hint" style="margin-top:6px;"></div>
        </div>

        <div id="toki-export-stats" class="toki-transfer-stats" style="display:none;"></div>

        <div class="toki-transfer-field" style="margin-bottom:8px;">
          <div class="toki-transfer-label-row">
            <label for="toki-sync-textarea" class="toki-transfer-label" style="margin:0; font-size:12px;">압축 코드 (<code>TM1:...</code>) 또는 JSON 입출력창</label>
            <button type="button" class="toki-mini-btn" id="toki-btn-paste-clip">📋 클립보드 붙여넣기</button>
          </div>
          <textarea id="toki-sync-textarea" class="toki-transfer-textarea" placeholder="위 [📋 코드 생성·복사]를 누르면 압축 코드가 생성됩니다.&#10;다른 기기에서 가져올 때는 여기에 TM1:... 코드나 JSON을 붙여넣고 아래 복원 버튼을 누르세요."></textarea>
        </div>

        ${isSync && !isSecMode ? `
        <label class="toki-transfer-check">
          <input type="checkbox" id="toki-import-autopush" checked>
          <span>코드 복원 후 연결된 GitHub Gist에도 즉시 푸시</span>
        </label>
        ` : ""}

        <div class="toki-transfer-btn-row">
          <button type="button" class="toki-sync-btn success" id="toki-btn-import-merge">
            ✨ 스마트 병합 복원 (권장)
          </button>
          <button type="button" class="toki-sync-btn" id="toki-btn-import-overwrite">
            ⚠️ 덮어쓰기
          </button>
          <button type="button" class="toki-sync-btn" id="toki-btn-import-file" title="백업 파일(.json/.txt)에서 불러오기">
            📂 파일 열기
          </button>
        </div>
      </div>

      <div class="toki-sync-section" id="toki-gist-controls-wrap" style="margin-bottom:14px; ${isSecMode ? "opacity:0.45; pointer-events:none;" : ""}">
        <div class="toki-sync-section-header" style="margin-bottom:8px;">
          <span class="toki-sync-section-title">☁️ GitHub Gist 자동 웹 동기화</span>
          <span class="status-toggle ${isSync ? "on" : ""}" id="toki-sync-toggle" title="클릭하여 연결 상태 전환">
            ${isSecMode ? "🔒 보안 차단됨" : isSync ? "연결됨 (클릭 시 해제)" : "미연결 (클릭 시 연결)"}
          </span>
        </div>

        <details class="toki-gist-guide" style="margin-bottom:8px; font-size:11.5px; line-height:1.5; cursor:pointer;">
          <summary style="font-weight:bold; color:var(--toki-text-sub);">📖 GitHub Personal Access Token (classic) 발급 방법</summary>
          <ol style="padding-left:18px; margin:6px 0; color:var(--toki-text-sub); font-size:11px;">
            <li>GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)</li>
            <li>Generate new token → <b>gist</b> 권한 체크 ✅ 후 발급된 토큰 입력</li>
          </ol>
        </details>

        <div class="toki-gist-controls">
          <input type="password" id="toki-sync-token" class="toki-sync-input" placeholder="${escapeHtml(tokenPlaceholder)}" value="" autocomplete="off" spellcheck="false" ${isSecMode ? "disabled" : ""}>
          <div class="toki-gist-action-group">
            ${isSync ? `
              <button type="button" class="toki-sync-btn primary" id="toki-sync-pull" ${isSecMode ? "disabled" : ""}>⬇️ 지금 풀</button>
              <button type="button" class="toki-sync-btn success" id="toki-sync-push" ${isSecMode ? "disabled" : ""}>⬆️ 지금 푸시</button>
              ` : `
              <button type="button" class="toki-sync-btn primary" id="toki-sync-connect-btn" ${isSecMode ? "disabled" : ""}>${connectBtnLabel}</button>
              `}
          </div>
        </div>

        <div id="toki-sync-rate-status" style="padding:9px 12px; background:var(--toki-bg); border:1px solid var(--toki-border); border-radius:8px; font-size:11.5px; display:none; box-sizing:border-box;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
            <div style="font-weight:bold; color:var(--toki-text-sub);">
              API 잔여 한도: <span id="toki-rate-remaining-val" style="color:var(--toki-text); font-weight:900;">-</span>
            </div>
            <div style="font-weight:bold; color:var(--toki-text-sub);">
              상태: <span id="toki-rate-reset-val">-</span>
            </div>
          </div>
        </div>
      </div>

      <div class="toki-sync-footer">
        <label class="toki-pin-toggle" style="padding:6px 10px; border-radius:6px; font-size:12px; margin:0; color:var(--toki-text-sub); background:var(--toki-bg-sub); border-color:var(--toki-border);">
          <input type="checkbox" id="toki-auto-notice-toggle" ${autoNoticeChecked ? "checked" : ""}> 🔔 백그라운드 스캔 알림
        </label>
        <button type="button" class="toki-sync-btn cancel" id="toki-sync-close">닫기</button>
      </div>
    </div>
  `;
	}
	function showGistSettingsModal(onListRefresh) {
		if (activeModalClose) activeModalClose();
		else document.querySelector(".toki-sync-modal-bg")?.remove();
		const isSecMode = TokiGist.isSecurityMode();
		const isSync = TokiGist.getMode();
		const anchorTs = getLastSyncAnchorTimestamp();
		const anchorText = anchorTs > 0 ? formatDateTime(anchorTs) : "기록 없음 (전체 내보내기로 자동 전환)";
		const tokenPlaceholder = TokiGist.hasToken() ? `저장된 토큰 (${TokiGist.getMaskedToken()}) — 변경 시 새 토큰 입력` : "GitHub Access Token (ghp_...)";
		const bg = document.createElement("div");
		bg.className = `toki-sync-modal-bg ${isMobile ? "toki-mobile" : "toki-pc"}`;
		bg.innerHTML = buildSyncModalHtml({
			isSecMode,
			isSync,
			anchorText,
			tokenPlaceholder,
			autoNoticeChecked: TokiPreferences.getAutoScanNotice()
		});
		document.body.appendChild(bg);
		let rateTimer = null;
		let isConnecting = false;
		const close = () => {
			if (rateTimer) {
				clearInterval(rateTimer);
				rateTimer = null;
			}
			if (activeModalClose === close) activeModalClose = null;
			bg.remove();
		};
		activeModalClose = close;
		bg.onclick = (e) => {
			if (e.target === bg) close();
		};
		document.getElementById("toki-sync-close")?.addEventListener("click", close);
		const scopeSelect = document.getElementById("toki-export-scope");
		const previewEl = document.getElementById("toki-export-preview");
		const statsEl = document.getElementById("toki-export-stats");
		const codeArea = document.getElementById("toki-sync-textarea");
		const updateScopePreview = () => {
			if (!scopeSelect || !previewEl) return;
			const { isDelta, sinceTimestamp, workCount, deletedCount } = buildSyncPayload(scopeSelect.value || "delta_auto")._meta;
			previewEl.innerHTML = isDelta && sinceTimestamp > 0 ? `선택 범위 대상: 작품 <b>${workCount}개</b> / 삭제 기록 <b>${deletedCount}개</b> <span style="opacity:0.8;">(${escapeHtml(formatDateTime(sinceTimestamp))} 이후 변경분)</span>` : `선택 범위 대상: 전체 작품 <b>${workCount}개</b> / 삭제 기록 <b>${deletedCount}개</b>`;
		};
		scopeSelect?.addEventListener("change", updateScopePreview);
		updateScopePreview();
		document.getElementById("toki-btn-gen-code")?.addEventListener("click", async () => {
			if (!scopeSelect || !codeArea) return;
			const scope = scopeSelect.value || "delta_auto";
			try {
				const res = await exportSyncText(scope);
				codeArea.value = res.code;
				codeArea.focus();
				codeArea.select();
				if (statsEl) {
					statsEl.style.display = "block";
					statsEl.innerHTML = `✅ <b>압축 완료:</b> 작품 <b>${res.workCount}개</b>` + (res.deletedCount > 0 ? `, 삭제 <b>${res.deletedCount}개</b>` : "") + ` | 원본 ${res.rawLength.toLocaleString()}자 → <b>${res.compressedLength.toLocaleString()}자</b> (${res.compressionRatio}% 절감)`;
				}
				showToast(await copyTextToClipboard(res.code) ? `📋 압축 텍스트 코드(${res.compressedLength.toLocaleString()}자)가 클립보드에 복사되었습니다!` : "📋 압축 코드가 생성되었습니다. 텍스트를 복사해 전달하세요.", "success");
			} catch (err) {
				console.error("[SyncModal] Export code failed:", err);
				showToast(`❌ 코드 생성 실패: ${err instanceof Error ? err.message : "오류"}`, "error");
			}
		});
		document.getElementById("toki-btn-export-file")?.addEventListener("click", () => downloadBackupFile());
		document.getElementById("toki-btn-paste-clip")?.addEventListener("click", async () => {
			if (!codeArea) return;
			if (!navigator.clipboard?.readText) {
				showToast("브라우저 권한상 자동 붙여넣기가 지원되지 않습니다. 직접 붙여넣어 주세요.", "error");
				codeArea.focus();
				return;
			}
			try {
				const clipText = await navigator.clipboard.readText();
				if (!clipText.trim()) {
					showToast("클립보드가 비어 있습니다.", "error");
					return;
				}
				codeArea.value = clipText.trim();
				showToast("📋 클립보드에서 코드를 붙여넣었습니다.", "success");
			} catch {
				showToast("클립보드 읽기 권한이 거부되었습니다. 직접 붙여넣어 주세요.", "error");
				codeArea.focus();
			}
		});
		const runTextImport = async (mode) => {
			if (!codeArea) return;
			const rawText = codeArea.value.trim();
			if (!rawText) {
				showToast("복원할 압축 코드(TM1:...) 또는 JSON 텍스트를 먼저 입력창에 붙여넣으세요.", "error");
				codeArea.focus();
				return;
			}
			if (mode === "overwrite") {
				if (!await showConfirm("⚠️ 덮어쓰기 확인", "전체 데이터 코드는 기존 북마크를 덮어쓰며, 변경분(Delta) 코드는 충돌 항목을 가져온 코드 기준으로 강제 덮어씁니다. 계속하시겠습니까?")) return;
			}
			try {
				const res = await importSyncText(rawText, mode);
				if (document.getElementById("toki-import-autopush")?.checked && TokiGist.getMode() && !TokiGist.isSecurityMode()) TokiGist.push(true);
				const deltaTag = res.isDelta ? "변경분 " : "";
				const delTag = res.deletedAppliedCount > 0 ? `, 삭제 ${res.deletedAppliedCount}건 반영` : "";
				showToast(mode === "smart_merge" ? `✅ ${deltaTag}스마트 병합 완료! (작품 ${res.importedWorkCount}건 병합${delTag} / 총 ${res.totalWorkCount}개)` : `✅ ${deltaTag}덮어쓰기 복원 완료! (총 ${res.totalWorkCount}개 작품)`, "success");
				updateScopePreview();
				if (onListRefresh) onListRefresh();
			} catch (err) {
				console.error("[SyncModal] Import code failed:", err);
				showToast(`❌ 코드 복원 실패: ${err instanceof Error ? err.message : "데이터 형식을 확인하세요."}`, "error");
			}
		};
		document.getElementById("toki-btn-import-merge")?.addEventListener("click", () => void runTextImport("smart_merge"));
		document.getElementById("toki-btn-import-overwrite")?.addEventListener("click", () => void runTextImport("overwrite"));
		document.getElementById("toki-btn-import-file")?.addEventListener("click", () => {
			openBackupFileImport(() => {
				updateScopePreview();
				if (onListRefresh) onListRefresh();
			});
		});
		const updateRateUI = () => {
			const statusDiv = document.getElementById("toki-sync-rate-status");
			const remSpan = document.getElementById("toki-rate-remaining-val");
			const resetSpan = document.getElementById("toki-rate-reset-val");
			const btnPull = document.getElementById("toki-sync-pull");
			const btnPush = document.getElementById("toki-sync-push");
			if (!statusDiv || !remSpan || !resetSpan) return;
			if (!TokiGist.getMode() || !TokiGist.hasToken()) {
				statusDiv.style.display = "none";
				return;
			}
			const rate = TokiGist.getRateLimit();
			if (rate.remaining === -1) {
				statusDiv.style.display = "none";
				return;
			}
			statusDiv.style.display = "block";
			remSpan.textContent = `${rate.remaining.toLocaleString()} / ${rate.limit.toLocaleString()}`;
			const now = TokiGist.getNow();
			if (TokiGist.isRateLimited()) {
				statusDiv.style.borderLeft = "4px solid #ff4757";
				resetSpan.innerHTML = `<span style="color:#ff4757; font-weight:900;">⌛ ~ ${escapeHtml(formatCountdown(rate.reset - now))}</span> (한도 초과 대기)`;
				if (btnPull) btnPull.disabled = true;
				if (btnPush) btnPush.disabled = true;
			} else {
				statusDiv.style.borderLeft = "4px solid #0984e3";
				resetSpan.innerHTML = rate.reset > now ? `<span style="color:#2ed573; font-weight:900;">✅ 정상</span> (리셋 ⌛ ~ ${escapeHtml(formatCountdown(rate.reset - now))})` : `<span style="color:#2ed573; font-weight:900;">✅ 충전 완료</span>`;
				if (TokiGist.isFallbackMode()) TokiGist.checkAndRecoverSync();
				if (!isConnecting && !TokiGist.isSecurityMode()) {
					if (btnPull) btnPull.disabled = false;
					if (btnPush) btnPush.disabled = false;
				}
			}
		};
		updateRateUI();
		rateTimer = setInterval(updateRateUI, 1e3);
		document.getElementById("toki-auto-notice-toggle")?.addEventListener("change", (e) => {
			const checked = e.target.checked;
			TokiPreferences.setAutoScanNotice(checked);
			showToast(checked ? "🔔 자동 스캔 알림이 활성화되었습니다." : "🔕 자동 스캔 알림이 비활성화되었습니다.", "success");
		});
		document.getElementById("toki-sec-mode-toggle")?.addEventListener("change", (e) => {
			const enabled = e.target.checked;
			TokiGist.setSecurityMode(enabled);
			showToast(enabled ? "🔒 보안 시설 모드가 활성화되었습니다. 모든 외부 Gist API 통신이 차단됩니다." : "🔓 보안 시설 모드가 해제되었습니다.", "success");
			if (onListRefresh) onListRefresh();
			close();
			showGistSettingsModal(onListRefresh);
		});
		const lockConnectUi = () => {
			isConnecting = true;
			const btnToggle = document.getElementById("toki-sync-toggle");
			const btnConnect = document.getElementById("toki-sync-connect-btn");
			if (btnToggle) btnToggle.textContent = "연결 확인 중...";
			if (btnConnect) {
				btnConnect.disabled = true;
				btnConnect.textContent = "⏳ 연결 확인 중...";
			}
		};
		const unlockConnectUi = () => {
			isConnecting = false;
			const btnToggle = document.getElementById("toki-sync-toggle");
			const btnConnect = document.getElementById("toki-sync-connect-btn");
			if (btnToggle) btnToggle.textContent = "미연결 (클릭 시 연결)";
			if (btnConnect) {
				btnConnect.disabled = false;
				btnConnect.textContent = isMobile ? "🔗 토큰 검증 및 Gist 동기화 연결" : "🔗 토큰 연결";
			}
		};
		const applyInitialSync = async (opts) => {
			TokiGist.setCredentials(opts.token, opts.gistId);
			TokiGist.enable();
			if (!await TokiGist.pull({
				forceOverwrite: opts.mode === "overwrite",
				waitLock: true
			})) {
				TokiGist.disable();
				unlockConnectUi();
				showToast("❌ 초기 동기화 실패: 네트워크 또는 토큰 권한을 확인하세요.", "error");
				return;
			}
			if (opts.mode !== "overwrite") TokiGist.push(true);
			showToast({
				merge: "웹 동기화 연결 성공 (데이터 병합 완료)!",
				overwrite: "웹 동기화 연결 성공 (로컬 데이터 덮어쓰기 완료)!",
				fresh: "웹 동기화 연결 성공!"
			}[opts.mode], "success");
			TokiStorage.setItem(DIRTY_KEY, "1");
			if (onListRefresh) onListRefresh();
			close();
			showGistSettingsModal(onListRefresh);
		};
		const resolveEffectiveToken = () => {
			const tokenEl = document.getElementById("toki-sync-token");
			return TokiGist.sanitizeToken(tokenEl?.value || "") || TokiGist.getToken();
		};
		const handleToggleOrConnect = async () => {
			if (TokiGist.isSecurityMode() || isConnecting) return;
			if (TokiGist.getMode()) {
				if (await showConfirm("⚠️ 동기화 해제", "연결을 해제하시겠습니까? 토큰 정보가 삭제됩니다.")) {
					TokiGist.disable();
					showToast("동기화 비활성화됨");
					if (onListRefresh) onListRefresh();
					close();
					showGistSettingsModal(onListRefresh);
				}
				return;
			}
			const tokenInput = resolveEffectiveToken();
			if (!tokenInput) {
				showToast("GitHub Access Token(ghp_...)을 먼저 입력하세요.", "error");
				document.getElementById("toki-sync-token")?.focus();
				return;
			}
			lockConnectUi();
			TokiGist.setCredentials(tokenInput, void 0);
			try {
				const { gistId, remoteBookmarkCount } = await TokiGist.inspectRemoteGist();
				if (gistId && remoteBookmarkCount > 0) {
					const modeChoice = await showImportDialog();
					if (modeChoice === "merge" || modeChoice === "overwrite") await applyInitialSync({
						token: tokenInput,
						gistId,
						mode: modeChoice
					});
					else {
						TokiGist.disable();
						unlockConnectUi();
						showToast("연동이 취소되었습니다.");
					}
				} else await applyInitialSync({
					token: tokenInput,
					gistId: gistId ?? void 0,
					mode: "fresh"
				});
			} catch (err) {
				console.error("[SyncModal] Initial bind failed:", err);
				TokiGist.disable();
				unlockConnectUi();
				showToast(resolveGistErrorMessage(err), "error");
			}
		};
		document.getElementById("toki-sync-toggle")?.addEventListener("click", () => void handleToggleOrConnect());
		document.getElementById("toki-sync-connect-btn")?.addEventListener("click", () => void handleToggleOrConnect());
		document.getElementById("toki-sync-token")?.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				e.preventDefault();
				if (!TokiGist.getMode()) handleToggleOrConnect();
				else document.getElementById("toki-sync-pull")?.click();
			}
		});
		document.getElementById("toki-sync-pull")?.addEventListener("click", async () => {
			const tokenEl = document.getElementById("toki-sync-token");
			const typedToken = TokiGist.sanitizeToken(tokenEl?.value || "");
			if (typedToken && typedToken !== TokiGist.getToken()) {
				TokiGist.setCredentials(typedToken, void 0);
				if (tokenEl) tokenEl.value = "";
			}
			showToast("☁️ 서버에서 데이터를 가져오는 중...");
			const success = await TokiGist.pull({ waitLock: true });
			updateRateUI();
			updateScopePreview();
			if (success) {
				showToast("✅ 다운로드 완료!", "success");
				if (onListRefresh) onListRefresh();
			} else showToast("❌ 다운로드 실패: 토큰 권한 또는 네트워크 확인", "error");
		});
		document.getElementById("toki-sync-push")?.addEventListener("click", () => {
			const tokenEl = document.getElementById("toki-sync-token");
			const typedToken = TokiGist.sanitizeToken(tokenEl?.value || "");
			if (typedToken && typedToken !== TokiGist.getToken()) {
				TokiGist.setCredentials(typedToken, void 0);
				if (tokenEl) tokenEl.value = "";
			}
			TokiGist.push(true);
			setTimeout(() => {
				updateRateUI();
				updateScopePreview();
			}, 600);
		});
	}
	function buildStatsBarHtml(stats) {
		return `
    <div class="toki-stats-grid">
      <div class="toki-stat-item total"><span class="label">📚 전체</span><span class="value">${stats.total}</span></div>
      <div class="toki-stat-item ongoing"><span class="label">▶ 연재중</span><span class="value" style="color:#0984e3">${stats.ongoing}</span></div>
      <div class="toki-stat-item completed"><span class="label">🏁 완결</span><span class="value" style="color:#e1b12c">${stats.completed}</span></div>
      <div class="toki-stat-item reading"><span class="label">📖 읽는중</span><span class="value" style="color:#00b894">${stats.reading}</span></div>
      <div class="toki-stat-item unread"><span class="label">📦 안읽음</span><span class="value" style="color:#ff7675">${stats.unread}</span></div>
    </div>
  `;
	}
	function buildCardHtml(m) {
		const isMissing = m.isMissing === true;
		const badgeHtml = isMissing ? `<span class="toki-missing-badge">주소 끊김</span>` : m.hasNewUp ? `<span class="toki-up-badge">UP</span>` : m.isClr ? `<span class="toki-clr-badge">CLR</span>` : "";
		const paidInfo = m.paidEps && m.paidEps.length > 0 ? `<div class="toki-genre" style="color:#ff7675; font-weight:bold; margin-top:2px;">[🔒 유료 대기: ${m.paidEps.length}개]</div>` : "";
		const genreHtml = (m.genres ? `<div class="toki-genre">${escapeHtml(m.genres)}</div>` : "") + paidInfo;
		const authorHtml = m.author ? `<div class="toki-author">✍️ ${escapeHtml(m.author)}</div>` : "";
		const displayTime = m.exactUpdatedAt || m.parsedUpdatedAt;
		const siteDateText = displayTime ? `(${escapeHtml(formatDateTime(displayTime))})` : "";
		const readDateText = m.lastReadAt ? `(${escapeHtml(formatDateTime(m.lastReadAt))})` : "";
		const statusBadge = m.status === "completed" ? `<span style="font-size:10px; background:#e1b12c; color:white; border-radius:4px; padding:0 5px; height:18px; display:inline-flex; align-items:center; justify-content:center; font-weight:800; line-height:1; flex-shrink:0;">완결</span>` : `<span style="font-size:10px; background:#0984e3; color:white; border-radius:4px; padding:0 5px; height:18px; display:inline-flex; align-items:center; justify-content:center; font-weight:800; line-height:1; flex-shrink:0;">연재</span>`;
		const safeUrl = sanitizeHref(m.url);
		const safeFirstUrl = sanitizeHref(m.firstEpLink || m.url);
		const safeLastReadUrl = sanitizeHref(m.lastReadEpLink || m.url);
		const safeNextUrl = sanitizeHref(m.nextEpLink || m.url);
		const safeThumb = sanitizeImageSrc(m.thumb);
		const safeLastReadLabel = escapeHtml(m.lastReadEp || "");
		const safeNextLabel = escapeHtml(m.nextEp || "");
		let actionBtns = "";
		if (isMissing) actionBtns = `<button type="button" data-id="${escapeHtml(m.id)}" data-category="${escapeHtml(m.category)}" class="toki-btn toki-btn-main toki-recovery-btn" style="background:#ff4757; color:white; border:none; width:100%;">🔍 새 주소로 데이터 승계</button>`;
		else if (!m.lastReadEpLink && !m.lastReadEp) actionBtns = `<a href="${escapeHtml(safeFirstUrl)}" class="toki-btn toki-btn-main" style="background:#00b894; color:white;">첫화부터 보기</a>`;
		else if (m.isClr) actionBtns = `
      <a href="${escapeHtml(safeLastReadUrl)}" class="toki-btn toki-btn-main" style="background:#0984e3; color:white;">이어보기 (${safeLastReadLabel})</a>
      <a href="#" class="toki-btn toki-btn-sub toki-no-action-btn" style="background:var(--toki-done-bg); color:var(--toki-done-text); cursor:default;">정주행 완료</a>
    `;
		else if (m.nextEpLink === "#disabled") {
			const nextText = m.nextEp === "다음화" ? "다음화 점검 중" : `다음화 점검 중 (${safeNextLabel})`;
			actionBtns = `
      <a href="${escapeHtml(safeLastReadUrl)}" class="toki-btn toki-btn-main" style="background:#0984e3; color:white;">이어보기 (${safeLastReadLabel})</a>
      <a href="#" class="toki-btn toki-btn-sub toki-no-action-btn" style="background:var(--toki-done-bg); color:var(--toki-done-text); cursor:not-allowed;">${nextText}</a>
    `;
		} else {
			const nextText = m.nextEp ? m.nextEp === "다음화" ? "다음화 보기" : `다음화 보기 (${safeNextLabel})` : "다음화 보기";
			actionBtns = `
      <a href="${escapeHtml(safeLastReadUrl)}" class="toki-btn toki-btn-main" style="background:#0984e3; color:white;">이어보기 (${safeLastReadLabel})</a>
      <a href="${escapeHtml(safeNextUrl)}" class="toki-btn toki-btn-sub" style="background:#ff4757; color:white;">${nextText}</a>
    `;
		}
		const highlightStyle = !isMissing && m.hasNewUp ? "background:var(--toki-highlight-bg); border-color:var(--toki-highlight-border);" : "";
		return `
    <div class="toki-card ${isMissing ? "is-missing" : m.isClr ? "is-clr" : ""}" id="bookmark-${escapeHtml(m.id)}" data-title="${escapeHtml(m.title)}" data-author="${escapeHtml(m.author)}" data-status="${escapeHtml(m.status)}" data-reading="${m.lastReadEp != null}" data-genres="${escapeHtml(m.genres)}" style="${highlightStyle}">
      <a class="${isMissing ? "toki-card-top toki-no-action-btn" : "toki-card-top"}" href="${isMissing ? "#" : escapeHtml(safeUrl)}">
        <div class="toki-thumb">
          <img src="${escapeHtml(safeThumb)}" alt="thumb" loading="lazy">
        </div>
        <div class="toki-info">
          <div class="toki-title">
            ${statusBadge}
            <span class="title-text" style="word-break:keep-all;">${escapeHtml(m.title)}</span>
            ${badgeHtml}
          </div>
          ${genreHtml}
          ${authorHtml}
          <div class="toki-meta-box">
            <div class="toki-meta-row">📡 업데이트: <strong style="color:#ff4757; margin-left:5px;">${escapeHtml(m.latestEp || "없음")}</strong> <span class="toki-date-sub">${siteDateText}</span></div>
            <div class="toki-meta-row">👀 마지막 열람: <strong style="color:#00b894; margin-left:5px;">${escapeHtml(m.lastReadEp || "기록없음")}</strong> <span class="toki-date-sub">${readDateText}</span></div>
          </div>
        </div>
      </a>
      <div class="toki-actions">
        ${actionBtns}
        <a href="#" data-id="${escapeHtml(m.id)}" data-category="${escapeHtml(m.category)}" class="toki-btn toki-btn-del toki-del-btn">삭제</a>
      </div>
    </div>
  `;
	}
	function applyFilters() {
		const cards = document.querySelectorAll(".toki-card");
		const { states, genres } = TokiStore.state.filters;
		const normalizeString = (str) => (str || "").toLowerCase().replace(/\s+/g, "");
		const searchQueryNormalized = normalizeString(TokiStore.state.searchQuery);
		const visibleGenres = new Set();
		let matchCount = 0;
		const evaluateFilter = (f, isUnread, isReading, isCompleted, cardGenres) => {
			if (f.type === "state") {
				if (f.val === "unread") return isUnread;
				if (f.val === "reading") return isReading;
				if (f.val === "ongoing") return !isCompleted;
				if (f.val === "completed") return isCompleted;
			}
			return cardGenres.includes(f.val);
		};
		const filters = [...states.map((s) => ({
			type: "state",
			val: s
		})), ...genres.map((g) => ({
			type: "genre",
			val: g
		}))];
		cards.forEach((card) => {
			const isCompleted = card.dataset.status === "completed";
			const isReading = card.dataset.reading === "true";
			const isUnread = card.dataset.reading === "false";
			const cardGenres = card.dataset.genres ? card.dataset.genres.split(" ") : [];
			const cardTitleNormalized = normalizeString(card.dataset.title);
			const cardAuthorNormalized = normalizeString(card.dataset.author);
			const matchesSearch = !searchQueryNormalized || cardTitleNormalized.includes(searchQueryNormalized) || cardAuthorNormalized.includes(searchQueryNormalized);
			const show = (filters.length === 0 || (TokiStore.state.filterMode === "AND" ? filters.every((f) => evaluateFilter(f, isUnread, isReading, isCompleted, cardGenres)) : filters.some((f) => evaluateFilter(f, isUnread, isReading, isCompleted, cardGenres)))) && matchesSearch;
			card.style.display = show ? "flex" : "none";
			if (show) {
				cardGenres.forEach((g) => g && visibleGenres.add(g));
				matchCount++;
			}
		});
		const emptyState = document.getElementById("toki-search-empty");
		if (emptyState) emptyState.style.display = matchCount === 0 ? "block" : "none";
		const btnGenre = document.getElementById("btnFilterGenre");
		if (btnGenre) {
			btnGenre.classList.toggle("active", genres.length > 0);
			btnGenre.textContent = genres.length > 0 ? `장르 선택 (${genres.length}) ▾` : "장르 선택 ▾";
		}
		document.querySelectorAll(".toki-genre-item").forEach((item) => {
			const el = item;
			const val = el.dataset.val || "";
			el.style.display = !visibleGenres.has(val) && !TokiStore.state.filters.genres.includes(val) ? "none" : "flex";
		});
	}
	var unsubscribeScanListener = null;
	var outsideDropdownBound = false;
	function ensureDropdownDismissListener() {
		if (outsideDropdownBound || typeof document === "undefined") return;
		outsideDropdownBound = true;
		document.addEventListener("click", (e) => {
			const target = e.target;
			if (!target) return;
			const genreDropdown = document.getElementById("genreDropdown");
			const genreBtn = document.getElementById("btnFilterGenre");
			const sortDropdown = document.getElementById("sortDropdown");
			const sortBtn = document.getElementById("btnSortSelect");
			if (genreDropdown && genreBtn && !genreDropdown.contains(target) && target !== genreBtn) genreDropdown.classList.remove("show");
			if (sortDropdown && sortBtn && !sortDropdown.contains(target) && target !== sortBtn) sortDropdown.classList.remove("show");
		});
	}
	function isScanUiBusy() {
		const scanBtn = document.getElementById("checkUpdatesBtn");
		return TokiStore.state.isScanning || Boolean(scanBtn && (scanBtn.classList.contains("pressing") || scanBtn.classList.contains("scanning")));
	}
	async function renderFavoritesPage() {
		if (!isFavoritesPage(location.pathname)) return;
		ensureDropdownDismissListener();
		if (isScanUiBusy() && document.getElementById("my-local-bookmarks")) return;
		if (!document.querySelector(".at-content, main.container, .content-wrapper, main")) return;
		const emptyState = document.querySelector(".ep-empty");
		if (emptyState && emptyState.style.display !== "none") emptyState.style.display = "none";
		const legacyFavSection = document.querySelector("section.theme-bookmark-page");
		if (legacyFavSection && legacyFavSection.style.display !== "none") legacyFavSection.style.display = "none";
		if (document.getElementById("toki-sync-loading")) return;
		if (TokiGist.getMode() && !TokiStore.state.isSyncing) {
			TokiStore.state.isSyncing = true;
			try {
				await TokiGist.checkAndRecoverSync();
				if (await TokiGist.checkNeedPull()) {
					showToast("☁️ 새로운 데이터가 확인되어 동기화합니다...");
					if (await TokiGist.pull()) {
						showToast("✅ 동기화 완료!", "success");
						TokiStorage.setItem(DIRTY_KEY, "1");
						renderFavoritesList();
					}
				}
			} finally {
				TokiStore.state.isSyncing = false;
			}
		}
		if (isScanUiBusy() && document.getElementById("my-local-bookmarks")) return;
		const dirtyCount = parseInt(TokiStorage.getItem("toki_dirty_count") || "-1", 10);
		if (document.getElementById("my-local-bookmarks") && dirtyCount === 0) {
			TokiStorage.setItem(FAV_LAST_VIEWED_KEY, Date.now().toString());
			return;
		}
		TokiStorage.setItem(DIRTY_KEY, "0");
		TokiStorage.setItem(FAV_LAST_VIEWED_KEY, Date.now().toString());
		const pageHeading = document.querySelector(".page-top h1, .page-title h2, .page-title a");
		if (pageHeading) pageHeading.innerHTML = "<span class=\"em\" style=\"color:#ff4757;\">★</span>로컬 북마크";
		const pageDesc = document.querySelector(".page-top .desc, .page-title .page-desc");
		if (pageDesc) pageDesc.textContent = "개인정보 보호를 위해 기기에 안전하게 저장된 트래커입니다.";
		renderFavoritesList();
	}
	function renderFavoritesList() {
		const lastFavViewAt = parseInt(TokiStorage.getItem("toki_fav_last_viewed") || "0", 10) || 0;
		const ONE_DAY = 864e5;
		const mainContainer = document.querySelector(".at-content, main.container, .content-wrapper, main");
		if (!mainContainer) return;
		let wrapper = document.getElementById(ID_BOOKMARKS_WRAPPER);
		if (!wrapper) {
			wrapper = document.createElement("div");
			wrapper.id = ID_BOOKMARKS_WRAPPER;
			if (isMobile) {
				wrapper.classList.add("toki-mobile");
				wrapper.addEventListener("contextmenu", (e) => {
					const target = e.target;
					if (target.closest("button") || target.closest(".toki-pin-toggle") || target.closest(".toki-btn") || target.closest("select")) e.preventDefault();
				});
			} else wrapper.classList.add("toki-pc");
			wrapper.style.maxWidth = isMobile ? "100%" : "1200px";
			mainContainer.appendChild(wrapper);
		}
		const allMarks = TokiStore.getBookmarks();
		const counts = {
			all: 0,
			manhwa: 0,
			webtoon: 0,
			novel: 0
		};
		const upCounts = {
			all: 0,
			manhwa: 0,
			webtoon: 0,
			novel: 0
		};
		const listByCategory = {
			manhwa: [],
			webtoon: [],
			novel: []
		};
		for (const cat of CATEGORIES) {
			const list = Object.values(allMarks[cat] || {});
			counts[cat] = list.length;
			counts.all += list.length;
			list.forEach((m) => {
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
						const isOneDayOld = Date.now() - updateTime >= ONE_DAY;
						item.hasNewUp = !(hasSeenUpdate && isOneDayOld);
					}
				} else item.hasNewUp = false;
				item.isClr = Boolean(item.latestEp && item.latestEp === item.lastReadEp && !item.hasNewUp);
				if (item.hasNewUp) {
					upCounts[cat]++;
					upCounts.all++;
				}
				listByCategory[cat].push(item);
			});
		}
		const activeTab = TokiStore.state.activeTab;
		const markList = listByCategory[activeTab] || [];
		const currentSort = TokiPreferences.getSortPref();
		const pinUpMode = TokiPreferences.getPinUp();
		const pinClrMode = TokiPreferences.getPinClr();
		const sortAsc = TokiPreferences.getSortAsc();
		markList.sort((a, b) => {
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
		const allGenres = new Set();
		markList.forEach((m) => {
			if (m.genres) m.genres.split(" ").forEach((g) => {
				if (g) allGenres.add(g);
			});
		});
		const sortedGenres = Array.from(allGenres).sort();
		const stats = {
			total: markList.length,
			ongoing: 0,
			completed: 0,
			unread: 0,
			reading: 0
		};
		markList.forEach((m) => {
			if (m.status === "completed") stats.completed++;
			else stats.ongoing++;
			if (m.lastReadEp) stats.reading++;
			else stats.unread++;
		});
		const safeSearchQuery = escapeHtml(TokiStore.state.searchQuery || "");
		const genreOptionsHtml = sortedGenres.map((g) => `<div class="toki-genre-item" data-val="${escapeHtml(g)}"><span class="chk">✓</span> ${escapeHtml(g)}</div>`).join("");
		let html = buildStatsBarHtml(stats);
		html += `
    <div class="toki-category-tabs">
      <button type="button" class="toki-tab-btn ${activeTab === "manhwa" ? "active" : ""}" data-category="manhwa">
        🌸 만화 ${upCounts.manhwa > 0 ? `<span class="tab-badge has-up">${upCounts.manhwa}</span>` : ""}
      </button>
      <button type="button" class="toki-tab-btn ${activeTab === "webtoon" ? "active" : ""}" data-category="webtoon">
        ⚡ 웹툰 ${upCounts.webtoon > 0 ? `<span class="tab-badge has-up">${upCounts.webtoon}</span>` : ""}
      </button>
      <button type="button" class="toki-tab-btn ${activeTab === "novel" ? "active" : ""}" data-category="novel">
        ✍️ 소설 ${upCounts.novel > 0 ? `<span class="tab-badge has-up">${upCounts.novel}</span>` : ""}
      </button>
    </div>
  `;
		if (isMobile) html += `
      <div class="toki-control-bar" style="margin-bottom:10px;">
        <div class="toki-search-wrap">
          <span class="toki-search-icon">🔍</span>
          <input type="text" id="toki-search-input" placeholder="제목/작가 검색..." value="${safeSearchQuery}" autocomplete="off">
          <button type="button" id="toki-search-clear" class="toki-search-clear" style="display: ${TokiStore.state.searchQuery ? "flex" : "none"};">✕</button>
        </div>
        <div class="toki-filter-bar">
          <button type="button" id="btnFilterReset" class="toki-filter-btn reset">↺ 초기화</button>
          <button type="button" id="btnFilterMode" class="toki-mode-btn ${TokiStore.state.filterMode === "OR" ? "or-mode" : ""}">${TokiStore.state.filterMode} 🔄</button>
          <div class="toki-dropdown">
            <button type="button" id="btnFilterGenre" class="toki-filter-btn">장르 선택 ▾</button>
            <div id="genreDropdown" class="toki-dropdown-menu">
              ${genreOptionsHtml}
              <div class="toki-mobile-close" id="btnCloseGenre">선택 완료 및 닫기</div>
            </div>
          </div>
          <button type="button" class="toki-filter-btn state-toggle" data-val="unread"><div class="chk"></div>안읽음</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="reading"><div class="chk"></div>읽는중</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="ongoing"><div class="chk"></div>연재</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="completed"><div class="chk"></div>완결</button>
        </div>
        <div class="toki-sort-row">
          <div class="toki-sort-main">
            <select id="sortSelect">
              <option value="siteUpdateDesc" ${currentSort === "siteUpdateDesc" ? "selected" : ""}>최근 업데이트순</option>
              <option value="readDesc" ${currentSort === "readDesc" ? "selected" : ""}>최근 열람순</option>
              <option value="addedDesc" ${currentSort === "addedDesc" ? "selected" : ""}>최근 등록순</option>
              <option value="titleAsc" ${currentSort === "titleAsc" ? "selected" : ""}>가나다순</option>
            </select>
            <button type="button" id="sortDirBtn" class="toki-btn">
              ${sortAsc ? "🔼 오름차순" : "🔽 내림차순"}
            </button>
          </div>
          <div class="toki-pin-group">
            <label class="toki-pin-toggle">
              <input type="checkbox" id="pinUpCheck" ${pinUpMode ? "checked" : ""}> 📌 UP 고정
            </label>
            <label class="toki-pin-toggle clr-pin">
              <input type="checkbox" id="pinClrCheck" ${pinClrMode ? "checked" : ""}> ⬇️ CLR 고정
            </label>
          </div>
        </div>
        <div class="toki-sync-group">
          <div class="toki-action-row">
            <button type="button" id="syncSettingsBtn" style="${TokiGist.isSecurityMode() ? "background:#d35400 !important;" : ""}">${TokiGist.isSecurityMode() ? "🔒 보안 · 텍스트 동기화" : "☁️ 동기화 · 백업"}</button>
            <button type="button" id="checkUpdatesBtn" class="toki-scan-btn"><span class="scan-icon">🔄</span> <span class="btn-text">스캔</span></button>
          </div>
        </div>
      </div>
    `;
		else html += `
      <div class="toki-control-bar" style="margin-bottom:10px;">
        <div class="toki-filter-bar">
          <button type="button" id="btnFilterReset" class="toki-filter-btn reset">↺ 초기화</button>
          <button type="button" id="btnFilterMode" class="toki-mode-btn ${TokiStore.state.filterMode === "OR" ? "or-mode" : ""}">${TokiStore.state.filterMode} 🔄</button>
          <div class="toki-dropdown">
            <button type="button" id="btnFilterGenre" class="toki-filter-btn">장르 선택 ▾</button>
            <div id="genreDropdown" class="toki-dropdown-menu">
              ${genreOptionsHtml}
            </div>
          </div>
          <button type="button" class="toki-filter-btn state-toggle" data-val="unread"><div class="chk"></div>안읽음</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="reading"><div class="chk"></div>읽는중</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="ongoing"><div class="chk"></div>연재</button>
          <button type="button" class="toki-filter-btn state-toggle" data-val="completed"><div class="chk"></div>완결</button>
        </div>
        <div style="flex-grow:1"></div>
        <div class="toki-search-wrap">
          <span class="toki-search-icon">🔍</span>
          <input type="text" id="toki-search-input" placeholder="제목/작가 검색..." value="${safeSearchQuery}" autocomplete="off">
          <button type="button" id="toki-search-clear" class="toki-search-clear" style="display: ${TokiStore.state.searchQuery ? "flex" : "none"};">✕</button>
        </div>
      </div>
      <div class="toki-control-bar" style="margin-top:0;">
        <div class="toki-dropdown">
          <button type="button" id="btnSortSelect" class="toki-filter-btn" style="min-width:140px; justify-content:space-between;">
            ${{
			siteUpdateDesc: "최근 업데이트순",
			readDesc: "최근 열람순",
			addedDesc: "최근 등록순",
			titleAsc: "가나다순"
		}[currentSort] || "최근 업데이트순"} ▾
          </button>
          <div id="sortDropdown" class="toki-dropdown-menu" style="width:160px; grid-template-columns: 1fr;">
            <div class="toki-sort-item ${currentSort === "siteUpdateDesc" ? "active" : ""}" data-val="siteUpdateDesc">최근 업데이트순</div>
            <div class="toki-sort-item ${currentSort === "readDesc" ? "active" : ""}" data-val="readDesc">최근 열람순</div>
            <div class="toki-sort-item ${currentSort === "addedDesc" ? "active" : ""}" data-val="addedDesc">최근 등록순</div>
            <div class="toki-sort-item ${currentSort === "titleAsc" ? "active" : ""}" data-val="titleAsc">가나다순</div>
          </div>
        </div>
        <button type="button" id="sortDirBtn" class="toki-btn" style="padding:6px 10px; font-size:12px; background:var(--toki-bg); border:1px solid var(--toki-filter-border); color:var(--toki-text); margin:0 5px;">
          ${sortAsc ? "🔼 오름차순" : "🔽 내림차순"}
        </button>
        <label class="toki-pin-toggle" style="margin-right:5px;">
          <input type="checkbox" id="pinUpCheck" ${pinUpMode ? "checked" : ""}> 📌 UP 고정
        </label>
        <label class="toki-pin-toggle clr-pin">
          <input type="checkbox" id="pinClrCheck" ${pinClrMode ? "checked" : ""}> ⬇️ CLR 고정
        </label>
        <div style="flex-grow:1"></div>
        <div class="toki-sync-group" style="display:flex; gap:8px;">
          <button type="button" id="syncSettingsBtn" style="padding:8px 14px; background:${TokiGist.isSecurityMode() ? "#d35400" : "#4b6584"}; color:white; border:none; border-radius:6px; font-weight:bold; cursor:pointer; font-size:12.5px;">${TokiGist.isSecurityMode() ? "🔒 보안 · 텍스트 동기화" : "☁️ 동기화 · 백업"}</button>
          <button type="button" id="checkUpdatesBtn" class="toki-scan-btn" style="padding:8px 16px; background:#0984e3; color:white; border:none; border-radius:6px; font-weight:bold; cursor:pointer; box-shadow:0 2px 5px rgba(9, 132, 227, 0.3);"><span class="scan-icon">🔄</span> <span class="btn-text">스캔</span></button>
        </div>
      </div>
    `;
		html += `<div style="min-height: 85vh;">`;
		if (markList.length === 0) html += `
      <div style="text-align:center; padding:80px 0; background:var(--toki-empty-bg); border-radius:12px; border:1px dashed var(--toki-border-dashed);">
        <div style="font-size:50px; margin-bottom:15px; opacity:0.5;">📁</div>
        <div style="font-size:18px; font-weight:bold; color:var(--toki-text-sub);">표시할 북마크가 비어있습니다.</div>
      </div>
    `;
		else {
			html += `<div id="toki-card-list-wrap" style="display:flex; flex-direction:column;">`;
			markList.forEach((m) => {
				html += buildCardHtml(m);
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
		const cursorStart = document.activeElement && document.activeElement.id === "toki-search-input" ? document.activeElement.selectionStart : null;
		const cursorEnd = document.activeElement && document.activeElement.id === "toki-search-input" ? document.activeElement.selectionEnd : null;
		wrapper.innerHTML = html;
		if (activeId) {
			const el = document.getElementById(activeId);
			if (el) {
				el.focus();
				if (activeId === "toki-search-input" && cursorStart !== null) el.setSelectionRange(cursorStart, cursorEnd);
			}
		}
		bindDashboardEvents(wrapper);
		applyFilters();
	}
	function bindDashboardEvents(wrapper) {
		if (!wrapper.dataset.listener) {
			wrapper.addEventListener("click", async (e) => {
				const target = e.target;
				if (target.closest("a[href=\"#\"]") || target.closest(".toki-no-action-btn") || target.closest(".toki-del-btn")) e.preventDefault();
				const delBtn = target.closest(".toki-del-btn");
				if (delBtn) {
					const id = delBtn.getAttribute("data-id") || "";
					const rawCat = delBtn.getAttribute("data-category");
					const category = isValidCategory(rawCat) ? rawCat : "manhwa";
					if (await showConfirm("북마크 삭제", "해당 작품을 로컬 북마크에서 완전히 삭제합니다.")) {
						const marks = TokiStore.getBookmarks();
						if (marks[category] && marks[category][id]) {
							delete marks[category][id];
							TokiStore.saveBookmarks(marks);
							TokiGist.push();
							showToast("작품이 삭제되었습니다.");
						}
						renderFavoritesList();
						TokiStorage.setItem(DIRTY_KEY, "0");
					}
				}
				const recBtn = target.closest(".toki-recovery-btn");
				if (recBtn) {
					const id = recBtn.getAttribute("data-id") || "";
					const rawCat = recBtn.getAttribute("data-category");
					showRecoveryModal(id, isValidCategory(rawCat) ? rawCat : "manhwa", recBtn, () => renderFavoritesList());
				}
			});
			wrapper.dataset.listener = "true";
		}
		document.querySelectorAll(".toki-tab-btn").forEach((btn) => {
			btn.addEventListener("click", (e) => {
				const el = e.currentTarget;
				const cat = isValidCategory(el.dataset.category) ? el.dataset.category : "manhwa";
				TokiStore.state.activeTab = cat;
				TokiPreferences.setLastTab(cat);
				renderFavoritesList();
			});
		});
		const searchInput = document.getElementById("toki-search-input");
		const searchClear = document.getElementById("toki-search-clear");
		if (searchInput && searchClear) {
			const preventSiteInterference = (e) => e.stopPropagation();
			searchInput.addEventListener("keydown", (e) => {
				preventSiteInterference(e);
				if (e.key === "Enter") e.target.blur();
			});
			searchInput.addEventListener("keyup", preventSiteInterference);
			searchInput.addEventListener("keypress", preventSiteInterference);
			searchInput.addEventListener("input", (e) => {
				preventSiteInterference(e);
				TokiStore.state.searchQuery = e.target.value;
				searchClear.style.display = TokiStore.state.searchQuery ? "flex" : "none";
				const currentScrollY = window.scrollY;
				applyFilters();
				window.scrollTo(0, currentScrollY);
			});
			searchClear.addEventListener("click", (e) => {
				e.preventDefault();
				searchInput.value = "";
				TokiStore.state.searchQuery = "";
				searchClear.style.display = "none";
				const currentScrollY = window.scrollY;
				applyFilters();
				window.scrollTo(0, currentScrollY);
				if (!isMobile) searchInput.focus();
			});
		}
		const btnFilterMode = document.getElementById("btnFilterMode");
		btnFilterMode?.addEventListener("click", () => {
			TokiStore.state.filterMode = TokiStore.state.filterMode === "AND" ? "OR" : "AND";
			btnFilterMode.textContent = `${TokiStore.state.filterMode} 🔄`;
			btnFilterMode.classList.toggle("or-mode", TokiStore.state.filterMode === "OR");
			applyFilters();
		});
		document.querySelectorAll(".state-toggle").forEach((btn) => {
			const el = btn;
			const val = el.dataset.val || "";
			if (TokiStore.state.filters.states.includes(val)) el.classList.add("active");
			el.addEventListener("click", (e) => {
				const targetBtn = e.currentTarget;
				targetBtn.classList.toggle("active");
				if (targetBtn.classList.contains("active")) {
					if (!TokiStore.state.filters.states.includes(val)) TokiStore.state.filters.states.push(val);
				} else TokiStore.state.filters.states = TokiStore.state.filters.states.filter((v) => v !== val);
				applyFilters();
			});
		});
		const genreDropdown = document.getElementById("genreDropdown");
		document.getElementById("btnFilterGenre")?.addEventListener("click", (e) => {
			e.stopPropagation();
			genreDropdown?.classList.toggle("show");
		});
		document.getElementById("btnCloseGenre")?.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			genreDropdown?.classList.remove("show");
		});
		document.querySelectorAll(".toki-genre-item").forEach((item) => {
			const el = item;
			const val = el.dataset.val || "";
			if (TokiStore.state.filters.genres.includes(val)) el.classList.add("active");
			el.addEventListener("click", (e) => {
				e.stopPropagation();
				el.classList.toggle("active");
				const isActive = el.classList.contains("active");
				if (isActive && !TokiStore.state.filters.genres.includes(val)) TokiStore.state.filters.genres.push(val);
				else if (!isActive) TokiStore.state.filters.genres = TokiStore.state.filters.genres.filter((v) => v !== val);
				applyFilters();
			});
		});
		document.getElementById("btnFilterReset")?.addEventListener("click", () => {
			TokiStore.state.filters = {
				states: [],
				genres: []
			};
			TokiStore.state.searchQuery = "";
			const sInput = document.getElementById("toki-search-input");
			const sClear = document.getElementById("toki-search-clear");
			if (sInput) sInput.value = "";
			if (sClear) sClear.style.display = "none";
			document.querySelectorAll(".state-toggle").forEach((b) => b.classList.remove("active"));
			document.querySelectorAll(".toki-genre-item").forEach((b) => b.classList.remove("active"));
			applyFilters();
		});
		const sortDropdown = document.getElementById("sortDropdown");
		const sortBtn = document.getElementById("btnSortSelect");
		if (sortBtn && sortDropdown) {
			sortBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				sortDropdown.classList.toggle("show");
			});
			document.querySelectorAll(".toki-sort-item").forEach((item) => {
				item.addEventListener("click", () => {
					TokiPreferences.setSortPref(item.dataset.val || "siteUpdateDesc");
					renderFavoritesList();
				});
			});
		}
		document.getElementById("sortSelect")?.addEventListener("change", (e) => {
			TokiPreferences.setSortPref(e.currentTarget.value);
			renderFavoritesList();
		});
		document.getElementById("sortDirBtn")?.addEventListener("click", () => {
			TokiPreferences.setSortAsc(!TokiPreferences.getSortAsc());
			renderFavoritesList();
		});
		document.getElementById("pinUpCheck")?.addEventListener("change", (e) => {
			TokiPreferences.setPinUp(e.currentTarget.checked);
			renderFavoritesList();
		});
		document.getElementById("pinClrCheck")?.addEventListener("change", (e) => {
			TokiPreferences.setPinClr(e.currentTarget.checked);
			renderFavoritesList();
		});
		document.getElementById("syncSettingsBtn")?.addEventListener("click", () => {
			showGistSettingsModal(() => renderFavoritesList());
		});
		setupScanButton();
	}
	function setupScanButton() {
		const scanBtn = document.getElementById("checkUpdatesBtn");
		if (!scanBtn) return;
		let pressTimer = null;
		let isLongPress = false;
		let isPressed = false;
		const startManualScan = (mode, label) => {
			if (pressTimer) clearTimeout(pressTimer);
			isPressed = false;
			scanBtn.classList.remove("pressing");
			if (TokiStore.state.isScanning || scanBtn.disabled || scanBtn.classList.contains("scanning")) {
				showToast("이미 스캔 중입니다.", "error");
				return;
			}
			if (mode === "force" && navigator.vibrate) navigator.vibrate(40);
			scanBtn.disabled = true;
			scanBtn.classList.add("scanning");
			const textSpan = scanBtn.querySelector(".btn-text");
			if (textSpan) textSpan.textContent = label;
			else scanBtn.textContent = label;
			setTimeout(async () => {
				await TokiScanner.runBackgroundScan(mode);
				if (!TokiStore.state.isScanning && scanBtn.classList.contains("scanning")) {
					scanBtn.classList.remove("scanning");
					resetScanButtonIdleState(scanBtn);
				}
			}, 600);
		};
		const triggerForceScan = () => {
			isLongPress = true;
			startManualScan("force", "포스 모드 실행");
		};
		const startPress = (e) => {
			if (e.type === "mousedown" && e.button !== 0) return;
			if (TokiStore.state.isScanning || scanBtn.disabled || scanBtn.classList.contains("scanning")) return;
			if (pressTimer) clearTimeout(pressTimer);
			isPressed = true;
			isLongPress = false;
			scanBtn.classList.add("pressing");
			pressTimer = setTimeout(triggerForceScan, 1e3);
		};
		const cancelPress = () => {
			if (!isPressed) return;
			isPressed = false;
			scanBtn.classList.remove("pressing");
			if (pressTimer) clearTimeout(pressTimer);
		};
		const executeClick = (e) => {
			if (isLongPress) {
				isLongPress = false;
				return;
			}
			if (e.shiftKey) triggerForceScan();
			else startManualScan("smart", "스마트 모드 실행");
		};
		scanBtn.addEventListener("mousedown", startPress);
		scanBtn.addEventListener("touchstart", startPress, { passive: true });
		scanBtn.addEventListener("mouseup", cancelPress);
		scanBtn.addEventListener("mouseleave", cancelPress);
		scanBtn.addEventListener("touchend", cancelPress);
		scanBtn.addEventListener("touchcancel", cancelPress);
		scanBtn.addEventListener("click", executeClick);
		scanBtn.addEventListener("contextmenu", (e) => e.preventDefault());
		initScanSubscriber();
	}
	function resetScanButtonIdleState(btn) {
		const textSpan = btn.querySelector(".btn-text");
		if (textSpan) textSpan.textContent = "스캔";
		else btn.textContent = "🔄 스캔";
		btn.style.background = "#0984e3";
		btn.disabled = false;
	}
	function initScanSubscriber() {
		if (unsubscribeScanListener) return;
		unsubscribeScanListener = subscribeScanEvent((msg) => {
			const showAutoNotice = TokiPreferences.getAutoScanNotice();
			if (msg.type === "PROGRESS") {
				TokiStore.state.isScanning = true;
				const btn = document.getElementById("checkUpdatesBtn");
				if (btn) {
					if (TokiStore.state.btnTimeout) {
						clearTimeout(TokiStore.state.btnTimeout);
						TokiStore.state.btnTimeout = null;
					}
					btn.disabled = true;
					btn.style.background = "#b2bec3";
					btn.classList.add("scanning");
					const textSpan = btn.querySelector(".btn-text");
					const label = `스캔 중... (${msg.current}/${msg.total})`;
					if (textSpan) textSpan.textContent = label;
					else btn.textContent = label;
				}
			} else if (msg.type === "DONE") {
				TokiStore.state.isScanning = false;
				const isAuto = msg.scanType === "auto";
				const hasUpdates = (msg.count || 0) > 0 || (msg.recovered || 0) > 0;
				const isOnFavorites = isFavoritesPage(location.pathname) && Boolean(document.getElementById("my-local-bookmarks"));
				if (isOnFavorites && (hasUpdates || TokiStorage.getItem("toki_dirty_count") !== "0")) {
					TokiStorage.setItem(DIRTY_KEY, "0");
					renderFavoritesList();
				} else if (isOnFavorites) TokiStorage.setItem(DIRTY_KEY, "0");
				const btn = document.getElementById("checkUpdatesBtn");
				if (msg.abortedByWaf) {
					if (btn) {
						btn.classList.remove("scanning");
						resetScanButtonIdleState(btn);
					}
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
					if (btn) {
						if (TokiStore.state.btnTimeout) clearTimeout(TokiStore.state.btnTimeout);
						btn.disabled = true;
						btn.classList.remove("scanning");
						const textSpan = btn.querySelector(".btn-text");
						const doneLabel = `완료! (${displayStr}) 🎉`;
						if (textSpan) textSpan.textContent = doneLabel;
						else btn.textContent = doneLabel;
						btn.style.background = "#00b894";
						TokiStore.state.btnTimeout = setTimeout(() => {
							const currentBtn = document.getElementById("checkUpdatesBtn");
							if (currentBtn) resetScanButtonIdleState(currentBtn);
						}, 2e3);
					}
				} else {
					if (msg.force) showToast("모든 북마크가 최신 상태입니다.");
					else if (!isAuto && !isFavoritesPage(location.pathname)) showToast("백그라운드 북마크 스캔 완료 (최신상태 유지중)", "success");
					if (btn && (!isAuto || (msg.totalKeys || 0) > 0)) {
						if (TokiStore.state.btnTimeout) clearTimeout(TokiStore.state.btnTimeout);
						btn.disabled = true;
						btn.classList.remove("scanning");
						const textSpan = btn.querySelector(".btn-text");
						if (textSpan) textSpan.textContent = "모두 최신입니다 ✨";
						else btn.textContent = "모두 최신입니다 ✨";
						btn.style.background = "#0984e3";
						TokiStore.state.btnTimeout = setTimeout(() => {
							const currentBtn = document.getElementById("checkUpdatesBtn");
							if (currentBtn) resetScanButtonIdleState(currentBtn);
						}, 3e3);
					}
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
	function setupPageObserver() {
		const nav = window.navigation;
		if (nav && typeof nav.addEventListener === "function") nav.addEventListener("navigatesuccess", () => {
			scheduleRouteCheck(true);
		});
		window.addEventListener("popstate", () => {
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
		subscribeNotice(({ message, type }) => {
			showToast(message, type);
		});
		registerEmptyPushConfirmHandler((remoteCount) => showConfirm("⚠️ 빈 데이터 업로드 경고", `현재 로컬(기기)의 북마크가 0개이지만, 백업 서버(Gist)에는 ${remoteCount}개의 북마크가 저장되어 있습니다.\n\n정말로 서버의 백업 데이터를 모두 삭제하고 초기화하시겠습니까?`));
		initScanSubscriber();
		setupVisibilitySync();
		setupPageObserver();
		await routePage(true);
		setTimeout(() => {
			const scanBtn = document.getElementById("checkUpdatesBtn");
			if (scanBtn && (scanBtn.classList.contains("pressing") || scanBtn.classList.contains("scanning"))) return;
			TokiScanner.runBackgroundScan("auto");
		}, 1500);
	} };
	function setupVisibilitySync() {
		window.addEventListener("visibilitychange", () => {
			if (!TokiGist.getMode()) return;
			if (document.visibilityState === "hidden") {
				if (TokiStorage.getItem("toki_unpushed_changes") === "true") TokiGist.push(true);
			} else if (document.visibilityState === "visible") TokiGist.checkNeedPull().then((need) => need ? TokiGist.pull() : false).then((pulled) => {
				if (pulled && isFavoritesPage(location.pathname) && !document.getElementById("toki-sync-loading")) {
					const dirty = TokiStorage.getItem(DIRTY_KEY);
					if (dirty && dirty !== "0") renderFavoritesPage();
				}
			}).catch(() => {});
		});
	}
	TokiApp.init().catch((err) => {
		console.error("[TokiMarker] Initialization error:", err);
	});
})();
