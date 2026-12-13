// US-only billing for the $1,500 Blueprint (frozen v7 design PD31, IF45; counsel panel, personal counsel last).
// Stripe Checkout has no setting that limits the BILLING address country (allowed_countries is for shipping only;
// docs.stripe.com/api/checkout/sessions/create), so the rule runs in three places:
// 1. before payment: the site's checkout block and Stripe's own text above the pay button say it (US_BILLING_LINE);
// 2. at checkout: billing_address_collection=required, so every paid session carries a billing country;
// 3. after payment: the webhook reads the billing country from Stripe's fresh copy of the session (never the event
//    body) and refuses anything that is not exactly "US": the payment is refunded in full and never applied, so no
//    workspace, intake or Blueprint exists for it. A missing or unreadable country is refused the same way.
export const US_BILLING_LINE='We bill US addresses only: the Blueprint is written for businesses and people in the United States. A payment with a billing address outside the United States is refunded in full, and no Blueprint is made.';

// Stripe Checkout Session create fields (custom_text messages allow up to 1,200 characters).
export function usBillingCheckoutFields(){
 return {billing_address_collection:'required','custom_text[submit][message]':US_BILLING_LINE};
}

// true only for an exact two-letter "US" on Stripe's own record of the session.
export function billingCountryAllowed(session){
 return session?.customer_details?.address?.country==='US';
}

// Refunds a refused (non-US) Blueprint payment in full. The idempotency key is the session id, so a retried webhook
// can never refund twice. Throws unless Stripe confirms a refund id: the webhook then fails and Stripe retries it,
// so a failed refund is never treated as done and the payment is still never applied.
export async function refundOutsideUS(env,session,request){
 const intent=session?.payment_intent;
 if(typeof intent!=='string'||!/^pi_[A-Za-z0-9]+$/.test(intent))throw Object.assign(Error('Refused payment has no payment intent.'),{status:409});
 const body=new URLSearchParams({payment_intent:intent,reason:'requested_by_customer','metadata[order_id]':String(session.metadata?.order_id||''),'metadata[refund_kind]':'billing_outside_us'});
 const refund=await request('https://api.stripe.com/v1/refunds',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':'wkys-billing-outside-us-'+session.id},body});
 if(typeof refund?.id!=='string'||!/^re_[A-Za-z0-9]+$/.test(refund.id))throw Object.assign(Error('Refund for a non-US billing address not confirmed.'),{status:502});
 return refund.id;
}
