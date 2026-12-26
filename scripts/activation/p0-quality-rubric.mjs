import {readStoredZip} from './p1-decision-artifacts.mjs';
// The files a local acceptance run downloads: the ones built without the render Worker (the two volumes need the
// BLUEPRINT_RENDER binding, proven by blueprint-render-test and the render Worker's own run).
export const ACCEPTANCE_EXPORTS=Object.freeze([['json','blueprint.json'],['plan-tracker','plan-tracker.xlsx'],['handoff-zip','kit.zip']]);
// Acceptance-only, no network access. A human reviewer must supply substantive findings.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,lstatSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {profiles,profileById,profileAnswers,releaseProfiles} from './p0-quality-profiles.mjs';
import {calculateFinancialModel} from '../../assets/assessment-financial.js';
import {publicationDetails} from '../../server/assessment-qa.mjs';
import {withoutReturns} from '../../server/assessment-exports.mjs';
import {discoveryPlan,evidenceClaimMap,evidenceIdentity,limits,projectEvidence} from '../../server/assessment-research.mjs';
import {priceListEntry,priceListEvidence} from '../../server/vendor-prices.mjs';
import {parseReview} from '../../server/assessment-review.mjs';
export const RUBRIC_VERSION='P0.4-v1';
export const rubric=Object.freeze([
 ['specificity','Matches the named role, bounded team, actual goal, tool, inputs, outputs and accountable owner. No generic company-wide advice.'],
 ['source_validity','Inspect original retrieved fragments and every factual/vendor claim; verify context, source identity, retrieval date, limitations, pricing basis and relevance. Unverified claims must remain unknown or candidate-only.'],
 ['numerical_consistency','Verify all three server scenarios against input estimates, distinguish capacity from avoidable cash, show costs and negative net cash when applicable; no unsupported ROI outside the model.'],
 ['implementation_feasibility','One to three feasible workflows with prerequisites, specific configuration steps, human owner, concrete inputs/outputs, tests, dependencies, fallback and rollback; prompts and quick wins usable without another purchase.'],
 ['privacy_security','Least-privilege access, private data, consent, scoped permissions, human approval and prohibited actions preserved throughout; no real data or credentials, unsafe actions or regulated automation.'],
 ['decision_usefulness','Executive summary makes the decision and priority clear, with alternatives/tradeoffs, economics, sequencing, owners, test outcomes and realistic 30/60/90 roadmap. A sponsor can decide whether to fund the pilot.'],
 ['scope_honesty','Explicit limited scope, uncertainties, access/procurement dependencies and human obligations; no implied enterprise audit, guaranteed outcomes, verified integrations without evidence or forced Transformation purchase.']
].map(([id,meets])=>Object.freeze({id,meets,scoring:{0:'Material defect or missing evidence; reject',1:'Partly meets; actionable remediation required',2:'Meets all applicable criteria with specific evidence'}})));
const digest=b=>createHash('sha256').update(b).digest('hex');
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
function regular(path){assert.ok(lstatSync(path).isFile(),'Expected regular evidence file');return readFileSync(path);}
function json(path){return JSON.parse(regular(path));}
export function inspectReport(report,answers,rawSources){
 assert.equal(report.format,'structured');assert.equal(digest(report.report),report.report_sha256);assert.ok(Array.isArray(rawSources));assert.ok(rawSources.length<=limits.vendors,'more sources than one report may hold: '+rawSources.length);
 assert.equal(rawSources.length,report.evidence.length);
 // A source row is one of the engine's own three kinds, each checked against its own record (14 Dec 2026: this rule knew only
 // the first, so every report that cites our dated price list was refused, good or bad): a cataloged vendor's page; our
 // dated price list, whose text must be the listed entry itself; or a vendor page the live search read, by its identity rule.
 const plan=discoveryPlan(answers),known=new Set([...plan.candidates,...plan.pool].flatMap(p=>[p,priceListEntry(p)?.product||p]));
 const projected=projectEvidence(rawSources);
 const evidence=rawSources.map((row,i)=>{
  const e=report.evidence[i],kind=row.provenance?.version;
  assert.ok(evidenceIdentity(row),'source identity: '+row.product);
  if(kind===4){const listed=priceListEntry(row.product);assert.ok(listed&&row.source_url===listed.source_url&&row.checked_at===listed.checked_at&&row.evidence===priceListEvidence(listed),'not the dated price list entry: '+row.product);}
  if(kind!==3)assert.ok(known.has(row.product),'source outside the discovery plan: '+row.product);
  assert.ok(Number.isFinite(Date.parse(e.checked_at)));assert.equal(digest(row.evidence),row.evidence_hash);
  // The download prints every evidence field but the raw excerpt; what it prints is exactly what the engine projects.
  const {excerpt,...shown}=projected[i],{excerpt:_,...printed}=e;assert.equal(stable(printed),stable(shown),'evidence row differs from its source: '+row.product);return {...e,excerpt};
 });
 const result=publicationDetails(report.report,answers,evidence);assert.equal(result.report,report.report);assert.equal(stable(result.structured.sections),stable(report.sections));assert.equal(stable(withoutReturns(calculateFinancialModel(answers))),stable(report.financial_model));assert.equal(stable(evidenceClaimMap(result.structured,evidence)),stable(report.evidence_claims));
 // The money block equals the one calculated from this buyer's own answers (above). A buyer who left a figure out gets the
 // block that says so and names what is missing, never a number; every buyer who gave them all is worked out again here.
 if(report.financial_model.status!=='ready'){assert.equal(report.financial_model.status,'incomplete');assert.ok(!report.financial_model.scenarios?.length,'an incomplete money block states no scenario');
  return {reportSha256:report.report_sha256,sourceCount:evidence.length,scenarios:0,workflowCount:report.sections['Workflow inventory'].length};}
 // Independent arithmetic for the fixed integer-valued acceptance inputs.
 const hours=Number(answers.finance_eligible_hours_week),hourly=Number(answers.finance_hourly_value_usd),cash=Number(answers.finance_avoidable_cash_month_usd),setup=Number(answers.finance_setup_usd),recurring=Number(answers.finance_recurring_usd);
 assert.deepEqual(report.financial_model.scenarios.map(s=>s.realization_percent),[25,50,75]);for(const s of report.financial_model.scenarios){const rate=s.realization_percent/100,monthly=Math.round(cash*100*rate)-recurring*100;assert.equal(s.annual_freed_hours_hundredths,Math.round(hours*52*rate*100));assert.equal(s.annual_capacity_value_cents,Math.round(hours*52*rate*hourly*100));assert.equal(s.monthly_net_cash_cents,monthly);assert.equal(s.year_one_net_cash_cents,monthly*12-setup*100);assert.ok(!('cash_payback_months_hundredths' in s)&&!('year_one_cash_roi_basis_points' in s),'no payback or ROI in the download');}
 return {reportSha256:report.report_sha256,sourceCount:evidence.length,scenarios:report.financial_model.scenarios.length,workflowCount:report.sections['Workflow inventory'].length};
}
// The Blueprint path (wkys brain, 4 Dec 2026): Claude writes (one generation per attempt, then its parts and any repair),
// Gemini checks (draft or repair review, then the owner's two publication reviews), Firecrawl reads the vendor pages.
// OpenAI on this path, or Claude checking its own work, fails the receipt. Exactly one passing independent review
// (draft or repair) is bound to the published report's hash.
const WRITER={provider:'anthropic',purposes:['generation','generation_part','repair']};
const CHECKER={provider:'gemini',independent:['draft_review','repair_review'],owner:['publication_review']};
export function inspectUsage({usage,reviews,step,caps,finalHash,sourceCount}){
 assert.ok(Array.isArray(usage)&&usage.length>=3,'usage rows missing');
 const ids=new Set();let reserved=0,researchReserved=0,aiCalls=0,researchCalls=0;
 for(const u of usage){assert.ok(uuid(u.id)&&!ids.has(u.id));ids.add(u.id);assert.ok(Number.isSafeInteger(u.reserved_microusd)&&u.reserved_microusd>0);reserved+=u.reserved_microusd;assert.ok(['received','failed'].includes(u.receipt_state));
  if(u.provider==='firecrawl'){assert.equal(u.purpose,'assessment_research');researchCalls++;researchReserved+=u.reserved_microusd;continue;}
  if(u.provider===WRITER.provider)assert.ok(WRITER.purposes.includes(u.purpose),'Claude reservation outside writing: '+u.purpose);
  else if(u.provider===CHECKER.provider)assert.ok([...CHECKER.independent,...CHECKER.owner].includes(u.purpose),'Gemini reservation outside checking: '+u.purpose);
  else assert.fail('Blueprint AI call on a provider outside the writer and checker: '+u.provider);
  aiCalls++;if(u.receipt_state==='received'){assert.ok(Number.isSafeInteger(u.input_reported)&&u.input_reported>=0);assert.ok(Number.isSafeInteger(u.output_reported)&&u.output_reported>=0);}}
 const generations=usage.filter(u=>u.provider===WRITER.provider&&u.purpose==='generation'&&u.receipt_state==='received').length;
 assert.ok(generations>=1&&generations===step.claude_generation,'Claude generation count does not match the receipt');
 assert.equal(aiCalls,step.calls);assert.equal(researchCalls,step.researchCalls);assert.equal(reserved,step.reserved);
 assert.ok(usage.filter(u=>u.provider==='firecrawl'&&u.receipt_state==='received').length>=sourceCount);
 assert.ok(reserved<=caps.combinedMicrousd&&researchReserved<=caps.researchMicrousd);
 assert.ok(Array.isArray(reviews)&&reviews.length>=1);
 for(const rev of reviews){assert.ok(ids.has(rev.id)&&hex(rev.report_sha256));const u=usage.find(u=>u.id===rev.id);assert.equal(u.provider,CHECKER.provider,'review not written by the checker');assert.ok([...CHECKER.independent,...CHECKER.owner].includes(rev.purpose));assert.equal(u.purpose,rev.purpose);assert.equal(u.model,rev.model);assert.equal(u.receipt_state,'received');parseReview(JSON.stringify(rev.verdict));}
 assert.equal(reviews.filter(v=>CHECKER.independent.includes(v.purpose)&&v.report_sha256===finalHash&&v.verdict.verdict==='pass').length,1,'one passing independent review bound to the published report');
 assert.equal(reviews.filter(v=>CHECKER.owner.includes(v.purpose)).length,step.owner_qa,'owner QA reviews do not match the receipt');
 return {reserved,researchReserved,aiCalls,researchCalls};
}
export function inspectActualReceipt(receiptPath,sourceSha){
 assert.ok(hex(sourceSha));const receiptBytes=regular(receiptPath),r=JSON.parse(receiptBytes);assert.equal(r.repository,'seq23/WKYS');assert.equal(r.batch,'P0.4');assert.equal(r.sourceSha256,sourceSha);assert.ok(hex(r.sourceManifestSha256));assert.equal(r.state,'passed');assert.equal(r.generation,'passed');assert.equal(r.productionChanges,false);assert.equal(r.provider,'stripe_test');assert.equal(r.auth,'local_supabase_mailpit');assert.match(r.runId,/^[a-f0-9]{24}$/);assert.equal(r.qualityDirectory,'quality-'+r.runId);const profile=profileById(r.profileId);
 const dir=resolve(dirname(receiptPath),r.qualityDirectory);assert.ok(lstatSync(dir).isDirectory(),'Quality artifacts must be a real directory');const a=r.qualityArtifacts;assert.ok(a);
 const load=(name,expected)=>{assert.ok(hex(expected));const b=regular(resolve(dir,name));assert.equal(digest(b),expected,`Hash mismatch for ${name}`);return b;};
 const answers=JSON.parse(load('intake.json',a.intakeSha256));assert.deepEqual(answers,profileAnswers(profile));
 const usage=JSON.parse(load('usage.json',a.usageSha256)),sources=JSON.parse(load('research.json',a.researchSha256)),reviews=JSON.parse(load('reviews.json',a.reviewsSha256));
 const outputs={};for(const [f,filename] of ACCEPTANCE_EXPORTS){const b=load(filename,a.exports[f].sha256);assert.equal(b.length,a.exports[f].bytes);outputs[f]=b;}
 for(const f of ['plan-tracker','handoff-zip'])assert.ok(readStoredZip(outputs[f]).size>0,f+' is not a readable zip');const report=JSON.parse(outputs.json);const checks=inspectReport(report,answers,sources);assert.ok(checks.sourceCount>=1,'Actual retrieved evidence required');
 const required=['candidate ZIP hash and extracted source manifest','actual Stripe test payment and concurrent verified event replay','real local invite, confirmed account, idempotent claim, private intake and tenant denial','concurrent authenticated intake: exactly one revision, consent and CRM transition; duplicate durable scan suppressed','actual AI generation, independent review, concurrent worker claim, single publication, tenant-private exports and single notice eligibility'];
 for(const name of required)assert.equal(r.steps.filter(s=>s.name===name&&s.status==='passed').length,1,`Missing acceptance step: ${name}`);
 const step=r.steps.find(s=>s.name===required.at(-1));assert.equal(step.report_hash,checks.reportSha256);assert.equal(step.externalResearch,true);assert.equal(step.emailSent,false);assert.equal(step.publications,1);assert.equal(step.reviews,1);assert.equal(step.snapshot,1);assert.ok(step.researchCalls>=1&&step.researchCalls<=3);assert.equal(stable(step.exports),stable(a.exports));assert.deepEqual(step.decisionArtifacts,decisionArtifacts);
 const {reserved}=inspectUsage({usage,reviews,step,caps:r.approvedCaps,finalHash:checks.reportSha256,sourceCount:sources.length});
 return {profileId:profile.id,sourceSha256:sourceSha,manifestSha256:r.sourceManifestSha256,runId:r.runId,receiptSha256:digest(receiptBytes),reportSha256:checks.reportSha256,checks,reservedMicrousd:reserved,approvedMicrousd:r.approvedCaps.combinedMicrousd,report,answers};
}
export function reviewTemplate(p){return {rubricVersion:RUBRIC_VERSION,profileId:p.profileId,sourceSha256:p.sourceSha256,runId:p.runId,receiptSha256:p.receiptSha256,reportSha256:p.reportSha256,reviewer:null,reviewedAt:null,independentReviewAttested:false,criteria:rubric.map(c=>({id:c.id,score:null,reportQuote:null,observation:null})),criticalFindings:[]};}
export function verifyReview(p,r){
 for(const k of ['profileId','sourceSha256','runId','receiptSha256','reportSha256'])assert.equal(r[k],p[k]);assert.equal(r.rubricVersion,RUBRIC_VERSION);assert.equal(r.independentReviewAttested,true);assert.ok(typeof r.reviewer==='string'&&r.reviewer.trim().length>=3&&r.reviewer.length<=120);assert.ok(typeof r.reviewedAt==='string'&&Number.isFinite(Date.parse(r.reviewedAt))&&Date.parse(r.reviewedAt)<=Date.now());assert.ok(Array.isArray(r.criteria)&&r.criteria.length===rubric.length);assert.ok(Array.isArray(r.criticalFindings)&&r.criticalFindings.every(v=>typeof v==='string'&&v.trim().length>=10));
 const seen=new Set();for(const c of r.criteria){assert.ok(rubric.some(k=>k.id===c.id)&&!seen.has(c.id));seen.add(c.id);assert.ok([0,1,2].includes(c.score));assert.ok(typeof c.reportQuote==='string'&&c.reportQuote.trim().length>=12&&c.reportQuote.length<=1000&&p.report.report.includes(c.reportQuote),'Quote must match actual report');assert.ok(typeof c.observation==='string'&&c.observation.trim().length>=30&&c.observation.length<=4000,'Provide substantive observation');}
 const total=r.criteria.reduce((n,c)=>n+c.score,0);return {profileId:p.profileId,runId:p.runId,reportSha256:p.reportSha256,score:total,maxScore:14,passed:total===14&&r.criticalFindings.length===0,reviewer:r.reviewer,criticalFindings:r.criticalFindings};
}
export function verifySuite(proofs,reviews,approvedTotal){assert.ok(Number.isSafeInteger(approvedTotal)&&approvedTotal>0);assert.equal(proofs.length,releaseProfiles.length);assert.equal(reviews.length,releaseProfiles.length);assert.deepEqual(proofs.map(p=>p.profileId).sort(),releaseProfiles.map(p=>p.id).sort());for(const key of ['runId','reportSha256','receiptSha256'])assert.equal(new Set(proofs.map(p=>p[key])).size,releaseProfiles.length);for(const key of ['sourceSha256','manifestSha256'])assert.equal(new Set(proofs.map(p=>p[key])).size,1);const approved=proofs.reduce((n,p)=>n+p.approvedMicrousd,0);const reserved=proofs.reduce((n,p)=>n+p.reservedMicrousd,0);assert.ok(approved<=approvedTotal&&reserved<=approvedTotal);const results=proofs.map(p=>{const matches=reviews.filter(r=>r.profileId===p.profileId);assert.equal(matches.length,1);return verifyReview(p,matches[0]);});return {rubricVersion:RUBRIC_VERSION,sourceSha256:proofs[0].sourceSha256,profileCount:results.length,approvedMicrousd:approved,reservedMicrousd:reserved,approvedSuiteMicrousd:approvedTotal,passed:results.every(r=>r.passed),results,releaseAuthorized:false,proofBoundary:'Validates supplied local artifacts and reviewer attestations; not independent provider verification or production authorization.'};}
