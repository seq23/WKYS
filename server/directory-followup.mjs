// What happens around the directory guide email (server/directory-email.mjs), her yes 22 Dec 2026:
// 1. a working unsubscribe link in that email, kept in the site's existing opt-out record (spry_marketing_preferences);
// 2. readers who ticked the email box are also saved in PumpGTM for review. No sequence is attached there, so PumpGTM
//    sends them nothing.
import {rest,remote,uuid,HttpError} from './funnel.mjs';

const enc=new TextEncoder();
const eq=v=>'eq.'+v;

// The link's token is the contact id plus a signature, not a stored value: a stored one would create the preferences
// row at send time, and spry_marketing_optin never opts in a contact that already has a row. It is also the same on
// every retry, so the email body stays identical under one Resend idempotency key.
async function sign(env,contact){
  if(typeof env.SPRY_AUTOMATION_TOKEN!=='string'||env.SPRY_AUTOMATION_TOKEN.length<32)return null;
  const key=await crypto.subtle.importKey('raw',enc.encode(env.SPRY_AUTOMATION_TOKEN),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('wkys-guide-unsubscribe:'+contact)));
  return Array.from(bytes.slice(0,16),x=>x.toString(16).padStart(2,'0')).join('');
}
export const isGuideToken=t=>typeof t==='string'&&/^[0-9a-f-]{36}\.[0-9a-f]{32}$/.test(t);
export async function guideUnsubToken(env,contact){
  if(!uuid.test(contact||''))return null;
  const id=contact.toLowerCase(),mark=await sign(env,id);
  return mark?id+'.'+mark:null;
}
// Records the opt-out the same way spry_marketing_unsubscribe does: the first date is kept and queued emails are skipped.
export async function guideUnsubscribe(env,call,token){
  const id=isGuideToken(token)?token.slice(0,36):null,good=id&&await guideUnsubToken(env,id);
  let diff=good?0:1;if(good)for(let i=0;i<good.length;i++)diff|=good.charCodeAt(i)^token.charCodeAt(i);
  if(diff)throw new HttpError(400,'Invalid token.');
  // A contact whose record was deleted gets no email from us, so there is nothing left to opt out.
  if(!(await rest(call,'spry_contacts',{id:eq(id),select:'id',limit:'1'}))?.length)return true;
  const now=new Date().toISOString();
  await rest(call,'spry_marketing_preferences',{},'POST',{contact_id:id,unsubscribed_at:now},'resolution=ignore-duplicates,return=representation');
  await rest(call,'spry_marketing_preferences',{contact_id:eq(id),unsubscribed_at:'is.null'},'PATCH',{unsubscribed_at:now});
  await rest(call,'spry_marketing_jobs',{contact_id:eq(id),state:'eq.queued'},'PATCH',{state:'skipped',updated_at:now});
  return true;
}
async function optedOut(call,contact){
  const [prefs,contacts]=await Promise.all([
    rest(call,'spry_marketing_preferences',{contact_id:eq(contact),select:'unsubscribed_at,suppressed_at',limit:'1'}),
    rest(call,'spry_contacts',{id:eq(contact),select:'service_email_opt_out',limit:'1'})]);
  return !contacts?.length||contacts[0].service_email_opt_out===true||!!prefs?.[0]?.unsubscribed_at||!!prefs?.[0]?.suppressed_at;
}

// PumpGTM Play "Directory guide signups (Email it to me)". The revision is a guard on purpose: if someone edits the Play
// (for example attaches a sequence that emails people), PumpGTM refuses these signups until the number here is updated.
export const PUMPGTM_SIGNUPS=Object.freeze({url:'https://app.pumpgtm.com/api/v1/plays/1dc9a8ce-b374-4e8e-ae2b-c417bffd373d/webhook',revision:1});
export const PUMPGTM_TIMEOUT_MS=5000;
// Does nothing until SPRY_PUMPGTM_KEY (a Cloudflare Pages secret) is set. SPRY_PUMPGTM_DRY_RUN='true' has PumpGTM check
// the signup without saving it. Never throws: the reader already has the guide, and the site keeps its own record.
export async function sendGuideSignup(env,call,{id,contact,email}){
  if(!env.SPRY_PUMPGTM_KEY)return 'off';
  try{
    if(await optedOut(call,contact))return 'opted_out';
    await remote(PUMPGTM_SIGNUPS.url,{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_PUMPGTM_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({eventId:'wkys-directory-'+id,expectedRevision:PUMPGTM_SIGNUPS.revision,email,dryRun:env.SPRY_PUMPGTM_DRY_RUN==='true'})},PUMPGTM_TIMEOUT_MS);
    return 'sent';
  }catch(e){
    // The status only: never the address, the key or what PumpGTM answered.
    console.error('PUMPGTM_SIGNUP_FAILED',e instanceof HttpError?e.message:'NO_ANSWER');
    return 'failed';
  }
}
