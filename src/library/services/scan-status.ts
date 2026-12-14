import { TokiStorage } from '@/platform/storage';
import { SCAN_COOLDOWN_UNTIL_KEY, SCAN_ISSUE_KEY } from '../domain/storage-keys';
import type { ScanMessage, ScanMode } from '../domain/sync';

const labels = {
  access: '사이트 접근 거부',
  rate: '사이트 요청 제한',
  verification: '사이트 확인 화면',
  server: '서버 응답 오류',
  http: '작품 조회 오류',
  network: '네트워크 연결 실패',
  timeout: '응답 시간 초과',
  list: '회차 목록을 읽지 못함',
  internal: '스캔 처리 오류'
};
export type ScanCause = keyof typeof labels;
export interface ScanIssue {
  cause: ScanCause;
  status?: number;
}

// Retain one anonymous failure summary outside the library, backups and Gist.
// In particular, never persist URLs, titles, HTML, headers or exception text.
export interface ScanIncident extends ScanIssue {
  mode: ScanMode;
  at: number;
  until: number;
  requests: number;
  remaining: number;
  total: number;
}

export function describeIssue(issue: ScanIssue): string {
  return labels[issue.cause] + (issue.status ? ` (HTTP ${issue.status})` : '');
}

export function scanSummary(result: ScanMessage, remaining = 0): string {
  const {totalKeys = 0, count = 0, recovered = 0, uncollected = 0, missing = 0} = result;
  const checked = totalKeys - uncollected - missing - remaining;
  const parts: string[] = [];
  if (checked > 0) parts.push(`${checked}개 확인`);
  if (count) parts.push(`${count}개 작품에 새 회차`);
  else if (checked > 0 && !remaining) parts.push('새 회차 없음');
  if (recovered) parts.push(`주소 복구 ${recovered}개`);
  if (uncollected) parts.push(`사이트 미수집 ${uncollected}개`);
  if (missing) parts.push(`작품을 찾지 못함 ${missing}개`);
  if (remaining) parts.push(`미확인 ${remaining}개`);
  return parts.join(' · ') || '확인할 작품이 없어요.';
}

export function saveScanIncident(incident: ScanIncident): void {
  TokiStorage.setItem(SCAN_ISSUE_KEY, JSON.stringify(incident));
}

function lastIncident(): ScanIncident | null {
  try {
    const item: ScanIncident | null = JSON.parse(TokiStorage.getItem(SCAN_ISSUE_KEY) || 'null');
    if (!item || !Object.hasOwn(labels,item.cause) || !['auto','smart','force'].includes(item.mode) ||
        ![item.at,item.until,item.requests,item.remaining,item.total,item.status ?? 0].every(Number.isFinite)) return null;
    return item;
  } catch { return null; }
}

export function scanDeadline(): number {
  const value = Number(TokiStorage.getItem(SCAN_COOLDOWN_UNTIL_KEY));
  return Number.isSafeInteger(value) && value > Date.now() ? value : 0;
}

export function scanWait() {
  const until = scanDeadline();
  if (!until) return null;
  const item = lastIncident();
  const reason = item?.until === until ? describeIssue(item) : '이전 스캔 대기 (원인 기록 없음)';
  const seconds = Math.max(1,Math.ceil((until-Date.now())/1000));
  const min = Math.floor(seconds/60);
  const sec = seconds%60;
  const left = [min && min+'분', sec && sec+'초'].filter(Boolean).join(' ');
  return {label:`대기 ${min}:${String(sec).padStart(2,'0')}`, message:`${reason} · ${left} 후 다시 확인할 수 있어요.`};
}

export function scanDiagnostics(): string {
  const item = lastIncident();
  const lines = ['토끼책장 · 스캔 진단',scanWait()?.message ?? '현재 스캔 대기 없음'];
  if (!item) return [...lines, '저장된 오류 기록 없음'].join('\n');
  const mode = {auto:'자동',smart:'일반',force:'전체'}[item.mode];
  lines.push(`마지막 오류 · ${new Date(item.at).toLocaleString('ko-KR')} · ${mode} 스캔`,
    describeIssue(item), `요청 ${item.requests}회 · 대상 ${item.total}개 중 미확인 ${item.remaining}개`);
  return lines.join('\n');
}
