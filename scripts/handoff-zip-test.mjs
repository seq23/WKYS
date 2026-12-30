// The handoff kit in the PD88 tree (frozen v7 design PD88, PD156, PD157; owner's asks, 11 Dec 2026: step-by-step set-up for web, desktop and terminal; "We can deliver a
// handoff zip"). Proven through the real export route: the zip opens, every set-up path, paste-in file, START-HERE and a
// file per workflow is there, every vendor step names its dated official source, and an incomplete tree is refused.
// HANDOFF_ZIP_OUT=<path> also writes the fixture zip for a person to open.
import {slideGroups,trackerRows} from '../server/plan-tracker.mjs';
import assert from 'node:assert/strict';
import {weekOneSteps} from '../server/handoff-zip.mjs';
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
import {handoffZipFiles,checkHandoffTree,kitFindings,handoffZip,handoffZipName,recommendMode,modeForAi,SETUP_PATHS,VENDOR_DOCS,ONE_FILE,REQUIRED_FILES,MODES,MODE_HEADING,TERMINAL_SAFETY} from '../server/handoff-zip.mjs';
import {businessLeaks,laneData,laneAnswers} from '../server/blueprint-lanes.mjs';
import {legacyProjection} from '../assets/intake-v2.js';
import {readFileSync} from 'node:fs';
import {structureFixtureV3,multiAnswersFixture} from './assessment-structure-fixture.mjs';
import {readStoredZip} from './activation/p1-decision-artifacts.mjs';
import {finishPrompt} from '../server/blueprint-writer.mjs';
import {renderDelivery} from './replay/saved-drafts.mjs';
import {listItems} from '../server/card-parts.mjs';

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
assert.match(res.headers.get('Content-Disposition'),/filename="SPRY-AI-Kit-Brightline-Studio\.zip"/);
assert.match(res.headers.get('Cache-Control'),/private, no-store/);
const zip=new Uint8Array(await res.arrayBuffer());
if(process.env.HANDOFF_ZIP_OUT)writeFileSync(process.env.HANDOFF_ZIP_OUT,zip);

// The route hands the Blueprint's decisions to the kit, so START-HERE drops the dated holiday opening.
{const dated=structuredClone(doc);for(const r of dated.sections['30/60/90 roadmap'])r.action='Operations (weeks 1-2): Do nothing new over Christmas. Open the calendar.';
 const report=attachFinancialModel(renderStructure(dated),answers,{draft:true}),sha=await hash(report);
 const served=await exportResponse({...pub,report,report_sha256:sha,export_json:{...pub.export_json,report_sha256:sha,sections:dated.sections,decisions:{holidays:[{moves:'Do nothing new over Christmas',live:''}]}}},answers,'handoff-zip',{preparedFor:'Brightline Studio'});
 const start=Buffer.from(readStoredZip(new Uint8Array(await served.arrayBuffer())).get('START-HERE.md')).toString('utf8');
 assert.match(start,/1\. Open the calendar\./);assert.doesNotMatch(start,/new over Christmas/,'the served kit keeps the dated opening');}

// Z2 it opens: our reader and the system unzip both list the tree, and CHECKSUMS.txt verifies with the system checker.
const entries=readStoredZip(zip),get=n=>{const b=entries.get(n);assert.ok(b,'missing in zip: '+n);return Buffer.from(b).toString('utf8');};
// K7 (trial 15 Dec 2026): grow/growth-moves.md carries each move's steps (week-1 steps point at its prompt), and each
// workflow's review rule carries its Automation inventory gate as well as the Security and permissions review point.
{const moves=doc.sections['Growth moves']||[];assert.ok(moves.length,'fixture has growth moves');const gm=get('grow/growth-moves.md');
 for(const m of moves){assert.match(gm,/### Steps/);for(const step of listItems(m.steps))assert.ok(gm.includes(step.trim()),'growth move step missing: '+step.slice(0,40));}
 const one=get(`your-ai-system/${ONE_FILE}`);
 for(const id of ids){const g=doc.sections['Automation inventory'].find(r=>r.workflow_id===id).human_gate;const line=one.split('\n').find(l=>l.includes(`${id} `)&&l.includes('a person reviews before anything is used for real'))||'';assert.ok(line.includes(g.trim().replace(/[.\s]*$/,'')),`${id} gate missing from its review rule`);}}
const dir=mkdtempSync(join(tmpdir(),'handoff-zip-'));
try{writeFileSync(join(dir,'h.zip'),zip);const listed=execFileSync('unzip',['-l',join(dir,'h.zip')],{encoding:'utf8'});for(const n of [...REQUIRED_FILES,'CHECKSUMS.txt'])assert.ok(listed.includes(n),'unzip -l lacks '+n);
 execFileSync('unzip',['-q',join(dir,'h.zip'),'-d',join(dir,'x')]);
 const ok=execFileSync('shasum',['-a','256','-c','CHECKSUMS.txt'],{cwd:join(dir,'x'),encoding:'utf8'});
 assert.equal(ok.trim().split('\n').length,entries.size-1,'every file but CHECKSUMS.txt is listed');assert.doesNotMatch(ok,/FAILED/);}
finally{rmSync(dir,{recursive:true,force:true});}

// Z3 the PD88 tree: named folders, never numbered; every required file and one workflow file per workflow, none empty.
for(const n of REQUIRED_FILES)assert.ok(get(n).trim().length>40,'empty: '+n);
for(const n of entries.keys())assert.doesNotMatch(n,/^\d-|\/\d-/,'numbered folder: '+n);
for(const n of ['CLAUDE.md','AGENTS.md','GEMINI.md',ONE_FILE])assert.ok(!entries.has(n),'root duplicate retired (PD88): '+n);
for(const [n,b] of entries){const t=Buffer.from(b).toString('utf8');assert.ok(!/\bundefined\b|\[object Object\]|\bNaN\b/.test(t),n+' prints a missing value');}
assert.equal(SETUP_PATHS.length,13); // 29 Dec 2026: Copilot, Grok, Amazon Bedrock and any other AI added
for(const id of ids){const f=[...entries.keys()].find(n=>n.startsWith(`workflows/${id}-`)&&n.endsWith('.md'));assert.ok(f,'workflow file missing: '+id);
 const t=get(f);assert.match(t,/## Done-test/);assert.match(t,/## Steps, settings and prompts/);
 // The kit holds no practice cases, so every workflow file says who writes them (the division kit of 28 Dec 2026).
 assert.match(t,/ask your AI to write them first: as many as the step says/);
 // A fallback that names a person without edit access has a way through that widens nobody's access.
 assert.match(t,/## Stepping in for someone\n\nIf a step asks you to enter figures or give a yes and you cannot open or edit the file it names/);
 const accept=doc.sections['Acceptance and rollback'].find(r=>r.workflow_id===id);if(accept)assert.ok(t.includes(String(accept.test).slice(0,30)),id+' file lacks its acceptance test');}
assert.deepEqual(JSON.parse(get('your-answers.json')),answers,'your-answers.json is the buyer\'s own answers');

// Z4 each per-tool guide: numbered steps, a check the buyer can run, and its dated official sources; no source is invented.
const allowed=new Set(Object.values(VENDOR_DOCS.sources)),cited=new Set();
for(const [f] of SETUP_PATHS){const t=get(`your-ai-system/${f}.md`);
 assert.match(t,/\n1\. .+\n2\. .+\n3\. /,f+' numbered steps');assert.match(t,/## Check it works\n\nAsk it: "/,f+' check');
 // The any-AI guide names no vendor, so it cites none (29 Dec 2026).
 if(f==='web/any-ai'){assert.doesNotMatch(t,/Steps checked against/,f+' cites no vendor');assert.match(t,/works in any AI/,f);continue;}
 const day=Object.keys(VENDOR_DOCS.read_on).some(k=>t.includes(VENDOR_DOCS.sources[k]))?'29 December 2026':'11 December 2026';
 assert.match(t,new RegExp(`Steps checked against the vendors' own help pages on ${day}:`),f+' dated');
 const urls=t.split('Steps checked against')[1].match(/https:\/\/\S+/g)||[];assert.ok(urls.length>=1,f+' sources');
 for(const u of urls){assert.ok(allowed.has(u),f+' cites an unlisted source '+u);cited.add(u);}
 for(const m of t.matchAll(/your-ai-system\/[A-Za-z0-9_./-]+\.(mdc|md|txt)\b/g))assert.ok(entries.has(m[0]),f+' points at a missing file '+m[0]);}
for(const u of allowed)assert.ok(cited.has(u),'listed source never cited: '+u);
assert.equal(VENDOR_DOCS.checked,'2026-12-11');
// The Cursor guide cites the official page that shows the Grok Build name, and claims no docs host it was not checked against.
{const t=get(SETUP_PATHS.map(([f])=>`your-ai-system/${f}.md`).find(f=>/cursor/.test(f)));
 assert.ok(t.includes('https://cursor.com/grok-4-5')&&/Grok Build/.test(t),'Cursor guide: the rename source and the name');
 assert.doesNotMatch(t,/docs\.grok\.com/,'Cursor guide: no unconfirmed docs host');}
for(const f of ['terminal-mode/claude-code','terminal-mode/gemini-cli','terminal-mode/codex-cli']){const t=get(`your-ai-system/${f}.md`);assert.match(t,/Unzip your kit into a folder/);assert.match(t,/cd ~\/Documents\/[^ ]+\/your-ai-system/);assert.match(t,/first prompt/);}
assert.match(get('your-ai-system/terminal-mode/claude-code.md'),/curl -fsSL https:\/\/claude\.ai\/install\.sh \| bash/);

// Z5 paste-in files point at the file that is really in the kit, and the chat ones fit the 1,500-character box.
for(const n of ['your-ai-system/CLAUDE.md','your-ai-system/AGENTS.md','your-ai-system/skills/gemini-skill/SKILL.md','your-ai-system/chatgpt-instructions.txt','your-ai-system/gemini-gem.txt']){const t=get(n);assert.ok(t.includes(ONE_FILE),n+' names '+ONE_FILE);assert.ok(!t.includes(HANDOFF_FILE),n+' names the old file');}
for(const n of ['your-ai-system/chatgpt-instructions.txt','your-ai-system/gemini-gem.txt'])assert.ok(get(n).length<=COMPACT_MAX,n+' over '+COMPACT_MAX);
assert.match(get('your-ai-system/skills/gemini-skill/SKILL.md'),/^---\nname: spry-ai-blueprint\ndescription: "[^\n]+"\n---\n/);
assert.match(get('your-ai-system/skills/cursor/.cursor/rules/spry-blueprint.mdc'),/^---\ndescription: [^\n]+\nalwaysApply: true\n---\n/);
assert.equal(get('your-ai-system/GEMINI.md'),get('your-ai-system/AGENTS.md'));assert.equal(get('your-ai-system/skills/gemini-skill/'+ONE_FILE),get('your-ai-system/'+ONE_FILE));

// Z6 everything-in-one.txt is today's single file (same plan text), and the old single download still works.
const one=get('your-ai-system/'+ONE_FILE),old=await (await exportResponse(pub,answers,'llm-handoff',{preparedFor:'Brightline Studio'})).text();
assert.ok(one.includes(digest)&&old.includes(digest));
const plan=t=>t.split('WORKFLOW CONTEXT')[1].split('READY-MADE SETUP FILES')[0];assert.equal(plan(one),plan(old),'kit and single file carry the same plan');

// Z7 PD156: every setup guide carries the three modes, the recommended one first; the terminal parts carry the four safety
// lines; a non-technology owner is recommended web and its recommended section has no terminal command.
const setup=get('your-ai-system/SETUP.md');
assert.equal(recommendMode(answers).mode,'web');
const at=MODES.map(m=>setup.indexOf(MODE_HEADING[m.id]));assert.ok(at.every(i=>i>0),'three modes');assert.ok(at[0]<at[1]&&at[0]<at[2],'recommended (web) first');
assert.match(setup,/## Web mode \(recommended for you\)/);
for(const f of ['your-ai-system/SETUP.md','your-ai-system/terminal-mode/SETUP-PROMPT.md',...SETUP_PATHS.filter(x=>x[1]==='terminal').map(x=>`your-ai-system/${x[0]}.md`)])for(const l of TERMINAL_SAFETY)assert.ok(get(f).includes(l),f+' lacks safety line: '+l);
assert.equal(TERMINAL_SAFETY.length,4);
// PD157: the four top-level files, the Day 1 box and the coach; every file the coach names is in the tree.
const start=get('START-HERE.md');assert.match(start,/## Day 1: start here/);assert.match(start,/Mac:.*Windows:.*Chromebook:/s,'unzip steps per device when the device is not known');
assert.ok(start.indexOf('Turn off training')<start.indexOf('Attach START-HERE.md'),'training off before any file is attached');
const coach=get('SETUP-GUIDE-PROMPT.md');for(const q of [/how much time/i,/which computer/i,/sign off/i])assert.match(coach,q);
assert.match(coach,/write them first, as many as the step names/);
// K4 (hostile read 15 Dec 2026): the coach walks the Blueprint's own week-1 steps; no generic safety-app step, no settings step citing a file without them, no day-1 "first win" before the build.
assert.doesNotMatch(coach,/authenticator|Step 0b|Your first win|training and memory off|pause after steps 2, 4 and 6|done looks like|If this fails/,'generic coach step back');
assert.match(coach,/- Step W1\.1: Your Blueprint's week-1 step 1, as written: Week 1: run the /,'week-1 step not carried verbatim');
// The domain question only where the kit has a page to put on a domain; settings (training off) come before the first real use; the rollout follows the roadmap's own days, never one workflow at a time.
assert.equal(/logins? for your domain/i.test(coach),entries.has('dashboard/SETUP.md'),'domain question only with a dashboard');
assert.match(coach,/Nothing goes live and no real record is used before the date the Blueprint gives for it/,'coach keeps the Blueprint dates');
{const ws=weekOneSteps({sections:{'First five weeks':[{week:'1',actions:'One setup, 8 hours. Step 1: mark each client allowed or manual. Step 2: turn off ChatGPT Plus training (pause). Step 3: labels and filters.'}]}});
 assert.deepEqual(ws.map(w=>[w.n,w.pause]),[['1',false],['2',true],['3',false]],'week-1 steps parsed with their pause points');
 assert.equal(ws[1].text,'turn off ChatGPT Plus training (pause).');}
for(const n of ['your-ai-system/rollout.md',`your-ai-system/${ONE_FILE}`,'your-ai-system/CLAUDE.md'])if(entries.has(n))assert.doesNotMatch(get(n),/one workflow at a time|begin the next only after/i,n+': no one-at-a-time rollout');
assert.match(coach,/password, card number, two-step code or key/);
assert.match(get('GATHER-FIRST.md'),/never ask for your passwords, codes or card/);
assert.match(get('GATHER-FIRST.md'),/\| What and why \| Required\? \| Price \| Who pays \| Card asked\? \| Cheapest that works \|/);
// One gather list, holding what only the buyer can do and what they sign up for; no file that only points to it.
assert.match(get('GATHER-FIRST.md'),/\n## What only you can do\n\n\S[\s\S]*\n## What you'll sign up for, and what may cost money\n\n\S/);
for(const n of ['ONLY-YOU-CAN-DO.md','SIGN-UP-AND-BUY.md'])assert.ok(!entries.has(n),n+' held only a pointer');
assert.match(get('RUN-LEAN.md'),/Use your plan for the work you do yourself/);
// Every file the brief sends the AI to is really in the kit (27 Dec 2026: it named numbered files the kit has never had).
for(const n of ['your-ai-system/CLAUDE.md','your-ai-system/AGENTS.md','your-ai-system/GEMINI.md']){const line=get(n).split('\n').find(l=>l.includes('split by part there'));assert.ok(line,n+' says where the parts are');
 const named=line.split('split by part there')[1].match(/[\w.-]+(?:\/[\w.-]*)*(?:\.md|\/)/g)??[];assert.equal(named.length,4,n+': '+named);
 for(const f of named)assert.ok([...entries.keys()].some(e=>f.endsWith('/')?e.startsWith(f):e===f),n+' names a file the kit does not hold: '+f);}
for(const n of ['your-ai-system/CLAUDE.md','your-ai-system/AGENTS.md','your-ai-system/GEMINI.md'])assert.match(get(n),/## Run lean/,n+' carries the lean efficiency rules');

// Z8 every refusal (fails closed, 500): a missing file, a guide missing a setup mode, a terminal guide missing a safety line,
// a terminal command in a non-technology buyer's recommended mode, a coach step naming a file not in the tree, an
// affiliate link (notice 2).
const data=await publicationExport(pub,answers),built=handoffZipFiles(data,answers,{preparedFor:'Brightline Studio'});
// One word and one list (owner ruling 27 Dec 2026): every rule says the Approver; who that is stands once, in the file
// the buyer's AI reads first, from the plan's decided approver and never the person who runs the work.
{const id=data.sections['Workflow inventory'][0].workflow_id;
 const kit=decisions=>handoffZipFiles(data,answers,{decisions}).files;
 const k=kit({workflows:[{workflow_id:id,approver:'Portco CFO or COO'}]});
 assert.match(k['governance/rules.md'].split('\n## ')[1],/- Who says yes: the Approver\n/);
 assert.match(k['YOUR-SETUP.md'],new RegExp(`${id} [^\\n]*: Portco CFO or COO`),'two people may approve: the list says so');
 assert.deepEqual(Object.keys(k).filter(f=>f.endsWith('.md')&&k[f].includes('Portco CFO or COO')),['YOUR-SETUP.md'],'the name stands in one file only');
 const [a,b]=data.sections['Workflow inventory'].map(w=>w.workflow_id),two=kit({workflows:[{workflow_id:a,approver:'COO'},{workflow_id:b,approver:'Office manager'}]});
 assert.match(two['YOUR-SETUP.md'],/it means the person named below for that piece of work\./,'two approvers: "the Approver" is not one person');
 assert.match(k['YOUR-SETUP.md'],/this is who that is\./);
 const blank=kit({workflows:[]});
 assert.match(blank['YOUR-SETUP.md'],/Approver: you choose ______/);
 assert.doesNotMatch(blank['YOUR-SETUP.md'],new RegExp(`Approver[^\\n]*${data.sections['Workflow inventory'][0].owner}`),'no answer: a blank, never the owner');}
// The legal gate the plan row carries is in the kit's rules, on the slides and in the tracker's go-live cell.
{const gate="Legal gate before this goes live (owner: CFO, due Thursday 31 December 2026): get counsel's written answer to this question. Is consent needed? It does not go live until that answer is in.";
 const gated=structuredClone(data),row=gated.sections['Prioritized opportunities'][0],id=row.workflow_id;row.effort=`1 hour of setup in week 1; live in week of Mon 4 Jan 2027 (week 3). ${gate}`;
 gated.decisions={workflows:[{workflow_id:id,go_live_week:3}]};
 assert.ok(handoffZipFiles(gated,answers,{decisions:gated.decisions}).files['governance/rules.md'].includes(gate),'kit rules');
 assert.ok(JSON.stringify(slideGroups(gated,answers)).includes(gate),'slides');
 assert.ok(JSON.stringify(trackerRows(gated,answers)).includes("(week 3), only with counsel's written answer in hand"),'tracker go-live');}
const opts={rec:built.rec,technical:built.technical};
// The plan's evidence codes never reach the buyer bare: the sign-up table shows the Blueprint's source numbers (solo read 9).
{const d=structuredClone(data);d.sections['Cost assumptions'][0].verification='E2 lists this seat at USD 7';
 assert.match(d.report,/Unknowns \/ assumptions: /);d.report=d.report.replace('Unknowns / assumptions: ','Unknowns / assumptions: E2 price. ')+'\nResearch evidence (cached public vendor observations; not a customer quote)\nE2 — Example Vendor\nSource: https://example.com/pricing\nRetrieved: 2026-12-12T12:00:00.000Z\nSHA-256: '+'0'.repeat(64)+'\nSource type: vendor page\n';
 const g=handoffZipFiles(d,answers,{}).files['GATHER-FIRST.md'];
 assert.doesNotMatch(g,/\bE2 lists/);assert.match(g,/As written in your Blueprint: Source \d+ lists this seat/);assert.match(g,/Source numbers are the ones in your Blueprint\./);}
assert.equal(checkHandoffTree(built.files,built.workflowIds,opts),true);
const refused=(files,re,why)=>assert.throws(()=>checkHandoffTree(files,built.workflowIds,opts),e=>e.status===500&&re.test(e.message),'not refused: '+why);
for(const drop of ['YOUR-SETUP.md','GATHER-FIRST.md','your-ai-system/terminal-mode/cursor.md','your-ai-system/AGENTS.md','START-HERE.md',[...Object.keys(built.files)].find(n=>n.startsWith('workflows/W2-'))]){
 const files={...built.files};delete files[drop];refused(files,new RegExp((drop.startsWith('workflows/')?'workflows/W2-':drop).replace(/[.]/g,'\\.')),drop);}
for(const m of MODES)refused({...built.files,'your-ai-system/SETUP.md':built.files['your-ai-system/SETUP.md'].replace(MODE_HEADING[m.id],'## Other')},new RegExp('setup mode missing.*'+m.title),'guide missing '+m.title+' mode');
refused({...built.files,'your-ai-system/terminal-mode/SETUP-PROMPT.md':built.files['your-ai-system/terminal-mode/SETUP-PROMPT.md'].replaceAll(TERMINAL_SAFETY[3],'')},/terminal safety line missing/,'safety line');
refused({...built.files,'your-ai-system/web/claude.md':built.files['your-ai-system/web/claude.md']+'\n9. Run: git clone x\n'},/recommended guide web\/claude carries a terminal command/,'command in the recommended guide');
refused({...built.files,'your-ai-system/SETUP.md':built.files['your-ai-system/SETUP.md'].replace('Nothing to install.','Nothing to install. Run: npm install -g x')},/recommended web mode in your-ai-system\/SETUP\.md carries a terminal command/,'command in the recommended section');
refused({...built.files,'SETUP-GUIDE-PROMPT.md':built.files['SETUP-GUIDE-PROMPT.md']+'\n- Step 9: x. Files: `dashboard/NOT-SHIPPED.md`\n'},/coach names a missing file: dashboard\/NOT-SHIPPED\.md/,'coach file');
refused({...built.files,'governance/rules.md':built.files['governance/rules.md']+'\nhttps://vendor.example/signup?ref=spry\n'},/affiliate/,'affiliate link');

// Z9 the mode follows the buyer (PD156): a technology buyer gets terminal first; an inside-company buyer whose IT allows only
// the browser gets web, with the other modes marked for IT and a send-ready IT request; "you decide" means web.
assert.equal(recommendMode({buyer_family:'technology'}).mode,'terminal');
// The terminal default is only for an AI with a terminal tool of its own: a Bedrock-only company gets web, a Claude one terminal.
{const tech=recommendMode({buyer_family:'technology'}),bed=modeForAi(tech,{},{name:'Amazon Bedrock'});
 assert.equal(bed.mode,'web');assert.deepEqual([...bed.allowed],['web']);
 assert.equal(modeForAi(tech,{},{name:'Copilot'}).mode,'web');
 assert.equal(modeForAi(tech,{},{name:'your company\'s approved AI'}).mode,'terminal','no AI named: PD120 stands');
 assert.equal(modeForAi(tech,{},{name:'Claude'}).mode,'terminal');
 assert.equal(modeForAi(recommendMode({buyer_family:'technology',ai_mode:'terminal'}),{ai_mode:'terminal'},{name:'Amazon Bedrock'}).mode,'terminal','the buyer\'s own choice stands');
 const only={buyer_family:'technology',it_modes:['terminal']};
 assert.equal(modeForAi(recommendMode(only),only,{name:'Copilot'}).mode,'terminal','IT allows only terminal');}
assert.equal(recommendMode({buyer_family:'owner',ai_mode:'you_decide'}).mode,'web');
assert.equal(recommendMode({buyer_family:'owner',ai_mode:'desktop'}).mode,'desktop');
{const a={...answers,buyer_family:'functional',ai_mode:'terminal',it_modes:['browser']},k=handoffZipFiles(data,a,{});
 assert.equal(k.rec.mode,'web');assert.ok(k.files['ready-to-send/it-security-request.md'],'inside-company IT request');
 assert.match(k.files['your-ai-system/SETUP.md'],/## Terminal mode[\s\S]*needs your IT team's OK/i);
 assert.doesNotMatch(k.files['GATHER-FIRST.md'],/A password manager|authenticator app/i,'no personal safety apps for inside-company');
 assert.doesNotMatch(k.files['SETUP-GUIDE-PROMPT.md'],/Step 0b/,'no step 0b inside a company');
 assert.equal(checkHandoffTree(k.files,k.workflowIds,{rec:k.rec,technical:k.technical}),true);}
{const k=handoffZipFiles(data,{...answers,buyer_family:'technology'},{});assert.ok(k.files['your-ai-system/SETUP.md'].indexOf('## Terminal mode')<k.files['your-ai-system/SETUP.md'].indexOf('## Web mode'),'terminal first for technology');}
{const k=handoffZipFiles(data,{...answers,i2_computer:'none'},{});assert.match(k.files['START-HERE.md'],/tap the zip in your Files app/);assert.doesNotMatch(k.files['START-HERE.md'],/Extract All/);}

// A buyer under a data rule gets the client-data section, naming the rule they told us, before anything is set up.
{const k=handoffZipFiles(data,{...answers,c7b:['hipaa']},{});
 assert.match(k.files['GATHER-FIRST.md'],/## Client data/,'a regulated buyer gets the client-data section');
 assert.match(k.files['GATHER-FIRST.md'],/HIPAA \(health records\)/,'the rule they told us is named');}

// Z10 the file name never carries quotes, slashes or line breaks from the company field (header injection).
assert.equal(handoffZipName('Smith & Co. "CPA" / Tax\r\nX-Evil: 1'),'SPRY-AI-Kit-Smith-Co-CPA-Tax-X-Evil-1.zip');
assert.equal(handoffZipName(''),'SPRY-AI-Kit-Blueprint.zip');assert.equal(handoffZipName('Café Zoë'),'SPRY-AI-Kit-Cafe-Zoe.zip');
// Z11 the free replay writes the same kit from its saved publication snapshot (scripts/replay-saved.mjs → handoff.zip).
{const z=readStoredZip((await renderDelivery(report,answers,{export:pub.export_json},{preparedFor:'Brightline Studio',publishedAt:pub.published_at,formats:['handoff-zip']}))[0].body);
 for(const n of REQUIRED_FILES)assert.ok(z.has(n),'replay zip lacks '+n);
 await assert.rejects(renderDelivery(report,answers,null,{formats:['handoff-zip']}),/DELIVERY_FAILED/,'no snapshot is a named failure, never an empty zip');}
// Z12 an unverified (legacy text) publication gets no zip: 409, never a zip built from unchecked text.
await assert.rejects(exportResponse({report:'Plain legacy text\nno structure',published_at:'2026-12-06T00:00:00Z',proposal:''},answers,'handoff-zip'),e=>e.status===409);

// Z13 combined buyers (PD87, PD88): two kits. The business kit carries no personal-lane workflow, answer or bill; the
// personal kit carries only the personal lane; a personal item forced into the business kit is refused.
{const cAnswers={...answers,buyer_family:'combined',i_bills:['Memphis Light Gas and Water'],i4:'apple_family'};
 const cDoc=structureFixtureV3(cAnswers,{n:4});const pid=cDoc.sections['Prioritized opportunities'].at(-1).workflow_id;
 cDoc.sections['Prioritized opportunities'].at(-1).hours_week='2 personal';
 // K7 (trial 15 Dec 2026): a combined buyer's skips each name their workflow, so each kit keeps its own WHAT NOT TO DO YET.
 const cSkips=cDoc.sections['What we would skip'];cSkips[0].workflow_id=cDoc.sections['Prioritized opportunities'][0].workflow_id;cSkips[1].workflow_id=pid;
 const cReport=attachFinancialModel(renderStructure(cDoc),cAnswers,{draft:true}),cDigest=await hash(cReport);
 const cPub={report:cReport,report_sha256:cDigest,published_at:'2026-12-12T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:cDigest,sections:cDoc.sections,financial_model:calculateFinancialModel(cAnswers),financial_inputs:financialInputSnapshot(cAnswers),evidence:[]}};
 const bRes=await exportResponse(cPub,cAnswers,'handoff-zip',{preparedFor:'Brightline Studio'});assert.equal(bRes.status,200,'business kit served');
 assert.match(bRes.headers.get('Content-Disposition'),/kit-business\.zip/);
 const b=readStoredZip(new Uint8Array(await bRes.arrayBuffer())),bt=Object.fromEntries([...b].map(([n,v])=>[n,Buffer.from(v).toString('utf8')]));
 assert.ok(!Object.keys(bt).some(n=>n.startsWith(`workflows/${pid}-`)),'no personal workflow file in the business kit');
 assert.deepEqual(businessLeaks(bt,{data:{sections:cDoc.sections},answers:cAnswers}),[],'business kit clean');
 assert.ok(!('i_bills' in JSON.parse(bt['your-answers.json']))&&!('i4' in JSON.parse(bt['your-answers.json'])),'no household answers in the business kit');
 const pRes=await exportResponse(cPub,cAnswers,'kit-personal',{preparedFor:'Brightline Studio'});assert.equal(pRes.status,200,'personal kit served');
 assert.match(pRes.headers.get('Content-Disposition'),/kit-personal\.zip/);
 const pk=readStoredZip(new Uint8Array(await pRes.arrayBuffer()));const pw=[...pk.keys()].filter(n=>n.startsWith('workflows/'));
 assert.deepEqual(pw.map(n=>n.split('/')[1].split('-')[0]),[pid],'personal kit holds only the personal workflow');
 for(const n of ['START-HERE.md','GATHER-FIRST.md','INTERVIEW-ME.md'])assert.ok(pk.has(n),'personal kit has its own '+n);
 // K6 (hostile read 15 Dec 2026): the personal kit carries no studio-only role, the whole-plan outcome or constraints, or the business hours and rate.
 {const all=[...pk].map(([,v])=>Buffer.from(v).toString('utf8')).join('\n'),ex=cDoc.sections['Executive summary'][0];
  const pRows=JSON.stringify(Object.entries(cDoc.sections).filter(([h])=>h!=='Executive summary').map(([,r])=>r.filter?.(x=>x?.workflow_id===pid))).toLowerCase();
  for(const r of String(ex.team_roles||'').split(';').map(x=>x.trim()).filter(Boolean))if(!pRows.includes(r.toLowerCase()))assert.ok(!all.includes(r+';')&&!new RegExp(`Roles in this plan[^\n]*\b${r.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\b`).test(all),'studio role in the personal kit: '+r);
  if(ex.outcome)assert.ok(!all.includes(ex.outcome.slice(0,60)),'whole-plan outcome in the personal kit');
  assert.doesNotMatch(all,/Hours a week the planned workflows free|Value of one freed hour/,'business hours or rate in the personal kit');}
 // A household has no clients, firm or business statutes: its kit names private records and its own breach line
 // (paid re-read 29 Dec 2026: household kits printed "Client data", a BAA and HIPAA).
 {const all=[...pk].map(([,v])=>Buffer.from(v).toString('utf8')).join('\n');
  assert.doesNotMatch(all,/## Client data|client records|your firm|a BAA|staff or household/,'no business data wording in the personal kit');
  const home=handoffZipFiles(data,{...answers,c1:'individual',buyer_family:'individual',c7b:['hipaa']},{}).files;
  assert.match(home['GATHER-FIRST.md'],/## Private records[\s\S]*health, money or ID records/,'a household under a data rule gets its own records section');
  assert.doesNotMatch(Object.values(home).join('\n'),/## Client data|client records|your firm|a BAA|staff or household/,'no business data wording in a household kit');}
 // K7: the personal skip reaches only the personal kit; the business skip only the business kit.
 {const one=m=>Buffer.from(m.get(`your-ai-system/${ONE_FILE}`)).toString('utf8'),pOne=one(pk),bOne=one(b);
  assert.match(pOne,/WHAT NOT TO DO YET/,'personal kit has its own WHAT NOT TO DO YET');
  assert.ok(pOne.includes(cSkips[1].item)&&!pOne.includes(cSkips[0].item),'personal kit carries only the personal skip');
  assert.ok(bOne.includes(cSkips[0].item)&&!bOne.includes(cSkips[1].item),'business kit carries only the business skip');}
 // Each kit says which account it goes into, and the two projects never share a name.
 {const txt=m=>[...m].filter(([n])=>n.endsWith('.md')).map(([,v])=>Buffer.from(v).toString('utf8')).join('\n');const pt=txt(pk),btx=txt(b);
  assert.match(pt,/sign in with your personal account/,'personal kit guides name the personal account');assert.match(pt,/personal AI account, never the one you use for work/,'personal START-HERE names the account');
  assert.match(btx,/sign in with your work account/,'business kit guides name the work account');
  assert.match(pt,/AI Blueprint \(personal\)/);assert.match(btx,/AI Blueprint \(business\)/);}
 {const pc=Buffer.from(pk.get('SETUP-GUIDE-PROMPT.md')).toString('utf8');assert.doesNotMatch(pc,/logins? for your domain|who else must sign off/i,'a household coach asks neither the domain nor the sign-off question');}
 // Household week-1 steps leave the studio coach and reach the household coach: the writer marks them "(personal)".
 // Paid run 11: a saved draft named the buyer "Owner", and the profile's buyer-type label printed as their title.
 {const named=structuredClone(cPub.export_json.sections);let set=0;
  for(const rows of Object.values(named))if(Array.isArray(rows))for(const r of rows)for(const k of ['owner','supervisor'])if(typeof r?.[k]==='string'){r[k]='Owner';set++;}
  assert.ok(set>3,'the fixture has owner fields to rename');
  const nAnswers={...cAnswers,profile:'Personal and business together, plan name Sam (Brightline Studio)'};
  const nReport=attachFinancialModel(renderStructure({version:cDoc.version,sections:named}),nAnswers,{draft:true}),nDigest=await hash(nReport);
  const nPub={...cPub,report:nReport,report_sha256:nDigest,export_json:{...cPub.export_json,report_sha256:nDigest,sections:named}};
  for(const kind of ['handoff-zip','kit-personal']){const r=await exportResponse(nPub,nAnswers,kind,{preparedFor:'Brightline Studio'});assert.equal(r.status,200,kind);
   const files=[...readStoredZip(new Uint8Array(await r.arrayBuffer()))].filter(([f])=>/\.(md|txt)$/.test(f)).map(([f,b])=>[f,Buffer.from(b).toString('utf8')]);
   assert.ok(files.some(([,t])=>/Owner: you\b/.test(t)),kind+' names the buyer "you" as the owner');
   for(const [f,t] of files){assert.doesNotMatch(t,/Owner: Owner\b/,kind+' '+f);
    assert.ok(!t.includes('you (Personal and business together)'),kind+' '+f+': the buyer-type label is not a title');
    assert.ok(!/Owner: you\. Hand this file/.test(t),kind+' '+f+': the buyer is not told to hand themselves a file');}}
  const fields=async a=>Object.values((await publicationExport(nPub,a)).sections).flat().flatMap(r=>[r?.owner,r?.supervisor]);
  assert.ok((await fields(nAnswers)).includes('You')&&!(await fields(nAnswers)).includes('Owner'),'combined: the buyer is You');
  assert.ok((await fields({...nAnswers,buyer_family:'functional'})).includes('Owner'),'for a department lead, Owner is someone else and stays');}
 {const coach=async(pub,kind)=>{const r=await exportResponse(pub,cAnswers,kind,{preparedFor:'Brightline Studio'});assert.equal(r.status,200,kind);return Buffer.from(readStoredZip(new Uint8Array(await r.arrayBuffer())).get('SETUP-GUIDE-PROMPT.md')).toString('utf8');};
  const note=/A week-1 step that is about the household rather than the business/;
  const marked=structuredClone(cPub.export_json.sections),row=marked['First five weeks'].find(r=>String(r.week)==='1');
  row.actions='Step 1: Copy the client chats into the studio project. Step 2: Make a second browser profile for home (pause) (personal). Step 3: Add the invoice tracker. Step 4: Book the Sunday digest on the home calendar (personal).';
  const mReport=attachFinancialModel(renderStructure({version:cDoc.version,sections:marked}),cAnswers,{draft:true}),mDigest=await hash(mReport);
  const mPub={...cPub,report:mReport,report_sha256:mDigest,export_json:{...cPub.export_json,report_sha256:mDigest,sections:marked}};
  const studio=await coach(mPub,'handoff-zip'),home=await coach(mPub,'kit-personal');
  assert.deepEqual([...studio.matchAll(/- Step W1\.(\d+):/g)].map(m=>m[1]),['1','3'],'studio coach walks only studio steps');
  assert.deepEqual([...home.matchAll(/- Step W1\.(\d+):/g)].map(m=>m[1]),['2','4'],'household coach walks the household steps');
  assert.doesNotMatch(home,/\(personal\)/,'the marker is not read out as part of the step');
  assert.match(home,/pause where a step ends with "\(pause\)"/,'a marked step keeps its pause');
  assert.doesNotMatch(studio,note,'a marked plan needs no note');
  // A plan written before the marker: the studio coach is told to leave household steps.
  assert.match(await coach(cPub,'handoff-zip'),note);assert.doesNotMatch(await coach(cPub,'kit-personal'),note);
  // ...and with no mark, the household coach sets up each household workflow from its own file, never the studio ones.
  {const own=/- Step W\d+: Set up this household workflow[^\n]*Files: `workflows\/W\d+-/;assert.match(await coach(cPub,'kit-personal'),own);assert.doesNotMatch(await coach(cPub,'handoff-zip'),own);assert.doesNotMatch(home,own,'a marked plan walks its own week-1 steps');}
  assert.match(finishPrompt([],'combined','2026-12-29'),/end each step that is for the household, not the business, with "\(personal\)"/);
  assert.doesNotMatch(finishPrompt([],'solo','2026-12-29'),/\(personal\)/);}
 // The hard check goes red on a leak: a personal workflow id, a household bill, a household answer key.
 const cData=await publicationExport(cPub,cAnswers);
 for(const [what,file] of [['workflow',`See ${pid} for the Sunday digest.`],['bill','Pay Memphis Light Gas and Water on the 3rd.'],['answer','{"i_bills":["x"]}']])
  assert.ok(businessLeaks({...bt,'workflows/extra.md':file},{data:{sections:cDoc.sections},answers:cAnswers}).length>0,'leak not caught: '+what);
 assert.equal(laneData(cData,'business').sections['Workflow card'].some(c=>c.workflow_id===pid),false,'business lane has no personal card');
 // The route-level hard check: a personal workflow named in a business-lane section (the summary) refuses the business kit.
 {const leak=structuredClone(cPub.export_json.sections);leak['What we would skip'][0].item+=` Then ${pid} runs the Sunday digest.`;
  const lReport=attachFinancialModel(renderStructure({version:cDoc.version,sections:leak}),cAnswers,{draft:true}),lDigest=await hash(lReport);
  await assert.rejects(exportResponse({...cPub,report:lReport,report_sha256:lDigest,export_json:{...cPub.export_json,report_sha256:lDigest,sections:leak}},cAnswers,'handoff-zip'),e=>e.status===500&&/PERSONAL_IN_BUSINESS_KIT/.test(e.message),'business kit with a personal workflow is refused');}
 // A v2 combined buyer's personal answers are re-read as the individual: no studio tools, goals, notes, budget band or
 // work workflows reach the personal kit (hostile review 14 Dec 2026: the personal kit carried the whole business intake).
 {const v2=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-combined-v2.json',import.meta.url),'utf8')).v2;
  const saved={...legacyProjection(v2),intake_version:2,v2},pa=laneAnswers(saved,'personal'),flat=JSON.stringify(pa);
  assert.equal(pa.buyer_family,'individual');assert.ok(pa.v2.wf.length>0&&pa.v2.wf.every(w=>w.lane==='personal'),'only personal workflows');
  assert.ok(v2.wf.some(w=>w.lane!=='personal'),'fixture has work workflows to keep out');
  for(const w of v2.wf.filter(w=>w.lane!=='personal'))assert.ok(!flat.includes(w.name),'work workflow kept out: '+w.name);
  assert.doesNotMatch(flat,/HoneyBook|Reply to customers|Messages to customers|Monthly: (?!not given)/,'no business answer in the personal lane');
  assert.ok(!('c14' in pa.v2)&&!('cb1_business' in pa.v2),'no business budget band or business line');
  assert.equal(laneAnswers(saved,'business').buyer_family,'combined','business lane unchanged');
  // The rules quote only what the buyer typed: never a code summary ("Security level: …", "Start: …; off limits: …")
  // presented as their words (hostile review 14 Dec 2026).
  for(const kind of ['handoff-zip','kit-personal']){const r=await exportResponse(cPub,saved,kind,{preparedFor:'Brightline Studio'});assert.equal(r.status,200,kind);
   const z=readStoredZip(new Uint8Array(await r.arrayBuffer())),one=Buffer.from(z.get(`your-ai-system/${ONE_FILE}`)).toString('utf8');
   assert.doesNotMatch(one,/"Security level:|Never: "Start:|in your words: "Needs a yes|In (my|our) words: "(Security level|Needs (a|the Approver's) yes)/i,kind+': a code summary quoted as the buyer\'s words');
   if(v2.c7a_other)assert.ok(one.includes(`In your words: "${v2.c7a_other.trim()}"`),kind+': their own data line is quoted');
   assert.match(one,/Needs (a|the Approver's) yes first \(from your intake\)/,kind+': approvals come from the intake');
   assert.doesNotMatch(one,/AI budget: "/,kind+': a v2 band summary is never quoted as their budget');
   // The combined model's figures are the business's; the personal kit has no budget of its own here, so it says so.
   if(kind==='kit-personal'){assert.doesNotMatch(one,/AI budget: USD/,'personal kit never takes the business budget');assert.match(one,/No AI budget is set in this file/);}
   else{assert.match(one,/AI budget: USD|No AI budget is set in this file/,'business kit: the model\'s figure or the no-budget rule, never a quoted band');
    // A v2 budget figure is the top of the band they picked, and says so (v2 money, 15 Dec 2026).
    if(/AI budget: USD/.test(one))assert.match(one,v2.c14_exact?/AI budget: USD [\d,.]+ a month[^\n]*, (the figures you gave|your exact figure where you gave one)/:/AI budget: USD [\d,.]+ a month[^\n]*, the top of the budget band you picked/,'v2 budget said as what it is: their figure or the band top');}}}
 // A non-combined buyer has no personal kit.
 await assert.rejects(exportResponse(pub,answers,'kit-personal'),e=>e.status===404,'a non-combined buyer is refused the personal kit (not on their file list)');}
// Z13 CHECKSUMS.txt names the Blueprint ID the kit belongs to (PD142); an order with no ID says nothing about one, and
// the file still verifies with the system checker.
{const {newBlueprintId}=await import('../server/plan-facts.mjs');const id=newBlueprintId();
 const head=async p=>{const r=await exportResponse(p,answers,'handoff-zip',{preparedFor:'Brightline Studio'});return Buffer.from(readStoredZip(new Uint8Array(await r.arrayBuffer())).get('CHECKSUMS.txt')).toString('utf8').split('\n')[0];};
 const withId=await head({...pub,blueprint_id:id});assert.ok(withId.startsWith('#')&&withId.includes(id),'the ID heads CHECKSUMS.txt: '+withId);
 const none=await head(pub);assert.equal(none,'# SHA-256 of every file in this kit','no ID: no word about one');}
// The writer's " ¶ " marks reach the buyer as line breaks, never as the mark itself; a list item's next line stays inside it.
{const d=structuredClone(data);d.sections['For your situation'].push({...d.sections['For your situation'][0],kind:'approval_request',title:'Access request',body:'To: IT security ¶ Subject: Access for the invoice tool ¶ Please approve it this week.'});
 d.sections['First five weeks'][0].actions='Week 1: send the note below. ¶ Subject: Access for the invoice tool';
 const k=handoffZipFiles(d,answers,{preparedFor:'Brightline Studio'}),text=Object.entries(k.files).filter(([n,t])=>n!=='your-answers.json'&&typeof t==='string');
 assert.deepEqual(text.filter(([,t])=>t.includes('¶')).map(([n])=>n),[],'no ¶ mark in any file the buyer reads');
 assert.match(k.files['ready-to-send/the-approval-request.md'],/To: IT security\nSubject: Access for the invoice tool\nPlease approve it this week\./,'each part on its own line');
 const item=text.flatMap(([,t])=>t.split(/\n(?=(?:- |\d+\. ))/)).find(b=>/^(?:- |\d+\. ).*send the note below/.test(b));
 assert.match(item||'',/send the note below\.\n {2}Subject: Access for the invoice tool/,'a list item keeps its next line indented');}
console.log('handoff-zip-test: ok');

// Every kit lists the major AIs and works with any of them; the buyer's own AI comes first (her ask 29 Dec 2026: "list the
// major ai", "we should work with all"). Never a gate: a buyer whose AI has no guide of its own gets the any-AI guide first.
{const {setupFacts}=await import('../server/your-setup.mjs');const {guideFor}=await import('../server/handoff-zip.mjs');
 const pick=(family,tools,extra={})=>guideFor(setupFacts({...answers,buyer_family:family,...extra},{family,inside:['functional','ai_leader','technology','champion','division'].includes(family),workflowTools:tools}).ai);
 assert.equal(pick('ai_leader',['Microsoft 365 Copilot Chat; Epic']),'web/copilot','a Copilot-only company gets the Copilot guide first');
 assert.equal(pick('technology',['Amazon Bedrock (Claude); Jira']),'web/bedrock','a Bedrock company gets the Bedrock guide first');
 assert.equal(pick('division',['Grok']),'web/grok');
 assert.equal(pick('champion',['Excel; Procore']),'web/any-ai','an inside buyer with no named AI gets the any-AI guide first');
 for(const fam of ['ai_leader','technology']){
  const doc2=structureFixtureV3({...answers,buyer_family:fam},{n:4});
  doc2.sections['Workflow inventory'].forEach(r=>{r.tools=fam==='ai_leader'?'Microsoft 365 Copilot Chat':'Amazon Bedrock';});
  const rep=attachFinancialModel(renderStructure(doc2),{...answers,buyer_family:fam},{draft:true}),sha=await hash(rep);
  const d2=await publicationExport({...pub,report:rep,report_sha256:sha,export_json:{...pub.export_json,report_sha256:sha,sections:doc2.sections}},{...answers,buyer_family:fam});
  const setup=handoffZipFiles(d2,{...answers,buyer_family:fam},{}).files['your-ai-system/SETUP.md'];
  const want=fam==='ai_leader'?'web/copilot':'web/bedrock';
  const web=setup.split('## Web mode')[1].split('\n## ')[0];
  assert.match(web,new RegExp(`\\(recommended for you\\): open your-ai-system/${want}\\.md`),fam+': its own AI is recommended');
  assert.equal(web.split('\n').filter(l=>l.startsWith('- ')&&l.includes('(recommended for you)')).length,1,fam+': one recommended AI');
  for(const g of ['chatgpt','claude','gemini','copilot','grok','bedrock','any-ai'])assert.ok(web.includes(`your-ai-system/web/${g}.md`),fam+': lists '+g);
  assert.match(web,/only if your company approves it/,fam+': the others are offered, marked for approval');
  assert.match(setup,/This kit works with any AI you choose\. Use the one your company approves\./,fam+': the any-AI note');
  const kit=handoffZipFiles(d2,{...answers,buyer_family:fam},{}).files,day1=kit['START-HERE.md'];
  if(fam==='technology'){
   const guide=kit['your-ai-system/web/bedrock.md'];
   assert.match(guide,/Check that the Region selected in the AWS console is one your company approved/,'bedrock: region check');
   assert.match(guide,/A Global one can send your text to any commercial AWS Region, so ask before you choose it/,'bedrock: global profile');
   assert.match(guide,/model invocation logging[^\n]*It is off until someone turns it on/,'bedrock: logging');
   assert.match(guide,/paste only the file in the workflows folder for the task you are doing/,'bedrock: long file');
   assert.match(guide,/Paste it, do not attach it: one Bedrock chat takes five documents in total/,'bedrock: the big file is pasted, not a sixth document');
   assert.match(guide,/the text did not go in: paste it again/,'bedrock: the fix for a paste is to paste again');
   assert.match(day1,/ask your AWS administrator whether model invocation logging is on/,'bedrock day 1: logging, not a training switch');
   assert.match(day1,/Before you paste or attach anything/,'bedrock day 1: logging is asked before the first paste');
   assert.match(day1,/Five documents is the most one Bedrock chat takes in total, and not \.json files/,'bedrock day 1: five documents, answers are pasted');
   assert.match(day1,/ask me to paste its text, never to attach it/,'bedrock day 1 prompt: no sixth attachment');
   assert.doesNotMatch(day1,/At each step the coach tells you/,'bedrock: no attach-per-step line');
   assert.match(day1,/Using the Bedrock playground\? It keeps nothing between sessions/,'bedrock: no project files to add the list to');
   assert.match(kit['SETUP-GUIDE-PROMPT.md'],/Never ask them to attach another file/,'bedrock coach: pastes later files');
   assert.doesNotMatch(kit['SETUP-GUIDE-PROMPT.md'],/Attach this file to your AI/,'bedrock coach: no second attach list');
   assert.doesNotMatch(day1,/Turn off training/,'bedrock has no training switch to turn off');
  }else{
   assert.match(day1,/Sign in with your work account, not a personal one, before you attach anything/,'copilot day 1: work account');
   assert.match(day1,/make your notebook[\s\S]*In that notebook, add START-HERE\.md[^\n]*to References[\s\S]*In a chat in that notebook, paste the Day 1 prompt below, then under it the text of your-answers\.json/,'copilot day 1: one path, a notebook');
   assert.match(day1,/Use the files in this notebook\./,'copilot day 1 prompt names the notebook');
   assert.match(day1,/Using your Copilot notebook\?/,'copilot: the list lives in the notebook');
   assert.match(kit['SETUP-GUIDE-PROMPT.md'],/the files that go in your notebook/,'copilot coach: same path as Day 1');
   assert.doesNotMatch(day1,/Turn off training/,'copilot work account has no training switch');
  }
  assert.match(day1,/Where a setup guide was checked against a vendor's own help pages, it lists them, with the date, at its end\./,fam+': no single check date over guides checked on different days');}}
console.log('handoff-zip-test: major AIs ok');

// Review 29 Dec 2026: a step added to the web guides pushed the upload past the desktop guides' "steps 1 to 6", so a desktop
// buyer's project had no Blueprint. The last step a desktop guide sends the buyer to is the web guide's upload.
for(const app of ['chatgpt','claude']){
 const desk=built.files[`your-ai-system/desktop/${app}.md`],web=built.files[`your-ai-system/web/${app}.md`];
 if(!desk||!web)continue;
 const n=Number(/follow steps 1 to (\d+) of your-ai-system\/web\//.exec(desk)?.[1]);
 const step=new RegExp(`^${n}\\. (.+)$`,'m').exec(web)?.[1]||'';
 assert.match(step,/everything-in-one\.txt/,`desktop ${app}: step ${n} of the web guide is the upload`);
 assert.ok(!new RegExp(`^${n+1}\\. .*everything-in-one\\.txt`,'m').test(web),`desktop ${app}: nothing after step ${n} is the upload`);
}
console.log('desktop guides reach the upload step');
