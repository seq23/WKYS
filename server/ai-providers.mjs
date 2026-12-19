// WKYS private owner-selected AI routing. Credentials are AES-256-GCM encrypted
// before entering the database; API responses and customer projections never
// include keys, ciphertext, prompts, or private provider economics.
import {need,rest,remote,HttpError} from './funnel.mjs';
import {REPORT_MAX,MESSAGE_MAX} from './blueprint-limits.mjs';
import {assertClientTextRoute,REFUSED} from './client-text-lanes.mjs';

export const PROVIDERS=Object.freeze(['openai','anthropic','gemini','cloudflare']);
export const MODEL_ROLES=Object.freeze({
 blueprint_generation:'Blueprint generation, structured drafts, bounded repair and selective regeneration',
 independent_review:'Independent Blueprint and implementation proposal quality review',
 research_analysis:'Optional evidence-grounded research analysis (not web retrieval or verified source evidence)'
});
const roles=Object.keys(MODEL_ROLES);
// The database reserves at most 6000 output tokens per call (spry_reserve_assessment_provider), 96000 for Claude
// writing a Blueprint (blueprint-writer-room.sql; 64000 in blueprint-generous-urgent.sql before it) and 16000 for the
// independent check (her ruling 5 Dec 2026: writing is generous). Thinking shares max_tokens, and every request is capped to exactly its reservation, so a
// call can never cost more than it reserved.
export const MODEL_MAX_OUTPUT=6000;
// Paid TEST p3 on b7eb069 (5 Dec 2026): at high effort the writer spent its whole 32,000-token cap (thinking shares it)
// and stopped at max_tokens with 30,270 characters of JSON, so a paid Blueprint was lost. Opus 5.5 streams up to 128K;
// 64,000 left the thinking room at the time. Paid TEST p10 on 0d713fa (10 Dec 2026): the shared writer call used 61,624 of
// 64,000 (about 46K of it thinking), and the batch's top Claude calls reached 63,198, 61,775 and 61,624: within 4% of the
// cap, where a paid draft is lost at max_tokens. 96,000 is 1.5x the most ever seen; Opus 5.5 streams up to 128K. At
// $20 per million it costs at most $1.92 of output per call (was $1.28).
export const CLAUDE_WRITER_MAX_OUTPUT=96000;
// Paid TEST p3 on b4cdbc9 (11 Dec 2026): the reviewer spent 15,356 of its 16,000 output tokens thinking at the high level
// and answered "...". Google's thinking guide (read 10 Dec 2026) gives gemini-3.1-pro-preview the levels low, medium and
// high and counts thinking inside maxOutputTokens. The checker now thinks at high again (coordinator, 13 Dec 2026: the
// checks are right and decide a $1,500 deliverable, so they get the deepest read) with room for it: 48,000 is about 3x
// the most it has used (15,356) and inside Gemini 3.1 Pro's 64K output limit; at $18 per million output that is at most
// about $0.86 per check call. A 400 naming the thinking config is retried once without it (assessment-metering.mjs).
export const REVIEW_MAX_OUTPUT=48000;
export const REVIEW_THINKING_LEVEL='high';
export const CLAUDE_WRITER_EFFORT='high';
export const maxOutputFor=route=>route?.provider==='anthropic'&&route?.role==='blueprint_generation'?CLAUDE_WRITER_MAX_OUTPUT:route?.provider==='gemini'&&route?.role==='independent_review'?REVIEW_MAX_OUTPUT:MODEL_MAX_OUTPUT;
// A generous Claude write takes minutes (streamed); other model calls get 5. Inside a draft job a call never
// outlives the job's lease (14 minutes), so a slow call ends as a retryable timeout, never as a lost lease.
export const MODEL_TIMEOUT_MS=300000;
// The writer streams about 125 tokens a second (p10 call 2: 61,624 in 492.8 s), so 10 minutes would cut a 96,000-token
// write near 75,000, a cap only 22% above use. 14 minutes fits 96,000 (about 768 s) and stays under the 15-minute lease
// each reservation renews (modelTimeout takes 30 s off the lease).
export const CLAUDE_WRITER_TIMEOUT_MS=840000;
export function modelTimeout(route,job=null,now=Date.now()){
 const base=route?.provider==='anthropic'&&route?.role==='blueprint_generation'?CLAUDE_WRITER_TIMEOUT_MS:MODEL_TIMEOUT_MS;
 const until=Date.parse(job?.lease_until||''),run=Date.parse(job?.window_until||'');
 // A draft job's run also ends at window_until (server/writer-steps.mjs): a call never outlives the run that holds it.
 let t=base;if(Number.isFinite(until))t=Math.min(t,until-now-30000);if(Number.isFinite(run))t=Math.min(t,run-now);
 return t===base?base:Math.max(1000,t);
}
// Claude replies are streamed (long writes must not sit on an idle connection). remote() hands back the raw
// event stream; this rebuilds the one message the non-streaming API would have returned.
// Billing comes only from the final message_delta: message_start reports a placeholder output count (often 1).
// A stream that closes without that final count reports no output tokens, so providerUsage is null and the
// call keeps its full budget reservation (review note, 5 Dec 2026), never the tiny starting figure.
export function anthropicMessageFromStream(raw){
 const msg={content:[],stop_reason:null,usage:{}};let finalOutput=false;
 for(const block of String(raw).split(/\r?\n\r?\n/)){
  const line=block.split(/\r?\n/).find(l=>l.startsWith('data:'));if(!line)continue;
  let e;try{e=JSON.parse(line.slice(5).trim());}catch{continue;}
  if(e.type==='error')throw new HttpError(502,'Provider request failed ('+(e.error?.type==='overloaded_error'?529:500)+').');
  if(e.type==='message_start')Object.assign(msg.usage,e.message?.usage||{});
  else if(e.type==='content_block_start')msg.content[e.index]={...e.content_block,text:e.content_block?.type==='text'?(e.content_block.text||''):undefined};
  else if(e.type==='content_block_delta'&&e.delta?.type==='text_delta'&&msg.content[e.index])msg.content[e.index].text+=e.delta.text;
  else if(e.type==='message_delta'){if(e.delta?.stop_reason)msg.stop_reason=e.delta.stop_reason;Object.assign(msg.usage,e.usage||{});if(Number.isSafeInteger(e.usage?.output_tokens))finalOutput=true;}
 }
 if(!finalOutput)delete msg.usage.output_tokens;
 msg.content=msg.content.filter(Boolean);return msg;
}
export const unstream=(provider,data)=>provider==='anthropic'&&typeof data?.event_stream==='string'?anthropicMessageFromStream(data.event_stream):data;
const cloudflareModel=s=>typeof s==='string'&&/^@cf\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(s)&&s.length<=120;
export const transientProviderError=error=>{const match=/^Provider request failed \((\d{3})\)\.$/.exec(error?.message||'');if(match)return Number(match[1])===429||Number(match[1])>=500;return error instanceof TypeError||error?.name==='AbortError'||error?.name==='TimeoutError';};
const validModel=s=>typeof s==='string'&&s.length>=2&&s.length<=120&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(s);
const validReason=s=>typeof s==='string'&&s.trim().length>=12&&s.length<=500&&!/[<>\u0000-\u001f]/.test(s);
const one=async(call,table,query)=>((await rest(call,table,{...query,limit:'1'}))||[])[0]||null;
export const roleForPurpose=purpose=>purpose==='research_analysis'?'research_analysis':purpose==='draft_review'||purpose==='repair_review'||purpose==='publication_review'?'independent_review':'blueprint_generation';
function toBase64(bytes){let s='';for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i]);return btoa(s);}
function fromBase64(s){need(typeof s==='string'&&s.length<=4096&&/^[A-Za-z0-9+/]*={0,2}$/.test(s),503,'Invalid encrypted provider credential.');return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
async function masterKey(env){const raw=env.SPRY_PROVIDER_KEY_ENCRYPTION_SECRET;need(typeof raw==='string'&&/^[0-9a-fA-F]{64}$/.test(raw),503,'Provider credential encryption secret not configured.');const bytes=Uint8Array.from(raw.match(/../g),s=>parseInt(s,16));return crypto.subtle.importKey('raw',bytes,{name:'AES-GCM'},false,['encrypt','decrypt']);}
export async function encryptProviderKey(env,secret){need(typeof secret==='string'&&secret.length>=20&&secret.length<=512&&/^[\x21-\x7e]+$/.test(secret),400,'Use an actual provider API key (20–512 nonspace characters).');const iv=crypto.getRandomValues(new Uint8Array(12));const key=await masterKey(env);const result=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('WKYS_PROVIDER_KEY_V1')},key,new TextEncoder().encode(secret)));return {ciphertext:toBase64(result),nonce:toBase64(iv),hint:secret.slice(-4)};}
export async function decryptProviderKey(env,item){need(item?.ciphertext&&item?.nonce,503,'Provider key unavailable.','KEY_UNREADABLE');try{const key=await masterKey(env);const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromBase64(item.nonce),additionalData:new TextEncoder().encode('WKYS_PROVIDER_KEY_V1')},key,fromBase64(item.ciphertext));return new TextDecoder('utf-8',{fatal:true}).decode(clear);}catch{need(false,503,'Provider credential cannot be decrypted; restore the matching encryption secret.','KEY_UNREADABLE');}}
export function configuredRoute({provider,model,enabled,input_rate,output_rate}){
 need(PROVIDERS.includes(provider)&&(provider==='cloudflare'?cloudflareModel(model):validModel(model))&&typeof enabled==='boolean',503,'Invalid owner AI routing policy.','ROUTE_INVALID');
 need(Number.isSafeInteger(input_rate)&&input_rate>0&&input_rate<=1000000&&Number.isSafeInteger(output_rate)&&output_rate>0&&output_rate<=1000000,503,'Explicit conservative provider token ceilings required.','ROUTE_INVALID');
 return {provider,model,enabled,input_rate,output_rate};
}
export async function resolveModelRoute(env,call,purpose){
 const role=roleForPurpose(purpose);const selected=await one(call,'spry_ai_model_roles',{role:'eq.'+role,select:'role,provider,model,enabled,input_rate,output_rate,version'});
 if(selected){const route=configuredRoute(selected);need(route.enabled,503,`The ${role} AI role is disabled by the owner.`,'ROLE_DISABLED');const sealed=await one(call,'spry_ai_provider_keys',{provider:'eq.'+route.provider,select:'ciphertext,nonce,account_id'});const key=await decryptProviderKey(env,sealed);return {...route,role,source:'owner_dashboard',key,account_id:sealed?.account_id||null};}
 // Explicit migration compatibility: existing OpenAI production installs retain
 // their env-secret model until an owner chooses a dashboard route. No key is
 // copied from env to the DB, and no silent alternate provider fallback occurs.
 need(role!=='research_analysis',503,'Optional research analysis has no selected model.');
 const model=role==='independent_review'?(env.SPRY_REVIEW_MODEL||env.SPRY_AI_MODEL):env.SPRY_AI_MODEL;
 need(typeof env.SPRY_AI_KEY==='string'&&env.SPRY_AI_KEY.length>=12&&validModel(model),503,`AI ${role} model unavailable.`,'ROUTE_UNSET');
 return {role,provider:'openai',model,key:env.SPRY_AI_KEY,source:'legacy_environment'};
}
// Cloudflare Workers AI is a SECONDARY service, never an implicit replacement.
// The founder must configure a restricted Workers AI token, exact account ID,
// per-role model and conservative rates. Missing/corrupt settings fail closed.
export async function resolveFallbackRoute(env,call,role){
 const [policy,choice]=await Promise.all([
  one(call,'spry_ai_operations',{id:'eq.true',select:'paused'}),
  one(call,'spry_ai_fallback_roles',{role:'eq.'+role,select:'role,provider,model,enabled,input_rate,output_rate,version'})
 ]);
 need(policy&&typeof policy.paused==='boolean',503,'Private AI operations policy unavailable.');
 if(policy.paused||!choice?.enabled)return null;
 need(choice.provider==='cloudflare'&&cloudflareModel(choice.model),503,'Invalid Cloudflare fallback configuration.');
 const route=configuredRoute(choice);
 const credential=await one(call,'spry_ai_provider_keys',{provider:'eq.cloudflare',select:'ciphertext,nonce,account_id'});
 need(/^[a-f0-9]{32}$/i.test(credential?.account_id||''),503,'Cloudflare Workers AI account ID missing.');
 const key=await decryptProviderKey(env,credential);
 return {...route,role,source:'owner_fallback',key,account_id:credential.account_id};
}
export async function ensureFallbackIndependence(call,role,route){
 if(role!=='independent_review')return;
 const [generation,generationFallback]=await Promise.all([
  one(call,'spry_ai_model_roles',{role:'eq.blueprint_generation',select:'provider,model,enabled'}),
  one(call,'spry_ai_fallback_roles',{role:'eq.blueprint_generation',select:'provider,model,enabled'})
 ]);
 need(!generation?.enabled||generation.provider!==route.provider||generation.model!==route.model,409,'Fallback QA must use a different model from generation.');
 need(!generationFallback?.enabled||generationFallback.provider!==route.provider||generationFallback.model!==route.model,409,'Fallback QA must use a different model from generation fallback.');
}
// Checkout guard (her ruling 10 Dec 2026: never take $1,500 for a Blueprint production cannot write).
// The same resolver and checks the Blueprint job runs (assessmentModel): a writer route, an independent reviewer
// route (release needs its QA), neither on Cloudflare, and each passing the private client-text lane (a Gemini key
// only when it matches SPRY_GEMINI_PAID_KEY_SHA256). Any failure (no row, disabled, key that will not
// decrypt, unreadable database) is "not ready", never a pass. It clears once both routes pass these checks.
export const WRITER_GATES=Object.freeze([
 'ROUTE_UNSET','ROLE_DISABLED','ROUTE_INVALID','KEY_UNREADABLE','LANE_REFUSED',
 'PROVIDER_PROHIBITED','REVIEWER_NOT_INDEPENDENT','CONFIG_UNREADABLE','BUDGET_ZERO','AI_PAUSED'
]);
export async function blueprintWriterGate(env,call){
 let step='blueprint_generation';
 try{
  const writer=await resolveModelRoute(env,call,'generation');need(writer.provider!=='cloudflare',503,'Cloudflare writer prohibited.','PROVIDER_PROHIBITED');await assertClientTextRoute(writer,env);
  step='independent_review';const reviewer=await resolveModelRoute(env,call,'publication_review');need(reviewer.provider!=='cloudflare',503,'Cloudflare reviewer prohibited.','PROVIDER_PROHIBITED');await assertClientTextRoute(reviewer,env);
  await ensureIndependentReviewer(env,call,reviewer);
  // The money side (18 Dec 2026: both roles set opened checkout while the AI budget was $0, so a paid order could not be
  // written): a zero daily or per-Blueprint ceiling, or the emergency pause, closes checkout and shows the notice again.
  step='budget';const [budget,ops]=await Promise.all([one(call,'spry_ai_budget',{id:'eq.true',select:'daily_microusd,assessment_microusd'}),one(call,'spry_ai_operations',{id:'eq.true',select:'paused'})]);
  need(Number(budget?.daily_microusd)>0&&Number(budget?.assessment_microusd)>0,503,'AI budget is zero.','BUDGET_ZERO');
  need(ops?.paused===false,503,'AI operations are paused.','AI_PAUSED');
  return {ready:true,gate:null,role:null};
 }catch(e){
  const code=e instanceof HttpError?e.code:undefined;
  const gate=code===REFUSED?'LANE_REFUSED':WRITER_GATES.includes(code)?code:'CONFIG_UNREADABLE';
  const status=Number.isInteger(e?.status)?String(e.status):'unknown';
  console.error('BLUEPRINT_WRITER_UNAVAILABLE',step,status,gate);
  return {ready:false,gate,role:step.toUpperCase()};
 }
}
export const blueprintWriterReady=async(env,call)=>(await blueprintWriterGate(env,call)).ready;
export async function researchAnalysisEnabled(call){const r=await one(call,'spry_ai_model_roles',{role:'eq.research_analysis',select:'enabled'});return r?.enabled===true;}
export async function ensureIndependentReviewer(env,call,route){if(route.role!=='independent_review')return;const generation=await one(call,'spry_ai_model_roles',{role:'eq.blueprint_generation',select:'provider,model,enabled'});const gp=generation?.enabled?generation.provider:'openai',gm=generation?.enabled?generation.model:env.SPRY_AI_MODEL;need(gp!==route.provider||gm!==route.model,409,'Independent QA must use a different model from Blueprint generation.','REVIEWER_NOT_INDEPENDENT');}
function normalizedMessages(messages){need(Array.isArray(messages)&&messages.length>=1&&messages.length<=30,400,'Invalid AI message sequence.');return messages.map(m=>{need(['system','user','assistant'].includes(m?.role)&&typeof m.content==='string'&&m.content.length<=MESSAGE_MAX,400,'Invalid AI message content.');return {role:m.role,content:m.content};});}
export function modelRequest(route,messages,{thinking=true}={}){const list=normalizedMessages(messages);const system=list.filter(m=>m.role==='system').map(m=>m.content).join('\n\n');const conversation=list.filter(m=>m.role!=='system');need(conversation.length>0,400,'AI user content missing.');
 if(route.provider==='openai')return {url:'https://api.openai.com/v1/chat/completions',options:{method:'POST',headers:{Authorization:'Bearer '+route.key,'Content-Type':'application/json'},body:JSON.stringify({model:route.model,messages:list,max_completion_tokens:6000})}};
 // Claude: adaptive thinking at high effort for the writer (Opus 5.5 rejects a thinking budget; effort is the control),
 // streamed. max_tokens bounds thinking AND text together and equals the output the database reserves.
 if(route.provider==='anthropic')return {url:'https://api.anthropic.com/v1/messages',options:{method:'POST',headers:{'x-api-key':route.key,'anthropic-version':'2023-06-01','Content-Type':'application/json'},body:JSON.stringify({model:route.model,max_tokens:maxOutputFor(route),stream:true,thinking:{type:'adaptive'},output_config:{effort:route.role==='blueprint_generation'?CLAUDE_WRITER_EFFORT:'medium'},...(system?{system:system.length>=1024?[{type:'text',text:system,cache_control:{type:'ephemeral'}}]:system}:{}),messages:conversation})}};
 if(route.provider==='gemini')return {url:'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(route.model)+':generateContent',options:{method:'POST',headers:{'x-goog-api-key':route.key,'Content-Type':'application/json'},body:JSON.stringify({...(system?{systemInstruction:{parts:[{text:system}]}}:{}),contents:conversation.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),generationConfig:{maxOutputTokens:maxOutputFor(route),responseMimeType:'application/json',...(route.role==='independent_review'&&thinking?{thinkingConfig:{thinkingLevel:REVIEW_THINKING_LEVEL}}:{})}})}}; // every assessment call expects JSON
 if(route.provider==='cloudflare'){
  need(cloudflareModel(route.model)&&/^[a-f0-9]{32}$/i.test(route.account_id||''),503,'Cloudflare Workers AI route unavailable.');
  return {url:'https://api.cloudflare.com/client/v4/accounts/'+route.account_id+'/ai/run/'+route.model,options:{method:'POST',headers:{Authorization:'Bearer '+route.key,'Content-Type':'application/json'},body:JSON.stringify({messages:list,max_tokens:6000,stream:false})}};
 }
 need(false,503,'Unsupported AI provider.');
}
// Billed tokens as the provider reports them. Claude input includes cache writes and reads; Gemini output
// includes thinking tokens (billed as output). Anything not reported is null, never 0.
export function providerUsage(provider,data){const n=v=>Number.isSafeInteger(v)&&v>=0;let p,c;data=unstream(provider,data);
 if(provider==='openai'){p=data?.usage?.prompt_tokens;c=data?.usage?.completion_tokens;}
 else if(provider==='anthropic'){const u=data?.usage;p=n(u?.input_tokens)?u.input_tokens+(u.cache_creation_input_tokens||0)+(u.cache_read_input_tokens||0):undefined;c=u?.output_tokens;}
 else if(provider==='gemini'){const u=data?.usageMetadata;p=u?.promptTokenCount;c=n(u?.candidatesTokenCount)?u.candidatesTokenCount+(n(u.thoughtsTokenCount)?u.thoughtsTokenCount:0):undefined;}
 else if(provider==='cloudflare'){const u=data?.result?.usage;p=u?.prompt_tokens??u?.input_tokens;c=u?.completion_tokens??u?.output_tokens;}
 return n(p)&&n(c)?{prompt_tokens:p,completion_tokens:c}:null;
}
export function readModelResponse(provider,data){let value,finish;data=unstream(provider,data);
 if(provider==='openai'){value=data?.choices?.[0]?.message?.content;finish=data?.choices?.[0]?.finish_reason;need(finish==='stop',502,'AI reply incomplete or truncated.');}
 else if(provider==='anthropic'){value=data?.content?.filter(x=>x.type==='text').map(x=>x.text).join('');finish=data?.stop_reason;need(finish==='end_turn',502,finish==='refusal'?'Claude declined the request.':'Claude reply incomplete or truncated.',finish==='max_tokens'?'MODEL_CUT_OFF':undefined);}
 else if(provider==='gemini'){const c=data?.candidates?.[0];value=c?.content?.parts?.filter(x=>typeof x.text==='string'&&x.thought!==true).map(x=>x.text).join('');finish=c?.finishReason;need(finish==='STOP',502,'Gemini reply incomplete or blocked.',finish==='MAX_TOKENS'?'MODEL_CUT_OFF':undefined);}
 else if(provider==='cloudflare'){need(data?.success===true&&Array.isArray(data?.errors)&&data.errors.length===0,502,'Cloudflare Workers AI response rejected.');value=data?.result?.response;}
 else need(false,503,'Unsupported AI provider.');
 need(typeof value==='string'&&value.trim().length>0&&value.length<=REPORT_MAX,502,'Invalid AI response.');
 return {value,usage:providerUsage(provider,data)};
}
export async function modelProviderAdmin({path,method,body,ownerRpc,serviceRpc,env}){
 need(await ownerRpc('spry_blueprint_owner_allowed',{})===true,403,'Owner MFA is required to manage AI providers.');
 if(path==='admin/ai-providers'&&method==='GET'){
  const data=await ownerRpc('spry_ai_provider_overview',{});
  need(data&&Array.isArray(data.roles)&&Array.isArray(data.providers),503,'AI provider owner policy unavailable.');
  const ops=await ownerRpc('spry_ai_operations_overview',{});need(ops&&Array.isArray(ops.fallbacks)&&ops.budget,503,'Owner AI cost controls unavailable.');
  return {roles:data.roles,providers:[...data.providers,...(ops.cloudflare_credential?[ops.cloudflare_credential]:[])],ops,descriptions:MODEL_ROLES,legacy:{blueprint_generation:{provider:'openai',model:env.SPRY_AI_MODEL||null},independent_review:{provider:'openai',model:env.SPRY_REVIEW_MODEL||env.SPRY_AI_MODEL||null}},encryption_ready:/^[a-fA-F0-9]{64}$/.test(env.SPRY_PROVIDER_KEY_ENCRYPTION_SECRET||'')};
 }
 if(path==='admin/ai-providers/key'&&method==='POST'){
  need(PROVIDERS.includes(body.provider)&&validReason(body.reason)&&['save','revoke'].includes(body.action)&&Number.isSafeInteger(body.expected_version)&&body.expected_version>=0,400,'Invalid credential change.');
  const values=body.action==='save'?await encryptProviderKey(env,body.api_key):{ciphertext:null,nonce:null,hint:''};
  if(body.provider==='cloudflare'){
   need(/^[a-f0-9]{32}$/i.test(body.account_id||''),400,'Enter the exact Cloudflare account ID (32 hexadecimal characters).');
   return {saved:await ownerRpc('spry_ai_cloudflare_credential_set',{p_ciphertext:values.ciphertext,p_nonce:values.nonce,p_hint:values.hint,p_account_id:body.account_id.toLowerCase(),p_expected:body.expected_version,p_reason:body.reason})};
  }
  return {saved:await ownerRpc('spry_ai_provider_key_set',{p_provider:body.provider,p_ciphertext:values.ciphertext,p_nonce:values.nonce,p_hint:values.hint,p_expected:body.expected_version,p_reason:body.reason})};
 }
 if(path==='admin/ai-providers/role'&&method==='POST'){
  need(roles.includes(body.role)&&PROVIDERS.includes(body.provider)&&validModel(body.model)&&typeof body.enabled==='boolean'&&Number.isSafeInteger(body.expected_version)&&body.expected_version>=0&&validReason(body.reason),400,'Invalid role assignment.');
  const r=configuredRoute({provider:body.provider,model:body.model,enabled:body.enabled,input_rate:body.input_rate,output_rate:body.output_rate});
  if(body.role==='independent_review'&&r.enabled){const gen=await one(serviceRpc,'spry_ai_model_roles',{role:'eq.blueprint_generation',select:'provider,model,enabled'});const gp=gen?.enabled?gen.provider:'openai',gm=gen?.enabled?gen.model:env.SPRY_AI_MODEL;need(gp!==r.provider||gm!==r.model,409,'Independent reviewer must be a different model.');}
  if(body.role==='blueprint_generation'&&r.enabled){const review=await one(serviceRpc,'spry_ai_model_roles',{role:'eq.independent_review',select:'provider,model,enabled'});const rp=review?.enabled?review.provider:'openai',rm=review?.enabled?review.model:env.SPRY_REVIEW_MODEL||env.SPRY_AI_MODEL;need(rp!==r.provider||rm!==r.model,409,'Blueprint generator must differ from independent reviewer.');}
  return {saved:await ownerRpc('spry_ai_model_role_set',{p_role:body.role,p_provider:r.provider,p_model:r.model,p_enabled:r.enabled,p_input_rate:r.input_rate,p_output_rate:r.output_rate,p_expected:body.expected_version,p_reason:body.reason})};
 }
 if(path==='admin/ai-providers/fallback'&&method==='POST'){
  need(roles.includes(body.role)&&body.provider==='cloudflare'&&cloudflareModel(body.model)&&typeof body.enabled==='boolean'&&Number.isSafeInteger(body.expected_version)&&body.expected_version>=0&&validReason(body.reason),400,'Invalid Cloudflare fallback policy.');
  const rate=v=>Number.isSafeInteger(v)&&v>=1&&v<=1000000;
  need(rate(body.input_rate)&&rate(body.output_rate),400,'Conservative fallback token rates required.');
  return {saved:await ownerRpc('spry_ai_fallback_role_set',{p_role:body.role,p_model:body.model,p_enabled:body.enabled,p_input_rate:body.input_rate,p_output_rate:body.output_rate,p_expected:body.expected_version,p_reason:body.reason})};
 }
 if(path==='admin/ai-providers/budget'&&method==='POST'){
  const limit=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
  need(limit(body.daily_microusd)&&limit(body.assessment_microusd)&&limit(body.research_daily_microusd)&&typeof body.paused==='boolean'&&Number.isSafeInteger(body.expected_version)&&body.expected_version>=1&&validReason(body.reason),400,'Invalid owner budget limits.');
  if(body.paused===false)need(body.daily_microusd>0&&body.assessment_microusd>0,400,'Positive daily and per-Blueprint limits are required to enable AI.');
  return {saved:await ownerRpc('spry_ai_operations_budget_set',{p_daily:body.daily_microusd,p_assessment:body.assessment_microusd,p_research:body.research_daily_microusd,p_paused:body.paused,p_expected:body.expected_version,p_reason:body.reason})};
 }
 need(false,404,'Unknown private AI provider operation.');
}
