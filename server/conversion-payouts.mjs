import {remote,need,rest,uuid} from './funnel.mjs';
// Provider read only; dedicated flag, live keys only. No bank data or destination IDs returned.
export async function payoutObservations(env,{read=remote,now=new Date(),reconcile=false,orderCall=null}={}){
 if(env.SPRY_P3_PAYOUT_READ_ENABLED!=='true')return {state:'disabled'};
 if(!/^(sk|rk)_live_/.test(env.SPRY_STRIPE_SECRET||''))return {state:'unavailable',reason:'Live Stripe payout read not configured.'};
 const end=Math.floor(now.getTime()/1000),start=end-30*86400;
 const base={state:'observed',window_start:new Date(start*1000).toISOString(),window_end:new Date(end*1000).toISOString()};
 try{
  let cursor=null;const seen=new Set(),totals={paid:0,pending:0,in_transit:0,failed:0,canceled:0};let count=0;const eligible=[];let otherPaid=0;
  for(let page=0;page<5;page++){
   const q=new URLSearchParams({limit:'100','created[gte]':String(start),'created[lte]':String(end)});if(cursor)q.set('starting_after',cursor);
   const result=await read('https://api.stripe.com/v1/payouts?'+q,{method:'GET',headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
   need(Array.isArray(result?.data)&&result.data.length<=100&&typeof result.has_more==='boolean',502,'Incomplete payout list.');
   for(const x of result.data){
    need(/^po_[A-Za-z0-9]+$/.test(x.id||'')&&!seen.has(x.id)&&x.livemode===true&&x.currency==='usd'&&Number.isSafeInteger(x.created)&&x.created>=start&&x.created<=end&&Number.isSafeInteger(x.amount)&&x.amount>=0&&Object.hasOwn(totals,x.status),502,'Payout evidence mismatch.');
    seen.add(x.id);totals[x.status]+=x.amount;need(Number.isSafeInteger(totals[x.status]),502,'Payout total exceeds bound.');count++;if(x.status==='paid'){if(x.automatic===true&&x.reconciliation_status==='completed'&&!x.reversed_by&&!x.original_payout)eligible.push({id:x.id,amount:x.amount});else otherPaid++;}
   }
   if(!result.has_more){const observation={...base,count,paid_cents:totals.paid,pending_cents:totals.pending+totals.in_transit,failed_cents:totals.failed+totals.canceled};if(reconcile)observation.reconciliation=await reconcilePayouts(env,eligible,otherPaid,read,orderCall);return observation;}
   need(result.data.length>0,502,'Incomplete payout pagination.');cursor=result.data.at(-1).id;
  }
  return {state:'unavailable',reason:'Payout window exceeds bounded read; no partial totals reported.'};
 }catch{return {state:'unavailable',reason:'Stripe payout evidence incomplete or unavailable.'};}
}

// Automatic paid payouts only: check the provider's complete linked balance-transaction
// list, not an assumed bank deposit. No raw transaction/customer data is retained.
async function reconcilePayouts(env,eligible,otherPaid,read,orderCall){
 const matched=[];const seen=new Set();let reconciled=0,reconciledCents=0,transactionCount=0,mismatch=0,incomplete=0;
 for(const p of eligible.slice(0,10)){
  try{let cursor=null,total=0,complete=false;const local=new Set(),localMatches=[];
   for(let page=0;page<3;page++){
    const q=new URLSearchParams({payout:p.id,limit:'100'});if(orderCall)q.append('expand[]','data.source');if(cursor)q.set('starting_after',cursor);
    const r=await read('https://api.stripe.com/v1/balance_transactions?'+q,{method:'GET',headers:{Authorization:'Bearer '+env.SPRY_STRIPE_SECRET}});
    need(Array.isArray(r?.data)&&r.data.length<=100&&typeof r.has_more==='boolean',502,'Incomplete balance transactions.');
    for(const t of r.data){need(/^txn_[A-Za-z0-9]+$/.test(t.id||'')&&!local.has(t.id)&&!seen.has(t.id)&&t.currency==='usd'&&Number.isSafeInteger(t.amount)&&Number.isSafeInteger(t.fee)&&Number.isSafeInteger(t.net)&&t.amount-t.fee===t.net,502,'Invalid linked transaction.');local.add(t.id);if(t.type==='payout'&&(t.source===p.id||t.source?.id===p.id))continue;total+=t.net;const x=t.source;if(orderCall&&x?.livemode===true&&x.currency==='usd'&&/^pi_[A-Za-z0-9]+$/.test(x.payment_intent||'')&&((t.type==='charge'&&x.object==='charge'&&x.paid===true&&x.amount_captured===t.amount&&t.amount>0&&x.balance_transaction===t.id)||(t.type==='refund'&&x.object==='refund'&&x.status==='succeeded'&&-x.amount===t.amount&&t.amount<0&&x.balance_transaction===t.id)))localMatches.push({intent:x.payment_intent,net:t.net});need(Number.isSafeInteger(total),502,'Balance total overflow.');}
    if(!r.has_more){complete=true;break;}need(r.data.length>0,502,'Empty balance page.');cursor=r.data.at(-1).id;
   }
   if(!complete){incomplete++;continue;}for(const t of local)seen.add(t);if(total!==p.amount||!local.size){mismatch++;continue;}reconciled++;reconciledCents+=p.amount;transactionCount+=local.size;matched.push(...localMatches);
  }catch{incomplete++;}
 }
 return {state:'observed_subset',...(orderCall?{order_attribution:await attributePayoutOrders(orderCall,matched)}:{}),eligible_paid:eligible.length,other_paid:otherPaid,reconciled,reconciled_cents:reconciledCents,linked_transaction_count:transactionCount,mismatch,incomplete,not_checked:Math.max(0,eligible.length-10),basis:'Matched sum of linked Stripe balance transactions for standard automatic paid payouts only; not bank receipt or individual order settlement.'};
}

// Only net charge/refund transactions in fully matched paid automatic payouts.
// This is a windowed subset, not the full settlement or a bank deposit.
export async function attributePayoutOrders(call,rows){
 try{if(!rows.length)return {state:'unavailable',reason:'No verified charge/refund source rows in checked payouts.'};const intents=[...new Set(rows.map(x=>x.intent))];if(intents.length>100)return {state:'unavailable',reason:'Order match limit exceeded.'};const matches=new Map();
 for(let i=0;i<intents.length;i+=25){const batch=intents.slice(i,i+25);const os=await rest(call,'spry_orders',{stripe_payment_intent:'in.('+batch.join(',')+')',select:'id,stripe_payment_intent,stripe_session,blueprint_test_promotion_id,paid_at',limit:'100'});need(Array.isArray(os)&&os.length<100,502,'Incomplete order match');for(const o of os){need(uuid.test(o.id||'')&&batch.includes(o.stripe_payment_intent)&&!matches.has(o.stripe_payment_intent),502,'Ambiguous order match');matches.set(o.stripe_payment_intent,o);}}
 const totals=new Map();let unmatched=0;for(const x of rows){need(Number.isSafeInteger(x.net),502,'Invalid amount');const o=matches.get(x.intent);if(!o||!o.stripe_session?.startsWith('cs_live_')||o.blueprint_test_promotion_id!==null||!o.paid_at){unmatched++;continue;}const net=(totals.get(o.id)||0)+x.net;need(Number.isSafeInteger(net),502,'Order amount overflow');totals.set(o.id,net);}
 const all=[...totals].sort(([a],[b])=>a.localeCompare(b));const total=all.reduce((n,[,v])=>n+v,0);need(Number.isSafeInteger(total),502,'Total overflow');return {state:'observed_subset',orders:all.length,matched_net_cents:total,unmatched_transactions:unmatched,not_listed:Math.max(0,all.length-20),rows:all.slice(0,20).map(([order_id,net_cents])=>({order_id,net_cents}))};
 }catch{return {state:'unavailable',reason:'Order attribution evidence incomplete.'};}
}
