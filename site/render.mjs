import { gridTable, gridButton, gridSmallPrint } from './comparison-grid.mjs';
import { SITE, OFFERS, FOOTER_GROUPS, fillPrices } from './data.mjs';

export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Page text is plain text with two marks: [label](https://source) links and {offer} prices.
export const text = s => esc(fillPrices(s)).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g, (_, label, url) =>
  url.startsWith('/') ? `<a href="${url}">${label}</a>` : `<a href="${url}" rel="noopener">${label}</a>`);
const plain = s => fillPrices(s).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

export const abs = path => SITE.url + (path === '/' ? '/' : path);

export function head({ title, description, path, noindex, clarity, jsonld, type = 'website', css = '', image, imageAlt }) {
  const url = path ? abs(path) : null;
  const og = image ? abs(image) : SITE.ogImage, ogAlt = imageAlt || 'We Keep You Spry: AI Blueprint for business, teams and ventures';
  return [
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${esc(title)}</title><meta name="description" content="${esc(fillPrices(description))}">`,
    url && !noindex ? `<link rel="canonical" href="${url}">` : '',
    noindex ? '<meta name="robots" content="noindex">' : '',
    '<meta name="theme-color" content="#14251e">',
    `<meta property="og:type" content="${type}"><meta property="og:site_name" content="${SITE.name}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">`,
    url ? `<meta property="og:url" content="${url}">` : '',
    `<meta property="og:image" content="${og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(ogAlt)}">`,
    `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${og}">`,
    '<link rel="icon" href="/assets/mark.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest"><link rel="stylesheet" href="/assets/style.css"><link rel="stylesheet" href="/assets/growth.css"><script src="/assets/site.js" defer></script>',
    css ? `<link rel="stylesheet" href="${css}">` : '',
    clarity ? '<script src="/assets/clarity.js" defer></script>' : '',
    jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : '',
  ].join('');
}

const ORBIT = '<svg class="logo-mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="3.4"><circle cx="50" cy="50" r="34"/><ellipse cx="50" cy="50" rx="27" ry="34" transform="rotate(35 50 50)"/><ellipse cx="50" cy="50" rx="16" ry="34" transform="rotate(70 50 50)"/><ellipse cx="50" cy="50" rx="9" ry="34" transform="rotate(105 50 50)"/><ellipse cx="50" cy="50" rx="24" ry="34" transform="rotate(140 50 50)"/><path d="M16 50H84M50 16V84" opacity=".7"/></g><circle cx="50" cy="50" r="5" fill="currentColor"/><circle cx="84" cy="50" r="4.5" fill="currentColor"/></svg>';
export const logo = (label = true) => `<a class="logo" href="/"${label ? ' aria-label="We Keep You Spry home"' : ''}>${ORBIT}<span class="wky">we keep you</span>spry<span>.</span></a>`;

// hasForm: the page carries the inquiry form, so "Inquire" stays on the page.
export const header = ({ hasForm }) => `<a class="skip" href="#main">Skip to content</a><header class="nav">${logo()}<button class="menu" aria-expanded="false" aria-controls="navlinks">Menu</button><nav id="navlinks" aria-label="Primary navigation"><a href="/approach">Our approach</a><a href="/experiences">Who we help</a><a href="/scenarios">Sample Case Studies</a><a href="/pricing">Pricing</a><a href="/free-ai-tools">Free tools</a><a href="/directory">AI workflows</a><a href="/resources">Resources</a><a href="/faq">FAQ</a><a href="/blueprint" class="navcta cta-primary">Start your Blueprint</a></nav></header>`;

function alexWidget(){
 return `<aside class="alex-widget" data-alex-widget data-clarity-mask="True" aria-label="Alex AI advisor"><button type="button" class="alex-toggle" data-alex-toggle aria-expanded="false" aria-controls="alex-panel"><img src="/assets/alex-morgan.webp" alt="" aria-hidden="true" width="40" height="40" class="alex-portrait">Ask Alex · AI advisor</button><section id="alex-panel" data-alex-panel hidden aria-label="Chat with Alex"><header><img src="/assets/alex-morgan.webp" alt="AI-generated portrait of Alex Morgan" width="48" height="48" class="alex-portrait"><strong>Alex Morgan</strong><span>AI Transformation Advisor · AI-powered</span><button type="button" data-alex-close aria-label="Close chat">×</button></header><div data-alex-log role="log" aria-live="polite" aria-relevant="additions text"></div><form><label for="alex-message">Your question</label><textarea id="alex-message" maxlength="500" rows="2" required placeholder="Tell me about your organization"></textarea><p id="alex-ai-notice" class="alex-note">By sending, you agree to AI processing by Cloudflare Workers AI, including recent chat context. Do not share sensitive information. <a href="/privacy">Privacy notice</a>.</p><button type="submit" data-alex-ai-send aria-describedby="alex-ai-notice">Ask Alex</button></form><nav aria-label="Paid services"><a href="/blueprint">Start your Blueprint</a><a href="/30-day-ai-implementation">Explore Transformation</a><a href="/90-day-ai-engagement">Discuss Partnership</a></nav><div class="alex-actions"><button type="button" data-alex-reset>Clear conversation</button><a href="/#inquire">Prefer a human?</a></div></section></aside><link rel="stylesheet" href="/assets/alex-widget.css"><script type="module" src="/assets/alex-widget.js"></script>`;
}

export function footer(landing) {
  // Curated paths keep the footer usable; the full indexed library lives at /resources.
  // No unbounded question-list is inserted into the global shell.
  const col = (name, rows, extra = '') => `<div><h2>${name}</h2><ul>${rows.map(([href,label]) => `<li><a href="${href}">${esc(label)}</a></li>`).join('')}</ul>${extra}</div>`;
  // The free AI workflow directory (her ask, 18 Dec 2026: "link the directory to the resources in the footer ... it should
  // be distinct visually"): its own card under Resources, apart from the article links.
  const directory = '<a class="foot-dir" href="/directory" data-footer-directory><span class="foot-dir-tag">Free</span><span class="foot-dir-name">AI workflow directory</span><span class="foot-dir-sub">Plain-English one-pagers for busy owners</span></a>';
  const cols = [
    col('Start here', [['/blueprint','Start your Blueprint'],['/for-department-heads','For department heads'],['/pricing','Compare all three packages'],['/ai-assessment','Blueprint · DIY plan'],['/30-day-ai-implementation','Transformation · build and handover'],['/90-day-ai-engagement','Partnership · custom']]),
    col('Explore', [['/approach','How our method works'],['/experiences','Who we help'],['/scenarios','Sample Case Studies'],['/locations','Cities we serve'],['/solutions','Choose your scope'],['/discover','Find an implementation package'],['/free-ai-tools','Seven free tools']]),
    col('Resources', [['/resources','All articles and landing pages'],['/faq','Frequently asked questions'],['/ai-implementation-roadmap','AI implementation roadmap'],['/ai-build-vs-buy-vs-configure','Build vs buy vs configure'],['/how-much-does-ai-implementation-cost','What AI implementation costs']], directory),
  ].join('');
  return `<footer><div class="foot-top">${logo(false)}<p>Stay curious. Stay capable. Stay Spry.</p></div><nav class="foot-links" aria-label="Explore the site">${cols}</nav><div class="foot-base"><a href="/blueprint#presales-concierge">Ask Alex · AI advisor</a><a href="/about">About</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/refund-policy">Refunds &amp; cancellation</a><a href="mailto:${SITE.email}">Contact</a><span class="footer-copyright">© <span id="year">2026</span> Spry Labs. All rights reserved. <small>Redwood Reserve Holdings LLC d/b/a Spry Labs</small></span></div></footer>${alexWidget()}`;
}

// Index every source landing page in the same build that creates it. No duplicate
// parallel content registry; an added profile or question appears immediately.
export function resourcesLibrary(landing) {
  const kinds = [['offer','Offers'], ['niche','Customer profiles'], ['location','Cities we serve'], ['question','Questions & guides'], ['comparison','Comparisons']];
  const tiles = landing.map(p => `<article class="library-card" data-resource-card data-kind="${esc(p.kind)}" data-search="${esc((p.h1+' '+p.description+' '+p.nav).toLowerCase())}"><div class="library-card-meta"><span>${esc(kinds.find(k=>k[0]===p.kind)?.[1]||'Guide')}</span><span>READ GUIDE</span></div><h3><a href="/${esc(p.slug)}">${esc(p.h1)}</a></h3><p>${esc(p.description)}</p><a class="library-card-link" href="/${esc(p.slug)}" aria-label="Read ${esc(p.h1)}">Explore this page ↗</a></article>`).join('');
  return `<div class="library-controls"><label for="resource-search">Search the library</label><input id="resource-search" type="search" placeholder="e.g. CFO, hiring, automation, ownership" autocomplete="off" maxlength="100"><fieldset><legend>Browse by category</legend><div class="library-filters"><button type="button" data-filter="all" aria-pressed="true">All pages</button>${kinds.map(([key,label])=>`<button type="button" data-filter="${key}" aria-pressed="false">${label}</button>`).join('')}</div></fieldset><p id="resource-count" role="status" aria-live="polite">Showing ${landing.length} pages</p></div><div class="library-grid" id="resource-grid">${tiles}</div><p id="resource-empty" class="library-empty" hidden>No matching pages. Try a different term or category.</p>`;
}

function pricingCards() {
  const audience = {assessment:'For leaders who want a professional, usable plan they can implement themselves or hand to a vendor.',install:'For approved, bounded projects where you want WKYS to do the build, test, training and handover.',engagement:'For bigger, multi-team or complex work that needs a tailored scope, delivery plan and approved quote.'};
  const question = {assessment:['Can I implement it myself?','Yes. The Blueprint stands alone. No application is built as part of this fee.'],install:['Do you really hand over the keys?','Yes, within an accepted scope: agreed working systems, operational documentation and handover to your team. Thirty days is a target for qualifying projects, not a blanket guarantee.'],engagement:['Is $25,000 a final quote?','No. It is a starting price. The owner reviews costs, dependencies and scope before offering any customized terms.']};
  return `<section class="pricing-cards" aria-labelledby="pricing-cards-title"><p class="eyebrow">THREE CLEAR WAYS TO WORK TOGETHER</p><h2 id="pricing-cards-title">Choose the outcome. Know the boundary.</h2><p class="pricing-intro">The Blueprint is our hero offer and stands alone. You may also inquire directly about an eligible done-for-you Transformation or custom Partnership without buying it first. Any implementation requires separate approval.</p><div class="pricing-card-grid">${OFFERS.map((o,i)=>`<article class="pricing-tier pricing-tier-${esc(o.id)}"><div class="tier-head"><span class="tier-index">0${i+1} / ${esc(o.tag)}</span><span class="tier-price">${esc(o.display)}</span></div><h3>${esc(o.name)}</h3><p class="tier-audience">${esc(audience[o.id])}</p><div class="tier-section"><h4>What you receive</h4><ul>${o.includes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div><div class="tier-section"><h4>${esc(question[o.id][0])}</h4><p>${esc(question[o.id][1])}</p></div><div class="tier-actions">${o.id==='assessment'?'<a class="button lime cta-primary" href="/blueprint">Start your Blueprint ↗</a>':`<a class="button ghost" href="#inquire" data-offer="${esc(o.formValue)}">${INQUIRE[o.id]} ↗</a><a class="more" href="${o.page}">What the ${esc(o.name.replace('SPRY AI ',''))} includes</a>`}</div></article>`).join('')}</div><p class="note">The $10,000 Transformation requires documented eligibility and a separately accepted scope. Verified eligible Blueprint credit applies within the $10,000 total, not on top. Partnership is customized from $25,000 and never quoted automatically. Third-party fees and ongoing services depend on written terms.</p></section>`;
}

const offerCard = (o, { links }) => `<article><span class="num">${o.tag}</span><h3>${esc(o.name)}.</h3><div class="price">${esc(o.display)}</div><p class="offer-note">${esc(o.note)}</p><p>${esc(o.summary)}</p><ul class="ticks">${o.includes.map(i => `<li>${esc(i)}</li>`).join('')}</ul><a class="button${o.id === 'assessment' ? ' lime cta-primary' : ' ghost'}" href="${o.id === 'assessment' ? '/blueprint' : '#inquire'}" data-offer="${esc(o.formValue)}">${esc(o.cta)} ↗</a>${links ? `<a class="more" href="${o.page}">What the ${esc(o.name.replace(/^\d+-day /, ''))} covers</a>` : ''}</article>`;

// The home page's section 05 (keeps id="private", which the nav and /private redirect use).
export const homeOffers = () => `<section class="section offers dark" id="private"><div class="offers-head"><p class="eyebrow">04 / THE OFFERS</p><h2>We build it—or <em>show you how.</em></h2><p class="lead">Our strongest delivery promise is a working AI system we build, test and hand over—keys included. The first paid offer is the $1,500 professional Blueprint: use it to implement independently, or consider a separately eligible $10,000 Transformation afterward. Bigger work may require custom Partnership starting at $25,000.</p></div><div class="offer-grid">${OFFERS.map(o => offerCard(o, { links: true })).join('')}</div><p class="note">USD prices: Blueprint and eligible bounded Transformation are fixed; Partnership begins at $25,000 and requires a custom owner-approved scope and quote. Third-party software costs are separate. No results are guaranteed.</p></section>`;

export const homeCompareTable = () => `<section class="section market-compare" id="compare-options" aria-labelledby="compare-options-h"><p class="eyebrow">HOW WE COMPARE</p><h2 id="compare-options-h">Fixed-scope ownership vs. agencies, freelancers, and DIY chat.</h2><p class="lead">Most buyers comparing AI implementation weigh four paths. Here is how We Keep You Spry differs on pricing structure, speed, and who owns the finished system.</p><div class="table-wrap"><table><thead><tr><th scope="col">Option</th><th scope="col">Typical pricing model</th><th scope="col">Time to usable plan or build</th><th scope="col">Who owns the accounts &amp; system</th><th scope="col">Best fit</th></tr></thead><tbody><tr><th scope="row">We Keep You Spry</th><td data-label="Typical pricing model">Published fixed tiers: $1,500 Blueprint; eligible $10,000 Transformation; custom Partnership from $25,000</td><td data-label="Time to usable plan or build">Blueprint: we aim for 72 hours after your answers; Transformation targets 30 days for qualifying scopes</td><td data-label="Who owns the accounts &amp; system">You own the accounts, documentation, training, and keys — no retainer lock-in</td><td data-label="Best fit">Owners and ops leaders who want clear architecture first or a bounded build handed back to their team</td></tr><tr><th scope="row">Traditional consulting or AI agencies</th><td data-label="Typical pricing model">Discovery calls first, then $10,000–$25,000 monthly retainers or open-ended hourly billing</td><td data-label="Time to usable plan or build">Weeks of sales calls and scoping before implementation starts</td><td data-label="Who owns the accounts &amp; system">Often tied to agency-managed workflows or ongoing support retainers</td><td data-label="Best fit">Large enterprises with multi-quarter budgets and dedicated vendor management</td></tr><tr><th scope="row">Freelance marketplaces</th><td data-label="Typical pricing model">Hourly ($50–$200/hr) or piecemeal project bids</td><td data-label="Time to usable plan or build">Varies widely; buyer must vet, architect, and QA every step</td><td data-label="Who owns the accounts &amp; system">Client owns accounts, but documentation and handover quality vary by contractor</td><td data-label="Best fit">Technical teams that already have a written specification and only need execution hours</td></tr><tr><th scope="row">DIY ChatGPT / Claude / Gemini</th><td data-label="Typical pricing model">$20–$30/user/month software seats plus internal staff trial-and-error time</td><td data-label="Time to usable plan or build">Immediate chat access, but months of scattered prompts without workflow governance</td><td data-label="Who owns the accounts &amp; system">You own everything, but adoption stalls without role owners and approval gates</td><td data-label="Best fit">Individual experimentation before committing to team-wide operational workflows</td></tr></tbody></table></div><p class="note">Compare <a href="/fixed-scope-ai-implementation-vs-agency-retainers">fixed-scope implementation vs. agency retainers</a> or <a href="/diy-ai-roadmap-vs-hiring-an-ai-consultant">a DIY AI roadmap vs. hiring a consultant</a>. No financial return or timeline is guaranteed outside a signed scope.</p></section>`;

// The compact block every landing page carries before its FAQ.
export const offersTable = () => `<section class="lp-offers" aria-labelledby="offers-h"><h2 id="offers-h">What does it cost?</h2><p>Published prices and a custom-service starting price, explained on the <a href="/pricing">pricing page</a>.</p><div class="table-wrap"><table><thead><tr><th scope="col">Offer</th><th scope="col">Price</th><th scope="col">What you get</th></tr></thead><tbody>${OFFERS.map(o => `<tr><th scope="row"><a href="${o.page}">${esc(o.name)}</a></th><td data-label="Price">${esc(o.display)}</td><td data-label="What you get">${esc(o.note)} ${esc(o.summary)}</td></tr>`).join('')}</tbody></table></div></section>`;

// The one inquiry form. Every page that shows it renders this string, and
// scripts/check-pages.mjs fails the build when any page's form differs from the home page's.
export const formHtml = (picked = '') => `<form id="spry-inquiry" method="POST" action="/api/inquiry" data-clarity-mask="True"><p hidden><label>Leave blank <input name="bot-field"></label></p><label>Name<input name="name" autocomplete="name" required maxlength="120"></label><label>Work email<input name="email" type="email" autocomplete="email" required maxlength="254"></label><label>Company / role<input name="company" maxlength="160"></label><label>What would you like to build?<textarea name="goals" required maxlength="3000" rows="4"></textarea></label><label>Where would you like to start?<select name="budget" required><option value="">Select one</option>${OFFERS.map(o => `<option value="${esc(o.formValue)}"${o.formValue === picked ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label><label class="check"><input type="checkbox" name="consent" required> I agree to be contacted about my inquiry and have read the <a href="/privacy">privacy notice</a>.</label><label class="check"><input type="checkbox" name="marketing"> Send me AI education and offers (optional; email confirmation required).<span class="optin-hint">If you tick this, look for an email from us to confirm (check spam too). Click its link within 7 days or you will not get these emails.</span></label><button class="button" type="submit">Send private inquiry ↗</button><p class="note">Please do not include passwords, API keys or confidential records.</p><p id="inquiry-status" role="status" aria-live="polite"></p><noscript>JavaScript is required to submit this inquiry.</noscript></form>`;
export const FORM = formHtml();

export const inquiry = ({ eyebrow = '09 / PRIVATE INQUIRIES', heading = 'Your next chapter<br><em>starts here.</em>', intro = 'Tell us what you want to become capable of doing, and pick where you would like to start: the Blueprint, a done-for-you Transformation or a custom Partnership.', picked = '' } = {}) =>
  `<section class="section inquiry" id="inquire"><div><p class="eyebrow">${eyebrow}</p><h2>${heading}</h2><p>${esc(intro)}</p></div>${formHtml(picked)}</section>`;

const longDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// A comparison page's firm list: each company described only by facts from its own site, each
// fact linked to the page it came from (scripts/check-pages.mjs fails a fact sourced elsewhere).
const host = u => new URL(u).hostname.replace(/^www\./, '');
function firms(page) {
  const items = page.firms.map(f => `<li><h3>${esc(f.name)}${f.us ? ' <span class="us">(us, the authors of this page)</span>' : ''}</h3><p class="firm-meta">${esc(f.kind)} · <a href="${esc(f.url)}" rel="noopener">${esc(host(f.url))}</a> · read <time datetime="${f.checked}">${longDate(f.checked)}</time></p><ul>${f.facts.map(x => `<li>${text(x.text)} (<a href="${esc(x.source)}" rel="noopener">source</a>)</li>`).join('')}</ul></li>`).join('');
  return `<section class="firms"><h2>${esc(page.firmsHeading)}</h2><p>${text(page.firmsIntro)}</p><ul class="firm-list">${items}</ul></section>`;
}

function block(s, page) {
  if (s.firms) return firms(page);
  if (s.grid) return `<section class="agency-compare"><h2>${esc(s.h2)}</h2>${gridTable()}${gridButton('grid')}<p class="grid-more"><a href="/sample-blueprint">See a sample Blueprint</a></p>${gridSmallPrint('#sources')}</section>`;
  let out = `<h2>${esc(s.h2)}</h2>` + (s.p || []).map(p => `<p>${text(p)}</p>`).join('');
  if (s.list) out += `<${s.list.type || 'ul'}>${s.list.items.map(i => `<li>${text(i)}</li>`).join('')}</${s.list.type || 'ul'}>`;
  if (s.table) out += `<div class="table-wrap"><table><thead><tr>${s.table.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.table.rows.map(r => `<tr>${r.map((c, i) => i === 0 ? `<th scope="row">${text(c)}</th>` : `<td data-label="${esc(s.table.head[i])}">${text(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  if (s.after) out += s.after.map(p => `<p>${text(p)}</p>`).join('');
  return `<section${s.id ? ` id="${s.id}" class="lp-${s.id}"` : ''}>${out}</section>`;
}

// Blueprint is the initial paid offer on every organic, profile and query entry.
// The top and final CTA are generated, not editable page-by-page (no missing pages).
// The $10K Transformation and $25K Partnership pages lead to their own inquiry with the offer already picked
// (her words 18 Dec 2026: "it needs to lead to the form to inquire about $10K and $25K"); the Blueprint is a quiet second link.
const INQUIRE = { install: 'Ask about the Transformation', engagement: 'Ask about a Partnership' };
const inquireAction = (o, position) => `<div class="lp-blueprint-action" data-inquire-cta="${position}"><a class="button lime cta-primary" href="#inquire" data-offer="${esc(o.formValue)}">${INQUIRE[o.id]} ↗</a><p>Tell us what you want built; a person reads every inquiry. Prefer to plan it yourself first? <a href="/blueprint">See the do-it-yourself Blueprint</a>.</p></div>`;
const blueprintAction = position => `<div class="lp-blueprint-action" data-blueprint-cta="${position}"><a class="button lime cta-primary" href="/blueprint">Start your Blueprint ↗</a><p>Get a professional implementation plan to use yourself; a separate eligible build is optional.</p></div>`;
// A page with its own Blueprint line names the price on the button and beside every Blueprint mention.
// A page with a heroNote keeps its first screen to one offer: the note under the button, no second exits.
const pricedAction = (position, line, { href = '/blueprint', more = true } = {}) => `<div class="lp-blueprint-action" data-blueprint-cta="${position}"><a class="button lime cta-primary" href="${href}">${text('Start the {assessment} Blueprint ↗')}</a><p>${text(line)}</p>${more ? `<p class="lp-more">${text('Or see [pricing](/pricing) and the [free AI tools](/free-ai-tools).')}</p>` : ''}</div>`;
const freeToolByIntent = Object.freeze({
 'ai-implementation-roadmap':'ai-ecosystem-builder',
 'how-much-do-ai-tools-cost-per-month':'ai-roi-calculator',
 'what-is-an-ai-readiness-assessment':'ai-readiness-assessment',
 'what-is-an-ai-agent-for-a-small-business':'build-your-ai-team',
 'how-long-does-an-ai-implementation-take':'ai-time-savings-audit',
 'why-do-ai-implementations-fail':'ai-readiness-assessment',
 'should-a-small-business-use-an-ai-receptionist':'industry-ai-opportunity-audit',
});
const freeToolsAction = page => {
  const target = page.freeTool || freeToolByIntent[page.slug] || 'ai-readiness-assessment';
  const label = target.split('-').map(x => x.toUpperCase()==='AI' ? 'AI' : x[0]?.toUpperCase()+x.slice(1)).join(' ');
  const paid = page.blueprintLine ? text('the {assessment} Blueprint') : 'a paid Blueprint';
  return `<aside class="lp-free-tool" aria-label="Free AI planning resources"><h2>Try a free planning tool</h2><p>Explore an interactive, no-purchase-required starting point before choosing ${paid}.</p><p><a href="/${esc(target)}">${esc(label)}</a> · <a href="/free-ai-tools">See all seven free resources</a></p></aside>`;
};
export function landing(page, all) {
  const related = (page.related || []).map(slug => all.find(p => p.slug === slug)).filter(Boolean);
  const isQuery = page.kind === 'question';
  const direct = page.kind === 'offer' && INQUIRE[page.offer] ? OFFERS.find(o => o.id === page.offer) : null;
  const priced = page.blueprintLine;
  const action = position => priced ? pricedAction(position, position === 'top' && page.heroNote || priced, { href: page.buyHref, more: !(position === 'top' && page.heroNote) }) : blueprintAction(position);
  const topFree = isQuery && !priced ? '<p><a href="/free-ai-tools">Explore all seven free AI resources ↗</a></p>' : '';
  const micro = priced ? fillPrices('{assessment} once · No call needed') : 'The Blueprint is our hero offer · Direct implementation inquiries welcome · No mandatory prerequisite';
  const intro = page.formIntro || fillPrices(`The ${priced ? '{assessment} ' : ''}Blueprint is available to purchase above without a call. Use this form if you have a question about a separately reviewed implementation.`);
  const body = `<main id="main"><section class="lp-hero dark"><div class="lp-hero-in"><p class="eyebrow">${esc(page.eyebrow)}</p><h1>${esc(page.h1)}</h1><p class="answer">${text(page.heroAnswer || page.answer)}</p>${direct ? inquireAction(direct, 'top') : action('top')}${topFree}${page.heroNote ? '' : `<p class="micro">${direct ? 'No Blueprint needed first · Scope and price confirmed in writing before any work' : micro}</p>`}</div></section><article class="lp-body">${page.slug === 'pricing' ? pricingCards() : ''}${page.sections.filter(s => !(page.slug === 'pricing' && s.table && s.h2.startsWith('Compare the three'))).map(s => block(s, page)).join('')}${page.kind === 'offer' && page.slug !== 'pricing' ? '<aside class="other-paths"><h2>Compare before you decide</h2><p>Every package has a distinct purpose. <a href="/pricing">See the side-by-side package cards</a> and <a href="/faq">read the buying and handover FAQs</a>.</p></aside>' : ''}<section id="faq"><h2>Frequently asked questions</h2>${page.faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${text(f.a)}</p></details>`).join('')}</section>${page.deptLink ? `<p class="lp-dept-link"><a href="/for-department-heads">${esc(page.deptLink)}</a></p>` : ''}${related.length ? `<section class="related"><h2>Related pages</h2><ul>${related.map(r => `<li><a href="/${r.slug}">${esc(r.linkText || r.h1)}</a></li>`).join('')}</ul></section>` : ''}${isQuery ? freeToolsAction(page) : ''}<p class="byline">By We Keep You Spry · Published <time datetime="${page.published}">${longDate(page.published)}</time> · Updated <time datetime="${page.updated}">${longDate(page.updated)}</time></p>${direct ? inquireAction(direct, 'bottom') : action('bottom')}</article>${inquiry({ eyebrow: direct ? 'PRIVATE INQUIRY' : 'OPTIONAL / PRIVATE INQUIRIES', heading: esc(page.formHeading || 'Discuss your scope.'), intro, picked:direct ? direct.formValue : '' })}</main>`;
  return { body, faq: page.faq.map(f => ({ q: f.q, a: plain(f.a) })) };
}

// FAQ pairs read from a rendered page's visible <details>, so FAQPage always matches what people see.
export function visibleFaq(html) {
  const sec = html.match(/<section[^>]*id="faq"[^>]*>([\s\S]*?)<\/section>/) || html.match(/<div[^>]*class="faq-list"[^>]*>([\s\S]*?)<\/div>/);
  if (!sec) return [];
  return [...sec[1].matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)].map(m => ({ q: strip(m[1]), a: strip(m[2]) }));
}
const strip = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").trim();

const ORG = {
  '@type': 'Organization',
  '@id': SITE.entityId || (SITE.url + '/#org'),
  name: SITE.name,
  alternateName: SITE.alternateNames || SITE.short,
  url: SITE.url + '/',
  logo: SITE.logo,
  email: SITE.email,
  slogan: SITE.slogan,
  ...(SITE.sameAs && SITE.sameAs.length ? { sameAs: SITE.sameAs } : {}),
  ...(SITE.parentOrganization ? { parentOrganization: SITE.parentOrganization } : {}),
};

export const service = () => ({
  '@type': 'Service', '@id': SITE.url + '/#service', name: 'AI implementation', serviceType: 'AI implementation consulting', provider: { '@id': ORG['@id'] }, areaServed: { '@type': 'Country', name: 'United States' },
  description: 'We Keep You Spry creates standalone AI Blueprints and offers separately approved bounded implementation and custom partnerships.',
  offers: OFFERS.map(o => ({ '@type': 'Offer', name: o.name, url: abs(o.page), priceCurrency: 'USD', ...(o.from ? { priceSpecification: { '@type': 'PriceSpecification', minPrice: o.price, priceCurrency: 'USD' } } : { price: o.price }), description: `${o.note} ${o.summary}` })),
});

// A page whose own structured data (HowTo, FAQ, list) was built elsewhere: add the site's Organization and a
// WebPage node for this page, once, so every such page carries both (directory pages, her ask 23 Dec 2026).
export function withBase(ld, { path, title, description }) {
  const own = ld && ld['@graph'] ? ld['@graph'] : ld ? [Object.fromEntries(Object.entries(ld).filter(([k]) => k !== '@context'))] : [];
  const url = abs(path);
  return { '@context': 'https://schema.org', '@graph': [ORG, { '@type': 'WebPage', '@id': url + '#page', url, name: title, description, isPartOf: { '@id': SITE.url + '/#website' }, publisher: { '@id': ORG['@id'] } }, ...own.filter(n => n['@type'] !== 'Organization' && n['@type'] !== 'WebPage')] };
}

export function jsonld({ path, title, description, faq, home, offers, article, published, updated, crumb, crumbName, parentCrumb, speakable }) {
  const url = abs(path);
  const graph = [ORG];
  if (home) graph.push({ '@type': 'WebSite', '@id': SITE.url + '/#website', url: SITE.url + '/', name: SITE.name, alternateName: SITE.short, publisher: { '@id': ORG['@id'] } });
  graph.push({ '@type': article ? 'Article' : 'WebPage', '@id': url + '#page', url, name: title, ...(article ? { headline: crumb, author: { '@id': ORG['@id'] }, publisher: { '@id': ORG['@id'] }, datePublished: published, dateModified: updated, mainEntityOfPage: url } : { isPartOf: { '@id': SITE.url + '/#website' }, dateModified: updated }), description, ...(speakable ? { speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.answer'] } } : {}) });
  if (!home && crumb) {
    const items = [{ '@type': 'ListItem', position: 1, name: SITE.name, item: SITE.url + '/' }];
    if (parentCrumb) items.push({ '@type': 'ListItem', position: 2, name: parentCrumb.name, item: abs(parentCrumb.path) });
    items.push({ '@type': 'ListItem', position: items.length + 1, name: crumbName || crumb, item: url });
    graph.push({ '@type': 'BreadcrumbList', itemListElement: items });
  }
  if (offers) graph.push(service());
  // The purchase page has the actual buying URL and the same price constant as checkout.
  // Keep the independent package-details canonical and don't claim availability during maintenance.
  if (path === '/blueprint') {
    const o = OFFERS.find(o => o.id === 'assessment');
    graph.push({ '@type': 'Offer', '@id': url + '#offer', name: o.name, url, price: o.price, priceCurrency: 'USD', seller: { '@id': ORG['@id'] }, itemOffered: { '@type': 'Service', name: o.name, description: o.summary } });
  }
  if (faq && faq.length) graph.push({ '@type': 'FAQPage', '@id': url + '#faq', mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  return { '@context': 'https://schema.org', '@graph': graph };
}
