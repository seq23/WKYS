// The recorded all-11 simulation (scripts/replay/recorded-sim.mjs, npm run sim:11) with made-up recordings: no model
// call, no browser, no network. It proves the gate replays the pinned recording at the date it was written and refuses
// to pass anything it did not run.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync,existsSync,utimesSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {freeRunBuyer} from './free-run-v7.mjs';
import {recordedSim,findRecording,recordedLane,PINNED} from './replay/recorded-sim.mjs';
import {BUYERS,PASS_VERDICT} from './replay/saved-drafts.mjs';
import {answersFixture,structureFixtureV3,NO_FAULTS,asEdits} from './assessment-structure-fixture.mjs';
import {sharedSections,PART_SECTIONS,FINISH_SECTIONS} from '../server/blueprint-writer.mjs';
import {UNPLANNED} from '../server/assessment-structure.mjs';
import {VENDOR_PRICES,fresh} from '../server/vendor-prices.mjs';

assert.deepEqual(Object.keys(PINNED).sort(),[...BUYERS].sort(),'every buyer type has a pinned recording, and no other');
for(const run of Object.values(PINNED))assert.ok(!/^replay|-failed$/.test(run),run+' is not a recording');

const answers={...answersFixture,automation_scope:'business',buyer_family:'solo'},doc=structureFixtureV3(answers);
const pick=hs=>Object.fromEntries(hs.map(h=>[h,doc.sections[h]]));
const n=doc.sections['Workflow inventory'].length;
const writer=async(messages,purpose)=>{
 const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
 if(purpose==='review')return PASS_VERDICT;
 if(purpose==='desk')return NO_FAULTS;
 if(purpose==='shared')return JSON.stringify({version:5,sections:pick(sharedSections(n,UNPLANNED in doc.sections))});
 if(purpose==='part'){const ids=/for only ((?:W\d+(?:, )?)+) of the/.exec(sys)[1].split(', ');return JSON.stringify({version:5,sections:Object.fromEntries(PART_SECTIONS.map(h=>[h,doc.sections[h].filter(r=>ids.includes(r.workflow_id))]))});}
 if(purpose==='growth')return JSON.stringify({version:5,sections:pick(['Growth moves'])});
 if(purpose==='finish')return JSON.stringify({version:5,sections:pick(FINISH_SECTIONS)});
 if(purpose==='repair'){const req=JSON.parse(messages.filter(m=>m.role==='user').map(m=>m.content).join(''));return JSON.stringify({version:1,sections:pick(req.targets)});}
 if(purpose==='edit_repair')return asEdits(doc,{sections:{Architecture:doc.sections.Architecture.map(r=>({...r,data_flow:r.data_flow+' The owner reads it first.'}))}});
 if(purpose==='trade_normaliser')return JSON.stringify({trade_noun:'bookkeeping',closest_pack:'accounting',fits_pack:'yes',confidence:'high',unit_noun:'client file',safety_flag:false,regulated_flags:[],regulated_acts:[],other_act:'',pattern_tags:['admin']});
 throw Error('fake writer: unexpected purpose '+purpose);
};
const render={fetch:async()=>new Response(Buffer.concat([Buffer.from('%PDF-1.7\n'),Buffer.alloc(2000,32)]))};

const tmp=mkdtempSync(join(tmpdir(),'wkys-sim11-test-'));
const root=join(tmp,'recordings'),repo=join(tmp,'repo'),recordedAt=new Date('2026-12-19T12:00:00Z');
const out=name=>join(tmp,name);
const quiet=()=>{};
try{
 mkdirSync(repo);const git=(...a)=>execFileSync('git',a,{cwd:repo});
 git('init','-q');writeFileSync(join(repo,'tracked'),'1');git('add','tracked');git('-c','user.name=t','-c','user.email=t@example.com','commit','-qm','t');

 // One made-up recording for one buyer, dated a week before this test was written.
 const dir=join(root,'run-a','buyer-solo');mkdirSync(dir,{recursive:true});
 const made=await freeRunBuyer({buyer:'buyer-solo',lane:writer,render,dir,answers});
 assert.equal(made.status,'pass',JSON.stringify([made.code,made.message,made.findings]));
 for(const f of readdirSync(join(dir,'calls')))utimesSync(join(dir,'calls',f),recordedAt,recordedAt);
 const pins={'buyer-solo':'run-a'};
 // The made-up recording is of the fixture intake, so the replay is given the same one; the pipeline and the recorded
 // lane are the real ones. (The default run, over the buyers' own intakes, is S0.)
 const fixtureRun=async({buyers,lane,render})=>({results:[await freeRunBuyer({buyer:buyers[0],lane,render,answers})]});
 const sim=(name,extra={})=>recordedSim({root,out:out(name),buyers:['buyer-solo'],pins,repo,render,run:fixtureRun,log:quiet,...extra});

 // S0 the default run is the real free run: it reads the recorded calls, and a recording that does not fit does not pass.
 {const r=await recordedSim({root,out:out('default'),buyers:['buyer-solo'],pins,repo,render,log:quiet});
  assert.ok(r.report.buyers['buyer-solo'].gaps.includes('trade_normaliser'),'the buyer\'s own intake asks for its trade call: '+JSON.stringify(r.report.buyers['buyer-solo']));
  assert.equal(r.code,1);}

 // S1 the recording replays to a pass.
 {const r=await sim('pass');assert.equal(r.code,0,JSON.stringify(r.report));assert.equal(r.report.buyers['buyer-solo'].state,'pass');
  assert.ok(existsSync(join(out('pass'),'replay-report.json')));}

 // S1b a price row re-read after the recording stays on the list while it replays (the recorded replies cite rows by
 // number), and has its real read date again afterwards.
 {const row=VENDOR_PRICES.find(r=>r.product==='ChatGPT Business'),read=row.checked_at;
  assert.ok(Date.parse(read)>recordedAt.getTime(),'the row was re-read after this recording');
  let listed;
  await sim('reread',{run:async a=>{listed=fresh(row,Date.now());return fixtureRun(a);}});
  assert.equal(listed,true,'the re-read row is on the list during the replay');
  assert.equal(row.checked_at,read);}

 // S2 the buyer is replayed at the moment its recording was written, and the real clock comes back.
 {const seen=[];const before=Date.now();
  await sim('clock',{run:async()=>{seen.push(new Date().toISOString().slice(0,10),new Date(Date.now()).toISOString().slice(0,10));return {results:[{status:'pass',files:[],checked:true}]};}});
  assert.deepEqual(seen,['2026-12-19','2026-12-19'],'the run sees the recording date');
  assert.ok(Math.abs(Date.now()-before)<60000,'the clock is put back');
  await assert.doesNotReject(sim('throws',{run:async()=>{throw Error('boom');}}));
  assert.ok(Math.abs(Date.now()-before)<60000,'the clock is put back after a failure');}

 // S3 nothing recorded is never a pass: no folder, an unpinned buyer, a pinned run that is not there.
 for(const [name,extra] of [['none',{root:join(tmp,'nowhere')}],['unpinned',{pins:{}}],['missing',{pins:{'buyer-solo':'run-b'}}]]){
  const r=await sim(name,extra);assert.equal(r.code,2,name);assert.equal(r.report.buyers['buyer-solo'].state,'NO_RECORDING',name);}
 assert.equal(findRecording(root,'buyer-solo',{'buyer-solo':'run-b'}),null,'no other run is picked in place of a missing pin');
 {const r=await sim('half',{buyers:['buyer-solo','buyer-owner']});assert.equal(r.code,1,'one of two not recorded is a fail');}

 // S4 a recording the code now asks more of than it holds is a fail that names the missing call.
 {const thin=join(root,'run-thin','buyer-solo','calls');mkdirSync(thin,{recursive:true});
  for(const f of readdirSync(join(dir,'calls')).filter(f=>!/-review\.txt$/.test(f))){writeFileSync(join(thin,f),readFileSync(join(dir,'calls',f)));utimesSync(join(thin,f),recordedAt,recordedAt);}
  const r=await sim('gap',{pins:{'buyer-solo':'run-thin'}});assert.equal(r.code,1);assert.ok(r.report.buyers['buyer-solo'].gaps.includes('review'),JSON.stringify(r.report.buyers['buyer-solo']));}

 // S5 the pass marker: only with all 11, only on a clean tree.
 const marker=join(root,'sim11-pass.json');
 {const r=await sim('mark-one',{markPass:true});assert.equal(r.code,1,'one buyer is not all 11');assert.ok(!existsSync(marker));}
 const all={buyers:BUYERS,markPass:true,pins:Object.fromEntries(BUYERS.map(b=>[b,'run-all'])),run:async()=>({results:[{status:'pass',files:[],checked:true}]})};
 for(const b of BUYERS){const d=join(root,'run-all',b,'calls');mkdirSync(d,{recursive:true});writeFileSync(join(d,'01-shared.txt'),'{}');writeFileSync(join(d,'02-finish.txt'),'{}');}
 writeFileSync(join(repo,'tracked'),'2');
 {const r=await sim('dirty',all);assert.equal(r.code,1);assert.ok(!existsSync(marker),'a changed tracked file proves nothing about the commit');}
 writeFileSync(join(repo,'tracked'),'1');
 {const r=await sim('clean',all);assert.equal(r.code,0);const m=JSON.parse(readFileSync(marker,'utf8'));assert.equal(m.passed.length,11);
  assert.equal(m.wkys_sha,execFileSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).trim());}

 // S6 what is still open on a passing set is listed and counted, never reported as nothing.
 {const said=[];const held={status:'pass',files:[],checked:true,flagged:[{section:'Cost assumptions',issue:'one seat stated twice'}],cleanup:[{section:'Three quick wins',issue:'a quick win overpromises'}],sections_left_unrepaired:[{sections:['Architecture'],issue:'who opens the folder'}],edits_left_out:[{stage:'desk',at:'For your situation#3',why:'names no editable field'}]};
  const r=await sim('open',{run:async()=>({results:[held]}),log:l=>said.push(l)});
  const b=r.report.buyers['buyer-solo'];
  assert.deepEqual(b.open.map(o=>[o.list,o.section,o.issue]),[['flagged','Cost assumptions','one seat stated twice'],['cleanup','Three quick wins','a quick win overpromises'],['unrepaired','Architecture','who opens the folder']]);
  assert.equal(b.left_out.length,1);
  assert.equal(r.report.open_findings,3);
  assert.equal(JSON.parse(readFileSync(join(out('open'),'replay-report.json'),'utf8')).open_findings,3);
  assert.ok(said.some(l=>/buyer-solo pass: 3 open findings, 1 edits left out/.test(l)),said.join('\n'));
  assert.ok(said.some(l=>/1\/1 pass, 3 open findings/.test(l)),said.join('\n'));}

 // S7 a set whose review was not read is not checked: never a pass, never zero findings.
 {const said=[];const r=await sim('unread',{run:async()=>({results:[{status:'pass',files:[]}]}),log:l=>said.push(l)});
  const b=r.report.buyers['buyer-solo'];
  assert.equal(b.state,'not_checked');assert.equal(b.open,null);assert.equal(r.code,1);
  assert.ok(said.some(l=>/open findings NOT CHECKED/.test(l)),said.join('\n'));}
 // S8 the real run marks its review as read, so S7 is not every run.
 {const made=await freeRunBuyer({buyer:'buyer-solo',lane:recordedLane(findRecording(root,'buyer-solo',pins)),render,answers});
  assert.equal(made.checked,true,'free-run marks a read review: '+made.status+' '+(made.message||''));}

 // S9 the real route: every check the pipeline ships a draft past leaves that buyer not checked. Each recording below is
 // run-a with one thing changed, replayed through the real free run and the real job.
 {const calls=join(dir,'calls'),names=readdirSync(calls);
  const variant=(run,change)=>{const d=join(root,run,'buyer-solo','calls');mkdirSync(d,{recursive:true});
   const files=Object.fromEntries(names.map(f=>[f,readFileSync(join(calls,f),'utf8')]));change(files);
   for(const [f,body] of Object.entries(files)){writeFileSync(join(d,f),body);utimesSync(join(d,f),recordedAt,recordedAt);}};
  const of=(files,kind)=>Object.keys(files).filter(f=>f.replace(/^\d+-/,'')===kind+'.txt');
  const check=async(run,why,label)=>{const r=await sim(run,{pins:{'buyer-solo':run}});const b=r.report.buyers['buyer-solo'];
   assert.equal(b.state,'not_checked',label+': '+JSON.stringify([b.state,b.skipped,b.why]));assert.ok(b.skipped.some(s=>why.test(s)),label+': '+JSON.stringify(b.skipped));assert.equal(r.code,1,label);return b;};
  assert.equal(of(Object.fromEntries(names.map(f=>[f,1])),'desk').length,3,'the recording holds the three desk reads');
  variant('run-nodesk',f=>{for(const k of of(f,'desk'))delete f[k];});
  {const r=await sim('nodesk',{pins:{'buyer-solo':'run-nodesk'}}),b=r.report.buyers['buyer-solo'];
   assert.notEqual(b.state,'pass','no desk reply recorded');assert.ok(b.gaps.includes('desk'),JSON.stringify(b));assert.equal(r.code,1);}
  variant('run-onedesk',f=>{f[of(f,'desk')[0]]='cut off';});
  await check('run-onedesk',/DESK_READ_NOT_USED/,'one unreadable desk read');
  const fault=JSON.stringify({faults:[{where:['Architecture#1'],fault:'the folder owner is not named',fix:'name the owner'}]});
  variant('run-noedit',f=>{f[of(f,'desk')[0]]=fault;f['90-edit.txt']='cut off';});
  {const b=await check('run-noedit',/EDITOR_NOT_APPLIED/,'the desk editor could not be read');
   assert.ok(b.open.some(o=>o.list==='not_done'&&o.issue==='EDITOR_NOT_APPLIED'),'and it is listed as open: '+JSON.stringify(b.open));}
  // A note on a passing draft ships with no edit round and no second review (her ruling 28 Dec 2026), and stays listed.
  const tidy=JSON.stringify({version:1,verdict:'pass',findings:[{section:'Prioritized opportunities',issue:'Tidy the effort line.',class:'cleanup'}]});
  variant('run-tidy',f=>{for(const k of of(f,'review'))f[k]=tidy;});
  {const r=await sim('tidy',{pins:{'buyer-solo':'run-tidy'}}),b=r.report.buyers['buyer-solo'];
   assert.equal(b.state,'pass',JSON.stringify([b.state,b.skipped,b.why]));
   assert.ok(b.open.some(o=>o.list==='cleanup'&&o.issue==='Tidy the effort line.'),'the note is listed: '+JSON.stringify(b.open));
   assert.ok(!b.calls.edit_repair,'no edit round was bought for a note: '+JSON.stringify(b.calls));}
 }

 // S10 a gap or a skipped check never earns the marker, however the run came out.
 {rmSync(marker,{force:true});
  const swallow=async({lane})=>{await lane([],'desk').catch(()=>{});return {results:[{status:'pass',files:[],checked:true}]};};
  const r=await sim('swallowed',{...all,run:swallow});assert.equal(r.code,1);assert.ok(!existsSync(marker),'a swallowed gap writes no pass');
  assert.ok(Object.values(r.report.buyers).every(b=>b.state==='not_checked'&&/no recorded reply for desk/.test(b.skipped.join())),JSON.stringify(r.report.buyers['buyer-solo']));
  for(const extra of [{warnings:['DESK_READ_NOT_USED']},{warnings:['EDITOR_NOT_APPLIED']},{repair_error:'MODEL_CUT_OFF'}]){
   const s=await sim('skipped',{...all,run:async()=>({results:[{status:'pass',files:[],checked:true,...extra}]})});assert.equal(s.code,1,JSON.stringify(extra));assert.ok(!existsSync(marker),JSON.stringify(extra));}
  const ran=await sim('answered',{...all,run:async()=>({results:[{status:'pass',files:[],checked:true,warnings:['CODE_FINDINGS_FLAGGED'],repair_error:'EDITOR_CHANGED_NOTHING'}]})});
  assert.equal(ran.code,0,'an editor that answered is not a missed check');assert.deepEqual(JSON.parse(readFileSync(marker,'utf8')).gaps,[]);
  assert.ok(ran.report.buyers['buyer-solo'].open.some(o=>o.issue==='repair_error EDITOR_CHANGED_NOTHING'),'still listed as open');}
}finally{rmSync(tmp,{recursive:true,force:true});}
console.log('sim-11: the pinned recordings replay at their own date; nothing unrecorded passes');
