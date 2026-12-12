// Decide first, step 2 (her go, 11 Dec 2026: "go on the decide-first rebuild"): the writer only describes the approved
// plan; code checks every number, product and owner the prose states, strips internal lines, inserts the fixed safety,
// consent and tax text and the estimate label, and a held plan is replanned, never shown. One pass and one fail per check.
import assert from 'node:assert/strict';
import {moneyFindings,countFindings,firstWeeks,accountableOwners,costFields,approvedFacts,proseFindings,finishProse,numberFindings,productFindings,ownerFindings,internalFindings,fixedTextFindings,emergencyReplyFindings,ESTIMATE_MINUTES,PLAN_RULE} from '../server/blueprint-prose.mjs';
import {planDateFindings} from '../server/plan-facts.mjs';
import {EMERGENCY_LINE,TEXT_CONSENT_LINE,TAX_LINE,computePlan} from '../server/blueprint-plan.mjs';
import {writeBlueprint,planFixBudget} from '../server/blueprint-writer.mjs';
import {approvedPlan} from '../server/automation.mjs';
import {AssessmentJobError} from '../server/assessment-jobs.mjs';
import {costFieldIssue} from '../server/assessment-financial.mjs';
import {consistencyIssues} from '../server/blueprint-consistency.mjs';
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


// Accountable owner (replay of PE, functional and technology on 48fdca4, 11 Dec 2026: W3's owner differed between
// sections): code decides one owner per workflow from the plan and writes it into the three sections the cross-section
// check compares; the role held by the fewest people answers for it (the lead, not the 16 agents); team_roles lists the
// plan's roles so every owner field is one of them.
{const plan=structuredClone(base.plan);plan.people=[{role:'agent',count:16,hours_week:40},{role:'support lead',count:1,hours_week:40},{role:'department lead',count:1,hours_week:40}];
 plan.workflows[0].steps=[{id:'S1',owner_role:'agent',removes_minutes_per_item:30},{id:'S2',owner_role:'support lead',removes_minutes_per_item:5}];
 plan.workflows[1].steps=[{id:'S1',owner_role:'support lead',removes_minutes_per_item:5},{id:'S2',owner_role:'department lead',removes_minutes_per_item:20}];
 plan.workflows[2].steps=[{id:'S1',owner_role:'Google Drive',removes_minutes_per_item:30}];plan.workflows[2].approvals=[{approver_role:'department lead and CFO'}];
 const ap=recompute(plan),o=accountableOwners(plan);
 assert.equal(o.get('W1'),'support lead','the lead answers for it, not the 16 agents');assert.equal(o.get('W2'),'department lead','equal headcount: the most minutes removed');assert.equal(o.get('W3'),'department lead','a tool is no owner: the approver named in the plan');
 const three=h=>({[h]:['W1','W2','W3'].map((id,i)=>({workflow_id:id,owner:['agent','Support Lead','CFO'][i]}))});
 const sections={...three('Prioritized opportunities'),...three('Build specifications'),...three('Acceptance and rollback'),'Executive summary':[{team_roles:'agent'}],'Ownership transfer':[{workflow_id:'W1',owner:'The support lead with the agents'}]};
 const done=finishProse(sections,ap);
 for(const id of ['W1','W2','W3'])assert.equal(new Set(['Prioritized opportunities','Build specifications','Acceptance and rollback'].map(h=>done[h].find(r=>r.workflow_id===id).owner)).size,1,id+' has one owner in every section');
 assert.equal(done['Ownership transfer'][0].owner,'support lead','another owner field takes the plan role it names');
 assert.deepEqual(consistencyIssues(done),[],'every owner field is exactly one team_roles name');
 assert.ok(consistencyIssues(sections).length,'the same sections as the writer left them fail the check');}

// Cost fields (replay of division on 48fdca4: setup_cost in the wrong shape after its repair): code writes both from the
// computed plan in the one admitted shape; a shared product is priced once at its largest seat count, in its first
// workflow; an annual-only line or a quote carries its band; setup is None with the build-hours formula.
{const evidence=[{id:'E1',product:'Claude Team',price_lines:['Claude Team standard seat on the annual plan: USD 25 per seat per month']},{id:'E2',product:'Otter',price_lines:['Otter Business: USD 240 per user per year, invoiced monthly']}];
 const tool=(product,id,line,seats,extra={})=>({product,plan:'',already_owned:false,evidence_id:id,price_line:line,seats,workspace_members:0,runs_per_item:1,quote_band_usd_month:[0,0],...extra});
 const plan=structuredClone(base.plan);plan.workflows[0].tools=[{product:'Gmail',already_owned:true},tool('Claude Team','E1',evidence[0].price_lines[0],2)];
 plan.workflows[1].tools=[tool('Claude Team','E1',evidence[0].price_lines[0],3),tool('Otter','E2',evidence[1].price_lines[0],1)];
 plan.workflows[2].tools=[tool('Zendesk AI','',null,0,{evidence_id:null,quote_band_usd_month:[100,300]})];plan.workflows[0].build_hours=[{role:'operations manager',hours:10}];
 const computed=computePlan(plan,{...answers,finance_hourly_value_usd:'50'},evidence,today),c=costFields(plan,computed);
 assert.match(c.get('W1').recurring_cost,/^USD 75 a month: Claude Team, 3 seats at the listed price, source E1$/,'priced once, at its largest seat count');
 assert.match(c.get('W2').recurring_cost,/^Quote needed: Otter .*\(planning band USD 20–20 a month\)$/,'an annual-only price is a banded quote, never a refused USD');
 assert.match(c.get('W3').recurring_cost,/^Quote needed: Zendesk AI .*\(planning band USD 100–300 a month\)$/);
 const rate=computed.rate;assert.ok(rate>0);assert.equal(c.get('W1').setup_cost,`None: nothing is bought up front; the build is your own team's time, 10 build hours x USD ${rate} an hour = USD ${(10*rate).toLocaleString('en-US')}`);
 for(const [id,f] of c){assert.equal(costFieldIssue(f.setup_cost,'setup_cost'),null,id);assert.equal(costFieldIssue(f.recurring_cost,'recurring_cost'),null,id);}
 const bad={'Cost assumptions':['W1','W2','W3'].map(id=>({workflow_id:id,setup_cost:'USD 500 setup',recurring_cost:'about USD 75'}))};
 assert.ok(costFieldIssue(bad['Cost assumptions'][0].setup_cost,'setup_cost'),'the writer\'s field fails the shape');
 const done=finishProse(bad,{plan,computed});for(const r of done['Cost assumptions'])assert.deepEqual({setup_cost:r.setup_cost,recurring_cost:r.recurring_cost},c.get(r.workflow_id),'code writes the computed fields');
 assert.deepEqual(approvedFacts(plan,computed).workflows[0].cost_fields,c.get('W1'),'the writer is given the same fields');}


// Two false alarms from the replay of champion on 48fdca4 (11 Dec 2026): the sum of the plan's own approval hours is a
// plan figure, and a Current technology gap may name what the buyer does not have; any other figure, and the same product
// named in another field, are still findings.
{const plan=structuredClone(base.plan);plan.workflows[1].approvals=[{approver_role:'studio owner',hours:0.5},{approver_role:'operations manager',hours:0.25}];plan.workflows[1].build_hours=[{role:'operations manager',hours:2,week:1}];
 const ctx={plan,computed:computePlan(plan,answers,[],today),answers,evidence:[]},opp=t=>({'Prioritized opportunities':[{workflow_id:'W2',effort:t}]});
 assert.deepEqual(numberFindings(opp('About 2 setup hours plus 0.75 hours of approvals.'),ctx),[],'the approval hours sum is the plan\'s');
 assert.equal(numberFindings(opp('About 2 setup hours plus 0.95 hours of approvals.'),ctx).length,1,'a sum the plan does not hold is a finding');
 const gap='Whether your tenant offers Microsoft 365 Copilot is for IT to confirm; until then the plan uses the tools you have.';
 assert.deepEqual(productFindings({'Current technology':[{tool:'Excel',use:'Bids',gap}]},ctx),[],'a gap may name what the buyer lacks');
 assert.ok(productFindings({'Current technology':[{tool:'Excel',use:'Bids with Microsoft 365 Copilot drafting',gap:'none'}]},ctx).some(f=>/names Microsoft 365 Copilot,/.test(f.issue)),'the same product in another field is a finding');}


// First five weeks (replay of solo on 48fdca4: not exactly 5 records, week 1 to 5 in order): code builds the five week
// records from the plan; the model's actions are kept for the weeks it wrote; a week it skipped is written from the plan.
{const plan=structuredClone(base.plan);plan.workflows[0].build_hours=[{role:'operations manager',hours:2,week:1},{role:'studio owner',hours:0.5,week:1}];plan.workflows[1].build_hours=[{role:'studio owner',hours:1.5,week:3}];
 plan.workflows[1].steps=[{id:'S1',owner_role:'studio owner',action:'set up the invoice template',build_week:3,removes_minutes_per_item:60}];
 const row=(week,actions,hours='3')=>({week,actions,hours,owner:'Studio Owner',fact_key:'k',fact_quote:'q',unknowns_or_assumptions:'u'});
 const model=[row('1','Time five invoices by hand.'),row('2','Draft the first prompt.'),row('2','A second week 2.'),row('5','Review the month.'),row('4','Run it live.','x')];
 const weeks=firstWeeks(model,plan);
 assert.deepEqual(weeks.map(w=>w.week),['1','2','3','4','5'],'exactly five weeks in order');
 assert.equal(weeks[0].actions,'Time five invoices by hand.');assert.equal(weeks[0].hours,'2.5','week 1 hours are the plan\'s build hours that week');assert.equal(weeks[0].owner,'operations manager','the role with the most build hours that week');
 assert.match(weeks[2].actions,/W2 .*set up the invoice template/,'a skipped week is written from the plan');assert.equal(weeks[2].hours,'1.5');
 assert.equal(weeks[1].hours,'3','a week with no build hours keeps the model\'s own plain number');assert.equal(weeks[3].actions,'Run it live.');
 const sections=finishProse({'First five weeks':model},recompute(plan));assert.deepEqual(sections['First five weeks'].map(w=>w.week),['1','2','3','4','5'],'finishProse writes them');}

// Money: only the cost fields carry money; admission's own financial guard is read first, so the rewrite removes it.
{assert.match(moneyFindings(rec('Cost assumptions',{verification:'Setup is 104 h x $95 = $9,880.'}),{answers})[0].issue,/W1 verification states a money amount/);
 assert.deepEqual(moneyFindings(rec('Cost assumptions',{setup_cost:'None: 104 build hours x USD 95 an hour = USD 9,880',verification:'Confirm the seat count with the vendor before buying.'}),{answers}),[]);}

// Milestones: decided by the plan, dated by code in one by text, written into their week; a count of a milestone's
// unit or a date inside the plan weeks that the plan never gives is a finding.
{const plan=structuredClone(base.plan),who=plan.people[0].role;plan.workflows[0].milestones=[{what:'pilot results signed off',owner_role:who,week:5,count:null,unit:null},{what:'run through the checklist',owner_role:who,week:1,count:1,unit:'closed past RFPs'}];
 const ap=recompute(plan),ms=approvedFacts(ap.plan,ap.computed).workflows[0].milestones,cal=ap.computed.calendar;
 assert.equal(ms[0].by,`by the end of week 5 (week of ${cal.weeks[4].monday})`);assert.match(ms[1].text,/^1 closed past RFPs: run through the checklist, operations manager, by the end of week 1/);
 const weeks=finishProse({'First five weeks':[1,2,3,4,5].map(k=>({week:String(k),actions:'Do this week\'s work and log the time it takes.',hours:'1',owner:who}))},ap)['First five weeks'];
 assert.ok(weeks[4].actions.includes(ms[0].text)&&weeks[0].actions.includes(ms[1].text)&&!/Milestones/.test(weeks[2].actions),'each milestone is written into its own week');
 const ctx={...ap,answers,evidence:[]};
 assert.match(countFindings(rec('30/60/90 roadmap',{action:'Run three past RFPs through the checklist.'}),ctx)[0].issue,/says "three past RFPs"/);
 assert.deepEqual(countFindings(rec('30/60/90 roadmap',{action:'Run 1 closed RFP at about 4 hours per RFP.'}),ctx),[],'the milestone count and an hours-per phrase pass');
 assert.deepEqual(countFindings(rec('Finished work',{prompt:'Here are 9 RFPs.'}),ctx),[],'a sample field is not read');
 assert.deepEqual(countFindings(rec('30/60/90 roadmap',{action:'Day-3 RFP review; 1.5 RFPs a day; week 7 RFPs.'}),ctx),[],'a decimal, a day or week number is no count (solo replay on ad76c63)');
 const pd=v=>planDateFindings(rec('For your situation',{body:v}),{today,answers,sample:new Set(['prompt'])});
 assert.match(pd('The VP signs off by Friday 15 January 2027.')[0].issue,/a date approved_plan never gives/);
 assert.deepEqual(pd(`The VP signs off ${ms[0].by}.`),[],'the milestone by text passes');
 assert.deepEqual(planDateFindings(rec('Finished work',{prompt:'Bid due Friday 15 January 2027.'}),{today,answers,sample:new Set(['prompt'])}),[],'a sample field is not read');}

// Written once: the overview call runs first and every workflow call gets its text; the first prompt library prompt of a
// workflow with Finished work is that Finished work prompt, word for word.
{const order=[];const out=await writeBlueprint(async m=>{const sys=m.filter(x=>x.role==='system').map(x=>x.content).join('\n'),user=JSON.parse(m.find(x=>x.role==='user').content);order.push([/OVERVIEW CALL/.test(sys)?'overview':'part',!!user.overview_written]);return writerReply(doc,m);},' R',JSON.stringify({answers}),{left:0},{retryDelayMs:0,today,approved:base});
 assert.deepEqual(order[0],['overview',false]);assert.ok(order.length>1&&order.slice(1).every(([k,o])=>k==='part'&&o),'every workflow call comes after the overview and gets its text');
 const sec=JSON.parse(out.raw).sections;for(const f of sec['Finished work'])assert.equal(sec['Personalized prompt library'].find(r=>r.workflow_id===f.workflow_id).prompt,f.prompt,'the first library prompt is the Finished work prompt');}

// A week's setup hours are its build and approval hours; its owner is a plan role, never a build role outside them
// (replay of functional on 8d9dac2: an outside build role was written as the week's owner, not in team_roles).
{const plan=structuredClone(base.plan);plan.workflows[0].build_hours=[{role:'outside IT contractor',hours:5,week:2},{role:'studio owner',hours:1,week:2}];plan.workflows[0].approvals=[{what:'purchase',approver_role:'operations manager',limit_quote:'q',hours:0.5,week:2}];
 const w2=firstWeeks([],plan)[1];assert.equal(w2.hours,'6.5','build plus approval hours that week');assert.equal(w2.owner,'studio owner','the plan role with the most hours, never the outside role');
 const ap=recompute(plan);assert.deepEqual(approvedFacts(ap.plan,ap.computed).workflows[0].setup_hours_by_week,{2:6.5});
 const sec=finishProse({'Executive summary':[{team_roles:'x'}],'First five weeks':[]},ap);assert.ok(sec['First five weeks'].every(r=>sec['Executive summary'][0].team_roles.toLowerCase().split('; ').includes(r.owner.toLowerCase())),'every week owner is in team_roles');}

// The overview's First five weeks are rebuilt by code before its record rules are read: four weeks from the model do not
// refuse the call (replay of champion on 8d9dac2), and the Blueprint carries the five weeks code writes.
{const out=await writeBlueprint(async m=>{const sys=m.filter(x=>x.role==='system').map(x=>x.content).join('\n'),r=writerReply(doc,m);if(!/OVERVIEW CALL/.test(sys))return r;const o=JSON.parse(r);o.sections['First five weeks']=o.sections['First five weeks'].slice(0,4);return JSON.stringify(o);},' R',JSON.stringify({answers}),{left:0},{retryDelayMs:0,today,approved:base});
 assert.deepEqual(JSON.parse(out.raw).sections['First five weeks'].map(r=>r.week),['1','2','3','4','5']);}

// cost_per_run: a result shown right after "= " is the sum's own (arithmetic checks it); a price nobody supplied is not.
{const cpr=body=>numberFindings({'For your situation':[{kind:'cost_per_run',body}]},{...base,answers,evidence:[]});
 assert.deepEqual(cpr('1,000 runs x USD 2 = USD 2,000 a month.'),[]);assert.match(cpr('Each run costs USD 0.005.')[0].issue,/states "USD 0.005"/);}

// A week with no setup hours and no plain model hours takes the last week's hours (division replay on ad76c63).
{const plan=structuredClone(base.plan);for(const w of plan.workflows){w.build_hours=[];w.approvals=[];}plan.workflows[0].build_hours=[{role:'studio owner',hours:2,week:1}];
 const wk=firstWeeks([1,2,3,4,5].map(k=>({week:String(k),actions:'a',hours:k===3?'x':'0',owner:'studio owner'})),plan);assert.deepEqual(wk.map(w=>w.hours),['2','2','2','2','2']);}

// A tool priced under an earlier workflow is pointed to by that workflow's name, never its code alone.
{const plan=structuredClone(base.plan),t={product:'Notion',already_owned:false,evidence_id:null,price_line:null,seats:2,workspace_members:0,runs_per_item:1,quote_band_usd_month:[10,20]};plan.workflows[0].tools=[t];plan.workflows[1].tools=[{...t}];
 const ap=recompute(plan),rc=costFields(ap.plan,ap.computed).get('W2').recurring_cost;assert.ok(rc.includes('priced under the '+plan.workflows[0].name+' workflow'),rc);}

console.log('blueprint-prose-test: ok (first five weeks, accountable owner, cost fields, numbers, products, owners, internal lines, fixed text, estimate label, emergency reply, writer rewrite, PLAN_HELD never shown)');
