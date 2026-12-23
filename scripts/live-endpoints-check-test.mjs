import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {main,READS,ALEX_QUESTION} from './live-endpoints-check.mjs';
const O='https://wekeepyouspry.com';
const good='Start with the intake step; your first plan covers the biggest time sinks.';
const run=async(handler,argv=[O])=>{const out=[];const code=await main(argv,{fetcher:async(u,o)=>handler(String(u),o),log:x=>out.push(x),wait:async()=>{}});return {code,out:out.join('\n')};};
const J=(status,body)=>new Response(typeof body==='string'?body:JSON.stringify(body),{status});
const okReads=u=>u.includes('availability')||u.includes('terms')||u.endsWith('scheduling')?J(200,{enabled:false}):null;
const alex=(res)=>(u,o)=>u.endsWith('/api/concierge')?res(o):okReads(u);
// green: a real answer and every read
{const r=await run(alex(()=>J(200,{ok:true,answer:good})));assert.equal(r.code,0);assert.match(r.out,/ALEX_LIVE OK/);assert.equal((r.out.match(/ENDPOINT_LIVE OK/g)||[]).length,READS.length);}
// the question is the one she named, sent as a real consented POST from the site's own origin
{let seen;await run(alex(o=>{seen=o;return J(200,{ok:true,answer:good});}));assert.equal(JSON.parse(seen.body).questions[0],ALEX_QUESTION);assert.equal(seen.headers.Origin,O);assert.equal(JSON.parse(seen.body).consent,true);}
// every way Alex can be dead is red
for(const [name,res] of [['503',()=>J(503,{ok:false,fallback:true})],['503 named',()=>J(503,{ok:false,error:'not_configured'})],['429 cap',()=>J(429,{ok:false,error:'daily_cap'})],['200 fallback',()=>J(200,{ok:true,fallback:true,answer:good})],['200 empty',()=>J(200,{ok:true,answer:'   '})],['200 short',()=>J(200,{ok:true,answer:'ok'})],['200 ok:false',()=>J(200,{ok:false})],['not JSON',()=>J(200,'<html>')],['throws',()=>{throw new Error('net');}]]){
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
 const own=await run(alex(()=>J(429,{ok:false,error:'daily_cap'})));assert.equal(own.code,2,'Alex\'s own cap is still red');assert.match(own.out,/ALEX_NOT_ANSWERING/);}
// both workflows turn exit 3 into a warning (not red), and every other code stays red
for(const f of ['deploy.yml','alex-live-check.yml']){const w=readFileSync(new URL('../.github/workflows/'+f,import.meta.url),'utf8');assert.match(w,/live-endpoints-check\.mjs https:\/\/wekeepyouspry\.com \| tee -a "\$GITHUB_STEP_SUMMARY"; rc=\$\{PIPESTATUS\[0\]\}/,f);assert.match(w,/if \[ "\$rc" = 3 \]; then echo "::warning::ALEX_NOT_TESTED[^\n]*exit 0; fi\n\s+exit "\$rc"/,f);}
const wf=readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
assert.match(wf,/node scripts\/live-endpoints-check\.mjs https:\/\/wekeepyouspry\.com \| tee -a "\$GITHUB_STEP_SUMMARY"; rc=/);assert.doesNotMatch(wf,/live-endpoints-check[^\n]*\n[^\n]*continue-on-error/);
console.log('live endpoints check passed');
