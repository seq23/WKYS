import {boundedText,need,emailOK} from './funnel.mjs';
export function calLink(value){try{const u=new URL(value);return u.origin==='https://cal.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\/?$/.test(u.pathname)?u.href:'';}catch{return '';}}
// Cal lists a booker's guests among the attendees too, and names them in its guests answer: the booker is the one left.
export function booker(attendees,guests){
 if(!Array.isArray(attendees))return null;
 const invited=new Set((Array.isArray(guests)?guests:[]).map(x=>String(x).toLowerCase()));
 const own=attendees.filter(a=>!invited.has(String(a?.email).toLowerCase()));
 return own.length===1&&emailOK(own[0]?.email)?own[0].email.toLowerCase():null;
}
export async function calEvent(request,env){
 const secret=env.SPRY_CAL_WEBHOOK_SECRET;need(typeof secret==='string'&&secret.length>=32,503,'Scheduling unavailable.');
 const raw=await boundedText(request,65536),sig=request.headers.get('X-Cal-Signature-256')||'';
 need(/^[a-f0-9]{64}$/i.test(sig),401,'Invalid signature.');
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 need(await crypto.subtle.verify('HMAC',key,Uint8Array.from(sig.match(/../g),v=>parseInt(v,16)),new TextEncoder().encode(raw)),401,'Invalid signature.');
 let e;try{e=JSON.parse(raw);}catch{need(false,400,'Invalid event.');}
 const p=e?.payload||{},kind=e?.triggerEvent;
 if(!['BOOKING_CREATED','BOOKING_RESCHEDULED','BOOKING_CANCELLED'].includes(kind))return null;
 const strategy=env.SPRY_CAL_STRATEGY_SLUG,presales=env.SPRY_CAL_PRESALES_SLUG;
 need(strategy&&presales&&strategy!==presales,503,'Scheduling types not configured.');
 const kickoff=env.SPRY_CAL_KICKOFF_ENABLED==='true'?env.SPRY_CAL_KICKOFF_SLUG:null;
 if(env.SPRY_CAL_KICKOFF_ENABLED==='true')need(kickoff&&kickoff!==strategy&&kickoff!==presales,503,'Kickoff scheduling type not configured.');
 if(p.type!==strategy&&p.type!==presales&&(!kickoff||p.type!==kickoff))return null;
 const uid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
 const start=Date.parse(p.startTime),end=Date.parse(p.endTime),at=Date.parse(e.createdAt);
 need(uid(p.uid)&&Number.isFinite(at)&&at<=Date.now()+300000&&Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end-start<=86400000,400,'Invalid booking event.');
 const email=booker(p.attendees,p.responses?.guests?.value);need(email,400,'Single booker required.');
 const old=p.rescheduleUid||p.rescheduledFromUid||null;
 need(old===null||uid(old),400,'Invalid predecessor.');
 if(kind!=='BOOKING_CANCELLED')need(p.status==='ACCEPTED',409,'Booking not confirmed.');
 if(kind==='BOOKING_RESCHEDULED')need(old&&old!==p.uid,409,'Reschedule predecessor required.');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');
 return {p_hash:digest,p_uid:p.uid,p_previous:old,p_kind:p.type===strategy?'strategy':p.type===presales?'presales':'kickoff',p_email:email,p_state:kind==='BOOKING_CANCELLED'?'cancelled':'confirmed',p_at:new Date(at).toISOString(),p_start:new Date(start).toISOString(),p_end:new Date(end).toISOString()};
}
