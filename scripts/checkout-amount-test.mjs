// A buyer always pays the price their order shows, a stuck checkout recovers, and a refusal says something to act on.
// The real route handler (functions/api/funnel) on a live-mode env, with only the network faked. The database functions
// are faked here; supabase/checkout-amount-mismatch-smoke.sql calls the settle function on a real database.
import assert from 'node:assert/strict';
import {createHash,createHmac,randomUUID} from 'node:crypto';
import {onRequest,checkoutRecoveryHash} from '../functions/api/funnel/[[path]].js';
import {encryptProviderKey} from '../server/ai-providers.mjs';
import {hash} from '../server/commercial.mjs';
import {commercialContractLibrary} from '../server/contract-library.mjs';
import {GIFT150_CODE,CHARLESTON100_CODE} from '../server/referral-codes.mjs';

const prod='https://wekeepyouspry.com';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_AUTOMATION_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',SPRY_CHECKOUT_ROTATION_ENABLED:'true',SPRY_STRIPE_SECRET:'sk_live_fixture',SPRY_STRIPE_WEBHOOK_SECRET:'whsec_fixture',SPRY_SUPABASE_URL:'https://fixture.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fixture',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',SPRY_AUTOMATION_TOKEN:'a'.repeat(64),SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:'b'.repeat(64)};
const body=commercialContractLibrary.find(d=>d.kind==='assessment').body;
const agreement={id:'33333333-3333-4333-8333-333333333333',kind:'assessment',version:3,body,body_hash:await hash(body),counsel_reference:'test fixture reference'};
const contact={id:'44444444-4444-4444-8444-444444444444',email:'test-buyer@example.invalid',name:'TEST buyer',client_id:null};
const sealed=async key=>{const v=await encryptProviderKey(env,key);return {ciphertext:v.ciphertext,nonce:v.nonce,account_id:null};};
const geminiKey='AIza'+'g'.repeat(35);
const roles={blueprint_generation:{role:'blueprint_generation',provider:'anthropic',model:'claude-opus-5-5',enabled:true,input_rate:5,output_rate:20,version:1},independent_review:{role:'independent_review',provider:'gemini',model:'gemini-3.1-pro-preview',enabled:true,input_rate:4,output_rate:18,version:1}};
const keys={anthropic:await sealed('sk-ant-'+'f'.repeat(40)),gemini:await sealed(geminiKey)};
env.SPRY_GEMINI_PAID_KEY_SHA256=createHash('sha256').update(geminiKey).digest('hex');
const token='c'.repeat(64),recovery=await checkoutRecoveryHash(contact,token);

const OLD='cs_live_old1',ORDER='66666666-6666-4666-8666-666666666666';
const PRICE={[GIFT150_CODE]:135000,[CHARLESTON100_CODE]:140000};
// A referral code: $100 off, so weaker than GIFT150.
const REF={id:'99999999-9999-4999-8999-999999999999',code:'SPRY-ABC234',active:true,expires_at:'2099-01-01T00:00:00Z',redemptions_used:0,max_redemptions:5,source_email:'friend@example.com',discount_cents:10000};
const hoursAgo=h=>new Date(Date.now()-h*3600000).toISOString();
let world;
const stripeSession=(id,amount,extra={})=>({id,livemode:true,mode:'payment',client_reference_id:ORDER,metadata:{order_id:ORDER},currency:'usd',customer_email:contact.email,amount_total:amount,status:'open',payment_status:'unpaid',payment_intent:null,url:'https://checkout.stripe.com/c/pay/'+id,...extra});
// code: what the order holds. session: null for an order that has never had a Stripe session.
const reset=({code=null,session={},order={}}={})=>{
 const amount=PRICE[code]||150000;
 world={order:{id:ORDER,contact_id:contact.id,kind:'assessment',status:'pending',amount,referral_code:code,referral_code_id:null,blueprint_test_promotion_id:null,stripe_session:session===null?null:OLD,checkout_recovery_hash:recovery,created_at:new Date().toISOString(),...order},
  sessions:new Map(session===null?[]:[[OLD,stripeSession(OLD,amount,{metadata:{order_id:ORDER,...(code?{referral_code:code}:{})},...session})]]),
  byKey:new Map(),params:new Map(),inFlight:new Set(),hold:{},count:{},attempts:new Map(),creates:[],calls:[],exceptions:new Map(),applied:[],binds:[],fail:{},n:0};
};
const json=(v,status=200)=>Response.json(v,{status});
const original=fetch,originalError=console.error,originalWarn=console.warn;
const held=async name=>{const n=world.count[name]=(world.count[name]||0)+1,h=world.hold[name];if(h&&h.nth===n){h.arrived();await h.open;}};
const holdNth=(name,nth)=>{let release,arrived;const open=new Promise(r=>{release=r;}),there=new Promise(r=>{arrived=r;});world.hold[name]={nth,open,arrived};return {release,there};};
const matches=(row,params)=>[...params].every(([k,v])=>k==='select'||k==='limit'||k==='order'||(v==='is.null'?row[k]===null:v.startsWith('eq.')?String(row[k])===v.slice(3):v.startsWith('in.(')?v.slice(4,-1).split(',').includes(String(row[k])):v.startsWith('lt.')?Date.parse(row[k])<Date.parse(v.slice(3)):true));
const exception=(row)=>{if(world.exceptions.has(row.event_id))return false;world.exceptions.set(row.event_id,{state:'open',...row});return true;};
globalThis.fetch=async(url,o={})=>{
 const u=new URL(url),m=(o.method||'GET').toUpperCase(),p=u.pathname.replace('/rest/v1/','');
 await new Promise(r=>setImmediate(r));
 if(u.hostname==='api.stripe.com'){
  world.calls.push(m+' '+u.pathname);
  if(m==='POST'&&u.pathname.endsWith('/expire')){const s=world.sessions.get(decodeURIComponent(u.pathname.split('/').at(-2)));
   if(world.fail.expire)return json({error:{type:'api_error'}},500);
   // docs.stripe.com/api/checkout/sessions/expire: only an open session can be expired.
   if(s.status!=='open')return json({error:{type:'invalid_request_error'}},400);
   s.status='expired';s.url=null;return json(s);}
  if(m==='POST'){
   if(world.fail.create)return json({error:world.fail.create.error},world.fail.create.status);
   const key=o.headers['Idempotency-Key'],form=new URLSearchParams(String(o.body));
   world.creates.push({key,form});
   if(world.inFlight.has(key)){world.on409?.();return json({error:{type:'idempotency_error',code:'idempotency_key_in_use'}},409);}
   if(world.params.has(key)&&world.params.get(key)!==String(form))return json({error:{type:'idempotency_error'}},400);
   world.params.set(key,String(form));world.inFlight.add(key);await held('create');world.inFlight.delete(key);
   if(!world.byKey.has(key)){const id='cs_live_new'+(++world.n);world.byKey.set(key,id);
    const metadata={};for(const [k,x] of form){const found=k.match(/^metadata\[(.+)\]$/);if(found)metadata[found[1]]=x;}
    const amount=form.has('discounts[0][promotion_code]')?PRICE[metadata.referral_code]:Number(form.get('line_items[0][price_data][unit_amount]'));
    world.sessions.set(id,stripeSession(id,amount,{metadata}));}
   return json(world.sessions.get(world.byKey.get(key)));
  }
  if(u.pathname.startsWith('/v1/payment_intents/')){const id=u.pathname.split('/').pop();
   if(world.fail.intent)return json({error:{type:'api_error'}},500);
   return json({id,livemode:true,latest_charge:{id:'ch_test1',refunded:!!world.refunded?.has(id)}});}
  if(world.fail.read)return json({error:{type:'api_error'}},world.fail.read);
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
  if(m==='PATCH'){await held('bind');if(!matches(world.order,u.searchParams))return json([]);if(args.stripe_session)world.binds.push({page:world.sessions.get(args.stripe_session)?.amount_total,order:world.order.amount});Object.assign(world.order,args);return json([{...world.order}]);}
  return json([{...world.order}]);
 }
 if(p==='rpc/spry_bind_public_promo_code'){
  const x=world.order;if(x.status!=='pending'||x.stripe_session||x.referral_code_id)return json({message:'order cannot take a code'},400);
  x.referral_code=args.p_code;x.amount=PRICE[args.p_code];return json(true);
 }
 if(p==='rpc/spry_reserve_checkout_rotation'){
  if(world.order.stripe_session!==args.p_previous||world.order.status!=='pending')return json({message:'order changed'},400);
  const a=world.attempts.get(args.p_previous);
  if(!a)world.attempts.set(args.p_previous,{order_id:ORDER,attempt_id:randomUUID(),previous_session:args.p_previous,next_session:null,created_at:new Date().toISOString()});
  else if(a.next_session||Date.parse(a.created_at)<Date.now()-23*3600000)return json({message:'rotation needs reconciliation'},400);
  return json({...world.attempts.get(args.p_previous)});
 }
 if(p==='rpc/spry_bind_checkout_rotation'){
  await held('rotationBind');
  const a=[...world.attempts.values()].find(x=>x.attempt_id===args.p_attempt);
  if(!a)return json(false);
  if(a.next_session===args.p_session&&world.order.stripe_session===args.p_session)return json(true);
  if(a.next_session||world.order.stripe_session!==a.previous_session)return json(false);
  a.next_session=world.order.stripe_session=args.p_session;return json(true);
 }
 if(p==='spry_checkout_rotations'){
  const found=[...world.attempts.values()].filter(a=>matches(a,u.searchParams));
  if(m==='PATCH')found.forEach(a=>Object.assign(a,args));
  return json(found.map(a=>({...a})));
 }
 if(p==='spry_payment_exceptions'){
  if(m==='POST')return exception(args)?json([args]):json({code:'23505'},409);
  return json([...world.exceptions.values()].filter(x=>matches(x,u.searchParams)));
 }
 // As supabase/checkout-amount-mismatch.sql: record once, then make the order agree with a known price that was paid.
 if(p==='rpc/spry_settle_checkout_amount'){
  if(world.fail.settle)return json({message:'fixture'},500);
  const x=world.order;if(x.amount===args.p_amount)return json('matched');
  exception({event_id:'evt_'+args.p_session,order_id:ORDER,event_type:'checkout.amount_mismatch',note:`paid ${args.p_amount} cents; order showed ${x.amount} cents`});
  const known=args.p_amount===150000&&!args.p_code||PRICE[args.p_code]===args.p_amount;
  if(x.status!=='pending'||!known)return json('recorded');
  world.exceptions.get('evt_'+args.p_session).note+='; order went ahead at the amount paid';
  x.amount=args.p_amount;x.referral_code=args.p_code;x.stripe_session=args.p_session;return json('settled');
 }
 if(p==='rpc/spry_apply_p0_checkout_event'){
  const x=world.order,refuse=message=>json({code:'P0001',message},400);
  if(world.fail.apply)return json({code:world.fail.apply.code,message:'fixture'},world.fail.apply.status);
  if(args.p_amount!==x.amount)return refuse('Blueprint payment mismatch');
  if(args.p_email.toLowerCase()!==contact.email)return refuse('Blueprint purchaser mismatch');
  if(args.p_session!==x.stripe_session)return refuse('Blueprint checkout is not bound');
  x.status='paid';world.applied.push(args);
  // As the trigger in supabase/paid-order-refused.sql: a fulfilled order closes its own open refusal.
  for(const e of world.exceptions.values())if(e.event_type==='checkout.paid_refused'&&e.provider_object===args.p_session&&e.state==='open')Object.assign(e,{state:'reviewed',note:e.note+'; fulfilled later'});
  return json({state:'applied',workspace:'77777777-7777-4777-8777-777777777777'});
 }
 // As supabase/paid-order-refused.sql (its smoke runs the real functions).
 if(p==='rpc/spry_record_refused_payment'){
  if(world.fail.record)return json({message:'fixture'},500);
  if(world.order.stripe_session===args.p_session&&world.order.status==='paid')return json('fulfilled');
  const id='evt_'+args.p_session,had=world.exceptions.get(id);
  const row={event_type:'checkout.paid_refused',provider_object:args.p_session,payment_intent:args.p_intent,order_id:args.p_order,note:`paid ${args.p_amount} cents; order not fulfilled; reason: ${args.p_reason}`};
  if(!had)exception({event_id:id,...row});
  else if(had.event_type==='checkout.amount_mismatch'&&/order went ahead/.test(had.note))Object.assign(had,row);
  return json('recorded');
 }
 if(p==='rpc/spry_record_payment_exception'){
  exception({event_id:args.p_event,event_type:args.p_type,provider_object:args.p_object,payment_intent:args.p_intent,order_id:null,note:''});return json(null);
 }
 if(p==='rpc/spry_close_refunded_payment'){
  if(world.fail.close)return json({message:'fixture'},world.fail.close);
  for(const e of world.exceptions.values())if(e.payment_intent===args.p_intent&&e.state==='open'&&['checkout.amount_mismatch','checkout.paid_refused'].includes(e.event_type))e.state='reviewed';
  return json(null);
 }
 return json([]);
};
const call=async(path,payload,headers={})=>{const r=await onRequest({request:new Request(prod+'/api/funnel/'+path,{method:'POST',headers:{Origin:prod,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.9',...headers},body:payload}),env,params:{path:[path]}});return {status:r.status,body:await r.json().catch(()=>({}))};};
const buy=(extra={})=>call('direct-checkout',JSON.stringify({bill_country:'US',id:'55555555-5555-4555-8555-555555555555',name:'TEST buyer',email:contact.email,company:'',consent:true,marketing:false,terms_accept:true,terms_id:agreement.id,checkout_recovery_token:token,...extra}));
// Stripe's signed "paid" event for a session, with the session Stripe would return on a fresh read.
const signed=(event)=>{const raw=JSON.stringify({livemode:true,...event}),ts=String(Math.floor(Date.now()/1000));
 return call('webhook',raw,{'Stripe-Signature':`t=${ts},v1=${createHmac('sha256','whsec_fixture').update(ts+'.'+raw).digest('hex')}`});};
const pay=(id,event='evt_test1',email=contact.email)=>{const s=world.sessions.get(id);Object.assign(s,{status:'complete',payment_status:'paid',url:null,payment_intent:'pi_test1',customer_details:{email,address:{country:'US'}}});
 return signed({id:event,type:'checkout.session.completed',data:{object:s}});};
// Stripe sets refunded on the charge only when all of it went back.
const refund=(refunded=true)=>(refunded&&(world.refunded??=new Set()).add('pi_test1'),signed({id:'evt_refund1',type:'charge.refunded',data:{object:{id:'ch_test1',payment_intent:'pi_test1',refunded,metadata:{order_id:ORDER}}}}));
const OTHER='assistant@example.invalid';
const refusals=()=>[...world.exceptions.values()].filter(x=>x.event_type==='checkout.paid_refused');
const link=id=>'https://checkout.stripe.com/c/pay/'+id;
const openSessions=()=>[...world.sessions.values()].filter(s=>s.status==='open');
// The one rule: what is handed out is the bound session, at the order's price, and nothing else can still take money.
const onePage=(t,amount,why)=>{assert.equal(t.status,200,why+': '+JSON.stringify(t.body));
 assert.deepEqual(world.binds.filter(b=>b.page!==b.order),[],why+': a page at another price was bound to the order');
 const open=openSessions();assert.deepEqual(open.map(s=>s.amount_total),[amount],why+': open Stripe pages');
 assert.equal(world.order.amount,amount,why+': order price');assert.equal(world.order.stripe_session,open[0].id,why+': bound');assert.equal(t.body.url,link(open[0].id),why+': link handed out');};
const plain=(t,status,words,why)=>{assert.equal(t.status,status,why+': '+JSON.stringify(t.body));assert.ok(!t.body.url,why+': no link');assert.match(t.body.error,words,why);assert.doesNotMatch(t.body.error,/Provider request|Contact your concierge|reconcil/i,why);};
const EMAIL=/hello@wekeepyouspry\.com/;

const cases={
 'GIFT150 added while the first tap is at Stripe: one $1,350 page, both taps':async()=>{
  reset({session:null});const gate=holdNth('create',1),first=buy();await gate.there;
  const second=await buy({discount_code:GIFT150_CODE});gate.release();const one=await first;
  onePage(second,135000,'the tap with the code');onePage(one,135000,'the first tap');
 },
 'the first link is bound between the code being saved and the second session being bound':async()=>{
  reset({session:null});const b=holdNth('bind',1),first=buy();await b.there;
  const c=holdNth('create',2),second=buy({discount_code:GIFT150_CODE});await c.there;b.release();await first;c.release();
  onePage(await second,135000,'the tap with the code');onePage(await buy(),135000,'the next press');
 },
 'GIFT150 added after the $1,500 link: the old page is closed first':async()=>{
  reset();onePage(await buy({discount_code:GIFT150_CODE}),135000,'code on an open link');assert.equal(world.sessions.get(OLD).status,'expired');
  onePage(await buy({discount_code:GIFT150_CODE,amount:1,unit_amount:1}),135000,'same code again, a lying amount ignored');
 },
 'a smaller discount never replaces the price already on the page':async()=>{
  reset({code:GIFT150_CODE});onePage(await buy({discount_code:REF.code}),135000,'keeps the cheaper page');assert.equal(world.creates.length,0);
 },
 'the retired CHARLESTON100: told it has ended, and nothing is closed or reserved':async()=>{
  reset();plain(await buy({discount_code:' charleston100 '}),400,/CHARLESTON100 has ended\. Nothing was charged\. Remove the code/,'retired');
  assert.match((await buy({discount_code:CHARLESTON100_CODE})).body.error,EMAIL);
  assert.equal(world.sessions.get(OLD).status,'open','the $1,500 page stays payable');assert.equal(world.order.amount,150000);assert.equal(world.order.referral_code,null);assert.equal(world.order.stripe_session,OLD);
  assert.equal(world.creates.length,0);assert.ok(!world.calls.some(x=>/expire|bind_|rotation/.test(x)),'no close, no reservation');
  onePage(await buy(),150000,'without the code');
  reset({session:null});plain(await buy({discount_code:CHARLESTON100_CODE}),400,/has ended/,'retired on a new order');assert.equal(world.creates.length,0);assert.equal(world.order.referral_code,null);
 },
 'a payment that needs a person: the other open page is closed and no new one is handed out':async()=>{
  reset();world.sessions.set('cs_live_other',stripeSession('cs_live_other',123400,{metadata:{order_id:ORDER}}));
  assert.equal((await pay('cs_live_other')).status,200);
  assert.equal(world.sessions.get(OLD).status,'expired','the other page can take no money');
  plain(await buy(),409,/do not pay again/i,'press after paying');assert.match((await buy()).body.error,EMAIL);assert.deepEqual(openSessions(),[],'no open page');
  [...world.exceptions.values()].forEach(x=>{x.state='reviewed';});onePage(await buy(),150000,'once a person has dealt with it');
 },
 'a page made for a changed order that cannot be closed is logged':async()=>{
  reset({session:null});const gate=holdNth('create',1),seen=[];console.error=(...a)=>seen.push(a.join(' '));
  const first=buy();await gate.there;Object.assign(world.order,{amount:135000,referral_code:GIFT150_CODE});world.fail.expire=true;gate.release();await first;
  assert.ok(seen.some(x=>x.startsWith('CHECKOUT_STALE_PAGE_OPEN '+ORDER)),seen.join('|'));
 },
 'a payment already made: a code opens no second page':async()=>{
  reset({session:{status:'complete',payment_status:'paid',url:null}});
  plain(await buy({discount_code:GIFT150_CODE}),409,/do not pay again/i,'paid');assert.equal(world.creates.length,0);assert.equal(world.order.stripe_session,OLD);
 },
 'the old page cannot be closed: no second page is opened':async()=>{
  reset();world.fail.expire=true;plain(await buy({discount_code:GIFT150_CODE}),503,EMAIL,'expire fails');
  assert.equal(world.creates.length,0);assert.equal(world.order.stripe_session,OLD);assert.equal(world.order.amount,150000);
 },
 'a bound page at the wrong price is replaced, never handed out':async()=>{
  reset({order:{amount:135000,referral_code:GIFT150_CODE}});world.sessions.get(OLD).amount_total=150000;delete world.sessions.get(OLD).metadata.referral_code;
  onePage(await buy(),135000,'$1,500 page on a $1,350 order');assert.equal(world.sessions.get(OLD).status,'expired');
 },
 'the order changes while an expired link is being replaced':async()=>{
  reset({session:{status:'expired',url:null}});const g=holdNth('rotationBind',1),first=buy();await g.there;
  Object.assign(world.order,{amount:135000,referral_code:GIFT150_CODE});g.release();onePage(await first,135000,'rotation');
 },
 'back a day later after an outage, no link yet: a link, not a dead end':async()=>{
  reset({session:null,order:{created_at:hoursAgo(30)}});onePage(await buy(),150000,'30 hours later');
 },
 'a replacement stuck 30 hours is taken over':async()=>{
  reset({session:{status:'expired',url:null}});world.attempts.set(OLD,{order_id:ORDER,attempt_id:randomUUID(),previous_session:OLD,next_session:null,created_at:hoursAgo(30)});
  onePage(await buy(),150000,'stuck rotation');assert.equal(world.exceptions.size,0);
 },
 'a replacement that cannot be taken over: plain words, founder told once':async()=>{
  reset({session:{status:'expired',url:null}});world.attempts.set(OLD,{order_id:ORDER,attempt_id:randomUUID(),previous_session:OLD,next_session:'cs_live_orphan',created_at:hoursAgo(30)});
  for(const press of ['first','second']){plain(await buy(),409,EMAIL,press);}
  plain(await buy(),409,/Nothing was charged/,'third');assert.equal(world.creates.length,0);
  assert.deepEqual([...world.exceptions.values()].map(x=>x.event_type),['checkout.stuck']);
 },
 'Stripe busy or down: plain words, nothing raw':async()=>{
  for(const [status,error] of [[429,{type:'rate_limit_error'}],[500,{type:'api_error'}],[503,{type:'api_error'}],[400,{type:'invalid_request_error',param:'line_items[0]'}],[401,{type:'invalid_request_error'}]]){
   reset({session:null});world.fail.create={status,error};const t=await buy();plain(t,503,EMAIL,'create '+status);assert.match(t.body.error,/try again/);
   if(status===429||status>=500)assert.match(t.body.error,/payment system is busy\. Nothing was charged/,'create '+status);
  }
  reset();world.fail.read=429;plain(await buy(),503,EMAIL,'read 429');assert.equal(world.creates.length,0);
 },
 'a promo Stripe refuses is named, not called a second tap':async()=>{
  reset({session:null});world.fail.create={status:400,error:{type:'invalid_request_error',code:'coupon_expired',param:'discounts[0][promotion_code]'}};
  plain(await buy({discount_code:GIFT150_CODE}),409,/code/i,'bad promo');assert.doesNotMatch((await buy({discount_code:GIFT150_CODE})).body.error,/Buying for|tab/);
 },
 'another tab or phone: the refusal carries the sign-in link, never the checkout':async()=>{
  reset();const t=await buy({checkout_recovery_token:'b'.repeat(64)});assert.equal(t.status,409);assert.ok(!t.body.url);assert.equal(t.body.signin,'/client');assert.equal(world.creates.length,0);
 },
 'paid $1,500 on a $1,350 order: fulfilled, recorded once, replay included':async()=>{
  reset({code:GIFT150_CODE});Object.assign(world.sessions.get(OLD),{amount_total:150000,metadata:{order_id:ORDER}});
  for(const t of [await pay(OLD),await pay(OLD)])assert.equal(t.status,200,JSON.stringify(t));
  assert.equal(world.order.status,'paid');assert.equal(world.order.amount,150000);assert.equal(world.exceptions.size,1);assert.match([...world.exceptions.values()][0].note,/150000.*135000/);
 },
 'paid $1,350 on a $1,500 order: fulfilled':async()=>{
  reset();Object.assign(world.sessions.get(OLD),{amount_total:135000,metadata:{order_id:ORDER,referral_code:GIFT150_CODE}});
  assert.equal((await pay(OLD)).status,200);assert.equal(world.order.status,'paid');assert.equal(world.order.amount,135000);assert.equal(world.exceptions.size,1);
 },
 'paid an amount we never offer: recorded once, not dropped, not fulfilled by itself':async()=>{
  reset();world.sessions.get(OLD).amount_total=99900;
  for(const t of [await pay(OLD),await pay(OLD)])assert.equal(t.status,200,JSON.stringify(t));
  assert.equal(world.order.status,'pending');assert.equal(world.exceptions.size,1);assert.equal(world.applied.length,0);
 },
 'the mismatch cannot be written down: Stripe is told to send it again':async()=>{
  reset({code:GIFT150_CODE});Object.assign(world.sessions.get(OLD),{amount_total:150000,metadata:{order_id:ORDER}});world.fail.settle=true;
  assert.ok((await pay(OLD)).status>=400);assert.equal(world.order.status,'pending');assert.equal(world.applied.length,0);
 },
 'paid from another email: refused, recorded once for both deliveries, order not fulfilled':async()=>{
  reset();const first=await pay(OLD,'evt_test1',OTHER),again=await pay(OLD,'evt_test2',OTHER);
  assert.ok(first.status>=400&&again.status>=400,'Stripe keeps retrying a refusal');
  assert.equal(refusals().length,1);assert.equal(refusals()[0].order_id,ORDER);assert.match(refusals()[0].note,/150000 cents.*Blueprint purchaser mismatch/);
  assert.doesNotMatch(JSON.stringify([...world.exceptions.values()]),/@/,'no email address in the record');
  assert.equal(world.order.status,'pending');assert.equal(world.applied.length,0);
 },
 'a lock or an outage is retried and records nothing; the retry then fulfils':async()=>{
  for(const down of [{code:'55P03',status:500},{code:'40001',status:500},{code:'08006',status:503}]){
   reset();world.fail.apply=down;assert.ok((await pay(OLD)).status>=400,down.code);assert.equal(world.exceptions.size,0,down.code+' left a false alert');
   world.fail.apply=null;assert.equal((await pay(OLD)).status,200);assert.equal(world.order.status,'paid');assert.equal(world.exceptions.size,0);
  }
 },
 'a refusal from a database rule (409) is recorded too':async()=>{
  reset();world.fail.apply={code:'23505',status:409};assert.ok((await pay(OLD)).status>=400);
  assert.equal(refusals().length,1);assert.match(refusals()[0].note,/database error 23505/);
 },
 'the refusal cannot be written down: Stripe is still told to send it again':async()=>{
  reset();world.fail.record=true;const seen=[];console.error=(...a)=>seen.push(a.join(' '));
  assert.ok((await pay(OLD,'evt_test1',OTHER)).status>=400);assert.equal(world.order.status,'pending');
  assert.ok(seen.some(x=>x.startsWith('WKYS_PAID_REFUSAL_UNRECORDED')),seen.join('|'));assert.doesNotMatch(seen.join('|'),/@/,'no email address in the log');
 },
 'refused, then fulfilled by a later delivery: the record closes itself':async()=>{
  reset();assert.ok((await pay(OLD,'evt_test1',OTHER)).status>=400);assert.equal((await pay(OLD)).status,200);
  assert.equal(world.order.status,'paid');assert.equal(refusals()[0].state,'reviewed');assert.match(refusals()[0].note,/fulfilled later/);
 },
 'a refused payment holds the checkout; a full refund ends the hold, a part refund does not':async()=>{
  reset();await pay(OLD,'evt_test1',OTHER);
  plain(await buy(),409,/do not pay again/i,'press after a refused payment');assert.deepEqual(openSessions(),[],'no open page');
  assert.equal((await refund(false)).status,200);plain(await buy(),409,/do not pay again/i,'after a part refund');
  assert.equal((await refund()).status,200);onePage(await buy(),150000,'after the full refund');
 },
 'the money came in on a page that is not the order\'s own: the open page is held and closed, not handed out':async()=>{
  reset();world.sessions.set('cs_live_side1',stripeSession('cs_live_side1',150000));
  assert.ok((await pay('cs_live_side1')).status>=400);assert.match(refusals()[0].note,/Blueprint checkout is not bound/);
  plain(await buy(),409,/do not pay again/i,'press with the money already taken');assert.deepEqual(openSessions(),[],'the order page is closed');
 },
 'the page the buyer paid on was their own: after a full refund the same tap key replays it, and a fresh page is made':async()=>{
  reset({session:null});onePage(await buy(),150000,'first page');const paid=world.order.stripe_session;
  assert.ok((await pay(paid,'evt_test1',OTHER)).status>=400);assert.equal(world.order.status,'pending');
  assert.equal((await refund()).status,200);onePage(await buy(),150000,'after the full refund');
  assert.notEqual(world.order.stripe_session,paid,'not the paid page again');assert.match(world.creates.at(-1).key,/:after:/);
 },
 'paid and only marked reviewed, or the refund cannot be read: still told not to pay again':async()=>{
  reset();await pay(OLD,'evt_test1',OTHER);const made=world.creates.length;
  refusals()[0].state='reviewed';plain(await buy(),409,/do not pay again/i,'marked reviewed, money kept');
  await refund();world.fail.intent=true;plain(await buy(),409,/do not pay again/i,'refund unreadable');
  assert.equal(world.creates.length,made,'no page made');assert.equal(world.order.stripe_session,OLD);
 },
 'the refund cannot close the hold: Stripe sends it again, a database without the function yet does not':async()=>{
  reset();await pay(OLD,'evt_test1',OTHER);world.fail.close=500;assert.ok((await refund()).status>=400);assert.equal(refusals()[0].state,'open');
  world.fail.close=404;assert.equal((await refund()).status,200);
 },
 'the price was settled and the order then refused: one record, and it says refused':async()=>{
  reset({code:GIFT150_CODE});Object.assign(world.sessions.get(OLD),{amount_total:150000,metadata:{order_id:ORDER}});
  assert.ok((await pay(OLD,'evt_test1',OTHER)).status>=400);assert.equal(world.exceptions.size,1);
  assert.equal([...world.exceptions.values()][0].event_type,'checkout.paid_refused');
 },
 'a payment at the right price never touches the settle function':async()=>{
  reset();assert.equal((await pay(OLD)).status,200);assert.equal(world.order.status,'paid');assert.ok(!world.calls.some(x=>/settle/.test(x)));assert.equal(world.exceptions.size,0);
 }
};
let failed=0;
try{
 console.error=console.warn=()=>{};
 for(const [name,run] of Object.entries(cases)){
  let timer;
  try{await Promise.race([run(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('the case never finished (a held call was not reached)')),5000);})]);}
  catch(e){failed++;originalError('FAIL '+name+'\n  '+e.message.split('\n').slice(0,6).join('\n  ').slice(0,600));}
  finally{clearTimeout(timer);}
 }
}finally{globalThis.fetch=original;console.error=originalError;console.warn=originalWarn;}
if(failed){console.error(`Checkout amount: ${failed} of ${Object.keys(cases).length} FAILED`);process.exit(1);}
console.log(`Checkout amount: ${Object.keys(cases).length} cases, the price paid is the price shown, a stuck checkout recovers, refusals are plain words: PASS`);
