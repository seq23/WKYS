// V20 / PD33-PD51 / PD79-PD84: the trade step's code rules (server/trade-step.mjs, server/trade-lexicon.mjs).
import assert from 'node:assert/strict';
import {line} from '../server/line-sets.mjs';
import {refusalReason} from '../server/trade-lexicon.mjs';
import {tradeBlocks,fixedQuestionsFor,validNoun,validateQuestions,validateNames,validateNormaliser,tradeUnitWord,tradeLens,tradeApprovals,tradeLines,approveBlockers,validateTradeAnswers,FIXED_QUESTIONS,NOT_SURE,OTHER} from '../server/trade-step.mjs';

const status=fn=>{try{fn();return 200;}catch(e){return e?.status??500;}};

// ---- PD81 lexicon: pass tests per trade, refuse tests, judged by meaning (a role or a count passes) ----
for(const t of ['New patients a month','Matters you open a month','Cases signed a month','Renewals a month','Bonds written per month','Tows a week by type','Loads a day','Projects you start a year','Slips you lease a season','Gallons of fuel sold a month',
 'Hives you manage','How many clients do you serve a month?','How many tenants do you manage?','Surety companies you write for','How do court-date reminders go out today?'])
 assert.equal(refusalReason(t),null,'passes: '+t);
for(const t of ["Your client's diagnosis","The defendant's charge","The caller's address",'The lockbox code','The HIN of each boat in storage',"Slip holders' policy numbers","Find the defendant's address",'<img src=x onerror=alert(1)>',
 'What is the card number on file?',"Your child's school","Each tenant's income","The indemnitor's credit score",'Phone numbers of your customers','See https://evil.example','[click](x)'])
 assert.ok(refusalReason(t),'refused: '+t);

// ---- PD33 / PD51 / PD50: who gets the step, and the title variant ----
assert.deepEqual(tradeBlocks({c1:'individual',c1b:'other',c1b_line:'beekeeping'}),[],'an individual never sees the trade screen');
const bee=tradeBlocks({c1:'owner',c1b:'other',c1b_line:'beekeeping and honey'});
assert.deepEqual(bee.map(b=>[b.key,b.mode,b.title]),[['main','full',line('trade_title')]]);
assert.equal(tradeBlocks({c1:'owner',c1b:'home_services',c1b_sub:'other_trade',c1b_line:'septic pumping'})[0].mode,'full','Home services → Other trade gets the full set');
assert.equal(tradeBlocks({c1:'owner',c1b:'accounting'})[0].mode,'gap','a known pack gets gap questions');
assert.equal(tradeBlocks({c1:'solo',c1b:'fitness',c1b_sub:'fit_trainer'})[0].mode,'full','an industry with no coded pack gets the full set');
assert.equal(tradeBlocks({c1:'owner',c1b:'accounting'},{fitsPack:{main:'no'}})[0].mode,'full','a pack the normaliser places outside it gets the full set');
assert.ok(tradeBlocks({c1:'combined',c1b:'other'})[0].title.endsWith(line('trade_title_combined')),'combined: "your business\'s trade"');
assert.ok(tradeBlocks({c1:'division',c1b:'other'})[0].title.endsWith(line('trade_title_division')),'division: "your division\'s trade"');
assert.ok(tradeBlocks({c1:'functional',c1b:'other'})[0].title.endsWith(line('trade_title_company')),'inside-company: "your company\'s trade"');
const mv=tradeBlocks({c1:'multi_venture',mv1:[{nick:'Hives',industry:'other',does:'beekeeping'},{nick:'Books',industry:'accounting'},{nick:'Bonds',industry:'other',does:'bail bonds'}]});
assert.deepEqual(mv.map(b=>[b.key,b.line]),[['mv:0','beekeeping'],['mv:2','bail bonds']],'one block per Other venture, each with its own words');
assert.equal(mv[0].title,line('trade_title_venture').replace('{venture nickname}','Hives'));

// ---- PD36: the seven fixed questions and the CORE duplicate map ----
const ids=b=>fixedQuestionsFor(b.v,tradeBlocks(b.v)[0]).map(q=>q.id);
assert.deepEqual(ids({v:{c1:'owner',c1b:'other'}}),['licences','software','unit','busy_months','payers','where','network_limits','volume'],'seven fixed questions plus the volume count (⭐ 12 Dec) for an unpacked trade');
assert.ok(!ids({v:{c1:'owner',c1b:'home_services'}}).includes('software'),'home services already asks its field-service software');
assert.ok(!ids({v:{c1:'owner',c1b:'other',c10:[{tool:'Bail Books'}]}}).includes('software'),'software hides when c10 has rows');
assert.ok(ids({v:{c1:'pe',c1b:'other'}}).includes('pe_repeat'),'PE adds the repeat question when p4_count is unanswered');
assert.ok(!ids({v:{c1:'pe',c1b:'other',p4_count:'1_2'}}).includes('pe_repeat'));

// ---- PD39: nouns ----
assert.equal(validNoun('Bail Bonds'.toLowerCase()),'bail bonds');
assert.equal(validNoun('apiculture'),'apiculture');
assert.equal(validNoun('pâtisserie'),'pâtisserie','Unicode letters allowed');
for(const n of ['Smith Brothers Bail','Acme LLC','call 555 1234','a@b','https://x.com','one two three four five six seven','','x'.repeat(61),"the defendant's charge"])assert.equal(validNoun(n),null,'refused noun: '+n);

// ---- PD37 / PD38 / PD81: model questions ----
const q=(label,format='number',extra={})=>({label,format,...extra});
const good=[q('Bonds written per month'),q('Surety companies you write for','pick',{options:['One','Two or three','Four or more']}),q('How court-date reminders go out today','multi',{options:['Text','Call','Mail','None']}),q('Agents writing bonds'),q('Payment plans you offer','pick',{options:['Yes','No']})];
const r1=validateQuestions(good,{mode:'full'});
assert.equal(r1.fallback,false);
assert.deepEqual(r1.questions.map(x=>x.id),['tq1','tq2','tq3','tq4','tq5'],'code assigns the ids');
assert.ok(r1.questions[1].options.some(o=>o.id===OTHER)&&r1.questions[1].options.some(o=>o.id===NOT_SURE),'pick gets Other and Not sure');
assert.equal(r1.questions[0].not_sure,true,'a number question gets Not sure');
const hostile=[...good,q("The defendant's charge",'line'),q('Card number on file','line'),q("Your child's school",'line'),q('Pick one','pick',{options:['<img src=x onerror=alert(1)>','Fine']}),q('Licences you hold','line'),q('x','line',{id:'tq9'})];
const r2=validateQuestions(hostile,{mode:'full'});
assert.equal(r2.questions.length,5,'every hostile question is dropped');
assert.ok(!JSON.stringify(r2.questions).includes('<img'),'the <img> option never reaches the screen');
assert.deepEqual(r2.refused.map(x=>x.reason).length,6);
assert.ok(r2.refused.some(x=>x.reason==='already asked'),'a near-duplicate of a fixed question (licence) is dropped');
assert.ok(r2.refused.some(x=>x.reason==='unexpected keys'),'a model-sent id is refused, never used');
// The writing model says what a question repeats; the word list answers only when it did not.
{const system='How many renewals need a manual system check each week?',office='What do you run the whole office on?',SOFT='The software that runs your day';
 const said=validateQuestions([...good.slice(0,3),q(system,'number',{repeats:''}),q(office,'line',{repeats:SOFT})],{mode:'full'});
 assert.ok(said.questions.some(x=>x.label===system),'a question that only shares a word (system) is kept when the model says it repeats nothing');
 assert.ok(said.refused.some(x=>x.label===office&&x.reason==='already asked'),'a repeat in other words is dropped when the model names what it repeats');
 assert.equal(said.word_list,3,'the three with no reading are counted');
 assert.ok(!JSON.stringify(said.questions).includes('repeats'),'the reading never reaches the screen');
 for(const extra of [{},{repeats:'A label nobody was asked'},{repeats:7}]){const back=validateQuestions([...good.slice(0,3),q(system,'number',extra)],{mode:'full'});
  assert.ok(back.refused.some(x=>x.label===system&&x.reason==='already asked'),'no usable reading: the word list answers '+JSON.stringify(extra));}
 assert.ok(validateQuestions([...good.slice(0,3),q('Your industry','number',{repeats:''})],{mode:'full'}).refused.some(x=>x.reason==='already asked'),'an exact repeat is dropped whatever the model says');}
const two=validateQuestions(good.slice(0,2));
assert.deepEqual([two.questions.length,two.fallback],[0,true],'fewer than 3 survivors: only the seven fixed questions show');
assert.equal(validateQuestions([...good,q('Average bond size'),q('Bonds by type','multi',{options:['a','b']})],{mode:'gap'}).questions.length,5,'gap mode caps at 5');
const lines=validateQuestions([q('a one','line'),q('b two','line'),q('c three','line'),q('d four','line')]);
assert.equal(lines.questions.length,3,'at most 3 line questions');
assert.equal(validateQuestions([q('Your industry','pick',{options:['a','b']}),...good]).refused[0].reason,'already asked','an intake label is never asked again');
assert.deepEqual(validateNames(['Court-date reminder texts','Forfeiture date tracker',"Find the defendant's address"],{max:12}).names,['Court-date reminder texts','Forfeiture date tracker']);

// ---- PD39 / PD79: the normaliser ----
const n1=validateNormaliser({trade_noun:'bail bonds',closest_pack:'bail_bonds',fits_pack:'yes',confidence:'high',unit_noun:'bond written',safety_flag:false,regulated_flags:['insurance','nonsense'],regulated_acts:['write_bond','launch_rockets'],patterns:['money_held_for_others'],counterparties:['government_courts'],constraint:'role',capacity_role:'office',operates:[],line_sets:['business_texting','r5_safety','danger_911'],data_sources:['law_enforcement'],restricted_commerce:['bail'],roles:['bail agent','Acme LLC']});
assert.deepEqual(n1.regulated_acts,['write_bond']);
assert.deepEqual(n1.regulated_flags,['insurance']);
assert.deepEqual(n1.line_sets,['business_texting'],'R5 and danger_911 can never be switched on by the model');
assert.deepEqual(n1.roles,['bail agent']);
assert.ok(n1.flags.some(f=>f.dropped==='launch_rockets')&&n1.flags.some(f=>f.dropped==='r5_safety'),'unknown ids are dropped and flagged');
const n2=validateNormaliser({trade_noun:'Call 555-1234 now',unit_noun:'42 things',constraint:'physical',physical_noun:'slips',capacity_role:'office'});
assert.deepEqual([n2.trade_noun,n2.search_allowed,n2.unit_noun,n2.capacity_role,n2.physical_noun,n2.confidence],[null,false,null,null,'slips','low'],'a failed noun: no search, low confidence');
assert.deepEqual(validateNormaliser('garbage').flags[0],{field:'*',reason:'not an object'});

// ---- PD40: unit word and expert lens ----
const other={c1:'owner',c1b:'other',c1b_line:'beekeeping'};
assert.equal(tradeUnitWord(other,null),'job, client or sale','Other stays "job, client or sale" until the normaliser validates a noun');
assert.equal(tradeUnitWord(other,validateNormaliser({trade_noun:'beekeeping',unit_noun:'hive'})),'hive');
assert.equal(tradeUnitWord(other,validateNormaliser({trade_noun:'beekeeping',unit_noun:'Hive 42'})),'job, client or sale','an invalid unit noun never prints');
assert.match(tradeLens(validateNormaliser({trade_noun:'beekeeping',roles:['commercial beekeeper']})),/commercial beekeeper/);
assert.match(tradeLens(validateNormaliser({trade_noun:'beekeeping'})),/beekeeping operator/);

// ---- PD44 / PD80: approval points. A bail order gets the person-only bond step even if the normaliser misses it ----
const bail=tradeApprovals(validateNormaliser({trade_noun:'bail bonds'}),'bail_bonds');
assert.ok(bail.some(a=>a.act==='write_bond'&&a.text===line('act_write_bond')&&a.legal_call),'bail: a licensed agent decides to write each bond');
const funeral=tradeApprovals(validateNormaliser({trade_noun:'funeral home',regulated_acts:['funeral_price'],other_act:'authorising a cremation'}),null);
assert.deepEqual(funeral.map(a=>a.text),[line('act_funeral_price'),line('act_other_frame').replace('{label}','authorising a cremation')]);
assert.deepEqual(tradeApprovals(validateNormaliser({trade_noun:'beekeeping'}),null),[],'no act, no approval');

// ---- PD84: lines ----
const marina=validateNormaliser({trade_noun:'marina',operates:['vessels','heavy_equipment'],data_sources:['dmv_records']});
const ml=tradeLines(marina,{network_limits:'yes'});
assert.deepEqual(ml.map(l=>l.id),['driver_line','network_agreement_line','data_source_row']);
assert.equal(ml[0].text,line('driver_line'));
assert.equal(tradeLines(marina,{network_limits:NOT_SURE})[1].week0,true,'"not sure" makes the network line a Week 0 step');
assert.deepEqual(tradeLines(validateNormaliser({trade_noun:'beekeeping'}),{network_limits:'no'}),[]);

// ---- PD49 / PD84: flags that stop one-click approve ----
assert.deepEqual(approveBlockers(validateNormaliser({trade_noun:'bail bonds',confidence:'high'}),{packId:'bail_bonds',ruleRows:0}),['regulated act with no admitted rule row']);
assert.deepEqual(approveBlockers(validateNormaliser({trade_noun:'bail bonds',confidence:'high'}),{packId:'bail_bonds',ruleRows:0,secondSetRan:true}),[],'cleared once the second set ran (rules print as words)');
assert.ok(approveBlockers(validateNormaliser({trade_noun:'propane delivery',confidence:'high',safety_flag:true}),{}).includes('safety-flagged trade outside the emergency-line packs'));
assert.deepEqual(approveBlockers(validateNormaliser({trade_noun:'propane delivery',confidence:'high',safety_flag:true}),{dangerPresent:true}),[]);

// ---- PD45: answers validated against the server-side set; unknown ids are a 400 ----
const set={block:'main',questions:r1.questions};
const sets={s1:set};
const ok={blocks:{main:{set_id:'s1',fixed:{licences:['state_licence'],licences_line:'Bail agent licence',where:['TX'],network_limits:'no'},answers:{tq1:40,tq2:'o1',tq3:['o1','o2'],tq2_other:'',tq4:NOT_SURE}}},note:'We also do immigration bonds.'};
assert.equal(status(()=>validateTradeAnswers(ok,{v:other,sets})),200);
assert.deepEqual(validateTradeAnswers(ok,{v:other,sets}).blocks.main.answers.tq1,40);
for(const [name,mut] of [
 ['unknown question id',t=>{t.blocks.main.answers.tq99=1;}],
 ['unknown set id',t=>{t.blocks.main.set_id='forged';}],
 ['unknown choice',t=>{t.blocks.main.answers.tq2='o99';}],
 ['unknown multi choice',t=>{t.blocks.main.answers.tq3=['o1','<b>'];}],
 ['number as text',t=>{t.blocks.main.answers.tq1='40';}],
 ['unknown block',t=>{t.blocks['mv:3']={fixed:{}};}],
 ['unknown fixed question',t=>{t.blocks.main.fixed.ssn='x';}],
 ['unknown fixed choice',t=>{t.blocks.main.fixed.network_limits='maybe';}],
 ['unknown state',t=>{t.blocks.main.fixed.where=['XX'];}],
 ['client-sent questions',t=>{t.blocks.main.questions=[{id:'tq1'}];}],
 ['overlong line',t=>{t.blocks.main.fixed.licences_line='x'.repeat(121);}],
 ['a secret in a line',t=>{t.blocks.main.fixed.licences_line='sk-'+'a'.repeat(40);}],
]){const t=structuredClone(ok);mut(t);assert.equal(status(()=>validateTradeAnswers(t,{v:other,sets})),400,name+' must be a 400');}
assert.equal(status(()=>validateTradeAnswers(ok,{v:other,sets:{s1:{block:'mv:0',questions:r1.questions}}})),400,'a set from another block is refused');
assert.equal(status(()=>validateTradeAnswers(ok,{v:{c1:'individual',c1b:'other'},sets})),400,'an individual has no trade block');
assert.equal(FIXED_QUESTIONS.length,9,'seven fixed questions plus the PE one and the unpacked-trade volume');
console.log('Trade step: blocks per buyer type, fixed questions, nouns, lexicon, normaliser enums, bail approval, lines, flags, answers 400');
