// Test data: one Blueprint per buyer family with the elevation sections (spec of 6 Dec 2026: Finished work, What we
// would skip, First five weeks, For your situation, Security tool_data_rules / human_review, Acceptance
// baseline_this_week / check_at_30_days / stop_rule, Executive summary first_monday), in the stored text shape the PDF
// reads. The contract on the writer branch adds these sections; until it lands, the lines are written here.
import {structureFixtureV3} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel,withPlanFromSections} from '../server/assessment-financial.mjs';
import {researchAppendix} from '../server/assessment-research.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';
import {hash} from '../server/commercial.mjs';

const FAMILY={
 solo:{profile:'buyer-solo',n:1,business:'Harbor Lane Bookkeeping',owner:'You',tool:'ChatGPT Plus'},
 owner:{profile:'buyer-owner',n:5,business:'Brightside Plumbing & Heating',owner:'Office manager',tool:'Microsoft 365 Copilot'},
 multi_venture:{profile:'buyer-multi-venture',n:4,business:'Loop Labs and Fieldnote Studio',owner:'Loop Labs COO',tool:'Claude Team'},
 functional:{profile:'buyer-functional',n:4,business:'Northwind Support',owner:'Support team lead',tool:'Zendesk AI'},
 ai_leader:{profile:'buyer-ai-leader',n:3,business:'Mercy Valley Health',owner:'Revenue cycle manager',tool:'Azure OpenAI'},
};
export const FAMILIES=Object.keys(FAMILY);
const ev=(r,quote)=>({...r,fact_key:'workflows',fact_quote:quote,unknowns_or_assumptions:'None.'});
const SITUATION={
 solo:()=>[{kind:'tonight',title:'Tonight, in the ChatGPT Plus you already pay for',body:'1. Open a new chat and paste the prompt from Finished work. 2. Paste last month\'s unpaid list from your ledger export. 3. Read the three drafts it returns and send the one that sounds like you.'}],
 owner:()=>[...['Whether the office manager or you signs off each invoice batch','Whether to keep the paper job tickets for one more month','Whether customers get a text or an email for booking reminders'].map((t,i)=>({kind:'decision',title:t,body:'Our recommendation: '+['the office manager signs off; you see the weekly total only.','keep them one month, then stop once the tablet log matches.','text first, email as the fallback, because 70% of your bookings come by phone.'][i]})),
  {kind:'assumptions',title:'The office manager has 3 hours a week for this',body:'Confidence: medium. From your intake; if it is less, week 3 moves to week 4.'},
  {kind:'assumptions',title:'Copilot is already in your Microsoft 365 plan',body:'Confidence: high. Your intake names Business Standard with Copilot.'}],
 multi_venture:()=>[{kind:'portfolio',title:'Build the investor update once, switch it per venture',body:'The monthly investor update is built once and reused: Loop Labs at $4,100 a month of time, Fieldnote at $1,900. Per venture, switch the approver, the data room folder and the tone.'},
  {kind:'sequencing',title:'Loop Labs first, Fieldnote in week 4',body:'Loop Labs first because its update is worth twice as much and its numbers already sit in one sheet; Fieldnote follows once the template has run twice.'}],
 functional:()=>[{kind:'monday_90_minutes',title:'Monday, 9:00 to 10:30',body:'9:00 pull last week\'s refund tickets. 9:20 tag ten by reason. 9:50 run the triage prompt on the ten. 10:15 compare with the agents\' own tags and note the misses.'},
  {kind:'team_note',title:'To the support team',body:'Hi all, starting Monday we are testing an AI first draft on refund tickets. You still read and send every reply; nothing goes out on its own. Tell me in the channel when a draft is wrong. Thanks, Dana'},
  {kind:'approval_request',title:'To IT security',body:'Hello, Support asks to turn on Zendesk AI drafting for the refunds queue only, with training on customer data off (Admin Center, AI settings, checked 4 Dec 2026). No new vendor and no new data leaves Zendesk. Can you approve by Friday?'}],
 ai_leader:n=>[...Array.from({length:Math.min(3,n)},(_,i)=>({kind:'eval',title:'Test cases for workflow '+(i+1),body:'10 sample cases from last month\'s denied claims, redacted; pass bar 9 of 10 matching the coder\'s reason; failure modes: wrong payer rule, missing modifier, invented policy number.'})),
  {kind:'cost_per_run',title:'About 2 cents a claim',body:'About 6,000 input and 800 output tokens a claim at the Azure OpenAI list price checked 4 Dec 2026: about $0.02 a run, about $90 a month at 4,500 claims.'},
  ...Array.from({length:Math.min(3,n)},(_,i)=>({kind:'flow',title:'How workflow '+(i+1)+' flows',body:'Denied claim export -> AI drafts the appeal reason -> Coder checks and edits -> Appeal letter queued'}))],
};
// mutate(doc): a test's own change to the sections, made after the family's sections are written and before the text.
export async function familyFixture(family,{withNew=true,firstMonday=true,cost='none',mutate=null}={}){
 const f=FAMILY[family],answers={...profileAnswers(profileById(f.profile)),business_name:f.business};
 const doc=structureFixtureV3(answers,{n:f.n}),ids=doc.sections['Workflow inventory'].map(w=>w.workflow_id),top=ids.slice(0,3);
 doc.sections['Workflow inventory'].forEach((w,i)=>{w.name=['Month-end client chase','Invoice batch from job tickets','Booking reminders','Supplier bill matching','Review replies'][i]||'Workflow '+(i+1);});
 if(cost==='priced')for(const r of doc.sections['Cost assumptions']){r.setup_cost='USD 300: setup of the drafting add-on, source E1';r.recurring_cost='USD 40 a month: two add-on seats, source E1';}
 if(cost==='loss')for(const r of doc.sections['Cost assumptions']){r.setup_cost='None: uses tools the business already pays for';r.recurring_cost='USD 9,000 a month: enterprise seats, source E1';}
 const quote=answers.workflows.slice(0,40);
 if(withNew){
  if(firstMonday)doc.sections['Executive summary'][0].first_monday=`Export last month's open items from ${f.tool==='ChatGPT Plus'?'your ledger':'the shared tracker'} and paste them into the prompt for ${doc.sections['Workflow inventory'][0].name}.`;
  for(const r of doc.sections['Security and permissions'])Object.assign(r,{tool_data_rules:`${f.tool}: client names and amounts may go in; bank logins, tax IDs and card numbers may not. It does not train on business inputs by default (Settings, Data controls, checked 4 Dec 2026).`,human_review:`${f.owner} reads every draft before it is sent.`});
  for(const r of doc.sections['Acceptance and rollback'])Object.assign(r,{baseline_this_week:'Count the minutes each item takes this week, on a tally in the tracker.',check_at_30_days:'Minutes per item at day 30 against this week\'s count.',stop_rule:'If it saves under 10 minutes a week by day 30, drop it and keep the checklist only.'});
  doc.sections['Finished work']=top.map((id,i)=>ev({workflow_id:id,deliverable_kind:['email sequence','checklist','template'][i],
   deliverable:['Subject: [Client name], two items to close March\\nHi [Client name], two bank lines from March still need a receipt: [line 1] and [line 2]. Could you send them by Friday? Thanks, Maria\\nFollow-up, day 4: Hi [Client name], a quick nudge on the two receipts for March.','1. Export completed job tickets. 2. Match each ticket to its quote. 3. Flag any job over quote by more than 10%. 4. Send the batch to the office manager.','Booking reminder for [Customer name]: your [service] is on [day] at [time]. Reply C to confirm or R to rebook.'][i],
   prompt:`You are the assistant for ${f.business}. From the pasted list, write one short, friendly message per client in my voice, naming each missing item. Never invent an amount.`,
   example_input:'Client: Corner Bakery; missing: March 3 card charge $212.40, March 9 transfer $1,050.',
   expected_output:'Hi Corner Bakery team, two March items still need a receipt: the March 3 card charge ($212.40) and the March 9 transfer ($1,050). Could you send them by Friday? Thanks, Maria'},quote));
  doc.sections['What we would skip']=[ev({item:'Automatic payment reminders that send without a person',why:'One wrong amount to a client costs more than the time saved at your volume.',revisit_when:'After three clean months of drafted reminders.'},quote),ev({item:'Reading scanned receipts with AI',why:'Your volume is under 40 receipts a month, so typing them is faster than checking the reader.',revisit_when:'When receipts pass 150 a month.'},quote)];
  doc.sections['First five weeks']=Array.from({length:5},(_,i)=>ev({week:String(i+1),actions:['Count the baseline and paste the first prompt.','Run the first workflow on live items; fix the prompt twice.','Start the second workflow.','Run both; drop anything that misses the stop rule.','Check the 30-day number and decide what stays.'][i],hours:String(Math.min(3,Number(answers.finance_eligible_hours_week)||3)),owner:f.owner},quote));
  doc.sections['For your situation']=SITUATION[family](f.n).map(r=>ev(r,quote));
 }
 if(mutate)mutate(doc);
 const evidence=cost==='none'?[]:[{id:'E1',product:'Example drafting add-on',source_url:'https://example.com/pricing',checked_at:'2026-12-04T00:00:00Z',evidence_hash:'a'.repeat(64),price_lines:['$40 per month for two seats'],capability_lines:['Drafts replies']}];
 const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}).replace(/\nCurrent technology\n/,'\n'+newText(doc)+'\nCurrent technology\n')+(evidence.length?researchAppendix(evidence,doc.sections):'');
 const extra=fieldLines(doc);let text=report;for(const [heading,rows] of extra)text=injectFields(text,heading,rows);
 const sha=await hash(text);
 return {answers,doc,report:text,data:{report:text,report_sha256:sha,published_at:'2026-12-06T02:30:00Z',proposal:'',financial_model:calculateFinancialModel(withPlanFromSections(answers,doc.sections))}};
}
const NEW=['Finished work','What we would skip','First five weeks','For your situation'];
const recordText=(heading,r,i)=>[`${i+1}. ${heading} record`,...Object.entries(r).filter(([k])=>!['fact_key','fact_quote','unknowns_or_assumptions'].includes(k)).map(([k,v])=>k.replaceAll('_',' ')+': '+v),`Intake evidence (${r.fact_key}): ${r.fact_quote}`,`Unknowns / assumptions: ${r.unknowns_or_assumptions}`].join('\n');
function newText(doc){return NEW.filter(h=>doc.sections[h]).map(h=>h+'\n'+doc.sections[h].map((r,i)=>recordText(h,r,i)).join('\n\n')+'\n').join('\n');}
// Fields renderStructure does not print yet (the contract lands on the writer branch): Executive summary first_monday,
// the Security and Acceptance additions.
function fieldLines(doc){const pick=(h,keys)=>[h,doc.sections[h].map(r=>keys.filter(k=>r[k]).map(k=>k.replaceAll('_',' ')+': '+r[k]))];
 return [pick('Executive summary',['first_monday']),pick('Security and permissions',['tool_data_rules','human_review']),pick('Acceptance and rollback',['baseline_this_week','check_at_30_days','stop_rule'])];}
function injectFields(text,heading,rows){
 const out=[];let cur=null,k=-1;
 for(const l of text.split('\n')){const m=/^(\d+)\. (.+) record$/.exec(l);if(m){cur=m[2];k=Number(m[1])-1;}
  if(cur===heading&&l.startsWith('Intake evidence (')&&rows[k]?.length)out.push(...rows[k]);out.push(l);}
 return out.join('\n');
}
