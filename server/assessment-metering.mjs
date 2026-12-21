// Unified durable provider reservation + usage receipts. All rates and budgets
// come from the database; no customer or AI can choose a monetary amount.
import {need,rpc,rest,remote,uuid,HttpError} from './funnel.mjs';
import {AssessmentJobError,classifyModelFailure} from './assessment-jobs.mjs';
import {assertClientTextRoute} from './client-text-lanes.mjs';
import {assertCanStart,windowLeft,writerResume} from './writer-steps.mjs';
import {assertUnderCeiling,callMicrousd} from './blueprint-spend.mjs';
import {resolveModelRoute,resolveFallbackRoute,ensureIndependentReviewer,ensureFallbackIndependence,modelRequest,readModelResponse,transientProviderError,roleForPurpose,providerUsage,MODEL_TIMEOUT_MS,maxOutputFor,modelTimeout,unstream} from './ai-providers.mjs';
export const LEASE_RENEW_MS=15*60*1000;
// The per-Blueprint ceiling (PD22, R16) checked in code before every reservation of a job's call: the claimed job row
// carries the job's spend so far (spry_automation_jobs.reserved_microusd, raised by each reservation and mirrored on
// the row here). A row without it is unread spend and stops the run (BLUEPRINT_SPEND_CEILING), never a pass. The
// database reserve function keeps its own check of the stored ceiling beside this one.
function underCeiling(job,purpose,input,output){const cost=callMicrousd(purpose,input,output);assertUnderCeiling(job?.reserved_microusd??NaN,cost);return cost;}
// The reserve function answers only "no" for a budget, a lease or an eligibility reason alike. A research call (the
// research analysis, search and page fetches) refused while the stored daily research budget reads $0 or less can only be
// that budget: it never fills by itself, so it is named (it killed every Blueprint on 19 Dec 2026 under the generic code,
// whose alarm text blamed every budget at once). An unreadable row stays the generic code: unsure, never a guess.
export const RESEARCH_PURPOSES=Object.freeze(['research_analysis','assessment_research']);
export async function budgetBlockCode(call,purpose){
 if(!RESEARCH_PURPOSES.includes(purpose))return 'BUDGET_OR_LEASE_BLOCKED';
 try{const row=(await rest(call,'spry_ai_budget',{select:'research_daily_microusd',id:'eq.true'}))?.[0];const v=row?.research_daily_microusd,n=typeof v==='number'||(typeof v==='string'&&/^\d+$/.test(v))?Number(v):NaN;return Number.isFinite(n)&&n<=0?'RESEARCH_CAP_BLOCKED':'BUDGET_OR_LEASE_BLOCKED';}catch{return 'BUDGET_OR_LEASE_BLOCKED';}
}
// A founder check or rewrite is never refused by a count or a dollar amount (blueprint-founder-no-budget-refusal.sql, her
// words 21 Dec 2026). The reserve function still says only "no", so the reason is read here and named, never "budget".
export async function founderRefusalReason(call,client,revision){
 const fallback='The AI call did not start and nothing was charged. Reload the page and try again.';
 try{
  if((await rest(call,'spry_ai_operations',{select:'paused',id:'eq.true'}))?.[0]?.paused===true)return 'AI work is paused in Settings. Turn it back on there, then try again. Nothing was charged.';
  if(!uuid.test(client||''))return fallback;
  const a=(await rest(call,'spry_assessments',{select:'revision,draft_status,ai_consent_at',client_id:'eq.'+client}))?.[0];
  if(a?.draft_status==='running')return 'A new draft of this Blueprint is being written right now. Try again when it finishes. Nothing was charged.';
  if(a&&a.revision!==revision)return 'This Blueprint changed since the page loaded. Reload the page and try again. Nothing was charged.';
  if(a&&!a.ai_consent_at)return 'The customer has withdrawn permission for AI work on this Blueprint. Nothing was charged.';
 }catch{/* unread: the general line, never a guess */}
 return fallback;
}
export async function reserveProvider(call,{provider,purpose,model=provider,input=0,output=0,job=null,client=null,revision=null,actor=null}){
 need(typeof call==='function',503,'Provider database reservation required.');
 const cost=job?underCeiling(job,purpose,input,output):0;
 const id=await rpc(call,'spry_reserve_assessment_provider',{p_provider:provider,p_purpose:purpose,p_model:model,p_input:input,p_output:output,p_job:job?.id??null,p_lease:job?.lease_id??null,p_client:client,p_revision:revision,p_actor:actor});
 if(!uuid.test(id||'')){if(job){const code=await budgetBlockCode(call,purpose);throw new AssessmentJobError(code,code==='RESEARCH_CAP_BLOCKED'?'The daily research budget is $0.':'Assessment provider budget unavailable, eligibility changed or lease lost.');}throw new HttpError(409,await founderRefusalReason(call,client,revision),'AI_CALL_REFUSED');}
 if(job&&typeof job==='object'&&!Object.isFrozen(job)){job.reserved_microusd=Number(job.reserved_microusd)+cost;if(Number.isSafeInteger(job.ai_calls))job.ai_calls++;const renewed=Math.max(Date.parse(job.lease_until||'')||0,Date.now()+LEASE_RENEW_MS);job.lease_until=new Date(renewed).toISOString();}
 return id;
}
export async function recordUsage(call,id,state,usage=null){const n=v=>Number.isSafeInteger(v)&&v>=0&&v<=10000000;const has=usage&&n(usage.prompt_tokens)&&n(usage.completion_tokens);const ok=await rpc(call,'spry_record_assessment_usage',{p_id:id,p_state:state,p_input:has?usage.prompt_tokens:null,p_output:has?usage.completion_tokens:null});need(ok===true,502,'Provider usage receipt requires reconciliation.');}
const MODEL_PROVIDERS=['openai','anthropic','gemini','cloudflare'];
// A call the end of the draft job's run cut (its timeout was the run's end) is no provider failure: the job pauses and
// resumes from its saved steps (WRITER_RESUME), never retried inside a run that has no time left.
const cutByRun=(error,job)=>(error?.name==='AbortError'||error?.name==='TimeoutError')&&windowLeft(job)<=1000;
export async function meteredRemote(call,context,url,options){const id=await reserveProvider(call,context);let data;try{data=await remote(url,options,MODEL_PROVIDERS.includes(context.provider)?modelTimeout({provider:context.provider,role:roleForPurpose(context.purpose)},context.job):undefined);data=unstream(context.provider,data);}catch(error){const state=error instanceof HttpError&&/Provider request failed \((?:4\d\d)\)/.test(error.message)?'failed':'uncertain';try{await recordUsage(call,id,state);}catch{throw new AssessmentJobError('PROVIDER_RECEIPT_UNCERTAIN','Provider receipt requires reconciliation.');}if(context.job&&cutByRun(error,context.job))throw writerResume();if(MODEL_PROVIDERS.includes(context.provider))throw Object.assign(context.job?classifyModelFailure(error):error,{upstream_transient:transientProviderError(error),reservation_id:id,thinking_refused:error instanceof HttpError&&error.message==='Provider request failed (400): Gemini refused the thinking config.'});throw error;}
 // Never release reservations. Receipt loss prevents publication/generation
 // completion and cannot be mistaken for a successful recorded call.
 try{await recordUsage(call,id,'received',MODEL_PROVIDERS.includes(context.provider)?providerUsage(context.provider,data):null);}catch{throw new AssessmentJobError('PROVIDER_RECEIPT_UNCERTAIN','Provider receipt requires reconciliation.');}return {data,id};}
export async function assessmentModel(env,call,messages,context){
 const route=await resolveModelRoute(env,call,context.purpose);
 need(route.provider!=='cloudflare',503,'Cloudflare Workers AI is prohibited for private Blueprint processing.');
 await ensureIndependentReviewer(env,call,route);
 const input=new TextEncoder().encode(JSON.stringify(messages)).byteLength+1024;
 async function invoke(selected,primaryId=null){
  need(selected.provider!=='cloudflare',503,'Cloudflare Workers AI is prohibited for private Blueprint processing.');
  await assertClientTextRoute(selected,env);
  // Nothing is reserved (nothing paid) for a call that cannot finish inside the job's run.
  assertCanStart(context.job,context.purpose,Date.now(),context.whole===true);
  const reservationContext={...context,provider:selected.provider,model:selected.model,input,output:maxOutputFor(selected)};
  const send=request=>primaryId
   ?meteredFallbackRemote(call,primaryId,reservationContext,request.url,request.options)
   :meteredRemote(call,reservationContext,request.url,request.options);
  // A provider that refuses the reviewer's thinking config (400 naming it) is asked once more without it, as its own
  // metered call inside the same caps, and the lane is noted for the owner (paid TEST p3 on b4cdbc9, 11 Dec 2026).
  let sent;try{sent=await send(modelRequest(selected,messages));}catch(e){
   if(!e?.thinking_refused)throw e;
   console.warn('AI_LANE_NOTE',selected.provider,selected.role,'thinking config refused (400); retried once without it');
   sent=await send(modelRequest(selected,messages,{thinking:false}));}
  const {data,id}=sent;
  const {value}=readModelResponse(selected.provider,data);
  return {value,id,model:selected.model,provider:selected.provider,role:selected.role,fallback:!!primaryId};
 }
 // One attempt per role; Cloudflare Workers AI is hard-refused for private Blueprint data.
 try{return await invoke(route);}catch(error){
  if(!error?.upstream_transient||route.provider==='cloudflare'||route.source!=='owner_dashboard')throw error;
  const primaryId=error.reservation_id;
  if(!primaryId)throw error;
  const fallback=await resolveFallbackRoute(env,call,roleForPurpose(context.purpose));
  if(!fallback)throw error;
  need(fallback.provider!=='cloudflare',503,'Cloudflare Workers AI is prohibited for private Blueprint processing.');
  await ensureFallbackIndependence(call,fallback.role,fallback);
  return invoke(fallback,primaryId);
 }
}
export async function meteredFallbackRemote(call,primaryId,context,url,options){
 need(typeof call==='function',503,'Fallback requires durable budget control.');
 const cost=context.job?underCeiling(context.job,context.purpose,context.input,context.output):0;
 const id=await rpc(call,'spry_reserve_ai_cloudflare_fallback',{p_primary:primaryId,p_model:context.model,p_input:context.input,p_output:context.output,p_lease:context.job?.lease_id??null});
 need(uuid.test(id||''),503,'Cloudflare fallback budget, permissions, or role unavailable.');
 if(context.job&&typeof context.job==='object'&&!Object.isFrozen(context.job))context.job.reserved_microusd=Number(context.job.reserved_microusd)+cost;
 let data;
 try{data=await remote(url,options,modelTimeout({provider:'cloudflare'},context.job));}catch(error){
  const state=error instanceof HttpError&&/Provider request failed \((?:4\d\d)\)/.test(error.message)?'failed':'uncertain';
  try{await recordUsage(call,id,state);}catch{throw new AssessmentJobError('PROVIDER_RECEIPT_UNCERTAIN','Fallback provider receipt requires reconciliation.');}
  if(context.job&&cutByRun(error,context.job))throw writerResume();
  if(context.job)throw classifyModelFailure(error);
  throw error;
 }
 const usage=providerUsage('cloudflare',data);
 try{await recordUsage(call,id,'received',usage);}catch{throw new AssessmentJobError('PROVIDER_RECEIPT_UNCERTAIN','Fallback provider receipt requires reconciliation.');}
 return {data,id};
}

// A manual invoice line is an observation, never a release of a reservation.
// Period end is exclusive; minor units are supplied in the statement currency.
export function costObservation(b){
 const token=(v,max)=>typeof v==='string'&&v.length>=1&&v.length<=max&&/^[A-Za-z0-9_.:/ -]+$/.test(v)&&v.trim()===v;
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 need(b&&['openai','anthropic','gemini','cloudflare','brave','firecrawl'].includes(b.provider)&&token(b.project_ref,120)&&token(b.model,120)&&date(b.period_start)&&date(b.period_end)&&b.period_start<b.period_end&&typeof b.currency==='string'&&/^[A-Z]{3}$/.test(b.currency)&&Number.isSafeInteger(b.amount_minor)&&Math.abs(b.amount_minor)<=1000000000000&&token(b.source_ref,200)&&typeof b.source_sha256==='string'&&/^[a-f0-9]{64}$/.test(b.source_sha256)&&token(b.line_ref,120),400,'Invalid provider statement observation.');
 return Object.fromEntries(['provider','project_ref','model','period_start','period_end','currency','amount_minor','source_ref','source_sha256','line_ref'].map(k=>[k,b[k]]));
}

// Totals are restricted to the exact imported period/project/model/currency.
// Distinct documents covering the same period may be replacements, not additions.
export function summarizeCostObservations(rows){
 need(Array.isArray(rows)&&rows.length<=100,400,'Invalid statement observation page.');
 const groups=new Map();
 for(const row of rows){
  const v=costObservation(row),key=JSON.stringify([v.provider,v.project_ref,v.model,v.period_start,v.period_end,v.currency]);
  if(!groups.has(key))groups.set(key,{provider:v.provider,project_ref:v.project_ref,model:v.model,period_start:v.period_start,period_end:v.period_end,currency:v.currency,documents:new Map()});
  const g=groups.get(key);
  if(!g.documents.has(v.source_sha256))g.documents.set(v.source_sha256,{source_sha256:v.source_sha256,lines:new Map()});
  const d=g.documents.get(v.source_sha256);
  need(!d.lines.has(v.line_ref)||d.lines.get(v.line_ref)===v.amount_minor,409,'Conflicting statement lines.');
  d.lines.set(v.line_ref,v.amount_minor);
 }
 return [...groups.values()].map(({documents,...g})=>({...g,documents:[...documents.values()].map(d=>({source_sha256:d.source_sha256,line_count:d.lines.size,amount_minor:[...d.lines.values()].reduce((a,b)=>a+b,0)})),status:documents.size>1?'overlapping_documents_require_resolution':'partial_page_unallocated',budget_released:false}));
}
// A comparison is permitted only for an explicitly attested identical scope.
// Values are integer micro-USD; never infer a conversion for non-USD statements.
export function compareAttestedUsdCosts({currency,amount_minor,reported_microusd,reserved_microusd,scope_confirmed,unreported_count}){
 need(currency==='USD'&&scope_confirmed===true&&Number.isSafeInteger(amount_minor)&&Math.abs(amount_minor)<=100000000000&&Number.isSafeInteger(reported_microusd)&&reported_microusd>=0&&Number.isSafeInteger(reserved_microusd)&&reserved_microusd>=0&&Number.isSafeInteger(unreported_count)&&unreported_count>=0,400,'Comparable USD cost scope required.');
 const actual=BigInt(amount_minor)*10000n;
 return {actual_microusd:String(actual),reported_microusd:String(reported_microusd),reserved_microusd:String(reserved_microusd),actual_minus_reported_microusd:unreported_count===0?String(actual-BigInt(reported_microusd)):null,actual_minus_reserved_microusd:String(actual-BigInt(reserved_microusd)),status:unreported_count?'incomplete_usage':'comparison_only',budget_released:false};
}
