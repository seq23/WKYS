import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
// The money block's wording is versioned (buyer read 10 Dec 2026): new Blueprints never print a per-scenario "loses
// cash" or a -100% cash ROI when no avoidable cash was entered, and say once that the return is freed time, not cash,
// in every download (the stored block is what the volumes, JSON and handoff carry). A Blueprint published
// with wording 1 keeps verifying and exports its stored text unchanged. Meaning, not phrasing: each check reads the
// figures a line states and whether a loss or a cash ROI is claimed.
import {familyFixture} from './blueprint-elevation-fixture.mjs';
import {renderFinancialModel,attachFinancialModel,FINANCIAL_WORDING,FINANCIAL_WORDINGS,financialInputSnapshot,withPlanFromReport} from '../server/assessment-financial.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {researchAppendix} from '../server/assessment-research.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {exportResponse,publicationExport} from '../server/assessment-exports.mjs';
import {volumeText} from './volume-text.mjs';
import {AUDIT_LINE} from '../server/blueprint-html.mjs';

const BLOCK=/^(?:Costs and capacity|Financial scenarios)\n--- SPRY FINANCIAL MODEL v1 ---\n[\s\S]*?\n--- END SPRY FINANCIAL MODEL ---$/m;
const count=(s,re)=>(s.match(new RegExp(re.source,'g'+re.flags.replace('g','')))||[]).length;
const sha=t=>createHash('sha256').update(t).digest('hex');
// The block as a buyer reads it in the Blueprint volume: every line but its heading and audit lines, in order.
const printed=(text,block)=>{const flat=x=>x.replace(/\s+/g,' ');let at=0;for(const l of block.split('\n').slice(1).filter(l=>l.trim()&&!AUDIT_LINE.test(l.trim()))){const i=flat(text).indexOf(flat(l).trim(),at);if(i<0)return false;at=i;}return true;};
const NO_CASH={answers:{finance_avoidable_cash_month_usd:'0'}},SHORT={answers:{finance_avoidable_cash_month_usd:'50',finance_setup_usd:'6000',finance_recurring_usd:'600'}};
const LOSS=/loses cash/i,MINUS100=/-100(\.00)?%/,CASH_ROI=/cash ROI[^:\n]*:/i,STAFF_TIME=/freed time, not cash/i;
// A publication as the publish path stores it, its money block printed with the given wording.
async function publication(family,opts,wording){
 // Cost fields left unpriced, so the costs come from the intake figures and no vendor source is needed.
 const f=await familyFixture(family,{...opts,cost:'none',mutate:d=>{for(const r of d.sections['Cost assumptions']){r.setup_cost=r.recurring_cost='Unknown pending scope';}}}),evidence=[];
 const body=attachFinancialModel(renderStructure(f.doc),f.answers,{draft:true}),inputs=financialInputSnapshot(withPlanFromReport(f.answers,body));
 const report=body.replace(BLOCK,()=>renderFinancialModel(inputs,{wording}))+(evidence.length?researchAppendix(evidence,f.doc.sections):''),digest=sha(report);
 return {f,inputs,block:BLOCK.exec(report)[0],pub:{report,report_sha256:digest,published_at:'2026-12-06T02:30:00Z',proposal:'',export_json:{version:1,report_sha256:digest,sections:f.doc.sections,financial_model:calculateFinancialModel(inputs),financial_inputs:inputs,evidence}}};}
// Every text a buyer downloads that carries the money block: both volumes (as printed), the JSON and the handoff.
async function downloads(pub){const out={};
 for(const n of ['json','llm-handoff']){const r=await exportResponse(pub,{},n);assert.equal(r.status,200,n);out[n]=await r.text();}
 const v=await volumeText(pub,{});out.blueprint=v.blueprint;out.workbook=v.workbook;
 return out;}

assert.equal(FINANCIAL_WORDING,FINANCIAL_WORDINGS[0],'new Blueprints print the newest wording');
assert.throws(()=>renderFinancialModel({},{wording:FINANCIAL_WORDING+1}),/Unknown/,'an unknown wording is refused, never guessed');

// A new order (wording 4, frozen v7 design): no payback, ROI, fee-covered or scenario line in the block or in any
// download a buyer gets (both volumes, JSON, AI handoff), whatever cash was entered.
const PAYBACK=/payback|\bROI\b|pays? for itself|fee covered|months at steady state|cash_payback|roi_basis/i;
for(const opts of [NO_CASH,SHORT]){const n=await publication('owner',opts,FINANCIAL_WORDING);
 assert.match(n.block,/^Costs and capacity\n--- SPRY FINANCIAL MODEL v1 ---\nEach figure below is your own answer restated/,'a new order prints under the Costs and capacity heading');
 assert.doesNotMatch(n.block,/Financial scenarios/i,'a new order never prints the old heading');
 assert.doesNotMatch(n.block,PAYBACK,'the new block states no payback or ROI');
 const d=await downloads(n.pub);assert.ok(Object.keys(d).length>=4,'both volumes, JSON and handoff were read');
 for(const [name,text] of Object.entries(d))assert.doesNotMatch(text,PAYBACK,name+': no payback or ROI figure in a new download');}

// Legacy wording 3 (stored published blocks only). No avoidable cash entered: every case's cash ROI is -100%; wording 2
// and 3 print no cash ROI, payback or loss line, and say once that the return is freed time.
{const n=await publication('owner',NO_CASH,3);
 const sc=n.pub.export_json.financial_model.scenarios;
 assert.ok(sc.length===3&&sc.every(s=>s.annual_avoidable_cash_cents===0&&s.year_one_cash_roi_basis_points===-10000),'fixture: no cash, -100% cash ROI in every case');
 assert.ok(!LOSS.test(n.block)&&!MINUS100.test(n.block)&&!CASH_ROI.test(n.block)&&!/not reached/i.test(n.block),'the new block prints no loss, no -100% and no cash ROI line');
 assert.equal(count(n.block,STAFF_TIME),1,'the return is said once to be freed time, not cash');
 const value=(sc.find(s=>s.name==='base').annual_capacity_value_cents/100).toLocaleString('en-US',{minimumFractionDigits:2});
 assert.ok(n.block.includes('$'+value),'the time value it states is the model\'s base-case figure');
 const d=await downloads(n.pub);assert.ok(Object.keys(d).length>=4,'both volumes, JSON and handoff were read');
 for(const [name,text] of Object.entries(d))assert.ok(!LOSS.test(text)&&!MINUS100.test(text),name+': no "loses cash" or -100% in a new download');
 assert.ok(d.blueprint.includes(n.block.split('\n').find(l=>STAFF_TIME.test(l))),'the Blueprint volume carries the staff-time line');}

// Cash saved but less than the year-one cost in every case: the shortfall is said once, naming the cases.
{const n=await publication('owner',SHORT,3),sc=n.pub.export_json.financial_model.scenarios;
 assert.ok(sc.every(s=>s.annual_avoidable_cash_cents>0&&s.year_one_net_cash_cents<0),'fixture: cash saved, but short of the cost in every case');
 assert.ok(!LOSS.test(n.block)&&!/In plain words/.test(n.block),'no per-scenario loss line');
 const short=n.block.split('\n').filter(l=>/does not cover the year-one cost/.test(l)&&/conservative/.test(l)&&/base/.test(l)&&/optimistic/.test(l));
 assert.equal(short.length,1,'the shortfall is stated once, naming every case');
 assert.equal(count(n.block,CASH_ROI),3,'with cash saved, each case keeps its cash ROI (on the buyer\'s cash estimate)');
 assert.ok(/avoidable cash \(your estimate\)/i.test(n.block),'the avoidable cash is marked as the buyer\'s own estimate');
 for(const [name,text] of Object.entries(await downloads(n.pub)))assert.ok(!LOSS.test(text),name+': no "loses cash" in a new download');}

// A Blueprint published with wording 1 (before this change) keeps its exact stored text in every export.
for(const [opts,losses] of [[NO_CASH,3],[SHORT,3]]){
 const o=await publication('owner',opts,1);
 assert.equal(count(o.block,LOSS),losses,'fixture: the old wording printed "loses cash" per case');
 assert.notEqual(o.block,renderFinancialModel(o.inputs),'fixture: the old block differs from today\'s wording');
 const data=await publicationExport(o.pub,{});assert.equal(data.format,'structured','the old publication still verifies');
 assert.equal(data.report,o.pub.report,'its report is exported byte for byte');
 const d=await downloads(o.pub);assert.ok(printed(d.blueprint,o.block),'the Blueprint volume prints the stored old block line for line');
 assert.equal(JSON.parse(d.json).report,o.pub.report,'the JSON export carries the stored report unchanged');
 // A block in no known wording is refused, never exported as if verified.
 const forged=structuredClone(o.pub);forged.report=forged.report.replace('In plain words: this case loses cash in year one.','In plain words: this case makes cash in year one.');forged.report_sha256=forged.export_json.report_sha256=sha(forged.report);
 await assert.rejects(publicationExport(forged,{}),/integrity/,'an edited money block fails verification');}

// P2d heading rename: a Blueprint published under the old heading (wording 4, "Financial scenarios") still verifies and
// exports byte for byte, and the structured render rebuilds it under its own stored heading.
for(const opts of [NO_CASH,SHORT]){const o=await publication('owner',opts,4);
 assert.match(o.block,/^Financial scenarios\n/,'fixture: wording 4 printed the old heading');
 const data=await publicationExport(o.pub,{});assert.equal(data.format,'structured','an old-heading publication still verifies');
 assert.equal(data.report,o.pub.report,'its report is exported byte for byte');
 const d=await downloads(o.pub);assert.ok(printed(d.blueprint,o.block),'the Blueprint volume prints the old-heading block line for line');
 const swapped=structuredClone(o.pub);swapped.report=swapped.report.replace(/^Financial scenarios\n/m,'Costs and capacity\n');swapped.report_sha256=swapped.export_json.report_sha256=sha(swapped.report);
 await assert.rejects(publicationExport(swapped,{}),/integrity/,'an old block relabelled with the new heading is no known wording and fails verification');}

console.log('blueprint financial wording checks passed');
