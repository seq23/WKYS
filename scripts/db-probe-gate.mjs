#!/usr/bin/env node
// Migration gate (replaces the old "apply every migration twice" check: these migrations are not
// written to re-run, and production never re-runs them). shared-wkys applies a migration only while
// its probe field is false. After stage-a-db-acceptance --clean has applied all of them, EVERY probe
// field must exist and read true; a missing or false field means production would re-apply that
// migration (and fail) or could never confirm it. Local disposable targets only.
import {spawnSync} from 'node:child_process';
import {additiveMigrations,schemaProbeSQL} from './activation/acceptance-inventory.mjs';
if (!additiveMigrations.length) throw Error('no migrations listed');
const unconfirmed = row => additiveMigrations.filter(([field]) => row[field] !== true).map(([field, file]) => `${file} (${field}=${field in row ? row[field] : 'NOT PROBED'})`);
// Self-test first, so the gate can never pass by comparing nothing: an all-true row passes, and a row
// with one field false, one missing, or one a non-boolean truthy value must be caught.
{ const all = Object.fromEntries(additiveMigrations.map(([f]) => [f, true])); const [a, b, c] = additiveMigrations.map(([f]) => f);
  const cases = [[all, 0], [{...all, [a]: false}, 1], [Object.fromEntries(Object.entries(all).filter(([k]) => k !== b)), 1], [{...all, [c]: 't'}, 1]];
  for (const [row, n] of cases) if (unconfirmed(row).length !== n) { console.error('PROBE_GATE_SELF_TEST_FAIL'); process.exit(1); } }
if (process.argv.includes('--self-test')) { console.log('PROBE_GATE_SELF_TEST_PASS'); process.exit(0); }
const connection = process.env.WKYS_ACCEPTANCE_DB_URL || '';
let url; try { url = new URL(connection); } catch { throw Error('WKYS_ACCEPTANCE_DB_URL required'); }
const db = decodeURIComponent(url.pathname.slice(1));
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || connection.includes('lbjpyzdeialdzookrcyy')) throw Error('Unsafe DB target: localhost disposable only');
if (process.env.WKYS_ACCEPTANCE_DB_CONFIRM !== `DISPOSABLE:${url.host}/${db}`) throw Error('Explicit DISPOSABLE:<host:port>/<db> confirmation required');
const env = {PATH: process.env.PATH, HOME: process.env.HOME || '', PGHOST: url.hostname.replace(/^\[|\]$/g, ''), PGPORT: url.port || '5432', PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: db};
const r = spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-At', '-c', `select row_to_json(t)::text from (${schemaProbeSQL}) t`], {env, encoding: 'utf8'});
if (r.status !== 0) { console.error('PROBE_UNREADABLE ' + (r.stderr || '').split('\n')[0]); process.exit(1); }
const bad = unconfirmed(JSON.parse(r.stdout.trim()));
if (bad.length) { console.error(`PROBE_GATE_FAIL ${bad.length} of ${additiveMigrations.length} migrations would be re-applied or never confirmed:`); for (const x of bad) console.error('  ' + x); process.exit(1); }
console.log(`PROBE_GATE_PASS all ${additiveMigrations.length} additive migrations read true on the probe after a clean apply`);
