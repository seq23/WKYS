// Refusal levels (root fix 19 Dec 2026; her rulings: "i dont want my entire blueprint held up by things like this";
// "Everything else gets repaired. If it can't be repaired, it becomes a flag in your founder review and the Blueprint still
// ships ... it needs 3 tries"). Every refusal code has a level and an owner; the red list and the hard stops are pinned, so a
// change that adds a red item or a new way to hold fails here unless this test is changed with her yes.
import assert from 'node:assert/strict';
import {ADMISSION_REFUSALS,REFUSAL_LEVELS,refusalClass,waivable} from '../server/assessment-jobs.mjs';
import {need,withWaived,waived} from '../server/funnel.mjs';
import {ADMISSION_REPAIRS_MAX,REVIEW_REPAIRS_MAX,WRITER_CALL_REWRITES} from '../server/blueprint-limits.mjs';
const levels=Object.keys(ADMISSION_REFUSALS).map(c=>[c,refusalClass(c)]);
for(const [c,{level,owner}] of levels){assert.ok(REFUSAL_LEVELS.includes(level),c+' has a level');assert.ok(['code','writer'].includes(owner),c+' has an owner');}
// The red list, pinned (a flag she clears with a reason before release).
assert.deepEqual(levels.filter(([,v])=>v.level==='red').map(([c])=>c).sort(),['QA_UNSAFE_CLAIM_OR_ACTION','QA_UNVERIFIED_REFERENCE','UNSUPPORTED_CAPABILITY_EVIDENCE']);
// Hard stops, pinned: a secret, hidden markup, and drafts that cannot be rendered or read (our render, the evidence snapshot).
assert.equal(refusalClass('QA_CREDENTIAL_PATTERN').level,'secret');assert.equal(refusalClass('QA_UNSAFE_TEXT').level,'unfinished');
for(const [c,why] of Object.entries(ADMISSION_REFUSALS))if(why&&c!=='QA_CREDENTIAL_PATTERN')assert.equal(refusalClass(c).level,'unfinished',c+' is ours or the evidence snapshot: unfinished');
// Money (her words: several paid tools are no issue, a price a little off is no big deal): never red, owned by code.
for(const c of ['COST_EVIDENCE_MISMATCH_SETUP_COST','COST_EVIDENCE_MISMATCH_RECURRING_COST','PAGE_DIFFERS_FROM_COSTS_AND_CAPACITY','QA_UNSUPPORTED_FINANCIAL_CLAIM'])assert.ok(waivable(c)&&refusalClass(c).level==='note',c+' is a note');
// Style is cleanup: never reaches her.
for(const c of ['QA_BANNED_WORD','QA_PERSONAL_JARGON','QA_SOLO_TEAM'])assert.equal(refusalClass(c).level,'cleanup');
// Structure: shape the renderer reads is unfinished; content floors are notes.
for(const c of ['STRUCTURE_INVALID_JSON','STRUCTURE_INVALID_FIELDS_EXECUTIVE_SUMMARY','STRUCTURE_UNKNOWN_WORKFLOW_REFERENCE_ARCHITECTURE','STRUCTURE_DEPTH_FLOOR_30_60_90_ROADMAP_NEEDS_3_RECORDS_FOR_1_WORKFLOW','STRUCTURE_REPORT_TOO_LONG_9_CHARACTERS'])assert.equal(refusalClass(c).level,'unfinished',c);
for(const c of ['STRUCTURE_TOO_LONG_BUILD_SPECIFICATIONS_STEPS_HOLDS_AT_MOST_8000_CHARACTERS','STRUCTURE_DEPTH_FLOOR_FINISHED_WORK_STEPS','STRUCTURE_UNMATCHED_INTAKE_EVIDENCE_ACCEPTANCE_AND_ROLLBACK','STRUCTURE_DUPLICATE_THREE_QUICK_WINS'])assert.equal(refusalClass(c).level,'note',c);
// Three tries everywhere.
assert.equal(ADMISSION_REPAIRS_MAX,3);assert.equal(REVIEW_REPAIRS_MAX,3);assert.equal(WRITER_CALL_REWRITES+1,3);
// The waiver: only the exact waived messages pass, every hit is recorded, and it ends with the call.
{const r=withWaived(['Structured assessment: Duplicate Three quick wins'],()=>{need(false,502,'Structured assessment: Duplicate Three quick wins');assert.throws(()=>need(false,502,'Structured assessment: Invalid JSON.'));return waived('other');});
 assert.deepEqual(r,{value:false,hits:['Structured assessment: Duplicate Three quick wins']});
 assert.throws(()=>need(false,502,'Structured assessment: Duplicate Three quick wins'),'the waiver ends with its call');}
console.log('Refusal levels: every code has a level and owner; red list and hard stops pinned; money a note; three tries; waiver exact and scoped.');
