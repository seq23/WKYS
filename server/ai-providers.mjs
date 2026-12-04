// WKYS private owner-selected AI routing. Credentials are AES-256-GCM encrypted
// before entering the database; API responses and customer projections never
// include keys, ciphertext, prompts, or private provider economics.
import {need,rest,remote} from './funnel.mjs';

export const PROVIDERS=Object.freeze(['openai','anthropic','gemini','cloudflare']);
export const MODEL_ROLES=Object.freeze({
 blueprint_generation:'Blueprint generation, structured drafts, bounded repair and selective regeneration',
 independent_review:'Independent Blueprint and implementation proposal quality review',
 research_analysis:'Optional evidence-grounded research analysis (not web retrieval or verified source evidence)'
});
const roles=Object.keys(MODEL_ROLES);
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
export async function decryptProviderKey(env,item){need(item?.ciphertext&&item?.nonce,503,'Provider key unavailable.');try{const key=await masterKey(env);const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromBase64(item.nonce),additionalData:new TextEncoder().encode('WKYS_PROVIDER_KEY_V1')},key,fromBase64(item.ciphertext));return new TextDecoder('utf-8',{fatal:true}).decode(clear);}catch{need(false,503,'Provider credential cannot be decrypted; restore the matching encryption secret.');}}
export function configuredRoute({provider,model,enabled,input_rate,output_rate}){
 need(PROVIDERS.includes(provider)&&(provider==='cloudflare'?cloudflareModel(model):validModel(model))&&typeof enabled==='boolean',503,'Invalid owner AI routing policy.');
 need(Number.isSafeInteger(input_rate)&&input_rate>0&&input_rate<=1000000&&Number.isSafeInteger(output_rate)&&output_rate>0&&output_rate<=1000000,503,'Explicit conservative provider token ceilings required.');
 return {provider,model,enabled,input_rate,output_rate};
}
export async function resolveModelRoute(env,call,purpose){
 const role=roleForPurpose(purpose);const selected=await one(call,'spry_ai_model_roles',{role:'eq.'+role,select:'role,provider,model,enabled,input_rate,output_rate,version'});
 if(selected){const route=configuredRoute(selected);need(route.enabled,503,`The ${role} AI role is disabled by the owner.`);const sealed=await one(call,'spry_ai_provider_keys',{provider:'eq.'+route.provider,select:'ciphertext,nonce,account_id'});const key=await decryptProviderKey(env,sealed);return {...route,role,source:'owner_dashboard',key,account_id:sealed?.account_id||null};}
 // Explicit migration compatibility: existing OpenAI production installs retain
 // their env-secret model until an owner chooses a dashboard route. No key is
 // copied from env to the DB, and no silent alternate provider fallback occurs.
 need(role!=='research_analysis',503,'Optional research analysis has no selected model.');
 const model=role==='independent_review'?(env.SPRY_REVIEW_MODEL||env.SPRY_AI_MODEL):env.SPRY_AI_MODEL;
 need(typeof env.SPRY_AI_KEY==='string'&&env.SPRY_AI_KEY.length>=12&&validModel(model),503,`AI ${role} model unavailable.`);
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
export async function researchAnalysisEnabled(call){const r=await one(call,'spry_ai_model_roles',{role:'eq.research_analysis',select:'enabled'});return r?.enabled===true;}
export async function ensureIndependentReviewer(env,call,route){if(route.role!=='independent_review')return;const generation=await one(call,'spry_ai_model_roles',{role:'eq.blueprint_generation',select:'provider,model,enabled'});const gp=generation?.enabled?generation.provider:'openai',gm=generation?.enabled?generation.model:env.SPRY_AI_MODEL;need(gp!==route.provider||gm!==route.model,409,'Independent QA must use a different model from Blueprint generation.');}
function normalizedMessages(messages){need(Array.isArray(messages)&&messages.length>=1&&messages.length<=30,400,'Invalid AI message sequence.');return messages.map(m=>{need(['system','user','assistant'].includes(m?.role)&&typeof m.content==='string'&&m.content.length<=250000,400,'Invalid AI message content.');return {role:m.role,content:m.content};});}
export function modelRequest(route,messages){const list=normalizedMessages(messages);const system=list.filter(m=>m.role==='system').map(m=>m.content).join('\n\n');const conversation=list.filter(m=>m.role!=='system');need(conversation.length>0,400,'AI user content missing.');
 if(route.provider==='openai')return {url:'https://api.openai.com/v1/chat/completions',options:{method:'POST',headers:{Authorization:'Bearer '+route.key,'Content-Type':'application/json'},body:JSON.stringify({model:route.model,messages:list,max_completion_tokens:6000})}};
 if(route.provider==='anthropic')return {url:'https://api.anthropic.com/v1/messages',options:{method:'POST',headers:{'x-api-key':route.key,'anthropic-version':'2023-06-01','Content-Type':'application/json'},body:JSON.stringify({model:route.model,max_tokens:6000,...(system?{system:system.length>=1024?[{type:'text',text:system,cache_control:{type:'ephemeral'}}]:system}:{}),messages:conversation})}};
 if(route.provider==='gemini')return {url:'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(route.model)+':generateContent',options:{method:'POST',headers:{'x-goog-api-key':route.key,'Content-Type':'application/json'},body:JSON.stringify({...(system?{systemInstruction:{parts:[{text:system}]}}:{}),contents:conversation.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),generationConfig:{maxOutputTokens:6000}})}};
 if(route.provider==='cloudflare'){
  need(cloudflareModel(route.model)&&/^[a-f0-9]{32}$/i.test(route.account_id||''),503,'Cloudflare Workers AI route unavailable.');
  return {url:'https://api.cloudflare.com/client/v4/accounts/'+route.account_id+'/ai/run/'+route.model,options:{method:'POST',headers:{Authorization:'Bearer '+route.key,'Content-Type':'application/json'},body:JSON.stringify({messages:list,max_tokens:6000,stream:false})}};
 }
 need(false,503,'Unsupported AI provider.');
}
export function readModelResponse(provider,data){let value,finish,usage;
 if(provider==='openai'){value=data?.choices?.[0]?.message?.content;finish=data?.choices?.[0]?.finish_reason;usage=data?.usage&&{prompt_tokens:data.usage.prompt_tokens,completion_tokens:data.usage.completion_tokens};need(finish==='stop',502,'AI reply incomplete or truncated.');}
 else if(provider==='anthropic'){value=data?.content?.filter(x=>x.type==='text').map(x=>x.text).join('');finish=data?.stop_reason;usage=data?.usage&&{prompt_tokens:data.usage.input_tokens,completion_tokens:data.usage.output_tokens};need(finish==='end_turn',502,'Claude reply incomplete or truncated.');}
 else if(provider==='gemini'){const c=data?.candidates?.[0];value=c?.content?.parts?.filter(x=>typeof x.text==='string').map(x=>x.text).join('');finish=c?.finishReason;usage=data?.usageMetadata&&{prompt_tokens:data.usageMetadata.promptTokenCount,completion_tokens:data.usageMetadata.candidatesTokenCount};need(finish==='STOP',502,'Gemini reply incomplete or blocked.');}
 else if(provider==='cloudflare'){need(data?.success===true&&Array.isArray(data?.errors)&&data.errors.length===0,502,'Cloudflare Workers AI response rejected.');value=data?.result?.response;usage=data?.result?.usage&&{prompt_tokens:data.result.usage.prompt_tokens??data.result.usage.input_tokens,completion_tokens:data.result.usage.completion_tokens??data.result.usage.output_tokens};}
 else need(false,503,'Unsupported AI provider.');
 need(typeof value==='string'&&value.trim().length>0&&value.length<=45000,502,'Invalid AI response.');
 return {value,usage:usage&&Number.isSafeInteger(usage.prompt_tokens)&&Number.isSafeInteger(usage.completion_tokens)?usage:null};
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
