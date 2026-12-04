// Dedicated scheduled Worker. No public processing route; only Cron invokes the private API.
export async function execute(env, fetcher=fetch, lane='legacy'){
 const origin=env.SPRY_AUTOMATION_ORIGIN;
 if(!/^https:\/\/(wekeepyouspry\.com|[a-z0-9-]+\.wkys-ejt\.pages\.dev)$/.test(origin||'')||!env.SPRY_AUTOMATION_TOKEN||env.SPRY_AUTOMATION_TOKEN.length<32)throw Error('SCHEDULER_CONFIG_MISSING');
 const r=await fetcher(origin+(lane==='notifications'?'/api/funnel/automation/notifications':lane==='business'?'/api/funnel/automation/tick?lane=business':'/api/funnel/automation/tick'),{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_AUTOMATION_TOKEN},redirect:'manual',signal:AbortSignal.timeout(120000)});
 if(!r.ok)throw Error('SCHEDULER_HTTP_'+r.status);
 const result=await r.json();if(result.processed!==true&&result.processed!==false)throw Error('SCHEDULER_BAD_RECEIPT');if(result.state==='failed'||result.notification_state==='failed'||result.digest_state==='failed')throw Error('SCHEDULER_JOB_FAILED');return {processed:result.processed,state:result.state||'idle'};
}
export async function executeLanes(env,fetcher=fetch){const results=await Promise.allSettled([execute(env,fetcher,'business'),execute(env,fetcher,'notifications')]);const lanes=Object.fromEntries(['business','notifications'].map((name,i)=>[name,results[i].status==='fulfilled'?results[i].value:{state:'failed'}]));return {lanes,failed:results.some(r=>r.status==='rejected')};}
export default {fetch(){return new Response('Not found',{status:404});},async scheduled(event,env,ctx){ctx.waitUntil(executeLanes(env).then(r=>{console.log('WKYS_SCHEDULE',JSON.stringify(r));if(r.failed)throw Error('SCHEDULER_LANE_FAILED');}).catch(e=>{console.error('WKYS_SCHEDULE_FAILED');throw e;}));}};
