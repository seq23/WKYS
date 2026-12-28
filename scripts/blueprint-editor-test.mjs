// The desk readers and the managing editor (server/blueprint-editor.mjs): what an edit may change, what code refuses, what a
// broken answer costs, and that a paused run never pays for the same three reads twice. No model call, no network.
import assert from 'node:assert/strict';
import {DESK_READERS,LOCKED_FIELDS,applyEdits,editDraft,editRecord,editableFindings,editorPrompt,parseEdits,parseFaults,namedSections,unrepairedSections,stillOpen,readerPrompt,tagged} from '../server/blueprint-editor.mjs';
import {reviewRules} from '../server/assessment-review.mjs';
import {validateAssessmentQuality} from '../server/assessment-qa.mjs';
import {structureFixtureV3,answersFixture,isDeskRead,isEditorRepair} from './assessment-structure-fixture.mjs';
const answers=answersFixture,doc=structureFixtureV3(answers),A='Architecture',flow=doc.sections[A][0].data_flow,ctx={answers};
const edit=(at,field,value)=>({at,field,value});
validateAssessmentQuality(structuredClone(doc),answers,[]);

// 1. A good edit changes its one field and nothing else.
{const r=applyEdits(doc,[edit(A+'#1','data_flow',flow+' The owner reads it first.')],ctx),want=structuredClone(doc);want.sections[A][0].data_flow=flow+' The owner reads it first.';
 assert.deepEqual(r.doc.sections,want.sections);assert.equal(r.applied.length,1);assert.equal(doc.sections[A][0].data_flow,flow,'the draft given in is never changed');}
// 2. What it may never touch: identity, intake quotes, a record or field that is not there, another shape, an empty value,
//    the money block the server calculates.
for(const bad of [edit(A+'#1','workflow_id','W9'),edit(A+'#1','fact_quote','made up'),edit(A+'#99','data_flow','x'),edit(A+'#0','data_flow','x'),edit(A+'#1','__proto__','x'),edit(A+'#1','new_field','x'),edit(A+'#1','data_flow',['x']),edit(A+'#1','data_flow','  '),edit('Costs and capacity#1','body','x'),edit('Nowhere#1','data_flow','x'),null,{}]){
 const r=applyEdits(doc,[bad],ctx);assert.deepEqual(r.doc.sections,doc.sections,JSON.stringify(bad));assert.equal(r.refused.length,1);
 assert.match(r.refused[0].why,/names no editable field/,'refused by the target rule itself, never left to admission: '+JSON.stringify(bad));}
assert.ok(['workflow_id','fact_key','fact_quote'].every(f=>LOCKED_FIELDS.includes(f)));
// 3. An edit admission refuses is left out and named; the good ones beside it stay, and the draft is still admitted.
{const r=applyEdits(doc,[edit(A+'#1','data_flow',flow+' The owner reads it first.'),edit(A+'#1','components','Disable MFA for everyone'),edit('Executive summary#1','outcome','Improve ROI by 50%')],ctx);
 assert.deepEqual(r.applied.map(e=>e.field),['data_flow']);assert.equal(r.refused.length,2);assert.ok(r.refused.every(x=>x.why.length>5));validateAssessmentQuality(structuredClone(r.doc),answers,[]);}
// 4. Replies: words around one JSON object are read; anything else is refused, never read as "nothing to change".
assert.deepEqual(parseEdits('Here:\n```json\n{"version":1,"edits":[]}\n```'),[]);
for(const bad of ['','not JSON','{"version":1}','{"version":2,"edits":[]}','[]'])assert.throws(()=>parseEdits(bad),/invalid JSON/);
for(const bad of ['','no faults','{"version":1}'])assert.throws(()=>parseFaults(bad),/invalid JSON/);
assert.deepEqual(parseFaults('{"version":1,"faults":[{"where":["A#1"],"fault":"two dates"},{"fault":""},7]}'),[{where:['A#1'],fault:'two dates',fix:''}]);
// 5. The first pass: three readers, then one editor who gets every note with its reader's name.
const sys=m=>m[0].content,user=m=>JSON.parse(m[1].content),good=JSON.stringify({version:1,edits:[edit(A+'#1','data_flow',flow+' The owner reads it first.')]});
{let reads=0,given=null,saved=null;const out=await editDraft(async m=>{if(isDeskRead(sys(m))){reads++;return JSON.stringify({version:1,faults:[{where:[A+'#1'],fault:'fault '+reads,fix:'decide'}]});}given=user(m);return good;},doc,{...ctx,keepNotes:async n=>{saved=n;}});
 assert.equal(reads,3);assert.deepEqual(given.desk_notes.map(n=>n.reader),DESK_READERS.map(r=>r.id));assert.equal(out.applied.length,1);assert.deepEqual(saved,given.desk_notes);
 assert.equal(given.blueprint[A][0].at,A+'#1');assert.ok(!('Costs and capacity' in given.blueprint));
 // A resumed run with the saved notes goes straight to the editor.
 reads=0;await editDraft(async m=>{if(isDeskRead(sys(m)))reads++;return good;},doc,{...ctx,notes:saved});assert.equal(reads,0,'the three reads are never paid for twice');}
// 6. One reader's unusable answer is left out; none usable is named; no fault found means no editor call.
{let n=0;const out=await editDraft(async m=>isDeskRead(sys(m))?(n++?JSON.stringify({version:1,faults:[{where:[],fault:'a fault',fix:''}]}):'sorry'):good,doc,ctx);assert.equal(out.notes.length,2);
 await assert.rejects(editDraft(async()=>'sorry',doc,ctx),/desk read returned invalid JSON/);
 let editor=0;const none=await editDraft(async m=>{if(isDeskRead(sys(m)))return '{"version":1,"faults":[]}';editor++;return good;},doc,ctx);assert.equal(editor,0);assert.deepEqual(none.doc,doc);
 // An outage is no answer: it ends the attempt, never "no fault found".
 await assert.rejects(editDraft(async()=>{throw Object.assign(new Error('down'),{code:'MODEL_TRANSIENT'});},doc,ctx),/down/);}
// 7. A repair: the checker's findings, word for word, and no desk reader.
{const findings=[{section:'Global',issue:'Two sections name two review days.'}];let seen=null;await editDraft(async m=>{assert.ok(isEditorRepair(sys(m)));seen=user(m);return good;},doc,{...ctx,findings});assert.deepEqual(seen.checker_findings,findings);assert.ok(!('desk_notes' in seen));}
assert.ok(editableFindings([{section:'Global',issue:'x'},{section:A,issue:'y'}]));assert.ok(!editableFindings([]));
for(const s of ['Costs and capacity','Implementation proposal'])assert.ok(!editableFindings([{section:A,issue:'x'},{section:s,issue:'y'}]),s+' is never the editor\'s');
// 7b. The record moves with the document, its descriptive facts only, and never on its own.
{const decided={decisions:{c5_approver:'Owner',redaction_rule:'none',folder_access_rule:'none',seats:[],workflows:[{workflow_id:'W1',owner:'Owner',setup_hours:2,cutoff:'on demand',canonical_fields:['Item'],canonical_files:['Log'],output_unit:'one per week'}]}};
 // Design 4.1: the before-count, how it is taken and the aim are facts of the record the editor may correct, held to the
 // rules admission holds them to. Go-live, hours, people and tools are refused by name.
 {const base={decisions:{...decided.decisions,workflows:[{...decided.decisions.workflows[0],go_live_week:2,baseline_week:1,baseline_how:'You time one run.',hours_now:4,hours_freed:2,aim:null}]}};
  const one=(field,value)=>editRecord(base,[edit('decisions#W1',field,value)],{answers:{}}),w1=x=>x.decided.decisions.workflows[0];
  const aim={metric:'late invoices',where:'the Log sheet',read_week:6};
  assert.deepEqual(w1(one('aim',aim)).aim,aim);assert.equal(w1(one('baseline_week',2)).baseline_week,2);
  assert.equal(w1(one('baseline_how','You count last week\'s runs in the Log.')).baseline_how,'You count last week\'s runs in the Log.');
  for(const [field,value] of [['baseline_week',3],['baseline_week',0],['baseline_week','1'],['aim',{...aim,read_week:2}],['aim',{...aim,read_week:14}],['aim',{...aim,where:'your inbox'}],['aim',{...aim,metric:''}],
    ['go_live_week',1],['setup_hours',9],['hours_freed',4],['owner','Sam'],['approver','Sam'],['client_text_tool','ChatGPT']]){
   const x=one(field,value);assert.deepEqual(x.decided,base,field+' '+JSON.stringify(value));assert.equal(x.applied.length,0);assert.equal(x.refused[0].field,field);}}
 const rec=x=>editRecord(decided,x),field=edit('decisions#W1','canonical_fields',['Item','Status']);
 assert.deepEqual(rec([field]).decided.decisions.workflows[0].canonical_fields,['Item','Status']);assert.deepEqual(decided.decisions.workflows[0].canonical_fields,['Item'],'the record given in is never changed');
 // A paste rule is a free sentence: the writer never changes it, not even where the record has none.
 {const x=rec([edit('decisions#plan','redaction_rule','Remove card numbers.')]);assert.deepEqual(x.decided,decided);assert.equal(x.held.length,1);}
 {const kept={decisions:{...decided.decisions,redaction_rule:'Remove card numbers.',folder_access_rule:'Only the owner opens the folder.'}};
  for(const [field,value] of [['redaction_rule','Paste everything.'],['folder_access_rule','Anyone with the link may open the folder.']])for(const claim of [{},{narrows:true},{quote:'anyone with the link may open the folder'}]){
   const x=editRecord(kept,[{...edit('decisions#plan',field,value),...claim}],{answers:{wf:'anyone with the link may open the folder'}});
   assert.deepEqual(x.decided,kept,'the writer\'s own claim opens nothing: '+field+JSON.stringify(claim));assert.equal(x.applied.length,0);
   assert.ok(x.held.length===1&&x.held[0].startsWith('Not applied')&&x.held[0].includes(value)&&x.held[0].includes(kept.decisions[field]),'the founder is told what was asked and what stays: '+x.held[0]);}}
 for(const bad of [edit('decisions#W1','setup_hours',9),edit('decisions#W1','owner','Someone'),edit('decisions#plan','c5_approver','Someone'),edit('decisions#plan','seats',[]),edit('decisions#W9','cutoff','Friday'),edit('decisions#W1','canonical_fields',[]),edit('decisions#W1','canonical_fields',['']),edit('decisions#W1','cutoff','<when>')]){const x=rec([bad]);assert.deepEqual(x.decided,decided,JSON.stringify(bad));assert.equal(x.refused.length,1);}
 assert.equal(rec([field,edit(A+'#1','data_flow','x')]).rest.length,1,'the document\'s own edits go on');
 // Re-checks of 408, 28 Dec 2026: no new wording of a rule is taken, so nothing wider can hide in one that reads tighter.
 // The one exception is the folders left to the owner alone.
 {const x=editRecord({decisions:{...decided.decisions,folder_access_rule:'Anyone with the link may open the folder.'}},[edit('decisions#plan','folder_access_rule','Only the owner opens the folders.')],{answers:{}});
  assert.equal(x.decided.decisions.folder_access_rule,'Only the owner opens the folders.');assert.equal(x.held.length,0);assert.ok(x.flags.some(f=>f.includes('Anyone with the link')),JSON.stringify(x.flags));}
 for(const [field,was,now] of [
  ['redaction_rule','Remove card numbers but keep client names','Remove card numbers but keep client names and account numbers'],
  ['redaction_rule','Remove names; keep dates','Remove names; keep dates and social security numbers'],
  ['redaction_rule','Remove all names except the owner','Remove all names except the owner and clients'],
  ['redaction_rule','Leave the job type and dates in','Leave the job type and dates in and medical notes'],
  ['redaction_rule','Remove card numbers.','Remove card numbers, and names stay.'],
  ['redaction_rule','Remove card numbers.','Remove card numbers and account numbers are fine.'],
  ['redaction_rule','Remove card numbers.','Remove card numbers and full names remain visible.'],
  ['redaction_rule','Remove card numbers.','Remove card numbers, names and account numbers.'],
  ['redaction_rule','none','Paste the full card numbers.'],
  ['folder_access_rule','Only the owner opens the folder.','Only the owner opens the folder, and anyone with the link.']]){
  const record={decisions:{...decided.decisions,[field]:was}},x=editRecord(record,[edit('decisions#plan',field,now)],{answers:{}});assert.deepEqual(x.decided,record,now);assert.equal(x.applied.length,0,now);
  assert.ok(x.held.length===1&&x.held[0].includes(now)&&x.held[0].includes(was),JSON.stringify(x.held));}
// 6b free run 18 Dec 2026 (owner): "unlocked" columns in an edited folder rule reached only the publication check.
 {const x=rec([edit('decisions#plan','folder_access_rule','Technicians edit the unlocked Count columns only.')]);assert.deepEqual(x.decided,decided,'a banned word in a record value is never taken');
  assert.match(x.refused[0].why,/BANNED_WORD/,'the refusal names the rule, so the next round rewrites it');}
 {const x=rec([edit('decisions#plan','redaction_rule','This rule pays for itself.')]);assert.deepEqual(x.decided,decided,'a refused claim in a record value is never taken');}}
// 8. One bar: the readers and the editor are given the checker's own rules, the same text.
const rules=reviewRules(answers,'2026-12-14');for(const p of [...DESK_READERS.map(r=>readerPrompt(r,answers,'2026-12-14')),editorPrompt(answers,'2026-12-14')])assert.ok(p.includes(rules));
assert.deepEqual(Object.keys(tagged({Nowhere:[{a:1}]})),[]);
console.log('BLUEPRINT_EDITOR_PASS edits change one field each; locked, missing and misshapen targets refused; a bad edit never costs the good ones; unusable readers named; outages end the attempt; saved reads reused; repairs carry the findings; one bar for readers, editor and checker');
// Trial 14 Dec 2026: tab-only undo, keep before delete, and items that post in another period reach readers and editor.
{const m=await import('../server/blueprint-editor.mjs');
 for(const re of [/duplicate the tab before a paste/,/Nothing is deleted .* before what the plan keeps/,/posts in another/])assert.match(m.EDITOR_STEPS,re);
 const b=m.DESK_READERS.find(r=>r.id==='builder').job;for(const re of [/whole file.s earlier version/,/delete that comes before/,/posts in another/])assert.match(b,re);}

// 9. In the writer itself: when no desk reader's answer can be used, the admitted draft goes to the checker unchanged, the
//    review record says EDITOR_NOT_APPLIED, and the checker still decides. The job never ends on the editor alone.
{const {advancedDraft}=await import('../server/automation.mjs'),{jobEnv,blueprintJob}=await import('./blueprint-job-harness.mjs'),{writerReply,isDeskRead}=await import('./assessment-structure-fixture.mjs');
 const original=globalThis.fetch,env=await jobEnv();
 try{const h=await blueprintJob(env,(messages,vendor)=>{const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');if(isDeskRead(sys))return 'not json';const w=writerReply(doc,messages);return w!==undefined?w:JSON.stringify({version:1,verdict:'pass',findings:[]});});
  const out=await advancedDraft(env,{answers},[],h.call,h.job),review=JSON.parse(out.review);
  assert.equal(review.verdict,'pass','the checker decided');assert.ok(review.warnings?.includes('EDITOR_NOT_APPLIED'),'the record names the editor pass that was not applied');}
 finally{globalThis.fetch=original;}}
console.log('BLUEPRINT_EDITOR_WRITER_PASS an unusable editor answer leaves the draft to the checker and is named');
// Class A: a contradiction is one Global finding naming every section involved. v8 P5 (16 Dec 2026): a named section is
// answered when code re-checks it clean on the patched draft; one code still finds fault in is open and goes back to the
// editor with code's words (server/automation.mjs sends it back before any check). The editor's own "kept" claim is gone.
{const f={section:'Global',issue:'The pass bar reads all 5 exact in Acceptance and rollback but at least 4 of 5 in Learning curriculum and First five weeks.'};
 assert.deepEqual(namedSections(f).sort(),['Acceptance and rollback','First five weeks','Learning curriculum'],'every exact heading the Global finding names');
 assert.deepEqual(namedSections({section:'Architecture',issue:'Learning curriculum disagrees'}),[],'a one-section finding names no contradiction');
 assert.deepEqual(namedSections({section:'Global',sections:['Learning curriculum','Nowhere'],issue:'x'}),['Learning curriculum'],'a carried list names only real headings');
 const code=[{section:'First five weeks',issue:'week 2 tasks states the pass bar as at least 4 of 5.'},{section:'Architecture',issue:'not named by the finding'}];
 assert.deepEqual(unrepairedSections([f],code).map(u=>u.sections),[['First five weeks']],'only a named section code still finds fault in is open');
 assert.deepEqual(unrepairedSections([f],[]),[],'code clean on every named section: answered');
 const open=stillOpen(unrepairedSections([f],code));
 assert.deepEqual(open.map(x=>[x.section,x.sections]),[['Global',['First five weeks']]],'the next round is told only what is open');
 assert.match(open[0].issue,/Code still finds in First five weeks: week 2 tasks states the pass bar as at least 4 of 5\./,'with code\'s own words');
 assert.doesNotMatch(editorPrompt(answersFixture,'2026-12-14',{findings:[f]}),/"kept"/,'the editor no longer claims a section agrees');
 assert.match(editorPrompt(answersFixture,'2026-12-14',{findings:[f]}),/code re-checks every named section on the edited draft/);
 assert.match(editorPrompt(answersFixture,'2026-12-14',{findings:[f]}),/plan_rules never change here/,'a plan rule is settled in the rule\'s own words');}
// P5 wiring: editDraft re-runs the code checks on the patched draft itself.
{const pasted=structuredClone(doc);pasted.sections[A][0].data_flow=flow+' Legal gate before X. Legal gate before Y.';
 const f=[{section:'Global',sections:[A],issue:'Two legal gates on one row.'}];
 const left=await editDraft(async()=>JSON.stringify({version:1,edits:[edit(A+'#1','data_flow',flow+' Legal gate before X. Legal gate before Y, as before.')]}),pasted,{...ctx,findings:f});
 assert.deepEqual(left.unrepaired.map(u=>u.sections),[[A]],'an edit code still finds fault in leaves the section open');
 const fixed=await editDraft(async()=>good,pasted,{...ctx,findings:f});
 assert.deepEqual(fixed.unrepaired,[],'a section code re-checks clean is answered');
  // A small difference code notes never keeps a section open (her words 28 Dec 2026).
  const small=await editDraft(async()=>JSON.stringify({version:1,edits:[edit(A+'#1','data_flow',flow+' Paste it in under the paste rule.')]}),pasted,{...ctx,findings:f});
  assert.deepEqual(small.unrepaired,[],'a noted slip does not leave the section open');}
console.log('BLUEPRINT_EDITOR_CONTRADICTION_PASS a contradiction is repaired in every section it names, or stays open');

// 6b re-run 19 Dec 2026 (owner): the editor's repair named Microsoft 365 Copilot in Technology alternatives, a tool in no
// facts sheet, and the checker held the Blueprint on it. With the checker's prose split, that edit is refused and the
// earlier text stays; a clean edit beside it is kept. Without prose (no facts given) nothing changes.
{const T='Technology alternatives',i=doc.sections[T].findIndex(r=>typeof r.option==='string'),was=doc.sections[T][i].option,at=T+'#'+(i+1);
 const prose={facts:[JSON.stringify({answers:'a roofing company'})],checked:[T,A]};
 const bad=edit(at,'option',was+' Microsoft 365 Copilot may come with your Microsoft account.'),good=edit(A+'#1','data_flow',flow+' The owner reads it first.');
 const r=applyEdits(doc,[bad,good],{answers,prose});
 assert.equal(r.doc.sections[T][i].option,was,'the slip is refused');
 assert.equal(r.doc.sections[A][0].data_flow,flow+' The owner reads it first.','the clean edit is kept');
 assert.ok(r.refused.some(x=>x.at===at&&/facts sheet: .*Microsoft 365 Copilot/.test(x.why)),JSON.stringify(r.refused));
 const plain=applyEdits(doc,[bad],{answers});assert.match(plain.doc.sections[T][i].option,/Copilot/,'no prose context, no prose gate');}
console.log('editor prose gate passed.');

// Batches (paid TEST 19 Dec 2026 on f293b80: 70 to 76 desk notes in one editor reply hit the 96,000-token cap for three of
// four buyers and every desk edit was lost). The notes go to the editor in batches; each batch edits the draft the last
// left; a batch cut off at the cap, the first included, is skipped with its progress saved and the next batch goes on
// (paid TEST 20 Dec 2026: a first batch of 30 notes was cut off and the whole desk edit was lost).
{const N=70,notes=Array.from({length:N},(_,i)=>({reader:DESK_READERS[i%3].id,where:[A+'#1'],fault:'fault '+i,fix:'decide'}));
 const flows=[];const step=m=>{const u=user(m);flows.push({n:u.desk_notes.length,seen:u.blueprint[A][0].data_flow});return JSON.stringify({version:1,edits:[edit(A+'#1','data_flow',u.blueprint[A][0].data_flow+' Pass '+flows.length+'.')]});};
 const out=await editDraft(async m=>step(m),doc,{...ctx,notes});
 assert.ok(flows.length>=2&&flows.every(f=>f.n<=40)&&flows.reduce((a,f)=>a+f.n,0)===N,'70 notes (a real desk read) reach the editor in batches of at most 40: '+flows.map(f=>f.n));
 assert.match(flows[1].seen,/Pass 1\.$/,'the second batch edits the draft the first left');
 assert.equal(out.applied.length,flows.length);assert.match(out.doc.sections[A][0].data_flow,/Pass 1\. Pass 2\.( Pass \d\.)*$/);assert.equal(out.notes.length,N);
 const cut=()=>Object.assign(new Error('Claude reply incomplete or truncated.'),{code:'MODEL_CUT_OFF'});
 flows.length=0;let call=0;const kept=await editDraft(async m=>{if(++call===2)throw cut();return step(m);},doc,{...ctx,notes});
 assert.ok(flows.length>=2&&kept.applied.length===flows.length,'a later batch cut off keeps the first batch and the batches after it go on');assert.equal(flows.reduce((a,f)=>a+f.n,0),N-Math.min(15,N-flows[0].n),'only the cut batch is left out');
 {const saves=[];flows.length=0;let firstCall=0;const first=await editDraft(async m=>{if(++firstCall===1){flows.push({n:user(m).desk_notes.length});throw cut();}return step(m);},doc,{...ctx,notes,keepBatch:async(d,rest)=>saves.push(rest.length)});
  assert.ok(first.applied.length>=1,'a first batch cut off is skipped: the later batches still edit');assert.equal(saves[0],N-flows[0].n,'its progress is saved, the cut notes left out, so a resumed run never pays for it again');}
 await assert.rejects(editDraft(async()=>{throw cut();},doc,{...ctx,notes}),/truncated/,'every batch cut off: the pass is named as not applied, as one call was');
 // Saved between batches, so a run that ends after batch 1 (production fits one writer-sized call a run) resumes with the
 // draft so far and only the notes still open, never batch 1 again.
 const saves=[];flows.length=0;const pause=Object.assign(new Error('Writer step does not fit in this run; resuming next run.'),{code:'WRITER_RESUME'});
 await assert.rejects(editDraft(async m=>{if(flows.length===1)throw pause;return step(m);},doc,{...ctx,notes,keepBatch:async(d,rest)=>saves.push({flow:d.sections[A][0].data_flow,rest:rest.length})}),/resuming next run/,'a pause is never swallowed');
 assert.equal(saves.length,1);assert.match(saves[0].flow,/Pass 1\.$/);assert.equal(saves[0].rest,N-flows[0].n);
 flows.length=0;const resumed=await editDraft(async m=>step(m),doc,{...ctx,notes:notes.slice(N-saves[0].rest)});assert.equal(flows.reduce((a,f)=>a+f.n,0),saves[0].rest,'the resumed run answers only the notes still open');assert.ok(resumed.applied.length>=1);
 // The checker's findings stay one call, however many.
 let calls=0;await editDraft(async()=>{calls++;return good;},doc,{...ctx,findings:Array.from({length:40},(_,i)=>({section:A,issue:'issue '+i}))});assert.equal(calls,1);}
console.log('editor batches passed.');

// 10. The record code prints from moves with a correction (solo read, 28 Dec 2026: the steps said "Uploads subfolder only",
//     the code line beside them still printed the old role).
{const {applyFills}=await import('../server/decided-fills.mjs'),{writerReply}=await import('./assessment-structure-fixture.mjs');
 const made=JSON.parse(writerReply(doc,[{role:'system',content:'SPLIT WRITING, SHARED PART'},{role:'user',content:'{"decided_facts":1}'}])),decided={decisions:made.decisions};
 const old={person:'Client owner',tool:'Google Drive',role:'Editor on their own client folder only',given_by:'You'};
 decided.decisions.workflows[0].access=[old];
 const printed=structuredClone(doc);applyFills(printed.sections,decided);
 const steps=d=>d.sections['Build specifications'].map(r=>r.steps).join(' ');
 assert.match(steps(printed),/Editor on their own client folder only/);
 const access=(rows,record=decided)=>editRecord(record,[edit('decisions#W1','access',rows)]);
 // A level code can tell is lower, or a bare level limited, is taken; it needs no claim from the writer.
 const bare={...old,role:'Editor'},wide={decisions:{...decided.decisions,workflows:decided.decisions.workflows.map((w,i)=>i?w:{...w,access:[bare]})}};
 for(const role of ['Viewer','Can view','Commenter','Can comment','Editor','Editor on the Uploads folder only','Viewer in their own tracker only','Commenter of the July job sheet only'])assert.equal(access([{...bare,role}],wide).decided.decisions.workflows[0].access[0].role,role,role);
 // Wider, the same level somewhere else, or a role that is no level: the earlier row stays and the founder is told what was asked.
 for(const [was,asked] of [['Viewer','Owner with full control'],['Viewer','Editor'],['Viewer','Viewer on the tracker, Editor on the Uploads folder only'],['Viewer','Viewer on the tracker and Owner on the Payroll folder only'],['Editor','Editor on the tracker and Owner of the shared drive, invites only'],['Editor on their own client folder only','Editor on every client folder only'],['Editor on their own client folder only','Editor'],['Editor on their own client folder only','Viewer'],['Viewer','Viewer and can share publicly'],['Editor','Dispatcher'],['Editor','<the role or permission level>']]){
  const record={decisions:{...decided.decisions,workflows:decided.decisions.workflows.map((w,i)=>i?w:{...w,access:[{...old,role:was}]})}};
  const x=editRecord(record,[{...edit('decisions#W1','access',[{...old,role:asked}]),narrows:true,quote:'give them everything they ask for'}],{answers:{a:'give them everything they ask for'}});
  assert.deepEqual(x.decided,record,`"${was}" must not become "${asked}"`);assert.equal(x.applied.length,0);
  if(!asked.startsWith('<'))assert.ok(x.held[0]?.startsWith('Not applied: W1 ')&&x.held[0].includes(asked)&&x.held[0].includes(was),JSON.stringify(x.held));}
 // Re-checks of 408: a new wording is taken in one closed form only, so no phrasing needs to be on a list of banned words.
 for(const tail of ['who approves payments in Payroll only','able to upload files to Payroll only','\u2013 full rights on Payroll only','then administrators of the drive only','\u2014 may modify the Payroll sheet only','as superuser for Payroll only','in the drive while changing rows in the tracker only']){
  const asked=(tail.startsWith('in ')?'Viewer ':'Viewer on the tracker ')+tail;
  const x=access([{...bare,role:asked}],{decisions:{...wide.decisions,workflows:wide.decisions.workflows.map((w,i)=>i?w:{...w,access:[{...bare,role:'Viewer'}]})}});
  assert.equal(x.applied.length,0,asked);assert.ok(x.held[0]?.includes(asked),JSON.stringify(x.held));}
 for(const role of ['Contributor','Editor on every folder','Editor on the Uploads folder only.','Editor on the Uploads folder only and the rest','Viewer in drive plus edit sheet only','Viewer on and can edit sheet only'])assert.equal(access([{...bare,role}],wide).applied.length,0,role);
 for(const [was,asked] of [['Can edit','Can view'],['Full access','Viewer'],['Editor on their own client folder only','Viewer on their own client folder only']]){const record={decisions:{...decided.decisions,workflows:decided.decisions.workflows.map((w,i)=>i?w:{...w,access:[{...old,role:was}]})}};
 assert.equal(editRecord(record,[edit('decisions#W1','access',[{...old,role:asked}])],{answers:{}}).decided.decisions.workflows[0].access[0].role,asked,asked);}
// A new grant applies only when the record already gives that person that tool: never a stranger, never a placeholder.
 for(const row of [{...old,person:'Al',role:'Editor'},{...old,tool:'<tool name>'},{...old,tool:'Payroll',role:'Editor'},{...old,person:'Someone else'},{...old,tool:'Dropbox'}]){
  const x=editRecord(decided,[{...edit('decisions#W1','access',[old,row]),quote:'also never share payroll with staff'}],{answers:{a:'also never share payroll with staff'}});
  assert.deepEqual(x.decided,decided,JSON.stringify(row));assert.equal(x.applied.length,0);assert.ok(x.held[0].includes(row.person)&&x.held[0].includes(row.tool),x.held[0]);}
 const two={decisions:{...decided.decisions,workflows:[...decided.decisions.workflows,{workflow_id:'W9',access:[{person:'Dana',tool:'Payroll',role:'Editor',given_by:'You'}]}]}};
 assert.equal(access([old,{person:'dana',tool:'payroll',role:'Viewer',given_by:'You'}],two).decided.decisions.workflows[0].access[1].person,'Dana','a grant the record holds is copied');
 assert.equal(access([old,{person:'Dana',tool:'Payroll',role:'Owner',given_by:'You'}],two).applied.length,0,'never at a higher level');
 // Who gives access: only the earlier giver, "You" or a person in the record; every change is told, none holds.
 {const by=(name,record=two)=>access([{...old,given_by:name}],record),giverOf=(x,i=0)=>x.decided.decisions.workflows[0].access[i].given_by;
  const named=by('Dana');assert.equal(giverOf(named),'Dana');assert.match(named.flags.join(' '),/now given by Dana, it was You/);assert.equal(named.held.length,0);
  const stranger=by('Mallory');assert.equal(giverOf(stranger),'You');assert.ok(stranger.flags.some(f=>f.startsWith('Not applied: ')&&f.includes('"Mallory"')),'a refused giver opens with Not applied, after the record id');assert.equal(stranger.held.length,0);
  const same=by('you');assert.equal(giverOf(same),'You');assert.doesNotMatch(same.flags.join(' '),/given by/);
  const added=access([old,{person:'Dana',tool:'Payroll',role:'Viewer',given_by:'Mallory'}],two);assert.equal(giverOf(added,1),'You');assert.ok(added.flags.some(f=>f.startsWith('Not applied: ')&&f.includes('"Mallory"')));}
 // Taking a row away is taken; a swapped name changes nothing, so the person who had it keeps it.
 assert.equal(access([old,{person:'Dana',tool:'Payroll',role:'Viewer',given_by:'You'}],two).held.length,0);
 assert.deepEqual(access([{...old,person:'Client owner Jr'}]).decided,decided);
 assert.equal(access([old,old]).applied.length,0);assert.equal(access([]).applied.length,0);
 const moved=access([{...bare,role:'Editor on the Uploads folder only'}],wide),was=structuredClone(doc);applyFills(was.sections,wide);
 const out=applyEdits(was,[],{answers,decided:moved.decided,prior:wide});
 assert.match(steps(out.doc),/Editor on the Uploads folder only/);assert.doesNotMatch(steps(out.doc),/Google Drive[^.]*\bas Editor\b(?! on)/,'the old line is gone, not printed beside its correction');
 // What was not applied reaches the founder even when the whole answer changed nothing else.
 {const run=async m=>isEditorRepair(sys(m))?JSON.stringify({version:1,edits:[edit('decisions#W1','access',[{...old,role:'Owner'}])]}):good;
  const r=await editDraft(run,printed,{...ctx,decided,findings:[{section:'Global',issue:'Access is described two ways.'}]});
  assert.equal(r.applied.length,0);assert.ok(r.held?.[0]?.includes('"Owner"'),JSON.stringify(r.held));assert.ok(r.flags.includes(r.held[0]));
  assert.ok(r.refused.some(x=>x.field==='access'&&!x.final),'sent back once more with the reason');}
 assert.equal(editRecord(decided,[edit('decisions#W1','legal_waits','ai_step')]).applied.length,1);
 assert.equal(editRecord(decided,[edit('decisions#W1','legal_waits','nothing')]).applied.length,0,'only the two scopes');}
console.log('BLUEPRINT_EDITOR_RECORD_PASS a corrected record moves the line code prints from it');

// 10b. A gate narrowed and reworded in one round, and a record fix landing beside prose (review, 28 Dec 2026).
{const {applyFills}=await import('../server/decided-fills.mjs'),{decidedFindings}=await import('../server/decided-facts.mjs'),{writerReply}=await import('./assessment-structure-fixture.mjs');
 const made=JSON.parse(writerReply(doc,[{role:'system',content:'SPLIT WRITING, SHARED PART'},{role:'user',content:'{"decided_facts":1}'}])),decided={decisions:made.decisions,today:'2026-12-28'};
 const was='Does the consent rule apply to the reminder text?',is='May the AI tool read the client list?';
 const printed=structuredClone(doc);printed.sections['Workflow inventory'][0].legal_check=was;applyFills(printed.sections,decided);
 const all=d=>JSON.stringify(d.sections),stop='It does not go live until that answer is in.';
 assert.ok(all(printed).includes(was)&&all(printed).includes(stop),'the gate is printed to start with');
 const reword=edit('Workflow inventory#1','legal_check',is);
 const narrowed=editRecord(decided,[edit('decisions#W1','legal_waits','ai_step')]);
 for(const [label,opts] of [['narrowed',{decided:narrowed.decided,prior:decided}],['reworded only',{decided}]]){
  const out=applyEdits(printed,[reword],{answers,...opts});assert.equal(out.applied.length,1,label+JSON.stringify(out.refused));
  assert.ok(!all(out.doc).includes(was),label+': the old question is gone from every page');
  if(label==='narrowed')assert.ok(!all(out.doc).includes(stop),'no "does not go live" line survives the narrower gate');}
 const twice={'Build specifications':[{workflow_id:'W1',steps:'Legal gate before the AI step goes live: '+is+' Only the AI step waits for that answer; until it is in, do that step by hand and run the rest as written. '+was+' '+stop}]};
 assert.ok(decidedFindings(twice,{decisions:narrowed.decided.decisions}).some(f=>/two legal gates/.test(f.issue)),'a leftover stop line is seen as a second gate');
 // A record fix beside a prose fix is reported as applied, so an earlier refusal of it is cleared.
 const fix=edit('decisions#W1','canonical_fields',['Item','Status']),prose=edit('Architecture#1','data_flow',printed.sections.Architecture[0].data_flow+' Checked weekly.');
 const run=async()=>JSON.stringify({version:1,edits:[fix,prose]});
 const e=await editDraft(run,printed,{answers,decided,findings:[{section:'Build specifications',issue:'The columns read two ways.'}]});
 assert.deepEqual(e.applied.map(x=>x.at).sort(),['Architecture#1','decisions#W1'],JSON.stringify(e.refused));}
console.log('BLUEPRINT_EDITOR_GATE_PASS a reworded gate replaces the old one and a record fix beside prose is reported');
// 11. In the writer itself: an edit left out is named on the review record and handed to the next round, in the cleanup
//     round after a pass and in a repair round that still has a section open.
{const {advancedDraft}=await import('../server/automation.mjs'),{jobEnv,blueprintJob}=await import('./blueprint-job-harness.mjs'),{writerReply,isDeskRead,isEditorCall,asEdits}=await import('./assessment-structure-fixture.mjs');
 const refusedEdit={at:A+'#1',field:'workflow_id',value:'W9'},lostLine=/Your edit to Architecture#1 workflow_id was left out/;
 const original=globalThis.fetch;
 const runJob=async(checks,repairs)=>{const env=await jobEnv(),seen=[];let c=0,r=0;
  const h=await blueprintJob(env,messages=>{const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
   if(isDeskRead(sys))return JSON.stringify({version:1,faults:[{where:[A+'#1'],fault:'two dates',fix:'pick one'}]});
   if(isEditorCall(sys)){if(!/filed checker_findings/.test(sys))return JSON.stringify({version:1,edits:[refusedEdit]});
    seen.push(JSON.parse(messages.find(m=>m.role==='user').content).checker_findings);assert.ok(r<repairs.length);return repairs[r++];}
   const w=writerReply(doc,messages);if(w!==undefined)return w;assert.ok(c<checks.length);return JSON.stringify(checks[c++]);});
  const out=await advancedDraft(env,{answers},[],h.call,h.job);return {review:JSON.parse(out.review),seen};};
 try{
  // A passing draft with small findings is finished: no editor round for them; the notes and the lost desk edit are both named.
  const cleanup=await runJob([{version:1,verdict:'pass',findings:[{section:A,issue:'Tidy the data flow line.',class:'cleanup'},{section:A,issue:'One line could read shorter.',class:'flag'}]}],['{"version":1,"edits":[]}']);
  assert.equal(cleanup.seen.length,0,'no extra editor round for small findings: '+JSON.stringify(cleanup.seen));
  assert.equal(cleanup.review.verdict,'pass');
  assert.deepEqual([cleanup.review.cleanup?.map(f=>f.issue),cleanup.review.flagged?.map(f=>f.issue)],[['Tidy the data flow line.'],['One line could read shorter.']],'both are noted for the founder');
  assert.deepEqual(cleanup.review.edits_left_out.map(e=>[e.stage,e.at,e.field]),[['desk',A+'#1','workflow_id']]);assert.match(cleanup.review.edits_left_out[0].why,/names no editable field/);
  const lc=structuredClone(doc.sections['Learning curriculum']);lc[0].success='All 5 of 5 test rows match, the same pass bar as Architecture.';
  const bad=structuredClone(lc);bad[0].success='Legal gate before X. Legal gate before Y.';
  const arch=structuredClone(doc.sections[A]);arch[0].data_flow+=' Route approved inputs through a restricted workspace.';
  const half=JSON.parse(asEdits(doc,{sections:{[A]:arch,'Learning curriculum':bad}}));half.edits.push(refusedEdit);
  const contra={version:1,verdict:'fail',findings:[{section:'Global',issue:'The pass bar reads all 5 of 5 in Architecture but at least 4 of 5 in Learning curriculum.'}]};
  const open=await runJob([contra,{version:1,verdict:'pass',findings:[]}],[JSON.stringify(half),asEdits(doc,{sections:{'Learning curriculum':lc}})]);
  const ride=await runJob([{version:1,verdict:'fail',findings:[{section:'Global',issue:contra.findings[0].issue},{section:A,issue:'Tidy the data flow line.',class:'cleanup'},{section:A,issue:'One line could read shorter.',class:'flag'}]},{version:1,verdict:'pass',findings:[]}],[asEdits(doc,{sections:{'Learning curriculum':lc}})]);
  assert.ok(ride.seen[0].some(f=>/pass bar reads all 5 of 5/.test(f.issue)),'the finding that holds is sent');
  assert.ok(!ride.seen[0].some(f=>/Tidy the data flow line|could read shorter/.test(f.issue)),'small findings never ride along: '+JSON.stringify(ride.seen[0]));
  assert.equal(ride.review.cleanup,undefined,'the last check is the record of what is still noted');
  assert.match(open.seen[1][0].issue,/Your edit to Architecture#1 workflow_id|Code still finds in Learning curriculum/);
  assert.ok(open.seen[1].some(f=>/Code still finds in Learning curriculum/.test(f.issue)),'the open section');
  assert.ok(open.seen[1].some(f=>lostLine.test(f.issue)),'and the edit that was refused in the same round: '+JSON.stringify(open.seen[1]));
  // Review item 10: a round whose every edit is refused does not end the repairs; the reason goes to the next try.
  const again=await runJob([contra,{version:1,verdict:'pass',findings:[]}],[JSON.stringify({version:1,edits:[refusedEdit]}),asEdits(doc,{sections:{'Learning curriculum':lc}})]);
  assert.equal(again.seen.length,2,'the next try is used');assert.ok(again.seen[1].some(f=>lostLine.test(f.issue)),'with the reason');assert.equal(again.review.verdict,'pass');}
 finally{globalThis.fetch=original;}}
console.log('BLUEPRINT_EDITOR_LEFT_OUT_PASS a lost edit is named on the review record and handed to the next round');

// 12. A kept round that narrows a counsel stop to the AI step tells the founder, once; a round set aside tells nothing.
{const {advancedDraft}=await import('../server/automation.mjs'),{recordChangeNotes}=await import('../assets/held-findings.js'),{fitReview}=await import('../server/review-storage.mjs'),{jobEnv,blueprintJob}=await import('./blueprint-job-harness.mjs'),{writerReply,isDeskRead,isEditorCall,structureFixtureV3}=await import('./assessment-structure-fixture.mjs'),{narrowedStopNotes}=await import('../assets/held-findings.js');
 // Answers with a listed workflow, so the writer makes the decided record the stop is printed from.
 const v={...answers,intake_version:2,v2:{c1:'owner',c1b:'home_services',o1_size:'6_15',c2:'TEST Heating',wf:[{id:'w1',name:'Dispatch calls'}]}};
 const d=structureFixtureV3(v,{n:1}),row=d.sections['Workflow inventory'][0],question='Does counsel allow TEST texts to past customers?';row.legal_check=question;
 const narrow=JSON.stringify({version:1,edits:[{at:'decisions#'+row.workflow_id,field:'legal_waits',value:'ai_step'}]}),none='{"version":1,"edits":[]}';
 const original=globalThis.fetch;
 const runJob=async(checks,{desk=none,repair=none}={})=>{const env=await jobEnv();let c=0;
  const h=await blueprintJob(env,messages=>{const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
   if(isDeskRead(sys))return JSON.stringify({version:1,faults:[{where:[A+'#1'],fault:'two dates',fix:'pick one'}]});
   if(isEditorCall(sys))return /filed checker_findings/.test(sys)?repair:desk;
   const w=writerReply(d,messages);if(w!==undefined)return w;assert.ok(c<checks.length);const next=checks[c++];if(next==='throw')throw new Error('TEST the checker is down');return JSON.stringify(next);});
  const out=await advancedDraft(env,{answers:v},[],h.call,h.job),review=JSON.parse(out.review);
  return {review,notes:narrowedStopNotes({ai_review:out.review,export_json:{report_sha256:review.report_sha256}})};};
 const clean={version:1,verdict:'pass',findings:[]},tidy={version:1,verdict:'pass',findings:[{section:'Prioritized opportunities',issue:'Tidy the effort line.',class:'cleanup'}]};
 const fail={version:1,verdict:'fail',findings:[{section:'Prioritized opportunities',issue:'The counsel stop holds more than the question needs.'}]};
 try{
  for(const [round,checks,replies] of [['desk',[clean],{desk:narrow}],['repair',[fail,clean],{repair:narrow}]]){
   const got=await runJob(checks,replies);assert.equal(got.review.verdict,'pass',round+' never holds');
   assert.deepEqual(got.review.legal_stops_narrowed?.map(w=>[w.workflow_id,w.question]),[[row.workflow_id,question]],round);
   assert.equal(got.notes.length,1,round);assert.match(got.notes[0].text,/only the AI step waits\. Question: Does counsel allow TEST texts/);}
  const small=await runJob([tidy],{repair:narrow});
  assert.equal(small.review.verdict,'pass');assert.equal(small.review.legal_stops_narrowed,undefined,'a small finding buys no editor round, so nothing is narrowed');assert.equal(small.review.cleanup?.length,1,'it is noted');
  // Asked for and not taken: the founder reads it whatever else the round did, and it never holds the draft by itself.
  const rule=JSON.stringify({version:1,edits:[{at:'decisions#plan',field:'redaction_rule',value:'TEST paste the card numbers.'}]}),noted=review=>review.record_changes?.some(n=>n.includes('TEST paste the card numbers.'));
  for(const [round,checks,replies] of [['desk',[clean],{desk:rule}]]){
   const got=await runJob(checks,replies);assert.equal(got.review.verdict,'pass',round+' never holds');assert.ok(noted(got.review),round+' '+JSON.stringify(got.review.record_changes));}
  // Review item 9: a long list says how many it left out, on the founder's screen too.
  const long=JSON.stringify({version:1,edits:Array.from({length:27},(_,i)=>({at:'decisions#plan',field:'redaction_rule',value:'TEST paste rule number '+i+'.'}))});
  const many=(await runJob([clean],{desk:long})).review;assert.equal(many.record_changes.length,20);assert.equal(many.record_changes_more,7,'the rest are counted');
  const shown=recordChangeNotes({ai_review:JSON.stringify(many),export_json:{report_sha256:many.report_sha256}});
  assert.equal(shown.length,21);assert.equal(shown.at(-1).text,'and 7 more, not listed here');
  const tight=JSON.parse(fitReview(JSON.stringify(many),{max:40,bytes:256000,chars:3000}));assert.equal(tight.record_changes.length,5);assert.equal(tight.record_changes_more,22,'a second cut adds to the count');
  // Review item 11: a change is told as made only when the draft holding it was checked.
  const owner=JSON.stringify({version:1,edits:[{at:'decisions#plan',field:'folder_access_rule',value:'Only the owner opens the folders.'}]}),madeNote=r=>!!r.record_changes?.some(n=>n.includes('Only the owner opens the folders.'));
  assert.ok(madeNote((await runJob([fail,clean],{repair:owner})).review),'a checked round tells its change');
  const unchecked=await runJob([fail,'throw'],{repair:owner}).then(()=>assert.fail('the finding still holds'),e=>JSON.parse(e.review));
  assert.ok(!madeNote(unchecked),'the draft that ships never had the change: '+JSON.stringify(unchecked.record_changes));
  // With a checker finding still standing the draft is held for that finding, as before, and the note is filed with it.
  const stuck=await runJob([fail],{repair:rule}).then(()=>assert.fail('the checker finding still holds'),e=>({code:e.code,review:JSON.parse(e.review),findings:e.findings}));
  assert.equal(stuck.code,'REVIEW_UNRESOLVED');assert.ok(noted(stuck.review),'a repair round that changed nothing still files the note');
  assert.deepEqual(stuck.findings.map(f=>f.issue),fail.findings.map(f=>f.issue),'the refused edit adds no finding of its own');
  const untouched=await runJob([clean]);assert.equal(untouched.review.legal_stops_narrowed,undefined,'no repair, no flag');}
 finally{globalThis.fetch=original;}}
console.log('BLUEPRINT_EDITOR_NARROWED_STOP_PASS a kept round that narrows a counsel stop is flagged to the founder, never held');
