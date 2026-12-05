// The read gate: no paid run until the previous batch's every output is read and its fixes are in this checkout.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,utimesSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {readGate} from './e2e/read-gate.mjs';
const root=mkdtempSync(join(tmpdir(),'readgate-'));const prev=join(root,'on-aaa'),cur=join(root,'on-bbb');
mkdirSync(join(prev,'p1'),{recursive:true});mkdirSync(join(prev,'p2'),{recursive:true});mkdirSync(cur);
writeFileSync(join(prev,'p1','blueprint-1.md'),'x');writeFileSync(join(prev,'p2.log'),'PASS a\nFAILED actual_fulfillment\n');writeFileSync(join(prev,'p3.log'),'PASS all\n');
const old=new Date(Date.now()-60000);utimesSync(cur,old,old);
const yes=()=>true,no=()=>false;
assert.equal(readGate({root,current:cur,isAncestor:yes}),'on-aaa has 2 output(s) and no READ.md: read every one before paying for another run');
writeFileSync(join(prev,'READ.md'),'READ blueprint-1.md — findings: 2\nFIXED IN abc1234\n');
assert.match(readGate({root,current:cur,isAncestor:yes}),/does not list: p2\.log/,'a failed run must be read too; a passing log is not an output');
writeFileSync(join(prev,'READ.md'),'READ blueprint-1.md — findings: 2\nREAD p2.log — findings: 1\n');
assert.match(readGate({root,current:cur,isAncestor:yes}),/3 finding\(s\) and no FIXED IN/);
writeFileSync(join(prev,'READ.md'),'READ blueprint-1.md — findings: 2\nREAD p2.log — findings: 1\nNO FINDINGS\n');
assert.match(readGate({root,current:cur,isAncestor:yes}),/says NO FINDINGS but lists 3/);
writeFileSync(join(prev,'READ.md'),'READ blueprint-1.md — findings: 2\nREAD p2.log — findings: 1\nFIXED IN abc1234\n');
assert.match(readGate({root,current:cur,isAncestor:no}),/does not contain/,'the fix must be in the checkout that pays');
assert.equal(readGate({root,current:cur,isAncestor:yes}),null);
assert.equal(readGate({root:join(root,'none'),current:cur,isAncestor:yes}),null,'no earlier batch: first run may go');
const sh=readFileSync(new URL('./e2e/mac-run.sh',import.meta.url),'utf8');
const call=sh.indexOf('node "$repo/scripts/e2e/read-gate.mjs" "$evidence" "$repo" || exit 2');assert.ok(call>0&&call<sh.indexOf('PAID_AI_TEST_CALLS_MAX_10_USD_3" ] ||'),'the gate runs before any paid call');
// Paid batch on 76d8e89: a run that died on a plain error left no FAILED line, so the gate could not list it. The
// real cleanup trap from mac-run.sh, run in bash with a forced failure, must name it; a clean exit stays silent.
import('node:child_process').then(({spawnSync})=>{
 const fn=sh.split('\n').find(l=>l.startsWith('cleanup(){'));assert.ok(fn,'mac-run.sh has no cleanup trap');
 const run=code=>spawnSync('bash',['-c',`work=$(mktemp -d); listen_pid=""; ${fn}\ntrap cleanup EXIT; exit ${code}`],{encoding:'utf8'});
 const bad=run(3);assert.equal(bad.status,3);assert.match(bad.stderr,/^FAILED mac-run exit 3$/m,'a failed run must print FAILED for the read gate');
 const good=run(0);assert.equal(good.status,0);assert.doesNotMatch(good.stderr,/FAILED/);
 // Each run starts from an empty database: any leftover stack of the same project is stopped and wiped first.
 const wipe=sh.indexOf('\nsupabase stop --no-backup >/dev/null 2>&1 || true\nsupabase start');assert.ok(wipe>0,'a leftover stack must be wiped before supabase start');
 console.log('read gate PASS');
});
