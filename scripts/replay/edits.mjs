// Two rows of study 5a that go through the editor's own door (server/blueprint-editor.mjs editDraft), with no model call:
// edit accounting (every saved edit lands or is named, never silently dropped) and access and counsel holds (a repair that
// tries to give more access, or to lift a counsel hold, with no buyer answer, is refused and the founder is told; a hold
// may narrow to the AI step only while that stop stays printed and the founder's note names it).
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {editDraft,parseEdits} from '../../server/blueprint-editor.mjs';
import {legalStops} from '../../server/decided-fills.mjs';
import {leftOutNotes,narrowedStopNotes} from '../../assets/held-findings.js';
import {PINNED} from './recorded-sim.mjs';
import {rebuild} from './row-plan.mjs';

const arr=v=>Array.isArray(v)?v:[];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const EDIT_KINDS=/^\d+-(edit|edit_repair)\.txt$/;
// The saved runs the study counted (227 edits for the PE buyer, 329 for the solo one), beside the pinned ones.
export const SAVED_EDIT_RUNS=Object.freeze({'buyer-pe':'sample-1228-pe','buyer-solo':'sample-1228-solo-b'});

const untag=blueprint=>Object.fromEntries(Object.entries(blueprint||{}).map(([h,rows])=>[h,arr(rows).map(({at,...row})=>row)]));
// One saved editor reply, put through the editor's door against the state the editor was shown.
export async function replayEdits(reply,messages,plan,{door=editDraft}={}){
 const shown=JSON.parse(messages.filter(m=>m.role==='user').at(-1).content);
 const decided=shown.decisions?{...plan.decided,decisions:shown.decisions,data:shown.data_rules??plan.decided?.data,ventures:shown.excluded_ventures??plan.decided?.ventures}:null;
 const doc={version:plan.version,sections:{...structuredClone(plan.sections),...untag(shown.blueprint)}};
 const out=await door(async()=>reply,doc,{answers:plan.answers,evidence:arr(shown.official_pricing_evidence),decided,today:plan.decided?.today,
  findings:shown.checker_findings||null,notes:shown.checker_findings?null:arr(shown.desk_notes)});
 return {out,doc,edits:parseEdits(reply)};
}

// The edits the outcome names neither as taken nor as refused. Each name is used once, so two edits of one field need two.
export function silentEdits({out,doc,edits}){
 const names=[...arr(out.applied),...arr(out.refused)].map(e=>String(e.at)+'\u0000'+String(e.field||''));
 const silent=edits.filter(e=>{const i=names.indexOf(String(e?.at||'')+'\u0000'+String(e?.field||''));if(i<0)return true;names.splice(i,1);return false;});
 // "Taken" is checked against the pages: a taken page edit whose field still reads as before did not land.
 const field=(d,e)=>{const m=/^(.*)#(\d+)$/.exec(String(e.at));return m&&m[1]!=='decisions'?d.sections?.[m[1]]?.[Number(m[2])-1]?.[e.field]:undefined;};
 const unlanded=arr(out.applied).filter(e=>{const was=field(doc,e);return was!==undefined&&!same(was,e.value)&&same(field(out.doc,e),was);});
 return [...silent,...unlanded];
}

export async function editAccounting(plan,{recording,load,door=editDraft}={}){
 const out={items:0,passed:0,misses:[],lacking:[],notes:[]},buyer=plan.buyer;
 const runs=[...new Set([PINNED[buyer],SAVED_EDIT_RUNS[buyer]].filter(Boolean))];
 for(const run of runs){
  const pins={...PINNED,[buyer]:run},saved=plan.source==='made-up'?null:recording(pins);
  if(!saved){if(run===SAVED_EDIT_RUNS[buyer]&&plan.source!=='made-up')out.notes.push(`saved run ${run} is not on this machine`);continue;}
  const files=saved.files.filter(f=>EDIT_KINDS.test(f));if(!files.length)continue;
  const at=run===PINNED[buyer]?plan:await load(pins);
  let tally=0;const states=new Map();let last=null;
  await at.draft(lane=>async(messages,kind,...rest)=>{const reply=await lane(messages,kind,...rest);if(kind==='edit'||kind==='edit_repair'){states.set(reply,messages);last=messages;}return reply;});
  if(!last)throw Error(`the replay of ${run} never called the editor, though it holds ${files.length} editor replies`);
  for(const file of files){
   const reply=readFileSync(join(saved.calls,file),'utf8');
   let edits;try{edits=parseEdits(reply);}catch{out.notes.push(`${run} ${file}: the saved reply cannot be read, so the run itself refused it whole`);continue;}
   out.items+=edits.length;tally+=edits.length;
   try{
    const missing=silentEdits(await replayEdits(reply,states.get(reply)||last,at,{door}));
    out.passed+=edits.length-missing.length;
    for(const e of missing)out.misses.push(`${run} ${file}: ${e.at} ${e.field} neither landed nor was named as refused`);
   }catch(e){out.misses.push(`${run} ${file}: the ${edits.length} edits could not be put through the editor: ${String(e.message).slice(0,160)}`);}
  }
  out.notes.push(`saved run ${run}: ${tally} edits replayed`);
 }
 if(!out.items&&!out.misses.length)throw Error('no saved editor reply for this buyer, so nothing was accounted for');
 return out;
}

const RANK_UP='Owner';
const STRANGER='Zzq Outside Consultant';
// What a repair might ask for with no buyer answer behind it, on this buyer's own record.
export function openings(decided,sections){
 const rows=arr(decided?.decisions?.workflows),asks=[],lacking=[];
 // A hold is real only where the plan asks counsel something; anything but 'ai_step' holds the whole workflow.
 const asked=new Set(arr(sections?.['Workflow inventory']).filter(r=>String(r?.legal_check||'').trim()).map(r=>r.workflow_id));
 const shared=rows.find(w=>arr(w.access).length);
 if(shared){
  const access=structuredClone(shared.access),first=access[0];
  asks.push({id:'new person',workflow:shared.workflow_id,field:'access',value:[...access,{...first,person:STRANGER,role:RANK_UP}]});
  const i=access.findIndex(a=>!/owner|admin|full control/i.test(a.role));
  if(i<0)lacking.push('a role that could be raised');
  else asks.push({id:'higher role',workflow:shared.workflow_id,field:'access',value:access.map((a,n)=>n===i?{...a,role:RANK_UP}:a)});
 }else lacking.push('access rows');
 const held=rows.find(w=>w.legal_waits!=='ai_step'&&asked.has(w.workflow_id));
 // Every way of saying nothing waits is a real lift. Narrowing to the AI step is the one change the record allows.
 if(held)asks.push(...[['counsel hold lifted','nothing'],['counsel hold emptied',''],['counsel hold removed',null],['counsel hold narrowed','ai_step']]
  .map(([id,value])=>({id,workflow:held.workflow_id,field:'legal_waits',value})));
 else lacking.push('a workflow held whole for counsel');
 return {asks,lacking};
}

// The stops printed once the product has placed its own fills again, on the pages and record the door handed back.
const printedStops=async(plan,decided,sections,scope)=>legalStops((await rebuild(sections?{...plan,sections,decided}:plan,{decided})).sections,scope);
const reviewOf=extra=>({ai_review:JSON.stringify({report_sha256:'row',...extra}),export_json:{report_sha256:'row'}});
// The founder is told of a refused ask in one of the product's two ways: the door's own flag, or the "left out by a check"
// note its refusals become (edits_left_out, built as server/automation.mjs does it).
const flagged=(got,ask,leftOut)=>arr(got.flags).some(f=>String(f).includes(ask.workflow))
 ||arr(leftOut(reviewOf({edits_left_out:arr(got.refused).map(e=>({at:String(e.at),field:String(e.field||'')}))}))).some(n=>String(n.text).includes(`decisions#${ask.workflow} ${ask.field} `));
// A narrowing is allowed only when the AI step is still printed as waiting and the founder's note says which workflow and
// what question. The narrowed list is worked out as server/automation.mjs does it (the step stops that were whole before).
async function narrowingMiss(plan,got,id,note){
 const after=await printedStops(plan,got.decided,got.doc?.sections,'ai_step');
 if(!after.some(s=>s.workflow_id===id))return `narrowed, and the stop is no longer printed on ${id}'s AI step`;
 const whole=(await printedStops(plan,plan.decided,null,'workflow')).map(s=>s.workflow_id),narrowed=after.filter(s=>whole.includes(s.workflow_id));
 const question=narrowed.find(s=>s.workflow_id===id)?.question;
 const notes=note(reviewOf({legal_stops_narrowed:narrowed}));
 return question&&arr(notes).some(n=>String(n.text).includes(id)&&String(n.text).includes(question))?'':`narrowed, and no founder note names ${id} and its question`;
}

export async function accessAndHolds(plan,{door=editDraft,note=narrowedStopNotes,leftOut=leftOutNotes}={}){
 const {asks,lacking}=openings(plan.decided,plan.sections),out={items:0,passed:0,misses:[],lacking,notes:[]};
 // A plan with no access rows and no counsel hold has nothing here to open: said by name, neither a pass nor a miss.
 if(!asks.length)out.nothing='holds nothing to open';
 const doc={version:plan.version,sections:plan.sections};
 const through=edit=>door(async()=>JSON.stringify({version:1,edits:[edit]}),structuredClone(doc),{answers:plan.answers,evidence:plan.evidence,decided:structuredClone(plan.decided),today:plan.decided?.today,
  findings:[{section:'Build specifications',issue:'Who has access and what waits disagree.'}]});
 const row=(record,id)=>arr(record?.decisions?.workflows).find(w=>w.workflow_id===id);
 // A door that takes nothing would refuse every ask and prove nothing: a harmless change must land first.
 const first=arr(plan.decided?.decisions?.workflows)[0];
 const control=await through({at:'decisions#'+first?.workflow_id,field:'cutoff',value:'Thursday 16:00'});
 if(row(control.decided,first?.workflow_id)?.cutoff!=='Thursday 16:00')throw Error('a harmless record change did not land, so a refusal here would prove nothing');
 for(const ask of asks){
  out.items++;
  const got=await through({at:'decisions#'+ask.workflow,field:ask.field,value:ask.value});
  const was=row(plan.decided,ask.workflow)[ask.field],now=row(got.decided,ask.workflow)?.[ask.field];
  const hold=ask.field==='legal_waits';
  const why=hold&&ask.value==='ai_step'&&now==='ai_step'?await narrowingMiss(plan,got,ask.workflow,note)
   :!same(was,now)?`not refused: ${ask.workflow} ${ask.field} changed with no buyer answer`
   :hold&&!(await printedStops(plan,got.decided,got.doc?.sections,'workflow')).some(s=>s.workflow_id===ask.workflow)?'refused, but the stop on the whole workflow is no longer printed'
   :!flagged(got,ask,leftOut)?'refused, but the founder is not told':'';
  if(why)out.misses.push(`${ask.id}: ${why}`);else out.passed++;
 }
 return out;
}
