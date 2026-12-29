// The writer's render records (frozen v7 design PD20, PD49, PD85; coordinator scope add 1): what the founder digest
// (server/blueprint-founder-digest.mjs, P5) reads from export_json.render_records. Code builds every record from the
// draft it seals, at the check that binds the publication (server/automation.mjs checkOnce), so a record always belongs
// to that exact draft. Nothing here is model-written and nothing here is shown to the buyer.
//  - legal_lines and money_rows are read from what the renderer PRINTS (server/blueprint-html.mjs, both volumes), never
//    from what the plan meant to print: a notice or line set the template drops is a missing line, and Money rows the
//    template does not print count 0 (the digest then refuses one-click, as it must).
//  - A record that cannot be built is recorded as unread with a flag, never left out quietly or filled with a pass.
import {MONEY_SOURCE} from './blueprint-consistency.mjs';
import {blueprintVolumes} from './blueprint-html.mjs';
import {printedNoticeFindings,localCodeTrade,healthWordsFor,HEALTH_EDITION,NOTICE_IDS} from './blueprint-notices.mjs';
import {pinnedSetsFor} from './line-sets.mjs';
import {healthSignal} from '../assets/intake-v2.js';
import {PACKS} from './packs.mjs';
import {cardPackId,CARD} from './card-parts.mjs';
import {numberFindings} from './blueprint-prose.mjs';
import {factsFindings} from './plan-facts.mjs';
import {moneyKeep} from './money-keep.mjs';
import {pageOneFigures,newToolsFromSections} from './assessment-financial.mjs';
import {personalIds} from './blueprint-lanes.mjs';
import {buyerFamily,UNPLANNED} from './assessment-structure.mjs';
import {buyerState} from './us-state.mjs';

// The bound export is capped at 200,000 bytes (supabase/assessment-auto-publication.sql): the figure list is bounded so the
// records never push a full Blueprint past it (the digest traces every figure itself beyond these).
export const FIGURES_MAX=200;
export const RENDER_RECORD_KEYS=Object.freeze(['flags','contradictions','held','asks_heard','legal_lines','legal_calls','money_rows','trade','calls_used','figure_sources','page_one']);
const str=v=>typeof v==='string'?v.trim():'';
const arr=v=>Array.isArray(v)?v:[];
const v2=answers=>answers?.v2&&typeof answers.v2==='object'?answers.v2:{};
const key=f=>str(f?.section)+'\u0000'+str(f?.issue);
const decode=s=>s.replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
// The text a reader sees in one rendered volume: tags out, entities decoded, layout whitespace kept as spaces.
export const shownText=html=>decode(String(html||'').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<wbr>/g,'').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ');

// Every leaf of the buyer's answers as [path, number] for the figure sources (the same walk the digest makes).
function answerNumbers(value,path='',out=[],depth=0){
 if(depth>5||out.length>4000)return out;
 if(typeof value==='number'&&Number.isFinite(value))out.push([path,value]);
 else if(typeof value==='string'&&/^\$?\d[\d,]*(?:\.\d+)?$/.test(value.trim()))out.push([path,Number(value.replace(/[$,]/g,''))]);
 else if(Array.isArray(value))value.forEach((x,i)=>answerNumbers(x,`${path}[${i}]`,out,depth+1));
 else if(value&&typeof value==='object')for(const [k,x] of Object.entries(value))if(k!=='v2'||!path)answerNumbers(x,path?`${path}.${k}`:k,out,depth+1);
 return out;
}
const MONEY=new RegExp(MONEY_SOURCE,'g');
// figure_sources: each dollar figure the model wrote, with the answer field that holds it ({where, figure, field}), in
// the digest's own `where` form. A figure no field holds is left to the digest to flag (it traces every figure itself);
// a figure numberFindings refused is recorded in held, so it is never claimed as sourced here.
function figureSources(sections,answers,refused){
 const nums=answerNumbers(answers),out=[],bad=new Set(refused.map(f=>f.section));
 for(const [heading,rows] of Object.entries(sections||{}))arr(rows).forEach((row,i)=>{
  if(bad.has(heading))return;
  for(const [field,value] of Object.entries(row&&typeof row==='object'?row:{})){
   if(typeof value!=='string')continue;
   for(const m of value.matchAll(MONEY)){const k=/[kK]/.test(m[2]||'')?1e3:/[mM]/.test(m[2]||'')?1e6:1,n=Number(m[1].replaceAll(',',''))*k;
    const hit=nums.find(([,x])=>x===n);
    if(hit)out.push({where:`${heading} › ${str(row?.workflow_id)||str(row?.venture)||'row '+(i+1)} › ${field}`,figure:m[0].trim(),field:hit[0]});}
  }
 });
 return out;
}

// Every ask the buyer made (each of their workflow rows) and where it landed: the card that plans it, the ranked rest,
// or not placed in this draft (which the digest shows; a dropped ask is never silent).
function asksHeard(sections,answers){
 const cards=arr(sections?.[CARD]),inv=arr(sections?.['Workflow inventory']),rest=arr(sections?.[UNPLANNED]);
 const same=(a,b)=>str(a).toLowerCase()===str(b).toLowerCase()&&str(a)!=='';
 return arr(v2(answers).wf).filter(w=>str(w?.name)).map(w=>{
  const c=cards.findIndex(x=>str(x?.intake_workflow)===str(w.id));
  if(c>=0)return {ask:str(w.name).slice(0,120),landed:'Card '+(c+1)};
  const named=inv.find(r=>same(r?.name,w.name));
  if(named&&rest.some(r=>r?.workflow_id===named.workflow_id))return {ask:str(w.name).slice(0,120),landed:'The ranked rest'};
  if(named)return {ask:str(w.name).slice(0,120),landed:'Workflow inventory ('+str(named.workflow_id)+')'};
  return {ask:str(w.name).slice(0,120),landed:'not placed in this draft'};
 });
}

// The line sets this buyer's plan should print: the notices for everyone, the pack's A3 sets, and the sets the trade
// normaliser switched on that A3 allows. fired: how many of each set's lines the rendered volumes print.
export function legalLines(text,answers,trade,edition=HEALTH_EDITION){
 // Expected = the sets the Workbook prints for this order (line-sets.mjs pinnedSetsFor, the same call the renderer makes).
 const pack=PACKS[cardPackId(answers)]||PACKS.other,n=trade?.normaliser&&typeof trade.normaliser==='object'?trade.normaliser:{};
 const groups=pinnedSetsFor(pack,{normaliserSets:arr(n.line_sets),safetyFlag:n.safety_flag===true,hipaaTick:pack.lane!=='personal'&&healthSignal(answers?.v2),state:buyerState(answers)});
 const expected=['notices',...groups.map(g=>g.set)];
 const fired={};
 if(text===null)return {fired,expected};
 const missing=new Set(printedNoticeFindings(text,{household:buyerFamily(answers)==='personal',localCodeOnly:localCodeTrade(answers),healthWords:healthWordsFor(answers,edition)}).filter(f=>f.issue.endsWith('missing or altered')).map(f=>f.id));
 fired.notices=NOTICE_IDS.filter(id=>!missing.has(id)).length;
 const squash=s=>s.replace(/\s+/g,' ').trim(),flat=squash(text);
 for(const g of groups)fired[g.set]=g.lines.filter(t=>flat.includes(squash(t))).length;
 return {fired,expected};
}

// The legal lines as the Blueprint prints TODAY (the founder digest, 20 Dec 2026): a record sealed before the pinned sets
// were wired says they never fired, though the volumes she approves now print them. null when the volumes cannot render.
export function printedLegalLines(candidate){
 const ex=candidate?.export_json&&typeof candidate.export_json==='object'?candidate.export_json:{},answers=candidate?.intake&&typeof candidate.intake==='object'?candidate.intake:{};
 try{const vol=blueprintVolumes({...ex,report:candidate?.report},{answers});return legalLines(shownText(vol.blueprint.html)+' '+shownText(vol.workbook.html),answers,ex.render_records?.trade||null,ex.wording_edition||1);}
 catch{return null;}
}

// The trade step's record, only when the trade step ran for this order (the digest flags a missing one).
function tradeRecord(answers,research){
 const t=v2(answers).trade;if(!t||typeof t!=='object')return null;
 const blocks=Object.values(t.blocks&&typeof t.blocks==='object'?t.blocks:{});
 const asked=blocks.reduce((n,b)=>n+Object.keys(b?.answers||{}).filter(k=>!k.endsWith('_other')).length,0);
 const admitted={};for(const r of arr(research?.rows))admitted[r.kind]=(admitted[r.kind]||0)+1;
 const dates=arr(research?.rows).map(r=>str(r?.as_of)).filter(Boolean).sort();
 return {c1b_line:str(v2(answers).c1b_line),normaliser:t.normaliser&&typeof t.normaliser==='object'?t.normaliser:{},inserted:t.inserted&&typeof t.inserted==='object'?t.inserted:{},
  questions:{asked,answered:asked,refused:[]},
  research:{ran:research?.ran===true,admitted,oldest_as_of:dates[0]||null,refused:arr(research?.refused).map(r=>({row:str(r?.claim||r?.row).slice(0,160),reason:str(r?.reason)}))},
  legal_calls:[]};
}

function pageOne(answers,sections){
 const fig=pageOneFigures(answers,sections);if(!fig)return null;
 const top=arr(fig.top).map(t=>t.name||t.id).filter(Boolean).join(', ');
 return [`${fig.hours_month} hours a month back`,fig.value_month_usd>0?`worth about $${fig.value_month_usd.toLocaleString('en-US')} a month at the buyer's own figures`:null,top?`first workflows: ${top}`:null].filter(Boolean).join('; ');
}

// ex: the publication export being sealed (sections, card/growth/sponsor frames, evidence, financial_model).
// structure: structureFindings(...) for this draft; frames: frameFindings(ex); callsUsed: the job's model calls so far,
// counting the check that seals this export; research: the trade research result ({ran, rows, refused}) or null;
// facts: the writer's input (the facts sheet numberFindings reads figures against).
export function renderRecords({answers={},ex={},report='',structure={findings:[],warnings:[]},frames=[],callsUsed=null,research=null,today,facts=[]}={}){
 const sections=ex.sections||{},flags=[],held=[];
 for(const w of arr(structure.warnings))flags.push({section:'Blueprint',kind:'warning',text:str(w)});
 // Contradictions: a section against the facts sheet (calendar dates, evidence IDs, the arithmetic shown).
 const sheet=factsFindings(sections,{evidence:arr(ex.evidence),today}),factKeys=new Set(sheet.map(key));
 const contradictions=sheet.map(f=>({where:str(f.section),a:str(f.issue),b:'the facts sheet (plan dates, evidence and the figures shown)'}));
 for(const f of [...arr(structure.findings),...arr(frames)])if(!factKeys.has(key(f)))held.push({section:str(f.section),text:str(f.issue)});
 const numbers=numberFindings(sections,{facts});
 let text=null;
 try{const vol=blueprintVolumes({...ex,report},{answers});text=shownText(vol.blueprint.html)+' '+shownText(vol.workbook.html);}
 catch(e){flags.push({section:'Render',kind:'render',text:'The volumes could not be rendered to read the printed lines back: '+String(e?.message||e).slice(0,160)});}
 const trade=tradeRecord(answers,research);
 if(trade&&!trade.research.ran)flags.push({section:'Trade',kind:'research',text:'The trade research did not run for this order; the plan carries no dated research rows.'});
 let money=null;
 try{const fam=buyerFamily(answers),mine=fam==='combined'?personalIds(sections):null;
  // Figure A (PD127) comes from this publication's own priced, evidence-cited monthly costs, never an empty list.
  const new_tools=newToolsFromSections(sections,id=>fam==='individual'||mine?.has(id)?'personal':'business');
  const m=moneyKeep({answers:v2(answers),pack:cardPackId(answers),new_tools}),printed=text===null?[]:m.rows.filter(r=>str(r.what)&&text.includes(str(r.what).replace(/\s+/g,' ')));
  money={printed:printed.length,from_buyer:printed.filter(r=>r.figure_usd_year!==null).length,new_spend:Object.fromEntries(Object.entries(m.lanes).map(([k,l])=>[k,l.A])),new_tools:new_tools.length};}
 catch(e){flags.push({section:'Money you can keep',kind:'money',text:'The Money rows could not be built: '+String(e?.message||e).slice(0,160)});}
 let page=null;try{page=pageOne(answers,sections);}catch{page=null;}
 return {
  flags,contradictions,held,
  asks_heard:asksHeard(sections,answers),
  legal_lines:legalLines(text,answers,trade,ex.wording_edition||1),
  legal_calls:[],
  money_rows:money,
  trade,
  calls_used:Number.isSafeInteger(callsUsed)&&callsUsed>=0?callsUsed:null,
  figure_sources:figureSources(sections,answers,numbers).slice(0,FIGURES_MAX),
  page_one:page
 };
}
