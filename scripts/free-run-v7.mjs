#!/usr/bin/env node
// $0 free run of the CURRENT v7 engine for every buyer type, from the TEST intake each buyer type submits
// (scripts/fixtures/intake-v2/<buyer>-v2.json, saved through the real intake save, server/intake-v2-save.mjs):
//   trade step (the normaliser call for each trade block the intake opens, merged by the job's own trade pre-step,
//   server/automation.mjs tradePreStep) -> the writer (shared part, workflow parts, growth, sponsor, finishing,
//   rewrites, repairs) -> admission, the model check, structure and frame findings (advancedDraft, the job path)
//   -> publicationExport -> every file deliveryFiles gives that buyer, through the real download route
//   (exportResponse), the two volumes printed by the local stand-in of the render Worker (scripts/replay/local-render.mjs).
// Every model call goes to the $0 plan lane (scripts/replay/plan-lane.mjs: claude -p on her plan, no key in the child);
// the paid harness's fetch refuses every other route, so nothing reaches a paid API, a free route or a training route.
// Not run, and said in each result.json: the trade research lane (billed search; no recorded fixture yet) and the live
// vendor search (the dated price list stands in, server/assessment-research.mjs withPriceList).
// Run from boss-os: npm run -s vault:run -- node ~/GitHub/.wt-wkys-engine-p6e/scripts/free-run-v7.mjs [--buyers a,b] [--concurrency 3] [--two-reads] [--out <dir>]
// Writes <out>/<buyer>/ (mode 600 files): the kit files, draft.md and result.json; one summary line per buyer.
// Exit 2: no buyer produced (Rule 0: zero is never a pass). Exit 3: the plan lane stopped by name.
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {AsyncLocalStorage} from 'node:async_hooks';
import {advancedDraft,tradePreStep} from '../server/automation.mjs';
import {buildV2Answers} from '../server/intake-v2-save.mjs';
import {tradeBlocks} from '../server/trade-step.mjs';
import {tradeInputs,NORMALISER_SYSTEM,parseObject} from '../server/trade-route.mjs';
import {validateNormaliser} from '../server/trade-step.mjs';
import {discoveryPlan,withPriceList,projectEvidence,limits} from '../server/assessment-research.mjs';
import {pool} from '../server/blueprint-writer.mjs';
import {responder,renderDelivery,BUYERS} from './replay/saved-drafts.mjs';
import {planLane} from './replay/plan-lane.mjs';
import {localRender} from './replay/local-render.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {buildDigest} from '../server/blueprint-founder-digest.mjs';

// Digest kinds that come from the founder digest's own code checks (figures, legal lines, cross-section checks, fit
// checks), as opposed to the writer's and checker's content flags. Any of these on a simulated draft is a sim failure.
export const CHECKER_KINDS=Object.freeze(['figure_unsourced','figure_mismatch','legal_set_missing','check','money_rows_zero','fit_check_missing']);
export const RESEARCH_NOT_RUN='free run: trade research not run (billed search lane; no recorded fixture)';
const CLIENT='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

// The buyer type's TEST intake, saved exactly as the intake route saves a submitted v2 intake.
export function intakeAnswers(buyer){
 const f=JSON.parse(readFileSync(new URL(`./fixtures/intake-v2/${buyer}-v2.json`,import.meta.url),'utf8'));
 return buildV2Answers({answers:{intake_version:f.intake_version,v2:f.v2},submit:true,ai_consent:true},{now:()=>new Date('2026-12-13T00:00:00Z')});
}
// The vendor evidence the job builds when no live scrape added price lines: the dated price list for its selected products.
export async function priceListEvidence(answers,now=Date.now()){
 const plan=discoveryPlan(answers),selected=plan.candidates.slice(0,limits.vendors);
 return projectEvidence(await withPriceList([],[...new Set([...selected,...plan.pool])],now));
}
// The trade step: one normaliser call per trade block the intake opens (the coach route's call, on the plan lane), kept as
// the ready trade sets the job's pre-step reads; the pre-step merges them and records the research it could not run.
export async function tradeStep(lane,answers){
 const v=answers.v2||{},sets=[];
 for(const block of tradeBlocks(v)){
  const raw=await lane([{role:'system',content:NORMALISER_SYSTEM()},{role:'user',content:JSON.stringify(tradeInputs(v,block))}],'trade_normaliser');
  const obj=parseObject(raw);sets.push({block:block.key,attempt:1,state:obj?'ready':'failed',normaliser:obj?validateNormaliser(obj):null});
 }
 const saved=new Map(),steps={get:k=>saved.get(k),put:async(k,_s,d)=>{saved.set(k,d);return true;}};
 const call=async path=>{if(path.startsWith('/rest/v1/spry_trade_sets?'))return sets.filter(s=>s.state==='ready');throw Error('free run: unexpected store call '+path);};
 const out=await tradePreStep({},call,{client_id:CLIENT,answers,ai_consent_at:'2026-12-13T00:00:00Z'},{id:'free-run'},steps,'intake',
  async()=>({rows:[],refused:[],ran:false,reason:RESEARCH_NOT_RUN}));
 return {...out,blocks:sets.map(s=>({block:s.block,state:s.state}))};
}

// One global fetch that hands each request to the buyer whose job made it (the paid harness replaces globalThis.fetch per
// job; buyers run side by side, so each job's handler is kept in async context, never shared).
const jobs=new AsyncLocalStorage();
let installed=false;
const install=()=>{if(installed)return;installed=true;const refuse=async u=>{throw Error('free run: call outside a job refused: '+new URL(u).origin);};
 globalThis.fetch=(u,o)=>(jobs.getStore()||refuse)(u,o);};

// Each lane reply is kept beside the buyer's result (mode 600, the TEST folder only, never the repo), so a refused order
// can be read call by call: a refusal names the rule, the saved reply shows what the model wrote.
const countingLane=(lane,calls,keep=null)=>async(messages,purpose)=>{calls[purpose]=(calls[purpose]||0)+1;const n=Object.values(calls).reduce((a,b)=>a+b,0);
 const raw=await lane(messages,purpose);if(keep)keep(`calls/${String(n).padStart(2,'0')}-${purpose}.txt`,typeof raw==='string'?raw:JSON.stringify(raw));return raw;};

const reviewOf=text=>{try{return JSON.parse(text)||{};}catch{return {};}};

// One buyer, end to end. Returns {buyer,status:'pass'|'held'|'held_incomplete'|'refused'|'lane_stop',...}; files go to dir when given.
export async function freeRunBuyer({buyer,lane,render,dir=null,answers=null,twoReads=false,now=Date.now(),write=writeFileSync}){
 const result={buyer,status:null,calls:{},files:[],findings:[],research:RESEARCH_NOT_RUN,evidence:'dated price list (no live search)'};
 const save=(name,body)=>{if(dir){if(name.includes('/'))mkdirSync(join(dir,name.split('/')[0]),{recursive:true,mode:0o700});write(join(dir,name),body,{mode:0o600});}};
 const calls=result.calls,counted=countingLane(lane,calls,dir?save:null);
 let respond=null;
 try{
  answers??=intakeAnswers(buyer);
  const trade=await tradeStep(counted,answers);result.trade_blocks=trade.blocks;
  const a={client_id:CLIENT,answers:trade.answers,trade_research:trade.research};
  const evidence=await priceListEvidence(a.answers,now);result.evidence_products=evidence.map(e=>e.id+' '+e.product);
  respond=responder({byWorkflow:{},repairs:[],shared:null},{lane:counted,fresh:true,twoReads,log:()=>{}});
  install();
  const env=await jobEnv(),saved=globalThis.fetch;let handler;
  const {call,job}=await blueprintJob(env,respond);handler=globalThis.fetch;globalThis.fetch=saved;
  let out,held=null;
  try{out=await jobs.run(handler,()=>advancedDraft(env,a,evidence,call,job,[],null,null,[]));}
  catch(e){if(e?.code==='REVIEW_UNRESOLVED'&&e.report){held=e;out={report:e.report,publication:e.publication};}else throw e;}
  // A draft held before it could be published (a writer part out of tries) is saved as held_incomplete: nothing to render.
  result.status=held?(out.publication?'held':'held_incomplete'):'pass';
  if(held)result.findings=(held.findings||[]).map(f=>`${f.section}: ${String(f.issue)}`);
  // What the editor could not land, and what the checker still lists on a passing draft: ours to read, never the buyer's.
  const review=reviewOf(held?held.review:out.review);
  result.checked=typeof review.verdict==='string';
  for(const k of ['edits_left_out','sections_left_unrepaired','flagged','cleanup','warnings'])if(review[k]?.length)result[k]=review[k];
  if(review.repair_error)result.repair_error=review.repair_error;
  save('draft.md',out.report);
  if(!out.publication)return result;
  save('export.json',JSON.stringify(out.publication.export));
  // The founder's review digest on this draft, exactly as /founder builds it (owner run 20 Dec 2026: 36 of 37 flags were the
  // checker's own misses). A checker flag here fails the simulation, so a new kind of false alarm is caught before her.
  const digest=buildDigest({client_id:CLIENT,revision:1,report:out.report,export_json:out.publication.export,intake:a.answers},{now:new Date(now)});
  result.digest={blocking:digest.blocking.length,checker:digest.blocking.filter(b=>CHECKER_KINDS.includes(b.kind)).map(b=>`${b.kind} | ${b.where} | ${b.text}`.slice(0,300)),other:digest.blocking.filter(b=>!CHECKER_KINDS.includes(b.kind)).map(b=>`${b.kind} | ${b.text}`.slice(0,200))};
  if(result.digest.checker.length&&result.status==='pass')result.status='digest_flags';
  for(const f of await renderDelivery(out.report,a.answers,out.publication,{render,preparedFor:a.answers?.v2?.c2||'',publishedAt:new Date(now).toISOString()})){
   save(f.name,f.body);result.files.push({format:f.format,name:f.name,bytes:f.body.length});
  }
 }catch(e){
  if(respond?.stop||e?.code?.startsWith?.('PLAN_LANE_')){const s=respond?.stop||e;result.status='lane_stop';result.code=s.code;result.message=s.message;}
  else{result.status=result.status==='pass'||result.status==='held'?'render_failed':'refused';result.code=e?.code||e?.status||null;result.message=String(e?.message||e).slice(0,400);
   if(e?.findings?.length)result.findings=e.findings.map(f=>`${f.section}: ${String(f.issue)}`);}
 }
 return result;
}
export const summaryLine=r=>{const n=Object.values(r.calls).reduce((s,x)=>s+x,0);
 return `${r.buyer} ${r.status.toUpperCase()} ${n} lane calls`+(r.files.length?` | ${r.files.length} files`:'')+(r.findings.length?` | ${r.findings.length} findings: ${r.findings.slice(0,3).map(f=>f.split(':')[0]).join(', ')}`:'')+(r.code?` | ${r.code} ${String(r.message||'').slice(0,160)}`:'');};

// The whole run: {code, results}. code 0 = at least one buyer produced and no lane stop; 2 = nothing produced; 3 = a lane stop.
export async function freeRun({buyers=BUYERS,lane,render,out,concurrency=3,twoReads=false,log=console.log,mkdir=mkdirSync,write=writeFileSync}){
 const results=[];let stopped=null;
 await pool(buyers,concurrency,async buyer=>{
  if(stopped){results.push({buyer,status:'not_run',calls:{},files:[],findings:[],code:'LANE_STOPPED_EARLIER'});return;}
  const dir=out?join(out,buyer):null;if(dir)mkdir(dir,{recursive:true,mode:0o700});
  const r=await freeRunBuyer({buyer,lane,render,dir,twoReads,write});results.push(r);
  if(dir)write(join(dir,'result.json'),JSON.stringify(r,null,1)+'\n',{mode:0o600});
  if(r.status==='lane_stop')stopped=r;
  log(summaryLine(r)+(dir&&r.files.length?' '+dir:''));
 });
 const made=results.filter(r=>r.status==='pass'||r.status==='held').length,passed=results.filter(r=>r.status==='pass').length;
 log(`FREE RUN v7 ${passed} pass, ${made-passed} held, ${results.length-made} other, of ${buyers.length}; $0 plan lane`+(out?`; results in ${out}`:''));
 if(stopped){log(`NAMED STOP ${stopped.code}: the plan lane stopped (${stopped.buyer}); no paid route was tried`);return {code:3,results};}
 if(!made){log('NAMED STOP FREE_RUN_NOTHING: no buyer produced a Blueprint');return {code:2,results};}
 return {code:0,results};
}

if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
 const argv=process.argv.slice(2),opt=(f,d)=>{const i=argv.indexOf(f);return i>=0&&argv[i+1]!==undefined?argv[i+1]:d;};
 const today=new Date().toISOString().slice(0,10),out=opt('--out',join(homedir(),'Work/wkys-test-blueprints',today+'-v7-free'));
 const buyers=opt('--buyers',BUYERS.join(',')).split(',').filter(Boolean);
 const {code}=await freeRun({buyers,lane:planLane({}),render:localRender(),out,concurrency:+opt('--concurrency',3)||3,twoReads:argv.includes('--two-reads')});
 process.exit(code);
}
