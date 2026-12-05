// The SignWell test-mode override flips production's money check (test_mode must be false) on the
// throwaway acceptance database only. This guard fails the build if anything other than that local
// harness names the override: a migration, the migration inventory, a deploy or activation script,
// the build, or the running app (server/, functions/).
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const name='signwell-test-mode-override';
const file='scripts/e2e/'+name+'.sql';
const allowed=new Set(['scripts/p0-local-payment-acceptance.mjs','.github/workflows/ci.yml','scripts/e2e-override-guard-test.mjs',file]);

assert.ok(existsSync(resolve(root,file)),'override file missing');
const tracked=execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
assert.ok(tracked.length>100,'git listed too few files to judge ('+tracked.length+')');
assert.ok(!tracked.some(f=>f.startsWith('supabase/')&&f.includes(name)),'override must never live under supabase/');
const offenders=[];
for(const f of tracked){
 if(allowed.has(f)||!existsSync(resolve(root,f)))continue;
 let text;try{text=readFileSync(resolve(root,f),'utf8');}catch{continue;}
 if(text.includes(name))offenders.push(f);
}
assert.deepEqual(offenders,[],'only the local acceptance harness may reference '+file+'; found in: '+offenders.join(', '));

// Not vacuous: the harness really applies it, after the disposable marker exists.
const harness=readFileSync(resolve(root,'scripts/p0-local-payment-acceptance.mjs'),'utf8');
const applied=harness.indexOf("'scripts/e2e/"+name+".sql'"),marker=harness.indexOf('create table public.spry_acceptance_boundary');
assert.ok(marker>0&&applied>marker,'harness must apply the override after creating the disposable marker');

// The override refuses any database without the disposable marker, and refuses to change nothing.
const sql=readFileSync(resolve(root,file),'utf8');
assert.match(sql,/if to_regclass\('public\.spry_acceptance_boundary'\) is null then\s+raise exception 'E2E_OVERRIDE_REFUSED/);
assert.match(sql,/if not exists\(select 1 from public\.spry_acceptance_boundary\) then\s+raise exception 'E2E_OVERRIDE_REFUSED/);
assert.match(sql,/E2E_OVERRIDE_NOOP/);
assert.match(sql,/E2E_OVERRIDE_INCOMPLETE/);

// Production's money functions still demand test_mode=false (byte-for-byte; the override is never a migration).
for(const f of ['lean-direct-payment.sql','acceptance-function-repairs.sql','p4-partnership-payment.sql'])
 assert.ok(readFileSync(resolve(root,'supabase',f),'utf8').includes("'test_mode'"),'expected the live test_mode check in supabase/'+f);
assert.ok(!tracked.filter(f=>f.startsWith('supabase/')).some(f=>/'test_mode'\s*(=|is distinct from)\s*'true'::jsonb/.test(readFileSync(resolve(root,f),'utf8'))),'a migration accepts test_mode=true');
console.log('e2e override guard: ok ('+tracked.length+' files scanned)');
