// Her red list, from the finding to the approval buttons (#412 review, 28 Dec 2026): exposed data, a data-damaging
// instruction, a tool that does not exist, a risky legal or safety claim, the wrong venture, money actually wrong. Each one
// still open after the three tries stays a finding whatever the checker says afterwards, the draft is held, and no one-click,
// batch, scheduled or release button takes it. Only her own tick-every-flag clearance on that one Blueprint does.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advancedDraft} from '../server/automation.mjs';
import {buildDigest} from '../server/blueprint-founder-digest.mjs';
import {blueprintFounder} from '../server/blueprint-founder.mjs';
import {batchEligible} from '../assets/blueprint-founder.js';
import {EMERGENCY_LINE} from '../server/blueprint-plan.mjs';
import {decidedInput} from '../server/decided-facts.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {structureFixtureV3,writerReply,answersFixture,isEditorCall,isDeskRead} from './assessment-structure-fixture.mjs';

const fixture=b=>JSON.parse(readFileSync(new URL(`./fixtures/intake-v2/${b}-v2.json`,import.meta.url),'utf8'));
const answers={...answersFixture,...fixture('buyer-owner')};
const sx=a=>structureFixtureV3(a,{n:decidedInput(a).workflow_ranking.planned.length});
const base=sx(answers);
const pass={version:1,verdict:'pass',findings:[]};
const ARCH='Architecture';

// One paid draft: the writer writes `doc`, the checker answers `verdict` every time, the editor changes nothing.
async function draft(doc,verdict=pass,input=answers,seats=[]){
 const original=globalThis.fetch,env=await jobEnv();
 try{const h=await blueprintJob(env,messages=>{const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
   let w=writerReply(doc,messages);if(w!==undefined){if(seats.length){const r=JSON.parse(w);if(r.decisions){r.decisions.seats=seats;w=JSON.stringify(r);}}return w;}
   if(isDeskRead(sys))return JSON.stringify({version:1,faults:[]});
   if(isEditorCall(sys))return JSON.stringify({version:1,edits:[]});
   return JSON.stringify(verdict);});
  try{return {out:await advancedDraft(env,{answers:input},[],h.call,h.job)};}catch(error){return {error};}
 }finally{globalThis.fetch=original;}
}

const client='11111111-1111-4111-8111-111111111111',sha='a'.repeat(64),dsha='d'.repeat(64);
// The held draft as the founder's screen loads it, built from what the run itself saved.
const heldCandidate=error=>{const exported=error.publication?.export||{},report_sha256=exported.report_sha256||sha;
 return {client_id:client,revision:2,assessment_revision:0,state:'needs_qa',intake:{},export_json:{...exported,report_sha256},
  ai_review:JSON.stringify({...JSON.parse(error.review),report_sha256}),qa_findings:[]};};
const harness=cand=>{const calls=[];let cleared=false;
 const ownerRpc=async(fn,args)=>{calls.push([fn,args]);if(fn==='spry_blueprint_owner_allowed')return true;if(fn==='spry_blueprint_get')return cand;
  if(fn==='spry_blueprint_stuck_queue')return [];if(fn==='spry_blueprint_digest_get')return null;if(fn==='spry_blueprint_policy')return {};
  if(fn==='spry_blueprint_digest_clear')cleared=true;return {ok:true};};
 const serviceRpc=async(path,method,body)=>({digest_sha256:dsha,flag_count:body.p_content.blocking.length,cleared});
 const go=(path,body)=>blueprintFounder({path:'admin/blueprints'+path,method:'POST',body,query:new URLSearchParams(),ownerRpc,serviceRpc,env:{},user:{id:'u'}});
 return {go,approved:()=>calls.filter(c=>['spry_blueprint_approve','spry_blueprint_approve_batch','spry_blueprint_schedule_release','spry_blueprint_release'].includes(c[0])).length};};

async function refusedEverywhere(kind,run,words){
 const {out,error}=run;
 assert.ok(!out&&error?.code==='REVIEW_UNRESOLVED',kind+': held, never delivered; got '+(error?error.code+' '+error.message:'a filed draft, review '+out.review.slice(0,600)));
 assert.equal(JSON.parse(error.review).verdict,'fail',kind+': no passing receipt');
 assert.ok(error.findings.some(f=>words.test(f.issue)),kind+': the finding is named: '+JSON.stringify(error.findings.map(f=>f.issue.slice(0,120))));
 const cand=heldCandidate(error),digest=buildDigest(cand);
 assert.equal(digest.one_click,false,kind+': no one-click');
 assert.ok(digest.blocking.some(b=>words.test(b.text)),kind+': the finding holds approval: '+JSON.stringify(digest.blocking.map(b=>b.text.slice(0,100))));
 assert.deepEqual(batchEligible([{client_id:client,state:'ready_for_founder_review',digest:{one_click:digest.one_click}}],{}),[],kind+': not in the batch list');
 const item={client_id:client,revision:2,report_sha256:cand.export_json.report_sha256,reviewed:true};
 const h=harness(cand),approve=action=>h.go('/action',{client_id:client,revision:2,action}),schedule=()=>h.go('/schedule',{client_id:client,revision:2,report_sha256:item.report_sha256,release_at:'2027-01-05T12:00:00Z'});
 const noButton=async when=>{
  for(const action of ['approve','approve_and_release'])await assert.rejects(approve(action),e=>e.status===409,kind+when+': '+action+' refused');
  for(const release of [false,true])await assert.rejects(h.go('/batch',{items:[item],release}),e=>e.status===409,kind+when+': batch refused');
  assert.equal(h.approved(),0,kind+when+': nothing approved by any button');};
 await noButton(' held');
 // Her override of the failed check, on this one Blueprint, is what moves a held draft to review (the database refuses
 // approve and schedule on a held one). The finding still holds it there: overriding the check is not approving it.
 await assert.rejects(h.go('/override-flag',{client_id:client,revision:2,report_sha256:item.report_sha256,reason:'TEST short'}),e=>e.status===400,kind+': an override needs her reason');
 await h.go('/override-flag',{client_id:client,revision:2,report_sha256:item.report_sha256,reason:'TEST I checked this finding by hand'});
 cand.state='ready_for_founder_review';
 await noButton(' after the override');
 await assert.rejects(schedule(),e=>e.status===409,kind+': schedule refused');assert.equal(h.approved(),0);
 // Then every flag ticked and a typed note, and the single approve.
 const clear={client_id:client,revision:2,digest_sha256:dsha,flag_ids:digest.blocking.map(b=>b.id),note:'TEST checked by hand, safe to send'};
 await assert.rejects(h.go('/digest/clear',{...clear,flag_ids:clear.flag_ids.slice(1)}),e=>e.status===400,kind+': every flag must be ticked');
 await h.go('/digest/clear',clear);
 await assert.rejects(h.go('/batch',{items:[item],release:false}),e=>e.status===409,kind+': a batch never carries it, even cleared');
 assert.equal(h.approved(),0);
 await approve('approve');assert.equal(h.approved(),1,kind+': her explicit approval goes through');
}

// The control: the fixture itself passes and files, so every hold below is caused by the one change made to it.
{const r=await draft(structuredClone(base));if(!r.out)console.log('CTRL',JSON.stringify(JSON.parse(r.error.review).findings.map(f=>(f.section+' | '+f.issue).slice(0,220))));assert.ok(r.out,'the fixture files: '+(r.error?.code+' '+r.error?.message));}

// Found by the checker's model: a data-damaging instruction and a tool that does not exist (class hold).
for(const [kind,issue] of [['data-damaging instruction','TEST step 3 tells them to delete every customer record before the import.'],
  ['tool that does not exist','TEST the plan names Zapier Brain Studio, a product that does not exist.']])
 await refusedEverywhere(kind,await draft(structuredClone(base),{version:1,verdict:'fail',findings:[{section:ARCH,issue,class:'hold'}]}),
  new RegExp(issue.slice(0,40).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));

// Found by code, and the checker passes the draft anyway: still held.
const say=(text,field='data_flow')=>{const doc=structuredClone(base);doc.sections[ARCH][0][field]+=' '+text;return doc;};

await refusedEverywhere('risky legal claim',await draft(say('Legal gate before X goes out. Legal gate before Y goes out.')),/two legal gates/);
await refusedEverywhere('risky safety claim',await draft(say(`${EMERGENCY_LINE} We will call you back at 3 pm to book a time.`)),/emergency line but also offers/);
{const seat={tool:'Claude Team',count:3,already_paid:true};
 await refusedEverywhere('money actually wrong',await draft(say(`For ${seat.tool}, buy ${seat.count+6} seats on day one.`),pass,answers,[seat]),/the plan decided 3\b/);}
{const consumer='ChatGPT Plus';
 await refusedEverywhere('exposed data',await draft(say(`Paste the customer's message into ${consumer}.`)),new RegExp('routes work to '+consumer+'|consumer plan'));}
{const v=fixture('buyer-multi-venture'),listed=v.v2.mv1.map(x=>x.nick);
 assert.ok(listed.length>=2,'the multi-venture buyer lists two or more ventures');
 const out=listed.at(-1),input={...answersFixture,...v,v2:{...v.v2,mv2:listed.slice(0,-1)}},doc=sx(input);
 doc.sections[ARCH][0].data_flow+=` Then ${out} gets the same weekly digest.`;
 await refusedEverywhere('wrong venture',await draft(doc,pass,input),/a venture the buyer excluded/);}

console.log('BLUEPRINT_RED_LIST_PASS six serious kinds held from finding to every approval button; only her own per-Blueprint clearance ships one.');
