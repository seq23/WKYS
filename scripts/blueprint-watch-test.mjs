// Founder-walk alerts 31, 32 and 36 (her words 20 Dec 2026: "i dont want cost to block a blueprint ... i would like to not cap it
// ... if my margins become less than 50% its worrying"). The founder is told; nothing is blocked. Resend is mocked, no real mail.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {urgentTick,watchEmail,watchCause,COST_ALERT_USD,MARGIN_FLOOR} from '../server/blueprint-urgent.mjs';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ORDER='0f1e2d3c-4b5a-4968-8776-655443322110',CLIENT='c1c1c1c1-0000-4000-8000-000000000001';
const base={client_id:CLIENT,order_id:ORDER,order_status:'paid',paid_cents:150000};

// 1. The email says what happened in plain words and is never the red URGENT alarm.
{const m=watchEmail({...base,event:'not-queued',event_key:'blueprint-urgent:not-queued:c:1',revision:1,cause:'invite_needs_review'});
 assert.match(m.title,/not on its way/,m.title);assert.ok(!/URGENT/i.test(m.title+m.text+m.html),'not the red alarm');
 assert.match(m.text,/invite is waiting on your review \(needs_review\)/);assert.match(m.text,/more than 10 minutes ago/);assert.match(m.text,/^NOT SENT BY EMAIL \(the client can still sign in/);assert.ok(!/has not been affected/.test(m.text),'a missing email does affect the client');
 assert.match(m.text,/https:\/\/wekeepyouspry\.com\/founder/);}
for(const [code,re] of [['no_contact',/./],['email_opt_out',/opted out/],['contact_closed',/closed/],['no_email_job',/no email job/],['job_failed:SEND_FAILED',/failed with code SEND_FAILED/],['job_skipped:NO_CONSENT',/skipped with code NO_CONSENT/],['job_waiting',/./],['invite_held',/"held"/]])assert.match(watchCause(code),re,code);
assert.ok(watchCause('').length>5&&watchCause(undefined).length>5,'a missing cause is still a sentence');
{const m=watchEmail({...base,event:'cost-over',spend_microusd:300000000});assert.match(m.title,/cost over \$250 in AI/);assert.match(m.text,/\$300\.00/);assert.match(m.text,/Nothing was stopped; it keeps running/);}
{const m=watchEmail({...base,event:'margin-low',spend_microusd:900000000});assert.match(m.title,/under a 50% margin/);assert.match(m.text,/\$900\.00 on a \$1500\.00 order \(margin about 40%\)/);assert.match(m.text,/Nothing was stopped/);}
{const m=watchEmail({...base,event:'margin-low',spend_microusd:900000000,paid_cents:0});assert.ok(!/margin about/.test(m.text),'no revenue: no invented margin');}
{const m=watchEmail({...base,event:'calls-over',ai_calls:45});assert.match(m.title,/passed 30 AI calls/);assert.match(m.text,/used 45 AI calls\. It keeps going; there is no cap on calls\. Only the \$1,000 database budget/);}
{const m=watchEmail({...base,event:'calls-over',ai_calls:'<script>'});assert.match(m.text,/more than 30/,'a forged count is not echoed');}
{const m=watchEmail({...base,event:'not-queued',cause:'<img src=x onerror=1>'});assert.ok(!m.html.includes('<img src=x'),'html escaped');}
{const m=watchEmail({event:'nonsense'});assert.match(m.text,/Unknown watch event/);}
assert.equal(COST_ALERT_USD,250);assert.equal(MARGIN_FLOOR,0.5);

// 2. The real route: a watch key goes to the watch details and sends the founder mail; a stall key still takes the old path;
//    a failing enqueue never hides a stall alarm; a failing details read or Resend is never marked sent.
const env={SPRY_URGENT_ALERT_TO:'owner-private@example.test',SPRY_RESEND_KEY:'re_fixture_key_long_enough',SPRY_EMAIL_FROM:'We Keep You Spry <concierge@wekeepyouspry.com>'};
const original=globalThis.fetch;
function world({key,details,watchFails=false,resendOk=true}){
 const calls=[],finished=[],sent=[];const job={id:'n1n1n1n1-0000-4000-8000-000000000001',lease:'l1l1l1l1-0000-4000-8000-000000000001',attempts:1,event_key:key};
 const call=async(path,method,body)=>{calls.push(path);
  if(path==='/rest/v1/rpc/spry_enqueue_blueprint_stalls')return 0;
  if(path==='/rest/v1/rpc/spry_enqueue_blueprint_watch'){if(watchFails)throw Error('boom');return 0;}
  if(path==='/rest/v1/rpc/spry_claim_blueprint_urgent')return [job];
  if(path==='/rest/v1/rpc/spry_blueprint_watch_details'||path==='/rest/v1/rpc/spry_blueprint_urgent_details'){assert.deepEqual(body,{p_id:job.id,p_lease:job.lease});return details;}
  if(path.startsWith('/rest/v1/spry_wl_notifications?')&&method==='PATCH'){finished.push(body.state);return [{id:job.id}];}
  if(path.startsWith('/rest/v1/spry_orders?'))return [{id:ORDER,contact_id:'k1',kind:'assessment',amount:150000,status:'paid',stripe_session:'cs_live_watch'}];
  if(path.startsWith('/rest/v1/spry_contacts?'))return [{id:'k1',email:'buyer@mail.test',client_id:CLIENT}];
  if(path.startsWith('/rest/v1/spry_assessments?'))return [];
  throw Error('Unexpected call '+path);};
 globalThis.fetch=async(url,opt)=>{sent.push(JSON.parse(opt.body));return resendOk?Response.json({id:'email_1'}):Response.json({},{status:500});};
 return {call,calls,finished,sent};
}
try{
 for(const [kind,d] of [['not-queued',{event:'not-queued',cause:'no_email_job'}],['cost-over',{event:'cost-over',spend_microusd:260000000}],['margin-low',{event:'margin-low',spend_microusd:800000000}],['calls-over',{event:'calls-over',ai_calls:31}]]){
  const w=world({key:'blueprint-urgent:'+kind+':'+CLIENT,details:{...base,...d}});const r=await urgentTick(env,w.call);
  assert.deepEqual(r,{processed:true,state:'done'},kind);assert.ok(w.calls.includes('/rest/v1/rpc/spry_blueprint_watch_details'),kind+' reads the watch details');assert.ok(!w.calls.includes('/rest/v1/rpc/spry_blueprint_urgent_details'),kind+' never the stall details');
  assert.equal(w.sent.length,1);assert.deepEqual(w.sent[0].to,['owner-private@example.test']);assert.match(w.sent[0].subject,kind==='not-queued'?/^⚠️ REAL CUSTOMER — their Blueprint is published but the “ready” email has not gone out/:/^Re: 💰 SALE: \$1,500 — Blueprint$/,kind);assert.match(w.sent[0].text,kind==='not-queued'?/Money taken: yes/:/Heads-up only/,kind);assert.deepEqual(w.finished,['sent']);}
 {const w=world({key:'blueprint-urgent:failed:j:3',details:{event:'failed',event_key:'blueprint-urgent:failed:j:3',order_id:ORDER,job_state:'failed',attempts:3,error_code:'X',codes:['X']}});await urgentTick(env,w.call);
  assert.ok(w.calls.includes('/rest/v1/rpc/spry_blueprint_urgent_details')&&!w.calls.includes('/rest/v1/rpc/spry_blueprint_watch_details'),'a stall key keeps the old path');assert.match(w.sent[0].subject,/^⚠️ REAL CUSTOMER — their Blueprint stopped while being made/);}
 {const w=world({key:'blueprint-urgent:failed:j:3',details:{event:'failed',order_id:ORDER,job_state:'failed',attempts:3,error_code:'X',codes:['X']},watchFails:true});const r=await urgentTick(env,w.call);
  assert.equal(r.processed,true,'a failing watch enqueue does not hide the stall alarm');assert.equal(w.sent.length,1);}
 {const w=world({key:'blueprint-urgent:cost-over:'+CLIENT,details:null});assert.equal((await urgentTick(env,w.call)).state,'queued','lost details are not a send');assert.equal(w.sent.length,0);}
 {const w=world({key:'blueprint-urgent:cost-over:'+CLIENT,details:{...base,event:'cost-over',spend_microusd:300000000},resendOk:false});assert.equal((await urgentTick(env,w.call)).state,'queued','Resend down is never marked sent');}
}finally{globalThis.fetch=original;}

// 3. The SQL: the cap is gone everywhere, the watch is additive, alert-only, and registered.
const nocap=read('supabase/blueprint-no-call-cap.sql'),watch=read('supabase/blueprint-watch-alerts.sql');
assert.match(nocap,/ai_calls\\s\*\(>=\|<\)\\s\*\(30\|42\)/,'rewrites the old 30 and 42 limits');assert.match(nocap,/1000000/);assert.match(nocap,/AI_CALLS_CAP/);assert.match(nocap,/raise exception/i,'refuses to finish if a cap is left');
assert.match(nocap,/values\('blueprint-no-call-cap'\)/);assert.ok(!/\bdelete\b|\bdrop table\b|\btruncate\b/i.test(nocap),'no data removed');
assert.match(nocap,/add constraint spry_automation_jobs_ai_calls_check check\(ai_calls>=0\)/,'the table check no longer refuses call 31');
assert.match(watch,/cost_over constant bigint:=250000000;/,'$250 in micro-dollars');assert.match(watch,/s\.total>cost_over/,'the spend is compared to it');assert.match(watch,/j\.ai_calls>=calls_at/,'the call count is compared to the variable');assert.match(watch,/calls_at constant integer:=30/,'a variable, so the cap rewrite cannot touch it');
assert.match(watch,/interval '10 minutes'/);for(const key of ['not-queued','cost-over','margin-low','calls-over'])assert.ok(watch.includes("'blueprint-urgent:"+key+":'"),key);
assert.match(watch,/total\/10000\.0\*2>p\.cents|s\.total\/10000\.0\*2>p\.cents/,'margin floor is 50%');
assert.match(watch,/on conflict\(event_key\) do nothing/,'once per key');assert.ok(!/\bupdate public\.|\bdelete from\b|\bdrop\b/i.test(watch.replace(/^--.*$/gm,'')),'alert only: no row of ours is changed');
assert.match(watch,/revoke all on function[^;]*from public,anon,authenticated/);assert.match(watch,/grant execute on function[^;]*to service_role/);assert.match(watch,/p_lease/,'details are lease-bound');
assert.match(watch,/values\('blueprint-watch-alerts'\)/);
const names=additiveMigrations.map(x=>x[1]);assert.ok(names.includes('blueprint-no-call-cap.sql')&&names.includes('blueprint-watch-alerts.sql'),'registered migrations');
assert.ok(names.indexOf('blueprint-no-call-cap.sql')>names.indexOf('blueprint-ai-calls-cap-hold.sql'),'runs after the hold it removes');
assert.ok(smokeFixtures.includes('blueprint-no-call-cap-smoke.sql')&&!smokeFixtures.includes('blueprint-ai-calls-cap-hold-smoke.sql'),'the old hold smoke is retired');
assert.match(schemaProbeSQL,/migration='blueprint-no-call-cap'/);assert.match(schemaProbeSQL,/migration='blueprint-watch-alerts'/);
// No code path still holds a job for its call count.
const claim=read('server/blueprint-urgent.mjs');assert.ok(!/ai_calls\s*(>=|<)\s*30/.test(claim));
console.log('blueprint-watch-test: PASS');
