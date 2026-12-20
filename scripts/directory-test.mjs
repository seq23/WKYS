// The AI workflow directory: every entry complete and honest, the pages built as a preview, and the
// "email me this" path (server/directory-email.mjs) safe against bots, bad input, outages and floods.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { ENTRIES, INDUSTRIES, KINDS } from '../site/directory-data.mjs';
import { entryText, related, findEntry, INDUSTRY_PAGES } from '../site/directory.mjs';
import { directoryEmail, SENT, SENT_CONFIRM, UNAVAILABLE } from '../server/directory-email.mjs';
import { HttpError } from '../server/funnel.mjs';
import { FLAGS } from '../site/flags.mjs';

// 1. Entries: complete, unique, real links, every target industry covered, no unbacked time or money claims.
const indIds = new Set(INDUSTRIES.map(([k]) => k)), kinds = new Set(KINDS.map(([k]) => k));
assert.ok(ENTRIES.length >= 40, `about 40 entries, got ${ENTRIES.length}`);
assert.equal(new Set(ENTRIES.map(e => e.slug)).size, ENTRIES.length, 'slugs unique');
for (const e of ENTRIES) {
  assert.match(e.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, e.slug);
  assert.ok(kinds.has(e.kind), `${e.slug}: kind`);
  assert.ok(e.ind.length && e.ind.every(i => indIds.has(i)), `${e.slug}: industries`);
  for (const k of ['title', 'summary', 'level', 'cost', 'watch']) assert.ok(typeof e[k] === 'string' && e[k].trim(), `${e.slug}: ${k}`);
  assert.ok(e.steps.length >= 3, `${e.slug}: at least 3 steps`);
  assert.ok(e.tools.length >= 1 && e.sources.length >= 1, `${e.slug}: tools and sources`);
  for (const [n, u] of [...e.tools, ...e.sources]) { assert.ok(n, `${e.slug}: link name`); assert.match(u, /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\//, `${e.slug}: ${u}`); }
  const words = [e.title, e.summary, ...e.steps].join(' ');
  assert.doesNotMatch(words, /\b(saves?|save)\s+(~?\d|up to)|\d+\s*(hrs?|hours?)\s*(\/|per|a)\s*(wk|week)|\$\d[\d,]*\s*(saved|a year)/i, `${e.slug}: no time or money saved figure without a basis`);
}
for (const [id, name] of INDUSTRIES.filter(([k]) => k !== 'any')) {
  const n = ENTRIES.filter(e => e.ind.includes(id));
  assert.ok(n.length >= 2, `${name}: at least 2 entries (has ${n.length})`);
  assert.ok(n.some(e => e.kind === 'stack'), `${name}: has a starter stack`);
}
for (const e of ENTRIES) assert.ok(related(e).length >= 1, `${e.slug}: has a related entry`);
const sample = entryText(findEntry('missed-call-text-back'), 'https://x.test');
assert.match(sample, /How to set it up:\n1\. /); assert.match(sample, /https:\/\/x\.test\/directory\/missed-call-text-back\//);

// 2. Built pages: one per entry plus the hub, each with its share image. Public since her yes (18 Dec 2026):
// indexable, in sitemap.xml and llms.txt, and linked from every target-industry page.
assert.equal(FLAGS.directoryPublic, true, 'directory is public (her yes 18 Dec 2026)');
if (existsSync('public/directory.html')) {
  const hub = await readFile('public/directory.html', 'utf8'), sitemap = await readFile('public/sitemap.xml', 'utf8');
  const llms = await readFile('public/llms.txt', 'utf8');
  assert.doesNotMatch(hub, /noindex/); assert.match(hub, /<link rel="canonical" href="https:\/\/wekeepyouspry\.com\/directory">/);
  assert.match(hub, /data-filter-kind="workflow"/, 'big type buttons'); assert.match(hub, /<select data-filter-ind>/, 'industry is a dropdown');
  // Her words 18 Dec 2026: "having this hardcoded # on the page is stupid". No count of one-pagers in any copy.
  const copy = h => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  const n = String(ENTRIES.length), nk = KINDS.map(([k]) => String(ENTRIES.filter(e => e.kind === k).length));
  for (const [name, text] of [['hub', copy(hub)], ['llms.txt', llms], ['industry block', copy(await readFile('public/ai-for-construction.html', 'utf8'))]])
    assert.doesNotMatch(text, new RegExp(`\\b(${[n, ...nk].join('|')})\\s+(free\\s+)?(plain-English\\s+)?(one-pagers|AI workflows|workflows|entries)\\b|See all \\d+`, 'i'), `${name}: no entry count in the copy`);
  assert.doesNotMatch(hub, /<b>\d+<\/b><\/button>/, 'no counts on the type buttons');
  assert.doesNotMatch(hub, /data-filter-ind="/, 'no industry buttons (her words: "i dont want those industry buttons")');
  for (const e of ENTRIES) { assert.ok(sitemap.includes(`https://wekeepyouspry.com/directory/${e.slug}/`), `${e.slug}: in sitemap`); assert.ok(llms.includes(`/directory/${e.slug}/`), `${e.slug}: in llms.txt`); }
  for (const [slug] of Object.entries(INDUSTRY_PAGES)) assert.match(await readFile(`public/${slug}.html`, 'utf8'), /class="growth-panel dir-industry"/, `${slug}: links its one-pagers`);
  assert.equal(Object.keys(INDUSTRY_PAGES).length, INDUSTRIES.length - 1, 'every target industry page is mapped');
  assert.equal((hub.match(/class="dir-card"/g) || []).length, ENTRIES.length, 'hub lists every entry');
  for (const e of ENTRIES) {
    const html = await readFile(`public/directory/${e.slug}/index.html`, 'utf8');
    assert.ok(html.includes(`/assets/directory/${e.slug}.png`), `${e.slug}: share image in head`);
    assert.ok(html.includes('data-dir-email') && html.includes('name="bot-field"'), `${e.slug}: email box with honeypot`);
    assert.ok(html.includes('"@type":"HowTo"'), `${e.slug}: HowTo JSON-LD`);
    assert.ok(html.includes('data-dir-share') && html.includes('linkedin.com/sharing'), `${e.slug}: share buttons`);
    assert.ok(!html.includes('noindex') && html.includes(`<link rel="canonical" href="https://wekeepyouspry.com/directory/${e.slug}/">`), `${e.slug}: indexable`);
    assert.ok(existsSync(`assets/directory/${e.slug}.png`), `${e.slug}: image file`);
  }
} else console.log('directory-test: public/ not built; page checks skipped (run npm run build first)');

// 3. The email path.
const env = { SPRY_FUNNEL_ENABLED: 'true', SPRY_COMMERCIAL_ENABLED: 'true', SPRY_RESEND_KEY: 'k', SPRY_EMAIL_FROM: 'f@x.test' };
const id = '11111111-2222-4333-8444-555555555555';
const req = (body, { origin = 'https://wekeepyouspry.com', method = 'POST', type = 'application/json' } = {}) => new Request('https://wekeepyouspry.com/api/directory-email', { method, headers: { Origin: origin, 'content-type': type }, body: method === 'POST' ? JSON.stringify(body) : undefined });
const fake = (over = {}) => { const calls = []; return { calls, deps: { db: () => 'db', publicRate: async () => calls.push('rate'), capture: async (_e, b, kind) => { calls.push(['capture', b, kind]); return 'cid'; }, mail: async (_e, to, subject, text, key, _h, html) => { calls.push(['mail', to, subject, text, key, html]); return 'mid'; }, optin: async (_e, _c, c) => calls.push(['optin', c.id]), ...over } }; };
const run = async (body, opts, f = fake(), e = env) => { const r = await directoryEmail(req(body, opts), e, f.deps); return { status: r.status, body: await r.json(), calls: f.calls }; };
const good = { id, email: ' Owner@Example.com ', slug: 'missed-call-text-back', marketing: false };

let r = await run(good);
assert.equal(r.status, 200); assert.equal(r.body.message, SENT);
assert.deepEqual(r.calls.map(c => Array.isArray(c) ? c[0] : c), ['rate', 'capture', 'mail'], 'rate limit, save, send; no opt-in');
const [, saved, kind] = r.calls[1]; assert.equal(kind, 'directory_reader', 'saved as a directory reader, never a Blueprint inquiry'); assert.equal(saved.one_pager, 'missed-call-text-back'); assert.equal(saved.budget, undefined); assert.equal(saved.goals, undefined); assert.equal(saved.email, 'owner@example.com'); assert.equal(saved.marketing, false); assert.equal(saved.attribution.utm_source, 'directory'); assert.equal(saved.attribution.utm_campaign, 'missed-call-text-back');
const [, to, subject, text, key, html] = r.calls[2]; assert.match(html || '', /<!doctype html>/i, 'branded html email'); assert.match(html, /href="https:\/\/wekeepyouspry\.com\/directory\/missed-call-text-back\/"/, 'a real button to the page'); assert.match(html, /Watch out for:/); assert.match(html, /<ol /, 'setup steps are a numbered list'); assert.ok((html.match(/<ul /g) || []).length >= 2, 'tools and sources are bullet lists'); assert.ok(!/<br>https?:/.test(html), 'no bare run-on web address'); assert.equal(to, 'owner@example.com'); assert.match(subject, /Text back every missed call/); assert.match(text, /Watch out for:/); assert.equal(key, id, 'idempotency key is the request id');

r = await run({ ...good, marketing: true });
assert.equal(r.body.message, SENT_CONFIRM); assert.deepEqual(r.calls.at(-1), ['optin', 'cid'], 'ticked box starts the double opt-in');
r = await run({ ...good, marketing: 'yes' }); assert.equal(r.calls.some(c => c[0] === 'optin'), false, 'only a real true opts in');

r = await run({ ...good, 'bot-field': 'x' }); assert.equal(r.status, 200); assert.equal(r.calls.length, 0, 'honeypot: looks sent, does nothing');
for (const bad of [{ ...good, email: 'nope' }, { ...good, slug: 'not-a-slug' }, { ...good, id: 'x' }, [1], null]) { r = await run(bad); assert.equal(r.status, 400); assert.equal(r.calls.length, 0); }
r = await run(good, { origin: 'https://evil.test' }); assert.equal(r.status, 403);
r = await run(good, { type: 'text/plain' }); assert.equal(r.status, 415);
r = await run(good, { method: 'GET' }); assert.equal(r.status, 405);
for (const off of [{ ...env, SPRY_FUNNEL_ENABLED: 'false' }, { ...env, SPRY_COMMERCIAL_ENABLED: undefined }, { ...env, SPRY_RESEND_KEY: '' }]) { r = await run(good, undefined, fake(), off); assert.equal(r.status, 503); assert.equal(r.body.message, UNAVAILABLE); assert.equal(r.calls.length, 0); }
r = await run(good, undefined, fake({ publicRate: async () => { throw new HttpError(429, 'Too many requests. Please wait 5 minutes and try again.'); } }));
assert.equal(r.status, 429); assert.match(r.body.message, /wait 5 minutes/);
let f = fake({ mail: async () => { throw new HttpError(502, 'down'); } }); r = await run({ ...good, marketing: true }, undefined, f);
assert.equal(r.status, 502); assert.equal(r.body.ok, false); assert.equal(f.calls.some(c => c[0] === 'optin'), false, 'no opt-in when the email failed');
f = fake({ capture: async () => { throw new Error('db down'); } }); r = await run(good, undefined, f);
assert.equal(r.status, 502); assert.equal(f.calls.some(c => c[0] === 'mail'), false, 'nothing sent when the save failed');
console.log(`directory-test: ${ENTRIES.length} entries, pages and email path passed`);

// 4. The subdomain: directory.wekeepyouspry.com/ redirects to the hub; every other host passes through.
{ const { onRequest, DIRECTORY_HOST } = await import('../functions/_middleware.js');
  const routes = JSON.parse(await readFile('_routes.json', 'utf8'));
  assert.ok(routes.include.includes('/') && routes.include.includes('/api/*'), '_routes sends / and /api/* to functions');
  const r = await onRequest({ request: new Request(`https://${DIRECTORY_HOST}/?utm_source=x`), next: () => 'next' });
  assert.equal(r.status, 301); assert.equal(r.headers.get('Location'), 'https://wekeepyouspry.com/directory?utm_source=x');
  assert.equal(await onRequest({ request: new Request('https://wekeepyouspry.com/'), next: () => 'next' }), 'next');
  assert.equal(await onRequest({ request: new Request('https://wekeepyouspry.com/api/inquiry'), next: () => 'next' }), 'next'); }
console.log('directory-test: subdomain redirect passed');

// 5. Readers are their own kind in the database (her questions 18 Dec 2026: "where do the emails go?", "do i get a
// notification on all of it?"): the real capture() sends kind directory_reader with only the one-pager, the newsletter
// choice and attribution; the migration keeps them out of inquiry emails and the pipeline, and the founder lane claims them.
{ const { capture, stages } = await import('../server/funnel.mjs');
  const sent = []; const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => { sent.push([String(u), JSON.parse(o.body)]); return new Response(JSON.stringify('c0ffee00-0000-4000-8000-000000000000'), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
  try { await capture({ SPRY_FUNNEL_ENABLED: 'true', SPRY_SUPABASE_URL: 'https://lbjpyzdeialdzookrcyy.supabase.co', SPRY_FUNNEL_SERVICE_KEY: 'k' }, { id: 'c0ffee00-0000-4000-8000-000000000001', email: 'a@b.co', name: 'Directory reader', company: '', one_pager: 'missed-call-text-back', consent: true, marketing: true, attribution: { utm_source: 'directory' } }, 'directory_reader'); }
  finally { globalThis.fetch = realFetch; }
  const [[url, body]] = sent.filter(([u]) => u.endsWith('/rpc/spry_capture'));
  assert.ok(url && body.p_kind === 'directory_reader', 'capture sends the reader kind');
  assert.deepEqual(Object.keys(body.p_payload).sort(), ['attribution', 'marketing', 'one_pager'], 'reader payload holds only the one-pager, the newsletter choice and attribution');
  assert.ok(stages.includes('directory_reader'), 'the founder pipeline knows the reader stage');
  const sql = await readFile('supabase/directory-reader.sql', 'utf8');
  assert.match(sql, /p_kind not in \('inquiry','profile','directory_reader'\)/);
  assert.match(sql, /when p_kind='directory_reader' then 'directory_reader'/, 'new readers get their own stage');
  assert.match(sql, /set stage='new_inquiry' where id=cid and p_kind='inquiry' and stage='directory_reader'/, 'a reader who inquires moves up');
  assert.equal((sql.match(/'p3_operational_escalation','directory_reader'/g) || []).length, 2, 'the founder lane fails and claims reader notices');
  const inv = await import('./activation/acceptance-inventory.mjs');
  assert.ok(inv.additiveMigrations.some(([f, file]) => f === 'directory_reader' && file === 'directory-reader.sql') && inv.smokeFixtures.includes('directory-reader-smoke.sql') && / as directory_reader\b/.test(inv.schemaProbeSQL), 'migration listed, smoked and probed');
}
console.log('DIRECTORY_READER_PASS');

// 6. Plain words for owners who are not technical (her words 18 Dec 2026: "make sure this page speaks to people who
// run businesses who are non technical"), a start-here guide and question links for searchers, and the directory's
// own dark look ("style the directory differently than the main site ... dark mode").
{ const { wordsFor, entryText: text } = await import('../site/directory.mjs');
  const { GLOSSARY, QUESTIONS, START_HERE } = await import('../site/directory-data.mjs');
  const known = new Set(GLOSSARY.flatMap(([t]) => t));
  for (const e of ENTRIES) for (const [n] of e.tools) assert.ok(known.has(n), `${e.slug}: tool "${n}" has no plain-words line`);
  assert.ok(wordsFor(findEntry('missed-call-text-back')).some(([t]) => /Zapier/.test(t)), 'a page naming Zapier explains it');
  assert.match(text(findEntry('missed-call-text-back'), 'https://x.test'), /Words on this page:\n- .*Zapier/, 'the email carries the same plain words');
  assert.ok(START_HERE.every(s => findEntry(s)?.level === 'Beginner'), 'start-here picks are the easy ones');
  if (existsSync('public/directory.html')) {
    const hub = await readFile('public/directory.html', 'utf8'), start = await readFile('public/directory/start-here/index.html', 'utf8');
    const one = await readFile('public/directory/missed-call-text-back/index.html', 'utf8'), sitemap = await readFile('public/sitemap.xml', 'utf8'), llms = await readFile('public/llms.txt', 'utf8');
    for (const [n, h] of [['hub', hub], ['start', start], ['one-pager', one]]) {
      assert.match(h, /<body class="dir-dark">/, `${n}: the directory's own dark look`);
      assert.doesNotMatch(h.replace(/<script[\s\S]*?<\/script>/g, ''), />\s*(Beginner|Intermediate)\s*</, `${n}: skill shown in plain words, not Beginner/Intermediate`);
    }
    assert.match(hub, /New to AI\? Start here/); assert.match(hub, /href="\/directory\/start-here\/"/); assert.match(hub, /data-filter-text/, 'search box');
    assert.match(one, /Words on this page/); assert.match(one, /Skill needed<\/dt><dd>No tech skills needed/);
    assert.match(start, /"@type":"FAQPage"/); assert.doesNotMatch(start, /noindex/);
    assert.match(sitemap, /\/directory\/start-here\//); assert.match(llms, /directory\/start-here\//);
    for (const [, href] of QUESTIONS) { assert.ok(hub.includes(`href="${href}"`), `hub links ${href}`); assert.ok(existsSync(`public${href}.html`) || existsSync(`public${href}/index.html`), `question page ${href} is built`); }
    for (const slug of Object.keys(INDUSTRY_PAGES)) assert.ok(hub.includes(`href="/${slug}"`), `hub links the ${slug} guide`);
  }
}
// The footer links the directory under Resources as its own card (her ask, 18 Dec 2026), on every page.
{const { footer } = await import('../site/render.mjs');const f=footer(false);
 const res=f.slice(f.indexOf('<h2>Resources</h2>'));assert.ok(f.includes('<h2>Resources</h2>'));
 assert.match(res.slice(0,res.indexOf('</div>')),/<a class="foot-dir" href="\/directory" data-footer-directory>/,'the directory card sits in the Resources column');
 assert.match(f,/foot-dir-tag">Free</,'it is marked free');
 const css=await readFile(new URL('../assets/style.css',import.meta.url),'utf8');assert.match(css,/a\.foot-dir\{[^}]*border:1px solid var\(--lime\)/,'it is styled apart from the article links');}
console.log('DIRECTORY_PLAIN_WORDS_PASS');
