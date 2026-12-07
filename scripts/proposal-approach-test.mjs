// The derived implementation proposal names each workflow's approach from the Blueprint's own recommendation.
// Run 38 (paid, synthetic TEST intake): every Implementation options approach lists BUY first, the proposal took the
// first option token, so all three workflows were offered as BUY while the Blueprint recommended configuring the
// existing Sheets; the independent proposal QA failed it. The writer now closes each approach with
// 'RECOMMENDED: <one of BUY, CONFIGURE, BUILD, HYBRID>' and code reads only that label, never a token in the prose.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseStructure,structurePrompt,recommendedApproach} from '../server/assessment-structure.mjs';import {COST_UNKNOWN} from '../server/assessment-structure.mjs';
import {implementationProposal} from '../server/implementation-proposal.mjs';
import {ownerProposalText} from './e2e/owner-proposal.mjs';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
const fixtures=new URL('./e2e/fixtures/',import.meta.url);
const run38=readFileSync(new URL('run38/claude-blueprint.txt',fixtures),'utf8');
const answers=JSON.parse(readFileSync(new URL('ai-replay/intake-answers.json',fixtures),'utf8'));
const publication=doc=>({format:'structured',report_sha256:'a'.repeat(64),sections:doc.sections});
const approaches=doc=>Object.fromEntries(implementationProposal(publication(doc)).options.map(o=>[o.workflow_id,o.approach]));
const refusal=fn=>{try{fn();return 'ADMITTED';}catch(e){return e.message;}};

// R1: run 38's real Blueprint as Claude wrote it. Every approach starts with BUY and ends with HYBRID, so a
// first-token or last-token reader labels it; with no stated recommendation the proposal must say UNDETERMINED.
const real=JSON.parse(run38);
for(const r of real.sections['Implementation options'])assert.ok(r.approach.startsWith('BUY:')&&/HYBRID:/.test(r.approach),'run 38 shape: BUY first, HYBRID last');
assert.deepEqual(approaches(real),{W1:'UNDETERMINED',W2:'UNDETERMINED',W3:'UNDETERMINED'},'R1: no recommendation stated, none invented');
// ...and that Blueprint is no longer admitted: the writer must state its pick.
assert.match(refusal(()=>parseStructure(run38,answers)),/must end with RECOMMENDED: and exactly one of BUY, CONFIGURE, BUILD or HYBRID/,'R1: unlabelled four-way refused at admission');

// R2: the same real Blueprint with the label the writer now adds (CONFIGURE, as run 38's own Technology alternatives
// and the proposal QA read it). Admitted, and the proposal says CONFIGURE, not BUY (first) or HYBRID (last option).
const labelled=JSON.parse(run38);
for(const r of labelled.sections['Implementation options']){r.approach+=' RECOMMENDED: CONFIGURE';r.tradeoff='BUY: cost is a recurring subscription; maintenance by the vendor; privacy and security depend on its data terms; fit with existing systems is unproven; lock-in is high; effort is low. CONFIGURE: cost is staff time; maintenance by the owner; privacy and security stay in the sheet; fit with existing systems is direct; lock-in is low; effort is moderate. BUILD: cost is build time; maintenance by the team; privacy and security need review; fit with existing systems is custom; lock-in is low; effort is high. HYBRID: cost is mixed; maintenance is shared; privacy and security need both reviews; fit with existing systems is partial; lock-in is medium; effort is moderate.';}for(const rows of Object.values(labelled.sections))for(const r of rows)for(const k of Object.keys(r))if(!['setup_cost','recurring_cost','fact_quote'].includes(k))r[k]=r[k].replace(new RegExp(COST_UNKNOWN.source,'gi'),'vendor price is not yet verified');// writer format since 19415e7
const admitted=parseStructure(JSON.stringify(labelled),answers);
assert.equal(admitted.version,2,'R2: four-way Blueprint admitted');
assert.deepEqual(approaches(admitted),{W1:'CONFIGURE',W2:'CONFIGURE',W3:'CONFIGURE'},'R2: proposal follows the Blueprint recommendation');

// R3: mixed picks per workflow, each different from the first and the last option token in the text.
const mixed=JSON.parse(JSON.stringify(labelled));
const picks={W1:'CONFIGURE',W2:'BUILD',W3:'HYBRID'};
for(const r of mixed.sections['Implementation options'])r.approach=r.approach.replace(/RECOMMENDED: CONFIGURE$/,'RECOMMENDED: '+picks[r.workflow_id]);
mixed.sections['Implementation options'].find(r=>r.workflow_id==='W3').scope+=' A later BUY review is out of scope.';
assert.deepEqual(approaches(parseStructure(JSON.stringify(mixed),answers)),picks,'R3: each workflow keeps its own pick');

// R4: the owner proposal text (what run 38's proposal QA read and failed) carries the recommended approaches.
const ownerText=ownerProposalText(implementationProposal(publication(mixed)),{customerOwner:'Synthetic buyer'});
const word={BUY:'Buy',CONFIGURE:'Configure',BUILD:'Build',HYBRID:'Hybrid'};
for(const [id,pick] of Object.entries(picks))assert.match(ownerText,new RegExp(`^Workflow ${id.slice(1)} · .+ — ${word[pick]}: `,'m'),'R4: owner proposal offers '+id+' as '+pick);
assert.doesNotMatch(ownerText,/ — (?:Buy|Approach to confirm): /,'R4: never the first option, never undetermined');

// R5: the label is structure with one exact value; anything else is no recommendation and is refused at admission.
const four='BUY: a purchased tool is unverified for fit and cost. CONFIGURE: a filter view in the current sheet. BUILD: a small script with owner approval. HYBRID: configured view plus a manual fallback.';
for(const [tail,expect] of [[' RECOMMENDED: CONFIGURE','CONFIGURE'],[' RECOMMENDED: HYBRID.','HYBRID'],[' RECOMMENDED: configure',null],[' RECOMMENDED: CONFIGURE or BUILD',null],[' RECOMMENDED: CONFIGURE. RECOMMENDED: BUILD',null],[' RECOMMENDED: CONFIGURE. Owner confirms.',null],['',null],[' RECOMMENDED:BUY',null]])
 assert.equal(recommendedApproach(four+tail),expect,'R5: '+JSON.stringify(tail));
assert.equal(recommendedApproach(undefined),null);assert.equal(recommendedApproach('RECOMMENDED: BUILD'),'BUILD','a lone label is still exact');
const withTail=tail=>{const d=structureFixture();d.version=2;for(const o of d.sections['Implementation options']){o.approach=four+tail;o.tradeoff='BUY: cost is a recurring subscription; maintenance by the vendor; privacy and security depend on its data terms; fit with existing systems is unproven; lock-in is high; effort is low. CONFIGURE: cost is staff time; maintenance by the owner; privacy and security stay in the sheet; fit with existing systems is direct; lock-in is low; effort is moderate. BUILD: cost is build time; maintenance by the team; privacy and security need review; fit with existing systems is custom; lock-in is low; effort is high. HYBRID: cost is mixed; maintenance is shared; privacy and security need both reviews; fit with existing systems is partial; lock-in is medium; effort is moderate.';o.scope='Owner checks feature fit, data permissions and delivery time';o.exclusion='No ownership change or lock-in without owner approval';}return JSON.stringify(d);};
assert.equal(refusal(()=>parseStructure(withTail(' RECOMMENDED: BUILD'),answersFixture)),'ADMITTED','R5: exact label admitted');
for(const tail of [' RECOMMENDED: Build',' RECOMMENDED: BUILD or HYBRID','']) assert.match(refusal(()=>parseStructure(withTail(tail),answersFixture)),/RECOMMENDED/,'R5: refused '+JSON.stringify(tail));

// R6: the writer is told to state it.
// Paid TEST p3 (5 Dec 2026): owner QA failed a Blueprint whose prompts asked the AI to classify and compare while every other
// section limited it to drafting summary wording. The writer is told the prompts stay inside the AI role the plan gives it.
assert.match(structurePrompt(),/Every prompt asks the AI only for work the Executive summary, Architecture and Implementation options allow it to do/,'R7: prompts match the AI role');
assert.match(structurePrompt(),/RECOMMENDED: \[exactly one of BUY, CONFIGURE, BUILD or HYBRID, the single option this Blueprint recommends/,'R6: writer prompt asks for the pick');
console.log('Proposal approach checks passed: R1-R6 (run 38 real Blueprint).');
// Paid TEST batch on 909de29 (5 Dec 2026): the done-for-you proposal must say SPRY builds the steps, never the customer team.
{const o=implementationProposal(publication(admitted)).options[0];
 assert.match(o.deliverables,/^SPRY builds, configures and hands over: /,'deliverables say SPRY builds');
 assert.match(o.effort_assumptions,/[.?!] SPRY performs these build steps, except access grants and approvals, which the customer\u2019s account owner makes with SPRY guiding: /,'effort assumptions say SPRY performs the steps, admin actions stay with the account owner');
 assert.ok(!/administrator/.test(o.effort_assumptions+o.deliverables),'no IT administrator assumed (owner QA on a one-person business, 6 Dec 2026)');
 // Round 4 on 00450c7: QA refused SPRY claiming to grant access and approve the AI assistant inside the customer's systems.
 assert.match(o.deliverables,/Access grants, account approvals and admin settings inside the customer\u2019s own systems stay with whoever owns those accounts on the customer\u2019s side \(the owner, in a one-person business\)/,'admin actions stay with the account owner');}
