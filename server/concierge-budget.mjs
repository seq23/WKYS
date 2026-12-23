// Alex's call budget on Cloudflare Pages. Pages Functions cannot take a Rate Limiting binding
// (https://developers.cloudflare.com/pages/functions/bindings/ lists KV, D1, R2, Workers AI, ... only),
// so the budget is a D1 table. One atomic upsert per call keeps the daily cap exact: the count only
// rises while it is under the limit, and a call that cannot be counted is refused, never allowed.
// Sizing (https://developers.cloudflare.com/workers-ai/platform/pricing/, read 22 Dec 2026): the free
// allowance is 10,000 neurons a day (UTC); llama-3.1-8b-instruct-fp8-fast costs 4,119 per million input
// tokens and 34,868 per million output tokens. A call is capped at MAX_INPUT_BYTES in (3 bytes a token, a safe
// overcount for English: 2,000 tokens) and MAX_OUTPUT_TOKENS out: 8.2 + 7.7 = 16 neurons worst case. Real prompts are 4.2 to 4.9 KB.
// Alex shares the Workers AI allowance of the account with the nightly question-page job's main-account lane (kind 3), which reads the account's
// whole day's usage live and stops at its tier ceiling (own tier: 9,000 neurons, the shared question-page engine, src/tier.mjs). That leaves
// 10,000 - 9,000 = 1,000 neurons Alex is always owed, so Alex's cap is that reserve over the worst call: 1,000 / 16 = 62, held at 60
// (a retried answer is a second counted call). Lower that ceiling and this reserve grows; raise the numbers below with it.
// Reaching the cap alerts the developer; it never turns into a canned answer.
export const ACCOUNT_FREE_NEURONS=10000;
export const SEARCH_LOOP_CEILING_NEURONS=9000;
export const MAX_INPUT_BYTES=6000;
export const MAX_OUTPUT_TOKENS=220;
export const WORST_CALL_NEURONS=Math.ceil(MAX_INPUT_BYTES/3*4119/1e6+MAX_OUTPUT_TOKENS*34868/1e6);
export const ALEX_RESERVE_NEURONS=ACCOUNT_FREE_NEURONS-SEARCH_LOOP_CEILING_NEURONS;
export const DEFAULT_DAILY_CAP=60;
export const MAX_DAILY_CAP=60;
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

// Is Alex set up to answer? Flags on, the AI binding and the count's database present, the cap above 0. Never counts a call or asks a model.
export const alexConfigured=env=>env.SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED==='true'&&env.SPRY_CONCIERGE_BILLING_MODE==='free_only'&&!!env.AI?.run&&!!env.CONCIERGE_DB?.prepare&&dailyCap(env)>0;
// The deploy-time check (GET /api/health/alex): the setup above plus a count database that can be read. It costs no neurons.
export async function alexSetup(env){
 if(!alexConfigured(env))return {status:503,body:{ok:false,error:'not_configured'}};
 try{const db=env.CONCIERGE_DB;await ensure(db);await db.prepare('SELECT count(*) AS n FROM concierge_usage WHERE day=?1').bind(dayOf(new Date())).first();return {status:200,body:{ok:true}};}
 catch{return {status:503,body:{ok:false,error:'budget_unreadable'}};}
}
