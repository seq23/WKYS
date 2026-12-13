// The handoff zip (owner's asks, 11 Dec 2026: step-by-step set-up for web, desktop and terminal; "We can deliver a
// handoff zip"). Proven through the real export route: the zip opens, every set-up path, paste-in file, START-HERE and a
// file per workflow is there, every vendor step names its dated official source, and an incomplete tree is refused.
// HANDOFF_ZIP_OUT=<path> also writes the fixture zip for a person to open.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel,financialInputSnapshot} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {hash} from '../server/commercial.mjs';
import {exportResponse,publicationExport} from '../server/assessment-exports.mjs';
import {COMPACT_MAX,HANDOFF_FILE} from '../server/assessment-llm-handoff.mjs';
import {handoffZipFiles,checkHandoffTree,handoffZipName,SETUP_PATHS,VENDOR_DOCS,ONE_FILE,REQUIRED_FILES} from '../server/handoff-zip.mjs';
import {structureFixtureV3,multiAnswersFixture} from './assessment-structure-fixture.mjs';
import {readStoredZip} from './activation/p1-decision-artifacts.mjs';
import {renderHandoffZip} from './replay/saved-drafts.mjs';

const answers={...multiAnswersFixture,automation_scope:'business',buyer_family:'owner',
 business_scope:'Brightline Studio, a 14-person brand design studio in Memphis',
 approval_boundary:'Every invoice, refund and client email needs the owner\'s yes'};
const doc=structureFixtureV3(answers,{n:4});
const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}),digest=await hash(report);
const pub={report,report_sha256:digest,published_at:'2026-12-06T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:digest,sections:doc.sections,financial_model:calculateFinancialModel(answers),financial_inputs:financialInputSnapshot(answers),evidence:[]}};
const ids=doc.sections['Workflow inventory'].map(w=>w.workflow_id);
assert.ok(ids.length>=4,'fixture has several workflows');

// Z1 the real route serves a private zip named for the company.
const res=await exportResponse(pub,answers,'handoff-zip',{preparedFor:'Brightline Studio'});
assert.equal(res.status,200);assert.equal(res.headers.get('Content-Type'),'application/zip');
assert.match(res.headers.get('Content-Disposition'),/filename="SPRY-AI-Handoff-Brightline-Studio\.zip"/);
assert.match(res.headers.get('Cache-Control'),/private, no-store/);
const zip=new Uint8Array(await res.arrayBuffer());
if(process.env.HANDOFF_ZIP_OUT)writeFileSync(process.env.HANDOFF_ZIP_OUT,zip);

// Z2 it opens: our reader and the system unzip both list the tree.
const entries=readStoredZip(zip),get=n=>{const b=entries.get(n);assert.ok(b,'missing in zip: '+n);return Buffer.from(b).toString('utf8');};
const dir=mkdtempSync(join(tmpdir(),'handoff-zip-'));
try{writeFileSync(join(dir,'h.zip'),zip);const listed=execFileSync('unzip',['-l',join(dir,'h.zip')],{encoding:'utf8'});for(const n of REQUIRED_FILES)assert.ok(listed.includes(n),'unzip -l lacks '+n);}
finally{rmSync(dir,{recursive:true,force:true});}

// Z3 every required file and one workflow file per workflow, none empty.
for(const n of REQUIRED_FILES)assert.ok(get(n).trim().length>40,'empty: '+n);
for(const [n,b] of entries){const t=Buffer.from(b).toString('utf8');assert.ok(!/\bundefined\b|\[object Object\]|\bNaN\b/.test(t),n+' prints a missing value');}
assert.equal(SETUP_PATHS.length,9);
for(const f of ['chatgpt-web','chatgpt-desktop','claude-web','claude-desktop','claude-code-terminal','gemini-web','gemini-terminal','codex-terminal','cursor'])assert.ok(entries.has(`1-set-up/${f}.md`),'set-up path missing: '+f);
for(const id of ids){const f=[...entries.keys()].find(n=>n.startsWith(`4-workflows/${id}-`)&&n.endsWith('.md'));assert.ok(f,'workflow file missing: '+id);
 const t=get(f);assert.match(t,/## Done-test/);assert.match(t,/## Steps, settings and prompts/);
 const accept=doc.sections['Acceptance and rollback'].find(r=>r.workflow_id===id);if(accept)assert.ok(t.includes(String(accept.test).slice(0,30)),id+' file lacks its acceptance test');}

// Z4 each set-up guide: numbered steps, a check the buyer can run, and its dated official sources; no source is invented.
const allowed=new Set(Object.values(VENDOR_DOCS.sources)),cited=new Set();
for(const [f] of SETUP_PATHS){const t=get(`1-set-up/${f}.md`);
 assert.match(t,/\n1\. .+\n2\. .+\n3\. /,f+' numbered steps');assert.match(t,/## Check it works\n\nAsk it: "/,f+' check');
 assert.match(t,/Steps checked against the vendors' own help pages on 11 December 2026:/,f+' dated');
 const urls=t.split('Steps checked against')[1].match(/https:\/\/\S+/g)||[];assert.ok(urls.length>=1,f+' sources');
 for(const u of urls){assert.ok(allowed.has(u),f+' cites an unlisted source '+u);cited.add(u);}}
for(const u of allowed)assert.ok(cited.has(u),'listed source never cited: '+u);
assert.equal(VENDOR_DOCS.checked,'2026-12-11');
// Terminal paths unzip into a folder, start the tool there and give a first prompt.
for(const f of ['claude-code-terminal','gemini-terminal','codex-terminal']){const t=get(`1-set-up/${f}.md`);assert.match(t,/Unzip this download into a folder/);assert.match(t,/cd ~\/Documents\//);assert.match(t,/first prompt/);}
assert.match(get('1-set-up/claude-code-terminal.md'),/curl -fsSL https:\/\/claude\.ai\/install\.sh \| bash/);
assert.match(get('1-set-up/codex-terminal.md'),/npm install -g @openai\/codex/);
assert.match(get('1-set-up/gemini-terminal.md'),/npm install -g @google\/gemini-cli/);

// Z5 paste-in files point at the file that is really in the zip, and the chat ones fit the 1,500-character box.
for(const n of ['CLAUDE.md','AGENTS.md','2-paste-in/CLAUDE.md','2-paste-in/gemini-skill/SKILL.md','2-paste-in/chatgpt-instructions.txt','2-paste-in/gemini-gem.txt']){const t=get(n);assert.ok(t.includes(ONE_FILE),n+' names '+ONE_FILE);assert.ok(!t.includes(HANDOFF_FILE),n+' names a file not in the zip');}
for(const n of ['2-paste-in/chatgpt-instructions.txt','2-paste-in/gemini-gem.txt'])assert.ok(get(n).length<=COMPACT_MAX,n+' over '+COMPACT_MAX);
assert.match(get('2-paste-in/gemini-skill/SKILL.md'),/^---\nname: spry-ai-blueprint\ndescription: "[^\n]+"\n---\n/);
assert.match(get('2-paste-in/.cursor/rules/spry-blueprint.mdc'),/^---\ndescription: [^\n]+\nalwaysApply: true\n---\n/);
assert.equal(get('GEMINI.md'),get('AGENTS.md'));assert.equal(get('2-paste-in/gemini-skill/'+ONE_FILE),get(ONE_FILE));

// Z6 everything-in-one.txt is today's single file (same plan text), and the old single download still works.
const one=get(ONE_FILE),old=await (await exportResponse(pub,answers,'llm-handoff',{preparedFor:'Brightline Studio'})).text();
assert.ok(one.includes(digest)&&old.includes(digest));
const plan=t=>t.split('WORKFLOW CONTEXT')[1].split('READY-MADE SETUP FILES')[0];assert.equal(plan(one),plan(old),'zip and single file carry the same plan');
assert.match(get('START-HERE.md'),/## Do this first \(about 10 minutes\)/);
for(const [f] of SETUP_PATHS)assert.ok(get('START-HERE.md').includes(`1-set-up/${f}.md`),'START-HERE lists '+f);

// Z7 an incomplete tree is refused, by name, before anything is served.
const data=await publicationExport(pub,answers),built=handoffZipFiles(data,answers,{preparedFor:'Brightline Studio'});
assert.equal(checkHandoffTree(built.files,built.workflowIds),true);
for(const drop of ['1-set-up/cursor.md','2-paste-in/AGENTS.md','START-HERE.md',[...Object.keys(built.files)].find(n=>n.startsWith('4-workflows/W2-'))]){
 const files={...built.files};delete files[drop];
 assert.throws(()=>checkHandoffTree(files,built.workflowIds),e=>e.status===500&&e.message.includes(drop.startsWith('4-workflows/')?'4-workflows/W2-':drop),'not refused: '+drop);}

// Z8 the file name never carries quotes, slashes or line breaks from the company field (header injection).
assert.equal(handoffZipName('Smith & Co. "CPA" / Tax\r\nX-Evil: 1'),'SPRY-AI-Handoff-Smith-Co-CPA-Tax-X-Evil-1.zip');
assert.equal(handoffZipName(''),'SPRY-AI-Handoff-Blueprint.zip');assert.equal(handoffZipName('Café Zoë'),'SPRY-AI-Handoff-Cafe-Zoe.zip');
// Z9 the free replay writes the same zip from its saved publication snapshot (scripts/replay-saved.mjs → handoff.zip).
{const z=readStoredZip(await renderHandoffZip(report,answers,{export:pub.export_json},{preparedFor:'Brightline Studio',publishedAt:pub.published_at}));
 for(const n of REQUIRED_FILES)assert.ok(z.has(n),'replay zip lacks '+n);
 await assert.rejects(renderHandoffZip(report,answers,null),/HANDOFF_FAILED/,'no snapshot is a named failure, never an empty zip');}
// Z10 the portal offers the zip as the main download and keeps the single file; the founder preview and the route allow it.
{const {readFileSync}=await import('node:fs');const portal=readFileSync(new URL('../assets/funnel-client.js',import.meta.url),'utf8');
 const bar=portal.slice(portal.indexOf('function buildDeliveryBar'),portal.indexOf('return bar;',portal.indexOf('function buildDeliveryBar')));
 assert.match(bar,/makeExportBtn\('handoff-zip','Download your AI handoff and setup files[^']*',null,'btn-secondary'/,'zip is a primary download');
 assert.match(bar,/primaryRow\.append\(pdfBtn,handoffBtn/,'zip sits next to the PDF');assert.match(bar,/makeExportBtn\('llm-handoff'/,'single file still offered');
 assert.match(readFileSync(new URL('../server/blueprint-founder.mjs',import.meta.url),'utf8'),/'llm-handoff','handoff-zip'\]\.includes\(format\)/,'founder preview allows the zip');
 assert.match(readFileSync(new URL('../functions/api/funnel/[[path]].js',import.meta.url),'utf8'),/\['pdf',(?:'[a-z-]+',)*'llm-handoff','handoff-zip'\]\.includes\(format\)/,'the zip is named for the buyer\'s company');}
// Z11 an unverified (legacy text) publication gets no zip: 409, never a zip built from unchecked text.
await assert.rejects(exportResponse({report:'Plain legacy text\nno structure',published_at:'2026-12-06T00:00:00Z',proposal:''},answers,'handoff-zip'),e=>e.status===409);
console.log('handoff-zip-test: ok');
