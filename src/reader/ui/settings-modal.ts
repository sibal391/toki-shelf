import {
  COMMON_BINDING_ACTIONS,
  DEFAULT_KEY_BINDINGS,
  getKeyDisplayName,
  PAGE_BINDING_ACTIONS,
  WEBTOON_BINDING_ACTIONS
} from '@/reader/domain/defaults';
import { getTranslation } from '@/reader/domain/i18n';
import type { UIModePreference, ViewerAction } from '@/reader/domain/types';
import type { ViewerStore } from '@/reader/services/store';

function formatZoomMultiplier(exponent: number): string {
  const val = Math.sqrt(2) ** exponent;
  return !Number.isFinite(val) ? '∞' : `${val.toPrecision(2)}x`;
}

export class SettingsModalView {
  private backdropEl: HTMLElement | null = null;
  private activeTab: 'settings' | 'keybindings' = 'settings';
  private isConfirmingReset = false;
  private editingAction: ViewerAction | null = null;
  private keyCaptureCleanup: (() => void) | null = null;

  constructor(
    private readonly rootEl: HTMLElement,
    private readonly store: ViewerStore,
    private readonly onClosed: () => void
  ) {
    this.store.subscribe('overlay', () => this.syncVisibility());
    this.store.subscribe('preferences', () => {
      if (this.backdropEl) this.renderContent();
    });
    this.store.subscribe('keybindings', () => {
      if (this.backdropEl && this.activeTab === 'keybindings') this.renderContent();
    });
  }

  private syncVisibility(): void {
    const shouldOpen = this.store.getIsSettingsOpen();
    if (shouldOpen && !this.backdropEl) {
      this.mount();
    } else if (!shouldOpen && this.backdropEl) {
      this.unmount();
    }
  }

  private mount(): void {
    this.isConfirmingReset = false;
    this.editingAction = null;

    const backdrop = document.createElement('div');
    backdrop.className = 'vcv-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.close();
      }
    });

    this.backdropEl = backdrop;
    this.rootEl.appendChild(backdrop);
    this.renderContent();
  }

  private unmount(): void {
    this.clearKeyCapture();
    this.backdropEl?.remove();
    this.backdropEl = null;
    this.editingAction = null;
    this.isConfirmingReset = false;
  }

  close(): void {
    this.store.setSettingsOpen(false);
    this.onClosed();
  }

  isListeningForKey(): boolean {
    return this.editingAction !== null;
  }

  private clearKeyCapture(): void {
    this.keyCaptureCleanup?.();
    this.keyCaptureCleanup = null;
  }

  private startKeyCapture(action: ViewerAction): void {
    this.clearKeyCapture();
    this.editingAction = action;
    this.renderContent();

    const handler = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      if (event.code !== 'Escape') {
        const current = this.store.getKeyBindings()[action] || [];
        if (!current.includes(event.code)) {
          this.store.setActionKeyBindings(action, [...current, event.code]);
        }
      }
      this.editingAction = null;
      this.clearKeyCapture();
      this.renderContent();
    };

    window.addEventListener('keydown', handler, { capture: true });
    this.keyCaptureCleanup = () => {
      window.removeEventListener('keydown', handler, { capture: true });
    };
  }

  private renderContent(): void {
    if (!this.backdropEl) return;
    const strings = getTranslation();
    const uiMode = this.store.getEffectiveUIMode();

    if (uiMode === 'mobile' && this.activeTab === 'keybindings') {
      this.activeTab = 'settings';
    }

    this.backdropEl.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'vcv-dialog-wrap';
    wrap.addEventListener('click', (e) => e.stopPropagation());

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'vcv-dialog-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.close());

    const dialog = document.createElement('div');
    dialog.className = 'vcv-dialog';

    if (uiMode === 'desktop') {
      const tabs = document.createElement('div');
      tabs.className = 'vcv-tabs';

      const tabSettings = document.createElement('button');
      tabSettings.type = 'button';
      tabSettings.className = `vcv-tab-btn ${this.activeTab === 'settings' ? 'is-selected' : ''}`;
      tabSettings.textContent = strings.settings;
      tabSettings.addEventListener('click', () => {
        this.clearKeyCapture();
        this.editingAction = null;
        this.activeTab = 'settings';
        this.renderContent();
      });

      const tabKb = document.createElement('button');
      tabKb.type = 'button';
      tabKb.className = `vcv-tab-btn ${this.activeTab === 'keybindings' ? 'is-selected' : ''}`;
      tabKb.textContent = strings.keyBindings;
      tabKb.addEventListener('click', () => {
        this.activeTab = 'keybindings';
        this.renderContent();
      });

      tabs.append(tabSettings, tabKb);
      dialog.appendChild(tabs);
    }

    if (this.activeTab === 'settings') {
      dialog.appendChild(this.buildSettingsSheet());
    } else {
      dialog.appendChild(this.buildKeyBindingsSheet());
    }

    wrap.append(closeBtn, dialog);
    this.backdropEl.appendChild(wrap);
  }

  private buildSettingsSheet(): HTMLElement {
    const strings = getTranslation();
    const prefs = this.store.getPreferences();
    const uiMode = this.store.getEffectiveUIMode();
    const forceSinglePage = this.store.getEffectiveForceSinglePage();

    const sheet = document.createElement('div');
    sheet.className = 'vcv-config-sheet';

    // Page vs Scroll Mode Switcher
    const modeSeg = document.createElement('div');
    modeSeg.className = 'vcv-segmented';

    const pageBtn = document.createElement('button');
    pageBtn.type = 'button';
    pageBtn.className = `vcv-seg-btn ${!prefs.webtoonMode ? 'is-active' : ''}`;
    pageBtn.textContent = strings.pageModeLabel;
    pageBtn.addEventListener('click', () => this.store.setPreference('webtoonMode', false));

    const scrollBtn = document.createElement('button');
    scrollBtn.type = 'button';
    scrollBtn.className = `vcv-seg-btn ${prefs.webtoonMode ? 'is-active' : ''}`;
    scrollBtn.textContent = strings.scrollModeLabel;
    scrollBtn.addEventListener('click', () => this.store.setPreference('webtoonMode', true));

    modeSeg.append(pageBtn, scrollBtn);
    sheet.appendChild(modeSeg);

    if (!prefs.webtoonMode) {
      sheet.appendChild(
        this.createToggleRow(strings.forceSinglePageLabel, forceSinglePage, (checked) => {
          this.store.setPreference('forceSinglePage', checked);
        })
      );

      if (!forceSinglePage) {
        sheet.appendChild(
          this.createNumberRow(strings.singlePageCount, prefs.singlePageCount, 0, 999, 1, (val) => {
            this.store.setPreference('singlePageCount', Math.max(0, Math.round(val)));
          })
        );
      }

      sheet.appendChild(
        this.createNumberRow(
          `${strings.maxZoomOut}: ${formatZoomMultiplier(prefs.maxZoomOutExponent)}`,
          prefs.maxZoomOutExponent,
          0,
          20,
          0.1,
          (val) => this.store.setPreference('maxZoomOutExponent', Math.max(0, val))
        )
      );

      sheet.appendChild(
        this.createNumberRow(
          `${strings.maxZoomIn}: ${formatZoomMultiplier(prefs.maxZoomInExponent)}`,
          prefs.maxZoomInExponent,
          0,
          20,
          0.1,
          (val) => this.store.setPreference('maxZoomInExponent', Math.max(0, val))
        )
      );

      sheet.appendChild(
        this.createToggleRow(strings.leftToRight, prefs.pageDirection === 'leftToRight', (checked) => {
          this.store.setPreference('pageDirection', checked ? 'leftToRight' : 'rightToLeft');
        })
      );
    } else {
      sheet.appendChild(
        this.createRangeOrNumberRow({
          label: `${strings.webtoonSpeed}: ${prefs.webtoonScrollSpeed.toFixed(2)}x`,
          value: prefs.webtoonScrollSpeed,
          min: 0.25,
          max: 5,
          step: 0.25,
          useRange: uiMode === 'mobile',
          onChange: (val) => this.store.setPreference('webtoonScrollSpeed', val || 1)
        })
      );

      sheet.appendChild(
        this.createToggleRow(strings.webtoonAutoScroll, prefs.webtoonAutoScroll, (checked) => {
          this.store.setPreference('webtoonAutoScroll', checked);
        })
      );

      sheet.appendChild(
        this.createRangeOrNumberRow({
          label: `${strings.webtoonWidth}: ${prefs.webtoonWidth}%`,
          value: prefs.webtoonWidth,
          min: 30,
          max: 200,
          step: 10,
          useRange: true,
          onChange: (val) => this.store.setPreference('webtoonWidth', val || 100)
        })
      );

      sheet.appendChild(
        this.createRangeOrNumberRow({
          label: `${strings.webtoonFriction}: ${prefs.webtoonFriction.toFixed(2)}`,
          value: prefs.webtoonFriction,
          min: 0.1,
          max: 0.99,
          step: 0.01,
          useRange: uiMode === 'mobile',
          onChange: (val) => this.store.setPreference('webtoonFriction', val || 0.85)
        })
      );
    }

    // Background color
    const colorRow = document.createElement('div');
    colorRow.className = 'vcv-config-row';
    const colorLabel = document.createElement('span');
    colorLabel.className = 'vcv-config-label';
    colorLabel.textContent = strings.backgroundColor;
    const colorCtrl = document.createElement('div');
    colorCtrl.className = 'vcv-config-control';
    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.className = 'vcv-input-color';
    colorInput.value = prefs.backgroundColor;
    colorInput.addEventListener('input', () => {
      this.store.setPreference('backgroundColor', colorInput.value);
    });
    colorCtrl.appendChild(colorInput);
    colorRow.append(colorLabel, colorCtrl);
    sheet.appendChild(colorRow);

    // Fullscreen preference
    sheet.appendChild(
      this.createToggleRow(strings.useFullScreen, prefs.isFullscreenPreferred, (checked) => {
        this.store.setPreference('isFullscreenPreferred', checked);
      })
    );

    // UI Mode Override (Auto / Desktop / Mobile)
    const uiRow = document.createElement('div');
    uiRow.className = 'vcv-config-row';
    const uiLabel = document.createElement('span');
    uiLabel.className = 'vcv-config-label';
    uiLabel.textContent = strings.uiModeLabel;
    const uiCtrl = document.createElement('div');
    uiCtrl.className = 'vcv-config-control';
    const miniSeg = document.createElement('div');
    miniSeg.className = 'vcv-mini-seg';

    const modes: Array<{ key: UIModePreference; text: string }> = [
      { key: 'auto', text: strings.uiModeAuto },
      { key: 'desktop', text: strings.uiModeDesktop },
      { key: 'mobile', text: strings.uiModeMobile }
    ];
    for (const m of modes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = prefs.uiMode === m.key ? 'is-active' : '';
      b.textContent = m.text;
      b.addEventListener('click', () => this.store.setPreference('uiMode', m.key));
      miniSeg.appendChild(b);
    }
    uiCtrl.appendChild(miniSeg);
    uiRow.append(uiLabel, uiCtrl);
    sheet.appendChild(uiRow);

    // 2-step Reset button
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'vcv-reset-btn';
    resetBtn.textContent = this.isConfirmingReset ? strings.doYouReallyWantToReset : strings.reset;
    resetBtn.addEventListener('click', () => {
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

  private buildKeyBindingsSheet(): HTMLElement {
    const strings = getTranslation();
    const prefs = this.store.getPreferences();
    const bindings = this.store.getKeyBindings();

    const container = document.createElement('div');
    container.className = 'vcv-config-sheet';

    const list = document.createElement('div');
    list.className = 'vcv-kb-list';

    const visibleActions: ViewerAction[] = [
      ...COMMON_BINDING_ACTIONS,
      ...(prefs.webtoonMode ? WEBTOON_BINDING_ACTIONS : PAGE_BINDING_ACTIONS)
    ];

    for (const action of visibleActions) {
      const row = document.createElement('div');
      row.className = 'vcv-kb-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'vcv-kb-name';
      nameEl.textContent = strings[action] ?? action;

      const keysWrap = document.createElement('div');
      keysWrap.className = 'vcv-kb-keys';

      for (const code of bindings[action] || []) {
        const badge = document.createElement('span');
        badge.className = 'vcv-kb-badge';

        const kbd = document.createElement('kbd');
        kbd.textContent = getKeyDisplayName(code);

        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'vcv-kb-remove';
        rmBtn.textContent = '×';
        rmBtn.addEventListener('click', () => {
          const updated = (bindings[action] || []).filter((k) => k !== code);
          this.store.setActionKeyBindings(action, updated);
        });

        badge.append(kbd, rmBtn);
        keysWrap.appendChild(badge);
      }

      if (this.editingAction === action) {
        const listening = document.createElement('span');
        listening.className = 'vcv-kb-badge is-listening';
        listening.textContent = strings.pressKey;
        keysWrap.appendChild(listening);
      } else {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'vcv-kb-add';
        addBtn.textContent = '+';
        addBtn.addEventListener('click', () => this.startKeyCapture(action));
        keysWrap.appendChild(addBtn);
      }

      const resetOne = document.createElement('button');
      resetOne.type = 'button';
      resetOne.className = 'vcv-kb-reset-one';
      resetOne.title = strings.resetToDefault;
      resetOne.textContent = '↺';
      resetOne.addEventListener('click', () => {
        this.store.setActionKeyBindings(action, DEFAULT_KEY_BINDINGS[action]);
      });

      row.append(nameEl, keysWrap, resetOne);
      list.appendChild(row);
    }

    const resetAll = document.createElement('button');
    resetAll.type = 'button';
    resetAll.className = 'vcv-reset-btn';
    resetAll.style.alignSelf = 'flex-start';
    resetAll.textContent = strings.resetToDefault;
    resetAll.addEventListener('click', () => {
      this.store.resetAllKeyBindings();
    });

    container.append(list, resetAll);
    return container;
  }

  private createToggleRow(
    labelText: string,
    checked: boolean,
    onChange: (checked: boolean) => void
  ): HTMLElement {
    const row = document.createElement('div');
    row.className = 'vcv-config-row';

    const label = document.createElement('span');
    label.className = 'vcv-config-label';
    label.textContent = labelText;

    const ctrl = document.createElement('div');
    ctrl.className = 'vcv-config-control';

    const sw = document.createElement('label');
    sw.className = 'vcv-switch';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.addEventListener('change', () => onChange(input.checked));
    const slider = document.createElement('span');
    slider.className = 'vcv-switch-slider';

    sw.append(input, slider);
    ctrl.appendChild(sw);
    row.append(label, ctrl);
    return row;
  }

  private createNumberRow(
    labelText: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onChange: (val: number) => void
  ): HTMLElement {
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

  private createRangeOrNumberRow(opts: {
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    useRange: boolean;
    onChange: (val: number) => void;
  }): HTMLElement {
    const row = document.createElement('div');
    row.className = 'vcv-config-row';

    const labelEl = document.createElement('span');
    labelEl.className = 'vcv-config-label';
    labelEl.textContent = opts.label;

    const ctrl = document.createElement('div');
    ctrl.className = 'vcv-config-control';

    const input = document.createElement('input');
    input.type = opts.useRange ? 'range' : 'number';
    input.className = opts.useRange ? 'vcv-input-range' : 'vcv-input-num';
    input.min = String(opts.min);
    input.max = String(opts.max);
    input.step = String(opts.step);
    input.value = String(opts.value);
    input.addEventListener('change', () => {
      const parsed = input.valueAsNumber;
      if (!Number.isNaN(parsed)) {
        opts.onChange(Math.min(opts.max, Math.max(opts.min, parsed)));
      }
    });

    ctrl.appendChild(input);
    row.append(labelEl, ctrl);
    return row;
  }
}
