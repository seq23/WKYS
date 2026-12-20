#!/usr/bin/env node
// Post-deploy check (founder walk 13): production prints a TEST Blueprint through its renderer binding. It asks
// /api/health/print, which renders a hand-made fixture (no buyer data) with the same code a buyer's download uses. Exit 0 only on
// {"ok":true,"state":"PASS"} with HTTP 200; anything else prints a NAMED STOP and exits 2:
//   [PRINT_NOT_WORKING] the route answered a stop (PRINT_RENDERER_NOT_BOUND, _DOWN, _CHECKS_FAILED, _NOT_A_PDF): a buyer's PDF would fail
//   [PRINT_UNKNOWN]     the route is missing, down, not JSON: not proven, so not OK
// The renderer is deployed in the same run, a moment before this, so an answer that is not PASS is read again (3 tries) before it fails.
import {pathToFileURL} from 'node:url';
const ORIGIN=/^https:\/\/(wekeepyouspry\.com|[a-z0-9-]+\.wkys-ejt\.pages\.dev)$/;
export async function main(argv=process.argv.slice(2),{fetcher=fetch,log=console.log,wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const origin=(argv[0]||'https://wekeepyouspry.com').replace(/\/$/,'');
 const url=origin+'/api/health/print';
 const stop=(name,why)=>{log(`NAMED STOP [${name}] ${why} (${url})`);return 2;};
 if(!ORIGIN.test(origin))return stop('PRINT_UNKNOWN','PRINT_CHECK_BAD_ORIGIN');
 let name='PRINT_UNKNOWN',last='PRINT_CHECK_UNREACHABLE';
 for(let attempt=1;attempt<=3;attempt++){
  if(attempt>1)await wait(25000);
  let res,body;
  try{res=await fetcher(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(120000)});}catch{name='PRINT_UNKNOWN';last='PRINT_CHECK_UNREACHABLE';continue;}
  try{body=await res.json();}catch{name='PRINT_UNKNOWN';last=res.status===200?'PRINT_CHECK_NOT_JSON':'PRINT_CHECK_HTTP_'+res.status;continue;}
  if(res.status===200&&body?.ok===true&&body?.state==='PASS'&&Number.isInteger(body.bytes)&&body.bytes>1000){log(`PRINT_LIVE PASS ${body.bytes} bytes ${body.checked_at||''}`);return 0;}
  if(body?.state==='STOP'&&/^PRINT_[A-Z_]{3,40}$/.test(body?.stop||'')){name='PRINT_NOT_WORKING';last=body.stop;continue;}
  name='PRINT_UNKNOWN';last='PRINT_CHECK_HTTP_'+res.status;
 }
 return stop(name,last);
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)process.exit(await main());
