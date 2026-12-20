// The three live TEST100 switches the Blueprint checkout reads (server/blueprint-test-discount.mjs), from Stripe's own
// answer for the TEST100 promotion code. Never creates a promotion: exactly one active live-mode TEST100 that is a
// promo_ id, else a named stop (her ruling 10 Dec 2026: TEST100 is a 100%-off single-use coupon she makes in Stripe).
// Found missing on her live order, 19 Dec 2026 ("This discount is not currently available").
export const TEST100_SWITCH_NAMES=Object.freeze(['SPRY_BLUEPRINT_TEST100_ENABLED','SPRY_BLUEPRINT_TEST100_LIVE_ENABLED','SPRY_BLUEPRINT_TEST100_PROMOTION_ID']);
export function test100Switches(list){
 const found=Array.isArray(list?.data)?list.data.filter(p=>String(p?.code||'').toUpperCase()==='TEST100'&&p.active===true&&p.livemode===true):null;
 if(!found)throw Error('TEST100_STRIPE_UNREAD');
 if(found.length===0)throw Error('TEST100_PROMOTION_MISSING');
 if(found.length>1)throw Error('TEST100_PROMOTION_AMBIGUOUS');
 if(!/^promo_[A-Za-z0-9]+$/.test(found[0].id||''))throw Error('TEST100_PROMOTION_ID_INVALID');
 return Object.freeze({SPRY_BLUEPRINT_TEST100_ENABLED:'true',SPRY_BLUEPRINT_TEST100_LIVE_ENABLED:'true',SPRY_BLUEPRINT_TEST100_PROMOTION_ID:found[0].id});
}
