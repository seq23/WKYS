// Her red list, from the finding to the approval buttons (#412 review, 28 Dec 2026): exposed data, a data-damaging
// instruction, a tool that does not exist, a risky legal or safety claim, the wrong venture, money actually wrong. Each one
// still open after the three tries stays a finding whatever the checker says afterwards, the draft is held, and no one-click,
// batch, scheduled or release button takes it. Only her own tick-every-flag clearance on that one Blueprint does.
// A match only code made (a word, a number) is red only when the checker's model read the passage and said so: unconfirmed,
// it is a founder note and the Blueprint ships.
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

// The places code asked the checker to read, from the request it was sent.
const asked=messages=>{try{return JSON.parse(messages.find(m=>m.role==='user').content).red_claims||[];}catch{return [];}};
// One paid draft: the writer writes `doc`, the checker answers `verdict` every time, the editor makes `edits`. `said` is
// the checker's reading of each place code asked about ('yes', 'no', 'unsure'); null is a reply that reads none of them.
const reads=[];
async function draft(doc,verdict=pass,input=answers,seats=[],said=()=>'yes',edits=[]){
 reads.length=0;
 const original=globalThis.fetch,env=await jobEnv();
 try{const h=await blueprintJob(env,messages=>{const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
   let w=writerReply(doc,messages);if(w!==undefined){if(seats.length){const r=JSON.parse(w);if(r.decisions){r.decisions.seats=seats;w=JSON.stringify(r);}}return w;}
   if(isDeskRead(sys))return JSON.stringify({version:1,faults:[]});
   if(isEditorCall(sys))return JSON.stringify({version:1,edits});
   const claims=asked(messages);if(claims.length)reads.push(claims);
   return JSON.stringify(claims.length&&said?{...verdict,red_claims:claims.map(c=>({id:c.id,on_red_list:said(c,reads.length)}))}:verdict);});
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
 await refusedEverywhere('exposed data',await draft(say(`Paste customer text into ${consumer}.`)),new RegExp('routes work to '+consumer+'|consumer plan'));}
{const v=fixture('buyer-multi-venture'),listed=v.v2.mv1.map(x=>x.nick);
 assert.ok(listed.length>=2,'the multi-venture buyer lists two or more ventures');
 const out=listed.at(-1),input={...answersFixture,...v,v2:{...v.v2,mv2:listed.slice(0,-1)}},doc=sx(input);
 doc.sections[ARCH][0].data_flow+=` Then ${out} gets the same weekly digest.`;
 await refusedEverywhere('wrong venture',await draft(doc,pass,input),/a venture the buyer excluded/);}

// A code match the checker read as harmless, or could not judge: the Blueprint ships and the founder is told.
async function ships(kind,run,words,told){
 const {out,error}=run;
 assert.ok(out,kind+': ships; got '+(error?.code+' '+JSON.stringify(error?.findings?.map(f=>f.issue.slice(0,160)))));
 assert.ok(reads.some(claims=>claims.some(c=>words.test(c.claim))),kind+': code did match it and the checker was asked, so the read is what decided');
 const review=JSON.parse(out.review);
 assert.equal(review.verdict,'pass',kind);
 assert.ok(review.code_only?.some(f=>words.test(f.issue)),kind+': recorded as a code-only match');
 const flag=review.flagged?.find(f=>words.test(f.issue));
 assert.ok(flag&&flag.issue.includes('Matched by code only: '+told),kind+': the founder is told why it is only a flag: '+flag?.issue);
 const digest=buildDigest(heldCandidate(out));
 assert.deepEqual(digest.blocking.filter(b=>words.test(b.text)).map(b=>b.kind+' '+b.text.slice(0,120)),[],kind+': nothing about it holds approval');
 assert.ok(digest.flags?.some(f=>words.test(f.text))||JSON.stringify(digest).includes('Matched by code only'),kind+': the digest shows the flag');
}
const NOT_RED='the checker model read it and did not find it on the red list',plus=/routes work to ChatGPT Plus|consumer plan/,seatsWrong=/the plan decided 5\b/,no=()=>'no';
const five=[{tool:'Claude Team',count:5,already_paid:true}];
for(const [kind,text,words,seats] of [
 ['a ban','Never paste customer text into ChatGPT Plus.',plus,[]],
 ['a split count','For Claude Team, buy 2 seats on day one, then the other 3 in week two.',seatsWrong,five],
 ['a second ban','Do not use a personal ChatGPT Plus account for customer messages; use the approved tool.',plus,[]],
 ['counts that add up','Claude Team: 4 seats for the office and 1 seat for the field lead.',seatsWrong,five],
 ['the buyer\'s own rule quoted','Your rule says "no customer names in ChatGPT Plus", and every step here keeps it.',plus,[]]])
 await ships(kind,await draft(say(text),pass,answers,seats,no),words,NOT_RED);
{const text='Paste customer text into ChatGPT Plus.';
 // Never answered: asked once more, then held. Nobody read it, so it is not a small difference.
 await refusedEverywhere('no model reading',await draft(say(text),pass,answers,[],null),plus);
 assert.ok(reads.length>=2,'a silent reply is asked about once more: '+reads.length);
 // Silent once, then answered: the second answer decides, either way.
 await ships('silent, then read as harmless',await draft(say(text),pass,answers,[],(c,n)=>n===1?'':'no'),plus,NOT_RED);
 assert.equal(reads.length,2,'one more question, not a new round');
 await refusedEverywhere('silent, then confirmed',await draft(say(text),pass,answers,[],(c,n)=>n===1?'':'yes'),plus);
 await ships('the checker unsure',await draft(say(text),pass,answers,[],()=>'unsure'),plus,'the checker model could not tell whether it is on the red list');
 // Confirmed once, it stays red while the passage is unchanged, whatever a later read says.
 // The editor changes another section, so there is a second read of the same passage.
 const other='Learning curriculum',doc=say(text),elsewhere=[{at:other+'#1',field:'success',value:doc.sections[other][0].success+' The owner checks it once.'}];
 const later=await draft(doc,{version:1,verdict:'fail',findings:[{section:other,issue:'TEST the success measure names no owner.'}]},answers,[],(c,n)=>n===1?'yes':'no',elsewhere);
 assert.ok(reads.length>1,'the draft is read more than once: '+reads.length);
 assert.ok(!later.out&&later.error?.findings.some(f=>plus.test(f.issue)),'confirmed once, still held: '+(later.out?later.out.review.slice(0,600):JSON.stringify(later.error?.findings)));
 assert.ok(!JSON.parse(later.error.review).code_only?.some(f=>plus.test(f.issue)));}

console.log('BLUEPRINT_RED_LIST_PASS six serious kinds held from finding to every approval button; only her own per-Blueprint clearance ships one; a code match the checker did not confirm ships with a founder flag.');
