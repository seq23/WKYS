import {REPLY_TO} from './contact.mjs';
import {leadLabel,LEAD_LOOKUP} from './lead-label.mjs';
import {escalationEnabled} from './conversion-closeout.mjs';
import {contractLibrary} from './contract-library.mjs';
import {db,rest,rpc,need,reply,HttpError,boundedText,uuid,emailOK,remote} from './funnel.mjs';
import {founderVerdict,unreadVerdict} from './founder-mail.mjs';
import {recipients as alertRecipients} from './concierge-alert.mjs';
export const REVISION_SUBJECT='Free revision request'; // the subject every Blueprint revision request is saved under (auto-revision.sql reads the same one)
const bucket='spry-fulfillment', max=20*1024*1024;
const eq=id=>'eq.'+id;
// The private-workspace update notice (no client detail in the email; the update itself stays in the workspace).
export const NOTICE_SUBJECT='An update in your We Keep You Spry workspace';
export const noticeText=route=>'There is an update in your private We Keep You Spry workspace.\n\nSign in to see it: https://wekeepyouspry.com'+route+'\n\nQuestions: hello@wekeepyouspry.com\n\nWe Keep You Spry';
export const PRIVATE_WORKSPACE_ROUTES=Object.freeze({customer:'/client',partner:'/fulfillment',founder:'/founder'});
// Remove only an uncommitted registration after storage cleanup is confirmed.
async function reconcileUpload(env,svc,r){
 const rows=await rest(svc,'spry_wl_files',{id:eq(r.id),select:'id,object_path,state,actor,p4_upload_recovery_started_at'});
 const current=rows?.[0];if(!current||current.state!=='uploading'||!current.p4_upload_recovery_started_at||current.object_path!==r.object_path)return false;
 const removed=await storage(env,'object/'+bucket,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes:[r.object_path]})});
 const receipt=await removed.json();need(Array.isArray(receipt),502,'Storage deletion receipt missing.');
 const deleted=await rest(svc,'spry_wl_files',{id:eq(r.id),state:'eq.uploading',p4_upload_recovery_started_at:'not.is.null',actor:eq(current.actor)},'DELETE');
 return deleted?.length===1;
}

export const mimeTypes={'application/pdf':['pdf'],'application/zip':['zip'],'image/png':['png'],'image/jpeg':['jpg','jpeg'],'text/plain':['txt','md','csv','json','js','ts','py','sql'],'video/mp4':['mp4']};
export function validFile(name,type,bytes){const ext=name.split('.').pop().toLowerCase();if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(name)||!mimeTypes[type]?.includes(ext)||bytes.length===0||bytes.length>max)return false;const starts=(...a)=>a.every((v,i)=>bytes[i]===v);if(type==='application/pdf')return starts(37,80,68,70,45);if(type==='application/zip')return starts(80,75,3,4)||starts(80,75,5,6);if(type==='image/png')return starts(137,80,78,71,13,10,26,10);if(type==='image/jpeg')return starts(255,216,255);if(type==='video/mp4')return bytes.length>=12&&String.fromCharCode(...bytes.slice(4,8))==='ftyp';if(type==='text/plain'){try{new TextDecoder('utf-8',{fatal:true}).decode(bytes);return !bytes.includes(0);}catch{return false;}}return false;}
async function readBytes(request){const size=request.headers.get('content-length');need(size===null||(/^\d+$/.test(size)&&+size<=max),413,'File too large.');need(request.body,400,'File required.');const reader=request.body.getReader();let total=0;const chunks=[];try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>max){await reader.cancel();throw new HttpError(413,'File too large.');}chunks.push(value);}}finally{reader.releaseLock();}const out=new Uint8Array(total);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return out;}
const allowedActions=new Set(['list','release_unstarted_order','recover_deposit_sequence','amendment_options','work_amendment_create','work_amendment_withdraw','expense_authorize','expense_submit','rework_open','delivery_options','handover_close','packet_options','packet_preview','relay_list','relay_submit','relay_review','packet_download','agency_create','agency_terms','work_final_approve','member_set','project_create','project_state','assign','contract_create','contract_issue','contract_accept','work_response','item_create','item_state','file_review','publish','publication_state','notification_settings']);
const safePath=p=>typeof p==='string'&&p.split('/').length===2&&p.split('/').every(x=>uuid.test(x));
const storage=async(env,path,options={})=>{const r=await fetch(env.SPRY_SUPABASE_URL.replace(/\/$/,'')+'/storage/v1/'+path,{...options,headers:{apikey:env.SPRY_FUNNEL_SERVICE_KEY,Authorization:'Bearer '+env.SPRY_FUNNEL_SERVICE_KEY,...options.headers},redirect:'manual',signal:AbortSignal.timeout(45000)});need(r.ok,502,'Private storage request failed.');return r;};
export async function fulfillment(request,env,path){try{need(env.SPRY_FULFILLMENT_ENABLED==='true',503,'Fulfillment workspace is not active.');need(request.method==='POST',405,'Method not allowed.');need(request.headers.get('Origin')===new URL(request.url).origin,403,'Invalid origin.');const h=request.headers.get('Authorization')||'';need(/^Bearer [A-Za-z0-9._-]+$/.test(h),401,'Sign in required.');const call=db(env,h.slice(7)),svc=db(env);let user;try{user=await call('/auth/v1/user');}catch{throw new HttpError(401,'Sign in again.');}need(uuid.test(user?.id||''),401,'Sign in required.');const action=(a,b)=>rpc(call,'spry_wl_action',{p_action:a,p_data:b});
 if(path==='upload'){const u=new URL(request.url),project_id=u.searchParams.get('project'),prior_id=u.searchParams.get('prior'),filename=u.searchParams.get('name')||'',mime=request.headers.get('content-type')||'';need(uuid.test(project_id||'')&&(!prior_id||uuid.test(prior_id)),400,'Invalid project or version.');const bytes=await readBytes(request);need(validFile(filename,mime,bytes),415,'Unsupported file or invalid signature.');const r=await action('file_begin',{project_id,prior_id,filename,mime,bytes:bytes.length});need(uuid.test(r?.id||'')&&safePath(r.object_path),502,'Upload registration failed.');try{await storage(env,'object/'+bucket+'/'+r.object_path,{method:'POST',headers:{'Content-Type':mime,'x-upsert':'false'},body:bytes});const updated=await rest(svc,'spry_wl_files',{id:eq(r.id),state:'eq.uploading',p4_upload_recovery_started_at:'is.null',actor:eq(user.id)},'PATCH',{state:'quarantine'});need(updated?.length===1,409,'Upload receipt not recorded.');return reply({id:r.id,state:'quarantine'});}catch(e){// A timeout can hide a committed receipt; never delete in-flight evidence.
 throw new HttpError(409,'Upload not confirmed. Refresh before retrying; abandoned uploads can be reconciled by WKYS.');}}
 let b;try{b=JSON.parse(await boundedText(request,120000));}catch(e){if(e instanceof HttpError)throw e;throw new HttpError(400,'Invalid JSON.');}need(b&&typeof b==='object'&&!Array.isArray(b),400,'Invalid data.');
 if(path==='recover-upload'){need(uuid.test(b.id||''),400,'Invalid upload.');const r=await action('upload_recovery',{id:b.id});need(r?.id===b.id&&safePath(r.object_path),403,'Upload recovery not authorized.');need(await reconcileUpload(env,svc,r),409,'Upload recovery not confirmed; reconcile storage before retrying.');return reply({ok:true});}
 if(path==='download'){const r=await action('download',{id:b.id,customer:b.customer===true});need(safePath(r?.object_path),404,'File unavailable.');const res=await storage(env,'object/sign/'+bucket+'/'+r.object_path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expiresIn:60})});const data=await res.json();const signed=data.signedURL;need(typeof signed==='string'&&signed.startsWith('/object/sign/'+bucket+'/'+r.object_path+'?'),502,'Invalid storage receipt.');const url=new URL(env.SPRY_SUPABASE_URL.replace(/\/$/,'')+'/storage/v1'+signed);url.searchParams.set('download',b.customer?'SPRY-deliverable':r.filename);return reply({url:url.href,expires_in:60});}
 if(path==='templates'){const data=await action('list',{});need(data.settings,403,'Founder access required.');return reply({templates:contractLibrary});}
 if(path==='invite'){need(emailOK(b.email)&&uuid.test(b.agency_id||'')&&['admin','employee'].includes(b.role),400,'Invalid invitation.');const data=await action('list',{});need(data.settings&&data.agencies.some(a=>a.id===b.agency_id&&a.active),403,'Founder access required.');const base=env.SPRY_SUPABASE_URL.replace(/\/$/,'');const key=env.SPRY_FUNNEL_SERVICE_KEY;const redirect=new URL(PRIVATE_WORKSPACE_ROUTES.partner,new URL(request.url).origin).href;const email=b.email.trim().toLowerCase();const existing=await action('partner_invite_lookup',{agency_id:b.agency_id,email});let user_id=existing?.user_id;if(!user_id){const invited=await remote(base+'/auth/v1/invite?'+new URLSearchParams({redirect_to:redirect}),{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({email})});user_id=invited?.id;}need(uuid.test(user_id||''),502,'Invitation receipt missing. Retry after checking the authorized address.');await action('member_set',{agency_id:b.agency_id,user_id,role:b.role,active:true});return reply({ok:true,user_id,resumed:!!existing?.user_id});}
 need(path==='action'&&allowedActions.has(b.action)&&b.data&&typeof b.data==='object'&&!Array.isArray(b.data),400,'Unsupported operation.');try{return reply(await action(b.action,b.data));}catch(e){if(!(e instanceof HttpError)||e.status!==502)throw e;const guidance={work_final_approve:'Final approval blocked. Check the deposit, payment evidence, latest file reviews and agreements.',release_unstarted_order:'Assignment could not be released. Revoke or decline it first; reconcile any work, files or liabilities.',recover_deposit_sequence:'Deposit recovery requires an accepted project with no active final invoice or publication.',project_create:'Assignment could not be created. Check current payment evidence, scope approval, partner terms and the cost ceiling.',project_state:'Project transition blocked. Check current payment evidence, work order, masking and project status.',publish:'Publication blocked. Verify current approved version, QA and payment evidence.'};if(guidance[b.action])throw new HttpError(409,guidance[b.action]);throw e;}
 }catch(e){return reply({error:e instanceof HttpError?e.message:'Fulfillment request could not be completed.'},e instanceof HttpError?e.status:500);}}
// The scheduler runs every 5 minutes; one alert a run left 8 alerts waiting ~40 minutes (18 Dec 2026, her words:
// "why theya re taking so long?"). Each run now sends what is waiting, up to 10 alerts or 60 seconds, and stops at the
// first run that did nothing or did not finish cleanly. Every send keeps its own lease and idempotency key.
export async function drainNotices(tick,{max=10,budgetMs=60000,now=Date.now}={}){
 const start=now();let last={processed:false},sent=0;
 while(sent<max&&now()-start<budgetMs){last=await tick();if(last?.processed!==true)break;sent++;if(last.state!=='done')break;}
 return {...last,processed:sent>0||last?.processed===true,drained:sent};
}
// Founder alert subjects in plain words (20 Dec 2026: three "assessment failed" alerts read as if the order was lost; each
// was a draft that stopped and needed a look, and the order finished that morning).
export const PLAIN_ALERT=Object.freeze({
 assessment_failed:'a Blueprint draft stopped and needs a look (the order is not lost)',
 assessment_ready:'a Blueprint is ready for your review',
 intake_submitted:'a customer finished their intake'
});
export async function notificationTick(env,call,{assessmentOnly=false}={}){
 if((assessmentOnly?env.SPRY_COMMERCIAL_ENABLED!=='true':env.SPRY_FULFILLMENT_ENABLED!=='true')||!env.SPRY_RESEND_KEY||!env.SPRY_EMAIL_FROM)return {processed:false};
 if(!assessmentOnly)await rpc(call,'spry_wl_digest',{});
 const job=(await rpc(call,assessmentOnly?'spry_claim_assessment_notice':'spry_wl_claim',{}))?.[0];if(!job)return {processed:false};
 const finish=async(state,receipt=null)=>{const updated=await rest(call,'spry_wl_notifications',{id:eq(job.id),lease:eq(job.lease),state:'eq.running'},'PATCH',{state,receipt,lease:null,next_at:new Date(Date.now()+Math.min(3600,60*2**job.attempts)*1000).toISOString()});need(updated?.length===1,409,'Notification lease lost.');return {processed:true,state:state==='sent'||state==='suppressed'?'done':state==='failed'?'failed':'queued'};};
 // Transactional recipient-specific P4 notices never fall back to founder recipients.
 if(['p4_partner_offer','p4_relay_release','p4_customer_delivery'].includes(job.category)){
  if(env.SPRY_P4_DELIVERY_NOTICES_ENABLED!=='true')return finish('suppressed');
  // A retry after a network or lease ambiguity cannot safely prove no delivery.
  if(job.attempts!==1)return finish('failed');
  let receipt=null,state='failed';
  try{
   const ops=(await rest(call,'spry_automation_settings',{id:'eq.true',select:'paused,email_enabled'}))?.[0];
   const cfg=(await rest(call,'spry_wl_notify_settings',{id:'eq.true'}))?.[0];
   const allowed=ops&&!ops.paused&&ops.email_enabled&&cfg?.enabled&&(cfg.categories?.includes('*')||cfg.categories?.includes(job.category));
   const recipient=allowed?await rpc(call,'spry_p4_notice_recipient',{p_id:job.id,p_lease:job.lease}):null;
   if(!recipient){state='suppressed';}else{
   need(emailOK(recipient.email)&&['customer','partner'].includes(recipient.audience),503,'Invalid private notice recipient.');
   const route=PRIVATE_WORKSPACE_ROUTES[recipient.audience];
   const result=await remote('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'wkys-notice-'+job.id},body:JSON.stringify({from:env.SPRY_EMAIL_FROM,reply_to:REPLY_TO,to:[recipient.email],subject:NOTICE_SUBJECT,text:noticeText(route)})});
   need(typeof result?.id==='string'&&result.id.length>0&&result.id.length<=200,502,'Missing mail receipt.');receipt=result.id;state='sent';}
  }catch{state='failed';}
  return finish(state,receipt);
 }
 if(job.category==='service_delivery_exception'&&(env.SPRY_SERVICE_ALERTS_ENABLED!=='true'||job.attempts!==1))return finish('failed');
 if(job.category==='p3_operational_escalation'){if(!escalationEnabled(env)||job.attempts!==1)return finish('failed');const ops=(await rest(call,'spry_automation_settings',{id:'eq.true',select:'paused,email_enabled'}))?.[0];if(!ops||ops.paused||!ops.email_enabled)return finish('suppressed');const current=await rpc(call,'spry_p3_closeout_summary',{});if(current?.version!==1||!Number.isSafeInteger(current.escalations))return finish('failed');if(current.escalations===0)return finish('suppressed');}
 if(job.category==='assessment_exception'&&job.attempts>1){const age=Date.now()-Date.parse(job.created_at);if(!Number.isFinite(age)||age<0||age>=23*3600000)return finish('failed');}
 if(job.category==='assessment_exception'&&String(job.event_key||'').startsWith('assessment-replacement-')&&env.SPRY_NOTICE_REPLACEMENT_ENABLED!=='true')return finish('failed');
 let state='sent',receipt=null;
 // A Blueprint revision request already sends its own founder email that names the customer and quotes what they wrote
 // (blueprint-urgent.mjs, revisionRequestEmail); the bare "support request" alert for the same row was a second, emptier email.
 if(job.category==='support_request'&&uuid.test(job.target||'')){const req=(await rest(call,'spry_portal_requests',{id:eq(job.target),select:'subject',limit:'1'}).catch(()=>null))?.[0];if(req?.subject===REVISION_SUBJECT)return finish('suppressed');}
 if(job.category==='service_delivery_exception'){const source=String(job.event_key||'').startsWith('service-invitation:')?'invitation':'lifecycle';const current=(await rest(call,'spry_service_delivery_overview',{source:eq(source),record_id:eq(job.target),select:'needs_review,contact_id',limit:'1'}))?.[0];if(!current?.needs_review)return finish('suppressed');const who=(await rest(call,'spry_contacts',{id:eq(current.contact_id),select:'email',limit:'1'}))?.[0];if(/@example\.invalid$/i.test(who?.email||''))return finish('suppressed');}
 try{
  const cfg=(await rest(call,'spry_wl_notify_settings',{id:'eq.true'}))?.[0];
  if(!cfg?.enabled||!cfg.recipients?.length||(!cfg.categories.includes('*')&&!cfg.categories.includes(job.category))){
   // A claimed retry may follow a successful but unrecorded provider send.
   // Suppression is only evidence of no send on an initial attempt; preserve
   // ambiguous assessment retries for existing exception reconciliation.
   state=job.category==='assessment_exception'&&job.attempts>1?'failed':'suppressed';
  }
  else{
   need(cfg.recipients.every(emailOK),503,'Invalid notification recipients.');
   const label=job.category.replace(/[^a-zA-Z0-9_ -]/g,'').replaceAll('_',' ').slice(0,100);
   // A lead alert says which kind of lead; a failed read keeps the plain label and never stops the alert.
   let lead=null;if(LEAD_LOOKUP.includes(job.category)&&uuid.test(job.target||'')){try{lead=(await rest(call,'spry_contact_events',{id:eq(job.target),select:'budget:payload->>budget,source:payload->attribution->>utm_source',limit:'1'}))?.[0]||null;}catch{lead=null;}}
   const subject=leadLabel(job.category,lead)||PLAIN_ALERT[job.category]||label;
   const summary=['daily_pipeline','weekly_performance'].includes(job.category)?await rpc(call,'spry_wl_summary',{}):null;
   const digest=summary?'\nContacts: '+Number(summary.contacts||0)+'\nPending orders: '+Number(summary.pending_orders||0)+'\nActive projects: '+Number(summary.active_projects||0)+'\nUpcoming projects: '+Number(summary.upcoming_projects||0)+'\nOverdue projects: '+Number(summary.overdue_projects||0)+'\nOverdue tasks: '+Number(summary.overdue_tasks||0):'';
   // The subject alone says sale, real customer problem or test (founder-mail.mjs, from the order, never from wording).
   const assessment=job.category==='assessment_exception',label2=PLAIN_ALERT[job.category]||label;
   const mail=verdict=>JSON.stringify({from:env.SPRY_EMAIL_FROM,to:cfg.recipients,
    ...(verdict?{subject:verdict.subject,...(verdict.headers?{headers:verdict.headers}:{}),text:verdict.text+'\n\nAlert: '+label2+'\nRecord: '+(job.target||'summary')+'\nNo confidential intake or customer contact details are included.'}
     :{subject:'SPRY founder: '+subject,text:'A business event was recorded: '+subject+'\nRecord: '+(job.target||'summary')+digest+'\nOpen the private founder workspace: https://wekeepyouspry.com/founder\nNo confidential intake or customer contact details are included.'})});
   // Only a first try can bind an assessment exception, so it never waits on an unread record: it says it could not check.
   // A quiet verdict is read facts that need no mail: the notice is closed as suppressed, never retried or failed.
   let quiet=false;
   const current=async()=>{const verdict=await founderVerdict(env,call,{category:job.category,target:job.target,attempts:assessment&&job.attempts===1?3:job.attempts,
    // The key names Stripe's event, or the order when the event is tied to one: then the target finds it.
    eventId:job.category==='payment_exception'?/^spry_payment_exceptions:(evt_[A-Za-z0-9]+):/.exec(String(job.event_key||''))?.[1]:undefined,
    owners:[...cfg.recipients,...alertRecipients(env)],label:label2});quiet=!!verdict?.quiet;return quiet?null:mail(verdict);};
   // Persist the exact payload before sending. Changed settings and unbound
   // legacy retries are ambiguous; fail closed instead of resending.
   const bound=async p=>await rpc(call,'spry_bind_assessment_notice_payload',{p_id:job.id,p_lease:job.lease,p_payload:p})===true;
   // Resend refuses a new body under a used key, so a retry after a lost reply resends the first body. A store that
   // cannot be read (or is not there yet) never holds an alert back: the fresh mail goes.
   const same=p=>{const m=JSON.parse(p);return m.from===env.SPRY_EMAIL_FROM&&JSON.stringify(m.to)===JSON.stringify(cfg.recipients);};
   const kept=async p=>{try{const first=await rpc(call,'spry_keep_notice_payload',{p_id:job.id,p_lease:job.lease,p_payload:p});return typeof first==='string'&&first&&same(first)?first:p;}catch{return p;}};
   let payload=!assessment&&job.attempts>1?await kept(null):null,unread=null;
   try{if(!payload){const p=await current();if(!assessment)payload=p&&await kept(p);else if(await bound(p))payload=p;}}catch(error){if(!assessment||job.attempts===1)throw error;unread=error;}
   // A retry may instead match the could-not-check mail its first try bound: send that same one, never a new one.
   if(!payload&&assessment&&job.attempts>1){const p=mail(unreadVerdict(job.category,label2));if(await bound(p))payload=p;}
   if(!payload&&unread)throw unread;
   if(quiet)state='suppressed';
   else if(!payload)state='failed';
   else{
    const result=await remote('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'wkys-notice-'+job.id},body:payload});
    need(typeof result?.id==='string'&&result.id.length>0&&result.id.length<=200,502,'Missing mail receipt.');receipt=result.id;
   }
  }
 }catch{state=job.category==='p3_operational_escalation'||job.attempts>=5?'failed':'queued';}
 // Lease failures are not send failures. Never make a second completion write
 // after an ambiguous or rejected completion response.
 return finish(state,receipt);
}
