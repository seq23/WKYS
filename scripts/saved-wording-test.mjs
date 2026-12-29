#!/usr/bin/env node
// A saved plan read today says what the kit around it does: old sentences are corrected at render time, the GitHub row
// follows the tools the buyer really uses, and no example names a job the kit does not have. All data here is made up.
import assert from 'node:assert/strict';
import {savedWording} from '../server/saved-wording.mjs';
import {publicationExport} from '../server/assessment-exports.mjs';
import {setupFacts,ruleBlock,compactRules,yourSetupPage,usesGitHub,safetyLines} from '../server/your-setup.mjs';
import {handoffZipFiles} from '../server/handoff-zip.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

const say=(text,answers)=>savedWording({x:[{body:text}]},answers).x[0].body;
const combined={buyer_family:'combined',c5_approvals:[]},champion={buyer_family:'champion'};

// The one text file has one name.
assert.equal(say('Keep the setup text file open. Both setup text files stay.',combined),'Keep the everything-in-one.txt file open. Both everything-in-one.txt files stay.');

// A buyer who is the owner is "you"; a buyer who is not keeps the role.
assert.equal(say('One Claude seat for Owner and 2 seats for Owner.',combined),'One Claude seat for you and 2 seats for you.');
assert.equal(say('One Claude seat for Owner.',champion),'One Claude seat for Owner.');
const line={x:[{body:'Invoices, owner: the Approver.'}]},signs=(who,answers)=>savedWording(line,answers,{c5_approver:who,c5_approvals:[{who}]}).x[0].body;
assert.equal(signs('Owner',combined),'Invoices, owner: you.');
assert.equal(signs('Owner',champion),'Invoices, owner: the Approver.','a champion is not the owner who signs');
assert.equal(signs('Office manager',combined),'Invoices, owner: the Approver.');

// With no avoidable cash entered the money figures carry none.
const carried='The avoidable software cost you entered is carried in Costs and capacity.';
assert.equal(say(carried,{...combined,finance_avoidable_cash_month_usd:'0'}),'The avoidable software cost you entered is not counted in the Costs and capacity money figures.');
assert.equal(say(carried,{...combined,finance_avoidable_cash_month_usd:'500'}),carried);

// A plan that says it misses the 2-hour target cannot also make that target a pass bar.
const bar='Pass: invoices leave on time, and personal admin stays under 2 hours that week. Stop if it climbs back over 2 hours.';
const miss='This plan does not meet your under-2-hour goal yet.';
assert.equal(savedWording({x:[{body:miss},{body:bar}]},combined).x[1].body,'Pass: invoices leave on time. Stop if it is still over 2 hours.');
assert.equal(say(bar,combined),bar);
// With the 2-hour test gone from the bar, no assumption may still say that test depends on the logged rows.
const rows='Admin rows are logged the day each task is done; without them the 2-hour part of the bar cannot be read.';
assert.equal(savedWording({x:[{body:miss},{body:rows}]},combined).x[1].body,'Admin rows are logged the day each task is done.');
assert.equal(say(rows,combined),rows);

// The export a buyer downloads goes through the same correction, not only the helper.
const planted=d=>{d.sections['For your situation'][0].body='Keep the setup text file open. Open the handoff file first.';return d;};
const {data:approved,answers}=await fixturePublication({mutate:planted});
assert.equal(approved.sections['For your situation'][0].body,'Keep the everything-in-one.txt file open. Open the handoff file first.');

// A real publication records its approver beside the sections (export_json.decisions), not inside them.
const {pub,answers:ownerAnswers}=await fixturePublication({mutate:d=>{d.sections['For your situation'][0].body='Invoices, owner: the Approver.';return d;}});
const signedBy=async who=>(await publicationExport({...pub,export_json:{...pub.export_json,decisions:{c5_approver:who,c5_approvals:[{who}]}}},ownerAnswers)).sections['For your situation'][0].body;
assert.equal(await signedBy('Owner'),'Invoices, owner: you.');
assert.equal(await signedBy('Office manager'),'Invoices, owner: the Approver.');

// In the zip, "the handoff file" is named as the file that ships, and no workflow file forbids the steps the guide runs.
const files=handoffZipFiles(approved,answers,{preparedFor:'Sample'}).files;
const texts=Object.entries(files).filter(([name,text])=>typeof text==='string'&&name!=='your-answers.json');
assert.ok(texts.some(([,t])=>t.includes('Open everything-in-one.txt first.')),'the planted sentence reaches the kit, renamed');
for(const [name,t] of texts)assert.doesNotMatch(t,/\b[Tt]he handoff file\b/,`${name} names a file that does not exist`);
const workflows=texts.filter(([name])=>name.startsWith('workflows/')&&name.endsWith('.md'));
assert.ok(workflows.some(([,t])=>t.includes('Implementation steps (work through them with me, one at a time):')),'the fixture kit has steps');
for(const [name,t] of texts)assert.doesNotMatch(t,/do not execute automatically/,name);

// The example job is one this kit has.
const home=setupFacts({},{lane:'personal',family:'combined',order:['W3']});
assert.match(ruleBlock(home),/switch W3 to BUY/);
assert.match(compactRules(home,ruleBlock(home),6000),/switch W3 to BUY/);
const page=yourSetupPage(home,{picks:['**W3: Meal plan**']});
assert.match(page,/Switch W3 to BUY/);
assert.doesNotMatch(page+ruleBlock(home),/switch W1\b/i);
assert.match(page,/monthly spend cap before you buy anything/);
assert.match(ruleBlock(setupFacts({},{family:'solo'})),/switch W1 to BUY/);

// Combined: GitHub only when the buyer's own tools name it; each side is called what it is.
const work=(family,extra={})=>setupFacts({},{family,...extra});
assert.equal(usesGitHub(work('combined')),false);
assert.equal(usesGitHub(work('combined',{workflowTools:['GitHub and Gmail']})),true);
assert.equal(usesGitHub(work('owner')),true);
assert.match(yourSetupPage(work('combined')),/In the tools your plan names/);
assert.doesNotMatch(yourSetupPage(work('combined')),/GitHub for your work/);
assert.match(yourSetupPage(work('combined',{workflowTools:['GitHub']})),/Private folders in GitHub for your work/);
assert.match(yourSetupPage(work('combined',{lane:'business'})),/your business/);
assert.match(yourSetupPage(work('combined',{lane:'personal'})),/your household/);
assert.doesNotMatch(yourSetupPage(work('combined',{lane:'business'})),/your business and your household/);

console.log('PASS saved wording, job ids, GitHub row and side names');
