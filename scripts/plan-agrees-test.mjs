// One plan, one build: a workflow whose sheet code built reaches the buyer as code's file, and the rest of the plan
// agrees with it (solo and fund buyer reads, 27 Dec 2026). Made-up fixtures, no model.
import assert from 'node:assert/strict';
import {designFor,stampSheets,designFindings} from '../server/sheet-designs.mjs';
import {applyFills} from '../server/decided-fills.mjs';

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
// Open-it steps name only the buyer's own office suite (intake c9), never one the writer typed on the sheet.
for(const [suite,says,never] of [['microsoft',/Open it in Excel\./,/Google|Numbers/],['google',/open it in Google Sheets\./,/Excel|Numbers/],['apple',/Open it in Numbers\./,/Google|Excel/],['mixed',/spreadsheet app you already use/,/Google|Excel|Numbers/],[undefined,/spreadsheet app you already use/,/Google|Excel|Numbers/]]){
 const [made]=stampSheets([{workflow_id:'W2',sheet:{...chase,app:'google'}}],'2026-12-27',suite),text=designFor(made.sheet).text;
 assert.match(text,says,String(suite));assert.doesNotMatch(text,never,String(suite));}
const stamped=stampSheets([{workflow_id:'W2',sheet:chase},{workflow_id:'W3',sheet:close}]);
assert.equal(stamped[0].sheet.file,'Requests');
assert.deepEqual(stamped[0].sheet.choices.Status,['Open','Blocked','Complete']);
assert.ok(stamped[0].sheet.summary.Summary.includes('A8 Complete'));

// Code removes nothing the writer wrote. A half-cut step is one the buyer cannot follow ("Add the Status formula:"
// with nothing after it), so what looks like a second sheet goes to the writer's repair whole, formula included.
const kitW2={workflows:[{workflow_id:'W2',sheet:chase}]};
const order={today:'2026-12-14',data:{customer_text:'approved'},planned:[{workflow_id:'W2',name:'Chasing',lane:'business'}],decisions:{plan_rules:[],seats:[],hours_pool:{business:4,personal:null},workflows:[{workflow_id:'W2',owner:'Dana',setup_hours:2,go_live_week:1,hours_now:2,hours_freed:1,client_text_tool:'none',access:[],messages:[],sheet:chase}]}};
const filled=steps=>{const s={'Build specifications':[{workflow_id:'W2',steps}]};applyFills(s,order);return s;};
const spec=steps=>designFindings(filled(steps),kitW2);
const unchanged=steps=>assert.ok(filled(steps)['Build specifications'][0].steps.endsWith(' '+steps),'code changed the words of: '+steps);
assert.deepEqual(designFindings({'Build specifications':[{workflow_id:'W2',steps:d.text}]},kitW2),[],"code's own build steps are never a second build");
// A formula line raises a finding that quotes it, and asks for the whole step.
for(const [steps,line] of [
 ['Step 1: In column J, paste this formula and fill down: ¶ =IF(A2="","",1) ¶ Step 2: Tell the COO.','=IF(A2="","",1)'],
 ['Step 1: Add the Status formula: =IF(A2="","",TODAY()-A2) ¶ Step 2: Tell the COO.','Step 1: Add the Status formula: =IF(A2="","",TODAY()-A2)'],
 ['Step 1: Copy the following into column K: ¶ =SUM(A:A) ¶ Done when: The total is right. The COO signs off.','=SUM(A:A)'],
 ['Step 1: Use =TODAY() in the date column, then share the file with Dana.','Step 1: Use =TODAY() in the date column'],
 ['Step 1: Paste in J2 and fill down.','Step 1: Paste in J2 and fill down.'],['Step 1: Copy A2:A9 across.','Step 1: Copy A2:A9 across.'],
 ['Step 1: Requests tab, row 1 headings: A Client.','Step 1: Requests tab, row 1 headings: A Client.'],['Step 1: Test on blank row 30.','Step 1: Test on blank row 30.'],
 ['Step 1: Check =SUM(A1 then stop.','Step 1: Check =SUM(A1 then stop.'],
 ['Step 1: Tell the COO. ¶ Done when cell K2 shows the days open.','Done when cell K2 shows the days open.'],
]){
 unchanged(steps);const found=spec(steps);
 assert.equal(found.length,1,steps);assert.equal(found[0].design,true);
 // The founder flag and the repair both cut an issue at 900: what to do must land inside that.
 const issue=found[0].issue.slice(0,900);
 assert.ok(found[0].issue.includes(line),steps);
 assert.match(issue,/Rewrite or remove each whole step/);assert.match(issue,/A step whose only job is to build what the file already has goes completely/);
 assert.match(issue,/No step may end by pointing at a formula that is not there/);assert.match(issue,/every step and "Done when" line/);
 assert.match(issue,/another tool or a paper form is not a second sheet: leave it/);
}
// The sixth step on is not quoted, so the finding asks for every step and "Done when" line to be checked.
const many=spec([1,2,3,4,5].map(n=>`Step ${n}: Test on blank row ${n+30}.`).join(' ¶ ')+' ¶ Done when row 40 is blank.');
assert.equal(many.length,1);assert.match(many[0].issue,/Check every step and "Done when" line, not only these\./);
// Real steps keep their words; where a code reads like a cell (M365, P1, H1, I9) the writer is asked and may leave it.
for(const step of ['Step 1: Paste each new claim into the Log tab the day it arrives.','Step 1: Every Friday, read the Summary tab with the COO.','Step 1: Save the approved reply in M365.','Step 1: Log each call on P1 tickets the same day.','Step 1: Review the results in H1 with the COO.','Step 1: Send the signed form to I9 storage.','Step 1: Set the filter so status = Open and send it.','Done when a test draft shows the brackets.']){
 unchanged(step);for(const f of spec(step).filter(f=>/second sheet beside/.test(f.issue)))assert.match(f.issue,/another tool or a paper form is not a second sheet: leave it/);
}
const quickbooks='Step 1: Open the Billing tab in QuickBooks and export the month.';
for(const step of ['Step 1: Set the filter so status = Open and send it.','Done when a test draft shows the brackets.'])assert.deepEqual(spec(step),[],step);
unchanged(quickbooks);assert.equal(spec(quickbooks).length,1);assert.match(spec(quickbooks)[0].issue,/a tab in another tool, not in this file, that is fine: leave it/);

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

// The printed words are the sheet's words (free run, 27 Dec 2026: a solo plan said "showing Check"; the file reads Open).
const kitClose={workflows:[{workflow_id:'W3',sheet:close}]},said=text=>designFindings({'Measurement':[{workflow_id:'W3',gate:text}]},kitClose);
const wrong=said('Done when the file holds every client, each December row showing Check until its Closed date is typed.');
assert.equal(wrong.length,1);assert.equal(wrong[0].design,true);
assert.match(wrong[0].issue,/says something shows "Check"/);assert.match(wrong[0].issue,/Status: Open; Overdue; Closed; Marked closed, not complete/);
assert.deepEqual(said('Done when each December row shows Open until its Closed date is typed, or reads Closed. Marked closed, not complete means a step is unanswered. The bank shows Friday.'),[]);
// A built sheet carries code's words: the month it starts from, what each worked column shows, and its own edge rows.
const [made]=stampSheets([{workflow_id:'W3',sheet:{...close,no_date:'shows Check',closed:'Check until closed',design:{...close.design,from:'2020-01-01'}}}],'2026-12-27');
assert.equal(made.sheet.design.from,'2026-12-01',"code sets the first month run, never the writer");
assert.deepEqual(made.sheet.shows['Closed on time'],['Yes','No','Open']);
for(const key of ['no_date','closed'])assert.match(made.sheet[key],/^handled by the built file: Status shows only Open; Overdue; Closed/);
assert.doesNotMatch(JSON.stringify(made.sheet),/\bCheck\b/);
assert.match(designFor(made.sheet).text,/Status shows only: Open; Overdue; Closed; Marked closed, not complete/);
assert.equal('from' in stampSheets([{workflow_id:'W3',sheet:{...close,design:{...close.design,from:'2020-01-01'}}}])[0].sheet.design,false,'no plan date, no start month');

console.log('plan-agrees: ok');
