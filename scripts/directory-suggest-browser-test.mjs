// "Suggest a workflow" in real Chromium at 320 and 390 px, light and dark: the send button is never under
// the Ask Alex bubble, nothing scrolls sideways, thanks shows only after a saved answer, and a suggestion with
// a script tag is shown as characters on the founder screen. Serves the BUILT public/ (npm run build first);
// the save endpoint is answered here (scripts/directory-suggest-real-path.mjs proves the real one).
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { THANKS } from '../server/directory-suggest.mjs';

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const EVIL = '<img src=x onerror="window.__ran=1"><script>window.__ran=1</script> see https://example.com/' + 'x'.repeat(120);
const FOUNDER = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/client.css"><link rel="stylesheet" href="/assets/founder-plain-words.css"></head><body><main><section id="suggestions-panel" class="panel"></section></main><script type="module">
import { renderSuggestions } from '/assets/directory-suggestions-founder.js';
const rows = [{ id: '1', suggestion: ${JSON.stringify(EVIL).replaceAll('<', '\\u003c')}, email: 'a.very.long.address.for.the.phone@example.com', is_test: true, status: 'new', created_at: '2026-01-02T03:04:05Z' }];
await renderSuggestions(document.getElementById('suggestions-panel'), async () => ({ suggestions: rows }), () => true);
window.__drawn = 1;
</script></body></html>`;

const srv = http.createServer(async (q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/__founder') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(FOUNDER); }
  if (p.endsWith('/')) p += 'index.html'; else if (!extname(p)) p += '.html';
  try { const b = await readFile(join('public', p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b); }
  catch { r.writeHead(404); r.end(); }
}).listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
const SHOTS = process.env.SUGGEST_SHOTS || '';
if (SHOTS) await mkdir(SHOTS, { recursive: true });
const shot = async (target, name) => { if (SHOTS) await target.screenshot({ path: `${SHOTS}/${name}.png` }); };
const wide = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const browser = await chromium.launch();
try {
  for (const width of [320, 390]) for (const scheme of ['light', 'dark']) {
    const at = `${width}-${scheme}`;
    const page = await browser.newPage({ viewport: { width, height: 700 }, colorScheme: scheme });
    const sent = [];
    let reply = { status: 502, body: '<html>gateway</html>' };
    await page.route('**/api/directory-suggest', route => { sent.push(route.request().postDataJSON()); return route.fulfill(reply); });
    await page.goto(`${base}/directory`, { waitUntil: 'load' });
    const form = page.locator('[data-dir-suggest]'), send = form.locator('button'), out = form.locator('[data-suggest-status]');
    await page.locator('[data-alex-toggle]').waitFor({ state: 'visible' });
    await form.locator('textarea').fill('Chase unpaid invoices every Friday');
    // The worst place for the button: the bottom edge of the screen, where the bubble sits.
    await send.evaluate(b => b.scrollIntoView({ block: 'end', behavior: 'instant' }));
    const covered = await send.evaluate(b => {
      const r = b.getBoundingClientRect(), y = r.top + r.height / 2;
      return [r.left + 4, r.left + r.width / 2, r.right - 4].filter(x => { const hit = document.elementFromPoint(x, Math.min(y, innerHeight - 2)); return hit !== b && !b.contains(hit); }).length;
    });
    assert.equal(covered, 0, `${at}: the send button is covered`);
    await shot(page, `directory-${at}-filled`);
    await send.click();
    await out.filter({ hasText: 'could not confirm' }).waitFor();
    assert.doesNotMatch(await out.innerText(), /thank/i, `${at}: a failed save must not say thanks`);
    assert.equal(await form.locator('textarea').inputValue(), 'Chase unpaid invoices every Friday', `${at}: a failed save keeps the words`);
    await shot(form, `directory-${at}-failed`);
    reply = { status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, message: THANKS }) };
    await send.click();
    await out.filter({ hasText: THANKS }).waitFor();
    assert.equal(sent[0].id, sent[1].id, `${at}: the retry keeps the same id`);
    assert.equal(await form.locator('textarea').inputValue(), '', `${at}: a saved form is cleared`);
    assert.ok(await wide(page) <= 0, `${at}: /directory scrolls sideways`);
    await shot(form, `directory-${at}-thanks`);

    await page.goto(`${base}/__founder`);
    await page.waitForFunction(() => window.__drawn === 1);
    const panel = page.locator('#suggestions-panel');
    assert.equal(await panel.locator('img, script, a').count(), 0, `${at}: visitor words became page elements`);
    assert.equal(await page.evaluate(() => window.__ran || 0), 0, `${at}: visitor script ran`);
    assert.match(await panel.innerText(), /TEST: <img src=x/, `${at}: the words are not shown as typed`);
    assert.ok(await wide(page) <= 0, `${at}: founder suggestions scroll sideways`);
    await shot(page, `founder-${at}`);
    await page.goto(`${base}/privacy`);
    const notice = page.locator('h2:has-text("Suggest a workflow") + p');
    assert.match(await notice.innerText(), /hello@wekeepyouspry\.com/, `${at}: the privacy paragraph is on the built page`);
    assert.ok(await wide(page) <= 0, `${at}: /privacy scrolls sideways`);
    await shot(notice, `privacy-${at}`);
    await page.close();
  }
} finally { await browser.close(); srv.close(); }
console.log('DIRECTORY_SUGGEST_BROWSER_PASS 320 and 390 px, light and dark');
