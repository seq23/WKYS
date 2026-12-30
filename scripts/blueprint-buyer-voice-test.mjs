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
// The buyer's own Microsoft 365 licence tier, written bare, is not evidence ID E3; "page in E2" still is a citation.
assert.equal(buyerSourceCitations('Copilot Chat is included on E3; licensed under E5; the page in E2.',report),'Copilot Chat is included on E3; licensed under E5; the page in source 1.');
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
// A formula is never touched, whatever its commas and brackets look like (coordinator run, 27 Dec 2026: "=IF(E2, E2, "")"
// printed as "=IF(E2, source 5, "")"). Every formula of every tested sheet design, with E1 to E30 all real sources.
{const {citeIds}=await import('../assets/blueprint-view.js');const {designFor,DESIGN_USES}=await import('../server/sheet-designs.mjs');
 const all=new Map(Array.from({length:30},(_,i)=>['E'+(i+1),i+1]));
 const same=(t,why)=>assert.equal(citeIds(t,all),t,why);
 for(const f of ['=NETWORKDAYS.INTL(E2, E2, "0000011", Holidays!A:A)','=IF(E2, E2, "")','Fill down C2, E2, F2','J2 =IF(E2, "a) ; (b", E2) then fill down','K2: =IF(OR(E2="", E2 = ""), "", TEXT(E2, "yyyy")) | E2 =SUM(E2, E3)',"=SUM('My Tab'!E2, E3)",'Paste in E2: =IF(A2="", "", E2 & " , " & E3)'])same(f,f);
 assert.equal(citeIds('the price (E2, E5) was read; see E2, E5.',all),'the price (sources 2 and 5) was read; see sources 2 and 5.','real source lists still convert');
 for(const f of ['Type each log baseline into WeekAvg E1 and E2, then read F2.','Excel reads the blank E2 as 0, so F2 suggests 6.','shows 6 when E2 is blank and D2 is 6.',"=SUM(E2,E3)\nExpected output: Excel reads the blank E2 as 0."])same(f,f);
 assert.equal(citeIds('Prices were checked in Q3, E5.',all),'Prices were checked in Q3, source 5.','a quarter is not a cell');
 assert.equal(citeIds('Tab: C1 Rows after | D1 Minutes before | E1 Minutes after (E3)',all),'Tab: C1 Rows after | D1 Minutes before | E1 Minutes after (source 3)','a heading keeps its cell and numbers its source');
 assert.equal(citeIds('=IF(E2, E2, "") prices the seat (E3).',all),'=IF(E2, E2, "") prices the seat (source 3).','a source beside a formula still converts');
 const specs=[{use:'clock-log',target_hours:8,holidays:['2027-01-01'],stops_at:'sent'},{use:'follow-up',soon_days:7,stale_days:7},
  {use:'checklist',steps:['Bank reconciled','Card reconciled'],due_day:3,money_check:true,holidays:['2027-01-01']},{use:'reminder-log',offsets:[1,7,14],holidays:['2027-01-18']},
  {use:'periodic-report',period:'week',columns:['Site','Revenue','Loads'],measures:[{name:'Revenue',sum:'Revenue',target:5},{name:'Per load',sum:'Revenue',per:'Loads'},{name:'Rows',count:true}]},
  {use:'time-log',workflows:['Close','Chase'],before:['2027-01-04','2027-01-17'],after:['2027-02-01','2027-02-07']}];
 assert.deepEqual(specs.map(s=>s.use).sort(),[...DESIGN_USES].sort(),'every design use is walked');
 let formulas=0;
 for(const design of specs){const made=designFor({file:'Plan sheet',design});assert.ok(made,design.use+' builds');
  same(made.text,design.use+' printed text');
  for(const tab of made.tabs){for(const c of tab.columns||[])if(c.f){for(const r of [2,3,4,5]){const f=c.f(r),x=f.startsWith('=')?f:'='+f;same(x,design.use+' '+x);formulas++;}}
   for(const c of tab.cells||[])if(c.f){const x=c.f.startsWith('=')?c.f:'='+c.f;same(x,design.use+' '+x);same(c.ref+' '+x,c.ref);formulas++;}}}
 assert.ok(formulas>50,'the designs carry formulas: '+formulas);
 console.log('FORMULAS_NEVER_CITED_PASS '+formulas+' formulas');}

// Paid division read 29 Dec 2026: the buyer's own answer "Microsoft 365 / E3" printed as "Microsoft 365 / source 1" in the
// handoff and kit, and "comes with E3" became "comes with source 1". The buyer's words are never a citation.
{const {buyerSourceCitations:cite}=await import('../server/buyer-voice.mjs');
 const {citeIds}=await import('../assets/blueprint-view.js');
 const m=new Map([['E1',2],['E3',1]]),words={quotes:['Microsoft 365 / E3'],buyerIds:new Set(['E3'])};
 assert.equal(citeIds('Daily software: SAP; Microsoft 365 / E3; Power BI',m,words),'Daily software: SAP; Microsoft 365 / E3; Power BI','the buyer quote is kept whole');
 assert.equal(citeIds('Copilot Chat comes with E3; Corporate IT confirms E3 includes it',m,words),'Copilot Chat comes with E3; Corporate IT confirms E3 includes it','a bare E-number the buyer wrote is their licence');
 assert.equal(citeIds('Seat price (E3) and listed in E1',m,words),'Seat price (source 1) and listed in source 2','citation shapes still cite');
 assert.equal(citeIds('Copilot Chat comes with E3',m),'Copilot Chat comes with source 1','with no buyer words nothing changes');
 assert.equal(cite('Microsoft 365 / E3','Intake evidence (tools): Microsoft 365 / E3\n'),'Microsoft 365 / E3','the report supplies the buyer words');
 assert.equal(citeIds('Copilot Chat is on Microsoft 365 (E3) today (E1)',m),'Copilot Chat is on Microsoft 365 (E3) today (source 2)','a licence in brackets is a licence');
 for(const none of [null,undefined,''])assert.equal(cite('see E1',none),'see a vendor page','no report: no buyer words, no crash');
 console.log('buyer words never cite passes');}
