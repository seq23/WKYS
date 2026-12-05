// TEST100 on the disposable stack, against real Stripe TEST (never live; risk brain 10 Nov 2026: no 100%-off code in live Stripe).
// Each run makes its own 100%-off-once coupon at the start and its TEST100 promotion code (1 redemption, 1 hour from
// switch-on) at the start of its TEST100 phase only, completes the app's
// own $0 Checkout Session through Stripe's payment_pages confirm (the call the hosted page makes when nothing is owed),
// and retires both afterwards. Only objects this harness created (metadata wkys_acceptance=true) are ever changed.
const testKey=key=>{if(!/^(sk|rk)_test_[A-Za-z0-9_]+$/.test(key||''))throw Error('Stripe TEST key required');};
function client(key,fetcher){
 testKey(key);
 return async(path,body,method)=>{const r=await fetcher('https://api.stripe.com/v1'+path,{method:method||(body?'POST':'GET'),headers:{Authorization:'Bearer '+key,'Content-Type':'application/x-www-form-urlencoded'},body:body?new URLSearchParams(body):undefined,signal:AbortSignal.timeout(30000)});return {status:r.status,body:await r.json().catch(()=>null)};};
}
// Paid batch on 76d8e89 (5 Dec 2026): CI's harness retired every active harness TEST100 at its start, including the
// Mac run's code that was still in use, and the Mac run's TEST100 checkout was refused 409 "Discount is unavailable."
// A code must be unique among ACTIVE codes, so each run holds TEST100 active only for its TEST100 phase. A live holder
// is waited for, never retired; only a code held past HOLD_MAX_S (no phase lasts that long, so its run is dead) is
// retired as stale.
// Review note (5 Dec 2026): the code's 1-hour expiry was set when the run started, but the code is switched on much
// later, so a long run met an expired code. Stripe cannot change a promotion code's expires_at after creation, so the
// run makes only its coupon at the start, and the promotion code itself is created at switch-on, active, with its
// hour counted from then.
export const HOLD_MAX_S=15*60,TEST100_TTL_S=3600;
export async function createTest100({key,fetcher,runId}){
 const api=client(key,fetcher);
 const coupon=await api('/coupons',{percent_off:'100',duration:'once',name:'WKYS acceptance TEST100 (TEST)','metadata[wkys_acceptance]':'true','metadata[wkys_acceptance_run]':runId});
 if(coupon.status!==200||coupon.body?.livemode!==false)throw Error('Stripe TEST coupon refused: '+coupon.status);
 return {coupon:coupon.body.id,runId};
}
// Switches TEST100 on for this run: waits out a live holder, retires a stale one, then creates the run's own code
// (1 redemption, expiring TEST100_TTL_S after now). Returns {promo,expiresAt,waited}.
export async function activateTest100({coupon,runId},{key,fetcher,now=()=>Math.floor(Date.now()/1000),sleep=ms=>new Promise(r=>setTimeout(r,ms)),waitS=HOLD_MAX_S+60}){
 const api=client(key,fetcher),deadline=now()+waitS;let waited=false,refused='';
 if(!/^[A-Za-z0-9_-]+$/.test(coupon||'')||!runId)throw Error('TEST100 coupon and run id required');
 while(true){
  const open=await api('/promotion_codes?code=TEST100&active=true&limit=10');
  if(open.status!==200)throw Error('Stripe TEST promotion list refused: '+open.status);
  let live=0;
  for(const p of open.body.data){
   if(p.livemode!==false||p.metadata?.wkys_acceptance!=='true')throw Error('NAMED STOP TEST100_NOT_OURS: an active TEST100 not made by this harness exists ('+p.id+'); left untouched');
   const since=Number(p.metadata?.wkys_acceptance_held_at)||p.created;
   if(now()-since<HOLD_MAX_S){live++;continue;}
   const off=await api('/promotion_codes/'+p.id,{active:'false'});if(off.status!==200)throw Error('Stale TEST100 not retired: '+off.status);
  }
  if(!live){
   const at=now(),expiresAt=at+TEST100_TTL_S;
   const on=await api('/promotion_codes',{'promotion[type]':'coupon','promotion[coupon]':coupon,code:'TEST100',active:'true',max_redemptions:'1',expires_at:String(expiresAt),'metadata[wkys_acceptance]':'true','metadata[wkys_acceptance_run]':runId,'metadata[wkys_acceptance_held_at]':String(at)});
   if(on.status===200&&/^promo_[A-Za-z0-9]+$/.test(on.body?.id||'')&&on.body.active===true&&on.body.livemode===false)return {promo:on.body.id,expiresAt,waited};
   refused=on.status+' '+String(on.body?.error?.message||'').slice(0,120);
   // Another run switched TEST100 on between the list and this call: Stripe refuses a second active code; wait for it.
  }
  if(now()>=deadline)throw Error('NAMED STOP TEST100_BUSY: another acceptance run held TEST100 for '+waitS+' s'+(refused?' (last create refused: '+refused+')':''));
  waited=true;await sleep(10000);
 }
}
export async function payFreeSession(sessionId,{key,fetcher,email}){
 if(!/^cs_test_[A-Za-z0-9]+$/.test(sessionId||''))throw Error('cs_test session required');
 const api=client(key,fetcher);
 const page=await api('/payment_pages/'+sessionId);if(page.status!==200)throw Error('Stripe payment page read refused: '+page.status);
 const r=await api('/payment_pages/'+sessionId+'/confirm',{expected_amount:'0','customer_data[email]':email});
 if(r.status!==200||r.body?.status!=='complete')throw Error('Stripe $0 confirm gave no clear outcome: '+r.status+' '+String(r.body?.error?.code||r.body?.status||'').slice(0,40));
 return {status:r.body.status};
}
export async function promotionState(promo,{key,fetcher}){const r=await client(key,fetcher)('/promotion_codes/'+promo);if(r.status!==200)throw Error('Stripe promotion read refused: '+r.status);return {active:r.body.active,timesRedeemed:r.body.times_redeemed,livemode:r.body.livemode};}
export async function retireTest100({coupon,promo},{key,fetcher}){
 const api=client(key,fetcher),out={};
 if(promo){const p=await api('/promotion_codes/'+promo);if(p.body?.metadata?.wkys_acceptance==='true'){const r=await api('/promotion_codes/'+promo,{active:'false'});out.promoActive=r.body?.active;}}
 if(coupon){const c=await api('/coupons/'+coupon);if(c.body?.metadata?.wkys_acceptance==='true'){const r=await api('/coupons/'+coupon,null,'DELETE');out.couponDeleted=r.body?.deleted===true;}}
 return out;
}
