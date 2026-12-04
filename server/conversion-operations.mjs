import {fulfillmentOwnerEvidence} from './fulfillment-owner-evidence.mjs';
import {closeoutEvidence,closeoutEnabled,enqueueEscalation} from './conversion-closeout.mjs';
import {scheduledProviderEvidence} from './conversion-provider-observations.mjs';
import {rpc,rest,need} from './funnel.mjs';
import {acquisitionObservations} from './acquisition-observations.mjs';
export const conversionEnabled=env=>env.SPRY_COMMERCIAL_ENABLED==='true'&&env.SPRY_P3_CONVERSION_ENABLED==='true';
export function digestActions(summary){
 const q=summary.queues,ai=summary.ai;
 const actions=[];
 const add=(key,count,label,next,priority='exception')=>{if(Number.isSafeInteger(count)&&count>0)actions.push({key,count,label,next,priority});};
 add('payment_exceptions',q.payment_exceptions,'Payment exceptions','Open payment reconciliation; verify evidence before any disposition.');
 add('payment_holds',q.payment_holds,'Payment holds','Review existing payment holds; never auto-release credit.');
 add('ai_overruns',ai.overruns,'AI cost overruns in last 24 hours','Review provider receipts and existing spending controls.');
 add('assessment_exceptions',q.assessment_exceptions,'Unresolved assessment exceptions','Use the existing assessment exception queue.');
 add('editorial_holds',q.editorial_holds,'Editorial holds','Resolve the reason in the Blueprint review panel.');
 add('service_delivery_exceptions',q.service_delivery_exceptions,'Service delivery exceptions','Reconcile delivery evidence; never blindly resend uncertain messages.');
 add('marketing_delivery_exceptions',q.marketing_delivery_exceptions,'Marketing delivery exceptions','Review lifecycle delivery receipts and suppression.');
 add('failed_jobs',q.failed_jobs,'Failed automation jobs','Use existing recovery controls; inspect the recorded failure.');
 add('expired_job_leases',q.expired_job_leases,'Expired job leases','Check the existing recovery queue before retrying.');
 add('failed_confirmations',q.failed_confirmations,'Failed confirmation jobs','Inspect consent confirmation delivery receipts.');
 add('failed_backups',q.failed_backups,'Failed CRM backups','Use the existing bounded backup retry.');
 add('human_approvals',q.human_approvals,'Blueprints awaiting mandatory human approval','Open Blueprint review and approve eligible revisions in batches.','human_service');
 add('upcoming_bookings',q.upcoming_bookings,'Confirmed appointments in next seven days','Check Cal.com; consultations are optional and customer initiated.','human_service');
 return actions;
}
export async function ownerDigest(env,call){
 need(conversionEnabled(env),404,'Conversion operations not enabled.');
 const [summary,history]=await Promise.all([rpc(call,'spry_p3_conversion_summary',{}),rest(call,'spry_p3_daily_digest',{select:'day,recorded_at,metrics',order:'day.desc',limit:'14'})]);
 need(summary?.version===1&&summary.queues&&summary.ai&&summary.cohort&&summary.revenue&&Array.isArray(history),502,'Conversion metrics unavailable.');
 const fulfillment=await fulfillmentOwnerEvidence(env,call);
 return {summary,fulfillment,actions:digestActions(summary),history:history.map(h=>{const {provider_evidence,...metrics}=h.metrics||{};return {...h,metrics};}),search:acquisitionObservations};
}
export async function recordOwnerDigest(env,call,options={}){
 if(!conversionEnabled(env))return {enabled:false,saved:false};
 let saved;
 const fulfillmentEnabled=env.SPRY_FULFILLMENT_ENABLED==='true'&&env.SPRY_P4_OWNER_EVIDENCE_ENABLED==='true';
 await enqueueEscalation(env,call);
 const providersEnabled=env.SPRY_P3_MEASUREMENT_ENABLED==='true'&&(env.SPRY_P3_PAYOUT_READ_ENABLED==='true'||env.SPRY_P3_REFUND_READ_ENABLED==='true'||closeoutEnabled(env));
 if(providersEnabled||fulfillmentEnabled){
  const now=options.now||new Date(),day=now.toISOString().slice(0,10);
  const ops=await rest(call,'spry_automation_settings',{id:'eq.true',select:'paused',limit:'1'});
  if(ops?.length!==1||ops[0].paused!==false)return {enabled:true,saved:false};
  const previous=await rest(call,'spry_p3_daily_digest',{day:'eq.'+day,select:'day',limit:'1'});
  need(Array.isArray(previous),502,'Digest history unavailable.');if(previous.length)return {enabled:true,saved:false};
  const evidence=providersEnabled?await scheduledProviderEvidence(env,call,{...options,now}):null;
  if(evidence&&closeoutEnabled(env))evidence.closeout=await closeoutEvidence(env,call);
  if(fulfillmentEnabled)saved=await rpc(call,'spry_p4_save_daily_digest',{p_day:day,p_provider:evidence,p_fulfillment:await fulfillmentOwnerEvidence(env,call)});
  else saved=await rpc(call,'spry_p3_save_provider_digest',{p_day:day,p_evidence:evidence});
 }else saved=await rpc(call,'spry_p3_save_digest',{});
 need(typeof saved==='boolean',502,'Invalid owner digest receipt.');
 return {enabled:true,saved};
}
