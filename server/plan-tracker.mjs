// The plan tracker and the leadership slides (frozen v7 design PD87, PD153), built by code from the verified publication:
// no model call, no money model. The tracker has one row per workflow (full and ranked) and a "Waiting on others" sheet;
// the slides are sections of editable slides for business buyers only. Combined buyers get each per lane
// (blueprint-lanes.mjs). A business of one (soloBuyer, from the intake) reads them as its own: no owner or "who" column,
// no leadership briefing header.
import {buyerFamily} from './assessment-structure.mjs';
import {laneData,laneAnswers,isCombined} from './blueprint-lanes.mjs';
import {xlsxPackage,storedZip} from './assessment-exports.mjs';
import {leadershipDeck,sentences} from './assessment-leadership-deck.mjs';
import {cardFrames} from './card-parts.mjs';
import {line} from './line-sets.mjs';
import {soloBuyer} from './buyer-voice.mjs';
import {legalGateIn,legalGateScope} from './decided-fills.mjs';
import {offerCopy} from './blueprint-html.mjs';
import {IMPLEMENTATION_TOTAL_CENTS,usd as usdCents} from './prices.mjs';
import {citeIds} from '../assets/blueprint-view.js';
import {need} from './funnel.mjs';
import {oneCheckRows,planDates} from './plan-facts.mjs';
import {pageOneFor,pageOneTiles} from './blueprint-plan.mjs';
import {enteredName} from './assessment-financial.mjs';
import {plainDate} from '../assets/blueprint-view.js';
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
 const said=when?`${when[0].toUpperCase()}${when.slice(1)} (week ${week})`:`Week ${week}`;
 // A workflow that waits on counsel, or whose AI step does, never prints a bare go-live date.
 const scope=legalGateScope(effort);
 return scope==='ai_step'?`${said}; the AI step only with counsel's written answer in hand`:scope?`${said}, only with counsel's written answer in hand`:said;
}
// "What it waits on": one row per workflow, never the same wait twice. A later roadmap wait already said in an earlier
// column is left out, and so is a column that only says none.
const NOTHING=/^(none|n\/a|no)$/i;
const plain=v=>str(v).toLowerCase().replace(/[.;:,]+$/,'');
// The writer's own gate notation ("W1 window 30 exit gate met"). A workflow's own earlier check is not a wait on
// anyone; anywhere else it is said in words.
const GATE=/\b(W\d+) window (30|60|90) (?:exit )?gate (?:is )?(?:met|passed)\b/gi;
export const plainGates=text=>String(text??'').replace(GATE,(m,id,day,at,all)=>`${at===0||/[.!?]\s+$/.test(all.slice(0,at))?'The':'the'} Day ${day} check for ${id} has passed`);
const otherWaits=(v,id)=>{const t=str(v).replace(GATE,(m,w)=>w===id?'':m).replace(/^[\s.;,]+|\band\s*(?=[.;,]|$)/g,'').trim();return /[a-z0-9]/i.test(t)?plainGates(t):'';};
function waits(opp,road,id){
 const said=[],fresh=raw=>{const v=otherWaits(raw,id),t=plain(v);if(!t||NOTHING.test(t)||said.some(x=>x.includes(t)))return '';said.push(t);return v;};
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
 // A sheet with a header and no rows reads as broken: it says so instead.
 if(waiting.length===1)waiting.push(['Nothing: your plan lists no wait for any workflow.','','','','','']);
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
// The leadership slides (PD87, redrawn 27 Dec 2026): a deck a person can show, not the plan's paragraphs on a wall. Figures
// as cards, comparisons as tables, one slide of actions per workflow for the first 30 days, and the build offer to close
// for every buyer. Business buyers only; a combined buyer's slides are the business lane only. The deck
// (assessment-leadership-deck.mjs) breaks a long block onto a continuation slide; nothing is cut or capped.
const ABBREVIATION=/\b(Jr|Sr|St|Dr|Mr|Mrs|Ms|vs|No|Inc|Co|e\.g|i\.e)\.$/;
// Prose as separate points: the plan's own paragraph and step marks first, then sentences.
const points=text=>String(text??'').split(/[¶¦]/).flatMap(part=>sentences(str(part)).reduce((out,x)=>{
 if(out.length&&ABBREVIATION.test(out.at(-1)))out[out.length-1]+=` ${x}`;else out.push(x);return out;},[])).filter(Boolean);
// The holiday and busy-season sentences code puts ahead of the first workflow's action (plan-facts.mjs writes this one
// shape: "Name, Weekday D Month YYYY (week N): ..."). They date the whole plan, so they get their own place on the slides.
const DATE='[A-Z][a-z]+day \\d{1,2} [A-Z][a-z]+ \\d{4}';
const CALENDAR=new RegExp(`^\\s*.{2,90}?, ${DATE}(?: to ${DATE})? \\(weeks? [\\d–-]+\\): .*?[.!?](?=\\s+[A-Z]|$)`);
export function splitCalendar(action){
 let rest=str(action);const dates=[];
 for(let m=CALENDAR.exec(rest);m;m=CALENDAR.exec(rest)){dates.push(m[0].trim());rest=rest.slice(m[0].length).trim();}
 return {dates,rest};
}
export function slideGroups(data,answers={}){
 const s=data.sections||{},solo=soloBuyer(answers),alone=oneOwner(data,answers),names=new Map(arr(s['Workflow inventory']).map(r=>[r.workflow_id,str(r.name)]));
 // A slide names a workflow by its plain name; the code is for the spreadsheets.
 const nm=id=>names.get(id)||id,exec=arr(s['Executive summary'])[0]||{};
 const opp=arr(s['Prioritized opportunities']),road=arr(s['30/60/90 roadmap']);
 const frames=new Map((arr(data.card_frames).length?data.card_frames:cardFrames(s,answers,buyerFamily(answers))).map(f=>[f.workflow_id,f]));
 const cards=new Map(arr(s['Workflow card']).map(c=>[c.workflow_id,c]));
 const weeks=new Map(arr(data.decisions?.workflows).map(w=>[w.workflow_id,w.go_live_week]));
 const hours=r=>str(r.hours_week).replace(/\s*(personal|business)$/,'');
 const columns=(head,widths,rows,drop=-1)=>{const keep=v=>v.filter((_,i)=>i!==drop),all=widths.reduce((a,w)=>a+w,0),left=keep(widths).reduce((a,w)=>a+w,0);
  return {table:{head:keep(head),widths:keep(widths).map(w=>w*all/left),rows:rows.map(keep)}};};
 const groups=[],add=(title,blocks,more)=>groups.push({title,blocks,...more});
 const memo=arr(s['Sponsor memo'])[0];
 if(memo&&str(memo.metric_case)){add('The metric this plan moves',[{bullets:points(memo.metric_case)}]);add('The memo to your sponsor',[{bullets:points(memo.memo)}]);}
 const price=usdCents(IMPLEMENTATION_TOTAL_CENTS),monday=points(exec.first_monday);
 add('Your plan on one page',[
  {cards:opp.map(r=>({big:hours(r),small:`hours back a week${weeks.get(r.workflow_id)?` · live in week ${weeks.get(r.workflow_id)}`:''}`,text:nm(r.workflow_id)}))},
  ...(monday.length?[{callout:{label:'First Monday',text:monday.join(' ')}}]:[])],{foot:`Want it built with you? The SPRY AI Transformation is ${price}. Details on the last slide.`});
 add('What changes',[{bullets:points(exec.strategy)}]);
 add('Plan at a glance',[columns(['Workflow','Owner','Hours a week','Goes live','Number to watch'],[3.0,1.7,0.9,2.4,4.0],
  opp.map(r=>[nm(r.workflow_id),str(r.owner),hours(r),goLive(r,weeks.get(r.workflow_id))||'Set before go-live',str(cards.get(r.workflow_id)?.one_number)||'Set in step 6']),alone?1:-1),
  ...opp.filter(r=>legalGateIn(r.effort)).map(r=>({callout:{label:nm(r.workflow_id),text:legalGateIn(r.effort)}}))]);
 // One yes for every workflow is said once, above the checks; different ones get their own column.
 const yes=opp.map(r=>str(frames.get(r.workflow_id)?.approval?.line)||'Approval point set before go-live');
 const checks=new Map(arr(s['Security and permissions']).map(r=>[r.workflow_id,str(r.human_review||r.permission)]));
 const one=new Set(yes).size===1;
 add(solo?'Your yes comes first':'Who says yes',[
  ...(one?[{callout:{label:'On every workflow',text:points(yes[0]).join(' ')}}]:[]),
  columns(['Workflow',solo?'Your yes':'Yes needed','What is checked'],one?[3.2,0,8.8]:[2.8,4.2,5],opp.map((r,i)=>[nm(r.workflow_id),yes[i],checks.get(r.workflow_id)||'']),one?1:-1)]);
 // The first 30 days: what to do, one workflow to a slide, with what is true at the check under it.
 const month=road.filter(r=>str(r.window)==='30').map(r=>({id:r.workflow_id,...splitCalendar(r.action),gate:points(r.exit_gate)}));
 // A gate sentence every workflow shares is said once, unless that would leave one with no gate of its own.
 let shared=month.length>1?month[0].gate.filter(x=>month.every(m=>m.gate.includes(x))):[];
 if(month.some(m=>m.gate.every(x=>shared.includes(x))))shared=[];
 const dates=month.flatMap(m=>m.dates);
 if(dates.length||shared.length)add('First 30 days: dates that shape them',[
  {bullets:dates},
  ...(shared.length?[{callout:{label:'Every workflow, by the day 30 check',text:shared}}]:[])]);
 for(const m of month){const gate=m.gate.filter(x=>!shared.includes(x));
  add(`First 30 days: ${nm(m.id)}`,[{bullets:points(m.rest)},...(gate.length?[{callout:{label:'Done at the day 30 check',text:gate.join(' ')}}]:[])]);}
 // Day 60 and day 90 are checks, side by side, so a date never sits under the other one's heading.
 const at=(id,w)=>road.filter(r=>r.workflow_id===id&&str(r.window)===w).map(r=>str(r.exit_gate)||str(r.action)).join(' ');
 const later=[...new Set(road.filter(r=>str(r.window)!=='30').map(r=>r.workflow_id))];
 // The check date every row opens with is said once: in that column's heading, or above the table when it also says
 // why the date moved and would turn the heading into a paragraph.
 const column=w=>{const cells=later.map(id=>at(id,w)),first=sentences(cells[0]||'')[0]||'',date=/^Checked on (.+)\.$/.exec(first);
  if(!date||!cells.every(c=>c.startsWith(first)&&c.length>first.length))return {head:`By day ${w}`,cells,note:''};
  const long=date[1].length>40;
  return {head:long?`By day ${w}`:`By day ${w} (checked ${date[1]})`,cells:cells.map(c=>c.slice(first.length).trim()),note:long?`Day ${w}: checked ${date[1]}.`:''};};
 const together=oneCheckRows(road).filter(r=>str(r.window)==='60 and 90');
 if(later.length&&later.every(id=>together.some(r=>r.workflow_id===id))){
  const cells=later.map(id=>together.filter(r=>r.workflow_id===id).map(r=>str(r.exit_gate)||str(r.action)).join(' ')),first=sentences(cells[0])[0];
  add('Done by day 60 and day 90',[{callout:{label:'When this is checked',text:first}},columns(['Workflow','What must be true'],[2.6,9.4],later.map((id,i)=>[nm(id),cells[i].replace(first,'').trim()]))]);
 }else if(later.length){const sixty=column('60'),ninety=column('90');
  const when=[sixty.note,ninety.note].filter(Boolean);
  add('Done by day 60 and day 90',[...(when.length?[{callout:{label:'When these are checked',text:when}}]:[]),columns(['Workflow',sixty.head,ninety.head],[2.6,4.7,4.7],later.map((id,i)=>[nm(id),sixty.cells[i],ninety.cells[i]]))]);}
 const moves=arr(s['Growth moves']);
 if(moves.length)add('Growth moves',[columns(['Move','Why it pays','Number to watch'],[2.8,6.6,2.6],moves.map(m=>[str(m.title)||str(m.move_id),str(m.why),str(m.one_number)]))]);
 const skip=arr(s['What we would skip']);
 if(skip.length)add('What we would skip for now',[columns(['Not now','Why'],[4,8],skip.map(r=>[str(r.item),str(r.why)]))]);
 const offer=offerCopy({family:buyerFamily(answers),c1:answers?.v2?.c1});
 add(offer.title,[{bullets:[offer.lead,offer.weeks,offer.fix,offer.fit]},
  {callout:{label:offer.price,text:offer.yes(data.preview===true?'':str(data.blueprint_id))}},{note:line('r4b_cover_line')}]);
 // No evidence code on a slide: it has no source list to point into (spreadsheet cells stay).
 const coded=[...names].filter(([id,name])=>/^W\d+$/.test(String(id))&&name);
 const plain=v=>coded.reduce((text,[id,name])=>text.replaceAll(`${id} — ${name}`,()=>name).replaceAll(`${name} (${id})`,()=>name).replace(new RegExp(`(?<![\\w-])${id}(?![\\w-])`,'g'),()=>name),v);
 const clean=v=>typeof v==='string'?plain(citeIds(v,new Map())):Array.isArray(v)?v.map(clean):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='widths'?x:clean(x)])):v;
 const empty=b=>Array.isArray(b.bullets)&&!b.bullets.length||b.table&&!b.table.rows.length||b.cards&&!b.cards.length;
 return clean(groups.map(g=>({...g,blocks:g.blocks.filter(b=>!empty(b))})).filter(g=>g.blocks.length));
}
// The cover's facts, each one already in the report: the name the buyer gave, the months the 90 days run, the date it was
// published and the first figure of page one. Nothing is summed or worked out here.
function coverFacts(data,answers,preparedFor){
 const published=data.published_at||'',day=planDates(published.slice(0,10));
 const month=t=>new Date(t).toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
 const from=day&&month(day.day(1)),to=day&&month(day.day(90));
 const figure=pageOneTiles(pageOneFor(answers,data.sections,{now:Date.parse(published),edition:data.wording_edition||1}))[0];
 return {name:str(preparedFor).trim()||str(data.prepared_for).trim()||enteredName(answers),
  period:!day?'AI plan':from===to?`AI plan: ${from}`:`AI plan: ${from} to ${to}`,
  published:plainDate(published)?`Published ${plainDate(published)}`:'',
  id:data.preview!==true&&data.blueprint_id?`Blueprint ID ${data.blueprint_id}`:'',
  // The tile text says it by itself; with the tile label in front the line read "Hours back: 4.8 h a week back".
  figure:figure?.text||''};
}
export function leadershipSlidesFile(data,answers={},{preparedFor=''}={}){
 need(buyerFamily(answers)!=='personal',409,'Leadership slides are for business buyers.');
 const l=isCombined(answers)?laneOf(data,answers,'business'):{data,answers};
 // A business of one is briefing nobody: its slides are its plan.
 const header=soloBuyer(l.answers)?'SPRY  /  YOUR PLAN':'SPRY  /  PRIVATE DECISION BRIEF';
 return leadershipDeck({slides:slideGroups(l.data,l.answers),header,cover:coverFacts(l.data,l.answers,preparedFor)},storedZip);
}
