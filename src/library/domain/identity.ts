// Work keys are stored as one URL segment. Decode once, then check the alphabet
// before re-encoding so escaped delimiters and second-level escapes are invalid.
const reserved = new Set([
  'updates', 'end', 'popular', 'all', 'latest', 'ranking', 'new', 'ing',
  'completed', 'adult', 'bl', 'rank', 'list', 'search', 'genre'
]);

export function canonicalWorkId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let slug: string;
  try { slug = decodeURIComponent(value); } catch { return null; }
  if (!/^[a-zA-Z0-9\p{Script=Hangul}][a-zA-Z0-9_\p{Script=Hangul}-]*$/u.test(slug) ||
      slug in Object.prototype || reserved.has(slug.toLowerCase())) return null;
  return encodeURIComponent(slug);
}

export function validEpisodeId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(value) && !(value in Object.prototype);
}
