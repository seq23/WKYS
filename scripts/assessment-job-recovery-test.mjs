import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OLD} from '../server/review-storage.mjs';
import {AssessmentJobError,jsonbText,fitFindings,executeAssessmentJob,enqueueAssessment,classifyModelFailure,admissionCode} from '../server/assessment-jobs.mjs';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';
import {advancedDraft,tick} from '../server/automation.mjs';
import {HttpError} from '../server/funnel.mjs';
import {launchAdmin} from '../server/launch.mjs';
import {structureFixtureV3,writerReply,answersFixture} from './assessment-structure-fixture.mjs';
const job={id:'11111111-1111-4111-8111-111111111111',lease_id:'22222222-2222-4222-8222-222222222222',reserved_microusd:0,kind:'assessment_draft',dedupe_key:'draft-v2:workspace'};
const env={SPRY_AI_KEY:'fixture-long-token',SPRY_AI_MODEL:'fixture',SPRY_REVIEW_MODEL:'fixture-review'};
let receipts=[],begin=true,resultState='done',reserve=true,providerCalls=0,reservations=0;
const call=async(path,method,b)=>{
 if(path.startsWith('/rest/v1/spry_ai_model_roles?'))return []; // No dashboard role: retain legacy OpenAI fixture.
 if(path.endsWith('/spry_scan_jobs'))return null;
 if(path.endsWith('/spry_claim_job'))return [job];
 if(path.endsWith('/spry_begin_assessment_job')){assert.deepEqual(b,{p_job:job.id,p_lease:job.lease_id});return begin?{answers:answersFixture}:null;}
 if(path.endsWith('/spry_finish_and_publish_assessment')){assert.equal(b.p_lease,job.lease_id);receipts.push({...b,p_outcome:'done'});return resultState;}
 if(path.endsWith('/spry_finish_assessment_job')){assert.equal(b.p_lease,job.lease_id);receipts.push(b);return resultState;}
 if(path.endsWith('/spry_save_assessment_research'))return '55555555-5555-4555-8555-555555555555';
 // Writer resume (supabase/blueprint-writer-resume.sql): nothing saved yet; every step saves.
 if(path.endsWith('/spry_writer_checkpoint'))return {};
 if(path.endsWith('/spry_save_writer_step'))return true;
 if(path.endsWith('/spry_record_assessment_usage'))return true;
 if(path.endsWith('/spry_record_bound_publication_review'))return b.p_id;
 if(path.endsWith('/spry_reserve_assessment_provider')){assert.equal(b.p_job,job.id);assert.equal(b.p_lease,job.lease_id);assert.equal(b.p_output,6000);reservations++;return reserve?'44444444-4444-4444-8444-444444444444':null;}
 throw Error(path);
};
const original=globalThis.fetch;
try{
 const pass={version:1,verdict:'pass',findings:[]};const doc=structureFixtureV3(answersFixture);
 // The split writer: one shared call and one workflow part, then the independent review.
 globalThis.fetch=async(u,o)=>{++providerCalls;return Response.json({usage:{prompt_tokens:100,completion_tokens:50},choices:[{finish_reason:'stop',message:{content:writerReply(doc,JSON.parse(o.body).messages)??JSON.stringify(pass)}}]});};
 assert.equal((await tick(env,call)).state,'done');assert.equal(providerCalls,8);assert.equal(reservations,8);assert.equal(receipts.at(-1).p_outcome,'done');assert.equal(JSON.parse(receipts.at(-1).p_review).verdict,'pass'); // 8 = shared + part + growth (v7 PD21) + finishing writer call (elevation 6 Dec 2026) + three desk readers + review
 resultState='queued';globalThis.fetch=async()=>{providerCalls++;return Response.json({}, {status:429});};
 assert.equal((await tick(env,call)).state,'queued');assert.equal(receipts.at(-1).p_outcome,'retry');assert.equal(receipts.at(-1).p_code,'MODEL_TRANSIENT');
 resultState='failed';globalThis.fetch=async()=>Response.json({}, {status:401});await tick(env,call);assert.equal(receipts.at(-1).p_code,'MODEL_PROVIDER_REJECTED');assert.equal(receipts.at(-1).p_outcome,'failed');
 reserve=false;const before=providerCalls;await tick(env,call);assert.equal(providerCalls,before);assert.equal(receipts.at(-1).p_code,'BUDGET_OR_LEASE_BLOCKED');
 reserve=true;providerCalls=0;const finding={section:'Global',issue:'Material claims require independent verification'};globalThis.fetch=async(u,o)=>{++providerCalls;return Response.json({usage:{prompt_tokens:100,completion_tokens:50},choices:[{finish_reason:'stop',message:{content:writerReply(doc,JSON.parse(o.body).messages)??JSON.stringify({version:1,verdict:'fail',findings:[finding]})}}]});};
 await tick(env,call);assert.equal(providerCalls,9);assert.equal(receipts.at(-1).p_code,'REVIEW_UNRESOLVED');assert.deepEqual(receipts.at(-1).p_findings,[finding]);assert.ok(typeof receipts.at(-1).p_report==='string'&&receipts.at(-1).p_report.length>=100,'Global finding preserves full draft for founder review');
 begin=false;resultState='skipped';await tick(env,call);assert.equal(receipts.at(-1).p_outcome,'skipped');assert.equal(providerCalls,9); // unchanged: a skipped job calls no model
 // A draft our own admission rules refuse names the rule (fixed code, no model text), never a catch-all.
 begin=true;resultState='failed';await executeAssessmentJob(env,call,job,async()=>{throw new HttpError(502,'Structured assessment: Invalid text: Executive summary / unknowns_or_assumptions');});assert.equal(receipts.at(-1).p_code,'STRUCTURE_INVALID_TEXT_EXECUTIVE_SUMMARY_UNKNOWNS_OR_ASSUMPTIONS');assert.equal(receipts.at(-1).p_outcome,'failed');
 assert.equal(admissionCode(new HttpError(502,'Assessment QA DEPENDENCY_CYCLE: W1')),'QA_DEPENDENCY_CYCLE');assert.equal(admissionCode(new HttpError(502,'Structured assessment: Four-way BUY / CONFIGURE / BUILD / HYBRID analysis required.')),'STRUCTURE_FOUR_WAY_BUY_CONFIGURE_BUILD_HYBRID_ANALYSIS_REQUIRED');assert.equal(admissionCode(new TypeError('secret text')),'PROCESSING_TYPEERROR');assert.equal(admissionCode(new Error('x')),'QUALITY_OR_PROCESSING_FAILURE');assert.equal(admissionCode(new HttpError(502,'Provider request failed (400).')),'BACKEND_REJECTED_400');assert.equal(admissionCode(new HttpError(502,'Independent review receipt could not be recorded.')),'REVIEW_RECEIPT_REJECTED');assert.equal(admissionCode(new HttpError(502,'Assessment report failed deterministic publication checks.')),'PUBLICATION_CHECKS_FAILED');for(const [m,c] of [['Assessment review returned invalid JSON.','REVIEW_INVALID_JSON'],['Invalid assessment review contract.','REVIEW_INVALID_CONTRACT'],['Invalid assessment review finding.','REVIEW_INVALID_FINDING'],['Inconsistent assessment review verdict.','REVIEW_INCONSISTENT_VERDICT'],['Duplicate assessment review finding.','REVIEW_DUPLICATE_FINDING'],['Invalid assessment review size.','REVIEW_INVALID_SIZE']])assert.equal(admissionCode(new HttpError(502,m)),c,m);assert.equal(admissionCode(new HttpError(502,'secret model text')),'QUALITY_OR_PROCESSING_FAILURE');
 // Paid TEST attempt 2 (5 Dec 2026): an evidence refusal reached the founder as the catch-all. Our fixed sentences now name it;
 // anything carrying quotes, digits or colons (possible model text or values) still collapses.
 begin=true;resultState='failed';await executeAssessmentJob(env,call,job,async()=>{throw new HttpError(502,'Unsupported capability evidence.');});assert.equal(receipts.at(-1).p_code,'UNSUPPORTED_CAPABILITY_EVIDENCE');assert.equal(receipts.at(-1).p_outcome,'failed');
 for(const [m,c] of [['Assessment QA structure or evidence invalid.','ASSESSMENT_QA_STRUCTURE_OR_EVIDENCE_INVALID'],['Unsupported assessment cost evidence or vendor mismatch.','UNSUPPORTED_ASSESSMENT_COST_EVIDENCE_OR_VENDOR_MISMATCH'],['Unsupported assessment cost evidence or vendor mismatch: Cost assumptions recurring_cost W1 must be a supplied price line of E1 times the seat count, for a vendor the plan uses.','COST_EVIDENCE_MISMATCH_RECURRING_COST'],['Unsupported assessment cost evidence or vendor mismatch: Cost assumptions setup_cost W2 must be a supplied price line of E2 times the seat count, for a vendor the plan uses.','COST_EVIDENCE_MISMATCH_SETUP_COST'],])assert.equal(admissionCode(new HttpError(502,m)),c,m);
 // Paid TEST p1 on b4cdbc9 (11 Dec 2026): a refusal of ours is never the catch-all; it is named by its own leading words,
 // and a quoted text, a number or anything after a colon never rides in the code.
 for(const [m,c] of [['Claimed "E3: secret" text.','CLAIMED'],['Row 7 failed.','ROW_FAILED'],['Note: something odd','NOTE']])assert.equal(admissionCode(new HttpError(502,m)),c,m);
 for(const m of ['"E3: secret" was claimed.','"rows" failed'])assert.equal(admissionCode(new HttpError(502,m)),'QUALITY_OR_PROCESSING_FAILURE','a message opening with no word of ours stays the catch-all: '+m);
 // Run 14: Gemini passed, then our own database refused the review record; the founder must see that, not the catch-all.
 begin=true;resultState='failed';await executeAssessmentJob(env,call,job,async()=>{throw new HttpError(502,'Provider request failed (400).');});assert.equal(receipts.at(-1).p_code,'BACKEND_REJECTED_400');
 // REVIEW_UNRESOLVED preserves the completed report and review JSON on spry_finish_assessment_job (failed, never published).
 begin=true;resultState='failed';
 const flaggedReport='Executive summary\n'+'Synthetic Blueprint report content for founder review. '.repeat(4);
 const flaggedFindings=[{section:'Executive summary',issue:'Unresolved reviewer finding'}];
 const flaggedReview=JSON.stringify({version:1,verdict:'fail',findings:flaggedFindings,repairs:1,writer_calls:3,writer_rewrites:0});
 let publishedCalled=false;
 const flaggedCall=async(path,method,b)=>{if(path.endsWith('/spry_finish_and_publish_assessment'))publishedCalled=true;return call(path,method,b);};
 assert.equal((await executeAssessmentJob(env,flaggedCall,job,async()=>{throw new AssessmentJobError('REVIEW_UNRESOLVED','Founder resolution required.',{findings:flaggedFindings,report:flaggedReport,review:flaggedReview,structured:{sections:{}},publication:{snapshot_id:'55555555-5555-4555-8555-555555555555',export:{version:1}},receipt:'44444444-4444-4444-8444-444444444444'});})).state,'failed');
 assert.equal(publishedCalled,false,'REVIEW_UNRESOLVED must never call spry_finish_and_publish_assessment');
 assert.equal(receipts.at(-1).p_outcome,'failed');assert.equal(receipts.at(-1).p_code,'REVIEW_UNRESOLVED');
 assert.equal(receipts.at(-1).p_report,flaggedReport);assert.equal(receipts.at(-1).p_review,flaggedReview);assert.deepEqual(receipts.at(-1).p_findings,flaggedFindings);
 // Class H: a held draft with more findings, or longer ones, than the database keeps is still saved with its flags. Before,
 // 15 findings (or 16 KB of them) made the finish refused, and a review over 16,000 characters saved no draft at all.
 {const many=Array.from({length:15},(_,i)=>({section:'Section '+(i+1),issue:('Finding '+(i+1)+': ')+'the section states a pass bar the plan rules do not hold. '.repeat(40)}));
  const big=JSON.stringify({version:1,verdict:'fail',findings:many,repairs:3,report_sha256:'a'.repeat(64),writer_flags:Array.from({length:40},(_,i)=>'writer flag '+i+' '.repeat(50))});
  assert.ok(big.length>16000&&new TextEncoder().encode(JSON.stringify(many)).length>16000,'the fixture is over both database limits');
  begin=true;resultState='failed';
  // A database without supabase/review-findings-40.sql (scripts/review-findings-40-test.mjs has the other side).
  const oldDb=async(path,method,b)=>{if(path.endsWith('/spry_finish_assessment_job')&&(b.p_findings.length>12||new TextEncoder().encode(jsonbText(b.p_findings)).length>16000||b.p_review.length>16000))throw new HttpError(502,'Provider request failed (400).');return flaggedCall(path,method,b);};
  await executeAssessmentJob(env,oldDb,job,async()=>{throw new AssessmentJobError('REVIEW_UNRESOLVED','Founder resolution required.',{findings:many,report:flaggedReport,review:big,structured:{sections:{}},publication:{snapshot_id:'55555555-5555-4555-8555-555555555555',export:{version:1}},receipt:'44444444-4444-4444-8444-444444444444'});});
  const r=receipts.at(-1),f=r.p_findings,v=JSON.parse(r.p_review);
  assert.ok(f.length<=12&&new TextEncoder().encode(jsonbText(f)).length<=16000,'the findings fit the database limit (12, 16,000 bytes as PostgreSQL prints jsonb)');
  assert.deepEqual(f.map(x=>x.section),many.slice(0,12).map(x=>x.section),'every kept finding keeps its section');
  assert.ok(f.every((x,i)=>x.issue.startsWith('Finding '+(i+1)+': ')),'every kept finding keeps the start of its issue');
  assert.ok(r.p_review.length<=16000&&r.p_review.length>=2,'the review fits, so the database saves the flagged draft');
  assert.equal(v.verdict,'fail');assert.equal(v.report_sha256,'a'.repeat(64),'the review stays tied to its draft');assert.ok(v.findings.length>=1&&v.findings.every(x=>x.section&&x.issue),'the saved review still holds the findings by section and issue');}
 // Codex review on PR 178: the database counts jsonb as it prints it, with a space after each comma and colon. Twelve
 // findings just under 16,000 compact bytes are over the limit there, so they are shortened until the printed form fits.
 {assert.equal(jsonbText([{section:'A',issue:'b'},{n:1,m:[true,null]}]),'[{"section": "A", "issue": "b"}, {"n": 1, "m": [true, null]}]','printed as PostgreSQL prints jsonb');
  const pad=n=>'x'.repeat(n),near=Array.from({length:12},(_,i)=>({section:'Section '+(i+1),issue:pad(1290)}));
  const compact=new TextEncoder().encode(JSON.stringify(near)).length;near[11].issue+=pad(15990-compact);
  assert.ok(new TextEncoder().encode(JSON.stringify(near)).length<=16000&&new TextEncoder().encode(jsonbText(near)).length>16000,'compact fits, the printed form does not');
  assert.ok(new TextEncoder().encode(jsonbText(fitFindings(near,OLD))).length<=16000,'the printed form fits after fitting');}
 begin=true;resultState='lease_lost';await assert.rejects(executeAssessmentJob(env,call,job,async()=>({report:'fixture',review:'fixture',receipt:'review-id',publication:{snapshot_id:'snapshot-id',export:{version:1}}})),/lease lost/);assert.equal(receipts.at(-1).p_outcome,'done');
 let finishes=0;const ambiguous=async(path,method,b)=>{if(path.endsWith('/spry_finish_and_publish_assessment')){finishes++;throw Error('ambiguous completion');}return call(path,method,b);};await assert.rejects(executeAssessmentJob(env,ambiguous,job,async()=>({report:'fixture',review:'fixture',receipt:'review-id',publication:{snapshot_id:'snapshot-id',export:{version:1}}})),/ambiguous completion/);assert.equal(finishes,1);
 // The Blueprint is written only inside a durable job with the database reservation; no job or no database is refused before any call.
 await assert.rejects(advancedDraft(env,{answers:answersFixture}),/database reservation/);await assert.rejects(advancedDraft(env,{answers:answersFixture},[],null,job),/database reservation/);await assert.rejects(advancedDraft(env,{answers:answersFixture},[],call,null),/database reservation/);
 assert.equal(classifyModelFailure(new HttpError(502,'Provider request failed (503).')).retryable,true);assert.equal(classifyModelFailure(new HttpError(502,'Provider request failed (400).')).retryable,false);
 assert.deepEqual(await enqueueAssessment(async(p,m,b)=>{assert.equal(b.p_contact,'contact');assert.equal(b.p_actor,'founder');return 'queued';},'contact','founder'),{ok:true,state:'queued'});
 await assert.rejects(enqueueAssessment(async()=> 'limit_reached','contact','founder'),/limit reached/);
 const settings={model:'fixture',daily_microusd:1000000,input_microusd_per_token:1,output_microusd_per_token:2,assessment_microusd:250000};let savedBudget;
 const budgetCall=async(p,m,b)=>{if(p.includes('spry_ai_budget?')){savedBudget=b;return [b];}if(p.includes('spry_funnel_audit?'))return [b];throw Error(p);};
 await assert.rejects(launchAdmin(env,budgetCall,'admin/commercial/launch/budget','POST',{...settings,assessment_microusd:-1},{id:'founder'}),/Invalid lifetime/);
 assert.equal((await launchAdmin(env,budgetCall,'admin/commercial/launch/budget','POST',settings,{id:'founder'})).status,200);assert.equal(savedBudget.assessment_microusd,250000);
 // SQL migration + smoke invariants for saving flagged REVIEW_UNRESOLVED drafts privately (never auto-published).
 const flaggedSql=readFileSync(new URL('../supabase/blueprint-save-flagged-drafts.sql',import.meta.url),'utf8');
 const flaggedSmoke=readFileSync(new URL('../supabase/blueprint-save-flagged-drafts-smoke.sql',import.meta.url),'utf8');
 for(const marker of ['length(p_report) not between 100 and 340000','j.attempts<3 and j.ai_calls<30',"code='REVIEW_UNRESOLVED'","draft=case when flagged then p_report else draft end","ai_review=case when flagged then p_review else ai_review end","'needs_qa','Flagged draft (REVIEW_UNRESOLVED) saved for founder review'","cur_state='needs_qa' and cur_actor is null and cur_review is null",'revoke all on function public.spry_finish_assessment_job','grant execute on function public.spry_blueprint_queue(),public.spry_blueprint_get(uuid) to authenticated'])assert.ok(flaggedSql.includes(marker),'missing SQL guard: '+marker);
 assert.doesNotMatch(flaggedSql.slice(0,flaggedSql.indexOf('spry_finish_and_publish_assessment')).replace(/--.*$/gm,''),/status\s*=\s*'published'|set[^;]*\breport\s*=/i,'spry_finish_assessment_job must never publish or write customer report');
 assert.ok(flaggedSmoke.includes('spry_blueprint_auto_publish(w,1)')&&flaggedSmoke.includes("r.state='needs_qa' and r.review_id is null"));
 assert.ok(additiveMigrations.some(([,f])=>f==='blueprint-save-flagged-drafts.sql')&&smokeFixtures.includes('blueprint-save-flagged-drafts-smoke.sql')&&schemaProbeSQL.includes('as blueprint_save_flagged_drafts'));
}finally{globalThis.fetch=original;}
console.log('A6 job API tests passed: durable reservation routing, transient retry, permanent failure, findings, stale intake, lost lease and ambiguous completion. Database state-machine SQL smoke not executed by this suite.');
