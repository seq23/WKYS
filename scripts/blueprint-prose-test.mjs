// Decide first, step 2 (her go, 11 Dec 2026: "go on the decide-first rebuild"): the writer only describes the approved
// plan; code checks every number, product and owner the prose states, strips internal lines, inserts the fixed safety,
// consent and tax text and the estimate label, and a held plan is replanned, never shown. One pass and one fail per check.
import assert from 'node:assert/strict';
import {approvedFacts,proseFindings,finishProse,numberFindings,productFindings,ownerFindings,internalFindings,fixedTextFindings,emergencyReplyFindings,ESTIMATE_MINUTES,PLAN_RULE} from '../server/blueprint-prose.mjs';
import {EMERGENCY_LINE,TEXT_CONSENT_LINE,TAX_LINE,computePlan} from '../server/blueprint-plan.mjs';
import {writeBlueprint,planFixBudget} from '../server/blueprint-writer.mjs';
import {approvedPlan} from '../server/automation.mjs';
import {AssessmentJobError} from '../server/assessment-jobs.mjs';
import {structureFixtureV3,multiAnswersFixture,fixtureApproved,writerReply} from './assessment-structure-fixture.mjs';

const today='2026-12-11',answers=multiAnswersFixture,doc=structureFixtureV3(answers,{n:3}),base=fixtureApproved(doc,answers,today);
const rec=(section,fields)=>({[section]:[{workflow_id:'W1',...fields}]});
const recompute=plan=>({plan,computed:computePlan(plan,answers,[],today)});

// The one context: each workflow's computed hours, its estimate label and the setup formula, from code.
{const f=approvedFacts(base.plan,base.computed);assert.deepEqual(f.workflows.map(w=>w.id),['W1','W2','W3']);
 assert.equal(f.workflows[0].net_hours_week,base.computed.workflows[0].net_hours_week);assert.equal(f.workflows[0].hours_label,ESTIMATE_MINUTES,'estimated minutes are labelled');
 assert.equal(f.calendar.day_1,'Monday 14 December 2026');assert.match(PLAN_RULE,/you only describe it/);}

// Numbers: a figure the plan, its computations and the buyer's answers never state is a finding; the plan's own figure,
// its yearly form and an "about" rounding pass; sample fields (a prompt's example totals) are not plan claims.
{const net=base.computed.workflows[0].net_hours_week;
 const bad=numberFindings(rec('Prioritized opportunities',{baseline:'This frees 37 hours a week and saves $4,100 a month.'}),{...base,answers,evidence:[]});
 assert.equal(bad.length,2);assert.ok(bad.some(f=>/states "37 hours"/.test(f.issue))&&bad.some(f=>/"\$4,100"/.test(f.issue)));
 assert.deepEqual(numberFindings(rec('Prioritized opportunities',{baseline:`This frees ${net} hours a week, about ${Math.round(net*52)} hours a year.`}),{...base,answers,evidence:[]}),[]);
 assert.deepEqual(numberFindings(rec('Finished work',{prompt:'Total the rows; the example invoice is $999.'}),{...base,answers,evidence:[]}),[],'a sample field is not a plan claim');}

// Products: a catalog product the plan, the answers, the evidence and the candidates never name is a finding.
{const ctx={...base,answers,evidence:[]};
 assert.match(productFindings(rec('Architecture',{components:'A Zapier zap moves the rows.'}),ctx)[0].issue,/names Zapier, which is not a tool in the approved plan/);
 assert.deepEqual(productFindings(rec('Architecture',{components:'A Zapier zap moves the rows.'}),{...ctx,evidence:[{id:'E1',product:'Zapier'}]}),[],'an evidence product may be named');
 assert.deepEqual(productFindings(rec('Architecture',{components:'A Zapier zap moves the rows.'}),{...ctx,named:[[{product:'Zapier'}]]}),[],'a supplied candidate may be named');
 assert.deepEqual(productFindings(rec('Architecture',{components:'Rows move in Google Sheets.'}),ctx),[],'the buyer\'s own tools pass');
 assert.deepEqual(productFindings(rec('Current technology',{unknowns_or_assumptions:'It is unknown whether they use Google Workspace.'}),ctx),[],'an open question may name a product to check');
 assert.deepEqual(productFindings(rec('Architecture',{components:'Make a copy of the sheet first.'}),ctx),[],'an ordinary word is no product');}

// Owners: an owner the plan never gives work to is a finding; a plan role passes; an empty owner is admission's.
{assert.match(ownerFindings(rec('Prioritized opportunities',{owner:'Marketing intern'}),base)[0].issue,/"Marketing intern" is not a role the approved plan gives work to/);
 assert.deepEqual(ownerFindings(rec('Prioritized opportunities',{owner:'Studio owner'}),base),[]);
 assert.deepEqual(ownerFindings(rec('Prioritized opportunities',{owner:''}),base),[]);}

// Internal lines: CHECK:, Facts used and bracketed evidence tags are findings, and code strips them before a buyer sees them.
{for(const t of ['Send it Monday. CHECK: hours agree with W2.','Facts used: E1, E2.','The seat costs USD 25 (E1).'])assert.equal(internalFindings(rec('Executive summary',{outcome:t})).length,1,t);
 assert.deepEqual(internalFindings(rec('Executive summary',{outcome:'Send it Monday, E1: price line.'})),[]);
 const out=finishProse(rec('Executive summary',{outcome:'Send it Monday. CHECK: hours agree with W2. The seat costs USD 25 (E1).'}),base);
 assert.equal(out['Executive summary'][0].outcome,'Send it Monday. The seat costs USD 25.');assert.deepEqual(internalFindings(out),[]);}

// Fixed text: code opens an emergency workflow's customer reply with the emergency line, ends a texted reply with the
// opt-out line and adds the tax line; before it does, the check names each missing line.
{const plan=structuredClone(base.plan);Object.assign(plan.workflows[0],{customer_facing:true,emergency_risk:true,texts_customers:true,tax_flag:true});const ap=recompute(plan);
 const reply=rec('Finished work',{deliverable:'Hi [first name], thanks for your message about [problem].',expected_output:'Hi Sam, thanks for your message about the furnace.'});
 assert.equal(fixedTextFindings(reply,ap).length,3,'emergency, opt-out and tax lines missing');
 const done=finishProse(reply,ap),r=done['Finished work'][0];
 assert.ok(r.deliverable.startsWith(EMERGENCY_LINE)&&r.expected_output.startsWith(EMERGENCY_LINE),'the emergency line opens the reply');
 assert.ok(r.deliverable.endsWith(TEXT_CONSENT_LINE)&&r.expected_output.includes(TAX_LINE));assert.deepEqual(fixedTextFindings(done,ap),[]);
 assert.deepEqual(fixedTextFindings(reply,base),[],'no fixed text where the plan calls for none');}

// Estimate label and hours: hours a week come from the computed plan; a workflow built on estimated minutes is labelled,
// a workflow whose volume and minutes the buyer stated is not.
{const plan=structuredClone(base.plan);Object.assign(plan.workflows[1],{volume:{count:6,per:'week',source:'stated',quote:'Weekly invoice preparation'},minutes_per_item:{value:30,source:'stated',quote:'Weekly invoice preparation'}});const ap=recompute(plan);
 const opp=doc.sections['Prioritized opportunities'].map(r=>({...r,hours_week:'99'}));
 const out=finishProse({'Prioritized opportunities':opp},ap)['Prioritized opportunities'];
 assert.deepEqual(out.map(r=>r.hours_week),ap.computed.workflows.map(c=>String(c.net_hours_week)),'hours a week are the computed ones');
 assert.ok(out[0].baseline.startsWith(ESTIMATE_MINUTES+':'),'estimated: labelled');assert.ok(!out[1].baseline.startsWith(ESTIMATE_MINUTES),'stated: no label');}

// A workflow measured in week 1 (replayed multi-venture, 11 Dec 2026: refused for hours_week "0"): it adds nothing to
// the totals, and shows the estimate from its own estimated count, labelled, never 0.
{const plan=structuredClone(base.plan);Object.assign(plan.workflows[2],{volume:{count:10,per:'week',source:'measure_week1'},minutes_per_item:{value:30,source:'estimate'}});
 plan.workflows[2].steps=[{...plan.workflows[2].steps[0],removes_minutes_per_item:30}];const ap=recompute(plan),c=ap.computed.workflows[2];
 assert.equal(c.net_hours_week,null);assert.equal(c.estimate_hours_week,5);assert.equal(ap.computed.totals.net_hours_week,base.computed.workflows[0].net_hours_week+base.computed.workflows[1].net_hours_week,'the estimate stays out of the totals');
 const out=finishProse({'Prioritized opportunities':doc.sections['Prioritized opportunities']},ap)['Prioritized opportunities'][2];
 assert.equal(out.hours_week,'5');assert.ok(out.baseline.startsWith(ESTIMATE_MINUTES+':'));}

// Emergency reply: the HVAC owner's saved night reply (b4cdbc9 p2) offered visit slots and a call-back number under the
// emergency line; it is a finding naming each offer. A safety-only reply passes.
{const plan=structuredClone(base.plan);Object.assign(plan.workflows[0],{customer_facing:true,emergency_risk:true});const ap=recompute(plan);
 const night=EMERGENCY_LINE+' Hi Sam, this is Dana at Cypress Air Comfort. We can have a technician out Tue 5 Jan 8:00-10:00 or Tue 5 Jan 13:00-15:00. Reply 1 or 2 and I will confirm your visit. If you have no heat, call us at [main number].';
 const f=emergencyReplyFindings(rec('Finished work',{deliverable:night,expected_output:night}),ap);
 assert.equal(f.length,2);assert.match(f[0].issue,/an appointment time, a booking slot, a call-back or voicemail/);
 for(const [what,t] of [['a booking link','Book at https://example.com/book.'],['a call-back or voicemail','Leave a voicemail and we will call you back.'],['a booking slot','We have an appointment slot tomorrow.'],['an appointment time','A technician can come at 9am.']])
  assert.match(emergencyReplyFindings(rec('Finished work',{deliverable:EMERGENCY_LINE+' '+t,expected_output:EMERGENCY_LINE}),ap)[0]?.issue||'',new RegExp(what),what);
 const safe=EMERGENCY_LINE+' Hi Sam, we have your message about the furnace; our on-call technician reads every message tonight and replies here.';
 assert.deepEqual(emergencyReplyFindings(rec('Finished work',{deliverable:safe,expected_output:safe}),ap),[]);
 assert.deepEqual(emergencyReplyFindings(rec('Finished work',{deliverable:night,expected_output:night}),base),[],'no emergency risk in the plan: not read');
 // It rides in proseFindings, so the writer is sent back and the review rounds carry it.
 assert.ok(proseFindings(rec('Finished work',{deliverable:night,expected_output:night}),{...ap,answers,today}).some(x=>/safety only/.test(x.issue)));}

// proseFindings: one finding per section, named as a code check of the approved plan; no plan, no findings.
{const f=proseFindings(rec('Prioritized opportunities',{owner:'Marketing intern',baseline:'Frees 37 hours a week.'}),{...base,answers,today});
 assert.equal(f.length,1);assert.match(f[0].issue,/^Approved plan \(code check\): /);assert.match(f[0].issue,/Marketing intern/);assert.match(f[0].issue,/37 hours/);
 assert.deepEqual(proseFindings(rec('Prioritized opportunities',{owner:'Marketing intern'}),{answers,today}),[]);}

// The writer: a call whose prose departs from the plan is sent back once, told the finding, while the budget lasts;
// past it the call is kept and the findings ride out for the review rounds.
const departs=d=>{const x=structuredClone(d);x.sections['Executive summary'][0].outcome+=' It frees 37 hours a week.';return x;};
{const calls=[];const out=await writeBlueprint(async(m,purpose)=>{calls.push([m,purpose]);const sys=m.filter(x=>x.role==='system').map(x=>x.content).join('\n');return writerReply(/departs from the approved plan/.test(sys)?doc:departs(doc),m);},' R',JSON.stringify({answers}),{left:1},{retryDelayMs:0,today,approved:base});
 const rewrite=calls.filter(([,p])=>p==='repair');assert.equal(rewrite.length,1);assert.match(rewrite[0][0].at(-1).content,/states "37 hours"/);
 assert.equal(out.repairs,1);assert.doesNotMatch(out.raw,/37 hours/);assert.deepEqual(out.findings,[]);}
{const calls=[];const out=await writeBlueprint(async(m,purpose)=>{calls.push(purpose);return writerReply(departs(doc),m);},' R',JSON.stringify({answers}),{left:0},{retryDelayMs:0,today,approved:base});
 assert.ok(!calls.includes('repair'),'no budget: no rewrite');assert.match(out.raw,/37 hours/);assert.ok(out.findings.some(f=>/37 hours/.test(f.issue)),'the findings ride out');}

// PLAN_HELD: a plan still held after its fix calls is never written or shown: the attempt ends PLAN_HELD (retryable),
// the held plan is not saved, and no writer call is made. The fix calls are what the writer leaves (planFixBudget).
{const held=structuredClone(base.plan);held.workflows[0].autonomous_sends=[{what:'invoice email',audience:'clients'}];held.limits=[{quote:'Never send an invoice without approval',kind:'never_auto_send',audience:'clients'}];
 const purposes=[],puts=[],saved={get:()=>null,put:async(k,v)=>puts.push(k)};
 const err=await approvedPlan(async(m,purpose)=>{purposes.push(purpose);return JSON.stringify(held);},answers,[],saved,today).then(()=>null,e=>e);
 assert.ok(err instanceof AssessmentJobError&&err.code==='PLAN_HELD'&&err.retryable===true,'held: retryable PLAN_HELD');
 assert.ok(err.findings.length&&err.findings.every(f=>/breaks the buyer's limit/.test(f.issue)),'the hold reason travels for the founder log');
 assert.equal(err.report,'','nothing written to show');assert.deepEqual(puts,[],'a held plan is never saved for a later attempt');
 assert.deepEqual(purposes,['generation',...Array(planFixBudget(held)).fill('generation_part')],'one plan call and the fix calls the writer leaves, nothing else');
 const ok=await approvedPlan(async()=>JSON.stringify(base.plan),answers,[],saved,today);assert.deepEqual(puts,['plan']);assert.equal(ok.plan.workflows.length,3);}

console.log('blueprint-prose-test: ok (numbers, products, owners, internal lines, fixed text, estimate label, emergency reply, writer rewrite, PLAN_HELD never shown)');
