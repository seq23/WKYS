// The Blueprint PDF a buyer receives: laid out like a consulting deliverable from the exact published text.
// Display only. The stored, hashed report, the JSON and the workbook are unchanged. The text is parsed with the same
// reader the buyer's web workspace uses (assets/blueprint-view.js); text that does not fit that shape (decision-packet
// documents, legacy reports) is laid out line by line with the same type, cover, header and footer.
// Standard PDF fonts only (WinAnsi). ActualText keeps the original Unicode of every customer line.
import {REPLY_TO} from './contact.mjs';
import {parseBlueprint,splitApproach,fieldLabel,plainDate,NOT_QUOTED} from '../assets/blueprint-view.js';
import {soloBuyer,buyerSourceCitations,citeDeep} from './buyer-voice.mjs';
import {HANDOFF_FILE} from './assessment-llm-handoff.mjs';
import {pageOneFigures} from './assessment-financial.mjs';
export {soloBuyer,buyerSourceCitations};

// ---- Text encoding (WinAnsi with code-point fallbacks) ----
const enc=new TextEncoder();
const bytes=s=>enc.encode(s);
const join=parts=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;};
const winAnsi=new Map([...`€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ`].map((c,i)=>[c,[128,130,131,132,133,134,135,136,137,138,139,140,142,145,146,147,148,149,150,151,152,153,154,155,156,158,159][i]]));
// Standard Helvetica/Helvetica-Bold WinAnsi advance widths; use the larger width for safe wrapping.
const glyphWidths=[1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,1015,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];
const displayWidth=s=>[...s].reduce((n,c)=>n+(glyphWidths[winAnsi.get(c)??c.codePointAt(0)]??1000),0);
// One shared segmenter: building an ICU segmenter per call cost ~90% of export time (p0-quality child timeout).
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('und',{granularity:'grapheme'}):null;
const graphemes=s=>segmenter?[...segmenter.segment(String(s))].map(x=>x.segment):[...String(s)];
function representable(c){const n=c.codePointAt(0);return (n>=32&&n<=126)||(n>=160&&n<=255)||winAnsi.has(c);}
function pdfDisplay(s){return graphemes(s).map(g=>{const normalized=g.normalize('NFC');return [...normalized].map(c=>{const n=c.codePointAt(0);if(c==='−')return '-';if(representable(c))return c;if(c==='\t')return ' ';return '[U+'+n.toString(16).toUpperCase().padStart(4,'0')+']';}).join('');}).join('');}
function pdfString(s){return '('+[...s].map(c=>{const n=winAnsi.get(c)??c.codePointAt(0);return n>=128?'\\'+n.toString(8).padStart(3,'0'):'()\\'.includes(c)?'\\'+c:c;}).join('')+')';}
// Wrap original code points, accounting for the width of their visible fallback. n is the line width in 1/1000 em.
function wrap(s,n){
 const out=[];
 // A pathological combining-mark cluster can exceed the entire printable width. Split only such clusters.
 const chars=graphemes(s).flatMap(g=>displayWidth(pdfDisplay(g))>n?[...g]:[g]);let offset=0;
 while(offset<chars.length){
  let end=offset,width=0,lastSpace=-1;
  while(end<chars.length){
   const visible=pdfDisplay(chars[end]);
   if(end>offset&&width+displayWidth(visible)>n)break;
   width+=displayWidth(visible);end++;
   if(chars[end-1]===' '||chars[end-1]==='\t')lastSpace=end;
  }
  if(end<chars.length&&lastSpace>offset&&lastSpace-offset>=Math.floor((end-offset)/2))end=lastSpace;
  const raw=chars.slice(offset,end).join('');
  out.push({raw,display:pdfDisplay(raw)});offset=end;
 }
 return out.length?out:[{raw:'',display:''}];
}
function actualText(s){return '<FEFF'+Array.from({length:s.length},(_,i)=>s.charCodeAt(i).toString(16).padStart(4,'0')).join('').toUpperCase()+'>';}
export function unsupportedPdfCodepoints(s){
 return [...new Set(graphemes(s).flatMap(g=>[...g.normalize('NFC')]).filter(c=>!['\n','\r','\t','−'].includes(c)&&!representable(c)).map(c=>'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')))].sort();
}
// What the customer reads (5 Dec 2026 full read of the TEST Blueprints): the delimiters of the server-owned money block
// and the source hashes are audit data (the workbook keeps both), and an evidence ID ("E3") means nothing to a reader.
// Blueprint-shaped text is cited by source number (assets/blueprint-view.js citeSources); other text by the quote alone.
export const PDF_HIDDEN=/^--- (END )?SPRY FINANCIAL MODEL|^(Corroboration )?SHA-256: /;
// A cost field the writer had to leave as Unknown (no vendor price verified) reads to a buyer who typed a budget as if
// nobody listened (paid TEST batch on e064df1). Display only: the stored, hashed text keeps Unknown.
export {NOT_QUOTED};
export const readableCitation=line=>line.replace(/^verification: (E\d+): (.+)$/,'verification: seen on a vendor’s public page: “$2”').replace(/^(setup cost|recurring cost): Unknown(?: pending (?:scope|provider verification))?$/i,'$1: '+NOT_QUOTED);

// ---- Design system (the live site's palette: forest, oat, lime, sage) ----
const C={forest:'0.078 0.145 0.118',oat:'0.965 0.957 0.922',lime:'0.851 0.988 0.627',green:'0.322 0.431 0.263',muted:'0.325 0.384 0.345',line:'0.831 0.847 0.800',ink:'0.125 0.141 0.129',paleLime:'0.945 0.992 0.871',onDark:'0.757 0.824 0.725',warn:'0.65 0.18 0.10'};
const W=612,H=792,M=60,R=552,CW=R-M,TOP=712,BOTTOM=78;
// One line under each section title saying what the section is for. Fixed wording: no claim about how it was made.
const DEKS=Object.freeze({'Current technology':'The tools you use today, and where each one falls short.','Prioritized opportunities':'Where to start, in order, and how you will know it worked.','Architecture':'How the pieces connect, who can reach what, and what happens when something fails.','Cost assumptions':'What each workflow is expected to cost to set up and to run.','Automation inventory':'What runs by itself, what waits for a person, and the fallback.','Security and permissions':'What data is involved, who may see it, and how long it is kept.','30/60/90 roadmap':'What happens in each of the first three months, and the gate that closes each one.','Three quick wins':'Three small, early actions and how to check each one.','Implementation options':'The options side by side, and the one recommended.','Workflow inventory':'Each workflow in scope: what starts it, what goes in and what comes out.','AI workforce blueprint':'Each AI role: its duties, its limits and who supervises it.','Technology alternatives':'Other tools that could do the job, and the tradeoffs.','Financial scenarios':'Three scenarios built only from the figures in your intake. Estimates, not guaranteed savings.','Build specifications':'Build steps, acceptance checks and how to roll back.','Personalized prompt library':'Prompts written for your workflows, with what each may see and how to check its output.','Learning curriculum':'The skills your team needs, with an exercise for each.','Ownership transfer':'What you will own, who holds it, and how access is removed.','Acceptance and rollback':'The tests that decide whether it works, and how to undo it if it does not.'});
// A one-person buyer (soloBuyer: their own intake) reads "you", never "your team" (buyer read, 6 Dec 2026).
const SOLO_DEKS=Object.freeze({'Learning curriculum':'The skills you need, with an exercise for each.'});
const dekFor=(h,solo)=>(solo&&SOLO_DEKS[h])||DEKS[h];
const TITLE_FIELDS=['name','role','skill','asset','tool','option','system','purpose','alternative','action'];
const PLAIN_DATE=/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$/;
export {plainDate};
const money=c=>'$'+Math.round(c/100).toLocaleString('en-US');
const n1=v=>v.toFixed(1).replace(/\.0$/,'');
const sentences=s=>s.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/).map(x=>x.trim()).filter(Boolean);
const f2=v=>Number(v.toFixed(2));

// ---- Page layout engine ----
class Layout{
 constructor(){this.pages=[];this.page=null;this.y=TOP;this.section='';this.boxes=[];this.open=[];this.later=[];}
 newPage(kind='body'){
  for(const b of this.open){b.segs.push({page:this.page,index:b.index,top:b.top,bottom:this.y-b.pad/2});}
  this.page={cmds:[],kind,running:this.section};this.pages.push(this.page);this.y=TOP;
  for(const b of this.open){b.index=0;b.top=TOP+b.pad;}
 }
 get pageNo(){return this.pages.length;}
 add(c){this.page.cmds.push(c);}
 need(h){if(this.y-h<BOTTOM)this.newPage();}
 // Text: s is a raw string or a wrapped segment; customer text keeps its original Unicode as ActualText.
 text(x,y,s,{font='F1',size=10,color=C.ink,spacing=0,actual=true}={}){
  const seg=typeof s==='string'?{raw:s,display:pdfDisplay(s)}:s;
  const t=`BT /${font} ${size} Tf ${spacing} Tc ${color} rg ${f2(x)} ${f2(y)} Td ${pdfString(seg.display)} Tj ET`;
  this.add(actual?`/Span << /ActualText ${actualText(seg.raw)} >> BDC ${t} EMC`:t);
 }
 width(s,size,spacing=0){return displayWidth(pdfDisplay(s))*size/1000+spacing*Math.max(0,[...s].length-1);}
 rect(x,y,w,h,color){this.add(`${color} rg ${f2(x)} ${f2(y)} ${f2(w)} ${f2(h)} re f`);}
 rule(x1,y,x2,color=C.line,w=0.5){this.add(`${w} w ${color} RG ${f2(x1)} ${f2(y)} m ${f2(x2)} ${f2(y)} l S`);}
 circle(cx,cy,r,color){const k=0.5523*r;this.add(`${color} rg ${f2(cx+r)} ${f2(cy)} m ${f2(cx+r)} ${f2(cy+k)} ${f2(cx+k)} ${f2(cy+r)} ${f2(cx)} ${f2(cy+r)} c ${f2(cx-k)} ${f2(cy+r)} ${f2(cx-r)} ${f2(cy+k)} ${f2(cx-r)} ${f2(cy)} c ${f2(cx-r)} ${f2(cy-k)} ${f2(cx-k)} ${f2(cy-r)} ${f2(cx)} ${f2(cy-r)} c ${f2(cx+k)} ${f2(cy-r)} ${f2(cx+r)} ${f2(cy-k)} ${f2(cx+r)} ${f2(cy)} c f`);}
 lines(s,width,size){return wrap(s,Math.floor(width*1000/size));}
 // A paragraph that may run across pages.
 para(s,{x=M,width=CW,size=10,leading=size*1.45,font='F1',color=C.ink,actual=true}={}){
  for(const seg of this.lines(s,width,size)){this.need(leading);this.text(x,this.y-size,seg,{font,size,color,actual});this.y-=leading;}
 }
 caps(x,y,s,{size=7.5,color=C.green,spacing=1.1}={}){this.text(x,y,s.toUpperCase(),{font:'F2',size,color,spacing,actual:false});}
 // A tinted panel behind whatever fn draws; split cleanly across pages.
 panel(fn,{fill=C.oat,pad=14,bar=null}={}){
  const b={index:this.page.cmds.length,top:this.y,pad,segs:[],fill,bar};this.open.push(b);this.y-=pad;
  fn(pad);this.y-=pad*0.6;this.open.pop();b.segs.push({page:this.page,index:b.index,top:b.top,bottom:this.y});this.boxes.push(b);this.y-=10;
 }
 finishPanels(){
  const inserts=[];for(const b of this.boxes)for(const s of b.segs)inserts.push({...s,fill:b.fill,bar:b.bar});
  inserts.sort((a,b)=>b.index-a.index);
  for(const s of inserts){const h=s.top-s.bottom;if(h<=1)continue;const cmds=[`${s.fill} rg ${M} ${f2(s.bottom)} ${CW} ${f2(h)} re f`];if(s.bar)cmds.push(`${s.bar} rg ${M} ${f2(s.bottom)} 3 ${f2(h)} re f`);s.page.cmds.splice(s.index,0,...cmds);}
 }
}

// ---- Blocks ----
function sectionOpen(L,title,{eyebrow,dek,contents,entry=title}={}){
 L.need(150);if(L.y<TOP-4)L.y-=18;
 if(L.y<TOP-4){L.rule(M,L.y+8,R,C.line,0.6);}
 // The running head names the section the page belongs to: one that opens near the top, below only a short tail of the
 // section before (partBreak's tail), takes the page (the sample's page 33 held three handoff lines, then the sources).
 L.section=title;if(L.y>=TOP-TAIL)L.page.running=title;
 if(contents)contents.push({title:entry,eyebrow:eyebrow||'',page:L.pageNo});
 if(eyebrow){L.caps(M,L.y-8,eyebrow);L.y-=20;}
 L.para(title,{size:24,leading:29,color:C.forest});
 if(dek){L.y-=2;L.para(dek,{size:12.5,leading:17,font:'F3',color:C.muted});}
 L.y-=14;
}
// Greedy wrap between words only (wrap() may split a long word to fill a line, which a label must never do).
function wordLines(L,s,width,size){const out=[];let cur='';for(const w of s.split(/\s+/).filter(Boolean)){const next=cur?cur+' '+w:w;if(cur&&L.width(next,size)>width){out.push(cur);cur=w;}else cur=next;}if(cur||!out.length)out.push(cur);return out.map(raw=>({raw,display:pdfDisplay(raw)}));}
// Label column + value column, as in a consulting specification table.
const LABEL_W=118,GUTTER=14;
const SOLO_LABELS=Object.freeze({'Team roles':'Roles'});
function row(L,label,value,{x=M,width=CW}={}){
 if(L.solo&&SOLO_LABELS[label])label=SOLO_LABELS[label];
 const vx=x+LABEL_W+GUTTER,vw=width-LABEL_W-GUTTER,size=9.6,leading=13.6;
 const items=listItems(value);
 // Labels wrap only between words: a word wider than the column shrinks the label type ("CUSTOMER DEPENDENCIE S", buyer
 // read 6 Dec 2026). Measured at 8.4 for 7.4 caps with 0.7 letter spacing.
 const text=label.toUpperCase().replace(/\s*\/\s*/g,' / '),widest=Math.max(...text.split(/\s+/).map(w=>L.width(w,8.4))),k=Math.min(1,(LABEL_W-4)/widest);
 const labelSegs=wordLines(L,text,LABEL_W-4,8.4*k),labelSize=7.4*k;
 const first=items?L.lines(items[0],vw-16,size):L.lines(value,vw,size);
 L.need(Math.max(labelSegs.length*11,Math.min(first.length,3)*leading)+8);
 const top=L.y,startPage=L.page;labelSegs.forEach((s,i)=>L.caps(x,top-8.5-i*11,s.display,{size:labelSize,color:C.muted,spacing:0.7*k}));
 if(items){items.forEach((it,i)=>{const segs=L.lines(it,vw-16,size);segs.forEach((s,j)=>{L.need(leading);if(j===0)L.text(vx,L.y-size,String(i+1)+'.',{font:'F2',size,color:C.green,actual:false});L.text(vx+16,L.y-size,s,{size});L.y-=leading;});L.y-=2;});}
 else for(const s of first){L.need(leading);L.text(vx,L.y-size,s,{size});L.y-=leading;}
 // A value that ran onto the next page ends where it ends; the label height only counts on the page it started.
 if(L.page===startPage)L.y=Math.min(L.y,top-labelSegs.length*11-2);L.y-=5;L.rule(x,L.y+1,x+width,C.line,0.4);L.y-=6;
}
// "1. Do this. 2. Then that." becomes a numbered list; anything else stays prose.
function listItems(v){const marks=[...v.matchAll(/(?:^|\s)(\d{1,2})[.)]\s+/g)];if(marks.length<2||marks[0].index!==0||marks.some((m,i)=>Number(m[1])!==i+1))return null;return marks.map((m,i)=>v.slice(m.index+m[0].length,i+1<marks.length?marks[i+1].index:v.length).trim());}
function options(L,value,label='Options considered'){
 const opts=splitApproach(value);if(!opts)return false;
 L.need(40);L.caps(M,L.y-8.5,label.replace(/\s*\/\s*/g,' / '),{size:7.4,color:C.muted,spacing:0.7});L.y-=18;
 for(const o of opts){
  const draw=pad=>{const x=M+(o.recommended?pad:0),w=CW-(o.recommended?pad*2:0);L.need(28);L.text(x,L.y-10,o.label,{font:'F2',size:10,color:C.forest});if(o.recommended)L.caps(x+L.width(o.label,10)+10,L.y-9.5,'Recommended',{size:7,color:C.green});L.y-=15;L.para(o.text.charAt(0).toUpperCase()+o.text.slice(1),{x,width:w,size:9.6,leading:13.6});};
  if(o.recommended)L.panel(draw,{fill:C.paleLime,pad:10,bar:C.green});else{draw(0);L.y-=8;}
 }
 L.rule(M,L.y+3,R,C.line,0.4);L.y-=8;return true;
}
const nonEmpty=xs=>xs.filter(u=>u&&!/^none\.?$/i.test(u.trim()));
function fromIntake(L,quotes,{x=M,width=CW}={}){for(const q of quotes){L.need(16);L.para('From your intake: “'+q+'”',{x,width,size:8.6,leading:12,font:'F4',color:C.muted});}}
function confirmNote(L,items){
 items=items.filter(i=>nonEmpty([i.text]).length);if(!items.length)return;
 L.need(60);
 L.panel(pad=>{L.caps(M+pad,L.y-8,'What we still need to confirm',{color:C.forest});L.y-=20;
  for(const it of items){if(it.title){L.need(26);L.para(it.title,{x:M+pad+12,width:CW-pad*2-12,size:8.6,leading:12,font:'F2',color:C.forest});}
   L.need(14);L.text(M+pad,L.y-9.4,'•',{font:'F2',size:9.4,color:C.green,actual:false});L.para(it.text,{x:M+pad+12,width:CW-pad*2-12,size:9.4,leading:13.2});L.y-=4;}
 },{fill:C.oat,bar:C.lime});
}
function recordTitle(record,section,names,start=null){
 const fields=[...record.fields];const take=k=>{const i=fields.findIndex(f=>f.key===k);return i<0?null:fields.splice(i,1)[0].value;};
 const workflow=take('workflow id');let title=null;
 if(section.heading==='30/60/90 roadmap'&&fields.some(f=>f.key==='window')){const i=section.records.indexOf(record);title=windowLabels(section.records,start)[i];take('window');}
 if(!title)for(const k of TITLE_FIELDS){const v=fields.find(f=>f.key===k)?.value;if(v&&v.length<=90){title=take(k);break;}}
 if(!title&&workflow&&names[workflow])title=names[workflow];
 return {workflow,title,fields};
}
function record(L,rec,section,names){
 const {workflow,title,fields}=recordTitle(rec,section,names,L.start);
 const label=title||(section.records.length>1?section.heading+' '+rec.n:null);
 L.need(80);
 if(workflow){L.caps(M,L.y-8,'Workflow '+workflow.replace(/^W/,''));L.y-=14;}
 if(label){L.para(label,{size:13,leading:17,font:'F2',color:C.forest});L.y-=6;}
 L.rule(M,L.y+2,R,C.forest,0.8);L.y-=6;
 for(const f of fields){if(options(L,f.value,f.key==='approach'?'Options considered':fieldLabel(f.key)))continue;
  if(f.key==='prompt'){L.need(50);L.caps(M,L.y-8.5,'Prompt',{size:7.4,color:C.muted,spacing:0.7});L.y-=16;L.panel(pad=>L.para(f.value,{x:M+pad,width:CW-pad*2,size:9.2,leading:13.2,color:C.forest}),{fill:C.oat,pad:12,bar:C.green});continue;}
  row(L,fieldLabel(f.key),f.value);}
 fromIntake(L,rec.evidence);L.y-=16;
 return {title:label,unknowns:nonEmpty(rec.unknowns)};
}
// With the Blueprint date known, a window reads as real dates ("7 Dec – 5 Jan"), never "Day 1" (buyer bar, 6 Dec 2026).
function windowLabels(records,start=null){let prev=0;return records.map(r=>{const v=(r.fields.find(f=>f.key==='window')?.value||'').trim();if(/^\d{1,3}$/.test(v)&&Number(v)>prev){const out=start!=null?dayRange(start,prev+1,Number(v)):'Days '+(prev+1)+'–'+v;prev=Number(v);return out;}return v||'Stage';});}
// The 30/60/90 graphic: three columns on one line, drawn in the PDF.
function timeline(L,records,{compact=false,title='',onlyIfFits=false,reserve=0}={}){
 const cols=records.slice(0,3),labels=windowLabels(cols,L.start),gap=12,cw=(CW-gap*(cols.length-1))/cols.length,size=compact?8.8:9,lead=compact?12:12.6;
 // Whole sentences only (no cut-off text): as many as fit in max lines, at least the first one; the full text follows in the records.
 const whole=(s,max)=>{const out=[];for(const t of sentences(s)){const next=L.lines([...out,t].join(' '),cw-20,size);if(out.length&&next.length>max)break;out.push(t);}return L.lines(out.join(' '),cw-20,size);};
 const body=cols.map(r=>{const get=k=>r.fields.find(f=>f.key===k)?.value||'';return {owner:get('owner'),action:compact?[]:whole(get("action"),9),gate:compact?[]:whole(get("exit gate"),5)};});
 const h=compact?38:24+14+Math.max(...body.map(b=>(b.owner?14:0)+b.action.length*lead+(b.gate.length?18+b.gate.length*lead:0)))+12;
 const titleH=title?(compact?18:22):0,room=h+titleH+(compact?14:20);if(onlyIfFits&&L.y-room<BOTTOM+reserve)return false;
 L.need(room);if(title&&!compact)L.y-=4;if(title){L.caps(M,L.y-8,title,{color:C.forest});L.y-=titleH;}const top=L.y;
 L.rule(M+6,top-6,R-6,C.green,1.2);
 cols.forEach((_,i)=>{const x=M+i*(cw+gap);L.circle(x+10,top-6,4.5,i===0?C.forest:C.green);if(!compact)L.rect(x,top-h,cw,h-16,C.oat);
  let y=compact?top-24:top-34;L.caps(x+10,y,labels[i],{size:8,color:C.forest,spacing:1});y-=14;
  const b=body[i];if(b.owner){L.text(x+10,y,'Owner: '+b.owner,{font:'F4',size:8.4,color:C.muted});y-=14;}
  for(const s of b.action){L.text(x+10,y,s,{size});y-=lead;}
  if(b.gate.length){y-=6;L.caps(x+10,y,'Done when',{size:6.8,color:C.green,spacing:0.8});y-=12;for(const s of b.gate){L.text(x+10,y,s,{size});y-=lead;}}
 });
 L.y=top-h-14;
}
function figures(L,model,solo=false){
 const base=model?.status==='ready'&&model.scenarios?.find(s=>s.name==='base');if(!base)return null;
 const out=[{value:Math.round(base.annual_freed_hours_hundredths/100).toLocaleString('en-US'),unit:'hours a year',label:solo?'Your time freed':'Staff time freed',note:solo?'Hours you get back for other work':'Hours your team gets back for other work'},{value:money(base.year_one_total_cost_cents),unit:'in year one',label:'Cost',note:'Setup plus 12 months of running costs'}];
 const pb=base.cash_payback_months_hundredths;
 out.push(Number.isFinite(pb)&&pb>0?{value:n1(pb/100),unit:'months',label:'Cash payback',note:'At steady state, from avoidable cash spending'}:{value:money(base.annual_capacity_value_cents),unit:'a year',label:'Value of time freed',note:'At your hourly value; not cash'});
 const gap=10,w=(CW-gap*2)/3,h=100;L.need(h+44);const top=L.y;
 out.forEach((f,i)=>{const x=M+i*(w+gap);L.rect(x,top-h,w,h,C.oat);L.rect(x,top-3,w,3,C.forest);
  L.caps(x+12,top-19,f.label,{color:C.forest});
  L.text(x+12,top-50,f.value,{size:25,color:C.forest});L.text(x+15+L.width(f.value,25),top-50,f.unit,{font:'F3',size:11,color:C.muted});
  L.y=top-58;L.para(f.note,{x:x+12,width:w-24,size:8.2,leading:10.6,color:C.muted});
  L.caps(x+12,top-h+10,'Estimate · base case',{size:6.6,color:C.green,spacing:0.8});});
 L.y=top-h-8;
 L.para(`Base case: ${base.realization_percent}% of the eligible hours and avoidable spending in your intake is realized. Estimates from your own figures, not guaranteed savings.`,{size:8.2,leading:11.2,font:'F4',color:C.muted});
 return base;
}
// Year-one cash: cost against avoidable spending in each scenario, with the staff hours freed beside it.
function cashChart(L,model){
 const sc=model?.status==='ready'?model.scenarios:null;if(!sc?.length)return;
 const rowsH=sc.length*44,h=70+rowsH+26;L.need(h);const top=L.y;
 L.panel(pad=>{
  L.text(M+pad,L.y-11,'Year one, in cash',{font:'F2',size:11,color:C.forest,actual:false});
  L.text(R-pad-L.width('Staff hours freed a year',7.8),L.y-10,'Staff hours freed a year',{font:'F2',size:7.8,color:C.muted,actual:false});L.y-=22;
  const lx=M+pad;L.rect(lx,L.y-8,9,7,C.forest);L.text(lx+13,L.y-7.5,'Cost: setup plus 12 months running',{size:7.8,color:C.muted,actual:false});
  const lx2=lx+170;L.rect(lx2,L.y-8,9,7,C.green);L.text(lx2+13,L.y-7.5,'Avoidable cash spending in year one',{size:7.8,color:C.muted,actual:false});L.y-=22;
  const max=Math.max(...sc.flatMap(s=>[s.year_one_total_cost_cents,s.annual_avoidable_cash_cents]),1),x0=M+pad+110,barW=CW-pad*2-110-150;
  for(const s of sc){const y=L.y;const name=s.name.charAt(0).toUpperCase()+s.name.slice(1);
   L.text(M+pad,y-12,name,{font:'F2',size:9.4,color:C.forest,actual:false});L.text(M+pad,y-24,s.realization_percent+'% realized',{size:7.8,color:C.muted,actual:false});
   const bar=(v,yy,color)=>{const w=Math.max(1.5,barW*v/max);L.rect(x0,yy,w,10,color);L.text(x0+w+6,yy+1.6,money(v),{size:8.2,color:C.ink,actual:false});};
   bar(s.year_one_total_cost_cents,y-14,C.forest);bar(s.annual_avoidable_cash_cents,y-27,C.green);
   const hrs=Math.round(s.annual_freed_hours_hundredths/100).toLocaleString('en-US');L.text(R-pad-L.width(hrs,13),y-22,hrs,{size:13,color:C.forest,actual:false});
   L.y-=44;}
  L.para('Estimates from the figures in your intake. Staff time is valued separately and is not cash.',{x:M+pad,width:CW-pad*2,size:7.8,leading:10.5,font:'F4',color:C.muted,actual:false});
 },{fill:C.oat,pad:14});
}
// The scenario lines as one table: rows are the measures, columns the scenarios. Falls back to text if they differ.
function scenarioTable(L,items){
 const groups=[];let g=null;
 for(const it of items){if(it.kind==='scenario'){g={name:it.text,pairs:[]};groups.push(g);continue;}if(it.kind==='gap'){g=null;continue;}if(g){const line=it.kind==='pair'?it.label+': '+it.text:it.text;for(const piece of line.split(/;\s+|\.\s+(?=[A-Z][^:]{0,60}: )/)){const m=/^([^:]{2,60}): (.+?)\.?$/.exec(piece.trim());if(!m)return false;g.pairs.push([m[1],m[2]]);}}}
 if(!groups.length)return false;const labels=groups[0].pairs.map(p=>p[0].toLowerCase());
 if(groups.some(x=>x.pairs.length!==labels.length||x.pairs.some((p,i)=>p[0].toLowerCase()!==labels[i])))return false;
 const lw=170,cw=(CW-lw)/groups.length,size=8.8,lead=12;
 L.need(60);let y=L.y;L.rule(M,y,R,C.forest,0.8);
 groups.forEach((x,i)=>{const segs=L.lines(x.name,cw-10,8.2);segs.forEach((s,j)=>L.text(M+lw+i*cw+6,y-11-j*10,s,{font:'F2',size:8.2,color:C.forest}));});
 L.y=y-11-Math.max(...groups.map(x=>L.lines(x.name,cw-10,8.2).length))*10-2;L.rule(M,L.y,R,C.line,0.5);L.y-=4;
 labels.forEach((_,r)=>{const label=groups[0].pairs[r][0];const cells=groups.map(x=>L.lines(x.pairs[r][1],cw-10,size));const ls=L.lines(label.charAt(0).toUpperCase()+label.slice(1),lw-10,size);const h=Math.max(ls.length,...cells.map(c=>c.length))*lead+6;L.need(h);const t=L.y;
  ls.forEach((s,j)=>L.text(M,t-size-j*lead,s,{size,color:C.muted}));cells.forEach((c,i)=>c.forEach((s,j)=>L.text(M+lw+i*cw+6,t-size-j*lead,s,{size})));L.y=t-h;L.rule(M,L.y+2,R,C.line,0.4);});
 L.y-=12;return true;
}
function financial(L,section,model){
 const items=section.financial;const first=items.findIndex(i=>i.kind==='scenario');let last=-1;items.forEach((it,i)=>{if(it.kind==='scenario')last=i;});
 let end=last;if(last>=0){while(end+1<items.length&&items[end+1].kind!=='gap')end++;}
 const before=first<0?items:items.slice(0,first),scen=first<0?[]:items.slice(first,end+1),after=first<0?[]:items.slice(end+1);
 const lead=before.find(i=>i.kind==='text'&&/^In short/.test(i.text));
 if(lead){L.para(lead.text,{size:12,leading:17,color:C.forest});L.y-=12;}
 cashChart(L,model);
 if(scen.length&&!scenarioTable(L,scen))flow(L,scen);
 L.need(60);L.caps(M,L.y-8,'How these figures were calculated',{color:C.forest});L.y-=20;
 flow(L,[...before.filter(i=>i!==lead),...after]);
}
// Financial items (pairs / text / scenario headings) or plain lines, laid out generically.
function flow(L,items){for(const it of items){if(it.kind==='gap'){L.y-=6;continue;}if(it.kind==='pair'){L.y-=2;row(L,it.label==='How it was calculated'?'Method':it.label,it.text);}else if(it.kind==='scenario'){L.need(40);L.para(it.text,{size:10.5,font:'F2',color:C.forest});}else{L.para(it.text,{size:9.4,leading:13.4});L.y-=6;}}}
function appendix(L,section,contents){
 L.need(300); // the title never sits apart from its first source
 sectionOpen(L,section.heading,{eyebrow:'Appendix',dek:section.note,contents,entry:'Appendix: '+section.heading});
 for(const e of section.appendix){L.need(150);L.para(e.title,{size:11.5,leading:15,font:'F2',color:C.forest});L.y-=4;
  for(const p of e.pairs)row(L,p.label,p.text);
  for(const t of e.lines){L.need(14);L.para(t,{size:9.2,leading:13});}L.y-=14;}
}
// Text not in the Blueprint shape: decision-packet documents, legacy reports, the AI handoff, proposal and notes.
const FIELD_LINE=/^([A-Za-z][A-Za-z0-9 /()-]{0,40}): (.+)$/;
function textFlow(L,text,{headings=new Set(),contents=null}={}){
 const humanHeading=h=>{const m=/^(.+) — record (\d+)$/.exec(h);if(!m)return h;return m[2]==='1'&&!headings.has(m[1]+' — record 2')?m[1]:m[1]+' · '+m[2];};let prose=false;
 for(const raw of text.split('\n')){
  if(!raw.trim()){L.y-=6;continue;}if(PDF_HIDDEN.test(raw))continue;
  // Display only: the handoff's ' | ' field separators and '.;' joins read as typos in print.
  const l=readableCitation(raw).replace(/ \| /g,' · ').replace(/\.;/g,';');
  if(headings.has(l)||l.startsWith('Research evidence (')){sectionOpen(L,humanHeading(l),{contents});continue;}
  const rec=/^(\d+)\. (.+) record$/.exec(l);if(rec){L.need(50);L.para(rec[2]+' '+rec[1],{size:12,leading:16,font:'F2',color:C.forest});L.rule(M,L.y+2,R,C.forest,0.8);L.y-=6;continue;}
  if(/^[A-Z0-9][A-Z0-9 /()%—–:,.'-]{3,90}$/.test(l)&&/[A-Z]{3}/.test(l)&&!/[a-z]/.test(l)){L.need(40);L.y-=6;L.para(l.charAt(0)+l.slice(1).toLowerCase(),{size:11,leading:15,font:'F2',color:C.forest});L.y-=2;continue;}
  const ev=/^Intake evidence \(([a-z_]+)\): (.+)$/.exec(l);if(ev){fromIntake(L,[ev[2]]);L.y-=4;continue;}
  const un=/^Unknowns \/ assumptions: (.+)$/.exec(l);if(un){row(L,'To confirm',un[1]);continue;}
  const f=FIELD_LINE.exec(l);if(f&&!/[.!?]$/.test(f[1])&&f[1].split(' ').length<=6&&splitApproach(f[2])){if(prose)L.y-=6;prose=false;options(L,f[2],f[1]);continue;}
  if(f&&!/[.!?]$/.test(f[1])&&f[1].split(' ').length<=6){if(prose)L.y-=6;prose=false;row(L,fieldLabel(f[1].charAt(0).toLowerCase()+f[1].slice(1)),PLAIN_DATE.test(f[2])?plainDate(f[2]):f[2]);continue;}
  L.para(l,{size:9.8,leading:14.2});L.y-=3;prose=true;
 }
}

// ---- Fixed pages ----
function cover(L,{title,subtitle,preparedFor,date,sha,unsupported,corner='Private and confidential'}){
 L.newPage('cover');L.rect(0,0,W,H,C.forest);
 L.text(M,H-74,'We Keep You Spry',{font:'F2',size:13,color:C.oat,actual:false});
 L.caps(R-L.width(corner.toUpperCase(),7.5,1.2),H-72,corner,{color:C.lime,spacing:1.2});
 const t=L.lines(title,CW,44);let y=470+(t.length-1)*48;for(const s of t){L.text(M,y,s,{size:44,color:C.oat});y-=48;}
 if(subtitle){L.text(M,y+2,subtitle,{font:'F3',size:21,color:C.lime,actual:false});y-=34;}
 L.rect(M,y,48,2.5,C.lime);y-=40;
 L.caps(M,y,'Prepared for',{color:C.onDark});y-=19;for(const s of L.lines(preparedFor,CW,16).slice(0,2)){L.text(M,y,s,{size:16,color:C.oat});y-=20;}
 y-=18;L.caps(M,y,'Date',{color:C.onDark});y-=19;L.text(M,y,date,{size:16,color:C.oat});
 let b=128;
 if(unsupported){L.text(M,b+14,'PDF visual coverage is limited. Unsupported characters are marked by code point. For exact readable Unicode, use the JSON or Excel export.',{size:7.6,color:C.lime,actual:false});}
 for(const s of ['Financial figures are estimates based on your own inputs, not guaranteed savings.','Private customer deliverable. Please do not share it outside your organization without our permission.']){L.text(M,b,s,{size:7.6,color:C.onDark,actual:false});b-=12;}
 b-=8;L.caps(M,b,'Integrity fingerprint (SHA-256)',{size:6.6,color:C.onDark,spacing:0.9});L.text(M,b-11,sha,{size:7.2,color:C.oat,actual:false});
}
function contentsPage(L,page,entries,more=false){
 const save=L.page;L.page=page;
 L.caps(M,TOP-8,more?'Contents, continued':'Contents');L.text(M,TOP-44,'What is inside',{size:24,color:C.forest,actual:false});
 let y=TOP-78;
 for(const e of entries){const p=String(e.page);
  if(/^\d+$/.test(e.eyebrow))L.text(M,y,e.eyebrow,{font:'F2',size:8,color:C.green,actual:false});L.text(M+34,y,e.title,{size:11,color:C.forest,actual:false});L.text(R-L.width(p,11),y,p,{size:11,color:C.forest,actual:false});
  L.rule(M,y-8,R,C.line,0.4);y-=23.5;}
 L.page=save;
}
function headerFooter(L,{sha,label}){
 const total=L.pages.length;
 L.pages.forEach((p,i)=>{if(p.kind==='cover')return;const save=L.page;L.page=p;
  L.caps(M,752,label,{size:7,color:C.green,spacing:1.2});
  if(p.running&&p.kind!=='contents'){const r=p.running.length>70?p.running.slice(0,69)+'…':p.running;L.text(R-L.width(r,7.6),752,r,{size:7.6,color:C.muted,actual:false});}
  L.rule(M,54,R,C.line,0.5);
  L.text(M,40,'Private  ·  Fingerprint '+sha.slice(0,12),{size:7.4,color:C.muted,actual:false});
  const pg=`Page ${i+1} of ${total}`;L.text(R-L.width(pg,7.4),40,pg,{size:7.4,color:C.muted,actual:false});
  L.page=save;});
}
function serialize(pages,title){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${7+i*2} 0 R`).join(' ')}] >>`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>'];
 pages.forEach((p,i)=>{const s=p.cmds.join('\n');objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${8+i*2} 0 R >>`,`<< /Length ${bytes(s).length} >>\nstream\n${s}\nendstream`);});
 objects.push(`<< /Title ${pdfString(pdfDisplay(title))} /Creator (We Keep You Spry) >>`);
 const parts=[bytes('%PDF-1.4\n%SPRY\n')],offsets=[0];let off=parts[0].length;
 for(const [i,o] of objects.entries()){offsets.push(off);const p=bytes(`${i+1} 0 obj\n${o}\nendobj\n`);parts.push(p);off+=p.length;}
 parts.push(bytes(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${off}\n%%EOF\n`));
 return join(parts);
}

// ---- Elevation blocks (buyer read 6 Dec 2026: page 1 answers the question, finished work early, nothing printed twice) ----
// Dates: week 1 is the week of the first Monday on or after the Blueprint date (America/Chicago calendar day). Calendar
// arithmetic in UTC days, so a clock change never shifts a label.
const DAY=86400000,WEEKDAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export function weekOne(published){
 if(typeof published!=='string'||!Number.isFinite(Date.parse(published)))return null;
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date(published)),g=t=>Number(parts.find(p=>p.type===t).value);
 const d=Date.UTC(g('year'),g('month')-1,g('day'));return d+((8-new Date(d).getUTCDay())%7)*DAY;
}
const dayMonth=(t,year)=>{const x=new Date(t);return x.getUTCDate()+' '+MONTHS[x.getUTCMonth()]+(year!=null&&x.getUTCFullYear()!==year?' '+x.getUTCFullYear():'');};
export const weekLabel=(start,k)=>{const t=start+(k-1)*7*DAY;return 'Week of '+WEEKDAYS[new Date(t).getUTCDay()]+' '+dayMonth(t,new Date(start).getUTCFullYear());};
const dayRange=(start,from,to)=>dayMonth(start+(from-1)*DAY,null)+' – '+dayMonth(start+(to-1)*DAY,new Date(start).getUTCFullYear());
// Parsed records back to the stored shape (field "workflow id" -> workflow_id) for the money model.
const storedSections=sections=>Object.fromEntries(sections.filter(s=>!s.appendix).map(s=>[s.heading,s.records.map(r=>Object.fromEntries(r.fields.map(f=>[f.key.replaceAll(' ','_'),f.value])))]));
const get=(r,k)=>r.fields.find(f=>f.key===k)?.value||'';
// Multi-line text (a drafted email, a checklist) arrives on one stored line with "\n" markers, or with real newlines.
const paragraphs=v=>String(v).split(/\\n|\n/).map(t=>t.trim()).filter(Boolean);
const wfLabel=(id,names)=>id?'Workflow '+id.replace(/^W/,'')+(names[id]?' · '+names[id]:''):'';
const usd=v=>'$'+Math.round(v).toLocaleString('en-US');
const hoursText=h=>h>=10?String(Math.round(h)):n1(Math.round(h*10)/10);
function copyPanel(L,label,value,{fill=C.oat}={}){
 L.need(60);if(label){L.caps(M,L.y-8.5,label,{size:7.4,color:C.muted,spacing:0.7});L.y-=16;}
 L.panel(pad=>{for(const p of paragraphs(value)){const items=listItems(p);if(items)items.forEach((it,i)=>L.para((i+1)+'. '+it,{x:M+pad,width:CW-pad*2,size:9.6,leading:13.8}));else L.para(p,{x:M+pad,width:CW-pad*2,size:9.6,leading:13.8});L.y-=5;}},{fill,pad:12,bar:C.green});
}
// Page 1: the one-page answer, every figure from pageOneFigures (the base case Financial scenarios prints).
function pageOne(L,{fig,answers,top,monday,title,contents,solo}){
 L.newPage();sectionOpen(L,title,{eyebrow:'Your answer on one page',dek:'Where to start, what it is worth to you, and what to do on Monday.',contents,entry:'Your answer on one page'});
 if(top.length){L.caps(M,L.y-8,top.length===1?'Start with this workflow':'Start with these '+top.length+', in this order',{color:C.forest});L.y-=20;
  top.forEach((name,i)=>{L.need(28);const t=L.y;L.circle(M+10,t-10,10,C.forest);const k=String(i+1);L.text(M+10-L.width(k,10)/2,t-13.6,k,{font:'F2',size:10,color:C.oat,actual:false});L.para(name,{x:M+30,width:CW-30,size:12.5,leading:16.5,color:C.forest});L.y=Math.min(L.y,t-24)-6;});L.y-=8;}
 if(fig){
  const rate=Number(answers?.finance_hourly_value_usd),covers=fig.payback_covers_usd,fee=1500,extra=Math.round(covers-fee);
  const cost=fig.nothing_to_buy?{value:'No new spending',unit:'',note:'Uses tools you already pay for.'}:{value:usd(fig.new_cost_month_usd),unit:'a month',note:fig.new_cost_month_usd>0?'What this plan adds in new subscriptions.':'Nothing new each month; any one-time setup is in Cost assumptions.'};
  const pay=fig.payback_weeks==null?{value:'Not in year one',unit:'',note:'The new running cost is more than the freed time is worth, so it does not pay back in year one.'}:{value:String(fig.payback_weeks),unit:fig.payback_weeks===1?'week':'weeks',note:'To cover the $1,500 Blueprint fee'+(extra>0?' and '+usd(extra)+' of setup':'')+', from what the freed hours are worth.'};
  const tiles=[{label:'Hours back each month',value:hoursText(fig.hours_month),unit:'hours',note:solo?'Your own hours, from the hours you entered.':'From the eligible hours you entered.'},
   {label:'What those hours are worth',value:usd(fig.value_month_usd),unit:'a month',note:(Number.isFinite(rate)&&rate>0?'At your '+usd(rate)+' an hour. ':'At your hourly value. ')+'Time, not cash.'},
   {label:'New cost each month',...cost},{label:'Payback',...pay}];
  const gap=10,w=(CW-gap)/2,h=84;
  for(let r=0;r<2;r++){L.need(h+gap);const t=L.y;tiles.slice(r*2,r*2+2).forEach((f,i)=>{const x=M+i*(w+gap),size=f.unit?24:17;L.rect(x,t-h,w,h,C.oat);L.rect(x,t-3,w,3,C.forest);L.caps(x+12,t-19,f.label,{color:C.forest});
   L.text(x+12,t-46,f.value,{size,color:C.forest});if(f.unit)L.text(x+15+L.width(f.value,size),t-46,f.unit,{font:'F3',size:11,color:C.muted});L.y=t-56;L.para(f.note,{x:x+12,width:w-24,size:8.2,leading:10.6,color:C.muted});});L.y=t-h-gap;}
 }else{L.para('Your intake does not hold every figure the money model needs, so this page gives no hours or dollars. Financial scenarios names what is missing.',{size:10.4,leading:15,color:C.muted});L.y-=10;}
 if(monday){L.need(70);L.panel(pad=>{L.caps(M+pad,L.y-8,'First thing Monday',{color:C.forest});L.y-=20;L.para(monday,{x:M+pad,width:CW-pad*2,size:11.5,leading:16,color:C.forest});},{fill:C.paleLime,pad:14,bar:C.green});}
 if(fig){L.need(30);const p=L.page,y=L.y;L.y-=26;L.later.push(()=>{const fin=contents.find(e=>e.title==='Financial scenarios');const save=L.page;L.page=p;
  L.lines(`Base case, from the figures you entered: estimates, not guaranteed savings.${fin?` The same figures in full: Financial scenarios, page ${fin.page}.`:''}`,CW,8.2).forEach((s,i)=>L.text(M,y-8.2-i*11.2,s,{font:'F4',size:8.2,color:C.muted,actual:false}));L.page=save;});}
}
const KIND_TITLE={email:'The email, ready to send','email sequence':'The email sequence, ready to send',template:'The template, filled in',checklist:'The checklist, ready to use',note:'The note, ready to send'};
function finishedWork(L,s,names,eyebrow,contents,solo){
 sectionOpen(L,s.heading,{eyebrow,dek:'The first piece of work for each of your top workflows, written and ready to copy.',contents});
 const notes=[];
 s.records.forEach((r,i)=>{if(i)L.need(260);const id=get(r,'workflow id');if(id){L.caps(M,L.y-8,wfLabel(id,names));L.y-=16;}
  L.para(KIND_TITLE[get(r,'deliverable kind').toLowerCase()]||'Ready to use',{size:13,leading:17,font:'F2',color:C.forest});L.y-=4;L.rule(M,L.y+2,R,C.forest,0.8);L.y-=8;
  if(get(r,'deliverable'))copyPanel(L,'Copy this',get(r,'deliverable'));
  if(get(r,'prompt'))copyPanel(L,'The prompt to paste into your AI',get(r,'prompt'),{fill:C.paleLime});
  if(get(r,'example input'))row(L,'Example input',get(r,'example input'));
  if(get(r,'expected output'))row(L,'What it returns',get(r,'expected output'));
  for(const f of r.fields)if(!['workflow id','deliverable kind','deliverable','prompt','example input','expected output'].includes(f.key))row(L,fieldLabel(f.key),f.value);
  fromIntake(L,r.evidence);L.y-=14;for(const t of nonEmpty(r.unknowns))notes.push({title:wfLabel(id,names)||null,text:t});});
 confirmNote(L,notes);void solo;
}
const SITUATION={tonight:'Tonight',portfolio:'Across your ventures',sequencing:'In what order, and why',monday_90_minutes:'Monday, the first 90 minutes',team_note:'A note to your team, ready to send',approval_request:'The approval request, ready to send',eval:'How to test it',cost_per_run:'Cost per run, worked out',flow:'How it flows',decision:'A decision only you can make',assumptions:'What we assumed'};
const READY_TO_SEND=new Set(['team_note','approval_request']);
function flowDiagram(L,body){
 const parts=body.split(/\s*(?:->|→)\s*/).map(t=>t.trim()).filter(Boolean);if(parts.length<3||parts.length>5||parts.some(p=>p.length>90))return false;
 const gap=16,bw=(CW-gap*(parts.length-1))/parts.length,segs=parts.map(p=>L.lines(p,bw-14,8.8)),h=Math.max(...segs.map(s=>s.length))*12+18;L.need(h+10);const t=L.y;
 parts.forEach((_,i)=>{const x=M+i*(bw+gap);L.rect(x,t-h,bw,h,i===parts.length-1?C.paleLime:C.oat);L.rect(x,t-3,bw,3,C.forest);segs[i].forEach((s,j)=>L.text(x+7,t-17-j*12,s,{size:8.8}));
  if(i<parts.length-1){const ax=x+bw+3,ay=t-h/2;L.rule(ax,ay,ax+gap-7,C.green,1.2);L.text(ax+gap-9,ay-3.4,'›',{font:'F2',size:10,color:C.green,actual:false});}});
 L.y=t-h-12;return true;
}
function situation(L,s,eyebrow,contents){
 sectionOpen(L,s.heading,{eyebrow,dek:'What this plan means for how you work, written for your situation.',contents});
 for(const r of s.records){const kind=get(r,'kind'),title=get(r,'title'),body=get(r,'body');L.need(90);
  L.caps(M,L.y-8,SITUATION[kind]||fieldLabel(kind.replaceAll('_',' ')));L.y-=16;
  if(title){L.para(title,{size:12.5,leading:16.5,font:'F2',color:C.forest});L.y-=6;}
  if(kind==='flow'&&flowDiagram(L,body)){}else if(READY_TO_SEND.has(kind))copyPanel(L,'',body);
  else for(const p of paragraphs(body)){const items=listItems(p);if(items)items.forEach((it,i)=>L.para((i+1)+'. '+it,{x:M+10,width:CW-10,size:9.8,leading:14}));else L.para(p,{size:9.8,leading:14});L.y-=5;}
  for(const f of r.fields)if(!['kind','title','body'].includes(f.key))row(L,fieldLabel(f.key),f.value);
  fromIntake(L,r.evidence);L.y-=12;}
}
function skipList(L,s,eyebrow,contents){
 sectionOpen(L,s.heading,{eyebrow,dek:'What we would not automate yet, why, and when to look again.',contents});
 for(const r of s.records){L.need(70);L.para(get(r,'item'),{size:12,leading:16,font:'F2',color:C.forest});L.y-=4;if(get(r,'why'))L.para(get(r,'why'),{size:9.8,leading:14});L.y-=4;
  if(get(r,'revisit when'))row(L,'Look again when',get(r,'revisit when'));for(const f of r.fields)if(!['item','why','revisit when'].includes(f.key))row(L,fieldLabel(f.key),f.value);L.y-=8;}
}
function fiveWeeks(L,s,eyebrow,contents,start){
 sectionOpen(L,s.heading,{eyebrow,dek:'Week by week, sized to the hours you said you have.',contents});
 const lw=130;
 s.records.forEach((r,i)=>{const k=Number(get(r,'week'))||i+1,label=start!=null?weekLabel(start,k):'Week '+k,acts=paragraphs(get(r,'actions'));
  const segs=acts.flatMap(a=>L.lines(a,CW-lw,9.8));L.need(Math.min(segs.length,4)*14+40);const t=L.y;
  L.text(M,t-11,label,{font:'F2',size:10.5,color:C.forest,actual:false});L.text(M,t-25,'Week '+k,{size:8.2,color:C.muted,actual:false});
  L.y=t;for(const a of acts){L.para(a,{x:M+lw,width:CW-lw,size:9.8,leading:14});L.y-=2;}
  const meta=[get(r,'hours')?get(r,'hours')+(/^\d+(\.\d+)?$/.test(get(r,'hours'))?' hours':''):'',get(r,'owner')?'Owner: '+get(r,'owner'):''].filter(Boolean).join('  ·  ');
  if(meta){L.para(meta,{x:M+lw,width:CW-lw,size:8.4,leading:12,font:'F4',color:C.muted});}
  L.y=Math.min(L.y,t-32)-6;L.rule(M,L.y+2,R,C.line,0.4);L.y-=8;});
}
// One block per workflow in place of seven overlapping sections (buyer read 6 Dec 2026). Every field of every record is
// printed, once: a value already printed for that workflow is not printed again. Exports keep every record as stored.
export const MERGED=Object.freeze(['Workflow inventory','Architecture','Automation inventory','AI workforce blueprint','Build specifications','Implementation options','Technology alternatives']);
export const MERGED_TITLE='How each workflow runs';
const GROUPS=[
 ['What it handles',[['Workflow inventory',['trigger','inputs','outputs','tools','frequency','bottleneck']]]],
 ['How it runs',[['Architecture',['components','data flow']],['Automation inventory',['trigger','automation','human gate','fallback']],['AI workforce blueprint',['role','ai work','duties']]]],
 ['Limits and who checks',[['Architecture',['access boundary','failure path']],['AI workforce blueprint',['permissions','prohibited actions','supervisor','escalation']]]],
 ['Building it',[['Implementation options',['approach','scope','exclusion','tradeoff']],['Build specifications',['system','steps','dependency','owner','acceptance','failure path','rollback']]]],
 ['Other tools we weighed',[['Technology alternatives',['option','alternative','tradeoff','verification']]]],
];
const MERGED_LABELS={'Automation inventory/trigger':'What starts the automation','Automation inventory/fallback':'Fallback','AI workforce blueprint/role':'AI role','AI workforce blueprint/ai work':'What the AI does','Build specifications/failure path':'If the build fails','Build specifications/owner':'Build owner','Build specifications/dependency':'Depends on','Technology alternatives/tradeoff':'Tradeoff of the alternative','Technology alternatives/verification':'Checked','Implementation options/tradeoff':'Tradeoff'};
const norm=v=>String(v).toLowerCase().replace(/\s+/g,' ').replace(/[.;]+$/,'').trim();
function workflowsBlock(L,sections,names,eyebrow,contents){
 const parts=MERGED.map(h=>sections.find(s=>s.heading===h)).filter(s=>s?.records.length);if(!parts.length)return;
 const ids=[];for(const s of parts)for(const r of s.records){const id=get(r,'workflow id')||'';if(!ids.includes(id))ids.push(id);}
 L.need(SECTION_ROOM);sectionOpen(L,MERGED_TITLE,{eyebrow,dek:'Each workflow in one place: how it runs, its limits and its build.',contents});
 ids.forEach((id,n)=>{
  if(n)L.need(220);const recs=parts.map(s=>({s,rs:s.records.filter(r=>(get(r,'workflow id')||'')===id)}));
  const title=names[id]||(id?'Workflow '+id.replace(/^W/,''):'Across all workflows');if(id){L.caps(M,L.y-8,'Workflow '+id.replace(/^W/,''));L.y-=14;}
  L.para(title,{size:14,leading:18,font:'F2',color:C.forest});L.y-=4;L.rule(M,L.y+2,R,C.forest,0.8);L.y-=8;
  const seen=new Set([norm(title)]),done=new Set(),quotes=[],notes=[];
  const print=(heading,r,key)=>{const v=get(r,key);if(!v)return;done.add(heading+'/'+r.n+'/'+key);const k=norm(v);if(seen.has(k))return;seen.add(k);
   if(key==='approach'&&options(L,v,'Options considered'))return;row(L,MERGED_LABELS[heading+'/'+key]||fieldLabel(key),v);};
  for(const [group,list] of GROUPS){const has=list.some(([h,keys])=>recs.find(x=>x.s.heading===h)?.rs.some(r=>keys.some(k=>get(r,k)&&!seen.has(norm(get(r,k))))));if(!has)continue;
   L.need(60);L.y-=4;L.caps(M,L.y-8,group,{color:C.green});L.y-=18;
   for(const [h,keys] of list)for(const r of recs.find(x=>x.s.heading===h)?.rs||[])for(const k of keys)print(h,r,k);}
  // Anything a section adds beyond the groups above is still printed (never dropped).
  for(const {s,rs} of recs)for(const r of rs){for(const f of r.fields)if(!['workflow id','name','unknowns'].includes(f.key)&&!done.has(s.heading+'/'+r.n+'/'+f.key))print(s.heading,r,f.key);
   if(get(r,'unknowns'))notes.push(get(r,'unknowns'));for(const q of r.evidence)if(!quotes.includes(q))quotes.push(q);for(const u of nonEmpty(r.unknowns))if(!notes.includes(u))notes.push(u);}
  fromIntake(L,quotes);L.y-=6;confirmNote(L,nonEmpty(notes).map(text=>({text})));L.y-=10;
 });
}

// ---- The document ----
const DEFAULT_TITLE='SPRY AI Blueprint';
export function pdfExport(data,{documentTitle=DEFAULT_TITLE,sectionHeadings=new Set(),preparedFor='',sampleLabel='',answers=null}={}){
 const L=new Layout(),sha=data.report_sha256,contents=[],solo=soloBuyer(answers);L.solo=solo;
 const customerText=data.report+(data.llm_handoff?'\n\n'+data.llm_handoff:'')+'\n'+(data.proposal||'')+'\n'+(data.owner_notes||'');
 // A company name the standard PDF fonts cannot draw (CJK, emoji) would print as [U+...] codes on the cover, so the
 // cover says "Your organization" instead. The internal scope label ("Department transformation") is never printed: it
 // is our intake's category, not the buyer's words (her read of the sample, 5 Dec 2026).
 const named=typeof preparedFor==='string'?preparedFor.trim().slice(0,160):'',company=unsupportedPdfCodepoints(named).length?'':named;
 const blueprint=documentTitle===DEFAULT_TITLE?parseBlueprint(data.report,{firstStepEarly:true}):null;
 // Page 1's figures come from the stored fields (cost fields still name "source E<n>"), so they are read before the
 // citations are reworded. A model that cannot be read is "not priced" on page 1, never a guessed figure.
 let fig=null;if(blueprint&&answers&&typeof answers==='object'){try{fig=pageOneFigures(answers,storedSections(blueprint.sections));}catch{fig=null;}}
 // Evidence IDs anywhere in a section read as the appendix's source numbers (buyerSourceCitations).
 if(blueprint)citeDeep(blueprint.sections,data.report);
 cover(L,{title:documentTitle,subtitle:blueprint?'What to do, what it is worth, and when.':'',preparedFor:company||'Your organization',date:plainDate(data.published_at),sha,unsupported:unsupportedPdfCodepoints(customerText).length>0,...(sampleLabel?{corner:sampleLabel}:{})});
 if(blueprint){
  const {sections,workflowNames}=blueprint,at=h=>sections.find(s=>s.heading===h);let appendixSection=null;
  const summary=at('Executive summary'),wins=at('Three quick wins'),roadmap=at('30/60/90 roadmap'),ranked=at('Prioritized opportunities');
  L.start=weekOne(data.published_at);
  // Page 1 (buyer bar, 6 Dec 2026): for a buyer's own Blueprint (their intake in hand), before every other section.
  const page1=!!(answers&&typeof answers==='object'&&ranked?.records.length);
  if(page1){
   const top=fig?.top?.length?fig.top.map((t,i)=>t.name||workflowNames[t.id]||'Workflow '+(i+1)):ranked.records.slice(0,3).map((r,i)=>workflowNames[get(r,'workflow id')]||'Workflow '+(i+1));
   const monday=fig?.first_monday||get(summary?.records[0]||{fields:[]},'first monday')||(wins?.records[0]?get(wins.records[0],'action'):'');
   pageOne(L,{fig,answers,top,monday,title:fig?.business||(typeof answers.business_name==='string'&&answers.business_name.trim())||company||'Your answer on one page',contents,solo});
   L.y=BOTTOM; // page 1 stands alone
  }
  // Reading order: finished work first, then their situation, the summary, the skip list and the five weeks, then the
  // reference sections in their stored order, with the seven per-workflow sections as one block.
  const order=[],used=new Set();
  for(const h of ['Finished work','For your situation','Executive summary','What we would skip','First five weeks']){const s=at(h);if(s){order.push(s);used.add(s);}}
  let merged=false;for(const s of sections){if(used.has(s))continue;if(MERGED.includes(s.heading)){if(!merged&&MERGED.some(h=>at(h)?.records.length)){merged=true;order.push(MERGED_TITLE);}continue;}order.push(s);}
  let n=0;const num=()=>String(++n).padStart(2,'0');
  for(const s of order){
   if(s===MERGED_TITLE){workflowsBlock(L,sections,workflowNames,num(),contents);continue;}
   if(s.appendix){appendixSection=s;continue;}
   if(!s.records.length&&!s.financial)continue; // an absent or empty section prints nothing, never a bare heading
   const eyebrow=num();
   if(s===summary&&s.records.length===1){
    L.newPage();sectionOpen(L,'Executive summary',{eyebrow,contents});
    const r=s.records[0],get=k=>r.fields.find(f=>f.key===k)?.value;
    if(get('outcome')){L.para(get('outcome'),{size:12.5,leading:17.5,color:C.forest});L.y-=12;}
    // Page 1 already shows the figures: they are not printed twice.
    const base=page1?null:figures(L,data.financial_model,solo);
    if(base){const p=L.page,y=L.y;L.y-=12;L.later.push(()=>{const fin=contents.find(e=>e.title==='Financial scenarios');if(!fin)return;const save=L.page;L.page=p;L.text(M,y-8.2,`All three scenarios: Financial scenarios, page ${fin.page}.`,{font:'F4',size:8.2,color:C.muted,actual:false});L.page=save;});L.y-=12;}
    if(roadmap?.records.length>=2){const rest=['strategy','constraints'].reduce((n,k)=>n+(get(k)?27+L.lines(get(k),CW,9.6).length*13.8:0),0)+r.evidence.length*14+nonEmpty(r.unknowns).reduce((n,u)=>n+44+L.lines(u,CW-40,9.4).length*13.2,0);timeline(L,roadmap.records,{compact:true,title:'When it happens',onlyIfFits:true,reserve:rest});}
    for(const [k,label] of [['strategy','How we recommend getting there'],['constraints','Boundaries']]){const v=get(k);if(!v)continue;L.need(50);L.caps(M,L.y-8,label,{color:C.forest});L.y-=17;L.para(v,{size:9.6,leading:13.8});L.y-=9;}
    for(const f of r.fields)if(!['outcome','strategy','constraints'].includes(f.key)&&!(page1&&f.key==='first monday'))row(L,fieldLabel(f.key),f.value);
    fromIntake(L,r.evidence);L.y-=6;confirmNote(L,nonEmpty(r.unknowns).map(text=>({text})));
    if(wins?.records.length)firstStep(L,wins,contents,workflowNames);
    continue;
   }
   // A section opens on the page in hand when a third of it is left (240 pt: title, dek and a first record), so a short
   // section never leaves the page before it half empty (buyer read 6 Dec 2026: page 9 was half empty).
   L.need(SECTION_ROOM);
   if(s.heading==='Finished work'){finishedWork(L,s,workflowNames,eyebrow,contents,solo);continue;}
   if(s.heading==='For your situation'){situation(L,s,eyebrow,contents);continue;}
   if(s.heading==='What we would skip'){skipList(L,s,eyebrow,contents);continue;}
   if(s.heading==='First five weeks'){fiveWeeks(L,s,eyebrow,contents,L.start);continue;}
   sectionOpen(L,s.heading,{eyebrow,dek:dekFor(s.heading,solo),contents});
   if(s.financial){financial(L,s,data.financial_model);}
   if(s===roadmap&&s.records.length>=2){timeline(L,s.records);L.y-=4;}
   const notes=[];for(const r of s.records){const out=record(L,r,s,workflowNames);for(const t of out.unknowns)notes.push({title:s.records.length>1?out.title:null,text:t});}
   confirmNote(L,notes);
  }
  // The AI handoff is its own download; the PDF says what it is and how to use it on one page, never reprints it.
  if(data.llm_handoff)handoffPage(L,contents);
  if(data.owner_notes)ownerNote(L,data,contents);
  if(appendixSection)appendix(L,appendixSection,contents);
  closing(L,contents,{proposal:!!data.proposal});
  // The optional proposal is last, after every page of value (buyer bar, 6 Dec 2026: no upsell before value is shown).
  if(data.proposal){L.newPage();proposalPages(L,data,contents,{refs:true});}
 }else{
  L.newPage();const heads=new Set(sectionHeadings);
  textFlow(L,data.report,{headings:heads,contents});
  if(data.llm_handoff)handoffPage(L,contents);
  extras(L,data,contents);
 }
 // Contents go in after the cover once every page is placed: 26 entries a page; none for a document with one heading.
 const per=26,k=contents.length>=2?Math.ceil(contents.length/per):0;
 if(k){for(const e of contents)e.page+=k;const pages=Array.from({length:k},()=>({cmds:[],kind:'contents',running:''}));L.pages.splice(1,0,...pages);pages.forEach((p,i)=>contentsPage(L,p,contents.slice(i*per,(i+1)*per),i>0));}
 for(const f of L.later)f();
 L.finishPanels();headerFooter(L,{sha,label:(documentTitle===DEFAULT_TITLE?'SPRY AI Blueprint':'SPRY AI Blueprint · companion document')+(sampleLabel?' · '+sampleLabel:'')});
 return serialize(L.pages,documentTitle);
}
function firstStep(L,wins,contents,names){
 const r=wins.records[0],get=k=>r.fields.find(f=>f.key===k)?.value||'';
 // A summary that ran a few lines over (its confirm note) is followed on that page, never left alone on it (buyer
 // read 6 Dec 2026: page 4 held one box).
 partBreak(L);sectionOpen(L,'Your first step this week',{eyebrow:'Start here',dek:'The first of the three quick wins in this Blueprint.',contents,entry:'Your first step this week'});
 const wf=get('workflow id');if(wf){L.caps(M,L.y-8,'Workflow '+wf.replace(/^W/,'')+(names[wf]?' · '+names[wf]:''),{color:C.green});L.y-=20;}
 L.para(get('action'),{size:18,leading:23,color:C.forest});L.y-=14;
 const steps=listItems(get('steps'))||sentences(get('steps'));
 L.caps(M,L.y-8,'Steps',{color:C.forest});L.y-=20;
 steps.forEach((s,i)=>{L.need(30);const top=L.y;L.circle(M+9,top-9,9,C.forest);const k=String(i+1);L.text(M+9-L.width(k,9)/2,top-12.2,k,{font:'F2',size:9,color:C.oat,actual:false});L.para(s,{x:M+28,width:CW-28,size:10.4,leading:14.8});L.y=Math.min(L.y,top-22)-8;});
 L.y-=8;const w=(CW-14)/2,top=L.y;let low=top;
 [['What you will have',get('output')],['How you know it worked',get('verification')]].forEach(([label,v],i)=>{if(!v)return;L.y=top;const x=M+i*(w+14);L.rule(x,top,x+w,C.forest,0.8);L.caps(x,top-14,label,{color:C.forest});L.y=top-24;L.para(v,{x,width:w,size:9.8,leading:14});low=Math.min(low,L.y);});
 L.y=low-12;
 for(const f of r.fields)if(!['workflow id','action','steps','output','verification'].includes(f.key))row(L,fieldLabel(f.key),f.value);
 fromIntake(L,r.evidence);L.y-=6;confirmNote(L,nonEmpty(r.unknowns).map(text=>({text})));
 const rest=wins.records.slice(1);
 if(rest.length){L.need(80);L.caps(M,L.y-8,'Then',{color:C.forest});L.y-=20;
  for(const x of rest){const a=x.fields.find(f=>f.key==='action')?.value;if(!a)continue;L.need(20);L.rect(M+1,L.y-9,5,5,C.green);L.para(a,{x:M+16,width:CW-16,size:10.2,leading:14.4});L.y-=4;}
  const p=L.page,y=L.y;L.later.push(()=>{const e=contents.find(c=>c.title==='Three quick wins');if(!e)return;const save=L.page;L.page=p;L.text(M+16,y-6,`Each one in full: Three quick wins, page ${e.page}.`,{font:'F4',size:8.4,color:C.muted,actual:false});L.page=save;});L.y-=20;}
}
// The last page: what the buyer does next, never raw notes (her read of the sample, 5 Dec 2026). Terms as the site
// states them: questions to hello@, the Blueprint fee credited toward the $10,000 installation for eligible customers
// (faq.html), the optional 45-minute call in small print (her ruling 5 Dec 2026).
const CONTACT=REPLY_TO;
// A new part (the handoff, the closing page) starts on a fresh page, unless the page so far holds only a short tail of
// the part before (a confirm note, a last paragraph): then it follows on that page, so no page carries a few lines
// alone (her read of the sample, 5 Dec 2026: a page held only "What this does not do"; sources follow the same way).
const TAIL=260,SECTION_ROOM=240;
function partBreak(L,tail=TAIL){if(L.y<TOP-tail)L.newPage();}
// One page about the AI handoff file, in place of the handoff itself (buyer read 6 Dec 2026: it was reprinted over eight
// pages, so setup steps appeared six times). The how-to lines match the file's own setup blocks.
function handoffPage(L,contents){
 partBreak(L);L.need(330);
 sectionOpen(L,'Your AI handoff file',{eyebrow:'Bring your own AI',dek:'One file that lets your own AI assistant work from this Blueprint.',contents});
 L.para(`In your Blueprint workspace, choose “Download your AI handoff and setup files”. The file is ${HANDOFF_FILE}. It carries this Blueprint’s workflows, steps, boundaries and acceptance checks in a form an AI assistant can follow, and it ends with ready-made setup text for each assistant, so nothing has to be retyped from this PDF.`,{size:10.4,leading:15});L.y-=10;
 for(const [label,text] of [['ChatGPT','Make a Project, paste the ChatGPT block from the end of the file into its instructions, and add the file to its files.'],['Claude','Make a Project, paste the CLAUDE.md block into its instructions, and add the file to its knowledge.'],['Gemini','Make a Gem, paste the Gemini block into its instructions, and add the file under Knowledge.']])row(L,label,text);
 L.y-=4;L.para('Then ask it to start with your first workflow. Before you add the file, check your AI provider’s data settings: the file quotes your own intake answers.',{size:9.2,leading:13.2,color:C.muted});L.y-=10;
}
function closing(L,contents,{proposal=false}={}){
 // The closing page stands alone unless the page before holds under about six lines.
 partBreak(L,110);L.need(340);sectionOpen(L,'What happens next',{eyebrow:'Next',dek:'Where to start, who to ask, and how our team can help you put it in place.',contents});
 const steps=[
  ['Start with your first step','The first of your three quick wins is set out step by step near the front of this Blueprint, with how you will know it worked.'],
  ['Ask us anything in this Blueprint','Email '+CONTACT+'. Our team will answer your questions about any section, figure or source.'],
  ['Have our team install it','If you want us to build it with you, the $1,500 you paid for this Blueprint can count toward the $10,000 30-day installation for eligible customers, under the installation agreement. Write to '+CONTACT+' to start.'],
 ];
 let ref=null,credit=null;
 steps.forEach(([title,text],i)=>{L.need(60);const top=L.y;L.circle(M+11,top-11,11,C.forest);const k=String(i+1);L.text(M+11-L.width(k,10)/2,top-14.6,k,{font:'F2',size:10,color:C.oat,actual:false});
  L.para(title,{x:M+34,width:CW-34,size:13,leading:17,font:'F2',color:C.forest});L.y-=2;L.para(text,{x:M+34,width:CW-34,size:10.6,leading:15.4});
  if(i===0){ref={page:L.page,y:L.y};L.y-=14;}if(i===2&&proposal){credit={page:L.page,y:L.y};L.y-=14;}L.y=Math.min(L.y,top-26)-16;});
 L.later.push(()=>{const e=contents.find(c=>c.title===PROPOSAL_TITLE);if(!e||!credit)return;const save=L.page;L.page=credit.page;L.text(M+34,credit.y-9,`Your implementation proposal, page ${e.page}, shows the credit applied.`,{font:'F4',size:8.4,color:C.muted,actual:false});L.page=save;});
 // The page number is known only once the contents pages are placed.
 L.later.push(()=>{const e=contents.find(c=>c.title==='Your first step this week');if(!e)return;const save=L.page;L.page=ref.page;L.text(M+34,ref.y-9,`Your first step this week: page ${e.page}.`,{font:'F4',size:8.4,color:C.muted,actual:false});L.page=save;});
 L.y-=6;L.rule(M,L.y,R,C.line,0.5);L.y-=14;
 L.para('Optional: a 45-minute call with our team about this Blueprint, at no extra charge and subject to availability. Ask for it at '+CONTACT+'. Never required.',{size:8.2,leading:11.4,font:'F4',color:C.muted});
 if(L.y>BOTTOM+70){L.text(M,BOTTOM+30,'We Keep You Spry',{font:'F2',size:12,color:C.forest,actual:false});L.text(M,BOTTOM+14,'We build it. We teach you. You own it.  ·  wekeepyouspry.com',{size:8.6,color:C.muted,actual:false});}
}
// Never "Approved": the buyer has approved nothing yet (buyer read 6 Dec 2026).
const PROPOSAL_TITLE='Implementation proposal (optional)';
function proposalPages(L,data,contents,{refs=false}={}){
 L.need(220);sectionOpen(L,PROPOSAL_TITLE,{dek:'If you want our team to put this Blueprint in place for you.',contents});let text=buyerSourceCitations(data.proposal,data.report).replace(/^\s*implementation proposal\s*\n/i,'');
 // "(Build specifications)" names a Blueprint section: print its page. The proposal is the last entry, so the contents
 // pages to come are counted from the entries already placed. A section the PDF prints inside "How each workflow runs"
 // points there.
 if(refs){const k=contents.length>=2?Math.ceil(contents.length/26):0;
  text=text.replace(/\(([^()]+)\)/g,(all,inner)=>{const names=[...new Set(inner.split(', ').map(n=>MERGED.includes(n)&&contents.some(c=>c.title===MERGED_TITLE)?MERGED_TITLE:n))];const pages=names.map(n=>contents.find(c=>c.title===n&&c.title!==PROPOSAL_TITLE));if(pages.some(p=>!p))return all;return '('+names.map((n,i)=>n+', page '+(pages[i].page+k)).join('; ')+')';});}
 textFlow(L,text);
}
function ownerNote(L,data,contents){L.need(160);sectionOpen(L,'A note from our team',{contents});for(const l of buyerSourceCitations(data.owner_notes,data.report).split('\n'))l?L.para(l,{size:10.4,leading:15}):L.y-=8;}
function extras(L,data,contents){if(data.proposal)proposalPages(L,data,contents);if(data.owner_notes)ownerNote(L,data,contents);}

