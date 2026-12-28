// The "Money and tools" intake screen (design v7 PD140, IF141 to IF151), the who_role pick and minute options (PD90,
// IF49, IF119) and the win rate (PD15, IF10): every caller is treated as lying, so the real save route refuses a bad
// value with 400; each field is shown only to the buyer types the design names; every field is optional.
import assert from 'node:assert/strict';
import * as I from '../assets/intake-v2.js';
import {buildV2Answers} from '../server/intake-v2-save.mjs';
import {CAPACITY,CARD_MINUTES} from '../server/blueprint-plan.mjs';
import {moneyKeep} from '../server/money-keep.mjs';

const status=fn=>{try{fn();return 200;}catch(e){return e.status||500;}};
const save=v2=>status(()=>buildV2Answers({answers:{intake_version:2,v2}}));
const owner={c1:'owner',c1b:'construction'};
const wf=o=>({c1:'owner',c1b:'home_services',wf:[{id:'w1',name:'Calls',...o}]});

// Good values are stored through the real save route.
const good={...owner,pay_methods:['card','ach'],invoice_size:'10k_plus',card_volume:'42000',card_rate:'2.9',days_to_paid:'60_plus',invoice_tool:'QuickBooks',
 phone_setup:['landline'],phone_cost:'140',domain_cost:'20',paid_mailboxes:'2',org_status:'for_profit',insurance_renewal:'March',hit_rate:'6',
 renewals:[{tool:'Procore',month:'June',auto:'yes',notice:'30'}],c10:[{tool:'Procore',plan:'Pro',usd:'375',seats:'8'}],c21:[{tool:'Hootsuite',usd:'99'}]};
assert.equal(save(good),200,'the full money screen saves');
const stored=buildV2Answers({answers:{intake_version:2,v2:good}}).v2;
assert.equal(stored.card_rate,'2.9');assert.deepEqual(stored.renewals[0],{tool:'Procore',month:'June',auto:'yes',notice:'30'});
assert.equal(save(wf({who_role:'csr',minutes:'half_day'})),200);assert.equal(save(wf({minutes:'full_day'})),200);
for(const f of ['card_volume','card_rate','days_to_paid','pay_methods','hit_rate','insurance_renewal'])assert.equal(save({...owner,[f]:I.NOT_SURE}),200,f+': Not sure is a fine answer');

// MUTATION TARGET: a money field with a bad value is refused by the server with 400, never stored.
const bad=[['card_rate','150'],['card_rate','2.9%'],['card_volume','lots'],['card_volume','-5'],['phone_cost','$140'],['domain_cost','1e9'],['paid_mailboxes','1000001'],
 ['days_to_paid','yesterday'],['invoice_size','2500'],['pay_methods',['card','bitcoin']],['pay_methods','card'],['phone_setup',['fax']],['org_status','charity'],
 ['insurance_renewal','Smarch'],['i_bills',['yacht']],['hit_rate','0'],['hit_rate','abc'],['hit_rate','5000'],
 ['renewals',[{tool:'X',month:'Smarch'}]],['renewals',[{tool:'X',notice:'soon'}]],['renewals',[{tool:'X',statement:'pdf'}]],['c10',[{tool:'X',seats:'many'}]],
 ['c21',[{tool:'X',usd:'free'}]],['statement_upload','data:application/pdf;base64,AA']];
for(const [f,x] of bad)assert.equal(save({...owner,[f]:x}),400,`${f}=${JSON.stringify(x)} is refused`);
for(const [k,x] of [['who_role','ceo'],['needed','maybe'],['minutes','three_days']])assert.equal(save(wf({[k]:x})),400,`wf ${k}=${x} is refused`);

// Every field on the screen is optional (the screen is skippable), with no upload control.
const allTypes=I.BUYER_TYPES.map(t=>t.id);
for(const t of allTypes){const miss=I.missingIntakeV2({c1:t}).map(([k])=>k);for(const f of I.MONEY)assert.ok(!miss.includes(f.id),`${f.id} optional for ${t}`);}
assert.ok(I.MONEY.every(f=>['rows','multi','pick','number','line'].includes(f.kind)),'numbers and picks only, never an upload');
assert.ok(I.MONEY.filter(f=>f.kind==='number').every(f=>/number only/i.test(f.why)||/count/i.test(f.why)),'money-number help on each number');

// Who sees what: business money fields never on a household; household bills for individuals and combined buyers.
const vis=(t,id)=>I.visibleFor(I.ALL_FIELDS.get(id),t);
const BUSINESS_MONEY=['pay_methods','invoice_size','card_volume','card_rate','days_to_paid','invoice_tool','phone_setup','phone_cost','domain_cost','paid_mailboxes','org_status','renewals','insurance_renewal'];
for(const id of BUSINESS_MONEY){assert.ok(!vis('individual',id),id+' never asked of a household');for(const t of allTypes.filter(t=>t!=='individual'))assert.ok(vis(t,id),`${id} asked of ${t}`);}
assert.ok(vis('individual','i_bills')&&vis('combined','i_bills')&&!vis('owner','i_bills'));
assert.match(I.fieldLabel(I.ALL_FIELDS.get('c21'),'individual'),/Subscriptions and bills/);
assert.ok(I.ALL_FIELDS.get('c21').cols.some(([c])=>c==='lane'),'combined buyers keep a lane per cut');
assert.ok(!I.shown(I.ALL_FIELDS.get('card_rate'),{...owner,pay_methods:['check']})&&I.shown(I.ALL_FIELDS.get('card_rate'),{...owner,pay_methods:['card']}),'card fees only once card is picked');
// The win rate is asked only of bid-driven packs; every visible type of those packs can answer it.
for(const i of I.BID_PACKS)assert.ok(I.shown(I.ALL_FIELDS.get('hit_rate'),{c1:'owner',c1b:i}),i+' asks the win rate');
for(const i of ['home_services','property_mgmt','freight'])assert.ok(!I.shown(I.ALL_FIELDS.get('hit_rate'),{c1:'owner',c1b:i}),i+' does not');
assert.ok(!vis('individual','hit_rate'));

// who_role: the pack's capacity roles are offered, and every role the capacity maths counts is one of the choices.
const roles=I.whoRoleOptions().map(x=>x.id);
for(const [pack,spec] of Object.entries(CAPACITY))for(const r of spec.roles)assert.ok(roles.includes(r),`${pack} capacity role ${r} is a who_role choice`);
assert.ok(I.whoRoleOptions({c1:'owner',c1b:'home_services'}).some(x=>x.id==='csr'));
assert.ok(!I.whoRoleOptions({c1:'owner',c1b:'home_services'}).some(x=>x.id==='estimator'),'only the buyer\'s own pack roles');
assert.ok(I.whoRoleOptions({c1:'functional'}).some(x=>x.id==='other'),'a functional lead can always pick other');
// The role in words is still asked when no role is picked or "other" is picked; a picked role replaces it.
const whoReq=w=>I.missingIntakeV2({c1:'owner',wf:[{id:'w1',name:'x',freq_n:'1',freq_per:'week',minutes:'5',tool:'t',starts:'email',ends:'message',people:'1',...w}]}).some(([k])=>k==='wf.w1.who');
assert.ok(whoReq({}),'no pick: the role in words is asked');assert.ok(whoReq({who_role:'other'}),'other: the role in words is asked');assert.ok(!whoReq({who_role:'csr'}),'a picked role replaces it');
assert.ok(!I.WF_FIELDS.find(f=>f.id==='who_role').types.includes('solo'),'a solo is always the owner');
// Half a day and a full day for every buyer.
assert.equal(CARD_MINUTES.half_day,240);assert.equal(CARD_MINUTES.full_day,480);

// The engine reads the screen's own answers (money-keep ids match the intake's choices).
const m=t=>moneyKeep({answers:{c1:'owner',...t},pack:'construction'}).rows.map(r=>r.kind);
assert.ok(m({days_to_paid:'60_plus'}).includes('slow_pay'));assert.ok(!m({days_to_paid:'8_30'}).includes('slow_pay'));
assert.ok(m({pay_methods:['card'],invoice_size:'10k_plus'}).includes('ach'));assert.ok(!m({pay_methods:['card'],invoice_size:'u500'}).includes('ach'));
assert.ok(m({insurance_renewal:'March'}).includes('insurance'));assert.ok(!m({insurance_renewal:I.NOT_SURE}).includes('insurance'),'Not sure is never a renewal month');
assert.ok(!m({renewals:[{tool:'Procore',month:I.NOT_SURE}]}).includes('renewal'));
const ids=f=>I.ALL_FIELDS.get(f).opts().map(x=>x.id);
for(const x of ['31_60','60_plus'])assert.ok(ids('days_to_paid').includes(x));
for(const x of ['2500_10k','10k_plus'])assert.ok(ids('invoice_size').includes(x));
assert.ok(ids('phone_setup').includes('landline'));for(const x of ['nonprofit','school'])assert.ok(ids('org_status').includes(x));

// P2d money rows (PD90): up to 4 {usd, kind, label} rows; each card picks one; the server refuses bad rows with 400.
{const rows=[{usd:'180',label:'Service calls'},{usd:'9000',kind:'sales',label:'Installs'}];
 const mv={c1:'multi_venture',unit_value:rows,wf:[{id:'w1',name:'Calls',unit_row:'2'}]};
 assert.equal(save(mv),200,'two rows and a card picking row 2 save');
 assert.equal(buildV2Answers({answers:{intake_version:2,v2:{c1:'owner',unit_value:'250'}}}).v2.unit_value[0].usd,'250','an old single number loads as one row');
 // MUTATION TARGET: bad rows and picks are refused.
 const badRows=[[...rows,rows[0],rows[0],rows[0]],[{usd:'lots'}],[{usd:'-5'}],[{usd:'100',kind:'profit'}],[{usd:'100',margin:'40'}],[{usd:'100',label:'x\u0007'}],[{usd:'100',label:'x'.repeat(61)}],'1e9','not a number'];
 for(const x of badRows)assert.equal(save({c1:'owner',unit_value:x}),400,`unit_value=${JSON.stringify(x).slice(0,60)} is refused`);
 for(const r of ['3','0','5','first'])assert.equal(save({...mv,wf:[{id:'w1',name:'Calls',unit_row:r}]}),400,`unit_row ${r} with 2 rows is refused`);
 assert.equal(save({...mv,unit_value:[{label:'Empty'},rows[1]],wf:[{id:'w1',name:'Calls',unit_row:'1'}]}),400,'a pick of a row with no figure is refused');
 const f=I.ALL_FIELDS.get('unit_value');
 assert.equal(f.maxRowsFor('owner'),4);assert.equal(f.maxRowsFor('solo'),4);assert.equal(f.maxRowsFor('multi_venture'),4);assert.equal(f.maxRowsFor('functional'),1,'other buyers give one figure');
 assert.ok(!I.visibleFor(f,'individual'),'an individual is never asked business money questions');
 const pick=I.WF_FIELDS.find(x=>x.id==='unit_row');
 assert.deepEqual([...pick.types].sort(),['multi_venture','owner','solo']);
 assert.ok(!I.wfFieldsFor('owner',{},{c1:'owner',unit_value:[rows[0]]}).includes(pick),'one row: no pick asked');
 assert.ok(I.wfFieldsFor('owner',{},{c1:'owner',unit_value:rows}).includes(pick),'two rows: each card picks');
 assert.deepEqual(I.unitRowOptions({unit_value:rows}).map(o=>o.label),['Service calls','Installs']);
 // Nightly check on #123: removing a row never moves a card's dollars to another line.
 {const list=[{usd:'180',label:'Calls'},{usd:'9000',label:'Installs'},{usd:'75',label:'Parts'}],cards=[{id:'w1',name:'A',unit_row:'1'},{id:'w2',name:'B',unit_row:'2'},{id:'w3',name:'C',unit_row:'3'}];
  const v={c1:'owner',unit_value:list,wf:cards},line=id=>I.cardUnitRow(v,v.wf.find(w=>w.id===id))?.label??null;
  assert.deepEqual(['w1','w2','w3'].map(line),['Calls','Installs','Parts'],'answers saved before ids read as before');
  I.removeUnitRow(list,0,cards);
  assert.equal(line('w2'),'Installs','its own line after an earlier row goes');assert.equal(line('w3'),'Parts');
  assert.equal(cards[0].unit_row,undefined,'the card of the removed line is asked again');assert.equal(line('w1'),null,'and earns nothing meanwhile');
  assert.equal(save(v),200,'the server keeps the ids');const kept=buildV2Answers({answers:{intake_version:2,v2:v}}).v2;assert.equal(I.cardUnitRow(kept,kept.wf[1]).label,'Installs','after a save');
  assert.deepEqual(I.unitRowOptions(kept).map(o=>[o.id,o.label]),[['2','Installs'],['3','Parts']]);
  list.push({usd:'40',label:'Tune-ups'});I.keepUnitRowIds(list);assert.equal(line('w1'),null,'a new row is nobody’s until picked');assert.equal(line('w3'),'Parts');
  assert.equal(new Set(list.map(r=>r.id)).size,3,'every row has its own id');
  for(const bad of [[{usd:'1',id:'2'},{usd:'2',id:'2'}],[{usd:'1',id:'9'}],[{usd:'1',id:2}]])assert.equal(save({c1:'owner',unit_value:bad}),400,'a repeated or unknown row id is refused');}}
// PD90 unit words: each industry counts its own unit of work in its own words.
{const w=(c1b,x={})=>I.unitWord({c1:'owner',c1b,...x});
 assert.equal(w('home_services'),'booked call');assert.equal(w('property_mgmt'),'door a month (your fee)');assert.equal(w('manufacturing'),'job');
 assert.equal(w('law_pi'),'signed case (your fee, after case costs)');assert.equal(w('construction'),'project');assert.equal(w('construction',{c1b_sub:'specialty'}),'job');
 assert.equal(w('accounting',{c1b_sub:'tax'}),'return');assert.equal(w('accounting',{c1b_sub:'cas'}),'client');assert.equal(w('accounting',{c1b_sub:'mixed'}),'return or client');
 assert.equal(w('insurance',{ins_lines:['commercial','benefits']}),'account');assert.equal(w('insurance',{ins_lines:['pc_personal']}),'policy');
 assert.match(I.fieldLabel(I.ALL_FIELDS.get('unit_value'),'owner',{c1:'owner',c1b:'home_services'}),/one more booked call .*average across service calls and installs, after parts and labour/);
 assert.equal(I.unitWord({c1:'multi_venture',mv1:[{industry:'property_mgmt'},{industry:'construction'}]}),'job, client or sale','two industries: no one pack\'s word');}
console.log('money-screen-test: ok');
