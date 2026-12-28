// Release gates for switching on payments, signing and email (her ruling 5 Dec 2026). No network, no vault:
// a fake fetch stands in for GitHub, Supabase, Cloudflare and SignWell; a fake `gh` records what would run.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync,cpSync,chmodSync} from 'node:fs';
import {dbSmokeFixtures} from './activation/acceptance-inventory.mjs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {classify,parseAuthorization,verifyLaunchAuthorization,ciGreen,authorizationLine,GateError} from './activation/release-gates.mjs';
import {schemaProbeSQL} from './activation/acceptance-inventory.mjs';
import {verifyStripe} from '../server/funnel.mjs';
import {createHmac} from 'node:crypto';

const SHA='a'.repeat(40),OTHER='b'.repeat(40);
const run=(over={})=>({head_sha:SHA,path:'.github/workflows/ci.yml',status:'completed',conclusion:'success',created_at:'2026-12-05T10:00:00Z',run_attempt:1,...over});
const fakeGitHub=({main=SHA,runs=[run()],fail}={})=>async url=>{if(fail==='throw')throw new TypeError('fetch failed');if(fail)return new Response('no',{status:fail});const u=new URL(url);if(u.pathname==='/repos/seq23/WKYS/commits/main')return Response.json({sha:main});if(u.pathname==='/repos/seq23/WKYS/actions/workflows/ci.yml/runs'){assert.equal(u.searchParams.get('head_sha'),SHA);return Response.json({workflow_runs:runs});}throw Error('UNEXPECTED '+url);};
const refused=async(promise,code)=>{await assert.rejects(promise,e=>e instanceof GateError&&e.code===code,code);};
const ok={line:authorizationLine(SHA),localHead:SHA,dirty:false};

// 1. Which flags need what.
assert.deepEqual(classify(['--apply','--configure','--enable-checkout','--sandbox-receipt=cs_test_x','--enable-signing','--deploy']).launch,['--configure','--enable-checkout','--sandbox-receipt=cs_test_x','--enable-signing','--deploy']);
assert.deepEqual(classify(['--apply','--enable-fulfillment','--configure-blueprint-models']).blueprint,['--enable-fulfillment','--configure-blueprint-models']);
assert.deepEqual(classify(['--apply','--disable-checkout','--disable-signing']),{launch:[],blueprint:[],rollback:['--disable-checkout','--disable-signing']});

// 2. Her line: exact text only. The old P0 form, another repo or scope, a short or uppercase sha, a stray space all refuse.
assert.equal(parseAuthorization(`AUTHORIZE seq23/WKYS@${SHA} LIVE payments signing email`),SHA);
for(const bad of [undefined,'',`AUTHORIZE seq23/WKYS:${SHA}`,`AUTHORIZE seq23/WKYS@${SHA} LIVE payments signing email `,`AUTHORIZE seq23/WKYS@${SHA.toUpperCase()} LIVE payments signing email`,`AUTHORIZE seq23/WKYS@${SHA.slice(0,12)} LIVE payments signing email`,`AUTHORIZE seq23/boss-os@${SHA} LIVE payments signing email`,`AUTHORIZE seq23/WKYS@${SHA} LIVE payments signing email blueprints`,`AUTHORIZE seq23/WKYS@${SHA} LIVE payments`])
 assert.throws(()=>parseAuthorization(bad),e=>e.code==='OWNER_AUTHORIZATION_LINE_MISSING_OR_MALFORMED',String(bad));

// 3. Tied to the exact main commit, checked out here, clean, with green CI.
assert.deepEqual(await verifyLaunchAuthorization({...ok,fetchImpl:fakeGitHub()}),{sha:SHA});
await refused(verifyLaunchAuthorization({...ok,localHead:OTHER,fetchImpl:fakeGitHub()}),'AUTHORIZED_COMMIT_NOT_CHECKED_OUT');
await refused(verifyLaunchAuthorization({...ok,dirty:true,fetchImpl:fakeGitHub()}),'CHECKOUT_HAS_UNCOMMITTED_CHANGES');
await refused(verifyLaunchAuthorization({...ok,dirty:undefined,fetchImpl:fakeGitHub()}),'CHECKOUT_HAS_UNCOMMITTED_CHANGES');
await refused(verifyLaunchAuthorization({...ok,fetchImpl:fakeGitHub({main:OTHER})}),'AUTHORIZATION_NOT_FOR_CURRENT_MAIN');
for(const runs of [[],[run({conclusion:'failure'})],[run({status:'in_progress',conclusion:null})],[run({conclusion:'cancelled'})],[run({path:'.github/workflows/deploy.yml'})],[run({head_sha:OTHER})],[run(),run({conclusion:'failure',created_at:'2026-12-05T11:00:00Z'})]])
 await refused(verifyLaunchAuthorization({...ok,fetchImpl:fakeGitHub({runs})}),'CI_NOT_GREEN_ON_AUTHORIZED_COMMIT');
assert.equal(ciGreen({workflow_runs:[run({conclusion:'failure'}),run({created_at:'2026-12-05T11:00:00Z'})]},SHA),true,'a newer green re-run counts');
// A failed read is unverified, never a pass.
await refused(verifyLaunchAuthorization({...ok,fetchImpl:fakeGitHub({fail:'throw'})}),'AUTHORIZATION_UNVERIFIED_GITHUB_UNREACHABLE');
await refused(verifyLaunchAuthorization({...ok,fetchImpl:fakeGitHub({fail:403})}),'AUTHORIZATION_UNVERIFIED_GITHUB_HTTP_403');
await refused(verifyLaunchAuthorization({...ok,fetchImpl:async()=>new Response('not json')}),'AUTHORIZATION_UNVERIFIED_GITHUB_BAD_JSON');

// 4. The real script, run from a clean throwaway commit of this working tree (so the checked-out-commit rule is real).
const dir=mkdtempSync(join(tmpdir(),'wkys-gates-')),repo=join(dir,'repo'),log=join(dir,'calls.jsonl'),ghLog=join(dir,'gh.jsonl'),state=join(dir,'pages.json');
try{
 for(const d of ['scripts','server','site','supabase','assets','data','package.json'])cpSync(resolve(d),join(repo,d),{recursive:true});
 const git=(...a)=>{const r=spawnSync('git',['-c','user.email=test@example.invalid','-c','user.name=test',...a],{cwd:repo,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
 git('init','-q');git('add','-A');git('commit','-qm','fixture');const HEAD=git('rev-parse','HEAD');
 const probe=Object.fromEntries([...schemaProbeSQL.matchAll(/ as ([a-z0-9_]+)/g)].map(m=>[m[1],true]));
 const mock=join(dir,'mock.mjs');
 writeFileSync(mock,`import {appendFileSync,readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
const SMOKES=new Map(readdirSync('supabase').filter(f=>f.endsWith('-smoke.sql')).map(f=>[readFileSync('supabase/'+f,'utf8'),f]));
const E=process.env,LOG=${JSON.stringify(log)},STATE=${JSON.stringify(state)},PROBE=${JSON.stringify(probe)};
const vars=()=>existsSync(STATE)?JSON.parse(readFileSync(STATE,'utf8')):JSON.parse(E.TEST_PAGES_ENV||'{}');
globalThis.fetch=async(url,o={})=>{const u=new URL(url),p=u.pathname,m=o.method||'GET',data=x=>Response.json(x);appendFileSync(LOG,JSON.stringify({host:u.hostname,p,m,body:typeof o.body==='string'?o.body:null})+'\\n');
 if(u.hostname==='api.github.com'){if(p.endsWith('/commits/main'))return data({sha:E.TEST_MAIN_SHA});if(p.endsWith('/ci.yml/runs'))return data({workflow_runs:[{head_sha:E.TEST_MAIN_SHA,path:'.github/workflows/ci.yml',status:'completed',conclusion:E.TEST_CI||'success',created_at:'2026-12-05T10:00:00Z',run_attempt:1}]});}
 if(u.hostname==='api.supabase.com'){if(p==='/v1/projects')return data([{name:'WKYS',id:'lbjpyzdeialdzookrcyy'}]);if(p.endsWith('/config/auth'))return data({smtp_host:'smtp.resend.com',smtp_admin_email:'support@wekeepyouspry.com'});if(p.endsWith('/api-keys'))return data([{name:'publishable',api_key:'sb_publishable_mock'},{name:'service_role',api_key:'service-role-fixture'}]);
  if(p.endsWith('/database/query')){const q=JSON.parse(o.body).query;if(SMOKES.has(q)){appendFileSync(E.TEST_SMOKE_LOG,SMOKES.get(q)+'\\n');return SMOKES.get(q)===E.TEST_SMOKE_FAIL?new Response(E.TEST_SMOKE_BODY,{status:400}):data([]);}if(q.includes('to_regclass'))return data([PROBE]);if(q.includes("kind='implementation'"))return data([{implementation:Number(E.TEST_PUBLISHED||0)}]);if(q.startsWith('select user_id from public.spry_founders'))return data(JSON.parse(E.TEST_FOUNDERS||'[{"user_id":"11111111-1111-4111-8111-111111111111"}]'));if(q.includes('as latest_hash'))return data(JSON.parse(E.TEST_LATEST||'[{"version":1,"latest_hash":"v1hash"}]'));if(q.includes('as readback_ok'))return data(JSON.parse(E.TEST_READBACK||'[]'));if(q.includes("select kind,version from public.spry_agreement_templates"))return data(JSON.parse(E.TEST_EXISTING||'[]'));if(q.startsWith('insert into public.spry_agreement_templates')||q.startsWith('update public.spry_commercial_settings'))return data([]);if(q.includes('as agreements from public.spry_commercial_settings'))return data([{checkout_terms_required:true,agreements:2}]);if(q.includes('from storage.buckets'))return data([{public:false}]);if(q.startsWith('insert into storage.buckets'))return data([]);if(q.startsWith('select checkout_terms_required, (select count(*)'))return data([JSON.parse(E.TEST_TERMS||'{"checkout_terms_required":false,"agreements":0,"tests":0}')]);if(q.includes('as rls'))return data([{rls:7,functions:5}]);if(q.includes('launch_rls'))return data([{launch_rls:6,launch_functions:3}]);}}
 if(u.hostname==='api.cloudflare.com'&&p.endsWith('/pages/projects/wkys')){if(m==='PATCH'){const cur=vars();for(const [k,v] of Object.entries(JSON.parse(o.body).deployment_configs.production.env_vars))cur[k]=v.type==='secret_text'?{type:'secret_text'}:{type:'plain_text',value:v.value};writeFileSync(STATE,JSON.stringify(cur));}return data({success:true,result:{name:'wkys',subdomain:'wkys-ejt.pages.dev',production_branch:'main',deployment_configs:{production:{env_vars:vars()}}}});}
 if(u.hostname==='api.resend.com'){if(p==='/domains')return data({data:[{name:'wekeepyouspry.com',id:'domain'}]});if(p==='/domains/domain')return data({status:'verified',id:'domain'});}
 if(u.hostname==='api.stripe.com'&&p==='/v1/account')return data({id:o.headers?.Authorization?.includes('rk_live_')?'acct_live_fixture':'acct_mock',charges_enabled:true});
 if(u.hostname==='api.anthropic.com'&&p.startsWith('/v1/models/'))return E.TEST_WRITER==='missing'?new Response('{}',{status:404}):data({id:p.slice(11)});
 if(u.hostname==='generativelanguage.googleapis.com'&&p.startsWith('/v1beta/models/'))return data({name:'models/'+p.slice(15)});
 if(u.hostname==='www.signwell.com'&&p==='/api/v1/me')return E.TEST_SIGNWELL==='reject'?new Response('{}',{status:401}):data({id:'mock-account'});
 throw Error('UNEXPECTED_REQUEST '+m+' '+url);};`);
 const fakeGh=join(dir,'gh.mjs');
 writeFileSync(fakeGh,`#!/usr/bin/env node\nimport {appendFileSync} from 'node:fs';const a=process.argv.slice(2);appendFileSync(${JSON.stringify(ghLog)},JSON.stringify(a)+'\\n');if(a[0]==='variable'&&a[1]==='get')process.stdout.write(a[2]==='SPRY_ACCEPTED_RELEASE_SHA'?(process.env.TEST_ACCEPTED||''):'true');`);
 chmodSync(fakeGh,0o755);
 const jsonl=f=>existsSync(f)?readFileSync(f,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)):[];
 const go=(args,env={})=>{for(const f of [log,ghLog,state])rmSync(f,{force:true});const r=spawnSync(process.execPath,['--import',mock,'scripts/activation/shared-wkys.mjs',...args],{cwd:repo,encoding:'utf8',env:{PATH:process.env.PATH,HOME:process.env.HOME||'',SPRY_ACTIVATE_VAULTED:'1',SPRY_GH_BIN:fakeGh,SUPABASE_WKYS_ACCESS_TOKEN:'fake',CLOUDFLARE_WKYS_API_TOKEN:'fake',CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),RESEND_WKYS_API_KEY:'fake',STRIPE_WKYS_TEST_SECRET_KEY:'sk_test_mock',SIGNWELL_WKYS_API_KEY:'signwell-live-key-fixture-0001',TEST_MAIN_SHA:HEAD,...env}});return {...r,out:r.stdout+r.stderr,calls:jsonl(log),gh:jsonl(ghLog)};};
 const writes=r=>r.calls.filter(c=>c.m!=='GET'&&!(c.host==='api.supabase.com'&&!/^\s*(insert|update|delete)/i.test(JSON.parse(c.body||'{}').query||'')));

 // --db-smoke: it runs exactly the files CI runs on a configured database, and a failure names the file
 // and repeats the database's first line, never an address or a key.
 {const ran=join(dir,'ran.txt');
  const smokeRun=(file='',body='')=>{writeFileSync(ran,'');const r=go(['--apply','--db-smoke'],{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD),TEST_SMOKE_LOG:ran,TEST_SMOKE_FAIL:file,TEST_SMOKE_BODY:body});
   return {...r,line:r.stdout.split('\n').find(x=>x.startsWith('Transactional database smoke: ')),files:readFileSync(ran,'utf8').split('\n').filter(Boolean)};};
  const ok=smokeRun();assert.equal(ok.line,'Transactional database smoke: ROLLBACK_TESTS_PASSED',ok.out);assert.deepEqual(ok.files,dbSmokeFixtures);
  const key='a1'.repeat(32),bad=smokeRun('launch-smoke.sql',JSON.stringify({message:`Failed to run sql query: ERROR:  P0001: owner authorization required for someone@example.invalid key ${key}\nDETAIL: a second line with row values`}));
  assert.equal(bad.line,'Transactional database smoke: BLOCKED DB_SMOKE_FAILED supabase/launch-smoke.sql: Failed to run sql query: ERROR:  P0001: owner authorization required for [email] key [long value]',bad.out);
  assert.equal(bad.status,1);assert.doesNotMatch(bad.out,/someone@|second line/);assert.ok(!bad.out.includes(key));assert.deepEqual(bad.files,dbSmokeFixtures.slice(0,3),'nothing runs after the failed file');
  assert.equal(smokeRun('commercial-smoke.sql','upstream unavailable').line,'Transactional database smoke: BLOCKED DB_SMOKE_FAILED supabase/commercial-smoke.sql: upstream unavailable');
  assert.equal(smokeRun('p0-fulfillment-smoke.sql','').line,'Transactional database smoke: BLOCKED DB_SMOKE_FAILED supabase/p0-fulfillment-smoke.sql: HTTP_400');}

 // Launch flags with no line, the old P0 line, a line for another commit, or red CI: refused before any provider call.
 for(const [env,code] of [[{},'OWNER_AUTHORIZATION_LINE_MISSING_OR_MALFORMED'],[{SPRY_P0_RELEASE_AUTHORIZATION:'AUTHORIZE seq23/WKYS:'+'c'.repeat(64)},'OWNER_AUTHORIZATION_LINE_MISSING_OR_MALFORMED'],[{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(OTHER)},'AUTHORIZED_COMMIT_NOT_CHECKED_OUT'],[{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD),TEST_CI:'failure'},'CI_NOT_GREEN_ON_AUTHORIZED_COMMIT'],[{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD),TEST_MAIN_SHA:OTHER},'AUTHORIZATION_NOT_FOR_CURRENT_MAIN']]){
  for(const flag of ['--enable-checkout','--enable-signing','--configure-live-payments','--deploy']){const r=go(['--apply',flag],env);assert.equal(r.status,2,flag+' '+code+'\n'+r.out);assert.match(r.stderr,new RegExp('OWNER_AUTHORIZATION_REQUIRED '+code));assert.deepEqual(r.calls.filter(c=>c.host!=='api.github.com'),[],'no provider call before the gate');assert.deepEqual(r.gh,[]);}}
 // Her launch line never opens the Blueprint-report or booking features: they need the Blueprint proof and her Blueprint line.
 for(const flag of ['--enable-fulfillment','--configure-blueprint-models']){const r=go(['--apply',flag],{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD)});assert.equal(r.status,2,r.out);assert.match(r.stderr,/BLUEPRINT_PROOF_REQUIRED BLUEPRINT_PROOF_ARGS_MISSING/);assert.deepEqual(r.calls,[]);}
 // The Blueprint gate (her words 19 Dec 2026: "change the gate"): the all-11 simulation on this exact commit, 5+ buyer types
 // with a real Blueprint that passed and printed, then her Blueprint line for this commit with green CI. Each missing piece
 // is refused before any provider call.
 {const ALL=['buyer-solo','buyer-owner','buyer-multi-venture','buyer-functional','buyer-ai-leader','buyer-pe','buyer-champion','buyer-individual','buyer-combined','buyer-division','buyer-technology'];
  const sim=(sha,passed=ALL,gaps=[])=>{const f=join(dir,'sim-'+Math.random().toString(36).slice(2)+'.json');writeFileSync(f,JSON.stringify({wkys_sha:sha,passed,gaps}));return f;};
  const realDir=(buyers,{pdf=true,status='pass',replay=false}={})=>{const d=mkdtempSync(join(dir,'real-'));for(const b of buyers){mkdirSync(join(d,b),{recursive:true});writeFileSync(join(d,b,'result.json'),JSON.stringify({buyer:b,status}));if(pdf)writeFileSync(join(d,b,'SPRY-AI-Blueprint.pdf'),'%PDF');}if(replay)writeFileSync(join(d,'replay-report.json'),'{}');return d;};
  const five=realDir(ALL.slice(0,5)),good=['--sim-evidence='+sim(HEAD),'--real-evidence='+five];
  const line={SPRY_P0_BLUEPRINT_AUTHORIZATION:'AUTHORIZE seq23/WKYS@'+HEAD+' BLUEPRINT reports',TEST_MAIN_SHA:HEAD};
  for(const [extra,code] of [[['--sim-evidence='+sim(OTHER),'--real-evidence='+five],'SIM11_NOT_FOR_CHECKED_OUT_COMMIT'],[['--sim-evidence='+sim(HEAD,ALL.slice(1)),'--real-evidence='+five],'SIM11_NOT_ALL_BUYER_TYPES'],
   [['--sim-evidence='+sim(HEAD),'--real-evidence='+realDir(ALL.slice(0,4))],'REAL_BLUEPRINTS_TOO_FEW'],[['--sim-evidence='+sim(HEAD),'--real-evidence='+realDir(ALL.slice(0,5),{pdf:false})],'REAL_BLUEPRINTS_TOO_FEW'],
   [['--sim-evidence='+sim(HEAD),'--real-evidence='+realDir(ALL.slice(0,5),{status:'refused'})],'REAL_BLUEPRINTS_TOO_FEW'],[['--sim-evidence='+sim(HEAD),'--real-evidence='+realDir(ALL.slice(0,5),{replay:true})],'REPLAY_IS_NOT_REAL_EVIDENCE'],
   [['--sim-evidence='+sim(HEAD,ALL,['no recorded reply for desk']),'--real-evidence='+five],'SIM11_CHECK_SKIPPED'],[['--sim-evidence='+sim(HEAD,ALL,null),'--real-evidence='+five],'SIM11_CHECK_SKIPPED'],
   [['--sim-evidence='+join(dir,'none.json'),'--real-evidence='+five],'SIM11_RECORD_MISSING']]){
   const r=go(['--apply','--enable-fulfillment',...extra],line);assert.equal(r.status,2,code+'\n'+r.out);assert.match(r.stderr,new RegExp('BLUEPRINT_PROOF_REQUIRED '+code));assert.deepEqual(r.calls,[],code+': no call before the proof');}
  // Proof complete: her line decides, checked against GitHub only (no provider call before it passes).
  for(const [env,code] of [[{TEST_MAIN_SHA:HEAD},'OWNER_AUTHORIZATION_LINE_MISSING_OR_MALFORMED'],[{...line,SPRY_P0_BLUEPRINT_AUTHORIZATION:authorizationLine(HEAD)},'OWNER_AUTHORIZATION_LINE_MISSING_OR_MALFORMED'],
   [{...line,SPRY_P0_BLUEPRINT_AUTHORIZATION:'AUTHORIZE seq23/WKYS@'+OTHER+' BLUEPRINT reports'},'AUTHORIZED_COMMIT_NOT_CHECKED_OUT'],[{...line,TEST_CI:'failure'},'CI_NOT_GREEN_ON_AUTHORIZED_COMMIT']]){
   const r=go(['--apply','--enable-fulfillment',...good],env);assert.equal(r.status,2,code+'\n'+r.out);assert.match(r.stderr,new RegExp('BLUEPRINT_AUTHORIZATION_REQUIRED '+code));assert.deepEqual(r.calls.filter(c=>c.host!=='api.github.com'),[],code);}
  const r=go(['--check','--enable-fulfillment',...good],line);assert.match(r.stdout,new RegExp('Blueprint authorization: PASS '+HEAD+'; simulated 11 buyer types; real Blueprints: '+ALL.slice(0,5).sort().join(', ')),r.out);
  console.log('Blueprint gate: simulation on this commit, 5 real Blueprints, her Blueprint line');}

 // SignWell live step: --check writes nothing and says signing stays closed until the implementation agreement is published.
 const live={SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD),TEST_PAGES_ENV:JSON.stringify({SPRY_COMMERCIAL_ENABLED:{type:'plain_text',value:'true'}})};
 let r=go(['--check','--enable-signing'],live);
 assert.equal(r.status,0,r.out);assert.match(r.stdout,/Owner authorization: PASS/);assert.match(r.stdout,/Enable live SignWell signing: WOULD_CONFIGURE_LIVE_SIGNING_TEST_MODE_FALSE_CLOSED_UNTIL_IMPLEMENTATION_AGREEMENT_PUBLISHED/);assert.deepEqual(writes(r),[]);assert.doesNotMatch(r.out,/signwell-live-key-fixture/);
 r=go(['--check','--enable-signing'],{...live,TEST_SIGNWELL:'reject'});assert.equal(r.status,1);assert.match(r.stdout,/Enable live SignWell signing: BLOCKED SIGNWELL_KEY_REJECTED_OR_UNREACHABLE/);
 r=go(['--check','--enable-signing'],{TEST_PAGES_ENV:live.TEST_PAGES_ENV});assert.equal(r.status,1,'check is red until her line is in the vault');assert.match(r.stdout,/Owner authorization: BLOCKED OWNER_AUTHORIZATION_LINE_MISSING_OR_MALFORMED/);
 // --apply: TEST_MODE=false, the key as a secret, archive private; approval follows the published agreement only.
 for(const [published,approved] of [['0','false'],['1','true']]){
  r=go(['--apply','--enable-signing'],{...live,TEST_PUBLISHED:published});assert.equal(r.status,0,r.out);
  const env=JSON.parse(readFileSync(state,'utf8'));
  assert.equal(env.SIGNWELL_WKYS_ENABLED.value,'true');assert.equal(env.SIGNWELL_WKYS_TEST_MODE.value,'false');assert.equal(env.SIGNWELL_WKYS_API_KEY.type,'secret_text');assert.equal(env.SIGNWELL_WKYS_IMPLEMENTATION_APPROVED.value,approved);assert.equal(env.SIGNWELL_WKYS_DAILY_DOCUMENT_LIMIT.value,'5');assert.equal(env.SPRY_SIGNATURE_ARCHIVE_BUCKET.value,'spry-signatures');
  const patch=r.calls.find(c=>c.m==='PATCH');assert.equal(JSON.parse(patch.body).deployment_configs.production.env_vars.SIGNWELL_WKYS_API_KEY.value,'signwell-live-key-fixture-0001');
  assert.ok(r.calls.some(c=>c.host==='api.supabase.com'&&/insert into storage\.buckets\(id,name,public[^)]*\) values\('spry-signatures','spry-signatures',false/.test(JSON.parse(c.body||'{}').query||'')));
  assert.doesNotMatch(r.out,/signwell-live-key-fixture/);}

 // Agreements v1 (her yes 5 Dec 2026): her line required; --check writes nothing; apply inserts exactly v1 of both, titled, with her approval and the counsel due date.
 r=go(['--apply','--publish-agreements'],{});assert.equal(r.status,2);assert.match(r.stderr,/OWNER_AUTHORIZATION_REQUIRED/);assert.deepEqual(r.calls.filter(c=>c.host!=='api.github.com'),[]);
 r=go(['--check','--publish-agreements'],{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD)});assert.equal(r.status,0,r.out);assert.match(r.stdout,/WOULD_PUBLISH_V1 SPRY AI Blueprint Agreement \+ SPRY AI Transformation Statement of Work/);assert.deepEqual(writes(r),[]);
 r=go(['--check','--publish-agreements'],{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD),TEST_EXISTING:'[{"kind":"assessment","version":1}]'});assert.equal(r.status,1);assert.match(r.stdout,/BLOCKED AGREEMENT_VERSION_EXISTS_REVIEW_REQUIRED/);
 r=go(['--check','--publish-agreements'],{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD),TEST_FOUNDERS:'[{"user_id":"11111111-1111-4111-8111-111111111111"},{"user_id":"22222222-2222-4222-8222-222222222222"}]'});assert.equal(r.status,1);assert.match(r.stdout,/BLOCKED FOUNDER_IDENTITY_AMBIGUOUS/);
 r=go(['--apply','--publish-agreements'],{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD)});assert.equal(r.status,0,r.out);assert.match(r.stdout,/PUBLISHED_V1_TERMS_REQUIRED_AT_CHECKOUT/);
 {const ins=JSON.parse(r.calls.find(c=>c.host==='api.supabase.com'&&JSON.parse(c.body||'{}').query?.startsWith('insert into public.spry_agreement_templates')).body).query;
  assert.match(ins,/\('assessment',1,\$wkys[0-9a-f]{12}\$SPRY AI Blueprint Agreement\n\nCONTRACTING ENTITY/);assert.match(ins,/\('implementation',1,\$wkys[0-9a-f]{12}\$SPRY AI Transformation Statement of Work\n\n/);
  assert.match(ins,/'11111111-1111-4111-8111-111111111111',\$wkys[0-9a-f]{12}\$Owner approval recorded 2026-12-05, owner's words: "YES"\. Counsel review pending, due 2027-01-04\./);assert.doesNotMatch(ins,/assessment(?!',1,)/i,'the $1,500 agreement text never says Assessment');
  assert.ok(r.calls.some(c=>c.host==='api.supabase.com'&&JSON.parse(c.body||'{}').query==='update public.spry_commercial_settings set checkout_terms_required=true where id'));}

 // The next Blueprint agreement version (POLICY_VERSION): added beside versions 1 and 2, never an edit.
 {const {commercialContractLibrary,POLICY_VERSION}=await import('../server/contract-library.mjs'),lib=commercialContractLibrary.find(d=>d.kind==='assessment'),nexthash=(await import('node:crypto')).createHash('sha256').update(lib.title+'\n\n'+lib.body,'utf8').digest('hex');
  const auth={SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD)},F='--publish-blueprint-agreement',esc=POLICY_VERSION.replace(/[-]/g,'\\-');
  r=go(['--apply',F],{});assert.equal(r.status,2);assert.match(r.stderr,/OWNER_AUTHORIZATION_REQUIRED/);
  r=go(['--check',F],auth);assert.equal(r.status,0,r.out);assert.match(r.stdout,new RegExp('WOULD_PUBLISH_V2 SPRY AI Blueprint Agreement \\(POLICY '+esc));assert.ok(!r.calls.some(c=>/^insert into public\.spry_agreement_templates/.test(JSON.parse(c.body||'{}').query||'')),'check writes nothing');
  r=go(['--check',F],{...auth,TEST_LATEST:'[{"version":2,"latest_hash":"v2hash"}]'});assert.equal(r.status,0,r.out);assert.match(r.stdout,/WOULD_PUBLISH_V3 /,'from v2 the next is v3');
  r=go(['--check',F],{...auth,TEST_LATEST:'[]'});assert.equal(r.status,1);assert.match(r.stdout,/BLOCKED AGREEMENT_V1_MISSING/);
  r=go(['--check',F],{...auth,TEST_LATEST:JSON.stringify([{version:3,latest_hash:nexthash}])});assert.equal(r.status,0,r.out);assert.match(r.stdout,/ALREADY_PUBLISHED_V3/);
  r=go(['--check',F],{...auth,TEST_LATEST:'[{"version":3,"latest_hash":"someoneelse"}]'});assert.equal(r.status,1);assert.match(r.stdout,/BLOCKED AGREEMENT_VERSION_CHANGED_REVIEW_REQUIRED/);
  // Policy v9 (her yes 23 Dec 2026, "Authorize v9"): a later version holding exactly the prior policy's text gets the next number; any other text still waits for review.
  {const {PRIOR_POLICY_VERSION}=await import('../server/contract-library.mjs'),priorhash=(await import('node:crypto')).createHash('sha256').update((lib.title+'\n\n'+lib.body).split(POLICY_VERSION).join(PRIOR_POLICY_VERSION),'utf8').digest('hex');
   r=go(['--check',F],{...auth,TEST_LATEST:JSON.stringify([{version:3,latest_hash:priorhash}])});assert.equal(r.status,0,r.out);assert.match(r.stdout,/WOULD_PUBLISH_V4 /,'from the prior policy at v3 the next is v4');}
  r=go(['--check',F],{...auth,TEST_LATEST:'[{"version":3,"latest_hash":"3992c2e7ec9b132b6b2043381356cf9b05fed12e5983cf20c542c370efafc0b4"}]'});assert.equal(r.status,0,r.out);assert.match(r.stdout,/WOULD_PUBLISH_V4 /,'over the live v3 (policy v5) text the next is v4');
  r=go(['--check',F],{...auth,TEST_LATEST:'[{"version":4,"latest_hash":"3992c2e7ec9b132b6b2043381356cf9b05fed12e5983cf20c542c370efafc0b4"}]'});assert.equal(r.status,1);assert.match(r.stdout,/BLOCKED AGREEMENT_VERSION_CHANGED_REVIEW_REQUIRED/,'the v3 text pin holds only at version 3');
  // Several founders (team access): the publisher is the founder who published the version it follows, never a guess.
  r=go(['--check',F],{...auth,TEST_LATEST:'[{"version":2,"latest_hash":"v2hash"}]'});assert.ok(r.calls.some(c=>(JSON.parse(c.body||'{}').query||'')==="select user_id from public.spry_founders where user_id=(select published_by from public.spry_agreement_templates where kind='assessment' and version=2)"),'publisher is the prior version\'s founder');
  r=go(['--check',F],{...auth,TEST_LATEST:'[{"version":2,"latest_hash":"v2hash"}]',TEST_FOUNDERS:'[{"user_id":"11111111-1111-4111-8111-111111111111"},{"user_id":"22222222-2222-4222-8222-222222222222"}]'});assert.equal(r.status,1);assert.match(r.stdout,/BLOCKED FOUNDER_IDENTITY_AMBIGUOUS/);
  // Each readback field on its own: a wrong version, a wrong hash, or a failed hash/counsel check is a failure.
  const v2={TEST_LATEST:'[{"version":2,"latest_hash":"v2hash"}]'};
  for(const bad of [{version:2,readback_hash:nexthash,readback_ok:true},{version:3,readback_hash:'v2hash',readback_ok:true},{version:3,readback_hash:nexthash,readback_ok:false}]){
   r=go(['--apply',F],{...auth,...v2,TEST_READBACK:JSON.stringify([bad])});assert.equal(r.status,1,JSON.stringify(bad));assert.match(r.stdout,/BLOCKED AGREEMENT_READBACK_FAILED/,'readback '+JSON.stringify(bad)+' is a failure');}
  r=go(['--apply',F],{...auth,...v2,TEST_READBACK:JSON.stringify([{version:3,readback_hash:nexthash,readback_ok:true}])});assert.equal(r.status,0,r.out);assert.match(r.stdout,/PUBLISHED_V3 SPRY AI Blueprint Agreement/);
  const ins=r.calls.map(c=>JSON.parse(c.body||'{}').query||'').filter(q=>q.startsWith('insert into public.spry_agreement_templates'));assert.equal(ins.length,1);
  assert.match(ins[0],/\('assessment',3,\$wkys[0-9a-f]{12}\$SPRY AI Blueprint Agreement\n\nCONTRACTING ENTITY[\s\S]*FREE REVISION\.[\s\S]*BLUEPRINT DATA AND DELETION\./);assert.doesNotMatch(ins[0],/'implementation'/,'the implementation agreement stays at v1');
  assert.match(ins[0],/owner's words: "launch a builder for these"\. Counsel review pending, due 2027-01-04\./);
  assert.ok(!r.calls.some(c=>/^(update|delete) public\.spry_agreement_templates/.test(JSON.parse(c.body||'{}').query||'')),'a published version is never edited');}
 // The runtime step writes no OpenAI key or model (gpt-4.1-mini retired, WKYS brain 4 Dec 2026); it writes the sealing secret for the Blueprint routes.
 r=go(['--apply','--configure'],{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD),OPENAI_API_KEY:'sk-openai-fixture-should-not-ship',SPRY_WKYS_AUTOMATION_TOKEN:'t'.repeat(64),SPRY_WKYS_PROVIDER_KEY_ENCRYPTION_SECRET:'e'.repeat(64),RESEND_SEND__WKYS:'re_send_fixture',FIRECRAWL_SEQ_API_KEY:'fc',BRAVE_SEARCH_API_KEY:'br'});
 assert.equal(r.status,0,r.out);{const cfg=JSON.parse(r.calls.find(c=>c.m==='PATCH').body).deployment_configs.production.env_vars;assert.ok(!('SPRY_AI_KEY' in cfg)&&!('SPRY_AI_MODEL' in cfg),Object.keys(cfg).join());assert.doesNotMatch(JSON.stringify(cfg),/gpt-4\.1|sk-openai-fixture/);assert.deepEqual(cfg.SPRY_PROVIDER_KEY_ENCRYPTION_SECRET,{type:'secret_text',value:'e'.repeat(64)});assert.equal(cfg.SPRY_CHECKOUT_ENABLED.value,'false');}
 assert.ok(!r.calls.some(c=>c.host==='api.openai.com'));
 // Blueprint routes (Blueprint feature gate): --check proves both models answer and the routes would be Opus 5.5 writer + Gemini Pro checker.
 const bp={BOSS_NOTIFY_TO:'owner@example.test',ANTHROPIC_WKYS_API_KEY:'sk-ant-fixture',GEMINI_WKYS_API_KEY:'gm-fixture',SPRY_WKYS_PROVIDER_KEY_ENCRYPTION_SECRET:'e'.repeat(64),TEST_PAGES_ENV:JSON.stringify({SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:{type:'secret_text'}})};
 r=go(['--check','--configure-blueprint-models'],bp);assert.equal(r.status,0,r.out);assert.match(r.stdout,/Blueprint AI models: PASS writer claude-opus-5-5, checker gemini-3\.1-pro-preview/);assert.match(r.stdout,/Configure Blueprint AI routes: WOULD_ROUTE_WRITER_claude-opus-5-5_CHECKER_gemini-3\.1-pro-preview_BUDGET_GENEROUS_URGENT_ALERT_SET/);assert.deepEqual(writes(r),[]);
 // No private inbox for the red URGENT alarm: the Blueprint routes are refused (Rule 0: a failure can never pass silently).
 {const {BOSS_NOTIFY_TO,...noInbox}=bp;r=go(['--check','--configure-blueprint-models'],noInbox);assert.equal(r.status,1);assert.match(r.stdout,/Configure Blueprint AI routes: BLOCKED URGENT_ALERT_RECIPIENT_MISSING_BOSS_NOTIFY_TO/);}
 r=go(['--check','--configure-blueprint-models'],{...bp,TEST_WRITER:'missing'});assert.equal(r.status,1);assert.match(r.stdout,/Blueprint AI models: BLOCKED WRITER_MODEL_NOT_AVAILABLE/);assert.match(r.stdout,/Configure Blueprint AI routes: BLOCKED DEPENDENCY_FAILED/);
 // Live checkout keeps its gates: published agreements + a paid sandbox receipt, and the vaulted live account id.
 const ck={SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD),STRIPE_WKYS_LIVE_RESTRICTED_KEY:'rk_live_fixture',STRIPE_WKYS_LIVE_ACCOUNT_ID:'acct_live_fixture',TEST_TERMS:'{"checkout_terms_required":true,"agreements":2,"tests":1,"revision":true}',TEST_PAGES_ENV:JSON.stringify(Object.fromEntries([['SPRY_COMMERCIAL_ENABLED','true'],['SPRY_AUTOMATION_ENABLED','true'],['SPRY_FUNNEL_ENABLED','true']].map(([k,v])=>[k,{type:'plain_text',value:v}]).concat([['SPRY_STRIPE_SECRET',{type:'secret_text'}],['SPRY_STRIPE_WEBHOOK_SECRET',{type:'secret_text'}]])))};
 r=go(['--check','--enable-checkout'],ck);assert.equal(r.status,0,r.out);assert.match(r.stdout,/Enable live checkout: WOULD_ENABLE_LIVE_CHECKOUT/);assert.deepEqual(writes(r),[]);
 for(const terms of ['{"checkout_terms_required":true,"agreements":1,"tests":1}','{"checkout_terms_required":false,"agreements":2,"tests":1}','{"checkout_terms_required":true,"agreements":2,"tests":0}']){r=go(['--check','--enable-checkout'],{...ck,TEST_TERMS:terms});assert.equal(r.status,1);assert.match(r.stdout,/Enable live checkout: BLOCKED TERMS_AND_SANDBOX_ACCEPTANCE_REQUIRED/,terms);}
 // Checkout never opens while buyers would accept Blueprint agreement v1 (no free revision) against a policy that promises it.
 r=go(['--check','--enable-checkout'],{...ck,TEST_TERMS:'{"checkout_terms_required":true,"agreements":2,"tests":1,"revision":false}'});assert.equal(r.status,1);assert.match(r.stdout,/Enable live checkout: BLOCKED BLUEPRINT_AGREEMENT_V2_REQUIRED/);
 r=go(['--check','--enable-checkout'],{...ck,STRIPE_WKYS_LIVE_ACCOUNT_ID:'acct_other'});assert.equal(r.status,1);assert.match(r.stdout,/Enable live checkout: BLOCKED LIVE_ACCOUNT_NOT_APPROVED/);
 r=go(['--check','--enable-checkout'],{...ck,STRIPE_WKYS_LIVE_RESTRICTED_KEY:'rk_test_fixture'});assert.equal(r.status,1);assert.match(r.stdout,/Enable live checkout: BLOCKED MISSING_WKYS_LIVE_STRIPE/);
 // Rollback: no authorization; --check only reads; --apply writes the off switches and redeploys the accepted main.
 const on={TEST_ACCEPTED:HEAD,TEST_PAGES_ENV:JSON.stringify({SPRY_CHECKOUT_ENABLED:{type:'plain_text',value:'true'},SIGNWELL_WKYS_ENABLED:{type:'plain_text',value:'true'}})};
 r=go(['--check','--disable-checkout','--disable-signing'],on);
 assert.equal(r.status,0,r.out);assert.match(r.stdout,/Disable live checkout: WOULD_DISABLE \(now ON\)/);assert.match(r.stdout,/Disable live signing: WOULD_DISABLE \(now ON\)/);assert.match(r.stdout,new RegExp('Rollback redeploy: WOULD_REDEPLOY_ACCEPTED_MAIN '+HEAD));
 assert.deepEqual(writes(r),[]);assert.ok(r.gh.every(a=>a[0]==='variable'&&a[1]==='get'),'check runs only reads: '+JSON.stringify(r.gh));
 r=go(['--apply','--disable-checkout','--disable-signing'],on);
 assert.equal(r.status,0,r.out);const after=JSON.parse(readFileSync(state,'utf8'));assert.equal(after.SPRY_CHECKOUT_ENABLED.value,'false');assert.equal(after.SPRY_CHECKOUT_ROTATION_ENABLED.value,'false');assert.equal(after.SIGNWELL_WKYS_ENABLED.value,'false');
 assert.deepEqual(r.gh.at(-1),['workflow','run','deploy.yml','-R','seq23/WKYS','--ref','main']);assert.ok(!r.gh.some(a=>a[1]==='set'),'a rollback never accepts a new commit');
 // A rollback whose accepted commit is no longer main cannot redeploy: it says so (exit 1), never "done".
 r=go(['--apply','--disable-checkout'],{...on,TEST_ACCEPTED:OTHER});assert.equal(r.status,1);assert.match(r.stdout,/Disable live checkout: DISABLED_IN_PAGES_ENV \(was ON\)/);assert.match(r.stdout,/Rollback redeploy: BLOCKED REDEPLOY_NEEDS_ACCEPTED_MAIN/);assert.ok(!r.gh.some(a=>a[0]==='workflow'));

 // --deploy accepts exactly her authorized commit for the launch scope, then dispatches the deploy.
 r=go(['--apply','--deploy'],{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD)});
 assert.equal(r.status,0,r.out);assert.deepEqual(r.gh,[['variable','set','SPRY_ACCEPTED_RELEASE_SHA','-R','seq23/WKYS','--body',HEAD],['variable','set','SPRY_FUNNEL_RELEASE_APPROVED','-R','seq23/WKYS','--body','true'],['variable','set','SPRY_RELEASE_SCOPE','-R','seq23/WKYS','--body','launch'],['workflow','run','deploy.yml','-R','seq23/WKYS','--ref','main']]);

 // Uncommitted change in the checkout = not the authorized code.
 writeFileSync(join(repo,'scripts/activation/release-gates.mjs'),readFileSync(join(repo,'scripts/activation/release-gates.mjs'),'utf8')+'\n// edit\n');
 r=go(['--apply','--deploy'],{SPRY_P0_RELEASE_AUTHORIZATION:authorizationLine(HEAD)});assert.equal(r.status,2);assert.match(r.stderr,/CHECKOUT_HAS_UNCOMMITTED_CHANGES/);assert.deepEqual(r.gh,[]);
}finally{rmSync(dir,{recursive:true,force:true});}

// 5. The deploy workflow's Stage A gate: launch scope needs the accepted commit; anything else keeps the 15-item attestation.
const stage=(env)=>spawnSync(process.execPath,['scripts/stage-a-release-gate.mjs'],{encoding:'utf8',env:{PATH:process.env.PATH,...env}});
const head=spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).stdout.trim();
assert.equal(stage({SPRY_RELEASE_SCOPE:'launch',SPRY_ACCEPTED_RELEASE_SHA:head}).status,0);
assert.notEqual(stage({SPRY_RELEASE_SCOPE:'launch',SPRY_ACCEPTED_RELEASE_SHA:OTHER}).status,0);
assert.notEqual(stage({SPRY_RELEASE_SCOPE:'launch'}).status,0);
for(const scope of [undefined,'','blueprint','LAUNCH','launch ']){const r=stage(scope===undefined?{SPRY_ACCEPTED_RELEASE_SHA:head}:{SPRY_RELEASE_SCOPE:scope,SPRY_ACCEPTED_RELEASE_SHA:head});assert.notEqual(r.status,0,String(scope));assert.match(r.stderr,/A12_ATTESTATION_REQUIRED/);}

// 6. The runtime step no longer writes OpenAI gpt-4.1-mini; Blueprints route to Claude Opus 5.5 (writer) and Gemini Pro (checker).
const src=readFileSync('scripts/activation/shared-wkys.mjs','utf8');
assert.doesNotMatch(src,/SPRY_AI_KEY:|SPRY_AI_MODEL:|OPENAI_API_KEY|'gpt-4\.1-mini'/);
assert.match(src,/WRITER=\{provider:'anthropic',model:'claude-opus-5-5'/);assert.match(src,/CHECKER=\{provider:'gemini',model:'gemini-3\.1-pro-preview'/);
// 7. Signed webhooks (kept): a fresh timestamp with a wrong, foreign-secret or missing v1 signature is refused; only the real HMAC passes.
{const secret='whsec_fixture_live',raw=JSON.stringify({id:'evt_1',livemode:true,type:'checkout.session.completed'}),ts=String(Math.floor(Date.now()/1000));
 const sig=(k,t=ts)=>createHmac('sha256',k).update(t+'.'+raw).digest('hex');
 assert.equal((await verifyStripe(raw,`t=${ts},v1=${sig(secret)}`,secret)).id,'evt_1');
 for(const h of [`t=${ts},v1=${sig('whsec_attacker')}`,`t=${ts},v1=${'0'.repeat(64)}`,`t=${ts}`,`t=${ts},v0=${sig(secret)}`,`t=${String(Number(ts)+1)},v1=${sig(secret)}`,''])
  await assert.rejects(verifyStripe(raw,h,secret),{status:400},h);
 await assert.rejects(verifyStripe(raw,`t=${ts},v1=${sig(secret)}`,''),{status:400});}
console.log('Release gates passed: launch line tied to exact main + green CI; Blueprint/booking need the 11-buyer simulation on this commit, 5 real Blueprints and her Blueprint line; SignWell live with TEST_MODE=false; rollback needs no line; Stage A scoped; forged Stripe signatures refused.');
