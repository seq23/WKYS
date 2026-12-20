// The length call (20 Dec 2026): the Blueprint is the read (about 25 pages); the full finished work and each workflow's security
// detail print once, in the Workbook. The Blueprint keeps one line per piece of finished work and a pointer to each.
import assert from 'node:assert/strict';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
const {data,answers}=await fixturePublication();
const v=blueprintVolumes(data,{answers,preparedFor:'Brightline Studio (TEST)'});
const fin=data.sections['Finished work']||[],sec=data.sections['Security and permissions']||[];
assert.ok(fin.length&&sec.length,'the fixture carries finished work and security rows');
const ids=o=>o.outline.map(x=>x.id);
// Blueprint: the list and the pointers, never the full pieces.
assert.ok(ids(v.blueprint).includes('blueprint-finished-work'),'the Blueprint lists the finished work');
for(const r of fin)assert.ok(v.blueprint.html.includes(`<strong>${r.workflow_id}`),`the Blueprint names ${r.workflow_id}'s finished work`);
const longest=fin.map(r=>String(r.prompt||'')).sort((a,b)=>b.length-a.length)[0].slice(0,60);
assert.ok(longest&&!v.blueprint.html.includes(longest.replace(/&/g,'&amp;')),'no full prompt prints in the Blueprint');
assert.ok(!ids(v.blueprint).includes('blueprint-security-and-permissions'),'the per-workflow security table is not in the Blueprint');
assert.match(v.blueprint.html,/in the Workbook, under Security summary/,'the Blueprint points to the security detail');
// Workbook: both in full, once.
assert.ok(ids(v.workbook).includes('workbook-finished-work'),'the Workbook prints the finished work in full');
assert.ok(ids(v.workbook).includes('workbook-security-and-permissions'),'the Workbook prints the security summary');
assert.equal(ids(v.workbook).filter(x=>x==='workbook-finished-work').length,1,'finished work prints once');
console.log('blueprint length: finished work and security detail live in the Workbook; the Blueprint lists and points (8 checks)');
// Her question 20 Dec 2026: the AI handoff kit is named in both volumes, with where to start.
import {AI_HANDOFF_TITLE} from '../server/blueprint-html.mjs';
for(const [n,vol] of [['Blueprint',v.blueprint],['Workbook',v.workbook]]){assert.ok(vol.html.includes(AI_HANDOFF_TITLE)&&vol.html.includes('START-HERE.md'),`the ${n} names the AI handoff kit and START-HERE.md`);}
console.log('ai handoff kit named in both volumes (2 checks)');
