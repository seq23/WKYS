// Alex's budget on Cloudflare Pages. Pages Functions cannot take a Rate Limiting binding
// (https://developers.cloudflare.com/pages/functions/bindings/ lists KV, D1, R2, Workers AI, ... only),
// so every limit is a D1 table row. One atomic upsert per count keeps each limit exact: the count only
// rises while it is under the limit, and a call that cannot be counted is refused, never allowed.
// Her ruling 22 Dec 2026: Alex may use the Workers Paid plan past the free allowance and stops for the rest of the calendar month when his
// PAID use reaches $5. There is NO daily cap on total replies (her words 22 Dec 2026: "real buyers should not be capped anymore"), and the $5 stop is
// the one total stop. A visitor's question is two model calls: the reading of the line (server/concierge-read.mjs), then the answer.
// Dec 30, 2026: the answer moved from the 8B model to Gemma 4 26B, with fuller instructions. An ordinary question now uses about 50 neurons (it was about
// 11), about 1/20 of a cent, so $5 is about 9,000 paid questions a month. 83 is the most one reading and one answer can use; a second try adds up to 69,
// and the backup model, used at most once a question, up to about 230, so the very worst single question is about 380 (0.4 of a cent).
// Prices, read 30 Dec 2026 at https://developers.cloudflare.com/workers-ai/platform/pricing/ ("$0.011 per 1,000 Neurons" above the free allocation of
// 10,000 Neurons per day on Workers Paid), are per model in NEURONS below.
// What counts as paid: the free 10,000 a day is shared by the whole account, and the nightly question-page job (own tier
// ceiling 9,000) uses up to 9,000 of it, so Alex is always owed the last 1,000. Every neuron Alex uses past 1,000 in a UTC day is counted as paid:
// an upper bound (on a day the question pages use less, Alex's real paid use is lower), so the $5 stop can only come early, never late.
// Limits that keep one abuser from spending the $5 (per visitor, never alarm mail per hit):
//  - 8 questions a minute per IP: a person reads an answer before asking again, so no buyer reaches it; a script does at once.
//  - 300 questions a day per IP: abuse only, logged (ALEX_IP_DAILY_ABUSE). A long real conversation is 10 to 20 questions, so no buyer, and no
//    office sharing one address, reaches it. One IP can therefore use at most 300 answer tries a day: about 15 cents of ordinary questions, about 90 if every one went as badly as it can.
//  - a conversation is at most 3 questions of 500 characters and his own last 2 answers per request, 20,500 bytes into the model (below).
// An answer call is capped at MAX_INPUT_BYTES in (3 bytes a token, a safe overcount for English) and MAX_OUTPUT_TOKENS out: 63 + 6 = 69 neurons worst
// case on the answer model. The backup model is dearer and runs only when the answer model errors, is late or says nothing; what it used is counted at its
// own price. The reading call is capped at READ_INPUT_BYTES in and READ_MAX_TOKENS out: 14 neurons worst case. Reaching a limit never turns into a canned answer.
import {READ_MAX_TOKENS,READ_MODEL} from './concierge-read.mjs';
export const ANSWER_MODEL='@cf/google/gemma-4-26b-a4b-it';
export const BACKUP_MODEL='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
// Neurons per million tokens, [in, out].
export const NEURONS=Object.freeze({[READ_MODEL]:[4119,34868],[ANSWER_MODEL]:[9091,27273],[BACKUP_MODEL]:[26668,204805]});
const neuronsFor=(model,tokensIn,tokensOut)=>{const [i,o]=NEURONS[model];return tokensIn*i/1e6+tokensOut*o/1e6;};
export const ACCOUNT_FREE_NEURONS=10000;
export const SEARCH_LOOP_CEILING_NEURONS=9000;
export const MAX_INPUT_BYTES=20500;
export const MAX_OUTPUT_TOKENS=220;
export const WORST_CALL_NEURONS=Math.ceil(neuronsFor(ANSWER_MODEL,MAX_INPUT_BYTES/3,MAX_OUTPUT_TOKENS));
// The reading call: its own prompt plus one line of at most 500 characters (2,000 bytes at the very worst).
export const READ_INPUT_BYTES=5900;
export const READ_WORST_NEURONS=Math.ceil(neuronsFor(READ_MODEL,READ_INPUT_BYTES/3,READ_MAX_TOKENS));
export const WORST_QUESTION_NEURONS=WORST_CALL_NEURONS+READ_WORST_NEURONS;
// How often the reading may be missing (last two days, at least this many read) before the health check says so.
export const READ_CHECK_MIN=10;
export const READ_MISSING_SHARE=0.3;
export const ALEX_RESERVE_NEURONS=ACCOUNT_FREE_NEURONS-SEARCH_LOOP_CEILING_NEURONS;
export const IP_DAILY_LIMIT=300;
export const IP_BURST_LIMIT=8;
export const MONTHLY_PAID_STOP_DOLLARS=5;
export const DOLLARS_PER_NEURON=0.011/1000;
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
export function neuronsUsed(usage,inBytes,outChars,model=READ_MODEL){
 const pin=Number.isFinite(usage?.prompt_tokens)&&usage.prompt_tokens>=0?usage.prompt_tokens:Math.ceil(inBytes/3);
 const pout=Number.isFinite(usage?.completion_tokens)&&usage.completion_tokens>=0?usage.completion_tokens:Math.ceil(outChars/3);
 return Math.max(1,Math.ceil(neuronsFor(model,pin,pout)));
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
// Count one reading of a visitor's line, and whether it came back usable. Counts only, no text. Never throws: a lost count never costs a visitor an answer.
export async function countReading(env,missed,now=new Date()){
 try{
  const db=env?.CONCIERGE_DB;if(!db?.prepare)return false;
  const day=dayOf(now);await ensure(db);
  for(const k of missed?['read:','miss:']:['read:'])await db.prepare('INSERT INTO concierge_usage(k,n,day) VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=n+1').bind(k+day,day).run();
  return true;
 }catch{return false;}
}
// 'ok', 'often_missing' or 'unknown' (too few lines read in the last two days to say). No counts leave the server: the health route is public.
async function readingState(db,now){
 const since=dayOf(new Date(now.getTime()-86400000));
 const {results}=await db.prepare("SELECT k,n FROM concierge_usage WHERE (k LIKE 'read:%' OR k LIKE 'miss:%') AND day>=?1").bind(since).all();
 const total=p=>results.filter(r=>r.k.startsWith(p)).reduce((n,r)=>n+r.n,0),asked=total('read:');
 return asked<READ_CHECK_MIN?'unknown':total('miss:')/asked>READ_MISSING_SHARE?'often_missing':'ok';
}
// Count one call before the model runs. Never throws: any failure is "unavailable". Reasons: 'spend' (the month's paid use reached the stop),
// 'burst' (this visitor asked more than 8 in a minute: the next minute works) and 'ip' (300 in a day from one address, abuse only), 'unavailable' (a count could not be read or written).
export async function takeCall(env,ip,now=new Date()){
 try{
  const db=env?.CONCIERGE_DB;
  if(!db?.prepare||typeof ip!=='string'||!ip)return {ok:false,reason:'unavailable'};
  const day=dayOf(now);
  await ensure(db);
  const spent=await monthSpend(db,day);
  if(spent>=MONTHLY_PAID_STOP_DOLLARS)return {ok:false,reason:'spend',dollars:spent};
  if(!await take(db,await ipKey(ip,day+'T'+now.toISOString().slice(11,16),'min:'),day,IP_BURST_LIMIT))return {ok:false,reason:'burst'};
  if(!await take(db,await ipKey(ip,day),day,IP_DAILY_LIMIT))return {ok:false,reason:'ip'};
  await db.prepare("DELETE FROM concierge_usage WHERE (day<?1 AND k NOT LIKE 'neu:%' AND k NOT LIKE 'read:%' AND k NOT LIKE 'miss:%') OR day<?2").bind(day,monthStart(day)).run().catch(()=>{});
  return {ok:true};
 }catch{return {ok:false,reason:'unavailable'};}
}

// Is Alex set up to answer? Flags on, the AI binding and the count's database present. Never counts a call or asks a model.
export const alexConfigured=env=>env.SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED==='true'&&env.SPRY_CONCIERGE_BILLING_MODE==='free_only'&&!!env.AI?.run&&!!env.CONCIERGE_DB?.prepare;
// The deploy-time check (GET /api/health/alex): the setup above plus a count database that can be read. It costs no neurons.
export async function alexSetup(env,now=new Date()){
 if(!alexConfigured(env))return {status:503,body:{ok:false,error:'not_configured'}};
 try{const db=env.CONCIERGE_DB;await ensure(db);return {status:200,body:{ok:true,reading:await readingState(db,now)}};}
 catch{return {status:503,body:{ok:false,error:'budget_unreadable'}};}
}
