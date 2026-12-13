// The trust blocks every sales page shares (frozen v7 design, 12 Dec 2026): setup time (PD116, PD156),
// what you'll need (PD157), the money check (PD127), "Inside a company?" (PD150) and the privacy block
// (PD149). One source, so the home page, the offer pages, pricing and the FAQ all say the same thing.
// Pages ask for a block with a marker, <!--@trust:<id>-->, filled in scripts/build.mjs.
//
// The privacy block and the file-deletion sentences sit behind the `privacyBlock` switch (site/flags.mjs).
// Off, the block renders nothing and the data sentences say what is true today: intake answers deleted
// 7 days after delivery (supabase/retention-v7.sql), the delivered Blueprint kept until the buyer asks.
// The switch is on: the 14-day file deletion (supabase/file-deletion-v7.sql) shipped with it in WKYS PR #115.
import { flagOn } from './flags.mjs';
import { VENDOR_PRICES } from '../server/vendor-prices.mjs';
import { AI_PLANNING_LINE } from '../assets/intake-v2.js';
import { US_BILLING_LINE } from '../server/billing-country.mjs';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// PD157: the AI plan price comes from the dated vendor rows, never typed here. Business plans only.
function businessPlanLine() {
  const rows = VENDOR_PRICES.filter(r => r.product === 'ChatGPT Business' || r.product === 'Claude Team');
  const usd = rows.flatMap(r => r.price_lines.map(l => Number(l.match(/USD (\d+(?:\.\d+)?) per (?:user|seat) per month/)?.[1]))).filter(Number.isFinite);
  const dates = rows.map(r => r.checked_at).filter(Boolean).sort();
  if (!usd.length || !dates.length) return 'a paid AI plan for each person who will use it: a paid plan for most businesses; prices on the vendor’s site. If you already pay for one, we’ll use it.';
  const day = new Date(dates[0]).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const low = Math.min(...usd), high = Math.max(...usd);
  const range = low === high ? `$${low}` : `$${low}–$${high}`;
  return `a paid AI plan for each person who will use it, usually about ${range} per person per month for business plans (list prices as of ${day}). If you already pay for one, we’ll use it.`;
}

export const SETUP = {
  headline: 'Everything arrives complete. You set it up yourself in about one to two working days.',
  support: 'Your plan, your AI and your dashboard, ready to plug in step by step. No add-ons, no phase two.',
  qualifier: 'Anything that needs someone else’s sign-off, such as your IT team, texting registration or a domain move, starts during setup and finishes on their timeline.',
  company: 'Everything within your own access is set up by you; one IT request, written for you, covers the rest.',
  modes: 'Choose how you’ll set up: in your web browser, in a desktop AI app, or in a terminal. Instructions for all three are included.',
};
export const MONEY_LINE = 'Includes a money check: what you can stop paying for, get paid faster on, or own outright.';
export const COMPANY = {
  block: 'Work inside a company? The Blueprint is built for middle managers handed AI for their team, for champions and for intrapreneurs. It works with the tools your company already licenses and comes with a ready-to-send request for your IT and security team, so you can move fast and stay inside your company’s rules.',
  rules: 'Check your employer’s rules before entering company information.',
  pay: 'Want your company to pay? If you can approve the purchase, pick “Buying for: my company” at checkout and add a PO number. If you can’t, send a company purchase request instead and we’ll reply with how your company can pay; the person who can approve it accepts the terms. A request is not a purchase or a quote.',
};
export const PRIVACY = {
  short: 'We ask how your business runs, never for your customers’ records. After delivery we delete your answers once your 7-day revision window closes, and your Blueprint once your 14-day download window does. We keep only a record of your order with no contents; our payment processor keeps the payment record.',
  dispute: 'If a dispute about an order is open, we keep that order’s files, locked, until it is resolved.',
  newOrders: 'These windows apply to new orders; earlier orders keep the terms they were given.',
};
// The checkout acceptance block, above the pay button (V4 "Checkout", PD25, PD116, PD148, PD149): the AI planning
// line (one source: the intake's AI_PLANNING_LINE), the cap sentence (the agreement's own cap, in short), the setup
// time with its qualifier (no per-type range: V22 is SUSPECTED until TEST timing), and the data line. The PD148
// windows line and the PD149 privacy line name the day-14 file deletion, so they print only while privacyBlock is on;
// off, the data line says what is true today (dataWindow()).
export const CHECKOUT = {
  cap: 'As the Blueprint agreement says, our total liability for this order is capped at the net fees we actually receive and keep for it, less card-processing fees and third-party pass-through costs, and indirect or consequential losses are excluded, except where the law does not allow it.',
  windows: 'Your Blueprint is yours to keep. Download it within 14 days, and ask for your free revision within 7. After that we delete your answers and your files, by design, so the copy you save is the only one.',
  portfolio: 'Buying for a portfolio company? Pick it under Buying for: the portfolio company is billed, and you confirm you can approve the purchase for it.',
};
function checkoutBlock() {
  const data = flagOn('privacyBlock')
    ? `<p>${esc(CHECKOUT.windows)}</p><p>${esc(PRIVACY.short)} ${esc(PRIVACY.dispute)} <a href="/privacy">How we handle data →</a></p>`
    : `<p>${esc(dataWindow())} <a href="/privacy">How we handle data →</a></p>`;
  return `<div class="checkout-acceptance" id="checkout-acceptance"><p><strong>By continuing, you confirm:</strong> ${esc(AI_PLANNING_LINE)}</p><p>${esc(CHECKOUT.cap)}</p><p>${esc(SETUP.headline)} ${esc(SETUP.qualifier)}</p>${data}<p>${esc(US_BILLING_LINE)}</p></div>`;
}
const needsList = () => `<div class="what-youll-need" id="what-youll-need"><h3>What you’ll need</h3><ul>${needsItems().map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`;

// PD67's added revision sentence: true once the 7-day intake deletion runs.
export const REVISION_WINDOW = 'Ask within 7 days of delivery; on day 7 we delete our working copy of your answers and can no longer make free changes. We still fix errors for 14 days (see below).';
// PD67 pinned remedy sentence (V25): word for word. It names the day-14 file deletion, so it prints only
// while the privacyBlock switch is on.
export const REMEDY = 'We delete our working copy of your answers on day 7; the copy inside your download files is deleted with them on day 14. To fix an error after day 7, send us the your-answers.json from your files.';

export const needsItems = () => [
  'an email you control',
  businessPlanLine(),
  'a domain, if you want a dashboard page and don’t have one; its price shows before you buy it, and the email-only path needs none',
  'a computer makes setup easiest; a tablet or phone works for the email-only path',
  'one to two working days of your time',
  'possibly paid tools you choose, each shown with its price before you buy it',
];

// The data sentences: today's truth while the switch is off, PD70's meaning (without the unproven backup
// sentence) once the 14-day file deletion is live.
export function dataWindow() {
  if (flagOn('privacyBlock')) return `We delete your intake answers 7 days after delivery, once the free-revision window closes. Your files, including your own copy of your answers, stay available for you to download for 14 days, then we delete them. We keep a record of your order with no contents, for tax and legal claims. ${PRIVACY.newOrders}`;
  return 'For new orders, we delete your intake answers 7 days after delivery, once the free-revision window closes; orders delivered before this change keep the 90 days they were told. Your delivered Blueprint stays in your private workspace for you to download; email us any time and we delete it.';
}

const section = (id, eyebrow, h2, inner) => `<section class="trust-block trust-${id}" id="trust-${id}" aria-labelledby="trust-${id}-h"><p class="eyebrow">${esc(eyebrow)}</p><h2 id="trust-${id}-h">${esc(h2)}</h2>${inner}</section>`;

const BLOCKS = {
  setup: () => section('setup', 'SETUP TIME, HONESTLY', SETUP.headline, `<p>${esc(SETUP.support)}</p><p>${esc(SETUP.modes)}</p><p class="trust-qualifier">${esc(SETUP.qualifier)}</p><p>${esc(SETUP.company)}</p>`),
  needs: () => section('needs', 'BEFORE YOU BUY', 'What you’ll need', `<ul class="trust-list">${needsItems().map(i => `<li>${esc(i)}</li>`).join('')}</ul><p>${esc(MONEY_LINE)}</p>`),
  company: () => section('company', 'INSIDE A COMPANY?', 'Built for people handed AI at work', `<p>${esc(COMPANY.block)}</p><p>${esc(COMPANY.rules)}</p><p><a href="/for-your-it-and-security-team">For your IT and security team →</a> · <a href="/faq#inside-company">Company questions answered</a></p>`),
  privacy: () => flagOn('privacyBlock') ? section('privacy', 'YOUR DATA', 'Your data stays yours', `<p>${esc(PRIVACY.short)} <a href="/privacy">How we handle data →</a></p><p class="trust-qualifier">${esc(PRIVACY.newOrders)}</p>`) : '',
  datawindow: () => esc(dataWindow()),
  revision: () => esc(REVISION_WINDOW),
  remedy: () => flagOn('privacyBlock') ? ` ${esc(REMEDY)}` : '',
  checkout: checkoutBlock,
  // The IT page's SPRY line (PD150's IT-document wording): the day-14 file sentence and the contents-free record
  // print only while privacyBlock is on; off, only what is true today.
  itspry: () => esc(flagOn('privacyBlock')
    ? 'We Keep You Spry receives no customer records by design, deletes intake answers 7 days and files 14 days after delivery, and keeps a contents-free order record. Our standard terms apply; we do not sign customer vendor agreements, DPAs or questionnaires for this product.'
    : 'We Keep You Spry asks for no customer records by design and deletes intake answers 7 days after delivery. Our standard terms apply; we do not sign customer vendor agreements, DPAs or questionnaires for this product.'),
  needslist: needsList,
  portfolio: () => `<p class="buying-for-note">${esc(CHECKOUT.portfolio)}</p>`,
};

export function trustBlock(id) {
  const fn = BLOCKS[id];
  if (!fn) throw Error(`unknown trust block ${id}`);
  return fn();
}

// FAQ entries (visible <details>, so FAQPage schema reads them). The privacy entry is switch-gated too.
export function trustFaq() {
  const qa = [
    ['How long does setup take?', `${SETUP.headline} ${SETUP.support} ${SETUP.qualifier}`],
    ['What will I need?', `${needsItems().map(s => s[0].toUpperCase() + s.slice(1)).join('. ')}.`],
    ['Does the Blueprint look at what I already pay for?', MONEY_LINE],
    ['Can I set it up through my company’s IT?', `${COMPANY.block} ${SETUP.company} ${COMPANY.rules} Your IT and security team can read what we ask and keep on our page for them.`],
    ['Can my company pay?', COMPANY.pay],
    ['How long do you keep my intake answers and my Blueprint?', flagOn('privacyBlock') ? `${dataWindow()} ${REMEDY}` : dataWindow()],
  ];
  if (flagOn('privacyBlock')) qa.push(['Do you collect my customers’ data?', `${PRIVACY.short} ${PRIVACY.dispute}`]);
  // The anchor sits outside <details> so visibleFaq (site/render.mjs) still reads every pair into FAQPage.
  return qa.map(([q, a]) => `${q.startsWith('Can I set it up') ? '<span id="inside-company"></span>' : ''}<details><summary>${esc(q)}</summary><p>${esc(a).replace('send a company purchase request', '<a href="/client.html">send a company purchase request</a>').replace('our page for them', '<a href="/for-your-it-and-security-team">our page for them</a>')}</p></details>`).join('');
}
