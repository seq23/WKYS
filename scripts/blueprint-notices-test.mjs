import assert from 'node:assert/strict';
// Design v7 R4 and F1: every Blueprint ends with the 11 numbered notices, word for word from server/line-sets.mjs, filled
// by code, and prints the access-codes line (never relax, every buyer). Read on the real rendered PDF, as a buyer sees it.
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {pdfExport} from '../server/assessment-exports.mjs';
import {blueprintNotices} from '../server/assessment-pdf.mjs';
import {notices,noticeFindings,NOTICE_IDS,BACKUP_DAYS,neverRelaxLines} from '../server/blueprint-notices.mjs';
import {line} from '../server/line-sets.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {pdfPages} from './pdf-read.mjs';

const pdfText=bytes=>pdfPages(bytes).map(p=>p.join('\n')).join('\n');
const render=(answers,extra={},opts={})=>{const doc=structureFixture(answers);return pdfExport({report:renderStructure(doc),report_sha256:'a'.repeat(64),published_at:'2026-12-06T02:30:00Z',proposal:'',...extra},{preparedFor:'Fixture Holdings LLC',answers,...opts});};
const owner={...answersFixture,automation_scope:'department'};

// 1. A business Blueprint: all 11 notices, in order, once, filled, plus the access-codes line.
{const text=pdfText(render(owner,{blueprint_id:'BP-ABCD-EFGH-JKMN'}));
 const want=blueprintNotices({published_at:'2026-12-06T02:30:00Z',blueprint_id:'BP-ABCD-EFGH-JKMN'},'Fixture Holdings LLC',false);
 assert.deepEqual(noticeFindings(text,want),[],'the rendered Blueprint carries every notice and the access-codes line');
 assert.ok(text.includes('Fixture Holdings LLC under the Blueprint Agreement')&&text.includes('Blueprint ID BP-ABCD-EFGH-JKMN')&&text.includes(`within ${BACKUP_DAYS} days`),'placeholders filled from the order');
 assert.doesNotMatch(text,/\{(customer|release date|version|ID|CONTACT|N)\}/,'no placeholder left on the page');
 assert.ok(text.includes(line('access_codes_line').slice(0,40)),'access-codes line printed');}

// 1b. The structured Blueprint path (the one paid orders take: a parsed report with its costs block) carries them too.
{const ready={...owner,finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'2000',finance_setup_usd:'10000',finance_recurring_usd:'500'};
 const report=attachFinancialModel(renderStructure(structureFixture(ready)),ready,{draft:true});
 const pg=pdfPages(pdfExport({report,report_sha256:'a'.repeat(64),published_at:'2026-12-06T02:30:00Z',proposal:'',financial_model:calculateFinancialModel(ready)},{preparedFor:'Fixture Holdings LLC',answers:ready}));
 assert.ok(pg.some(p=>p.includes('Executive summary')),'structured path rendered');
 assert.deepEqual(noticeFindings(pg.map(p=>p.join('\n')).join('\n'),blueprintNotices({published_at:'2026-12-06T02:30:00Z'},'Fixture Holdings LLC',false)),[],'structured Blueprint carries every notice and the access-codes line');}

// 2. "A notice dropped -> red": each notice removed from the rendered text is named; one altered word is named too.
{const want=notices({customer:'Acme',releaseDate:'December 6, 2026',version:'1',contact:'hello@example.com'});
 const full=want.map(n=>n.text).join('\n')+'\n'+neverRelaxLines().map(l=>l.text).join('\n');
 assert.deepEqual(noticeFindings(full,want),[]);
 for(const n of want){const f=noticeFindings(full.replace(n.text,''),want);assert.deepEqual(f.map(x=>x.id),[n.id],'dropping '+n.id+' is caught');}
 assert.deepEqual(noticeFindings(full.replace('not a service','a service'),want).map(x=>x.id),['notice_1'],'an altered notice is caught');
 assert.deepEqual(noticeFindings(full.replace(line('access_codes_line'),''),want).map(x=>x.id),['access_codes_line'],'a missing access-codes line is caught');
 const swapped=[want[1],want[0],...want.slice(2)].map(n=>n.text).join('\n')+'\n'+line('access_codes_line');
 assert.ok(noticeFindings(swapped,want).some(x=>/out of order/.test(x.issue)),'order is checked');
 assert.ok(noticeFindings(full,want.slice(1)).length,'a list that is not the 11 notices is refused');}

// 3. Individuals get the household wording of notices 6 and 7 (PD100), still numbered, and the rest unchanged.
{const h=notices({customer:'you',releaseDate:'December 6, 2026',version:'1',contact:'x@example.com',household:true});
 assert.equal(h.length,11);assert.deepEqual(h.map(n=>n.id),NOTICE_IDS);
 assert.ok(h[5].text.startsWith('6. No third-party reliance. ')&&h[5].text.includes(line('notice_6_household').replace('{customer}','you')));
 assert.ok(h[6].text==='7. Customer messages and emergencies. '+line('notice_7_household'));
 const text=pdfText(render({...owner,automation_scope:'personal'}));
 assert.deepEqual(noticeFindings(text,blueprintNotices({published_at:'2026-12-06T02:30:00Z'},'Fixture Holdings LLC',true)),[],'a personal Blueprint carries the household notices');}

// 4. A missing order field is refused, never printed as a blank; an invalid Blueprint ID is never printed as an ID.
assert.throws(()=>notices({customer:'',releaseDate:'x',version:'1',contact:'c'}),/NOTICE_FIELD_MISSING customer/);
assert.throws(()=>notices({customer:'A',releaseDate:'x',version:'1'}),/NOTICE_FIELD_MISSING contact/);
assert.match(notices({customer:'A',releaseDate:'x',version:'1',contact:'c',blueprintId:'BP-<script>'})[10].text,/Blueprint ID none \(this order predates Blueprint IDs\)/);

// 5. A Blueprint with no security records still prints the access-codes line (its own never-relax page).
{const doc=structureFixture(owner);doc.sections['Security and permissions']=[];
 const text=pdfText(pdfExport({report:renderStructure(doc),report_sha256:'a'.repeat(64),published_at:'2026-12-06T02:30:00Z',proposal:''},{preparedFor:'Fixture Holdings LLC',answers:owner}));
 assert.ok(text.replace(/\s+/g,' ').includes(line('access_codes_line')),'access-codes line printed with no security section');}

console.log('Notices: the 11 notices print word for word, in order, filled by code, household 6/7 for individuals; a dropped or altered notice and a missing access-codes line are caught.');
