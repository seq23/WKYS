import assert from 'node:assert/strict';
// A fresh buyer read of a paid TEST Blueprint (solo bookkeeper, 47 pages, 6 Dec 2026) said "worth $1,500: no". Each of
// her findings is checked here on a real render: the AI handoff reprinted over eight pages, the proposal repeating the
// Blueprint, "your team" to a one-person business, "Approved" for things she never approved, evidence IDs (E3) in the
// text, a label split mid-word ("CUSTOMER DEPENDENCIE S"), and a page holding one small box.
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {researchAppendix} from '../server/assessment-research.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {pdfExport,exportResponse} from '../server/assessment-exports.mjs';
import {soloBuyer,buyerSourceCitations} from '../server/buyer-voice.mjs';
import {implementationProposal} from '../server/implementation-proposal.mjs';
import {ownerProposalText} from './e2e/owner-proposal.mjs';
import {ONE_FILE} from '../server/handoff-zip.mjs';
import {hash} from '../server/commercial.mjs';
import {pdfPages,actualText as actual} from './pdf-read.mjs';

const ready={...answersFixture,automation_scope:'department',finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'2000',finance_setup_usd:'10000',finance_recurring_usd:'500'};
const doc=structureFixture(ready);
for(const r of doc.sections['Implementation options'])r.approach='BUY: No product evaluated; CONFIGURE: Filter view in existing Sheets; BUILD: A scheduled script; HYBRID: Configure now, script after the 90-day gate. RECOMMENDED: CONFIGURE';
doc.sections['Cost assumptions'][0].setup_cost='E2: $40 one-time setup';
doc.sections['Technology alternatives'][0].verification='E1: Creates Gmail drafts';
// Evidence IDs inside free text, as the writer leaves them: in a parenthetical, after "in", as a subject, and one (E3)
// (E7) that matches no source.
doc.sections['Technology alternatives'][0].alternative='A paid add-on seat for the same drafting (seat listed in E2), or a manual checklist (see E7)';
doc.sections['Technology alternatives'][0].unknowns_or_assumptions='E1 lists no price lines, and the add-on price in E2 still needs confirming; the page in E7 was not used.';
const evidence=[{id:'E1',product:'Example Sheets add-on',source_url:'https://example.com/pricing',checked_at:'2026-12-01T00:00:00Z',evidence_hash:'a'.repeat(64),price_lines:[],capability_lines:['Creates Gmail drafts']},
 {id:'E2',product:'Example Forms tool',source_url:'https://forms.example.com/pricing',checked_at:'2026-12-02T00:00:00Z',evidence_hash:'b'.repeat(64),price_lines:['$40 one-time setup'],capability_lines:['Builds intake forms']},
 {id:'E3',product:'Uncited Vendor',source_url:'https://uncited.example.com/',checked_at:'2026-12-02T00:00:00Z',evidence_hash:'c'.repeat(64),price_lines:['$9 per month'],capability_lines:[]}];
const report=attachFinancialModel(renderStructure(doc),ready,{draft:true})+researchAppendix(evidence,doc.sections);
const sha=await hash(report),model=calculateFinancialModel(ready);
const proposal=ownerProposalText(implementationProposal({format:'structured',report_sha256:sha,sections:doc.sections}),{customerOwner:'the owner'});
const data={report,report_sha256:sha,published_at:'2026-12-06T02:30:00Z',proposal,financial_model:model,llm_handoff:'Implementation Handoff\nAPPROVAL CHECKPOINT: Stop after a test-only draft.'};
const render=(d,opts={})=>{const b=pdfExport(d,opts);return {b,pages:pdfPages(b)};};
const flat=pg=>pg.map(p=>p.join(' ')).join(' ').replace(/\s+/g,' ');
const pageOf=(pg,title)=>{const i=pg[1].indexOf(title);assert.ok(i>=0,'contents lists '+title);return Number(pg[1][i+1]);};

// ---- 1. The handoff is its own download: one page says what it is and how to use it, and nothing of it is reprinted ----
{const res=await exportResponse({report,published_at:data.published_at,proposal:''},ready,'pdf');const pg=pdfPages(Buffer.from(await res.arrayBuffer()));
 const handoff=await (await exportResponse({report,published_at:data.published_at,proposal:''},ready,'llm-handoff')).text();
 const text=flat(pg),at=pageOf(pg,'Your AI handoff file');
 assert.ok(pg[at-1].includes('Your AI handoff file')&&['START-HERE.md',ONE_FILE].every(f=>flat([pg[at-1]]).includes(f)),'the handoff page names what to open in the zip (START-HERE.md, then the one file a chat app takes)');
 for(const w of ['CHATGPT','CLAUDE','GEMINI'])assert.ok(pg[at-1].includes(w),'one line on using it with '+w);
 assert.match(text,/ready-made setup (text|files)/,'it says the file carries the ready-made setup');
 assert.equal(pg.filter(p=>p[p.lastIndexOf('SPRY AI BLUEPRINT')+1]==='Your AI handoff file').length,1,'the handoff takes one page');
 const own=handoff.split('\n').map(l=>l.trim()).filter(l=>l.length>=40);assert.ok(own.length>=20,'the handoff file has its own text to compare');
 const reprinted=own.filter(l=>text.includes(l.replace(/\s+/g,' ')));assert.ok(reprinted.length<=1,'handoff lines reprinted in the PDF: '+reprinted.slice(0,3).join(' / '));
 for(const w of ['READY-MADE SETUP FILES','APPROVAL CHECKPOINT','How to use this file'])assert.ok(!text.includes(w),'handoff text in the PDF: '+w);}

// ---- 2. The optional proposal: short, points at the Blueprint's pages, credit worded as the closing page words it ----
const owner=render(data,{answers:ready}),opg=owner.pages,otext=flat(opg);
{const at=pageOf(opg,'Implementation proposal (optional)');assert.ok(opg[at-1].includes('Implementation proposal (optional)'),'the proposal opens where the contents says');
 const refs=[...otext.matchAll(/\((How each workflow runs|Security and permissions|Acceptance and rollback), page (\d+)/g),...otext.matchAll(/; (Security and permissions|Acceptance and rollback), page (\d+)/g)];
 assert.doesNotMatch(otext,/\((Build specifications|Implementation options|Acceptance and rollback)[,)]/,'the proposal never points at a section the PDF prints inside "How each workflow runs"');
 // The proposal is last: after the closing page, after every page of value (buyer bar, 6 Dec 2026).
 const close=pageOf(opg,'What happens next');assert.ok(at>close&&opg.at(-1).includes('SPRY AI BLUEPRINT')&&/DEFECT CORRECTION/.test(flat(opg.slice(at-1))),'the proposal is the last part');
 assert.ok(refs.length>=2&&refs.some(r=>r[1]==='How each workflow runs')&&refs.some(r=>r[1]==='Security and permissions'),'the proposal names Blueprint pages: '+refs.length);
 for(const [,name,n] of refs)assert.ok(opg[Number(n)-1].includes(name),`${name} is on page ${n} as the proposal says`);
 assert.ok(opg[close-1].join(' ').includes(`Your implementation proposal, page ${at}, shows the credit applied.`),'closing page points at the proposal page');
 const credit='the $1,500 you paid for this Blueprint can count toward the $10,000 30-day installation for eligible customers';
 assert.ok(otext.includes('The'+credit.slice(3))&&opg[close-1].join(' ').replace(/\s+/g,' ').includes(credit),'the credit is worded the same in the proposal and on the closing page');
 assert.doesNotMatch(flat(opg.slice(at-1)),/applies once|week 5|provides access/i,'no second credit wording, no 5-week schedule, no open-ended access');
 const pages=opg.filter(p=>p[p.lastIndexOf('SPRY AI BLUEPRINT')+1]==='Implementation proposal (optional)').length;assert.ok(pages<=2,'the proposal runs to '+pages+' pages');}

// ---- 3. "your team" follows the intake: a one-person business reads "you" ----
assert.equal(soloBuyer({buyer_family:'solo'}),true);assert.equal(soloBuyer({buyer_family:'individual'}),true);
assert.equal(soloBuyer({buyer_family:'owner',team:"Just me; each client's owner answers my questions"}),true,'the team answer says they work alone');
for(const team of ['Just me and two part-time assistants','An office manager and two staff','',undefined])assert.equal(soloBuyer({buyer_family:'owner',team}),false,'not alone: '+team);
assert.equal(soloBuyer(null),false);
{const solo=flat(render(data,{answers:{...ready,buyer_family:'solo'}}).pages),team=flat(render(data,{answers:{...ready,buyer_family:'owner',team:'An office manager and two staff'}}).pages);
 // page 1's solo wording: blueprint-elevation-test.mjs (this fixture's money model is not plan-priced)
assert.match(solo,/The skills you need, with an exercise for each/);
 assert.doesNotMatch(solo,/your (own )?team|TEAM ROLES|STAFF TIME FREED/i,'a one-person buyer never reads "your team"');
 assert.match(team,/The skills your team needs/);}

// ---- 4. Nothing is called "Approved" that the buyer never approved ----
assert.doesNotMatch(otext+' '+actual(owner.b),/\bApproved\b/,'no "Approved" heading, contents line or label');

// ---- 5. Evidence IDs read as the appendix's source numbers, in every section ----
{const all=otext+' '+actual(owner.b);const src=opg.slice(pageOf(opg,'Appendix: Sources we checked')-1).flat();
 const n=name=>{const t=src.find(x=>new RegExp('^\\d+\\. '+name+'$').test(x));assert.ok(t,'appendix lists '+name);return t.split('.')[0];};
 const forms=n('Example Forms tool'),sheets=n('Example Sheets add-on');
 assert.ok(!/\bE\d+\b/.test(all),'an evidence ID is printed: '+(all.match(/.{0,40}\bE\d+\b.{0,40}/)||[''])[0]);
 assert.ok(all.includes(`(seat listed in source ${forms})`),'a parenthetical ID becomes its source number');
 assert.ok(all.includes(`Source ${sheets} lists no price lines, and the add-on price in source ${forms} still needs confirming; the page was not used.`),'subject and "in" IDs become source numbers; an unlisted one is dropped');
 assert.ok(all.includes('or a manual checklist'),'an unlisted ID drops with its parenthetical');}
// The one function part C reuses for the handoff, on its own.
assert.equal(buyerSourceCitations('Seat (listed in E2) and E9.',report),'Seat (listed in source 1) and a vendor page.');
assert.equal(buyerSourceCitations('No code here.',report),'No code here.');
assert.equal(buyerSourceCitations('$40 setup (Example Forms tool, source E2); sources E1 and E2 agree.',report),'$40 setup (Example Forms tool, source 1); sources 1 and 2 agree.','cost fields already say source E1');
assert.equal(buyerSourceCitations('Prices in E1, E2 and E8 vary.',report),'Prices in sources 1 and 2 vary.');

// ---- 6. A label never breaks mid-word; a page never holds only a short tail ----
{const longLabel=render({...data,proposal:'Customer dependencies: the owner approves each step.\nResponsibilitiesandcommitments: one very long word as a label.'});
 const t=longLabel.pages.flat();
 assert.ok(t.includes('CUSTOMER DEPENDENCIES')||t.includes('DEPENDENCIES'),'"DEPENDENCIES" prints whole');
 assert.ok(!t.some(x=>/DEPENDENCIE$/.test(x)),'"CUSTOMER DEPENDENCIE S" is back');
 assert.ok(t.includes('RESPONSIBILITIESANDCOMMITMENTS'),'a word wider than the label column shrinks, never splits');}
// A section opens on the page in hand when there is room, so the page before a new section is never left more than
// half empty (the buyer's page 9). Lowest body text per page from the content stream (Td y; body runs 78-712 pt).
{const low=b=>[...Buffer.from(b).toString('latin1').matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(m=>Math.min(...[...m[1].matchAll(/ ([\d.]+) ([\d.]+) Td /g)].map(t=>Number(t[2])).filter(y=>y>60&&y<740)));
 for(const [name,b] of [['owner',owner.b],['solo',render(data,{answers:{...ready,buyer_family:'solo'}}).b]]){const pg=pdfPages(b),y=low(b);let checked=0;
  pg.forEach((p,i)=>{if(i<3||i===pg.length-1)return;const first=pg[i+1][0];if(!/^\d{2}$/.test(first||''))return;checked++;
   assert.ok(y[i]<395,`${name}: page ${i+1} ends ${Math.round(y[i]-78)} pt above the margin before section ${first} opens on the next page`);});
  assert.ok(checked>=2,name+': section openings checked');}}
// Executive summary notes of growing length push its confirm note across the page: the first step follows that tail on
// the same page, so no page holds only the box (the buyer's page 4).
{let moved=0;for(let k=0;k<=40;k+=2){const d=structureFixture(ready);d.sections['Executive summary'][0].unknowns_or_assumptions='Assumes the owner confirms the figures in the first week. '.repeat(k+1).trim();
 const r=attachFinancialModel(renderStructure(d),ready,{draft:true});const pg=render({...data,report:r,report_sha256:await hash(r),proposal:''}).pages;
 const step=pageOf(pg,'Your first step this week'),exec=pageOf(pg,'Executive summary');if(step>exec+1)assert.fail(`${k}: a page between the summary and the first step`);
 if(pg[step-1].indexOf('START HERE')>0)moved++;
 pg.forEach((p,i)=>{if(i)assert.ok(p.slice(0,p.findLastIndex(t=>t.startsWith('SPRY AI BLUEPRINT'))).length>=6,`${k}: page ${i+1} holds only a few lines`);});}
 assert.ok(moved>=1,'the sweep produced a summary tail that the first step follows');}
console.log('BLUEPRINT_BUYER_VOICE_PASS handoff one page, short proposal with checked page refs, credit worded once, solo "you", never Approved, source numbers not E-codes, whole-word labels, no tail-only page');
