import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lifecycleTick} from '../server/launch.mjs';
import {openAcquisitionCheckout,acquisitionAdvice} from '../server/growth-marketing.mjs';
const id='11111111-1111-4111-8111-111111111111',env={SPRY_RESEND_WEBHOOK_SECRET:'mock',SPRY_RESEND_KEY:'mock',SPRY_EMAIL_FROM:'concierge@wekeepyouspry.com',SPRY_STRIPE_SECRET:'sk_live_fixture_only'};
const order={id,kind:'assessment',status:'pending',amount:150000,stripe_session:'cs_live_fixture'};
const contact={id,email:'buyer@example.invalid'};
const validSession={id:order.stripe_session,livemode:true,status:'open',payment_status:'unpaid',payment_intent:null,client_reference_id:id,metadata:{order_id:id},currency:'usd',amount_total:150000,customer_email:contact.email,expires_at:Math.floor(Date.now()/1000)+600};
assert(openAcquisitionCheckout(validSession,order,contact));
for(const changes of [{livemode:false},{status:'expired'},{payment_status:'paid'},{payment_intent:'pi_fixture'},{expires_at:0},{amount_total:0},{client_reference_id:'other'},{customer_email:'other@example.invalid'}])assert(!openAcquisitionCheckout({...validSession,...changes},order,contact));
assert(!openAcquisitionCheckout(validSession,{...order,status:'paid'},contact));assert(!openAcquisitionCheckout(validSession,{...order,blueprint_test_promotion_id:'promo_test'},contact));assert(!openAcquisitionCheckout(validSession,{...order,provider_canceled_at:'now'},contact));
assert.match(acquisitionAdvice({diagnostic:{segment:'roi'},secret:'do not include'}),/high-frequency/);assert.equal(acquisitionAdvice({diagnostic:{segment:'__proto__'}}),'');
let job={id,contact_id:id,lease_id:id,kind:'p2_diagnostic',dedupe_key:id+':p2_diagnostic:once',attempts:1};
let confirmed=true,unsub=false,suppressed=false,eligible=true,marketing=true,enabled=true,opsPaused=false,optOut=false,bind=true,checkoutCurrent=true,retry=true,orders=[order],session=validSession,readFailure=false,mailFailure=false,sends=0,reads=0,bound,finish;
const call=async(p,m,b)=>{
 if(p.endsWith('spry_lifecycle_claim'))return [job];
 if(p.endsWith('spry_bind_lifecycle_payload')){bound=b.p_payload;return bind;}
 if(p.endsWith('spry_p2_checkout_current'))return checkoutCurrent;
 if(p.endsWith('spry_p2_retry_preflight'))return retry;
 if(p.includes('spry_lifecycle_eligible?'))return eligible?[{}]:[];
 if(p.includes('spry_campaign_templates?'))return [{enabled,marketing,subject:'Fixture',body:'Approved fixture body'}];
 if(p.includes('spry_marketing_preferences?'))return [{confirmed_at:confirmed?'yes':null,unsubscribed_at:unsub?'yes':null,suppressed_at:suppressed?'yes':null,unsubscribe_token:id}];
 if(p.includes('spry_contacts?'))return [{...contact,service_email_opt_out:optOut}];
 if(p.includes('spry_launch_settings?'))return [{campaigns_enabled:true}];
 if(p.includes('spry_commercial_settings?'))return [{marketing_enabled:true,mailing_address:'Fixture business address'}];
 if(p.includes('spry_automation_settings?'))return [{paused:opsPaused,email_enabled:true}];
 if(p.includes('spry_contact_events?'))return [{payload:{diagnostic:{segment:'roi'},freehand:'PRIVATE CUSTOMER NOTE'}}];
 if(p.includes('spry_orders?'))return orders;
 if(p.includes('spry_lifecycle_jobs?')){finish=b;return [b];}
 throw Error('Unexpected fixture operation: '+p);
};
const original=globalThis.fetch;
try{
 globalThis.fetch=async(u,o)=>{
  if(u.startsWith('https://api.stripe.com/')){reads++;assert.equal(o.method??'GET','GET');if(readFailure)return Response.json({}, {status:503});return Response.json(session);}
  assert.equal(u,'https://api.resend.com/emails');sends++;assert.equal(o.body,bound);assert.equal(o.headers['Idempotency-Key'],id);if(mailFailure)throw Error('ambiguous transport');return Response.json({id:'fixture-mail-receipt'});
 };
 assert.equal((await lifecycleTick(env,call)).state,'done');assert.match(bound,/high-frequency/);assert(!bound.includes('PRIVATE CUSTOMER NOTE'));assert.match(bound,/List-Unsubscribe/);assert.equal(finish.provider_id,'fixture-mail-receipt');
 for(const setter of [v=>confirmed=!v,v=>unsub=v,v=>suppressed=v,v=>eligible=!v,v=>marketing=!v,v=>enabled=!v,v=>opsPaused=v,v=>optOut=v]){setter(true);assert.equal((await lifecycleTick(env,call)).state,'skipped');setter(false);}
 assert.equal(sends,1);
 job.kind='p2_sample';assert.equal((await lifecycleTick(env,call)).state,'done');assert.match(bound,/\/sample-blueprint/);
 job.kind='p2_upgrade';assert.equal((await lifecycleTick(env,call)).state,'done');assert.match(bound,/\/client/);
 job.kind='consultation';assert.equal((await lifecycleTick(env,call)).state,'skipped');
 job.kind='p2_checkout';assert.equal((await lifecycleTick(env,call)).state,'done');assert(!bound.includes('cs_live_fixture'));assert.equal(reads,1);
 session={...validSession,status:'expired'};assert.equal((await lifecycleTick(env,call)).state,'skipped');session=validSession;
 checkoutCurrent=false;assert.equal((await lifecycleTick(env,call)).state,'skipped');checkoutCurrent=true;
 orders=[order,order];assert.equal((await lifecycleTick(env,call)).state,'skipped');orders=[order];
 readFailure=true;assert.equal((await lifecycleTick(env,call)).state,'queued');retry=false;assert.equal((await lifecycleTick(env,call)).state,'failed');readFailure=false;
 bind=false;assert.equal((await lifecycleTick(env,call)).state,'failed');bind=true;
 assert.equal(sends,4);
 mailFailure=true;assert.equal((await lifecycleTick(env,call)).state,'failed');job.attempts=2;assert.equal((await lifecycleTick(env,call)).state,'failed');assert.equal(sends,5);
}finally{globalThis.fetch=original;}
const sql=await readFile('supabase/p2-acquisition-lifecycle.sql','utf8');for(const expected of ["interval '72 hours'","interval '14 days'","p2_preflight_retries<2","not exists(select 1 from public.spry_lifecycle_payloads","ap.mechanism='OWNER'","d.delivery_status='delivered'","for update of j skip locked","p.unsubscribed_at is null","p.suppressed_at is null","o.status in ('paid','comped','refunded','canceled')","revoke all on public.spry_p2_acquisition_eligible"])assert(sql.includes(expected),expected);
console.log('P2 lifecycle sender fixtures PASS: confirmed consent, pause, eligibility recheck, safe copy, verified open checkout, pre-send retry, ambiguous-send hold, consultation suppression. SQL contracts checked statically; PostgreSQL not executed.');
