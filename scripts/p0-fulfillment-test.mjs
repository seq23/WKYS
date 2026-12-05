import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advancedDraft} from '../server/automation.mjs';
import {answersFixture,structureFixture} from './assessment-structure-fixture.mjs';
import {onRequest} from '../functions/api/funnel/[[path]].js';
import {questions,modules} from '../assets/assessment-questions.js';
const env={SPRY_AI_KEY:'mock-test-api-key',SPRY_AI_MODEL:'mock',SPRY_REVIEW_MODEL:'mock-review'};
const pass='{"version":1,"verdict":"pass","findings":[]}';
const good=JSON.stringify(structureFixture(answersFixture));
const bad=structureFixture(answersFixture);bad.sections['Executive summary'][0].outcome='<script>alert(1)</script>';
let calls=[];
async function run(outputs){calls=[];globalThis.fetch=async(url,opt)=>{calls.push(JSON.parse(opt.body).messages);assert.ok(outputs.length,'unexpected extra provider call');return Response.json({choices:[{message:{content:outputs.shift()}}]});};return advancedDraft(env,{answers:answersFixture});}
const original=globalThis.fetch;
try{
 let r=await run(['not JSON',good,pass]);assert.equal(calls.length,3);assert.equal(JSON.parse(r.review).repairs,1);assert(!JSON.stringify(calls[1]).includes('not JSON'));
 await assert.rejects(run(['not JSON','still invalid']));assert.equal(calls.length,2);
 await assert.rejects(run([JSON.stringify(bad)]));assert.equal(calls.length,1);
 await assert.rejects(run(['not JSON',good,'{"version":1,"verdict":"fail","findings":[{"section":"Global","issue":"Material unresolved deficiency"}]}']));assert.equal(calls.length,3);
 const invalid=structureFixture(answersFixture);invalid.sections['Executive summary'][0].outcome='Improve ROI by 50%';r=await run([JSON.stringify(invalid),JSON.stringify({version:1,sections:{'Executive summary':structureFixture(answersFixture).sections['Executive summary']}}),pass]);assert.equal(JSON.parse(r.review).repairs,1);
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
const job={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',lease_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'};
const snapshot='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
const purposes=[],usage=[];let binding;
const mockCall=async(path,method,body)=>{if(path.startsWith('/rest/v1/spry_ai_model_roles?'))return [];assert.equal(method,'POST');if(path.endsWith('/spry_reserve_assessment_provider')){assert.equal(body.p_job,job.id);assert.equal(body.p_lease,job.lease_id);purposes.push(body.p_purpose);return ids[purposes.length-1];}if(path.endsWith('/spry_record_assessment_usage')){usage.push(body.p_id);return true;}if(path.endsWith('/spry_record_bound_publication_review')){binding=body;return body.p_id;}throw Error('Unexpected RPC '+path);};
try{let n=0;globalThis.fetch=async()=>Response.json({choices:[{finish_reason:'stop',message:{content:['not JSON',good,pass][n++]}}],usage:{prompt_tokens:10,completion_tokens:10}});const r=await advancedDraft(env,{answers:answersFixture},[],mockCall,job,[],snapshot);assert.deepEqual(purposes,['generation','repair','repair_review']);assert.deepEqual(usage,ids);assert.equal(r.receipt,ids[2]);assert.equal(r.publication.snapshot_id,snapshot);assert.equal(binding.p_snapshot,snapshot);assert.equal(binding.p_report_sha256,r.publication.export.report_sha256);assert.deepEqual(binding.p_export,r.publication.export);console.log('P0.3 durable metered repair and exact independent review/publication binding (mocked) passed.');}finally{globalThis.fetch=original;}
