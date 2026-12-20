// A Blueprint draft is held by NO PROGRESS, not by minutes (supabase/blueprint-writer-progress.sql, her ask 20 Dec 2026).
// No database here, so this pins the shape CI's disposable database proves with supabase/blueprint-writer-resume-smoke.sql:
// the pause function holds only when the run saved no new step (or at the 20-pause guard), the 60-minute test is gone,
// and the per-Blueprint spend worst case is still computed from call caps, never from minutes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';
import {worstCase,planCeilingUsd} from '../server/blueprint-spend.mjs';
import {JOB_CALLS_MAX} from '../server/blueprint-limits.mjs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const sql=read('supabase/blueprint-writer-progress.sql'),smoke=read('supabase/blueprint-writer-resume-smoke.sql');
assert.match(sql,/if not exists\(select 1 from public\.spry_blueprint_writer_steps s where s\.job_id=j\.id and s\.saved_attempt=j\.attempts\) or j\.writer_pauses>=WRITER_PAUSE_GUARD then/,'holds when this run saved no new step, or at the pause guard');
assert.match(sql,/array\[\$q\$ WRITER_CEILING_MS constant bigint:=60\*60\*1000;WRITER_PAUSE_GUARD constant integer:=20;begin\$q\$,\$q\$ WRITER_PAUSE_GUARD constant integer:=20;begin\$q\$\]/,'the 60-minute constant is removed, the 20-pause guard stays');
const newText=sql.split("WRITER_PAUSE_GUARD then$q$,$q$")[1];assert.ok(newText&&!/spent>=|WRITER_CEILING_MS/.test(newText.split('$q$]')[0]),'no minutes test in the replacement text');
assert.match(sql,/WRITER_PAUSE_GUARD constant integer:=20/,'the loop guard is not raised or removed');
assert.match(sql,/position\(swaps\[i\]\[2\] in n\)>0 then continue/,'applying twice is a no-op');
assert.match(sql,/lacks %/,'a missing text rolls the whole file back');
assert.match(sql,/insert into public\.spry_schema_version\(migration\) values\('blueprint-writer-progress'\)/);
assert.ok(additiveMigrations.some(([k,f])=>k==='blueprint_writer_progress'&&f==='blueprint-writer-progress.sql'),'registered as an additive migration');
assert.match(schemaProbeSQL,/as blueprint_writer_progress/);
// The writer-resume probe must stay true after this migration rewrites the function it once read (the first CI run failed here: PROBE_GATE_FAIL).
assert.doesNotMatch(schemaProbeSQL,/WRITER_CEILING_MS constant bigint/,'no probe reads the removed 60-minute constant');
assert.match(schemaProbeSQL,/position\('WRITER_PAUSE_GUARD constant integer:=20' in coalesce\(pg_get_functiondef\(to_regprocedure\('public\.spry_pause_assessment_job/,'writer-resume probe reads the guard both versions keep');
// Order: it patches the function blueprint-writer-resume.sql creates and trade-research-retry-v7 changes.
const order=additiveMigrations.map(([,f])=>f);
assert.ok(order.indexOf('blueprint-writer-progress.sql')>order.indexOf('blueprint-writer-resume.sql'),'applied after the function exists');
// The smoke fixture (already in the database acceptance) proves it on a database.
assert.ok(smokeFixtures.includes('blueprint-writer-resume-smoke.sql'));
for(const need of ['job with progress past 60 minutes not resumed','job with progress held on minutes','run with no new step not held','pause past the loop guard not held','owner not alerted for a held job'])
 assert.ok(smoke.includes(need),'smoke checks: '+need);
assert.doesNotMatch(smoke,/job at the 60-minute ceiling not held/,'the old minutes check is gone');
// Spend: the ceiling does not move. The worst case rests on the 30-call cap, and nothing in it reads writer time.
assert.equal(JOB_CALLS_MAX,30);
assert.doesNotMatch(read('server/blueprint-spend.mjs'),/writer_ms|WRITER_CEILING|60\*60/,'the spend worst case is not computed from minutes');
assert.ok(worstCase().total_microusd>0&&planCeilingUsd()>=Math.ceil(2*worstCase().total_microusd/1e6));
console.log('blueprint-writer-progress-test: PASS');
