import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
import {verifyStripe,capture} from '../server/funnel.mjs';
import {complete,intakeQuestions} from '../assets/assessment-questions.js';
import {onRequest,paidRecoveryEligible,checkoutRecoveryHash,verifyGuestOrder,pendingGuestCheckout,rebindGuestCheckout,expireHeldCheckout,expireImplementationCheckout,implementationReconciliation,finalizeImplementationCancellation} from '../functions/api/funnel/[[path]].js';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'test-service-key',SPRY_STRIPE_WEBHOOK_SECRET:'test-secret'};
const origin='https://wekeepyouspry.com',id='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222';
const run=(path,body,auth=false,config=env,headers={})=>onRequest({request:new Request(origin+'/api/funnel/'+path,{method:body===undefined?'GET':'POST',headers:{...(auth?{Authorization:'Bearer mock.jwt.value'}:{}),...(body===undefined?{}:{Origin:origin,'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})}),env:config,params:{path:path.split('?')[0].split('/')}});
let calls=[],founder=false;globalThis.fetch=async(url,opts)=>{calls.push([url,opts]);const p=new URL(url).pathname;if(p.endsWith('/user'))return Response.json({id:user,email:'test@example.com'});if(p.endsWith('/spry_founders'))return Response.json(founder?[{user_id:user}]:[]);if(p.endsWith('/spry_capture'))return Response.json(id);if(p.endsWith('/spry_memberships'))return Response.json([]);return Response.json([]);};
assert.equal((await run('profile',{},false,{})).status,503);
assert.equal((await run('admin/contacts')).status,401);assert.equal((await run('admin/contacts',undefined,true)).status,403);
assert.equal((await run('assessment?client='+id,undefined,true)).status,404);
assert.equal((await run('profile',{},false)).status,400);
const profile={id,name:'Test',email:'TEST@example.com',company:'',consent:true,goals:['Build applications'],level:'beginner',duration:'30'};
assert.equal((await run('profile',profile,false,env,{Origin:'https://other.example'})).status,403);
assert.equal((await run('profile',profile)).status,200);assert.equal(JSON.parse(calls.at(-1)[1].body).p_email,'test@example.com');
assert.equal((await run('webhook','{}')).status,400);
const raw=JSON.stringify({type:'unrelated'}),ts=Math.floor(Date.now()/1000),sig=createHmac('sha256',env.SPRY_STRIPE_WEBHOOK_SECRET).update(ts+'.'+raw).digest('hex');
assert.equal((await run('webhook',raw,false,env,{'Stripe-Signature':`t=${ts},v1=${sig}`})).status,200);
await assert.rejects(verifyStripe(raw,`t=${ts},v1=${sig}`,env.SPRY_STRIPE_WEBHOOK_SECRET,Date.now()+600000));
const a={tracks:['build']};assert.equal(complete(a),false);for(const [k] of intakeQuestions(a))a[k]='Example answer';assert.equal(complete(a),true);assert.equal(intakeQuestions(a).some(([k])=>k==='studio'),false);
founder=true;assert.equal((await run('admin/contacts',undefined,true)).status,200);
const sql=await readFile('supabase/funnel.sql','utf8');assert.match(sql,/as restrictive for select/);assert.match(sql,/revoke insert,update on public\.spry_clients/);assert.match(sql,/o\.amount<>p_amount/);assert.match(sql,/revision=o\.proposal_revision/);
console.log('Funnel mock tests passed: disabled gate, origin, founder permissions, membership denial, capture, Stripe signature and freshness, adaptive intake. Live providers and RLS still unproven.');

// Pure gateway eligibility fixtures; no provider calls or account creation.
const recoveryCall=(contact,order,client)=>async path=>{
 const u=new URL(path,'https://fixture.invalid');
 if(u.pathname.endsWith('/spry_contacts')){assert.equal(u.searchParams.get('email'),'eq.test@example.com');return contact?[contact]:[];}
 if(u.pathname.endsWith('/spry_orders')){assert.equal(u.searchParams.get('status'),'in.(paid,comped)');assert.equal(u.searchParams.get('kind'),'eq.assessment');return order?[order]:[];}
 if(u.pathname.endsWith('/spry_clients'))return client?[client]:[];
 throw Error('Unexpected query');
};
const rc={id,client_id:user,stage:'assessment_paid'},ro={id},rw={id:user,service_tier:'assessment'};
assert.equal(await paidRecoveryEligible(recoveryCall(rc,ro,rw),'test@example.com'),true);
for(const args of [[null,ro,rw],[{...rc,stage:'closed'},ro,rw],[rc,null,rw],[rc,ro,null],[rc,ro,{...rw,service_tier:'suspended'}]])assert.equal(await paidRecoveryEligible(recoveryCall(...args),'test@example.com'),false);

// Guest checkout proof is separate from authentication, not an entitlement. Legacy orders
// require a verified-email rebind, rather than disclosure of a previous URL to an email-only caller.
const tabToken='ab'.repeat(32),otherToken='cd'.repeat(32),guestContact={id,email:'test@example.com',stage:'profile_completed'};
const checkoutProof=await checkoutRecoveryHash(guestContact,tabToken),otherProof=await checkoutRecoveryHash(guestContact,otherToken);
assert.notEqual(checkoutProof,otherProof);assert.notEqual(checkoutProof,tabToken);
assert.notEqual(await checkoutRecoveryHash({...guestContact,id:user},tabToken),checkoutProof);
await assert.rejects(checkoutRecoveryHash(guestContact,'short'),/unavailable/);
const pending={id:user,contact_id:id,kind:'assessment',status:'pending',amount:150000,checkout_recovery_hash:checkoutProof};
assert.equal(verifyGuestOrder(pending,checkoutProof),pending);
for(const o of [{...pending,status:'paid'},{...pending,checkout_recovery_hash:null},{...pending,checkout_recovery_hash:otherProof}])assert.throws(()=>verifyGuestOrder(o,checkoutProof),/cannot be resumed/);
let rebindWrites=0;
const pendingCall=(contact,order,changed=true)=>async(path,method,body)=>{
 const u=new URL(path,'https://fixture.invalid');
 if(u.pathname.endsWith('/spry_contacts')){assert.equal(u.searchParams.get('email'),'eq.test@example.com');return contact?[contact]:[];}
 if(u.pathname.endsWith('/spry_orders')){assert.equal(u.searchParams.get('contact_id'),'eq.'+id);assert.equal(u.searchParams.get('kind'),'eq.assessment');assert.equal(u.searchParams.get('status'),'eq.pending');if(method==='PATCH'){rebindWrites++;assert.equal(u.searchParams.get('checkout_recovery_hash'),order.checkout_recovery_hash?'eq.'+order.checkout_recovery_hash:'is.null');assert.deepEqual(body,{checkout_recovery_hash:otherProof});return changed?[{...order,...body}]:[];}return order?[order]:[];}
 throw Error('Unexpected recovery query');
};
assert.equal((await pendingGuestCheckout(pendingCall(guestContact,pending),'test@example.com')).order,pending);
assert.equal(await pendingGuestCheckout(pendingCall({...guestContact,stage:'closed'},pending),'test@example.com'),null);
assert.equal(await pendingGuestCheckout(pendingCall(guestContact,{...pending,amount:1}),'test@example.com'),null);
await assert.rejects(rebindGuestCheckout(pendingCall(guestContact,pending),{email:'test@example.com'},otherToken),/Verify your email/);
await assert.rejects(rebindGuestCheckout(pendingCall(guestContact,pending),{email:'test@example.com',email_confirmed_at:'2026-01-01',is_anonymous:true},otherToken),/Verify your email/);
assert.equal(rebindWrites,0);
const verifiedUser={email:'test@example.com',email_confirmed_at:'2026-01-01',is_anonymous:false};
assert.deepEqual(await rebindGuestCheckout(pendingCall(guestContact,pending),verifiedUser,otherToken),{ok:true});
assert.deepEqual(await rebindGuestCheckout(pendingCall(guestContact,{...pending,checkout_recovery_hash:null}),verifiedUser,otherToken),{ok:true});
await assert.rejects(rebindGuestCheckout(pendingCall(guestContact,pending,false),verifiedUser,otherToken),/Checkout changed/);
assert.equal(rebindWrites,3);
// Held links are expired using Stripe's existing endpoint only after matching order/customer.
const stripeFixture={id:'cs_live_fixture',livemode:true,status:'open',payment_status:'unpaid',client_reference_id:pending.id,metadata:{order_id:pending.id},amount_total:150000,currency:'usd',customer_email:guestContact.email};
let expiryCalls=0;
const expiryMock=(initial,after,ambiguous=false)=>{let reads=0;return async(url,options)=>{if(options.method==='POST'){expiryCalls++;assert.match(url,/\/expire$/);assert.equal(options.headers['Idempotency-Key'],'spry-hold-expire-'+stripeFixture.id);if(ambiguous)throw Error('connection lost');return after;}return reads++?after:initial;};};
const stripeEnv={SPRY_STRIPE_SECRET:'sk_live_fixture'};
const expired={...stripeFixture,status:'expired'};
assert.equal(await expireHeldCheckout(stripeEnv,pending,guestContact,stripeFixture.id,expiryMock(stripeFixture,expired,true)),'expired_reconcile');
assert.equal(await expireHeldCheckout(stripeEnv,pending,guestContact,stripeFixture.id,expiryMock(expired,expired)),'expired_reconcile');
assert.equal(expiryCalls,1);
await assert.rejects(expireHeldCheckout(stripeEnv,pending,guestContact,stripeFixture.id,expiryMock({...stripeFixture,customer_email:'other@example.com'},expired)),/could not be verified/);
await assert.rejects(expireHeldCheckout(stripeEnv,pending,guestContact,stripeFixture.id,expiryMock(stripeFixture,stripeFixture)),/expiry could not be confirmed/);
assert.equal(expiryCalls,2);

// Founder reconciliation evidence is read-only; expiry never releases credit.
{
 const impl={...pending,kind:'implementation',amount:850000,stripe_session:stripeFixture.id,contact_id:guestContact.id,blueprint_credit_order_id:null};
 const blueprint={id:'33333333-3333-4333-8333-333333333333',status:'paid',amount:150000};
 let writes=[],current=impl;
 const call=async(path,method,body)=>{const u=new URL(path,'https://db.local');const table=u.pathname.split('/').pop();if(method==='POST'){writes.push({table,body});return [];}switch(table){case 'spry_orders':return u.searchParams.has('contact_id')?[blueprint]:[current];case 'spry_contacts':return [guestContact];case 'spry_financial_observations':return [];case 'spry_external_signatures':return [];default:throw Error(table);}};
 const evidence=await implementationReconciliation(call,impl.id);assert.equal(evidence.credit_state,'unbound_requires_review');assert.deepEqual(evidence.candidates,[blueprint]);assert.equal(evidence.credit_released,false);assert.equal(evidence.live_provider_verified,false);assert.equal(writes.length,0);
 const session={...stripeFixture,amount_total:850000},terminal={...session,status:'expired'};
 const body={order_id:impl.id,session_id:impl.stripe_session,confirm:true};
 await assert.rejects(expireImplementationCheckout(stripeEnv,call,{...body,confirm:false},user,expiryMock(session,terminal)),/Confirm/);
 await assert.rejects(expireImplementationCheckout(stripeEnv,call,{...body,session_id:'cs_live_other'},user,expiryMock(session,terminal)),/changed/);
 current={...impl,status:'paid'};await assert.rejects(expireImplementationCheckout(stripeEnv,call,body,user,expiryMock(session,terminal)),/changed/);assert.equal(writes.length,0);current=impl;
 const result=await expireImplementationCheckout(stripeEnv,call,body,user,expiryMock(session,terminal,true));assert.deepEqual(result,{state:'expired_reconcile',order_canceled:false,credit_released:false});assert.equal(writes.length,2);assert.ok(writes.every(w=>w.table==='spry_funnel_audit'&&w.body.target===impl.id));
 console.log('Implementation reconciliation: read-only historical evidence, stale session and paid-order rejection, verified expiry without credit release.');
}

// B6.1: only fresh, order-bound terminal provider evidence authorizes a transactional cancellation.
{
 const signatureId='44444444-4444-4444-8444-444444444444';
 const impl={...pending,kind:'implementation',amount:850000,stripe_session:stripeFixture.id,contact_id:guestContact.id,signed_checkout_attempt_at:'2026-01-01T00:00:00Z',payment_event_version:2};
 let current=impl,signature={id:signatureId,state:'completed',verified_at:'2026-01-01T00:00:00Z',signing_url:null},calls=[],reads=0;
 const call=async(path,method,body)=>{const table=new URL(path,'https://db.local').pathname.split('/').pop();if(method==='POST'){assert.equal(table,'spry_finalize_implementation_cancellation');calls.push(body);return {state:'canceled',order_canceled:true,credit_released:false};}if(table==='spry_orders')return [current];if(table==='spry_contacts')return [guestContact];if(table==='spry_external_signatures')return [signature];throw Error(table);};
 const config={...stripeEnv,SPRY_IMPLEMENTATION_CANCELLATION_ENABLED:'true'},body={order_id:impl.id,signature_id:signatureId,session_id:impl.stripe_session,confirm:true,contract_reference:'Approved external termination fixture only'};
 const terminal={...stripeFixture,amount_total:850000,status:'expired',payment_intent:null};
 const read=state=>async(url,options)=>{reads++;assert.equal(options.method,undefined);assert.match(url,/checkout\/sessions\/cs_live_fixture$/);return state;};
 await assert.rejects(finalizeImplementationCancellation(stripeEnv,call,body,user,read(terminal)),/not enabled/);
 await assert.rejects(finalizeImplementationCancellation(config,call,{...body,confirm:false},user,read(terminal)),/Confirm exact/);
 await assert.rejects(finalizeImplementationCancellation(config,call,{...body,contract_reference:'short'},user,read(terminal)),/Confirm exact/);
 await assert.rejects(finalizeImplementationCancellation(config,call,{...body,session_id:'cs_live_wrong'},user,read(terminal)),/Order changed/);
 for(const state of [{...terminal,status:'open'},{...terminal,status:'complete',payment_status:'paid'},{...terminal,payment_intent:'pi_unknown'},{...terminal,payment_intent:undefined}])await assert.rejects(finalizeImplementationCancellation(config,call,body,user,read(state)),/expired, unpaid and have no PaymentIntent/);
 await assert.rejects(finalizeImplementationCancellation(config,call,body,user,read({...terminal,customer_email:'other@example.com'})),/could not be verified/);
 current={...impl,status:'paid'};await assert.rejects(finalizeImplementationCancellation(config,call,body,user,read(terminal)),/Order changed/);current=impl;
 signature={...signature,state:'needs_review'};await assert.rejects(finalizeImplementationCancellation(config,call,body,user,read(terminal)),/terminal signature/);signature={...signature,state:'completed'};
 current={...impl,stripe_session:null};await assert.rejects(finalizeImplementationCancellation(config,call,{...body,session_id:null},user,read(terminal)),/Unbound checkout attempt/);current=impl;
 assert.equal(calls.length,0);
 assert.deepEqual(await finalizeImplementationCancellation(config,call,body,user,read(terminal)),{state:'canceled',order_canceled:true,credit_released:false});
 assert.deepEqual(calls[0],{p_order:impl.id,p_actor:user,p_signature:signatureId,p_signature_state:'completed',p_session:impl.stripe_session,p_event_version:2,p_reference:body.contract_reference,p_provider_state:'expired_unpaid_no_intent'});
 current={...impl,stripe_session:null,signed_checkout_attempt_at:null};const before=reads;
 await finalizeImplementationCancellation(config,call,{...body,session_id:null},user,read(terminal));assert.equal(reads,before);assert.equal(calls[1].p_provider_state,'never_attempted');
 console.log('B6.1 mock cancellation: flag, exact binding, stale order, ambiguous signing/checkout, explicit disposition, fresh terminal Stripe proof and no credit release.');
}
