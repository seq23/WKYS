// "Invoice paid": the founder opens the Blueprint order a company paid by Stripe invoice (her ask 27 Dec 2026).
// The founder types only who it is for. Everything about money is read from Stripe here, never taken from the page.
// Two steps with the same checks: the first shows what Stripe says, the second (confirm) opens the order through
// spry_apply_invoice_payment, which ends in the card path's own spry_apply_payment_v2, then the card path's invite.
// The caller (the route) enforces the founder and MFA check before calling.
import {HttpError,need,rest,rpc,emailOK} from './funnel.mjs';
import {checkoutLiveMode,stripeKeyReady,acceptanceEmail} from './checkout-mode.mjs';
import {ASSESSMENT_CREDIT_CENTS} from './prices.mjs';
import {config,latestAgreement} from './commercial.mjs';
import {cleanBuyingFor,buyingForMetadata,BuyingForError} from '../assets/buying-for.js';

// Invoice fields read below are this API version's (payments list; no invoice.payment_intent or paid_out_of_band).
export const INVOICE_API_VERSION='2025-03-31.basil';
const PRICE=ASSESSMENT_CREDIT_CENTS;
const first=async(call,table,query)=>(await rest(call,table,{...query,limit:'1'}))?.[0]||null;
const REFUSED={
 INVOICE_OTHER_EMAIL:'This invoice already opened an order for a different email. One invoice opens one order.',
 INVOICE_PAYMENT_USED:'This payment already opened another order.',
 INVOICE_CONTACT_CLOSED:'This email’s record is closed. No order was opened.',
 INVOICE_ALREADY_HOLDS:'This email already has a Blueprint order. Use the email of the person who needs this one, or refund the invoice in Stripe.',
 INVOICE_CHECKOUT_CHANGED:'A card checkout for this email changed while you were doing this. Try again.',
 INVOICE_DISCOUNTED_ORDER:'This email has an unfinished discounted checkout. Use another work email, or refund the invoice in Stripe.'
};

async function stripeRead(env,request,path){
 try{return await request('https://api.stripe.com/v1/'+path,{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET,'Stripe-Version':INVOICE_API_VERSION}});}
 catch(e){
  if(String(e?.message).includes('(404)'))throw new HttpError(404,'Stripe has no invoice or payment with that ID on this account. Nothing was opened.');
  throw new HttpError(502,'Could not check Stripe. Nothing was opened. Try again.');
 }
}

// What Stripe says about this invoice, or a refusal that says why it cannot open an order.
export async function readPaidInvoice(env,request,id){
 const live=checkoutLiveMode(env);
 const inv=await stripeRead(env,request,'invoices/'+id+'?expand[]=payments');
 need(inv?.object==='invoice'&&inv.id===id,502,'Could not check Stripe. Nothing was opened. Try again.');
 need(inv.livemode===live,409,live?'That is a test-mode invoice. Nothing was opened.':'That is a live invoice on a test setup. Nothing was opened.');
 need(inv.status==='paid',409,'Not paid: Stripe shows this invoice as "'+String(inv.status)+'". Nothing was opened.');
 need(inv.currency==='usd',409,'This invoice is not in US dollars. Nothing was opened.');
 need(inv.total===PRICE&&inv.amount_due===PRICE&&inv.amount_paid===PRICE&&inv.amount_remaining===0,409,
  'This invoice is not exactly $1,500 billed and paid (check tax, discounts, credit balance and partial payments). Nothing was opened.');
 need(inv.pre_payment_credit_notes_amount===0&&inv.post_payment_credit_notes_amount===0,409,'This invoice has a credit note. Nothing was opened.');
 const country=inv.customer_address?.country||null;
 need(country===null||country==='US',409,'The billing address on this invoice is outside the United States. The Blueprint is sold in the US only: refund the invoice in Stripe.');
 const paid=(inv.payments?.data||[]).filter(p=>p?.status==='paid');
 const intent=paid[0]?.payment?.payment_intent;
 need(inv.payments?.has_more===false&&paid.length===1&&paid[0].payment?.type==='payment_intent'&&/^pi_[A-Za-z0-9]+$/.test(intent||'')&&paid[0].amount_paid===PRICE,409,
  'Stripe holds no single card or bank payment of $1,500 for this invoice. An invoice marked paid outside Stripe, or paid in parts, cannot be opened here. Nothing was opened.');
 const pi=await stripeRead(env,request,'payment_intents/'+intent+'?expand[]=latest_charge');
 const charge=pi?.latest_charge;
 need(pi?.id===intent&&pi.livemode===live&&pi.status==='succeeded'&&pi.currency==='usd'&&pi.amount===PRICE&&pi.amount_received===PRICE
  &&charge?.status==='succeeded'&&charge.paid===true&&charge.amount_captured===PRICE,409,'Stripe does not show this payment as received in full. Nothing was opened.');
 need(charge.refunded===false&&charge.amount_refunded===0&&charge.disputed===false,409,'This payment was refunded or disputed. Nothing was opened.');
 return {id,intent,country,company:String(inv.customer_name||'').trim(),billedTo:inv.customer_email||null,number:inv.number||null,
  description:String(inv.lines?.data?.[0]?.description||'').slice(0,200)};
}

export async function invoicePaid(env,call,actor,b,{request,expire,invite}){
 need(stripeKeyReady(env),503,'Stripe is not configured. Nothing was opened.');
 const id=String(b?.invoice_id||'').trim(),email=String(b?.email||'').trim().toLowerCase(),name=String(b?.name||'').trim().slice(0,120);
 need(/^in_[A-Za-z0-9]{6,100}$/.test(id),400,'Enter the Stripe invoice ID. It starts with in_.');
 need(emailOK(email)&&acceptanceEmail(env,email),400,'Enter the buyer’s email.');
 need(['company','portfolio'].includes(b.buying_for),400,'Choose company or portfolio company.');
 const inv=await readPaidInvoice(env,request,id);
 need(inv.company.length>=2,409,'This invoice has no company name on it. Nothing was opened.');
 let purchaser;
 try{purchaser=cleanBuyingFor({buying_for:b.buying_for,legal_name:inv.company,authority:true,po:b.po});}
 catch(e){if(e instanceof BuyingForError)throw new HttpError(400,e.message);throw e;}
 const cfg=await config(call);need(cfg,503,'Settings unavailable. Nothing was opened.');
 // An invoice buyer never clicks "I agree". The founder records which published agreement went with the invoice.
 let terms=null;
 if(cfg.checkout_terms_required){const t=await latestAgreement(call,'assessment');need(t,503,'Approved purchase agreement required. Nothing was opened.');terms={id:t.id,version:t.version};}
 if(b.confirm!==true)return {check:{invoice_id:id,invoice_number:inv.number,company:purchaser.bill_to,billed_to:inv.billedTo,description:inv.description,country:inv.country,buyer_email:email,buying_for:purchaser.buying_for,po:purchaser.po||null,terms}};
 need(!terms||b.terms_id===terms.id,409,'Confirm that the current purchase agreement went with this invoice.');
 need(inv.country==='US'||b.us_confirmed===true,409,'Confirm that the company’s billing address is in the United States.');

 // A card checkout the same person started is closed before the invoice pays that order, so it cannot charge twice.
 let replaced=null;
 const contact=await first(call,'spry_contacts',{email:'eq.'+email});
 if(contact){
  need(contact.stage!=='closed',409,REFUSED.INVOICE_CONTACT_CLOSED);
  const pending=await first(call,'spry_orders',{contact_id:'eq.'+contact.id,kind:'eq.assessment',status:'eq.pending'});
  if(pending){
   need(pending.amount===PRICE&&!pending.blueprint_test_promotion_id,409,REFUSED.INVOICE_DISCOUNTED_ORDER);
   if(pending.stripe_session){
    const state=await expire(env,pending,contact,pending.stripe_session,request);
    need(state==='expired_reconcile',409,'This person’s card checkout has already taken, or is taking, a payment. Open it in Stripe and refund one of the two. Nothing was opened here.');
    replaced=pending.stripe_session;
   }
  }
 }

 const record={...buyingForMetadata(purchaser),invoice_number:inv.number,country:inv.country||'founder_confirmed_us',agreement:terms,actor,recorded_at:new Date().toISOString()};
 const out=await rpc(call,'spry_apply_invoice_payment',{p_email:email,p_name:name,p_invoice:id,p_intent:inv.intent,p_amount:PRICE,p_record:record,p_replaced_session:replaced});
 need(!out?.refused,409,REFUSED[out?.refused]||'The order was not opened. Check the entries and try again.');
 need(out?.order&&out.workspace,502,'The order could not be confirmed. Press it again: the same invoice never opens a second order.');
 need(out.status==='paid',409,'This invoice already opened an order, which is now '+String(out.status)+'. It was not reopened.');
 // The order is open from here. A failed invitation is reported, never a reason to say it was not opened.
 let invited='failed';
 try{invited=await invite(env,call,await first(call,'spry_contacts',{client_id:'eq.'+out.workspace}),false,request);}catch{console.error('INVOICE_INVITE_FAILED');}
 return {order:out.order,workspace:out.workspace,opened:out.opened===true,invite:invited};
}
