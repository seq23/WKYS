import {esc} from './render.mjs';
import {schema} from '../server/assessment-structure.mjs';
import {scopes,buyers} from '../assets/assessment-questions.js';

// Public previews deliberately reveal only one short synthetic excerpt per chapter.
// Full synthetic fixtures remain under site/sample-fixtures and are NEVER copied to public/.
export const sampleCases=Object.freeze([
 {id:'solo-consultant',title:'Solo consultant',eyebrow:'ONE-PERSON BUSINESS',role:'Independent consultant',workflow:'Client-delivery status drafting from an authorized task board',value:'A bounded, independently owned workflow'},
 {id:'personal-planning',title:'Personal planning',eyebrow:'PERSONAL OPERATIONS',role:'Individual managing weekly priorities',workflow:'Draft-only planning reminders from a redacted task list',value:'Time scenarios without treating hours as cash'},
 {id:'multi-startup-operator',title:'Multi-venture founder',eyebrow:'TWO SEPARATE VENTURES',role:'Founder coordinating distinct ventures',workflow:'Separated owner-reviewed company updates',value:'Distinct systems, budgets and approvals'},
 {id:'combined-executive',title:'Personal + business',eyebrow:'SEPARATE PERSONAL AND BUSINESS LANES',role:'Executive with personal and business responsibilities',workflow:'Separate personal reminders and business workflow drafts',value:'Personal time distinct from business economics'}
]);
const h=v=>esc(v??'');
const excerpt=(row)=>{const value=Object.entries(row||{}).find(([k,v])=>!['fact_key','fact_quote','unknowns_or_assumptions','workflow_id'].includes(k)&&typeof v==='string'&&v.trim());return value?value[1].replace(/\s+/g,' ').slice(0,146)+(value[1].length>146?'…':''):'Example details depend on the purchased scope and confirmed evidence.';};
const descriptions={
 'Executive summary':'The decision, the intended outcome and major constraints.',
 'Current technology':'What the provided systems inventory supports, and what still needs verification.',
 'Prioritized opportunities':'Which workflows should come first and why.',
 'Architecture':'Components, data movement and failure boundaries.',
 'Cost assumptions':'Cost categories and assumptions requiring verification.',
 'Automation inventory':'Triggers, human checkpoints and exception handling.',
 'Security and permissions':'Access, data sensitivity and permission limits.',
 '30/60/90 roadmap':'A staged sequence with named exit gates.',
 'Three quick wins':'Small, reversible steps to start learning.',
 'Implementation options':'Buy, configure, build or hybrid choices with tradeoffs.',
 'Workflow inventory':'Inputs, owners, outputs and process boundaries.',
 'AI workforce blueprint':'Assistant roles, permitted actions and supervisors.',
 'Technology alternatives':'Relevant alternatives without unsupported vendor promises.',
 'Build specifications':'Implementation requirements for bounded workflows.',
 'Personalized prompt library':'Reusable draft prompts fitted to the workflow.',
 'Learning curriculum':'Skills, exercises and success checks for operators.',
 'Ownership transfer':'What the buyer receives to operate independently.',
 'Acceptance and rollback':'Tests, failure actions and recovery decisions.',
 'Financial scenarios':'Assumption-driven estimates; separate capacity from cash.',
 'Finished work':'Copy-paste emails, tailored prompts, checklists and policy starters ready to use the same day.',
 'What we would skip':'Tools, subscriptions and automations that are not worth your time or budget right now, and why.',
 'First five weeks':'Week-by-week operating sequence with named owners, checkpoints and reversible steps.',
 'For your situation':'Guidance tailored to your scope and buyer role, keeping personal time and business budgets cleanly separated.'
};
export const core19=Object.freeze(schema.filter(s=>!s.optional&&s.since===1).map(s=>s.heading));
export const v4Sections=Object.freeze(['Finished work','What we would skip','First five weeks','For your situation']);
export const previewSections=Object.freeze([...core19,...v4Sections]);
const v4ScopeExcerpts={
 'solo-consultant':{
  'Finished work':'Ready-to-send client status email template, redaction checklist, and weekly board-summary prompt fitted to solo delivery.',
  'What we would skip':'Skip multi-seat CRM automation suites and unattended client auto-senders until monthly delivery volume justifies added overhead.',
  'First five weeks':'Week 1: baseline five recent status updates. Week 2: test redacted draft prompt. Weeks 3–5: verify review time and lock weekly cadence.',
  'For your situation':'Built for a one-person consultancy: zero-IT maintenance, strict client confidentiality boundaries, and fast solo review.'
 },
 'personal-planning':{
  'Finished work':'Weekly priority review prompt, Sunday reset checklist, and a draft-only reminder template using redacted personal task lists.',
  'What we would skip':'Skip paid enterprise calendar bots and full-inbox write access; simple draft-only review keeps personal data under your control.',
  'First five weeks':'Week 1: export redacted task categories. Week 2: run two draft weekly plans. Weeks 3–5: tune reminder cadence and keep manual override.',
  'For your situation':'Tailored for personal operations: measures recovered hours cleanly without converting personal time into business cash claims.'
 },
 'multi-startup-operator':{
  'Finished work':'Separated venture update memo templates, per-company prompt headers, and a cross-venture permission boundary checklist.',
  'What we would skip':'Skip shared cross-venture data lakes and pooled billing accounts that blur ownership, access rights, or investor reporting.',
  'First five weeks':'Week 1: isolate Venture A and Venture B workspaces. Week 2: pilot owner-reviewed updates on Venture A. Weeks 3–5: replicate with separate gates.',
  'For your situation':'Designed for a multi-venture founder: distinct systems, budgets, and approval owners so one venture never leaks into another.'
 },
 'combined-executive':{
  'Finished work':'Dual-lane executive brief prompt, personal-vs-company redaction rules, and a ready-to-share team delegation checklist.',
  'What we would skip':'Skip unified personal-and-corporate assistants that mix private family schedules with company operational data.',
  'First five weeks':'Week 1: separate personal and business tool profiles. Week 2: launch draft-only executive brief. Weeks 3–5: delegate one bounded team workflow.',
  'For your situation':'Structured for an executive running personal and business lanes: personal time savings stay distinct from company financial scenarios.'
 }
};
const v4Highlights=Object.freeze([
 {
  tag:'PAGE 01 · EXECUTIVE BRIEF',
  title:'Page 1 Answer-on-One-Page',
  summary:'Your decision, top three priorities, five-week focus, and what to hold back—laid out on page one so you can read the verdict in two minutes.',
  cue:'Fictional excerpt · Decision & priority order',
  blurred:'Approve one bounded client-status workflow first using existing workspace permissions; hold multi-tool integrations until week-four acceptance checks pass.'
 },
 {
  tag:'READY TO USE · COPY-PASTE',
  title:'Finished Work Ready Today',
  summary:'Copy-paste emails, tailored prompts, review checklists, and policy starters written for your actual workflows so you can act the same day.',
  cue:'Fictional excerpt · Ready-to-send team memo & prompt',
  blurred:'Subject: Pilot scope for weekly status drafts — use redacted inputs only, log exceptions in the review column, and confirm sign-off before client release.'
 },
 {
  tag:'WEEKS 1–5 · EXECUTION',
  title:'First Five Weeks Plan',
  summary:'A week-by-week operating sequence with named owners, clear verification gates, and reversible checkpoints before you expand.',
  cue:'Fictional excerpt · Week 1 to Week 5 cadence',
  blurred:'Week 1: baseline five recent deliverables and set redaction rules. Week 2: test draft workflow in a private sandbox. Week 3–5: verify error rates and hand off.'
 },
 {
  tag:'SAVED BUDGET · GUARDRAILS',
  title:'What We Would Skip',
  summary:'An explicit list of tools, subscriptions, and automations that are not worth your time or budget right now—and the exact reason why.',
  cue:'Fictional excerpt · Hold or skip list',
  blurred:'Skip enterprise workflow suites and unattended inbox auto-senders; current volume does not justify annual seat minimums or uncontrolled outbound writes.'
 },
 {
  tag:'TAILORED BY BUYER TYPE',
  title:'For Your Situation',
  summary:'Written for your exact scope and role—personal, solo, multi-venture, executive, or team—keeping personal time distinct from business budgets.',
  cue:'Fictional excerpt · Scope & boundary framing',
  blurred:'Personal planning remains separate from client-delivery budgets; each venture keeps its own permissions, data boundary, and approval owner.'
 },
 {
  tag:'SCENARIO MODELING',
  title:'Conservative / Base / Optimistic Financial Scenarios',
  summary:'Assumption-driven ranges that separate recovered capacity from real cash impact, with every unverified figure clearly flagged.',
  cue:'Fictional excerpt · Three-case assumption range',
  blurred:'Conservative: 2.5 hrs/wk recovered capacity, $0 cash claim. Base: 5.0 hrs/wk capacity plus verified tool savings. Optimistic: contingent on full adoption.'
 },
 {
  tag:'SELF-SERVICE COMPANION',
  title:'Bring-Your-Own-AI Handoff',
  summary:'A private, source-linked instruction file to carry your approved Blueprint into Claude, ChatGPT, Gemini, Codex, or another compatible assistant.',
  cue:'Fictional excerpt · Assistant handoff rules',
  blurred:'Follow approved workflow W-01 only, operate on redacted test records first, verify every acceptance check, and pause for human approval before live writes.'
 }
]);
function v4Card(item){return `<article class="sample-v4-card"><p class="sample-v4-tag">${h(item.tag)}</p><h3>${h(item.title)}</h3><p>${h(item.summary)}</p><div class="sample-excerpt-frame"><span class="sample-excerpt-head">${h(item.cue)}</span><span class="sample-blur-line" aria-hidden="true">${h(item.blurred)}</span><span class="sample-blur-note">Fictional detail lines blurred — structure shown in full.</span></div></article>`;}
function previewCard(heading,index,sample,caseId='solo-consultant'){const first=sample.sections[heading]?.[0];const v4Ex=v4ScopeExcerpts[caseId]?.[heading];const example=v4Ex||(heading==='Financial scenarios'?'Conservative, base and optimistic estimates; unverified assumptions are labeled.':excerpt(first));return `<article class="sample-section-card"><span class="sample-num">${String(index+1).padStart(2,'0')}</span><div><h3>${h(heading)}</h3><p>${h(descriptions[heading])}</p><p class="sample-example"><strong>Fictional example:</strong> <span class="sample-blur-line" aria-hidden="true">${h(example)}</span></p></div></article>`;}
const serviceStatement='<p class="sample-boundary">Every paid Blueprint is checked independently and approved by a senior member of our team before delivery. Reviewers can hold or return a draft for correction. An approved Blueprint is advisory, not installed software, an inspected production environment, certified compliance, guaranteed savings or an automatic vendor quote.</p>';
const aiHandoff='<article class="sample-companion"><p class="eyebrow">INCLUDED SELF-SERVICE COMPANION</p><h3>Bring Your Own AI implementation handoff</h3><p>Carry your approved private Blueprint into Claude, ChatGPT, Gemini, Codex or a compatible LLM. Receive a source-linked copyable instruction, staged tasks, permission checkpoints, acceptance checks and rollback guidance. Your credentials and account access stay under your control. This companion is included alongside your complete personalized Blueprint.</p><p class="sample-example"><strong>Preview:</strong> <span class="sample-blur-line" aria-hidden="true">“Start with one approved workflow, use only redacted test data, demonstrate the acceptance test, and request approval before production changes.”</span></p></article>';
const offerings='<p><strong>Your $1,500 includes:</strong> your complete personalized Blueprint (Page 1 Answer-on-One-Page, ready-to-use Finished Work, First Five Weeks plan, What We Would Skip, scope-tailored guidance, and assumption-based financial scenarios where applicable), a private Bring Your Own AI handoff file for Claude, ChatGPT, Gemini or Codex, and a senior review by our team before release. No installation is included at this price.</p>';
function followup(selected){return `<details class="sample-companion" id="sample-followup" hidden><summary>Optional: email me practical next steps</summary><p>You can view all previews without signing up. If you want occasional guidance, request it here and confirm your email. No consultation or purchase is required.</p><form id="sample-followup-form"><label>Name <input name="name" type="text" autocomplete="name" maxlength="120" required></label><label>Email <input name="email" type="email" autocomplete="email" maxlength="254" required></label><label>Preview <select name="sample_case">${[{id:'overview',title:'Complete Blueprint overview'},...sampleCases].map(c=>`<option value="${h(c.id)}"${selected===c.id?' selected':''}>${h(c.title)}</option>`).join('')}</select></label><label>Scope (optional) <select name="scope"><option value="">Not selected</option>${Object.entries(scopes).map(([id,label])=>`<option value="${h(id)}">${h(label)}</option>`).join('')}</select></label><label>Role (optional) <select name="buyer"><option value="unknown">Other / unsure</option>${Object.entries(buyers).filter(([id])=>id!=='unknown').map(([id,label])=>`<option value="${h(id)}">${h(label)}</option>`).join('')}</select></label><div hidden><label>Leave blank <input name="bot-field" tabindex="-1" autocomplete="off"></label></div><label><input type="checkbox" name="consent" required> I agree to the <a href="/privacy">privacy policy</a> and storage of this request.</label><label><input type="checkbox" name="marketing" required> I request optional email guidance and understand I must confirm my email to receive it.</label><button type="submit" class="button">Request email follow-up</button><p id="sample-followup-status" role="status" aria-live="polite"></p></form></details><script type="module" src="/assets/sample-followup.js"></script>`;}
export function sampleHomeSpotlight(){return `<section class="section sample-home" aria-labelledby="home-sample-title"><p class="eyebrow">WHAT YOUR $1,500 PURCHASES</p><h2 id="home-sample-title">Preview every section of a SPRY AI Blueprint.</h2><p class="lead">See blurred-detail fictional excerpts across personal, solo, multi-venture and combined scopes. We show the exact deliverables and structure without publishing a full sample report.</p>${offerings}<div class="sample-actions"><a class="button lime cta-primary" href="/sample-blueprint">Preview every section</a><a class="button" href="/ai-opportunity-assessment">Get your personal Blueprint · $1,500</a></div>${serviceStatement}</section>`;}
export function sampleIndexBody(data){const featured=data.get('solo-consultant');return `<main id="main"><section class="sample-hero"><p class="eyebrow">SPRY AI BLUEPRINT · $1,500 · PUBLIC PREVIEWS</p><h1>Know what you get before you buy.</h1><p class="answer">A decision-ready AI implementation plan tailored to your situation—delivered within 72 hours of receiving your intake answers, complete with a Page 1 executive answer, ready-to-use finished work, a five-week execution plan, and a Bring Your Own AI handoff. Explore blurred-detail fictional excerpts below to judge structure and depth without exposing a full downloadable template.</p>${offerings}<div class="sample-actions"><a class="button lime cta-primary" href="/ai-opportunity-assessment">Start your $1,500 Blueprint</a><a class="button" href="/scenarios">Explore illustrative scenarios ↗</a></div>${serviceStatement}</section><section class="sample-main" aria-label="Blueprint deliverables"><h2>What your $1,500 Blueprint actually delivers.</h2><p class="lead">Every section header and deliverable structure is shown clearly below; fictional client detail lines are softly blurred so you can evaluate real depth before buying.</p><div class="sample-v4-grid">${v4Highlights.map(v4Card).join('')}</div></section><section class="sample-main" aria-label="Sample scopes"><h2>Choose a sample that resembles your situation.</h2><div class="sample-case-grid">${sampleCases.map(c=>`<article class="sample-case-card"><p class="eyebrow">${h(c.eyebrow)}</p><h3>${h(c.title)}</h3><p>${h(c.value)}</p><a href="/sample-blueprint-${h(c.id)}">Preview this sample</a></article>`).join('')}</div></section><section class="sample-main"><h2>Every section, one coherent implementation plan.</h2><div class="sample-section-grid">${previewSections.map((s,i)=>previewCard(s,i,featured,'solo-consultant')).join('')}</div>${aiHandoff}<p class="sample-fine">These examples are fictional, created offline with invented inputs and unverified economics. They are not actual customer outcomes or evidence of a completed human review. The purchased private report is tailored to your verified intake and approved scope.</p>${followup('overview')}</section></main>`;}
export function sampleDetailBody(c,sample){return `<main id="main"><section class="sample-hero"><p class="eyebrow">FICTIONAL PREVIEW · ${h(c.eyebrow)}</p><p><a href="/sample-blueprint">All Blueprint previews</a></p><h1>${h(c.title)} · section-by-section preview</h1><p class="answer"><strong>Illustrative situation:</strong> ${h(c.role)}. <strong>Example workflow:</strong> ${h(c.workflow)}. Each section below shows the structure with blurred fictional detail lines, never a complete downloadable template.</p>${serviceStatement}</section><section class="sample-main"><nav class="sample-case-switch" aria-label="Other sample scopes">${sampleCases.map(x=>`<a href="/sample-blueprint-${h(x.id)}"${x.id===c.id?' aria-current="page"':''}>${h(x.title)}</a>`).join('')}</nav><h2>Every section, tailored to this scope</h2><div class="sample-section-grid">${previewSections.map((s,i)=>previewCard(s,i,sample,c.id)).join('')}</div>${aiHandoff}<p class="sample-fine">Only these blurred fictional excerpts are public. Real recommendations, finished work, full cost models, technical specifications, prompts and your complete personalized Blueprint are delivered privately after independent review and senior team approval.</p><div class="sample-actions"><a class="button lime cta-primary" href="/ai-opportunity-assessment">Purchase your own $1,500 Blueprint</a><a class="button" href="/sample-blueprint">Compare other examples</a></div>${followup(c.id)}</section></main>`;}

// The page-by-page preview of one fictional TEST Blueprint (scripts/sample-blueprint-preview.mjs writes the manifest
// and images). Readable pages are images with their text below; every other page is a 40 px image, blurred again by
// CSS, under its section title. No later-page text is ever placed here (scripts/sample-preview-test.mjs).
export function samplePdfBody(m){
 const readable=m.pages.filter(p=>p.readable),total=m.page_count;
 const page=p=>p.readable
  ?`<li class="pdfp-page pdfp-readable" id="page-${p.n}"><figure><img src="${h(p.image)}" width="${p.width}" height="${p.height}" alt="Page ${p.n} of ${total}: ${h(p.title)} (fictional sample)" loading="${p.n<=2?'eager':'lazy'}" decoding="async"><figcaption><span>Page ${p.n} of ${total}</span> ${h(p.title)}</figcaption></figure><details class="pdfp-text"><summary>Read page ${p.n} as text</summary><div>${(p.text||[]).map(l=>`<p>${h(l)}</p>`).join('')}</div></details></li>`
  :`<li class="pdfp-page pdfp-blurred"><figure><div class="pdfp-blur" aria-hidden="true"><img src="${h(p.image)}" width="${p.width}" height="${p.height}" alt="" decoding="async"></div><figcaption><span>Page ${p.n} of ${total}</span> ${h(p.title)}</figcaption></figure></li>`;
 return `<main id="main" class="pdfp-main"><section class="sample-hero pdfp-hero"><p class="eyebrow">FICTIONAL SAMPLE · SPRY AI BLUEPRINT · $1,500</p><p><a href="/sample-blueprint">All Blueprint previews</a></p><h1>See a whole Blueprint, page by page.</h1><p class="answer">This is the full ${total}-page document, laid out as a buyer receives it, written for a <strong>fictional 420-person manufacturer</strong> from invented intake answers. The cover, contents, executive summary, first step and top opportunity are shown in full. The other ${total-readable.length} pages are blurred, with each page's section shown.</p><p class="pdfp-flag">Fictional company, invented figures. Not a real customer, not a real result and not a promise of savings.</p><div class="sample-actions"><a class="button lime cta-primary" href="/ai-opportunity-assessment">Start your $1,500 Blueprint</a></div></section>
<section class="pdfp-pages-wrap" aria-label="Sample Blueprint pages"><ol class="pdfp-pages pdfp-open">${m.pages.filter(p=>p.readable).map(page).join('')}</ol>
<h2 class="pdfp-sub">The other ${total-readable.length} pages</h2><p class="pdfp-note">Blurred in this preview. Your own Blueprint is written for your business and delivered to your private workspace as a PDF, with a workflow and financial workbook.</p><ol class="pdfp-pages pdfp-grid">${m.pages.filter(p=>!p.readable).map(page).join('')}</ol></section>
<section class="sample-main pdfp-end"><h2>Want one for your business?</h2><p>Your Blueprint covers every section tailored to your business, built from your own intake answers.</p><div class="sample-actions"><a class="button lime cta-primary" href="/ai-opportunity-assessment">Start your $1,500 Blueprint</a><a class="button" href="/sample-blueprint">See every section explained</a></div><p class="sample-fine">This sample is fictional, made from invented inputs, and its economics are unverified estimates. It is not an actual customer outcome.</p></section></main>`;
}
