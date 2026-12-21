#!/usr/bin/env node
// WKYS database backup (docs/DB-BACKUP.md). Free plan Supabase keeps no backups of its own, so a GitHub Actions job
// dumps the production database every night with the Supabase CLI (roles, schema, data: Supabase's documented
// backup), encrypts the bundle with age BEFORE it leaves the runner, and uploads it to a backup-only Cloudflare R2
// bucket whose lifecycle rule deletes every object within 7 days. Once a month a drill downloads the newest backup,
// decrypts it, restores it into a throwaway local Supabase on the runner, checks every table's row count against
// the backup's manifest, then runs the restore guard and the deletion routine (supabase/deletion-routine-v7.sql)
// so orders deleted since the backup are erased again. The drill never sees the production connection.
//
// Commands (each ends with one census line, or a NAMED STOP with its own exit code):
//   backup [--first-run]   dump, seal, upload, verify; fails at the end if the previous night was missed
//   watch                  the newest backup must be under 36 hours old (catches a night the job never ran)
//   drill                  restore the newest backup into the disposable database named by WKYS_RESTORE_PSQL
// Exit codes: 0 done (with a visible result) · 1 problem found · 3 a secret only the owner can supply is missing ·
// 9 a step did not complete · 75 R2 could not be read (never treated as fresh).
import {spawnSync} from 'node:child_process';
import {readFileSync, writeFileSync, statSync, existsSync, mkdirSync, rmSync, mkdtempSync, openSync, readSync, closeSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

export const PREFIX = 'wkys-db/';
export const KEY_RE = /^wkys-db\/\d{4}-\d\d-\d\dT\d{4}Z\.tar\.gz\.age$/;
// GitHub starts scheduled runs hours late and unevenly (21 Dec 2026: 27.4 hours between two good backups went red at 26). 36
// clears that drift; a night that never ran is 48.
export const MAX_AGE_HOURS = 36;
// Production had 122 base tables in public + spry_private on 12 Dec 2026; the floor leaves a ~25% margin.
export const TABLE_FLOOR = 90;
// Smallest sealed bundle that can hold the schema alone (the schema of 122 tables compresses to well over this).
export const SIZE_FLOOR = 20_000;
// The order record must be in every backup (the 7-year proof record joins it once deletion-routine-v7 is applied).
export const CORE = ['public.spry_orders', 'public.spry_clients', 'public.spry_contacts', 'public.spry_assessments', 'public.spry_agreement_acceptances'];
const FILES = ['roles.sql', 'schema.sql', 'data.sql', 'manifest.json'];
const AGE_HEADER = 'age-encryption.org/v1';

export class Stop extends Error {
  constructor(code, msg, exit = 1) { super(`NAMED STOP [${code}] ${msg}`); this.stop = code; this.exit = exit; }
}

// ---- pure parts (unit-tested) ----

// Any connection string or password is cut from text before it is printed (the repo and its logs are public).
export function scrub(text, secrets = []) {
  let t = String(text || '');
  for (const s of secrets) if (s && s.length >= 4) t = t.split(s).join('<secret>');
  return t.replace(/postgres(?:ql)?:\/\/\S+/gi, '<db-url>');
}

// psql errors can quote row values; only the ERROR lines are kept, and any quoted text that is not a plain
// identifier is masked, so a failed restore never prints client data into a public log.
export function safeErrors(stderr, secrets = []) {
  return scrub(stderr, secrets).split('\n').filter(l => /\bERROR:/.test(l)).slice(0, 3)
    .map(l => l.replace(/"([^"]*)"/g, (m, s) => /^[a-z0-9_.]+$/.test(s) ? m : '"…"').slice(0, 200)).join(' | ') || 'no ERROR line';
}

export function keyFor(now) {
  const iso = now.toISOString();
  return `${PREFIX}${iso.slice(0, 13)}${iso.slice(14, 16)}Z.tar.gz.age`;
}

// Only complete backups count: the dated name and a size above the floor.
export function parseList(stdout) {
  const j = stdout && stdout.trim() ? JSON.parse(stdout) : {};
  return (j.Contents || []).filter(o => KEY_RE.test(o.Key) && Number(o.Size) >= SIZE_FLOOR)
    .map(o => ({key: o.Key, size: Number(o.Size), modified: new Date(o.LastModified)}))
    .sort((a, b) => b.modified - a.modified);
}

export function freshness(objects, now, {maxHours = MAX_AGE_HOURS, allowEmpty = false} = {}) {
  if (!objects.length) {
    if (allowEmpty) return {ok: true, line: 'no earlier backup (first run)'};
    throw new Stop('DB_BACKUP_NONE_FOUND', `no backup in the bucket at all: every night for 7 days was missed or the bucket was emptied; run the backup job now (Actions > Database backup > Run workflow)`);
  }
  const hours = (now - objects[0].modified) / 3_600_000;
  if (!(hours < maxHours)) throw new Stop('DB_BACKUP_MISSED_NIGHT', `the newest backup ${objects[0].key} is ${hours.toFixed(1)} hours old (limit ${maxHours}); last night's run did not happen or failed: open the Database backup runs and run it now`);
  return {ok: true, line: `newest backup ${objects[0].key} is ${hours.toFixed(1)} hours old`};
}

const unquote = s => s.replace(/^"|"$/g, '');
// Rows per table from a pg_dump COPY data file: COPY text format escapes newlines, so one line is one row.
export function countCopyRows(data) {
  const rows = {};
  let cur = null;
  for (const line of data.split('\n')) {
    if (cur) { if (line === '\\.') cur = null; else rows[cur]++; continue; }
    const m = /^COPY ("?[\w$]+"?)\.("?[\w$]+"?) (?:\(.*\) )?FROM stdin;$/.exec(line);
    if (m) { cur = `${unquote(m[1])}.${unquote(m[2])}`; rows[cur] = 0; }
  }
  if (cur) throw new Stop('DB_BACKUP_EMPTY', `the data dump ends inside the COPY of ${cur}: it was cut short`, 1);
  return rows;
}

export function schemaTables(schema) {
  return [...schema.matchAll(/^CREATE TABLE (?:IF NOT EXISTS )?("?[\w$]+"?)\.("?[\w$]+"?)/gm)]
    .map(m => `${unquote(m[1])}.${unquote(m[2])}`).filter(t => /^(public|spry_private)\./.test(t));
}

export function analyze({roles, schema, data}) {
  if (!schema.trim() || !data.trim()) throw new Stop('DB_BACKUP_EMPTY', `the dump came out empty (schema ${schema.length} bytes, data ${data.length} bytes, roles ${roles.length} bytes); nothing was uploaded`);
  const tables = schemaTables(schema);
  const rows = countCopyRows(data);
  if (!Object.keys(rows).length) throw new Stop('DB_BACKUP_EMPTY', 'the data dump holds no COPY section for any table; nothing was uploaded');
  if (tables.length < TABLE_FLOOR) throw new Stop('DB_BACKUP_INCOMPLETE', `the schema dump has ${tables.length} tables in public and spry_private (floor ${TABLE_FLOOR}); nothing was uploaded`);
  const missing = CORE.filter(t => !tables.includes(t));
  if (missing.length) throw new Stop('DB_BACKUP_INCOMPLETE', `the order tables are missing from the dump: ${missing.join(', ')}; nothing was uploaded`);
  const total = Object.values(rows).reduce((a, b) => a + b, 0);
  return {tables: tables.length, tableNames: tables, rows, total};
}

// After the restore: every table's count must equal the manifest's count from the night it was taken.
export function compareCounts(want, got) {
  const bad = Object.keys(want).filter(t => got[t] !== want[t]).map(t => `${t} ${want[t]}->${got[t] ?? 'missing'}`);
  if (bad.length) throw new Stop('DB_RESTORE_MISMATCH', `${bad.length} table(s) restored with a different row count than the backup holds: ${bad.slice(0, 10).join(', ')}`);
  const total = Object.values(got).reduce((a, b) => a + b, 0);
  if (total === 0) throw new Stop('DB_RESTORE_EMPTY', 'the restore loaded 0 rows in every table');
  return total;
}

export function judgeGate(text) {
  let x; try { x = JSON.parse(text); } catch { x = null; }
  // A brand-new cluster always has a new identity: 'clean' here means the guard did not notice the restore.
  if (x?.state === 'repurged' && ['checked', 'reerased', 'keys_destroyed'].every(k => Number.isInteger(x[k]) && x[k] >= 0)) return x;
  throw new Stop('DB_RESTORE_GATE_FAILED', `the restore guard answered ${x?.state ?? 'nothing readable'} on a freshly restored database (expected repurged): deleted orders would not be erased again after a real restore`);
}

const ident = t => { if (!/^[a-z_][\w$]*\.[a-z_][\w$]*$/i.test(t)) throw new Stop('DB_RESTORE_BAD_ARCHIVE', `the manifest names an odd table: ${t.slice(0, 40)}`); const [s, n] = t.split('.'); return `"${s}"."${n}"`; };
export function countSql(tables) {
  return tables.map(t => `select '${t}' as t, count(*) as n from ${ident(t)}`).join('\nunion all\n') + ';';
}

// ---- side effects (real tools: the Supabase CLI, age, tar, aws, psql) ----

function realSh(cmd, args, {input, env} = {}) {
  const r = spawnSync(cmd, args, {input, env: {...process.env, ...env}, maxBuffer: 1 << 30});
  return {status: r.error ? 127 : r.status, stdout: String(r.stdout || ''), stderr: String(r.stderr || r.error?.message || '')};
}

export function context(env = process.env, sh = realSh) {
  return {
    sh, env,
    bucket: env.WKYS_DB_BACKUP_BUCKET || '',
    endpoint: env.WKYS_DB_BACKUP_S3_ENDPOINT || (env.CLOUDFLARE_ACCOUNT_ID ? `https://${env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com` : ''),
    region: env.WKYS_DB_BACKUP_S3_REGION || 'auto', // R2 ignores the region; the SDK needs one
    dbUrl: env.WKYS_DB_BACKUP_DB_URL || '',
    recipient: env.WKYS_DB_BACKUP_AGE_RECIPIENT || '',
    identity: env.WKYS_DB_BACKUP_AGE_IDENTITY || '',
    supabase: env.WKYS_SUPABASE_BIN || 'supabase',
    psql: (env.WKYS_RESTORE_PSQL || '').split(' ').filter(Boolean),
    secrets: [env.WKYS_DB_BACKUP_DB_URL, env.AWS_SECRET_ACCESS_KEY, env.WKYS_DB_BACKUP_AGE_IDENTITY],
  };
}

function needR2(ctx) {
  const missing = [['WKYS_DB_BACKUP_BUCKET', ctx.bucket], ['CLOUDFLARE_ACCOUNT_ID or WKYS_DB_BACKUP_S3_ENDPOINT', ctx.endpoint],
    ['AWS_ACCESS_KEY_ID', ctx.env.AWS_ACCESS_KEY_ID], ['AWS_SECRET_ACCESS_KEY', ctx.env.AWS_SECRET_ACCESS_KEY]].filter(([, v]) => !v).map(([n]) => n);
  if (missing.length) throw new Stop('DB_BACKUP_SECRET_MISSING', `missing ${missing.join(', ')}: the R2 bucket key is not set in the repo secrets (docs/DB-BACKUP.md, Setup)`, 3);
}

const s3 = (ctx, args) => ctx.sh('aws', ['s3api', ...args, '--endpoint-url', ctx.endpoint, '--region', ctx.region, '--output', 'json']);

export function listBackups(ctx) {
  needR2(ctx);
  const r = s3(ctx, ['list-objects-v2', '--bucket', ctx.bucket, '--prefix', PREFIX]);
  if (r.status !== 0) throw new Stop('DB_BACKUP_LIST_FAILED', `could not read the bucket (${scrub(r.stderr, ctx.secrets).trim().slice(0, 200)}); freshness is unknown, not fresh`, 75);
  try { return parseList(r.stdout); } catch { throw new Stop('DB_BACKUP_LIST_FAILED', 'the bucket listing was not readable JSON; freshness is unknown, not fresh', 75); }
}

// The Postgres client that runs the CLI's dump script (the production server is Postgres 17).
export const PG_CLIENT_IMAGE = 'postgres:17';
// The CLI's dump script with its one role switch removed; everything else (filters, exclusions) is kept as printed.
export const withoutRoleSwitch = script => String(script).split('\n').filter(l => !/^\s*--role\s+"?postgres"?\s*\\?\s*$/.test(l)).join('\n');

export function dump(ctx, dir) {
  if (!ctx.dbUrl) throw new Stop('DB_BACKUP_SECRET_MISSING', 'missing WKYS_DB_BACKUP_DB_URL: the production session-pooler connection string is not in the repo secrets (docs/DB-BACKUP.md, Setup)', 3);
  mkdirSync(dir, {recursive: true});
  const steps = [['roles.sql', ['--role-only']], ['schema.sql', []], ['data.sql', ['--use-copy', '--data-only', '-x', 'storage.buckets_vectors', '-x', 'storage.vector_indexes']]];
  for (const [file, extra] of steps) {
    rmSync(join(dir, file), {force: true});
    // The CLI adds --role "postgres" to every dump, and the read-only backup login may not switch to it (first live run,
    // 12 Dec 2026: "permission denied to set role postgres"). So the CLI only prints its documented dump script
    // (--dry-run) and that script runs without the role switch, in the Postgres 17 client image.
    const plan = ctx.sh(ctx.supabase, ['db', 'dump', `--remote=${ctx.dbUrl}`, '--dry-run', ...extra], {env: {SUPABASE_TELEMETRY_DISABLED: '1'}});
    if (plan.status !== 0) throw new Stop('DB_BACKUP_DUMP_FAILED', `supabase db dump --dry-run (${file}) exited ${plan.status}: ${scrub(plan.stderr, ctx.secrets).trim().split('\n').slice(-2).join(' ').slice(0, 300)}; nothing was uploaded`, 9);
    const script = withoutRoleSwitch(plan.stdout);
    if (!/\bpg_dump(all)?\b/.test(script)) throw new Stop('DB_BACKUP_DUMP_FAILED', `supabase db dump --dry-run (${file}) printed no pg_dump script; nothing was uploaded`, 9);
    const r = ctx.sh('docker', ['run', '--rm', '-i', '--network', 'host', PG_CLIENT_IMAGE, 'bash', '-s'], {input: script});
    if (r.status !== 0) throw new Stop('DB_BACKUP_DUMP_FAILED', `the dump script (${file}) exited ${r.status}: ${scrub(r.stderr, ctx.secrets).trim().split('\n').slice(-2).join(' ').slice(0, 300)}; nothing was uploaded`, 9);
    writeFileSync(join(dir, file), r.stdout);
  }
  const read = f => existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : '';
  const a = analyze({roles: read('roles.sql'), schema: read('schema.sql'), data: read('data.sql')});
  const files = {};
  for (const f of FILES.slice(0, 3)) { const b = readFileSync(join(dir, f)); files[f] = {bytes: b.length, sha256: createHash('sha256').update(b).digest('hex')}; }
  const manifest = {format: 1, created_at: new Date().toISOString(), tables: a.tables, total_rows: a.total, rows: a.rows, files};
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 1));
  return manifest;
}

function head(file, n) { const fd = openSync(file, 'r'); const b = Buffer.alloc(n); const got = readSync(fd, b, 0, n, 0); closeSync(fd); return b.subarray(0, got).toString('latin1'); }

export function seal(ctx, dir, out) {
  if (!ctx.recipient) throw new Stop('DB_BACKUP_KEY_MISSING', 'missing WKYS_DB_BACKUP_AGE_RECIPIENT: the backup is never uploaded unencrypted (docs/DB-BACKUP.md, Setup)', 3);
  const tarball = join(dir, 'bundle.tar.gz');
  let r = ctx.sh('tar', ['-czf', tarball, '-C', dir, ...FILES]);
  if (r.status !== 0) throw new Stop('DB_BACKUP_ENCRYPT_FAILED', `tar exited ${r.status}; nothing was uploaded`, 9);
  rmSync(out, {force: true});
  r = ctx.sh('age', ['-r', ctx.recipient, '-o', out, tarball]);
  // The plain copies never outlive the run step, whatever happened.
  for (const f of [...FILES, 'bundle.tar.gz']) rmSync(join(dir, f), {force: true});
  if (r.status !== 0 || !existsSync(out)) throw new Stop('DB_BACKUP_ENCRYPT_FAILED', `age exited ${r.status} (${r.stderr.trim().slice(0, 160)}); nothing was uploaded`, 9);
  if (!head(out, AGE_HEADER.length).startsWith(AGE_HEADER)) throw new Stop('DB_BACKUP_NOT_ENCRYPTED', 'the sealed file does not start with the age header; nothing was uploaded');
  const bytes = statSync(out).size;
  if (bytes < SIZE_FLOOR) throw new Stop('DB_BACKUP_TOO_SMALL', `the sealed backup is ${bytes} bytes (floor ${SIZE_FLOOR}); nothing was uploaded`);
  return bytes;
}

export function upload(ctx, file, key) {
  needR2(ctx);
  const bytes = statSync(file).size;
  let r = s3(ctx, ['put-object', '--bucket', ctx.bucket, '--key', key, '--body', file, '--content-type', 'application/octet-stream']);
  if (r.status !== 0) throw new Stop('DB_BACKUP_UPLOAD_FAILED', `put-object ${key} exited ${r.status}: ${scrub(r.stderr, ctx.secrets).trim().slice(0, 200)}`, 9);
  r = s3(ctx, ['head-object', '--bucket', ctx.bucket, '--key', key]);
  let size = null; try { size = Number(JSON.parse(r.stdout).ContentLength); } catch {}
  if (r.status !== 0 || size !== bytes) throw new Stop('DB_BACKUP_UPLOAD_FAILED', `${key} is not in the bucket at full size after the upload (local ${bytes} bytes, bucket ${size ?? 'unreadable'})`, 9);
  return bytes;
}

export function backup(ctx, {firstRun = false, now = () => new Date(), work} = {}) {
  const before = listBackups(ctx);
  // Judged now, raised after tonight's backup is safe: a missed night must not cost a second night.
  let late = null, fresh;
  try { fresh = freshness(before, now(), {allowEmpty: firstRun}); } catch (e) { if (!(e instanceof Stop)) throw e; late = e; }
  const dir = work || mkdtempSync(join(tmpdir(), 'wkys-db-'));
  const manifest = dump(ctx, dir);
  const key = keyFor(now());
  const sealed = join(dir, 'backup.tar.gz.age');
  const bytes = seal(ctx, dir, sealed);
  upload(ctx, sealed, key);
  rmSync(sealed, {force: true});
  const after = listBackups(ctx);
  if (after[0]?.key !== key) throw new Stop('DB_BACKUP_UPLOAD_FAILED', `the newest object after the upload is ${after[0]?.key ?? 'none'}, not ${key}`, 9);
  console.log(`OUTPUT 1 backup ${key}: ${bytes} bytes encrypted, ${manifest.tables} tables, ${manifest.total_rows} rows, ${after.length} backup(s) kept; before this run: ${fresh ? fresh.line : 'see the stop below'}`);
  if (late) throw late;
}

export function watch(ctx, {now = () => new Date(), maxHours = MAX_AGE_HOURS} = {}) {
  const f = freshness(listBackups(ctx), now(), {maxHours});
  console.log(`OUTPUT 1 fresh: ${f.line}`);
}

function psql(ctx, sql, {input, single = false} = {}) {
  const args = [...ctx.psql.slice(1), '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', ...(single ? ['--single-transaction'] : []), ...(input === undefined ? ['-c', sql] : ['-f', '-'])];
  return ctx.sh(ctx.psql[0], args, {input});
}
const q = (ctx, sql, code) => {
  const r = psql(ctx, sql);
  if (r.status !== 0) throw new Stop(code, `the scratch database refused a check: ${safeErrors(r.stderr, ctx.secrets)}`, 9);
  return r.stdout.trim();
};

export function drill(ctx, {work, now = () => new Date()} = {}) {
  // Structural guard: the drill only ever restores into a disposable local database, never production.
  if (ctx.env.WKYS_RESTORE_CONFIRM !== 'DISPOSABLE' || !ctx.psql.length || ctx.psql.some(a => /supabase\.(co|com)/i.test(a)))
    throw new Stop('DB_RESTORE_TARGET_REFUSED', 'the restore target is not a confirmed disposable local database (WKYS_RESTORE_PSQL + WKYS_RESTORE_CONFIRM=DISPOSABLE)', 9);
  if (!ctx.identity) throw new Stop('DB_RESTORE_KEY_MISSING', 'missing WKYS_DB_BACKUP_AGE_IDENTITY: the backup cannot be opened (docs/DB-BACKUP.md, Setup)', 3);
  const objects = listBackups(ctx);
  if (!objects.length) throw new Stop('DB_RESTORE_NO_BACKUP', 'no backup in the bucket to restore');
  const newest = objects[0];
  const dir = work || mkdtempSync(join(tmpdir(), 'wkys-drill-'));
  const sealed = join(dir, 'backup.tar.gz.age'), tarball = join(dir, 'bundle.tar.gz'), idFile = join(dir, 'identity.txt');
  let r = s3(ctx, ['get-object', '--bucket', ctx.bucket, '--key', newest.key, sealed]);
  if (r.status !== 0 || !existsSync(sealed) || statSync(sealed).size !== newest.size) throw new Stop('DB_RESTORE_DOWNLOAD_FAILED', `could not download ${newest.key} at full size`, 9);
  writeFileSync(idFile, ctx.identity.trim() + '\n', {mode: 0o600});
  r = ctx.sh('age', ['-d', '-i', idFile, '-o', tarball, sealed]);
  rmSync(idFile, {force: true});
  if (r.status !== 0) throw new Stop('DB_RESTORE_DECRYPT_FAILED', `${newest.key} did not decrypt with the vault key (age exited ${r.status}): the backup cannot be opened`, 1);
  r = ctx.sh('tar', ['-xzf', tarball, '-C', dir]);
  let m; try { m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')); } catch { m = null; }
  if (r.status !== 0 || !m?.rows || !m?.files) throw new Stop('DB_RESTORE_BAD_ARCHIVE', `${newest.key} opened but holds no readable manifest`);
  for (const [f, {sha256}] of Object.entries(m.files)) {
    const got = existsSync(join(dir, f)) ? createHash('sha256').update(readFileSync(join(dir, f))).digest('hex') : 'missing';
    if (got !== sha256) throw new Stop('DB_RESTORE_BAD_ARCHIVE', `${f} in ${newest.key} does not match its manifest fingerprint`);
  }
  // Supabase's documented restore: roles, schema, then data with triggers off, in one transaction.
  const read = f => readFileSync(join(dir, f), 'utf8');
  const stream = `${read('roles.sql')}\n${read('schema.sql')}\nSET session_replication_role = replica;\n${read('data.sql')}\nSET session_replication_role = origin;\n`;
  r = psql(ctx, null, {input: stream, single: true});
  for (const f of [...FILES, 'bundle.tar.gz', 'backup.tar.gz.age']) rmSync(join(dir, f), {force: true});
  if (r.status !== 0) throw new Stop('DB_RESTORE_FAILED', `the backup did not restore: ${safeErrors(r.stderr, ctx.secrets)}`, 1);
  const tables = Object.keys(m.rows);
  const got = Object.fromEntries(q(ctx, countSql(tables), 'DB_RESTORE_FAILED').split('\n').filter(Boolean).map(l => { const [t, n] = l.split('|'); return [t, Number(n)]; }));
  const total = compareCounts(m.rows, got);
  const lost = CORE.filter(t => q(ctx, `select to_regclass('${t}') is not null`, 'DB_RESTORE_FAILED') !== 't');
  if (lost.length) throw new Stop('DB_RESTORE_INCOMPLETE', `the restored database lacks the order tables ${lost.join(', ')}`);
  // The restore guard and the deletion routine, as the app's daily tick runs them after a restore.
  let guard = 'absent (deletion-routine-v7 not in this backup)';
  if (q(ctx, `select to_regprocedure('public.spry_restore_gate()') is not null`, 'DB_RESTORE_GATE_FAILED') === 't') {
    const g = judgeGate(q(ctx, 'select public.spry_restore_gate()::text', 'DB_RESTORE_GATE_FAILED'));
    guard = `repurged (${g.reerased} re-erased, ${g.keys_destroyed} keys destroyed, ${g.checked} in the deletion log)`;
  }
  const stages = [['spry_purge_intake(uuid,boolean)', d => `public.spry_purge_intake(null,${d})`], ['spry_purge_files(boolean)', d => `public.spry_purge_files(${d})`], ['spry_purge_unsubmitted(boolean)', d => `public.spry_purge_unsubmitted(${d})`]];
  const erased = [];
  for (const [sig, call] of stages) {
    if (q(ctx, `select to_regprocedure('public.${sig}') is not null`, 'DB_RESTORE_NOT_ERASED') !== 't') continue;
    const name = sig.split('(')[0];
    const run = JSON.parse(q(ctx, `select ${call('false')}::text`, 'DB_RESTORE_NOT_ERASED'));
    const left = JSON.parse(q(ctx, `select ${call('true')}::text`, 'DB_RESTORE_NOT_ERASED'));
    if (left.state === 'done' && left.deleted !== 0) throw new Stop('DB_RESTORE_NOT_ERASED', `${name} still finds ${left.deleted} due order(s) after it ran on the restored copy`);
    erased.push(`${name} ${run.state === 'done' ? run.deleted : run.state}`);
  }
  const ageH = ((now() - newest.modified) / 3_600_000).toFixed(1);
  console.log(`OUTPUT 1 restore-drill ${newest.key} (${ageH}h old): ${tables.length} tables, ${total} rows, every count equal to the backup; guard ${guard}; erased again: ${erased.join(', ') || 'no deletion routine in this backup'}`);
}

async function main(argv) {
  const [cmd, ...rest] = argv;
  const ctx = context();
  if (cmd === 'backup') return backup(ctx, {firstRun: rest.includes('--first-run')});
  if (cmd === 'watch') { const i = rest.indexOf('--max-hours'); return watch(ctx, i >= 0 ? {maxHours: Number(rest[i + 1])} : {}); }
  if (cmd === 'drill') return drill(ctx);
  throw new Stop('DB_BACKUP_USAGE', 'usage: db-backup.mjs backup [--first-run] | watch [--max-hours N] | drill', 2);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e => { console.error(e instanceof Stop ? e.message : `NAMED STOP [DB_BACKUP_CRASHED] ${scrub(e?.message, context().secrets)}`); process.exit(e?.exit ?? 9); });
}
