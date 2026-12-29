// Renders the AI workflow directory: the hub (/directory), the start-here guide (/directory/start-here/) and one
// page per entry (/directory/<slug>/). Data: site/directory-data.mjs. Every card and page is plain HTML (works
// without JavaScript); assets/directory.js only filters and searches the hub, shares, and sends the "email me this"
// box to /api/directory-email. Written for owners who are not technical (her words 18 Dec 2026): plain labels,
// every tool explained on the page that names it, and a start-here guide.
// No import from render.mjs: this file also runs in the Pages Function (server/directory-email.mjs), where
// render.mjs's node:fs reads are not available.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
import { ENTRIES, INDUSTRIES, KINDS, LEVELS, GLOSSARY, START_HERE, QUESTIONS, START_STEPS, START_FAQ } from './directory-data.mjs';

const indName = Object.fromEntries(INDUSTRIES);
const kindName = Object.fromEntries(KINDS);
const kindShort = { workflow: 'How-to', stack: 'Starter kit', tool: 'Private setup' };
const kindLabel = { all: 'Everything', workflow: 'Step-by-step guides', stack: 'Starter kits by industry', tool: 'Keep your data private' };
const kindBlurb = { all: 'Every free one-pager', workflow: 'One job, done for you, step by step', stack: 'The few tools to start with for your kind of business', tool: 'AI on your own computer, or connected only to files you pick' };
const bySlug = new Map(ENTRIES.map(e => [e.slug, e]));
export const level = e => LEVELS[e.level] || e.level;

export const entryPath = e => `/directory/${e.slug}/`;
export const entryImage = e => `/assets/directory/${e.slug}.png`;
// Search results cut a title near 60 characters and a description between about 140 and 160, so the page title and
// the meta description are fitted to those limits here, once, for every directory page (her ask 23 Dec 2026).
export const TITLE_MAX = 60, DESC_MIN = 140, DESC_MAX = 160;
// Every title names the site (Search Readiness b10): a base too long for either name is cut to make room, never
// left unnamed. directory-test.mjs fails an entry that would be cut, so give it a shorter seoTitle instead.
export const SHORT_BRAND = ' | WKYS';
export function fitTitle(base, suffixes = [' | We Keep You Spry', SHORT_BRAND]) {
  for (const s of suffixes) if ((base + s).length <= TITLE_MAX) return base + s;
  const room = TITLE_MAX - SHORT_BRAND.length;
  return (base.slice(0, room + 1).replace(/\s+\S*$/, '').slice(0, room)) + SHORT_BRAND;
}
const DESC_FILL = [' Free and plain English.', ' Steps, tools and what to watch out for.', ' A one-page guide from We Keep You Spry.', ' No jargon.'];
export function fitDescription(text) {
  const t = String(text).trim();
  if (t.length > DESC_MAX) return t.slice(0, DESC_MAX - 4).replace(/\s+\S*$/, '') + '…';
  if (t.length >= DESC_MIN) return t;
  let best = null;
  for (let m = 1; m < 1 << DESC_FILL.length; m++) {
    const add = DESC_FILL.filter((_, i) => m & 1 << i).join(''), total = t.length + add.length;
    if (total >= DESC_MIN && total <= DESC_MAX && (!best || Math.abs(total - 150) < Math.abs(best.length - 150))) best = t + add;
  }
  return best || t;
}
export const entryTitle = e => fitTitle(e.seoTitle || e.title);
export const entryDescription = e => fitDescription(e.summary);
export const START_PATH = '/directory/start-here/';

const tags = (e, max = 99) => `<p class="dir-tags"><span class="dir-kind">${esc(kindShort[e.kind])}</span>${e.ind.slice(0, max).map(i => `<span>${esc(indName[i])}</span>`).join('')}</p>`;

export function related(e, n = 3) {
  const score = o => o.ind.filter(i => e.ind.includes(i) && i !== 'any').length * 2 + (o.kind === e.kind ? 1 : 0) + (o.ind.includes('any') ? 0.5 : 0);
  return ENTRIES.filter(o => o !== e).map(o => [score(o), o]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0] || a[1].slug.localeCompare(b[1].slug)).slice(0, n).map(([, o]) => o);
}

// The plain-words lines for one entry: each glossary line whose term appears in its text or tool names.
// Tool and product names are matched as exact names (structure, not meaning).
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const has = (text, t) => new RegExp(`(^|[^A-Za-z0-9])${reEsc(t)}([^A-Za-z0-9]|$)`).test(text);
export function wordsFor(e) {
  const text = [e.title, e.summary, ...e.steps, e.watch, ...e.tools.map(([n]) => n)].join(' \n ');
  return GLOSSARY.filter(([terms]) => terms.some(t => has(text, t)))
    .map(([terms, line]) => [terms.filter(t => has(text, t)).slice(0, 3).join(', '), line]);
}

// The visible byline: the publisher is the author, with the About page behind the name.
const byline = '<p class="dir-byline">By <a href="/about">We Keep You Spry</a></p>';

// The questions on each one-pager, answered from that entry's own facts, and marked up as FAQPage from the same list.
export function faqFor(e) {
  const fields = e.ind.filter(i => i !== 'any').map(i => indName[i].toLowerCase());
  const who = !fields.length ? 'Owners of any kind of business: it does not depend on your industry.'
    : `${e.ind.includes('any') ? 'Any business, and especially' : 'It is written for'} ${new Intl.ListFormat('en-US').format(fields)}.`;
  return e.faq ?? [
    ['Do I need tech skills for this?', level(e)],
    ['What does it cost?', `${e.cost}. The tools named here are ${new Intl.ListFormat('en-US').format(e.tools.map(([n]) => n))}. Check each one's own pricing before you sign up.`],
    ['Who is this for?', who],
  ];
}
const faqSection = faq => `<section class="dir-faq"><h2>Frequently asked questions</h2><dl>${faq.map(([q, a]) => `<dt><strong>${esc(q)}</strong></dt><dd><p>${esc(a)}</p></dd>`).join('')}</dl></section>`;

const search = e => [e.title, e.summary, kindShort[e.kind], ...e.ind.map(i => indName[i]), ...e.tools.map(([n]) => n)].join(' ').toLowerCase();
const card = e => `<article class="dir-card" data-kind="${e.kind}" data-ind="${e.ind.join(' ')}" data-text="${esc(search(e))}"><a href="${entryPath(e)}">${tags(e, 2)}<h3>${esc(e.title)}</h3><p>${esc(e.summary)}</p><p class="dir-meta"><span class="dir-level dir-level-${e.level === 'Beginner' ? 'easy' : 'some'}">${esc(level(e))}</span><span>${esc(e.cost)}</span></p></a></article>`;
const questions = () => `<section class="dir-questions" aria-labelledby="dir-q-h"><p class="dir-label" id="dir-q-h">Questions owners ask</p><ul>${QUESTIONS.map(([q, href]) => `<li><a href="${href}">${esc(q)}</a></li>`).join('')}</ul></section>`;
const cta = h => `<section class="dir-cta"><p class="dir-label">Want it mapped to your business?</p><h2>${h}</h2><p>The SPRY AI Blueprint looks at how your business actually runs and lays out which AI to set up first, step by step, in plain words.</p><a class="dir-btn lime" href="/blueprint">See the SPRY AI Blueprint</a></section>`;

// "Suggest a workflow" (her ask, 25 Dec 2026): sent to the founder's review queue by /api/directory-suggest; nothing a
// visitor writes is published from it. The button works only once the script runs; without it, the email address does.
const suggestBox = () => `<section class="dir-email dir-suggest" id="suggest" aria-labelledby="suggest-h"><h2 id="suggest-h">Suggest a workflow</h2>
<p>Which job eats your week? Tell us in a line or two.</p>
<form data-dir-suggest novalidate>
<p hidden><label>Leave blank <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
<label>The task<textarea name="suggestion" rows="3" maxlength="600" required placeholder="Example: chasing unpaid invoices every Friday"></textarea></label>
<label>Your email (optional)<input type="email" name="email" autocomplete="email" maxlength="254"></label>
<p class="dir-privacy">We read suggestions before anything is added to the directory. Email is optional: we use it only to reply about your suggestion. Please leave out client names and private details. <a href="/privacy">Privacy</a></p>
<button class="dir-btn lime" type="submit" disabled>Send suggestion</button>
<p class="dir-status" data-suggest-status role="status"></p>
<noscript><p>This form needs JavaScript. Email your suggestion to <a href="mailto:hello@wekeepyouspry.com">hello@wekeepyouspry.com</a>.</p></noscript>
</form></section>`;

export function hubBody() {
  const kindButtons = [['all'], ...KINDS].map(([k], i) => `<button type="button" class="dir-type" data-filter-kind="${k}" aria-pressed="${i === 0}"><strong>${esc(kindLabel[k])}</strong><span>${esc(kindBlurb[k])}</span></button>`).join('');
  const indOptions = [['all', 'All industries'], ...INDUSTRIES].map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  const starts = START_HERE.map(s => bySlug.get(s)).filter(Boolean);
  const guides = Object.entries(INDUSTRY_PAGES).map(([slug, id]) => `<a href="/${slug}">${esc(indName[id])}</a>`).join('');
  return `<main id="main" class="dir">
<section class="dir-hero"><p class="dir-label">Free AI workflow directory · by We Keep You Spry</p><h1>AI for busy owners, <em>in plain English.</em></h1>
<p class="dir-lead">Free one-page guides to the everyday jobs AI can take off your plate: answering missed calls, writing up notes, chasing paperwork. Each one says what it does, the steps, the tools and what to watch out for. Most need no tech skills at all.</p></section>
<section class="dir-browse" aria-label="Browse the directory">
<div class="dir-types" role="group" aria-label="Choose a type">${kindButtons}</div>
<div class="dir-tools-row"><label class="dir-search"><span class="sr">Search</span><input type="search" data-filter-text placeholder="Search: missed calls, invoices, reviews…" autocomplete="off"></label>
<label class="dir-ind">Your industry <select data-filter-ind>${indOptions}</select></label></div>
<p class="dir-suggest-link">Can't find your task? <a href="#suggest">Suggest a workflow</a></p>
<section class="dir-start" aria-labelledby="dir-start-h"><div><p class="dir-label" id="dir-start-h">New to AI? Start here</p><p>Never set up an AI tool before? Read the <a href="${START_PATH}">five-step start-here guide</a>, then try one of these. Each takes an afternoon or less.</p></div>
<ol>${starts.map(e => `<li><a href="${entryPath(e)}">${esc(e.title)}</a></li>`).join('')}</ol></section>
${faqSection([
  ['How do I find a workflow for my business?', 'Search for the job you want to do, such as invoices or missed calls. Use the industry filter if you want examples for your line of work.'],
  ['How can I tell what a workflow costs?', 'Each card shows its starting cost. Open the guide to see which tools it uses and check their current prices before signing up.'],
])}
<div class="dir-grid">${ENTRIES.map(card).join('')}</div>
<p class="dir-empty" data-dir-empty role="status" hidden>Nothing matches yet. Try another word, "All industries" or "Everything". Or <a href="#suggest">suggest it</a>.</p>
</section>
${suggestBox()}
${questions()}
<nav class="dir-guides" aria-label="AI guides by industry"><p class="dir-label">AI guides by industry</p>${guides}</nav>
${cta('A plan for <em>your</em> business, not a list.')}
</main>`;
}

const SITE_URL = 'https://wekeepyouspry.com';
function shareRow(e) {
  const url = encodeURIComponent(SITE_URL + entryPath(e)), text = encodeURIComponent(e.title + ' (free one-pager)');
  return `<div class="dir-share" aria-label="Share this one-pager"><button type="button" class="primary" data-dir-share>Share</button><a href="https://www.linkedin.com/sharing/share-offsite/?url=${url}" target="_blank" rel="noopener">LinkedIn</a><a href="https://x.com/intent/post?url=${url}&amp;text=${text}" target="_blank" rel="noopener">X</a><a href="https://www.facebook.com/sharer/sharer.php?u=${url}" target="_blank" rel="noopener">Facebook</a><a href="mailto:?subject=${text}&amp;body=${url}">Email a friend</a></div>`;
}

export function entryBody(e) {
  const rel = related(e), words = wordsFor(e);
  return `<main id="main" class="dir dir-entry">
<nav class="dir-crumb" aria-label="Breadcrumb"><a href="/directory">AI workflow directory</a> / <span>${esc(kindName[e.kind])}</span></nav>
<article>
<header class="dir-entry-head">${tags(e)}<h1>${esc(e.title)}</h1><p class="dir-lead">${esc(e.summary)}</p>
${byline}
<dl class="dir-facts"><div><dt>Skill needed</dt><dd>${esc(level(e))}</dd></div><div><dt>Cost</dt><dd>${esc(e.cost)}</dd></div></dl>
${shareRow(e)}</header>
<section class="dir-steps"><h2>${e.kind === 'stack' ? 'What should you set up?' : 'How do you set it up?'}</h2><ol>${e.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></section>
${words.length ? `<section class="dir-words"><h2>What do the words on this page mean?</h2><dl>${words.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></section>` : ''}
<section class="dir-watch"><h2>What should you watch out for?</h2><p>${esc(e.watch)}</p></section>
<section class="dir-links"><h2>Which tools can you use?</h2><p class="dir-note">Examples, not endorsements. We are not paid by any of them.</p><ul>${e.tools.map(([n, u]) => `<li><a href="${esc(u)}" rel="nofollow noopener" target="_blank">${esc(n)}</a></li>`).join('')}</ul></section>
<section class="dir-links"><h2>Where can you check this?</h2><ul>${e.sources.map(([n, u]) => `<li><a href="${esc(u)}" rel="noopener" target="_blank">${esc(n)}</a></li>`).join('')}</ul></section>
${faqSection(faqFor(e))}
<p class="dir-stuck">Stuck on a step? Read the <a href="${START_PATH}">start-here guide</a>, or paste the step into any AI chat assistant and ask it to explain it in simpler words.</p>
</article>
<aside class="dir-email" aria-labelledby="dir-email-h"><h2 id="dir-email-h">Email me this one-pager</h2><p>Work through it later, or forward it to whoever will set it up.</p>
<form data-dir-email data-slug="${esc(e.slug)}" novalidate>
<p hidden><label>Leave blank <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
<label>Your email<input type="email" name="email" autocomplete="email" required maxlength="254"></label>
<label class="check"><input type="checkbox" name="marketing"> Also send me occasional We Keep You Spry emails about practical AI. I can unsubscribe any time.<span class="optin-hint">If you tick this, look for an email from us to confirm (check spam too). Click its link within 7 days or you will not get these emails.</span></label>
<button class="dir-btn lime" type="submit">Email it to me</button>
<p class="dir-note" data-dir-status role="status">We email you this one-pager once. Nothing else unless you tick the box (you'll get a confirm email first).</p>
</form></aside>
${rel.length ? `<section class="dir-related"><p class="dir-label">Related one-pagers</p><div class="dir-grid">${rel.map(card).join('')}</div></section>` : ''}
${cta('Which of these should <em>you</em> set up first?')}
</main>`;
}

// The start-here guide: five plain steps, three easy first one-pagers, and the questions a first-timer asks.
export function startBody() {
  const starts = START_HERE.map(s => bySlug.get(s)).filter(Boolean);
  return `<main id="main" class="dir dir-entry">
<nav class="dir-crumb" aria-label="Breadcrumb"><a href="/directory">AI workflow directory</a> / <span>Start here</span></nav>
<article>
<header class="dir-entry-head"><p class="dir-label">Start here · no tech skills needed</p><h1>Where to start with AI when you're not technical</h1>
<p class="dir-lead">You don't need to learn to code or hire anyone to get real help from AI this week. Five plain steps, then three easy first jobs to try.</p>
${byline}</header>
<section class="dir-steps"><h2>What are the five steps?</h2><ol>${START_STEPS.map(([h, p]) => `<li><strong>${esc(h)}.</strong> ${esc(p)}</li>`).join('')}</ol></section>
<section class="dir-related"><h2>Which jobs should you try first?</h2><div class="dir-grid">${starts.map(card).join('')}</div></section>
<section class="dir-faq"><h2>Questions first-timers ask</h2>${START_FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>
</article>
${questions()}
${cta('Want someone to pick the right first jobs <em>for you?</em>')}
</main>`;
}
export function startJsonld(abs) {
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'HowTo', name: "Where to start with AI when you're not technical", url: abs(START_PATH), step: START_STEPS.map(([h, p], i) => ({ '@type': 'HowToStep', position: i + 1, name: h, text: p })) },
    { '@type': 'FAQPage', mainEntity: START_FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: abs('/') },
      { '@type': 'ListItem', position: 2, name: 'AI workflow directory', item: abs('/directory') },
      { '@type': 'ListItem', position: 3, name: 'Start here', item: abs(START_PATH) }] }] };
}

// The one-pager as plain text, for the email (server/directory-email.mjs). Same words as the page.
export function entryText(e, origin) {
  const words = wordsFor(e);
  return [e.title, '', e.summary, '', `Skill needed: ${level(e)}. Cost: ${e.cost}.`, '',
    e.kind === 'stack' ? 'What to set up:' : 'How to set it up:', ...e.steps.map((s, i) => `${i + 1}. ${s}`), '',
    ...(words.length ? ['Words on this page:', ...words.map(([t, d]) => `- ${t}: ${d}`), ''] : []),
    `Watch out for: ${e.watch}`, '',
    'Tools you can use (examples, not endorsements):', ...e.tools.map(([n, u]) => `- ${n}: ${u}`), '',
    'Sources:', ...e.sources.map(([n, u]) => `- ${n}: ${u}`), '',
    `The page: ${origin}${entryPath(e)}`, `New to AI? Start here: ${origin}${START_PATH}`, `More free one-pagers: ${origin}/directory`].join('\n');
}

export const findEntry = slug => bySlug.get(slug) || null;

export function entryJsonld(e, abs) {
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'FAQPage', mainEntity: faqFor(e).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@type': 'HowTo', name: e.title, description: e.summary, url: abs(entryPath(e)), image: abs(entryImage(e)),
      author: { '@type': 'Organization', name: 'We Keep You Spry', url: abs('/about') },
      step: e.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, text: s })),
      tool: e.tools.map(([n]) => ({ '@type': 'HowToTool', name: n })) },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: abs('/') },
      { '@type': 'ListItem', position: 2, name: 'AI workflow directory', item: abs('/directory') },
      { '@type': 'ListItem', position: 3, name: e.title, item: abs(entryPath(e)) }] }] };
}

export function hubJsonld(abs) {
  return { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Free AI workflow directory', url: abs('/directory'),
    mainEntity: { '@type': 'ItemList', numberOfItems: ENTRIES.length, itemListElement: ENTRIES.map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(entryPath(e)), name: e.title })) } };
}

// The directory block on each industry landing page: that industry's one-pagers, linked both ways.
export const INDUSTRY_PAGES = {
  'ai-for-medical-practices': 'health', 'ai-for-wholesale-distribution': 'distribution', 'ai-for-manufacturing': 'manufacturing', 'ai-for-accounting-cpa-firms': 'accounting', 'ai-for-construction': 'construction', 'ai-for-wealth-management': 'wealth', 'ai-for-personal-injury-law': 'pi-law', 'ai-for-freight-brokerage': 'freight', 'ai-for-recruiting-staffing': 'staffing', 'ai-for-msp-it-services': 'msp', 'ai-for-home-service-companies': 'home-services', 'ai-for-insurance-agencies': 'insurance', 'ai-for-property-management': 'property', 'ai-for-private-equity-portfolio-operations': 'pe-ops' };
export function industryBlock(slug) {
  const id = INDUSTRY_PAGES[slug]; if (!id) return '';
  const list = ENTRIES.filter(e => e.ind.includes(id)).sort((a, b) => (a.kind === 'stack' ? -1 : 0) - (b.kind === 'stack' ? -1 : 0));
  return `<section class="growth-panel dir-industry" aria-labelledby="dir-ind-h"><h2 id="dir-ind-h">Free AI one-pagers for ${esc(indName[id].toLowerCase())}</h2><ul>${list.map(e => `<li><a href="${entryPath(e)}">${esc(e.title)}</a></li>`).join('')}</ul><p><a href="${START_PATH}">New to AI? Start here</a> · <a href="/directory">Browse the free AI workflow directory</a></p></section>`;
}
