// Optional read-only Analytics Engine reporting. Never accepts caller-provided SQL.
const categories=['opened','question','blueprint_intent','transformation_intent','blueprint_click','transformation_click','partnership_intent','partnership_click','human_click'];
export async function conciergeAnalytics(env, fetcher=fetch){
 if(env.SPRY_CONCIERGE_REPORT_ENABLED!=='true')return {status:'disabled'};
 const account=env.CLOUDFLARE_ANALYTICS_ACCOUNT_ID, dataset=env.CONCIERGE_METRICS_DATASET, token=env.CLOUDFLARE_ANALYTICS_READ_TOKEN;
 if(!/^[a-f0-9]{32}$/i.test(account||'')||!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(dataset||'')||typeof token!=='string'||!token)return {status:'unconfigured'};
 const sql=`SELECT blob1 AS surface, blob2 AS event, SUM(_sample_interval * double1) AS total FROM ${dataset} WHERE timestamp >= NOW() - INTERVAL '7' DAY AND index1 = 'alex' GROUP BY surface,event LIMIT 18`;
 try{
  const response=await fetcher(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'text/plain'},body:sql,signal:AbortSignal.timeout(8000),redirect:'error'});
  if(!response.ok)return {status:'unavailable'};
  const result=await response.json();
  if(!Array.isArray(result.data)||result.data.length>18)return {status:'unavailable'};
  const seen=new Set(),rows=[];
  for(const row of result.data){
   const key=row.surface+':'+row.event,total=Number(row.total);
   if(!['inline','widget'].includes(row.surface)||!categories.includes(row.event)||!Number.isSafeInteger(total)||total<0||seen.has(key))return {status:'unavailable'};
   seen.add(key);rows.push({surface:row.surface,event:row.event,total});
  }
  return {status:'available',window_days:7,estimated:true,rows};
 }catch{return {status:'unavailable'};}
}
