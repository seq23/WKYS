// The faults found in the 11 simulated Blueprints of 28 Dec 2026, one case each, on made-up data: no model, no network.
// Each number is the fault's row in that study. A fault only the finished-file read can catch is listed at the end, so a
// number is never silently dropped.
import assert from 'node:assert/strict';
import {FILLS,applyFills,legalGateIn,legalGateScope} from '../server/decided-fills.mjs';
import {decisionsIssue,decidedInput} from '../server/decided-facts.mjs';
import {editRecord,applyEdits} from '../server/blueprint-editor.mjs';
import {designFor,designFindings} from '../server/sheet-designs.mjs';
import {setupFacts,gatherItems} from '../server/your-setup.mjs';
import {blueprintIdText} from '../server/blueprint-notices.mjs';
import {citeIds} from '../assets/blueprint-view.js';
const wf=(i,x={})=>({workflow_id:'W'+i,owner:'Owner',approver:'Owner',cutoff:'every Monday by 10:00',canonical_fields:['Client','Date'],canonical_files:['Weekly log'],setup_hours:2,go_live_week:3,baseline_week:2,baseline_how:'The owner times the week in the Weekly log.',hours_now:4,hours_freed:3,client_text_tool:'ChatGPT Business',other_ai_tools:[],output_unit:'one reply per email',aim:{metric:'share of items closed on time',where:'Weekly log, Status column',read_week:8},messages:[],access:[],sheet:null,...x,tool_data:x.tool_data??[x.client_text_tool??'ChatGPT Business',...(x.other_ai_tools??[])].filter(t=>!/^none$/i.test(t)).map(tool=>({tool,classes:[]}))});
const seat={tool:'ChatGPT Business',count:5,for:'the finance analysts',already_paid:false,evidence_id:'E1',unit_usd_month:20};
const make=(n,{w=()=>({}),lane=()=>'business',pool={business:4*n,personal:null},seats=[seat],data={customer_text:'approved'},checker}={})=>({today:'2026-12-14',data,planned:Array.from({length:n},(_,i)=>({workflow_id:'W'+(i+1),name:'Job '+(i+1),lane:lane(i+1),...(checker?{checker}:{})})),decisions:{c5_approver:'Owner',redaction_rule:'Remove card and bank numbers before pasting.',folder_access_rule:'The five seat holders, confirmed in week 1.',plan_rules:[{topic:'pass bar',rule:'A run passes when all 5 of 5 test rows match.'},{topic:'If a Google Workspace or Coupler.io quote is above what is left',rule:'Buy no seat and keep the step by hand until the next review.'}],workflows:Array.from({length:n},(_,i)=>wf(i+1,w(i+1))),seats:seats.map(s=>({...s})),hours_pool:{...pool,fact_quote:''}}});
const blank=n=>{const s={};for(const f of FILLS){s[f.section]??=f.section==='Executive summary'?[{}]:f.section==='First five weeks'?[1,2,3,4,5].map(k=>({week:String(k),hours:'1'})):f.section==='30/60/90 roadmap'?['30','60','90'].flatMap(window=>Array.from({length:n},(_,i)=>({workflow_id:'W'+(i+1),window}))):Array.from({length:n},(_,i)=>({workflow_id:'W'+(i+1)}));for(const r of s[f.section])r[f.field]??='Wrong 99.';}return s;};

const covered=new Set(),fault=(...n)=>{for(const k of n)covered.add(k);};
const edit=(at,field,value,extra={})=>({at,field,value,...extra});
const clock={file:'Claims log',design:{use:'clock-log',item:'Claim',day_start:'09:00',day_end:'17:00',holidays:['2027-01-01'],target_hours:8,stops_at:'drafted',who:{yes:'Claims lead'}}};
const yesFiller=w=>designFor(clock,'Claims log.xlsx',w).tabs.find(t=>t.columns).columns.find(c=>c.key==='yes').who;
const dana={person:'Dana',role:'edits',tool:'Google Drive',given_by:'Dana'};

// 1: the person told to type the yes can open the file.
fault(1);
assert.equal(yesFiller({approver:'Claims lead',owner:'Dana',access:[dana]}),'Dana','an approver with no access row never fills a column');
assert.equal(yesFiller({approver:'Claims lead',owner:'Dana',access:[dana,{...dana,person:'Claims lead'}]}),'the Approver');

// 2: a sheet rule the record owns is corrected in the record, never only on one page.
fault(2);
{const decided={decisions:{workflows:[{workflow_id:'W1',sheet:{file:'Log',closed:'a row with a date',no_date:'Check'}}]}};
 const r=editRecord(decided,[edit('decisions#W1','no_date','Ask the owner')]);
 assert.equal(r.applied.length,1);assert.equal(r.decided.decisions.workflows[0].sheet.no_date,'Ask the owner');
 assert.equal(decided.decisions.workflows[0].sheet.no_date,'Check','the record passed in is never changed in place');}

// 3: who may see what. The writer never gives more access, whatever it quotes; a grant the record holds is printed by code.
fault(3);
{const d=make(2,{w:i=>i===1?{access:[dana]}:{access:[{person:'Sam Reyes',role:'Editor',tool:'Google Drive',given_by:'Dana'}]}}),answers={c4:'Sam Reyes files the invoices each week.'};
 const sam=role=>edit('decisions#W1','access',[dana,{person:'Sam Reyes',role,tool:'Google Drive',given_by:'Dana'}]);
 const more=editRecord(d,[{...sam('Owner'),quote:'Sam Reyes files the invoices'}],{answers});
 assert.equal(more.applied.length,0,'a quote never widens');assert.deepEqual(more.decided,d);assert.match(more.held[0],/Sam Reyes/,'the founder is told');
 const r=editRecord(d,[sam('Viewer')],{answers});
 assert.equal(r.applied.length,1);assert.ok(r.flags.some(f=>f.includes('Sam Reyes')),'the founder is told');
 assert.match(JSON.stringify(applyFills(blank(2),r.decided)['Build specifications']),/Sam Reyes/);}

// 4: a seat called already paid that the answers never showed says so on the cost line, and a repair of that line is
// refused by name instead of counted.
fault(4);
{const d=make(2,{seats:[{...seat,already_paid:true}]});
 decisionsIssue(d.decisions,['W1','W2'],{answers:{c10:[]}});
 assert.equal(d.decisions.seats[0].paid_check,true,'nothing in the answers shows this seat');
 const sections=applyFills(blank(2),d),line=JSON.stringify(sections['Cost assumptions']);
 assert.match(line,/check your bill/);
 const field=FILLS.find(f=>f.section==='Cost assumptions'&&/check your bill/.test(String(sections['Cost assumptions'][0][f.field]))).field;
 const r=applyEdits({sections},[edit('Cost assumptions#1',field,'Already paid, nothing to check.')],{answers:{},decided:d});
 assert.equal(r.applied.length,0,'an edit code prints over is never counted as applied');
 assert.ok(r.refused.some(x=>x.field===field));}

// 4b: page 1 reads the cost line's own fact, so it never says everything is already paid for beside "check your bill".
{const {pageOneFor}=await import('../server/blueprint-plan.mjs'),answers={v2:{wf:[{id:'a',name:'Invoices'}]}};
 const said=shown=>{const d=make(2,{seats:[{...seat,already_paid:true}]});decisionsIssue(d.decisions,['W1','W2'],{answers:shown});const sections=applyFills(blank(2),d);return [pageOneFor(answers,sections).options_line,JSON.stringify(sections['Cost assumptions'])];};
 const [line,costs]=said({c10:[]});assert.match(costs,/check your bill/);
 assert.match(line,/check your bill before week 1: the plan assumes it already includes .+ seats? /);assert.doesNotMatch(line,/everything uses/);
 // A seat two people share is one phrase in that sentence, never split by the cost line's own semicolon.
 const two=d=>({'Cost assumptions':[{recurring_cost:`None: uses ${d}, taken as already paid for: check your bill covers all of them before week 1`}]});
 assert.match(pageOneFor(answers,two('2 ChatGPT Business seats for Finance analyst; Claims lead')).options_line,/already includes 2 ChatGPT Business seats for Finance analyst and Claims lead; everything else/);
 const both={'Cost assumptions':[...two('2 ChatGPT Business seats for Finance analyst; Claims lead')['Cost assumptions'],...two('1 Google Workspace seat for You')['Cost assumptions']]};
 assert.match(pageOneFor(answers,both).options_line,/for Finance analyst and Claims lead, plus 1 Google Workspace seat for you; everything else/);
 assert.match(pageOneFor(answers,two("2 ChatGPT Business seats for You; Youth coordinator")).options_line,/seats for you and Youth coordinator; everything else/);
 assert.equal(pageOneFor(answers,{}).options_line,'No new tools; everything uses what you already pay for.');}
// 4c: a seat is shown as paid only by their own software row, on that plan; a tick ("pay for or may use") is not proof.
{const {seatsShown}=await import('../server/decided-facts.mjs'),five={tool:'ChatGPT Business seats',count:5},one={tool:'Microsoft Copilot',count:1};
 assert.equal(seatsShown({tool:'ChatGPT Plus',count:1},{v2:{wf:[],c8:['chatgpt_plus'],c10:[]}}),false,'a tick alone');
 assert.equal(seatsShown(five,{c10:[{tool:'ChatGPT',plan:'Free',seats:5}]}),false,'free seats are not business seats');
 assert.equal(seatsShown(five,{c10:[{tool:'ChatGPT',plan:'Plus',seats:5}]}),false,'another plan');
 assert.equal(seatsShown(five,{c8:['chatgpt_free'],c10:[{tool:'ChatGPT',seats:5}]}),false,'the only plan they ticked is free');
 assert.equal(seatsShown(five,{c8:['chatgpt_business'],c10:[{tool:'ChatGPT',seats:5}]}),true);
 assert.equal(seatsShown(five,{c10:[{tool:'ChatGPT',plan:'Business',seats:4}]}),false,'too few seats');
 assert.equal(seatsShown(one,{c8:['copilot'],c10:[{tool:'Microsoft Copilot',usd:30}]}),true);
 assert.equal(seatsShown({tool:'Claude Pro',count:1},{c10:[{tool:'Claude',plan:'Pro',usd:20}]}),true);}
// A seat still to be checked takes the one free record ahead of one already shown, so its line is printed.
{const {seatCarriers}=await import('../server/decided-fills.mjs'),s=(tool,more={})=>({tool,count:1,already_paid:true,...more});
 assert.equal(seatCarriers({seats:[s('A'),s('B',{paid_check:true})],ws:new Map([['W1',{workflow_id:'W1',client_text_tool:'A',other_ai_tools:['B']}]])}).at.get('W1').tool,'B');}

// 8: the number to watch is the cell the plan names.
fault(8);
{const text=designFor(clock,'Claims log.xlsx',{aim:{metric:'share logged to sent in time',where:'Claims log, Summary B11'}}).text;
 assert.match(text,/The number you watch is Summary B11: [^.]+\. Sheet checks: /);
 assert.doesNotMatch(text,/share logged to sent in time/,'the cell is named by its own label only');
 assert.match(designFor(clock,'Claims log.xlsx',{aim:{metric:'x',where:'the log'}}).text,/Where to read the result: /);}

// 9: the folder rule has one owner, the record: the writer's own word never changes it, the founder is told what was asked,
// and the record's rule is what prints.
fault(9);
{const d=make(2),open=edit('decisions#plan','folder_access_rule','Anyone with the link may open the folder.');
 const x=editRecord(d,[{...open,narrows:true}]);assert.equal(x.applied.length,0);assert.deepEqual(x.decided,d);assert.match(x.held[0],/Anyone with the link/);
 const printed=JSON.stringify(applyFills(blank(2),x.decided)['Executive summary']);
 assert.ok(printed.includes(d.decisions.folder_access_rule.replace(/\.$/,'')));assert.doesNotMatch(printed,/Anyone with the link/);}

// 10: when only the AI step waits for counsel, the stop says so.
fault(10);
{const d=make(2,{w:i=>({approver:'CFO',go_live_week:3,...(i===1?{legal_waits:'ai_step'}:{})})}),s=blank(2);
 s['Workflow inventory']=[{workflow_id:'W1',legal_check:'May the draft make this claim'},{workflow_id:'W2',legal_check:'May the list be sent'}];
 const rows=applyFills(s,d)['Prioritized opportunities'],scope=id=>legalGateScope(rows.find(r=>r.workflow_id===id).effort);
 assert.equal(scope('W1'),'ai_step');assert.equal(scope('W2'),'workflow');
 assert.ok(legalGateIn(rows.find(r=>r.workflow_id==='W1').effort));}

// 12, 17: written build steps beside a built sheet are sent back.
fault(12,17);
{const sheet={file:'Requests tab',closed:'a row whose Status is Complete',design:{use:'follow-up',item:'Client',done_word:'Complete'}};
 const found=designFindings({'Build specifications':[{workflow_id:'W1',steps:'Add the Status column formula: =IF(B2="","",B2+3)'}]},{workflows:[{workflow_id:'W1',sheet}]});
 assert.ok(found.some(f=>/second sheet/.test(f.issue)),JSON.stringify(found));}

// 13, 20: no mail is connected to the AI where the record keeps customer rows out of the inbox route.
fault(13,20);
{const keys=decisions=>gatherItems(setupFacts({c9:'google'},{decisions})).map(i=>i.key);
 assert.ok(keys(null).includes('mail'),'control: without the record the item is offered');
 assert.ok(!keys({workflows:[{workflow_id:'W1',client_text_tool:'ChatGPT Business',rows:{what:'client requests',kind:'Customer records and contact details',columns:['Date'],never:[],by:'ai'}}]}).includes('mail'));}

// 14, 18: no season or year-end peak the buyer never mentioned.
fault(14,18);
assert.equal(decidedInput({c1:'Bookkeeping for small shops'}).busy,undefined);

// 15, 24: the Blueprint's ID is the ID, nothing, or "assigned at publication": never "none".
fault(15,24);
for(const [id,opt] of [[undefined,{}],['',{}],['none',{}],['none',{preview:true}]])
 assert.ok(['','assigned at publication'].includes(blueprintIdText(id,opt)),String(id));

// 16: a spreadsheet formula is never rewritten as a source citation.
fault(16);
{const formula='=IF(ISBLANK(I2),MAX(0,TODAY()-E2),0)';assert.equal(citeIds(formula,new Map([['E2',2]])),formula);}

// What no record owns: two passages of free prose that disagree, or a step that cannot be followed. Only a read of the
// finished file finds these.
const FINISHED_FILE_READ=[5,6,7,11,19,21,22,23,25];
for(let n=1;n<=25;n++)assert.ok(covered.has(n)!==FINISHED_FILE_READ.includes(n),'fault '+n+' needs a case or a place on the list');
console.log('Known faults: '+covered.size+' of 25 have a case; the other '+FINISHED_FILE_READ.length+' need the finished-file read.');
