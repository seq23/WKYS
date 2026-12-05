import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {baseMigrations,additiveMigrations,smokeFixtures} from './activation/acceptance-inventory.mjs';
const migrations=[...baseMigrations,...additiveMigrations.map(([,f])=>f)];
assert.equal(new Set(migrations).size,migrations.length);
assert.equal(new Set(smokeFixtures).size,smokeFixtures.length);
assert.deepEqual([...smokeFixtures].sort(),readdirSync('supabase').filter(f=>f.endsWith('-smoke.sql')).sort());
for(const f of migrations)assert.ok(readFileSync('supabase/'+f).length);
for(const f of smokeFixtures){const sql=readFileSync('supabase/'+f,'utf8');assert.match(sql,/^begin;/mi);assert.match(sql,/rollback;\s*$/i);}
const run=(args,env={})=>spawnSync(process.execPath,args,{encoding:'utf8',env:{PATH:process.env.PATH,...env}});
const plan=run(['scripts/stage-a-db-acceptance.mjs','--plan']);assert.equal(plan.status,0);assert.deepEqual(JSON.parse(plan.stdout),{migrations,rollbackFixtures:smokeFixtures,productionAllowed:false});
for(const env of [{},{WKYS_ACCEPTANCE_DB_URL:'postgres://u:p@db.lbjpyzdeialdzookrcyy.supabase.co/postgres?sslmode=require',WKYS_ACCEPTANCE_DB_CONFIRM:'DISPOSABLE:db.lbjpyzdeialdzookrcyy.supabase.co/postgres'},{WKYS_ACCEPTANCE_DB_URL:'postgres://u:p@127.0.0.1/postgres'}]){const r=run(['scripts/stage-a-db-acceptance.mjs','--clean'],env);assert.notEqual(r.status,0);assert.match(r.stderr,/Explicit|Unsafe/);}
const payload=run(['scripts/refresh-launch-smoke.mjs','--check']);assert.equal(payload.status,0,payload.stderr);
console.log(`P0 acceptance inventory: ${migrations.length} migrations, ${smokeFixtures.length} rollback fixtures, unsafe target rejection and canonical payload checks passed.`);
