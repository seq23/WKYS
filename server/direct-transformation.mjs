import {need,rest,rpc,emailOK,uuid,reply} from './funnel.mjs';
import {config,latestAgreement} from './commercial.mjs';
import {assertNoSecrets} from './assessment-qa.mjs';
export const directEnabled=env=>env.SPRY_COMMERCIAL_ENABLED==='true'&&env.SPRY_DIRECT_TRANSFORMATION_INTAKE_ENABLED==='true';
function safeText(value,key){assertNoSecrets(value,key);need(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u.test(value),400,'Unsafe text in '+key+'.');}
const intakeKeys=['goals','workflows','systems','constraints'];
const scopeKeys=['deliverables','dependencies','milestones','acceptance','exclusions','handover'];
export function directFields(value,scope=false){
 const keys=scope?scopeKeys:intakeKeys;
 need(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length,400,'Complete all required fields.');
 const out={};for(const k of keys){const v=value[k];need(typeof v==='string'&&v.trim().length>=(scope?20:10)&&v.length<=(scope?3000:4000)&&(!scope||!/\[complete\]|\{\{|\}\}/i.test(v)),400,'Complete '+k+' with specific details.');safeText(v,k);out[k]=v.trim();}
 return out;
}
const one=async(call,table,query)=>(await rest(call,table,{...query,limit:'1'}))?.[0];
const projection='revision,intake,submitted_at,scope,approved_at';
export async function directCustomer(call,user,method,b){
 need(uuid.test(user.id||'')&&emailOK(user.email)&&user.email_confirmed_at,403,'Verified account required.');
 const email=user.email.toLowerCase();
 if(method==='GET'){
  const c=await one(call,'spry_contacts',{email:'eq.'+email});
  if(!c)return reply({revision:0});
  const r=await one(call,'spry_direct_transformations',{contact_id:'eq.'+c.id,owner_id:'eq.'+user.id,select:projection});
  return reply(r||{revision:0});
 }
 need(method==='POST'&&b.consent===true&&Number.isSafeInteger(b.revision)&&b.revision>=0&&typeof b.name==='string'&&b.name.trim().length>0&&b.name.length<=120&&typeof b.company==='string'&&b.company.length<=160,400,'Complete contact details and confirm consent.');
 safeText(b.name,'name');safeText(b.company,'company');
 const intake=directFields(b.intake);
 try{return reply(await rpc(call,'spry_direct_intake',{p_user:user.id,p_email:email,p_name:b.name.trim(),p_company:b.company.trim(),p_intake:intake,p_revision:b.revision}));}catch{need(false,409,'Intake could not be saved. Reload or contact concierge if a purchase or approved scope already exists.');}
}
export async function directFounder(call,user,method,id,b){
 need(uuid.test(id||''),400,'Invalid contact.');
 if(method==='GET')return reply({request:await one(call,'spry_direct_transformations',{contact_id:'eq.'+id,select:projection})||null});
 need(method==='POST'&&b.approve===true&&Number.isSafeInteger(b.revision)&&b.revision>0,400,'Confirm scope approval.');
 const scope=directFields(b.scope,true);
 try{need(await rpc(call,'spry_approve_direct_scope',{p_contact:id,p_actor:user.id,p_revision:b.revision,p_scope:scope})===true,409,'Scope approval unavailable.');}catch{need(false,409,'Scope could not be approved. Reload and review the current intake.');}
 return reply({ok:true});
}

// Authorization is separately gated until signing, payment and database acceptance are complete.
export const directOrderEnabled=env=>directEnabled(env)&&env.SPRY_DIRECT_TRANSFORMATION_ORDER_ENABLED==='true';
export async function directOrder(call,user,method,b){
 need(uuid.test(user.id||'')&&emailOK(user.email)&&user.email_confirmed_at,403,'Verified account required.');
 const email=user.email.toLowerCase();
 const c=await one(call,'spry_contacts',{email:'eq.'+email});
 need(c&&!c.client_id,409,'Independent Transformation contact required.');
 const d=await one(call,'spry_direct_transformations',{contact_id:'eq.'+c.id,owner_id:'eq.'+user.id,select:projection});
 need(d?.approved_at,409,'Approved scope required.');
 if(method==='GET'){
  const o=await one(call,'spry_orders',{contact_id:'eq.'+c.id,kind:'eq.implementation',status:'eq.pending'});
  if(o){need(o.amount===1000000&&o.proposal_revision===d.revision&&!o.blueprint_credit_order_id,409,'Order requires reconciliation.');const a=await one(call,'spry_agreement_acceptances',{order_id:'eq.'+o.id,actor:'eq.'+user.id});need(a,409,'Agreement requires reconciliation.');return reply({state:'authorized',order_id:o.id,amount:o.amount,revision:d.revision});}
  need((await config(call))?.checkout_terms_required===true,503,'Approved agreement required.');const t=await latestAgreement(call,'implementation');need(t,503,'Approved agreement unavailable.');return reply({state:'ready',amount:1000000,revision:d.revision,terms:{id:t.id,version:t.version,body:t.body}});
 }
 need(method==='POST'&&b.accept===true&&b.terms_accept===true&&b.revision===d.revision&&uuid.test(b.terms_id||''),409,'Review and accept the approved scope and agreement.');
 need((await config(call))?.checkout_terms_required===true,503,'Approved agreement required.');
 let oid;try{oid=await rpc(call,'spry_authorize_direct_order',{p_user:user.id,p_email:email,p_revision:d.revision,p_template:b.terms_id});}catch{need(false,409,'Order authorization unavailable. Reload or contact concierge.');}
 need(uuid.test(oid||''),502,'Order authorization requires reconciliation.');
 return reply({state:'authorized',order_id:oid,amount:1000000,revision:d.revision});
}
