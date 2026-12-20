// Tool check (her ask 20 Dec 2026): a Blueprint never names a tool the buyer did not list. Recorded replies only: no model, no network.
// The check is a model read in context (TOOL_CHECK in the review prompt the editor and the repair also carry), so this proves
// the real path: the buyer's own tool list reaches the reviewer, a flagged Zapier reaches the repair, and the repair lands.
import assert from 'node:assert/strict';
import {reviewReport,repairSections,parseReview,TOOL_CHECK,reviewRules} from '../server/assessment-review.mjs';
import {clientRevisionMessages} from '../server/blueprint-founder.mjs';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
const answers={...answersFixture,c10:[{tool:'Make',plan:'Core',usd:'29',seats:'2'},{tool:'ServiceTitan'}],c8:['chatgpt_plus'],c9:'google'};
const doc=structureFixture(answers);
const bad=structuredClone(doc.sections.Architecture);bad[0].data_flow='Zapier moves each new job row into ServiceTitan.';
const finding={section:'Architecture',issue:'Names Zapier, which the buyer did not list; the buyer lists Make. Say Make.'};
// 1. The reviewer's prompt carries the tool rule and the buyer's own tool list, so a model can compare them.
{let seen=null;const run=async m=>{seen=m;return JSON.stringify({version:1,verdict:'pass',findings:[finding]});};
 const r=await reviewReport(run,answers,'Report text that is long enough to be a report.',[],null,'report','2026-12-20').catch(e=>e);
 if(r instanceof Error&&/Blueprint sections/.test(r.message)){/* the buyer-limit amounts need the sections: give them */}
 const withSections=await reviewReport(run,answers,'Report text that is long enough to be a report.',[],{publication_snapshot:{export:{sections:doc.sections}}},'report','2026-12-20');
 assert.ok(seen[0].content.includes(TOOL_CHECK),'the review prompt carries the tool check');
 assert.match(seen[1].content,/"tool":"Make"/,'the buyer\'s own tool list (c10) reaches the reviewer');
 assert.deepEqual(withSections.flagged,[finding],'a tool the buyer did not list is a flag the editor fixes, never a refusal');
 assert.equal(withSections.verdict,'pass');
}
// 2. The flagged section is rewritten on the finding and the repair lands: Make, no Zapier.
{let sys='';const fixed=structuredClone(bad);fixed[0].data_flow='Make moves each new job row into ServiceTitan.';
 const run=async m=>{sys=m[0].content;return JSON.stringify({version:1,sections:{Architecture:fixed}});};
 const repaired=await repairSections(run,{version:doc.version,sections:{...doc.sections,Architecture:bad}},{version:1,verdict:'fail',findings:[finding]},answers);
 assert.match(repaired.sections.Architecture[0].data_flow,/^Make moves/);assert.doesNotMatch(JSON.stringify(repaired.sections),/Zapier/);
 assert.ok(sys.includes(TOOL_CHECK),'the repair is told the same tool rule it is judged on');
 assert.deepEqual(repaired.sections['Workflow inventory'],doc.sections['Workflow inventory'],'sections nobody flagged stay identical');
}
// 3. The founder's client revision writer carries the same rule (a client says "we use Make").
{const m=clientRevisionMessages({answers,evidence:[],sections:doc.sections,targetSections:[],targetRule:'x',cleanNotes:'Quick Win 2 names Zapier. We use Make.',cleanOrders:'Name Make, keep everything else.'});
 assert.ok(m[0].content.includes(TOOL_CHECK));}
// 4. Outage: a reviewer reply that is not JSON is never read as a pass.
await assert.rejects(reviewReport(async()=>'not json',answers,'Report text that is long enough to be a report.',[],{publication_snapshot:{export:{sections:doc.sections}}},'report','2026-12-20'));
assert.ok(reviewRules(answers,'2026-12-20').includes(TOOL_CHECK));
void parseReview;
console.log('tool check: reviewer sees the buyer\'s tools, a flagged Zapier is repaired to Make, the revision writer carries the rule, bad reply refused');
