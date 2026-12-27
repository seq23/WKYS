import assert from 'node:assert/strict';
// Design v7 R4 and F1: every Blueprint ends with the 11 numbered notices, word for word from server/line-sets.mjs, filled
// by code, and prints the access-codes line (never relax, every buyer). Read on the text of
// both volumes (the HTML each PDF is printed from), as a buyer sees it.
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {notices,noticeFindings,printedNoticeFindings,NOTICE_IDS,BACKUP_DAYS,neverRelaxLines,localCodeTrade} from '../server/blueprint-notices.mjs';
import {line} from '../server/line-sets.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {volumeText} from './volume-text.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {shownText} from '../server/render-records.mjs';

// The text of both volumes, Blueprint then Workbook, and the notices list the renderer filled for this order.
const render=async(answers,extra={},opts={})=>{const {pub}=await fixturePublication({answers});return volumeText(pub,answers,{preparedFor:'Fixture Holdings LLC',...opts},extra);};
const both=(v,want)=>{for(const vol of ['blueprint','workbook'])assert.deepEqual(noticeFindings(v[vol],want),[],vol+' carries every notice and the access-codes line');};
const owner={...answersFixture,automation_scope:'department'};

// 1. A business Blueprint: all 11 notices, in order, once, filled, plus the access-codes line.
{const v=await render(owner,{blueprint_id:'BP-ABCD-EFGH-JKMN'}),text=v.blueprint;
 both(v,v.volumes.notices);
 assert.ok(text.includes('Fixture Holdings LLC under the Blueprint Agreement')&&text.includes('Blueprint ID BP-ABCD-EFGH-JKMN')&&text.includes(`within ${BACKUP_DAYS} days`),'placeholders filled from the order');
 assert.doesNotMatch(text,/\{(customer|release date|version|ID|CONTACT|N)\}/,'no placeholder left on the page');
 assert.ok(text.includes(line('access_codes_line').slice(0,40)),'access-codes line printed');}

// 1b. The structured Blueprint path (the one paid orders take: a parsed report with its costs block) carries them too.
{const ready={...owner,finance_total_hours_week:100,finance_eligible_hours_week:40,finance_hourly_value_usd:50,finance_avoidable_cash_month_usd:2000,finance_setup_usd:10000,finance_recurring_usd:500};
 const v=await render(ready);
 assert.ok(v.blueprint.includes('Your AI Blueprint')&&v.workbook.includes('Your Workbook'),'structured path rendered both volumes');
 both(v,v.volumes.notices);}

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
 const v=await render({...owner,automation_scope:'personal'});
 assert.ok(v.volumes.notices[5].text.includes(line('notice_6_household').replace('{customer}','Fixture Holdings LLC')),'the renderer filled the household notice 6');
 both(v,v.volumes.notices);}

// 4. A missing order field is refused, never printed as a blank; an invalid Blueprint ID is never printed as an ID.
assert.throws(()=>notices({customer:'',releaseDate:'x',version:'1',contact:'c'}),/NOTICE_FIELD_MISSING customer/);
assert.throws(()=>notices({customer:'A',releaseDate:'x',version:'1'}),/NOTICE_FIELD_MISSING contact/);
// No stored ID (or a value that is not one): notice 11 says nothing about an ID, keeps every other word, and the
// publication check accepts the printed page.
{const none=notices({customer:'A',releaseDate:'x',version:'1',contact:'c',blueprintId:'BP-<script>'})[10].text;
 assert.match(none,/^11\. Version and contact\. This Blueprint was released on x as version 1\. The SHA-256 fingerprint/);
 assert.doesNotMatch(none,/Blueprint ID|not assigned|script/);
 for(const blueprintId of [null,'BP-2222-2222-2222']){const page=notices({customer:'A',releaseDate:'x',version:'1',contact:'c',blueprintId}).map(n=>n.text).join('\n')+'\n'+neverRelaxLines().map(l=>l.text).join('\n');
  assert.deepEqual(printedNoticeFindings(page),[],'a page '+(blueprintId?'with':'without')+' an ID passes the publication check');}}

// 5. A Blueprint with no security records still prints the access-codes line (its own never-relax page).
{const {data}=await render(owner),vols=blueprintVolumes({...data,sections:{...data.sections,'Security and permissions':[]}},{answers:owner,preparedFor:'Fixture Holdings LLC'}),text=shownText(vols.blueprint.html)+' '+shownText(vols.workbook.html);
 assert.ok(text.replace(/\s+/g,' ').includes(line('access_codes_line')),'access-codes line printed with no security section');}

console.log('Notices: the 11 notices print word for word, in order, filled by code, household 6/7 for individuals; a dropped or altered notice and a missing access-codes line are caught.');

// Notice 7 and the gas words (legal call, the owner's yes 27 Dec 2026). Only a trade the intake knows and does not mark
// safety-critical loses them; anything unknown keeps the full line, and so does every check that is not told otherwise.
{const FULL="check them against your gas utility's guidance and your local code",SHORT='check them against your local code';
 for(const c1b of ['accounting','freight','construction','fitness'])assert.equal(localCodeTrade({v2:{c1:'solo',c1b}}),true,c1b+': local code');
 for(const c1b of ['home_services','property_mgmt','other','a_trade_nobody_listed','',undefined])assert.equal(localCodeTrade({v2:{c1:'solo',c1b}}),false,c1b+': the full line');
 assert.equal(localCodeTrade({}),false,'no answers: the full line');
 assert.equal(localCodeTrade({v2:{c1:'owner',c1b:'accounting',trade:{normaliser:{safety_flag:true}}}}),false,'a safety flag keeps the full line');
 const mv=(...ids)=>({v2:{c1:'multi_venture',mv1:ids.map(industry=>({industry}))}});
 assert.equal(localCodeTrade(mv('accounting','insurance')),true,'every venture known and unmarked');
 for(const a of [mv('accounting','home_services'),mv('accounting','other'),mv('accounting',undefined),mv()])assert.equal(localCodeTrade(a),false,'one venture unknown or safety-critical keeps the full line');
 const sent={customer:'Fixture Co',releaseDate:'27 December 2026',version:'1',contact:'x@example.com'};
 const seven=o=>notices({...sent,...o}).find(n=>n.id==='notice_7').text,all=o=>[...notices({...sent,...o}).map(n=>n.text),...neverRelaxLines().map(l=>l.text)].join(' ');
 assert.ok(seven({}).includes(FULL));assert.ok(seven({localCodeOnly:true}).includes(SHORT)&&!seven({localCodeOnly:true}).includes('gas utility'));
 assert.equal(seven({localCodeOnly:true}),seven({}).replace(FULL,SHORT),'nothing else in the notice changes');
 assert.deepEqual(printedNoticeFindings(all({})),[]);assert.deepEqual(printedNoticeFindings(all({}),{localCodeOnly:true}),[],'a published file with the full line still passes');
 assert.deepEqual(printedNoticeFindings(all({localCodeOnly:true}),{localCodeOnly:true}),[]);
 assert.deepEqual(printedNoticeFindings(all({localCodeOnly:true})).map(f=>f.id),['notice_7'],'a safety-critical trade must print the full line');}
console.log('blueprint-notices-test: notice 7 by trade ok');
