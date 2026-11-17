import { CATEGORIES } from '../domain/constants';
import type {
  BookmarkCollection,
  RuntimeBookmark,
  StoredBookmark,
  StoredBookmarkCollection
} from '../domain/bookmark';

export const TokiDBMapper = {
  serialize: (data: BookmarkCollection): StoredBookmarkCollection => {
    const serialized: StoredBookmarkCollection = { manhwa: {}, webtoon: {}, novel: {} };

    for (const cat of CATEGORIES) {
      const catData = data[cat] || {};
      for (const workId of Object.keys(catData)) {
        const runtimeObj = catData[workId];
        if (!runtimeObj) continue;

        const extractId = (link: string | null): string | undefined => {
          if (!link) return undefined;
          if (link === '#disabled') return '#disabled';
          const segments = link.split('?')[0].split('#')[0].split('/').filter(Boolean);
          return segments.length >= 3 ? segments[segments.length - 1] : undefined;
        };

        const storedObj: Record<string, unknown> = {
          title: runtimeObj.title,
          author: runtimeObj.author || undefined,
          genres: runtimeObj.genres || undefined,
          thumb: runtimeObj.thumb || undefined,
          status: runtimeObj.status,

          firstEpId: extractId(runtimeObj.firstEpLink),
          latestEp: runtimeObj.latestEp,

          lastReadEp: runtimeObj.lastReadEp || undefined,
          lastReadEpId: runtimeObj.lastReadEpLink ? extractId(runtimeObj.lastReadEpLink) : undefined,
          nextEp: runtimeObj.nextEp || undefined,
          nextEpId: runtimeObj.nextEpLink ? extractId(runtimeObj.nextEpLink) : undefined,

          addedAt: runtimeObj.addedAt,
          lastReadAt: runtimeObj.lastReadAt || undefined,
          lastScannedAt: runtimeObj.lastScannedAt || undefined,
          latestUpdatedAt: runtimeObj.latestUpdatedAt,
          updatedAt: runtimeObj.exactUpdatedAt || runtimeObj.parsedUpdatedAt || 0,

          paidEps: runtimeObj.paidEps && runtimeObj.paidEps.length > 0 ? runtimeObj.paidEps : undefined,
          paidToFreeAt: runtimeObj.paidToFreeTransitionAt || undefined,
          isMissing: runtimeObj.isMissing || undefined,
          progAt: runtimeObj.progAt || undefined,
          catAt: runtimeObj.catAt || undefined
        };

        for (const key of Object.keys(storedObj)) {
          if (storedObj[key] === undefined) {
            delete storedObj[key];
          }
        }

        serialized[cat][workId] = storedObj as unknown as StoredBookmark;
      }
    }

    return serialized;
  },

  deserialize: (storedData: unknown): BookmarkCollection => {
    if (!storedData || typeof storedData !== 'object' || Array.isArray(storedData)) {
      return { manhwa: {}, webtoon: {}, novel: {} };
    }

    const record = storedData as Record<string, Record<string, Record<string, unknown>> | undefined>;
    const deserialized: BookmarkCollection = { manhwa: {}, webtoon: {}, novel: {} };

    for (const cat of CATEGORIES) {
      const catData = record[cat] || {};
      for (const workId of Object.keys(catData)) {
        const raw = catData[workId];
        if (!raw || typeof raw !== 'object') continue;

        if ('url' in raw || 'id' in raw) {
          const addedAt = typeof raw.addedAt === 'number' ? raw.addedAt : 0;
          const lastReadAt = typeof raw.lastReadAt === 'number' ? raw.lastReadAt : null;
          const exactUpdatedAt = typeof raw.exactUpdatedAt === 'number' ? raw.exactUpdatedAt : 0;
          const latestUpdatedAt = typeof raw.latestUpdatedAt === 'number' ? raw.latestUpdatedAt : 0;

          deserialized[cat][workId] = {
            id: typeof raw.id === 'string' && raw.id ? raw.id : workId,
            title: typeof raw.title === 'string' ? raw.title : workId,
            author: typeof raw.author === 'string' ? raw.author : '',
            genres: typeof raw.genres === 'string' ? raw.genres : '',
            url: typeof raw.url === 'string' && raw.url ? raw.url : `/${cat}/${workId}`,
            thumb: typeof raw.thumb === 'string' ? raw.thumb : '',
            status: typeof raw.status === 'string' && raw.status ? raw.status : 'ongoing',
            firstEpLink: typeof raw.firstEpLink === 'string' && raw.firstEpLink ? raw.firstEpLink : null,
            latestEp: typeof raw.latestEp === 'string' ? raw.latestEp : '',
            lastReadEp: typeof raw.lastReadEp === 'string' && raw.lastReadEp ? raw.lastReadEp : null,
            lastReadEpLink:
              typeof raw.lastReadEpLink === 'string' && raw.lastReadEpLink ? raw.lastReadEpLink : null,
            lastReadAt,
            nextEp: typeof raw.nextEp === 'string' && raw.nextEp ? raw.nextEp : null,
            nextEpLink: typeof raw.nextEpLink === 'string' && raw.nextEpLink ? raw.nextEpLink : null,
            addedAt,
            latestUpdatedAt,
            exactUpdatedAt,
            parsedUpdatedAt: typeof raw.parsedUpdatedAt === 'number' ? raw.parsedUpdatedAt : exactUpdatedAt,
            lastScannedAt: typeof raw.lastScannedAt === 'number' ? raw.lastScannedAt : null,
            paidEps: Array.isArray(raw.paidEps) ? (raw.paidEps as string[]) : [],
            paidToFreeTransitionAt:
              typeof raw.paidToFreeTransitionAt === 'number' ? raw.paidToFreeTransitionAt : 0,
            isMissing: Boolean(raw.isMissing),
            progAt: typeof raw.progAt === 'number' ? raw.progAt : lastReadAt || 0,
            catAt:
              typeof raw.catAt === 'number'
                ? raw.catAt
                : Math.max(exactUpdatedAt, latestUpdatedAt, addedAt)
          };
          continue;
        }

        const storedObj = raw as unknown as StoredBookmark;
        const getFullLink = (epId?: string): string | null => {
          if (epId === '#disabled') return '#disabled';
          return epId ? `/${cat}/${workId}/${epId}` : null;
        };

        const updatedAt = storedObj.updatedAt || 0;
        const latestUpdatedAt = storedObj.latestUpdatedAt || 0;
        const addedAt = storedObj.addedAt || 0;
        const lastReadAt = storedObj.lastReadAt || null;

        const runtimeObj: RuntimeBookmark = {
          id: workId,
          title: storedObj.title || workId,
          author: storedObj.author || '',
          genres: storedObj.genres || '',
          url: `/${cat}/${workId}`,
          thumb: storedObj.thumb || '',
          latestEp: storedObj.latestEp || '',
          firstEpLink: getFullLink(storedObj.firstEpId),
          lastReadEp: storedObj.lastReadEp || null,
          lastReadEpLink: getFullLink(storedObj.lastReadEpId),
          lastReadAt,
          nextEp: storedObj.nextEp || null,
          nextEpLink: getFullLink(storedObj.nextEpId),
          addedAt,
          latestUpdatedAt,
          exactUpdatedAt: updatedAt,
          parsedUpdatedAt: updatedAt,
          status: storedObj.status || 'ongoing',
          lastScannedAt: storedObj.lastScannedAt || null,
          paidEps: Array.isArray(storedObj.paidEps) ? storedObj.paidEps : [],
          paidToFreeTransitionAt: storedObj.paidToFreeAt || 0,
          isMissing: Boolean(storedObj.isMissing),
          progAt: storedObj.progAt ?? (lastReadAt || 0),
          catAt: storedObj.catAt ?? Math.max(updatedAt, latestUpdatedAt, addedAt)
        };

        deserialized[cat][workId] = runtimeObj;
      }
    }

    return deserialized;
  }
};
