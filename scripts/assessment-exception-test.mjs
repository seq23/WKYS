import assert from 'node:assert/strict';
import {notificationTick} from '../server/fulfillment.mjs';
import {onRequest} from '../functions/api/funnel/[[path]].js';
const id='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_FULFILLMENT_ENABLED:'false',SPRY_RESEND_KEY:'fixture',SPRY_EMAIL_FROM:'SPRY <test@example.invalid>',SPRY_SUPABASE_URL:'https://mock.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fixture-service',SPRY_SUPABASE_PUBLISHABLE_KEY:'fixture-public'};
let created_at=new Date().toISOString(),attempts=1,fail=false,lost=false,settings=true,enabled=true,patches=[],founder=true,mfa=true,review=true,reads=0,sends=0,boundPayload=null,recipients=['founder@example.invalid'];
const call=async(path,method,body)=>{if(path.endsWith('/spry_claim_assessment_notice'))return [{id,lease:actor,category:'assessment_exception',attempts,target:id,created_at}];if(path.endsWith('/spry_bind_assessment_notice_payload')){assert.equal(body.p_id,id);assert.equal(body.p_lease,actor);if(boundPayload===null&&attempts===1)boundPayload=body.p_payload;return boundPayload===body.p_payload;}if(['spry_assessment_exceptions','spry_orders','spry_contacts'].some(t=>path.includes(t+'?')))return [];if(path.includes('spry_wl_notify_settings'))return [{enabled,categories:settings?['assessment_exception']:[],recipients}];if(path.includes('spry_wl_notifications')){assert.equal(new URL(path,'https://mock.invalid').searchParams.get('lease'),'eq.'+actor);patches.push(body);return lost?[]:[{id}];}throw Error('Unexpected '+path);};
const original=globalThis.fetch;
try{
 globalThis.fetch=async(url,o)=>{assert.equal(new URL(url).hostname,'api.resend.com');assert.equal(o.headers['Idempotency-Key'],'wkys-notice-'+id);assert.match(JSON.parse(o.body).text,/assessment exception/);sends++;return Response.json(fail?{}:{id:'receipt'},{status:fail?503:200});};
 assert.equal((await notificationTick(env,call,{assessmentOnly:true})).state,'done');assert.equal(patches.at(-1).receipt,'receipt');
 fail=true;assert.equal((await notificationTick(env,call,{assessmentOnly:true})).state,'queued');assert.equal(patches.at(-1).state,'queued');attempts=5;assert.equal((await notificationTick(env,call,{assessmentOnly:true})).state,'failed');
 fail=false;const priorSends=sends;attempts=2;created_at=new Date(Date.now()-24*3600000).toISOString();assert.equal((await notificationTick(env,call,{assessmentOnly:true})).state,'failed');assert.equal(sends,priorSends);created_at='invalid';assert.equal((await notificationTick(env,call,{assessmentOnly:true})).state,'failed');assert.equal(sends,priorSends);created_at=new Date().toISOString();settings=false;const count=sends;assert.equal((await notificationTick(env,call,{assessmentOnly:true})).state,'failed');assert.equal(patches.at(-1).state,'failed');assert.equal(sends,count);attempts=1;assert.equal((await notificationTick(env,call,{assessmentOnly:true})).state,'done');assert.equal(patches.at(-1).state,'suppressed');assert.equal(sends,count);settings=true;
 attempts=2;const beforeChange=sends;recipients=['changed@example.invalid'];assert.equal((await notificationTick(env,call,{assessmentOnly:true})).state,'failed');assert.equal(sends,beforeChange);recipients=['founder@example.invalid'];assert.equal((await notificationTick(env,call,{assessmentOnly:true})).state,'done');assert.equal(sends,beforeChange+1);boundPayload=null;assert.equal((await notificationTick(env,call,{assessmentOnly:true})).state,'failed');assert.equal(sends,beforeChange+1);attempts=1;
 lost=true;const n=patches.length;await assert.rejects(notificationTick(env,call,{assessmentOnly:true}),/lease lost/);assert.equal(patches.length,n+1);lost=false;
 assert.equal((await notificationTick({...env,SPRY_COMMERCIAL_ENABLED:'false'},call,{assessmentOnly:true})).processed,false);
 globalThis.fetch=async(url,o)=>{const p=new URL(url).pathname;if(p.endsWith('/auth/v1/user'))return Response.json({id:actor});if(p.endsWith('/spry_founders'))return Response.json(founder?[{user_id:actor}]:[]);if(p.endsWith('/spry_founder_session_allowed'))return Response.json(mfa);if(p.endsWith('/spry_assessment_exceptions')){reads++;assert.equal(o.headers.Authorization,'Bearer fixture-service');return Response.json([{id,state:'open'}]);}if(p.endsWith('/spry_wl_notifications'))return Response.json([]);if(p.endsWith('/spry_review_assessment_exception')){assert.equal(JSON.parse(o.body).p_actor,actor);return Response.json(review);}throw Error('Unexpected '+p);};
 const run=(body,auth=true)=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/admin/assessment-exceptions'+(body?'/review':''),{method:body?'POST':'GET',headers:{...(auth?{Authorization:'Bearer test.token'}:{}),Origin:'https://wekeepyouspry.com','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env,params:{path:body?['admin','assessment-exceptions','review']:['admin','assessment-exceptions']}});
 assert.equal((await run(undefined,false)).status,401);founder=false;assert.equal((await run()).status,403);founder=true;mfa=false;assert.equal((await run()).status,403);assert.equal(reads,0);mfa=true;assert.equal((await run()).status,200);assert.equal(reads,1);
 assert.equal((await run({id,state:'resolved',note:'x'})).status,400);assert.equal((await run({id,state:'resolved',note:'Verified resolution'})).status,200);review=false;assert.equal((await run({id,state:'resolved',note:'Verified resolution'})).status,409);
}finally{globalThis.fetch=original;}
console.log('Assessment exception notification: independent activation, retry, terminal failure, suppression, lease loss, founder/MFA gates and resolution API (mocked).');

// Exercise actual API routing with a broken notification claim, without sending email.
const autoEnv={...env,SPRY_AUTOMATION_ENABLED:'true',SPRY_AUTOMATION_TOKEN:'z'.repeat(32)};
let claims=0,scans=0;
try{
 globalThis.fetch=async(url)=>{const path=new URL(url).pathname;
 if(path.endsWith('/spry_claim_assessment_notice')){claims++;return Response.json({}, {status:503});}
 if(path.endsWith('/spry_automation_settings'))return Response.json([{paused:true}]);
 if(path.endsWith('/spry_scan_jobs')){scans++;return Response.json(null);}
 if(path.endsWith('/spry_claim_job'))return Response.json([]);
 if(path.endsWith('/spry_commercial_settings'))return Response.json([]);
 throw Error('Unexpected '+path);};
 const invoke=(lane,token=autoEnv.SPRY_AUTOMATION_TOKEN)=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/automation/'+lane,{method:'POST',headers:{Authorization:'Bearer '+token}}),env:autoEnv,params:{path:['automation',lane.split('?')[0]]}});
 assert.equal((await invoke('notifications','wrong')).status,403);assert.equal(claims,0);
 assert.equal((await invoke('notifications')).status,502);assert.equal(claims,1);assert.equal(scans,0);
 const r=await invoke('tick?lane=business');assert.equal(r.status,200);await r.text();/* the tick streams; its work is done when the receipt ends */assert.equal(claims,1);assert.equal(scans,1);
 const legacy=await invoke('tick');assert.equal(legacy.status,200);assert.equal((await legacy.json()).notification_state,'failed');assert.equal(claims,2);assert.equal(scans,2);
}finally{globalThis.fetch=original;}
console.log('Notification lane API isolation passed.');
// Shared notification settings may be configured without agency fulfillment enabled.
const saved={enabled:true,recipients:['founder@example.invalid'],categories:['assessment_exception'],daily_hour:8,weekly_day:1};
let writes=0,settingReads=0,settingFounder=true,settingMfa=true;
try{
 globalThis.fetch=async(url,opts)=>{const path=new URL(url).pathname;
  if(path.endsWith('/auth/v1/user'))return Response.json({id:actor});
  if(path.endsWith('/spry_founders'))return Response.json(settingFounder?[{user_id:actor}]:[]);
  if(path.endsWith('/spry_founder_session_allowed'))return Response.json(settingMfa);
  if(path.endsWith('/spry_wl_notify_settings')){settingReads++;assert.equal(opts.headers.Authorization,'Bearer fixture-service');return Response.json([saved]);}
  if(path.endsWith('/spry_wl_action')){writes++;assert.equal(opts.headers.Authorization,'Bearer test.token');assert.deepEqual(JSON.parse(opts.body),{p_action:'notification_settings',p_data:saved});return Response.json({ok:true});}
  throw Error('Unexpected '+path);
 };
 const settingsRequest=(body,origin='https://wekeepyouspry.com')=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/admin/assessment-exceptions/settings',{method:body?'POST':'GET',headers:{Authorization:'Bearer test.token',Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env,params:{path:['admin','assessment-exceptions','settings']}});
 settingFounder=false;assert.equal((await settingsRequest(saved)).status,403);settingFounder=true;settingMfa=false;assert.equal((await settingsRequest()).status,403);assert.equal(writes,0);assert.equal(settingReads,0);settingMfa=true;
 assert.deepEqual(await (await settingsRequest()).json(),{settings:saved});assert.equal(settingReads,1);
 assert.equal((await settingsRequest(saved,'https://attacker.invalid')).status,403);
 for(const invalid of [{...saved,enabled:'true'},{...saved,recipients:['not-an-email']},{...saved,recipients:[]},{...saved,categories:[]},{...saved,categories:['<script>']},{...saved,daily_hour:24},{...saved,weekly_day:7}])assert.equal((await settingsRequest(invalid)).status,400);
 assert.equal(writes,0);assert.equal((await settingsRequest({...saved,recipients:['FOUNDER@example.invalid','founder@example.invalid']})).status,200);assert.equal(writes,1);
}finally{globalThis.fetch=original;}
console.log('Founder notification settings: independent UI activation boundary, authenticated audited RPC, validation, origin and MFA tests passed.');

// Reconcile only the stored provider receipt through the actual founder route.
let deliveryFounder=true,deliveryMfa=true,stored=true,receiptState='sent',receiptId=actor,providerId=actor,providerCalls=0,lastEvent='delivered';
try{
 globalThis.fetch=async(url,opts)=>{const u=new URL(url),p=u.pathname;
  if(u.hostname==='api.resend.com'){providerCalls++;assert.equal(p,'/emails/'+actor);assert.equal(opts.headers.Authorization,'Bearer fixture');return Response.json({object:'email',id:providerId,last_event:lastEvent,to:['private@example.invalid'],text:'private'});}
  if(p.endsWith('/auth/v1/user'))return Response.json({id:actor});
  if(p.endsWith('/spry_founders'))return Response.json(deliveryFounder?[{user_id:actor}]:[]);
  if(p.endsWith('/spry_founder_session_allowed'))return Response.json(deliveryMfa);
  if(p.endsWith('/spry_wl_notifications')){assert.equal(u.searchParams.get('id'),'eq.'+id);assert.equal(u.searchParams.get('category'),'eq.assessment_exception');return Response.json(stored?[{id,state:receiptState,receipt:receiptId}]:[]);}
  throw Error('Unexpected '+p);
 };
 const check=(body={id})=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/admin/assessment-exceptions/delivery',{method:'POST',headers:{Authorization:'Bearer test.token',Origin:'https://wekeepyouspry.com','Content-Type':'application/json'},body:JSON.stringify(body)}),env,params:{path:['admin','assessment-exceptions','delivery']}});
 deliveryFounder=false;assert.equal((await check()).status,403);deliveryFounder=true;deliveryMfa=false;assert.equal((await check()).status,403);deliveryMfa=true;assert.equal((await check({id:'bad'})).status,400);stored=false;assert.equal((await check()).status,404);stored=true;
 receiptState='failed';assert.equal((await (await check()).json()).delivery,'unknown');receiptState='sent';receiptId='https://evil.invalid';assert.equal((await (await check()).json()).delivery,'unknown');assert.equal(providerCalls,0);receiptId=actor;
 const result=await (await check({id,receipt:'attacker-input'})).json();assert.equal(result.delivery,'delivered');assert.ok(result.observed_at);assert.equal(result.to,undefined);assert.equal(result.text,undefined);assert.equal(providerCalls,1);
 providerId=id;assert.equal((await check()).status,502);providerId=actor;lastEvent='unexpected';assert.equal((await (await check()).json()).delivery,'unknown');
}finally{globalThis.fetch=original;}
console.log('Notification delivery reconciliation and expired idempotency window tests passed.');

// Durable signed email-event observations are joined only to known sent receipts.
try{
 let eventReads=0;
 globalThis.fetch=async(url,opts)=>{const u=new URL(url),p=u.pathname;
  if(p.endsWith('/auth/v1/user'))return Response.json({id:actor});
  if(p.endsWith('/spry_founders'))return Response.json([{user_id:actor}]);
  if(p.endsWith('/spry_founder_session_allowed'))return Response.json(true);
  if(p.endsWith('/spry_assessment_exceptions'))return Response.json([{id,state:'open'}]);
  if(p.endsWith('/spry_wl_notifications'))return Response.json([{id,state:'sent',receipt:actor},{id:actor,state:'failed',receipt:'malicious)'}]);
  if(p.endsWith('/spry_assessment_notice_payloads'))return Response.json([]);
  if(p.endsWith('/spry_email_events')){eventReads++;assert.equal(u.searchParams.get('provider_id'),'in.('+actor+')');assert.equal(opts.headers.Authorization,'Bearer fixture-service');return Response.json([{provider_id:actor,event_type:'email.delivered',created_at:'2026-01-02T00:00:00Z'},{provider_id:actor,event_type:'email.bounced',created_at:'2026-01-01T00:00:00Z'},{provider_id:actor,event_type:'email.delivered',created_at:'2026-01-01T00:00:00Z'},{provider_id:id,event_type:'email.sent',created_at:'2026-01-01T00:00:00Z'},{provider_id:actor,event_type:'unexpected',created_at:'2026-01-01T00:00:00Z'}]);}
  throw Error('Unexpected '+p);
 };
 const r=await onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/admin/assessment-exceptions',{headers:{Authorization:'Bearer test.token'}}),env,params:{path:['admin','assessment-exceptions']}});
 assert.equal(r.status,200);const b=await r.json();assert.equal(eventReads,1);assert.deepEqual(b.notices[0].webhook_events,[{type:'email.delivered',received_at:'2026-01-02T00:00:00Z'},{type:'email.bounced',received_at:'2026-01-01T00:00:00Z'}]);assert.deepEqual(b.notices[1].webhook_events,[]);
}finally{globalThis.fetch=original;}
console.log('Assessment notification payload binding and durable webhook evidence tests passed (mocked).');

// Lean operations: usage receipt list is read-only, MFA-gated, bounded and
// never treats missing provider-reported costs as zero.
{const {assessmentExceptions}=await import('../server/assessment-exceptions.mjs');
 const rows=Array.from({length:101},()=>({assessment_job_id:id,provider:'openai',reported_microusd:null,reserved_microusd:100}));
 let reads=0;const read=async(path,method)=>{assert.equal(method,'GET');assert.match(path,/spry_ai_reservations/);assert.equal(new URL(path,'https://mock.invalid').searchParams.get('limit'),'101');reads++;return rows;};
 const allow=async()=>true,deny=async()=>false;
 await assert.rejects(assessmentExceptions(read,'admin/assessment-exceptions/usage','GET',{}, {id:actor},deny),/MFA/);assert.equal(reads,0);
 const r=await assessmentExceptions(read,'admin/assessment-exceptions/usage','GET',{}, {id:actor},allow);const result=await r.json();assert.equal(result.receipts.length,100);assert.equal(result.truncated,true);assert.equal(result.receipts[0].reported_microusd,null);assert.equal(result.scope,'recent_receipts_not_invoice_totals');
}
