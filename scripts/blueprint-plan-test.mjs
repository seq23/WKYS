import assert from 'node:assert/strict';
// Decide first (server/blueprint-plan.mjs): code computes hours, costs, value and the calendar from the plan the model
// fills, and checks it for free. Each check has a passing plan and the failure it exists for (the free hostile reads of
// the 11 saved drafts, 11 Dec 2026).
import {goalClauses,goalHours,planCalendar,priceOf,computePlan,planFindings,decidePlan,parsePlan,planPrompt,EMERGENCY_LINE,TEXT_CONSENT_LINE,TAX_LINE} from '../server/blueprint-plan.mjs';

const today='2026-12-11';
const answers={buyer_family:'owner',goals:'Answer every inbound request within 15 minutes, raise renewals from 61% to 80%',success:'Response time under 15 minutes',
 workflows:'After-hours lead replies, about 140 a month\nRenewal reminders: 900 plans',tools:'ServiceTitan, Podium, Google Workspace',approval_boundary:'reps approve each individual send; any new paid tool needs my approval',
 team:'Office manager, 2 customer service reps',finance_hourly_value_usd:'42',finance_eligible_hours_week:'95',finance_setup_usd:'6000',finance_recurring_usd:'600',finance_avoidable_cash_month_usd:'350',data:'van restock overspend about USD 350 a month'};
const evidence=[{id:'E1',product:'ChatGPT Business',price_lines:['ChatGPT Business standard seat on the monthly plan: USD 25 per user per month']},{id:'E2',product:'Notion',price_lines:['Notion Plus: USD 12 per member per month']},{id:'E3',product:'Fin',price_lines:['Fin: USD 0.99 per resolution']}];
const wf=(over={})=>({id:'W1',name:'Lead replies',from_intake:'After-hours lead replies',added_reason:null,goal_clauses:['Answer every inbound request within 15 minutes','Response time under 15 minutes'],
 volume:{count:140,per:'month',source:'stated',quote:'about 140 a month'},minutes_per_item:{value:10,source:'estimate'},
 steps:[{id:'S1',owner_role:'Customer service rep',tool:'Podium',action:'saved acknowledgment',ai_does_model_work:false,removes_minutes_per_item:2,quick_win:true,build_week:1},{id:'S2',owner_role:'Customer service rep',tool:'ChatGPT Business',action:'draft reply',ai_does_model_work:true,removes_minutes_per_item:5,quick_win:false,build_week:2}],
 minutes_added_by_role:[{role:'Customer service rep',minutes_per_week:30,why:'checking each draft'}],build_hours:[{role:'Office manager',hours:6,week:1}],
 tools:[{product:'Podium',already_owned:true},{product:'ChatGPT Business',already_owned:false,evidence_id:'E1',price_line:'ChatGPT Business standard seat on the monthly plan: USD 25 per user per month',seats:3}],
 approvals:[{what:'tool purchase',approver_role:'Owner',limit_quote:'any new paid tool needs my approval',hours:1,week:1}],milestones:[{what:'first requests drafted in ChatGPT Business',owner_role:'Customer service rep',week:1,count:10,unit:'requests'}],autonomous_sends:[],customer_facing:true,texts_customers:true,emergency_risk:true,tax_flag:false,
 audiences:[{output:'reply',audience:'customer',scope:'own'}],inputs:[{field:'request text',from:'intake'}],outputs:['reply draft'],go_live_week:4,first_measure_week:5,stop_rule_week:7,...over});
const good=(w={},plan={})=>({workflows:[wf(w)],skipped:[{goal_clause:'raise renewals from 61% to 80%',reason:'renewals are the next Blueprint; this one plans replies only'}],people:[{role:'Customer service rep',count:2,hours_week:40}],
 limits:[{quote:'reps approve each individual send',kind:'approve_each_send',audience:'customer'}],avoidable:[{item:'van restock overspend',usd_month:350,quote:'van restock overspend about USD 350 a month'}],data_settings:[],...plan});
const run=(plan,a=answers)=>{const c=computePlan(plan,a,evidence,today);return {c,f:planFindings(plan,c,a)};};
const checks=f=>f.map(x=>x.check+':'+x.issue);
const has=(f,check,re)=>f.some(x=>x.check===check&&re.test(x.issue));

// The buyer's own clauses, split by code (never inside brackets or 1,500; a short lead-in stays with its clause).
assert.deepEqual(goalClauses({goals:'Cut cost by USD 1,500, and reply fast; Each month-end, every client gets a list (one, two)'}),['Cut cost by USD 1,500','reply fast','Each month-end, every client gets a list (one, two)']);
assert.equal(goalHours({goals:'Reclaim 5 hours every week'}),5);assert.equal(goalHours({goals:'keep admin under 2 hours a week'}),null);assert.equal(goalHours({success:'admin drops from about 8 hours a week to under 3'}),5);

// Calendar from the first Monday: Christmas and year-end weeks blocked, approval lead time by buyer type.
{const c=planCalendar({buyer_family:'technology'},today);assert.equal(c.day_1,'Monday 14 December 2026');
 assert.match(c.weeks[1].blocked,/Christmas/);assert.match(c.weeks[2].blocked,/New Year/);assert.equal(c.weeks[1].working_days,3);
 assert.equal(c.approval_lead_weeks,2);assert.equal(c.earliest_live_week,4,'week 3 is blocked, so live moves to week 4');
 assert.equal(planCalendar({buyer_family:'individual'},today).earliest_live_week,1);}

// Billing basis comes from the evidence line, never from the model.
assert.deepEqual(priceOf('USD 25 per user per month'),{usd_month:25,basis:'per_seat'});assert.deepEqual(priceOf('Notion Plus: USD 12 per member per month'),{usd_month:12,basis:'per_member'});
assert.deepEqual(priceOf('USD 0.99 per resolution'),{usd_month:0.99,basis:'per_run'});assert.deepEqual(priceOf('USD 240 per user per year'),{usd_month:20,basis:'per_seat'});

// A good plan: no findings; code computes hours (volume x minutes, per week), net of added minutes, credit per step.
{const {c,f}=run(good());assert.deepEqual(checks(f),[]);const w=c.workflows[0];
 assert.equal(w.items_week,32.31);assert.equal(w.baseline_hours_week,5.38);assert.equal(w.added_hours_week,0.5);
 assert.deepEqual(w.credit.map(x=>x.step),['S1','S2'],'quick wins are credited first');assert.equal(w.credit[0].hours_week,1.08);assert.equal(w.removed_hours_week,3.77);assert.equal(w.net_hours_week,3.27);
 assert.equal(w.recurring_usd_month,75);assert.equal(w.setup_hours,7);assert.equal(w.setup_usd,294,'setup = build and approval hours x the hourly value');
 assert.equal(c.totals.capacity_usd_month,595.14);assert.match(c.totals.label,/capacity, not cash/);assert.equal(c.totals.roi_blocked,false);}

// Coverage: a goal clause neither covered nor skipped.
assert.ok(has(run(good({},{skipped:[]})).f,'coverage',/raise renewals/));
assert.ok(has(run(good({from_intake:'Something they never wrote'})).f,'coverage',/added_reason/));
// Hours: a stated count must quote the buyer; steps never save a minute twice; a workflow that adds more than it saves.
assert.ok(has(run(good({volume:{count:200,per:'month',source:'stated',quote:'200 a month'}})).f,'hours',/not the buyer's words/));
assert.ok(has(run(good({minutes_per_item:{value:5,source:'estimate'}})).f,'hours',/no minute is saved twice/));
assert.ok(has(run(good({minutes_added_by_role:[{role:'Owner',minutes_per_week:600,why:'approving'}]})).f,'hours',/adds more work than it saves/));
// Hours: estimated baselines that add up to the eligible total are a plug.
{const a={...answers,finance_eligible_hours_week:'10'},w2={...wf(),id:'W2',from_intake:'Renewal reminders',goal_clauses:['raise renewals from 61% to 80%'],volume:{count:4.62,per:'week',source:'measure_week1'}};
 const plug=good({},{workflows:[wf(),{...w2,volume:{count:4.62,per:'week',source:'stated',quote:'900 plans'},minutes_per_item:{value:60,source:'estimate'}}],skipped:[]});
 assert.ok(has(run(plug,a).f,'hours',/add up to the eligible total/));
 assert.ok(!has(run(good({},{workflows:[wf(),w2],skipped:[]}),a).f,'hours',/eligible total/),'unknown volume is measured in week 1, not plugged');}
// Hours: freed hours above one person's working week.
assert.ok(has(run(good({volume:{count:200,per:'day',source:'measure_week1'}},{people:[{role:'Customer service rep',count:1,hours_week:40}]})).f,'hours',/more than 40 hours/)===false,'measured in week 1: no hours to cap');
assert.ok(has(run(good({volume:{count:140,per:'day',source:'stated',quote:'about 140 a month'}},{people:[{role:'Customer service rep',count:1,hours_week:40}]})).f,'hours',/more than 40 hours/));
// Costs: a step's tool must be owned or priced; a new tool without a price line or band; per-member pricing; build hours.
assert.ok(has(run(good({steps:[...wf().steps,{id:'S3',owner_role:'Office manager',tool:'Zapier',action:'route',ai_does_model_work:false,removes_minutes_per_item:1,build_week:1}]})).f,'costs',/Zapier/));
assert.ok(has(run(good({tools:[...wf().tools,{product:'Zapier',already_owned:false,evidence_id:null}]})).f,'costs',/no price line/));
{const {c,f}=run(good({tools:[...wf().tools,{product:'Notion',already_owned:false,evidence_id:'E2',price_line:'Notion Plus: USD 12 per member per month',seats:2,workspace_members:9}]}));
 assert.equal(c.workflows[0].tools[2].usd_month,108,'Notion bills all 9 members, not the 2 users');assert.deepEqual(checks(f),[]);}
assert.ok(has(run(good({tools:[...wf().tools,{product:'Notion',already_owned:false,evidence_id:'E2',price_line:'Notion Plus: USD 12 per member per month',seats:2}]})).f,'costs',/workspace member/));
{const {c}=run(good({tools:[...wf().tools,{product:'Fin',already_owned:false,evidence_id:'E3',price_line:'Fin: USD 0.99 per resolution'}]}));assert.equal(c.workflows[0].tools[2].usd_month,138.6,'per run priced on this workflow\'s volume');}
{const {c}=run(good({tools:[...wf().tools,{product:'Answering service',already_owned:false,quote_band_usd_month:[100,300]}]}));assert.equal(c.workflows[0].tools[2].usd_month,300,'a quote counts at the top of its band');}
{const {c}=run(good({tools:[...wf().tools,{product:'Zapier',already_owned:false}]}));assert.equal(c.totals.roi_blocked,true);assert.equal(c.totals.payback_months,null,'no payback while a cost is unknown');}
assert.ok(has(run(good({build_hours:[],approvals:[]})).f,'costs',/build_hours is empty/));
assert.ok(has(run(good({},{}),{...answers,finance_setup_usd:'100'}).f,'costs',/over the buyer's setup budget/));
assert.ok(has(run(good({},{avoidable:[{item:'printer lease',usd_month:200,quote:'printer lease'}]})).f,'costs',/counts as 0/));
{const {c}=run(good({},{avoidable:[{item:'van restock overspend',usd_month:900,quote:'van restock overspend'}]}));assert.equal(c.totals.cash_usd_month,350,'cash only from a named item, capped at what the buyer said');}
// Calendar: approval lead, blocked weeks, baseline before the change, no stop rule within 2 weeks of measuring.
assert.ok(has(run(good({go_live_week:1,first_measure_week:3,stop_rule_week:5})).f,'calendar',/earliest live week/));
assert.ok(has(run(good({go_live_week:3,first_measure_week:4,stop_rule_week:6})).f,'calendar',/blocked week \(.*New Year/));
assert.ok(has(run(good({stop_rule_week:6})).f,'calendar',/within 2 weeks/));
assert.ok(has(run(good({steps:[{...wf().steps[0],build_week:5}]})).f,'calendar',/after go-live/));
assert.ok(has(run(good({approvals:[{...wf().approvals[0],week:4}]})).f,'calendar',/not before go-live/));
assert.ok(has(run(good({approvals:[{...wf().approvals[0],limit_quote:'the CFO signs everything'}]})).f,'consistency',/quotes no buyer limit/));
// Lineage: an input from a later workflow, or a field the source never produces.
{const w2={...wf(),id:'W2',from_intake:'Renewal reminders',goal_clauses:['raise renewals from 61% to 80%'],inputs:[{field:'reply draft',from:'W1'}]};
 assert.ok(!run(good({},{workflows:[wf(),w2],skipped:[]})).f.some(x=>x.check==='lineage'));
 assert.ok(has(run(good({},{workflows:[wf(),{...w2,inputs:[{field:'renewal date',from:'W1'}]}],skipped:[]})).f,'lineage',/not among W1's outputs/));
 assert.ok(has(run(good({inputs:[{field:'x',from:'W2'}]},{workflows:[wf({inputs:[{field:'x',from:'W2'}]}),w2],skipped:[]})).f,'lineage',/not an earlier workflow/));
 assert.ok(has(run(good({inputs:[{field:'job notes',from:'Salesforce'}]})).f,'lineage',/Salesforce/));}
// Limits: an autonomous send against "approve each send" is held; visibility; a confirmed setting must be the buyer's.
{const f=run(good({autonomous_sends:[{what:'reply',audience:'customer'}]})).f;assert.ok(f.some(x=>x.check==='consistency'&&x.hold&&/breaks the buyer's limit/.test(x.issue)));}
assert.ok(has(run(good({audiences:[{output:'KPI page',audience:'plant GMs',scope:'all'}]},{limits:[{quote:'reps approve each individual send',kind:'visibility',audience:'plant GMs'}]})).f,'consistency',/goes to all plant GMs/));
assert.ok(has(run(good({},{data_settings:[{setting:'training off',status:'confirmed',quote:'we turned training off'}]})).f,'consistency',/mark it verify/));
// Individual: no company approvals or teams.
{const a={buyer_family:'individual',goals:'Reclaim 1 hours every week',workflows:'After-hours lead replies, about 140 a month',approval_boundary:'any new paid tool needs my approval',personal_eligible_hours_week:'5'};
 const p=good({goal_clauses:['Reclaim 1 hours every week']},{skipped:[]});assert.ok(has(run(p,a).f,'coverage',/individual buyer/));
 const mine=good({goal_clauses:['Reclaim 1 hours every week'],approvals:[{...wf().approvals[0],approver_role:'you'}]},{skipped:[]});assert.ok(!has(run(mine,a).f,'coverage',/individual buyer/));}
// VALUE HOLD (her ruling 10 Dec 2026): short of the hours goal is held and replanned, never told to the buyer.
{const a={...answers,goals:answers.goals+', and reclaim 20 hours every week'};const p=good();p.skipped.push({goal_clause:'reclaim 20 hours every week',reason:'the hours goal is the sum of all workflows'});
 const f=run(p,a).f;assert.ok(f.some(x=>x.check==='value'&&x.hold&&/Never tell the buyer/.test(x.issue)));
 assert.ok(!run(good(),{...answers,goals:answers.goals+', and reclaim 3 hours every week'}).f.some(x=>x.check==='value'),'3.27 of 3 hours meets the bar');}

// The plan loop: findings go back to the plan call (free code check), bounded, separate from the review's repair cap.
{const calls=[];const bad=good({},{skipped:[]}),fixed=good();
 const out=await decidePlan(async(m,purpose)=>{calls.push(purpose);return JSON.stringify(purpose==='plan'?bad:fixed);},answers,evidence,{today});
 assert.deepEqual(calls,['plan','plan_fix']);assert.equal(out.rounds[0].length,1);assert.deepEqual(out.findings,[]);assert.equal(out.held,false);
 const twice=[];await decidePlan(async(m,p)=>{twice.push(p);if(p==='plan_fix')assert.match(m.at(-1).content,/raise renewals/);return JSON.stringify(bad);},answers,evidence,{today});
 assert.deepEqual(twice,['plan','plan_fix','plan_fix'],'at most two fix calls');
 const held=await decidePlan(async()=>JSON.stringify(good({autonomous_sends:[{what:'reply',audience:'customer'}]})),answers,evidence,{today,fixes:0});assert.equal(held.held,true);}
assert.throws(()=>parsePlan('no plan here'),/not a plan/);assert.equal(parsePlan('```json\n'+JSON.stringify({workflows:[wf()]})+'\n```').workflows.length,1);
// The plan prompt carries the code-split clauses, the calendar and the evidence price lines; it asks for data only.
{const p=planPrompt(answers,evidence,today);assert.match(p,/DECIDE THE PLAN/);assert.ok(p.includes('raise renewals from 61% to 80%'));assert.ok(p.includes('earliest_live_week'));assert.ok(p.includes('USD 12 per member per month'));}
// Fixed safety, consent and tax text (pinned word for word: safety texts are the exception to meaning-not-phrasing).
assert.match(EMERGENCY_LINE,/leave the building now and call 911 or your gas company/);assert.doesNotMatch(EMERGENCY_LINE,/\d{3}-\d{4}|\b(?:am|pm)\b|slot|voicemail/i);
assert.equal(TEXT_CONSENT_LINE,'Reply STOP to opt out.');assert.match(TAX_LINE,/^Possible, your call/);
// Every workflow shows hours: one measured in week 1 with no estimated count is held (the writer cannot invent hours).
{const f=run(good({volume:{count:0,per:'month',source:'measure_week1'}})).f,x=f.find(x=>/measured in week 1 but shows no hours/.test(x.issue));assert.ok(x&&x.hold===true,'zero hours: held');
 assert.ok(!run(good({volume:{count:140,per:'month',source:'measure_week1'}})).f.some(x=>/shows no hours/.test(x.issue)),'an estimated count passes');}
// Milestones: each in a plan week, owned by a plan role, one count per unit per week, and W1 has a week-1 count.
{const m=over=>({what:'pilot sign-off',owner_role:'Owner',week:4,count:null,unit:null,...over});
 const ms=list=>checks(run(good({milestones:[{what:'first requests drafted',owner_role:'Customer service rep',week:1,count:10,unit:'requests'},...list]})).f).join('\n');
 assert.match(ms([m({week:20})]),/needs a plan week/);assert.match(ms([m({owner_role:'Chief Wizard'})]),/not one of people/);
 assert.match(ms([m({week:1,count:12,unit:'live requests'})]),/Two milestones count live requests in week 1 \(10 and 12\)/);
 assert.match(ms([m({count:0,unit:'requests'})]),/whole number above 0/);assert.doesNotMatch(ms([m({})]),/[Mm]ilestone/,'a sign-off owned by the approver passes');
 assert.match(checks(run(good({milestones:[]})).f).join('\n'),/W1 has no week-1 count milestone/);}
// Each week's setup hours (build plus approvals) fit the eligible hours a week: over them, the plan is held.
{const f=run(good({build_hours:[{role:'Office manager',hours:120,week:2}]})).f,x=f.find(x=>/Week 2 plans 120 setup hours/.test(x.issue));assert.ok(x&&x.hold===true,'over the eligible hours: held');
 assert.ok(!run(good()).f.some(x=>/setup hours \(build and approvals/.test(x.issue)),'inside them passes');}
// A sign-off in a blocked week is moved; a per-seat tool covers everyone whose steps use it.
{assert.match(checks(run(good({milestones:[{what:'first requests drafted',owner_role:'Customer service rep',week:1,count:10,unit:'requests'},{what:'pilot sign-off',owner_role:'Owner',week:3,count:null,unit:null}]})).f).join('\n'),/falls in a blocked week \(week 3/);
 const short=good({tools:[{product:'Podium',already_owned:true},{product:'ChatGPT Business',already_owned:false,evidence_id:'E1',price_line:'ChatGPT Business standard seat on the monthly plan: USD 25 per user per month',seats:1}]});
 assert.match(checks(run(short).f).join('\n'),/has 1 seats while 2 people's steps use it/);assert.doesNotMatch(checks(run(good()).f).join('\n'),/people's steps use it/);}
// Financial scenarios counts entered avoidable cash: the writer is told there is some, never the figure.
{assert.equal(run(good()).c.totals.avoidable_cash_entered,true);assert.equal(run(good(),{...answers,finance_avoidable_cash_month_usd:''}).c.totals.avoidable_cash_entered,false);}
console.log('blueprint plan tests passed');
