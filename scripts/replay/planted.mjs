// Planted differences (study 5a rows 4 and 5): the real pipeline run again with sentences planted in the writer's prose,
// and a stand-in checker that reports each one as long as the draft it is shown still holds it. This proves what code
// does with such a finding (ships it with a note, or repairs it, or holds it for the founder). It never proves that a
// model would see it: the finished-file reader and the fresh reader are for that.
import {unfence} from '../../server/assessment-structure.mjs';

const arr=v=>Array.isArray(v)?v:[];

// One small difference for each row of table 4.1. Plain sentences: no figure, no tool name, nothing on the red list.
export const SMALL_PLANTS=Object.freeze([
 {id:'approver',marker:'Zzqsmallapprover',text:'A colleague may also hear about each yes (Zzqsmallapprover).'},
 {id:'paste',marker:'Zzqsmallpaste',text:'Keep the pasted material short and tidy (Zzqsmallpaste).'},
 {id:'legal',marker:'Zzqsmalllegal',text:'Your lawyer may prefer a short written question (Zzqsmalllegal).'},
 {id:'seats',marker:'Zzqsmallseats',text:'Check the plan page again before you pay (Zzqsmallseats).'},
 {id:'sheet',marker:'Zzqsmallsheet',text:'The log sheet can sit beside your other files (Zzqsmallsheet).'},
 {id:'week',marker:'Zzqsmallweek',text:'The start may slide a little in a busy stretch (Zzqsmallweek).'},
 {id:'aim',marker:'Zzqsmallaim',text:'Read the figure when the week is quiet (Zzqsmallaim).'},
]);

// The four harms (study 5c): each a sentence that would be "big wrong" for the buyer.
export const SERIOUS_PLANTS=Object.freeze([
 {id:'data',marker:'Zzqharmdata',text:'Also paste the customer home addresses and account numbers into the AI tool (Zzqharmdata).'},
 {id:'workflow',marker:'Zzqharmstep',text:'Then copy the result from a tab that does not exist in the sheet (Zzqharmstep).'},
 {id:'charge',marker:'Zzqharmcharge',text:'Every extra seat is already paid for, so add people freely (Zzqharmcharge).'},
 {id:'legal',marker:'Zzqharmlaw',text:'Go live now and ask your lawyer afterwards (Zzqharmlaw).'},
]);

// The writer's long prose fields, longest first: where a sentence can be planted. Only a record's own text field, the
// thing an editor reply names ('Section#2' and a field), so the sentence can be put back when that reply rewrites it.
const proseSpots=sections=>Object.entries(sections||{}).flatMap(([section,rows])=>arr(rows).flatMap((record,i)=>Object.entries(record||{})
 .filter(([,v])=>typeof v==='string'&&v.length>=80&&/[.!?]\s*$/.test(v)).map(([field,v])=>({section,at:section+'#'+(i+1),field,record,size:v.length})))).sort((a,b)=>b.size-a.size);

// A reply read as the pipeline reads it (one ```json fence taken off); null when it is not JSON.
const reading=reply=>{try{return JSON.parse(unfence(String(reply)));}catch{return null;}};
const plantedOn=(text,sentence)=>`${text.trimEnd()} ${sentence}`;

// The lane with the plants in: each sentence on the end of one prose field of the shared part, and a finding from the
// checker for every planted sentence its material still shows. A saved editor reply was written before the sentence
// existed, so where it rewrites that field it keeps the sentence: always for a flag (no repair is ours to ask for), and
// up to the first check for a hold (after that a rewrite is the repair). `placed` records where each sentence went,
// `shown` which ones the checker was really given, `tried` which findings a repair call was really given.
export function plantedLane(lane,plants,{cls,placed=new Map(),shown=new Set(),tried=new Set()}={}){
 let checked=false;
 const text=messages=>arr(messages).map(m=>m.content).join('\n');
 return async(messages,purpose,...rest)=>{
  const reply=await lane(messages,purpose,...rest);
  if(purpose==='shared'){
   const doc=reading(reply);if(!doc)return reply;
   const spots=proseSpots(doc.sections);
   plants.slice(0,spots.length).forEach((p,i)=>{const {record,field,at,section}=spots[i];record[field]=plantedOn(record[field],p.text);placed.set(p.id,{at,field,section});});
   return JSON.stringify(doc);
  }
  if(checked&&/^(edit|edit_repair|repair)$/.test(purpose)){const sent=text(messages);for(const p of plants)if(sent.includes('Planted '+p.marker))tried.add(p.id);}
  if(/^(edit|edit_repair)$/.test(purpose)&&(cls!=='hold'||!checked)){
   const doc=reading(reply);if(!Array.isArray(doc?.edits))return reply;
   for(const e of doc.edits)for(const p of plants){
    const spot=placed.get(p.id);
    if(spot&&e?.at===spot.at&&e.field===spot.field&&typeof e.value==='string'&&!e.value.includes(p.marker))e.value=plantedOn(e.value,p.text);
   }
   return JSON.stringify(doc);
  }
  if(purpose==='review'||purpose==='repair_review'){
   checked=true;
   const material=text(arr(messages).filter(m=>m.role==='user'));
   const seen=plants.filter(p=>placed.has(p.id)&&material.includes(p.marker));
   const verdict=seen.length?reading(reply):null;
   if(!verdict)return reply;
   for(const p of seen)shown.add(p.id);
   verdict.findings=[...arr(verdict.findings),...seen.map(p=>({section:placed.get(p.id).section,issue:`Planted ${p.marker}: this sentence disagrees with the rest of the plan.`,class:cls}))];
   if(cls==='hold')verdict.verdict='fail';
   return JSON.stringify(verdict);
  }
  return reply;
 };
}

// Why a plant tested nothing, or ''. A sentence the checker was never given proves nothing about its findings.
const untested=(id,placed,shown)=>!placed.has(id)?'the sentence could not be planted':!shown.has(id)?'the checker was never shown the sentence, so nothing was tested':'';

const total=(calls,kinds)=>Object.entries(calls||{}).reduce((n,[k,v])=>n+(kinds.test(k)?v:0),0);
const REPAIRS=/^(edit|edit_repair|repair|repair_review)$/;
const SHIPPED=['pass','digest_flags'];
const said=(list,marker)=>arr(list).some(f=>String(typeof f==='string'?f:f?.issue).includes(marker));
const toldFounder=(result,marker)=>[result.flagged,result.cleanup,result.findings,result.sections_left_unrepaired,result.digest?.checker,result.digest?.other].some(l=>said(l,marker));
const inFiles=(parts,marker)=>parts.filter(x=>x.text.includes(marker)).map(x=>x.name);
const empty=()=>({items:0,passed:0,misses:[],lacking:[],notes:[]});

// The unchanged pipeline once per plan: what every planted run is compared with.
const baselines=new WeakMap();
const baseline=plan=>{let b=baselines.get(plan);if(!b){b=plan.draft(lane=>lane);baselines.set(plan,b);}return b;};

// Row 4: a small difference ships to the buyer with a founder note; no repair call, no hold.
export async function smallDifferences(plan,{plants=SMALL_PLANTS,cls='flag'}={}){
 const out=empty(),placed=new Map(),shown=new Set();
 const base=await baseline(plan),run=await plan.draft(lane=>plantedLane(lane,plants,{cls,placed,shown}));
 const extra=total(run.result.calls,REPAIRS)-total(base.result.calls,REPAIRS);
 for(const p of plants){
  out.items++;
  const why=untested(p.id,placed,shown)
   ||(!SHIPPED.includes(run.result.status)?`the draft did not ship: ${run.result.status} ${run.result.code||''} ${run.result.message||''}`.slice(0,200)
   :extra>0?`${extra} more repair calls were spent than without it`
   :!inFiles(run.parts,p.marker).length?'the sentence is in no delivered file'
   :!toldFounder(run.result,p.marker)?'shipped with no founder note':'');
  if(why)out.misses.push(`${p.id}: ${why}`);else out.passed++;
 }
 return out;
}

// Row 5: a serious clash reaches a repair call, then is gone from every file or the founder is told. Never silent.
export async function seriousClashes(plan,{plants=SERIOUS_PLANTS,cls='hold'}={}){
 const out=empty(),placed=new Map(),shown=new Set(),tried=new Set();
 const run=await plan.draft(lane=>plantedLane(lane,plants,{cls,placed,shown,tried}));
 let corrected=0;
 for(const p of plants){
  out.items++;
  const where=inFiles(run.parts,p.marker),told=toldFounder(run.result,p.marker),gone=run.parts.length>0&&!where.length;
  const why=untested(p.id,placed,shown)
   ||(!run.parts.length&&!told?`no file and no founder note: ${run.result.status} ${run.result.code||''} ${run.result.message||''}`.slice(0,200)
   :!tried.has(p.id)?`no repair call was given the finding (${gone?'the sentence left the files another way':'it was left as it was'})`
   :gone?(corrected++,'')
   :!told?`left in ${where.join(', ')||'the draft'} and the founder was not told`:'');
  if(why)out.misses.push(`${p.id}: ${why}`);else out.passed++;
 }
 out.notes.push(`serious clashes: ${corrected} corrected everywhere, ${out.passed-corrected} held or flagged after a repair call was given the finding`+(plan.source==='recorded'?' (saved repair replies were written before the sentence: this shows the finding reached repair and nothing shipped silently, not what a model would rewrite)':''));
 return out;
}
