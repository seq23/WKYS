process.env.TZ='UTC'; // the receipt date must be Central whatever the runner's zone
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lifecycleTick,sheetTick,launchAdmin} from '../server/launch.mjs';
import {onRequest} from '../functions/api/inquiry.js';
const id='11111111-1111-4111-8111-111111111111',env={SPRY_RESEND_WEBHOOK_SECRET:'mock',SPRY_RESEND_KEY:'mock',SPRY_EMAIL_FROM:'concierge@wekeepyouspry.com',SPRY_AI_KEY:'mock',SPRY_AI_MODEL:'mock',GOOGLE_SCRIPT_URL:'https://script.google.com/macros/s/test/exec',SPRY_FORM_SECRET:'x'.repeat(32)};
let confirmed=true,marketing=true,paid=false,suppressed=false,send=0,finished,bind=true,bound;
const job={id,contact_id:id,lease_id:id,kind:'proposal_followup_1',dedupe_key:'key',attempts:1};
const call=async(p,m,b)=>{if(p.endsWith('spry_lifecycle_claim'))return [job];if(p.endsWith('spry_bind_lifecycle_payload')){bound=b.p_payload;assert.equal(b.p_lease,id);return bind;}if(p.includes('spry_lifecycle_eligible?'))return paid?[]:[{}];if(p.includes('spry_campaign_templates?'))return [{enabled:true,marketing,subject:'Proposal',body:'Body'}];if(p.includes('spry_marketing_preferences?'))return [{confirmed_at:confirmed?'yes':null,unsubscribe_token:id,suppressed_at:suppressed?'yes':null}];if(p.includes('spry_contacts?'))return [{email:'example@example.invalid'}];if(p.includes('spry_launch_settings?'))return [{campaigns_enabled:true}];if(p.includes('spry_commercial_settings?'))return [{marketing_enabled:true,mailing_address:'Approved business address'}];if(p.includes('spry_automation_settings?'))return [{paused:false,email_enabled:true}];if(p.includes('spry_lifecycle_jobs?')){assert(p.includes('lease_id=eq.'+id));finished=b;return [b];}throw Error(p);};
globalThis.fetch=async(u,o)=>{send++;assert.equal(u,'https://api.resend.com/emails');assert.equal(o.body,bound);const b=JSON.parse(o.body);assert.equal(o.headers['Idempotency-Key'],id);if(marketing){assert(b.headers['List-Unsubscribe']);assert.match(b.text,/Unsubscribe:/);}else assert(!b.headers);return Response.json({id:'provider-receipt'});};
assert.equal((await lifecycleTick(env,call)).state,'done');assert.equal(finished.provider_id,'provider-receipt');confirmed=false;assert.equal((await lifecycleTick(env,call)).state,'skipped');confirmed=true;paid=true;assert.equal((await lifecycleTick(env,call)).state,'skipped');paid=false;suppressed=true;assert.equal((await lifecycleTick(env,call)).state,'skipped');assert.equal(send,1);suppressed=false;marketing=false;confirmed=false;assert.equal((await lifecycleTick(env,call)).state,'done');assert.equal(send,2);bind=false;assert.equal((await lifecycleTick(env,call)).state,'failed');assert.equal(send,2);bind=true;job.attempts=2;assert.equal((await lifecycleTick(env,call)).state,'failed');assert.equal(send,2);job.attempts=1;
// Paying-customer welcomes carry receipt facts from the paid order; no readable paid order means no email at all.
job.kind='implementation_welcome';
assert.equal((await lifecycleTick(env,call)).state,'failed','welcome sent without a paid order');assert.equal(send,2);
let order={id:'abcdef12-3456-4789-8abc-def012345678',amount:1000000,paid_at:'2026-12-04T18:00:00Z'},orderQuery='';
const paidCall=async(p,m,b)=>{if(p.includes('spry_orders?')){if(!orderQuery)orderQuery=p;return order?[order]:[];}return call(p,m,b);};
const sent=async()=>{orderQuery='';assert.equal((await lifecycleTick(env,paidCall)).state,'done');return JSON.parse(bound).text;};
let text=await sent();assert.equal(send,3);
assert.match(orderQuery,/kind=eq\.implementation/);assert.match(orderQuery,/status=eq\.paid/);assert.match(orderQuery,/contact_id=eq\./);
assert.match(text,/\nReceipt\nAmount paid: \$10,000\nDate: December 4, 2026\nReference: WKYS-ABCDEF12\n/);
assert.match(text,/\nYour private workspace: https:\/\/wekeepyouspry\.com\/client\nQuestions: hello@wekeepyouspry\.com\n\nWe Keep You Spry$/);
// One contact address (wkys brain 5 Dec 2026): a customer's reply goes to hello@, not the sending address.
assert.equal(JSON.parse(bound).reply_to,'hello@wekeepyouspry.com','customer email replies go to hello@');
order={...order,amount:850000,paid_at:'2026-12-05T03:30:00Z'};text=await sent();assert.match(text,/Amount paid: \$8,500\nDate: December 4, 2026\n/,'Central date or credited amount wrong');
job.kind='assessment_welcome';order={...order,amount:150000};text=await sent();assert.match(orderQuery,/kind=eq\.assessment/);assert.match(text,/Amount paid: \$1,500\n/);
const twoPart=async()=>{const c2=async(p,m,b)=>p.includes('spry_campaign_templates?')?[{enabled:true,marketing:false,subject:'S',body:'Thank you.\n\nWhat happens next\n1. Sign in.'}]:paidCall(p,m,b);assert.equal((await lifecycleTick(env,c2)).state,'done');return JSON.parse(bound).text;};
assert.match(await twoPart(),/^Thank you\.\n\nReceipt\nAmount paid: \$1,500\n[^]*\n\nWhat happens next\n1\. Sign in\.\n\nYour private workspace:/,'receipt is not right after the thank-you line');
order={...order,amount:150050};text=await sent();assert.match(text,/Amount paid: \$1,500\.50\n/);
order={...order,amount:150000,blueprint_test_promotion_id:'promo_x'};text=await sent();assert.match(text,/Amount paid: \$0 \(test promotion\)\n/);
const before=send;for(const bad of [null,{...order,blueprint_test_promotion_id:null,amount:0},{...order,amount:'150000'},{...order,paid_at:null},{...order,id:'not-a-uuid'}]){order=bad;assert.equal((await lifecycleTick(env,paidCall)).state,'failed');}assert.equal(send,before,'a welcome went out with missing receipt facts');
// "Buying for" a company or portfolio company (PD97, #114): the welcome receipt prints the legal name from the billing
// record (Stripe Checkout Session metadata), read on the real send path; an unreadable record holds the welcome.
{
 const sid='cs_test_abc123',realFetch=globalThis.fetch;let meta={},stripeOk=true,stripeAuth='';
 globalThis.fetch=async(u,o)=>{if(String(u).startsWith('https://api.stripe.com/')){stripeAuth=o.headers.Authorization;assert.equal(u,'https://api.stripe.com/v1/checkout/sessions/'+sid);return stripeOk?Response.json({id:sid,metadata:meta}):new Response('{"error":{}}',{status:500});}return realFetch(u,o);};
 const env2={...env,SPRY_STRIPE_SECRET:'sk_test_mock'};
 const welcome=async()=>{const r=await lifecycleTick(env2,paidCall);return [r.state,r.state==='done'?JSON.parse(bound).text:''];};
 job.kind='assessment_welcome';order={id:'abcdef12-3456-4789-8abc-def012345678',amount:150000,paid_at:'2026-12-04T18:00:00Z',stripe_session:sid};
 meta={buying_for:'company',bill_to:'Harbor Lane Bookkeeping LLC',po_number:'PO-2291'};let [st,tx]=await welcome();
 assert.equal(st,'done');assert.equal(stripeAuth,'Bearer sk_test_mock');
 assert.match(tx,/Reference: WKYS-ABCDEF12\nBought for: Harbor Lane Bookkeeping LLC \(your company\)\nPO number: PO-2291\n/,'company purchase prints the legal name and PO on the receipt');
 meta={buying_for:'portfolio',bill_to:'Cypress Air Comfort Inc.'};[st,tx]=await welcome();
 assert.match(tx,/Bought for: Cypress Air Comfort Inc\. \(a portfolio company, for its PE sponsor\)\n/,'portfolio purchase prints the portfolio company');assert.doesNotMatch(tx,/PO number/);
 for(const m of [{buying_for:'myself'},{}]){meta=m;[st,tx]=await welcome();assert.equal(st,'done');assert.doesNotMatch(tx,/Bought for/,'a purchase for myself (or before the choice existed) prints no company');}
 const sentBefore=send;
 meta={buying_for:'company'};assert.equal((await welcome())[0],'failed','a company purchase with no legal name on the billing record is held, never sent without it');
 meta={buying_for:'someone'};assert.equal((await welcome())[0],'failed','an unknown buying_for is held');
 meta={buying_for:'company',bill_to:'Harbor Lane Bookkeeping LLC'};stripeOk=false;assert.equal((await welcome())[0],'failed','an unreadable billing record holds the welcome');stripeOk=true;
 assert.equal((await lifecycleTick(env,paidCall)).state,'failed','no Stripe key: the billing record is unknown, the welcome is held');
 assert.equal(send,sentBefore,'a held welcome sent nothing');
 globalThis.fetch=realFetch;delete order.stripe_session;
}
send=3;
job.kind='proposal_followup_1';
let snapshot={name:'Example',email:'example@example.invalid',company:'',goals:'Test',budget:'Exploring options',consent:true},attempt=1;
const backup=async(p,m,b)=>{if(p.endsWith('spry_sheet_claim'))return [{event_id:id,lease_id:id,attempts:attempt}];if(p.includes('spry_contact_events?'))return [{kind:'inquiry',payload:{sheet_snapshot:snapshot}}];if(p.includes('spry_sheet_backup?')){finished=b;return [b];}throw Error(p);};
globalThis.fetch=async(u,o)=>{assert.equal(u,env.GOOGLE_SCRIPT_URL);const b=JSON.parse(o.body);assert.deepEqual(b,{...snapshot,id,secret:env.SPRY_FORM_SECRET});return Response.json({ok:true,id});};assert.equal((await sheetTick(env,backup)).state,'done');globalThis.fetch=async()=>Response.json({ok:false});assert.equal((await sheetTick(env,backup)).state,'queued');attempt=5;assert.equal((await sheetTick(env,backup)).state,'failed');
// CRM-first capture no longer requires sheet availability; original event ID is preserved.
let writes=0;globalThis.fetch=async(u,o)=>{if(u.endsWith('/spry_public_rate'))return Response.json(true);writes++;assert.match(u,/\/rpc\/spry_capture$/);const b=JSON.parse(o.body);assert.equal(b.p_id,id);assert.deepEqual(b.p_payload.sheet_snapshot,snapshot);return Response.json(id);};const req=new Request('https://wekeepyouspry.com/api/inquiry',{method:'POST',headers:{Origin:'https://wekeepyouspry.com','Content-Type':'application/json'},body:JSON.stringify({...snapshot,id})});assert.equal((await onRequest({request:req,env:{SPRY_FUNNEL_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_AUTOMATION_TOKEN:'x'.repeat(32),SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'mock'}})).status,200);assert.equal(writes,1);
await assert.rejects(launchAdmin({},()=>{throw Error('must not write');},'admin/commercial/launch/settings','POST',{campaigns_enabled:true,sheet_backup_enabled:true},{id}),/Configure signed email/);
const sql=await readFile('supabase/launch-completion.sql','utf8');assert.match(sql,/unique references|dedupe_key text not null unique/);assert.match(sql,/for update of j skip locked/);assert.match(sql,/security_invoker=true/);assert.match(sql,/revoke all on public\.spry_lifecycle_eligible/);assert.match(sql,/spry_qualification_attempts where started_at>now\(\)-interval '1 day'/);assert.match(await readFile('supabase/launch-smoke.sql','utf8'),/rollback;/);
console.log('Launch mock tests passed: eligibility recheck, consent, paid conversion, suppression, delivery idempotency, CRM-first backup, bounded retry, qualification validation, founder configuration. SQL text checks only; live RLS not exercised here.');
