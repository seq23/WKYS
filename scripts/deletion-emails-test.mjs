// Deletion reminders and the unsubmitted-intake confirmation (PD65 step 4, PD66; server/deletion-emails.mjs), through
// the real lifecycle sender (server/launch.mjs lifecycleTick). Every row the sender could read carries a canary; no
// email may carry it. Which orders are eligible is proven on Postgres by supabase/deletion-emails-v7-smoke.sql.
import assert from 'node:assert/strict';
import {deletionEmail,DELETION_EMAIL_KINDS,DELETION_EMAIL_SUBJECTS} from '../server/deletion-emails.mjs';
import {lifecycleTick} from '../server/launch.mjs';
import {line} from '../server/line-sets.mjs';

const CANARY='CANARY-7f3a-answer-text';
const NOW=Date.parse('2026-12-12T18:00:00Z');
// 1. The words: dates in Central time, nothing else of the buyer's.
{
 const LINK='https://wekeepyouspry.com/client';
 const r=deletionEmail('files_reminder_daily',{latestDeliveredAt:'2026-12-09T15:00:00+00:00',link:LINK,now:NOW});
 // The pinned PD66 line, word for word with its date and link (server/line-sets.mjs files_reminder_daily).
 assert.ok(r.text.includes(line('files_reminder_daily').replace('{date}','December 23, 2026').replace('{link}',LINK)),r.text);
 assert.throws(()=>deletionEmail('files_reminder_daily',{latestDeliveredAt:'2026-12-09T15:00:00+00:00',now:NOW}),/LINK_MISSING/);assert.match(r.text,/only copy we can give you/,'backups expire within 7 days, so never "the only copy" outright');assert.match(r.text,/keep reminding you until you download/);
 const i=deletionEmail('intake_autosave_reminder',{lastEditAt:'2026-12-01T15:00:00Z',now:NOW});
 assert.match(i.text,/deleted on December 31, 2026/);assert.match(i.text,/not submitted/);assert.match(i.text,/starts the 30 days again/);
 const d=deletionEmail('intake_autosave_deleted',{deletedAt:'2026-12-12T15:00:00Z'});
 assert.match(d.text,/deleted on December 12, 2026/);assert.match(d.text,/purchase is still active/);
 // The last edit at 23:30 Central on 30 Nov is 05:30 UTC on 1 Dec: the date printed is Central's.
 assert.match(deletionEmail('intake_autosave_reminder',{lastEditAt:'2026-12-01T05:30:00Z',now:NOW}).text,/December 30, 2026/);
 assert.throws(()=>deletionEmail('files_reminder_daily',{latestDeliveredAt:'2026-11-27T15:00:00Z',link:LINK,now:NOW}),/WINDOW_CLOSED/,'no reminder once the window closed');
 for(const bad of [undefined,'','garbage','2026-13-45T00:00:00Z'])assert.throws(()=>deletionEmail('files_reminder_daily',{latestDeliveredAt:bad,link:LINK,now:NOW}),/DELETION_DATE_UNREADABLE/);
 assert.throws(()=>deletionEmail('blueprint_ready',{}),/UNKNOWN_DELETION_EMAIL/);
 for(const k of DELETION_EMAIL_KINDS)assert.ok(DELETION_EMAIL_SUBJECTS[k]&&!/\{/.test(DELETION_EMAIL_SUBJECTS[k]));
}

// 2. The real sender: one send per job, the canary nowhere in the payload, the right skips.
const JOB='9b0e7c1a-1111-4111-8111-0000000000a1',CONTACT='9b0e7c1a-2222-4222-8222-0000000000a2',CLIENT='9b0e7c1a-3333-4333-8333-0000000000a3';
const env={SPRY_RESEND_WEBHOOK_SECRET:'TEST',SPRY_RESEND_KEY:'TEST',SPRY_EMAIL_FROM:'TEST <test@example.invalid>'};
let kind,pub,receipt,assessment,sent=[],finished=null,selects=[];
const realFetch=globalThis.fetch,realNow=Date.now;
globalThis.fetch=async(u,o)=>{assert.equal(u,'https://api.resend.com/emails');sent.push({body:JSON.parse(o.body),key:o.headers['Idempotency-Key']});return Response.json({id:'re_TEST_'+kind});};
const call=async(p,m,b)=>{
 if(p.endsWith('spry_lifecycle_claim'))return [{id:JOB,contact_id:CONTACT,lease_id:JOB,kind,dedupe_key:CONTACT+':'+kind+':'+CLIENT,attempts:1}];
 if(p.endsWith('spry_bind_lifecycle_payload'))return true;
 if(p.includes('spry_lifecycle_eligible?'))return [{}];
 if(p.includes('spry_campaign_templates?'))return [{enabled:true,marketing:false,subject:'TEST row subject',body:'Built by server/deletion-emails.mjs '+CANARY}];
 if(p.includes('spry_marketing_preferences?'))return [{}];
 if(p.includes('spry_contacts?'))return [{id:CONTACT,client_id:CLIENT,email:'test-buyer@example.invalid',name:'TEST '+CANARY,company:CANARY+' Co'}];
 if(p.includes('spry_launch_settings?'))return [{campaigns_enabled:true}];
 if(p.includes('spry_commercial_settings?'))return [{marketing_enabled:false,mailing_address:''}];
 if(p.includes('spry_automation_settings?'))return [{paused:false,email_enabled:true}];
 const content={report:'TEST '+CANARY,answers:{x:CANARY},proposal:CANARY};
 if(p.includes('spry_assessment_publications?')){selects.push(new URL('http://x'+p).searchParams.get('select'));return pub?[{...content,...pub}]:[];}
 if(p.includes('spry_download_receipts?'))return receipt?[receipt]:[];
 if(p.includes('spry_assessments?')){selects.push(new URL('http://x'+p).searchParams.get('select'));if(assessment instanceof Error)throw assessment;return assessment?[{...content,...assessment}]:[];}
 if(p.includes('spry_lifecycle_jobs?')){finished=b;return [b];}
 throw Error('Unexpected call: '+p);
};
const clean=s=>{const all=JSON.stringify(s.body);assert.ok(!all.includes(CANARY),'CONTENT_IN_EMAIL: '+all.slice(0,300));assert.ok(!all.includes('Built by server'),'the placeholder row body never reaches the buyer');assert.equal(s.body.attachments,undefined);};
try{
 Date.now=()=>NOW;
 kind='files_reminder_daily';pub={published_at:'2026-12-09T15:00:00+00:00',files_deleted_at:null};receipt=null;
 assert.equal((await lifecycleTick(env,call)).state,'done');
 assert.equal(sent.length,1);assert.equal(sent[0].key,JOB);assert.equal(sent[0].body.subject,DELETION_EMAIL_SUBJECTS.files_reminder_daily);
 assert.match(sent[0].body.text,/Your files are deleted on December 23, 2026\. Save them now: https:\/\/[^\s]+\/client/);assert.match(sent[0].body.text,/\/client/,'links to the private workspace');clean(sent[0]);
 for(const s of selects)assert.ok(!/report|answers|proposal|\*/.test(s||'*'),'the sender reads dates only: '+s);
 receipt={latest_at:'2026-12-10T15:00:00+00:00'};assert.equal((await lifecycleTick(env,call)).state,'skipped');assert.equal(finished.error_code,'ALREADY_DOWNLOADED');
 receipt={latest_at:'2026-12-01T15:00:00+00:00'};assert.equal((await lifecycleTick(env,call)).state,'done','a download of an earlier version does not stop the new window\'s reminder');clean(sent.at(-1));
 receipt=null;pub={published_at:'2026-12-09T15:00:00+00:00',files_deleted_at:'2026-12-11T15:00:00+00:00'};assert.equal((await lifecycleTick(env,call)).state,'skipped');assert.equal(finished.error_code,'FILES_ALREADY_DELETED');
 pub={published_at:'2026-11-20T15:00:00+00:00',files_deleted_at:null};assert.equal((await lifecycleTick(env,call)).state,'skipped');assert.equal(finished.error_code,'WINDOW_CLOSED');
 pub={published_at:'garbage',files_deleted_at:null};assert.equal((await lifecycleTick(env,call)).state,'failed');assert.equal(finished.error_code,'DELETION_DATE_UNREADABLE');

 kind='intake_autosave_reminder';selects=[];
 assessment={status:'intake',updated_at:'2026-12-01T15:00:00+00:00',autosave_deleted_at:null};const before=sent.length;
 assert.equal((await lifecycleTick(env,call)).state,'done');assert.match(sent.at(-1).body.text,/December 31, 2026/);clean(sent.at(-1));
 for(const s of selects)assert.ok(!/report|answers|proposal|\*/.test(s||'*'),'the sender reads dates only: '+s);
 assessment={status:'submitted',updated_at:'2026-12-01T15:00:00+00:00',autosave_deleted_at:null};assert.equal((await lifecycleTick(env,call)).state,'skipped');assert.equal(finished.error_code,'INTAKE_NOT_PENDING');
 assessment=Error('network down');assert.equal((await lifecycleTick(env,call)).state,'failed','a failed read sends nothing');assert.equal(sent.length,before+1);

 kind='intake_autosave_deleted';
 assessment={status:'intake',updated_at:'2026-12-12T15:00:00+00:00',autosave_deleted_at:'2026-12-12T15:00:00+00:00'};
 assert.equal((await lifecycleTick(env,call)).state,'done');assert.match(sent.at(-1).body.text,/deleted on December 12, 2026/);clean(sent.at(-1));
 assessment={status:'intake',updated_at:'2026-12-12T15:00:00+00:00',autosave_deleted_at:null};assert.equal((await lifecycleTick(env,call)).state,'failed');assert.equal(finished.error_code,'DELETION_RECORD_UNREADABLE');
}finally{globalThis.fetch=realFetch;Date.now=realNow;}
console.log('DELETION_EMAILS_PASS reminders and the unsubmitted-intake confirmation carry dates and a link only');
