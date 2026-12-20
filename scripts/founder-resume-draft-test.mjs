// Founder walk 27: a draft held (never failed) is released by a founder through the real funnel route, and nothing else is.
// The database function decides (supabase/blueprint-founder-resume.sql, run for real by the CI smoke); here the route, its gates,
// what it sends and what the founder's screen is told are proven with a fake database.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onRequest} from '../functions/api/funnel/[[path]].js';
const origin='https://wekeepyouspry.com',contact='11111111-1111-4111-8111-111111111111',client='33333333-3333-4333-8333-333333333333',user='22222222-2222-4222-8222-222222222222',other='44444444-4444-4444-8444-444444444444';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_AUTOMATION_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fake',SPRY_SUPABASE_PUBLISHABLE_KEY:'fixture-public'};
const original=globalThis.fetch;
let founder=true,mfa=true,rpcResult='resumed',rpcBody=null,rpcCalls=0,job={state:'queued',error_code:'AI_CALLS_CAP',available_at:'infinity'},jobFails=false,intake='submitted';
globalThis.fetch=async(url,o)=>{const u=new URL(url),p=u.pathname;
 if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'founder@example.invalid'});
 if(p.endsWith('/spry_founders'))return Response.json(founder?[{user_id:user}]:[]);
 if(p.endsWith('/spry_founder_session_allowed'))return Response.json(mfa);
 if(p.endsWith('/spry_contacts'))return Response.json([{id:contact,client_id:client,stage:'new'}]);
 if(p.endsWith('/spry_assessments'))return Response.json([{client_id:client,status:intake}]);
 if(p.endsWith('/spry_automation_jobs')){if(jobFails)return new Response('boom',{status:500});return Response.json(job?[job]:[]);}
 if(p.endsWith('/spry_founder_resume_draft')){rpcCalls++;rpcBody=JSON.parse(o.body);return Response.json(rpcResult);}
 if(p.endsWith('/spry_contact_events')||p.endsWith('/spry_orders'))return Response.json([]);
 throw Error('Unexpected '+p);};
const post=(body,auth=true,cfg=env)=>onRequest({request:new Request(origin+'/api/funnel/admin/draft-resume',{method:'POST',headers:{...(auth?{Authorization:'Bearer test.token'}:{}),Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),env:cfg,params:{path:['admin','draft-resume']}});
const detail=async()=>(await onRequest({request:new Request(origin+'/api/funnel/admin/contact?id='+contact,{headers:{Authorization:'Bearer test.token'}}),env,params:{path:['admin','contact']}})).json();
try{
 // Gates: no sign-in, not a founder, no second factor, automation off: nothing reaches the database function.
 assert.equal((await post({id:contact},false)).status,401);
 founder=false;{const r=await post({id:contact});assert.equal(r.status,403,await r.clone().text());}founder=true;
 mfa=false;assert.equal((await post({id:contact})).status,403);mfa=true;
 assert.equal((await post({id:contact},true,{...env,SPRY_AUTOMATION_ENABLED:'false'})).status,503);
 assert.equal((await post({id:'not-a-uuid'})).status,400);
 intake='draft';assert.equal((await post({id:contact})).status,409);intake='submitted';
 assert.equal(rpcCalls,0,'a refused caller reached the release function');
 // The founder is the signed-in user: an actor sent in the body is ignored (a lying caller).
 const ok=await post({id:contact,actor:other,p_actor:other});
 assert.equal(ok.status,200);assert.equal((await ok.json()).state,'resumed');
 assert.deepEqual(rpcBody,{p_contact:contact,p_actor:user});
 // The database refusing is a refusal, never a success: a draft not on hold, an ineligible one.
 rpcResult='not_held';let r=await post({id:contact});assert.equal(r.status,409);assert.match((await r.json()).error,/not on hold/);
 rpcResult='ineligible';r=await post({id:contact});assert.equal(r.status,409);assert.match((await r.json()).error,/cannot be resumed/);
 rpcResult=null;assert.equal((await post({id:contact})).status,409);
 // What the founder's contact screen is told: held only for exactly a held draft; a failed read is "not held", never an error page.
 assert.deepEqual((await detail()).draft_hold,{held:true,why:'The draft stopped at an older call limit that no longer applies.'});
 job={state:'queued',error_code:'WRITER_CEILING',available_at:'infinity'};assert.equal((await detail()).draft_hold.held,true);
 for(const j of [{state:'queued',error_code:'MODEL_TRANSIENT',available_at:'infinity'},{state:'running',error_code:'AI_CALLS_CAP',available_at:'infinity'},{state:'queued',error_code:'AI_CALLS_CAP',available_at:'2026-12-20T10:00:00+00:00'},{state:'queued',error_code:'',available_at:'infinity'}]){job=j;assert.equal((await detail()).draft_hold.held,false,JSON.stringify(j));}
 job=null;assert.equal((await detail()).draft_hold.held,false);
 jobFails=true;const failed=await detail();assert.equal(failed.draft_hold.held,false);assert.equal(failed.draft_hold.unknown,true);
}finally{globalThis.fetch=original;}
// The founder's screen: the button and sentence are built where a held draft is shown, in plain words, and a refusal is shown beside the button.
const ui=readFileSync(new URL('../assets/funnel-founder.js',import.meta.url),'utf8');
assert.match(ui,/Resume this draft/);assert.match(ui,/admin\/draft-resume/);assert.match(ui,/on hold, not failed, and the client has not been told/);
assert.match(ui,/msg\.textContent='Not resumed: '\+e\.message/);
console.log('Founder resume of a held draft: gates, forged actor, database refusals, held/not-held read, failed read and screen wording passed.');
