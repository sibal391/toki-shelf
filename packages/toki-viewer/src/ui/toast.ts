import { getTranslation } from '@/domain/i18n';
import type { DownloadProgressEvent } from '@/domain/types';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export class ViewerToastManager {
  private readonly stackEl: HTMLElement;
  private downloadToastEl: HTMLElement | null = null;
  private downloadFillEl: HTMLElement | null = null;
  private downloadLabelEl: HTMLElement | null = null;

  constructor(parent: HTMLElement) {
    this.stackEl = document.createElement('div');
    this.stackEl.className = 'vcv-toast-stack';
    parent.appendChild(this.stackEl);
  }

  show(message: string, tone: ToastTone = 'info', durationMs = 900): void {
    const el = document.createElement('div');
    el.className = `vcv-toast is-${tone}`;
    el.textContent = message;
    this.stackEl.appendChild(el);

    setTimeout(() => {
      el.remove();
    }, durationMs);
  }

  updateDownloadProgress(event: DownloadProgressEvent, onCancel: () => void): void {
    const strings = getTranslation();

    if (event.status === 'cancelled') {
      this.clearDownloadToast();
      return;
    }

    if (event.status === 'error') {
      this.clearDownloadToast();
      this.show(strings.errorOccurredWhileDownloading, 'error', 2600);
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

      row.append(label, cancelBtn);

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

  private clearDownloadToast(): void {
    this.downloadToastEl?.remove();
    this.downloadToastEl = null;
    this.downloadFillEl = null;
    this.downloadLabelEl = null;
  }
}
