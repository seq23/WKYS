// A marked TEST copy of an email the product really produced (captured in local Mailpit), sent through the
// real Resend account from the production sender domain, to Resend's delivery simulator and, optionally,
// one named test inbox. The caller passes the real network fetch (an acceptance run's mail sink replaces the global one). Subject and body say TEST. Never a customer address. Reads Resend's own record back.
import assert from 'node:assert/strict';

export const SIMULATOR='delivered@resend.dev';
export const FROM='We Keep You Spry <concierge@wekeepyouspry.com>'; // production sender (scripts/activation/shared-wkys.mjs)
export const MARK='TEST COPY from a WKYS acceptance run. Not a real customer message; nothing to do.';

// Only the simulator or the one inbox the operator named for this run; never an address taken from the run's data.
export function testRecipients(inbox){
 const out=[SIMULATOR];
 if(inbox!==undefined&&inbox!==''){assert.match(inbox,/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i,'RESEND_TEST_INBOX_INVALID');assert.doesNotMatch(inbox,/@example\.invalid$/i);out.push(inbox);}
 return out;
}
export function testMessage({subject,text}){
 assert.ok(typeof subject==='string'&&subject.length>0&&typeof text==='string'&&text.length>0,'captured email required');
 return {from:FROM,subject:'TEST — '+subject,text:MARK+'\n\n'+text};
}

// tag: a second email of the same run (the welcome/sign-in invitation) gets its own idempotency keys, else Resend would
// return the first copy's id and send nothing.
export async function sendTestCopies({key,captured,inbox,runId,fetcher,tag='',wait=ms=>new Promise(r=>setTimeout(r,ms))}){
 assert.equal(typeof fetcher,'function','RESEND_FETCHER_REQUIRED'); assert.match(key||'',/^re_[A-Za-z0-9_-]{10,}$/,'RESEND_TEST_KEY_MISSING');assert.match(runId,/^[a-f0-9]{24}$/);
 const msg=testMessage(captured),api=(path,init={})=>fetcher('https://api.resend.com'+path,{...init,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',...init.headers},redirect:'manual',signal:AbortSignal.timeout(15000)});
 const sent=[];
 for(const to of testRecipients(inbox)){
  const r=await api('/emails',{method:'POST',headers:{'Idempotency-Key':'wkys-test-copy-'+runId+(tag?'-'+tag:'')+'-'+sent.length},body:JSON.stringify({...msg,to:[to]})});
  const body=await r.json().catch(()=>null);assert.ok(r.ok&&/^[a-f0-9-]{36}$/.test(body?.id||''),'RESEND_SEND_REFUSED_'+r.status);
  sent.push({to:to===SIMULATOR?SIMULATOR:'test-inbox',id:body.id});
 }
 // Resend's own record of each: the simulator must reach "delivered"; the inbox copy at least "sent".
 for(const s of sent){let last=null;for(let i=0;i<20&&!['delivered','bounced','complained'].includes(last);i++){const r=await api('/emails/'+s.id);if(r.status===404&&i<19){await wait(3000);continue;}const b=await r.json().catch(()=>null);assert.ok(r.ok,'RESEND_READBACK_'+r.status);last=b?.last_event??null;assert.equal(b.subject,msg.subject);if(last!=='delivered')await wait(3000);}s.lastEvent=last;}
 assert.equal(sent[0].lastEvent,'delivered','RESEND_SIMULATOR_NOT_DELIVERED');
 for(const s of sent.slice(1))assert.ok(['sent','delivered'].includes(s.lastEvent),'RESEND_INBOX_COPY_'+s.lastEvent);
 return {from:FROM,subject:msg.subject,sent};
}
