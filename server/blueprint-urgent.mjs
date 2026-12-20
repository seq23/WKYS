// The red URGENT alarm for a Blueprint that failed, stalled, or has waited on her review 48 hours after payment (her ruling 5 Dec 2026: at most 2 retries,
// then "alerted by email its urgent and red and needs my attn asap"). The database queues the alarm in the
// same transaction as the failure (supabase/blueprint-generous-urgent.sql); this sends it to her private
// inbox only (SPRY_URGENT_ALERT_TO), through the site's existing Resend sender. Rule 0: an alarm that
// cannot be sent is never marked sent; a missing recipient or sender throws, so the scheduler lane goes red.
import {rpc,rest,need,emailOK,remote} from './funnel.mjs';

export const URGENT_MAX_SENDS=8;
const REASONS=[
 [/^RETRY_LIMIT_MODEL_TRANSIENT$/,'The writing service was down or overloaded on all 3 tries.'],
 [/^RETRY_LIMIT_LEASE_EXPIRED$/,'All 3 tries ran out of time before the Blueprint was finished.'],
 [/^RESEARCH_CAP_BLOCKED$/,'The daily research budget is set to $0, so the research step could not run. Raise the research budget, then retry the Blueprint (the switch-on script sets it).'],
 [/^BUDGET_OR_LEASE_BLOCKED$/,'The AI budget refused the call: the daily AI budget, the daily research budget or the per-Blueprint cap is used up or set to $0, AI is paused, or the work ran out of time.'],
 [/^PROVIDER_CREDIT_EXHAUSTED$/,'The AI provider account is out of credit. Add credit to the Anthropic account, then retry the Blueprint.'],
 [/^MODEL_PROVIDER_REJECTED$/,'The AI provider refused the request (check the API key and the workspace spend limit).'],
 [/^PROVIDER_RECEIPT_UNCERTAIN$/,'A provider call could not be recorded, so it stopped rather than risk a double charge.'],
 [/EVIDENCE/,'The quality checks refused how the draft cited vendor research (a cited line must match the saved source exactly).'],
 [/^(QA|STRUCTURE|REVIEW|PUBLICATION)_/,'The quality checks refused the draft.'],
 [/^INTAKE_OR_ELIGIBILITY_CHANGED$/,'The order or intake changed while it was being written.']
];
export function plainReason(details){
 if(details?.event==='held'&&details?.error_code==='AI_CALLS_CAP')return 'The Blueprint used its 30 AI calls and is held (AI_CALLS_CAP), not failed: the client has not been told anything, and its finished steps are saved. It will not run again until the call cap is raised.';
 if(details?.event==='held')return 'The Blueprint is held (WRITER_CEILING), not failed: a writing run saved no new step, or it paused 20 times. The client has not been told anything, and its finished steps are saved.';
 if(details?.event==='stalled')return 'The Blueprint has been waiting to start for over 20 minutes. Automation is paused or the scheduler is not running.';
 if(details?.event==='review-waiting')return 'The Blueprint draft is finished and waiting on your review. The client paid over 48 hours ago and has not received it yet.';
 if(details?.event==='not-started')return 'The client submitted their answers over 30 minutes ago and no Blueprint has started (check AI consent on the intake and that automation is on).';
 const code=String(details?.error_code||'');const hit=REASONS.find(([re])=>re.test(code));
 return hit?hit[1]:'The Blueprint stopped with code '+(code||'UNKNOWN')+'.';
}
const short=id=>typeof id==='string'&&id.length>=8?id.slice(0,8):'unknown';
const hoursSince=t=>{const ms=Date.now()-Date.parse(t);return Number.isFinite(ms)&&ms>=0?Math.floor(ms/3600000):null;};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
export function urgentEmail(details){
 const order=details?.order_id||null,review=details?.event==='review-waiting';
 const what=details?.event==='failed'?'failed':details?.event==='stalled'?'is stuck':details?.event==='held'?'is held':review?'is waiting on your review':'has not started';
 const subject='🔴 URGENT: Blueprint for order '+short(order)+' '+what+' — needs you now';
 // A review reminder counts from payment: the intake answers (where the 72 hours start) always come after it,
 // so the hours left are a floor, never more than she really has.
 const waited=hoursSince(review?details?.paid_at:details?.submitted_at),left=waited===null?null:Math.max(0,72-waited);
 const promise=left===null?'unknown':review?'at least '+left+' hours (paid about '+waited+' hours ago; the 72 hours start when their intake answers arrive)':left+' hours (answers received about '+waited+' hours ago)';
 const facts=[
  ['Order',order||'not found (check the client below)'],['Paid',details?.paid_at||'unknown'],['Client workspace',details?.client_id||'unknown'],
  [review?'What is waiting':'What failed',plainReason(details)],
  ...(review?[]:[['Code',details?.error_code||details?.event||'none'],
  ['Tries',Number.isSafeInteger(details?.attempts)?String(details.attempts)+' of 3':'not started'],
  ['Every try',Array.isArray(details?.codes)&&details.codes.length?details.codes.filter(Boolean).join(', '):'none recorded']]),
  ['Time left on the 72-hour promise',promise]];
 const steps=review?['Open the founder console: https://wekeepyouspry.com/founder (Blueprints, then this client).',
  'Read the draft, change anything that needs it, and send it to the client.',
  'The client has not received their Blueprint. Nothing reaches them until you send it.']
  :['Open the founder console: https://wekeepyouspry.com/founder (Blueprints, then this client).',
  'If the cause is the API key, the budget, the spend limit or a provider outage, fix that first.',
  'Then generate the Blueprint again from the console, or finish it in the Blueprint editor, and review it before it goes to the client.',
  'The client has not been told anything. Nothing is sent to them until you send it.'];
 const text='URGENT: a paid Blueprint needs your attention now.\n\n'+facts.map(([k,v])=>k+': '+v).join('\n')+'\n\nWhat to do:\n'+steps.map((s,i)=>(i+1)+'. '+s).join('\n')+'\n';
 const html='<div style="font-family:Arial,sans-serif;max-width:600px"><div style="background:#b00020;color:#fff;padding:16px 20px;font-size:20px;font-weight:bold">🔴 URGENT: a paid Blueprint needs you now</div>'
  +'<table style="border-collapse:collapse;margin:16px 0;font-size:15px">'+facts.map(([k,v])=>'<tr><td style="padding:4px 12px 4px 0;color:#555;vertical-align:top">'+esc(k)+'</td><td style="padding:4px 0;color:#111">'+esc(v)+'</td></tr>').join('')+'</table>'
  +'<p style="font-weight:bold;color:#b00020;margin:16px 0 4px">What to do</p><ol style="margin:0;padding-left:20px;font-size:15px">'+steps.map(s=>'<li style="margin:4px 0">'+esc(s)+'</li>').join('')+'</ol></div>';
 return {subject,text,html};
}
// One alarm per call. Returns {processed:false} when there is none, {processed:true,state} otherwise.
export async function urgentTick(env,call){
 await rpc(call,'spry_enqueue_blueprint_stalls',{});
 const job=(await rpc(call,'spry_claim_blueprint_urgent',{}))?.[0];
 if(!job){
  // An alarm that could not be sent after URGENT_MAX_SENDS tries keeps the lane red until it is resolved.
  const dead=await rest(call,'spry_wl_notifications',{category:'eq.blueprint_urgent',state:'eq.failed',select:'id',limit:'1'});
  return dead?.length?{processed:false,state:'failed'}:{processed:false};
 }
 const finish=async state=>{const updated=await rest(call,'spry_wl_notifications',{id:'eq.'+job.id,lease:'eq.'+job.lease,state:'eq.running'},'PATCH',{state,lease:null,next_at:new Date(Date.now()+Math.min(600,60*job.attempts)*1000).toISOString()});need(updated?.length===1,409,'Urgent alarm lease lost.');return {processed:true,state:state==='sent'?'done':state};};
 const to=env.SPRY_URGENT_ALERT_TO;
 // A missing recipient or sender is never a quiet skip: the alarm stays queued and the lane fails.
 if(!emailOK(to)||!env.SPRY_RESEND_KEY||!env.SPRY_EMAIL_FROM){await finish('queued');throw new Error('URGENT_ALERT_UNCONFIGURED');}
 let state='queued';
 try{
  const details=await rpc(call,'spry_blueprint_urgent_details',{p_id:job.id,p_lease:job.lease});
  need(details&&typeof details==='object',502,'Urgent alarm details unavailable.');
  const mail=urgentEmail(details);
  const result=await remote('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'wkys-urgent-'+job.id},body:JSON.stringify({from:env.SPRY_EMAIL_FROM,to:[to],subject:mail.subject,text:mail.text,html:mail.html,headers:{'X-Priority':'1','Importance':'high'}})});
  need(typeof result?.id==='string'&&result.id.length>0&&result.id.length<=200,502,'Missing mail receipt.');
  state='sent';
 }catch{state=job.attempts>=URGENT_MAX_SENDS?'failed':'queued';}
 return finish(state);
}
