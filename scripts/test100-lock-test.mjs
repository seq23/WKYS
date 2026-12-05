// TEST100 is held only while a run uses it (paid batch on 76d8e89: CI retired the Mac run's live code and the Mac run's
// $0 checkout was refused 409). A fake Stripe that keeps TEST100 unique among ACTIVE codes, as Stripe does.
import assert from 'node:assert/strict';
import {activateTest100,createTest100,HOLD_MAX_S} from './e2e/stripe-test100.mjs';
const key='sk_test_fake';
function fakeStripe(){
 let n=0;const promos=new Map();let clock=1_000_000;
 const json=(status,body)=>({status,json:async()=>body});
 const fetcher=async(url,{method,body})=>{
  const u=new URL(url),p=u.pathname.replace('/v1',''),f=Object.fromEntries(body??[]);
  if(p==='/coupons'&&method==='POST')return json(200,{id:'co_'+(++n),livemode:false});
  if(p==='/promotion_codes'&&method==='POST'){const active=f.active!=='false';if(active&&[...promos.values()].some(x=>x.active))return json(400,{error:{message:'code in use'}});const id='promo_'+(++n);promos.set(id,{id,code:f.code,active,livemode:false,created:clock,metadata:{wkys_acceptance:f['metadata[wkys_acceptance]']}});return json(200,promos.get(id));}
  if(p==='/promotion_codes'&&method==='GET')return json(200,{data:[...promos.values()].filter(x=>x.active)});
  const m=/^\/promotion_codes\/(promo_\d+)$/.exec(p);
  if(m&&method==='POST'){const x=promos.get(m[1]);if(f.active==='true'&&[...promos.values()].some(o=>o.active&&o.id!==x.id))return json(400,{error:{message:'code in use'}});if(f.active)x.active=f.active==='true';if(f['metadata[wkys_acceptance_held_at]'])x.metadata.wkys_acceptance_held_at=f['metadata[wkys_acceptance_held_at]'];return json(200,x);}
  throw Error('unexpected '+method+' '+p);
 };
 return {fetcher,promos,now:()=>clock,tick:s=>{clock+=s;}};
}
// Two runs: B's code must not touch A's live code; B waits until A retires, then holds TEST100 itself.
{const s=fakeStripe();
 const a=await createTest100({key,fetcher:s.fetcher,runId:'a'}),b=await createTest100({key,fetcher:s.fetcher,runId:'b'});
 assert.equal(s.promos.get(a.promo).active,false,'a new TEST100 must start inactive');
 await activateTest100(a,{key,fetcher:s.fetcher,now:s.now,sleep:async()=>{}});
 assert.equal(s.promos.get(a.promo).active,true);
 let waits=0;const sleep=async()=>{waits++;s.tick(10);if(waits===3)s.promos.get(a.promo).active=false;};
 await activateTest100(b,{key,fetcher:s.fetcher,now:s.now,sleep});
 assert.equal(waits,3,'B must wait for the live holder, not retire it');
 assert.equal(s.promos.get(b.promo).active,true);}
// A crashed run's code held past HOLD_MAX_S is stale: retired, and the new run goes ahead.
{const s=fakeStripe();
 const dead=await createTest100({key,fetcher:s.fetcher,runId:'dead'});await activateTest100(dead,{key,fetcher:s.fetcher,now:s.now,sleep:async()=>{}});
 s.tick(HOLD_MAX_S+1);const b=await createTest100({key,fetcher:s.fetcher,runId:'b'});
 await activateTest100(b,{key,fetcher:s.fetcher,now:s.now,sleep:async()=>{throw Error('must not wait for a stale code');}});
 assert.equal(s.promos.get(dead.promo).active,false);assert.equal(s.promos.get(b.promo).active,true);}
// A holder that never lets go ends in a named stop, never an endless wait or a stolen code.
{const s=fakeStripe();
 const a=await createTest100({key,fetcher:s.fetcher,runId:'a'});await activateTest100(a,{key,fetcher:s.fetcher,now:s.now,sleep:async()=>{}});
 const b=await createTest100({key,fetcher:s.fetcher,runId:'b'});
 await assert.rejects(activateTest100(b,{key,fetcher:s.fetcher,now:s.now,sleep:async()=>s.tick(10),waitS:60}),/NAMED STOP TEST100_BUSY/);
 assert.equal(s.promos.get(a.promo).active,true,'the live holder keeps its code');}
// A TEST100 not made by this harness is never touched.
{const s=fakeStripe();const a=await createTest100({key,fetcher:s.fetcher,runId:'a'});
 s.promos.set('promo_999',{id:'promo_999',code:'TEST100',active:true,livemode:false,created:0,metadata:{}});
 await assert.rejects(activateTest100(a,{key,fetcher:s.fetcher,now:s.now,sleep:async()=>{}}),/TEST100_NOT_OURS/);
 assert.equal(s.promos.get('promo_999').active,true);}
// A failed Stripe read is a refusal, never a pass.
await assert.rejects(activateTest100({promo:'promo_1'},{key,fetcher:async()=>({status:503,json:async()=>null}),sleep:async()=>{}}),/list refused: 503/);
// The harness activates its own code at the start of the TEST100 phase, before the first discounted checkout.
{const {readFileSync}=await import('node:fs');const h=readFileSync(new URL('./p0-local-payment-acceptance.mjs',import.meta.url),'utf8');
 const phase=h.indexOf("phase='test100';"),on=h.indexOf('await activateTest100(test100,',phase),use=h.indexOf("discount_code:'test100'",phase);
 assert.ok(phase>0&&on>phase&&use>on,'the harness must activate TEST100 in its phase, before the discounted checkout');}
console.log('TEST100 lock PASS');
