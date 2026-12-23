// When Alex cannot answer, the developer is told (at most once an hour), through the site's existing
// Resend sender and urgent-alert recipients (SPRY_URGENT_ALERT_TO, one or more addresses). Alex has no
// fallback answer: a failure is loud. This never throws and never changes what the visitor is told.
const HOUR=3600000;
const sentThisHour=new Map();
export const recipients=env=>String(env?.SPRY_URGENT_ALERT_TO||'').split(/[,;\s]+/).filter(x=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0,5);
async function claimHour(env,hour){
 try{
  const db=env?.CONCIERGE_DB;if(!db?.prepare)return null;
  await db.prepare('CREATE TABLE IF NOT EXISTS concierge_usage(k TEXT PRIMARY KEY,n INTEGER NOT NULL,day TEXT NOT NULL)').run();
  const row=await db.prepare('INSERT INTO concierge_usage(k,n,day) VALUES(?1,1,?2) ON CONFLICT(k) DO NOTHING RETURNING n').bind('alert:'+hour,hour.slice(0,10)).first();
  return row?.n===1;
 }catch{return null;}
}
// Returns 'sent', 'skipped' (already told this hour) or 'failed' (could not tell anyone; logged).
export async function alertAlexDown(env,code,{now=new Date(),send=fetch}={}){
 try{
  const hour=now.toISOString().slice(0,13);
  if(sentThisHour.get('hour')===hour)return 'skipped';
  const claimed=await claimHour(env,hour);
  if(claimed===false){sentThisHour.set('hour',hour);return 'skipped';}
  const to=recipients(env);
  if(!to.length||!env?.SPRY_RESEND_KEY||!env?.SPRY_EMAIL_FROM){console.error('ALEX_ALERT_UNCONFIGURED',code);return 'failed';}
  sentThisHour.set('hour',hour);
  const text=`Alex is not answering buyers on wekeepyouspry.com.\n\nReason code: ${code}\nTime (UTC): ${now.toISOString()}\n\nBuyers see "Alex isn't answering right now" with the contact email. There is no fallback answer. You get this email at most once an hour.\n\nWhat each code means:\n- not_configured: the Pages project lost the Workers AI binding, the CONCIERGE_DB binding or a SPRY_CONCIERGE_* setting.\n- budget_unreadable: the call-count database could not be read.\n- daily_cap: today's calls reached the free-allowance cap (resets 00:00 UTC).\n- model_failed: Workers AI returned an error or nothing.\n- answer_rejected: the safety filter refused the model's answer.\n\nThe deploy's live check (scripts/live-endpoints-check.mjs (workflow Alex live check)) turns main red on the same failures.`;
  const res=await send('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'wkys-alex-down-'+hour},body:JSON.stringify({from:env.SPRY_EMAIL_FROM,to,subject:'ALEX IS DOWN ('+code+') on wekeepyouspry.com',text}),signal:AbortSignal.timeout(8000)});
  if(!res.ok){sentThisHour.delete('hour');console.error('ALEX_ALERT_SEND_FAILED',res.status);return 'failed';}
  return 'sent';
 }catch{console.error('ALEX_ALERT_ERROR');return 'failed';}
}
export function resetAlertMemory(){sentThisHour.clear();}
