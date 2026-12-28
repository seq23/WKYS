// An editor edit the admission checks leave out goes back to the editor, with the reason, in the next repair round
// (individual free run, 18 Dec 2026: the same step-7 fix was refused four rounds running and never seen again).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {leftOutFindings} from '../server/automation.mjs';
const f=leftOutFindings([{at:'For your situation#2',field:'body',why:'a sentence names a tool the plan never decided'},{at:'decisions#W1',field:'owner',why:'not a descriptive fact'},{at:'',why:'x'}]);
assert.equal(f.length,1,'decision edits and nameless edits are not sent back');
assert.equal(f[0].section,'For your situation');assert.match(f[0].issue,/For your situation#2 body .*a sentence names a tool the plan never decided/);
assert.equal(leftOutFindings(Array.from({length:9},(_,i)=>({at:'Architecture#'+i,field:'x',why:'y'}))).length,4,'at most four, so the checker\'s own findings still fit');
// A refused record edit the editor may send again goes back too, under the section that prints the field.
const back=leftOutFindings([{at:'decisions#W1',field:'access',why:'access keeps the same rows'},{at:'decisions#W1',field:'legal_waits',why:'y'},{at:'decisions#plan',field:'redaction_rule',why:'z'}]);
assert.deepEqual(back.map(x=>x.section),['Build specifications','Prioritized opportunities','Executive summary']);
assert.match(back[0].issue,/decisions#W1 access .*access keeps the same rows/);
{const {editRecord}=await import('../server/blueprint-editor.mjs'),{LEGAL_WAITS_RULE}=await import('../server/legal-gate.mjs');
 const decided={decisions:{workflows:[{workflow_id:'W1',legal_waits:'workflow',access:[{person:'You',tool:'Drive',role:'Editor',given_by:'You'}]}]}};
 const why=(field,value)=>editRecord(decided,[{at:'decisions#W1',field,value}]).refused[0].why;
 assert.match(why('access',[]),/access is the whole list, and each row has person, role, tool and given_by/,'the refusal says what may change');
 assert.equal(why('legal_waits','nothing'),LEGAL_WAITS_RULE);
 // One rule on what may narrow a legal gate, to the writer, the editor and the checker (review, 28 Dec 2026).
 const {DECISIONS_SHAPE}=await import('../server/decided-facts.mjs'),{PLAN_RULES}=await import('../server/assessment-structure.mjs'),{DECIDED_CHECK}=await import('../server/assessment-review.mjs'),{editorPrompt}=await import('../server/blueprint-editor.mjs');
 for(const [who,text] of [['writer decisions',DECISIONS_SHAPE],['writer plan rules',PLAN_RULES],['checker',DECIDED_CHECK],['editor',editorPrompt({},'2026-12-28',{decided:{decisions:{}}})]])
  assert.ok(text.includes(LEGAL_WAITS_RULE),who+' is told what may hold only the AI step');
 assert.match(LEGAL_WAITS_RULE,/any case you are not sure of/);
 assert.doesNotMatch(PLAN_RULES,/keeps the workflow from going live/,'the writer is not also told every counsel step holds the whole workflow');}
// Wiring: the round-0 and every repair round's refusals feed the next repair round's findings.
const src=readFileSync(new URL('../server/automation.mjs',import.meta.url),'utf8');
assert.match(src,/\[\.\.\.leftOut,\.\.\.answerable\(\)\]/,'the repair round reads leftOut first, ahead of pending or review findings');
assert.match(src,/answerable=\(\)=>\(pending\?\.findings\|\|review\.findings\)\.filter/,'and those are the pending or review findings a repair can reach');
assert.equal((src.match(/leftOut=leftOutFindings\(out\.refused\)/g)||[]).length,2,'round 0 and each repair round record their refusals');
// A designed sheet's rule can never be edited, so its refusal is not sent back to be written again; on any other sheet it is.
{const {editRecord}=await import('../server/blueprint-editor.mjs'),{designFor}=await import('../server/sheet-designs.mjs');
 const designed={file:'Claims',design:{use:'follow-up',item:'Client'}},plain={file:'Claims'};assert.ok(designFor(designed),'the sample sheet is a designed one');
 const sent=(sheet,value)=>leftOutFindings(editRecord({decisions:{workflows:[{workflow_id:'W1',sheet}]}},[{at:'decisions#W1',field:'no_date',value}]).refused).length;
 assert.equal(sent(designed,'a new rule'),0,'a designed sheet rule is never asked for again');
 assert.equal(sent(plain,''),1,'an empty value on another sheet is asked for again');}
console.log('EDITOR_LEFT_OUT_PASS refused edits go back to the editor with their reason');
