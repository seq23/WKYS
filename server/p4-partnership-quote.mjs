// A reviewed, non-binding Partnership proposal. It is deliberately NOT a purchase,
// signature, payment receipt or entitlement. Reuse the existing private procurement UI.
import {need,uuid,rpc} from './funnel.mjs';
import {partnershipIntakeEnabled} from './corporate-procurement.mjs';
import {directFields} from './direct-transformation.mjs';
export const partnershipQuoteEnabled=env=>partnershipIntakeEnabled(env)&&env.SPRY_P4_PARTNERSHIP_QUOTE_ENABLED==='true';
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const verified=u=>u&&uuid.test(u.id||'')&&u.email_confirmed_at&&u.is_anonymous!==true&&typeof u.email==='string';
export function quoteIssue(b,now=new Date()){
 need(uuid.test(b.id||'')&&int(b.revision,1,1000000)&&b.cost_reviewed===true,400,'Select the current reviewed Partnership request and confirm complete forecast costs.');
 need(int(b.amount_cents,2500000,1000000000)&&int(b.forecast_cost_cents,0,1000000000)&&b.forecast_cost_cents<=b.amount_cents,400,'Enter the negotiated USD price ($25,000 or more) and all attributable forecast costs in cents.');
 const expiry=b.valid_until,ts=Date.parse(expiry+'T23:59:59Z');
 need(typeof expiry==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(expiry)&&Number.isFinite(ts)&&new Date(ts).toISOString().slice(0,10)===expiry&&ts>now.getTime()&&ts-now.getTime()<=31*86400000,400,'Choose a valid expiry within the next 30 days.');
 return {p_id:b.id,p_revision:b.revision,p_amount:b.amount_cents,p_cost:b.forecast_cost_cents,p_scope:directFields(b.scope,true),p_valid_until:expiry};
}
export function quoteCustomerView(row){
 const q=row?.p4_quote;if(!q||!hash(row.p4_quote_hash))return null;
 return {amount_cents:q.amount_cents,currency:'USD',scope:Object.fromEntries(['deliverables','dependencies','milestones','acceptance','exclusions','handover'].map(k=>[k,q.scope[k]])),valid_until:q.valid_until,issued_at:q.issued_at,hash:row.p4_quote_hash,state:row.p4_quote_state,response_at:row.p4_quote_response_at||null};
}
export async function issuePartnershipQuote(call,user,b){
 need(verified(user),403,'Verified founder required.');
 const params=quoteIssue(b);const result=await rpc(call,'spry_p4_issue_partnership_quote',{...params,p_actor:user.id});
 need(hash(result),409,'Proposal could not be issued. Check the discovery record, policy, margin and current request.');
 return {ok:true,hash:result,invoice_issued:false,order_created:false};
}
export async function respondPartnershipQuote(call,user,b){
 need(verified(user)&&uuid.test(b.id||'')&&hash(b.hash)&&['request_agreement','decline'].includes(b.response)&&b.no_purchase_ack===true,400,'Review the exact proposal and acknowledge this is not a purchase.');
 need(await rpc(call,'spry_p4_respond_partnership_quote',{p_id:b.id,p_hash:b.hash,p_actor:user.id,p_email:user.email.toLowerCase(),p_response:b.response})===true,409,'Proposal is unavailable, expired or already answered.');
 return {ok:true,invoice_issued:false,order_created:false};
}
export async function withdrawPartnershipQuote(call,user,b){
 need(verified(user)&&uuid.test(b.id||'')&&hash(b.hash),400,'Select the exact proposal.');
 need(await rpc(call,'spry_p4_withdraw_partnership_quote',{p_id:b.id,p_hash:b.hash,p_actor:user.id})===true,409,'Proposal cannot be withdrawn.');
 return {ok:true};
}
