// The five delivery emails (day 3, day 8, 3 / 2 / 1 days left) and the one small revision line in the day-1 email, through the
// real lifecycle sender (server/launch.mjs lifecycleTick) and the pure builders (server/deletion-emails.mjs). Which orders are
// eligible, and that two never land on one Central day, is proven on Postgres by supabase/revision-request-and-drip-smoke.sql.
import assert from 'node:assert/strict';
import {deletionEmail,revisionNote,DELIVERY_DRIP_KINDS,DELETION_EMAIL_KINDS,DELETION_EMAIL_SUBJECTS} from '../server/deletion-emails.mjs';
import {lifecycleTick} from '../server/launch.mjs';
import {line} from '../server/line-sets.mjs';

const LINK='https://wekeepyouspry.com/client';
const PUB='2026-12-09T15:00:00+00:00'; // deleted Dec 23 2026 (Central)
const at=(iso)=>Date.parse(iso);
// 1. The words. The days are Central calendar days after delivery; each email is true only on its own day.
assert.deepEqual([...DELIVERY_DRIP_KINDS],['delivery_drip_day3','delivery_drip_day8','delivery_drip_days_left_3','delivery_drip_days_left_2','delivery_drip_last_day']);
for(const k of DELIVERY_DRIP_KINDS)assert.ok(DELETION_EMAIL_KINDS.includes(k)&&DELETION_EMAIL_SUBJECTS[k],k+' is a sendable kind with a subject');
assert.equal(new Set(DELIVERY_DRIP_KINDS.map(k=>DELETION_EMAIL_SUBJECTS[k])).size,5,'five different subjects');
const days={delivery_drip_day3:'2026-12-12T18:00:00Z',delivery_drip_day8:'2026-12-17T18:00:00Z',delivery_drip_days_left_3:'2026-12-20T18:00:00Z',delivery_drip_days_left_2:'2026-12-21T18:00:00Z',delivery_drip_last_day:'2026-12-22T18:00:00Z'};
for(const [k,when] of Object.entries(days)){
 const r=deletionEmail(k,{latestDeliveredAt:PUB,link:LINK,now:at(when)});
 assert.equal(r.subject,DELETION_EMAIL_SUBJECTS[k]);
 assert.match(r.text,/December 23, 2026/,k+' names the date');
 assert.ok(r.text.includes(line('files_reminder_daily').replace('{date}','December 23, 2026').replace('{link}',LINK)),k+' carries the pinned save-now line and link');
 assert.match(r.text,/we can’t resend it/);
 assert.doesNotMatch(r.text,/\bAI\b|model|Claude|OpenAI|prompt/i,k+' never says how a Blueprint is made');
 // The installation offer is said in one email only (day 8), with its price and no promised credit amount.
 assert.equal(/Rather have it built with you\? Our team can do it with you on a 30-day schedule for \$10,000, and an eligible Blueprint payment counts toward it\./.test(r.text),k==='delivery_drip_day8',k+': the offer is in day 8 only');
 assert.equal(/\$10,000|\$1,500|\$8,500/.test(r.text),k==='delivery_drip_day8',k+': no price anywhere else');
 // a downloaded buyer: no "save them now", the same dates
 const d=deletionEmail(k,{latestDeliveredAt:PUB,link:LINK,now:at(when),downloaded:true});
 assert.match(d.text,/already downloaded your files, so there is nothing more to do/);assert.ok(!d.text.includes(LINK),k+' downloaded: no link to press');assert.match(d.text,/December 23, 2026/);
 // a job run on any other day is stale, never sent
 for(const [k2,w2] of Object.entries(days))if(k2!==k&&/days_left|last_day/.test(k))assert.throws(()=>deletionEmail(k,{latestDeliveredAt:PUB,link:LINK,now:at(w2)}),/WINDOW_STALE/,k+' on '+k2+"'s day");
 assert.throws(()=>deletionEmail(k,{latestDeliveredAt:PUB,now:at(when)}),/LINK_MISSING/);
 assert.throws(()=>deletionEmail(k,{latestDeliveredAt:PUB,link:'http://insecure.example/client',now:at(when)}),/LINK_MISSING/);
 assert.throws(()=>deletionEmail(k,{latestDeliveredAt:PUB,link:LINK,now:at('2026-12-23T18:00:00Z')}),/WINDOW_CLOSED/,k+' after the delete date');
}
// boundaries: "3 days left" is the Central calendar day (CST = UTC-6), not the UTC day
const L3=n=>()=>deletionEmail('delivery_drip_days_left_3',{latestDeliveredAt:PUB,link:LINK,now:at(n)});
assert.doesNotThrow(L3('2026-12-20T06:30:00Z'),'00:30 Central Dec 20 is already 3 days left');
assert.doesNotThrow(L3('2026-12-21T05:30:00Z'),'23:30 Central Dec 20 is still 3 days left');
assert.throws(L3('2026-12-20T05:30:00Z'),/WINDOW_STALE/,'23:30 Central Dec 19 is 4 days left');
assert.throws(L3('2026-12-21T06:30:00Z'),/WINDOW_STALE/,'00:30 Central Dec 21 is 2 days left');
assert.throws(()=>deletionEmail('delivery_drip_days_left_3',{latestDeliveredAt:PUB,link:LINK,now:at('2026-12-19T18:00:00Z')}),/WINDOW_STALE/,'4 days left is not "3 days left"');

// 2. The day-1 line: one line with its date, only while the free revision is open.
const NOW=at('2026-12-10T18:00:00Z');
const win=(o={})=>({applies:true,delivered_at:'2026-12-09T15:00:00+00:00',revision_until:'2026-12-16T15:00:00+00:00',revision_used:false,files_delete_on:'2026-12-23T15:00:00+00:00',...o});
const note=revisionNote(win(),NOW);
assert.ok(note.includes('December 16, 2026')&&note===line('email_revision_note').replace('{date}','December 16, 2026'),note);
for(const [name,w] of Object.entries({used:win({revision_used:true}),passed:win({revision_until:'2026-12-09T15:00:00+00:00'}),notApplies:win({applies:false}),appliesMissing:{...win(),applies:undefined},noDate:win({revision_until:null}),garbage:win({revision_until:'garbage'}),nullWin:null,empty:{},unusedUnknown:win({revision_used:undefined})}))
 assert.equal(revisionNote(w,NOW),'',name+' shows no line');
assert.equal(revisionNote(undefined,NOW),'');

// 3. The real sender.
const JOB='9b0e7c1a-1111-4111-8111-0000000000a1',CONTACT='9b0e7c1a-2222-4222-8222-0000000000a2',CLIENT='9b0e7c1a-3333-4333-8333-0000000000a3';
const env={SPRY_RESEND_WEBHOOK_SECRET:'TEST',SPRY_RESEND_KEY:'TEST',SPRY_EMAIL_FROM:'TEST <test@example.invalid>'};
let kind,pub,receipt,windows,sent=[],finished=null,bound=null;
const realFetch=globalThis.fetch,realNow=Date.now,realWarn=console.warn;
globalThis.fetch=async(u,o)=>{assert.equal(u,'https://api.resend.com/emails');sent.push({body:JSON.parse(o.body),key:o.headers['Idempotency-Key']});return Response.json({id:'re_TEST_'+kind});};
const call=async(p,m,b)=>{
 if(p.endsWith('spry_lifecycle_claim'))return [{id:JOB,contact_id:CONTACT,lease_id:JOB,kind,dedupe_key:CONTACT+':'+kind+':'+CLIENT,attempts:1,due_at:'2026-12-09T15:00:00Z'}];
 if(p.endsWith('spry_bind_lifecycle_payload')){bound=b;return true;}
 if(p.endsWith('spry_order_windows')){if(windows instanceof Error)throw windows;return windows;}
 if(p.endsWith('spry_open_link_mint'))return true;
 if(p.includes('spry_lifecycle_eligible?'))return [{}];
 if(p.includes('spry_campaign_templates?'))return [{enabled:true,marketing:false,subject:'TEST row subject',body:'TEST-READY body\n\n{{REFERRAL_BLOCK}}'}];
 if(p.includes('spry_marketing_preferences?'))return [{}];
 if(p.includes('spry_contacts?'))return [{id:CONTACT,client_id:CLIENT,email:'test-buyer@example.invalid',name:'TEST Buyer',company:'TEST Co'}];
 if(p.includes('spry_launch_settings?'))return [{campaigns_enabled:true}];
 if(p.includes('spry_commercial_settings?'))return [{marketing_enabled:false,mailing_address:''}];
 if(p.includes('spry_automation_settings?'))return [{paused:false,email_enabled:true}];
 if(p.includes('spry_assessment_publications?'))return pub?[pub]:[];
 if(p.includes('spry_download_receipts?'))return receipt?[receipt]:[];
 if(p.includes('spry_orders?'))return [];
 if(p.includes('spry_lifecycle_jobs?')){finished=b;return [b];}
 throw Error('Unexpected call: '+p);
};
const warns=[];
try{
 console.warn=(...a)=>warns.push(a.join(' '));
 pub={published_at:PUB,files_deleted_at:null};receipt=null;
 for(const [k,when] of Object.entries(days)){
  kind=k;Date.now=()=>at(when);sent=[];
  receipt=null;assert.equal((await lifecycleTick(env,call)).state,'done',k);
  assert.equal(sent.length,1,k+' sends once');assert.equal(sent[0].key,JOB);assert.equal(sent[0].body.subject,DELETION_EMAIL_SUBJECTS[k]);
  assert.ok(sent[0].body.text.includes('Save them now: '+LINK),k+' links to the workspace');
  // already downloaded: still sent (it is a service email to everyone), without the save-now line
  receipt={latest_at:'2026-12-10T15:00:00+00:00'};sent=[];assert.equal((await lifecycleTick(env,call)).state,'done',k+' downloaded');
  assert.equal(sent.length,1,k+' still sent to a buyer who downloaded');assert.match(sent[0].body.text,/nothing more to do/);assert.ok(!/Save them now/.test(sent[0].body.text),'no save-now line once downloaded');
  // a download of an earlier version does not count for this one
  receipt={latest_at:'2026-12-01T15:00:00+00:00'};sent=[];assert.equal((await lifecycleTick(env,call)).state,'done');assert.ok(sent[0].body.text.includes('Save them now: '+LINK),k+': old download, still told to save');
  // files deleted, or the window over: nothing sent
  receipt=null;sent=[];pub={published_at:PUB,files_deleted_at:'2026-12-11T15:00:00+00:00'};assert.equal((await lifecycleTick(env,call)).state,'skipped');assert.equal(finished.error_code,'FILES_ALREADY_DELETED');
  pub=null;assert.equal((await lifecycleTick(env,call)).state,'skipped',k+' with no publication');
  pub={published_at:'2026-11-20T15:00:00+00:00',files_deleted_at:null};assert.equal((await lifecycleTick(env,call)).state,'skipped');assert.equal(finished.error_code,'WINDOW_CLOSED');
  pub={published_at:'garbage',files_deleted_at:null};assert.equal((await lifecycleTick(env,call)).state,'failed');assert.equal(finished.error_code,'DELETION_DATE_UNREADABLE');
  assert.equal(sent.length,0,k+': nothing sent on any refusal');pub={published_at:PUB,files_deleted_at:null};
 }
 // a revised delivery replaced the one this job was queued for: the days-left mails are stale and skipped, never sent early or late
 kind='delivery_drip_days_left_2';Date.now=()=>at(days.delivery_drip_days_left_2);sent=[];pub={published_at:'2026-12-18T15:00:00+00:00',files_deleted_at:null};
 assert.equal((await lifecycleTick(env,call)).state,'skipped');assert.equal(finished.error_code,'WINDOW_STALE');assert.equal(sent.length,0);

 // the day-1 email: one small line, dated, before the referral block
 kind='blueprint_ready';Date.now=()=>NOW;pub={published_at:PUB,files_deleted_at:null};
 windows=win();sent=[];assert.equal((await lifecycleTick(env,call)).state,'done');
 let t=sent[0].body.text;assert.ok(t.includes(line('email_revision_note').replace('{date}','December 16, 2026')),t);assert.equal(t.split('Something not right in your Blueprint?').length,2,'exactly one line');
 assert.ok(t.indexOf('Something not right')>t.indexOf('TEST-READY body'),'after the body');
 assert.doesNotMatch(t,/revision (deadline|reminder)|6 days|day 6/i);
 for(const [name,w] of Object.entries({used:win({revision_used:true}),passed:win({revision_until:'2026-12-09T15:00:00+00:00'}),notApplies:win({applies:false}),nullWin:null})){
  windows=w;sent=[];assert.equal((await lifecycleTick(env,call)).state,'done',name);assert.ok(!sent[0].body.text.includes('Something not right in your Blueprint'),name+' has no line');}
 // a failed read: the email still goes, without the line, and the failure is logged
 windows=new Error('db down');sent=[];warns.length=0;assert.equal((await lifecycleTick(env,call)).state,'done','a failed read never holds the delivery email');
 assert.equal(sent.length,1);assert.ok(!sent[0].body.text.includes('Something not right in your Blueprint'));assert.ok(warns.some(w=>/WKYS_REVISION_NOTE_UNREADABLE/.test(w)),'the failure is logged');
 // no other email kind gets the line
 kind='blueprint_momentum_check';windows=win();sent=[];await lifecycleTick(env,call);assert.ok(!sent.length||!sent[0].body.text.includes('Something not right in your Blueprint'),'only the day-1 email carries it');
}finally{globalThis.fetch=realFetch;Date.now=realNow;console.warn=realWarn;}
console.log('DELIVERY_DRIP_PASS five dated emails, none stale, none after deletion; one dated revision line in the day-1 email');
