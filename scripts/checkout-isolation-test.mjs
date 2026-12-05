import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {onRequest,checkoutSessionState} from '../functions/api/funnel/[[path]].js';

// No real credentials, provider requests or database writes. The live handler
// must reject a correctly signed test event before making any external call.
const id='11111111-1111-4111-8111-111111111111';
const email='synthetic@example.invalid';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',
 SPRY_AUTOMATION_ENABLED:'true',SPRY_SUPABASE_URL:'https://fixture.supabase.co',
 SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',
 SPRY_FUNNEL_SERVICE_KEY:'fixture-only',SPRY_STRIPE_SECRET:'sk_live_fixture',
 SPRY_STRIPE_WEBHOOK_SECRET:'fixture-only-secret'};
const session={id:'cs_test_fixture',livemode:false,status:'complete',payment_status:'paid',
 currency:'usd',amount_total:150000,client_reference_id:id,metadata:{order_id:id},
 customer_email:email,customer_details:{email},payment_intent:'pi_fixture'};
const oldFetch=globalThis.fetch;
let calls=0;
globalThis.fetch=async()=>{calls++;throw new Error('Unexpected external call');};
async function send(event,config=env,secret=env.SPRY_STRIPE_WEBHOOK_SECRET){
 const raw=JSON.stringify(event),ts=Math.floor(Date.now()/1000);
 const sig=createHmac('sha256',secret).update(ts+'.'+raw).digest('hex');
 return onRequest({request:new Request('https://fixture.invalid/api/funnel/webhook',{
 method:'POST',headers:{'Stripe-Signature':`t=${ts},v1=${sig}`},body:raw
 }),env:config,params:{path:['webhook']}});
}
try{
 for(const type of ['checkout.session.completed','checkout.session.async_payment_succeeded',
 'checkout.session.expired','checkout.session.async_payment_failed','charge.refunded','charge.dispute.created']){
  const e={id:'evt_fixture',type,livemode:false,data:{object:session}};
  assert.equal((await send(e)).status,400);
  assert.equal((await send(e,{...env,SPRY_CHECKOUT_ENABLED:'false'})).status,200);
 }
 const mixed={id:'evt_fixture',type:'checkout.session.completed',livemode:true,data:{object:session}};
 assert.equal((await send(mixed)).status,400);
 assert.equal((await send({...mixed,livemode:false},env,'wrong-secret')).status,400);
 assert.throws(()=>checkoutSessionState(session,{id,amount:150000},{email}));
 assert.throws(()=>checkoutSessionState({...session,livemode:true},{id,amount:150000},{email}));
 assert.equal(calls,0,'Test-mode events must never access a live database or provider');
}finally{globalThis.fetch=oldFetch;}
console.log('Checkout mode isolation fixture passed; no real sandbox payment or database acceptance implied.');
