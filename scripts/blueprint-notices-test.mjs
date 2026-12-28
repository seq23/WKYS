import assert from 'node:assert/strict';
// Design v7 R4 and F1: every Blueprint ends with the 11 numbered notices, word for word from server/line-sets.mjs, filled
// by code, and prints the access-codes line (never relax, every buyer). Read on the text of
// both volumes (the HTML each PDF is printed from), as a buyer sees it.
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {notices,noticeFindings,printedNoticeFindings,NOTICE_IDS,BACKUP_DAYS,neverRelaxLines,localCodeTrade} from '../server/blueprint-notices.mjs';
import {line,SET_USE,HEALTH_OFFICE_USE} from '../server/line-sets.mjs';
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

// Notice 7's health sentence (legal call, the owner's yes 27 Dec 2026). The words are a safety text, pinned verbatim.
{const {HEALTH_WORDS,PUBLISHED_HEALTH_WORDS,healthWordsFor}=await import('../server/blueprint-notices.mjs');
 const {legacyProjection}=await import('../assets/intake-v2.js');
 const {legalLines,printedLegalLines,renderRecords}=await import('../server/render-records.mjs');
 const {WORDS_TITLE}=await import('../server/blueprint-html.mjs');
 const {GROWTH}=await import('../server/growth-parts.mjs');
 const {readFileSync}=await import('node:fs');
 const APPROVED="If patients can message you, keep a line on every automated reply saying the inbox is not monitored around the clock and is not for emergencies, and to call 911 in a medical emergency (a veterinary practice names its nearest emergency animal hospital instead). Never put a person's health information, including a pasted patient message, into ChatGPT or any other AI tool unless a signed business associate agreement (BAA) with that vendor covers the exact product and plan you use and your practice has approved that use. Taking the name out is not enough.";
 const OLD='Health practices get a fixed line saying the inbox is not monitored for emergencies; keep it on every automated reply.';
 assert.equal(HEALTH_WORDS,APPROVED);assert.equal(PUBLISHED_HEALTH_WORDS,OLD);
 assert.ok(line('notice_7').includes(' '+APPROVED+' Every automated reply opens with'),'the approved words sit where the old sentence sat');
 assert.ok(!line('notice_7').includes(OLD));

 // Who sees it, from the structured intake answers only.
 const who=(v,want,why,edition=3)=>assert.equal(healthWordsFor({v2:v},edition),want,why);
 who({c1:'owner',c1b:'other',c7b:['hipaa']},'new','a dentist who ticked HIPAA');
 who({c1:'owner',c1b:'other',c7b:'not_sure'},'new','"other" without the tick');
 who({c1:'owner'},'new','no trade');
 who({c1:'owner',c1b:'a_trade_nobody_listed'},'new','a trade the intake does not know');
 who({c1:'owner',c1b:'health_practice'},'new','the health-practice trade');
 who({c1:'pe',c1b:'freight',p1_sector:'healthcare'},'new','private equity, healthcare company');
 who({c1:'pe',c1b:'freight',p1_sector:'logistics'},'none','private equity, another sector');
 who({c1:'owner',c1b:'home_services',c7b:'not_sure'},'none','a plumber');
 who({c1:'owner',c1b:'home_services',c7b:['hipaa']},'new','a plumber who ticked HIPAA');
 who({c1:'multi_venture',mv1:[{industry:'accounting'},{industry:'fitness'}]},'none','every venture known');
 who({c1:'multi_venture',mv1:[{industry:'accounting'},{industry:'other'}]},'new','one venture unknown');
 who({c1:'multi_venture',mv1:[]},'new','no venture listed');
 who({c1:'owner',c1b:'other'},'published','an edition 2 publication',2);
 who({c1:'owner',c1b:'home_services'},'published','a publication with no edition',1);

 // The six buyers, through the renderer and the publication check.
 const {data,pub}=await fixturePublication(),noGrowth={...data,growth_frames:undefined,sections:{...data.sections,[GROWTH]:[]}};
 const buyer=(name,over={})=>{const v2={...JSON.parse(readFileSync(new URL(`./fixtures/intake-v2/${name}-v2.json`,import.meta.url))).v2,...over};return {...legacyProjection(v2),v2};};
 const read=(a,edition)=>{const v=blueprintVolumes({...noGrowth,wording_edition:edition},{answers:a,preparedFor:'Fixture Holdings LLC'});
  return {v,b:shownText(v.blueprint.html),w:shownText(v.workbook.html),kept:shownText(v.workbook.html.split('id="workbook-words-to-keep"')[1]||'')};};
 const times=(t,s)=>t.split(s).length-1,flat=s=>s.replace(/\s+/g,' ');
 const BAA=line('health_privacy_baa'),REMIND=line('health_privacy_reminders');
 const CASES=[
  ['dentist, HIPAA ticked',buyer('buyer-owner',{c1b:'other',c7b:['hipaa']}),'new',true],
  ['"other", unticked',buyer('buyer-owner',{c1b:'other'}),'new',false],
  ['private equity, healthcare',buyer('buyer-pe',{p1_sector:'healthcare'}),'new',false],
  ['plumber, unticked',buyer('buyer-owner'),'none',false],
  ['plumber, HIPAA ticked',buyer('buyer-owner',{c7b:['hipaa']}),'new',true],
  ['individual',buyer('buyer-individual'),'household',false],
  ['individual, HIPAA ticked',buyer('buyer-individual',{c7b:['hipaa']}),'household',false],
 ];
 for(const [name,a,want,ticked] of CASES){
  const fresh=read(a,3),old=read(a,2),seven=fresh.v.notices[6].text;
  assert.equal(flat(seven).includes(APPROVED),want==='new',name+': the new sentence');
  assert.ok(!seven.includes(OLD),name+': the old sentence is gone from a new file');
  if(want==='household')assert.equal(seven,'7. Customer messages and emergencies. '+line('notice_7_household'),name+': household notice unchanged');
  for(const [vol,t] of [['Blueprint',fresh.b],['Workbook',fresh.w]]){
   assert.deepEqual(noticeFindings(t,fresh.v.notices),[],`${name}: ${vol} passes the publication check`);
   assert.equal(times(flat(t),APPROVED),want==='new'?1:0,`${name}: ${vol} prints it once or not at all`);}
  // The HIPAA tick reaches the Words to keep, and the digest expects what prints.
  for(const l of [BAA,REMIND])assert.equal(times(flat(fresh.kept),l),ticked?1:0,`${name}: "${l.slice(0,30)}" under ${WORDS_TITLE}`);
  const ll=legalLines(fresh.b+' '+fresh.w,a,null,3);
  assert.equal(ll.expected.includes('health_privacy'),ticked,name+': the digest expects health lines only when ticked');
  if(ticked)assert.equal(ll.fired.health_privacy,2,name+': both printed');
  assert.equal(ll.fired.notices,11,name+': the digest counts all 11');
  // A file published before keeps its words and still passes; the same words in a new file are refused.
  if(want!=='household'){
   assert.ok(flat(old.v.notices[6].text).includes(OLD),name+': a published file keeps the old sentence');
   assert.deepEqual(noticeFindings(old.b,old.v.notices),[],name+': published file passes the publication check');
   assert.ok(noticeFindings(old.b,fresh.v.notices).some(f=>f.id==='notice_7'),name+': a new file with the old words is refused');
  }
  for(const edition of [2,3]){
   const ex={...noGrowth,wording_edition:edition},report=pub.report;
   assert.equal(printedLegalLines({export_json:ex,intake:a,report}).fired.notices,11,`${name}: digest reprint, edition ${edition}`);
   assert.equal(renderRecords({answers:a,ex,report}).legal_lines.fired.notices,11,`${name}: record at sealing, edition ${edition}`);}
 }
 // Office rules never sit under the label that says where a reply is sent: a buyer could paste one to a patient.
 const boxes=v=>(v.workbook.html.split('id="workbook-words-to-keep"')[1]?.split('</section>')[0]||'').split('<div class="callout">').slice(1).map(shownText).map(t=>flat(t).trim());
 const EMERGENCY=flat(line('health_emergency_en'));
 for(const [name,a] of [['dentist, HIPAA ticked',CASES[0][1]],['health practice',buyer('buyer-owner',{c1b:'health_practice'})]]){
  const all=boxes(read(a,3).v),paste=all.filter(t=>t.startsWith(SET_USE.health_privacy)),office=all.filter(t=>t.startsWith(HEALTH_OFFICE_USE));
  assert.equal(office.length,1,name+': one block of office rules');
  for(const l of [BAA,REMIND]){assert.ok(office[0].includes(flat(l)),name+': the rule prints, word for word, for the office');
   assert.ok(!paste.some(t=>t.includes(flat(l))),name+': an office rule is not under the paste-into-replies label');}
  if(name==='health practice'){assert.equal(paste.length,1,name+': the replies keep their label');assert.ok(paste[0].includes(EMERGENCY),name+': the emergency reply is there');
   assert.ok(!office[0].includes(EMERGENCY),name+': and is not called an office rule');}
 }
 // A health buyer's file that lost the sentence is caught, and so are old words under the new check.
 const sent={customer:'Fixture Co',releaseDate:'27 December 2026',version:'1',contact:'x@example.com'};
 const page=o=>[...notices({...sent,...o}).map(n=>n.text),...neverRelaxLines().map(l=>l.text)].join(' ');
 const ids=(o,check)=>printedNoticeFindings(page(o),check).map(f=>f.id);
 assert.deepEqual(ids({healthWords:'none'},{}),['notice_7'],'a new health file with no sentence');
 assert.deepEqual(ids({healthWords:'published'},{}),['notice_7'],'a new health file with the old words');
 assert.deepEqual(ids({healthWords:'published'},{healthWords:'none'}),['notice_7'],'a new non-health file with the old words');
 assert.deepEqual(ids({healthWords:'published'},{healthWords:'published'}),[],'a published file');
 assert.deepEqual(ids({healthWords:'published'},{healthWords:'published',localCodeOnly:true}),[],'a published local-code trade file with the gas words');
 assert.deepEqual(ids({healthWords:'none',localCodeOnly:true},{healthWords:'none',localCodeOnly:true}),[],'a new non-health local-code file');
 assert.equal(notices({...sent,healthWords:'none'})[6].text,notices(sent)[6].text.replace(APPROVED+' ',''),'only that sentence drops');
 assert.equal(notices({...sent,healthWords:'published'})[6].text,notices(sent)[6].text.replace(APPROVED,OLD),'only that sentence differs');}
console.log('blueprint-notices-test: notice 7 health words ok');
