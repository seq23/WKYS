#!/usr/bin/env node
// npm run sim:11 -- [--root <recordings>] [--out <dir>] [--buyers a,b] [--mark-pass]
// The all-11-buyer recorded-reply simulation, the $0 release gate (her ruling 19 Dec 2026: an all 11 buyer POV simulation
// before any test run that uses her Claude plan or the API). No key, no network, no plan lane: every model call is
// answered with a reply recorded in an earlier run for that buyer and call kind, through free-run-v7's real job path, whose
// fetch handler refuses every route but the two model ones it answers itself.
// Recordings are private and live outside this repository: <root>/<run>/<buyer>/calls/NN-<kind>.txt (default ~/Work/wkys).
// recorded-runs.json names the one run replayed for each buyer (run folder names only). It is a fixed list on purpose:
// never "the newest" and never "try until one passes". Change a pin only for a recording that passes on main.
// A recording is date-bound (its plan weeks are counted from the day it was written), so each buyer is replayed with the
// clock set to the moment of its own recording; without that every buyer is refused a week later.
// Each buyer's report lists what is still open on its set (never a bare pass); a set whose review was not read is
// not_checked, not a pass.
// --mark-pass writes <root>/sim11-pass.json for this commit, only when all 11 pass and no tracked file is changed. Use it
// after every output has been read as each buyer type. Exit 1: a buyer did not pass. Exit 2: nothing recorded.
import {readdirSync,readFileSync,existsSync,writeFileSync,mkdirSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {freeRun} from '../free-run-v7.mjs';
import {BUYERS} from './saved-drafts.mjs';
import {localRender} from './local-render.mjs';
import {VENDOR_PRICES} from '../../server/vendor-prices.mjs';

const REPO=fileURLToPath(new URL('../..',import.meta.url));
const CALL=/^(\d+)-(.+)\.txt$/;

export const PINNED=JSON.parse(readFileSync(new URL('./recorded-runs.json',import.meta.url),'utf8'));

// The pinned recording of this buyer, only when it holds a shared call and a part or finishing call. A missing or partial
// pinned run is no recording: nothing else is picked in its place.
export function findRecording(root,buyer,pins=PINNED){
 const run=pins[buyer];if(!run)return null;
 const calls=join(root,run,buyer,'calls');if(!existsSync(calls))return null;
 const files=readdirSync(calls).filter(f=>CALL.test(f)).sort((a,b)=>parseInt(a,10)-parseInt(b,10));
 if(!files.some(f=>/-shared\.txt$/.test(f))||!files.some(f=>/-(part|finish)\.txt$/.test(f)))return null;
 return {run,calls,files,at:statSync(join(calls,files[0])).mtime};
}

// Runs fn with the process clock set to `when` (time still passes), and puts the real clock back afterwards.
async function atDate(when,fn){
 const Real=globalThis.Date,offset=when.getTime()-Real.now();
 globalThis.Date=class Date extends Real{
  constructor(...a){if(a.length)super(...a);else super(Real.now()+offset);}
  static now(){return Real.now()+offset;}
 };
 try{return await fn();}finally{globalThis.Date=Real;}
}

// A recording cites price rows by number (E1, E2 ...). A row re-read after the recording carries a date the replay's
// clock has not reached, would drop off the list and shift every number. It was on the list then (listed_since), so for
// the replay it is dated as listed. Production runs after the re-read and needs none of this. Returns the undo.
function listAsRecorded(at){
 const moved=VENDOR_PRICES.filter(r=>r.listed_since&&Date.parse(r.checked_at)>at.getTime()).map(r=>[r,r.checked_at]);
 for(const [r] of moved)r.checked_at=r.listed_since;
 return ()=>{for(const [r,checked] of moved)r.checked_at=checked;};
}

// The recorded replies as a writer lane: in order per call kind, the last one again when the code asks more often.
// A workflow part is matched by its workflow IDs, never by order.
export function recordedLane(recording,used={},gaps=new Set()){
 const q={};for(const f of recording.files)(q[CALL.exec(f)[2]]||=[]).push(readFileSync(join(recording.calls,f),'utf8'));
 const idsOf=t=>[...new Set([...String(t).matchAll(/"workflow_id":\s*"(W\d+)"/g)].map(m=>m[1]))].sort().join(',');
 return async(messages,kind)=>{
  used[kind]=(used[kind]||0)+1;
  if(kind==='part'){
   const m=/writes the plan for only ([W\d, ]+) of the/.exec(messages.filter(x=>x.role==='system').map(x=>x.content).join(' '));
   if(m){const want=m[1].split(/,\s*/).sort().join(','),hit=(q.part||[]).find(r=>idsOf(r)===want);if(hit)return hit;gaps.add('part '+want);throw Error('REPLAY_GAP part '+want);}
  }
  const list=q[kind]||(kind==='edit_repair'?q.edit:null)||(kind==='repair_review'?q.review:null);
  if(!list?.length){gaps.add(kind);throw Error('REPLAY_GAP '+kind);}
  return list[Math.min(used[kind],list.length)-1];
 };
}

// A check this run did not make: a reply nothing recorded, a reply the pipeline could not use, or a round that did not
// finish. The pipeline ships a paying buyer's draft past these on purpose; the gate never calls such a set checked.
const UNREAD_WARNINGS=['EDITOR_NOT_APPLIED','DESK_READ_NOT_USED','CLEANUP_CHECK_NOT_RUN'];
// These two are what the editor answered, read in full, not a check that was missed.
const EDITOR_ANSWERED=['EDITOR_CHANGED_NOTHING','EDITOR_LEFT_SECTIONS_UNREPAIRED'];
const unread=result=>[...(result?.warnings||[]).filter(w=>UNREAD_WARNINGS.includes(w)),...(result?.repair_error&&!EDITOR_ANSWERED.includes(result.repair_error)?['REPAIR_NOT_FINISHED '+result.repair_error]:[])];
export function skippedChecks(result,gaps){return [...[...gaps].map(g=>'no recorded reply for '+g),...unread(result)];}

// What a finished buyer still carries: the checker's and code checks' open items, from the run's own review. A run whose
// review was not read has none to show, which is never the same as none (null).
export function openItems(result){
 if(!result?.checked)return null;
 const row=list=>f=>({list,section:f.section??[].concat(f.sections||[]).join(', '),issue:String(f.issue)});
 const skipped=[...(result.warnings||[]).filter(w=>UNREAD_WARNINGS.includes(w)),...(result.repair_error?['repair_error '+result.repair_error]:[])].map(issue=>({list:'not_done',section:'',issue}));
 return [...(result.flagged||[]).map(row('flagged')),...(result.cleanup||[]).map(row('cleanup')),...(result.sections_left_unrepaired||[]).map(row('unrepaired')),...skipped];
}

const git=(repo,...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8'}).trim();

export async function recordedSim({root,out,buyers=BUYERS,markPass=false,render=localRender(),repo=REPO,run=freeRun,log=console.log,pins=PINNED}){
 const report={wkys_sha:git(repo,'rev-parse','HEAD'),at:new Date().toISOString(),buyers:{}};
 mkdirSync(out,{recursive:true,mode:0o700});
 for(const buyer of buyers){
  const recording=findRecording(root,buyer,pins);
  if(!recording){report.buyers[buyer]={state:'NO_RECORDING'};log(buyer+' NO_RECORDING');continue;}
  const used={},gaps=new Set();
  let state,finished;
  const unlist=listAsRecorded(recording.at);
  try{
   const r=await atDate(recording.at,()=>run({buyers:[buyer],lane:recordedLane(recording,used,gaps),render,out,concurrency:1,log:()=>{}}));
   const result=r.results?.[0];finished=result;
   const open=openItems(result);
   state=result?.status||'error: no result';
   if(state==='pass'&&!open)state='not_checked';
   report.buyers[buyer]={state,files:(result?.files||[]).length,findings:result?.findings||[],open,left_out:open?result.edits_left_out||[]:null,why:result?.code?result.code+' '+(result.message||''):''};
  }catch(e){report.buyers[buyer]={state:'error: '+String(e.message||e).slice(0,200)};state=report.buyers[buyer].state;}
  finally{unlist();}
  const skipped=skippedChecks(finished,gaps);
  if(skipped.length&&state==='pass')state=report.buyers[buyer].state='not_checked';
  Object.assign(report.buyers[buyer],{recorded:recording.at.toISOString(),run:recording.run,calls:used,gaps:[...gaps],skipped});
  const {open,left_out}=report.buyers[buyer];
  const said=open?`${open.length} open findings, ${left_out.length} edits left out`:'open findings NOT CHECKED';
  log(`${buyer} ${state}: ${said}${skipped.length?'; '+skipped.join(', ')+', so that was not checked':''} (recorded ${recording.run}, ${recording.at.toISOString().slice(0,10)})`);
 }
 const passed=Object.entries(report.buyers).filter(([,v])=>v.state==='pass').map(([b])=>b);
 report.open_findings=passed.reduce((n,b)=>n+report.buyers[b].open.length,0);
 writeFileSync(join(out,'replay-report.json'),JSON.stringify(report,null,1)+'\n',{mode:0o600});
 log(`SIM11 ${passed.length}/${buyers.length} pass, ${report.open_findings} open findings on the passing sets, $0; results in ${out}`);
 log('A replay of recorded replies proves the code path runs; it does not show a plan is good.');
 if(!buyers.length||Object.values(report.buyers).every(v=>v.state==='NO_RECORDING')){log('NAMED STOP REPLAY_NOTHING_RECORDED: no recorded replies under '+root);return {code:2,report};}
 if(passed.length<buyers.length){log('NAMED STOP REPLAY_GATE: a recorded buyer does not pass on this code; fix it before any paid run');return {code:1,report};}
 if(markPass){
  const missing=BUYERS.filter(b=>!passed.includes(b));
  if(missing.length){log('NAMED STOP SIM11_NOT_ALL_PASS: no pass written, not run: '+missing.join(', '));return {code:1,report};}
  if(git(repo,'status','--porcelain','--untracked-files=no')){log('NAMED STOP SIM11_DIRTY_TREE: tracked files are changed, so this run does not prove the commit; no pass written');return {code:1,report};}
  writeFileSync(join(root,'sim11-pass.json'),JSON.stringify({wkys_sha:report.wkys_sha,passed,gaps:passed.flatMap(b=>report.buyers[b].skipped),open_findings:report.open_findings,report:join(out,'replay-report.json'),at:report.at},null,1)+'\n');
  log('sim11-pass.json written for '+report.wkys_sha.slice(0,7));
 }
 return {code:0,report};
}

export async function cli(argv=process.argv.slice(2)){
 const opt=(f,d)=>{const i=argv.indexOf(f);return i>=0&&argv[i+1]?argv[i+1]:d;};
 const root=resolve(opt('--root',join(homedir(),'Work/wkys')));
 const out=resolve(opt('--out',join(root,'replay-'+new Date().toISOString().slice(0,16).replace(/[:T]/g,''))));
 const executablePath=process.env.WKYS_CHROMIUM;
 const render=executablePath?localRender({launch:async()=>(await import('playwright')).chromium.launch({executablePath})}):localRender();
 const {code}=await recordedSim({root,out,buyers:opt('--buyers',BUYERS.join(',')).split(','),markPass:argv.includes('--mark-pass'),render});
 return code;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exit(await cli());
