import { TokiStorage } from '@/platform/storage';
import type { ScanMessage } from '../domain/sync';

export type NoticeType = 'default' | 'success' | 'error';

export interface NoticeEvent {
  message: string;
  type: NoticeType;
  action?: 'attention';
}

type NoticeListener = (event: NoticeEvent) => void;
type ScanListener = (msg: ScanMessage, remote: boolean) => void;

const noticeListeners = new Set<NoticeListener>();
const scanListeners = new Set<ScanListener>();

const syncChannel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('toki_update_sync') : null;

if (syncChannel) {
  syncChannel.onmessage = (e: MessageEvent<ScanMessage>) => {
    if (e.data?.type === 'PROGRESS' || e.data?.type === 'DONE') {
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

export function emitNotice(message: string, type: NoticeType = 'default', action?: NoticeEvent['action']): void {
  const event: NoticeEvent = { message, type, action };
  noticeListeners.forEach((fn) => fn(event));
}

export function subscribeScanEvent(listener: ScanListener): () => void {
  scanListeners.add(listener);
  return () => {
    scanListeners.delete(listener);
  };
}

export function dispatchScanEvent(msg: ScanMessage, broadcast: boolean = true): void {
  scanListeners.forEach((fn) => fn(msg, !broadcast));
  if (broadcast && syncChannel) {
    try {
      syncChannel.postMessage({ ...msg, ownerId: TokiStorage.tabId });
    } catch {
      // ignore closed/unavailable channel errors
    }
  }
}
