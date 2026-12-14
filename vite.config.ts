import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import monkey from 'vite-plugin-monkey';
import pkg from './package.json' with { type: 'json' };
import { sitePattern } from './src/site/hosts.ts';

export default defineConfig(({ mode }) => ({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2024', outDir: 'userscript', emptyOutDir: false },
  test: {
    environment: 'happy-dom',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}']
  },
  plugins: mode === 'test' ? [] : [monkey({
    entry: 'src/main.ts',
    userscript: {
      name: { '': '토끼책장', en: 'Toki Shelf' },
      namespace: 'toki-shelf',
      version: pkg.version,
      description: {
        '': '만화·웹툰 리더와 소설·애니 서재. 새 회차를 확인하고 읽던 쪽과 재생 위치를 이어 보세요.',
        en: 'Violentmonkey comic/webtoon reader and unified shelf for manga, webtoon, novel, and anime with Gist sync.'
      },
      author: 'gemini',
      license: 'MIT',
      include: [sitePattern.toString()],
      noframes: true,
      'run-at': 'document-start',
      'inject-into': 'content',
      connect: ['api.github.com', 'gist.githubusercontent.com'],
      grant: [
        'GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_addValueChangeListener',
        'GM_removeValueChangeListener', 'GM_xmlhttpRequest', 'GM_setClipboard', 'GM_registerMenuCommand'
      ]
    },
    build: { fileName: 'toki-shelf.user.js', autoGrant: false }
  })]
}));
