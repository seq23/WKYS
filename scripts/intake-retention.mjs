#!/usr/bin/env node
// Operator path for intake retention (docs/PRIVACY-RETENTION.md). Runs public.spry_purge_intake on the WKYS database.
//   node scripts/intake-retention.mjs --dry-run                     the 7-day sweep (90 for older orders), counted only
//   node scripts/intake-retention.mjs --email <address> [--dry-run]  erase one customer's intake now (their request)
//   node scripts/intake-retention.mjs --client <uuid> [--dry-run]    the same, by workspace id
// Keys come from the Boss OS vault only. Prints one census line; exits non-zero on any failure.
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
export const PROJECT='lbjpyzdeialdzookrcyy';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EMAIL=/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
export function parse(argv){
 const dry=argv.includes('--dry-run'),at=f=>{const i=argv.indexOf(f);return i<0?null:argv[i+1]||'';};
 const client=at('--client'),email=at('--email');
 const known=new Set(['--dry-run','--client','--email',client,email]);
 if(argv.some(a=>!known.has(a)))throw Error('USAGE');
 if(client!==null&&email!==null)throw Error('USAGE');
 if(client!==null&&!UUID.test(client))throw Error('BAD_CLIENT');
 if(email!==null&&!EMAIL.test(email.toLowerCase()))throw Error('BAD_EMAIL');
 if(client===null&&email===null&&!dry)throw Error('SWEEP_RUNS_ON_SCHEDULE_USE_DRY_RUN');
 return {dry,client,email:email&&email.toLowerCase()};
}
// Values are validated above, so the literals below cannot carry SQL.
export function query({dry,client,email}){
 const target=client?`'${client}'::uuid`:email?`(select public.spry_retention_client('${email}'))`:'null';
 return `select public.spry_purge_intake(${target},${dry?'true':'false'}) as r`;
}
export function census(r,{dry,client,email}){
 const n=k=>Number.isInteger(r?.[k])&&r[k]>=0;
 if(r?.state!=='done'||!['checked','deleted','waiting','revisions_deleted','revisions_kept'].every(n))throw Error('BAD_RECEIPT');
 return `OUTPUT ${r.deleted} deleted, ${r.checked} checked, ${r.waiting} waiting, ${r.revisions_deleted} draft versions deleted, ${r.revisions_kept} kept (${client||email?'request':'90-day sweep'}${dry?', dry run: nothing changed':''})`;
}
async function main(){
 let opts;try{opts=parse(process.argv.slice(2));}catch(e){console.error('NAMED STOP ['+e.message+']');process.exit(2);}
 if(!process.env.SUPABASE_WKYS_ACCESS_TOKEN){
  const boss=process.env.SPRY_BOSS_ROOT||`${homedir()}/GitHub/boss-os`,vault=`${boss}/scripts/vault/vault.mjs`;
  if(process.env.WKYS_RETENTION_VAULTED==='1'||!existsSync(vault)){console.error('NAMED STOP [SUPABASE_WKYS_ACCESS_TOKEN_MISSING]');process.exit(1);}
  const r=spawnSync(process.execPath,[vault,'run','--',process.execPath,fileURLToPath(import.meta.url),...process.argv.slice(2)],{cwd:boss,env:{...process.env,WKYS_RETENTION_VAULTED:'1'},stdio:'inherit'});
  process.exit(r.status??1);
 }
 const res=await fetch(`https://api.supabase.com/v1/projects/${PROJECT}/database/query`,{method:'POST',headers:{Authorization:'Bearer '+process.env.SUPABASE_WKYS_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query:query(opts)}),signal:AbortSignal.timeout(45000)});
 const text=await res.text();
 if(!res.ok){console.error(`NAMED STOP [RETENTION_REFUSED] HTTP ${res.status} ${text.replace(/\s+/g,' ').slice(0,200)}`);process.exit(1);}
 let row;try{row=JSON.parse(text)?.[0]?.r;}catch{}
 try{console.log(census(row,opts));}catch{console.error('NAMED STOP [RETENTION_BAD_RECEIPT]');process.exit(1);}
}
if(process.argv[1]===fileURLToPath(import.meta.url))await main();
