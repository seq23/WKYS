// Code fills (server/decided-fills.mjs): a decided fact is written by code in every section that prints it; a missing
// decision holds the draft by name; a contradiction in free prose is still found. Edges: 1 and 15 workflows, no hours
// pool, an individual, a combined buyer, a buyer who allows no customer text in any AI tool.
import assert from 'node:assert/strict';
import {FILLS,applyFills,stripFills,shareSetup,fillContext,legalGateIn} from '../server/decided-fills.mjs';
import {decisionsIssue,decidedFindings,cleanText,DECIDED_RULE} from '../server/decided-facts.mjs';
import {referenceFinding,voiceFinding} from '../server/assessment-qa.mjs';
import {growthContext} from '../server/growth-parts.mjs';
import {SITUATION,parseStructure} from '../server/assessment-structure.mjs';
import {consistencyIssues,allowedFigures} from '../server/blueprint-consistency.mjs';
import {costFieldIssue,renderFinancialModel,planCostFromRows} from '../server/assessment-financial.mjs';
import {tokenPrices} from '../server/vendor-prices.mjs';
import {planHolidays,decidedHolidays,planDates,checkDay,longDate,moveCheckDates,oneCheckRows,TOGETHER} from '../server/plan-facts.mjs';
import {sharedPrompt,writeBlueprint,writerFindings} from '../server/blueprint-writer.mjs';
import {validateAssessmentQuality} from '../server/assessment-qa.mjs';
import {repairSections} from '../server/assessment-review.mjs';
import {recordChangeNotes} from '../assets/held-findings.js';
import {multiAnswersFixture,structureFixtureV3,writerReply} from './assessment-structure-fixture.mjs';
import {intakeAnswers,priceListEvidence} from './free-run-v7.mjs';

const wf=(i,x={})=>({workflow_id:'W'+i,owner:'Owner',approver:'Owner',cutoff:'every Monday by 10:00',canonical_fields:['Client','Date'],canonical_files:['Weekly log'],setup_hours:2,go_live_week:3,baseline_week:2,baseline_how:'The owner times the week in the Weekly log.',hours_now:4,hours_freed:3,client_text_tool:'ChatGPT Business',other_ai_tools:[],output_unit:'one reply per email',aim:{metric:'share of items closed on time',where:'Weekly log, Status column',read_week:8},messages:[],access:[],sheet:null,...x,tool_data:x.tool_data??[x.client_text_tool??'ChatGPT Business',...(x.other_ai_tools??[])].filter(t=>!/^none$/i.test(t)).map(tool=>({tool,classes:[]}))});
const seat={tool:'ChatGPT Business',count:5,for:'the finance analysts',already_paid:false,evidence_id:'E1',unit_usd_month:20};
const make=(n,{w=()=>({}),lane=()=>'business',pool={business:4*n,personal:null},seats=[seat],data={customer_text:'approved'},checker}={})=>({today:'2026-12-13',data,planned:Array.from({length:n},(_,i)=>({workflow_id:'W'+(i+1),name:'Job '+(i+1),lane:lane(i+1),...(checker?{checker}:{})})),decisions:{c5_approver:'Owner',redaction_rule:'Remove card and bank numbers before pasting.',folder_access_rule:'The five seat holders, confirmed in week 1.',plan_rules:[{topic:'pass bar',rule:'A run passes when all 5 of 5 test rows match.'},{topic:'If a Google Workspace or Coupler.io quote is above what is left',rule:'Buy no seat and keep the step by hand until the next review.'}],workflows:Array.from({length:n},(_,i)=>wf(i+1,w(i+1))),seats:seats.map(s=>({...s})),hours_pool:{...pool,fact_quote:''}}});
const blank=n=>{const s={};for(const f of FILLS){s[f.section]??=f.section==='Executive summary'?[{}]:f.section==='First five weeks'?[1,2,3,4,5].map(k=>({week:String(k),hours:'1'})):f.section==='30/60/90 roadmap'?['30','60','90'].flatMap(window=>Array.from({length:n},(_,i)=>({workflow_id:'W'+(i+1),window}))):Array.from({length:n},(_,i)=>({workflow_id:'W'+(i+1)}));for(const r of s[f.section])r[f.field]??='Wrong 99.';}return s;};
const P='Prioritized opportunities',S='Security and permissions',C='Cost assumptions';

// The data rule sentence is code's, word for word (panel wkys-safe-to-paste C1 and C6).
{const d=make(2,{w:i=>({client_text_tool:'ChatGPT Business',rows:i===1?{what:'client requests',kind:'Customer records and contact details',columns:['Date','Amount','Note'],never:['Account number'],by:'ai'}:{what:'client ledgers',kind:'not listed',columns:['Date','Payee','Amount'],never:[],by:'sheet'}})});
 d.decisions.redaction_rule='Mask names first.';
 const s=applyFills(blank(2),d),text=JSON.stringify(s);
 const c1='From client requests, paste only Date, Amount, Note into ChatGPT Business. Never paste Account number from them. Never paste card, bank, tax or ID numbers, passwords, health details, or anything a client contract keeps out.';
 const c6='Do not paste client ledgers into an AI, even with the names out. This workflow uses the sheet instead.';
 const both=`Mask names first. ${c1} ${c6} Where these differ, the stricter rule applies.`;
 assert.ok(s['Executive summary'][0].constraints.startsWith(`Paste rule: ${both.slice(0,-1)}.`),s['Executive summary'][0].constraints);
 assert.ok(!text.includes('names may stay'),'beside the plan\'s own rule code gives no permission of its own');
 assert.equal(d.decisions.redaction_rule,both,'one copy: the record holds the printed paste rule');
 assert.equal(d.decisions.stated_redaction_rule,'Mask names first.','the original stays on the record');
 const rule=s[S].map(r=>r.tool_data_rules);
 assert.ok(!rule[0].includes('Do not paste'),'a workflow whose rows may go in carries no ban');
 assert.ok(rule[1].startsWith(c6),rule[1]);
 // One source: the workflow's own data line (governance/rules.md, the workflow file) says what the Paste rule says.
 assert.equal(s[S][0].data_classification,'From client requests, only Date, Amount, Note go into ChatGPT Business. Never pasted into any AI: Account number, card, bank, tax or ID numbers, passwords, health details. The plan\'s own rule also applies: Mask names first.');
 assert.equal(s[S][1].data_classification,'Never pasted into any AI: client ledgers. This workflow uses the sheet instead.');
 // An older decision (no never list) keeps the writer's own line.
 const old=structuredClone(d);for(const w of old.decisions.workflows)delete w.rows.never;
 const kept=blank(2);for(const r of kept[S])r.data_classification='The words this report was delivered with.';
 assert.deepEqual(applyFills(kept,old)[S].map(r=>r.data_classification),Array(2).fill('The words this report was delivered with.'));
}

// Work that runs when it is asked for has a timing, not a deadline (all-11 run of 28 Dec 2026: "Deadline: On demand as ...").
{const cut=t=>{const s=applyFills(blank(1),make(1,{w:()=>({cutoff:t})}));return [s['Workflow card'][0].rhythm||'',JSON.stringify(s['First five weeks'])];};
 let [card,weeks]=cut('On demand as tickets arrive, answered within 4 hours.');assert.ok(card.startsWith('Runs on demand as tickets arrive, answered within 4 hours.'),card);assert.doesNotMatch(card+weeks,/deadline: On demand/i);
 [card,weeks]=cut('every Friday by 15:00');assert.ok(card.startsWith('Deadline: every Friday by 15:00.'),card);assert.match(weeks,/deadline: every Friday by 15:00\./);
 for(const [was,now] of [['Deadline: On demand as tickets arrive. Check the inbox daily.','On demand as tickets arrive'],['Runs on demand as tickets arrive. Check the inbox daily.','every Friday by 15:00']]){const b=blank(1);b['Workflow card'][0].rhythm=was;const r=applyFills(b,make(1,{w:()=>({cutoff:now})}))['Workflow card'][0].rhythm;
  assert.equal(r,(now.startsWith('On')?'Runs on demand as tickets arrive.':'Deadline: every Friday by 15:00.')+' Check the inbox daily.','one timing line, never two');}
 [card]=cut('on demand');assert.doesNotMatch(card,/on demand/i,'the plain word still prints nothing');}

for(const n of [1,3,15]){const d=make(n),s=applyFills(blank(n),d),text=JSON.stringify(s);
 assert.ok(s[P].every(r=>r.owner==='Owner'&&r.hours_week==='3'),'owner and hours_week are the decided values');
 for(const h of ['Build specifications','Acceptance and rollback','30/60/90 roadmap'])assert.ok(s[h].every(r=>r.owner==='Owner'),h+' owner is code\'s');
 assert.match(s[P][0].effort,/^2 hours of setup in week 1; live in week of Mon 28 Dec \(week 3\)\. Wrong 99\.$/);
 assert.match(s[P][0].baseline,new RegExp(`takes 4 hours of the ${4*n} hours a week you entered; the plan aims to free 3 of them, measured against the before-count taken in week \\d`));
 assert.match(s['Executive summary'][0].outcome,new RegExp(`aims to free ${3*n} hours a week of the ${4*n} hours`),'the total is the sum, inside the pool');
 assert.equal(s['First five weeks'][0].hours,String(2*n),'week 1 holds the whole setup');
 assert.equal((text.match(/USD 100 a month/g)||[]).length,1,'the plan\'s seats are priced exactly once');
 // A week 1 that holds more than the setup says both figures, so the sentence and the row's hours agree.
 {const wide=blank(n);wide['First five weeks'][0].hours=String(2*n+1);const row=applyFills(wide,d)['First five weeks'][0];assert.equal(row.hours,String(2*n+1),'more hours than the setup stand');assert.ok(row.actions.startsWith(`One setup, ${2*n} hours of this week's ${2*n+1}`),row.actions);assert.doesNotMatch(s['First five weeks'][0].actions,/of this week/,'equal figures are said once');}
 assert.match(s[C][0].setup_cost,/^None: nothing one-time is bought; setup is \d+(\.\d+)? hours? inside the week 1 setup\.$/,'code writes the one-time line, naming no setup person the record does not decide');
 if(n>1)assert.match(s[C][1].recurring_cost,/^None: uses the plan's 5 ChatGPT Business seats, counted once under Job 1$/);
 assert.match(s['Three quick wins'][0].steps,/^Open the finished text for Job 1: it is printed with that workflow in this Blueprint, and saved ready to paste in the workflows folder of your kit\./,'one version of each template (no W1 code or heading pointer)');
 const once=JSON.stringify(s);assert.equal(JSON.stringify(applyFills(s,d)),once,'filling twice changes nothing');
 assert.equal(stripFills(s,d)[P][0].effort,'Wrong 99.','a repair never sees the code sentence');
 assert.equal(JSON.stringify(applyFills(s,d)),once,'and it is written again after it');}

// A missing decision holds the draft by name; an order with no decided facts (version 1) is left alone.
for(const k of ['owner','setup_hours','go_live_week','hours_now','hours_freed','client_text_tool']){const d=make(2);delete d.decisions.workflows[1][k];assert.throws(()=>applyFills(blank(2),d),new RegExp('Decided facts missing: W2 '+k));}
assert.throws(()=>applyFills(blank(1),{...make(1),decisions:null}),/Decided facts missing: decisions/);
{const s=blank(1),was=JSON.stringify(s);assert.equal(JSON.stringify(applyFills(s,null)),was);}

// No customer text allowed: code says so, and no tool is named as receiving it.
{const s=applyFills(blank(1),make(1,{data:{customer_text:'never'},w:()=>({client_text_tool:'none',other_ai_tools:['ChatGPT Business']})}));
 for(const [h,f] of [[S,'tool_data_rules'],['Architecture','access_boundary'],['AI workforce blueprint','permissions']])assert.match(s[h][0][f],/^No customer text goes into any AI tool\. ChatGPT Business works on non-customer text only\. A personal \(consumer\) AI plan gets none of it\./);}
// Free prose that contradicts a fill is still found.
{const d=make(1),s=applyFills(blank(1),d);assert.deepEqual(decidedFindings(s,d),[],'code\'s own sentences agree with the checks');
 s[S][0].tool_data_rules+=' Client rows go into ChatGPT Plus.';s[P][0].effort+=' About 8 setup hours.';
 const f=decidedFindings(s,d).map(x=>x.issue).join();assert.match(f,/ChatGPT Plus/);assert.match(f,/8 setup hours/);}
// Individual and combined buyers: personal hours stay apart, and no dollar figure is made from them.
// Busy seasons (v8 P2b, frozen v7 §C3): code prints one sentence in the period's first week row and in each 30/60/90 row it
// touches (first workflow's row only), "Light week" in its later weeks, and moves the day 60 check past it with both dates.
{const c=make(2);c.decisions.blackouts=[{name:'Tax season',quote:'15 Jan–15 Apr',from:'2027-01-04',to:'2027-02-26',holds:['W2'],moves:'new work is practice only'}];
 const s=applyFills(blank(2),c),fw=s['First five weeks'],rm=s['30/60/90 roadmap'];
 const line='Tax season, Monday 4 January 2027 to Friday 26 February 2027 (weeks 4–11): light weeks, practice only for Job 2; new work is practice only.';
 assert.ok(fw[3].actions.startsWith(line)||fw[3].actions.includes(line),'the first week of the period carries code\'s sentence: '+fw[3].actions);
 assert.match(fw[4].actions,/Light week: Tax season\./,'a later week says only that it is light');
 assert.ok(!/Tax season/.test(fw[2].actions||''),'a week before the period says nothing of it');
 for(const w of ['30','60','90']){const rows=rm.filter(r=>String(r.window)===w);
  assert.equal(rows.filter(r=>(r.action||'').includes(line)).length,1,`the ${w}-day window carries the sentence once`);}
 const gate=w=>rm.find(r=>String(r.window)===w).exit_gate;
 assert.match(gate('60'),/^Checked on Monday 1 March 2027, moved from Thursday 11 February 2027 \(day 60\) because Tax season runs through it\./,'day 60 inside the period moves past it and both dates print');
 assert.match(gate('90'),/^Checked on Monday 15 March 2027\./,'day 90 outside the period moves only off the weekend');
 assert.match(gate('30'),/^Checked on Tuesday 12 January 2027\./,'day 30 never moves');
 // A period that holds no go-live is not called light: its first week says go-lives stay on schedule, later weeks that it continues.
 {const c2=make(2);c2.decisions.blackouts=[{name:'Peak heating season',quote:'Dec–Feb',from:'2027-01-04',to:'2027-02-26',holds:[]}];
  const w2=applyFills(blank(2),c2)['First five weeks'];
  assert.match(w2[3].actions,/\(weeks 4–11\): no workflow is due to go live in it\./,'a period with no go-live inside says so, from the schedule; was: go-lives stay on schedule');
  assert.match(w2[4].actions,/Peak heating season continues\./,'its later weeks say it continues');
  assert.ok(!/Light week|no go-live/.test(JSON.stringify(w2)),'never called light when it holds no go-live');}
 // Team capacity (sim 20 Dec 2026, "no workflow goes live during the year-end close"): a workflow the team has no room
 // to start waits, and code writes the whole go-live statement from the schedule, with the writer's why clause.
 {const c3=make(2);c3.decisions.workflows[1].go_live_week=5;c3.decisions.blackouts=[{name:'Year-end close',quote:'Dec',from:'2026-12-21',to:'2027-01-10',holds:[],waits:['W2'],why:'the office is closing the year in QuickBooks'}];
  const w3=applyFills(blank(2),c3)['First five weeks'];
  assert.match(w3[1].actions,/\(weeks 2–4\): light weeks, Job 2 starts in week 5, when the team has room; Job 1 still goes live on schedule; the office is closing the year in QuickBooks\./,'waits and go-lives inside are both written by code: '+w3[1].actions);
  assert.match(w3[2].actions,/Light week: Year-end close\./,'a period with a wait is light in its later weeks');}
 {const c4=make(2);c4.decisions.blackouts=[{name:'Holiday rush',quote:'Dec',from:'2026-12-21',to:'2027-01-10',holds:[],why:'call volume doubles'}];
  const w4=applyFills(blank(2),c4)['First five weeks'];
  assert.match(w4[1].actions,/\(weeks 2–4\): Job 1 and Job 2 still go live on schedule; call volume doubles\./,'nothing kept out: code names what goes live inside');}
 const none=applyFills(blank(2),make(2));assert.ok(!JSON.stringify(none).includes('Light week'),'no busy period prints nothing');}
// Solo free run, 16 Dec 2026: a busy period that outlasts the plan moved the gate to the week after the plan, still inside
// the period, and the writer's own check date printed after code's. The gate moves to the Monday after the real last day,
// and a writer's "Checked on" sentence is dropped.
{const c=make(2);c.decisions.blackouts=[{name:'Tax season',quote:'15 Jan–15 Apr',from:'2027-01-04',to:'2027-04-15',holds:[],moves:'no new tuning'}];
 const b=blank(2);for(const r of b['30/60/90 roadmap'])r.exit_gate='Checked on Thursday 11 February 2027. The count sits below week 2.';
 const gate=w=>applyFills(b,c)['30/60/90 roadmap'].find(r=>String(r.window)===w).exit_gate;
 assert.match(gate('60'),/^Day 60 and day 90 together: Monday 19 April 2027, after Tax season\./,'day 60 moves past the real end of the period');
 assert.match(gate('90'),/^Day 60 and day 90 together: Monday 19 April 2027, after Tax season\./,'day 90 too, said as the same one check');
 assert.equal((gate('60').match(/Checked on|together:/g)||[]).length,1,'one check date per gate: '+gate('60'));
 assert.match(gate('60'),/The count sits below week 2\.$/,'the writer\'s judgement stays');}
console.log('busy seasons ok');

// Class A (HVAC, 15 Dec 2026): a holiday week's row carries the decided plan rule word for word, written by code, so
// the week plan, the rule and the checks agree; a week with no holiday gets none, and the rule passes the plan rule check.
{const c=make(2);c.decisions.holidays=planHolidays(c.today).map(h=>({id:h.id,moves:'the Monday review moves to Tuesday',live:'the daily work still runs'}));
 const hs=decidedHolidays(c.today,c.decisions),s=applyFills(blank(2),c),fw=s['First five weeks'],rm=s['30/60/90 roadmap'];assert.ok(hs.length>=2,'the fixture plan holds holidays');
 for(const h of hs){const inWeek=fw.filter(r=>r.actions?.includes(h.sentence)).map(r=>Number(r.week));assert.deepEqual(inWeek,h.week<=5?[h.week]:[],h.name+' is in its own week row only');
  const inRoad=rm.filter(r=>r.action?.includes(h.sentence)).map(r=>r.window+' '+r.workflow_id);assert.deepEqual(inRoad,[h.window+' W1'],h.name+' is in its 30/60/90 window once');}
 assert.deepEqual(decidedFindings({'First five weeks':fw,'30/60/90 roadmap':rm},{decisions:c.decisions,today:c.today}).filter(f=>/in its own words/.test(f.issue)),[],'the code-written sentences pass the holiday check');}
{const s=applyFills(blank(1),make(1,{lane:()=>'personal',pool:{business:null,personal:5},seats:[]}));assert.equal(s[P][0].hours_week,'3 personal');assert.match(s['Executive summary'][0].outcome,/^In your personal time the plan aims to free 3 hours a week of the 5 hours/);assert.doesNotMatch(JSON.stringify(s),/USD/);}
{const s=applyFills(blank(2),make(2,{lane:i=>i===2?'personal':'business',pool:{business:6,personal:5}}));assert.match(s['Executive summary'][0].outcome,/^The plan aims to free 3 hours a week of the 6 hours a week you entered\. In your personal time the plan aims to free 3 hours a week of the 5 hours[^]*\. Each workflow is measured against its own starting count\. Wrong 99\.$/);}
// D-N3: a business lane that spans two ventures prints one total per venture and never adds them or names one pool for both.
{const d=make(3);d.planned=d.planned.map((p,i)=>({...p,venture:i<2?'TEST Bakery':'TEST Studio'}));const o=applyFills(blank(3),d)['Executive summary'][0].outcome;
 assert.match(o,/^For TEST Bakery the plan aims to free 6 hours a week, planning figures the week 1 log replaces: Job 1 3, Job 2 3\. For TEST Studio the plan aims to free 3 hours a week, planning figures the week 1 log replaces\./);
 assert.doesNotMatch(o,/9 hours|hours a week you entered/,'no grand total and no shared pool across ventures');
 const one=make(2);one.planned=one.planned.map(p=>({...p,venture:'TEST Bakery'}));assert.match(applyFills(blank(2),one)['Executive summary'][0].outcome,/^The plan aims to free 6 hours a week of the 8 hours a week you entered/,'one venture keeps the pool line');}
{const s=applyFills(blank(1),make(1,{pool:{business:null,personal:null}}));assert.match(s[P][0].baseline,/planning figure the week 1 log replaces/,'no stated pool is said, never invented');}
assert.match(applyFills(blank(1),make(1,{checker:'Claims lead reviews every claim draft'}))[S][0].human_review,/^You named who checks this work: "Claims lead reviews every claim draft"\./);
assert.match(applyFills(blank(1),make(1,{seats:[{...seat,already_paid:true}]}))[C][0].recurring_cost,/^None: uses 5 ChatGPT Business seats/);
assert.match(applyFills(blank(1),make(1,{seats:[{...seat,evidence_id:'',unit_usd_month:null}]}))[C][0].recurring_cost,/^Quote needed: 5 ChatGPT Business seats/);
assert.match(applyFills(blank(1),make(1,{seats:[{...seat,tool:'ChatGPT Business added pilot seats',already_paid:true,workflows:['W1']}]}))[C][0].recurring_cost,/^None: uses 5 ChatGPT Business added pilot seats for /,'a tool name ending in seats is not followed by a second "seats"');
assert.equal(shareSetup([wf(1,{setup_hours:3}),wf(2,{setup_hours:1})],9).reduce((a,w)=>a+w.setup_hours,0),9,'setup shares add up to the one setup');

// The hours arithmetic and the seat price are checked against their sources before any fill.
const ids=['W1','W2'],issue=(f,o={})=>{const d=make(2).decisions;d.hours_pool={business:8,personal:null,fact_quote:'about 8 hours a week'};f(d);return decisionsIssue(d,ids,{roles:['Owner'],answers:{notes:'It takes about 8 hours a week now.'},evidence:[{id:'E1',price_lines:['USD 20 per user per month']}],...o});};
assert.equal(issue(()=>{}),null);
assert.match(issue(d=>{d.workflows[0].hours_now=7;}),/add up to 11, more than the 8/);
assert.match(issue(d=>{d.workflows[0].hours_freed=5;}),/hours_freed at most hours_now/);
assert.match(issue(d=>{d.hours_pool.fact_quote='about 80 hours a week';}),/exact words/);
assert.match(issue(d=>{d.hours_pool.business=9;}),/figure its fact_quote states/);
assert.match(issue(d=>{d.seats[0].unit_usd_month=30;}),/price lines hold/);
// A tool the plan buys that is no AI tool (a connector) names its workflows, or its cost is lost (free run 15 Dec 2026).
const coupler={tool:'Coupler.io',count:1,for:'the COO',already_paid:false,evidence_id:'',unit_usd_month:null};
assert.match(issue(d=>{d.seats.push(coupler);}),/Coupler\.io is a new purchase no workflow uses/);
assert.equal(issue(d=>{d.seats.push({...coupler,workflows:['W1']});}),null);
assert.equal(issue(d=>{d.seats.push({...coupler,already_paid:true});}),null,'a tool already paid for adds no cost to carry');
{const s=applyFills(blank(2),make(2,{seats:[{...seat,already_paid:true},{...coupler,workflows:['W1']}]}));
 assert.match(s[C][0].recurring_cost,/^Quote needed: 1 Coupler\.io seat for the COO \(priced on request\)$/,'the new purchase takes W1 before the seat already paid for');
 assert.match(s[C][1].recurring_cost,/^None: uses 5 ChatGPT Business seats/);}

// Evidence IDs: a cell is not one; a known ID in prose is named by code; an ID with no row is still refused.
const F='Add a column with =E2-TODAY() and =IF(E3<=30, "due", ""); check cell E4 and E2:E40.',ev=[{id:'E1',product:'ChatGPT Business'}],at={heading:'Three quick wins',key:'steps',evidence:ev};
assert.equal(voiceFinding(F,at),null);assert.equal(referenceFinding(F,at),null);assert.equal(cleanText(F,{section:'Three quick wins',field:'steps',evidence:ev}),F);
// A cell named beside a formula is a cell (15 Dec 2026 trial: "E2 =C2-D2" and "in E1 with =COUNTIF(...) in E2" were
// printed as "the Notion Business pricing page").
for(const c of ['Row 2: C2 =SUM(B:B), E2 =C2-D2, F2 =C2/2.','Type Closed now in E1 with =COUNTIF(Month!L2:L23,"Closed") in E2.','Count rows in E1 to E3 of Month!A2:F40.'])
 {assert.equal(cleanText(c,{section:'Build specifications',field:'steps',evidence:ev}),c);assert.equal(referenceFinding(c,at),null);}
assert.equal(cleanText('Prices come from E1.',{section:'Three quick wins',field:'steps',evidence:ev}),'Prices come from the ChatGPT Business pricing page.');
assert.equal(referenceFinding(cleanText('Prices come from E7.',{section:'Three quick wins',evidence:ev}),at),'UNVERIFIED_REFERENCE');

// An excluded venture gets no growth move.
{const g=growthContext({v2:{c1:'multi_venture',c1b:'other',mv1:[{nick:'Loop'},{nick:'Tide'}],mv2:['Loop'],wf:[]}});assert.ok(!JSON.stringify(g).includes('Tide'));assert.ok(JSON.stringify(g).includes('Loop'));}
// The technology buyer's cost of one run (AWS Bedrock, billed per token): the dated price row reaches the writer, code
// multiplies it by the plan's own run size, and nothing is printed from a price that is missing, altered or undated.
{const tech=intakeAnswers('buyer-technology'),ev=await priceListEvidence(tech),prices=tokenPrices(ev),bed={client_text_tool:'AWS Bedrock (US regions)',run_tokens:{input:12000,output:3000}};
 assert.equal(ev[0].product,'AWS Bedrock');assert.equal(ev[0].price_lines.length,2,'both per-token lines are admitted as evidence');
 assert.deepEqual(prices.map(p=>[p.product,p.input_usd,p.output_usd]),[['AWS Bedrock',2.2,11]]);
 assert.deepEqual(tokenPrices([{...ev[0],checked_at:'2026-01-01T00:00:00.000Z'}]),[],'a row dated otherwise gives no price');
 assert.deepEqual(tokenPrices([{...ev[0],provenance:{source_type:'observed'}}]),[],'a scraped row gives no typed price');
 const d={...make(4,{w:i=>i===2?{}:bed,seats:[]}),token_prices:prices},s={...blank(4),[SITUATION]:[{kind:'cost_per_run',body:'The invocation log shows the real counts.'},{kind:'eval',body:'Case 1.'}]};applyFills(s,d);
 const body=s[SITUATION][0].body;
 assert.match(body,/^Price read on the AWS Bedrock pricing page on Tuesday 22 December 2026: Claude Sonnet 5\.5, .*US East \(Ohio\), USD 2\.20 per million input tokens and USD 11 per million output tokens\./);
 assert.match(body,/W1, Job 1: 12,000 input and 3,000 output tokens a run = USD 0\.0594; W3, Job 3: /,'12,000 x 2.20 / 1M + 3,000 x 11 / 1M');
 assert.ok(!/W2, /.test(body)&&body.endsWith('The invocation log shows the real counts.'),'a workflow on another tool is left out; the writer\'s words stay');
 assert.equal(s[SITUATION][1].body,'Case 1.','only the cost per run record');
 assert.equal(s[C][0].recurring_cost,'Billed by use: AWS Bedrock use for Job 1, with the cost of one run worked out in For your situation');
 assert.equal(costFieldIssue(s[C][0].recurring_cost,'recurring_cost'),null);assert.equal(s[C][1].recurring_cost,'Wrong 99.');
 // Free run 19 Dec 2026: the writer gave Bedrock a seat row, already paid, and W1 read "None: uses 1 AWS Bedrock seat …,
 // which you already pay for" (a paid item shown as free). A tool billed per token has no seats: the row is dropped.
 {const bs={tool:'AWS Bedrock',count:1,for:'Platform Engineering',already_paid:true,workflows:['W1','W3'],evidence_id:'E1',unit_usd_month:null};
  const d2={...make(4,{w:i=>i===2?{}:bed,seats:[bs]}),token_prices:prices},s2={...blank(4),[SITUATION]:[{kind:'cost_per_run',body:'x'}]};applyFills(s2,d2);
  assert.equal(s2[C][0].recurring_cost,'Billed by use: AWS Bedrock use for Job 1, with the cost of one run worked out in For your situation');
  assert.ok(!/already pay for|seat/.test(s2[C].map(r=>r.recurring_cost).join(' ')),'no Bedrock seat line anywhere');}
 const once=JSON.stringify(s);assert.equal(JSON.stringify(applyFills(s,d)),once);assert.ok(stripFills(s,d)[SITUATION][0].body==='The invocation log shows the real counts.');
 const cost=b=>consistencyIssues({[SITUATION]:[{kind:'cost_per_run',body:b}]},allowedFigures({},ev)).map(x=>x.issue).join();
 assert.equal(cost(body),'');assert.equal(cost('The page says $2.20 in and USD 11 out.'),'','a supplied price line counts in either spelling');assert.match(cost('About USD 9.99 a run.'),/\$9\.99, which is no supplied price/);
 const bad={...d,decisions:{...d.decisions,workflows:d.decisions.workflows.map(w=>({...w,run_tokens:undefined}))}};
 assert.throws(()=>applyFills({[SITUATION]:[{kind:'cost_per_run',body:''}]},bad),/Decided facts missing: W1 run_tokens/);
 const no=w=>decisionsIssue({...d.decisions,seats:[seat,...d.decisions.workflows.flatMap(x=>[x.client_text_tool,...x.other_ai_tools]).filter(t=>!/^none$/i.test(t)&&t!==seat.tool&&!/Bedrock/.test(t)).map(tool=>({...seat,tool,already_paid:true}))],workflows:d.decisions.workflows.map((x,i)=>i?x:{...x,...w})},['W1','W2','W3','W4'],{token_prices:prices});
 assert.equal(no({}),null);for(const t of [undefined,{input:12000},{input:0,output:5},{input:1.5,output:5}])assert.match(no({run_tokens:t}),/W1 run_tokens needs input and output/);
 const plain={...blank(1),[SITUATION]:[{kind:'cost_per_run',body:'As written.'}]};applyFills(plain,{...make(1),token_prices:[]});assert.equal(plain[SITUATION][0].body,'As written.','no supplied price: code writes no figure');
 assert.match(sharedPrompt('2026-12-14','',prices),/TOKEN COST RULE: .*AWS Bedrock/);assert.doesNotMatch(sharedPrompt('2026-12-14'),/TOKEN COST RULE/);
 // Page 1's total names it as billed by use, never as priced on request.
 const money=renderFinancialModel({finance_total_hours_week:'100',finance_eligible_hours_week:'8',finance_hourly_value_usd:'95',finance_avoidable_cash_month_usd:'0',finance_setup_usd:'25000',finance_recurring_usd:'3000',plan_setup_usd:'0.00',plan_recurring_usd:'0.00',plan_quote_needed:planCostFromRows([{workflow_id:'W1',setup_cost:'None: nothing one-time is bought here.',recurring_cost:s[C][0].recurring_cost}]).quotes.join('; ')});
 assert.match(money,/not counting AWS Bedrock use for Job 1, .*, billed by use/);assert.doesNotMatch(money,/priced on request/);}
// The whole writer for a technology buyer (model calls mocked): the shared call is asked for run sizes, the printed cost of
// one run is code's, the draft is admitted with it, no code check objects to it, and a repair writes it again.
{const v=multiAnswersFixture,a={...v,buyer_family:'technology',automation_scope:'department'},ev=await priceListEvidence(intakeAnswers('buyer-technology')),doc=structureFixtureV3(a,{n:4}),asked=[];
 const own=doc.sections[SITUATION].find(r=>r.kind==='cost_per_run');own.body='The invocation log shows the real token counts after the first test calls, and Platform Engineering updates the sizes from it.';
 const planned=doc.sections['Workflow inventory'].map(r=>({workflow_id:r.workflow_id,name:'Job '+r.workflow_id,lane:'business',intake_workflow:'added'}));
 const reply=sizes=>async m=>{const raw=writerReply(doc,m),d=JSON.parse(raw);if(!d.decisions)return raw;asked.push(m[0].content);d.decisions.workflows.forEach(w=>Object.assign(w,{other_ai_tools:['AWS Bedrock'],tool_data:[{tool:'AWS Bedrock',classes:[]}],...(sizes?{run_tokens:{input:6000,output:1500}}:{})}));return JSON.stringify(d);};
 const input=JSON.stringify({answers:a,decided_facts:{workflow_ranking:{planned,not_planned:[]}},public_vendor_evidence:ev});
 const out=await writeBlueprint(reply(true),'',input,{left:1},{today:'2026-12-14'}),sections=JSON.parse(out.raw).sections,body=sections[SITUATION].find(r=>r.kind==='cost_per_run').body;
 assert.match(asked[0],/TOKEN COST RULE/);assert.match(body,/^Price read on the AWS Bedrock pricing page on Tuesday 22 December 2026.*W1, Workflow 1: Weekly invoice preparation: 6,000 input and 1,500 output tokens a run = USD 0\.0297; W2, .*; W3, .*invocation log/);assert.doesNotMatch(body,/W4/);
 const checked=validateAssessmentQuality(parseStructure(out.raw,a),a,ev);
 assert.ok(checked);assert.deepEqual(writerFindings({[SITUATION]:sections[SITUATION]},{evidence:ev,today:'2026-12-14',decided:out.decided}),[],'no code check objects to the code sentence');
 const fixed=await repairSections(async()=>JSON.stringify({version:1,sections:{[SITUATION]:doc.sections[SITUATION]}}),JSON.parse(out.raw),{version:1,verdict:'fail',findings:[{section:SITUATION,issue:'The body is thin here.'}]},a,ev,'2026-12-14',out.decided);
 assert.equal(fixed.sections[SITUATION].find(r=>r.kind==='cost_per_run').body,body,'a repair keeps the same price and cost');
 await assert.rejects(writeBlueprint(reply(false),'',input,{left:1},{today:'2026-12-14'}),/run_tokens needs input and output/,'no run size: held by name');}
assert.ok(fillContext(make(1)).ws.size===1);
console.log('DECIDED_FILLS_PASS every decided fact written by code in every section; missing decisions held by name; contradictions in prose still found');
// The writer repeats code's quick-win lead cut short (individual buyer, 15 Dec 2026): it is printed once.
{const d=make(1),s=blank(1),q=s['Three quick wins'].find(r=>r.workflow_id==='W1');
 q.steps='Open the finished text for Job 1: it is printed with that workflow in this Blueprint. Open Apple Notes and paste it.';
 applyFills(s,d);assert.equal((q.steps.match(/Open the finished text/g)||[]).length,1,q.steps);assert.match(q.steps,/workflows folder of your kit\. Open Apple Notes and paste it\.$/);
 q.steps='Open the shared sheet first. Then paste.';const t=JSON.parse(JSON.stringify(s));applyFills(t,d);assert.match(t['Three quick wins'].find(r=>r.workflow_id==='W1').steps,/kit\. Open the shared sheet first\. Then paste\.$/,'a different first sentence is kept');}
// The same opening clause with the writer's own ending (individual free run, 18 Dec 2026): printed once.
{const d=make(1),s=blank(1),q=s['Three quick wins'].find(r=>r.workflow_id==='W1');
 q.steps='Open the finished text for Job 1: it is printed with that workflow in this Blueprint, as its Sunday checklist. Open Apple Notes.';
 applyFills(s,d);assert.equal((q.steps.match(/Open the finished text/g)||[]).length,1,q.steps);assert.match(q.steps,/kit\. Open Apple Notes\.$/);}
console.log('quick-win repeat ok');
// D-N4 (v8, panel legal 16 Dec 2026): a marketing email's send rule is code's sentence in its workflow's messages field,
// created when the writer left the field out; client, staff and vendor texts get none.
{const d=make(2,{w:i=>i===1?{messages:[{name:'Spring offer',to:'past clients',kind:'marketing'},{name:'Invoice chase',to:'the client',kind:'client'}]}:{messages:[{name:'Rota note',to:'staff',kind:'staff'}]}});
 const s={'Build specifications':[{workflow_id:'W1',steps:'Send it.'},{workflow_id:'W2',steps:'Send it.',messages:'Ready-to-send text "Rota note", sent only after the approver\'s yes: Hi.'}]};applyFills(s,d);
 const [a,b]=s['Build specifications'];
 assert.match(a.messages,/^"Spring offer" is a marketing email: send it only from an email tool that adds a working unsubscribe link and your business's postal address to every send, .*CAN-SPAM/,a.messages);
 assert.doesNotMatch(a.messages,/Invoice chase/,'a client text is not marketing');assert.doesNotMatch(b.messages,/unsubscribe/,'no marketing text, no send rule');
 a.messages+=' Ready-to-send text "Spring offer", sent only after the approver\'s yes: Hi.';applyFills(s,d);assert.equal((a.messages.match(/CAN-SPAM/g)||[]).length,1,'applied twice, written once');
 stripFills(s,d);assert.match(a.messages,/^Ready-to-send text "Spring offer"/,'stripped back to the writer\'s text');
 const e={'Build specifications':[{workflow_id:'W1',steps:'x'}]};stripFills(e,d);assert.ok(!('messages' in e['Build specifications'][0]),'strip never adds an empty field');}
console.log('marketing send rule ok');
// v8 P1 (panel 16 Dec 2026): each workflow's aim is code's one fixed sentence, set apart at the start of its outcome.
{const d=make(2),s=blank(2);s['Prioritized opportunities'][0].outcome='Aim: replies in one hour at the inbox, read in week 2. Faster replies keep clients.';applyFills(s,d);
 const [a,b]=s['Prioritized opportunities'];
 assert.match(a.outcome,/^Aim: share of items closed on time at Weekly log, Status column, read in week 8 \(the week of \w{3} \d+ \w{3} \d{4}\)\. This is a target to measure, not a guarantee\. /,a.outcome);
 assert.equal((a.outcome.match(/Aim: /g)||[]).length,1,'a model\'s own aim sentence is replaced, never printed beside code\'s');assert.match(a.outcome,/Faster replies keep clients\.$/);
 assert.match(b.outcome,/^Aim: .*not a guarantee\. Wrong 99\.$/,'leads whatever the writer wrote');}
console.log('aim sentence ok');
// One number per workflow (PE sample read, 27 Dec 2026: page 4 named one number to watch and page 20 another): the card,
// the plan table's aim and page one carry the buyer's own number when they gave one, else the decided aim's.
{const d=make(2),s=blank(2);d.planned[1].metric='open claims older than 7 days.';s['Workflow card'].forEach(c=>c.one_number='flags still open at 10:00');applyFills(s,d);
 const card=Object.fromEntries(s['Workflow card'].map(c=>[c.workflow_id,c.one_number]));
 assert.equal(card.W1,'Share of items closed on time, read at Weekly log, Status column','the writer\'s own number is replaced by the decided aim');
 assert.equal(card.W2,'Open claims older than 7 days','the buyer\'s own number wins, and no place to read it is made up');
 const [a,b]=s[P];
 assert.ok(a.outcome.startsWith('Aim: share of items closed on time at Weekly log, Status column, read in week 8 '),a.outcome);
 assert.ok(b.outcome.startsWith('Aim: open claims older than 7 days, read in week 8 '),b.outcome);}
{const d=make(1,{w:()=>({aim:undefined})}),s=blank(1);s['Workflow card'][0].one_number='replies sent the same day';
 applyFills(s,d);assert.equal(s['Workflow card'][0].one_number,'replies sent the same day','with nothing decided the writer\'s number stays');}
assert.match(DECIDED_RULE,/ONE NUMBER RULE: each workflow has exactly one number to watch[^]*No sentence in any field, memo, summary or message names a second or different number/,'the writer is told prose never names a second one');
console.log('one number per workflow ok');
// v8 D-N1: a sheet's five edge-row rules are code's one first sentence of that workflow's build steps; no sheet, no sentence.
{const sheet={file:'Weekly log',no_date:'Status reads Check and the row stays on the list.',no_count:'a blank count reads as 0 and is flagged Missing',recurring:'a done recurring row gets its next due date and stays',closed:'a row marked Delivered leaves the chase list',empty_rows:'rows with no Client are left out of every count'};
 const d=make(2,{w:i=>i===1?{sheet}:{}}),s={'Build specifications':[{workflow_id:'W1',steps:'1. Add the Status formula.'},{workflow_id:'W2',steps:'1. Open the log.'}]};applyFills(s,d);
 const [a,b]=s['Build specifications'];
 assert.equal(a.steps,'Sheet rules: in Weekly log, a row with no date: Status reads Check and the row stays on the list; a blank count: a blank count reads as 0 and is flagged Missing; recurring items: a done recurring row gets its next due date and stays; delivered or closed rows: a row marked Delivered leaves the chase list; empty rows: rows with no Client are left out of every count. 1. Add the Status formula.');
 assert.equal(b.steps,'1. Open the log.','a workflow with no sheet gets no sheet sentence');
 a.steps='Sheet rules: hide rows with no date. '+a.steps;applyFills(s,d);assert.equal((a.steps.match(/Sheet rules: /g)||[]).length,1,'a writer\'s own sheet rules are replaced, never printed beside code\'s');
 stripFills(s,d);assert.equal(a.steps,'1. Add the Status formula.','stripped back to the writer\'s steps');}
console.log('sheet rules ok');
// Buyer read, 27 Dec 2026: a sheet code built is the only build. Code leads with its file and removes nothing the
// writer wrote, formulas included (a half-cut step is one the buyer cannot follow); a second pass changes nothing.
{const sheet={file:'Requests',closed:'a row marked Done leaves the chase list',design:{use:'follow-up',item:'Client'}};
 const wrote='Step 1: Add the Status formula: =IF(A2="","",1) ¶ Step 2: Tell the COO.';
 const d=make(2,{w:i=>i===1?{sheet}:{}}),s={'Build specifications':[{workflow_id:'W1',steps:'Sheet rules: hide rows with no date. ¶ '+wrote}]};applyFills(s,d);
 const [a]=s['Build specifications'];
 assert.match(a.steps,/^Open Requests\.xlsx, already built/);assert.ok(a.steps.endsWith(' Sheet rules: hide rows with no date. ¶ '+wrote),a.steps);
 const once=a.steps;applyFills(s,d);assert.equal(a.steps,once);}
// The writer path on recorded replies: rival steps are rewritten once with the finding. A reply that clears them leaves
// no flag; a reply that does not ships as written with one founder flag, never held.
{const a={...multiAnswersFixture,buyer_family:'technology',automation_scope:'department'},doc=structureFixtureV3(a,{n:4});
 const planned=doc.sections['Workflow inventory'].map(r=>({workflow_id:r.workflow_id,name:'Job '+r.workflow_id,lane:'business',intake_workflow:'added'}));
 const rival='Step 1: Add the Status formula: =IF(A2="","",TODAY()-A2) ¶ Step 2: Tell the COO.',cleared='Step 1: Tell the COO. ¶ Done when the COO has the list.';
 const run=async repaired=>{const repairs=[];
  const reply=async m=>{const d=JSON.parse(writerReply(doc,m)),asked=m.filter(x=>x.role==='system'&&/may build a second sheet/.test(x.content));repairs.push(...asked);
   for(const w of d.decisions?.workflows||[])if(w.workflow_id==='W1')w.sheet={file:'Weekly log',no_date:'it shows flagged for review',no_count:'it counts as zero and shows flagged',recurring:'one new row each period',closed:'a row marked Done leaves the chase list',empty_rows:'they stay blank',...w.sheet,design:{use:'follow-up',item:'Client'}};
   for(const r of d.sections?.['Build specifications']||[])if(r.workflow_id==='W1')r.steps=asked.length?repaired:rival;
   return JSON.stringify(d);};
  const out=await writeBlueprint(reply,'',JSON.stringify({answers:a,decided_facts:{workflow_ranking:{planned,not_planned:[]}},public_vendor_evidence:[]}),{left:1},{today:'2026-12-14'});
  assert.equal(repairs.length,1,'the part with the second sheet is rewritten once, with the finding');
  assert.ok(repairs[0].content.includes('=IF(A2=""'),'the repair sees the whole step, formula included');
  return {steps:JSON.parse(out.raw).sections['Build specifications'].find(r=>r.workflow_id==='W1').steps,flags:out.flags.filter(f=>/may build a second sheet/.test(f.issue))};};
 const clean=await run(cleared);
 assert.ok(clean.steps.endsWith(cleared),clean.steps);assert.doesNotMatch(clean.steps,/=IF\(A2="",""/);assert.deepEqual(clean.flags,[],'a repair that clears it leaves no flag');
 const left=await run(rival);
 assert.ok(left.steps.endsWith(rival),'what the repair left ships as written: code never cuts it');
 assert.equal(left.flags.length,1,'and is flagged for the founder');assert.equal(left.flags[0].section,'Build specifications');}
console.log('one build ok');
// v8 D-N2: the two named rules are code's one first sentence of Executive summary constraints, under their one names.
{const d=make(1),s={'Executive summary':[{constraints:'Paste rule: strip only names. No budget beyond the seats.'}]};applyFills(s,d);
 assert.equal(s['Executive summary'][0].constraints,'Paste rule: Remove card and bank numbers before pasting. Folder access rule: The five seat holders, confirmed in week 1. No budget beyond the seats.','code defines both rules once; a writer\'s own Paste rule is replaced');
 stripFills(s,d);assert.equal(s['Executive summary'][0].constraints,'No budget beyond the seats.');
 const n=make(1);n.decisions.redaction_rule='none';n.decisions.folder_access_rule='none';const t={'Executive summary':[{constraints:'No budget.'}]};applyFills(t,n);assert.equal(t['Executive summary'][0].constraints,'No budget.','a rule decided as none is not printed');}
console.log('named rules ok');

// v8 D-N5: code prints each tool's decided kinds of information in the tool lines.
{const c=make(1,{w:()=>({other_ai_tools:['Claude Pro'],tool_data:[{tool:'ChatGPT Business',classes:['Customer records and contact details']},{tool:'Claude Pro',classes:[]}]})});
 const text=JSON.stringify(applyFills(blank(1),c));
 assert.match(text,/ChatGPT Business receives only these kinds of information, and only where a task needs one, as your data rules allow: customer records and contact details\./,'the customer tool\'s kinds are printed');
 assert.match(text,/Claude Pro receives none of the kinds of information your data rules list\./,'a tool with no kinds says so');
 assert.equal(text.split('ChatGPT Business receives only').length-1,3,'once in each of the three tool-line fields');}
{const one=applyFills(blank(2),make(2,{w:()=>({owner:'the Fieldnote editor'})}))[C][0].setup_cost;assert.doesNotMatch(one,/editor/,'the workflow owner is never named as who sets it up');}
// The access step is written by code (champion free run, 18 Dec 2026: the writer left five access rows out round after
// round): one dated sentence per decided row, so the access check finds nothing, and a second pass adds nothing.
{const acc=[{person:'Estimators',tool:'Microsoft 365 Business Standard',role:'Edit access to Bid Log.xlsx; in SharePoint',given_by:'Senior Bid Coordinator'}];
 const d=make(1,{w:()=>({access:acc})}),s=blank(1),b=s['Build specifications'].find(r=>r.workflow_id==='W1');b.steps='Open the log.';
 applyFills(s,d);assert.match(b.steps,/^Access: by the end of week 1 \(the week of [^)]+\), Senior Bid Coordinator gives Estimators Edit access to Bid Log\.xlsx, in SharePoint in Microsoft 365 Business Standard; the step is done when Estimators can open it\./,b.steps);
 assert.ok(!decidedFindings(s,{decisions:d.decisions}).some(f=>/never give/.test(f.issue)),'no access finding once code writes it');
 const once=b.steps;applyFills(s,d);assert.equal(b.steps,once,'a second pass adds nothing');}
{const d=make(1,{w:()=>({access:[{person:'Client owner',tool:'Google Drive',role:'Editor',given_by:'You'}]})}),s=blank(1),b=s['Build specifications'].find(r=>r.workflow_id==='W1');b.steps='Open the log.';
 applyFills(s,d);assert.match(b.steps,/\), you give Client owner Editor in Google Drive; the step is done when Client owner can open it\./,'the buyer takes "you give", not "You gives"');}
console.log('access step ok');
// The writer restates one of code's sentences in its own words (solo free run, 18 Dec 2026): printed once.
{const d=make(2),s=blank(2),e=s['Executive summary'][0];e.outcome='Each workflow is measured against its before-count logged in the Admin time log. Your goal is close.';
 applyFills(s,d);assert.equal((e.outcome.match(/Each workflow is measured against/g)||[]).length,1,e.outcome);assert.match(e.outcome,/Your goal is close\.$/);}
// The writer types code's rules again after a sentence of its own (PE free run, 27 Dec 2026): each rule prints once.
{const d=make(1),s=blank(1),e=s['Executive summary'][0];d.decisions.folder_access_rule='Only the plan staff open the pilot folder. The operating partner gets no folder access at all.';
 e.constraints='Customer contacts may stay inside the company workspace. Folder access rule: Only the plan staff open the pilot folder. The operating partner gets no folder access at all. No new software without a yes.';
 applyFills(s,d);
 assert.equal((e.constraints.match(/Only the plan staff open the pilot folder/g)||[]).length,1,e.constraints);
 assert.equal((e.constraints.match(/The operating partner gets no folder access/g)||[]).length,1,e.constraints);
 assert.match(e.constraints,/Customer contacts may stay inside the company workspace\. No new software without a yes\.$/);}
console.log('restated sentence ok');
// 6b sim of 19 Dec 2026 (multi-venture): ChatGPT seats used by W1 and W2, plus a Coupler.io seat used only by W1 and a
// Workspace user used only by W1, both priced on request. Every new purchase reaches a cost field and the plan's quote
// list, so Costs and capacity names it; before, the two quote items were dropped and the checker held the draft 4 rounds.
{const {planCostFromSections}=await import('../server/assessment-financial.mjs');
 const q=(tool)=>({tool,count:1,for:'You',already_paid:false,workflows:['W1'],evidence_id:'',unit_usd_month:null});
 const d=make(2,{seats:[seat,q('Coupler.io'),q('Google Workspace user')]}),s=applyFills(blank(2),d),cost=s[C];
 for(const r of cost)assert.equal(costFieldIssue(r.recurring_cost,'recurring_cost'),null,'every field keeps the one shape: '+r.recurring_cost);
 const all=cost.map(r=>r.recurring_cost).join(' | ');
 assert.match(all,/Coupler\.io/,'the Coupler.io seat is on a cost field');assert.match(all,/Google Workspace user/,'the Workspace user is on a cost field');
 assert.match(all,/USD 100 a month: 5 ChatGPT Business seats/,'the priced seats keep their figure');
 const plan=planCostFromSections(s);assert.equal(plan.recurring_cents,10000,'quotes stay out of the total');
 assert.equal(plan.quotes.filter(x=>/Coupler\.io|Google Workspace user/.test(x)).length,2,'both purchases are named beside the figures');}
// Several priced tools on one workflow (her ruling 19 Dec 2026: "priced tools should not stop a blue print and it should not
// be an issue ---we can have multiple priced tools"): the decision is admitted, and the second priced tool rides as a cited
// Plus tail on the record, counted in the total, each priced item cited on its own.
{const {planCostFromSections,pricedItems}=await import('../server/assessment-financial.mjs');
 const p={tool:'Notion Business',count:1,for:'You',already_paid:false,workflows:['W1'],evidence_id:'E1',unit_usd_month:20};
 const d=make(1);d.decisions.seats.push(p);
 assert.equal(decisionsIssue(d.decisions,['W1'],{roles:['Owner'],evidence:[{id:'E1',price_lines:['USD 20 per user per month']}]}),null,'two priced tools are no issue');
 const s=applyFills(blank(1),d),v=s[C][0].recurring_cost;
 assert.equal(costFieldIssue(v,'recurring_cost'),null,'one shape with a Plus tail: '+v);
 assert.match(v,/; Plus USD 20 a month: 1 Notion Business seat for you, at USD 20 per user per month, source E1$/);
 assert.match(applyFills(blank(1),make(1,{seats:[{...seat,count:2,for:'You; Youth coordinator',already_paid:true,workflows:['W1']}]}))[C][0].recurring_cost,/seats for you; Youth coordinator\b/,'the buyer reads "you" mid-sentence; a role that starts with "You" keeps its name');
 assert.equal(planCostFromSections(s).recurring_cents,12000,'both priced tools are in the total');
 assert.equal(pricedItems(v).length,2,'each priced item is cited on its own');}
console.log('Cost carriers: every decided purchase reaches a cost field; quote tails in plan quotes; a second priced tool rides as a cited Plus tail in the total.');

// A check never falls on a weekend or a holiday: it moves to the next working day, and a date the writer put in its own
// words moves with it. Week one here is 14 December 2026, so day 90 is Saturday 13 March 2027.
{const dates=planDates('2026-12-13'),on=(n,d=dates,b=[])=>longDate(checkDay(n,d,b).t);
 assert.equal(on(30),'Tuesday 12 January 2027','a working day stays');
 assert.equal(on(90),'Monday 15 March 2027','a Saturday check moves to Monday');
 assert.equal(on(90,planDates('2027-02-28')),'Tuesday 1 June 2027','the Monday after is Memorial Day');
 const moved=moveCheckDates({x:['By day 90 (Saturday 13 March 2027) the log is current.','Day 90, 13 March: the owner signs.','The sale ran on 13 March.']},dates);
 assert.deepEqual(moved.x,['By day 90 (Monday 15 March 2027) the log is current.','Day 90, Monday 15 March: the owner signs.','The sale ran on 13 March.'],'only a date tied to the check moves');}
// Two checks a busy period puts on one date are one check: one sentence, one row per workflow.
{const d=make(2);d.decisions.blackouts=[{name:'tax season',from:'2027-01-25',to:'2027-04-15',why:'the team has no time'}];
 const rows=applyFills(blank(2),d)['30/60/90 roadmap'].filter(r=>r.workflow_id==='W1'),one=`${TOGETHER}Monday 19 April 2027, after tax season.`;
 assert.deepEqual(rows.filter(r=>r.window!=='30').map(r=>r.exit_gate.startsWith(one)),[true,true],JSON.stringify(rows));
 const joined=oneCheckRows(rows);
 assert.deepEqual(joined.map(r=>String(r.window)),['30','60 and 90'],JSON.stringify(joined));
 assert.equal(joined[1].exit_gate.split(TOGETHER).length-1,1,joined[1].exit_gate);
 const wrote=blank(2),row=wrote['30/60/90 roadmap'].find(r=>r.window==='90');row.action='By day 90 (Saturday 13 March 2027) the log is current.';
 applyFills(wrote,make(2));assert.match(row.action,/By day 90 \(Monday 15 March 2027\) the log is current\./,'the writer\'s own check date moves with code\'s');
 const apart=make(2);assert.deepEqual(oneCheckRows(applyFills(blank(2),apart)['30/60/90 roadmap'].filter(r=>r.workflow_id==='W1')).map(r=>String(r.window)),['30','60','90'],'two dates stay two checks');}
console.log('Check dates: never a weekend or holiday; two checks on one date are one.');

// A counsel question that must be answered before go-live is a dated step with an owner and a stop, wherever the go-live
// is printed (buyer read, 27 Dec 2026: it sat on one Workbook page with no owner, date or stop).
{const d=make(2,{w:i=>({approver:'CFO',go_live_week:3})}),fresh=()=>{const s=blank(2);s['Workflow inventory']=[{workflow_id:'W1',legal_check:'Does the Carmack Amendment apply to what this sends'},{workflow_id:'W2'}];return s;};
 const s=applyFills(fresh(),d),row=(k,id)=>s[k].find(r=>r.workflow_id===id);
 const gate="Legal gate before this goes live (owner: you, due Thursday 24 December 2026): get counsel's written answer to this question. Does the Carmack Amendment apply to what this sends. It does not go live until that answer is in.";
 assert.equal(legalGateIn(row(P,'W1').effort),gate,'the plan row carries owner, date, question and stop');
 assert.ok(row('Build specifications','W1').steps.startsWith(gate),'the build steps open with the gate');
 assert.match(s['First five weeks'].find(r=>r.week==='3').actions,/W1 name|live only with counsel's written answer in hand/);
 assert.match(s['First five weeks'].find(r=>r.week==='3').actions,/live only with counsel's written answer in hand/,'the go-live week says it too');
 // The week row says the job can run from that week, never that it is already live (a monthly job's first real run is later).
 assert.match(s['First five weeks'].find(r=>r.week==='3').actions,/Ready to run from this week: Job 1 and Job 2\./,'week-row wording');
 assert.equal(legalGateIn(row(P,'W2').effort),'','a workflow with no question gets no gate');
 assert.equal(JSON.stringify(applyFills(structuredClone(s),d)),JSON.stringify(s),'applying twice changes nothing');
 assert.equal(legalGateIn(stripFills(structuredClone(s),d)[P][0].effort),'','a repair is not asked to retype it');
 assert.ok(!JSON.stringify(applyFills(blank(2),d)).includes('Legal gate'),'no question, no gate anywhere');
 // A business of one whose approver is "not named" is still "you", never a second person.
 assert.match(legalGateIn(applyFills(fresh(),make(2,{w:i=>({owner:'You',approver:'not named',go_live_week:3})}))[P].find(r=>r.workflow_id==='W1').effort),/\(owner: you, due /,'not named never invents an Approver for a business of one');
 // Week 1 go-live: the date never falls before the plan starts.
 const one=applyFills(fresh(),make(2,{w:()=>({approver:'CFO',go_live_week:1})}));
 assert.match(one[P].find(r=>r.workflow_id==='W1').effort,/due Monday 14 December 2026\)/);}
console.log('Legal gate: owner, date, question and stop wherever the go-live is printed.');

// The writer's record says what waits for counsel (buyer read, 28 Dec 2026: the code always stopped the whole workflow while
// the plan said only the AI step waits). Only 'ai_step' narrows it; nothing, or anything else, holds the whole workflow.
{const {legalGateScope}=await import('../server/decided-fills.mjs');
 const gated=(a,b)=>{const d=make(2,{w:i=>({approver:'CFO',go_live_week:3,...(i===1?a:b)})}),s=blank(2);
  s['Workflow inventory']=[{workflow_id:'W1',legal_check:'May the draft make this claim'},{workflow_id:'W2',legal_check:'May the list be sent'}];return applyFills(s,d);};
 const s=gated({legal_waits:'ai_step'},{}),effort=id=>s[P].find(r=>r.workflow_id===id).effort,week=s['First five weeks'].find(r=>r.week==='3').actions;
 assert.equal(legalGateScope(effort('W1')),'ai_step');
 assert.match(effort('W1'),/Legal gate before the AI step goes live .* Only the AI step waits for that answer; until it is in, do that step by hand/);
 assert.doesNotMatch(effort('W1'),/does not go live until/,'one scope, never both');
 assert.equal(legalGateScope(effort('W2')),'workflow','a missing value holds the whole workflow');
 assert.ok(s['Build specifications'].find(r=>r.workflow_id==='W1').steps.startsWith(legalGateIn(effort('W1'))),'every place the gate is printed says the same');
 assert.match(week,/W1 name: the AI step waits for counsel's written answer|the AI step waits for counsel's written answer/);
 assert.match(week,/live only with counsel's written answer in hand/);
 assert.equal(legalGateScope(gated({legal_waits:'the draft'},{})[P][0].effort),'workflow','an unknown value is strict');
 // The writer's own second gate beside ours is a finding for the repair, never two printed lines left standing.
 const two=structuredClone(s);two['Build specifications'][0].steps+=' Legal gate before the Gemini step goes live: ask counsel.';
 assert.ok(decidedFindings(two,{}).some(f=>f.section==='Build specifications'&&/two legal gates/.test(f.issue)));
 assert.ok(!decidedFindings(s,{}).some(f=>/two legal gates/.test(f.issue)),'one gate per workflow is no finding');}
console.log('Legal gate scope: the record says what waits, strict when it does not say.');

// The plan's own paste rule is never replaced by a looser one (review of #412, 28 Dec 2026): a solo, a team and a
// regulated buyer. It survives word for word in every copy, stays on the record, and the founder is told once.
for(const [who,n,stated] of [
 ['a business of one',1,'Never paste customer phone numbers into any AI tool.'],
 ['a team',3,'Remove every customer name before anything is pasted.'],
 ['a regulated firm',2,'Never paste investor names or deal terms into any AI tool.']]){
 const d=make(n,{w:()=>({client_text_tool:'ChatGPT Business',rows:{what:'the job list',kind:'Customer records and contact details',columns:['Job','Date'],never:['Phone'],by:'ai'}})});
 d.decisions.redaction_rule=stated;
 const s=applyFills(blank(n),d),rule=d.decisions.redaction_rule,word=stated.slice(0,-1);
 assert.ok(rule.startsWith(stated)&&rule.includes('paste only Job, Date into ChatGPT Business'),who+': '+rule);
 assert.ok(s['Executive summary'][0].constraints.startsWith('Paste rule: '+word),who+': the printed page');
 assert.ok(s[S].every(r=>r.data_classification.includes(word)&&!r.data_classification.includes('names may stay')),who+': every workflow\'s data line');
 assert.ok(!JSON.stringify(s).includes('names may stay'),who);
 assert.equal(d.decisions.stated_redaction_rule,stated,who+': the original stays on the record');
 // Printed again (an edit round strips and refills): the same words, never doubled.
 stripFills(s,d);assert.ok(!String(s['Executive summary'][0].constraints).includes(word),who+': the printed lead line strips');
 assert.deepEqual(applyFills(s,d),applyFills(blank(n),d),who);
 assert.equal(d.decisions.redaction_rule,rule,who+': the record does not grow');
}
// No rule of the plan's own, or a record printed before this fix: nothing to keep and nothing doubled.
for(const redaction_rule of ['none',`From the job list, paste only Job, Date into ChatGPT Business; names may stay. Never paste Phone from them. Never paste card, bank, tax or ID numbers, passwords, health details, or anything a client contract keeps out.`]){
 const d=make(1,{w:()=>({client_text_tool:'ChatGPT Business',rows:{what:'the job list',columns:['Job','Date'],never:['Phone'],by:'ai'}})});d.decisions.redaction_rule=redaction_rule;
 applyFills(blank(1),d);
 assert.equal(d.decisions.stated_redaction_rule,undefined);
 assert.equal(d.decisions.redaction_rule.match(/paste only Job, Date/g).length,1);
 assert.ok(d.decisions.redaction_rule.includes('names may stay'));
}
{const review=v=>({ai_review:JSON.stringify({verdict:'pass',report_sha256:'x',...v}),export_json:{report_sha256:'x'}});
 const notes=recordChangeNotes(review({paste_rule_kept:'Never paste investor names.',record_changes:['W1 aim: changed','Not applied: the editor asked for it and code cannot tell that it gives no more access: a','Not applied: W1 access given by "Mallory", that person is not in the record (it stays You)']}));
 assert.equal(notes.length,4);
 assert.match(notes[0].text,/stricter applies\. Check they read together: Never paste investor names\./);
 assert.match(notes[1].text,/^A repair changed it: W1 aim/);
 for(const n of notes.slice(2))assert.match(n.text,/^Not applied: /,'a change code refused is never also called a change: '+n.text);}
console.log('Paste rule: the plan\'s own words survive beside the sheet\'s, on the page and on the record.');
