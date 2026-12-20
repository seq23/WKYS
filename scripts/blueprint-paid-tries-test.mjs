// Only a Blueprint try that spent AI money counts against its 3 tries (her yes 19 Dec 2026: "yes count on tries that
// spend ai money"; supabase/blueprint-paid-tries.sql). Pins the shape the live dry run proved: every place that reads
// the allowance adds free_tries, a free try is one with no paid reservation in that attempt, free tries are bounded,
// and a try that spent money or an eligibility change behaves as before.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {additiveMigrations,schemaProbeSQL} from './activation/acceptance-inventory.mjs';
const sql=readFileSync(new URL('../supabase/blueprint-paid-tries.sql',import.meta.url),'utf8');
for(const f of ['spry_reserve_assessment_provider','spry_queue_assessment_draft','spry_claim_job'])
 assert.match(sql,new RegExp("'"+f+"',jsonb_build_array\\([^\\n]*free_tries"),'allowance adds free_tries in '+f);
assert.match(sql,/'if j\.attempts<3\+j\.writer_pauses\+j\.cap_waits\+j\.free_tries\+/,'allowance adds free_tries in spry_finish_assessment_job');
assert.match(sql,/is_free:=p_outcome not in \(''done'',''skipped''\) and j\.free_tries<6 and not exists\(select 1 from public\.spry_ai_reservations r where r\.assessment_job_id=j\.id and r\.assessment_attempt=j\.attempts\)/,'free = no paid reservation this attempt, at most 6');
assert.match(sql,/if v=''failed'' and is_free and j\.ai_calls<30 and coalesce\(eligible,false\) then v:=''queued''/,'a free failed try is queued again, never past the call cap or an eligibility change');
assert.match(sql,/\(case when is_free then 1 else 0 end\) and j\.ai_calls<30 then/,'CASE inside a PL/pgSQL IF is parenthesised (the live dry run failed without it)');
assert.match(sql,/add column if not exists free_tries integer not null default 0/);
assert.match(sql,/insert into public\.spry_schema_version\(migration\) values\('blueprint-paid-tries'\)/);
assert.ok(additiveMigrations.some(([k,f])=>k==='blueprint_paid_tries'&&f==='blueprint-paid-tries.sql'));
assert.match(schemaProbeSQL,/as blueprint_paid_tries/);
// The richer-limits and finishing-part probes read any repair count and any allowance (three-tries raised repair to 12).
assert.doesNotMatch(schemaProbeSQL,/when ''repair'' then 2 /,'no probe pins the old repair count');
console.log('blueprint-paid-tries-test: PASS');
