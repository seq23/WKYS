// When Alex cannot answer, the developer is told (at most once an hour; the free-allowance stop once a UTC day), through the site's existing
// Resend sender and urgent-alert recipients (SPRY_URGENT_ALERT_TO, one or more addresses). Alex has no
// fallback answer: a failure is loud. This never throws and never changes what the visitor is told.
const sentThisHour=new Map();
export const recipients=env=>String(env?.SPRY_URGENT_ALERT_TO||'').split(/[,;\s]+/).filter(x=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0,5);
async function claim(env,key){
 try{
  const db=env?.CONCIERGE_DB;if(!db?.prepare)return null;
  await db.prepare('CREATE TABLE IF NOT EXISTS concierge_usage(k TEXT PRIMARY KEY,n INTEGER NOT NULL,day TEXT NOT NULL)').run();
  const row=await db.prepare('INSERT INTO concierge_usage(k,n,day) VALUES(?1,1,?2) ON CONFLICT(k) DO NOTHING RETURNING n').bind(key,key.split(':')[1].slice(0,10)).first();
  return row?.n===1;
 }catch{return null;}
}
// One mail per window: the window id (an hour, or a UTC day) is claimed in D1 so every instance agrees, and in memory when D1 is unreadable.
// Returns 'sent', 'skipped' (already told this window) or 'failed' (could not tell anyone; logged).
async function tell(env,{kind,win,subject,text,send}){
 try{
  if(sentThisHour.get(kind)===win)return 'skipped';
  const claimed=await claim(env,'alert:'+win+(kind==='hour'?'':':'+kind));
  if(claimed===false){sentThisHour.set(kind,win);return 'skipped';}
  const to=recipients(env);
  if(!to.length||!env?.SPRY_RESEND_KEY||!env?.SPRY_EMAIL_FROM){console.error('ALEX_ALERT_UNCONFIGURED',kind);return 'failed';}
  sentThisHour.set(kind,win);
  const res=await send('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'wkys-alex-'+kind+'-'+win},body:JSON.stringify({from:env.SPRY_EMAIL_FROM,to,subject,text}),signal:AbortSignal.timeout(8000)});
  if(!res.ok){sentThisHour.delete(kind);console.error('ALEX_ALERT_SEND_FAILED',res.status);return 'failed';}
  return 'sent';
 }catch{console.error('ALEX_ALERT_ERROR');return 'failed';}
}
export async function alertAlexDown(env,code,{now=new Date(),send=fetch}={}){
 const text=`Alex is not answering buyers on wekeepyouspry.com.\n\nReason code: ${code}\nTime (UTC): ${now.toISOString()}\n\nBuyers see "Alex isn't answering right now" with the contact email. There is no fallback answer. You get this email at most once an hour.\n\nWhat each code means:\n- not_configured: the Pages project lost the Workers AI binding, the CONCIERGE_DB binding or a SPRY_CONCIERGE_* setting.\n- budget_unreadable: the call-count database could not be read.\n- model_failed: Workers AI returned an error or nothing.\n- spend_unreadable: what an answer cost could not be written down.\n\nThe deploy's live check (scripts/live-endpoints-check.mjs, workflow Alex live check) turns main red on the same failures.`;
 return tell(env,{kind:'hour',win:now.toISOString().slice(0,13),subject:'ALEX IS DOWN ('+code+') on wekeepyouspry.com',text,send});
}
// One answer broke a rule twice and was not shown. Alex is up, so this never says he is down (30 Dec 2026: one refused answer mailed "ALEX IS DOWN" while
// he was answering everyone). One calm mail a day; HELD_RUN of them in one hour means something is wrong with the model or a rule, and gets its own mail,
// which never uses up the hourly "ALEX IS DOWN". No visitor's words are in either.
export const HELD_RUN=5;
export async function alertAnswerHeld(env,rule,{now=new Date(),send=fetch}={}){
 const hour=now.toISOString().slice(0,13);let held=1;
 try{
  const db=env?.CONCIERGE_DB;
  if(db?.prepare){await db.prepare('CREATE TABLE IF NOT EXISTS concierge_usage(k TEXT PRIMARY KEY,n INTEGER NOT NULL,day TEXT NOT NULL)').run();
   held=(await db.prepare('INSERT INTO concierge_usage(k,n,day) VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n').bind('held:'+hour,hour.slice(0,10)).first())?.n??1;}
 }catch{}
 if(held>=HELD_RUN)return tell(env,{kind:'heldrun',win:hour,subject:`Alex: ${HELD_RUN} answers refused in one hour (needs a look)`,text:`Alex is up, but ${HELD_RUN} or more of his answers broke a rule twice in the last hour, so those visitors got no answer.\n\nThe latest rule: ${rule}\nTime (UTC): ${now.toISOString()}\n\nA rule may be refusing good answers, or the model may have changed. You get this at most once an hour.`,send});
 const text=`Alex is working. One of his answers broke a rule twice, so it was not shown and the visitor was asked to put the question another way.\n\nThe rule: ${rule}\nTime (UTC): ${now.toISOString()}\n\nThere is nothing to do. You get this at most once a day. If ${HELD_RUN} answers are refused within an hour you get a separate email.`;
 return tell(env,{kind:'held',win:hour.slice(0,10),subject:'Alex: one answer was refused (he is still answering)',text,send});
}
// Workers AI itself said the account's free daily allowance is used up. Nothing is broken and nobody can fix it before 00:00 UTC,
// so this is one calm mail a day, never the hourly "ALEX IS DOWN".
export async function alertAllowanceUsed(env,{now=new Date(),send=fetch}={}){
 const text=`Alex cannot answer until 00:00 UTC: the free AI allowance on the Cloudflare account is used up for today.\n\nTime (UTC): ${now.toISOString()}\n\nNothing is broken and no money is spent. Buyers see "Alex isn't answering right now" with the contact email until the allowance resets at 00:00 UTC (6 PM Central). The nightly question pages (the nightly question-page job) share this allowance. You get this email once a day.`;
 return tell(env,{kind:'allowance',win:now.toISOString().slice(0,10),subject:'Alex: free AI allowance used up until 00:00 UTC',text,send});
}
// Alex's paid use for the calendar month reached the stop she set ($5): he stops answering until the 1st (UTC). One mail a day while it holds.
export async function alertSpendStop(env,dollars,limit,{now=new Date(),send=fetch}={}){
 const amount='$'+Number(dollars).toFixed(2);
 const text=`Alex has stopped answering: his paid AI use this month reached ${amount} (the stop is ${'$'+limit}, her ruling 22 Dec 2026).\n\nTime (UTC): ${now.toISOString()}\n\nBuyers see "Alex isn't answering right now" with the contact email. There is no fallback answer. He answers again on the 1st of next month (UTC); to raise the stop, change MONTHLY_PAID_STOP_DOLLARS in server/concierge-budget.mjs. The amount counts Alex's own neurons past the 1,000 a day the free allowance always leaves him, at the published Workers AI price, so it is an upper bound. You get this email once a day while the stop holds.`;
 return tell(env,{kind:'spend',win:now.toISOString().slice(0,10),subject:'Alex stopped: paid AI use reached '+amount+' this month',text,send});
}
// One Blueprint asked for an unusual number of tool lookups. Nothing was stopped; she looks and decides.
export async function alertResearchRunaway(env,count,{now=new Date(),send=fetch}={}){
 const text=`One Blueprint is running ${Number(count)} tool lookups, far more than usual. Nothing was stopped or cut: every lookup runs and the Blueprint carries on.\n\nTime (UTC): ${now.toISOString()}\n\nIf this looks like a runaway, the switch is SPRY_LIVE_TOOL_RESEARCH=false (turns live tool research off). You get this email at most once a day.`;
 return tell(env,{kind:'research',win:now.toISOString().slice(0,10),subject:'WKYS: one Blueprint is running '+Number(count)+' tool lookups (nothing stopped)',text,send});
}
export function resetAlertMemory(){sentThisHour.clear();}
