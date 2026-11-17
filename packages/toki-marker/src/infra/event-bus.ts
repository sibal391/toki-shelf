import type { ScanMessage } from '../domain/sync';

export type NoticeType = 'default' | 'success' | 'error';

export interface NoticeEvent {
  message: string;
  type: NoticeType;
}

type NoticeListener = (event: NoticeEvent) => void;
type ScanListener = (msg: ScanMessage) => void;

const noticeListeners = new Set<NoticeListener>();
const scanListeners = new Set<ScanListener>();

const syncChannel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('toki_update_sync') : null;

if (syncChannel) {
  syncChannel.onmessage = (e: MessageEvent<ScanMessage>) => {
    if (e.data && typeof e.data === 'object' && 'type' in e.data) {
      dispatchScanEvent(e.data, false);
    }
  };
}

export function subscribeNotice(listener: NoticeListener): () => void {
  noticeListeners.add(listener);
  return () => {
    noticeListeners.delete(listener);
  };
}

export function emitNotice(message: string, type: NoticeType = 'default'): void {
  const event: NoticeEvent = { message, type };
  noticeListeners.forEach((fn) => fn(event));
}

export function subscribeScanEvent(listener: ScanListener): () => void {
  scanListeners.add(listener);
  return () => {
    scanListeners.delete(listener);
  };
}

export function dispatchScanEvent(msg: ScanMessage, broadcast: boolean = true): void {
  scanListeners.forEach((fn) => fn(msg));
  if (broadcast && syncChannel) {
    try {
      syncChannel.postMessage(msg);
    } catch {
      // ignore closed/unavailable channel errors
    }
  }
}
