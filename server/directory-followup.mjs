// What happens around the directory guide email (server/directory-email.mjs), her yes 22 Dec 2026:
// 1. a working unsubscribe link in that email, kept in the site's existing opt-out record (spry_marketing_preferences);
// 2. readers who ticked the email box are also saved in PumpGTM for review. No sequence is attached there, so PumpGTM
//    sends them nothing.
// 3. the newsletter confirmation those readers are promised (her yes 22 Dec 2026).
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
async function tokenContact(env,token){
  const id=isGuideToken(token)?token.slice(0,36):null,good=id&&await guideUnsubToken(env,id);
  let diff=good?0:1;if(good)for(let i=0;i<good.length;i++)diff|=good.charCodeAt(i)^token.charCodeAt(i);
  if(diff)throw new HttpError(400,'Invalid token.');
  return id;
}
// Records the opt-out the same way spry_marketing_unsubscribe does: the first date is kept and queued emails are skipped.
export async function guideUnsubscribe(env,call,token){
  const id=await tokenContact(env,token);
  // A contact whose record was deleted gets no email from us, so there is nothing left to opt out.
  if(!(await rest(call,'spry_contacts',{id:eq(id),select:'id',limit:'1'}))?.length)return true;
  const now=new Date().toISOString();
  await rest(call,'spry_marketing_preferences',{},'POST',{contact_id:id,unsubscribed_at:now},'resolution=ignore-duplicates,return=representation');
  await rest(call,'spry_marketing_preferences',{contact_id:eq(id),unsubscribed_at:'is.null'},'PATCH',{unsubscribed_at:now});
  await rest(call,'spry_marketing_jobs',{contact_id:eq(id),state:'eq.queued'},'PATCH',{state:'skipped',updated_at:now});
  return true;
}
// Takes the opt-out back (link /marketing-preferences?undo=<the same signed token>, not shown on any page). It leaves the
// address neither opted out nor subscribed: nothing is sent again until its owner ticks a box and confirms. A bounce or
// spam complaint (suppressed_at) stays.
export async function guideUndo(env,call,token){
  const id=await tokenContact(env,token),now=new Date().toISOString();
  await rest(call,'spry_marketing_preferences',{contact_id:eq(id),suppressed_at:'is.null'},'PATCH',{unsubscribed_at:null,consent_at:null,confirmed_at:null,confirmation_hash:null,unsubscribe_hash:null,unsubscribe_token:null});
  await rest(call,'spry_marketing_jobs',{contact_id:eq(id),state:'eq.queued'},'PATCH',{state:'skipped',updated_at:now});
  return true;
}

// Starts the site's existing double opt-in for a directory reader. The database function spry_marketing_optin takes only
// profile and inquiry contacts, so these readers were promised a confirmation email that never went out. This records the
// consent; spry_confirmation_claim and confirmationTick then send the usual email, and nothing else is sent until the
// reader confirms. It keeps that function's rules: at most 50 new opt-ins a day, and never anyone who opted out, bounced,
// already confirmed, or has a confirmation email that is still good (7 days).
export const CONSENT_MS=7*86400000;
// Days after confirming for steps 0 to 6, as in spry_marketing_confirm.
export const EDUCATION_DAYS=Object.freeze([0,2,5,8,12,20,30]);
export async function guideOptin(env,call,contact){
  const now=new Date(),id=contact.id;
  const row=(await rest(call,'spry_marketing_preferences',{contact_id:eq(id),select:'consent_at,confirmed_at,unsubscribed_at,suppressed_at',limit:'1'}))?.[0];
  if(row&&(row.confirmed_at||row.unsubscribed_at||row.suppressed_at||(row.consent_at&&now-Date.parse(row.consent_at)<CONSENT_MS)))return false;
  const today=await rest(call,'spry_marketing_preferences',{consent_at:'gt.'+new Date(now-86400000).toISOString(),select:'contact_id',limit:'50'});
  if(!Array.isArray(today)||today.length>=50)return false;
  const consent={consent_at:now.toISOString(),confirmation_hash:null};
  if(!row)return (await rest(call,'spry_marketing_preferences',{},'POST',{contact_id:id,...consent},'resolution=ignore-duplicates,return=representation'))?.length===1;
  // A row without a live consent: an earlier confirmation that ran out, or an opt-out that was taken back. Its old
  // confirmation job is finished, and the claim adds a job only where there is none, so that one is queued again.
  const saved=await rest(call,'spry_marketing_preferences',{contact_id:eq(id),confirmed_at:'is.null',unsubscribed_at:'is.null',suppressed_at:'is.null'},'PATCH',consent);
  if(saved?.length!==1)return false;
  await rest(call,'spry_confirmation_jobs',{contact_id:eq(id),state:'neq.running'},'PATCH',{state:'queued',attempts:0,first_attempt_at:null,next_at:now.toISOString(),updated_at:now.toISOString()});
  // Emails skipped by an earlier opt-out get new dates, because spry_marketing_confirm adds only the steps that have no row
  // yet. They wait: spry_marketing_claim sends nothing until this confirmation is pressed.
  for(const [step,days] of EDUCATION_DAYS.entries())await rest(call,'spry_marketing_jobs',{contact_id:eq(id),step:eq(step),state:'eq.skipped'},'PATCH',{state:'queued',due_at:new Date(+now+days*86400000).toISOString(),updated_at:now.toISOString()});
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
