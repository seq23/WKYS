// Every paid model call in the acceptance runner (Claude, Gemini, OpenAI) passes through this gate, or not at all.
// - OFF unless the allow switch holds exactly ALLOW_VALUE, set on the command line after the owner's yes;
//   off = a named stop before any call, never a skip that reads as a pass.
// - Per run: at most MAX_CALLS calls across all vendors and at most MAX_USD estimated spend. Before each call the
//   gate adds that call's WORST case (every request byte counted as an input token, the request's own output cap
//   fully used, Claude cache writes at 1.25x) to what is already spent; over the cap = refused before it leaves
//   the machine. A call with no output cap, or a model with no price below, is refused (it cannot be bounded).
// - Every call and refusal is one JSON line in the run's log: vendor, model, status, tokens, estimated USD.
//   Usage the provider did not report is logged as null, counted in `unknownUsage`, and charged at its worst case.
// - A Gemini 429 naming the free tier stops the run (GEMINI_FREE_TIER): free-tier traffic may be used for training.
// - Keys, prompts and replies are never logged.
import {appendFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {dirname,isAbsolute,join} from 'node:path';
import {anthropicMessageFromStream} from '../../server/ai-providers.mjs';
import {GENEROUS_BUDGET} from '../activation/acceptance-inventory.mjs';
// 30 calls and $100 a run: production's own limits for one Blueprint (spry_reserve_assessment_provider: 30 calls a job;
// GENEROUS_BUDGET.blueprint: $100, her engine ceiling of 20 Dec 2026), so a paid TEST run is refused where production would be and nowhere sooner. It was 14
// calls and $22, set for the one-piece writer: the v7 writer makes 6 to 8 calls an attempt (free runs, 13 Dec 2026) before
// the trade step, the owner's checks and one retry, so a run could be cut off after its money was spent. Her yes: "NO
// SPEND LIMIT FOR THE PAID TEST FOR JUST 3 AND FOR THE 8". The switch value names the cap, so a new cap needs a new yes.
export const ALLOW_VALUE='PAID_AI_TEST_CALLS_MAX_30_USD_1000';
export const MAX_CALLS=30;
export const MAX_USD=GENEROUS_BUDGET.blueprint/1e6;
// USD per million tokens. Conservative: Gemini at its >200K-prompt tier; checked 4 Dec 2026 (Anthropic model table,
// Google AI Studio pricing page, OpenAI pricing).
export const PRICES=Object.freeze({
 'claude-opus-5-5':{in:4,out:20},
 'gemini-3.1-pro-preview':{in:4,out:18},
 'gpt-4.1-mini':{in:0.4,out:1.6}
});
const VENDORS=Object.freeze({'https://api.anthropic.com':'anthropic','https://generativelanguage.googleapis.com':'gemini','https://api.openai.com':'openai'});
export class GateStop extends Error{constructor(code,message){super(code+': '+message);this.code=code;}}
export function describeRequest(input,options={}){
 const u=new URL(typeof input==='string'||input instanceof URL?input:input.url);
 const vendor=VENDORS[u.origin]||null;let body=null;try{body=JSON.parse(options.body);}catch{}
 const bytes=Buffer.byteLength(typeof options.body==='string'?options.body:'');
 let model=null,maxOut=null;
 if(vendor==='anthropic'){model=body?.model??null;maxOut=body?.max_tokens??null;}
 else if(vendor==='openai'){model=body?.model??null;maxOut=body?.max_completion_tokens??body?.max_tokens??null;}
 else if(vendor==='gemini'){model=/\/models\/([^/:]+):generateContent$/.exec(u.pathname)?.[1]??null;maxOut=body?.generationConfig?.maxOutputTokens??null;}
 return {vendor,model,bytes,maxOut};
}
export function usageOf(vendor,data){
 const n=v=>Number.isSafeInteger(v)&&v>=0;let p,c;
 if(vendor==='anthropic'){const u=data?.usage;p=n(u?.input_tokens)?u.input_tokens+(u.cache_creation_input_tokens||0)+(u.cache_read_input_tokens||0):undefined;c=u?.output_tokens;}
 else if(vendor==='gemini'){const u=data?.usageMetadata;p=u?.promptTokenCount;c=n(u?.candidatesTokenCount)?u.candidatesTokenCount+(n(u.thoughtsTokenCount)?u.thoughtsTokenCount:0):undefined;}
 else if(vendor==='openai'){p=data?.usage?.prompt_tokens;c=data?.usage?.completion_tokens;}
 return n(p)&&n(c)?{prompt_tokens:p,completion_tokens:c}:null;
}
const usd=(price,inTok,outTok,inFactor=1)=>(inTok*price.in*inFactor+outTok*price.out)/1e6;
export function answerShape(text){const t=String(text||''),trim=t.trim();let json_ok=false,error_at=null;try{const v=JSON.parse(t);json_ok=!!v&&typeof v==='object'&&!Array.isArray(v);}catch(e){const m=/position (\d+)/.exec(String(e?.message));error_at=m?+m[1]:null;}
 const kind=c=>c===undefined?'empty':c==='{'||c==='}'?c:c==='`'?'fence':/[A-Za-z]/.test(c)?'letter':'other';return {json_ok,starts:kind(trim[0]),ends:kind(trim[trim.length-1]),error_at,chars:t.length};}
export function paidAIGate({allow,logPath,runId,fetcher,max=MAX_CALLS,maxUsd=MAX_USD,clock=()=>new Date().toISOString()}){
 if(allow!==ALLOW_VALUE)throw new GateStop('PAID_AI_SWITCH_OFF','paid AI calls are off (set WKYS_ACCEPTANCE_PAID_AI_ALLOW to run them)');
 if(typeof logPath!=='string'||!isAbsolute(logPath))throw new GateStop('PAID_AI_LOG_MISSING','an absolute call-log path is required');
 if(!Number.isSafeInteger(max)||max<1||max>MAX_CALLS)throw new GateStop('PAID_AI_CAP_INVALID','call cap must be 1..'+MAX_CALLS);
 if(typeof maxUsd!=='number'||!(maxUsd>0)||maxUsd>MAX_USD)throw new GateStop('PAID_AI_CAP_INVALID','dollar cap must be above 0 and at most '+MAX_USD);
 if(typeof fetcher!=='function')throw new GateStop('PAID_AI_FETCH_MISSING','no network function');
 mkdirSync(dirname(logPath),{recursive:true,mode:0o700});
 const totals={calls:0,refused:0,failed:0,prompt_tokens:0,completion_tokens:0,unknownUsage:0,usd:0,byVendor:{}};
 const log=row=>appendFileSync(logPath,JSON.stringify({run:runId,at:clock(),...row})+'\n',{mode:0o600});
 const refuse=(row,code,message)=>{totals.refused++;log({...row,refused:true,reason:code});throw new GateStop(code,message);};
 // Paid TEST p10 and p11 on 0d713fa (10 Dec 2026): Anthropic answered 400 in ~400 ms and the log kept only the status, so
 // the cause (credit, spend limit, bad request) could not be read. Any provider failure now keeps the provider's own error
 // type and message, cut to 300 characters, with anything shaped like a key or token replaced; never a key, prompt or answer.
 const scrub=v=>String(v??'').replace(/\b(?:sk-[A-Za-z0-9_-]{6,}|AIza[0-9A-Za-z_-]{10,}|(?:Bearer|key=)\s*\S+|[A-Za-z0-9_-]{32,})/g,'[redacted]').slice(0,300);
 const providerError=data=>{const e=data?.error;if(!e)return null;return {type:scrub(e.type??e.status??e.code??''),message:scrub(e.message??'')};};
 // A streamed reply can fail after its 200: the first 'error' event in the stream is its cause (unreadable if malformed).
 const streamErrorOf=raw=>{for(const block of String(raw).split(/\r?\n\r?\n/)){const lines=block.split(/\r?\n/),line=lines.find(l=>l.startsWith('data:'));let e=null;try{e=line?JSON.parse(line.slice(5).trim()):null;}catch{}
  if(e?.type==='error')return providerError(e)??{type:'unreadable',message:''};if(!e&&lines.some(l=>/^event:\s*error\s*$/.test(l)))return {type:'unreadable',message:''};}return null;};
 async function gatedFetch(input,options={}){
  const {vendor,model,bytes,maxOut}=describeRequest(input,options);const base={n:totals.calls+1,vendor,model};
  if(!vendor)refuse(base,'PAID_AI_VENDOR_UNKNOWN','not a gated model vendor');
  const price=PRICES[model];
  if(!price)refuse(base,'PAID_AI_MODEL_UNPRICED','model '+model+' has no price in the gate');
  if(!Number.isSafeInteger(maxOut)||maxOut<1)refuse(base,'PAID_AI_UNBOUNDED','request has no output cap');
  if(totals.calls>=max)refuse(base,'PAID_AI_CALL_CAP','call '+(totals.calls+1)+' refused (max '+max+' per run)');
  const worst=usd(price,bytes,maxOut,vendor==='anthropic'?1.25:1);
  if(totals.usd+worst>maxUsd)refuse({...base,worst_usd:+worst.toFixed(4)},'PAID_AI_USD_CAP','call would pass $'+maxUsd+' (spent $'+totals.usd.toFixed(4)+', worst case $'+worst.toFixed(4)+')');
  const n=++totals.calls;const v=totals.byVendor[vendor]||(totals.byVendor[vendor]={calls:0,usd:0});v.calls++;
  const charge=x=>{totals.usd+=x;v.usd+=x;};
  let response;const started=Date.now();
  try{response=await fetcher(input,options);}catch(e){totals.failed++;charge(worst);totals.unknownUsage++;log({n,vendor,model,status:null,error:String(e?.name||'Error'),provider_error:{type:scrub(e?.cause?.code??e?.name??'Error'),message:scrub([e?.message,e?.cause?.message].filter(Boolean).join(': '))},prompt_tokens:null,completion_tokens:null,usd:null,charged_worst_usd:+worst.toFixed(4),ms:Date.now()-started});throw e;}
  // Claude replies are streamed (server/ai-providers.mjs): rebuild the one message from the event stream with the
  // server's own parser, so a streamed answer's real usage is counted (not charged at worst case) and its text read.
  // Paid TEST p10 on 0d713fa (10 Dec 2026), call 3: HTTP 200, an empty answer after 40.6 s, charged at its worst case, and
  // no cause on record: the stream carried an 'error' event, the parser throws on it, and the throw was swallowed. The
  // stream's own error (type and message, scrubbed like any other provider error) is now read before parsing and logged.
  const stream=vendor==='anthropic'&&/text\/event-stream/i.test(response.headers.get('content-type')||'');
  let data=null,raw='';try{raw=await response.clone().text();}catch{}
  const streamError=stream?streamErrorOf(raw):null;
  try{data=stream?anthropicMessageFromStream(raw):JSON.parse(raw);}catch{}
  const usage=response.ok?usageOf(vendor,data):null;
  if(!response.ok||streamError)totals.failed++;
  let cost=null;
  if(usage){cost=usd(price,usage.prompt_tokens,usage.completion_tokens);totals.prompt_tokens+=usage.prompt_tokens;totals.completion_tokens+=usage.completion_tokens;charge(cost);}
  else if(response.ok){totals.unknownUsage++;charge(worst);}
  // A refused request (4xx) is not billed; a 5xx may have been, so it is charged at its worst case.
  else if(response.status>=500){totals.unknownUsage++;charge(worst);}
  // text_chars: size of the visible answer only (never its content), so thinking vs answer tokens can be told apart.
  const textChars=vendor==='anthropic'?(data?.content||[]).filter(b=>b?.type==='text').reduce((a,b)=>a+String(b.text||'').length,0):vendor==='gemini'?(data?.candidates?.[0]?.content?.parts||[]).filter(p=>p?.thought!==true).reduce((a,p)=>a+String(p.text||'').length,0):String(data?.choices?.[0]?.message?.content||'').length;
  const extra=vendor==='anthropic'?{stop_reason:data?.stop_reason??null,text_chars:textChars}:vendor==='gemini'?{finish:data?.candidates?.[0]?.finishReason??null,thoughts_tokens:data?.usageMetadata?.thoughtsTokenCount??null,text_chars:textChars}:{finish:data?.choices?.[0]?.finish_reason??null,text_chars:textChars};
  // Shape of the visible answer (never its content in the log): is it one JSON object, and how it starts and ends.
  // The intake is synthetic TEST data, so a non-JSON answer is kept beside the log (0600) for a human to read.
  const text=vendor==='anthropic'?(data?.content||[]).filter(b=>b?.type==='text').map(b=>String(b.text||'')).join(''):vendor==='gemini'?(data?.candidates?.[0]?.content?.parts||[]).filter(p=>p?.thought!==true).map(p=>String(p.text||'')).join(''):String(data?.choices?.[0]?.message?.content||'');
  const shape=response.ok?answerShape(text):null;
  if(shape&&!shape.json_ok)try{writeFileSync(join(dirname(logPath),'ai-reply-'+runId+'-'+n+'.txt'),text,{mode:0o600});}catch{}
  log({n,vendor,model,status:response.status,...(!response.ok?{provider_error:providerError(data)??{type:'unreadable',message:''}}:streamError?{provider_error:streamError}:{}),...(shape?{shape}:{}),prompt_tokens:usage?.prompt_tokens??null,completion_tokens:usage?.completion_tokens??null,usd:cost===null?null:+cost.toFixed(4),...(usage||!(response.ok||response.status>=500)?{}:{charged_worst_usd:+worst.toFixed(4)}),...extra,ms:Date.now()-started});
  if(vendor==='gemini'&&response.status===429&&/free_tier/i.test(JSON.stringify(data)||'')){log({n,vendor,model,refused:true,reason:'GEMINI_FREE_TIER'});throw new GateStop('GEMINI_FREE_TIER','the Gemini key is on the free tier (no billing); client intake must not go there');}
  return response;
 }
 return {fetch:gatedFetch,summary:()=>({...totals,usd:+totals.usd.toFixed(4),byVendor:Object.fromEntries(Object.entries(totals.byVendor).map(([k,x])=>[k,{calls:x.calls,usd:+x.usd.toFixed(4)}])),max,maxUsd})};
}
