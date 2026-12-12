// Founder Privacy & Auto-Delete Controls.
// Auto-delete at 90 days stays ON by default; founders can manually save data
// (pause auto-delete), purge intake early, or delete a delivered Blueprint
// on customer request while preserving legal, billing & SHA-256 receipts.
// Open Stripe disputes automatically enforce a Litigation Hold.
import {filesDeletedEmail} from './files-deleted-email.mjs';
import {uuid,need,rest,rpc,remote} from './funnel.mjs';
import {REPLY_TO} from './contact.mjs';

const DAY_MS=86400000;
const DELETED_MARKER='[Deleted at customer request]';
const first=a=>Array.isArray(a)?a[0]:null;
const one=async(call,table,query)=>first(await rest(call,table,{...query,limit:'1'}));
const patch=(call,table,query,body)=>rest(call,table,query,'PATCH',body);
const post=(call,table,body)=>rest(call,table,{},'POST',body);

function assertClientId(v){
 need(uuid.test(v||''),400,'Select one valid client workspace.');
 return v;
}

function assertReason(v,min=8){
 const s=typeof v==='string'?v.trim():'';
 need(s.length>=min&&s.length<=500&&!/[<>\u0000-\u001f]/.test(s),400,`A safe reason of ${min}–500 characters is required.`);
 return s;
}

export function privacyConfirmationEmail(kind,{name}={}){
 const greeting=name&&typeof name==='string'&&name.trim()?`Hi ${name.trim()},`:'Hello,';
 return {
  subject:'Confirmation: Your SPRY intake responses have been deleted',
  text:[
   greeting,
   '',
   'This confirms that your Blueprint intake responses and working copies have been deleted.',
   '',
   'Your delivered Blueprint and the minimum billing, purchase agreement, and verification records remain retained as described in our Privacy Notice (https://wekeepyouspry.com/privacy).',
   '',
   'If you have any questions, reply to hello@wekeepyouspry.com.',
   '',
   'We Keep You Spry'
  ].join('\n')
 };
}

async function hasOpenDispute(call,clientId){
 const contacts=await rest(call,'spry_contacts',{client_id:'eq.'+clientId,select:'id',limit:'100'});
 if(!Array.isArray(contacts)||!contacts.length)return false;
 const cids=contacts.map(c=>c.id).filter(id=>uuid.test(id||''));
 if(!cids.length)return false;
 const orders=await rest(call,'spry_orders',{contact_id:'in.('+cids.join(',')+')',select:'id',limit:'200'});
 if(!Array.isArray(orders)||!orders.length)return false;
 const oids=orders.map(o=>o.id).filter(id=>uuid.test(id||''));
 if(!oids.length)return false;
 const openObs=await one(call,'spry_financial_observations',{order_id:'in.('+oids.join(',')+')',dispute_state:'eq.open',select:'order_id'});
 return Boolean(openObs);
}

async function primaryContact(call,clientId){
 return one(call,'spry_contacts',{client_id:'eq.'+clientId,select:'id,email,name',order:'created_at.asc'});
}

async function sendPrivacyEmail(env,to,email,idempotencyKey,request=remote){
 if(!env?.SPRY_RESEND_KEY||!to)return null;
 const from=env.SPRY_EMAIL_FROM||'We Keep You Spry <hello@wekeepyouspry.com>';
 const r=await request('https://api.resend.com/emails',{
  method:'POST',
  headers:{
   Authorization:'Bearer '+env.SPRY_RESEND_KEY,
   'Content-Type':'application/json',
   'Idempotency-Key':idempotencyKey
  },
  body:JSON.stringify({from,reply_to:REPLY_TO,to:[to],subject:email.subject,text:email.text})
 });
 return typeof r?.id==='string'?r.id:null;
}

// The one early delete (PD66): the founder's on-request delete and the buyer's "I've saved my files" tick both run it,
// so both make the same checks, run the same database erasure and send the same confirmation. Asking again after the
// files are gone changes nothing and sends nothing.
export async function deleteFilesNow({call,env={},clientId,reason,actor=null,sendEmail=true,request=remote,now=Date.now}){
  const client=await one(call,'spry_clients',{id:'eq.'+clientId,select:'id,retention_hold'});
  need(client,404,'Workspace not found.');
  need(!(await hasOpenDispute(call,clientId)),409,'Litigation Hold: cannot delete while a dispute is open.');
  // A legal hold stops the early delete as it stops the 14-day job (the database refuses too).
  need(client.retention_hold!==true,409,'Legal hold: release the hold before deleting this order.');
  const result=await rpc(call,'spry_delete_delivered_blueprint',{
   p_client:clientId,
   p_reason:reason,
   p_actor:actor
  });
  let emailId=null,emailWarning=null;
  // Asking again after the files are gone changes nothing and sends nothing: the first delete already confirmed it.
  if(sendEmail&&result?.already_deleted!==true){
   const contact=await primaryContact(call,clientId);
   if(contact?.email){
    try{
     const email=filesDeletedEmail({deletedAt:result?.files_deleted_at,requested:true,name:contact.name});
     email.text+='\n\nIf you have any questions, reply to hello@wekeepyouspry.com.\n\nWe Keep You Spry';
     emailId=await sendPrivacyEmail(env,contact.email,email,`wkys-privacy-delete-${clientId}-${result?.event_id||Math.floor(now()/1000)}`,request);
     if(emailId&&result?.event_id){
      await patch(call,'spry_privacy_deletion_events',{id:'eq.'+result.event_id},{email_id:emailId});
     }
    }catch{
     emailWarning='Blueprint deleted; confirmation email could not be delivered.';
    }
   }
  }
  return {
   ok:true,
   deleted:true,
   preserved_legal_receipt:true,
   report_sha256:result?.report_sha256||null,
   published_at:result?.published_at||null,
   event_id:result?.event_id||null,
   email_id:emailId,
   ...(emailWarning?{email_warning:emailWarning}:{})
  };
}

export async function privacyControls({path,method,body={},query=new URLSearchParams(),ownerRpc,call,env={},user={},now=Date.now,request=remote}){
 need(await ownerRpc('spry_blueprint_owner_allowed',{})===true,403,'Blueprint owner access and MFA required.');

 if(path==='admin/commercial/privacy-status'&&method==='GET'){
  const clientId=assertClientId(query.get('client'));
  const client=await one(call,'spry_clients',{id:'eq.'+clientId,select:'id,name,retention_hold,retention_hold_reason,retention_hold_at,retention_hold_by'});
  need(client,404,'Workspace not found.');
  const [assessment,publication,openDispute,events]=await Promise.all([
   one(call,'spry_assessments',{client_id:'eq.'+clientId,select:'status,intake_purged_at,report'}),
   one(call,'spry_assessment_publications',{client_id:'eq.'+clientId,select:'published_at,report,report_sha256'}),
   hasOpenDispute(call,clientId),
   rest(call,'spry_privacy_deletion_events',{client_id:'eq.'+clientId,select:'id,action,reason,preserved_legal_receipt,email_id,actor,created_at',order:'created_at.desc',limit:'20'})
  ]);
  const publishedAt=publication?.published_at||null;
  const pubMs=publishedAt?Date.parse(publishedAt):NaN;
  const autoDeleteAt=Number.isFinite(pubMs)?new Date(pubMs+90*DAY_MS).toISOString():null;
  const intakePurgedAt=assessment?.intake_purged_at||null;
  const blueprintDeleted=publication?.report===DELETED_MARKER;
  const daysRemaining=autoDeleteAt&&!intakePurgedAt&&!blueprintDeleted
   ?Math.max(0,Math.ceil((Date.parse(autoDeleteAt)-now())/DAY_MS))
   :null;
  return {
   client_id:clientId,
   client_name:client.name,
   published_at:publishedAt,
   auto_delete_at:autoDeleteAt,
   days_remaining:daysRemaining,
   intake_purged_at:intakePurgedAt,
   blueprint_deleted:blueprintDeleted,
   retention_hold:Boolean(client.retention_hold),
   retention_hold_reason:client.retention_hold_reason||null,
   retention_hold_at:client.retention_hold_at||null,
   open_dispute:openDispute,
   report_sha256:publication?.report_sha256||null,
   events:Array.isArray(events)?events:[]
  };
 }

 if(path==='admin/commercial/privacy-hold'&&method==='POST'){
  const clientId=assertClientId(body.client_id);
  need(typeof body.hold==='boolean',400,'Specify whether manual retention hold is enabled.');
  const reason=assertReason(body.reason,8);
  const client=await one(call,'spry_clients',{id:'eq.'+clientId,select:'id,retention_hold'});
  need(client,404,'Workspace not found.');
  const nowIso=new Date(now()).toISOString();
  await patch(call,'spry_clients',{id:'eq.'+clientId},body.hold
   ?{retention_hold:true,retention_hold_reason:reason,retention_hold_at:nowIso,retention_hold_by:user?.id||null}
   :{retention_hold:false,retention_hold_reason:null,retention_hold_at:null,retention_hold_by:null}
  );
  const action=body.hold?'hold_on':'hold_off';
  await post(call,'spry_privacy_deletion_events',{
   client_id:clientId,
   action,
   reason,
   preserved_legal_receipt:true,
   actor:user?.id||null
  });
  return {
   ok:true,
   client_id:clientId,
   retention_hold:body.hold,
   retention_hold_reason:body.hold?reason:null,
   action
  };
 }

 if(path==='admin/commercial/privacy-purge-intake'&&method==='POST'){
  const clientId=assertClientId(body.client_id);
  const reason=body.reason===undefined||body.reason===''?'Founder manual intake purge':assertReason(body.reason,8);
  const client=await one(call,'spry_clients',{id:'eq.'+clientId,select:'id,retention_hold'});
  need(client,404,'Workspace not found.');
  need(!(await hasOpenDispute(call,clientId)),409,'Litigation Hold: cannot purge while a dispute is open.');
  need(!client.retention_hold,409,'Manual retention hold is active. Resume auto-delete before purging.');
  const result=await rpc(call,'spry_purge_intake',{p_client:clientId,p_dry_run:false});
  let emailId=null,emailWarning=null;
  if(body.send_email===true){
   const contact=await primaryContact(call,clientId);
   if(contact?.email){
    try{
     const email=privacyConfirmationEmail('purge_intake',{name:contact.name});
     emailId=await sendPrivacyEmail(env,contact.email,email,`wkys-privacy-purge-${clientId}-${Math.floor(now()/1000)}`,request);
    }catch{
     emailWarning='Intake purged; confirmation email could not be delivered.';
    }
   }
  }
  await post(call,'spry_privacy_deletion_events',{
   client_id:clientId,
   action:'purge_intake',
   reason,
   preserved_legal_receipt:true,
   email_id:emailId,
   actor:user?.id||null
  });
  return {ok:true,purged:true,result,email_id:emailId,...(emailWarning?{email_warning:emailWarning}:{})};
 }

 if(path==='admin/commercial/privacy-delete-blueprint'&&method==='POST'){
  const clientId=assertClientId(body.client_id);
  const reason=assertReason(body.reason,8);
  return deleteFilesNow({call,env,clientId,reason,actor:user?.id||null,sendEmail:body.send_email!==false,request,now});
 }

 need(false,404,'Unknown privacy control action.');
}
