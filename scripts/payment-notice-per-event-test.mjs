import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';

const read=f=>readFileSync('supabase/'+f,'utf8');
const sql=read('payment-notice-per-event.sql'),code=sql.replace(/^--.*$/gm,'');
// Trailing spaces are not part of the function.
const fn=s=>s.match(/function spry_private\.wl_event\(\)[\s\S]*?end \$\$;/)?.[0].replace(/[ \t]+$/gm,'');

// The queue drops a key it already holds, so a payment notice's key must be its own event.
const replaced="coalesce(case when tg_table_name='spry_payment_exceptions' then n->>'event_id' end,t::text,";
const before=fn(read('white-label-fulfillment.sql')),after=fn(sql);
assert.ok(before&&after,'both versions of the queue trigger are read');
assert.ok(after.includes(replaced),'a payment notice is keyed by its event id');
// Nothing else in the function moved: no category, condition or target changed.
assert.equal(after.replace(replaced,'coalesce(t::text,'),before,'the function differs from the original only in the payment key');

// Additive: one function replaced and its version row. No existing row is changed, removed or queued again.
assert.doesNotMatch(code,/\b(drop|delete|truncate|alter|update\s+public)\b/i);
assert.equal(code.match(/insert into/g).length,1);
assert.match(code,/insert into public\.spry_schema_version\(migration\) values\('payment-notice-per-event'\) on conflict do nothing/);

// The runners apply it, probe for it and run its database fixture.
assert.ok(additiveMigrations.some(([k,f])=>k==='payment_notice_per_event'&&f==='payment-notice-per-event.sql'));
assert.match(schemaProbeSQL,/spry_schema_version where migration='payment-notice-per-event'\) as payment_notice_per_event/);
assert.ok(smokeFixtures.includes('payment-notice-per-event-smoke.sql'));
console.log('payment-notice-per-event: each payment event queues its own notice; every other key is unchanged');
