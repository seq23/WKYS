// The AI workflow directory: every entry complete and honest, the pages built as a preview, and the
// "email me this" path (server/directory-email.mjs) safe against bots, bad input, outages and floods.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { ENTRIES, INDUSTRIES, KINDS } from '../site/directory-data.mjs';
import { entryText, entryTitle, related, findEntry, INDUSTRY_PAGES } from '../site/directory.mjs';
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
// Every search title carries the site name, whole: a long one needs a shorter seoTitle, not a cut.
for (const e of ENTRIES) assert.ok(entryTitle(e).startsWith(`${e.seoTitle || e.title} | `), `${e.slug}: search title is cut or unnamed ("${entryTitle(e)}"); give it a shorter seoTitle`);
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
    assert.match(one, /What do the words on this page mean\?/); assert.match(one, /Skill needed<\/dt><dd>No tech skills needed/);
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

// 7. Unsubscribe link in the guide email, and ticked readers saved in PumpGTM for review (her yes, 22 Dec 2026).
{ const F = await import('../server/directory-followup.mjs'), { publicCommercial } = await import('../server/commercial.mjs');
  const site = 'https://wekeepyouspry.com', cid = 'c0ffee00-0000-4000-8000-000000000000';
  const full = { ...env, SPRY_AUTOMATION_TOKEN: 'a'.repeat(40), SPRY_SUPABASE_URL: 'https://lbjpyzdeialdzookrcyy.supabase.co', SPRY_FUNNEL_SERVICE_KEY: 'k' };
  const token = await F.guideUnsubToken(full, cid);
  assert.ok(F.isGuideToken(token) && token.length <= 80, 'the preferences page accepts tokens up to 80 characters');
  assert.equal(token, await F.guideUnsubToken(full, cid), 'same link on a retry, so the email body matches its idempotency key');

  // The real email: link in the text and the HTML, one-click header, address; the guide itself is unchanged.
  const sent = []; const capture = async () => cid; const mail = async (_e, to, _s, text, _k, headers, html) => { sent.push({ to, text, headers, html }); return 'mid'; };
  const deps = { ...fake().deps, capture, mail, sendGuideSignup: async () => { throw new Error('not expected'); } };
  let out = await directoryEmail(req(good), full, deps); assert.equal(out.status, 200);
  const link = `${site}/marketing-preferences?unsubscribe=${token}`;
  assert.ok(sent[0].text.includes(`\n\nUnsubscribe: ${link}\n`) && sent[0].text.endsWith('3055 Lombard St #471024, San Francisco, CA 94147'), sent[0].text.slice(-250));
  assert.ok(sent[0].html.includes(`href="${link}"`) && /Unsubscribe from optional updates/.test(sent[0].html), 'link in the HTML footer');
  assert.deepEqual(sent[0].headers, { 'List-Unsubscribe': `<${site}/api/funnel/marketing/unsubscribe?token=${token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });

  // A small in-memory stand-in for the three tables the opt-out touches.
  const table = (over = {}) => { const t = { contact: { id: cid, service_email_opt_out: false }, pref: null, jobs: 'queued', ...over };
    t.call = async (path, method = 'GET', body, prefer = '') => { const [name] = path.replace('/rest/v1/', '').split('?');
      if (name === 'spry_contacts') return t.contact ? [t.contact] : [];
      if (name === 'spry_marketing_preferences') {
        if (method === 'POST') { assert.match(prefer, /ignore-duplicates/); if (t.pref) return []; t.pref = { ...body }; return [t.pref]; }
        if (method === 'PATCH') { assert.match(path, /unsubscribed_at=is\.null/); if (t.pref && !t.pref.unsubscribed_at) { Object.assign(t.pref, body); return [t.pref]; } return []; }
        return t.pref ? [t.pref] : []; }
      if (name === 'spry_marketing_jobs') { assert.equal(method, 'PATCH'); assert.match(path, /state=eq\.queued/); t.jobs = body.state; return []; }
      throw new Error('unexpected ' + path); };
    return t; };
  const press = (t, tok = token, origin = site) => publicCommercial(full, t.call, new Request(site + '/api/funnel/marketing/preferences', { method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ action: 'unsubscribe', token: tok }) }), 'marketing/preferences');
  const oneClick = (t, tok = token) => publicCommercial(full, t.call, new Request(`${site}/api/funnel/marketing/unsubscribe?token=${tok}`, { method: 'POST' }), 'marketing/unsubscribe');
  for (const go of [press, oneClick]) {
    let t = table(); assert.equal((await go(t)).status, 200); assert.ok(t.pref.unsubscribed_at && t.pref.contact_id === cid, 'no record yet: the opt-out is saved'); assert.equal(t.jobs, 'skipped', 'queued emails stop');
    const first = t.pref.unsubscribed_at; await go(t); assert.equal(t.pref.unsubscribed_at, first, 'pressing again keeps the first date');
    t = table({ pref: { contact_id: cid, confirmed_at: 'x', unsubscribed_at: null } }); await go(t); assert.ok(t.pref.unsubscribed_at && t.pref.confirmed_at === 'x', 'a confirmed subscriber is opted out too');
    t = table({ contact: null }); assert.equal((await go(t)).status, 200); assert.equal(t.pref, null, 'a deleted contact: nothing to record');
    t = table(); const forged = token.slice(0, -1) + (token.endsWith('0') ? '1' : '0');
    await assert.rejects(() => go(t, forged), /Invalid token/); await assert.rejects(() => go(t, 'c0ffee00-0000-4000-8000-000000000001' + token.slice(36)), /Invalid token/, 'one reader cannot opt out another'); assert.equal(t.pref, null);
  }
  await assert.rejects(() => press(table(), token, 'https://evil.test'), /Invalid origin/);

  // An opted-out reader still gets the guide they ask for.
  const before = sent.length; out = await directoryEmail(req(good), full, { ...deps, db: () => table({ pref: { unsubscribed_at: 'x' } }).call }); assert.equal(out.status, 200); assert.equal(sent.length, before + 1);

  // PumpGTM: only ticked readers, only the listed fields, only once the guide is sent.
  const who = { id, contact: cid, email: 'owner@example.com' }, keyed = { ...full, SPRY_PUMPGTM_KEY: 'test-key' };
  const realFetch = globalThis.fetch, realError = console.error; let posts = [], logs = [], answer = async () => Response.json({ ok: true });
  globalThis.fetch = async (u, o) => { posts.push([String(u), o]); return answer(u, o); }; console.error = (...a) => logs.push(a.join(' '));
  try {
    assert.equal(await F.sendGuideSignup(full, table().call, who), 'off'); assert.equal(posts.length, 0, 'no key: does nothing');
    assert.equal(await F.sendGuideSignup(keyed, table().call, who), 'sent'); assert.equal(posts.length, 1);
    assert.equal(posts[0][0], 'https://app.pumpgtm.com/api/v1/plays/1dc9a8ce-b374-4e8e-ae2b-c417bffd373d/webhook'); assert.equal(posts[0][1].headers.Authorization, 'Bearer test-key');
    assert.deepEqual(JSON.parse(posts[0][1].body), { eventId: 'wkys-directory-' + id, expectedRevision: 1, email: 'owner@example.com', dryRun: false });
    await F.sendGuideSignup({ ...keyed, SPRY_PUMPGTM_DRY_RUN: 'true' }, table().call, who); assert.equal(JSON.parse(posts[1][1].body).dryRun, true);
    posts = [];
    for (const t of [table({ pref: { unsubscribed_at: 'x' } }), table({ pref: { suppressed_at: 'x' } }), table({ contact: { service_email_opt_out: true } }), table({ contact: null })]) assert.equal(await F.sendGuideSignup(keyed, t.call, who), 'opted_out');
    assert.equal(await F.sendGuideSignup(keyed, async () => { throw new Error('db down'); }, who), 'failed', 'opt-out unknown: not sent'); assert.equal(posts.length, 0);
    logs = [];
    for (const a of [async () => new Response('owner@example.com test-key', { status: 409 }), async () => { throw new TypeError('network owner@example.com'); }]) { answer = a; assert.equal(await F.sendGuideSignup(keyed, table().call, who), 'failed'); }
    assert.equal(logs.length, 2); assert.match(logs[0], /PUMPGTM_SIGNUP_FAILED .*409/); assert.ok(logs.every(l => !/owner@|test-key/.test(l)), 'no address or key in the log');
  } finally { globalThis.fetch = realFetch; console.error = realError; }

  let seen = []; const signup = async (_e, _c, w) => { seen.push(w); };
  await directoryEmail(req(good), full, { ...deps, sendGuideSignup: signup }); assert.equal(seen.length, 0, 'box not ticked: nothing goes to PumpGTM');
  await directoryEmail(req({ ...good, marketing: true }), full, { ...deps, sendGuideSignup: signup }); assert.deepEqual(seen, [who]);
  seen = []; out = await directoryEmail(req({ ...good, marketing: true }), full, { ...deps, sendGuideSignup: signup, mail: async () => { throw new HttpError(502, 'down'); } }); assert.equal(out.status, 502); assert.equal(seen.length, 0, 'guide not sent: no signup');
  out = await directoryEmail(req({ ...good, marketing: true }), full, { ...deps, sendGuideSignup: async () => { throw new Error('boom'); } }); assert.equal(out.status, 200); assert.equal((await out.json()).message, SENT_CONFIRM, 'PumpGTM trouble never reaches the reader');
  const later = []; out = await directoryEmail(req({ ...good, marketing: true }), full, { ...deps, sendGuideSignup: () => new Promise(() => {}) }, p => later.push(p)); assert.equal(out.status, 200); assert.equal(later.length, 1, 'a PumpGTM that never answers does not hold up the form');
}
console.log('DIRECTORY_FOLLOWUP_PASS');

// 8. The newsletter box (her yes, 22 Dec 2026): a ticked reader gets the promised confirmation. The real tick runs here
// against an in-memory stand-in, with the database's own claim rule (spry_confirmation_claim) written out.
{ const F = await import('../server/directory-followup.mjs'), { publicCommercial, confirmationTick, hash } = await import('../server/commercial.mjs');
  const site = 'https://wekeepyouspry.com', cid = 'c0ffee00-0000-4000-8000-000000000000', ago = ms => new Date(Date.now() - ms).toISOString(), DAY = 86400000;
  const full = { ...env, SPRY_AUTOMATION_TOKEN: 'a'.repeat(40), SPRY_RESEND_WEBHOOK_SECRET: 'whsec_x', SPRY_SUPABASE_URL: 'https://lbjpyzdeialdzookrcyy.supabase.co', SPRY_FUNNEL_SERVICE_KEY: 'k' };
  const store = (pref = null, job = null, today = 0) => { const t = { pref, job, series: null };
    const hit = q => t.pref && ['confirmed_at', 'unsubscribed_at', 'suppressed_at'].every(k => q.get(k) !== 'is.null' || !t.pref[k]) && (!q.get('consent_at')?.startsWith('eq.') || q.get('consent_at') === 'eq.' + t.pref.consent_at);
    t.call = async (path, method = 'GET', body, prefer = '') => { const u = new URL('https://x' + path), name = u.pathname.split('/').pop(), q = u.searchParams;
      if (name === 'spry_marketing_preferences') {
        if (method === 'POST') { assert.match(prefer, /ignore-duplicates/); if (t.pref) return []; t.pref = { ...body }; return [t.pref]; }
        if (method === 'PATCH') { if (!hit(q)) return []; Object.assign(t.pref, body); return [t.pref]; }
        if (q.get('consent_at')) return Array.from({ length: today }, () => ({}));
        return t.pref ? [t.pref] : []; }
      if (name === 'spry_confirmation_claim') { const p = t.pref; if (!p || p.confirmed_at || p.unsubscribed_at || p.suppressed_at || !(Date.parse(p.consent_at) > Date.now() - 7 * DAY)) return [];
        t.job ||= { contact_id: cid, state: 'queued', attempts: 0 }; if (t.job.state !== 'queued') return []; Object.assign(t.job, { state: 'running', attempts: t.job.attempts + 1, lease_id: 'l' }); return [{ ...t.job }]; }
      if (name === 'spry_confirmation_jobs') { if (q.get('state') === 'neq.running' && t.job?.state === 'running') return []; if (!t.job) return []; Object.assign(t.job, body); return [t.job]; }
      if (name === 'spry_marketing_confirm') { if (!t.pref || t.pref.confirmation_hash !== body.p_hash || t.pref.unsubscribed_at) return false; Object.assign(t.pref, { confirmed_at: ago(0), confirmation_hash: null, unsubscribe_token: body.p_unsubscribe }); t.series ||= Array(6).fill('queued'); /* on conflict do nothing */ return true; }
      if (name === 'spry_marketing_jobs') { const from = q.get('state').slice(3), step = q.get('step')?.slice(3); t.series = t.series?.map((s, i) => s === from && (step === undefined || +step === i) ? body.state : s) || null; return []; }
      if (name === 'spry_contacts') return [{ id: cid, email: 'owner@example.com', service_email_opt_out: false }];
      if (name === 'spry_commercial_settings') return [{ marketing_enabled: true }];
      if (name === 'spry_automation_settings') return [{ paused: false, email_enabled: true }];
      throw new Error('unexpected ' + path); };
    return t; };
  const mails = [], realFetch = globalThis.fetch; globalThis.fetch = async (u, o) => { assert.equal(String(u), 'https://api.resend.com/emails'); mails.push(JSON.parse(o.body)); return Response.json({ id: 'm' + mails.length }); };
  const prefs = (t, action, token) => publicCommercial(full, t.call, new Request(site + '/api/funnel/marketing/preferences', { method: 'POST', headers: { Origin: site }, body: JSON.stringify({ action, token }) }), 'marketing/preferences').then(r => r.json());
  const form = (t, marketing) => directoryEmail(req({ ...good, marketing }), full, { db: () => t.call, publicRate: async () => {}, capture: async () => cid, mail: async () => 'mid', sendGuideSignup: async () => {}, optin: F.guideOptin });
  try {
    // Tick, get the email, confirm: subscribed, series queued.
    let t = store(); assert.equal((await form(t, true)).status, 200); assert.ok(t.pref.consent_at && !t.pref.confirmed_at, 'consent saved, not yet subscribed'); assert.equal(mails.length, 0);
    assert.equal((await confirmationTick(full, t.call)).state, 'done'); assert.equal(mails.length, 1); assert.deepEqual(mails[0].to, ['owner@example.com']); assert.match(mails[0].subject, /Please confirm/);
    const token = mails[0].text.match(/confirm=([0-9a-f]+)/)[1]; assert.equal(await hash(token), t.pref.confirmation_hash);
    assert.deepEqual(await prefs(t, 'confirm', token), { ok: true }); assert.ok(t.pref.confirmed_at && t.series.every(s => s === 'queued'), 'confirming joins the newsletter');
    assert.equal(await F.guideOptin(full, t.call, { id: cid }), false, 'already subscribed: no second confirmation');
    // Not ticked: nothing recorded, nothing sent.
    t = store(); await form(t, false); assert.equal(t.pref, null); assert.equal((await confirmationTick(full, t.call)).processed, false);
    // Never re-opened by a tick: opted out, bounced, or a confirmation that is still good. And at most 50 a day.
    for (const p of [{ unsubscribed_at: ago(DAY) }, { suppressed_at: ago(DAY) }, { consent_at: ago(DAY) }]) { t = store({ ...p }); assert.equal(await F.guideOptin(full, t.call, { id: cid }), false); assert.deepEqual(t.pref, p); }
    { const sql = await readFile('supabase/grid-welcome-email.sql', 'utf8'); assert.ok(sql.includes('values' + F.EDUCATION_DAYS.map((d, i) => `(${i},${d})`).join(',') + ') v(n,d)'), 'same days as the database'); }
    assert.equal(await F.guideOptin(full, store(null, null, 50).call, { id: cid }), false, 'daily limit');
    // A confirmation that ran out: ticking again sends a new one.
    t = store({ consent_at: ago(9 * DAY), confirmed_at: null, unsubscribed_at: null, suppressed_at: null }, { state: 'done', attempts: 1 }); assert.equal(await F.guideOptin(full, t.call, { id: cid }), true); assert.equal((await confirmationTick(full, t.call)).state, 'done'); assert.equal(mails.length, 2);
    // Opt-out taken back: neither opted out nor subscribed, and a new tick works again.
    const own = await F.guideUnsubToken(full, cid); t = store({ consent_at: ago(DAY), confirmed_at: ago(DAY), suppressed_at: null }, { state: 'done', attempts: 1 }); t.series = ['done', 'queued', 'queued', 'queued', 'queued', 'queued'];
    await prefs(t, 'unsubscribe', own); assert.ok(t.pref.unsubscribed_at); assert.deepEqual(t.series, ['done', ...Array(5).fill('skipped')]);
    await prefs(t, 'undo', own); assert.deepEqual(t.series, ['done', ...Array(5).fill('skipped')], 'taking it back restarts nothing'); assert.ok(!t.pref.unsubscribed_at && !t.pref.confirmed_at && !t.pref.consent_at); assert.equal((await confirmationTick(full, t.call)).processed, false, 'taking it back sends nothing');
    assert.equal(await F.guideOptin(full, t.call, { id: cid }), true); assert.equal((await confirmationTick(full, t.call)).state, 'done');
    await prefs(t, 'confirm', mails.at(-1).text.match(/confirm=([0-9a-f]+)/)[1]); assert.ok(t.pref.confirmed_at); assert.deepEqual(t.series, ['done', ...Array(5).fill('queued')], 'a renewed subscriber gets the emails they had not had');
    await assert.rejects(() => prefs(t, 'undo', cid), /Invalid token/); await assert.rejects(() => prefs(t, 'undo', own.slice(0, 37) + '0'.repeat(32)), /Invalid token/, 'only the signed link works');
    t = store({ suppressed_at: ago(DAY), unsubscribed_at: ago(DAY) }); await prefs(t, 'undo', own); assert.ok(t.pref.suppressed_at && t.pref.unsubscribed_at, 'a bounce or complaint stays');
  } finally { globalThis.fetch = realFetch; }
  const privacy = await readFile('privacy.html', 'utf8'); assert.match(privacy, /when this connection is enabled PumpGTM, the outreach service we use, receives your email address and a reference number/, 'the privacy notice names PumpGTM and what it gets');
}
console.log('DIRECTORY_NEWSLETTER_PASS');

// 9. Page shape (Search Readiness q1): every one-pager has a byline, question headings and a visible FAQ that is
// marked up once, from the same words.
{ const { entryBody, entryJsonld, faqFor } = await import('../site/directory.mjs');
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  for (const e of ENTRIES) {
    const html = entryBody(e), article = html.slice(html.indexOf('<article>'), html.indexOf('</article>'));
    assert.match(article, /class="dir-byline">By <a href="\/about">/, `${e.slug}: named author`);
    for (const [, h] of article.replace(/<section class="dir-faq">[\s\S]*/, '').matchAll(/<h2>(.*?)<\/h2>/g)) assert.ok(h.endsWith('?'), `${e.slug}: heading "${h}" is not a question`);
    const pages = entryJsonld(e, p => 'https://x.test' + p)['@graph'].filter(n => n['@type'] === 'FAQPage');
    assert.equal(pages.length, 1, `${e.slug}: one FAQPage`);
    assert.deepEqual(pages[0].mainEntity.map(q => q.name), faqFor(e).map(([q]) => q));
    for (const [q, a] of faqFor(e)) assert.ok(article.includes(`<dt><strong>${esc(q)}</strong></dt><dd><p>${esc(a)}</p></dd>`), `${e.slug}: "${q}" and its answer are visible without opening a disclosure`);
  }
}
console.log('DIRECTORY_PAGE_SHAPE_PASS');
