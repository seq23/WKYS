// The acceptance run's owner proposal is the text the Review Center edit route accepts (run 34: the derived
// proposal is an object, and the run stopped at "Review Center derived no proposal").
import assert from 'node:assert/strict';
import {implementationProposal} from '../server/implementation-proposal.mjs';
import {ownerProposalText,OWNER_PROPOSAL_MAX} from './e2e/owner-proposal.mjs';
import {structureFixture} from './assessment-structure-fixture.mjs';
const doc=structureFixture();
const derived=implementationProposal({format:'structured',report_sha256:'a'.repeat(64),sections:doc.sections});
assert.equal(typeof derived,'object','the Review Center derives an object, never text');
const text=ownerProposalText(derived,{customerOwner:'Synthetic buyer'});
assert.equal(typeof text,'string');assert.ok(text.length>=200&&text.length<=OWNER_PROPOSAL_MAX,'edit route accepts it');
for(const o of derived.options){assert.ok(text.includes(`Workflow ${o.workflow_id} (${o.approach})`),'every workflow offered: '+o.workflow_id);assert.ok(text.includes(o.acceptance_tests.replace(/\s+/g,' ').trim()),'acceptance tests carried: '+o.workflow_id);}
assert.match(text,/\$10,000 USD/);assert.match(text,/\$1,500 applies once, so \$8,500 USD is due/);assert.match(text,/Customer owner: Synthetic buyer/);
assert.doesNotMatch(text,/undefined|null|\[object Object\]/);
assert.throws(()=>ownerProposalText(undefined,{customerOwner:'Synthetic buyer'}),/derived no proposal options/);
assert.throws(()=>ownerProposalText({...derived,options:[]},{customerOwner:'Synthetic buyer'}),/derived no proposal options/);
assert.throws(()=>ownerProposalText(derived,{customerOwner:''}),/customer owner/);
const huge={...derived,options:Array(40).fill(derived.options[0])};assert.throws(()=>ownerProposalText(huge,{customerOwner:'Synthetic buyer'}),/over the 20000/);
// The customer reads what the owner pastes: joined fields are labelled sentences, never pipe-separated columns.
for(const o of [...derived.options,...derived.concepts])for(const [k,v] of Object.entries(o))if(typeof v==='string')assert.ok(!v.includes(' | '),'derived option '+k+' is pipe-joined: '+v.slice(0,80));
assert.match(derived.concepts[0].acceptance,/^Test: .+ Expected result: /);
console.log('Owner proposal: derived options written as the text the edit route stores, every workflow and price line present, over-long or empty refused.');
