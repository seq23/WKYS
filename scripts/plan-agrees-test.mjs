// One plan, one build: a workflow whose sheet code built reaches the buyer as code's file, and the rest of the plan
// agrees with it (solo and fund buyer reads, 27 Dec 2026). Made-up fixtures, no model.
import assert from 'node:assert/strict';
import {designFor,stampSheets,designFindings} from '../server/sheet-designs.mjs';
import {withoutRivalBuild} from '../server/decided-fills.mjs';

const chase={file:'Requests tab',closed:'a row whose Status is Complete leaves the chase view',no_date:'Check',no_count:'Check',recurring:'one row a month',empty_rows:'blank',
 design:{use:'follow-up',item:'Client',done_word:'Complete',labels:{due:'Reply by'},more:['Month','Brief line']}};
const close={file:'Close tracker',closed:'a row with a Closed date',design:{use:'checklist',item:'Client',steps:['Bank feed matched','Card reconciled'],due_day:3}};

// The design is kept when an extra heading repeats one it already has, and closes on the plan's own status word.
const d=designFor(chase);
assert.ok(d,'a repeated "Brief line" heading must not drop the design');
const tracker=d.tabs.find(t=>t.columns).columns;
assert.equal(tracker.filter(c=>c.name==='Brief line').length,1);
assert.deepEqual(tracker.find(c=>c.name==='Status').choices,['Open','Blocked','Complete']);
assert.match(tracker.find(c=>c.key==='flag').f(2),/="Complete", "Complete"/);
assert.ok(d.tabs.find(t=>t.name==='Summary').cells.some(c=>c.v==='Complete'));
assert.equal(designFor({...chase,design:{...chase.design,done_word:'Open'}}).tabs.find(t=>t.columns).columns.find(c=>c.name==='Status').choices[2],'Done','a status word that is already taken is not used');

// The printed steps say open the file; nothing in them is typed in to build it.
assert.match(d.text,/^Open Requests tab\.xlsx, already built/);
assert.doesNotMatch(d.text,/(^| )=[A-Z]+\(|Build |by hand|Pass bar:/);
assert.match(d.text,/Where to read the result: /);

// What later calls are told: a file of its own, its headings, its status words and what its summary reads.
const stamped=stampSheets([{workflow_id:'W2',sheet:chase},{workflow_id:'W3',sheet:close}]);
assert.equal(stamped[0].sheet.file,'Requests');
assert.deepEqual(stamped[0].sheet.choices.Status,['Open','Blocked','Complete']);
assert.ok(stamped[0].sheet.summary.Summary.includes('A8 Complete'));

// Code removes only a formula and the formula lines under a step; the instruction around it stays.
const rest=['Requests tab, row 1 headings: A Client; B Month.',
 'Step 2: Paste in J2 and fill down to J5001:','=IF(A2="","",COUNTIF(B2:B9,"x (old)"))',
 'Step 3: =SUM(A2:A9)',
 'Step 4: Add one December row per client, then type =COUNTIF(B:B,"Open") + 1 and press Enter.',
 'Step 5: In Gmail Settings, Advanced, turn on Templates.',
 'Done when all of these hold:','- The summary read =SUM(B2:B9). The reply is saved.','The Missing items pass bar: all 22 clients have their list sent by 12:00 on day 1. A test draft shows the brackets.'].join(' ¶ ');
assert.equal(withoutRivalBuild(rest),['Requests tab, row 1 headings: A Client; B Month.',
 'Step 1: Paste in J2 and fill down to J5001:',
 'Step 2: Add one December row per client, then type and press Enter.',
 'Step 3: In Gmail Settings, Advanced, turn on Templates.',
 'Done when all of these hold:','The reply is saved.','The Missing items pass bar: all 22 clients have their list sent by 12:00 on day 1. A test draft shows the brackets.'].join(' ¶ '));
assert.equal(withoutRivalBuild('Step 1: Set D2: =B2-C2 ¶ =B2&" due" ¶ D3: =A3 ¶ - Cell E2 =IF(A2="","",1) ¶ Step 2: Send it.'),'Step 1: Set D2: =B2-C2 ¶ D3: =A3 ¶ Step 2: Send it.');
assert.equal(withoutRivalBuild('Step 1: Keep the total = the invoice total.'),'Step 1: Keep the total = the invoice total.');
// Naming a tab of the built file, a code with a number or another tool is never a second build: nothing is deleted.
for(const step of ['Step 1: Paste each new claim into the Log tab the day it arrives.','Step 1: Every Friday, read the Summary tab with the COO.','Step 1: Save the approved reply in M365.','Step 1: Log each call on P1 tickets the same day.','Step 1: Review the results in H1 with the COO.','Step 1: Send the signed form to I9 storage.','Step 1: Open the Billing tab in QuickBooks and export the month.','Done when a test draft shows the brackets.'])
 assert.equal(withoutRivalBuild(step),step);

// What looks like a second sheet in the build steps goes to the writer's repair, which may leave it as written.
const spec=steps=>designFindings({'Build specifications':[{workflow_id:'W2',steps}]},{workflows:[{workflow_id:'W2',sheet:chase}]});
assert.deepEqual(spec(d.text),[],"code's own build steps are never a second build");
for(const step of ['Step 1: Paste in J2 and fill down.','Step 1: Copy A2:A9 across.','Step 1: Requests tab, row 1 headings: A Client.','Step 1: Test on blank row 30.','Step 1: Check =SUM(A1 then stop.']){
 const found=spec(d.text+' ¶ '+step);
 assert.equal(found.length,1,step);assert.equal(found[0].design,true);
 assert.ok(found[0].issue.includes(step.slice(0,90)));assert.match(found[0].issue,/another tool or a paper form, that is not a second sheet: leave it/);
}
const quickbooks=spec('Step 1: Open the Billing tab in QuickBooks and export the month.');
assert.equal(quickbooks.length,1);assert.match(quickbooks[0].issue,/a tab in another tool, not in this file, that is fine: leave it/);

// A gate or stop rule that reads a cell or tab the file lacks goes to repair; one that reads real cells does not.
const bad=designFindings({'Measurement':[{workflow_id:'W3',gate:'Read Close tracker Summary B9 to B11 on the Practice tab.'}]},{workflows:[{workflow_id:'W3',sheet:close}]});
assert.equal(bad.length,1);
assert.match(bad[0].issue,/Summary B9, Summary B11, Practice tab/);
assert.equal(bad[0].section,'Measurement');
assert.deepEqual(designFindings({'Measurement':[{workflow_id:'W3',gate:'Read Summary B1, B4 and B6 on the Checklist tab.'}]},{workflows:[{workflow_id:'W3',sheet:close}]}),[]);
// Another sheet of the same kit, named by its file or a tab, is a real thing the buyer holds: no repair try on it.
const other={...close,file:'Requests tab'},kitTwo={workflows:[{workflow_id:'W3',sheet:close},{workflow_id:'W2',sheet:other}]};
assert.deepEqual(designFindings({'Measurement':[{workflow_id:'W3',gate:'Count the open rows on the Requests tab.'}]},kitTwo),[]);
assert.equal(designFindings({'Measurement':[{workflow_id:'W3',gate:'Count the open rows on the Practice tab.'}]},kitTwo).length,1,'a tab no file in the kit has is still caught');
assert.deepEqual(designFindings({'Measurement':[{workflow_id:'W3',gate:'Read Summary B9.'}]},{workflows:[{workflow_id:'W3'}]}),[],'a sheet the writer designed is not judged by this');

console.log('plan-agrees: ok');
