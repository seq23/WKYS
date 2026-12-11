#!/usr/bin/env node
// npm run replay:saved -- [--gate] [--rewrite] [--fresh] [--two-reads] [--buyers a,b] [--batches on-x,on-y] [--root <attempts>] [--out <dir>]
// $0 replay of every buyer type on the CURRENT code, from its most complete saved paid TEST run (its buyer and vendor
// evidence; scripts/replay/saved-drafts.mjs). Decide first (11 Dec 2026): saved replies predate the plan stage, so every
// writer call (plan, plan fixes, overview, workflow calls, rewrites, repairs) and the check run on the $0 plan lane
// (scripts/replay/plan-lane.mjs; run under vault:run) with --fresh or --rewrite (the same now); without either, each
// buyer is NEEDS_REWRITE at the plan call. A held plan is retried as the job retries it (three attempts). Every PASS gets
// blueprint.md, blueprint.pdf and handoff.zip in <out>/<buyer>/, every buyer a result.json. --gate: exit 1 unless every
// buyer passes (batch-11.sh runs this before any paid batch and spends nothing on a non-zero exit). --two-reads: the
// check runs twice and only a section both reads flag counts (a one-read nitpick never fails the gate). Exit 2: nothing to replay (Rule 0: zero buyers is never a pass).
// Exit 3: the plan lane stopped by name.
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {replayBuyer,renderPdf,renderHandoffZip,BUYERS,DEFAULT_BATCHES} from './replay/saved-drafts.mjs';
import {planLane} from './replay/plan-lane.mjs';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';
import {pdfPageCount} from './e2e/read-gate.mjs';

const argv=process.argv.slice(2),flag=f=>argv.includes(f),opt=(f,d)=>{const i=argv.indexOf(f);return i>=0&&argv[i+1]?argv[i+1]:d;};
const base=join(homedir(),'Work/wkys-test-blueprints/2026-12-05');
const root=opt('--root',join(base,'attempts')),today=new Date().toISOString().slice(0,10);
const out=opt('--out',join(base,'replays',today)),batches=opt('--batches',DEFAULT_BATCHES.join(',')).split(','),buyers=opt('--buyers',BUYERS.join(',')).split(',');
const fresh=flag('--fresh'),twoReads=flag('--two-reads');
const lane=flag('--rewrite')||fresh?planLane({}):null;
let pass=0,seen=0;
for(const buyer of buyers){
 const r=await replayBuyer({root,batches,buyer,lane,fresh,twoReads});
 if(r.status==='LANE_STOP'){console.log(`${buyer} ${r.message}`);process.exit(3);}
 if(r.status!=='NO_DRAFT')seen++;
 const dir=join(out,buyer);mkdirSync(dir,{recursive:true,mode:0o700});
 let line=`${buyer} ${r.status}`;
 if(r.status==='PASS'){
  writeFileSync(join(dir,'blueprint.md'),r.report,{mode:0o600});
  try{const pdf=await renderPdf(r.report,profileAnswers(profileById(buyer)),r.publication);writeFileSync(join(dir,'blueprint.pdf'),pdf,{mode:0o600});
   const profile=profileById(buyer),zip=await renderHandoffZip(r.report,profileAnswers(profile),r.publication,{preparedFor:profile.company||''});writeFileSync(join(dir,'handoff.zip'),zip,{mode:0o600});
   pass++;line+=` ${pdfPageCount(pdf)} pages ${join(dir,'blueprint.pdf')} + handoff.zip`;}
  catch(e){r.status='RENDER_FAILED';r.message=String(e.message||e).slice(0,300);line=`${buyer} RENDER_FAILED ${r.message}`;}
 }else{if(r.report)writeFileSync(join(dir,'refused-draft.md'),r.report,{mode:0o600});line+=' '+(r.code?r.code+' ':'')+(r.message||JSON.stringify(r.detail||'')).slice(0,240);}
 const {report,publication,...summary}=r;writeFileSync(join(dir,'result.json'),JSON.stringify(summary,null,1)+'\n',{mode:0o600});
 console.log(line+(r.attempts>1?` after ${r.attempts} attempts (held: ${r.held.map(h=>h.code).join(', ')})`:'')+(r.run?` (run ${r.run.slice(0,8)}, evidence ${r.evidence})`:''));
}
console.log(`REPLAY ${pass}/${buyers.length} pass, ${fresh?'fresh':flag('--rewrite')?'rewrite':'check'} mode${twoReads?', two reads':''}, $0; results in ${out}`);
if(!seen){console.log('NAMED STOP REPLAY_NOTHING_SAVED: no saved draft found in '+batches.join(', '));process.exit(2);}
if(flag('--gate')&&pass<buyers.length){console.log('NAMED STOP REPLAY_GATE: a saved draft still fails on this code; fix it before any paid batch');process.exit(1);}
