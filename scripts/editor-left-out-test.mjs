// An editor edit the admission checks leave out goes back to the editor, with the reason, in the next repair round
// (individual free run, 18 Dec 2026: the same step-7 fix was refused four rounds running and never seen again).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {leftOutFindings} from '../server/automation.mjs';
const f=leftOutFindings([{at:'For your situation#2',field:'body',why:'a sentence names a tool the plan never decided'},{at:'decisions#W1',field:'owner',why:'not a descriptive fact'},{at:'',why:'x'}]);
assert.equal(f.length,1,'decision edits and nameless edits are not sent back');
assert.equal(f[0].section,'For your situation');assert.match(f[0].issue,/For your situation#2 body .*a sentence names a tool the plan never decided/);
assert.equal(leftOutFindings(Array.from({length:9},(_,i)=>({at:'Architecture#'+i,field:'x',why:'y'}))).length,4,'at most four, so the checker\'s own findings still fit');
// Wiring: the round-0 and every repair round's refusals feed the next repair round's findings.
const src=readFileSync(new URL('../server/automation.mjs',import.meta.url),'utf8');
assert.match(src,/\[\.\.\.leftOut,\.\.\.\(pending\?\.findings\|\|\[\.\.\.review\.findings/,'the repair round reads leftOut first, ahead of pending or review findings');
assert.equal((src.match(/leftOut=leftOutFindings\(out\.refused\)/g)||[]).length,2,'round 0 and each repair round record their refusals');
console.log('EDITOR_LEFT_OUT_PASS refused edits go back to the editor with their reason');
