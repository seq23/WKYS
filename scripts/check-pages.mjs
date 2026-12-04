// Checks the built site in public/ (run `npm run build` first). Fails on: a page missing its own
// title, description, canonical, social tags or parsing JSON-LD; a duplicate title or description;
// "SPRY" used alone outside home sections 02-04; sections 02-04 changed at all; a wrong or old
// price; a page whose inquiry form differs from the home page's; Clarity on a signed-in page;
// a sitemap URL with no page behind it; an internal link to nothing; a landing page missing from
// llms.txt or the footer; an answer under the H1 outside 30-75 words or a body under 300; a
// comparison-page fact not sourced on that firm's own site.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { SITE, OFFERS, PAGES, FOOTER_GROUPS, entity } from '../site/data.mjs';
import searchLoop from '../search-loop.config.json' with { type: 'json' };
import routing from '../config/llm_routing.json' with { type: 'json' };
import { LANDING } from '../site/pages/index.mjs';

const dir = process.argv[2] || 'public';
const read = f => readFile(`${dir}/${f}`, 'utf8');
const fail = [];
const check = (ok, msg) => { if (!ok) fail.push(msg); };

// Sections 02-04 (#approach through #experiences) are frozen by her ruling, 28 Nov 2026:
// "page 02-04 are fine as is". This hash is of that markup on main at eab2093.
const FROZEN_SHA256 = 'e065f8a974359d7cc153e6d4aa345eff16bcfafc05c632e85a6bfbc3e1dcb692';
export function frozenRegion(html) {
  const a = html.indexOf('<section class="section intro" id="approach">');
  const e = html.indexOf('<section class="section" id="experiences">');
  if (a < 0 || e < 0) return null;
  const end = html.indexOf('</section>', e) + '</section>'.length;
  return html.slice(a, end);
}

const indexable = [...PAGES.filter(p => p.path && !p.noindex).map(p => ({ file: p.file, path: p.path })), ...LANDING.map(p => ({ file: p.slug + '.html', path: '/' + p.slug }))];
const formPages = ['index.html', ...LANDING.map(p => p.slug + '.html')];
const questions = existsSync(`${dir}/questions`) ? (await readdir(`${dir}/questions`)).map(d => `questions/${d}/index.html`).filter(f => existsSync(`${dir}/${f}`)) : [];
const all = [...(await readdir(dir)).filter(f => f.endsWith('.html')), ...questions];
const apps = ['client.html', 'founder.html'];

const home = await read('index.html');
check(home.includes('href="/about"'), 'index.html: About link missing');
for (const asset of ['favicon.ico', 'apple-touch-icon.png', 'site.webmanifest']) {
  check(existsSync(`${dir}/${asset}`), `missing public asset ${asset}`);
}
const frozen = frozenRegion(home);
check(frozen && createHash('sha256').update(frozen).digest('hex') === FROZEN_SHA256, 'index.html: sections 02-04 (#approach to #experiences) changed; they are frozen');
const homeForm = home.match(/<form id="spry-inquiry"[\s\S]*?<\/form>/)?.[0];
check(homeForm, 'index.html: no inquiry form');

const titles = new Map(), descs = new Map();
for (const file of all.filter(f => !apps.includes(f))) {
  const html = await read(file);
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
  const desc = html.match(/<meta name="description" content="([^"]*)">/)?.[1];
  check(title, `${file}: no <title>`);
  check(desc, `${file}: no meta description`);
  if (desc) check(desc.length >= 90 && desc.length <= 200, `${file}: description is ${desc.length} chars (aim 120-160)`);
  check((html.match(/<h1[ >]/g) || []).length === 1, `${file}: needs exactly one <h1>`);
  for (const tag of ['og:title', 'og:description', 'og:image', 'og:type', 'twitter:card']) check(html.includes(`"${tag}"`), `${file}: missing ${tag}`);
  if (titles.has(title)) fail.push(`${file}: title duplicates ${titles.get(title)}`); else titles.set(title, file);
  if (descs.has(desc)) fail.push(`${file}: description duplicates ${descs.get(desc)}`); else descs.set(desc, file);
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch { fail.push(`${file}: JSON-LD does not parse`); }
  }
  // The name: "SPRY" alone is never the business name outside the frozen sections.
  const outside = (file === 'index.html' && frozen ? html.replace(frozen, '') : html).replace(/<[^>]+>/g, ' ');
  const alone = outside.match(/.{0,30}\bSPRY\b.{0,30}/g);
  check(!alone, `${file}: "SPRY" used alone: ${alone?.join(' | ')}`);
  // Old prices and old offer wording, outside the form's fixed option values.
  const visible = html.replace(/value="[^"]*"/g, '');
  for (const old of [/\$30,000/, /\$10,000\s*(\/|a|per)\s*month/i, /\$2,500/, /\$25,000\+/, /\bSPRY Private\b/, /\bprivate consultation\b/i, /\bbook a call\b/i, /\bschedule a call\b/i]) check(!old.test(visible), `${file}: old wording ${old}`);
  // A price named next to one of our offers must be that offer's price.
  const words = visible.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const o of OFFERS) {
    const name = o.id === 'assessment' ? 'Assessment' : o.name;
    for (const m of words.matchAll(new RegExp(`${name}[^$.;:(,]{0,6}(?:is |costs |at |· )?(?:from )?\\$(\\d{1,3}(?:,\\d{3})*)`, 'g'))) check('$' + m[1] === o.display.replace('from ', ''), `${file}: "${m[0]}" does not match ${o.display}`);
  }
  // Every inquiry form on the site is byte-identical to the home page's.
  const forms = html.match(/<form id="spry-inquiry"[\s\S]*?<\/form>/g) || [];
  for (const f of forms) check(f === homeForm, `${file}: inquiry form differs from the home page's`);
  // Internal links lead to a built page.
  for (const m of html.matchAll(/href="(\/[^"#?]*)/g)) {
    const p = m[1];
    const target = p === '/' ? 'index.html' : p.endsWith('/') ? p.slice(1) + 'index.html' : existsSync(`${dir}${p}`) ? p.slice(1) : p.slice(1) + '.html';
    check(existsSync(`${dir}/${target}`), `${file}: link ${p} leads to nothing`);
  }
}

for (const { file, path } of indexable) {
  const html = await read(file);
  const url = SITE.url + (path === '/' ? '/' : path);
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
  const descriptions = [...html.matchAll(/<meta name="description" content="([^"]*)">/g)];
  check(title?.length >= 30 && title.length <= 65, `${file}: title must be 30–65 characters`);
  check(descriptions.length === 1 && descriptions[0][1].length >= 120 && descriptions[0][1].length <= 160,
    `${file}: needs one description of 120–160 characters`);
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}')['@graph'];
  const publisher = graph?.find(node => node['@type'] === 'Organization');
  check(Object.entries(entity).every(([key, value]) => JSON.stringify(publisher?.[key]) === JSON.stringify(value)),
    `${file}: publisher identity differs from entity.json`);
  check(html.includes(`<link rel="canonical" href="${url}">`), `${file}: canonical is not ${url}`);
  check(!/name="robots" content="[^"]*noindex/.test(html), `${file}: indexable page carries noindex`);
}
assert.deepEqual(searchLoop.publisher, { name: entity.name, url: entity.url, logo: entity.logo, sameAs: entity.sameAs });
assert.equal(searchLoop.llm.routing_file, 'config/llm_routing.json');
assert.equal(routing.policy.max_cost_usd, 0);
assert.equal(routing.policy.fallback_to_paid, false);
assert.ok(routing.free_models.length && routing.free_models.every(model => model.id.endsWith(':free') &&
  model.pricing.prompt === '0' && model.pricing.completion === '0'));
assert.match(await readFile('CLAUDE.md', 'utf8'), /nothing paid.*docs\/cost\/zero-paid-llm\.md/i);
assert.match(await readFile('docs/cost/zero-paid-llm.md', 'utf8'), /config\/llm_routing\.json/);
for (const p of PAGES.filter(p => p.noindex)) check(/<meta name="robots" content="noindex">/.test(await read(p.file)), `${p.file}: should be noindex`);

for (const file of formPages) {
  const html = await read(file);
  check(html.includes('<form id="spry-inquiry"'), `${file}: no inquiry form`);
  check(html.includes('src="/assets/site.js"'), `${file}: site.js (the form's sender) not loaded`);
  check(html.includes('src="/assets/clarity.js"'), `${file}: Clarity loader missing on a form page`);
  for (const o of OFFERS) check(html.includes(o.display), `${file}: does not show ${o.name} ${o.display}`);
}
for (const file of [...apps, 'portal.html']) check(!(await read(file)).includes('clarity'), `${file}: Clarity must never load here`);

// JSON-LD offers carry the same three prices.
for (const file of ['index.html', 'pricing.html']) {
  const graph = JSON.parse((await read(file)).match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  const svc = graph.find(n => n['@type'] === 'Service');
  check(svc, `${file}: no Service in JSON-LD`);
  for (const o of OFFERS) {
    const off = svc?.offers.find(x => x.name === o.name);
    check(off && (off.price ?? off.priceSpecification?.minPrice) === o.price, `${file}: JSON-LD offer ${o.name} is not ${o.price}`);
  }
  check(graph.some(n => n['@type'] === 'FAQPage'), `${file}: no FAQPage`);
}

// Sitemap: exactly the indexable pages (plus question pages), each with a page behind it.
const sitemap = await read('sitemap.xml');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
for (const { path } of indexable) check(locs.includes(SITE.url + (path === '/' ? '/' : path)), `sitemap.xml: missing ${path}`);
for (const loc of locs) {
  const p = loc.replace(SITE.url, '');
  check(!/\.html$/.test(p), `sitemap.xml: ${loc} is not the clean URL`);
  const file = p === '/' ? 'index.html' : p.endsWith('/') ? p.slice(1) + 'index.html' : p.slice(1) + '.html';
  check(existsSync(`${dir}/${file}`), `sitemap.xml: ${loc} has no page`);
}

const llms = await read('llms.txt');
for (const o of OFFERS) check(llms.includes(`${o.name} ${o.display}`), `llms.txt: missing ${o.name} ${o.display}`);

// Every landing page, whatever its kind, is listed in llms.txt (a new kind once dropped out silently,
// because each grouped kinds by name). The footer links exactly the kinds in FOOTER_GROUPS: her ruling
// 28 Nov 2026 took 'Who it is for' and 'Compare' out of the footer, so those links must NOT be there.
const homeFooter = home.match(/<footer>[\s\S]*<\/footer>/)?.[0] || '';
const footerKinds = new Set(FOOTER_GROUPS.map(g => g.kind));
for (const p of LANDING) {
  check(llms.includes(`](${SITE.url}/${p.slug})`), `llms.txt: missing /${p.slug}`);
  if (footerKinds.has(p.kind)) check(homeFooter.includes(`<a href="/${p.slug}">`), `footer: missing /${p.slug}`);
  else check(!homeFooter.includes(`<a href="/${p.slug}">`), `footer: /${p.slug} is a ${p.kind} page and must not be in the footer`);
}
for (const gone of ['Who it is for', 'Compare']) check(!homeFooter.includes(`<h2>${gone}</h2>`), `footer: '${gone}' column is back`);

// Page shape. The answer under the H1 aims for 40-60 words; it fails only outside 30-75 (a ~25% margin).
// A page with under 300 words of its own body is thin and belongs as a section of its hub page.
const words = s => s.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').trim().split(/\s+/).filter(Boolean).length;
for (const p of LANDING) {
  const html = await read(p.slug + '.html');
  const answer = html.match(/<p class="answer">([\s\S]*?)<\/p>/)?.[1] || '';
  const n = words(answer);
  check(n >= 30 && n <= 75, `${p.slug}: answer under the H1 is ${n} words (aim 40-60, fails outside 30-75)`);
  const body = (html.match(/<article class="lp-body">([\s\S]*?)<\/article>/)?.[1] || '').replace(/<section class="lp-offers"[\s\S]*?<\/section>/, '').replace(/<section class="related"[\s\S]*?<\/section>/, '').replace(/<p class="byline">[\s\S]*?<\/p>/, '');
  check(words(body) >= 300, `${p.slug}: only ${words(body)} words of its own body (under 300 is thin; fold it into its hub page)`);
  // Page shape q1 (c6): a named person signs the page, linked to /about, and the Article's author is that Person.
  check(/<p class="byline">By <a href="\/about" rel="author">[^<]+<\/a>/.test(html), `${p.slug}: byline does not name its author linked to /about`);
  const ldGraph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}')['@graph'] || [];
  const art = ldGraph.find(n => n['@type'] === 'Article');
  if (p.kind !== 'offer') check(art?.author?.['@type'] === 'Person' && art.author.name, `${p.slug}: Article author is not a named Person`);
  // Page shape q1 (b3): every H2 in the page body is a question.
  for (const m of (html.match(/<article class="lp-body">([\s\S]*?)<\/article>/)?.[1] || '').matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)) {
    const h = m[1].replace(/<[^>]+>/g, '').trim();
    check(h.endsWith('?'), `${p.slug}: body heading "${h}" is not a question`);
  }
}

// Comparison pages: every fact about a firm is sourced on that firm's own site, shown with its link;
// no competitor's name and no "best"/"top" in the slug, title, H1 or description; WKYS is listed,
// labelled, and says in the first 100 words that it wrote the page; at least 3 other firms.
const bare = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return null; } };
for (const p of LANDING.filter(p => p.kind === 'comparison')) {
  const html = await read(p.slug + '.html');
  const others = (p.firms || []).filter(f => !f.us);
  check(others.length >= 3, `${p.slug}: ${others.length} firms besides us; under 3 sourceable, skip the page`);
  check((p.firms || []).filter(f => f.us).length === 1, `${p.slug}: We Keep You Spry must be listed once, marked us`);
  for (const f of p.firms || []) {
    check(bare(f.url), `${p.slug}: ${f.name} has no valid url`);
    check(/^\d{4}-\d{2}-\d{2}$/.test(f.checked || ''), `${p.slug}: ${f.name} has no checked date`);
    check(f.facts?.length, `${p.slug}: ${f.name} has no facts`);
    for (const x of f.facts || []) {
      check(bare(x.source) && bare(x.source) === bare(f.url), `${p.slug}: fact about ${f.name} is sourced on ${bare(x.source)}, not its own site ${bare(f.url)}: "${x.text}"`);
      check(html.includes(`href="${x.source}"`), `${p.slug}: source link for ${f.name} not on the page`);
    }
  }
  const named = [p.slug, p.title, p.h1, p.description].join(' | ');
  for (const f of others) check(!named.toLowerCase().includes(f.name.toLowerCase().replace(/\.ai$/, '')), `${p.slug}: competitor ${f.name} named in the slug, title, H1 or description`);
  check(!/\b(best|top)\b/i.test(named), `${p.slug}: "best" or "top" in the slug, title, H1 or description`);
  const first100 = (html.match(/<main[^>]*>([\s\S]*)<\/main>/)?.[1] || '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).slice(0, 100).join(' ');
  check(first100.includes('written by We Keep You Spry'), `${p.slug}: the first 100 words must say the page is written by We Keep You Spry`);
}
const robots = await read('robots.txt');
for (const p of ['/founder', '/client', '/api/']) check(robots.includes(`Disallow: ${p}`), `robots.txt: does not disallow ${p}`);
for (const p of ['/portal', '/thanks']) check(!robots.includes(`Disallow: ${p}`), `robots.txt: disallows ${p}, so its noindex is never seen`);
const headers = await read('_headers');
for (const p of ['/founder', '/client', '/portal']) check(new RegExp(`^${p}\\n  ! Content-Security-Policy\\n  Content-Security-Policy: default-src 'self'; script-src 'self';`, 'm').test(headers), `_headers: ${p} lost its strict CSP`);
check(/script-src 'self' https:\/\/static\.cloudflareinsights\.com https:\/\/www\.clarity\.ms/.test(headers), '_headers: site CSP does not allow Cloudflare Web Analytics and Clarity');
check(existsSync(`${dir}/BingSiteAuth.xml`), 'BingSiteAuth.xml not shipped');
// The discover quiz prints its result from site.js: names and prices come from the page, never the script.
const js = await read('assets/site.js');
check(!/\$\d/.test(js), 'assets/site.js: a hard-coded price (the quiz must read prices from discover.html)');
check(!/\bSPRY\b/.test(js), 'assets/site.js: "SPRY" used alone');
for (const id of ['install', 'engagement', 'assessment']) check((await read('discover.html')).includes(`data-${id}="`), `discover.html: quiz price data-${id} missing`);

if (fail.length) { console.error(`check-pages: ${fail.length} problem(s)\n- ` + fail.join('\n- ')); process.exit(1); }
console.log(`check-pages: ${all.length} pages, ${locs.length} sitemap URLs, ${formPages.length} identical forms, frozen sections 02-04 unchanged: pass`);
