// The build walk and the checker's false alarms (two buyers' reads of real drafts, 26 Dec 2026).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BUILD_RULES,BUILD_WALK} from '../server/build-walk.mjs';
import {structurePrompt} from '../server/assessment-structure.mjs';
import {reviewReport} from '../server/assessment-review.mjs';
import {traceFigures,derivedPercent} from '../server/blueprint-founder-digest.mjs';
import {priceClaimFindings,datedRow,priceSourced} from '../server/vendor-prices.mjs';
import {writerFindings} from '../server/blueprint-writer.mjs';
import {structureFindings} from '../server/blueprint-buyer-read.mjs';
import {cleanText} from '../server/decided-facts.mjs';
import {internalFindings} from '../server/blueprint-prose.mjs';

// ---- The writer is told, and the checker walks it: the real prompts, not the constants alone ----
assert.ok(structurePrompt().includes(BUILD_RULES),'every writer, repair and editor prompt carries the build requirements');
const answers=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-pe-v2.json',import.meta.url),'utf8'));
let sent='';
await assert.rejects(reviewReport(async messages=>{sent=messages[0].content;throw new Error('seen');},answers.answers||answers,'A report.'),/seen/);
assert.ok(sent.includes(BUILD_WALK),'the independent check is told to walk each workflow as the person building it');

// ---- False alarms: made-up practice figures and percentages worked from numbers beside them ----
const unsourced=sections=>traceFigures(sections).filter(f=>f.status==='unsourced').map(f=>f.figure);
const practice='Lines (made-up practice figures): Gross margin %: 13.6% against budget 15.0% and 14.1% last week, a variance of -1.4 pts (-9.3%).';
assert.deepEqual(unsourced({'Finished work':[{workflow_id:'W1',example_input:practice,expected_output:'Gross margin moved 9.3% on the week.'}]}),[],
 'the practice input is made up, and its output carries it on whatever the sign');
assert.deepEqual(unsourced({'Build specifications':[{workflow_id:'W1',acceptance:'This week 23 and Budget 20 shows Variance 3, Variance % 15.0% and Above budget whenever the tolerance is under 15%.'}]}),[],
 'a worked percent written again in the same text keeps its working');
assert.deepEqual(unsourced({'Finished work':[{workflow_id:'W1',example_input:'Fuel cost line, variance -7.7%.',expected_output:'Fuel cost moved 7.7% on the week.'}]}),[],
 'the input\'s signed figure is carried into an output that writes it without the sign');
// Strict on every figure presented as fact.
assert.deepEqual(unsourced({'Executive summary':[{text:'Carriers raise fuel surcharges 12.5% every spring.'}]}),['12.5%'],'an invented figure still flags');
assert.deepEqual(unsourced({'Finished work':[{workflow_id:'W1',deliverable:'Freight firms lose 13.6% of revenue to claims.',example_input:practice,expected_output:'A 22.7% loss is typical.'}]}),['13.6%','22.7%'],
 'the practice reading covers the input and what carries from it, never a claim beside it');
assert.deepEqual(traceFigures({'Build specifications':[{workflow_id:'W1',acceptance:'Margin is 13.6% against 15.0%, a gap of -9.3%.'}]},{goal:'Margin ran 13.6% against a 15.0% budget'}).filter(f=>f.status==='unsourced'),[],
 'two percents the buyer gave may be the two numbers a third is worked from');
assert.deepEqual(unsourced({'Build specifications':[{workflow_id:'W1',acceptance:'Most fleets run 13.6% against 15.0%, a gap of -9.3%.'}]}),['13.6%','15.0%','9.3%'],
 'two invented percents never source a third');
assert.equal(derivedPercent('13.6% against budget 15.0%, a variance of (',43,'-9.3%',new Set([13.6,15])),true,'two sourced percents may be the two numbers');
assert.equal(derivedPercent('13.6% against budget 15.0%, a variance of (',43,'-9.3%'),false,'unsourced ones may not');

// ---- A priced tool is never called unpriced ----
const row=datedRow('Notion Business');
assert.ok(row&&priceSourced(row),'the test needs a priced, dated Notion Business row');
const NOW=Math.max(...['Notion Business','Claude Team','Make'].map(n=>Date.parse(datedRow(n).checked_at)))+86400000;
const record={workflow_id:'W3',approach:'BUY: a tracking tool such as Notion Business or Airtable adds a vendor. CONFIGURE: three tabs in the tracker. BUILD: a form. HYBRID: the workbook plus a flow. RECOMMENDED: CONFIGURE',
 tradeoff:'BUY: Time to go live: weeks; Cost: new seats, vendor price not verified for this plan. CONFIGURE: Cost: nothing new. BUILD: Cost: build effort with no budget line. HYBRID: Cost: nothing new.'};
const ids=sections=>priceClaimFindings(sections,NOW).map(f=>f.issue.split(' says ')[0]);
assert.deepEqual(ids({'Implementation options':[record]}),['W3 tradeoff'],'the BUY part names the tool its cost line calls unverified');
assert.deepEqual(ids({'Technology alternatives':[{workflow_id:'W2',unknowns_or_assumptions:'A Claude Team switch would come later and is not priced in this plan.'}]}),['W2 unknowns_or_assumptions']);
const silent=(sections,why)=>assert.deepEqual(ids(sections),[],why);
silent({'Implementation options':[{...record,tradeoff:'BUY: Cost: new seats. CONFIGURE: Cost: nothing new. BUILD: Cost: the app build is not priced. HYBRID: Cost: nothing new.'}]},'the BUILD part names no priced tool');
silent({Risks:[{text:'ChatGPT Business is already paid for; the custom app build is not priced.'}]},'the claim is about something else in the sentence');
silent({Risks:[{text:'McLeod is priced on request, so its add-on is not priced here.'}]},'a tool that publishes no price really is unpriced');
silent({Risks:[{text:'Make sure the price you were quoted last year is not confirmed by memory.'}]},'the English word Make is not the product');
assert.deepEqual(ids({Risks:[{text:'A switch to Make is not priced here.'}]}),['text'],'the product Make inside a sentence is read as the product');
assert.deepEqual(priceClaimFindings({'Implementation options':[record]},NOW+200*86400000),[],'a row past its print age prints no price, so the plan may say so');
for(const [label,check] of [['the writer checks',s=>writerFindings(s,{})],['the code layer',s=>structureFindings({},s).findings]])
 assert.ok(check({'Implementation options':[record]}).some(f=>/price is missing or not verified/.test(f.issue)),label+' files it for repair');

// ---- Build steps reach the buyer whole (free run of 26 Dec 2026) ----
const formula='Paste =IF(B2="","","Variance "&TEXT(G2,"0.0%")&IF(ABS(G2)>=0.05,". CHECK: cause needed before this goes to the CFO","")) and lock column J.';
assert.equal(cleanText(formula,{section:'Build specifications',field:'steps_text'}),formula,'a CHECK: inside a formula is the sheet\'s own text');
assert.deepEqual(internalFindings({'Build specifications':[{workflow_id:'W1',build:formula}]}),[],'and is not filed as an internal line');
for(const note of ['Lock column J. CHECK: confirm the seat price.','Use a 6" label. CHECK: confirm the seat price.']){
 assert.ok(!cleanText(note,{section:'Build specifications',field:'build'}).includes('CHECK:'),'our own note is still removed: '+note);
 assert.equal(internalFindings({'Build specifications':[{workflow_id:'W1',build:note}]}).length,1,'and still filed: '+note);
}
const rows=[{id:'E2',product:'Claude Team pricing page'}];
const test='With C2 on the Holidays tab set to Monday 28 December 2026, D2 shows 100% and Past due, no draft in E2 shows 0.';
assert.equal(cleanText(test,{section:'Build specifications',field:'acceptance',evidence:rows}),test,'a cell beside other cells is a cell, never an evidence ID');
assert.match(cleanText('The seat price is on E2.',{section:'Risks',field:'text',evidence:rows}),/Claude Team pricing page/,'a leaked evidence ID is still named');

// The two harmless percentages that draft was flagged for.
assert.deepEqual(unsourced({'Build specifications':[{workflow_id:'W2',acceptance:test}]}),[],'an acceptance line that names sheet cells is a test row, not a claim');
assert.deepEqual(unsourced({'Build specifications':[{workflow_id:'W2',acceptance:'Most teams reach 100% in week one.'}]}),['100%'],'a claim in that field with no cell still flags');
assert.deepEqual(unsourced({'Build specifications':[{workflow_id:'W2',build:test}]}),['100%'],'only the acceptance field is read that way');
const flag={'Build specifications':[{workflow_id:'W1',build:formula}],'Personalized prompt library':[{workflow_id:'W1',verification:'The 5% flag in the Commentary formula is proposed, for the CFO to confirm.'}]};
assert.deepEqual(unsourced(flag),[],'the plan\'s own formula threshold restated is not a claim');
assert.deepEqual(unsourced({...flag,'Personalized prompt library':[{workflow_id:'W1',verification:'Teams like yours cut close errors by 37% with this.'}]}),['37%'],'an invented figure in the same workflow still flags');
assert.deepEqual(unsourced({...flag,'Personalized prompt library':[{workflow_id:'W3',verification:'The 5% flag applies here too, says the market.'}]}),['5%'],'another workflow\'s formula excuses nothing');

console.log('Build walk, figure false alarms and price claims: passed.');

// Day counts given as a reason are recomputed; the calendar hands the writer the dates.
{const {dayCountFindings}=await import('../server/build-walk.mjs'),{writerFindings,planCalendar}=await import('../server/blueprint-writer.mjs'),{structureFindings}=await import('../server/blueprint-buyer-read.mjs');
 const wrong={'Implementation options':[{workflow_id:'W1',tradeoff:'BUY: Time to go live: past day 90, given the 30-60 day buying cycle; Upkeep: held by the vendor.'}]};
 assert.equal(dayCountFindings(wrong).length,1,'a count the cycle cannot reach is found');
 assert.match(dayCountFindings(wrong)[0].issue,/day 60/);
 for(const tradeoff of ['Time to go live: past day 45, given the 30-60 day buying cycle.','A 30-60 day buying cycle comes first. Review the pack after day 90.','Time to go live: past day 90, after two month-end closes.','Run a 30-60 day parallel test and review it after day 90.'])
  assert.deepEqual(dayCountFindings({'Implementation options':[{workflow_id:'W1',tradeoff}]}),[],tradeoff);
 assert.ok(writerFindings(wrong).some(f=>/30-60 day/.test(f.issue)),'the writer pass hands it back');
 const layer=structureFindings({},wrong);assert.ok(layer.shape.some(f=>/30-60 day/.test(f.issue)),'the code layer notes it');
 assert.ok(!layer.findings.some(f=>/30-60 day/.test(f.issue)),'a day count never holds');assert.equal(writerFindings(wrong).find(f=>/30-60 day/.test(f.issue)).note,true,'nor buys a rewrite');
 assert.match(planCalendar('2026-12-27'),/60 days on is 26 February 2027/);}
