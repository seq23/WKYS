import {need,rest,rpc,uuid,emailOK} from './funnel.mjs';
import {config,latestAgreement,acceptAgreement,hash} from './commercial.mjs';
import {provider,archiveCompleted,evidence,signedArchiveResponse} from './signwell.mjs';
import {acceptanceSignwellTestMode} from './checkout-mode.mjs';
import {ASSESSMENT_CREDIT_CENTS,IMPLEMENTATION_TOTAL_CENTS,UPGRADE_BALANCE_CENTS,usd} from './prices.mjs';
const eq=x=>'eq.'+x;
const one=async(c,t,q)=>(await rest(c,t,{...q,limit:'1'}))?.[0];
const update=(c,id,b,q={})=>rest(c,'spry_external_signatures',{id:eq(id),...q},'PATCH',b);
const safeURL=x=>typeof x==='string'&&/^https:\/\/www\.signwell\.com\/docs\/[A-Za-z0-9/_-]+\/?$/.test(x);
const escape=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
// Test mode only inside the in-process local acceptance capability; every hosted copy must say SIGNWELL_WKYS_TEST_MODE='false'.
export function allowed(env){need(env.SPRY_COMMERCIAL_ENABLED==='true'&&env.SIGNWELL_WKYS_ENABLED==='true'&&env.SIGNWELL_WKYS_TEST_MODE===(acceptanceSignwellTestMode(env)?'true':'false')&&env.SIGNWELL_WKYS_IMPLEMENTATION_APPROVED==='true'&&typeof env.SIGNWELL_WKYS_API_KEY==='string'&&env.SIGNWELL_WKYS_API_KEY.length>=16,503,'Implementation signing is not open. Contact your concierge.');}
export function cap(env){const n=Number(env.SIGNWELL_WKYS_DAILY_DOCUMENT_LIMIT);need(Number.isInteger(n)&&n>=1&&n<=20,503,'Signing budget not configured.');return n;}
export const CREDITED_UPGRADE_BALANCES=Object.freeze([UPGRADE_BALANCE_CENTS,860000,865000]);
// Pricing text is derived from the persisted order, never from the browser.
// Keep the historical discounted wording byte-identical for signed source hashes.
export function implementationPrice(order){
 need(order?.kind==='implementation'&&(CREDITED_UPGRADE_BALANCES.includes(order.amount)||order.amount===IMPLEMENTATION_TOTAL_CENTS),409,'Invalid implementation price.');
 if(order.amount===IMPLEMENTATION_TOTAL_CENTS)return {credit:0,amount:1000000,label:'SPRY AI Transformation',agreement:'Implementation: $10,000 USD; paid assessment credit: $0 USD; balance: $10,000 USD.'};
 const credit=order.amount===UPGRADE_BALANCE_CENTS?ASSESSMENT_CREDIT_CENTS:IMPLEMENTATION_TOTAL_CENTS-order.amount;
 return {credit,amount:order.amount,label:'SPRY AI Transformation (assessment credit applied)',agreement:`Implementation: ${usd(IMPLEMENTATION_TOTAL_CENTS)} USD; paid assessment credit: ${usd(credit)} USD; balance: ${usd(order.amount)} USD.`};
}
export function agreementHTML(order,acceptance,template){return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SPRY implementation agreement</title></head><body><h1>SPRY implementation agreement</h1><p>Order: '+escape(order.id)+'<br>Signer: '+escape(acceptance.signer_name)+' ('+escape(acceptance.signer_email)+')<br>Agreement version: '+escape(template.version)+'<br>Agreement SHA-256: '+escape(template.body_hash)+'<br>Proposal revision: '+escape(order.proposal_revision)+'<br>'+implementationPrice(order).agreement+'</p><h2>Agreement</h2><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+escape(template.body)+'</div><h2>Approved scope</h2><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+escape(acceptance.proposal_snapshot)+'</div></body></html>';}
function base64(s){let b='';for(const x of new TextEncoder().encode(s))b+=String.fromCharCode(x);return btoa(b);}
async function context(call,client,user){const contact=await one(call,'spry_contacts',{client_id:eq(client)});need(contact&&emailOK(user.email)&&contact.email===user.email.toLowerCase()&&user.email_confirmed_at,403,'Verified account owner required.');const a=await one(call,'spry_assessments',{client_id:eq(client)});need(a?.status==='published'&&a.proposal_approved&&typeof a.proposal==='string'&&a.proposal.trim().length>=30,409,'Approved proposal required.');return {contact,a};}
async function accepted(call,order,contact,a){const acceptance=await one(call,'spry_agreement_acceptances',{order_id:eq(order.id)});need(acceptance&&acceptance.contact_id===contact.id&&acceptance.signer_email===contact.email&&acceptance.proposal_snapshot===a.proposal&&order.proposal_revision===a.revision&&CREDITED_UPGRADE_BALANCES.includes(order.amount),409,'Order agreement requires reconciliation.');const template=await one(call,'spry_agreement_templates',{id:eq(acceptance.template_id)});need(template?.kind==='implementation'&&await hash(template.body)===template.body_hash,409,'Agreement integrity mismatch.');return {acceptance,template};}
export function publicState(row){if(!row)return {state:'not_started'};if(!row.acceptance_id)return {state:'needs_review'};return {state:row.state,...(row.state==='sent'&&safeURL(row.signing_url)?{signing_url:row.signing_url}:{}),...(row.state==='creating'?{state:'creating'}:{})};}
export async function upgradeStatus(call,client,user){const {contact}=await context(call,client,user);const order=await one(call,'spry_orders',{contact_id:eq(contact.id),kind:'eq.implementation',status:'eq.pending'});if(!order)return {state:'not_started'};const row=await one(call,'spry_external_signatures',{order_id:eq(order.id)});const cancelable=!row&&await rpc(call,'spry_unattempted_implementation',{p_order:order.id})===true;return {...publicState(row),accepted:!!await one(call,'spry_agreement_acceptances',{order_id:eq(order.id)}),...(cancelable?{cancelable_order:order.id}:{})};}
export async function cancelUpgrade(call,client,user,b){
 const {a}=await context(call,client,user);
 need(b.revision===a.revision&&uuid.test(b.order_id||''),409,'Order or proposal changed; reload.');
 const canceled=await rpc(call,'spry_cancel_unattempted_implementation',{p_order:b.order_id,p_client:client,p_actor:user.id,p_email:user.email.toLowerCase()});
 need(canceled===true,409,'Order cannot be canceled automatically. Contact your concierge for provider reconciliation.');
 return {state:'not_started',canceled:true};
}
export async function beginUpgrade(env,call,client,user,b){allowed(env);const limit=cap(env);const {contact,a}=await context(call,client,user);need(b.revision===a.revision,409,'Proposal changed; reload and review.');const cfg=await config(call);need(cfg?.checkout_terms_required===true,503,'Approved implementation agreement required.');let order=await one(call,'spry_orders',{contact_id:eq(contact.id),kind:'eq.implementation',status:'eq.pending'});if(!order){const terms=await latestAgreement(call,'implementation');need(b.accept===true&&b.terms_accept===true&&terms?.id===b.terms_id,409,'Review and accept the current proposal and agreement.');const oid=await rpc(call,'spry_upgrade_order',{p_contact:contact.id,p_revision:a.revision,p_actor:user.id});order=await one(call,'spry_orders',{id:eq(oid)});}
 need(order?.status==='pending'&&order.contact_id===contact.id&&order.kind==='implementation'&&CREDITED_UPGRADE_BALANCES.includes(order.amount)&&!order.stripe_session,409,'Order requires reconciliation.');
 const prior=await one(call,'spry_external_signatures',{order_id:eq(order.id)});if(prior)return publicState(prior);
 if(!await one(call,'spry_agreement_acceptances',{order_id:eq(order.id)})){need(b.accept===true&&b.terms_accept===true,409,'Review and accept the agreement.');await acceptAgreement(call,order,contact,b,user.id,a.proposal);}
 const {acceptance,template}=await accepted(call,order,contact,a);return reserveAndSend(env,call,order,contact,user,acceptance,template,limit);
}
export async function reserveAndSend(env,call,order,contact,user,acceptance,template,limit,{render=agreementHTML,reserve='spry_reserve_implementation_signature'}={}){const html=render(order,acceptance,template), digest=await hash(html);
 const reserved=await rpc(call,reserve,{p_order:order.id,p_acceptance:acceptance.id,p_hash:digest,p_actor:user.id,p_limit:limit});
 const row=Array.isArray(reserved)?reserved[0]:reserved;need(row?.id,502,'Signature reservation unavailable.');if(!row.claimed)return publicState(row);
 const metadata={wkys_order:order.id,wkys_acceptance:acceptance.id,wkys_source_sha256:digest},testMode=acceptanceSignwellTestMode(env);
 try{const doc=await provider(env,'/documents','POST',{test_mode:testMode,name:(testMode?'TEST — ':'')+'SPRY implementation agreement',files:[{name:'implementation-agreement.html',file_base64:base64(html)}],recipients:[{id:'1',name:acceptance.signer_name,email:acceptance.signer_email}],with_signature_page:true,embedded_signing:true,allow_reassign:false,metadata,expires_in:14,reminders:true});
 const recipient=doc.recipients?.find(x=>x.email?.toLowerCase()===contact.email);need(uuid.test(doc.id||'')&&safeURL(recipient?.embedded_signing_url)&&doc.test_mode===testMode&&Object.entries(metadata).every(([k,v])=>doc.metadata?.[k]===v),502,'Signing response requires reconciliation.');
 const saved=await update(call,row.id,{provider_document_id:doc.id,state:'sent',signing_url:recipient.embedded_signing_url},{state:'eq.creating'});need(saved?.length===1,502,'Signing reservation changed.');return publicState(saved[0]);
 }catch(e){await update(call,row.id,{state:'needs_review'},{state:'eq.creating'}).catch(()=>{});throw e;}
}
export async function verifyImplementation(env,call,row){allowed(env);need(row?.acceptance_id&&uuid.test(row.provider_document_id||'')&&/^[a-f0-9]{64}$/.test(row.source_sha256||'')&&row.kind==='implementation',409,'Signature requires reconciliation.');if(row.state==='completed')return row;need(row.state==='sent',409,'Signature requires reconciliation.');
 const claim=await rpc(call,'spry_claim_signature_verification',{p_id:row.id});if(!claim)return row;
 const doc=await provider(env,'/documents/'+row.provider_document_id);const proof=evidence(doc,row.signer_email);need(proof.id===row.provider_document_id&&doc.test_mode===acceptanceSignwellTestMode(env)&&doc.metadata?.wkys_order===row.order_id&&doc.metadata?.wkys_acceptance===row.acceptance_id&&doc.metadata?.wkys_source_sha256===row.source_sha256&&doc.recipients.length===1,502,'Signature evidence mismatch.');
 if(!proof.completed){
  const state=['canceled','expired','declined'].includes(proof.status)?(proof.status==='declined'?'canceled':proof.status):'sent';
  if(state==='sent')return row;
  // Retain verified provider evidence for concierge reconciliation. A terminal
  // document alone does not authorize releasing credit or canceling checkout.
  const snapshot={id:doc.id,status:proof.status,test_mode:doc.test_mode,metadata:doc.metadata,recipients:doc.recipients.map(r=>({email:r.email,status:r.status}))};
  const saved=await update(call,row.id,{state,signing_url:null,verified_at:new Date().toISOString(),provider_snapshot:snapshot},{state:'eq.sent',provider_document_id:eq(row.provider_document_id)});
  need(saved?.length===1,409,'Signature changed; reload.');return saved[0];
 }
 const archive=await archiveCompleted(env,doc.id,row.id);const snapshot={id:doc.id,status:proof.status,test_mode:doc.test_mode,metadata:doc.metadata,recipients:doc.recipients.map(r=>({email:r.email,status:r.status}))};const saved=await update(call,row.id,{state:'completed',signing_url:null,verified_at:new Date().toISOString(),provider_snapshot:snapshot,archive_path:archive.path,archive_sha256:archive.sha256,archive_bytes:archive.bytes},{state:'eq.sent'});need(saved?.length===1,409,'Signature changed; reload.');return saved[0];
}
export async function continueUpgrade(env,call,client,user,b){allowed(env);const {contact,a}=await context(call,client,user);need(b.revision===a.revision,409,'Proposal changed; reload.');const order=await one(call,'spry_orders',{contact_id:eq(contact.id),kind:'eq.implementation',status:'eq.pending'});need(order,409,'Start signing first.');const {acceptance,template}=await accepted(call,order,contact,a);let row=await one(call,'spry_external_signatures',{order_id:eq(order.id)});need(row?.acceptance_id===acceptance.id&&row.source_sha256===await hash(agreementHTML(order,acceptance,template)),409,'Signature binding requires reconciliation.');if(row.state==='sent')row=await verifyImplementation(env,call,row);if(row.state!=='completed')return {result:publicState(row)};
 need(await rpc(call,'spry_implementation_signature_ready',{p_order:order.id})===true,409,'Archived signature not verified.');await signedArchiveResponse(env,row);return {order,contact};}

// Direct signing shares the original reservation budget and provider evidence checks.
export async function directSigning(env,call,user,method,b){
 need(env.SPRY_DIRECT_TRANSFORMATION_SIGNING_ENABLED==='true',404,'Direct signing unavailable.');
 need(uuid.test(user.id||'')&&emailOK(user.email)&&user.email_confirmed_at&&user.is_anonymous!==true,403,'Verified account owner required.');
 const contact=await one(call,'spry_contacts',{email:eq(user.email.toLowerCase())});need(contact&&!contact.client_id,409,'Independent contact required.');
 const scope=await one(call,'spry_direct_transformations',{contact_id:eq(contact.id),owner_id:eq(user.id)});need(scope?.approved_at,409,'Approved scope required.');
 const order=await one(call,'spry_orders',{contact_id:eq(contact.id),kind:'eq.implementation',status:'eq.pending'});need(order?.amount===1000000&&!order.blueprint_credit_order_id&&order.proposal_revision===scope.revision,409,'Authorized direct order required.');
 const acceptance=await one(call,'spry_agreement_acceptances',{order_id:eq(order.id),actor:eq(user.id)});need(acceptance?.contact_id===contact.id&&acceptance.signer_email===contact.email,409,'Order agreement requires reconciliation.');
 const template=await one(call,'spry_agreement_templates',{id:eq(acceptance.template_id)});need(template?.kind==='implementation'&&await hash(template.body)===template.body_hash,409,'Agreement integrity mismatch.');
 const sourceHash=await hash(agreementHTML(order,acceptance,template));
 let row=await one(call,'spry_external_signatures',{order_id:eq(order.id)});
 if(row)need(row.acceptance_id===acceptance.id&&row.source_sha256===sourceHash&&row.contact_id===contact.id,409,'Signature binding requires reconciliation.');
 if(method==='GET')return publicState(row);
 need(method==='POST'&&b.revision===scope.revision&&b.order_id===order.id,409,'Order or scope changed; reload.');allowed(env);
 if(b.action==='start'){need(!order.stripe_session,409,'Checkout already initiated.');need((await config(call))?.checkout_terms_required===true,503,'Approved implementation agreement required.');if(row)return publicState(row);return reserveAndSend(env,call,order,contact,user,acceptance,template,cap(env));}
 if(b.action==='archive'){need(row?.state==='completed',404,'Signed agreement unavailable.');return signedArchiveResponse(env,row);}
 if(b.action==='checkout'){need(env.SPRY_DIRECT_TRANSFORMATION_CHECKOUT_ENABLED==='true'&&row?.state==='completed',409,'Verified direct signing required.');need(await rpc(call,'spry_implementation_signature_ready',{p_order:order.id})===true,409,'Archived signature not verified.');await signedArchiveResponse(env,row);return {order,contact};}
 need(b.action==='verify'&&row,409,'Start signing first.');if(row.state==='sent')row=await verifyImplementation(env,call,row);
 if(row.state==='completed')await signedArchiveResponse(env,row);
 return publicState(row);
}
