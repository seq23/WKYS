// Alex's call budget on Cloudflare Pages. Pages Functions cannot take a Rate Limiting binding
// (https://developers.cloudflare.com/pages/functions/bindings/ lists KV, D1, R2, Workers AI, ... only),
// so the budget is a D1 table. One atomic upsert per call keeps the daily cap exact: the count only
// rises while it is under the limit, and a call that cannot be counted is refused, never allowed.
// Sizing (https://developers.cloudflare.com/workers-ai/platform/pricing/, read 22 Dec 2026): the free
// allowance is 10,000 neurons a day (UTC); llama-3.1-8b-instruct-fp8-fast costs 4,119 per million input
// tokens and 34,868 per million output tokens. A call is capped at 12,000 bytes in (about 4,000 tokens)
// and 220 tokens out: about 24 neurons worst case (about 14 typical).
// Alex shares the Workers AI allowance of the account with the nightly question-page job's main-account lane (kind 3), which reads the account's
// whole day's usage live and stops at its tier ceiling (own tier: 9,000 neurons, the shared question-page engine, src/tier.mjs). That leaves
// 10,000 - 9,000 = 1,000 neurons Alex is always owed, so Alex's cap is that reserve over the worst call: 1,000 / 24 = 41, held at 40
// (a retried answer is a second counted call). Lower that ceiling and this reserve grows; raise the numbers below with it.
// Reaching the cap alerts the developer; it never turns into a canned answer.
export const ACCOUNT_FREE_NEURONS=10000;
export const SEARCH_LOOP_CEILING_NEURONS=9000;
export const WORST_CALL_NEURONS=24;
export const ALEX_RESERVE_NEURONS=ACCOUNT_FREE_NEURONS-SEARCH_LOOP_CEILING_NEURONS;
export const DEFAULT_DAILY_CAP=40;
export const MAX_DAILY_CAP=40;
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
