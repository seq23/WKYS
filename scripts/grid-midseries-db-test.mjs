// CI ONLY (ci.yml, after the DB acceptance). The clean-database run applies supabase/grid-welcome-email.sql to an empty
// table, which proves nothing about people already in the series. This puts the disposable database back to the
// six-email shape, opts people in through the real functions, runs the file, and reads what happened to them.
// It deletes rows, so it runs against a database on this machine and nowhere else.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const url = new URL(process.env.WKYS_ACCEPTANCE_DB_URL || 'missing:');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'a disposable database on this machine only');
const env = { PATH: process.env.PATH, PGHOST: url.hostname.replace(/^\[|\]$/g, ''), PGPORT: url.port || '5432', PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: decodeURIComponent(url.pathname.slice(1)) };
const psql = args => spawnSync('psql', ['-X', '--no-password', '-v', 'ON_ERROR_STOP=1', '-q', '-At', ...args], { env, encoding: 'utf8', timeout: 120000 });
const sql = text => { const r = psql(['-c', text]); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const migrate = () => psql(['-f', 'supabase/grid-welcome-email.sql']);

// Back to before the migration: the old confirm function, the old step check, no moved check-up.
const confirm = readFileSync('supabase/commercial-operations.sql', 'utf8').match(/create function public\.spry_marketing_confirm\([\s\S]*?end \$\$;/)[0].replace('create function', 'create or replace function');
sql(`delete from public.spry_marketing_jobs;
delete from public.spry_schema_version where migration='grid-welcome-email';
delete from public.spry_campaign_templates where kind='education_6';
update public.spry_campaign_templates set subject='Check-up as it was',body='Check-up words as they were.' where kind='education_5';
alter table public.spry_marketing_jobs drop constraint spry_marketing_jobs_step_check;
alter table public.spry_marketing_jobs add constraint spry_marketing_jobs_step_check check(step between 0 and 5);
${confirm}`);

const optin = name => {
  const hash = `midseries_${name}_${Date.now()}`;
  const id = sql(`select public.spry_capture(gen_random_uuid(),'${hash}@example.invalid','Mid-series test','','profile','{"marketing":true}'::jsonb)`);
  assert.equal(sql(`select public.spry_marketing_optin('${id}','${hash}')`), 't');
  assert.equal(sql(`select public.spry_marketing_confirm('${hash}',gen_random_uuid(),'${hash}_unsubscribe')`), 't');
  return { id, hash };
};
const steps = id => sql(`select coalesce(string_agg(step||':'||state,',' order by step),'') from public.spry_marketing_jobs where contact_id='${id}'`);
const stamp = (id, step) => sql(`select due_at||'/'||updated_at from public.spry_marketing_jobs where contact_id='${id}' and step=${step}`);

const mid = optin('mid'), gone = optin('gone');
sql(`update public.spry_marketing_jobs set state='done' where contact_id='${mid.id}' and step<2`);
assert.equal(sql(`select public.spry_marketing_unsubscribe('${gone.hash}_unsubscribe')`), 't');
assert.equal(steps(mid.id), '0:done,1:done,2:queued,3:queued,4:queued,5:queued', 'six emails before the migration');
const checkup = stamp(mid.id, 5);

// A mail being sent right now stops the file, and nothing changes.
sql(`update public.spry_marketing_jobs set state='running',lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes' where contact_id='${mid.id}' and step=2`);
const busy = migrate();
assert.notEqual(busy.status, 0, 'the file must refuse while a mail is being sent');
assert.match(busy.stderr, /GRID_MIGRATION_BUSY/);
assert.equal(sql("select count(*) from public.spry_campaign_templates where kind='education_6'"), '0');
assert.match(sql("select pg_get_constraintdef(oid) from pg_constraint where conname='spry_marketing_jobs_step_check'"), /<= 5/);
sql(`update public.spry_marketing_jobs set state='queued',lease_id=null,lease_until=null where contact_id='${mid.id}' and step=2`);

for (const run of ['first', 'second']) {
  const r = migrate();
  assert.equal(r.status, 0, `${run} run: ${r.stderr}`);
  assert.equal(steps(mid.id), '0:done,1:done,2:queued,3:queued,4:queued,6:queued', `${run} run: the check-up moved to step 6 and no grid was added`);
  assert.equal(steps(gone.id), '0:skipped,1:skipped,2:skipped,3:skipped,4:skipped,6:skipped', `${run} run: an unsubscribed person stays skipped`);
}
assert.equal(stamp(mid.id, 6), checkup, 'the check-up keeps its date and its updated_at');
assert.equal(sql("select subject||'|'||body from public.spry_campaign_templates where kind='education_6'"), 'Check-up as it was|Check-up words as they were.');
assert.equal(sql("select subject from public.spry_campaign_templates where kind='education_5'"), 'Holding an agency quote? Check these six lines first');
assert.equal(steps(optin('new').id), '0:queued,1:queued,2:queued,3:queued,4:queued,5:queued,6:queued', 'a new sign-up gets all seven');
sql('delete from public.spry_marketing_jobs');
console.log('grid mid-series migration: refused while sending; applied twice; six emails kept mid-series; seven for a new sign-up');
