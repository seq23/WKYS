#!/usr/bin/env node
// The tick answers at once and keeps bytes flowing, so Cloudflare's ~100 s idle cut (HTTP 524) can never kill a long
// Blueprint writer call again (her TEST100 order, 19 Dec 2026). See server/tick-stream.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {heartbeat} from '../server/tick-stream.mjs';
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
console.log('tick stream: first byte at once, heartbeat, same receipt, errors as failed receipts, route wired ok');
