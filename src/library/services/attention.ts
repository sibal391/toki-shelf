import { TokiStorage } from '@/platform/storage';
import { SCAN_ATTENTION_KEY } from '../domain/storage-keys';
import { CATEGORIES, type Category } from '../domain/constants';
import type { BookmarkCollection, RuntimeBookmark } from '../domain/bookmark';

export type IssueKind = 'uncollected' | 'failed' | 'missing';
export type AttentionItem = { category: Category; workId: string; addedAt: number; title: string; kind: IssueKind };
type Observations = Record<string, { addedAt: number; kind: Exclude<IssueKind,'missing'> }>;

// These observations belong to this installation. Missing addresses already
// have a durable flag in the catalog, so they need no duplicate entry here.
export function readAttention(): Observations {
  const raw = TokiStorage.getItem<Observations>(SCAN_ATTENTION_KEY);
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? {...raw} : {};
}

export function issueKind(item: RuntimeBookmark, records: Observations): IssueKind | undefined {
  if (item.isMissing) return 'missing';
  const record = records[item.url];
  if (record?.addedAt === item.addedAt && (record.kind === 'failed' || record.kind === 'uncollected')) return record.kind;
  return undefined;
}

export function attentionList(marks: BookmarkCollection, records = readAttention()): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const category of CATEGORIES) for (const item of Object.values(marks[category])) {
    const kind = issueKind(item,records);
    if (kind) items.push({category,workId:item.id,addedAt:item.addedAt,title:item.title,kind});
  }
  return items;
}

export function updateAttention(marks: BookmarkCollection, changes: Map<RuntimeBookmark, 'failed' | 'uncollected' | null>) {
  const records = readAttention();
  const next: Observations = {};
  const live = new Map<string,number>();
  for (const category of CATEGORIES) for (const item of Object.values(marks[category])) {
    if (item.isMissing) continue;
    live.set(item.url,item.addedAt);
    const record = records[item.url];
    if (record?.addedAt === item.addedAt) next[item.url] = record;
  }
  for (const [item,kind] of changes) {
    if (live.get(item.url) !== item.addedAt) continue;
    if (kind) next[item.url] = {addedAt:item.addedAt,kind};
    else delete next[item.url];
  }
  if (JSON.stringify(next) !== JSON.stringify(records)) TokiStorage.setItem(SCAN_ATTENTION_KEY,next);
}
