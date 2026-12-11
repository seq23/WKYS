import assert from 'node:assert/strict';
// The date, evidence and arithmetic checks (server/plan-facts.mjs), from the free model check of 11 Dec 2026 (10 of 11
// saved drafts refused on sections that disagree). Each check fails on a real snippet from
// ~/Work/tasks/wkys-writer-fix.findings.md and passes on the fixed text. Decide first (11 Dec 2026): they run inside
// server/blueprint-prose.mjs proseFindings against the approved plan (scripts/blueprint-prose-test.mjs); the facts sheet
// they once matched is replaced by that plan.
import {planDates,calendarFacts,calendarLine,dateFindings,evidenceIdFindings,arithmeticFindings,longDate} from '../server/plan-facts.mjs';
import {overviewPrompt,partPrompt} from '../server/blueprint-writer.mjs';
import {PLAN_RULE} from '../server/blueprint-prose.mjs';
import {structurePrompt,PLAN_RULES} from '../server/assessment-structure.mjs';
import {repairSections,parseReview} from '../server/assessment-review.mjs';
import {structureFixtureV3,multiAnswersFixture,fixtureApproved} from './assessment-structure-fixture.mjs';
import {byEvidenceFit} from './replay/saved-drafts.mjs';
import {rowMovesOn,namedWorkflowCodes,checkedDates} from '../server/assessment-pdf.mjs';

const today='2026-12-11',rec=(section,fields)=>({[section]:[{workflow_id:'W1',fact_key:'goals',fact_quote:'x',...fields}]});

// Calendar: computed once by the server. Day 1 is the first Monday after the run date (the PDF's week 1).
{const p=planDates(today),c=calendarFacts(today);
 assert.equal(longDate(p.start),'Monday 14 December 2026');
 assert.equal(c.day_30,'Tuesday 12 January 2027','day 30 = day 1 + 29 days, across the year end');
 assert.equal(c.day_60,'Thursday 11 February 2027');assert.equal(c.day_90,'Saturday 13 March 2027');
 assert.equal(c.weeks[2],'week 3: Monday 28 December 2026');
 assert.match(calendarLine(today),/day 30 = Tuesday 12 January 2027/);
 for(const p of [overviewPrompt(['W1'],'owner',false,today),partPrompt(['W1'],1,today)])assert.ok(p.includes(calendarLine(today)),'every writer call gets the plan dates');}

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

// Rules written once: the plan rules ride in the structure prompt once.
{const p=structurePrompt();for(const r of ['GROUNDING RULE','GOALS AS FINISHED WORK RULE','ONE PLACE RULE'])assert.equal(p.split(r).length,2,r+' once');
 assert.ok(p.endsWith(PLAN_RULES));
 assert.match(p,/first_monday: the one first concrete action for Monday \(a single action/);
 assert.match(p,/comes first in the workflow's Technology alternatives, before any new purchase is priced/);}

// The repair receives the approved plan and the rule to rewrite disagreeing sections to it.
{const a=multiAnswersFixture,doc=structureFixtureV3(a,{n:3}),approved=fixtureApproved(doc,a,today);let seen=null;
 try{await repairSections(async m=>{seen=m;throw Error('captured');},doc,{version:1,verdict:'fail',findings:[{section:'Acceptance and rollback',issue:'day 30 differs'}]},a,[],today,approved);}catch{}
 assert.ok(seen[0].content.includes(PLAN_RULE)&&seen[0].content.includes(calendarLine(today)));assert.match(seen[0].content,/rewrite them to approved_plan, never to a third version/);
 const plan=JSON.parse(seen[1].content).approved_plan;assert.equal(plan.calendar.day_1,'Monday 14 December 2026');assert.deepEqual(plan.workflows.map(w=>w.id),['W1','W2','W3']);}

// The replay tries first the saved evidence order whose IDs match the products the draft cites beside them.
{const draft={shared:{doc:{sections:rec('Technology alternatives',{option:'Claude Pro seat (E2) or ChatGPT Business (E3)'})}},byWorkflow:{}};
 const o1=[{id:'E1',product:'Notion Business'},{id:'E2',product:'ChatGPT Business'},{id:'E3',product:'Claude Pro'}],o2=[{id:'E1',product:'Notion Business'},{id:'E2',product:'Claude Pro'},{id:'E3',product:'ChatGPT Business'}];
 assert.deepEqual(byEvidenceFit(draft,[o1,o2]),[o2,o1]);assert.deepEqual(byEvidenceFit(draft,[o2,o1]),[o2,o1]);}

// A check reply whose issue lists contradictions on separate lines is read, not refused whole; other control characters are.
{const r=parseReview(JSON.stringify({version:1,verdict:'fail',findings:[{section:'Global',issue:'Two contradictions:\n(1) day 30 differs.\n(2) seats differ.'}]}));
 assert.equal(r.findings[0].issue,'Two contradictions: (1) day 30 differs. (2) seats differ.');
 assert.throws(()=>parseReview(JSON.stringify({version:1,verdict:'fail',findings:[{section:'Global',issue:'Bell \u0007 character in the issue'}]})),/Invalid assessment review finding/);}

// Coordinator's buyer read of the champion replay (11 Dec 2026), for every buyer's PDF:
// (1) a table row that fits a fresh page moves on whole instead of splitting; only a row taller than a page splits.
{assert.equal(rowMovesOn(350,300,30),true,'a 300-point row with 272 points left moves to the next page');
 assert.equal(rowMovesOn(500,300,30),false,'it stays when it fits');assert.equal(rowMovesOn(500,900,30),false,'a row taller than a page starts here and splits');}
// (2) a workflow name ending in the word after its code is not doubled.
{const names={W1:'RFP spec extraction to the bid checklist'};
 assert.equal(namedWorkflowCodes('Needs: W1 checklist rows',names),'Needs: RFP spec extraction to the bid checklist rows');
 assert.equal(namedWorkflowCodes('Needs: W1 log rows',names),'Needs: RFP spec extraction to the bid checklist log rows');}
// (3) a tool data rule's check date prints as the date it was checked, never as a bare date that reads as a deadline.
{assert.equal(checkedDates('Check the data settings page before the first live bid (11 December 2026).'),'Check the data settings page before the first live bid (rule checked 11 December 2026).');
 assert.equal(checkedDates('Go live on Monday 4 January.'),'Go live on Monday 4 January.');}

console.log('PLAN_FACTS_PASS calendar computed once, dates, evidence IDs and equations checked in code, approved plan in every repair, rules written once');
