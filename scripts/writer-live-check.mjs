#!/usr/bin/env node
// Daily read-only live check (Open Loops y5r3sa: the Blueprint writer never breaks unseen). It asks production's
// /api/health/writer, which checks the writer route and makes one free GET of the writer model's record at its
// provider; no prompt and no paid model call. Exit 0 only on PASS; anything else prints a NAMED STOP and exits 2.
import {pathToFileURL} from 'node:url';
const ORIGIN=/^https:\/\/(wekeepyouspry\.com|[a-z0-9-]+\.wkys-ejt\.pages\.dev)$/;
export async function main(argv=process.argv.slice(2),{fetcher=fetch,log=console.log}={}){
 const origin=(argv[0]||'https://wekeepyouspry.com').replace(/\/$/,'');
 const stop=why=>{log(`NAMED STOP [WRITER_ROUTE_DOWN] ${why} (${origin}/api/health/writer)`);return 2;};
 if(!ORIGIN.test(origin))return stop('WRITER_CHECK_BAD_ORIGIN');
 let res,body;
 try{res=await fetcher(origin+'/api/health/writer',{headers:{accept:'application/json'},signal:AbortSignal.timeout(30000)});}catch{return stop('WRITER_CHECK_UNREACHABLE');}
 try{body=await res.json();}catch{return stop(res.status===200?'WRITER_CHECK_NOT_JSON':'WRITER_CHECK_HTTP_'+res.status);}
 if(res.status===200&&body?.ok===true&&body?.state==='PASS'){log('WRITER_LIVE PASS '+(body.checked_at||''));return 0;}
 const name=/^WRITER_[A-Z_]{3,40}$/.test(body?.stop||'')?body.stop:'WRITER_CHECK_HTTP_'+res.status;
 const details=[body?.gate,body?.role].filter(word=>typeof word==='string'&&/^[A-Z_]{3,40}$/.test(word));
 return stop([name,...details].join(' '));
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)process.exit(await main());
