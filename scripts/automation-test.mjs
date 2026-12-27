import {structureFixture,structureFixtureV3,writerReply} from './assessment-structure-fixture.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import assert from 'node:assert/strict';
import {sections,validateReport,tick,advancedDraft} from '../server/automation.mjs';
import {AssessmentJobError} from '../server/assessment-jobs.mjs';
import {onRequest} from '../functions/api/funnel/[[path]].js';
import {FINANCIAL_PLACEHOLDER} from '../server/assessment-financial.mjs';
const report=sections.map(s=>s+'\n'+(s==='Financial scenarios'?FINANCIAL_PLACEHOLDER:'Example documented recommendation with assumptions.')).join('\n');assert(!validateReport(report));assert(!validateReport('short'));assert(!validateReport(report.replace('Architecture','Other')));
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_AUTOMATION_ENABLED:'true',SPRY_AUTOMATION_TOKEN:'a'.repeat(32),SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fake'};
const run=token=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/automation/tick',{method:'POST',headers:{Authorization:'Bearer '+token}}),env,params:{path:['automation','tick']}});
assert.equal((await run('wrong')).status,403);
let finished,generated=0;
const job={id:'j',lease_id:'l',reserved_microusd:0,contact_id:'c',kind:'assessment_draft',dedupe_key:'draft-v2:w'};
const call=async(path,method,body)=>{if(path.endsWith('spry_scan_jobs'))return null;if(path.endsWith('spry_claim_job'))return [job];if(path.endsWith('spry_begin_assessment_job'))return {status:'submitted',ai_consent_at:'yes'};if(path.endsWith('spry_finish_and_publish_assessment')){assert.equal(body.p_lease,'l');finished={...body,p_outcome:'done'};return 'done';}if(path.endsWith('spry_finish_assessment_job')){assert.equal(body.p_lease,'l');finished=body;return body.p_outcome;}throw Error(path);};
assert.equal((await tick(env,call,async()=>{generated++;return {report:'fixture',review:'fixture',receipt:'review-id',publication:{snapshot_id:'snapshot-id',export:{version:1}}};})).state,'done');assert.equal(generated,1);assert.equal(finished.p_outcome,'done');assert.equal((await tick(env,call,async()=>{throw Error('provider failed')})).state,'failed');
const flaggedText='Executive summary\n'+'Synthetic flagged Blueprint draft content for founder review. '.repeat(4),flaggedReview='{"version":1,"verdict":"fail","findings":[{"section":"Executive summary","issue":"Unresolved"}]}';
assert.equal((await tick(env,call,async()=>{throw new AssessmentJobError('REVIEW_UNRESOLVED','Founder review required.',{findings:[{section:'Executive summary',issue:'Unresolved'}],report:flaggedText,review:flaggedReview});})).state,'failed');
assert.equal(finished.p_outcome,'failed');assert.equal(finished.p_code,'REVIEW_UNRESOLVED');assert.equal(finished.p_report,flaggedText);assert.equal(finished.p_review,flaggedReview);
const exampleAnswers={goals:'Example',workflows:'Example weekly invoice workflow from rows',friction:'Example friction in approvals'},exampleDoc=structureFixtureV3(exampleAnswers);
// The live path (scripts/blueprint-job-harness.mjs): a durable job, Claude Opus writes, Gemini Pro checks; no other vendor is ever called.
{const realFetch=globalThis.fetch,jenv=await jobEnv(env);try{const h=await blueprintJob(jenv,messages=>writerReply(exampleDoc,messages)??'{"version":1,"verdict":"pass","findings":[]}');
 // A published figure the page bore out (benchmarks.mjs) is stored with the publication the volumes print from.
 const figure={quote:'Clinics cut missed visits by 38%',source_url:'https://clinic-board.example.org/r',domain:'clinic-board.example.org',as_of:'2025-03'};
 const result=await advancedDraft(jenv,{answers:exampleAnswers,trade_research:{rows:[{kind:'benchmark',claim:'Missed visits fall 38%',verified:true,jurisdiction:'US',...figure}]}},[],h.call,h.job);assert.deepEqual(result.publication.export.benchmarks,[figure]);assert(validateReport(result.report,exampleAnswers));assert.match(result.report,/costs and capacity figures unavailable/);assert(!result.report.includes(FINANCIAL_PLACEHOLDER));assert.equal(JSON.parse(result.review).verdict,'pass');
 // shared, one part, growth (v7 PD21 step 3), finish, three desk readers (no fault found, so no edit), then the check.
 assert.deepEqual(h.vendors,['anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','gemini']);assert.equal(h.reservations.length,8);}finally{globalThis.fetch=realFetch;}}
console.log('Automation mock tests passed: authorization, report completeness, two-pass review, leased job completion/failure. Live SQL/provider behavior unproven.');
// Signed payment exceptions are recorded; unknown or unauthenticated callers cannot mutate them.
const {createHmac}=await import('node:crypto');
const webhookEnv={...env,SPRY_STRIPE_WEBHOOK_SECRET:'test-secret',SPRY_CHECKOUT_ENABLED:'true',SPRY_STRIPE_SECRET:'sk_live_mock'};
const event={livemode:true,id:'evt_example123',type:'charge.refunded',data:{object:{id:'ch_example',payment_intent:'pi_example'}}};
const raw=JSON.stringify(event),ts=Math.floor(Date.now()/1000),signature=createHmac('sha256',webhookEnv.SPRY_STRIPE_WEBHOOK_SECRET).update(ts+'.'+raw).digest('hex');
let eventCall;globalThis.fetch=async(url,opts)=>{assert(new URL(url).pathname.endsWith('/spry_record_payment_exception'));eventCall=JSON.parse(opts.body);return Response.json(null);};
const webhook=header=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/webhook',{method:'POST',headers:{'Stripe-Signature':header},body:raw}),env:webhookEnv,params:{path:['webhook']}});
assert.equal((await webhook('invalid')).status,400);assert.equal((await webhook(`t=${ts},v1=${signature}`)).status,200);assert.equal(eventCall.p_intent,'pi_example');assert.equal(eventCall.p_event,event.id);
console.log('Payment exception mock test passed.');
