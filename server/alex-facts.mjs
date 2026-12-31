// The facts Alex may state about refunds, privacy, samples and the offers, in ONE place (her order 22 Dec 2026, after the live
// questions showed Alex saying "30 days" for a refund that is really 24 hours). Prices come from assets/offer-facts.js, the one
// price source; the approval sentence comes from server/line-sets.mjs (counsel's wording of 11 Dec 2026). The refund and privacy
// facts below are the words of /refund-policy and /privacy; scripts/alex-facts-test.mjs fails the build when either page stops saying them.
import {offerFacts,refundFacts} from '../assets/offer-facts.js';
import {line} from './line-sets.mjs';
import {AGENCY_RANGE,GRID_SLUG,GRID_SOURCE_NOTE,gridRows,emailRows,BUY_HREF} from '../site/comparison-grid.mjs';
export {ALEX_LINK_PATHS} from '../assets/alex-links.js';
export const REFUND_CANCEL_HOURS=refundFacts.cancelHours;
export const REFUND_FEE_DOLLARS=refundFacts.feeDollars;
export const usd=n=>'$'+n.toLocaleString('en-US');
export const REFUND_DOLLARS=refundFacts.amountDollars;
// The published refund amounts Alex may quote besides the prices (each one a fact of /refund-policy).
export const AI_PLAN_COST='$20 to $30';
// What agencies publish for an assessment, in the grid's own figures (site/comparison-grid.mjs), written out for a sentence.
export const AGENCY_PRICES=AGENCY_RANGE.split('–');
export const AGENCY_LINE=`Agencies typically charge ${AGENCY_PRICES.join(' to ')} for an AI assessment`;
// The agency grid as the chat shows it (the owner, 30 Dec 2026: "the is it worth it questions need the grid comparison"): the grid's own short rows, the price
// first because that is what they asked about, and a link to the full one.
export const chatGrid=()=>{const rows=emailRows().map(r=>[r.label,r.agency,r.blueprint]),price=rows.pop();
 return {columns:['','Typical agency','Our Blueprint'],rows:[price,...rows],more:`See all ${gridRows().length} rows and the sources`,href:'/'+GRID_SLUG,note:GRID_SOURCE_NOTE,buy:BUY_HREF};};
export const FACT_AMOUNTS=()=>[...AGENCY_PRICES,usd(REFUND_DOLLARS),usd(REFUND_FEE_DOLLARS),AI_PLAN_COST,'about $20 a month'];
export const APPROVAL_LINE=line('email_assessment_welcome');
// What is true about the doubts buyers raise most (Dec 30, 2026: asked "why not just use ChatGPT", "is it worth it", "I am not technical" and "what
// results have customers gotten", Alex dodged each one and invented results). Every line is on /blueprint, /sample-blueprint or /solutions already.
export const ALWAYS_TRUTHS=[
 'Results: we have not published any customer results. Asked about them, say exactly that and never hint that some exist; the examples on our site are made up. No hours, sales or savings are promised.',
 'Patient, case or tax details: leave blanks for them in anything AI drafts.',
 'A person checks anything an AI writes before it goes out. A set message, such as a missed-call text, sends on its own.',
 'Agents: most people do not need them, at least not first. The workflow does the real work: the same steps, done the same way, AI drafting and a person checking. An agent is a nice extra, bells and whistles, for running a workflow already proven. Asked about agents, say that plainly and bring it back to what they do over and over.',
 'Texts to customers: only to people who agreed to be texted, with a way to opt out. Say so when you suggest texting.'
].join('\n');
export const blueprintTruths=(hidden=[])=>[
 'Why not just ChatGPT: they can, and for one question they should. The difference: the Blueprint starts from their own answers about their week, says which task to fix first and what to skip, and the prompts are finished, with files they upload once so their own ChatGPT, Claude or Gemini already knows their business.',
 'Is it worth it: yes when several tasks eat their week, because the emails, prompts and checklists come finished and they pay once. If anything in it is unclear or does not fit their business, we revise it free within one week of delivery. For one small problem a free guide is enough.',
 'Not technical: the setup steps are written out for a normal web browser (or a desktop app or terminal), and take about one to two working days of their time.'+(hidden.includes('transformation')?'':' If they would rather not do it, that is the Transformation.'),
 'What arrives: a written plan in two parts, the Blueprint with a one-page summary up front and the Workbook with each plan in full, plus the files for their own AI. To buy: /blueprint.',
 'Software they already use: the plan is built around it. Whether one product can do one thing depends on that product, so never say it works with, connects to or integrates with theirs; ask which one it is.',
 `Other costs: their own AI plan, usually ${AI_PLAN_COST} a person a month, paid to that company and not to us.`,
 'Who it fits: a one-person business; an owner with several businesses (one Blueprint ranks the work per business and keeps their tools, data and approvals apart); one department (several departments: one Blueprint each is the cheaper start); a household (school emails, sports calendars, renewals, meal planning, family logistics, with a morning email and strict family privacy lines). Business and personal can share one, kept apart. Each investor-owned portfolio company needs its own.',
 'Dashboard: the plan covers a morning email plus a private page on their own account with the few numbers they track. Several businesses: the email has a section for each. They set it up; the email works alone too.'
].join('\n');
// `hidden` lists the offers this visitor turned down: their facts are left out, so Alex is not told about them.
export const alexFactsText=(hidden=[])=>[
 hidden.includes('blueprint')?'Refunds: the terms are on /refund-policy.':`Refunds (asked about refunds: state these terms in one sentence, then give the link /refund-policy; never say 30 days): cancel within ${REFUND_CANCEL_HOURS} hours of purchase, before delivery, for ${usd(REFUND_DOLLARS)} (${offerFacts.assessment.display} less a flat ${usd(REFUND_FEE_DOLLARS)} fee); after that or after delivery, generally no change-of-mind refund.`,
 `Privacy (link /privacy): paid intake goes only to commercial AI providers that do not train on customer inputs, with consent; we never sell information; Stripe takes payment, we never see card numbers; Cloudflare Workers AI, which runs this chat, says it keeps no inputs or outputs once the reply is delivered; type no confidential details.`,
 hidden.includes('transformation')?'':`Transformation (${offerFacts.install.display}, link /solutions): done for you, not self-service. For an eligible, separately agreed, bounded scope we set up and configure existing AI tools across the agreed workflows, test them, document and train the team, then hand over the keys, under a target 30-day plan that is not a guarantee. We never build or code custom tools or software in the Transformation. You can skip the Blueprint and inquire directly. A person decides whether a Blueprint payment counts toward it; never promise it.`,
 hidden.includes('partnership')?'':`Partnership (${offerFacts.engagement.display}, link /solutions): done-for-you setup across a wider custom scope, owner-reviewed, quoted by a person; it can include building custom tools; never promise a specific tool or a timeline. Only the Blueprint is self-service: a plan you install and configure yourself. Asked to build a custom tool, or custom work across several companies or departments, or ongoing work: Partnership.${hidden.includes('transformation')?'':' Asked to do the setup for them: Transformation.'} A plan only: Blueprint.`,
 hidden.includes('tools')?'':`Free next step: /free-ai-tools is our free AI tools page (a readiness assessment, an ROI calculator and more; free to use, no credit card).`,
 hidden.includes('blueprint')?'':`Sample: /sample-blueprint is a free preview with made-up examples; some details are blurred, so it shows what is in one and how it is laid out. Timing: we aim to have your Blueprint ready within 72 hours of your intake answers; that is a target, not a guarantee.`,
 `HOW IT IS MADE: if asked whether AI writes it, who writes it or how, say exactly: "I can't share how a Blueprint is produced. ${APPROVAL_LINE} You can see what you receive at /sample-blueprint." Add nothing else.`
].filter(Boolean).join('\n');
