import {optin} from '../../server/commercial.mjs';
import {db} from '../../server/funnel.mjs';
import {capture,enabled,boundedText,uuid,HttpError,publicRate} from '../../server/funnel.mjs';
const budgets = ['$10K initial installation','$30K / 90-day private engagement','Exploring options'];
const headers = {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply = (status,message) => new Response(JSON.stringify({ok:status===200,message}),{status,headers});
export function blockedLeadDomain(email, list) {
  const domain = String(email || '').split('@')[1]?.trim().toLowerCase();
  if (!domain || !list) return null;
  const blocked = String(list).split(/[\s,;]+/).map(v => v.trim().toLowerCase().replace(/^@+/, '')).filter(Boolean);
  return blocked.find(b => domain === b || domain.endsWith('.' + b)) || null;
}
export async function onRequestPost({request,env}) {
  const origin=request.headers.get('Origin');
  if(origin!==new URL(request.url).origin) return reply(403,'Invalid request origin.');
  if(!request.headers.get('content-type')?.includes('application/json')) return reply(415,'Invalid request format.');
  let data;
  try { const raw=await boundedText(request,12000); data=JSON.parse(raw); } catch(e) {return reply(e instanceof HttpError?e.status:400,'Invalid inquiry.');}
  if(!data || typeof data!=='object' || Array.isArray(data)) return reply(400,'Invalid inquiry.');
  if(data['bot-field']) return reply(400,'Invalid inquiry.');
  const fields={};
  for(const [key,max,required] of [['name',120,true],['email',254,true],['company',160,false],['goals',3000,true],['budget',100,true]]){
    if(typeof data[key]!=='string') return reply(400,'Please complete the inquiry fields.');
    fields[key]=data[key].trim(); if(fields[key].length>max || (required&&!fields[key])) return reply(400,'Please check the inquiry fields.');
  }
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)||!budgets.includes(fields.budget)||data.consent!==true) return reply(400,'Please provide a valid email, budget and consent.');
  if(blockedLeadDomain(fields.email, env?.BLOCKED_LEAD_DOMAINS)) return reply(200,'Your inquiry has been received.');
  if(enabled(env)&&env.SPRY_COMMERCIAL_ENABLED==='true'){if(typeof data.id!=='string'||!uuid.test(data.id))return reply(400,'Invalid inquiry reference.');try{await publicRate(env,request,'capture');const cid=await capture(env,{...fields,id:data.id,consent:true,marketing:data.marketing===true,sheet_backup:true,attribution:data.attribution},'inquiry');if(data.marketing===true)await optin(env,db(env),{id:cid});return reply(200,'Your inquiry has been received.');}catch(e){return reply(e instanceof HttpError?e.status:502,e instanceof HttpError?e.message:'We could not confirm receipt. Please retry; your entries have been preserved.');}}
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(env.GOOGLE_SCRIPT_URL||'') || !env.SPRY_FORM_SECRET || env.SPRY_FORM_SECRET.length<32) return reply(503,'Inquiry service is not configured. Please try again later.');
  if(typeof data.id!=='string'||!uuid.test(data.id)) return reply(400,'Invalid inquiry reference.');
  try {
    const res=await fetch(env.GOOGLE_SCRIPT_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...fields,consent:true,id:data.id,secret:env.SPRY_FORM_SECRET}),redirect:'follow',signal:AbortSignal.timeout(20000)});
    if(!res.ok) throw Error('upstream status');
    const result=await res.json(); if(result.ok!==true||result.id!==data.id) throw Error('unconfirmed write');
    if(enabled(env)) await capture(env,{...fields,id:data.id,consent:true},'inquiry');
    return reply(200,'Your inquiry has been received.');
  }catch {return reply(502,'We could not confirm receipt. Please retry; your entries have been preserved.');}
}
export function onRequest({request,env}) {return request.method==='POST'?onRequestPost({request,env}):reply(405,'Method not allowed.');}
