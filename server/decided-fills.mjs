// Code fills (free run of 13 Dec 2026, v8: 0 of 11 passed). A fact the plan decided once is written into every section by
// code, never typed again by the model. One table, FILLS: each row names the section, the field, and the sentence code
// composes from the decisions.
//  - whole: the field IS the fact (an owner, hours_week, a seat's monthly cost); code writes the field.
//  - lead: the field holds the fact and the writer's judgement; code writes the first sentence, the writer the rest.
// applyFills runs on the shared part, on the merged document and after every repair; stripFills takes the code sentences
// out before a repair, so a repair is never asked to keep or retype them. Both are exact (the same decisions give the
// same sentence), so applying twice changes nothing. A missing decision holds the draft by name; code never guesses one.
// What a fill cannot settle (free prose that says otherwise) is still found: decidedFindings, and the review step.
import {need} from './funnel.mjs';
import {planDates,weekLabel,longDate,decidedHolidays,planBlackouts,checkDay,moveCheckDates,TOGETHER,workingDayBefore} from './plan-facts.mjs';
import {tokenPriceFor,openAutomaticTexts} from './decided-facts.mjs';
import {LEGAL_GATES} from './legal-gate.mjs';
import {FIRST_WEEKS,ROADMAP,QUICK_WINS,SITUATION,UNPLANNED,SUGGESTED,planHours} from './assessment-structure.mjs';
import {voiceFinding} from './assessment-qa.mjs';
import {designFor,kitNames,SHEET_DESIGN_RULE} from './sheet-designs.mjs';
import {CARD} from './card-parts.mjs';
import {billCheckLine} from './assessment-financial.mjs';

const str=v=>typeof v==='string'?v.trim():'';
const arr=v=>Array.isArray(v)?v:[];
const num=v=>typeof v==='number'?v:typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim())?Number(v):NaN;
export const round2=n=>Math.round((n+Number.EPSILON)*100)/100;
const hrs=n=>`${round2(n)} hour${round2(n)===1?'':'s'}`;
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1);
const none=t=>/^(?:none|no ai tool|n\/a)$/i.test(str(t));
const NAMED_MAX=5; // workflows named one by one in a sentence; a longer plan prints the total

// The setup hours of each workflow add up to the one setup code computed (decided_facts.setup.hours, the figure page 1
// prints): the decided hours are the shares, code makes them sum, in quarter hours, the first workflow taking the remainder.
export function shareSetup(workflows,total){
 const sum=workflows.reduce((a,w)=>a+(num(w.setup_hours)||0),0);
 if(!(total>0)||!(sum>0)||Math.abs(sum-total)<1e-9)return workflows;
 const parts=workflows.map(w=>Math.max(0.25,Math.round(num(w.setup_hours)/sum*total*4)/4));
 const rest=round2(total-parts.reduce((a,b)=>a+b,0)),big=parts.indexOf(Math.max(...parts));
 if(parts[big]+rest>0)parts[big]=round2(parts[big]+rest);
 return workflows.map((w,i)=>({...w,setup_hours:parts[i]}));
}

// The ranked rows with the name the shared part gave each workflow: the one name every code sentence prints.
export const namedPlan=(planned,sections)=>{const n=new Map(arr(sections?.['Workflow inventory']).map(r=>[r?.workflow_id,str(r?.name)]));return arr(planned).map(p=>({...p,name:n.get(p.workflow_id)||p.name}));};
// A check's date is a working day. Day 60 or day 90 inside a busy period moves to the first day after it, and both dates
// print (§C3); when that puts the two on one date they are said as one check.
const checkedOn=(c,n)=>{const x=checkDay(n,c.dates,c.blackouts),other=n===60?90:n===90?60:0,y=other?checkDay(other,c.dates,c.blackouts):null;
 const busy=x.moved?.name||y?.moved?.name;
 if(y&&y.t===x.t&&busy)return `${TOGETHER}${longDate(x.t)}, after ${busy}.`;
 return x.moved?.name?`Checked on ${longDate(x.t)}, moved from ${longDate(x.moved.from)} (day ${n}) because ${x.moved.name} runs through it.`:`Checked on ${longDate(x.t)}.`;};
// Everything the table reads, worked out once. null when the order carries no decided facts (a version 1 intake).
export function fillContext(decided){
 if(!decided)return null;
 const d=decided.decisions;
 need(d&&arr(d.workflows).length,502,'Decided facts missing: decisions');
 const planned=new Map(arr(decided.planned).map(p=>[p.workflow_id,p]));
 const sheets=kitNames(d.workflows);
 const ws=new Map(d.workflows.map(w=>{for(const k of ['owner','setup_hours','go_live_week','hours_now','hours_freed','client_text_tool'])need(w?.[k]!=null&&w[k]!=='',502,`Decided facts missing: ${w?.workflow_id||'workflow'} ${k}`);
  const p=planned.get(w.workflow_id)||{};return [w.workflow_id,{...w,sheet_name:sheets.get(w.workflow_id),name:str(p.name)||w.workflow_id,venture:str(p.venture),personal:p.lane==='personal',checker:str(p.checker),buyer_metric:str(p.metric),consumer_barred:['never','approved'].includes(decided.data?.customer_text)}];}));
 const dates=planDates(decided.today);need(dates,502,'Decided facts missing: plan dates');
 // Each holiday inside the plan with code's one sentence for it (decisions.holidays): printed in its week row and its 30/60/90 row.
 const holidays=decidedHolidays(decided.today,d);
 // Busy seasons (decisions.blackouts, plan-facts planBlackouts): code's one sentence in their week rows and 30/60/90 rows.
 const blackouts=planBlackouts(decided.today,d,new Map(arr(decided.planned).map(p=>[p.workflow_id,str(p.name)||p.workflow_id])));
 // A tool billed per token (AWS Bedrock) has no seats: a seat record for it is dropped, so its cost is the billed-by-use
 // line and never "None: … which you already pay for" (free run 19 Dec 2026: Bedrock use shown as free).
 return {ws,dates,holidays,blackouts,rules:rulesLine(d),stated:statedRule(d),pool:d.hours_pool||null,seats:arr(d.seats).filter(x=>!tokenPriceFor({client_text_tool:x?.tool},decided.token_prices)),token_prices:arr(decided.token_prices),setup:round2(d.workflows.reduce((a,w)=>a+num(w.setup_hours),0)),planned_finished:d.workflows.slice(0,3).map(w=>w.workflow_id)};
}

// A household plan has no customers: the same rule in its own words (trial of 14 Dec 2026).
// v8 D-N5: the kinds of information each AI tool receives, as decided (decisions tool_data), in one sentence per tool.
const kindsLine=w=>arr(w.tool_data).filter(x=>str(x?.tool)).map(x=>{const k=arr(x.classes).map(c=>str(c).toLowerCase()).filter(Boolean);
 return k.length?` ${str(x.tool)} receives only these kinds of information, and only where a task needs one, as your data rules allow: ${list(k)}.`:` ${str(x.tool)} receives none of the kinds of information your data rules list.`;}).join('');
const personalLine=w=>{const tools=[...new Set([w.client_text_tool,...arr(w.other_ai_tools)].map(str).filter(t=>t&&!none(t)))];return tools.length?`${list(tools)} ${tools.length>1?'get':'gets'} only text you have cleaned first, and never anything on your keep-out list.${kindsLine(w)}`:'Nothing from this work goes into any AI tool.';};
const toolLine=w=>w.rows&&w.rows.by!=='ai'?`${notAllowed(str(w.rows.what))} ${aiLine(w)}`:aiLine(w);
const aiLine=w=>{if(w.personal)return personalLine(w);const other=arr(w.other_ai_tools).map(str).filter(t=>t&&!none(t)),client=none(w.client_text_tool)?null:str(w.client_text_tool);
 return (client?`Customer text goes into ${client} and no other AI tool.`:'No customer text goes into any AI tool.')+(other.length?` ${list(other)} ${other.length>1?'work':'works'} on non-customer text only.`:'')+(w.consumer_barred?' A personal (consumer) AI plan gets none of it.':'')+kindsLine(w);};
const sumOf=(c,personal,key)=>round2([...c.ws.values()].filter(w=>w.personal===personal).reduce((a,w)=>a+num(w[key]),0));
const poolWords=(c,personal)=>{const p=personal?c.pool?.personal:c.pool?.business;return p>0?`the ${hrs(p)} a week you entered`:null;};
// Class C, 15 Dec 2026: code's own outcome sentences state the hours as an aim measured against the decided before-count,
// never as a result, so no writer or editor can turn them into a promise (OUTCOME_RULE judges the writers' own words).
const measured=w=>{const bw=num(w.baseline_week);return Number.isInteger(bw)&&bw>0?`, measured against the before-count taken in week ${bw}`:'';};
// v8 D-N2: the plan's two named rules, defined once by code under the names every section uses (NAMES RULE).
// C1 and C6 (panel wkys-safe-to-paste): the data rule sentence is code's, from each workflow's decided rows.
const notAllowed=what=>`Do not paste ${what} into an AI, even with the names out. This workflow uses the sheet instead.`;
// Free run 27 Dec 2026: the short Paste rule listed the claim and ticket numbers that the same workflow's data line said
// never enter an AI. One source now, each workflow's decided rows (columns: what is pasted; never: what stays out),
// rendered into the Paste rule and into the workflow's own data line, so no two files can say different things.
const pasted=r=>arr(r.columns).map(str).filter(Boolean),staysOut=r=>arr(r.never).map(str).filter(Boolean);
const NEVER_ANY='card, bank, tax or ID numbers, passwords, health details';
const sheetRows=d=>arr(d?.workflows).filter(w=>w?.rows);
const rowRule=(rows,namesStay)=>{
 const ai=rows.filter(w=>w.rows.by==='ai').map(w=>{const no=staysOut(w.rows);
  return `From ${str(w.rows.what)}, paste only ${pasted(w.rows).join(', ')} into ${str(w.client_text_tool)}${namesStay?'; names may stay':''}.${no.length?` Never paste ${list(no)} from them.`:''}`;});
 return [...new Set([...ai,...(ai.length?[`Never paste ${NEVER_ANY}, or anything a client contract keeps out.`]:[]),
  ...rows.filter(w=>w.rows.by!=='ai').map(w=>notAllowed(str(w.rows.what)))])].join(' ');};
// The plan's own paste rule (the buyer's answers as the writer decided them) is never replaced by a looser one (review of
// #412, 28 Dec 2026: "Never paste investor names or deal terms" became "names may stay"). It stays on the record as
// stated_redaction_rule, printed word for word beside the sheet's column rule, and code then claims no permission of its own.
const statedRule=d=>{const t=str(d?.stated_redaction_rule??d?.redaction_rule);return t&&!none(t)&&t!==rowRule(sheetRows(d),true)?t:null;};
const pasteRule=d=>{const rows=sheetRows(d);if(!rows.length)return d?.redaction_rule;
 const stated=statedRule(d);return stated?`${bare(stated)}. ${rowRule(rows,false)} Where these differ, the stricter rule applies.`:rowRule(rows,true);};
// Only rows that list what stays out replace the writer's line: an older decision keeps the words it was delivered with.
const dataLine=(w,stated)=>{const r=w?.rows;if(!r||!Array.isArray(r.never))return null;const no=staysOut(r);
 if(r.by!=='ai')return `Never pasted into any AI: ${str(r.what)}. This workflow uses the sheet instead.`;
 return `From ${str(r.what)}, only ${pasted(r).join(', ')} go into ${str(w.client_text_tool)}${stated?'':'; names may stay'}. Never pasted into any AI: ${[...no,NEVER_ANY].join(', ')}.${stated?` The plan's own rule also applies: ${bare(stated)}.`:''}`;};
const rulesLine=d=>{const t=[['Paste rule',pasteRule(d)],['Folder access rule',d?.folder_access_rule]].filter(([,v])=>str(v)&&!none(v)).map(([k,v])=>`${k}: ${bare(v)}.`).join(' ');return t||null;};
// v8 D-N1: a sheet's five edge-row rules, decided once, as the first sentence of its build steps.
const bare=t=>str(t).replace(/[.;\s]+$/,'');
const sheetLine=sh=>`Sheet rules: in ${bare(sh.file)}, a row with no date: ${bare(sh.no_date)}; a blank count: ${bare(sh.no_count)}; recurring items: ${bare(sh.recurring)}; delivered or closed rows: ${bare(sh.closed)}; empty rows: ${bare(sh.empty_rows)}.`;
// Buyer read, 27 Dec 2026: a workflow whose sheet code built gets ONE build, the file of code. Code removes nothing the
// writer wrote: what looks like a second build is a finding the writer repairs in context (sheet-designs designFindings).
function hoursLine(c,w){
 const pool=poolWords(c,w.personal),now=hrs(num(w.hours_now)),freed=round2(num(w.hours_freed));
 return pool?`Hours: this work takes ${now} of ${pool}; the plan aims to free ${freed} of them${measured(w)}.`:`Hours: this work takes about ${now} a week, a planning figure the week 1 log replaces; the plan aims to free ${freed} of them${measured(w)}.`;
}
function totalLine(c){
 const named=ws=>ws.length>1&&ws.length<=NAMED_MAX?': '+ws.map(w=>`${w.name} ${round2(num(w.hours_freed))}`).join(', '):'';
 const one=personal=>{const ws=[...c.ws.values()].filter(w=>w.personal===personal);if(!ws.length)return null;
  // D-N3 (v8): hours of different ventures are never added together, and one buyer pool never stands for two ventures:
  // a lane that spans ventures gets one line per venture, each its own sum, with no grand total.
  const vs=[...new Set(ws.map(w=>w.venture))];
  if(!personal&&vs.length>1&&vs.every(Boolean))return vs.map(v=>{const vw=ws.filter(w=>w.venture===v);
   return `For ${v} the plan aims to free ${hrs(round2(vw.reduce((a,w)=>a+num(w.hours_freed),0)))} a week, planning figures the week 1 log replaces`+named(vw)+'.';}).join(' ');
  const pool=poolWords(c,personal),total=sumOf(c,personal,'hours_freed'),of=pool?` of ${pool}`:`, planning figures the week 1 log replaces`;
  return `${personal?'In your personal time the':'The'} plan aims to free ${hrs(total)} a week${of}`+named(ws)+'.';};
 const lines=[one(false),one(true)].filter(Boolean);
 return lines.length?[...lines,'Each workflow is measured against its own starting count.'].join(' '):'';
}
// One number per workflow (PE sample read, 27 Dec 2026: page 4 named one number to watch and page 20 another). The
// buyer's own number when they gave one, else the decided aim's; every place that names a number to watch prints it.
// A buyer's own number carries no decided place to read it, so none is claimed.
const trim=s=>str(s).replace(/[.\s]+$/,'');
const watchNumber=w=>{const own=trim(w.buyer_metric),metric=trim(w.aim?.metric),where=trim(w.aim?.where);
 const n=own||(metric&&where?`${metric}, read at ${where}`:'');return n?n[0].toUpperCase()+n.slice(1):null;};
const aimLine=(c,w)=>{const a=w.aim,k=num(a?.read_week),own=trim(w.buyer_metric);if(!str(a?.metric)||!str(a?.where)||!Number.isInteger(k)||k<1)return null;
 return `Aim: ${own||`${trim(a.metric)} at ${trim(a.where)}`}, read in week ${k} (${weekLabel(c.dates.start,k).replace(/^Week/,'the week')}). This is a target to measure, not a guarantee.`;};
const one=t=>bare(t).replace(/[;!?]|\.(?=\s)/g,',');
// "You" takes "give", and reads "you" mid-sentence: a solo buyer's plan printed "You gives" (free run, 27 Dec 2026).
const isYou=t=>/^you$/i.test(t);
const accessLine=(c,a)=>{const by=isYou(one(a.given_by))?'you give':`${one(a.given_by)} gives`,to=isYou(one(a.person))?'you':one(a.person);
 return `Access: by the end of week 1 (${weekLabel(c.dates.start,1).replace(/^Week/,'the week')}), ${by} ${to} ${one(a.role)} in ${one(a.tool)}; the step is done when ${to} can open it.`;};
const goLive=(c,k)=>weekLabel(c.dates.start,k).replace(/^Week/,'week');
// A counsel question the writer says must be answered before go-live is a step, not a note (buyer read, 27 Dec 2026:
// "Ask counsel whether ... before the first live send" sat on one Workbook page with no owner, date or stop, and in no
// other file). Code adds who owns it (the reader, "you": never the Approver label, which names who says yes to the
// work, so one word never carries two jobs), the date (the last working day before the go-live week) and the
// stop, and every file that carries the go-live prints this one sentence.
// What waits for the answer is the writer's own call, in the decided record (legal_waits): only 'ai_step' narrows the stop
// (the work goes on by hand). Anything else, or nothing, holds the whole workflow.
const gateScope=w=>w?.legal_waits==='ai_step'?'ai_step':'workflow';
const gateIn=text=>{const t=str(text);for(const [scope,{lead,stop}] of Object.entries(LEGAL_GATES)){const i=t.indexOf(lead),j=i<0?-1:t.indexOf(stop,i);if(j>=0)return {scope,text:t.slice(i,j+stop.length)};}return null;};
export const legalGateIn=text=>gateIn(text)?.text||'';
export const legalGateScope=text=>gateIn(text)?.scope||'';
const legalChecks=sections=>new Map(arr(sections?.['Workflow inventory']).filter(r=>str(r?.legal_check)).map(r=>[r.workflow_id,str(r.legal_check)]));
// The workflows whose printed stop holds this scope, with the question each waits on, read from the draft itself.
export const legalStops=(sections,scope)=>{const inv=new Map(arr(sections?.['Workflow inventory']).map(r=>[r.workflow_id,r]));
 const ids=new Set(Object.values(sections||{}).flatMap(arr).filter(r=>r?.workflow_id&&Object.values(r).some(v=>legalGateScope(v)===scope)).map(r=>r.workflow_id));
 return [...ids].map(id=>({workflow_id:id,name:str(inv.get(id)?.name),question:str(inv.get(id)?.legal_check)}));};
function legalGate(c,w){
 const asked=w&&c.legal?.get(w.workflow_id);if(!asked)return null;
 const due=Math.max(workingDayBefore(c.dates.week(num(w.go_live_week))),c.dates.start),{lead,stop}=LEGAL_GATES[gateScope(w)];
 return `${lead} (owner: you, due ${longDate(due)}): get counsel's written answer to this question. ${/[.?!]$/.test(asked)?asked:asked+'.'} ${stop}`;
}
// The buyer's own words for who checks the work, quoted; words our own voice check refuses are left to the writer.
const checkerLine=w=>w.checker&&!voiceFinding(w.checker,{solo:true,personal:true})&&!/[\d$]/.test(w.checker)?`You named who checks this work: "${w.checker.replace(/["\n]/g,' ').replace(/[.\s]+$/,'')}".`:null;

// Which Cost assumptions record carries each tool's seats: the first workflow in rank order that uses the tool and carries
// no other tool yet, so a seat is priced exactly once. A new purchase priced on request whose every workflow already carries
// a seat rides on the first one as a Quote needed tail (more: workflow_id -> those seats): 6b sim of 19 Dec 2026, the
// multi-venture plan bought a Coupler.io seat used only by W1 and a Workspace user used only by W3, both records already
// carried the venture's ChatGPT seats, so both purchases were dropped from every cost field, the checker held the draft
// four rounds running and no edit could fix a field code writes. A priced purchase in the same spot rides as a "Plus USD"
// tail, cited and counted (her ruling 19 Dec 2026: "we can have multiple priced tools"); it is never refused. uncarried
// stays only for a seat no workflow uses, which adds nothing to any cost.
export function seatCarriers(c){
 const seatOf=tool=>typeof tool==='object'?tool:c.seats.find(x=>str(x.tool).toLowerCase()===str(tool).toLowerCase());
 const uses=(w,tool)=>{const name=str(typeof tool==='object'?tool.tool:tool).toLowerCase();
  return [w.client_text_tool,...arr(w.other_ai_tools)].map(t=>str(t).toLowerCase()).includes(name)||arr(seatOf(tool)?.workflows).map(str).includes(str(w.workflow_id));};
 const at=new Map(),more=new Map(),uncarried=[];
 // New purchases first: a seat the buyer already pays for adds nothing, so it never takes the record a purchase needs. Then
 // the tool with the fewest workflows picks first, so a tool one workflow uses keeps that record and a widely used tool
 // takes another (a priced purchase is never pushed off every record by a tool that had somewhere else to go).
 const usersOf=s=>[...c.ws.values()].filter(w=>uses(w,s));
 const order=c.seats.filter(s=>num(s.count)>0).map(s=>[s,usersOf(s)]).sort(([a,x],[b,y])=>(a.already_paid===true)-(b.already_paid===true)||(b.paid_check===true)-(a.paid_check===true)||x.length-y.length);
 for(const [s,ws] of order){const w=ws.find(w=>!at.has(w.workflow_id));
  if(w){at.set(w.workflow_id,s);continue;}
  if(s.already_paid===true)continue; // adds nothing to any cost
  if(ws.length){const id=ws[0].workflow_id;more.set(id,[...(more.get(id)||[]),s]);continue;}
  uncarried.push(str(s.tool));}
 return {at,more,uncarried,uses};
}
const priced=s=>!!str(s.evidence_id)&&num(s.unit_usd_month)>0;
// A tool's own name can end in "seats" ("... added pilot seats"); the word is added once. The buyer's own seat ("You") reads
// mid-sentence here.
const holders=list=>str(list).split('; ').map(h=>h==='You'?'you':h).join('; ');
const plainSeat=s=>`${num(s.count)} ${str(s.tool).replace(/\s+seats?$/i,'')} seat${num(s.count)===1?'':'s'}${str(s.for)?' for '+holders(s.for):''}`;
const usd=n=>Number.isInteger(n)?n.toLocaleString('en-US'):n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
// The cost of one run, worked out by code: the dated per-token price times the plan's own run size, for the first three
// ranked workflows that run on that tool. A run size that is missing holds the draft (decisionsIssue, and need here).
const many=n=>n.toLocaleString('en-US');
const perRun=n=>n>=0.01?String(Math.round(n*1e4)/1e4):n.toPrecision(2).replace(/0+$/,'');
function costPerRun(c){
 const on=[...c.ws.values()].map(w=>({w,p:tokenPriceFor(w,c.token_prices)})).filter(x=>x.p).slice(0,3);if(!on.length)return null;
 const p=on[0].p,runs=on.filter(x=>x.p===p).map(({w})=>{const i=num(w.run_tokens?.input),o=num(w.run_tokens?.output);need(i>0&&o>0,502,`Decided facts missing: ${w.workflow_id} run_tokens`);
  return `${w.workflow_id}, ${w.name}: ${many(i)} input and ${many(o)} output tokens a run = USD ${perRun((i*p.input_usd+o*p.output_usd)/1e6)}`;});
 return `Price read on the ${p.product} pricing page on ${longDate(Date.parse(p.checked_at))}: ${p.model}, ${p.terms}, USD ${usd(p.input_usd)} per million input tokens and USD ${usd(p.output_usd)} per million output tokens. Cost of one run at planning sizes, until your own test calls give the real counts: ${runs.join('; ')}. Another model or region has its own price on that page.`;
}
function recurring(c,w){
 const {at,more}=seatCarriers(c),line=main(c,w,at.get(w.workflow_id));
 const extra=more.get(w.workflow_id)||[],tails=[...extra.filter(priced).map(s=>`Plus USD ${usd(round2(num(s.count)*num(s.unit_usd_month)))} a month: ${plainSeat(s)}, at USD ${usd(num(s.unit_usd_month))} per user per month, source ${str(s.evidence_id)}`),...extra.filter(s=>!priced(s)).map(s=>`Quote needed: ${plainSeat(s)} (priced on request)`)];
 return line&&tails.length?[line,...tails].join('; '):line;
}
function main(c,w,s){
 const {at,uses}=seatCarriers(c),byUse=tokenPriceFor(w,c.token_prices);
 // A tool billed per token has no monthly price to add up and no quote to ask for: it is named beside the total.
 if(!s&&byUse)return `Billed by use: ${byUse.product} use for ${w.name}, with the cost of one run worked out in For your situation`;
 if(!s){const shared=c.seats.find(x=>num(x.count)>0&&uses(w,x));if(!shared)return null;
  const home=[...at].find(([,x])=>x===shared);return home?`None: uses the plan's ${num(shared.count)} ${str(shared.tool)} seat${num(shared.count)===1?'':'s'}, counted once under ${c.ws.get(home[0]).name}`:null;}
 if(s.already_paid===true)return s.paid_check===true?billCheckLine(plainSeat(s),Number(s.count)):`None: uses ${plainSeat(s)}, which you already pay for`;
 if(priced(s))return `USD ${usd(round2(num(s.count)*num(s.unit_usd_month)))} a month: ${plainSeat(s)}, the whole plan's seats, at USD ${usd(num(s.unit_usd_month))} per user per month, source ${str(s.evidence_id)}`;
 return `Quote needed: ${plainSeat(s)} (priced on request)`;
}

// The table. compose(context, workflow or null, record) -> the sentence or value; null: nothing decided for this record.
const own=(_c,w)=>w&&str(w.owner);
// Design 4.1: a workflow's deadline is printed from the record, on its card (the tracker's Refresh column reads the card)
// and in the week it goes live. Unknown prints nothing: "on demand" is also what code records when the writer gave none.
const deadlineOf=w=>{const t=str(w?.cutoff).replace(/[.;\s]+$/,'');return /^on demand$/i.test(t)?'':t;};
// "On demand as tickets arrive" is when the work runs, not a date it is due: the card says "Runs on demand ..." with
// every word of the record kept, and the week names no deadline for it.
const onDemand=w=>/^on demand\b/i.test(deadlineOf(w)),timing=w=>onDemand(w)?`Runs on demand${deadlineOf(w).slice(9)}.`:deadlineOf(w)?`Deadline: ${deadlineOf(w)}.`:null;
export const FILLS=Object.freeze([
 {section:'Workflow inventory',field:'name',mode:'whole',compose:(_c,w)=>w&&w.name},
 {section:'Prioritized opportunities',field:'owner',mode:'whole',compose:own},
 {section:CARD,field:'one_number',mode:'whole',compose:(_c,w)=>w&&watchNumber(w)},
 {section:CARD,field:'rhythm',mode:'lead',compose:(_c,w)=>timing(w)},
 {section:'Build specifications',field:'owner',mode:'whole',compose:own},
 {section:'Acceptance and rollback',field:'owner',mode:'whole',compose:own},
 {section:ROADMAP,field:'owner',mode:'whole',compose:own},
 {section:'Prioritized opportunities',field:'hours_week',mode:'whole',compose:(_c,w)=>w&&String(round2(num(w.hours_freed)))+(w.personal?' personal':'')},
 {section:'Prioritized opportunities',field:'baseline',mode:'lead',compose:(c,w)=>w&&hoursLine(c,w)},
 // v8 P1 (panel 16 Dec 2026): the aim is a measure, never a promise; one fixed sentence, written by code.
 {section:'Prioritized opportunities',field:'outcome',mode:'lead',compose:(c,w)=>w&&aimLine(c,w)},
 {section:'Executive summary',field:'outcome',mode:'lead',compose:c=>totalLine(c)},
 {section:'Prioritized opportunities',field:'effort',mode:'lead',compose:(c,w)=>w&&[`${hrs(num(w.setup_hours))} of setup in week 1; live in ${goLive(c,num(w.go_live_week))} (week ${num(w.go_live_week)}).`,legalGate(c,w)].filter(Boolean).join(' ')},
 {section:'Security and permissions',field:'tool_data_rules',mode:'lead',compose:(_c,w)=>w&&toolLine(w)},
 {section:'Architecture',field:'access_boundary',mode:'lead',compose:(_c,w)=>w&&toolLine(w)},
 {section:'AI workforce blueprint',field:'permissions',mode:'lead',compose:(_c,w)=>w&&toolLine(w)},
 {section:'Security and permissions',field:'human_review',mode:'lead',compose:(_c,w)=>w&&checkerLine(w)},
 {section:'Security and permissions',field:'data_classification',mode:'whole',when:'the workflow has rows',compose:(c,w)=>dataLine(w,c.stated)},
 {section:ROADMAP,field:'exit_gate',mode:'lead',compose:(c,_w,r)=>/^(?:30|60|90)$/.test(String(r.window))?checkedOn(c,Number(r.window)):null},
 {section:'Acceptance and rollback',field:'check_at_30_days',mode:'lead',compose:c=>checkedOn(c,30)},
 // v8 T2 (16 Dec 2026): the decided record holds no one-time purchase (183 of 183 run rows said None in the model's
 // own words), so code writes the one-time line from it: nothing bought, and the setup hours. No person is named: the record
 // decides no one setup person, and the workflow's owner is not always who sets it up (multi-venture, 16 Dec 2026).
 {section:'Cost assumptions',field:'setup_cost',mode:'whole',compose:(_c,w)=>w&&`None: nothing one-time is bought; setup is ${hrs(num(w.setup_hours))} inside the week 1 setup.`},
 {section:'Cost assumptions',field:'recurring_cost',mode:'whole',compose:(c,w)=>w&&recurring(c,w)},
 {section:SITUATION,field:'body',mode:'lead',only:'cost_per_run records when a per-token price is supplied: the price, its date and the worked cost of one run; write only how the real token counts get measured and what would change the cost, with no dollar figure',compose:(c,_w,r)=>r.kind==='cost_per_run'?costPerRun(c):null},
 {section:FIRST_WEEKS,field:'actions',mode:'lead',compose:(c,_w,r)=>{const k=num(r.week),ws=[...c.ws.values()],going=ws.filter(w=>num(w.go_live_week)===k),live=going.map(w=>w.name);
  const due=going.filter(w=>deadlineOf(w)&&!onDemand(w)).map(w=>`${w.name} deadline: ${deadlineOf(w)}.`);
  // The week's own hours can hold more than the setup (timing the old way, sending the approval): say both figures as one.
  const week=planHours(r.hours),more=week>c.setup?` of this week's ${round2(week)}`:'';
  const setup=k===1?`One setup, ${hrs(c.setup)}${more}${ws.length>1&&ws.length<=NAMED_MAX?': '+ws.map(w=>`${w.name} ${round2(num(w.setup_hours))}`).join(', '):''}.`:'';
  // v8 calendar record (16 Dec 2026): a holiday week's row carries code's one sentence for that holiday.
  const said=arr(c.holidays).filter(h=>h.week===k).map(h=>h.sentence);
  // A busy period's first printed week carries its sentence. Its later weeks say they are light only when the period holds
  // a go-live; a period that holds none (HVAC owner run 20 Dec 2026: "Light week: Peak heating season." printed on weeks
  // that each went live) says only that it continues.
  const busy=arr(c.blackouts).filter(b=>k>=b.from_week&&k<=b.to_week).map(b=>k===b.from_week?b.sentence:arr(b.holds).length||arr(b.waits).length?`Light week: ${b.name}.`:`${b.name} continues.`);
  const gated=ws.filter(w=>num(w.go_live_week)===k&&c.legal?.has(w.workflow_id)),held=scope=>gated.filter(w=>gateScope(w)===scope).map(w=>w.name),whole=held('workflow'),step=held('ai_step');
  return [setup,live.length?`Ready to run from this week: ${list(live)}.`:'',...due,whole.length?`${list(whole)}: live only with counsel\'s written answer in hand.`:'',
   step.length?`${list(step)}: the AI step waits for counsel\'s written answer; the rest goes live by hand as planned.`:'',...said,...busy].filter(Boolean).join(' ')||null;}},
 // ...and the 30/60/90 window that covers the holiday's day carries the same sentence once, in the first workflow's row
 // (HVAC, 16 Dec 2026: "which day do we run it MLK week?" had no answer in the 30/60/90 rows).
 {section:ROADMAP,field:'action',mode:'lead',compose:(c,_w,r)=>{if(r.workflow_id&&r.workflow_id!==[...c.ws.keys()][0])return null;const said=[...arr(c.holidays).filter(h=>String(h.window)===String(r.window)).map(h=>h.sentence),...arr(c.blackouts).filter(b=>b.windows.map(String).includes(String(r.window))).map(b=>b.sentence)];return said.length?said.join(' '):null;}},
 // Week 1 holds the whole setup: its hours are never below it.
 {section:FIRST_WEEKS,field:'hours',mode:'whole',compose:(c,_w,r)=>num(r.week)===1&&!(planHours(r.hours)>=c.setup)?String(c.setup):null},
 // One version of each template: a quick win names where the one finished text is, in words the buyer can find (no workflow code, heading or name nothing carries).
 // CAN-SPAM (v8 D-N4, panel legal 16 Dec 2026): code writes the send line for the workflow's marketing texts.
 {section:'Build specifications',field:'messages',mode:'lead',compose:(_c,w)=>{const m=arr(w?.messages).filter(x=>str(x?.kind)==='marketing').map(x=>`"${str(x.name)}"`);
  return m.length?`${m.join(', ')} ${m.length===1?'is a marketing email':'are marketing emails'}: send ${m.length===1?'it':'them'} only from an email tool that adds a working unsubscribe link and your business's postal address to every send, and stop sending to anyone who unsubscribes within 10 business days (US CAN-SPAM Act).`:null;}},
 // The access step (champion free run, 18 Dec 2026: five rounds of "steps never give X the Y role"): code writes one
 // sentence per decided access row, dated in week 1, so it is never left to the writer and the check below it always holds.
 {section:'Build specifications',field:'steps',mode:'lead',compose:(c,w)=>{if(!w)return null;const d=designFor(w.sheet,w.sheet_name,w),t=[legalGate(c,w),...arr(w.access).map(a=>accessLine(c,a)),w.sheet&&!d?sheetLine(w.sheet):'',d?.text||''].filter(Boolean).join(' ');return t||null;}},
 {section:'Executive summary',field:'constraints',mode:'lead',compose:c=>c.rules},
 {section:QUICK_WINS,field:'steps',mode:'lead',compose:(c,w)=>w&&c.planned_finished.includes(w.workflow_id)?`Open the finished text for ${w.name}: it is printed with that workflow in this Blueprint, and saved ready to paste in the workflows folder of your kit.`:null}
]);
const each=(sections,c,fn)=>{for(const f of FILLS)for(const r of arr(sections?.[f.section])){if(!r||typeof r!=='object')continue;
 const w=Object.hasOwn(r,'workflow_id')?c.ws.get(r.workflow_id)||null:null;fn(f,r,f.compose(c,w,r));}};
// The writer sometimes repeats code's lead sentence, whole or cut short (quick wins, 15 Dec 2026): a leading sentence that is code's sentence, or its start, is dropped.
const firstSentence=t=>{const m=/[.!?](?:\s|$)/.exec(t);return m?t.slice(0,m.index+1):t;};
// Or the same opening clause, up to code's colon, then the writer's own ending (individual free run, 18 Dec 2026: "Open the
// finished text for X: it is printed with that workflow …, as its Sunday checklist" printed twice in a row).
// Or a restatement of any one of code's sentences: the same first five words (solo free run, 18 Dec 2026: "Each workflow is
// measured against …" printed twice in the Executive summary, once by code and once by the writer).
const words5=t=>str(t).toLowerCase().split(/\s+/).slice(0,5).join(' ');
const sameStart=(k,sentence)=>{const w=words5(k);return w.split(" ").length===5&&str(sentence).split(/(?<=[.!?])\s+/).some(x=>words5(x)===w);};
const repeats=(s,sentence)=>{const k=s.replace(/[.!?\s]+$/,''),head=sentence.split(': ')[0];return k.length>=20&&(sameStart(k,sentence)||sentence.startsWith(k)||k.startsWith(sentence.replace(/[.!?\s]+$/,''))||head.length>=20&&head!==sentence&&k.startsWith(head+': '));};
// A labelled code sentence ("Aim: …", "Hours: …") owns its label: a writer's own sentence under that label is dropped too (v8 P1).
// "Checked on <date>" is code's too: a writer's own check date after it is dropped (solo free run, 16 Dec 2026: two dates per gate).
// A card's timing line has two forms, "Deadline: ..." and "Runs on demand ..."; each replaces the other.
const labelOf=s=>/^Runs on demand\b/.test(s)?'Deadline':/^Checked on /.test(s)||s.startsWith(TOGETHER)?'Checked on':/^([A-Z][A-Za-z ]{1,20}): /.exec(s)?.[1];
const without=(text,sentence)=>{let t=str(text);const label=labelOf(str(sentence));while(sentence&&t){const s=t.startsWith(sentence)?sentence:firstSentence(t);if(s!==sentence&&!repeats(s,sentence)&&!(label&&labelOf(s)===label))break;t=t.slice(s.length).trim();}return t;};
// A sentence code prints, typed again further down the writer's own text, is dropped wherever it sits: without() only takes
// the writer's opening sentences, so a second "Folder access rule" printed after one of the writer's own (free run, 27 Dec 2026).
const parts=t=>str(t).split(/(?<=[.!?])\s+/);
const unrepeated=(text,sentence)=>{const code=new Set(parts(sentence).filter(s=>s.length>=20)),all=parts(text),kept=all.filter(s=>!code.has(s));
 return kept.length===all.length?text:kept.join(' ');};
// Code-computable text (root fix 19 Dec 2026, her ruling "i dont want my entire blueprint held up by things like this"):
// the rank labels and the roadmap order follow from the workflow list alone, so code writes them; the model was asked to
// type them exactly and a draft was refused when it did not. Only a set that already matches is reordered: a missing or
// extra record is still the structure check's to name.
export function applyOrder(x){
 const inv=arr(x?.['Workflow inventory']);if(!inv.length)return x;
 const ids=inv.map(r=>str(r?.workflow_id)),n=ids.length,rest=arr(x[UNPLANNED]),total=n+rest.length;
 const pri=arr(x['Prioritized opportunities']);
 if(pri.length===n&&new Set(pri.map(r=>str(r?.workflow_id))).size===n&&pri.every(r=>ids.includes(str(r?.workflow_id)))){
  pri.sort((a,b)=>ids.indexOf(str(a.workflow_id))-ids.indexOf(str(b.workflow_id)));
  pri.forEach((r,i)=>{if(typeof r.priority!=='string')return;const want=`Rank ${i+1} of ${total}`;r.priority=/^Rank \d+ of \d+\b/.test(r.priority)?r.priority.replace(/^Rank \d+ of \d+/,want):want+(r.priority.trim()?'. '+r.priority.trim():'');});}
 rest.forEach((r,i)=>{if(r&&typeof r==='object')r.rank=`Rank ${n+i+1} of ${total}`;});
 arr(x[SUGGESTED]).forEach((r,i)=>{if(r&&typeof r==='object')r.rank=`Suggested from your answers, rank ${n+i+1}`;});
 const road=arr(x[ROADMAP]),key=r=>str(r?.window)+' '+str(r?.workflow_id),want=['30','60','90'].flatMap(w=>ids.map(id=>w+' '+id));
 if(road.length===want.length&&new Set(road.map(key)).size===want.length&&road.every(r=>want.includes(key(r))))road.sort((a,b)=>want.indexOf(key(a))-want.indexOf(key(b)));
 return x;
}
export function applyFills(sections,decided){
 applyOrder(sections);
 const c=fillContext(decided);if(!c)return sections; openAutomaticTexts(sections,decided.decisions);
 // 408 later item 7: one copy of the paste rule. With sheet rows, code writes the record's redaction_rule from them, so the
 // record, the founder's note and the printed page say the same words.
 if(sheetRows(decided.decisions).length&&c.stated)decided.decisions.stated_redaction_rule=c.stated;
 const rule=pasteRule(decided.decisions);if(str(rule))decided.decisions.redaction_rule=rule;
 c.legal=legalChecks(sections);
 moveCheckDates(sections,c.dates,c.blackouts);
 each(sections,c,(f,r,value)=>{if(!value)return;r[f.field]=f.mode==='whole'?value:[value,unrepeated(without(r[f.field],value),value)].filter(Boolean).join(' ');});
 return sections;
}
// legalFrom: the sections whose legal_check the printed gates carry, when the sections being stripped already hold a
// reworded question (an edit rewrote it): the old gate is matched and taken out by the question it was printed with.
export function stripFills(sections,decided,legalFrom=sections){
 const c=fillContext(decided);if(!c)return sections;
 c.legal=legalChecks(legalFrom);
 each(sections,c,(f,r,value)=>{if(value&&f.mode==='lead'&&r[f.field]!==undefined)r[f.field]=without(r[f.field],value);});
 return sections;
}
// What the writer is told: which fields code writes, so no reply restates or contradicts them.
export const FILL_RULE=SHEET_DESIGN_RULE+' CODE FILLS RULE: code writes these facts from decisions and places them itself; never state them in those fields, write only the judgement that follows. Whole fields code overwrites (return a short placeholder-free value; it is replaced): '+FILLS.filter(f=>f.mode==='whole'&&!f.when).map(f=>f.section+' '+f.field).join('; ')+'. Fields code overwrites only in the case named, and you write them otherwise: '+FILLS.filter(f=>f.when).map(f=>f.section+' '+f.field+' (when '+f.when+')').join('; ')+'. Fields whose first sentence code writes: '+FILLS.filter(f=>f.mode==='lead').map(f=>f.section+' '+f.field+(f.only?' ('+f.only+')':'')).join('; ')+' (setup hours and go-live week; the hours arithmetic; which AI tool gets customer text; who the buyer named as checker; the check date; the setup split and what goes live in a week; the pointer to the finished text; the send rule for marketing emails; the Aim sentence). In Security and permissions, Architecture and AI workforce blueprint never name an AI plan decisions does not use for that workflow, not even to forbid it: code states the ban. In a workflow\'s record never state the plan\'s total setup hours. Anywhere else, use the decided figure, tool, owner, seat count or date exactly, or leave it out. Code prints the one legal gate of a workflow: never write a second gate or stop of your own, and never say something different waits than decisions legal_waits says.';
