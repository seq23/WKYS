// R4c card parts (frozen design v7; P4 step 4): the model writes the card, code writes the expert lens, the stop line,
// the approval point and the per-card line. Every new key is admitted by the checker that owns it.
import assert from 'node:assert/strict';
import {cleanSections} from '../server/decided-facts.mjs';
import {CARD,LIST_SEP,listItems,joinList,cardFrame,cardFrames,cardIssue,cardContext,cardKinds,cardAreas,perCardLine,approvalPoint,numberedSteps,NO_INTAKE_WORKFLOW} from '../server/card-parts.mjs';
import {ROW_TEXT} from '../server/money-keep.mjs';
import {line} from '../server/line-sets.mjs';
import {schema,writtenSections,parseStructure,structurePrompt,inferVersion,CURRENT_VERSION} from '../server/assessment-structure.mjs';
import {checkPart,PART_SECTIONS,FINISH_SECTIONS,GROWTH_SECTIONS,SPONSOR_SECTIONS,sharedSections,partPrompt,writeBlueprint,VERSION} from '../server/blueprint-writer.mjs';
import {answersFixture,multiAnswersFixture,structureFixtureV3,cardFixture,writerReply} from './assessment-structure-fixture.mjs';

const v2=(o={})=>({intake_version:2,v2:{c1:'owner',c1b:'home_services',c5:['customer_messages','spending'],c5_spend_over:'750',wf:[{id:'wf_a',name:'Dispatch board',needed:'not_sure'},{id:'wf_b',name:'Estimate follow-up',needed:'duplicates',needed_other:'CRM reminders'},{id:'wf_c',name:'Permit log',needed:'required'},{id:'wf_d',name:'Callbacks',needed:'used'}],...o}});

// 1. Admission covers every key the writer asks for: each section the current version writes is owned by exactly one
// call's checker (shared, part or finishing), and a part reply with a key its checker does not know is refused.
{const owned=[...sharedSections(15,true),...PART_SECTIONS,...FINISH_SECTIONS,...GROWTH_SECTIONS,...SPONSOR_SECTIONS];
 for(const s of writtenSections(VERSION,15,true,true))assert.equal(owned.filter(h=>h===s.heading).length,1,`${s.heading} is admitted by exactly one writer call`);
 assert.equal(VERSION,CURRENT_VERSION);assert.equal(VERSION,5);
 assert.ok(PART_SECTIONS.includes(CARD),'the Workflow card is written and admitted by the part calls');
 assert.ok(partPrompt(['W1'],1).includes(CARD)&&structurePrompt().includes('card_context.kinds'),'the part prompt asks for the card and its closed kind list');
 const doc=structureFixtureV3(multiAnswersFixture,{n:3}),part=JSON.parse(writerReply(doc,[{role:'system',content:partPrompt(['W1','W2'],3)}]));
 assert.ok(checkPart(JSON.stringify(part),['W1','W2'],3));
 const extra={...part,sections:{...part.sections,'Workflow growth':[]}};
 assert.throws(()=>checkPart(JSON.stringify(extra),['W1','W2'],3),/Unexpected version or section set/,'a new key the checker does not know: admission refuses');
 const {[CARD]:_,...without}=part.sections;
 assert.throws(()=>checkPart(JSON.stringify({...part,sections:without}),['W1','W2'],3),/Unexpected version or section set/,'a part without its card: refused');
 const v4={...part,version:4};assert.throws(()=>checkPart(JSON.stringify(v4),['W1','W2'],3),/Unexpected version/,'a version 4 part (no card era) is refused by the version 5 writer');
 const oneCard={...part,sections:{...part.sections,[CARD]:part.sections[CARD].slice(0,1)}};
 assert.throws(()=>checkPart(JSON.stringify(oneCard),['W1','W2'],3),/Missing workflow coverage: Workflow card/);}

// 2. The card's own fields: closed kind, the buyer's own workflow row, list counts, who does each step.
{const ctx=cardContext(v2()),ok=cardFixture('W1');
 assert.equal(cardIssue([{...ok,expert_kind:'dispatch'}],ctx),null);
 assert.equal(cardIssue([{...ok,intake_workflow:'wf_a'}],ctx),null);
 assert.match(cardIssue([{...ok,expert_kind:'a veteran wizard'}],ctx),/expert_kind must be one of/);
 assert.match(cardIssue([{...ok,intake_workflow:'wf_zz'}],ctx),/intake_workflow must be one of/);
 assert.match(cardIssue([{...ok,mistakes:'Only one mistake'}],ctx),/mistakes needs 2 to 3/);
 assert.match(cardIssue([{...ok,recommendations:Array(6).fill('Do the thing: wins time').join(LIST_SEP)}],ctx),/recommendations needs 3 to 5/);
 assert.match(cardIssue([{...ok,steps:['AI: drafts it','Office manager: checks it','then it is sent'].join(LIST_SEP)}],ctx),/must each give who does it/);
 // v8 D-N2: a step is {who, action}; code writes the opener, so it cannot be lost, and a step with no who is refused.
 assert.equal(joinList([{who:'Office manager',action:'checks it'},{who:'AI:',action:'drafts it'}]),'Office manager: checks it'+LIST_SEP+'AI: drafts it');
 assert.equal(cardIssue([{...ok,steps:[{who:'AI',action:'drafts it'},{who:'Office manager',action:'checks it'},{who:'Owner',action:'sends it'}]}],ctx),null);
 assert.match(cardIssue([{...ok,steps:[{who:'AI',action:'drafts it'},{who:'',action:'checks it'},{who:'Owner',action:'sends it'}]}],ctx),/must each give who does it/);
 assert.match(cardIssue([{...ok,steps:'AI: drafts it'+LIST_SEP+'Owner: checks it'}],ctx),/steps needs 3 to 12/);
 assert.deepEqual(numberedSteps(ok).map(s=>s.slice(0,3)),['1. ','2. ','3. ','4. '],'code numbers the steps');
 // K8 (trial 15 Dec 2026): the writer returns lists as JSON arrays, so a step quoting a pipe table stays one step.
 {const steps=['Office manager: opens the sheet','AI: fills the table | Client | Due | Amount | from the marked rows','Owner: checks it','AI: sends it'];
  const rows={[CARD]:[{...ok,steps}]};cleanSections(rows);
  assert.equal(listItems(rows[CARD][0].steps).length,4,'a pipe table inside a step is not split into steps');
  assert.equal(cardIssue(rows[CARD],ctx),null,'the array card is admitted');
  assert.equal(listItems(joinList(['a ¦ b','c'])).length,2,'a typed ¦ inside an item never splits it');
  assert.equal(listItems('AI: drafts it | Owner: checks it | AI: sends it').length,3,'lists stored before 15 Dec 2026 still read');}
 // A home-services kind is not a law-firm kind: the pack decides the list, never the model.
 assert.ok(cardKinds('home_services').includes('dispatch')&&!cardKinds('law_pi').includes('dispatch'));
 assert.match(cardIssue([{...ok,expert_kind:'dispatch'}],cardContext({intake_version:2,v2:{c1:'owner',c1b:'law_pi',wf:[]}})),/expert_kind/);}

// 3. End to end through admission: parseStructure refuses a version 5 card with a bad kind; stored version 4 still parses.
{const a=answersFixture,d=structureFixtureV3(a,{n:1});
 assert.equal(parseStructure(JSON.stringify(d),a,{version:5}).version,5);
 const bad=structuredClone(d);bad.sections[CARD][0].expert_kind='astrologer';
 assert.throws(()=>parseStructure(JSON.stringify(bad),a,{version:5}),/Workflow card W1 expert_kind/);
 const old=structureFixtureV3(a,{n:1,version:4});assert.ok(!(CARD in old.sections));assert.equal(parseStructure(JSON.stringify(old),a).version,4,'a stored version 4 report still parses');
 assert.equal(inferVersion(d.sections),5);assert.equal(inferVersion(old.sections),4);}

// 4. The code parts. EXPERT LENS from the pack table; "(process only)" for a licensed role.
{const f=cardFrame({workflow_id:'W1',expert_kind:'dispatch',intake_workflow:'wf_a'},v2(),{name:'Dispatch board',approver:'Office manager'});
 assert.equal(f.lens,"EXPERT LENS: a veteran HVAC dispatcher");
 const law=cardFrame({workflow_id:'W1',expert_kind:'demands',intake_workflow:NO_INTAKE_WORKFLOW},{intake_version:2,v2:{c1:'owner',c1b:'law_pi',wf:[]}});
 assert.ok(law.lens.endsWith(line('expert_lens_licensed_suffix'))&&law.lens.includes('PI pre-litigation attorney'),law.lens);
 assert.throws(()=>cardFrame({workflow_id:'W1',expert_kind:'wizard',intake_workflow:'added'},v2()),/not one of this pack's kinds/);}
// STOP OR SIMPLIFY FIRST? from the buyer's own pick; the fixed check question when there is none.
{const a=v2(),stop=id=>cardFrame({workflow_id:'W1',expert_kind:'dispatch',intake_workflow:id},a,{name:'Dispatch board'}).stop;
 assert.equal(stop('wf_a'),ROW_TEXT.stop_test);
 assert.equal(stop('wf_b'),ROW_TEXT.stop_merge('CRM reminders'));
 assert.equal(stop('wf_c'),ROW_TEXT.stop_keep);
 assert.equal(stop('wf_d'),ROW_TEXT.stop_used,'item 19: "used" is the buyer\'s yes, so the check question never prints');
 assert.ok(!/would anyone ask/.test(stop('wf_d')),'no "would anyone ask" where the buyer already said yes');
 assert.equal(stop(NO_INTAKE_WORKFLOW),ROW_TEXT.stop_ask('Dispatch board'));
 // Item 19: no answer to "would anyone notice", but the row says a customer's call or form starts it, or a payment ends it.
 const rows=[{id:'e1',starts:'form'},{id:'e2',starts:'call'},{id:'e3',ends:'payment'},{id:'e4',o_after_hours:'yes'},{id:'e5',starts:'spreadsheet',ends:'document'},{id:'e6',starts:'form',needed:'duplicates',needed_other:'the CRM'}];
 const st=id=>cardFrame({workflow_id:'W1',expert_kind:'dispatch',intake_workflow:id},v2({wf:rows}),{name:'Lead replies'}).stop;
 for(const id of ['e1','e2','e3','e4']){assert.equal(st(id),ROW_TEXT.stop_customer,id+' starts with, or ends in, something a customer waits on');assert.ok(!/would anyone ask/.test(st(id)));}
 assert.equal(st('e5'),ROW_TEXT.stop_ask('Lead replies'),'an internal sheet-to-document job still gets the check question');
 assert.equal(st('e6'),ROW_TEXT.stop_merge('the CRM'),'the buyer\'s own answer wins over the row\'s picks');}
// The APPROVAL POINT: the buyer's C5 picks (bank and payment changes always on), their limit, the trade's person-only
// acts and who signs off.
{const p=approvalPoint(v2({trade:{regulated_acts:['write_bond','not_a_real_act']}}),{family:'owner',approver:'Office manager'});
 assert.equal(p.who,'Office manager');
 assert.ok(p.line.startsWith('Office manager must approve')&&p.line.includes('Messages to customers')&&p.line.includes('spending over $750')&&p.line.includes('Changes to bank or payment details'),p.line);
 assert.deepEqual(p.acts,[line('act_write_bond')],'unknown act ids are dropped, never printed');
 const none=approvalPoint({intake_version:2,v2:{c1:'solo',c1b:'accounting'}},{family:'solo',approver:'Bookkeeper'});
 assert.ok(none.line.startsWith('You approve before')&&none.line.includes('Changes to bank or payment details'),'a solo plan: the buyer signs off, and pay changes are locked on: '+none.line);
 assert.equal(approvalPoint(v2(),{family:'owner'}).who,'The owner');
 // Free run 27 Dec 2026: the slide read "Team leads approves". Whoever signs off, the verb agrees.
 assert.ok(approvalPoint(v2(),{family:'owner',approver:'Team leads'}).line.startsWith('Team leads must approve before'));
 // Who approves each kind (free run of 18 Dec 2026: the Team lead printed for customer messages and spend the buyer gave
 // the COO): groups that cover every label print one sentence each; groups that leave a label out never print.
 const labels=['Messages to customers','Spending over an amount','Changes to bank or payment details'];
 const split=approvalPoint(v2(),{family:'owner',approver:'Team lead',approvals:[{who:'COO',touches:labels.slice(0,2)},{who:'Office manager',touches:[labels[2]]}]});
 assert.equal(split.line,'COO must approve before any step goes ahead that touches: Messages to customers; spending over $750. Office manager must approve before any step goes ahead that touches: Changes to bank or payment details.',split.line);
 assert.ok(!split.line.includes('Team lead'),'the per-workflow approver never replaces the buyer\'s split');
 const partial=approvalPoint(v2(),{family:'owner',approver:'Office manager',approvals:[{who:'COO',touches:labels.slice(0,1)}]});
 assert.ok(partial.line.startsWith('Office manager must approve')&&partial.line.includes('spending over $750'),'a split that leaves a label out falls back to one approver: '+partial.line);
 // No amount answered (free run 27 Dec 2026, "Spending over an amount"): the line says who sets the limit.
 const open=v2({c5_spend_over:''});
 assert.match(approvalPoint(open,{family:'solo'}).line,/^You approve before any step goes ahead that touches: .*spending over a limit you set/);
 assert.match(approvalPoint(open,{family:'owner',approver:'Team lead',approvals:[{who:'COO',touches:labels.slice(0,2)},{who:'Office manager',touches:[labels[2]]}]}).line,/spending over a limit set by COO\./);
 assert.doesNotMatch(approvalPoint(open,{family:'pe',approver:'CFO'}).line,/an amount/);
 assert.equal(approvalPoint(v2(),{family:'pe'}).who,'The designated approver','no decision: no role is guessed');
 assert.equal(approvalPoint(v2(),{family:'multi_venture'}).who,'The founder');
 assert.equal(approvalPoint(v2(),{family:'pe',approver:'COO or CFO'}).line.split(' must approve')[0],'COO or CFO','the decided approver prints as decided');}
// The R4b per-card line: regulated areas only, bracket picked by code, the rest of the line word for word.
{assert.deepEqual(cardAreas('accounting','season capacity'),['tax','accounting']);
 assert.deepEqual(cardAreas('pro_services','outreach'),[]);
 assert.deepEqual(cardAreas('pro_services','cash and AR'),['financial']);
 assert.deepEqual(cardAreas('home_services','dispatch'),['safety']);
 assert.equal(perCardLine([]),null);
 const pinned=line('r4b_per_card_line'),l=perCardLine(['tax','accounting']);
 assert.equal(l,pinned.replace(/\[[^\]]+\]/,'tax / accounting'));assert.ok(!/\[|\]/.test(l));
 assert.equal(cardFrame({workflow_id:'W1',expert_kind:'outreach',intake_workflow:'added'},{intake_version:2,v2:{c1:'owner',c1b:'pro_services'}}).per_card_line,null);}
// cardFrames reads the whole document in rank order with each workflow's name and supervisor.
{const a=multiAnswersFixture,d=structureFixtureV3(a,{n:3});const frames=cardFrames(d.sections,a,'owner');
 assert.deepEqual(frames.map(f=>f.workflow_id),['W1','W2','W3']);
 assert.ok(frames.every(f=>f.lens.startsWith('EXPERT LENS: ')&&f.stop&&f.approval.line&&f.per_card_line),'every card carries all four code parts');
 // The card prints the plan's one decided approver for its workflow, never the role that checks the AI's daily work
 // (free runs of 14 Dec 2026: an analyst and an editor were printed as approving spend the buyer kept for a C-level role).
 const ws=['W1','W2','W3'].map((workflow_id,i)=>({workflow_id,approver:i===1?'Founder and COO':''}));
 const by=cardFrames(d.sections,a,'pe',{c5_approver:'COO or CFO',workflows:ws});
 assert.deepEqual(by.map(f=>f.approval.who),['COO or CFO','Founder and COO','COO or CFO']);
 const supervisors=d.sections['AI workforce blueprint'].map(r=>r.supervisor);
 assert.ok(cardFrames(d.sections,a,'pe').every(f=>!supervisors.includes(f.approval.who)),'the daily checker is never read as the approver');}

// 5. The split writer writes, admits and merges a card for every workflow, at version 5, and passes the buyer's own
// workflow rows to the part calls.
{const a=multiAnswersFixture,doc=structureFixtureV3(a,{n:3});const seen=[];
 const run=async messages=>{const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');if(/WORKFLOW PART/.test(sys))seen.push(JSON.parse(messages.find(m=>m.role==='user').content).card_context);return writerReply(doc,messages);};
 const input=JSON.stringify({answers:a,card_context:cardContext(v2())});
 const out=await writeBlueprint(run,' RULES',input);const merged=JSON.parse(out.raw);
 assert.equal(merged.version,5);assert.deepEqual(merged.sections[CARD].map(r=>r.workflow_id),['W1','W2','W3']);
 assert.ok(seen.length&&seen.every(c=>c.kinds.includes('dispatch')&&c.workflows.some(w=>w.id==='wf_a')),'each part call receives the card context');
 // A card the model writes with a kind outside the buyer's pack is a structure refusal of that part (its one rewrite).
 const badDoc=structuredClone(doc);badDoc.sections[CARD][1].expert_kind='astrologer';let calls=0;
 const run2=async messages=>{calls++;const sys=messages.map(m=>m.content).join('\n');if(/failed structure admission: Workflow card W2 expert_kind/.test(sys))return writerReply(doc,messages);return writerReply(badDoc,messages);};
 const budget={left:1};const out2=await writeBlueprint(run2,' RULES',input,budget);
 assert.equal(out2.repairs,1,'the bad card was rewritten once');assert.equal(JSON.parse(out2.raw).sections[CARD][1].expert_kind,'cash and AR');}
console.log('card parts: ok');

// Every expert kind a card or growth move may name is a real role in every pack: no design note, internal id or
// word about how the Blueprint is made can print as an expert lens (coordinator review of #142, 12 Dec 2026).
{const {PACKS,expertRole}=await import('../server/packs.mjs');const {cardKinds:kinds}=await import('../server/card-parts.mjs');
 for(const id of Object.keys(PACKS))for(const k of kinds(id)){const r=expertRole(id,k,{});if(!r)continue;
  assert.ok(!/\bengine\b|\(R\d|\bPD\d|curveball|\bnote\b/i.test(r.role),`${id}/${k}: an expert lens must be a role, got "${r.role.slice(0,80)}"`);}}
{const {expertRole}=await import('../server/packs.mjs');assert.ok(!/business businesses/.test(expertRole('other','cash and AR',{}).role),'the Other pack reads "small businesses", never "small business businesses"');}
// Class B: a multi-venture card prints its own venture's sign-off answer word for word, never the plan-wide approver.
{const {readFileSync}=await import('node:fs');const {cardPackId}=await import('../server/card-parts.mjs');
 const a={...answersFixture,intake_version:2,...JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-multi-venture-v2.json',import.meta.url),'utf8'))},kind=cardKinds(cardPackId(a))[0];
 const fieldnote=a.v2.wf.find(w=>w.venture==='Fieldnote').id,loop=a.v2.wf.find(w=>w.venture==='Loop Labs').id;
 const frames=cardFrames({[CARD]:[{workflow_id:'W1',intake_workflow:loop,expert_kind:kind},{workflow_id:'W2',intake_workflow:fieldnote,expert_kind:kind}]},a,'multi_venture',{c5_approver:'Founder and COO',workflows:[]});
 assert.match(frames[0].approval.line,/For Loop Labs you answered: "COO approves anything sent to investors"\.$/);
 assert.match(frames[1].approval.line,/^You approve .* For Fieldnote you answered: "Me \(every sponsor reply and sponsor pricing\)"\.$/);
 assert.ok(frames.every(f=>!/Founder and COO/.test(f.approval.line)),'the plan-wide joint approver is never printed on a venture card');
 assert.equal(approvalPoint(answersFixture,{family:'owner',approver:'Owner'}).who,'Owner','a single business keeps its decided approver');}
console.log('card parts: venture sign-off ok');
