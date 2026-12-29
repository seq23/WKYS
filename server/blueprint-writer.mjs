// The split Blueprint writer (her ruling 5 Dec 2026: every workflow the buyer lists gets its full plan, no cap).
// One call cannot hold many workflows: Claude writes about 114 to 125 tokens a second against a 96K-token ceiling, a
// 14-minute call and a 14-minute job lease, which fits four or five workflows. So the Blueprint is written in two
// stages inside one lease:
//  1. one shared call ranks every listed workflow (Workflow inventory W1..Wn, Prioritized opportunities) and writes
//     the cross-workflow sections;
//  2. per-workflow calls of PART_SIZE (2) workflows, at most PART_PARALLEL (5) at once: 15 workflows are 8 parts in two
//     rounds (v7 PD21; plan ambiguity 1). A round that does not fit the run resumes next run from saved steps;
//  3. after the parts, one finishing call writes the version 4 sections that serve the buyer directly (What we
//     would skip, First five weeks, For your situation) from the shared sections; Finished work is in each part (v8 P7).
// Then the growth call (G2 moves) and, for the D1 types, the sponsor call, both before the finishing call (v7 PD21).
// Calls per Blueprint: 3 + parts + 1 sponsor (4 to 12). The database caps live in server/blueprint-limits.mjs CALL_CAPS and
// supabase/blueprint-writer-v7.sql.
// The parts are merged into one structured document that goes through the same parse, QA, review and publication
// checks as before. A call whose output has the wrong shape is rewritten (that call only) while the budget lasts.
import {agentNote} from './agent-type.mjs';
import {need,HttpError} from './funnel.mjs';
import {PART_SIZE_V7,PART_PARALLEL_V7,PARTS_MAX,EXTRA_PART_CALLS,PART_TRANSIENT_RETRIES,CALL_CAPS,WRITER_CALL_REWRITES} from './blueprint-limits.mjs';
import {calendarLine,planFacts,factsFindings,FACTS_RULE,weekOne,weekLabel,planHolidays} from './plan-facts.mjs';
import {pageOneFor} from './blueprint-plan.mjs';
import {DECIDED_RULE,DECISIONS_SHAPE,tokensShape,decisionsIssue,snapHours,decidedFindings,cleanSections,plainHours,weekNumber} from './decided-facts.mjs';
import {applyFills,namedPlan,shareSetup,FILL_RULE} from './decided-fills.mjs';
import {quoteOnlyFindings,priceClaimFindings,tokenPrices} from './vendor-prices.mjs';
import {dayCountFindings} from './build-walk.mjs';
import {cardIssue,cardContext,CARD} from './card-parts.mjs';
import {proseFindings,calendarNote} from './blueprint-prose.mjs';
import {GROWTH,SPONSOR,growthIssue,growthContext,sponsorIssue,sponsorInput,SPONSOR_READS,growthMoveNames} from './growth-parts.mjs';
import {planHours,personalHours} from './assessment-structure.mjs';
import {CURRENT_VERSION,schema,structurePrompt,writtenSections,rowRange,rowAccept,withoutTrailingJunk,unfence,elevationIssue,finishedIssue,buyerFamily,teamRoles,intakeFacts,alignIntakeEvidence,SITUATION_KINDS,ROADMAP,PROMPTS,SUGGEST_TO,UNPLANNED,WORKFLOW_MAX,FINISHED,SKIP,FIRST_WEEKS,SITUATION} from './assessment-structure.mjs';
import {stampSheets,designFindings} from './sheet-designs.mjs';

// v7 (PD21, plan ambiguity 1): two workflows per part call, at most PART_PARALLEL at once, so 15 workflows are 8 parts
// in two rounds (server/blueprint-limits.mjs). Any call that nears the output cap splits again, never shortens.
export const PART_SIZE=PART_SIZE_V7,PART_SIZE_MAX=PART_SIZE_V7,PART_PARALLEL=PART_PARALLEL_V7,VERSION=CURRENT_VERSION;
// The database's per-attempt cap on 'generation_part' calls (supabase/blueprint-writer-v7.sql): every part, the growth,
// sponsor and finishing calls, and one inline retry.
export const PART_CALLS_MAX=CALL_CAPS.generation_part;
if(PARTS_MAX+EXTRA_PART_CALLS.length+PART_TRANSIENT_RETRIES>PART_CALLS_MAX)throw new Error('Parts and the extra calls exceed the database part-call cap');
export {WORKFLOW_MAX};
const hasWorkflow=s=>s.fields.includes('workflow_id');
// Each workflow's own plan. Workflow inventory and Prioritized opportunities carry workflow IDs too, but they are the
// ranking itself, so the shared call writes them; Three quick wins pick across workflows.
// Finished work is written in each workflow's own part (v8 P7), from the prompts that same call writes, so every
// workflow gets one and it never drifts from its own prompt library; the finishing call keeps the three sections below.
export const FINISH_SECTIONS=Object.freeze([SKIP,FIRST_WEEKS,SITUATION]);
export const PART_SECTIONS=Object.freeze(schema.filter(s=>s.min&&hasWorkflow(s)&&!['Workflow inventory','Prioritized opportunities','Three quick wins',...FINISH_SECTIONS].includes(s.heading)).map(s=>s.heading));
// v7 PD21 steps 3 and 4: the growth call owns the growth moves; the sponsor call owns the sponsor memo.
export const GROWTH_SECTIONS=Object.freeze([GROWTH]),SPONSOR_SECTIONS=Object.freeze([SPONSOR]);
const OWN_CALL=[...GROWTH_SECTIONS,...SPONSOR_SECTIONS];
export const sharedSections=(n,unplanned=false)=>writtenSections(VERSION,n,unplanned).map(s=>s.heading).filter(h=>!PART_SECTIONS.includes(h)&&!FINISH_SECTIONS.includes(h)&&!OWN_CALL.includes(h));

// Batches of workflow IDs in rank order, PART_SIZE each; the pool runs at most PART_PARALLEL at once (two rounds for 15).
// checkShared has already refused more than WORKFLOW_MAX planned workflows (the rest are ranked, not planned).
export function partPlan(ids){
 const out=[];
 for(let i=0;i<ids.length;i+=PART_SIZE)out.push(ids.slice(i,i+PART_SIZE));
 return out;
}
// Prompts per workflow so the merged library meets its floor (at least 5, at least 2 each) and ceiling (the larger of 9 and 3n).
export function promptsPerWorkflow(n){const [min,max]=rowRange(PROMPTS,n);const lo=Math.max(2,Math.ceil(min/n));return [lo,Math.max(lo,Math.floor(max/n))];}

const fail=message=>need(false,502,'Structured assessment: '+message);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exactKeys=(o,keys)=>object(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
// Paid TEST p2 on ab3ffb2 (11 Dec 2026): a complete workflow part came back inside a ```json fence, was refused as invalid
// JSON and rewritten ($1.29, 8 minutes), which spent the attempt's repair allowance before review; the review's finding
// then had no repair left and the owner's Blueprint stopped REVIEW_UNRESOLVED. A fenced reply is read as its object.
function json(raw){const text=unfence(raw);try{return JSON.parse(text);}catch(e){const doc=withoutTrailingJunk(text,e);if(doc===undefined)fail('Invalid JSON.');return doc;}}

// The run date and the dates the printed plan gives weeks 1 to 5 (plan-facts weekOne/weekLabel), so approvals and
// purchases are planned around holidays and closes (buyer read of the 10 Dec 2026 TEST Blueprints: approvals landed in the
// weeks of 21 Dec, 28 Dec and 4 Jan with no word about either). The writer, checker and repair all receive it.
const isoToday=()=>new Date().toISOString().slice(0,10);
export function planCalendar(today=isoToday()){
 const start=weekOne(/^\d{4}-\d{2}-\d{2}$/.test(today)?today+'T18:00:00Z':today);
 if(start==null)return '';
 return ` CALENDAR: today is ${today}. The printed First five weeks run from the ${weekLabel(start,1).replace(/^Week/,'week')} (week 1) to the ${weekLabel(start,5).replace(/^Week/,'week')} (week 5), and day 1 of the 30/60/90 roadmap is that first Monday; ${[30,60,90].map(n=>`${n} days on is ${new Date(start+n*86400000).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'})}`).join(', ')}. Plan around public holidays and month-, quarter- and year-end close in those dates (for example Thanksgiving, Christmas to New Year, a close your answers name): never put an approval, purchase, go-live or first live cycle in a week the approver is likely out or the books are closing without saying so in that week; move it, or name the holiday or close there and plan lighter work.`+calendarLine(today);
}
// Paid TEST p7 champion on b4cdbc9 (11 Dec 2026): each of three reviews held the draft on a new cross-section
// contradiction between calls (the second chase email a saved template in Finished work and Three quick wins but an AI
// draft in Automation inventory and Build specifications; three practice bids in one section, one per estimator (four)
// in another), so two repairs ran out the cap. The parts and the finishing call now carry one rule: a fact the shared
// sections or the workflow plans state is used as stated, and the finishing call gets each workflow's automation.
// Replay of 11 Dec 2026 (10 of 11 refused on cross-section contradictions): the rule is now the facts sheet rule
// (server/plan-facts.mjs), written once and carried by every part, the finishing call and each repair with plan_facts.
export const SAME_FACTS_RULE=FACTS_RULE+DECIDED_RULE+FILL_RULE;
// The code checks one part or the finishing call must pass before it is kept (each failure is that call's one rewrite):
// the facts sheet (plan-facts), no figure beside a tool priced on request (design v7 quote-only line) and, when the
// facts sheet is supplied (ctx.shared, ctx.facts), the prose checks ported from #103 (server/blueprint-prose.mjs).
export const writerFindings=(sections,ctx={})=>[...designFindings(sections,ctx.decided?.decisions),...factsFindings(sections,ctx),...quoteOnlyFindings(sections),...priceClaimFindings(sections),...dayCountFindings(sections),...(ctx.shared?proseFindings(sections,ctx):[]),...(ctx.decided?decidedFindings(sections,{...ctx.decided,evidence:ctx.evidence||[],today:ctx.today||ctx.decided.today||null}):[])];
// The per-token prices an order works a cost per run from: only a buyer type whose For your situation holds one.
const costPerRunPrices=(answers,evidence)=>SITUATION_KINDS[buyerFamily(answers)]?.cost_per_run?tokenPrices(evidence):[];
export function sharedPrompt(today=isoToday(),note='',token_prices=[]){
 return structurePrompt()+planCalendar(today)+note+' SPLIT WRITING, SHARED PART: this call writes only the cross-workflow sections; each workflow\'s own sections ('+PART_SECTIONS.join(', ')+') and the finishing sections ('+FINISH_SECTIONS.join(', ')+') are written in separate calls from your Workflow inventory and Prioritized opportunities, so omit them. Return ONLY {"version":'+VERSION+',"sections":{...}} with exactly these sections: Executive summary, Current technology, Prioritized opportunities, Suggested next workflows (only when the intake lists fewer than three workflows), '+UNPLANNED+' (only when it lists more than '+WORKFLOW_MAX+'), Three quick wins, Workflow inventory, Learning curriculum, Ownership transfer. Workflow inventory carries one record for every workflow the intake lists, up to the '+WORKFLOW_MAX+' with the biggest impact, ranked W1 first; Prioritized opportunities follows the same ranking. RANKING RULE (locked after this call): put the workflow the buyer\'s goals answer names first as W1, and never rank an occasional or secondary workflow above a daily, blocking, or #1-goal workflow. QUICK WINS RULE: a quick win for W1, W2 or W3 never writes out a template, email, macro or checklist text: that text is written once, in its Finished work record, and the steps here say where to save it, what to fill in and what to check; a quick win for any other workflow writes its finished, ready-to-paste text right there. Never tell the buyer to write or draft a text themselves. EXECUTIVE SUMMARY RULE: never promise a dollar figure, or say when one will appear, beyond what financial_result states. HOURS RULE: Prioritized opportunities hours_week is the hours a week the workflow frees, written as one plain number such as 3, 4.5 or 0.75 (a personal-lane workflow: "2 personal"), never a range, a unit or words. '+DECISIONS_SHAPE+tokensShape(token_prices)+DECIDED_RULE+FILL_RULE;
}
export function partPrompt(ids,n,today=isoToday(),note=''){
 const [lo,hi]=promptsPerWorkflow(n);
 return structurePrompt()+planCalendar(today)+note+` SPLIT WRITING, WORKFLOW PART: the shared sections (supplied as written_shared_sections) are final; never rewrite them. This call writes the plan for only ${ids.join(', ')} of the ${n} ranked workflows. Return ONLY {"version":${VERSION},"sections":{...}} with exactly these sections: ${PART_SECTIONS.join(', ')}. In each, every record has a workflow_id from ${ids.join(', ')} and no other: one record per workflow in each section, except 30/60/90 roadmap (three per workflow: the window 30 rows for ${ids.join(', ')} in that order, then the 60 rows, then the 90 rows) and Personalized prompt library (${lo===hi?lo:lo+' to '+hi} per workflow). SAVED TEXT RULE: when a record relies on a saved template, macro, reminder or note, its full words are printed in this call (the prompt library or the Build specifications steps) or it is the workflow's Finished work; never name a text nobody wrote. FINISHED WORK: ${FINISHED} has one record per workflow; its deliverable is the customer-facing or decision-ready text itself for that workflow, complete enough to use today, and the only brackets allowed are the per-use values (a name, a date, a tracking link), never a bracketed instruction or a form the reader still has to write. Its prompt is the same task as that workflow's first Personalized prompt library record and asks for every section, sentence, channel and format its deliverable and expected_output show; run it on example_input yourself: expected_output is exactly what it returns, with every CHECK line the prompt asks for. CHECKED RULE: never say a setting, access or file was checked, confirmed or tested unless the intake or the evidence says so; say who checks it and when. AI-VS-FORMULA RULE: never assign AI workforce blueprint ai_work or duties to work a spreadsheet formula, filter, sort, lookup, dropdown, conditional format, or date rule can do without a model; AI must draft, classify or route free text, extract fields from emails/PDFs/forms, summarize long records, or answer questions from business documents. Every depth floor and field rule above applies to each record.`+SAME_FACTS_RULE;
}
// The finishing call: the sections a buyer uses first, written from the final shared sections for this buyer's family.
export function finishPrompt(ids,family,today,note=''){
 return structurePrompt()+note+`${family==='combined'?' COMBINED PLAN: in First five weeks actions, end each step that is for the household, not the business, with "(personal)", so each side gets only its own steps.':''} SPLIT WRITING, FINISHING PART: the shared sections (supplied as written_shared_sections) are final; never rewrite them, and use their workflow names, tools, roles and owners exactly. If workflow_alignment is supplied, use its exact flag/sentinel markers, rollout timing, target channel/deliverable, and prompt_1 output format (e.g., numbered vs. bulleted rows and exact check lines) so First five weeks and For your situation match the workflow plans and Personalized prompt library verbatim in structure. Every workflow already has its Finished work (workflow_alignment finished_work names its kind); when a week uses one, name that workflow's finished piece by its workflow name, never rewrite it.${family==='solo'?' SOLO TONIGHT RULE: For your situation (tonight) must be a concrete tonight-ready AI chat action with the exact words to paste, never a multi-day checklist.':''}${planCalendar(today)} Return ONLY {"version":${VERSION},"sections":{...}} with exactly these sections: ${FINISH_SECTIONS.join(', ')}. This buyer's family is ${family}: ${SITUATION} carries only the ${family} kinds (${Object.keys(SITUATION_KINDS[family]).join(', ')}). ${FIRST_WEEKS} is exactly the five records of first_five_weeks, in that order, each week field exactly "1" to "5" and hours one plain number; the setup week holds every piece of configuration and its hours cover the decided setup hours. Every depth floor and field rule above applies to each record.`+SAME_FACTS_RULE;
}

// The growth call (G2): after the parts, from the final shared sections, the plan facts and each card's one number.
export function growthPrompt(today=isoToday(),note=''){
 return structurePrompt()+planCalendar(today)+note+` SPLIT WRITING, GROWTH PART: the shared sections (written_shared_sections) and the workflow cards (workflow_cards) are final; never rewrite them, and use their workflow names, tools, roles and numbers exactly. Return ONLY {"version":${VERSION},"sections":{...}} with exactly this section: ${GROWTH}. Write one record for each id in growth_context.full, in that order, plus the "from_answers" moves the growth rule allows. Write each move for this buyer's own business and function: a library row's opportunity is adapted to what the buyer's answers show, never carried over in its generic wording (quote requests, bids, listings, bookings) when their answers name no such work. SUPPLY THE TEXT RULE: wherever a step uses a message, offer, checklist or note, the record prints its actual words, or the ready-to-paste prompt that writes it; never only "write a checklist". A capability the plan has not confirmed (an export field, a report column) is named as something to confirm. WHO SAYS YES: each move's approval line in growth_context is final; every customer message, offer, price, discount or refund in that move's steps is approved by the person that line names, and anyone else only drafts or sends after that yes; never hand the approval to whoever someone else names, and never stretch another approval (investor messages, spend) to cover customer messages. Every depth floor and field rule above applies to each record.`+SAME_FACTS_RULE;
}
// The sponsor call (D1): only for the types with a sponsor edition, from the plan's own sentences.
export function sponsorPrompt(today=isoToday(),note=''){
 return structurePrompt()+planCalendar(today)+note+` SPLIT WRITING, SPONSOR PART: the shared sections, workflow cards and growth moves supplied are final; never rewrite them, and use their names, numbers and dates exactly. Return ONLY {"version":${VERSION},"sections":{...}} with exactly this section: ${SPONSOR}, one record. Business items only: never a personal item, an upsell or a per-person productivity figure. Every depth floor and field rule above applies.`+SAME_FACTS_RULE;
}
// The growth call's own shape: only the growth section, its moves admitted against growth_context.
// soft (three strikes, after a call's two rewrites): the growth section's list and count slips go here, held for the
// founder with a flag; an unknown or missing move still stops.
export function checkGrowth(raw,ctx,soft=null){
 const doc=json(raw);
 if(!exactKeys(doc,['version','sections'])||doc.version!==VERSION||!exactKeys(doc.sections,GROWTH_SECTIONS))fail('Unexpected version or section set.');
 cleanSections(doc.sections);
 const issue=growthIssue(doc.sections[GROWTH],ctx,soft);if(issue)fail(issue);
 return doc;
}
// The sponsor call's own shape: only the sponsor memo, exactly one record.
export function checkSponsor(raw){
 const doc=json(raw);
 if(!exactKeys(doc,['version','sections'])||doc.version!==VERSION||!exactKeys(doc.sections,SPONSOR_SECTIONS))fail('Unexpected version or section set.');
 const issue=sponsorIssue(doc.sections[SPONSOR]);if(issue)fail(issue);
 return doc;
}
// The refusal as the rewrite is told it: all of it, on one line. A character filter here once turned every rule holding a
// quote or an apostrophe into the word "shape", and three tries were spent blind (solo sample, 27 Dec 2026).
export const ruleText=message=>String(message).replace(/[\u0000-\u001f\u007f\s]+/g,' ').trim().replace(/\.$/,'').slice(0,2000);
// The shared call's own shape: the set of sections it owns and a ranked Workflow inventory W1..Wn.
// decided (decided-facts.mjs decidedInput, in the writer input): when present, the shared call carries exactly the ranked
// workflows and returns its decisions once; they are checked against the buyer's own data rules here, kept beside the
// document (never printed) and given to every later call.
// soft (the call is out of tries): a miss on an optional line of the decisions is settled by code and held for the
// founder with a flag, so the plan is written; data rules, tools, seats, hours and venture sign-off still stop it.
export function checkShared(raw,decided=null,{answers=null,evidence=null,today=isoToday(),soft=null}={}){
 const token_prices=costPerRunPrices(answers||{},evidence);
 const doc=json(raw);
 const keys=decided?['version','sections','decisions']:['version','sections'];
 if(!exactKeys(doc,keys)||doc.version!==VERSION||!object(doc.sections))fail(decided&&object(doc)&&!Object.hasOwn(doc,'decisions')?'decisions missing: return decisions beside sections':'Unexpected version or section set.');
 const inv=doc.sections['Workflow inventory'];
 if(!Array.isArray(inv)||!inv.length)fail('Depth floor: Workflow inventory needs at least 1 record');
 const ids=inv.map(r=>r?.workflow_id);
 if(ids.length>WORKFLOW_MAX)fail(`Workflow inventory holds at most ${WORKFLOW_MAX} workflows: plan the ${WORKFLOW_MAX} with the biggest impact and list the rest under ${UNPLANNED}`);
 if(ids.some((id,i)=>id!=='W'+(i+1)))fail('Workflow inventory IDs must run W1 to W'+ids.length+' in rank order');
 if(!exactKeys(doc.sections,sharedSections(ids.length,Object.hasOwn(doc.sections,UNPLANNED))))fail('Unexpected version or section set.');
 const planned=decided?.workflow_ranking?.planned;
 if(Array.isArray(planned)&&planned.length&&ids.length!==planned.length)fail(`Workflow inventory needs exactly the ${planned.length} workflows of decided_facts.workflow_ranking.planned, in that order`);
 // The mechanical shapes are built here, before any check reads them: one plain number of hours a week. With decisions,
 // code writes hours_week from them (decided-fills.mjs), so what the model typed is never read.
 if(!decided) for(const r of arr(doc.sections['Prioritized opportunities']))if(r&&typeof r==='object')r.hours_week=plainHours(r.hours_week);
 if(!decided)for(const r of arr(doc.sections['Prioritized opportunities'])){const h=planHours(r?.hours_week);if(!(h>0&&(h<=168||!personalHours(r.hours_week))))fail('Prioritized opportunities hours_week must be a plain number of hours a week above 0 with at most 2 decimals, such as 3, 4.5 or 0.75 (a personal-lane workflow: 2 personal, at most 168)');}
 cleanSections(doc.sections);
 let decisions=null;
 if(decided){const planned=arr(decided.workflow_ranking?.planned);decisions=snapHours(doc.decisions,planned);
  // A busy season is only ever the buyer's own (decided_facts.busy). With none given, one the writer adds is invented: code
  // drops it, because asking the writer to repair it can end in a held plan.
  if(decisions&&!decided.busy)delete decisions.blackouts;
  const flags=soft?[]:null;
  const issue=decisionsIssue(decisions,ids,{flags,roles:teamRoles(doc.sections['Executive summary']?.[0]?.team_roles),data:decided.data_rules||null,planned,answers,evidence,token_prices,holidays:planHolidays(today),busy:decided.busy||null,today});if(issue)fail(issue);
  for(const f of flags||[])soft.push({section:'Workflow inventory',issue:f});
  if(decisions)decisions={...decisions,workflows:stampSheets(shareSetup(decisions.workflows,decided.setup?.hours),today,(answers?.v2||answers)?.c9)};
  applyFills(doc.sections,{decisions,planned:namedPlan(planned,doc.sections),today,data:decided.data_rules||null,token_prices});
  delete doc.decisions;}
 return {doc,ids,decisions};
}
const arr=v=>Array.isArray(v)?v:[];
// Each card plans the buyer's own row code ranked at its position (decided-facts.mjs workflowRanking): code writes
// intake_workflow, never the model.
export function assignIntakeRows(cards,decided){
 const planned=arr(decided?.workflow_ranking?.planned);if(!planned.length)return cards;
 for(const c of arr(cards)){const r=planned.find(p=>p.workflow_id===c?.workflow_id);if(r&&c&&typeof c==='object')c.intake_workflow=r.intake_workflow;}
 return cards;
}
// A part's own shape: its sections and only its workflows, with the record count each section needs.
export function checkPart(raw,ids,n,cards=cardContext({}),decided=null,soft=null){
 const doc=json(raw);
 if(!exactKeys(doc,['version','sections'])||doc.version!==VERSION||!exactKeys(doc.sections,PART_SECTIONS))fail('Unexpected version or section set.');
 const [lo,hi]=promptsPerWorkflow(n);
 for(const h of PART_SECTIONS){const rows=doc.sections[h];if(!Array.isArray(rows))fail('Invalid row count: '+h);
  for(const id of ids){const k=rows.filter(r=>r?.workflow_id===id).length;const ok=h===ROADMAP?k===3:h===PROMPTS?k>=lo&&k<=hi:k===1;if(!ok)fail('Missing workflow coverage: '+h);}
  if(rows.some(r=>!ids.includes(r?.workflow_id)))fail('Unknown workflow reference: '+h);
 }
 // The loop above counts one Finished work record per workflow; mergeParts puts them in rank order, so a part is read
 // in any order and only each record's deliverable_kind is checked here.
 {const fin=[...doc.sections[FINISHED]].sort((a,b)=>ids.indexOf(a.workflow_id)-ids.indexOf(b.workflow_id));const issue=finishedIssue(fin,ids);if(issue)fail(issue);}
 // R4c: the card's closed picks and list counts are admitted here, so a part is rewritten on its own (that call only).
 assignIntakeRows(doc.sections[CARD],decided);cleanSections(doc.sections);
 const issue=cardIssue(doc.sections[CARD],cards,soft);if(issue)fail(issue);
 return doc;
}
// The finishing call's own shape: its four sections and their record rules (top-3 order, five weeks, the family's kinds).
export function checkFinish(raw,ids,answers,prioritized=[],soft=null){
 const doc=json(raw);
 if(!exactKeys(doc,['version','sections'])||doc.version!==VERSION||!exactKeys(doc.sections,FINISH_SECTIONS))fail('Unexpected version or section set.');
 // The five weeks' labels and hours are mechanical: "Week 1" or 1 is week "1"; "about 4 hours" is "4".
 for(const r of arr(doc.sections[FIRST_WEEKS]))if(r&&typeof r==='object'){r.week=weekNumber(r.week);r.hours=plainHours(r.hours);}
 cleanSections(doc.sections);
 // A record count off by some, on a non-empty list of records, is held with a flag after three strikes (soft); no list stops.
 for(const h of FINISH_SECTIONS){const rows=doc.sections[h],[min,max]=rowRange(h,ids.length);if(!Array.isArray(rows)||rows.length<min||rows.length>rowAccept(h,ids.length)[1]||rows.some(r=>!object(r))){const issue=`Depth floor: ${h} needs ${min===max?min:min+' to '+max} records, got ${Array.isArray(rows)?rows.length:0}`;if(soft&&Array.isArray(rows)&&rows.length&&rows.every(object))soft.push({section:h,issue});else fail(issue);}}
 // The shared part's ranking says which workflows are personal-lane ("2 personal"), for the combined buyer's skip lanes.
 const issue=elevationIssue({...doc.sections,'Security and permissions':[],'Prioritized opportunities':prioritized},ids,answers,soft);if(issue)fail(issue);
 return doc;
}
// One document: shared sections plus every part, per-workflow records in rank order, the roadmap all 30 rows first,
// then 60, then 90. Section order follows the schema (JSON order does not matter to the parser).
export function mergeParts(shared,parts,ids,finish={sections:{}},growth={sections:{}},sponsor=null){
 const rank=id=>ids.indexOf(id),win={30:0,60:1,90:2};
 const sections={...shared.sections,...finish.sections,...growth.sections,...(sponsor?.sections||{})};
 for(const h of PART_SECTIONS){
  const rows=parts.flatMap(p=>p.sections[h]).map((r,i)=>[r,i]);
  rows.sort(([a,i],[b,j])=>(h===ROADMAP?(win[a.window]??9)-(win[b.window]??9):0)||rank(a.workflow_id)-rank(b.workflow_id)||i-j);
  sections[h]=rows.map(([r])=>r);
 }
 return {version:VERSION,sections:Object.fromEntries(writtenSections(VERSION,ids.length,Object.hasOwn(shared.sections,UNPLANNED),!!sponsor).map(s=>[s.heading,sections[s.heading]]))};
}

// Run fn over items, at most limit at once, results in input order. A failure stops new items but waits for the ones in
// flight before it is thrown, so a paid part already running finishes (and is saved) instead of being dropped while the
// job pauses or retries (blueprint-writer-resume.sql).
export async function pool(items,limit,fn){const out=new Array(items.length);let next=0,failed=null;
 await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(!failed&&next<items.length){const i=next++;try{out[i]=await fn(items[i],i);}catch(e){failed=failed||{e};}}}));
 if(failed)throw failed.e;return out;}

// run(messages,purpose) returns the model's text. system: the shared rules (scope, evidence, QA, voice); input: the
// user message JSON (intake facts and evidence). Returns the merged document as minified JSON, how many rewrites it
// took, and flags: what a call still missed after its three strikes, held for the founder.
// Three strikes (her ruling 15 Dec 2026, "why cant each call get 2 retries---like 3 strikes or you are out?"): each call
// gets its first write plus WRITER_CALL_REWRITES rewrites, each told the rules it missed. A call out of strikes whose only
// misses are soft (a list or record count, a week's hours) is held with a flag, never failed; a hard miss (an unknown
// kind, a missing safety line, the wrong workflows) still stops. budget.left caps the rewrites for the whole writer
// (WRITER_REWRITES_MAX, inside the database's 'repair' cap, supabase/blueprint-writer-strikes.sql).
// steps (optional, server/writer-steps.mjs bound to this exact system and input): get(key) returns a step an earlier
// attempt of this job saved, put(key,value) saves one. A saved step is reused, never paid for again; its rewrites
// still count against budget.left, as they did when it was written, and its flags ride along.
export async function writeBlueprint(run,system,input,budget={left:1},{today=new Date().toISOString().slice(0,10),transientRetries=1,retryDelayMs=4000,steps=null,names=null}={}){
 // rewrites: each structure rule a single-call rewrite already fixed here (our own schema words, allowlisted), carried
 // into any later admission repair so that repair never undoes it (paid TEST p1 on b4cdbc9, 11 Dec 2026).
 let repairs=0,transientLeft=transientRetries;const rewrites=[],flags=[];
 // A reply cut off at its output cap (MODEL_CUT_OFF) costs that call one of its strikes and is asked again, complete and
 // tighter; past its strikes it stops as before. The cap cannot simply grow: a job run ends at 850 s and the writer
 // streams about 125 tokens a second, so 96,000 tokens is already the most one call can write in a run (paid TEST
 // 19 Dec 2026: a two-workflow part used 81,744 of 96,000, 15% headroom, and a cut-off part failed the paid order).
 const callWithTransientRetry=async(messages,purpose,mine=null)=>{
  // Every 'repair' here rewrites a whole part, so it starts only with a writer-sized window left (server/writer-steps.mjs).
  const opts=purpose==='repair'?{whole:true}:undefined;
  try{return await run(messages,purpose,opts);}
  catch(e){
   if(e?.code==='MODEL_CUT_OFF'&&mine&&mine.repairs<WRITER_CALL_REWRITES&&budget.left>0){
    budget.left--;repairs++;mine.repairs++;
    return await callWithTransientRetry([...messages,{role:'system',content:`The previous reply reached the output limit and was cut off before it finished. This is rewrite ${mine.repairs} of ${WRITER_CALL_REWRITES}. Return the same part again, complete and in the required shape, with every required section and item: write each one tighter, and settle your reasoning quickly, since reasoning shares the same limit. Return only the JSON.`}],'repair',mine);
   }
   // Retry a single dropped generation_part call (e.g., Anthropic 529 mid-stream) inline so already-finished
   // shared/workflow parts are never discarded and regenerated from scratch.
   if(purpose==='generation_part'&&(e?.code==='MODEL_TRANSIENT'||e?.upstream_transient===true)&&transientLeft>0){
    transientLeft--;
    if(retryDelayMs>0)await new Promise(r=>setTimeout(r,retryDelayMs));
    return await run(messages,purpose,opts);
   }
   throw e;
  }
 };
 const ruleOf=e=>ruleText(e.message.replace(/^Structured assessment: /,''));
 const admission=e=>e instanceof HttpError&&/^Structured assessment:/.test(e.message);
 // A paid reply is kept under its step's key the moment it arrives, as an unfinished draft (no 'value'), and again after
 // each rewrite, so a run that ends during a rewrite resumes from the reply already paid for instead of writing the part
 // again (paid TEST 20 Dec 2026: four parts were received for $5.73, then all four rewrites were cut at the run's end and
 // the next attempt would have paid for the parts again). Its rewrites still count against budget.left.
 const once=async(messages,purpose,check,mine={repairs:0,rewrites:[],flags:[]},key=null)=>{
  const kept=key?steps?.get(key):undefined,seen=[];let raw;
  if(kept&&typeof kept==='object'&&!('value' in kept)&&typeof kept.raw==='string'){
   const n=Number.isSafeInteger(kept.repairs)&&kept.repairs>0?kept.repairs:0;repairs+=n;budget.left-=n;mine.repairs+=n;
   for(const r of Array.isArray(kept.rewrites)?kept.rewrites:[])if(typeof r==='string'){rewrites.push(r);mine.rewrites.push(r);}
   for(const r of Array.isArray(kept.seen)?kept.seen:[])if(typeof r==='string')seen.push(r);
   raw=kept.raw;
  }else raw=await callWithTransientRetry(messages,purpose,mine);
  const keep=async()=>{if(key&&steps&&typeof raw==='string')await steps.put(key,{raw,repairs:mine.repairs,rewrites:[...mine.rewrites],seen:[...seen],...(names?{names:names.dump()}:{})});};
  mine.save=keep;
  names?.restore(kept?.names);
  if(raw!==kept?.raw)await keep();
  for(;;){
   try{return check(raw,null);}catch(e){
    if(!admission(e))throw e;
    const rule=ruleOf(e);if(rule&&!seen.includes(rule))seen.push(rule);
    if(mine.repairs>=WRITER_CALL_REWRITES||budget.left<1){
     // Out of strikes: held for the founder with a flag when every miss left is soft; a hard miss still stops.
     const soft=[];let doc;try{doc=check(raw,soft);}catch{if(typeof raw==='string')e.raw??=raw;throw e;}
     mine.flags.push(...soft.map(f=>({section:String(f.section),issue:String(f.issue).slice(0,900)})));return doc;
    }
    budget.left--;repairs++;mine.repairs++;if(rule){rewrites.push(rule);mine.rewrites.push(rule);}
    raw=await callWithTransientRetry([...messages,{role:'system',content:`The output failed structure admission: ${rule||'shape'}. This is rewrite ${mine.repairs} of ${WRITER_CALL_REWRITES}.${seen.length>1?' Every rule this part has missed so far: '+seen.join(' | ')+'.':''} Return the same part again, complete and in the required shape, meeting every one of those rules. Return only the JSON.`}],'repair',mine);await keep();
   }
  }
 };
 // A part or the finishing call that departs from the facts sheet (a date that is not the plan's, an evidence ID beside
 // another product, an equation that does not hold) is rewritten, that call only, while the rewrite budget lasts; past it,
 // the same code check rides into the review rounds as a finding (server/blueprint-buyer-read.mjs structureFindings).
 const checked=async(messages,purpose,check,mine,facts,key=null)=>{
  let doc=await once(messages,purpose,check,mine,key),issues=await facts(doc,mine);
  // Only a serious departure buys a rewrite; a note reaches the founder through the review's code layer.
  while(issues.some(f=>!f.note)&&mine.repairs<WRITER_CALL_REWRITES&&budget.left>0){
   budget.left--;repairs++;mine.repairs++;
   const list=issues.filter(f=>!f.note).slice(0,8).map(f=>f.section+': '+String(f.issue).slice(0,900)).join(' | ');
   const again=await callWithTransientRetry([...messages,{role:'system',content:`The output failed structure admission: facts sheet. This is rewrite ${mine.repairs} of ${WRITER_CALL_REWRITES}. It departs from the plan facts in code checks: `+list+' Return the same part again, complete and in the required shape, with every date, evidence ID and figure as the facts sheet states. Return only the JSON.'}],'repair',mine);
   // A facts rewrite is kept only when it passes admission whole (no held slips); else the earlier draft stands.
   let next;try{next=check(again,null);}catch(e){if(e instanceof HttpError)break;throw e;}
   mine.flags.length=0;doc=next;issues=await facts(doc,mine);
  }
  // A sheet finding the rewrites did not clear ships with a founder flag (no other check reads it again): never held.
  mine.flags.push(...issues.filter(f=>f.design).map(f=>({section:f.section,issue:f.issue.slice(0,900)})));
  return doc;
 };
 // One writer step: reused when saved (its rewrite counted again), else written, checked and saved.
 const step=async(key,messages,purpose,check,facts=null)=>{
  const saved=steps?.get(key);
  names?.restore(saved?.names);
  if(saved&&typeof saved==='object'&&'value' in saved){const n=Number.isSafeInteger(saved.repairs)&&saved.repairs>0?saved.repairs:0;repairs+=n;budget.left-=n;for(const r of Array.isArray(saved.rewrites)?saved.rewrites:[])if(typeof r==='string')rewrites.push(r);for(const f of Array.isArray(saved.flags)?saved.flags:[])if(f&&typeof f==='object')flags.push({section:String(f.section),issue:String(f.issue),call:key});return saved.value;}
  const mine={repairs:0,rewrites:[],flags:[]},value=facts?await checked(messages,purpose,check,mine,facts,key):await once(messages,purpose,check,mine,key);
  delete mine.save;
  if(steps)await steps.put(key,{value,...mine,...(names?{names:names.dump()}:{})});
  flags.push(...mine.flags.map(f=>({...f,call:key})));
  return value;
 };
 // The server's calendar (blocked weeks, approval lead time; #103 calendarNote) rides in every writer call.
 const note=calendarNote(JSON.parse(input).answers||{},today)+agentNote(JSON.parse(input).answers||{});
 const decided_facts=JSON.parse(input).decided_facts||null;
 const {doc:shared,ids,decisions=null}=await step('shared',[{role:'system',content:sharedPrompt(today,note,costPerRunPrices(JSON.parse(input).answers||{},JSON.parse(input).public_vendor_evidence||[]))+system},{role:'user',content:input}],'generation',(raw,soft)=>checkShared(raw,decided_facts,{answers:JSON.parse(input).answers||{},evidence:JSON.parse(input).public_vendor_evidence||[],today,soft}));
 // What every later call is checked against by name: the decisions, the excluded ventures and the data rules.
 const decided=decided_facts?{decisions,ventures:decided_facts.ventures||null,data:decided_facts.data_rules||null,planned:namedPlan(decided_facts.workflow_ranking?.planned,shared.sections),today,token_prices:costPerRunPrices(JSON.parse(input).answers||{},JSON.parse(input).public_vendor_evidence||[])}:null,filled=doc=>{applyFills(doc.sections,decided);return doc;};
 const plan=partPlan(ids);
 // The shared sections ride in the same user message as the intake: final context for every part, never rewritten.
 const answers=JSON.parse(input).answers||{},evidence=JSON.parse(input).public_vendor_evidence||[];
 // The facts sheet, decided once: the plan dates (server code) and what the shared sections decided per workflow.
 // Each later call's prose is checked against the facts sheet it was given: its input, the plan facts and the shared
 // sections (server/blueprint-prose.mjs), plus what earlier calls wrote that it restates (cards, growth moves).
 const plan_facts={...planFacts(shared.sections,answers,evidence,today,pageOneFor(answers,shared.sections)),...(decisions?{decisions}:{})},factsFor=(...extra)=>async(doc,mine=null)=>{
  const ctx={evidence,today,facts:[input,{plan_facts},...extra],shared:shared.sections,decided};
  // A flagged word is read in its sentence before it can cost this call a rewrite; a new answer is saved at once.
  if(await names?.confirm(doc.sections,ctx))await mine?.save?.();
  return writerFindings(doc.sections,{...ctx,cleared:names?.cleared});
 },facts=factsFor();
 // card_context (server/card-parts.mjs cardContext, in the input): the closed kind list a card's expert_kind is picked
 // from and the buyer's own workflow rows; code prints the named expert, never the model.
 // A caller that sends no card_context (a replay of the flat answers) is admitted against the answers' own pack.
 const cards=JSON.parse(input).card_context||cardContext(answers);
 const partInput=JSON.stringify({...JSON.parse(input),written_shared_sections:shared.sections,plan_facts});
 // Run workflow parts first so finishing receives exact roadmap windows and flag/sentinel markers (eliminating prompt-vs-workflow drift).
 const parts=await pool(plan,PART_PARALLEL,batch=>step('part:'+batch.join(','),[{role:'system',content:partPrompt(batch,ids.length,today,note)+system},{role:'user',content:partInput}],'generation_part',(raw,soft)=>filled(checkPart(raw,batch,ids.length,cards,decided_facts,soft)),facts));
 const alignment={};
 for(const p of parts){
  for(const r of p.sections[ROADMAP]||[]){const k=r.workflow_id;alignment[k]=alignment[k]||{roadmap:[],markers:[]};alignment[k].roadmap.push(`day ${r.window}: ${String(r.action||'').slice(0,140)}`);}
  for(const r of p.sections['AI workforce blueprint']||[]){const k=r.workflow_id;if(!k)continue;alignment[k]=alignment[k]||{roadmap:[],markers:[]};if(r.ai_work)alignment[k].ai_work=String(r.ai_work).slice(0,500);if(r.role)alignment[k].role=String(r.role).slice(0,160);}
  for(const r of p.sections[FINISHED]||[]){const k=r.workflow_id;if(!k)continue;alignment[k]=alignment[k]||{roadmap:[],markers:[]};alignment[k].finished_work=String(r.deliverable_kind||'');}
  for(const r of p.sections['Automation inventory']||[]){const k=r.workflow_id;if(!k)continue;alignment[k]=alignment[k]||{roadmap:[],markers:[]};alignment[k].automation=[r.trigger,r.automation,r.human_gate].filter(Boolean).join(' | ').slice(0,600);}
  for(const r of p.sections[PROMPTS]||[]){const k=r.workflow_id;if(!k)continue;alignment[k]=alignment[k]||{roadmap:[],markers:[]};if(!alignment[k].prompt_1&&r.prompt){alignment[k].prompt_1=String(r.prompt).slice(0,1500);if(r.output_format)alignment[k].output_format=String(r.output_format).slice(0,500);}}
  for(const r of [...(p.sections[PROMPTS]||[]),...(p.sections['Acceptance and rollback']||[])]){
   const k=r.workflow_id;if(!k)continue;alignment[k]=alignment[k]||{roadmap:[],markers:[]};
   const text=[r.prompt,r.expected,r.test].filter(Boolean).join(' ');
   const hits=text.match(/\[[A-Z][A-Z0-9 _:-]{2,36}\]|\b[A-Z]{2,}(?:[- ][A-Z]{2,}){1,3}:?/g)||[];
   for(const m of hits)if(!alignment[k].markers.includes(m)&&alignment[k].markers.length<12)alignment[k].markers.push(m);
  }
 }
 // The growth call (PD21 step 3): every card's name and one number, so moves link to the buyer's own cards.
 const growth_context=JSON.parse(input).growth_context||growthContext(answers);
 const workflow_cards=parts.flatMap(p=>p.sections[CARD]||[]).map(c=>({workflow_id:c.workflow_id,one_number:String(c.one_number||'').slice(0,300),rhythm:String(c.rhythm||'').slice(0,300)}));
 const growthInput=JSON.stringify({...JSON.parse(input),written_shared_sections:shared.sections,workflow_cards,plan_facts,growth_context});
 const growth=await step('growth',[{role:'system',content:growthPrompt(today,note)+system},{role:'user',content:growthInput}],'generation_part',(raw,soft)=>checkGrowth(raw,growth_context,soft),factsFor({workflow_cards}));
 // The sponsor call (PD21 step 4): only when code supplied sponsor_context (champion, functional, division, PE); its input
 // never carries a time-back answer (G2.1 privacy rule).
 const sponsor_context=JSON.parse(input).sponsor_context||null;
 const sponsor=sponsor_context?await step('sponsor',[{role:'system',content:sponsorPrompt(today,note)+system},{role:'user',content:JSON.stringify(sponsorInput({...JSON.parse(input),written_shared_sections:Object.fromEntries(SPONSOR_READS.map(h=>[h,shared.sections[h]]).filter(([,v])=>v)),workflow_cards,growth_moves:growthMoveNames(growth.sections[GROWTH],growth_context),plan_facts,sponsor_context}))}],'generation_part',checkSponsor,factsFor({workflow_cards,growth:growth.sections})):null;
 // The five weeks' skeleton is code's: five records, week "1" to "5", each with its printed dates; the model fills them.
 const start=weekOne(/^\d{4}-\d{2}-\d{2}$/.test(today)?today+'T18:00:00Z':today);
 const first_five_weeks=[1,2,3,4,5].map(k=>({week:String(k),...(start!=null?{dates:weekLabel(start,k)}:{})}));
 const finishInput=JSON.stringify({...JSON.parse(input),written_shared_sections:shared.sections,workflow_alignment:alignment,plan_facts,first_five_weeks});
 const finish=await step('finish',[{role:'system',content:finishPrompt(ids,buyerFamily(answers),today,note)+system},{role:'user',content:finishInput}],'generation_part',(raw,soft)=>filled(checkFinish(raw,ids,answers,shared.sections['Prioritized opportunities']||[],soft)),factsFor({workflow_alignment:alignment,parts:parts.map(p=>p.sections)}));
 const merged=mergeParts(shared,parts,ids,finish,growth,sponsor);
 cleanSections(merged.sections,{evidence});applyFills(merged.sections,decided);
 // Align fact_key and normalize minor case/punctuation differences in fact_quote across all sections.
 alignIntakeEvidence(merged.sections,answers);
 return {raw:JSON.stringify(merged),repairs,rewrites,flags,calls:3+plan.length+(sponsor?1:0),suggested:ids.length<SUGGEST_TO,decided};
}
