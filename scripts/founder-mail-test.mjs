// Every founder email, readable from the subject alone: real money, nothing happened, test, or a customer who needs her.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';
import {founderMail,founderVerdict,needsOrder,leadWith} from '../server/founder-mail.mjs';
import {notificationTick} from '../server/fulfillment.mjs';
import {autorevFounderMail,sendFounderMail} from '../server/auto-revision.mjs';
import {createLocalAcceptanceEnvironment} from '../server/checkout-mode.mjs';

const ID='0f1e2d3c-4b5a-4968-8776-655443322110',CONTACT='11111111-2222-4333-8444-555555555555',CLIENT='99999999-8888-4777-8666-555555555555',ROW='22222222-3333-4444-8555-666666666666';
const ORDER={id:ID,contact_id:CONTACT,kind:'assessment',amount:150000,status:'paid',paid_at:'2026-12-26T16:00:00Z',stripe_session:'cs_live_abc123'};
const BUYER={id:CONTACT,email:'buyer@mail.test',client_id:CLIENT};
const OWNER='founder@mail.test',env={};
const SALE='💰 SALE: $1,500 — Blueprint',THREAD='<wkys-sale-'+ID+'@wekeepyouspry.com>';
const FLAGS=JSON.stringify({founder_flags:[{section:'Budget',text:'Check the price of the tool'},{text:'Name looks off'}]});

// A stand-in database that honours the filters, so a wrong query finds nothing here just as it would live.
function db(tables){
 return async path=>{
  const u=new URL(path,'https://mock.test'),table=u.pathname.split('/').pop();
  let rows=[...(tables[table]||[])];
  for(const [k,v] of u.searchParams){
   if(['select','order','limit'].includes(k))continue;
   if(v.startsWith('eq.'))rows=rows.filter(r=>String(r[k])===v.slice(3));
   else if(v.startsWith('in.('))rows=rows.filter(r=>v.slice(4,-1).split(',').includes(String(r[k])));
   else throw new Error('unknown filter '+v);
  }
  return rows.slice(0,Number(u.searchParams.get('limit')||1000));
 };
}
const facts=(order={},extra={})=>({order:order&&{...ORDER,...order},contact:BUYER,exception:null,assessment:null,...extra});
const mail=(category,f=facts(),more={})=>founderMail(env,{category,facts:f,owners:[OWNER],...more});

// Sales. Only paid or refunded money on a live checkout may say SALE.
let m=mail('assessment_paid');
assert.equal(m.subject,SALE);
assert.deepEqual(m.headers,{References:THREAD});
assert.match(m.text,/Real money, paid through Stripe/);
assert.match(m.text,/Nothing you have to do right now/);
assert.match(m.text,new RegExp('founder\\?client='+CLIENT));
assert.equal(mail('implementation_paid',facts({kind:'implementation',amount:1000000})).subject,'💰 SALE: $10,000 — Transformation');
assert.match(mail('assessment_paid',facts({status:'refunded'})).text,/since been refunded/);
assert.equal(mail('assessment_paid',facts({status:'comped',amount:0,stripe_session:null})).subject,'TEST — NOT A SALE — $0 code used');
assert.equal(mail('assessment_paid',facts({amount:0})).subject,'TEST — NOT A SALE — $0 code used');
assert.equal(mail('assessment_paid',facts({stripe_session:'cs_test_abc'})).subject,'TEST — NOT A SALE — test checkout');
assert.equal(mail('assessment_paid',facts({},{contact:{...BUYER,email:'x@example.invalid'}})).subject,'TEST — NOT A SALE — test checkout');
for(const order of [{status:'pending'},{status:'canceled',paid_at:null},{stripe_session:null},{stripe_session:'something'},null]){
 m=mail('assessment_paid',facts(order));
 assert.equal(m.subject,'CHECK — could not confirm a sale — look in Stripe',JSON.stringify(order));
 assert.equal(m.headers,undefined);
}
m=mail('assessment_paid',facts({},{assessment:{status:'draft',ai_review:FLAGS}}));
assert.equal(m.subject,SALE,'flags never change the sale subject');
assert.match(m.text,/2 things for you to review:\n- Budget: Check the price of the tool\n- Name looks off\nWaiting on you/);
assert.match(mail('assessment_paid',facts({},{assessment:{status:'published',ai_review:FLAGS}})).text,/Already sent to the customer/);

// The local acceptance run is a test whatever the order says.
const local=createLocalAcceptanceEnvironment({backend:'http://127.0.0.1:41001',origin:'http://127.0.0.1:41002',publishableKey:'pub',serviceKey:'service',stripeSecret:'sk_test_local',webhookSecret:'whsec_local',runId:'a'.repeat(24),rateToken:'r'.repeat(40)});
assert.equal(founderMail(local,{category:'assessment_paid',facts:facts()}).subject,'TEST — NOT A SALE — test checkout');
assert.match(founderMail(local,{category:'payment_exception',facts:facts({},{exception:{event_type:'charge.refunded'}})}).subject,/^TEST — NOT A SALE — test payment event/);
// A payment at another price, and a buyer stuck at checkout: the founder is told what happened, with both amounts.
for(const [note,doing] of [['paid 150000 cents; order showed 135000 cents; order went ahead at the amount paid',/went ahead at the amount paid/],['paid 150000 cents; order showed 135000 cents; order not changed, needs a person',/refund it or honor the order/]]){
 const m=mail('payment_exception',facts({},{exception:{event_type:'checkout.amount_mismatch',note}}));
 assert.match(m.subject,/REAL CUSTOMER — they paid \$1,500 on an order that showed \$1,350/,note);assert.match(m.text,/Money taken: Yes: \$1,500\. The order showed \$1,350\./);assert.match(m.text,doing,note);
}
{const m=mail('payment_exception',facts({status:'pending',paid_at:null},{exception:{event_type:'checkout.stuck',provider_object:'cs_live_stuck1'}}));
 assert.match(m.subject,/REAL CUSTOMER — a buyer cannot get a new checkout link/);assert.match(m.text,/Email them a working checkout link/);assert.doesNotMatch(m.text,/payment problem|Money taken: Yes/);}

// A refused paid order: what was taken, why in her words, and how the hold ends, in one line with where to press.
{const note='paid 150000 cents; order not fulfilled; reason: Blueprint purchaser mismatch';
 const refused=(over={},order={})=>mail('payment_exception',facts({status:'pending',paid_at:null,stripe_session:'cs_live_paid1',...order},{exception:{event_type:'checkout.paid_refused',provider_object:'cs_live_paid1',order_id:ORDER.id,state:'open',note,...over}}));
 let m=refused();
 assert.match(m.subject,/REAL CUSTOMER — they paid \$1,500 and the order did not go through/);
 assert.match(m.text,/Money taken: Yes: \$1,500\./);assert.match(m.text,/the email on the payment is not the email on the order\. Nothing is being made for them\./);
 // Their own page was paid: "Mark reviewed" does not let them pay again, so the mail never says it does.
 assert.match(m.text,/\nThey are told not to pay again\. Refund it in full in Stripe and they can check out again; if you keep the money, write a short note and press "Mark reviewed" under "Open payment exceptions" at https:\/\/\S+ to close this\./);
 m=refused({},{stripe_session:'cs_live_other'});
 assert.match(m.text,/\nTheir checkout is on hold until you refund this in full in Stripe, or write a short note and press "Mark reviewed" under "Open payment exceptions" at https:\/\//);
 assert.deepEqual(refused({state:'reviewed',note:note+'; fulfilled later'}),{quiet:true});
 for(const event_type of ['checkout.paid_refused','checkout.amount_mismatch']){
  m=refused({event_type,state:'reviewed',note:(event_type==='checkout.paid_refused'?note:'paid 150000 cents; order showed 135000 cents; order not changed, needs a person')+'; fully refunded in Stripe'});
  assert.match(m.text,/Nothing more to refund/,event_type);assert.match(m.text,/refunded in full|sent back in full/,event_type);assert.doesNotMatch(m.text,/Mark reviewed|on hold|either refund it/,event_type);
 }
 assert.match(refused({note:'paid 150000 cents; order not fulfilled; reason: database error 23505'}).text,/the system said "database error 23505"/);
 m=refused({},{status:'paid',paid_at:'2026-12-01T00:00:00Z',stripe_session:'cs_live_other'});
 assert.match(m.subject,/a second payment of \$1,500 on an order that is already paid/);assert.match(m.text,/Nothing extra is being made for this payment\./);
}
// "Went ahead" is said only of an order that really is paid.
{const note='paid 150000 cents; order showed 135000 cents; order went ahead at the amount paid';
 const m=mail('payment_exception',facts({status:'pending',paid_at:null},{exception:{event_type:'checkout.amount_mismatch',note,state:'open',order_id:ORDER.id}}));
 assert.match(m.text,/The order is not marked paid yet, so nothing is being made\./);assert.doesNotMatch(m.text,/went ahead/);}

// Reviews of an order ride in its sale thread and never read as a customer problem.
const WAIT='Waiting on you: open the console, then approve or fix.',SENT='Already sent to the customer. Just look when you can.',NOTHING='Nothing you have to do.',HEADS='Heads-up only. Nothing you have to do.';
const reviews={assessment_ready:[WAIT,SENT],editorial_hold:[WAIT,WAIT],intake_submitted:[NOTHING,NOTHING],'review-waiting':[WAIT,WAIT],'cost-over':[HEADS,SENT],'margin-low':[HEADS,SENT],'calls-over':[HEADS,SENT],'autorev-ready':[WAIT,WAIT],'autorev-held':[WAIT,WAIT],'autorev-sent':[NOTHING,NOTHING]};
for(const [category,[draft,published]] of Object.entries(reviews))for(const [status,act] of [['draft',draft],['published',published]]){
 m=mail(category,facts({},{assessment:{status}}));
 const at=category+' '+status;
 assert.equal(m.subject,'Re: '+SALE,at);
 assert.deepEqual(m.headers,{'In-Reply-To':THREAD,References:THREAD},at);
 assert.equal(m.text.split('\n')[1],act,at);
 assert.match(m.text,act===NOTHING?/^For your information: /:/^1 thing for you to review: /,at);
}

// Something wrong for a payer is REAL CUSTOMER, and only that.
const problems={assessment_failed:'their Blueprint draft stopped (the order is not lost)',assessment_exception:'their intake hit a problem',payment_hold:'their payment is on hold',service_delivery_failure:'their delivery failed',confirmation_failure:'their confirmation did not send',automation_failure:'an automated step for them failed',backup_failure:'a backup failed',marketing_delivery_failure:'an email did not send',operational_failure:'an automated step failed',p3_operational_escalation:'a problem needs a person',support_request:'they sent a message asking for help',failed:'their Blueprint stopped while being made (the order is not lost)',stalled:'their Blueprint is stuck','not-started':'they paid and sent intake, but their Blueprint never started','not-queued':'their Blueprint is published but the “ready” email has not gone out',held:'their Blueprint is stuck: the writer paused and will not finish on its own',revision:'they asked for changes','autorev-failed':'their revised Blueprint failed'};
for(const [category,words] of Object.entries(problems)){
 m=mail(category);
 assert.equal(m.subject,'⚠️ REAL CUSTOMER — '+words,category);
 assert.equal(m.headers,undefined,category);
 assert.match(m.text,/Money taken: yes, \$1,500\./,category);
}
assert.match(mail('failed',facts({status:'refunded'})).text,/Money taken: yes, \$1,500 \(since refunded\)\./);
// A held draft with founder flags is a review of that sale; other problems stay problems.
for(const category of ['assessment_failed','failed','held','autorev-failed']){
 m=mail(category,facts({},{assessment:{status:'draft',ai_review:FLAGS}}));
 assert.equal(m.subject,'Re: '+SALE,category);
 assert.match(m.text,/1 thing for you to review: the Blueprint is held for your review\./,category);
}
assert.match(mail('support_request',facts({},{assessment:{status:'draft',ai_review:FLAGS}})).subject,/^⚠️ REAL CUSTOMER/);

// Not a paying customer: never SALE, never REAL CUSTOMER, never in the sale thread.
for(const category of [...Object.keys(problems),...Object.keys(reviews)]){
 const cases={comp:facts({status:'comped',amount:0}),test:facts({stripe_session:'cs_test_a'}),none:facts(null),unknown:facts({status:'pending'})};
 for(const [mode,f] of Object.entries(cases)){
  m=mail(category,{...f,assessment:{status:'draft',ai_review:FLAGS}});
  const at=category+' '+mode;
  assert.doesNotMatch(m.subject,/REAL CUSTOMER|💰/,at);
  assert.equal(m.headers,undefined,at);
  if(mode==='comp')assert.match(m.subject,/^TEST — NOT A SALE — \$0 code used — /,at);
  if(mode==='test')assert.match(m.subject,/^TEST — NOT A SALE — /,at);
  if(mode==='none')assert.equal(m.subject.split(' — ')[0],category==='support_request'?'New message':'SYSTEM PROBLEM',at);
  if(mode==='unknown')assert.match(m.subject,/^CHECK — could not confirm a real customer — /,at);
  if(mode==='comp')assert.equal(m.text.split('founder?client=').length,2,'one console link: '+at);
 }
}
assert.equal(mail('support_request',facts(null)).subject,'New message — no paid order found');

// Categories with no order.
assert.equal(mail('strategy_consultation').subject,'No money yet — strategy call asked for');
assert.equal(mail('service_delivery_exception').subject,'CHECK — an email or invite may not have gone out (not a sale)');
for(const own of ['inquiry','directory_reader','daily_pipeline','weekly_performance'])assert.equal(mail(own),null,own);
assert.equal(mail('brand_new_thing').subject,'Not a sale — brand new thing');
assert.equal(needsOrder('inquiry'),false);

// Payment events.
const event=(event_type,order={},extra={})=>mail('payment_exception',facts(order,{exception:{event_type,provider_object:ORDER.stripe_session},...extra}));
// An expired checkout page took no money, whatever the order shows: no mail at all (28 Dec 2026).
for(const status of ['pending','canceled','comped'])assert.deepEqual(event('checkout.session.expired',{status,paid_at:null}),{quiet:true},status);
assert.deepEqual(event('checkout.session.expired',{status:'canceled',paid_at:null},{contact:{...BUYER,email:OWNER}}),{quiet:true});
assert.deepEqual(event('checkout.session.expired',{status:'pending',paid_at:null,stripe_session:'cs_test_1'},{exception:{event_type:'checkout.session.expired',provider_object:'cs_test_1'}}),{quiet:true},'an unpaid test page is quiet too');
for(const order of [null,{},{status:'paid',paid_at:null},{status:'refunded',paid_at:null},{status:'canceled',paid_at:'2026-12-01T00:00:00Z'}])assert.deepEqual(event('checkout.session.expired',order),{quiet:true},JSON.stringify(order));
// A failed try on an order that was never paid; on a paid order the same event must not say that.
assert.equal(event('checkout.session.async_payment_failed',{status:'pending',paid_at:null}).subject,'⚠️ REAL CUSTOMER — their payment did not go through (Blueprint)');
m=event('checkout.session.async_payment_failed');
assert.equal(m.subject,'⚠️ REAL CUSTOMER — one payment try failed — their order is paid (Blueprint)');
assert.doesNotMatch(m.text,/Nothing was collected/);
const real={
 'charge.refunded':'a refund on their $1,500 Blueprint order',
 'charge.dispute.created':'their bank is querying or disputing a $1,500 charge',
 'charge.dispute.closed':'the dispute on a $1,500 charge is closed',
 'checkout.rotation_paid_hold':'they paid on an old checkout page and the money is on hold',
 'charge.other':'a payment problem (charge.other)'
};
for(const [type,words] of Object.entries(real))assert.equal(event(type).subject,'⚠️ REAL CUSTOMER — '+words,type);
assert.equal(event('charge.refunded',null).subject,'⚠️ REAL CUSTOMER — a refund on a payment');
assert.equal(event('charge.dispute.created',null).subject,'⚠️ REAL CUSTOMER — their bank is querying or disputing a charge');
assert.match(event('charge.refunded').text,/fully or partly/);
for(const f of [
 event('charge.refunded',{stripe_session:'cs_test_a'}),
 event('charge.refunded',{},{exception:{event_type:'charge.refunded',provider_object:'cs_test_b'}}),
 event('charge.refunded',{},{contact:{...BUYER,email:'a@example.invalid'}})
])assert.match(f.subject,/^TEST — NOT A SALE — test payment event/);

const holding=/holding [^.]*back|has gone back/,fee=/Stripe may also have taken a dispute fee\./;
const statuses={
 warning_needs_response:['their bank is asking about a $1,500 charge',/nothing is held back by this inquiry: their bank is only asking for information\. It is not a dispute\.[\s\S]*Stripe, Transactions, and answer before the deadline[\s\S]*or refund the charge in full\.[\s\S]*do not count on a second alert/],
 warning_under_review:['their bank is asking about a $1,500 charge',/nothing is held back by this inquiry: it is not a dispute\.[\s\S]*do not count on a second alert/],
 warning_closed:['the bank inquiry on a $1,500 charge is closed',/nothing was held back by this inquiry/],
 needs_response:['they disputed a $1,500 charge',/their bank is holding it back\.[\s\S]*Stripe, Disputes, and answer before the deadline/],
 under_review:['they disputed a $1,500 charge',/their bank is holding it back while it decides\./],
 won:['you won the dispute on a $1,500 charge',/decided for you and returns the disputed money\. A dispute fee, if Stripe took one, usually does not come back\./],
 lost:['you lost the dispute on a $1,500 charge',/the disputed money has gone back to them/],
 appeal_needs_response:['the dispute on a $1,500 charge is on appeal and needs your answer',/their bank is holding it back\.[\s\S]*read the appeal before the deadline[\s\S]*Appealing costs a fee that is not returned\. If it goes to arbitration, the card network can add fees of more than \$600, usually charged to the side that loses\. Not answering loses the dispute\./],
 appeal_under_review:['the dispute on a $1,500 charge is on appeal',/their bank is holding it back while the appeal is decided\.[\s\S]*Nothing to send now/],
 prevented:['the dispute on a $1,500 charge did not become a chargeback',/Not known from here\. Stripe shows whether it was refunded to them or you still have it\./]
};
const held=['needs_response','under_review','lost','appeal_needs_response','appeal_under_review'];
for(const type of ['charge.dispute.created','charge.dispute.closed'])for(const [status,[headline,body]] of Object.entries(statuses)){
 const got=event(type,{},{dispute:{status,amount:150000}});
 assert.equal(got.subject,'⚠️ REAL CUSTOMER — '+headline,type+' '+status);
 assert.match(got.text,body,type+' '+status);
 if(!held.includes(status))assert.doesNotMatch(got.text,holding,type+' '+status);
 // Stripe's own fee is named wherever the money is held or gone.
 if(held.includes(status))assert.match(got.text,fee,type+' '+status);
}
// A dispute for part of the order says how much, not all of it.
for(const [status,words] of [['appeal_needs_response',/holding \$500 of it back\./],['appeal_under_review',/holding \$500 of it back while the appeal/],['needs_response',/holding \$500 of it back\./],['under_review',/holding \$500 of it back while it decides/],['lost',/the disputed money \(\$500\) has gone back/]])
 assert.match(event('charge.dispute.created',{},{dispute:{status,amount:50000}}).text,words,status);
// A status this mail does not know, or none read: never a claim that money is held, or that it is safe.
for(const dispute of [null,{status:'something_new'}]){
 const got=event('charge.dispute.created',{},{dispute});
 assert.match(got.text,/Not known from here\. Stripe shows whether their bank is holding the money\./,JSON.stringify(dispute));
 assert.doesNotMatch(got.text,/nothing is held|holding it back/,JSON.stringify(dispute));
}
// With a refund on record: no inquiry opens with "Money taken: Yes" or offers that refund again, and a settled dispute names it.
const refundedBefore=status=>event('charge.dispute.created',{},{dispute:{status,amount:150000},history:[{event_type:'charge.refunded'}]}).text;
for(const status of ['warning_needs_response','warning_under_review','warning_closed']){
 assert.match(refundedBefore(status),/Money taken: It was taken, and a refund is on record \(Stripe shows how much\)\. Nothing (is|was) held back/,status);
 assert.doesNotMatch(refundedBefore(status),/Money taken: Yes|or refund the charge/,status);
}
for(const status of [...held,'won'])assert.match(refundedBefore(status),/A refund is also on record/,status);
assert.match(refundedBefore('prevented'),/Money taken: It was taken, and a refund is on record \(Stripe shows how much\)\.[\s\S]*before you refund anything more\./);
assert.doesNotMatch(refundedBefore('prevented'),/Not known from here|check for a refund/);
// A refund mail says when a dispute or inquiry is on the same order, and not otherwise.
for(const type of ['charge.dispute.created','charge.dispute.closed'])assert.match(event('charge.refunded',{},{history:[{event_type:type}]}).text,/A dispute or bank inquiry is also on record\.\nWhat to do: Check the refund and Stripe, Disputes,/,type);
assert.doesNotMatch(event('charge.refunded').text,/dispute|inquiry/);

// Reading the facts: the right row for each kind of notice, and an unreadable record is never a sale or a test.
const tables=()=>({
 spry_orders:[{...ORDER}],
 spry_contacts:[{...BUYER}],
 spry_assessments:[{client_id:CLIENT,status:'draft'}],
 spry_payment_exceptions:[{event_id:'evt_1',event_type:'charge.refunded',order_id:ID,provider_object:'ch_1'}],
 spry_assessment_exceptions:[{id:ROW,client_id:CLIENT}],
 spry_portal_requests:[{id:ROW,client_id:CLIENT}],
 spry_automation_jobs:[{id:ROW,contact_id:CONTACT}]
});
const verdict=(more,t=tables())=>founderVerdict(env,db(t),{owners:[OWNER],...more});
assert.equal((await verdict({category:'assessment_paid',target:ID})).subject,SALE);
assert.equal((await verdict({category:'assessment_paid',orderId:ID})).subject,SALE);
assert.equal((await verdict({category:'autorev-ready',clientId:CLIENT})).subject,'Re: '+SALE);
assert.equal((await verdict({category:'assessment_ready',target:CLIENT})).subject,'Re: '+SALE);
for(const category of ['assessment_exception','support_request','operational_failure'])assert.equal((await verdict({category,target:ROW})).subject,'⚠️ REAL CUSTOMER — '+problems[category],category);
assert.equal((await verdict({category:'payment_exception',eventId:'evt_1'})).subject,'⚠️ REAL CUSTOMER — a refund on their $1,500 Blueprint order');
assert.equal((await verdict({category:'payment_exception',target:ID})).subject,'⚠️ REAL CUSTOMER — a refund on their $1,500 Blueprint order');
assert.equal(await verdict({category:'inquiry',target:ID}),null);
const dead=async()=>{throw new Error('database is down');},odd=async()=>({message:'nope'});
for(const call of [dead,odd]){
 for(const attempts of [1,2])await assert.rejects(founderVerdict(env,call,{category:'assessment_paid',target:ID,attempts}));
 assert.equal((await founderVerdict(env,call,{category:'assessment_paid',target:ID,attempts:3})).subject,'CHECK — could not confirm whether money moved — look in Stripe');
 assert.equal((await founderVerdict(env,call,{category:'failed',target:ID,attempts:3})).subject,'CHECK — could not confirm a real customer — look in Stripe');
}
await assert.rejects(verdict({category:'payment_exception',eventId:'evt_missing'}),/FOUNDER_FACTS_UNREAD/);
assert.match((await verdict({category:'payment_exception',eventId:'evt_missing',attempts:3})).subject,/^CHECK — could not confirm whether money moved/);

// The detailed alert keeps its body under the verdict.
const led=leadWith({subject:'S',headers:{References:'r'},text:'a <b>'},{subject:'old',text:'detail',html:'<p>detail</p>'});
assert.deepEqual([led.subject,led.headers,led.text],['S',{References:'r'},'a <b>\n\ndetail']);
assert.match(led.html,/a &lt;b&gt;<\/div><p>detail<\/p>$/);
assert.deepEqual(leadWith(null,{subject:'old'}),{subject:'old'});

// End to end through the real notice sender.
const sendEnv={SPRY_FULFILLMENT_ENABLED:'true',SPRY_SUPABASE_URL:'https://mock.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'pub',SPRY_FUNNEL_SERVICE_KEY:'service',SPRY_RESEND_KEY:'mock',SPRY_STRIPE_SECRET:'mock',SPRY_EMAIL_FROM:'SPRY <test@example.invalid>',SPRY_URGENT_ALERT_TO:'founder@mail.test'};
const realFetch=globalThis.fetch;let sent=null;
let closed=null,mails=0;
// Stripe's side of a dispute: open and needing an answer unless a case says otherwise.
let bank={},reads=[];
globalThis.fetch=async(url,o)=>{
 // Every call to Stripe is counted, whatever it asks for.
 const stripe=String(url).startsWith('https://api.stripe.com/'),id=stripe&&String(url).match(/\/v1\/disputes\/(\w+)$/)?.[1];
 if(stripe){reads.push([id||String(url),o.headers.Authorization,o.method||'GET',o.body]);return bank.down||!id?Response.json({},{status:500}):Response.json({id,status:'needs_response',amount:150000,...bank[id]});}
 sent=JSON.parse(o.body);mails++;return Response.json({id:'receipt'});};
async function notice(category,{target=ID,event_key,t=tables(),attempts=1,down=''}={}){
 const read=db(t);sent=null;closed=null;mails=0;
 const call=async(path,...rest)=>{
  if(path.includes('spry_wl_digest'))return null;
  if(path.includes('spry_wl_claim'))return [{id:ROW,lease:ROW,category,target,attempts,event_key}];
  if(path.includes('spry_wl_notify_settings'))return [{enabled:true,categories:['*'],recipients:[OWNER]}];
  if(path.includes('spry_wl_notifications')){closed=rest[1]?.state??closed;return [{id:ROW}];}
  if(down&&path.includes('/'+down+'?'))throw new Error('down');
  return read(path,...rest);
 };
 assert.equal((await notificationTick(sendEnv,call)).state,down&&attempts<3?'queued':'done',category);
 return sent;
}
const sale=await notice('assessment_paid');
assert.equal(sale.subject,SALE);
assert.equal(sale.headers.References,THREAD);
const flagged=tables();flagged.spry_assessments[0].ai_review=FLAGS;
const review=await notice('editorial_hold',{t:flagged});
assert.equal(review.subject,'Re: '+SALE);
assert.equal(review.headers['In-Reply-To'],sale.headers.References);
assert.match(review.text,/Name looks off/);
// An expired, unpaid checkout page sends nothing, and its notice is closed: not retried, not failed.
const expired=(order={})=>{const t=tables();Object.assign(t.spry_orders[0],{status:'canceled',paid_at:null},order);Object.assign(t.spry_payment_exceptions[0],{event_type:'checkout.session.expired',provider_object:ORDER.stripe_session});return t;};
// The live key holds the order id, not Stripe's event id (28 Dec 2026: our own expired test read as "could not confirm").
for(const event_key of ['spry_payment_exceptions:evt_1:x','spry_payment_exceptions:'+ID+':payment_exception:'])for(const status of ['pending','canceled']){
 assert.equal(await notice('payment_exception',{event_key,t:expired({status})}),null,event_key+' '+status);
 assert.deepEqual([mails,closed],[0,'suppressed'],event_key+' '+status);
}
// The same page on an order with money on it is quiet too: that money sent its own notice.
for(const order of [{status:'paid'},{status:'refunded'},{status:'canceled',paid_at:'2026-12-01T00:00:00Z'}]){
 assert.equal(await notice('payment_exception',{t:expired(order)}),null);
 assert.deepEqual([mails,closed],[0,'suppressed'],JSON.stringify(order));
}

// An order with several payment events: reported by weight in either order, and money is never denied.
const HOLD='checkout.rotation_paid_hold',CANCELED='checkout.canceled_paid_hold',DISPUTE='charge.dispute.created',REFUND='charge.refunded',CLOSED='charge.dispute.closed',FAILED_PAY='checkout.session.async_payment_failed',GONE='checkout.session.expired';
const LIVE_KEY='spry_payment_exceptions:'+ID+':payment_exception:';
// Both events of one dispute carry that dispute's id; a page event carries its checkout page.
const ev=(event_type,n,order_id=ID)=>({event_id:'evt_'+n,event_type,order_id,provider_object:event_type.startsWith('charge.dispute')?'dp_1':'cs_live_'+n});
const history=(types,order={status:'pending',paid_at:null})=>{const t=tables();Object.assign(t.spry_orders[0],order);t.spry_payment_exceptions=types.map((type,n)=>ev(type,n));t.spry_checkout_exception_receipts=[];return t;};
const alert=(t,event_key=LIVE_KEY)=>notice('payment_exception',{event_key,t});
const unpaid=m=>/nobody was charged|no money|nothing was collected|did not pay/i.test(m.subject+' '+m.text);
const byWeight=[[HOLD,'they paid on an old checkout page and the money is on hold'],[DISPUTE,'they disputed a $1,500 charge'],[REFUND,'a refund on their $1,500 Blueprint order'],[CLOSED,'you lost the dispute on a $1,500 charge'],[FAILED_PAY,'their payment did not go through (Blueprint)'],[GONE,null]];
for(const [i,[heavy,headline]] of byWeight.entries())for(const [light] of byWeight.slice(i+1))for(const pair of [[heavy,light],[light,heavy]]){
 // A refund or a dispute on the order changes what the heavier event may say; those have their own lines below.
 if((heavy===HOLD&&[REFUND,DISPUTE,CLOSED].includes(light))||(heavy===DISPUTE&&light===CLOSED))continue;
 bank=heavy===CLOSED?{dp_1:{status:'lost'}}:{};
 // The failed try is on the order's current page.
 const got=await alert(history(pair,{status:'pending',paid_at:null,stripe_session:'cs_live_'+pair.indexOf(FAILED_PAY)}));
 const moved=[HOLD,DISPUTE,REFUND,CLOSED].includes(heavy);
 const expected=heavy===FAILED_PAY?'their payment did not go through (Blueprint)':headline;
 assert.equal(got.subject,'⚠️ REAL CUSTOMER — '+expected,pair.join(' then '));
 if(moved)assert.equal(unpaid(got),false,pair.join(' then '));
}
for(const pair of [[HOLD,REFUND],[REFUND,HOLD]]){
 const got=await alert(history(pair));
 assert.equal(got.subject,'⚠️ REAL CUSTOMER — they paid on an old checkout page, and a refund is also on this order');
 assert.match(got.text,/A refund is also on record/);
}
for(const pair of [[DISPUTE,CLOSED],[CLOSED,DISPUTE]]){
 bank={dp_1:{status:'lost'}};
 const got=await alert(history(pair));
 assert.equal(got.subject,'⚠️ REAL CUSTOMER — you lost the dispute on a $1,500 charge');
 assert.doesNotMatch(got.text,/holding it back/);
 // Stripe not readable on the third try: the order history still shows it closed.
 bank={down:true};
 await notice('payment_exception',{event_key:LIVE_KEY,t:history(pair),down:'stripe',attempts:3});
 assert.match(sent.text,/has since closed/);
 bank={};
}
for(const pair of [[DISPUTE,REFUND],[REFUND,DISPUTE]])assert.match((await alert(history(pair))).text,/A refund is also on record/,pair.join(' then '));
const canceledHold=await alert(history([CANCELED],{status:'canceled',paid_at:null}));
assert.equal(canceledHold.subject,'⚠️ REAL CUSTOMER — they paid for a canceled order and the money is on hold');
assert.match(canceledHold.text,/Money taken: Yes\./);
// The key names its event: an expiry is quiet and the money event beside it still mails; a failed try may not deny the money.
for(const money of [HOLD,CANCELED,DISPUTE,REFUND,CLOSED])for(const n of [0,1]){
 const pair=n?[money,GONE]:[GONE,money],key=type=>'spry_payment_exceptions:evt_'+pair.indexOf(type)+':payment_exception:',named=key(GONE);
 assert.equal(await alert(history(pair),named),null,money);
 assert.deepEqual([mails,closed],[0,'suppressed'],money);
 const got=await alert(history(pair),key(money));
 assert.match(got.subject,/^⚠️ REAL CUSTOMER — /,money);
 assert.equal(unpaid(got),false,money);
 const tried=pair.map(type=>type===GONE?FAILED_PAY:type),failedPay=await alert(history(tried),named);
 assert.equal(failedPay.subject,'⚠️ REAL CUSTOMER — one payment try failed — check Stripe, this order has a payment (Blueprint)',money);
 assert.equal(unpaid(failedPay),false,money);
}
// A paid state alone, with no other event, is enough, even for the order's current page.
for(const state of [{status:'paid',paid_at:null},{status:'refunded',paid_at:null},{status:'canceled',paid_at:'2026-12-01T00:00:00Z'}]){
  const got=await alert(history([FAILED_PAY],{...state,stripe_session:'cs_live_0'}));
  assert.equal(unpaid(got),false,JSON.stringify(state));
}
// Every expired page is quiet and its notice closed: current or older, order paid or not, order missing or never named.
const orphan=(status,paid_at=null)=>{const t=history([],{status,paid_at});t.spry_payment_exceptions=[ev(GONE,9,null)];t.spry_checkout_exception_receipts=[{event_id:'evt_9',supplied_order:ID}];return t;};
const named9='spry_payment_exceptions:evt_9:payment_exception:',named0='spry_payment_exceptions:evt_0:payment_exception:';
const heldThenOld=orphan('pending');heldThenOld.spry_payment_exceptions.push(ev(HOLD,8));
const gone=orphan('pending');gone.spry_orders=[];
const noOrder=orphan('paid');noOrder.spry_checkout_exception_receipts=[];
for(const [name,t,key] of [
 ['paid',history([GONE],{status:'paid',paid_at:null}),LIVE_KEY],['older page, paid',orphan('paid'),named9],['older page, unpaid',orphan('pending'),named9],
 ['older page, by order',history([GONE]),LIVE_KEY],['current page',history([GONE],{status:'pending',paid_at:null,stripe_session:'cs_live_0'}),LIVE_KEY],
 ['beside a hold',heldThenOld,named9],['beside a failed try',history([GONE,FAILED_PAY]),named0],['order missing',gone,named9],['no order named',noOrder,named9]
]){
 assert.equal(await alert(t,key),null,name);
 assert.deepEqual([mails,closed],[0,'suppressed'],name);
}
const oldTry=await alert(history([FAILED_PAY]));
assert.equal(oldTry.subject,'⚠️ REAL CUSTOMER — one payment try failed — look in Stripe (Blueprint)');
assert.equal(unpaid(oldTry),false);
// A page running out never hides the money event beside it, whether the notice names the order or that event.
for(const moneyEvent of [HOLD,CANCELED,DISPUTE,REFUND,CLOSED,FAILED_PAY])for(const key of [LIVE_KEY,'spry_payment_exceptions:evt_1:payment_exception:']){
 assert.ok(await alert(history([GONE,moneyEvent]),key),moneyEvent+' '+key);
 assert.deepEqual([mails,closed],[1,'sent'],moneyEvent+' '+key);
}
// A record that cannot be read is never quiet: the notice waits, then one mail says it could not check.
for(const down of ['spry_payment_exceptions','spry_orders','spry_contacts']){
 const t=history([GONE]);
 await notice('payment_exception',{event_key:LIVE_KEY,t,down});
 assert.deepEqual([mails,closed],[0,'queued'],down);
 assert.match((await notice('payment_exception',{event_key:LIVE_KEY,t,down,attempts:3})).subject,/^CHECK — could not confirm whether money moved/,down);
 assert.deepEqual([mails,closed],[1,'sent'],down);
}
// Nor is a money event whose order is not there.
const missing=history([REFUND]);missing.spry_orders=[];
assert.ok(await alert(missing));
assert.deepEqual([mails,closed],[1,'sent']);
bank={};
// Two disputes on one order: the first closed, the second open, keeps its deadline.
const dispute=(type,n,id)=>({...ev(type,n),provider_object:id});
const two=[dispute(DISPUTE,0,'dp_a'),dispute(CLOSED,1,'dp_a'),dispute(DISPUTE,2,'dp_b')];
bank={dp_a:{status:'lost'}};
for(const events of [two,[...two].reverse()])for(const key of [LIVE_KEY,'spry_payment_exceptions:evt_2:payment_exception:']){
 const t=history([]);t.spry_payment_exceptions=events.map(e=>({...e}));
 const got=await alert(t,key);
 assert.match(got.text,/answer before the deadline/,key);
 assert.doesNotMatch(got.text,/has since closed/,key);
}
// A refund of a HELD payment as the recorder stores it: no order, no receipt order, only the payment id.
const heldRefund=()=>{const t=history([]);t.spry_payment_exceptions=[{...ev(HOLD,0),payment_intent:'pi_held'},{...ev(REFUND,1,null),payment_intent:'pi_held'}];t.spry_checkout_exception_receipts=[{event_id:'evt_1',supplied_order:null}];return t;};
for(const key of [LIVE_KEY,'spry_payment_exceptions:evt_0:payment_exception:']){
 const got=await alert(heldRefund(),key);
 assert.equal(got.subject,'⚠️ REAL CUSTOMER — they paid on an old checkout page, and a refund is also on this order',key);
 assert.doesNotMatch(got.text,/on hold|either refund it/,key);
}
const refundNamed=heldRefund();refundNamed.spry_payment_exceptions.push(ev(REFUND,2));
Object.assign(refundNamed.spry_payment_exceptions[1],{event_type:DISPUTE,provider_object:'dp_1'});
assert.match((await alert(refundNamed,'spry_payment_exceptions:evt_1:payment_exception:')).text,/A refund is also on record/,'the payment id finds the order and its other events');
// A hold on an order with a dispute never offers a bare refund.
for(const [others,also] of [[[DISPUTE],'a dispute or bank inquiry is'],[[CLOSED],'a dispute or bank inquiry is'],[[REFUND,DISPUTE],'a refund and a dispute or bank inquiry are']]){
 const got=await alert(history([HOLD,...others]));
 assert.equal(got.subject,'⚠️ REAL CUSTOMER — they paid on an old checkout page, and '+also+' also on this order',also);
 assert.match(got.text,/check Disputes, and see what is still held before you refund anything/,also);
}
// A read that fails is never a claim about money: not the order's events, not the receipt, not the order.
for(const table of ['spry_payment_exceptions','spry_checkout_exception_receipts','spry_orders']){
 const t=orphan('pending'),read=db(t);
 const call=async(path,...rest)=>{if(path.includes('/'+table+'?')&&!(table==='spry_payment_exceptions'&&path.includes('event_id')&&path.includes('eq.evt_9')))throw new Error('down');return read(path,...rest);};
 if(table==='spry_payment_exceptions')t.spry_checkout_exception_receipts[0].supplied_order=ID;
 const got=await founderVerdict(env,call,{category:'payment_exception',eventId:'evt_9',attempts:3,owners:[OWNER]});
 assert.equal(got.subject,'CHECK — could not confirm whether money moved — look in Stripe',table);
}
// Nor is a failed read by payment id, which is where a held payment's refund is found.
{const read=db(heldRefund()),call=async(path,...rest)=>{if(path.includes('payment_intent=in'))throw new Error('down');return read(path,...rest);};
 const got=await founderVerdict(env,call,{category:'payment_exception',eventId:'evt_0',attempts:3,owners:[OWNER]});
 assert.equal(got.subject,'CHECK — could not confirm whether money moved — look in Stripe');}

// An early bank inquiry, through the real sender: read with a GET, by the id the event stored, and nothing called held.
for(const id of ['dp_1','du_1MtJUT2eZvKYlo2CNaw2HvEv']){
 const t=history([DISPUTE]);t.spry_payment_exceptions[0].provider_object=id;
 bank={[id]:{status:'warning_needs_response'}};reads=[];
 const got=await alert(t);
 assert.equal(got.subject,'⚠️ REAL CUSTOMER — their bank is asking about a $1,500 charge',id);
 assert.match(got.text,/nothing is held back by this inquiry/,id);
 assert.doesNotMatch(got.text,/holding|they disputed/,id);
 assert.deepEqual(reads,[[id,'Bearer mock','GET',undefined]]);
}
// Stripe down, no key, another dispute back, no status, or an id that is not a dispute's: the notice waits and is read
// again; on the third try one mail goes and says it does not know.
const unsure=async(name,t=history([DISPUTE]))=>{
 await notice('payment_exception',{event_key:LIVE_KEY,t,down:'stripe'});
 assert.deepEqual([mails,closed],[0,'queued'],name);
 const got=await notice('payment_exception',{event_key:LIVE_KEY,t,down:'stripe',attempts:3});
 assert.deepEqual([mails,closed],[1,'sent'],name);
 assert.equal(got.subject,'⚠️ REAL CUSTOMER — their bank is querying or disputing a $1,500 charge',name);
 assert.match(got.text,/Not known from here/,name);
 assert.doesNotMatch(got.text,/nothing is held|holding it back/,name);
};
for(const [name,side] of [['Stripe down',{down:true}],['another dispute',{dp_1:{id:'dp_other'}}],['no status',{dp_1:{status:null}}]]){bank=side;await unsure(name);}
bank={};delete sendEnv.SPRY_STRIPE_SECRET;reads=[];
await unsure('no key');
assert.deepEqual(reads,[]);
sendEnv.SPRY_STRIPE_SECRET='mock';
const notOne=history([DISPUTE]);notOne.spry_payment_exceptions[0].provider_object='../balance';
await unsure('not a dispute id',notOne);
assert.deepEqual(reads,[]);
// A test checkout's dispute, and an event that is not a dispute, never call Stripe.
const testDispute=await alert(history([DISPUTE],{stripe_session:'cs_test_a'}));
assert.match(testDispute.subject,/^TEST — NOT A SALE — test payment event/);
await alert(history([REFUND]));
assert.deepEqual(reads,[]);

// The auto-revision alert: what it is on the order first, then who.
const job={job_id:'j1',client_id:CLIENT,state:'ready',customer:{business:'Acme'}};
const published=tables();published.spry_assessments[0].status='published';
const ready=await autorevFounderMail(env,db(published),job);
assert.equal(ready.subject,'Re: '+SALE,'a thread reply keeps the sale subject so Gmail keeps it together');
assert.match(ready.text,/Waiting on you/);
sent=null;await sendFounderMail(sendEnv,job,ready);
assert.equal(sent.headers['In-Reply-To'],THREAD);
const failed=await autorevFounderMail(env,db(tables()),{...job,state:'failed'});
assert.match(failed.subject,/^⚠️ REAL CUSTOMER — their revised Blueprint failed — Acme( ·|$)/);
assert.match((await autorevFounderMail(env,dead,job)).subject,/^CHECK — could not confirm a real customer — look in Stripe — Acme/);
// An intake exception binds its exact mail on the first try; a retry may only resend that one.
async function exception(attempts,{store,down=false,to=OWNER}){
 const read=db(tables());sent=null;
 const call=async(path,method,body)=>{
  if(path.includes('spry_wl_digest'))return null;
  if(path.includes('spry_wl_claim'))return [{id:ROW,lease:ROW,category:'assessment_exception',target:ROW,attempts,created_at:new Date().toISOString()}];
  if(path.includes('spry_bind_assessment_notice_payload')){if(store.payload===undefined&&attempts===1)store.payload=body.p_payload;return store.payload===body.p_payload;}
  if(path.includes('spry_wl_notify_settings'))return [{enabled:true,categories:['*'],recipients:[to]}];
  if(path.includes('spry_wl_notifications'))return [{id:ROW}];
  if(down)throw new Error('database is down');
  return read(path);
 };
 return {state:(await notificationTick(sendEnv,call)).state,subject:sent?.subject||null,text:sent?.text||''};
}
const UNREAD='CHECK — could not confirm a real customer — look in Stripe';
const down={};
let tick=await exception(1,{store:down,down:true});
assert.deepEqual([tick.state,tick.subject],['done',UNREAD],'a first try that cannot read says so, never guesses');
for(const retry of [{down:true},{down:false}]){
 tick=await exception(2,{store:down,...retry});
 assert.deepEqual([tick.state,tick.subject],['done',UNREAD],'the retry sends the same could-not-check mail');
}
const read={};
tick=await exception(1,{store:read});
assert.equal(tick.subject,'⚠️ REAL CUSTOMER — their intake hit a problem');
assert.match(tick.text,/Alert: assessment exception/);
tick=await exception(2,{store:read,down:true});
assert.deepEqual([tick.state,tick.subject],['queued',null],'an unread retry of a readable first try waits, it never sends a second kind of mail');
tick=await exception(2,{store:read,to:'other@mail.test'});
assert.deepEqual([tick.state,tick.subject],['failed',null],'changed recipients are never resent');
// A reply lost on the way back: the retry sends the first body byte for byte. The stand-in keeps Resend's rule
// (resend.com/docs/dashboard/emails/idempotency-keys): same key and body, same answer; same key, new body, 409.
{
 const mockFetch=globalThis.fetch,resend=new Map(),posts=[];let lose=false;
 globalThis.fetch=async(url,o)=>{
  if(String(url)!=='https://api.resend.com/emails')return mockFetch(url,o);
  const key=o.headers['Idempotency-Key'];posts.push(o.body);
  if(resend.has(key)&&resend.get(key)!==o.body)return Response.json({name:'invalid_idempotent_request'},{status:409});
  resend.set(key,o.body);
  if(lose){lose=false;throw new Error('reply lost');}
  return Response.json({id:'receipt'});
 };
 // The bank's answer changes between tries, so a freshly written mail would differ from the first.
 const send=async(store,attempts,{status='warning_needs_response',to=OWNER,noStore=false,down=false}={})=>{
  bank={dp_1:{status}};posts.length=0;
  const read=db(history([DISPUTE]));
  const call=async(path,method,body)=>{
   if(path.includes('spry_keep_notice_payload')){
    if(noStore)throw new Error('function does not exist');
    assert.deepEqual([body.p_id,body.p_lease],[ROW,ROW]);
    if(store.payload===undefined&&body.p_payload)store.payload=body.p_payload;
    return store.payload??null;
   }
   if(path.includes('spry_wl_digest'))return null;
   if(path.includes('spry_wl_claim'))return [{id:ROW,lease:ROW,category:'payment_exception',target:ID,attempts,event_key:LIVE_KEY}];
   if(path.includes('spry_wl_notify_settings'))return [{enabled:true,categories:['*'],recipients:[to]}];
   if(path.includes('spry_wl_notifications'))return [{id:ROW}];
   if(down)throw new Error('database unread');
   return read(path,method,body);
  };
  return (await notificationTick(sendEnv,call)).state;
 };
 const store={};lose=true;
 assert.equal(await send(store,1),'queued');
 const first=posts[0];
 assert.match(JSON.parse(first).text,/nothing is held back by this inquiry/);
 assert.equal(await send(store,2,{status:'needs_response'}),'done','the retry is never refused');
 assert.deepEqual(posts,[first]);
 // The kept mail needs no second read of the order or the bank.
 assert.equal(await send(store,2,{down:true}),'done');
 assert.deepEqual(posts,[first]);
 // Changed recipients: the kept mail is never sent to the old list.
 resend.clear();
 assert.equal(await send(store,2,{to:'other@mail.test'}),'done');
 assert.deepEqual(JSON.parse(posts[0]).to,['other@mail.test']);
 // A first try that never reached the store (Stripe unread, say) writes and keeps the mail on the retry.
 resend.clear();const late={};
 assert.equal(await send(late,2),'done');
 assert.equal(late.payload,posts[0]);
 // No store yet (the SQL not applied) or a store that fails: the alert still goes, on the first try and a retry.
 for(const attempts of [1,2]){
  resend.clear();
  assert.equal(await send({},attempts,{noStore:true}),'done');
  assert.equal(posts.length,1);
 }
 globalThis.fetch=mockFetch;
}
// The store's SQL adds one function and its version row; the runners apply it, probe for it and run its fixture.
const keepSql=readFileSync(new URL('../supabase/notice-payload-keep.sql',import.meta.url),'utf8').replace(/^--.*$/gm,'');
assert.doesNotMatch(keepSql,/\b(drop|delete|truncate|alter|update\s+public)\b/i);
assert.match(keepSql,/grant execute on function public\.spry_keep_notice_payload\(uuid,uuid,text\) to service_role;/);
assert.ok(additiveMigrations.some(([k,x])=>k==='notice_payload_keep'&&x==='notice-payload-keep.sql'));
assert.match(schemaProbeSQL,/spry_schema_version where migration='notice-payload-keep'\) as notice_payload_keep/);
assert.ok(smokeFixtures.includes('notice-payload-keep-smoke.sql'));

// Service alerts switch: a real customer's undelivered email alerts the founder; a test record never does,
// and a contact that cannot be read sends nothing.
sendEnv.SPRY_SERVICE_ALERTS_ENABLED='true';
const overdue=email=>({...tables(),spry_service_delivery_overview:[{source:'lifecycle',record_id:ID,contact_id:BUYER.id,needs_review:true}],spry_contacts:[{...BUYER,email}]});
const lost={event_key:'service-delivery:'+ID};
assert.equal((await notice('service_delivery_exception',{...lost,t:overdue('real@mail.test')})).subject,'CHECK — an email or invite may not have gone out (not a sale)');
assert.equal(await notice('service_delivery_exception',{...lost,t:overdue('probe@example.invalid')}),null,'a test record never alerts');
const unread=overdue('real@mail.test');Object.defineProperty(unread,'spry_contacts',{get(){throw new Error('contacts down');}});
await assert.rejects(notice('service_delivery_exception',{...lost,t:unread}),/contacts down/);
assert.equal(sent,null,'a contact that cannot be read sends nothing');
globalThis.fetch=realFetch;

console.log('founder-mail: every founder email says sale, test, nothing taken or real customer from stored facts');
