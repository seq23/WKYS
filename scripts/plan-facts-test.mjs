import assert from 'node:assert/strict';
import {FILL_RULE} from '../server/decided-fills.mjs';
import {DECIDED_RULE} from '../server/decided-facts.mjs';
// The facts sheet (server/plan-facts.mjs), from the free model check of 11 Dec 2026 (10 of 11 saved drafts refused on
// sections that disagree). Each check fails on a real snippet from ~/Work/tasks/wkys-writer-fix.findings.md and passes on
// the fixed text.
import {planDates,calendarFacts,calendarLine,planFacts,dateFindings,evidenceIdFindings,arithmeticFindings,factsFindings,FACTS_RULE,longDate,weekOne,weekLabel} from '../server/plan-facts.mjs';
import {structureFindings} from '../server/blueprint-buyer-read.mjs';
import {writeBlueprint,SAME_FACTS_RULE,planCalendar} from '../server/blueprint-writer.mjs';
import {structurePrompt,PLAN_RULES,TRUE_NORTH} from '../server/assessment-structure.mjs';
import {planPrompt} from '../server/blueprint-plan.mjs';
import {repairSections,parseReview} from '../server/assessment-review.mjs';
import {structureFixtureV3,writerReply,multiAnswersFixture} from './assessment-structure-fixture.mjs';
import {byEvidenceFit} from './replay/saved-drafts.mjs';
import {fixtureAnswers} from './render-fixture-data.mjs';
import {pageOneFor} from '../server/blueprint-plan.mjs';

const today='2026-12-11',rec=(section,fields)=>({[section]:[{workflow_id:'W1',fact_key:'goals',fact_quote:'x',...fields}]});

// Calendar: computed once by the server. Day 1 is the first Monday after the run date (the PDF's week 1).
{const p=planDates(today),c=calendarFacts(today);
 assert.equal(longDate(p.start),'Monday 14 December 2026');
 assert.equal(c.day_30,'Tuesday 12 January 2027','day 30 = day 1 + 29 days, across the year end');
 assert.equal(c.day_60,'Thursday 11 February 2027');assert.equal(c.day_90,'Saturday 13 March 2027');
 assert.equal(c.weeks[2],'week 3: Monday 28 December 2026');
 assert.match(calendarLine(today),/day 30 = Tuesday 12 January 2027/);
 assert.ok(planCalendar(today).includes(calendarLine(today)),'every writer call, repair and check gets the plan dates');}

// 1. Dates: multi-venture "puts the check_at_30_days ... on day 30 (Wednesday 13 January)"; functional day 60 on Friday 12 February.
{const bad=rec('Acceptance and rollback',{check_at_30_days:'On day 30 (Wednesday 13 January), check the sponsor emails since 4 January.'});
 const f=dateFindings(bad,today);assert.equal(f.length,1);assert.match(f[0].issue,/day 30 is Tuesday 12 January 2027/);
 assert.deepEqual(dateFindings(rec('Acceptance and rollback',{check_at_30_days:'On day 30 (Tuesday 12 January), check the sponsor emails since 4 January.'}),today),[]);
 assert.equal(dateFindings(rec('30/60/90 roadmap',{exit_gate:'By day 60, Friday 12 February, the queue is live.'}),today).length,1,'day 60 is 11 February');
 assert.match(dateFindings(rec('First five weeks',{actions:'Send it on Monday 13 January.'}),today)[0].issue,/is a Wednesday/,'a weekday that is not the date\'s');
 assert.deepEqual(dateFindings(rec('30/60/90 roadmap',{exit_gate:'By Tuesday 9 February (day 58): four notes sent on 19 January, 26 January.'}),today),[],'date then (day N) agrees; later dates are other events');
 assert.equal(dateFindings(rec('30/60/90 roadmap',{exit_gate:'By Wednesday 10 February (day 58): four notes sent.'}),today).length,1);
 // A month-end close's own working day is the intake's day, not the plan's (solo, 11 Dec 2026).
 assert.deepEqual(dateFindings(rec('Prioritized opportunities',{acceptance:'all 22 lists go out by the end of working day 1 (Monday 4 January 2027, a year-end close week)'}),today),[]);
 assert.deepEqual(dateFindings(rec('30/60/90 roadmap',{exit_gate:'By Tuesday 12 January (day 30), the 8 January brief reached the VP.'}),today),[]);
 assert.equal(dateFindings(rec('First five weeks',{actions:'Week 3 (Monday 4 January): send the request.'}),today).length,1,'week 3 starts 28 December');
 assert.deepEqual(dateFindings(rec('First five weeks',{actions:'Week 3 (Monday 28 December): send the request.'}),today),[]);}

// 6. Evidence IDs: multi-venture "labels the Claude Pro option '(E2)' ... In the evidence, E2 is ChatGPT Business".
{const ev=[{id:'E1',product:'Notion Business'},{id:'E2',product:'ChatGPT Business'},{id:'E3',product:'Claude Pro'}];
 const bad=rec('Technology alternatives',{option:'Claude Pro individual seat for the Fieldnote editor (E2), billed to Fieldnote',tradeoff:'ChatGPT Business has stronger default training terms at a similar annual seat price on E3, but may carry a seat minimum.'});
 const f=evidenceIdFindings(bad,ev);assert.equal(f.length,2);assert.match(f[0].issue,/cites E2 for Claude Pro.*E2 is ChatGPT Business; Claude Pro is E3/);
 const good=rec('Technology alternatives',{option:'Claude Pro individual seat for the Fieldnote editor (E3), billed to Fieldnote',tradeoff:'ChatGPT Business has stronger default training terms at a similar annual seat price on E2, but may carry a seat minimum.',unknowns_or_assumptions:'E2 and E3 are public pricing pages checked on 6 December 2026.',alternative:'Notion Plus without AI (E1) with the same pull.'});
 assert.deepEqual(evidenceIdFindings(good,ev),[]);
 assert.deepEqual(evidenceIdFindings(rec('Current technology',{use:'Microsoft 365 E5 tenant with ChatGPT Business (E2)'}),[...ev,{id:'E5',product:'Claude Team'}]),[],'a licence tier named E5 is no cite');}

// 2. Arithmetic: champion "4 hours a bid at about 6 RFPs a week ... so about 16 of the 24" written as an equation.
{assert.equal(arithmeticFindings(rec('Prioritized opportunities',{baseline:'4 hours a bid x 6 bids a week = 16 hours a week of the 24 eligible.'})).length,1);
 assert.deepEqual(arithmeticFindings(rec('Prioritized opportunities',{baseline:'4 hours a bid x 6 bids a week = 24 hours a week, all 24 eligible hours.'})),[]);
 assert.equal(arithmeticFindings(rec('Cost assumptions',{recurring_cost:'USD 30 per seat x 80 seats = USD 2,600 a month'})).length,1);
 assert.deepEqual(arithmeticFindings(rec('Cost assumptions',{recurring_cost:'USD 30 per seat x 80 seats = USD 2,400 a month'})),[]);
 assert.deepEqual(arithmeticFindings(rec('Executive summary',{outcome:'900 plans x 19 points = about 171 renewals saved'})),[],'a percentage factor');
 assert.equal(arithmeticFindings(rec('First five weeks',{hours:'4 + 3 + 3 = 12 hours of setup'})).length,1);
 // Codex review of #95: a mixed expression is not judged by its tail, and each factor's own unit decides a percentage.
 assert.deepEqual(arithmeticFindings(rec('Cost assumptions',{recurring_cost:'USD 30 x 2 seats + USD 10 = USD 70 a month'})),[]);
 assert.deepEqual(arithmeticFindings(rec('Acceptance and rollback',{test:'20 cases x 20 percent = 4 cases'})),[]);
 assert.deepEqual(arithmeticFindings(rec('Cost assumptions',{recurring_cost:'USD 10 + 2 seats x USD 30 = USD 70 a month'})),[]);
 // Minutes converted to hours (functional, round 1 of 11 Dec 2026: a false finding before this).
 assert.deepEqual(arithmeticFindings(rec('Prioritized opportunities',{baseline:'485 x 5.5 minutes saved = about 45 hours a week'})),[]);
 assert.equal(arithmeticFindings(rec('Prioritized opportunities',{baseline:'485 x 5.5 minutes saved = about 60 hours a week'})).length,1);
 assert.deepEqual(arithmeticFindings(rec('First five weeks',{hours:'4 + 3 + 3 = 10 hours of setup'})),[]);}

// One finding per section, and the checks ride into the review rounds (structureFindings) with evidence and the date.
{const bad={...rec('Acceptance and rollback',{check_at_30_days:'On day 30 (Wednesday 13 January), check.',stop_rule:'If by day 60 (Friday 12 February) the gate fails, drop it.'})};
 const f=factsFindings(bad,{today});assert.equal(f.length,1);assert.match(f[0].issue,/^Facts sheet \(code check\): .*day 30.*day 60/);
 const s=structureFindings({},bad,null,{evidence:[],today});assert.ok(s.shape.some(x=>/Facts sheet/.test(x.issue)),'the code layer notes a date slip');
 assert.ok(!s.findings.some(x=>/Facts sheet/.test(x.issue)),'a date slip never holds');
 const none=structureFindings({},bad,null);assert.ok(![...none.shape,...none.findings].some(x=>/Facts sheet/.test(x.issue)),'no facts read without the facts input');
 const money=structureFindings({},rec('Cost assumptions',{recurring_cost:'USD 30 per seat x 80 seats = USD 2,600 a month'}),null,{evidence:[],today});
 assert.ok(money.findings.some(x=>/Facts sheet/.test(x.issue)),'money actually wrong reaches the review rounds as a finding that holds');}

// The facts sheet: what the shared sections decided, per workflow, plus the dates and the buyer's own tools.
{const doc=structureFixtureV3(multiAnswersFixture,{n:3}),pf=planFacts(doc.sections,{...multiAnswersFixture,tools:'Microsoft 365 E5'},[{id:'E1',product:'Claude Team'}],today);
 assert.deepEqual(pf.workflows.map(w=>w.workflow_id),['W1','W2','W3']);
 for(const w of pf.workflows){const po=doc.sections['Prioritized opportunities'].find(r=>r.workflow_id===w.workflow_id);assert.equal(w.hours_week,po.hours_week);assert.equal(w.pilot_gate,po.acceptance);assert.equal(w.stop_rule,po.fallback);assert.ok(w.name);}
 assert.equal(pf.tools_already_owned,'Microsoft 365 E5');assert.equal(pf.calendar.day_30,'Tuesday 12 January 2027');}

// Rules written once: the plan rules ride in the structure prompt once; the facts rule replaces the same-facts rule.
// One true north (15 Dec 2026): the plan writer, the section writers and repairs, and the review all carry the same
// rule text, once each, so no writer works to a different bar.
{for(const [name,p] of [['structure',structurePrompt()],['plan',planPrompt({})]])assert.equal(p.split(TRUE_NORTH).length,2,name+' carries the true north once');
 assert.ok(PLAN_RULES.endsWith(TRUE_NORTH));}
{const p=structurePrompt();for(const r of ['GROUNDING RULE','GOALS AS FINISHED WORK RULE','ONE PLACE RULE'])assert.equal(p.split(r).length,2,r+' once');
 assert.ok(p.endsWith(PLAN_RULES));assert.equal(SAME_FACTS_RULE,FACTS_RULE+DECIDED_RULE+FILL_RULE,'the facts rule, the decided rule and the code-fills rule, once each');
 assert.match(p,/first_monday: the one first concrete action for Monday \(a single action/);
 assert.match(p,/comes first in the workflow's Technology alternatives, before any new purchase is priced/);}

// The writer: every part and the finishing call get plan_facts and the facts rule; a part that departs from the facts is
// rewritten (that call only) while the budget lasts; past it, the part is kept and the review rounds carry the finding.
// Only a serious departure (money that does not add up) buys that rewrite; a date slip ships and is noted.
const bad=doc=>{const d=structuredClone(doc);d.sections['Acceptance and rollback'][0].check_at_30_days='On day 30 (Wednesday 13 January), compare against the baseline.';return d;};
{const a=multiAnswersFixture,good=structureFixtureV3(a,{n:3}),calls=[];let partCalls=0;
 const out=await writeBlueprint(async(m,purpose)=>{calls.push([m,purpose]);const sys=m.filter(x=>x.role==='system').map(x=>x.content).join('\n');
  if(/WORKFLOW PART/.test(sys)&&!/failed structure admission: facts sheet/.test(sys)){partCalls++;return writerReply(bad(good),m);}return writerReply(good,m);},' R',JSON.stringify({answers:a}),{left:1},{retryDelayMs:0,today});
 const sys=m=>m.filter(x=>x.role==='system').map(x=>x.content).join('\n');
 assert.equal(calls.filter(([m])=>/failed structure admission: facts sheet/.test(sys(m))).length,0,'a date slip buys no rewrite');assert.match(JSON.parse(out.raw).sections['Acceptance and rollback'][0].check_at_30_days,/Wednesday 13 January/,'it ships as written');
 const part=calls.find(([m])=>/WORKFLOW PART/.test(sys(m)))[0],fin=calls.find(([m])=>/FINISHING PART/.test(sys(m)))[0];
 for(const m of [part,fin]){assert.ok(sys(m).includes(FACTS_RULE));assert.equal(JSON.parse(m[1].content).plan_facts.calendar.day_30,'Tuesday 12 January 2027');}
}
{const a=multiAnswersFixture,good=structureFixtureV3(a,{n:3}),calls=[],sys=m=>m.filter(x=>x.role==='system').map(x=>x.content).join('\n');
 const wrong=doc=>{const d=structuredClone(doc);d.sections['Acceptance and rollback'][0].check_at_30_days='Seats: USD 30 per seat x 80 seats = USD 2,600 a month.';return d;};
 const out=await writeBlueprint(async(m,purpose)=>{calls.push([m,purpose]);return writerReply(/WORKFLOW PART/.test(sys(m))&&!/failed structure admission: facts sheet/.test(sys(m))?wrong(good):good,m);},' R',JSON.stringify({answers:a}),{left:1},{retryDelayMs:0,today});
 const rewrite=calls.filter(([m])=>/failed structure admission: facts sheet/.test(sys(m)));
 assert.equal(rewrite.length,1,'the departing part is rewritten once');assert.equal(rewrite[0][1],'repair');assert.match(sys(rewrite[0][0]),/USD 2,600/);
 assert.equal(out.repairs,1);assert.doesNotMatch(JSON.parse(out.raw).sections['Acceptance and rollback'][0].check_at_30_days,/2,600/,'the rewritten part is used');}
{const a=multiAnswersFixture,good=structureFixtureV3(a,{n:3}),calls=[];
 const out=await writeBlueprint(async(m,purpose)=>{calls.push(purpose);const sys=m.filter(x=>x.role==='system').map(x=>x.content).join('\n');return writerReply(/WORKFLOW PART/.test(sys)?bad(good):good,m);},' R',JSON.stringify({answers:a}),{left:0},{retryDelayMs:0,today});
 assert.ok(!calls.includes('repair'),'no budget: no rewrite');assert.match(JSON.parse(out.raw).sections['Acceptance and rollback'][0].check_at_30_days,/Wednesday 13 January/,'kept for the review rounds');
 assert.ok(factsFindings(JSON.parse(out.raw).sections,{today}).length,'and the review rounds still see it');}

// C4: the writer's facts sheet carries page 1, worked out in code from the order's own v7 answers (pageOneFor), so every
// part restates the same three figures the Blueprint volume prints.
{const a=fixtureAnswers,good=structureFixtureV3(a,{n:3}),calls=[];
 await writeBlueprint(async m=>{calls.push(m);return writerReply(good,m);},' R',JSON.stringify({answers:a}),{left:0},{retryDelayMs:0,today});
 const sys=m=>m.filter(x=>x.role==='system').map(x=>x.content).join('\n'),part=calls.find(m=>/WORKFLOW PART/.test(sys(m)));
 const p1=JSON.parse(part[1].content).plan_facts.page_one,want=pageOneFor(a,good.sections);
 assert.ok(p1&&p1.tiles.hours_week>0,'the writer gets page 1 on the facts sheet');
 assert.equal(p1.tiles.hours_week,want.tiles.hours_week);assert.equal(p1.tiles.tile2.usd_year,want.tiles.tile2.usd_year);assert.equal(p1.tiles.tile3.metric,want.tiles.tile3.metric);}

// The repair receives the facts sheet and the rule to rewrite disagreeing sections to it.
{const a=multiAnswersFixture,doc=structureFixtureV3(a,{n:3});let seen=null;
 try{await repairSections(async m=>{seen=m;throw Error('captured');},doc,{version:1,verdict:'fail',findings:[{section:'Acceptance and rollback',issue:'day 30 differs'}]},a,[],today);}catch{}
 assert.ok(seen[0].content.includes(FACTS_RULE));assert.equal(JSON.parse(seen[1].content).plan_facts.calendar.day_30,'Tuesday 12 January 2027');}

// The replay tries first the saved evidence order whose IDs match the products the draft cites beside them.
{const draft={shared:{doc:{sections:rec('Technology alternatives',{option:'Claude Pro seat (E2) or ChatGPT Business (E3)'})}},byWorkflow:{}};
 const o1=[{id:'E1',product:'Notion Business'},{id:'E2',product:'ChatGPT Business'},{id:'E3',product:'Claude Pro'}],o2=[{id:'E1',product:'Notion Business'},{id:'E2',product:'Claude Pro'},{id:'E3',product:'ChatGPT Business'}];
 assert.deepEqual(byEvidenceFit(draft,[o1,o2]),[o2,o1]);assert.deepEqual(byEvidenceFit(draft,[o2,o1]),[o2,o1]);}

// A check reply whose issue lists contradictions on separate lines is read, not refused whole; other control characters are.
{const r=parseReview(JSON.stringify({version:1,verdict:'fail',findings:[{section:'Global',issue:'Two contradictions:\n(1) day 30 differs.\n(2) seats differ.'}]}));
 assert.equal(r.findings[0].issue,'Two contradictions: (1) day 30 differs. (2) seats differ.');
 assert.throws(()=>parseReview(JSON.stringify({version:1,verdict:'fail',findings:[{section:'Global',issue:'Bell \u0007 character in the issue'}]})),/Invalid assessment review finding/);}

// Week 1 is the first Monday after the Blueprint's Central-time date (never the delivery day), across a clock change and a year end.
{const lab=p=>weekLabel(weekOne(p),1);
 assert.equal(lab('2026-12-06T02:30:00Z'),'Week of Mon 7 Dec','Saturday evening in Central');
 assert.equal(lab('2026-12-07T03:00:00Z'),'Week of Mon 7 Dec','Sunday 21:00 Central (Monday in UTC) is still Monday 7 Dec');
 assert.equal(lab('2026-12-07T15:00:00Z'),'Week of Mon 14 Dec','a Monday delivery starts the following Monday, never the delivery day');
 assert.equal(lab('2026-12-08T15:00:00Z'),'Week of Mon 14 Dec','a Tuesday starts the next Monday');
 assert.equal(lab('2026-11-01T12:00:00Z'),'Week of Mon 2 Nov','the clock-change Sunday');
 assert.equal(weekLabel(weekOne('2026-03-07T12:00:00Z'),2),'Week of Mon 16 Mar','across the spring clock change');
 assert.equal(weekLabel(weekOne('2026-12-22T15:00:00Z'),2),'Week of Mon 4 Jan 2027','a new year names its year');
 assert.equal(weekOne('not a date'),null);assert.equal(weekOne(undefined),null);}

console.log('PLAN_FACTS_PASS calendar computed once, dates, evidence IDs and equations checked in code, facts sheet in every part, finishing call and repair, rules written once');
