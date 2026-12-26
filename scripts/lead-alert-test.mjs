// Her founder alerts name the kind of lead: directory reader, Blueprint, $10K Transformation or $25K Partnership
// (her words 18 Dec 2026). Drives the real notificationTick with each stored form value and checks the subject.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {notificationTick,drainNotices} from '../server/fulfillment.mjs';
import {OFFERS} from '../site/data.mjs';
const env={SPRY_FULFILLMENT_ENABLED:'true',SPRY_SUPABASE_URL:'https://mock.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'pub',SPRY_FUNNEL_SERVICE_KEY:'service',SPRY_RESEND_KEY:'mock',SPRY_EMAIL_FROM:'SPRY <test@example.invalid>'};
const id='22222222-2222-4222-8222-222222222222',ev='33333333-3333-4333-8333-333333333333';
// A real paid live order, answering the founder-fact reads the alert now makes (26 Dec 2026).
const paid=(kind,amount)=>({spry_orders:[{id:ev,contact_id:id,kind,amount,status:'paid',stripe_session:'cs_live_leadtest'}],spry_contacts:[{id,email:'buyer@mail.test',client_id:id}],spry_assessments:[]});
async function subject(category,lead,{readFails=false,facts={}}={}){
 let sent=null;const original=globalThis.fetch;
 globalThis.fetch=async(url,o)=>{assert.equal(new URL(url).hostname,'api.resend.com');sent=JSON.parse(o.body);return Response.json({id:'receipt'});};
 const call=async path=>{
  if(path.includes('spry_wl_digest'))return null;
  if(path.includes('spry_wl_claim'))return [{id,lease:id,category,target:ev,attempts:1}];
  if(path.includes('spry_wl_notify_settings'))return [{enabled:true,categories:['*'],recipients:['test@example.invalid']}];
  if(path.includes('spry_contact_events')){assert(!/email|name|goals/.test(decodeURIComponent(path).split('select=')[1].split('&')[0]),'alert reads contact details');if(readFails)throw Error('down');return lead?[lead]:[];}
  if(path.includes('spry_wl_notifications'))return [{id}];
  const table=path.match(/spry_(orders|contacts|assessments|portal_requests)\b/)?.[0];
  if(table)return facts[table]||[];
  throw Error(path);};
 try{assert.equal((await notificationTick(env,call)).state,'done');}finally{globalThis.fetch=original;}
 assert(sent,'no alert sent');if(sent.subject.startsWith('SPRY founder: '))assert(sent.text.includes(sent.subject.replace('SPRY founder: ','')));return sent.subject;
}
const want={assessment:/Blueprint \(\$1,500\) inquiry/,install:/\$10K Transformation inquiry/,engagement:/\$25K Partnership inquiry/};
for(const o of OFFERS)assert.match(await subject('inquiry',{budget:o.formValue,source:null}),want[o.id],o.formValue);
assert.match(await subject('inquiry',{budget:'Exploring options',source:'directory'}),/Directory reader/,'old-style directory capture');
assert.match(await subject('directory_reader',{budget:null,source:'directory'}),/New lead: Directory reader/);
assert.match(await subject('inquiry',null,{readFails:true}),/^SPRY founder: New lead: inquiry \(offer not picked\)$/,'a failed read still alerts');
assert.equal(await subject('assessment_paid',null,{facts:paid('assessment',150000)}),'💰 SALE: $1,500 — Blueprint');
assert.equal(await subject('implementation_paid',null,{facts:paid('implementation',1000000)}),'💰 SALE: $10,000 — Transformation');
assert.equal(await subject('support_request',null),'New message — no paid order found');
assert.equal(await subject('assessment_failed',null,{facts:paid('assessment',150000)}),'⚠️ REAL CUSTOMER — their Blueprint draft stopped (the order is not lost)','a stopped draft reads as a stop, not a lost order');
const sql=readFileSync('supabase/directory-reader.sql','utf8');assert.match(sql,/array_append\(categories,'directory_reader'\)/,'alert settings must send directory readers');
// One scheduler run sends every waiting alert (up to 10), stops on an empty queue or an unclean send.
{const seq=n=>{let i=0;return async()=>i++<n?{processed:true,state:'done'}:{processed:false};};
 let r=await drainNotices(seq(8));assert.equal(r.drained,8,'8 waiting alerts go in one run');assert.equal(r.processed,true);
 r=await drainNotices(seq(50));assert.equal(r.drained,10,'capped at 10 a run');
 r=await drainNotices(seq(0));assert.equal(r.drained,0);assert.equal(r.processed,false,'empty queue reports nothing processed');
 let calls=0;r=await drainNotices(async()=>{calls++;return {processed:true,state:'failed'};});assert.equal(calls,1,'a failed send stops the run');assert.equal(r.state,'failed','failure still reaches the scheduler');
 let t=0;r=await drainNotices(async()=>({processed:true,state:'done'}),{now:()=>(t+=30000)});assert(r.drained<=2,'time budget respected');}
const route=readFileSync('functions/api/funnel/[[path]].js','utf8');assert(route.includes('drainNotices(notices)'),'the notifications lane drains the queue');
console.log('LEAD_ALERT_PASS: founder alerts say Directory reader, Blueprint, $10K Transformation or $25K Partnership; a failed read still alerts.');
