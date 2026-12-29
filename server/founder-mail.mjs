// Founder emails must be readable from the subject alone: did money move, is it real, must she act (her words 26 Dec 2026).
// Everything here is decided from stored facts (order row, Stripe session mode, payment event, review flags) and, for
// a dispute, Stripe's own status for it; never from the words of the event. A fact that cannot be read is never guessed.
import {isLocalAcceptance,sessionIdMatches} from './checkout-mode.mjs';
import {remote,rest,uuid} from './funnel.mjs';
import {offerFacts as F} from '../assets/offer-facts.js';

const CONSOLE='https://wekeepyouspry.com/founder';
const SALE=new Set(['assessment_paid','implementation_paid']);
const MONEY='payment_exception';
// Things to look at on an order: they ride in that order's SALE thread, never under REAL CUSTOMER (her ruling 26 Dec 2026).
const ORDER_NOTE=Object.freeze({
 assessment_ready:'the Blueprint draft is ready',
 editorial_hold:'the Blueprint is held for your read',
 intake_submitted:'the customer sent their intake',
 'review-waiting':'the Blueprint draft has been waiting on your review for over 48 hours',
 'cost-over':'this Blueprint cost more AI money than planned',
 'margin-low':'the margin on this Blueprint is low',
 'calls-over':'this Blueprint used more AI calls than planned',
 'autorev-ready':'a revised Blueprint is ready',
 'autorev-held':'a revised Blueprint is held',
 'autorev-sent':'a revised Blueprint went to the customer'
});
// Reviews of work the customer has not been sent, even when an earlier version was published.
const UNSENT=new Set(['autorev-ready','autorev-held','autorev-failed','review-waiting','editorial_hold']);
// Something went wrong for someone who paid.
const PROBLEM=Object.freeze({
 assessment_failed:'their Blueprint draft stopped (the order is not lost)',
 assessment_exception:'their intake hit a problem',
 payment_hold:'their payment is on hold',
 service_delivery_failure:'their delivery failed',
 confirmation_failure:'their confirmation did not send',
 automation_failure:'an automated step for them failed',
 backup_failure:'a backup failed',
 marketing_delivery_failure:'an email did not send',
 operational_failure:'an automated step failed',
 p3_operational_escalation:'a problem needs a person',
 support_request:'they sent a message asking for help',
 failed:'their Blueprint stopped while being made (the order is not lost)',
 stalled:'their Blueprint is stuck',
 'not-started':'they paid and sent intake, but their Blueprint never started',
 'not-queued':'their Blueprint is published but the “ready” email has not gone out',
 held:'their Blueprint is stuck: the writer paused and will not finish on its own',
 revision:'they asked for changes',
 'autorev-failed':'their revised Blueprint failed'
});
// No order to look up: the subject still says money did not move.
const OTHER=Object.freeze({
 strategy_consultation:{subject:'No money yet — strategy call asked for',text:'Nothing has been paid.'},
 service_delivery_exception:{subject:'CHECK — an email or invite may not have gone out (not a sale)',text:'This is not a sale and no money moved with this alert. Open the founder console to check it.'}
});
// Leads and summaries already say what they are in their own subject.
const OWN_SUBJECT=new Set(['inquiry','directory_reader','daily_pipeline','weekly_performance']);
// Categories whose subject depends on an order. Leads and summaries keep their own subject.
export const needsOrder=category=>SALE.has(category)||category===MONEY||category in ORDER_NOTE||category in PROBLEM;

const eq=v=>'eq.'+v;
const money=cents=>'$'+(Number(cents||0)/100).toLocaleString('en-US',{maximumFractionDigits:2});
const product=order=>order?.kind==='implementation'?F.install.name.replace('SPRY AI ',''):'Blueprint';
const link=contact=>uuid.test(contact?.client_id||'')?CONSOLE+'?client='+contact.client_id:CONSOLE;

const rows=async(call,table,query)=>{const out=await rest(call,table,query);if(!Array.isArray(out))throw new Error('FOUNDER_FACTS_UNREAD');return out;};
const one=async(call,table,query)=>(await rows(call,table,{...query,limit:'1'}))[0]||null;
const ORDER_COLS='*';
const paidFirst={status:'in.(paid,comped,refunded)',order:'paid_at.desc.nullslast'};
// What matters most first. An order with several payment events is reported by this list, never by which is newest.
const MOVED=Object.freeze(['checkout.paid_refused','checkout.amount_mismatch','checkout.rotation_paid_hold','checkout.canceled_paid_hold','charge.dispute.created','charge.refunded','charge.dispute.closed']);
const WEIGHT=Object.freeze([...MOVED,'checkout.session.async_payment_failed','checkout.session.expired']);
// An event type this list does not know ranks above a failed or expired page, so it is never hidden behind one.
const noted=(e,words)=>String(e?.note||'').includes(words);
// A refusal that a later delivery fulfilled is history: it never outranks anything else on the order.
const fulfilledLater=e=>e.event_type==='checkout.paid_refused'&&e.state!=='open'&&noted(e,'; fulfilled later');
const weight=e=>{const i=fulfilledLater(e)?-1:WEIGHT.indexOf(e.event_type);return i<0?MOVED.length-0.5:i;};
// The database's refusal, in the founder's words. A reason not listed is shown as the system said it.
const WHY=Object.freeze({
 'Blueprint purchaser mismatch':'the email on the payment is not the email on the order',
 'payment mismatch':'the email or amount on the payment does not match the order',
 'Blueprint payment mismatch':'the amount or checkout does not match the order',
 'Blueprint checkout is not bound':'it was paid on a checkout page the order does not know',
 'Blueprint purchase agreement required':'the order has no signed purchase agreement',
 'Blueprint contact unavailable':'the buyer’s contact is closed',
 'unknown order':'no order matches this payment',
 'Unverified payment.':'the payment’s details do not match an order (for example a payment link with no order)'
});
const HOLD_END='write a short note and press "Mark reviewed" under "Open payment exceptions" at '+CONSOLE;
const paidState=order=>!!order&&(['paid','refunded'].includes(order.status)||!!order.paid_at);
// The same dispute, by its own Stripe id: another dispute closing on the order closes nothing here.
const closedSince=(history,dispute)=>history.some(e=>e.event_type==='charge.dispute.closed'&&e.provider_object===dispute.provider_object);

// Reads the order (by order id, else by client id), its buyer, any payment event and any founder flags.
// Throws when a read fails: "could not look" is never "no order".
export async function founderFacts(call,{orderId,clientId,eventId,target,category}={}){
 let order=null,contact=null,exception=null,assessment=null,id=orderId,client=clientId,contactId=null,history=[],related=null;
 if(category===MONEY){
  const select='event_id,event_type,provider_object,payment_intent,order_id,state,note',ofOrder=oid=>rows(call,'spry_payment_exceptions',{order_id:eq(oid),select});
  let oid=null;
  // The notice names its own event when it can, and that event is the one reported. The order's other events are
  // read all the same: they decide what may be said about money.
  if(eventId){
   exception=await one(call,'spry_payment_exceptions',{event_id:eq(eventId),select});
   // An old checkout page's event can carry no order. The order id Stripe sent with it is only used to claim less.
   if(exception){
    oid=exception.order_id||(await one(call,'spry_checkout_exception_receipts',{event_id:eq(eventId),select:'supplied_order'}))?.supplied_order||null;
    if(oid)history=await ofOrder(oid);
   }
  }else if(uuid.test(id||target||'')){
   oid=id||target;history=await ofOrder(oid);
  }
  // Stripe puts no order on a refund or dispute of a held payment. The payment id is what joins them.
  const intents=[...new Set([exception,...history].map(e=>e?.payment_intent).filter(x=>/^pi_[A-Za-z0-9_]+$/.test(x||'')))];
  if(intents.length){
   const twins=await rows(call,'spry_payment_exceptions',{payment_intent:'in.('+intents.join(',')+')',select});
   if(!oid){oid=twins.find(e=>e.order_id)?.order_id||null;if(oid)history=await ofOrder(oid);}
   history=[...history,...twins.filter(t=>!history.some(e=>e.event_id===t.event_id))];
  }
  // The order's notice reports its heaviest event, and an open dispute before a closed one.
  if(!eventId)exception=[...history].sort((a,b)=>weight(a)-weight(b)||closedSince(history,a)-closedSince(history,b))[0]||null;
  if(!exception)throw new Error('FOUNDER_FACTS_UNREAD');
  id=exception.order_id||(eventId?null:oid);
  if(!id&&oid)related=await one(call,'spry_orders',{id:eq(oid),select:ORDER_COLS});
 }else if(uuid.test(target||'')){
  // These notices point at their own row, not at an order or a buyer.
  if(category==='assessment_exception')client=(await one(call,'spry_assessment_exceptions',{id:eq(target),select:'client_id'}))?.client_id||client;
  if(category==='support_request')client=(await one(call,'spry_portal_requests',{id:eq(target),select:'client_id'}))?.client_id||client;
  if(category==='operational_failure')contactId=(await one(call,'spry_automation_jobs',{id:eq(target),select:'contact_id'}))?.contact_id||null;
 }
 if(uuid.test(id||target||'')&&category!==MONEY)order=await one(call,'spry_orders',{id:eq(id||target),select:ORDER_COLS});
 else if(uuid.test(id||''))order=await one(call,'spry_orders',{id:eq(id),select:ORDER_COLS});
 if(order)contact=await one(call,'spry_contacts',{id:eq(order.contact_id),select:'id,email,client_id'});
 else if(category!==MONEY){
  const cid=uuid.test(client||'')?client:uuid.test(target||'')?target:null;
  if(uuid.test(contactId||''))contact=await one(call,'spry_contacts',{id:eq(contactId),select:'id,email,client_id'});
  else if(cid)contact=await one(call,'spry_contacts',{client_id:eq(cid),select:'id,email,client_id'});
  if(contact)order=await one(call,'spry_orders',{contact_id:eq(contact.id),...paidFirst,select:ORDER_COLS});
 }
 if(contact?.client_id&&category!==MONEY){
  assessment=await one(call,'spry_assessments',{client_id:eq(contact.client_id),select:'status,draft_status,ai_review'});
 }
 return {order,contact,exception,assessment,history,related};
}

// 'live' real money, 'comp' $0, 'test' not real, 'none' no order, 'unknown' cannot tell.
export function orderMode(env,order,contact){
 if(isLocalAcceptance(env)||/@example\.invalid$/i.test(contact?.email||''))return 'test';
 if(!order)return 'none';
 if(order.status==='comped'||order.amount===0)return 'comp';
 if(sessionIdMatches(order.stripe_session,false))return 'test';
 // Paid by invoice: no checkout session, and the server read the live invoice before recording it.
 if(order.stripe_invoice)return ['paid','refunded'].includes(order.status)?'live':'unknown';
 // A live checkout that was never paid (pending, canceled) is not money: no mail may say the buyer paid.
 return sessionIdMatches(order.stripe_session,true)&&['paid','refunded'].includes(order.status)?'live':'unknown';
}

export function reviewFlags(assessment){
 try{const list=JSON.parse(assessment?.ai_review||'{}')?.founder_flags;return Array.isArray(list)?list.filter(f=>typeof f?.text==='string'&&f.text).slice(0,10):[];}catch{return [];}
}
const waiting=assessment=>assessment?.status==='published'?'Already sent to the customer. Just look when you can.':'Waiting on you: open the console, then approve or fix.';
const flagLines=(flags,assessment,contact)=>flags.length?[flags.length+(flags.length===1?' thing':' things')+' for you to review:',...flags.map(f=>'- '+(f.section?f.section+': ':'')+f.text.slice(0,300)),waiting(assessment),link(contact)]:[];

export const saleSubject=order=>'💰 SALE: '+money(order.amount)+' — '+product(order);
// One made-up thread id per order, carried by the sale email and every later note about that order.
const threadId=order=>'<wkys-sale-'+order.id+'@wekeepyouspry.com>';
const threadRoot=order=>({References:threadId(order)});
const threadReply=order=>({'In-Reply-To':threadId(order),References:threadId(order)});

const EXPIRED='checkout.session.expired';
const testEvent=(env,{order,contact,exception})=>isLocalAcceptance(env)||/@example\.invalid$/.test(String(contact?.email||'').toLowerCase())||sessionIdMatches(exception.provider_object,false)||sessionIdMatches(order?.stripe_session,false);

// The event name cannot tell an early bank inquiry (nothing held) from a dispute (Stripe has taken the money); only
// the dispute's status can: https://docs.stripe.com/disputes/how-disputes-work
async function stripeDispute(env,id){
 if(!env.SPRY_STRIPE_SECRET||!/^(dp|du)_[A-Za-z0-9]+$/.test(id||''))throw new Error('STRIPE_DISPUTE_UNREAD');
 const d=await remote('https://api.stripe.com/v1/disputes/'+id,{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
 if(d?.id!==id||typeof d.status!=='string')throw new Error('STRIPE_DISPUTE_UNREAD');
 return {status:d.status,amount:d.amount};
}

// Every line about held money comes from the status read above. An unread or unexpected status claims neither way.
function disputeMail({problem,what,dispute,closed,charge,order,refunded}){
 const status=dispute?.status,part=order&&Number.isInteger(dispute?.amount)&&dispute.amount<order.amount?money(dispute.amount):'';
 const refundNote=refunded?' A refund is also on record, so check Stripe before you refund anything.':'';
 const noSecond=' If it becomes a dispute, Stripe takes the money then: do not count on a second alert from here, watch Stripe, Disputes.';
 const asking='their bank is asking about '+charge;
 // With a refund on record the money is not simply "taken", so no inquiry line opens with a yes.
 const taken=refunded?'It was taken, and a refund is on record (Stripe shows how much). Nothing':'Yes, and nothing',free=taken+' is held back by this inquiry: ';
 // Stripe can take a fee of its own on a dispute, and usually keeps it: https://docs.stripe.com/disputes/how-disputes-work
 const fee=' Stripe may also have taken a dispute fee.',held='holding '+(part?part+' of it':'it')+' back';
 if(status==='warning_needs_response')return problem(asking,free+'their bank is only asking for information. It is not a dispute.','Open Stripe, Transactions, and answer before the deadline shown there'+(refunded?'.':', or refund the charge in full.')+noSecond);
 if(status==='warning_under_review')return problem(asking,free+'it is not a dispute. Their bank is reviewing the answer.','Nothing to send now. Check it in Stripe, Transactions.'+noSecond);
 if(status==='warning_closed')return problem('the bank inquiry on '+charge+' is closed',taken+' was held back by this inquiry: it closed without becoming a dispute.','Nothing to do for it.');
 const disputed='they disputed '+charge;
 if(status==='needs_response')return problem(disputed,'Yes, and their bank is '+held+'.'+fee+refundNote,'Open Stripe, Disputes, and answer before the deadline shown there.');
 if(status==='under_review')return problem(disputed,'Yes, and their bank is '+held+' while it decides.'+fee+refundNote,'An answer is in. Nothing to send now; check Stripe, Disputes, for the result.');
 if(status==='appeal_needs_response')return problem('the dispute on '+charge+' is on appeal and needs your answer','Yes, and their bank is '+held+'.'+fee+refundNote,'Open Stripe, Disputes, and read the appeal before the deadline shown there. Appealing costs a fee that is not returned. If it goes to arbitration, the card network can add fees of more than $600, usually charged to the side that loses. Not answering loses the dispute.');
 if(status==='appeal_under_review')return problem('the dispute on '+charge+' is on appeal','Yes, and their bank is '+held+' while the appeal is decided.'+fee+refundNote,'Nothing to send now; check Stripe, Disputes, for the result.');
 if(status==='prevented')return problem('the dispute on '+charge+' did not become a chargeback',...(refunded?['It was taken, and a refund is on record (Stripe shows how much).','Open Stripe, Transactions, and check how much was refunded before you refund anything more.']:['Not known from here. Stripe shows whether it was refunded to them or you still have it.','Open Stripe, Transactions, and check for a refund.']));
 if(status==='won')return problem('you won the dispute on '+charge,'Yes. Their bank decided for you and returns the disputed money. A dispute fee, if Stripe took one, usually does not come back.'+refundNote,'Nothing to do for it.');
 if(status==='lost')return problem('you lost the dispute on '+charge,'It was taken, and the disputed money'+(part?' ('+part+')':'')+' has gone back to them.'+fee+refundNote,'Stop any work you do not owe them, and check the amount in Stripe, Disputes.');
 if(what==='charge.dispute.closed')return problem('the dispute on '+charge+' is closed','Stripe shows whether you kept it or lost it.','Open Stripe, Disputes, and check the result.');
 if(closed)return problem(disputed,'This dispute has since closed. Stripe shows whether you kept the money or lost it.','Open Stripe, Disputes, and check the result.');
 return problem('their bank is querying or disputing '+charge,'Not known from here. Stripe shows whether their bank is holding the money.','Open Stripe, check Disputes and Transactions, and answer before any deadline shown there.');
}

function moneyMail(env,{order,contact,exception,history=[],related=null,dispute=null}){
 const what=exception.event_type;
 // An older page, or an order not read, says nothing about the buyer: they may have paid on another page.
 const current=[order,related].some(o=>!!o?.stripe_session&&o.stripe_session===exception.provider_object);
 // An expired checkout page took no money, whatever else is on the order: never a mail (28 Dec 2026). A payment, hold,
 // refund or dispute sends its own event. A record that cannot be read never gets here: founderFacts throws.
 if(what===EXPIRED)return {quiet:true};
 const mode=testEvent(env,{order,contact,exception})?'test':'live';
 const amount=order?money(order.amount):'the payment',item=order?product(order):'checkout';
 // Named without claiming how much moved: a refund or dispute can be for part of the order.
 const charge=order?'a '+amount+' charge':'a charge',ref=order?'their '+amount+' '+item+' order':'a payment';
 if(mode==='test')return {subject:'TEST — NOT A SALE — test payment event ('+what+')',text:'This came from a test. No real money moved. Nothing to do.'};
 const seen=type=>history.some(e=>e.event_type===type);
 // Any hold, refund, dispute or paid state on the order: nothing below may say that nobody was charged.
 const moved=history.some(e=>MOVED.includes(e.event_type)),charged=moved||[order,related].some(paidState);
 const paid=!moved&&[order,related].some(o=>o?.status==='paid'),standing=paid?'their order is paid':'check Stripe, this order has a payment';
 const unchecked='Any other payment by this buyer was not checked: look in Stripe.';
 const problem=(headline,taken,action)=>({subject:'⚠️ REAL CUSTOMER — '+headline,text:[headline+'.','Money taken: '+taken,'What to do: '+action,link(contact)].join('\n')});
 if(what==='checkout.session.async_payment_failed'){
  if(charged)return problem('one payment try failed — '+standing+' ('+item+')','Not by this attempt. Stripe shows the rest of this order.','Look at this order in Stripe before you follow up.');
  if(!current)return problem('one payment try failed — look in Stripe ('+item+')','Not by this attempt. '+unchecked,'Look in Stripe before you follow up.');
  return problem('their payment did not go through ('+item+')','No. Nothing was collected.','Nothing today. Follow up if you want the sale.');
 }
 if(what==='charge.refunded'){
  const also=seen('charge.dispute.created')||seen('charge.dispute.closed');
  return problem('a refund on '+ref,'It was taken and has been sent back (fully or partly; Stripe shows which).'+(also?' A dispute or bank inquiry is also on record.':''),'Check the refund '+(also?'and Stripe, Disputes,':'in Stripe')+' and stop any work you do not owe them.');
 }
 if(what==='charge.dispute.created'||what==='charge.dispute.closed')return disputeMail({problem,what,dispute,closed:closedSince(history,exception),charge,order,refunded:seen('charge.refunded')});
 if(what==='checkout.rotation_paid_hold'||what==='checkout.canceled_paid_hold'){
  const where=what==='checkout.canceled_paid_hold'?'they paid for a canceled order':'they paid on an old checkout page';
  const refunded=seen('charge.refunded'),disputed=seen('charge.dispute.created')||seen('charge.dispute.closed');
  if(!refunded&&!disputed)return problem(where+' and the money is on hold','Yes.','Open Stripe and either refund it or honor the order.');
  const also=[refunded&&'a refund',disputed&&'a dispute or bank inquiry'].filter(Boolean).join(' and ');
  return problem(where+', and '+also+(refunded&&disputed?' are':' is')+' also on this order','Yes. '+also[0].toUpperCase()+also.slice(1)+(refunded&&disputed?' are':' is')+' also on record.',(disputed?'Open Stripe, check Disputes,':'Open Stripe')+' and see what is still held before you refund anything.');
 }
 // The buyer is held at "we are checking your payment" while the record is open: the mail says how that ends.
 const onTheirPage=order?.stripe_session===exception.provider_object;
  const held=exception.state!=='open'||!exception.order_id?'':onTheirPage
   ?'\nThey are told not to pay again. Refund it in full in Stripe and they can check out again; if you keep the money, '+HOLD_END+' to close this.'
   :'\nTheir checkout is on hold until you refund this in full in Stripe, or '+HOLD_END+'.';
 const returned=noted(exception,'; fully refunded in Stripe');
 // The note is written by spry_settle_checkout_amount: what was paid, what the order showed, and whether it went ahead.
 if(what==='checkout.amount_mismatch'){
  const [,was,showed]=/^paid (\d+) cents; order showed (\d+) cents/.exec(String(exception.note||''))||[];
  // "Went ahead" is said only when the order really is paid: the second database step can still fail.
  const planned=noted(exception,'order went ahead'),ahead=planned&&[order,related].some(paidState);
  const headline=was?'they paid '+money(was)+' on an order that showed '+money(showed):'they paid an amount that was not the order price';
  const taken=(was?'Yes: '+money(was)+'. The order showed '+money(showed)+'.':'Yes. Both amounts are in Stripe and on the order.')+(returned?' It has since been refunded in full.':'');
  if(returned)return problem(headline,taken,'Nothing more to refund. Check the order before anything is made for them.');
  if(ahead)return problem(headline,taken,'The order went ahead at the amount paid. Check the payment in Stripe and refund the difference if they were overcharged.');
  return problem(headline,taken,(planned?'The order is not marked paid yet, so nothing is being made.':'The order was not changed, so nothing is being made.')+' Open Stripe and either refund it or honor the order.'+held);
 }
 // Written by spry_record_refused_payment: money was taken and the database would not fulfil it.
 if(what==='checkout.paid_refused'){
  if(fulfilledLater(exception))return {quiet:true};
  const [,was,reason]=/^paid (\d+) cents; order not fulfilled; reason: ([^;]*)/.exec(String(exception.note||''))||[];
  const sum=was?money(was):'money',why='Why: '+(WHY[reason]||'the system said "'+(reason||'unknown')+'"')+'.';
  if(returned)return problem('a refused payment of '+sum+' has been refunded in full','It was taken and has been sent back in full.',why+' Nothing more to refund. Email them if they still want to buy.');
  const twice=[order,related].some(o=>o?.status==='paid'&&o.stripe_session!==exception.provider_object);
  return problem(twice?'a second payment of '+sum+' on an order that is already paid':'they paid '+sum+' and the order did not go through','Yes: '+(was?sum:'the amount is in Stripe')+'.',
   why+(twice?' Nothing extra is being made for this payment.':' Nothing is being made for them.')+' Open Stripe (it shows the paying email) and either refund it or honor the order.'+held);
 }
 if(what==='checkout.stuck')return problem('a buyer cannot get a new checkout link ('+item+')',charged?'Check Stripe, this order has a payment.':'Not on the stuck checkout page. '+unchecked,charged?'Look at this order in Stripe before you send them anything.':'Email them a working checkout link.');
 return problem('a payment problem ('+what+')','Unknown from this event. Check Stripe.','Open Stripe and look at this payment.');
}

// The one place a founder email's subject and first lines are chosen.
// category: a notice category, an urgent event or autorev-<kind>. Returns null when this mail keeps its own subject.
export function founderMail(env,{category,facts,owners=[],label=''}){
 const {order,contact,assessment}=facts,plain=label||String(category).replaceAll('_',' ');
 if(category===MONEY)return moneyMail(env,facts);
 if(!needsOrder(category))return OTHER[category]||(OWN_SUBJECT.has(category)?null:{subject:'Not a sale — '+plain,text:'No money moved with this event.'});
 const mode=orderMode(env,order,contact),flags=reviewFlags(assessment);
 if(SALE.has(category)){
  if(mode==='comp')return {subject:'TEST — NOT A SALE — $0 code used',text:['A $0 code was used on '+product(order)+'. No money moved. Nothing to do.',...flagLines(flags,assessment,contact)].join('\n')};
  if(mode==='test')return {subject:'TEST — NOT A SALE — test checkout',text:'This came from a test. No real money moved. Nothing to do.'};
  if(mode!=='live')return {subject:'CHECK — could not confirm a sale — look in Stripe',text:'A payment event arrived, but the order does not show real money. Do not count it as a sale until Stripe shows it.\n'+link(contact)};
  return {subject:saleSubject(order),headers:threadRoot(order),text:['You made a sale: '+money(order.amount)+' for '+product(order)+'. Real money, paid through Stripe.',order.status==='refunded'?'It has since been refunded.':'',...(flags.length?flagLines(flags,assessment,contact):['Nothing you have to do right now.',link(contact)])].filter(Boolean).join('\n')};
 }
 if(mode==='test')return {subject:'TEST — NOT A SALE — '+(ORDER_NOTE[category]||PROBLEM[category]||plain),text:'This came from a test. No real money moved. Nothing to do.'};
 if(mode==='comp')return {subject:'TEST — NOT A SALE — $0 code used — '+(ORDER_NOTE[category]||PROBLEM[category]||plain),text:['No money was paid on this order ($0 code).',...(flags.length?flagLines(flags,assessment,contact):[link(contact)])].join('\n')};
 // A held Blueprint with founder flags is a review of that sale, not a customer problem.
 const review=category in ORDER_NOTE||(['assessment_failed','failed','held','autorev-failed'].includes(category)&&flags.length>0);
 if(mode==='none'){
  if(category==='support_request')return {subject:'New message — no paid order found',text:'Someone sent a message. No paid order is linked to it.\n'+link(contact)};
  return {subject:'SYSTEM PROBLEM — no sale linked — '+(ORDER_NOTE[category]||PROBLEM[category]||plain),text:'No paid order is linked to this.\n'+link(contact)};
 }
 if(mode==='unknown')return {subject:'CHECK — could not confirm a real customer — '+(ORDER_NOTE[category]||PROBLEM[category]||plain),text:'The order could not be matched to a live Stripe payment. Look in Stripe before you count it.\n'+link(contact)};
 if(review){
  // A published Blueprint says nothing about a revision or a review still waiting on her.
  const sent=category==='autorev-sent'||(assessment?.status==='published'&&!UNSENT.has(category));
  const act=category==='intake_submitted'||category==='autorev-sent'?'Nothing you have to do.':sent?'Already sent to the customer. Just look when you can.':['cost-over','margin-low','calls-over'].includes(category)?'Heads-up only. Nothing you have to do.':'Waiting on you: open the console, then approve or fix.';
  const note=ORDER_NOTE[category]||'the Blueprint is held for your review';
  return {subject:'Re: '+saleSubject(order),headers:threadReply(order),text:[(act==='Nothing you have to do.'?'For your information: ':'1 thing for you to review: ')+note+'.',act,...flags.map(f=>'- '+f.text.slice(0,300)),link(contact)].join('\n')};
 }
 const headline=PROBLEM[category];
 return {subject:'⚠️ REAL CUSTOMER — '+headline,text:['A customer who paid '+money(order.amount)+' for '+product(order)+': '+headline+'.','Money taken: yes, '+money(order.amount)+(order.status==='refunded'?' (since refunded)':'')+'.','What to do: open their record and fix it or reply.',link(contact)].join('\n')};
}

// The mail for a record that could not be read.
export function unreadVerdict(category,label=''){
 return {subject:'CHECK — could not confirm '+(category===MONEY||SALE.has(category)?'whether money moved':'a real customer')+' — look in Stripe',text:'The record behind this alert ('+(label||category.replaceAll('_',' '))+') could not be read after several tries. It is not confirmed as a sale or as a test.\n'+CONSOLE};
}

// Reads the facts and chooses the mail. A failed read retries (throws) for two tries, then says it could not check.
export async function founderVerdict(env,call,{category,target,orderId,clientId,eventId,attempts=1,owners=[],label=''}){
 let facts;
 try{facts=needsOrder(category)?await founderFacts(call,{category,target,orderId,clientId,eventId}):{};}
 catch(error){
  if(attempts<3)throw error;
  return unreadVerdict(category,label);
 }
 // A test event never reads Stripe. After two failed reads the alert goes out saying it could not tell.
 if(category===MONEY&&/^charge\.dispute\./.test(facts.exception?.event_type||'')&&!testEvent(env,facts)){
  try{facts.dispute=await stripeDispute(env,facts.exception.provider_object);}
  catch(error){if(attempts<3)throw error;}
 }
 return founderMail(env,{category,facts,owners,label});
}

// Puts the verdict on top of a detailed alert: its subject replaces the alert's, its lines lead the body.
export function leadWith(verdict,mail){
 if(!verdict)return mail;
 const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 return {...mail,subject:verdict.subject,headers:verdict.headers,text:verdict.text+'\n\n'+mail.text,
  ...(mail.html?{html:'<div style="font-family:Arial,sans-serif;max-width:600px;padding:0 0 16px;font-size:16px;white-space:pre-line">'+esc(verdict.text)+'</div>'+mail.html}:{})};
}
