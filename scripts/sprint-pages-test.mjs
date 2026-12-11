// The readiness pages (11 Dec 2026): the price guide and the three setup questions are live; the two
// readiness-sprint pages sit behind ONE switch (site/flags.mjs sprintPages). Proves, on real builds:
// off = the sprint pages are not built and appear in no sitemap, llms.txt, /resources or link anywhere;
// on = both are built with canonical, title, meta and FAQPage JSON-LD, listed in sitemap and llms.txt.
// Also pins counsel's safety lines (legal text is pinned word for word by rule): no "same as"/"equivalent
// to" a sprint, the Blueprint's missing interviews and workshops stated, and no page saying how a Blueprint
// is made. Leaves public/ as the committed build (site/flags.mjs as it stands).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FLAGS } from '../site/flags.mjs';

const SPRINT = ['ai-readiness-sprint-vs-ai-blueprint', 'what-does-an-ai-readiness-sprint-include'];
const LIVE = ['ai-readiness-assessment-cost', 'how-to-set-up-chatgpt-or-claude-for-an-insurance-agency', 'ai-acceptable-use-policy-template-for-a-small-business', 'how-to-set-up-chatgpt-for-an-accounting-firm'];
const URL = 'https://wekeepyouspry.com/';

const build = flag => execFileSync(process.execPath, ['scripts/build.mjs'], { env: { ...process.env, WKYS_FLAG_SPRINT_PAGES: flag }, stdio: 'pipe' });
const read = f => readFileSync(join('public', f), 'utf8');
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const htmlFiles = () => walk('public').filter(f => f.endsWith('.html'));

function schemaOf(html) {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m, 'page has JSON-LD');
  const ld = JSON.parse(m[1]);
  return (ld['@graph'] || [ld]);
}
function assertIndexable(slug) {
  const html = read(`${slug}.html`);
  assert.match(html, new RegExp(`<link rel="canonical" href="${URL}${slug}">`), `${slug}: canonical`);
  assert.match(html, /<title>[^<]{20,}<\/title>/, `${slug}: title`);
  assert.match(html, /<meta name="description" content="[^"]{50,}"/, `${slug}: meta description`);
  assert.doesNotMatch(html, /name="robots" content="[^"]*noindex/, `${slug}: indexable`);
  const faq = schemaOf(html).find(n => n['@type'] === 'FAQPage');
  assert.ok(faq && faq.mainEntity.length >= 3, `${slug}: FAQPage JSON-LD with its questions`);
  assert.match(html, /<p class="answer">[^<]{80,}/, `${slug}: answer first`);
  return html;
}
const HOW_MADE = /Blueprints?\b[^.]{0,80}\b(written|generated|drafted|produced|made) (by|with) (an? )?(AI|model|Claude|GPT|ChatGPT|Gemini)|\b(AI|Claude|GPT|Gemini)[- ](written|generated|drafted) Blueprint/i;
const text = html => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

try {
  // ---- ON: both sprint pages exist, indexable, listed and linked from the price guide.
  build('on');
  const sitemapOn = read('sitemap.xml'), llmsOn = read('llms.txt');
  for (const slug of SPRINT) {
    assertIndexable(slug);
    assert.ok(sitemapOn.includes(`<loc>${URL}${slug}</loc>`), `on: ${slug} in sitemap`);
    assert.ok(llmsOn.includes(`(${URL}${slug})`), `on: ${slug} in llms.txt`);
    assert.ok(read('ai-readiness-assessment-cost.html').includes(`href="/${slug}"`), `on: price guide links ${slug}`);
  }
  // Counsel's lines on the comparison (pinned: legal text).
  const vs = text(read('ai-readiness-sprint-vs-ai-blueprint.html'));
  const inc = text(read('what-does-an-ai-readiness-sprint-include.html'));
  for (const [slug, t] of [['vs', vs], ['include', inc]]) {
    assert.match(t, /covers the same eight deliverables/, `${slug}: uses counsel's wording`);
    assert.match(t, /no live interviews or workshops/, `${slug}: says plainly the Blueprint has no live interviews or workshops`);
  }
  for (const t of [vs, inc]) assert.doesNotMatch(t, HOW_MADE, 'sprint pages never say how a Blueprint is made');
  assert.doesNotMatch(vs + inc, /same as|equivalent to/i, 'sprint pages never say same as or equivalent to');
  assert.match(vs, /\$10,000–\$50,000/, 'vs: sprint price on the first screen');
  assert.match(vs, /read 11 December 2026/, 'vs: sprint price is sourced and dated');
  for (const n of ['Current-state read', 'Ranked use cases', 'Data and tool readiness', 'Risk and an AI use policy', 'Owners and adoption', '30/60/90-day roadmap', 'Business case per workflow', 'Tool picks with setup']) assert.ok(vs.includes(n) && inc.includes(n), `both pages list the deliverable ${n}`);
  // ---- OFF: the switch forced off, whatever site/flags.mjs says.
  build('off');

for (const slug of SPRINT) {
  assert.ok(!existsSync(join('public', `${slug}.html`)), `off: ${slug} is not built`);
  assert.ok(!read('sitemap.xml').includes(slug), `off: ${slug} not in sitemap`);
  assert.ok(!read('llms.txt').includes(slug), `off: ${slug} not in llms.txt`);
}
const leaks = htmlFiles().filter(f => SPRINT.some(s => readFileSync(f, 'utf8').includes(`/${s}`)));
assert.deepEqual(leaks, [], 'off: no built page links to a switched-off page');

// ---- The live pages: indexable, schema, listed, linked from the Blueprint page and the FAQ.
const sitemap = read('sitemap.xml'), llms = read('llms.txt');
for (const slug of LIVE) {
  const t = text(assertIndexable(slug));
  assert.ok(sitemap.includes(`<loc>${URL}${slug}</loc>`), `${slug} in sitemap`);
  assert.ok(llms.includes(`(${URL}${slug})`), `${slug} in llms.txt`);
  // No sprint-equivalence claim on a live page (counsel: only after the paid TEST batch, on the switched-off pages).
  assert.doesNotMatch(t, /same (eight|8) deliverables|same as (a|an) (ai )?(readiness )?sprint|equivalent to/i, `${slug}: no sprint-equivalence claim`);
}
for (const f of ['faq.html', 'ai-opportunity-assessment.html']) assert.ok(read(f).includes('href="/ai-readiness-assessment-cost"'), `${f} links the price guide`);

// Every price row on the guide names its public source; the read date is on the page.
const guide = read('ai-readiness-assessment-cost.html');
const table = guide.match(/<h2>Published prices in 2026<\/h2>[\s\S]*?<\/table>/)[0];
const rows = [...table.matchAll(/<tr><th scope="row">[\s\S]*?<\/tr>/g)].map(m => m[0]);
assert.ok(rows.length >= 4, 'price table has its rows');
for (const r of rows) assert.match(r, /<a href="https:\/\/[^"]+" rel="noopener">/, `price row has a source link: ${text(r).slice(0, 60)}`);
assert.match(text(table), /read 11 December 2026/, 'price table states the date the sources were read');

// Never says how a Blueprint is made (wkys brain, 5 Dec 2026), on any page this change adds.
for (const slug of LIVE) assert.doesNotMatch(text(read(`${slug}.html`)), HOW_MADE, `${slug}: never says how a Blueprint is made`);

} finally {
  build(''); // leave public/ as the shipped build (site/flags.mjs as committed)
}
console.log(`sprint pages test passed (committed switch: ${FLAGS.sprintPages ? 'ON' : 'off'}): switch off hides ${SPRINT.length} pages everywhere; on builds them with schema; ${LIVE.length} live pages indexed and linked`);
