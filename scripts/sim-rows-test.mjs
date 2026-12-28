// The simulation rows must be able to fail (scripts/sim-rows.mjs). Made-up plans, no network, no model call.
import assert from 'node:assert/strict';
import {loadPlan,NotRun,rebuild,readParts} from './replay/row-plan.mjs';
import {recordChange,RECORD_FACTS,CODE_ROWS} from './replay/rows.mjs';
import {report,cli} from './sim-rows.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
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

// The report: exit codes. Only 0 is a pass.
const good={buyer:'buyer-solo',rows:{'record-change':{items:7,passed:7,misses:[],lacking:[],notes:[]}}};
const known={ran:true,passed:true,why:'ok'},base={buyers:['buyer-solo'],fixtures:true,known,rows:CODE_ROWS};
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
