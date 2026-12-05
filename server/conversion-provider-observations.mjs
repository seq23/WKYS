// Read-only financial evidence. No new provider, raw customer data, or money movement.
import {remote,rest,need,uuid} from './funnel.mjs';
import {payoutObservations} from './conversion-payouts.mjs';
const id=(v,p)=>typeof v==='string'&&new RegExp('^'+p+'_[A-Za-z0-9]+$').test(v);
const count=v=>Number.isSafeInteger(v)&&v>=0;
const live=env=>/^(sk|rk)_live_/.test(env.SPRY_STRIPE_SECRET||'');
const unavailable=()=>({state:'unavailable',reason:'Provider evidence incomplete; no partial totals reported.'});
export async function refundObservations(env,call,{read=remote,now=new Date()}={}){
 if(env.SPRY_P3_REFUND_READ_ENABLED!=='true')return {state:'disabled'};
 if(!live(env))return unavailable();
 const end=Math.floor(now.getTime()/1000),start=end-29*86400,day=Date.parse(now.toISOString().slice(0,10)+'T00:00:00Z')/1000;
 try{
  const events=new Map(),refunds=new Map();let cursor=null,complete=false;
  for(let page=0;page<5;page++){
   const q=new URLSearchParams({limit:'100','created[gte]':String(start),'created[lte]':String(end)});for(const t of ['refund.created','refund.updated','refund.failed'])q.append('types[]',t);if(cursor)q.set('starting_after',cursor);
   const r=await read('https://api.stripe.com/v1/events?'+q,{method:'GET',headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
   need(Array.isArray(r?.data)&&r.data.length<=100&&typeof r.has_more==='boolean',502,'Invalid event page');
   for(const e of r.data){const x=e.data?.object;need(id(e.id,'evt')&&!events.has(e.id)&&e.livemode===true&&count(e.created)&&e.created>=start&&e.created<=end&&['refund.created','refund.updated','refund.failed'].includes(e.type)&&x?.object==='refund'&&id(x.id,'re')&&id(x.payment_intent,'pi')&&x.currency==='usd'&&count(x.amount)&&x.amount>0&&['succeeded','pending','requires_action','failed','canceled'].includes(x.status),502,'Invalid refund evidence');events.set(e.id,e);const old=refunds.get(x.id);need(!old||(old.intent===x.payment_intent&&old.amount===x.amount),502,'Conflicting refund evidence');refunds.set(x.id,{intent:x.payment_intent,amount:x.amount});}
   if(!r.has_more){complete=true;break;}need(r.data.length>0,502,'Empty event page');cursor=r.data.at(-1).id;
  }
  need(complete,502,'Bounded event window incomplete');
  const intents=[...new Set([...refunds.values()].map(x=>x.intent))],matches=new Map();
  for(let i=0;i<intents.length;i+=50){const batch=intents.slice(i,i+50);const rows=await rest(call,'spry_orders',{stripe_payment_intent:'in.('+batch.join(',')+')',select:'id,stripe_payment_intent,stripe_session,blueprint_test_promotion_id,paid_at,amount',limit:'100'});need(Array.isArray(rows)&&rows.length<100,502,'Incomplete order match');for(const o of rows){need(uuid.test(o.id||'')&&batch.includes(o.stripe_payment_intent)&&!matches.has(o.stripe_payment_intent),502,'Ambiguous refund order');matches.set(o.stripe_payment_intent,o);}}
  const success=new Map(),requested=new Set(),failed=new Set();let unmatched=0;
  for(const [key,x] of refunds){const o=matches.get(x.intent);if(!o){unmatched++;continue;}if(!o.stripe_session?.startsWith('cs_live_')||o.blueprint_test_promotion_id!==null||!o.paid_at)continue;need(count(o.amount)&&x.amount<=o.amount,502,'Refund exceeds order');
   const history=[...events.values()].filter(e=>e.data.object.id===key).sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));
   for(const e of history){const v=e.data.object;if(e.type==='refund.created')requested.add(key);if(e.type==='refund.failed'||v.status==='failed')failed.add(key);if(v.status==='succeeded'&&(e.type==='refund.created'||(e.type==='refund.updated'&&typeof e.data.previous_attributes?.status==='string'&&e.data.previous_attributes.status!=='succeeded'))&&!success.has(key))success.set(key,{amount:v.amount,at:e.created,order:o.id});}
  }
  const rows=[...success.values()],today=rows.filter(x=>x.at>=day),yesterday=rows.filter(x=>x.at>=day-86400&&x.at<day),sum=xs=>xs.reduce((a,x)=>{const n=a+x.amount;need(count(n),502,'Overflow');return n;},0);
  return {state:'observed',window_start:new Date(start*1000).toISOString(),window_end:new Date(end*1000).toISOString(),day:now.toISOString().slice(0,10),successful_refunds:rows.length,successful_cents:sum(rows),successful_today:today.length,successful_today_cents:sum(today),previous_utc_day:new Date((day-86400)*1000).toISOString().slice(0,10),successful_previous_day:yesterday.length,successful_previous_day_cents:sum(yesterday),refunded_orders:new Set(rows.map(x=>x.order)).size,requests:requested.size,failures:failed.size,unmatched_refunds:unmatched,basis:'Observed refund-created success or explicit status transition to succeeded in Stripe event window; unmatched intent and missing transition excluded. Not a full lifetime refund ledger.'};
 }catch{return unavailable();}
}
export async function scheduledProviderEvidence(env,call,options={}){
 const deadline=Date.now()+12000;
 const read=options.read|| (async (url,opt)=>{const remaining=deadline-Date.now();need(remaining>0,502,'Provider observation budget exceeded.');const r=await fetch(url,{...opt,redirect:'manual',signal:AbortSignal.timeout(Math.min(remaining,3500))});need(r.ok,502,'Provider observation unavailable.');return r.json();});
 const bounded={...options,read};
 const [payouts,refunds]=await Promise.all([payoutObservations(env,{...bounded,reconcile:true,orderCall:env.SPRY_P3_CLOSEOUT_ENABLED==='true'?call:null}),refundObservations(env,call,bounded)]);
 return {payouts,refunds};
}
