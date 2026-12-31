import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fakeD1} from './lib/fake-d1.mjs';
import {takeCall,recordSpend,neuronsUsed,paidDollars,IP_DAILY_LIMIT,IP_BURST_LIMIT,MONTHLY_PAID_STOP_DOLLARS,DOLLARS_PER_NEURON,ALEX_RESERVE_NEURONS,ACCOUNT_FREE_NEURONS,SEARCH_LOOP_CEILING_NEURONS,WORST_CALL_NEURONS,MAX_INPUT_BYTES,READ_INPUT_BYTES,READ_WORST_NEURONS,WORST_QUESTION_NEURONS,countReading,alexSetup,NEURONS,ANSWER_MODEL,BACKUP_MODEL,READ_CHECK_MIN,READ_MISSING_SHARE} from '../server/concierge-budget.mjs';
import {alertAlexDown,alertAllowanceUsed,alertAnswerHeld,alertSpendStop,resetAlertMemory,HELD_RUN} from '../server/concierge-alert.mjs';
import {healthRoute} from '../server/health.mjs';
import {onRequest,hasUnknownAmount} from '../functions/api/concierge.js';
import {createAdvisorConversation,alexDownText,alexFailText,alexSlowText,alexHeldText,alexContact} from '../assets/concierge-sales.js';
const day1=new Date('2026-12-22T10:00:00Z'), day2=new Date('2026-12-23T00:00:01Z');
// 1. Her numbers (22 Dec 2026): NO daily cap on total replies ("real buyers should not be capped anymore"), a $5 monthly stop on paid use at the published price, an 8 a minute burst throttle, a 300 a day per-visitor abuse ceiling.
import * as budget from '../server/concierge-budget.mjs';
assert.equal('dailyCap' in budget||'DEFAULT_DAILY_CAP' in budget||'MAX_DAILY_CAP' in budget,false,'no daily total cap exists in the code');assert.equal(MAX_INPUT_BYTES,20500);assert.equal(WORST_CALL_NEURONS,69);
// A question is now two calls: the reading (server/concierge-read.mjs) and the answer. The arithmetic is for the two models named in server/concierge-budget.mjs, each at its own published price.
assert.equal(READ_INPUT_BYTES,6100);assert.equal(READ_WORST_NEURONS,14);assert.equal(WORST_QUESTION_NEURONS,83);
assert.deepEqual({...NEURONS},{'@cf/meta/llama-3.1-8b-instruct-fp8-fast':[4119,34868],'@cf/google/gemma-4-26b-a4b-it':[9091,27273],'@cf/meta/llama-3.3-70b-instruct-fp8-fast':[26668,204805]},'the published prices, read 30 Dec 2026');
assert.ok(5/DOLLARS_PER_NEURON/WORST_QUESTION_NEURONS>5000,'$5 still answers over 5,000 questions a month at the very worst');
assert.equal(MONTHLY_PAID_STOP_DOLLARS,5);assert.equal(DOLLARS_PER_NEURON,0.011/1000,'$0.011 per 1,000 neurons (developers.cloudflare.com/workers-ai/platform/pricing)');
assert.equal(IP_BURST_LIMIT,8);assert.equal(IP_DAILY_LIMIT,300);assert.ok(IP_DAILY_LIMIT*WORST_QUESTION_NEURONS*DOLLARS_PER_NEURON<0.3,'one abuser at the ceiling costs under 30 cents a day');
assert.equal(ALEX_RESERVE_NEURONS,ACCOUNT_FREE_NEURONS-SEARCH_LOOP_CEILING_NEURONS);assert.equal(ALEX_RESERVE_NEURONS,1000);

// 2. No daily total: 600 replies from 600 visitors in one day all answer while the month is under $5 (her words: real buyers are never capped).
{const env={CONCIERGE_DB:fakeD1()};let ok=0;const bad=[];
 for(let i=0;i<600;i++){const r=await takeCall(env,'198.51.100.'+i+'/'+(i%7),day1);r.ok?ok++:bad.push(r.reason);}
 assert.equal(ok,600,'every one of 600 callers answers: '+bad.slice(0,3));
 // 3. A new UTC day starts fresh, and old rows are removed.
 assert.equal((await takeCall(env,'198.51.100.1',day2)).ok,true);
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE day<'2026-12-23' AND k NOT LIKE 'neu:%'").get().c,0);}
// 4. One visitor's 100th question of the day answers; the 300 a day ceiling is abuse only; the raw IP is never stored.
{const env={CONCIERGE_DB:fakeD1()};const reasons=[];for(let i=0;i<IP_DAILY_LIMIT+3;i++)reasons.push((await takeCall(env,'203.0.113.9',new Date(Date.UTC(2026,11,22,0,0)+Math.floor(i/IP_BURST_LIMIT)*60000))).reason??'ok');
 assert.equal(reasons[99],'ok',"a visitor's 100th question that day answers");
 assert.equal(reasons.filter(x=>x==='ok').length,IP_DAILY_LIMIT);assert.ok(reasons.slice(IP_DAILY_LIMIT).every(x=>x==='ip'));
 assert.equal((await takeCall(env,'203.0.113.10',new Date(day1.getTime()+70*60000))).ok,true);
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE k LIKE '%203.0.113%'").get().c,0);}
// 4b. Burst: 8 a minute per IP, so the 9th in one minute is slowed (counted nothing), and the next minute answers; another IP is fine.
{const env={CONCIERGE_DB:fakeD1()};const r=[];for(let i=0;i<IP_BURST_LIMIT+1;i++)r.push((await takeCall(env,'203.0.113.20',day1)).reason??'ok');
 assert.equal(r.filter(x=>x==='ok').length,IP_BURST_LIMIT);assert.equal(r[IP_BURST_LIMIT],'burst','the 9th in one minute is slowed');
 assert.equal((await takeCall(env,'203.0.113.21',day1)).ok,true);assert.equal((await takeCall(env,'203.0.113.20',new Date(day1.getTime()+60000))).ok,true,'the next minute answers');
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT n FROM concierge_usage WHERE k LIKE 'ip:%' ORDER BY n DESC LIMIT 1").get().n,IP_BURST_LIMIT+1,'a slowed call counts nothing toward the day');}
// 4c. The $5 monthly stop on PAID use: each UTC day's neurons past the 1,000 the free allowance leaves Alex, times $0.011 per 1,000.
assert.equal(paidDollars([{n:1000},{n:500}]),0,'inside the free 1,000 a day costs nothing');
assert.ok(Math.abs(paidDollars([{n:11000}])-0.11)<1e-9,'10,000 paid neurons = $0.11');
assert.throws(()=>paidDollars([{n:-1}]));assert.throws(()=>paidDollars([{n:'x'}]));
assert.equal(neuronsUsed({prompt_tokens:1500,completion_tokens:150},9999,9999),Math.ceil(1500*4119/1e6+150*34868/1e6));assert.equal(neuronsUsed(undefined,4500,600),Math.ceil(1500*4119/1e6+200*34868/1e6));assert.equal(neuronsUsed({prompt_tokens:0,completion_tokens:0},0,0),1);
assert.equal(neuronsUsed({prompt_tokens:4500,completion_tokens:100},0,0,ANSWER_MODEL),Math.ceil(4500*9091/1e6+100*27273/1e6),'each call is counted at its own model\'s price');assert.equal(neuronsUsed({prompt_tokens:4500,completion_tokens:100},0,0,BACKUP_MODEL),Math.ceil(4500*26668/1e6+100*204805/1e6));
{const env={CONCIERGE_DB:fakeD1()};
 assert.equal(await recordSpend(env,454000,day1),true);
 assert.equal((await takeCall(env,'198.51.100.5',day1)).ok,true,'just under $5 still answers');
 await recordSpend(env,2000,day1);
 const stop=await takeCall(env,'198.51.100.6',day1);assert.equal(stop.ok,false);assert.equal(stop.reason,'spend');assert.ok(stop.dollars>=5);
 assert.equal((await takeCall(env,'198.51.100.6',new Date('2026-12-30T10:00:00Z'))).reason,'spend','the whole calendar month stays stopped');
 assert.equal((await takeCall(env,'198.51.100.6',new Date('2027-01-01T00:00:01Z'))).ok,true,'the 1st starts a new month');
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE k='neu:2026-12-22'").get().c,0,'the old month rows are cleaned after the month ends');}
{const env={CONCIERGE_DB:fakeD1()};await recordSpend(env,300000,new Date('2026-12-02T10:00:00Z'));await recordSpend(env,300000,new Date('2026-12-20T10:00:00Z'));
 assert.equal((await takeCall(env,'198.51.100.7',day1)).reason,'spend','two days of paid use add up across the month');
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE k LIKE 'neu:%'").get().c,2,'spend rows survive the daily cleanup within the month');}
{const env={CONCIERGE_DB:fakeD1()};env.CONCIERGE_DB.raw.exec('CREATE TABLE concierge_usage(k TEXT PRIMARY KEY,n INTEGER NOT NULL,day TEXT NOT NULL)');env.CONCIERGE_DB.raw.prepare("INSERT INTO concierge_usage(k,n,day) VALUES('neu:2026-12-21',-5,'2026-12-21')").run();
 assert.equal((await takeCall(env,'198.51.100.8',day1)).reason,'unavailable','an unreadable spend count is unknown, never allowed');}
assert.equal(await recordSpend({},5),false);assert.equal(await recordSpend({CONCIERGE_DB:fakeD1({failWith:'down'})},5),false);
// 5. Outage: no database or a database that errors: every one is refused as unavailable.
for(const env of [{},{CONCIERGE_DB:fakeD1({failWith:'D1 down'})}]){
 assert.deepEqual(await takeCall(env,'192.0.2.1',day1),{ok:false,reason:'unavailable'})}
assert.deepEqual(await takeCall({CONCIERGE_DB:fakeD1()},'',day1),{ok:false,reason:'unavailable'});


// 6. The real route: no fallback of any kind. Every failure is a real status with a named error, and tells the developer.
const base='https://example.com/api/concierge';
let calls=0,mode='ok',lastIn=null;const AI={run:async(_m,o)=>{if(o.response_format){if(mode==='quota')throw new Error('4006: you have used up your daily free allocation of 10,000 neurons');return {response:null,usage:{prompt_tokens:0,completion_tokens:0}};}calls++;lastIn=o;if(mode==='throw')throw new Error('model down');if(mode==='quota')throw new Error('4006: you have used up your daily free allocation of 10,000 neurons, please upgrade to Cloudflare\'s Workers Paid plan.');if(mode==='rate')throw new Error('3040: capacity temporarily exceeded, 429');if(mode==='empty')return {response:'  '};if(mode==='money')return {response:'It costs $99 a month.'};if(mode==='price')return {response:'The SPRY AI Blueprint is $1,500 and covers your first plan.'};return {response:'Start with document classification and human review.'};}};
const sent=[];const realFetch=globalThis.fetch;globalThis.fetch=async(u,o)=>{sent.push({u:String(u),body:JSON.parse(o.body)});return new Response('{"id":"m1"}',{status:200});};
const on=()=>({SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',AI,CONCIERGE_DB:fakeD1(),SPRY_URGENT_ALERT_TO:'dev1@example.test, dev2@example.test',SPRY_RESEND_KEY:'k',SPRY_EMAIL_FROM:'a@example.test'});
const pending=[];
const ask=(env,q=['accounting firm'],ip='192.0.2.7')=>onRequest({request:new Request(base,{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':ip},body:JSON.stringify({consent:true,questions:q})}),env,waitUntil:p=>pending.push(p)});
const settle=async()=>{await Promise.all(pending.splice(0));};
const body=async r=>r.json();
assert.equal((await onRequest({request:new Request(base+'?status'),env:{}})).status,405,'no status route to hide Alex behind');
{resetAlertMemory();const r=await ask({});assert.equal(r.status,503);assert.deepEqual(await body(r),{ok:false,error:'not_configured'});await settle();
 assert.equal(sent.length,0,'no mail key: nothing sent, still a real error');}
{resetAlertMemory();sent.length=0;const env=on();assert.equal((await ask(env)).status,200);assert.equal(calls,1);assert.equal(sent.length,0,'a good answer alerts nobody');
 // No daily total on the real route: 40 different visitors in a row all get an answer, and nobody is mailed.
 for(let i=0;i<40;i++)assert.equal((await ask(env,['accounting firm'],'192.0.2.'+(10+i))).status,200,'visitor '+i);
 assert.equal(calls,41);await settle();assert.equal(sent.length,0,'no total cap, so no cap mail');}
for(const [m,status,error,subject] of [['throw',502,'model_failed',/ALEX IS DOWN \(model_failed\)/],['empty',502,'model_failed',/ALEX IS DOWN/],['money',502,'answer_rejected',/^Alex: one answer was refused \(he is still answering\)$/]]){
 resetAlertMemory();sent.length=0;mode=m;const env=on();const r=await ask(env);assert.equal(r.status,status,m);assert.deepEqual(await body(r),{ok:false,error},m);await settle();assert.equal(sent.length,1,m+' alerts');assert.match(sent[0].body.subject,subject,m);}
// A refused answer is not an outage (30 Dec 2026: one mailed "ALEX IS DOWN" while he was answering everyone): one calm mail a day that names the rule and
// none of the visitor's words, and a run of them in one hour gets its own.
{resetAlertMemory();const out=[],send=async(u,o)=>{out.push(JSON.parse(o.body));return new Response('{}');},env=on(),at=m=>({now:new Date(Date.UTC(2026,11,30,10,m)),send});
 assert.equal(await alertAnswerHeld(env,'it quoted an amount that is not a published price',at(0)),'sent');assert.match(out[0].text,/Alex is working/);assert.match(out[0].text,/not a published price/);assert.doesNotMatch(out[0].subject,/DOWN/);
 for(let i=1;i<HELD_RUN-1;i++)assert.equal(await alertAnswerHeld(env,'x',at(i)),'skipped','once a day');
 assert.equal(await alertAnswerHeld(env,'x',at(30)),'sent','a run of them in one hour');assert.match(out[1].subject,/answers refused in one hour/);assert.doesNotMatch(out[1].subject,/DOWN/);assert.equal(out.length,2);
 assert.equal(await alertAlexDown(env,'model_failed',at(40)),'sent','and a real outage in the same hour still mails');
 assert.equal(await alertAnswerHeld(env,'x',{now:new Date(Date.UTC(2026,11,30,12,0)),send}),'skipped','a new hour starts the count again');}
// The answer model being out does not silence Alex: the backup answers, and what it used is counted at its own price.
{resetAlertMemory();sent.length=0;for(const first of [()=>{throw new Error('5007: no such model');},()=>({choices:[{message:{content:''}}]})]){
 const used=[],env=on();env.AI={run:async(m,o)=>{if(o.response_format)return {response:null,usage:{prompt_tokens:0,completion_tokens:0}};used.push([m,o]);return m===ANSWER_MODEL?first():{response:'Start with one small job.',usage:{prompt_tokens:4000,completion_tokens:20}};}};
 const r=await ask(env);assert.equal(r.status,200);assert.equal((await body(r)).answer,'Start with one small job.');assert.deepEqual(used.map(u=>u[0]),[ANSWER_MODEL,BACKUP_MODEL]);assert.equal(used[1][1].max_tokens,220);
 assert.ok(env.CONCIERGE_DB.raw.prepare("SELECT sum(n) s FROM concierge_usage WHERE k LIKE 'neu:%'").get().s>=Math.ceil(4000*26668/1e6+20*204805/1e6));}
 await settle();assert.equal(sent.length,0,'nobody is mailed when the backup answered');}
// The reply is read in the shape the answer model returns.
{const env=on();env.AI={run:async(m,o)=>o.response_format?{response:null}:{choices:[{message:{role:'assistant',content:' Start with one small job. '}}],usage:{prompt_tokens:4500,completion_tokens:9}}};assert.equal((await body(await ask(env))).answer,'Start with one small job.');}
{resetAlertMemory();sent.length=0;mode='price';const env=on();const r=await ask(env,['So what do I get for $1,500?']);
 assert.equal(r.status,200);assert.match((await body(r)).answer,/\$1,500/);mode='ok';}
// 6a. No daily total, the $5 stop and the per-visitor throttle on the REAL route (her ruling 22 Dec 2026).
{resetAlertMemory();sent.length=0;mode='ok';const env=on();const c0=calls;
 // every model call is added to today's neurons (the $5 stop reads them)
 assert.equal((await ask(env)).status,200);const neu=()=>env.CONCIERGE_DB.raw.prepare("SELECT coalesce(sum(n),0) s FROM concierge_usage WHERE k LIKE 'neu:%'").get().s;
 assert.ok(neu()>=1,'a paid call is counted in neurons');const n1=neu();assert.equal((await ask(env)).status,200);assert.ok(neu()>n1);assert.equal(sent.length,0);
 // a model that reports its own tokens is counted by them
 const u0=neu();const real=AI.run;AI.run=async(m,o)=>o.response_format?real(m,o):{...await real(m,o),usage:{prompt_tokens:2000,completion_tokens:200}};await ask(env);AI.run=real;assert.equal(neu()-u0,Math.ceil(2000*9091/1e6+200*27273/1e6)+1,'the reading call and the answer call are both counted');
 assert.equal(calls-c0,3);}
{resetAlertMemory();sent.length=0;mode='ok';const env=on();const c0=calls;
 await recordSpend(env,1000+Math.ceil(5/DOLLARS_PER_NEURON));
 const r=await ask(env);assert.equal(r.status,429);const j=await body(r);assert.deepEqual(j,{ok:false,error:'spend_stop'});assert.equal('answer' in j||'fallback' in j,false);assert.equal(calls,c0,'the stopped Alex makes no model call');await settle();
 assert.equal(sent.length,1);assert.deepEqual(sent[0].body.to,['dev1@example.test','dev2@example.test']);assert.match(sent[0].body.subject,/\$5\.\d\d/,'the amount is in the subject');assert.match(sent[0].body.text,/1st of next month/);
 await ask(env);await ask(env);await settle();assert.equal(sent.length,1,'one email a day while the stop holds');}
{resetAlertMemory();sent.length=0;mode='ok';const env=on();const c0=calls;const out=[];
 for(let i=0;i<IP_BURST_LIMIT+3;i++)out.push((await ask(env)).status);await settle();
 assert.deepEqual(out,[...Array(IP_BURST_LIMIT).fill(200),429,429,429]);assert.equal(calls-c0,IP_BURST_LIMIT,'a throttled visitor makes no model call');
 const r=await ask(env);assert.deepEqual(await body(r),{ok:false,error:'too_many_questions'});assert.equal(sent.length,0,'a throttled abuser sends no alarm mail');}
{resetAlertMemory();sent.length=0;mode='ok';const env=on();const real=env.CONCIERGE_DB;
 env.CONCIERGE_DB={prepare:sql=>/VALUES\(\?1,\?2,\?3\)/.test(sql)?{bind:()=>({run:async()=>{throw new Error('write failed');}})}:real.prepare(sql),raw:real.raw};
 const r=await ask(env);assert.equal(r.status,200,'the buyer still gets the answer already paid for');await settle();assert.equal(sent.length,1);assert.match(sent[0].body.subject,/spend_unreadable/);}
// 6a2. The stop mail is once a UTC DAY (not an hour), a new day mails again, and its subject carries the amount.
{resetAlertMemory();const out=[];const send=async(u,o)=>{out.push(JSON.parse(o.body));return new Response('{}',{status:200});};const env=on();
 assert.equal(await alertSpendStop(env,5.004,5,{now:new Date('2026-12-22T10:00:00Z'),send}),'sent');
 assert.equal(await alertSpendStop(env,5.004,5,{now:new Date('2026-12-22T11:30:00Z'),send}),'skipped','a second hour of the same day sends nothing');
 assert.equal(await alertSpendStop(env,5.01,5,{now:new Date('2026-12-23T10:00:00Z'),send}),'sent','the next day mails again');
 assert.equal(out.length,2);assert.match(out[0].subject,/\$5\.00 this month/);}
// 6b. The input limit (6,000 bytes) is what the cap is sized for: a real prompt fits it, a too-long visitor question is a plain 400 that is never counted, sent to the model or mailed.
{mode='ok';resetAlertMemory();sent.length=0;const env=on();
 const sizeOf=o=>o.messages.reduce((n,m)=>n+new TextEncoder().encode(m.content).length,0)+1;
 assert.equal((await ask(env,['So what do I get for $1,500?'])).status,200);assert.ok(sizeOf(lastIn)<=MAX_INPUT_BYTES,'a real prompt fits: '+sizeOf(lastIn));
 const used=()=>env.CONCIERGE_DB.raw.prepare("SELECT coalesce(sum(n),0) s FROM concierge_usage WHERE k LIKE 'ip:%'").get().s;
 const words='price cost Blueprint partnership transformation refund delivery contents timeline team staff workflow intake billing accounting law firm construction clinic school nonprofit automation tools Zapier ChatGPT Claude Copilot audit report'.split(' ');
 const long=o=>{let s='',i=o;while(s.length<490){s+=words[i%words.length]+' ';i+=7;}return s.trim();};
 const cjk=await ask(env,['\u4e00'.repeat(500)]);assert.equal(cjk.status,200,'the longest question in another script now fits');assert.ok(sizeOf(lastIn)<=MAX_INPUT_BYTES);
 const c1=calls,u1=used();
 const big=await ask(env,['x'.repeat(501)]);assert.equal(big.status,400,'a question over 500 characters is the visitor\'s fault');assert.deepEqual(await body(big),{ok:false,error:'bad_request'});
 await settle();assert.equal(calls,c1,'no model call');assert.equal(used(),u1,'not counted against the day');assert.equal(sent.length,0,'no mail to the developer');
 // Three long questions are what the page sends after a long chat: still answered, all of them kept, inside the limit.
 const [one,two,three]=[long(1),long(4),long(6)];assert.equal((await ask(env,[one,two,three])).status,200,'a long chat still gets an answer');
 assert.ok(sizeOf(lastIn)<=MAX_INPUT_BYTES,'and still fits: '+sizeOf(lastIn));assert.ok(lastIn.messages.at(-1).content.endsWith(three),'the latest question is whole');
 // When they cannot all fit (another script, three times over), the oldest gives way and the latest is whole.
 const [far,mid,near]=['\u4e00','\u4e01','\u4e02'].map(x=>x.repeat(500));assert.equal((await ask(env,[far,mid,near],'192.0.2.8')).status,200);
 const text=lastIn.messages.slice(1).map(m=>m.content).join('\n');assert.ok(sizeOf(lastIn)<=MAX_INPUT_BYTES,String(sizeOf(lastIn)));assert.ok(text.endsWith(near));assert.ok(!text.includes(far),'the oldest gave way');}
// 6c. The deploy-time setup read (GET /api/health/alex): configured and readable is 200; anything else is a real 503. It never asks the model and never counts a call.
{mode='ok';const env=on();const c0=calls;const get=(e,method='GET')=>healthRoute(new Request('https://example.com/api/health/alex',{method}),e,'alex');
 const good=await get(env);assert.equal(good.status,200);assert.deepEqual(await good.json(),{ok:true,reading:'unknown'});assert.equal(calls,c0,'the setup read asks no model');
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE k LIKE 'min:%' OR k LIKE 'ip:%'").get().c,0,'and counts no call');
 for(const [name,e,error] of [['no binding',{},'not_configured'],['flag off',{...on(),SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'false'},'not_configured'],['no AI',{...on(),AI:undefined},'not_configured'],['db down',{...on(),CONCIERGE_DB:fakeD1({failWith:'D1 down'})},'budget_unreadable']]){
  const r=await get(e);assert.equal(r.status,503,name);assert.deepEqual(await r.json(),{ok:false,error},name);}
 assert.equal((await get(env,'POST')).status,405);assert.equal(calls,c0,'still no model call');}
assert.equal(hasUnknownAmount('The Blueprint is $1,500; Partnership is from $25,000.'),false);assert.equal(hasUnknownAmount('It is $99.'),true);assert.equal(hasUnknownAmount('about €5'),true);
{mode='ok';resetAlertMemory();sent.length=0;const env={...on(),CONCIERGE_DB:fakeD1({failWith:'down'})};const r=await ask(env);assert.equal(r.status,503);assert.deepEqual(await body(r),{ok:false,error:'budget_unreadable'});await settle();assert.equal(sent.length,1);
 const c=calls;const e2=on();e2.CONCIERGE_DB=undefined;assert.equal((await ask(e2)).status,503);assert.equal(calls,c,'no model call without a count');}
{resetAlertMemory();sent.length=0;const env=on();const bad=await onRequest({request:new Request(base,{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.7'},body:'{nope'}),env,waitUntil:p=>pending.push(p)});
 assert.equal(bad.status,400);await settle();assert.equal(sent.length,0,'a junk request from a visitor never mails the developer');
 // the 300 a day ceiling on the real route: logged as abuse, a plain 429, no mail, no model call
 // The 300 calls fill ~38 one-minute burst buckets from `start`. The real route runs at the real time, so the fill must not cover the current minute: before noon UTC it starts at 12:00, after noon at 00:00 (the old fixed 00:00 start made this test fail every day from 00:00 to 00:38 UTC).
 {const t=new Date();const start=Date.UTC(t.getUTCFullYear(),t.getUTCMonth(),t.getUTCDate(),t.getUTCHours()<12?12:0,0);
  for(let i=0;i<IP_DAILY_LIMIT;i++)assert.equal((await takeCall(env,'192.0.2.7',new Date(start+Math.floor(i/IP_BURST_LIMIT)*60000))).ok,true);
  const warns=[];const w=console.warn;console.warn=m=>warns.push(String(m));const c=calls;
  try{const lim=await ask(env);assert.equal(lim.status,429);assert.deepEqual(await body(lim),{ok:false,error:'too_many_questions'});}finally{console.warn=w;}
  await settle();assert.equal(calls,c,'no model call');assert.deepEqual(warns,['ALEX_IP_DAILY_ABUSE']);assert.equal(sent.length,0);}}
// 7. The alert: once an hour even without a database; a mail that fails is not hidden (failed), and a new hour mails again.
{resetAlertMemory();sent.length=0;const env=on();env.CONCIERGE_DB=undefined;
 assert.equal(await alertAlexDown(env,'x',{now:new Date('2026-12-22T10:05:00Z')}),'sent');assert.equal(await alertAlexDown(env,'x',{now:new Date('2026-12-22T10:50:00Z')}),'skipped');
 assert.equal(await alertAlexDown(env,'x',{now:new Date('2026-12-22T11:00:00Z')}),'sent');
 resetAlertMemory();assert.equal(await alertAlexDown({...env,SPRY_RESEND_KEY:''},'x',{now:day1}),'failed');
 assert.equal(await alertAlexDown(env,'x',{now:day1,send:async()=>new Response('no',{status:500})}),'failed');}
// 7b. The account's free allowance used up (Workers AI 4006 / 429): its own error, ONE calm mail a UTC day (never the hourly ALEX IS DOWN), a new day mails again, a plain 429 rate limit is still a fault.
{resetAlertMemory();sent.length=0;mode='quota';const env=on();const r=await ask(env);assert.equal(r.status,429);assert.deepEqual(await body(r),{ok:false,error:'ai_allowance_used'});await settle();
 assert.equal(sent.length,1);assert.match(sent[0].body.subject,/free AI allowance used up until 00:00 UTC/);assert.doesNotMatch(sent[0].body.subject,/ALEX IS DOWN/);
 for(let i=0;i<3;i++){await ask(env);await settle();}assert.equal(sent.length,1,'once a day, not hourly');
 {resetAlertMemory();const e3=on(),ok=async()=>new Response('{}');
  assert.equal(await alertAllowanceUsed(e3,{now:new Date('2026-12-22T01:00:00Z'),send:ok}),'sent');assert.equal(await alertAllowanceUsed(e3,{now:new Date('2026-12-22T23:50:00Z'),send:ok}),'skipped','same UTC day');
  resetAlertMemory();assert.equal(await alertAllowanceUsed(e3,{now:new Date('2026-12-22T23:55:00Z'),send:ok}),'skipped','another instance sees the day in D1');
  assert.equal(await alertAllowanceUsed(e3,{now:new Date('2026-12-23T00:05:00Z'),send:ok}),'sent','next UTC day');}
 resetAlertMemory();sent.length=0;mode='rate';const e2=on();const r2=await ask(e2);assert.equal(r2.status,502);assert.deepEqual(await body(r2),{ok:false,error:'model_failed'});await settle();assert.match(sent[0].body.subject,/ALEX IS DOWN/,'a plain rate limit is a fault, not the allowance');mode='ok';}
globalThis.fetch=realFetch;
// 8. The page: a failed answer says plainly Alex is not answering, with the email, and never pretends to answer.
{const conv=(res)=>createAdvisorConversation(undefined,async()=>res()).start('accounting firm');
 const mk=(status,json)=>()=>new Response(JSON.stringify(json),{status});
 const sent=await conv(mk(200,{ok:true,answer:'Start with intake.'})).remote(true);assert.deepEqual([sent.ok,sent.answer,sent.offer],[true,'Start with intake.',null]);
 for(const [s,j,e] of [[503,{ok:false,error:'not_configured'},'not_configured'],[502,{ok:false,error:'model_failed'},'model_failed'],[200,{ok:true,answer:'  '},'http_200'],[500,null,'http_500']]){
  const r=await conv(mk(s,j)).remote(true);assert.equal(r.ok,false);assert.equal(r.error,e);assert.equal('answer' in r,false);}
 assert.equal((await createAdvisorConversation(undefined,async()=>{throw new Error('net');}).start('accounting firm').remote(true)).error,'network');
 assert.match(alexDownText,/isn't answering right now/);assert.equal(alexFailText({ok:false,error:'too_many_questions'}),alexSlowText);assert.match(alexSlowText,/give me a moment/i);assert.doesNotMatch(alexSlowText,/email|isn't answering/i,'a burst is not an outage');assert.equal(alexFailText({ok:false,error:'answer_rejected'}),alexHeldText);assert.doesNotMatch(alexHeldText,/isn't answering/,'one refused answer is not an outage');assert.ok(alexHeldText.includes(alexContact));for(const e of ['spend_stop','model_failed','network','http_503'])assert.equal(alexFailText({ok:false,error:e}),alexDownText,e);assert.ok(alexDownText.includes(alexContact));
 const turn=conv(mk(200,{ok:true,answer:'x'}));assert.equal('text' in turn,false,'no canned answer text on a typed question');
 for(const file of ['assets/alex-widget.js','assets/presales-concierge.js']){const js=readFileSync(new URL('../'+file,import.meta.url),'utf8');
  assert.match(js,/alexFailText/,file);assert.doesNotMatch(js,/alex-status|alexAiOn|setAiMode/,file);
  assert.doesNotMatch(js,/AI response unavailable|Get guidance/,file);assert.match(js,/r\.ok/,file);
  if(file.includes('widget'))assert.match(js,/r\.ok\)\{\w+\.textContent=r\.answer;linkAlexPaths\(\w+\);\}else if\(r\.error!=='stale'\)\{\w+\.textContent=alexFailText\(r\)/,file+': a failed turn shows the plain text and nothing else');
  else assert.match(js,/answer\.textContent=r\.ok\?r\.answer:alexFailText\(r\);\}catch\{answer\.textContent=alexDownText;\}/,file+': in the page box every failed, stale or thrown turn replaces "Alex is thinking" with the plain text');}
 const route=readFileSync(new URL('../functions/api/concierge.js',import.meta.url),'utf8');assert.doesNotMatch(route,/fallback:|onRequestGet|callsLeft/);}
// 7. A reading that came back unusable is counted where the deploy check can see it: GET /api/health/alex says 'ok', 'often_missing' or 'unknown', never a count.
assert.equal(READ_CHECK_MIN,10);assert.equal(READ_MISSING_SHARE,0.3);
{const at=new Date('2026-12-22T10:00:00Z');
 const state=async(read,missed,now=at)=>{const env={SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',AI:{run:async()=>{throw new Error('no model call');}},CONCIERGE_DB:fakeD1()};
  for(let i=0;i<read;i++)assert.equal(await countReading(env,i<missed,at),true);const r=await alexSetup(env,now);assert.equal(r.status,200);assert.deepEqual(Object.keys(r.body).sort(),['ok','reading'],'no counts on the public route');return r.body.reading;};
 assert.equal(await state(0,0),'unknown');assert.equal(await state(9,9),'unknown','too few lines to say');
 assert.equal(await state(10,0),'ok');assert.equal(await state(10,3),'ok','three in ten is the margin');assert.equal(await state(10,4),'often_missing');assert.equal(await state(10,10),'often_missing');
 assert.equal(await state(10,10,new Date('2026-12-23T10:00:00Z')),'often_missing','yesterday still counts');assert.equal(await state(10,10,new Date('2026-12-25T10:00:00Z')),'unknown','older lines do not');
 assert.equal(await countReading({},true),false);assert.equal(await countReading({CONCIERGE_DB:fakeD1({failWith:'down'})},true),false,'a count that cannot be written never throws');
 // The daily cleanup in takeCall keeps this month's reading counts.
 const env={CONCIERGE_DB:fakeD1()};await countReading(env,true,at);await takeCall(env,'198.51.100.9',new Date('2026-12-23T10:00:00Z'));
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE k LIKE 'read:%' OR k LIKE 'miss:%'").get().c,2);}

console.log('concierge budget, alert and no-fallback checks passed');
