import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 assertNoProviderDisclosure,
 classifyOrderTier,
 computeOrderFinancials,
 defaultNoticeCopy,
 validateRefundRequest,
 orderFinancialsAdmin,
 NOTICE_KINDS
} from '../server/order-financials.mjs';

const clientId='11111111-1111-4111-8111-111111111111';
const contactId='22222222-2222-4222-8222-222222222222';
const bpOrderId='33333333-3333-4333-8333-333333333333';
const txCreditedOrderId='44444444-4444-4444-8444-444444444444';
const txDirectOrderId='55555555-5555-4555-8555-555555555555';
const partOrderId='66666666-6666-4666-8666-666666666666';
const projectId='77777777-7777-4777-8777-777777777777';
const actorId='88888888-8888-4888-8888-888888888888';

const now=Date.parse('2026-12-07T20:00:00Z');

// 1. Net-retained math & tier classification
const bpOrder={
 id:bpOrderId,contact_id:contactId,kind:'assessment',status:'paid',amount:150000,
 paid_at:'2026-12-07T10:00:00Z',stripe_payment_intent:'pi_bp123',stripe_session:'cs_live_bp123'
};
const bpFin=computeOrderFinancials({
 order:bpOrder,
 observation:{collected_cents:150000,refunded_cents:10000,fee_cents:4380,dispute_state:'none'},
 aiMicrousd:1850000, // $1.85 -> 185 cents
 costItemsCents:500,
 refunds:[{amount_cents:10000,refund_kind:'goodwill_courtesy',preserves_entitlement:true}],
 publication:null,
 now
});
assert.equal(bpFin.tier,'blueprint');
assert.equal(bpFin.gross_cents,150000);
assert.equal(bpFin.stripe_fee_cents,4380);
assert.equal(bpFin.pass_through_cost_cents,685); // 185 AI + 500 cost items
assert.equal(bpFin.refunded_cents,10000);
assert.equal(bpFin.goodwill_refunded_cents,10000);
assert.equal(bpFin.refundable_remaining_cents,140000);
assert.equal(bpFin.net_retained_cap_cents,150000-4380-685-10000);
assert.equal(bpFin.policy_clocks.cancel_24h_open,true);
assert.ok(bpFin.net_retained_statement.includes('non-refundable payment-processing fees and third-party pass-through costs'));
assertNoProviderDisclosure(bpFin.net_retained_statement,'net-retained statement');

// 2. $0 / TEST100 comped order refusal
const compedOrder={...bpOrder,status:'comped',blueprint_test_promotion_id:'promo_test100'};
const compedFin=computeOrderFinancials({order:compedOrder,now});
assert.equal(compedFin.is_comped_or_zero,true);
assert.equal(compedFin.refundable_remaining_cents,0);
assert.throws(()=>validateRefundRequest({
 order:compedOrder,
 financials:compedFin,
 body:{amount_cents:10000,refund_kind:'goodwill_courtesy',reason:'Testing comped refund block',idempotency_key:'idem-comped-1'}
}),/TEST100|Complimentary/);

// 3. $8,500 credit-lock cap on credited Transformation
const txCredited={
 id:txCreditedOrderId,contact_id:contactId,kind:'implementation',status:'paid',amount:850000,
 blueprint_credit_order_id:bpOrderId,paid_at:'2026-12-01T12:00:00Z',stripe_payment_intent:'pi_tx8500'
};
const txCreditedFin=computeOrderFinancials({
 order:txCredited,
 observation:{collected_cents:850000,refunded_cents:0,fee_cents:24680,dispute_state:'none'},
 agencyPaidCents:150000,
 now
});
assert.equal(classifyOrderTier(txCredited),'transformation_credited');
assert.equal(txCreditedFin.blueprint_credit_locked,true);
assert.equal(txCreditedFin.refundable_remaining_cents,850000);
assert.equal(txCreditedFin.net_retained_cap_cents,850000-24680-150000);
// Exceeding $8,500 (e.g. trying to refund $10,000 including locked Blueprint credit) MUST fail
assert.throws(()=>validateRefundRequest({
 order:txCredited,
 financials:txCreditedFin,
 body:{amount_cents:1000000,refund_kind:'reconciliation_settlement',reason:'Trying to refund locked credit',idempotency_key:'idem-overcap-1',settlement_release_confirmed:true}
}),/exceeds remaining refundable cash/);
// Direct $10,000 & Partnership $30,000 classification
assert.equal(classifyOrderTier({id:txDirectOrderId,kind:'implementation',amount:1000000}),'transformation_direct');
assert.equal(classifyOrderTier({id:partOrderId,kind:'implementation',amount:3000000,p4_partnership_request_id:'99999999-9999-4999-8999-999999999999'}),'partnership');

// 4. Settlement Release Gate (> $500 requires settlement_release_confirmed === true)
assert.throws(()=>validateRefundRequest({
 order:txCredited,
 financials:txCreditedFin,
 body:{amount_cents:50100,refund_kind:'reconciliation_settlement',reason:'Partial reconciliation settlement',idempotency_key:'idem-release-1',settlement_release_confirmed:false}
}),/Settlement & Release/);
const okSettlement=validateRefundRequest({
 order:txCredited,
 financials:txCreditedFin,
 body:{amount_cents:50100,refund_kind:'reconciliation_settlement',reason:'Signed settlement release on file',idempotency_key:'idem-release-2',settlement_release_confirmed:true,agency_action:'freeze_stop_work'}
});
assert.equal(okSettlement.settlement_release_confirmed,true);
assert.equal(okSettlement.preserves_entitlement,false);

// 24h Blueprint cancellation ($1,500) does NOT require settlement release checkbox
const bpFreshFin=computeOrderFinancials({
 order:bpOrder,
 observation:{collected_cents:150000,refunded_cents:0,fee_cents:4380,dispute_state:'none'},
 now
});
const okCancel24=validateRefundRequest({
 order:bpOrder,
 financials:bpFreshFin,
 body:{amount_cents:150000,refund_kind:'cancellation_24h',reason:'Buyer requested cancel within 24 hours',idempotency_key:'idem-cancel24-1',settlement_release_confirmed:false}
});
assert.equal(okCancel24.preserves_entitlement,false);

// Blueprint goodwill cap ($150 max)
assert.throws(()=>validateRefundRequest({
 order:bpOrder,
 financials:bpFin, // already has $100 goodwill
 body:{amount_cents:10000,refund_kind:'goodwill_courtesy',reason:'Second $100 goodwill attempt',idempotency_key:'idem-gw-over'}
}),/capped at \$150\.00/);
const okGoodwill=validateRefundRequest({
 order:bpOrder,
 financials:bpFin, // already has $100 goodwill; +$50 = $150 OK
 body:{amount_cents:5000,refund_kind:'goodwill_courtesy',reason:'Additional $50 courtesy for delay',idempotency_key:'idem-gw-ok'}
});
assert.equal(okGoodwill.preserves_entitlement,true);

// 5. assertNoProviderDisclosure blocks AI vendor names
for(const forbidden of ['We ran Claude on your draft','Anthropic API outage','Gemini reviewer flagged this','OpenAI delay','Firecrawl scrape failed','Workers AI fallback','Our LLM pipeline']){
 assert.throws(()=>assertNoProviderDisclosure(forbidden,'notice'),/internal model or AI vendor/i);
}
assertNoProviderDisclosure('Our senior team is completing your Blueprint review and deducting third-party pass-through costs.','notice');

// 6. Non-admission default copy passes provider check for all notice kinds
for(const kind of NOTICE_KINDS){
 const copy=defaultNoticeCopy(kind,{customerName:'Jordan',newTargetDate:'2026-12-10',blockerSummary:'Pending CRM admin credentials'});
 assert.ok(copy.subject.length>=10);
 assert.ok(copy.body.length>=50);
 assertNoProviderDisclosure(copy.subject,'default subject');
 assertNoProviderDisclosure(copy.body,'default body');
}

// 7. End-to-end route tests with mocked DB + Stripe + Resend
const dbOps=[];
const savedRefunds=[];
const savedNotices=[];
const savedWlItems=[];
let observedRefunded=0;

const mockCall=async(path,method='GET',body=null)=>{
 dbOps.push({method,path,body});
 if(path.startsWith('/rest/v1/rpc/spry_observe_payment')){
  // Verify refund row was ALREADY inserted before spry_observe_payment ran!
  assert.ok(savedRefunds.length>=1,'Refund row must be recorded BEFORE spry_observe_payment runs');
  observedRefunded=body.p_refunded;
  return null;
 }
 if(path.startsWith('/rest/v1/spry_orders')){
  if(path.includes(txCreditedOrderId))return [txCredited];
  return [bpOrder];
 }
 if(path.startsWith('/rest/v1/spry_contacts'))return [{id:contactId,client_id:clientId,name:'Jordan Reed',company:'Acme Ops',email:'jordan@acme.example',stage:'assessment_paid'}];
 if(path.startsWith('/rest/v1/spry_clients'))return [{id:clientId,name:'Acme Ops',service_tier:'assessment',phase:'Assessment'}];
 if(path.startsWith('/rest/v1/spry_financial_observations')){
  if(path.includes(txCreditedOrderId))return [{order_id:txCreditedOrderId,intent_id:'pi_tx8500',collected_cents:850000,refunded_cents:0,fee_cents:24680,dispute_state:'none'}];
  return [{order_id:bpOrderId,intent_id:'pi_bp123',collected_cents:150000,refunded_cents:observedRefunded,fee_cents:4380,dispute_state:'none'}];
 }
 if(path.startsWith('/rest/v1/spry_ai_reservations'))return [{reported_microusd:15000000,reserved_microusd:20000000,receipt_state:'received'}];
 if(path.startsWith('/rest/v1/spry_blueprint_cost_items'))return [];
 if(path.startsWith('/rest/v1/spry_p3_order_cost_evidence'))return [];
 if(path.startsWith('/rest/v1/spry_wl_projects')){
  if(method==='PATCH')return [{id:projectId,state:'revoked'}];
  return [{id:projectId,alias:'PRJ-ALPHA',agency_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',implementation_order_id:txCreditedOrderId,wholesale_cents:400000,p4_deposit_cents:100000,state:'accepted',due:'2026-12-30'}];
 }
 if(path.startsWith('/rest/v1/spry_wl_items')){
  if(method==='POST'){savedWlItems.push(body);return [{id:'item-1',...body}];}
  return [{amount_cents:100000}];
 }
 if(path.startsWith('/rest/v1/spry_order_refunds')){
  if(method==='POST'){const row={id:'ref-row-1',created_at:'2026-12-07T20:00:00Z',...body};savedRefunds.push(row);return [row];}
  if(method==='PATCH')return savedRefunds;
  if(path.includes('idempotency_key'))return [];
  return savedRefunds;
 }
 if(path.startsWith('/rest/v1/spry_order_notices')){
  if(method==='POST'){const row={id:'not-row-1',created_at:'2026-12-07T20:00:00Z',...body};savedNotices.push(row);return [row];}
  return savedNotices;
 }
 if(path.startsWith('/rest/v1/spry_agreement_acceptances'))return [{id:'acc-1',order_id:bpOrderId,template_id:'tmpl-1',signer_name:'Jordan Reed',signer_email:'jordan@acme.example',accepted_at:'2026-12-07T09:59:00Z'}];
 if(path.startsWith('/rest/v1/spry_agreement_templates'))return [{id:'tmpl-1',kind:'assessment',version:4,body_hash:'b'.repeat(64),counsel_reference:'COUNSEL-2026-12-06',published_at:'2026-12-06T00:00:00Z'}];
 if(path.startsWith('/rest/v1/spry_external_signatures'))return [{id:'sig-1',order_id:bpOrderId,state:'completed',provider_document_id:'sw_doc_123',verified_at:'2026-12-07T09:59:30Z',signer_name:'Jordan Reed',signer_email:'jordan@acme.example',source_sha256:'c'.repeat(64),archive_sha256:'d'.repeat(64),archive_path:'signwell/sig-1/sw_doc_123.pdf'}];
 if(path.startsWith('/rest/v1/spry_assessment_publications'))return [{client_id:clientId,published_at:'2026-12-07T18:00:00Z',report_sha256:'e'.repeat(64)}];
 if(path.startsWith('/rest/v1/spry_blueprint_publication_history'))return [{revision:1,report_sha256:'e'.repeat(64),published_at:'2026-12-07T18:00:00Z'}];
 if(path.startsWith('/rest/v1/spry_email_events'))return [{event_id:'ev-1',provider_id:'em_123',event_type:'email.delivered',created_at:'2026-12-07T20:01:00Z'}];
 return [];
};
const mockUserCall=async(path)=>{
 if(path.includes('spry_founder_session_allowed'))return true;
 if(path.includes('spry_blueprint_owner_allowed'))return true;
 return null;
};
const mockRemote=async(url,opts)=>{
 if(String(url).includes('api.stripe.com/v1/refunds'))return {id:'re_mock12345',status:'succeeded'};
 if(String(url).includes('api.resend.com/emails'))return {id:'em_123'};
 throw Error('Unexpected remote: '+url);
};
const env={SPRY_STRIPE_SECRET:'sk_live_mock',SPRY_RESEND_KEY:'re_mock',SPRY_EMAIL_FROM:'We Keep You Spry <hello@wekeepyouspry.com>'};

// 7a. Issue $100 goodwill refund on Blueprint
const refundRes=await orderFinancialsAdmin({
 env,call:mockCall,userCall:mockUserCall,
 path:'admin/commercial/order-refund',method:'POST',query:new URLSearchParams(),
 body:{
  order_id:bpOrderId,amount_cents:10000,refund_kind:'goodwill_courtesy',
  reason:'Courtesy adjustment for extended senior-team review queue.',
  idempotency_key:'idem-bp-goodwill-1',settlement_release_confirmed:false,agency_action:'none',send_email:true
 },
 user:{id:actorId},request:mockRemote
});
const refundJson=await refundRes.json();
assert.equal(refundJson.ok,true);
assert.equal(refundJson.stripe_refund_id,'re_mock12345');
assert.equal(refundJson.preserves_entitlement,true);
assert.equal(savedRefunds.length,1);
assert.equal(savedNotices.length,1);

// 7b. Notice with AI vendor name is rejected
await assert.rejects(()=>orderFinancialsAdmin({
 env,call:mockCall,userCall:mockUserCall,
 path:'admin/commercial/order-notice',method:'POST',query:new URLSearchParams(),
 body:{
  order_id:bpOrderId,notice_kind:'blueprint_delay_update',
  subject:'Update on your Blueprint',
  body:'Sorry for the delay, Claude and Gemini were slow today.'
 },
 user:{id:actorId},request:mockRemote
}),/internal model or AI vendor/i);

// 7c. Dispute packet shape & zero vendor names
const pktRes=await orderFinancialsAdmin({
 env,call:mockCall,userCall:mockUserCall,
 path:'admin/commercial/dispute-packet',method:'GET',
 query:new URLSearchParams({order:bpOrderId}),
 body:{},user:{id:actorId},request:mockRemote
});
const pkt=await pktRes.json();
assert.equal(pkt.order.id,bpOrderId);
assert.equal(pkt.agreement_acceptance.template_version,4);
assert.equal(pkt.external_signature.provider_document_id,'sw_doc_123');
assert.equal(pkt.delivery_proof.report_sha256,'e'.repeat(64));
assert.equal(pkt.refund_ledger.length,1);
assert.equal(pkt.written_notices.length,1);
assertNoProviderDisclosure(JSON.stringify(pkt),'dispute packet');

// 7d. Agency freeze_stop_work posts masked stop-work item with ZERO customer PII
const txRefundRes=await orderFinancialsAdmin({
 env,call:mockCall,userCall:mockUserCall,
 path:'admin/commercial/order-refund',method:'POST',query:new URLSearchParams(),
 body:{
  order_id:txCreditedOrderId,amount_cents:200000,refund_kind:'reconciliation_settlement',
  reason:'Signed termination reconciliation settlement.',
  idempotency_key:'idem-tx-agency-freeze-1',settlement_release_confirmed:true,
  agency_action:'freeze_stop_work',send_email:false
 },
 user:{id:actorId},request:mockRemote
});
const txRefundJson=await txRefundRes.json();
assert.equal(txRefundJson.agency_result.applied,true);
assert.equal(txRefundJson.agency_result.action,'freeze_stop_work');
assert.equal(savedWlItems.length,1);
assert.ok(savedWlItems[0].body.includes('PRJ-ALPHA'));
assert.ok(!savedWlItems[0].body.includes('Acme Ops')&&!savedWlItems[0].body.includes('jordan@acme.example'),'Agency stop-work must contain ZERO customer PII');

// 8. SQL, inventory & UI structural checks
const sql=readFileSync('supabase/order-financials-refunds.sql','utf8');
for(const marker of ['spry_order_refunds','spry_order_notices','spry_private.goodwill_refunded_cents','spry_observe_payment','spry_private.wl_entitled','spry_private.wl_p4_paid','spry_implementation_signature_ready','spry_bind_blueprint_credit']){
 assert.ok(sql.includes(marker),'SQL missing: '+marker);
}
const smoke=readFileSync('supabase/order-financials-refunds-smoke.sql','utf8');
assert.ok(smoke.includes('goodwill_courtesy')&&smoke.includes('cancellation_24h')&&smoke.includes('rollback;'));
const inv=readFileSync('scripts/activation/acceptance-inventory.mjs','utf8');
assert.ok(inv.includes('order-financials-refunds.sql')&&inv.includes('order-financials-refunds-smoke.sql')&&inv.includes('order_financials_refunds'));
const ui=readFileSync('assets/order-financials-founder.js','utf8');
assert.ok(!ui.includes('innerHTML'),'order-financials-founder.js must not use innerHTML');
assert.ok(!/\bconfirm\s*\(/.test(ui),'order-financials-founder.js must not call window.confirm()');
const css=readFileSync('assets/client.css','utf8');
assert.ok(css.includes('.of-order-card{')&&css.includes('.of-metric.is-cap{'));

console.log('ORDER_FINANCIALS_TEST_PASS net-retained math, TEST100 block, $8,500 credit lock, $500 settlement gate, zero-provider-disclosure, goodwill entitlement preservation, agency masked stop-work, dispute packet & SQL/UI invariants passed.');
