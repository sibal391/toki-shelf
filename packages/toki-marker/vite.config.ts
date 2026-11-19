import { defineConfig } from 'vite';
import monkey from 'vite-plugin-monkey';
import path from 'node:path';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src')
    }
  },
  build: {
    outDir: path.resolve(import.meta.dirname, '../../userscript'),
    emptyOutDir: false
  },
  plugins: [
    monkey({
      entry: 'src/index.ts',
      userscript: {
        name: {
          '': '토끼 마커',
          ko: '토끼 마커',
          en: 'Toki Marker'
        },
        version: pkg.version,
        description: {
          '': '비로그인 상태에서 뉴토끼의 북마크를 로컬스토리지 및 Gist와 연동하여 관리하는 스크립트입니다.',
          ko: '비로그인 상태에서 뉴토끼의 북마크를 로컬스토리지 및 Gist와 연동하여 관리하는 스크립트입니다.',
          en: 'Manage Newtoki bookmarks without logging in, syncing them with localStorage and GitHub Gist.'
        },
        author: 'gemini',
        license: 'MIT',
        include: [
          '*://sbxh*.com/*',
          '*://toki*.com/*',
          '*://*.newtoki*.org/*',
          '*://newtoki*.org/*',
          '*://*.manatoki*.org/*',
          '*://manatoki*.org/*'
        ],
        connect: [
          'api.github.com',
          'gist.githubusercontent.com'
        ],
        grant: [
          'GM_xmlhttpRequest',
          'GM_getValue',
          'GM_setValue',
          'GM_deleteValue',
          'GM_addValueChangeListener',
          'GM_removeValueChangeListener',
          'GM_setClipboard'
        ],
        downloadURL: 'https://update.greasyfork.org/scripts/578316/TokiMarker.user.js',
        updateURL: 'https://update.greasyfork.org/scripts/578316/TokiMarker.meta.js'
      },
      build: {
        fileName: 'toki_marker.user.js'
      }
    })
  ]
});
