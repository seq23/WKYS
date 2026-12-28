// The plan each simulation row works on (scripts/sim-rows.mjs): one buyer's sections and decided record, taken from its
// pinned recording on this Mac, or made up from the public fixtures where there is none. And the rebuild: the same
// report, publication export and customer files the pipeline makes, from a record a row has changed. No model call and
// no network: the writer lane is a recording or a made-up writer.
import {mkdtempSync,mkdirSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inflateRawSync} from 'node:zlib';
import {freeRun,freeRunBuyer,intakeAnswers,tradeStep} from '../free-run-v7.mjs';
import {findRecording,recordedLane,recordedSim,PINNED,atDate,listAsRecorded} from './recorded-sim.mjs';
import {PASS_VERDICT,renderDelivery} from './saved-drafts.mjs';
import {structureFixtureV3,writerReply,NO_FAULTS,NO_EDITS} from '../assessment-structure-fixture.mjs';
import {attachFinancialModel,withPlanFromSections,financialInputSnapshot} from '../../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../../assets/assessment-financial.js';
import {researchAppendix} from '../../server/assessment-research.mjs';
import {renderStructure,buyerFamily,CURRENT_VERSION,SITUATION_KINDS} from '../../server/assessment-structure.mjs';
import {cardFrames,CARD} from '../../server/card-parts.mjs';
import {growthFrames,GROWTH} from '../../server/growth-parts.mjs';
import {namedPlan,applyFills,stripFills} from '../../server/decided-fills.mjs';
import {tokenPrices} from '../../server/vendor-prices.mjs';

export class NotRun extends Error{}

// A made-up PDF renderer whose "PDF" holds the HTML it was given, so the words of each volume can be read back.
export const render={fetch:async(url,init)=>new Response(Buffer.from(('%PDF-1.7\n'+JSON.parse(init.body).html).padEnd(2000,' ')))};

const TRADE_REPLY=JSON.stringify({trade_noun:'bookkeeping',closest_pack:'accounting',fits_pack:'yes',confidence:'high',unit_noun:'client file',safety_flag:false,regulated_flags:[],regulated_acts:[],other_act:'',pattern_tags:['admin']});

// The made-up writer: the fixture plan sized to the buyer's own ranked workflows, over the buyer's public TEST intake
// (scripts/fixtures/intake-v2). CI proves the rows themselves with it and says the buyers' saved plans were not there.
export function madeUpWriter(answers){
 let doc=null;
 const planned=messages=>{for(const m of messages.filter(m=>m.role==='user')){try{const n=JSON.parse(m.content)?.decided_facts?.workflow_ranking?.planned?.length;if(n)return n;}catch{/* not the facts */}}return 0;};
 return async(messages,purpose)=>{
  if(purpose==='review')return PASS_VERDICT;
  if(purpose==='desk')return NO_FAULTS;
  if(purpose==='edit_repair')return NO_EDITS;
  if(purpose==='trade_normaliser')return TRADE_REPLY;
  const n=planned(messages);
  if(n&&!doc)doc=structureFixtureV3(answers,{n});
  if(!doc)throw Error('made-up writer: asked for '+purpose+' before the decided facts');
  if(purpose==='repair'){const req=JSON.parse(messages.filter(m=>m.role==='user').map(m=>m.content).join(''));return JSON.stringify({version:CURRENT_VERSION,sections:Object.fromEntries(req.targets.map(h=>[h,doc.sections[h]]))});}
  const reply=writerReply(doc,messages);
  if(reply===undefined)throw Error('made-up writer: unexpected purpose '+purpose);
  return reply;
 };
}

// Keeps the facts code handed the writer, from whichever call carries them: the decided record is rebuilt from them.
function hearing(lane,heard){
 return async(messages,purpose,...rest)=>{
  if(!heard.input)for(const m of messages.filter(m=>m.role==='user')){
   let input;try{input=JSON.parse(m.content);}catch{continue;}
   if(input?.decided_facts){heard.input=input;break;}
  }
  return lane(messages,purpose,...rest);
 };
}

// Run fn as the plan was made: on its recording's date with that day's price rows, or now for a made-up plan.
export async function asRecorded(plan,fn){
 if(!plan.at)return fn();
 const undo=listAsRecorded(plan.at);
 try{return await atDate(plan.at,fn);}finally{undo();}
}

export const reportOf=(plan,sections)=>attachFinancialModel(renderStructure({version:plan.version,sections}),plan.answers,{draft:true})+(plan.evidence.length?researchAppendix(plan.evidence,sections):'');

export function exportOf(plan,sections,decisions,report){
 const a=plan.answers,family=buyerFamily(a),planned=withPlanFromSections(a,sections),ex=structuredClone(plan.export);
 return {...ex,report_sha256:createHash('sha256').update(report).digest('hex'),sections,decisions,
  ...(Array.isArray(sections[CARD])?{card_frames:cardFrames(sections,a,family,decisions)}:{}),
  ...(Array.isArray(sections[GROWTH])?{growth_frames:growthFrames(sections,a,family,decisions)}:{}),
  financial_model:calculateFinancialModel(planned),financial_inputs:financialInputSnapshot(planned)};
}

// The customer's files from a record: code's own facts are taken out of the prose and placed again from the new record,
// then the report, the publication export and every delivery file are built as the pipeline builds them. `write` may
// change the model's prose between the two (a planted sentence).
export async function rebuild(plan,{decided=plan.decided,write=null}={}){
 return asRecorded(plan,async()=>{
  const d=structuredClone(decided),prose=stripFills(structuredClone(plan.sections),structuredClone(plan.decided),structuredClone(plan.sections));
  if(write)write(prose,d);
  const filled=applyFills(prose,d),sections=filled?.sections||filled||prose,report=reportOf(plan,sections);
  const ex=exportOf(plan,sections,d.decisions,report);
  const files=await renderDelivery(report,plan.answers,{export:ex},{render,preparedFor:plan.answers?.v2?.c2||'',publishedAt:plan.publishedAt});
  return {decided:d,sections,report,export:ex,files};
 });
}

// Every stored or deflated entry of a ZIP (the kit, xlsx, pptx and docx are all ZIPs).
export function zipEntries(body){
 const buf=Buffer.from(body),out=[];let end=buf.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
 if(end<0)throw Error('not a ZIP');
 let at=buf.readUInt32LE(end+16);const count=buf.readUInt16LE(end+10);
 for(let i=0;i<count;i++){
  if(buf.readUInt32LE(at)!==0x02014b50)throw Error('broken ZIP directory');
  const method=buf.readUInt16LE(at+10),size=buf.readUInt32LE(at+20),n=buf.readUInt16LE(at+28),x=buf.readUInt16LE(at+30),c=buf.readUInt16LE(at+32),local=buf.readUInt32LE(at+42);
  const name=buf.toString('utf8',at+46,at+46+n),from=local+30+buf.readUInt16LE(local+26)+buf.readUInt16LE(local+28),data=buf.subarray(from,from+size);
  out.push({name,body:method===8?inflateRawSync(data):data});
  at+=46+n+x+c;
 }
 return out;
}

const ENTITIES={amp:'&',lt:'<',gt:'>',quot:'"',apos:'\'',nbsp:' '};
const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,e)=>e[0]==='#'?String.fromCodePoint(e[1]==='x'||e[1]==='X'?parseInt(e.slice(2),16):Number(e.slice(1))):ENTITIES[e]??m).replace(/\s+/g,' ');

// Each readable part of the delivery set as {name, text}; a ZIP inside a ZIP is opened too.
export function readParts(files,prefix=''){
 return files.flatMap(f=>{
  const body=Buffer.from(f.body),name=prefix+f.name;
  if(body.length>3&&body.readUInt32LE(0)===0x04034b50){
   const inner=zipEntries(body),office=inner.some(e=>e.name==='[Content_Types].xml');
   // An office file is one thing a person opens, so its XML parts are read as one.
   return office?[{name,text:plain(inner.filter(e=>/\.(xml|rels)$/.test(e.name)).map(e=>e.body.toString('utf8')).join(' '))}]:readParts(inner,name+'/');
  }
  const text=body.toString('utf8');
  return [{name,text:/<[a-z!\/]/i.test(text)?plain(text):text.replace(/\s+/g,' ')}];
 });
}

function planFrom(buyer,source,{dir,answers,input,at,version=CURRENT_VERSION}){
 const read=name=>{const p=join(dir,name);if(!existsSync(p))throw new NotRun('the replay wrote no '+name);return readFileSync(p,'utf8');};
 const ex=JSON.parse(read('export.json')),report=read('draft.md'),sections=ex.sections,df=input?.decided_facts;
 if(!df)throw new NotRun('the replay never handed the writer its decided facts');
 if(!ex.decisions?.workflows?.length)throw new NotRun('the saved plan has no decisions on record');
 const today=(at||new Date()).toISOString().slice(0,10);
 const decided={decisions:ex.decisions,ventures:df.ventures||null,data:df.data_rules||null,planned:namedPlan(df.workflow_ranking?.planned,sections),today,
  token_prices:SITUATION_KINDS[buyerFamily(input.answers||{})]?.cost_per_run?tokenPrices(input.public_vendor_evidence||[]):[]};
 return {buyer,source,at,version,answers,evidence:ex.evidence||[],export:ex,report,sections,decided,publishedAt:(at||new Date()).toISOString()};
}

// Facts the made-up writer never decides (seats, sheet rows, an aim, a legal stop), added so every row has something to
// change in CI. Made up, and said to be.
function madeUpFacts(plan){
 const d=plan.decided.decisions,w=d.workflows[0];
 w.client_text_tool='ChatGPT Business';
 w.rows={by:'ai',what:'the weekly log',columns:['Item','Status'],never:['home addresses']};
 w.aim={metric:'files finished each week',where:'the Weekly log',read_week:6};
 d.seats=[{tool:'ChatGPT Business',count:2,already_paid:true,for:'the two people who run it'}];
 const row=plan.sections['Workflow inventory'].find(r=>r.workflow_id===w.workflow_id);
 // A question, as a real plan's inventory holds: the product places the stop around it.
 row.legal_check='May this business have this drafted this way for its client?';
}

// The same buyer's pipeline run again with the writer and checker lane wrapped by `wrap`: its result and the readable
// parts of the files it delivered. `lane` makes a fresh recorded or made-up lane, since a lane counts its own calls.
const drafting=(buyer,{lane,answers=null,at=null})=>async wrap=>{
 const dir=mkdtempSync(join(tmpdir(),'wkys-row-draft-'));
 try{
  const result=await asRecorded({at},()=>freeRunBuyer({buyer,lane:wrap(lane()),render,dir,...(answers?{answers}:{})}));
  return {result,parts:readParts(result.files.map(f=>({name:f.name,body:readFileSync(join(dir,f.name))})))};
 }finally{rmSync(dir,{recursive:true,force:true});}
};

// One buyer's plan, and what the existing simulation says of that buyer (plan.sim). Recorded: its pinned run under
// `root`, replayed once by that simulation. Made up: the public fixtures. A plan that cannot be loaded, or that the
// rebuild cannot give back exactly, is not run: a row on a plan unlike the real one proves nothing.
export async function loadPlan(buyer,{root=null,pins=PINNED,fixtures=false,out=null}={}){
 const work=out||mkdtempSync(join(tmpdir(),'wkys-row-'+buyer+'-')),dir=join(work,buyer),heard={};
 try{
  let plan,again;
  if(fixtures){
   mkdirSync(dir,{recursive:true,mode:0o700});
   const norm=await tradeStep(async()=>TRADE_REPLY,intakeAnswers(buyer));
   const r=await freeRunBuyer({buyer,lane:hearing(madeUpWriter(norm.answers),heard),render,dir});
   if(r.status!=='pass')throw new NotRun(`the made-up plan did not pass: ${r.status} ${r.code||''} ${r.message||r.findings?.[0]||''}`.slice(0,300));
   plan=planFrom(buyer,'made-up',{dir,answers:norm.answers,input:heard.input,at:null});
   const same=await rebuild(plan);
   if(same.report!==plan.report)throw new NotRun('the rebuild of the unchanged plan differs from the replayed report');
   madeUpFacts(plan);
   plan.sim=null;
   again={lane:()=>madeUpWriter(norm.answers),answers:norm.answers};
  }else{
   const recording=findRecording(root,buyer,pins);
   if(!recording)throw new NotRun('no saved recording on this machine');
   const run=({lane,...args})=>freeRun({...args,lane:hearing(lane,heard)});
   const {report}=await recordedSim({root,out:work,buyers:[buyer],pins,render,run,log:()=>{}});
   const sim=report.buyers[buyer];
   if(!existsSync(join(dir,'export.json')))throw new NotRun(`the replay did not finish a draft: ${sim.state} ${sim.why||''}`.slice(0,300));
   const undo=listAsRecorded(recording.at);
   try{
    const trade=await atDate(recording.at,()=>tradeStep(recordedLane(recording),intakeAnswers(buyer)));
    plan=planFrom(buyer,'recorded',{dir,answers:trade.answers,input:heard.input,at:recording.at});
   }finally{undo();}
   const same=await rebuild(plan);
   if(same.report!==plan.report)throw new NotRun('the rebuild of the unchanged plan differs from the replayed report');
   again={lane:()=>recordedLane(recording),at:recording.at};
   plan.sim={state:sim.state,open:sim.open?.length??null,leftOut:sim.left_out?.length??null,why:sim.why||''};
  }
  return {...plan,base:await rebuild(plan),draft:drafting(buyer,again)};
 }finally{if(!out)rmSync(work,{recursive:true,force:true});}
}
