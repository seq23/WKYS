import assert from 'node:assert/strict';
// Money fix (6 Dec 2026, a buyer read of a $0-new-cost plan: "COST $2,160 in year one", "-100.00%" x3, "loses cash" x3,
// "1 hours/week"). Every figure is the plan's own cost (Cost assumptions); the budget is only a ceiling.
import {parseCostField,costFieldIssue,planCostFromSections,planCostFromReport,withPlanFromSections,withPlanFromReport,renderFinancialModel,attachFinancialModel,financialInputSnapshot,financialVerdict,FINANCIAL_PLACEHOLDER,pageOneFigures} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {parseStructure,renderStructure,structurePrompt} from '../server/assessment-structure.mjs';
import {assessmentResearch,validateResearchCosts,evidenceClaimMap} from '../server/assessment-research.mjs';
import {withoutCitedPrices} from '../server/assessment-qa.mjs';
import {hash,catalog} from '../server/commercial.mjs';
import {structureFixtureV3,structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';

// 1. One shape per cost field.
assert.deepEqual(parseCostField('None: uses tools you already pay for'),{kind:'none',cents:0,why:'uses tools you already pay for'});
assert.deepEqual(parseCostField('USD 1,200: onboarding package, source E2'),{kind:'usd',cents:120000,monthly:false,what:'onboarding package',source:'E2'});
assert.deepEqual(parseCostField('USD 40 a month: 2 seats at USD 20 each, source E1'),{kind:'usd',cents:4000,monthly:true,what:'2 seats at USD 20 each',source:'E1'});
assert.deepEqual(parseCostField('Quote needed: e-signature plan for 22 clients'),{kind:'quote',what:'e-signature plan for 22 clients'});
for(const bad of ['Unknown','Unknown pending scope','E3: ChatGPT Business standard seat on the annual plan: USD 20 per user per month','USD 0: nothing, source E1','USD 20 a month: seat','$20 a month: seat, source E1','None: x','Quote needed: ?',' None: uses tools you already pay for',undefined])
 assert.equal(parseCostField(bad),null,'refused: '+bad);
assert.match(costFieldIssue('USD 20 a month: seat for one user, source E1','setup_cost'),/one-time/,'a monthly amount in setup_cost is refused');
assert.match(costFieldIssue('USD 20: seat for one user, source E1','recurring_cost'),/a month/,'a one-time amount in recurring_cost is refused');
assert.equal(costFieldIssue('USD 20 a month: seat for one user, source E1','recurring_cost'),null);
// A purchase priced on request riding on another tool's record (decided-fills, 19 Dec 2026): a Quote needed tail.
assert.deepEqual(parseCostField('USD 40 a month: 2 seats at USD 20 each, source E1; Quote needed: 1 Coupler.io seat for You (priced on request)'),{kind:'usd',cents:4000,monthly:true,what:'2 seats at USD 20 each',source:'E1',also:['1 Coupler.io seat for You (priced on request)']});
// A None record may carry an extra purchase (the record's own part buys nothing new; the extra tool does, 19 Dec 2026).
assert.deepEqual(parseCostField('None: uses tools you already pay for; Quote needed: 1 Coupler.io seat'),{kind:'none',cents:0,why:'uses tools you already pay for',also:['1 Coupler.io seat']});
// A second priced tool (her ruling 19 Dec 2026): a Plus tail, counted in the total; a malformed Plus tail is no shape at all.
assert.equal(planCostFromSections({'Cost assumptions':[{workflow_id:'W1',setup_cost:'None: nothing one-time is bought here.',recurring_cost:'USD 40 a month: 2 seats, source E1; Plus USD 20 a month: 1 Notion seat, source E2'}]}).recurring_cents,6000);
assert.equal(parseCostField('USD 40 a month: 2 seats, source E1; Plus USD twenty: Notion'),null);
assert.match(costFieldIssue('USD 40 a month: 2 seats, source E1; Plus USD 20: 1 Notion seat, source E2','recurring_cost')||'',/Plus USD <amount> a month/,'a one-time Plus amount in recurring_cost is refused');
assert.match(costFieldIssue('USD 40 a month: 2 seats, source E1; Quote needed: Coupler.io at USD 49 a month','recurring_cost')||'',/priced on request/,'a figure in a tail is refused');
assert.deepEqual(planCostFromSections({'Cost assumptions':[{workflow_id:'W1',setup_cost:'None: nothing one-time is bought here.',recurring_cost:'USD 40 a month: 2 seats, source E1; Quote needed: 1 Coupler.io seat (priced on request)'}]}).quotes,['W1 monthly: 1 Coupler.io seat (priced on request)']);

// 2. The structure validator refuses any other shape (so the writer's repair loop fixes it); v1/v2 publications keep theirs.
const money=id=>({...answersFixture,...Object.fromEntries(Object.entries(profileAnswers(profileById(id))).filter(([k])=>k.startsWith('finance_')))});
const solo=money('buyer-solo'),owner=money('buyer-owner');
const doc=()=>structureFixtureV3(answersFixture);
{const d=doc(solo);assert.doesNotThrow(()=>parseStructure(JSON.stringify(d),solo));
 for(const v of ['Unknown','E3: ChatGPT Business standard seat on the annual plan: USD 20 per user per month']){const x=structuredClone(d);x.sections['Cost assumptions'][0].recurring_cost=v;
  assert.throws(()=>parseStructure(JSON.stringify(x),solo),/recurring_cost must be exactly one of: "None: /,'refused in v3: '+v);}
 assert.doesNotThrow(()=>parseStructure(JSON.stringify(structureFixture()),answersFixture),'a v1 document keeps Unknown');}
{const p=structurePrompt();assert.match(p,/Quote needed: <what has to be quoted, with the seats or units the plan needs> \(priced on request\)/);assert.doesNotMatch(p,/planning band|\$\d[\d,]*–\$?\d/,'no planning band or price range reaches the writer (quote-only tools are priced on request)');assert.match(p,/optional upgrade the plan does not need .* never goes in a cost field/);assert.match(p,/budget ceiling, never a cost/);assert.doesNotMatch(p,/written as Unknown only/);}

// 3. A $0-new-cost plan (the solo buyer: tools she already pays for).
const zeroDoc=doc(solo);
{const a=withPlanFromSections(solo,zeroDoc.sections);assert.equal(a.plan_setup_usd,'0.00');assert.equal(a.plan_recurring_usd,'0.00');
 const m=calculateFinancialModel(a),b=m.scenarios.find(s=>s.name==='base');
 assert.equal(m.cost_source,'plan');assert.equal(b.year_one_total_cost_cents,0,'the budget is never the cost');assert.equal(b.upfront_cost_cents,0);
 const block=renderFinancialModel(a,{wording:3});
 assert.match(block,/it needs no new spending: nothing in the plan has to be bought/);
 assert.match(block,/^Plain verdict: nothing new has to be bought; the only cost is your own time to set it up, and the return is the estimated [\d,]+ hours? a year it frees/m);
 // A cash ROI, where the block states one (wording 2 drops it when no avoidable cash was entered), is not applicable.
 const roi=block.split('\n').filter(l=>/cash ROI[^:]*:/i.test(l)&&!/^Cash ROI =/.test(l));
 assert.ok(roi.every(l=>/cash ROI[^:]*: not applicable: nothing to buy\. Cash payback: not applicable: nothing to buy\./i.test(l)),'any cash ROI line says not applicable');
 assert.ok(roi.length===3||(m.scenarios.every(s=>!s.annual_avoidable_cash_cents)&&/freed time, not cash/.test(block)),'each case says not applicable, or the block says once the return is staff time');
 assert.doesNotMatch(block,/-100|loses cash|not recovered in cash|does not pay for itself/);
 assert.match(block,new RegExp(`Within the budget you entered: \\$${Number(solo.finance_setup_usd).toLocaleString('en-US')}\\.00 setup and \\$${Number(solo.finance_recurring_usd).toLocaleString('en-US')}\\.00 a month\\.`));
 assert.doesNotMatch(block,/Total one-time investment/,'the budget is never shown as a cost');}

// 1 + 3. A priced plan keeps today's honest wording, and the budget is checked as a ceiling.
const priced=(a,setup,monthly)=>{const d=doc(a);d.sections['Cost assumptions'][0].setup_cost=setup;d.sections['Cost assumptions'][0].recurring_cost=monthly;return d;};
{const d=priced(owner,'USD 9,000: build and training package, source E2','USD 40 a month: 2 seats at USD 20 each, source E1');
 const a=withPlanFromSections(owner,d.sections),m=calculateFinancialModel(a),b=m.scenarios.find(s=>s.name==='base');
 assert.equal(b.upfront_cost_cents,900000);assert.equal(b.monthly_incremental_cost_cents,4000);assert.equal(b.year_one_total_cost_cents,948000,'setup + 12 x monthly of the plan, not the 6,000 / 600 budget');
 const block=renderFinancialModel(a,{wording:3});
 assert.match(block,/The plan's own costs \(Cost assumptions\): \$9,000\.00 one-time and \$40\.00\/month\./);
 assert.match(block,/Over the budget you entered \(\$6,000\.00 setup and \$600\.00 a month\): its one-time cost of \$9,000\.00 is above your \$6,000\.00 setup budget\./);
 assert.match(block,/year-one total investment including recurring costs: \$9,480\.00/);
 assert.doesNotMatch(block,/not applicable: nothing to buy/);
 assert.match(renderFinancialModel({...a,finance_hourly_value_usd:'500'},{wording:3}),/Plain verdict: the \$2,100\.00 of cash spending it removes a year does not cover the year-one cost; the \$9,480\.00 buys/,'cash that comes back is never called "no cash"');}
{const a=withPlanFromSections({...owner,finance_hourly_value_usd:'1'},priced(owner,'USD 9,000: build and training package, source E2','None: no new subscription is needed').sections);
 assert.match(renderFinancialModel(a,{wording:3}),/Plain verdict: at these figures the plan does not pay for itself in year one/,'a losing priced plan still says so');}

// 4. Quote needed items are named beside the figures and kept out of every total.
{const d=priced(owner,'Quote needed: e-signature setup for 22 clients','USD 20 a month: 1 seat at USD 20, source E1');
 const a=withPlanFromSections(owner,d.sections),b=calculateFinancialModel(a).scenarios.find(s=>s.name==='base');
 assert.equal(b.upfront_cost_cents,0);assert.equal(b.year_one_total_cost_cents,24000);
 const block=renderFinancialModel(a);assert.match(block,/\/month, not counting e-signature setup for 22 clients, priced on request\./,'a quote-only item is named beside the total as priced on request (vendor_quote_only_total)');assert.doesNotMatch(block,/planning band/);
 assert.match(block,/\(priced items only; the items that need a quote are not counted\)/);assert.doesNotMatch(block,/Unknown/);}
// Class G (multi-venture buyer, 15 Dec 2026): a budget yes with a quote still open names the ceiling, what the priced items
// commit and what is left, and what happens to a quote above what is left.
{const d=priced(owner,'Quote needed: Coupler.io for the COO','USD 20 a month: 1 seat at USD 20, source E1');
 const a=withPlanFromSections(owner,d.sections),block=renderFinancialModel(a),bs=Number(a.finance_setup_usd),bm=Number(a.finance_recurring_usd);
 const m=/Committed to the priced items: \$0\.00 one-time and \$20\.00\/month\. Left for the items that need a quote: \$([\d,.]+) setup and \$([\d,.]+) a month\. A quote above what is left is not signed: it goes to the plan's approver, who either says yes to the higher figure in writing or picks the other option in Technology alternatives\./.exec(block);
 assert.ok(m,'the budget line with a quote open names what is committed, what is left and what happens to a quote over it');
 assert.equal(Number(m[1].replaceAll(',','')),bs,'what is left of the setup budget is the ceiling less the priced setup');assert.equal(Number(m[2].replaceAll(',','')),bm-20,'what is left each month is the ceiling less the priced monthly cost');
 const none=renderFinancialModel(withPlanFromSections(owner,priced(owner,'None: no new subscription is needed','USD 20 a month: 1 seat at USD 20, source E1').sections));
 assert.doesNotMatch(none,/Left for the items that need a quote/,'with no quote open there is nothing left to hold back');
 assert.doesNotMatch(renderFinancialModel(a,{wording:5}),/Left for the items that need a quote/,'a stored wording 5 block still reproduces byte for byte');}
{const a=withPlanFromSections(solo,priced(solo,'Quote needed: e-signature setup for 22 clients','None: no new subscription is needed').sections);
 const block=renderFinancialModel(a,{wording:3});assert.match(block,/no cost is priced yet/,'the plan says its costs still need a quote');assert.doesNotMatch(block,/cash ROI[^:\n]*: (?!not calculated: the costs still need a quote)/i,'no cash ROI figure is stated while the costs wait on a quote');assert.doesNotMatch(block,/nothing to buy|no new spending/,'a plan waiting on a quote is never "no new spending"');}

// 5. One hour reads "1 hour".
{const d=doc(solo);d.sections['Prioritized opportunities'][0].hours_week='1';const block=renderFinancialModel(withPlanFromSections(solo,d.sections));
 assert.match(block,/planned workflows free \(Prioritized opportunities\): 1 hour\./);assert.doesNotMatch(block,/\b1 hours\b/);}

// The real path: the rendered report text gives the same answers as the sections, and the attached block uses them.
{const d=priced(owner,'USD 9,000: build and training package, source E2','USD 40 a month: 2 seats at USD 20 each, source E1');
 const report=renderStructure(d);assert.deepEqual(planCostFromReport(report),planCostFromSections(d.sections));
 assert.deepEqual(withPlanFromReport(owner,report),withPlanFromSections(owner,d.sections));
 const full=attachFinancialModel(report,owner,{draft:true});assert.ok(!full.includes(FINANCIAL_PLACEHOLDER));assert.match(full,/\$9,000\.00 one-time and \$40\.00\/month/);
 // The export snapshot round-trips (exports recompute the block from it).
 const snap=financialInputSnapshot(withPlanFromSections(owner,d.sections));assert.equal(snap.plan_setup_usd,'9000.00');assert.equal(snap.plan_recurring_usd,'40.00');
 assert.deepEqual(financialInputSnapshot(snap),snap);assert.equal(renderFinancialModel(snap),renderFinancialModel(withPlanFromSections(owner,d.sections)));}
// A forged plan cost in the intake answers never survives: the plan's own records replace it.
{const a=withPlanFromSections({...owner,plan_setup_usd:'0.00',plan_recurring_usd:'0.00'},priced(owner,'USD 9,000: build and training package, source E2','None: no new subscription is needed').sections);assert.equal(a.plan_setup_usd,'9000.00');}
// An unreadable plan cost is refused, never $0.
assert.equal(calculateFinancialModel({...owner,plan_setup_usd:'lots',plan_recurring_usd:'0.00'}).status,'invalid');
assert.match(renderFinancialModel({...owner,plan_setup_usd:'lots',plan_recurring_usd:'0.00'}),/unavailable[\s\S]*The plan's own costs \(Cost assumptions\)/);
assert.equal(planCostFromSections({'Cost assumptions':[{workflow_id:'W1',setup_cost:'Unknown',recurring_cost:'None: no new subscription is needed'}]}),null);

// The writer's pre-pricing verdict never claims whether a cost is recovered.
{const v=financialVerdict(owner);assert.doesNotMatch(v,/not recovered|cover the cost|worth less than the cost/);assert.match(v,/never say whether or when it is recovered or paid back/);}

// Priced amounts come only from a supplied price line times a seat count, for a vendor the plan uses.
{const now=Date.parse('2026-11-30T00:00:00Z'),text='Public vendor pricing description. '.repeat(5)+'\nPlan USD 20 per month\n';
 const row={product:'Google Workspace',source_url:catalog['Google Workspace'],checked_at:new Date(now-1000).toISOString(),evidence:text,evidence_hash:await hash(text)};
 const e=await assessmentResearch(async()=>[row],answersFixture,now);assert.equal(e[0].id,'E1');
 const d=doc({});const r=d.sections['Cost assumptions'][0];
 r.recurring_cost='USD 40 a month: Google Workspace for 2 users at USD 20 each, source E1';validateResearchCosts(d,e);
 assert.deepEqual(evidenceClaimMap(d,e).map(c=>[c.field,c.evidence_id,c.fragment]),[['recurring_cost','E1','Plan USD 20 per month']]);
 // Any company size (her words 28 Dec 2026: "why cant the fucking blue print just work for any size?"): no upper seat limit.
 for(const [n,total] of [[1001,'20,020'],[7393,'147,860'],[250000,'5,000,000']]){r.recurring_cost=`USD ${total} a month: Google Workspace for ${n.toLocaleString('en-US')} users at USD 20 each, source E1`;validateResearchCosts(d,e);
  assert.equal(withoutCitedPrices(`USD ${total} a month (E1)`,{a:'E1'},e),'the cited price a month (E1)',`${n} seats of the cited price`);
  r.recurring_cost=`USD ${total}.50 a month: Google Workspace for ${n.toLocaleString('en-US')} users, source E1`;assert.throws(()=>validateResearchCosts(d,e),/Unsupported/,'a total that is no whole number of seats is still refused');
  assert.equal(withoutCitedPrices(`USD ${total}.50 a month (E1)`,{a:'E1'},e),`USD ${total}.50 a month (E1)`);}
 {const cents=[{id:'E1',price_lines:['USD 0.0132 per message']}];assert.equal(withoutCitedPrices('USD 73.93 (E1)',{a:'E1'},cents),'USD 73.93 (E1)','no whole number of a fraction-of-a-cent price');assert.equal(withoutCitedPrices('USD 13.20 (E1)',{a:'E1'},cents),'the cited price (E1)');}
 for(const bad of ['USD 30 a month: Google Workspace for 1.5 users, source E1','USD 40 a month: Google Workspace for 2 users, source E2']){r.recurring_cost=bad;assert.throws(()=>validateResearchCosts(d,e),/Unsupported/,bad);}
 r.recurring_cost='None: no new subscription is needed';r.setup_cost='USD 20: Google Workspace seat, source E1';assert.throws(()=>validateResearchCosts(d,e),/Unsupported/,'a monthly price never backs a one-time cost');}
// Page 1 figures come from the same base case as Financial scenarios.
{const d=structureFixtureV3(answersFixture,{n:4});const p=pageOneFigures(solo,d.sections),b=calculateFinancialModel(withPlanFromSections(solo,d.sections)).scenarios.find(s=>s.name==='base');
 assert.deepEqual(p.top.map(t=>t.id),['W1','W2','W3']);assert.equal(p.top[0].name,d.sections['Workflow inventory'][0].name);
 assert.equal(p.hours_month,Math.round(b.annual_freed_hours_hundredths/12)/100);assert.equal(p.value_month_usd,Math.round(b.annual_capacity_value_cents/1200));
 assert.equal(p.new_cost_month_usd,0);assert.equal(p.nothing_to_buy,true);assert.equal(p.payback_covers_usd,undefined,'no fee-covered figure (v7)');
  for(const k of ['payback_weeks','payback_covers_usd','payback_range_weeks'])assert.equal(p[k],undefined,'page 1 carries no '+k+' (frozen v7 design)');
 const pr=priced(owner,'USD 9,000: build and training package, source E2','USD 40 a month: 2 seats at USD 20 each, source E1');const q=pageOneFigures(owner,pr.sections);
 assert.equal(q.new_cost_month_usd,40);assert.equal(q.nothing_to_buy,false);assert.equal(q.payback_weeks,undefined,'a priced plan carries no payback either');
  {const qq=pageOneFigures(owner,priced(owner,'Quote needed: ServiceTitan for 4 technicians (priced on request)','USD 40 a month: 2 seats at USD 20 each, source E1').sections);assert.equal(qq.quote_needed,true);assert.equal(qq.new_cost_month_usd,40,'the priced items only');assert.equal(qq.new_cost_month_range_usd,undefined,'a quote-only item gives no range (priced on request)');assert.equal(qq.payback_range_weeks,undefined,'and never a payback range');
   assert.equal(pageOneFigures(owner,priced(owner,'Quote needed: CRM (planning band USD 20–60 a month)','USD 40 a month: 2 seats at USD 20 each, source E1').sections),null,'a quote with a band is refused in the cost shape, so it never prints');}
 assert.equal(pageOneFigures({},d.sections),null,'incomplete figures: no page-1 numbers');}
console.log('Blueprint money checks passed: plan-cost figures, one cost-field shape, $0 wording, quotes out of totals, hour plurals.');
