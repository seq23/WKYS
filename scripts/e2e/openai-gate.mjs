// Paid OpenAI calls in the acceptance runner pass through this gate, or not at all.
// - OFF unless the allow switch holds exactly ALLOW_VALUE (the coordinator sets it after the owner's yes);
//   off = a named stop before any call, never a skip that reads as a pass.
// - At most MAX_CALLS calls per run; call MAX_CALLS+1 is refused before it leaves the machine.
// - Every call (and every refusal) is one JSON line in the run's log: call number, status, model, tokens.
//   Usage the provider did not report is logged as null and counted in `unknownUsage`, never as 0.
import {appendFileSync,mkdirSync} from 'node:fs';
import {dirname,isAbsolute} from 'node:path';
export const ALLOW_VALUE='PAID_OPENAI_TEST_CALLS_MAX_10';
export const MAX_CALLS=10;
export class GateStop extends Error{constructor(code,message){super(code+': '+message);this.code=code;}}
export function openAIGate({allow,logPath,runId,fetcher,max=MAX_CALLS,clock=()=>new Date().toISOString()}){
 if(allow!==ALLOW_VALUE)throw new GateStop('OPENAI_SWITCH_OFF','paid OpenAI calls are off (set the allow switch to run them)');
 if(typeof logPath!=='string'||!isAbsolute(logPath))throw new GateStop('OPENAI_LOG_MISSING','an absolute call-log path is required');
 if(!Number.isSafeInteger(max)||max<1||max>MAX_CALLS)throw new GateStop('OPENAI_CAP_INVALID','cap must be 1..'+MAX_CALLS);
 if(typeof fetcher!=='function')throw new GateStop('OPENAI_FETCH_MISSING','no network function');
 mkdirSync(dirname(logPath),{recursive:true,mode:0o700});
 const totals={calls:0,refused:0,failed:0,prompt_tokens:0,completion_tokens:0,unknownUsage:0};
 const log=row=>appendFileSync(logPath,JSON.stringify({run:runId,at:clock(),...row})+'\n',{mode:0o600});
 async function gatedFetch(input,options={}){
  if(totals.calls>=max){totals.refused++;log({n:totals.calls+1,refused:true,reason:'cap '+max});throw new GateStop('OPENAI_CALL_CAP','call '+(totals.calls+1)+' refused (max '+max+' per run)');}
  const n=++totals.calls;let model=null;try{model=JSON.parse(options.body).model??null;}catch{}
  let response;
  try{response=await fetcher(input,options);}catch(e){totals.failed++;log({n,model,status:null,error:String(e?.name||'Error'),prompt_tokens:null,completion_tokens:null});throw e;}
  let usage=null;try{usage=(await response.clone().json())?.usage??null;}catch{}
  const p=usage?.prompt_tokens??usage?.input_tokens,c=usage?.completion_tokens??usage?.output_tokens;
  const known=Number.isSafeInteger(p)&&Number.isSafeInteger(c);
  if(known){totals.prompt_tokens+=p;totals.completion_tokens+=c;}else totals.unknownUsage++;
  if(!response.ok)totals.failed++;
  log({n,model,status:response.status,prompt_tokens:known?p:null,completion_tokens:known?c:null});
  return response;
 }
 return {fetch:gatedFetch,summary:()=>({...totals,max})};
}
