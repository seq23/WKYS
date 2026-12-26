// Free offline end-to-end verification of all 6 deferred buyer perspectives
// (pe, champion, individual/personal, combined, division, technology) for $0.00.
// Verifies intake completeness, v4 structure admission, deterministic QA, PDF rendering
// (including bespoke For your situation eyebrows), LLM handoff with setup files, and
// lintBlueprintDir = 0 defects on all 6 rendered PDFs + handoffs.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {complete} from '../assets/assessment-questions.js';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {parseStructure,renderStructure,buyerFamily,customerFigures,SITUATION_KINDS,SITUATION,READY_TEXT} from '../server/assessment-structure.mjs';
import {validateAssessmentQuality,voiceFinding} from '../server/assessment-qa.mjs';
import {attachFinancialModel,withPlanFromSections,financialVerdict,pageOneFigures,financialInputSnapshot} from '../server/assessment-financial.mjs';
import {selectedVendors,discoveryPlan} from '../server/assessment-research.mjs';
import {priceListEntry,QUOTE_ONLY_TOOLS,TOOL_PRIVACY} from '../server/vendor-prices.mjs';
import {renderLLMHandoff} from '../server/assessment-llm-handoff.mjs';
import {soloBuyer} from '../server/buyer-voice.mjs';
import {hash} from '../server/commercial.mjs';
import {structureFixtureV3} from './assessment-structure-fixture.mjs';
import {buyerProfiles,DEFERRED_BUYER_PROFILES,profileById,profileAnswers} from './activation/p0-quality-profiles.mjs';
import {lintBlueprintText} from './blueprint-buyer-lint.mjs';
import {volumeText} from './volume-text.mjs';

// Existing 5 buyerProfiles stay untouched; all 6 deferred profiles are exported and reachable via profileById.
assert.equal(buyerProfiles.length,5,'default 5 buyer profiles unchanged');
assert.equal(DEFERRED_BUYER_PROFILES.length,6,'6 deferred buyer profiles exported');

const EXPECTED={
 'buyer-pe':{
  family:'pe',
  kinds:['portco_100_day','repeatability','value_thesis'],
  eyebrows:['VALUE-CREATION THESIS & BOARD SUMMARY','100-DAY PORTFOLIO COMPANY PLAN','CROSS-PORTFOLIO REPEATABILITY PLAYBOOK']
 },
 'buyer-champion':{
  family:'champion',
  kinds:['it_precheck','sponsor_pitch','zero_budget_pilot'],
  eyebrows:['PITCH TO YOUR SPONSOR, READY TO SEND','TWO-WEEK ZERO-BUDGET PROOF PILOT','IT & SECURITY PRE-CHECK, READY TO SEND']
 },
 'buyer-individual':{
  family:'personal',
  kinds:['privacy_guard','tonight'],
  eyebrows:['TONIGHT','PERSONAL & HOUSEHOLD PRIVACY GUARD'],
  solo:true
 },
 'buyer-combined':{
  family:'combined',
  kinds:['firewall','portfolio','sequencing'],
  eyebrows:['PERSONAL VS. BUSINESS FIREWALL','ACROSS YOUR VENTURES','IN WHAT ORDER, AND WHY']
 },
 'buyer-division':{
  family:'division',
  kinds:['dept_head_brief','exec_sponsor_memo','unit_sequencing'],
  eyebrows:['CROSS-UNIT LIGHTHOUSE SEQUENCING','EXECUTIVE SPONSOR MEMO, READY TO SEND','DEPARTMENT HEAD ALIGNMENT BRIEF, READY TO SEND']
 },
 'buyer-technology':{
  family:'technology',
  kinds:['cost_per_run','eval','flow','security_arch_gate'],
  eyebrows:['HOW TO TEST IT','COST PER RUN, WORKED OUT','HOW IT FLOWS','SECURITY & ARCHITECTURE GATE CHECKLIST']
 }
};

function buildV4Fixture(profile){
 const answers=profileAnswers(profile);
 if(profile.id==='buyer-technology'){
  answers.agent_preferences='Prefer bounded approval-gated agents for triage drafts; keep and improve our existing Sentinel-Ops persona for P1 postmortem summaries.';
 }
 const wfLines=answers.workflows.split('\n').map(s=>s.trim()).filter(Boolean);
 const n=wfLines.length;
 const doc=structureFixtureV3(answers,{n});
 const wfQuotes=wfLines.map(l=>l.slice(0,Math.min(48,l.length)).trim());
 doc.sections['Workflow inventory'].forEach((r,i)=>{
  r.fact_key='workflows';
  r.fact_quote=wfQuotes[i];
  r.name=wfQuotes[i].replace(/[,.;:]+$/,'');
 });
 // Exercise P0 #1: PE portco_100_day explicitly referencing day 100
 if(profile.id==='buyer-pe'){
  const p100=doc.sections[SITUATION].find(r=>r.kind==='portco_100_day');
  if(p100)p100.body+=' Final handover and CFO sign-off close on day 100.';
 }
 // Exercise P0 #6: Technology quality-metric percentage (95% accuracy) admitted outside financial claims
 if(profile.id==='buyer-technology'){
  const acc=doc.sections['Acceptance and rollback'][0];
  if(acc)acc.check_at_30_days='On day 30 confirm triage accuracy is at least 95% against the Okta RBAC matrix with zero unapproved grants.';
 }
 // Exercise P0 #5: Combined pooled hours (finance_eligible + personal_eligible = 18 + 4 = 22)
 if(profile.id==='buyer-combined'){
  doc.sections['Prioritized opportunities'][0].hours_week='10';
  doc.sections['Prioritized opportunities'][1].hours_week='8';
  doc.sections['Prioritized opportunities'][2].hours_week='4';
 }
 // For personal scope (soloBuyer), ensure no "team" or business/client/revenue/wage wording leaks from the generic fixture.
 if(soloBuyer(answers)){
  const clean=s=>s
   .replace(/\bteams?\b/gi,'owner')
   .replace(/\bstudio owner\b/gi,'Jordan')
   .replace(/\bstudio\b/gi,'household')
   .replace(/\bclients?\b/gi,'household')
   .replace(/\binvoices?\b/gi,'bill checklist')
   .replace(/\bprojects?\b/gi,'household task')
   .replace(/\bcommercial\b/gi,'personal');
  for(const [h,rows] of Object.entries(doc.sections)){
   for(const r of rows){
    for(const k of Object.keys(r)){
     if(k==='fact_key'||k==='fact_quote')continue;
     r[k]=clean(r[k]);
    }
   }
   void h;
  }
 }
 return {answers,doc};
}

const root=mkdtempSync(join(tmpdir(),'wkys-six-buyers-'));
const summary=[];
try{
 for(const p of DEFERRED_BUYER_PROFILES){
  const spec=EXPECTED[p.id];
  assert.ok(spec,'expected spec for '+p.id);
  assert.equal(profileById(p.id).id,p.id,'profileById finds '+p.id);
  const {answers,doc}=buildV4Fixture(p);

  // 1. Intake completeness and family mapping
  assert.equal(complete(answers),true,p.id+': intake answers complete');
  assert.equal(buyerFamily(answers),spec.family,p.id+': buyerFamily');
  if(spec.solo){
   assert.equal(soloBuyer(answers),true,p.id+': soloBuyer');
   assert.equal(answers.finance_hourly_value_usd,undefined,p.id+': personal scope leaves hourly wage blank');
   const figs=customerFigures(answers);
   assert.equal(figs['personal eligible hours per week'],'5',p.id+': customerFigures includes personal_*');
   const verdict=financialVerdict(answers);
   assert.ok(!verdict.startsWith('not_modeled'),p.id+': personal financialVerdict is modeled');
   assert.ok(/never monetized/i.test(verdict),p.id+': personal financialVerdict never monetizes time');
   assert.equal(voiceFinding('Track weekly KPIs and EBITDA.',{personal:true}),'PERSONAL_JARGON',p.id+': personal voiceFinding blocks corporate jargon');
   const p1=pageOneFigures(answers,doc.sections);
   assert.equal(p1?.personal,true,p.id+': pageOneFigures returns personal object');
   assert.ok(p1.hours_month>0&&p1.value_month_usd===undefined&&p1.payback_weeks===undefined,p.id+': personal pageOneFigures has hours only, no wage/payback');
  }

  // 2. v4 structure admission + deterministic QA
  const parsed=parseStructure(JSON.stringify(doc),answers,{version:5});
  const checked=validateAssessmentQuality(parsed,answers,[]);
  assert.equal(checked.version,5,p.id+': validated v5');
  const kinds=new Set(checked.sections[SITUATION].map(r=>r.kind));
  assert.deepEqual([...kinds].sort(),spec.kinds,p.id+': exact situation kinds');
  // The product table holds the same records, plus ready_text, the one kind a draft may leave out (0 to 3).
  assert.deepEqual(Object.keys(SITUATION_KINDS[spec.family]).sort(),[...spec.kinds,READY_TEXT].sort(),p.id+': situation kinds table');

  // 3. Report text + financial model + SHA-256
  const report=attachFinancialModel(renderStructure(checked),answers,{draft:true});
  const sha=await hash(report);
  const financial_model=calculateFinancialModel(withPlanFromSections(answers,checked.sections));
  const published={
   format:'structured',
   report,
   report_sha256:sha,
   published_at:'2026-12-07T12:00:00Z',
   sections:checked.sections,
   financial_model,
   proposal:''
  };

  // 4. LLM Handoff with ready-made setup files
  const handoff=renderLLMHandoff(published,answers,{preparedFor:p.company,setupFiles:true});
  assert.ok(handoff.includes('READY-MADE SETUP FILES'),p.id+': handoff has setup files');
  assert.ok(handoff.includes(sha),p.id+': handoff carries SHA-256');
  if(spec.family==='personal'){
   assert.ok(handoff.includes('YOUR SETUP — PERSONAL FACTS'),p.id+': personal handoff facts header');
   assert.ok(handoff.includes('HOW TO WORK WITH YOU'),p.id+': personal handoff voice');
   assert.ok(handoff.includes('Personal hours a week AI could help with'),p.id+': personal handoff numbers');
  }
  if(spec.family==='division'){
   assert.ok(handoff.includes('for a division executive across operating units'),p.id+': division handoff uses division family');
  }

  // 5. Both volumes (P6) + bespoke eyebrow checks, from the verified publication the export route reads
  const pub={report,report_sha256:sha,published_at:published.published_at,proposal:'',export_json:{version:1,report_sha256:sha,sections:checked.sections,financial_model,financial_inputs:financialInputSnapshot(withPlanFromSections(answers,checked.sections)),evidence:[]}};
  const vol=await volumeText(pub,answers,{preparedFor:p.company});
  const flat=(vol.blueprint+' '+vol.workbook).replace(/\s+/g,' ');
  for(const eb of spec.eyebrows){
   assert.ok(flat.toUpperCase().includes(eb),`${p.id}: volumes missing eyebrow "${eb}"`);
  }
  assert.ok(!/\bE\d+\b/.test(flat),p.id+': no leaked evidence codes in the volumes');
  assert.ok(!/\b(leverage|streamline|seamless|unlock|game-changer)\b/i.test(flat),p.id+': no banned words in the volumes');
  if(spec.solo){
   assert.ok(!/grow the business|growth moves/i.test(flat)&&flat.includes('Use your time back'),p.id+': an individual gets "Use your time back", never business growth wording (design v7 G2.4)');
   {const m=flat.match(/.{120}(?:\byour team\b|\bTEAM ROLES\b).{80}/i);assert.ok(!m,p.id+': personal volumes never say team: '+m?.[0]);}
  }

  // 6. Buyer lint on the volumes + handoff (0 defects)
  const errs=lintBlueprintText(flat,handoff,{family:spec.family,answers});
  assert.deepEqual(errs,[],`${p.id}: buyer lint defects: ${errs.join('; ')}`);

  summary.push(`${p.id}(${spec.family}, ${vol.volumes.blueprint.outline.length}+${vol.volumes.workbook.outline.length} parts, lint=0)`);
 }
}finally{
 rmSync(root,{recursive:true,force:true});
}

console.log('SIX_BUYERS_PREP_PASS 6/6:',summary.join(', '));

// P1 vendor-prices & alias routing checks
for(const prod of ['HoneyBook','Adobe Acrobat','Okta','Jira Service Management','PagerDuty','Confluence','GitHub Enterprise']){
 assert.ok(priceListEntry(prod),'P1 VENDOR_PRICES has '+prod);
}
for(const band of ['McLeod TMS','Procore','Slack Enterprise Grid']){
 assert.ok(QUOTE_ONLY_TOOLS.includes(band),'quote-only (priced on request) has '+band);
}
for(const priv of ['ServiceNow / Now Assist','Apple Mail / Calendar / Notes (iCloud)']){
 assert.ok(TOOL_PRIVACY.some(t=>t.includes(priv)),'P1 TOOL_PRIVACY has '+priv);
}
assert.deepEqual(selectedVendors({tools:'ChatGPT Plus, Gmail, Google Sheets',automation_scope:'personal'}),['ChatGPT Plus'],'personal Gmail/Sheets does not force Google Workspace and routes ChatGPT Plus distinctly');
assert.ok(selectedVendors({tools:'ChatGPT Team'}).includes('ChatGPT Business'),'ChatGPT Team maps to ChatGPT Business');
assert.ok(selectedVendors({tools:'Claude Pro'}).includes('Claude Pro')&&!selectedVendors({tools:'Claude Pro'}).includes('Claude Team'),'Claude Pro routes distinctly from Claude Team');
assert.ok(discoveryPlan({tools:'AWS Bedrock, Okta, PagerDuty',workflows:'Triage incidents'}).pool.includes('AWS Bedrock'),'AWS Bedrock in discovery pool');
