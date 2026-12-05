import {rpc,need,uuid} from './funnel.mjs';
import {conversionEnabled} from './conversion-operations.mjs';
export const experimentsEnabled=env=>conversionEnabled(env)&&env.SPRY_P3_EXPERIMENTS_ENABLED==='true';
export async function bindLifecyclePayload(env,call,job,payload){
 if(experimentsEnabled(env)&&job.kind==='p2_sample'){
  const actual=await rpc(call,'spry_p3_bind_sample_payload',{p_id:job.id,p_lease:job.lease_id,p_payload:payload});
  need(typeof actual==='string'&&actual.length>0,409,'Lifecycle payload not authorized.');
  // The DB may change only the subject. No variation of recipient, body, consent or links.
  const a=JSON.parse(actual),b=JSON.parse(payload);const variant='Preview the 19 sections of your AI Blueprint';
  need(a.subject===b.subject||a.subject===variant,409,'Unexpected experimental subject.');
  const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
  need(stable({...a,subject:b.subject})===stable(b),409,'Unexpected experimental payload.');
  return actual;
 }
 need(await rpc(call,'spry_bind_lifecycle_payload',{p_id:job.id,p_lease:job.lease_id,p_payload:payload})===true,409,'Lifecycle payload not authorized.');return payload;
}
export async function experimentAdmin(env,call,user,method,body){
 need(conversionEnabled(env),404,'Conversion operations not enabled.');
 if(method==='GET'){
  if(!experimentsEnabled(env))return {enabled:false};
  const result=await rpc(call,'spry_p3_experiment_summary',{});need(result?.baseline&&Array.isArray(result.arms),502,'Experiment data unavailable.');return {enabled:true,...result};
 }
 need(experimentsEnabled(env),503,'Experiments are disabled.');
 need(uuid.test(user?.id||''),403,'Owner required.');
 if(body.action==='start')return rpc(call,'spry_p3_experiment_start',{p_actor:user.id});
 if(body.action==='stop'){need(uuid.test(body.id||''),400,'Invalid experiment.');return {stopped:await rpc(call,'spry_p3_experiment_stop',{p_actor:user.id,p_id:body.id})===true};}
 need(false,400,'Unknown experiment action.');
}
export async function maintainExperiment(env,call){if(!experimentsEnabled(env))return null;const result=await rpc(call,'spry_p3_experiment_guard',{});need(typeof result==='string',502,'Experiment guard unavailable.');return result;}
