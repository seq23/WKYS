import {boundedText} from '../../server/funnel.mjs';
const events=new Set(['opened','question','blueprint_intent','transformation_intent','blueprint_click','transformation_click','partnership_intent','partnership_click','human_click']);
const reply=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
export async function onRequest({request,env}){
 if(request.method!=='POST')return reply(405);
 if(request.headers.get('Origin')!==new URL(request.url).origin)return reply(403);
 if(!request.headers.get('content-type')?.includes('application/json'))return reply(415);
 // Optional binding: enable only after verifying account quota and retention settings.
 if(env.SPRY_CONCIERGE_METRICS_ENABLED!=='true'||!env.CONCIERGE_METRICS?.writeDataPoint||!env.CONCIERGE_RATE?.limit)return reply(503);
 try{
  const b=JSON.parse(await boundedText(request,512));
  if(!b||Object.keys(b).sort().join(',')!=='consent,event,surface'||b.consent!==true||!events.has(b.event)||!['inline','widget'].includes(b.surface))return reply(400);
  const ip=request.headers.get('CF-Connecting-IP');if(!ip)return reply(503);
  if((await env.CONCIERGE_RATE.limit({key:'metrics:'+ip})).success!==true)return reply(429);
  env.CONCIERGE_METRICS.writeDataPoint({indexes:['alex'],blobs:[b.surface,b.event],doubles:[1]});
  return reply(204);
 }catch{return reply(503);}
}
