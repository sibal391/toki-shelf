import { SECURITY_MODE_KEY } from '@/library/domain/storage-keys';
import { TokiStorage } from './storage';

export const restricted = () => TokiStorage.getItem(SECURITY_MODE_KEY) === 'true';

export function siteRequest(path: string, init?: RequestInit): Promise<Response> {
  const url = new URL(path, location.origin);
  if (restricted()) throw new Error('보안 모드에서는 추가 요청이 중지됩니다.');
  if (url.origin !== location.origin) throw new Error('다른 사이트로 요청할 수 없습니다.');
  return fetch(url.pathname + url.search, { ...init, mode: 'same-origin', redirect: 'error' });
}
