// Inside-company buyers and the question audit (20 Dec 2026, her words: "what should we be asking division heads? did we
// dig into this to make sure this is right and fixed deterministically" and "teams in side companies can make
// suggestions"). This test fails the build when:
//  1. an inside buyer sees an owner question for an area they did not say they run (or ever sees an owner-only one);
//  2. an inside buyer gets an owner money move, or an area's money move without running that area;
//  3. a question feeds nothing: no server code, projection or intake function reads it;
//  4. an "other" trade's question prompt says "small business", or an inside buyer gets the owner's fixed trade questions.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import * as I from '../assets/intake-v2.js';
import {moneyKeep} from '../server/money-keep.mjs';
import {fixedQuestionsFor} from '../server/trade-step.mjs';
import {tradeInputs,NORMALISER_SYSTEM} from '../server/trade-route.mjs';
import {sponsorContext} from '../server/growth-parts.mjs';
import {alignIntakeEvidence} from '../server/assessment-structure.mjs';
import {understandBusiness} from '../server/understand-business.mjs';
import {expertRole} from '../server/packs.mjs';
import {growthFrame,growthLibrary,growthPackId} from '../server/growth-parts.mjs';

const INSIDE=I.INSIDE_COMPANY_TYPES;
assert.deepEqual([...INSIDE].sort(),['ai_leader','champion','division','functional','technology']);
// One list: no file keeps its own copy of the inside types (a list of exactly these five ids, any order).
const same5=ids=>ids.length===5&&INSIDE.every(t=>ids.includes(t));
for(const dir of ['server','assets'])for(const f of readdirSync(dir).filter(f=>/\.(m?js)$/.test(f))){
 const src=readFileSync(`${dir}/${f}`,'utf8');
 for(const m of src.matchAll(/\[((?:\s*'[a-z_]+'\s*,?)+)\]/g)){const ids=[...m[1].matchAll(/'([a-z_]+)'/g)].map(x=>x[1]);
  if(same5(ids))assert.ok(dir==='assets'&&f==='intake-v2.js'&&src.indexOf(m[0])===src.indexOf('INSIDE_COMPANY_TYPES=Object.freeze(')+'INSIDE_COMPANY_TYPES=Object.freeze('.length,`${dir}/${f} keeps its own inside-company list`);}
}

// 1. Owner questions.
const shownIds=v=>I.visibleFields(I.typeOf(v)).filter(f=>I.shown(f,v)).map(f=>f.id);
const GATED=[...I.ALL_FIELDS.keys()].filter(id=>I.gateOf(id));
assert.ok(GATED.includes('site_has')&&GATED.includes('ads_run')&&GATED.includes('card_rate')&&GATED.includes('phone_cost')&&GATED.includes('insurance_renewal'));
for(const t of INSIDE){
 // The parents a child question waits on are answered, so only the gate can hide them.
 const base={c1:t,c1b:'manufacturing',site_has:'yes',ads_run:'yes_me',pay_methods:['card','check']};
 const none=shownIds({...base,inside_owns:['none']});
 for(const id of GATED)assert.ok(!none.includes(id),`${t} sees owner question ${id} without running that area`);
 const all=shownIds({...base,inside_owns:['site_ads','payments','phones']});
 for(const id of ['site_has','ads_run','pay_methods','card_rate','phone_setup','domain_cost'])assert.ok(all.includes(id),`${t} who runs the area sees ${id}`);
 for(const id of ['org_status','insurance_renewal'])assert.ok(!all.includes(id),`${t} never sees owner-only ${id}`);
 assert.ok(shownIds({c1:t}).includes('inside_owns'),`${t} is asked what they run`);
 assert.ok(shownIds({c1:t}).includes('spend'),`${t} is asked about budget`);
}
for(const t of ['owner','solo']){const ids=shownIds({c1:t,site_has:'yes',pay_methods:['card']});
 for(const id of ['site_has','ads_run','pay_methods','card_rate','phone_cost','org_status','insurance_renewal'])assert.ok(ids.includes(id),`${t} still sees ${id}`);
 assert.ok(!ids.includes('inside_owns'));}
// Budget asked once for a division: the old d5 is gone and a saved d5 loads into spend.
{const div=shownIds({c1:'division'});assert.ok(!div.includes('d5')&&div.includes('d9')&&div.includes('d10'));
 assert.equal(I.normalizeIntakeV2({c1:'division',d5:'need_corporate'}).spend,'with_approval');
 assert.equal(I.normalizeIntakeV2({c1:'division',d5:'yes',spend:'no_budget'}).spend,'no_budget');}
// AI and IT leads have no unit of work of their own.
for(const t of ['ai_leader','technology'])assert.ok(!shownIds({c1:t}).includes('unit_value'));
assert.ok(shownIds({c1:'division'}).includes('unit_value'));

// 2. Money moves.
const OWNER_KINDS=['deposits','own_accounts','ai_plan_yearly','separate','insurance'];
const ownerAnswers={c9:'google',billing:'per_job',money_mix:'contracts',pay_methods:['card','check'],card_volume:'40000',card_rate:'3',invoice_size:'10k_plus',days_to_paid:'60_plus',
 phone_setup:['landline'],domain_cost:'20',paid_mailboxes:'3',org_status:'nonprofit',insurance_renewal:'mar',spend:'with_approval'};
for(const t of INSIDE){
 const m=moneyKeep({answers:{...ownerAnswers,c1:t},pack:'manufacturing'});
 const kinds=m.rows.map(r=>r.kind),whats=m.rows.map(r=>r.what).join(' ');
 for(const k of [...OWNER_KINDS,'card_fees','ach','rate_review','slow_pay','paper','phones','email'])assert.ok(!kinds.includes(k),`${t} gets money move ${k} without running that area`);
 assert.ok(!/Small Business Development|Manufacturing Extension|Nonprofit programmes/.test(whats),`${t} gets an owner eligibility line`);
 assert.ok(kinds.includes('pass_on'),`${t} gets ideas to pass on`);
 assert.ok(m.rows.filter(r=>r.kind==='pass_on').every(r=>/^Idea to pass on to (Finance|IT):/.test(r.what)&&r.where==='pass on'));
 const run=moneyKeep({answers:{...ownerAnswers,c1:t,inside_owns:['payments','phones']},pack:'manufacturing'}).rows.map(r=>r.kind);
 for(const k of ['card_fees','rate_review','slow_pay','phones','email'])assert.ok(run.includes(k),`${t} who runs the area gets ${k}`);
 assert.ok(!run.includes('pass_on'),`${t} who runs both areas gets no pass-on rows`);
}
{const kinds=moneyKeep({answers:{...ownerAnswers,c1:'owner'},pack:'manufacturing'}).rows.map(r=>r.kind);
 for(const k of ['deposits','own_accounts','card_fees','slow_pay','phones','insurance'])assert.ok(kinds.includes(k),'owner keeps '+k);
 assert.ok(!kinds.includes('pass_on'));}

// 3. Every question feeds something.
const server=readdirSync('server').filter(f=>f.endsWith('.mjs')).map(f=>readFileSync('server/'+f,'utf8')).join('\n');
const intake=readFileSync('assets/intake-v2.js','utf8');
const projection=intake.slice(intake.indexOf('export function legacyProjection'));
const packIds=new Set([...Object.values(I.PACKS).flat(),...I.INDUSTRY_FIELDS].map(f=>f.id)); // every pack answer is in the projection
// Read by a named function in assets/intake-v2.js: c13 (hourlyCost), inside_limits (insideStack).
const READ_BY_FUNCTION=new Set(['c13','inside_limits']);
const feeds=id=>packIds.has(id)||READ_BY_FUNCTION.has(id)||new RegExp(`['".]${id}\\b`).test(server)||new RegExp(`['".]${id}\\b`).test(projection);
const orphans=[...I.ALL_FIELDS.keys()].filter(id=>!feeds(id));
assert.deepEqual(orphans,[],'questions that feed nothing: '+orphans.join(', '));
assert.match(intake,/v\.inside_limits/);assert.match(intake,/v\.c13\b/);

// 4. Trade step: real role, no "small business", owners keep the fixed questions.
assert.ok(!/small business/i.test(NORMALISER_SYSTEM()));
assert.ok(!/one small business/i.test(readFileSync('server/trade-route.mjs','utf8')));
{const inp=tradeInputs({c1:'division',c1b:'other',d1_units:'4_10'},{industry:'other',line:'film studio'});
 assert.equal(inp.inside_company,true);assert.equal(inp.role,'Division or regional head');assert.equal(inp.size.units,'4_10');assert.equal(inp.words,'film studio');
 assert.equal(tradeInputs({c1:'functional',f1_function:'Post-production'},{industry:'other'}).role_words,'Post-production');}
{const block={mode:'full',pack:null,industry:'other'};
 const owner=fixedQuestionsFor({c1:'owner'},block).map(q=>q.id),div=fixedQuestionsFor({c1:'division'},block).map(q=>q.id);
 for(const id of ['licences','payers','where','network_limits','volume'])assert.ok(owner.includes(id),'owner keeps fixed '+id);
 for(const id of ['licences','payers','where'])assert.ok(!div.includes(id),'division skips owner fixed '+id);
 assert.ok(div.includes('network_limits')&&div.includes('volume'),'division keeps the safety and volume questions');}

// 5. The sponsor memo knows a division's approvers and measures (d2 is a multi-pick; it read as blank before).
{const s=sponsorContext({v2:{c1:'division',d2:['cfo','cio'],d9:['margin','on_time']}});assert.equal(s.role,'Corporate CFO, CIO');assert.ok(!/\bon_time\b/.test(s.metric)&&s.metric.split(', ').length>=2,'the measures in the words picked, never ids');}

// 6. Money in model text carries commas (paid run 3e81cc9 printed "$25000").
{const p=I.legacyProjection({c1:'division',c5:['spending'],c5_spend_over:'25000',c14_exact:'12500'});
 assert.ok(!/\$25000|US\$12500/.test(JSON.stringify(p)),'money without commas');}

// A quote without the commas still finds the intake text that has them.
{const sec={x:[{fact_key:'budget',fact_quote:'Monthly: US$2000 (exact figure)'}]};alignIntakeEvidence(sec,{intake_version:2,budget:'Monthly: US$2,000 (exact figure).'});
 assert.equal(sec.x[0].fact_quote,'Monthly: US$2,000 (exact figure)');}

// AI-leader paid run c222a69 (20 Dec 2026), read as a regional health system's AI lead:
// "Not answered yet" never names a question this buyer was not asked; owners still see it.
assert.deepEqual(understandBusiness({c1:'ai_leader',c1b:'other',c1b_line:'Regional health system'}).missing,[]);
assert.deepEqual(understandBusiness({c1:'owner',c1b:'other',c1b_line:'Bakery'}).missing,['Your best customers','What you sell']);
// An unpacked trade's experts never say "small business"; inside a company, no "fractional".
for(const k of ['cash and AR','reporting and KPIs','team capacity and training','content and website']){
 assert.doesNotMatch(expertRole('other',k,{}).role,/small business|\bfor$/);
 assert.doesNotMatch(expertRole('other',k,{inside:true}).role,/fractional|small business/);}
// A retitled library move is measured by its own number.
{const a={c1:'ai_leader',c1b:'other'},row=growthLibrary(growthPackId(a))[0];
 const f=growthFrame({move_id:row.id,expert_kind:'reporting and KPIs',title:'Work each new denial while its appeal window is wide',one_number:'Denials that passed their deadline unworked, each month'},a);
 assert.equal(f.worth,'Measure it by denials that passed their deadline unworked, each month, against your starting count.');}

// A team that bills no customers gets no payment ideas; card ideas only when cards are named.
{const film=moneyKeep({answers:{c1:'division',c9:'microsoft'},pack:'other'}).rows.map(r=>r.what).join(' ');
 assert.doesNotMatch(film,/card processing|pay slowly/);assert.match(film,/Idea to pass on to IT/);
 const b2b=moneyKeep({answers:{c1:'division',money_mix:'contracts'},pack:'manufacturing'}).rows.map(r=>r.what).join(' ');
 assert.doesNotMatch(b2b,/card processing/);assert.match(b2b,/pay slowly/);}

console.log('INSIDE_BUYERS_PASS: one inside list; owner questions and money moves only for areas they run; ideas to pass on; every question feeds something; the trade step knows the role');
