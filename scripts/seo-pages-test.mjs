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

// The three Blue-Ocean tables intentionally keep column headings plain. The
// renderer escapes headings and the mobile data-label; their original source
// citations belong in adjacent body paragraphs, which render actual links.
const blueOceanTables = [
  {
    slug: 'claude-vs-chatgpt-for-business',
    heading: 'Side-by-side seat pricing (December 2026)',
    labels: ['Tier', 'Claude', 'ChatGPT'],
    source: 'Claude (<a href="https://claude.com/pricing" rel="noopener">claude.com/pricing</a>); ChatGPT (<a href="https://help.openai.com/en/articles/8792828-what-is-chatgpt-business" rel="noopener">OpenAI Help</a>).',
  },
  {
    slug: 'make-vs-zapier',
    heading: 'Published pricing comparison (December 2026)',
    labels: ['Plan tier', 'Make', 'Zapier'],
    source: 'Make (<a href="https://www.make.com/pricing" rel="noopener">make.com/pricing</a>, read 22 Dec 2026); Zapier (<a href="https://zapier.com/pricing" rel="noopener">zapier.com/pricing</a>, read 6 Dec 2026).',
  },
  {
    slug: 'claude-projects-vs-custom-gpts-for-business',
    heading: 'How the two workspace containers compare in daily team use',
    labels: ['Dimension', 'Claude Projects', 'Custom GPTs &amp; Projects'],
    source: 'Claude Projects (<a href="https://claude.com/pricing" rel="noopener">Claude Team</a>, $20/seat/mo annual); Custom GPTs &amp; Projects (<a href="https://help.openai.com/en/articles/8792828-what-is-chatgpt-business" rel="noopener">ChatGPT Business</a>, $20/user/mo annual).',
  },
];
for (const { slug, heading, labels, source } of blueOceanTables) {
  const p = `public/${slug}.html`;
  need(existsSync(p), `${p}: Blue-Ocean page not built`);
  if (!existsSync(p)) continue;
  const html = await readFile(p, 'utf8');
  const header = `<h2>${heading}</h2>`;
  const start = html.indexOf(header);
  const stop = html.indexOf('</section>', start);
  need(start >= 0 && stop > start, `${p}: expected comparison section missing`);
  if (start < 0 || stop <= start) continue;
  const section = html.slice(start, stop);
  const columns = [...section.matchAll(/<th scope="col">([^<]*)<\/th>/g)].map(m => m[1]);
  const mobile = [...section.matchAll(/data-label="([^"]*)"/g)].map(m => m[1]);
  need(JSON.stringify(columns) === JSON.stringify(labels), `${p}: comparison headings are not plain expected labels`);
  need(mobile.length > 0 && mobile.every(l => labels.slice(1).includes(l)), `${p}: mobile comparison labels are missing or not plain`);
  need(!/\[[^\]]+\]\(https?:\/\//.test(section), `${p}: raw Markdown citation in comparison section`);
  need(section.includes(`<p>${source}</p>`), `${p}: adjacent clickable original source/date/price citation is missing`);
}

if (fails.length) { console.error(fails.slice(0, 25).join('\n')); console.error(`NAMED STOP [SEO_PAGES_FAIL] ${fails.length} problems on ${pages.length} pages`); process.exit(1); }
console.log(`SEO_PAGES_PASS ${pages.length} pages (title, description, Organization and WebPage on each)`);
