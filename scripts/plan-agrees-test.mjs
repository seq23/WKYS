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

// The writer's second build is left out; the filled example, the app steps and the real pass bar stay.
const rest=['Requests tab, row 1 headings: A Client; B Month.',
 'Step 2: Paste in J2 and fill down to J5001:','=IF(A2="","",COUNTIF(B2:B9,"x"))',
 'Step 3: On the Requests summary tab, type Check in A1.',
 'Step 4: Add one December row per client with Client, Month 1 Dec 2026 and Status Open.',
 'Step 5: Test on blank row 30 with Client Test.',
 'Step 6: In Gmail Settings, Advanced, turn on Templates.',
 'Done when all of these hold:','- The summary read 23 in B13.','The Missing items pass bar: all 22 clients have their list sent by 12:00 on day 1.'].join(' ¶ ');
const kept=withoutRivalBuild(rest,d);
assert.equal(kept,['Step 1: Add one December row per client with Client, Month 1 Dec 2026 and Status Open.','Step 2: In Gmail Settings, Advanced, turn on Templates.','The Missing items pass bar: all 22 clients have their list sent by 12:00 on day 1.'].join(' ¶ '));
const clean='Step 1: In Gmail Settings, turn on Templates. ¶ Step 2: Save the follow-up as a template. ¶ Done when a test draft shows the brackets.';
assert.equal(withoutRivalBuild(clean,d),clean,'steps with no second build are printed as written');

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
