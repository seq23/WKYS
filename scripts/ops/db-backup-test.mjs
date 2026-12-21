// Unit tests for scripts/ops/db-backup.mjs: every named stop fires on its broken input, and nothing is uploaded
// after a failed dump or seal. The real tools run end to end in the workflow's rehearsal job (db-backup.yml).
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdtempSync, existsSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import * as B from './db-backup.mjs';
import * as K from './db-backup-bucket.mjs';
import {createHash} from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const stopOf = (f) => { try { f(); } catch (e) { if (e instanceof B.Stop) return `${e.stop}:${e.exit}`; throw e; } return 'NO STOP'; };
const H = 3_600_000, now = new Date('2026-12-13T08:31:00Z');
const obj = (key, hoursOld, size = 50_000) => ({key, size, modified: new Date(now - hoursOld * H)});

// ---- freshness: a missed night or an empty bucket is a stop, never fresh ----
assert.equal(stopOf(() => B.freshness([], now)), 'DB_BACKUP_NONE_FOUND:1');
assert.equal(B.freshness([], now, {allowEmpty: true}).ok, true, 'first run allows an empty bucket');
assert.equal(stopOf(() => B.freshness([obj('wkys-db/a', 48)], now)), 'DB_BACKUP_MISSED_NIGHT:1');
assert.equal(stopOf(() => B.freshness([obj('wkys-db/a', 36)], now)), 'DB_BACKUP_MISSED_NIGHT:1', 'exactly 36 hours is late');
assert.match(B.freshness([obj('wkys-db/a', 27.4)], now).line, /27\.4 hours/, 'a late GitHub start is not a missed night');
assert.equal(stopOf(() => B.freshness([obj('wkys-db/a', 1)], now, {maxHours: 0})), 'DB_BACKUP_MISSED_NIGHT:1');

// ---- listing: only dated, full-size backups count; newest first ----
const listing = JSON.stringify({Contents: [
  {Key: 'wkys-db/2026-12-11T0830Z.tar.gz.age', Size: 60000, LastModified: '2026-12-11T08:31:00Z'},
  {Key: 'wkys-db/2026-12-12T0830Z.tar.gz.age', Size: 61000, LastModified: '2026-12-12T08:31:00Z'},
  {Key: 'wkys-db/2026-12-13T0830Z.tar.gz.age', Size: 12, LastModified: '2026-12-13T08:31:00Z'},
  {Key: 'wkys-db/notes.txt', Size: 90000, LastModified: '2026-12-13T08:32:00Z'}]});
assert.deepEqual(B.parseList(listing).map(o => o.key), ['wkys-db/2026-12-12T0830Z.tar.gz.age', 'wkys-db/2026-12-11T0830Z.tar.gz.age']);
assert.deepEqual(B.parseList(''), [], 'an empty bucket lists nothing');
assert.equal(B.keyFor(new Date('2026-12-13T08:30:59Z')), 'wkys-db/2026-12-13T0830Z.tar.gz.age');

// ---- dump analysis ----
const tables = n => Array.from({length: n}, (_, i) => `CREATE TABLE IF NOT EXISTS "public"."t${i}" (\n id int\n);`).join('\n');
const core = B.CORE.map(t => { const [s, n] = t.split('.'); return `CREATE TABLE IF NOT EXISTS "${s}"."${n}" (id int);`; }).join('\n');
const schemaOk = `${tables(B.TABLE_FLOOR)}\n${core}\nCREATE TABLE "auth"."users" (id int);`;
const dataOk = 'SET x;\nCOPY "public"."spry_orders" ("id", "note") FROM stdin;\n1\tline\\nwith escaped newline\n2\tb\n\\.\n\nCOPY "auth"."users" ("id") FROM stdin;\n7\n\\.\nCOPY "public"."spry_clients" ("id") FROM stdin;\n\\.\n';
assert.deepEqual(B.countCopyRows(dataOk), {'public.spry_orders': 2, 'auth.users': 1, 'public.spry_clients': 0});
assert.equal(stopOf(() => B.countCopyRows('COPY public.t (id) FROM stdin;\n1\n')), 'DB_BACKUP_EMPTY:1', 'a dump cut inside a COPY');
assert.equal(B.schemaTables(schemaOk).length, B.TABLE_FLOOR + B.CORE.length, 'auth tables are not counted toward the floor');
assert.equal(stopOf(() => B.analyze({roles: '', schema: '', data: dataOk})), 'DB_BACKUP_EMPTY:1');
assert.equal(stopOf(() => B.analyze({roles: '', schema: schemaOk, data: '  \n'})), 'DB_BACKUP_EMPTY:1');
assert.equal(stopOf(() => B.analyze({roles: '', schema: schemaOk, data: 'SET x;\n'})), 'DB_BACKUP_EMPTY:1', 'no COPY at all');
assert.equal(stopOf(() => B.analyze({roles: '', schema: `${tables(10)}\n${core}`, data: dataOk})), 'DB_BACKUP_INCOMPLETE:1', 'under the table floor');
assert.equal(stopOf(() => B.analyze({roles: '', schema: tables(B.TABLE_FLOOR + 10), data: dataOk})), 'DB_BACKUP_INCOMPLETE:1', 'order tables missing');
assert.equal(B.analyze({roles: '', schema: schemaOk, data: dataOk}).total, 3);

// ---- restore comparison and the restore guard ----
assert.equal(stopOf(() => B.compareCounts({'public.a': 2, 'public.b': 0}, {'public.a': 1, 'public.b': 0})), 'DB_RESTORE_MISMATCH:1');
assert.equal(stopOf(() => B.compareCounts({'public.a': 2}, {})), 'DB_RESTORE_MISMATCH:1', 'a table missing after restore');
assert.equal(stopOf(() => B.compareCounts({'public.a': 0}, {'public.a': 0})), 'DB_RESTORE_EMPTY:1');
assert.equal(B.compareCounts({'public.a': 2, 'auth.users': 1}, {'public.a': 2, 'auth.users': 1}), 3);
assert.equal(stopOf(() => B.judgeGate('{"state":"clean","checked":0,"reerased":0,"keys_destroyed":0}')), 'DB_RESTORE_GATE_FAILED:1', 'clean on a new cluster = the guard is blind');
assert.equal(stopOf(() => B.judgeGate('{"state":"unknown"}')), 'DB_RESTORE_GATE_FAILED:1');
assert.equal(stopOf(() => B.judgeGate('not json')), 'DB_RESTORE_GATE_FAILED:1');
assert.equal(stopOf(() => B.judgeGate('{"state":"repurged","checked":1}')), 'DB_RESTORE_GATE_FAILED:1', 'counts must be present');
assert.equal(B.judgeGate('{"state":"repurged","checked":2,"reerased":1,"keys_destroyed":1}').reerased, 1);
assert.match(B.countSql(['public.spry_orders', 'auth.users']), /from "public"\."spry_orders"\nunion all\nselect 'auth\.users'/);
assert.equal(stopOf(() => B.countSql(['public.x; drop table y'])), 'DB_RESTORE_BAD_ARCHIVE:1', 'a manifest table name is never pasted raw');

// ---- nothing private reaches a public log ----
const url = 'postgresql://postgres.ref:s3cretPw@aws-0-us-east-2.pooler.supabase.com:5432/postgres';
assert.doesNotMatch(B.scrub(`failed to connect to ${url} with s3cretPw`, [url, 's3cretPw']), /s3cretPw|pooler/);
const errs = B.safeErrors('psql:<stdin>:9: ERROR:  invalid input syntax for type uuid: "Jane Doe jane@x.com"\nDETAIL:  Key (email)=(jane@x.com) already exists.\nERROR:  relation "public.spry_orders" does not exist');
assert.doesNotMatch(errs, /jane|Jane|DETAIL/, 'row values and DETAIL lines are masked');
assert.match(errs, /"public\.spry_orders"/, 'identifiers stay readable');

// ---- orchestration with fake tools: every failure stops before or at the right step ----
function fakeSh(o = {}) {
  const calls = [];
  const sh = (cmd, args, opts = {}) => {
    calls.push([cmd, args[0] === 's3api' ? args[1] : args[0]].join(' '));
    if (cmd === 'aws') {
      const op = args[1];
      if (op === 'list-objects-v2') { if (o.listFail) return {status: 254, stdout: '', stderr: 'AccessDenied'}; const c = (o.listed ??= []); return {status: 0, stdout: JSON.stringify({Contents: c}), stderr: ''}; }
      if (op === 'put-object') {
        if (o.putFail) return {status: 1, stdout: '', stderr: 'boom'};
        const key = args[args.indexOf('--key') + 1], body = args[args.indexOf('--body') + 1];
        o.put = {key, size: readFileSync(body).length};
        if (!o.putLost) o.listed = [...(o.listed || []), {Key: key, Size: o.put.size, LastModified: new Date().toISOString()}];
        return {status: 0, stdout: '{}', stderr: ''};
      }
      if (op === 'head-object') return {status: 0, stdout: JSON.stringify({ContentLength: o.headSize ?? o.put?.size}), stderr: ''};
      if (op === 'get-object') { writeFileSync(args[args.indexOf('--key') + 2], 'x'.repeat(o.getSize ?? 0)); return {status: 0, stdout: '{}', stderr: ''}; }
    }
    if (cmd === 'supabase') {
      if (o.dumpFail) return {status: 1, stdout: '', stderr: `failed to connect to ${url}`};
      assert.ok(args.includes('--dry-run'), 'the CLI only prints its dump script');
      const kind = args.includes('--role-only') ? 'roles' : args.includes('--data-only') ? 'data' : 'schema';
      return {status: 0, stdout: o.noScript ? '' : `#!/usr/bin/env bash\npg_dump \\\n    --role "postgres" \\\n    --kind=${kind}\n`, stderr: ''};
    }
    if (cmd === 'docker') {
      const input = String(opts.input || '');
      (o.scripts ||= []).push(input);
      if (/--role "postgres"/.test(input)) return {status: 1, stdout: '', stderr: 'ERROR:  permission denied to set role "postgres"'};
      const kind = /--kind=(\w+)/.exec(input)?.[1];
      return {status: 0, stdout: o.emptyDump ? '' : kind === 'roles' ? '-- roles\n' : kind === 'schema' ? schemaOk : dataOk, stderr: ''};
    }
    if (cmd === 'tar') { if (args[0] === '-czf') writeFileSync(args[1], 'TARBALL'); return {status: 0, stdout: '', stderr: ''}; }
    if (cmd === 'age') {
      if (o.ageFail) return {status: 1, stdout: '', stderr: 'bad recipient'};
      const out = args[args.indexOf('-o') + 1];
      writeFileSync(out, (o.plain ? 'PLAIN' : 'age-encryption.org/v1\n') + 'x'.repeat(o.small ? 10 : B.SIZE_FLOOR));
      return {status: 0, stdout: '', stderr: ''};
    }
    return {status: 127, stdout: '', stderr: `no fake for ${cmd}`};
  };
  return {sh, calls, o};
}
const env = {WKYS_DB_BACKUP_BUCKET: 'wkys-db-backups', CLOUDFLARE_ACCOUNT_ID: 'acct', AWS_ACCESS_KEY_ID: 'id', AWS_SECRET_ACCESS_KEY: 'sk',
  WKYS_DB_BACKUP_DB_URL: url, WKYS_DB_BACKUP_AGE_RECIPIENT: 'age1recipient'};
const quiet = (f) => { const log = console.log; const out = []; console.log = (...a) => out.push(a.join(' ')); try { return [f(), out]; } finally { console.log = log; } };
const run = (o, e = env, opts = {}) => { const f = fakeSh(o); const ctx = B.context({...e}, f.sh); let stop = 'none', out = [];
  try { [, out] = quiet(() => B.backup(ctx, {work: mkdtempSync(join(tmpdir(), 'dbb-')), ...opts})); } catch (err) { if (!(err instanceof B.Stop)) throw err; stop = `${err.stop}:${err.exit}`; }
  return {stop, uploaded: f.calls.includes('aws put-object'), out, calls: f.calls}; };
const fresh = () => [{Key: 'wkys-db/2026-12-12T0830Z.tar.gz.age', Size: 60000, LastModified: new Date(Date.now() - 2 * H).toISOString()}];

let r = run({listed: fresh()});
assert.equal(r.stop, 'none'); assert.ok(r.uploaded); assert.match(r.out.join('\n'), /^OUTPUT 1 backup wkys-db\/\d{4}-\d\d-\d\dT\d{4}Z\.tar\.gz\.age: \d+ bytes encrypted, \d+ tables, 3 rows, 2 backup/m);
r = run({}, {...env, WKYS_DB_BACKUP_BUCKET: ''}); assert.equal(r.stop, 'DB_BACKUP_SECRET_MISSING:3'); assert.ok(!r.uploaded);
assert.equal(run({listFail: true}).stop, 'DB_BACKUP_LIST_FAILED:75', 'an unreadable bucket is unknown, never fresh');
r = run({listed: fresh()}, {...env, WKYS_DB_BACKUP_DB_URL: ''}); assert.equal(r.stop, 'DB_BACKUP_SECRET_MISSING:3'); assert.ok(!r.uploaded);
r = run({listed: fresh(), dumpFail: true}); assert.equal(r.stop, 'DB_BACKUP_DUMP_FAILED:9'); assert.ok(!r.uploaded);
// The read-only login cannot switch to the postgres role: the CLI's printed script runs with that one flag removed.
{ const o = {listed: fresh()}; r = run(o); assert.equal(r.stop, 'none', 'the dump script runs without the role switch');
  assert.equal(o.scripts.length, 3); assert.ok(o.scripts.every(x => /pg_dump/.test(x) && !/--role "postgres"/.test(x)), 'no script keeps --role "postgres"'); }
assert.equal(B.withoutRoleSwitch('pg_dump \\\n    --role "postgres" \\\n    --schema-only'), 'pg_dump \\\n    --schema-only');
r = run({listed: fresh(), noScript: true}); assert.equal(r.stop, 'DB_BACKUP_DUMP_FAILED:9', 'a dry run that prints no script stops'); assert.ok(!r.uploaded);
r = run({listed: fresh(), emptyDump: true}); assert.equal(r.stop, 'DB_BACKUP_EMPTY:1'); assert.ok(!r.uploaded);
r = run({listed: fresh()}, {...env, WKYS_DB_BACKUP_AGE_RECIPIENT: ''}); assert.equal(r.stop, 'DB_BACKUP_KEY_MISSING:3'); assert.ok(!r.uploaded, 'never uploaded unencrypted');
r = run({listed: fresh(), ageFail: true}); assert.equal(r.stop, 'DB_BACKUP_ENCRYPT_FAILED:9'); assert.ok(!r.uploaded);
r = run({listed: fresh(), plain: true}); assert.equal(r.stop, 'DB_BACKUP_NOT_ENCRYPTED:1'); assert.ok(!r.uploaded);
r = run({listed: fresh(), small: true}); assert.equal(r.stop, 'DB_BACKUP_TOO_SMALL:1'); assert.ok(!r.uploaded);
assert.equal(run({listed: fresh(), putFail: true}).stop, 'DB_BACKUP_UPLOAD_FAILED:9');
assert.equal(run({listed: fresh(), headSize: 5}).stop, 'DB_BACKUP_UPLOAD_FAILED:9', 'a short object in the bucket');
assert.equal(run({listed: fresh(), putLost: true}).stop, 'DB_BACKUP_UPLOAD_FAILED:9', 'the new object is not the newest listed');
// A missed night still takes tonight's backup, then fails by name.
r = run({listed: [{Key: 'wkys-db/2026-12-10T0830Z.tar.gz.age', Size: 60000, LastModified: new Date(Date.now() - 50 * H).toISOString()}]});
assert.equal(r.stop, 'DB_BACKUP_MISSED_NIGHT:1'); assert.ok(r.uploaded, 'the backup is saved before the missed night is raised');
r = run({listed: []}); assert.equal(r.stop, 'DB_BACKUP_NONE_FOUND:1'); assert.ok(r.uploaded);
assert.equal(run({listed: []}, env, {firstRun: true}).stop, 'none', 'first run accepts an empty bucket');
// The plain dump never stays on disk after sealing.
{ const f = fakeSh({listed: fresh()}); const work = mkdtempSync(join(tmpdir(), 'dbb-')); quiet(() => B.backup(B.context({...env}, f.sh), {work}));
  for (const n of ['roles.sql', 'schema.sql', 'data.sql', 'manifest.json', 'bundle.tar.gz', 'backup.tar.gz.age']) assert.ok(!existsSync(join(work, n)), `${n} left on disk`); }

// ---- the drill refuses anything but a confirmed disposable target ----
const denv = {...env, WKYS_DB_BACKUP_DB_URL: '', WKYS_DB_BACKUP_AGE_IDENTITY: 'AGE-SECRET-KEY-1X', WKYS_RESTORE_PSQL: 'docker exec -i supabase_db_sb psql postgresql://postgres:postgres@127.0.0.1:5432/postgres', WKYS_RESTORE_CONFIRM: 'DISPOSABLE'};
const drill = (o, e) => { const f = fakeSh(o); return stopOf(() => quiet(() => B.drill(B.context(e, f.sh), {work: mkdtempSync(join(tmpdir(), 'dbd-'))}))); };
assert.equal(drill({}, {...denv, WKYS_RESTORE_CONFIRM: ''}), 'DB_RESTORE_TARGET_REFUSED:9');
assert.equal(drill({}, {...denv, WKYS_RESTORE_PSQL: 'psql postgresql://postgres.ref:pw@aws-0-us-east-2.pooler.supabase.com:5432/postgres'}), 'DB_RESTORE_TARGET_REFUSED:9', 'never production');
assert.equal(drill({}, {...denv, WKYS_DB_BACKUP_AGE_IDENTITY: ''}), 'DB_RESTORE_KEY_MISSING:3');
assert.equal(drill({listed: []}, denv), 'DB_RESTORE_NO_BACKUP:1');
assert.equal(drill({listed: fresh(), getSize: 10}, denv), 'DB_RESTORE_DOWNLOAD_FAILED:9');
assert.equal(drill({listed: fresh(), getSize: 60000, ageFail: true}, denv), 'DB_RESTORE_DECRYPT_FAILED:1');

// ---- the workflow: schedule, secrets kept apart, every job runs the script ----
const wf = readFileSync(join(root, '.github/workflows/db-backup.yml'), 'utf8');
assert.match(wf, /cron: "30 8 \* \* \*"/, 'nightly 02:30 Central (CST)');
assert.match(wf, /cron: "0 11 1 \* \*"/, 'monthly drill on the 1st');
const job = name => { const at = wf.indexOf(`\n  ${name}:\n`); assert.ok(at > 0, `job ${name}`); const next = wf.slice(at + 3).search(/\n  [a-z-]+:\n/); return wf.slice(at, next < 0 ? undefined : at + 3 + next); };
assert.match(job("backup"), /db-backup\.mjs"? backup/); assert.match(job('watch'), /db-backup\.mjs watch/); assert.match(job('drill'), /db-backup\.mjs drill/);
assert.doesNotMatch(job('drill'), /WKYS_DB_BACKUP_DB_URL/, 'the drill never receives the production connection');
assert.doesNotMatch(job('watch'), /WKYS_DB_BACKUP_DB_URL|AGE_IDENTITY/, 'the watch needs only the bucket key');
assert.doesNotMatch(job('backup'), /AGE_IDENTITY/, 'the nightly job holds only the public recipient, never the decryption key');
assert.doesNotMatch(job('rehearsal'), /secrets\./, 'the PR rehearsal uses no secret at all');
assert.match(wf, /node scripts\/ops\/db-backup-test\.mjs/, 'the rehearsal runs these tests');

// ---- bucket setup: the 7-day promise is in the rule, other rules survive the replace, the key pair is derived ----
const abort = {id: 'Default Multipart Abort Rule', enabled: true, conditions: {prefix: ''}, abortMultipartUploadsTransition: {condition: {type: 'Age', maxAge: 604800}}};
const rules = K.withRule([abort, {id: K.RULE_ID, enabled: false}]);
assert.equal(rules.length, 2, 'our old rule is replaced, not doubled'); assert.ok(rules.includes(abort), 'other rules are kept');
assert.ok(K.ruleOk(rules));
assert.equal(K.MAX_AGE_SECONDS + 86400 <= 7 * 86400, true, 'age limit plus R2\'s 24-hour removal stays within 7 days');
assert.ok(!K.ruleOk([{...rules[1], deleteObjectsTransition: {condition: {type: 'Age', maxAge: 7 * 86400}}}]), '7 days of age would outlive the promise');
assert.ok(!K.ruleOk([{...rules[1], enabled: false}]), 'a disabled rule is not set');
assert.ok(!K.ruleOk([{...rules[1], conditions: {prefix: 'other/'}}]), 'the rule must cover the whole bucket');
assert.ok(!K.ruleOk([abort]), 'no rule, no pass');
assert.deepEqual(K.r2Keys({id: 'tok-id', value: 'tok-value'}), {WKYS_DB_BACKUP_R2_ACCESS_KEY_ID: 'tok-id', WKYS_DB_BACKUP_R2_SECRET_ACCESS_KEY: createHash('sha256').update('tok-value').digest('hex')});
assert.equal(K.bucketResource('acct', 'wkys-db-backups'), 'com.cloudflare.edge.r2.bucket.acct_default_wkys-db-backups');
assert.equal(K.BUCKET, 'wkys-db-backups'); assert.match(wf, new RegExp(`WKYS_DB_BACKUP_BUCKET: ${K.BUCKET}`), 'the workflow uses the bucket the setup makes');

console.log('db-backup: every named stop fires on its broken input; nothing uploads after a failed dump or seal; the drill refuses production.');
