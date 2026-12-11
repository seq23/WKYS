import assert from 'node:assert/strict';
import {contractLibrary,commercialContractLibrary} from '../server/contract-library.mjs';
import {normalizeBlueprintCode,blueprintPromotionEnabled,validateBlueprintPromotion,ownerTestEmail,verifiedComplimentaryBlueprintSession,fetchBlueprintPromotion} from '../server/blueprint-test-discount.mjs';
import {publishableAgreement} from '../server/commercial.mjs';
assert.equal(contractLibrary.length,21);
assert.equal(new Set(contractLibrary.map(d=>d.kind)).size,21);
assert.equal(commercialContractLibrary.length,21);
for(const d of contractLibrary){
 assert.equal(d.draft_status,'COUNSEL_REVIEW_REQUIRED');
 assert(d.body.includes('Redwood Reserve Holdings LLC d/b/a Spry Labs'),d.kind+' entity');
 assert(d.body.includes('State of Tennessee')&&d.body.includes('Shelby County'),d.kind+' jurisdiction');
 assert(!/\{\{|\}\}|\[insert\]|\[TBD\]|TBD|TO DO|PLACEHOLDER|___/i.test(d.body),d.kind+' placeholder');
 assert(d.body.includes('NON-WAIVABLE')||d.body.includes('non-waivable')||d.body.includes('non-waivable')||d.body.includes('non-waivable'),d.kind+' rights');
 assert(publishableAgreement(d.body),d.kind+' publishable');
 if(d.kind.startsWith('agency-'))assert(d.body.includes('AGENCY INCIDENT PROCEDURE')&&d.body.includes('AGENCY LIABILITY'),d.kind+' cyber');
 if(['assessment','implementation-sow','private-engagement-sow','customer-msa'].includes(d.kind))assert(d.body.includes('LIMITATION OF LIABILITY')&&d.body.includes('CYBERSECURITY'),d.kind+' risk allocation');
}
assert(contractLibrary.find(d=>d.kind==='assessment').body.includes('does not earn a $1,500 Transformation credit'));
assert(contractLibrary.find(d=>d.kind==='implementation-sow').body.includes('USD $10,000'));
assert(contractLibrary.find(d=>d.kind==='private-engagement-sow').body.includes('USD $25,000'));
assert.equal(normalizeBlueprintCode(' test100 '),'TEST100');
assert.throws(()=>normalizeBlueprintCode('TEST100<script>'));
const env={SPRY_BLUEPRINT_TEST100_ENABLED:'true',SPRY_BLUEPRINT_TEST100_PROMOTION_ID:'promo_123',SPRY_STRIPE_SECRET:'sk_test_example'};
assert(blueprintPromotionEnabled(env));
assert(!blueprintPromotionEnabled({...env,SPRY_BLUEPRINT_TEST100_ENABLED:'false'}));
// Risk brain 10 Nov 2026: never a 100%-off code in live Stripe. A live (or missing/unknown) key refuses TEST100 even when switched on.
for(const key of ['sk_live_x','rk_live_x','',undefined,'sk_x'])assert(!blueprintPromotionEnabled({...env,SPRY_STRIPE_SECRET:key}),'TEST100 enabled with key '+key);
{const livePromo={id:'promo_123',code:'TEST100',active:true,livemode:true,max_redemptions:10,times_redeemed:0,expires_at:1800086400,customer:null,restrictions:{},promotion:{type:'coupon',coupon:{percent_off:100,duration:'once',valid:true,amount_off:null,livemode:true}}};
 assert.throws(()=>validateBlueprintPromotion(livePromo,{...env,SPRY_STRIPE_SECRET:'sk_live_x'},1800000000),/not currently available/);}
// Her ruling 10 Dec 2026: live TEST100 for the owner's own end-to-end test, behind its own switch, capped, short-lived, owner emails only.
{const liveEnv={...env,SPRY_STRIPE_SECRET:'rk_live_x',SPRY_BLUEPRINT_TEST100_LIVE_OWNER_ONLY:'true',SPRY_BLUEPRINT_TEST100_OWNER_EMAILS:'owner@example.com, second@example.com'};
 assert(blueprintPromotionEnabled(liveEnv),'live owner switch turns TEST100 on');
 assert(!blueprintPromotionEnabled({...liveEnv,SPRY_BLUEPRINT_TEST100_LIVE_OWNER_ONLY:'false'}),'live needs its own switch');
 const t=1800000000,coupon={percent_off:100,duration:'once',valid:true,amount_off:null,livemode:true};
 const ok={id:'promo_123',code:'TEST100',active:true,livemode:true,max_redemptions:3,times_redeemed:0,expires_at:t+2*86400,customer:null,restrictions:{},promotion:{type:'coupon',coupon}};
 assert.equal(validateBlueprintPromotion(ok,liveEnv,t),'promo_123');
 assert.throws(()=>validateBlueprintPromotion({...ok,max_redemptions:4},liveEnv,t),/owner review/,'a live code allows at most 3 uses');
 assert.throws(()=>validateBlueprintPromotion({...ok,expires_at:t+8*86400},liveEnv,t),/owner review/,'a live code expires within 7 days');
 assert.throws(()=>validateBlueprintPromotion({...ok,expires_at:null},liveEnv,t),/owner review|expired/,'a live code must expire');
 assert.throws(()=>validateBlueprintPromotion({...ok,livemode:false},liveEnv,t),/unavailable/,'a test-mode code is refused on a live key');
 assert(ownerTestEmail(liveEnv,'Owner@Example.com'),'owner email matches case-insensitively');
 assert(!ownerTestEmail(liveEnv,'buyer@example.com'),'a buyer never gets live TEST100');
 assert(!ownerTestEmail({...liveEnv,SPRY_BLUEPRINT_TEST100_OWNER_EMAILS:''},'owner@example.com'),'no list, no one');
 assert(ownerTestEmail(env,'anyone@example.com'),'a test key keeps today\'s rules');}
const now=1800000000;
const promo={id:'promo_123',code:'TEST100',active:true,livemode:false,max_redemptions:10,times_redeemed:0,expires_at:now+86400,customer:null,restrictions:{},promotion:{type:'coupon',coupon:{percent_off:100,duration:'once',valid:true,amount_off:null,livemode:false}}};
assert.equal(validateBlueprintPromotion(promo,env,now),'promo_123');
for(const wrong of [{...promo,code:'OTHER'},{...promo,max_redemptions:26},{...promo,times_redeemed:10},{...promo,expires_at:now-1},{...promo,promotion:{type:'coupon',coupon:{...promo.promotion.coupon,percent_off:50}}},{...promo,livemode:true},
 // Stripe 2026-11-18 shape only: an unexpanded coupon id, the retired top-level coupon, or a non-coupon promotion is refused.
 {...promo,promotion:{type:'coupon',coupon:'co_123'}},{...promo,promotion:undefined,coupon:promo.promotion.coupon},{...promo,promotion:{type:'other',coupon:promo.promotion.coupon}}])assert.throws(()=>validateBlueprintPromotion(wrong,env,now));
// The fetch asks Stripe to expand promotion.coupon (without it the coupon is an id and every TEST100 checkout is refused).
{let asked='';const id=await fetchBlueprintPromotion(env,async url=>{asked=url;return promo;}).catch(e=>e);assert.ok(/[?&]expand\[\]=promotion\.coupon(&|$)/.test(asked),'promotion fetched without expand[]=promotion.coupon');}
const order={id:'a',kind:'assessment',amount:150000,blueprint_test_promotion_id:'promo_123',stripe_session:'cs_test_123'};
const contact={email:'client@example.com'};
const session={id:order.stripe_session,livemode:false,mode:'payment',status:'complete',payment_status:'no_payment_required',amount_total:0,amount_subtotal:150000,total_details:{amount_discount:150000},currency:'usd',payment_intent:null,client_reference_id:order.id,metadata:{order_id:order.id,blueprint_test_promotion_id:'promo_123'},customer_email:contact.email,customer_details:{email:contact.email}};
assert.equal(verifiedComplimentaryBlueprintSession(session,order,contact,false),true);
// Stripe 2026-11-18 completes a $0 session as payment_status 'paid' (real TEST session, 4 Dec 2026): accepted with every other $0 proof; 'unpaid' never.
assert.equal(verifiedComplimentaryBlueprintSession({...session,payment_status:'paid'},order,contact,false),true);
for(const bad of [{...session,payment_status:'unpaid'},{...session,payment_status:'paid',amount_total:150000},{...session,payment_status:'paid',payment_intent:'pi_any'}])assert.throws(()=>verifiedComplimentaryBlueprintSession(bad,order,contact,false));
for(const bad of [{...session,status:'open'},{...session,amount_total:1},{...session,client_reference_id:'other'},{...session,payment_intent:'pi_any'},{...session,customer_email:'wrong@example.com'}])assert.throws(()=>verifiedComplimentaryBlueprintSession(bad,order,contact,false));
console.log('P1.7: all 21 complete contract drafts, TN law, agency security, and TEST100 anti-credit/binding guards PASS (offline)');
