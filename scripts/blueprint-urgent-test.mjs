// The red URGENT alarm (her ruling 5 Dec 2026): a Blueprint that fails after at most 2 retries, or stalls, emails her
// private inbox at once, red and marked urgent, saying which order, what failed and what to do. Rule 0: an alarm that
// cannot be sent is never marked sent, and a missing recipient turns the scheduler lane red. Resend is mocked.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {urgentTick,urgentEmail,plainReason,URGENT_MAX_SENDS} from '../server/blueprint-urgent.mjs';
import {execute,BUSINESS_LANE_TIMEOUT_MS} from '../scheduler/worker.mjs';
import {GENEROUS_BUDGET,generousBudgetSQL,generousBudgetReadback} from './activation/acceptance-inventory.mjs';

const ALERT_TO='owner-private@example.test';
const env={SPRY_URGENT_ALERT_TO:ALERT_TO,SPRY_RESEND_KEY:'re_fixture_key_long_enough',SPRY_EMAIL_FROM:'We Keep You Spry <concierge@wekeepyouspry.com>'};
const ORDER='0f1e2d3c-4b5a-4968-8776-655443322110';
const hoursAgo=h=>new Date(Date.now()-h*3600000).toISOString();
const failed={event:'failed',event_key:'blueprint-urgent:failed:j:3',client_id:'c1c1c1c1-0000-4000-8000-000000000001',order_id:ORDER,paid_at:'2026-12-05T10:00:00Z',
 job_id:'a1a1a1a1-0000-4000-8000-000000000001',job_state:'failed',attempts:3,error_code:'RETRY_LIMIT_MODEL_TRANSIENT',codes:['MODEL_TRANSIENT','MODEL_TRANSIENT','RETRY_LIMIT_MODEL_TRANSIENT'],submitted_at:hoursAgo(10.2)};

function world({job={id:'n1n1n1n1-0000-4000-8000-000000000001',lease:'l1l1l1l1-0000-4000-8000-000000000001',attempts:1},details=failed,resend=()=>Response.json({id:'email_123'}),deadRows=[]}={}){
 const calls=[],finished=[],sent=[];
 const call=async(path,method,body)=>{calls.push(path);
  if(path==='/rest/v1/rpc/spry_enqueue_blueprint_stalls')return 0;
  if(path==='/rest/v1/rpc/spry_enqueue_blueprint_watch')return 0;
  if(path==='/rest/v1/rpc/spry_claim_blueprint_urgent')return job?[job]:[];
  if(path==='/rest/v1/rpc/spry_blueprint_urgent_details'){assert.deepEqual(body,{p_id:job.id,p_lease:job.lease},'details are lease-bound');return details;}
  if(path.startsWith('/rest/v1/spry_wl_notifications?')&&method==='PATCH'){const q=new URLSearchParams(path.split('?')[1]);assert.equal(q.get('lease'),'eq.'+job.lease);assert.equal(q.get('state'),'eq.running');finished.push(body.state);return [{id:job.id}];}
  if(path.startsWith('/rest/v1/spry_wl_notifications?'))return deadRows;
  // The founder-fact reads: a real paid live order, so the alarm can say a real customer is waiting.
  if(path.startsWith('/rest/v1/spry_orders?'))return [{id:ORDER,contact_id:'k1',kind:'assessment',amount:150000,status:'paid',stripe_session:'cs_live_urgent'}];
  if(path.startsWith('/rest/v1/spry_contacts?'))return [{id:'k1',email:'buyer@mail.test',client_id:failed.client_id}];
  if(path.startsWith('/rest/v1/spry_assessments?'))return [];
  throw Error('Unexpected call '+path);
 };
 globalThis.fetch=async(url,opt)=>{assert.equal(url,'https://api.resend.com/emails');sent.push({body:JSON.parse(opt.body),headers:new Headers(opt.headers)});return resend();};
 return {call,calls,finished,sent};
}
const original=globalThis.fetch;
try{
 // U1 a Blueprint that failed after its retries: one red URGENT email to her private inbox only, then marked sent.
 {const w=world();const r=await urgentTick(env,w.call);
  assert.deepEqual(r,{processed:true,state:'done'});assert.deepEqual(w.finished,['sent']);assert.equal(w.sent.length,1);
  const m=w.sent[0].body;
  assert.deepEqual(m.to,[ALERT_TO],'her private inbox only');assert.equal(m.from,env.SPRY_EMAIL_FROM,'the site\'s existing sender');assert.equal(m.cc,undefined);assert.equal(m.bcc,undefined);
  assert.equal(m.subject,'⚠️ REAL CUSTOMER — their Blueprint stopped while being made (the order is not lost) · order 0f1e2d3c','the subject says a real paying customer, not a test');
  assert.match(m.text,/^A customer who paid \$1,500 for Blueprint: /);assert.match(m.text,/Money taken: yes, \$1,500\./);
  assert.match(m.text,new RegExp('Order: '+ORDER));assert.match(m.text,/What failed: The writing service was down or overloaded on all 3 tries\./);
  assert.match(m.text,/Tries: 3 of 3/);assert.match(m.text,/MODEL_TRANSIENT, MODEL_TRANSIENT, RETRY_LIMIT_MODEL_TRANSIENT/);
  assert.match(m.text,/Time left on the 72-hour promise: 62 hours/);assert.match(m.text,/What to do:\n1\. Open the founder console: https:\/\/wekeepyouspry\.com\/founder/);
  assert.match(m.html,/background:#b00020/,'red');assert.equal(m.headers.Importance,'high');assert.equal(m.headers['X-Priority'],'1');
  assert.equal(w.sent[0].headers.get('Idempotency-Key'),'wkys-urgent-n1n1n1n1-0000-4000-8000-000000000001','a resend after a lost receipt is the same email');
  assert.deepEqual(w.calls.slice(0,3),['/rest/v1/rpc/spry_enqueue_blueprint_stalls','/rest/v1/rpc/spry_enqueue_blueprint_watch','/rest/v1/rpc/spry_claim_blueprint_urgent'],'stalls and watch alerts are queued on every tick');}

 // U2 Resend down: never marked sent; stays queued, and after the last try it is failed (lane red), never quietly dropped.
 {const w=world({resend:()=>Response.json({message:'down'},{status:500})});assert.deepEqual(await urgentTick(env,w.call),{processed:true,state:'queued'});assert.deepEqual(w.finished,['queued']);}
 {const w=world({job:{id:'n2',lease:'l2',attempts:URGENT_MAX_SENDS},resend:()=>Response.json({message:'down'},{status:500})});assert.deepEqual(await urgentTick(env,w.call),{processed:true,state:'failed'});}
 {const w=world({resend:()=>Response.json({})});assert.deepEqual((await urgentTick(env,w.call)).state,'queued','no receipt id is not a send');}
 {const w=world({details:null});assert.equal((await urgentTick(env,w.call)).state,'queued','lost details are not a send');assert.equal(w.sent.length,0);}

 // U3 no private inbox, key or sender configured: the alarm stays queued and the tick throws, so the lane goes red.
 for(const missing of ['SPRY_URGENT_ALERT_TO','SPRY_RESEND_KEY','SPRY_EMAIL_FROM']){const w=world();const {[missing]:_,...partial}=env;
  await assert.rejects(urgentTick(partial,w.call),/URGENT_ALERT_UNCONFIGURED/,missing);assert.deepEqual(w.finished,['queued'],missing);assert.equal(w.sent.length,0);}
 {const w=world();await assert.rejects(urgentTick({...env,SPRY_URGENT_ALERT_TO:'not an address'},w.call),/URGENT_ALERT_UNCONFIGURED/);}

 // U4 nothing to send is idle; an alarm that ran out of tries keeps the lane red on every tick until it is resolved.
 {const w=world({job:null});assert.deepEqual(await urgentTick(env,w.call),{processed:false});}
 {const w=world({job:null,deadRows:[{id:'x'}]});assert.deepEqual(await urgentTick(env,w.call),{processed:false,state:'failed'});}

 // U5 stalls and the not-started case say what is wrong in plain words.
 assert.match(plainReason({event:'stalled'}),/Automation is paused or the scheduler is not running/);
 assert.match(plainReason({error_code:'UNSUPPORTED_CAPABILITY_EVIDENCE'}),/cited vendor research/);assert.match(plainReason({error_code:'QA_DEPENDENCY_CYCLE'}),/quality checks refused the draft\./);
 assert.match(plainReason({event:'not-started'}),/no Blueprint has started/);
 assert.match(plainReason({event:'failed',error_code:'QA_SECTION_MISSING'}),/quality checks refused/);
 assert.match(plainReason({event:'failed',error_code:'SOMETHING_NEW'}),/code SOMETHING_NEW/);
 assert.match(urgentEmail({event:'stalled'}).subject,/^🔴 URGENT: Blueprint for order unknown is stuck/);
 assert.match(urgentEmail({...failed,submitted_at:hoursAgo(80)}).text,/Time left on the 72-hour promise: 0 hours/);
 assert.doesNotMatch(urgentEmail(failed).html,/<script/i);

 // U9 review reminder (5 Dec 2026): a finished draft waiting on her review 48 hours after payment goes out on the same
 // URGENT path, from the same sender to her private inbox only, says what is waiting and counts the promise from payment.
 {const review={event:'review-waiting',event_key:'blueprint-urgent:review-waiting:c1',client_id:'c1c1c1c1-0000-4000-8000-000000000001',order_id:ORDER,paid_at:hoursAgo(49.5),
   job_id:null,job_state:null,attempts:null,error_code:'',codes:[],assessment_status:'review',draft_status:'ready',submitted_at:hoursAgo(0.5)};
  const w=world({details:review});assert.deepEqual(await urgentTick(env,w.call),{processed:true,state:'done'});
  const m=w.sent[0].body;assert.deepEqual(m.to,[ALERT_TO]);assert.equal(m.from,env.SPRY_EMAIL_FROM);
  assert.equal(m.subject,'Re: 💰 SALE: $1,500 — Blueprint','a review reminder rides in the sale thread, never REAL CUSTOMER');
  assert.match(m.text,/^1 thing for you to review: /);
  assert.match(m.text,/What is waiting: The Blueprint draft is finished and waiting on your review\. The client paid over 48 hours ago/);
  assert.match(m.text,/Time left on the 72-hour promise: at least 23 hours \(paid about 49 hours ago/,'counted from payment, never from the draft time');
  assert.match(m.text,/2\. Read the draft, change anything that needs it, and send it to the client\./);
  assert.doesNotMatch(m.text,/Tries:|Every try:|Code:|generate the Blueprint again|API key/,'a waiting draft is not a failure');
  assert.equal(w.sent[0].headers.get('Idempotency-Key'),'wkys-urgent-n1n1n1n1-0000-4000-8000-000000000001');
  assert.match(urgentEmail({...review,paid_at:hoursAgo(80)}).text,/at least 0 hours/);assert.match(urgentEmail({...review,paid_at:null}).text,/promise: unknown/);}
 {const sql=readFileSync(new URL('../supabase/blueprint-generous-urgent.sql',import.meta.url),'utf8');const s=sql.indexOf('function public.spry_enqueue_blueprint_stalls(');const fn=sql.slice(s,sql.indexOf('end $$;',s));
  assert.match(fn,/'blueprint-urgent:review-waiting:'\|\|a\.client_id::text,'blueprint_urgent',a\.client_id/,'one reminder per Blueprint: the key carries no revision');
  assert.match(fn,/a\.status='review' and a\.draft_status='ready'/);assert.match(fn,/o\.status='paid' and o\.paid_at<clock_timestamp\(\)-interval '48 hours'/);
  assert.match(readFileSync(new URL('./activation/acceptance-inventory.mjs',import.meta.url),'utf8'),/position\('blueprint-urgent:review-waiting:' in coalesce\(pg_get_functiondef\(to_regprocedure\('public\.spry_enqueue_blueprint_stalls\(\)'\)\),''\)\)>0 as blueprint_generous_urgent/,'the probe re-applies a database without the reminder');}

 // U6 the scheduler reads the alarm lane: a failed or unconfigured alarm makes the cron run fail loudly.
 {const sched={SPRY_AUTOMATION_ORIGIN:'https://wekeepyouspry.com',SPRY_AUTOMATION_TOKEN:'t'.repeat(40)};const seen=[];
  const fetcher=body=>async(url,opt)=>{seen.push([url,opt.signal]);return Response.json(body);};
  await assert.rejects(execute(sched,fetcher({processed:false,urgent_state:'failed'}),'notifications'),/SCHEDULER_JOB_FAILED/);
  assert.equal((await execute(sched,fetcher({processed:true,urgent_state:'done'}),'notifications')).processed,true);}
 // The draft lanes wait out a 14-minute lease inside the 15-minute Cron limit; the alarm lane keeps 2 minutes.
 {const sched={SPRY_AUTOMATION_ORIGIN:'https://wekeepyouspry.com',SPRY_AUTOMATION_TOKEN:'t'.repeat(40)};const real=AbortSignal.timeout,ms=[];AbortSignal.timeout=t=>{ms.push(t);return real.call(AbortSignal,t);};
  try{for(const lane of ['business','legacy','notifications'])await execute(sched,async()=>Response.json({processed:false}),lane);}finally{AbortSignal.timeout=real;}
  assert.deepEqual(ms,[870000,870000,120000]);assert.equal(BUSINESS_LANE_TIMEOUT_MS,870000);assert.ok(BUSINESS_LANE_TIMEOUT_MS>14*60000&&BUSINESS_LANE_TIMEOUT_MS<15*60000);}

 // U8 database ceilings: cost never blocks a Blueprint (her ruling 20 Dec 2026), so each is the database maximum ($1,000), never lowered; a short readback is refused.
 assert.deepEqual(GENEROUS_BUDGET,{daily:1000000000,blueprint:1000000000,research:1000000000});
 assert.equal(generousBudgetSQL(),'update public.spry_ai_budget set daily_microusd=greatest(daily_microusd,1000000000),assessment_microusd=greatest(assessment_microusd,1000000000),research_daily_microusd=greatest(research_daily_microusd,1000000000) where id');
 assert.equal(generousBudgetReadback({daily_microusd:'1000000000',assessment_microusd:'1000000000',research_daily_microusd:'1000000000'}),true);assert.equal(generousBudgetReadback({daily_microusd:'1000000000',assessment_microusd:'999999999',research_daily_microusd:'1000000000'}),false);
 assert.equal(generousBudgetReadback({daily_microusd:'999999999',assessment_microusd:'1000000000',research_daily_microusd:'1000000000'}),false);assert.equal(generousBudgetReadback(null),false);

 // U7 the database side (supabase/blueprint-generous-urgent.sql), checked in the shipped SQL.
 {const sql=readFileSync(new URL('../supabase/blueprint-generous-urgent.sql',import.meta.url),'utf8');
  const fn=name=>{const s=sql.indexOf('function public.'+name+'(');assert.ok(s>0,name);return sql.slice(s,sql.indexOf('end $$;',s));};
  assert.match(fn('spry_blueprint_urgent_on_failure'),/new\.kind='assessment_draft' and new\.state='failed'[\s\S]*'blueprint_urgent'/,'every failed draft queues an alarm');
  assert.match(sql,/create trigger spry_blueprint_urgent_on_failure after update of state on public\.spry_automation_jobs/);
  assert.doesNotMatch(fn('spry_claim_blueprint_urgent'),/spry_wl_notify_settings/,'the alarm never depends on the founder notification settings');
  assert.match(fn('spry_enqueue_blueprint_stalls'),/j\.state='queued' and j\.available_at<clock_timestamp\(\)-interval '20 minutes'/);
  assert.match(fn('spry_claim_job'),/lease_until=clock_timestamp\(\)\+interval '14 minutes'/);
  assert.match(fn('spry_reserve_assessment_provider'),/p_output not between 1 and 64000 or \(p_output>6000 and not \(p_provider='anthropic' and role_name='blueprint_generation'\) and not \(p_provider='gemini' and role_name='independent_review' and p_output<=16000\)\)/);
  // At most 2 retries: the third try is the last (assessment-job-recovery.sql, unchanged here).
  const recovery=readFileSync(new URL('../supabase/assessment-job-recovery.sql',import.meta.url),'utf8');
  assert.match(recovery,/if j\.attempts<3 and j\.ai_calls<12 then v:='queued';else v:='failed';code:='RETRY_LIMIT_'\|\|code;end if;/);
  assert.match(fn('spry_claim_job'),/attempts<3 and ai_calls<12/);
  assert.doesNotMatch(sql,/function public\.spry_finish_assessment_job/,'this migration does not loosen the retry cap');}
 console.log('Blueprint URGENT alarm: red email to her inbox only on failure, stall or a draft waiting on review 48 h after payment; never marked sent without a receipt; unconfigured or undeliverable alarms turn the lane red; 3 tries max; 14-minute lease');
}finally{globalThis.fetch=original;}
