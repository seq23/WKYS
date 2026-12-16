// The v7 free run (scripts/free-run-v7.mjs) with a fake plan lane: no model call, no browser, no network. The fake lane
// answers each writer call from the shared fixture Blueprint (the one the paid-batch tests admit), so the real job path
// (trade pre-step, advancedDraft's admission, check and structure findings, publicationExport, the download route) runs.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,existsSync,statSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {freeRunBuyer,freeRun,intakeAnswers,tradeStep,priceListEvidence,summaryLine,RESEARCH_NOT_RUN} from './free-run-v7.mjs';
import {PlanLaneStop} from './replay/plan-lane.mjs';
import {BUYERS,PASS_VERDICT} from './replay/saved-drafts.mjs';
import {answersFixture,structureFixtureV3,NO_FAULTS,asEdits} from './assessment-structure-fixture.mjs';
import {sharedSections,PART_SECTIONS,FINISH_SECTIONS} from '../server/blueprint-writer.mjs';
import {UNPLANNED} from '../server/assessment-structure.mjs';
import {deliveryFiles} from '../server/assessment-exports.mjs';

const answers={...answersFixture,automation_scope:'business',buyer_family:'solo'},doc=structureFixtureV3(answers);
const pick=hs=>Object.fromEntries(hs.map(h=>[h,doc.sections[h]]));
const n=doc.sections['Workflow inventory'].length;
// A lane that writes the fixture Blueprint; review answers with the given verdict.
function fixtureLane({review=PASS_VERDICT,stopOn=null}={}){
 return async(messages,purpose)=>{
  if(purpose===stopOn)throw new PlanLaneStop('PLAN_LANE_LIMIT','weekly limit');
  const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
  if(purpose==='review')return typeof review==='function'?review():review;
  if(purpose==='shared')return JSON.stringify({version:5,sections:pick(sharedSections(n,UNPLANNED in doc.sections))});
  if(purpose==='part'){const ids=/for only ((?:W\d+(?:, )?)+) of the/.exec(sys)[1].split(', ');return JSON.stringify({version:5,sections:Object.fromEntries(PART_SECTIONS.map(h=>[h,doc.sections[h].filter(r=>ids.includes(r.workflow_id))]))});}
  if(purpose==='growth')return JSON.stringify({version:5,sections:pick(['Growth moves'])});
  if(purpose==='finish')return JSON.stringify({version:5,sections:pick(FINISH_SECTIONS)});
  if(purpose==='repair'){const req=JSON.parse(messages.filter(m=>m.role==='user').map(m=>m.content).join(''));return JSON.stringify({version:1,sections:pick(req.targets)});}
  if(purpose==='desk')return NO_FAULTS;
  if(purpose==='edit_repair')return asEdits(doc,{sections:{Architecture:doc.sections.Architecture.map(r=>({...r,data_flow:r.data_flow+' The owner reads it first.'}))}});
  if(purpose==='trade_normaliser')return JSON.stringify({trade_noun:'bookkeeping',closest_pack:'accounting',fits_pack:'yes',confidence:'high',unit_noun:'client file',safety_flag:false,regulated_flags:[],regulated_acts:[],other_act:'',patterns:[],counterparties:[],constraint:'role',capacity_role:'bookkeeping',physical_noun:'',operates:[],line_sets:[],data_sources:[],restricted_commerce:[],roles:['bookkeeper']});
  throw Error('fake lane: unexpected purpose '+purpose);
 };
}
// The render Worker's stand-in: a PDF-shaped body (the route checks the bytes), and every volume it was asked for.
const printed=[];
const render={fetch:async(url,init)=>{const b=JSON.parse(init.body);printed.push(b.bookmarks);assert.ok(b.html.startsWith('<!DOCTYPE html>'));return new Response(Buffer.concat([Buffer.from('%PDF-1.7\n'),Buffer.alloc(2000,32)]));}};
const root=mkdtempSync(join(tmpdir(),'wkys-free-run-test-'));
try{
 // F1 every buyer type has a TEST intake that saves through the real intake route, and its own evidence.
 for(const b of BUYERS){const a=intakeAnswers(b);assert.equal(a.intake_version,2,b);assert.ok(a.ack_record,b+' submitted');assert.ok((await priceListEvidence(a)).length>=1,b+' has price-list evidence');}
 assert.equal(BUYERS.length,11,'all 11 buyer types');
 // F2 the trade step: a normaliser per trade block, merged into the answers by the job's own pre-step; research is
 // recorded as not run, never silently absent.
 {const purposes=[];const lane=async(m,p)=>{purposes.push(p);return fixtureLane()(m,p);};
  const t=await tradeStep(lane,intakeAnswers('buyer-solo'));
  assert.deepEqual(purposes,['trade_normaliser']);assert.equal(t.answers.v2.trade.unit_noun,'client file','the normaliser reaches the writer\'s answers');
  assert.equal(t.research.ran,false);assert.equal(t.research.lanes.main.reason,RESEARCH_NOT_RUN);
  const none=await tradeStep(async()=>{throw Error('no call expected');},intakeAnswers('buyer-individual'));assert.deepEqual(none.blocks,[],'no trade block: no trade call');
  const bad=await tradeStep(async()=>'not json',intakeAnswers('buyer-solo'));assert.equal(bad.blocks[0].state,'failed','an unreadable normaliser is not kept');assert.equal(bad.answers.v2.trade,undefined);}
 // F3 a buyer end to end: pass, every file deliveryFiles gives that buyer, written private, with the call counts.
 {const dir=join(root,'pass');const {mkdirSync}=await import('node:fs');mkdirSync(dir);printed.length=0;
  const r=await freeRunBuyer({buyer:'buyer-solo',lane:fixtureLane(),render,dir,answers});
  assert.equal(r.status,'pass',JSON.stringify([r.code,r.message,r.findings]));
  assert.deepEqual(r.files.map(f=>f.format),deliveryFiles(answers).map(f=>f.format),'exactly the buyer\'s files');
  assert.equal(printed.length,2,'both volumes printed by the render binding');
  for(const f of r.files){assert.ok(existsSync(join(dir,f.name)),f.name);assert.equal(statSync(join(dir,f.name)).mode&0o777,0o600,f.name+' is private');}
  assert.ok(r.calls.shared===1&&r.calls.finish===1&&r.calls.part>=1&&r.calls.review>=1,'counted: '+JSON.stringify(r.calls));
  assert.match(summaryLine(r),/^buyer-solo PASS \d+ lane calls \| \d+ files/);}
 // F4 a check that never passes: held with its findings (rendered for the founder's read), never pass.
 {const fail=JSON.stringify({version:1,verdict:'fail',findings:[{section:'Cost assumptions',issue:'the seat price contradicts the cited band'}]});
  const r=await freeRunBuyer({buyer:'buyer-solo',lane:fixtureLane({review:fail}),render,answers});
  assert.equal(r.status,'held',JSON.stringify([r.code,r.message]));assert.ok(r.findings.some(f=>/^Cost assumptions/.test(f)),r.findings.join('|'));assert.ok(r.calls.edit_repair>=1,'repairs were tried first');}
 // F5 a draft the writer cannot repair: held for the founder as incomplete (her words 16 Dec 2026: held, never failed),
 // its refusal named; never pass, never a rendered or approvable kit.
 {const r=await freeRunBuyer({buyer:'buyer-solo',lane:async(m,p)=>p==='review'?PASS_VERDICT:'{"version":5,"sections":{}}',render,answers});
  assert.equal(r.status,'held_incomplete');assert.match(r.findings[0],/Held after three tries \(STRUCTURE_[A-Z0-9_]+\)[^]*incomplete/,'named: '+r.findings.join('|'));assert.equal(r.files.length,0,'nothing rendered');}
 // F6 a broken renderer: render_failed, never a pass with missing files.
 {const r=await freeRunBuyer({buyer:'buyer-solo',lane:fixtureLane(),render:{fetch:async()=>new Response('{}',{status:503})},answers});
  assert.equal(r.status,'render_failed');assert.equal(r.code,503);}
 // F7 the lane stops by name: lane_stop, the run exits 3 and the remaining buyers are not run (no paid route is tried).
 {const lines=[];const {code,results}=await freeRun({buyers:['buyer-solo','buyer-owner'],lane:fixtureLane({stopOn:'trade_normaliser'}),render,concurrency:1,log:x=>lines.push(x)});
  assert.equal(code,3);assert.equal(results[0].status,'lane_stop');assert.equal(results[0].code,'PLAN_LANE_LIMIT');assert.equal(results[1].status,'not_run');
  assert.ok(lines.some(l=>/NAMED STOP PLAN_LANE_LIMIT/.test(l)),lines.join('\n'));}
 // F8 Rule 0: no buyer produced is a named stop with exit 2, never a pass; zero buyers likewise.
 {const lines=[];assert.equal((await freeRun({buyers:[],lane:fixtureLane(),render,log:x=>lines.push(x)})).code,2);assert.ok(lines.some(l=>/FREE_RUN_NOTHING/.test(l)));
  assert.equal((await freeRun({buyers:['buyer-individual'],lane:async()=>'{}',render,log:()=>{}})).code,2,'every buyer refused or held incomplete is exit 2');}
 // F9 the run writes result.json per buyer and nothing reaches an outside route: the global fetch refuses outside a job.
 {const out=join(root,'run');const {code}=await freeRun({buyers:['buyer-individual'],lane:async()=>'{}',render,out,log:()=>{}});
  assert.equal(code,2);const r=JSON.parse(readFileSync(join(out,'buyer-individual','result.json'),'utf8'));assert.equal(r.status,'held_incomplete','an unparseable writer is held as incomplete, still nothing produced');assert.ok(readdirSync(join(out,'buyer-individual')).includes('result.json'));
  await assert.rejects(globalThis.fetch('https://api.anthropic.com/v1/messages',{method:'POST',body:'{}'}),/refused/,'no paid route outside a job');}
}finally{rmSync(root,{recursive:true,force:true});}
console.log('free-run-v7-test: ok');
