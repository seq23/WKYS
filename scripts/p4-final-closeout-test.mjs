import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fulfillment} from '../server/fulfillment.mjs';
import {fulfillmentOwnerEvidence} from '../server/fulfillment-owner-evidence.mjs';
import {baseMigrations,additiveMigrations,smokeFixtures} from './activation/acceptance-inventory.mjs';
const id='11111111-1111-4111-8111-111111111111';
const env={SPRY_FULFILLMENT_ENABLED:'true',SPRY_SUPABASE_URL:'https://mock.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'pub',SPRY_FUNNEL_SERVICE_KEY:'service',SPRY_P4_OWNER_EVIDENCE_ENABLED:'true'};
const req=(action,data,token='Bearer test')=>new Request('https://wekeepyouspry.com/api/fulfillment/action',{method:'POST',headers:{Origin:'https://wekeepyouspry.com',Authorization:token,'Content-Type':'application/json'},body:JSON.stringify({action,data})});
let expected,seen=0;const old=globalThis.fetch;
try{globalThis.fetch=async(url,opts)=>{assert.equal(new URL(url).hostname,'mock.supabase.co');if(url.endsWith('/auth/v1/user'))return Response.json({id});assert.equal(opts.headers.Authorization,'Bearer test');assert.deepEqual(JSON.parse(opts.body),expected);seen++;return Response.json({ok:true,id});};
for(const [action,data] of [['work_amendment_create',{project_id:id,compensation_cents:220000,due:'2027-01-01',scope:'Clarify the approved workflow and tests.',cost_reviewed:true,within_customer_scope:true,no_payment_in_progress:true}],['work_amendment_withdraw',{id}],['contract_accept',{id,signer:'Synthetic partner',agree:true}]]){expected={p_action:action,p_data:data};assert.equal((await fulfillment(req(action,data),env,'action')).status,200);assert.equal((await fulfillment(req(action,data,''),env,'action')).status,401);}assert.equal(seen,3);
}finally{globalThis.fetch=old;}
const fixture=async(path)=>path.includes('spry_wl_projects')?[{id,state:'accepted',wholesale_cents:220000}]:[{project_id:id,state:'paid',amount_cents:50000,p4_invoice_stage:'deposit',p4_payment_reference:'synthetic-paid'}];
const e=await fulfillmentOwnerEvidence(env,fixture);assert.equal(e.committed_cents,220000);assert.equal(e.recorded_paid_cents,50000);assert.equal(e.invoiced_cents,50000);
const sql=readFileSync('supabase/p4-negotiated-amendments.sql','utf8');
for(const marker of ['p4_work_amendment_applied_at','p4_expense_limit_cents','wl_p4_paid','wl_agreements','p4_packet_candidate(scope_text,identities)','within_customer_scope','for update','prior_brief_sha256','p4_invoice_stage=\'deposit\' and i.state=\'paid\'','Pending negotiated amendment must be accepted or withdrawn','Only an unsigned amendment may be withdrawn','wholesale_cents=proposed','revoke all on function spry_private.wl_action_before_negotiated_amendments'])assert.ok(sql.includes(marker),marker);
const migrations=[...baseMigrations,...additiveMigrations.map(([,f])=>f)];assert.equal(migrations.at(-7),'p4-negotiated-amendments.sql');assert.equal(migrations.at(-5),'acceptance-function-repairs.sql');assert.equal(migrations.at(-4),'upgrade-after-release.sql');assert.equal(migrations.at(-3),'claude-writer-output-reservation.sql');assert.equal(migrations.at(-2),'review-receipt-providers.sql');assert.equal(migrations.at(-1),'customer-welcome-emails.sql');assert.equal(smokeFixtures.at(-2),'p4-negotiated-amendments-smoke.sql');for(const f of [...migrations,...smokeFixtures])assert.ok(readFileSync('supabase/'+f).length);
console.log('P4 final gateway, revised commitment/unchanged paid deposit evidence, migration order and structural guards PASS. SQL transaction fixture requires actual disposable PostgreSQL.');
