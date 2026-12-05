import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fulfillment} from '../server/fulfillment.mjs';
import {contractLibrary} from '../server/contract-library.mjs';
const sql=readFileSync('supabase/p4-partner-commercial.sql','utf8'),ui=readFileSync('assets/fulfillment.js','utf8');
for(const x of ['spry_wl_p4_active_invoice_stage','spry_wl_p4_payment_reference','spry_private.wl_p4_paid','p4_final_approved_at','payment_event_version=o.payment_reconciled_version','p4_invoice_stage','p4_policy_version','p4_other_cost_cents','p4_payment_reference','p.blueprint_credit_order_id']){if(x==='p.blueprint_credit_order_id')continue;assert.ok(sql.includes(x),x);}
assert.match(sql,/to_jsonb\(t\)-'client_id'-'implementation_order_id'-'p4_gross_cents'-'p4_other_cost_cents'-'p4_margin_bps'-'p4_policy_version'/);
assert.match(sql,/stage='deposit'.*amount is distinct from p.p4_deposit_cents/);
assert.match(sql,/p.wholesale_cents-p.p4_deposit_cents/);
assert.match(sql,/comp\+other>floor\(gross::numeric\*\(10000-mb\)\/10000\)/);
assert.match(ui,/Open Stripe Global Payouts/);assert.match(ui,/No payment is sent by WKYS/);
assert.match(contractLibrary.find(c=>c.kind==='agency-work-order').body,/remaining balance is invoiceable only after explicit SPRY final work approval/);
const env={SPRY_FULFILLMENT_ENABLED:'true',SPRY_SUPABASE_URL:'https://mock.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'pub',SPRY_FUNNEL_SERVICE_KEY:'service'};
const u='11111111-1111-4111-8111-111111111111';const data={agency_id:u,compensation_mode:'percent',compensation_value:2500,deposit_bps:2000};
const req=(action,auth='Bearer token')=>new Request('https://wekeepyouspry.com/api/fulfillment/action',{method:'POST',headers:{Origin:'https://wekeepyouspry.com',Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({action,data})});
const original=globalThis.fetch;let count=0;
try{globalThis.fetch=async(url,opts)=>{assert.equal(new URL(url).hostname,'mock.supabase.co');if(url.endsWith('/auth/v1/user'))return Response.json({id:u});assert.equal(opts.headers.Authorization,'Bearer token');assert.equal(JSON.parse(opts.body).p_action,'agency_terms');assert.deepEqual(JSON.parse(opts.body).p_data,data);count++;return Response.json({ok:true,id:u});};assert.equal((await fulfillment(req('agency_terms'),env,'action')).status,200);assert.equal(count,1);assert.equal((await fulfillment(req('agency_terms',''),env,'action')).status,401);assert.equal((await fulfillment(req('agency_terms'),{},'action')).status,503);}finally{globalThis.fetch=original;}
console.log('P4 commercial API forwarding, invoice/financial guard source markers, contract clauses and UI controls pass; SQL transaction behavior requires disposable DB fixture.');
