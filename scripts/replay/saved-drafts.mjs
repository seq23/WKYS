// $0 replay of saved paid TEST drafts on the CURRENT code (her ask 11 Dec 2026: "why cant we take whatever flagged
// blueprints nad finsihed mostly blueprints and keep working on this cheaply befor we waste money").
// Each paid TEST run saved every Claude reply (claude-<run>-<n>.txt) and, since 11 Dec 2026, its writer input. This
// module picks, per buyer type, the most complete saved run across the given batches (its buyer and its vendor evidence)
// and runs that buyer through the real job path (advancedDraft in server/automation.mjs: the plan stage, the writer,
// admission, repair loop, structure findings, deterministic publication checks). Decide first (11 Dec 2026): every saved
// reply predates the plan stage and describes another ranking, so no saved reply answers a writer call: the plan call,
// the plan's fix calls, the overview, the workflow calls, rewrites and repairs all go to the $0 plan lane (--rewrite or
// --fresh), and without a lane the buyer ends NEEDS_REWRITE, named. A Gemini check is answered "pass" without a lane, so
// only our own code decides; with one, the check runs on the plan lane too. A retryable stop before anything is written
// (PLAN_HELD, PLAN_SHAPE) is retried as the job retries it (three attempts). Nothing reaches a paid API: blueprintJob's
// fetch refuses every route that is not a replayed provider.
import {readdirSync,readFileSync,existsSync,statSync} from 'node:fs';
import {join,basename} from 'node:path';
import {advancedDraft} from '../../server/automation.mjs';
import {checkPart,PART_SECTIONS,FINISH_SECTIONS} from '../../server/blueprint-writer.mjs';
import {unfence,withoutTrailingJunk,buyerFamily} from '../../server/assessment-structure.mjs';
import {discoveryPlan,withPriceList,projectEvidence,limits} from '../../server/assessment-research.mjs';
import {exportResponse} from '../../server/assessment-exports.mjs';
import {evidenceIdFindings} from '../../server/plan-facts.mjs';
import {parseReview,confirmedFindings} from '../../server/assessment-review.mjs';
import {implementationProposal} from '../../server/implementation-proposal.mjs';
import {ownerProposalText,extractCustomerOwner} from '../e2e/owner-proposal.mjs';
import {profileAnswers,profileById} from '../activation/p0-quality-profiles.mjs';
import {jobEnv,blueprintJob} from '../blueprint-job-harness.mjs';

export const BUYERS=Object.freeze(['buyer-solo','buyer-owner','buyer-multi-venture','buyer-functional','buyer-ai-leader','buyer-pe','buyer-champion','buyer-individual','buyer-combined','buyer-division','buyer-technology']);
export const DEFAULT_BATCHES=Object.freeze(['on-83f09d4','on-b4cdbc9','on-ab3ffb2']);
export const PASS_VERDICT='{"version":1,"verdict":"pass","findings":[]}';

export class NeedsRewrite extends Error{constructor(kind,detail){super('NEEDS_REWRITE '+kind);this.code='NEEDS_REWRITE';this.kind=kind;this.detail=detail;}}

const parse=raw=>{const text=unfence(raw);try{return JSON.parse(text);}catch(e){return withoutTrailingJunk(text,e);}};
const keysEqual=(o,keys)=>o&&typeof o==='object'&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const passes=fn=>{try{fn();return true;}catch{return false;}};

// One saved Claude reply: what part of the job it answered, judged by its own shape.
export function classify(raw){
 let doc;try{doc=parse(raw);}catch{return {kind:'unreadable'};}
 if(!doc||typeof doc!=='object'||!doc.sections||typeof doc.sections!=='object')return {kind:'unreadable'};
 const keys=Object.keys(doc.sections);
 if(doc.version===4&&keys.includes('Workflow inventory'))return {kind:'shared',doc,ids:(doc.sections['Workflow inventory']||[]).map(r=>r?.workflow_id)};
 if(doc.version===4&&keysEqual(doc.sections,PART_SECTIONS))return {kind:'part',doc,ids:[...new Set(Object.values(doc.sections).flat().map(r=>r?.workflow_id).filter(Boolean))]};
 if(doc.version===4&&keysEqual(doc.sections,FINISH_SECTIONS))return {kind:'finish',doc};
 if(doc.version===1)return {kind:'repair',doc,sections:keys};
 return {kind:'unreadable'};
}

// Every saved Claude reply of one run folder, in call order (claude-<run>-<n>.txt).
export function savedReplies(dir){
 const files=readdirSync(dir).filter(f=>/^claude-[0-9a-f]+-\d+\.txt$/.test(f)).sort((a,b)=>+a.match(/-(\d+)\.txt$/)[1]-+b.match(/-(\d+)\.txt$/)[1]);
 return files.map((f,i)=>({file:f,order:i,raw:readFileSync(join(dir,f),'utf8')})).map(r=>({...r,...classify(r.raw)}));
}

// The draft one run folder holds: the latest shared part whose ranking runs W1..Wn (else the latest one), the latest part
// reply holding each workflow, the latest finishing part, and the repairs in order. Its completeness picks the run.
export function draftOf(dir,answers){
 const replies=savedReplies(dir);
 const shareds=replies.filter(r=>r.kind==='shared');
 const ranked=r=>r.ids.length>0&&r.ids.every((id,i)=>id==='W'+(i+1));
 const shared=[...shareds].reverse().find(ranked)||shareds.at(-1)||null;
 const ids=shared?.ids||[];
 const partReplies=replies.filter(r=>r.kind==='part');
 const byWorkflow={};
 for(const id of ids){const holders=partReplies.filter(r=>r.ids.includes(id));byWorkflow[id]=[...holders].reverse().find(r=>passes(()=>checkPart(r.raw,r.ids,ids.length)))||holders.at(-1)||null;}
 const finishes=replies.filter(r=>r.kind==='finish');
 const finish=finishes.at(-1)||null;
 const covered=ids.filter(id=>byWorkflow[id]).length;
 const score=(shared?1:0)+(ids.length?covered/ids.length:0)+(finish?1:0);
 return {dir,run:runIdOf(dir),replies,shared,ids,byWorkflow,finish,repairs:replies.filter(r=>r.kind==='repair'),score,complete:score===3};
}
export const runIdOf=dir=>{const f=existsSync(dir)?readdirSync(dir).find(f=>/^claude-[0-9a-f]+-\d+\.txt$/.test(f)):null;return f?f.slice(7).replace(/-\d+\.txt$/,''):null;};

// Run folders for one buyer across the batches (p<i>-<buyer>, any position: batches ordered their buyers differently).
export function runDirs(root,batches,buyer){
 const out=[];
 for(const b of batches){const dir=join(root,b);if(!existsSync(dir))continue;
  for(const d of readdirSync(dir))if(new RegExp('^p\\d+-'+buyer+'$').test(d)&&statSync(join(dir,d)).isDirectory())out.push(join(dir,d));}
 return out;
}
// The most complete saved draft: highest score; a tie goes to the later batch (newer prompts).
export function bestDraft(root,batches,buyer,answers){
 const drafts=runDirs(root,batches,buyer).map(d=>draftOf(d,answers)).filter(d=>d.shared);
 drafts.sort((a,b)=>b.score-a.score||batches.indexOf(basename(join(b.dir,'..')))-batches.indexOf(basename(join(a.dir,'..'))));
 return drafts[0]||null;
}

// The vendor evidence the run's writer saw. A run that saved its writer input (input-<run>.json, saved by the paid
// harness since this change) is exact. An older run is rebuilt the way the job builds it when no scrape added price
// lines: the dated price list for the products the job selects (server/assessment-research.mjs). Which scrapes
// succeeded is not saved, and it sets the E1-E3 order (readCache keeps the scraped products first, in selected order;
// withPriceList fills the rest in pool order), so every order the job could have produced is returned, natural order
// first. Products the run scraped that have no list entry cannot be rebuilt: they are named as gaps, never guessed.
export async function evidenceFor(dir,answers,now=Date.now()){
 const saved=join(dir,`input-${runIdOf(dir)}.json`);
 if(existsSync(saved)){const input=JSON.parse(readFileSync(saved,'utf8'));return {orders:[input.public_vendor_evidence||[]],liveToolNotes:input.live_tool_notes||[],source:'saved',gaps:[]};}
 const plan=discoveryPlan(answers),selected=plan.candidates.slice(0,limits.vendors),orders=[],seen=new Set();let gaps=[];
 for(let mask=(1<<selected.length)-1;mask>=0;mask--){
  const scraped=selected.filter((_,i)=>mask&(1<<i)),rest=selected.filter((_,i)=>!(mask&(1<<i)));
  const rows=await withPriceList([],[...new Set([...scraped,...rest,...plan.pool])],now),key=rows.map(r=>r.product).join('|');
  if(mask===(1<<selected.length)-1)gaps=selected.filter(p=>!rows.some(r=>r.product===p));
  if(!seen.has(key)){seen.add(key);orders.push(projectEvidence(rows));}
 }
 return {orders,liveToolNotes:[],source:'rebuilt',gaps};
}

const sysOf=messages=>messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
const userOf=messages=>messages.filter(m=>m.role==='user').map(m=>m.content).join('\n');

// Answers every model call of one replayed job. lane(messages,purpose) is the $0 plan lane, or null (check mode: the first
// writer call ends the buyer as NEEDS_REWRITE, named). Decide first: every writer call is written new on the lane, so the
// replay tests the CURRENT plan stage and writer prompts, never text written before them. fresh is kept for the CLI
// (--fresh and --rewrite now mean the same).
// twoReads: the check runs twice and only findings both reads file in the same section count (confirmedFindings).
export function responder(draft,{lane=null,log=()=>{},twoReads=false}={}){
 // The first call no lane answered is kept on the responder: the provider layer may wrap or retry a thrown error, so the
 // replay reads the cause from here, never from whatever error reaches the job.
 const answer=async(messages,vendor)=>{
  const sys=sysOf(messages);
  if(vendor==='gemini'){if(!lane){log('check: answered pass (code checks decide)');return PASS_VERDICT;}
   if(!twoReads){log('check: plan lane');return lane(messages,'review');}
   const a=await lane(messages,'review'),b=await lane(messages,'review');
   let ra,rb;try{ra=parseReview(a,{proposal:true});rb=parseReview(b,{proposal:true});}catch{log('check: a read was not a verdict, first read used');return a;}
   const {verdict,dropped}=confirmedFindings(ra,rb);
   log(`check: two reads, ${verdict.findings.length} confirmed, ${dropped.length} unconfirmed dropped`+(dropped.length?': '+dropped.map(f=>f.section).join(', '):''));
   return JSON.stringify(verdict);}
  // The provider layer joins every system line into one, so a rewrite is read from its appended line first.
  const kind=/^DECIDE THE PLAN/.test(sys)?(/PLAN CHECK \(code, free\)/.test(userOf(messages))?'plan_fix':'plan')
   :/failed structure admission/.test(sys)?'writer_rewrite':/departs from the approved plan in code checks/.test(sys)?'prose_rewrite'
   :sys.includes('REPAIR MODE')?'repair':/OVERVIEW CALL:/.test(sys)?'overview':/WORKFLOW CALL: /.test(sys)?'part':null;
  if(!kind)throw new NeedsRewrite('unknown_call','a Claude call the replay does not recognise');
  let detail=kind;
  if(kind==='part')detail='part '+(/for only ((?:W\d+(?:, )?)+) of the/.exec(sys)?.[1]||'?');
  if(kind==='writer_rewrite')detail='writer rewrite: '+(/failed structure admission: ([^.]*)\./.exec(sys)?.[1]||'shape');
  if(kind==='repair'){let req={};try{req=JSON.parse(userOf(messages));}catch{}detail='repair: '+(Array.isArray(req.targets)?req.targets.join(', '):'');}
  log('lane: '+detail);
  if(!lane)throw new NeedsRewrite(kind,kind==='plan'?'saved drafts predate the plan stage: run with --fresh on the plan lane':detail);
  return lane(messages,kind);
 };
 const respond=async(messages,vendor)=>{try{return await answer(messages,vendor);}catch(e){if(e instanceof NeedsRewrite&&!respond.need)respond.need=e;if(e?.code?.startsWith?.('PLAN_LANE_')&&!respond.stop)respond.stop=e;throw e;}};
 respond.need=null;respond.stop=null;
 return respond;
}

// One buyer, end to end on the current code, for one evidence order.
async function replayOnce(draft,answers,evidence,liveToolNotes,lane,base,opts={}){
 const notes=[],original=globalThis.fetch;let respond=null;
 try{
  respond=responder(draft,{lane,log:m=>notes.push(m),...opts});
  const env=await jobEnv();const {call,job}=await blueprintJob(env,respond);
  const out=await advancedDraft(env,{answers},evidence,call,job,[],null,null,liveToolNotes);
  return {...base,notes,status:'PASS',report:out.report,publication:out.publication,review:JSON.parse(out.review)};
 }catch(e){
  if(respond?.stop)return {...base,notes,status:'LANE_STOP',code:respond.stop.code,message:respond.stop.message};
  const need=respond?.need||(e instanceof NeedsRewrite?e:null);
  if(need)return {...base,notes,status:'NEEDS_REWRITE',kind:need.kind,detail:need.detail};
  const findings=e?.findings;
  return {...base,notes,status:'REFUSED',code:e?.code||null,message:String(e?.message||e).slice(0,400),...(typeof e?.report==='string'&&e.report.length?{report:e.report}:{}),...(findings?.length?{findings:findings.map(f=>`${f.section}: ${String(f.issue).slice(0,300)}`)}:{})};
 }finally{globalThis.fetch=original;}
}
// A stop before anything is written that the job retries (server/automation.mjs approvedPlan): the job allows three
// attempts (supabase: j.attempts<3), so the replay does too, and reports each held attempt.
export const REPLANNED=Object.freeze(['PLAN_HELD','PLAN_SHAPE']),ATTEMPTS=3;
async function replayAttempts(draft,answers,evidence,liveToolNotes,lane,base,opts={}){
 const held=[];
 for(let i=1;;i++){const r=await replayOnce(draft,answers,evidence,liveToolNotes,lane,base,opts);
  if(r.status!=='REFUSED'||!REPLANNED.includes(r.code)||i>=ATTEMPTS)return {...r,attempts:i,...(held.length?{held}:{})};
  held.push({attempt:i,code:r.code,findings:r.findings||[]});}
}

export function byEvidenceFit(draft,orders){
 const sections={};for(const doc of [draft.shared?.doc,...Object.values(draft.byWorkflow||{}).map(x=>x.doc),draft.finish?.doc].filter(Boolean))for(const [h,rows] of Object.entries(doc.sections||{}))sections[h]=[...(sections[h]||[]),...(Array.isArray(rows)?rows:[])];
 return orders.map((o,i)=>[o,evidenceIdFindings(sections,o).length,i]).sort((a,b)=>a[1]-b[1]||a[2]-b[2]).map(([o])=>o);
}
// One buyer: {status:'PASS'|'REFUSED'|'NEEDS_REWRITE'|'NO_DRAFT'|'LANE_STOP', ...}. The evidence order is the one whose
// IDs match the products the saved draft cites beside them (byEvidenceFit), so the replay runs on the evidence the job used.
// answers: the buyer's TEST intake (default: the paid batch's own profile, scripts/activation/p0-quality-profiles.mjs).
// fresh is accepted for the CLI; decide first, every writer call is fresh.
export async function replayBuyer({root,batches=DEFAULT_BATCHES,buyer,lane=null,fresh=false,twoReads=false,now=Date.now(),answers=profileAnswers(profileById(buyer))}){
 const draft=bestDraft(root,batches,buyer,answers);
 if(!draft)return {buyer,status:'NO_DRAFT',detail:'no saved shared part in '+batches.join(', ')};
 const found=await evidenceFor(draft.dir,answers,now),{liveToolNotes,source,gaps}=found;
 const [evidence]=byEvidenceFit(draft,found.orders);
 const base={buyer,run:draft.run,dir:draft.dir,complete:draft.complete,score:+draft.score.toFixed(2),evidence:source,evidence_order:evidence.map(e=>e.id+' '+e.product).join(', '),evidence_gaps:gaps,...(lane?{mode:'fresh',two_reads:twoReads}:{})};
 return replayAttempts(draft,answers,evidence,liveToolNotes,lane,base,{twoReads});
}

// The PDF a buyer gets, through the real export path, with the installation offer the owner's Review Center writes from
// the same publication (scripts/e2e/owner-proposal.mjs, as the paid acceptance run does), so the replayed PDF is the
// whole document a buyer opens. The derived proposal is built as the founder's Review Center builds it
// (server/blueprint-founder.mjs: implementationProposal of the draft's export_json).
export function proposalFor(publication,answers){
 return ownerProposalText(implementationProposal({format:'structured',report_sha256:publication.export.report_sha256,sections:publication.export.sections}),{customerOwner:extractCustomerOwner(answers.ownership,''),approvalLimits:[answers.business_authority,answers.approval_boundary],family:buyerFamily(answers)});
}
export async function renderPdf(report,answers,publication,publishedAt=new Date().toISOString()){
 const res=await exportResponse({report,published_at:publishedAt,proposal:publication?proposalFor(publication,answers):''},answers,'pdf');
 if(res.status!==200)throw Error('EXPORT_FAILED '+res.status);
 return Buffer.from(await res.arrayBuffer());
}
// The buyer's AI handoff zip from the same verified publication, through the real export route (no model call).
export async function renderHandoffZip(report,answers,publication,{preparedFor='',publishedAt=new Date().toISOString()}={}){
 if(!publication?.export)throw Error('HANDOFF_FAILED no verified publication snapshot');
 const res=await exportResponse({report,report_sha256:publication.export.report_sha256,published_at:publishedAt,proposal:'',export_json:publication.export},answers,'handoff-zip',{preparedFor});
 if(res.status!==200)throw Error('HANDOFF_FAILED '+res.status);
 return Buffer.from(await res.arrayBuffer());
}
