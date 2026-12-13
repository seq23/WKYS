import assert from 'node:assert/strict';
// Design v7 (p1b quote-only line, counsel 12 Dec 2026): a tool that publishes no price prints "priced on request", never a
// price, a band or a range. The 13 planning bands are retired; the writer, the cost shape and the money block all hold it.
import * as VP from '../server/vendor-prices.mjs';
import {costFieldIssue,renderFinancialModel,withPlanFromSections} from '../server/assessment-financial.mjs';
import {structurePrompt} from '../server/assessment-structure.mjs';
import {writerFindings} from '../server/blueprint-writer.mjs';
import {structureFindings} from '../server/blueprint-buyer-read.mjs';
import {line} from '../server/line-sets.mjs';

// 1. No band survives: the export is gone and no quote-only or usage-billed entry carries a figure.
assert.equal(VP.PLANNING_BANDS,undefined,'PLANNING_BANDS is retired');
for(const n of [...VP.QUOTE_ONLY_TOOLS,...VP.USAGE_BILLED_TOOLS])assert.doesNotMatch(n,/\$|\d+\s*[–-]\s*\d|per (user|month)/i,n);
assert.ok(VP.quoteOnlyNames().includes('ServiceTitan')&&VP.quoteOnlyNames([{product:'Acme Field',quote_only:true}]).includes('Acme Field'),'a dated library row marked quote_only joins the list by code');

// 2. The writer is never handed a band or a price range, and is told the priced-on-request shape.
{const p=structurePrompt();assert.doesNotMatch(p,/planning band|typically \$|\$\d[\d,]*\s*[–-]\s*\$?\d/i,'no band or range reaches the writer');
 assert.match(p,/\(priced on request\)/);assert.ok(p.includes('ServiceTitan')&&p.includes('Procore'),'the writer is told which tools are quote-only');}

// 3. The cost shape: "Quote needed: <what> (priced on request)" passes; a band, a currency amount or a per-seat range is refused.
assert.equal(costFieldIssue('Quote needed: ServiceTitan for 4 technicians (priced on request)','recurring_cost'),null);
for(const bad of ['Quote needed: ServiceTitan for 4 technicians (planning band USD 1,000–2,000 a month)','Quote needed: Procore, about $10,000 a year','Quote needed: Gong 100–160 per user a month'])
 assert.match(costFieldIssue(bad,'recurring_cost')||'',/priced on request/,'refused: '+bad);

// 4. The writer-side check: a figure beside a quote-only tool anywhere in the prose is a finding for that call's rewrite;
//    the tool named with no figure, or a figure with no quote-only tool, is not.
{const f=writerFindings({'Technology alternatives':[{workflow_id:'W2',option:'Podium',alternative:'Podium runs $399 to $599 a location each month.',verification:'Ask Podium for a written quote.'}]},{evidence:[],today:'2026-12-12'});
 assert.equal(f.filter(x=>/Podium/.test(x.issue)).length,1,'a figure beside Podium is caught');
 assert.match(f.find(x=>/Podium/.test(x.issue)).issue,/priced on request/);
 assert.deepEqual(writerFindings({'Technology alternatives':[{workflow_id:'W2',option:'Podium',alternative:'Podium is priced on request; ask for a written quote for 2 locations.',verification:'Coupler.io is USD 49 a month, source E1.'}]},{evidence:[],today:'2026-12-12'}).filter(x=>/publishes no price/.test(x.issue)),[],'no figure beside a quote-only tool: no finding');
 assert.deepEqual(VP.quoteOnlyFindings({'Cost assumptions':[{workflow_id:'W1',recurring_cost:'Quote needed: Procore for 3 projects (priced on request)',verification:'Ask Procore sales for a written quote.'}]}),[],'the cost field has its own shape check');}

// 5. The merged draft: the same check rides into the review rounds as a code finding (server/blueprint-buyer-read.mjs).
{const f=structureFindings({},{'Implementation options':[{workflow_id:'W1',approach:'BUY: Gong, typically $1,200 a year per seat. RECOMMENDED: BUY'}]}).findings;
 assert.ok(f.some(x=>x.section==='Implementation options'&&/Gong/.test(x.issue)),'the merged draft is sent back for the figure beside Gong');}

// 6. The money block names a quote-only item beside the total with the pinned words, never a figure for it.
{const answers={automation_scope:'department',finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'0',finance_setup_usd:'1000',finance_recurring_usd:'500'};
 const sections={'Prioritized opportunities':[{workflow_id:'W1',hours_week:'5'}],'Cost assumptions':[{workflow_id:'W1',setup_cost:'None: uses tools you already pay for',recurring_cost:'Quote needed: ServiceTitan for 4 technicians (priced on request)'}]};
 const block=renderFinancialModel(withPlanFromSections(answers,sections));
 assert.ok(block.includes(line('vendor_quote_only_total').replace('[Vendor]','ServiceTitan for 4 technicians')),'the pinned words name the item beside the total');
 assert.doesNotMatch(block,/planning band/);}

console.log('Quote-only: planning bands retired; quote-only tools print priced on request in the writer, the cost shape, the merged draft and the money block, never a figure.');
