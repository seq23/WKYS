import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {onRequest} from '../functions/api/funnel/[[path]].js';
import {createLocalAcceptanceEnvironment,implementationCheckoutOpen,isLocalAcceptance} from '../server/checkout-mode.mjs';

// TEST-mode payment of the $8,500 credited upgrade and the $10,000 direct order is accepted ONLY by the
// in-process disposable-stack capability. Production (any plain env object, including a copy of the
// acceptance env or one with a variable missing) refuses TEST events and TEST keys. No network, no database.
const order='11111111-1111-4111-8111-111111111111',wid='22222222-2222-4222-8222-222222222222',run='c'.repeat(24);
const origin='http://127.0.0.1:8788',buyer='buyer-'+run+'@example.invalid';
const isolated=createLocalAcceptanceEnvironment({backend:'http://127.0.0.1:54321',origin,publishableKey:'sb_publishable_fixture',serviceKey:'local-service',stripeSecret:'sk_test_fixture',webhookSecret:'whsec_fixture',runId:run,rateToken:'a'.repeat(64)});
const live={SPRY_FUNNEL_ENABLED:'true',SPRY_AUTOMATION_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',SPRY_STRIPE_SECRET:'sk_live_fixture',SPRY_STRIPE_WEBHOOK_SECRET:'whsec_fixture',SPRY_SUPABASE_URL:'https://fixture.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',SPRY_FUNNEL_SERVICE_KEY:'fixture-only'};

// Purchase gate: test key opens it only inside the capability.
assert.equal(implementationCheckoutOpen(isolated),true,'disposable stack with a TEST key opens upgrade checkout');
assert.equal(implementationCheckoutOpen(live),true,'production with a live key opens upgrade checkout');
assert.equal(implementationCheckoutOpen({...live,SPRY_STRIPE_SECRET:'sk_test_fixture'}),false,'production refuses a TEST key');
assert.equal(implementationCheckoutOpen({...live,SPRY_STRIPE_SECRET:'rk_test_fixture'}),false,'production refuses a restricted TEST key');
assert.equal(implementationCheckoutOpen({...isolated}),false,'a copy of the acceptance env is production and refuses its TEST key');
assert.equal(isLocalAcceptance({...isolated}),false);
const {SPRY_CHECKOUT_ENABLED,...missing}=live;assert.equal(implementationCheckoutOpen(missing),false,'missing switch = closed');
assert.equal(implementationCheckoutOpen({...live,SPRY_STRIPE_SECRET:undefined}),false,'missing key = closed');

const session=(amount,{livemode=false,email=buyer}={})=>({id:livemode?'cs_live_fixture':'cs_test_fixture',object:'checkout.session',livemode,mode:'payment',status:'complete',payment_status:'paid',currency:'usd',amount_total:amount,client_reference_id:order,metadata:{order_id:order,wkys_acceptance_run:run},customer_email:email,customer_details:{email},payment_intent:'pi_fixture'});
const sign=(raw,secret='whsec_fixture')=>{const ts=Math.floor(Date.now()/1000);return `t=${ts},v1=${createHmac('sha256',secret).update(ts+'.'+raw).digest('hex')}`;};
async function webhook(env,s,livemode=s.livemode,{secret,tamper}={}){const signed=JSON.stringify({id:'evt_fixture',type:'checkout.session.completed',livemode,data:{object:s}});const raw=tamper?tamper(signed):signed;const base=isLocalAcceptance(env)?origin:'https://wekeepyouspry.com';const r=await onRequest({request:new Request(base+'/api/funnel/webhook',{method:'POST',headers:{'Stripe-Signature':sign(signed,secret)},body:raw}),env,params:{path:['webhook']}});return {status:r.status,body:await r.json().catch(()=>null)};}
let calls=[],applied=[];const original=fetch;
globalThis.fetch=async(url,o={})=>{const u=new URL(url);calls.push(u.hostname+u.pathname);
 if(u.origin==='http://127.0.0.1:54321'&&u.pathname==='/rest/v1/rpc/spry_acceptance_apply_p0_checkout_event'){applied.push(JSON.parse(o.body));return Response.json({state:'applied',workspace:wid});}
 if(u.origin==='http://127.0.0.1:54321'&&u.pathname==='/rest/v1/spry_contacts')return Response.json([]);
 throw Error('Unexpected external call '+u.hostname+u.pathname);};
try{
 for(const amount of [850000,1000000]){
  calls=[];applied=[];const r=await webhook(isolated,session(amount));
  assert.equal(r.status,200,'disposable stack accepts TEST payment of '+amount);
  assert.equal(applied.length,1,'applied once through the test-only RPC');assert.equal(applied[0].p_amount,amount);assert.equal(applied[0].p_order,order);
  assert.ok(calls.every(c=>c.startsWith('127.0.0.1/')),'no production host touched');
  calls=[];const p=await webhook(live,session(amount));
  assert.deepEqual([p.status,p.body?.error],[400,'Live payment events only.'],'production refuses the TEST event for '+amount);assert.equal(calls.length,0,'production refused before any call');
  calls=[];const forged=await webhook(live,session(amount),true);
  assert.equal(forged.status,400,'production refuses a cs_test object inside a livemode event');assert.equal(calls.length,0);
 }
 for(const amount of [849999,850001,150001,500000,2500000,1]){
  calls=[];applied=[];const r=await webhook(isolated,session(amount));
  assert.equal(r.status,400,'disposable stack refuses TEST amount '+amount);assert.equal(applied.length,0);
 }
 // Signature is what makes a TEST payment count on the disposable stack: wrong secret or altered body = 400, nothing applied.
 calls=[];applied=[];const wrong=await webhook(isolated,session(850000),false,{secret:'whsec_other'});assert.equal(wrong.status,400,'wrong webhook secret refused');assert.equal(applied.length,0);
 calls=[];applied=[];const altered=await webhook(isolated,session(1000000),false,{tamper:raw=>raw.replace('"amount_total":1000000','"amount_total":850000')});assert.equal(altered.status,400,'body altered after signing refused');assert.equal(applied.length,0);
 calls=[];applied=[];const stranger=await webhook(isolated,session(850000,{email:'someone@example.com'}));
 assert.equal(stranger.status,400,'TEST payment for an address outside the run is refused');assert.equal(applied.length,0);
}finally{globalThis.fetch=original;}
console.log('Upgrade/direct TEST mode: disposable stack accepts $8,500 and $10,000 TEST payments once via the test RPC; production refuses TEST events, TEST keys, copied envs and missing switches; other amounts and outside addresses refused.');

// Test-only allowances for the $8,500 upgrade run (SignWell TEST MODE, signed copy read from the loopback stack,
// implementation TEST checkout) exist ONLY inside the in-process capability built with {upgrade}. With live config -
// a plain env, a copy of the acceptance env, or a production env carrying a forged WKYS_ACCEPTANCE_UPGRADE - every one is refused.
{
 const {acceptanceSignwellTestMode,acceptanceRoute}=await import('../server/checkout-mode.mjs');
 const {continueUpgrade,allowed,reserveAndSend,verifyImplementation}=await import('../server/implementation-signing.mjs');
 const {signedArchiveResponse,archiveCompleted}=await import('../server/signwell.mjs');
 const realFetch=globalThis.fetch;globalThis.fetch=async url=>{calls.push(String(url));return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});};
 const bucket='wkys-acceptance-'+run;
 const upgradeEnv=createLocalAcceptanceEnvironment({backend:'http://127.0.0.1:54321',origin,publishableKey:'sb_publishable_fixture',serviceKey:'local-service',stripeSecret:'sk_test_fixture',webhookSecret:'whsec_fixture',runId:run,rateToken:'a'.repeat(64),upgrade:{bucket,signwellKey:'fixture_signwell_key_0001'}});
 const liveSigning={...live,SIGNWELL_WKYS_ENABLED:'true',SIGNWELL_WKYS_TEST_MODE:'false',SIGNWELL_WKYS_IMPLEMENTATION_APPROVED:'true',SIGNWELL_WKYS_API_KEY:'fixture-only-not-a-real-secret',SPRY_SIGNATURE_ARCHIVE_BUCKET:bucket};
 const forgedLive={...live,WKYS_ACCEPTANCE_UPGRADE:true,SPRY_SIGNATURE_ARCHIVE_BUCKET:bucket,SPRY_SUPABASE_URL:'http://127.0.0.1:54321'};
 assert.throws(()=>createLocalAcceptanceEnvironment({backend:'http://127.0.0.1:54321',origin,publishableKey:'sb_publishable_fixture',serviceKey:'local-service',stripeSecret:'sk_test_fixture',webhookSecret:'whsec_fixture',runId:run,rateToken:'a'.repeat(64),upgrade:{bucket:'production-archive',signwellKey:'fixture_signwell_key_0001'}}),/Unsafe isolated upgrade/,'only a run-named local bucket');
 for(const signwellKey of [undefined,'',42,'short','has space in it 0001'])assert.throws(()=>createLocalAcceptanceEnvironment({backend:'http://127.0.0.1:54321',origin,publishableKey:'sb_publishable_fixture',serviceKey:'local-service',stripeSecret:'sk_test_fixture',webhookSecret:'whsec_fixture',runId:run,rateToken:'a'.repeat(64),upgrade:{bucket,signwellKey}}),/Unsafe isolated upgrade/,'upgrade without a SignWell key: '+signwellKey);
 assert.equal(acceptanceSignwellTestMode(upgradeEnv),true);
 for(const [name,env] of [['plain live',live],['live with SignWell',liveSigning],['copy of the acceptance env',{...upgradeEnv}],['forged flag on live',forgedLive],['acceptance without {upgrade}',isolated]])assert.equal(acceptanceSignwellTestMode(env),false,name+': SignWell test mode reachable');
 // allowed(): the capability opens SignWell in test mode; every hosted copy refuses test mode (503), whatever flags it carries.
 allowed(upgradeEnv);allowed(liveSigning);
 for(const [name,env] of [['hosted copy asking for test mode',{...liveSigning,SIGNWELL_WKYS_TEST_MODE:'true'}],['copy of the acceptance env',{...upgradeEnv}],['forged flags on hosted',{...liveSigning,...forgedLive,SIGNWELL_WKYS_ENABLED:'true',SIGNWELL_WKYS_TEST_MODE:'true',SIGNWELL_WKYS_IMPLEMENTATION_APPROVED:'true',SIGNWELL_WKYS_API_KEY:'fixture-only-not-a-real-secret'}]])
  assert.throws(()=>allowed(env),e=>e.status===503&&/Implementation signing is not open/.test(e.message),name+': SignWell test mode open on a hosted copy');
 // reserveAndSend: the capability creates a test_mode document and refuses a live one back; a hosted copy creates live and refuses a test one back.
 {const sent=[];const call=async(path,method,body)=>{const t=new URL(path,'https://db.local').pathname.split('/').pop();if(t==='spry_reserve_implementation_signature')return {id:'55555555-5555-4555-8555-555555555555',claimed:true};if(method==='PATCH')return [{id:'55555555-5555-4555-8555-555555555555',acceptance_id:'66666666-6666-4666-8666-666666666666',...body}];return [];};
  const ord={id:order,kind:'implementation',amount:850000,proposal_revision:2},contact={email:buyer},acc={id:'66666666-6666-4666-8666-666666666666',signer_name:'Buyer',signer_email:buyer,proposal_snapshot:'scope'},tpl={version:1,body_hash:'b'.repeat(64),body:'terms'};
  for(const [name,env,want] of [['capability',upgradeEnv,true],['hosted',{...liveSigning,SPRY_SUPABASE_URL:'https://fixture.supabase.co'},false]])for(const back of [want,!want]){
   globalThis.fetch=async(url,o)=>{if(String(url).endsWith('/documents')){const b=JSON.parse(o.body);sent.push({name,test_mode:b.test_mode,title:b.name});return Response.json({id:'77777777-7777-4777-8777-777777777777',test_mode:back,metadata:b.metadata,recipients:[{email:buyer,embedded_signing_url:'https://www.signwell.com/docs/fixture/'}]});}return Response.json([]);};
   const run=reserveAndSend(env,call,ord,contact,{id:wid},acc,tpl,5);
   if(back===want)assert.equal((await run).state,'sent',name+': matching document refused');else await assert.rejects(run,e=>e.status===502,name+': a '+(back?'test_mode':'live')+' document accepted');
  }
  assert.deepEqual(sent.map(x=>[x.name,x.test_mode]),[['capability',true],['capability',true],['hosted',false],['hosted',false]],'test_mode sent to SignWell');
  assert.ok(sent.every(x=>x.title===(x.test_mode?'TEST — ':'')+'SPRY implementation agreement'),'document title');
  // verifyImplementation: a completed document whose test_mode does not match the caller is evidence mismatch (502), never signed.
  const vrow={id:'55555555-5555-4555-8555-555555555555',order_id:order,acceptance_id:acc.id,provider_document_id:'77777777-7777-4777-8777-777777777777',source_sha256:'d'.repeat(64),kind:'implementation',state:'sent',signer_email:buyer};
  for(const [name,env,docMode] of [['hosted given a test document',{...liveSigning,SPRY_SUPABASE_URL:'https://fixture.supabase.co'},true],['capability given a live document',upgradeEnv,false]]){
   globalThis.fetch=async()=>Response.json({id:vrow.provider_document_id,test_mode:docMode,status:'Completed',metadata:{wkys_order:order,wkys_acceptance:acc.id,wkys_source_sha256:vrow.source_sha256},recipients:[{email:buyer,status:'completed'}]});
   await assert.rejects(verifyImplementation(env,call,vrow),e=>e.status===502&&/evidence mismatch/.test(e.message),name+': recorded as signed');
  }
  // archiveCompleted: only the capability may write the signed PDF to a loopback stack; a hosted copy pointed there is refused before any call.
  for(const [name,env] of [['hosted copy, loopback storage',{...liveSigning,SPRY_SUPABASE_URL:'http://127.0.0.1:54321',SPRY_FUNNEL_SERVICE_KEY:'x'}],['copy of the acceptance env',{...upgradeEnv}]]){
   const hits=[];globalThis.fetch=async u=>{hits.push(String(u));return new Response('',{status:500});};
   await assert.rejects(archiveCompleted(env,vrow.provider_document_id,vrow.id),e=>e.status===503&&/Private storage unavailable/.test(e.message),name+': archive written outside Supabase');assert.equal(hits.length,0,name+': network touched');
  }globalThis.fetch=async url=>{calls.push(String(url));return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});};}
 // Routes: the disposable stack opens /upgrade only with {upgrade}; production routing is unchanged (no allowance needed there).
 assert.equal(acceptanceRoute(upgradeEnv,'upgrade','POST',origin),true);assert.equal(acceptanceRoute(isolated,'upgrade','POST',origin),false,'upgrade route without the upgrade capability');
 assert.equal(acceptanceRoute(upgradeEnv,'upgrade','POST','https://wekeepyouspry.com'),false,'upgrade route from another origin');
 // continueUpgrade: live config always passes the real SignWell switch first - refused 503 before any network call.
 const user={id:wid,email:buyer,email_confirmed_at:'2026-12-04T00:00:00Z'};
 for(const [name,env] of [['plain live',live],['copy of the acceptance env',{...upgradeEnv}],['forged flag on live',forgedLive]]){
  calls=[];await assert.rejects(continueUpgrade(env,{},wid,user,{revision:2}),e=>e.status===503&&/Implementation signing is not open/.test(e.message),name+': continueUpgrade skipped the SignWell switch');
  assert.equal(calls.length,0,name+': network touched before refusal');
 }
 // Signed copy: live config never reads a non-Supabase host, even with the forged flag; the capability reads only its loopback stack.
 const row={id:'33333333-3333-4333-8333-333333333333',provider_document_id:'44444444-4444-4444-8444-444444444444',state:'completed',verified_at:'2026-12-04T00:00:00Z',archive_sha256:'a'.repeat(64),archive_bytes:200};row.archive_path='signwell/'+row.id+'/'+row.provider_document_id+'.pdf';
 for(const [name,env] of [['forged flag on live',forgedLive],['live with SignWell, loopback storage',{...liveSigning,SPRY_SUPABASE_URL:'http://127.0.0.1:54321'}],['copy of the acceptance env',{...upgradeEnv}]]){
  calls=[];await assert.rejects(signedArchiveResponse(env,row),e=>e.status===503&&/Private storage unavailable/.test(e.message),name+': signed copy read from a non-Supabase host');assert.equal(calls.length,0,name+': storage fetched');
 }
 globalThis.fetch=realFetch;
 const prevFetch=globalThis.fetch;const seen=[];globalThis.fetch=async url=>{seen.push(new URL(url).origin);return new Response('nope',{status:404});};
 try{await assert.rejects(signedArchiveResponse(upgradeEnv,row),e=>e.status===502);assert.deepEqual(seen,['http://127.0.0.1:54321'],'capability reads its own loopback stack only');}finally{globalThis.fetch=prevFetch;}
 console.log('Upgrade allowances: SignWell test mode, loopback signed copy and upgrade route exist only in the in-process {upgrade} capability; live config, copies and forged flags refused before any call');
}
