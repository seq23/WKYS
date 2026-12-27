// Blueprint version 4 (elevation, 6 Dec 2026: "an elevated 1500 dollar worthy document"). Proves, through the real
// admission path (parseStructure, then validateAssessmentQuality), each record rule a $1,500 buyer relies on: every
// buyer family gets its own For your situation records, Finished work is the top three in rank order, five weeks in
// order, dated data rules; the four voice refusals reach the one repair; page 1 equals Financial scenarios; and the
// money check admits the paid TEST p3 functional draft's wording while still refusing a real savings claim.
import assert from 'node:assert/strict';
import {parseStructure,structurePrompt,alignIntakeEvidence,REFERENCE,REFERENCE_WORDS,elevationIssue,buyerFamily,renderStructure,SITUATION_KINDS,FINISHED,SKIP,FIRST_WEEKS,SITUATION,DRAFT_MAX,REPORT_MAX,WORKFLOW_MAX,fieldMax,V4_ONLY,schema,shapeOk} from '../server/assessment-structure.mjs';
import {withWaived} from '../server/funnel.mjs';
import {validateAssessmentQuality,voiceFinding,buyerLimits,limitUses} from '../server/assessment-qa.mjs';
import {pageOneFigures,pageOneBusiness,attachFinancialModel,withPlanFromSections} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {pageOneIssues,assertPageOne} from '../server/blueprint-consistency.mjs';
import {advancedDraft} from '../server/automation.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {answersFixture,multiAnswersFixture,structureFixtureV3,listedAnswersFixture,writerReply} from './assessment-structure-fixture.mjs';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';

const ids=n=>Array.from({length:n},(_,i)=>'W'+(i+1));
const admit=(doc,answers)=>validateAssessmentQuality(parseStructure(JSON.stringify(doc),answers,{version:5}),answers,[]);
const refused=(doc,answers,pattern,label)=>assert.throws(()=>admit(doc,answers),e=>pattern.test(e.message),label);
const family=f=>({...multiAnswersFixture,buyer_family:f});

// E1 each buyer family: the fixture's own records admit, and the family decides the kinds (solo by role or by a team
// answer that says they work alone; unknown roles get the owner's).
assert.equal(buyerFamily({buyer_family:'combined'}),'combined');assert.equal(buyerFamily({buyer_family:'technology'}),'technology');
assert.equal(buyerFamily({buyer_family:'division'}),'division');assert.equal(buyerFamily({automation_scope:'division'}),'division');
assert.equal(buyerFamily({buyer_family:'pe'}),'pe');assert.equal(buyerFamily({buyer_family:'champion'}),'champion');
assert.equal(buyerFamily({buyer_family:'individual'}),'personal');assert.equal(buyerFamily({automation_scope:'personal'}),'personal');
assert.equal(buyerFamily({buyer_family:'nonsense'}),'owner');assert.equal(buyerFamily({team:'Just me, I work alone'}),'solo');
for(const f of Object.keys(SITUATION_KINDS)){
 const answers=family(f),doc=structureFixtureV3(answers,{n:4});admit(doc,answers);
 // ready_text (0 to 3, 18 Dec 2026) is optional: the required kinds are those with a floor above 0.
 const need=Object.entries(SITUATION_KINDS[f]).filter(([,c])=>c==='top'||c[0]>0).map(([k])=>k);
 const kinds=new Set(doc.sections[SITUATION].map(r=>r.kind));assert.deepEqual([...kinds].sort(),need.sort(),f);
 {const d=structureFixtureV3(answers,{n:4});d.sections[SITUATION].push({kind:'ready_text',title:'Seat decision request',body:'Ready-to-send text "Seat decision request": To the CFO. Subject: seats for the pilot. Please approve the seats by Friday.',fact_key:d.sections[SITUATION][0].fact_key,fact_quote:d.sections[SITUATION][0].fact_quote,unknowns_or_assumptions:d.sections[SITUATION][0].unknowns_or_assumptions});assert.doesNotThrow(()=>admit(d,answers),f+' admits a ready-to-send text');}
 // Every kind the family needs is required: drop one kind's records and admission names it.
 for(const kind of need){const d=structureFixtureV3(answers,{n:4});d.sections[SITUATION]=d.sections[SITUATION].filter(r=>r.kind!==kind);
  if(!d.sections[SITUATION].length)d.sections[SITUATION]=[{...structureFixtureV3(family('owner'),{n:4}).sections[SITUATION][0]}]; // keep the section non-empty
  refused(d,answers,new RegExp(SITUATION+'.*'+kind),f+' without '+kind);}
 // Another family's kind is refused for this buyer.
 const other=Object.keys(SITUATION_KINDS).find(g=>g!==f&&Object.keys(SITUATION_KINDS[g]).some(k=>!Object.hasOwn(SITUATION_KINDS[f],k))),d=structureFixtureV3(answers,{n:4});
 d.sections[SITUATION].push({...structureFixtureV3(family(other),{n:4}).sections[SITUATION].find(r=>!Object.hasOwn(SITUATION_KINDS[f],r.kind))});
 refused(d,answers,/is not one for this buyer/,f+' given a '+other+' record');
}
// E2 structural order & counts for For your situation (body prose shape is judged by Gemini independent review).
{const a=family('ai_leader');
 {const unpriced=structureFixtureV3(a,{n:4});unpriced.sections[SITUATION].find(x=>x.kind==='cost_per_run').body='AWS Bedrock token billing has no supplied price in our catalog; confirm current per-1K token rates on the AWS Bedrock pricing page before rollout.';admit(unpriced,a);}
 const d=structureFixtureV3(a,{n:4}),ev=d.sections[SITUATION].filter(r=>r.kind==='eval');[ev[0].title,ev[1].title]=[ev[1].title,ev[0].title];refused(d,a,/one eval record for each of W1, W2, W3 in rank order/,'eval out of rank order');}
{const a=family('owner');
 const g=structureFixtureV3(a,{n:4});g.sections[SITUATION]=g.sections[SITUATION].filter((r,i,all)=>r.kind!=='decision'||all.findIndex(x=>x.kind==='decision')!==i);refused(g,a,/needs 3 decision records for a owner buyer, got 2/,'owner with two decisions');
 // "cost unknown" in Finished work / prompt is admitted cleanly (no prose COST_UNKNOWN regex).
 const cu=structureFixtureV3(a,{n:4});cu.sections[FINISHED][0].prompt+=' Note: if cost unknown, flag for manual confirmation.';admit(cu,a);}
// E3 Finished work (v8 P7, panel 16 Dec 2026): one record for every ranked workflow, in rank order, each a named kind of
// finished piece.
{const a=family('owner');
 const d=structureFixtureV3(a,{n:4});const f=d.sections[FINISHED];[f[0],f[1]]=[f[1],f[0]];refused(d,a,/Finished work needs one record for each of W1, W2, W3, W4 in rank order/,'W2 before W1');
 assert.deepEqual(structureFixtureV3(a,{n:4}).sections[FINISHED].map(r=>r.workflow_id),ids(4),'the fourth workflow has its own record');
 const t=structureFixtureV3(a,{n:4});t.sections[FINISHED].pop();refused(t,a,/Finished work needs 4 records for 4 workflows, got 3/,'only the top three is refused');
 // A Blueprint published before v8 P7 (top three only) stays downloadable; fewer than three is still a broken copy.
 assert.ok(shapeOk(t.sections),'a published top-three Blueprint still exports');t.sections[FINISHED].pop();assert.ok(!shapeOk(t.sections),'two records is refused');
 const e=structureFixtureV3(a,{n:4});e.sections[FINISHED][2].workflow_id='W4';refused(e,a,/Finished work needs one record/,'W4 instead of W3');
 const g=structureFixtureV3(a,{n:4});g.sections[FINISHED][0].deliverable_kind='advice';refused(g,a,/deliverable_kind must be one of/,'advice is not a finished piece');
 // One workflow: its one record.
 const one=structureFixtureV3(a,{n:1});assert.deepEqual(one.sections[FINISHED].map(r=>r.workflow_id),['W1']);admit(one,a);
 assert.equal(elevationIssue({...one.sections,[FINISHED]:[]},['W1'],a),'Finished work needs one record for each of W1 in rank order');}
// E3b A combined buyer's skips name a planned workflow, and each lane gets one (trial 15 Dec 2026: the personal kit had no
// WHAT NOT TO DO YET because untagged skips all stayed in the business lane).
{const a=family('combined');
 const d=structureFixtureV3(a,{n:4});delete d.sections[SKIP][0].workflow_id;refused(d,a,/each record needs workflow_id/,'combined skip without workflow');
 const e=structureFixtureV3(a,{n:4});e.sections[SKIP][0].workflow_id='W9';refused(e,a,/workflow_id must be one of/,'skip about an unplanned workflow');
 const p=structureFixtureV3(a,{n:4});p.sections['Prioritized opportunities'][3].hours_week='1 personal';
 assert.match(elevationIssue(p.sections,ids(4),a),/at least one record about a personal-lane workflow \(W4\)/,'no personal skip');
 p.sections[SKIP][1].workflow_id='W4';assert.equal(elevationIssue(p.sections,ids(4),a),null,'one skip per lane');
 p.sections[SKIP][0].workflow_id='W4';assert.match(elevationIssue(p.sections,ids(4),a),/business-lane workflow/,'no business skip');
 const o=structureFixtureV3(family('owner'),{n:4});assert.ok(o.sections[SKIP].every(r=>!Object.hasOwn(r,'workflow_id')));admit(o,family('owner'));}
// E4 First five weeks: exactly weeks 1 to 5 in order, hours a plain number above 0.
{const a=family('owner');
 const d=structureFixtureV3(a,{n:4});const w=d.sections[FIRST_WEEKS];[w[3],w[4]]=[w[4],w[3]];refused(d,a,/week 1 to 5 in order/,'weeks 5 before 4');
 const e=structureFixtureV3(a,{n:4});e.sections[FIRST_WEEKS][2].hours='0';refused(e,a,/week 3 hours must be a plain number/,'zero hours');
 const g=structureFixtureV3(a,{n:4});g.sections[FIRST_WEEKS][0].hours='a few';refused(g,a,/week 1 hours must be a plain number/,'words for hours');
 assert.match(elevationIssue({...structureFixtureV3(a,{n:4}).sections,[FIRST_WEEKS]:structureFixtureV3(a,{n:4}).sections[FIRST_WEEKS].slice(0,4)},ids(4),a),/exactly 5 records/);
 // sim:11, combined buyer: the finishing reply named a workflow on one week row. The id is dropped; any other extra field is still refused.
 const week=extra=>{const d=structureFixtureV3(a,{n:4});Object.assign(d.sections[FIRST_WEEKS][2],extra);return JSON.stringify(d);};
 assert.equal(Object.hasOwn(parseStructure(week({workflow_id:'W2'}),a,{version:5}).sections[FIRST_WEEKS][2],'workflow_id'),false,'a stray workflow id on a week row is dropped');
 assert.throws(()=>parseStructure(week({budget:'$500'}),a,{version:5}),/Invalid fields: First five weeks/,'another extra field is still refused');}
// E5 tool_data_rules date wording is judged by Gemini independent review, not a prose date regex.
{const a=family('owner');
 const d=structureFixtureV3(a,{n:4});d.sections['Security and permissions'][1].tool_data_rules=d.sections['Security and permissions'][1].tool_data_rules.replace('Data settings checked 6 Dec 2026','Data settings checked recently');
 admit(d,a);}
// E6 version 4 field names with digits (check_at_30_days) survive the rendered report text that QA reads back.
{const a=family('owner'),d=structureFixtureV3(a,{n:4});const text=renderStructure(d);assert.match(text,/\ncheck at 30 days: On day 30 /);
 const report=attachFinancialModel(text,a,{draft:true});validateAssessmentQuality(parseStructure(JSON.stringify(d),a,{version:5}),a,[]);
 // QA's own text reader (publication path) takes the rendered report back to sections, digits and all.
 const {publicationDetails}=await import('../server/assessment-qa.mjs');assert.equal(publicationDetails(report,a,[]).report.includes('check at 30 days: On day 30'),true);}

// V1 the four voice refusals, field by field.
assert.equal(voiceFinding('We leverage your sheet',{heading:'Architecture',key:'components'}),'BANNED_WORD');
assert.equal(voiceFinding('A streamlined intake',{heading:'Architecture',key:'components'}),'BANNED_WORD');
assert.equal(voiceFinding('A game changer for you',{heading:'Architecture',key:'components'}),'BANNED_WORD');
assert.equal(voiceFinding('The vendor confirms it (E3)',{heading:'Architecture',key:'components'}),'EVIDENCE_CODE');
assert.equal(voiceFinding('USD 20 a month: one seat, source E3',{heading:'Cost assumptions',key:'recurring_cost'}),null,'evidence IDs belong in cost and evidence sections');
assert.equal(voiceFinding('Tell your team on Monday',{heading:'Architecture',key:'components',solo:true}),'SOLO_TEAM');
for(const v of ['USD 30 a month: one Claude Team seat, source E1','Share it in Microsoft Teams','ChatGPT Team workspace'])assert.equal(voiceFinding(v,{heading:'Cost assumptions',key:'recurring_cost',solo:true}),null,'a product name is not a team: '+v);
assert.equal(voiceFinding('Claude Team seat for your team',{heading:'Architecture',key:'components',solo:true}),'SOLO_TEAM','a real team beside a product name is still caught');
assert.equal(voiceFinding('Tell your team on Monday',{heading:'Architecture',key:'components',solo:false}),null);
assert.equal(voiceFinding('Owner',{heading:'Executive summary',key:'team_roles',solo:true}),null,'team_roles is a field name, not wording');
for(const v of ['Status: approved','APPROVED','Approved by our team','Approved.'])assert.equal(voiceFinding(v,{heading:'Architecture',key:'components'}),'APPROVED_STAMP',v);
assert.equal(voiceFinding('The studio owner approved the first draft on Monday',{heading:'Architecture',key:'components'}),null,'approval as an event is fine');
assert.equal(voiceFinding('we leverage',{heading:'Architecture',key:'fact_quote'}),null,'the buyer\'s own words are never refused');
// V2 through admission: each refusal on a real version 4 draft, and a version 3 draft is never voice-checked.
{const a=family('owner'),solo=family('solo');
 const at=(answers,edit,code)=>{const d=structureFixtureV3(answers,{n:4});edit(d);refused(d,answers,new RegExp('Assessment QA '+code+':'),code);};
 at(a,d=>{d.sections.Architecture[0].components='We leverage '+d.sections.Architecture[0].components;},'BANNED_WORD');
 at(a,d=>{d.sections.Architecture[0].components+=' Confirmed in E2.';},'EVIDENCE_CODE');
 at(solo,d=>{d.sections.Architecture[0].components+=' Your team reviews it.';},'SOLO_TEAM');
 at(a,d=>{d.sections.Architecture[0].components+=' Status: approved.';},'APPROVED_STAMP');
 const v3=structureFixtureV3(a,{n:4,version:3});v3.sections.Architecture[0].components='We leverage '+v3.sections.Architecture[0].components;
 validateAssessmentQuality(parseStructure(JSON.stringify(v3),a,{version:3}),a,[]);}
// V3 a voice refusal reaches the one repair (it is on the automation allowlist), which is told the rule.
{const a=answersFixture,good=structureFixtureV3(a);
 const bad=structureFixtureV3(a);bad.sections.Architecture[0].components='We leverage '+bad.sections.Architecture[0].components;
 // The live path (scripts/blueprint-job-harness.mjs): Claude writes and repairs, Gemini checks; answered by what each call is.
 const repairs=[],jenv=await jobEnv(),original=globalThis.fetch;
 try{const h=await blueprintJob(jenv,(m,vendor)=>{if(vendor==='gemini')return '{"version":1,"verdict":"pass","findings":[]}';const w=writerReply(bad,m);if(w!==undefined)return w;repairs.push(m);return JSON.stringify({version:1,sections:{Architecture:good.sections.Architecture}});});
  const r=await advancedDraft(jenv,{answers:a},[],h.call,h.job);assert.equal(JSON.parse(r.review).repairs,1);assert.deepEqual(h.vendors,['anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','gemini']);assert.equal(repairs.length,1);
  assert.match(JSON.stringify(repairs[0]),/Admission refused it for: Assessment QA BANNED_WORD: Architecture/);}finally{globalThis.fetch=original;}}
// V3b PERSONAL_JARGON also reaches the one admission repair allowlist on a personal buyer Blueprint.
{const a={...answersFixture,buyer_family:'personal',automation_scope:'personal'},good=structureFixtureV3(a);
 const bad=structureFixtureV3(a);bad.sections.Architecture[0].components='Track KPIs across '+bad.sections.Architecture[0].components;
 // The live path (scripts/blueprint-job-harness.mjs): Claude writes and repairs, Gemini checks; answered by what each call is.
 const repairs=[],jenv=await jobEnv(),original=globalThis.fetch;
 try{const h=await blueprintJob(jenv,(m,vendor)=>{if(vendor==='gemini')return '{"version":1,"verdict":"pass","findings":[]}';const w=writerReply(bad,m);if(w!==undefined)return w;repairs.push(m);return JSON.stringify({version:1,sections:{Architecture:good.sections.Architecture}});});
  const r=await advancedDraft(jenv,{answers:a},[],h.call,h.job);assert.equal(JSON.parse(r.review).repairs,1);assert.deepEqual(h.vendors,['anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','anthropic','gemini']);assert.equal(repairs.length,1);
  assert.match(JSON.stringify(repairs[0]),/Admission refused it for: Assessment QA PERSONAL_JARGON: Architecture/);}finally{globalThis.fetch=original;}}

// P1 page 1: the business name's source is said, never guessed.
assert.deepEqual(pageOneBusiness({business_name:' Brightline Studio '},'Acme LLC'),{business:'Brightline Studio',business_source:'business_name answer'});
assert.deepEqual(pageOneBusiness({business_scope:'Brightline Studio: a design studio'},' Acme LLC '),{business:'Acme LLC',business_source:'checkout company'});
assert.deepEqual(pageOneBusiness({business_scope:'Brightline Studio: a design studio'}),{business:'Brightline Studio',business_source:'business_scope answer'});
assert.deepEqual(pageOneBusiness({business_scope:'A design studio with no name given'}),{business:null,business_source:null});
assert.deepEqual(pageOneBusiness({business_scope:'x'.repeat(81)+': too long to be a name'}),{business:null,business_source:null});
assert.deepEqual(pageOneBusiness({department_scope:'Customer support at Brightwell Home Goods, an online kitchenware retailer with 140 staff'}),{business:'Brightwell Home Goods',business_source:'department_scope answer'});
assert.deepEqual(pageOneBusiness({initiative_scope:'AI enablement at Meridian Regional Health Partners (non-clinical only): a 2,800-person outpatient network'}),{business:'Meridian Regional Health Partners',business_source:'initiative_scope answer'});
assert.deepEqual(pageOneBusiness({venture_1:'Loop Labs: weekly metrics roll-up and investor update'}),{business:'Loop Labs',business_source:'venture_1 answer'});
assert.deepEqual(pageOneBusiness({profile:'Director of Operations at Northwind Logistics; overseeing 40 staff'}),{business:'Northwind Logistics',business_source:'profile answer'});
// Align intake evidence across all sections (including 30/60/90 roadmap) on wrong key, capitalization, or trailing period.
{const ans={...multiAnswersFixture,constraints:'no tool may write to Stripe',team:'the COO approves anything sent to investors'};
 const secs={'30/60/90 roadmap':[{fact_key:'goals',fact_quote:'No tool may write to Stripe.'},{fact_key:'constraints',fact_quote:'The COO approves anything sent to investors'}]};
 alignIntakeEvidence(secs,ans);
 assert.deepEqual(secs['30/60/90 roadmap'][0],{fact_key:'constraints',fact_quote:'no tool may write to Stripe'});
 assert.deepEqual(secs['30/60/90 roadmap'][1],{fact_key:'team',fact_quote:'the COO approves anything sent to investors'});}
// P2 page 1 equals Financial scenarios and the sections; any drift is refused by name.
{const money=id=>({...multiAnswersFixture,...Object.fromEntries(Object.entries(profileAnswers(profileById(id))).filter(([k])=>k.startsWith('finance_')))});
 const a=money('buyer-owner'),d=structureFixtureV3(a,{n:4});const p=pageOneFigures(a,d.sections,{preparedFor:'Acme LLC'});
 assert.equal(p.first_monday,d.sections['Executive summary'][0].first_monday);assert.equal(p.business,'Acme LLC');
 const block=attachFinancialModel(renderStructure(d),a,{draft:true});
 assert.deepEqual(pageOneIssues(p,block,d.sections),[]);assert.equal(assertPageOne(p,block,d.sections),p);
 const off=(edit,pattern)=>{const q=structuredClone(p);edit(q);assert.throws(()=>assertPageOne(q,block,d.sections),pattern);};
 off(q=>{q.hours_month+=1;},/hours_month/);off(q=>{q.value_month_usd+=5;},/value_month_usd/);off(q=>{q.new_cost_month_usd=20;},/new_cost_month_usd/);
 off(q=>{q.payback_weeks=12;},/payback_weeks/);off(q=>{q.top=[q.top[1],q.top[0],q.top[2]];},/top workflows W2,W1,W3 are not W1,W2,W3/);
 off(q=>{q.first_monday='On Monday, start.';},/first_monday/);
 assert.deepEqual(pageOneIssues(p,'no base case here',d.sections),['Costs and capacity has no base case to match page 1 against']);
 assert.deepEqual(pageOneIssues(null,block,d.sections),['page 1 figures missing']);
 const m=calculateFinancialModel(withPlanFromSections(a,d.sections));assert.equal(m.status,'ready');}
// P3 page 1 is checked in the production admission path (validateAssessmentQuality, the call every draft, repair and
// publication goes through): a page 1 that differs from Financial scenarios is refused under the section that feeds the
// figure, so the one repair (which rewrites the sections the refusal names) can act on it.
{const money=id=>({...multiAnswersFixture,...Object.fromEntries(Object.entries(profileAnswers(profileById(id))).filter(([k])=>k.startsWith('finance_')))});
 for(const id of ['buyer-solo','buyer-owner','buyer-multi-venture','buyer-functional','buyer-ai-leader']){const a=money(id),d=structureFixtureV3(a,{n:3});
  assert.notEqual(pageOneFigures(a,d.sections),null,id+' has page-1 figures, so the check runs');admit(d,a);}
 const a=money('buyer-owner'),d=structureFixtureV3(a,{n:4}),checked=parseStructure(JSON.stringify(d),a,{version:5});
 const drift=edit=>(answers,sections)=>{const p=pageOneFigures(answers,sections);edit(p);return p;};
 const refusedAs=(edit,section,pattern)=>assert.throws(()=>validateAssessmentQuality(checked,a,[],502,{pageOne:drift(edit)}),e=>{
  assert.match(e.message,new RegExp('^Assessment QA CROSS_SECTION_CONFLICT: .*'+section));assert.equal(e.status,502);
  assert.ok(e.findings.some(f=>f.section===section&&pattern.test(f.issue)),JSON.stringify(e.findings));return true;});
 refusedAs(p=>{p.value_month_usd+=5;},'Prioritized opportunities',/^Page 1 differs from Costs and capacity: value_month_usd/);
 refusedAs(p=>{p.hours_month+=1;},'Prioritized opportunities',/hours_month/);
 // Waived after its tries, the conflict is dropped like every other refusal (paid run 3e81cc9, 20 Dec 2026: this throw
 // skipped the waiver list and held a paid AI-leader Blueprint on one untraced cost figure). Proven red on main.
 {const msg='Assessment QA CROSS_SECTION_CONFLICT: Prioritized opportunities. Correct the indicated field and retry.';
  const r=withWaived([msg],()=>validateAssessmentQuality(checked,a,[],502,{pageOne:drift(p=>{p.value_month_usd+=5;})}));
  assert.ok(r.value&&r.hits.includes(msg),'a waived cross-section conflict admits the draft and is recorded as a hit');}
 refusedAs(p=>{p.new_cost_month_usd+=20;},'Cost assumptions',/new_cost_month_usd/);
 refusedAs(p=>{p.payback_weeks=12;},'Cost assumptions',/payback_weeks/);
 refusedAs(p=>{p.top.reverse();},'Prioritized opportunities',/top workflows/);
 refusedAs(p=>{p.first_monday='On Monday, start.';},'Executive summary',/first_monday/);
 // Incomplete figures: page 1 prints no numbers, so there is nothing to match and the draft is admitted.
 assert.equal(validateAssessmentQuality(checked,a,[],502,{pageOne:()=>null}).version,5);
 const bare=structureFixtureV3(multiAnswersFixture,{n:4});assert.equal(pageOneFigures(multiAnswersFixture,bare.sections),null);admit(bare,multiAnswersFixture);}
// R1 reference sections (her bar 6 Dec 2026, "Shorter and denser beats longer"): the writer is told the ~550-650 word
// target (the prompt already lists every minimum from DEPTH), and a workflow whose reference fields are one or two short
// sentences (the lengths below, about 400 words a workflow with Security and permissions) is admitted, not refused.
{assert.ok(structurePrompt().includes('one or two sentences per field; say each fact once; never restate a fact printed in another section; together they run about '+REFERENCE_WORDS+' words per workflow'));
 const CONCISE={'Architecture':{components:70,data_flow:90,access_boundary:70,failure_path:50},'Automation inventory':{trigger:30,automation:70,human_gate:50,fallback:40},
  'Workflow inventory':{inputs:35,outputs:35,unknowns:35},'AI workforce blueprint':{duties:70,permissions:50,prohibited_actions:60,escalation:50},
  'Build specifications':{steps:160,acceptance:60,failure_path:50,rollback:50},'Implementation options':{scope:90,exclusion:50},'Technology alternatives':{tradeoff:90},
  'Acceptance and rollback':{test:50,expected:50,failure_action:40,rollback:50}};
 assert.deepEqual(Object.keys(CONCISE),REFERENCE.filter(h=>h!=='Security and permissions'),'every reference section but Security and permissions is cut');
 const a=multiAnswersFixture,d=structureFixtureV3(a,{n:4});
 for(const [h,fields] of Object.entries(CONCISE))for(const r of d.sections[h])for(const [k,n] of Object.entries(fields)){const t=r[k].slice(0,n).replace(/\s$/,'.');assert.equal(t.length,n,h+' / '+k+' fixture is long enough to cut');r[k]=t;}
 admit(d,a);}

// M1 the money check: paid TEST p3 functional on 12b7acb (6 Dec 2026) lost $2.70 when these two real fields were read
// as financial claims. Verbatim from the draft (attempts/on-12b7acb/p3-buyer-functional, call 1).
const P3_OUTCOME='Your 16 agents get order-status and returns tickets tagged, routed and drafted for them, so first replies move from about 9 hours toward your 2-hour goal. CSAT and tickets resolved without an agent should rise, and the COO receives a weekly report you check rather than build.';
const P3_EFFORT='Low to medium: map dashboard fields once, save the summary prompt in the approved tool, and run four weeks side by side against the manual report.';
{const a=family('functional');
 const put=(outcome,effort,answers=a)=>{const d=structureFixtureV3(answers,{n:4});if(outcome)d.sections['Executive summary'][0].outcome=outcome;if(effort)d.sections['Prioritized opportunities'][3].effort=effort;return d;};
 admit(put(P3_OUTCOME,P3_EFFORT),a);
 // Still refused: a real savings or returns claim beside the same words.
 refused(put('Your agents save USD 100 a week on returns tickets and first replies move from about 9 hours toward your 2-hour goal. The COO receives a weekly report you check rather than build.'),a,/UNSUPPORTED_FINANCIAL_CLAIM/,'saves USD 100 is a savings claim');
 refused(put('Returns of 20% on the support spend within four weeks of the pilot, measured on the weekly report. The COO receives a weekly report you check rather than build.'),a,/UNSUPPORTED_FINANCIAL_CLAIM/,'returns of 20%');
 refused(put(null,'Low: it saves 4 hours and USD 300 a month once the summary prompt runs every week for the team lead.'),a,/UNSUPPORTED_FINANCIAL_CLAIM/,'saves USD 300 a month');
 // The buyer's own approval threshold, repeated from the intake, is their policy; an amount they never gave is not.
 const t={...a,constraints:'Every refund over USD 100 stays with a team lead'};assert.deepEqual([...buyerLimits(t).keys()],['100']);assert.deepEqual(buyerLimits(t).get('100'),[{type:'buyer_limit',field:'constraints',quote:'Every refund over USD 100 stays with a team lead'}]);
 const line='Refunds over USD 100 go to the team lead group before any reply is sent, and every draft stays unsent until a lead checks it in the shared review queue that morning.';
 admit(put(line,null,t),t);refused(put(line,null,a),a,/UNSUPPORTED_FINANCIAL_CLAIM/,'a threshold the intake never gave');
 refused(put(line.replace('USD 100','USD 250'),null,t),t,/UNSUPPORTED_FINANCIAL_CLAIM/,'a different amount than the intake threshold');
 assert.deepEqual(limitUses(put(line,null,t).sections,t).flatMap(u=>u.places.map(p=>p.section)),['Executive summary'],'the repeated limit is listed for the review with its source');}

// S1 report size (6 Dec 2026): the version 4 fields have ceilings sized against REPORT_MAX, and a draft past DRAFT_MAX is
// refused with a reason that names the finishing sections (so the one repair shortens them), never at the database.
{const fillTo=(v,max,more)=>{let t=v;while(t.length+more.length<=max)t+=more;return t;};
 const a=listedAnswersFixture(WORKFLOW_MAX),d=structureFixtureV3(a,{n:WORKFLOW_MAX});admit(d,a);
 assert.ok(DRAFT_MAX<REPORT_MAX&&DRAFT_MAX>=REPORT_MAX-10000);
 const big=structuredClone(d);for(const r of big.sections[SITUATION])r.body=fillTo(r.body,fieldMax(SITUATION,'body'),' Checked by the studio owner each week.');
 for(const h of Object.keys(V4_ONLY))for(const r of big.sections[h])for(const k of V4_ONLY[h])r[k]=fillTo(r[k],fieldMax(h,k),' The studio owner records the result in the review tab.');
 const filler=' The studio owner confirms each row against the approved project sheet before the weekly review.';
 for(const s of schema.filter(s=>s.min&&!['Executive summary'].includes(s.heading)))for(const r of big.sections[s.heading]||[])r.unknowns_or_assumptions=fillTo(r.unknowns_or_assumptions,600,filler);
 for(const r of big.sections['Build specifications'])r.steps=fillTo(r.steps,fieldMax('Build specifications','steps'),' Record the result in the review tab.');
 for(const r of big.sections['Implementation options'])r.tradeoff=fillTo(r.tradeoff,fieldMax('Implementation options','tradeoff'),' The owner weighs this in the weekly review.');
 const size=renderStructure(big).length;assert.ok(size>DRAFT_MAX,'the oversized fixture really is past DRAFT_MAX ('+size+')');
 assert.throws(()=>parseStructure(JSON.stringify(big),a,{version:5}),e=>/^Structured assessment: Report too long: \d+ characters, at most \d+\. Shorten Finished work, For your situation and First five weeks/.test(e.message)&&/^[\w .:\/,()-]{1,200}$/.test(e.message.replace(/\.$/,'')),'refused with a named, repairable reason');}

console.log('Blueprint elevation (v4): family records, Finished work order, five weeks, dated data rules, voice refusals + repair, page 1 = Financial scenarios, p3 money wording admitted and real claims refused, report size guard.');
