import {costObservation,summarizeCostObservations,compareAttestedUsdCosts} from './assessment-metering.mjs';
import {hash} from './commercial.mjs';
import {assertNoSecrets} from './assessment-qa.mjs';
import {rest,rpc,need,reply,uuid,emailOK,HttpError,remote} from './funnel.mjs';
// Existing signed webhook receipts are durable even if they arrive before the
// notification worker stores its provider ID. Join by that stored ID at read
// time; never join by a caller-supplied email or assume every recipient received it.
const observedTypes=new Set(['email.sent','email.delivered','email.bounced','email.complained']);
async function attachDeliveryEvidence(call,notices){
 const ids=[...new Set(notices.filter(n=>n.state==='sent'&&uuid.test(n.receipt||'')).map(n=>n.receipt))];
 if(!ids.length)return notices.map(n=>({...n,webhook_events:[]}));
 const events=await rest(call,'spry_email_events',{provider_id:'in.('+ids.join(',')+')',select:'provider_id,event_type,created_at',order:'created_at.desc',limit:'500'});
 const byId=new Map(ids.map(id=>[id,[]]));
 for(const event of events||[]){const list=byId.get(event.provider_id);if(!list||!observedTypes.has(event.event_type)||!Number.isFinite(Date.parse(event.created_at)))continue;if(!list.some(x=>x.type===event.event_type))list.push({type:event.event_type,received_at:event.created_at});}
 return notices.map(n=>({...n,webhook_events:n.state==='sent'?(byId.get(n.receipt)||[]):[]}));
}
// Invoked only after founder membership and MFA checks in the funnel route.
export async function assessmentExceptions(call,path,method,b,user,userCall,env={},query=new URLSearchParams()){
 if(path==='admin/assessment-exceptions/privacy'){
  need(env.SPRY_DIAGNOSTIC_PRIVACY_REVIEW_ENABLED==='true',404,'Privacy review unavailable.');
  need(await rpc(userCall,'spry_assessment_reconciliation_allowed',{})===true,403,'Founder MFA policy required.');
  if(method==='GET'){
   const raw=query.get('offset')||'0';
   need(/^(0|[1-9][0-9]{0,5})$/.test(raw),400,'Invalid privacy queue offset.');
   const offset=Number(raw),pageSize=20;
   const requests=await rest(call,'spry_diagnostic_privacy_requests',{order:'requested_at.asc,client_id.asc,user_id.asc',limit:String(pageSize+1),offset:String(offset)})||[];
   const counts=await Promise.all(requests.slice(0,pageSize).map(async x=>{
    const rows=await rest(call,'spry_diagnostic_privacy_dispositions',{client_id:'eq.'+x.client_id,user_id:'eq.'+x.user_id,select:'client_id,user_id,request_id,outcome,note,created_at',order:'created_at.asc,request_id.asc',limit:'1000'})||[];
    return {...x,history:rows,history_truncated:rows.length>=1000};
   }));
   return reply({requests:counts,offset,next_offset:requests.length>pageSize&&offset+pageSize<=999999?offset+pageSize:null,previous_offset:offset?Math.max(0,offset-pageSize):null,scope:'paginated_requests'});
  }
  need(method==='POST'&&[b.request_id,b.client_id,b.user_id].every(x=>uuid.test(x||''))&&Number.isSafeInteger(b.expected)&&b.expected>=0&&['reviewed','escalated','provider_reconciled','retention_reviewed'].includes(b.outcome)&&typeof b.note==='string'&&b.note.trim().length>=20&&b.note.length<=1000,400,'Invalid privacy disposition.');
  assertNoSecrets(b.note,'privacy disposition');
  const id=await rpc(userCall,'spry_record_privacy_disposition',{p_request:b.request_id,p_client:b.client_id,p_user:b.user_id,p_expected:b.expected,p_outcome:b.outcome,p_note:b.note.trim()});
  need(id===b.request_id,409,'Privacy review conflict.');
  return reply({id,processing_changed:false,deletion_completed:false,hold_released:false,evidence_type:'founder_attested'});
 }
 // Operational cost visibility only: bounded recent receipts, not invoice totals.
 if(path==='admin/assessment-exceptions/usage'&&method==='GET'){
  need(await rpc(userCall,'spry_assessment_reconciliation_allowed',{})===true,403,'Founder MFA policy required.');
  const rows=await rest(call,'spry_ai_reservations',{select:'assessment_job_id,client_id,provider,purpose,receipt_state,reserved_microusd,reported_microusd,created_at',provider:'in.(openai,anthropic,gemini,cloudflare,brave,firecrawl)',order:'created_at.desc,id.desc',limit:'101'})||[];
  return reply({receipts:rows.slice(0,100),truncated:rows.length>100,scope:'recent_receipts_not_invoice_totals'});
 }
 // Reconciliation is restricted to MFA even if general commercial MFA is disabled.
 if(path==='admin/assessment-exceptions/replacement'){
  need(await rpc(userCall,'spry_assessment_reconciliation_allowed',{})===true,403,'Founder MFA policy required.');
  if(method==='GET')return reply({replacements:await rest(call,'spry_assessment_notice_replacements',{order:'created_at.desc',limit:'100'})||[],enabled:env.SPRY_NOTICE_REPLACEMENT_ENABLED==='true'});
  need(method==='POST'&&env.SPRY_NOTICE_REPLACEMENT_ENABLED==='true',403,'Replacement delivery is disabled.');
  need(uuid.test(b.id||'')&&uuid.test(b.request_id||'')&&Number.isSafeInteger(b.attempts)&&b.attempts>0&&b.authorize_new_delivery===true&&typeof b.evidence==='string'&&b.evidence.trim().length>=20&&b.evidence.length<=1000,400,'Explicit replacement authorization and evidence required.');
  assertNoSecrets(b.evidence,'replacement evidence');
  const id=await rpc(call,'spry_replace_assessment_notice',{p_id:b.id,p_request:b.request_id,p_actor:user.id,p_attempts:b.attempts,p_evidence:b.evidence.trim()});
  need(uuid.test(id||''),409,'Replacement unavailable or conflicting authorization.');
  return reply({id,state:'queued',original_preserved:true});
 }
 if(path==='admin/assessment-exceptions/reconciliation'||path==='admin/assessment-exceptions/costs'||path==='admin/assessment-exceptions/cost-comparison'){
  const actor=await rpc(userCall,'spry_assessment_reconciliation_allowed',{});
  need(actor===true,403,'Founder MFA policy required.');
  // No queue resets, automatic replay, financial transfers or budget releases.
  if(path.endsWith('/cost-comparison')){
   if(method==='GET')return reply({comparisons:await rest(call,'spry_assessment_cost_comparisons',{order:'created_at.desc',limit:'100'})||[]});
   need(method==='POST',404,'Unknown comparison operation.');
   need(uuid.test(b.observation_id||'')&&uuid.test(b.request_id||'')&&b.scope_confirmed===true&&typeof b.note==='string'&&b.note.trim().length>=20&&b.note.length<=1000,400,'Explicit matching-scope attestation required.');
   assertNoSecrets(b.note,'cost comparison attestation');
   const row=(await rest(call,'spry_assessment_cost_observations',{id:'eq.'+b.observation_id,limit:'1'}))?.[0];
   need(row,404,'Statement observation unavailable.');
   const comparison=compareAttestedUsdCosts({...b,currency:row.currency,amount_minor:row.amount_minor});
   const id=await rpc(call,'spry_record_cost_comparison',{p_request:b.request_id,p_observation:row.id,p_actor:user.id,p_reported:b.reported_microusd,p_reserved:b.reserved_microusd,p_unreported:b.unreported_count,p_note:b.note.trim()});
   need(id===b.request_id,409,'Comparison conflicts with an existing receipt.');
   return reply({id,comparison,attribution:'founder_attested_single_line_scope'});
  }

  if(path.endsWith('/reconciliation')){
   if(method==='GET')return reply({observations:await rest(call,'spry_assessment_notice_reconciliation',{order:'created_at.desc',limit:'100'})});
   if(method==='POST'){
    need(uuid.test(b.id||'')&&['uncertain','resolved'].includes(b.outcome)&&['failed','sent','suppressed'].includes(b.state)&&Number.isSafeInteger(b.attempts)&&b.attempts>=0&&typeof b.note==='string'&&b.note.trim().length>=5&&b.note.length<=1000,400,'Invalid notice reconciliation.');
    assertNoSecrets(b.note,'notice reconciliation');
    const id=await rpc(call,'spry_ack_assessment_notice',{p_id:b.id,p_actor:user.id,p_outcome:b.outcome,p_note:b.note.trim(),p_attempts:b.attempts,p_state:b.state});
    need(uuid.test(id||''),409,'Notice changed or already resolved.');return reply({id});
   }
  }else{
   if(method==='GET'){const observations=await rest(call,'spry_assessment_cost_observations',{order:'created_at.desc',limit:'100'})||[];return reply({observations,statement_groups:summarizeCostObservations(observations),scope:'latest_100_lines_not_complete_invoice',attribution:'unallocated_statement_lines',budget_released:false});}
   if(method==='POST'){
    const observation=costObservation(b);
    for(const k of ['source_ref','project_ref','model','line_ref'])assertNoSecrets(observation[k],'provider statement reference');
    const key={provider:'eq.'+observation.provider,project_ref:'eq.'+observation.project_ref,source_sha256:'eq.'+observation.source_sha256,line_ref:'eq.'+observation.line_ref};
    const inserted=await rest(call,'spry_assessment_cost_observations',{on_conflict:'provider,project_ref,source_sha256,line_ref'},'POST',{...observation,actor:user.id},'resolution=ignore-duplicates,return=representation');
    const row=inserted?.[0]||(await rest(call,'spry_assessment_cost_observations',key))?.[0];
    need(row&&Object.entries(observation).every(([k,v])=>row[k]===v),409,'Statement line conflicts with existing evidence.');
    return reply({id:row.id,attribution:'unallocated_statement_line',budget_released:false});
   }
  }
  throw new HttpError(404,'Unknown reconciliation operation.');
 }
 // Read-only reconciliation: only a persisted assessment notice can select a provider ID.
 if(path==='admin/assessment-exceptions/delivery'&&method==='POST'){
  need(uuid.test(b.id||''),400,'Invalid notification identifier.');
  const notice=(await rest(call,'spry_wl_notifications',{id:'eq.'+b.id,category:'eq.assessment_exception',select:'id,state,receipt'}))?.[0];
  need(notice,404,'Notification unavailable.');
  if(notice.state!=='sent'||!uuid.test(notice.receipt||''))return reply({state:notice.state,delivery:'unknown',observed_at:null});
  need(env.SPRY_RESEND_KEY,503,'Email provider not configured.');
  const result=await remote('https://api.resend.com/emails/'+encodeURIComponent(notice.receipt),{headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY}});
  need(result?.id===notice.receipt&&result.object==='email',502,'Invalid email provider receipt.');
  const allowed=new Set(['sent','delivered','delivery_delayed','bounced','complained','opened','clicked','failed','scheduled','canceled','suppressed']);
  return reply({state:notice.state,delivery:allowed.has(result.last_event)?result.last_event:'unknown',observed_at:new Date().toISOString()});
 }
 if(path==='admin/assessment-exceptions/settings'&&method==='GET'){
  const settings=(await rest(call,'spry_wl_notify_settings',{id:'eq.true',select:'recipients,enabled,categories,daily_hour,weekly_day'}))?.[0];
  need(settings,503,'Notification settings unavailable.');return reply({settings});
 }
 if(path==='admin/assessment-exceptions/settings'&&method==='POST'){
  need(typeof b.enabled==='boolean'&&Array.isArray(b.recipients)&&b.recipients.length<=5&&b.recipients.every(emailOK)&&(!b.enabled||b.recipients.length>0),400,'Provide up to five valid founder email addresses.');
  need(Array.isArray(b.categories)&&b.categories.length<=64&&b.categories.every(c=>typeof c==='string'&&(c==='*'||/^[a-z][a-z0-9_]{0,79}$/.test(c)))&&(!b.enabled||b.categories.length>0),400,'Invalid notification categories.');
  need(Number.isInteger(b.daily_hour)&&b.daily_hour>=0&&b.daily_hour<=23&&Number.isInteger(b.weekly_day)&&b.weekly_day>=0&&b.weekly_day<=6,400,'Invalid notification schedule.');
  const values={enabled:b.enabled,recipients:[...new Set(b.recipients.map(e=>e.toLowerCase()))],categories:[...new Set(b.categories)],daily_hour:b.daily_hour,weekly_day:b.weekly_day};
  // Use the authenticated founder session, not the service key: the existing RPC independently checks founder/MFA and audits the write.
  const result=await rpc(userCall,'spry_wl_action',{p_action:'notification_settings',p_data:values});
  need(result?.ok===true,409,'Notification settings were not saved.');return reply({ok:true});
 }
 if(path==='admin/assessment-exceptions'&&method==='GET'){
  const exceptions=await rest(call,'spry_assessment_exceptions',{select:'id,client_id,code,state,note,created_at,reviewed_at',state:'in.(open,reviewed)',order:'created_at.desc',limit:'100'});
  const notices=await rest(call,'spry_wl_notifications',{select:'id,target,state,attempts,next_at,receipt,created_at',category:'eq.assessment_exception',order:'created_at.desc',limit:'100'});
  const enriched=await attachDeliveryEvidence(call,notices||[]);
  const ids=enriched.map(n=>n.id).filter(id=>uuid.test(id||''));
  const payloads=ids.length?await rest(call,'spry_assessment_notice_payloads',{notice_id:'in.('+ids.join(',')+')',select:'notice_id,payload'}):[];
  const fingerprints=new Map();
  for(const p of payloads||[])if(ids.includes(p.notice_id)&&typeof p.payload==='string')fingerprints.set(p.notice_id,await hash(p.payload));
  return reply({exceptions,notices:enriched.map(n=>({...n,payload_sha256:fingerprints.get(n.id)||null,replay_allowed:false,delivery_status:n.webhook_events.some(e=>e.type==='email.bounced'||e.type==='email.complained')?'adverse_event':n.webhook_events.some(e=>e.type==='email.delivered')?'delivered':n.state==='sent'?'accepted':'unknown'}))});
 }
 if(path==='admin/assessment-exceptions/review'&&method==='POST'){
  need(uuid.test(b.id||'')&&['reviewed','resolved'].includes(b.state)&&typeof b.note==='string'&&b.note.trim().length>=5&&b.note.length<=2000,400,'Invalid exception review.');
  need(await rpc(call,'spry_review_assessment_exception',{p_id:b.id,p_state:b.state,p_note:b.note.trim(),p_actor:user.id})===true,409,'Exception unavailable or already resolved.');
  return reply({ok:true});
 }
 throw new HttpError(404,'Unknown exception operation.');
}
