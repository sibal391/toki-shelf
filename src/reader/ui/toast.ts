import { getTranslation } from '@/reader/domain/i18n';
import type { DownloadProgressEvent } from '@/reader/domain/types';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export class ViewerToastManager {
  private readonly stackEl: HTMLElement;
  private message?: HTMLButtonElement;
  private timer?: ReturnType<typeof setTimeout>;
  private downloadToastEl: HTMLElement | null = null;
  private downloadFillEl: HTMLElement | null = null;
  private downloadLabelEl: HTMLElement | null = null;

  constructor(parent: HTMLElement) {
    this.stackEl = document.createElement('div');
    this.stackEl.className = 'vcv-toast-stack';
    this.stackEl.setAttribute('aria-live','polite');
    parent.appendChild(this.stackEl);
  }

  show(message: string, tone: ToastTone = 'info', durationMs = 900): void {
    clearTimeout(this.timer);
    this.message?.remove();
    const el = document.createElement('button');
    this.message = el;
    el.type = 'button';
    el.className = 'vcv-toast is-' + tone;
    el.textContent = message;
    el.title = '알림 닫기';
    el.onclick = () => el.remove();
    this.stackEl.appendChild(el);
    this.timer = setTimeout(() => el.remove(), durationMs);
  }

  updateDownloadProgress(event: DownloadProgressEvent, onCancel: () => void): void {
    const strings = getTranslation();

    if (event.status === 'cancelled') {
      this.clearDownloadToast();
      return;
    }

    if (event.status === 'error') {
      this.clearDownloadToast();
      this.show(event.rejected ? `이미지 ${event.rejected}장을 받지 못해 ZIP을 저장하지 않았어요.`
        : strings.errorOccurredWhileDownloading, 'error', 3200);
      return;
    }

    if (event.status === 'complete') {
      this.clearDownloadToast();
      this.show(strings.downloadComplete, 'success', 1500);
      return;
    }

    if (!this.downloadToastEl) {
      const toast = document.createElement('div');
      toast.className = 'vcv-toast is-info';

      const row = document.createElement('div');
      row.className = 'vcv-toast-row';

      const label = document.createElement('span');
      label.textContent = strings.downloading;

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'vcv-toast-cancel';
      cancelBtn.textContent = strings.cancel;
      cancelBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        onCancel();
      });

      const hide = document.createElement('button');
      hide.type = 'button';
      hide.className = 'vcv-toast-cancel';
      hide.textContent = '×';
      hide.title = '진행 알림만 숨기기';
      hide.setAttribute('aria-label', hide.title);
      hide.onclick = () => { toast.hidden = true; };
      row.append(label, cancelBtn, hide);

      const track = document.createElement('div');
      track.className = 'vcv-progress-track';
      const fill = document.createElement('div');
      fill.className = 'vcv-progress-fill';
      track.appendChild(fill);

      toast.append(row, track);
      this.stackEl.appendChild(toast);

      this.downloadToastEl = toast;
      this.downloadFillEl = fill;
      this.downloadLabelEl = label;
    }

    const progressRatio =
      event.total > 0 ? (event.started / event.total) * 0.1 + (event.settled / event.total) * 0.9 : 0;
    const pct = Math.min(99, Math.max(2, Math.round(progressRatio * 100)));

    if (this.downloadFillEl) {
      this.downloadFillEl.style.width = `${pct}%`;
    }
    if (this.downloadLabelEl) {
      this.downloadLabelEl.textContent = `${strings.downloading} (${event.settled}/${event.total})`;
    }
    if (this.downloadToastEl && event.rejected > 0) {
      this.downloadToastEl.className = 'vcv-toast is-warning';
    }
  }

  revealDownload(): boolean {
    if (!this.downloadToastEl) return false;
    this.downloadToastEl.hidden = false;
    return true;
  }

  reset(): void {
    clearTimeout(this.timer);
    this.message?.remove();
    this.clearDownloadToast();
  }

  private clearDownloadToast(): void {
    this.downloadToastEl?.remove();
    this.downloadToastEl = null;
    this.downloadFillEl = null;
    this.downloadLabelEl = null;
  }
}
