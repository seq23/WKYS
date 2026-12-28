#!/usr/bin/env node
// Every code-only simulation row for all 11 buyers, in parallel parts, two buyers at a time. No model call, no network,
// $0. Outputs (which hold buyer plans) stay under ~/Work, never in the repo.
//
//   npm run sim:rows                      the buyers' pinned recordings under ~/Work/wkys
//   npm run sim:rows -- --fixtures        made-up plans (CI): proves the rows, not the buyers' saved plans
//   options: --root <recordings> --out <dir> --buyers a,b --parallel 2
//
// Exit 0: every row ran for every buyer and passed, the model rows included. 1: a miss. 2: a buyer or a row could not
// run. 3: the code rows passed and the model rows are NOT RUN. Only 0 is a pass.
import {execFile} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {BUYERS} from './replay/saved-drafts.mjs';
import {findRecording} from './replay/recorded-sim.mjs';
import {loadPlan,NotRun} from './replay/row-plan.mjs';
import {CODE_ROWS,NOT_RUN_ROWS} from './replay/rows.mjs';

const HERE=fileURLToPath(import.meta.url),REPO=resolve(dirname(HERE),'..');

// One buyer: load its plan once, run every row on it.
export async function buyerRows(buyer,{root,fixtures,out,pins,rows=CODE_ROWS}){
 let plan;
 // What a row needs to look past the plan it is given: the buyer's other saved runs.
 const also={load:other=>loadPlan(buyer,{root,fixtures,pins:other}),recording:other=>findRecording(root,buyer,other)};
 try{plan=await loadPlan(buyer,{root,fixtures,out,...(pins?{pins}:{})});}
 catch(e){return {buyer,notRun:(e instanceof NotRun?'':'the plan did not load: ')+String(e.message||e).slice(0,300),rows:{}};}
 const result={buyer,source:plan.source,sim:plan.sim,rows:{}};
 for(const row of rows){
  try{result.rows[row.id]=await row.run(plan,also);}
  catch(e){result.rows[row.id]={notRun:String(e.message||e).slice(0,300)};}
 }
 return result;
}

// The counts per row and per buyer, and the exit code. A row that checked nothing for any buyer proved nothing.
export function report(results,{buyers,fixtures,known,rows=CODE_ROWS,slots=NOT_RUN_ROWS}){
 const lines=[],misses=[],notRun=[];
 lines.push(fixtures?'PLANS: made-up fixtures. The buyers\' saved plans were NOT checked (they are on the owner\'s Mac only).':'PLANS: each buyer\'s pinned recording, replayed.');
 const by=new Map(results.map(r=>[r.buyer,r]));
 for(const buyer of buyers){
  const r=by.get(buyer);
  if(!r){notRun.push(`${buyer}: no result`);continue;}
  if(r.notRun){notRun.push(`${buyer}: ${r.notRun}`);continue;}
  const cells=rows.map(row=>{const x=r.rows[row.id];
   if(!x||x.notRun){notRun.push(`${buyer} ${row.id}: ${x?.notRun||'did not run'}`);return `${row.id} NOT RUN`;}
   for(const m of x.misses)misses.push(`${buyer} ${row.id}: ${m}`);
   // A row that names why this plan has nothing for it is said as that, never counted as passed.
   if(x.items===0&&!x.nothing)misses.push(`${buyer} ${row.id}: checked nothing`);
   return x.items===0&&x.nothing?`${row.id} ${x.nothing} (nothing checked)`:`${row.id} ${x.passed}/${x.items}`;});
  if(r.sim){if(r.sim.state!=='pass')misses.push(`${buyer} recorded simulation: ${r.sim.state} ${r.sim.why}`.trim());cells.unshift(`simulation ${r.sim.state} (${r.sim.open??'?'} open findings)`);}
  lines.push(`BUYER ${buyer}: ${cells.join('; ')}`);
 }
 for(const row of rows){
  const done=results.map(r=>r.rows[row.id]).filter(x=>x&&!x.notRun),items=done.reduce((n,x)=>n+x.items,0),passed=done.reduce((n,x)=>n+x.passed,0),lacking=done.reduce((n,x)=>n+x.lacking.length,0);
  if(!items&&done.length)misses.push(`${row.id}: the row checked nothing at all`);
  lines.push(`ROW ${row.title}: ${passed}/${items} passed, ${done.length}/${buyers.length} buyers ran${lacking?`, ${lacking} facts not on a buyer's plan`:''}`);
  for(const r of results){const x=r.rows[row.id];if(x?.lacking?.length)lines.push(`  lacks ${r.buyer}: ${x.lacking.join('; ')}`);}
  for(const r of results)for(const n of r.rows[row.id]?.notes||[])lines.push(`  note ${r.buyer}: ${n}`);
 }
 if(!known?.ran)notRun.push('known faults: '+(known?.why||'not run'));else if(!known.passed)misses.push('known faults: '+known.why);
 lines.push(`ROW Known faults as fixed tests: ${known?.ran?(known.passed?'passed ('+known.why+')':'FAILED'):'NOT RUN'}`);
 for(const s of slots)lines.push(`ROW ${s.title}: NOT RUN (${s.why})`);
 for(const m of misses)lines.push('MISS '+m);
 for(const n of notRun)lines.push('COULD NOT RUN '+n);
 const code=misses.length?1:notRun.length?2:slots.length?3:0;
 lines.push(code===0?'SIM_ROWS PASS':code===1?`SIM_ROWS MISS: ${misses.length} misses, ${notRun.length} could not run`:code===2?`SIM_ROWS COULD_NOT_RUN: ${notRun.length}`:`SIM_ROWS CODE_ROWS_PASSED_MODEL_ROWS_NOT_RUN: not a pass`);
 return {code,lines,misses,notRun};
}

const sh=(args,opts={})=>new Promise(done=>execFile(process.execPath,args,{cwd:REPO,maxBuffer:64*1024*1024,...opts},(error,stdout,stderr)=>done({error,stdout,stderr})));

export async function knownFaults(){
 const r=await sh([join(REPO,'scripts/known-faults-test.mjs')]);
 const last=(r.stdout||'').trim().split('\n').at(-1)||'';
 if(r.error)return {ran:typeof r.error.code==='number',passed:false,why:((r.stderr||'').split('\n').find(l=>/Error/.test(l))||r.error.message).slice(0,200)};
 return {ran:!!last,passed:!!last,why:last.slice(0,160)||'it printed nothing'};
}

async function child(buyer,{root,fixtures,out}){
 const file=join(out,buyer+'.rows.json');rmSync(file,{force:true});
 const r=await sh([HERE,'--child',buyer,'--root',root,'--out',out,...(fixtures?['--fixtures']:[])]);
 if(!existsSync(file))return {buyer,notRun:'its part stopped: '+String((r.stderr||r.error?.message||'no result')).trim().split('\n').slice(-3).join(' ').slice(0,300),rows:{}};
 return JSON.parse(readFileSync(file,'utf8'));
}

export async function cli(argv=process.argv.slice(2),log=console.log){
 const opt=(f,d)=>{const i=argv.indexOf(f);return i>=0&&argv[i+1]?argv[i+1]:d;};
 const fixtures=argv.includes('--fixtures'),root=resolve(opt('--root',join(homedir(),'Work/wkys')));
 const out=resolve(opt('--out',join(homedir(),'Work/wkys/sim-rows-'+new Date().toISOString().slice(0,16).replace(/[:T]/g,''))));
 // Buyer plans never land inside the public repo.
 if(out===REPO||out.startsWith(REPO+'/'))throw Error('SIM_ROWS_OUT_IN_REPO: choose --out outside the repo');
 mkdirSync(out,{recursive:true,mode:0o700});
 const one=opt('--child',null);
 if(one){writeFileSync(join(out,one+'.rows.json'),JSON.stringify(await buyerRows(one,{root,fixtures,out})),{mode:0o600});return 0;}
 const buyers=opt('--buyers',BUYERS.join(',')).split(','),parallel=Math.max(1,Number(opt('--parallel','2'))||2);
 const unknown=buyers.filter(b=>!BUYERS.includes(b));
 if(unknown.length){log('SIM_ROWS COULD_NOT_RUN: no such buyer: '+unknown.join(', '));return 2;}
 const results=[],queue=[...buyers],faults=knownFaults();
 await Promise.all(Array.from({length:parallel},async()=>{for(let b;(b=queue.shift());){results.push(await child(b,{root,fixtures,out}));log(`done ${b} (${results.length}/${buyers.length})`);}}));
 results.sort((a,b)=>buyers.indexOf(a.buyer)-buyers.indexOf(b.buyer));
 const r=report(results,{buyers,fixtures,known:await faults});
 // A run over some buyers only is said to be one.
 const missing=BUYERS.filter(b=>!buyers.includes(b));
 if(missing.length){r.lines.push('NOT ASKED FOR: '+missing.join(', '));if(!r.code||r.code===3){r.code=2;r.lines.push('SIM_ROWS COULD_NOT_RUN: not all 11 buyers');}}
 writeFileSync(join(out,'sim-rows-report.txt'),r.lines.join('\n')+'\n',{mode:0o600});
 for(const l of r.lines)log(l);
 log('report: '+join(out,'sim-rows-report.txt'));
 return r.code;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exit(await cli());
