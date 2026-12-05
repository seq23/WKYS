// TEST100 is held only while a run uses it (paid batch on 76d8e89: CI retired the Mac run's live code and the Mac run's
// $0 checkout was refused 409). A fake Stripe that keeps TEST100 unique among ACTIVE codes, as Stripe does.
import assert from 'node:assert/strict';
import {activateTest100,createTest100,HOLD_MAX_S,TEST100_TTL_S} from './e2e/stripe-test100.mjs';
const key='sk_test_fake';
function fakeStripe(){
 let n=0;const promos=new Map();let clock=1_000_000;
 const json=(status,body)=>({status,json:async()=>body});
 const fetcher=async(url,{method,body})=>{
  const u=new URL(url),p=u.pathname.replace('/v1',''),f=Object.fromEntries(body??[]);
  if(p==='/coupons'&&method==='POST')return json(200,{id:'co_'+(++n),livemode:false});
  if(p==='/promotion_codes'&&method==='POST'){const active=f.active!=='false';if(active&&[...promos.values()].some(x=>x.active))return json(400,{error:{message:'code in use'}});const id='promo_'+(++n);promos.set(id,{id,code:f.code,active,livemode:false,created:clock,expires_at:f.expires_at===undefined?null:Number(f.expires_at),coupon:f['promotion[coupon]'],metadata:{wkys_acceptance:f['metadata[wkys_acceptance]'],wkys_acceptance_held_at:f['metadata[wkys_acceptance_held_at]']}});return json(200,promos.get(id));}
  if(p==='/promotion_codes'&&method==='GET')return json(200,{data:[...promos.values()].filter(x=>x.active)});
  const m=/^\/promotion_codes\/(promo_\d+)$/.exec(p);
  if(m&&method==='POST'){const x=promos.get(m[1]);if(f.active==='true'&&[...promos.values()].some(o=>o.active&&o.id!==x.id))return json(400,{error:{message:'code in use'}});if(f.active)x.active=f.active==='true';if(f['metadata[wkys_acceptance_held_at]'])x.metadata.wkys_acceptance_held_at=f['metadata[wkys_acceptance_held_at]'];return json(200,x);}
  throw Error('unexpected '+method+' '+p);
 };
 return {fetcher,promos,now:()=>clock,tick:s=>{clock+=s;}};
}
const on=async(run,opts)=>({...run,...await activateTest100(run,{key,fetcher:opts.fetcher,now:opts.now,sleep:opts.sleep??(async()=>{}),...(opts.waitS?{waitS:opts.waitS}:{})})});
// The run start makes only the coupon: no TEST100 code exists until its phase switches it on.
{const s=fakeStripe();const a=await createTest100({key,fetcher:s.fetcher,runId:'a'});
 assert.match(a.coupon,/^co_/);assert.equal(s.promos.size,0,'no TEST100 code before its phase');}
// Review note (5 Dec 2026): the hour counts from switch-on. A run that reaches its TEST100 phase 2 hours after it
// started still gets a code valid for a full hour from now, never one that expired an hour after the run began.
{const s=fakeStripe();const a=await createTest100({key,fetcher:s.fetcher,runId:'a'});s.tick(7200);
 const r=await on(a,s);const p=s.promos.get(r.promo);
 assert.equal(TEST100_TTL_S,3600);assert.equal(p.expires_at,s.now()+3600,'expiry is set at switch-on');assert.equal(r.expiresAt,p.expires_at);
 assert.equal(p.active,true);assert.equal(p.coupon,a.coupon);assert.equal(p.metadata.wkys_acceptance_held_at,String(s.now()));}
// Two runs: B must not touch A's live code; B waits until A retires, then holds TEST100 itself.
{const s=fakeStripe();
 const a=await on(await createTest100({key,fetcher:s.fetcher,runId:'a'}),s);const bRun=await createTest100({key,fetcher:s.fetcher,runId:'b'});
 assert.equal(s.promos.get(a.promo).active,true);
 let waits=0;const sleep=async()=>{waits++;s.tick(10);if(waits===3)s.promos.get(a.promo).active=false;};
 const b=await on(bRun,{...s,sleep});
 assert.equal(waits,3,'B must wait for the live holder, not retire it');assert.equal(b.waited,true);
 assert.equal(s.promos.get(b.promo).active,true);assert.equal(s.promos.get(a.promo).active,false);}
// A crashed run's code held past HOLD_MAX_S is stale: retired, and the new run goes ahead.
{const s=fakeStripe();
 const dead=await on(await createTest100({key,fetcher:s.fetcher,runId:'dead'}),s);
 s.tick(HOLD_MAX_S+1);const b=await on(await createTest100({key,fetcher:s.fetcher,runId:'b'}),{...s,sleep:async()=>{throw Error('must not wait for a stale code');}});
 assert.equal(s.promos.get(dead.promo).active,false);assert.equal(s.promos.get(b.promo).active,true);}
// A holder that never lets go ends in a named stop, never an endless wait or a stolen code.
{const s=fakeStripe();
 const a=await on(await createTest100({key,fetcher:s.fetcher,runId:'a'}),s);
 const b=await createTest100({key,fetcher:s.fetcher,runId:'b'});
 await assert.rejects(on(b,{...s,sleep:async()=>s.tick(10),waitS:60}),/NAMED STOP TEST100_BUSY/);
 assert.equal(s.promos.get(a.promo).active,true,'the live holder keeps its code');}
// A TEST100 not made by this harness is never touched.
{const s=fakeStripe();const a=await createTest100({key,fetcher:s.fetcher,runId:'a'});
 s.promos.set('promo_999',{id:'promo_999',code:'TEST100',active:true,livemode:false,created:0,metadata:{}});
 await assert.rejects(on(a,s),/TEST100_NOT_OURS/);
 assert.equal(s.promos.get('promo_999').active,true);}
// A failed Stripe read is a refusal, never a pass.
await assert.rejects(activateTest100({coupon:'co_1',runId:'r'},{key,fetcher:async()=>({status:503,json:async()=>null}),sleep:async()=>{}}),/list refused: 503/);
// The harness activates its own code at the start of the TEST100 phase, before the first discounted checkout.
{const {readFileSync}=await import('node:fs');const h=readFileSync(new URL('./p0-local-payment-acceptance.mjs',import.meta.url),'utf8');
 const phase=h.indexOf("phase='test100';"),on=h.indexOf('await activateTest100(test100,',phase),use=h.indexOf("discount_code:'test100'",phase);
 assert.ok(phase>0&&on>phase&&use>on,'the harness must activate TEST100 in its phase, before the discounted checkout');
 const bind=h.indexOf('env=createLocalAcceptanceEnvironment({...envArgs,testPromotion:on.promo})',on);
 assert.ok(bind>on&&bind<use,'the app must be re-bound to the code created at switch-on before the discounted checkout');
 assert.ok(!/createLocalAcceptanceEnvironment\(\{testPromotion/.test(h)&&!/envArgs=\{[^}]*testPromotion/.test(h),'TEST100 must stay off until its phase');}
console.log('TEST100 lock PASS');
