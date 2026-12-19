#!/usr/bin/env node
// Post-deploy read-only check (18 Dec 2026): production's /api/health/checkout must say every product on sale can
// open a Stripe checkout. Exit 0 only on {"status":"OK"} with HTTP 200; anything else prints a NAMED STOP and exits 2:
//   [CHECKOUT_NOT_CONFIGURED] the route answered BROKEN: a product or promotion code cannot check out (ids + reason codes)
//   [CHECKOUT_UNKNOWN]        the route is missing, down, not JSON, or could not read Stripe: not proven, so not OK
import {pathToFileURL} from 'node:url';
const ORIGIN=/^https:\/\/(wekeepyouspry\.com|[a-z0-9-]+\.wkys-ejt\.pages\.dev)$/;
const CODE=/^[A-Za-z0-9_-]{2,60}$/;
export async function main(argv=process.argv.slice(2),{fetcher=fetch,log=console.log,wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const origin=(argv[0]||'https://wekeepyouspry.com').replace(/\/$/,'');
 const url=origin+'/api/health/checkout';
 const stop=(name,why)=>{log(`NAMED STOP [${name}] ${why} (${url})`);return 2;};
 if(!ORIGIN.test(origin))return stop('CHECKOUT_UNKNOWN','CHECKOUT_CHECK_BAD_ORIGIN');
 // A fresh deploy can answer 404 for a few seconds, and Stripe can answer once with a 5xx: UNKNOWN is read again (3 tries);
 // BROKEN is a real answer and is judged at once.
 let last='CHECKOUT_CHECK_UNREACHABLE';
 for(let attempt=1;attempt<=3;attempt++){
  if(attempt>1)await wait(10000);
  let res,body;
  try{res=await fetcher(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(30000)});}catch{last='CHECKOUT_CHECK_UNREACHABLE';continue;}
  try{body=await res.json();}catch{last=res.status===200?'CHECKOUT_CHECK_NOT_JSON':'CHECKOUT_CHECK_HTTP_'+res.status;continue;}
  if(res.status===200&&body?.status==='OK'&&Array.isArray(body.broken)&&body.broken.length===0&&Number.isInteger(body.checked)){
   const off=Array.isArray(body.not_on_sale)?body.not_on_sale.filter(x=>typeof x==='string'&&CODE.test(x)):[];
   log(body.closed===true?'CHECKOUT_LIVE OK (checkout switched off on purpose: nothing on sale)':`CHECKOUT_LIVE OK ${body.checked} checked, 0 broken`+(off.length?`; not on sale (owner's pause): ${off.join(', ')}`:''));return 0;
  }
  if(body?.status==='BROKEN'){
   const ids=Array.isArray(body.broken)?body.broken.filter(x=>typeof x==='string'&&CODE.test(x)):[];
   const why=ids.map(id=>{const r=body.reasons?.[id];return id+(typeof r==='string'&&/^[A-Z0-9_]{3,40}$/.test(r)?' '+r:'');}).join(', ');
   return stop('CHECKOUT_NOT_CONFIGURED','these products cannot open a checkout: '+(why||'(none named)'));
  }
  last=body?.status==='UNKNOWN'?'CHECKOUT_STRIPE_NOT_READ':'CHECKOUT_CHECK_HTTP_'+res.status;
 }
 return stop('CHECKOUT_UNKNOWN',last);
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)process.exit(await main());
