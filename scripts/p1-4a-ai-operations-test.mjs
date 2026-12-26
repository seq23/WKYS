import assert from 'node:assert/strict';
import {encryptProviderKey,decryptProviderKey,modelProviderAdmin,modelRequest,readModelResponse,transientProviderError,resolveFallbackRoute} from '../server/ai-providers.mjs';
import {assessmentModel} from '../server/assessment-metering.mjs';
import {readFileSync} from 'node:fs';
const account='0123456789abcdef0123456789abcdef';
const env={SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:'12'.repeat(32),SPRY_AI_MODEL:'gpt-primary',SPRY_AI_KEY:'legacy-token-fixture'};
const primary=await encryptProviderKey(env,'anthropic-test-provider-token-long-enough');
const review=await encryptProviderKey(env,'openai-test-provider-token-long-enough');
const fallback=await encryptProviderKey(env,'cloudflare-workers-test-token-long-enough');
assert.equal(await decryptProviderKey(env,primary),'anthropic-test-provider-token-long-enough');
await assert.rejects(decryptProviderKey({...env,SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:'34'.repeat(32)},primary),/cannot be decrypted/);
const makeCall=(options={})=>{
 const records={anthropic:primary,openai:review,cloudflare:{...fallback,account_id:account}};
 const assigned={
  blueprint_generation:{role:'blueprint_generation',provider:'anthropic',model:'claude-fixture',enabled:true,input_rate:2,output_rate:3,version:1},
  independent_review:{role:'independent_review',provider:'openai',model:'gpt-review-fixture',enabled:true,input_rate:3,output_rate:3,version:1},
  research_analysis:{role:'research_analysis',provider:'gemini',model:'gemini-fixture',enabled:false,input_rate:1,output_rate:1,version:1}
 };
 const backups={
  blueprint_generation:{role:'blueprint_generation',provider:'cloudflare',model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',enabled:true,input_rate:2,output_rate:3,version:1},
  independent_review:{role:'independent_review',provider:'cloudflare',model:'@cf/meta/llama-3.1-8b-instruct',enabled:true,input_rate:1,output_rate:2,version:1}
 };
 if(options.disableFallback)backups.blueprint_generation.enabled=false;
 if(options.conflict)backups.independent_review.model=backups.blueprint_generation.model;
 const log={reservations:[],receipts:[],calls:[],fallbackReservations:0};
 const call=async(path,method='GET',body)=>{
  log.calls.push([path,method,body]);
  if(path.startsWith('/rest/v1/spry_ai_model_roles?')){const role=new URLSearchParams(path.split('?')[1]).get('role').slice(3);return assigned[role]?[assigned[role]]:[];}
  if(path.startsWith('/rest/v1/spry_ai_fallback_roles?')){const role=new URLSearchParams(path.split('?')[1]).get('role').slice(3);return backups[role]?[backups[role]]:[];}
  if(path.startsWith('/rest/v1/spry_ai_operations?'))return [{paused:options.paused===true}];
  if(path.startsWith('/rest/v1/spry_ai_provider_keys?')){const provider=new URLSearchParams(path.split('?')[1]).get('provider').slice(3);return records[provider]?[records[provider]]:[];}
  if(path.endsWith('/spry_reserve_assessment_provider')){log.reservations.push({kind:'primary',...body});return options.blockPrimary?null:'44444444-4444-4444-8444-444444444444';}
  if(path.endsWith('/spry_reserve_ai_cloudflare_fallback')){log.fallbackReservations++;log.reservations.push({kind:'fallback',...body});return options.blockFallback?null:'55555555-5555-4555-8555-555555555555';}
  if(path.endsWith('/spry_record_assessment_usage')){log.receipts.push(body);return true;}
  throw Error('Unexpected SQL call '+path);
 };
 return {call,log,backups};
};
const messages=[{role:'system',content:'Generate structured test text'},{role:'user',content:'A synthetic case'}];
// reserved_microusd is the job's spend so far; a claimed job row always carries it, and without it the run stops (below).
const context={purpose:'generation',job:{id:'66666666-6666-4666-8666-666666666666',lease_id:'77777777-7777-4777-8777-777777777777',reserved_microusd:0}};
const original=globalThis.fetch;
let requests=[];const next=(statuses)=>{requests=[];globalThis.fetch=async(url,opts)=>{requests.push({url:String(url),opts});const code=statuses.shift();if(code===429||code===503||code===401)return Response.json({error:'Synthetic provider failure'},{status:code});if(code==='timeout')throw Object.assign(new Error('timeout'),{name:'AbortError'});if(String(url).includes('api.anthropic.com'))return Response.json({stop_reason:'end_turn',usage:{input_tokens:30,output_tokens:22},content:[{type:'text',text:'Claude works'}]});if(String(url).includes('api.cloudflare.com'))return Response.json({success:true,errors:[],result:{response:'Cloudflare fallback works',usage:{prompt_tokens:30,completion_tokens:22}}});return Response.json({usage:{prompt_tokens:30,completion_tokens:22},choices:[{finish_reason:'stop',message:{content:'Review works'}}]});};};
try{
 const {reserved_microusd,...unreadJob}=context.job;const unread=makeCall();next([200]);await assert.rejects(assessmentModel(env,unread.call,messages,{...context,job:unreadJob}),e=>e.code==='BLUEPRINT_SPEND_CEILING');assert.equal(unread.log.reservations.length,0,'unread spend reserves nothing');assert.equal(requests.length,0,'unread spend calls no provider');
 const s=makeCall();next([200]);const answer=await assessmentModel(env,s.call,messages,context);assert.equal(answer.provider,'anthropic');assert.equal(answer.fallback,false);assert.equal(s.log.reservations.length,1);assert.equal(s.log.receipts[0].p_state,'received');
 // A Cloudflare backup is saved and enabled, yet private Blueprint text never goes there: a temporary failure on the
 // writer ends in the named refusal after one request, with no fallback reserved and the failed call still recorded.
 const refused=async(status,state,options={},purpose='generation')=>{
  const r=makeCall(options);next([status,200]);
  await assert.rejects(assessmentModel(env,r.call,messages,{...context,purpose}),/Cloudflare Workers AI is prohibited for private Blueprint processing/);
  assert.equal(requests.length,1,'the text is never sent to the backup');assert(!requests[0].url.includes('api.cloudflare.com'));
  assert.equal(r.log.fallbackReservations,0);assert.equal(r.log.reservations.length,1);
  assert.deepEqual(r.log.receipts.map(x=>x.p_state),[state]);
  assert(!JSON.stringify(r.log.calls).includes('cloudflare-workers-test-token'));
 };
 await refused(429,'failed');await refused(503,'uncertain');await refused('timeout','uncertain');
 const z=makeCall();next([401]);await assert.rejects(assessmentModel(env,z.call,messages,context),/AI provider rejected request/);assert.equal(z.log.fallbackReservations,0);assert.equal(requests.length,1);
 const disabled=makeCall({disableFallback:true});next([429]);await assert.rejects(assessmentModel(env,disabled.call,messages,context),/Temporary AI provider failure/);assert.equal(requests.length,1);
 const paused=makeCall({paused:true});next([429]);await assert.rejects(assessmentModel(env,paused.call,messages,context),/Temporary AI provider failure/);assert.equal(requests.length,1);
 // The same refusal answers when the backup has no budget, and on the review call.
 await refused(429,'failed',{blockFallback:true});await refused(503,'uncertain',{conflict:true},'draft_review');
 assert.throws(()=>modelRequest({provider:'cloudflare',model:'@cf/meta/llama',account_id:'invalid',key:'xxx'},messages),/unavailable/);
 assert.equal(readModelResponse('cloudflare',{success:true,errors:[],result:{response:'Finished'}}).value,'Finished');
 assert.throws(()=>readModelResponse('cloudflare',{success:false,errors:[{message:'blocked'}],result:{response:'bad'}}),/rejected/);
 assert.equal(transientProviderError({message:'Provider request failed (429).'}),true);
 assert.equal(transientProviderError({message:'Provider request failed (403).'}),false);
 const admin={ownerRpc:async(name)=>name==='spry_blueprint_owner_allowed'?false:{},serviceRpc:async()=>[],env};
 await assert.rejects(modelProviderAdmin({path:'admin/ai-providers',method:'GET',body:{},...admin}),/Owner MFA/);
 const adminAuthorized={...admin,ownerRpc:async(name)=>name==='spry_blueprint_owner_allowed'?true:name==='spry_ai_operations_budget_set'?{version:2}:name==='spry_ai_fallback_role_set'?{version:1}:{}};
 const privateOverview={...admin,ownerRpc:async(name)=>name==='spry_blueprint_owner_allowed'?true:name==='spry_ai_provider_overview'?{roles:[],providers:[{provider:'openai',configured:true,version:1,hint:'TEST'}]}:name==='spry_ai_operations_overview'?{fallbacks:[],budget:{version:1,paused:true},cloudflare_credential:{provider:'cloudflare',configured:true,version:4,hint:'LAST'},cloudflare_account_id:account}:null};
 const privateResult=await modelProviderAdmin({path:'admin/ai-providers',method:'GET',body:{},...privateOverview});
 assert.equal(privateResult.providers.find(x=>x.provider==='cloudflare').version,4);
 assert.equal(privateResult.providers.find(x=>x.provider==='cloudflare').hint,'LAST');
 assert(!JSON.stringify(privateResult).includes('cloudflare-workers-test-token'));
 const budget={daily_microusd:10000000,assessment_microusd:3000000,research_daily_microusd:1000000,paused:false,expected_version:1,reason:'Owner approved revised AI budget'};
 assert.equal((await modelProviderAdmin({path:'admin/ai-providers/budget',method:'POST',body:budget,...adminAuthorized})).saved.version,2);
 await assert.rejects(modelProviderAdmin({path:'admin/ai-providers/budget',method:'POST',body:{...budget,daily_microusd:-1},...adminAuthorized}),/Invalid owner budget/);
 assert.equal((await modelProviderAdmin({path:'admin/ai-providers/fallback',method:'POST',body:{role:'blueprint_generation',provider:'cloudflare',model:'@cf/meta/llama-3.1-8b-instruct',enabled:true,input_rate:1,output_rate:3,expected_version:0,reason:'Owner enabled backup generation'},...adminAuthorized})).saved.version,1);
 const sql=readFileSync(new URL('../supabase/p1-4a-ai-cloudflare-fallback-and-budget.sql',import.meta.url),'utf8');
 for(const marker of ['spry_ai_operations_budget_set','spry_reserve_ai_cloudflare_fallback','fallback_of uuid unique','spry_record_assessment_review','spry_record_assessment_usage','spry_ai_fallback_role_set','owner MFA required','where id for update','research_daily_microusd','cloudflare_credential','spry_ai_budget_owner_write_only','grant execute'])assert(sql.includes(marker),marker);
}finally{globalThis.fetch=original;}
console.log('P1.4A provider routing, independent QA, Cloudflare fallback refused for private data, spend ceiling and owner budget tests passed (isolated mocked HTTP/DB only).');
