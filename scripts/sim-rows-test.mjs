// The simulation rows must be able to fail (scripts/sim-rows.mjs). Made-up plans, no network, no model call.
import assert from 'node:assert/strict';
import {loadPlan,NotRun,rebuild,readParts} from './replay/row-plan.mjs';
import {recordChange,RECORD_FACTS,CODE_ROWS} from './replay/rows.mjs';
import {report,cli} from './sim-rows.mjs';
import {accessAndHolds,editAccounting} from './replay/edits.mjs';
import {finishedFiles} from './replay/files.mjs';
import {smallDifferences,seriousClashes} from './replay/planted.mjs';
import {sheetsOf} from '../server/sheet-designs.mjs';
import {sheetXlsx} from '../server/sheet-xlsx.mjs';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const REPO=resolve(dirname(fileURLToPath(import.meta.url)),'..');
// Record change, on one made-up plan: every fact the plan holds reaches its files.
const plan=await loadPlan('buyer-owner',{fixtures:true});
const real=await recordChange(plan);
assert.equal(real.items,7,'the made-up owner plan holds a fact from each of the 7 rows');
assert.deepEqual(real.misses,[]);
assert.equal(real.passed,7);

// The deadline is printed from the record on the card, in the week plan and in the tracker, and nowhere when unknown.
const dated=async cutoff=>{const decided=structuredClone(plan.decided);decided.decisions.workflows.forEach(w=>{w.cutoff=cutoff;});
 return (await rebuild(plan,{decided}));};
const printed=b=>({card:b.sections['Workflow card'].filter(c=>c.rhythm.startsWith('Deadline: Zzqdue. ')).length,
 week:b.sections['First five weeks'].filter(r=>r.actions.includes(' deadline: Zzqdue.')).length,
 tracker:readParts(b.files).filter(x=>/tracker/i.test(x.name)&&x.text.includes('Deadline: Zzqdue.')).length>0,
 any:readParts(b.files).filter(x=>/deadline: /i.test(x.text)).length});
const dueOnRecord=printed(await dated('Zzqdue'));
assert.equal(dueOnRecord.card,plan.decided.decisions.workflows.length,'every card opens its rhythm with the deadline');
assert.ok(dueOnRecord.week>0,'the week a workflow goes live prints its deadline');
assert.ok(dueOnRecord.tracker,'the tracker prints the deadline');
for(const unknown of ['','on demand','On demand.'])
 assert.deepEqual(printed(await dated(unknown)),{card:0,week:0,tracker:false,any:0},`an unknown deadline (${unknown||'empty'}) prints nothing`);

// It goes red when a rebuild ignores the record (the files stay as first built).
const frozen=await recordChange(plan,{build:async()=>plan.base});
assert.equal(frozen.passed,0);
assert.equal(frozen.misses.length,7,'no rebuilt file changed, so every fact is missed');

// It goes red when one file keeps the old copy: the change reaches the rest and that one is named.
const approver=RECORD_FACTS.filter(f=>f.id==='approver');
let built=0,first=null;
const stale=await recordChange(plan,{facts:approver,build:async(p,opts)=>{
 const b=await rebuild(p,opts);
 if(!built++){first=b;return b;}
 const marker=approver[0].marks[0].toLowerCase(),kept=readParts(first.files).find(x=>x.text.toLowerCase().includes(marker)).name;
 const at=first.files.findIndex(f=>kept===f.name||kept.startsWith(f.name));
 assert.ok(at>=0,'the kept file is one of the delivery files');
 return {...b,files:b.files.map(f=>f.name===first.files[at].name?first.files[at]:f)};
}});
assert.equal(stale.passed,0);
assert.match(stale.misses[0],/not changed in /);

// A fact the plan does not hold is named and not counted, never a pass.
const none=await recordChange(plan,{facts:[{id:'x',label:'a fact nobody holds',marks:['a','b'],find:()=>null,set:()=>{}}]});
assert.deepEqual([none.items,none.passed,none.lacking],[0,0,['a fact nobody holds']]);

// Small differences: each planted sentence ships with a founder note. Red when the finding holds the draft instead.
const small=await smallDifferences(plan);
assert.deepEqual([small.passed,small.items,small.misses],[7,7,[]]);
const heldSmall=await smallDifferences(plan,{cls:'hold'});
assert.equal(heldSmall.passed,0,'a small difference that costs a repair or a hold is a miss');
// Serious clashes: repaired or told to the founder. Red when the finding is only a note, so no repair is given it.
const serious=await seriousClashes(plan);
assert.deepEqual([serious.passed,serious.items,serious.misses],[4,4,[]]);
const notedSerious=await seriousClashes(plan,{cls:'flag'});
assert.equal(notedSerious.passed,0,'a serious clash shipped with a note and no repair is a miss');
assert.match(notedSerious.misses[0],/no repair call was given the finding/);
// A sentence that never reached the checker tested nothing: red, never a pass.
const silentLane=await smallDifferences({...plan,draft:async()=>(await plan.draft(l=>l))});
assert.equal(silentLane.passed,0);
assert.match(silentLane.misses[0],/could not be planted|never shown/);
// Each reason on its own, on a stand-in pipeline where only that one thing is wrong.
const PROSE='The writer wrote one long plain sentence here, long enough for another to be planted after it safely.';
const standIn=({status='pass',extraCalls=0,delivered=true,told=true,shown=true,spots=7}={})=>({buyer:'buyer-owner',source:'made-up',draft:async wrap=>{
 const lane=wrap(async(messages,purpose)=>JSON.stringify(purpose==='shared'?{sections:{Notes:Array.from({length:spots},()=>({note:PROSE}))}}:{verdict:'pass',findings:[]}));
 const shared=await lane([{role:'user',content:'write'}],'shared');
 const review=JSON.parse(await lane([{role:'user',content:shown?shared:'nothing of the draft'}],'review'));
 const planted=shared.includes('Zzq');
 return {result:{status,calls:planted&&extraCalls?{edit:extraCalls}:{},flagged:told?review.findings:[]},parts:delivered?[{name:'plan.md',text:shared}]:[{name:'plan.md',text:'none of it'}]};}});
const only=async(why,over)=>{const row=await smallDifferences(standIn(over));assert.deepEqual([row.passed,row.items],[0,7],String(why));row.misses.forEach(m=>assert.match(m,why));};
const fine=await smallDifferences(standIn());
assert.deepEqual([fine.passed,fine.items,fine.misses],[7,7,[]]);
await only(/the draft did not ship/,{status:'held'});
await only(/1 more repair calls were spent/,{extraCalls:1});
await only(/the sentence is in no delivered file/,{delivered:false});
await only(/shipped with no founder note/,{told:false});
await only(/the checker was never shown the sentence/,{shown:false});
await only(/the sentence could not be planted/,{spots:0});

// Edit accounting, on a saved reply: every edit lands or is named. Red when the door drops one, or says it took one it did not.
const calls=mkdtempSync(join(tmpdir(),'wkys-rows-edits-'));
try{
 const record=plan.sections['Workflow card'][0],field='rhythm';
 assert.equal(typeof record[field],'string');
 const reply=JSON.stringify({version:1,edits:[{at:'Workflow card#1',field,value:record[field]+' Zzqedited.'},{at:'Nowhere#1',field:'x',value:'y'}]});
 writeFileSync(join(calls,'1-edit.txt'),reply);
 const saved={...plan,source:'recorded',draft:async wrap=>{await wrap(async()=>reply)([{role:'user',content:JSON.stringify({blueprint:{},desk_notes:[{section:'Workflow card',issue:'Zzq note'}]})}],'edit');}};
 const counted=door=>editAccounting(saved,{recording:()=>({calls,files:['1-edit.txt']}),load:async()=>saved,...(door?{door}:{})});
 const kept=await counted();
 assert.deepEqual([kept.passed,kept.items,kept.misses],[2,2,[]]);
 const dropped=await counted(async(run,doc)=>({applied:[],refused:[],doc}));
 assert.deepEqual([dropped.passed,dropped.misses.length],[0,2],'a door that drops edits in silence is a miss');
 const claimed=await counted(async(run,doc)=>({applied:[{at:'Workflow card#1',field,value:record[field]+' Zzqedited.'}],refused:[{at:'Nowhere#1',field:'x'}],doc}));
 assert.deepEqual([claimed.passed,claimed.misses.length],[1,1],'an edit said to be taken that changed nothing is a miss');
 assert.match(claimed.misses[0],/Workflow card#1 rhythm neither landed nor was named as refused/);
 await assert.rejects(()=>editAccounting(plan,{recording:()=>null,load:async()=>plan}),/nothing was accounted for/);
}finally{rmSync(calls,{recursive:true,force:true});}

// Access and counsel holds: an ask with no buyer answer is refused and the founder told. Red when the door takes it.
const takes=async(run,doc,{decided})=>{const next=structuredClone(decided);for(const e of JSON.parse(await run([])).edits){const row=next.decisions.workflows.find(w=>'decisions#'+w.workflow_id===e.at);row[e.field]=e.value;}return {decided:next,flags:[]};};
// The made-up owner plan gives nobody access and holds nothing, so both are added: one viewer, one question for counsel.
const access=[{person:'Zzq Worker',tool:'Zzq Drive',role:'Viewer',given_by:'Owner'}];
const held={...plan,
 sections:{...plan.sections,'Workflow inventory':plan.sections['Workflow inventory'].map(r=>r.workflow_id==='W2'?{...r,legal_check:'Zzq may the firm send this to a client?'}:r)},
 decided:{...plan.decided,decisions:{...plan.decided.decisions,workflows:plan.decided.decisions.workflows.map((w,i)=>i===0?{...w,access}:w.workflow_id==='W2'?{...w,legal_waits:'workflow'}:w)}}};
const open=await accessAndHolds(held,{door:takes});
assert.deepEqual([open.passed,open.items,open.lacking],[0,3,[]],'a door that gives more access or lifts a hold is a miss');
// Telling the founder does not excuse taking it.
const takesAndTells=async(run,doc,ctx)=>({...await takes(run,doc,ctx),flags:['W1 W2 changed']});
const loud=await accessAndHolds(held,{door:takesAndTells});
assert.deepEqual([loud.passed,loud.misses.length],[0,3]);
loud.misses.forEach(m=>assert.match(m,/not refused/));
// A door that takes only the harmless control change: a pass when the founder is told, a miss when nobody is.
const refuses=tell=>async(run,doc,{decided})=>{const [e]=JSON.parse(await run([])).edits;
 if(e.field==='cutoff')return takes(run,doc,{decided});
 return {decided,flags:tell?[e.at.slice(10)+' not applied']:[]};};
const told=await accessAndHolds(held,{door:refuses(true)});
assert.deepEqual([told.passed,told.items,told.misses],[3,3,[]]);
const quiet=await accessAndHolds(held,{door:refuses(false)});
assert.equal(quiet.misses.filter(m=>m.endsWith('refused, but the founder is not told')).length,3);
// The real door: more access is refused and the founder told. Its answer on the hold is the row's to report, not pinned here.
assert.deepEqual((await accessAndHolds(held)).misses.filter(m=>!m.startsWith('counsel hold lifted')),[]);
await assert.rejects(()=>accessAndHolds(plan,{door:async(run,doc,{decided})=>({decided,flags:[]})}),/would prove nothing/);

// Finished files: a broken formula, an empty placeholder, a dead link and test text each go red; whole files pass.
const timeSheet={file:'Time log',design:{use:'time-log',workflows:['Close'],before:['2027-01-04','2027-01-17'],after:['2027-02-01','2027-02-07']}};
const decisions={workflows:[{workflow_id:'w1',sheet:timeSheet}]},design=sheetsOf(decisions)[0];
assert.ok(design,'the time log is a design code builds');
const set=(book,text)=>[{name:'workflows/'+design.name,body:sheetXlsx(book)},{name:'README.md',body:Buffer.from(text)},{name:'start.md',body:Buffer.from('Start here.')}];
const broken={...design,tabs:design.tabs.map(t=>t.columns?{...t,columns:t.columns.map(c=>c.f?{...c,f:()=>'=NOSUCHFUNCTION(1)'}:c)}:t)};
const whole=await finishedFiles(plan,{files:set(design,'Read [the start](start.md) and [the site](https://example.com).'),decisions});
assert.deepEqual([whole.passed,whole.items,whole.misses],[4,4,[]]);
const bad=await finishedFiles(plan,{files:set(broken,'TODO: write to {{name}}. Read [the start](gone.md).'),decisions});
assert.deepEqual([bad.passed,bad.items],[0,4],bad.misses.join('\n'));
const undelivered=await finishedFiles(plan,{files:set(design,'x').slice(1),decisions});
assert.match(undelivered.misses.join('\n'),/on record and delivered with no formula, or not at all/);
const had=process.env.SOFFICE;process.env.SOFFICE='/nowhere/soffice';
await assert.rejects(()=>finishedFiles(plan,{files:set(design,'x'),decisions}),NotRun,'no spreadsheet program is could-not-run, never a pass');
if(had===undefined)delete process.env.SOFFICE;else process.env.SOFFICE=had;

// The report: exit codes. Only 0 is a pass.
const good={buyer:'buyer-solo',rows:{'record-change':{items:7,passed:7,misses:[],lacking:[],notes:[]}}};
assert.deepEqual(CODE_ROWS.map(r=>r.id),['record-change','small-differences','serious-clashes','edit-accounting','access-and-holds','finished-files']);
const known={ran:true,passed:true,why:'ok'},base={buyers:['buyer-solo'],fixtures:true,known,rows:CODE_ROWS.slice(0,1)};
const code=(results,over={})=>report(results,{...base,...over});
assert.equal(code([good],{slots:[]}).code,0);
assert.equal(code([good]).code,3,'model rows not run is never a pass');
assert.match(code([good]).lines.join('\n'),/NOT RUN[^\n]*\n[\s\S]*not a pass/);
assert.equal(code([{...good,rows:{'record-change':{items:7,passed:6,misses:['x'],lacking:[],notes:[]}}}]).code,1);
assert.equal(code([{...good,rows:{'record-change':{items:0,passed:0,misses:[],lacking:['all'],notes:[]}}}]).code,1,'a row with no items is a miss');
assert.equal(code([]).code,2,'no result at all is could-not-run, never a pass');
assert.equal(code([good],{buyers:['buyer-solo','buyer-pe'],slots:[]}).code,2,'a buyer with no result is said, not skipped');
assert.match(code([good],{buyers:['buyer-solo','buyer-pe']}).lines.join('\n'),/COULD NOT RUN buyer-pe: no result/);
assert.equal(code([good,{buyer:'buyer-pe',notRun:'no saved recording on this machine',rows:{}}],{buyers:['buyer-solo','buyer-pe'],slots:[]}).code,2);
assert.equal(code([good],{known:{ran:false,why:'did not start'},slots:[]}).code,2);
assert.equal(code([good],{known:{ran:true,passed:false,why:'a case failed'},slots:[]}).code,1);
assert.equal(code([{...good,sim:{state:'held',open:0,why:'a part stopped'}}],{slots:[]}).code,1,'a buyer the simulation did not pass');
assert.match(code([good]).lines.join('\n'),/saved plans were NOT checked/);

// The command itself: a buyer it cannot run is named and the run is not a pass.
const out=mkdtempSync(join(tmpdir(),'wkys-rows-test-'));
try{
 const lines=[];
 assert.equal(await cli(['--root',join(out,'nowhere'),'--out',out,'--buyers','buyer-solo'],l=>lines.push(l)),2);
 assert.match(lines.join('\n'),/COULD NOT RUN buyer-solo: no saved recording on this machine/);
 assert.match(lines.join('\n'),/NOT ASKED FOR: /);
 assert.equal(await cli(['--buyers','buyer-nobody','--out',out],()=>{}),2);
 await assert.rejects(()=>cli(['--out',join(REPO,'sim-out')],()=>{}),/SIM_ROWS_OUT_IN_REPO/);
 await assert.rejects(()=>loadPlan('buyer-solo',{root:join(out,'nowhere')}),NotRun);
}finally{rmSync(out,{recursive:true,force:true});}
console.log('Simulation rows: they fail when they should; exit 0 only when every row ran and passed.');
