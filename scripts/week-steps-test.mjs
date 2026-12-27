// The week-by-week plan is set as lines a person can follow and tick, and no word of it is added or lost.
import assert from 'node:assert/strict';
import {sentences,weekParts,formulaParts,clauses} from '../server/week-steps.mjs';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {shownText} from '../server/render-records.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
import {stepShapeFindings} from '../server/build-walk.mjs';
import {writerFindings} from '../server/blueprint-writer.mjs';
import {structureFindings} from '../server/blueprint-buyer-read.mjs';
import {cleanText} from '../server/decided-facts.mjs';

const words=text=>text.replace(/[;¶]/g,' ').split(/\s+/).filter(Boolean).join(' ');
const all=p=>[...p.lead,...p.steps,...p.rest,p.done].join(' ');

const NUMBERED='One setup, 7 hours: email 2, invoicing 1. The setup, with pauses after steps 2, 4 and 6: 1 check the admin console; 2 create the folders. Name them by client; 3 add the Gmail labels; 4 log minutes in the time log: time every email. Then count the sent ones. Done when 8 of 10 practice drafts pass.';
const numbered=weekParts(NUMBERED);
assert.deepEqual(numbered.steps,['1 check the admin console','2 create the folders. Name them by client','3 add the Gmail labels','4 log minutes in the time log: time every email.'],'each numbered step is one item, and the last ends at its own sentence');
assert.deepEqual(numbered.rest,['Then count the sent ones.']);
assert.equal(numbered.done,'Done when 8 of 10 practice drafts pass.');
assert.equal(words(all(numbered)),words(NUMBERED),'no word of a numbered week is added or lost');

assert.deepEqual(weekParts('Set up as follows. Step 1, Monday: build the sheet. Step 2: test it. This week is done when both pass.').steps,['Step 1, Monday: build the sheet.','Step 2: test it.'],'"Step N" numbering is read too');

// Numbers that are not steps stay in their sentence.
const PROSE='Hold the 4 pm sitting. It takes 3.5 hours: 2 for email and 1.5 for invoices. Run steps 2, 4 and 6. Split the hour: 2 for email; 4 for invoices; 6 for clients. You are done when the log has 1 row a day.';
const prose=weekParts(PROSE);
assert.deepEqual(prose.steps,[],'times and amounts are not steps');
assert.deepEqual(prose.lead,['Hold the 4 pm sitting.','It takes 3.5 hours: 2 for email and 1.5 for invoices.','Run steps 2, 4 and 6.','Split the hour: 2 for email; 4 for invoices; 6 for clients.']);
assert.equal(prose.done,'You are done when the log has 1 row a day.');

// A full stop inside a formula, a bracket or after a short title does not cut the sentence.
assert.deepEqual(sentences('Paste =IF(A2="Late. Chase","x","") into J2. Ask Dr. Lee (the owner. Not the clerk) first.'),
 ['Paste =IF(A2="Late. Chase","x","") into J2.','Ask Dr. Lee (the owner. Not the clerk) first.']);
assert.deepEqual(weekParts('First line.¶Second line. Done when it is sent.'),{lead:['First line.','Second line.'],steps:[],rest:[],done:'Done when it is sent.'},'line marks in the text stay line breaks');
assert.deepEqual(weekParts(''),{lead:[],steps:[],rest:[],done:''});

// On the page: one block a week, a box on each numbered step and on what "done" means.
const {answers,data}=await fixturePublication({n:4});
const [first,...others]=data.sections['First five weeks'];
data.sections['First five weeks']=[{...first,week:'1',owner:'You',hours:'7',actions:NUMBERED,unknowns_or_assumptions:'Your payment terms are assumed.'},
 {...first,week:'2',actions:PROSE},...others];
const html=blueprintVolumes(data,{answers,preparedFor:'Fixture (TEST)'}).blueprint.html;
const weeks=html.split('<div class="week">').slice(1);
assert.equal(weeks.length,others.length+2,'every week prints as its own block');
const ticks=block=>block.split('<span class="tick"></span>').length-1;
assert.equal(ticks(weeks[0]),5,'four steps and the done line each have a box');
assert.equal(ticks(weeks[1]),1,'a week with no numbered steps has one box, on what done means');
assert.match(weeks[1],/<p class="week-done"><span class="tick"><\/span>You are done when/);
assert.match(weeks[0],/Week 1<span class="week-who">Owner: You · Hours: 7</);
assert.ok(weeks[0].includes('<b>Assumptions to confirm:</b> Your payment terms are assumed.'),'the other fields of the week still print');
const shown=shownText(weeks[0]);
for(const part of [...numbered.lead,...numbered.steps,...numbered.rest,numbered.done])assert.ok(shown.includes(part),'on the page: '+part);

// A week with no "done" line still has something to tick: the week itself.
data.sections['First five weeks']=[{...first,week:'3',actions:'Hold the sitting.'}];
assert.match(blueprintVolumes(data,{answers,preparedFor:'Fixture (TEST)'}).blueprint.html,/<p class="week-head"><span class="tick"><\/span>Week 3/);
// The shape the writer is asked for: one step to a line, a full formula alone on its own line, "Done when" last.
const SHAPE='Step 1: Make the tab. ¶ Step 2: Paste this into J2: ¶ =IF(B2="","","Due. Chase") ¶ Step 3: Fill it down. ¶ Step 4: Paste this into K2: ¶ =IF(J2="","",J2) ¶ Check 10 rows. Note any miss. ¶ Done when 10 rows match.';
const shape=weekParts(SHAPE);
assert.deepEqual(shape.steps,['Step 1: Make the tab.','Step 2: Paste this into J2:\n=IF(B2="","","Due. Chase")','Step 3: Fill it down.','Step 4: Paste this into K2:\n=IF(J2="","",J2)'],'a formula stays with the step that pastes it, and the step after a formula line is still found');
assert.deepEqual(shape.rest,['Check 10 rows.','Note any miss.']);
assert.equal(shape.done,'Done when 10 rows match.');
assert.equal(words(all(shape)),words(SHAPE),'no word of the shape is added or lost');
assert.deepEqual(weekParts('Step 1: Send the note. ¶ Done when it is sent.').steps,['Step 1: Send the note.'],'one "Step N" is a step');
const led=weekParts('The CFO owns this sheet. Step 1: Open it. ¶ Step 2: Save it.');
assert.deepEqual([led.lead,led.steps],[['The CFO owns this sheet.'],['Step 1: Open it.','Step 2: Save it.']],'a sentence the code put in front does not hide step 1');

// Build specifications "Steps" is set the same way; a plan that arrives without numbers is numbered, a sentence to a step.
const specs=data.sections['Build specifications'];
assert.ok(specs.length>1,'the fixture has build records to check');
data.sections['Build specifications']=[{...specs[0],steps:SHAPE},{...specs[1],steps:'Open the sheet. ¶ Save it.'},...specs.slice(2)];
const paged=blueprintVolumes(data,{answers,preparedFor:'Fixture (TEST)'}).workbook.html;
const cells=[...paged.matchAll(/<th scope="row">Steps<\/th><td>(.*?)<\/td><\/tr>/gs)].map(m=>m[1]);
const set=cells.filter(c=>c.includes('Fill it down.')),whole=cells.filter(c=>c.includes('Open the sheet.'));
assert.deepEqual([set.length,whole.length],[1,1],'both build records print their steps');
assert.equal(ticks(set[0]),5,'four steps and the done line each have a box');
assert.equal(set[0].split('<li>').length-1,4);
assert.match(set[0].replaceAll('<wbr>',''),/J2:<code class="formula">=IF\(B2=&quot;&quot;,&quot;&quot;,&quot;Due\. Chase&quot;\)<\/code><\/li>/,'the formula prints on its own line under its step');
assert.equal(whole[0],'<ol class="steps"><li>Open the sheet.</li><li>Save it.</li></ol>','unnumbered steps are numbered, never one block');

// Missing numbers go to the passing draft's editor round (structure.shape), never into the findings that hold an order.
const WHOLE={'First five weeks':[{week:'2',actions:'Open the sheet. Save it.'},{week:'3',actions:SHAPE}],'Build specifications':[{workflow_id:'W1',steps:'Open the sheet. Save it.'},{workflow_id:'W2',steps:SHAPE},{workflow_id:'W3',steps:''}],'Workflow cards':[{workflow_id:'W1',steps:'Open it.'}]};
const asked=stepShapeFindings(WHOLE);
assert.deepEqual(asked.map(f=>[f.section,f.issue.split(' has no numbered steps')[0]]),[['First five weeks','week 2 actions'],['Build specifications','W1 steps']],'only the two fields people work from, only where the numbers are missing');
const numberless=list=>list.filter(f=>/has no numbered steps/.test(f.issue)).length;
const layer=structureFindings({},WHOLE);
assert.equal(numberless(layer.shape),2,'the code layer files it for the editor round');
assert.equal(numberless(layer.findings),0,'a missing number is never a finding that can hold an order');
assert.equal(numberless(writerFindings(WHOLE,{})),0,'a missing number never spends the writer rewrite allowance');
for(const field of [['Build specifications','steps'],['First five weeks','actions']])
 assert.equal(cleanText(SHAPE,{section:field[0],field:field[1]}),SHAPE,'the clean-up keeps the step numbers and line marks in '+field[0]);
// Build specifications: a formula prints alone and whole, a long run of sheet rules reads a clause to a line, and the
// steps and checks are lists, never one page-long block.
const STATUS='=IF(A5="","",IF(K5<>"","Sent",IF(AND(COUNTIF(A$5:A5,A5)>1,I5=""),"Reopened","Drafted, then sent")))';
const LIVE='=COUNTIFS(A5:A2000,"<>",M5:M2000,"Live")';
const parts=formulaParts(`Status (L5): ${STATUS}, giving Check and Sent. Put B1 ${LIVE}, and the total =B1+B2. Open it.`);
assert.deepEqual(parts.filter(x=>x.formula).map(x=>x.text),[STATUS,LIVE,'=B1+B2'],'each formula is cut out whole, its brackets and quoted commas with it');
assert.deepEqual(parts.filter(x=>!x.formula).map(x=>x.text),['Status (L5):','giving Check and Sent. Put B1','and the total','Open it.']);
assert.deepEqual(formulaParts('Set A1 =SUM(A2 and stop. Share = half.'),[{formula:false,text:'Set A1 =SUM(A2 and stop. Share = half.'}],'an unclosed bracket or a plain equals sign stays in its sentence');
assert.equal(clauses('Sheet rules: blank date shows Check; blank count shows zero; only named rows (a; b) are counted.').length,3);
assert.equal(clauses('Save it; then open it.').length,1,'two clauses stay one line');

const built=await fixturePublication();
const spec=built.data.sections['Build specifications'][0];
spec.steps=`Create the log. Sheet rules: blank date shows Check; blank count shows zero; only named rows are counted. Status (L5): ${STATUS}, giving Sent. Save the prompt.`;
spec.acceptance='A test row shows Check. A blank budget shows Missing. Test rows are cleared.';
const book=blueprintVolumes(built.data,{answers:built.answers,preparedFor:'Brightline Studio (TEST)'}).workbook.html;
const steps=[...book.matchAll(/<ol class="steps">([\s\S]*?)<\/ol>/g)].map(m=>m[1]).find(x=>x.includes('Create the log.'))||'';
assert.equal(steps.split('<li>').length-1,4,'one number to a sentence');
assert.ok(steps.replaceAll('<wbr>','').includes('<code class="formula">=IF(A5=&quot;&quot;'),'the formula prints in its own block');
assert.ok(steps.includes('blank date shows Check;<br>blank count shows zero;<br>only named rows are counted.'),'the sheet rules read a rule to a line');
const checks=[...book.matchAll(/<ul class="steps">([\s\S]*?)<\/ul>/g)].map(m=>m[1]).find(x=>x.includes('A blank budget shows Missing.'))||'';
assert.equal(checks.split('<li>').length-1,3,'the checks are a tick list of their own');
assert.equal(book.split('id="workbook-security-and-permissions"').length-1,1,'the security summary prints once');
console.log('week steps: numbered steps tick, done is set apart, no word lost; build formulas and checks set apart');
