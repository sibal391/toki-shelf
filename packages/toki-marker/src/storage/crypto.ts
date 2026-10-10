// Base64 obfuscation for token fallback safety

export const TokiCrypt = {
  encrypt: (text: string): string => {
    if (!text) return '';
    try {
      return btoa(text);
    } catch {
      return '';
    }
  },

  decrypt: (encoded: string | null | undefined): string => {
    if (!encoded) return '';
    try {
      const decoded = atob(encoded);
      if (/[^\x20-\x7E]/.test(decoded)) return '';
      return decoded;
    } catch {
      return '';
    }
  }
};
