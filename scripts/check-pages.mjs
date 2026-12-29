// Checks the built site in public/ (run `npm run build` first). Fails on: a page missing its own
// title, description, canonical, social tags or parsing JSON-LD; a duplicate title or description;
// "SPRY" used alone outside protected home sections 02-03; protected homepage sections 02-03 changed at all; a wrong or old
// price; a page whose inquiry form differs from the home page's; Clarity on a signed-in page;
// a sitemap URL with no page behind it; an internal link to nothing; a landing page missing from
// llms.txt or the footer; an answer under the H1 outside 30-75 words or a body under 300; a
// comparison-page fact not sourced on that firm's own site.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { softMax, softMin } from './lib/soft-limit.mjs';
import { SITE, OFFERS, PAGES, FOOTER_GROUPS } from '../site/data.mjs';
import { LANDING } from '../site/pages/index.mjs';

const dir = process.argv[2] || 'public';
const read = f => readFile(`${dir}/${f}`, 'utf8');
const fail = [];
const check = (ok, msg) => { if (!ok) fail.push(msg); };

// Homepage sections 02-03 retain their prior approved content. Section 04 was
// explicitly replaced by the owner with an actionable Who This Is For section.
export function frozenRegion(html) {
  const a = html.indexOf('<section class="section intro" id="approach">');
  const e = html.indexOf('<section class="section" id="experiences">');
  const next = html.indexOf('<section class="section who-home" id="audiences">');
  const until = e >= 0 ? e : next;
  return a >= 0 && until > a ? html.slice(a, until) : null;
}
const FROZEN_SHA256 = '9062ec2c11515f2ec7a03c9ab5d83d5e221dd980b22978b98fa3013aa92b62c9';

const indexable = [...PAGES.filter(p => p.path && !p.noindex).map(p => ({ file: p.file, path: p.path })), ...LANDING.map(p => ({ file: p.slug + '.html', path: '/' + p.slug }))];
const formPages = ['index.html', ...LANDING.map(p => p.slug + '.html')];
const questions = existsSync(`${dir}/questions`) ? (await readdir(`${dir}/questions`)).map(d => `questions/${d}/index.html`).filter(f => existsSync(`${dir}/${f}`)) : [];
const scenarios = existsSync(`${dir}/scenarios`) ? (await readdir(`${dir}/scenarios`)).map(d => `scenarios/${d}/index.html`).filter(f => existsSync(`${dir}/${f}`)) : [];
const all = [...(await readdir(dir)).filter(f => f.endsWith('.html')), ...questions, ...scenarios];
const apps = ['client.html', 'founder.html', 'fulfillment.html'];

const home = await read('index.html');
const frozen = frozenRegion(home);
check(frozen && createHash('sha256').update(frozen).digest('hex') === FROZEN_SHA256, 'index.html: protected sections 02–03 changed');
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
  // Search Readiness b2 wants 120-160 on every indexed page: say so at build time, before the live audit does.
  if (desc && !/name="robots" content="[^"]*noindex/.test(html) && (desc.length < 120 || desc.length > 160)) console.warn(`check-pages: WARNING ${file}: description is ${desc.length} chars, outside 120-160`);
  check((html.match(/<h1[ >]/g) || []).length === 1, `${file}: needs exactly one <h1>`);
  for (const tag of ['og:title', 'og:description', 'og:image', 'og:type', 'twitter:card']) check(html.includes(`"${tag}"`), `${file}: missing ${tag}`);
  if (titles.has(title)) fail.push(`${file}: title duplicates ${titles.get(title)}`); else titles.set(title, file);
  if (descs.has(desc)) fail.push(`${file}: description duplicates ${descs.get(desc)}`); else descs.set(desc, file);
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch { fail.push(`${file}: JSON-LD does not parse`); }
  }
  // The name: "SPRY" alone is never the business name outside the protected 02–03 text.
  const outside = (file === 'index.html' && frozen ? html.replace(frozen, '') : html).replace(/<[^>]+>/g, ' ');
  const alone = outside.replace(/\bSPRY\s+AI\s+(?:Blueprint|Transformation|Partnership|Discovery Tools)\b/gi, "[approved offer]").replace(/\bSPRY\s+Labs\b/gi, "[team brand]").match(/.{0,30}\bSPRY\b.{0,30}/g);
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
  // Every inquiry form on the site is byte-identical to the home page's, apart from one offer picked in advance
  // (the Transformation and Partnership pages pick their own offer).
  const forms = html.match(/<form id="spry-inquiry"[\s\S]*?<\/form>/g) || [];
  for (const f of forms) check((f.match(/ selected>/g) || []).length <= 1 && f.replace(' selected>', '>') === homeForm, `${file}: inquiry form differs from the home page's`);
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
  check(html.includes(`<link rel="canonical" href="${url}">`), `${file}: canonical is not ${url}`);
  check(!/name="robots" content="[^"]*noindex/.test(html), `${file}: indexable page carries noindex`);
}
for (const p of PAGES.filter(p => p.noindex)) check(/<meta name="robots" content="noindex">/.test(await read(p.file)), `${p.file}: should be noindex`);

for (const file of formPages) {
  const html = await read(file);
  check(html.includes('<form id="spry-inquiry"'), `${file}: no inquiry form`);
  check(html.includes('src="/assets/site.js"'), `${file}: site.js (the form's sender) not loaded`);
  check(html.includes('src="/assets/clarity.js"'), `${file}: Clarity loader missing on a form page`);
  for (const o of OFFERS) check(html.includes(o.display), `${file}: does not show ${o.name} ${o.display}`);
}
for (const file of [...apps, 'portal.html']) check(!(await read(file)).match(/<script\b[^>]*(?:clarity\.js|clarity\.ms)[^>]*>/i), `${file}: Clarity must never load here`);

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

// The actual Blueprint buying page must expose the same price and URL, not the details page URL.
{
  const html = await read('blueprint.html');
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  const expected = OFFERS.find(o => o.id === 'assessment');
  const offer = graph.find(n => n['@type'] === 'Offer');
  check(offer?.['@id'] === 'https://wekeepyouspry.com/blueprint#offer' && offer.url === 'https://wekeepyouspry.com/blueprint' && offer.name === expected.name && offer.price === expected.price && offer.priceCurrency === 'USD' && html.includes(expected.display), 'blueprint.html: buying page Offer must match canonical and visible price');
  check(graph.some(n => n['@type'] === 'WebPage' && n.url === 'https://wekeepyouspry.com/blueprint'), 'blueprint.html: purchase canonical changed');
}

// The scenarios hub keeps a visible FAQ and matching markup (Search Readiness q1).
{
  const hub = await read('scenarios.html');
  check(/<section[^>]*id="faq"[\s\S]*?<details><summary>/.test(hub), 'scenarios.html: no visible FAQ');
  check(hub.includes('"@type":"FAQPage"'), 'scenarios.html: no FAQPage');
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

// Every indexed landing page is discoverable in the actual Resources library and in
// llms.txt. The global footer links to the library, not an unbounded dump of pages.
const homeFooter = home.match(/<footer>[\s\S]*<\/footer>/)?.[0] || '';
const resources = await read('resources.html');
check(homeFooter.includes('<a href="/resources">'), 'footer: resources library navigation missing');
check(resources.includes('id="resource-grid"'), 'resources: filterable page registry missing');
for (const p of LANDING) {
  check(llms.includes(`](${SITE.url}/${p.slug})`), `llms.txt: missing /${p.slug}`);
  check(resources.includes(`href="/${p.slug}"`), `resources: missing /${p.slug}`);
}

// Page shape. The answer under the H1 aims for 40-60 words; a page with under 300 words of its own body is thin
// and belongs as a section of its hub page. Those counts are our own prose, so they only warn (her rule
// no-petty-tests); a missing answer or an empty body still fails.
const words = s => s.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').trim().split(/\s+/).filter(Boolean).length;
for (const p of LANDING) {
  const html = await read(p.slug + '.html');
  const answer = html.match(/<p class="answer">([\s\S]*?)<\/p>/)?.[1] || '';
  const n = words(answer);
  check(n > 0, `${p.slug}: no answer under the H1`);
  softMin(n, 30, `${p.slug}: answer under the H1 words (aim 40-60)`);
  softMax(n, 75, `${p.slug}: answer under the H1 words (aim 40-60)`);
  const body = (html.match(/<article class="lp-body">([\s\S]*?)<\/article>/)?.[1] || '').replace(/<section class="lp-offers"[\s\S]*?<\/section>/, '').replace(/<section class="related"[\s\S]*?<\/section>/, '').replace(/<p class="byline">[\s\S]*?<\/p>/, '');
  // On Pricing, the unique comparison and deliverables are rendered in the standalone
  // pricing card region rather than the conventional article section.
  const pricingContent = p.slug === 'pricing' ? (html.match(/<section class="pricing-cards"[\s\S]*?<\/section>/)?.[0] || '') : '';
  check(words(body + pricingContent) > 0, `${p.slug}: no body of its own`);
  softMin(words(body + pricingContent), 300, `${p.slug}: words of its own body (under 300 is thin; fold it into its hub page)`);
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
for (const slug of ['discover','ai-readiness-assessment','ai-roi-calculator','build-your-ai-team','ai-ecosystem-builder','ai-time-savings-audit','industry-ai-opportunity-audit']) { const page=await read(slug+'.html'); check(page.includes('growth-ui.js') && page.includes('diagnostic-form'), `${slug}: diagnostic engine/form missing`); check(page.includes('href="/blueprint"'),`${slug}: paid assessment CTA missing`); }

// The site CSP says style-src 'self': a style="..." attribute or a <style> block is refused by the browser (a console error on every such page, and the style is lost). Style belongs in /assets/*.css.
for (const f of (await readdir(dir, { recursive: true })).filter(f => f.endsWith('.html'))) {
  const html = await read(f);
  const inline = html.match(/<[a-z][^>]*\sstyle=["'][^"']*["']/i)?.[0] || (html.match(/<style[\s>]/i) ? '<style> block' : '');
  check(!inline, `${f}: inline style blocked by the CSP style-src 'self': ${inline.slice(0, 120)}`);
}

// The Ask Alex button is fixed bottom-right on every page: the footer keeps room under its last line so the button never covers the legal entity line or the Contact link (journeys scroll check, 23 Dec 2026).
const css = await read('assets/style.css');
check(/footer\{padding-bottom:(?:[5-9]|\d{2,})(?:\.\d+)?rem\}/.test(css), "assets/style.css: no footer padding-bottom of 5rem or more under the last footer line (the fixed Ask Alex button would sit on it)");
if (fail.length) { console.error(`check-pages: ${fail.length} problem(s)\n- ` + fail.join('\n- ')); process.exit(1); }
console.log(`check-pages: ${all.length} pages, ${locs.length} sitemap URLs, ${formPages.length} identical forms, protected sections 02–03 unchanged: pass`);
