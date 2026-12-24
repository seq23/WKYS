// Walks EVERY built directory page and scenario page in public/ (never a hand-picked list) and checks what a search
// result shows: title at most 60 characters, description 140 to 160, and both Organization and WebPage structured
// data (her ask 23 Dec 2026, after the 21 Dec check found them missing). Needs a full build first (npm run build).
// Also pins the two shared fitting functions with fake text so a future page that is too short or too long fails here.
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fitTitle, fitDescription, TITLE_MAX, DESC_MIN, DESC_MAX } from '../site/directory.mjs';

const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };

// 1. The fitting functions, on invented text of every length around the limits.
for (let n = 20; n <= 140; n++) {
  const t = fitTitle('t'.repeat(n));
  need(t.length <= TITLE_MAX, `fitTitle(${n}) gave ${t.length} characters`);
}
need(fitTitle('Short title').endsWith('| We Keep You Spry'), 'a short title keeps the brand');
for (let n = 20; n <= 140; n++) need(/ \| (We Keep You Spry|WKYS)$/.test(fitTitle('word '.repeat(Math.ceil(n / 5)).slice(0, n).trim())), `fitTitle(${n}) dropped the site name`);
// The daily evidence run reads AI-referral visits and AI-bot reads with the key that has Zone Analytics Read
// (the one search-loop.yml uses), not the deploy key, which Cloudflare refuses for analytics.
need((await readFile('.github/workflows/search-console-evidence.yml', 'utf8')).includes('CLOUDFLARE_API_TOKEN: ${{ secrets.SEARCH_LOOP_CF_USAGE_TOKEN }}'), 'search evidence reads analytics with the analytics key');
for (let n = 83; n <= 400; n++) {
  const d = fitDescription('word '.repeat(Math.ceil(n / 5)).slice(0, n).trim());
  need(d.length >= DESC_MIN && d.length <= DESC_MAX, `fitDescription(${n}) gave ${d.length} characters`);
}

// 2. Every built page.
async function pagesUnder(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const f of await readdir(dir, { withFileTypes: true })) {
    const p = `${dir}/${f.name}`;
    if (f.isDirectory()) await pagesUnder(p, out); else if (f.name.endsWith('.html')) out.push(p);
  }
  return out;
}
const pages = [...await pagesUnder('public/directory'), ...(existsSync('public/directory.html') ? ['public/directory.html'] : []), ...await pagesUnder('public/scenarios')];
need(pages.filter(p => p.startsWith('public/directory')).length >= 45, `only ${pages.filter(p => p.startsWith('public/directory')).length} directory pages found (hub + start-here + one-pagers): was npm run build run?`);
need(pages.some(p => p.startsWith('public/scenarios')), 'no scenario pages found');

const types = ld => { const out = new Set(); const walk = n => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === 'object') { for (const t of [].concat(n['@type'] || [])) out.add(t); Object.values(n).forEach(walk); } }; walk(ld); return out; };
for (const p of pages) {
  const html = await readFile(p, 'utf8');
  const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => { try { return JSON.parse(m[1]); } catch { return null; } });
  need(title, `${p}: no title`);
  need(desc, `${p}: no meta description`);
  need(blocks.length > 0 && blocks.every(Boolean), `${p}: structured data missing or not valid JSON`);
  const t = types(blocks.filter(Boolean));
  for (const want of ['Organization', 'WebPage']) need(t.has(want), `${p}: no ${want} structured data`);
  if (p.startsWith('public/directory')) {
    const unesc = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
    if (title) need(unesc(title).length <= TITLE_MAX, `${p}: title is ${unesc(title).length} characters (max ${TITLE_MAX})`);
    if (desc) need(unesc(desc).length >= DESC_MIN && unesc(desc).length <= DESC_MAX, `${p}: description is ${unesc(desc).length} characters (want ${DESC_MIN} to ${DESC_MAX})`);
  }
}

if (fails.length) { console.error(fails.slice(0, 25).join('\n')); console.error(`NAMED STOP [SEO_PAGES_FAIL] ${fails.length} problems on ${pages.length} pages`); process.exit(1); }
console.log(`SEO_PAGES_PASS ${pages.length} pages (title, description, Organization and WebPage on each)`);
