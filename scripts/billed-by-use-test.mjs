#!/usr/bin/env node
// "Billed by use" cost shape (WKYS ticket 2radnz, 23 Dec 2026): a tool billed by usage (AWS Bedrock tokens) has no
// monthly price to add up and nothing to quote, so its cost field reads "Billed by use: ...", never "Quote needed".
// A tool that publishes no price at all stays "Quote needed: ... (priced on request)". Neither is in any total.
import assert from 'node:assert/strict';
import {parseCostField,costFieldIssue,planCostFromRows,quotedToolsFromSections,renderFinancialModel,COST_FIELD_RULE,BILLED_BY_USE} from '../server/assessment-financial.mjs';

const USE='Billed by use: AWS Bedrock use for Job 1, with the cost of one run worked out in For your situation';
const NONE='None: nothing one-time is bought here.';

// 1. The new shape parses as its own kind, with the tool and what it serves.
const c=parseCostField(USE);
assert.equal(c.kind,'use');assert.match(c.what,/^AWS Bedrock use for Job 1, with the cost of one run/);
assert.equal(costFieldIssue(USE,'recurring_cost'),null);assert.equal(costFieldIssue(USE,'setup_cost'),null);

// 2. It is not a quote: the other shapes are unchanged.
assert.equal(parseCostField('Quote needed: 1 Coupler.io seat for You (priced on request)').kind,'quote');
assert.equal(parseCostField('USD 120 a month: 4 seats of ChatGPT Business, source E2').kind,'usd');
assert.equal(parseCostField('Billed by use:'),null,'no tool named: refused');
assert.equal(parseCostField('Billed by use: AWS'),null,'under 8 characters of what: refused');
assert.match(costFieldIssue('Billed by use: AWS','recurring_cost'),/must be exactly one of/);
assert.equal(parseCostField('billed by use: AWS Bedrock use for Job 1'),null,'the shape is exact');

// 3. A figure is refused on it: nothing priced is invented for a usage tool.
for(const bad of ['Billed by use: AWS Bedrock use for Job 1, about $40 a month','Billed by use: AWS Bedrock use for Job 1, USD 40','Billed by use: AWS Bedrock use for Job 1, 20-40 per month']){
 const issue=costFieldIssue(bad,'recurring_cost');assert.match(issue||'',/Billed by use/,bad);assert.match(issue,/no figure/);
}

// 4. It adds nothing to any total and is named beside the figures, still marked as billed by use.
const rows=[{workflow_id:'W1',setup_cost:NONE,recurring_cost:USE},{workflow_id:'W2',setup_cost:NONE,recurring_cost:'USD 120 a month: 4 seats of ChatGPT Business, source E2'}];
const cost=planCostFromRows(rows);
assert.equal(cost.setup_cents,0);assert.equal(cost.recurring_cents,12000,'only the priced seat is counted');
assert.deepEqual(cost.quotes,['W1 monthly: AWS Bedrock use for Job 1, with the cost of one run worked out in For your situation'+BILLED_BY_USE]);
assert.deepEqual(planCostFromRows([{workflow_id:'W1',setup_cost:NONE,recurring_cost:USE}]).recurring_cents,0);
assert.equal(planCostFromRows([{workflow_id:'W1',setup_cost:NONE,recurring_cost:'Billed by use: AWS'}]),null,'a malformed field reads no plan cost, never zero');

// 5. A Blueprint saved before this change ("Quote needed: ... (billed by use)") still reads the same.
const OLD='Quote needed: AWS Bedrock use for Job 1, with the cost of one run worked out in For your situation (billed by use)';
assert.equal(costFieldIssue(OLD,'recurring_cost'),null);
assert.deepEqual(planCostFromRows([{workflow_id:'W1',setup_cost:NONE,recurring_cost:OLD}]).quotes,cost.quotes);

// 5b. A None that names a usage-billed tool is sent back to be written as Billed by use, never read as $0.00/month
// (all-11 sim, 24 Dec 2026); a None that only shares a seat counted elsewhere stays fine.
assert.match(costFieldIssue('None: uses 1 AWS Bedrock seat for Platform Engineering (the existing AWS account, billed by use), which you already pay for','recurring_cost')||'',/Billed by use: /);
assert.equal(costFieldIssue("None: uses the plan's 1 AWS Bedrock seat, counted once under W1",'recurring_cost'),null);

// 6. Page 1 and the money text name it as billed by use, never as priced on request, from either spelling.
for(const field of [USE,OLD]){
 const q=quotedToolsFromSections({'Cost assumptions':[{workflow_id:'W1',setup_cost:NONE,recurring_cost:field}]});
 assert.equal(q.length,1);assert.equal(q[0].byUse,true);assert.match(q[0].what,/^AWS Bedrock use for Job 1/);
 const money=renderFinancialModel({finance_total_hours_week:'100',finance_eligible_hours_week:'8',finance_hourly_value_usd:'95',finance_avoidable_cash_month_usd:'0',finance_setup_usd:'25000',finance_recurring_usd:'3000',plan_setup_usd:'0.00',plan_recurring_usd:'0.00',plan_quote_needed:planCostFromRows([{workflow_id:'W1',setup_cost:NONE,recurring_cost:field}]).quotes.join('; ')});
 assert.match(money,/not counting AWS Bedrock use for Job 1, .*, billed by use/);assert.doesNotMatch(money,/priced on request/);
}
// A quote-only tool is still a quote.
const qq=quotedToolsFromSections({'Cost assumptions':[{workflow_id:'W1',setup_cost:NONE,recurring_cost:'Quote needed: 1 Coupler.io seat for You (priced on request)'}]});
assert.equal(qq[0].byUse,false);

// 7. The writer is told the shape, so a model that meets a usage-billed tool has a legal field to write.
assert.match(COST_FIELD_RULE,/"Billed by use: <[^>]+>" for a tool billed by usage/);
assert.match(COST_FIELD_RULE,/"Quote needed: <[^>]+> \(priced on request\)" for a tool that publishes no price/);

console.log('billed-by-use cost shape ok');
