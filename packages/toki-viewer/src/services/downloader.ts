import type { DownloadProgressEvent } from '@/domain/types';
import { GmBridge } from '@/infra/gm-bridge';
import {
  buildStoreZip,
  guessMediaExtension,
  sanitizeArchiveFilename,
  type ZipEntry
} from '@/infra/zip-builder';

const MAX_DOWNLOAD_RETRIES = 3;
const DOWNLOAD_CONCURRENCY = 4;

async function fetchSingleBlob(url: string, signal: AbortSignal): Promise<Blob> {
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.blob();
  } catch (err) {
    if (signal.aborted) throw err;
    if (GmBridge.isCrossOriginFetchAvailable()) {
      return await GmBridge.fetchBlobIgnoringCors(url, signal);
    }
    throw err;
  }
}

async function fetchPageWithRetry(
  url: string,
  signal: AbortSignal
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; errorLog: string }> {
  const errors: string[] = [];
  for (let attempt = 0; attempt < MAX_DOWNLOAD_RETRIES; attempt++) {
    if (signal.aborted) {
      throw new DOMException('Download aborted', 'AbortError');
    }
    try {
      const targetUrl =
        attempt === 0 ? url : `${url}${url.includes('?') ? '&' : '?'}_dl_retry=${attempt}`;
      const blob = await fetchSingleBlob(targetUrl, signal);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return { ok: true, bytes };
    } catch (err) {
      if (signal.aborted) {
        throw new DOMException('Download aborted', 'AbortError');
      }
      errors.push(String(err));
    }
  }
  return { ok: false, errorLog: errors.join('\n\n') };
}

export class ChapterDownloader {
  private activeAborter: AbortController | null = null;

  cancel(): void {
    this.activeAborter?.abort();
    this.activeAborter = null;
  }

  async downloadAndSave(
    urls: string[],
    onProgress?: (event: DownloadProgressEvent) => void
  ): Promise<boolean> {
    if (urls.length === 0) return false;

    this.activeAborter?.abort();
    const aborter = new AbortController();
    this.activeAborter = aborter;

    const total = urls.length;
    const padDigits = Math.max(2, Math.floor(Math.log10(total)) + 1);
    let started = 0;
    let settled = 0;
    let rejected = 0;

    const emit = (status: DownloadProgressEvent['status']) => {
      onProgress?.({ total, started, settled, rejected, status });
    };

    const confirmUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('beforeunload', confirmUnload);
    try {
      emit('ongoing');

      const results = new Array<ZipEntry>(total);
      let nextIdx = 0;

      const worker = async () => {
        while (nextIdx < total) {
          if (aborter.signal.aborted) return;
          const idx = nextIdx++;
          const url = urls[idx];
          started++;
          emit('ongoing');

          const outcome = await fetchPageWithRetry(url, aborter.signal);
          settled++;
          if (outcome.ok) {
            const ext = guessMediaExtension(outcome.bytes, url);
            const filename = `${String(idx + 1).padStart(padDigits, '0')}${ext}`;
            results[idx] = { name: filename, data: outcome.bytes };
          } else {
            rejected++;
            const errBytes = new TextEncoder().encode(outcome.errorLog);
            const filename = `${String(idx + 1).padStart(padDigits, '0')}_error.txt`;
            results[idx] = { name: filename, data: errBytes };
          }
          emit('ongoing');
        }
      };

      const workers: Promise<void>[] = [];
      for (let i = 0; i < Math.min(DOWNLOAD_CONCURRENCY, total); i++) {
        workers.push(worker());
      }
      await Promise.all(workers);

      if (aborter.signal.aborted) {
        emit('cancelled');
        return false;
      }

      const zipBytes = buildStoreZip(results);
      emit('complete');

      const blob = new Blob([zipBytes], { type: 'application/zip' });
      const archiveName = `${sanitizeArchiveFilename(document.title)}.zip`;
      await triggerBrowserSave(blob, archiveName);
      return true;
    } catch (err) {
      if (aborter.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        emit('cancelled');
        return false;
      }
      console.error('[TokiViewer] Download failed:', err);
      emit('error');
      return false;
    } finally {
      window.removeEventListener('beforeunload', confirmUnload);
      if (this.activeAborter === aborter) {
        this.activeAborter = null;
      }
    }
  }
}

async function triggerBrowserSave(blob: Blob, filename: string): Promise<void> {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 40000);
}
