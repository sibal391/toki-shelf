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
          '': '토끼 뷰어',
          ko: '토끼 뷰어',
          en: 'Toki Viewer'
        },
        version: pkg.version,
        description: {
          '': 'PC와 모바일 환경에 자동 최적화되는 뉴토끼·마나토끼 통합 만화·웹툰 뷰어 (단축키 i / 상단 📖 버튼)',
          ko: 'PC와 모바일 환경에 자동 최적화되는 뉴토끼·마나토끼 통합 만화·웹툰 뷰어 (단축키 i / 상단 📖 버튼)',
          en: 'Unified PC & Mobile comic/webtoon reader for Newtoki & Manatoki (press i or tap 📖)'
        },
        author: 'nanikit & sena',
        license: 'MIT',
        include: [
          '*://sbxh*.com/*',
          '*://*.sbxh*.com/*',
          '*://toki*.com/*',
          '*://*.toki*.com/*',
          '*://*.newtoki*.org/*',
          '*://newtoki*.org/*',
          '*://*.manatoki*.org/*',
          '*://manatoki*.org/*'
        ],
        connect: '*',
        grant: [
          'GM_getValue',
          'GM_setValue',
          'GM_deleteValue',
          'GM_addValueChangeListener',
          'GM_removeValueChangeListener',
          'GM_xmlhttpRequest',
          'unsafeWindow'
        ]
      },
      build: {
        fileName: 'toki_viewer.user.js'
      }
    })
  ]
});
