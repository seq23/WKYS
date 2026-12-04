// Citation admission and stray-brace tolerance, on a real Claude Blueprint (run 35, synthetic TEST intake).
// Run 37: a prompt template's 'SOURCE: [paste]' was refused as an unverified citation and the Blueprint was held.
// Run 36: one stray closing brace after a complete Blueprint spent the only repair call.
// A real unverified citation (unknown link, evidence ID, DOI, named source) is still refused.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseStructure} from '../server/assessment-structure.mjs';
import {validateAssessmentQuality,referenceFinding} from '../server/assessment-qa.mjs';
const dir=new URL('./e2e/fixtures/ai-replay/',import.meta.url);
const raw=readFileSync(new URL('claude-blueprint.txt',dir),'utf8'),answers=JSON.parse(readFileSync(new URL('intake-answers.json',dir),'utf8'));
const admit=doc=>validateAssessmentQuality(doc,answers,[]);
const code=fn=>{try{fn();return 'ADMITTED';}catch(e){return (/Assessment QA ([A-Z_]+):|Structured assessment: (.+)$/.exec(e.message)||[])[1]||(/Structured assessment: (.+)$/.exec(e.message)||[])[1]||e.message;}};
const edited=(heading,key,value,i=0)=>{const doc=parseStructure(raw,answers);doc.sections[heading][i][key]=value;return doc;};
assert.equal(code(()=>admit(parseStructure(raw,answers))),'ADMITTED','baseline Blueprint admitted');

// Run 37's exact prompt text (Personalized prompt library / record 1 / prompt): input slots are the template's design.
const run37='Compare these two lists of project IDs. List IDs present in SOURCE but missing from EXPORT, and IDs in EXPORT not in SOURCE. SOURCE: [paste] EXPORT: [paste]';
assert.equal(code(()=>admit(edited('Personalized prompt library','prompt',run37))),'ADMITTED','run 37: prompt template input slot is not a citation');
for(const slot of ['Source: <export tab>','Source: {{rows}}','Citation: ...'])assert.equal(code(()=>admit(edited('Personalized prompt library','prompt','Check each row against the list. '+slot))),'ADMITTED','template slot '+slot);

// The same slot outside a template field is an unfinished template, routed to repair like other structure findings.
assert.equal(code(()=>admit(edited('Executive summary','strategy','Run three bounded workflows. Source: [paste]'))),'TEMPLATE_PLACEHOLDER');
assert.equal(code(()=>admit(edited('Executive summary','strategy','The owner [insert name] approves every draft.'))),'TEMPLATE_PLACEHOLDER');

// Real unverified citations are still refused.
for(const v of ['Teams like this cut errors in half. Source: Gartner 2024 automation survey','See https://example.com/report for the method','Prices follow E7','Method from doi: 10.1000/182','Citation: McKinsey Global Institute'])
 assert.equal(code(()=>admit(edited('Executive summary','strategy',v))),'UNVERIFIED_REFERENCE',v);

// A citation that points at the order's own intake answer or research is admitted.
assert.equal(code(()=>admit(edited('Executive summary','strategy','Run three bounded workflows. Source: Reduce delays preparing draft invoices'))),'ADMITTED','cites an intake answer');
assert.equal(code(()=>admit(edited('Executive summary','strategy','Run three bounded workflows. Source: your intake'))),'ADMITTED','cites the intake');
const evidence=[{id:'E1',source_url:'https://vendor.example/pricing'}];
assert.equal(referenceFinding('Pricing per E1, see https://vendor.example/pricing.',{heading:'Executive summary',key:'strategy',evidence}),null,'own evidence ID and URL');
assert.equal(referenceFinding('Pricing per E2.',{heading:'Executive summary',key:'strategy',evidence}),'UNVERIFIED_REFERENCE','evidence ID the order does not have');
assert.equal(referenceFinding('See https://vendor.example/other.',{heading:'Executive summary',key:'strategy',evidence}),'UNVERIFIED_REFERENCE','URL the order does not have');

// Run 36: a stray closing brace after a complete document is tolerated; prose or a cut-off document is still invalid.
assert.equal(code(()=>admit(parseStructure(raw+'}',answers))),'ADMITTED','run 36: one stray brace');
assert.equal(code(()=>admit(parseStructure(raw+'\n}]\n```',answers))),'ADMITTED','stray brackets and a closing fence');
assert.equal(code(()=>parseStructure(raw+' Hope this helps!',answers)),'Invalid JSON.','prose after the document');
assert.equal(code(()=>parseStructure(raw+raw,answers)),'Invalid JSON.','a second document');
assert.equal(code(()=>parseStructure(raw.slice(0,-2),answers)),'Invalid JSON.','a cut-off document');
console.log('Admission references: run 37 prompt slot admitted, slot outside a template refused as TEMPLATE_PLACEHOLDER, unknown source/link/evidence/DOI refused, own intake and evidence admitted; run 36 stray brace tolerated, prose or cut-off still invalid.');
