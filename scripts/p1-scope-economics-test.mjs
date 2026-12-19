import assert from 'node:assert/strict';
import {calculateFinancialModel,financialFields,inspectScopedFinancialInputs,scopedFinancialFields} from '../assets/assessment-financial.js';
import {financialInputSnapshot,renderFinancialModel,attachFinancialModel} from '../server/assessment-financial.mjs';
import {scopePolicy} from '../server/assessment-scope.mjs';
import {scopes} from '../assets/assessment-questions.js';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {publicationExport,exportResponse,withoutReturns} from '../server/assessment-exports.mjs';
import {hash} from '../server/commercial.mjs';
const business=Object.fromEntries(financialFields.map((f,i)=>[f.key,['100','40','50','2000','10000','500'][i]]));
const personal={personal_total_hours_week:'20',personal_eligible_hours_week:'10',personal_avoidable_cash_month_usd:'100',personal_setup_usd:'200',personal_recurring_usd:'20'};
const venture1=Object.fromEntries(Object.entries(business).map(([k,v])=>['venture1_'+k,v]));
const venture2=Object.fromEntries(Object.entries(business).map(([k,v])=>['venture2_'+k,k==='finance_eligible_hours_week'?'20':v]));
const cases={personal,combined:{...personal,...business},multi_venture:{...venture1,...venture2},business,department:business,division:business,initiative:business,portfolio_company:business};
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
assert.deepEqual(Object.keys(cases).sort(),Object.keys(scopes).sort());
for(const [scope,fields] of Object.entries(cases)){
 const a={...answersFixture,automation_scope:scope,...fields}; const m=calculateFinancialModel(a), c=m.scope_economics;
 assert.equal(c.scope,scope);assert.equal(c.status,'valid');assert.match(scopePolicy(a),/Scope-specific mandatory policy/);
 const saved=financialInputSnapshot(a);assert.equal(stable(calculateFinancialModel(saved)),stable(m));assert.equal(stable(financialInputSnapshot(saved)),stable(saved));assert.equal(renderFinancialModel(saved),renderFinancialModel(a));
 const doc=structureFixture(a),report=attachFinancialModel(renderStructure(doc),a,{draft:true}),digest=await hash(report);
 const pub={report,report_sha256:digest,published_at:'2026-12-01T00:00:00Z',export_json:{version:1,report_sha256:digest,sections:doc.sections,financial_model:m,financial_inputs:saved,evidence:[]}};
 assert.equal((await publicationExport(pub,{})).format,'structured');
 for(const format of ['json']){const r=await exportResponse(pub,{},format);assert.equal(r.status,200);const b=Buffer.from(await r.arrayBuffer());assert(b.length>100);if(format==='json')assert.equal(stable(JSON.parse(b).financial_model),stable(withoutReturns(m)),'the JSON carries the model without ROI or payback');}
 const altered=structuredClone(pub);altered.export_json.financial_model.scope_economics.scope='not-a-scope';await assert.rejects(publicationExport(altered,{}),/integrity/);
 if(c.personal){assert.equal(c.personal.time.scenarios[1].annual_recovered_hours_hundredths,26000);assert.equal(c.personal.cash.scenarios[1].monthly_net_cash_cents,3000);assert.equal(c.personal.cash.scenarios[1].year_one_net_cash_cents,16000);assert(!Object.hasOwn(c.personal.cash.scenarios[1],'annual_capacity_value_cents'));}
 if(scope==='personal'){assert.equal(m.scenarios.length,0);assert(!report.includes('Gross annual capacity value'));}
 if(c.ventures){assert.equal(m.scenarios.length,0);assert.equal(c.ventures[0].model.scenarios[1].annual_freed_hours_hundredths,104000);assert.equal(c.ventures[1].model.scenarios[1].annual_freed_hours_hundredths,52000);assert(!Object.hasOwn(c,'aggregate'));}
 console.log(scope+': canonical financial snapshot and private exports passed');
}
for(const bad of [{automation_scope:'personal',...business,...personal},{automation_scope:'personal',...personal,personal_eligible_hours_week:'21'},{automation_scope:'personal',personal_total_hours_week:'169'},{automation_scope:'multi_venture',...business,...venture1},{automation_scope:'department',personal_total_hours_week:'0'},{automation_scope:'multi_venture',...venture1,venture1_finance_setup_usd:'1e3'},{automation_scope:'combined',personal_total_hours_week:'3.001'}]){
 assert.equal(inspectScopedFinancialInputs(bad).status,'invalid');const m=calculateFinancialModel(bad);assert.equal(m.status,'invalid');assert.equal(m.scenarios.length,0);assert(!m.scope_economics.personal);assert(!m.scope_economics.ventures);const saved=financialInputSnapshot(bad);assert.equal(stable(calculateFinancialModel(saved)),stable(m));assert.equal(renderFinancialModel(saved),renderFinancialModel(bad));
}
const missing=calculateFinancialModel({automation_scope:'personal',personal_total_hours_week:'10'}).scope_economics.personal;assert.equal(missing.time.status,'incomplete');assert.equal(missing.cash.status,'incomplete');assert.equal(missing.time.scenarios.length,0);
const zero=calculateFinancialModel({automation_scope:'personal',...Object.fromEntries(scopedFinancialFields({automation_scope:'personal'}).map(f=>[f.key,'0']))}).scope_economics.personal;assert.equal(zero.time.status,'ready');assert.equal(zero.cash.scenarios[1].cash_payback_months_hundredths,null);
const legacy=calculateFinancialModel(business);assert(!Object.hasOwn(legacy,'scope_economics'));assert.equal(legacy.scenarios[1].year_one_net_cash_cents,-400000);
assert.equal(scopePolicy({}), '');
const bounded=calculateFinancialModel({automation_scope:'multi_venture',...business});assert.equal(bounded.status,'ready');assert(bounded.scope_economics.ventures.every(v=>v.model.status==='incomplete'));{const out=renderFinancialModel({automation_scope:'multi_venture',...business});assert.match(out,/You entered one set of figures for these ventures together, so the figures above are for them together, as you gave them/);
 // 6b free run 18 Dec 2026: the one-set block also said ventures are "never combined" and was held as pooling.
 assert.doesNotMatch(out,/never combined/,'a one-set block never claims the ventures are kept apart');}
console.log('P1.3: eight scopes; deterministic time/cash separation, independent venture math, missing/zero/invalid inputs, snapshot tamper rejection, legacy compatibility and exports passed');
// Read of the on-ddf341c batch (5 Dec 2026): the block said "Nothing was assumed" above its stated assumptions, printed
// internal model names, and warned about ventures and personal time for one plant or one finance team.
for(const [scope,fields] of Object.entries(cases)){
 const out=renderFinancialModel({...answersFixture,automation_scope:scope,...fields});
 assert(!/Nothing was assumed|spry-financial-v|spry-scope-economics-v/.test(out),scope+': no false "nothing assumed" line or internal model name');
 assert.equal(/ventures are never combined/.test(out),scope==='multi_venture',scope+': ventures note only for multiple ventures');
 assert.equal(/Personal time is kept apart from business capacity/.test(out),scope==='combined',scope+': personal-time note only for combined scope');
 if(scope!=='personal')assert.match(out,/\nEach figure below is your own answer restated/,scope+': the block says its figures are the buyer\'s own answers');
 if(scope!=='personal')assert.match(renderFinancialModel({...answersFixture,automation_scope:scope,...fields},{wording:3}),/Method: calculated from the estimates entered in your intake and the realization, weeks and timing assumptions stated below/,scope+': legacy wording names its stated assumptions');
 assert.doesNotMatch(out,/payback|\bROI\b/i,scope+': no payback or ROI in a new block');
}
console.log('Financial block wording (on-ddf341c read): PASS');
