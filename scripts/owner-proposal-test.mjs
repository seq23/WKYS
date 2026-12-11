// The acceptance run's owner proposal is the text the Review Center edit route accepts (run 34: the derived
// proposal is an object, and the run stopped at "Review Center derived no proposal").
import assert from 'node:assert/strict';
import {implementationProposal,customerProposalText,defaultProposalRoute} from '../server/implementation-proposal.mjs';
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
assert.match(text,/You approve each stage and sign acceptance; Synthetic buyer joins/);assert.doesNotMatch(text,/Synthetic buyer approves/,'the buyer approves and signs; the named person joins (paid TEST p2 on b4cdbc9)');assert.doesNotMatch(text,/provides? access|your (own )?team|Approved/,'least access, no "team" for the buyer, never "Approved"');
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
assert.match(ownerProposalText(derived,{customerOwner:'Jordan'}),/You approve each stage and sign acceptance; Jordan joins the kickoff/);
// 2-way $10K floor / $25K+ Custom Partnership route
for(const route of ['PARTNERSHIP_REVIEW','partnership']){
 const pText=customerProposalText(derived,{customerOwner:'You',route});
 assert.ok(pText.length>=200&&pText.length<=OWNER_PROPOSAL_MAX,'partnership proposal accepted by edit route');
 assert.match(pText,/Custom SPRY Partnership \(Starting at \$25,000\+\)/,'names Custom SPRY Partnership tier');
 assert.match(pText,/exceed a standard 30-day \$10,000 Transformation/,'explains why scope exceeds $10K Transformation');
 assert.match(pText,/Starting at \$25,000 USD; final scope, timeline, and pricing require a separately negotiated and founder-approved Statement of Work\./);
 assert.match(pText,/No automatic \$1,500 Blueprint credit applies unless separately agreed in writing\./);
 assert.match(pText,/Third-party subscriptions are paid directly by you\. Nothing here is binding until both parties sign the Partnership Statement of Work\./);
 assert.match(pText,/Phased delivery schedule and acceptance milestones are set in the signed Partnership Statement of Work\./);
 assert.match(pText,/You approve each stage, sign acceptance and join/);
 assert.match(pText,/Your private files and records stay redacted or limited to the fields each workflow names/);
 assert.match(pText,/Request your custom Partnership scope and quote inside your private workspace or email hello@wekeepyouspry\.com\./);
 assert.match(pText,/Ongoing maintenance \(optional\):/,'partnership proposal surfaces optional ongoing maintenance');
 assert.doesNotMatch(pText,/\$8,500|week 4|undefined|null|\[object Object\]/i,'no automatic $8,500 balance or 4-week schedule in Partnership proposal');
 for(const o of derived.options){
  const n=o.workflow_id.replace(/^W/,'');
  assert.ok(new RegExp(`^Workflow ${n} · .+ — (Buy|Configure|Build|Hybrid|Approach to confirm): .+\\(Build specifications\\)\\.$`,'m').test(pText),'partnership lists workflow: '+o.workflow_id);
 }
}
assert.match(ownerProposalText(derived,{customerOwner:'Jordan',route:'PARTNERSHIP_REVIEW'}),/You approve each stage and sign acceptance; Jordan joins the kickoff/);
// defaultProposalRoute: $10K Transformation floor for solo/personal/owner; auto-bump to PARTNERSHIP_REVIEW on screening or enterprise/PE/multi-venture/division/technology with >=6 workflows
assert.equal(defaultProposalRoute({buyerFamily:'solo',workflowCount:8}),'TRANSFORMATION');
assert.equal(defaultProposalRoute({buyerFamily:'personal',workflowCount:10}),'TRANSFORMATION');
assert.equal(defaultProposalRoute({buyerFamily:'owner',workflowCount:6}),'TRANSFORMATION');
assert.equal(defaultProposalRoute({buyerFamily:'pe',workflowCount:5}),'TRANSFORMATION');
for(const fam of ['pe','multi_venture','division','technology']){
 assert.equal(defaultProposalRoute({buyerFamily:fam,workflowCount:6}),'PARTNERSHIP_REVIEW',`${fam} with 6+ workflows bumps to PARTNERSHIP_REVIEW`);
}
assert.equal(defaultProposalRoute({screening:{route:'PARTNERSHIP_REVIEW'},buyerFamily:'solo',workflowCount:2}),'PARTNERSHIP_REVIEW','screening PARTNERSHIP_REVIEW always bumps');
console.log('Owner proposal: 2-way $10K floor / $25K+ Custom Partnership offers, defaultProposalRoute, one line per workflow, least access, honest fit; over-long or empty refused.');
