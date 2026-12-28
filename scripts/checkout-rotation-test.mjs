// Expired Blueprint checkout: a returning buyer gets one working link at the same price, and can never pay twice.
// The real route handler (functions/api/funnel) on a live-mode env, with only the network faked. The two rotation
// functions are faked here; supabase/checkout-rotation-smoke.sql calls the real ones on a real database.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {onRequest,checkoutRecoveryHash} from '../functions/api/funnel/[[path]].js';
import {encryptProviderKey} from '../server/ai-providers.mjs';
import {hash} from '../server/commercial.mjs';
import {commercialContractLibrary} from '../server/contract-library.mjs';
import {GIFT150_CODE,GIFT150_BLUEPRINT_AMOUNT_CENTS,GIFT150_STRIPE_PROMO_LIVE} from '../server/referral-codes.mjs';

const prod='https://wekeepyouspry.com';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_AUTOMATION_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',SPRY_CHECKOUT_ROTATION_ENABLED:'true',SPRY_STRIPE_SECRET:'sk_live_fixture',SPRY_STRIPE_WEBHOOK_SECRET:'whsec_fixture',SPRY_SUPABASE_URL:'https://fixture.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fixture',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',SPRY_AUTOMATION_TOKEN:'a'.repeat(64),SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:'b'.repeat(64)};
const body=commercialContractLibrary.find(d=>d.kind==='assessment').body;
const agreement={id:'33333333-3333-4333-8333-333333333333',kind:'assessment',version:3,body,body_hash:await hash(body),counsel_reference:'test fixture reference'};
const contact={id:'44444444-4444-4444-8444-444444444444',email:'test-buyer@example.invalid',name:'TEST buyer'};
const sealed=async key=>{const v=await encryptProviderKey(env,key);return {ciphertext:v.ciphertext,nonce:v.nonce,account_id:null};};
const roles={blueprint_generation:{role:'blueprint_generation',provider:'anthropic',model:'claude-opus-5-5',enabled:true,input_rate:5,output_rate:20,version:1},independent_review:{role:'independent_review',provider:'gemini',model:'gemini-3.1-pro-preview',enabled:true,input_rate:4,output_rate:18,version:1}};
const geminiKey='AIza'+'g'.repeat(35);
const keys={anthropic:await sealed('sk-ant-'+'f'.repeat(40)),gemini:await sealed(geminiKey)};
env.SPRY_GEMINI_PAID_KEY_SHA256=createHash('sha256').update(geminiKey).digest('hex');
const token='c'.repeat(64),recovery=await checkoutRecoveryHash(contact,token);

const OLD='cs_live_old1',ORDER='66666666-6666-4666-8666-666666666666';
// A referral code: $100 off, so weaker than GIFT150.
const REF={id:'99999999-9999-4999-8999-999999999999',code:'SPRY-ABC234',active:true,expires_at:'2099-01-01T00:00:00Z',redemptions_used:0,max_redemptions:5,source_email:'friend@example.com',discount_cents:10000};
let world;
const stripeSession=(id,amount,extra={})=>({id,livemode:true,client_reference_id:ORDER,metadata:{order_id:ORDER},currency:'usd',customer_email:contact.email,amount_total:amount,status:'open',payment_status:'unpaid',payment_intent:null,url:'https://checkout.stripe.com/c/pay/'+id,...extra});
// One returning buyer: a pending order that already has a Stripe session.
const reset=({code=null,session={},order={},pi=null,piStatus=200,sessionReadStatus=200}={})=>{
 const amount=code===GIFT150_CODE?GIFT150_BLUEPRINT_AMOUNT_CENTS:150000;
 world={order:{id:ORDER,contact_id:contact.id,kind:'assessment',status:'pending',amount,referral_code:code,referral_code_id:null,stripe_session:OLD,checkout_recovery_hash:recovery,created_at:'2026-01-02T00:00:00Z',...order},
  sessions:new Map([[OLD,stripeSession(OLD,amount,session)]]),byKey:new Map(),params:new Map(),inFlight:new Set(),refusals:[],hold:{},count:{},attempts:new Map(),creates:[],calls:[],pi,piStatus,sessionReadStatus};
};
const json=(v,status=200)=>Response.json(v,{status});
const original=fetch,originalError=console.error;
// Make the Nth call of a kind wait until the test lets it go, so the losing tap loses every time (never a matter of timing).
const held=async name=>{const n=world.count[name]=(world.count[name]||0)+1,h=world.hold[name];if(h&&h.nth===n){h.arrived();await h.open;}};
const holdNth=(name,nth)=>{let release,arrived;const open=new Promise(r=>{release=r;}),there=new Promise(r=>{arrived=r;});world.hold[name]={nth,open,arrived};return {release,there};};
globalThis.fetch=async(url,o={})=>{
 const u=new URL(url),m=(o.method||'GET').toUpperCase(),p=u.pathname.replace('/rest/v1/','');
 await new Promise(r=>setImmediate(r));
 if(u.hostname==='api.stripe.com'){
  world.calls.push(m+' '+u.pathname);
  if(u.pathname.startsWith('/v1/payment_intents/'))return world.piStatus===200?json(world.pi):json({error:{message:'fixture'}},world.piStatus);
  if(m==='POST'&&u.pathname.endsWith('/expire')){const id=decodeURIComponent(u.pathname.split('/').at(-2));world.sessions.get(id).status='expired';return json(world.sessions.get(id));}
  if(m==='POST'){
   const key=o.headers['Idempotency-Key'],form=new URLSearchParams(String(o.body));
   world.creates.push({key,form});
   // As Stripe (docs.stripe.com/error-low-level, /api/idempotent_requests): a key still executing is refused with 409, and a key reused with other parameters is refused.
   if(world.inFlight.has(key)){world.refusals.push(409);world.on409?.();return json({error:{type:'idempotency_error',code:'idempotency_key_in_use'}},409);}
   if(world.params.has(key)&&world.params.get(key)!==String(form)){world.refusals.push(400);return json({error:{type:'idempotency_error'}},400);}
   world.params.set(key,String(form));world.inFlight.add(key);await held('create');world.inFlight.delete(key);
   if(!world.byKey.has(key)){const id='cs_live_new'+(world.byKey.size+1);world.byKey.set(key,id);
    const metadata={};for(const [k,x] of form){const found=k.match(/^metadata\[(.+)\]$/);if(found)metadata[found[1]]=x;}
    world.sessions.set(id,stripeSession(id,world.order.amount,{metadata}));}
   return json(world.sessions.get(world.byKey.get(key)));
  }
  if(world.sessionReadStatus!==200)return json({error:{message:'fixture'}},world.sessionReadStatus);
  return json(world.sessions.get(decodeURIComponent(u.pathname.split('/').pop())));
 }
 world.calls.push(m+' '+p);
 const args=o.body?JSON.parse(o.body):{},want=(u.searchParams.get('role')||u.searchParams.get('provider')||'').replace(/^eq\./,'');
 if(p==='spry_ai_model_roles')return json(roles[want]?[roles[want]]:[]);
 if(p==='spry_ai_provider_keys')return json(keys[want]?[keys[want]]:[]);
 if(p==='spry_ai_budget')return json([{daily_microusd:150000000,assessment_microusd:40000000}]);
 if(p==='spry_ai_operations')return json([{paused:false}]);
 if(p==='spry_commercial_settings')return json([{id:true,checkout_terms_required:true}]);
 if(p==='spry_agreement_templates')return json([agreement]);
 if(p==='spry_referral_codes')return json([REF]);
 if(p==='rpc/spry_public_rate'||p==='rpc/spry_accept_agreement')return json(true);
 if(p==='rpc/spry_capture')return json(contact.id);
 if(p==='spry_contacts')return json([contact]);
 if(p==='spry_orders'){
  if(m==='GET'&&world.ordersDown)return json({message:'fixture'},500);
  if(m==='PATCH'){const f=u.searchParams.get('stripe_session');
   if(f!==(world.order.stripe_session?'eq.'+world.order.stripe_session:'is.null'))return json([]);
   Object.assign(world.order,args);}
  return json([{...world.order}]);
 }
 if(p==='rpc/spry_bind_public_promo_code'){
  if(world.order.stripe_session)return json(false);
  Object.assign(world.order,{referral_code:args.p_code,amount:GIFT150_BLUEPRINT_AMOUNT_CENTS});return json(true);
 }
 if(p==='rpc/spry_reserve_checkout_rotation'){
  await held('reserve');
  if(world.order.stripe_session!==args.p_previous||world.order.status!=='pending'){world.refusals.push(400);return json({message:'order changed'},400);}
  if(!world.attempts.has(args.p_previous))world.attempts.set(args.p_previous,{attempt_id:randomUUID(),previous_session:args.p_previous,next_session:null});
  return json({...world.attempts.get(args.p_previous)});
 }
 if(p==='rpc/spry_bind_checkout_rotation'){
  const a=[...world.attempts.values()].find(x=>x.attempt_id===args.p_attempt);
  if(a.next_session===args.p_session&&world.order.stripe_session===args.p_session)return json(true);
  if(a.next_session||world.order.stripe_session!==a.previous_session)return json(false);
  a.next_session=world.order.stripe_session=args.p_session;return json(true);
 }
 if(p==='spry_payment_exceptions')return json(world.held&&u.searchParams.get('event_type')==='eq.checkout.rotation_paid_hold'?[{event_id:'evt_test_hold'}]:[]);
 return json([]);
};
console.error=()=>{};
const buy=async(extra={})=>{const b={bill_country:'US',id:'55555555-5555-4555-8555-555555555555',name:'TEST buyer',email:contact.email,company:'',consent:true,marketing:false,terms_accept:true,terms_id:agreement.id,checkout_recovery_token:token,...extra};
 const r=await onRequest({request:new Request(prod+'/api/funnel/direct-checkout',{method:'POST',headers:{Origin:prod,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.9'},body:JSON.stringify(b)}),env,params:{path:['direct-checkout']}});return {status:r.status,body:await r.json().catch(()=>({}))};};
const expired={status:'expired',url:null};
const canceled=(extra={})=>({id:'pi_old1',livemode:true,status:'canceled',amount_received:0,...extra});
const noNewLink=why=>{
 assert.equal(world.creates.length,0,why+': no new Stripe session');
 assert.ok(!world.calls.some(x=>/checkout_rotation/.test(x)),why+': nothing reserved or bound');
 assert.equal(world.order.stripe_session,OLD,why+': the order keeps its session');
};

try{
 // The same discount code again on a live link: the buyer goes back to their own pay page.
 for(const sent of [GIFT150_CODE,' gift150 ']){
  reset({code:GIFT150_CODE});const r=await buy({discount_code:sent});
  assert.equal(r.status,200,'same code '+JSON.stringify(sent)+': '+JSON.stringify(r.body));
  assert.equal(r.body.url,'https://checkout.stripe.com/c/pay/'+OLD);
  assert.equal(world.creates.length,0);assert.ok(!world.calls.some(x=>/bind_(public_promo|referral)/.test(x)),'nothing is bound again');
 }
 // A code that is no better than the price on the order keeps the buyer's page as it is (a $100 referral code on a GIFT150 order).
 {reset({code:GIFT150_CODE});const r=await buy({discount_code:REF.code});
  assert.equal(r.status,200,'weaker code: '+JSON.stringify(r.body));assert.equal(r.body.url,'https://checkout.stripe.com/c/pay/'+OLD);noNewLink('weaker code');}
 // A code added to an order with an open page: that page is closed first, then one page at the lower price.
 {reset();const r=await buy({discount_code:GIFT150_CODE});
  assert.equal(r.status,200,'code added late: '+JSON.stringify(r.body));assert.equal(world.sessions.get(OLD).status,'expired');
  assert.equal(world.creates.length,1);assert.equal(world.order.amount,GIFT150_BLUEPRINT_AMOUNT_CENTS);assert.equal(world.order.stripe_session,'cs_live_new1');}
 // Expired, nobody ever tried to pay: one new link, price and discount from the server's own row, not the request.
 reset({code:GIFT150_CODE,session:expired});let r=await buy({discount_code:GIFT150_CODE,amount:1,price:1,unit_amount:1,order_id:randomUUID()});
 assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.url,'https://checkout.stripe.com/c/pay/cs_live_new1');
 assert.equal(world.creates.length,1);assert.equal(world.order.stripe_session,'cs_live_new1');
 const {form,key}=world.creates[0];
 assert.equal(form.get('line_items[0][price_data][unit_amount]'),'150000');
 assert.equal(form.get('discounts[0][promotion_code]'),GIFT150_STRIPE_PROMO_LIVE);
 assert.equal(form.get('client_reference_id'),ORDER);
 assert.equal(key,world.attempts.get(OLD).attempt_id,'the reserved attempt is the Stripe idempotency key');
 // Declined card, then expired: Stripe has cancelled the payment, so a new link is safe.
 reset({session:{...expired,payment_intent:'pi_old1'},pi:canceled()});r=await buy();
 assert.equal(r.status,200,'cancelled intent: '+JSON.stringify(r.body));assert.equal(world.order.stripe_session,'cs_live_new1');
 assert.equal(world.creates[0].form.get('line_items[0][price_data][unit_amount]'),'150000');
 // Anything less certain: the old payment might still take money, so no new link.
 for(const [why,pi] of [
  ...['requires_payment_method','requires_confirmation','requires_action','requires_capture','processing','succeeded',undefined].map(status=>['intent '+status,canceled({status})]),
  ['money received',canceled({amount_received:150000})],['amount unknown',canceled({amount_received:undefined})],
  ['test-mode intent',canceled({livemode:false})],['another intent',canceled({id:'pi_other'})],['empty answer',null]]){
  reset({session:{...expired,payment_intent:'pi_old1'},pi});r=await buy();
  assert.equal(r.status,409,why+': '+JSON.stringify(r.body));noNewLink(why);
 }
 for(const payment_intent of [undefined,'','ch_1','pi_1/../x',{id:'pi_old1'}]){
  reset({session:{...expired,payment_intent},pi:canceled()});r=await buy();
  assert.equal(r.status,409,'intent id '+JSON.stringify(payment_intent)+': '+JSON.stringify(r.body));noNewLink('odd intent id');
  assert.ok(!world.calls.some(x=>x.includes('payment_intents')),'an odd id is never requested');
 }
 // Stripe not answering means try again: never a new session.
 for(const status of [401,403,429,500]){
  reset({session:{...expired,payment_intent:'pi_old1'},pi:canceled(),piStatus:status});r=await buy();
  assert.equal(r.status,503,'intent read '+status+': '+JSON.stringify(r.body));noNewLink('intent read '+status);
  reset({session:expired,sessionReadStatus:status});r=await buy();
  assert.equal(r.status,503,'session read '+status);noNewLink('session read '+status);
 }
 // Not expired, already paid, or the switch off: no rotation.
 for(const [why,setup] of [['paid session',{session:{status:'complete',payment_status:'paid'}}],['payment pending',{session:{status:'complete'}}],['paid order',{session:expired,order:{status:'paid'}}],['refunded order',{session:expired,order:{status:'refunded'}}]]){
  reset(setup);r=await buy();assert.equal(r.status,409,why+': '+JSON.stringify(r.body));noNewLink(why);
 }
 env.SPRY_CHECKOUT_ROTATION_ENABLED='false';
 reset({session:expired});r=await buy();assert.equal(r.status,409);noNewLink('switch off');
 env.SPRY_CHECKOUT_ROTATION_ENABLED='true';
 // Two taps at once. Which tap is slow is never left to timing: the fake holds one of them.
 const PAY='https://checkout.stripe.com/c/pay/cs_live_new1';
 const plain=(t,why)=>{assert.ok(t.status>=400,why+': '+JSON.stringify(t));assert.ok(!t.body.url,why+': no link');assert.doesNotMatch(t.body.error,/Provider request/,why);};
 const oneSession=(why,creates=1)=>{assert.equal(world.byKey.size,1,why+': one Stripe session');assert.equal(world.creates.length,creates,why+': '+creates+' create calls');};
 // The second tap reserves only after the first has bound: the database refuses it, and it gets the first tap's link.
 const late=async(between=()=>{},second={})=>{const gate=holdNth('reserve',2);const a=buy(),b=buy(second);const won=await Promise.race([a,b]);await gate.there;between();gate.release();
  const both=await Promise.all([a,b]);return {won,lost:both.find(t=>t!==won)};};
 reset({session:expired});let t=await late();
 assert.deepEqual([t.won.status,t.lost.status,t.won.body.url,t.lost.body.url],[200,200,PAY,PAY],JSON.stringify(t));
 assert.deepEqual(world.refusals,[400]);oneSession('late reserve');
 r=await buy();assert.equal(r.body.url,PAY);oneSession('a third press');
 // While it was losing, the order stopped being payable: no link, plain words, nothing new at Stripe.
 for(const [why,change] of [['paid',()=>{world.order.status='paid';}],['refunded',()=>{world.order.status='refunded';}],['canceled',()=>{world.order.status='canceled';}],
   ['held',()=>{world.held=true;}],['unreadable order',()=>{world.ordersDown=true;}]]){
  reset({session:expired});t=await late(change);plain(t.lost,why);oneSession(why);
  assert.match(t.lost.body.error,['paid','refunded','canceled'].includes(why)?/not open for a new checkout/:why==='held'?/reconciliation/:/try again/,why);
 }
 // Both reserve before either binds: Stripe refuses the second while the first still executes. The first is let go only once that refusal happened (or never: stuck).
 const inFlight=async({expiredFirst=true,stuck=false,second={}}={})=>{reset(expiredFirst?{session:expired}:{order:{stripe_session:null,created_at:new Date().toISOString()}});
  const gate=holdNth('create',1);const a=buy();await gate.there;if(!stuck)world.on409=gate.release;const b=buy(second);
  const lost=await b;gate.release();return {won:await a,lost};};
 for(const expiredFirst of [true,false]){
  const why='both at Stripe, '+(expiredFirst?'expired link':'first checkout');t=await inFlight({expiredFirst});
  assert.deepEqual([t.won.status,t.lost.status,t.won.body.url,t.lost.body.url],[200,200,PAY,PAY],why+': '+JSON.stringify(t));
  assert.deepEqual(world.refusals,[409],why);oneSession(why,2);
 }
 // The first tap is still not done after the wait: plain words, and the next press gets the one link.
 t=await inFlight({stuck:true});plain(t.lost,'slow winner');assert.match(t.lost.body.error,/try again/);assert.equal(t.won.status,200);
 r=await buy();assert.equal(r.body.url,PAY);oneSession('slow winner',2);
 // Two tabs with different "Buying for" choices share the key: no second session, and the page says why.
 const company={buying_for:'company',legal_name:'TEST Company LLC',authority:true};
 reset({session:expired});t=await late(()=>{},company);
 assert.equal(t.won.status,200);plain(t.lost,'other choice, late');assert.match(t.lost.body.error,/Buying for/);assert.equal(world.byKey.size,1);
 t=await inFlight({stuck:true,second:company});
 assert.equal(t.won.status,200);plain(t.lost,'other choice, both at Stripe');assert.equal(world.byKey.size,1);
 // Another tab or a phone has its own token: an email address alone never gets the link. Refused in these words, while the first tap
 // is at Stripe and after it, and Stripe hears from one of them only.
 const other={checkout_recovery_token:'b'.repeat(64)},NOT_THIS_TAB='This checkout cannot be resumed in this tab. Use the original tab or verify your email from the client sign-in page.';
 const refusedOther=(x,why)=>{assert.deepEqual([x.status,x.body.error,x.body.url],[409,NOT_THIS_TAB,undefined],why+': '+JSON.stringify(x));oneSession(why);};
 for(const first of [{session:expired},{order:{stripe_session:null,created_at:new Date().toISOString()}}]){
  reset(first);const gate=holdNth('create',1),a=buy();await gate.there;const during=await buy(other);gate.release();
  assert.equal((await a).body.url,PAY);refusedOther(during,'other tab, during');refusedOther(await buy(other),'other tab, after');
 }
}finally{globalThis.fetch=original;console.error=originalError;}
console.log('Checkout rotation: same code resumes, a code added late gets one page at its price, an expired link rotates only when it can take no money, outages never rotate, two taps in one tab make one session and both get its link, another tab is refused: PASS');
