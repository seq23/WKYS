// The gift P.S. reaches every buyer email sender through one helper (her ask 20 Dec 2026: "every email we send").
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buyerGiftPs} from '../server/referral-codes.mjs';
import {GIFT_PS_NOTICE_KINDS,NOTICE_KINDS} from '../server/order-financials.mjs';

const contact='11111111-1111-4111-8111-111111111111',order='22222222-2222-4222-8222-222222222222';
const paid={id:order,contact_id:contact,kind:'assessment',status:'paid',amount_cents:150000,paid_at:'2026-12-20T00:00:00Z'};
const call=async(path)=>path.startsWith('/rest/v1/spry_orders')?[paid]:path.startsWith('/rest/v1/spry_referral_codes')?[{code:'SPRY-ABC123',source_order_id:order}]:[];
const ps=await buyerGiftPs({},call,contact,'buyer@example.com');
assert.match(ps.text,/^P\.S\..*SPRY-ABC123/);assert.match(ps.html,/SPRY-ABC123/);

// No paid order, a bad id or a failed read: no P.S., and the email is never held.
assert.deepEqual(await buyerGiftPs({},async()=>[],contact),{text:'',html:''});
assert.deepEqual(await buyerGiftPs({},call,'not-a-uuid'),{text:'',html:''});
assert.deepEqual(await buyerGiftPs({},async()=>{throw new Error('down');},contact),{text:'',html:''});

// Schedule notes carry it; refund, reconciliation and contract-term notices stay plain.
for(const k of GIFT_PS_NOTICE_KINDS)assert.ok(NOTICE_KINDS.includes(k));
for(const k of ['goodwill_refund_notice','full_refund_notice','termination_reconciliation','client_caused_delay_extension'])assert.ok(!GIFT_PS_NOTICE_KINDS.has(k));

// Every customer email sender asks the helper.
for(const f of ['launch','automation','order-financials'])assert.match(readFileSync(new URL('../server/'+f+'.mjs',import.meta.url),'utf8'),/buyerGiftPs\(/,f);
console.log('gift-ps-test: PASS');
