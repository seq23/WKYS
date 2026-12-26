// The red URGENT alarm for a Blueprint that failed, stalled, or has waited on her review 48 hours after payment (her ruling 5 Dec 2026: at most 2 retries,
// then "alerted by email its urgent and red and needs my attn asap"). The database queues the alarm in the
// same transaction as the failure (supabase/blueprint-generous-urgent.sql); this sends it to her private
// inbox only (SPRY_URGENT_ALERT_TO), through the site's existing Resend sender. Rule 0: an alarm that
// cannot be sent is never marked sent; a missing recipient or sender throws, so the scheduler lane goes red.
import {rpc,rest,need,emailOK,remote} from './funnel.mjs';
import {buyerGiftPs,renderBrandedEmailHtml} from './referral-codes.mjs';
import {REPLY_TO} from './contact.mjs';
import {founderVerdict,leadWith,needsOrder} from './founder-mail.mjs';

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
 if(details?.event==='held'&&details?.error_code==='AI_CALLS_CAP')return 'The Blueprint was held at 30 AI calls (AI_CALLS_CAP), not failed, by an earlier rule that no longer exists. The client has not been told anything and its finished steps are saved. Generate it again from the console: it now runs on, and you are told if its cost grows.';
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
// Founder-walk alerts. Alert only: nothing here stops or holds a Blueprint (her words 20 Dec 2026: "i dont want cost to
// block a blueprint"). The event name is our own key (blueprint-urgent:<kind>:...), never read from a person's words.
export const COST_ALERT_USD=250,MARGIN_FLOOR=0.5;
const WATCH_EVENT=/^blueprint-urgent:(not-queued|cost-over|margin-low|calls-over):/;
const REVISION_EVENT=/^blueprint-urgent:revision-request:/;
const CAUSES={invite_needs_review:'the client\'s invite is waiting on your review (needs_review), so no email goes out',email_opt_out:'the client opted out of service email',contact_closed:'the client\'s record is closed',no_email_job:'no email job exists for this Blueprint (is the lifecycle sender running and campaigns on?)',job_waiting:'the email job is queued but more than 10 minutes late'};
export function watchCause(code){const c=String(code||'');if(CAUSES[c])return CAUSES[c];if(c.startsWith('invite_'))return 'the client\'s invite status is "'+c.slice(7)+'", not sent, so no email goes out';if(c.startsWith('job_failed')||c.startsWith('job_skipped'))return 'the email job '+c.slice(4).replace(':',' with code ')+'';return 'unknown (no cause recorded)';}
const usd=micro=>Number.isFinite(Number(micro))?'$'+(Number(micro)/1e6).toFixed(2):'unknown';
const usdc=cents=>Number.isFinite(Number(cents))?'$'+(Number(cents)/100).toFixed(2):'unknown';
export function watchEmail(details){
 const ev=details?.event,order=details?.order_id||null;
 const spend=Number(details?.spend_microusd),paid=Number(details?.paid_cents);
 const marginPct=Number.isFinite(spend)&&Number.isFinite(paid)&&paid>0?Math.round((1-spend/1e6/(paid/100))*100):null;
 let title,what,steps;
 if(ev==='not-queued'){title='is published but its email is not on its way';what='The Blueprint was published more than 10 minutes ago and the "your Blueprint is ready" email has not been sent. Cause: '+watchCause(details?.cause)+'.';
  steps=['Open the founder console: https://wekeepyouspry.com/founder (Blueprints, then this client).','Fix the cause above, then use Retry delivery on the Blueprint. The client can still sign in and find it meanwhile.'];}
 else if(ev==='cost-over'){title='has cost over $'+COST_ALERT_USD+' in AI';what='AI spend on this Blueprint is '+usd(spend)+' (alert at $'+COST_ALERT_USD+'). Nothing was stopped; it keeps running.';
  steps=['Open the founder console and check what the Blueprint has been doing (many retries, or an unusually large order).','Nothing needs doing if the Blueprint is on track.'];}
 else if(ev==='margin-low'){title='is under a 50% margin';what='AI spend is '+usd(spend)+' on a '+usdc(paid)+' order'+(marginPct===null?'':' (margin about '+marginPct+'%)')+'. Your floor is 50%. Nothing was stopped.';
  steps=['Open the founder console and look at why this Blueprint cost so much.','Nothing needs doing if you accept this one.'];}
 else if(ev==='calls-over'){title='passed 30 AI calls';what='The Blueprint draft has used '+(Number.isSafeInteger(details?.ai_calls)?details.ai_calls:'more than 30')+' AI calls. It keeps going; there is no cap on calls. Only the $1,000 database budget can stop it.';
  steps=['Open the founder console and look at whether it is looping.','Nothing needs doing if it finishes.'];}
 else{title='needs a look';what='Unknown watch event.';steps=['Open the founder console: https://wekeepyouspry.com/founder.'];}
 const facts=[['Order',order||'not found (check the client below)'],['Client workspace',details?.client_id||'unknown'],['What happened',what]];
 const banner=ev==='not-queued'?'NOT SENT BY EMAIL (the client can still sign in and read it)':'HEADS UP (nothing is blocked, the client has not been affected)';
 const text=banner+':\n\n'+facts.map(([k,v])=>k+': '+v).join('\n')+'\n\nWhat to do:\n'+steps.map((x,i)=>(i+1)+'. '+x).join('\n')+'\n';
 const html='<div style="font-family:Arial,sans-serif;max-width:600px"><div style="background:#7a4b00;color:#fff;padding:16px 20px;font-size:20px;font-weight:bold">Heads up: a Blueprint '+esc(title)+'</div><table style="border-collapse:collapse;margin:16px 0;font-size:15px">'+facts.map(([k,v])=>'<tr><td style="padding:4px 12px 4px 0;color:#555;vertical-align:top">'+esc(k)+'</td><td style="padding:4px 0;color:#111">'+esc(v)+'</td></tr>').join('')+'</table><p style="font-weight:bold;margin:16px 0 4px">What to do</p><ol style="margin:0;padding-left:20px;font-size:15px">'+steps.map(x=>'<li style="margin:4px 0">'+esc(x)+'</li>').join('')+'</ol></div>';
 return {title,text,html};
}
// A client's free-revision request (her words 20 Dec 2026: "a box or something for issues w their blueprint that goes to me").
// The text is the client's, so it is escaped in the html and never read as an instruction; it is printed as a quote.
// The address the customer's receipt goes to: the person who wrote the request, else the order's email. Pure.
export function revisionAckTo(details){return [details?.sent_by,details?.customer?.email].find(v=>typeof v==='string'&&emailOK(v.trim()))?.trim()||null;}
export function revisionRequestEmail(details){
 const order=details?.order_id||null,until=Date.parse(details?.revision_until||'');
 const inside=Number.isFinite(until)&&until>Date.now()&&details?.revision_used!==true;
 const msg=String(details?.message||'').slice(0,30000);
 // Her ask 20 Dec 2026: "how will i tell which customer it is": who it is leads the subject and the facts.
 const one=v=>typeof v==='string'&&v.trim()?v.replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,120):'';
 const cu=details?.customer&&typeof details.customer==='object'?details.customer:{};
 const who=one(cu.business)||one(cu.prepared_for)||one(cu.name),email=one(cu.email),sentBy=one(details?.sent_by);
 const window=details?.revision_used===true?'The free revision was already used. Fixing this one is your call.'
  :!Number.isFinite(until)?'The free-revision window could not be read. Check the client in the console before you decide.'
  :inside?'Inside the 7-day free-revision window (until '+new Date(until).toISOString().slice(0,10)+'). You can fix this one free.'
  :'Outside the 7-day free-revision window (it ended '+new Date(until).toISOString().slice(0,10)+'). Fixing it is your call.';
 const subject='Revision request from '+(who||'a client')+(email?' ('+email+')':'')+(inside?' (inside the free window)':'')+' · order '+short(order);
 const facts=[['Customer',[one(cu.name),email].filter(Boolean).join(' · ')||'not found (check the workspace below)'],...(one(cu.business)?[['Business',one(cu.business)]]:[]),
  ...(one(cu.prepared_for)&&one(cu.prepared_for)!==one(cu.business)?[['Prepared for',one(cu.prepared_for)]]:[]),...(sentBy&&sentBy!==email?[['Sent by',sentBy]]:[]),
  ['Order',order||'not found (check the client below)'],['Client workspace',details?.client_id||'unknown'],['Window',window]];
 const cid=typeof details?.client_id==='string'&&/^[0-9a-f-]{36}$/i.test(details.client_id)?details.client_id:null;
 const steps=['Open this client in the founder console: https://wekeepyouspry.com/founder'+(cid?'?client='+cid:'')+(cid?' (it opens on this client; then Client revision).':' (Blueprints, then this client, then Client revision).'),
  // Since 20 Dec 2026 the AI drafts every revision on its own the moment the client sends it (auto-revision.sql), so the steps
  // say that; the older "write your instructions first" steps sent the founder to a button that no longer gates anything.
  'The AI is already drafting a revised Blueprint from what the client wrote. Their words are a quote to the writer, never an order. Reload the client in a few minutes.',
  'Read the draft and what changed, then approve it. If it is wrong, open the Client Revision Assistant, write what to fix and what the writer must not do, and generate again.',
  'Nothing goes to the client until you approve it, unless you turned on automatic send. '+(revisionAckTo(details)
   ?'The client got an email receipt that we have their request'+(inside?' and that the revised Blueprint comes within 7 days.':' and that you will reply.')
   :'We have no email for this client, so they got no receipt: reply to them yourself.')];
 const text='A client asked for a fix to their Blueprint.\n\n'+facts.map(([k,v])=>k+': '+v).join('\n')+'\n\nWhat the client wrote:\n'+msg.split('\n').map(l=>'> '+l).join('\n')+'\n\nWhat to do:\n'+steps.map((x,i)=>(i+1)+'. '+x).join('\n')+'\n';
 const html='<div style="font-family:Arial,sans-serif;max-width:600px"><div style="background:#1f4e3d;color:#fff;padding:16px 20px;font-size:20px;font-weight:bold">A client asked for a fix to their Blueprint</div><table style="border-collapse:collapse;margin:16px 0;font-size:15px">'+facts.map(([k,v])=>'<tr><td style="padding:4px 12px 4px 0;color:#555;vertical-align:top">'+esc(k)+'</td><td style="padding:4px 0">'+esc(v)+'</td></tr>').join('')+'</table><p style="font-size:15px;margin:0 0 4px">What the client wrote:</p><blockquote style="margin:0 0 16px;padding:8px 12px;border-left:3px solid #999;background:#f6f6f6;white-space:pre-wrap;font-size:15px">'+esc(msg)+'</blockquote><p style="font-size:15px;margin:0 0 4px">What to do:</p><ol style="font-size:15px;margin:0 0 12px;padding-left:22px">'+steps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol></div>';
 return {subject,text,html};
}
// The customer's receipt for a revision request (TEST walk 21 Dec 2026: the customer pressed send and heard nothing). Pure.
// Inside the free window it promises the revised Blueprint within 7 days; outside it promises only a reply, never free work.
// Public copy never says how a Blueprint is made.
export const REVISION_ACK_SUBJECT='We have your Blueprint revision request';
export function revisionAckEmail(details,gift={text:'',html:''}){
 const until=Date.parse(details?.revision_until||'');
 const inside=Number.isFinite(until)&&until>Date.now()&&details?.revision_used!==true;
 const cu=details?.customer&&typeof details.customer==='object'?details.customer:{};
 const first=String(cu.name||'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim().split(/\s+/)[0]||'';
 const msg=String(details?.message||'').replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g,' ').trim().slice(0,1500);
 const body=[(first&&!/^test$/i.test(first)?'Hi '+first+',':'Hello,'),
  'We have your request to change your SPRY AI Blueprint. Here is what you sent:',
  msg.split('\n').map(l=>'> '+l).join('\n'),
  inside?'Your revised Blueprint will be in your private workspace within 7 days, and we will email you the moment it is ready. This revision is included free.'
   :'We will read it and reply to you by email. Your free revision window has ended, so we will tell you first if a change needs extra work.',
  'Anything else to change? Add it in your workspace or reply to this email.'].join('\n\n');
 const text=body+(gift.text?'\n\n'+gift.text:'');
 const html=renderBrandedEmailHtml({subject:REVISION_ACK_SUBJECT,bodyText:body,referralHtml:gift.html||''});
 return {subject:REVISION_ACK_SUBJECT,text,html};
}
// Sends the receipt to revisionAckTo(details). No address: nothing to retry, and the founder email already says so (true).
// A failed send returns false and the caller keeps the alarm queued, so the receipt is retried; the founder email is not sent
// twice because both sends carry a fixed Idempotency-Key (engineering check on #292: a lost receipt was silent).
async function sendRevisionAck(env,call,job,details){
 const to=revisionAckTo(details);
 if(!to)return true;
 let gift={text:'',html:''};
 const cid=typeof details?.client_id==='string'&&/^[0-9a-f-]{36}$/i.test(details.client_id)?details.client_id:null;
 if(cid){const ct=(await rest(call,'spry_contacts',{client_id:'eq.'+cid,select:'id,email',limit:'1'}).catch(()=>null))?.[0];if(ct?.id)gift=await buyerGiftPs(env,call,ct.id,ct.email);}
 const mail=revisionAckEmail(details,gift);
 const result=await remote('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'wkys-revack-'+job.id},body:JSON.stringify({from:env.SPRY_EMAIL_FROM,reply_to:REPLY_TO,to:[to],subject:mail.subject,text:mail.text,html:mail.html})});
 return typeof result?.id==='string';
}
// One alarm per call. Returns {processed:false} when there is none, {processed:true,state} otherwise.
export async function urgentTick(env,call){
 await rpc(call,'spry_enqueue_blueprint_stalls',{});
 // Founder-walk alerts (published but not emailed, cost, margin, call count): tell, never block. A failure here must not hide the stall alarms.
 await rpc(call,'spry_enqueue_blueprint_watch',{}).catch(()=>null);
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
  const key=String(job.event_key||''),watch=WATCH_EVENT.test(key),revision=REVISION_EVENT.test(key);
  const details=await rpc(call,revision?'spry_revision_request_details':watch?'spry_blueprint_watch_details':'spry_blueprint_urgent_details',{p_id:job.id,p_lease:job.lease});
  need(details&&typeof details==='object',502,'Urgent alarm details unavailable.');
  const alert=revision?revisionRequestEmail(details):watch?watchEmail(details):urgentEmail(details);
  // The stored order and review flags say what this is; a review of a sale joins that sale's thread.
  const category=revision?'revision':needsOrder(String(details.event))?String(details.event):'automation_failure';
  const verdict=await founderVerdict(env,call,{category,orderId:details.order_id,clientId:details.client_id,attempts:job.attempts});
  // Her ask 20 Dec 2026: who it is stays in the subject of a revision request.
  if(revision&&verdict)verdict.subject+=' — '+alert.subject.replace(/^Revision request /,'');
  // The order code stays in an alarm's subject; a note in the sale thread keeps the sale's subject.
  else if(verdict&&details.order_id&&!verdict.subject.startsWith('Re: '))verdict.subject+=' · order '+short(details.order_id);
  const mail=leadWith(verdict,alert);
  const result=await remote('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'wkys-urgent-'+job.id},body:JSON.stringify({from:env.SPRY_EMAIL_FROM,to:[to],subject:mail.subject,text:mail.text,html:mail.html,headers:{...mail.headers,'X-Priority':'1','Importance':'high'}})});
  need(typeof result?.id==='string'&&result.id.length>0&&result.id.length<=200,502,'Missing mail receipt.');
  // The customer's receipt must arrive too: a failure throws, so the alarm is retried (and after URGENT_MAX_SENDS tries the lane goes red).
  if(revision)need(await sendRevisionAck(env,call,job,details),502,'Revision receipt not sent.');
  state='sent';
 }catch{state=job.attempts>=URGENT_MAX_SENDS?'failed':'queued';}
 return finish(state);
}
