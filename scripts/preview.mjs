import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const port = 5197;
const host = '127.0.0.1';
const load = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const guard = 'sitePattern.test(location.href)';
const server = createServer((req, res) => {
  if (req.headers.host !== host + ':' + port) return res.writeHead(403).end();
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src blob:; connect-src 'none'");
  const path = new URL(req.url, 'http://' + host).pathname;
  if (path === '/reader.js') {
    // Only this in-memory fixture uses localhost. Never modify the deliverable or give it GM access.
    const source = load('../userscript/toki-shelf.user.js');
    assert.equal(source.split(guard).length, 2);
    return res.writeHead(200, {'Content-Type':'text/javascript; charset=utf-8'})
      .end(source.replace(guard, 'location.host === "127.0.0.1:5197"'));
  }
  if (path === '/favorites') {
    return res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}).end(load('../tests/library/scan-browser.html'));
  }
  if (!/^\/(webtoon|manhwa)\/demo\/[12]$/.test(path)) return res.writeHead(404).end();
  res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}).end(load('../tests/reader/browser.html'));
});
server.listen(port, host, () => console.log('http://127.0.0.1:5197/webtoon/demo/1?suite'));
setTimeout(() => server.close(), 20 * 60_000).unref();
