// Pre-reopen copy (frozen v7 design, 12 Dec 2026, WKYS PR #113). Reads the BUILT pages (npm run build first)
// and checks what they mean, never their exact words, except the pinned safety lines:
// 1. no sales page claims what the frozen design removed (payback, scenarios, audited, advisory, page or
//    section counts, a setup file, the old roadmap name, a single-session setup, usage claims);
// 2. the shared trust blocks are where the design puts them (setup time, what you'll need, Inside a company?);
// 3. the privacy block and every day-14 file-deletion sentence stay off the pages while the privacyBlock
//    switch is off (the 14-day file deletion is not live), and render with their link when it is on.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FLAGS } from '../site/flags.mjs';

const page = p => readFileSync(`public/${p}.html`, 'utf8');
const text = h => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|’/g, "'").replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ');
const SALES = ['index', 'ai-opportunity-assessment', 'ai-assessment', 'pricing', 'faq', 'approach', 'intake-questions', 'solutions'];
const built = Object.fromEntries(SALES.map(p => [p, text(page(p))]));
// Alex's knowledge rows are [retrieval keywords, answer]: only the answers are copy a person reads.
const alex = text(readFileSync('assets/concierge-sales.js', 'utf8') + readFileSync('assets/concierge-knowledge.js', 'utf8').replace(/\[\s*'[^']*',/g, '['));

// 1. Claims the design removed (design decision 2, PD3, PD4, PD101, PD116, PD150).
const BANNED = [
  ['payback or pays-for-itself promise', /payback|pays for itself/i],
  ['ROI as Blueprint content', /\bROI (assumptions|math|model|scenarios)/i],
  ['three-case financial scenarios', /conservative\s*\/\s*base|optimistic (payback|scenario)|cost scenarios/i],
  ['financial model or workbook', /financial (model|workbook)/i],
  ['audited plan', /\baudited\s+(30|roadmap|plan|financial|blueprint)/i],
  ['independent or senior review claim', /independent (quality )?review|senior (partner|consultant)s? review/i],
  ['advisory product wording', /advisory (deliverable|package|product|blueprint|work)/i],
  ['section or page count', /\b\d+-section|\b\d+-page (executive|blueprint|pdf|document|report)|20[–-]25\+? page/i],
  ['old roadmap name', /first five weeks|five-week|30\/60\/90/i],
  ['single setup file', /setup file/i],
  ['single-session setup', /one sitting|same afternoon|in an afternoon|in one session/i],
  ['usage claim about buyers', /many buyers|customers use|buyers use the blueprint/i],
  ['generic recovery benchmark', /recovering 30/i],
  ['IT bypass wording', /pre-approved|IT-approved|without IT|skip IT|shadow AI/i],
];
const hits = [];
for (const [name, txt] of [...Object.entries(built), ['alex', alex]])
  for (const [claim, re] of BANNED) { const m = txt.match(re); if (m) hits.push(`${name}: ${claim}: "…${txt.slice(Math.max(0, m.index - 60), m.index + 60)}…"`); }
assert.deepEqual(hits, [], `removed claims still on the pages:\n${hits.join('\n')}`);

// 2. Placement (design rows: PD116 offer pages + FAQ; PD150 home, offer pages, pricing; PD157 offer page + FAQ).
const has = (p, re, what) => assert.match(built[p], re, `${p}: ${what}`);
for (const p of ['ai-opportunity-assessment', 'ai-assessment', 'faq', 'pricing', 'index']) {
  has(p, /set it up yourself in about one to two working days/i, 'the one-to-two working days setup headline');
}
for (const p of ['ai-opportunity-assessment', 'ai-assessment', 'faq', 'pricing']) {
  has(p, /someone else's sign-off[^.]*starts during setup and finishes on their timeline/i, 'the outside-approval qualifier beside the setup time');
}
for (const p of ['index', 'ai-opportunity-assessment', 'ai-assessment', 'pricing', 'faq']) {
  has(p, /middle managers handed AI/i, 'Inside a company? names middle managers handed AI');
  has(p, /request for your IT and security team/i, 'Inside a company? promises the IT request');
}
for (const p of ['ai-opportunity-assessment', 'faq', 'ai-assessment', 'pricing']) {
  has(p, /an email you control/i, "What you'll need starts with an email you control");
  has(p, /per person per month[^.]*as of \w+ \d+, \d{4}|prices on the vendor's site/i, "What you'll need dates the AI plan price or points to the vendor");
  has(p, /tablet or phone works for the email-only path/i, "What you'll need names the email-only path");
  has(p, /money check/i, 'the money check line');
}
has('ai-opportunity-assessment', /web browser, in a desktop AI app, or in a terminal/i, 'the three setup modes');
has('ai-opportunity-assessment', /one Blueprint that covers your ventures/i, 'multi-venture: one Blueprint covers the ventures');
has('ai-opportunity-assessment', /keeps the two lanes apart/i, 'combined buyer: the two lanes kept apart');
has('ai-opportunity-assessment', /portfolio company/i, 'PE: the portfolio-company purchase');
has('ai-opportunity-assessment', /No dollar figures/i, 'individual: no dollars');

// 3. The privacy block (PD149) and the day-14 sentences stay hidden while the switch is off.
assert.equal(FLAGS.privacyBlock, false, 'privacyBlock stays off until the 14-day file deletion is live');
const PRIVACY = /never for your customers' records|once your 14-day download window|download for 14 days, then we delete|on day 14/i;
for (const [p, txt] of Object.entries(built)) assert.doesNotMatch(txt, PRIVACY, `${p}: privacy block or day-14 deletion shown while the switch is off`);
for (const p of ['index', 'ai-opportunity-assessment', 'ai-assessment', 'pricing', 'faq'])
  assert.ok(!page(p).includes('id="trust-privacy"'), `${p}: privacy block element rendered while off`);

// With the switch on (the WKYS_FLAG_ override flagOn reads per call), the block renders with its link.
process.env.WKYS_FLAG_PRIVACY_BLOCK = 'on';
const { trustBlock, trustFaq, dataWindow } = await import('../site/trust-blocks.mjs');
const on = trustBlock('privacy');
assert.match(on, /never for your customers’ records/, 'on: privacy block renders');
assert.match(on, /href="\/privacy"/, 'on: every privacy claim carries its link to the qualifiers (PD149)');
assert.doesNotMatch(on, /we keep (a |the )?payment record|nothing is kept|zero data|deleted instantly|never see/i, 'on: counsel limits (PD149)');
assert.match(dataWindow(), /14 days, then we delete/, 'on: the data sentences name the 14-day deletion');
assert.doesNotMatch(dataWindow(), /backups? expire/i, 'on: the unproven backup window is never printed');
assert.match(trustFaq(), /If a dispute about an order is open/, 'on: the FAQ keeps the full qualifier');
process.env.WKYS_FLAG_PRIVACY_BLOCK = 'off';
assert.equal(trustBlock('privacy'), '', 'off: privacy block renders nothing');
delete process.env.WKYS_FLAG_PRIVACY_BLOCK;

console.log(`PRE_REOPEN_COPY_PASS ${SALES.length} built pages + Alex: ${BANNED.length} removed claims absent, trust blocks placed, privacy block hidden while off`);
