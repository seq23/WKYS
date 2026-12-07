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
// Days: past 90, and past the roadmap row's own window.
{const d=fresh();d.sections['Build specifications'][0].steps+=' Review again on day 120.';assert.ok(refusal(d)?.findings.some(f=>/day 120/.test(f.issue)),'day 120 is refused');}
{const d=fresh();const r=d.sections['30/60/90 roadmap'].find(x=>x.window==='30');r.action+=' Finish by day 45.';assert.ok(refusal(d)?.findings.some(f=>/window 30 names day 45/.test(f.issue)),'a 30-day row naming day 45 is refused');}
// Seats: one workflow names two different seat counts.
{const d=fresh();d.sections['Cost assumptions'][0].unknowns_or_assumptions='Assumes 3 seats.';d.sections['Build specifications'][0].steps+=' Buy 5 licences.';assert.ok(refusal(d)?.findings.some(f=>/different seat or licence counts/.test(f.issue)),'3 seats against 5 licences is refused');}
// Hours: a workflow's hours-a-week figure must be its hours_week (or a range containing it); the sum must stay inside the eligible hours entered.
{const d=fresh();d.sections['Architecture'][0].data_flow+=' This frees 9 hours a week.';assert.ok(refusal(d)?.findings.some(f=>/says 9 hours a week/.test(f.issue)),'9 hours a week against hours_week 2 is refused');}
{const d=fresh();d.sections['Architecture'][0].data_flow+=' This frees 5-8 hours a week.';assert.ok(refusal(d)?.findings.some(f=>/says 5-8 hours a week/.test(f.issue)),'out-of-range 5-8 hours a week against hours_week 2 is refused');}
{const d=fresh();d.sections['Architecture'][0].data_flow+=' This frees 2 hours a week.';assert.equal(refusal(d),null,'the workflow\'s own hours_week is accepted');}
{const d=fresh();d.sections['Prioritized opportunities'][0].hours_week='3';
 for(const phrase of ['2–4 hours a week','2-4 hrs per week','2 to 4 hours a week','2–4 hrs/wk']){
  const c=structuredClone(d);c.sections['Architecture'][0].data_flow+=' Expect '+phrase+' once live.';
  assert.equal(refusal(c),null,'3 hrs/wk inside '+phrase+' is accepted');
 }}
{const d=fresh();for(const r of d.sections['Prioritized opportunities'])r.hours_week='11';assert.ok(refusal(d)?.findings.some(f=>/adds up to 44 hours a week, more than the 40/.test(f.issue)),'44 planned hours against 40 eligible is refused');}
assert.deepEqual(dollarAmounts('$1,500 and $2.5k and $52,000.00'),[150000,250000,5200000],'dollar amounts parse to cents');
assert.ok(allowedFigures({finance_setup_usd:'2000'}).dollars.has(200000),'a bare number in a money field counts as dollars');

// Field shapes: hours_week a plain number, ai_work opens with an AI verb, team_roles a role list.
{const d=fresh();d.sections['Prioritized opportunities'][0].hours_week='about 3';assert.throws(()=>parseStructure(JSON.stringify(d),answers),/hours_week must be a plain number/);}
{const d=fresh();d.sections['AI workforce blueprint'][0].ai_work='Uses COUNTIFS to flag duplicates in the sheet for the owner.';assert.throws(()=>parseStructure(JSON.stringify(d),answers),/ai_work must start with one of Drafts/);}
{const d=fresh();d.sections['Executive summary'][0].team_roles='Owner; owner';assert.throws(()=>parseStructure(JSON.stringify(d),answers),/team_roles must list/);}

// Money: Financial scenarios is built from the plan's own hours (4 workflows x 2 = 8 a week), never the 40 entered.
// Expectation changed 6 Dec 2026 (money fix): the cost is the plan's own Cost assumptions, not the 10,000 / 500 budget, so
// the losing case is built from a plan that prices 10,000 one-time and 500 a month (2 seats at 250, source E1).
{const d=fresh();d.sections['Cost assumptions'][0].setup_cost='USD 10,000: build and training package, source E1';d.sections['Cost assumptions'][0].recurring_cost='USD 500 a month: 2 seats at USD 250 each, source E1';
 const planned=withPlanFromSections(answers,d.sections);assert.equal(planned.plan_hours_week,'8.00');assert.equal(planned.plan_setup_usd,'10000.00');assert.equal(planned.plan_recurring_usd,'500.00');
 const base=calculateFinancialModel(planned).scenarios.find(s=>s.name==='base');assert.equal(base.annual_freed_hours_hundredths,8*52*50,'base hours = 8 a week x 52 x 50%');
 assert.equal(base.annual_capacity_value_cents,8*52*50*50,'base value = plan hours x your hourly value');
 const block=renderFinancialModel(planned);assert.match(block,/Hours the planned workflows free, used below: 8 hours\/week\./);
 assert.match(block,/Plain verdict: at these figures the plan does not pay for itself in year one/,'a loss even counting staff time says so plainly');
 assert.match(block,/In plain words: this case loses cash in year one\./,'each losing scenario says so plainly');}
{const rich={...answers,finance_hourly_value_usd:'500'};const block=renderFinancialModel(withPlanHours(rich,800n));assert.match(block,/Plain verdict: no cash comes back in year one/,'a time-only return says so plainly');}
{const capped=calculateFinancialModel({...answers,plan_hours_week:'90'});assert.equal(capped.modeled_hours_week_hundredths,4000,'plan hours never exceed the eligible hours entered');}
console.log('Blueprint consistency and money reconciliation checks passed.');
