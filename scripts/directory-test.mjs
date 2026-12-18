// The AI workflow directory: every entry complete and honest, the pages built as a preview, and the
// "email me this" path (server/directory-email.mjs) safe against bots, bad input, outages and floods.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { ENTRIES, INDUSTRIES, KINDS } from '../site/directory-data.mjs';
import { entryText, related, findEntry } from '../site/directory.mjs';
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

// 2. Built pages: one per entry plus the hub, each with its share image; a preview while the flag is off.
assert.equal(FLAGS.directoryPublic, false, 'directory stays a preview until her yes');
if (existsSync('public/directory.html')) {
  const hub = await readFile('public/directory.html', 'utf8'), sitemap = await readFile('public/sitemap.xml', 'utf8');
  assert.match(hub, /<meta name="robots" content="noindex">/); assert.doesNotMatch(sitemap, /\/directory/);
  assert.equal((hub.match(/class="dir-card"/g) || []).length, ENTRIES.length, 'hub lists every entry');
  for (const e of ENTRIES) {
    const html = await readFile(`public/directory/${e.slug}/index.html`, 'utf8');
    assert.ok(html.includes(`/assets/directory/${e.slug}.png`), `${e.slug}: share image in head`);
    assert.ok(html.includes('data-dir-email') && html.includes('name="bot-field"'), `${e.slug}: email box with honeypot`);
    assert.ok(html.includes('"@type":"HowTo"'), `${e.slug}: HowTo JSON-LD`);
    assert.ok(existsSync(`assets/directory/${e.slug}.png`), `${e.slug}: image file`);
  }
} else console.log('directory-test: public/ not built; page checks skipped (run npm run build first)');

// 3. The email path.
const env = { SPRY_FUNNEL_ENABLED: 'true', SPRY_COMMERCIAL_ENABLED: 'true', SPRY_RESEND_KEY: 'k', SPRY_EMAIL_FROM: 'f@x.test' };
const id = '11111111-2222-4333-8444-555555555555';
const req = (body, { origin = 'https://wekeepyouspry.com', method = 'POST', type = 'application/json' } = {}) => new Request('https://wekeepyouspry.com/api/directory-email', { method, headers: { Origin: origin, 'content-type': type }, body: method === 'POST' ? JSON.stringify(body) : undefined });
const fake = (over = {}) => { const calls = []; return { calls, deps: { db: () => 'db', publicRate: async () => calls.push('rate'), capture: async (_e, b, kind) => { calls.push(['capture', b, kind]); return 'cid'; }, mail: async (_e, to, subject, text, key) => { calls.push(['mail', to, subject, text, key]); return 'mid'; }, optin: async (_e, _c, c) => calls.push(['optin', c.id]), ...over } }; };
const run = async (body, opts, f = fake(), e = env) => { const r = await directoryEmail(req(body, opts), e, f.deps); return { status: r.status, body: await r.json(), calls: f.calls }; };
const good = { id, email: ' Owner@Example.com ', slug: 'missed-call-text-back', marketing: false };

let r = await run(good);
assert.equal(r.status, 200); assert.equal(r.body.message, SENT);
assert.deepEqual(r.calls.map(c => Array.isArray(c) ? c[0] : c), ['rate', 'capture', 'mail'], 'rate limit, save, send; no opt-in');
const [, saved, kind] = r.calls[1]; assert.equal(kind, 'inquiry'); assert.equal(saved.email, 'owner@example.com'); assert.equal(saved.marketing, false); assert.equal(saved.attribution.utm_source, 'directory'); assert.equal(saved.attribution.utm_campaign, 'missed-call-text-back');
const [, to, subject, text, key] = r.calls[2]; assert.equal(to, 'owner@example.com'); assert.match(subject, /Text back every missed call/); assert.match(text, /Watch out for:/); assert.equal(key, id, 'idempotency key is the request id');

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
