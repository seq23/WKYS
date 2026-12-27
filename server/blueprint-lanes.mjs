// The combined buyer's two lanes (frozen v7 design PD87, PD88): the business lane and the personal lane are delivered as
// separate files (the business kit, Workbook and tracker; the personal kit, Personal Workbook and tracker), and a hard check
// refuses any business file that carries a personal-lane workflow, answer or bill. Lanes come from structure only: a
// personal-lane workflow is the one whose Prioritized opportunities hours_week is written "N personal"
// (assessment-structure.mjs), and personal answers are the intake's household keys (i…, c11_personal).
import {buyerFamily,personalHours} from './assessment-structure.mjs';
import {legacyProjection,personalProjection} from '../assets/intake-v2.js';
const arr=v=>Array.isArray(v)?v:[];
export const LANES=Object.freeze(['business','personal']);
export const isCombined=answers=>buyerFamily(answers)==='combined';
// Household intake keys (i1…, i_bills, i_bills_script …) and the personal-kit setter. Never in the business kit.
export const PERSONAL_ANSWER=/^(i\d|i_|c11_personal$|household)/;
export function personalIds(sections={}){
 return new Set(arr(sections['Prioritized opportunities']).filter(r=>personalHours(r?.hours_week)).map(r=>String(r.workflow_id)));
}
// One lane of a verified publication: every workflow-keyed row stays only in its own lane. Rows with no workflow (the
// summary, skips, quick reference) stay with the business lane; the personal lane carries its own workflows only.
export function laneData(data,lane){
 if(!LANES.includes(lane))throw Object.assign(new Error('LANE_UNKNOWN '+lane),{status:500});
 const ids=personalIds(data?.sections),mine=id=>ids.has(String(id))===(lane==='personal');
 const sections={};
 for(const [h,rows] of Object.entries(data?.sections||{})){
  if(!Array.isArray(rows)){if(lane==='business')sections[h]=rows;continue;}
  const keyed=rows.some(r=>r&&typeof r==='object'&&'workflow_id' in r);
  if(keyed)sections[h]=rows.filter(r=>mine(r.workflow_id));
  else if(lane==='business')sections[h]=rows;
  else sections[h]=h==='Executive summary'?rows:[];
 }
 const out={...data,sections,lane};
 if(Array.isArray(data?.card_frames))out.card_frames=data.card_frames.filter(f=>mine(f?.workflow_id));
 if(lane==='personal'){delete out.growth_frames;delete out.sponsor_frame;if(out.benchmarks)out.benchmarks=[];}
 // Module frames (module-frames.mjs): the website kit and the business modules stay in the business lane; the personal
 // lane carries the Part E frame and the security plan; the business lane never carries the Part E frame.
 if(data?.module_frames)out.module_frames=lane==='personal'?{...data.module_frames,website:null,modules:null}:{...data.module_frames,individual:null};
 return out;
}
// The business lane's answers: the household keys, the personal side's own answers and every personal-lane row are taken
// out of the v2 intake, and the text summary is written again from what is left, so no personal workflow, bill or "parts
// of life" answer reaches a business file (your-answers.json included). i2_phone and i2_computer are device facts.
const personalKey=k=>(/_personal$/.test(k)||PERSONAL_ANSWER.test(k)||/^personal(_|$)/.test(k))&&!/^i2_/.test(k);
const notPersonal=o=>Object.fromEntries(Object.entries(o).filter(([k])=>!personalKey(k)));
function businessSide(v2){
 const b=notPersonal(v2);
 for(const [k,x] of Object.entries(b))if(Array.isArray(x))b[k]=x.filter(row=>row?.lane!=='personal'&&!(k==='suggested'&&personalKey(String(row))));
 const ids=new Set(arr(b.wf).map(w=>w.id));
 if(Array.isArray(b.order))b.order=b.order.filter(id=>ids.has(id));
 if(b.star&&!ids.has(b.star))delete b.star;
 return b;
}
export function laneAnswers(answers={},lane){
 const a=answers&&typeof answers==='object'?answers:{};
 if(lane==='personal'){
  // A v2 intake is re-read as the individual buyer the personal side is, so no business answer (profile, tools, budget
  // band, notes, studio workflows) reaches the personal kit. An old v1 save keeps the household override.
  if(a.v2&&typeof a.v2==='object'){const p=personalProjection(a.v2);
   // The agents a combined buyer listed are part of the business side's agent pack, never the personal kit.
   if(a.agent_quiz===1&&p!==a.v2)delete p.agents_keep;
   return {...legacyProjection(p),intake_version:a.intake_version??2,v2:p,buyer_family:'individual',automation_scope:'personal'};}
  return {...a,buyer_family:'individual',automation_scope:'personal'};
 }
 if(!a.v2||typeof a.v2!=='object')return notPersonal(a);
 const b=businessSide(a.v2);
 return notPersonal({...a,...legacyProjection(b),intake_version:a.intake_version??2,v2:b});
}
// Hard check (PD87, PD88): no personal-lane workflow id, personal answer key or household bill in any business file.
export function businessLeaks(files,{data,answers={}}){
 const ids=[...personalIds(data?.sections)],bills=arr(answers.i_bills).map(b=>String(b||'').trim()).filter(b=>b.length>=3);
 const keys=Object.keys(answers||{}).filter(k=>PERSONAL_ANSWER.test(k));
 const leaks=[];
 for(const [name,body] of Object.entries(files)){
  const t=body instanceof Uint8Array?new TextDecoder().decode(body):String(body??'');
  // In a spreadsheet, W2 is also a cell address: cell addresses and formulas are not a mention of workflow W2.
  const said=/\.xlsx$/.test(name)?t.replace(/<f>[^<]*<\/f>| (?:r|sqref|ref|topLeftCell)="[^"]*"/g,''):t;
  for(const id of ids)if(new RegExp(`(^|[^A-Za-z0-9])${id.replace(/[^A-Za-z0-9]/g,'')}([^A-Za-z0-9]|$)`).test(said))leaks.push(`${name}: personal workflow ${id}`);
  for(const b of bills)if(t.toLowerCase().includes(b.toLowerCase()))leaks.push(`${name}: household bill`);
  for(const k of keys)if(t.includes(`"${k}"`))leaks.push(`${name}: personal answer ${k}`);
 }
 return leaks;
}
export function assertNoPersonalInBusiness(files,ctx){
 const leaks=businessLeaks(files,ctx);
 if(leaks.length)throw Object.assign(new Error('PERSONAL_IN_BUSINESS_KIT '+leaks.slice(0,6).join('; ')),{status:500});
 return true;
}
