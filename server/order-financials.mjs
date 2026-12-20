// Order Financials, Written Notices, Controlled Refunds & 1-Click Dispute Packet
// Covers all 4 fulfillment tiers: Blueprint ($1,500), Transformation Credited (balance + $1,500 credit locked),
// Transformation Direct ($10,000), Partnership ($25,000+), and linked Agency Fulfillment.
import {REPLY_TO} from './contact.mjs';
import {remote,rest,rpc,need,reply,uuid,HttpError} from './funnel.mjs';
import {UPGRADE_BALANCE_CENTS} from './prices.mjs';
import {buyerGiftPs} from './referral-codes.mjs';

// Schedule notes carry the gift P.S. (her ask 20 Dec 2026, "every email we send"); refund, reconciliation and
// contract-term notices stay plain, like the deletion confirmations.
export const GIFT_PS_NOTICE_KINDS=new Set(['blueprint_delay_update','blueprint_revision_window','spry_schedule_update']);

const one=async(c,t,q)=>(await rest(c,t,{...q,limit:'1'}))?.[0]||null;
const eq=v=>'eq.'+v;
const HOUR=3600000;
const DAY=86400000;
const GOODWILL_BLUEPRINT_MAX_CENTS=15000; // $150 max goodwill courtesy preserving entitlement on $1,500 Blueprint
const SETTLEMENT_RELEASE_THRESHOLD_CENTS=50000; // $500 threshold requiring signed settlement/release confirmation

const FORBIDDEN_PROVIDER_RE=/\b(claude|anthropic|gemini|openai|firecrawl|workers\s+ai|llm|large\s+language\s+model)\b/i;

export const NOTICE_KINDS=Object.freeze([
 'blueprint_delay_update',
 'blueprint_revision_window',
 'client_caused_delay_extension',
 'spry_schedule_update',
 'termination_reconciliation',
 'goodwill_refund_notice',
 'full_refund_notice'
]);

export const REFUND_KINDS=Object.freeze([
 'goodwill_courtesy',
 'cancellation_24h',
 'reconciliation_settlement',
 'duplicate_correction',
 'dispute_loss'
]);

export const AGENCY_ACTIONS=Object.freeze([
 'none',
 'freeze_stop_work',
 'rework_open'
]);

export function formatUSD(cents){
 const n=Number(cents||0);
 return '$'+(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
}

export function assertNoProviderDisclosure(text,field='message'){
 if(typeof text!=='string')return;
 const m=FORBIDDEN_PROVIDER_RE.exec(text);
 need(!m,400,`Outbound ${field} cannot reference internal model or AI vendor names ("${m?.[0]}"). Remove internal tool/provider names and try again.`);
}

export function classifyOrderTier(order){
 if(!order)return 'blueprint';
 if(order.kind==='assessment')return 'blueprint';
 if(order.p4_partnership_request_id||Number(order.amount)>=2500000)return 'partnership';
 if(order.blueprint_credit_order_id||Number(order.amount)===UPGRADE_BALANCE_CENTS)return 'transformation_credited';
 return 'transformation_direct';
}

export function tierLabel(tier,order){
 const amt=Number(order?.amount||0);
 if(tier==='blueprint')return `Blueprint ${formatUSD(amt>0?amt:150000)}`;
 if(tier==='transformation_credited'){
  const bal=amt>0?amt:UPGRADE_BALANCE_CENTS;
  const cred=Math.max(0,1000000-bal);
  return `Transformation ${formatUSD(bal)} (+${formatUSD(cred)} Credit LOCKED)`;
 }
 if(tier==='transformation_direct')return 'Transformation $10,000 Direct';
 return amt>0?`Partnership ${formatUSD(amt)}`:'Partnership';
}

export function buildNetRetainedStatement({order,tier,gross_cents,stripe_fee_cents,pass_through_cost_cents,already_refunded_cents,net_retained_cap_cents}){
 const label=tierLabel(tier,order);
 const lines=[
  `SPRY Order Financial & Net-Retained Liability Cap Statement`,
  `Order ID: ${order.id}`,
  `Service Tier: ${label}`,
  `Gross Cash Collected on This Order: ${formatUSD(gross_cents)}`,
  `Less Non-Refundable Payment-Processing Fees: ${formatUSD(stripe_fee_cents)}`,
  `Less Third-Party Pass-Through Costs Incurred for This Order: ${formatUSD(pass_through_cost_cents)}`,
  `Less Prior Refunds Issued on This Order: ${formatUSD(already_refunded_cents)}`,
  `Net-Retained Liability Cap: ${formatUSD(net_retained_cap_cents)}`,
  tier==='transformation_credited'
   ?`Note: The ${formatUSD(Math.max(0,1000000-(Number(order?.amount||0)||UPGRADE_BALANCE_CENTS)))} Blueprint credit applied at upgrade reflects completed Blueprint delivery and is locked; cash refund eligibility applies solely to cash collected on this implementation order (capped at ${formatUSD(Number(order?.amount||0)||UPGRADE_BALANCE_CENTS)} less non-refundable payment-processing fees, earned work, and third-party pass-through costs).`
   :'Note: Per our Agreement, liability and any discretionary net reconciliation are capped at net fees actually retained by We Keep You Spry after deducting non-refundable payment-processing fees and third-party pass-through costs incurred for this order.'
 ];
 const out=lines.join('\n');
 assertNoProviderDisclosure(out,'net-retained statement');
 return out;
}

export function computeOrderFinancials({
 order,
 observation=null,
 aiMicrousd=0,
 costItemsCents=0,
 orderCostEvidenceCents=0,
 agencyPaidCents=0,
 refunds=[],
 publication=null,
 now=Date.now()
}){
 const tier=classifyOrderTier(order);
 const isCompedOrZero=Boolean(order.blueprint_test_promotion_id)||order.status==='comped'||Number(order.amount)<=0;
 const gross_cents=isCompedOrZero
  ?0
  :Number.isSafeInteger(observation?.collected_cents)
   ?observation.collected_cents
   :(order.status==='paid'||order.status==='refunded'?Number(order.amount||0):0);
 const stripe_fee_observed=Number.isSafeInteger(observation?.fee_cents);
 const stripe_fee_cents=stripe_fee_observed?Math.max(0,observation.fee_cents):0;
 const ai_pass_through_cents=Math.round(Math.max(0,Number(aiMicrousd||0))/10000);
 const direct_cost_cents=Math.max(0,Number(orderCostEvidenceCents||0));
 const documented_cost_items_cents=Math.max(0,Number(costItemsCents||0));
 const agency_paid_cents=Math.max(0,Number(agencyPaidCents||0));
 const pass_through_cost_cents=ai_pass_through_cents+(direct_cost_cents>0?direct_cost_cents:documented_cost_items_cents)+agency_paid_cents;

 const ledgerRefunded=refunds.reduce((sum,r)=>sum+Math.max(0,Number(r.amount_cents||0)),0);
 const observedRefunded=Math.max(0,Number(observation?.refunded_cents||0));
 const already_refunded_cents=Math.max(observedRefunded,ledgerRefunded);
 const goodwill_refunded_cents=refunds
  .filter(r=>r.refund_kind==='goodwill_courtesy'&&r.preserves_entitlement===true)
  .reduce((sum,r)=>sum+Math.max(0,Number(r.amount_cents||0)),0);

 const refundable_remaining_cents=isCompedOrZero?0:Math.max(0,gross_cents-already_refunded_cents);
 const net_retained_cap_cents=isCompedOrZero?0:Math.max(0,gross_cents-stripe_fee_cents-pass_through_cost_cents-already_refunded_cents);

 const paidMs=order.paid_at?Date.parse(order.paid_at):NaN;
 const pubMs=publication?.published_at?Date.parse(publication.published_at):NaN;
 const cancel_24h_open=tier==='blueprint'&&!publication?.published_at&&Number.isFinite(paidMs)&&(now-paidMs)<24*HOUR;
 const cancel_24h_remaining_ms=cancel_24h_open?Math.max(0,24*HOUR-(now-paidMs)):0;
 const revision_7d_open=tier==='blueprint'&&Number.isFinite(pubMs)&&(now-pubMs)<7*DAY;
 const revision_7d_remaining_ms=revision_7d_open?Math.max(0,7*DAY-(now-pubMs)):0;

 const net_retained_statement=buildNetRetainedStatement({
  order,tier,gross_cents,stripe_fee_cents,pass_through_cost_cents,already_refunded_cents,net_retained_cap_cents
 });

 return {
  order_id:order.id,
  kind:order.kind,
  status:order.status,
  tier,
  tier_label:tierLabel(tier,order),
  is_comped_or_zero:isCompedOrZero,
  paid_at:order.paid_at||null,
  stripe_payment_intent:order.stripe_payment_intent||null,
  gross_cents,
  stripe_fee_cents,
  stripe_fee_observed,
  pass_through_cost_cents,
  cost_breakdown:{
   ai_pass_through_cents,
   direct_cost_evidence_cents:direct_cost_cents,
   cost_items_cents:documented_cost_items_cents,
   agency_paid_cents
  },
  refunded_cents:already_refunded_cents,
  goodwill_refunded_cents,
  refundable_remaining_cents,
  net_retained_cap_cents,
  dispute_state:observation?.dispute_state||'none',
  blueprint_credit_locked:tier==='transformation_credited',
  blueprint_credit_order_id:order.blueprint_credit_order_id||null,
  policy_clocks:{
   cancel_24h_open,
   cancel_24h_remaining_ms,
   revision_7d_open,
   revision_7d_remaining_ms,
   cure_14d_days:14
  },
  net_retained_statement
 };
}

export function defaultNoticeCopy(kind,{customerName='there',newTargetDate='',blockerSummary=''}={}){
 const name=customerName.trim()||'there';
 const target=newTargetDate?` by ${newTargetDate}`:' within our updated target delivery window';
 if(kind==='blueprint_delay_update'){
  return {
   subject:'Update on your SPRY AI Blueprint target delivery window',
   body:`Hi ${name},\n\nWe are currently completing our team's approval of your SPRY AI Blueprint. Due to current volume, we are adjusting our target delivery window and now expect to publish your Blueprint${target}.\n\nThis schedule update is provided proactively to keep you informed and does not modify the terms of our Agreement. Your workspace remains active, and we will notify you as soon as your Blueprint is ready.\n\nIf you have any questions, reply directly to hello@wekeepyouspry.com.\n\nBest,\nThe We Keep You Spry Team`
  };
 }
 if(kind==='blueprint_revision_window'){
  return {
   subject:'Your SPRY AI Blueprint 7-day included revision window',
   body:`Hi ${name},\n\nThis note confirms that your included 7-day Blueprint revision window is open. If you would like any adjustments to priorities, workflows, or assumptions based on your intake, please reply to hello@wekeepyouspry.com with your notes before the window closes.\n\nBest,\nThe We Keep You Spry Team`
  };
 }
 if(kind==='client_caused_delay_extension'){
  const blocker=blockerSummary.trim()||'[summarize pending client access, approval, or input]';
  return {
   subject:'Schedule update & target-date extension — SPRY Implementation',
   body:`Hi ${name},\n\nPer the scheduling and client-dependency terms of our Agreement, we are documenting a timeline extension while we await the following client-side dependency:\n\nPending dependency: ${blocker}\n\nAccordingly, our revised target milestone date is adjusted to${target}. Once this item is resolved, we will resume active delivery on the updated schedule.\n\nPlease reply to hello@wekeepyouspry.com when ready.\n\nBest,\nThe We Keep You Spry Team`
  };
 }
 if(kind==='spry_schedule_update'){
  return {
   subject:'Schedule update on your SPRY engagement',
   body:`Hi ${name},\n\nWe are writing to share an updated target schedule for your current deliverables. We now target completion${target}.\n\nThis schedule notice is provided in good faith without admission of breach or liability and does not alter the remaining terms of our Agreement. Reply to hello@wekeepyouspry.com with any questions.\n\nBest,\nThe We Keep You Spry Team`
  };
 }
 if(kind==='termination_reconciliation'){
  return {
   subject:'Written reconciliation statement — SPRY engagement',
   body:`Hi ${name},\n\nPursuant to the termination and reconciliation terms of our Agreement, please find our written reconciliation summary for this engagement reflecting cash paid on this order less earned work performed to date, non-refundable payment-processing fees, and noncancelable third-party pass-through costs incurred.\n\nAny discretionary or negotiated settlement payment is conditioned on written confirmation of full and final release. Please reply to hello@wekeepyouspry.com to confirm.\n\nBest,\nThe We Keep You Spry Team`
  };
 }
 if(kind==='goodwill_refund_notice'){
  return {
   subject:'Courtesy adjustment issued on your SPRY order',
   body:`Hi ${name},\n\nAs a goodwill courtesy and without admission of liability, we have issued a partial refund to your original payment method. Please allow 5–10 business days for your card issuer to post the credit.\n\nYour workspace, deliverable access, and any applicable upgrade credit remain completely active and unchanged.\n\nBest,\nThe We Keep You Spry Team`
  };
 }
 return {
  subject:'Refund confirmation — We Keep You Spry',
  body:`Hi ${name},\n\nWe have processed a refund on your order to your original payment method. Please allow 5–10 business days for your card issuer to post the credit.\n\nThis refund is issued in full resolution of the refunded order and without admission of liability. If you have questions, contact hello@wekeepyouspry.com.\n\nBest,\nThe We Keep You Spry Team`
 };
}

export function validateRefundRequest({order,financials,body}){
 need(!financials.is_comped_or_zero,409,'Complimentary ($0 / TEST100) orders cannot be refunded.');
 need(order.status==='paid'||order.status==='refunded',409,'Only paid orders can be refunded.');
 need(/^pi_[A-Za-z0-9]+$/.test(order.stripe_payment_intent||''),409,'Order is missing a verified Stripe PaymentIntent.');

 const amount_cents=Number(body.amount_cents);
 need(Number.isSafeInteger(amount_cents)&&amount_cents>0,400,'Refund amount must be a positive integer in cents.');
 need(amount_cents<=financials.refundable_remaining_cents,409,`Refund amount (${formatUSD(amount_cents)}) exceeds remaining refundable cash on this order (${formatUSD(financials.refundable_remaining_cents)}).`);

 const refund_kind=body.refund_kind;
 need(REFUND_KINDS.includes(refund_kind),400,'Select a valid refund type.');

 const reason=typeof body.reason==='string'?body.reason.trim():'';
 need(reason.length>=8&&reason.length<=1000&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(body.reason||''),400,'Provide a safe audit reason between 8 and 1,000 characters.');

 const idempotency_key=typeof body.idempotency_key==='string'?body.idempotency_key.trim():'';
 need(/^[A-Za-z0-9_.:-]{8,128}$/.test(idempotency_key),400,'A valid idempotency key (8–128 safe characters) is required.');

 const agency_action=body.agency_action??'none';
 need(AGENCY_ACTIONS.includes(agency_action),400,'Invalid agency action.');

 if(refund_kind==='cancellation_24h'){
  need(financials.tier==='blueprint',409,'24-hour pre-delivery cancellation applies only to Blueprint orders.');
  need(financials.policy_clocks.cancel_24h_open,409,'The 24-hour pre-delivery cancellation window has closed or the Blueprint is already delivered.');
 }

 const preserves_entitlement=refund_kind==='goodwill_courtesy';
 if(preserves_entitlement&&financials.tier==='blueprint'){
  need(financials.goodwill_refunded_cents+amount_cents<=GOODWILL_BLUEPRINT_MAX_CENTS,409,`Goodwill courtesy refunds that preserve Blueprint entitlement are capped at ${formatUSD(GOODWILL_BLUEPRINT_MAX_CENTS)} total.`);
 }

 const settlement_release_confirmed=body.settlement_release_confirmed===true;
 if(amount_cents>SETTLEMENT_RELEASE_THRESHOLD_CENTS&&refund_kind!=='cancellation_24h'){
  need(settlement_release_confirmed,400,`Refunds over ${formatUSD(SETTLEMENT_RELEASE_THRESHOLD_CENTS)} require confirmed written Settlement & Release agreement before issuing.`);
 }

 const send_email=body.send_email!==false;
 if(send_email&&typeof body.email_body==='string'&&body.email_body.trim()){
  assertNoProviderDisclosure(body.email_body,'refund notice email');
 }
 if(send_email&&typeof body.email_subject==='string'&&body.email_subject.trim()){
  assertNoProviderDisclosure(body.email_subject,'refund notice subject');
 }

 return {amount_cents,refund_kind,preserves_entitlement,reason,idempotency_key,settlement_release_confirmed,agency_action,send_email};
}

async function sendResendEmail(env,request,{to,subject,text,idempotencyKey}){
 assertNoProviderDisclosure(subject,'email subject');
 assertNoProviderDisclosure(text,'email body');
 const from=env.SPRY_EMAIL_FROM||'We Keep You Spry <hello@wekeepyouspry.com>';
 need(env.SPRY_RESEND_KEY,503,'Email service (Resend) is not configured.');
 const r=await request('https://api.resend.com/emails',{
  method:'POST',
  headers:{
   Authorization:'Bearer '+env.SPRY_RESEND_KEY,
   'Content-Type':'application/json',
   'Idempotency-Key':idempotencyKey
  },
  body:JSON.stringify({from,reply_to:REPLY_TO,to:[to],subject,text})
 });
 need(r?.id,502,'Email delivery receipt missing.');
 return r.id;
}

async function loadOrderContext(call,{clientId=null,orderId=null}){
 let targetClientId=clientId;
 let contact=null;
 let orders=[];
 if(orderId){
  need(uuid.test(orderId),400,'Invalid order ID.');
  const ord=await one(call,'spry_orders',{id:eq(orderId)});
  need(ord,404,'Order not found.');
  contact=await one(call,'spry_contacts',{id:eq(ord.contact_id)});
  targetClientId=contact?.client_id||null;
  orders=[ord];
 }else{
  need(uuid.test(clientId||''),400,'Valid client or order ID required.');
  contact=await one(call,'spry_contacts',{client_id:eq(clientId)});
  if(contact){
   orders=await rest(call,'spry_orders',{contact_id:eq(contact.id),order:'created_at.desc',limit:'50'});
  }
 }
 const client=targetClientId?await one(call,'spry_clients',{id:eq(targetClientId)}):null;
 const publication=targetClientId?await one(call,'spry_assessment_publications',{client_id:eq(targetClientId)}):null;

 // Load AI reservations (for pass-through cost) and blueprint cost items for this workspace
 let aiMicrousd=0;
 let costItemsCents=0;
 let agencyProjects=[];
 if(targetClientId){
  const [aiRows,costItems,wlProjects]=await Promise.all([
   rest(call,'spry_ai_reservations',{client_id:eq(targetClientId),select:'reported_microusd,reserved_microusd,receipt_state',limit:'200'}).catch(()=>[]),
   rest(call,'spry_blueprint_cost_items',{client_id:eq(targetClientId),applicable:'eq.true',select:'total_cents,proposal_revision',limit:'200'}).catch(()=>[]),
   rest(call,'spry_wl_projects',{client_id:eq(targetClientId),select:'id,alias,agency_id,implementation_order_id,wholesale_cents,p4_deposit_cents,state,due,created_at',limit:'50'}).catch(()=>[])
  ]);
  aiMicrousd=(aiRows||[]).reduce((sum,r)=>sum+Number(r.receipt_state==='received'&&r.reported_microusd!=null?r.reported_microusd:r.reserved_microusd||0),0);
  if(costItems?.length){
   const maxRev=Math.max(...costItems.map(x=>Number(x.proposal_revision||0)));
   costItemsCents=costItems.filter(x=>Number(x.proposal_revision||0)===maxRev).reduce((s,x)=>s+Number(x.total_cents||0),0);
  }
  agencyProjects=wlProjects||[];
 }

 const enriched=await Promise.all(orders.map(async ord=>{
  const [obs,refunds,notices,costEv]=await Promise.all([
   one(call,'spry_financial_observations',{order_id:eq(ord.id)}).catch(()=>null),
   rest(call,'spry_order_refunds',{order_id:eq(ord.id),order:'created_at.desc',limit:'50'}).catch(()=>[]),
   rest(call,'spry_order_notices',{order_id:eq(ord.id),order:'created_at.desc',limit:'50'}).catch(()=>[]),
   one(call,'spry_p3_order_cost_evidence',{order_id:eq(ord.id),order:'recorded_at.desc,id.desc'}).catch(()=>null)
  ]);
  const linkedProject=agencyProjects.find(p=>p.implementation_order_id===ord.id)||(ord.kind==='implementation'?agencyProjects[0]||null:null);
  let agencyPaidCents=0;
  if(linkedProject){
   const items=await rest(call,'spry_wl_items',{project_id:eq(linkedProject.id),kind:'in.(invoice,expense)',state:'eq.paid',select:'amount_cents',limit:'100'}).catch(()=>[]);
   agencyPaidCents=(items||[]).reduce((s,i)=>s+Number(i.amount_cents||0),0);
  }
  const fin=computeOrderFinancials({
   order:ord,
   observation:obs,
   aiMicrousd:ord.kind==='assessment'?aiMicrousd:0,
   costItemsCents:ord.kind==='assessment'?costItemsCents:0,
   orderCostEvidenceCents:costEv?.direct_cost_cents||0,
   agencyPaidCents,
   refunds:refunds||[],
   publication:ord.kind==='assessment'?publication:null
  });
  return {
   ...fin,
   agency_project:linkedProject?{id:linkedProject.id,alias:linkedProject.alias,state:linkedProject.state,wholesale_cents:linkedProject.wholesale_cents,p4_deposit_cents:linkedProject.p4_deposit_cents,due:linkedProject.due}:null,
   refunds:refunds||[],
   notices:notices||[]
  };
 }));

 return {
  client:client?{id:client.id,name:client.name,service_tier:client.service_tier,phase:client.phase}:null,
  contact:contact?{id:contact.id,name:contact.name,email:contact.email,company:contact.company||'',stage:contact.stage}:null,
  orders:enriched,
  agency_projects:agencyProjects
 };
}

export async function orderFinancialsAdmin({env,call,userCall,path,method,query,body={},user,request=remote}){
 need(await rpc(userCall,'spry_founder_session_allowed',{})===true,403,'Founder MFA required.');
 need(await rpc(userCall,'spry_blueprint_owner_allowed',{})===true,403,'Blueprint owner access and MFA required.');

 // 1. GET admin/commercial/order-financials?client=<uuid> | ?order=<uuid>
 if(path==='admin/commercial/order-financials'&&method==='GET'){
  const clientId=query.get('client');
  const orderId=query.get('order');
  return reply(await loadOrderContext(call,{clientId,orderId}));
 }

 // 2. POST admin/commercial/order-notice
 if(path==='admin/commercial/order-notice'&&method==='POST'){
  need(uuid.test(body.order_id||''),400,'Select a valid order.');
  need(NOTICE_KINDS.includes(body.notice_kind),400,'Select a valid notice type.');
  const subject=typeof body.subject==='string'?body.subject.trim():'';
  const text=typeof body.body==='string'?body.body.trim():'';
  need(subject.length>=3&&subject.length<=300,400,'Subject must be 3–300 characters.');
  need(text.length>=10&&text.length<=20000,400,'Notice body must be 10–20,000 characters.');
  assertNoProviderDisclosure(subject,'notice subject');
  assertNoProviderDisclosure(text,'notice body');

  let newTargetDate=null;
  if(body.new_target_date){
   need(/^\d{4}-\d{2}-\d{2}$/.test(String(body.new_target_date)),400,'Target date must be YYYY-MM-DD.');
   newTargetDate=String(body.new_target_date);
  }
  const blockerSummary=typeof body.blocker_summary==='string'?body.blocker_summary.trim():'';
  if(body.notice_kind==='client_caused_delay_extension'){
   need(blockerSummary.length>=5&&blockerSummary.length<=1000,400,'Client-caused delay extension requires a clear blocker summary (5–1,000 chars).');
   need(!!newTargetDate,400,'Client-caused delay extension requires a revised target date.');
   assertNoProviderDisclosure(blockerSummary,'blocker summary');
  }

  const ctx=await loadOrderContext(call,{orderId:body.order_id});
  need(ctx.contact?.email,409,'Customer email unavailable for this order.');

  const idemKey=typeof body.idempotency_key==='string'&&/^[A-Za-z0-9_.:-]{8,128}$/.test(body.idempotency_key)
   ?body.idempotency_key
   :'notice-'+body.order_id+'-'+crypto.randomUUID();
  const gift=GIFT_PS_NOTICE_KINDS.has(body.notice_kind)&&ctx.contact?.id?await buyerGiftPs(env,call,ctx.contact.id,ctx.contact.email,request):{text:''};
  const resendId=await sendResendEmail(env,request,{
   to:ctx.contact.email,
   subject,
   text:gift.text?text+'\n\n'+gift.text:text,
   idempotencyKey:idemKey
  });

  const rows=await rest(call,'spry_order_notices',{},'POST',{
   order_id:body.order_id,
   client_id:ctx.client?.id||null,
   notice_kind:body.notice_kind,
   subject,
   body:text,
   new_target_date:newTargetDate,
   blocker_summary:blockerSummary||null,
   resend_email_id:resendId,
   actor:user?.id||null
  });
  return reply({ok:true,notice:rows?.[0]||null,resend_email_id:resendId});
 }

 // 3. POST admin/commercial/order-refund
 if(path==='admin/commercial/order-refund'&&method==='POST'){
  need(uuid.test(body.order_id||''),400,'Select a valid order.');
  const order=await one(call,'spry_orders',{id:eq(body.order_id)});
  need(order,404,'Order not found.');
  const ctx=await loadOrderContext(call,{orderId:order.id});
  const fin=ctx.orders[0];
  need(fin,404,'Order financial summary unavailable.');

  // Check idempotent replay first
  if(typeof body.idempotency_key==='string'&&body.idempotency_key.trim()){
   const prior=await one(call,'spry_order_refunds',{idempotency_key:eq(body.idempotency_key.trim())});
   if(prior)return reply({ok:true,idempotent_replay:true,refund:prior,stripe_refund_id:prior.stripe_refund_id});
  }

  const v=validateRefundRequest({order,financials:fin,body});
  need(env.SPRY_STRIPE_SECRET,503,'Stripe secret key is not configured.');

  const stripeBody=new URLSearchParams({
   payment_intent:order.stripe_payment_intent,
   amount:String(v.amount_cents),
   reason:'requested_by_customer',
   'metadata[order_id]':order.id,
   'metadata[refund_kind]':v.refund_kind,
   'metadata[preserves_entitlement]':String(v.preserves_entitlement)
  });
  const stripeRefund=await request('https://api.stripe.com/v1/refunds',{
   method:'POST',
   headers:{
    Authorization:'Bearer '+env.SPRY_STRIPE_SECRET,
    'Content-Type':'application/x-www-form-urlencoded',
    'Idempotency-Key':v.idempotency_key
   },
   body:stripeBody
  });
  need(stripeRefund?.id&&/^re_[A-Za-z0-9]+$/.test(stripeRefund.id),502,'Stripe refund confirmation missing.');

  const newTotalRefunded=fin.refunded_cents+v.amount_cents;
  const newNetRetainedSnapshot=Math.max(0,fin.gross_cents-fin.stripe_fee_cents-fin.pass_through_cost_cents-newTotalRefunded);

  // Record refund row FIRST so spry_private.goodwill_refunded_cents sees it before spry_observe_payment runs!
  const inserted=await rest(call,'spry_order_refunds',{},'POST',{
   order_id:order.id,
   client_id:ctx.client?.id||null,
   amount_cents:v.amount_cents,
   refund_kind:v.refund_kind,
   preserves_entitlement:v.preserves_entitlement,
   stripe_refund_id:stripeRefund.id,
   idempotency_key:v.idempotency_key,
   reason:v.reason,
   settlement_release_confirmed:v.settlement_release_confirmed,
   agency_action:v.agency_action,
   net_retained_snapshot_cents:newNetRetainedSnapshot,
   actor:user?.id||null
  });
  const refundRow=inserted?.[0]||null;

  // Keep spry_financial_observations in sync via spry_observe_payment
  try{
   await rpc(call,'spry_observe_payment',{
    p_order:order.id,
    p_intent:order.stripe_payment_intent,
    p_collected:fin.gross_cents,
    p_refunded:newTotalRefunded,
    p_fee:fin.stripe_fee_observed?fin.stripe_fee_cents:null,
    p_dispute:fin.dispute_state
   });
  }catch{/* reconcile tick will catch up if observation was not yet initialized */}

  // If full/non-goodwill refund on Blueprint, cancel any scheduled release so it never auto-publishes
  if(!v.preserves_entitlement&&fin.tier==='blueprint'&&ctx.client?.id){
   try{
    await rest(call,'spry_blueprint_revisions',{client_id:eq(ctx.client.id),state:'eq.scheduled'},'PATCH',{state:'held',scheduled_release_at:null});
   }catch{}
  }

  // Linked Agency Action (zero customer PII in any partner-facing message)
  let agencyResult={action:v.agency_action,applied:false};
  const proj=fin.agency_project;
  if(v.agency_action!=='none'&&proj?.id){
   if(v.agency_action==='freeze_stop_work'){
    await rest(call,'spry_wl_projects',{id:eq(proj.id),state:'in.(draft,offered,accepted)'},'PATCH',{state:'revoked'}).catch(()=>{});
    await rest(call,'spry_wl_items',{},'POST',{
     project_id:proj.id,
     kind:'blocker',
     title:'STOP-WORK ORDER — Engagement Frozen',
     body:`Work Order for project alias "${proj.alias}" is paused immediately pending commercial reconciliation. Do not incur additional hours or third-party expenses until written clearance is issued.`,
     state:'approved',
     actor:user?.id
    }).catch(()=>{});
    agencyResult={action:'freeze_stop_work',applied:true,project_id:proj.id,alias:proj.alias};
   }else if(v.agency_action==='rework_open'){
    await rest(call,'spry_wl_items',{},'POST',{
     project_id:proj.id,
     kind:'task',
     title:'Defect Rework Opened (No Duplicate Milestone Pay)',
     body:`Defect remediation opened for project alias "${proj.alias}" under existing work-order quality obligations. No additional milestone compensation is authorized.`,
     state:'assigned',
     actor:user?.id
    }).catch(()=>{});
    agencyResult={action:'rework_open',applied:true,project_id:proj.id,alias:proj.alias};
   }
  }

  // Optional non-admission customer confirmation email via Resend
  let noticeRow=null;
  if(v.send_email&&ctx.contact?.email){
   const noticeKind=v.preserves_entitlement?'goodwill_refund_notice':'full_refund_notice';
   const defaults=defaultNoticeCopy(noticeKind,{customerName:ctx.contact.name});
   const emailSubject=(typeof body.email_subject==='string'&&body.email_subject.trim())||defaults.subject;
   const emailBody=(typeof body.email_body==='string'&&body.email_body.trim())||`${defaults.body}\n\nRefund amount: ${formatUSD(v.amount_cents)}\nReference: ${stripeRefund.id}`;
   const resendId=await sendResendEmail(env,request,{
    to:ctx.contact.email,
    subject:emailSubject,
    text:emailBody,
    idempotencyKey:'refund-notice-'+v.idempotency_key
   });
   if(refundRow?.id){
    await rest(call,'spry_order_refunds',{id:eq(refundRow.id)},'PATCH',{notice_email_id:resendId}).catch(()=>{});
   }
   const nRows=await rest(call,'spry_order_notices',{},'POST',{
    order_id:order.id,
    client_id:ctx.client?.id||null,
    notice_kind:noticeKind,
    subject:emailSubject,
    body:emailBody,
    resend_email_id:resendId,
    actor:user?.id||null
   }).catch(()=>[]);
   noticeRow=nRows?.[0]||null;
  }

  return reply({
   ok:true,
   refund:refundRow,
   stripe_refund_id:stripeRefund.id,
   preserves_entitlement:v.preserves_entitlement,
   net_retained_snapshot_cents:newNetRetainedSnapshot,
   agency_result:agencyResult,
   notice:noticeRow
  });
 }

 // 4. GET admin/commercial/dispute-packet?order=<uuid>
 if(path==='admin/commercial/dispute-packet'&&method==='GET'){
  const orderId=query.get('order');
  need(uuid.test(orderId||''),400,'Valid order ID required.');
  const order=await one(call,'spry_orders',{id:eq(orderId)});
  need(order,404,'Order not found.');
  const ctx=await loadOrderContext(call,{orderId:order.id});
  const fin=ctx.orders[0];

  const [acceptance,signature,publication,pubHistory]=await Promise.all([
   one(call,'spry_agreement_acceptances',{order_id:eq(order.id)}).catch(()=>null),
   one(call,'spry_external_signatures',{order_id:eq(order.id)}).catch(()=>null),
   ctx.client?.id?one(call,'spry_assessment_publications',{client_id:eq(ctx.client.id)}).catch(()=>null):null,
   ctx.client?.id?rest(call,'spry_blueprint_publication_history',{client_id:eq(ctx.client.id),select:'revision,report_sha256,published_at',order:'revision.desc',limit:'10'}).catch(()=>[]):[]
  ]);
  const template=acceptance?.template_id
   ?await one(call,'spry_agreement_templates',{id:eq(acceptance.template_id),select:'id,kind,version,body_hash,counsel_reference,published_at'}).catch(()=>null)
   :null;

  const noticeIds=(fin.notices||[]).map(n=>n.resend_email_id).filter(Boolean);
  const emailEvents=noticeIds.length
   ?await rest(call,'spry_email_events',{provider_id:`in.(${noticeIds.join(',')})`,order:'created_at.asc',limit:'100'}).catch(()=>[])
   :[];

  const packet={
   packet_version:'2026-12-07-v1',
   generated_at:new Date().toISOString(),
   order:{
    id:order.id,
    tier:fin.tier,
    tier_label:fin.tier_label,
    kind:order.kind,
    status:order.status,
    amount_cents:order.amount,
    paid_at:order.paid_at,
    stripe_session:order.stripe_session||null,
    stripe_payment_intent:order.stripe_payment_intent||null,
    blueprint_credit_order_id:order.blueprint_credit_order_id||null,
    blueprint_credit_locked:fin.blueprint_credit_locked
   },
   customer:{
    client_id:ctx.client?.id||null,
    name:ctx.contact?.name||ctx.client?.name||null,
    company:ctx.contact?.company||null,
    email:ctx.contact?.email||null
   },
   net_retained_liability_cap:{
    gross_cents:fin.gross_cents,
    stripe_fee_cents:fin.stripe_fee_cents,
    pass_through_cost_cents:fin.pass_through_cost_cents,
    refunded_cents:fin.refunded_cents,
    goodwill_refunded_cents:fin.goodwill_refunded_cents,
    net_retained_cap_cents:fin.net_retained_cap_cents,
    dispute_state:fin.dispute_state,
    statement:fin.net_retained_statement
   },
   agreement_acceptance:acceptance?{
    id:acceptance.id,
    template_id:acceptance.template_id,
    template_kind:template?.kind||null,
    template_version:template?.version||null,
    template_body_hash:template?.body_hash||null,
    counsel_reference:template?.counsel_reference||null,
    signer_name:acceptance.signer_name,
    signer_email:acceptance.signer_email,
    accepted_at:acceptance.accepted_at
   }:null,
   external_signature:signature?{
    id:signature.id,
    state:signature.state,
    provider_document_id:signature.provider_document_id||null,
    verified_at:signature.verified_at||null,
    signer_name:signature.signer_name,
    signer_email:signature.signer_email,
    source_sha256:signature.source_sha256||null,
    archive_sha256:signature.archive_sha256||null,
    archive_path:signature.archive_path||null
   }:null,
   delivery_proof:publication?{
    published_at:publication.published_at,
    report_sha256:publication.report_sha256,
    publication_history:pubHistory||[]
   }:null,
   written_notices:(fin.notices||[]).map(n=>({
    id:n.id,
    notice_kind:n.notice_kind,
    subject:n.subject,
    new_target_date:n.new_target_date||null,
    blocker_summary:n.blocker_summary||null,
    resend_email_id:n.resend_email_id||null,
    created_at:n.created_at
   })),
   refund_ledger:(fin.refunds||[]).map(r=>({
    id:r.id,
    amount_cents:r.amount_cents,
    refund_kind:r.refund_kind,
    preserves_entitlement:r.preserves_entitlement,
    stripe_refund_id:r.stripe_refund_id||null,
    reason:r.reason,
    settlement_release_confirmed:r.settlement_release_confirmed,
    agency_action:r.agency_action,
    net_retained_snapshot_cents:r.net_retained_snapshot_cents,
    created_at:r.created_at
   })),
   email_delivery_events:emailEvents
  };

  // Guarantee zero internal AI vendor names leak into the dispute packet
  assertNoProviderDisclosure(JSON.stringify(packet),'dispute packet');
  return reply(packet);
 }

 return null;
}
