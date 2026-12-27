// $0 replay of saved paid TEST drafts on the CURRENT code (her ask 11 Dec 2026: "why cant we take whatever flagged
// blueprints nad finsihed mostly blueprints and keep working on this cheaply befor we waste money").
// Each paid TEST run saved every Claude reply (claude-<run>-<n>.txt: the shared part, the workflow parts, the finishing
// part, and any rewrites and repairs). This module picks, per buyer type, the most complete saved draft across the given
// batches and runs it through the real job path (advancedDraft in server/automation.mjs: writeBlueprint's merge,
// admission, repair loop, structure findings, deterministic publication checks), with every model call answered from the
// saved replies. A call no saved reply can answer (a repair or rewrite the current code asks for) is either sent to the
// $0 plan lane (rewrite mode) or ends that buyer as NEEDS_REWRITE, named. A Gemini check is answered "pass" in check
// mode, so only our own code decides; in rewrite mode the check runs on the plan lane too. Nothing reaches a paid API:
// blueprintJob's fetch refuses every route that is not a replayed provider.
import {readdirSync,readFileSync,existsSync,statSync} from 'node:fs';
import {join,basename} from 'node:path';
import {advancedDraft} from '../../server/automation.mjs';
import {checkShared,checkPart,checkFinish,PART_SECTIONS,FINISH_SECTIONS,GROWTH_SECTIONS,SPONSOR_SECTIONS} from '../../server/blueprint-writer.mjs';
import {unfence,withoutTrailingJunk} from '../../server/assessment-structure.mjs';
import {discoveryPlan,withPriceList,projectEvidence,limits} from '../../server/assessment-research.mjs';
import {exportResponse,deliveryFiles} from '../../server/assessment-exports.mjs';
import {evidenceIdFindings} from '../../server/plan-facts.mjs';
import {parseReview,confirmedFindings,moneyAnswers} from '../../server/assessment-review.mjs';
import {profileAnswers,profileById} from '../activation/p0-quality-profiles.mjs';
import {jobEnv,blueprintJob} from '../blueprint-job-harness.mjs';

// Extra test buyers with a v2 fixture but no recorded replies yet (paid runs only, by --buyers): a film studio division
// head, the "other" industry inside a company (20 Dec 2026).
export const EXTRA_BUYERS=Object.freeze(['buyer-division-film','buyer-solo-coach']);
export const BUYERS=Object.freeze(['buyer-solo','buyer-owner','buyer-multi-venture','buyer-functional','buyer-ai-leader','buyer-pe','buyer-champion','buyer-individual','buyer-combined','buyer-division','buyer-technology']);
export const DEFAULT_BATCHES=Object.freeze(['on-83f09d4','on-b4cdbc9','on-ab3ffb2']);
export const PASS_VERDICT='{"version":1,"verdict":"pass","findings":[]}';
// What the check was asked about the buyer's limit amounts (server/assessment-review.mjs money_uses), read from the call.
const usesAsked=messages=>{for(const m of messages)if(m.role==='user')try{const u=JSON.parse(m.content).money_uses;if(Array.isArray(u))return u;}catch{}return [];};
// A stand-in check that passes everything: code alone decides, so it judges no money use either.
export const passFor=messages=>{const uses=usesAsked(messages);return uses.length?JSON.stringify({version:1,verdict:'pass',findings:[],money_uses:uses.map(u=>({id:u.id,use:'limit'}))}):PASS_VERDICT;};

export class NeedsRewrite extends Error{constructor(kind,detail){super('NEEDS_REWRITE '+kind);this.code='NEEDS_REWRITE';this.kind=kind;this.detail=detail;}}

const parse=raw=>{const text=unfence(raw);try{return JSON.parse(text);}catch(e){return withoutTrailingJunk(text,e);}};
const keysEqual=(o,keys)=>o&&typeof o==='object'&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const passes=fn=>{try{fn();return true;}catch{return false;}};

// One saved Claude reply: what part of the job it answered, judged by its own shape.
export function classify(raw){
 let doc;try{doc=parse(raw);}catch{return {kind:'unreadable'};}
 if(!doc||typeof doc!=='object'||!doc.sections||typeof doc.sections!=='object')return {kind:'unreadable'};
 const keys=Object.keys(doc.sections);
 if(doc.version>=4&&keys.includes('Workflow inventory'))return {kind:'shared',doc,ids:(doc.sections['Workflow inventory']||[]).map(r=>r?.workflow_id)};
 if(doc.version>=4&&keysEqual(doc.sections,PART_SECTIONS))return {kind:'part',doc,ids:[...new Set(Object.values(doc.sections).flat().map(r=>r?.workflow_id).filter(Boolean))]};
 if(doc.version>=4&&keysEqual(doc.sections,FINISH_SECTIONS))return {kind:'finish',doc};
 if(doc.version>=5&&keysEqual(doc.sections,GROWTH_SECTIONS))return {kind:'growth',doc};
 if(doc.version>=5&&keysEqual(doc.sections,SPONSOR_SECTIONS))return {kind:'sponsor',doc};
 if(doc.version===1)return {kind:'repair',doc,sections:keys};
 return {kind:'unreadable'};
}

// Every saved Claude reply of one run folder, in call order (claude-<run>-<n>.txt).
export function savedReplies(dir){
 const files=readdirSync(dir).filter(f=>/^claude-[0-9a-f]+-\d+\.txt$/.test(f)).sort((a,b)=>+a.match(/-(\d+)\.txt$/)[1]-+b.match(/-(\d+)\.txt$/)[1]);
 return files.map((f,i)=>({file:f,order:i,raw:readFileSync(join(dir,f),'utf8')})).map(r=>({...r,...classify(r.raw)}));
}

// The draft one run folder holds: the latest shared part that passes the current shape check (else the latest one), the
// latest part reply holding each workflow, the latest finishing part, and the repairs in order.
export function draftOf(dir,answers){
 const replies=savedReplies(dir);
 const shareds=replies.filter(r=>r.kind==='shared');
 const shared=[...shareds].reverse().find(r=>passes(()=>checkShared(r.raw)))||shareds.at(-1)||null;
 const ids=shared?.ids||[];
 const partReplies=replies.filter(r=>r.kind==='part');
 const byWorkflow={};
 for(const id of ids){const holders=partReplies.filter(r=>r.ids.includes(id));byWorkflow[id]=[...holders].reverse().find(r=>passes(()=>checkPart(r.raw,r.ids,ids.length)))||holders.at(-1)||null;}
 const finishes=replies.filter(r=>r.kind==='finish');
 const finish=[...finishes].reverse().find(r=>passes(()=>checkFinish(r.raw,ids,answers)))||finishes.at(-1)||null;
 // Growth and sponsor parts (since version 5): the latest one saved; admission decides when it is replayed.
 const growth=replies.filter(r=>r.kind==='growth').at(-1)||null,sponsor=replies.filter(r=>r.kind==='sponsor').at(-1)||null;
 const covered=ids.filter(id=>byWorkflow[id]).length;
 const score=(shared?1:0)+(ids.length?covered/ids.length:0)+(finish?1:0);
 return {dir,run:runIdOf(dir),replies,shared,ids,byWorkflow,finish,growth,sponsor,repairs:replies.filter(r=>r.kind==='repair'),score,complete:score===3};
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

// Answers every model call of one replayed job from the saved draft. lane(messages,purpose) is the $0 plan lane (rewrite
// mode) or null (check mode: a call no saved reply answers ends the buyer as NEEDS_REWRITE).
// fresh: the shared call, the workflow parts and the finishing call are written new on the lane (the saved draft gives
// only the run and its evidence), so the replay tests the CURRENT writer prompts, never text written before them.
// twoReads: the check runs twice and only findings both reads file in the same section count (confirmedFindings).
export function responder(draft,{lane=null,log=()=>{},fresh=false,twoReads=false}={}){
 const usedRepairs=new Set();
 // Each part keeps the version its saved reply carried: a saved version 4 draft has no Workflow card and fails the
 // current (version 5) writer, so it is rewritten, never passed.
 const partFor=ids=>JSON.stringify({version:draft.byWorkflow[ids[0]]?.doc?.version??4,sections:Object.fromEntries(PART_SECTIONS.map(h=>[h,ids.flatMap(id=>{const r=draft.byWorkflow[id];return r?(r.doc.sections[h]||[]).filter(x=>x?.workflow_id===id):[];})]))});
 // The first call no saved reply answered is kept on the responder: the provider layer may wrap or retry a thrown error,
 // so the replay reads the cause from here, never from whatever error reaches the job.
 const answer=async(messages,vendor)=>{
  const sys=sysOf(messages);
  if(vendor==='gemini'){if(!lane){log('check: answered pass (code checks decide)');return passFor(messages);}
   if(!twoReads){log('check: plan lane');return lane(messages,'review');}
   const a=await lane(messages,'review'),b=await lane(messages,'review');
   // A use of a limit amount counts as the limit only when both reads say so (the server's own check asks once, and
   // turns anything but "limit" into a finding).
   const uses=usesAsked(messages),split=raw=>{const t=unfence(raw),v=JSON.parse(t.slice(t.indexOf('{'),t.lastIndexOf('}')+1)),m=moneyAnswers(v,uses);delete v.money_uses;return [parseReview(JSON.stringify(v),{proposal:true}),m];};
   let ra,rb,ma,mb;try{[ra,ma]=split(a);[rb,mb]=split(b);}catch{log('check: a read was not a verdict, first read used');return a;}
   const {verdict,dropped}=confirmedFindings(ra,rb);
   log(`check: two reads, ${verdict.findings.length} confirmed, ${dropped.length} unconfirmed dropped`+(dropped.length?': '+dropped.map(f=>f.section).join(', '):''));
   return JSON.stringify({...verdict,...(uses.length?{money_uses:uses.map(u=>({id:u.id,use:ma.get(u.id)==='limit'&&mb.get(u.id)==='limit'?'limit':[ma.get(u.id),mb.get(u.id)].find(x=>x&&x!=='limit')||'unsure'}))}:{})});}
  if(fresh&&lane){
   if(sys.includes('SPLIT WRITING, SHARED PART')){log('fresh: shared');return lane(messages,'shared');}
   if(sys.includes('SPLIT WRITING, FINISHING PART')){log('fresh: finish');return lane(messages,'finish');}
   if(sys.includes('SPLIT WRITING, GROWTH PART')){log('fresh: growth');return lane(messages,'growth');}
   if(sys.includes('SPLIT WRITING, SPONSOR PART')){log('fresh: sponsor');return lane(messages,'sponsor');}
   if(/WORKFLOW PART: /.test(sys)){log('fresh: part');return lane(messages,'part');}
  }
  // The writer's single-call rewrite appends a system line; the provider layer joins every system line into one.
  const rewrite=/failed structure admission/.test(sys);
  if(rewrite){const rule=/failed structure admission: ([^.]*)\./.exec(sys)?.[1]||'shape';log('writer rewrite asked: '+rule);
   if(lane)return lane(messages,'writer_rewrite');throw new NeedsRewrite('writer_rewrite',rule);}
  if(sys.includes('SPLIT WRITING, SHARED PART')){if(!draft.shared)throw new NeedsRewrite('shared','no saved shared part');return draft.shared.raw;}
  // Saved drafts predate the growth and sponsor calls (v7 PD21 steps 3 and 4): a lane writes them, or the replay says so.
  for(const [kind,tag] of [['growth','GROWTH PART'],['sponsor','SPONSOR PART']])if(sys.includes('SPLIT WRITING, '+tag)){if(draft[kind])return draft[kind].raw;if(lane)return lane(messages,kind);throw new NeedsRewrite(kind,'no saved '+kind+' part (written since version 5)');}
  if(sys.includes('SPLIT WRITING, FINISHING PART')){if(!draft.finish){if(lane)return lane(messages,'finish');throw new NeedsRewrite('finish','no saved finishing part');}return draft.finish.raw;}
  const part=/WORKFLOW PART: [\s\S]*?for only ((?:W\d+(?:, )?)+) of the/.exec(sys);
  if(part){const ids=part[1].split(', ');const missing=ids.filter(id=>!draft.byWorkflow[id]);
   if(missing.length){if(lane)return lane(messages,'part');throw new NeedsRewrite('part','no saved plan for '+missing.join(', '));}return partFor(ids);}
  // The managing editor (server/blueprint-editor.mjs), first read or repair: never answered from a saved file, its edits
  // belong to one exact draft. Check mode returns no edits, so the code checks judge the saved draft itself.
  if(sys.startsWith('You are one of three desk readers')){log('desk read');return lane?lane(messages,'desk'):'{"version":1,"faults":[]}';}
  if(sys.startsWith('You are the managing editor')){const kind=/"checker_findings"/.test(userOf(messages))?'edit_repair':'edit';log('editor: '+kind);if(lane)return lane(messages,kind);if(kind==='edit')return '{"version":1,"edits":[]}';throw new NeedsRewrite('repair','the checker found problems');}
  if(sys.includes('REPAIR MODE')){let req={};try{req=JSON.parse(userOf(messages));}catch{}
   const targets=Array.isArray(req.targets)?req.targets:[],findings=(req.findings||[]).map(f=>`${f.section}: ${String(f.issue).slice(0,300)}`);
   // Fresh mode never answers a repair from a saved file: those repaired the old draft's text, not this one.
   const saved=fresh?null:draft.repairs.find(r=>!usedRepairs.has(r.file)&&targets.length&&targets.every(t=>r.sections.includes(t)));
   if(saved){usedRepairs.add(saved.file);log('repair answered from saved '+saved.file+' for '+targets.join(', '));return JSON.stringify({version:1,sections:Object.fromEntries(targets.map(t=>[t,saved.doc.sections[t]]))});}
   log('repair asked: '+targets.join(', '));
   if(lane)return lane(messages,'repair');throw new NeedsRewrite('repair',{targets,findings});}
  throw new NeedsRewrite('unknown_call','a Claude call the replay does not recognise');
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
const costMismatch=r=>r.status!=='PASS'&&/cost evidence or vendor mismatch/i.test(JSON.stringify([r.message,r.detail]));

export function byEvidenceFit(draft,orders){
 const sections={};for(const doc of [draft.shared?.doc,...Object.values(draft.byWorkflow||{}).map(x=>x?.doc),draft.finish?.doc].filter(Boolean))for(const [h,rows] of Object.entries(doc.sections||{}))sections[h]=[...(sections[h]||[]),...(Array.isArray(rows)?rows:[])];
 return orders.map((o,i)=>[o,evidenceIdFindings(sections,o).length,i]).sort((a,b)=>a[1]-b[1]||a[2]-b[2]).map(([o])=>o);
}
// One buyer: {status:'PASS'|'REFUSED'|'NEEDS_REWRITE'|'NO_DRAFT', ...}. The evidence order is chosen in check mode ($0,
// no lane): the first order the draft passes on, else the first with no cost-evidence mismatch, else the natural one.
// Only that order then runs with the lane, so a rewrite is never spent on an evidence order the job did not use.
// answers: the buyer's TEST intake (default: the paid batch's own profile, scripts/activation/p0-quality-profiles.mjs).
export async function replayBuyer({root,batches=DEFAULT_BATCHES,buyer,lane=null,fresh=false,twoReads=false,now=Date.now(),answers=profileAnswers(profileById(buyer))}){
 const draft=bestDraft(root,batches,buyer,answers);
 if(!draft)return {buyer,status:'NO_DRAFT',detail:'no saved shared part in '+batches.join(', ')};
 const found=await evidenceFor(draft.dir,answers,now),{liveToolNotes,source,gaps}=found;
 // The saved draft was written against one evidence order: the orders whose IDs match the products the draft cites
 // beside them (server/plan-facts.mjs) are tried first, so the replay never reads a right cite as a swapped one.
 const orders=byEvidenceFit(draft,found.orders);
 const base=i=>({buyer,run:draft.run,dir:draft.dir,complete:draft.complete,score:+draft.score.toFixed(2),evidence:source,evidence_order:orders[i].map(e=>e.id+' '+e.product).join(', '),evidence_gaps:gaps});
 const tried=[];
 for(let i=0;i<orders.length;i++){tried.push([i,await replayOnce(draft,answers,orders[i],liveToolNotes,null,base(i))]);if(tried.at(-1)[1].status==='PASS')break;}
 const [i,checked]=tried.find(([,r])=>r.status==='PASS')||tried.find(([,r])=>!costMismatch(r))||tried[0];
 // Rewrite mode runs the lane even on a code-check PASS: the model check is the quality read, so a draft our code
 // passes is still judged (and rewritten on its findings) before a paid batch trusts it.
 // Fresh mode writes the whole draft new, so a saved draft's own refusal does not stop it.
 if(!lane||(!fresh&&checked.status==='REFUSED'))return checked;
 return replayOnce(draft,answers,orders[i],liveToolNotes,lane,{...base(i),mode:fresh?'fresh':'rewrite',two_reads:twoReads},{fresh,twoReads});
}

// Every file the buyer gets (deliveryFiles: both volumes, the kit, the tracker, the slides, the technical files), from the
// same verified publication snapshot, through the real download route (exportResponse). render is the render Worker's
// binding or its local stand-in for TEST drafts (scripts/replay/local-render.mjs); formats narrows the list (a test asks
// for the kit only). A route refusal throws with its status: never a missing file passed over in silence.
export async function renderDelivery(report,answers,publication,{render=null,preparedFor='',publishedAt=new Date().toISOString(),formats=null}={}){
 if(!publication?.export)throw Error('DELIVERY_FAILED no verified publication snapshot');
 const pub={report,report_sha256:publication.export.report_sha256,published_at:publishedAt,proposal:'',export_json:publication.export},files=[];
 for(const f of deliveryFiles(answers).filter(f=>!formats||formats.includes(f.format))){
  const res=await exportResponse(pub,answers,f.format,{preparedFor,render});
  files.push({format:f.format,name:/filename="([^"]+)"/.exec(res.headers.get('Content-Disposition')||'')?.[1]||f.format,body:Buffer.from(await res.arrayBuffer())});
 }
 return files;
}
