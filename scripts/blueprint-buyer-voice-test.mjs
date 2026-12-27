import assert from 'node:assert/strict';
// A fresh buyer read of a paid TEST Blueprint (solo bookkeeper, 47 pages, 6 Dec 2026) said "worth $1,500: no". Each of
// her findings is checked here on a real render: the AI handoff reprinted over eight pages, the proposal repeating the
// Blueprint, "your team" to a one-person business, "Approved" for things she never approved, evidence IDs (E3) in the
// text, a label split mid-word ("CUSTOMER DEPENDENCIE S"), and a page holding one small box.
// P6: the old PDF is retired; each finding is checked on both volumes (their HTML, as printed). The layout findings
// (a split label, a page holding one box) belonged to the old hand-laid PDF; Chromium lays out the volumes.
import {exportResponse} from '../server/assessment-exports.mjs';
import {soloBuyer,buyerSourceCitations} from '../server/buyer-voice.mjs';
import {fixturePublication,fixtureAnswers} from './render-fixture-data.mjs';
import {volumeText} from './volume-text.mjs';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {researchAppendix} from '../server/assessment-research.mjs';

const flat=t=>t.replace(/\s+/g,' ');
const proposal='Implementation proposal (optional)\nScope: install the approved workflows. Applies once.';
const {pub,answers}=await fixturePublication({mutate:d=>{const t=d.sections['Technology alternatives']?.[0];if(t){t.alternative='A paid add-on seat for the same drafting (seat listed in E2), or a manual checklist (see E7)';t.unknowns_or_assumptions='E1 lists no price lines, and the add-on price in E2 still needs confirming.';}return d;}});
const v=await volumeText({...pub,proposal},answers),both=flat(v.blueprint+' '+v.workbook);

// ---- 1. The handoff is its own download: neither volume reprints it ----
{const handoff=await (await exportResponse(pub,answers,'llm-handoff')).text();
 const own=handoff.split('\n').map(l=>l.trim()).filter(l=>l.length>=40);assert.ok(own.length>=20,'the handoff file has its own text to compare');
 // The cards' own words (a drafted email, an assumption) are in both by design; the handoff as a whole never is.
 const reprinted=own.filter(l=>both.includes(flat(l)));assert.ok(reprinted.length<own.length/4,`${reprinted.length} of ${own.length} handoff lines reprinted in a volume`);
 for(const w of ['READY-MADE SETUP FILES','APPROVAL CHECKPOINT','How to use this file','YOUR RULES','HOW YOUR AI WORKS'])assert.ok(!both.includes(w),'handoff text in a volume: '+w);}

// ---- 2. No implementation proposal or upsell inside the volumes (design v7: proposal lines deleted, R11) ----
assert.ok(!both.includes('Implementation proposal')&&!/Applies once/i.test(both),'the proposal never prints in a volume');

// ---- 3. "your team" follows the intake: a one-person business reads "you" ----
assert.equal(soloBuyer({buyer_family:'solo'}),true);assert.equal(soloBuyer({buyer_family:'individual'}),true);
assert.equal(soloBuyer({buyer_family:'owner',team:"Just me; each client's owner answers my questions"}),true,'the team answer says they work alone');
for(const team of ['Just me and two part-time assistants','An office manager and two staff','',undefined])assert.equal(soloBuyer({buyer_family:'owner',team}),false,'not alone: '+team);
assert.equal(soloBuyer(null),false);
{const solo=await volumeText(pub,{...fixtureAnswers,buyer_family:'solo'});
 assert.doesNotMatch(flat(solo.blueprint+' '+solo.workbook),/your (own )?team|TEAM ROLES|STAFF TIME FREED/i,'a one-person buyer never reads "your team"');}

// ---- 4. Nothing is called "Approved" that the buyer never approved ----
assert.doesNotMatch(both,/\bApproved\b/,'no "Approved" heading, contents line or label');

// ---- 5. Evidence IDs never print as E-codes; text around an unlisted ID survives ----
assert.ok(!/\bE\d+\b/.test(both),'an evidence ID is printed: '+(both.match(/.{0,40}\bE\d+\b.{0,40}/)||[''])[0]);
assert.ok(both.includes('or a manual checklist'),'an unlisted ID drops with its parenthetical');
// The one function the handoff and the volumes use, on its own, against a report with a sources appendix.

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
// The one function part C reuses for the handoff, on its own.
assert.equal(buyerSourceCitations('Seat (listed in E2) and E9.',report),'Seat (listed in source 1) and a vendor page.');
assert.equal(buyerSourceCitations('No code here.',report),'No code here.');
assert.equal(buyerSourceCitations('$40 setup (Example Forms tool, source E2); sources E1 and E2 agree.',report),'$40 setup (Example Forms tool, source 1); sources 1 and 2 agree.','cost fields already say source E1');
assert.equal(buyerSourceCitations('Prices in E1, E2 and E8 vary.',report),'Prices in sources 1 and 2 vary.');

console.log('BLUEPRINT_BUYER_VOICE_PASS volumes: handoff not reprinted, no proposal, solo "you", never Approved, no E-codes; source-number citations');

// A spreadsheet cell or range is never read as an evidence ID (ed3 kit: "select source 2:E1000", "$source 2").
{const {citeIds}=await import('../assets/blueprint-view.js');const m=new Map([['E2',2]]);
 assert.equal(citeIds('select E2:E1000, then =OR($D2="CHECK",$E2="CHECK") and =E2*3',m),'select E2:E1000, then =OR($D2="CHECK",$E2="CHECK") and =E2*3');
 assert.equal(citeIds('seat price (E2) and listed in E2',m),'seat price (source 2) and listed in source 2');
 // K5 (hostile read 15 Dec 2026): every formula keeps its cell references, whatever follows them; prose citations still read as sources.
 for(const f of ['=IF(ISBLANK(I2),MAX(0,TODAY()-E2),0)','=SUM(E2,E3)','=AND($C2<>"",E2-TODAY()<=7)','=MIN(E2)','check cell E2'])assert.equal(citeIds(f,m),f,'formula rewritten: '+f);
 // Where the words say to work in a column, it is a cell (solo read 9: "in E2 paste =IF(" printed as "in source 1 paste").
 for(const f of ['in E2 paste =IF(OR(A2="",B2=""),"",B2)','copy E2 down the column','then in E2, type =B2-A2','put =SUM(B2:B9) in E2','Click E2 and use =MIN(B2)'])assert.equal(citeIds(f,m),f,'cell rewritten: '+f);
 assert.equal(citeIds('E2 lists the seat at USD 7',m),'Source 2 lists the seat at USD 7','a bare code at a sentence start is still a source');
 assert.equal(citeIds('priced in E2.',m),'priced in source 2.');
 assert.equal(citeIds('put =SUM(B2:B9) in E2',new Map([['E2',2]])),'put =SUM(B2:B9) in E2');
 assert.equal(citeIds('the pricing page (E1, E2), checked. E2 prices Notion',new Map([['E1',1],['E2',2]])),'the pricing page (sources 1 and 2), checked. Source 2 prices Notion');}
