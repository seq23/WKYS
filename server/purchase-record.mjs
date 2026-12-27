// Who the contracting customer is (design v7 PD97, IF56, V5), read and re-recorded on the server only.
// The billing record is the Stripe Checkout Session's metadata, written at checkout ("the legal name lives only on the
// billing record"). The intake's first-screen switch re-records the acceptance on the PaymentIntent's metadata and keeps
// only the choice (never the legal name) in the intake answers. Every read that fails is "unknown", and a `pe` intake
// can't be submitted while its purchase is "myself" or unknown.
import {need} from './funnel.mjs';
import {BUYING_FOR,SWITCH_TYPES,PE_BLOCK_MESSAGE,cleanBuyingFor,buyingForMetadata,peSubmitBlocked,BuyingForError} from '../assets/buying-for.js';

const IDS=new Set(BUYING_FOR.map(x=>x.id));
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
/** The server-owned purchase key kept in the intake answers, or null. A client never writes it. */
export function storedPurchase(answers){const p=answers?.purchase;return isObj(p)&&IDS.has(p.buying_for)?{buying_for:p.buying_for,recorded_at:p.recorded_at,source:p.source,terms_id:p.terms_id}:null;}

/** The paid Blueprint order's Checkout Session for this client, or null. */
async function paidSession({one,call,clientId,stripeGet}){
 const contact=await one(call,'spry_contacts',{client_id:'eq.'+clientId,select:'id'});
 if(!contact?.id)return null;
 const order=await one(call,'spry_orders',{contact_id:'eq.'+contact.id,kind:'eq.assessment',status:'eq.paid'});
 // Paid by invoice: the choice was recorded on the order itself, in the shape a session's metadata has.
 if(order?.stripe_invoice)return {metadata:order.invoice_record||{},payment_intent:order.stripe_payment_intent};
 if(!order?.stripe_session)return null;
 const s=await stripeGet('/v1/checkout/sessions/'+encodeURIComponent(order.stripe_session));
 need(isObj(s)&&s.id===order.stripe_session&&s.metadata?.order_id===order.id,502,'Billing record mismatch.');
 return s;
}
/** "myself" | "company" | "portfolio" | "unknown". An order paid before this choice existed has no metadata: "myself". */
export async function checkoutBuyingFor(deps){
 try{const s=await paidSession(deps);if(!s)return 'unknown';const m=s.metadata?.buying_for;return m===undefined?'myself':IDS.has(m)?m:'unknown';}
 catch{return 'unknown';}
}
export async function currentBuyingFor(answers,deps){return storedPurchase(answers)?.buying_for||await checkoutBuyingFor(deps);}

/** Refuses a `pe` submit under "myself" or an unreadable billing record (PD97 ⭐ legal call). */
export async function assertSubmitAllowed(v2,answers,deps){
 if(v2?.c1!=='pe')return;
 const bf=await currentBuyingFor(answers,deps);
 need(bf!=='unknown',503,'We couldn’t check who this purchase is for just now. Try again in a minute.');
 need(!peSubmitBlocked('pe',bf),409,PE_BLOCK_MESSAGE);
}

/** The first-screen switch: re-records the acceptance as the company (inside-company types) or the portfolio company
 * (pe) on the billing record, then keeps the choice in the answers. Returns the answers to save. */
export async function recordSwitch(b,a,deps,{now=()=>new Date(),termsId=null}={}){
 const t=a?.answers?.v2?.c1;
 need(SWITCH_TYPES.includes(t),409,'Save your answers first, then record who this purchase is for.');
 let p;try{p=cleanBuyingFor(b?.purchase_switch||{});}catch(e){if(e instanceof BuyingForError)need(false,400,e.message);throw e;}
 need(p.buying_for===(t==='pe'?'portfolio':'company'),400,t==='pe'?'A PE purchase is recorded for the portfolio company.':'Record it for your company.');
 need(!storedPurchase(a.answers)||storedPurchase(a.answers).buying_for==='myself',409,'This purchase is already recorded for a company.');
 const s=await paidSession(deps).catch(()=>null);
 need(s&&typeof s.payment_intent==='string'&&s.payment_intent,503,'We couldn’t reach the billing record just now. Try again in a minute.');
 const at=now().toISOString(),meta={...buyingForMetadata(p),buying_for_recorded_at:at,buying_for_source:'intake_switch',...(termsId?{terms_id:termsId}:{})};
 const pi=await deps.stripePost('/v1/payment_intents/'+encodeURIComponent(s.payment_intent),Object.fromEntries(Object.entries(meta).map(([k,x])=>[`metadata[${k}]`,x]))).catch(()=>null);
 need(isObj(pi)&&pi.metadata?.buying_for===p.buying_for,503,'We couldn’t update the billing record just now. Try again in a minute.');
 return {...a.answers,purchase:{buying_for:p.buying_for,recorded_at:at,source:'intake_switch',...(termsId?{terms_id:termsId}:{})}};
}
