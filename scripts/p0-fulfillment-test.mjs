import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advancedDraft} from '../server/automation.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {answersFixture,structureFixtureV3 as structureFixture,writerReply} from './assessment-structure-fixture.mjs';
import {onRequest} from '../functions/api/funnel/[[path]].js';
import {questions,modules} from '../assets/assessment-questions.js';
// The live path (scripts/blueprint-job-harness.mjs): Claude Opus writes and repairs, Gemini Pro checks, on a durable job.
const env=await jobEnv();
const pass='{"version":1,"verdict":"pass","findings":[]}';
// A function answers one split-writer call (shared or workflow part) from a whole document.
const desk=Array(3).fill('{"version":1,"faults":[]}'); // the three desk readers find nothing, so nothing is edited
const from=doc=>messages=>writerReply(doc,messages),good=from(structureFixture(answersFixture));
const bad=structureFixture(answersFixture);bad.sections['Executive summary'][0].outcome='<script>alert(1)</script> '+bad.sections['Executive summary'][0].outcome; // past the depth floor, so UNSAFE_TEXT is the refusal
let calls=[],vendors=[];
async function run(outputs){calls=[];const h=await blueprintJob(env,m=>{calls.push(m);assert.ok(outputs.length,'unexpected extra provider call');const o=outputs.shift();return typeof o==='function'?o(m):o;});vendors=h.vendors;return advancedDraft(env,{answers:answersFixture},[],h.call,h.job);}
const original=globalThis.fetch;
try{
 // Writer calls: shared (+ its one rewrite), one workflow part, growth (v7 PD21), the finishing part (elevation 6 Dec 2026), then the review.
 let r=await run(['not JSON',good,good,good,good,good,good,good,pass]);assert.equal(calls.length,9);assert.deepEqual(vendors,['anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','gemini']);assert.equal(JSON.parse(r.review).repairs,1);assert(!JSON.stringify(calls[1]).includes('not JSON'));
 // Three strikes (her ruling 15 Dec 2026): a call whose JSON stays broken gets its first write and two rewrites, then stops.
 await assert.rejects(run(['not JSON','still invalid','still invalid']));assert.equal(calls.length,3);
 // Unsafe text is rewritten like any other refusal (ADMISSION_REFUSALS, paid TEST p5 on b4cdbc9): a rewrite that keeps
 // it is refused with its code, never passed; a rewrite that drops it is admitted and checked.
 const summary=d=>()=>JSON.stringify({version:1,sections:{'Executive summary':d.sections['Executive summary']}});
 await assert.rejects(run([from(bad),from(bad),from(bad),from(bad),summary(bad)]),e=>e.code==='REVIEW_UNRESOLVED'&&/UNSAFE_TEXT/.test(e.findings[0].issue)&&JSON.parse(e.review).verdict==='fail'); // held by name for the founder (16 Dec 2026), never publishedassert.equal(calls.length,5);
 r=await run([from(bad),from(bad),from(bad),from(bad),summary(structureFixture(answersFixture)),...desk,pass]);assert.equal(calls.length,9);assert.equal(JSON.parse(r.review).verdict,'pass');
 await assert.rejects(run(['not JSON',good,good,good,good,...desk,'{"version":1,"verdict":"fail","findings":[{"section":"Global","issue":"Material unresolved deficiency"}]}','{"version":1,"edits":[]}']));assert.equal(calls.length,10);
 const invalid=structureFixture(answersFixture);invalid.sections['Executive summary'][0].outcome='Improve ROI by 50%';r=await run([from(invalid),from(invalid),from(invalid),from(invalid),JSON.stringify({version:1,sections:{'Executive summary':structureFixture(answersFixture).sections['Executive summary']}}),...desk,pass]);assert.equal(JSON.parse(r.review).repairs,1);
 // Exercise the authenticated intake endpoint: a single transactional RPC replaces two writes.
 const id='11111111-1111-4111-8111-111111111111',uid='22222222-2222-4222-8222-222222222222';let member=true,reply={revision:1,status:'submitted'},writes=[];
 const config={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'test-service-key'};
 const answers=Object.fromEntries(questions.map(([k])=>[k,'Example answer']));answers.tracks=['business'];answers.business='Team workflow';Object.assign(answers,{automation_scope:'business',buyer_family:'owner',scope_boundary:'One bounded workflow',approval_boundary:'Owner approval required',business_scope:'One synthetic business',business_authority:'Owner controls accounts'});
 globalThis.fetch=async(url,opt)=>{const p=new URL(url).pathname.split('/').at(-1);if(p==='user')return Response.json({id:uid,email:'owner@example.com'});if(p==='spry_founders')return Response.json([]);if(p==='spry_memberships')return Response.json(member?[{client_id:id,user_id:uid}]:[]);if(p==='spry_clients')return Response.json([{id,service_tier:'assessment'}]);if(p==='spry_assessments')return Response.json([{client_id:id,status:'intake',revision:0}]);if(p==='spry_save_p0_intake'){writes.push(JSON.parse(opt.body));return Response.json(reply);}throw Error('Unexpected endpoint '+p);};
 const request=(extra={})=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment',{method:'POST',headers:{Authorization:'Bearer mock.jwt.value','Content-Type':'application/json',Origin:'https://wekeepyouspry.com'},body:JSON.stringify({client_id:id,revision:0,answers,submit:true,ai_consent:true,...extra})}),env:config,params:{path:['assessment']}});
 assert.equal((await request({ai_consent:false})).status,400);assert.equal((await request({submit:'true'})).status,400);assert.equal(writes.length,0);member=false;assert.equal((await request()).status,404);assert.equal(writes.length,0);member=true;assert.equal((await request()).status,200);assert.deepEqual(writes[0],{p_client:id,p_user:uid,p_revision:0,p_answers:answers,p_submit:true});reply=null;assert.equal((await request()).status,409);
 const sql=readFileSync('supabase/p0-fulfillment.sql','utf8');assert.match(sql,/LIFECYCLE_NOTICE_OWNS_DELIVERY/);assert.match(sql,/j\.attempts>0/);assert.match(sql,/pause and drain automation and lifecycle workers/);
 console.log('P0.3 deterministic repair bounds, unsafe-output rejection, authenticated transactional intake, stale conflict, notice routing source checks passed. SQL/provider execution not proven.');
}finally{globalThis.fetch=original;}
// Durable path: deterministic repair consumes the actual existing reservation purpose,
// and publication is bound to the subsequent independent repair review receipt.
const job={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',lease_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',reserved_microusd:0};
const snapshot='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555','66666666-6666-4666-8666-666666666666','77777777-7777-4777-8777-777777777777','88888888-8888-4888-8888-888888888888','99999999-9999-4999-8999-999999999999'];
const purposes=[],usage=[];let binding;
let h;const mockCall=async(path,method,body)=>{if(path.endsWith('/spry_reserve_assessment_provider')){assert.equal(body.p_job,job.id);assert.equal(body.p_lease,job.lease_id);purposes.push(body.p_purpose);return ids[purposes.length-1];}if(path.endsWith('/spry_record_assessment_usage')){usage.push(body.p_id);return true;}if(path.endsWith('/spry_record_bound_publication_review')){binding=body;return body.p_id;}return h.call(path,method,body);};
try{const outputs=['not JSON',good,good,good,good,good,good,good,pass];h=await blueprintJob(env,m=>{const x=outputs.shift();return typeof x==='function'?x(m):x;});const r=await advancedDraft(env,{answers:answersFixture},[],mockCall,job,[],snapshot);assert.deepEqual(h.vendors,['anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','gemini']);// The shared call's invalid JSON is rewritten once (purpose repair), then the workflow part and the finishing part, then the independent review.
assert.deepEqual(purposes,['generation','repair',...Array(6).fill('generation_part'),'draft_review']);assert.deepEqual(usage,ids);assert.equal(r.receipt,ids[8]);assert.equal(r.publication.snapshot_id,snapshot);assert.equal(binding.p_snapshot,snapshot);assert.equal(binding.p_report_sha256,r.publication.export.report_sha256);assert.deepEqual(binding.p_export,r.publication.export);console.log('P0.3 durable metered repair and exact independent review/publication binding (mocked) passed.');}finally{globalThis.fetch=original;}
