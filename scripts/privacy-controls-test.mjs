import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {privacyControls,privacyConfirmationEmail} from '../server/privacy-controls.mjs';
import {computePrivacyBadge} from '../assets/privacy-controls-founder.js';

const CLIENT='11111111-1111-4111-8111-111111111111';
const CONTACT='22222222-2222-4222-8222-222222222222';
const ORDER='33333333-3333-4333-8333-333333333333';
const ACTOR='44444444-4444-4444-8444-444444444444';
const SHA='a'.repeat(64);
const NOW=Date.parse('2026-12-07T18:00:00Z');
const PUB_AT='2026-11-27T18:00:00Z'; // 10 days ago => 80 days remaining

const AI_VENDOR_RE=/\b(openai|anthropic|claude|gemini|cloudflare|workers\s*ai|llm|gpt-?\d|large language model)\b/i;

function makeMockDb(initial={}){
 const state={
  client:{id:CLIENT,name:'Acme Ops',retention_hold:false,retention_hold_reason:null,retention_hold_at:null,retention_hold_by:null,...initial.client},
  contact:{id:CONTACT,client_id:CLIENT,email:'buyer@acme.example',name:'Jane Doe',...initial.contact},
  order:{id:ORDER,contact_id:CONTACT,kind:'assessment',status:'paid',...initial.order},
  dispute:initial.openDispute?'open':'none',
  assessment:{client_id:CLIENT,status:'published',intake_purged_at:null,report:'Full Blueprint text',...initial.assessment},
  publication:{client_id:CLIENT,published_at:PUB_AT,report:'Full Blueprint text',report_sha256:SHA,export_json:{version:1},owner_notes:'Note',...initial.publication},
  events:[]
 };
 const rpcCalls=[];
 const call=async(path,method='GET',body=null)=>{
  if(path.startsWith('/rest/v1/rpc/')){
   const fn=path.slice('/rest/v1/rpc/'.length);
   rpcCalls.push([fn,body]);
   if(fn==='spry_purge_intake'){
    state.assessment.intake_purged_at=new Date(NOW).toISOString();
    return {state:'done',dry_run:false,checked:1,deleted:1,waiting:0,revisions_deleted:0,revisions_kept:1};
   }
   if(fn==='spry_delete_delivered_blueprint'){
    if(state.publication.files_deleted_at)return {deleted:true,already_deleted:true,client_id:CLIENT,files_deleted_at:state.publication.files_deleted_at,preserved_legal_receipt:true,report_sha256:state.publication.report_sha256,published_at:state.publication.published_at};
    state.publication.files_deleted_at=state.omitDeletedAt?undefined:new Date(NOW).toISOString();
    state.publication.report='[Deleted at customer request]';
    state.publication.export_json=null;
    state.publication.owner_notes=null;
    state.assessment.intake_purged_at=new Date(NOW).toISOString();
    const id=state.events.length+1;
    state.events.unshift({id,client_id:CLIENT,action:'delete_blueprint',reason:body.p_reason,preserved_legal_receipt:true,email_id:null,actor:body.p_actor,created_at:new Date(NOW).toISOString()});
    return {deleted:true,client_id:CLIENT,event_id:id,files_deleted_at:state.publication.files_deleted_at,preserved_legal_receipt:true,report_sha256:state.publication.report_sha256,published_at:state.publication.published_at};
   }
   throw Error('Unexpected RPC: '+fn);
  }
  const [base,qs='']=path.split('?');
  const table=base.replace(/^\/rest\/v1\//,'');
  const params=new URLSearchParams(qs);
  if(table==='spry_clients'){
   if(method==='PATCH'){Object.assign(state.client,body);return [state.client];}
   return [state.client];
  }
  if(table==='spry_assessments')return [state.assessment];
  if(table==='spry_assessment_publications')return state.publication?[state.publication]:[];
  if(table==='spry_contacts')return [state.contact];
  if(table==='spry_orders')return [state.order];
  if(table==='spry_financial_observations'){
   if(params.get('dispute_state')==='eq.open')return state.dispute==='open'?[{order_id:ORDER}]:[];
   return [{order_id:ORDER,dispute_state:state.dispute}];
  }
  if(table==='spry_privacy_deletion_events'){
   if(method==='POST'){
    const row={id:state.events.length+1,created_at:new Date(NOW).toISOString(),...body};
    state.events.unshift(row);
    return [row];
   }
   if(method==='PATCH'){
    const id=Number((params.get('id')||'').replace(/^eq\./,''));
    const row=state.events.find(e=>e.id===id);
    if(row)Object.assign(row,body);
    return row?[row]:[];
   }
   return state.events;
  }
  return [];
 };
 return {state,call,rpcCalls};
}

const allowOwner=async(fn)=>fn==='spry_blueprint_owner_allowed';
const denyOwner=async()=>false;
const env={SPRY_RESEND_KEY:'re_test_key',SPRY_EMAIL_FROM:'We Keep You Spry <hello@wekeepyouspry.com>'};

// 1. Auth guard blocks non-owners
await assert.rejects(()=>privacyControls({
 path:'admin/commercial/privacy-status',method:'GET',
 query:new URLSearchParams({client:CLIENT}),
 ownerRpc:denyOwner,call:makeMockDb().call,env,user:{id:ACTOR},now:()=>NOW
}),/Blueprint owner access/);

// 2. Status returns auto-delete countdown by default
{
 const {call}=makeMockDb();
 const st=await privacyControls({
  path:'admin/commercial/privacy-status',method:'GET',
  query:new URLSearchParams({client:CLIENT}),
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW
 });
 assert.equal(st.days_remaining,80);
 assert.equal(st.auto_delete_at.slice(0,10),'2027-02-25');
 assert.equal(st.retention_hold,false);
 assert.equal(st.open_dispute,false);
 assert.equal(st.blueprint_deleted,false);
}

// 3. Hold toggle: short reason rejected; hold ON pauses auto-delete & blocks early purge; hold OFF resumes
{
 const {state,call}=makeMockDb();
 await assert.rejects(()=>privacyControls({
  path:'admin/commercial/privacy-hold',method:'POST',
  body:{client_id:CLIENT,hold:true,reason:'short'},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW
 }),/8–500/);

 const on=await privacyControls({
  path:'admin/commercial/privacy-hold',method:'POST',
  body:{client_id:CLIENT,hold:true,reason:'Customer asked us to save data for follow-on work'},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW
 });
 assert.equal(on.ok,true);
 assert.equal(on.retention_hold,true);
 assert.equal(on.action,'hold_on');
 assert.equal(state.client.retention_hold,true);
 assert.equal(state.events[0].action,'hold_on');

 // Early purge refused while manual hold is ON
 await assert.rejects(()=>privacyControls({
  path:'admin/commercial/privacy-purge-intake',method:'POST',
  body:{client_id:CLIENT},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW
 }),/Manual retention hold is active/);

 // Turn hold OFF
 const off=await privacyControls({
  path:'admin/commercial/privacy-hold',method:'POST',
  body:{client_id:CLIENT,hold:false,reason:'Follow-on window finished; resume auto-delete'},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW
 });
 assert.equal(off.ok,true);
 assert.equal(off.retention_hold,false);
 assert.equal(off.action,'hold_off');
 assert.equal(state.client.retention_hold,false);
 assert.equal(state.events[0].action,'hold_off');
}

// 4. Litigation Hold (open Stripe dispute) blocks both intake purge and Blueprint deletion
{
 const {call}=makeMockDb({openDispute:true});
 const st=await privacyControls({
  path:'admin/commercial/privacy-status',method:'GET',
  query:new URLSearchParams({client:CLIENT}),
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW
 });
 assert.equal(st.open_dispute,true);

 await assert.rejects(()=>privacyControls({
  path:'admin/commercial/privacy-purge-intake',method:'POST',
  body:{client_id:CLIENT},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW
 }),/Litigation Hold/);

 await assert.rejects(()=>privacyControls({
  path:'admin/commercial/privacy-delete-blueprint',method:'POST',
  body:{client_id:CLIENT,reason:'Customer emailed deletion request'},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW
 }),/Litigation Hold/);
}

// 5. Early intake purge runs spry_purge_intake, logs event, optionally sends clean email
{
 const {state,call,rpcCalls}=makeMockDb();
 const sent=[];
 const mockRequest=async(url,opts)=>{
  sent.push({url,body:JSON.parse(opts.body)});
  return {id:'em_purge_123'};
 };
 const res=await privacyControls({
  path:'admin/commercial/privacy-purge-intake',method:'POST',
  body:{client_id:CLIENT,reason:'Customer requested early intake deletion',send_email:true},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW,request:mockRequest
 });
 assert.equal(res.ok,true);
 assert.equal(res.purged,true);
 assert.equal(res.email_id,'em_purge_123');
 assert.deepEqual(rpcCalls[0],['spry_purge_intake',{p_client:CLIENT,p_dry_run:false}]);
 assert.equal(state.events[0].action,'purge_intake');
 assert.equal(state.events[0].email_id,'em_purge_123');
 assert.equal(sent.length,1);
 assert.equal(sent[0].body.reply_to,'hello@wekeepyouspry.com');
 assert.ok(sent[0].body.text.includes('https://wekeepyouspry.com/privacy'));
 assert.ok(!AI_VENDOR_RE.test(sent[0].body.subject+' '+sent[0].body.text),'Purge confirmation email must not disclose AI vendors');
}

// 6. Delivered Blueprint deletion preserves legal receipts & sends zero-AI-vendor confirmation email
{
 const {state,call,rpcCalls}=makeMockDb();
 const sent=[];
 const mockRequest=async(url,opts)=>{
  sent.push({url,body:JSON.parse(opts.body)});
  return {id:'em_delete_456'};
 };
 const res=await privacyControls({
  path:'admin/commercial/privacy-delete-blueprint',method:'POST',
  body:{client_id:CLIENT,reason:'Customer emailed formal deletion request'},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW,request:mockRequest
 });
 assert.equal(res.ok,true);
 assert.equal(res.deleted,true);
 assert.equal(res.preserved_legal_receipt,true);
 assert.equal(res.report_sha256,SHA);
 assert.equal(res.published_at,PUB_AT);
 assert.equal(res.email_id,'em_delete_456');
 assert.deepEqual(rpcCalls[0],['spry_delete_delivered_blueprint',{p_client:CLIENT,p_reason:'Customer emailed formal deletion request',p_actor:ACTOR}]);
 assert.equal(state.publication.report,'[Deleted at customer request]');
 assert.equal(state.publication.report_sha256,SHA);
 assert.equal(state.publication.published_at,PUB_AT);
 assert.equal(state.events[0].email_id,'em_delete_456');
 assert.equal(sent.length,1);
 assert.equal(sent[0].body.reply_to,'hello@wekeepyouspry.com');
 assert.ok(sent[0].body.text.includes('https://wekeepyouspry.com/privacy'));
 // The early delete sends the files_deleted words (server/files-deleted-email.mjs): the date, the saved copy is the only
 // copy, what is kept; no Blueprint text.
 assert.equal(sent[0].body.subject,'Your Blueprint files have been deleted');
 assert.match(sent[0].body.text,/As you asked/);
 assert.match(sent[0].body.text,/deleted from the live system on December 7, 2026; backup copies expire within 7 days\. The copy you saved is the only copy we can give you/);
 assert.match(sent[0].body.text,/record of your order with no contents/);
 assert.ok(!sent[0].body.text.includes('Full Blueprint text'),'no Blueprint text in the email');
 assert.ok(!AI_VENDOR_RE.test(sent[0].body.subject+' '+sent[0].body.text),'Blueprint deletion confirmation email must not disclose AI vendors');
 // Asking again: same receipt, nothing re-erased, no second email.
 const again=await privacyControls({
  path:'admin/commercial/privacy-delete-blueprint',method:'POST',
  body:{client_id:CLIENT,reason:'Customer emailed formal deletion request'},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW,request:mockRequest
 });
 assert.equal(again.deleted,true);
 assert.equal(sent.length,1,'a repeat delete sent a second email');
}

// 6b. A legal hold stops the early delete (as it stops the 14-day job): refused before the database, nothing sent.
{
 const {call,rpcCalls}=makeMockDb({client:{retention_hold:true}});
 const sent=[];
 await assert.rejects(()=>privacyControls({
  path:'admin/commercial/privacy-delete-blueprint',method:'POST',
  body:{client_id:CLIENT,reason:'Customer emailed formal deletion request'},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW,request:async(u,o)=>{sent.push(o);return {id:'x'};}
 }),/Legal hold/);
 assert.equal(rpcCalls.length,0,'the delete ran under a legal hold');
 assert.equal(sent.length,0);
}

// 6c. No readable deletion date: the files are still deleted, but no email goes out with a blank date.
{
 const {state,call}=makeMockDb();
 state.omitDeletedAt=true;
 const sent=[];
 const res=await privacyControls({
  path:'admin/commercial/privacy-delete-blueprint',method:'POST',
  body:{client_id:CLIENT,reason:'Customer emailed formal deletion request'},
  ownerRpc:allowOwner,call,env,user:{id:ACTOR},now:()=>NOW,request:async(u,o)=>{sent.push(o);return {id:'x'};}
 });
 assert.equal(res.deleted,true);
 assert.equal(sent.length,0,'an email went out without a deletion date');
 assert.match(res.email_warning,/could not be delivered/);
}

// 7. Direct confirmation email template check
for(const kind of ['purge_intake']){
 const mail=privacyConfirmationEmail(kind,{name:'Alex Buyer',publishedAt:PUB_AT,reportSha256:SHA});
 assert.ok(!AI_VENDOR_RE.test(mail.subject+' '+mail.text),`AI vendor disclosure found in ${kind} email`);
 assert.ok(mail.text.includes('hello@wekeepyouspry.com'));
 assert.ok(mail.text.includes('/privacy'));
}

// 8. UI status badge states
assert.equal(computePrivacyBadge({open_dispute:true}).label,'🔴 Litigation Hold (Open Dispute)');
assert.equal(computePrivacyBadge({blueprint_deleted:true}).label,'Blueprint Deleted');
assert.equal(computePrivacyBadge({retention_hold:true}).label,'Manual Hold ON (Saved)');
assert.equal(computePrivacyBadge({intake_purged_at:'2026-12-01T00:00:00Z'}).label,'Intake Purged');
assert.equal(computePrivacyBadge({auto_delete_at:'2027-02-25T18:00:00Z',days_remaining:80}).label,'Auto-delete in 80 days (2027-02-25)');

// 9. SQL & UI structural invariants
const sql=readFileSync('supabase/founder-privacy-controls.sql','utf8');
for(const marker of ['retention_hold','spry_privacy_deletion_events','spry_purge_intake','spry_delete_delivered_blueprint','Litigation Hold: cannot delete while a dispute is open','[Deleted at customer request]','spry.privacy_erasure']){
 assert.ok(sql.includes(marker),'SQL missing: '+marker);
}
const uiJs=readFileSync('assets/privacy-controls-founder.js','utf8');
assert.ok(!uiJs.includes('innerHTML'),'assets/privacy-controls-founder.js must not use innerHTML');
assert.ok(!/\bconfirm\s*\(/.test(uiJs),'assets/privacy-controls-founder.js must not call window.confirm()');
for(const label of ['Privacy & Auto-Delete','Save Data (Pause Auto-Delete)','Resume Auto-Delete','Purge Intake & Working Copies Now','Delete Delivered Blueprint (On Request)','Preserves legal, billing & SHA-256 receipts']){
 assert.ok(uiJs.includes(label),'UI missing expected label: '+label);
}

console.log('PRIVACY_CONTROLS_TEST_PASS hold toggle, litigation-hold refusal, early intake purge, delivered Blueprint deletion preserving legal receipts, zero AI-vendor disclosure, badge states & SQL/UI invariants passed.');
