// Alex's budget on Cloudflare Pages. Pages Functions cannot take a Rate Limiting binding
// (https://developers.cloudflare.com/pages/functions/bindings/ lists KV, D1, R2, Workers AI, ... only),
// so every limit is a D1 table row. One atomic upsert per count keeps each limit exact: the count only
// rises while it is under the limit, and a call that cannot be counted is refused, never allowed.
// Her ruling 22 Dec 2026: Alex answers 500 replies a day, may use the Workers Paid plan past the free allowance, and stops for the
// rest of the calendar month when his PAID use reaches $5. Price source, read 22 Dec 2026: https://developers.cloudflare.com/workers-ai/platform/pricing/
// ("$0.011 per 1,000 Neurons" above the free allocation of 10,000 Neurons per day on Workers Paid; llama-3.1-8b-instruct-fp8-fast costs
// 4,119 neurons per million input tokens and 34,868 per million output tokens).
// What counts as paid: the free 10,000 a day is shared by the whole account, and the nightly question-page job (own tier
// ceiling 9,000) uses up to 9,000 of it, so Alex is always owed the last 1,000. Every neuron Alex uses past 1,000 in a UTC day is counted as paid:
// an upper bound (on a day the question pages use less, Alex's real paid use is lower), so the $5 stop can only come early, never late.
// Limits that keep one visitor from spending the 500 or the $5 (per visitor, never alarm mail per hit):
//  - 8 questions a minute per IP: a person reads an answer before asking again, so no buyer reaches it; a script does at once.
//  - 60 questions a day per IP: a long real conversation is 10 to 20 questions; 60 leaves room for an office that shares one address.
//    One IP can therefore use at most 60 of the 500 (and about 1 cent).
//  - a conversation is at most 3 questions of 500 characters per request, 6,000 bytes into the model (below).
// A call is capped at MAX_INPUT_BYTES in (3 bytes a token, a safe overcount for English: 2,000 tokens) and MAX_OUTPUT_TOKENS out:
// 8.2 + 7.7 = 16 neurons worst case, about $0.0002. Real prompts are 4.2 to 4.9 KB. Reaching a limit never turns into a canned answer.
export const ACCOUNT_FREE_NEURONS=10000;
export const SEARCH_LOOP_CEILING_NEURONS=9000;
export const MAX_INPUT_BYTES=6000;
export const MAX_OUTPUT_TOKENS=220;
export const WORST_CALL_NEURONS=Math.ceil(MAX_INPUT_BYTES/3*4119/1e6+MAX_OUTPUT_TOKENS*34868/1e6);
export const ALEX_RESERVE_NEURONS=ACCOUNT_FREE_NEURONS-SEARCH_LOOP_CEILING_NEURONS;
export const DEFAULT_DAILY_CAP=500;
export const MAX_DAILY_CAP=500;
export const IP_DAILY_LIMIT=60;
export const IP_BURST_LIMIT=8;
export const MONTHLY_PAID_STOP_DOLLARS=5;
export const DOLLARS_PER_NEURON=0.011/1000;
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
async function ipKey(ip,day,prefix='ip:'){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(day+'|'+ip));
 return prefix+[...new Uint8Array(digest)].slice(0,12).map(b=>b.toString(16).padStart(2,'0')).join('');
}
const monthStart=day=>day.slice(0,7)+'-01';
// Alex's PAID use so far this calendar month, in dollars: each UTC day's neurons past the 1,000 the free allowance always leaves him, times the published price.
export function paidDollars(rows,reserve=ALEX_RESERVE_NEURONS){
 let paid=0;
 for(const r of rows){if(!Number.isFinite(r?.n)||r.n<0)throw new Error('spend row unreadable');paid+=Math.max(0,r.n-reserve);}
 return paid*DOLLARS_PER_NEURON;
}
async function monthSpend(db,day){
 const {results}=await db.prepare("SELECT k,n FROM concierge_usage WHERE k LIKE 'neu:%' AND day>=?1").bind(monthStart(day)).all();
 if(!Array.isArray(results))throw new Error('spend rows unreadable');
 return paidDollars(results);
}
// Neurons one call used: the model's own token counts when it reports them, else an overcount from the bytes (3 per token). Never below 1.
export function neuronsUsed(usage,inBytes,outChars){
 const pin=Number.isFinite(usage?.prompt_tokens)&&usage.prompt_tokens>=0?usage.prompt_tokens:Math.ceil(inBytes/3);
 const pout=Number.isFinite(usage?.completion_tokens)&&usage.completion_tokens>=0?usage.completion_tokens:Math.ceil(outChars/3);
 return Math.max(1,Math.ceil(pin*4119/1e6+pout*34868/1e6));
}
// Add what a call used to today's count (the month's paid use is read from these rows). Never throws: false means it could not be written.
export async function recordSpend(env,neurons,now=new Date()){
 try{
  const db=env?.CONCIERGE_DB;if(!db?.prepare||!Number.isInteger(neurons)||neurons<1)return false;
  const day=dayOf(now);await ensure(db);
  await db.prepare('INSERT INTO concierge_usage(k,n,day) VALUES(?1,?2,?3) ON CONFLICT(k) DO UPDATE SET n=n+?2').bind('neu:'+day,neurons,day).run();
  return true;
 }catch{return false;}
}
// Count one call before the model runs. Never throws: any failure is "unavailable". Reasons: 'spend' (the month's paid use reached the stop),
// 'burst' and 'ip' (this visitor asked too fast or too much), 'cap' (the day's 500), 'unavailable' (a count could not be read or written).
export async function takeCall(env,ip,now=new Date()){
 try{
  const db=env?.CONCIERGE_DB;const cap=dailyCap(env);
  if(!db?.prepare||cap<1||typeof ip!=='string'||!ip)return {ok:false,reason:'unavailable'};
  const day=dayOf(now);
  await ensure(db);
  const spent=await monthSpend(db,day);
  if(spent>=MONTHLY_PAID_STOP_DOLLARS)return {ok:false,reason:'spend',dollars:spent};
  if(!await take(db,await ipKey(ip,day+'T'+now.toISOString().slice(11,16),'min:'),day,IP_BURST_LIMIT))return {ok:false,reason:'burst'};
  if(!await take(db,await ipKey(ip,day),day,IP_DAILY_LIMIT))return {ok:false,reason:'ip'};
  if(!await take(db,'all:'+day,day,cap))return {ok:false,reason:'cap'};
  await db.prepare("DELETE FROM concierge_usage WHERE (day<?1 AND k NOT LIKE 'neu:%') OR day<?2").bind(day,monthStart(day)).run().catch(()=>{});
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
