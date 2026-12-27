// The agency-comparison email in the welcome series (her yes, 27 Dec 2026: "grid email approved", new website
// sign-ups only). Drives the real sender (marketingTick) against a mocked database and provider: step 5 is the
// approved email with a real unsubscribe, the month-in check-up is step 6, a database not yet migrated keeps the
// check-up at step 5, nobody who left or bought gets it, and a failed read or render sends nothing.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marketingTick, EDUCATION_CTA, CONFIRM_TEXT } from '../server/commercial.mjs';
import { comparisonEmail } from '../server/comparison-email.mjs';
import { segmentAdvice } from '../server/growth-marketing.mjs';
import { EDUCATION_DAYS } from '../server/directory-followup.mjs';
import { OFFERS } from '../site/data.mjs';

const origin = 'https://wekeepyouspry.com';
const id = '11111111-1111-4111-8111-111111111111';
const token = '22222222-2222-4222-8222-222222222222';
const unsubUrl = `${origin}/marketing-preferences?unsubscribe=${token}`;
const address = '100 Test Street, Testville, TX 70000';
const env = { SPRY_RESEND_WEBHOOK_SECRET: 'mock', SPRY_RESEND_KEY: 'mock', SPRY_EMAIL_FROM: 'mock' };
const profile = { diagnostic: { segment: 'roi' } };
const price = OFFERS.find(o => o.id === 'assessment').display;

async function tick({ step = 5, migrated = true, pref = {}, contact = {}, orders = [], enabled = true, ops = {}, failKind = '' } = {}) {
  const sent = []; let final;
  const call = async (path, method, body) => {
    if (path.endsWith('spry_marketing_claim')) return [{ id, contact_id: id, step, lease_id: id }];
    if (path.startsWith('spry_campaign_templates?') || path.includes('/spry_campaign_templates?')) {
      const kind = /kind=eq\.(education_\d)/.exec(decodeURIComponent(path))[1];
      if (kind === failKind) throw Error('database read failed');
      if (kind === 'education_6' && !migrated) return [];
      return [{ kind, enabled, subject: `Subject of ${kind}`, body: `Body of ${kind}` }];
    }
    if (path.includes('spry_contact_events?')) return [{ payload: profile }];
    if (path.includes('spry_marketing_preferences?')) return [{ confirmed_at: 'yes', unsubscribe_token: token, ...pref }];
    if (path.includes('spry_contacts?')) return [{ email: 'owner@example.com', stage: 'profile_completed', ...contact }];
    if (path.includes('spry_commercial_settings?')) return [{ marketing_enabled: true, mailing_address: address }];
    if (path.includes('spry_orders?')) return orders;
    if (path.includes('spry_automation_settings?')) return [{ paused: false, email_enabled: true, ...ops }];
    if (path.includes('spry_marketing_jobs?')) { final = body; return [body]; }
    throw Error(path);
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => { sent.push({ url, headers: opts.headers, body: JSON.parse(opts.body) }); return Response.json({ id: 'mail' }); };
  try { const result = await marketingTick(env, call); return { result, sent, final }; } finally { globalThis.fetch = realFetch; }
}

// Seven emails, in this order: the grid at day 20, the month-in check-up at day 30.
assert.deepEqual([...EDUCATION_DAYS], [0, 2, 5, 8, 12, 20, 30]);
assert.equal(EDUCATION_CTA.length, 7);
assert.match(CONFIRM_TEXT, /seven short emails/);

// Step 5 is the approved comparison email, to this person, with their own unsubscribe.
{
  const { result, sent, final } = await tick();
  assert.equal(result.state, 'done'); assert.equal(final.provider_id, 'mail'); assert.equal(sent.length, 1);
  const [{ url, headers, body }] = sent;
  assert.equal(url, 'https://api.resend.com/emails');
  const approved = comparisonEmail({ unsubUrl, mailingAddress: address });
  assert.equal(body.subject, 'Holding an agency quote? Check these six lines first');
  assert.equal(body.html, approved.html); assert.equal(body.text, approved.text);
  assert.deepEqual(body.to, ['owner@example.com']);
  assert.equal(headers['Idempotency-Key'], id);
  assert.equal(body.headers['List-Unsubscribe'], `<${origin}/api/funnel/marketing/unsubscribe?token=${token}>`);
  assert.equal(body.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  // What the reader must find, in both parts: both prices, what is handed over, the full comparison, the way out.
  for (const part of [body.html, body.text]) {
    for (const needle of [price, '$10,000', 'How it gets built', 'Prompts and templates', `${origin}/agency-ai-assessment-vs-ai-blueprint`, unsubUrl, address]) assert(part.includes(needle), `missing ${needle}`);
    assert(!part.includes('TEST-DRAFT'), 'a draft link reached a real send');
    assert(!part.includes('Body of education_5'), 'the old check-up words reached the grid email');
    const advice = segmentAdvice(profile, 6); assert(advice, 'the check-up has a segment line'); assert(!part.includes(advice), 'no segment line in the grid email');
  }
}

// Step 6 is the check-up, words unchanged: the template row and its segment line.
{
  const { sent } = await tick({ step: 6 });
  const [{ body }] = sent;
  assert.equal(body.subject, 'Subject of education_6');
  assert(body.text.startsWith(`Body of education_6\n\n${segmentAdvice(profile, 6)}\n\n`));
  assert(body.text.includes(`${origin}/free-ai-tools`)); assert(body.text.includes(unsubUrl));
}

// Code deployed before the migration: step 5 is still the check-up, with its own button and line, never the grid.
{
  const { sent } = await tick({ migrated: false });
  const [{ body }] = sent;
  assert.equal(body.subject, 'Subject of education_5');
  assert(body.text.startsWith(`Body of education_5\n\n${segmentAdvice(profile, 6)}\n\n`));
  assert(body.text.includes(`${origin}/free-ai-tools`)); assert(!body.text.includes('agency'));
}

// Whoever left, bounced, bought or is paused gets nothing, also when it happened after the job was claimed.
for (const skip of [{ pref: { unsubscribed_at: 'yes' } }, { pref: { suppressed_at: 'yes' } }, { pref: { confirmed_at: null } },
  { orders: [{ id }] }, { enabled: false }, { contact: { service_email_opt_out: true } }, { contact: { stage: 'implementation' } }, { ops: { paused: true } }]) {
  const { result, sent } = await tick(skip);
  assert.equal(result.state, 'skipped', JSON.stringify(skip)); assert.equal(sent.length, 0);
}

// A read that fails, or a render that fails, sends nothing: never the old words, never half a mail.
{
  const { result, sent, final } = await tick({ failKind: 'education_6' });
  assert.equal(result.state, 'failed'); assert.equal(sent.length, 0); assert.equal(final.error_code, 'MAIL_OR_PROCESSING_FAILURE');
}
{
  const name = 'WKYS_FLAG_TEAM_INTERVIEW_KIT', was = process.env[name];
  process.env[name] = 'broken';
  try { const { result, sent } = await tick(); assert.equal(result.state, 'failed'); assert.equal(sent.length, 0); }
  finally { if (was === undefined) delete process.env[name]; else process.env[name] = was; }
}

// The sender runs in a Cloudflare Worker: nothing it imports may need node, and the render works with no process.
{
  const seen = new Set();
  const walk = file => {
    if (seen.has(file)) return; seen.add(file);
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(/^\s*(?:import\s*|(?:import|export)\b[^'"\n]*?\bfrom\s*)['"]([^'"]+)['"]/gm)) {
      assert(spec.startsWith('.'), `${file} imports ${spec}`);
      const next = join(dirname(file), spec); assert(existsSync(next), next); walk(next);
    }
  };
  walk(fileURLToPath(new URL('../server/comparison-email.mjs', import.meta.url)));
  assert(seen.size > 3, 'the import walk read too little');
  const real = globalThis.process;
  let email;
  try { globalThis.process = undefined; email = comparisonEmail({ unsubUrl }); } finally { globalThis.process = real; }
  assert(email.html.includes(price));
}

console.log('Grid welcome email checks passed: seven steps, approved email at step 5, check-up at step 6, safe before the migration, skips and failures send nothing.');
