// A failed acceptance run names the line that failed, and nothing else from the error.
import assert from 'node:assert/strict';
import {failureSite,failureCause,withCallSite} from './e2e/failure-site.mjs';
import {createServer} from 'node:http';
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

// 3b. A lost network call (pe-portfolio-operations upgrade, 10 Dec 2026: "TypeError at unknown"). Node's fetch rejects
// with a frameless TypeError; through the runner's wrapped fetch it names the awaiting line here and its network code.
{const closed=createServer();await new Promise(ok=>closed.listen(0,'127.0.0.1',ok));const port=closed.address().port;await new Promise(ok=>closed.close(ok));
 const lost=async f=>{try{await f('http://127.0.0.1:'+port+'/x');}catch(e){return e;}assert.fail('closed port answered');};
 const raw=await lost(fetch);assert.equal(raw.name,'TypeError');
 const wrappedFetch=withCallSite(fetch);const read=async u=>{const r=await wrappedFetch(u);return r.json();};
 const where=new Error().stack.split('\n')[1].match(/:(\d+):\d+/)[1]*1-1;
 const e=await lost(read);
 assert.equal(e.name,'TypeError','wrapper keeps the error type');
 assert.match(failureSite(e),new RegExp('^scripts/acceptance-failure-site-test\\.mjs:'+where+':\\d+$'),'lost fetch names the runner line that awaited it');
 assert.equal(failureCause(e),'ECONNREFUSED');
 assert.equal(failureCause(new Error('x')),undefined);assert.equal(failureCause({cause:{code:'sk_test_123'}}),undefined);}
// The runner's own network calls (its fetch and the real fetch it keeps as oldFetch) go through that wrapper.
{const runner=readFileSync(new URL('./p0-local-payment-acceptance.mjs',import.meta.url),'utf8');
 assert.match(runner,/^const realFetch=globalThis\.fetch,oldFetch=withCallSite\(realFetch\);$/m,'runner fetch is not call-site stamped');
 assert.equal((runner.match(/=globalThis\.fetch[,;]/g)||[]).length,1,'runner keeps a second unwrapped fetch');
 assert.match(runner,/cause:failureCause\(e\)/,'runner failure record drops the network cause');
 // Paid TEST p6 on 83f09d4 (10 Dec 2026): "upgrade at unknown". The runner keeps deep frames and names the upgrade step.
 assert.match(runner,/^Error\.stackTraceLimit=100;$/m,'runner keeps only 10 stack frames');
 for(const s of ['upgrade_agreement','upgrade_signing','upgrade_checkout','upgrade_credit'])assert.match(runner,new RegExp("phase='"+s+"';"),'upgrade step not named: '+s);}

// 4. The real runner, failing on its first check (no database configured), records and prints the line.
const r=spawnSync(process.execPath,['scripts/p0-local-payment-acceptance.mjs','--run'],{encoding:'utf8',env:{PATH:process.env.PATH,HOME:process.env.HOME}});
assert.notEqual(r.status,0);
assert.match(r.stderr,/^FAILED configuration at scripts\/p0-local-payment-acceptance\.mjs:\d+:\d+( \([a-zA-Z]+\))?: /m);
const receiptPath=/Receipt: (\S+)/.exec(r.stdout)?.[1];assert.ok(receiptPath,'runner names its receipt');
try{const failure=JSON.parse(readFileSync(receiptPath,'utf8')).failure;assert.match(failure.at,/^scripts\/p0-local-payment-acceptance\.mjs:\d+:\d+$/);assert.equal(failure.phase,'configuration');}
finally{rmSync(receiptPath,{force:true});}
console.log('acceptance failure site: ok');
