import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {profiles,profileById,profileAnswers,releaseProfiles} from './activation/p0-quality-profiles.mjs';
import {inspectReport,inspectActualReceipt,inspectUsage,reviewTemplate,verifyReview,verifySuite,rubric} from './activation/p0-quality-rubric.mjs';
import {limits} from '../server/assessment-research.mjs';
import {missingIntake} from '../assets/assessment-questions.js';
import {discoveryPlan} from '../server/assessment-research.mjs';
import {createLocalAcceptanceEnvironment,checkoutReady,isLocalAcceptance} from '../server/checkout-mode.mjs';
const dir=mkdtempSync(join(tmpdir(),'wkys-quality-test-'));
const sha=x=>createHash('sha256').update(x).digest('hex');
try{
 assert.equal(profiles.length,5);assert.equal(rubric.length,7);assert.throws(()=>profileById('unknown'));
 const run=spawnSync(process.execPath,['scripts/blueprint-sample-acceptance.mjs',dir,'--role-profiles'],{encoding:'utf8',timeout:20000});assert.equal(run.status,0,run.stderr);
 const receipts=JSON.parse(readFileSync(join(dir,'receipt.json')));assert.ok(receipts.every(r=>r.live_ai===false&&r.commercial_acceptance===false));
 const proofs=[];for(const p of profiles){const answers=profileAnswers(p);assert.deepEqual(missingIntake(answers),[]);assert.ok(discoveryPlan(answers).candidates.length>=1);const doc=JSON.parse(readFileSync(join(dir,p.id,'blueprint.json')));const checked=inspectReport(doc,answers,[]);
  // A report may hold one source per priced tool (15), not the old three: at the limit the count passes and the next check speaks.
  assert.throws(()=>inspectReport(doc,answers,Array(limits.vendors+1).fill({})),/more sources than one report may hold/);assert.throws(()=>inspectReport(doc,answers,Array(limits.vendors).fill({})),e=>!/more sources than/.test(e.message));assert.equal(limits.vendors,15);
  assert.equal(checked.scenarios,3);assert.equal(checked.sourceCount,0);assert.throws(()=>inspectReport({...doc,report:doc.report+'tampered'},answers,[]));assert.throws(()=>inspectReport({...doc,financial_model:{...doc.financial_model,status:'invalid'}},answers,[]));assert.throws(()=>inspectReport(doc,profileAnswers(profiles.find(x=>x.id!==p.id)),[]));assert.throws(()=>inspectActualReceipt(join(dir,'receipt.json'),'a'.repeat(64)));proofs.push({profileId:p.id,sourceSha256:'a'.repeat(64),manifestSha256:'b'.repeat(64),runId:sha(p.id).slice(0,24),receiptSha256:sha('mock receipt '+p.id),reportSha256:doc.report_sha256,report:doc,reservedMicrousd:100,approvedMicrousd:200});}
 // The suite is judged on her eleven buyer types (10 Dec 2026), not the five sample companies: the sample reports stand in
 // for each buyer type's run so aggregation is exercised on the real required set.
 assert.deepEqual(releaseProfiles.map(p=>p.buyer).sort(),['ai_leader','champion','combined','division','functional','individual','multi_venture','owner','pe','solo','technology']);
 assert.throws(()=>verifySuite(proofs,proofs.map(p=>({profileId:p.profileId})),1000),'the five sample companies no longer make a release suite');
 proofs.splice(0,proofs.length,...releaseProfiles.map((rp,i)=>({...proofs[i%proofs.length],profileId:rp.id,runId:sha(rp.id).slice(0,24),receiptSha256:sha('mock receipt '+rp.id),reportSha256:sha('mock report '+rp.id)})));
 const cap=proofs.reduce((n,p)=>n+p.approvedMicrousd,0); // the eleven runs' approved total, exactly
 // Synthetic in-memory review records exercise aggregation only; never written as actual acceptance.
 const review=proofs.map(p=>({...reviewTemplate(p),reviewer:'MOCK TEST REVIEWER',reviewedAt:'2026-01-01T00:00:00Z',independentReviewAttested:true,criteria:rubric.map(c=>({id:c.id,score:2,reportQuote:p.report.report.slice(0,30),observation:'Mock test observation, not an actual quality judgment.'}))}));
 assert.throws(()=>verifyReview(proofs[0],reviewTemplate(proofs[0])));assert.throws(()=>verifyReview(proofs[0],review[1]));assert.throws(()=>verifyReview(proofs[0],{...review[0],criteria:review[0].criteria.map(c=>({...c,reportQuote:'Not a real report quotation'}))}));assert.equal(verifySuite(proofs,review,cap).passed,true);assert.equal(verifySuite(proofs,[{...review[0],criticalFindings:['Mock critical finding']},...review.slice(1)],cap).passed,false);assert.equal(verifySuite(proofs,[{...review[0],criteria:review[0].criteria.map((c,i)=>({...c,score:i===0?1:2}))},...review.slice(1)],cap).passed,false);assert.throws(()=>verifySuite(proofs,review,cap-1));assert.throws(()=>verifySuite([proofs[0],...proofs.slice(0,4)],review,cap));assert.throws(()=>verifySuite(proofs.slice(0,4),review.slice(0,4),cap));assert.throws(()=>verifySuite([{...proofs[0],sourceSha256:'c'.repeat(64)},...proofs.slice(1)],review,cap));
 // The Blueprint path's reservations (shape of a real Claude-writes / Gemini-checks run): accepted; OpenAI, Claude
 // checking itself, no independent pass on the published hash, or an owner-QA count that disagrees: refused.
 {const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0'),h='e'.repeat(64);
  const row=(i,provider,purpose,model)=>({id:id(i),provider,purpose,model,receipt_state:'received',reserved_microusd:1000,input_reported:10,output_reported:10});
  const usage=[row(1,'anthropic','generation','claude-opus-5-5'),row(2,'anthropic','generation_part','claude-opus-5-5'),row(3,'gemini','draft_review','gemini-3.1-pro-preview'),row(4,'gemini','publication_review','gemini-3.1-pro-preview'),row(5,'gemini','publication_review','gemini-3.1-pro-preview'),row(6,'firecrawl','assessment_research','firecrawl')];
  const rv=(i,purpose,verdict='pass')=>({id:id(i),purpose,model:'gemini-3.1-pro-preview',report_sha256:h,verdict:{version:1,verdict,findings:[]}});
  const reviews=[rv(3,'draft_review'),rv(4,'publication_review'),rv(5,'publication_review')];
  const step={calls:5,claude_generation:1,owner_qa:2,researchCalls:1,reserved:6000};const caps={combinedMicrousd:60000000,researchMicrousd:30000};
  const ok=x=>inspectUsage({usage,reviews,step,caps,finalHash:h,sourceCount:1,...x});
  assert.equal(ok({}).aiCalls,5);
  assert.throws(()=>ok({usage:usage.map((u,i)=>i===1?{...u,provider:'openai'}:u)}),/outside the writer and checker/);
  assert.throws(()=>ok({usage:usage.map((u,i)=>i===2?{...u,provider:'anthropic'}:u)}),/outside writing/);
  assert.throws(()=>ok({reviews:reviews.map((v,i)=>i===0?{...v,report_sha256:'d'.repeat(64)}:v)}),/one passing independent review/);
  assert.throws(()=>ok({finalHash:'f'.repeat(64)}),/one passing independent review/);
  assert.throws(()=>ok({step:{...step,owner_qa:1}}),/owner QA/);
  assert.throws(()=>ok({step:{...step,claude_generation:2}}),/generation count/);}
 const cfg={backend:'http://127.0.0.1:54321',origin:'http://127.0.0.1:8788',publishableKey:'sb_publishable_fixture',serviceKey:'local-service',stripeSecret:'sk_test_fixture',webhookSecret:'whsec_fixture',runId:'a'.repeat(24),rateToken:'a'.repeat(64),ai:{key:'sk-'+'a'.repeat(25),model:'fixture-model'},research:{key:'fc-'+'b'.repeat(20)}};assert.throws(()=>createLocalAcceptanceEnvironment({...cfg,ai:null}));assert.throws(()=>createLocalAcceptanceEnvironment({...cfg,research:{key:'bad'}}));assert.throws(()=>createLocalAcceptanceEnvironment({...cfg,backend:'https://fixture.supabase.co'}));const local=createLocalAcceptanceEnvironment(cfg);assert.ok(isLocalAcceptance(local));assert.equal(local.SPRY_FIRECRAWL_KEY,cfg.research.key);assert.equal(local.SPRY_BRAVE_KEY,undefined);assert.equal(local.SPRY_DYNAMIC_VENDOR_RETRIEVAL_ENABLED,undefined);assert.equal(checkoutReady({...local}),false);assert.equal(createLocalAcceptanceEnvironment({...cfg,research:null}).SPRY_FIRECRAWL_KEY,undefined);
 const plan=spawnSync(process.execPath,['scripts/p0-local-payment-acceptance.mjs','--plan'],{encoding:'utf8'});assert.equal(plan.status,0);assert.equal(JSON.parse(plan.stdout).qualityProfiles.length,5);const bad=spawnSync(process.execPath,['scripts/p0-local-payment-acceptance.mjs','--run','--fulfillment','--profile','unknown'],{encoding:'utf8',env:{PATH:process.env.PATH}});assert.notEqual(bad.status,0);
 console.log('P0.4 quality regression: five synthetic sample profiles, release suite on the eleven buyer types, exact canonical report and financial checks, invalid evidence rejection, review and suite fail-closed behavior, local research capability isolation passed; no actual AI/provider calls.');
}finally{rmSync(dir,{recursive:true,force:true});}
