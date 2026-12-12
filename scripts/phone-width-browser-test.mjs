// No sideways scroll on the sales pages at phone widths (coordinator's catch 12 Dec 2026: the offer page
// scrolled sideways at 320 px, live too). Serves the BUILT public/ (npm run build first) to Chromium and
// fails when a page is wider than the screen, naming the element whose content runs past the edge.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const srv = http.createServer(async (q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html'; else if (!extname(p)) p += '.html';
  try { const b = await readFile(join('public', p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b); }
  catch { r.writeHead(404); r.end(); }
}).listen(0);
const port = srv.address().port;
const browser = await chromium.launch();
const bad = [];
try {
  for (const path of ['/ai-opportunity-assessment', '/', '/pricing', '/ai-assessment', '/faq']) for (const width of [320, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const res = await page.goto(`http://127.0.0.1:${port}${path}`, { waitUntil: 'load' });
    assert.equal(res.status(), 200, `${path} not served`);
    const [scroll, inner, culprit] = await page.evaluate(() => {
      let c = '';
      for (const e of document.querySelectorAll('body *')) {
        if (e.children.length) continue;
        const range = document.createRange(); range.selectNodeContents(e);
        if (range.getBoundingClientRect().right > innerWidth + 1) { c = `${e.tagName.toLowerCase()}.${e.className} "${e.textContent.trim().slice(0, 40)}"`; break; }
      }
      return [document.documentElement.scrollWidth, innerWidth, c];
    });
    if (scroll > inner) bad.push(`${path} at ${width}px is ${scroll}px wide (${culprit || 'element not found'})`);
    await page.close();
  }
} finally { await browser.close(); srv.close(); }
assert.deepEqual(bad, [], `pages scroll sideways:\n${bad.join('\n')}`);
console.log('PHONE_WIDTH_PASS 5 sales pages at 320 and 390 px: no sideways scroll');
