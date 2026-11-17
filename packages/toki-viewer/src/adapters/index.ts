import type { SiteAdapter } from '@/domain/types';
import { legacyAdapter } from './legacy-adapter';
import { modernAdapter } from './modern-adapter';

const SITE_ADAPTERS: SiteAdapter[] = [legacyAdapter, modernAdapter];

export function resolveSiteAdapter(doc: Document = document): SiteAdapter {
  for (const adapter of SITE_ADAPTERS) {
    if (adapter.isMatch(doc)) {
      return adapter;
    }
  }
  return modernAdapter;
}

export { legacyAdapter, modernAdapter };
export * from './url-guard';
