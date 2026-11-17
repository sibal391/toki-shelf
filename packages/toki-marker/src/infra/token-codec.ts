// Base64 storage codec and display masking for GitHub Personal Access Tokens.
// Actual boundary protection comes from GM_* sandbox isolation (zero unsafeWindow exposure).

export const TokenCodec = {
  encode: (token: string): string => {
    if (!token) return '';
    try {
      return btoa(token);
    } catch {
      return '';
    }
  },

  decode: (encoded: string | null | undefined): string => {
    if (!encoded) return '';
    try {
      const decoded = atob(encoded);
      if (/[^\x20-\x7E]/.test(decoded)) return '';
      return decoded;
    } catch {
      return '';
    }
  },

  mask: (token: string | null | undefined): string => {
    if (!token) return '';
    if (token.length <= 8) return '••••••••';
    return `${token.slice(0, 4)}${'•'.repeat(Math.min(16, token.length - 8))}${token.slice(-4)}`;
  }
};
