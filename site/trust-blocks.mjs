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
import { line } from '../server/line-sets.mjs';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// PD157, reworded on the owner's yes (22 Dec 2026): the plan is the buyer's own, bought from the AI company, never
// something we sell. The build stops if a dated vendor row (server/vendor-prices.mjs) leaves the $20 to $30 range.
export const AI_PLAN_LINE = 'your own ChatGPT, Claude or Gemini plan, usually $20 to $30 per person a month for a business plan. You pay that company directly, not us. Already have one? Use it.';
for (const r of VENDOR_PRICES.filter(r => r.product === 'ChatGPT Business' || r.product === 'Claude Team')) for (const l of r.price_lines) {
  const usd = Number(l.match(/USD (\d+(?:\.\d+)?) per (?:user|seat) per month/)?.[1]);
  if (usd && (usd < 20 || usd > 30)) throw Error(`AI_PLAN_LINE says $20 to $30 a month, but the checked price is: ${l}`);
}

export const SETUP = {
  headline: line('setup_headline'),
  support: line('setup_support_line'),
  qualifier: 'Anything that needs someone else’s sign-off, such as your IT team, texting registration or a domain move, starts during setup and finishes on their timeline.',
  company: line('setup_inside_company_line'),
  modes: 'Choose how you’ll set up: in your web browser, in a desktop AI app, or in a terminal. Instructions for all three are included.',
};
export const MONEY_LINE = 'Includes a money check: what you can stop paying for, get paid faster on, or own outright.';
export const COMPANY = {
  block: 'Run a department, or the one pushing AI forward at work? The Blueprint is built for department heads, middle managers handed AI for their team, champions and intrapreneurs. It comes with Leadership slides you can edit and present to your boss or your team, plus the messages that ask for a yes, written for you: a request for your IT and security team and a note to your people. It works with the tools your company already licenses, so you can move fast and stay inside your company’s rules.',
  rules: 'Check your employer’s rules before entering company information.',
  pay: 'Paying by company card? Choose “Buying for: my company” at checkout and add your PO number if you have one. Need an invoice instead? Email us for an invoice with your billing details and we’ll reply within one business day with how to pay. The person who approves it accepts the terms. Asking for an invoice is not a purchase.',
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
  windows: line('checkout_windows_line'),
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
export const REVISION_WINDOW = line('revision_sentence_pd67');
// PD67 pinned remedy sentence (V25): word for word. It names the day-14 file deletion, so it prints only
// while the privacyBlock switch is on.
export const REMEDY = line('revision_14_day_remedy');

export const needsItems = () => [
  'an email you control',
  AI_PLAN_LINE,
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
  company: () => section('company', 'INSIDE A COMPANY?', 'Handed AI at work? Walk in with the plan and the slides', `<p>${esc(COMPANY.block)}</p><p>${esc(COMPANY.rules)}</p><p><a class="button" href="/for-department-heads">See how it works for department heads</a></p><p><a href="/for-your-it-and-security-team">For your IT and security team →</a> · <a href="/faq#inside-company">How your company can pay, and other questions →</a></p>`),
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
    ['What will I need?', `${needsItems().map(s => s[0].toUpperCase() + s.slice(1).replace(/\.$/, '')).join('. ')}.`],
    ['Does the Blueprint look at what I already pay for?', MONEY_LINE],
    ['Can I set it up through my company’s IT?', `${COMPANY.block} ${SETUP.company} ${COMPANY.rules} Your IT and security team can read what we ask and keep on our page for them. See our page on AI plans and slides for department heads.`],
    ['Can my company pay?', COMPANY.pay],
    ['How long do you keep my intake answers and my Blueprint?', flagOn('privacyBlock') ? `${dataWindow()} ${REMEDY}` : dataWindow()],
  ];
  if (flagOn('privacyBlock')) qa.push(['Do you collect my customers’ data?', `${PRIVACY.short} ${PRIVACY.dispute}`]);
  // The anchor sits outside <details> so visibleFaq (site/render.mjs) still reads every pair into FAQPage.
  return qa.map(([q, a]) => `${q.startsWith('Can I set it up') ? '<span id="inside-company"></span>' : ''}<details><summary>${esc(q)}</summary><p>${esc(a).replace('Email us for an invoice', '<a href="/for-department-heads#invoice">Email us for an invoice</a>').replace('our page for them', '<a href="/for-your-it-and-security-team">our page for them</a>').replace('our page on AI plans and slides for department heads', '<a href="/for-department-heads">our page on AI plans and slides for department heads</a>')}</p></details>`).join('');
}
