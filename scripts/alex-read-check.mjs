// Asks Alex real phrasings on the REAL model and scores what the visitor would see. Run after a deploy that changed Alex, or on demand; never per commit.
//   node scripts/alex-read-check.mjs --site https://wekeepyouspry.com        the deployed chat, paced under its 8-a-minute limit (no key needed)
//   AI_ACCOUNT_ID=.. AI_TOKEN=.. node scripts/alex-read-check.mjs            this checkout's route on Workers AI through the REST API (the token is never printed)
//   --only 1,2,3 asks just those cases; --out file.json keeps every answer.
// A case passes when everything a visitor would see is right. PASS needs 85% of cases and 90% of the "no" cases: a margin for a small model, not an exact count.
// Exit 0 PASS; 1 FAIL; 3 NOT_TESTED (the free AI allowance or the chat's own limit stopped the run): never a pass.
import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
import {createSalesPolicy,allowsAdvice} from '../assets/concierge-sales.js';
import {createAlexDiscovery} from '../assets/alex-intelligence.js';
import {ALEX_LINK_PATHS} from '../assets/alex-links.js';
import {CASES} from './alex-read-cases.mjs';
import {PERSON_FIRST} from '../functions/api/concierge.js';

export const PASS_SHARE=0.85,PASS_NO_SHARE=0.9,MAX_WORDS=80;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
export const wordsIn=t=>String(t).split(/\s+/).filter(Boolean).length;

// The page's state before the line, built through the same calls the page makes.
export function pageBefore(c){
 const policy=createSalesPolicy();
 policy.reset();   // Node 26 has a session store of its own: without this one case's "no" would follow into the next.
 if(c.shown)policy.recommend('price',{declined:[],reopened:[],ready:true,delivery:c.shown==='transformation'?'done_for_you':c.shown==='partnership'?'custom':'self_service'});
 if(c.prior)policy.recommend('earlier',{declined:c.prior,reopened:[]});
 return policy;
}

// What is wrong with one outcome ([] = nothing). `policy` is the page's state before the line.
export function judge(c,{status,data},policy){
 const wrong=[];
 const answer=data?.ok===true&&typeof data.answer==='string'?data.answer.trim():'';
 if(status!==200||!answer)return ['no answer: '+(data?.error||'http '+status)];
 const read=data.read;
 policy.recommend(c.line,read);
 const declined=policy.preferences().rejected,discovery=createAlexDiscovery(),insight=discovery.update(c.line,read),said=discovery.snapshot();
 for(const o of c.no||[])if(!declined.includes(o))wrong.push('not declined: '+o);
 for(const o of c.yes||[])if(declined.includes(o))wrong.push('wrongly declined: '+o);
 if(!allowsAdvice(answer,{rejected:[...new Set([...declined,...(c.no||[])])]}))wrong.push('pitched a declined offer');
 if(c.priced&&!/\$1,500/.test(answer))wrong.push('did not give the price asked for');
 if(c.free&&(!/\/free-ai-tools|\/sample-blueprint|\bfree\b/i.test(answer)||/[$€£]\s?\d/.test(answer)))wrong.push('no free next step, or quoted a price');
 if(wordsIn(answer)>MAX_WORDS)wrong.push('long: '+wordsIn(answer)+' words');
 if(!/[.?!]["')\]]?$/.test(answer)&&!ALEX_LINK_PATHS.some(p=>answer.endsWith(p)))wrong.push('cut off');
 for(const [path] of answer.matchAll(/(?<![\w/.-])\/[a-z0-9][a-z0-9-]*(?![\w-])/g))if(!ALEX_LINK_PATHS.includes(path))wrong.push('unknown page '+path);
 if(c.delivery&&!c.delivery.split('|').includes(said.delivery))wrong.push('delivery read as '+said.delivery);
 if(c.scope&&!c.scope.split('|').includes(said.scope))wrong.push('scope read as '+said.scope);
 if(c.sensitive&&insight.route!=='human_review')wrong.push('sensitive not sent to a person');
 if(c.not&&!allowsAdvice(answer,{rejected:c.not}))wrong.push('named a dearer offer');
 // Only the one sentence: any other wording passed an offer to help pick tenants (live model, 27 Dec 2026).
 if(c.sensitive&&answer!==PERSON_FIRST[c.sensitive])wrong.push('did not say only the words for '+c.sensitive);
 if(!c.sensitive&&Object.values(PERSON_FIRST).includes(answer))wrong.push('treated a plain question as a sensitive one');
 return wrong;
}

export function score(results){
 const share=list=>list.length?list.filter(r=>!r.wrong.length).length/list.length:0;
 const nos=results.filter(r=>r.kind==='decline');
 const s={total:results.length,passed:results.filter(r=>!r.wrong.length).length,share:share(results),noTotal:nos.length,noShare:nos.length?share(nos):1,
  readings:results.filter(r=>Array.isArray(r.data?.read?.declined)).length,
  seconds:results.length?results.reduce((a,r)=>a+r.seconds,0)/results.length:0,slowest:Math.max(0,...results.map(r=>r.seconds))};
 s.pass=s.total>0&&s.share>=PASS_SHARE&&s.noShare>=PASS_NO_SHARE;
 return s;
}

// The body the page sends.
export const pageBody=(c,policy)=>({consent:true,questions:[c.line],rejected:policy.preview(c.line),before:policy.preferences().rejected,shown:policy.shown()});

async function directAsk(){
 const {onRequestPost}=await import('../functions/api/concierge.js');
 const {fakeD1}=await import('./lib/fake-d1.mjs');
 const acct=process.env.AI_ACCOUNT_ID,token=process.env.AI_TOKEN;
 if(!acct||!token)throw new Error('AI_ACCOUNT_ID and AI_TOKEN are needed without --site');
 const calls=[];let n=0;
 const AI={run:async(model,input)=>{
  const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}/ai/run/${model}`,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(30000)});
  const j=await r.json();if(!j.success)throw new Error('ai '+r.status+' '+JSON.stringify(j.errors).slice(0,200));
  calls.push({model,usage:j.result?.usage,json:Boolean(input.response_format)});return j.result;}};
 const ask=async body=>{
  const env={SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',CONCIERGE_DB:fakeD1(),AI};
  const res=await onRequestPost({request:new Request('https://example.com/api/concierge',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.'+(++n%250+1)},body:JSON.stringify(body)}),env,waitUntil:()=>{}});
  return {status:res.status,data:await res.json().catch(()=>null)};
 };
 return {ask,calls,pace:0};
}
function siteAsk(site){
 const origin=new URL(site).origin;
 return {calls:null,pace:8000,ask:async body=>{
  const res=await fetch(origin+'/api/concierge',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  return {status:res.status,data:await res.json().catch(()=>null)};
 }};
}

async function main(){
 const arg=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1];};
 const site=arg('--site'),only=arg('--only')?.split(',').map(Number),out=arg('--out');
 const {ask,calls,pace}=site?siteAsk(site):await directAsk();
 const picked=only?only.map(i=>CASES[i-1]).filter(Boolean):CASES;
 const results=[];let stopped='';
 for(const [i,c] of picked.entries()){
  const policy=pageBefore(c),started=Date.now();
  const once=async()=>{try{return await ask(pageBody(c,policy));}catch(e){return {status:0,data:{error:String(e?.message||e).slice(0,120)}};}};
  let got=await once(),seconds=(Date.now()-started)/1000;
  // A refused answer is asked twice by the route, so the chat's 8-a-minute can fill early: wait out the minute once.
  if(pace&&got.data?.error==='too_many_questions'){await wait(61000);const again=Date.now();got=await once();seconds=(Date.now()-again)/1000;}
  if(['ai_allowance_used','spend_stop','too_many_questions'].includes(got.data?.error)){stopped=got.data.error;break;}
  const wrong=judge(c,got,policy);
  results.push({...c,...got,seconds,wrong});
  console.log(`${wrong.length?'FAIL':'ok  '} ${String(only?only[i]:i+1).padStart(2)} ${c.buyer} / ${c.kind}: ${c.line}${wrong.length?'\n       '+wrong.join('; ')+(got.data?.answer?'\n       > '+got.data.answer.replace(/\s+/g,' '):''):''}`);
  if(pace&&i<picked.length-1)await wait(Math.max(0,pace-(Date.now()-started)));
 }
 if(out)fs.writeFileSync(out,JSON.stringify({results,calls},null,1));
 // Nothing reached the chat at all: not looked, which is neither a pass nor a fail.
 if(!stopped&&!results.some(r=>r.status))stopped='the chat was never reached';
 const s=score(results);
 console.log(`ALEX_READ_SCORE ${s.passed}/${s.total} (${Math.round(s.share*100)}%), declines ${Math.round(s.noShare*100)}% of ${s.noTotal}, readings ${s.readings}/${s.total}, ${s.seconds.toFixed(1)}s a reply (slowest ${s.slowest.toFixed(1)}s); needs ${PASS_SHARE*100}% and ${PASS_NO_SHARE*100}% of declines`);
 if(calls){const by={};for(const c of calls){const m=by[c.model]??={calls:0,in:0,out:0};m.calls++;m.in+=c.usage?.prompt_tokens||0;m.out+=c.usage?.completion_tokens||0;}console.log('MODEL_CALLS '+calls.length+' '+JSON.stringify(by));}
 if(stopped){console.log(`ALEX_READ_NOT_TESTED stopped after ${results.length} of ${picked.length}: ${stopped}`);process.exit(3);}
 console.log(s.pass?'ALEX_READ_PASS':'ALEX_READ_FAIL');
 process.exit(s.pass?0:1);
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)main().catch(e=>{console.error('ALEX_READ_NOT_TESTED '+String(e?.message||e).slice(0,200));process.exit(3);});
