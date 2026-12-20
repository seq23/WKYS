import {filesDeletedEmail,FILES_DELETED_SUBJECT} from './files-deleted-email.mjs';
import {deletionEmail,revisionNote,DELETION_EMAIL_KINDS,DELETION_EMAIL_SUBJECTS,DELIVERY_DRIP_KINDS} from './deletion-emails.mjs';
import {REPLY_TO} from './contact.mjs';
import {hash} from './commercial.mjs';
import {ensureReferralCode,formatReferralBlock,renderBrandedEmailHtml,resolveMailingAddress,POST_PURCHASE_DRIP_KINDS} from './referral-codes.mjs';
import {bindLifecyclePayload} from './conversion-experiments.mjs';
import {mintOpenLink,openLinkURL} from './open-link.mjs';
import {remote,rest,rpc,need,reply,uuid} from './funnel.mjs';
import {acquisitionLinks,acquisitionAdvice,openAcquisitionCheckout} from './growth-marketing.mjs';
export const GIFT_TO_ALL_BUYERS=new Set(['referral_gift']);
export const NO_REFERRAL_KINDS=new Set(['files_deleted','intake_autosave_deleted','consultation']);
const one=async(c,t,q)=>(await rest(c,t,{...q,limit:'1'}))?.[0];
const patch=(c,t,q,b)=>rest(c,t,q,'PATCH',b);
const eq=v=>'eq.'+v;
const origin='https://wekeepyouspry.com';
const readinessActions=Object.freeze({'Automate business workflows':'Choose one recurring process. Record its inputs, outputs, owner and current time cost.','Build applications':'Write a one-page specification and test the smallest end-to-end user journey.','Create media infrastructure':'Document one content format, its source assets and review steps before automating.','Organize personal and professional life':'Select one recurring planning or administrative task and define what information may be shared.','Become proficient with AI':'Practice one task with a clear example and evaluate the result against a checklist.'});
const readinessLevels=Object.freeze({beginner:'Start with a manual example before introducing automation.',intermediate:'Connect only the tools needed for one workflow and measure the result.',advanced:'Prioritize integration tests, access control and failure recovery.'});
// Receipt block for a paid order: amount, date (Central) and a short reference. Throws on anything missing or odd.
export function receiptLines(o){
 need(o&&uuid.test(o.id||'')&&Number.isSafeInteger(o.amount)&&o.amount>0&&!Number.isNaN(Date.parse(o.paid_at||'')),409,'Receipt facts missing.');
 const cents=o.blueprint_test_promotion_id?0:o.amount;
 const money='$'+(cents/100).toLocaleString('en-US',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2})+(o.blueprint_test_promotion_id?' (test promotion)':'');
 return 'Receipt\nAmount paid: '+money+'\nDate: '+new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'America/Chicago'}).format(new Date(o.paid_at))+'\nReference: WKYS-'+o.id.slice(0,8).toUpperCase();
}
// "Buying for" (design v7 PD97, WKYS #114): a company or portfolio-company purchase prints the contracting customer's
// legal name on the welcome receipt. The legal name lives only on the billing record (the Checkout Session metadata
// buying_for / bill_to / po_number that checkout writes), so it is read from Stripe, never from the intake. An order
// with no session, or paid before the choice existed (no buying_for), is "myself": no line. A session that can't be
// read, doesn't match the order, or names a company without its legal name throws: the welcome waits, never guesses.
export async function billToLines(o,env,get=remote){
 if(!o?.stripe_session)return '';
 need(/^cs_(test|live)_[A-Za-z0-9]+$/.test(o.stripe_session)&&/^(sk|rk)_(test|live)_/.test(env.SPRY_STRIPE_SECRET||''),503,'Billing record unavailable.');
 const s=await get('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(o.stripe_session),{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
 need(s&&s.id===o.stripe_session,502,'Billing record mismatch.');
 const m=s.metadata||{},bf=m.buying_for;
 if(bf===undefined||bf==='myself')return '';
 const name=typeof m.bill_to==='string'?m.bill_to.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,160):'';
 need((bf==='company'||bf==='portfolio')&&name.length>=2,502,'Billing record incomplete.');
 const po=typeof m.po_number==='string'?m.po_number.replace(/[^\w\-/ .#]/g,'').trim().slice(0,40):'';
 return '\nBought for: '+name+(bf==='portfolio'?' (a portfolio company, for its PE sponsor)':' (your company)')+(po?'\nPO number: '+po:'');
}
export async function lifecycleTick(env,c){
 if(!env.SPRY_RESEND_WEBHOOK_SECRET||!env.SPRY_RESEND_KEY||!env.SPRY_EMAIL_FROM)return {processed:false};
 const job=(await rpc(c,'spry_lifecycle_claim',{}))?.[0];if(!job)return {processed:false};
 const finish=async(state,provider_id=null,error_code='')=>{const r=await patch(c,'spry_lifecycle_jobs',{id:eq(job.id),lease_id:eq(job.lease_id),state:'eq.running'},{state,provider_id,error_code,lease_id:null,lease_until:null,updated_at:new Date().toISOString()});need(r?.length===1,409,'Lifecycle lease lost.');return {processed:true,state};};
 // Never resend a potentially accepted lifecycle email outside the provider's dedupe window.
 if(job.attempts!==1)return finish('failed',null,'DELIVERY_RECONCILIATION_REQUIRED');
 try{
  const [eligible,t,p,contact,settings,commercial,ops]=await Promise.all([one(c,'spry_lifecycle_eligible',{dedupe_key:eq(job.dedupe_key)}),one(c,'spry_campaign_templates',{kind:eq(job.kind)}),one(c,'spry_marketing_preferences',{contact_id:eq(job.contact_id)}),one(c,'spry_contacts',{id:eq(job.contact_id)}),one(c,'spry_launch_settings',{id:'eq.true'}),one(c,'spry_commercial_settings',{id:'eq.true'}),one(c,'spry_automation_settings',{id:'eq.true'})]);
  if(!eligible||!t?.enabled||!contact||contact.service_email_opt_out||p?.suppressed_at||!settings?.campaigns_enabled||ops?.paused||!ops?.email_enabled)return finish('skipped');
  // Her yes 20 Dec 2026 (legal call: CAN-SPAM allows it to existing customers, CASL for 2 years after a purchase): the
  // dedicated gift email goes to every paying buyer, not only those who confirmed marketing. It still carries the
  // one-click unsubscribe and the mailing address, and anyone who unsubscribed or was suppressed never gets it.
  let unsubToken=p?.unsubscribe_token;
  if(t.marketing&&GIFT_TO_ALL_BUYERS.has(job.kind)){
   if(p?.unsubscribed_at||!(commercial?.mailing_address?.trim().length>=10))return finish('skipped');
   if(!uuid.test(unsubToken||'')){
    unsubToken=crypto.randomUUID();const fields={unsubscribe_token:unsubToken,unsubscribe_hash:await hash(unsubToken)};
    const saved=p?await patch(c,'spry_marketing_preferences',{contact_id:eq(job.contact_id),unsubscribe_token:'is.null'},fields):await rest(c,'spry_marketing_preferences',{},'POST',{contact_id:job.contact_id,...fields});
    if(!saved?.length)return finish('queued');
   }
  }else if(t.marketing&&(!p?.confirmed_at||p.unsubscribed_at||!uuid.test(p.unsubscribe_token||'')||!commercial?.marketing_enabled||commercial.mailing_address?.trim().length<10))return finish('skipped');
  const acquisition=Object.hasOwn(acquisitionLinks,job.kind);
  // New campaign rows are disabled by default and still governed by existing founder controls.
  if(acquisition&&!t.marketing)return finish('skipped',null,'ACQUISITION_CONSENT_REQUIRED');
  if(job.kind==='consultation')return finish('skipped',null,'CUSTOMER_INITIATED_ONLY');
  if(job.kind==='p2_checkout'){
   if(!/^(sk|rk)_live_/.test(env.SPRY_STRIPE_SECRET||''))return finish('skipped',null,'CHECKOUT_STATUS_UNAVAILABLE');
   const orders=await rest(c,'spry_orders',{contact_id:eq(job.contact_id),kind:'eq.assessment',status:'eq.pending',order:'created_at.asc,id.asc',limit:'2'});
   if(orders?.length!==1)return finish('skipped',null,'CHECKOUT_NOT_UNIQUE');
   const order=orders[0];if(!/^cs_live_[A-Za-z0-9]+$/.test(order.stripe_session||'')||order.blueprint_test_promotion_id||order.provider_canceled_at)return finish('skipped',null,'CHECKOUT_NOT_ELIGIBLE');
   let session;try{session=await remote('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(order.stripe_session),{headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});}catch(e){
    // Only retry known transient reads; no email payload has been bound yet.
    if(!/Provider request failed \(4(?!29)/.test(e?.message||'')&&await rpc(c,'spry_p2_retry_preflight',{p_id:job.id,p_lease:job.lease_id})===true)return {processed:true,state:'queued'};
    return finish('failed',null,'CHECKOUT_PREFLIGHT_UNCONFIRMED');
   }
   if(!openAcquisitionCheckout(session,order,contact)||await rpc(c,'spry_p2_checkout_current',{p_contact:job.contact_id,p_order:order.id,p_session:order.stripe_session})!==true)return finish('skipped',null,'CHECKOUT_NOT_OPEN');
  }
  // Blueprint-ready: the button opens the buyer's Blueprint in one press (a one-time 24-hour link whose secret rides in the URL fragment). No token stored = the plain workspace link.
  const openToken=job.kind==='blueprint_ready'?await mintOpenLink(c,job.contact_id):null;
  const link=openToken?openLinkURL(origin,openToken):acquisition?origin+acquisitionLinks[job.kind]:job.kind==='inquiry_ack'?origin:job.kind==='profile_results'?origin+'/discover':['checkout_recovery','long_term'].includes(job.kind)?origin+'/blueprint':origin+'/client';
  const unsub=t.marketing?origin+'/marketing-preferences?unsubscribe='+unsubToken:null;
  let personalized='';if(job.kind==='profile_results'){const profile=await one(c,'spry_contact_events',{contact_id:eq(job.contact_id),kind:'eq.profile',order:'created_at.desc,id.desc'});const x=profile?.payload;const goals=(Array.isArray(x?.goals)?x.goals:[]).filter(v=>typeof v==='string'&&Object.hasOwn(readinessActions,v));if(goals.length){personalized='\n\nBased on your selected priorities:\n'+goals.map(v=>'- '+readinessActions[v]).join('\n');const level=Object.hasOwn(readinessLevels,x.level)?readinessLevels[x.level]:null;if(level)personalized+='\n'+level;}}
  if(['p2_diagnostic','p2_sample'].includes(job.kind)){const profile=await one(c,'spry_contact_events',{contact_id:eq(job.contact_id),kind:'eq.profile',...(job.kind==='p2_sample'?{'payload->sample_engagement->>kind':'eq.requested_preview_followup'}:{'payload->diagnostic->>tool':'not.is.null'}),order:'created_at.desc,id.desc'});const advice=acquisitionAdvice(profile?.payload);if(advice)personalized='\n\n'+advice;}
  // Welcome emails carry the receipt facts from the paid order itself; no paid order means no welcome (fail closed).
  const paidKind={assessment_welcome:'assessment',implementation_welcome:'implementation'}[job.kind];
  let body=t.body;if(paidKind){const o=await one(c,'spry_orders',{contact_id:eq(job.contact_id),kind:eq(paidKind),status:'eq.paid',order:'paid_at.desc,id.desc'});let bill='';if(paidKind==='assessment'){try{bill=await billToLines(o,env);}catch{return finish('failed',null,'BILLING_RECORD_UNREADABLE');}}const [first,...rest]=body.split('\n\n');body=[first,receiptLines(o)+bill,...rest].join('\n\n');}
  // files_deleted (PD66): the words come from the deletion log and the portal's own sentence; no readable deletion
  // record, no email. An early delete on request sends its own confirmation (server/privacy-controls.mjs), never this.
  if(job.kind==='files_deleted'){const d=await one(c,'spry_file_deletions',{client_id:eq(contact.client_id),select:'deleted_at,requested'});if(!d)return finish('failed',null,'DELETION_RECORD_UNREADABLE');if(d.requested!==false)return finish('skipped',null,'REQUESTED_DELETE_CONFIRMED_ELSEWHERE');try{body=filesDeletedEmail({deletedAt:d.deleted_at,name:contact.name}).text;}catch{return finish('failed',null,'DELETION_RECORD_UNREADABLE');}}
  // Deletion reminders and the unsubmitted-intake confirmation (PD65 step 4, PD66): dates only, read from columns that
  // hold no content (server/deletion-emails.mjs). Already downloaded, already deleted or submitted: nothing is sent.
  if(DELETION_EMAIL_KINDS.includes(job.kind)){
   const facts={};
   if(job.kind==='files_reminder_daily'||DELIVERY_DRIP_KINDS.includes(job.kind)){
    const [pub,rec]=await Promise.all([one(c,'spry_assessment_publications',{client_id:eq(contact.client_id),select:'published_at,files_deleted_at'}),one(c,'spry_download_receipts',{client_id:eq(contact.client_id),select:'latest_at'})]);
    if(!pub||pub.files_deleted_at)return finish('skipped',null,'FILES_ALREADY_DELETED');
    const downloaded=!!rec&&Date.parse(rec.latest_at)>=Date.parse(pub.published_at);
    // The daily reminder stops at the first download; the five drip emails go to everyone and only drop the "save them now" line.
    if(downloaded&&job.kind==='files_reminder_daily')return finish('skipped',null,'ALREADY_DOWNLOADED');
    facts.latestDeliveredAt=pub.published_at;facts.link=link;facts.downloaded=downloaded;
   }else{
    const a=await one(c,'spry_assessments',{client_id:eq(contact.client_id),select:'status,updated_at,autosave_deleted_at'});
    if(job.kind==='intake_autosave_reminder'&&(a?.status!=='intake'||a.autosave_deleted_at))return finish('skipped',null,'INTAKE_NOT_PENDING');
    if(job.kind==='intake_autosave_deleted'&&!a?.autosave_deleted_at)return finish('failed',null,'DELETION_RECORD_UNREADABLE');
    facts.lastEditAt=a?.updated_at;facts.deletedAt=a?.autosave_deleted_at;
   }
   try{body=deletionEmail(job.kind,facts).text;}catch(e){const skip=['WINDOW_CLOSED','WINDOW_STALE'].includes(e?.message);return finish(skip?'skipped':'failed',null,skip?e.message:'DELETION_DATE_UNREADABLE');}
  }
  // Day 1: one small line about the free revision, with its date. A failed read sends the email without the line.
  if(job.kind==='blueprint_ready'){
   let note='';
   try{note=revisionNote(await rpc(c,'spry_order_windows',{p_client:contact.client_id}));}catch{console.warn('WKYS_REVISION_NOTE_UNREADABLE');}
   if(note)body=body.includes('{{REFERRAL_BLOCK}}')?body.replace('{{REFERRAL_BLOCK}}',note+'\n\n{{REFERRAL_BLOCK}}'):body+'\n\n'+note;
  }
  let referral={text:'',html:''};
  // Her ask 20 Dec 2026: the gift code "needs to be in the P.S. of every email we send and one dedicated email about it".
  // Every email to a paying buyer carries it, except the deletion confirmations (a notice, kept free of offers).
  if(!NO_REFERRAL_KINDS.has(job.kind)){
   // The gift line never holds an email: a failed read sends it without the P.S.
   try{const o=await one(c,'spry_orders',{contact_id:eq(job.contact_id),kind:'eq.assessment',status:'eq.paid',order:'paid_at.desc,id.desc'});
    const refRow=o?await ensureReferralCode(env,c,o,contact.email):null;
    if(refRow?.code)referral=formatReferralBlock(refRow.code);}catch{console.warn('WKYS_REFERRAL_UNREADABLE');}
  }
  // Gmail folds a message whose text repeats an earlier one in the thread under "...", and the button goes with it. A re-sent
  // Blueprint (a new revision) shares its subject, so the line above the button carries the day this one was finished.
  // In the HTML the button sits right under the opening sentence and that line, on the first screen of a phone (founder walk 34).
  const finished=job.kind==='blueprint_ready'&&Number.isFinite(Date.parse(job.due_at))?'Finished '+new Date(job.due_at).toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric',timeZone:'America/Chicago'})+'.':'';
  const htmlPersonalized=personalized;if(finished)personalized+='\n\n'+finished;
  const hasRefPlaceholder=body.includes('{{REFERRAL_BLOCK}}');
  const bodyForHtml=hasRefPlaceholder?body.replace(/\n*\{\{REFERRAL_BLOCK\}\}\n*/g,'\n\n').trim():body;
  const bodyForText=hasRefPlaceholder?(referral.text?body.replace('{{REFERRAL_BLOCK}}',referral.text):body.replace(/\n*\{\{REFERRAL_BLOCK\}\}\n*/g,'\n\n').trim()):(referral.text?body+'\n\n'+referral.text:body);
  const address=resolveMailingAddress(commercial?.mailing_address);
  const postPurchase=POST_PURCHASE_DRIP_KINDS.has(job.kind)||!!referral.text;
  const text=bodyForText+personalized+'\n\n'+(openToken?'Open your Blueprint (one press, good for 24 hours): ':link===origin+'/client'?'Your private workspace: ':'')+link+'\nQuestions: hello@wekeepyouspry.com\n\nWe Keep You Spry'+(unsub?'\nUnsubscribe: '+unsub+'\n'+commercial.mailing_address:(postPurchase?'\n'+address:''));
  const ctaLabel=openToken?'Open your Blueprint →':link===origin+'/client'?'Open My Private Workspace →':'Visit We Keep You Spry →';
  const html=renderBrandedEmailHtml({subject:job.kind==='files_deleted'?FILES_DELETED_SUBJECT:DELETION_EMAIL_SUBJECTS[job.kind]||t.subject,bodyText:job.kind==='blueprint_ready'?readyHtmlBody(bodyForHtml,finished)+htmlPersonalized:bodyForHtml+personalized,...(job.kind==='blueprint_ready'?{ctaAfterBlocks:finished?2:1}:{}),ctaUrl:link,ctaLabel,referralHtml:referral.html,unsubUrl:unsub,mailingAddress:commercial?.mailing_address});
  const headers=unsub?{'List-Unsubscribe':'<'+origin+'/api/funnel/marketing/unsubscribe?token='+unsubToken+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}:undefined;
  const payload=JSON.stringify({from:env.SPRY_EMAIL_FROM,reply_to:REPLY_TO,to:[contact.email],subject:job.kind==='files_deleted'?FILES_DELETED_SUBJECT:DELETION_EMAIL_SUBJECTS[job.kind]||t.subject,text,html,...(headers?{headers}:{})});
  // Fail closed if migration is missing, lease expired, eligibility changed, or a payload was previously bound.
  const bound=await bindLifecyclePayload(env,c,job,payload);
  const out=await remote('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':job.id},body:bound});need(typeof out?.id==='string',502,'Mail receipt missing.');return finish('done',out.id);
 }catch{return finish('failed',null,'MAIL_OR_PROCESSING_FAILURE');}
}
export async function sheetTick(env,c){
 const job=(await rpc(c,'spry_sheet_claim',{}))?.[0];if(!job)return {processed:false};
 const finish=async(state,error_code='')=>{const r=await patch(c,'spry_sheet_backup',{event_id:eq(job.event_id),lease_id:eq(job.lease_id),state:'eq.running'},{state,error_code,lease_id:null,lease_until:null,next_at:new Date(Date.now()+Math.min(3600,60*2**job.attempts)*1000).toISOString(),updated_at:new Date().toISOString()});need(r?.length===1,409,'Backup lease lost.');return {processed:true,state};};
 try{need(/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(env.GOOGLE_SCRIPT_URL||'')&&env.SPRY_FORM_SECRET?.length>=32,503,'Sheet backup unavailable.');const event=await one(c,'spry_contact_events',{id:eq(job.event_id)});need(event?.kind==='inquiry'&&event.payload?.sheet_snapshot?.consent===true,409,'Inquiry snapshot missing.');const r=await fetch(env.GOOGLE_SCRIPT_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...event.payload.sheet_snapshot,id:job.event_id,secret:env.SPRY_FORM_SECRET}),redirect:'follow',signal:AbortSignal.timeout(20000)});const result=await r.json();need(r.ok&&result.ok===true&&result.id===job.event_id,502,'Sheet receipt missing.');return finish('done');}catch{return finish(job.attempts>=5?'failed':'queued','SHEET_BACKUP_UNCONFIRMED');}
}
export async function launchAdmin(env,c,path,method,b,user){
 if(path==='admin/commercial/launch'&&method==='GET'){const [settings,templates,jobs,backup,ai_budget,confirmation,metrics,weekly]=await Promise.all([one(c,'spry_launch_settings',{id:'eq.true'}),rest(c,'spry_campaign_templates',{order:'kind.asc'}),rest(c,'spry_lifecycle_delivery_receipts',{order:'updated_at.desc,id.desc',limit:'100'}),rest(c,'spry_sheet_backup',{order:'updated_at.desc',limit:'100'}),one(c,'spry_ai_budget',{id:'eq.true'}),rest(c,'spry_confirmation_jobs',{order:'updated_at.desc',limit:'100'}),rpc(c,'spry_operational_metrics',{}),rest(c,'spry_weekly_metrics',{order:'week_start.desc',limit:'12'})]);const service_deliveries=await rest(c,'spry_service_delivery_overview',{order:'updated_at.desc.nullslast,source.asc,record_id.asc',limit:'100'});return reply({settings,templates,jobs,backup,ai_budget,confirmation,metrics,weekly,service_deliveries});}
 if(path==='admin/commercial/launch/budget'&&method==='POST'){need(b.assessment_microusd===undefined||(Number.isSafeInteger(b.assessment_microusd)&&b.assessment_microusd>=0&&b.assessment_microusd<=1000000000),400,'Invalid lifetime assessment generation ceiling.');need(b.model===env.SPRY_AI_MODEL&&typeof b.model==='string'&&[b.daily_microusd,b.input_microusd_per_token,b.output_microusd_per_token].every(Number.isSafeInteger)&&b.daily_microusd>=0&&b.daily_microusd<=1000000000&&b.input_microusd_per_token>=0&&b.input_microusd_per_token<=1000000&&b.output_microusd_per_token>=0&&b.output_microusd_per_token<=1000000&&(!b.daily_microusd||(b.input_microusd_per_token>0&&b.output_microusd_per_token>0)),400,'Set the approved model and conservative token ceilings.');await patch(c,'spry_ai_budget',{id:'eq.true'},{model:b.model,daily_microusd:b.daily_microusd,input_microusd_per_token:b.input_microusd_per_token,output_microusd_per_token:b.output_microusd_per_token,...(b.assessment_microusd===undefined?{}:{assessment_microusd:b.assessment_microusd})});await rest(c,'spry_funnel_audit',{},'POST',{actor:user.id,action:'ai_budget_settings'});return reply({ok:true});}
 if(path==='admin/commercial/launch/settings'&&method==='POST'){need(typeof b.campaigns_enabled==='boolean'&&typeof b.sheet_backup_enabled==='boolean',400,'Invalid launch settings.');if(b.campaigns_enabled)need(env.SPRY_RESEND_WEBHOOK_SECRET&&env.SPRY_RESEND_KEY,409,'Configure signed email delivery first.');await patch(c,'spry_launch_settings',{id:'eq.true'},{campaigns_enabled:b.campaigns_enabled,sheet_backup_enabled:b.sheet_backup_enabled});await rest(c,'spry_funnel_audit',{},'POST',{actor:user.id,action:'launch_settings'});return reply({ok:true});}
 if(path==='admin/commercial/launch/template'&&method==='POST'){need(typeof b.kind==='string'&&/^[a-z_0-9]+$/.test(b.kind)&&typeof b.subject==='string'&&b.subject.trim().length>0&&b.subject.length<=150&&typeof b.body==='string'&&b.body.trim().length>0&&b.body.length<=5000&&typeof b.enabled==='boolean',400,'Invalid template.');const r=await patch(c,'spry_campaign_templates',{kind:eq(b.kind)},{subject:b.subject.trim(),body:b.body.trim(),enabled:b.enabled,updated_at:new Date().toISOString()});need(r?.length===1,404,'Template not found.');await rest(c,'spry_funnel_audit',{},'POST',{actor:user.id,action:'campaign_template'});return reply({ok:true});}
 if(path==='admin/commercial/launch/backup-retry'&&method==='POST'){need(uuid.test(b.event_id||''),400,'Invalid event ID.');const r=await patch(c,'spry_sheet_backup',{event_id:eq(b.event_id),state:'eq.failed'},{state:'queued',attempts:0,next_at:new Date().toISOString(),error_code:''});need(r?.length===1,409,'Backup not failed.');await rest(c,'spry_funnel_audit',{},'POST',{actor:user.id,action:'sheet_backup_retry',target:b.event_id});return reply({ok:true});}
 return null;
}
// The ready email's opening paragraph, then the finished-day line, then the rest: the button goes after the first two.
export function readyHtmlBody(body,finished){const parts=String(body||'').trim().split(/\n{2,}/);return [parts[0],...(finished?[finished]:[]),...parts.slice(1)].filter(Boolean).join('\n\n');}
