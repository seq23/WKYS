// Decide first, step 2 (her go, 11 Dec 2026: "go on the decide-first rebuild"). The plan is decided as data and every
// hour, cost and date is computed by code (server/blueprint-plan.mjs). Here:
//  - approvedFacts: the one context every writer call receives (the approved plan and what code computed from it), so
//    no section can decide a fact another section contradicts;
//  - proseFindings: code checks every number, date, product and owner the prose states against that plan; anything
//    extra goes back to the writer (one bounded rewrite), then rides into the review rounds as a code finding;
//  - finishProse: code inserts the fixed safety, consent and tax text, writes each workflow's hours a week from the
//    computed plan, labels hours built on estimated minutes, and strips internal lines a buyer must never see.
import {EMERGENCY_LINE,TEXT_CONSENT_LINE,TAX_LINE,planCalendar,unitNoun} from './blueprint-plan.mjs';
import {dateFindings,planDateFindings,evidenceIdFindings,arithmeticFindings} from './plan-facts.mjs';
import {VENDOR_PRICES} from './vendor-prices.mjs';
import {fieldMax,FINISHED,FIRST_WEEKS,PROMPTS,SITUATION,planHours} from './assessment-structure.mjs';
import {OWNER_FIELDS} from './blueprint-consistency.mjs';
import {priceOf} from './blueprint-plan.mjs';
import {priceBasis} from './assessment-research.mjs';
import {financialClaim,intakeThresholds} from './assessment-qa.mjs';

export const ESTIMATE_MINUTES='Estimate, measure in week 1';
const arr=v=>Array.isArray(v)?v:[];
const str=v=>typeof v==='string'?v:'';
const norm=s=>str(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const round=(v,d=2)=>Math.round(v*10**d)/10**d;
const estimated=w=>w?.minutes_per_item?.source!=='stated'||w?.volume?.source!=='stated';
const num=v=>Number.isFinite(Number(v))?Number(v):0;

// ---- code decides each workflow's accountable owner and its cost fields ----
// Replay of PE on 48fdca4 (11 Dec 2026): W3's accountable owner differed between Prioritized opportunities, Build
// specifications and Acceptance and rollback (assessment-qa CROSS_SECTION_CONFLICT), because each section's writer chose
// it. The owner is now decided once, by code, from the approved plan: of the plan's people, the step owner whose steps
// remove the most minutes per item (the first such step on a tie); no step owner among the people, the first approver
// among them; then the first person. Roles are the plan's people (step owners when it lists none), written exactly.
export const planRoles=plan=>{const people=[...new Set(arr(plan?.people).map(p=>str(p?.role).trim()).filter(Boolean))];return people.length?people:[...new Set(arr(plan?.workflows).flatMap(w=>arr(w.steps).map(s=>str(s?.owner_role).trim())).filter(Boolean))];};
const roleOf=(text,roles)=>{const t=str(text).trim(),k=norm(t);if(!k)return null;return roles.find(r=>r===t)||roles.find(r=>norm(r)===k)||null;};
// The plan role a free-text owner names: the exact role, or the role named earliest in the text (the longest on a tie).
export function namedRole(text,roles){
 const exact=roleOf(text,roles);if(exact)return exact;const t=' '+norm(text)+' ';let best=null;
 for(const r of roles){const k=norm(r);if(!k)continue;const i=t.indexOf(' '+k+' ');if(i<0)continue;if(!best||i<best.i||(i===best.i&&k.length>best.k))best={r,i,k:k.length};}
 return best?.r||null;
}
export function accountableOwner(w,roles,people=[]){
 const minutes=new Map(),count=r=>{const p=arr(people).find(x=>norm(x?.role)===norm(r));return num(p?.count)>0?num(p.count):1;};
 for(const s of arr(w?.steps)){const r=roleOf(s?.owner_role,roles);if(r)minutes.set(r,(minutes.get(r)||0)+Math.max(0,num(s.removes_minutes_per_item)));}
 // One person answers for a workflow: the step owner role held by the fewest people (the lead over the 16 agents), then
 // the one removing the most minutes, then the earliest step.
 if(minutes.size)return [...minutes].reduce((a,b)=>count(b[0])<count(a[0])||(count(b[0])===count(a[0])&&b[1]>a[1])?b:a)[0];
 for(const a of arr(w?.approvals)){const r=namedRole(a?.approver_role,roles);if(r)return r;}
 return roles[0]||'You';
}
export const accountableOwners=plan=>{const roles=planRoles(plan);return new Map(arr(plan?.workflows).map(w=>[w.id,accountableOwner(w,roles,plan?.people)]));};

// Replay of division on 48fdca4 (11 Dec 2026): the Cost assumptions setup_cost came back in the wrong shape after its
// model repair. The cost fields are figures, so code writes them from the computed plan (server/blueprint-plan.mjs
// computePlan), in the one shape admission reads (server/assessment-financial.mjs COST_SHAPE):
//  - setup_cost: the plan buys nothing up front (no tool carries a one-time price), so None, naming the build hours and,
//    with an hourly value, the setup formula (build hours x rate);
//  - recurring_cost: a product new to the buyer is priced once, in the first workflow that uses it, at its largest seat
//    count (the computed totals' own rule, so no seat is counted twice); later workflows say where it is priced. A price
//    line that cannot be written as its monthly USD amount times whole seats (annual, per run) is a Quote needed item
//    carrying the computed monthly figure as its band, so it is never refused and never dropped.
const usdText=cents=>{const s=(cents/100).toFixed(2),[i,d]=s.split('.');return Number(i).toLocaleString('en-US')+(d==='00'?'':'.'+d);};
const wholeUsd=v=>Math.max(1,Math.ceil(num(v)));
const listNames=names=>names.length<=1?names.join(''):names.slice(0,-1).join(', ')+' and '+names.at(-1);
const toolName=t=>str(t?.product).trim();
const UNIT_WORD={per_seat:['seat','seats'],per_member:['workspace member','workspace members']};
function pricedText(t,c){
 const line=str(t.price_line),p=priceOf(line),cents=Math.round(num(c.usd_month)*100),units=c.basis==='flat'?1:num(c.units);
 // The line's own USD amount is its monthly price (priceOf did not divide an annual price by 12), as admission reads it.
 const listed=/USD\s*([\d,]+(?:\.\d+)?)/i.exec(line),unit=p?Math.round(p.usd_month*100):0,monthly=!!p&&!!listed&&Math.round(Number(listed[1].replaceAll(',',''))*100)===unit&&/month/i.test(line)&&priceBasis(line)==='recurring';
 if(!(monthly&&['per_seat','per_member','flat'].includes(c.basis)&&Number.isInteger(units)&&units>=1&&units<=1000&&unit>0&&cents===unit*units&&/^E[1-9]\d?$/.test(str(c.evidence_id))))return null;
 const what=c.basis==='flat'?`${toolName(t)} at its flat monthly price`:`${toolName(t)}, ${units} ${UNIT_WORD[c.basis][units===1?0:1]} at the listed price`;
 return `USD ${usdText(cents)} a month: ${what}, source ${c.evidence_id}`;
}
function bandOf(t,c){
 if(c.basis==='quote'){const [lo,hi]=arr(t.quote_band_usd_month).map(num);return [wholeUsd(lo>0?lo:hi),wholeUsd(hi)];}
 return Number.isFinite(c.usd_month)&&c.usd_month>0?[wholeUsd(c.usd_month),wholeUsd(c.usd_month)]:null;
}
// Replay of solo on 48fdca4 (11 Dec 2026): First five weeks did not have exactly 5 records for weeks 1 to 5 in order.
// The records are structure, so code builds them: week 1 to 5 in order, each week's hours the plan's build hours that
// week (the model's own hours for a week with none, when they are a plain number above 0, else the last week's hours,
// at least 0.5: replay of division on ad76c63 spent its rewrite on a week 3 with no hours), its owner the plan role with the most
// build hours that week (else the plan role the model named, else W1's accountable owner); the model only writes the
// actions inside. A week the model left out is written from the plan (what is built, goes live or is first measured).
// Each workflow's setup hours by plan week: its build hours and its approval hours, [role, hours] pairs.
export const weekHours=(wf,k)=>arr(wf).flatMap(w=>[...arr(w.build_hours).filter(b=>num(b.week)===k).map(b=>[str(b.role).trim(),num(b.hours)]),...arr(w.approvals).filter(a=>num(a.week)===k).map(a=>[str(a.approver_role).trim(),num(a.hours)])]).filter(([,h])=>h>0);
export const setupByWeek=w=>{const out={};for(const [k,h] of [...arr(w?.build_hours).map(b=>[num(b.week),num(b.hours)]),...arr(w?.approvals).map(a=>[num(a.week),num(a.hours)])])if(h>0&&k>=1)out[k]=round((out[k]||0)+h,2);return out;};
export function firstWeeks(rows,plan,owners=accountableOwners(plan)){
 const wf=arr(plan?.workflows),roles=planRoles(plan),list=arr(rows).filter(r=>r&&typeof r==='object'),used=new Set(),out=[];
 const weekOf=r=>{const m=/\d+/.exec(String(r?.week??''));return m?Number(m[0]):null;};
 for(let k=1;k<=5;k++){
  let i=list.findIndex((r,j)=>!used.has(j)&&weekOf(r)===k);if(i<0)i=list.findIndex((r,j)=>!used.has(j)&&!(weekOf(r)>=1&&weekOf(r)<=5));
  // The week's setup hours are its build and approval hours (the plan's setup_hours, split by week); the week's owner is
  // the plan role with the most of them, never a role outside the plan's roles (replay of functional on 8d9dac2: a
  // build role that is not one of people was written as the owner and is not in team_roles).
  const by=new Map();let built=0;for(const [r0,h] of weekHours(wf,k)){built+=h;const r=roleOf(r0,roles);if(r)by.set(r,(by.get(r)||0)+h);}
  built=round(built,2);const lead=by.size?[...by].reduce((a,b)=>b[1]>a[1]?b:a)[0]:null;
  let r;
  if(i>=0){used.add(i);r={...list[i]};}
  else{const did=[...wf.flatMap(w=>arr(w.steps).filter(x=>num(x.build_week)===k).map(x=>`${w.id} ${str(w.name)}: ${str(x.action)}`)),...wf.filter(w=>num(w.go_live_week)===k).map(w=>`${w.id} ${str(w.name)} goes live`),...wf.filter(w=>num(w.first_measure_week)===k).map(w=>`${w.id} ${str(w.name)}: first measurement against the week-1 baseline`)];
   r={...(list[0]||{}),actions:(did.length?did.join('; '):'Run the workflows already built and log the time each one takes')+'; done when this week\'s log is filled in.'};}
  r.week=String(k);
  if(built>0)r.hours=String(built);else if(!(planHours(r.hours)>0))r.hours=String(round(Math.max(0.5,...out.map(x=>planHours(x.hours)).filter(v=>v>0).slice(-1)),2));
  r.owner=lead||namedRole(r.owner,roles)||owners.get(wf[0]?.id)||r.owner;
  out.push(r);}
 return out;
}
export function costFields(plan,computed){
 const wf=arr(plan?.workflows),home=new Map();
 wf.forEach((w,i)=>arr(w.tools).forEach((t,k)=>{const c=computed?.workflows?.[i]?.tools?.[k];if(!c||c.basis==='owned'||t.already_owned===true)return;
  const key=norm(t.product),was=home.get(key),better=!was||(c.usd_month??Infinity)>(was.c.usd_month??-1);
  if(!was)home.set(key,{id:w.id,t,c});else if(better)home.set(key,{id:was.id,t,c});}));
 const out=new Map(),rate=num(computed?.rate),solo=planRoles(plan).length<=1;
 wf.forEach((w,i)=>{const cw=computed?.workflows?.[i]||{},h=num(cw.setup_hours);
  const hrs=`${h} build hour${h===1?'':'s'}`,whose=solo?'your own time':"your own team's time";
  const setup=h>0?(rate>0?`None: nothing is bought up front; the build is ${whose}, ${hrs} x USD ${rate} an hour = USD ${usdText(Math.round(h*rate*100))}`:`None: nothing is bought up front; the build is ${hrs} of ${whose}`):'None: nothing is bought up front for this workflow';
  const mine=[...home.values()].filter(x=>x.id===w.id),owned=[...new Set(arr(w.tools).filter((t,k)=>t.already_owned===true||cw.tools?.[k]?.basis==='owned').map(toolName).filter(Boolean))];
  const elsewhere=[...new Map(arr(w.tools).map(t=>home.get(norm(t.product))).filter(x=>x&&x.id!==w.id).map(x=>[norm(x.t.product),x])).values()];
  let recurring;
  if(mine.length===1&&mine[0].c.basis!=='quote'&&pricedText(mine[0].t,mine[0].c))recurring=pricedText(mine[0].t,mine[0].c);
  else if(mine.length){const bands=mine.map(x=>bandOf(x.t,x.c)),what=listNames(mine.map(x=>toolName(x.t)))+' for the seats and use this plan needs';
   recurring=bands.every(Boolean)?`Quote needed: ${what} (planning band USD ${bands.reduce((a,b)=>a+b[0],0).toLocaleString('en-US')}–${bands.reduce((a,b)=>a+b[1],0).toLocaleString('en-US')} a month)`:`Quote needed: ${what}`;}
  else if(elsewhere.length)recurring=`None: ${listNames(elsewhere.map(x=>toolName(x.t)))} ${elsewhere.length===1?'is':'are'} priced under the ${listNames([...new Set(elsewhere.map(x=>str(wf.find(v=>v.id===x.id)?.name).trim()||x.id))])} workflow${new Set(elsewhere.map(x=>x.id)).size>1?'s':''}, so nothing is bought twice`;
  else if(owned.length)recurring=`None: uses ${listNames(owned)}, which you already pay for`;
  else recurring='None: nothing new is bought for this workflow';
  out.set(w.id,{setup_cost:setup,recurring_cost:recurring});});
 return out;
}

// ---- milestones: decided by the plan, dated and written by code ----
// Replay of champion on 48fdca4 (11 Dec 2026): the sponsor pitch promised the VP's sign-off by 15 January while First
// five weeks had it in the week of 11 January, and week 1 ran one closed RFP in one section and two in another. Each
// dated commitment is now a plan milestone (server/blueprint-plan.mjs PLAN_SHAPE); code gives it one by text, from the
// computed calendar, and writes it into its week in First five weeks.
export const milestoneBy=(week,cal)=>{const m=cal?.weeks?.[week-1]?.monday;return `by the end of week ${week}${m?` (week of ${m})`:''}`;};
export const milestoneText=(m,cal)=>`${m.count!=null&&Number(m.count)>0?`${Number(m.count)} ${str(m.unit).trim()}: `:''}${str(m.what).trim()}, ${str(m.owner_role).trim()}, ${milestoneBy(Number(m.week),cal)}`;
export const milestonesOf=(w,cal)=>arr(w?.milestones).filter(m=>Number.isInteger(Number(m?.week))&&Number(m.week)>=1).map(m=>({what:str(m.what).trim(),owner_role:str(m.owner_role).trim(),week:Number(m.week),count:m.count!=null&&Number(m.count)>0?Number(m.count):null,unit:str(m.unit).trim()||null,by:milestoneBy(Number(m.week),cal),text:milestoneText(m,cal)}));
// A count the prose gives for a milestone's unit ("two past RFPs", "6 live bids") is one the plan states for that unit:
// a milestone count, a workflow's volume count, or a count the buyer wrote before the same word. Sample fields are not read.
const WORD_NUM={two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20,thirty:30,fifty:50};
const GLUE=new Set(['per','a','an','each','every','of','hour','hours','minute','minutes','day','days','week','weeks','month','months','in','on','for','to','the','and','or','with','from','by','at','than']);
function countsBefore(text,noun){const out=[];const re=new RegExp(`(?<![Ww]eek[ -]|[Dd]ay[ -]|W|[\\d.,])\\b(\\d+|${Object.keys(WORD_NUM).join('|')})\\s+((?:[A-Za-z-]+\\s+){0,2}?)${esc(noun)}(?:s|es)?\\b`,'gi');
 for(const m of str(text).matchAll(re)){if(m[2].trim().split(/\s+/).filter(Boolean).some(w=>GLUE.has(w.toLowerCase())))continue;const v=/^\d+$/.test(m[1])?Number(m[1]):WORD_NUM[m[1].toLowerCase()];out.push({value:v,shown:m[0].trim()});}
 return out;}
// The cost fields are code's (costFields): their "N build hours" is the plan's own setup-hour sum, never a milestone
// count (round 2 replay on d2dd05d, 11 Dec 2026: multi-venture and PE were held on "W1 setup_cost says 8 build hours").
const CODE_COST_FIELDS=new Set(['setup_cost','recurring_cost']);
export function countFindings(sections,{plan,answers={}}={}){
 const nouns=new Map();for(const w of arr(plan?.workflows))for(const m of arr(w.milestones))if(m?.count!=null&&Number(m.count)>0&&str(m.unit)){const k=unitNoun(m.unit);if(k.length>=3){if(!nouns.has(k))nouns.set(k,new Set());nouns.get(k).add(Number(m.count));}}
 if(!nouns.size)return [];
 for(const w of arr(plan?.workflows))if(Number(w?.volume?.count)>0)for(const set of nouns.values())set.add(Number(w.volume.count));
 for(const [k,set] of nouns)for(const v of Object.values(answers||{}))for(const c of countsBefore(typeof v==='string'?v:JSON.stringify(v??''),k))set.add(c.value);
 const out=[];
 for(const {section,row,field,text} of fields(sections)){if(SAMPLE_FIELDS.has(field)||CODE_COST_FIELDS.has(field))continue;
  for(const [k,set] of nouns)for(const c of countsBefore(text,k))if(!set.has(c.value))out.push({section,issue:`${row.workflow_id?row.workflow_id+' ':''}${field} says "${c.shown}", but approved_plan's milestones count ${[...set].join(' or ')} for that: use a milestone's own count or remove it.`});}
 return out;
}

// ---- the one context every writer call gets ----
export function approvedFacts(plan,computed){
 const cal=computed.calendar,monday=k=>cal?.weeks?.[k-1]?.monday||null,owners=accountableOwners(plan),costs=costFields(plan,computed);
 return {
  workflows:arr(plan.workflows).map((w,i)=>{const c=computed.workflows[i]||{};return {
   id:w.id,name:w.name,accountable_owner:owners.get(w.id),cost_fields:costs.get(w.id),from_intake:w.from_intake??null,added_reason:w.added_reason??null,goal_clauses:arr(w.goal_clauses),
   steps:arr(w.steps).map(s=>({id:s.id,owner_role:s.owner_role,tool:s.tool,action:s.action,ai_does_model_work:s.ai_does_model_work===true,quick_win:s.quick_win===true,build_week:s.build_week})),
   volume:w.volume,minutes_per_item:w.minutes_per_item,hours_label:estimated(w)?ESTIMATE_MINUTES:null,
   items_week:c.items_week,baseline_hours_week:c.baseline_hours_week,estimate_hours_week:c.estimate_hours_week??null,removed_hours_week:c.removed_hours_week,added_hours_week:c.added_hours_week,net_hours_week:c.net_hours_week,hours_credit:c.credit,
   minutes_added_by_role:arr(w.minutes_added_by_role),build_hours:arr(w.build_hours),setup_hours:c.setup_hours,setup_hours_by_week:setupByWeek(w),setup_usd:c.setup_usd,setup_formula:computed.rate?`${c.setup_hours} build hours x USD ${computed.rate} an hour = USD ${c.setup_usd}`:null,
   tools:arr(w.tools).map((t,k)=>({product:t.product,plan:t.plan,already_owned:t.already_owned===true,evidence_id:t.evidence_id??null,seats:t.seats,workspace_members:t.workspace_members,billing:c.tools?.[k]?.basis,units:c.tools?.[k]?.units,usd_month:c.tools?.[k]?.usd_month??null})),
   recurring_usd_month:c.recurring_usd_month,approvals:arr(w.approvals),autonomous_sends:arr(w.autonomous_sends),audiences:arr(w.audiences),inputs:arr(w.inputs),outputs:arr(w.outputs),
   customer_facing:w.customer_facing===true,texts_customers:w.texts_customers===true,emergency_risk:w.emergency_risk===true,tax_flag:w.tax_flag===true,
   milestones:milestonesOf(w,cal),
   go_live:{week:w.go_live_week,monday:monday(w.go_live_week)},first_measure:{week:w.first_measure_week,monday:monday(w.first_measure_week)},stop_rule:{week:w.stop_rule_week,monday:monday(w.stop_rule_week)}};}),
  team_roles:planRoles(plan),skipped:arr(plan.skipped),people:arr(plan.people),limits:arr(plan.limits),avoidable:arr(plan.avoidable),data_settings:arr(plan.data_settings),
  totals:computed.totals,role_hours_freed:computed.role_hours_freed,hourly_value_usd:computed.rate||null,calendar:cal,
 };
}
// The checker's calendar: the weeks code blocked (holidays and closes) and the earliest live week, so the review judges
// a holiday-week go-live against the same computed calendar the plan was checked on.
export function calendarNote(answers={},today=undefined){
 const c=planCalendar(answers,today);if(!c)return '';const b=c.weeks.filter(w=>w.blocked);
 return ` CALENDAR (computed by the server; today is ${c.today}): ${b.length?'blocked weeks: '+b.map(w=>`week ${w.week} (${w.monday}): ${w.blocked}`).join('; '):'no blocked week'}; nothing goes live before week ${c.earliest_live_week} (approval lead time ${c.approval_lead_weeks} week${c.approval_lead_weeks===1?'':'s'}).`;
}
// The writer's rule, carried by every writer call and every repair.
export const PLAN_RULE=' APPROVED PLAN RULE: approved_plan (supplied) is decided and final; you only describe it. Every workflow, step, owner, tool, seat count, hour, cost, approval and week you write is the one approved_plan states, word for word for names; never add a tool, owner, number or date it does not state, never re-derive a number (code computed them), and never mention a shortfall against a goal. A workflow\'s setup hours in a week are its setup_hours_by_week (build plus approval hours; First five weeks hours are their sum across workflows, written by code); never state another split. When totals.avoidable_cash_entered is true, Financial scenarios counts avoidable cash spending: never say the return is time only or that no cash is saved. Say each disclaimer or scope boundary once, where it belongs (Executive summary constraints), never record after record; name a workflow by its name in prose, never by its code alone. Hours a week are each workflow\'s net_hours_week, or its estimate_hours_week when net_hours_week is null (measured in week 1); a workflow with hours_label states it beside its hours. Money appears only in Cost assumptions setup_cost and recurring_cost, which code writes (cost_fields, setup_formula included): write no dollar amount, price or money claim in any other field. Each workflow\'s accountable_owner is its owner wherever an owner is named for it, every owner is one name from team_roles exactly, and Cost assumptions setup_cost and recurring_cost are its cost_fields word for word (code writes them again after you). Write dates only as approved_plan.calendar gives them (a week by its Monday). Every sign-off, decision, review or count by a week that you name is one of the workflow\'s milestones, written with its own count, unit, owner and by text exactly; never a date, deadline or count that is not a milestone (code appends each milestone to its week in First five weeks). Code inserts the fixed emergency, text-consent and tax lines and the hours labels after you write: never write your own emergency instructions, opt-out line or tax advice; a reply that carries the emergency line (a workflow with emergency_risk) offers no appointment time or slot, booking link, call-back or voicemail, so booking goes in a separate non-emergency reply; and never write internal lines (CHECK:, Facts used, bare evidence tags in brackets).';

// ---- what a buyer sees, field by field ----
// Fields that hold sample data the buyer pastes or reads as an example (invoice numbers, phone numbers, sample totals):
// their numbers are not claims about the plan, so the number check reads only the other fields.
const SAMPLE_FIELDS=new Set(['prompt','example_input','expected_output','deliverable','input_boundary','output_format','steps','exercise']);
const OPEN_FIELDS=new Set(['unknowns_or_assumptions','unknowns','verification']);
const SKIP_FIELDS=new Set(['workflow_id','fact_key','fact_quote','kind','window','week']);
function* fields(sections){for(const [section,rows] of Object.entries(sections||{}))for(const r of arr(rows))if(r&&typeof r==='object')for(const [k,v] of Object.entries(r))if(typeof v==='string'&&!SKIP_FIELDS.has(k))yield {section,row:r,field:k,text:v};}

// Every number the plan, the computations, the buyer's answers and the evidence state, with the month/year forms a
// sentence may use (USD a month x 12 = a year; hours a week x 52 = a year, x 52/12 = a month).
function knownNumbers({plan,computed,answers,evidence}){
 const out=new Set(),add=v=>{const n=Number(v);if(Number.isFinite(n))out.add(round(n,4));};
 const scan=s=>{for(const m of String(s).matchAll(/\d[\d,]*(?:\.\d+)?/g))add(m[0].replaceAll(',',''));};
 scan(JSON.stringify(plan));scan(JSON.stringify(computed));
 for(const v of Object.values(answers||{}))scan(typeof v==='string'||typeof v==='number'?v:JSON.stringify(v??''));
 for(const e of arr(evidence))scan(JSON.stringify(e));
 const t=computed?.totals||{},yearly=[t.recurring_usd_month,t.capacity_usd_month,t.cash_usd_month],weekly=[t.net_hours_week];
 for(const w of arr(computed?.workflows)){yearly.push(w.recurring_usd_month);weekly.push(w.net_hours_week,w.baseline_hours_week,w.removed_hours_week,w.added_hours_week);for(const x of arr(w.tools))yearly.push(x.usd_month);}
 // Replay of champion on 48fdca4: "plus 0.75 hours of approvals" is the sum of the plan's own approval hours. The sums a
 // sentence may state of the plan's setup hours: per workflow its build hours, its approval hours, and per role and per
 // build week.
 for(const w of arr(plan?.workflows)){const by=new Map(),put=(k,h)=>by.set(k,(by.get(k)||0)+num(h));
  for(const b of arr(w.build_hours)){put('build',b.hours);put('role '+norm(b.role),b.hours);if(b.week!=null)put('week '+b.week,b.hours);}
  for(const a of arr(w.approvals)){put('approvals',a.hours);put('role '+norm(a.approver_role),a.hours);}
  for(const v of by.values())add(round(v,2));}
 for(const v of yearly)if(Number.isFinite(v))add(v*12);
 for(const v of weekly)if(Number.isFinite(v)){add(v*52);add(v*52/12);add(v*60);}
 for(const n of [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,24,30,45,60,90,100,365])add(n);
 return out;
}
const MONEY=/(?:USD\s?|\$)\s?(\d[\d,]*(?:\.\d+)?)\s*([kKmM]\b)?/g;
const UNIT=/(?<![\w.$])(\d[\d,]*(?:\.\d+)?)\s*(%|percent\b|hours?\b|hrs?\b|minutes?\b|mins?\b)/g;
function matches(shown,known,approx){
 const s=String(shown).replaceAll(',',''),x=Number(s),dec=(s.split('.')[1]||'').length,tol=Math.max(0.5*10**-dec,0.005*Math.abs(x));
 for(const k of known)if(Math.abs(x-k)<=(approx?Math.max(tol,0.1*Math.abs(k)):tol)+1e-9)return true;
 return false;
}
export function numberFindings(sections,ctx){
 const known=knownNumbers(ctx),out=[];
 for(const {section,row,field,text} of fields(sections)){if(SAMPLE_FIELDS.has(field))continue;
  const seen=new Set();
  const check=(m,value)=>{const before=text.slice(Math.max(0,m.index-12),m.index),approx=/(?:about|roughly|around|~|up to|nearly|almost)\s*$/i.test(before);
   if(!matches(value,known,approx)&&!seen.has(m[0])){seen.add(m[0]);out.push({section,issue:`${row.workflow_id?row.workflow_id+' ':''}${field} states "${m[0].trim()}", which the approved plan and its computed numbers do not: use the plan's own figure or remove it.`});}};
  // An ai_leader or technology cost_per_run shows its arithmetic: an amount right after "= " is that sum's result, which
  // arithmeticFindings checks (replay of technology on 8d9dac2: shown results were read as figures the plan lacks).
  const shownResult=m=>section===SITUATION&&row.kind==='cost_per_run'&&/=\s*$/.test(text.slice(Math.max(0,m.index-3),m.index));
  for(const m of text.matchAll(MONEY)){if(shownResult(m))continue;const k=/[kK]/.test(m[2]||'')?1000:/[mM]/.test(m[2]||'')?1e6:1,v=Number(m[1].replaceAll(',',''))*k;check(m,k===1?m[1]:String(v));}
  for(const m of text.matchAll(UNIT))check(m,m[1]);
 }
 return out;
}
// Catalog names that are also ordinary words ("make the first call", "slack in the week") name the product only when
// written as a name mid-sentence ("a Make scenario", "post it in Slack"), never at a sentence start or in lower case.
const ORDINARY=new Set(['make','circle','linear','slack','cursor','intercom']);
const esc=v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const named_=(p,text)=>!ORDINARY.has(norm(p))||new RegExp('(?<=[A-Za-z0-9,;)]\\s+)'+esc(p)+'\\b').test(text);
// A catalog product named in the prose that the approved plan, the buyer's answers, the evidence and the other vendor
// material the writer is given (named: unverified candidates and live tool notes, which may be named for evaluation)
// never name.
export function productFindings(sections,{plan,answers,evidence,named=[]}){
 const allowed=norm([JSON.stringify(arr(plan?.workflows).map(w=>arr(w.tools).map(t=>t.product+' '+str(t.plan)))),...Object.values(answers||{}).filter(v=>typeof v==='string'),...arr(evidence).map(e=>str(e.product)),JSON.stringify(named??[])].join(' '));
 const names=[...new Set(VENDOR_PRICES.map(e=>e.product))].filter(p=>p.length>=4);
 const out=[];
 // A field that states what is still unknown or how to verify it may name a product to check ("unknown whether they use
 // Google Workspace"): that is no recommendation, so only the other fields are read.
 // Replay of champion on 48fdca4 (11 Dec 2026): Current technology gap says what the buyer does not have ("whether your
 // tenant offers Microsoft 365 Copilot Chat is for IT to confirm; until then ChatGPT Plus does the AI work"): naming a
 // missing product there is the gap itself, no recommendation, so it is not read either.
 for(const {section,row,field,text} of fields(sections)){if(OPEN_FIELDS.has(field)||(section==='Current technology'&&field==='gap'))continue;const t=' '+norm(text)+' ';
  for(const p of names){const k=norm(p);if(!(t.includes(' '+k+' ')&&named_(p,text))||(' '+allowed+' ').includes(' '+k+' '))continue;out.push({section,issue:`${row.workflow_id?row.workflow_id+' ':''}${field} names ${p}, which is not a tool in the approved plan: use only the plan's tools.`});}}
 return out;
}
// Owner fields name a role the approved plan gives work to (a step owner, approver, builder, person or "you").
export function ownerFindings(sections,{plan}){
 const roles=new Set(['you','your team']);
 for(const p of arr(plan?.people))roles.add(norm(p.role));
 for(const w of arr(plan?.workflows)){for(const s of arr(w.steps))roles.add(norm(s.owner_role));for(const a of arr(w.approvals))roles.add(norm(a.approver_role));for(const r of [...arr(w.minutes_added_by_role),...arr(w.build_hours)])roles.add(norm(r.role));}
 roles.delete('');const out=[];
 for(const {section,row,field,text} of fields(sections)){if(!['owner','supervisor'].includes(field)||!text.trim())continue;/* an empty owner is admission's own named refusal */const t=' '+norm(text)+' ';
  if(![...roles].some(r=>t.includes(' '+r+' ')))out.push({section,issue:`${row.workflow_id?row.workflow_id+' ':''}${field} "${text.slice(0,80)}" is not a role the approved plan gives work to (${[...roles].slice(0,8).join(', ')}): use the plan's owner.`});}
 return out;
}
// Lines a buyer must never see.
const INTERNAL=[/(?:^|[.;]\s*)CHECK:/,/\bFacts used\b/i,/[([]\s*E\d{1,2}(?:\s*,\s*E\d{1,2})*\s*[)\]]/];
export function internalFindings(sections){
 const out=[];for(const {section,row,field,text} of fields(sections))if(INTERNAL.some(r=>r.test(text)))out.push({section,issue:`${row.workflow_id?row.workflow_id+' ':''}${field} carries an internal line (CHECK:, Facts used or a bracketed evidence tag) a buyer must never see.`});
 return out;
}
// The fixed text code inserts (finishProse) is present where the plan calls for it.
export function fixedTextFindings(sections,{plan}){
 const out=[],byId=new Map(arr(plan?.workflows).map(w=>[w.id,w]));
 for(const r of arr(sections?.[FINISHED])){const w=byId.get(r?.workflow_id);if(!w)continue;const all=[r.deliverable,r.expected_output].map(str);
  if(w.emergency_risk===true&&w.customer_facing===true&&!all.every(t=>t.startsWith(EMERGENCY_LINE)))out.push({section:FINISHED,issue:`${w.id} answers customers where a gas, carbon monoxide, no-heat or water-near-electrics emergency is possible, but its reply does not open with the fixed emergency line.`});
  if(w.texts_customers===true&&!all.every(t=>t.includes(TEXT_CONSENT_LINE)))out.push({section:FINISHED,issue:`${w.id} texts customers but its text does not carry the fixed opt-out line.`});
  if(w.tax_flag===true&&!all.some(t=>t.includes(TAX_LINE)))out.push({section:FINISHED,issue:`${w.id} touches tax treatment but does not carry the fixed tax line.`});}
 return out;
}

// The reply that opens with the emergency line is a safety reply only (coordinator's call, 11 Dec 2026, from the HVAC
// owner's saved night reply on b4cdbc9: "URGENT CALL ... a technician out Tue 5 Jan 8:00-10:00 ... call us at [main
// number]"): someone who smells gas is told to leave and call 911, never offered a booking slot, an appointment time, a
// booking link or a call-back or voicemail, which would invite them to wait. Read on the reply with the fixed line removed.
const EMERGENCY_OFFERS=[
 ['an appointment time',/\b\d{1,2}(?::\d{2})?\s*(?:[-–]|to)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b|\b\d{1,2}(?::\d{2})?\s?(?:am|pm|a\.m\.|p\.m\.)|\b\d{1,2}:\d{2}\b/i],
 ['a booking slot',/\b(?:slots?|appointments?|book(?:ed|ing)?|schedul\w*|reschedul\w*|reserve|option [12]|technician out|confirm (?:your|the) visit)\b/i],
 ['a booking link',/https?:\/\/|\bwww\.|\blink\b|calendly/i],
 ['a call-back or voicemail',/voice ?mail|call(?:s|ing)? (?:you|them) back|call-?backs?\b|leave a message|call us (?:at|on)|\[(?:main|phone|office|our) (?:phone )?number\]|\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/i],
];
export function emergencyReplyFindings(sections,{plan}){
 const out=[],byId=new Map(arr(plan?.workflows).map(w=>[w.id,w]));
 for(const r of arr(sections?.[FINISHED])){const w=byId.get(r?.workflow_id);if(!(w?.emergency_risk===true&&w?.customer_facing===true))continue;
  for(const k of ['deliverable','expected_output']){const t=str(r[k]);if(!t.includes(EMERGENCY_LINE))continue;const rest=t.replace(EMERGENCY_LINE,' ');
   const offers=EMERGENCY_OFFERS.filter(([,re])=>re.test(rest)).map(([what])=>what);
   if(offers.length)out.push({section:FINISHED,issue:`${w.id} ${k} opens with the emergency line but also offers ${offers.join(', ')}: a reply that carries the emergency line is safety only, with no appointment time or slot, booking link, call-back or voicemail offer; put booking in a separate non-emergency reply.`});}}
 return out;
}

// Money is written only by code, in Cost assumptions setup_cost and recurring_cost (costFields above). Replay of division
// on 8d9dac2 (11 Dec 2026): a Cost assumptions verification carried the setup figure and admission's financial guard
// refused the run with no rewrite left. The same guard (assessment-qa.mjs financialClaim) is read here first, so the
// writer's one rewrite removes it.
const MONEY_FREE=new Set(['fact_key','fact_quote','workflow_id','window','setup_cost','recurring_cost']);
export function moneyFindings(sections,{answers={}}={}){
 const thresholds=intakeThresholds(answers),out=[];
 for(const [section,rows] of Object.entries(sections||{}))for(const r of arr(rows))if(r&&typeof r==='object')for(const [k,v] of Object.entries(r))
  if(typeof v==='string'&&!MONEY_FREE.has(k)&&financialClaim(section,k,r,v,thresholds))out.push({section,issue:`${r.workflow_id?r.workflow_id+' ':''}${k} states a money amount or money claim: only Cost assumptions setup_cost and recurring_cost carry money (code writes them); say it without the amount or remove it.`});
 return out;
}
// Every code check of the prose against the approved plan, grouped one finding per section (the review contract holds
// at most 12 findings), its first issues in full and a count of the rest.
export function proseFindings(sections={},{plan,computed,answers={},evidence=[],named=[],today}={}){
 if(!plan||!computed)return [];
 const ctx={plan,computed,answers,evidence,named};
 const all=[...numberFindings(sections,ctx),...productFindings(sections,ctx),...ownerFindings(sections,ctx),...moneyFindings(sections,ctx),...internalFindings(sections),...fixedTextFindings(sections,ctx),...emergencyReplyFindings(sections,ctx),...dateFindings(sections,today),...planDateFindings(sections,{today,answers,sample:SAMPLE_FIELDS}),...countFindings(sections,ctx),...evidenceIdFindings(sections,evidence),...arithmeticFindings(sections)],by=new Map();
 for(const f of all){const was=by.get(f.section)||[];if(!was.includes(f.issue))by.set(f.section,[...was,f.issue]);}
 return [...by].map(([section,issues])=>({section,issue:'Approved plan (code check): '+issues.slice(0,3).join(' ')+(issues.length>3?` And ${issues.length-3} more like these in this section.`:'')}));
}

// ---- code writes what the model must not ----
const fits=(heading,key,v)=>v.length<=fieldMax(heading,key);
const lead=(heading,key,v,line)=>{const t=str(v);if(t.startsWith(line))return t;const out=line+' '+t;return fits(heading,key,out)?out:t;};
const tail=(heading,key,v,line)=>{const t=str(v);if(t.includes(line))return t;const out=(t+(/[.!?]$/.test(t)?' ':'. ')+line).trim();return fits(heading,key,out)?out:t;};
const strip=v=>str(v).replace(/(?:^|(?<=[.;!?])\s+)CHECK:[^.;!?]*[.;!?]?/g,'').replace(/(?:^|(?<=[.;!?])\s+)Facts used\b[^.;!?]*[.;!?]?/gi,'').replace(/\s*[([]\s*E\d{1,2}(?:\s*,\s*E\d{1,2})*\s*[)\]]/g,'').replace(/\s{2,}/g,' ').trim();
const hoursText=h=>String(round(h,2));
export function finishProse(sections={},{plan,computed,answers=null}={}){
 const out=structuredClone(sections);if(!plan||!computed)return out;
 if(answers)stripMoney(out,answers);
 for(const rows of Object.values(out))for(const r of arr(rows))if(r&&typeof r==='object')for(const [k,v] of Object.entries(r))if(typeof v==='string'&&!SKIP_FIELDS.has(k)){const s=strip(v);if(s)r[k]=s;}
 const wf=arr(plan.workflows),byId=new Map(wf.map((w,i)=>[w.id,[w,computed.workflows[i]||{}]]));
 // The accountable owner and the cost fields are code's (accountableOwners, costFields above): the three owner fields
 // the cross-section check compares are written from the plan, every other owner field takes the plan role it names, and
 // Executive summary team_roles lists the plan's roles (owners first, then "you" when the prose names the buyer), so
 // every owner field the plan backs is exactly one team_roles name; any other owner stays a named refusal.
 const roles=planRoles(plan),owners=accountableOwners(plan),costs=costFields(plan,computed),SAME=new Set(['Prioritized opportunities','Build specifications','Acceptance and rollback']);
 const named=new Set(owners.values()),extra=[];
 if(Array.isArray(out[FIRST_WEEKS]))out[FIRST_WEEKS]=firstWeeks(out[FIRST_WEEKS],plan,owners);
 for(const [h,f] of OWNER_FIELDS)for(const r of arr(out[h])){if(!r||typeof r!=='object')continue;
  if(SAME.has(h)&&owners.has(r.workflow_id)){r[f]=owners.get(r.workflow_id);continue;}
  const role=namedRole(r[f],roles);if(role){r[f]=role;named.add(role);}else if(/^(?:you|your team)$/i.test(str(r[f]).trim()))extra.push(str(r[f]).trim());}
 const es=arr(out['Executive summary'])[0];
 if(es&&typeof es==='object'){const seen=new Set(),team=[];for(const r of [...named,...extra,...roles]){const k=r.toLowerCase();if(r.length<=60&&!seen.has(k)&&team.length<12){seen.add(k);team.push(r);}}if(team.length)es.team_roles=team.join('; ');}
 for(const r of arr(out['Cost assumptions'])){const c=costs.get(r?.workflow_id);if(c)Object.assign(r,c);}
 // Each plan milestone is written into its week by code, in its one by text (milestonesOf above), so every section that
 // names it can copy the same words and the number and date checks read them against the plan.
 const cal=computed.calendar;
 for(const r of arr(out[FIRST_WEEKS])){const k=Number(r?.week),due=wf.flatMap(w=>milestonesOf(w,cal)).filter(m=>m.week===k);
  if(due.length)r.actions=tail(FIRST_WEEKS,'actions',r.actions,'Milestones: '+due.map(m=>m.text).join('; ')+'.');}
 // Hours a week come from the computed plan: the net hours, or for a workflow measured in week 1 the estimate from its
 // estimated count (labelled). A workflow with neither above 0 keeps what was written, which the number check reads.
 for(const r of arr(out['Prioritized opportunities'])){const [w,c]=byId.get(r?.workflow_id)||[];if(!w)continue;
  const h=[c.net_hours_week,c.estimate_hours_week].find(v=>Number.isFinite(v)&&v>0);
  const personal=/\bpersonal\b/i.test(str(r.hours_week));if(h!=null)r.hours_week=hoursText(h)+(personal?' personal':'');
  if(estimated(w))r.baseline=lead('Prioritized opportunities','baseline',r.baseline,ESTIMATE_MINUTES+':');}
 for(const r of arr(out[FINISHED])){const [w]=byId.get(r?.workflow_id)||[];if(!w)continue;
  for(const k of ['deliverable','expected_output']){
   if(w.emergency_risk===true&&w.customer_facing===true)r[k]=lead(FINISHED,k,r[k],EMERGENCY_LINE);
   if(w.texts_customers===true)r[k]=tail(FINISHED,k,r[k],TEXT_CONSENT_LINE);}
  if(w.tax_flag===true)r.expected_output=tail(FINISHED,'expected_output',r.expected_output,TAX_LINE);}
 // A prompt is written once (decide first, 11 Dec 2026, from the champion replay on 48fdca4: the prompt library printed
 // the Finished work prompt in other words, with other columns): the first Personalized prompt library prompt of a
 // workflow with a Finished work record is that record's prompt, word for word, unless the library already carries it.
 for(const f of arr(out[FINISHED])){const p=str(f?.prompt).trim();if(!p||p.length>fieldMax(PROMPTS,'prompt'))continue;
  const lib=arr(out[PROMPTS]).filter(r=>r&&typeof r==='object'&&r.workflow_id===f.workflow_id);
  if(lib.length&&!lib.some(r=>str(r.prompt).trim()===p))lib[0].prompt=p;}
 return out;
}

// ---- mechanical faults code fixes with no model call (her ask 11 Dec 2026: "go with 30 calls") ----
// A money amount outside the two cost fields is refused by admission (assessment-qa financialClaim). Round 2 replay of
// division on d2dd05d: a Current technology gap carried a dollar figure and the draft was refused. Code drops each
// sentence the same guard refuses, before any check, so no call is spent on it; a field that would be left empty keeps
// its text and the guard still names it.
const sentences=v=>str(v).match(/[^.!?;]+(?:[.!?;]+|$)/g)||[];
export function stripMoney(sections={},answers={}){
 const thresholds=intakeThresholds(answers);
 for(const [h,rows] of Object.entries(sections||{}))for(const r of arr(rows))if(r&&typeof r==='object')for(const [k,v] of Object.entries(r)){
  if(typeof v!=='string'||MONEY_FREE.has(k)||!financialClaim(h,k,r,v,thresholds))continue;
  const kept=sentences(v).filter(x=>!financialClaim(h,k,r,x,thresholds)).join(' ').replace(/\s{2,}/g,' ').trim();
  if(kept&&!financialClaim(h,k,r,kept,thresholds))r[k]=kept;}
 return sections;
}
