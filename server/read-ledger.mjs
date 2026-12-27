// The owner's cost record for the AI reads outside the five draft purposes: the word check, the tool name read and its
// name check, the price wording read, the vendor page check and the figure check (supabase/read-usage-ledger.sql). One
// row per real call: reserved before it is sent, recorded after. It never stops or fails a read: a ledger write that
// fails or hangs is logged by name and the read's answer is still used. Only counts are written, never any text.
import {rpc} from './funnel.mjs';
import {providerUsage} from './ai-providers.mjs';

export const LEDGER_WAIT_MS=5000;
// The draft the reads are for travels with env, because the readers are handed env and nothing else. Use the copy only
// for a read: it is not the same object as env.
export const withReadLedger=(env,call,job)=>call&&job?.id?{...env,SPRY_READ_LEDGER:{call,job:job.id}}:env;

async function write(ledger,purpose,name,args,wait){
 let timer;
 try{
  const out=await Promise.race([rpc(ledger.call,name,args),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timed out')),wait);})]);
  if(!out)throw new Error('refused');
  return out;
 }catch(e){console.error('READ_USAGE_NOT_RECORDED',purpose,name,String(e?.message||e).slice(0,120));return null;}
 finally{clearTimeout(timer);}
}

// Runs send() (one provider call that returns the provider's own reply) with its cost written down. request is the text
// sent, used only to count its bytes: the input bound until the provider reports the billed tokens.
export async function recordedRead(env,{provider,purpose,model,request,maxOutputTokens},send,wait=LEDGER_WAIT_MS){
 const ledger=env.SPRY_READ_LEDGER;
 if(!ledger)return send();
 const id=await write(ledger,purpose,'spry_reserve_read_usage',{p_provider:provider,p_purpose:purpose,p_model:model,
  p_input:new TextEncoder().encode(request).length+1024,p_output:maxOutputTokens,p_job:ledger.job},wait);
 const record=async(state,usage)=>{
  if(id)await write(ledger,purpose,'spry_record_assessment_usage',{p_id:id,p_state:state,p_input:usage?.prompt_tokens??null,p_output:usage?.completion_tokens??null},wait);
 };
 let data;
 try{data=await send();}
 catch(e){
  // Gemini does not bill a request it answers with an HTTP error (its billing page, read 27 Dec 2026). A timeout or a
  // dropped line may have been billed: it stays at the reserved bound.
  if(provider==='gemini'&&/^Provider request failed \(/.test(String(e?.message||'')))await record('received',{prompt_tokens:0,completion_tokens:0});
  else await record('uncertain',null);
  throw e;
 }
 const usage=providerUsage(provider,provider==='cloudflare'?{result:data}:data);
 await record(usage?'received':'uncertain',usage);
 return data;
}
