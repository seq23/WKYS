// Paid TEST batch on ab3ffb2 (11 Dec 2026, $11.62, 11 of 11 lost). Each finding, reproduced through the real code path
// from the saved outputs (~/Work/wkys-test-blueprints/2026-12-05/attempts/on-ab3ffb2, synthetic TEST buyers only).
import assert from 'node:assert/strict';
import {createLocalAcceptanceEnvironment,acceptanceRoute} from '../server/checkout-mode.mjs';
import {onRequest} from '../functions/api/funnel/[[path]].js';
import {ownerQaWithRepair,REGENERATIONS_PER_REVISION} from './e2e/owner-proposal.mjs';
import {providerStop,CREDIT_STOP_EXIT} from './e2e/provider-stop.mjs';
import {assessmentModel} from '../server/assessment-metering.mjs';
import {plainReason} from '../server/blueprint-urgent.mjs';
import {writeBlueprint} from '../server/blueprint-writer.mjs';
import {fixtureApproved} from './assessment-structure-fixture.mjs';
import {reviewReport} from '../server/assessment-review.mjs';
import {scopePolicy,BOUNDARY_FIELDS} from '../server/assessment-scope.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {answersFixture,structureFixtureV3,writerReply} from './assessment-structure-fixture.mjs';

// p1 solo: the owner-QA repair round called admin/blueprints/regenerate and the isolated acceptance stack answered 404
// "Unavailable in isolated checkout acceptance." The stack now opens it beside qa and edit, as production's owner has it.
{const origin='http://127.0.0.1:8788',run='c'.repeat(24);
 const base={backend:'http://127.0.0.1:54321',origin,publishableKey:'fixture-publishable',serviceKey:'fixture-service',stripeSecret:'sk_test_fixture',webhookSecret:'whsec_fixture',runId:run,rateToken:'x'.repeat(32)};
 const withAI=createLocalAcceptanceEnvironment({...base,ai:{key:'sk-'+'a'.repeat(25),model:'test-model'}}),noAI=createLocalAcceptanceEnvironment(base);
 assert.equal(acceptanceRoute(withAI,'admin/blueprints/regenerate','POST',origin),true,'repair round route open on the paid acceptance stack');
 assert.equal(acceptanceRoute(noAI,'admin/blueprints/regenerate','POST',origin),false,'closed without an AI key');
 assert.equal(acceptanceRoute(withAI,'admin/blueprints/regenerate','POST','https://wekeepyouspry.com'),false,'closed from another origin');
 assert.equal(acceptanceRoute(withAI,'admin/blueprints/regenerate','GET',origin),false,'POST only');
 // The real route: the request reaches the owner check (no token: refused as unauthenticated), never the acceptance 404.
 const original=globalThis.fetch;globalThis.fetch=async()=>Response.json({},{status:401});
 try{const r=await onRequest({request:new Request(origin+'/api/funnel/admin/blueprints/regenerate',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}),env:withAI,params:{path:['admin','blueprints','regenerate']},waitUntil:()=>{}});
  const body=await r.json();assert.ok(!/isolated checkout acceptance/.test(body.error||''),'regenerate refused by the acceptance gate: '+r.status+' '+body.error);assert.notEqual(r.status,404);}
 finally{globalThis.fetch=original;}}

// p1 edge: the database allows two editorial regenerations per assessment revision. Three named sections regenerate the
// first two (finding order); the third is judged by QA, never sent as a request the database refuses mid-run.
{const posts=[],editable=new Set(['Architecture','Cost assumptions','Security and permissions']);
 const findings=[...editable].map(section=>({section,issue:'Fix the '+section+' record that names the wrong owner.'}));let q=0;
 const post=async(route,body)=>{posts.push([route,body]);if(route==='qa')return q++?{ok:true}:{ok:false,findings};if(route==='regenerate')return {proposed_sections:{}};return {revision:{revision:body.revision+1}};};
 const r=await ownerQaWithRepair(post,{client:'c',rev:2,editable});
 assert.equal(REGENERATIONS_PER_REVISION,2);
 assert.deepEqual(r.repaired,['Architecture','Cost assumptions']);assert.equal(posts.filter(p=>p[0]==='regenerate').length,2);assert.equal(r.qa.ok,true);}

// p3-p11: Anthropic answered 400 "Your credit balance is too low" and the job ended as the generic MODEL_PROVIDER_REJECTED,
// so the batch ran nine more paid buyers into it. A credit refusal is its own code, never retried, named to the founder.
{const jenv=await jobEnv(),original=globalThis.fetch;
 const cases=[
  ['400 credit balance',400,{type:'error',error:{type:'invalid_request_error',message:'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.'}},'PROVIDER_CREDIT_EXHAUSTED'],
  ['402 billing_error',402,{type:'error',error:{type:'billing_error',message:'Billing problem.'}},'PROVIDER_CREDIT_EXHAUSTED'],
  ['400 other refusal',400,{type:'error',error:{type:'invalid_request_error',message:'max_tokens: too large'}},'MODEL_PROVIDER_REJECTED'],
  ['401 bad key',401,{type:'error',error:{type:'authentication_error',message:'invalid x-api-key'}},'MODEL_PROVIDER_REJECTED']];
 try{const h=await blueprintJob(jenv,()=>'{}');
  for(const [name,status,body,code] of cases){
   globalThis.fetch=async url=>{if(new URL(url).origin==='https://api.anthropic.com')return Response.json(body,{status});throw Error('unexpected '+url);};
   const e=await assessmentModel(jenv,h.call,[{role:'system',content:'s'},{role:'user',content:'u'}],{purpose:'generation',job:h.job}).catch(x=>x);
   assert.equal(e?.code,code,name);assert.equal(e.retryable,false,name+': never retried');assert.equal(e.upstream_transient,false,name+': no fallback');}
 }finally{globalThis.fetch=original;}
 const reason=plainReason({error_code:'PROVIDER_CREDIT_EXHAUSTED'});
 assert.notEqual(reason,plainReason({error_code:'MODEL_PROVIDER_REJECTED'}));assert.ok(!/stopped with code/.test(reason),'the founder gets the plain reason');assert.match(reason,/credit/i);
 // The acceptance run turns it into one NAMED STOP and exit 4 (scripts/p0-local-payment-acceptance.mjs; batch-11.sh stops on it).
 const stop=providerStop('Check failed: Blueprint job not done: failed PROVIDER_CREDIT_EXHAUSTED attempts=1 history=PROVIDER_CREDIT_EXHAUSTED');
 assert.equal(stop?.code,CREDIT_STOP_EXIT);assert.match(stop.line,/^NAMED STOP PROVIDER_CREDIT_EXHAUSTED\b/);
 assert.equal(providerStop('owner QA: Provider request failed (400): AI provider credit balance exhausted.')?.code,CREDIT_STOP_EXIT,'owner routes name it too');
 assert.equal(providerStop('Check failed: Blueprint job not done: failed MODEL_PROVIDER_REJECTED attempts=1'),null,'other refusals are not a credit stop');
 assert.equal(providerStop(undefined),null);}

// p2 owner: a complete workflow part came back inside a ```json fence, was refused as invalid JSON and rewritten, which
// used the attempt's repair allowance before the review; the review finding then had no repair left (REVIEW_UNRESOLVED).
{const a={...answersFixture,automation_scope:'business'},good=structureFixtureV3(a);let fenced=0;const purposes=[];
 const run=async(messages,purpose)=>{purposes.push(purpose);const w=writerReply(good,messages);
  if(purpose==='generation_part'&&/WORKFLOW CALL:/.test(messages[0].content)&&!fenced++)return '```json\n'+w+'\n```';return w;};
 const approved=fixtureApproved(good,a);
 const out=await writeBlueprint(run,' RULES',JSON.stringify({answers:a}),{left:1},{retryDelayMs:0,approved});
 assert.equal(fenced,1,'a part was fenced');assert.equal(out.repairs,0,'a fenced reply is read, never rewritten');assert.ok(!purposes.includes('repair'));
 const bare=structuredClone(JSON.parse(out.raw));assert.ok(bare.sections.Architecture.length>0);
 await assert.rejects(writeBlueprint(async(m,p)=>{const w=writerReply(good,m);return /OVERVIEW CALL:/.test(m[0].content)?'```json\n'+w+'\n```\n```':w;},' RULES',JSON.stringify({answers:a}),{left:0},{approved}),/Invalid JSON/,'two fences are not one object');}

// p2 owner: the checker failed the Blueprint because "payroll and HR files" appeared in nine sections, most of them each
// tool's own data rule. The checker and the writer both read those fields as required safety rules, never repetition.
{let system='';
 await reviewReport(async m=>{system=m[0].content;return JSON.stringify({version:1,verdict:'pass',findings:[]});},answersFixture,'# Report\n\n'+'x'.repeat(200),[]).catch(()=>{});
 assert.ok(system.length>0,'the checker was called');
 for(const f of BOUNDARY_FIELDS){assert.ok(system.includes(f),'checker reads '+f+' as a required data rule');assert.ok(scopePolicy({automation_scope:'business'}).includes(f),'writer keeps '+f);}}
console.log('paid-batch-ab3ffb2 tests passed');
