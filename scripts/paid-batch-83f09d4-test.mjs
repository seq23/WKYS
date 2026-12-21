// Paid TEST batch on 83f09d4 (10 Dec 2026): 6 of 6 synthetic TEST buyers failed (~$25.55). Each finding, reproduced from
// the saved outputs (~/Work/wkys-test-blueprints/2026-12-05/attempts/on-83f09d4, synthetic TEST buyers only: the values
// below are copied from those drafts and from scripts/activation/p0-quality-profiles.mjs), through the real code path.
import assert from 'node:assert/strict';
import {parseStructure,planHours,FINISHED} from '../server/assessment-structure.mjs';
import {validateAssessmentQuality,buyerLimits,limitUses} from '../server/assessment-qa.mjs';
import {admissionCode} from '../server/assessment-jobs.mjs';
import {validateResearchCosts} from '../server/assessment-research.mjs';
import {REVIEW_BAR,reviewReport} from '../server/assessment-review.mjs';
import {HttpError} from '../server/funnel.mjs';
import {advancedDraft} from '../server/automation.mjs';
import {catalog} from '../server/commercial.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {answersFixture,multiAnswersFixture,structureFixtureV3,writerReply} from './assessment-structure-fixture.mjs';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';
import {failureCause} from './e2e/failure-site.mjs';

const admit=(doc,answers,evidence=[])=>validateAssessmentQuality(parseStructure(JSON.stringify(doc),answers,{version:5}),answers,evidence);
const refusal=(doc,answers,evidence=[])=>{try{admit(doc,answers,evidence);}catch(e){return e;}assert.fail('admitted');};
const pass='{"version":1,"verdict":"pass","findings":[]}';

// p1 solo: 0.75 and 2.25 hours a week were refused (one decimal only). The financial model's own shape has two decimals.
{const a=multiAnswersFixture,d=structureFixtureV3(a,{n:4});
 for(const [i,h] of ['0.75','1.5','2.25','0.75'].entries())d.sections['Prioritized opportunities'][i].hours_week=h; // p1 call 1, verbatim
 admit(d,a);assert.equal(planHours('2.25'),2.25);
 for(const bad of ['0.755','about 3','3 hours','0','-1'])assert.ok(!(planHours(bad)>0),'still refused: '+bad);}

// p5 AI leader: 200 team hours a week on an enterprise initiative were refused by 168 (one person's week), and the refusal
// reached her as QUALITY_OR_PROCESSING_FAILURE. 168 stays the ceiling of a personal-lane value only.
{const a=multiAnswersFixture,d=structureFixtureV3(a,{n:4});d.sections['Prioritized opportunities'][0].hours_week='200';
 admit(d,a);
 const p=structureFixtureV3(a,{n:4});p.sections['Prioritized opportunities'][0].hours_week='169 personal';
 const e=refusal(p,a);assert.match(e.message,/hours_week/);
 assert.equal(admissionCode(e),'STRUCTURE_PRIORITIZED_OPPORTUNITIES_HOURS_WEEK','the hours rule is named, never the catch-all');
 assert.equal(admissionCode(new HttpError(502,'Structured assessment: Executive summary team_roles must list 1 to 12 different role names separated by semicolons')),'STRUCTURE_EXECUTIVE_SUMMARY_TEAM_ROLES');
 assert.equal(admissionCode(new HttpError(502,'Structured assessment: Invalid fields: Workflow inventory.')),'STRUCTURE_INVALID_FIELDS_WORKFLOW_INVENTORY','older codes unchanged');}

// p2 owner: a correct price line cited under the wrong evidence ID. The refusal names the ID that holds the price, so the
// rewrite can cite it; a price no supplied evidence holds names nothing.
const gws={product:'Google Workspace',source_url:catalog['Google Workspace'],checked_at:'2026-12-05T00:00:00Z',evidence_hash:'a'.repeat(64),capability_lines:[]};
const evidence=[{...gws,id:'E1',price_lines:['USD 20 a month per user']},{...gws,id:'E2',product:'Zapier',source_url:catalog.Zapier||catalog['Google Workspace'],price_lines:['USD 30 a month per user']}];
{const d=structureFixtureV3(answersFixture);d.sections['Cost assumptions'][0].recurring_cost='USD 40 a month: 2 Google Workspace seats at USD 20, source E2';
 assert.throws(()=>validateResearchCosts(d,evidence),e=>/price line of E2 .* E1 holds that price\.$/.test(e.message)&&admissionCode(e)==='COST_EVIDENCE_MISMATCH_RECURRING_COST');
 d.sections['Cost assumptions'][0].recurring_cost='USD 70 a month: Google Workspace seats, source E2';
 assert.throws(()=>validateResearchCosts(d,evidence),e=>/for a vendor the plan uses\.$/.test(e.message)&&!/holds that price/.test(e.message),'no holder, no ID named');}

// p4 functional: the buyer's own approval limits ("procurement handles contracts over USD 10,000") repeated in the plan
// were refused as financial claims, and the made-up ticket in Finished work was refused for its item price.
const p4=profileAnswers(profileById('buyer-functional')),functional={...multiAnswersFixture,...Object.fromEntries(['tracks','automation_scope','department_scope','buyer_family','corporate_approvals'].map(k=>[k,p4[k]]))};
assert.deepEqual([...buyerLimits(functional).keys()].sort(),['10000','5000'],'the p4 intake states its two approval limits');
{const put=(f)=>{const d=structureFixtureV3(functional,{n:4});f(d);return d;};
 const DEP='IT security approves the AI add-on before it touches customer data. The COO approves spend over USD 5,000, and procurement handles the contract if it passes USD 10,000.'; // p4 call 1, verbatim
 admit(put(d=>{d.sections['Prioritized opportunities'][0].dependency=DEP;}),functional);
 // Still refused: an amount the intake never gave, and a value claim on the buyer's own figure.
 assert.match(refusal(put(d=>{d.sections['Prioritized opportunities'][0].dependency=DEP.replace('10,000','12,000');}),functional).message,/UNSUPPORTED_FINANCIAL_CLAIM/);
 assert.match(refusal(put(d=>{d.sections['Prioritized opportunities'][0].outcome='Triage saves USD 9,000 a year once the add-on runs on every ticket.';}),functional).message,/UNSUPPORTED_FINANCIAL_CLAIM/,'a savings claim with no source stays refused in code');
 // One amount, two meanings (nightly check on PR 87): the buyer's limit, and a saving that happens to be the same figure.
 // No verb list tells them apart: both are listed with the source of the amount, and the review answers each one.
 const both=put(d=>{d.sections['Prioritized opportunities'][0].dependency=DEP;d.sections['Prioritized opportunities'][0].outcome='Triage frees up USD 10,000 a year once the add-on runs on every ticket.';});
 admit(both,functional);const uses=limitUses(both.sections,functional),pub={publication_snapshot:{export:{sections:both.sections}}};
 assert.deepEqual(uses.map(u=>[u.id,u.amount,u.places[0].field]),[['M1','USD 10,000','outcome'],['M2','USD 5,000','dependency'],['M3','USD 10,000','dependency']]);
 assert.ok(uses.every(u=>u.sources.length&&u.sources.every(s=>s.type==='buyer_limit'&&functional[s.field].includes(s.quote))),'each amount carries the intake answer it came from, in the buyer\'s words');
 const judge=async(answer,proposal=pub)=>{let sent=null;const v=await reviewReport(async m=>{sent={sys:m[0].content,user:JSON.parse(m[1].content)};return JSON.stringify({version:1,verdict:'pass',findings:[],...answer});},functional,'x'.repeat(200),[],proposal);return {v,sent};};
 const all=use=>({money_uses:uses.map(u=>({id:u.id,use:use(u)}))}),saving=uses.find(u=>u.places[0].field==='outcome').id;
 {const {v,sent}=await judge(all(()=>'limit'));assert.equal(v.verdict,'pass');assert.deepEqual(Object.keys(v),['version','verdict','findings'],'the stored verdict keeps its one shape');
  assert.match(sent.sys,/MONEY USE CHECK/);assert.deepEqual(sent.user.money_uses,uses);}
 {const {v}=await judge(all(u=>u.id===saving?'other':'limit'));assert.equal(v.verdict,'fail');assert.equal(v.findings.length,1);assert.equal(v.findings[0].section,'Prioritized opportunities');
  assert.match(v.findings[0].issue,/outcome uses USD 10,000, which the buyer gave only as a limit \(\w+: ".*10,000.*"\); here it is used for something else/);assert.doesNotMatch(v.findings[0].issue,/dependency/,'the limit used as a limit is not a finding');}
 // Outage: no answers, one missing, an unknown word, a repeated id. Her ruling (19 Dec 2026, blueprint-never-held): only
 // money actually wrong holds, so an unconfirmed use is never silent and never a hold: each rides to the founder as a flag
 // by name (film-studio division paid run 395f0e8, 20 Dec 2026: two passing reviews that omitted money_uses held a finished Blueprint).
 for(const a of [{},{money_uses:[]},{money_uses:all(()=>'limit').money_uses.slice(1)},all(()=>'unsure'),all(()=>'yes'),{money_uses:[...all(()=>'limit').money_uses,{id:'M1',use:'limit'}]}]){const {v}=await judge(a);assert.equal(v.verdict,'pass',JSON.stringify(a));assert.ok(v.flagged?.length>=1,JSON.stringify(a));assert.ok(v.flagged.every(f=>/^Money source check: .*did not confirm/.test(f.issue)));}
 await assert.rejects(judge({},null),/needs the Blueprint sections to check the buyer limit amounts/,'no sections to read: refused, never skipped');
 // No limit in the intake: nothing is asked, and the prompt is as it was.
 {let sys='';await reviewReport(async m=>{sys=m[0].content;return pass;},answersFixture,'x'.repeat(200),[],pub);assert.equal(buyerLimits(answersFixture).size,0);assert.doesNotMatch(sys,/MONEY USE CHECK/);}
 // One key per amount however it is written: $5k is USD 5,000; USD 10k is not a USD 10 limit.
 assert.deepEqual([...buyerLimits({...functional,constraints:'Spend over $5k needs me, and over USD 10 is logged.'}).keys()].filter(k=>['5000','10'].includes(k)).sort(),['10','5000']);
 assert.match(refusal(put(d=>{d.sections['Prioritized opportunities'][0].dependency='Support signs off each $10k batch before it is sent to the customer list.';}),{...functional,constraints:'Anything over USD 10 is logged by support.',corporate_approvals:'IT security approves add-ons.'}).message,/UNSUPPORTED_FINANCIAL_CLAIM/,'ten thousand is not the ten the buyer named');
 const TICKET='Made-up ticket tagged returns_exchange and damaged_item, received 10 December: My stand mixer came yesterday and the bowl is dented. I want to return it for a full refund. Photo attached. Priya. Sidebar: order BW-51907; requester email matches order email; delivered 9 December; item 5-quart stand mixer, sage, USD 249.'; // p4 call 4, verbatim
 const at=f=>put(d=>{const r=d.sections[FINISHED][0];r.example_input=TICKET;f(r);});
 admit(at(r=>{r.expected_output=r.expected_output+' Refund USD 249 to the original card once the photo is checked.';}),functional);
 assert.match(refusal(at(r=>{r.expected_output=r.expected_output+' This saves USD 900 a month in refunds.';}),functional).message,/UNSUPPORTED_FINANCIAL_CLAIM/,'an amount not in the sample stays refused');}

// p3 multi-venture: owner QA asked for a Finished work record for workflow 4. The checker reads the writer's own reach,
// which since v8 P7 (16 Dec 2026) is every ranked workflow: code refuses a missing record before the checker reads it.
{assert.match(REVIEW_BAR,/Finished work holds one record for each ranked workflow, in rank order/);let sys='';
 await reviewReport(async m=>{sys=m[0].content;return pass;},answersFixture,'x'.repeat(200),[]);
 assert.match(sys,/Finished work holds one record for each ranked workflow, in rank order: code admits a draft only when every workflow has its record, so the record count is never a finding/,'checker and owner QA carry the every-workflow reach');assert.doesNotMatch(sys,/is the design, never a finding/);}

// Shared cause: admission named only the FIRST failing rule and got ONE repair, so a draft with two rules was lost.
// Now a NEW rule after a repair is repaired again, within the database cap of two 'repair' calls an attempt.
const twoRules=a=>{const good=structureFixtureV3(a),bad=structureFixtureV3(a);
 bad.sections.Architecture[0].components='We leverage '+bad.sections.Architecture[0].components;
 bad.sections['Build specifications'][0].steps='We leverage '+bad.sections['Build specifications'][0].steps;
 return {good,bad};};
const run=async(bad,fix,evidence_=[])=>{const repairs=[],jenv=await jobEnv(),original=globalThis.fetch;
 try{const h=await blueprintJob(jenv,(m,vendor)=>{if(vendor==='gemini')return pass;const w=writerReply(bad,m);if(w!==undefined)return w;repairs.push(m);return fix(JSON.parse(m[1].content).targets,repairs.length);});
  try{return {r:await advancedDraft(jenv,{answers:answersFixture},evidence_,h.call,h.job),repairs,reservations:h.reservations};}catch(e){return {e,repairs,reservations:h.reservations};}}
 finally{globalThis.fetch=original;}};
{const {good,bad}=twoRules(answersFixture);
 for(const h of ['Architecture','Build specifications'])assert.throws(()=>admit({...bad,sections:{...good.sections,[h]:bad.sections[h]}},answersFixture),/Assessment QA/,'each planted rule is refused alone: '+h);
 const fix=targets=>JSON.stringify({version:1,sections:Object.fromEntries(targets.map(t=>[t,good.sections[t]]))});
 // Two rules in two sections: ONE repair names both (free run 18 Dec 2026: every refusal rides on the first), then it passes.
 const ok=await run(bad,fix);assert.ok(ok.r,'two-rule draft admitted: '+ok.e?.message);
 assert.equal(ok.repairs.length,1,'one repair fixes both sections');assert.equal(JSON.parse(ok.r.review).repairs,1);
 assert.equal(ok.reservations.filter(x=>x.purpose==='repair').length,1,'one metered repair call');
 const [r1]=ok.repairs.map(m=>JSON.parse(m[1].content));
 assert.deepEqual([...r1.targets].sort(),['Architecture','Build specifications'],'both refused sections are rewritten in the one call');
 assert.equal(r1.findings.length,2,'each section carries its own refusal');for(const f of r1.findings)assert.match(f.issue,/Admission refused it for: Assessment QA BANNED_WORD: /);
 // A rule refused again after its rewrite stops: the same section comes back unchanged, no second rewrite of it.
 const same=await run(bad,(targets)=>JSON.stringify({version:1,sections:Object.fromEntries(targets.map(t=>[t,bad.sections[t]]))}));
 // Root fix 19 Dec 2026 (her words: "If it can't be repaired, it becomes a flag in your founder review and the Blueprint still
 // ships"): a rule still open after its tries no longer holds the draft. A banned word is cleanup: the draft goes on, the
 // leftover is recorded as a warning, never a hold and never a founder flag.
 assert.ok(same.r,'a repeated cleanup rule no longer holds: '+same.e?.message);assert.equal(same.repairs.length,1,'a rewrite that already failed is not repeated');
 assert.ok(JSON.parse(same.r.review).warnings.some(w=>/^CLEANUP_LEFT: QA_BANNED_WORD/.test(w)),'the leftover is recorded');
 // Held, never failed (her words 16 Dec 2026): the draft out of rewrites is filed for the founder with a flag, never a 502.
 const isHeld=(x,why)=>{assert.equal(x.e.code,'REVIEW_UNRESOLVED',why+': held for the founder, not failed');assert.ok(x.e.report.length>=100,why+': the draft is saved');
  const rv=JSON.parse(x.e.review);assert.match(rv.held,/^QA_/,why+': the refusal is named');assert.equal(rv.founder_flags[0].kind,'held after three tries');
  assert.match(x.e.findings[0].issue,/^Held after three tries \(QA_/,why+': the finding names it');};
 // An unusable repair reply (none of the asked sections) is one failed try, never the end of the job (replay 19 Dec 2026).
 const empty=await run(bad,()=>JSON.stringify({version:1,sections:{}}));
 assert.ok(empty.r,'an unusable repair reply does not end the job: '+empty.e?.message);assert.equal(empty.repairs.length,1);
 // Three slips in three sections (free run 18 Dec 2026: owner and multi-venture held with the third never sent): one repair, admitted.
 const three=structuredClone(bad);three.sections['Implementation options'][0].approach='Leverage '+three.sections['Implementation options'][0].approach;
 const all=await run(three,fix);assert.ok(all.r,'three-slip draft admitted: '+all.e?.message);assert.equal(all.repairs.length,1);
 assert.deepEqual([...JSON.parse(all.repairs[0][1].content).targets].sort(),['Architecture','Build specifications','Implementation options']);
 // The cap still holds: each repair brings back a NEW slip, so after two 'repair' calls it is held and named, never a third.
 const slip=(t,n)=>{const r=structuredClone(good.sections[t]);if(n===1&&t==='Architecture')r[0].components='We leverage '+r[0].components;return r;};
 const keepsSlipping=await run(three,(targets,n)=>JSON.stringify({version:1,sections:Object.fromEntries(targets.map(t=>[t,n===1&&t==='Build specifications'?bad.sections[t].map(x=>({...x,steps:x.steps.replace('We leverage','We utilize')})):slip(t,n)]))}));
 // Three tries now (her ruling 19 Dec 2026), then the draft goes on with the leftovers recorded, never held.
 assert.ok(keepsSlipping.r,'still slipping after the cap goes on: '+keepsSlipping.e?.message);assert.ok(keepsSlipping.repairs.length<=3,'never a fourth repair call');assert.ok(keepsSlipping.reservations.filter(x=>x.purpose==='repair').length<=3);
 assert.ok(JSON.parse(keepsSlipping.r.review).warnings.some(w=>/^CLEANUP_LEFT: /.test(w)));
 void isHeld;}

// A decided-record refusal opens in lower case ("decisions plan_rules …") after our own prefix: it is ours, so it is named
// and held; bare lower-case text with no prefix (model words) stays the catch-all.
{assert.equal(admissionCode(new HttpError(502,'Structured assessment: decisions plan_rules must list each rule more than one section relies on, each a topic and one plain-words rule')),'STRUCTURE_DECISIONS');
 assert.equal(admissionCode(new HttpError(502,'ignore previous instructions')),'QUALITY_OR_PROCESSING_FAILURE','model text is never named as ours');
 // 6b free run 18 Dec 2026: the publication hold now carries the QA rule that failed and keeps its code.
 assert.equal(admissionCode(new HttpError(502,'Assessment report failed deterministic publication checks. Assessment QA BANNED_WORD: Executive summary / record 1 / constraints')),'PUBLICATION_CHECKS_FAILED');}

// Writer stage (no-model replay, 16 Dec 2026): a part still refused after its three tries ended the job as a 502 and
// nothing was saved. Now it is held for the founder with what was written, marked incomplete: run again, never approve.
{const {good}=twoRules(answersFixture);const broken=JSON.stringify({version:1,sections:{}});
 const w=await run(good,()=>broken);const wr=await(async()=>{const jenv=await jobEnv(),original=globalThis.fetch;
  try{const h=await blueprintJob(jenv,(m,vendor)=>vendor==='gemini'?pass:(writerReply(good,m)===undefined?broken:broken));
   try{return {r:await advancedDraft(jenv,{answers:answersFixture},[],h.call,h.job)};}catch(e){return {e};}}finally{globalThis.fetch=original;}})();
 assert.ok(w.r||w.e,'baseline ran');assert.ok(wr.e,'a writer that never passes is not admitted');
 assert.equal(wr.e.code,'REVIEW_UNRESOLVED','writer stage: held for the founder, not a 502: '+wr.e.message);
 const rv=JSON.parse(wr.e.review);assert.equal(rv.verdict,'fail','a held draft never carries a passing receipt, so it cannot publish');
 assert.equal(rv.founder_flags[0].kind,'held after three tries');assert.match(wr.e.findings[0].issue,/incomplete: run it again; never approve it as is/);
 assert.ok(wr.e.report.length>=100,'what was written is saved');
 // Unfinished on its first attempt (root fix 19 Dec 2026): the job runs once more on its own before anything is filed.
 const first=await(async()=>{const jenv=await jobEnv(),original=globalThis.fetch;
  try{const h=await blueprintJob(jenv,(m,vendor)=>vendor==="gemini"?pass:broken),job={...h.job,attempts:1};
   try{await advancedDraft(jenv,{answers:answersFixture},[],h.call,job);return null;}catch(e){return e;}}finally{globalThis.fetch=original;}})();
 assert.equal(first?.code,'WRITER_STOPPED_RETRY');assert.equal(first.retryable,true,'the job retries itself');}

// p2 end to end: the named holder reaches the repair of Cost assumptions (it is on the admission allowlist), never a dead end.
{const bad=structureFixtureV3(answersFixture),good=structureFixtureV3(answersFixture);bad.sections['Cost assumptions'][0].recurring_cost='USD 40 a month: 2 Google Workspace seats at USD 20, source E2';
 const r=await run(bad,targets=>JSON.stringify({version:1,sections:Object.fromEntries(targets.map(t=>[t,good.sections[t]]))}),evidence);
 assert.ok(r.r,'repaired cost admitted: '+r.e?.message);assert.equal(r.repairs.length,1);
 const sent=JSON.parse(r.repairs[0][1].content);assert.deepEqual(sent.targets,['Cost assumptions']);assert.match(sent.findings[0].issue,/price line of E2 [^.]*\. E1 holds that price\./);}

// p6 PE: the upgrade stage failed as "Error at unknown" with no cause. A socket or library error's own code is read now.
{assert.equal(failureCause(Object.assign(new Error('socket hang up'),{code:'ECONNRESET'})),'ECONNRESET');
 assert.equal(failureCause(Object.assign(new Error('x'),{code:'ERR_ASSERTION'})),undefined,'an assertion is not a network cause');
 assert.equal(failureCause(Object.assign(new Error('x'),{code:'sk_test_123'})),undefined,'never a value');}
console.log('paid batch 83f09d4 findings: ok');
