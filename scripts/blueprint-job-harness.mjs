// The production Blueprint path for tests: a durable job, owner-dashboard routes (Claude Opus 5.5 writes, Gemini Pro
// checks, her 4 Dec 2026 ruling), sealed keys and metered reservations. Vendors are mocked; nothing leaves the machine.
// respond(messages,vendor) answers each call from the same {role,content} messages the server built.
import {encryptProviderKey} from '../server/ai-providers.mjs';
import {keyFingerprint} from '../server/client-text-lanes.mjs';
const CLAUDE_KEY='sk-ant-fixture-'+'c'.repeat(30),GEMINI_KEY='AIza'+'g'.repeat(35);
export const ROUTES=Object.freeze({blueprint_generation:{role:'blueprint_generation',provider:'anthropic',model:'claude-opus-5-5',enabled:true,input_rate:5,output_rate:20,version:1},
 independent_review:{role:'independent_review',provider:'gemini',model:'gemini-3.1-pro-preview',enabled:true,input_rate:4,output_rate:18,version:1}});
export const JOB=Object.freeze({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',lease_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',reserved_microusd:0});
export async function jobEnv(extra={}){
 const env={SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:'ab'.repeat(32),...extra};
 env.SPRY_GEMINI_PAID_KEY_SHA256=await keyFingerprint(GEMINI_KEY);
 return env;
}
const textOf=c=>typeof c==='string'?c:(c||[]).map(b=>b.text||'').join('');
// Claude is called with stream:true, so its answer is a server-sent event stream, as the real API sends it.
// A reply may be {text,stop_reason} to stand in for a cut-off Claude reply (stop_reason max_tokens), as production reads it
// after the stream (paid TEST 19 Dec 2026: a cut-off thrown by the lane read as a provider refusal and refused the order).
const claudeStream=reply=>{const {text,stop_reason}=typeof reply==='object'&&reply?reply:{text:reply,stop_reason:'end_turn'};return new Response([{type:'message_start',message:{usage:{input_tokens:900,output_tokens:1}}},{type:'content_block_start',index:0,content_block:{type:'text',text:''}},
 {type:'content_block_delta',index:0,delta:{type:'text_delta',text}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason},usage:{output_tokens:1400}},{type:'message_stop'}]
 .map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});};
export async function blueprintJob(env,respond){
 const sealed={anthropic:await encryptProviderKey(env,CLAUDE_KEY),gemini:await encryptProviderKey(env,GEMINI_KEY)};
 const vendors=[],reservations=[];
 const call=async(path,method,body)=>{
  const table=/^\/rest\/v1\/([a-z_]+)\?/.exec(path)?.[1],q=new URLSearchParams(path.split('?')[1]||'');
  if(table==='spry_contacts')return [{name:'Dana Reyes'}];
  if(table==='spry_ai_budget')return [{daily_microusd:150000000,assessment_microusd:40000000}];if(table==='spry_ai_operations')return [{paused:false}];
  if(table==='spry_ai_model_roles'){const r=ROUTES[q.get('role')?.slice(3)];return r?[r]:[];}
  if(table==='spry_ai_operations')return [{paused:false}];
  if(table==='spry_ai_fallback_roles')return [];
  if(table==='spry_ai_provider_keys')return [{...sealed[q.get('provider').slice(3)],account_id:null}];
  if(path.endsWith('/spry_reserve_assessment_provider')){reservations.push({provider:body.p_provider,purpose:body.p_purpose});return 'dddddddd-dddd-4ddd-8ddd-'+String(reservations.length).padStart(12,'0');}
  if(path.endsWith('/spry_record_assessment_usage'))return true;
  if(path.endsWith('/spry_record_bound_publication_review'))return body.p_id;
  throw Error('Unexpected call '+method+' '+path);
 };
 globalThis.fetch=async(url,opt)=>{
  const u=new URL(url),b=JSON.parse(opt.body);
  if(u.origin==='https://api.anthropic.com'){vendors.push('anthropic');const sys=textOf(b.system);
   return claudeStream(await respond([...(sys?[{role:'system',content:sys}]:[]),...b.messages.map(m=>({role:m.role,content:textOf(m.content)}))],'anthropic'));}
  if(u.origin==='https://generativelanguage.googleapis.com'){vendors.push('gemini');const sys=(b.systemInstruction?.parts||[]).map(p=>p.text).join('');
   const text=await respond([...(sys?[{role:'system',content:sys}]:[]),...b.contents.map(m=>({role:m.role==='model'?'assistant':'user',content:m.parts.map(p=>p.text).join('')}))],'gemini');
   // A reply may be {text,finishReason} to stand in for a cut-off Gemini reply (finishReason MAX_TOKENS).
   const r=typeof text==='object'&&text?text:{text,finishReason:'STOP'};
   return Response.json({candidates:[{content:{parts:[{text:r.text}]},finishReason:r.finishReason}],usageMetadata:{promptTokenCount:1200,candidatesTokenCount:80}});}
  throw Error('Blueprint call to an unexpected route: '+u.origin);
 };
 return {call,job:JOB,vendors,reservations};
}
