// P1.7 Blueprint-only, owner-enabled complimentary test promotion.
// A free grant is NOT a paid order and cannot satisfy Transformation credit.
import {need,remote} from './funnel.mjs';
export const TEST_BLUEPRINT_CODE='TEST100';
export function normalizeBlueprintCode(value){
 need(value===undefined||value===null||typeof value==='string',400,'Invalid discount code.');
 const v=(value||'').trim().toUpperCase();
 need(!v||/^[A-Z0-9_-]{1,32}$/.test(v),400,'Invalid discount code.');
 return v;
}
// Stripe TEST mode, or (her ruling 10 Dec 2026: "we should do a TEST100 coupon for 100% off and test this ourselves")
// live Stripe for the owner's own end-to-end test only: a separate switch, a short-lived capped code (validate below) and
// only for an owner email held in a secret (ownerTestEmail), never printed on a page. The 10 Nov risk was an unlimited
// live code named on a pricing page; every one of those doors stays shut.
const liveKey=env=>/^(sk|rk)_live_/.test(env.SPRY_STRIPE_SECRET||'');
export const blueprintPromotionLive=liveKey;
export function blueprintPromotionEnabled(env){return env.SPRY_BLUEPRINT_TEST100_ENABLED==='true'&&/^promo_[A-Za-z0-9]+$/.test(env.SPRY_BLUEPRINT_TEST100_PROMOTION_ID||'')&&(/^(sk|rk)_test_/.test(env.SPRY_STRIPE_SECRET||'')||liveKey(env)&&env.SPRY_BLUEPRINT_TEST100_LIVE_OWNER_ONLY==='true');}
// On a live key only an owner email from the secret list may use the code (a test key keeps today's rules).
export function ownerTestEmail(env,email){
 if(!liveKey(env))return true;
 const list=String(env.SPRY_BLUEPRINT_TEST100_OWNER_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(x=>/^[^@\s]+@[^@\s]+$/.test(x));
 return typeof email==='string'&&list.includes(email.trim().toLowerCase());
}
const LIVE_MAX_REDEMPTIONS=3,LIVE_MAX_DAYS=7;
export function validateBlueprintPromotion(p,env,now=Math.floor(Date.now()/1000)){
 need(blueprintPromotionEnabled(env),409,'This discount is not currently available.');
 need(p?.id===env.SPRY_BLUEPRINT_TEST100_PROMOTION_ID&&p?.code?.toUpperCase()===TEST_BLUEPRINT_CODE&&p.active===true&&p.livemode===liveKey(env),409,'Discount is unavailable.');
 // A live code is capped and short-lived: at most 3 uses, expiring within 7 days.
 need(!p.livemode||Number.isInteger(p.max_redemptions)&&p.max_redemptions<=LIVE_MAX_REDEMPTIONS&&Number.isInteger(p.expires_at)&&p.expires_at<=now+LIVE_MAX_DAYS*86400,409,'Discount configuration requires owner review.');
 // Stripe API 2026-11-18 (the account default): the coupon sits under promotion.coupon, expanded by the fetch below.
 const coupon=p.promotion?.type==='coupon'&&typeof p.promotion.coupon==='object'?p.promotion.coupon:null;
 need(coupon?.percent_off===100&&coupon.duration==='once'&&coupon.valid===true&&coupon.amount_off==null&&coupon.livemode===p.livemode,409,'Discount configuration requires owner review.');
 need(Number.isInteger(p.max_redemptions)&&p.max_redemptions>=1&&p.max_redemptions<=25&&Number.isInteger(p.times_redeemed)&&p.times_redeemed<p.max_redemptions&&Number.isInteger(p.expires_at)&&p.expires_at>now,409,'Discount is expired or fully redeemed.');
 // Avoid unexpectedly reusing a coupon constrained to a different customer.
 need(!p.customer&&!p.restrictions?.first_time_transaction,409,'Discount restrictions require owner review.');
 return p.id;
}
export async function fetchBlueprintPromotion(env,request=remote){
 const id=env.SPRY_BLUEPRINT_TEST100_PROMOTION_ID;
 need(blueprintPromotionEnabled(env),409,'This discount is not currently available.');
 const promo=await request('https://api.stripe.com/v1/promotion_codes/'+encodeURIComponent(id)+'?expand[]=promotion.coupon',{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
 return validateBlueprintPromotion(promo,env);
}
// A completed $0 session: Stripe API 2026-11-18 reports payment_status 'paid' (seen in TEST 4 Dec 2026); older versions
// 'no_payment_required'. Either counts only together with amount_total 0, no PaymentIntent and the full discount.
export const complimentaryPaymentStatus=s=>s?.payment_status==='paid'||s?.payment_status==='no_payment_required';
export function verifiedComplimentaryBlueprintSession(session,order,contact,live){
 need(order?.kind==='assessment'&&order.amount===150000&&order.blueprint_test_promotion_id&&/^promo_[A-Za-z0-9]+$/.test(order.blueprint_test_promotion_id),409,'Not a complimentary Blueprint order.');
 need(session?.livemode===live&&session?.mode==='payment'&&session?.status==='complete'&&complimentaryPaymentStatus(session)&&session?.amount_total===0&&session?.amount_subtotal===150000&&session?.total_details?.amount_discount===150000&&session?.currency==='usd'&&session?.payment_intent===null,409,'Complimentary Checkout evidence mismatch.');
 need(session.client_reference_id===order.id&&session.metadata?.order_id===order.id&&session.metadata?.blueprint_test_promotion_id===order.blueprint_test_promotion_id&&session.id===order.stripe_session,409,'Complimentary Checkout binding mismatch.');
 need((session.customer_details?.email||'').toLowerCase()===contact?.email?.toLowerCase()&&(session.customer_email||'').toLowerCase()===contact?.email?.toLowerCase(),409,'Complimentary purchaser mismatch.');
 return true;
}
