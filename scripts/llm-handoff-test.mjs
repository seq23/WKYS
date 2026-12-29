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
import {renderLLMHandoff,COMPACT_MAX,HANDOFF_FILE,SAFETY_FLOOR} from '../server/assessment-llm-handoff.mjs';
import {structureFixtureV3,multiAnswersFixture} from './assessment-structure-fixture.mjs';
import {volumeText} from './volume-text.mjs';
import {readStoredZip} from './activation/p1-decision-artifacts.mjs';

const answers={...multiAnswersFixture,automation_scope:'business',buyer_family:'owner',
 business_scope:'Brightline Studio, a 14-person brand design studio in Memphis',
 data:'Project tracker in Google Sheets; invoices in QuickBooks Online; only the owner and studio manager see billing',
 security:'Client contracts and rates stay private; nothing is sent to a client without the studio manager',
 approval_boundary:'Every invoice, refund and client email needs the owner\'s yes',
 budget:'Up to USD 3,000 setup and USD 150 a month',customer_notes:'We care most about getting invoices out on Fridays'};
const doc=structureFixtureV3(answers,{n:4});
doc.sections['Build specifications'][0].messages='Ready-to-send text "Invoice reminder", sent only after the approver\'s yes: Hi [client first name], invoice [number] is due on [date].';
validateAssessmentQuality(parseStructure(JSON.stringify(doc),answers,{version:5}),answers,[]); // the writer now returns version 4 (elevation, 6 Dec 2026)
const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}),digest=await hash(report);
const pub={report,report_sha256:digest,published_at:'2026-12-06T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:digest,sections:doc.sections,financial_model:calculateFinancialModel(answers),financial_inputs:financialInputSnapshot(answers),evidence:[]}};
const data=await publicationExport(pub,answers);
const res=await exportResponse(pub,answers,'llm-handoff',{preparedFor:'Brightline Studio'});
assert.equal(res.status,200);assert.match(res.headers.get('Content-Disposition'),new RegExp(HANDOFF_FILE.replace('.','\\.')));
const txt=await res.text();
assert.match(txt,/Amazon Bedrock, Grok or another: your setup kit \(\.zip\) has its own guide for it, in the your-ai-system\/web folder\./,'the standalone download points a Copilot or Bedrock buyer to their guide');
const block=name=>{const m=new RegExp(`Where it goes: ([^\\n]+)\\n===== BEGIN ${name.replace(/[.()/]/g,'\\$&')} =====\\n([\\s\\S]*?)\\n===== END `).exec(txt);assert.ok(m,'setup file missing: '+name);return {where:m[1],text:m[2]};};

// H1 their setup is built in, in their own words; nothing the intake answers prints as "Not specified".
for(const k of ['business_scope','data','security','approval_boundary','customer_notes','tools','team','goals'])assert.ok(txt.includes(answers[k]),'intake answer missing from the handoff: '+k);
assert.ok(txt.includes('Organization: Brightline Studio'));
assert.ok(!/Not specified/.test(txt),'handoff prints Not specified');
assert.ok(txt.includes('Report fingerprint (SHA-256): '+digest));assert.doesNotMatch(txt,/Blueprint ID \(SHA/,'the report fingerprint is never called the Blueprint ID');
assert.ok(txt.includes('Ready-to-send texts (sent only after the Approver\'s yes): Ready-to-send text "Invoice reminder"'),'a workflow\'s texts reach the kit (v8 P4)');
assert.equal((txt.match(/Ready-to-send texts \(/g)||[]).length,1,'a workflow with no texts prints no empty line');
assert.ok(txt.includes('Roles in this plan (use these names exactly): '),'roles line');
// H2 how to work with this team (a 14-person studio reads "team"): start, order, ask-first list, sign-off owners, done = acceptance test.
const ids=doc.sections['Workflow inventory'].map(w=>w.workflow_id),start=doc.sections['30/60/90 roadmap'][0].workflow_id;
assert.ok(txt.includes(`Start here: ${start} — `),'start line');
assert.match(txt,/^Order: W\d[^\n]+→/m);for(const id of ids)assert.ok(new RegExp(`^Order: .*${id} `,'m').test(txt),'order lists '+id);
const rulesOf=t=>t.split('. YOUR RULES (part A, always on)\n')[1].split('\n\n')[0];
{const r=rulesOf(txt);for(const a of ['live data','sending, posting or publishing','spending money','deleting or overwriting','changing accounts, permissions'])assert.match(r,new RegExp('^\\d+\\. Ask you[^\\n]* first, every time, before: .*'+a,'m'),'ask-first: '+a);}
assert.ok(txt.includes(`"${answers.approval_boundary}"`),'their own approval words quoted');
assert.match(txt,/^Who does each: W1 [^;\n]+;/m);
assert.match(txt,/Done means: the workflow's acceptance test, run as written[^\n]+gives its expected result, and its owner signs it off/);assert.match(rulesOf(txt),/^\d+\. Made-up examples only, unless the "what may go into each tool" rule below names this chat's own tool and plan/m);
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
for(const id of ids){const t=doc.sections['Acceptance and rollback'].find(r=>r.workflow_id===id).test.replace(/\s+/g,' ').trim();assert.ok(new RegExp(`^\\d+\\. ${id} [^\\n]+Owner: [^\\n]+Done when this check passes`,'m').test(claude.text)&&claude.text.includes('Done when this check passes. Test: '+t),'CLAUDE.md lists '+id+' with owner and its acceptance test');}
// H5 long answers still fit the compact box (clipped, never refused).
{const long={...answers,approval_boundary:'Never '.repeat(400)},big=structuredClone(data);for(const w of big.sections['Workflow inventory'])w.name='Long workflow name '.repeat(20);for(const r of big.sections['Build specifications'])r.owner='Owner role '.repeat(20);const t=renderLLMHandoff(big,long,{preparedFor:'X'.repeat(300),setupFiles:true});
 const g=/===== BEGIN ChatGPT[^\n]*=====\n([\s\S]*?)\n===== END /.exec(t)[1];assert.ok(g.length<=COMPACT_MAX,'long answers overflow: '+g.length);}
// H6 the PDF, JSON and workbook carry the handoff without the setup files, and point to them.
assert.ok(!data.llm_handoff,'publicationExport adds no handoff by itself');
const base=renderLLMHandoff(data,answers,{preparedFor:'Brightline Studio'});
assert.ok(!base.includes('===== BEGIN'));assert.match(base,/READY-MADE SETUP FILES\n\nThe downloadable handoff/);
const json=JSON.parse(await (await exportResponse(pub,answers,'json')).text());assert.ok(json.llm_handoff.includes(answers.approval_boundary),'json handoff carries their setup');
// H7 the same words typed into two questions print once.
// The intake's rules print once, in YOUR RULES, never again in YOUR SETUP (owner's 12, one source of truth).
{const t=renderLLMHandoff(data,{...answers,security:answers.approval_boundary},{});assert.equal(rulesOf(t).split(answers.approval_boundary).length-1,1,'repeated answer printed twice in YOUR RULES');
 const setup=t.split('\nYOUR SETUP — BUSINESS FACTS\n')[1].split('\nHOW YOUR AI WORKS')[0];for(const k of ['security','approval_boundary','constraints'])assert.ok(!setup.includes(answers[k]),'rule kept a second copy in setup: '+k);}
// H8 the leadership slides are for leadership: no handoff (it quotes private intake answers); neither volume reprints it.
{const deck=readStoredZip(Buffer.from(await (await exportResponse(pub,answers,'leadership-slides')).arrayBuffer()));
 const slides=[...deck].filter(([n])=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).map(([,b])=>b.toString()).join(' ');
 assert.ok(slides.length>0,'slides read');assert.ok(!slides.includes('Implementation Handoff')&&!slides.includes('YOUR RULES'),'the slides carry the AI handoff');
 const v=await volumeText(pub,answers);for(const [n,t] of [['blueprint',v.blueprint],['workbook',v.workbook]])assert.ok(!t.includes('Implementation Handoff')&&!t.includes('YOUR RULES'),n+' reprints the handoff');}
// H9-H16: the buyer's own AI (solo bookkeeper paste test, 6 Dec 2026). Rendered straight from a structured record so the
// new Blueprint records (Finished work, What we would skip, the added fields) are covered before the writer emits them.
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';
const soloAnswers={...profileAnswers(profileById('buyer-solo')),plan_hours_week:'1'};
const mk=(ans,extra={},{n=1}={})=>{const d=structureFixtureV3(ans,{n});return {format:'structured',report_sha256:'a'.repeat(64),published_at:'2026-12-06T13:00:00Z',sections:{...d.sections,...extra},financial_model:calculateFinancialModel(ans)};};
const solo=renderLLMHandoff(mk(soloAnswers),soloAnswers,{setupFiles:true});
const head=t=>t.split('\nREADY-MADE SETUP FILES (OPTIONAL)\n')[0];
// H9 one-person buyers read "the owner", never "team" (buyer_family solo, or a team answer saying they work alone).
assert.ok(solo.includes('\nHOW TO WORK WITH THE OWNER\n'),'solo header');
assert.ok(!/\bteam\b/i.test(solo),'solo handoff says team: '+(/.{40}\bteam\b.{40}/i.exec(solo)||[''])[0]);
assert.match(rulesOf(solo),/^\d+\. Needs a yes first, in your words: "/m);assert.match(solo,/^## Who I am$/m);assert.match(solo,/^- In my words: "/m);
{const typed={...soloAnswers,team:'Each client\'s owner answers my questions'};assert.ok(renderLLMHandoff(mk(typed),typed,{}).includes('\nHOW TO WORK WITH THE OWNER\n'),'buyer_family solo reads as one person');}
{const alone={...answers,buyer_family:'owner',team:'Just me, with a part-time contractor for design'};assert.ok(renderLLMHandoff(data,alone,{}).includes('\nHOW TO WORK WITH THE OWNER\n'),'team answer "Just me" reads as one person');
 assert.ok(txt.includes('\nHOW TO WORK WITH THIS TEAM\n'),'14-person studio keeps team wording');}
// H10 nothing is called approved that the buyer never approved.
{const scrub=x=>JSON.parse(JSON.stringify(x).replace(/approved/gi,'cleared'));// the buyer's and the plan's own words may say approved; our wording never does
 for(const [d,an] of [[mk(soloAnswers),soloAnswers],[data,answers]]){const t=renderLLMHandoff(scrub(d),scrub(an),{setupFiles:true,preparedFor:'Brightline Studio'});assert.ok(!/approved/i.test(t),'"approved" in the handoff: '+(/.{40}approved.{40}/i.exec(t)||[''])[0]);}}
assert.ok(solo.includes('\nWORKFLOW CONTEXT\n')&&solo.includes('\nIMPLEMENTATION ROADMAP\n')&&solo.includes('A private companion to your Blueprint'));
// H11 the default rules fit a chat-only buyer; coding-agent rules sit in one optional part.
{const how=solo.split('\nHOW TO WORK WITH THE OWNER\n')[1].split('\nWORKFLOW CONTEXT\n')[0],[chat,coding]=how.split('IF YOU USE A CODING AGENT (optional; skip this if you work in a chat): ');
 assert.ok(coding&&/AGENTS\.md/.test(coding)&&/test version/.test(coding),'optional coding-agent part');
 assert.ok(!/AGENTS\.md|Cursor|Codex|Claude Code|test version|deploy|dry-run|dry run/i.test(chat),'coding-agent rule in the default rules: '+(/.{30}(AGENTS\.md|Cursor|Codex|Claude Code|test version|deploy|dry-run|dry run).{30}/i.exec(chat)||[''])[0]);
 assert.match(chat,/Draft its first piece here in this chat/);assert.match(chat,/one made-up example/);assert.doesNotMatch(chat,/redacted|masked/i);assert.match(chat,/read through/);
 const use=solo.split('\nHOW TO USE THIS FILE\n\n')[1].split('\n')[0];assert.match(use,/Then say "Start with W1\." It opens with a short interview \(HOW YOUR AI WORKS WITH YOU\), then starts\. Only if you use a coding agent \(Claude Code, Codex, Cursor\): /,'coding agents come after the chat setup, as optional');
 assert.ok(!/Code|Codex|Cursor/.test(use.split('Only if you use a coding agent')[0]),'chat setup names a coding agent');
 for(const blk of solo.split('\n\n').filter(b=>b.startsWith('WORKFLOW W')))assert.ok(!/deployment|test-only/.test(blk),'coding words in a workflow checkpoint');}
// H12 the inputs line never asks for what a prompt forbids: chat input is only each prompt's Input limit, from the same record.
for(const t of [solo,txt])for(const blk of t.split('\n\n').filter(b=>b.startsWith('WORKFLOW W'))){if(!/\nReady prompt 1 \(/.test(blk))continue;
 assert.match(blk,/\nInputs \(what the owner works from; only what a ready prompt's Input limit allows goes into this chat\): /,'inputs line without the Input-limit rule');}
assert.match(rulesOf(solo),/^\d+\. Made-up examples only[^\n]*only what each ready prompt's Input limit allows/m);
assert.ok(!/The one thing to request at the start/.test(solo),'old scattered request line');
// H13 windows read as ranges and hours agree in number.
assert.match(solo,/First step \(days 1-30\): /);assert.match(solo,/^DAYS 31-60 — W1 /m);assert.match(solo,/^DAYS 61-90 — W1 /m);assert.ok(!/days 30\)|^30 DAYS/m.test(solo));
assert.match(solo,/the Blueprint's figure\): 1 hour\/week$/m);assert.ok(!/\b1 hours\b/.test(solo),'1 hours');
// H14 YOUR SETUP carries the intake numbers the Blueprint used, and the budget as a ceiling.
{const setup=solo.split('\nYOUR SETUP — BUSINESS FACTS\n')[1].split('\nHOW YOUR AI WORKS')[0];
 for(const l of ['Hours a week in scope (your intake): 50 hours/week','Hours a week AI could help with (your intake): 8 hours/week','Value of one freed hour (your intake): USD 85'])assert.ok(setup.includes(l),'setup missing: '+l);
 // H14b the budget is one number in YOUR RULES and nowhere else (owner's 18, 6 Dec 2026).
 assert.match(rulesOf(solo),/^\d+\. AI budget: USD 80 a month \(one-time setup at most USD 1,200\)\. This line is the only place the limit lives/m);
 assert.ok(!/Spending ceiling|^Budget:/m.test(solo)&&head(solo).split('USD 80 a month').length===3,'budget printed outside its one rule (and the interview check)');}
// H15 the Before-W1 list is merged into the opening interview: never a second round of questions in W1's block.
{const w1=solo.split('\nWORKFLOW W1 — ')[1].split('\n\n')[0];assert.ok(!/Before W1|^\d+\. May real records/m.test(w1),'old Before list still in W1');
 assert.ok(!/"Before W1"/.test(solo),'old Before W1 pointer');
 assert.match(solo,/^Start here: W1 — [^\n]*Your first reply is the OPENING INTERVIEW in HOW YOUR AI WORKS WITH YOU above; then start W1\./m);}
// H16 the elevated records: finished work verbatim, skip list, data rules, baseline and stop rule, evals, per-venture switches.
{const fw={workflow_id:'W1',deliverable_kind:'email',deliverable:'Subject: [Client name] month-end: 3 items\n\nHi [first name],\n\nCould you tell me what these were for?\n1. 4 Nov, Staples, $82.10\n\nThanks,\nDana\nHarbor Lane Bookkeeping',prompt:'Draft my month-end email for one client from these cleaned rows.',example_input:'04/11 Staples 82.10 memo blank',expected_output:'Subject: [Client name] month-end: 1 item ... numbered line for Staples.'};
 const skip=[{item:'Auto-categorising in QuickBooks',why:'You review every category',revisit_when:'Never without your review'},{item:'Zapier email sends',why:'Every email needs your read-through',revisit_when:'After two clean month-ends'}];
 const doc=mk(soloAnswers,{'Finished work':[fw],'What we would skip':skip,'For your situation':[{kind:'tonight',title:'Tonight',body:'Open ChatGPT and paste the prompt.'}]});
 doc.sections['Security and permissions']=doc.sections['Security and permissions'].map(r=>({...r,tool_data_rules:'ChatGPT Plus: cleaned rows only; training off under Data controls (checked 6 Dec 2026)',human_review:'You read every draft before Gmail'}));
 doc.sections['Acceptance and rollback']=doc.sections['Acceptance and rollback'].map(r=>({...r,baseline_this_week:'Count minutes per client email',check_at_30_days:'Minutes per client under 10',stop_rule:'If drafts need more than 5 minutes of fixes by day 30, drop the prompt and keep the templates'}));
 doc.sections['Workflow inventory']=doc.sections['Workflow inventory'].map(w=>({...w,inputs:w.inputs+' Includes E3 and earlier notes (E1, E2).'}));
 const t=renderLLMHandoff(doc,soloAnswers,{setupFiles:true}),w1=t.split('\nWORKFLOW W1 — ')[1].split('\n\nWORKFLOW W')[0].split('\n\nIMPLEMENTATION ROADMAP')[0];
 assert.ok(w1.includes(fw.deliverable)&&w1.includes(fw.prompt)&&w1.includes(fw.example_input)&&w1.includes(fw.expected_output),'finished work not verbatim in W1');
 assert.ok(!/^Q5\. /m.test(t)&&/^Q4\. /m.test(t),'finished work written, yet the interview still asks for a past example');
 for(const l of ['What may go into each tool: ChatGPT Plus','Human review point: You read','Baseline to count this week: Count','Number to check at 30 days: Minutes','Stop rule: If drafts'])assert.ok(w1.includes(l),'W1 missing: '+l);
 assert.match(t,/\nWHAT NOT TO DO YET\n\n- Auto-categorising in QuickBooks\. Why: You review every category\. Revisit when: Never without your review\n- Zapier/);
 // Round 4 fixes: no double period '.. Revisit when:' when r.why ends with '.', and all Ownership transfer assets included.
 {const d2=mk(soloAnswers,{'What we would skip':[{item:'Auto-billing.',why:'Risk is too high on live invoices.',revisit_when:'After 90 days'}],'Ownership transfer':[
   {asset:'W1 invoice triage template',owner:'Owner',transfer:'Move to Owner drive',verification:'Open in Owner drive',revocation:'Remove pilot copy'},
   {asset:'Shared ChatGPT Business workspace',owner:'Owner',transfer:'Transfer admin to Owner',verification:'Check admin list',revocation:'Revoke temp admin'},
   {asset:'Prompt library for W1 to W3',owner:'Office manager',transfer:'File in shared folder',verification:'Open each prompt',revocation:'Remove draft copy'}
  ]},{n:3});
  const t2=renderLLMHandoff(d2,soloAnswers,{});
  assert.ok(!t2.includes('.. Revisit when:')&&!t2.includes('.. Why:'),'no double periods in WHAT NOT TO DO YET');
  assert.ok(t2.includes('W1 invoice triage template')&&t2.includes('SHARED OWNERSHIP & TRANSFER')&&t2.includes('Shared ChatGPT Business workspace')&&t2.includes('Prompt library for W1 to W3'),'all Ownership transfer records appear in handoff.txt');}
 assert.match(rulesOf(t),/^\d+\. Never start what WHAT NOT TO DO YET lists \(Auto-categorising in QuickBooks; Zapier email sends\)/m);assert.match(t,/^- Never start anything under WHAT NOT TO DO YET in the handoff file\.$/m);
 assert.match(t,/\nFOR YOUR SITUATION\n\nTonight:\nOpen ChatGPT and paste the prompt\./);
 assert.ok(!/\bE\d\b/.test(t)&&t.includes('Includes a vendor page and earlier notes.'),'evidence codes left in the handoff');
 const lead={...answers,buyer_family:'ai_leader'},ev=mk(lead,{'For your situation':[{kind:'eval',title:'W2 eval',body:'Case 1: ...\nPass bar: 9 of 10'},{kind:'cost_per_run',title:'Cost per run',body:'1,200 tokens x price'}]},{n:2});ev.sections['Prioritized opportunities']=[...ev.sections['Prioritized opportunities']].reverse();
 const tl=renderLLMHandoff(ev,lead,{});assert.match(tl.split('\nWORKFLOW W2 — ')[1].split('\n\n')[0],/\nEval — W2 eval:\nCase 1: \.\.\.\nPass bar: 9 of 10/,'eval not in its top-ranked workflow block');
 assert.ok(!tl.split('\nWORKFLOW W1 — ')[1].split('\n\n')[0].includes('Pass bar'));assert.match(tl,/\nFOR YOUR SITUATION\n\nCost per run:\n1,200 tokens/);
 const mv={...answers,automation_scope:'multi_venture',buyer_family:'multi_venture',venture_1:'Loop Labs: HubSpot, Stripe; the COO approves investor material; budget USD 2,500',venture_2:'Fieldnote: Beehiiv, Circle; I approve sponsor replies; budget USD 800'};
 const tm=renderLLMHandoff(mk(mv),mv,{});assert.match(rulesOf(tm),/^\d+\. Venture switches \(one shared setup\): before any work, name the venture it is for[^\n]*WHO checks: [^\n]+\n   - Venture 1: Loop Labs: [^\n]+\n   - Venture 2: Fieldnote: /m);
 assert.ok(!/Venture switches/.test(solo),'venture block for a one-business buyer');}
// H17-H25 HOW YOUR AI WORKS WITH YOU (owner's asks 6 Dec 2026): the opening interview, YOUR RULES with WHEN and WHO,
// the status line, task sheets, the handoff note, decisions, the five-step routine and house habits, fitted per buyer type.
{const fam={};
 for(const id of ['buyer-solo','buyer-owner','buyer-multi-venture','buyer-functional','buyer-ai-leader']){const an=profileAnswers(profileById(id)),d=mk(an,{},{n:3});fam[an.buyer_family]={an,d};}
 // functional: owners and checkers are the intake's roles; ai_leader: one eval per top workflow; owner: the 3 decisions.
 // solo: the fixture's own plan text says "The studio owner"; scrubbed so the check sees only our wording and the role fields.
 fam.solo.d=JSON.parse(JSON.stringify(fam.solo.d).replace(/The studio owner/g,'You'));
 const roles={W1:['Support operations lead','Team lead'],W2:['Returns team lead','Team lead'],W3:['Support operations lead','Director of Customer Experience']};
 for(const [n,k] of [['Build specifications','owner'],['AI workforce blueprint','supervisor']])fam.functional.d.sections[n]=fam.functional.d.sections[n].map(r=>({...r,[k]:roles[r.workflow_id][k==='owner'?0:1]}));
 fam.ai_leader.d.sections['For your situation']=['W1','W2','W3'].map(w=>({kind:'eval',workflow_id:w,title:w+' eval',body:'Case 1: denial code CO-50 ...\nPass bar: 9 of 10 cases right on facts and decision\nFailure modes: invented policy'}));
 fam.owner.d.sections['For your situation']=[1,2,3].map(i=>({kind:'decision',title:'Decision '+i,body:'Only you decide '+i+'. We recommend yes.'}));
 const out={};for(const [f,{an,d}] of Object.entries(fam))out[f]=renderLLMHandoff(d,an,{setupFiles:true});
 const block=t=>t.split('\nHOW YOUR AI WORKS WITH YOU\n\n')[1].split('\nHOW TO WORK WITH ')[0];
 const part=(t,name)=>{const m=new RegExp(`(?:^|\\n\\n)\\d+\\. ${name}[^\\n]*\\n([\\s\\S]*?)(?=\\n\\n\\d+\\. [A-Z][A-Z ,'-]+[A-Z](?: \\(|\\n)|$)`).exec(block(t));assert.ok(m,'part missing: '+name);return m[1];};
 const PARTS=['OPENING INTERVIEW','YOUR RULES','WHEN YOU ASK','MEANING, NOT EXACT PHRASING','END OF EVERY ANSWER','TASK SHEETS','WHERE WE LEFT OFF','DECISIONS LOG','HOW WORK GETS DONE','HOUSE HABITS'];
 for(const [f,t] of Object.entries(out)){const {an,d}=fam[f],b=block(t),ids=d.sections['Workflow inventory'].map(w=>w.workflow_id);
  // H17 every part present and filled from the intake and the Blueprint, in the order the file is read.
  for(const p of PARTS)part(t,p);
  assert.ok(head(t).indexOf('\nYOUR SETUP — BUSINESS FACTS\n')<head(t).indexOf('\nHOW YOUR AI WORKS WITH YOU\n')&&head(t).indexOf('\nHOW YOUR AI WORKS WITH YOU\n')<head(t).indexOf('\nHOW TO WORK WITH '),f+': block not after YOUR SETUP');
  assert.ok(!/Not specified|undefined|null|NaN|<date>\n|STATUS: not started — <date>/.test(b),f+': unfilled line in the block');
  assert.ok(part(t,'YOUR RULES').includes(`"${an.security}"`),f+': security rule not from the intake');
  if(an.approval_boundary)assert.ok(part(t,'YOUR RULES').includes(`"${an.approval_boundary}"`),f+': approval rule not from the intake');
  for(const id of ids)assert.match(part(t,'TASK SHEETS'),new RegExp(`(?:^|\\n)${id} — [^\\n]+\\nSTATUS: not started — 6 Dec 2026\\nNext step: [^\\n]+\\nOwner: [^\\n]+\\nLast result: none yet\\nOpen question: [^\\n]+\\nWaits: (?:none|you: [^\\n]+|outside: day \\d+ of your plan)`),f+': task sheet '+id);
  // K1 a workflow with a roadmap row points at its roadmap days, never only "starts after <other> is signed off".
  {const rm=d.sections['30/60/90 roadmap']||[],st=rm[0]?.workflow_id;for(const id of ids){if(id===st)continue;const row=rm.find(x=>x.workflow_id===id);if(!row?.window)continue;
   const sh=part(t,'TASK SHEETS').split(`${id} — `)[1].split('\n')[2];assert.match(sh,/^Next step: days [^\n]+ on the 30\/60\/90 roadmap: /,f+': task sheet '+id+' ignores its roadmap days: '+sh);}}
  for(const id of ids)assert.match(part(t,'HOW WORK GETS DONE'),new RegExp(`\\n${id} — [^\\n]+: Brief: [^.]+\\. Make: [^\\n]+ Check: [^\\n]+ Release: [^\\n]+ Prove: `),f+': routine row '+id);
  // H18 every rule says WHEN and WHO checks.
  const rules=part(t,'YOUR RULES').split('\n').filter(l=>/^\d+\. /.test(l));assert.ok(rules.length>=10,f+': rules');
  for(const r of rules)assert.match(r,/ WHEN: (when you ask|before it drafts|before anything is sent or published|before anything costs money|at the end of every answer|before it shows you a draft)[^.]*\. WHO checks: [^\n]+\.$/,f+': rule without WHEN/WHO: '+r.slice(0,80));
  assert.match(part(t,'YOUR RULES'),/^\d+\. When you say how you want things done from now on, in any words \([^\n]*"I'd rather not \.\.\."[^\n]*shows you the updated list\./m,f+': new-rule rule');
  // H19 the interview: at most 6 questions, the intake facts it depends on, the skip path, a setup by buyer type.
  const iv=part(t,'OPENING INTERVIEW'),qs=iv.match(/^Q\d\. /gm);assert.ok(qs.length>=3&&qs.length<=6,f+': '+qs.length+' questions');
  assert.ok((iv.match(/^Q\d\. [^\n]*\bstill\b/gm)||[]).length>=2,f+': fewer than 2 intake-fact confirmations');
  assert.match(iv,f==='solo'?/^Q\d\. Is this still how you approve: "I approve every email to a client/m:/^Q\d\. Is the Approver for W1 [^\n]+ still the one your "Who says yes" list names/m,f+': no confirmation of who approves');
  assert.match(iv,/your AI's first reply is this interview and nothing else/);assert.match(iv,/It asks each one once only/);
  assert.match(iv,/^"Skip the setup": only YOUR RULES \(part A, which includes the status line\) is switched on, and W1 starts at once/m);
  assert.match(iv,/^Q1\. My recommended setup for [^\n]+ Reply "yes", the letters you want, or "skip the setup"\.\n   A\. YOUR RULES[^\n]+\(always on\)\n   B\. WHEN YOU ASK/m);
  assert.match(iv,f==='solo'?/^Q1\. [^\n]*A, B, C, D, E, G on; F stays off/m:/^Q1\. [^\n]*A, B, C, D, E, F, G on \(all of them\)/m,f+': recommended setup');
  // H20-H23 fit by buyer type.
  const who=rules.map(r=>/WHO checks: (.+)\.$/.exec(r)[1]);
  if(f==='solo'){assert.ok(!/\bteam\b|Studio owner/i.test(b),'solo block names a team role');for(const w of who)assert.match(w,/^(you|the AI itself(, then you at your read-through|; you confirm)?)$/,'solo WHO: '+w);
   assert.match(part(t,'HOW WORK GETS DONE'),/\nW1 — [^\n]+: Brief: you\. [^\n]*Check: a fresh chat as your checker, then you [^\n]*Release: you\. Prove: you,/);}
  if(f==='functional'){for(const w of who)assert.ok(!/^the AI itself$/.test(w)&&/Director of Customer Experience|Support operations lead|Team lead|Returns team lead/.test(w),'functional rule without an owner: '+w);
   for(const id of ids){const row=part(t,'HOW WORK GETS DONE').split('\n').find(l=>l.startsWith(id+' — '));for(const step of ['Brief','Check','Release','Prove'])assert.match(row,new RegExp(`${step}: [^.]*(${roles[id].join('|')})`),'functional '+id+' '+step+' without a role');}}
  if(f==='ai_leader')for(const id of ids){assert.match(rules.find(r=>new RegExp(`^\\d+\\. ${id} [^\\n]*a person reviews`).test(r)),/Pass bar: 9 of 10 cases right on facts and decision\./,'ai_leader review rule '+id+' without its pass bar');
   assert.match(part(t,'HOW WORK GETS DONE').split('\n').find(l=>l.startsWith(id+' — ')),/Check: [^\n]*Pass bar: 9 of 10 cases right on facts and decision\. Release/,'ai_leader Check '+id+' without its pass bar');}
  if(f==='owner'){assert.match(b,/^[^\n]+\n\n1\. DECISIONS LOG \(part F\)\nDecisions only you can make, each with our recommendation:\n- Decision 1: [^\n]+\n- Decision 2: [^\n]+\n- Decision 3: /,'owner: decisions not first');
   assert.ok(!/FOR YOUR SITUATION[\s\S]*Decision 1/.test(head(t)),'owner decisions printed twice');assert.match(part(t,'HOW WORK GETS DONE'),/\nWho does each step:\n/);}
  if(f==='multi_venture')assert.match(part(t,'YOUR RULES'),/Venture switches \(one shared setup\)[^\n]+\n   - Venture 1: Loop Labs: [^\n]*the COO approves/,'multi_venture: per-venture switches and owners');
  // H24 never says how a Blueprint is made.
  {// our own wording only: every plan and intake string is swapped for neutral text first.
   const KEEP=new Set(['workflow_id','kind','buyer_family','automation_scope','window','rank']);
   const neutral=x=>Array.isArray(x)?x.map(neutral):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,KEEP.has(k)?v:typeof v==='string'?'Plan text.':neutral(v)])):x;
   const nb=block(renderLLMHandoff({...d,sections:neutral(d.sections)},neutral(an),{}));
   const HOW_MADE=/\bgenerat(?:ed|es|ing|ion)\b|\bAI[- ](?:wrote|written|made|created)\b|(?:written|made|created) by (?:an? )?(?:AI|model)|\b(?:language|our|the|a) models?\b|\bLLM\b/i;
   assert.ok(!HOW_MADE.test(nb),f+': how-made words: '+(HOW_MADE.exec(nb)||[''])[0]);}
  // H25 the owner's 10-18: intent, margin of error, every miss a rule, done means seen live, nothing cut hidden, judge as the
  // receiver, read everything before a retry (one source of truth and the budget line are H7 and H14b).
  assert.match(part(t,'WHEN YOU ASK'),/reads what you mean, never trigger words\. "Can we stop doing X" or "I'd rather not X" is a standing rule[^\n]*"Thoughts\?"[^\n]*means discuss: nothing is built until you say go\. When it is unsure[^\n]*states its reading in one line/,f+': intent');
  assert.match(part(t,'WHEN YOU ASK'),/^Before any work on an ask, your AI writes 2-4 short bullets: what it fully involves[^\n]*anything it can't do here or must ask about first/m,f+': when you ask');
  assert.match(part(t,'MEANING, NOT EXACT PHRASING'),/it judges meaning: the right facts, numbers, decision and tone\. Different words that say the same thing pass[^\n]*Only legal or safety lines[^\n]*stay word for word/,f+': meaning');
  const h=part(t,'HOUSE HABITS');
  assert.match(h,/margin of about 25%\. Inside the margin it ships the work with a one-line note[^\n]*only broken or wrong work fails\. Legal, money and safety items have no margin/,f+': margin');
  assert.match(h,/Every miss becomes a rule: when you correct it, it adds or tightens a rule in YOUR RULES on the spot, shows it, and names the moment/,f+': miss becomes a rule');
  assert.match(h,/Nothing cut is hidden: [^\n]*"Not done:", word for word, [^\n]*just above the status line/,f+': nothing cut hidden');
  assert.match(h,/Read everything before trying again or paying again: [^\n]*reads every output and error first, then fixes every problem in one go/,f+': read everything');
  assert.match(part(t,'HOW WORK GETS DONE'),/Until you confirm it, your AI says "drafted, not yet checked live", never "done"\./,f+': done means seen working');
  assert.match(part(t,'HOW WORK GETS DONE'),/as the person who receives it [^\n]*asks "would they be glad to get this\?"/,f+': judge as the receiver');
  assert.match(part(t,'END OF EVERY ANSWER'),/\n🔴 YOU NEED TO: [^\n]+\n🟡 YOUR YES: [^\n]+\n✅ [^\n]+\nEach choice your AI took on your behalf goes on its own line just above it: ⭐ /,f+': status line');
  assert.match(part(t,'WHERE WE LEFT OFF'),/in 6 lines or fewer[^\n]*\nWHERE WE LEFT OFF \(<date>\) — Done: [^\n]+\nIn progress: [^\n]+\nNext: [^\n]+\nDecisions made: [^\n]+\nRules added: [^\n]+\nSetup and open questions: On: <the parts you chose in the opening interview>/,f+': handoff note');
  assert.match(part(t,'HOUSE HABITS'),/Monthly rule check: on the 1st[^\n]*each rule in YOUR RULES[^\n]*keep, tighten, merge or cut/,f+': monthly rule check');
  assert.equal((t.match(/Monthly rule check/g)||[]).length,1,f+': the monthly check is said once');
  // Kit panel items (owner's yes 22 Dec 2026): the safety floor, the free-and-undoable rule, the sheet's Waits line, the
  // decisions log, and the habits. Meaning is checked; only the safety floor is pinned word for word.
  assert.ok(part(t,'YOUR RULES').includes(SAFETY_FLOOR),f+': safety floor in YOUR RULES');
  assert.match(part(t,'YOUR RULES'),/free and can be undone, it decides and does, and tells you on a ⭐ line/,f+': decides the free and undoable');
  assert.match(part(t,'TASK SHEETS'),/Waits[^\n]*none[^\n]*you[^\n]*outside/,f+': the sheet explains Waits');
  assert.match(part(t,'DECISIONS LOG'),/logs every ⭐ choice it makes and every yes you give, dated/,f+': decisions log');
  assert.match(h,/Fixed:/,f+': the Fixed line');assert.ok(h.indexOf('Fixed:')<h.indexOf('Not done:'),f+': Fixed above Not done');
  assert.match(h,/Failed means tried and broke/,f+': failed means tried and broke');
  assert.match(h,/Retire, never delete/,f+': retire never delete');
  assert.ok(!/night[- ]shift/i.test(t.split('HOW TO WORK WITH ')[0].split('HOW YOUR AI WORKS WITH YOU')[1]||''),f+': the handoff block never switches night shift on');
  // the ready-made setup blocks point the assistant at the interview and this block.
  for(const n of ['CLAUDE.md','ChatGPT Project or custom GPT instructions'])assert.match(/===== BEGIN NAME =====\n([\s\S]*?)\n===== END /.exec(t.replace('BEGIN '+n,'BEGIN NAME'))[1],/OPENING INTERVIEW[^\n]*HOW YOUR AI WORKS WITH YOU/,f+': '+n+' does not point at the interview');}
}
// The buyer never reads "not_sure" in the lines carried from their intake (panel 27 Dec 2026).
{const t=renderLLMHandoff(data,{...answers,workflows:'1. Post invoices: 4 per month, in Xero, done by not_sure (not_sure people).',tools:'Xero, not_sure'},{setupFiles:true});
 assert.ok(t.includes('in Xero, who does it: not sure.')&&t.includes('Xero, not sure')&&!t.includes('not_sure'),'"not sure" is said in words');}
console.log('llm-handoff-test: ok');
// A personal-lane kit never takes the business model's figure as its budget (hostile review 14 Dec 2026): it says no
// budget is set instead.
{const d={...mk(soloAnswers),lane:'personal'},t=renderLLMHandoff(d,soloAnswers,{});
 assert.ok(d.financial_model.status==='ready','fixture model is ready, so the figure would print');
 assert.doesNotMatch(t,/AI budget: USD/,'personal lane takes the business figure');assert.match(t,/No AI budget is set in this file/);
 console.log('llm-handoff-test: personal lane budget ok');}
// A v2 business kit: the budget is the top of the budget band they picked, and says so (v2 money, 15 Dec 2026).
{const fs=await import('node:fs'),{legacyProjection}=await import('../assets/intake-v2.js');
 const j=JSON.parse(fs.readFileSync('scripts/fixtures/intake-v2/buyer-owner-v2.json','utf8')),v={...(j.v2||j.answers?.v2||j),c13_exact:undefined,c14_exact:undefined,c15_exact:undefined};
 const a={...legacyProjection(v),v2:v},d={...mk(soloAnswers),financial_model:calculateFinancialModel({...a,plan_hours_week:'6.00',plan_setup_usd:'1200.00',plan_recurring_usd:'90.00'})};
 assert.equal(d.financial_model.status,'ready');
 assert.match(renderLLMHandoff(d,a,{}),/AI budget: USD [\d,.]+ a month \(one-time setup at most USD [\d,.]+\), the top of the budget band you picked\./);
 console.log('llm-handoff-test: v2 band budget ok');}
// Exact figures given (trial hostile read 15 Dec 2026): the kit quotes the buyer's own figures as theirs, never as a band.
{const fs=await import('node:fs'),{legacyProjection}=await import('../assets/intake-v2.js');
 const j=JSON.parse(fs.readFileSync('scripts/fixtures/intake-v2/buyer-owner-v2.json','utf8')),v={...(j.v2||j.answers?.v2||j),c14_exact:'600',c15_exact:'6000'};
 const a={...legacyProjection(v),v2:v},d={...mk(soloAnswers),financial_model:calculateFinancialModel({...a,plan_hours_week:'6.00',plan_setup_usd:'1200.00',plan_recurring_usd:'90.00'})};
 const t=renderLLMHandoff(d,a,{});assert.match(t,/AI budget: USD 600(\.00)? a month \(one-time setup at most USD 6,000(\.00)?\), the figures you gave\./);assert.doesNotMatch(t,/budget band you picked/);
 console.log('llm-handoff-test: v2 exact budget ok');}
// A household kit (paid-11 buyer read, 29 Dec 2026): no bare consumer-plan ban that its own tool rules contradict, no
// business liability wording, and a budget written in the buyer's notes still holds.
{const fs=await import('node:fs'),{legacyProjection}=await import('../assets/intake-v2.js');
 const j=JSON.parse(fs.readFileSync('scripts/fixtures/intake-v2/buyer-individual-v2.json','utf8')),v={...(j.v2||j.answers?.v2||j),c5:['customer_messages']};
 const a={...legacyProjection(v),v2:v},t=renderLLMHandoff({...mk(soloAnswers),lane:'personal'},a,{});
 assert.match(t,/A plan not named there stays on made-up examples/);assert.doesNotMatch(t,/A consumer plan \(ChatGPT Plus/);
 assert.match(t,/what you agree to, what it could cost and how to get out/);assert.doesNotMatch(t,/liability caps|litigation exposure/);
 assert.match(t,/If your own notes name a monthly limit, it holds\./);
 assert.doesNotMatch(t,/customer_messages/,'a generic tick is never printed as a raw id');
 const b=renderLLMHandoff(mk(soloAnswers),soloAnswers,{});
 assert.match(b,/A consumer plan \(ChatGPT Plus/);assert.match(b,/liability caps, and litigation exposure/);assert.doesNotMatch(b,/your own notes name a monthly limit/);
 console.log('llm-handoff-test: household wording ok');}

// K3: real records only where the Blueprint clears this chat's own tool and plan; a bare yes never overrides it.
{const t=txt;const r=rulesOf(t);
assert.match(r,/names this chat's own tool and plan as allowed[^\n]*AND you said yes/,'records rule must need the tool cleared AND a yes');
assert.match(r,/consumer plan[^\n]*stays on made-up examples, whatever the answer/,'consumer plan must stay on made-up examples');
assert.match(t,/hich AI tool and plan is this chat on/,'interview must ask which tool and plan');
assert.ok(!/real records come into this chat now[^\n]*\(yes\)/.test(t),'old bare yes/no records question still present');
console.log('records gated by tool ok');}
// The First step line reads the work; the holiday notes code wrote stay in the roadmap. Any AI, a company platform too.
{const doc=structuredClone(data),row=doc.sections['30/60/90 roadmap'][0];
 row.action='Operations (week 1): Do nothing new over Christmas. Open the calendar. Turn on the booking page.';
 const t=renderLLMHandoff(doc,answers,{dates:{holidays:[{moves:'Do nothing new over Christmas',live:''}]}});
 const line=/First step \(days [^)]*\): [^\n]*/.exec(t)[0];
 assert.match(line,/First step \(days [^)]*\): Open the calendar\. Turn on the booking page\. Holiday and busy-season weeks move these days; the 30\/60\/90 roadmap in your Blueprint has the dates\./);
 assert.doesNotMatch(line,/Do nothing new/,'first step opens on the work, not the holiday note');
 assert.match(t,/It works with any AI that takes instructions and a file\./,'the file is not for three AIs only');
 assert.match(t,/Microsoft 365 Copilot on a work account, Amazon Bedrock/,'the interview offers the company platforms');
 console.log('first step and any-AI wording ok');}

