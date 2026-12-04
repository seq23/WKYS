import assert from 'node:assert/strict';
import {partnershipFields,partnershipObjective,partnershipReview,partnershipIntakeEnabled} from '../server/corporate-procurement.mjs';
import {readFileSync} from 'node:fs';
const id='11111111-1111-4111-8111-111111111111';
const intake=Object.fromEntries(partnershipFields.map(([key])=>[key,'An authorized organization needs bounded implementation review.']));
const b={intake,discovery_ack:true};
const objective=partnershipObjective(b);assert.ok(objective.length<=2000);assert.equal(objective.split('\n').length,5);
for(const input of [{...b,discovery_ack:false},{...b,intake:{}},{...b,intake:{...intake,goals:'password: supersecret credential'}},{...b,intake:{...intake,goals:'short'}},{...b,intake:{...intake,extra:'extra'}}])assert.throws(()=>partnershipObjective(input));
const r={offer:'partnership',objective};const now=new Date('2026-12-02T10:00:00Z');const d={id,revision:1,status:'approved_for_discussion',note:'Confirmed authorized stakeholders and reviewed all workflow constraints.',discovery_completed:true,discovery_date:'2026-12-01'};
assert.match(partnershipReview(d,r,now).p_note,/Founder-attested discovery call completed 2026-12-01/);
for(const input of [{...d,discovery_completed:false},{...d,discovery_date:'2026-12-03'},{...d,discovery_date:'2026-02-30'}])assert.throws(()=>partnershipReview(input,r,now));
assert.throws(()=>partnershipReview(d,{offer:'partnership',objective:'Legacy request'},now));assert.equal(partnershipReview({...d,status:'in_review',discovery_completed:false},r,now).p_status,'in_review');assert.equal(partnershipReview({...d,discovery_completed:false},{offer:'assessment'},now).p_note,d.note);
assert.equal(partnershipIntakeEnabled({}),false);assert.equal(partnershipIntakeEnabled({SPRY_COMMERCIAL_ENABLED:'true',SPRY_CORPORATE_REQUESTS_ENABLED:'true',SPRY_P4_PARTNERSHIP_INTAKE_ENABLED:'true'}),true);
const route=readFileSync('functions/api/funnel/[[path]].js','utf8');assert.match(route,/partnershipReview\(b,requestRow\)/);assert.match(route,/objective:partnershipObjective\(b\)/);assert.match(readFileSync('assets/corporate-procurement.js','utf8'),/discovery_completed:discovery.checked/);console.log('P4 preliminary intake and discovery attestation fixtures PASS; no commercial approval or purchase authorization.');

const {fulfillmentOwnerEvidence}=await import('../server/fulfillment-owner-evidence.mjs');
const env={SPRY_FULFILLMENT_ENABLED:'true',SPRY_P4_OWNER_EVIDENCE_ENABLED:'true'};
const projects=[{id:'a',state:'accepted',wholesale_cents:250000,p4_final_approved_at:null},{id:'b',state:'offered',wholesale_cents:300000}];const items=[{project_id:'a',state:'paid',amount_cents:50000,p4_invoice_stage:'deposit',p4_payment_reference:'owner-receipt'},{project_id:'a',state:'approved',amount_cents:200000,p4_invoice_stage:'final'}];
const db=async path=>path.includes('spry_wl_projects')?projects:items;assert.equal(await fulfillmentOwnerEvidence({},()=>{throw Error('unexpected');}),null);const evidence=await fulfillmentOwnerEvidence(env,db);assert.equal(evidence.committed_cents,250000);assert.equal(evidence.recorded_paid_cents,50000);assert.equal(evidence.approved_unpaid_cents,200000);assert.equal(evidence.invoiced_cents,250000);assert.equal(evidence.active,1);assert.equal(evidence.offered,1);assert.equal(await fulfillmentOwnerEvidence(env,async path=>path.includes('spry_wl_projects')?projects:[...items,items[0]]),null);assert.equal(await fulfillmentOwnerEvidence(env,async()=>Array(1000).fill({})),null);console.log('P4 owner milestone evidence fixtures PASS.');
