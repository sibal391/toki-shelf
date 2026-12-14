import type { DownloadProgressEvent } from '@/reader/domain/types';
import { restricted } from '@/platform/network';
import {
  buildStoreZip,
  guessMediaExtension,
  sanitizeArchiveFilename,
  type ZipEntry
} from '@/reader/infra/zip-builder';

const MAX_DOWNLOAD_RETRIES = 3;
const DOWNLOAD_CONCURRENCY = 4;

async function fetchSingleBlob(url: string, signal: AbortSignal): Promise<Blob> {
  if (restricted()) throw new Error('보안 모드에서 저장을 중지했습니다.');
  const res = await fetch(url, { signal, credentials: 'omit' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const blob = await res.blob();
  if (!blob.size || /^(text\/|application\/json)/i.test(blob.type)) throw new Error('이미지 응답을 확인할 수 없습니다.');
  return blob;
}

async function fetchPageWithRetry(
  url: string,
  signal: AbortSignal
): Promise<Uint8Array | null> {
  for (let attempt = 0; attempt < MAX_DOWNLOAD_RETRIES; attempt++) {
    if (signal.aborted) {
      throw new DOMException('Download aborted', 'AbortError');
    }
    try {
      const blob = await fetchSingleBlob(url, signal);
      return new Uint8Array(await blob.arrayBuffer());
    } catch {
      if (signal.aborted) {
        throw new DOMException('Download aborted', 'AbortError');
      }
      if (restricted()) break;
    }
  }
  return null;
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

          const bytes = await fetchPageWithRetry(url, aborter.signal);
          settled++;
          if (bytes) {
            const ext = guessMediaExtension(bytes, url);
            const filename = `${String(idx + 1).padStart(padDigits, '0')}${ext}`;
            results[idx] = { name: filename, data: bytes };
          } else {
            rejected++;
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

      if (rejected > 0) {
        emit('error');
        return false;
      }
      const zipBytes = buildStoreZip(results);

      const blob = new Blob([zipBytes], { type: 'application/zip' });
      const archiveName = `${sanitizeArchiveFilename(document.title)}.zip`;
      await triggerBrowserSave(blob, archiveName);
      emit('complete');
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
