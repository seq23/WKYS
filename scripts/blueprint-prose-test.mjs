import assert from 'node:assert/strict';
// P4 step 6: the six prose checks ported from closed #103 (server/blueprint-prose.mjs) judge what a later writer call
// wrote against the facts sheet (its input and the shared sections), go back to that call as its one rewrite, and ride
// into the review rounds (structureFindings) when still open.
import {numberFindings,productFindings,ownerFindings,internalFindings,emergencyReplyFindings,calendarNote,proseFindings,knownNumbers} from '../server/blueprint-prose.mjs';
import {EMERGENCY_LINE} from '../server/blueprint-plan.mjs';
import {writeBlueprint,writerFindings,PART_SECTIONS,FINISH_SECTIONS,GROWTH_SECTIONS,SPONSOR_SECTIONS} from '../server/blueprint-writer.mjs';
import {structureFindings} from '../server/blueprint-buyer-read.mjs';
import {structureFixtureV3,writerReply,multiAnswersFixture} from './assessment-structure-fixture.mjs';

const today='2026-12-14';
const input={answers:{team_roles:'Office manager, two estimators',hours_admin:'6 hours a week on invoices',tools:'QuickBooks Online'},public_vendor_evidence:[{id:'E1',product:'Zapier'}]};
const shared={'Prioritized opportunities':[{workflow_id:'W1',owner:'Office manager',hours_week:'6'}],'Workflow inventory':[{workflow_id:'W1',name:'Invoice chasing',tools:'QuickBooks Online, Zapier'}]};
const ctx={facts:[JSON.stringify(input)],shared};
const row=f=>({'Acceptance and rollback':[{workflow_id:'W1',...f}]});

// 1. numbers: the buyer's own figure and its month/year forms pass; an equation's shown result passes; a figure no
// answer states is refused; sample fields (a prompt, an example) are never read.
assert.deepEqual(numberFindings(row({test:'x',expected:'y',failure_action:'Six hours a week, 6 hours, about 26 hours a month, 312 hours a year.'}),ctx),[]);
assert.deepEqual(numberFindings(row({failure_action:'4 bids x 1.5 hours = 6 hours a week; restated, the 6 hours stay.'}),ctx),[],'equation operands and result are plan-facts\' to judge');
{const f=numberFindings(row({failure_action:'This saves 37 hours a week and 40% of rework.'}),ctx);
 assert.equal(f.length,2,'an untraced hours figure and an untraced percent are both refused');assert.match(f[0].issue,/37 hours/);assert.equal(f[0].section,'Acceptance and rollback');}
assert.equal(numberFindings(row({failure_action:'It frees $4,200 a month.'}),ctx).length,1,'a money figure no answer states is refused');
assert.deepEqual(numberFindings(row({prompt:'Invoice 4471 for $9,812.50, 37 hours'}),ctx),[],'sample text is not a plan claim');
assert.ok(knownNumbers(ctx,{}).has(312),'6 hours a week is 312 a year');

// 2. products: a catalog product only when the facts sheet names it; a product to verify in an open field is no pick.
assert.deepEqual(productFindings(row({failure_action:'Pause the Zapier step and chase by hand in QuickBooks Online.'}),ctx),[]);
{const f=productFindings(row({failure_action:'Move the chase into HubSpot.'}),ctx);assert.equal(f.length,1);assert.match(f[0].issue,/HubSpot/);}
assert.deepEqual(productFindings(row({unknowns:'Whether they already pay for HubSpot.'}),ctx),[],'unknowns may name a product to check');
assert.deepEqual(productFindings(row({failure_action:'make the first call and keep slack in the week'}),ctx),[],'ordinary words are not product names');
assert.deepEqual(productFindings(row({failure_action:'keep a kit, buffer the day, meet in the square and add the stripe later at skool'}),ctx),[],'the index names that are also ordinary words are not products');
// Tool names that are also plain words (Front, Ramp, Wave and the rest of the index's) are read as words unless written as
// a name mid-sentence, and are not refused at all when the facts sheet names them.
assert.deepEqual(productFindings(row({failure_action:'Front desk staff greet the client. Ramp up the outreach, then ride the wave of replies.'}),ctx),[],'plain words that start a sentence or are lower case');
assert.deepEqual(productFindings(row({failure_action:'keep a loom, zoom in on upkeep and stay crisp at the front of the queue; a tally with gusto is workable'}),ctx),[],'lower-case plain words');
assert.deepEqual(productFindings(row({failure_action:'Pilot the first batch. Close the week, then jump to level two. Anchor each reminder to a date and thread the replies; the pilot ends on Friday.'}),ctx),[],'newly listed names that are ordinary words, with no word list to keep');
{ // Every listed one-word name, used as an ordinary word, is never read as the tool: the list may grow, this holds.
 const {VENDOR_PRICES}=await import('../server/vendor-prices.mjs');const plain=[...new Set(VENDOR_PRICES.map(e=>e.product))].filter(p=>/^(?:[A-Z][a-z]+|[A-Z]+)$/.test(p)&&p.length>=4&&p!=='Zapier');
 assert(plain.length>50);
 for(const p of plain){assert.deepEqual(productFindings(row({failure_action:`${p[0]+p.slice(1).toLowerCase()} the list first. Then ${p.toLowerCase()} the rest.`}),ctx),[],p+' as a word');
  assert.equal(productFindings(row({failure_action:`Move the replies into ${p} on the first day.`}),ctx).some(f=>f.issue.includes('names '+p+',')),true,p+' as a name');}
}
for(const name of ['Front','Ramp','Wave','Loom','Zoom']){const f=productFindings(row({failure_action:`Move the replies into ${name} on Monday.`}),ctx);assert.equal(f.length,1,name);assert.match(f[0].issue,new RegExp('names '+name+','));}
assert.deepEqual(productFindings(row({failure_action:'Send the invoice from Wave on Monday.'}),{...ctx,facts:[...ctx.facts,'They already bill clients in Wave.']}),[],'a tool the facts sheet names is the buyer\'s own');

// 3. owners: a role the facts sheet gives work to (shared owners, the buyer's team roles, the buyer) passes.
assert.deepEqual(ownerFindings({'30/60/90 roadmap':[{workflow_id:'W1',owner:'The office manager'},{workflow_id:'W1',owner:'One of the estimators'},{workflow_id:'W1',owner:'You'}]},ctx),[]);
{const f=ownerFindings({'30/60/90 roadmap':[{workflow_id:'W1',owner:'Chief revenue officer'}]},ctx);assert.equal(f.length,1);assert.match(f[0].issue,/Chief revenue officer/);}
assert.deepEqual(ownerFindings({'30/60/90 roadmap':[{workflow_id:'W1',owner:''}]},ctx),[],'an empty owner is admission\'s own refusal');

// 4a. The buyer's own CHECK: label is not an internal line; a note of ours, or Facts used before a label, still is.
{const prompt=[{workflow_id:'W1',prompt:'Write CHECK: Unclear when you cannot tell.'}],hits=t=>internalFindings({...row({failure_action:t}),'Personalized prompt library':prompt}).length;
 assert.equal(hits('Stop there. CHECK: Unclear means you phone the client.'),0,'the label');assert.equal(hits('Stop there. CHECK: hours match W1.'),1,'our note');assert.equal(hits('Facts used: hours. CHECK: Unclear means you phone.'),1,'Facts used is never excused by a label');}
// 4. internal lines: CHECK:, Facts used and a bracketed evidence tag outside the evidence sections.
for(const t of ['Done. CHECK: hours match W1.','Facts used: hours_admin.','Use the flow (E1) each night.'])assert.equal(internalFindings(row({failure_action:t})).length,1,t);
assert.equal(internalFindings({'Personalized prompt library':[{workflow_id:'W1',prompt:'Quote the source. CHECK: Not in the procedure, if it is not there; otherwise CHECK: none.'}]}).length,0,'a CHECK line in a prompt is the buyer\'s marker, not internal (18 Dec 2026)');
assert.deepEqual(internalFindings({'Cost assumptions':[{workflow_id:'W1',verification:'Price from (E1).'}]}),[],'an evidence ID belongs in Cost assumptions');
assert.deepEqual(internalFindings(row({failure_action:'Check the totals each Friday.'})),[]);
assert.deepEqual(internalFindings(row({failure_action:'In F2 type =IF(ISNUMBER(E2),E2-TODAY(),"") and =SUM(E1, E2).'})),[],'a formula argument is no evidence tag');

// 5. the emergency reply: safety only.
assert.equal(typeof EMERGENCY_LINE,'string');assert.ok(EMERGENCY_LINE.length>20);
{const reply=k=>({'Finished work':[{workflow_id:'W1',deliverable:EMERGENCY_LINE+' '+k}]});
 assert.deepEqual(emergencyReplyFindings(reply('We will follow up once you are safe.')),[]);
 for(const [k,what] of [['A technician can come 8:00-10:00.','an appointment time'],['Book a slot here.','a booking slot'],['Use https://cal.example/x.','a booking link'],['Call us at (555) 201-3344.','a call-back or voicemail']])
  assert.match(emergencyReplyFindings(reply(k))[0]?.issue||'',new RegExp(what),k);
 assert.deepEqual(emergencyReplyFindings({'Finished work':[{workflow_id:'W1',deliverable:'Book a slot here.'}]}),[],'booking without the emergency line is an ordinary reply');}

// 6. the calendar note: blocked weeks and the approval lead time, computed by the server.
{const n=calendarNote({buyer_family:'technology'},today);assert.match(n,/today is 2026-12-14/);assert.match(n,/Christmas|New Year/i);assert.match(n,/nothing goes live before week \d/);}

// proseFindings groups one finding per section, first issues in full.
{const f=proseFindings({...row({failure_action:'Saves 37 hours. CHECK: ok.'}),'30/60/90 roadmap':[{workflow_id:'W1',owner:'Chief revenue officer'}]},ctx);
 assert.deepEqual(f.map(x=>[x.section,!!x.note]).sort(),[['30/60/90 roadmap',true],['Acceptance and rollback',false],['Acceptance and rollback',true]],'a slip is a note, never mixed into a serious finding');
 const at=note=>f.find(x=>x.section==='Acceptance and rollback'&&!!x.note===note).issue;assert.match(at(true),/37 hours/);assert.match(at(false),/internal line/);assert.doesNotMatch(at(false),/37 hours/);}

// Wiring 1: writerFindings runs the prose checks when the facts sheet is supplied (each later call's rewrite reason).
assert.ok(writerFindings(row({failure_action:'Saves 37 hours a week.'}),{today,...ctx}).some(f=>/prose check/.test(f.issue)));
assert.ok(!writerFindings(row({failure_action:'Saves 37 hours a week.'}),{today}).some(f=>/prose check/.test(f.issue)),'no facts sheet: no prose check');

// Wiring 2: the real writer path. A serious slip (a tool the buyer never named) is rewritten, that call only, with the prose
// finding in the rewrite. A figure no answer holds is a note: never a rewrite. Every call carries the calendar note.
for(const [planted,want] of [['Move the chase into HubSpot.',1],['Stop the run; this frees 73,919 hours a week.',0]]){const a=multiAnswersFixture,good=structureFixtureV3(a,{n:3}),calls=[];
 const bad=d0=>{const d=structuredClone(d0);d.sections['Acceptance and rollback'][0].failure_action=planted;return d;};
 const sys=m=>m.filter(x=>x.role==='system').map(x=>x.content).join('\n');
 const out=await writeBlueprint(async(m,purpose)=>{calls.push([m,purpose]);
  if(/WORKFLOW PART/.test(sys(m))&&!/failed structure admission: facts sheet/.test(sys(m)))return writerReply(bad(good),m);return writerReply(good,m);},' R',JSON.stringify({answers:a}),{left:1},{retryDelayMs:0,today});
 const rewrite=calls.filter(([m])=>/failed structure admission: facts sheet/.test(sys(m))),text=JSON.stringify(JSON.parse(out.raw).sections['Acceptance and rollback']);
 assert.equal(rewrite.length,want,'rewrites for: '+planted);
 if(want){assert.match(sys(rewrite[0][0]),/prose check[^|]*HubSpot/);assert.doesNotMatch(text,/HubSpot/,'the rewritten part is used');}
 else assert.match(text,/73,919 hours/,'a small difference ships as written');
 for(const [m,p] of calls)if(p!=='repair')assert.match(sys(m),/CALENDAR NOTE \(computed by the server/,'every writer call carries the calendar note');}

// Wiring 3: still open after the writer, a serious finding rides into the review rounds and a note into the founder's
// notes; shared sections are the facts sheet, never checked against themselves.
{const a=multiAnswersFixture,doc=structureFixtureV3(a,{n:3}),checked=[...PART_SECTIONS,...FINISH_SECTIONS,...GROWTH_SECTIONS,...SPONSOR_SECTIONS];
 const facts=s=>({today,prose:{facts:[JSON.stringify({answers:a})],checked}}),prose=list=>list.filter(f=>/prose check/.test(f.issue));
 const base=structureFindings(a,doc.sections,null,facts()),d=structuredClone(doc);
 d.sections['Acceptance and rollback'][0].failure_action='Move the chase into HubSpot. This frees 73,919 hours a week.';
 const got=structureFindings(a,d.sections,null,facts()),row=f=>f.section==='Acceptance and rollback';
 assert.ok(prose(got.findings).some(f=>row(f)&&/HubSpot/.test(f.issue)),'the merged draft carries the serious prose finding');
 assert.ok(prose(got.shape).some(f=>row(f)&&/73,919 hours/.test(f.issue)),'the figure is noted');
 assert.ok(!prose(got.findings).some(f=>/73,919/.test(f.issue)),'and never holds');
 assert.ok(![...base.findings,...base.shape].some(f=>/73,919|HubSpot/.test(f.issue)));
 const s=structuredClone(doc);s.sections['Executive summary'][0].outcome='Frees 73,919 hours a week.';
 assert.ok(!structureFindings(a,s.sections,null,facts()).findings.some(f=>/73,919 hours/.test(f.issue)),'a shared section is the facts sheet');}

// Wiring 4: the real job path (advancedDraft) hands the review rounds the writer's input as the facts sheet: a part figure
// no answer states is a small difference: the draft ships and the founder gets the note.
{const {advancedDraft}=await import('../server/automation.mjs');const {jobEnv,blueprintJob}=await import('./blueprint-job-harness.mjs');
 const a=multiAnswersFixture,d=structureFixtureV3(a,{n:3});d.sections['Acceptance and rollback'][0].failure_action='Stop the run; this frees 73,919 hours a week.';
 const jenv=await jobEnv(),original=globalThis.fetch;
 try{const h=await blueprintJob(jenv,(m,vendor)=>vendor==='gemini'?'{"version":1,"verdict":"pass","findings":[]}':writerReply(d,m));
  // The checker judges money that is actually wrong; a figure the code cannot trace is a note for the founder.
  const r=await advancedDraft(jenv,{answers:a},[],h.call,h.job);const rv=JSON.parse(r.review);
  assert.equal(rv.verdict,'pass');assert.ok((rv.cleanup||[]).some(f=>f.section==='Acceptance and rollback'&&/prose check[\s\S]*73,919 hours/.test(f.issue)),'the prose finding is noted: '+r.review.slice(0,600));
  const {smallNotes}=await import('../assets/held-findings.js'),sha='a'.repeat(64);
  assert.ok(smallNotes({ai_review:{...rv,report_sha256:sha},export_json:{report_sha256:sha}}).some(n=>n.where==='Acceptance and rollback'&&/73,919 hours/.test(n.text)),'and reaches the founder\'s notes');}
 finally{globalThis.fetch=original;}}
// Free run 18 Dec 2026 (solo): the summary showed "50 working hours a week / 22 clients = about 2.3". Symbols are a finding;
// the same sum in words, dates and a 50/50 split are not. It reaches the writer's and the editor's findings.
{const ex=v=>({'Executive summary':[{outcome:v}]});
 assert.equal(proseFindings(ex('By your answers: 50 working hours a week / 22 clients = about 2.3 hours each; 6 clients x 2.3 hours = about 14')).filter(f=>/symbols/.test(f.issue)).length,1,'summary arithmetic symbols found');
 for(const ok of ['6 more clients at about 2.3 hours each is about 14 more hours a week','Live 4/1, a 50/50 split, staffed 24/7'])assert.equal(proseFindings(ex(ok)).filter(f=>/symbols/.test(f.issue)).length,0,ok);
 assert.equal(proseFindings({'Prioritized opportunities':[{workflow_id:'W1',why:'50 hours / 22 clients = about 2.3 hours each'}]}).filter(f=>/symbols/.test(f.issue)).length,0,'the working is welcome in its own section');}
// 6b free run 18 Dec 2026 (multi-venture): a cost field has its own cited-price check; the prose check never reads it.
assert.equal(numberFindings({'Cost assumptions':[{workflow_id:'W1',recurring_cost:'USD 40 a month: 2 Notion Business seats at USD 20, source E2'}]},{}).length,0,'cost fields are not prose');
assert.ok(numberFindings({'Cost assumptions':[{workflow_id:'W1',verification:'This adds USD 4,321 a month.'}]},{}).length>=1,'prose in the same section is still read');
console.log('BLUEPRINT_PROSE_PASS: numbers, products, owners, internal lines and the emergency reply checked against the facts sheet in each writer call and the review rounds; calendar note in every call');
