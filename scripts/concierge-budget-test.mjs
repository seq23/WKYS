import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fakeD1} from './lib/fake-d1.mjs';
import {takeCall,dailyCap,DEFAULT_DAILY_CAP,MAX_DAILY_CAP,IP_DAILY_LIMIT,ALEX_RESERVE_NEURONS,ACCOUNT_FREE_NEURONS,SEARCH_LOOP_CEILING_NEURONS,WORST_CALL_NEURONS,MAX_INPUT_BYTES} from '../server/concierge-budget.mjs';
import {alertAlexDown,alertAllowanceUsed,resetAlertMemory} from '../server/concierge-alert.mjs';
import {healthRoute} from '../server/health.mjs';
import {onRequest,hasUnknownAmount} from '../functions/api/concierge.js';
import {createAdvisorConversation,alexDownText,alexContact} from '../assets/concierge-sales.js';
const day1=new Date('2026-12-22T10:00:00Z'), day2=new Date('2026-12-23T00:00:01Z');
// 1. Cap: default 60 (Alex's reserve), clamped to 60, junk falls back to the default, 0 is off.
assert.equal(dailyCap({}),DEFAULT_DAILY_CAP);assert.equal(DEFAULT_DAILY_CAP,60);assert.equal(MAX_DAILY_CAP,60);assert.equal(MAX_INPUT_BYTES,6000);assert.equal(WORST_CALL_NEURONS,16);
// the cap is sized to the reserve search-loop leaves (account allowance minus its ceiling), at the worst call cost: it can never promise more than the reserve
assert.equal(ALEX_RESERVE_NEURONS,ACCOUNT_FREE_NEURONS-SEARCH_LOOP_CEILING_NEURONS);assert.ok(MAX_DAILY_CAP*WORST_CALL_NEURONS<=ALEX_RESERVE_NEURONS,'cap x worst call fits the reserve');assert.ok(MAX_DAILY_CAP>=Math.floor(ALEX_RESERVE_NEURONS/WORST_CALL_NEURONS)-2,'and it is not left far smaller than the reserve allows');
assert.equal(dailyCap({SPRY_CONCIERGE_DAILY_CAP:'30'}),30);
assert.equal(dailyCap({SPRY_CONCIERGE_DAILY_CAP:'999999'}),MAX_DAILY_CAP);
for(const junk of ['abc','-5','1.5','NaN',' '])assert.equal(dailyCap({SPRY_CONCIERGE_DAILY_CAP:junk}),DEFAULT_DAILY_CAP,junk);
assert.equal(dailyCap({SPRY_CONCIERGE_DAILY_CAP:'0'}),0);

// 2. The daily cap holds exactly, across many callers, and refuses (never allows) past it.
{const env={CONCIERGE_DB:fakeD1(),SPRY_CONCIERGE_DAILY_CAP:'20'};let ok=0,refused=[];
 for(let i=0;i<30;i++){const r=await takeCall(env,'198.51.100.'+i,day1);r.ok?ok++:refused.push(r.reason);}
 assert.equal(ok,20);assert.equal(refused.length,10);assert.ok(refused.every(x=>x==='cap'));
 // 3. A new UTC day starts fresh, and old rows are removed.
 assert.equal((await takeCall(env,'198.51.100.1',day2)).ok,true);
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE day<'2026-12-23'").get().c,0);}
// 4. One IP cannot spend the whole day, and the raw IP is never stored.
{const env={CONCIERGE_DB:fakeD1()};const reasons=[];for(let i=0;i<IP_DAILY_LIMIT+3;i++)reasons.push((await takeCall(env,'203.0.113.9',day1)).reason??'ok');
 assert.equal(reasons.filter(x=>x==='ok').length,IP_DAILY_LIMIT);assert.ok(reasons.slice(IP_DAILY_LIMIT).every(x=>x==='ip'));
 assert.equal((await takeCall(env,'203.0.113.10',day1)).ok,true);
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE k LIKE '%203.0.113%'").get().c,0);}
// 5. Outage: no database, a database that errors, no IP, cap 0: every one is refused as unavailable.
for(const env of [{},{CONCIERGE_DB:fakeD1({failWith:'D1 down'})},{CONCIERGE_DB:fakeD1(),SPRY_CONCIERGE_DAILY_CAP:'0'}]){
 assert.deepEqual(await takeCall(env,'192.0.2.1',day1),{ok:false,reason:'unavailable'})}
assert.deepEqual(await takeCall({CONCIERGE_DB:fakeD1()},'',day1),{ok:false,reason:'unavailable'});


// 6. The real route: no fallback of any kind. Every failure is a real status with a named error, and tells the developer.
const base='https://example.com/api/concierge';
let calls=0,mode='ok',lastIn=null;const AI={run:async(_m,o)=>{calls++;lastIn=o;if(mode==='throw')throw new Error('model down');if(mode==='quota')throw new Error('4006: you have used up your daily free allocation of 10,000 neurons, please upgrade to Cloudflare\'s Workers Paid plan.');if(mode==='rate')throw new Error('3040: capacity temporarily exceeded, 429');if(mode==='empty')return {response:'  '};if(mode==='money')return {response:'It costs $99 a month.'};if(mode==='price')return {response:'The SPRY AI Blueprint is $1,500 and covers your first plan.'};return {response:'Start with document classification and human review.'};}};
const sent=[];const realFetch=globalThis.fetch;globalThis.fetch=async(u,o)=>{sent.push({u:String(u),body:JSON.parse(o.body)});return new Response('{"id":"m1"}',{status:200});};
const on=()=>({SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',AI,CONCIERGE_DB:fakeD1(),SPRY_CONCIERGE_DAILY_CAP:'2',SPRY_URGENT_ALERT_TO:'dev1@example.test, dev2@example.test',SPRY_RESEND_KEY:'k',SPRY_EMAIL_FROM:'a@example.test'});
const pending=[];
const ask=(env,q=['accounting firm'])=>onRequest({request:new Request(base,{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.7'},body:JSON.stringify({consent:true,questions:q})}),env,waitUntil:p=>pending.push(p)});
const settle=async()=>{await Promise.all(pending.splice(0));};
const body=async r=>r.json();
assert.equal((await onRequest({request:new Request(base+'?status'),env:{}})).status,405,'no status route to hide Alex behind');
{resetAlertMemory();const r=await ask({});assert.equal(r.status,503);assert.deepEqual(await body(r),{ok:false,error:'not_configured'});await settle();
 assert.equal(sent.length,0,'no mail key: nothing sent, still a real error');}
{resetAlertMemory();sent.length=0;const env=on();assert.equal((await ask(env)).status,200);assert.equal(calls,1);assert.equal(sent.length,0,'a good answer alerts nobody');
 assert.equal((await ask(env)).status,200);
 const third=await ask(env);assert.equal(third.status,429);const j=await body(third);assert.deepEqual(j,{ok:false,error:'daily_cap'});assert.equal('fallback' in j,false);assert.equal(calls,2);await settle();
 assert.equal(sent.length,1);assert.deepEqual(sent[0].body.to,['dev1@example.test','dev2@example.test']);assert.match(sent[0].body.subject,/daily_cap/);
 await ask(env);await settle();assert.equal(sent.length,1,'at most one mail an hour');}
for(const [m,status,error] of [['throw',502,'model_failed'],['empty',502,'model_failed'],['money',502,'answer_rejected']]){
 resetAlertMemory();sent.length=0;mode=m;const env=on();env.SPRY_CONCIERGE_DAILY_CAP='9';const r=await ask(env);assert.equal(r.status,status,m);assert.deepEqual(await body(r),{ok:false,error},m);await settle();assert.equal(sent.length,1,m+' alerts');}
{resetAlertMemory();sent.length=0;mode='price';const env=on();env.SPRY_CONCIERGE_DAILY_CAP='9';const r=await ask(env,['What do I get for $1,500?']);
 assert.equal(r.status,200);assert.match((await body(r)).answer,/\$1,500/);mode='ok';}
// 6b. The input limit (6,000 bytes) is what the cap is sized for: a real prompt fits it, a too-long visitor question is a plain 400 that is never counted, sent to the model or mailed.
{mode='ok';resetAlertMemory();sent.length=0;const env=on();env.SPRY_CONCIERGE_DAILY_CAP='9';
 const sizeOf=o=>o.messages.reduce((n,m)=>n+new TextEncoder().encode(m.content).length,0)+1;
 assert.equal((await ask(env,['What do I get for $1,500?'])).status,200);assert.ok(sizeOf(lastIn)<=MAX_INPUT_BYTES-300,'a real prompt leaves room for the retry line: '+sizeOf(lastIn));
 const c0=calls,used=()=>env.CONCIERGE_DB.raw.prepare("SELECT coalesce(sum(n),0) s FROM concierge_usage WHERE k LIKE 'all:%'").get().s;const u0=used();
 const words='price cost Blueprint partnership transformation refund delivery contents timeline team staff workflow intake billing accounting law firm construction clinic school nonprofit automation tools Zapier ChatGPT Claude Copilot audit report'.split(' ');
 const long=o=>{let s='',i=o;while(s.length<490){s+=words[i%words.length]+' ';i+=7;}return s.trim();};
 const big=await ask(env,[long(1),long(4),long(6)]);assert.equal(big.status,400,'a too-long question is the visitor\'s fault');assert.deepEqual(await body(big),{ok:false,error:'bad_request'});
 await settle();assert.equal(calls,c0,'no model call');assert.equal(used(),u0,'not counted against the day');assert.equal(sent.length,0,'no mail to the developer');}
// 6c. The deploy-time setup read (GET /api/health/alex): configured and readable is 200; anything else is a real 503. It never asks the model and never counts a call.
{mode='ok';const env=on();const c0=calls;const get=(e,method='GET')=>healthRoute(new Request('https://example.com/api/health/alex',{method}),e,'alex');
 const good=await get(env);assert.equal(good.status,200);assert.deepEqual(await good.json(),{ok:true});assert.equal(calls,c0,'the setup read asks no model');
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE k LIKE 'all:%' OR k LIKE 'ip:%'").get().c,0,'and counts no call');
 for(const [name,e,error] of [['no binding',{},'not_configured'],['flag off',{...on(),SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'false'},'not_configured'],['no AI',{...on(),AI:undefined},'not_configured'],['cap 0',{...on(),SPRY_CONCIERGE_DAILY_CAP:'0'},'not_configured'],['db down',{...on(),CONCIERGE_DB:fakeD1({failWith:'D1 down'})},'budget_unreadable']]){
  const r=await get(e);assert.equal(r.status,503,name);assert.deepEqual(await r.json(),{ok:false,error},name);}
 assert.equal((await get(env,'POST')).status,405);assert.equal(calls,c0,'still no model call');}
assert.equal(hasUnknownAmount('The Blueprint is $1,500; Partnership is from $25,000.'),false);assert.equal(hasUnknownAmount('It is $99.'),true);assert.equal(hasUnknownAmount('about €5'),true);
{mode='ok';resetAlertMemory();sent.length=0;const env={...on(),CONCIERGE_DB:fakeD1({failWith:'down'})};const r=await ask(env);assert.equal(r.status,503);assert.deepEqual(await body(r),{ok:false,error:'budget_unreadable'});await settle();assert.equal(sent.length,1);
 const c=calls;const e2=on();e2.CONCIERGE_DB=undefined;assert.equal((await ask(e2)).status,503);assert.equal(calls,c,'no model call without a count');}
{resetAlertMemory();sent.length=0;const env=on();env.SPRY_CONCIERGE_DAILY_CAP='9';const bad=await onRequest({request:new Request(base,{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.7'},body:'{nope'}),env,waitUntil:p=>pending.push(p)});
 assert.equal(bad.status,400);await settle();assert.equal(sent.length,0,'a junk request from a visitor never mails the developer');
 for(let i=0;i<IP_DAILY_LIMIT;i++)await ask(env);const lim=await ask(env);assert.equal(lim.status,429);assert.deepEqual(await body(lim),{ok:false,error:'too_many_questions'});await settle();}
// 7. The alert: once an hour even without a database; a mail that fails is not hidden (failed), and a new hour mails again.
{resetAlertMemory();sent.length=0;const env=on();env.CONCIERGE_DB=undefined;
 assert.equal(await alertAlexDown(env,'x',{now:new Date('2026-12-22T10:05:00Z')}),'sent');assert.equal(await alertAlexDown(env,'x',{now:new Date('2026-12-22T10:50:00Z')}),'skipped');
 assert.equal(await alertAlexDown(env,'x',{now:new Date('2026-12-22T11:00:00Z')}),'sent');
 resetAlertMemory();assert.equal(await alertAlexDown({...env,SPRY_RESEND_KEY:''},'x',{now:day1}),'failed');
 assert.equal(await alertAlexDown(env,'x',{now:day1,send:async()=>new Response('no',{status:500})}),'failed');}
// 7b. The account's free allowance used up (Workers AI 4006 / 429): its own error, ONE calm mail a UTC day (never the hourly ALEX IS DOWN), a new day mails again, a plain 429 rate limit is still a fault.
{resetAlertMemory();sent.length=0;mode='quota';const env=on();env.SPRY_CONCIERGE_DAILY_CAP='9';const r=await ask(env);assert.equal(r.status,429);assert.deepEqual(await body(r),{ok:false,error:'ai_allowance_used'});await settle();
 assert.equal(sent.length,1);assert.match(sent[0].body.subject,/free AI allowance used up until 00:00 UTC/);assert.doesNotMatch(sent[0].body.subject,/ALEX IS DOWN/);
 for(let i=0;i<3;i++){await ask(env);await settle();}assert.equal(sent.length,1,'once a day, not hourly');
 {resetAlertMemory();const e3=on(),ok=async()=>new Response('{}');
  assert.equal(await alertAllowanceUsed(e3,{now:new Date('2026-12-22T01:00:00Z'),send:ok}),'sent');assert.equal(await alertAllowanceUsed(e3,{now:new Date('2026-12-22T23:50:00Z'),send:ok}),'skipped','same UTC day');
  resetAlertMemory();assert.equal(await alertAllowanceUsed(e3,{now:new Date('2026-12-22T23:55:00Z'),send:ok}),'skipped','another instance sees the day in D1');
  assert.equal(await alertAllowanceUsed(e3,{now:new Date('2026-12-23T00:05:00Z'),send:ok}),'sent','next UTC day');}
 resetAlertMemory();sent.length=0;mode='rate';const e2=on();e2.SPRY_CONCIERGE_DAILY_CAP='9';const r2=await ask(e2);assert.equal(r2.status,502);assert.deepEqual(await body(r2),{ok:false,error:'model_failed'});await settle();assert.match(sent[0].body.subject,/ALEX IS DOWN/,'a plain rate limit is a fault, not the allowance');mode='ok';}
globalThis.fetch=realFetch;
// 8. The page: a failed answer says plainly Alex is not answering, with the email, and never pretends to answer.
{const conv=(res)=>createAdvisorConversation(undefined,async()=>res()).start('accounting firm');
 const mk=(status,json)=>()=>new Response(JSON.stringify(json),{status});
 assert.deepEqual(await conv(mk(200,{ok:true,answer:'Start with intake.'})).remote(true),{ok:true,answer:'Start with intake.'});
 for(const [s,j,e] of [[503,{ok:false,error:'not_configured'},'not_configured'],[502,{ok:false,error:'model_failed'},'model_failed'],[200,{ok:true,answer:'  '},'http_200'],[500,null,'http_500']]){
  const r=await conv(mk(s,j)).remote(true);assert.equal(r.ok,false);assert.equal(r.error,e);assert.equal('answer' in r,false);}
 assert.equal((await createAdvisorConversation(undefined,async()=>{throw new Error('net');}).start('accounting firm').remote(true)).error,'network');
 assert.match(alexDownText,/isn't answering right now/);assert.ok(alexDownText.includes(alexContact));
 const turn=conv(mk(200,{ok:true,answer:'x'}));assert.equal('text' in turn,false,'no canned answer text on a typed question');
 for(const file of ['assets/alex-widget.js','assets/presales-concierge.js']){const js=readFileSync(new URL('../'+file,import.meta.url),'utf8');
  assert.match(js,/alexDownText/,file);assert.doesNotMatch(js,/alex-status|alexAiOn|setAiMode/,file);
  assert.doesNotMatch(js,/AI response unavailable|Get guidance/,file);assert.match(js,/r\.ok/,file);
  if(file.includes('widget'))assert.match(js,/r\.ok\)\{\w+\.textContent=r\.answer;linkAlexPaths\(\w+\);\}else if\(r\.error!=='stale'\)\{\w+\.textContent=alexDownText/,file+': a failed turn shows the plain text and nothing else');
  else assert.match(js,/answer\.textContent=r\.ok\?r\.answer:alexDownText;\}catch\{answer\.textContent=alexDownText;\}/,file+': in the page box every failed, stale or thrown turn replaces "Alex is thinking" with the plain text');}
 const route=readFileSync(new URL('../functions/api/concierge.js',import.meta.url),'utf8');assert.doesNotMatch(route,/fallback:|onRequestGet|callsLeft/);}
console.log('concierge budget, alert and no-fallback checks passed');
