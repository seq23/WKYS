import {rpc,need} from './funnel.mjs';
export const closeoutEnabled=env=>env.SPRY_COMMERCIAL_ENABLED==='true'&&env.SPRY_P3_CONVERSION_ENABLED==='true'&&env.SPRY_P3_MEASUREMENT_ENABLED==='true'&&env.SPRY_P3_CLOSEOUT_ENABLED==='true';
// Optional documented hourly opportunity-cost assumption, never actual cash expenditure.
export function timeAdjusted(month,rate){
 if(!month||!Number.isSafeInteger(month.receipts)||month.receipts<1||!Number.isSafeInteger(month.minutes)||month.minutes<1||!Number.isSafeInteger(month.contribution)||!Number.isSafeInteger(month.settled)||typeof rate!=='string'||!/^\d{1,7}$/.test(rate)||Number(rate)<=0)return null;
 const cents=Math.round(month.minutes*Number(rate)/60);if(!Number.isSafeInteger(cents)||!Number.isSafeInteger(month.contribution-cents))return null;
 return {month:month.month,receipts:month.receipts,minutes:month.minutes,assumed_hourly_cents:Number(rate),observed_time_cost_cents:cents,cash_contribution_cents:month.contribution,time_adjusted_contribution_cents:month.contribution-cents,time_adjusted_margin_pct:month.settled>0?Math.round(10000*(month.contribution-cents)/month.settled)/100:null};
}
export async function closeoutEvidence(env,call){
 if(!closeoutEnabled(env))return null;
 const s=await rpc(call,'spry_p3_closeout_summary',{});need(s?.version===1&&s.refund_cohort&&Number.isSafeInteger(s.escalations)&&s.escalations>=0,502,'Closeout evidence unavailable.');
 return {...s,time_adjusted:timeAdjusted(s.time_month,env.SPRY_P3_FOUNDER_HOURLY_CENTS)};
}
export const escalationEnabled=env=>closeoutEnabled(env)&&env.SPRY_P3_ESCALATION_ENABLED==='true';
export async function enqueueEscalation(env,call){if(!escalationEnabled(env))return false;return await rpc(call,'spry_p3_enqueue_escalation',{})===true;}
