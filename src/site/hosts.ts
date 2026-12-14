// Current numbered Newtoki hosts. Use the same allowlist for install and link normalization.
export const sitePattern = /^https:\/\/(?:www\.)?toki[0-9]+\.com\//;

export function relativeSiteLink(value: string, currentHostname: string): string {
  if (!/^https?:\/\//.test(value)) return value;
  const url = URL.parse(value);
  if (!url || (url.hostname !== currentHostname && !sitePattern.test(url.href))) return value;
  return url.pathname + url.search + url.hash;
}
