// Read-only, explicit local disposable-DB schema acceptance. No migrations or provider actions.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const script=path.join(path.dirname(fileURLToPath(import.meta.url)),'p1-4a-db-schema-smoke.sql');
if(process.argv.includes('--plan')){
 console.log('P1.4A DB catalog test (NOT EXECUTED). Apply migrations to a disposable local Postgres/Supabase instance with workers paused/drained. Confirm WKYS_DISPOSABLE_DB_CONFIRMED=YES and set WKYS_DISPOSABLE_DB_URI to a LOCAL loopback URI with a database name including wkys and test, then run node scripts/p1-4a-db-schema-acceptance.mjs --run. This test is read-only and does NOT replace transactional/owner/browser/provider acceptance.');
 process.exit(0);
}
if(process.argv.length!==3||process.argv[2]!=='--run'){
 console.error('Select --plan or --run explicitly.');process.exit(2);
}
const uri=process.env.WKYS_DISPOSABLE_DB_URI,confirmation=process.env.WKYS_DISPOSABLE_DB_CONFIRMED;
if(confirmation!=='YES'||!uri){console.error('BLOCKED: explicit local disposable database confirmation and URI required. No connection attempted.');process.exit(3);}
let u;
try{u=new URL(uri);}catch{console.error('BLOCKED: invalid disposable database URI.');process.exit(3);}
const database=decodeURIComponent(u.pathname.replace(/^\//,''));
if(!['postgres:','postgresql:'].includes(u.protocol)||!['127.0.0.1','localhost','::1','[::1]'].includes(u.hostname)||!/^wkys[_-].*(test|disposable|acceptance)/i.test(database)||!u.username){
 console.error('BLOCKED: target must be a confirmed LOCAL wkys test/acceptance database with an explicit DB user.');process.exit(3);
}
const env={...process.env,PGHOST:u.hostname.replace(/^\[|\]$/g,''),PGPORT:u.port||'5432',PGDATABASE:database,PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=20000',PGCONNECT_TIMEOUT:'5'};
delete env.WKYS_DISPOSABLE_DB_URI;
const result=spawnSync('psql',['--no-psqlrc','-X','-v','ON_ERROR_STOP=1','-f',script],{env,encoding:'utf8',timeout:45000,maxBuffer:1024*1024});
const scrub=v=>String(v||'').replaceAll(decodeURIComponent(u.password||'')||'\u0000','[REDACTED]').replaceAll(uri,'[REDACTED]');
if(result.error){console.error('BLOCKED: disposable DB smoke could not execute: '+(result.error.code||result.error.name));process.exit(4);}
if(result.status!==0){console.error('DB SMOKE FAIL (exit '+result.status+'): '+scrub(result.stderr).slice(-2500));process.exit(5);}
if(!result.stdout?.includes('P1.4A disposable DB schema/RLS/trigger smoke PASS')){console.error('DB SMOKE FAIL: expected catalog completion marker absent.');process.exit(5);}
console.log('P1.4A local disposable DB catalog smoke PASS. Transactional, owner MFA, corrections, lifecycle and provider acceptance remain separate release gates.');
