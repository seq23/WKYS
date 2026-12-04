#!/usr/bin/env node
// Replay safety: after stage-a-db-acceptance --clean, apply every additive migration a SECOND time on
// the same disposable database. A migration that fails on rerun is not safe to re-apply to production.
// Local disposable targets only (same URL + confirmation rules as stage-a-db-acceptance).
import {spawnSync} from 'node:child_process';
import {additiveMigrations} from './activation/acceptance-inventory.mjs';
const connection = process.env.WKYS_ACCEPTANCE_DB_URL || '';
let url; try { url = new URL(connection); } catch { throw Error('WKYS_ACCEPTANCE_DB_URL required'); }
const db = decodeURIComponent(url.pathname.slice(1));
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || connection.includes('lbjpyzdeialdzookrcyy')) throw Error('Unsafe DB target: localhost disposable only');
if (process.env.WKYS_ACCEPTANCE_DB_CONFIRM !== `DISPOSABLE:${url.host}/${db}`) throw Error('Explicit DISPOSABLE:<host:port>/<db> confirmation required');
const env = {PATH: process.env.PATH, HOME: process.env.HOME || '', PGHOST:url.hostname.replace(/^\[|\]$/g,''),PGPORT:url.port||'5432',PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:db,PGSSLMODE:url.searchParams.get('sslmode')||'prefer', PGCONNECT_TIMEOUT: '10', PGOPTIONS: '-c statement_timeout=120000 -c lock_timeout=10000', LC_ALL: 'C'};
const failed = [];
for (const [, file] of additiveMigrations) {
  const r = spawnSync('psql', ['-X', '--no-password', '-q', '-v', 'ON_ERROR_STOP=1', '-f', 'supabase/' + file], {env, encoding: 'utf8', timeout: 180000});
  if (r.status !== 0 || r.error) failed.push(`${file}: ${(r.stderr || r.error?.code || '').split('\n').find(l => /ERROR/.test(l)) || 'exit ' + r.status}`.replaceAll(connection, '[redacted]'));
}
if (!additiveMigrations.length) throw Error('no migrations listed');
if (failed.length) { console.error(`REPLAY_UNSAFE ${failed.length} of ${additiveMigrations.length} additive migrations fail on rerun:`); for (const f of failed) console.error('  ' + f); process.exit(1); }
console.log(`REPLAY_SAFE all ${additiveMigrations.length} additive migrations re-applied cleanly`);
