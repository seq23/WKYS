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
