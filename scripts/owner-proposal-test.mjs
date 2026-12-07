// The acceptance run's owner proposal is the text the Review Center edit route accepts (run 34: the derived
// proposal is an object, and the run stopped at "Review Center derived no proposal").
import assert from 'node:assert/strict';
import {implementationProposal} from '../server/implementation-proposal.mjs';
import {ownerProposalText,extractCustomerOwner,OWNER_PROPOSAL_MAX} from './e2e/owner-proposal.mjs';
import {structureFixture} from './assessment-structure-fixture.mjs';
const doc=structureFixture();
const derived=implementationProposal({format:'structured',report_sha256:'a'.repeat(64),sections:doc.sections});
assert.equal(typeof derived,'object','the Review Center derives an object, never text');
const text=ownerProposalText(derived,{customerOwner:'Synthetic buyer'});
assert.equal(typeof text,'string');assert.ok(text.length>=200&&text.length<=OWNER_PROPOSAL_MAX,'edit route accepts it');
// Short (buyer read 6 Dec 2026): one line per workflow pointing at the Blueprint section, never the derived fields reprinted.
for(const o of derived.options){const n=o.workflow_id.replace(/^W/,'');assert.ok(new RegExp(`^Workflow ${n} · .+ — (Buy|Configure|Build|Hybrid|Approach to confirm): .+\\(Build specifications\\)\\.$`,'m').test(text),'every workflow offered in one line: '+o.workflow_id);
 for(const k of ['acceptance_tests','rollback','security','account_permissions','tradeoffs'])assert.ok(!text.includes(o[k].replace(/\s+/g,' ').trim()),'derived '+k+' is not reprinted: '+o.workflow_id);}
assert.match(text,/[Tt]he \$1,500 you paid for this Blueprint can count toward the \$10,000 30-day installation for eligible customers\. Applied here, \$8,500 USD is due/,'credit worded as the closing page and FAQ word it');
assert.doesNotMatch(text,/applies once|week 5/i,'no second credit wording, no 5-week schedule');assert.match(text,/[Ww]eek 4, the acceptance tests with you, handover and training\. All within the 30 days/);
assert.match(text,/Synthetic buyer approves each stage, signs acceptance/);assert.doesNotMatch(text,/provides? access|your (own )?team|Approved/,'least access, no "team" for the buyer, never "Approved"');
assert.match(text,/Your private files and records stay redacted or limited to the fields each workflow names/);
assert.doesNotMatch(text,/undefined|null|\[object Object\]/);
assert.throws(()=>ownerProposalText(undefined,{customerOwner:'Synthetic buyer'}),/derived no proposal options/);
assert.throws(()=>ownerProposalText({...derived,options:[]},{customerOwner:'Synthetic buyer'}),/derived no proposal options/);
assert.throws(()=>ownerProposalText(derived,{customerOwner:''}),/customer owner/);
const huge={...derived,options:Array(400).fill(derived.options[0])};assert.throws(()=>ownerProposalText(huge,{customerOwner:'Synthetic buyer'}),/over the 20000/);
// The customer reads what the owner pastes: joined fields are labelled sentences, never pipe-separated columns.
for(const o of [...derived.options,...derived.concepts])for(const [k,v] of Object.entries(o))if(typeof v==='string')assert.ok(!v.includes(' | '),'derived option '+k+' is pipe-joined: '+v.slice(0,80));
assert.match(derived.concepts[0].acceptance,/^Test: .+ Expected result: /);
// Fit: few workflows on tools they already have -> most owners set it up themselves; anything else says what the install adds.
{const one={...derived,options:[{...derived.options[0],approach:'CONFIGURE'}]};assert.match(ownerProposalText(one,{customerOwner:'Synthetic buyer'}),/covers one workflow and uses only tools you already have, so most owners set it up themselves from this Blueprint/);
 const bought={...derived,options:[{...derived.options[0],approach:'BUY'}]};const t=ownerProposalText(bought,{customerOwner:'Synthetic buyer'});assert.doesNotMatch(t,/most owners set it up themselves/);assert.match(t,/adds tools or a build beyond what you have today/);
 const many={...derived,options:Array.from({length:4},(_,i)=>({...derived.options[0],workflow_id:'W'+(i+1),approach:'CONFIGURE'}))};assert.doesNotMatch(ownerProposalText(many,{customerOwner:'Synthetic buyer'}),/most owners set it up themselves/,'4 workflows is not the few-workflow case');}
// extractCustomerOwner: preserves proper nouns ("Jordan" not "the Jordan"), prefixes roles ("the office manager"),
// and never falls back to "Synthetic buyer" (falls back to "You").
assert.equal(extractCustomerOwner('Jordan owns weekly ops and signs off on releases','Synthetic buyer'),'Jordan');
assert.equal(extractCustomerOwner('The office manager owns invoicing and approvals','Synthetic buyer'),'the office manager');
assert.equal(extractCustomerOwner('','Synthetic buyer'),'You');
assert.equal(extractCustomerOwner('Owner signs off','Synthetic buyer'),'You');
assert.equal(extractCustomerOwner('','Maya Patel'),'Maya Patel');
assert.match(ownerProposalText(derived,{customerOwner:'You'}),/You approve each stage, sign acceptance and join/);
assert.match(ownerProposalText(derived,{customerOwner:'Jordan'}),/Jordan approves each stage, signs acceptance and joins/);
console.log('Owner proposal: the short offer the edit route stores: one line per workflow, credit as the closing page words it, 4-week schedule, least access, honest fit; over-long or empty refused.');
