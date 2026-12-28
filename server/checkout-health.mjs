// GET /api/health/checkout (18 Dec 2026): can every product on sale open a live Stripe checkout, right now?
// WKYS sends Stripe inline prices (price_data), so there is no price id to lose; what a deploy can lose is the
// Stripe key, the checkout switches, or the Stripe promotion codes a buyer can type (GIFT150; CHARLESTON100 is retired).
// This reads those, read-only (GET /v1/promotion_codes/<id>), and answers
//   200 {"status":"OK",...}      every product and promotion opens a checkout (or checkout is deliberately closed)
//   503 {"status":"BROKEN",...}  at least one product/promotion cannot check out; `broken` names its ids
//   503 {"status":"UNKNOWN",...} Stripe could not be read (down, throttled, key not allowed to read): never "OK"
// The answer carries only fixed ids and reason codes: no key, no amount of any order, no Stripe text.
import {ASSESSMENT_CREDIT_CENTS} from './prices.mjs';
import {checkoutReady,implementationCheckoutOpen,stripeKeyReady,checkoutLiveMode} from './checkout-mode.mjs';
import {GIFT150_CODE,GIFT150_DISCOUNT_CENTS,CHARLESTON100_RETIRED,CHARLESTON100_CODE,CHARLESTON100_DISCOUNT_CENTS,publicPromoStripePromoId} from './referral-codes.mjs';

// What is on sale. `open` is the same function the real checkout route uses, so this can never say OK while the
// route says "Online checkout is not open".
export const PRODUCTS=Object.freeze([
 {id:'blueprint',open:checkoutReady},
 {id:'implementation',open:implementationCheckoutOpen},
]);
// Promotion codes a buyer can type at the Blueprint checkout; each must resolve at Stripe to a live, active code
// that takes exactly its stated amount off the $1,500 Blueprint. GIFT150 runs permanently (her ask 20 Dec 2026).
export const PROMOS=Object.freeze([
 ...(CHARLESTON100_RETIRED?[]:[{id:'promo-charleston100',code:CHARLESTON100_CODE,off:CHARLESTON100_DISCOUNT_CENTS,until:null}]),
 {id:'promo-gift150',code:GIFT150_CODE,off:GIFT150_DISCOUNT_CENTS,until:null},
]);

// 'ok' | 'broken' | 'unknown' for one Stripe promotion-code read (docs.stripe.com/api/promotion_codes/retrieve).
export function judgePromo(promo,{live,off,now}){
 const coupon=promo?.promotion?.coupon;
 if(!promo||promo.object!=='promotion_code'||!coupon||typeof coupon!=='object')return {state:'broken',reason:'PROMO_MALFORMED'};
 if(promo.livemode!==live||coupon.livemode!==live)return {state:'broken',reason:'PROMO_WRONG_MODE'};
 if(promo.active!==true||coupon.valid!==true)return {state:'broken',reason:'PROMO_INACTIVE'};
 if(Number.isInteger(promo.expires_at)&&promo.expires_at*1000<=now.getTime())return {state:'broken',reason:'PROMO_EXPIRED'};
 if(promo.max_redemptions!=null&&!(Number.isInteger(promo.times_redeemed)&&promo.times_redeemed<promo.max_redemptions))return {state:'broken',reason:'PROMO_USED_UP'};
 if(promo.customer||promo.restrictions?.first_time_transaction)return {state:'broken',reason:'PROMO_RESTRICTED'};
 const taken=coupon.amount_off!=null?(coupon.currency==='usd'?coupon.amount_off:null):(typeof coupon.percent_off==='number'?Math.round(ASSESSMENT_CREDIT_CENTS*coupon.percent_off/100):null);
 if(taken!==off)return {state:'broken',reason:'PROMO_WRONG_AMOUNT'};
 return {state:'ok'};
}

// One read of one promotion code. Stripe saying the key is refused (401) or the code does not exist (404) is a broken
// checkout; anything that is not an answer (network, 5xx, 429, 403 = this key may not read, bad JSON) is unknown.
export async function readPromo(env,promoId,{fetcher=fetch}={}){
 let res;
 try{res=await fetcher('https://api.stripe.com/v1/promotion_codes/'+encodeURIComponent(promoId)+'?expand[]=promotion.coupon',{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET},signal:AbortSignal.timeout(8000)});}
 catch{return {state:'unknown',reason:'STRIPE_UNREACHABLE'};}
 if(res.status===401)return {state:'broken',reason:'STRIPE_KEY_REFUSED'};
 if(res.status===404)return {state:'broken',reason:'PROMO_NOT_FOUND'};
 if(res.status===403)return {state:'unknown',reason:'STRIPE_READ_NOT_PERMITTED'};
 if(res.status!==200)return {state:'unknown',reason:'STRIPE_HTTP_'+(res.status>=500?'5XX':res.status)};
 try{return {state:'read',promo:await res.json()};}catch{return {state:'unknown',reason:'STRIPE_NOT_JSON'};}
}

// The Blueprint is on sale only when the real checkout would take the order: the switches AND the writer gate (both AI
// roles, their keys and the AI budget; server/ai-providers.mjs blueprintWriterGate), which is also what shows or hides the
// maintenance notice. A closed writer gate is the owner's pause, so the Blueprint is reported not on sale (with the gate's
// code), never broken and never counted as checked; a gate that cannot be read is UNKNOWN.
export async function checkoutHealth(env,{fetcher=fetch,now=new Date(),writerGate=null}={}){
 const checked_at=now.toISOString();
 // A rollback (`--disable-checkout`) writes SPRY_CHECKOUT_ENABLED=false on purpose: nothing is on sale, nothing to prove.
 // A switch that is simply missing is what a wiped deploy looks like, and falls through to BROKEN below.
 if(env.SPRY_CHECKOUT_ENABLED==='false')return {status:200,body:{status:'OK',checked:0,broken:[],unknown:[],not_on_sale:[],reasons:{},closed:true,checked_at}};
 const broken=[],unknown=[],not_on_sale=[],reasons={};
 const mark=(list,id,reason)=>{list.push(id);reasons[id]=reason;};
 const keyOk=stripeKeyReady(env);
 for(const p of PRODUCTS){
  if(!p.open(env)){mark(broken,p.id,keyOk?'CHECKOUT_NOT_READY':'STRIPE_KEY_NOT_LIVE');continue;}
  if(p.id!=='blueprint')continue;
  let g;try{g=writerGate?await writerGate():null;}catch{g=null;}
  if(!g||typeof g.ready!=='boolean')mark(unknown,p.id,'WRITER_GATE_UNREAD');
  else if(!g.ready)mark(not_on_sale,p.id,/^[A-Z_]{3,40}$/.test(g.gate||'')?g.gate:'WRITER_GATE_CLOSED');
 }
 const live=checkoutLiveMode(env);
 const promos=PROMOS.filter(p=>!p.until||now.getTime()<Date.parse(p.until));
 await Promise.all(promos.map(async p=>{
  if(!keyOk)return mark(broken,p.id,'STRIPE_KEY_NOT_LIVE');
  const r=await readPromo(env,publicPromoStripePromoId(p.code,live),{fetcher});
  if(r.state==='read'){const j=judgePromo(r.promo,{live,off:p.off,now});if(j.state!=='ok')mark(broken,p.id,j.reason);}
  else if(r.state==='broken')mark(broken,p.id,r.reason);
  else mark(unknown,p.id,r.reason);
 }));
 broken.sort();unknown.sort();
 const checked=PRODUCTS.length-not_on_sale.length+promos.length;
 const status=broken.length?'BROKEN':unknown.length?'UNKNOWN':'OK';
 return {status:status==='OK'?200:503,body:{status,checked,broken,unknown,not_on_sale,reasons,closed:false,checked_at}};
}
