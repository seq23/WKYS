#!/usr/bin/env node
// The build/buy switch in the setup kit: the recommended way is ticked, every listed way has its own steps.
import assert from 'node:assert/strict';
import {pickRows,pickSection,pickList,splitByLabel} from '../server/kit-picks.mjs';
import {handoffZipFiles} from '../server/handoff-zip.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

const approach=rec=>`BUY: a booking product such as the one you already trial (a consumer plan that may not receive client emails). CONFIGURE: your calendar's own booking page. BUILD: a form that writes to a sheet. HYBRID: your calendar plus one reminder script. RECOMMENDED: ${rec}`;
const TRADE='BUY: cost is a monthly fee; maintenance is the vendor\'s. CONFIGURE: cost is nothing new; maintenance is yours. BUILD: cost is your time; maintenance is yours. HYBRID: cost is a little time; maintenance is shared.';
const approvedWith=rec=>({sections:{
 'Implementation options':[{workflow_id:'W1',approach:approach(rec),tradeoff:TRADE,scope:'',exclusion:''}],
 'Build specifications':[{workflow_id:'W1',system:'Google Calendar and Gmail'}]}});
// A solo service owner, the nearest fixture to a solo fitness coach (there is no coach fixture).
const SOLO={runner:'computer',inside:false,zero:false,locked:false,family:'solo',money:{line:'$0 to $50 a month'}};

assert.deepEqual(Object.keys(splitByLabel(approach('BUILD'))),['BUY','CONFIGURE','BUILD','HYBRID']);
assert.ok(!splitByLabel(approach('BUILD')).HYBRID.includes('RECOMMENDED'),'the recommendation line is not part of an option');

const list=rec=>pickList(pickRows(approvedWith(rec),['W1']),{names:{W1:'Booking'},wfFile:id=>`workflows/${id}-booking.md`}).join('\n\n');
for(const [rec,other] of [['BUILD','BUY'],['BUY','BUILD']]){
 const md=list(rec),[row]=pickRows(approvedWith(rec),['W1']),file=pickSection(row,SOLO);
 assert.match(md,new RegExp(`- \\[x\\] ${rec}, [^\\n]*\\(recommended\\)`),`${rec} is ticked`);
 assert.match(md,new RegExp(`- \\[ \\] ${other}, `),`${other} can be ticked instead`);
 assert.equal((md.match(/- \[x\]/g)||[]).length,1,'exactly one tick');
 assert.match(md,/BUY, buy a ready-made product[^\n]*: cost is a monthly fee/,'each way shows its cost before setup');
 assert.ok(file.includes('switch W1 to ')&&file.includes(`### ${other}:`),'the file says how to switch and has the other way');
}
const [built]=pickRows(approvedWith('BUILD'),['W1']),[bought]=pickRows(approvedWith('BUY'),['W1']);
const part=(text,way)=>text.split('\n### ').find(x=>x.startsWith(`${way}:`))||'';
const toBuy=part(pickSection(built,SOLO),'BUY'),toBuild=part(pickSection(bought,SOLO),'BUILD');
assert.match(toBuy,/Pick the product/);
assert.match(toBuy,/pay on the maker's own site/);
assert.match(toBuy,/Google Calendar and Gmail/,'BUY connects to what the job uses');
assert.match(toBuy,/consumer plan that may not receive client emails/,'the Blueprint\'s own reservation is shown');
assert.match(toBuy,/cost is a monthly fee/);
assert.match(toBuild,/Build W1 the BUILD way/);
assert.match(toBuild,/free tools you already have/);
assert.doesNotMatch(toBuild,/Pick the product/,'build steps are not buy steps');
assert.match(part(pickSection(built,SOLO),'BUILD'),/Steps, settings and prompts/,'the recommended way points at the Blueprint steps');
assert.match(pickSection(built,SOLO),/Never paste one into your AI/);

// The floor on every way, by buyer.
assert.match(pickSection(built,{...SOLO,locked:true}),/data terms/);
assert.match(pickSection(built,{...SOLO,inside:true}),/Ask IT first/);
assert.match(pickSection(built,{...SOLO,family:'technology'}),/single sign-on/);
assert.match(pickSection(built,{...SOLO,family:'ai_leader'}),/which model reads it/);

// A thin Blueprint row keeps its own text and a checklist, and offers no tick.
const [thin]=pickRows({sections:{'Implementation options':[{workflow_id:'W1',approach:'Use your calendar.',tradeoff:'Little to keep up.'}]}},['W1']);
assert.match(pickSection(thin,SOLO),/Use your calendar\./);
assert.match(pickSection(thin,SOLO),/do this next/);
assert.deepEqual(pickList([thin],{names:{W1:'Booking'},wfFile:()=>''}),[]);

const noCap=pickSection(thin,{...SOLO,money:{id:'suggest',line:'Not set yet: suggest one for me.'}});
assert.match(noCap,/have not set a monthly spend cap yet/);
assert.doesNotMatch(noCap,/spend cap: Not set/,'no doubled colon when no cap was given');

// In a whole kit: the tick list, the section in each workflow file, and the rule the AI reads.
const {data:approved,answers}=await fixturePublication();
approved.sections['Implementation options']=approved.sections['Implementation options'].map(r=>({...r,approach:approach('BUILD'),tradeoff:TRADE}));
const kit=handoffZipFiles(approved,answers,{preparedFor:'Sample'}),files=kit.files;
assert.ok(kit.workflowIds.length>0);
assert.match(files['YOUR-SETUP.md'],/## Build or buy: your pick for each job/);
for(const id of kit.workflowIds){
 const name=Object.keys(files).find(f=>f.startsWith(`workflows/${id}-`));
 assert.ok(files[name].indexOf('## Which way you do this')>0&&files[name].indexOf('## Which way you do this')<files[name].indexOf('## Steps, settings and prompts'),`${name} has the switch above its steps`);
 assert.ok(files['YOUR-SETUP.md'].includes(name),`YOUR-SETUP points at ${name}`);
}
const file=end=>files[Object.keys(files).find(f=>f.endsWith(end))];
assert.match(file('/AGENTS.md'),/switch W1 to BUY/);
assert.match(file('/CLAUDE.md'),/switch W1 to BUY/);
assert.match(file('/chatgpt-instructions.txt'),/YOUR-SETUP.md/);
console.log('kit your-setup switch: ok');
