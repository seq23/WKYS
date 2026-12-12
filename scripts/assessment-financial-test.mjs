import {ESTIMATE_MINUTES,finishProse} from '../server/blueprint-prose.mjs';
import {structureFixture,structureFixtureV3,writerReply,answersFixture,fixtureApproved} from './assessment-structure-fixture.mjs';
import {renderStructure,REPORT_MAX} from '../server/assessment-structure.mjs';
import assert from 'node:assert/strict';
import {calculateFinancialModel,inspectFinancialInputs,financialFields} from '../assets/assessment-financial.js';
import {attachFinancialModel,renderFinancialModel,FINANCIAL_PLACEHOLDER} from '../server/assessment-financial.mjs';
import {advancedDraft,sections} from '../server/automation.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {onRequest} from '../functions/api/funnel/[[path]].js';
const [total,eligible,rate,avoidable,setup,recurring]=financialFields.map(f=>f.key);
const assumptions={[total]:'100',[eligible]:'40',[rate]:'50',[avoidable]:'2000',[setup]:'10000',[recurring]:'500'};
const m=calculateFinancialModel(assumptions);
assert.equal(m.status,'ready');assert.equal(m.scenarios.length,3);assert.deepEqual(m.scenarios.map(s=>s.realization_percent),[25,50,75]);
const [low,base,high]=m.scenarios;
assert.equal(base.annual_freed_hours_hundredths,104000);
assert.equal(base.annual_capacity_value_cents,5200000);
assert.equal(base.monthly_avoidable_cash_cents,100000);
assert.equal(base.monthly_net_cash_cents,50000);
assert.equal(base.year_one_total_cost_cents,1600000);
assert.equal(base.annual_avoidable_cash_cents,1200000);
assert.equal(base.year_one_net_cash_cents,-400000);
assert.equal(base.year_one_cash_roi_basis_points,-2500);
assert.equal(base.cash_payback_months_hundredths,2000);
assert.equal(low.cash_payback_months_hundredths,null);assert.equal(low.year_one_net_cash_cents,-1000000);
assert.equal(high.year_one_net_cash_cents,200000);assert.equal(high.year_one_cash_roi_basis_points,1250);assert.equal(high.cash_payback_months_hundredths,1000);
assert.equal(calculateFinancialModel({...assumptions,[rate]:'0'}).scenarios[1].year_one_cash_roi_basis_points,base.year_one_cash_roi_basis_points,'capacity must not be counted as cash');
assert.equal(calculateFinancialModel({economics:'I save $1 million per year'}).status,'incomplete');
assert.equal(calculateFinancialModel({...assumptions,[recurring]:''}).status,'incomplete');
assert.equal(calculateFinancialModel({...assumptions,[recurring]:'0'}).status,'ready');
for(const bad of ['-1','Infinity','NaN','1e3','1.001','$5','1,000','100000001','9'.repeat(25),null,42,{},[]])assert.equal(inspectFinancialInputs({...assumptions,[setup]:bad}).status,'invalid',JSON.stringify(bad));
assert.equal(inspectFinancialInputs({[total]:'1',[eligible]:'1.01'}).status,'invalid');
assert.equal(inspectFinancialInputs({[total]:'1'}).status,'incomplete');
const zeros=Object.fromEntries(financialFields.map(f=>[f.key,'0']));
const z=calculateFinancialModel(zeros);assert.equal(z.status,'ready');assert.equal(z.scenarios[1].year_one_cash_roi_basis_points,null);assert.equal(z.scenarios[1].cash_payback_months_hundredths,null);
const cents=calculateFinancialModel({...zeros,[total]:'0.01',[eligible]:'0.01',[rate]:'0.01',[avoidable]:'0.01',[recurring]:'0.01',[setup]:'0.01'});
assert.equal(cents.scenarios[1].monthly_avoidable_cash_cents,1);assert.equal(cents.scenarios[1].annual_avoidable_cash_cents,12);assert.equal(cents.scenarios[1].year_one_net_cash_cents,-1);
const max=Object.fromEntries(financialFields.map(f=>[f.key,String(f.max)]));assert.equal(calculateFinancialModel(max).status,'ready');assert.doesNotThrow(()=>JSON.stringify(calculateFinancialModel(max)));
const extreme=calculateFinancialModel({...max,[setup]:'0.01',[recurring]:'0'});assert(Number.isSafeInteger(extreme.scenarios[2].year_one_cash_roi_basis_points));
for(let i=0;i<100;i++){
  const a={...assumptions,[total]:String(i+1),[eligible]:String(i),[avoidable]:String(i*13.17),[rate]:'55.50'};
  a[avoidable]=(i*13.17).toFixed(2);
  const r=calculateFinancialModel(a);assert.equal(r.status,'ready');
  for(const s of r.scenarios){assert(s.annual_freed_hours_hundredths<=i*100*52);assert.equal(s.annual_avoidable_cash_cents,s.monthly_avoidable_cash_cents*12);assert.equal(s.year_one_net_cash_cents,s.annual_avoidable_cash_cents-s.year_one_total_cost_cents);}
  assert(r.scenarios[0].annual_freed_hours_hundredths<=r.scenarios[1].annual_freed_hours_hundredths);assert(r.scenarios[1].annual_freed_hours_hundredths<=r.scenarios[2].annual_freed_hours_hundredths);
}
// Representative independent business cases, calculated in integer cents.
const capacityOnly=calculateFinancialModel({[total]:'200',[eligible]:'80',[rate]:'75',[avoidable]:'0',[setup]:'1500',[recurring]:'200'}).scenarios[1];
assert.equal(capacityOnly.annual_freed_hours_hundredths,208000);
assert.equal(capacityOnly.annual_capacity_value_cents,15600000);
assert.equal(capacityOnly.year_one_net_cash_cents,-390000);
assert.equal(capacityOnly.year_one_cash_roi_basis_points,-10000);
assert.equal(capacityOnly.cash_payback_months_hundredths,null);
const profitable=calculateFinancialModel({[total]:'60',[eligible]:'20',[rate]:'40',[avoidable]:'3000',[setup]:'6000',[recurring]:'250'}).scenarios[1];
assert.equal(profitable.year_one_net_cash_cents,900000);
assert.equal(profitable.year_one_cash_roi_basis_points,10000);
assert.equal(profitable.cash_payback_months_hundredths,480);
const draft=sections.map(s=>s+'\n'+(s==='Financial scenarios'?FINANCIAL_PLACEHOLDER:'Sample qualitative recommendation.')).join('\n');
const full=attachFinancialModel(draft,assumptions,{draft:true});
assert.match(full,/\$52,000\.00 \(not cash\)/);assert.match(full,/-25\.00%/);assert.match(full,/20\.00 months/);assert(!full.includes(FINANCIAL_PLACEHOLDER));
assert.equal(attachFinancialModel(full,assumptions),full,'canonical section is idempotent');
assert.equal(attachFinancialModel(full.replace('$52,000.00','$99,999,999.00'),assumptions),full,'edited financial figures are replaced');
assert.match(attachFinancialModel('Manual report with no financial heading.',{}),/quantitative financial scenarios unavailable/);
assert.match(renderFinancialModel({economics:'We might save a million dollars.'}),/No missing value is treated as zero/);
assert(!renderFinancialModel({economics:'We might save a million dollars.'}).includes('million'));
assert.throws(()=>attachFinancialModel(draft.replace(FINANCIAL_PLACEHOLDER,'Claim $9 million savings'),assumptions,{draft:true}),/placeholder/);
assert.throws(()=>attachFinancialModel(draft.replace('Build specifications','Other'),assumptions,{draft:true}),/Build specifications/);
assert.throws(()=>attachFinancialModel(full+'\nFinancial scenarios\nMore',assumptions),/Multiple financial sections/);
assert.throws(()=>attachFinancialModel(full.replace('--- END SPRY FINANCIAL MODEL ---','missing'),assumptions),/Malformed/);
assert.throws(()=>attachFinancialModel('Financial scenarios\nUnknown',assumptions),/Unbounded/);
// The cap is the shared report limit (blueprint-limits.mjs): one short of it overflows once the model is added.
assert.throws(()=>attachFinancialModel('x'.repeat(REPORT_MAX-1),assumptions),/too long/);
const legacy='Executive summary\nPreserve me.\nFinancial scenarios\nFabricated ROI.\nBuild specifications\nPreserve this too.';
const migrated=attachFinancialModel(legacy,assumptions);assert(!migrated.includes('Fabricated ROI'));assert.match(migrated,/Preserve me/);assert.match(migrated,/Preserve this too/);
// Exercise the actual draft function and route boundary, not just math helpers.
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'fixture-service-key'};
const origin='https://wekeepyouspry.com',client='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222',contact='33333333-3333-4333-8333-333333333333';
const originalFetch=globalThis.fetch;
try{
  const structured=structureFixtureV3({...answersFixture,...assumptions});const writtenFull=attachFinancialModel(renderStructure(structured),assumptions,{draft:true});
  // Code labels hours built on estimated minutes (server/blueprint-prose.mjs finishProse); the fixture plan estimates them.
  // Code also writes each workflow's cost fields and Executive summary team_roles from the computed plan (finishProse).
  const coded=structuredClone(structured),ap=fixtureApproved(structured,{...answersFixture,...assumptions}),f=finishProse(coded.sections,ap);coded.sections['Cost assumptions']=f['Cost assumptions'];for(const h of ['First five weeks','Personalized prompt library'])coded.sections[h]=f[h];coded.sections['Executive summary'][0].team_roles=f['Executive summary'][0].team_roles;
  const generatedFull=attachFinancialModel(renderStructure(coded),assumptions,{draft:true}).replace(/^baseline: /m,'baseline: '+ESTIMATE_MINUTES+': ');assert.notEqual(generatedFull,writtenFull);
  // The live path (scripts/blueprint-job-harness.mjs): Claude Opus writes, Gemini Pro checks, on a durable job.
  const jenv=await jobEnv(env);
  let h=await blueprintJob(jenv,(messages,vendor)=>{
    // Every writer call (the plan call, the overview and each workflow call) never carries the raw financial inputs, and
    // every prose call carries the do-not-calculate rule (the plan call writes no prose: code computes from its data).
    const written=writerReply(structured,messages);
    if(written){assert.equal(vendor,'anthropic');if(!/^DECIDE THE PLAN/.test(messages[0].content))assert.match(messages[0].content,/Do not calculate/i);const input=JSON.parse(messages[1].content);assert(!Object.hasOwn(input.answers,setup));return written;}
    assert.equal(vendor,'gemini');const reviewInput=JSON.parse(messages[1].content);assert.equal(reviewInput.report,generatedFull);return '{"version":1,"verdict":"pass","findings":[]}';
  });
  const generated=await advancedDraft(jenv,{answers:{...answersFixture,...assumptions}},[],h.call,h.job);assert.equal(generated.report,generatedFull);
  assert.deepEqual(h.vendors,['anthropic','anthropic','anthropic','gemini']); // plan, overview, workflow part (decide first, 11 Dec 2026), review
  h=await blueprintJob(jenv,()=>draft.replace(FINANCIAL_PLACEHOLDER,'Unsupported returns'));
  await assert.rejects(advancedDraft(jenv,{answers:assumptions},[],h.call,h.job),/Invalid JSON|not a plan/);assert(h.vendors.length>0&&h.vendors.every(v=>v==='anthropic')); // a bad writer reply never reaches the checker
  let reviewVerdict='pass',founder=false,membership=true,record={client_id:client,answers:{},status:'intake',revision:0},published=null,patches=0;
  globalThis.fetch=async(url,opts)=>{
    const p=new URL(url).pathname,body=opts.body?JSON.parse(opts.body):null;
    if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});
    if(p.endsWith('/spry_founders'))return Response.json(founder?[{user_id:user}]:[]);
    if(p.endsWith('/spry_memberships'))return Response.json(membership?[{client_id:client,user_id:user}]:[]);
    if(p.endsWith('/spry_clients'))return Response.json([{id:client,service_tier:'assessment'}]);
    if(p.endsWith('/spry_assessments')){assert.equal(opts.method,'GET');return Response.json([record]);}
    if(p.endsWith('/spry_save_p0_intake')){assert.equal(body.p_revision,record.revision);assert.equal(body.p_user,user);assert.equal(body.p_client,client);patches++;record={...record,answers:body.p_answers,revision:record.revision+1,status:body.p_submit?'submitted':'intake'};return Response.json({revision:record.revision,status:record.status});}
    if(p.endsWith('/spry_contacts'))return Response.json([{id:contact,client_id:client}]);
    if(p.endsWith('/spry_assessment_research_snapshots'))return Response.json([]);
    if(p.endsWith('/spry_reserve_assessment_provider'))return Response.json('44444444-4444-4444-8444-444444444444');
    if(p.endsWith('/spry_record_assessment_usage'))return Response.json(true);
    if(p.endsWith('/spry_record_bound_publication_review'))return Response.json(body.p_id);
    if(p.endsWith('/spry_publish_assessment_v2')){published=body;return Response.json(null);}
    throw Error('Unexpected fixture call: '+p);
  };
  const run=(path,body)=>onRequest({request:new Request(origin+'/api/funnel/'+path,{method:'POST',headers:{Authorization:'Bearer mock.jwt.value',Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),env,params:{path:path.split('/')}});
  const intake=answers=>run('assessment',{client_id:client,revision:record.revision,answers,submit:false});
  assert.equal((await intake({[total]:'1',[eligible]:'2'})).status,400);assert.equal(patches,0);
  assert.equal((await intake({[setup]:0})).status,400);assert.equal(patches,0);
  assert.equal((await intake({finance_unapproved:'100'})).status,400);assert.equal(patches,0);
  membership=false;assert.equal((await intake(assumptions)).status,404);assert.equal(patches,0);membership=true;
  assert.equal((await intake({[total]:'100'})).status,200);assert.equal(record.answers[total],'100');
  assert.equal((await intake(assumptions)).status,200);assert.deepEqual(record.answers,assumptions);assert.equal(patches,2);
  record.status='review';record.ai_consent_at='2026-11-30T00:00:00Z'; record.answers={...answersFixture,...assumptions};
  const publish=(report,revision=record.revision)=>run('admin/publish',{id:contact,revision,report,proposal:'',approve_proposal:false});
  assert.equal((await publish(full)).status,403);assert.equal(published,null);founder=true;
  // P1.4A centralizes publication behind an owner-approved, exact-revision gate.
  // Legacy admin/publish must fail closed regardless of stale revisions or valid report bytes.
  assert.equal((await publish(full,record.revision-1)).status,409);assert.equal(published,null);
  assert.equal((await publish(full)).status,409);assert.equal(published,null);
  assert.equal((await publish(generatedFull)).status,409);assert.equal(published,null);
  reviewVerdict='fail';assert.equal((await publish(generatedFull)).status,409);assert.equal(published,null);reviewVerdict='pass';
}finally{globalThis.fetch=originalFetch;}
console.log('Assessment financial tests passed: exact scenario arithmetic, rounding, caps, missing/zero/invalid inputs, capacity vs cash, legacy intake, draft placeholder, immutable server recomputation, authenticated save and legacy publication lockout (mocked API).');

// Group 1: all scenarios must exclude capacity value from cash returns, even
// when hourly value changes by orders of magnitude.
for(const value of ['0','0.01','10000']){
 const sample=calculateFinancialModel({...assumptions,[rate]:value});
 for(let i=0;i<3;i++){
  assert.equal(sample.scenarios[i].year_one_cash_roi_basis_points,m.scenarios[i].year_one_cash_roi_basis_points);
  assert.equal(sample.scenarios[i].cash_payback_months_hundredths,m.scenarios[i].cash_payback_months_hundredths);
 }
}
// Paid TEST p9 on 0d713fa (10 Dec 2026, combined buyer): 5 + 4 business hours and the personal lane's 2-hour Sunday digest were
// summed to 11 and valued at $110 an hour ($31,460). The personal workflow's "2 personal" hours stay out of business hours,
// out of the eligible-hours check, and out of the money model, in structured sections and in the rendered report alike.
{const {planHoursFromSections,planHoursFromReport,withPlanHours}=await import('../server/assessment-financial.mjs');
 const {planHours}=await import('../server/assessment-structure.mjs');const {consistencyIssues}=await import('../server/blueprint-consistency.mjs');
 const rows=[['W1','5'],['W2','4'],['W3','2 personal']].map(([workflow_id,hours_week])=>({workflow_id,hours_week}));
 assert.equal(planHoursFromSections({'Prioritized opportunities':rows}),900n,'business hours only');
 assert.equal(planHoursFromReport('Prioritized opportunities\n'+rows.map(r=>'hours week: '+r.hours_week).join('\n')+'\nArchitecture'),900n,'the rendered report reads the same');
 assert.equal(planHours('2 personal'),2,'a personal-lane figure is still a valid hours figure');assert.ok(Number.isNaN(planHours('about 2 personal')));
 assert.equal(planHoursFromSections({'Prioritized opportunities':[rows[2]]}),null,'a plan of personal workflows only has no business hours');
 const m=calculateFinancialModel(withPlanHours({finance_total_hours_week:'40',finance_eligible_hours_week:'20',finance_hourly_value_usd:'110',finance_avoidable_cash_month_usd:'0',finance_setup_usd:'0',finance_recurring_usd:'0'},900n));
 assert.equal(m.modeled_hours_week_hundredths,900,'9 business hours modeled, not 11');
 const sections=structureFixture(answersFixture).sections;const first=sections['Prioritized opportunities'][0];sections['Prioritized opportunities']=[{...first,hours_week:'9'},{...first,hours_week:'2 personal'}];
 const over=x=>/adds up to/.test(JSON.stringify(x));assert.ok(!consistencyIssues(sections,{eligibleHours:9}).some(over),'personal hours are not business eligible hours');assert.ok(consistencyIssues(sections,{eligibleHours:8}).some(over),'the check still fires on business hours');}
console.log('P9 personal-lane hours stay out of business hours: ok');
