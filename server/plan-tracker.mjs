// The plan tracker and the leadership slides (frozen v7 design PD87, PD153), built by code from the verified publication:
// no model call, no money model. The tracker has one row per workflow (full and ranked) and a "Waiting on others" sheet;
// the slides are 8 to 10 sections of editable slides for business buyers only. Combined buyers get each per lane
// (blueprint-lanes.mjs). A business of one (soloBuyer, from the intake) reads them as its own: no owner or "who" column,
// no leadership briefing header.
import {buyerFamily} from './assessment-structure.mjs';
import {laneData,laneAnswers,isCombined} from './blueprint-lanes.mjs';
import {xlsxPackage,storedZip} from './assessment-exports.mjs';
import {leadershipDeck,sentences} from './assessment-leadership-deck.mjs';
import {cardFrames} from './card-parts.mjs';
import {line} from './line-sets.mjs';
import {soloBuyer} from './buyer-voice.mjs';
import {citeIds} from '../assets/blueprint-view.js';
import {need} from './funnel.mjs';
const arr=v=>Array.isArray(v)?v:[];
const str=v=>String(v??'').replace(/\s+/g,' ').trim();
// PD87: no scenarios, payback, ROI or financial model in either file. A TEST reads both against this list.
export const TRACKER_BANS=/\b(payback|ROI|return on investment|scenarios?|conservative|optimistic|financial model|pays for itself)\b/i;
export const TRACKER_FILES=Object.freeze({'':'plan-tracker.xlsx',business:'plan-tracker-business.xlsx',personal:'plan-tracker-personal.xlsx'});
const laneOf=(data,answers,lane)=>lane?{data:laneData(data,lane),answers:laneAnswers(answers,lane)}:{data,answers};
// The go-live week the plan set, in the words the plan itself prints ("live in week of Mon 4 Jan 2027 (week 3)").
function goLive(row,week){
 if(!week)return '';
 const effort=str(row.effort),end=effort.indexOf(`(week ${week})`),start=end<0?-1:effort.lastIndexOf('live in ',end);
 const when=start<0?'':effort.slice(start+8,end).trim();
 return when?`${when[0].toUpperCase()}${when.slice(1)} (week ${week})`:`Week ${week}`;
}
// "What it waits on": one row per workflow, never the same wait twice. A later roadmap wait already said in an earlier
// column is left out, and so is a column that only says none.
const NOTHING=/^(none|n\/a|no)$/i;
const plain=v=>str(v).toLowerCase().replace(/[.;:,]+$/,'');
function waits(opp,road,id){
 const said=[],fresh=v=>{const t=plain(v);if(!t||NOTHING.test(t)||said.some(x=>x.includes(t)))return '';said.push(t);return str(v);};
 const mine=road.filter(r=>r.workflow_id===id),of=list=>list.map(r=>fresh(r.dependency)).filter(Boolean).join(' ');
 return [fresh(opp.dependency),of(mine.filter(r=>str(r.window)==='30')),of(mine.filter(r=>str(r.window)!=='30'))];
}
const oneOwner=(data,answers)=>soloBuyer(answers)&&buyerFamily(answers)!=='personal'&&new Set(arr(data.sections?.['Prioritized opportunities']).map(r=>str(r.owner))).size<=1;
export function trackerRows(data,answers={}){
 // Prioritized opportunities are published in rank order (the writer's priority text reads "Rank 1 of 4: …").
 const s=data.sections||{},household=buyerFamily(answers)==='personal',solo=soloBuyer(answers);
 const names=new Map(arr(s['Workflow inventory']).map(r=>[r.workflow_id,str(r.name)]));
 const tools=new Map(arr(s['Workflow inventory']).map(r=>[r.workflow_id,str(r.tools)]));
 const frames=new Map((arr(data.card_frames).length?data.card_frames:cardFrames(s,answers,buyerFamily(answers))).map(f=>[f.workflow_id,f]));
 const gates=new Map(arr(s['Automation inventory']).map(r=>[r.workflow_id,str(r.human_gate)]));
 const cards=new Map(arr(s['Workflow card']).map(c=>[c.workflow_id,c]));
 const weeks=new Map(arr(data.decisions?.workflows).map(w=>[w.workflow_id,w.go_live_week]));
 // A business of one has no owner column when every row names the same person (it would read "You" all the way
 // down). A household keeps "Who" (PD87).
 const alone=oneOwner(data,answers),who=(row,at)=>alone?row.filter((_,i)=>i!==at):row;
 const head=['Rank','Workflow','Hours back each week',household?'Check before it acts':solo?'Check before it goes out':'Approval point',household?'Who':'Owner role','Go-live date','Status','Dashboard metric','Source report','Refresh'];
 const opp=arr(s['Prioritized opportunities']);
 const rows=opp.map((r,i)=>{const id=r.workflow_id,f=frames.get(id),c=cards.get(id);
  return [i+1,`${id} — ${names.get(id)||id}`,str(r.hours_week).replace(/\s*personal$/,''),str(f?.approval?.line)||gates.get(id)||'Set before go-live',str(r.owner)||'Set before go-live',goLive(r,weeks.get(id)),'Not started',str(c?.one_number)||'Set in step 6',tools.get(id)||'Set in step 6',str(c?.rhythm)||'Daily'];});
 const ranked=arr(s['Workflows we ranked but did not plan in detail']).map((r,i)=>[opp.length+i+1,str(r.name),'Not planned in this Blueprint','','','','Ranked, not planned','','','']);
 const road=arr(s['30/60/90 roadmap']);
 const found=opp.map(r=>({r,cells:waits(r,road,r.workflow_id)})).filter(x=>x.cells.some(Boolean));
 const waiting=[['Workflow','Before go-live','First 30 days','After day 30','Who switches it on','Status'],
  ...found.map(({r,cells})=>[`${r.workflow_id} — ${names.get(r.workflow_id)||''}`,...cells,str(r.owner)||'Set before go-live','Waiting'])];
 return {plan:[head,...rows,...ranked].map(r=>who(r,4)),waiting:waiting.map(r=>who(r,4))};
}
export function planTracker(data,answers={},{lane=''}={}){
 if(lane)need(isCombined(answers),409,'Only a combined buyer has a business and a personal tracker.');
 const l=laneOf(data,answers,lane),{plan,waiting}=trackerRows(l.data,l.answers),solo=soloBuyer(l.answers);
 const waitName=solo?'What it waits on':'Waiting on others';
 const read=[['Your plan tracker','How to use it'],['What it is','One row per workflow, in the order to build them, with the go-live week your plan set. Keep the status up to date as you go.'],[waitName,solo?'The second sheet lists what each workflow waits on.':'The second sheet lists what each workflow waits on, and who switches it on.'],['Notice',line('r4b_cover_line')]];
 const drop=w=>oneOwner(l.data,l.answers)?w.filter((_,i)=>i!==4):w;
 return xlsxPackage([{name:'Plan',rows:plan,widths:drop([8,40,16,56,24,32,14,36,30,64])},{name:waitName,rows:waiting,widths:drop([40,50,40,40,28,14])},{name:'Read me',rows:read,widths:[24,90]}]);
}
// The leadership slides (PD87): from Your plan on one page, the plan at a glance, the dashboard metrics and the sponsor
// edition where one exists. Business buyers only; a combined buyer's slides are the business lane only. Each group is a
// list of items; the deck (assessment-leadership-deck.mjs) breaks pages between items or sentences, never inside one.
// A workflow's row is never dropped. A summary group keeps the whole items that fit two slides; the rest is in the
// Workbook and the tracker.
const top=(rows,n)=>rows.slice(0,n);
export function slideGroups(data,answers={}){
 const s=data.sections||{},solo=soloBuyer(answers),names=new Map(arr(s['Workflow inventory']).map(r=>[r.workflow_id,str(r.name)]));
 const nm=id=>`${id} — ${names.get(id)||id}`,exec=arr(s['Executive summary'])[0]||{};
 const opp=arr(s['Prioritized opportunities']);
 const frames=new Map((arr(data.card_frames).length?data.card_frames:cardFrames(s,answers,buyerFamily(answers))).map(f=>[f.workflow_id,f]));
 const memo=arr(s['Sponsor memo'])[0];
 // Rows that say the same thing are printed once, under all their workflow numbers.
 const byText=rows=>{const m=new Map();for(const [id,text] of rows)if(text)m.set(text,[...(m.get(text)||[]),id]);
  return [...m].map(([text,ids])=>`${ids.length>1?ids.join(', '):nm(ids[0])}: ${text}`);};
 // A sentence every row of a window says is printed once above them, never once per workflow. A row is never
 // emptied: when one has nothing else to say, the window prints as written. `by` names each row.
 const windows=(rows,by=nm)=>[...new Set(rows.map(r=>str(r.window)))].flatMap(w=>{
  const set=rows.filter(r=>str(r.window)===w),parts=set.map(r=>sentences(str(r.exit_gate)||str(r.action)).map(x=>x.trim()).filter(Boolean));
  let shared=set.length>1?parts[0].filter(x=>parts.every(p=>p.includes(x))):[];
  if(parts.some(p=>p.every(x=>shared.includes(x))))shared=[];
  const items=set.map((r,i)=>`${by(r.workflow_id)}: ${parts[i].filter(x=>!shared.includes(x)).join(' ')}`);
  return shared.length?[[`All of these: ${shared.join(' ')}`,items[0]],...items.slice(1)]:items;});
 const groups=[];
 if(memo&&str(memo.metric_case))groups.push({title:'The metric this plan moves',summary:true,lines:[str(memo.metric_case),...str(memo.memo).split('¶').map(str)]});
 groups.push({title:'Your plan on one page',summary:true,lines:[str(exec.outcome),exec.first_monday?`First Monday: ${str(exec.first_monday)}`:'',str(exec.strategy)]});
 groups.push({title:'Plan at a glance',lines:opp.map((r,i)=>`${i+1}. ${nm(r.workflow_id)} · ${oneOwner(data,answers)?'':`owner: ${str(r.owner)} · `}${str(r.hours_week)} hours back a week`)});
 groups.push({title:solo?'Your yes comes first':'Who says yes',lines:byText(opp.map(r=>[r.workflow_id,str(frames.get(r.workflow_id)?.approval?.line)||'approval point set before go-live']))});
 const road=arr(s['30/60/90 roadmap']);
 // Each line is the exit gate, what is true at the check, so the title says finished, never "do this".
 groups.push({title:'Finished in the first 30 days',lines:windows(road.filter(r=>str(r.window)==='30')),short:windows(road.filter(r=>str(r.window)==='30'),id=>id)});
 groups.push({title:'Finished by day 90',lines:windows(road.filter(r=>str(r.window)!=='30')),short:windows(road.filter(r=>str(r.window)!=='30'),id=>id)});
 groups.push({title:'Your dashboard',lines:arr(s['Workflow card']).map(c=>`${nm(c.workflow_id)}: ${str(c.one_number)}`)});
 groups.push({title:'Guardrails',lines:byText(arr(s['Security and permissions']).map(r=>[r.workflow_id,str(r.human_review||r.permission)]))});
 const moves=arr(s['Growth moves']);
 if(moves.length)groups.push({title:'Growth moves',lines:top(moves,4).map(m=>`${str(m.move_id)}: ${str(m.why)}`)});
 groups.push({title:'What we would skip for now',lines:top(arr(s['What we would skip']),5).map(r=>`${str(r.item)}: ${str(r.why)}`)});
 // No evidence code on a slide: it has no source list to point into (spreadsheet cells stay).
 const clean=b=>Array.isArray(b)?b.map(clean):citeIds(b,new Map());
 const out=groups.map(g=>({...g,lines:g.lines.filter(Boolean).map(clean),...(g.short&&{short:g.short.filter(Boolean).map(clean)})})).filter(g=>g.lines.length);
 // Ten groups at most, and the notice is never the one dropped: in a full deck it closes the last group.
 if(out.length<10)out.push({title:'Notices',lines:[line('r4b_cover_line')]});
 else{out.length=10;out[9].lines.push(line('r4b_cover_line'));}
 return out;
}
export function leadershipSlidesFile(data,answers={}){
 need(buyerFamily(answers)!=='personal',409,'Leadership slides are for business buyers.');
 const l=isCombined(answers)?laneOf(data,answers,'business'):{data,answers};
 // A business of one is briefing nobody: its slides are its plan.
 const header=soloBuyer(l.answers)?'SPRY  /  YOUR PLAN':'SPRY  /  PRIVATE DECISION BRIEF';
 return leadershipDeck({slides:slideGroups(l.data,l.answers),header},storedZip);
}
