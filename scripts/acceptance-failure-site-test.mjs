// A failed acceptance run names the line that failed, and nothing else from the error.
import assert from 'node:assert/strict';
import {failureSite} from './e2e/failure-site.mjs';
import {readFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

// 1. An assert thrown here is named as this file and this line.
let caught;const line=new Error().stack.split('\n')[1].match(/:(\d+):\d+/)[1]*1+1;
try{assert.ok(true);assert.equal(1,2);}catch(e){caught=e;}
// line and column: the second check on the line is named, not the first.
assert.equal(failureSite(caught),'scripts/acceptance-failure-site-test.mjs:'+line+':'+(readFileSync(new URL(import.meta.url),'utf8').split('\n')[line-1].indexOf('equal(1,2)')+1));

// 2. Frames outside the repository (node internals, node_modules) are skipped.
const fake={stack:'AssertionError: secret value 4242\n    at x (node:internal/x:1:1)\n    at y (/repo/node_modules/a/b.js:9:9)\n    at z (/repo/scripts/run.mjs:271:5)'};
assert.equal(failureSite(fake,'/repo'),'scripts/run.mjs:271:5');
assert.equal(failureSite({stack:'Error\n    at file:///repo/functions/api/funnel/[[path]].js:236:3'},'/repo'),'functions/api/funnel/[[path]].js:236:3');

// 3. No stack, nothing in the repository, or a strange path: "unknown", never a value.
assert.equal(failureSite(undefined),'unknown');
assert.equal(failureSite({stack:'Error: token sk_test_123'}),'unknown');
assert.equal(failureSite({stack:'Error\n    at a (/elsewhere/x.js:1:1)'},'/repo'),'unknown');
assert.equal(failureSite({stack:'Error\n    at a (/repo/scripts/a b$c.js:1:1)'},'/repo'),'unknown');
for(const r of [failureSite(fake,'/repo')])assert.ok(!r.includes('4242'));

// 4. The real runner, failing on its first check (no database configured), records and prints the line.
const r=spawnSync(process.execPath,['scripts/p0-local-payment-acceptance.mjs','--run'],{encoding:'utf8',env:{PATH:process.env.PATH,HOME:process.env.HOME}});
assert.notEqual(r.status,0);
assert.match(r.stderr,/^FAILED configuration at scripts\/p0-local-payment-acceptance\.mjs:\d+:\d+( \([a-zA-Z]+\))?: /m);
const receiptPath=/Receipt: (\S+)/.exec(r.stdout)?.[1];assert.ok(receiptPath,'runner names its receipt');
try{const failure=JSON.parse(readFileSync(receiptPath,'utf8')).failure;assert.match(failure.at,/^scripts\/p0-local-payment-acceptance\.mjs:\d+:\d+$/);assert.equal(failure.phase,'configuration');}
finally{rmSync(receiptPath,{force:true});}
console.log('acceptance failure site: ok');
