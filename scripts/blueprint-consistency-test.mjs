import assert from 'node:assert/strict';
// Writer quality v2 (6 Dec 2026): cross-section consistency and money reconciliation are checked in code.
import {structureFixtureV3,multiAnswersFixture} from './assessment-structure-fixture.mjs';
import {parseStructure} from '../server/assessment-structure.mjs';
import {consistencyIssues,allowedFigures,dollarAmounts} from '../server/blueprint-consistency.mjs';
import {validateAssessmentQuality} from '../server/assessment-qa.mjs';
import {renderFinancialModel,withPlanHours,withPlanFromSections} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';

const answers={...multiAnswersFixture,finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'0',finance_setup_usd:'10000',finance_recurring_usd:'500'};
const fresh=()=>structureFixtureV3(answers,{n:4});
const refusal=doc=>{try{validateAssessmentQuality(doc,answers,[]);return null;}catch(e){return e;}};

// The fixture is consistent and admitted.
assert.equal(refusal(fresh()),null,'a consistent Blueprint is admitted');

// Roles: an owner outside team_roles, and a Build owner that differs from the workflow's owner.
{const d=fresh();d.sections['Ownership transfer'][1].owner='Somebody else';const e=refusal(d);
 assert.match(e?.message||'',/CROSS_SECTION_CONFLICT: .*Ownership transfer/,'an owner not in team_roles is refused');
 assert.ok(e.findings.some(f=>f.section==='Ownership transfer'&&/owner must be exactly one name from Executive summary team_roles/.test(f.issue)),'the finding names the field');}
{const d=fresh();const roles=d.sections['Executive summary'][0].team_roles;d.sections['Executive summary'][0].team_roles=roles+'; Bookkeeper';d.sections['Acceptance and rollback'][0].owner='Bookkeeper';
 assert.match(refusal(d)?.message||'',/CROSS_SECTION_CONFLICT/,'a second owner for one workflow is refused');}
// Prose mentions of days, seats, and weekly hours are judged by Gemini independent review, not prose regexes;
// structured arithmetic totals (hours_week sum <= eligibleHours, First five weeks hours <= eligibleHours) stay enforced.
{const d=fresh();d.sections['Build specifications'][0].steps+=' Review again on day 120 with 5 licences freeing 9 hours a week.';assert.equal(refusal(d),null,'prose days/seats/hours admitted by deterministic code');}
{const d=fresh();for(const r of d.sections['Prioritized opportunities'])r.hours_week='11';assert.ok(refusal(d)?.findings.some(f=>/adds up to 44 hours a week, more than the 40/.test(f.issue)),'44 planned hours against 40 eligible is refused');}
{const d=fresh();d.sections['First five weeks'][1].hours='45';assert.ok(refusal(d)?.findings.some(f=>/week 2 plans 45 hours, more than the 40/.test(f.issue)),'First five weeks hours > eligibleHours is refused');}
// Week 1 is the one setup (frozen design v7 PD116, about one to two working days): its hours are setup time, never
// judged against the weekly eligible hours.
{const d=fresh();d.sections['First five weeks'][0].hours='45';assert.ok(!(refusal(d)?.findings||[]).some(f=>/week 1 plans/.test(f.issue)),'week 1, the one setup, may exceed the weekly eligible hours by the setup');}
{const d=fresh();d.sections['First five weeks'][0].hours='200';assert.ok(refusal(d)?.findings.some(f=>/week 1 plans 200 hours/.test(f.issue)),'week 1 is still bounded: eligible hours plus at most two working days of setup');}
assert.deepEqual(dollarAmounts('$1,500 and $2.5k and $52,000.00'),[150000,250000,5200000],'dollar amounts parse to cents');
assert.ok(allowedFigures({finance_setup_usd:'2000'}).dollars.has(200000),'a bare number in a money field counts as dollars');

// Field shapes: hours_week a plain number, team_roles a role list; ai_work wording (including US spelling "Summarizes ...") is admitted.
{const d=fresh();d.sections['Prioritized opportunities'][0].hours_week='about 3';assert.throws(()=>parseStructure(JSON.stringify(d),answers),/hours_week must be a plain number/);}
{const d=fresh();d.sections['AI workforce blueprint'][0].ai_work='Summarizes weekly invoice notes for the owner before Friday review.';assert.equal(refusal(d),null,'US spelling Summarizes in ai_work is admitted');}
{const d=fresh();d.sections['Executive summary'][0].team_roles='Owner; owner';assert.throws(()=>parseStructure(JSON.stringify(d),answers),/team_roles must list/);}

// Money: Financial scenarios is built from the plan's own hours (4 workflows x 2 = 8 a week), never the 40 entered.
// Expectation changed 6 Dec 2026 (money fix): the cost is the plan's own Cost assumptions, not the 10,000 / 500 budget, so
// the losing case is built from a plan that prices 10,000 one-time and 500 a month (2 seats at 250, source E1).
{const d=fresh();d.sections['Cost assumptions'][0].setup_cost='USD 10,000: build and training package, source E1';d.sections['Cost assumptions'][0].recurring_cost='USD 500 a month: 2 seats at USD 250 each, source E1';
 const planned=withPlanFromSections(answers,d.sections);assert.equal(planned.plan_hours_week,'8.00');assert.equal(planned.plan_setup_usd,'10000.00');assert.equal(planned.plan_recurring_usd,'500.00');
 const base=calculateFinancialModel(planned).scenarios.find(s=>s.name==='base');assert.equal(base.annual_freed_hours_hundredths,8*52*50,'base hours = 8 a week x 52 x 50%');
 assert.equal(base.annual_capacity_value_cents,8*52*50*50,'base value = plan hours x your hourly value');
 // A new order (wording 4) states the plan's 8 hours and never a payback or pay-for-itself verdict.
 {const w4=renderFinancialModel(planned);assert.match(w4,/planned workflows free \(Prioritized opportunities\): 8 hours\./);assert.doesNotMatch(w4,/pay for itself|payback|\bROI\b/i);}
 // The legacy wording (stored blocks only) keeps its own lines.
 const block=renderFinancialModel(planned,{wording:3});assert.match(block,/Hours the planned workflows free, used below: 8 hours\/week\./);
 assert.match(block,/Plain verdict: at these figures the plan does not pay for itself in year one/,'a loss even counting staff time says so plainly');
 // Wording 2 (buyer read 10 Dec 2026): with no avoidable cash entered, the return is said once to be freed time, not cash,
 // and no case prints a -100% cash ROI or a loss line.
 const sc=calculateFinancialModel(planned).scenarios;assert.ok(sc.every(s=>!s.annual_avoidable_cash_cents&&s.year_one_net_cash_cents<0),'fixture: no cash, every case short');
 assert.equal(block.split('\n').filter(l=>/freed time, not cash/i.test(l)).length,1,'the return is said once to be staff time');
 assert.doesNotMatch(block,/-100(\.00)?%|cash ROI[^:\n]*:/,'no -100% cash ROI line');
 assert.doesNotMatch(block,/loses cash/,'no per-case loss line');
 assert.equal((renderFinancialModel(planned,{wording:1}).match(/In plain words: this case loses cash in year one\./g)||[]).length,sc.length,'wording 1, frozen for published Blueprints, still says it per case');}
{const rich={...answers,finance_hourly_value_usd:'500'};const block=renderFinancialModel(withPlanHours(rich,800n),{wording:3});assert.match(block,/Plain verdict: no cash comes back in year one/,'a time-only return says so plainly');}
{const capped=calculateFinancialModel({...answers,plan_hours_week:'90'});assert.equal(capped.modeled_hours_week_hundredths,4000,'plan hours never exceed the eligible hours entered');}
console.log('Blueprint consistency and money reconciliation checks passed.');
