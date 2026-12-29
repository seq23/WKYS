import {partnershipSigningEnabled,partnershipSigning,partnershipCheckoutEnabled} from '../../../server/p4-partnership-signing.mjs';
import {partnershipQuoteEnabled,quoteCustomerView,issuePartnershipQuote,respondPartnershipQuote,withdrawPartnershipQuote} from '../../../server/p4-partnership-quote.mjs';
import {routeExceptions} from '../../../server/conversion-routing.mjs';
import {measurementAdmin,customerFeedback} from '../../../server/conversion-measurement.mjs';
import {experimentAdmin,maintainExperiment} from '../../../server/conversion-experiments.mjs';
import {ownerDigest,recordOwnerDigest,conversionEnabled} from '../../../server/conversion-operations.mjs';
import {sampleEngagementEnabled,cleanSampleRequest,cleanAcquisitionContext} from '../../../server/acquisition-engagement.mjs';
import {acquisitionObservations} from '../../../server/acquisition-observations.mjs';
import {redeemOpenLink} from '../../../server/open-link.mjs';
import {isLocalAcceptance,checkoutLiveMode,stripeKeyReady,checkoutReady,implementationCheckoutOpen,ACCEPTANCE_TEST_AMOUNTS,sessionIdMatches,returnURLAllowed,acceptanceEmail,acceptanceOwnerEmail,acceptanceRoute,acceptanceSignwellTestMode} from '../../../server/checkout-mode.mjs';
import {directEnabled,directCustomer,directFounder,directOrderEnabled,directOrder} from '../../../server/direct-transformation.mjs';
import {calLink} from '../../../server/cal-booking.mjs';
import {conciergeAnalytics} from '../../../server/concierge-analytics.mjs';
import {diagnosticReuseEnabled,prepareDiagnosticReuse,importDiagnosticReuse,revokeDiagnosticCode} from '../../../server/diagnostic-reuse.mjs';
import {financialInputSnapshot,coverName,enteredName} from '../../../server/assessment-financial.mjs';
import {assessmentExceptions} from '../../../server/assessment-exceptions.mjs';
import {hash} from '../../../server/commercial.mjs';
import {normalizeBlueprintCode,TEST_BLUEPRINT_CODE,fetchBlueprintPromotion,verifiedComplimentaryBlueprintSession,blueprintPromotionEnabled,complimentaryPaymentStatus} from '../../../server/blueprint-test-discount.mjs';
import {resolveBlueprintPromoDiscount,publicPromoStripePromoId,isPublicPromoCode,REFERRAL_CODE_RE,GIFT150_CODE,CHARLESTON100_CODE,GIFT150_BLUEPRINT_AMOUNT_CENTS,CHARLESTON100_BLUEPRINT_AMOUNT_CENTS,REFERRAL_BLUEPRINT_AMOUNT_CENTS} from '../../../server/referral-codes.mjs';
import {procurementEnabled,validateProcurement,validateProcurementDecision,partnershipIntakeEnabled,partnershipObjective,partnershipReview} from '../../../server/corporate-procurement.mjs';
import {calculateFinancialModel} from '../../../assets/assessment-financial.js';
import {exportResponse,deliveryFiles,storedName} from '../../../server/assessment-exports.mjs';
import {blueprintVolumes} from '../../../server/blueprint-html.mjs';
import {durableReview} from '../../../server/assessment-review.mjs';
import {blueprintFounder} from '../../../server/blueprint-founder.mjs';
import {privacyControls,deleteFilesNow} from '../../../server/privacy-controls.mjs';
import {modelProviderAdmin,blueprintWriterReady} from '../../../server/ai-providers.mjs';
import {publicationResearch} from '../../../server/assessment-research.mjs';
import {beginUpgrade,continueUpgrade,upgradeStatus,verifyImplementation,cancelUpgrade,implementationPrice,directSigning} from '../../../server/implementation-signing.mjs';
import {signwellAdmin,customerSigning,customerSignedArchive} from '../../../server/signwell.mjs';
import {notificationTick,drainNotices} from '../../../server/fulfillment.mjs';
import {urgentTick} from '../../../server/blueprint-urgent.mjs'
import {autorevTick} from '../../../server/auto-revision.mjs';
import {weeklyFlagRead} from '../../../server/not-a-flag.mjs';
import {adminCommercial,publicCommercial,optin,commercialTick,config,latestAgreement,acceptAgreement} from '../../../server/commercial.mjs';
import {orderFinancialsAdmin} from '../../../server/order-financials.mjs';
import {tick} from '../../../server/automation.mjs';
import {enqueueAssessment,resumeHeldDraft} from '../../../server/assessment-jobs.mjs';
import {publicationDetails,validateIntakeSafety,assertNoSecrets} from '../../../server/assessment-qa.mjs';
import {isFinancialField,inspectFinancialInputs,isScopedFinancialField,scopedFinancialFields,inspectScopedFinancialInputs} from '../../../assets/assessment-financial.js';
import {retentionSweep} from '../../../server/retention.mjs';
import {servingState,recordDownload,orderWindows} from '../../../server/restore-gate.mjs';
import {line} from '../../../server/line-sets.mjs';
// The pinned deletion lines the portal prints (one source: server/line-sets.mjs, PD66/PD144/PD147).
const DELETION_LINES=Object.freeze(Object.fromEntries(['early_delete_tick','early_delete_warning','legal_hold_notice','support_form_deleted_state'].map(k=>[k,line(k)])));
import {stages,uuid,emailOK,HttpError,need,reply,enabled,remote,db,rest,rpc,capture,verifyStripe,boundedText,publicRate} from '../../../server/funnel.mjs';
import {missingIntake,missingScopeSelection,allowedIntakeKeys,validScopeSelection,usesBusinessFinancialModel,modules} from '../../../assets/assessment-questions.js';
import {UPGRADE_BALANCE_CENTS} from '../../../server/prices.mjs';
import {invoicePaid} from '../../../server/invoice-order.mjs';
import {runIntakeCoach} from '../../../server/intake-coach.mjs';
import {runTradeStep,viewTrade,loadTradeSets} from '../../../server/trade-route.mjs';
import {isV2Body,buildV2Answers,hasTradeAnswers,fitForStorage,TOO_LONG_TO_SAVE} from '../../../server/intake-v2-save.mjs';
import {currentBuyingFor,assertSubmitAllowed,recordSwitch} from '../../../server/purchase-record.mjs';
import {cleanBuyingFor,cleanBillCountry,buyingForMetadata,BuyingForError} from '../../../assets/buying-for.js';
import {heartbeat,longReply,FOUNDER_LONG_CALLS,probeHold} from '../../../server/tick-stream.mjs';
import {usBillingCheckoutFields,billingCountryAllowed,refundOutsideUS,sendNonUsRefundNotice} from '../../../server/billing-country.mjs';
const first=a=>Array.isArray(a)?a[0]:null;
const q=(id)=>({id:'eq.'+id});
const one=async(call,table,query)=>first(await rest(call,table,{...query,limit:'1'}));
const patch=(call,table,query,body)=>rest(call,table,query,'PATCH',body);
const post=(call,table,body)=>rest(call,table,{},'POST',body);
const audit=(call,action,target,actor=null)=>post(call,'spry_funnel_audit',{action,target,actor});
const text=(v,max)=>typeof v==='string'&&v.length<=max;
export function approvedBookingURL(value){return typeof value==='string'&&/^https:\/\/(calendar\.google\.com\/calendar\/appointments\/schedules\/|calendar\.app\.google\/)[A-Za-z0-9_/?=&%-]+$/.test(value)?value:'';}
export function checkoutSessionState(s,order,contact,expectedId=null,live=true,anyAmount=false){
 need(s?.livemode===live&&sessionIdMatches(s?.id,live)&&(!expectedId||s.id===expectedId)&&
  s.client_reference_id===order.id&&s.metadata?.order_id===order.id&&s.currency==='usd'&&
  typeof s.customer_email==='string'&&s.customer_email.toLowerCase()===contact.email.toLowerCase(),
  409,'Your checkout could not be verified. Please email hello@wekeepyouspry.com before paying again.');
 if(order.kind==='assessment'&&order.blueprint_test_promotion_id){
  need(s.metadata?.blueprint_test_promotion_id===order.blueprint_test_promotion_id&&
   s.amount_total===0&&s.amount_subtotal===150000&&s.total_details?.amount_discount===150000&&
   s.payment_intent===null,409,'Complimentary checkout requires reconciliation.');
 }else{
  need((anyAmount||s.amount_total===order.amount)&&s.metadata?.blueprint_test_promotion_id===undefined,
   409,'Checkout amount or discount requires reconciliation.');
 }
 if(s.status==='complete'&&s.amount_total===0&&complimentaryPaymentStatus(s)&&order.kind==='assessment'&&order.blueprint_test_promotion_id)return 'complimentary_reconcile';
 if(s.status==='complete'&&s.payment_status==='paid'&&!order.blueprint_test_promotion_id)return 'paid_reconcile';
 if(s.status==='complete'&&s.payment_status==='unpaid')return 'payment_pending';
 if(s.status==='expired'&&s.payment_status==='unpaid')return 'expired_reconcile';
 if(s.status==='open'&&s.payment_status==='unpaid')return 'open';
 return 'unknown_reconcile';
}
// A new link is made only when the old one can take no money. No payment was ever started, or Stripe itself cancelled it
// when the session expired (after a declined card, seen in Stripe TEST 27 Dec 2026). Any other state may still move money.
async function expiredCanTakeNoMoney(env,s){
 if(s.payment_intent===null)return true;
 if(!/^pi_[A-Za-z0-9_]+$/.test(s.payment_intent||''))return false;
 const pi=await remote('https://api.stripe.com/v1/payment_intents/'+s.payment_intent,{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
 return pi?.id===s.payment_intent&&pi.livemode===true&&pi.status==='canceled'&&pi.amount_received===0;
}
// Stripe's own word that a page's payment was sent back in full. Unread counts as not refunded: the page stays paid.
async function refundedInFull(env,s){
 if(!/^pi_[A-Za-z0-9_]+$/.test(s.payment_intent||''))return false;
 try{const pi=await remote('https://api.stripe.com/v1/payment_intents/'+s.payment_intent+'?expand[]=latest_charge',{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});return pi?.id===s.payment_intent&&pi.latest_charge?.refunded===true;}
 catch(e){console.error('CHECKOUT_REFUND_UNREAD',String(e?.message||'').slice(0,60));return false;}
}
export function verifyCheckoutSession(s,order,contact,expectedId=null,live=true){
 const state=checkoutSessionState(s,order,contact,expectedId,live);
 let url;try{url=new URL(s?.url);}catch{}
 need(state==='open',409,'Checkout requires reconciliation. Contact your concierge.');
 need(url?.origin==='https://checkout.stripe.com'&&!url.username&&!url.password,409,'Checkout could not be verified. Contact your concierge.');
 return s;
}
// No payment is taken for a Blueprint production cannot write yet (her ruling 10 Dec 2026); the reason is logged, never shown.
const BLUEPRINT_NOT_OPEN='Online checkout for the Blueprint opens shortly. Nothing has been charged. Email hello@wekeepyouspry.com with any questions.';
// "Buying for" (PD97): refused with 400 on any bad choice; absent = "myself". An open session keeps its own choice.
function purchaserFrom(b){try{cleanBillCountry(b||{});return cleanBuyingFor(b||{});}catch(e){if(e instanceof BuyingForError)need(false,400,e.message);throw e;}}
function samePurchaser(m={},p){return (m.buying_for??'myself')===p.buying_for&&(m.bill_to??'')===(p.bill_to??'')&&(m.po_number??'')===(p.po??'');}
// The billing-record reads and the switch's metadata write (server/purchase-record.mjs).
function purchaseDeps(env,call,clientId){const auth={Authorization:'Bearer '+env.SPRY_STRIPE_SECRET};return {one,call,clientId,stripeGet:path=>remote('https://api.stripe.com'+path,{headers:auth}),stripePost:(path,params)=>remote('https://api.stripe.com'+path,{method:'POST',headers:{...auth,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params)})};}
async function stripe(env,order,contact,origin,idempotencyKey=null,promo=null,purchaser=null){need(checkoutReady(env),503,'Online checkout is not open. Contact your concierge.');const live=checkoutLiveMode(env);need(live||(order.kind==='assessment'||order.kind==='implementation'&&order.amount===UPGRADE_BALANCE_CENTS&&acceptanceSignwellTestMode(env))&&acceptanceEmail(env,contact.email)&&origin===env.WKYS_ACCEPTANCE_ORIGIN,403,'Isolated checkout scope mismatch.');const useStripePromo=order.kind==='assessment'&&!order.blueprint_test_promotion_id&&((promo?.kind==='referral'&&promo.row?.stripe_promo_id)||(promo?.kind==='public_promo'||isPublicPromoCode(order.referral_code)));const unitAmount=useStripePromo?150000:order.amount;const f=new URLSearchParams({mode:'payment',customer_email:contact.email,'line_items[0][price_data][currency]':'usd','line_items[0][price_data][unit_amount]':String(unitAmount),'line_items[0][price_data][product_data][name]':order.kind==='assessment'?'SPRY AI Blueprint':order.p4_partnership_request_id?'SPRY Partnership':implementationPrice(order).label,'line_items[0][quantity]':'1',success_url:origin+'/assessment-return',cancel_url:origin+(order.kind==='implementation'?'/client':'/blueprint'),client_reference_id:order.id,'metadata[order_id]':order.id});if(order.kind==='assessment')for(const [k,x] of Object.entries(usBillingCheckoutFields()))f.set(k,x);if(order.kind==='assessment'&&purchaser)for(const [k,x] of Object.entries(buyingForMetadata(purchaser))){f.set(`metadata[${k}]`,x);f.set(`payment_intent_data[metadata][${k}]`,x);}if(order.kind==='assessment'&&order.blueprint_test_promotion_id){need(blueprintPromotionEnabled(env)&&order.blueprint_test_promotion_id===env.SPRY_BLUEPRINT_TEST100_PROMOTION_ID,409,'Discount requires owner review.');f.set('discounts[0][promotion_code]',order.blueprint_test_promotion_id);f.set('metadata[blueprint_test_promotion_id]',order.blueprint_test_promotion_id);}else if(order.kind==='assessment'&&(promo?.kind==='public_promo'||isPublicPromoCode(order.referral_code))){const pCode=promo?.code||order.referral_code;f.set('discounts[0][promotion_code]',publicPromoStripePromoId(pCode,live));f.set('metadata[referral_code]',pCode);f.set('metadata[promo_code]',pCode);}else if(order.kind==='assessment'&&(promo?.kind==='referral'||order.referral_code_id)){if(promo?.row?.stripe_promo_id)f.set('discounts[0][promotion_code]',promo.row.stripe_promo_id);f.set('metadata[referral_code]',order.referral_code||promo?.code||'');}if(!live){f.set('metadata[wkys_acceptance_run]',env.WKYS_ACCEPTANCE_RUN);f.set('allowed_payment_method_types[0]','card');f.set('payment_intent_data[metadata][wkys_acceptance_run]',env.WKYS_ACCEPTANCE_RUN);f.set('payment_intent_data[metadata][order_id]',order.id);}// Stripe answers a repeated Idempotency-Key with its first reply, so the key names the code and price asked for. A session
// that reply shows as already expired (and unpaid), or paid and since refunded in full, is followed by one new key.
 const base=idempotencyKey||(order.referral_code?order.id+':'+order.referral_code+':'+unitAmount:order.id),auth={Authorization:'Bearer '+env.SPRY_STRIPE_SECRET};
 for(let key=base,i=0;;i++){
  const s=await remote('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers:{...auth,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':key},body:f});
  checkoutSessionState(s,order,contact,null,live);
  const fresh=await remote('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(s.id),{headers:auth});
  const was=checkoutSessionState(fresh,order,contact,s.id,live);
  if(i<3&&(was==='expired_reconcile'&&await expiredCanTakeNoMoney(env,fresh)||was==='paid_reconcile'&&order.kind==='assessment'&&await refundedInFull(env,fresh))){key=base+':after:'+s.id;continue;}
  return verifyCheckoutSession(fresh,order,contact,s.id,live);
 }
}
export async function checkoutRecoveryHash(contact,token){
 need(typeof token==='string'&&/^[0-9a-f]{64}$/.test(token),400,'Checkout recovery is unavailable. Enable browser storage and try again.');
 return hash('spry-checkout-v1:'+contact.id+':'+token);
}
export function verifyGuestOrder(o,recoveryHash){
 if(!(o?.status==='pending'&&typeof recoveryHash==='string'&&o.checkout_recovery_hash===recoveryHash))throw Object.assign(new HttpError(409,'This checkout cannot be resumed in this tab. Use the original tab or verify your email from the client sign-in page.'),{signin:'/client'});
 return o;
}
async function orderFor(call,c,kind,recoveryHash,eventId=null){
 need(kind==='assessment',409,'Implementation orders require approved scope and signing.');
 let o=await one(call,'spry_orders',{contact_id:'eq.'+c.id,kind:'eq.'+kind,status:'in.(pending,paid)'});
 if(o)return verifyGuestOrder(o,recoveryHash);
 try{o=first(await post(call,'spry_orders',{contact_id:c.id,kind,amount:150000,checkout_recovery_hash:recoveryHash,...(eventId?{acquisition_event_id:eventId}:{})}));}
 catch(e){o=await one(call,'spry_orders',{contact_id:'eq.'+c.id,kind:'eq.'+kind,status:'in.(pending,paid)'});if(!o)throw e;}
 return verifyGuestOrder(o,recoveryHash);
}
const OTHER_BUYING_FOR='This checkout was already started with a different “Buying for” choice. Continue with that choice, or email hello@wekeepyouspry.com to change it.';
// Two taps at once from one tab (also reloaded or duplicated: the recovery token is per tab): the database refuses the late reserve (400),
// and Stripe refuses a second request under a key still in use (409) or with other choices (400). The losing tap only reads: the other tap's
// open session, or try again. Another tab or device has another token and never gets here: verifyGuestOrder refuses it.
const TRY_AGAIN='We could not open your checkout just now. Please wait a moment and try again, or email hello@wekeepyouspry.com.';
// Stripe's own 400 is not a tap refused (a bad code, a bad field), except a key reused with other choices (idempotency_error).
const refusedTap=e=>/^Provider request failed \((400|409)\)\.$/.test(e?.message||'')&&!(e.provider?.host==='api.stripe.com'&&e.provider.status===400&&e.provider.type!=='idempotency_error');
const CLOSE_FAILED='We could not close your earlier checkout page, so we did not open a second one. Please try again in a minute, or email hello@wekeepyouspry.com.';
const PAYMENT_STARTED='A payment was already started or made on your earlier checkout page, so do not pay again. Email hello@wekeepyouspry.com and we will confirm your order.';
const ORDER_NOT_OPEN='This order is not open for a new checkout. Email hello@wekeepyouspry.com before paying again.';
const NEEDS_US='We could not open a new checkout page for this order. Please email hello@wekeepyouspry.com before paying again.';
const ONE_CODE='This order already has a code, and that second code cannot be added. Press the button without it to pay the price shown, or email hello@wekeepyouspry.com.';
const PAID_CHECKING='We have a payment on this order and are checking it. Please do not pay again. Email hello@wekeepyouspry.com.';
const CODE_NOT_ADDED='That code could not be added to this order. Please try again, or email hello@wekeepyouspry.com.';
const STUCK='We could not open a new checkout link for this order. Nothing was charged on this page. Please email hello@wekeepyouspry.com and we will send you a working one.';
const BUSY='Our payment system is busy. Nothing was charged on this page. Please try again, or email hello@wekeepyouspry.com.';
const CODE_REFUSED='Our payment system did not accept that code. Nothing was charged on this page. Try again without it, or email hello@wekeepyouspry.com.';
// Closes a page whose price or code is no longer the order's: 'closed' only when Stripe shows it expired with no money able
// to move, 'open' if it could not be closed, 'paying' if money may move. An unread answer throws.
async function closeSession(env,order,contact,id,live){
 const url='https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(id),headers={Authorization:'Bearer '+env.SPRY_STRIPE_SECRET};
 const read=async()=>{const s=await remote(url,{headers});return {s,state:checkoutSessionState(s,order,contact,id,live,true)};};
 let now=await read();
 if(now.state==='open'){try{await remote(url+'/expire',{method:'POST',headers});}catch(e){console.error('CHECKOUT_EXPIRE_FAILED',String(e?.message||'').slice(0,60));}now=await read();}
 if(now.state==='open')return 'open';
 // A Blueprint page paid and then refunded in full owes nothing and can take no more money.
 if(now.state==='paid_reconcile'&&order.kind==='assessment'&&await refundedInFull(env,now.s))return 'closed';
 return now.state==='expired_reconcile'&&await expiredCanTakeNoMoney(env,now.s)?'closed':'paying';
}
// Unbinds the order's page only after it can take no money, so one order never has two payable prices.
async function releaseSession(env,call,order,contact,live){
 const result=await closeSession(env,order,contact,order.stripe_session,live);
 need(result!=='open',503,CLOSE_FAILED);
 need(result==='closed',409,PAYMENT_STARTED);
 await patch(call,'spry_orders',{...q(order.id),status:'eq.pending',stripe_session:'eq.'+order.stripe_session},{stripe_session:null});
 const current=await one(call,'spry_orders',q(order.id));
 need(current?.status==='pending',409,ORDER_NOT_OPEN);
 return {...current,checkout_recovery_hash:order.checkout_recovery_hash};
}
// Puts the buyer's code on the order (the server decides the price). An open page at the old price is closed first.
async function reserveDiscount(env,call,order,contact,code,live){
 const promo=await resolveBlueprintPromoDiscount(call,code,contact.email);
 if(!promo.ok){const msg=promo.message||(promo.reason==='SELF_REFERRAL'?'You cannot use your own referral code.':promo.reason==='EXPIRED'?'This code has expired.':promo.reason==='EXHAUSTED'?'This referral code has reached its redemption limit.':'Invalid or unavailable discount code.');need(false,400,msg);}
 const open=promo.kind==='public_promo',price=open?promo.amount_cents:REFERRAL_BLUEPRINT_AMOUNT_CENTS;
 const holds=x=>x.referral_code===promo.code&&x.amount===price&&(open||x.referral_code_id===promo.row.id);
 let o=order;
 for(let i=0;i<3;i++){
  if(holds(o))return {order:o,promo};
  if(o.amount<150000&&price>=o.amount)return {order:o,promo:null}; // the price on the order is already as good
  need(!o.blueprint_test_promotion_id&&(!open||!o.referral_code_id),409,ONE_CODE);
  if(o.stripe_session)o=await releaseSession(env,call,o,contact,live);
  let ok=false;
  try{ok=await rpc(call,open?'spry_bind_public_promo_code':'spry_bind_referral_code',open?{p_order:o.id,p_code:promo.code,p_recovery_hash:o.checkout_recovery_hash}:{p_order:o.id,p_referral_id:promo.row.id,p_code:promo.code,p_recovery_hash:o.checkout_recovery_hash});}catch(e){if(!refusedTap(e))throw e;}
  const current=await one(call,'spry_orders',q(o.id));
  need(current,503,TRY_AGAIN);
  o={...current,checkout_recovery_hash:order.checkout_recovery_hash};
  if(ok===true&&holds(o))return {order:o,promo};
  need(o.stripe_session,409,CODE_NOT_ADDED); // a page bound meanwhile by another tap: close it and try again
 }
 need(false,503,TRY_AGAIN);
}
// A replacement reserved over 23 hours ago can no longer be retried (Stripe forgets its key). One that never bound a page was
// never handed out, so it gets a new attempt. If even that is impossible the founder is told once and the buyer is told plainly.
async function takeOverStuck(call,order,previous){
 const current=await one(call,'spry_orders',q(order.id));
 if(current?.status!=='pending'||current.stripe_session!==previous)return null;
 const at={order_id:'eq.'+order.id,previous_session:'eq.'+previous},row=await one(call,'spry_checkout_rotations',at);
 const cutoff=Date.now()-23*3600000;
 if(!(Date.parse(row?.created_at)<cutoff))return null;
 if(!row.next_session){
  await patch(call,'spry_checkout_rotations',{...at,next_session:'is.null',created_at:'lt.'+new Date(cutoff).toISOString()},{attempt_id:crypto.randomUUID(),created_at:new Date().toISOString()});
  try{return await rpc(call,'spry_reserve_checkout_rotation',{p_order:order.id,p_previous:previous});}catch(e){if(!refusedTap(e))throw e;}
 }
 try{await post(call,'spry_payment_exceptions',{event_id:'evt_'+await hash(order.id+':'+previous),event_type:'checkout.stuck',order_id:order.id,provider_object:previous,note:'replacement checkout link stuck for over 23 hours; send the buyer a working link'});}
 catch(e){if(!/\(409\)\.$/.test(e?.message||''))throw e;}
 need(false,409,STUCK);
}
// A checkout refusal says something the buyer can act on. Provider text and internal errors never reach them.
function checkoutRefusal(e){
 if(e instanceof HttpError&&!/^Provider request failed/.test(e.message))return {error:e.message,status:e.status,...(e.signin?{signin:e.signin}:{})};
 const p=e?.provider;
 console.error('CHECKOUT_FAILED',String(e?.message||'').slice(0,80),p?.host||'',p?.code||'',p?.param||'');
 if(p?.host==='api.stripe.com'&&(p.status===429||p.status>=500))return {error:BUSY,status:503};
 if(p?.host==='api.stripe.com'&&p.status===400&&/discounts|coupon|promotion_code/.test((p.param||'')+' '+(p.code||'')))return {error:CODE_REFUSED,status:409};
 return {error:TRY_AGAIN,status:503};
}
async function otherTapReply(env,call,o,contact,previous,purchaser,live,refusal){
 console.error('CHECKOUT_TAP_REFUSED',refusal.message);
 if(refusal.message.includes('(409)'))await new Promise(r=>setTimeout(r,2000)); // the other tap is still at Stripe: let it bind
 try{
  const current=await one(call,'spry_orders',q(o.id));
  need(current,503,TRY_AGAIN);
  need(current.status==='pending',409,'This order is not open for a new checkout. Email hello@wekeepyouspry.com before paying again.');
  need(current.stripe_session&&current.stripe_session!==previous,409,TRY_AGAIN);
  const s=await remote('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(current.stripe_session),{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
  verifyCheckoutSession(s,current,contact,current.stripe_session,live);
  if(purchaser)need(samePurchaser(s.metadata,purchaser),409,OTHER_BUYING_FOR);
  return await checkedCheckoutReply(call,env,{...current,checkout_recovery_hash:o.checkout_recovery_hash},contact,s);
 }catch(e){
  if(e instanceof HttpError&&!/^Provider request failed/.test(e.message))throw e;
  console.error('CHECKOUT_TAP_UNREAD',String(e?.message||'').slice(0,60));throw new HttpError(503,TRY_AGAIN);
 }
}
async function checkout(env,call,c,kind,origin,order=null,acceptance=null,guestToken=null,discountCode=null){need(checkoutReady(env),503,'Online checkout is not open. Contact your concierge.');const purchaser=kind==='assessment'?purchaserFrom(acceptance?.body):null;if(kind==='assessment')need(await blueprintWriterReady(env,call),503,BLUEPRINT_NOT_OPEN);const live=checkoutLiveMode(env);need(live||['assessment','implementation'].includes(kind)&&acceptanceEmail(env,c.email),403,'Isolated checkout scope mismatch.');if(kind==='assessment')need(acceptance&&(await config(call))?.checkout_terms_required===true,503,'Approved purchase agreement required.');let o=order||await orderFor(call,c,kind,await checkoutRecoveryHash(c,guestToken),env.SPRY_ACQUISITION_ATTRIBUTION_ENABLED==='true'&&uuid.test(acceptance?.body?.id||'')?acceptance.body.id:null);if(kind==='implementation'){o=await rpc(call,'spry_prepare_signed_checkout',{p_order:o.id});need(o?.id&&o.kind===kind&&o.contact_id===c.id&&([UPGRADE_BALANCE_CENTS,860000,865000].includes(o.amount)||(o.amount===1000000&&env.SPRY_DIRECT_TRANSFORMATION_CHECKOUT_ENABLED==='true')||(o.p4_partnership_request_id&&o.amount>=2500000&&partnershipCheckoutEnabled(env))),409,'Verified implementation signature required.');}else{need(o.kind==='assessment'&&(o.amount===150000||(o.referral_code_id&&o.amount===REFERRAL_BLUEPRINT_AMOUNT_CENTS)||(o.referral_code===GIFT150_CODE&&o.amount===GIFT150_BLUEPRINT_AMOUNT_CENTS)||(o.referral_code===CHARLESTON100_CODE&&o.amount===CHARLESTON100_BLUEPRINT_AMOUNT_CENTS))&&o.contact_id===c.id,409,'Assessment order mismatch.');}if(acceptance)await acceptAgreement(call,o,c,acceptance.body,acceptance.actor,acceptance.proposal);const code=normalizeBlueprintCode(discountCode);need(!code||kind==='assessment',400,'Discount code is valid only for the Blueprint.');let appliedPromo=null;if(env.SPRY_AUTOMATION_ENABLED==='true')need(!await one(call,'spry_payment_exceptions',{order_id:'eq.'+o.id,event_type:'eq.checkout.rotation_paid_hold'}),409,'Your payment for this order needs a check by us, so we did not open a new page. Please email hello@wekeepyouspry.com before paying again.');
 if(code===TEST_BLUEPRINT_CODE){need(!o.stripe_session,409,'A checkout page is already open for this order, so this code cannot be added to it. Nothing was charged on this page. Please email hello@wekeepyouspry.com.');const promoId=await fetchBlueprintPromotion(env);need(!o.blueprint_test_promotion_id||o.blueprint_test_promotion_id===promoId,409,'Discount already assigned.');await rpc(call,'spry_bind_blueprint_test_promotion',{p_order:o.id,p_promotion:promoId,p_recovery_hash:o.checkout_recovery_hash});o=await one(call,'spry_orders',q(o.id));need(o?.blueprint_test_promotion_id===promoId,409,'Discount could not be reserved.');}
 else if(code&&!(o.stripe_session&&code===o.referral_code))({order:o,promo:appliedPromo}=await reserveDiscount(env,call,o,c,code,live));
 // Makes a page for the order as it is now and binds it only if the order still says the same.
 const issue=async(o,depth)=>{
  need(depth<3,503,TRY_AGAIN);
  if(kind==='implementation')need(Date.now()-Date.parse(o.signed_checkout_attempt_at)<23*3600000,409,NEEDS_US);
  let s;try{s=await stripe(env,o,c,origin,null,appliedPromo,purchaser);}catch(err){if(!refusedTap(err))throw err;return otherTapReply(env,call,o,c,null,purchaser,live,err);}
  // A replacement reserved earlier and never bound would make the payment function refuse this page's payment.
  if(kind==='assessment'&&live&&env.SPRY_CHECKOUT_ROTATION_ENABLED==='true')await patch(call,'spry_checkout_rotations',{order_id:'eq.'+o.id,next_session:'is.null'},{next_session:s.id,bound_at:new Date().toISOString()});
  const plan=kind==='assessment'?{amount:'eq.'+o.amount,referral_code:o.referral_code?'eq.'+o.referral_code:'is.null'}:{};
  const bound=await patch(call,'spry_orders',{...q(o.id),status:'eq.pending',stripe_session:'is.null',...plan},{stripe_session:s.id});
  const current=await one(call,'spry_orders',q(o.id));
  if(bound?.length||current?.stripe_session===s.id)return settled(o,s,depth);
  need(current?.status==='pending',409,'Checkout changed. Sign in if you already paid, or contact SPRY.');
  const next={...current,checkout_recovery_hash:o.checkout_recovery_hash};
  if(next.amount!==o.amount||next.referral_code!==o.referral_code){
   // The order changed while this page was being made (a code added by another tap): close it, never hand it out.
   if(await closeSession(env,o,c,s.id,live)==='open')console.error('CHECKOUT_STALE_PAGE_OPEN',o.id);
   if(!next.stripe_session)return issue(next,depth+1);
  }
  need(next.stripe_session,503,TRY_AGAIN);
  return otherTapReply(env,call,next,c,null,purchaser,live,new Error('another tap bound a page first'));
 };
 // The last read before the buyer is sent to a bound page: its price must still be the order's.
 const settled=async(o,s,depth)=>{
  const current=await one(call,'spry_orders',q(o.id));
  if(kind==='assessment'&&!o.blueprint_test_promotion_id&&current?.status==='pending'&&current.stripe_session===s.id&&current.amount!==s.amount_total)return issue(await releaseSession(env,call,{...current,checkout_recovery_hash:o.checkout_recovery_hash},c,live),depth+1);
  return checkedCheckoutReply(call,env,o,c,s);
 };
 if(!o.stripe_session)return issue(o,0);
 let s=await remote('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(o.stripe_session),{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
 // A page left at another price (a code added while the first tap was at Stripe) is closed and replaced.
 if(kind==='assessment'&&!o.blueprint_test_promotion_id&&s?.metadata?.blueprint_test_promotion_id===undefined&&s?.amount_total!==o.amount)return issue(await releaseSession(env,call,o,c,live),0);
 const state=checkoutSessionState(s,o,c,o.stripe_session,live);
 if(live&&state==='expired_reconcile'&&kind==='assessment'&&env.SPRY_CHECKOUT_ROTATION_ENABLED==='true'&&env.SPRY_AUTOMATION_ENABLED==='true'&&await expiredCanTakeNoMoney(env,s)){
  let attempt,replacement;
  try{attempt=await rpc(call,'spry_reserve_checkout_rotation',{p_order:o.id,p_previous:s.id});}
  catch(err){if(!refusedTap(err))throw err;attempt=await takeOverStuck(call,o,s.id);if(!attempt)return otherTapReply(env,call,o,c,s.id,purchaser,live,err);}
  need(uuid.test(attempt?.attempt_id||''),409,NEEDS_US);
  try{replacement=await stripe(env,o,c,origin,attempt.attempt_id,appliedPromo,purchaser);}catch(err){if(!refusedTap(err))throw err;return otherTapReply(env,call,o,c,s.id,purchaser,live,err);}
  try{need(await rpc(call,'spry_bind_checkout_rotation',{p_order:o.id,p_attempt:attempt.attempt_id,p_session:replacement.id})===true,409,NEEDS_US);}catch(err){if(await heldCheckout(call,o.id))await expireHeldCheckout(env,o,c,replacement.id);throw err;}
  return settled(o,replacement,0);
 }
 // Paid: released only if that payment was refunded in full; otherwise refused with "do not pay again".
 if(state==='paid_reconcile'&&kind==='assessment')return issue(await releaseSession(env,call,o,c,live),0);
 need(!['paid_reconcile','payment_pending','complimentary_reconcile'].includes(state),409,PAYMENT_STARTED);
 need(state==='open',409,NEEDS_US);
 verifyCheckoutSession(s,o,c,o.stripe_session,live);if(purchaser)need(samePurchaser(s.metadata,purchaser),409,OTHER_BUYING_FOR);
 return checkedCheckoutReply(call,env,o,c,s);}
export async function expireHeldCheckout(env,order,contact,sessionId,request=remote){
 need(stripeKeyReady(env)&&sessionIdMatches(sessionId,checkoutLiveMode(env)),409,'Checkout needs reconciliation.');
 const url='https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(sessionId),headers={Authorization:'Bearer '+env.SPRY_STRIPE_SECRET};
 const read=async()=>checkoutSessionState(await request(url,{headers}),order,contact,sessionId);
 const state=await read();
 need(state!=='unknown_reconcile',409,'Checkout state needs reconciliation.');
 if(state!=='open')return state;
 try{await request(url+'/expire',{method:'POST',headers:{...headers,'Idempotency-Key':'spry-hold-expire-'+sessionId}});}catch{/* read back even when provider response was ambiguous */}
 const after=await read();
 need(after!=='open'&&after!=='unknown_reconcile',502,'Checkout expiry could not be confirmed. Retry reconciliation.');
 return after;
}
// Founder-only callers must enforce MFA before invoking either action. These
// actions do not cancel a local order, release a credit or change entitlement.
export async function implementationReconciliation(call,orderId){
 need(uuid.test(orderId||''),400,'Invalid implementation order.');
 const order=await one(call,'spry_orders',q(orderId));
 need(order?.kind==='implementation',404,'Implementation order unavailable.');
 const candidates=await rest(call,'spry_orders',{contact_id:'eq.'+order.contact_id,kind:'eq.assessment',amount:'in.(135000,140000,150000)',select:'id,status,amount,paid_at,stripe_payment_intent',order:'id.asc',limit:'101'});
 const linked=order.blueprint_credit_order_id||null;
 const ids=[order.id,...candidates.slice(0,100).map(c=>c.id)];
 const observations=await rest(call,'spry_financial_observations',{order_id:'in.('+ids.join(',')+')',select:'order_id,intent_id,collected_cents,refunded_cents,dispute_state,observed_at',limit:'101'});
 const signature=await one(call,'spry_external_signatures',{order_id:'eq.'+order.id,select:'id,state,provider_document_id,verified_at,provider_snapshot'});
 const cancellation=order.provider_canceled_at?await one(call,'spry_implementation_cancellations',{order_id:'eq.'+order.id}):null;
 return {cancellation,order:{id:order.id,status:order.status,amount:order.amount,stripe_session:order.stripe_session,blueprint_credit_order_id:linked,paid_at:order.paid_at,signed_checkout_attempt_at:order.signed_checkout_attempt_at},candidates:candidates.slice(0,100),observations:observations.slice(0,100),signature:signature?{id:signature.id,state:signature.state,provider_document_id:signature.provider_document_id,verified_at:signature.verified_at,provider_status:signature.provider_snapshot?.status||null}:null,truncated:candidates.length>100||observations.length>100,credit_state:order.amount===1000000&&!linked?'not_applicable':linked?'historical_binding_present':'unbound_requires_review',live_provider_verified:false,credit_released:false};
}
export async function expireImplementationCheckout(env,call,body,actor,request=remote){
 need(uuid.test(body.order_id||'')&&uuid.test(actor||'')&&body.confirm===true&&/^cs_live_[A-Za-z0-9]+$/.test(body.session_id||''),400,'Confirm the exact order and checkout session.');
 const order=await one(call,'spry_orders',q(body.order_id));
 need(order?.kind==='implementation'&&order.status==='pending'&&order.stripe_session===body.session_id&&!order.paid_at&&!order.stripe_payment_intent,409,'Order changed or requires payment reconciliation.');
 const contact=await one(call,'spry_contacts',q(order.contact_id));need(contact,409,'Checkout contact unavailable.');
 // Audit the intent before the external request. The existing expiry helper
 // reads provider identity/state before mutation and after uncertain responses.
 await audit(call,'implementation_checkout_expire_requested',order.id,actor);
 const state=await expireHeldCheckout(env,order,contact,body.session_id,request);
 await audit(call,'implementation_checkout_expire_'+state,order.id,actor);
 return {state,order_canceled:false,credit_released:false};
}
// Read-only provider verification before the atomic cancellation transaction.
// Contract disposition is explicitly attested by the founder, not inferred from Stripe.
export async function finalizeImplementationCancellation(env,call,body,actor,request=remote){
 need(env.SPRY_IMPLEMENTATION_CANCELLATION_ENABLED==='true',503,'Final cancellation is not enabled.');
 need(uuid.test(body.order_id||'')&&uuid.test(body.signature_id||'')&&uuid.test(actor||'')&&body.confirm===true&&typeof body.contract_reference==='string'&&body.contract_reference.trim().length>=20&&body.contract_reference.trim().length<=500&&(body.session_id===null||/^cs_live_[A-Za-z0-9]+$/.test(body.session_id||'')),400,'Confirm exact order, signature, checkout and approved contract disposition reference.');
 const order=await one(call,'spry_orders',q(body.order_id));
 need(order?.kind==='implementation'&&[UPGRADE_BALANCE_CENTS,UPGRADE_BALANCE_CENTS+10000,UPGRADE_BALANCE_CENTS+15000,1000000].includes(order.amount)&&['pending','canceled'].includes(order.status)&&!order.paid_at&&!order.stripe_payment_intent&&(order.stripe_session??null)===body.session_id&&Number.isSafeInteger(order.payment_event_version)&&order.payment_event_version>=0,409,'Order changed or payment requires reconciliation.');
 const signature=await one(call,'spry_external_signatures',{order_id:'eq.'+order.id});
 need(signature?.id===body.signature_id&&['completed','expired','canceled'].includes(signature.state)&&signature.verified_at&&!signature.signing_url,409,'Verified terminal signature evidence required.');
 let providerState='never_attempted';
 if(order.stripe_session){
  need(order.signed_checkout_attempt_at&&stripeKeyReady(env),409,'Checkout requires reconciliation.');
  const contact=await one(call,'spry_contacts',q(order.contact_id));need(contact,409,'Checkout contact unavailable.');
  const session=await request('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(order.stripe_session),{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
  need(checkoutSessionState(session,order,contact,order.stripe_session)==='expired_reconcile'&&session.payment_intent===null,409,'Exact checkout must be expired, unpaid and have no PaymentIntent.');
  providerState='expired_unpaid_no_intent';
 }else need(!order.signed_checkout_attempt_at,409,'Unbound checkout attempt requires manual provider reconciliation.');
 const result=await rpc(call,'spry_finalize_implementation_cancellation',{p_order:order.id,p_actor:actor,p_signature:signature.id,p_signature_state:signature.state,p_session:body.session_id,p_event_version:order.payment_event_version,p_reference:body.contract_reference.trim(),p_provider_state:providerState});
 need(result?.state==='canceled'&&result.order_canceled===true&&result.credit_released===false,409,'Cancellation requires reconciliation.');
 return result;
}
async function heldCheckout(call,orderId){return await one(call,'spry_payment_exceptions',{order_id:'eq.'+orderId,event_type:'eq.checkout.rotation_paid_hold'})
 // A payment that needs a person (another amount, or refused): no second page until it is dealt with.
 ||await one(call,'spry_payment_exceptions',{order_id:'eq.'+orderId,event_type:'in.(checkout.amount_mismatch,checkout.paid_refused)',state:'eq.open'});}
async function expireKnownHeldCheckout(call,env,orderId,paidSession){
 const order=await one(call,'spry_orders',q(orderId));
 if(!order?.stripe_session||order.stripe_session===paidSession)return;
 const contact=await one(call,'spry_contacts',q(order.contact_id));
 need(contact,409,'Checkout contact unavailable.');
 await expireHeldCheckout(env,order,contact,order.stripe_session);
}
async function checkedCheckoutReply(call,env,order,contact,session){
 const current=await one(call,'spry_orders',q(order.id));
 need(current?.status==='pending'&&current.stripe_session===session.id&&(order.kind!=='assessment'||current.checkout_recovery_hash===order.checkout_recovery_hash),409,'Checkout changed. Sign in if you already paid, or contact SPRY.');
 const held=await heldCheckout(call,order.id);
 if(held){if(checkoutLiveMode(env))await expireHeldCheckout(env,order,contact,session.id);throw new HttpError(409,['checkout.amount_mismatch','checkout.paid_refused'].includes(held.event_type)?PAID_CHECKING:'Payment requires reconciliation. Contact SPRY.');}
 return reply({url:session.url});
}
export async function pendingGuestCheckout(call,email){
 const contact=await one(call,'spry_contacts',{email:'eq.'+email,select:'id,stage,email'});
 if(!contact||contact.email!==email||contact.stage==='closed')return null;
 const order=await one(call,'spry_orders',{contact_id:'eq.'+contact.id,kind:'eq.assessment',status:'eq.pending',select:'id,contact_id,kind,status,amount,checkout_recovery_hash'});
 return [135000,140000,150000].includes(order?.amount)?{contact,order}:null;
}
export async function rebindGuestCheckout(call,user,token){
 need(user?.email_confirmed_at&&user.is_anonymous!==true&&emailOK(user.email),403,'Verify your email before recovering checkout.');
 const found=await pendingGuestCheckout(call,user.email.trim().toLowerCase());
 need(found,404,'No pending Blueprint checkout to recover.');
 const {contact,order}=found;
 const next=await checkoutRecoveryHash(contact,token);
 const changed=await patch(call,'spry_orders',{...q(order.id),contact_id:'eq.'+contact.id,kind:'eq.assessment',status:'eq.pending',checkout_recovery_hash:order.checkout_recovery_hash?'eq.'+order.checkout_recovery_hash:'is.null'},{checkout_recovery_hash:next});
 need(changed?.length===1,409,'Checkout changed. Sign in again or contact SPRY.');
 return {ok:true};
}
// Account recovery may create an Auth identity for an eligible paid customer or an existing pending Blueprint order. No workspace access follows from a pending order.

// Supabase still verifies mailbox ownership; claim and workspace authorization remain separate.
export async function paidRecoveryEligible(call,email){
 const contact=await one(call,'spry_contacts',{email:'eq.'+email,select:'id,client_id,stage'});
 if(!contact?.client_id||contact.stage==='closed')return false;
 const order=await one(call,'spry_orders',{contact_id:'eq.'+contact.id,kind:'eq.assessment',status:'in.(paid,comped)',select:'id'});
 if(!order)return false;
 const client=await one(call,'spry_clients',{...q(contact.client_id),select:'id,service_tier'});
 return !!client&&client.service_tier!=='suspended';
}
// Public sign-up is off at the sign-in service, so asking it to create the user while sending the code was refused
// (422 signup_disabled) and an eligible buyer with no account was told to check for an email that never went (25 Dec 2026).
// The server makes the eligible account first, with no password; the code still goes only to that mailbox, so nobody signs in
// without reading it. The caller answers the same either way (no account or payment status is disclosed); a failure is logged.
export async function sendSignInCode(env,email,redirect,createUser,request=remote){
 const base=env.SPRY_SUPABASE_URL.replace(/\/$/,''),pub=env.SPRY_SUPABASE_PUBLISHABLE_KEY,service=env.SPRY_FUNNEL_SERVICE_KEY;
 // remote() raises 502 for every refusal and keeps the service's own code in its message; the message itself is never logged.
 const codeOf=e=>/\((\d{3})\)/.exec(e?.message||'')?.[1]||String(e?.status||e?.name||'unknown');
 const failed=(step,e)=>console.error('sign-in code: '+step+' failed',codeOf(e));
 if(createUser){try{need(service,503,'not configured');await request(base+'/auth/v1/admin/users',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({email,email_confirm:true})});}catch(e){if(codeOf(e)!=='422')failed('account',e);/* 422: the account is already there */}}
 try{await request(base+'/auth/v1/otp?'+new URLSearchParams({redirect_to:redirect}),{method:'POST',headers:{apikey:pub,'Content-Type':'application/json'},body:JSON.stringify({email,create_user:false})});return true;}catch(e){failed('email',e);return false;}
}
export async function invite(env,call,c,force=false,request=remote){
 if(!c?.client_id)return 'ineligible';
 if(force&&c.invite_status==='sending'&&Date.now()-Date.parse(c.invite_updated_at)>300000){await patch(call,'spry_contacts',{...q(c.id),invite_status:'eq.sending',invite_updated_at:'eq.'+c.invite_updated_at},{invite_status:'needs_review',invite_updated_at:new Date().toISOString()});return 'needs_review';}
 // The founder's Invite button (force) retries a needs_review invitation (20 Dec 2026: her TEST100 customer sat in
 // needs_review from before the returning-customer fallback, so the Blueprint-ready email never went). The retry sends an
 // invite or, for an existing account, a sign-in link: never a password or data. Automatic ticks still never retry it.
 const retry=force&&c.invite_status==='needs_review',eligible=retry?'eq.needs_review':'eq.not_sent';
 if(env.SPRY_COMMERCIAL_ENABLED==='true'&&await one(call,'spry_invitation_access_evidence',{contact_id:'eq.'+c.id}))return 'already_activated';
 if(c.invite_status==='needs_review'&&!retry)return 'needs_review';
 if(!await one(call,'spry_orders',{contact_id:'eq.'+c.id,kind:'eq.assessment',status:'in.(paid,comped)'}))return 'ineligible';
 const workspace=await one(call,'spry_clients',q(c.client_id));if(!workspace||workspace.service_tier==='suspended'||c.stage==='closed')return 'ineligible';
 const redirect=env.SPRY_CLIENT_RETURN_URL; if(!returnURLAllowed(env,redirect)||!env.SPRY_FUNNEL_SERVICE_KEY||!acceptanceEmail(env,c.email))return 'not_configured';
 const claimed=await patch(call,'spry_contacts',{id:'eq.'+c.id,invite_status:eligible},{invite_status:'sending',invite_updated_at:new Date().toISOString()});
 if(!claimed?.length)return 'not_claimed';
 const base=env.SPRY_SUPABASE_URL.replace(/\/$/,'');const key=env.SPRY_FUNNEL_SERVICE_KEY;
 let status='sent';try{await request(base+'/auth/v1/invite?'+new URLSearchParams({redirect_to:redirect}),{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({email:c.email})});}catch{
  // A returning customer already has a sign-in, so Supabase refuses the invite (19 Dec 2026: her TEST100 order sat in
  // needs_review with no email). Send the same sign-in link the workspace sends instead; only an address with no account fails.
  try{const pub=env.SPRY_SUPABASE_PUBLISHABLE_KEY||key;await request(base+'/auth/v1/otp?'+new URLSearchParams({redirect_to:redirect}),{method:'POST',headers:{apikey:pub,'Content-Type':'application/json'},body:JSON.stringify({email:c.email,create_user:false})});}catch{status='needs_review';}}
 await patch(call,'spry_contacts',{...q(c.id),invite_status:'eq.sending',invite_updated_at:'eq.'+claimed[0].invite_updated_at},{invite_status:status,invite_updated_at:new Date().toISOString()});return status;
}
async function account(env,request,call){const h=request.headers.get('Authorization')||'';need(/^Bearer [A-Za-z0-9._-]+$/.test(h),401,'Sign in required.');const token=h.slice(7);const userCall=db(env,token);let user;try{user=await userCall('/auth/v1/user')}catch{throw new HttpError(401,'Sign in again.');}need(user?.id,401,'Sign in again.');need(acceptanceEmail(env,user.email)||acceptanceOwnerEmail(env,user.email),403,'Isolated account scope mismatch.');const founder=!!await one(userCall,'spry_founders',{user_id:'eq.'+user.id});return {user,founder,userCall};}
async function workspace(call,userCall,user,id){need(uuid.test(id||''),400,'Invalid workspace.');const membership=await one(userCall,'spry_memberships',{client_id:'eq.'+id,user_id:'eq.'+user.id});need(membership,404,'Workspace unavailable.');const c=await one(userCall,'spry_clients',q(id));need(c&&c.service_tier!=='suspended',404,'Workspace unavailable.');return c;}
// Only whether the draft is on hold and why, in the founder's own words. The database still decides on release.
const HELD_WORDS={AI_CALLS_CAP:'The draft stopped at an older call limit that no longer applies.',WRITER_CEILING:'The writer paused with no new progress and stopped itself.'};
async function draftHold(call,client){const j=await one(call,'spry_automation_jobs',{kind:'eq.assessment_draft',dedupe_key:'eq.draft-v2:'+client,select:'state,error_code,available_at'});return j&&j.state==='queued'&&String(j.available_at)==='infinity'&&Object.hasOwn(HELD_WORDS,j.error_code)?{held:true,why:HELD_WORDS[j.error_code]}:{held:false};}
async function assessment(call,id){const a=await one(call,'spry_assessments',{client_id:'eq.'+id});need(a,404,'No assessment assigned.');return a;}
// A signed paid event is necessary but a fresh Checkout Session must also match the
// $1,500 transaction before the atomic assessment activation RPC runs. The success URL
// itself never grants access. Implementation reconciliation is left on its existing path.
export function paidBlueprintEvidence(s,event,live,run=null){
 const email=event?.customer_details?.email;
 const refCode=s?.metadata?.referral_code||'';
 const validAmount=(s?.amount_total===150000&&event?.amount_total===150000)||(s?.amount_total===REFERRAL_BLUEPRINT_AMOUNT_CENTS&&event?.amount_total===REFERRAL_BLUEPRINT_AMOUNT_CENTS&&(REFERRAL_CODE_RE.test(refCode)||refCode===CHARLESTON100_CODE))||(s?.amount_total===GIFT150_BLUEPRINT_AMOUNT_CENTS&&event?.amount_total===GIFT150_BLUEPRINT_AMOUNT_CENTS&&refCode===GIFT150_CODE);
 need(s?.livemode===live&&sessionIdMatches(s?.id,live)&&s.id===event.id&&s.mode==='payment'&&s.status==='complete'&&s.payment_status==='paid'&&s.currency==='usd'&&validAmount&&s.client_reference_id===event.client_reference_id&&s.metadata?.order_id===event.metadata?.order_id&&s.payment_intent===event.payment_intent&&emailOK(email)&&typeof s.customer_details?.email==='string'&&s.customer_details.email.toLowerCase()===email.toLowerCase()&&(live||run&&event.metadata?.wkys_acceptance_run===run&&s.metadata?.wkys_acceptance_run===run),409,'Verified Blueprint payment evidence does not match.');
 return true;
}
export function paidPartnershipEvidence(fresh,event,o,c){
 need(o?.p4_partnership_request_id&&o.amount>=2500000&&o.stripe_session===event.id&&checkoutSessionState(fresh,o,c,event.id,true)==='paid_reconcile'&&fresh.mode==='payment'&&event.mode==='payment'&&event.amount_total===o.amount&&event.client_reference_id===o.id&&event.metadata?.order_id===o.id&&fresh.payment_intent===event.payment_intent&&/^pi_[A-Za-z0-9]+$/.test(fresh.payment_intent||'')&&emailOK(fresh.customer_details?.email)&&fresh.customer_details.email.toLowerCase()===c.email.toLowerCase()&&event.customer_details?.email?.toLowerCase()===c.email.toLowerCase(),409,'Partnership payment evidence mismatch.');return true;
}
async function paymentWebhook(env,call,raw,signature){
 const e=await verifyStripe(raw,signature,env.SPRY_STRIPE_WEBHOOK_SECRET),live=checkoutLiveMode(env);
 if(e.livemode!==live){if(!live||env.SPRY_CHECKOUT_ENABLED==='true')throw new HttpError(400,live?'Live payment events only.':'Test payment events only.');return reply({ok:true});}
 need(stripeKeyReady(env),503,'Payment processing disabled.');
 const s=e.data?.object;
 if(live&&(s?.livemode===false||/^cs_test_/.test(s?.id||'')))throw new HttpError(400,'Live payment objects only.');
 if(!live){
  need(s?.livemode===false,400,'Test payment objects only.');
  // A Stripe CLI listener can forward unrelated test-account activity. Only this run's own objects
  // count: its paid checkout, and a refund of its own charge (Stripe copies the run's PaymentIntent
  // metadata onto the charge), which is recorded like a live refund for human review.
  if(!['checkout.session.completed','checkout.session.async_payment_succeeded','charge.refunded'].includes(e.type)||s.metadata?.wkys_acceptance_run!==env.WKYS_ACCEPTANCE_RUN)return reply({ok:true});
 }
 if(['charge.refunded','charge.dispute.created','charge.dispute.closed','checkout.session.expired','checkout.session.async_payment_failed'].includes(e.type)){
  need(typeof e.id==='string'&&/^evt_[A-Za-z0-9]+$/.test(e.id)&&typeof s?.id==='string',400,'Invalid event.');await rpc(call,'spry_record_payment_exception',{p_event:e.id,p_type:e.type,p_object:s.id,p_intent:typeof s.payment_intent==='string'?s.payment_intent:null,p_order:uuid.test(s.metadata?.order_id||'')?s.metadata.order_id:null});
  // A full refund (Stripe sets refunded only then) also ends the buyer's "being checked" hold. A database without
  // that function yet (404) keeps today's behaviour; any other failure is thrown so Stripe sends the event again.
  if(live&&e.type==='charge.refunded'&&s.refunded===true)try{await rpc(call,'spry_close_refunded_payment',{p_intent:typeof s.payment_intent==='string'?s.payment_intent:null});}catch(error){if(error?.provider?.status!==404)throw error;}
  return reply({ok:true});
 }
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(e.type))return reply({ok:true});
 if(e.type==='checkout.session.completed'&&s?.amount_total===0&&complimentaryPaymentStatus(s)){
  need(uuid.test(s.metadata?.order_id||'')&&s.client_reference_id===s.metadata.order_id&&sessionIdMatches(s.id,live)&&/^evt_[A-Za-z0-9]+$/.test(e.id||''),400,'Invalid complimentary Checkout.');
  const order=await one(call,'spry_orders',q(s.metadata.order_id));
  const contact=order?await one(call,'spry_contacts',q(order.contact_id)):null;
  const fresh=await remote('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(s.id),{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
  verifiedComplimentaryBlueprintSession(fresh,order,contact,live);
  need(fresh.id===s.id&&fresh.metadata?.blueprint_test_promotion_id===env.SPRY_BLUEPRINT_TEST100_PROMOTION_ID&&order.blueprint_test_promotion_id===env.SPRY_BLUEPRINT_TEST100_PROMOTION_ID&&blueprintPromotionEnabled(env),409,'Complimentary redemption requires reconciliation.');
  const outcome=await rpc(call,'spry_apply_blueprint_test_promotion',{p_order:order.id,p_session:s.id,p_email:contact.email,p_promotion:order.blueprint_test_promotion_id,p_event:e.id});
  need(outcome?.state==='applied'&&uuid.test(outcome.workspace||''),409,'Complimentary redemption requires reconciliation.');
  const current=await one(call,'spry_contacts',{client_id:'eq.'+outcome.workspace});if(current)await invite(env,call,current);
  return reply({ok:true});
 }
 if(e.type==='checkout.session.completed'&&s?.payment_status==='unpaid')return reply({ok:true});
 // Money taken and then refused for good is recorded once, so a person is told. The refusal is still thrown:
 // Stripe keeps retrying, and a cause fixed meanwhile still fulfils.
 try{return await applyPaidSession(env,call,e,s,live);}catch(refused){if(live)await recordRefusedPayment(env,call,s,refused);throw refused;}
}
// A refusal that will not change by itself: our own 400 or 409, or the database's (PostgREST answers a raise with
// 400 and a constraint with 409). A lock, an outage or a failed Stripe read is 5xx: retried, never recorded.
function refusedForGood(env,error){const provider=error?.provider;if(provider&&provider.host!==new URL(env.SPRY_SUPABASE_URL).hostname)return false;return [400,409].includes(provider?provider.status:error?.status);}
async function recordRefusedPayment(env,call,s,error){
 if(!refusedForGood(env,error)||s?.payment_status!=='paid'||!sessionIdMatches(s.id,true)||!Number.isSafeInteger(s.amount_total)||s.amount_total<=0)return;
 const order=uuid.test(s.metadata?.order_id||'')?s.metadata.order_id:null;
 try{
  const state=await rpc(call,'spry_record_refused_payment',{p_order:order,p_session:s.id,p_amount:s.amount_total,p_intent:/^pi_[A-Za-z0-9]+$/.test(s.payment_intent||'')?s.payment_intent:null,p_reason:error.provider?error.provider.reason||'database error '+(error.provider.db||error.provider.status):error.message});
  if(state==='recorded'&&order)await expireKnownHeldCheckout(call,env,order,s.id);
 // Not recorded this time: the caller still throws the refusal, so Stripe sends the event again.
 }catch(failure){console.error('WKYS_PAID_REFUSAL_UNRECORDED',String(failure?.message||'').slice(0,80));}
}
async function applyPaidSession(env,call,e,s,live){
 need(s?.livemode===live&&s?.payment_status==='paid'&&s.currency==='usd'&&uuid.test(s.metadata?.order_id||'')&&s.client_reference_id===s.metadata.order_id&&emailOK(s.customer_details?.email)&&sessionIdMatches(s.id,live)&&Number.isSafeInteger(s.amount_total)&&s.amount_total>0&&/^pi_[A-Za-z0-9]+$/.test(s.payment_intent||'')&&/^evt_[A-Za-z0-9]+$/.test(e.id||''),400,'Unverified payment.');
 // Disposable stack only (live===false needs the in-process acceptance capability): Blueprint $1,500, credited upgrade $8,500, direct $10,000.
 if(!live)need(ACCEPTANCE_TEST_AMOUNTS.includes(s.amount_total)&&acceptanceEmail(env,s.customer_details.email),400,'Isolated payment amount mismatch.');
 if(s.amount_total>=2500000){
  const o=await one(call,'spry_orders',q(s.metadata.order_id));
  need(o?.p4_partnership_request_id&&o.amount===s.amount_total&&o.stripe_session===s.id,409,'Partnership payment requires exact bound order.');
  const c=await one(call,'spry_contacts',q(o.contact_id));need(c,409,'Partnership contact missing.');
  const fresh=await remote('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(s.id),{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
  paidPartnershipEvidence(fresh,s,o,c);
 }
 if(s.amount_total===150000||(s.amount_total===REFERRAL_BLUEPRINT_AMOUNT_CENTS&&(REFERRAL_CODE_RE.test(s.metadata?.referral_code||'')||s.metadata?.referral_code===CHARLESTON100_CODE))||(s.amount_total===GIFT150_BLUEPRINT_AMOUNT_CENTS&&s.metadata?.referral_code===GIFT150_CODE)){
  const fresh=await remote('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(s.id),{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
  paidBlueprintEvidence(fresh,s,live,live?null:env.WKYS_ACCEPTANCE_RUN);
  // US-only billing (PD31): read from Stripe's fresh session, never the event body; refused = refunded in full, never applied.
  if(!billingCountryAllowed(fresh)){await refundOutsideUS(env,fresh,remote);await sendNonUsRefundNotice(env,fresh,remote);return reply({ok:true,refused:'billing_outside_us'});}
 }
 // A payment whose amount is not the order's is never dropped: the database refuses it, then it is recorded
 // once (the founder is told) and a known price goes ahead.
 const apply=()=>rpc(call,live?'spry_apply_p0_checkout_event':'spry_acceptance_apply_p0_checkout_event',{p_order:s.metadata.order_id,p_session:s.id,p_amount:s.amount_total,p_email:s.customer_details.email,p_intent:s.payment_intent,p_event:e.id});
 let outcome;
 try{outcome=await apply();}catch(refused){
  const o=live&&s.amount_total<2500000?await one(call,'spry_orders',q(s.metadata.order_id)):null;
  if(o?.kind!=='assessment'||o.amount===s.amount_total)throw refused;
  if(await rpc(call,'spry_settle_checkout_amount',{p_order:s.metadata.order_id,p_session:s.id,p_amount:s.amount_total,p_code:s.metadata.referral_code||null,p_intent:s.payment_intent})==='recorded'){if(live)await expireKnownHeldCheckout(call,env,s.metadata.order_id,s.id);return reply({ok:true});}
  outcome=await apply();
 }
 if(outcome?.state==='held'){if(live&&outcome.reason!=='canceled_order')await expireKnownHeldCheckout(call,env,s.metadata.order_id,s.id);return reply({ok:true});}
 need(outcome?.state==='applied'&&uuid.test(outcome.workspace||''),409,'Payment requires reconciliation.');
 const contact=await one(call,'spry_contacts',{client_id:'eq.'+outcome.workspace});if(contact)await invite(env,call,contact);return reply({ok:true});
}
const refusal=e=>e instanceof HttpError?{error:e.message,status:e.status}:{error:'Unable to complete this request. Contact your concierge.',status:502};
export async function onRequest({request,env,params,waitUntil}){try{need(enabled(env),503,'Online assessment is not open yet. Please use the general inquiry form.');const path=Array.isArray(params.path)?params.path.join('/'):params.path;const method=request.method;const u=new URL(request.url);need(acceptanceRoute(env,path,method,u.origin),404,'Unavailable in isolated checkout acceptance.');const call=db(env);need(['GET','POST'].includes(method),405,'Method not allowed.');if(['automation/tick','automation/notifications'].includes(path)&&method==='POST'){need(env.SPRY_AUTOMATION_ENABLED==='true'&&typeof env.SPRY_AUTOMATION_TOKEN==='string'&&env.SPRY_AUTOMATION_TOKEN.length>=32,503,'Automation disabled.');need(request.headers.get('Authorization')==='Bearer '+env.SPRY_AUTOMATION_TOKEN,403,'Automation access denied.');const notices=()=>notificationTick(env,call,{assessmentOnly:env.SPRY_FULFILLMENT_ENABLED!=='true'});if(path==='automation/notifications'){let urgent;try{urgent=(await urgentTick(env,call)).state||'idle';}catch(e){urgent='failed';console.error('BLUEPRINT_URGENT_FAILED',String(e?.message||'').slice(0,60));}return reply({...(await drainNotices(notices)),urgent_state:urgent});}if(u.searchParams.has('probe_hold_s')){const hold=async()=>{await probeHold(u.searchParams.get('probe_hold_s'));return reply({processed:false,state:'idle',probe:true});};return u.searchParams.get('plain')==='1'?await hold():heartbeat(hold);}const run=async()=>{let notificationState;if(u.searchParams.get('lane')!=='business'){try{const n=await notices();notificationState=n.state||'idle';}catch{notificationState='failed';}}let routingState;if(conversionEnabled(env)){try{routingState=(await routeExceptions(env,call)).state;}catch{routingState='failed';console.error('P3_AUTO_ROUTING_FAILED');}}let digestState;if(conversionEnabled(env)){try{const d=await recordOwnerDigest(env,call);digestState=d.saved?'saved':'unchanged_or_paused';await maintainExperiment(env,call);}catch{digestState='failed';console.error('P3_OWNER_DIGEST_FAILED');}}let scheduledReleaseState;try{await rpc(call,'spry_blueprint_release_due',{});scheduledReleaseState='ok';}catch(e){scheduledReleaseState='failed';console.error('WKYS_SCHEDULED_RELEASE_FAILED',String(e?.message||'').slice(0,80));}let retentionState;if(u.searchParams.get('lane')==='business'){try{retentionState=await retentionSweep(call);}catch{retentionState='failed';console.error('WKYS_RETENTION_FAILED');}}let autorevState;if(u.searchParams.get('lane')==='business'){try{autorevState=(await autorevTick(env,call)).state;}catch(e){autorevState='failed';console.error('WKYS_AUTOREV_FAILED',String(e?.message||'').slice(0,80));}}let flagReadState;if(u.searchParams.get('lane')==='business'){try{flagReadState=await weeklyFlagRead(call);}catch(e){flagReadState='failed';console.error('WKYS_FLAG_READ_FAILED',String(e?.message||'').slice(0,80));}}const respond=r=>reply({...r,...(scheduledReleaseState===undefined?{}:{scheduled_release_state:scheduledReleaseState}),...(retentionState===undefined?{}:{retention_state:retentionState}),...(autorevState===undefined?{}:{autorev_state:autorevState}),...(flagReadState===undefined?{}:{flag_read_state:flagReadState}),...(routingState===undefined?{}:{routing_state:routingState}),...(digestState===undefined?{}:{digest_state:digestState}),...(notificationState===undefined?{}:{notification_state:notificationState})});const ops=env.SPRY_COMMERCIAL_ENABLED==='true'?await one(call,'spry_automation_settings',{id:'eq.true'}):null;if(ops&&!ops.paused&&ops.email_enabled){
 const stale=await one(call,'spry_contacts',{invite_status:'eq.sending',invite_updated_at:'lt.'+new Date(Date.now()-300000).toISOString(),order:'invite_updated_at.asc,id.asc'});
 if(stale)await invite(env,call,stale,true);
 const pending=await rpc(call,'spry_next_paid_invitation',{});
 if(pending?.id){const result=await invite(env,call,pending);if(['sent','needs_review'].includes(result))return respond({processed:true,state:result==='sent'?'done':'needs_review'});}
 }const r=await tick(env,call);return respond(!r.processed&&env.SPRY_COMMERCIAL_ENABLED==='true'?await commercialTick(env,call):r);};return heartbeat(run);}if(env.SPRY_COMMERCIAL_ENABLED==='true'){const result=await publicCommercial(env,call,request,path);if(result)return result;}if(method==='POST'&&path!=='webhook')need(request.headers.get('Origin')===u.origin,403,'Invalid origin.');let b={};if(method==='POST'){const raw=await boundedText(request,path.startsWith('admin/blueprints/')?720000:120000).catch(e=>{throw e instanceof HttpError&&e.status===413&&path==='assessment'?new HttpError(413,TOO_LONG_TO_SAVE):e;});if(path==='webhook')return await paymentWebhook(env,call,raw,request.headers.get('Stripe-Signature'));try{b=JSON.parse(raw)}catch{throw new HttpError(400,'Invalid JSON.');}need(b&&typeof b==='object'&&!Array.isArray(b),400,'Invalid body.');}
 // One-press Blueprint link: the token arrives in a POST body (it lives in the URL fragment, never a query). 256-bit random, hashed, single use, 24 h; no publicRate scope exists for it and guessing is infeasible.
 if(path==='open-link'&&method==='POST'){const out=await redeemOpenLink(env,call,b.token,{acceptable:e=>acceptanceEmail(env,e)});return reply(out.state==='ok'?{state:'ok',access_token:out.access_token,expires_in:out.expires_in}:{state:out.state,...(out.email?{email:out.email}:{})});}
 // The sign-in email's backup code (walk 20 Dec 2026: the email offered a code the client page had no box for).
 if(path==='email-code'&&method==='POST'){need(emailOK(b.email),400,'Enter a valid email.');const code=String(b.code||'').replace(/\s+/g,'');need(/^\d{6}$/.test(code),400,'Enter the 6-digit code from the email.');await publicRate(env,request,'email_login',call);const base=env.SPRY_SUPABASE_URL.replace(/\/$/,'');const key=env.SPRY_SUPABASE_PUBLISHABLE_KEY;need(key,503,'Email login is not configured.');need(acceptanceEmail(env,b.email),403,'Isolated email scope mismatch.');const email=b.email.trim().toLowerCase();let data=null;try{data=await remote(base+'/auth/v1/verify',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,token:code,type:'email'})});}catch{data=null;}need(typeof data?.access_token==='string'&&String(data.user?.email||'').toLowerCase()===email,401,'That code did not work. Each code works once and expires after 1 hour. Request a new sign-in email.');return reply({access_token:data.access_token,expires_in:Number(data.expires_in)||3600});}
 if(path==='email-login'&&method==='POST'){need(emailOK(b.email),400,'Enter a valid email.');await publicRate(env,request,'email_login',call);const base=env.SPRY_SUPABASE_URL.replace(/\/$/,'');const key=env.SPRY_SUPABASE_PUBLISHABLE_KEY;const redirect=env.SPRY_CLIENT_RETURN_URL;need(key&&returnURLAllowed(env,redirect),503,'Email login is not configured.');need(acceptanceEmail(env,b.email),403,'Isolated email scope mismatch.');const email=b.email.trim().toLowerCase();let createUser=false;try{createUser=directEnabled(env)&&b.direct_transformation===true; if(!createUser&&procurementEnabled(env)&&b.corporate_request===true)createUser=true; if(!createUser)createUser=await paidRecoveryEligible(call,email);if(!createUser&&env.SPRY_COMMERCIAL_ENABLED==='true'&&env.SPRY_CHECKOUT_ENABLED==='true')createUser=!!await pendingGuestCheckout(call,email);}catch{/* fail closed on eligibility lookup; existing accounts may still sign in */}await sendSignInCode(env,email,redirect,createUser);return reply({ok:true});}
 if(path==='corporate-request/availability'&&method==='GET')return reply({enabled:procurementEnabled(env),orders_issued_automatically:false,...(partnershipIntakeEnabled(env)?{partnership_intake:true}:{}),...(partnershipQuoteEnabled(env)?{partnership_quote:true}:{}),...(partnershipSigningEnabled(env)?{partnership_signing:true}:{})});
 if(path==='diagnostic-reuse-availability'&&method==='GET')return reply({enabled:diagnosticReuseEnabled(env),revocation_enabled:diagnosticReuseEnabled(env)&&env.SPRY_DIAGNOSTIC_REVOCATION_ENABLED==='true'});
 if(path==='diagnostic-revoke'&&method==='POST'){await publicRate(env,request,'capture',call);return reply(await revokeDiagnosticCode(env,call,b));}
 if(path==='sample-followup/availability'&&method==='GET')return reply({enabled:sampleEngagementEnabled(env)});
 if(path==='sample-followup'&&method==='POST'){
  need(sampleEngagementEnabled(env),503,'Sample follow-up is not open.');const sample=cleanSampleRequest(b);const context=cleanAcquisitionContext(b.acquisition_context);await publicRate(env,request,'capture',call);
  const cid=await capture(env,{id:b.id,email:b.email,name:b.name,company:'',consent:b.consent,marketing:b.marketing,'bot-field':b['bot-field'],acquisition_context:context,attribution:b.attribution},'profile',null,sample);
  const event=await one(call,'spry_contact_events',{id:'eq.'+b.id,contact_id:'eq.'+cid,kind:'eq.profile'});need(event?.payload?.sample_engagement?.kind===sample.kind&&event.payload.sample_engagement.case===sample.case,409,'Sample reference changed. Request a fresh follow-up.');
  const contact=await one(call,'spry_contacts',q(cid));if(contact){try{await optin(env,call,contact);}catch{/* no confirmation means no promotion */}}return reply({ok:true});
 }
 if(path==='profile'&&method==='POST'){need(Array.isArray(b.goals)&&b.goals.length>0&&b.goals.length<=8&&b.goals.every(v=>text(v,120))&&(['beginner','intermediate','advanced'].includes(b.level)||(b.diagnostic?.tool==='discover'&&b.level==='unknown'))&&['30','90'].includes(b.duration),400,'Complete your readiness profile.');await publicRate(env,request,'capture',call);const reuse=await prepareDiagnosticReuse(env,b);const cid=await capture(env,b,'profile',reuse);if(reuse){const event=await one(call,'spry_contact_events',{id:'eq.'+b.id,contact_id:'eq.'+cid,kind:'eq.profile'});need(event?.payload?.diagnostic_reuse?.proof_hash===reuse.proof_hash,409,'Diagnostic reference changed. Generate fresh results.');}if(env.SPRY_COMMERCIAL_ENABLED==='true'&&b.marketing===true){const c=await one(call,'spry_contacts',q(cid));if(c){try{await optin(env,call,c);}catch{/* consent invitation recorded but not confirmed; do not interrupt capture */}}}return reply({ok:true,...(reuse?{diagnostic_reuse_saved:true}:{})});}
 if(path==='direct-checkout'&&method==='POST'){
  need(checkoutReady(env),503,'Online purchase is not open.');need(acceptanceEmail(env,b.email)&&(!isLocalAcceptance(env)||b.marketing!==true),403,'Isolated checkout scope mismatch.');
  const cfg=await config(call);need(cfg?.checkout_terms_required===true,503,'Approved purchase agreement required.');
  const terms=await latestAgreement(call,'assessment');need(terms&&b.terms_accept===true&&b.terms_id===terms.id,409,'Review and accept the current agreement.');
  purchaserFrom(b);await publicRate(env,request,'checkout',call);
  need(typeof b.checkout_recovery_token==='string'&&/^[0-9a-f]{64}$/.test(b.checkout_recovery_token),400,'Enable browser storage and reload to start checkout.');
  const id=await capture(env,{...b,goals:[],level:null,duration:null},'profile');
  const c=await one(call,'spry_contacts',q(id));need(c,502,'Contact not recorded.');
  if(b.marketing===true){try{await optin(env,call,c);}catch{}}
  return await checkout(env,call,{...c,name:b.name.trim()},'assessment',u.origin,null,{body:b,actor:null,proposal:''},b.checkout_recovery_token,b.referral_code||b.discount_code);
 }
 if(path==='checkout'&&method==='POST'){need(checkoutReady(env),503,'Online purchase is not open.');need(Array.isArray(b.goals)&&b.goals.length>0&&b.goals.length<=8&&b.goals.every(v=>text(v,120))&&(['beginner','intermediate','advanced'].includes(b.level)||(b.diagnostic?.tool==='discover'&&b.level==='unknown'))&&['30','90'].includes(b.duration),400,'Complete your readiness profile.');purchaserFrom(b);await publicRate(env,request,'checkout',call);need(typeof b.checkout_recovery_token==='string'&&/^[0-9a-f]{64}$/.test(b.checkout_recovery_token),400,'Enable browser storage and reload to start checkout.');const id=await capture(env,b,'profile');const c=await one(call,'spry_contacts',q(id));need(c,502,'Contact not recorded.');if(env.SPRY_COMMERCIAL_ENABLED==='true'&&b.marketing===true){try{await optin(env,call,c);}catch{/* capture remains durable; no marketing until confirmed */}}return await checkout(env,call,c,'assessment',u.origin,null,env.SPRY_COMMERCIAL_ENABLED==='true'?{body:b,actor:null,proposal:''}:null,b.checkout_recovery_token,b.referral_code||b.discount_code);}
 if(path==='terms'&&method==='GET'&&env.SPRY_COMMERCIAL_ENABLED==='true'){const cfg=await config(call);const kind=u.searchParams.get('kind');need(['assessment','implementation'].includes(kind),400,'Invalid agreement kind.');const t=cfg?.checkout_terms_required?await latestAgreement(call,kind):null;return reply({required:!!cfg?.checkout_terms_required,terms:t?{id:t.id,version:t.version,body:t.body}:null,checkout_enabled:!!t&&checkoutReady(env)&&(kind!=='assessment'||await blueprintWriterReady(env,call))});}
 if(path==='direct-transformation/availability'&&method==='GET')return reply({enabled:directEnabled(env),order_enabled:directOrderEnabled(env),signing_enabled:directOrderEnabled(env)&&env.SPRY_DIRECT_TRANSFORMATION_SIGNING_ENABLED==='true',checkout_enabled:directOrderEnabled(env)&&env.SPRY_DIRECT_TRANSFORMATION_SIGNING_ENABLED==='true'&&env.SPRY_DIRECT_TRANSFORMATION_CHECKOUT_ENABLED==='true'&&env.SPRY_CHECKOUT_ENABLED==='true'});
 const {user,founder,userCall}=await account(env,request,call);
 if(path==='partnership-signing'&&(method==='GET'||method==='POST')){if(method==='POST')await publicRate(env,request,'checkout',call);const result=await partnershipSigning(env,call,user,method,method==='GET'?{id:u.searchParams.get('id'),hash:u.searchParams.get('hash')}:b);if(result.order&&result.contact)return await checkout(env,call,result.contact,'implementation',u.origin,result.order);return result instanceof Response?result:reply(result);}
 if(path==='corporate-request'&&(method==='GET'||method==='POST')){
  need(procurementEnabled(env),404,'Corporate purchasing request unavailable.');
  need(user?.email_confirmed_at&&user.is_anonymous!==true&&emailOK(user.email),403,'Verify your business email first.');
  if(method==='GET'){const base='id,company,offer,scope,status,revision,created_at,decision_note';const enabled=partnershipQuoteEnabled(env);const rows=await rest(call,'spry_corporate_requests',{user_id:'eq.'+user.id,order:'created_at.desc',select:base+(enabled?',p4_quote,p4_quote_hash,p4_quote_state,p4_quote_response_at':''),limit:'50'});return reply({requests:rows.map(r=>{const {p4_quote,p4_quote_hash,p4_quote_state,p4_quote_response_at,...safe}=r;return {...safe,...(enabled?{quote:quoteCustomerView(r)}:{})};})});}
  if(b.action==='partnership_quote_response'){need(partnershipQuoteEnabled(env),404,'Partnership proposals unavailable.');await publicRate(env,request,'capture',call);return reply(await respondPartnershipQuote(call,user,b));}
  await publicRate(env,request,'capture',call);
  const v=validateProcurement(partnershipIntakeEnabled(env)&&b.offer==='partnership'?{...b,objective:partnershipObjective(b)}:b,user);
  const existing=await one(call,'spry_corporate_requests',{id:'eq.'+v.id});
  if(existing){need(existing.user_id===user.id&&existing.email===v.email&&existing.company===v.company&&existing.offer===v.offer&&existing.scope===v.scope&&existing.purchase_role===v.purchase_role&&existing.objective===v.objective,409,'Request identity conflict.');return reply({id:existing.id,status:existing.status,submitted:true,invoice_issued:false});}
  const added=await rest(call,'spry_corporate_requests',{},'POST',{...v,status:'pending'});
  need(added?.length===1&&added[0].id===v.id,409,'Request not confirmed; check your existing request before retrying.');
  return reply({id:v.id,status:'pending',submitted:true,invoice_issued:false});
 }
 if(path==='admin/corporate-requests'&&(method==='GET'||method==='POST')){
  need(procurementEnabled(env)&&founder&&(await config(call))?.founder_mfa_required===true&&await rpc(userCall,'spry_founder_session_allowed',{}),403,'Founder MFA required for procurement decisions.');
  if(method==='GET')return reply({requests:await rest(call,'spry_corporate_requests',{order:'created_at.desc',select:'id,email,company,offer,scope,purchase_role,objective,status,revision,created_at,reviewed_at,decision_note'+(partnershipQuoteEnabled(env)?',p4_quote,p4_quote_hash,p4_quote_state,p4_quote_response_at':''),limit:'100'}),no_invoices_issued:true});
  if(b.action==='partnership_quote_issue'||b.action==='partnership_quote_withdraw'){need(partnershipQuoteEnabled(env),404,'Partnership proposals unavailable.');return reply(await (b.action==='partnership_quote_issue'?issuePartnershipQuote(call,user,b):withdrawPartnershipQuote(call,user,b)));}
  let decision=validateProcurementDecision(b);
  if(partnershipIntakeEnabled(env)){const requestRow=await one(call,'spry_corporate_requests',{id:'eq.'+decision.p_id});need(requestRow,404,'Request not found.');decision=partnershipReview(b,requestRow);}
  need(await rpc(call,'spry_review_corporate_request',{...decision,p_actor:user.id})===true,409,'Review changed; refresh before deciding.');
  return reply({ok:true,invoice_issued:false});
 }
 // "Invoice paid" (her ask 27 Dec 2026): off unless the switch is set; same founder and MFA check as the other founder money decisions.
 if(path==='admin/invoice-paid'&&method==='POST'){need(env.SPRY_INVOICE_PAID_ENABLED==='true',404,'Invoice orders are switched off.');
  need(founder&&(await config(call))?.founder_mfa_required===true&&await rpc(userCall,'spry_founder_session_allowed',{}),403,'Founder MFA required.');
  return reply(await invoicePaid(env,call,user.id,b,{request:remote,expire:expireHeldCheckout,invite}));}
 if(path==='direct-transformation/signing'){need(directOrderEnabled(env),404,'Direct signing unavailable.');if(method==='POST')await publicRate(env,request,'checkout',call);const result=await directSigning(env,call,user,method,b);if(result instanceof Response)return result;if(result.order)return await checkout(env,call,result.contact,'implementation',u.origin,result.order);return reply(result);}
 if(path==='direct-transformation/order'){need(directOrderEnabled(env),404,'Direct order authorization unavailable.');if(method==='POST')await publicRate(env,request,'checkout',call);return await directOrder(call,user,method,b);}
 if(path==='direct-transformation'){need(directEnabled(env),404,'Direct intake unavailable.');if(method==='POST')await publicRate(env,request,'capture',call);return await directCustomer(call,user,method,b);}
 if(path==='admin/direct-transformation'){need(directEnabled(env),404,'Direct intake unavailable.');need(founder&&(await config(call))?.founder_mfa_required===true&&await rpc(userCall,'spry_founder_session_allowed',{}),403,'Founder MFA required.');return await directFounder(call,user,method,b.id||u.searchParams.get('id'),b);}
 if(path==='checkout-recovery'&&method==='POST'){need(checkoutReady(env),503,'Online checkout is not open.');need(acceptanceEmail(env,user.email),403,'Isolated account scope mismatch.');await publicRate(env,request,'checkout',call);return reply(await rebindGuestCheckout(call,user,b.checkout_recovery_token));}
 if(path==='claim'&&method==='POST'){need(user.email_confirmed_at&&user.is_anonymous!==true&&emailOK(user.email)&&acceptanceEmail(env,user.email),403,'Verify your email before claiming a workspace.');await rpc(call,'spry_claim_workspace',{p_user:user.id});return reply({ok:true});}
 if(path.startsWith('admin/')){need(founder,403,'Founder access required.');if(env.SPRY_COMMERCIAL_ENABLED==='true'){need(await rpc(userCall,'spry_founder_session_allowed',{}),403,'Founder MFA required.');if(path.startsWith('admin/signwell')||['admin/commercial/contracts','admin/commercial/agreement','admin/commercial/agreement-preview'].includes(path))need((await config(call))?.founder_mfa_required===true,403,'Enable founder MFA before using Contracts Center.');if(path==='admin/signwell/verify'&&method==='POST'){need(uuid.test(b.id||''),400,'Invalid signature request.');const row=await one(call,'spry_external_signatures',q(b.id));if(row?.acceptance_id){const result=await verifyImplementation(env,call,row);return reply({id:row.id,state:result.state,verified:result.state==='completed'});}}if(path.startsWith('admin/signwell'))return signwellAdmin(env,call,path,method,b,user);if(path==='admin/concierge-workload'&&method==='POST'){
 need(env.SPRY_CONCIERGE_WORKLOAD_ENABLED==='true',503,'Workload logging disabled.');
 need(uuid.test(b.id||'')&&typeof b.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(b.day)&&['presales_call','presales_followup','strategy_consultation','exception'].includes(b.category)&&Number.isInteger(b.minutes)&&b.minutes>=1&&b.minutes<=720,400,'Invalid workload entry.');
 return reply(await rpc(call,'spry_log_concierge_workload',{p_id:b.id,p_actor:user.id,p_day:b.day,p_category:b.category,p_minutes:b.minutes}));
 }if(path==='admin/conversion/measurement'){need((await config(call))?.founder_mfa_required===true,403,'Enable founder MFA before accessing measurement.');return reply(await measurementAdmin(env,call,userCall,user,method,b));}if(path==='admin/conversion/experiment'){need((await config(call))?.founder_mfa_required===true,403,'Enable founder MFA before accessing experiment controls.');return reply(await experimentAdmin(env,call,user,method,b));}if(path==='admin/conversion'&&method==='GET'){need((await config(call))?.founder_mfa_required===true,403,'Enable founder MFA before accessing private conversion metrics.');return reply(await ownerDigest(env,call));}if(path==='admin/growth'&&method==='GET'){const summary=await rpc(call,'spry_growth_summary',{});let acquisition=null;if(env.SPRY_ACQUISITION_ATTRIBUTION_ENABLED==='true'){try{acquisition=await rpc(call,'spry_acquisition_summary',{});}catch{}}let engagement=null;if(sampleEngagementEnabled(env)){try{engagement=await rpc(call,'spry_p2_engagement_summary',{});}catch{}}let concierge=null;try{concierge=await rpc(call,'spry_concierge_summary',{});}catch{}const concierge_metrics=await conciergeAnalytics(env);let concierge_workload=null; if(env.SPRY_CONCIERGE_WORKLOAD_ENABLED==='true'){try{concierge_workload=await rpc(call,'spry_concierge_workload_summary',{});}catch{}} let scheduled_appointments=null;if(env.SPRY_CAL_ENABLED==='true'){try{scheduled_appointments=await rpc(call,'spry_cal_scheduled_summary',{});}catch{}}return reply({...summary,acquisition,acquisition_observations:acquisitionObservations,acquisition_engagement:engagement,concierge,concierge_metrics,concierge_workload,scheduled_appointments});}if(path.startsWith('admin/ai-providers')){const r=await modelProviderAdmin({path,method,body:b,ownerRpc:(name,args)=>rpc(userCall,name,args),serviceRpc:call,env,user});return reply(r);}if(path.startsWith('admin/blueprints')){const run=()=>blueprintFounder({path,method,body:b,query:u.searchParams,ownerRpc:(name,args)=>rpc(userCall,name,args),serviceRpc:call,env,user});if(method==='POST'&&FOUNDER_LONG_CALLS.includes(path))return longReply(run,{refusal});const r=await run();return r instanceof Response?r:reply(r);}if(path.startsWith('admin/assessment-exceptions'))return await assessmentExceptions(call,path,method,b,user,userCall,env,u.searchParams);if(path==='admin/commercial/implementation-reconciliation'){need((await config(call))?.founder_mfa_required===true,403,'Enable founder MFA before reconciling implementation orders.');if(method==='GET')return reply({...await implementationReconciliation(call,u.searchParams.get('order_id')),final_cancellation_available:env.SPRY_IMPLEMENTATION_CANCELLATION_ENABLED==='true'});if(method==='POST'){if(b.action==='finalize_cancellation')return reply(await finalizeImplementationCancellation(env,call,b,user.id));need(b.action===undefined||b.action==='expire_checkout',400,'Unknown reconciliation action.');return reply(await expireImplementationCheckout(env,call,b,user.id));}throw new HttpError(405,'Unsupported method.');}if(path.startsWith('admin/commercial/privacy-'))return reply(await privacyControls({path,method,body:b,query:u.searchParams,ownerRpc:(name,args)=>rpc(userCall,name,args),call,env,user}));if(['admin/commercial/order-financials','admin/commercial/order-notice','admin/commercial/order-refund','admin/commercial/dispute-packet'].includes(path)){return await orderFinancialsAdmin({env,call,userCall,path,method,query:u.searchParams,body:b,user});}if(path.startsWith('admin/commercial')){const result=await adminCommercial(env,call,path,method,b,user);if(result)return result;throw new HttpError(404,'Unknown commercial action.');}}
 if(path.startsWith('admin/automation')){need(env.SPRY_AUTOMATION_ENABLED==='true',503,'Automation disabled.');
 if(path==='admin/automation/payment-holds'){
 need(await rpc(userCall,'spry_assessment_reconciliation_allowed',{}),403,'Founder MFA required.');
 if(method==='GET'){
 const offset=Number(u.searchParams.get('offset')||0);
 need(Number.isSafeInteger(offset)&&offset>=0&&offset<=100000,400,'Invalid offset.');
 const holds=await rest(call,'spry_payment_exceptions',{event_type:'in.(checkout.rotation_paid_hold,checkout.canceled_paid_hold)',order:'created_at.desc,event_id.asc',limit:'21',offset:String(offset)});
 const items=await Promise.all(holds.slice(0,20).map(async h=>{const history=await rest(call,'spry_payment_hold_reviews',{event_id:'eq.'+h.event_id,order:'created_at.asc,request_id.asc',limit:'1000'});return {...h,history,history_truncated:history.length===1000};}));
 return reply({items,previous_offset:offset>=20?offset-20:null,next_offset:holds.length>20?offset+20:null});
 }
 if(method==='POST'){
 need(uuid.test(b.request_id||'')&&/^evt_[A-Za-z0-9]+$/.test(b.event_id||'')&&Number.isSafeInteger(b.expected)&&b.expected>=0&&b.expected<1000&&['reviewed','escalated','provider_evidence_recorded'].includes(b.outcome)&&text(b.note,1000)&&b.note.trim().length>=20,400,'Invalid hold review.');
 await rpc(userCall,'spry_record_payment_hold_review',{p_request:b.request_id,p_event:b.event_id,p_expected:b.expected,p_outcome:b.outcome,p_note:b.note.trim()});
 return reply({ok:true,hold_released:false});
 }
 }
 if(path==='admin/automation'&&method==='GET')return reply({settings:await one(call,'spry_automation_settings',{id:'eq.true'}),jobs:await rest(call,'spry_automation_jobs',{order:'created_at.desc',limit:'100'}),payment_exceptions:await rest(call,'spry_payment_exceptions',{state:'eq.open',order:'created_at.desc',limit:'100'}),payment_holds:await rest(call,'spry_payment_exceptions',{event_type:'in.(checkout.rotation_paid_hold,checkout.canceled_paid_hold)',order:'created_at.desc',limit:'100'})});
 if(path==='admin/automation'&&method==='POST'){need(typeof b.paused==='boolean'&&typeof b.email_enabled==='boolean',400,'Invalid settings.');await patch(call,'spry_automation_settings',{id:'eq.true'},{paused:b.paused,email_enabled:b.email_enabled});await audit(call,'automation_settings',null,user.id);return reply({ok:true});}
 if(path==='admin/automation/payment-review'&&method==='POST'){need(text(b.event_id,255)&&['reviewed','suspended'].includes(b.action)&&text(b.note,2000)&&b.note.trim().length>=5,400,'Provide a reconciliation note.');await rpc(call,'spry_review_payment_exception',{p_event:b.event_id,p_action:b.action,p_note:b.note,p_actor:user.id});return reply({ok:true});}
 if(path==='admin/automation/run'&&method==='POST')return reply(await tick(env,call));
 throw new HttpError(404,'Unknown automation action.');}
if(path==='admin/contacts'&&method==='GET'){const offset=Math.max(0,Math.min(100000,Number(u.searchParams.get('offset'))||0));return reply({contacts:env.SPRY_AUTOMATION_ENABLED==='true'?await rpc(call,'spry_search_contacts',{p_search:(u.searchParams.get('search')||'').slice(0,160),p_stage:stages.includes(u.searchParams.get('stage'))?u.searchParams.get('stage'):'all',p_offset:Math.floor(offset)}):await rest(call,'spry_contacts',{select:'*',order:'created_at.desc,id.asc',limit:'100',offset:String(offset)}),metrics:await rpc(call,'spry_funnel_metrics',{})});}
 const id=b.id||u.searchParams.get('id');need(uuid.test(id||''),400,'Invalid contact.');const c=await one(call,'spry_contacts',q(id));need(c,404,'Contact unavailable.');if(path==='admin/contact'&&method==='GET')return reply({contact:c,events:await rest(call,'spry_contact_events',{contact_id:'eq.'+id,order:'created_at.desc',limit:'100'}),orders:await rest(call,'spry_orders',{contact_id:'eq.'+id}),assessment:c.client_id?await one(call,'spry_assessments',{client_id:'eq.'+c.client_id}):null,draft_hold:c.client_id&&env.SPRY_AUTOMATION_ENABLED==='true'?await draftHold(call,c.client_id).catch(()=>({held:false,unknown:true})):null});
 if(path==='admin/email-preference'&&method==='POST'){need(env.SPRY_AUTOMATION_ENABLED==='true'&&typeof b.opt_out==='boolean',400,'Invalid preference.');await patch(call,'spry_contacts',q(id),{service_email_opt_out:b.opt_out});await audit(call,'service_email_preference',id,user.id);return reply({ok:true});}
 if(path==='admin/contact'&&method==='POST'){need(stages.includes(b.stage)&&text(b.notes,10000),400,'Invalid changes.');await patch(call,'spry_contacts',q(id),{stage:b.stage,notes:b.notes,updated_at:new Date().toISOString()});await audit(call,'contact_edit',id,user.id);return reply({ok:true});}
 need(c.client_id,409,'No paid workspace yet.');const a=await assessment(call,c.client_id);if(path==='admin/invite'&&method==='POST'){const status=await invite(env,call,c,true);need(status==='sent',409,status==='needs_review'?'The invitation and the sign-in link both failed for this address. Check the email address on the contact, then press Invite again.':'No eligible invitation was claimed.');return reply({ok:true,status});}
 if(path==='admin/draft'&&method==='POST'){need(a.status==='submitted'||a.status==='review',409,'Intake not submitted.');need(env.SPRY_AUTOMATION_ENABLED==='true',503,'Durable assessment automation is disabled.');return reply(await enqueueAssessment(call,c.id,user.id));}
 if(path==='admin/draft-resume'&&method==='POST'){need(a.status==='submitted'||a.status==='review',409,'Intake not submitted.');need(env.SPRY_AUTOMATION_ENABLED==='true',503,'Durable assessment automation is disabled.');return reply(await resumeHeldDraft(call,c.id,user.id));}
 if(path==='admin/publish'&&method==='POST')throw new HttpError(409,'Founder editorial release required. Use Blueprint Review Center; direct publication disabled.');
 throw new HttpError(404,'Unknown founder action.');}
 const id=b.client_id||u.searchParams.get('client');const c=await workspace(call,userCall,user,id);if(path==='signwell/archive'&&method==='GET')return customerSignedArchive(env,call,id,user,u.searchParams.get('id'));if(path==='signwell'&&method==='GET')return customerSigning(env,call,id,user.email);if(path==='implementation/kickoff'&&(method==='GET'||method==='POST')){
  const url=calLink(env.SPRY_CAL_KICKOFF_URL);
  need(env.SPRY_CAL_ENABLED==='true'&&env.SPRY_CAL_KICKOFF_ENABLED==='true'&&env.SPRY_COMMERCIAL_ENABLED==='true'&&c.service_tier==='implementation'&&url&&url!==calLink(env.SPRY_CAL_STRATEGY_URL)&&url!==calLink(env.SPRY_CAL_PRESALES_URL),404,'Kickoff scheduling unavailable.');
  if(method==='POST'){need(typeof b.booking_uid==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(b.booking_uid),400,'Check your booking reference.');await publicRate(env,request,'capture',call);}
  const result=await rpc(call,'spry_kickoff_booking',{p_client:id,p_user:user.id,p_uid:method==='POST'?b.booking_uid:null});
  need(result,method==='POST'?409:404,'Kickoff booking unavailable or not verified.');
  return reply({...result,booking_url:url});
 }const a=await assessment(call,id);
 if(path==='assessment/feedback'){if(method==='POST')await publicRate(env,request,'capture',call);return reply(await customerFeedback(env,call,user,id,method,b));}
 if(path==='assessment/cal-confirm'&&method==='POST'){
  need(env.SPRY_CAL_ENABLED==='true'&&a.status==='published',404,'Booking unavailable.');
  need(typeof b.booking_uid==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(b.booking_uid),400,'Check your booking reference.');
  await publicRate(env,request,'capture',call);
  need(await rpc(call,'spry_bind_cal_booking',{p_client:id,p_user:user.id,p_uid:b.booking_uid})===true,409,'Booking could not be confirmed. Check your confirmation and try again.');
  return reply({ok:true});
 }
 if(path==='assessment/cal-status'&&method==='GET'){
  need(env.SPRY_CAL_ENABLED==='true'&&a.status==='published',404,'Booking unavailable.');
  const contact=await one(call,'spry_contacts',{client_id:'eq.'+id});
  need(contact?.email===user.email?.toLowerCase()&&await one(call,'spry_orders',{contact_id:'eq.'+contact.id,kind:'eq.assessment',status:'eq.paid'}),404,'Booking unavailable.');
  const pub=await one(userCall,'spry_assessment_publications',{client_id:'eq.'+id});
  const ownership=pub?await rest(call,'spry_cal_ownership',{contact_id:'eq.'+contact.id,user_id:'eq.'+user.id,publication_at:'eq.'+pub.published_at,select:'uid',limit:'100'}):[];
  const rows=ownership.length?await rest(call,'spry_cal_bookings',{contact_id:'eq.'+contact.id,publication_at:'eq.'+pub.published_at,kind:'eq.strategy',uid:'in.('+ownership.map(o=>o.uid).filter(x=>/^[A-Za-z0-9_-]{1,200}$/.test(x)).join(',')+')',select:'state,starts_at,ends_at,observed_at',order:'observed_at.desc',limit:'20'}):[];
  return reply({bookings:rows});
 }
 if(['assessment/booking-verify','assessment/booking-receipt'].includes(path))throw new HttpError(410,'Legacy scheduling retired. Use Cal.com from your Blueprint.');
 if(path==='assessment/diagnostic-privacy-request'&&method==='POST'){
  need(env.SPRY_DIAGNOSTIC_PRIVACY_REQUEST_ENABLED==='true',404,'Diagnostic privacy requests unavailable.');
  need(a.status!=='intake'&&b.confirm===true,409,'Confirm your request.');
  try{return reply(await rpc(call,'spry_request_diagnostic_privacy',{p_client:id,p_user:user.id}));}
  catch{throw new HttpError(409,'Request unavailable. Contact concierge for privacy assistance.');}
 }
 if(path==='assessment/diagnostic-withdrawal'&&method==='POST'){
  need(env.SPRY_DIAGNOSTIC_WITHDRAWAL_ENABLED==='true',404,'Diagnostic withdrawal unavailable.');
  need(c.service_tier==='assessment'&&a.status==='intake'&&b.confirm===true&&b.revision===a.revision,409,'Confirm withdrawal and reload your intake.');
  let result;try{result=await rpc(call,'spry_withdraw_diagnostic',{p_client:id,p_user:user.id,p_revision:b.revision});}catch{throw new HttpError(409,'Withdrawal unavailable or intake changed. Reload and contact support if needed.');}
  return reply(result);
 }
 if(path==='assessment/diagnostic-reuse'&&method==='POST'){need(c.service_tier==='assessment'&&a.status==='intake',409,'Assessment intake unavailable.');need(b.revision===a.revision,409,'Reload before importing.');return reply(await importDiagnosticReuse(env,call,user,id,b));}
 if(path==='assessment/agreement'&&method==='GET'){
  need(env.SPRY_COMMERCIAL_ENABLED==='true',404,'Agreement receipt unavailable.');
  const contact=await one(call,'spry_contacts',{client_id:'eq.'+id});
  need(contact&&contact.email===user.email?.toLowerCase(),404,'Agreement receipt unavailable.');
  const order=await one(call,'spry_orders',{contact_id:'eq.'+contact.id,kind:'eq.assessment',status:'eq.paid'});
  need(order,404,'Agreement receipt unavailable.');
  const receipt=await one(call,'spry_agreement_acceptances',{order_id:'eq.'+order.id,contact_id:'eq.'+contact.id});
  need(receipt&&receipt.signer_email===contact.email&&uuid.test(receipt.template_id||''),404,'Agreement receipt unavailable.');
  const template=await one(call,'spry_agreement_templates',{...q(receipt.template_id),kind:'eq.assessment'});
  need(template&&typeof template.body==='string'&&await hash(template.body)===template.body_hash,409,'Agreement integrity requires review.');
  return reply({receipt_id:receipt.id,order_id:order.id,version:template.version,accepted_at:receipt.accepted_at,signer_name:receipt.signer_name,signer_email:receipt.signer_email,body:template.body,sha256:template.body_hash});
 }
 if(path==='email-preference'&&method==='POST'){need(env.SPRY_AUTOMATION_ENABLED==='true'&&typeof b.opt_out==='boolean',400,'Invalid preference.');const contact=await one(call,'spry_contacts',{client_id:'eq.'+id});need(contact&&contact.email===user.email?.toLowerCase(),403,'Account owner required.');await patch(call,'spry_contacts',q(contact.id),{service_email_opt_out:b.opt_out});return reply({ok:true});}
 if(path==='signwell'&&method==='GET')return customerSigning(env,call,id,user.email);
 if(path==='signwell/archive'&&method==='GET')return customerSignedArchive(env,call,id,user,u.searchParams.get('id'));
 // PD66 early delete: the buyer's early-delete tick on the download page. The account owner of this
 // verified workspace only, with both confirmations; the same erasure, checks and confirmation email as the founder's
 // on-request delete (server/privacy-controls.mjs deleteFilesNow). A hold, a dispute or a revision in progress refuses.
 if(path==='assessment/early-delete'&&method==='POST'){need(a.status==='published'&&b.saved_files===true&&b.no_revision===true,409,'Confirm that you saved your files and do not need a revision.');
  const owner=await one(call,'spry_contacts',{client_id:'eq.'+id});need(owner&&owner.email===user.email?.toLowerCase(),403,'Account owner required.');
  const r=await deleteFilesNow({call,env,clientId:id,reason:'PD66 early delete: the buyer confirmed the files are saved and no revision is needed',actor:user.id});
  return reply({deleted:r.deleted===true,email_sent:!!r.email_id});}
 // Her asks 20 Dec 2026: the client says what is wrong inside the Blueprint and it reaches the founder at once; several
 // problems in one send; "their ability to tell me about problems should be infinite". The member check, the size limits,
 // the flood guard and whether a free fix still applies all live in the database function (supabase/revision-box-unlimited.sql);
 // nothing the browser sends is trusted for a date, an id or a flag. A page loaded before this change still sends one part.
 if(path==='assessment/revision-request'&&method==='POST'){need(a.status==='published',409,'Your Blueprint has not been delivered yet.');
  const str=x=>typeof x==='string',opt=x=>x===undefined||x===null||typeof x==='string';
  const items=Array.isArray(b.items)?b.items:str(b.part)?[{part:b.part,wrong:b.wrong,instead:b.instead}]:null;
  need(items&&items.length>=1&&items.length<=10&&items.every(i=>i&&typeof i==='object'&&str(i.part)&&str(i.wrong)&&opt(i.instead)),400,'Tell us which part and what is wrong.');
  await publicRate(env,request,'capture',call);
  const r=await rpc(call,'spry_submit_revision_items',{p_client:id,p_user:user.id,p_items:items.map(i=>({part:i.part,wrong:i.wrong,instead:i.instead||''}))});
  need(r&&typeof r==='object',502,'We could not send this just now. Please try again.');
  if(r.ok!==true){const nth=Number.isInteger(r.item)&&items.length>1?` (problem ${r.item})`:'';
   const why={forbidden:[403,'Account owner required.'],invalid:[400,'Check the part and describe what is wrong in at least 10 characters'+nth+'.'],closed:[409,'This Blueprint has no change box. Use the help form below.'],too_many:[429,'You have sent a lot in the last hour. Please wait a little and send the rest.']}[r.reason]||[502,'We could not send this just now. Please try again.'];need(false,why[0],why[1]);}
  return reply({ok:true,items:r.items,free:r.free===true,revision_until:r.revision_until});}
 if(path==='assessment/export'&&method==='GET'){need(a.status==='published',404,'Published assessment unavailable.');
  // PD144: after a database restore nothing is served until the deletion log has been re-applied (server/restore-gate.mjs).
  {const serving=await servingState(call);need(serving!=='refuse',503,'Downloads are paused for a moment. Please try again shortly.');need(serving!=='reload',409,'Please reload the page and try again.');}
  const pub=await one(userCall,'spry_assessment_publications',{client_id:'eq.'+id});const format=u.searchParams.get('format');
  // PD66: 14 days after the latest delivery the files are deleted (supabase/file-deletion-v7.sql); nothing is re-rendered.
  need(!pub?.files_deleted_at,410,'Your files were deleted from the live system; backup copies expire within 7 days. The copy you saved is the only copy we can give you.');
  // Each volume cover and the kit name the buyer's company when they gave one; a failed read only drops the name.
  const contact=['blueprint-pdf','workbook-pdf','personal-workbook-pdf','llm-handoff','llm-handoff-personal','handoff-zip','kit-personal','plan-tracker','plan-tracker-personal','leadership-slides'].includes(format)?await one(call,'spry_contacts',{client_id:'eq.'+id,select:'id,company'}).catch(()=>null):null;
  const preparedFor=enteredName(a.answers)||storedName(pub?.export_json)||coverName(a.answers,contact?.company);
  // The notices in every volume name TEST100 only on a TEST100 order; a paid order omits it, and a failed read keeps it.
  const order=['blueprint-pdf','workbook-pdf','personal-workbook-pdf'].includes(format)&&contact?.id?await one(call,'spry_orders',{contact_id:'eq.'+contact.id,kind:'eq.assessment',status:'eq.paid',select:'blueprint_test_promotion_id,amount'}).catch(()=>null):null;
  const complimentary=order?!!order.blueprint_test_promotion_id:true;
  // What the order paid decides whether the closing page may name the credit figures (blueprint-html.mjs creditSentence).
  const paidCents=complimentary===false?order.amount:null;
  const res=await exportResponse(pub,a.answers,format,{preparedFor,complimentary,render:env.BLUEPRINT_RENDER,build:(data,opts)=>blueprintVolumes(data,{...opts,paidCents})});
  // PD66/PD68: the first download stops the daily reminder and goes into the proof record (no IP stored).
  if(res?.ok)await recordDownload(call,id);
  return res;}
 if(path==='assessment'&&method==='GET'){if(a.status==='published'){const serving=await servingState(call);need(serving!=='refuse',503,'Your Blueprint is paused for a moment. Please try again shortly.');need(serving!=='reload',409,'Please reload the page and try again.');}const pub=await one(userCall,'spry_assessment_publications',{client_id:'eq.'+id});const preference=env.SPRY_AUTOMATION_ENABLED==='true'?await one(call,'spry_contacts',{client_id:'eq.'+id}):null;const paidBpOrder=preference?.id&&preference.email===user.email?.toLowerCase()?await one(call,'spry_orders',{contact_id:'eq.'+preference.id,kind:'eq.assessment',status:'eq.paid',select:'id,amount'}):null;const reuseActive=a.status==='intake'&&env.SPRY_DIAGNOSTIC_WITHDRAWAL_ENABLED==='true'?await rpc(call,'spry_diagnostic_active',{p_client:id,p_user:user.id}):false;
  // The privacy request is offered only to a buyer who imported diagnostic data: the database refuses everyone else.
  // A failed lookup hides it; it never takes the assessment page down.
  const privacyPanel=a.status!=='intake'&&env.SPRY_DIAGNOSTIC_PRIVACY_REQUEST_ENABLED==='true'&&!!(await rest(call,'spry_diagnostic_imports',{client_id:'eq.'+id,user_id:'eq.'+user.id,select:'source_event_id',limit:'1'}).catch(()=>null))?.length;const purchase=a.status==='intake'?{buying_for:await currentBuyingFor(a.answers,purchaseDeps(env,call,id))}:null;const order_dates=a.status!=='intake'&&!pub?.files_deleted_at?await orderWindows(call,id):{live:false,windows:null};return reply({purchase,windows:order_dates.windows,deletion_live:order_dates.live,deletion_lines:DELETION_LINES,diagnostic_privacy_request_enabled:privacyPanel,diagnostic_reuse_active:reuseActive===true,diagnostic_reuse_enabled:diagnosticReuseEnabled(env),...(preference&&preference.email===user.email?.toLowerCase()?{service_email_opt_out:preference.service_email_opt_out}:{}),answers:a.answers,business_name:enteredName(a.answers)||storedName(pub?.export_json),status:a.status,revision:a.revision,...(pub?.files_deleted_at?{report:'',proposal:'',owner_notes:'',files_deleted_at:pub.files_deleted_at}:{report:pub?.report||'',proposal:pub?.proposal||'',owner_notes:pub?.owner_notes||''}),published_at:pub?.published_at||null,delivery_files:a.status==='published'&&pub?.export_json&&!pub.files_deleted_at?deliveryFiles(a.answers):[],cal_enabled:env.SPRY_CAL_ENABLED==='true',booking_receipts_enabled:false,calendar_verify_enabled:false,booking_url:pub?.report&&a.status==='published'&&env.SPRY_COMMERCIAL_ENABLED==='true'?(env.SPRY_CAL_ENABLED==='true'?(paidBpOrder?calLink(env.SPRY_CAL_STRATEGY_URL):''):''):'',blueprint_paid_cents:paidBpOrder?.amount??150000,can_upgrade:c.service_tier==='assessment'&&a.proposal_approved&&!!pub?.proposal});}
 if(path==='assessment/coach'&&method==='POST')return reply(await runIntakeCoach({env,request,user,userCall,call,body:b}));
 if(path==='assessment/trade'&&method==='POST')return reply(await (b&&b.view===true?viewTrade({call,clientId:id,assessment:a,body:b}):runTradeStep({env,request,call,clientId:id,assessment:a,body:b})));
 if(path==='assessment'&&method==='POST'){need(a.status==='intake',409,'Intake already submitted.');need(b.revision===a.revision,409,'Reload before saving.');if(b.purchase_switch!==undefined){const terms=await latestAgreement(call,'assessment').catch(()=>null);const answers=await recordSwitch(b,a,purchaseDeps(env,call,id),{termsId:terms?.id||null});const saved=await rpc(call,'spry_save_p0_intake',{p_client:id,p_user:user.id,p_revision:a.revision,p_answers:answers,p_submit:false});need(saved&&saved.revision===a.revision+1&&saved.status==='intake',409,'Intake changed or access unavailable. Reload and retry.');return reply({ok:true,revision:saved.revision,status:saved.status,purchase:{buying_for:answers.purchase.buying_for}});}need(b.answers&&typeof b.answers==='object'&&!Array.isArray(b.answers),400,'Invalid answers.');if(isV2Body(b.answers)){const answers=buildV2Answers(b,{prior:a.answers,tradeSets:hasTradeAnswers(b)?await loadTradeSets(call,id):{}});validateIntakeSafety(answers);if(b.submit===true)await assertSubmitAllowed(answers.v2,a.answers,purchaseDeps(env,call,id));const stored=fitForStorage(answers,{submit:b.submit===true});const saved=await rpc(call,'spry_save_p0_intake',{p_client:id,p_user:user.id,p_revision:a.revision,p_answers:stored,p_submit:b.submit===true});need(saved&&saved.revision===a.revision+1&&saved.status===(b.submit===true?'submitted':'intake'),409,'Intake changed or access unavailable. Reload and retry.');return reply({ok:true,revision:saved.revision,status:saved.status});}need(validScopeSelection(b.answers),400,'Invalid automation scope or role.');need(!a.answers?.automation_scope||Object.hasOwn(b.answers,'automation_scope'),400,'Select an automation scope.');const allowed=allowedIntakeKeys(b.answers);const answers={};for(const [k,v] of Object.entries(b.answers)){if(k==='tracks'){need(Array.isArray(v)&&v.length<=4&&new Set(v).size===v.length&&v.every(t=>Object.hasOwn(modules,t)),400,'Invalid tracks.');answers[k]=v;}else{need((allowed.has(k)&&text(v,4000))||(usesBusinessFinancialModel(b.answers)&&isFinancialField(k)&&text(v,24))||(isScopedFinancialField(k)&&scopedFinancialFields(b.answers).some(f=>f.key===k)&&text(v,24)),400,'Invalid answer.');answers[k]=v;}}validateIntakeSafety(answers);const financial=inspectFinancialInputs(answers);need(financial.status!=='invalid',400,financial.errors.map(e=>e.message).join(' '));const scopedFinancial=inspectScopedFinancialInputs(answers);need(scopedFinancial.status!=='invalid',400,scopedFinancial.errors.map(e=>e.message).join(' '));need(b.submit===undefined||typeof b.submit==='boolean',400,'Invalid submit flag.');if(b.submit){const missing=[...missingScopeSelection(answers),...missingIntake(answers)];need(!missing.length,400,'Complete: '+missing.map(([,q])=>q).join(' • '));need(b.ai_consent===true,400,'Consent to AI processing before submitting.');}const saved=await rpc(call,'spry_save_p0_intake',{p_client:id,p_user:user.id,p_revision:a.revision,p_answers:answers,p_submit:b.submit===true});need(saved&&saved.revision===a.revision+1&&saved.status===(b.submit===true?'submitted':'intake'),409,'Intake changed or access unavailable. Reload and retry.');/* The durable scanner reconciles submitted assessments. */return reply({ok:true,revision:saved.revision,status:saved.status});}
 if(path==='upgrade-status'&&method==='GET'){need(c.service_tier==='assessment',409,'Assessment workspace required.');return reply(await upgradeStatus(call,id,user));}
 if(path==='upgrade'&&method==='POST'){
  need(c.service_tier==='assessment',409,'Assessment workspace required.');
  if(b.action==='cancel'){need(env.SPRY_COMMERCIAL_ENABLED==='true',503,'Order management unavailable.');return reply(await cancelUpgrade(call,id,user,b));}
  if(b.action==='start'){need(implementationCheckoutOpen(env),503,'Online implementation purchase is not open.');return reply(await beginUpgrade(env,call,id,user,b));}
  need(b.action==='continue',409,'Complete verified signature before payment.');
  const result=await continueUpgrade(env,call,id,user,b);if(result.result)return reply(result.result);
  return await checkout(env,call,result.contact,'implementation',u.origin,result.order);
 }

 throw new HttpError(404,'Not found.');
 }catch(e){const r=/^(direct-checkout|checkout|upgrade)$/.test([params.path].flat().join('/'))?checkoutRefusal(e):refusal(e);return reply({error:r.error,...(r.signin?{signin:r.signin}:{})},r.status);}}
