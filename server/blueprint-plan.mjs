// Decide first, then write (her go, 11 Dec 2026: "go on the decide-first rebuild", after "there should be a simpler
// architectural solution to making sure this class of thing doesnt happen"). The free hostile reads of the 11 saved
// drafts (11 Dec 2026) found one class of fault: numbers and decisions made in prose by calls that could not see each
// other (hours split from the eligible total, setup "None" with build hours planned, seat counts that differ between
// sections, approvals landing in Christmas week, a value shortfall told to the buyer). Here the model fills ONE small
// plan as data; code computes every hour, cost, value and date from it and from the buyer's own answers; code checks
// the plan for free and sends its findings back to the plan call (a bounded loop, separate from the review's repair
// cap). The writer then only describes the approved plan (server/blueprint-writer.mjs).
import {agentNote} from './agent-type.mjs';
import {planDates,longDate,PLAN_WEEKS,HOLIDAYS} from './plan-facts.mjs';
import {buyerFamily,unfence,TRUE_NORTH} from './assessment-structure.mjs';
import {line} from './line-sets.mjs';
import {getPack} from './packs.mjs';
import {WF_MINUTES,REWORK,FULL_PLANS,hourlyRate,personalLane,typeOf,unitWord,NOT_SURE,techCount,INSIDE_COMPANY_TYPES} from '../assets/intake-v2.js';
import {MONEY_BANS,moneyKeep} from './money-keep.mjs';
import {newToolsFromSections,quotedToolsFromSections,personalHours,billCheckSeats} from './assessment-financial.mjs';
import {planHours} from './assessment-structure.mjs';
import {cardPackId} from './card-parts.mjs';
import {capacityDollars,todayVolume,pmProjects} from './capacity-dollars.mjs';
import {setupTime} from './setup-time.mjs';
import {SPONSOR_ROLE,sponsorWords,yesLine} from './growth-parts.mjs';

const DAY=86400000;
// Fixed text, inserted by code, never written by the model (safety, consent and tax wording is pinned word for word).
// The gas/CO line is the one pinned R5 line (design v7 A3, R5), from the one source; never a copy kept here.
export const EMERGENCY_LINE=line('r5_gas_co_line');
export const TEXT_CONSENT_LINE='Reply STOP to opt out.';
export const TAX_LINE='Possible, your call: ask your tax preparer.';
export const ESTIMATE_LABEL='Estimate, base case';

// ---- the buyer's own words the plan is held to (code splits them; the model only maps them) ----
const str=v=>typeof v==='string'?v.trim():'';
const norm=s=>str(s).toLowerCase().replace(/[^a-z0-9%$.]+/g,' ').trim();
// Goal, success and priority clauses: split at commas (never inside 1,500), semicolons and sentence ends.
// A comma inside brackets, and a lead-in of one or two words ("Each month-end, every client ..."), stay in their clause.
export function goalClauses(answers={}){
 const out=[];
 for(const k of ['goals','success','personal_priorities']){
  const text=str(answers[k]).replace(/\([^)]*\)/g,m=>m.replaceAll(',','\u0001').replaceAll(';','\u0002'));
  for(const sentence of text.split(/;|\.\s+/)){
   const parts=sentence.split(/,(?!\d{3}\b)\s*(?:and\s+)?/).map(c=>c.replace(/^(?:and|then)\s+/i,'').replace(/\.$/,'').trim()).filter(Boolean);
   for(let i=0;i<parts.length;i++){let t=parts[i];if(t.split(/\s+/).length<=2&&i+1<parts.length){parts[i+1]=t+', '+parts[i+1];continue;}
    t=t.replaceAll('\u0001',',').replaceAll('\u0002',';');if(t.length>=8&&!out.some(x=>norm(x)===norm(t)))out.push(t);}
  }
 }
 return out;
}
// Everything the buyer wrote, for "is this quote really theirs" checks.
const intakeText=answers=>Object.values(answers||{}).filter(v=>typeof v==='string').join('\n');
const quoted=(answers,q)=>{const s=norm(q);return s.length>=3&&norm(intakeText(answers)).includes(s);};

// ---- calendar ----
// US federal holidays and closes inside the 13 plan weeks: no approval, purchase, go-live or first measurement there.
// The federal names and dates come from the one holiday table (plan-facts HOLIDAYS); Columbus and Veterans Day keep most
// businesses open, so they block no week here. Christmas Eve and the year-end close are closes, not public holidays.
const OPEN_HOLIDAYS=new Set(['columbus','veterans']);
function holidays(y){return [...HOLIDAYS.filter(h=>!OPEN_HOLIDAYS.has(h.id)).map(h=>[h.on(y),h.name]),[Date.UTC(y,11,24),'Christmas Eve'],[Date.UTC(y,11,31),'year-end close']];}
// Weeks a corporate approver needs before anything goes live (security, IT or finance sign-off), by buyer family.
export const APPROVAL_LEAD_WEEKS=Object.freeze({ai_leader:2,technology:2,division:2,functional:2,champion:2,pe:2,owner:1,multi_venture:1,solo:0,personal:0,combined:0});
export function planCalendar(answers={},today=new Date().toISOString().slice(0,10)){
 const p=planDates(today);if(!p)return null;
 const weeks=[];
 for(let k=1;k<=PLAN_WEEKS;k++){
  const from=p.week(k),to=from+6*DAY,why=[];
  for(const y of new Set([new Date(from).getUTCFullYear(),new Date(to).getUTCFullYear()]))for(const [t,name] of holidays(y))if(t>=from&&t<=to)why.push(name);
  // A quarter-end close: the week holding a quarter's last day (31 Dec is named above as year-end close).
  for(const [m,d] of [[2,31],[5,30],[8,30]]){const t=Date.UTC(new Date(from).getUTCFullYear(),m,d);if(t>=from&&t<=to)why.push('quarter-end close');}
  const working=5-why.filter(w=>w!=='quarter-end close'&&w!=='year-end close').length;
  weeks.push({week:k,monday:longDate(from),blocked:why.length?why.join(', '):null,working_days:Math.max(0,working)});
 }
 const lead=APPROVAL_LEAD_WEEKS[buyerFamily(answers)]??1;
 let live=1+lead;while(live<PLAN_WEEKS&&weeks[live-1].blocked)live++;
 return {today,day_1:longDate(p.start),weeks,approval_lead_weeks:lead,earliest_live_week:live};
}

// ---- the plan the model fills ----
export const PER_WEEK=Object.freeze({day:null,week:1,month:12/52,quarter:4/52,year:1/52});
export const BILLING=Object.freeze(['per_seat','per_member','per_run','per_unit','flat','quote']);
export const PLAN_SHAPE={
 workflows:[{id:'W1',name:'',from_intake:'exact words from the workflows answer, or null when added',added_reason:'null, or why a workflow the buyer did not list is added',goal_clauses:['exact clause from goal_clauses'],
  volume:{count:0,per:'day|week|month|quarter|year',days_per_week:5,source:'stated|measure_week1',quote:'exact intake words that state the count, when stated'},
  minutes_per_item:{value:0,source:'stated|estimate',quote:'exact intake words, when stated'},
  steps:[{id:'S1',owner_role:'',tool:'product name from tools',action:'',ai_does_model_work:true,removes_minutes_per_item:0,quick_win:false,build_week:1}],
  minutes_added_by_role:[{role:'',minutes_per_week:0,why:'approver, on-call, checking or new staff work'}],
  build_hours:[{role:'',hours:0,week:1}],
  tools:[{product:'',plan:'',already_owned:false,evidence_id:'E1 or null',price_line:'exact price line of that evidence, or null',seats:0,workspace_members:0,runs_per_item:1,billed_for:'what the price line unit counts: people|members|work_items (one for each item this workflow handles)|account (one subscription)|other; null when the line names no unit',units_month:0,quote_band_usd_month:[0,0]}],
  approvals:[{what:'',approver_role:'',limit_quote:'exact words of the buyer limit that requires it',hours:0,week:1}],
  autonomous_sends:[{what:'',audience:''}],
  customer_facing:false,texts_customers:false,emergency_risk:false,tax_flag:false,
  audiences:[{output:'',audience:'',scope:'all|own'}],
  inputs:[{field:'',from:'intake|W<n>|<tool product>'}],outputs:[''],
  go_live_week:2,first_measure_week:3,stop_rule_week:5}],
 skipped:[{goal_clause:'exact clause',reason:''}],
 people:[{role:'',count:1,hours_week:40}],
 limits:[{quote:'exact words of a buyer limit',kind:'approve_each_send|never_auto_send|visibility|spend|data|other',audience:'who it protects or covers'}],
 avoidable:[{item:'',usd_month:0,quote:'exact intake words naming it'}],
 data_settings:[{setting:'',status:'verify|confirmed',quote:'exact intake words, when confirmed'}],
};

// ---- code computes (never the model) ----
const n=v=>Number.isFinite(Number(v))?Number(v):0;
const arr=v=>Array.isArray(v)?v:[];
const round=(v,d=1)=>Math.round(v*10**d)/10**d;
// A price line's unit and billing basis, from the evidence text (never from the model): "USD 25 per user per month".
// The thing a price line bills, whatever the word ("outcome", "location", "1m tokens"); a period is not a thing.
export function billedThing(line){return /\bper (?!month\b|year\b|annum\b)((?:(?:\d+[km]?|million|thousand) )?[a-z][a-z-]*)/.exec(str(line).toLowerCase())?.[1]||null;}
// What a unit counts is read by meaning: the planner model says it (billed_for). The words below are only the fallback.
const BILLED_FOR=Object.freeze({people:'per_seat',members:'per_member',work_items:'per_run',account:'flat',other:'per_unit'});
const ONE_SUBSCRIPTION=/^(?:account|business|workspace|organi[sz]ation|company|team)$/;
export function priceOf(line){
 const m=/USD\s*([\d,]+(?:\.\d+)?)/i.exec(str(line));if(!m)return null;
 const usd=Number(m[1].replaceAll(',','')),s=str(line).toLowerCase();
 const basis=/per (?:user|seat|licen[cs]e)/.test(s)?'per_seat':/per (?:member|workspace member|team member)/.test(s)?'per_member':/per (?:run|resolution|conversation|task|request|call|minute|message|credit)/.test(s)?'per_run':!billedThing(s)||ONE_SUBSCRIPTION.test(billedThing(s))?'flat':'per_unit';
 const monthly=/per year|annual(?:ly)? billed|a year/.test(s)&&!/per month/.test(s)?usd/12:usd;
 return {usd_month:monthly,basis,...(basis==='per_unit'?{unit:billedThing(s)}:{})};
}
export function computePlan(plan,answers={},evidence=[],today=undefined){
 const family=buyerFamily(answers),personal=family==='personal';
 const rate=personal?0:n(answers.finance_hourly_value_usd);
 const byId=new Map(arr(evidence).map(e=>[e.id,e]));
 const cal=planCalendar(answers,today);
 const people=new Map(arr(plan.people).map(p=>[norm(p.role),p]));
 const byRole=new Map();
 const workflows=arr(plan.workflows).map(w=>{
  const per=w.volume?.per,f=per==='day'?(n(w.volume?.days_per_week)||5):PER_WEEK[per];
  const measured=w.volume?.source!=='measure_week1'&&f!=null&&n(w.volume?.count)>0&&n(w.minutes_per_item?.value)>0;
  const itemsWeek=measured?n(w.volume.count)*f:null,mins=n(w.minutes_per_item?.value);
  // Each step removes its own minutes from what is left after the steps before it (quick wins first), so no minute is
  // counted twice and each saving is credited to the step that removes it.
  const steps=[...arr(w.steps)].sort((a,b)=>(b.quick_win===true)-(a.quick_win===true));let left=mins;
  const credit=steps.map(s=>{const take=Math.min(left,Math.max(0,n(s.removes_minutes_per_item)));left-=take;return {step:s.id,owner_role:s.owner_role,quick_win:s.quick_win===true,hours_week:measured?round(itemsWeek*take/60,2):null};});
  const removed=measured?credit.reduce((a,c)=>a+c.hours_week,0):null;
  const added=arr(w.minutes_added_by_role).reduce((a,r)=>a+n(r.minutes_per_week),0)/60;
  for(const c of credit)if(c.hours_week!=null){const k=norm(c.owner_role);byRole.set(k,(byRole.get(k)||0)+c.hours_week);}
  for(const r of arr(w.minutes_added_by_role)){const k=norm(r.role);byRole.set(k,(byRole.get(k)||0)-n(r.minutes_per_week)/60);}
  // Costs: each tool priced from its own evidence line and billing basis, seats x unit; per-run from this workflow's
  // volume; a quote at the top of its band; already owned costs nothing new.
  const tools=arr(w.tools).map(t=>{
   if(t.already_owned===true)return {product:t.product,usd_month:0,basis:'owned'};
   const e=byId.get(t.evidence_id),line=e&&arr(e.price_lines).find(l=>norm(l)===norm(t.price_line)),p=line?priceOf(line):null;
   if(p){
    // The model's read of the unit comes first; it can never turn a unit the words know as counted into one flat charge.
    const unit=billedThing(line),read=unit&&Object.hasOwn(BILLED_FOR,t.billed_for)?BILLED_FOR[t.billed_for]:null,basis=read&&!(read==='flat'&&!['flat','per_unit'].includes(p.basis))?read:p.basis;
    const units=basis==='per_seat'?n(t.seats):basis==='per_member'?Math.max(n(t.workspace_members),n(t.seats)):basis==='per_run'?(itemsWeek==null?null:itemsWeek*52/12*(n(t.runs_per_item)||1)):basis==='per_unit'?(n(t.units_month)>0?n(t.units_month):null):1;
    // A unit nobody has named yet is kept with its price and label; only the count is asked for.
    return {product:t.product,evidence_id:t.evidence_id,basis,...(basis==='per_unit'?{unit,unit_usd:p.usd_month}:{}),units,usd_month:units==null?null:round(units*p.usd_month,2)};}
   const band=arr(t.quote_band_usd_month).map(n);
   if(band.length===2&&band[1]>0)return {product:t.product,basis:'quote',usd_month:band[1],quote:true};
   return {product:t.product,basis:'unpriced',usd_month:null};
  });
  const buildHours=arr(w.build_hours).reduce((a,b)=>a+n(b.hours),0)+arr(w.approvals).reduce((a,b)=>a+n(b.hours),0);
  return {id:w.id,name:w.name,items_week:itemsWeek==null?null:round(itemsWeek,2),baseline_hours_week:measured?round(itemsWeek*mins/60,2):null,removed_hours_week:removed==null?null:round(removed,2),added_hours_week:round(added,2),net_hours_week:removed==null?null:round(removed-added,2),credit,tools,setup_hours:round(buildHours,2),setup_usd:round(buildHours*rate,2),recurring_usd_month:tools.some(t=>t.usd_month==null)?null:round(tools.reduce((a,t)=>a+t.usd_month,0),2),measure_week1:!measured};
 });
 // A product shared by several workflows (six seats bought once) is counted once, at its largest seat count.
 const products=new Map();
 for(const w of workflows)for(const t of w.tools){const k=norm(t.product),was=products.get(k);if(!was||(t.usd_month??Infinity)>(was.usd_month??-1))products.set(k,t);}
 const recurring=[...products.values()].some(t=>t.usd_month==null)?null:round([...products.values()].reduce((a,t)=>a+t.usd_month,0),2);
 const net=round(workflows.reduce((a,w)=>a+(w.net_hours_week??0),0),2),setupH=round(workflows.reduce((a,w)=>a+w.setup_hours,0),2);
 const cash=round(arr(plan.avoidable).filter(a=>quoted(answers,a.quote)).reduce((a,x)=>a+n(x.usd_month),0),2);
 const cashMonth=Math.min(cash,n(answers.finance_avoidable_cash_month_usd)||cash);
 const capacityMonth=round(net*rate*52/12,2),setupUsd=round(setupH*rate,2);
 // No payback and no ROI are worked out (design v7 C4, notice 2, PD87): figures are the buyer's own answers restated.
 const costUnknown=recurring==null;
 return {family,rate,calendar:cal,workflows,role_hours_freed:Object.fromEntries([...byRole].map(([k,v])=>[k,round(v,2)])),people:Object.fromEntries([...people].map(([k,p])=>[k,{count:n(p.count)||1,hours_week:n(p.hours_week)||40}])),
  totals:{net_hours_week:net,setup_hours:setupH,setup_usd:setupUsd,recurring_usd_month:recurring,capacity_usd_month:capacityMonth,cash_usd_month:round(cashMonth,2),cost_unknown:costUnknown,label:ESTIMATE_LABEL+'; hours freed x your hourly value is capacity, not cash'}};
}

// ---- code checks the plan ($0); every finding goes back to the plan call ----
// A finding: {check, workflow (or null), issue}. hold: a finding the plan may never ship with (her rulings and safety).
export function planFindings(plan,computed,answers={}){
 const out=[],add=(check,workflow,issue,hold=false)=>out.push({check,workflow,issue,...(hold?{hold:true}:{})});
 const wf=arr(plan.workflows),cal=computed.calendar,family=computed.family;
 // Coverage: every goal, success and priority clause is covered by a workflow or skipped with a reason.
 const covered=new Set([...wf.flatMap(w=>arr(w.goal_clauses)),...arr(plan.skipped).filter(s=>str(s.reason).length>=8).map(s=>s.goal_clause)].map(norm));
 for(const c of goalClauses(answers))if(!covered.has(norm(c)))add('coverage',null,`Goal clause "${c}" is neither covered by a workflow's goal_clauses nor in skipped with a reason. Measure it as the buyer wrote it.`);
 const eligible=n(family==='personal'?answers.personal_eligible_hours_week:answers.finance_eligible_hours_week);
 const ids=new Set(wf.map(w=>w.id));
 wf.forEach((w,i)=>{const c=computed.workflows[i],id=w.id;
  if(!quoted(answers,w.from_intake)&&str(w.added_reason).length<8)add('coverage',id,'A workflow the buyer did not list needs added_reason, or from_intake must be their exact words.');
  // Hours come from the buyer's own numbers: a stated count or minute quotes their words; otherwise measure in week 1.
  if(w.volume?.source==='stated'&&!quoted(answers,w.volume?.quote))add('hours',id,'volume.source is stated but volume.quote is not the buyer\'s words: quote them, or set source measure_week1.');
  if(w.minutes_per_item?.source==='stated'&&!quoted(answers,w.minutes_per_item?.quote))add('hours',id,'minutes_per_item.source is stated but its quote is not the buyer\'s words: quote them, or set source estimate.');
  if(n(w.volume?.count)>0&&!(w.volume?.per in PER_WEEK))add('hours',id,'volume.per must be day, week, month, quarter or year.');
  const stepMinutes=arr(w.steps).reduce((a,s)=>a+n(s.removes_minutes_per_item),0);
  if(n(w.minutes_per_item?.value)>0&&stepMinutes>n(w.minutes_per_item.value)+1e-9)add('hours',id,`The steps remove ${stepMinutes} minutes an item but an item takes ${n(w.minutes_per_item.value)}: no minute is saved twice.`);
  if(c.net_hours_week!=null&&c.net_hours_week<=0)add('hours',id,`This workflow adds more work than it saves (${c.removed_hours_week} removed - ${c.added_hours_week} added = ${c.net_hours_week} hours a week): remove steps or approvals that add work, or skip it with a reason.`);
  for(const s of arr(w.steps))if(s.ai_does_model_work===true&&!str(s.tool))add('consistency',id,`Step ${s.id} says AI does model work but names no tool.`);
  // Costs: every tool a step uses is in the workflow's tools; every new tool has a priced line or a quote band.
  const toolNames=new Set(arr(w.tools).map(t=>norm(t.product)));
  for(const s of arr(w.steps))if(str(s.tool)&&!toolNames.has(norm(s.tool)))add('costs',id,`Step ${s.id} uses ${s.tool}, which is not in this workflow's tools (owned or priced).`);
  for(const t of c.tools)if(t.basis==='unpriced')add('costs',id,`${t.product} is new and has no price line from its evidence or quote band: give its evidence_id and exact price_line, or quote_band_usd_month [low, high].`);
  arr(w.tools).forEach((t,k)=>{const ct=c.tools[k];if(ct?.basis==='per_member'&&!(n(t.workspace_members)>0))add('costs',id,`${t.product} bills every workspace member: give workspace_members (everyone in the workspace, not only the users).`);
   if(ct?.basis==='per_seat'&&!(n(t.seats)>0))add('costs',id,`${t.product} bills per seat: give the seats this plan needs.`);
   if(ct?.basis==='per_unit'&&ct.units==null)add('costs',id,`${t.product} bills per ${ct.unit}: give billed_for (people, members, work_items, account or other) and, for other, units_month (how many this plan pays for in a month).`);});
  if(arr(w.steps).some(s=>n(s.build_week)>0)&&!(c.setup_hours>0))add('costs',id,'Build steps are planned but build_hours is empty: internal build time is a cost (hours x the hourly value).');
  // Calendar: nothing live before approval lead time, outside a blocked week, measured two weeks before a stop rule.
  if(cal){const live=n(w.go_live_week);
   if(live<cal.earliest_live_week)add('calendar',id,`go_live_week ${live} is before the earliest live week ${cal.earliest_live_week} (approval lead time ${cal.approval_lead_weeks} weeks, holidays and closes skipped).`);
   const wk=cal.weeks[live-1];if(wk?.blocked)add('calendar',id,`go_live_week ${live} falls in a blocked week (${wk.blocked}).`);
   const fm=cal.weeks[n(w.first_measure_week)-1];if(fm?.blocked)add('calendar',id,`first_measure_week ${n(w.first_measure_week)} falls in a blocked week (${fm.blocked}): a baseline taken then is not typical.`);
   if(n(w.first_measure_week)<live)add('calendar',id,'first_measure_week is before go_live_week; the baseline is measured before any change, the result after it.');
   if(n(w.stop_rule_week)<n(w.first_measure_week)+2)add('calendar',id,'stop_rule_week is within 2 weeks of the first measurement: never stop a workflow after one try.');
   for(const s of arr(w.steps))if(n(s.build_week)>live)add('calendar',id,`Step ${s.id} is built in week ${n(s.build_week)}, after go-live in week ${live}.`);
   for(const a of arr(w.approvals)){if(n(a.week)>=live)add('calendar',id,`Approval "${str(a.what)}" lands in week ${n(a.week)}, not before go-live in week ${live}.`);if(!quoted(answers,a.limit_quote))add('consistency',id,`Approval "${str(a.what)}" quotes no buyer limit (limit_quote must be their exact words).`);}
  }
  // Data lineage: every input comes from the intake, an earlier workflow's outputs, or a tool this workflow uses.
  for(const x of arr(w.inputs)){const from=str(x.from);
   if(/^W\d+$/.test(from)){const src=wf.find(v=>v.id===from);if(!src||wf.indexOf(src)>=i&&from!==id)add('lineage',id,`Input "${x.field}" comes from ${from}, which is not an earlier workflow.`);else if(src&&!arr(src.outputs).some(o=>norm(o)===norm(x.field)))add('lineage',id,`Input "${x.field}" is not among ${from}'s outputs.`);}
   else if(from!=='intake'&&!toolNames.has(norm(from)))add('lineage',id,`Input "${x.field}" comes from "${from}", which is neither the intake, an earlier workflow nor one of this workflow's tools.`);}
  // Limits: no autonomous send to an audience whose limit requires approval of each send; audiences respect visibility.
  for(const s of arr(w.autonomous_sends))for(const l of arr(plan.limits))if(['approve_each_send','never_auto_send'].includes(l.kind)&&norm(l.audience)&&norm(s.audience).includes(norm(l.audience)))add('consistency',id,`Autonomous send "${str(s.what)}" to ${s.audience} breaks the buyer's limit "${str(l.quote)}".`,true);
  for(const a of arr(w.audiences))if(a.scope==='all')for(const l of arr(plan.limits))if(l.kind==='visibility'&&norm(l.audience)&&norm(a.audience).includes(norm(l.audience)))add('consistency',id,`${a.output} goes to all ${a.audience}, but the buyer's rule is "${str(l.quote)}".`);
  if(family==='personal'&&(arr(w.approvals).some(a=>norm(a.approver_role)!=='you')||arr(w.audiences).some(a=>/team|staff|company|board/.test(norm(a.audience)))))add('coverage',id,'An individual buyer\'s plan has no company approvals, teams or boards: every step is theirs.');
 });
 if(ids.size!==wf.length)add('consistency',null,'Workflow ids repeat.');
 for(const l of arr(plan.limits))if(!quoted(answers,l.quote))add('consistency',null,`Limit "${str(l.quote)}" is not the buyer's words.`);
 for(const d of arr(plan.data_settings))if(d.status==='confirmed'&&!quoted(answers,d.quote))add('consistency',null,`Data setting "${str(d.setting)}" is marked confirmed but quotes nothing the buyer wrote: mark it verify.`);
 for(const a of arr(plan.avoidable))if(!quoted(answers,a.quote))add('costs',null,`Avoidable cash "${str(a.item)}" names no item the buyer wrote: it counts as 0.`);
 // Per-person cap: hours freed for one named role never exceed that role's working week.
 for(const [role,h] of Object.entries(computed.role_hours_freed)){const p=computed.people[role],cap=p?p.count*p.hours_week:40;if(h>cap)add('hours',null,`${role} would get ${h} hours a week back, more than ${cap} hours of their working week.`);}
 // Baselines never split from the eligible total: estimated baselines that add up to it are a plug.
 const base=computed.workflows.map(w=>w.baseline_hours_week);
 if(eligible>0&&base.length>1&&base.every(b=>b!=null)&&Math.abs(base.reduce((a,b)=>a+b,0)-eligible)<=Math.max(0.5,eligible*0.02)&&wf.some(w=>w.volume?.source!=='stated'||w.minutes_per_item?.source!=='stated'))add('hours',null,`The workflow baselines add up to the eligible total (${eligible} hours a week) from estimates: hours come from each workflow's own volume x minutes, never split from the total; set unknown volumes to measure_week1.`);
 // Budgets the buyer gave are used: setup and monthly within them.
 const t=computed.totals,setupBudget=n(answers.finance_setup_usd),monthBudget=n(answers.finance_recurring_usd);
 if(setupBudget>0&&t.setup_usd>setupBudget)add('costs',null,`Setup (${t.setup_hours} hours x USD ${computed.rate} = USD ${t.setup_usd}) is over the buyer's setup budget of USD ${setupBudget}.`);
 if(monthBudget>0&&t.recurring_usd_month!=null&&t.recurring_usd_month>monthBudget)add('costs',null,`Monthly cost USD ${t.recurring_usd_month} is over the buyer's monthly budget of USD ${monthBudget}.`);
 // VALUE HOLD (her ruling 10 Dec 2026): a plan short of the hours goal the buyer named is replanned, never shipped and
 // never explained to the buyer. The bar: 75% of an hours-a-week goal (a reclaim target, not a ceiling).
 const goal=goalHours(answers);
 if(goal&&t.net_hours_week<goal*0.75)add('value',null,`The plan gives back ${t.net_hours_week} hours a week against the buyer's goal of ${goal}: add or deepen workflows from the hours they stated until it reaches the goal. Never tell the buyer about a shortfall.`,true);
 return out;
}
// An hours-a-week target in the goals ("Reclaim 5 hours every week"); a ceiling ("under 2 hours a week") is not one.
export function goalHours(answers={}){
 for(const c of goalClauses(answers)){
  // "from about 8 hours a week to under 3" is a goal of 5 hours back.
  const ft=/\bfrom\s+(?:about\s+)?(\d+(?:\.\d+)?)\s+hours?\s+(?:a|every|each|per)\s+week\s+to\s+(?:under\s+|about\s+|below\s+)?(\d+(?:\.\d+)?)/i.exec(c);
  if(ft){const g=Number(ft[1])-Number(ft[2]);if(g>0)return g;continue;}
  if(/\bfrom\b.*\bto\b/i.test(c))continue;const m=/(?<!(?:under|below|than|most|max|within|to)\s+)\b(\d+(?:\.\d+)?)\s+hours?\s+(?:a|every|each|per)\s+week/i.exec(c);if(m)return Number(m[1]);}
 return null;
}

// ---- the plan call and its bounded free loop ----
export const PLAN_FIX_MAX=2;
export function planPrompt(answers={},evidence=[],today=undefined){
 const cal=planCalendar(answers,today);
 const note=agentNote(answers).trim();
 return (note?note+' ':'')+'DECIDE THE PLAN (data only; no prose for the buyer). Return ONLY one JSON object shaped like this example, every key present: '+JSON.stringify(PLAN_SHAPE)+
 ' RULES: every workflow the buyer lists gets one record in rank order (W1 = the workflow their #1 goal names); a workflow they did not list carries added_reason. Map every clause in goal_clauses (supplied) to the workflow that delivers it as written, never narrowed ("every request" stays every request), or put it in skipped with a reason. Volumes and minutes come from the buyer\'s own words with the quote; where they gave none, volume.source is measure_week1 and minutes_per_item.source is estimate: never derive a workflow\'s hours from the eligible total. Each step names the role that does it and the tool, says whether a model does real work (drafting, classifying, extracting, summarising free text; a formula, filter or saved template is not model work), and the minutes per item it removes; quick wins (saved templates, filters) come first. minutes_added_by_role counts every new minute: approvers, on-call, checking, pasting. build_hours lists internal setup time by role and week. tools: a tool already paid for (in the tools answer) comes first and is already_owned; a new tool names its evidence_id and copies one price_line exactly, with seats for per-seat pricing and workspace_members for per-member pricing, or a quote band. approvals come only from the buyer\'s own limits (quote them); limits lists every approval, never-auto-send, visibility, spend and data rule they wrote. A product feature or setting you cannot confirm from their answers is data_settings status verify. Weeks: go-live no earlier than earliest_live_week and never in a blocked week; build and approvals before go-live; first measurement after go-live; stop rule at least 2 weeks after it. emergency_risk is true when the workflow handles customer contact for a business where a gas leak, carbon monoxide, no heat for someone vulnerable or water near electrics is possible; texts_customers when it texts customers; tax_flag when it touches tax treatment. An individual buyer\'s plan has no company approvals, teams or boards. PLAN FACTS (computed by the server): '+JSON.stringify({goal_clauses:goalClauses(answers),calendar:cal,hourly_value_usd:n(answers.finance_hourly_value_usd)||null,evidence:arr(evidence).map(e=>({id:e.id,product:e.product,price_lines:e.price_lines||[]}))})+TRUE_NORTH;
}
export function parsePlan(raw){
 let v;try{v=JSON.parse(unfence(String(raw)));}catch{const s=String(raw),a=s.indexOf('{'),b=s.lastIndexOf('}');try{v=a>=0&&b>a?JSON.parse(s.slice(a,b+1)):null;}catch{v=null;}}
 if(!v||typeof v!=='object'||!Array.isArray(v.workflows)||!v.workflows.length)throw Object.assign(new Error('Plan: not a plan object with workflows.'),{code:'PLAN_SHAPE'});
 for(const k of ['skipped','people','limits','avoidable','data_settings'])if(!Array.isArray(v[k]))v[k]=[];
 return v;
}
// run(messages,purpose) -> text. One plan call, then at most PLAN_FIX_MAX fix calls on the code findings. Returns the
// last plan, what code computed from it, the findings still open and the findings of every round (for the report).
export async function decidePlan(run,answers,evidence=[],{today,input=null,fixes=PLAN_FIX_MAX}={}){
 const system=planPrompt(answers,evidence,today),user=input??JSON.stringify({answers});
 const messages=[{role:'system',content:system},{role:'user',content:user}];
 let plan=parsePlan(await run(messages,'plan')),computed=computePlan(plan,answers,evidence,today),findings=planFindings(plan,computed,answers);
 const rounds=[findings];
 for(let i=0;i<fixes&&findings.length;i++){
  const ask=[...messages,{role:'assistant',content:JSON.stringify(plan)},{role:'user',content:'PLAN CHECK (code, free): fix every finding and return the whole plan again as JSON only. Findings: '+JSON.stringify(findings.slice(0,40).map(f=>(f.workflow?f.workflow+': ':'')+f.issue))+' Computed from your plan: '+JSON.stringify(computed.totals)}];
  try{plan=parsePlan(await run(ask,'plan_fix'));}catch(e){if(e.code==='PLAN_SHAPE')break;throw e;}
  computed=computePlan(plan,answers,evidence,today);findings=planFindings(plan,computed,answers);rounds.push(findings);
 }
 return {plan,computed,findings,rounds,held:findings.some(f=>f.hold)};
}

// ==== Page 1's facts, worked out in code (design v7 C1 to C4, PD14, PD15, PD90) ====
// Ranking, capacity and the three tiles come only from the buyer's own answers (and the dated rate medians the intake
// already labels); the model never states one of these figures. The money lines come from server/money-keep.mjs, the
// setup line from server/setup-time.mjs and the Blueprint ID from plan-facts.mjs.

// Minutes per item: the intake's picks plus half a day and a full day (C1, PD90).
export const CARD_MINUTES=Object.freeze(Object.fromEntries(WF_MINUTES.map(m=>[m.id,m.min])));
// C1 value: the larger of win and risk counts, so one card can't double-dip. It changes rank only, never a dollar figure.
export const WIN=Object.freeze({win_work:1.5,bill_more:1.3,fewer_mistakes:1.2,time_only:1});
export const RISK=Object.freeze({money:1.25,customer:1.25,legal:1.25});
const WIN_WORDS={win_work:'wins work',bill_more:'bills more',fewer_mistakes:'fewer mistakes',time_only:'time back'};
const GOAL_FIT_STEP=0.25,GOAL_FIT_MAX=2;
const POLICY_TYPES=['champion','functional','division'];
const nn=v=>Number.isFinite(Number(v))&&Number(v)>0?Number(v):0;
const r1=v=>Math.round(v*10)/10;

// C1: one card's weekly hours and score. A seasonal card (peak_weeks set) ranks on its peak week, never averaged.
export function cardScore(answers={},w={}){
 const t=typeOf(answers),min=CARD_MINUTES[w.minutes]||0,rework=REWORK[w.redo]||1,n=nn(w.freq_n);
 const seasonal=str(w.peak_weeks)!==''&&nn(w.peak_runs)>0;
 let perWeek=0;
 if(seasonal)perWeek=nn(w.peak_runs);
 else if(w.freq_per==='day')perWeek=n*(personalLane(t,w)?7:5);
 else if(w.freq_per==='week')perWeek=n;
 else if(w.freq_per==='month')perWeek=n*12/52;
 else if(w.freq_per==='project'||w.freq_per==='bid')perWeek=n*nn(w.per_month)*12/52;
 else if(w.freq_per==='seasonal')perWeek=n/52;
 const hours=Math.round(perWeek*min/60*rework*100)/100;
 const value=Math.max(WIN[w.win]||1,RISK[w.mistake]||1);
 const goals=new Set(arr(answers.c4_goals));
 const served=arr(w.goals).filter(g=>goals.has(g)).length+(t==='division'&&arr(w.units).length>=2?1:0);
 const goal_fit=Math.min(GOAL_FIT_MAX,1+GOAL_FIT_STEP*served);
 const doable=(w.variation==='different'?0.85:1)*(w.policy_barred===true&&POLICY_TYPES.includes(t)?0.7:1);
 return {id:w.id,hours,value,goal_fit,doable,score:Math.round(hours*value*goal_fit*doable*1000)/1000,seasonal,measure:hours===0};
}
const chipOf=(rank,w,c,goalNames={})=>{
 const parts=[`ranked ${rank}`];
 if(WIN_WORDS[w.win]&&w.win!=='time_only')parts.push(WIN_WORDS[w.win]);
 parts.push(c.measure?'measure in week 1':`${r1(c.hours)} h a week`);
 const g=arr(w.goals).find(x=>arr(goalNames.ids).includes(x));if(g)parts.push(`serves '${goalNames.label?.[g]||g}'`);
 return parts.join(' · ')+(c.seasonal?` · peak ${str(w.peak_weeks)}: ${r1(c.hours)} h a week`:'');
};

// C2: the full-plan 15, with the forced-in set. Each card is counted once, so no venture's hours are counted twice.
export function rankCards(answers={},{goalLabels={}}={}){
 const t=typeOf(answers),wfs=arr(answers.wf).filter(w=>w&&w.id);
 const scored=wfs.map(w=>({w,c:cardScore(answers,w)}));
 const byScore=[...scored].sort((a,b)=>b.c.score-a.c.score||b.c.hours-a.c.hours);
 const pos=new Map(arr(answers.order).map((id,i)=>[id,i]));
 const forced=new Map(),force=(id,why)=>{if(!id)return;forced.set(id,[...(forced.get(id)||[]),why]);};
 if(answers.star)force(answers.star,'starred');
 for(const id of pos.keys())force(id,'you moved it');
 const top=(list,f)=>list.find(f)?.w.id;
 for(const v of new Set(wfs.map(w=>str(w.venture)).filter(Boolean)))force(top(byScore,x=>str(x.w.venture)===v),`top card for ${v}`);
 const unitBuyer=t==='division'||t==='pe'||nn(answers.o6_locations)>=2;
 if(unitBuyer)for(const u of new Set(wfs.map(w=>str(w.unit)).filter(Boolean)))force(top(byScore,x=>str(x.w.unit)===u),`top card for ${u}`);
 const personal=byScore.filter(x=>personalLane(t,x.w)),business=byScore.filter(x=>!personalLane(t,x.w));
 if(answers.cb3==='personal')personal.slice(0,2).forEach(x=>force(x.w.id,'personal lane'));
 if(answers.cb3==='both'){force(personal[0]?.w.id,'personal lane');force(business[0]?.w.id,'business lane');}
 const pack=getPack(answers.c1b);
 // Batch B item 10: this read answers.o5 and w.after_hours, keys the v2 intake never writes, so the after-hours workflow of a
 // safety-critical trade with nobody on call was never forced in. The v2 keys: after_hours (nobody, or not sure) and o_after_hours.
 if(pack.safety_critical===true&&(answers.after_hours==='nobody'||answers.after_hours===NOT_SURE))force(top(byScore,x=>x.w.o_after_hours==='yes'),'after-hours coverage');
 // The buyer's own order wins when the forced set is larger than the 15.
 const own=id=>pos.has(id)?pos.get(id):id===answers.star?-1:1e6+byScore.findIndex(x=>x.w.id===id);
 let forcedIds=[...forced.keys()].filter(id=>scored.some(x=>x.w.id===id)).sort((a,b)=>own(a)-own(b));
 if(forcedIds.length>FULL_PLANS)forcedIds=forcedIds.slice(0,FULL_PLANS);
 const full=new Set(forcedIds);
 for(const x of byScore){if(full.size>=FULL_PLANS)break;full.add(x.w.id);}
 const order=x=>pos.has(x.w.id)?pos.get(x.w.id):1e6+byScore.indexOf(x);
 const fullList=byScore.filter(x=>full.has(x.w.id)).sort((a,b)=>order(a)-order(b));
 const rest=byScore.filter(x=>!full.has(x.w.id));
 const row=(x,i)=>({id:x.w.id,name:str(x.w.name),rank:i+1,hours:x.c.hours,score:x.c.score,measure:x.c.measure,seasonal:x.c.seasonal,venture:str(x.w.venture)||null,unit:str(x.w.unit)||null,lane:personalLane(t,x.w)?'personal':'business',forced:forced.get(x.w.id)||[],chip:chipOf(i+1,x.w,x.c,{ids:arr(answers.c4_goals),label:goalLabels}),plan:i<FULL_PLANS?'full':'ranked'});
 const all=[...fullList,...rest].map(row);
 const nextBy=key=>Object.fromEntries([...new Set(rest.map(x=>str(x.w[key])).filter(Boolean))].map(k=>[k,str(rest.find(x=>str(x.w[key])===k).w.name)]));
 return {full:all.slice(0,fullList.length),rest:all.slice(fullList.length),next_by_venture:nextBy('venture'),next_by_unit:unitBuyer?nextBy('unit'):{},
  hours_week:{business:r1(all.filter(r=>r.lane==='business').reduce((a,r)=>a+r.hours,0)),personal:r1(all.filter(r=>r.lane==='personal').reduce((a,r)=>a+r.hours,0))}};
}

// PD14 / PD90: the business's limit comes first. Only `role` converts freed hours into units, and only the hours freed
// for the capacity role, capped so N x minutes per unit never exceeds them. A card counts only when its `who_role` is
// the capacity role (PD90 makes `who` a pick from the pack's role list; a free-text `who` never counts, so no keyword
// decides who a person meant). count: the intake field holding how many people do that role (no count: hours only).
// priced: the buyer's `unit_value` prices this same unit (PD90 unit words), so G2.2 may turn the count into dollars;
// bid: the unit is bids out, so dollars also need the buyer's own `hit_rate` (PD15). Neither flag: units, never dollars.
// A solo is always priced: hours per client and unit_value both describe the solo's own unit of work.
export const CAPACITY=Object.freeze({
 home_services:{constraint:'role',roles:['csr','dispatcher'],unit:'booked calls',count:'hs_csrs',priced:true},
 property_mgmt:{constraint:'role',roles:['property_manager'],unit:'doors',count:'pm_managers',priced:true},
 construction:{constraint:'role',roles:['estimator','bid_coordinator'],unit:'bids out',count:null,bid:true,volume:'con_bids'},
 // Manufacturing quotes RFQs (PD15 bid-driven packs): the estimator's freed hours send more quotes, won at the buyer's own
 // rate, each won job worth the buyer's own gross profit per job (PD90 unit word "job").
 manufacturing:{constraint:'role',roles:['estimator'],unit:'quotes out',count:null,bid:true,volume:'mf_rfqs'},
 distribution:{constraint:'role',roles:['inside_sales','csr'],unit:'order lines',count:'dist_csrs'},
 staffing:{constraint:'role',roles:['recruiter'],unit:'submittals',count:null},
 health_practice:{constraint:'role',roles:['front_desk','treatment_coordinator'],unit:'recall and unscheduled-treatment calls',count:null},
 law_pi:{constraint:'role',roles:['case_manager'],unit:'files',count:null},
 law_other:{constraint:'role',roles:['attorney'],unit:'matters',count:'law_attorneys',priced:true},
 accounting:{constraint:'role',roles:['preparer','bookkeeper'],unit:'returns or clients',unitBySub:{tax:'returns',cas:'clients'},count:null,priced:true},
 insurance:{constraint:'role',roles:['account_manager','csr'],unit:'policies',unitCommercial:'accounts',count:null,priced:true},
 wealth:{constraint:'role',roles:['adviser'],unit:'households',count:'wm_advisers'},
 bail_bonds:{constraint:'role',roles:['agent'],unit:'bonds',count:'bail_agents'},
 freight:{constraint:'role',roles:['rep'],unit:'loads',count:null,priced:true},
 msp:{constraint:'role',roles:['tech'],unit:'tickets closed',count:null},
});
export const HIRE_HOURS=20;
const TIME_BACK_DEFAULT='growing the business';
// The time_back pick as words in a sentence ("put toward growing the business"), never the stored option id.
const TIME_BACK_WORDS=Object.freeze({grow:'growing the business',serve:'serving customers better',plan:'thinking and planning',lead:'leading the team',build:'building something new',family:'family and life',rest:'rest',health:'your health',learning:'learning',career:'your career',side_project:'a side project'});
// A team inside a company grows its area, not "the business" (the intake labels the pick "Grow my area" for them; AI-leader
// paid run c222a69, 20 Dec 2026: a health system's AI lead read "put toward growing the business").
// A fund partner does not grow "the business": the freed time goes to the fund's own work (free run, 27 Dec 2026).
// A report published before edition 2 keeps its words.
const timeBackWords=(answers,edition)=>{const t=typeOf(answers),inside=INSIDE_COMPANY_TYPES.includes(t),id=arr(answers.time_back).find(x=>x&&x!==NOT_SURE);
 if(t==='pe'&&edition>=2&&(!id||id==='grow'))return 'value creation';
 if(inside&&(!id||id==='grow'))return 'your area\'s work';return id?TIME_BACK_WORDS[id]||String(id):TIME_BACK_DEFAULT;};
export function capacity(answers={},ranked=rankCards(answers),edition=2){
 const t=typeOf(answers),packId=getPack(answers.c1b).id,trade=answers.trade&&typeof answers.trade==='object'?answers.trade:{};
 const spec=packId==='other'?{constraint:['role','physical','demand'].includes(trade.constraint)?trade.constraint:'role',roles:arr(trade.capacity_roles),unit:str(trade.unit_noun),count:null}
  :t==='solo'?{constraint:'role',roles:['owner'],unit:'clients',count:null,solo:true}:CAPACITY[packId]||{constraint:'role',roles:[],unit:'',count:null};
 const cards=ranked.full.filter(r=>r.lane==='business'),byId=new Map(arr(answers.wf).map(w=>[w.id,w]));
 const hours=r1(cards.reduce((a,r)=>a+r.hours,0));
 const timeBack=timeBackWords(answers,edition);
 const unit=spec.unitBySub?.[answers.c1b_sub]||(spec.unitCommercial&&arr(answers.ins_lines).includes('commercial')?spec.unitCommercial:spec.unit);
 const out={pack:packId,constraint:spec.constraint,hours_week:hours,unit:unit||null,volume_field:spec.volume||null,win_unit:spec.bid?unitWord(answers):null,role_hours_week:0,units:null,unit_minutes:null,role_cards:[],priced:spec.priced===true||spec.solo===true,bid:spec.bid===true,solo:spec.solo===true,line:null,hire_counts:false,fte:null};
 if(spec.constraint!=='role'){
  // A physical or demand limit prints hours only, with the fixed line; never a unit count or dollars from freed hours.
  const noun=spec.constraint==='demand'?'customer demand':str(trade.physical_noun)||'space';
  out.line=line('capacity_limit_line').replace('{physical noun}',noun).replace('{time_back pick}',timeBack);
  return out;
 }
 // A solo is the only person, so every business card is the owner's own work (the intake asks who_role of teams only).
 const roleCards=spec.solo?cards:cards.filter(r=>spec.roles.includes(byId.get(r.id)?.who_role));
 out.role_hours_week=r1(roleCards.reduce((a,r)=>a+r.hours,0));out.role_cards=roleCards.map(r=>r.id);
 out.role_card_hours=Object.fromEntries(roleCards.map(r=>[r.id,r.hours])); // per card, so each money row converts only its own cards' hours
 out.hire_counts=out.role_hours_week>=HIRE_HOURS;
 if(spec.solo){
  // Solo: "more clients" only with the optional hours per client a month; otherwise hours.
  const perClient=nn(answers.hours_per_client_month);
  if(perClient&&out.role_hours_week>0){out.hours_per_client=perClient;out.units=Math.floor(out.role_hours_week*52/12/perClient);if(out.units>0)out.line=`about ${out.units} more clients a month at your current hours per client`;}
 } else if(roleCards.length&&(!spec.count||nn(answers[spec.count]))){
  const unitMinutes=nn(answers.unit_minutes)||Math.max(...roleCards.map(r=>CARD_MINUTES[byId.get(r.id)?.minutes]||0));
  if(unitMinutes>0){out.unit_minutes=unitMinutes;out.units=Math.floor(out.role_hours_week*60/unitMinutes);if(out.units>0)out.line=`about ${out.units} more ${unit} a week at your current minutes each`;}
 }
 // The every-unit cap (⭐ design call 12 Dec 2026): tile 1's unit line never counts more added units than the buyer
 // handles today; with no stated volume it is hours only, and the reason is kept for the page (volume_note).
 if(out.units>0){const today=todayVolume(answers,out);out.today_month=today.month;
  if(today.month==null){out.units=null;out.line=null;out.volume_note=today.note;}
  else{const solo=spec.solo,most=solo?today.month:Math.floor(today.month*12/52);
   if(most<1){out.units=null;out.line=null;out.volume_note=`No count of added ${unit}: ${today.words}, which is under one a week. The hours still count.`;}
   else if(out.units>most){out.units=most;out.line=`about ${most} more ${unit} a ${solo?'month':'week'}, no more than you handle today (${today.words})`;}}}
 // PD94: construction's conditional PM line, from the PM cards marked "win more work" and "a new hire".
 if(packId==='construction')Object.assign(out,pmProjects(answers,cards.map(r=>({...r,w:byId.get(r.id)}))));
 // Divisions: people's weeks of capacity, dropped when d7 = yes or d6/f5 = wary (and never in the sponsor edition).
 if(t==='division'&&answers.d7!=='yes'&&answers.d6!=='wary'&&answers.f5!=='wary'&&hours>=40)out.fte=`about ${Math.floor(hours/40)} people's weeks of capacity, for ${line('capacity_growth_line')}`;
 return out;
}

// C4: page 1. Tile 1 is hours back (with its unit line); tile 2 the cost the buyer would otherwise spend, by their own
// answers; tile 3 card 1's tracked number and target. Personal items never print on page 1 for a non-individual buyer.
// The money section's base case counts this share of the freed hours (assets/assessment-financial.js scenarios, base 50%).
const COUNTED_SHARE=0.5;
export function pageOneFacts({answers={},ranked=rankCards(answers),edition=2,cap=capacity(answers,ranked,edition),money=null,setup=null,new_tools=[],quoted=[],blueprint_id=null,freed=null,aims=null,billChecks=[]}={}){
 const t=typeOf(answers),individual=t==='individual',byId=new Map(arr(answers.wf).map(w=>[w.id,w]));
 const lane=individual?'personal':'business',cards=ranked.full.filter(r=>r.lane===lane);
 // Hours back = what the plan frees (its Prioritized opportunities, written by code from the decided hours), never the
 // buyer's whole entered time, and never 0 because a buyer answered "not sure" for minutes (free run 18 Dec 2026: three of
 // four page 1s said "0 h a week back", the fourth printed the entered 8.3 h while the plan frees 5.3 h). Before the plan
 // exists (the writer's facts sheet) it falls back to the buyer's own card figures.
 // Dollars use the hours as the plan adds them (4.75), never the one-decimal figure the tile shows (4.8): page one said
 // $10,608 a year against $875 a month in Costs and capacity (solo read 17).
 const exact=freed!=null?freed:cards.reduce((a,r)=>a+r.hours,0),hours=r1(exact),about=x=>Math.round(x/10)*10;
 const rate=individual?null:hourlyRate(answers);
 // Solo with "Not sure" on the rate gives no dollar value (PD90); the role median otherwise carries its own label.
 const usdRate=rate&&!(t==='solo'&&rate.source!=='given')?rate.usd:null;
 const hard=cards.filter(r=>{const o=byId.get(r.id)?.otherwise;return o==='overtime'||o==='outside'||(o==='hire'&&cap.hire_counts);});
 const cuts=money?.page1?.total_usd_year||0;
 // Dollars from hours count the share Costs and capacity counts in its base case, never all of them (paid TEST run 19 Dec
 // 2026: page 1 said $110,292 a year of time while Costs and capacity counted half the hours, $4,596 a month).
 const leverUsd=usdRate==null?null:about(hard.reduce((a,r)=>a+r.hours*usdRate*52,0)*COUNTED_SHARE);
 let tile2;
 if(hard.length&&leverUsd!=null)tile2={kind:'hard_lever',usd_year:leverUsd+Math.round(cuts),cards:hard.map(r=>r.id),rate_label:rate.label};
 else if(cuts>0)tile2={kind:'cuts_only',usd_year:Math.round(cuts)};
 else if(usdRate!=null&&hours>0)tile2={kind:'time_value',usd_year:about(exact*usdRate*52*COUNTED_SHARE),label:'time value, not cash',rate_label:rate.label};
 else tile2={kind:'none',usd_year:null};
 const first=cards[0]&&byId.get(cards[0].id);
 // With no number of the buyer's own, page 1 shows card 1's aim, never "card 1 names it" (free run, 27 Dec 2026).
 // The report numbers its rows by rank (decided-facts.mjs: W1 is ranked.full[0]), never by the intake id.
 const aim=edition>=2&&cards[0]?aims?.get('W'+(ranked.full.findIndex(r=>r.id===cards[0].id)+1)):null;
 const tile3=first&&str(first.metric)?{metric:str(first.metric),line:`${str(first.metric)}: your week-1 count → ${str(first.good)||'your target'}`}:{metric:null,line:aim||null};
 const timeBack=timeBackWords(answers,edition);
 const tools=arr(new_tools).filter(x=>(x?.lane==='personal'?'personal':'business')===lane);
 const monthly=tools.reduce((a,x)=>a+nn(x.usd_month),0);
 const onRequest=arr(quoted).filter(q=>!q.byUse).map(q=>q.what),byUse=arr(quoted).filter(q=>q.byUse).map(q=>q.what);
 // A tool billed per token is named once with how many workflows use it (the technology replay of 19 Dec 2026 printed
 // "AWS Bedrock use for ..., with the cost of one run worked out in For your situation" three times on page 1).
 const products=[...new Set(byUse.map(w=>(/^(.+?) use for /.exec(w)?.[1]||w).trim()))].map(p=>{const n=byUse.filter(w=>w.startsWith(p+' use for ')).length;return n>1?`${p} (${n} workflows)`:p;});
 const extra=[onRequest.length?`priced on request: ${onRequest.join('; ')}`:'',products.length?`billed by use: ${products.join('; ')}, the cost of one run is in For your situation`:''].filter(Boolean).join('; ');
 // The same fact as the cost line that says "check your bill" (billCheckSeats).
 // A seat shared by two people names them "A; B" on the cost line; inside this sentence that semicolon read as a new clause.
 // The buyer's own seat is "You" on the cost line; inside this sentence it is "you".
 const holder=h=>h==='You'?'you':h.endsWith(' for You')?h.slice(0,-3)+'you':h;
 const counted=billChecks.length?`; check your bill before week 1: the plan assumes it already includes ${billChecks.map(s=>s.split('; ').map(holder).join(' and ')).join(', plus ')}`:'';
 const options=tools.length?`${tools.length} new tool${tools.length===1?'':'s'}, about $${Math.round(monthly).toLocaleString('en-US')} a month${extra?'; also '+extra:''}${counted}; everything else uses what you already pay for.`
  :extra?`No new tools with a monthly price; ${extra}${counted}; everything else uses what you already pay for.`
  :counted?`No new tools${counted}; everything else uses what you already pay for.`:'No new tools; everything uses what you already pay for.';
 // Counted as the items page 1 names (a tool billed by use once, however many workflows use it): paid TEST 19 Dec 2026
 // printed "not counting the 3 items above" under one named tool, AWS Bedrock (3 workflows).
 const unpriced=onRequest.length+products.length;
 // The one call (C4): the one yes and from whom for the types that need a sponsor's yes; for everyone else, which plan to
 // start with, the top-ranked card in the buyer's own words (rankCards, code), never a model's pick.
 const firstName=str(first?.name);
 // The same words the sponsor page prints: the labels the buyer picked, never an id.
 const signer=SPONSOR_ROLE[t]?sponsorWords(answers,SPONSOR_ROLE[t]):'';
 const oneCall=SPONSOR_ROLE[t]?{role:signer||null,line:yesLine(answers,SPONSOR_ROLE[t],signer||'your sponsor')}
  :firstName?{role:null,line:`The one call to make: start with card 1, ${firstName}.`}:null;
 const tile1=`${hours} h a week back${cap.line&&cap.constraint==='role'?` ≈ ${cap.line}`:''} is the aim, to put toward ${timeBack}${cap.fte?`; ${cap.fte}`:''}`;
 return {blueprint_id,who:t==='solo'||t==='individual'?'your':'your team\'s',tiles:{hours_week:hours,tile1,limit_line:cap.constraint==='role'?null:cap.line,units:cap.units,volume_note:cap.volume_note||null,pm_line:cap.pm_line||null,tile2,tile3},
  options_line:options,money_line:money?.page1?.money_line??null,new_spend_line:money?.page1?.new_spend_line?money.page1.new_spend_line+(unpriced?`, not counting the ${unpriced===1?'item':unpriced+' items'} above with no monthly price`:''):null,setup_line:(setup??setupFor(answers,cards.length))?.line??null,
  one_call:oneCall,stop_box:money?.stop_box||[],cards:cards.map(r=>r.id),
  // G2.2: the one dollar figure freed time may carry, from the buyer's own unit_value (and hit_rate on bid work).
  capacity_dollars:individual?null:capacityDollars(answers,cap)};
}
// The setup line's input from the order (PD116, PD117): the buyer's type, who sets it up, what they have today (C27), their
// site and one standard card per full plan on the page-1 lane (a card's complexity is not yet recorded, so each counts
// as standard and setupTime lists that in assumed). Always the click-only figure: terminal mode is never longer, so the
// printed hours never sit below the steps the buyer may take (setupTimeFindings).
const HOME={yes:'nameserver',want:'new_domain',no_need:'email_only'};
export function setupFor(answers={},cards=0){
 const t=typeOf(answers),c27=arr(answers.c27);
 return setupTime({type:t,setter_not_owner:!!answers.c11&&!['me',NOT_SURE].includes(answers.c11),has_ai_plan:c27.includes('ai_plan_work'),
  c27_ticks:techCount(answers),home:t==='individual'?'none':HOME[answers.site_has],mode:'click',cards:Array.from({length:cards},()=>({complexity:'standard'}))});
}
// Page 1 from the real order: the v2 answers, the Money rows (PD127) and the plan's priced new tools from the verified
// sections, worked out once in code. The writer gets it on the facts sheet (restates, never recomputes); the Blueprint
// volume prints its three tiles. sections: the shared or published sections (their cited monthly costs give figure A).
// The aim code wrote on each plan row (decided-fills.mjs aimLine), read back from that code-built sentence.
const rowAims=sections=>new Map(arr(sections?.['Prioritized opportunities']).map(r=>{const a=/^Aim: (.+?)\. This is a target to measure/.exec(str(r?.outcome))?.[1];
 return [r?.workflow_id,a?a[0].toUpperCase()+a.slice(1):null];}));
export function pageOneFor(answers={},sections={},{now,edition=2}={}){
 const v=answers?.v2&&typeof answers.v2==='object'?answers.v2:{};
 if(!arr(v.wf).length)return null;
 const individual=typeOf(v)==='individual',lane=individual?'personal':'business';
 const new_tools=newToolsFromSections(sections||{},()=>lane),quoted=quotedToolsFromSections(sections||{});
 const money=moneyKeep({answers:v,pack:cardPackId(answers),new_tools,...(Number.isFinite(now)?{now}:{})});
 return pageOneFacts({answers:v,money,new_tools,quoted,freed:freedHours(sections,individual),edition,aims:rowAims(sections),billChecks:billCheckSeats(sections)});
}
// The plan's freed hours in this lane, or null when the plan rows are missing or unreadable.
export function freedHours(sections={},personal=false){
 const rows=arr(sections?.['Prioritized opportunities']).filter(r=>r&&typeof r==='object'&&personalHours(r.hours_week)===personal);
 if(!rows.length)return null;const h=rows.map(r=>planHours(r.hours_week));
 return h.every(x=>Number.isFinite(x)&&x>=0)?h.reduce((a,b)=>a+b,0):null;
}
const usd=n=>'$'+Math.round(n).toLocaleString('en-US');
const rateWords=l=>{const t=str(l);return t?t[0].toLowerCase()+t.slice(1):'your hourly cost';};
// The three tiles as the buyer reads them (C4). Tile 2 never claims cash it cannot trace: the hard lever and the cuts
// are the buyer's own figures; with neither, the time value is labelled "time value, not cash"; with no rate, no dollars.
export function pageOneTiles(p){
 if(!p?.tiles)return [];
 const t=p.tiles,t2=t.tile2||{};
 const cost=t2.kind==='hard_lever'?`About ${usd(t2.usd_year)} a year you would otherwise spend on new hires, overtime or outside services, by your answers, counting half those hours to stay conservative, at ${rateWords(t2.rate_label)}.`
  :t2.kind==='cuts_only'?`About ${usd(t2.usd_year)} a year in tools you told us you would cut, by your answers.`
  :t2.kind==='time_value'?`About ${usd(t2.usd_year)} a year of ${p.who||'your team\'s'} time, counting half the hours back to stay conservative: time value, not cash, at ${rateWords(t2.rate_label)}.`
  :'No dollar figure: your answers name no cost this plan replaces, so we do not guess one.';
 return [{label:'Hours back',text:t.tile1+'.'},{label:'Cost you would otherwise spend',text:cost},{label:'The number you track first',text:t.tile3?.line?t.tile3.line+'.':'Card 1 names the number to track in week 1.'}];
}

// The other page-1 lines (C4), in the design's order: options, money (with the new spend beside it), setup time and the
// one call. Each is a code fact from pageOneFacts; a line with no fact is left out, never filled in.
const sentences=(...xs)=>{const t=xs.map(x=>str(x).trim().replace(/\.$/,'')).filter(Boolean);return t.length?t.join('. ')+'.':'';};
export function pageOneLines(p){
 if(!p)return [];
 return [['Options',p.options_line],['Money',sentences(p.money_line,p.new_spend_line)],['Setup time',p.setup_line],['The one call',p.one_call?.line]]
  .filter(([,text])=>str(text)).map(([label,text])=>({label,text:String(text)}));
}
// The settled page-1 bans (C4) and the money bans (PD127), as code. Headcount wording is judged by meaning in the
// writer's checks; these are the literal phrases the design bans outright.
export const PAGE_ONE_BANS=Object.freeze([['payback',/\bpay(?:s|ing)?\s?back\b/i],['fee covered',/\bfee\s+(?:is\s+)?covered\b/i],['ROI',/\bROI\b|return on investment/i],['pays for itself',/\bpays?\s+for\s+itself\b/i],['save $',/\bsave\s+\$/i],['EBITDA',/\bEBITDA\b/]]);
export function pageOneFindings(text){
 const s=String(text??''),out=[];
 for(const [name,re] of [...PAGE_ONE_BANS,...MONEY_BANS])if(re.test(s))out.push({check:'page_one',issue:`Page 1 may not say "${name}".`});
 return out;
}
