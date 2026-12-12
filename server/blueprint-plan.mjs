// Decide first, then write (her go, 11 Dec 2026: "go on the decide-first rebuild", after "there should be a simpler
// architectural solution to making sure this class of thing doesnt happen"). The free hostile reads of the 11 saved
// drafts (11 Dec 2026) found one class of fault: numbers and decisions made in prose by calls that could not see each
// other (hours split from the eligible total, setup "None" with build hours planned, seat counts that differ between
// sections, approvals landing in Christmas week, a value shortfall told to the buyer). Here the model fills ONE small
// plan as data; code computes every hour, cost, value and date from it and from the buyer's own answers; code checks
// the plan for free and sends its findings back to the plan call (a bounded loop, separate from the review's repair
// cap). The writer then only describes the approved plan (server/blueprint-writer.mjs).
import {planDates,longDate,PLAN_WEEKS} from './plan-facts.mjs';
import {buyerFamily,unfence} from './assessment-structure.mjs';

const DAY=86400000;
// Fixed text, inserted by code, never written by the model (safety, consent and tax wording is pinned word for word).
export const EMERGENCY_LINE='If you smell gas or burning, your carbon monoxide alarm is sounding, someone vulnerable has no heat, or water is near electrics, leave the building now and call 911 or your gas company from outside. Do not wait for a reply to this message.';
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
const nthWeekday=(y,m,wd,n)=>{const first=new Date(Date.UTC(y,m,1)).getUTCDay();return Date.UTC(y,m,1+((wd-first+7)%7)+(n-1)*7);};
const lastWeekday=(y,m,wd)=>{const last=new Date(Date.UTC(y,m+1,0));return Date.UTC(y,m+1,0)-((last.getUTCDay()-wd+7)%7)*DAY;};
function holidays(y){return [[Date.UTC(y,0,1),'New Year\'s Day'],[nthWeekday(y,0,1,3),'Martin Luther King Jr. Day'],[nthWeekday(y,1,1,3),'Presidents\' Day'],[lastWeekday(y,4,1),'Memorial Day'],[Date.UTC(y,5,19),'Juneteenth'],[Date.UTC(y,6,4),'Independence Day'],[nthWeekday(y,8,1,1),'Labor Day'],[nthWeekday(y,10,4,4),'Thanksgiving'],[Date.UTC(y,11,24),'Christmas Eve'],[Date.UTC(y,11,25),'Christmas'],[Date.UTC(y,11,31),'year-end close']];}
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
export const BILLING=Object.freeze(['per_seat','per_member','per_run','flat','quote']);
export const PLAN_SHAPE={
 workflows:[{id:'W1',name:'',from_intake:'exact words from the workflows answer, or null when added',added_reason:'null, or why a workflow the buyer did not list is added',goal_clauses:['exact clause from goal_clauses'],
  volume:{count:0,per:'day|week|month|quarter|year',days_per_week:5,source:'stated|measure_week1',quote:'exact intake words that state the count, when stated'},
  minutes_per_item:{value:0,source:'stated|estimate',quote:'exact intake words, when stated'},
  steps:[{id:'S1',owner_role:'',tool:'product name from tools',action:'',ai_does_model_work:true,removes_minutes_per_item:0,quick_win:false,build_week:1}],
  minutes_added_by_role:[{role:'',minutes_per_week:0,why:'approver, on-call, checking or new staff work'}],
  build_hours:[{role:'',hours:0,week:1}],
  tools:[{product:'',plan:'',already_owned:false,evidence_id:'E1 or null',price_line:'exact price line of that evidence, or null',seats:0,workspace_members:0,runs_per_item:1,quote_band_usd_month:[0,0]}],
  approvals:[{what:'',approver_role:'',limit_quote:'exact words of the buyer limit that requires it',hours:0,week:1}],
  milestones:[{what:'one dated commitment: a sign-off, decision or review, or a count done by the end of that week',owner_role:'',week:1,count:null,unit:'what is counted, plural, when count is set'}],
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
// The counted thing of a milestone unit ("closed past RFPs" -> "rfp", "live bids" -> "bid"): its last word, singular.
export const unitNoun=u=>{const w=str(u).toLowerCase().replace(/[^a-z0-9 -]+/g,' ').trim().split(/\s+/).at(-1)||'';return w.endsWith('ies')&&w.length>4?w.slice(0,-3)+'y':w.endsWith('ses')||w.endsWith('xes')||w.endsWith('ches')||w.endsWith('shes')?w.slice(0,-2):w.endsWith('s')&&!w.endsWith('ss')?w.slice(0,-1):w;};
// A price line's unit and billing basis, from the evidence text (never from the model): "USD 25 per user per month".
export function priceOf(line){
 const m=/USD\s*([\d,]+(?:\.\d+)?)/i.exec(str(line));if(!m)return null;
 const usd=Number(m[1].replaceAll(',','')),s=str(line).toLowerCase();
 const basis=/per (?:user|seat|licen[cs]e)/.test(s)?'per_seat':/per (?:member|workspace member)/.test(s)?'per_member':/per (?:run|resolution|conversation|task|request|call|minute|message|credit)/.test(s)?'per_run':'flat';
 const monthly=/per year|annual(?:ly)? billed|a year/.test(s)&&!/per month/.test(s)?usd/12:usd;
 return {usd_month:monthly,basis};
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
   if(p){const units=p.basis==='per_seat'?n(t.seats):p.basis==='per_member'?Math.max(n(t.workspace_members),n(t.seats)):p.basis==='per_run'?(itemsWeek==null?null:itemsWeek*52/12*(n(t.runs_per_item)||1)):1;
    return {product:t.product,evidence_id:t.evidence_id,basis:p.basis,units,usd_month:units==null?null:round(units*p.usd_month,2)};}
   const band=arr(t.quote_band_usd_month).map(n);
   if(band.length===2&&band[1]>0)return {product:t.product,basis:'quote',usd_month:band[1],quote:true};
   return {product:t.product,basis:'unpriced',usd_month:null};
  });
  // A workflow measured in week 1 adds nothing to the totals (its value is not known yet), but the Blueprint still shows
  // an hours figure for it: the estimate from its own estimated count, labelled to be measured in week 1.
  const estCount=f!=null&&n(w.volume?.count)>0&&mins>0?n(w.volume.count)*f:null;
  const estimate=measured?null:estCount==null?null:round(estCount*(mins-left)/60-added,2);
  const buildHours=arr(w.build_hours).reduce((a,b)=>a+n(b.hours),0)+arr(w.approvals).reduce((a,b)=>a+n(b.hours),0);
  return {id:w.id,name:w.name,items_week:itemsWeek==null?null:round(itemsWeek,2),baseline_hours_week:measured?round(itemsWeek*mins/60,2):null,removed_hours_week:removed==null?null:round(removed,2),added_hours_week:round(added,2),net_hours_week:removed==null?null:round(removed-added,2),estimate_hours_week:estimate,credit,tools,setup_hours:round(buildHours,2),setup_usd:round(buildHours*rate,2),recurring_usd_month:tools.some(t=>t.usd_month==null)?null:round(tools.reduce((a,t)=>a+t.usd_month,0),2),measure_week1:!measured};
 });
 // A product shared by several workflows (six seats bought once) is counted once, at its largest seat count.
 const products=new Map();
 for(const w of workflows)for(const t of w.tools){const k=norm(t.product),was=products.get(k);if(!was||(t.usd_month??Infinity)>(was.usd_month??-1))products.set(k,t);}
 const recurring=[...products.values()].some(t=>t.usd_month==null)?null:round([...products.values()].reduce((a,t)=>a+t.usd_month,0),2);
 const net=round(workflows.reduce((a,w)=>a+(w.net_hours_week??0),0),2),setupH=round(workflows.reduce((a,w)=>a+w.setup_hours,0),2);
 const cash=round(arr(plan.avoidable).filter(a=>quoted(answers,a.quote)).reduce((a,x)=>a+n(x.usd_month),0),2);
 const cashMonth=Math.min(cash,n(answers.finance_avoidable_cash_month_usd)||cash);
 const capacityMonth=round(net*rate*52/12,2),setupUsd=round(setupH*rate,2);
 const roiBlocked=recurring==null;
 const margin=roiBlocked?null:capacityMonth+cashMonth-recurring;
 return {family,rate,calendar:cal,workflows,role_hours_freed:Object.fromEntries([...byRole].map(([k,v])=>[k,round(v,2)])),people:Object.fromEntries([...people].map(([k,p])=>[k,{count:n(p.count)||1,hours_week:n(p.hours_week)||40}])),
  totals:{net_hours_week:net,setup_hours:setupH,setup_usd:setupUsd,recurring_usd_month:recurring,capacity_usd_month:capacityMonth,cash_usd_month:round(cashMonth,2),roi_blocked:roiBlocked,payback_months:margin!=null&&margin>0?round(setupUsd/margin,1):null,label:ESTIMATE_LABEL+'; hours freed x your hourly value is capacity, not cash',
  // Financial scenarios counts the avoidable cash the buyer entered (replay of PE on ad76c63: the prose said the return
  // was time only while the scenarios showed that cash): the writer is told whether there is any, never the figure.
  avoidable_cash_entered:n(answers.finance_avoidable_cash_month_usd)>0}};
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
  // Every workflow shows hours a week above 0 (replay of multi-venture on 8d9dac2, 11 Dec 2026: a workflow with no
  // hours left Prioritized opportunities hours_week at 0 and admission refused the run): one measured in week 1 still
  // carries an estimated count and minutes, so its labelled estimate is above 0. Held: the writer cannot invent hours.
  if(c.measure_week1&&!(c.estimate_hours_week>0))add('hours',id,'This workflow is measured in week 1 but shows no hours a week: give an estimated volume.count with its per and minutes_per_item.value (source estimate), and steps whose removes_minutes_per_item save more than minutes_added_by_role adds, so its estimate is above 0.',true);
  if(c.net_hours_week!=null&&c.net_hours_week<=0)add('hours',id,`This workflow adds more work than it saves (${c.removed_hours_week} removed - ${c.added_hours_week} added = ${c.net_hours_week} hours a week): remove steps or approvals that add work, or skip it with a reason.`);
  // Milestones (decide first, 11 Dec 2026, from the champion replay on 48fdca4: sections disagreed on the VP's sign-off
  // date and on how many bids were run in week 1): each dated commitment is decided here once; code dates it and writes it.
  const roles=new Set([...arr(plan.people).map(p=>norm(p.role)),...arr(w.steps).map(s=>norm(s.owner_role)),...arr(w.approvals).map(a=>norm(a.approver_role)),'you'].filter(Boolean)),seenCount=new Map();
  for(const m of arr(w.milestones)){const what=str(m.what)||'a milestone',wk=Number(m.week);
   if(!(Number.isInteger(wk)&&wk>=1&&wk<=PLAN_WEEKS))add('calendar',id,`Milestone "${what}" needs a plan week from 1 to ${PLAN_WEEKS}.`);
   if(!roles.has(norm(m.owner_role)))add('consistency',id,`Milestone "${what}" has owner_role "${str(m.owner_role)}", which is not one of people or this workflow's step owners or approvers.`);
   if(m.count!=null){if(!(Number.isInteger(Number(m.count))&&Number(m.count)>0)||!str(m.unit).trim())add('consistency',id,`Milestone "${what}" counts something: count is a whole number above 0 and unit names what is counted.`);
    else{const k=wk+' '+unitNoun(m.unit),was=seenCount.get(k);if(was!=null&&was!==Number(m.count))add('consistency',id,`Two milestones count ${str(m.unit)} in week ${wk} (${was} and ${Number(m.count)}): one commitment per count.`);seenCount.set(k,Number(m.count));}}}
  for(const m of arr(w.milestones)){const b=cal?.weeks?.[Number(m.week)-1]?.blocked;if(b&&m.count==null)add('calendar',id,`Milestone "${str(m.what)}" falls in a blocked week (week ${Number(m.week)}: ${b}): move it to an open week.`);}
  // Seats: a per-seat tool covers everyone whose steps use it (replay of division on ad76c63: 2 seats priced while four
  // roles' steps used ChatGPT Business).
  arr(w.tools).forEach((t,k)=>{if(c.tools[k]?.basis!=='per_seat')return;const users=new Set(arr(w.steps).filter(s=>norm(s.tool)===norm(t.product)).map(s=>norm(s.owner_role)));
   const need=[...users].reduce((a,r)=>a+(n(computed.people[r]?.count)||1),0);if(need>n(t.seats))add('costs',id,`${t.product} bills per seat but has ${n(t.seats)} seats while ${need} people's steps use it (${[...users].join(', ')}): give the seats they need, or move those steps to a tool they already have.`);});
  if(i===0&&!arr(w.milestones).some(m=>Number(m.week)===1&&Number(m.count)>0))add('consistency',id,'W1 has no week-1 count milestone: decide how many items are run or timed in week 1.');
  for(const s of arr(w.steps))if(s.ai_does_model_work===true&&!str(s.tool))add('consistency',id,`Step ${s.id} says AI does model work but names no tool.`);
  // Costs: every tool a step uses is in the workflow's tools; every new tool has a priced line or a quote band.
  const toolNames=new Set(arr(w.tools).map(t=>norm(t.product)));
  for(const s of arr(w.steps))if(str(s.tool)&&!toolNames.has(norm(s.tool)))add('costs',id,`Step ${s.id} uses ${s.tool}, which is not in this workflow's tools (owned or priced).`);
  for(const t of c.tools)if(t.basis==='unpriced')add('costs',id,`${t.product} is new and has no price line from its evidence or quote band: give its evidence_id and exact price_line, or quote_band_usd_month [low, high].`);
  arr(w.tools).forEach((t,k)=>{const ct=c.tools[k];if(ct?.basis==='per_member'&&!(n(t.workspace_members)>0))add('costs',id,`${t.product} bills every workspace member: give workspace_members (everyone in the workspace, not only the users).`);
   if(ct?.basis==='per_seat'&&!(n(t.seats)>0))add('costs',id,`${t.product} bills per seat: give the seats this plan needs.`);});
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
 // Each week's setup hours (build plus approvals, every workflow) fit the eligible hours a week the buyer entered (replay
 // of solo on 8d9dac2, 11 Dec 2026: week 1 planned 10 hours against 8 eligible and admission refused First five weeks).
 // Held: code writes those weeks from the plan, so no rewrite of the prose can fix it.
 if(eligible>0){const wk=new Map();for(const w of wf)for(const [k,h] of [...arr(w.build_hours).map(b=>[n(b.week),n(b.hours)]),...arr(w.approvals).map(a=>[n(a.week),n(a.hours)])])if(h>0)wk.set(k,(wk.get(k)||0)+h);
  for(const [k,h] of [...wk].sort((a,b)=>a[0]-b[0]))if(h>eligible+1e-9)add('hours',null,`Week ${k} plans ${round(h,2)} setup hours (build and approvals, every workflow), more than the ${eligible} eligible hours a week the buyer entered: spread the build across more weeks.`,true);}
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
 return 'DECIDE THE PLAN (data only; no prose for the buyer). Return ONLY one JSON object shaped like this example, every key present: '+JSON.stringify(PLAN_SHAPE)+
 ' RULES: every workflow the buyer lists gets one record in rank order (W1 = the workflow their #1 goal names); a workflow they did not list carries added_reason. Map every clause in goal_clauses (supplied) to the workflow that delivers it as written, never narrowed ("every request" stays every request), or put it in skipped with a reason. Volumes and minutes come from the buyer\'s own words with the quote; where they gave none, volume.source is measure_week1 with your best estimated count (it is measured in week 1) and minutes_per_item.source is estimate: never derive a workflow\'s hours from the eligible total. A one-time deliverable (a playbook, a handover document) is never a workflow with hours a week: make it a build step of the workflow it serves, or skip it with a reason. MILESTONES: every dated commitment the Blueprint will name is a milestone, decided here once, and the writer may name no other: each sign-off, go/no-go decision or review (count null), and each count someone commits to by the end of a week (count and unit: in week 1, how many items are run through the new way and how many are timed the old way; later, how many live items are done). One milestone per commitment: never two counts of the same unit in the same week. owner_role is one of people; week is a plan week. W1 has at least one week-1 count. Each step names the role that does it and the tool, says whether a model does real work (drafting, classifying, extracting, summarising free text; a formula, filter or saved template is not model work), and the minutes per item it removes; quick wins (saved templates, filters) come first. minutes_added_by_role counts every new minute: approvers, on-call, checking, pasting. build_hours lists internal setup time by role and week. tools: a tool already paid for (in the tools answer) comes first and is already_owned; a new tool names its evidence_id and copies one price_line exactly, with seats for per-seat pricing and workspace_members for per-member pricing, or a quote band. approvals come only from the buyer\'s own limits (quote them); limits lists every approval, never-auto-send, visibility, spend and data rule they wrote. A product feature or setting you cannot confirm from their answers is data_settings status verify. Weeks: go-live no earlier than earliest_live_week and never in a blocked week; build and approvals before go-live; first measurement after go-live; stop rule at least 2 weeks after it. emergency_risk is true when the workflow handles customer contact for a business where a gas leak, carbon monoxide, no heat for someone vulnerable or water near electrics is possible; texts_customers when it texts customers; tax_flag when it touches tax treatment. An individual buyer\'s plan has no company approvals, teams or boards. PLAN FACTS (computed by the server): '+JSON.stringify({goal_clauses:goalClauses(answers),calendar:cal,hourly_value_usd:n(answers.finance_hourly_value_usd)||null,evidence:arr(evidence).map(e=>({id:e.id,product:e.product,price_lines:e.price_lines||[]}))});
}
export function parsePlan(raw){
 let v;try{v=JSON.parse(unfence(String(raw)));}catch{const s=String(raw),a=s.indexOf('{'),b=s.lastIndexOf('}');try{v=a>=0&&b>a?JSON.parse(s.slice(a,b+1)):null;}catch{v=null;}}
 if(!v||typeof v!=='object'||!Array.isArray(v.workflows)||!v.workflows.length)throw Object.assign(new Error('Plan: not a plan object with workflows.'),{code:'PLAN_SHAPE'});
 for(const k of ['skipped','people','limits','avoidable','data_settings'])if(!Array.isArray(v[k]))v[k]=[];
 return v;
}
// run(messages,purpose) -> text. One plan call, then at most PLAN_FIX_MAX fix calls on the code findings (fixes: a
// number, or a function of the first plan, so the paid job gives the fixes what its writer calls leave). Returns the
// last plan, what code computed from it, the findings still open and the findings of every round (for the report).
export async function decidePlan(run,answers,evidence=[],{today,input=null,fixes=PLAN_FIX_MAX}={}){
 const system=planPrompt(answers,evidence,today),user=input??JSON.stringify({answers});
 const messages=[{role:'system',content:system},{role:'user',content:user}];
 let plan=parsePlan(await run(messages,'plan')),computed=computePlan(plan,answers,evidence,today),findings=planFindings(plan,computed,answers);
 const rounds=[findings],budget=typeof fixes==='function'?fixes(plan):fixes;
 for(let i=0;i<budget&&findings.length;i++){
  const ask=[...messages,{role:'assistant',content:JSON.stringify(plan)},{role:'user',content:'PLAN CHECK (code, free): fix every finding and return the whole plan again as JSON only. Findings: '+JSON.stringify(findings.slice(0,40).map(f=>(f.workflow?f.workflow+': ':'')+f.issue))+' Computed from your plan: '+JSON.stringify(computed.totals)}];
  try{plan=parsePlan(await run(ask,'plan_fix'));}catch(e){if(e.code==='PLAN_SHAPE')break;throw e;}
  computed=computePlan(plan,answers,evidence,today);findings=planFindings(plan,computed,answers);rounds.push(findings);
 }
 return {plan,computed,findings,rounds,held:findings.some(f=>f.hold)};
}
