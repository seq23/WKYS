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

// The backstop email (her yes 12 Dec 2026): checkout now asks for the billing country first, so a non-US payment
// should never happen; if one still does, the buyer hears why the same day. Sent to the email Stripe recorded on the
// session, once per session (Resend idempotency key = the session id), after the refund is confirmed. A failed send
// throws, so the webhook fails and Stripe retries it: the refund key and this key make the retry safe.
export const NON_US_REFUND_SUBJECT='Your SPRY AI Blueprint payment has been refunded in full';
export function nonUsRefundEmail({amountCents}={}){
 const amount=Number.isInteger(amountCents)&&amountCents>0?' $'+(amountCents/100).toLocaleString('en-US',{minimumFractionDigits:amountCents%100?2:0}):'';
 return ['Hello,','',
  `We've refunded your${amount} payment for the SPRY AI Blueprint in full, because the billing address on it is outside the United States.`,'',
  'The Blueprint is written for US law, including state, employment, privacy and marketing rules, so we can’t offer it outside the United States yet. No Blueprint was started.','',
  'Refunds usually reach your statement within 5 to 10 business days, depending on your bank.','',
  'If your business is in the United States and the billing address was a mistake, reply to this email and we’ll help you buy with a US billing address.','',
  'We Keep You Spry'].join('\n');
}
export async function sendNonUsRefundNotice(env,session,request){
 const to=session?.customer_details?.email;
 if(typeof to!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))throw Object.assign(Error('Refused payment has no email to tell.'),{status:409});
 if(!env.SPRY_RESEND_KEY||!env.SPRY_EMAIL_FROM)throw Object.assign(Error('Mail not configured for the refund notice.'),{status:503});
 const out=await request('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'wkys-non-us-refund-notice-'+session.id},body:JSON.stringify({from:env.SPRY_EMAIL_FROM,to:[to],subject:NON_US_REFUND_SUBJECT,text:nonUsRefundEmail({amountCents:session.amount_total})})});
 if(typeof out?.id!=='string'||!out.id)throw Object.assign(Error('Refund notice not confirmed by the mail provider.'),{status:502});
 return out.id;
}
