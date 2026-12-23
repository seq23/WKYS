import assert from 'node:assert/strict';
import {fakeD1} from './lib/fake-d1.mjs';
import {takeCall,callsLeft,dailyCap,DEFAULT_DAILY_CAP,MAX_DAILY_CAP,IP_DAILY_LIMIT} from '../server/concierge-budget.mjs';
import {onRequest} from '../functions/api/concierge.js';
import {alexAiOn,setAiMode} from '../assets/alex-status.js';
const day1=new Date('2026-12-22T10:00:00Z'), day2=new Date('2026-12-23T00:00:01Z');

// 1. Cap: default 300, clamped to 400, junk falls back to the default, 0 is off.
assert.equal(dailyCap({}),DEFAULT_DAILY_CAP);assert.equal(DEFAULT_DAILY_CAP,300);
assert.equal(dailyCap({SPRY_CONCIERGE_DAILY_CAP:'50'}),50);
assert.equal(dailyCap({SPRY_CONCIERGE_DAILY_CAP:'999999'}),MAX_DAILY_CAP);
for(const junk of ['abc','-5','1.5','NaN',' '])assert.equal(dailyCap({SPRY_CONCIERGE_DAILY_CAP:junk}),DEFAULT_DAILY_CAP,junk);
assert.equal(dailyCap({SPRY_CONCIERGE_DAILY_CAP:'0'}),0);

// 2. The daily cap holds exactly, across many callers, and refuses (never allows) past it.
{const env={CONCIERGE_DB:fakeD1(),SPRY_CONCIERGE_DAILY_CAP:'20'};let ok=0,refused=[];
 for(let i=0;i<30;i++){const r=await takeCall(env,'198.51.100.'+i,day1);r.ok?ok++:refused.push(r.reason);}
 assert.equal(ok,20);assert.equal(refused.length,10);assert.ok(refused.every(x=>x==='cap'));
 assert.equal(await callsLeft(env,day1),false);
 // 3. A new UTC day starts fresh, and old rows are removed.
 assert.equal((await takeCall(env,'198.51.100.1',day2)).ok,true);
 assert.equal(await callsLeft(env,day2),true);
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE day<'2026-12-23'").get().c,0);}
// 4. One IP cannot spend the whole day, and the raw IP is never stored.
{const env={CONCIERGE_DB:fakeD1()};const reasons=[];for(let i=0;i<IP_DAILY_LIMIT+3;i++)reasons.push((await takeCall(env,'203.0.113.9',day1)).reason??'ok');
 assert.equal(reasons.filter(x=>x==='ok').length,IP_DAILY_LIMIT);assert.ok(reasons.slice(IP_DAILY_LIMIT).every(x=>x==='ip'));
 assert.equal((await takeCall(env,'203.0.113.10',day1)).ok,true);
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT count(*) c FROM concierge_usage WHERE k LIKE '%203.0.113%'").get().c,0);}
// 5. Outage: no database, a database that errors, no IP, cap 0: every one is refused as unavailable.
for(const env of [{},{CONCIERGE_DB:fakeD1({failWith:'D1 down'})},{CONCIERGE_DB:fakeD1(),SPRY_CONCIERGE_DAILY_CAP:'0'}]){
 assert.deepEqual(await takeCall(env,'192.0.2.1',day1),{ok:false,reason:'unavailable'});assert.equal(await callsLeft(env,day1),false);}
assert.deepEqual(await takeCall({CONCIERGE_DB:fakeD1()},'',day1),{ok:false,reason:'unavailable'});

// 6. The real route. Off by default; the status read says so; no model call; never a Pages-impossible binding.
const base='https://example.com/api/concierge';
let calls=0;const AI={run:async()=>{calls++;return {response:'Start with document classification and human review.'};}};
const on=()=>({SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',AI,CONCIERGE_DB:fakeD1(),SPRY_CONCIERGE_DAILY_CAP:'2'});
const status=async env=>(await (await onRequest({request:new Request(base+'?status'),env})).json());
const ask=env=>onRequest({request:new Request(base,{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.7'},body:JSON.stringify({consent:true,questions:['accounting firm']})}),env});
assert.deepEqual(await status({}),{ok:true,enabled:false});
assert.deepEqual(await status({...on(),SPRY_CONCIERGE_BILLING_MODE:'paid'}),{ok:true,enabled:false});
assert.deepEqual(await status({...on(),CONCIERGE_DB:undefined}),{ok:true,enabled:false});
assert.deepEqual(await status({...on(),CONCIERGE_DB:fakeD1({failWith:'down'})}),{ok:true,enabled:false});
assert.equal((await onRequest({request:new Request(base),env:{}})).status,405);
{const env=on();assert.deepEqual(await status(env),{ok:true,enabled:true});
 assert.equal((await ask(env)).status,200);assert.equal(calls,1);
 assert.equal((await ask(env)).status,200);assert.equal(calls,2);
 const third=await ask(env);assert.equal(third.status,429);assert.equal((await third.json()).fallback,true);assert.equal(calls,2);
 assert.deepEqual(await status(env),{ok:true,enabled:false});}
{const env={...on(),CONCIERGE_DB:fakeD1({failWith:'down'})};const r=await ask(env);assert.equal(r.status,503);assert.equal(calls,2);}
{const env=on();env.CONCIERGE_DB=undefined;assert.equal((await ask(env)).status,503);assert.equal(calls,2);}

// 7. The page asks once, and anything but enabled:true is OFF.
const reply=(body,ok=true)=>async()=>({ok,json:async()=>body});
const fresh=async load=>{const m=await import('../assets/alex-status.js?'+Math.random());return m.alexAiOn(load);};
assert.equal(await fresh(reply({ok:true,enabled:true})),true);
for(const [name,load] of Object.entries({off:reply({ok:true,enabled:false}),http503:reply({ok:false},false),junk:reply({enabled:'true'}),missing:reply({ok:true}),throws:async()=>{throw new Error('net');},badjson:async()=>({ok:true,json:async()=>{throw new Error('x');}})}))assert.equal(await fresh(load),false,name);
{let n=0;const m=await import('../assets/alex-status.js?once');const l=async()=>{n++;return {ok:true,json:async()=>({ok:true,enabled:true})};};await m.alexAiOn(l);await m.alexAiOn(l);assert.equal(n,1);}
// 8. Mode switch: off shows plain "Get guidance", hides the AI consent; on restores both.
{const mk=()=>{const attrs={'aria-describedby':'n1'};return {textContent:'Ask Alex',dataset:{},setAttribute:(k,v)=>attrs[k]=v,removeAttribute:k=>delete attrs[k],attrs};};
 const button=mk(),notice={id:'n1',hidden:false};const form={querySelector:s=>s==='[data-alex-ai-send]'?button:notice};
 setAiMode(form,false);assert.equal(button.textContent,'Get guidance');assert.equal(notice.hidden,true);assert.equal(button.attrs['aria-describedby'],undefined);
 setAiMode(form,true);assert.equal(button.textContent,'Ask Alex');assert.equal(notice.hidden,false);assert.equal(button.attrs['aria-describedby'],'n1');}
// 9. The two widgets: typed AI only when the server said on; a failed answer shows plain guidance, never a failure line.
import {readFileSync} from 'node:fs';
for(const f of ['assets/alex-widget.js','assets/presales-concierge.js']){const js=readFileSync(new URL('../'+f,import.meta.url),'utf8');
 assert.match(js,/alexAiOn\(\)\.then/,f);assert.match(js,/!aiOn\|\|!(?:e|event)\.submitter\?\.hasAttribute\('data-alex-ai-send'\)/,f);
 assert.doesNotMatch(js,/AI response unavailable/,f);assert.match(js,/else\{aiOn=false;setAiMode\(form,false\);\}/,f);assert.match(js,/setAiMode\(form,false\)/,f);}
{const js=readFileSync(new URL('../assets/alex-widget.js',import.meta.url),'utf8'),css=readFileSync(new URL('../assets/alex-widget.css',import.meta.url),'utf8');
 assert.match(js,/addEventListener\('scroll',\(\)=>\{root\.classList\.add\('alex-quiet'\)/);
 assert.match(css.slice(css.lastIndexOf('@media(max-width:600px)')),/\.alex-widget\.alex-quiet \.alex-toggle\[aria-expanded=false\]\{opacity:0;pointer-events:none\}/);}
console.log('concierge budget and status checks passed');
