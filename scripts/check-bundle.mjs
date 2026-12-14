import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { Window } from 'happy-dom';
import assert from 'node:assert/strict';

const dir = new URL('../userscript/', import.meta.url);
const file = 'toki-shelf.user.js';
const dest = new URL(file,dir);
const publish = process.argv.includes('--build');
const compare = process.argv.includes('--compare');
const pkg = JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
mkdirSync(dir,{recursive:true});
assert.deepEqual(readdirSync(dir).filter(f => f.endsWith('.user.js') && f !== file), []);
async function compile() {
  const {build} = await import('vite');
  const result = await build({build:{write:false}});
  const files = [result].flat().flatMap(r=>r.output);
  assert.deepEqual(files.map(f=>[f.fileName,f.type]),[[file,'chunk']]);
  return files[0].code;
}
const source = publish ? await compile() : readFileSync(dest,'utf8');
if (compare) assert.equal(source === await compile(),true,'Source and installed file differ');
const script = new Script(source, { filename: file });
assert(source.startsWith('// ==UserScript=='));
const [header, body] = source.split('// ==/UserScript==');
assert(body?.length > 0);
assert.equal(header.match(/@version\s+(\S+)/)?.[1],pkg.version);
assert.equal(header.match(/@namespace\s+(\S+)/)?.[1],pkg.name);
assert.doesNotMatch(body, /@vite\/client|localhost:\d+|127\.0\.0\.1:\d+|sourceMappingURL/);
assert.match(header, /@inject-into\s+content\b/);
assert.match(header, /@run-at\s+document-start\b/);
assert.match(header, /@noframes\b/);
assert.doesNotMatch(header, /@(require|resource|match|downloadURL|updateURL)\b/);
assert.deepEqual([...header.matchAll(/@connect\s+(\S+)/g)].map(m => m[1]).sort(),
  ['api.github.com', 'gist.githubusercontent.com']);
const includes = [...header.matchAll(/@include\s+(\S+)/g)];
assert.equal(includes.length, 1);
const filter = new RegExp(includes[0][1].slice(1, -1));
for (const host of ['toki39.com', 'www.toki123.com']) assert(filter.test('https://' + host + '/favorites'));
for (const host of ['manatoki39.org', 'tokio.com', 'toki39.com.invalid', 'not-toki39.com']) {
  assert(!filter.test('https://' + host + '/'));
}
assert.doesNotMatch(source, /unsafeWindow|__reactFiber|toki:viewer-navigate|localStorage\./);
const granted = new Set([...header.matchAll(/@grant\s+(\S+)/g)].map(m => m[1]));
for (const api of new Set(body.match(/\bGM_[a-zA-Z]+\b/g))) assert(granted.has(api), api);
console.log('Verified Toki Shelf metadata and IIFE ·', Buffer.byteLength(source), 'bytes');

// Smoke-test the actual shipped IIFE, with a fresh GM namespace and inert local markup.
const window = new Window({url:'https://toki39.com/webtoon/work-1', settings:{
  disableJavaScriptEvaluation:true, disableJavaScriptFileLoading:true, disableCSSFileLoading:true
}});
const { document } = window;
const values = new Map();
const commands = new Map();
const network = [];
Object.assign(window, {
  GM_getValue: (key, fallback) => values.get(key) ?? fallback,
  GM_setValue: (key, value) => values.set(key, value),
  GM_deleteValue: key => values.delete(key),
  GM_addValueChangeListener: () => 1,
  GM_removeValueChangeListener: () => {},
  GM_registerMenuCommand: (key, fn) => commands.set(key, fn),
  GM_xmlhttpRequest: () => network.push('GM'),
  fetch: () => network.push('fetch')
});
const frame = () => new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
try {
  document.body.innerHTML = `<h1 class="hero-v2-title">테스트 정원</h1>
    <div class="hero-v2-actions"><a href="/webtoon/work-1/first" class="cta-ghost">첫화</a></div>
    <main><a class="ep-row-v2-link" href="/webtoon/work-1/first"><strong>1화</strong></a></main>`;
  script.runInContext(window, { timeout: 3000 });
  await frame();
  assert.equal(commands.size, 5);
  assert(commands.has('토끼책장 스캔 진단'));
  const button = document.querySelector('.ts-mark');
  assert(button, 'Book action did not mount');
  button.click();
  await frame();
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  const overlay = () => document.getElementById('toki-overlay-host')?.shadowRoot;
  document.getElementById('toki-overlay-host').remove();
  await frame();
  button.click();
  await frame();
  assert(overlay()?.querySelector('dialog[open]'), 'Confirmation must survive host hydration');
  overlay().querySelector('.toki-modal-btn.cancel').click();
  await frame();
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  window.history.pushState(null, '', '/favorites');
  document.body.querySelector('main').outerHTML = '<main class="container"></main>';
  await frame();
  const shelf = document.querySelector('#my-local-bookmarks')?.shadowRoot;
  assert.equal(shelf?.querySelector('h1')?.textContent, '토끼책장');
  shelf.querySelectorAll('[role=tab]')[1].click();
  await frame();
  assert(shelf.querySelector('.toki-card')?.textContent.includes('테스트 정원'));
  window.history.pushState(null, '', '/webtoon/work-1/first');
  document.body.innerHTML = '<div class="vw-root"><div class="vw-top-actions"></div><main class="vw-main"><div class="viewer-loading"></div></main></div>';
  await frame();
  document.querySelector('.ts-open').click();
  const reader = document.querySelector('#toki-viewer-shadow-host');
  reader.remove();
  document.querySelector('.vw-main').innerHTML = '<div class="vw-imgs"><img alt="page 1" src="https://cdn.test/1"><span aria-hidden="true"></span><div data-page="2"></div></div>';
  await frame();
  assert(reader.isConnected, 'detached reader must recover after hydration');
  const view = reader.shadowRoot;
  const first = view.querySelector('img');
  assert.equal(first.src, 'https://cdn.test/1');
  assert.equal(view.querySelectorAll('.vcv-page').length, 2);
  document.querySelector('[data-page]').innerHTML = '<img src="https://cdn.test/2">';
  await frame();
  assert.equal(view.querySelector('img'),first);
  assert.equal(view.querySelectorAll('img')[1].src,'https://cdn.test/2');
  window.history.pushState(null,'','/manhwa/test/405');
  document.body.innerHTML = '<div class="vw-root"><div class="vw-work">검사</div><div class="vw-top-actions"></div>' +
    '<div class="vw-imgs vw-imgs--single"><img class="viewer-ratio-img" alt="page 1" src="https://cdn.test/board_uploads/test/art.webp">' +
    '<div aria-hidden="true" style="height:1027px;overflow-anchor:none"></div></div>' +
    '<div class="vw-bot-meta"><span>405화</span></div><div class="vw-bot-actions"><a class="vw-act" href="/manhwa/test/406" aria-label="다음화"></a></div>' +
    '<div class="vw-eplist-wrap"><a href="/manhwa/test/406"><span class="ep-no">398화</span><span class="ep-tt">406화</span></a></div></div>';
  await frame();
  assert.equal(view.querySelector('img')?.src,'https://cdn.test/board_uploads/test/art.webp');
  for (const icon of document.querySelectorAll('.ts-read svg, .ts-open svg')) {
    assert(icon.hasAttribute('stroke-width') && icon.hasAttribute('stroke-linecap'));
    assert.equal(icon.getAttribute('stroke-linejoin'),'round');
  }
  const mark = document.querySelector('button.ts-read');
  assert.equal(mark.querySelector('svg').getAttribute('width'),'20');
  mark.click();
  await frame();
  const library = () => JSON.parse(values.get('shelf.library.v2'));
  assert.equal(library().bookmarks.manhwa.test.nextEp,'406화');
  mark.click();
  await frame();
  overlay().querySelector('.toki-modal-btn.confirm').click();
  await frame();
  assert.equal(library().bookmarks.manhwa.test,undefined);
  assert(library().tombstones.manhwa.test>0);
  window.history.pushState(null, '', '/anime/work-2/1');
  document.body.innerHTML = '<main><div class="ani-ep-header"><a class="ani-ep-h1-title" href="/anime/work-2">테스트</a><span class="ani-ep-h1-ep">1</span></div><div class="ani-player"><video></video></div></main>';
  await frame();
  assert.equal(document.querySelector('#toki-viewer-body-lock'),null);
  assert.equal(document.querySelector('.ts-open'),null);
  assert(document.querySelector('.ts-anime [aria-label="재생 속도"]'));
  document.querySelector('.ts-anime .ts-mark').click();
  await frame();
  const data = JSON.parse(values.get('shelf.library.v2'));
  assert.equal(data.bookmarks.anime['work-2'].lastReadEpId,'1');
  assert.equal(data.bookmarks.webtoon['work-1'].lastReadEpId,undefined);
  assert.deepEqual(network, []);
  document.getElementById('toki-overlay-host').remove();
  document.querySelector('.ts-anime .ts-mark').click();
  await frame();
  overlay().querySelector('.toki-modal-btn.confirm').click();
  await frame();
  assert.equal(library().bookmarks.anime['work-2'],undefined);
  assert.deepEqual(network, []);
  // Exercise the shipped file chooser and a second independent startup. The generated
  // fixture never reads a download folder or any real extension storage.
  const slug = '테스트-정원';
  const id = encodeURIComponent(slug);
  const item = {title:'정원',addedAt:Date.now(),latestUpdatedAt:Date.now(),lastReadEpId:'1',lastReadEp:'1화'};
  const fixture = {
    _meta:{app:'toki-marker',version:3,isDelta:false,workCount:345,deletedCount:1},
    bookmarks:{manhwa:Object.fromEntries(Array.from({length:344},(_,i)=>['book-'+i,item])),
      webtoon:{[id]:item},novel:{}},
    tombstones:{novel:{[slug]:Date.now()}}
  };
  window.history.pushState(null,'','/favorites');
  document.body.innerHTML = '<main class="container"></main>';
  await frame();
  const dashboard = document.querySelector('#my-local-bookmarks').shadowRoot;
  dashboard.querySelectorAll('[role=tab]')[2].click();
  await frame();
  dashboard.querySelector('.shelf-import').click();
  const chooser = document.querySelector('input[type=file]');
  const upload = new window.File([JSON.stringify(fixture)], 'fixture.json', {type:'application/json'});
  Object.defineProperty(chooser,'files',{value:[upload]});
  chooser.dispatchEvent(new window.Event('change',{bubbles:true}));
  for (let i=0;i<50 && !overlay().querySelector('dialog[open]');i++) {
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  const overwrite = overlay().querySelector('dialog[open] .toki-modal-btn.confirm');
  assert.match(overwrite.textContent,/기존 데이터 덮어쓰기/);
  overwrite.click();
  await frame();
  assert.equal(Object.keys(library().bookmarks.manhwa).length,344);
  assert.equal(library().bookmarks.webtoon[id].lastReadEpId,'1');
  assert.equal(library().tombstones.novel[id],fixture.tombstones.novel[slug]);
  const reopened = new Window({url:'https://toki39.com/webtoon/'+id+'/1',settings:{
    disableJavaScriptEvaluation:true, disableJavaScriptFileLoading:true, disableCSSFileLoading:true
  }});
  try {
    for (const api of granted) if (typeof window[api] === 'function') reopened[api] = window[api];
    reopened.fetch = window.fetch;
    reopened.document.body.innerHTML = '<div class="vw-root"><div class="vw-top-actions"></div>' +
      '<a class="vw-back" href="/webtoon/'+slug+'"></a><div class="vw-bot-actions"></div></div>';
    script.runInContext(reopened,{timeout:3000});
    await new Promise(resolve=>reopened.requestAnimationFrame(()=>reopened.requestAnimationFrame(resolve)));
    assert(reopened.document.querySelector('.ts-open'));
    assert.equal(reopened.document.querySelector('button.ts-read')?.getAttribute('aria-pressed'),'true');
  } finally { await reopened.happyDOM.close(); }
  assert.deepEqual(network, []);
  console.log('Smoke test passed · hydration → shelf → webtoon → manga → anime → removal → 345 works → reload');
} finally {
  await window.happyDOM.close();
}

// Publish only after the exact in-memory IIFE has run through the checks above.
if (publish) {
  const temp = new URL('.toki-shelf-' + process.pid + '.tmp',dir);
  writeFileSync(temp,source,{flag:'wx'});
  renameSync(temp,dest);
}
assert.deepEqual(readdirSync(dir).filter(f=>f.endsWith('.user.js')),[file]);
assert.equal(readFileSync(dest,'utf8') === source,true,'The shipped bytes changed');
console.log(pkg.name,pkg.version,'· gzip',gzipSync(source).length,'bytes · SHA256',createHash('sha256').update(source).digest('hex'));
