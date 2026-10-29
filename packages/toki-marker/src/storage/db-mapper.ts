import { CATEGORIES } from '../config/constants';
import type { BookmarkCollection, StoredBookmarkCollection, RuntimeBookmark, StoredBookmark } from '../types/bookmark';

export const TokiDBMapper = {
  serialize: (data: BookmarkCollection): StoredBookmarkCollection => {
    const serialized: StoredBookmarkCollection = { manhwa: {}, webtoon: {}, novel: {} };

    for (const cat of CATEGORIES) {
      const catData = data[cat] || {};
      for (const workId in catData) {
        const runtimeObj = catData[workId];
        if (!runtimeObj) continue;

        const extractId = (link: string | null): string | undefined => {
          if (!link) return undefined;
          if (link === '#disabled') return '#disabled';
          const segments = link.split('?')[0].split('#')[0].split('/').filter(Boolean);
          return segments.length >= 3 ? segments[segments.length - 1] : undefined;
        };

        const storedObj: Record<string, any> = {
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
          isMissing: runtimeObj.isMissing || undefined
        };

        Object.keys(storedObj).forEach((key) => storedObj[key] === undefined && delete storedObj[key]);

        serialized[cat][workId] = storedObj as StoredBookmark;
      }
    }
    return serialized;
  },

  deserialize: (storedData: any): BookmarkCollection => {
    if (!storedData || typeof storedData !== 'object') {
      return { manhwa: {}, webtoon: {}, novel: {} };
    }

    const deserialized: BookmarkCollection = { manhwa: {}, webtoon: {}, novel: {} };

    for (const cat of CATEGORIES) {
      const catData = storedData[cat] || {};
      for (const workId in catData) {
        const storedObj = catData[workId];
        if (!storedObj) continue;

        if ('url' in storedObj || 'id' in storedObj) {
          deserialized[cat][workId] = storedObj;
          continue;
        }

        const getFullLink = (epId?: string): string | null => {
          if (epId === '#disabled') return '#disabled';
          return epId ? `/${cat}/${workId}/${epId}` : null;
        };

        const runtimeObj: RuntimeBookmark = {
          id: workId,
          title: storedObj.title,
          author: storedObj.author || '',
          genres: storedObj.genres || '',
          url: `/${cat}/${workId}`,
          thumb: storedObj.thumb || '',
          latestEp: storedObj.latestEp,
          firstEpLink: getFullLink(storedObj.firstEpId),
          lastReadEp: storedObj.lastReadEp || null,
          lastReadEpLink: getFullLink(storedObj.lastReadEpId),
          lastReadAt: storedObj.lastReadAt || null,
          nextEp: storedObj.nextEp || null,
          nextEpLink: getFullLink(storedObj.nextEpId),
          addedAt: storedObj.addedAt,
          latestUpdatedAt: storedObj.latestUpdatedAt,
          exactUpdatedAt: storedObj.updatedAt || 0,
          parsedUpdatedAt: storedObj.updatedAt || 0,
          status: storedObj.status,
          lastScannedAt: storedObj.lastScannedAt || null,
          paidEps: storedObj.paidEps || [],
          paidToFreeTransitionAt: storedObj.paidToFreeAt || 0,
          isMissing: storedObj.isMissing || false
        };

        deserialized[cat][workId] = runtimeObj;
      }
    }
    return deserialized;
  }
};
