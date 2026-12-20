// GET /api/health/real-sale and /api/health/writer (server/health.mjs): PASS only on real proof, a failed read is
// UNKNOWN or a named stop, no customer data in either answer, and the writer check never sends a prompt.
import assert from 'node:assert/strict';
import {realSaleProof,writerRouteCheck,healthRoute} from '../server/health.mjs';
import {WRITER_GATES} from '../server/ai-providers.mjs';
import {main as liveCheck} from './writer-live-check.mjs';

const CONTACT='11111111-1111-4111-8111-111111111111',CLIENT='22222222-2222-4222-8222-222222222222';
// A fake PostgREST: answers by table, records every query.
function store({orders=[],contacts=[{client_id:CLIENT}],assessments=[],fail=null}={}){
 const seen=[];
 const call=async(path)=>{const u=new URL('http://x'+path);const table=u.pathname.split('/').pop();seen.push({table,q:Object.fromEntries(u.searchParams)});
  if(fail===table)throw Error('down');return {spry_orders:orders,spry_contacts:contacts,spry_assessments:assessments}[table];};
 return {call,seen};
}
const leaks=body=>JSON.stringify(body).match(/[0-9a-f]{8}-[0-9a-f]{4}|@|\$|cs_live|amount|sk-test-key|claude-opus/i);

// 1. No live paid order: NOT PROVEN, with what is missing.
{const s=store();const r=await realSaleProof(s.call);
 assert.equal(r.status,200);assert.equal(r.body.ok,false);assert.equal(r.body.state,'NOT_PROVEN');assert.equal(r.body.checks.live_paid_order,false);assert.ok(r.body.missing.length===1&&r.body.missing[0].length>20);
 // The order query is the live-mode filter: live Checkout session, paid, not comped (TEST100 rows are split out below).
 const q=s.seen[0].q;assert.equal(s.seen[0].table,'spry_orders');assert.equal(q.status,'eq.paid');assert.equal(q.kind,'eq.assessment');assert.equal(q.stripe_session,'like.cs_live_*');assert.equal(q.comped_at,'is.null');assert.equal(q.select,'contact_id,blueprint_test_promotion_id');assert.equal(r.body.proof,null);}
 // Her TEST100 order is recorded comped (100% off), so it is read by its own query: live session, TEST100 promotion, paid or comped.
 {const s=store();await realSaleProof(s.call);const t=s.seen[1].q;assert.equal(s.seen[1].table,'spry_orders');assert.equal(t.status,'in.(paid,comped)');assert.equal(t.stripe_session,'like.cs_live_*');assert.equal(t.blueprint_test_promotion_id,'not.is.null');assert.equal(t.comped_at,undefined,'a comped TEST100 order counts');}
// 2. A live paid order whose Blueprint is not written and checked yet: still NOT PROVEN.
{const s=store({orders:[{contact_id:CONTACT}],assessments:[]});const r=await realSaleProof(s.call);
 assert.equal(r.body.ok,false);assert.equal(r.body.state,'NOT_PROVEN');assert.equal(r.body.checks.live_paid_order,true);assert.equal(r.body.checks.blueprint_written_and_checked,false);
 assert.match(s.seen[3].q.or,/status\.eq\.published/);assert.match(s.seen[3].q.or,/draft_status\.eq\.ready/);}
// 3. Both on record: PASS, and the answer carries no id, email, amount or session.
{const s=store({orders:[{contact_id:CONTACT,email:'a@b.c',amount:150000}],assessments:[{status:'published'}]});const now=new Date('2026-12-10T15:00:00Z');const r=await realSaleProof(s.call,now);
 assert.equal(r.status,200);assert.equal(r.body.ok,true);assert.equal(r.body.state,'PASS');assert.deepEqual(r.body.missing,[]);assert.equal(r.body.checked_at,now.toISOString());
 assert.equal(r.body.proof,'paid');assert.equal(leaks(r.body),null,'no customer data');}
// 3b. Her ruling 10 Dec 2026: the owner's own live TEST100 order, written and checked, is end-to-end proof, named as such.
{const s=store({orders:[{contact_id:CONTACT,blueprint_test_promotion_id:'promo_1'}],assessments:[{status:'published'}]});const r=await realSaleProof(s.call);
 assert.equal(r.body.state,'PASS');assert.equal(r.body.proof,'test100');assert.equal(r.body.checks.test100_order,true);assert.equal(r.body.checks.live_paid_order,false);assert.equal(leaks(r.body),null);}
{const s=store({orders:[{contact_id:CONTACT,blueprint_test_promotion_id:'promo_1'}],assessments:[]});const r=await realSaleProof(s.call);
 assert.equal(r.body.state,'NOT_PROVEN','an owner TEST100 order with no checked Blueprint proves nothing');assert.equal(r.body.proof,null);}
// 4. Any failed read is UNKNOWN (503), never PASS.
for(const fail of ['spry_orders','spry_contacts','spry_assessments']){const s=store({orders:[{contact_id:CONTACT}],assessments:[{status:'published'}],fail});const r=await realSaleProof(s.call);
 assert.equal(r.status,503,fail);assert.equal(r.body.ok,false);assert.equal(r.body.state,'UNKNOWN');}
{const r=await realSaleProof(async()=>({error:'x'}));assert.equal(r.body.state,'UNKNOWN','a non-list answer is unknown');}

// Writer route.
const route={provider:'anthropic',model:'claude-opus-5-5',key:'sk-test-key',role:'blueprint_generation'};
const deps=(status,{gate={ready:true},throws=false}={})=>{const calls=[];return {calls,gate:async()=>gate,resolve:async()=>route,fetcher:async(url,o)=>{calls.push({url,o});if(throws)throw new TypeError('network');return {status};}};};
{const d=deps(200);const r=await writerRouteCheck({},()=>{},d);assert.equal(r.status,200);assert.equal(r.body.ok,true);assert.equal(r.body.state,'PASS');
 // Read-only and free: one GET of the model record, no body, no prompt, no messages endpoint.
 assert.equal(d.calls.length,1);assert.equal(d.calls[0].o.method,'GET');assert.equal(d.calls[0].o.body,undefined);assert.match(d.calls[0].url,/\/v1\/models\/claude-opus-5-5$/);assert.doesNotMatch(d.calls[0].url,/messages|generateContent|completions/);
 assert.doesNotMatch(JSON.stringify(r.body),/sk-test-key|claude-opus/,'no key or model in the answer');}
for(const [status,stop] of [[401,'WRITER_KEY_REFUSED'],[403,'WRITER_KEY_REFUSED'],[404,'WRITER_MODEL_NOT_FOUND'],[429,'WRITER_PROVIDER_DOWN'],[529,'WRITER_PROVIDER_DOWN'],[302,'WRITER_CHECK_UNKNOWN']]){
 const r=await writerRouteCheck({},()=>{},deps(status));assert.equal(r.status,503);assert.equal(r.body.ok,false);assert.equal(r.body.stop,stop,String(status));}
{const r=await writerRouteCheck({},()=>{},deps(200,{throws:true}));assert.equal(r.body.stop,'WRITER_PROVIDER_UNREACHABLE');}
for(const gate of WRITER_GATES){
 const role='BLUEPRINT_GENERATION';
 const checkedAt=new Date('2026-12-10T15:00:00Z');
 const d=deps(200,{gate:{ready:false,gate,role,key:route.key,model:route.model,account_id:CONTACT}});
 const r=await writerRouteCheck({},()=>{},{...d,now:checkedAt});
 assert.equal(r.status,503,gate);
 assert.deepEqual(r.body,{ok:false,state:'STOP',stop:'WRITER_ROUTE_NOT_READY',checked_at:checkedAt.toISOString(),gate,role});
 assert.equal(leaks(r.body),null,gate);
 assert.equal(d.calls.length,0,'no provider call when the route is not ready');
}
{const r=await writerRouteCheck({},()=>{},{gate:async()=>{throw Error('db');},resolve:async()=>route,fetcher:async()=>({status:200})});assert.equal(r.body.stop,'WRITER_CHECK_UNKNOWN');}

// The route: GET only, unknown names 404, no database configured is UNKNOWN / a stop, only 200 answers are cached.
{const get=p=>new Request('https://wekeepyouspry.com/api/health/'+p);
 assert.equal((await healthRoute(new Request('https://x/api/health/writer',{method:'POST'}),{},'writer')).status,405);
 assert.equal((await healthRoute(get('nope'),{},'nope',{cache:null})).status,404);
 const sale=await healthRoute(get('real-sale'),{},'real-sale',{cache:null});assert.equal(sale.status,503);assert.equal((await sale.json()).state,'UNKNOWN');
 const w=await healthRoute(get('writer'),{},'writer',{cache:null});assert.equal(w.status,503);assert.equal((await w.json()).stop,'WRITER_CHECK_UNKNOWN');
 const kept=[];const cache={match:async()=>null,put:async(k,v)=>kept.push(v)};
 await healthRoute(get('writer'),{},'writer',{call:()=>{},cache,writer:async()=>({status:503,body:{ok:false,state:'STOP',stop:'WRITER_PROVIDER_DOWN'}})});assert.equal(kept.length,0,'a stop is never cached');
 await healthRoute(get('real-sale'),{},'real-sale',{call:()=>{},cache,sale:async()=>({status:200,body:{ok:false,state:'NOT_PROVEN'}})});assert.equal(kept.length,1);}

// The daily live check script: exit 0 only on PASS; every other answer is a named stop.
{const out=[];const log=s=>out.push(s);
 const run=async fetcher=>liveCheck(['https://wekeepyouspry.com'],{fetcher,log});
 assert.equal(await run(async()=>new Response(JSON.stringify({ok:true,state:'PASS'}),{status:200})),0);
 assert.equal(await run(async()=>new Response(JSON.stringify({ok:false,state:'STOP',stop:'WRITER_KEY_REFUSED'}),{status:503})),2);assert.match(out.at(-1),/NAMED STOP \[WRITER_ROUTE_DOWN\] WRITER_KEY_REFUSED/);
 for(const gate of WRITER_GATES){
  assert.equal(await run(async()=>Response.json({ok:false,state:'STOP',stop:'WRITER_ROUTE_NOT_READY',gate,role:'INDEPENDENT_REVIEW'},{status:503})),2);
  for(const word of ['WRITER_ROUTE_NOT_READY',gate,'INDEPENDENT_REVIEW'])assert.ok(out.at(-1).split(' ').includes(word),word);
 }
 assert.equal(await run(async()=>Response.json({ok:false,state:'STOP',stop:'WRITER_ROUTE_NOT_READY',gate:'secret\nKEY',role:['INDEPENDENT_REVIEW']},{status:503})),2);
 assert.doesNotMatch(out.at(-1),/secret|INDEPENDENT_REVIEW/);
 assert.equal(await run(async()=>new Response('<html>',{status:200})),2);assert.match(out.at(-1),/WRITER_CHECK_NOT_JSON/);
 assert.equal(await run(async()=>new Response(JSON.stringify({ok:'true',state:'PASS'}),{status:200})),2,'ok must be exactly true');
 assert.equal(await run(async()=>new Response('Not found',{status:404})),2);assert.match(out.at(-1),/WRITER_CHECK_HTTP_404/);
 assert.equal(await run(async()=>{throw new TypeError('offline');}),2);assert.match(out.at(-1),/WRITER_CHECK_UNREACHABLE/);
 assert.equal(await liveCheck(['http://evil.example'],{fetcher:async()=>{throw Error('called');},log}),2,'only the WKYS origins');}
console.log('Health routes PASS: real-sale proof (live paid + written and checked, no customer data, failed read UNKNOWN), writer route check (free GET, named stops), daily live check exits 0 only on PASS');
