import {closeoutEvidence,closeoutEnabled} from './conversion-closeout.mjs';
import {payoutObservations} from './conversion-payouts.mjs';
import {rpc,rest,need,uuid} from './funnel.mjs';
import {conversionEnabled} from './conversion-operations.mjs';
export const measurementEnabled=env=>conversionEnabled(env)&&env.SPRY_P3_MEASUREMENT_ENABLED==='true';
export const observedTimeEnabled=env=>measurementEnabled(env)&&env.SPRY_P3_OBSERVED_TIME_ENABLED==='true';
const validId=v=>typeof v==='string'&&uuid.test(v);
const integer=(v,min=0,max=1_000_000_000_000)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const ref=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:/ -]{0,159}$/.test(v)&&!/(?:https?:\/\/|sk[-_]|bearer |password|secret|api.?key)/i.test(v);
const expected=v=>v===null||validId(v);
export function measurementPayload(b,actor){
 need(validId(actor)&&validId(b.id)&&expected(b.expected),400,'Invalid receipt or revision.');
 const base={p_id:b.id,p_actor:actor,p_expected:b.expected};
 if(b.action==='month'){
  need(/^20\d\d-(0[1-9]|1[0-2])-01$/.test(b.month||'')&&ref(b.evidence_ref)&&b.reconciled===true,400,'Confirm a closed month and private evidence reference.');
  for(const k of ['blueprint_net','implementation_net'])need(integer(b[k],-1_000_000_000_000),400,'Enter signed integer cents for reconciled settlements.');
  for(const k of ['blueprint_cost','implementation_cost','acquisition'])need(integer(b[k]),400,'Enter actual nonnegative integer cents.');
  need(b.visits===null&&b.definition===null||integer(b.visits)&&typeof b.definition==='string'&&b.definition.trim().length>=10&&b.definition.length<=240&&!/@|https?:\/\/|\b(?:password|api.?key|secret)\b/i.test(b.definition),400,'Use an aggregate, documented qualified-visit definition, without identifiers.');
  return ['spry_p3_record_month',{...base,p_month:b.month,p_ref:b.evidence_ref,p_blueprint_net:b.blueprint_net,p_implementation_net:b.implementation_net,p_blueprint_cost:b.blueprint_cost,p_implementation_cost:b.implementation_cost,p_acquisition:b.acquisition,p_visits:b.visits,p_definition:b.definition}];
 }
 if(b.action==='order_cost'){
  need(validId(b.order_id)&&integer(b.direct_cost)&&ref(b.evidence_ref)&&b.reconciled===true,400,'Confirm actual direct delivery cost for the selected live order.');
  return ['spry_p3_record_order_cost',{...base,p_order:b.order_id,p_cost:b.direct_cost,p_ref:b.evidence_ref}];
 }
 if(b.action==='touch'){
  need(validId(b.client_id)&&typeof b.publication==='string'&&b.publication.length<=40&&Number.isFinite(Date.parse(b.publication))&&integer(b.touches,0,10000)&&integer(b.minutes,0,1000000)&&((b.touches===0&&b.minutes===0)||(b.touches>0&&b.minutes>=b.touches))&&ref(b.evidence_ref)&&b.reconciled===true,400,'Confirm complete exception-touch evidence for the selected publication.');
  return ['spry_p3_touch',{...base,p_client:b.client_id,p_publication:b.publication,p_touches:b.touches,p_minutes:b.minutes,p_ref:b.evidence_ref}];
 }
 if(b.action==='assign'){
  need(['assessment_exception','strategy_consultation','payment_exception','payment_hold','automation_failure','confirmation_failure','backup_failure','service_delivery_failure','marketing_delivery_failure','editorial_hold'].includes(b.kind)&&typeof b.target==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(b.target)&&(b.assignee===null||validId(b.assignee)),400,'Invalid work assignment.');
  return ['spry_p3_assign',{...base,p_kind:b.kind,p_target:b.target,p_assignee:b.assignee}];
 }
 need(false,400,'Unknown measurement action.');
}
export async function measurementAdmin(env,call,userCall,user,method,b){
 need(measurementEnabled(env),404,'Measurement operations disabled.');
 const owner=await rpc(userCall,'spry_blueprint_owner_allowed',{})===true;
 if(method==='GET'){
  const [summary,worklist,touches,founders,months]=await Promise.all([rpc(call,'spry_p3_measurement_summary',{}),rpc(call,'spry_p3_worklist',{}),owner?rpc(call,'spry_p3_touch_worklist',{}):[],owner?rest(call,'spry_founders',{select:'user_id',order:'user_id',limit:'100'}):[],owner?rest(call,'spry_p3_monthly_evidence',{select:'id,month',order:'recorded_at.desc,id.desc',limit:'100'}):[]]);
  need(summary?.version===1&&Array.isArray(worklist)&&Array.isArray(touches)&&Array.isArray(founders)&&Array.isArray(months),502,'Measurement evidence unavailable.');
  const payouts=owner?await payoutObservations(env):{state:'restricted'};
  const providerHistory=owner&&(env.SPRY_P3_PAYOUT_READ_ENABLED==='true'||env.SPRY_P3_REFUND_READ_ENABLED==='true'||closeoutEnabled(env))?await rest(call,'spry_p3_daily_digest',{select:'day,recorded_at,provider_evidence:metrics->provider_evidence',order:'day.desc',limit:'1'}):[];
  const closeout=owner?await closeoutEvidence(env,call):null;
  return {summary,owner,worklist,touches,founders,months,payouts,closeout,providerEvidence:providerHistory?.[0]?.provider_evidence??null,observedTimeEnabled:owner&&observedTimeEnabled(env),user_id:user.id};
 }
 need(owner,403,'Enrolled owner with MFA required.');
 if(b.action==='observed_time'){
  need(observedTimeEnabled(env),404,'Observed founder time disabled.');
  need(validId(b.id)&&['blueprint_review_observed','exception_routing_observed'].includes(b.category)&&integer(b.minutes,1,60),400,'Invalid observed interaction time.');
  const result=await rpc(call,'spry_log_concierge_workload',{p_id:b.id,p_actor:user.id,p_day:new Date().toISOString().slice(0,10),p_category:b.category,p_minutes:b.minutes});
  need(result?.recorded===true&&result.id===b.id,502,'Workload observation not confirmed.');return {ok:true,id:b.id};
 }
 const [name,args]=measurementPayload(b,user.id);
 need(await rpc(call,name,args)===true,409,'Receipt conflicts with current evidence or target is ineligible. Refresh and retry.');return {ok:true,id:b.id};
}
export async function customerFeedback(env,call,user,client,method,b){
 need(measurementEnabled(env),404,'Feedback unavailable.');
 need(await rpc(call,'spry_p3_feedback_eligible',{p_client:client,p_user:user.id})===true,404,'Feedback unavailable.');
 if(method==='GET'){
  const r=await rest(call,'spry_p3_feedback',{client_id:'eq.'+client,select:'score',limit:'1'});return {score:r?.[0]?.score??null};
 }
 need(integer(b.score,1,5),400,'Choose a rating from 1 to 5.');need(await rpc(call,'spry_p3_rate',{p_client:client,p_user:user.id,p_score:b.score})===true,409,'Feedback has already been recorded or is unavailable.');return {score:b.score};
}
