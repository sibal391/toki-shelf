import { canonicalWorkId, validEpisodeId } from '../domain/identity';
import { CATEGORIES } from '../domain/constants';
import type {
  BookmarkCollection,
  RuntimeBookmark,
  StoredBookmark,
  StoredBookmarkCollection
} from '../domain/bookmark';

function validateRecord(cat: string, raw: Record<string, unknown>) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
      typeof raw.title !== 'string' || !raw.title.trim() || 'url' in raw || 'id' in raw) {
    throw new Error('올바르지 않은 작품 정보입니다.');
  }
  for (const field of ['author','genres','status','thumb','latestEp','lastReadEp','nextEp']) {
    if (raw[field] != null && typeof raw[field] !== 'string') throw new Error('잘못된 문자열 필드 ' + field);
  }
  for (const field of ['lastReadEpId','nextEpId','firstEpId']) {
    const value = raw[field];
    if (value != null && value !== '#disabled' && !validEpisodeId(value)) throw new Error('잘못된 회차 ID');
  }
  for (const field of ['addedAt','updatedAt','latestUpdatedAt','lastReadAt','lastScannedAt','progAt','catAt','paidToFreeAt']) {
    const value = raw[field];
    if (value != null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) {
      throw new Error('잘못된 시각 필드 ' + field);
    }
  }
  if (raw.paidEps != null && (!Array.isArray(raw.paidEps) || raw.paidEps.some(ep => typeof ep !== 'string'))) {
    throw new Error('잘못된 공개 예정 회차 정보입니다.');
  }

  if (raw.playback !== undefined) {
    const p = raw.playback as Record<string, unknown> | null;
    if (cat !== 'anime' || !p || typeof p !== 'object' || !validEpisodeId(p.episodeId) ||
        p.episodeId !== raw.lastReadEpId || typeof p.completed !== 'boolean' ||
        typeof p.seconds !== 'number' || !Number.isFinite(p.seconds) || p.seconds < 0 ||
        (p.duration !== null && (typeof p.duration !== 'number' || !Number.isFinite(p.duration) ||
          p.duration <= 0 || p.seconds > p.duration))) throw new Error('잘못된 애니 재생 기록입니다.');
  }
}

export const TokiDBMapper = {
  serialize: (data: BookmarkCollection): StoredBookmarkCollection => {
    const serialized: StoredBookmarkCollection = { manhwa: {}, webtoon: {}, novel: {}, anime: {} };

    for (const cat of CATEGORIES) {
      const catData = data[cat] || {};
      for (const workId of Object.keys(catData)) {
        const runtimeObj = catData[workId];
        if (!runtimeObj || workId !== canonicalWorkId(workId) || runtimeObj.id !== workId ||
            runtimeObj.url !== `/${cat}/${workId}`) throw new Error('잘못된 작품 주소입니다.');

        const extractId = (link: string | null): string | undefined => {
          if (!link) return undefined;
          if (link === '#disabled') return '#disabled';
          const [, category, key, episode, extra] = link.split(/[?#]/,1)[0].replace(/\/$/, '').split('/');
          if (!link.startsWith('/') || extra !== undefined || category !== cat ||
              canonicalWorkId(key) !== workId || !validEpisodeId(episode)) {
            throw new Error('작품과 회차 주소가 일치하지 않습니다.');
          }
          return episode;
        };

        const storedObj: Record<string, unknown> = {
          title: runtimeObj.title,
          playback: cat === 'anime' ? runtimeObj.playback : undefined,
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

        validateRecord(cat,storedObj);
        serialized[cat][workId] = storedObj as unknown as StoredBookmark;
      }
    }

    return serialized;
  },

  deserialize: (storedData: unknown, legacy = false): BookmarkCollection => {
    if (!storedData || typeof storedData !== 'object' || Array.isArray(storedData)) {
      throw new Error('올바르지 않은 서재 데이터입니다.');
    }

    const record = storedData as Record<string, Record<string, Record<string, unknown>> | undefined>;
    const deserialized: BookmarkCollection = { manhwa: {}, webtoon: {}, novel: {}, anime: {} };

    for (const cat of CATEGORIES) {
      if (cat === 'anime' && legacy && record[cat] === undefined) continue;
      const catData = record[cat];
      if (!catData || typeof catData !== 'object' || Array.isArray(catData)) throw new Error('잘못된 서재 분류입니다.');
      for (const [key,raw] of Object.entries(catData)) {
        const workId = canonicalWorkId(key);
        if (!workId) throw new Error('잘못된 작품 ID입니다.');
        if (Object.hasOwn(deserialized[cat],workId)) throw new Error('같은 작품을 가리키는 주소가 중복됩니다.');
        validateRecord(cat,raw);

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
          playback: storedObj.playback && {
            episodeId: storedObj.playback.episodeId, seconds: storedObj.playback.seconds,
            duration: storedObj.playback.duration, completed: storedObj.playback.completed
          },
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
