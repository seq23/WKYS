// Renders the AI workflow directory: the hub (/directory) and one page per entry (/directory/<slug>/).
// Data: site/directory-data.mjs. Every card and page is plain HTML (works without JavaScript); assets/directory.js
// only filters the hub and sends the "email me this" box to /api/directory-email.
// No import from render.mjs: this file also runs in the Pages Function (server/directory-email.mjs), where
// render.mjs's node:fs reads are not available.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
import { ENTRIES, INDUSTRIES, KINDS } from './directory-data.mjs';

const indName = Object.fromEntries(INDUSTRIES);
const kindName = Object.fromEntries(KINDS);
const kindShort = { workflow: 'Workflow', stack: 'Starter stack', tool: 'Private / connected tool' };
const bySlug = new Map(ENTRIES.map(e => [e.slug, e]));

export const entryPath = e => `/directory/${e.slug}/`;
export const entryImage = e => `/assets/directory/${e.slug}.png`;
export const entryTitle = e => `${e.title} | Free AI Workflow | We Keep You Spry`;
export const entryDescription = e => e.summary.length <= 158 ? e.summary : e.summary.slice(0, 155).replace(/\s+\S*$/, '') + '…';

const tags = (e, max = 99) => `<p class="dir-tags"><span class="dir-kind">${esc(kindShort[e.kind])}</span>${e.ind.slice(0, max).map(i => `<span>${esc(indName[i])}</span>`).join('')}</p>`;

export function related(e, n = 3) {
  const score = o => o.ind.filter(i => e.ind.includes(i) && i !== 'any').length * 2 + (o.kind === e.kind ? 1 : 0) + (o.ind.includes('any') ? 0.5 : 0);
  return ENTRIES.filter(o => o !== e).map(o => [score(o), o]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0] || a[1].slug.localeCompare(b[1].slug)).slice(0, n).map(([, o]) => o);
}

const card = e => `<article class="dir-card" data-kind="${e.kind}" data-ind="${e.ind.join(' ')}"><a href="${entryPath(e)}">${tags(e, 2)}<h3>${esc(e.title)}</h3><p>${esc(e.summary)}</p><p class="dir-meta">${esc(e.level)} · ${esc(e.cost)}</p></a></article>`;

export function hubBody() {
  const blurb = { all: 'Every one-pager', workflow: 'One job, step by step', stack: 'The few tools to start with, by industry', tool: 'Keep data on your computer, or connect AI to your files' };
  const kindButtons = [['all', 'Everything'], ...KINDS].map(([k, v], i) => `<button type="button" class="dir-type" data-filter-kind="${k}" aria-pressed="${i === 0}"><strong>${esc(v)}</strong><span>${esc(blurb[k])}</span></button>`).join('');
  const indOptions = [['all', 'All industries'], ...INDUSTRIES].map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  return `<main id="main" class="dir">
<section class="dir-hero"><p class="eyebrow">FREE AI WORKFLOW DIRECTORY</p><h1>Practical AI you can set up <em>this week.</em></h1>
<p class="lead">Free one-pagers for owners and operators: what each workflow does, the steps in plain words, the tools to use and what to watch out for. No coding needed for most, and no time-saved promises we can't back up.</p></section>
<section class="dir-browse" aria-label="Browse the directory">
<div class="dir-types" role="group" aria-label="Choose a type">${kindButtons}</div>
<label class="dir-ind">Industry <select data-filter-ind>${indOptions}</select></label>
<div class="dir-grid">${ENTRIES.map(card).join('')}</div>
<p class="dir-empty" data-dir-empty role="status" hidden>Nothing of this type for that industry yet. Try "All industries" or "Everything".</p>
</section>
<section class="dir-cta dark"><p class="eyebrow">WANT IT MAPPED TO YOUR BUSINESS?</p><h2>A plan for <em>your</em> business, not a list.</h2><p class="lead">The SPRY AI Blueprint looks at how your business actually runs and lays out which AI to set up first, step by step.</p><a class="button lime" href="/blueprint">See the SPRY AI Blueprint</a></section>
</main>`;
}

const SITE_URL = 'https://wekeepyouspry.com';
function shareRow(e) {
  const url = encodeURIComponent(SITE_URL + entryPath(e)), text = encodeURIComponent(e.title + ' (free one-pager)');
  return `<div class="dir-share" aria-label="Share this one-pager"><button type="button" class="primary" data-dir-share>Share</button><a href="https://www.linkedin.com/sharing/share-offsite/?url=${url}" target="_blank" rel="noopener">LinkedIn</a><a href="https://x.com/intent/post?url=${url}&amp;text=${text}" target="_blank" rel="noopener">X</a><a href="https://www.facebook.com/sharer/sharer.php?u=${url}" target="_blank" rel="noopener">Facebook</a><a href="mailto:?subject=${text}&amp;body=${url}">Email a friend</a></div>`;
}

export function entryBody(e) {
  const rel = related(e);
  return `<main id="main" class="dir dir-entry">
<nav class="dir-crumb" aria-label="Breadcrumb"><a href="/directory">AI workflow directory</a> / <span>${esc(kindName[e.kind])}</span></nav>
<article>
<header class="dir-entry-head">${tags(e)}<h1>${esc(e.title)}</h1><p class="lead">${esc(e.summary)}</p>
${shareRow(e)}<dl class="dir-facts"><div><dt>Level</dt><dd>${esc(e.level)}</dd></div><div><dt>Cost</dt><dd>${esc(e.cost)}</dd></div></dl></header>
<section class="dir-steps"><h2>${e.kind === 'stack' ? 'What to set up' : 'How to set it up'}</h2><ol>${e.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></section>
<section class="dir-watch"><h2>Watch out for</h2><p>${esc(e.watch)}</p></section>
<section class="dir-tools"><h2>Tools you can use</h2><p class="note">Examples, not endorsements. We are not paid by any of them.</p><ul>${e.tools.map(([n, u]) => `<li><a href="${esc(u)}" rel="nofollow noopener" target="_blank">${esc(n)}</a></li>`).join('')}</ul></section>
<section class="dir-sources"><h2>Sources</h2><ul>${e.sources.map(([n, u]) => `<li><a href="${esc(u)}" rel="noopener" target="_blank">${esc(n)}</a></li>`).join('')}</ul></section>
</article>
<aside class="dir-email panel" aria-labelledby="dir-email-h"><h2 id="dir-email-h">Email me this one-pager</h2>
<form data-dir-email data-slug="${esc(e.slug)}" novalidate>
<p hidden><label>Leave blank <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
<label>Email<input type="email" name="email" autocomplete="email" required maxlength="254"></label>
<label class="check"><input type="checkbox" name="marketing"> Also send me occasional We Keep You Spry emails about practical AI. I can unsubscribe any time.</label>
<button class="button" type="submit">Email it to me</button>
<p class="note" data-dir-status role="status">We email you this one-pager once. Nothing else unless you tick the box (you'll get a confirm email first).</p>
</form></aside>
${rel.length ? `<section class="dir-related"><h2>Related one-pagers</h2><div class="dir-grid">${rel.map(card).join('')}</div></section>` : ''}
<section class="dir-cta dark"><p class="eyebrow">WANT IT MAPPED TO YOUR BUSINESS?</p><h2>Which of these should <em>you</em> set up first?</h2><p class="lead">The SPRY AI Blueprint looks at how your business actually runs and puts the right workflows in order, step by step.</p><a class="button lime" href="/blueprint">See the SPRY AI Blueprint</a></section>
</main>`;
}

// The one-pager as plain text, for the email (server/directory-email.mjs). Same words as the page.
export function entryText(e, origin) {
  return [e.title, '', e.summary, '', `Level: ${e.level}. Cost: ${e.cost}.`, '',
    e.kind === 'stack' ? 'What to set up:' : 'How to set it up:', ...e.steps.map((s, i) => `${i + 1}. ${s}`), '',
    `Watch out for: ${e.watch}`, '',
    'Tools you can use (examples, not endorsements):', ...e.tools.map(([n, u]) => `- ${n}: ${u}`), '',
    'Sources:', ...e.sources.map(([n, u]) => `- ${n}: ${u}`), '',
    `The page: ${origin}${entryPath(e)}`, `More free one-pagers: ${origin}/directory`].join('\n');
}

export const findEntry = slug => bySlug.get(slug) || null;

export function entryJsonld(e, abs) {
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'HowTo', name: e.title, description: e.summary, url: abs(entryPath(e)), image: abs(entryImage(e)),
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
export const INDUSTRY_PAGES = { 'ai-for-wholesale-distribution': 'distribution', 'ai-for-manufacturing': 'manufacturing', 'ai-for-accounting-cpa-firms': 'accounting', 'ai-for-construction': 'construction', 'ai-for-wealth-management': 'wealth', 'ai-for-personal-injury-law': 'pi-law', 'ai-for-freight-brokerage': 'freight', 'ai-for-recruiting-staffing': 'staffing', 'ai-for-msp-it-services': 'msp', 'ai-for-home-service-companies': 'home-services', 'ai-for-insurance-agencies': 'insurance', 'ai-for-property-management': 'property', 'ai-for-private-equity-portfolio-operations': 'pe-ops' };
export function industryBlock(slug) {
  const id = INDUSTRY_PAGES[slug]; if (!id) return '';
  const list = ENTRIES.filter(e => e.ind.includes(id)).sort((a, b) => (a.kind === 'stack' ? -1 : 0) - (b.kind === 'stack' ? -1 : 0));
  return `<section class="growth-panel dir-industry" aria-labelledby="dir-ind-h"><h2 id="dir-ind-h">Free AI one-pagers for ${esc(indName[id].toLowerCase())}</h2><ul>${list.map(e => `<li><a href="${entryPath(e)}">${esc(e.title)}</a></li>`).join('')}</ul><p><a href="/directory">Browse the free AI workflow directory</a></p></section>`;
}
