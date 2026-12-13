// The plan tracker and the leadership slides (frozen v7 design PD87, PD153), built by code from the verified publication:
// no model call, no money model. The tracker has one row per workflow (full and ranked) and a "Waiting on others" sheet;
// the slides are 8 to 10 editable slides for business buyers only. Combined buyers get each per lane (blueprint-lanes.mjs).
import {buyerFamily} from './assessment-structure.mjs';
import {laneData,laneAnswers,isCombined} from './blueprint-lanes.mjs';
import {xlsxPackage,storedZip} from './assessment-exports.mjs';
import {leadershipDeck} from './assessment-leadership-deck.mjs';
import {cardFrames} from './card-parts.mjs';
import {line} from './line-sets.mjs';
import {need} from './funnel.mjs';
const arr=v=>Array.isArray(v)?v:[];
const str=v=>String(v??'').replace(/\s+/g,' ').trim();
// PD87: no scenarios, payback, ROI or financial model in either file. A TEST reads both against this list.
export const TRACKER_BANS=/\b(payback|ROI|return on investment|scenarios?|conservative|optimistic|financial model|pays for itself)\b/i;
export const TRACKER_FILES=Object.freeze({'':'plan-tracker.xlsx',business:'plan-tracker-business.xlsx',personal:'plan-tracker-personal.xlsx'});
const laneOf=(data,answers,lane)=>lane?{data:laneData(data,lane),answers:laneAnswers(answers,lane)}:{data,answers};
export function trackerRows(data,answers={}){
 const s=data.sections||{},household=buyerFamily(answers)==='personal';
 const names=new Map(arr(s['Workflow inventory']).map(r=>[r.workflow_id,str(r.name)]));
 const tools=new Map(arr(s['Workflow inventory']).map(r=>[r.workflow_id,str(r.tools)]));
 const frames=new Map((arr(data.card_frames).length?data.card_frames:cardFrames(s,answers,buyerFamily(answers))).map(f=>[f.workflow_id,f]));
 const gates=new Map(arr(s['Automation inventory']).map(r=>[r.workflow_id,str(r.human_gate)]));
 const cards=new Map(arr(s['Workflow card']).map(c=>[c.workflow_id,c]));
 const head=['Rank','Workflow','Hours back each week',household?'Check before it acts':'Approval point',household?'Who':'Owner role','Go-live date','Status','Dashboard metric','Source report','Refresh'];
 const opp=arr(s['Prioritized opportunities']).slice().sort((a,b)=>Number(a.priority)-Number(b.priority));
 const rows=opp.map((r,i)=>{const id=r.workflow_id,f=frames.get(id),c=cards.get(id);
  return [i+1,`${id} — ${names.get(id)||id}`,str(r.hours_week).replace(/\s*personal$/,''),str(f?.approval?.line)||gates.get(id)||'Set before go-live',str(r.owner)||'Set before go-live','','Not started',str(c?.one_number)||'Set in step 6',tools.get(id)||'Set in step 6',str(c?.rhythm)||'Daily'];});
 const ranked=arr(s['Workflows we ranked but did not plan in detail']).map((r,i)=>[opp.length+i+1,str(r.name),'Not planned in this Blueprint','','','','Ranked, not planned','','','']);
 const waiting=[['Workflow','What it waits on','Who switches it on','Status']];
 for(const r of opp)if(str(r.dependency)&&!/^(none|n\/a|no)$/i.test(str(r.dependency)))waiting.push([`${r.workflow_id} — ${names.get(r.workflow_id)||''}`,str(r.dependency),str(r.owner)||'Set before go-live','Waiting']);
 for(const r of arr(s['30/60/90 roadmap']))if(str(r.dependency)&&!/^(none|n\/a|no)$/i.test(str(r.dependency)))waiting.push([`${r.workflow_id} — ${names.get(r.workflow_id)||''}`,str(r.dependency),str(r.owner)||'Set before go-live','Waiting']);
 return {plan:[head,...rows,...ranked],waiting};
}
export function planTracker(data,answers={},{lane=''}={}){
 if(lane)need(isCombined(answers),409,'Only a combined buyer has a business and a personal tracker.');
 const l=laneOf(data,answers,lane),{plan,waiting}=trackerRows(l.data,l.answers);
 const read=[['Your plan tracker','How to use it'],['What it is','One row per workflow, in the order to build them. Fill in the go-live date and status as you go.'],['Waiting on others','The second sheet lists what each workflow waits on, and who switches it on.'],['Notice',line('r4b_cover_line')]];
 return xlsxPackage([{name:'Plan',rows:plan,widths:[8,40,16,44,24,14,14,36,30,14]},{name:'Waiting on others',rows:waiting,widths:[40,50,28,14]},{name:'Read me',rows:read,widths:[24,90]}]);
}
// The leadership slides (PD87): from Your plan on one page, the plan at a glance, the dashboard metrics and the sponsor
// edition where one exists. Business buyers only; a combined buyer's slides are the business lane only.
const top=(rows,n)=>rows.slice(0,n);
export function slideGroups(data,answers={}){
 const s=data.sections||{},names=new Map(arr(s['Workflow inventory']).map(r=>[r.workflow_id,str(r.name)]));
 const nm=id=>`${id} — ${names.get(id)||id}`,exec=arr(s['Executive summary'])[0]||{};
 const opp=arr(s['Prioritized opportunities']).slice().sort((a,b)=>Number(a.priority)-Number(b.priority));
 const frames=new Map((arr(data.card_frames).length?data.card_frames:cardFrames(s,answers,buyerFamily(answers))).map(f=>[f.workflow_id,f]));
 const memo=arr(s['Sponsor memo'])[0];
 const groups=[];
 if(memo&&str(memo.metric_case))groups.push({title:'The metric this plan moves',lines:[str(memo.metric_case),str(memo.memo)].filter(Boolean)});
 groups.push({title:'Your plan on one page',lines:[str(exec.outcome),str(exec.strategy),exec.first_monday?`First Monday: ${str(exec.first_monday)}`:''].filter(Boolean)});
 groups.push({title:'Plan at a glance',lines:top(opp,4).map((r,i)=>`${i+1}. ${nm(r.workflow_id)} · owner: ${str(r.owner)} · ${str(r.hours_week)} hours back a week`)});
 groups.push({title:'Who says yes',lines:top(opp,4).map(r=>`${nm(r.workflow_id)}: ${str(frames.get(r.workflow_id)?.approval?.line)||'approval point set before go-live'}`)});
 const road=arr(s['30/60/90 roadmap']);
 groups.push({title:'The first 30 days',lines:top(road.filter(r=>str(r.window)==='30'),4).map(r=>`${nm(r.workflow_id)}: ${str(r.action)}`)});
 groups.push({title:'Days 31 to 90',lines:top(road.filter(r=>str(r.window)!=='30'),4).map(r=>`${nm(r.workflow_id)}: ${str(r.action)}`)});
 groups.push({title:'Your dashboard',lines:top(arr(s['Workflow card']),4).map(c=>`${nm(c.workflow_id)}: ${str(c.one_number)}`)});
 groups.push({title:'Guardrails',lines:top(arr(s['Security and permissions']),4).map(r=>`${nm(r.workflow_id)}: ${str(r.human_review||r.permission)}`)});
 const moves=arr(s['Growth moves']);
 if(moves.length)groups.push({title:'Growth moves',lines:top(moves,4).map(m=>`${str(m.move_id)}: ${str(m.why)}`)});
 groups.push({title:'What we would skip for now',lines:top(arr(s['What we would skip']),5).map(r=>`${str(r.item)}: ${str(r.why)}`)});
 groups.push({title:'Notices',lines:[line('r4b_cover_line')]});
 // One slide per group: items are added while they fit the slide's ten wrapped lines (about 44 characters each);
 // the rest of each list is in the Workbook and the tracker.
 const fit=lines=>{let used=0;return lines.filter((l,i)=>{const n=Math.ceil(l.length/44)||1;if(i&&used+n>10)return false;used+=n;return true;});};
 return groups.map(g=>({...g,lines:fit(g.lines)})).filter(g=>g.lines.length).slice(0,10);
}
export function leadershipSlidesFile(data,answers={}){
 need(buyerFamily(answers)!=='personal',409,'Leadership slides are for business buyers.');
 const l=isCombined(answers)?laneOf(data,answers,'business'):{data,answers};
 // Slides summarise: each shows the top items, and the full detail stays in the Workbook. Text is wrapped, never cut.
 return leadershipDeck({slides:slideGroups(l.data,l.answers),meta:{source_sha256:String(data.report_sha256||'')}},storedZip);
}
