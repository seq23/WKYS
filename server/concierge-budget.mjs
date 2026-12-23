// Alex's call budget on Cloudflare Pages. Pages Functions cannot take a Rate Limiting binding
// (https://developers.cloudflare.com/pages/functions/bindings/ lists KV, D1, R2, Workers AI, ... only),
// so the budget is a D1 table. One atomic upsert per call keeps the daily cap exact: the count only
// rises while it is under the limit, and a call that cannot be counted is refused, never allowed.
// Sizing (https://developers.cloudflare.com/workers-ai/platform/pricing/, read 22 Dec 2026): the free
// allowance is 10,000 neurons a day (UTC); llama-3.1-8b-instruct-fp8-fast costs 4,119 per million input
// tokens and 34,868 per million output tokens. A call is capped at 12,000 bytes in (about 4,000 tokens)
// and 220 tokens out: about 24 neurons worst case, so 400 calls is under 9,700 neurons.
export const DEFAULT_DAILY_CAP=300;
export const MAX_DAILY_CAP=400;
export const IP_DAILY_LIMIT=15;
export function dailyCap(env){
 const raw=env?.SPRY_CONCIERGE_DAILY_CAP;
 if(raw===undefined||raw===null||String(raw).trim()==='')return DEFAULT_DAILY_CAP;
 const n=Number(raw);
 if(!Number.isInteger(n)||n<0)return DEFAULT_DAILY_CAP;
 return Math.min(n,MAX_DAILY_CAP);
}
const dayOf=now=>now.toISOString().slice(0,10);
async function ensure(db){await db.prepare('CREATE TABLE IF NOT EXISTS concierge_usage(k TEXT PRIMARY KEY,n INTEGER NOT NULL,day TEXT NOT NULL)').run();}
async function take(db,k,day,limit){
 const row=await db.prepare('INSERT INTO concierge_usage(k,n,day) VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=n+1 WHERE n<?3 RETURNING n').bind(k,day,limit).first();
 return Number.isInteger(row?.n)&&row.n>=1&&row.n<=limit;
}
async function ipKey(ip,day){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(day+'|'+ip));
 return 'ip:'+[...new Uint8Array(digest)].slice(0,12).map(b=>b.toString(16).padStart(2,'0')).join('');
}
// Count one call before the model runs. Never throws: any failure is "unavailable".
export async function takeCall(env,ip,now=new Date()){
 try{
  const db=env?.CONCIERGE_DB;const cap=dailyCap(env);
  if(!db?.prepare||cap<1||typeof ip!=='string'||!ip)return {ok:false,reason:'unavailable'};
  const day=dayOf(now);
  await ensure(db);
  if(!await take(db,await ipKey(ip,day),day,IP_DAILY_LIMIT))return {ok:false,reason:'ip'};
  if(!await take(db,'all:'+day,day,cap))return {ok:false,reason:'cap'};
  await db.prepare('DELETE FROM concierge_usage WHERE day<?1').bind(day).run().catch(()=>{});
  return {ok:true};
 }catch{return {ok:false,reason:'unavailable'};}
}
// True only when a call could still be taken today. Unknown (no database, read failed) is false.
export async function callsLeft(env,now=new Date()){
 try{
  const db=env?.CONCIERGE_DB;const cap=dailyCap(env);
  if(!db?.prepare||cap<1)return false;
  await ensure(db);
  const row=await db.prepare('SELECT n FROM concierge_usage WHERE k=?1').bind('all:'+dayOf(now)).first();
  const used=row?.n===undefined||row?.n===null?0:row.n;
  return Number.isInteger(used)&&used<cap;
 }catch{return false;}
}
