// Live PDF print check (founder walk 13): GET /api/health/print prints a TEST Blueprint through the BLUEPRINT_RENDER binding with the
// real renderVolume, and scripts/print-live-check.mjs turns anything but PASS into a red deploy. The renderer is a mock binding
// here (no browser on a runner); the route, the fixture, the Blueprint HTML sent to it and the answer handling are the real code.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {printRouteCheck} from '../server/print-health.mjs';
import {healthRoute} from '../server/health.mjs';
import {main as liveCheck} from './print-live-check.mjs';

const PDF=new Uint8Array(2000);PDF.set([0x25,0x50,0x44,0x46,0x2d]);
const binding=(status,body=PDF,type='application/pdf')=>{const sent=[];return {sent,fetch:async(url,init)=>{sent.push({url,init});return new Response(body,{status,headers:{'content-type':type}});}};};
const now=new Date('2026-12-20T12:00:00Z');

// 1. PASS only when the renderer really returned a PDF for the real Blueprint template.
{const b=binding(200);const r=await printRouteCheck({},{render:b,now});
 assert.equal(r.status,200);assert.deepEqual(r.body,{ok:true,state:'PASS',stop:null,bytes:2000,checked_at:'2026-12-20T12:00:00.000Z'});
 assert.equal(b.sent.length,1,'one print');assert.equal(b.sent[0].url,'https://blueprint-render.internal/pdf');assert.equal(b.sent[0].init.method,'POST');
 const body=JSON.parse(b.sent[0].init.body);assert.ok(body.html.startsWith('<!DOCTYPE html>')&&body.html.includes('/*@font-faces*/'),'the real Blueprint template');assert.ok(Number.isInteger(body.bookmarks)&&body.bookmarks>0);
 assert.ok(/Print check \(TEST\)/.test(body.html),'marked TEST');}
// 2. Every failure is a named stop, never a pass.
const stopOf=async(env,opts)=>{const r=await printRouteCheck(env,{now,...opts});assert.equal(r.status,503);assert.equal(r.body.ok,false);assert.equal(r.body.state,'STOP');return r.body.stop;};
assert.equal(await stopOf({}),'PRINT_RENDERER_NOT_BOUND','no binding');
assert.equal(await stopOf({BLUEPRINT_RENDER:{}}),'PRINT_RENDERER_NOT_BOUND','a binding with no fetch');
assert.equal(await stopOf({},{render:binding(503,JSON.stringify({error:'RENDER_UNAVAILABLE x'}),'application/json')}),'PRINT_RENDERER_DOWN');
assert.equal(await stopOf({},{render:{fetch:async()=>{throw new Error('down');}}}),'PRINT_RENDERER_DOWN','the binding throws');
assert.equal(await stopOf({},{render:binding(422,JSON.stringify({findings:[{id:'type1_font'}]}),'application/json')}),'PRINT_CHECKS_FAILED');
assert.equal(await stopOf({},{render:binding(200,'<html>oops</html>'.repeat(200),'text/html')}),'PRINT_NOT_A_PDF');
assert.equal(await stopOf({},{render:binding(200)  ,make:async()=>{throw new Error('fixture broke');}}),'PRINT_CHECK_UNKNOWN','a fixture that cannot be made is unknown, not a pass');
{const r=await printRouteCheck({},{render:binding(500,JSON.stringify({error:'x'}),'application/json'),now});assert.equal(r.status,503);assert.equal(r.body.ok,false,'a 500 from the renderer is a stop');}
// 3. The route: GET only, cached, no data in the answer, a stop never cached as a pass.
{const store=new Map(),puts=[];const cache={match:async k=>store.get(k.url)?.clone(),put:async(k,v)=>{puts.push(v.headers.get('cache-control'));store.set(k.url,v);}};
 let prints=0;const print=async()=>{prints++;return prints===1?{status:503,body:{ok:false,state:'STOP',stop:'PRINT_RENDERER_DOWN',checked_at:'t'}}:{status:200,body:{ok:true,state:'PASS',stop:null,bytes:2000,checked_at:'t'}};};
 const get=()=>healthRoute(new Request('https://wekeepyouspry.com/api/health/print'),{},'print',{cache,print});
 const a=await get();assert.equal(a.status,503);assert.equal((await a.json()).stop,'PRINT_RENDERER_DOWN');assert.equal(a.headers.get('cache-control'),'no-store');
 const again=await get();assert.equal(again.status,503,'a stop is kept for a moment, so a caller cannot hammer the browser');assert.equal(prints,1);
 assert.deepEqual(puts,['max-age=20']);
 store.clear();const c=await get();assert.equal(c.status,200);assert.equal((await c.json()).state,'PASS');assert.equal(puts[1],'max-age=600');
 assert.equal((await healthRoute(new Request('https://x/api/health/print',{method:'POST'}),{},'print')).status,405);
 const thrown=await healthRoute(new Request('https://x/api/health/print'),{},'print',{cache:null,print:async()=>{throw new Error('x');}});assert.equal(thrown.status,503,'a throwing check is a stop');assert.equal((await thrown.json()).stop,'PRINT_CHECK_UNKNOWN');
 const text=JSON.stringify((await (await healthRoute(new Request('https://x/api/health/print'),{},'print',{cache:null,print:async()=>({status:200,body:{ok:true,state:'PASS',stop:null,bytes:2000,checked_at:'t'}})})).json()));assert.ok(!/@|order|client/i.test(text),'no customer data');}
// 4. The post-deploy check: exit 0 only on a real PASS; a stop is read three times and then red.
const run=async responses=>{const out=[];let n=0;const code=await liveCheck(['https://wekeepyouspry.com'],{fetcher:async()=>{const r=responses[Math.min(n++,responses.length-1)];if(r instanceof Error)throw r;return Response.json(r.body,{status:r.status});},log:x=>out.push(x),wait:async()=>{}});return {code,out:out.join('\n'),n};};
const pass={status:200,body:{ok:true,state:'PASS',stop:null,bytes:5000,checked_at:'t'}};
{const r=await run([pass]);assert.equal(r.code,0);assert.match(r.out,/PRINT_LIVE PASS 5000/);}
{const r=await run([{status:503,body:{ok:false,state:'STOP',stop:'PRINT_RENDERER_DOWN'}},pass]);assert.equal(r.code,0,'the renderer was still starting; the second read passes');assert.equal(r.n,2);}
{const r=await run([{status:503,body:{ok:false,state:'STOP',stop:'PRINT_CHECKS_FAILED'}}]);assert.equal(r.code,2);assert.equal(r.n,3);assert.match(r.out,/NAMED STOP \[PRINT_NOT_WORKING\] PRINT_CHECKS_FAILED/);}
{const r=await run([{status:404,body:{}}]);assert.equal(r.code,2);assert.match(r.out,/NAMED STOP \[PRINT_UNKNOWN\]/,'a missing route is not proven');}
{const r=await run([new Error('net')]);assert.equal(r.code,2);assert.match(r.out,/PRINT_UNKNOWN.*UNREACHABLE/);}
{const r=await run([{status:200,body:{ok:true,state:'PASS',stop:null,bytes:10}}]);assert.equal(r.code,2,'a PASS with no real PDF size is refused');}
{const r=await run([{status:200,body:{ok:true,state:'PASS'}}]);assert.equal(r.code,2,'a PASS without bytes is refused');}
{const out=[];assert.equal(await liveCheck(['https://evil.example'],{fetcher:async()=>{throw Error('no');},log:x=>out.push(x)}),2);assert.match(out[0],/BAD_ORIGIN/);}
// 5. The deploy runs it after the renderer is deployed and before it is done.
const deploy=readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
const iRender=deploy.indexOf('wrangler@4.131.1 deploy --config render/wrangler.toml'),iPrint=deploy.indexOf('node scripts/print-live-check.mjs https://wekeepyouspry.com');
assert.ok(iRender>0&&iPrint>iRender,'the print check runs after the renderer deploy');assert.match(deploy.slice(iPrint,iPrint+160),/exit \$\{PIPESTATUS\[0\]\}/,'its exit code fails the deploy');
console.log('print-health-test: PASS');
