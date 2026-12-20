// A TEST100 (comped) Blueprint order is fulfilled like a paid one; revenue and credit stay paid-only
// (supabase/blueprint-comped-fulfillment.sql; found on her live TEST100 order 19 Dec 2026).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {additiveMigrations,schemaProbeSQL} from './activation/acceptance-inventory.mjs';
const sql=readFileSync(new URL('../supabase/blueprint-comped-fulfillment.sql',import.meta.url),'utf8');
const list=sql.match(/fs text\[\]:=array\[([^\]]+)\]/)[1].match(/'([a-z_0-9]+)'/g).map(s=>s.slice(1,-1));
for(const f of ['spry_save_p0_intake','spry_queue_assessment_draft','spry_begin_assessment_job','spry_reserve_assessment_provider','spry_finish_assessment_job','spry_publish_assessment_v2','spry_blueprint_release','spry_blueprint_get'])
 assert.ok(list.includes(f),'fulfillment step lets a comped order through: '+f);
for(const f of ['spry_concierge_summary','spry_funnel_metrics','spry_bind_blueprint_credit','spry_upgrade_order','spry_apply_payment','spry_source_metrics'])
 assert.ok(!list.includes(f),'revenue, metrics and credit stay paid-only: '+f);
assert.match(sql,/status in \(''paid'',''comped''\)/);
assert.ok(additiveMigrations.some(([k,f])=>k==='blueprint_comped_fulfillment'&&f==='blueprint-comped-fulfillment.sql'));
assert.match(schemaProbeSQL,/as blueprint_comped_fulfillment/);
// The two service emails reach a comped buyer too (20 Dec 2026: her TEST100 Blueprint published with no email).
{const life=readFileSync(new URL('../supabase/blueprint-comped-lifecycle.sql',import.meta.url),'utf8');
 assert.match(life,/'intake_received''::text,','\(''blueprint_ready''::text,'/,'only intake received and Blueprint ready');
 assert.doesNotMatch(life,/consultation|implementation_|proposal_/,'sales follow-ups keep the paid check');
 assert.match(life,/with \(security_invoker=true\)/,'the view keeps security_invoker');assert.doesNotMatch(life,/\b(delete|drop|truncate|update)\b/i,'additive only');
 assert.ok(additiveMigrations.some(([k,f])=>k==='blueprint_comped_lifecycle'&&f==='blueprint-comped-lifecycle.sql'));assert.match(schemaProbeSQL,/as blueprint_comped_lifecycle/);}
console.log('blueprint-comped-fulfillment-test: PASS');
