#!/usr/bin/env node
// One-time setup for the WKYS backup bucket (docs/DB-BACKUP.md, Setup). Run from boss-os so the vault injects the
// Cloudflare token and nothing is printed:
//   cd ~/GitHub/boss-os && npm run -s vault:run -- node ~/GitHub/WKYS/scripts/ops/db-backup-bucket.mjs
// 1. creates the R2 bucket (kept if it exists);
// 2. sets its lifecycle rule: objects are deleted at 6 days old, and R2 removes an expired object within 24 hours,
//    so no backup outlives 7 days; any other rule on the bucket is kept (a PUT replaces them all); the rule is read
//    back and checked;
// 3. creates one API token scoped to object read/write on this bucket only, and saves its S3 key pair to the vault
//    and the repo secrets through stdin (never printed, never on a command line).
// Needs CLOUDFLARE_WKYS_API_TOKEN with Account > Workers R2 Storage > Edit and Account > Account API Tokens > Edit.
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const BUCKET = 'wkys-db-backups';
export const RULE_ID = 'wkys-db-delete-within-7-days';
export const MAX_AGE_SECONDS = 6 * 86400;
export const BUCKET_ITEM_WRITE = 'Workers R2 Storage Bucket Item Write';

const stop = (code, msg, exit = 1) => Object.assign(new Error(`NAMED STOP [${code}] ${msg}`), {exit});

// Our rule replaces any earlier copy of itself; every other rule (such as the default multipart-abort rule) stays.
export function withRule(rules = []) {
  return [...rules.filter(r => r.id !== RULE_ID), {id: RULE_ID, enabled: true, conditions: {prefix: ''},
    deleteObjectsTransition: {condition: {type: 'Age', maxAge: MAX_AGE_SECONDS}}}];
}
export function ruleOk(rules = []) {
  const r = rules.find(x => x.id === RULE_ID);
  const age = r?.deleteObjectsTransition?.condition;
  return Boolean(r && r.enabled === true && r.conditions?.prefix === '' && age?.type === 'Age' && age.maxAge > 0 && age.maxAge <= MAX_AGE_SECONDS);
}
export const r2Keys = token => ({WKYS_DB_BACKUP_R2_ACCESS_KEY_ID: token.id, WKYS_DB_BACKUP_R2_SECRET_ACCESS_KEY: createHash('sha256').update(token.value).digest('hex')});
export const bucketResource = (account, bucket) => `com.cloudflare.edge.r2.bucket.${account}_default_${bucket}`;

async function main() {
  const T = process.env.CLOUDFLARE_WKYS_API_TOKEN, A = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!T || !A) throw stop('SETUP_SECRET_MISSING', 'run under vault:run (CLOUDFLARE_WKYS_API_TOKEN and CLOUDFLARE_ACCOUNT_ID)', 3);
  const api = async (method, path, body) => {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${A}${path}`, {method, headers: {Authorization: `Bearer ${T}`, 'content-type': 'application/json'}, body: body && JSON.stringify(body)});
    const j = await r.json().catch(() => ({}));
    return {status: r.status, ok: r.ok && j.success !== false, result: j.result, errors: (j.errors || []).map(e => `${e.code}:${e.message}`).join('; ')};
  };
  const need = (r, what, perm) => { if (r.status === 401 || r.status === 403) throw stop('SETUP_PERMISSION_MISSING', `${what} refused (${r.errors}): the token needs ${perm}`, 3); if (!r.ok) throw stop('SETUP_FAILED', `${what}: HTTP ${r.status} ${r.errors}`, 9); return r.result; };

  const made = await api('POST', '/r2/buckets', {name: BUCKET});
  if (!made.ok && !/already exists|10004/i.test(made.errors)) need(made, 'creating the bucket', 'Account > Workers R2 Storage > Edit');
  const cur = need(await api('GET', `/r2/buckets/${BUCKET}/lifecycle`), 'reading the lifecycle', 'Account > Workers R2 Storage > Edit');
  need(await api('PUT', `/r2/buckets/${BUCKET}/lifecycle`, {rules: withRule(cur?.rules)}), 'setting the lifecycle', 'Account > Workers R2 Storage > Edit');
  const back = need(await api('GET', `/r2/buckets/${BUCKET}/lifecycle`), 'reading the lifecycle back', 'Account > Workers R2 Storage > Edit');
  if (!ruleOk(back?.rules)) throw stop('SETUP_LIFECYCLE_NOT_SET', `the bucket's lifecycle read back without ${RULE_ID}`, 1);
  console.log(`bucket ${BUCKET}: lifecycle read back: ${JSON.stringify(back.rules.map(r => ({id: r.id, enabled: r.enabled, prefix: r.conditions?.prefix, deleteAt: r.deleteObjectsTransition?.condition})))}`);
  if (process.argv.includes('--lifecycle-only')) return;

  const groups = need(await api('GET', '/tokens/permission_groups'), 'listing permission groups', 'Account > Account API Tokens > Edit');
  const group = (groups || []).find(g => g.name === BUCKET_ITEM_WRITE);
  if (!group) throw stop('SETUP_FAILED', `no permission group named ${BUCKET_ITEM_WRITE}`, 9);
  const token = need(await api('POST', '/tokens', {name: `${BUCKET} object read-write`, policies: [{effect: 'allow', resources: {[bucketResource(A, BUCKET)]: '*'}, permission_groups: [{id: group.id, name: group.name}]}]}),
    'creating the bucket token', 'Account > Account API Tokens > Edit');
  if (!token?.id || !token?.value) throw stop('SETUP_FAILED', 'the new token came back without an id or value', 9);
  const keys = r2Keys(token);
  const vault = spawnSync('node', [join(homedir(), 'GitHub/boss-os/scripts/vault/vault.mjs'), 'set-many'], {input: JSON.stringify(keys), stdio: ['pipe', 'ignore', 'pipe']});
  if (vault.status !== 0) throw stop('SETUP_VAULT_FAILED', `the vault did not save the key pair (token ${token.id} exists: delete it in the dashboard and rerun)`, 9);
  for (const [name, value] of Object.entries(keys)) {
    const gh = spawnSync('gh', ['secret', 'set', name, '--repo', 'seq23/WKYS'], {input: value, stdio: ['pipe', 'ignore', 'pipe']});
    if (gh.status !== 0) throw stop('SETUP_GH_SECRET_FAILED', `gh secret set ${name} failed; the pair is in the vault: set it from there`, 9);
  }
  console.log(`token for ${BUCKET} only (Bucket Item Write) saved as ${Object.keys(keys).join(', ')} in the vault and the repo secrets`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.message); process.exit(e.exit ?? 9); });
