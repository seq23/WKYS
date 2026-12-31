#!/usr/bin/env node
// Post-deploy check of the public site's interactive endpoints (her order 22 Dec 2026, after Alex sat dead behind a 503 with a
// quiet fallback: "it either works or not"). Exit 0 only when EVERY endpoint below answers for real. Anything else prints a NAMED STOP, exit 2:
//   [ALEX_NOT_ANSWERING]  POST /api/concierge did not return ok:true with a real answer (503, 429, fallback:true, empty answer, not JSON)
//   [ALEX_READING_MISSING] /api/health/alex says too many lines today got no reading of what the visitor meant (the words alone decided)
//   [ENDPOINT_FAILING]    a public read answered an error, a fallback, or not JSON
//   [ENDPOINT_UNKNOWN]    an endpoint could not be reached at all: not proven, so not OK
// Checkout and the PDF printer have their own checks (checkout-live-check.mjs, print-live-check.mjs). The forms (inquiry, newsletter box)
// write real rows and send mail, so their marked TEST submission is made by post-land-check, never on every deploy.
// "enabled:false" on an availability route is the owner's pause, a real answer; "error", "fallback" and non-2xx are failures.
import {pathToFileURL} from 'node:url';
const ORIGIN=/^https:\/\/(wekeepyouspry\.com|[a-z0-9-]+\.wkys-ejt\.pages\.dev)$/;
// About a business of its own, and over the length a ready answer covers (server/alex-ready.mjs), so only the model can answer it: a ready answer proves nothing.
export const ALEX_QUESTION='I own a small bakery and the phone rings all morning with cake orders while I am baking. What would you fix first?';
export const READS=Object.freeze(['/api/scheduling','/api/funnel/terms?kind=assessment','/api/funnel/sample-followup/availability','/api/funnel/diagnostic-reuse-availability','/api/funnel/corporate-request/availability']);
const wait0=ms=>new Promise(r=>setTimeout(r,ms));
async function json(res){try{return await res.json();}catch{return undefined;}}
export const badBody=b=>b===undefined||b===null||typeof b!=='object'||Array.isArray(b)||b.fallback===true||('error' in b&&b.error)||b.ok===false;
export async function main(argv=process.argv.slice(2),{fetcher=fetch,log=console.log,wait=wait0}={}){
 const noModel=argv.includes('--no-model');
 const origin=(argv.find(a=>!a.startsWith('--'))||'https://wekeepyouspry.com').replace(/\/$/,'');
 if(!ORIGIN.test(origin)){log('NAMED STOP [ENDPOINT_UNKNOWN] LIVE_ENDPOINTS_BAD_ORIGIN');return 2;}
 const stops=[];
 // Alex: three tries (a fresh deploy can answer 404/5xx for seconds); a real answer on any try passes.
 let alexWhy='ALEX_UNREACHABLE',notTested=false,reading='';
 // --no-model (a deploy that did not touch Alex's answer path): only his SETUP is read, GET /api/health/alex, which asks no model and counts no call.
 // It never prints ALEX_LIVE OK: that line means a real question got a real answer.
 for(let i=1;i<=3&&noModel;i++){
  if(i>1)await wait(10000);
  let res;try{res=await fetcher(origin+'/api/health/alex',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(30000)});}catch{alexWhy='ALEX_UNREACHABLE';continue;}
  const b=await json(res);
  if(res.status===200&&b?.ok===true){log('ALEX_SETUP OK (no model call)');alexWhy=null;reading=b.reading||'unknown';break;}
  alexWhy='ALEX_SETUP_HTTP_'+res.status+(typeof b?.error==='string'&&/^[a-z_]{3,30}$/.test(b.error)?' '+b.error:'');
 }
 for(let i=1;i<=3&&!noModel;i++){
  if(i>1)await wait(10000);
  let res;try{res=await fetcher(origin+'/api/concierge',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({consent:true,questions:[ALEX_QUESTION]}),signal:AbortSignal.timeout(40000)});}catch{alexWhy='ALEX_UNREACHABLE';continue;}
  const b=await json(res);
  // The ACCOUNT's free AI allowance is used up (Workers AI 429): nothing is broken and nothing can be proven until 00:00 UTC. Never a pass, never retried.
  if(res.status===429&&b?.error==='ai_allowance_used'){alexWhy=null;notTested=true;break;}
  if(res.status===200&&b?.ok===true&&b.fallback!==true&&b.ready!==true&&typeof b.answer==='string'&&b.answer.trim().length>=20){log(`ALEX_LIVE OK answered ${b.answer.trim().length} characters`);alexWhy=null;break;}
  alexWhy='ALEX_HTTP_'+res.status+(typeof b?.error==='string'&&/^[a-z_]{3,30}$/.test(b.error)?' '+b.error:'')+(b?.fallback===true?' FALLBACK':'')+(res.status===200&&b?.ok===true?' EMPTY_ANSWER':'');
 }
 if(alexWhy)stops.push(['ALEX_NOT_ANSWERING',alexWhy+' ('+origin+(noModel?'/api/health/alex)':'/api/concierge)')]);
 // What a visitor meant is read by a model; the route counts the lines that got no reading. After a real question the count is asked for.
 for(let i=1;i<=3&&!noModel&&!alexWhy&&!notTested&&!reading;i++){
  if(i>1)await wait(10000);
  let res;try{res=await fetcher(origin+'/api/health/alex',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(30000)});}catch{continue;}
  const b=await json(res);
  if(res.status===200&&b?.ok===true)reading=b.reading||'unknown';
 }
 if(!noModel&&!alexWhy&&!notTested&&!reading)stops.push(['ENDPOINT_UNKNOWN','/api/health/alex (the reading count could not be read)']);
 if(reading==='often_missing')stops.push(['ALEX_READING_MISSING',origin+'/api/health/alex says often_missing: the reading model is not reading what visitors mean']);
 else if(reading)log('ALEX_READING '+reading);
 for(const path of READS){
  let why='UNREACHABLE',unreachable=true;
  for(let i=1;i<=3;i++){
   if(i>1)await wait(10000);
   let res;try{res=await fetcher(origin+path,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(30000)});}catch{continue;}
   unreachable=false;const b=await json(res);
   if(res.status===200&&!badBody(b)){why=null;break;}
   why='HTTP_'+res.status+(b===undefined?' NOT_JSON':b?.fallback===true?' FALLBACK':'');
  }
  if(why)stops.push([unreachable?'ENDPOINT_UNKNOWN':'ENDPOINT_FAILING',path+' '+why]);else log('ENDPOINT_LIVE OK '+path);
 }
 for(const [name,why] of stops)log(`NAMED STOP [${name}] ${why}`);
 if(notTested)log('NAMED STOP [ALEX_NOT_TESTED] AI_ALLOWANCE_USED_UNTIL_00:00_UTC (Alex was NOT tested; run again after the reset)');
 return stops.length?2:notTested?3:0;
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)process.exit(await main());
