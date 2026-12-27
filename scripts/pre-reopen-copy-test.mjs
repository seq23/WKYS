// Pre-reopen copy (frozen v7 design, 12 Dec 2026, WKYS PR #113). Reads the BUILT pages (npm run build first)
// and checks what they mean, never their exact words, except the pinned safety lines:
// 1. no sales page claims what the frozen design removed (payback, scenarios, audited, advisory, page or
//    section counts, a setup file, the old roadmap name, a single-session setup, usage claims);
// 2. the shared trust blocks are where the design puts them (setup time, what you'll need, Inside a company?);
// 3. the privacy block and every day-14 file-deletion sentence are on the pages now that the privacyBlock
//    switch is on (the 14-day file deletion ships in the same change), and go away again when it is turned off.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FLAGS } from '../site/flags.mjs';

const page = p => readFileSync(`public/${p}.html`, 'utf8');
const text = h => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|’/g, "'").replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ');
const SALES = ['index', 'blueprint', 'ai-assessment', 'pricing', 'faq', 'approach', 'intake-questions', 'solutions', 'assessment-start'];
const built = Object.fromEntries(SALES.map(p => [p, text(page(p))]));
// Alex's knowledge rows are [retrieval keywords, answer]: only the answers are copy a person reads.
const alex = text(readFileSync('assets/concierge-sales.js', 'utf8') + readFileSync('assets/concierge-knowledge.js', 'utf8').replace(/\[\s*'[^']*',/g, '['));

// 1. Claims the design removed (design decision 2, PD3, PD4, PD101, PD116, PD150).
const BANNED = [
  ['payback or pays-for-itself promise', /payback|pays for itself/i],
  ['old 90-day deletion window', /(deleted|delete) 90 days after delivery/i],
  ['ROI as Blueprint content', /\bROI (assumptions|math|model|scenarios)/i],
  ['three-case financial scenarios', /conservative\s*\/\s*base|optimistic (payback|scenario)|cost scenarios/i],
  ['financial model or workbook', /financial (model|workbook)/i],
  ['audited plan', /\baudited\s+(30|roadmap|plan|financial|blueprint)/i],
  ['independent or senior review claim', /independent (quality )?review|senior (partner|consultant)s? review/i],
  ['advisory product wording', /advisory (deliverable|package|product|blueprint|work|plan|proposal|decisions|governance plan|implementation proposal)/i],
  ['ROI next to the Blueprint', /ROI and (the )?(SPRY AI )?Blueprint/i],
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

// 1b. The same claims on EVERY built page (samples, scenarios, guides, city pages), not only the sales pages.
// Each exemption is a page whose match is not a Blueprint claim, or a surface held for a later build.
const EXEMPT = [
  ['ai-implementation-boston', 'advisory product wording', 'an industry name ("advisory workpaper")'],
  ['ai-readiness-assessment-cost', 'ROI as Blueprint content', "a competitor's published engagement, not the Blueprint"],
  ['ai-transformation-roadmap-for-a-department', 'independent or senior review claim', 'guide advice to the reader, not a claim about us'],
  ['is-an-ai-automation-agency-worth-it', 'single-session setup', 'about setting up one outside tool, not the Blueprint'],
  ['why-do-ai-implementations-fail', 'IT bypass wording', '"without its own engineers", not IT bypass'],
  ['terms-2026-12-07-v2', 'advisory product wording', 'the replaced website terms, kept exactly as published (policy v6 archive)'],
  ['privacy', 'old 90-day deletion window', 'the older-orders sentence: orders delivered before policy v6 keep the 90 days they were told (new-order windows pinned in policy-v7-test)'],
];
const walk = d => readdirSync(d).flatMap(f => { const q = join(d, f); return statSync(q).isDirectory() ? walk(q) : q.endsWith('.html') ? [q] : []; });
const all = walk('public'), wide = [];
for (const f of all) {
  const name = f.slice('public/'.length).replace(/(\/index)?\.html$/, ''), txt = text(readFileSync(f, 'utf8'));
  for (const [claim, re] of BANNED) { const m = txt.match(re); if (m && !EXEMPT.some(([p, c]) => p === name && c === claim)) wide.push(`${name}: ${claim}: "…${txt.slice(Math.max(0, m.index - 60), m.index + 60)}…"`); }
}
assert.ok(all.length >= 100, `scanned only ${all.length} built pages`);
assert.deepEqual(wide, [], `removed claims on built pages:\n${wide.join('\n')}`);

// 1d. "Advisory" product wording (PD101) beyond the built pages: every script the site serves (assets/*.js, rendered in
// the browser, so the page scan above never sees it) and the search-loop facts its question pages are written from.
// The founder cockpit (assets/blueprint-founder.js) is the operator's own screen, not buyer copy, and is held for the
// cockpit build. The buyer portal's "What you'll receive" list names only what the frozen design delivers.
{
  const ADVISORY = BANNED.find(([c]) => c === 'advisory product wording')[1];
  const served = readdirSync('assets').filter(f => f.endsWith('.js') && f !== 'blueprint-founder.js').map(f => `assets/${f}`);
  const sources = [...served, 'search-loop.config.json'], found = [];
  for (const f of sources) { const t = readFileSync(f, 'utf8'), m = t.match(ADVISORY); if (m) found.push(`${f}: "…${t.slice(Math.max(0, m.index - 60), m.index + 60)}…"`); }
  assert.ok(served.length >= 20, `scanned only ${served.length} served scripts`);
  assert.deepEqual(found, [], `advisory product wording in served scripts or search facts:\n${found.join('\n')}`);
  assert.doesNotMatch(readFileSync('assets/funnel-client.js', 'utf8'), /financial model workbook|Own AI Setup File/i, "portal: What you'll receive names no removed deliverable");
  // Her ask (20 Dec 2026): after the interview the buyer is told the 3 things they get, and the checkout the first
  // Blueprint button jumps to says what the $1,500 includes. Both name the Blueprint, the Workbook and the AI setup kit.
  const portal = readFileSync('assets/funnel-client.js', 'utf8'), buy = readFileSync('blueprint.html', 'utf8');
  const box = buy.slice(buy.indexOf('id="buy"'), buy.indexOf('class="buy-split"'));
  for (const [where, t] of [['portal after the interview', portal.slice(portal.indexOf('waiting-receive'), portal.indexOf('recvBox.append(ul)'))], ['checkout at #buy', box]])
    for (const thing of [/Blueprint/, /Workbook/, /AI setup kit/]) assert.match(t, thing, `${where}: names ${thing}`);
  assert.match(box, /Included in your \$1,500/, 'checkout: the $1,500 box sits in the buy section, above the form');
  assert.match(box, /No installation is included/, 'checkout: the $1,500 box keeps the no-installation line');
}

// 1c. Previews show what the frozen design delivers (meaning, never counts).
const scen = readdirSync('public/scenarios', { withFileTypes: true }).filter(d => d.isDirectory()).map(d => [d.name, text(readFileSync(`public/scenarios/${d.name}/index.html`, 'utf8'))]);
assert.ok(scen.length >= 6, 'every scenario page built');
for (const [slug, t] of scen) {
  assert.match(t, /one to two working days/i, `${slug}: the honest setup time`);
  assert.match(t, /first 30 days/i, `${slug}: the first 30 days`);
  assert.match(t, /daily dashboard/i, `${slug}: the daily dashboard`);
  assert.match(t, /AI system, from zero/i, `${slug}: the AI system kit`);
  assert.match(t, /veteran|professional [a-z ]+'s lens/i, `${slug}: the expert lens`);
  assert.doesNotMatch(t, /\bweek 5\b|delivered within 72 hours/i, `${slug}: the old staged weeks or a 72-hour promise`);
}
const scenario = slug => scen.find(([s]) => s === slug)[1];
const { EMERGENCY_LINE } = await import('../server/blueprint-plan.mjs');
assert.ok(scenario('cypress-air-comfort').includes(EMERGENCY_LINE), 'home-services scenario carries the pinned emergency line word for word');
assert.match(scenario('meridian-regional-health'), /not monitored for emergencies[^.]*911[^.]*988/i, 'health scenario carries the emergency line with 911 and 988');
assert.match(scenario('meridian-regional-health'), /planning deliverable/i, 'health scenario: planning deliverable');
const household = text(readFileSync('public/scenarios/busy-family-of-four/index.html', 'utf8').replace(/<section class="scenario-section scenario-related[\s\S]*$/, ''));
assert.doesNotMatch(household, /\$\s?\d/, 'the household scenario shows no dollar figure (the price sits only in the closing call to action, after the other walkthroughs)');
{ const hub = readFileSync('public/scenarios.html', 'utf8'), at = hub.indexOf('<article class="scenario-dossier" data-scenario-card data-role="personal">');
  assert.ok(at > 0, 'the household card is on the scenarios hub');
  assert.doesNotMatch(text(hub.slice(at, hub.indexOf('</article>', at))), /\$\s?\d/, 'the household card on the hub shows no dollar figure'); }
assert.doesNotMatch(scenario('busy-family-of-four'), /Grow the business/i, 'a household gets no Grow the business block');
assert.match(scenario('loop-labs-fieldnote'), /covering both ventures|one Blueprint covering/i, 'multi-venture scenario: one Blueprint covering both ventures');
assert.match(scenario('harbor-lane-bookkeeping'), /morning email/i, 'solo scenario: the email path');

// 2. Placement (design rows: PD116 offer pages + FAQ; PD150 home, offer pages, pricing; PD157 offer page + FAQ).
const has = (p, re, what) => assert.match(built[p], re, `${p}: ${what}`);
for (const p of ['blueprint', 'ai-assessment', 'faq', 'pricing', 'index']) {
  has(p, /set it up yourself in about one to two working days/i, 'the one-to-two working days setup headline');
}
for (const p of ['blueprint', 'ai-assessment', 'faq', 'pricing']) {
  has(p, /someone else's sign-off[^.]*starts during setup and finishes on their timeline/i, 'the outside-approval qualifier beside the setup time');
}
for (const p of ['index', 'blueprint', 'ai-assessment', 'pricing', 'faq']) {
  has(p, /middle managers handed AI/i, 'Inside a company? names middle managers handed AI');
  has(p, /request for your IT and security team/i, 'Inside a company? promises the IT request');
}
for (const p of ['blueprint', 'faq', 'ai-assessment', 'pricing']) {
  has(p, /an email you control/i, "What you'll need starts with an email you control");
  has(p, /your own ChatGPT, Claude or Gemini plan, usually \$20 to \$30 per person a month for a business plan\. You pay that company directly, not us\./i, "What you'll need says the AI plan is the buyer's own, paid to that company");
  has(p, /tablet or phone works for the email-only path/i, "What you'll need names the email-only path");
  has(p, /money check/i, 'the money check line');
}
has('blueprint', /web browser, in a desktop AI app, or in a terminal/i, 'the three setup modes');
has('blueprint', /one Blueprint that covers your ventures/i, 'multi-venture: one Blueprint covers the ventures');
has('blueprint', /keeps the two lanes apart/i, 'combined buyer: the two lanes kept apart');
has('blueprint', /portfolio company/i, 'PE: the portfolio-company purchase');
has('blueprint', /No dollar figures/i, 'individual: no dollars');

// 2b. The checkout acceptance block sits inside each checkout, above its pay button (V4 "Checkout", PD25, PD116,
// PD148): the AI planning line, the cap sentence, the setup time with its qualifier and the data line with its link.
for (const [p, button] of [['blueprint', 'purchase-submit'], ['assessment-start', 'id="checkout"']]) {
  const html = page(p), at = html.indexOf('id="checkout-acceptance"'), pay = html.indexOf(button, at);
  assert.ok(at > 0 && pay > at, `${p}: the acceptance block sits above the pay button`);
  const block = text(html.slice(at, html.indexOf('</div>', at)));
  assert.match(block, /AI-generated planning/i, `${p}: the AI planning line at checkout (PD25)`);
  assert.match(block, /professional review before acting/i, `${p}: the professional-review half of the AI planning line`);
  assert.match(block, /liability[^.]*capped[^.]*net fees/i, `${p}: the cap sentence`);
  assert.match(block, /one to two working days[^.]*\.[^.]*someone else's sign-off/i, `${p}: the setup time with its qualifier (PD116)`);
  assert.match(html.slice(at, html.indexOf('</div>', at)), /href="\/privacy"/, `${p}: the data line links to the qualifiers`);
  assert.doesNotMatch(block, /\d+\s*(to|–|-)\s*\d+\s*hours/i, `${p}: no per-type hours range while V22 is unproven`);
  assert.match(text(html), /portfolio company is billed/i, `${p}: the portfolio purchase line (PE)`);
}
has('assessment-start', /an email you control/i, "assessment-start: What you'll need");
has('faq', /Buying for: my company[^.]*PO number/i, 'FAQ: an approver picks Buying for: my company and adds a PO');
has('faq', /Need an invoice instead\? Email us for an invoice/i, 'FAQ: a company that needs an invoice is told to email us for one');
assert.match(page('faq'), /<a href="\/for-department-heads#invoice">Email us for an invoice<\/a>/, 'FAQ: the invoice route is a link');

// 2c. The public "For your IT and security team" page (PD150): linked from Inside a company? and the FAQ; states only
// what the design commits to; no certification or approval claim; nothing about how a Blueprint is made.
{
  const itHtml = page('for-your-it-and-security-team'), it = text(itHtml);
  for (const p of ['index', 'blueprint', 'ai-assessment', 'pricing', 'faq'])
    assert.match(page(p), /href="\/for-your-it-and-security-team"/, `${p}: links the IT and security page`);
  assert.match(it, /Please don't enter customer names or details; describe how the work runs\./, 'IT page: the pinned free-text line (PD149)');
  assert.match(it, /never (to )?enter[\s\S]*credentials[\s\S]*records/i, 'IT page: what never to enter');
  assert.match(it, /Supabase[\s\S]*Stripe[\s\S]*paid-tier AI providers/i, 'IT page: the processors named (PD110)');
  assert.match(it, /web browser, in a desktop AI app, or in a terminal/i, 'IT page: the three setup modes (AI leader)');
  assert.match(it, /Nothing connects to your systems by itself/i, 'IT page: what touches company systems (division head)');
  assert.match(it, /never set up on a personal AI account/i, 'IT page: no personal accounts');
  assert.match(it, /made-up company/i, 'IT page: the sample request is for a made-up company');
  assert.match(it, /Already allowed[\s\S]*New: please review/i, 'IT page: the two request tables');
  assert.match(it, /No security certification[^.]*is claimed/i, 'IT page: no certification claim, said plainly');
  assert.doesNotMatch(it.replace(/No security certification[^.]*\./i, ''), /certified|compliant|SOC 2|ISO 27001|pre-approved|IT-approved/i, 'IT page: no certification or approval claim');
  assert.doesNotMatch(it, /AI-generated|writes (your|the|each) Blueprint|Blueprint is (written|generated|made) by|model writes/i, 'IT page never says how a Blueprint is made');
  assert.match(itHtml, /href="\/privacy"/, 'IT page: every data statement links to the privacy page');
  assert.match(readFileSync('assets/style.css', 'utf8'), /@media print\{body:has\(\.it-page\)/, 'IT page prints cleanly (save as PDF)');
  assert.match(it, /deletes intake answers 7 days and files 14 days after delivery, and keeps a contents-free order record/i, 'IT page: the day-14 file line and the contents-free record (switch on)');
}

// 3. The 14-day file deletion is live in this same change (supabase/file-deletion-v7.sql), so the switch is on: the
// privacy block (PD149), the PD148 windows line and PD149's line above both pay buttons, and the day-14 sentences.
assert.equal(FLAGS.privacyBlock, true, 'privacyBlock is on: the 14-day file deletion ships with it');
for (const p of ['index', 'blueprint', 'ai-assessment', 'pricing']) {
  const html = page(p), at = html.indexOf('id="trust-privacy"');
  assert.ok(at > 0, `${p}: the privacy block renders`);
  const block = html.slice(at, html.indexOf('</section>', at));
  assert.match(text(block), /never for your customers' records[\s\S]*14-day download window/i, `${p}: the privacy block names the 7- and 14-day windows`);
  assert.match(block, /href="\/privacy"/, `${p}: the privacy block links to the qualifiers`);
}
for (const [p, button] of [['blueprint', 'purchase-submit'], ['assessment-start', 'id="checkout"']]) {
  const html = page(p), at = html.indexOf('id="checkout-acceptance"'), end = html.indexOf('</div>', at), block = text(html.slice(at, end));
  assert.ok(html.indexOf(button, at) > end, `${p}: the windows and privacy lines sit above the pay button`);
  assert.match(block, /Download it within 14 days, and ask for your free revision within 7/, `${p}: the PD148 windows line at checkout`);
  assert.match(block, /once your 14-day download window does[\s\S]*If a dispute about an order is open/, `${p}: the PD149 privacy line with its dispute qualifier above the pay button`);
}
has('blueprint', /download for 14 days, then we delete them/i, 'the day-14 data sentence');
has('blueprint', /copy inside your download files is deleted with them on day 14/i, 'the PD67 remedy sentence in the FAQ');
for (const [p, txt] of Object.entries(built)) assert.doesNotMatch(txt, /Blueprint stays in your private workspace|kept until you ask/i, `${p}: no "kept until asked" sentence beside the 14-day deletion`);
for (const [p, txt] of Object.entries(built)) assert.doesNotMatch(txt, /backups? expire|nothing is kept|zero (data|retention)|deleted (instantly|immediately)/i, `${p}: counsel limits (PD70) on every built page`);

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
const { CHECKOUT } = await import('../site/trust-blocks.mjs');
const pay = trustBlock('checkout');
assert.ok(pay.includes(CHECKOUT.windows), 'on: the PD148 windows line prints word for word at checkout');
assert.match(pay, /If a dispute about an order is open[\s\S]*href="\/privacy"/, 'on: the pay-button privacy line keeps the full qualifier and its link (PD149)');
process.env.WKYS_FLAG_PRIVACY_BLOCK = 'off';
assert.equal(trustBlock('privacy'), '', 'off: privacy block renders nothing');
assert.ok(!trustBlock('checkout').includes(CHECKOUT.windows), 'off: no day-14 windows line at checkout');
delete process.env.WKYS_FLAG_PRIVACY_BLOCK;

console.log(`PRE_REOPEN_COPY_PASS ${SALES.length} built pages + Alex: ${BANNED.length} removed claims absent, trust blocks placed, privacy block and day-14 lines on, and off again under the override`);
