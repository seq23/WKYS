// Isolated Supabase/PostgreSQL acceptance only; never loads production vault configuration.
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {baseMigrations,additiveMigrations,smokeFixtures,dbSmokeFixtures} from './activation/acceptance-inventory.mjs';
const migrations=[...baseMigrations,...additiveMigrations.map(([,f])=>f)];
const mode=process.argv[2]||'--plan';
const plan={migrations,rollbackFixtures:smokeFixtures,productionAllowed:false};
if(mode==='--plan'){console.log(JSON.stringify(plan,null,2));process.exit(0);}
if(!['--clean','--smoke','--configured'].includes(mode)||process.argv.length!==3)throw Error('Use --plan, --clean, --smoke or --configured');
const connection=process.env.WKYS_ACCEPTANCE_DB_URL;
const confirmation=process.env.WKYS_ACCEPTANCE_DB_CONFIRM;
let url;try{url=new URL(connection);}catch{throw Error('Explicit isolated WKYS_ACCEPTANCE_DB_URL required');}
const host=url.hostname;const db=decodeURIComponent(url.pathname.slice(1));
if(!['postgres:','postgresql:'].includes(url.protocol)||!url.username||!db||!['localhost','127.0.0.1','[::1]'].includes(host)&&!/^db\.[a-z0-9]+\.supabase\.co$/.test(host)||host.includes('lbjpyzdeialdzookrcyy')||url.href.includes('lbjpyzdeialdzookrcyy')||url.hash||[...url.searchParams.keys()].some(k=>k!=='sslmode'))throw Error('Unsafe DB target: use direct disposable Supabase or localhost connection; no pooler or production');
if(!['localhost','127.0.0.1','[::1]'].includes(host)&&!['require','verify-ca','verify-full'].includes(url.searchParams.get('sslmode')))throw Error('Remote disposable target requires explicit TLS sslmode');
if(confirmation!==`DISPOSABLE:${url.host}/${db}`)throw Error('Explicit isolated target confirmation required: DISPOSABLE:<host[:port]>/<database>');
// Pass connection through libpq environment, not command-line or printed receipt. libpq never expands
// a URI in PGDATABASE (it is taken as a literal database name), so the parts go in separate variables.
const env={PATH:process.env.PATH,HOME:process.env.HOME||'',PGHOST:url.hostname.replace(/^\[|\]$/g,''),PGPORT:url.port||'5432',PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:db,PGSSLMODE:url.searchParams.get('sslmode')||'prefer',PGCONNECT_TIMEOUT:'10',PGAPPNAME:'wkys-isolated-acceptance',PGOPTIONS:'-c statement_timeout=120000 -c lock_timeout=10000',LC_ALL:'C'};
const run=(args)=>spawnSync('psql',['-X','--no-password','-v','ON_ERROR_STOP=1',...args],{env,encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024});
const query=(sql)=>{const r=run(['-At','-c',sql]);if(r.status!==0||r.error)throw Error(`Database preflight failed: ${r.error?.code||r.status}; verify isolated configuration`);return r.stdout.trim();};
if(query('select current_database()')!==db)throw Error('Database identity mismatch');
if(query("select count(*) from pg_roles where rolname in ('anon','authenticated','service_role')")!=='3'||query("select to_regclass('auth.users') is not null and to_regclass('storage.buckets') is not null")!=='t')throw Error('Supabase auth/storage and role schemas required');
if(mode==='--clean'&&query("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'spry\\_%' escape '\\'")!=='0')throw Error('Clean migration target already contains WKYS objects; use a new disposable database');
const sha=x=>createHash('sha256').update(x).digest('hex');
function execute(file,kind,before=[]){
 const path='supabase/'+file;const bytes=readFileSync(path);const sql=bytes.toString();
 if(kind==='rollback'&&(!/^begin;/mi.test(sql)||!/^rollback;\s*$/i.test(sql.trim().split('\n').at(-1))))throw Error('Non-rollback fixture rejected: '+file);
 const r=run([...before,'-f',path]);
 const receipt={file,kind,sha256:sha(bytes),status:r.status===0&&!r.error?'passed':'failed',exitCode:r.status,error:r.error?.code||null,outputHash:sha(String(r.stdout||'')+String(r.stderr||''))};
 console.log(JSON.stringify(receipt));
 if(receipt.status!=='passed'){
  // SQL diagnostics only. Never print the DB URL or environment.
  console.error(String(r.stderr||'').replaceAll(connection,'[redacted]'));
  throw Error('Isolated acceptance stopped at '+file+'; discard failed clean DB or reconcile approved upgrade clone.');
 }
}
if(mode==='--clean')for(const file of migrations)execute(file,'migration');
if(query("select coalesce((select paused from public.spry_automation_settings where id),false) and not exists(select 1 from public.spry_automation_jobs where state='running')")!=='t')throw Error('Pause and drain isolated workers before fixtures');
// --configured: the --db-smoke fixtures again, each behind a seed that looks like the live database (same
// psql session, so the fixture's own rollback takes the seed with it).
const configured=mode==='--configured';
for(const file of configured?dbSmokeFixtures:smokeFixtures)execute(file,'rollback',configured?['-f','scripts/db-smoke/seed-like-live.sql']:[]);
if(configured&&query("select count(*) from auth.users where email='seeded-owner@example.invalid'")!=='0')throw Error('The configured-database seed was not rolled back');
console.log(JSON.stringify({status:'passed',scope:configured?'--db-smoke fixtures on a database seeded like a configured one; rolled back':'isolated SQL migration/rollback fixtures only',mode,concurrency:'not_run',provider:'not_run',release:'not_authorized'}));
