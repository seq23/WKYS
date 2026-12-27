// SHIP READY in every kit (owner's ask, 24 Dec 2026: no client's AI leaves work unbuilt). Every buyer type's kit, served by the
// real export route, carries OPEN-WORK.md and the rule in every file a person pastes or adds, and a kit missing either is
// refused. SHIP_READY_OUT=<dir> also writes one zip per buyer type for a person to open.
import assert from 'node:assert/strict';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {renderStructure,buyerFamily} from '../server/assessment-structure.mjs';
import {attachFinancialModel,financialInputSnapshot} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {hash} from '../server/commercial.mjs';
import {exportResponse} from '../server/assessment-exports.mjs';
import {OPEN_WORK,SHIP_READY,SHIP_EXTRA,COMPACT_MAX,HANDOFF_FILE} from '../server/assessment-llm-handoff.mjs';
import {kitFindings,REQUIRED_FILES,SHIP_READY_FILES,ONE_FILE} from '../server/handoff-zip.mjs';
import {readStoredZip} from './activation/p1-decision-artifacts.mjs';
import {structureFixtureV3,multiAnswersFixture} from './assessment-structure-fixture.mjs';

assert.ok(REQUIRED_FILES.includes(OPEN_WORK),'OPEN-WORK.md is a required kit file');

// The eleven buyer types of the intake, and the family each one must read as.
const TYPES=[['solo','solo',{team:'Just me'}],['individual','personal',{automation_scope:'personal'}],['combined','combined',{automation_scope:'combined'}],['owner','owner',{}],
 ['multi_venture','multi_venture',{}],['functional','functional',{}],['division','division',{automation_scope:'division'}],['ai_leader','ai_leader',{}],
 ['technology','technology',{}],['pe','pe',{}],['champion','champion',{}]];
assert.equal(TYPES.length,11);

const long='Brightline Studio and its two sister ventures, a 14-person brand design studio in Memphis working across retail, food and hospitality clients';
let kits=0,longest=0;const extrasSeen=new Set();
for(const [type,family,extra] of TYPES){
 const answers={...multiAnswersFixture,automation_scope:'business',buyer_family:type,business_scope:long,
  approval_boundary:'Every invoice, refund, contract, client email and published post needs a written yes from the owner before anything happens',...extra};
 assert.equal(buyerFamily(answers),family,`${type} reads as ${family}`);
 const doc=structureFixtureV3(answers,{n:4});
 // A combined buyer has a personal workflow and a skip on each side, or there is no personal kit to build.
 if(family==='combined'){const top=doc.sections['Prioritized opportunities'],pid=top.at(-1).workflow_id;top.at(-1).hours_week='2 personal';
  doc.sections['What we would skip'][0].workflow_id=top[0].workflow_id;doc.sections['What we would skip'][1].workflow_id=pid;}
 const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}),digest=await hash(report);
 const pub={report,report_sha256:digest,published_at:'2026-12-06T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:digest,sections:doc.sections,financial_model:calculateFinancialModel(answers),financial_inputs:financialInputSnapshot(answers),evidence:[]}};
 // A combined buyer gets two kits, one per lane.
 for(const format of family==='combined'?['handoff-zip','kit-personal']:['handoff-zip']){
  const res=await exportResponse(pub,answers,format,{preparedFor:'Brightline Studio'});
  assert.equal(res.status,200,`${type} ${format} is served`);
  const bytes=new Uint8Array(await res.arrayBuffer()),raw=readStoredZip(bytes);
  const entries=raw instanceof Map?[...raw]:Object.entries(raw);
  const top=entries[0][0].split('/')[0]+'/',strip=entries.every(([n])=>n.startsWith(top))?top.length:0;
  const files=Object.fromEntries(entries.map(([n,v])=>[n.slice(strip),typeof v==='string'?v:new TextDecoder().decode(v)]));
  const at=`${type} ${format}`;
  assert.ok(files[OPEN_WORK],`${at}: ${OPEN_WORK} is in the kit`);
  for(const id of doc.sections['Workflow inventory'].map(w=>w.workflow_id))if(Object.keys(files).some(f=>f.startsWith(`workflows/${id}-`)))
   assert.ok(files[OPEN_WORK].includes(`- Set up ${id} `),`${at}: ${id} is on the open list`);
  for(const f of SHIP_READY_FILES)assert.ok(files[f]?.includes('SHIP READY'),`${at}: ${f} carries the rule`);
 // One front door: three files to start with, and every other file or folder sits under one "Reference" heading.
 const [front,reference,...more]=files['START-HERE.md'].split('\n## Reference\n');
 assert.ok(reference&&!more.length,`${at}: START-HERE has one Reference heading`);
 assert.doesNotMatch(front,/^- (?:[\w.-]+\/|[A-Z][\w-]*\.\w+) —/m,`${at}: no file list above Reference`);
 for(const first of ['1. Read YOUR-SETUP.md','2. Open GATHER-FIRST.md','3. Paste the Day 1 prompt'])assert.ok(front.includes(first),`${at}: START-HERE step "${first}"`);
 const listed=[...reference.matchAll(/^- ([\w.-]+\/|[\w.-]+\.\w+)/gm)].map(m=>m[1]);
 assert.ok(listed.length>=3,`${at}: Reference lists the other files`);
 for(const name of listed)assert.ok(Object.keys(files).some(f=>name.endsWith('/')?f.startsWith(name):f===name),`${at}: Reference names ${name}, which is in the kit`);
 // The coach never stops and waits unless the buyer chose "step by step".
 for(const line of files['SETUP-GUIDE-PROMPT.md'].split('\n'))if(/one (?:question|action) per message|wait for my yes|pause after step|never move a step earlier/i.test(line))assert.match(line,/step by step/,`${at}: an unconditional stop in the coach: ${line.slice(0,120)}`);
  // One answer per workflow (hostile read 24 Dec 2026): the open list and the task sheet agree on what it waits for.
  const sheets=files[`your-ai-system/${ONE_FILE}`];
  for(const m of files[OPEN_WORK].matchAll(/^- Set up (\S+) [^\n]*\| waits: ([^\n]+)$/gm)){
   const sheet=new RegExp(`(?:^|\\n)${m[1]} — [^\\n]+\\nSTATUS:[^]*?\\nWaits: ([^\\n]+)`).exec(sheets);
   if(sheet)assert.equal(m[2],sheet[1],`${at}: ${m[1]} waits the same on the list and its task sheet`);}
  // A chat-only buyer attaches the list on day 1, and the coach hands back the updated list at every pause.
  assert.ok(files["START-HERE.md"].split("\n").some(l=>/^\d+\. Attach /.test(l)&&l.includes("SETUP-GUIDE-PROMPT.md")&&l.includes(OPEN_WORK)),`${at}: day 1 attaches the list`);
  assert.ok(files['SETUP-GUIDE-PROMPT.md'].includes(`print the whole updated ${OPEN_WORK} list`),`${at}: the coach hands back the list`);
  // The whole rule, not only its name, where the AI reads its instructions.
  for(const f of ['your-ai-system/CLAUDE.md','your-ai-system/AGENTS.md','your-ai-system/GEMINI.md'])
   for(const part of [`## ${SHIP_READY}`,'OPEN-WORK (<date>)','Left out by your choice','nothing is sent, bought, deleted or made live'])
    assert.ok(files[f].includes(part),`${at}: ${f} has "${part}"`);
  // A buyer type with its own line has it in the files the AI reads, not only in the long handoff.
  // The combined buyer's personal kit is built as an individual's, so it has no business-and-personal line.
  if(format!=='kit-personal'&&SHIP_EXTRA[family]){for(const f of ['your-ai-system/CLAUDE.md','your-ai-system/AGENTS.md','your-ai-system/GEMINI.md','your-ai-system/skills/cursor/.cursor/rules/spry-blueprint.mdc'])
    assert.ok(files[f].includes(SHIP_EXTRA[family]),`${at}: ${f} has the ${family} line`);extrasSeen.add(family);}
  // The paste-in rules are short: the line shape, "what's left?" and "leave that out" must still survive the cut.
  for(const f of ['your-ai-system/chatgpt-instructions.txt','your-ai-system/gemini-gem.txt']){
   for(const part of ['OPEN-WORK','what | why | who | waits',"what's left?",'Left out by your choice','spending money'])
    assert.ok(files[f].includes(part),`${at}: ${f} has "${part}"`);
   assert.ok(files[f].length<=COMPACT_MAX,`${at}: ${f} stays within ${COMPACT_MAX}`);
   longest=Math.max(longest,files[f].length);
  }
  assert.ok(files[`your-ai-system/${ONE_FILE}`].includes(SHIP_READY),`${at}: ${HANDOFF_FILE} carries the rule`);
  // Missing the file or the rule is refused by the same check the route runs.
  const without={...files};delete without[OPEN_WORK];
  assert.ok(kitFindings(without,[]).includes(`missing ${OPEN_WORK}`),`${at}: a kit without the list is refused`);
  const unruled={...files,'your-ai-system/CLAUDE.md':files['your-ai-system/CLAUDE.md'].replaceAll('SHIP READY','')};
  assert.ok(kitFindings(unruled,[]).includes('ship ready rule missing: your-ai-system/CLAUDE.md'),`${at}: a kit without the rule is refused`);
  if(process.env.SHIP_READY_OUT){mkdirSync(process.env.SHIP_READY_OUT,{recursive:true});writeFileSync(join(process.env.SHIP_READY_OUT,`${type}-${format}.zip`),bytes);}
  kits++;
 }
}
assert.equal(kits,12,'eleven buyer types, two kits for the combined one');
assert.deepEqual([...extrasSeen].sort(),['champion','combined','division','functional','multi_venture','pe'],'six buyer types have their own line, each one checked');
console.log(`ship-ready kit test: ${kits} kits, ${TYPES.length} buyer types, rule and ${OPEN_WORK} present, longest paste-in ${longest} of ${COMPACT_MAX}`);
