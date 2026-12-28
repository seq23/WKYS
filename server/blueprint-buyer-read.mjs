// INTERNAL quality gate for a Blueprint before it is filed for the founder (owner's rulings 10 Dec 2026). Never
// customer-facing: nothing here is printed, emailed or shown to a buyer; a gap goes back to the writer as a rewrite within
// the bounded repair rounds of server/automation.mjs, and a Blueprint still short after them is held for the founder
// (REVIEW_UNRESOLVED), never sent. The price is settled and is never judged here: the gate judges the deliverable only.
// Two layers: code checks structure (structureFindings), and the independent check reads meaning (buyerReadPrompt,
// appended to the checker's system prompt so it rides the same route, model order and private-data rules as the review).
import {FULL} from './review-storage.mjs';
import {buyerFamily} from './assessment-structure.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {pageOneFigures,personalHours,planHoursFromSections} from './assessment-financial.mjs';
import {parseBlueprint} from '../assets/blueprint-view.js';
import {factsFindings} from './plan-facts.mjs';
import {quoteOnlyFindings,priceClaimFindings} from './vendor-prices.mjs';
import {stepShapeFindings,dayCountFindings} from './build-walk.mjs';
import {proseFindings,splitCtx} from './blueprint-prose.mjs';
import {claimFindings} from './assessment-qa.mjs';
import {cardFramesText,CARD} from './card-parts.mjs';
import {sellsToCustomers,growthFramesText,sponsorFrameText,GROWTH,SPONSOR} from './growth-parts.mjs';
import {decidedFindings,messageFindings} from './decided-facts.mjs';

// The peer in the buyer's own seat, per buyer family (server/assessment-structure.mjs buyerFamily), and what that peer
// would check first. Every family has its line; one missing is a test failure (scripts/blueprint-buyer-read-test.mjs).
export const SEAT=Object.freeze({
 solo:['a solo operator who has already rolled AI out in a one-person business like this one','every recurring admin task the intake names is covered (month-end close, chasing people for missing items, reconciliation, billing, client email), not only the first workflow listed'],
 owner:['an owner who has already rolled AI out across a business of this trade and size','the main read is the install path: each workflow\'s build steps in rank order, written so the office team can follow them'],
 multi_venture:['an operator who has already rolled AI out across several ventures at once, each with its own accounts and books','every venture the intake names has its own plan, tools and accounts; no venture is left out or merged into another'],
 functional:['a functional lead who has already rolled AI out in their own department and won approval from above','the rollout fits the department\'s real work and team roles, and the approval the lead needs is written out ready to send'],
 ai_leader:['an enterprise AI leader who has already taken AI from pilot to production under security, privacy and procurement review','evaluations, cost per run, data controls and the path from pilot to production fit their stack and the AI they already own'],
 technology:['a technology leader who has already shipped AI into a software company\'s own operations','evaluations, cost per run, the security and architecture gate and the path to production fit their stack'],
 division:['a division head who has already rolled AI out across the departments of one division','the order across departments, the executive sponsor memo and each department head\'s brief are ready to use'],
 pe:['an operating partner who has already rolled AI out in portfolio companies','the value thesis, the first 100 days and what repeats in the next company are concrete for this company'],
 champion:['an internal champion with no budget of their own who has already run a pilot and won a VP\'s sign-off','their own do-it-yourself rollout is complete, and what the VP needs to say yes fits on one page'],
 personal:['an individual who has already set AI up for their own personal admin','a complete do-it-yourself setup for their personal admin, counted in hours back each week; never a case made in dollars'],
 combined:['someone who has already set AI up for a business and for their personal admin, kept apart','the business plan and the personal setup are both complete, and personal hours never count as business value'],
});
// What an agency AI readiness sprint delivers (owner's bar, 10 Dec 2026); a Blueprint covers all eight for this buyer's
// business, plus the step-by-step install a sprint does not give. Internal only: no comparison is printed to a buyer.
export const SPRINT=Object.freeze(['a current-state read of their workflows, tools and data','a use-case inventory prioritized by impact and effort','data and tool readiness for each use case','risk, governance and an AI use policy fitted to them','people: who owns what, the skills needed, change and adoption','a phased rollout roadmap for the first 30, 60 and 90 days','a business case for each workflow, stated as estimates','tool and vendor picks with their setup']);
// The readers of the text (the owner's panel, 10 Dec 2026). The fourth, a designer of premium client deliverables,
// judges the rendered pages; see ## Not built in the PR that added this file.
// Reader (D), only for buyers whose customers buy from them: the buyer's own customer, on the growth copy (growth
// message, 19 Dec 2026). A meaning read by the model, never a word match in code.
export const SWITCH_READER=' (D) The buyer\'s own customer, deciding whether to switch: the intake says who the best customers are and why they pick this business. Would that customer switch on that reason, and does every pitch, offer, page and ad in Growth moves lead with it inside the legal floor? File under Growth moves copy that any business could send, that drops or buries the reason, or that leaves out a condition changing the offer; file an invented result, figure about the business, testimonial, review, client name or guarantee under whichever section prints it. When the intake gives no reason, its absence is not a finding; an invented one is.';
export function buyerReadPrompt(answers={}){
 const family=buyerFamily(answers),[seat,focus]=SEAT[family]||SEAT.owner;
 return ' BUYER READ (internal; quality only, never the price, which is settled and never judged). Read the finished Blueprint as each of these readers at once, the bar being A players building for A players: if any of them would be embarrassed to put their name on it, it is not done. (A) A digital products expert who has built and sold premium playbooks, toolkits and courses: does it feel premium from the first page, are the quick wins clear early, is it easy to follow (order, checklists, text to copy), and is anything filler or generic? (B) A partner at an AI implementation firm that sells AI readiness assessments and then does the installs: does this let the client do alone what that firm would bill for, with every workflow scoped, tools picked and configured, prompts written, data access set, guardrails and owner checks named, and a rollout order? That partner also holds it to everything an agency AI readiness sprint delivers for this buyer\'s business, and a missing component is a gap: '+SPRINT.map((c,i)=>'('+(i+1)+') '+c).join('; ')+'; and, beyond a sprint, step-by-step do-it-yourself install and configuration of each workflow. (C) '+seat+': could I follow this Monday morning with my tools and my team, and where would I get stuck? This buyer would check first that '+focus+'. '+(sellsToCustomers(answers)?SWITCH_READER+' ':' ')+'File a finding for each gap against three questions: (1) can this buyer, alone, install and configure AI across everything in scope in one go from this document, every workflow they named covered with concrete steps, tool settings, prompts and checks for their tools, team and data, in an order they can follow without hiring anyone; (2) is every step specific to their business (their workflows, tools, people, exceptions and constraints from the intake), never generic advice; (3) does any step stop and leave them stuck (missing setup, an unexplained term, a cost or payback left as pending quote, contact the vendor or get a quote with nothing to do next, an access or approval with no one named). File each finding under the section that must change (a missing workflow or task under Workflow inventory or Prioritized opportunities; a quote with no range under Cost assumptions; never under Costs and capacity, which the server calculates) and word it as the gap itself, never as a reference to this read. The hours and money figures are supporting estimates: a figure being low is never a finding, and nothing is ever filed over the price of the Blueprint.';
}

// Layer (a), code: structure only. Returns {findings:[{section,issue}], warnings:[code]}. A finding is a rewrite reason for
// the writer (same shape as a checker finding); a warning is recorded on the internal review and blocks nothing.
// MAIN_READ_CHARS: about 30 pages of main read at ~3,000 characters a page; warned past it with a 10% cushion, never failed.
export const MAIN_READ_CHARS=90000;
const APPENDIX=new Set(['Build specifications','Personalized prompt library','Learning curriculum','Ownership transfer','Technology alternatives']);
// facts (optional): {evidence, today} for the facts sheet checks (server/plan-facts.mjs): dates beside day and week
// numbers, evidence IDs beside products, equations shown.
// A number in a workflow's aim that the buyer's answers do not hold is told to the founder; the plan still ships.
const figures=t=>(String(t??'').match(/\d+(?:[.,]\d+)*/g)||[]).map(n=>n.replaceAll(',',''));
const aimNumberNotes=(answers,decisions)=>{const known=new Set(figures(JSON.stringify(answers??{})));
 return (Array.isArray(decisions?.workflows)?decisions.workflows:[]).flatMap(w=>{const metric=String(w?.aim?.metric??''),missing=figures(metric).filter(n=>!known.has(n));
  return missing.length?[{section:'Decided record',issue:`${w.workflow_id} aim states ${[...new Set(missing)].join(', ')}, which the buyer's answers do not hold: "${metric.slice(0,160)}"`,note:true}]:[];});};
export function structureFindings(answers={},sections={},report=null,facts=null){
 const findings=[],warnings=[],family=buyerFamily(answers);
 const rows=Array.isArray(sections?.['Prioritized opportunities'])?sections['Prioritized opportunities']:[];
 if(family==='personal'){
  // Personal: the hours back each week are the figure; the setup counts personal hours only.
  const fig=pageOneFigures(answers,sections);
  if(fig&&!(fig.hours_week>0))findings.push({section:'Prioritized opportunities',issue:'The personal hours back each week are missing or zero: give every planned workflow its hours a week from the personal hours the intake entered, so the setup shows the time it gives back.'});
 }else{
  const model=calculateFinancialModel(answers);
  if(model.status==='ready'){
   if(planHoursFromSections(sections)===null)findings.push({section:'Prioritized opportunities',issue:'A business workflow has no readable hours_week (a plain number of hours a week), so the hours back and what they are worth cannot be shown: give every planned business workflow its hours a week.'});
   const fig=pageOneFigures(answers,sections);
   if(!fig)findings.push({section:'Cost assumptions',issue:'The plan\'s own costs cannot be read, so the one-page answer has no cost: write every setup_cost and recurring_cost in the required shape.'});

  }
  // A combined buyer's personal hours stay out of business value (p9, 10 Dec 2026): personal intake hours with no workflow
  // marked "N personal" means they were pooled into business hours.
  if(family==='combined'&&Number(answers.personal_eligible_hours_week)>0&&rows.length&&!rows.some(r=>personalHours(r?.hours_week)))findings.push({section:'Prioritized opportunities',issue:'The personal workflows\' hours are counted with the business hours: write each personal workflow\'s hours_week as a number plus the word personal (for example 2 personal) so they stay out of every business figure.'});
 }
 const main=Object.entries(sections||{}).filter(([h])=>!APPENDIX.has(h)).reduce((n,[,v])=>n+JSON.stringify(v??'').length,0);
 if(main>MAIN_READ_CHARS*1.1)warnings.push('MAIN_READ_LONG');
 if(facts)findings.push(...factsFindings(sections,facts));
 // The shared call's decisions, the excluded ventures and the buyer's data rules (server/decided-facts.mjs), by name.
 if(facts?.decided)findings.push(...decidedFindings(sections,{...facts.decided,evidence:facts.evidence||[],today:facts.today||facts.decided.today||null}));
 // Every message or template a workflow names is printed in that workflow (class D, decided-facts.mjs messageFindings).
 if(facts?.decided)findings.push(...messageFindings(sections,facts.decided.decisions));
 if(facts?.decided)findings.push(...aimNumberNotes(answers,facts.decided.decisions));
 // facts.prose ({facts:[the writer's input], checked:[headings a later call wrote]}): the #103 prose checks read those
 // sections against the facts sheet (the input and every other section, the shared ones), as the writer did per call.
 if(facts?.prose)findings.push(...proseFindings(...splitCtx(sections,facts.prose)));
 // A figure beside a tool priced on request (design v7 quote-only line) goes back to its section for the rewrite.
 findings.push(...quoteOnlyFindings(sections),...priceClaimFindings(sections),...dayCountFindings(sections));
 if(report)findings.push(...renderedFindings(report));
 // Missing step numbers never hold an order, so they are kept out of findings: the passing draft's editor round asks for
 // them, and unfixed they ride as notes (the plan prints whole without them).
 // A small difference (note:true) is never a rewrite or a hold: it rides with the shape notes to the founder.
 return {findings:findings.filter(f=>!f.note),warnings,shape:[...stepShapeFindings(sections),...findings.filter(f=>f.note)]};
}
// Merge the code findings into one checker verdict: any finding fails it; at most the review contract's count, checker first.
export function withStructure(verdict,structure){
 if(!structure?.findings?.length)return verdict;
 const seen=new Set(verdict.findings.map(f=>f.section+'\u0000'+f.issue)),add=structure.findings.filter(f=>!seen.has(f.section+'\u0000'+f.issue));
 // A red one is never cut off by a long checker list; the red mark is code's own and leaves here (automation.mjs keeps it).
 const reds=add.filter(f=>f.red),all=[...verdict.findings.slice(0,Math.max(0,FULL.max-reds.length)),...reds,...add.filter(f=>!f.red)];
 return {...verdict,verdict:'fail',findings:all.slice(0,FULL.max).map(({red,...f})=>f)};
}

// Layer (a) on what the buyer reads (her bar, 10 Dec 2026: "judge the presentation as well"): the Blueprint as the web view
// and the PDF lay it out (evidence codes are numbered by citeIds and tested in the view test). Raw markdown, a table drawn in pipes or an empty
// section reads as unfinished work to a $1,500 buyer: each is a rewrite reason for the section it sits in.
// Paid TEST p9 on b4cdbc9 (11 Dec 2026): the checker passed the draft, and this layer then called a sample row the buyer
// pastes ("Client first name: Dana | Done this week: ...") a table drawn in pipes; the extra repair was followed by a
// check that failed on another section, and the paid draft was held. A table drawn in pipes is a row that opens and closes
// with a pipe ("| a | b | c |": a pipe opening the field or a line, or three cells closing it with a pipe) or a separator
// row ("|---|"); text with pipes only between values is a list a person reads in one line, and is left alone.
const MARKDOWN=/(\*\*[^*]+\*\*|__[^_]+__|^#{1,6}\s|```|\[[^\]]+\]\(https?:)/m,PIPES=/\|\s*:?-{3,}:?\s*\||(?:^|[\n\u00b6])\s*\|(?:[^|\n\u00b6]+\|){2,}|(?:\|[^|\n\u00b6]+){3,}\|\s*(?=[\n\u00b6]|$)/;
export function renderedFindings(report){
 const parsed=typeof report==='string'?parseBlueprint(report):null;if(!parsed)return [];
 const out=[],seen=new Set(),add=(section,issue)=>{const k=section+'\u0000'+issue;if(!seen.has(k)){seen.add(k);out.push({section,issue});}};
 for(const s of parsed.sections){
  if(s.appendix)continue;
  if(!s.records.length&&!s.financial){add(s.heading,'This section prints with nothing under it: write its records or leave the heading out.');continue;}
  for(const r of s.records)for(const t of [...r.fields.map(f=>f.value),...r.unknowns]){
   if(MARKDOWN.test(t))add(s.heading,'Raw formatting marks (**bold**, # headings, code fences or [link](url)) print as typed: write plain sentences.');
   if(PIPES.test(t))add(s.heading,'A table is typed with | pipes inside a field and prints as broken text: put each row in its own record or a plain list.');
  }
 }
 return out.slice(0,6);
}

// The frames code prints beside the cards, the growth moves and the sponsor memo (stored in the publication export) read
// the buyer's answers and fixed lines; their text goes through the banned-claim checks like every model field. A frame
// that carries one is a finding on its section; no rewrite can change code text, so it holds the draft for the founder.
export function frameFindings(exp={}){
 const out=[],add=(section,t)=>{const c=claimFindings(t);if(c.length)out.push({section,red:true,issue:`The code-printed frame for this section carries ${c.join(', ')} (from the buyer's own words or a fixed line): the founder edits it before release.`});};
 if(Array.isArray(exp.card_frames))add(CARD,cardFramesText(exp.card_frames));
 if(exp.growth_frames)add(GROWTH,growthFramesText(exp.growth_frames));
 if(exp.sponsor_frame)add(SPONSOR,sponsorFrameText(exp.sponsor_frame));
 return out;
}
