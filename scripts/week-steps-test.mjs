// The week-by-week plan is set as lines a person can follow and tick, and no word of it is added or lost.
import assert from 'node:assert/strict';
import {sentences,weekParts} from '../server/week-steps.mjs';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {shownText} from '../server/render-records.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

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
console.log('week steps: numbered steps tick, done is set apart, no word lost');
