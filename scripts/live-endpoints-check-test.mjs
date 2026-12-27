import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {main,READS,ALEX_QUESTION} from './live-endpoints-check.mjs';
const O='https://wekeepyouspry.com';
const good='Start with the intake step; your first plan covers the biggest time sinks.';
const run=async(handler,argv=[O])=>{const out=[];const code=await main(argv,{fetcher:async(u,o)=>handler(String(u),o),log:x=>out.push(x),wait:async()=>{}});return {code,out:out.join('\n')};};
const J=(status,body)=>new Response(typeof body==='string'?body:JSON.stringify(body),{status});
const okReads=u=>u.includes('availability')||u.includes('terms')||u.endsWith('scheduling')?J(200,{enabled:false}):u.endsWith('/api/health/alex')?J(200,{ok:true,reading:'ok'}):null;
const alex=(res)=>(u,o)=>u.endsWith('/api/concierge')?res(o):okReads(u);
// green: a real answer and every read
{const r=await run(alex(()=>J(200,{ok:true,answer:good})));assert.equal(r.code,0);assert.match(r.out,/ALEX_LIVE OK/);assert.equal((r.out.match(/ENDPOINT_LIVE OK/g)||[]).length,READS.length);}
// The reading count: often_missing is red after a real question and on a setup-only deploy; too few lines to judge is said, not failed; a count
// that cannot be read is never a pass.
{const health=body=>u=>u.endsWith('/api/health/alex')?body():u.endsWith('/api/concierge')?J(200,{ok:true,answer:good}):okReads(u);
 for(const argv of [[O],[O,'--no-model']]){
  const bad=await run(health(()=>J(200,{ok:true,reading:'often_missing'})),argv);assert.equal(bad.code,2,argv.join());assert.match(bad.out,/NAMED STOP \[ALEX_READING_MISSING\]/,argv.join());
  const few=await run(health(()=>J(200,{ok:true,reading:'unknown'})),argv);assert.equal(few.code,0,argv.join());assert.match(few.out,/ALEX_READING unknown/);}
 const gone=await run(health(()=>J(503,{ok:false,error:'budget_unreadable'})));assert.equal(gone.code,2);assert.match(gone.out,/NAMED STOP \[ENDPOINT_UNKNOWN\] \/api\/health\/alex/);}
// the question is the one she named, sent as a real consented POST from the site's own origin
{let seen;await run(alex(o=>{seen=o;return J(200,{ok:true,answer:good});}));assert.equal(JSON.parse(seen.body).questions[0],ALEX_QUESTION);assert.equal(seen.headers.Origin,O);assert.equal(JSON.parse(seen.body).consent,true);}
// every way Alex can be dead is red
for(const [name,res] of [['503',()=>J(503,{ok:false,fallback:true})],['503 named',()=>J(503,{ok:false,error:'not_configured'})],['429 stop',()=>J(429,{ok:false,error:'spend_stop'})],['200 fallback',()=>J(200,{ok:true,fallback:true,answer:good})],['200 empty',()=>J(200,{ok:true,answer:'   '})],['200 short',()=>J(200,{ok:true,answer:'ok'})],['200 ok:false',()=>J(200,{ok:false})],['not JSON',()=>J(200,'<html>')],['throws',()=>{throw new Error('net');}]]){
 const r=await run(alex(res));assert.equal(r.code,2,name);assert.match(r.out,/NAMED STOP \[ALEX_NOT_ANSWERING\]/,name);}
// every public read: an error or fallback body, a 500 or a miss is red; the owner's enabled:false is not
for(const [name,res,stop] of [['500',()=>J(500,{error:'x'}),'ENDPOINT_FAILING'],['fallback',()=>J(200,{fallback:true}),'ENDPOINT_FAILING'],['error key',()=>J(200,{error:'down'}),'ENDPOINT_FAILING'],['html',()=>J(200,'<html>'),'ENDPOINT_FAILING'],['404',()=>J(404,{}),'ENDPOINT_FAILING'],['throws',()=>{throw new Error('net');},'ENDPOINT_UNKNOWN']]){
 const r=await run((u,o)=>u.endsWith('/api/concierge')?J(200,{ok:true,answer:good}):u.endsWith('scheduling')?res():okReads(u));assert.equal(r.code,2,name);assert.match(r.out,new RegExp('NAMED STOP \\['+stop+'\\] /api/scheduling'),name);}
// a bad origin is refused, never probed
{const r=await run(()=>{throw new Error('must not fetch');},['https://evil.example']);assert.equal(r.code,2);assert.match(r.out,/ENDPOINT_UNKNOWN/);}
// the deploy workflow runs it after production upload, and a red turns the job red (no continue-on-error)
// the account's free AI allowance used up: a NAMED NOT_TESTED stop (exit 3), never a pass, never red, never retried; a real failure elsewhere still wins
{let n=0;const r=await run(alex(()=>{n++;return J(429,{ok:false,error:'ai_allowance_used'});}));assert.equal(r.code,3);assert.match(r.out,/NAMED STOP \[ALEX_NOT_TESTED\] AI_ALLOWANCE_USED_UNTIL_00:00_UTC/);assert.doesNotMatch(r.out,/ALEX_LIVE OK|ALEX_NOT_ANSWERING/);assert.equal(n,1,'a spent allowance is not retried');
 const bad=await run((u,o)=>u.endsWith('/api/concierge')?J(429,{ok:false,error:'ai_allowance_used'}):u.endsWith('scheduling')?J(500,{error:'x'}):okReads(u));assert.equal(bad.code,2,'a failing read is still red');assert.match(bad.out,/ENDPOINT_FAILING/);
 const own=await run(alex(()=>J(429,{ok:false,error:'spend_stop'})));assert.equal(own.code,2,'Alex\'s own $5 stop is still red');assert.match(own.out,/ALEX_NOT_ANSWERING/);}
// both workflows run the one script (scripts/alex-live-run.sh, run for real in alex-changed-test.mjs): exit 3 is a warning, every other code stays red; no continue-on-error
{const w=readFileSync(new URL('../scripts/alex-live-run.sh',import.meta.url),'utf8');assert.match(w,/live-endpoints-check\.mjs https:\/\/wekeepyouspry\.com "\$@" \| tee -a [^\n]*\|\| rc=\$\{PIPESTATUS\[0\]\}/);assert.match(w,/if \[ "\$rc" = 3 \]; then echo "::warning::ALEX_NOT_TESTED[^\n]*exit 0; fi\nexit "\$rc"/);
 for(const f of ['deploy.yml','alex-live-check.yml']){const y=readFileSync(new URL('../.github/workflows/'+f,import.meta.url),'utf8');assert.match(y,/scripts\/alex-live-run\.sh/,f);assert.doesNotMatch(y,/continue-on-error/,f);}}
// --no-model (a deploy that did not change Alex): his setup is read, no model is asked: no POST, no /api/concierge, never ALEX_LIVE OK.
{const seen=[];const h=(u,o)=>{seen.push((o?.method||'GET')+' '+u);return u.endsWith('/api/health/alex')?J(200,{ok:true}):okReads(u);};
 const r=await run(h,[O,'--no-model']);assert.equal(r.code,0);assert.match(r.out,/ALEX_SETUP OK \(no model call\)/);assert.doesNotMatch(r.out,/ALEX_LIVE OK/);
 assert.ok(!seen.some(s=>s.startsWith('POST')||s.includes('/api/concierge')),'zero model calls: '+seen.join(','));assert.ok(seen.includes('GET '+O+'/api/health/alex'));
 for(const [name,res] of [['503 not configured',()=>J(503,{ok:false,error:'not_configured'})],['503 unreadable',()=>J(503,{ok:false,error:'budget_unreadable'})],['404',()=>J(404,'nope')],['html',()=>J(200,'<html>')],['ok false',()=>J(200,{ok:false})],['unreachable',()=>{throw new Error('net');}]]){
  const r2=await run((u,o)=>u.endsWith('/api/health/alex')?res():okReads(u),[O,'--no-model']);assert.equal(r2.code,2,name);assert.match(r2.out,/NAMED STOP \[ALEX_NOT_ANSWERING\] ALEX_/,name);assert.doesNotMatch(r2.out,/ALEX_SETUP OK|ALEX_LIVE OK/,name);}}
{const argsFirst=await run((u,o)=>u.endsWith('/api/health/alex')?J(404,'nope'):okReads(u),['--no-model',O]);assert.equal(argsFirst.code,2,'the origin is the first non-flag, and a setup check against a site with no health route is red, never a pass');}
// The preview read-back step itself, run with fake curl, sleep and check-live: one bad read right after an upload is read
// again; a preview that stays broken is red after the third read, never a pass.
{const y=readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');assert.match(y,/shell: bash\b/);
 const block=y.split('- name: Read the preview back')[1].split('        run: |\n')[1].split('\n\n')[0];
 const dir=mkdtempSync(join(tmpdir(),'readback-'));
 writeFileSync(join(dir,'curl'),'#!/bin/sh\nprintf 405\n',{mode:0o755});
 writeFileSync(join(dir,'sleep'),'#!/bin/sh\nexit 0\n',{mode:0o755});
 writeFileSync(join(dir,'node'),'#!/bin/sh\necho x >> "$READS"\n[ "$(wc -l < "$READS")" -gt "$BAD" ]\n',{mode:0o755});
 const readBack=bad=>{const reads=join(dir,'reads-'+bad);writeFileSync(reads,'');
  const r=spawnSync('bash',['-eo','pipefail','-c',block],{encoding:'utf8',env:{PATH:dir+':/usr/bin:/bin',READS:reads,BAD:String(bad),PREVIEW_URL:'https://preview.invalid',GITHUB_STEP_SUMMARY:join(dir,'summary')}});
  return {code:r.status,reads:readFileSync(reads,'utf8').split('\n').filter(Boolean).length};};
 assert.deepEqual(readBack(0),{code:0,reads:1});
 assert.deepEqual(readBack(1),{code:0,reads:2},'one bad read after an upload is read again');
 assert.deepEqual(readBack(9),{code:1,reads:3},'a preview that stays broken is red');}
console.log('live endpoints check passed');
