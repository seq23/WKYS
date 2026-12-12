// P7 deletion routine: the per-order key module (server/order-keys.mjs) and the pins on supabase/deletion-routine-v7.sql.
// The database behaviour itself (key destroyed by the deletion log, restore re-purge, 30-day intakes, 7-year proof
// records) is proven on a real Postgres by supabase/deletion-routine-v7-smoke.sql in the CI database job.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {orderKey,sealForOrder,openForOrder} from '../server/order-keys.mjs';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';

// 1. PD146: seal and open under the order's key; once the deletion log destroys the key nothing opens again.
{
 const store=new Map(),destroyed=new Set();
 const call=async(path,method,body)=>{assert.equal(path,'/rest/v1/rpc/spry_order_key');assert.equal(method,'POST');
  const id=body.p_client;if(destroyed.has(id))return {state:'destroyed'};
  if(body.p_wrapped&&!store.has(id))store.set(id,body.p_wrapped);
  return store.has(id)?{state:'key',wrapped_key:store.get(id)}:{state:'none'};};
 const env={WKYS_ORDER_KEY_SECRET:'test-only-order-key-secret-'+'s'.repeat(20)};
 const A='a7000000-0000-4000-8000-00000000000a',B='a7000000-0000-4000-8000-00000000000b';
 const text=new TextEncoder().encode('TEST sealed package bytes');
 const sealed=await sealForOrder(call,env,A,text);
 assert.match(sealed,/^v1\./);assert.ok(!sealed.includes('TEST'),'sealed bytes carry no plain text');
 assert.match(store.get(A),/^v1\.[A-Za-z0-9_-]{40,255}$/,'the stored key fits the database check and is wrapped');
 assert.deepEqual(await openForOrder(call,env,A,sealed),text);
 const again=await sealForOrder(call,env,A,text);assert.deepEqual(await openForOrder(call,env,A,again),text,'a second seal reuses the stored key');
 await assert.rejects(openForOrder(call,env,B,sealed),e=>e.status===404,'an order with no key opens nothing');
 await sealForOrder(call,env,B,text);
 await assert.rejects(openForOrder(call,env,B,sealed),e=>e.status===422,'another order\'s key opens nothing');
 const flipped=sealed.slice(0,-2)+(sealed.at(-2)==='A'?'B':'A')+sealed.at(-1);
 await assert.rejects(openForOrder(call,env,A,flipped),e=>e.status===422,'a changed byte is refused');
 await assert.rejects(openForOrder(call,{WKYS_ORDER_KEY_SECRET:'another-secret-of-enough-length-xxxxxxxx'},A,sealed),e=>e.status===422,'a different wrapping secret opens nothing');
 for(const bad of [{},{WKYS_ORDER_KEY_SECRET:'short'}])await assert.rejects(sealForOrder(call,bad,A,text),e=>e.status===503&&/SECRET_MISSING/.test(e.message),'no secret refuses, never plain text');
 destroyed.add(A);store.delete(A);// what the deletion log trigger does in the database
 await assert.rejects(openForOrder(call,env,A,sealed),e=>e.status===410&&/DESTROYED/.test(e.message),'KEY_NOT_DESTROYED: a deleted order still opens');
 await assert.rejects(sealForOrder(call,env,A,text),e=>e.status===410,'a deleted order never gets a new key');
 for(const odd of [null,{state:'key'},{state:'ok',wrapped_key:'v1.x'}]){const c=async()=>odd;await assert.rejects(orderKey(c,env,A),e=>e.status===502,'a broken receipt refuses: '+JSON.stringify(odd));}
 await assert.rejects(orderKey(async()=>{throw Error('network down');},env,A),/network down/);
}

// 2. The migration: additive, after the two v7 migrations it builds on, never redefining what they delete or when,
// with its schema_version row, its probe and its rollback fixture in the database job.
{
 const sql=readFileSync('supabase/deletion-routine-v7.sql','utf8');
 const files=additiveMigrations.map(([,f])=>f);
 const at=files.indexOf('deletion-routine-v7.sql');
 assert.ok(at>files.indexOf('file-deletion-v7.sql')&&files.indexOf('file-deletion-v7.sql')>files.indexOf('retention-v7.sql'),'runs after retention-v7 and file-deletion-v7');
 assert.ok(smokeFixtures.includes('deletion-routine-v7-smoke.sql'),'its rollback fixture runs in the database job');
 assert.match(schemaProbeSQL,/spry_restore_gate\(\)'\) is not null and to_regclass\('public\.spry_proof_records'\) is not null as deletion_routine_v7/);
 assert.equal(additiveMigrations.find(([,f])=>f==='deletion-routine-v7.sql')[0],'deletion_routine_v7');
 assert.match(sql,/insert into public\.spry_schema_version\(migration\) values\('deletion-routine-v7'\)/);
 assert.match(sql,/^begin;/);assert.match(sql.trim(),/commit;$/);
 assert.doesNotMatch(sql,/\bdrop (table|column|function|view|trigger)\b/i,'additive only');
 for(const kept of ['spry_purge_files','spry_purge_intake','erase_order_files','spry_delete_delivered_blueprint','file_deletion_blocked'])
  assert.doesNotMatch(sql,new RegExp(`create (or replace )?function [a-z_.]*${kept}\\(`),kept+' is reused, never redefined');
 // Every delete in the migration targets only what it owns: expired proof records, keys, and the log row it rewrites.
 const deletes=[...sql.matchAll(/delete from ([a-z_.]+)/g)].map(m=>m[1]);
 assert.deepEqual([...new Set(deletes)].sort(),['public.spry_file_deletions','public.spry_proof_records','spry_private.order_keys']);
 assert.match(sql,/RESTORE_GUARD_UNAVAILABLE/,'the migration stops when the cluster identity cannot be read');
 for(const rule0 of ['PROOF_EXPIRED_REMAIN','UNSUBMITTED_EXPIRED_REMAIN'])assert.match(sql,new RegExp(rule0),rule0+' (Rule 0) is raised by its stage');
}

// 3. deletion-emails-v7.sql: after the routine, additive, its fixture and probe in the database job.
{
 const sql=readFileSync('supabase/deletion-emails-v7.sql','utf8');const files=additiveMigrations.map(([,f])=>f);
 assert.ok(files.indexOf('deletion-emails-v7.sql')>files.indexOf('deletion-routine-v7.sql'));
 assert.ok(smokeFixtures.includes('deletion-emails-v7-smoke.sql'));
 assert.match(schemaProbeSQL,/as deletion_emails_v7/);
 assert.match(sql,/values\('deletion-emails-v7'\)/);assert.doesNotMatch(sql,/\b(drop|delete|truncate)\b/i,'additive only');
 for(const k of ['files_reminder_daily','intake_autosave_reminder','intake_autosave_deleted'])assert.match(sql,new RegExp(`'${k}',false,`),k+' is a service email, never marketing');
}

console.log('DELETION_ROUTINE_PASS per-order key seal/open/destroy and the deletion-routine-v7 migration pins');
