// GET /api/health/checkout (server/checkout-health.mjs) and the post-deploy check (scripts/checkout-live-check.mjs):
// OK only when every product on sale and every promotion code can open a live Stripe checkout; a missing key, switch or
// Stripe promotion is BROKEN; Stripe unreadable is UNKNOWN, never OK; the answer never carries a secret.
import assert from 'node:assert/strict';
import {checkoutHealth,judgePromo} from '../server/checkout-health.mjs';
import {healthRoute} from '../server/health.mjs';
import {main as liveCheck} from './checkout-live-check.mjs';
import {CHARLESTON100_STRIPE_PROMO_LIVE,GIFT150_STRIPE_PROMO_LIVE} from '../server/referral-codes.mjs';

const SECRET='rk_live_SECRETSECRETSECRET';
const ENV=Object.freeze({SPRY_FUNNEL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',SPRY_AUTOMATION_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_STRIPE_SECRET:SECRET,SPRY_STRIPE_WEBHOOK_SECRET:'whsec_x'});
const NOW=new Date('2026-12-18T20:00:00Z');
const promo=(over={})=>({object:'promotion_code',active:true,livemode:true,expires_at:null,max_redemptions:null,times_redeemed:0,customer:null,restrictions:{first_time_transaction:false},promotion:{type:'coupon',coupon:{valid:true,livemode:true,amount_off:10000,currency:'usd',percent_off:null}},...over});
const gift=(over={})=>promo({expires_at:null,promotion:{type:'coupon',coupon:{valid:true,livemode:true,amount_off:null,currency:null,percent_off:10}},...over});
// The same GIFT150 code as a flat $150 coupon, for the states that do not depend on the coupon's shape.
const flat=(over={},coupon={})=>promo({promotion:{type:'coupon',coupon:{valid:true,livemode:true,amount_off:15000,currency:'usd',percent_off:null,...coupon}},...over});
// A fake Stripe: answers by promotion id, records what was asked.
function stripe(answers){const seen=[];const fetcher=async(url,init)=>{seen.push({url,auth:init?.headers?.Authorization,method:init?.method||'GET'});
  const id=decodeURIComponent(new URL(url).pathname.split('/').pop());const a=answers[id];if(a instanceof Error)throw a;
  return new Response(typeof a?.body==='string'?a.body:JSON.stringify(a?.body??{}),{status:a?.status??200});};return {fetcher,seen};}
const good=()=>stripe({[CHARLESTON100_STRIPE_PROMO_LIVE]:{body:promo()},[GIFT150_STRIPE_PROMO_LIVE]:{body:gift()}});
const OPEN=async()=>({ready:true,gate:null});
const run=(env,s,now=NOW,writerGate=OPEN)=>checkoutHealth(env,{fetcher:s.fetcher,now,writerGate});

// 1. Everything configured and every promotion resolves: 200 OK, 4 checked (2 products + 2 promotions), read-only, no secret out.
{const s=good();const r=await run(ENV,s);
 assert.equal(r.status,200);assert.equal(r.body.status,'OK');assert.equal(r.body.checked,3);assert.deepEqual(r.body.broken,[]);
 assert.ok(s.seen.length===1&&s.seen.every(x=>x.method==='GET'&&x.auth==='Bearer '+SECRET&&x.url.startsWith('https://api.stripe.com/v1/promotion_codes/promo_')),'one GET read of a promotion code only');
 assert.doesNotMatch(JSON.stringify(r.body),/SECRET|rk_live|whsec|sk_|promo_1/,'no secret or Stripe id in the answer');}
// 2. The Stripe key lost (a deploy wiped it): both products and the promotion BROKEN, Stripe never called.
{const s=good();const {SPRY_STRIPE_SECRET,...env}=ENV;const r=await run(env,s);
 assert.equal(r.status,503);assert.equal(r.body.status,'BROKEN');assert.deepEqual(r.body.broken,['blueprint','implementation','promo-gift150']);
 assert.equal(r.body.reasons.blueprint,'STRIPE_KEY_NOT_LIVE');assert.equal(s.seen.length,0);}
// 2b. A TEST key in production is not live: BROKEN, not OK.
{const r=await run({...ENV,SPRY_STRIPE_SECRET:'sk_test_abc'},good());assert.equal(r.body.status,'BROKEN');assert.equal(r.body.reasons.blueprint,'STRIPE_KEY_NOT_LIVE');}
// 3. The checkout switch is MISSING (wiped), or any other switch the route needs: BROKEN with CHECKOUT_NOT_READY.
for(const k of ['SPRY_CHECKOUT_ENABLED','SPRY_FUNNEL_ENABLED','SPRY_AUTOMATION_ENABLED','SPRY_COMMERCIAL_ENABLED','SPRY_STRIPE_WEBHOOK_SECRET']){
 const env={...ENV};delete env[k];const r=await run(env,good());assert.equal(r.body.status,'BROKEN',k);assert.ok(r.body.broken.includes('blueprint'),k);
 if(k!=='SPRY_CHECKOUT_ENABLED')assert.equal(r.body.reasons.blueprint,'CHECKOUT_NOT_READY',k);}
// 3b. A deliberate rollback (SPRY_CHECKOUT_ENABLED=false) is OK and says closed: nothing on sale, no Stripe read.
{const s=good();const r=await run({...ENV,SPRY_CHECKOUT_ENABLED:'false'},s);assert.equal(r.status,200);assert.equal(r.body.closed,true);assert.equal(r.body.checked,0);assert.equal(s.seen.length,0);}
// 4. A promotion code that is gone, inactive, in the wrong mode or the wrong amount: that promotion is BROKEN, the products are not.
const cases={
 gone:[{status:404,body:{error:{code:'resource_missing'}}},'PROMO_NOT_FOUND'],
 inactive:[{body:flat({active:false})},'PROMO_INACTIVE'],
 couponInvalid:[{body:flat({},{valid:false})},'PROMO_INACTIVE'],
 testMode:[{body:flat({livemode:false})},'PROMO_WRONG_MODE'],
 amount:[{body:flat({},{amount_off:5000})},'PROMO_WRONG_AMOUNT'],
 expired:[{body:flat({expires_at:1766000000})},'PROMO_EXPIRED'],
 usedUp:[{body:flat({max_redemptions:3,times_redeemed:3})},'PROMO_USED_UP'],
 keyRefused:[{status:401,body:{error:{type:'authentication_error'}}},'STRIPE_KEY_REFUSED'],
};
// The flat coupon itself is good, so each case above breaks exactly one thing.
assert.equal(judgePromo(flat(),{live:true,off:15000,now:NOW}).state,'ok');
for(const [name,[ans,reason]] of Object.entries(cases)){
 const s=stripe({[GIFT150_STRIPE_PROMO_LIVE]:ans});const r=await run(ENV,s);
 assert.equal(r.status,503,name);assert.equal(r.body.status,'BROKEN',name);assert.deepEqual(r.body.broken,['promo-gift150'],name);assert.equal(r.body.reasons['promo-gift150'],reason,name);}
// 4a. CHARLESTON100 is retired (28 Dec 2026): it is never read, so Stripe switching it off cannot make checkout BROKEN.
{const s=stripe({[CHARLESTON100_STRIPE_PROMO_LIVE]:{body:promo({active:false})},[GIFT150_STRIPE_PROMO_LIVE]:{body:gift()}});const r=await run(ENV,s);
 assert.equal(r.body.status,'OK');assert.ok(!s.seen.some(x=>x.url.includes(CHARLESTON100_STRIPE_PROMO_LIVE)),'the retired code is not read');assert.ok(!JSON.stringify(r.body).includes('charleston'));}
// 4b. GIFT150's amount is a percent at Stripe (10% of $1,500 = $150): right amount passes, 20% is wrong.
{const r=await run(ENV,stripe({[GIFT150_STRIPE_PROMO_LIVE]:{body:gift({promotion:{type:'coupon',coupon:{valid:true,livemode:true,percent_off:20}}})}}));
 assert.deepEqual(r.body.broken,['promo-gift150']);assert.equal(r.body.reasons['promo-gift150'],'PROMO_WRONG_AMOUNT');}
// 4c. GIFT150 runs permanently (her ask 20 Dec 2026), so in 2027 and later it is still offered and still read.
{const s=good();const r=await run(ENV,s,new Date('2027-01-02T00:00:00Z'));
 assert.equal(r.body.status,'OK');assert.equal(r.body.checked,3);assert.equal(s.seen.length,1);}
// 5. Stripe cannot be read (offline, 500, 429, a key not allowed to read, not JSON): UNKNOWN 503, never OK.
for(const [name,a,reason] of [['offline',new TypeError('offline'),'STRIPE_UNREACHABLE'],['500',{status:500},'STRIPE_HTTP_5XX'],['429',{status:429},'STRIPE_HTTP_429'],['403',{status:403},'STRIPE_READ_NOT_PERMITTED'],['html',{body:'<html>'},'STRIPE_NOT_JSON']]){
 const r=await run(ENV,stripe({[GIFT150_STRIPE_PROMO_LIVE]:a}));
 assert.equal(r.status,503,name);assert.equal(r.body.status,'UNKNOWN',name);assert.deepEqual(r.body.unknown,['promo-gift150'],name);assert.equal(r.body.reasons['promo-gift150'],reason,name);}
// 5b. A broken product beats an unknown read in the headline (BROKEN is the stronger statement).
{const env={...ENV};delete env.SPRY_AUTOMATION_ENABLED;const r=await run(env,stripe({[GIFT150_STRIPE_PROMO_LIVE]:{status:500}}));assert.equal(r.body.status,'BROKEN');assert.deepEqual(r.body.unknown,['promo-gift150']);}
// 5c. A restriction to one customer or first-time buyers would reject real buyers: BROKEN.
assert.equal(judgePromo(promo({customer:'cus_1'}),{live:true,off:10000,now:NOW}).reason,'PROMO_RESTRICTED');
assert.equal(judgePromo(null,{live:true,off:10000,now:NOW}).state,'broken');

// 6. The real route: GET only, answers JSON no-store, 503 for BROKEN, stores an answer by deploy state (a changed deploy is not served the old OK), never stores UNKNOWN.
{const store=new Map();const cache={match:async r=>store.get(r.url)?.clone(),put:async(r,res)=>{store.set(r.url,res);}};
 let calls=0;const checkout=async(env)=>{calls++;return checkoutHealth(env,{fetcher:good().fetcher,now:NOW,writerGate:OPEN});};
 const ask=(env,method='GET')=>healthRoute(new Request('https://wekeepyouspry.com/api/health/checkout',{method}),env,'checkout',{cache,checkout});
 assert.equal((await ask(ENV,'POST')).status,405);
 let res=await ask(ENV);assert.equal(res.status,200);assert.match(res.headers.get('cache-control'),/no-store/);assert.equal((await res.json()).status,'OK');
 await ask(ENV);assert.equal(calls,1,'the second ask inside a minute is served from the stored answer, not Stripe');
 const {SPRY_STRIPE_SECRET,...wiped}=ENV;res=await ask(wiped);assert.equal(res.status,503);assert.equal((await res.json()).status,'BROKEN');
 assert.equal(calls,2,'a deploy that lost the key is judged fresh, never from the old OK');
 let unknownCalls=0;const flaky=async()=>{unknownCalls++;return {status:503,body:{status:'UNKNOWN',checked:0,broken:[],unknown:['x'],reasons:{},closed:false,checked_at:'x'}};};
 const ask2=()=>healthRoute(new Request('https://wekeepyouspry.com/api/health/checkout'),ENV,'checkout',{cache:{match:async()=>undefined,put:async()=>{puts++;}},checkout:flaky});
 let puts=0;assert.equal((await ask2()).status,503);assert.equal(puts,0,'UNKNOWN is never stored');
 const thrown=await healthRoute(new Request('https://wekeepyouspry.com/api/health/checkout'),ENV,'checkout',{cache:null,checkout:async()=>{throw Error('boom SECRET');}});
 assert.equal(thrown.status,503);const tb=await thrown.json();assert.equal(tb.status,'UNKNOWN');assert.doesNotMatch(JSON.stringify(tb),/boom|SECRET/);
 assert.equal((await healthRoute(new Request('https://wekeepyouspry.com/api/health/nope'),ENV,'nope',{cache})).status,404);}

// 7. The post-deploy check: exit 0 only on a 200 OK; BROKEN -> [CHECKOUT_NOT_CONFIGURED] naming the ids; everything else -> [CHECKOUT_UNKNOWN].
{const out=[];const log=m=>out.push(m);const wait=async()=>{};
 const go=async(f,origin='https://wekeepyouspry.com')=>liveCheck([origin],{fetcher:f,log,wait});
 const json=(b,status=200)=>async()=>new Response(JSON.stringify(b),{status});
 assert.equal(await go(json({status:'OK',checked:4,broken:[]})),0);assert.match(out.at(-1),/CHECKOUT_LIVE OK 4 checked/);
 assert.equal(await go(json({status:'OK',checked:0,broken:[],closed:true})),0);assert.match(out.at(-1),/on purpose/);
 assert.equal(await go(json({status:'BROKEN',checked:4,broken:['blueprint','promo-gift150'],reasons:{blueprint:'STRIPE_KEY_NOT_LIVE','promo-gift150':'x\nSECRET'}},503)),2);
 assert.match(out.at(-1),/NAMED STOP \[CHECKOUT_NOT_CONFIGURED\].*blueprint STRIPE_KEY_NOT_LIVE, promo-gift150/);assert.doesNotMatch(out.at(-1),/SECRET/);
 assert.equal(await go(json({status:'OK',checked:4,broken:[]},503)),2,'OK in the body is not enough without HTTP 200');
 assert.equal(await go(json({status:'OK',broken:['blueprint'],checked:4})),2,'OK with a broken id is refused');
 assert.equal(await go(json({status:'OK'})),2,'an OK with no checked count proves nothing');
 assert.equal(await go(json({status:'UNKNOWN'},503)),2);assert.match(out.at(-1),/\[CHECKOUT_UNKNOWN\].*CHECKOUT_STRIPE_NOT_READ/);
 assert.equal(await go(async()=>new Response('Not found',{status:404})),2);assert.match(out.at(-1),/CHECKOUT_CHECK_HTTP_404/);
 assert.equal(await go(async()=>new Response('<html>',{status:200})),2);assert.match(out.at(-1),/CHECKOUT_CHECK_NOT_JSON/);
 assert.equal(await go(async()=>{throw new TypeError('offline');}),2);assert.match(out.at(-1),/CHECKOUT_CHECK_UNREACHABLE/);
 assert.equal(await go(json({status:'OK',checked:4,broken:[]}),'http://evil.example'),2,'only the WKYS origins');
 let n=0;assert.equal(await go(async()=>++n<3?new Response('x',{status:404}):Response.json({status:'OK',checked:4,broken:[]})),0);assert.equal(n,3,'a fresh deploy that answers 404 twice is read again');
 let b=0;assert.equal(await go(async()=>{b++;return Response.json({status:'BROKEN',broken:['blueprint'],reasons:{}},{status:503});}),2);assert.equal(b,1,'BROKEN is judged at once, not retried');}

// The owner's pause (writer gate closed: a role off, or the AI budget at $0) is not on sale, never broken or checked;
// an unreadable gate is UNKNOWN (18 Dec 2026: the Blueprint is held closed until the paid tests pass).
{const r=await run(ENV,good(),NOW,async()=>({ready:false,gate:'BUDGET_ZERO'}));assert.equal(r.status,200);assert.equal(r.body.status,'OK');
 assert.deepEqual(r.body.not_on_sale,['blueprint']);assert.equal(r.body.reasons.blueprint,'BUDGET_ZERO');assert.equal(r.body.checked,2,'implementation and one promotion checked');
 const u=await run(ENV,good(),NOW,async()=>{throw new Error('db down');});assert.equal(u.body.status,'UNKNOWN');assert.deepEqual(u.body.unknown,['blueprint']);
 const n=await run(ENV,good(),NOW,null);assert.equal(n.body.status,'UNKNOWN','no gate reader is never OK');}
console.log('Checkout health PASS: key/switch/promotion loss is BROKEN, Stripe unreadable is UNKNOWN, rollback is OK-closed, no secret out, post-deploy check names CHECKOUT_NOT_CONFIGURED and CHECKOUT_UNKNOWN.');
