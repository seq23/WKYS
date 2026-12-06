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
// H2 how to work with this team (a 14-person studio reads "team"): start, order, ask-first list, sign-off owners, done = acceptance test.
const ids=doc.sections['Workflow inventory'].map(w=>w.workflow_id),start=doc.sections['30/60/90 roadmap'][0].workflow_id;
assert.ok(txt.includes(`Start here: ${start} — `),'start line');
assert.match(txt,/^Order: W\d[^\n]+→/m);for(const id of ids)assert.ok(new RegExp(`^Order: .*${id} `,'m').test(txt),'order lists '+id);
{const how=txt.split('HOW TO WORK WITH THIS TEAM')[1].split('WORKFLOW CONTEXT')[0];for(const a of ['live data','sending, posting or publishing','spending money','deleting or overwriting','changing accounts, permissions'])assert.match(how,new RegExp('^Ask the workflow\'s owner \\(see Who signs off\\) first, every time, before: .*'+a,'m'),'ask-first: '+a);}
assert.ok(txt.includes(`"${answers.approval_boundary}"`),'their own approval words quoted');
assert.match(txt,/^Who signs off: W1 [^;\n]+;/m);
assert.match(txt,/Done means: the workflow's acceptance test, run as written[^\n]+gives its expected result, and its owner signs it off/);assert.match(txt,/Data in this assistant: made-up examples only/);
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
 const main=pdfPages(Buffer.from(await (await exportResponse(pub,answers,'pdf')).arrayBuffer())).flat().join(' ');assert.ok(main.includes('Implementation Handoff'),'main PDF keeps the handoff');}
// H9-H16: the buyer's own AI (solo bookkeeper paste test, 6 Dec 2026). Rendered straight from a structured record so the
// new Blueprint records (Finished work, What we would skip, the added fields) are covered before the writer emits them.
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';
const soloAnswers={...profileAnswers(profileById('buyer-solo')),plan_hours_week:'1'};
const mk=(ans,extra={},{n=1}={})=>{const d=structureFixtureV3(ans,{n});return {format:'structured',report_sha256:'a'.repeat(64),sections:{...d.sections,...extra},financial_model:calculateFinancialModel(ans)};};
const solo=renderLLMHandoff(mk(soloAnswers),soloAnswers,{setupFiles:true});
const head=t=>t.split('\nREADY-MADE SETUP FILES (OPTIONAL)\n')[0];
// H9 one-person buyers read "the owner", never "team" (buyer_family solo, or a team answer saying they work alone).
assert.ok(solo.includes('\nHOW TO WORK WITH THE OWNER\n'),'solo header');
assert.ok(!/\bteam\b/i.test(solo),'solo handoff says team: '+(/.{40}\bteam\b.{40}/i.exec(solo)||[''])[0]);
assert.match(solo,/^In the owner's own words: "/m);assert.match(solo,/^## Who I am$/m);assert.match(solo,/^- In my words: "/m);
{const typed={...soloAnswers,team:'Each client\'s owner answers my questions'};assert.ok(renderLLMHandoff(mk(typed),typed,{}).includes('\nHOW TO WORK WITH THE OWNER\n'),'buyer_family solo reads as one person');}
{const alone={...answers,buyer_family:'owner',team:'Just me, with a part-time contractor for design'};assert.ok(renderLLMHandoff(data,alone,{}).includes('\nHOW TO WORK WITH THE OWNER\n'),'team answer "Just me" reads as one person');
 assert.ok(txt.includes('\nHOW TO WORK WITH THIS TEAM\n')&&txt.includes("In the team's own words"),'14-person studio keeps team wording');}
// H10 nothing is called approved that the buyer never approved.
{const scrub=x=>JSON.parse(JSON.stringify(x).replace(/approved/gi,'cleared'));// the buyer's and the plan's own words may say approved; our wording never does
 for(const [d,an] of [[mk(soloAnswers),soloAnswers],[data,answers]]){const t=renderLLMHandoff(scrub(d),scrub(an),{setupFiles:true,preparedFor:'Brightline Studio'});assert.ok(!/approved/i.test(t),'"approved" in the handoff: '+(/.{40}approved.{40}/i.exec(t)||[''])[0]);}}
assert.ok(solo.includes('\nWORKFLOW CONTEXT\n')&&solo.includes('\nIMPLEMENTATION ROADMAP\n')&&solo.includes('A private companion to your Blueprint'));
// H11 the default rules fit a chat-only buyer; coding-agent rules sit in one optional part.
{const how=solo.split('\nHOW TO WORK WITH THE OWNER\n')[1].split('\nWORKFLOW CONTEXT\n')[0],[chat,coding]=how.split('IF YOU USE A CODING AGENT (optional; skip this if you work in a chat): ');
 assert.ok(coding&&/AGENTS\.md/.test(coding)&&/test version/.test(coding),'optional coding-agent part');
 assert.ok(!/AGENTS\.md|Cursor|Codex|Claude Code|test version|deploy|dry-run|dry run/i.test(chat),'coding-agent rule in the default rules: '+(/.{30}(AGENTS\.md|Cursor|Codex|Claude Code|test version|deploy|dry-run|dry run).{30}/i.exec(chat)||[''])[0]);
 assert.match(chat,/Draft its first piece here in this chat/);assert.match(chat,/one made-up or redacted example/);assert.match(chat,/read through/);
 const use=solo.split('\nHOW TO USE THIS FILE\n\n')[1].split('\n')[0];assert.match(use,/Then say "Start with W1\." Only if you use a coding agent \(Claude Code, Codex, Cursor\): /,'coding agents come after the chat setup, as optional');
 assert.ok(!/Code|Codex|Cursor/.test(use.split('Only if you use a coding agent')[0]),'chat setup names a coding agent');
 for(const blk of solo.split('\n\n').filter(b=>b.startsWith('WORKFLOW W')))assert.ok(!/deployment|test-only/.test(blk),'coding words in a workflow checkpoint');}
// H12 the inputs line never asks for what a prompt forbids: chat input is only each prompt's Input limit, from the same record.
for(const t of [solo,txt])for(const blk of t.split('\n\n').filter(b=>b.startsWith('WORKFLOW W'))){if(!/\nReady prompt 1 \(/.test(blk))continue;
 assert.match(blk,/\nInputs \(what the owner works from; only what a ready prompt's Input limit allows goes into this chat\): /,'inputs line without the Input-limit rule');}
assert.match(solo,/^Data in this assistant: [^\n]*only what each ready prompt's Input limit allows/m);
assert.ok(!/The one thing to request at the start/.test(solo),'old scattered request line');
// H13 windows read as ranges and hours agree in number.
assert.match(solo,/First step \(days 1-30\): /);assert.match(solo,/^DAYS 31-60 — W1 /m);assert.match(solo,/^DAYS 61-90 — W1 /m);assert.ok(!/days 30\)|^30 DAYS/m.test(solo));
assert.match(solo,/the Blueprint's figure\): 1 hour\/week$/m);assert.ok(!/\b1 hours\b/.test(solo),'1 hours');
// H14 YOUR SETUP carries the intake numbers the Blueprint used, and the budget as a ceiling.
{const setup=solo.split('\nYOUR SETUP\n')[1].split('\nHOW TO WORK')[0];
 for(const l of ['Hours a week in scope (your intake): 50 hours/week','Hours a week AI could help with (your intake): 6 hours/week','Value of one freed hour (your intake): USD 85','Spending ceiling: USD 1,200 one-time and USD 80 a month at most.'])assert.ok(setup.includes(l),'setup missing: '+l);}
// H15 one "Before W1" list, asked once, at the top of W1's block; with finished work written, only the data question is left.
{const w1=solo.split('\nWORKFLOW W1 — ')[1].split('\n\n')[0].split('\n');
 assert.match(w1[1],/^Before W1, ask the owner these \d things, all at once in your first reply/,'Before list is not first in W1');
 assert.equal(head(solo).match(/Before W1, ask /g).length,1,'Before list printed more than once');
 assert.match(w1[2],/^1\. May real records, cleaned exactly as each ready prompt's Input limit says, go into this chat now/);
 assert.match(solo,/^Start here: W1 — [^\n]*Your first reply asks the "Before W1" questions at the top of WORKFLOW W1 below\./m);}
// H16 the elevated records: finished work verbatim, skip list, data rules, baseline and stop rule, evals, per-venture switches.
{const fw={workflow_id:'W1',deliverable_kind:'email',deliverable:'Subject: [Client name] month-end: 3 items\n\nHi [first name],\n\nCould you tell me what these were for?\n1. 4 Nov, Staples, $82.10\n\nThanks,\nDana\nHarbor Lane Bookkeeping',prompt:'Draft my month-end email for one client from these cleaned rows.',example_input:'04/11 Staples 82.10 memo blank',expected_output:'Subject: [Client name] month-end: 1 item ... numbered line for Staples.'};
 const skip=[{item:'Auto-categorising in QuickBooks',why:'You review every category',revisit_when:'Never without your review'},{item:'Zapier email sends',why:'Every email needs your read-through',revisit_when:'After two clean month-ends'}];
 const doc=mk(soloAnswers,{'Finished work':[fw],'What we would skip':skip,'For your situation':[{kind:'tonight',title:'Tonight',body:'Open ChatGPT and paste the prompt.'}]});
 doc.sections['Security and permissions']=doc.sections['Security and permissions'].map(r=>({...r,tool_data_rules:'ChatGPT Plus: cleaned rows only; training off under Data controls (checked 6 Dec 2026)',human_review:'You read every draft before Gmail'}));
 doc.sections['Acceptance and rollback']=doc.sections['Acceptance and rollback'].map(r=>({...r,baseline_this_week:'Count minutes per client email',check_at_30_days:'Minutes per client under 10',stop_rule:'If drafts need more than 5 minutes of fixes by day 30, drop the prompt and keep the templates'}));
 doc.sections['Workflow inventory']=doc.sections['Workflow inventory'].map(w=>({...w,inputs:w.inputs+' Includes E3 and earlier notes (E1, E2).'}));
 const t=renderLLMHandoff(doc,soloAnswers,{setupFiles:true}),w1=t.split('\nWORKFLOW W1 — ')[1].split('\n\nWORKFLOW W')[0].split('\n\nIMPLEMENTATION ROADMAP')[0];
 assert.ok(w1.includes(fw.deliverable)&&w1.includes(fw.prompt)&&w1.includes(fw.example_input)&&w1.includes(fw.expected_output),'finished work not verbatim in W1');
 assert.match(w1,/^Before W1, ask the owner this one question, all at once/m,'finished work written, yet more than one question');
 for(const l of ['What may go into each tool: ChatGPT Plus','Human review point: You read','Baseline to count this week: Count','Number to check at 30 days: Minutes','Stop rule: If drafts'])assert.ok(w1.includes(l),'W1 missing: '+l);
 assert.match(t,/\nWHAT NOT TO DO YET\n\n- Auto-categorising in QuickBooks\. Why: You review every category\. Revisit when: Never without your review\n- Zapier/);
 assert.match(t,/^Never start anything under WHAT NOT TO DO YET/m);assert.match(t,/^- Never start anything under WHAT NOT TO DO YET in the handoff file\.$/m);
 assert.match(t,/\nFOR YOUR SITUATION\n\nTonight:\nOpen ChatGPT and paste the prompt\./);
 assert.ok(!/\bE\d\b/.test(t)&&t.includes('Includes source 3 and earlier notes.'),'evidence codes left in the handoff');
 const lead={...answers,buyer_family:'ai_leader'},ev=mk(lead,{'For your situation':[{kind:'eval',title:'W2 eval',body:'Case 1: ...\nPass bar: 9 of 10'},{kind:'cost_per_run',title:'Cost per run',body:'1,200 tokens x price'}]},{n:2});ev.sections['Prioritized opportunities']=[...ev.sections['Prioritized opportunities']].reverse();
 const tl=renderLLMHandoff(ev,lead,{});assert.match(tl.split('\nWORKFLOW W2 — ')[1].split('\n\n')[0],/\nEval — W2 eval:\nCase 1: \.\.\.\nPass bar: 9 of 10/,'eval not in its top-ranked workflow block');
 assert.ok(!tl.split('\nWORKFLOW W1 — ')[1].split('\n\n')[0].includes('Pass bar'));assert.match(tl,/\nFOR YOUR SITUATION\n\nCost per run:\n1,200 tokens/);
 const mv={...answers,automation_scope:'multi_venture',buyer_family:'multi_venture',venture_1:'Loop Labs: HubSpot, Stripe; the COO approves investor material; budget USD 2,500',venture_2:'Fieldnote: Beehiiv, Circle; I approve sponsor replies; budget USD 800'};
 const tm=renderLLMHandoff(mk(mv),mv,{});assert.match(tm,/^Venture switches \(one shared setup\): before any work, name the venture it is for[^\n]*\n- Venture 1: Loop Labs: [^\n]+\n- Venture 2: Fieldnote: /m);
 assert.ok(!/Venture switches/.test(solo),'venture block for a one-business buyer');}
console.log('llm-handoff-test: ok');
