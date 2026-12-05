// TEST100 on the disposable stack, against real Stripe TEST (never live; risk brain 10 Nov 2026: no 100%-off code in live Stripe).
// Each run makes its own 100%-off-once coupon and a TEST100 promotion code (1 redemption, 1 hour), completes the app's
// own $0 Checkout Session through Stripe's payment_pages confirm (the call the hosted page makes when nothing is owed),
// and retires both afterwards. Only objects this harness created (metadata wkys_acceptance=true) are ever changed.
const testKey=key=>{if(!/^(sk|rk)_test_[A-Za-z0-9_]+$/.test(key||''))throw Error('Stripe TEST key required');};
function client(key,fetcher){
 testKey(key);
 return async(path,body,method)=>{const r=await fetcher('https://api.stripe.com/v1'+path,{method:method||(body?'POST':'GET'),headers:{Authorization:'Bearer '+key,'Content-Type':'application/x-www-form-urlencoded'},body:body?new URLSearchParams(body):undefined,signal:AbortSignal.timeout(30000)});return {status:r.status,body:await r.json().catch(()=>null)};};
}
export async function createTest100({key,fetcher,runId}){
 const api=client(key,fetcher);
 // A crashed earlier run may have left its own TEST100 active (codes must be unique among active ones): retire only ours.
 const open=await api('/promotion_codes?code=TEST100&active=true&limit=10');
 if(open.status!==200)throw Error('Stripe TEST promotion list refused: '+open.status);
 for(const p of open.body.data){
  if(p.livemode!==false||p.metadata?.wkys_acceptance!=='true')throw Error('NAMED STOP TEST100_NOT_OURS: an active TEST100 not made by this harness exists ('+p.id+'); left untouched');
  const off=await api('/promotion_codes/'+p.id,{active:'false'});if(off.status!==200)throw Error('Stale TEST100 not retired: '+off.status);
 }
 const coupon=await api('/coupons',{percent_off:'100',duration:'once',name:'WKYS acceptance TEST100 (TEST)','metadata[wkys_acceptance]':'true','metadata[wkys_acceptance_run]':runId});
 if(coupon.status!==200||coupon.body?.livemode!==false)throw Error('Stripe TEST coupon refused: '+coupon.status);
 const promo=await api('/promotion_codes',{'promotion[type]':'coupon','promotion[coupon]':coupon.body.id,code:'TEST100',max_redemptions:'1',expires_at:String(Math.floor(Date.now()/1000)+3600),'metadata[wkys_acceptance]':'true','metadata[wkys_acceptance_run]':runId});
 if(promo.status!==200||!/^promo_[A-Za-z0-9]+$/.test(promo.body?.id||'')||promo.body.livemode!==false){await api('/coupons/'+coupon.body.id,null,'DELETE');throw Error('Stripe TEST promotion code refused: '+promo.status+' '+String(promo.body?.error?.message||'').slice(0,120));}
 return {coupon:coupon.body.id,promo:promo.body.id};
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
