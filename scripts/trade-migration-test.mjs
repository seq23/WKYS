// supabase/trade-step-v7.sql: additive, private, pinned by its schema_version row, and the shared library holds no order.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const sql=readFileSync(new URL('../supabase/trade-step-v7.sql',import.meta.url),'utf8');
const code=sql.replace(/--[^\n]*/g,'');
assert.match(code,/^\s*begin;/,'one transaction');
assert.match(code,/commit;\s*$/);
assert.match(code,/insert into public\.spry_schema_version\(migration\) values\('trade-step-v7'\) on conflict do nothing;/,'schema_version row');
// Additive only: no drop, truncate, rename, column change or row deletion outside the purge trigger's own table.
assert.doesNotMatch(code,/\bdrop\b|\btruncate\b|\brename\b|alter table [^;]*\b(?:drop|alter column|type)\b/i,'nothing dropped or altered');
const deletes=[...code.matchAll(/\bdelete from ([a-z_.]+)/gi)].map(m=>m[1]);
assert.deepEqual(deletes,['public.spry_trade_sets'],'the only delete is the purge trigger on the trade sets');
assert.match(code,/delete from public\.spry_trade_sets where client_id=new\.client_id;/,'the purge deletes one order\'s sets only');
// Private: RLS on, no anon or authenticated access, service role only.
for(const t of ['spry_trade_sets','spry_trade_library']){
 assert.match(code,new RegExp(`alter table public\\.${t} enable row level security;`),t+' RLS');
 assert.match(code,new RegExp(`revoke all on public\\.${t} from public,anon,authenticated;`),t+' revoked');
}
// PD151: the shared library carries no order or client id and no model text column.
const lib=/create table if not exists public\.spry_trade_library\(([\s\S]*?)\n\);/.exec(code)[1];
assert.doesNotMatch(lib,/client_id|order_id|assessment|summary|why|answer/i,'no order, client or model text in the shared library');
assert.match(lib,/quote text not null check\(length\(quote\) between 1 and 300\)/);
// PD82: three attempts per block, enforced by the database too.
assert.match(code,/attempt smallint not null check\(attempt between 1 and 3\)/);
assert.match(code,/unique\(client_id,block,attempt\)/);
// The purge follows the intake: answers cleared to '{}' deletes the sets in the same transaction.
assert.match(code,/after update of answers on public\.spry_assessments/);
assert.match(code,/security definer set search_path=''/);
console.log('Trade migration: additive, RLS service-role only, schema_version pinned, library holds no order, purge follows the intake');
