// A draft job at its 30 AI calls is HELD with a named code and the owner is alerted (supabase/blueprint-ai-calls-cap-hold.sql,
// her ask 20 Dec 2026). No database is available here, so this pins the shape CI's disposable database then proves with
// supabase/blueprint-ai-calls-cap-hold-smoke.sql: the sweep sits in spry_claim_job before the pause check, selects only
// queued v2 drafts at 30+ calls not already held, parks them like WRITER_CEILING, alerts once, and is a no-op when applied.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';
const sql=readFileSync(new URL('../supabase/blueprint-ai-calls-cap-hold.sql',import.meta.url),'utf8');
const smoke=readFileSync(new URL('../supabase/blueprint-ai-calls-cap-hold-smoke.sql',import.meta.url),'utf8');
assert.match(sql,/state='queued' and ai_calls>=30 and available_at<>'infinity'/,'sweeps only queued jobs at the cap that are not held already');
assert.match(sql,/kind='assessment_draft' and dedupe_key like 'draft-v2:%'/,'only Blueprint drafts');
assert.match(sql,/set error_code='AI_CALLS_CAP',available_at='infinity'/,'held, never failed, never claimed again');
assert.doesNotMatch(sql,/state='failed'/,'a held job is not failed (the client is told nothing)');
assert.match(sql,/'state','held','code','AI_CALLS_CAP'/,'the held entry is recorded in attempt_history');
assert.match(sql,/insert into public\.spry_wl_notifications\(event_key,category,target\) values\('blueprint-urgent:held:'\|\|j\.id::text\|\|':'\|\|j\.attempts,'blueprint_urgent',j\.id\) on conflict\(event_key\) do nothing/,'one owner alert per job and attempt, same key shape as WRITER_CEILING');
assert.match(sql,/for update skip locked/,'two claimers never hold the same job twice');
assert.match(sql,/n:=replace\(d,anchor,sweep\|\|chr\(10\)\|\|anchor\)/,'the sweep goes before the pause check');
assert.match(sql,/position\('''AI_CALLS_CAP''' in d\)>0 then return/,'applying twice is a no-op');
assert.match(sql,/lacks the pause check exactly once/,'a missing anchor rolls the whole file back');
assert.match(sql,/insert into public\.spry_schema_version\(migration\) values\('blueprint-ai-calls-cap-hold'\)/);
assert.ok(additiveMigrations.some(([k,f])=>k==='blueprint_ai_calls_cap_hold'&&f==='blueprint-ai-calls-cap-hold.sql'),'registered as an additive migration');
assert.ok(smokeFixtures.includes('blueprint-ai-calls-cap-hold-smoke.sql'),'its smoke fixture runs in the database acceptance');
assert.match(schemaProbeSQL,/as blueprint_ai_calls_cap_hold/,'the probe reads its schema_version row');
assert.match(smoke,/rollback;\s*$/,'the fixture only rolls back');
for(const need of ['AI_CALLS_CAP','job under 30 calls not claimed','job at 30 calls claimed','owner not alerted once','second claim held it again','held job lost its saved steps'])
 assert.ok(smoke.includes(need),'smoke checks: '+need);
console.log('blueprint-ai-calls-cap-hold-test: PASS');
