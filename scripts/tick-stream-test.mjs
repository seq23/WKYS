#!/usr/bin/env node
// The tick answers at once and keeps bytes flowing, so Cloudflare's ~100 s idle cut (HTTP 524) can never kill a long
// Blueprint writer call again (her TEST100 order, 19 Dec 2026). See server/tick-stream.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {heartbeat,longReply,FOUNDER_LONG_CALLS} from '../server/tick-stream.mjs';
import {funnelRequest} from '../assets/funnel-client.js';
import {proposedComparison} from '../server/blueprint-founder.mjs';
import {autorevCardModel} from '../assets/blueprint-founder.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function readAll(res,onChunk=()=>{}){const rd=res.body.getReader(),dec=new TextDecoder();let s='';for(;;){const {done,value}=await rd.read();if(done)return s;const t=dec.decode(value);onChunk(t);s+=t;}}
// 1. The first byte goes out before the work finishes, then a space every beat, then the receipt.
{const t0=Date.now();let first=null;const res=heartbeat(async()=>{await sleep(120);return Response.json({processed:true,state:'done'});},{every:20});
 assert.equal(res.status,200);assert.match(res.headers.get('content-type'),/application\/json/);
 const body=await readAll(res,()=>{if(first===null)first=Date.now()-t0;});
 assert.ok(first<60,`first byte at once (${first} ms)`);assert.ok(/^ {4,}\{/.test(body),'spaces while it works, then the receipt');
 assert.deepEqual(JSON.parse(body),{processed:true,state:'done'},'the scheduler reads the same receipt');}
// 2. A thrown error is a failed receipt (the scheduler still reports SCHEDULER_JOB_FAILED), never a hung stream.
{const logs=[];const res=heartbeat(async()=>{throw Object.assign(new Error('boom'),{code:'X'});},{every:20,log:(...a)=>logs.push(a)});
 const r=JSON.parse(await readAll(res));assert.equal(r.state,'failed');assert.equal(r.processed,false);assert.equal(logs[0][0],'WKYS_TICK_FAILED');}
// 3. A non-OK inner reply is a failed receipt too.
{const r=JSON.parse(await readAll(heartbeat(async()=>new Response('{"error":"no"}',{status:503}),{every:20})));assert.equal(r.state,'failed');}
// 4. The tick route streams; the scheduler parses the body as JSON (leading spaces allowed).
const route=readFileSync(new URL('../functions/api/funnel/[[path]].js',import.meta.url),'utf8');
assert.match(route,/return heartbeat\(run\);\}/,'the tick route answers through heartbeat()');
assert.match(readFileSync(new URL('../scheduler/worker.mjs',import.meta.url),'utf8'),/await r\.json\(\)/,'the scheduler reads JSON');
assert.deepEqual(JSON.parse('   {"processed":false}'),{processed:false});
// 5. The founder's long calls (21 Dec 2026: a quality check read as "Assessment service unavailable."): bytes flow while the review
// runs, the page gets the same answer, and a refusal still reaches the page as an error with its own words and status.
{const refusal=e=>({error:e.message,status:e.status||502}),old=globalThis.fetch;
 try{
  globalThis.fetch=async()=>longReply(async()=>{await sleep(90);return {ok:true,review_id:'r'};},{every:20,refusal});
  assert.deepEqual(await funnelRequest('t','admin/blueprints/qa',{}),{ok:true,review_id:'r'});
  let first=null;const t0=Date.now();await readAll(longReply(async()=>{await sleep(120);return {};},{every:20,refusal}),()=>{first??=Date.now()-t0;});assert.ok(first<60,'first byte at once');
  globalThis.fetch=async()=>longReply(async()=>{throw Object.assign(new Error('Reload: a newer version exists.'),{status:409});},{every:20,refusal});
  await assert.rejects(()=>funnelRequest('t','admin/blueprints/qa',{}),e=>e.status===409&&e.message==='Reload: a newer version exists.');
  globalThis.fetch=async()=>Response.json({error:'No access.'},{status:403});
  await assert.rejects(()=>funnelRequest('t','admin/blueprints/edit',{}),e=>e.status===403&&e.message==='No access.','an ordinary refusal reads as before');
 }finally{globalThis.fetch=old;}
 for(const p of ['qa','regenerate','client-revision'])assert.ok(FOUNDER_LONG_CALLS.includes('admin/blueprints/'+p),p+' streams');
 assert.match(route,/FOUNDER_LONG_CALLS\.includes\(path\)\)return longReply\(run/,'the founder route answers its long calls through longReply()');}
// 6. The founder page around such a call: fields in another order are not a change, and the AI-draft card leaves once she saves a newer version.
{const a={'Executive summary':[{x:1,y:2}],'What we would skip':[{x:1,y:2}]},b={'Executive summary':[{y:2,x:1}],'What we would skip':[{x:1,y:3}]};
 assert.deepEqual(proposedComparison(a,b).map(c=>c.section),Object.keys(a).filter(k=>k==='What we would skip'));
 const info={job:{state:'held',draft_revision:4,draft_state:'held',window_label:'inside'}};
 assert.equal(autorevCardModel(info,4).state,'held');assert.equal(autorevCardModel(info,6),null);assert.equal(autorevCardModel({job:{state:'failed',draft_revision:null}},6).state,'failed');}
console.log('tick stream: first byte at once, heartbeat, same receipt, errors as failed receipts, route wired ok');
