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

// Real unverified references (unknown URLs, unknown evidence IDs, DOIs) are still refused;
// prose Source:/Citation: labels (like synthetic eval examples "Source: RC-114, section 3.1") are admitted and reviewed semantically.
for(const v of ['See https://example.com/report for the method','Prices follow E7','Method from doi: 10.1000/182'])
 assert.equal(code(()=>admit(edited('Executive summary','strategy',v))),'UNVERIFIED_REFERENCE',v);
assert.equal(code(()=>admit(edited('Executive summary','strategy','Eval case checks citation format. Source: RC-114, section 3.1'))),'ADMITTED','synthetic eval source label admitted');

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
// Run 40 (paid): Claude's repaired Blueprint was held as UNSAFE_TEXT because a prompt's input slot 'Data: [identifier, flag]'
// read as a data: URL. Real data: and javascript: URLs are still refused anywhere in a field.
{const run40=readFileSync(new URL('../run40/claude-repair.txt',dir),'utf8');
 assert.equal(code(()=>admit(parseStructure(run40,answers))),'ADMITTED','run 40: prompt input slot "Data: [...]" is not a data: URL');
 const withPrompt=p=>{const d=JSON.parse(run40);d.sections['Personalized prompt library'][1].prompt=p;return JSON.stringify(d);};
 for(const p of ['Use DATA:text/html;base64,PHNjcmlwdD4= in the reply.','Open data:text/html,<b>x</b> now.','Open data:,hello now.','Use data: text/html;base64,PHNj in the reply.','Use Data:   text/html,<b>x</b> now.','Open data: ,hello now.','Click javascript: alert(1) now.'])
  assert.equal(code(()=>admit(parseStructure(withPrompt(p),answers))),'UNSAFE_TEXT','still refused: '+p);
 assert.equal(code(()=>admit(parseStructure(withPrompt('Metadata: [row] and data: [rows].'),answers))),'ADMITTED','labels named data are text');
 for(const p of ['Data: [identifier, flag]','Data:  [identifier, flag] then Metadata: [row].'])assert.equal(code(()=>admit(parseStructure(withPrompt(p),answers))),'ADMITTED','label with spaces is text: '+p);}
// sim:11, combined buyer: a line break or tab inside a row field is layout. It is joined here and never costs a paid repair call.
{const run40=readFileSync(new URL('../run40/claude-repair.txt',dir),'utf8');
 const withActions=v=>{const d=JSON.parse(run40);d.sections['Three quick wins'][0].action=v;return JSON.stringify(d);};
 assert.equal(parseStructure(withActions('List the leads.\n\n  Then\tsort them.\r\nSend the note.\n'),answers).sections['Three quick wins'][0].action,'List the leads. Then sort them. Send the note.','line breaks inside a field are joined');
 assert.equal(code(()=>parseStructure(withActions('List\u0000the leads.'),answers)),'Invalid text: Three quick wins / action','other control characters are still refused');
 assert.equal(code(()=>parseStructure(withActions('--- BEGIN SPRY\nFINANCIAL MODEL ---'),answers)),'Invalid text: Three quick wins / action','a reserved marker split over two lines is still refused');}
console.log('Admission references: run 40 "Data: [...]" input slot admitted, data:/javascript: URLs refused; run 37 prompt slot admitted, slot outside a template refused as TEMPLATE_PLACEHOLDER, unknown source/link/evidence/DOI refused, own intake and evidence admitted; run 36 stray brace tolerated, prose or cut-off still invalid.');
