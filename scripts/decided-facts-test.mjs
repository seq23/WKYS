import {SITUATION_KINDS} from '../server/assessment-structure.mjs';
// Decided once (server/decided-facts.mjs), from the $0 free run of 13 Dec 2026 (0 of 11 passed): the ranking and each
// card's intake row are code's, the shared call's decisions obey the buyer's own data rules, every section is checked
// against them by name, and the mechanical shapes (hours, week labels, internal tags, formatting marks) are built by code.
import {applyFills} from '../server/decided-fills.mjs';
import {repairSections,REVIEW_VERSION,DECIDED_CHECK,reviewRules} from '../server/assessment-review.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planHolidays,decidedHolidays} from '../server/plan-facts.mjs';
import {pasteVerdict,toolDataIssue,CONSUMER_NEVER,nameFindings,DECIDED_RULE,DECISIONS_SHAPE,OUTCOME_RULE,planRuleFindings,messageFindings,textMarker,workflowRanking,ventureScope,dataRules,decidedInput,decisionsIssue,SHEET_RULES,snapHours,decidedFindings,plainHours,weekNumber,cleanText,cleanSections} from '../server/decided-facts.mjs';
import {checkShared,checkFinish,writeBlueprint,assignIntakeRows,sharedSections,sharedPrompt,partPrompt,finishPrompt,growthPrompt,sponsorPrompt,FINISH_SECTIONS} from '../server/blueprint-writer.mjs';
import {editorPrompt,readerPrompt,DESK_READERS} from '../server/blueprint-editor.mjs';
import {structureFixtureV3,answersFixture,multiAnswersFixture} from './assessment-structure-fixture.mjs';
import {structureFindings} from '../server/blueprint-buyer-read.mjs';

const fixture=b=>JSON.parse(readFileSync(new URL(`./fixtures/intake-v2/${b}-v2.json`,import.meta.url),'utf8'));

// 1. What code decides from the answers.
{const r=workflowRanking(fixture('buyer-solo'));
 assert.ok(r.planned.length>=3,'every planned row is ranked');
 assert.deepEqual(r.planned.map(x=>x.workflow_id),r.planned.map((_,i)=>'W'+(i+1)),'W1..Wn in order');
 const ids=fixture('buyer-solo').v2.wf.map(w=>w.id);assert.ok(r.planned.every(x=>ids.includes(x.intake_workflow)),'each W is one of the buyer\'s own rows');
 assert.equal(new Set(r.planned.map(x=>x.intake_workflow)).size,r.planned.length,'no row planned twice');
 assert.ok(r.planned.every(x=>typeof x.hours_week_now==='number'),'the hours the work takes now come from the answers');}
assert.equal(workflowRanking({}),null,'no rows, no ranking');
// The buyer's own number for a workflow travels with its planned row, so code can print it everywhere (27 Dec 2026).
{const a=fixture('buyer-solo'),v=a.v2||a,id=workflowRanking(a).planned[0].intake_workflow;v.wf.find(w=>w.id===id).metric='days to close the books';
 assert.equal(workflowRanking(a).planned[0].metric,'days to close the books');assert.ok(!('metric' in workflowRanking(a).planned[1]),'no number given, none invented');}
{const v=ventureScope(fixture('buyer-multi-venture'));
 assert.deepEqual(v.in_scope,['Loop Labs','Fieldnote']);assert.deepEqual(v.excluded,['Tidewater Capital Partners'],'a listed venture outside the scope is excluded');}
assert.equal(ventureScope(fixture('buyer-solo')),null,'only a multi-venture buyer has ventures');
{const d=dataRules(fixture('buyer-functional'));assert.equal(d.customer_text,'never','company policy (no customer data in AI tools) overrides the approved-tools answer');assert.ok(d.company_policy);}
{const d=dataRules(fixture('buyer-solo'));assert.equal(d.customer_text,'approved','customer records in approved tools only');assert.ok(d.consumer_plans.includes('ChatGPT Plus'));}
{const d=decidedInput(fixture('buyer-owner'));assert.equal(d.setup.week,1);assert.ok(d.setup.hours>0&&/1 to 2 days|2 to 3 days/.test(d.setup.days),'the one setup is the computed step sum');assert.ok(d.data_rules.other_rule,'the buyer\'s own "other" rule rides along');}
assert.deepEqual(decidedInput(answersFixture),{},'a v1 intake carries no decided facts');

// 2. The shared call's decisions.
const ok={c5_approver:'Owner',redaction_rule:'Remove card and bank numbers before pasting.',folder_access_rule:'The five seat holders, confirmed in week 1.',plan_rules:[{topic:'pass bar',rule:'A run passes when all 5 of 5 test rows match.'},{topic:'If a ChatGPT Business, Claude Pro, Coupler.io, Zapier, Notion, HubSpot, Gemini or Google Workspace quote is above what is left',rule:'Buy no seat and keep the step by hand until the next review.'}],workflows:[{workflow_id:'W1',owner:'Owner',approver:'Owner',cutoff:'every Monday by 10:00',canonical_fields:['Client','Date'],canonical_files:['Weekly log'],setup_hours:3,go_live_week:2,baseline_week:1,baseline_how:'The owner times one week by hand in the Weekly log, Minutes column.',hours_now:4,hours_freed:3,client_text_tool:'ChatGPT Business',other_ai_tools:[],output_unit:'one reply per email',aim:{metric:'share of items closed on time',where:'Weekly log, Status column',read_week:8},messages:[],access:[],tool_data:[{tool:'ChatGPT Business',classes:[]}],sheet:{file:'Weekly log',no_date:'Status reads Check and the row stays on the list',no_count:'a blank count reads as 0 and is flagged Missing',recurring:'a done recurring row gets its next due date and stays',closed:'a row marked Delivered leaves the chase list',empty_rows:'rows with no Client are left out of every count'}},{workflow_id:'W2',owner:'Office manager',approver:'Owner',cutoff:'every Monday by 10:00',canonical_fields:['Client','Date'],canonical_files:['Weekly log'],setup_hours:2,go_live_week:3,baseline_week:1,baseline_how:'The owner times one week by hand in the Weekly log, Minutes column.',hours_now:2,hours_freed:1,client_text_tool:'none',other_ai_tools:['ChatGPT Business'],output_unit:'one list per week',aim:{metric:'share of items closed on time',where:'Weekly log, Status column',read_week:8},messages:[],access:[],tool_data:[{tool:'ChatGPT Business',classes:[]}],sheet:null}],hours_pool:{business:6,personal:null,fact_quote:'about 6 hours a week'},seats:[{tool:'ChatGPT Business',count:2}]};
const roles=['Owner','Office manager'],approved={customer_text:'approved'},never={customer_text:'never'};
assert.equal(decisionsIssue(ok,['W1','W2'],{roles,data:approved}),null,'a sound set of decisions is admitted');
const bad=f=>{const d=structuredClone(ok);f(d);return decisionsIssue(d,['W1','W2'],{roles,data:approved});};
assert.match(bad(d=>{d.workflows[0].client_text_tool='ChatGPT Plus';}),/never a consumer plan/,'customer text to a consumer plan is refused when the buyer allows approved tools only');
assert.match(decisionsIssue(ok,['W1','W2'],{roles,data:never}),/must be none/,'any AI tool for customer text is refused when the buyer allows none');
// One data rule per workflow, decided by code from the buyer's answer and the plan of the receiving tool (D1).
{const lists={customer_text:'approved',approved_tools_only:['Customer records and contact details'],fine:[],never:['Passwords']},records='Customer records and contact details';
 assert.equal(pasteVerdict('ChatGPT Business',records,lists),'names');
 assert.equal(pasteVerdict('Gemini in Google Workspace',records,lists),'names');
 for(const [tool,kind,data] of [['ChatGPT Plus',records,lists],['Gemini Advanced',records,{...lists,customer_text:'fine',fine:[records]}],['ChatGPT Business','not listed',lists],['ChatGPT Business','Passwords',lists],['ChatGPT Business',records,{...lists,customer_text:'never'}],['ChatGPT Business',records,{...lists,customer_text:'open'}]])
  assert.equal(pasteVerdict(tool,kind,data),'none',`${tool} / ${kind} / ${data.customer_text}`);
 const rows={what:'client ledgers',kind:'not listed',columns:['Date','Payee','Amount'],never:['account number'],by:'ai'};
 assert.match(bad(d=>{d.workflows[0].rows=rows;d.workflows[1].rows=null;}),/W1 puts client ledgers into .*do not allow.*by to "sheet"/s,'rows the rules do not allow never go into an AI');
 assert.equal(bad(d=>{d.workflows[0].rows={...rows,by:'sheet'};d.workflows[1].rows=null;}),null,'the same rows done by the sheet are admitted');
 assert.match(bad(d=>{d.workflows[0].rows=null;}),/W2 needs "rows"/);
 assert.match(bad(d=>{d.workflows[0].rows={what:'client ledgers'};d.workflows[1].rows=null;}),/rows needs what, kind, columns, never and by/);
 assert.match(bad(d=>{const {never,...old}=rows;d.workflows[0].rows={...old,by:'sheet'};d.workflows[1].rows=null;}),/rows needs what, kind, columns, never/,'new rows say what stays out');
 // Free run 27 Dec 2026: the paste rule listed the claim and ticket numbers the data line said never enter an AI. One
 // field in both lists is refused, however each list writes it.
 {const fine={...approved,approved_tools_only:['Claim records']};
  const run=(columns,never)=>{const d=structuredClone(ok);d.workflows[0].rows={what:'claim tickets',kind:'Claim records',columns,never,by:'ai'};d.workflows[1].rows=null;return decisionsIssue(d,['W1','W2'],{roles,data:fine});};
  assert.match(run(['Claim','Carrier','Notes'],['claim numbers']),/pastes "Claim" and also never pastes it/);
  assert.match(run(['McLeod ticket','Notes'],['McLeod ticket number']),/pastes "McLeod ticket"/);
  assert.equal(run(['Carrier','Damage notes'],['claim number','McLeod ticket number']),null,'notes pasted, numbers kept out');}
}
for(const s of [DECIDED_RULE,DECIDED_CHECK])assert.match(s,/mask, redact or anonymize[\s\S]*anonymous, de-identified or compliant/,'the writer and the checker are both told');
// Who approves each kind of item (free run of 18 Dec 2026): a team plan groups every label of its approvals answer by who
// approves it; a missing, repeated or made-up label, or a who outside team_roles, is refused.
{const team={intake_version:2,v2:{c1:'owner',c5:['customer_messages','spending','pay_change'],c5_spend_over:750}},L=decidedInput(team).approvals;
 assert.deepEqual(L,['Messages to customers','Spending over an amount','Changes to bank or payment details'],'the shared call is given the labels');
 const issue=g=>decisionsIssue({...ok,...(g?{c5_approvals:g}:{})},['W1','W2'],{roles,data:approved,answers:team});
 assert.match(issue(null),/c5_approvals must group/,'a team plan must decide who approves each kind');
 assert.doesNotMatch(String(issue([{who:'Owner',touches:L.slice(0,2)},{who:'Office manager',touches:[L[2]]}])),/c5_approvals/,'a split covering each label once is admitted (later checks read other intake answers)');
 assert.match(issue([{who:'Owner',touches:L.slice(0,2)}]),/exactly once/,'a label left out is refused');
 assert.match(issue([{who:'Owner',touches:L},{who:'Office manager',touches:[L[0]]}]),/exactly once/,'a label twice is refused');
 assert.match(issue([{who:'Owner',touches:[...L,'Refunds']}]),/exactly once/,'a made-up label is refused');
 assert.match(issue([{who:'COO',touches:L}]),/c5_approvals must group/,'a who outside team_roles is refused');
 assert.equal(decidedInput({intake_version:2,v2:{c1:'solo',c5:['spending']}}).approvals,undefined,'a solo plan has no split: the buyer approves');}
// A plan-level message (free run of 18 Dec 2026: "send the CFO the seat request", printed nowhere): it must be printed in
// a For your situation ready_text record, and its home exists for every buyer family.
{const dec={plan_messages:[{name:'Seat decision request',to:'CFO'}],workflows:[]};
 const miss=messageFindings({'For your situation':[{kind:'eval',title:'W1: test',body:'Run five rows.'}]},dec);
 assert.equal(miss.length,1);assert.match(miss[0].issue,/Seat decision request[^]*ready_text/,'an unprinted plan message is a finding with its home named');
 assert.deepEqual(messageFindings({'For your situation':[{kind:'ready_text',title:'Seat decision request',body:textMarker('Seat decision request')+': To the CFO. Subject: 40 seats.'}]},dec),[],'printed in full, it passes');
 for(const [f,k] of Object.entries(SITUATION_KINDS))assert.deepEqual(k.ready_text,[0,3],f+' can hold a ready-to-send text');
 assert.match(decisionsIssue({...ok,plan_messages:[{name:'x'}]},['W1','W2'],{roles,data:approved}),/plan_messages/,'a plan message with no receiver is refused');}
// The approval label goes on messages that leave the business, never on a staff note or an automatic reminder (PE free
// run of 18 Dec 2026: "sent only after the Approver's yes" on the note that asks for that yes, and on a timed reminder).
{const d=k=>({workflows:[{workflow_id:'W1',messages:[{name:'Pack ready',to:'Portco CFO',kind:k}]}]});
 assert.match(messageFindings({},d('staff'))[0].issue,/then who sends it and when:$/,'a staff note says who sends it');
 assert.match(messageFindings({},d('client'))[0].issue,/sent only after the Approver's yes:$/,'a client message waits for the yes');
 assert.match(DECIDED_RULE,/for a staff note or a reminder that goes out on its own, who sends it and when/);
 assert.match(DECIDED_RULE,/stand-ins included, is someone who can already open it, and edit it if they enter anything, under the Folder access rule/);}
assert.match(bad(d=>{d.workflows[0].setup_hours='4 to 6';}),/one number/,'a range of setup hours is refused');
assert.match(bad(d=>{d.workflows[1].go_live_week=7;}),/go_live_week/,'a go-live outside the five weeks is refused');
// One baseline, decided once (trial of 14 Dec 2026: week 1 and the roadmap gave two baseline days).
assert.match(bad(d=>{d.workflows[0].baseline_week=d.workflows[0].go_live_week+1;}),/W1 baseline_week/,'a baseline after go-live is refused');
for(const k of ['baseline_week','baseline_how'])assert.match(bad(d=>{delete d.workflows[1][k];}),new RegExp('W2 '+k),'a missing baseline is refused by name: '+k);
assert.match(bad(d=>{d.workflows[0].baseline_how='<what is counted>';}),/W1 baseline_how/,'a placeholder is no baseline');
assert.match(bad(d=>{d.workflows[0].owner='COO';}),/owner/,'an owner who is not one of the plan roles is refused');
for(const k of ['c5_approver','redaction_rule','folder_access_rule'])assert.match(bad(d=>{delete d[k];}),new RegExp(k),'a missing shared fact is refused by name: '+k);
for(const k of ['approver','cutoff','canonical_fields','canonical_files'])assert.match(bad(d=>{delete d.workflows[1][k];}),new RegExp('W2 '+k),'a missing shared fact is refused by name: '+k);
assert.match(bad(d=>{d.workflows[0].canonical_fields=[];}),/canonical_fields/,'an empty field list is no decision');
assert.match(bad(d=>{d.c5_approver='Finance analyst';}),/c5_approver/,'an approver who is not one of the plan roles is refused');
for(const who of ['Owner or Office manager','the Owner and the Office manager','You'])assert.equal(bad(d=>{d.c5_approver=who;}),null,'accepted: '+who);
assert.equal(decisionsIssue({...structuredClone(ok),c5_approver:'Founder and CEO or Owner'},['W1','W2'],{roles:[...roles,'Founder and CEO'],data:approved}),null,'a role name that holds "and" is one role');
// Where the intake names nobody for the yes, the writer says so and it is accepted, never guessed; a stranger is still refused.
{const d=structuredClone(ok);d.c5_approver='not named';d.workflows=d.workflows.map(w=>({...w,approver:'not named'}));
 assert.equal(decisionsIssue(d,['W1','W2'],{roles,data:approved}),null,'not named is an answer');
 assert.match(decisionsIssue({...structuredClone(ok),c5_approver:'Nobody'},['W1','W2'],{roles,data:approved}),/c5_approver/);
 assert.match(DECIDED_RULE,/ONE WORD FOR THE YES: [^]*"the Approver"[^]*write "not named"[^]*business of one writes "you"/);}
assert.match(bad(d=>{d.workflows.reverse();}),/in order/,'decisions follow the inventory order');
assert.match(bad(d=>{d.seats=[{tool:'ChatGPT Business',count:2.5}];}),/whole-number/,'seats are whole');
assert.match(decisionsIssue(null,['W1']),/workflows and seats/);
// Class A, made mechanical (15 Dec 2026 buyers): one rule, decided once in decisions.plan_rules, is checked by code in
// every passage that touches it, not left to the reader. HVAC: Martin Luther King Jr. Day was handled three ways;
// multi-venture: the pass bar read 5 of 5 in one section and at least 4 of 5 in another; solo: the plan bought
// Business Standard while another section named Business Plus.
{const T='2026-12-16',dec={holidays:[{id:'mlk',moves:'the Monday review moves to Tuesday',live:'nothing goes live that day'}],plan_rules:[{topic:'pass bar',rule:'A test run passes when all 5 of 5 test rows match.'}],
  seats:[{tool:'Google Workspace',count:1,already_paid:false,evidence_id:'E3',unit_usd_month:14}]};
 const ev=[{id:'E3',product:'Google Workspace',price_lines:['Business Standard: USD 14 per user per month','Business Plus: USD 22 per user per month']}];
 const rule=decidedHolidays(T,dec)[0].sentence,good={'First five weeks':[{week:'5',focus:'Go live on W2. '+rule}],
  'Roadmap':[{phase:'Weeks 4 to 5',actions:'W2 passes when all 5 of 5 test rows match. '+rule.replace('Martin Luther King Jr.','Martin Luther King Jr.')}],
  'Build specifications':[{workflow_id:'W1',steps:'Set up Business Standard for You on Monday, 4 Jan.'}],
  'Technology alternatives':[{option:'Business Plus at USD 22 adds more storage.'}]};
 assert.deepEqual(planRuleFindings(good,dec,ev,T),[],'the decided rule in its own words, the decided pass bar and the bought tier pass; an alternative may name another tier');
 const mlk=structuredClone(good);mlk['First five weeks'][0].focus='Go live on W2 on MLK Day; the review stays on Monday.';
 assert.match(planRuleFindings(mlk,dec,ev,T).map(f=>f.section+': '+f.issue).join('\n'),/First five weeks: focus names Martin Luther King Jr\. Day in its own words: code prints the one sentence/,'a holiday handled another way than the plan rule is a finding');
 const bar=structuredClone(good);bar['Roadmap'][0].actions='W2 passes when at least 4 of 5 test rows match. '+rule;
 const fb=planRuleFindings(bar,dec,ev,T);assert.equal(fb.length,1);assert.match(fb[0].issue,/pass bar of 4 of 5.*all 5 of 5/,'a second pass bar is a finding');
 const ten=structuredClone(good);ten['Roadmap'][0].actions='Spot-check 2 of 10 invoices before they pass to the owner. '+rule;
 assert.deepEqual(planRuleFindings(ten,dec,ev,T),[],'a ratio over another count is not the pass bar');
 const five=structuredClone(good);five['Roadmap'][0].actions='By week 3, 3 of 5 workflows are live and passing. '+rule;
 assert.deepEqual(planRuleFindings(five,dec,ev,T),[],'a ratio of something else over the same count is not the pass bar');
 const tier=structuredClone(good);tier['Build specifications'][0].steps='Set up Business Plus for You on Monday, 4 Jan.';
 assert.match(planRuleFindings(tier,dec,ev,T).map(f=>f.issue).join('\n'),/names Business Plus, but the plan buys Business Standard/,'another tier than the one bought is a finding outside Technology alternatives');
 assert.match(decidedFindings(tier,{decisions:dec,evidence:ev,today:T}).map(f=>f.issue).join('\n'),/Business Plus/,'decidedFindings runs the plan rule checks');
 const billing=[{id:'E3',product:'Google Workspace',price_lines:['Monthly: USD 14 per user per month','Annual: USD 12 per user per month']}],annual=structuredClone(good);annual['Roadmap'][0].actions+=' Review the Annual plan in month 3.';
 assert.deepEqual(planRuleFindings(annual,dec,billing,T),[],'a billing term in a price line is not a second tier');
 // Codex review on PR 178: the supplied ChatGPT Business and Claude Team lines differ only in billing (annual or monthly
 // plan); naming the other billing is not another tier.
 const gpt=[{id:'E1',product:'ChatGPT Business',price_lines:['ChatGPT Business standard seat on the annual plan: USD 20 per user per month','ChatGPT Business standard seat on the monthly plan: USD 25 per user per month']}];
 const gdec={...dec,seats:[{tool:'ChatGPT Business',count:2,already_paid:false,evidence_id:'E1',unit_usd_month:20}]},gs=structuredClone(good);gs['Roadmap'][0].actions+=' The plan buys the ChatGPT Business standard seat on the annual plan, not the ChatGPT Business standard seat on the monthly plan.';
 assert.deepEqual(planRuleFindings(gs,gdec,gpt),[],'the same tier billed another way is not another tier');
 const pro=[{id:'E1',product:'ChatGPT',price_lines:['ChatGPT Business seat (billed annually): USD 20 per user per month','ChatGPT Enterprise seat (billed annually): USD 60 per user per month']}],ps=structuredClone(good);ps['Roadmap'][0].actions+=' Start on ChatGPT Enterprise seat.';
 assert.match(planRuleFindings(ps,{...dec,seats:[{tool:'ChatGPT Business',count:2,already_paid:false,evidence_id:'E1',unit_usd_month:20}]},pro).map(f=>f.issue).join('\n'),/names ChatGPT Enterprise seat/,'a real second tier is still found when both lines carry a billing qualifier');
 assert.doesNotMatch(decidedFindings(tier,{decisions:dec}).map(f=>f.issue).join('\n'),/Business Plus/,'with no evidence the tier check has nothing to read');
 assert.ok(structureFindings(answersFixture,tier,null,{evidence:ev,decided:{decisions:dec}}).findings.some(f=>/names Business Plus/.test(f.issue)),'the merged draft is checked against the evidence the plan bought from');}
// Class F (solo buyer, 15 Dec 2026): the evidence priced Google Workspace Business Standard at USD 14 and Plus at USD 22,
// inside the USD 80 a month budget, yet the plan called the seat "priced on request". A priced tool takes its price.
{const ev=[{id:'E3',product:'Google Workspace',price_lines:['Business Standard: USD 14 per user per month','Business Plus: USD 22 per user per month']},
  {id:'E4',product:'Coupler.io',status:'to_confirm',price_lines:['USD 49 a month']},{id:'E5',product:'Zapier',price_lines:['Pricing on request']}];
 const seat=x=>({tool:'Google Workspace Business Standard',count:1,for:'You',already_paid:false,workflows:['W1'],evidence_id:'',unit_usd_month:null,...x});
 const withEv=f=>{const d=structuredClone(ok);f(d);return decisionsIssue(d,['W1','W2'],{roles,data:approved,evidence:ev});};
 assert.match(withEv(d=>{d.seats=[...d.seats,seat()];}),/Google Workspace Business Standard is priced in E3 \(Google Workspace\)/,'a seat the evidence prices is never left priced on request');
 assert.equal(withEv(d=>{d.seats=[...d.seats,seat({evidence_id:'E3',unit_usd_month:14})];}),null,'priced from its evidence row, it is admitted');
 assert.equal(withEv(d=>{d.seats=[...d.seats,seat({already_paid:true})];}),null,'a seat already paid for needs no price');
 assert.equal(withEv(d=>{d.seats=[...d.seats,seat({tool:'Coupler.io'})]}),null,'a row marked to confirm prices nothing');
 assert.equal(withEv(d=>{d.seats=[...d.seats,seat({tool:'Zapier'})];}),null,'a row with no dollar price leaves the quote');
 assert.equal(withEv(d=>{d.seats=[...d.seats,seat({tool:'Notion'})];}),null,'a tool no row names stays priced on request');
}
// Class E: someone other than the account holder uses a tool: the build steps give them access, with the role and a date.
{assert.match(bad(d=>{delete d.workflows[1].access;}),/W2 access must list/,'every workflow says who needs access ([] when none)');
 assert.match(bad(d=>{d.workflows[1].access=[{person:'Office manager',tool:'HubSpot',role:'',given_by:'Owner'}];}),/W2 access/,'the role is named');
 const dec={workflows:[{...ok.workflows[0],access:[{person:'Office manager',tool:'HubSpot',role:'Sales Hub editor',given_by:'Owner'}]}]};
 const spec=steps=>({'Build specifications':[{workflow_id:'W1',steps}]}),miss=t=>decidedFindings(spec(t),{decisions:dec}).filter(f=>/never give Office manager the Sales Hub editor role in HubSpot/.test(f.issue));
 assert.equal(miss('1. Open HubSpot and build the Inbox view. 2. Test five emails.').length,1,'no access step: a finding naming the person, tool and role');
 assert.equal(miss('1. The Owner gives the office manager HubSpot access. 2. Test five emails.').length,1,'access with no role and no date is not the step');
 assert.equal(miss('1. By Wednesday 23 December the Owner gives the Office manager HubSpot access. 2. Test five emails.').length,1,'access with a date and no role is not the step');
 assert.equal(miss('1. By Wednesday 23 December the Owner gives the Office manager the Sales Hub editor role in HubSpot, and the Office manager confirms they can open the Inbox view. 2. Test five emails.').length,0,'named, with the role and the date: settled');
 assert.equal(miss('1. In week 1 the Owner adds the office manager to HubSpot as a Sales Hub editor. 2. Test.').length,0,'a week number is a date');
 assert.match(DECIDED_RULE,/ACCESS RULE: /,'every writer call is told');}
// Class D: a template a step points to is written in that same workflow (free run of 15 Dec 2026: W4 said "send the Invoice
// Chase email" and its text was nowhere in W4). Code finds the printed text by its line, never by wording or length.
// 27 Dec 2026: a sample plan named one number on page one and another in its memo. The writer is told there is one.
assert.match(DECIDED_RULE,/ONE NUMBER RULE: each workflow has exactly one number to watch: [^]*names a second or different number, measure or count to watch, report or judge that workflow by/,'the writer is told prose never names a second number to watch');
// v8 P1: each workflow's aim is decided once, read from one of its own files, after it goes live.
{assert.match(bad(d=>{delete d.workflows[0].aim;}),/W1 aim needs metric and where/);
 assert.match(bad(d=>{d.workflows[0].aim.where='the dashboard';}),/W1 aim where must name one of its canonical_files: Weekly log/);
 assert.match(bad(d=>{d.workflows[0].aim.read_week=d.workflows[0].go_live_week;}),/W1 aim read_week must be a whole week after go_live_week/);
 assert.match(bad(d=>{d.workflows[0].aim.read_week=14;}),/at most 13/);
 assert.match(DECIDED_RULE,/never state another outcome figure for it\. A text the buyer sends to a client or customer \(a messages field\) never promises them a result/,'every writer and the checker are told');}
{assert.match(bad(d=>{delete d.workflows[0].messages;}),/W1 messages must list/,'every workflow says which texts it sends ([] when none)');
 assert.match(bad(d=>{d.workflows[0].messages=[{name:'Chase',to:'Client'},{name:'chase',to:'Client'}];}),/names one text twice/);
 const dec={workflows:[{workflow_id:'W2',messages:[],access:[]},{workflow_id:'W4',messages:[{name:'Invoice Chase email',to:'the client',kind:'client'}]}]};
 assert.match(bad(d=>{d.workflows[0].messages=[{name:'Chase',to:'Client',kind:'promo'}];}),/kind must be one of marketing, client, staff, vendor/,'every text says what kind it is');
 const text=textMarker('Invoice Chase email')+', sent only after the Approver\'s yes: Hi [client first name], invoice [number] is now [days] days past due.';
 const step={workflow_id:'W4',steps:'Day 7: send the Invoice Chase email from the shared inbox.'};
 const only=messageFindings({'Build specifications':[{workflow_id:'W2',messages:text},step]},dec);
 assert.equal(only.length,1,'a text printed only in another workflow is a finding');assert.equal(only[0].section,'Build specifications');
 assert.match(only[0].issue,/W4 uses "Invoice Chase email" .* printed only in another workflow, in Build specifications/);
 assert.equal(messageFindings({'Build specifications':[step]},dec).length,1,'a text printed nowhere is a finding');
 assert.deepEqual(messageFindings({'Build specifications':[{...step,messages:text}]},dec),[],'printed in its own workflow\'s messages field: settled');
 assert.equal(messageFindings({'Build specifications':[{...step,steps:step.steps+' '+text}]},dec).length,1,'printed inside the steps is a finding: texts have their own field');
 assert.deepEqual(messageFindings({'Finished work':[{workflow_id:'W4',deliverable:'Ready-to-send text \u201cInvoice Chase email\u201d, sent only after the Approver\'s yes: Hi [name].'}],'Build specifications':[step]},dec),[],'curly quotes around the name are the same line');
 assert.ok(structureFindings(answersFixture,{'Build specifications':[{workflow_id:'W2',messages:text},step]},null,{decided:{decisions:dec}}).findings.some(f=>/W4 uses "Invoice Chase email"/.test(f.issue)),'the merged draft is checked before the checker reads it');
 assert.match(DECIDED_RULE,/WRITTEN TEXT RULE: .*Ready-to-send text "<its name>", then, for a client, marketing or vendor message, sent only after the Approver's yes/,'every writer call is told the line');}
// Class C: one outcome rule, the same words in every writer call, every desk reader, the editor and the checker.
{const t='2026-12-16',all={shared:sharedPrompt(t),part:partPrompt(['W1','W2'],2,t),finish:finishPrompt(['W1'],'owner',t),growth:growthPrompt(t),sponsor:sponsorPrompt(t),editor:editorPrompt(answersFixture,t,{decided:{decisions:ok}}),repair:editorPrompt(answersFixture,t,{decided:{decisions:ok},findings:[{section:'Global',issue:'x'}]}),checker:reviewRules(answersFixture,t),...Object.fromEntries(DESK_READERS.map(r=>['reader '+r.id,readerPrompt(r,answersFixture,t)]))};
 for(const [name,p] of Object.entries(all))assert.ok(p.includes(OUTCOME_RULE),'the outcome rule rides in the '+name+' prompt');
 assert.match(OUTCOME_RULE,/judge by meaning, never by a word list/,'judged by meaning');assert.match(OUTCOME_RULE,/naming where it is measured \(the file or tab and the column or metric\)/,'an aim names its tab and metric');
 assert.match(OUTCOME_RULE,/A budget fit is such a claim: .*names the budget figure the buyer gave, says that Costs and capacity shows what the priced items already commit and what is left, and says that a quote above what is left is not signed/,'class G: every budget yes names the ceiling, the committed and left figures, and the over-quote step');}
// Class B: a multi-venture buyer answers per venture who signs off (mv3). The record is checked against that answer before
// any card or growth move prints it (free run of 15 Dec 2026: "Founder and COO" on moves the buyer kept to themself).
{const mv=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-multi-venture-v2.json',import.meta.url),'utf8'));
 assert.deepEqual(ventureScope(mv).signoff,[{venture:'Loop Labs',signoff:'COO approves anything sent to investors'},{venture:'Fieldnote',signoff:'Me (every sponsor reply and sponsor pricing)'}],'the writer is given each venture\'s own answer');
 const r3=['Founder','COO','Editor'],plannedMv=[{workflow_id:'W1',venture:'Loop Labs',checker:'COO approves anything sent to investors'},{workflow_id:'W2',venture:'Fieldnote'}];
 const mvDec=f=>{const d=structuredClone(ok);d.c5_approver='Founder';d.workflows=d.workflows.map((w,i)=>({...w,owner:'Founder',approver:i?'Founder':'COO'}));d.hours_pool={business:null,personal:null,fact_quote:''};f(d);return decisionsIssue(d,['W1','W2'],{roles:r3,data:approved,planned:plannedMv,answers:mv});};
 assert.equal(mvDec(()=>{}),null,'the COO for the Loop Labs investor workflow, the buyer for Fieldnote: admitted');
 assert.match(mvDec(d=>{d.c5_approver='Founder and COO';}),/c5_approver must be You/,'a plan-wide joint approver is refused for a multi-venture plan');
 assert.match(mvDec(d=>{d.workflows[1].approver='Founder and COO';}),/W2 approver names COO, whom the buyer's sign-off answer for Fieldnote does not name/,'Fieldnote: the COO is never added');
 assert.match(mvDec(d=>{d.workflows[1].approver='Editor';}),/W2 approver names Editor/,'Fieldnote: only the buyer, as they answered');
 assert.equal(mvDec(d=>{d.c5_approver='You';d.workflows[1].approver='You';}),null,'You is always the buyer');
 assert.equal(decisionsIssue({...structuredClone(ok),c5_approver:'Owner or Office manager',hours_pool:{business:null,personal:null,fact_quote:''}},['W1','W2'],{roles,data:approved,answers:answersFixture}),null,'a plan that is not multi-venture keeps its own approvers');}
// The writer's quoted reading of who the buyer is admits a title no list predicted; anything less is not a reading.
{const mv=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-multi-venture-v2.json',import.meta.url),'utf8'));
 const own={...mv,own_words:'I am the Managing Editor here and I sign off last.'},r4=['Managing Editor','COO'];
 const run=buyer_role=>{const d=structuredClone(ok);d.c5_approver='Managing Editor';d.workflows=d.workflows.map(w=>({...w,owner:'Managing Editor',approver:'Managing Editor'}));d.hours_pool={business:null,personal:null,fact_quote:''};if(buyer_role!==undefined)d.buyer_role=buyer_role;return decisionsIssue(d,['W1','W2'],{roles:r4,data:approved,planned:[],answers:own});};
 assert.equal(run({role:'Managing Editor',quote:'I am the Managing Editor here'}),null,'the buyer\'s own words name the role: admitted');
 for(const [why,v] of [['absent',undefined],['empty',{}],['no quote',{role:'Managing Editor'}],['an invented quote',{role:'Managing Editor',quote:'I, the Managing Editor, own this firm'}],['a quote that does not name the role',{role:'Managing Editor',quote:'I sign off last'}]])
  assert.match(run(v),/c5_approver must be You/,why+' is not a reading: the role words decide');
 assert.match(run({role:'Publisher',quote:'I am the Managing Editor here'}),/c5_approver must be You/,'a role that is not in team_roles is not a reading');}
// The pass bar: the writer's quoted kind wins over the rule's words; without it the words decide.
{const T='2026-12-16',rows={'Roadmap':[{phase:'Weeks 4 to 5',actions:'W2 is done when 4 of 5 test rows match and then passes.'}]};
 const run=r=>planRuleFindings(rows,{plan_rules:[r]},[],T).length;
 const good={topic:'ready line',rule:'A run is good when all 5 of 5 test rows match.'};
 assert.equal(run(good),0,'no bar word and no kind: the words see no pass bar');
 assert.equal(run({...good,kind:'pass_bar',kind_quote:'good when all 5 of 5'}),1,'the quoted kind sets the pass bar the words missed');
 assert.equal(run({...good,kind:'pass_bar',kind_quote:'passes on 5 of 5'}),0,'a kind with a quote not in the rule is not a reading');
 const invite={topic:'invites',rule:'An invite is accepted when 3 of 5 test rows reply.'};
 assert.equal(run(invite),1,'no kind: the word accepted makes it a bar');
 assert.equal(run({...invite,kind:'other'}),1,'a kind with no quote is not a reading');
 assert.equal(run({...invite,kind:'other',kind_quote:'3 of 5 test rows reply'}),0,'the quoted kind clears the word match');}
// Class A: every rule several sections rely on is decided once (free runs of 15 Dec 2026: the owner's Martin Luther King Jr.
// Day week handled three ways; "all 5 exact" against "at least 4 of 5"). The holidays are named by code, never the model.
{const mlk=planHolidays('2026-12-16').find(h=>h.name==='Martin Luther King Jr. Day');
 assert.deepEqual(mlk,{id:'mlk',name:'Martin Luther King Jr. Day',date:'Monday 18 January 2027',week:5,day:29},'code names the holiday, its id, its date, its week and its plan day');
 assert.deepEqual(planHolidays('2026-02-20'),[],'a plan with no holiday inside it names none');
 const hol={roles,data:approved,holidays:[mlk]};
 assert.match(bad(d=>{delete d.plan_rules;}),/plan_rules/,'the plan rules are required');
 assert.match(bad(d=>{d.plan_rules=[];}),/plan_rules/,'an empty list decides nothing');
 assert.match(bad(d=>{d.plan_rules.push({topic:'Pass bar',rule:'At least 4 of 5 rows match.'});}),/two rules for Pass bar/,'one topic is decided once, never twice');
 assert.match(decisionsIssue(ok,['W1','W2'],hol),/decisions holidays needs mlk \(Martin Luther King Jr\. Day, Monday 18 January 2027, week 5\)/,'a holiday inside the plan with no decision is refused by id and name');
 const ruled=structuredClone(ok);ruled.holidays=[{id:'mlk',moves:'the Monday review moves to Tuesday',live:'nothing goes live that week'}];
 assert.equal(decisionsIssue(ruled,['W1','W2'],hol),null,'one decision for the holiday is enough');
 // v8 calendar record (16 Dec 2026): the model gives only what moves and what still runs; it never spells the holiday, so
 // "Presidents Day" without the apostrophe can no longer be refused, and an id the calendar does not hold is.
 assert.match(decisionsIssue({...ruled,holidays:[...ruled.holidays,{id:'presidents',moves:'x',live:'y'}]},['W1','W2'],hol),/names presidents: only the ids the CALENDAR lists inside the plan \(mlk\)/,'a holiday outside the plan is refused');
 assert.match(decisionsIssue({...ruled,holidays:[...ruled.holidays,...ruled.holidays]},['W1','W2'],hol),/two entries for mlk/,'one holiday is decided once');
 assert.match(decisionsIssue({...ruled,holidays:[{id:'mlk',moves:'the review moves',live:''}]},['W1','W2'],hol),/mlk must say what moves and what still runs/,'what still runs is required');
 assert.equal(decisionsIssue(ok,['W1','W2'],{roles,data:approved,holidays:[]}),null,'a plan with no holiday needs no holiday decisions');
 {const T='2026-12-16',dec={holidays:[{id:'presidents',moves:'the Monday review moves to Tuesday',live:'the daily invoice check still runs'}]},said=decidedHolidays(T,dec)[0].sentence;
  assert.equal(said,"Presidents' Day, Monday 15 February 2027 (week 9): the Monday review moves to Tuesday; the daily invoice check still runs.",'code writes the one holiday sentence');
  assert.deepEqual(planRuleFindings({'Roadmap':[{window:'60',action:said+' Go live on W2.'}]},dec,[],T),[],'code\'s own sentence passes');
  for(const own of ['Presidents Day: review on Tuesday.',"Washington's Birthday is a day off.","PRESIDENTS' DAY week runs as normal."])
   assert.match(planRuleFindings({'Roadmap':[{window:'60',action:own}]},dec,[],T).map(f=>f.issue).join(),/names Presidents' Day in its own words/,'any spelling of the holiday in a writer\'s words is found: '+own);
  assert.match(planRuleFindings({'Roadmap':[{window:'60',action:'Martin Luther King Jr. Day is quiet.'}]},dec,[],T).map(f=>f.issue).join(),/names Martin Luther King Jr\. Day in its own words: code prints the one sentence for it in its week row and its 30\/60\/90 row; leave/,'a plan holiday with no decision is still found');
  assert.deepEqual(planRuleFindings({'Roadmap':[{window:'60',action:'Memorial Day is quiet.'}]},dec,[],T),[],'a holiday outside the plan is not ours to police');
  assert.equal(planRuleFindings({'Roadmap':[{window:'60',action:said}]},dec,[]).length,0,'with no plan date there is no plan holiday to find');
  {const d={...dec,holidays:[{id:'christmas',moves:'nothing goes live that week',live:'the daily invoice check still runs'}],workflows:[{workflow_id:'W1',go_live_week:3}]},x=decidedHolidays(T,d)[0].sentence;
   assert.match(x,/\(week 1\): nothing goes live/,'the fixture sentence names a week beside go-live');
   assert.ok(!decidedFindings({'30/60/90 roadmap':[{workflow_id:'W1',window:'30',action:x+' W1 goes live in week 3.'}]},{decisions:d,today:T}).some(f=>/puts go-live/.test(f.issue)),'code\'s holiday sentence is never read as the writer moving go-live');
   assert.ok(decidedFindings({'30/60/90 roadmap':[{workflow_id:'W1',window:'30',action:x+' W1 goes live in week 4.'}]},{decisions:d,today:T}).some(f=>/puts go-live in week 4/.test(f.issue)),'the writer\'s own go-live week is still checked');}}
{const d={workflows:[{workflow_id:'W1',go_live_week:3}]},f=t=>decidedFindings({'Prioritized opportunities':[{workflow_id:'W1',outcome:t}]},{decisions:d}).filter(x=>/puts go-live/.test(x.issue));
 assert.equal(f('Aim: missed appointments since go-live at Time log, read in week 8. Go-live is week 3.').length,0,'a measure week after go-live is not a go-live week');
 assert.equal(f('Month-end (week 6): go-lives stay on schedule.').length,0,'a holiday row is not a go-live week');
 assert.equal(f('Live from week 3; send it Monday.').length,0,'the decided week is fine');
 for(const t of ['Go-live is week 5.','Before go-live in week 5, test it.','W1 goes live in week 5.','The week 5 go-live.','Live from week 5; send it Monday.'])assert.equal(f(t).length,1,t);}
 assert.ok(sharedPrompt('2026-12-16').includes('Martin Luther King Jr. Day (id mlk) on Monday 18 January 2027 (week 5)'),'the shared call is told the holiday');
 assert.match(DECIDED_RULE,/PLAN RULES: .*uses that rule's own words/,'every writer call carries the plan rules');
 assert.match(DECIDED_CHECK,/ONE finding under Global, naming the rule's topic and the exact heading of every section/,'the checker files one finding naming every section');}

// 3. Every section against the decisions, by name.
const decided={decisions:ok,ventures:{excluded:['Tidewater Capital Partners']},data:approved};
const find=(sections)=>decidedFindings(sections,decided).map(f=>f.section+': '+f.issue);
assert.deepEqual(find({'Build specifications':[{workflow_id:'W1',steps:'Office manager: save the reply prompt (3 setup hours in week 1).'}],'First five weeks':[{week:'1',hours:'5',actions:'Set up W1 and W2.'}]}),[],'agreeing sections pass');
assert.match(find({'Implementation options':[{workflow_id:'W1',scope:'About 4 to 6 setup hours.'}]}).join(),/decided 3 setup hours/,'a different setup figure is named');
assert.match(find({'30/60/90 roadmap':[{workflow_id:'W2',action:'W2 goes live in week 4.'}]}).join(),/decided week 3/,'a different go-live week is named');
assert.match(find({'Security and permissions':[{workflow_id:'W1',tool_data_rules:'Client rows go into ChatGPT Plus.'}]}).join(),/ChatGPT Plus/,'a consumer plan in a data path the plan did not decide is named');
assert.match(find({'Cost assumptions':[{workflow_id:'W1',recurring_cost:'ChatGPT Business at 20 seats.',verification:'20 seats of ChatGPT Business'}]}).join(),/decided 2/,'a different seat count is named');
// Any company size: a count is read whole, with or without its comma ("7,393" was read as 393).
{const big={...decided,decisions:{...ok,seats:ok.seats.map(s=>({...s,count:7393}))}},seats=t=>decidedFindings({'Cost assumptions':[{workflow_id:'W1',recurring_cost:t}]},big).map(f=>f.issue).filter(i=>/seat count/.test(i));
 for(const t of ['7,393 paid seats of ChatGPT Business.','7393 paid seats of ChatGPT Business.'])assert.deepEqual(seats(t),[],t);
 for(const t of ['12,500 paid seats of ChatGPT Business.','99000 seats of ChatGPT Business.'])assert.equal(seats(t).length,1,t+' is still named');}
assert.match(find({'Growth moves':[{move_id:'from_answers',steps:'You: check in with Tidewater Capital Partners members.'}]}).join(),/excluded/,'an excluded venture planned is named');
assert.deepEqual(find({'What we would skip':[{item:'Tidewater Capital Partners',why:'You excluded it.'}]}),[],'naming the excluded venture as skipped is fine');
assert.match(find({'First five weeks':[{week:'1',hours:'1',actions:'Open the plan.'},{week:'4',hours:'4',actions:'Set up W1 and W2.'}]}).join(),/one setup in week 1/,'configuration staged after week 1 is named');

// The review rounds read the same decisions (server/blueprint-buyer-read.mjs structureFindings): a section the writer's
// rewrite budget could not fix is sent back by name in the review round, never delivered.
{const doc=structureFixtureV3(answersFixture,{n:1});doc.sections['Implementation options'][0].scope+=' Then plan Tidewater Capital Partners member check-ins.';
 const f=structureFindings(answersFixture,doc.sections,null,{evidence:[],decided:{decisions:null,ventures:{excluded:['Tidewater Capital Partners']},data:null}}).findings;
 assert.ok(f.some(x=>x.section==='Implementation options'&&/excluded/.test(x.issue)),'the review round sends an excluded venture back by name');}

// 4. Mechanical shapes.
for(const [v,want] of [['3','3'],[3,'3'],['about 3 hours a week','3'],['4.5 hours','4.5'],['two','2'],['2 personal','2 personal'],['3-4','3-4'],['several hours','several hours'],['0','0']])assert.equal(plainHours(v),want,'hours '+v);
for(const [v,want] of [[1,'1'],['Week 2','2'],['3 (week of Mon 28 Dec)','3'],['5','5'],['later','later']])assert.equal(weekNumber(v),want,'week '+v);
assert.equal(cleanText('Escalate to the owner. CHECK: confirm the threshold. Then close.',{section:'Workflow card',field:'exceptions'}),'Escalate to the owner. Then close.','an internal CHECK line is removed');
// A CHECK: line inside a prompt is the buyer's own marker (free run of 18 Dec 2026: removing it broke the prompt and
// undid every editor fix for four rounds); Facts used is still removed there.
{const p='Source: the words, quoted. CHECK: Not in the procedure, if the text does not answer the question; otherwise CHECK: none. Never guess.';
 assert.equal(cleanText(p,{section:'Personalized prompt library',field:'prompt'}),p,'a prompt keeps its CHECK line');
 assert.equal(cleanText('Answer. Facts used: c5. Then stop.',{section:'Finished work',field:'prompt'}),'Answer. Then stop.','Facts used never stays, even in a prompt');}
assert.equal(cleanText('Use the rate card (E2). Facts used: c13.',{section:'Automation inventory',field:'automation'}),'Use the rate card.','an evidence tag and a Facts used line are removed outside the evidence sections');
// Multi-venture free run, 16 Dec 2026: a sentence or step printed twice in one field keeps its first copy; decimals and
// sample texts are untouched.
assert.equal(cleanText('Setup is 4.5 hours in week 1. For Fieldnote the plan aims to free 4 hours a week. Then more. For fieldnote, the plan aims to free 4 hours a week.',{section:'Executive summary',field:'outcome'}),'Setup is 4.5 hours in week 1. For Fieldnote the plan aims to free 4 hours a week. Then more.','a repeated sentence is printed once');
assert.equal(cleanText('Open the finished text for W2 and paste it. ¦ Check it. ¦ open the finished text for W2 and paste it.',{section:'Three quick wins',field:'steps'}),'Open the finished text for W2 and paste it. ¦ Check it.','a repeated step is printed once');
assert.equal(cleanText('Paste the whole message here. Paste the whole message here.',{field:'prompt'}),'Paste the whole message here. Paste the whole message here.','a sample text is left as written');
{const f='In F2 type =IF(A2="","",IF(ISNUMBER(E2),E2-TODAY(),"")) and in G2 =IF(NOT(ISNUMBER(E2)),"Check",SUM(E2, E3)).';
 assert.equal(cleanText(f,{section:'Build specifications',field:'steps',evidence:[{id:'E2',product:'Gemini'},{id:'E3',product:'Zapier'}]}),f,'a formula argument is never taken for an evidence tag');
 assert.equal(cleanText('Use the rate card (E2) and =SUM(E2).',{section:'Automation inventory',field:'automation'}),'Use the rate card and =SUM(E2).','the tag goes, the formula stays');}
assert.equal(cleanText('Seat price (E2).',{section:'Cost assumptions',field:'verification'}),'Seat price (E2).','an evidence ID stays where evidence belongs');
assert.equal(cleanText('**Owner:** reads the [guide](https://example.com/a).',{section:'Workflow card',field:'strategy'}),'Owner: reads the guide (https://example.com/a).','formatting marks become plain text');
assert.equal(cleanText('# Subject\n**Hi**',{section:'Finished work',field:'deliverable'}),'# Subject\n**Hi**','sample text is the buyer\'s own working text');
assert.equal(cleanText('1. you: list the bills | Step 2: AI: drafts the reminder | Partner: checks it',{section:'Growth moves',field:'steps'}),'You: list the bills ¦ AI: drafts the reminder ¦ Partner: checks it','typed step numbers go and a lower-case who is capitalised');
assert.equal(cleanText('list the bills | AI: drafts',{section:'Growth moves',field:'steps'}),'list the bills ¦ AI: drafts','a step with no who is left for the check');
// The buyer's own CHECK: label, one their prompt tells the AI to write, is kept wherever it is explained (solo sample of
// 28 Dec 2026: removing it emptied the escalation line and held a finished draft); our own note beside it still goes.
{const told='CHECK: Payment change goes under your payment rule. CHECK: Unclear means you phone the client.';
 const s={'Finished work':[{workflow_id:'W2',prompt:'Write CHECK: Unclear or CHECK: Payment change on its own line.'}],'AI workforce blueprint':[{workflow_id:'W2',escalation:told,supervisor:'You. CHECK: confirm the seat price.'}]};
 cleanSections(s);assert.equal(s['AI workforce blueprint'][0].escalation,told,'the label is kept');assert.equal(s['AI workforce blueprint'][0].supervisor,'You.','our own note is removed');}
{const s={'Workflow card':[{workflow_id:'W1',intake_workflow:'w1',exceptions:'Hold it. CHECK: x.'}]};cleanSections(s);assert.equal(s['Workflow card'][0].exceptions,'Hold it.');assert.equal(s['Workflow card'][0].intake_workflow,'w1');}

// 5. The writer: decisions required, carried beside the document, inventory = the ranking, hours built into shape.
{const doc=structureFixtureV3(answersFixture,{n:2}),n=2,shared=Object.fromEntries(sharedSections(n).map(h=>[h,doc.sections[h]]));
 const ranking={workflow_ranking:{planned:[{workflow_id:'W1',intake_workflow:'w2'},{workflow_id:'W2',intake_workflow:'w1'}],not_planned:[]},data_rules:approved};
 const own=Object.fromEntries(shared['Prioritized opportunities'].map(r=>[r.workflow_id,r.owner])),first=Object.values(own)[0];
 const dec={...structuredClone(ok),c5_approver:first,workflows:ok.workflows.map(w=>({...w,owner:own[w.workflow_id],approver:first}))};
 dec.holidays=planHolidays().map(h=>({id:h.id,moves:'nothing goes live that week',live:'the daily work still runs'}));
 const raw=(extra={})=>JSON.stringify({version:5,sections:structuredClone(shared),...extra});
 assert.throws(()=>checkShared(raw(),ranking),/decisions missing/,'the shared call without decisions is refused by name');
 const got=checkShared(raw({decisions:dec}),ranking);assert.deepEqual(got.decisions,dec);assert.ok(!('decisions' in got.doc),'decisions never enter the printed document');
 // A buyer who named no busy time gets none: a season the writer adds anyway is dropped, never a failed check.
 const season={name:'Tax season',quote:'extension-deadline season',why:'the team is full',from:'2027-03-01',to:'2027-04-15',holds:['W1']};
 assert.equal(checkShared(raw({decisions:{...dec,blackouts:[season]}}),ranking).decisions.blackouts,undefined,'an industry season the buyer never gave is not planned');
 // The wires: the shared part and every repair carry code's values, whatever the model typed.
 {const p=got.doc.sections['Prioritized opportunities'];assert.equal(p[0].hours_week,'3','hours_week is the decision, not the typed figure');assert.match(p[0].effort,/^3 hours of setup in week 1;/,'the shared part is filled by code');}
 {const d={decisions:dec,planned:ranking.workflow_ranking.planned.map(x=>({...x,name:x.workflow_id+' work'})),data:approved,today:'2026-12-14'},full=applyFills(structuredClone(structureFixtureV3(multiAnswersFixture,{n:2}).sections),d);let seen=null;
  const typed=structuredClone(full['Prioritized opportunities']).map(r=>({...r,hours_week:'1',effort:'The office manager saves the prompt and tests it on five past emails.'}));
  const out=await repairSections(async m=>{seen=JSON.parse(m[1].content);return JSON.stringify({version:1,sections:{'Prioritized opportunities':typed}});},{version:5,sections:full},{version:REVIEW_VERSION,verdict:'fail',findings:[{section:'Prioritized opportunities',issue:'The effort is thin.'}]},multiAnswersFixture,[],'2026-12-14',d);
  assert.doesNotMatch(seen.assessment.sections['Prioritized opportunities'][0].effort,/^3 hours of setup/,'the repair never sees the code sentence');
  assert.equal(out.sections['Prioritized opportunities'][0].hours_week,'3','a repair that retypes the hours is overwritten');assert.match(out.sections['Prioritized opportunities'][0].effort,/^3 hours of setup in week 1;.*The office manager saves/,'a repair is filled again by code');}
 // A text a system sends by itself opens with the automated-reply line; one a person sends does not (paid run 11).
 {const auto=structuredClone(dec);auto.workflows[0].messages=[{name:'After-hours greeting',to:'a caller',kind:'client',automatic:true},{name:'Quote note',to:'a customer',kind:'client'},{name:'Receipt email',to:'a customer',kind:'client',automatic:true},{name:'Saludo',to:'a caller',kind:'client',automatic:true}];
  const d={decisions:auto,planned:ranking.workflow_ranking.planned.map(x=>({...x,name:x.workflow_id+' work'})),data:approved,today:'2026-12-14'},x=structuredClone(structureFixtureV3(multiAnswersFixture,{n:2}).sections);
  x['Build specifications'][0].messages='Ready-to-send text "After-hours greeting": "We got your message." \u00b6 Ready-to-send text "Quote note": "Here is the quote." \u00b6 Ready-to-send text "Receipt email": Subject: We got it \u00b6 Hello. \u00b6 Ready-to-send text "Saludo": "Esta es una respuesta autom\u00e1tica. Gracias."';
  const once=applyFills(x,d)['Build specifications'][0].messages;
  assert.match(once,/"After-hours greeting": "This is an automated reply\. We got your message\."/,'an automatic text opens with the line');
  assert.match(once,/"Quote note": "Here is the quote\."/,'a text a person sends is left alone');
  assert.match(once,/Subject: We got it \u00b6 This is an automated reply\. Hello\./,'an email keeps its subject first');
  assert.match(once,/"Saludo": "Esta es una respuesta autom\u00e1tica\. Gracias\."/,'a Spanish text that already says it is left alone');
  assert.equal(applyFills(x,d)['Build specifications'][0].messages,once,'filling twice adds the line once');}
 assert.throws(()=>checkShared(raw({decisions:dec}),{...ranking,workflow_ranking:{planned:[{workflow_id:'W1'}],not_planned:[]}}),/exactly the 1 workflows/,'an inventory that departs from the ranking is refused');
 const words=structuredClone(shared);words['Prioritized opportunities'][0].hours_week='about 2 hours a week';
 assert.equal(checkShared(JSON.stringify({version:5,sections:words})).doc.sections['Prioritized opportunities'][0].hours_week,'2','hours in words of one number are built into shape');
 const zero=structuredClone(shared);zero['Prioritized opportunities'][0].hours_week='0';
 assert.throws(()=>checkShared(JSON.stringify({version:5,sections:zero})),/hours_week must be a plain number/,'zero hours is refused at the shared call, by name');
 const cards=[{workflow_id:'W1',intake_workflow:'w1'},{workflow_id:'W2',intake_workflow:'w1'}];assignIntakeRows(cards,ranking);
 assert.deepEqual(cards.map(c=>c.intake_workflow),['w2','w1'],'code assigns each card its ranked intake row');
 const fin=Object.fromEntries(FINISH_SECTIONS.map(h=>[h,structuredClone(doc.sections[h])]));fin['First five weeks'].forEach((r,i)=>{r.week='Week '+(i+1);r.hours='about 3 hours';});
 const f=checkFinish(JSON.stringify({version:5,sections:fin}),['W1','W2'],answersFixture);
 assert.deepEqual(f.sections['First five weeks'].map(r=>[r.week,r.hours]),[1,2,3,4,5].map(k=>[String(k),'3']),'week labels and hours are built into shape');}

// Rounding: a writer's 1.26 for the buyer's 1.27 is the buyer's figure (freed held at it); a real gap is left as written.
{const pl=[{workflow_id:'W1',hours_week_now:1.27},{workflow_id:'W2',hours_week_now:3}];
 const s=snapHours({workflows:[{workflow_id:'W1',hours_now:1.26,hours_freed:1.26},{workflow_id:'W2',hours_now:2.5,hours_freed:2}]},pl);
 assert.equal(s.workflows[0].hours_now,1.27);assert.equal(s.workflows[0].hours_freed,1.26,'freed below the figure is kept');
 assert.equal(s.workflows[1].hours_now,2.5,'a gap of 0.05 or more is the writer\'s own and is checked as written');
 assert.equal(snapHours({hours_pool:{business:4.25,personal:null},workflows:[{workflow_id:'W1',hours_now:1.25,hours_freed:1},{workflow_id:'W2',hours_now:3,hours_freed:2}]},[{workflow_id:'W1',hours_week_now:1.27,lane:'business'},{workflow_id:'W2',hours_week_now:3,lane:'business'}]).workflows[0].hours_now,1.25,'a snap that would pass the pool is not made');
 assert.equal(snapHours({workflows:[{workflow_id:'W1',hours_now:1.3,hours_freed:1.3}]},[{workflow_id:'W1',hours_week_now:1.27}]).workflows[0].hours_freed,1.27,'freed is held at the snapped figure');}

// Busy seasons (v8 P2b, frozen v7 §C3 and PD78): only the buyer's off-limits line reaches the
// shared call as decided_facts.busy; each period becomes one record quoted from it; code keeps every held go-live out of it.
{const inp=decidedInput({v2:{c1:'business',c1b:'accounting',c16_off:'  two weeks at Easter '}});
 assert.equal(inp.busy.intake,'two weeks at Easter','the buyer\'s off-limits line reaches the writer as typed');
 assert.deepEqual(inp.busy,{intake:'two weeks at Easter'},'the industry\'s usual busy season is never assumed for this buyer');
 assert.equal(decidedInput({v2:{c1:'business',c1b:'law_other'}}).busy,undefined,'no busy period said, none assumed');
 const T='2026-12-16',busy={intake:'two weeks at Easter, and tax season 15 Jan–15 Apr'},opt={roles,data:approved,busy,today:T};
 const tax={name:'Tax season',quote:'15 Jan–15 Apr',from:'2027-01-15',to:'2027-04-15',holds:['W2'],moves:'new work is practice only'};
 const withB=bs=>({...structuredClone(ok),blackouts:bs});
 assert.match(decisionsIssue(structuredClone(ok),['W1','W2'],opt),/decisions blackouts must be a list/,'busy sources with no blackouts decision are refused');
 assert.equal(decisionsIssue(withB([]),['W1','W2'],opt),null,'no busy period inside the plan is an empty list');
 assert.equal(decisionsIssue(withB([tax]),['W1','W2'],opt),null,'a quoted, dated period that holds a workflow going live before it is admitted');
 assert.match(decisionsIssue(withB([tax]),['W1','W2'],{...opt,busy:{intake:'two weeks at Easter',pack:'15 Jan–15 Apr'}}),/quote must be words copied/,'a season only the industry list names is not this buyer\'s');
 assert.match(decisionsIssue(withB([{...tax,quote:'January to April'}]),['W1','W2'],opt),/quote must be words copied/,'a period the sources never name is refused');
 assert.match(decisionsIssue(withB([{...tax,from:'15 Jan'}]),['W1','W2'],opt),/real dates/,'dates are ISO days');
 assert.match(decisionsIssue(withB([{...tax,from:'2027-05-01'}]),['W1','W2'],opt),/real dates/,'from after to is refused');
 assert.match(decisionsIssue(withB([{...tax,holds:['W9']}]),['W1','W2'],opt),/holds W9: only the plan's workflow ids/,'a held id must be a plan workflow');
 const late=withB([tax]);late.workflows[1].go_live_week=4;
 assert.match(decisionsIssue(late,['W1','W2'],opt),/W2 go_live_week 4 falls inside Tax season \(weeks 4–13\), which holds it: go live before week 4/,'a held go-live inside the period is refused with the first clear week');
 const easter=withB([{name:'Easter break',quote:'two weeks at Easter',from:'2026-12-28',to:'2027-01-08',holds:['W2'],moves:'the team is away'}]);easter.workflows[1].go_live_week=3;
 assert.match(decisionsIssue(easter,['W1','W2'],opt),/go live in week 4, the first clear week/,'a period ending inside the plan names the week after it');
 easter.workflows[1].go_live_week=4;assert.equal(decisionsIssue(easter,['W1','W2'],opt),null,'the first clear week is admitted');
 const free=withB([{...tax,holds:[]}]);free.workflows[1].go_live_week=4;
 assert.equal(decisionsIssue(free,['W1','W2'],opt),null,'a workflow where a person approves each message is not held (PD78)');
 assert.equal(decisionsIssue(structuredClone(ok),['W1','W2'],{roles,data:approved}),null,'a buyer with no busy sources is not asked for the record');
 assert.match(decisionsIssue(withB([tax]),['W1','W2'],{roles,data:approved}),/quote must be words copied/,'with no sources, a made-up busy period is refused');
 // Waits (team has no room): same first-clear-week rule as holds; a period that leaves no clear week asks the writer to
 // take it out of waits, never an order it cannot meet.
 {const close={name:'Tax season',quote:'15 Jan–15 Apr',from:'2027-01-15',to:'2027-04-15',holds:[],waits:['W2'],why:'the team is in tax season'};
  const inside=withB([close]);inside.workflows[1].go_live_week=6;
  assert.match(decisionsIssue(inside,['W1','W2'],opt),/W2 go_live_week 6 falls inside Tax season \(weeks 4–13\), which waits for it: go live before week 4/,'a waiting go-live inside the period is refused with a week the writer can use');
  inside.workflows[1].go_live_week=3;assert.equal(decisionsIssue(inside,['W1','W2'],opt),null,'a wait that starts before the period is admitted');
  assert.match(decisionsIssue(withB([{...close,waits:['W9']}]),['W1','W2'],opt),/waits W9: only the plan's workflow ids/,'a waiting id must be a plan workflow');
  const all=withB([{...close,from:'2026-12-16',to:'2027-04-15'}]);all.workflows[1].go_live_week=3;
  assert.match(decisionsIssue(all,['W1','W2'],opt),/no clear week is left in the plan, so take W2 out of waits/,'a period over the whole plan asks for the wait to be removed');
  const {moves,...noWhy}=tax;assert.match(decisionsIssue(withB([noWhy]),['W1','W2'],opt),/needs a name and why/,'a period says what it does to the team');
  assert.equal(decisionsIssue(withB([{...noWhy,why:'the team works longer days'}]),['W1','W2'],opt),null,'why is the clause');}
 assert.ok(DECISIONS_SHAPE.includes('"waits"')&&DECISIONS_SHAPE.includes('"why"')&&!DECISIONS_SHAPE.includes('"moves":"<what changes in those weeks'),'the writer is told waits and why');
 assert.ok(DECISIONS_SHAPE.includes('"blackouts"'),'the writer is told the record\'s shape');}

// v8 D-N1 (panel 16 Dec 2026, writer rule R1): a workflow's sheet rules are decided once, all five edge rows named.
{assert.equal(bad(()=>{}),null,'a sheet record with all five rules, and a null sheet, are admitted');
 assert.match(bad(d=>{delete d.workflows[1].sheet;}),/W2 sheet must be null/,'every workflow says whether it keeps rows in a sheet');
 for(const k of SHEET_RULES)assert.match(bad(d=>{d.workflows[0].sheet[k]='';}),new RegExp(`W1 sheet ${k} must say`),`a sheet with no ${k} rule is refused`);
 assert.match(bad(d=>{d.workflows[0].sheet.recurring='<how a recurring item stays>';}),/W1 sheet recurring/,'a shape placeholder is not a rule');
 assert.match(bad(d=>{d.workflows[0].sheet.file='Jobs tracker';}),/W1 sheet file must be one of its canonical_files: Weekly log/,'the sheet is one of the workflow\'s own files');
 assert.match(bad(d=>{d.workflows[0].sheet=['Weekly log'];}),/W1 sheet must be null when .* or one record/);
 assert.ok(DECISIONS_SHAPE.includes('"sheet"')&&SHEET_RULES.every(k=>DECISIONS_SHAPE.includes(`"${k}"`)),'the writer is told the sheet record\'s shape');}

// v8 D-N2 (panel 16 Dec 2026): a rule, file or tab is called by the one name decisions gives it.
{const dec={redaction_rule:'Remove card numbers.',folder_access_rule:'none',workflows:[{workflow_id:'W1',canonical_files:['Time Log','Renewal Tracker workbook'],sheet:{file:'Time Log'},messages:[{name:'Late payment reminder'}]}]};
 const at=text=>nameFindings([{section:'Build specifications',id:'W1',field:'steps',text}],dec).map(f=>f.issue).join('\n');
 assert.equal(at('Owner: log minutes in the Time Log tab and the time log, then the Monday Time Log, the Excel Renewal Tracker and the Late payment reminder under the Paste rule.'),'','defined names, a tool word before one and letter case alone pass');
 assert.match(at('Owner: open the Week Plan Log each Monday.'),/names "Week Plan Log", a file or tab decisions does not define \(Time Log, Renewal Tracker workbook, Late payment reminder\)/,'an undefined Title Case log is a finding');
 const one=text=>nameFindings([{section:'Build specifications',id:'W1',field:'steps',text}],dec)[0],file=one('Owner: open the Week Plan Log each Monday.');
 // The one exception to "a small difference is a note": the buyer would look for a file the sheet does not have.
 assert.ok(file&&!file.note&&!file.red,'a file the decisions do not define is rewritten and never holds: '+JSON.stringify(file));
 assert.equal(one('Apply the redaction rule first.').note,true,'a rule called by its field name is a founder note');
 assert.match(at('Apply the redaction rule first.'),/calls the plan's paste rule "redaction rule": its one name is the Paste rule/,'a rule\'s field name is not its name');
 assert.match(at('Follow the folder access rule.'),/"the folder access rule" without defining it/,'a rule decided as none is never cited');
 assert.match(decidedFindings({'Build specifications':[{workflow_id:'W1',steps:'Owner: fill the Week Plan Log.'}]},{decisions:dec}).map(f=>f.issue).join('\n'),/Week Plan Log/,'decidedFindings runs the names check');
 assert.ok(DECIDED_RULE.includes('NAMES RULE')&&DECISIONS_SHAPE.includes('each deadline more than one section states'),'the writer is told the names rule and that deadlines and counts are decided once');}

console.log('DECIDED_FACTS_PASS ranking, ventures and data rules from the answers; decisions checked against the data rules; every section checked by name; mechanical shapes built by code');

// v8 D-N5 (panel 16 Dec 2026, R5): which kinds of information each AI tool receives is decided against the buyer's data rules.
{const rules={never:['Card or bank numbers'],approved_tools_only:['Customer records and contact details','Company financials'],fine:['Children’s details','Health details','Marketing copy'],not_answered:['Employee files'],customer_text:'approved'};
 const w=(td,x={})=>({client_text_tool:'ChatGPT Business',other_ai_tools:['Claude Pro'],tool_data:td,...x});
 const good=[{tool:'ChatGPT Business',classes:['Customer records and contact details','Company financials']},{tool:'Claude Pro',classes:['Marketing copy']}];
 assert.equal(toolDataIssue(w(good),rules),null,'a tool data record inside the buyer\'s rules is admitted');
 assert.match(toolDataIssue(w(undefined),rules),/tool_data must list/,'a missing tool_data is refused');
 assert.match(toolDataIssue(w([good[0]]),rules),/one record for Claude Pro/,'every AI tool the workflow uses has a record');
 assert.match(toolDataIssue(w([...good,{tool:'Gemini',classes:[]}]),rules),/names Gemini/,'a record for a tool the workflow does not use is refused');
 assert.match(toolDataIssue(w([{...good[0]},{tool:'Claude Pro',classes:['Bank statements']}]),rules),/not a kind of information/,'a kind the data rules do not name is refused');
 assert.match(toolDataIssue(w([{tool:'ChatGPT Business',classes:['Customer records and contact details','Card or bank numbers']},good[1]]),rules),/never allow/,'a never kind is refused for every tool');
 assert.match(toolDataIssue(w([good[0],{tool:'Claude Pro',classes:['Company financials']}]),rules),/consumer plan and lists Company financials/,'an approved-only kind never goes to a consumer plan (financial statements to an unapproved tool)');
 assert.match(toolDataIssue(w([good[0],{tool:'Claude Pro',classes:['Employee files']}]),rules),/consumer plan/,'an unanswered kind is treated as approved-only');
 for(const k of CONSUMER_NEVER)assert.match(toolDataIssue(w([good[0],{tool:'Claude Pro',classes:[k]}]),rules),/never receives children's or health/,`${k} never go to a consumer plan, even when the buyer said fine`);
 assert.equal(toolDataIssue(w([{...good[0],classes:['Customer records and contact details','Children\'s details']},good[1]]),rules),null,'a business tool may get a kind the buyer said is fine; a straight apostrophe matches');
 assert.match(toolDataIssue(w([{tool:'ChatGPT Business',classes:['Company financials']},good[1]]),rules),/classes list Customer records/,'the customer-text tool lists the customer records kind');
 assert.equal(toolDataIssue({client_text_tool:'none',other_ai_tools:[],tool_data:[]},rules),null,'no AI tool, no records');
 const d=structuredClone(ok);d.workflows[0].tool_data=[];assert.match(decisionsIssue(d,['W1','W2'],{roles,data:approved}),/W1 tool_data needs one record for ChatGPT Business/,'decisionsIssue refuses a gap by workflow');
 assert.match(DECISIONS_SHAPE,/"tool_data":/,'the shared call is asked for tool_data');
 assert.match(DECIDED_RULE,/TOOL DATA RULE/,'every writer reads the tool data rule');
 assert.match(DECIDED_CHECK,/tool data \(/,'the review judges tool data');}
// v8 T3 (16 Dec 2026): a new seat priced on request carries one decided what-if rule naming it; the writer and review are told.
{const DF=await import('../server/decided-facts.mjs');
 const quote={tool:'Zendesk Suite',count:1,already_paid:false,workflows:['W1']};
 const t3=bad;
 assert.match(t3(d=>{d.seats.push(quote);})||'',/what-if rule whose topic names Zendesk Suite/,'a quote seat with no what-if rule is refused');
 assert.equal(t3(d=>{d.seats.push(quote);d.plan_rules.push({topic:'If the Zendesk Suite quote is above what is left',rule:'Keep the shared inbox until the next review.'});}),null,'a named what-if rule admits it');
 assert.doesNotMatch(t3(d=>{d.seats.push({...quote,already_paid:true});})||'',/what-if/,'a tool already paid for needs no what-if');
 assert.doesNotMatch(t3(d=>{d.seats.push({...quote,count:0});})||'',/what-if/,'a seat not bought needs no what-if');
 assert.match(DF.DECISIONS_SHAPE,/each what-if the plan depends on before it is known/);
 assert.match(DF.DECIDED_RULE,/WHAT-IF RULE: every branch the plan follows when something is not yet known/);
 const R=await import('../server/assessment-review.mjs');assert.match(R.DECIDED_CHECK,/what-if \(a branch the plan follows/);}
console.log('T3 what-if checks passed.');
// 6b free run, 18 Dec 2026: the HVAC owner's lead reply was printed in Finished work and again in Build specifications,
// and the second copy dropped the gas and carbon monoxide safety line; three repairs never made the copies match. The
// division's steps pasted whole plant rows over the tracker's Variance and Status formulas. One home for each text, and
// no step pastes over a worked-out column. The writer, editor and checker all carry DECIDED_RULE; the free run is the proof.
{const DF=await import('../server/decided-facts.mjs');
 assert.match(DF.DECIDED_RULE,/ONE COPY: each text is printed in full in one place only\. When that workflow's Finished work deliverable is the text itself \(or holds it\), Finished work is its home/);
 assert.match(DF.DECIDED_RULE,/never print a second copy, a shorter version or a variant of a text that Finished work prints/);
 assert.match(DF.DECIDED_RULE,/FORMULA COLUMNS RULE: a column a sheet works out itself .* is never typed or pasted over; a step that copies rows .* names the columns it copies/);
}
console.log('6b one-copy and sheet rules passed.');

// 7. Sheet designs: the hook. The writer names a tested design; code stamps its headings on the decisions, prints its
// tabs and formulas in that workflow's steps, and nothing about it can hold a Blueprint.
{const {designFor,DESIGN_ASK,SHEET_DESIGN_RULE}=await import('../server/sheet-designs.mjs');
 const {stripFills,FILL_RULE}=await import('../server/decided-fills.mjs');
 const {writerFindings}=await import('../server/blueprint-writer.mjs');
 const {fieldMax,STEPS_CEILING}=await import('../server/assessment-structure.mjs');
 const specs={
  'clock-log':{use:'clock-log',item:'Claim',day_start:'09:00',day_end:'17:00',holidays:['2027-01-01'],target_hours:8,stops_at:'drafted',who:{logged:'Customer service'}},
  'periodic-report':{use:'periodic-report',period:'week',columns:['Site','Revenue','Loads','Revenue target'],measures:[{name:'Revenue',sum:'Revenue',target_column:'Revenue target'},{name:'Revenue per load',sum:'Revenue',per:'Loads',target:50},{name:'Rows in the file',count:true}]},
  checklist:{use:'checklist',item:'Client',steps:['Bank reconciled','Questions answered'],due_day:3,money_check:true,holidays:['2027-01-01']},
  'follow-up':{use:'follow-up',item:'Action',soon_days:7,stale_days:7},
  'reminder-log':{use:'reminder-log',item:'Invoice',offsets:[1,7,14],holidays:['2027-01-18']},
  'time-log':{use:'time-log',workflows:['Close','Chase'],before:['2027-01-04','2027-01-17'],after:['2027-02-01','2027-02-07']}};
 assert.ok(DECISIONS_SHAPE.includes(DESIGN_ASK),'the shared call is asked which tested design fits');
 assert.ok(FILL_RULE.includes(SHEET_DESIGN_RULE),'the writing calls are told who writes which formulas');

 const doc=structureFixtureV3(answersFixture,{n:2}),shared=Object.fromEntries(sharedSections(2).map(h=>[h,doc.sections[h]]));
 const ranking={workflow_ranking:{planned:[{workflow_id:'W1',intake_workflow:'w2'},{workflow_id:'W2',intake_workflow:'w1'}],not_planned:[]},data_rules:approved};
 const own=Object.fromEntries(shared['Prioritized opportunities'].map(r=>[r.workflow_id,r.owner])),first=Object.values(own)[0];
 const base={...structuredClone(ok),c5_approver:first,workflows:ok.workflows.map(w=>({...w,owner:own[w.workflow_id],approver:first})),holidays:planHolidays().map(h=>({id:h.id,moves:'nothing goes live that week',live:'the daily work still runs'}))};
 const shareWith=sheet=>{const d=structuredClone(base);Object.assign(d.workflows[0].sheet,sheet);return checkShared(JSON.stringify({version:5,sections:structuredClone(shared),decisions:d}),ranking).decisions;};

 const designed=shareWith({design:specs['clock-log'],columns:{Log:['typed by the model']}});
 assert.deepEqual(designed.workflows[0].sheet.columns,{Log:designFor(designed.workflows[0].sheet).tabs[0].columns.map(c=>c.name),...Object.fromEntries(designFor(designed.workflows[0].sheet).tabs.slice(1).filter(t=>t.columns).map(t=>[t.name,t.columns.map(c=>c.name)]))},'the headings are code\'s, over anything a model typed');
 const broken=shareWith({design:{use:'clock-log'},columns:{Log:['typed by the model']}});
 assert.ok(!('columns' in broken.workflows[0].sheet),'a design that cannot be built is not refused: that sheet stays the writer\'s own, with no code stamp');

 const planned=ranking.workflow_ranking.planned.map(x=>({...x,name:x.workflow_id+' work'}));
 const fill=(decisions,sections)=>applyFills(sections,{decisions,planned,data:approved,today:'2026-12-14'});
 const steps=s=>s['Build specifications'].find(r=>r.workflow_id==='W1').steps;
 const found=(sections,decisions)=>writerFindings(sections,{decided:{decisions,ventures:null,data:approved},evidence:[],today:'2026-12-14'}).map(f=>`${f.section}: ${f.issue}`);
 const fresh=()=>structuredClone(structureFixtureV3(multiAnswersFixture,{n:2}).sections);
 const plain=shareWith({}),without=found(fill(plain,fresh()),plain);
 for(const [use,spec] of Object.entries(specs)){
  const decisions=shareWith({design:spec}),text=designFor(decisions.workflows[0].sheet)?.text;
  assert.ok(text,`${use}: the sample builds`);
  const full=fill(decisions,fresh());
  assert.equal(steps(full).split(text).length-1,1,`${use}: the tabs and formulas are printed in that workflow's steps, word for word`);
  assert.equal(steps(fill(decisions,full)).split(text).length-1,1,`${use}: a second pass does not print them twice`);
  assert.ok(!steps(stripFills(structuredClone(full),{decisions,planned,data:approved,today:'2026-12-14'})).includes(text),`${use}: review and repair calls never retype them`);
  const cleaned=structuredClone(full);cleanSections(cleaned);
  assert.ok(steps(cleaned).includes(text),`${use}: the mechanical clean-up leaves every formula as run`);
  assert.deepEqual(found(full,decisions).filter(f=>!without.includes(f)),[],`${use}: code's text raises no finding a repair could not fix`);
  assert.ok(fieldMax('Build specifications','steps')>=STEPS_CEILING+text.length+3,`${use}: code's text never uses the writer's room`);
 }
}
console.log('7 sheet design hook passed.');

// Held solo sample (27 Dec 2026): three paid tries of a made-up buyer's shared call were refused for a rule the writer
// was never shown, and no files were made. The three saved replies are the fixtures (scripts/fixtures/decisions-hold).
{const at=f=>readFileSync(new URL(`./fixtures/decisions-hold/${f}.json`,import.meta.url),'utf8'),inp=JSON.parse(at('input'));
 const shared=(raw,soft=null,facts=inp.decided_facts)=>checkShared(raw,facts,{answers:inp.answers,evidence:inp.public_vendor_evidence,today:inp.today,soft});
 for(const f of ['02-shared','03-shared','04-shared']){
  assert.ok(JSON.parse(at(f)).decisions.workflows.some(w=>w.rows?.by==='sheet'&&!w.rows.columns.length),`${f}: has a sheet step that pastes nothing`);
  assert.doesNotThrow(()=>shared(at(f)),`${f}: a sheet step pastes nothing, so no columns is the true answer`);}

 const base=JSON.parse(at('02-shared')),broken=change=>{const d=structuredClone(base);change(d.decisions,d.decisions.workflows);return JSON.stringify(d);};
 const planned=inp.decided_facts.workflow_ranking.planned;
 // A miss on an optional line: refused with its rule while a rewrite is left; settled by code and flagged after the last.
 const slips={
  c5_approver:d=>{d.c5_approver='Nobody';},plan_messages:d=>{d.plan_messages=[{name:'x'}];},
  plan_rules:d=>{d.plan_rules.push({...d.plan_rules[0]});},holidays:d=>{d.holidays.push({id:'not_a_day',moves:'x',live:'y'});},
  blackouts:d=>{d.blackouts=[{name:'x'}];},go_live_week:(d,w)=>{w[0].go_live_week=9;},baseline_week:(d,w)=>{w[0].baseline_week=9;},
  baseline_how:(d,w)=>{w[0].baseline_how='';},owner:(d,w)=>{w[0].owner='Nobody';},approver:(d,w)=>{w[0].approver='Nobody';},
  cutoff:(d,w)=>{w[0].cutoff='';},output_unit:(d,w)=>{w[0].output_unit='';},hours_freed:(d,w)=>{w[0].hours_freed=w[0].hours_now+1;},
  aim:(d,w)=>{w[0].aim={metric:'x',where:'nowhere',read_week:1};},messages:(d,w)=>{w[0].messages=[{name:'x'}];},
  access:(d,w)=>{w[0].access=[{person:'x'}];},sheet:(d,w)=>{w[0].sheet={file:'nowhere'};},setup_hours:(d,w)=>{w[0].setup_hours='a few';}};
 for(const [name,change] of Object.entries(slips)){
  const raw=broken(change),facts=name==='blackouts'?{...inp.decided_facts,busy:{intake:'The last week of each month is the close.'}}:undefined;
  assert.throws(()=>shared(raw,null,facts),new RegExp(name),`${name}: each rewrite is still told the rule`);
  const soft=[],out=shared(raw,soft,facts);
  assert.ok(soft.length&&soft.every(f=>f.section==='Workflow inventory')&&soft.some(f=>f.issue.includes(name)),`${name}: held for the founder, not the buyer`);
  // A dropped aim stays dropped (its line is left out of the print); only a rewrite is asked for one.
  if(name!=='aim')assert.doesNotThrow(()=>shared(JSON.stringify({...base,decisions:out.decisions}),null,facts),`${name}: what code settled passes the strict check`);
  const text=JSON.stringify(applyFills(structuredClone(structureFixtureV3(inp.answers,{n:planned.length}).sections),{decisions:out.decisions,planned,data:inp.decided_facts.data_rules,today:inp.today}));
  assert.doesNotMatch(text,/undefined|NaN|\[object/,`${name}: nothing broken reaches the buyer`);}

 // Still refused after the last try: what is unsafe or leaves nothing to write from.
 const stops={
  'no columns for an AI step':[(d,w)=>{w[1].rows.by='ai';},/columns must name what is pasted into the AI/],
  'data the buyer keeps out of AI':[(d,w)=>{w[0].rows={...w[0].rows,by:'ai',kind:'not listed'};},/do not allow/],
  'customer text to a consumer plan':[(d,w)=>{w[0].rows={...w[0].rows,by:'sheet'};w[0].client_text_tool='ChatGPT Plus';},/never a consumer plan/],
  'a workflow with no record':[(d,w)=>{w.pop();},/needs one record for each/],
  'no hours for the work':[(d,w)=>{w[0].hours_now=0;},/hours_now/],
  'no redaction rule':[d=>{d.redaction_rule='';},/redaction_rule/]};
 for(const [name,[change,rule]] of Object.entries(stops))assert.throws(()=>shared(broken(change),[]),rule,`${name}: never settled by code`);

 // Buyer approvals (c5): a grouping the tries never got right goes to the buyer, flagged.
 {const team={intake_version:2,v2:{c1:'owner',c5:['customer_messages','spending','pay_change'],c5_spend_over:750}},flags=[],d={...structuredClone(ok),hours_pool:{business:null,personal:null},c5_approvals:[{who:'Nobody',touches:['x']}]},args={roles,data:approved,answers:team};
  assert.match(decisionsIssue(structuredClone(d),['W1','W2'],args),/c5_approvals/);
  assert.equal(decisionsIssue(d,['W1','W2'],{...args,flags}),null);assert.deepEqual(d.c5_approvals.map(x=>x.who),['You']);assert.equal(flags.length,1);}

 // The rewrite is told the whole rule, quotes and all (the note said only "shape" before).
 {const bad=broken((d,w)=>{w[1].rows.by='ai';}),told=[];
  await assert.rejects(writeBlueprint(async m=>{told.push(m.filter(x=>x.role==='system').map(x=>x.content).join('\n'));return bad;},' RULES',JSON.stringify({answers:inp.answers,decided_facts:inp.decided_facts,public_vendor_evidence:inp.public_vendor_evidence}),{left:4},{today:inp.today}),/columns must name what is pasted/);
  assert.equal(told.length,3,'a first write and two rewrites');
  for(const sys of told.slice(1))assert.match(sys,/columns must name what is pasted into the AI when by is "ai" \(columns may be \[\] only when by is "sheet"\)\. This is rewrite/);}
 // A slip still there after the last rewrite does not stop the writer: it goes on to the next part.
 {const bad=broken((d,w)=>{w[0].cutoff='';}),asked=[];
  await writeBlueprint(async m=>{asked.push(m.filter(x=>x.role==='system').map(x=>x.content).join('\n'));return bad;},' RULES',JSON.stringify({answers:inp.answers,decided_facts:inp.decided_facts,public_vendor_evidence:inp.public_vendor_evidence}),{left:4},{today:inp.today}).catch(()=>{});
  assert.ok(asked.length>3&&!/SPLIT WRITING, SHARED PART/.test(asked[3]),'the fourth call writes the next part');}
}
console.log('held solo sample: saved replies pass, slips ship flagged, unsafe replies stop.');
