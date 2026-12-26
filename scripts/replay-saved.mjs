#!/usr/bin/env node
// npm run replay:saved -- [--gate] [--rewrite] [--fresh] [--two-reads] [--buyers a,b] [--batches on-x,on-y] [--root <attempts>] [--out <dir>]
// The all-11 release simulation is npm run sim:11 (scripts/replay/recorded-sim.mjs, recorded replies, no model). This
// one reads saved drafts: those saved by writer v4 pass none on a later writer unless --rewrite or --fresh writes them new.
// $0 replay of every buyer type's most complete saved paid TEST draft on the CURRENT code (scripts/replay/saved-drafts.mjs).
// Check mode (default): our own code decides (admission, repair loop on saved repairs, structure, QA, cost evidence,
// render); a check answers pass; a call no saved reply answers is NEEDS_REWRITE. --rewrite: those calls and the check go
// to the $0 plan lane (scripts/replay/plan-lane.mjs; run under vault:run). Every PASS gets blueprint.md and every file the buyer
// gets (both volumes, printed by the local render stand-in scripts/replay/local-render.mjs, the kit, tracker and slides) in
// <out>/<buyer>/, every buyer a result.json. --gate: exit 1 unless every buyer passes (batch-11.sh runs this before
// any paid batch and spends nothing on a non-zero exit). --fresh (implies --rewrite): the shared call, parts and finishing
// call are written new on the lane, testing the current writer prompts. --two-reads: the check runs twice and only a
// section both reads flag counts (a one-read nitpick never fails the gate). Exit 2: nothing to replay (Rule 0: zero buyers is never a pass).
// Exit 3: the plan lane stopped by name.
import {execFileSync} from 'node:child_process';
import {appendFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {homedir} from 'node:os';
import {replayBuyer,renderDelivery,BUYERS,DEFAULT_BATCHES} from './replay/saved-drafts.mjs';
import {localRender} from './replay/local-render.mjs';
import {planLane} from './replay/plan-lane.mjs';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';
import {pdfPageCount} from './e2e/read-gate.mjs';

const argv=process.argv.slice(2),flag=f=>argv.includes(f),opt=(f,d)=>{const i=argv.indexOf(f);return i>=0&&argv[i+1]?argv[i+1]:d;};
const base=join(homedir(),'Work/wkys-test-blueprints/2026-12-05');
const root=opt('--root',join(base,'attempts')),today=new Date().toISOString().slice(0,10);
const out=opt('--out',join(base,'replays',today)),batches=opt('--batches',DEFAULT_BATCHES.join(',')).split(','),buyers=opt('--buyers',BUYERS.join(',')).split(',');
const fresh=flag('--fresh'),twoReads=flag('--two-reads');
const lane=flag('--rewrite')||fresh?planLane({}):null,render=localRender();
let head='unknown';
try{
 head=execFileSync('git',['rev-parse','HEAD'],{cwd:new URL('..',import.meta.url),encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
}catch{
 // A replay can also run from a source archive without Git metadata.
}
let pass=0,seen=0;
for(const buyer of buyers){
 const r=await replayBuyer({root,batches,buyer,lane,fresh,twoReads});
 if(r.status==='LANE_STOP'){console.log(`${buyer} ${r.message}`);process.exit(3);}
 if(r.status!=='NO_DRAFT')seen++;
 const dir=join(out,buyer);mkdirSync(dir,{recursive:true,mode:0o700});
 let line=`${buyer} ${r.status}`;
 if(r.status==='PASS'){
  writeFileSync(join(dir,'blueprint.md'),r.report,{mode:0o600});
  try{const profile=profileById(buyer),files=await renderDelivery(r.report,profileAnswers(profile),r.publication,{render,preparedFor:profile.company||''});
   for(const f of files)writeFileSync(join(dir,f.name),f.body,{mode:0o600});
   const vol=files.find(f=>f.format==='blueprint-pdf');pass++;line+=` ${pdfPageCount(vol.body)}-page Blueprint + ${files.length-1} files in ${dir}`;}
  catch(e){r.status='RENDER_FAILED';r.message=String(e.message||e).slice(0,300);line=`${buyer} RENDER_FAILED ${r.message}`;}
 }else{if(r.report)writeFileSync(join(dir,'refused-draft.md'),r.report,{mode:0o600});line+=' '+(r.code?r.code+' ':'')+(r.message||JSON.stringify(r.detail||'')).slice(0,240);}
 const {report,publication,...summary}=r;writeFileSync(join(dir,'result.json'),JSON.stringify(summary,null,1)+'\n',{mode:0o600});
 console.log(line+(r.run?` (run ${r.run.slice(0,8)}, evidence ${r.evidence})`:''));
}
const summary=`REPLAY ${pass}/${buyers.length} pass, ${fresh?'fresh':flag('--rewrite')?'rewrite':'check'} mode${twoReads?', two reads':''}, $0; results in ${out}`;
console.log(summary);
const log=process.env.WKYS_REPLAY_LOG||join(homedir(),'Library/Logs/wkys-replay/replay-summary.log');
mkdirSync(dirname(log),{recursive:true,mode:0o700});
appendFileSync(log,`${new Date().toISOString()} ${head} ${summary}\n`,{mode:0o600});
if(!seen){console.log('NAMED STOP REPLAY_NOTHING_SAVED: no saved draft found in '+batches.join(', '));process.exit(2);}
if(flag('--gate')&&pass<buyers.length){console.log('NAMED STOP REPLAY_GATE: a saved draft still fails on this code; fix it before any paid batch');process.exit(1);}
