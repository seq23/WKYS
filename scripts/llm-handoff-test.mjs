// The customer's own-AI handoff (owner's ask, 6 Dec 2026): their setup built in from their intake answers, a
// "how to work with this team" brief (start, order, ask-first actions, done = the acceptance test), and optional
// ready-made setup files for Claude, ChatGPT, Gemini, Codex and Cursor. Proven through the real export route.
import assert from 'node:assert/strict';
import {parseStructure,renderStructure} from '../server/assessment-structure.mjs';
import {validateAssessmentQuality} from '../server/assessment-qa.mjs';
import {attachFinancialModel,financialInputSnapshot} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {hash} from '../server/commercial.mjs';
import {publicationExport,exportResponse} from '../server/assessment-exports.mjs';
import {renderLLMHandoff,COMPACT_MAX,HANDOFF_FILE} from '../server/assessment-llm-handoff.mjs';
import {structureFixtureV3,multiAnswersFixture} from './assessment-structure-fixture.mjs';
import {pdfPages} from './pdf-read.mjs';
import {readStoredZip} from './activation/p1-decision-artifacts.mjs';

const answers={...multiAnswersFixture,automation_scope:'business',buyer_family:'owner',
 business_scope:'Brightline Studio, a 14-person brand design studio in Memphis',
 data:'Project tracker in Google Sheets; invoices in QuickBooks Online; only the owner and studio manager see billing',
 security:'Client contracts and rates stay private; nothing is sent to a client without the studio manager',
 approval_boundary:'Every invoice, refund and client email needs the owner\'s yes',
 budget:'Up to USD 3,000 setup and USD 150 a month',customer_notes:'We care most about getting invoices out on Fridays'};
const doc=structureFixtureV3(answers,{n:4});
validateAssessmentQuality(parseStructure(JSON.stringify(doc),answers,{version:3}),answers,[]);
const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}),digest=await hash(report);
const pub={report,report_sha256:digest,published_at:'2026-12-06T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:digest,sections:doc.sections,financial_model:calculateFinancialModel(answers),financial_inputs:financialInputSnapshot(answers),evidence:[]}};
const data=await publicationExport(pub,answers);
const res=await exportResponse(pub,answers,'llm-handoff',{preparedFor:'Brightline Studio'});
assert.equal(res.status,200);assert.match(res.headers.get('Content-Disposition'),new RegExp(HANDOFF_FILE.replace('.','\\.')));
const txt=await res.text();
const block=name=>{const m=new RegExp(`Where it goes: ([^\\n]+)\\n===== BEGIN ${name.replace(/[.()/]/g,'\\$&')} =====\\n([\\s\\S]*?)\\n===== END `).exec(txt);assert.ok(m,'setup file missing: '+name);return {where:m[1],text:m[2]};};

// H1 their setup is built in, in their own words; nothing the intake answers prints as "Not specified".
for(const k of ['business_scope','data','security','approval_boundary','budget','customer_notes','tools','team','goals'])assert.ok(txt.includes(answers[k]),'intake answer missing from the handoff: '+k);
assert.ok(txt.includes('Organization: Brightline Studio'));
assert.ok(!/Not specified/.test(txt),'handoff prints Not specified');
assert.ok(txt.includes('Roles in this plan (use these names exactly): '),'roles line');
// H2 how to work with this team: start, order, ask-first list, sign-off owners, done = acceptance test.
const ids=doc.sections['Workflow inventory'].map(w=>w.workflow_id),start=doc.sections['30/60/90 roadmap'][0].workflow_id;
assert.ok(txt.includes(`Start here: ${start} — `),'start line');
assert.match(txt,/^Order: W\d[^\n]+→/m);for(const id of ids)assert.ok(new RegExp(`^Order: .*${id} `,'m').test(txt),'order lists '+id);
{const how=txt.split('HOW TO WORK WITH THIS TEAM')[1].split('APPROVED WORKFLOW CONTEXT')[0];for(const a of ['live data','sending, posting or publishing','spending money','deleting or overwriting','changing accounts, permissions'])assert.match(how,new RegExp('^Ask the workflow\'s owner \\(see Who signs off\\) first, every time, before: .*'+a,'m'),'ask-first: '+a);}
assert.ok(txt.includes(`"${answers.approval_boundary}"`),'their own approval words quoted');
assert.match(txt,/^Who signs off: W1 [^;\n]+;/m);
assert.match(txt,/Done means: the workflow's acceptance test, run as written[^\n]+gives its expected result, and its owner signs it off/);assert.match(txt,/Data in this assistant: made-up data only/);assert.match(txt,/The one thing to request at the start: the column headings/);
assert.match(txt,/ASSUMPTION/);
// H3 every planned workflow carries its acceptance test and its ready prompts.
for(const id of ids){const w=txt.split('WORKFLOW '+id+' — ')[1];assert.ok(w,'workflow '+id);const own=w.split('\nWORKFLOW ')[0];assert.match(own,/\nAcceptance test: \S/);}
assert.match(txt,/\nReady prompt 1 \(/);
// H4 optional setup files, each labelled with where it goes; ChatGPT and Gemini fit the 1,500-character box.
const claude=block('CLAUDE.md'),agents=block('AGENTS.md'),gpt=block('ChatGPT Project or custom GPT instructions'),gem=block('Gemini Gem instructions'),cursor=block('.cursor/rules/spry-blueprint.mdc');
assert.match(claude.where,/CLAUDE\.md in your project folder/);assert.match(agents.where,/AGENTS\.md/);assert.match(gpt.where,/Instructions/);assert.match(gem.where,/Gem/);assert.match(cursor.text,/^---\ndescription: [^\n]+\nalwaysApply: true\n---\n/);
for(const b of [gpt,gem])assert.ok(b.text.length<=COMPACT_MAX,'compact block over '+COMPACT_MAX+': '+b.text.length);
for(const b of [claude,agents,gpt,gem,cursor]){assert.ok(b.text.includes(HANDOFF_FILE),'points at the handoff file');assert.ok(b.text.includes('Brightline Studio'),'names the company');assert.ok(b.text.includes(start),'names the start');}
assert.match(agents.text,/## Code/);assert.ok(!/## Code/.test(claude.text));
for(const id of ids){const t=doc.sections['Acceptance and rollback'].find(r=>r.workflow_id===id).test.replace(/\s+/g,' ').trim();assert.ok(new RegExp(`^\\d+\\. ${id} [^\\n]+Owner: [^\\n]+Done when: `,'m').test(claude.text)&&claude.text.includes('Done when: '+t),'CLAUDE.md lists '+id+' with owner and its acceptance test');}
// H5 long answers still fit the compact box (clipped, never refused).
{const long={...answers,approval_boundary:'Never '.repeat(400)},big=structuredClone(data);for(const w of big.sections['Workflow inventory'])w.name='Long workflow name '.repeat(20);for(const r of big.sections['Build specifications'])r.owner='Owner role '.repeat(20);const t=renderLLMHandoff(big,long,{preparedFor:'X'.repeat(300),setupFiles:true});
 const g=/===== BEGIN ChatGPT[^\n]*=====\n([\s\S]*?)\n===== END /.exec(t)[1];assert.ok(g.length<=COMPACT_MAX,'long answers overflow: '+g.length);}
// H6 the PDF, JSON and workbook carry the handoff without the setup files, and point to them.
assert.ok(!data.llm_handoff,'publicationExport adds no handoff by itself');
const base=renderLLMHandoff(data,answers,{preparedFor:'Brightline Studio'});
assert.ok(!base.includes('===== BEGIN'));assert.match(base,/READY-MADE SETUP FILES\n\nThe downloadable handoff/);
const json=JSON.parse(await (await exportResponse(pub,answers,'json')).text());assert.ok(json.llm_handoff.includes(answers.approval_boundary),'json handoff carries their setup');
// H7 the same words typed into two questions print once.
{const t=renderLLMHandoff(data,{...answers,security:answers.approval_boundary},{});assert.equal(t.split(answers.approval_boundary).length-1,2,'repeated answer printed more than once in setup and the quote');}
// H8 the decision packet's PDFs are for leadership: no handoff (it quotes private intake answers); the main PDF keeps it.
{const zip=readStoredZip(Buffer.from(await (await exportResponse(pub,answers,'decision-zip')).arrayBuffer()));let pdfs=0;
 for(const [n,b] of zip)if(n.endsWith('.pdf')){pdfs++;assert.ok(!pdfPages(b).flat().join(' ').includes('Implementation Handoff'),n+' carries the AI handoff');}
 assert.ok(pdfs>=3,'decision PDFs read');
 const main=pdfPages(Buffer.from(await (await exportResponse(pub,answers,'pdf')).arrayBuffer())).flat().join(' ');assert.ok(main.includes('Your AI handoff file')&&!main.includes('Implementation Handoff'),'main PDF points to the handoff file, never reprints it (buyer read 6 Dec 2026)');}
console.log('llm-handoff-test: ok');
