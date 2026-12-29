import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {nextPaymentReconciliation,adminCommercial,publishableAgreement,latestAgreement,hash,verifyResend,publicCommercial,researchOne,reconcileOne,marketingTick,acceptAgreement,prospectResearch,commercialTick} from '../server/commercial.mjs';
import {onRequest} from '../functions/api/funnel/[[path]].js';
const uuid='11111111-1111-4111-8111-111111111111',origin='https://wekeepyouspry.com';
const event={type:'email.complained',data:{email_id:'mail-1',from:'SPRY Concierge <concierge@wekeepyouspry.com>',to:['EXAMPLE@example.com']}};
const raw=JSON.stringify(event),ts=String(Math.floor(Date.now()/1000)),secret='whsec_'+Buffer.from('test-signing-secret').toString('base64'),id='msg_1';
const sig=createHmac('sha256',Buffer.from(secret.slice(6),'base64')).update(id+'.'+ts+'.'+raw).digest('base64');
const hdr=new Headers({'svix-id':id,'svix-timestamp':ts,'svix-signature':'v1,'+sig});
assert.deepEqual((await verifyResend(raw,hdr,secret)).event,event);
await assert.rejects(verifyResend(raw+' ',hdr,secret),/Invalid email webhook/);
await assert.rejects(verifyResend(raw,hdr,secret,Date.now()+360000),/Invalid email webhook/);
let calls=[];const call=async(path,method,body)=>{calls.push({path,method,body});return true;};
const req=new Request(origin+'/api/funnel/email/webhook',{method:'POST',headers:hdr,body:raw});assert.equal((await publicCommercial({SPRY_RESEND_WEBHOOK_SECRET:secret},call,req,'email/webhook')).status,200);assert.deepEqual(calls[0].body.p_recipients,['example@example.com']);
assert.equal((await publicCommercial({},call,new Request(origin+'/api/funnel/marketing/unsubscribe?token='+uuid,{method:'POST'}),'marketing/unsubscribe')).status,200);assert.equal(calls.at(-1).body.p_hash,await hash(uuid));
await assert.rejects(publicCommercial({},call,new Request(origin+'/api/funnel/marketing/preferences',{method:'POST',headers:{Origin:'https://other.example'},body:'{}'}),'marketing/preferences'),/Invalid origin/);
let saved;globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.firecrawl.dev/v2/scrape');assert.equal(JSON.parse(opts.body).url,'https://openai.com/api/pricing/');return Response.json({success:true,data:{markdown:'Official pricing evidence '.repeat(12),metadata:{sourceURL:'https://openai.com/api/pricing/'}}});};
assert.equal((await researchOne({SPRY_FIRECRAWL_KEY:'mock'},async(p,m,b)=>{if(p.endsWith("spry_reserve_assessment_provider"))return uuid;if(p.endsWith("spry_record_assessment_usage"))return true;saved=b;return [b]},'OpenAI')).status,'retrieved');assert.equal(saved.evidence_hash,await hash(saved.evidence));
await assert.rejects(researchOne({SPRY_FIRECRAWL_KEY:'mock'},call,'https://evil.example'),/Research not configured/);
const order={id:uuid,amount:150000,stripe_payment_intent:'pi_test123'};
let previousObservation=[], observationApplied=true,eventVersion=0;
const reconcileCall=async(p,m,b)=>p.includes('spry_financial_observations?')?previousObservation:p.includes('spry_orders?')?[{id:order.id,stripe_payment_intent:order.stripe_payment_intent,payment_event_version:eventVersion}]:(await call(p,m,b),observationApplied);
await assert.rejects(reconcileOne({SPRY_STRIPE_SECRET:'sk_test_example'},reconcileCall,order),/Live Stripe unavailable/);
const evidence={id:'pi_test123',livemode:true,currency:'usd',amount:150000,status:'succeeded',latest_charge:{id:'ch_123',livemode:true,paid:true,payment_intent:'pi_test123',currency:'usd',amount_captured:150000,amount_refunded:0,disputed:false,balance_transaction:{fee:4380}}};
let disputes={has_more:false,data:[]};
globalThis.fetch=async(url)=>Response.json(url.includes('/disputes?')?disputes:evidence);
assert.equal((await reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order)).state,'done');assert.equal(calls.at(-1).body.p_fee,4380);
previousObservation=[{observed_at:'2026-01-01T00:00:00.000001Z'}];observationApplied=false;
assert.equal((await reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order)).state,'superseded');assert.equal(calls.at(-1).body.p_expected_at,previousObservation[0].observed_at);assert.equal(calls.at(-1).body.p_expected_event_version,0);
eventVersion=7;assert.equal((await reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order)).state,'superseded');assert.equal(calls.at(-1).body.p_expected_event_version,7);
eventVersion=-1;await assert.rejects(reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order),/Payment event version unavailable/);eventVersion=7;
observationApplied=true;
const dispute={id:'dp_123',charge:'ch_123',payment_intent:'pi_test123',livemode:true,status:'lost'};
disputes={has_more:false,data:[dispute]};await reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order);assert.equal(calls.at(-1).body.p_dispute,'lost');
// Stripe writes dispute ids two ways; its own API reference shows du_.
dispute.id='du_1MtJUT2eZvKYlo2CNaw2HvEv';await reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order);assert.equal(calls.at(-1).body.p_dispute,'lost');dispute.id='dp_123';
dispute.status='won';await reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order);assert.equal(calls.at(-1).body.p_dispute,'won');
dispute.status='unknown_future_status';await reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order);assert.equal(calls.at(-1).body.p_dispute,'open');
const before=calls.length;dispute.charge='ch_other';await assert.rejects(reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order),/Dispute evidence incomplete/);assert.equal(calls.length,before);
dispute.charge='ch_123';disputes.has_more=true;await assert.rejects(reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order),/Dispute evidence incomplete/);
evidence.latest_charge.amount_refunded=150001;await assert.rejects(reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order),/Payment evidence mismatch/);assert.equal(calls.length,before);

const env={SPRY_FUNNEL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',SPRY_STRIPE_SECRET:'sk_live_mock',SPRY_STRIPE_WEBHOOK_SECRET:'mock',SPRY_SUPABASE_URL:'https://mock.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'mock'};
const testEvent=JSON.stringify({livemode:false,type:'checkout.session.completed',data:{object:{id:'cs_test_abc'}}});const stripeSig=createHmac('sha256','mock').update(ts+'.'+testEvent).digest('hex');globalThis.fetch=async()=>{throw Error('Database must not receive a sandbox event');};
const response=await onRequest({env,params:{path:['webhook']},request:new Request(origin+'/api/funnel/webhook',{method:'POST',headers:{'Stripe-Signature':`t=${ts},v1=${stripeSig}`},body:testEvent})});assert.equal(response.status,400);
let final;const job={id:uuid,contact_id:uuid,step:0,lease_id:uuid};const marketingCall=async(p,m,b)=>{if(p.endsWith('spry_marketing_claim'))return [job];if(p.includes('spry_campaign_templates?'))return [{enabled:true,subject:'Subject',body:'Body'}];if(p.includes('spry_contact_events?'))return [{payload:{diagnostic:{segment:'roi'}}}];if(p.includes('spry_marketing_preferences?'))return [{confirmed_at:'yes',unsubscribe_token:uuid}];if(p.includes('spry_contacts?'))return [{email:'example@example.com',stage:'profile_completed'}];if(p.includes('spry_commercial_settings?'))return [{marketing_enabled:true,mailing_address:'Approved address'}];if(p.includes('spry_orders?'))return [];if(p.includes('spry_automation_settings?'))return [{paused:false,email_enabled:true}];if(p.includes('spry_marketing_jobs?')){final=b;return [b];}throw Error(p);};
globalThis.fetch=async(u,o)=>{const b=JSON.parse(o.body);assert.equal(u,'https://api.resend.com/emails');assert(b.headers['List-Unsubscribe-Post']);assert.match(b.text,/Unsubscribe:/);assert.match(b.text,/high-frequency/);/* her ask 20 Dec 2026: branded, with a button and an unsubscribe */assert.match(b.html||'',/<!doctype html>/i);assert.match(b.html,/spry<span/);assert.match(b.html,/Unsubscribe from optional updates/);assert.match(b.html,/free-ai-tools|blueprint/);return Response.json({id:'mail'});};assert.equal((await marketingTick({SPRY_RESEND_WEBHOOK_SECRET:secret,SPRY_RESEND_KEY:'mock',SPRY_EMAIL_FROM:'mock'},marketingCall)).state,'done');assert.equal(final.provider_id,'mail');
assert.equal((await marketingTick({},marketingCall)).processed,false);
const agreementCall=async(p,m,b)=>p.includes('spry_commercial_settings?')?[{checkout_terms_required:true}]:true;
await assert.rejects(acceptAgreement(agreementCall,order,{email:'example@example.com',name:'Example'},{terms_accept:false},null),/Review and accept/);
await acceptAgreement(agreementCall,order,{email:'example@example.com',name:'Example'},{terms_id:uuid,terms_accept:true},null);
console.log('Commercial mock checks passed: signed email events, unsubscribe, origin, source evidence, live-only reconciliation, sandbox rejection, campaign receipt and agreement gate.');

let candidates=[];globalThis.fetch=async(url,opts)=>{assert.match(url,/api.search.brave.com/);assert.equal(opts.headers['X-Subscription-Token'],'mock');return Response.json({web:{results:[{url:'https://example.org/business',title:'Business directory',description:'Public source'},{url:'http://insecure.example',title:'Skip',description:'Skip'}]}});};const pr=await prospectResearch({SPRY_BRAVE_KEY:'mock'},async(p,m,b)=>{if(p.endsWith('spry_reserve_assessment_provider'))return uuid;if(p.endsWith('spry_record_assessment_usage'))return true;if(m==='GET')return [];candidates.push({p,m,b});return [b];},'public business operations directory');assert.equal(pr.candidates,1);assert.equal(candidates[0].b.source_url,'https://example.org/business');await assert.rejects(prospectResearch({SPRY_BRAVE_KEY:'mock'},call,'person@example.com'),/public-business research query/);console.log('Public prospect evidence and pricing fragment checks passed.');

const completeTerms='Counsel reviewed terms for a defined service and agreed payment schedule.';
assert.equal(publishableAgreement(completeTerms),true);
assert.equal(publishableAgreement(completeTerms+' {{LIABILITY_TERMS}}'),false);
const termsRow={body:completeTerms,body_hash:await hash(completeTerms),counsel_reference:'Counsel review fixture 001'};
assert.deepEqual(await latestAgreement(async()=>[termsRow],'implementation'),termsRow);
await assert.rejects(latestAgreement(async()=>[{...termsRow,counsel_reference:null}],'implementation'),/counsel reference/);
await assert.rejects(latestAgreement(async()=>[{...termsRow,body:completeTerms+' altered'}],'implementation'),/integrity verification/);

// Shared 21-draft inventory and version publication/preview, no provider calls.
let contractWrite;
const validRow={id:uuid,kind:'implementation',version:1,body:completeTerms,body_hash:await hash(completeTerms),counsel_reference:'Counsel review fixture 001'};
const contractsCall=async(p,m,b)=>{if(m==='POST'){contractWrite=b;return [b];}return [validRow];};
const inventory=await (await adminCommercial({},contractsCall,'admin/commercial/contracts','GET',{}, {id:uuid})).json();
assert.equal(inventory.drafts.length,21);assert.equal(new Set(inventory.drafts.map(x=>x.kind)).size,21);assert(inventory.drafts.some(x=>x.kind==='implementation'&&x.body.includes('acceptance')));assert(!inventory.drafts.some(x=>x.kind==='implementation-sow'));
const preview=await (await adminCommercial({},contractsCall,'admin/commercial/agreement-preview','POST',{id:uuid},{id:uuid})).json();assert.equal(preview.body_hash,validRow.body_hash);
await assert.rejects(adminCommercial({},async()=>[{...validRow,body:'Tampered '+completeTerms}],'admin/commercial/agreement-preview','POST',{id:uuid},{id:uuid}),/integrity mismatch/);
await assert.rejects(adminCommercial({},contractsCall,'admin/commercial/agreement','POST',{kind:'agency-nda',body:completeTerms,approved:true},{id:uuid}),/counsel approval reference/);
await assert.rejects(adminCommercial({},contractsCall,'admin/commercial/agreement','POST',{kind:'unknown',body:completeTerms,approved:true,counsel_reference:'Counsel review fixture 001'},{id:uuid}),/counsel approval reference/);
await adminCommercial({},contractsCall,'admin/commercial/agreement','POST',{kind:'agency-nda',body:completeTerms,approved:true,counsel_reference:'Counsel review fixture 001'},{id:uuid});assert.equal(contractWrite.kind,'agency-nda');assert.equal(contractWrite.version,2);assert.equal(contractWrite.body_hash,await hash(completeTerms));
console.log('Version library tests passed: canonical kinds, intact preview, rejected tampering, counsel reference, version hash.');

// Reconciliation must include orders beyond the newest 100, with stable paging.
const scanOrders=Array.from({length:205},(_,i)=>({id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),amount:150000,stripe_payment_intent:'pi_'+i,payment_event_version:0,payment_reconciled_version:0}));
const scanNow=Date.parse('2026-01-01T12:00:00Z');let pages=0;
const scanCall=async(path)=>{
 const u=new URL(path,'https://mock.example'), q=u.searchParams;
 if(u.pathname.endsWith('/spry_orders')){pages++;const cursor=q.get('id')?.slice(3);return scanOrders.filter(o=>!cursor||o.id>cursor).slice(0,100);}
 if(u.pathname.endsWith('/spry_financial_observations'))return q.get('order_id').slice(4,-1).split(',').filter(id=>id!==scanOrders[204].id).map(id=>({order_id:id,observed_at:new Date(scanNow).toISOString()}));
 throw Error(path);
};
assert.equal((await nextPaymentReconciliation(scanCall,scanNow)).id,scanOrders[204].id);
assert.equal(pages,3);
assert.equal(await nextPaymentReconciliation(async()=>[],scanNow),null);
await assert.rejects(nextPaymentReconciliation(async()=>null,scanNow),/scan incomplete/);
console.log('Reconciliation pagination passed: 205 orders, older unobserved order selected.');

const oldestCall=async(path)=>{
 const u=new URL(path,'https://mock.example'),q=u.searchParams;
 if(u.pathname.endsWith('/spry_orders')){const cursor=q.get('id')?.slice(3);return scanOrders.filter(o=>!cursor||o.id>cursor).slice(0,100);}
 return q.get('order_id').slice(4,-1).split(',').map(id=>({order_id:id,observed_at:new Date(scanNow-(id===scanOrders[150].id?7200000:3600001)).toISOString()}));
};
assert.equal((await nextPaymentReconciliation(oldestCall,scanNow)).id,scanOrders[150].id);

// A new webhook supersedes even a recently observed payment; dirty orders are prioritized.
scanOrders[199].payment_event_version=1;
assert.equal((await nextPaymentReconciliation(scanCall,scanNow)).id,scanOrders[199].id);
scanOrders[199].payment_event_version=0;
console.log('Payment event version and dirty order priority checks passed.');

// Scheduled failures defer the order without recording a payment observation.
assert.equal((await reconcileOne({SPRY_STRIPE_SECRET:'sk_live_mock'},reconcileCall,order,{scheduled:true})).state,'deferred');
assert.match(calls.at(-1).path,/spry_defer_payment_reconciliation$/);
assert.equal(calls.at(-1).body.p_expected_event_version,7);
assert.equal(calls.at(-1).body.p_expected_at,previousObservation[0].observed_at);
scanOrders[199].payment_event_version=1;
scanOrders[199].payment_reconciliation_retry_at=new Date(scanNow+300000).toISOString();
assert.equal((await nextPaymentReconciliation(scanCall,scanNow)).id,scanOrders[204].id);
scanOrders[199].payment_reconciliation_retry_at=new Date(scanNow).toISOString();
assert.equal((await nextPaymentReconciliation(scanCall,scanNow)).id,scanOrders[199].id);
console.log('Failed reconciliation backoff, unrelated order progress and due retry checks passed.');
// Service alerts switch: an alert queue that is down never stops the rest of the commercial tick.
{const seen=[];const down=async path=>{seen.push(path);
 if(path.includes('spry_enqueue_lifecycle_alerts'))throw new Error('alert queue down');
 if(path.includes('spry_weekly_snapshot'))return true;
 return [{id:true,paused:false}];};
assert.deepEqual(await commercialTick({SPRY_SERVICE_ALERTS_ENABLED:'true'},down),{processed:true,state:'done'});
assert.ok(seen.some(path=>path.includes('spry_enqueue_lifecycle_alerts')),'the alert queue was asked');}
