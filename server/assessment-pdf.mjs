// The Blueprint PDF a buyer receives: laid out like a consulting deliverable from the exact published text.
// Display only. The stored, hashed report, the JSON and the workbook are unchanged. The text is parsed with the same
// reader the buyer's web workspace uses (assets/blueprint-view.js); text that does not fit that shape (decision-packet
// documents, legacy reports) is laid out line by line with the same type, cover, header and footer.
// Standard PDF fonts only (WinAnsi). ActualText keeps the original Unicode of every customer line.
import {REPLY_TO} from './contact.mjs';
import {POLICY_VERSION,PROVIDER_SENTENCE,REMEDY_SENTENCE} from './contract-library.mjs';
import {parseBlueprint,splitApproach,fieldLabel,plainDate,NOT_QUOTED} from '../assets/blueprint-view.js';
import {soloBuyer,buyerSourceCitations,citeDeep,maskLicenseSkus} from './buyer-voice.mjs';
import {buyerFamily} from './assessment-structure.mjs';
import {pageOneFigures,pageOneBusiness,scenarioCashNote} from './assessment-financial.mjs';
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
// A spaced " | " column divider prints as a middle dot: Helvetica's bar reads as a capital I ("Exception type I Standard
// description", buyer read 10 Dec 2026). Display only; the copied text (ActualText) keeps the original character.
const DIVIDER=/(^|\s)\|(?=\s|$)/g;
function pdfDisplay(s){s=String(s);return graphemes(s.includes('|')?s.replace(DIVIDER,'$1·'):s).map(g=>{const normalized=g.normalize('NFC');return [...normalized].map(c=>{const n=c.codePointAt(0);if(c==='−')return '-';if(representable(c))return c;if(c==='\t')return ' ';return '[U+'+n.toString(16).toUpperCase().padStart(4,'0')+']';}).join('');}).join('');}
function pdfString(s){return '('+[...s].map(c=>{const n=winAnsi.get(c)??c.codePointAt(0);return n>=128?'\\'+n.toString(8).padStart(3,'0'):'()\\'.includes(c)?'\\'+c:c;}).join('')+')';}
// Wrap original code points, accounting for the width of their visible fallback. n is the line width in 1/1000 em.
function wrap(s,n){
 const out=[];
 // A pathological combining-mark cluster can exceed the entire printable width. Split only such clusters.
 const chars=graphemes(s).flatMap(g=>displayWidth(pdfDisplay(g))>n?[...g]:[g]);let offset=0;
 while(offset<chars.length){
  let end=offset,width=0,lastSpace=-1,lastPunct=-1;
  while(end<chars.length){
   const visible=pdfDisplay(chars[end]);
   if(end>offset&&width+displayWidth(visible)>n)break;
   width+=displayWidth(visible);end++;
   const c=chars[end-1];
   if(c===' '||c==='\t')lastSpace=end;
   else if(c==='-'||c==='/'||c==='–'||c==='—')lastPunct=end;
  }
  let hardBreak=false;
  if(end<chars.length){
   if(lastSpace>offset)end=lastSpace;
   else if(lastPunct>offset)end=lastPunct;
   else{
    hardBreak=true;
    const dashW=displayWidth('-');
    while(end>offset+2&&width+dashW>n){end--;width-=displayWidth(pdfDisplay(chars[end]));}
    let tokEnd=end;while(tokEnd<chars.length&&!/[\s\-\/–—]/.test(chars[tokEnd]))tokEnd++;
    if(tokEnd-end<=2&&end-offset>=4)end-=Math.min(end-offset-2,3-(tokEnd-end));
   }
  }
  const raw=chars.slice(offset,end).join('');
  const disp=pdfDisplay(raw)+(hardBreak&&/[A-Za-z0-9]$/.test(raw)&&/^[A-Za-z0-9]/.test(chars[end]||'')?'-':'');
  out.push({raw,display:disp});offset=end;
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
// Steps for the first quick win: a numbered value as its list; else its sentences, except that a numbered list run
// inline after a colon ("paste one line per row in column A: 1. … 2. …") stays with the sentence that introduces it, one
// item a line, never split into stray steps ending "; 2." (buyer read 10 Dec 2026).
export function stepItems(v){
 v=String(v||'');const whole=listItems(v);if(whole)return whole;
 const at=v.search(/:\s+1[.)]\s+/),items=at<0?null:listItems(v.slice(at+1).trim());
 if(!items||items.length<2)return sentences(v);
 const pre=sentences(v.slice(0,at+1));
 return [...pre.slice(0,-1),[pre.at(-1)||'',...items.map((x,i)=>(i+1)+'. '+x.replace(/[;,]\s*$/,''))].join('\n')];
}
const f2=v=>Number(v.toFixed(2));

// The width the layout measures a line at (tests check nothing runs past the right margin with it).
export const textWidth=(s,size,spacing=0)=>displayWidth(pdfDisplay(s))*size/1000+spacing*Math.max(0,[...s].length-1);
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
 width(s,size,spacing=0){return textWidth(s,size,spacing);}
 rect(x,y,w,h,color){this.add(`${color} rg ${f2(x)} ${f2(y)} ${f2(w)} ${f2(h)} re f`);}
 rule(x1,y,x2,color=C.line,w=0.5){this.add(`${w} w ${color} RG ${f2(x1)} ${f2(y)} m ${f2(x2)} ${f2(y)} l S`);}
 circle(cx,cy,r,color){const k=0.5523*r;this.add(`${color} rg ${f2(cx+r)} ${f2(cy)} m ${f2(cx+r)} ${f2(cy+k)} ${f2(cx+k)} ${f2(cy+r)} ${f2(cx)} ${f2(cy+r)} c ${f2(cx-k)} ${f2(cy+r)} ${f2(cx-r)} ${f2(cy+k)} ${f2(cx-r)} ${f2(cy)} c ${f2(cx-r)} ${f2(cy-k)} ${f2(cx-k)} ${f2(cy-r)} ${f2(cx)} ${f2(cy-r)} c ${f2(cx+k)} ${f2(cy-r)} ${f2(cx+r)} ${f2(cy-k)} ${f2(cx+r)} ${f2(cy)} c f`);}
 lines(s,width,size){return wrap(s,Math.floor(width*1000/size));}
 // A paragraph that may run across pages; splits pilcrow / newline markers cleanly so zero literal ¶ ever prints.
 para(s,{x=M,width=CW,size=10,leading=size*1.45,font='F1',color=C.ink,actual=true}={}){
  const parts=String(s).includes('¶')||String(s).includes('\\n')||String(s).includes('\n')?paragraphs(s):[String(s)];
  parts.forEach((p,idx)=>{for(const seg of this.lines(p,width,size)){this.need(leading);this.text(x,this.y-size,seg,{font,size,color,actual});this.y-=leading;}if(idx<parts.length-1)this.y-=3;});
 }
 // Small caps that never run past the right margin (or the width given): a label too long for one line wraps between
 // words ("…PREPARE PRIVATE ADOPTION ISSU" was clipped at the page edge, buyer read 10 Dec 2026); a single word wider
 // than the room shrinks. Returns the extra height the wrapped lines took, so a caller in the flow moves down by it.
 caps(x,y,s,{size=7.5,color=C.green,spacing=1.1,width=R-x}={}){
  const t=String(s).toUpperCase(),lead=size*1.5,fit=w=>this.width(w,size,spacing)<=width;
  const lines=[];let cur='';for(const w of t.split(/\s+/).filter(Boolean)){const next=cur?cur+' '+w:w;if(cur&&!fit(next)){lines.push(cur);cur=w;}else cur=next;}lines.push(cur);
  lines.forEach((l,i)=>{const k=fit(l)?1:width/this.width(l,size,spacing);this.text(x,y-i*lead,l,{font:'F2',size:size*k,color,spacing:spacing*k,actual:false});});
  return (lines.length-1)*lead;
 }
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
const DISPLAY_HEADINGS=Object.freeze({'Technology alternatives':'Other tools we weighed','Implementation options':'Options we weighed'});
const displayHeading=h=>DISPLAY_HEADINGS[h]||h;
export function cleanBuyerText(s){
 if(typeof s!=='string')return s;
 return s
  .replace(/\bTechnology alternatives\b/g,'Other tools we weighed')
  .replace(/\bImplementation options\b/g,'Options we weighed')
  .replace(/\bnot (?:in the supplied evidence|on a supplied list)\b/gi,'not yet verified')
  .replace(/\bheld as evidence source\s+/gi,'listed in source ');
}
function cleanBuyerSections(sections){
 for(const s of sections){
  for(const r of s.records||[]){
   for(const f of r.fields||[])f.value=cleanBuyerText(f.value);
   r.evidence=(r.evidence||[]).map(cleanBuyerText);
   r.unknowns=(r.unknowns||[]).map(cleanBuyerText);
  }
  for(const it of s.financial||[]){
   if(typeof it.text==='string')it.text=cleanBuyerText(it.text);
   if(typeof it.label==='string')it.label=cleanBuyerText(it.label);
  }
  for(const e of s.appendix||[]){
   for(const p of e.pairs||[])p.text=cleanBuyerText(p.text);
   e.lines=(e.lines||[]).map(cleanBuyerText);
  }
 }
}
function sectionRawText(s){
 const parts=[];
 for(const r of s.records||[]){
  for(const f of r.fields||[])parts.push(f.value);
  for(const u of r.unknowns||[])parts.push(u);
  for(const e of r.evidence||[])parts.push(e);
 }
 for(const it of s.financial||[])if(typeof it.text==='string')parts.push(it.text);
 return maskLicenseSkus(parts.join('\n'));
}
function enrichAppendixUsedFor(sections,rawTexts,report){
 const app=sections.find(s=>s.appendix);if(!app?.appendix?.length)return;
 const vendorToOrig=new Map();
 if(typeof report==='string'){for(const m of report.matchAll(/^(E[1-9]\d?) — (.+)$/gm))vendorToOrig.set(m[2].trim(),m[1]);}
 app.appendix.forEach((e,i)=>{
  const idx=e.n||i+1;
  const vendor=String(e.title||'').replace(/^\d+\.\s*/,'').trim();
  const origId=vendorToOrig.get(vendor)||null;
  const srcRe=new RegExp(`\\bsources?\\s+(?:\\d+\\s*(?:,|and|&|or)\\s*)*${idx}\\b`,'i');
  const eIdxRe=new RegExp(`\\bE${idx}\\b`);
  const origRe=origId?new RegExp(`\\b${origId}\\b`):null;
  const citedIn=[];
  for(const s of sections){
   if(s.appendix)continue;
   const raw=rawTexts.get(s)||'';
   const post=sectionRawText(s);
   if(srcRe.test(post)||eIdxRe.test(raw)||(origRe&&origRe.test(raw))){
    const label=displayHeading(s.heading);
    if(!citedIn.includes(label))citedIn.push(label);
   }
  }
  const usedPair=(e.pairs||[]).find(p=>p.label==='Used for');
  if(!usedPair)return;
  if(/^Checked for this Blueprint; not cited in the text\.?$/i.test(usedPair.text.trim())){
   usedPair.text=citedIn.length?citedIn.join('; '):'Checked for this Blueprint';
  }else if(citedIn.length){
   const missing=citedIn.filter(h=>!usedPair.text.toLowerCase().includes(h.toLowerCase()));
   if(missing.length)usedPair.text=usedPair.text.replace(/\.$/,'')+'; '+missing.join('; ')+'.';
  }
 });
}
// keep: room the content right after the opener needs on the same page (a table's header and first row), so the title
// never sits alone at a page foot over a table that moves on whole.
function sectionOpen(L,title,{eyebrow,dek,contents,entry,keep=0}={}){
 title=displayHeading(title);entry=entry?displayHeading(entry):title;
 L.need(Math.max(150,Math.min(keep,TOP-BOTTOM-40)));if(L.y<TOP-4)L.y-=18;
 if(L.y<TOP-4){L.rule(M,L.y+8,R,C.line,0.6);}
 // The running head names the section the page belongs to: one that opens near the top, below only a short tail of the
 // section before (partBreak's tail), takes the page (the sample's page 33 held three handoff lines, then the sources).
 L.section=title;if(L.y>=TOP-TAIL)L.page.running=title;
 if(contents)contents.push({title:entry,eyebrow:eyebrow||'',page:L.pageNo});
 if(eyebrow){L.y-=20+L.caps(M,L.y-8,eyebrow);}
 L.para(title,{size:24,leading:29,color:C.forest});
 if(dek){L.y-=2;L.para(dek,{size:12.5,leading:17,font:'F3',color:C.muted});}
 L.y-=14;
}
// Greedy wrap between words only (wrap() may split a long word to fill a line, which a label must never do).
function wordLines(L,s,width,size){const out=[];let cur='';for(const w of s.split(/\s+/).filter(Boolean)){const next=cur?cur+' '+w:w;if(cur&&L.width(next,size)>width){out.push(cur);cur=w;}else cur=next;}if(cur||!out.length)out.push(cur);return out.map(raw=>({raw,display:pdfDisplay(raw)}));}
// Draws lines ({h, draw}) down the page. A page break never leaves fewer than `carry` lines alone on the next page:
// near the end, the break comes early enough that the last lines travel together.
const KEEP_ROW=110;
function flowLines(L,ops,carry){
 let rest=ops.reduce((n,o)=>n+o.h,0);
 ops.forEach((op,i)=>{if(i>0&&ops.length-i<=carry&&rest>L.y-BOTTOM)L.newPage();else L.need(op.h);op.draw();L.y-=op.h;rest-=op.h;});
}
// Label column + value column, as in a consulting specification table.
const LABEL_W0=118,GUTTER0=14;
const SOLO_LABELS=Object.freeze({'Team roles':'Roles'});
// compact: the reference rows inside "How each workflow runs" and the prompt library, at 9 pt (never under the 8.8 pt of
// the money table), so a workflow fits about one page (buyer bar, 6 Dec 2026: shorter and denser).
function row(L,label,value,{x=M,width=CW,compact=false}={}){
 if(L.solo&&SOLO_LABELS[label])label=SOLO_LABELS[label];
 const LABEL_W=compact?100:LABEL_W0,GUTTER=compact?10:GUTTER0;
 const vx=x+LABEL_W+GUTTER,vw=width-LABEL_W-GUTTER,size=compact?9:9.6,leading=compact?12.4:13.6;
 const paras=paragraphs(value);
 const items=paras.length===1?listItems(paras[0]):null;
 // Labels wrap only between words: a word wider than the column shrinks the label type ("CUSTOMER DEPENDENCIE S", buyer
 // read 6 Dec 2026). Measured at 8.4 for 7.4 caps with 0.7 letter spacing.
 const text=label.toUpperCase().replace(/\s*\/\s*/g,' / '),widest=Math.max(...text.split(/\s+/).map(w=>L.width(w,8.4))),k=Math.min(1,(LABEL_W-4)/widest);
 const labelSegs=wordLines(L,text,LABEL_W-4,8.4*k),labelSize=7.4*k;
 // The value as lines, each with its height, so the row can be kept whole when short and never leave a line or two
 // alone on the next page (buyer read 10 Dec 2026: "[sponsor name]" stranded on a page of its own).
 const ops=[],num=(i,s,j,gap)=>ops.push({h:leading+gap,draw:()=>{if(j===0)L.text(vx,L.y-size,String(i+1)+'.',{font:'F2',size,color:C.green,actual:false});L.text(vx+16,L.y-size,s,{size});}});
 const list=its=>its.forEach((it,i)=>{const segs=L.lines(it,vw-16,size);segs.forEach((s,j)=>num(i,s,j,j===segs.length-1?2:0));});
 if(items)list(items);
 else paras.forEach((p,pi)=>{const pItems=paras.length>1?listItems(p):null,start=ops.length;
  if(pItems)list(pItems);else for(const s of L.lines(p,vw,size))ops.push({h:leading,draw:()=>L.text(vx,L.y-size,s,{size})});
  if(pi<paras.length-1&&ops.length>start)ops.at(-1).h+=3;});
 const total=ops.reduce((n,o)=>n+o.h,0),labelH=labelSegs.length*11;
 if(total<=KEEP_ROW)L.need(Math.max(labelH,total)+8);else L.need(Math.max(labelH,Math.min(ops.length,3)*leading)+8);
 const top=L.y,startPage=L.page;labelSegs.forEach((s,i)=>L.caps(x,top-8.5-i*11,s.display,{size:labelSize,color:C.muted,spacing:0.7*k}));
 flowLines(L,ops,3);
 // A value that ran onto the next page ends where it ends; the label height only counts on the page it started.
 if(L.page===startPage)L.y=Math.min(L.y,top-labelSegs.length*11-2);L.y-=compact?3:5;L.rule(x,L.y+1,x+width,C.line,0.4);L.y-=compact?4:6;
}
// ---- Compact tables (buyer bar, 6 Dec 2026: reference sections as tables, each fact once) ----
// cols: [{label,w}]; a cell is a list of parts {text,font,color,caps,gap}. Each column's lines are drawn in turn down the
// page; a row taller than the room left runs onto the next page with the header repeated, so nothing is cut.
const T_SIZE=9,T_LEAD=12.4,T_PAD=5,ROW_KEEP=200;
function cellLines(L,parts,w){
 const out=[];for(const p of parts){if(!p||!p.text)continue;const gap=p.gap||0;
  const chunks=p.caps?[String(p.text)]:paragraphs(p.text);
  chunks.forEach((chunk,ci)=>{const g=ci===0?gap:3;
   const segs=p.caps?wordLines(L,chunk.toUpperCase(),w,7.4):L.lines(chunk,w,T_SIZE);
   segs.forEach((seg,j)=>out.push(p.caps?{seg,caps:true,color:p.color||C.green,h:(j?0:g)+10,dy:(j?0:g)+7}:{seg,font:p.font||'F1',color:p.color||C.ink,h:(j?0:g)+T_LEAD,dy:(j?0:g)+T_SIZE}));});}
 return out;
}
// A table row never splits across pages when a fresh page holds it whole (coordinator's buyer read of the champion
// replay, 11 Dec 2026: a roadmap row split across pages 38-39). Only a row taller than a whole page still splits, and it
// starts on the current page only with ROW_KEEP of room, as before.
export function rowMovesOn(y,h,headH){const room=TOP-headH-2-BOTTOM-8;return h<=room?y-h-8<BOTTOM:y-Math.min(h,ROW_KEEP)<BOTTOM;}
function table(L,cols,rows){
 const xs=[];let x=M;for(const c of cols){xs.push(x);x+=c.w;}
 const headSegs=cols.map(c=>wordLines(L,c.label.toUpperCase(),c.w-T_PAD*2,7.6)),headH=Math.max(...headSegs.map(s=>s.length))*9.5+8;
 const head=()=>{const t=L.y;L.rule(M,t,R,C.forest,0.8);headSegs.forEach((s,i)=>s.forEach((g,j)=>L.caps(xs[i]+T_PAD,t-10-j*9.5,g.display,{size:6.8,color:C.forest,spacing:0.5})));L.y=t-headH;L.rule(M,L.y+2,R,C.line,0.5);L.y-=2;};
 const body=rows.map(r=>r.map((cell,i)=>cellLines(L,cell,cols[i].w-T_PAD*2)));
 const height=ls=>ls.reduce((n,l)=>n+l.h,0)+8;
 // The header goes down only with room for its first row by the same rule each row uses, so a header never sits alone
 // at a page foot over a row that then moves on (buyer read 10 Dec 2026).
 if(body.length&&rowMovesOn(L.y-headH-2,Math.max(...body[0].map(height)),headH))L.newPage();head();
 for(const cells of body){
  const h=Math.max(...cells.map(height));if(rowMovesOn(L.y,h,headH)){L.newPage();head();}
  const idx=cells.map(()=>0);
  for(;;){const t=L.y-4;let low=t;
   cells.forEach((ls,i)=>{let y=t;while(idx[i]<ls.length&&y-ls[idx[i]].h>=BOTTOM){const l=ls[idx[i]];if(l.caps)L.caps(xs[i]+T_PAD,y-l.dy,l.seg.display,{size:6.8,color:l.color,spacing:0.5});else L.text(xs[i]+T_PAD,y-l.dy,l.seg,{font:l.font,size:T_SIZE,color:l.color});y-=l.h;idx[i]++;}low=Math.min(low,y);});
   if(cells.every((ls,i)=>idx[i]>=ls.length)){L.y=low-4;L.rule(M,L.y,R,C.line,0.4);L.y-=1;break;}
   L.newPage();head();}
 }
 L.y-=10;
}
// Column widths in proportion to how much each column holds (the square root, so a long column cannot starve the rest).
function widths(total,texts,min=64){
 const weight=texts.map(t=>Math.sqrt(Math.max(12,t.reduce((n,v)=>n+String(v||'').length,0)/Math.max(1,t.length))));const sum=weight.reduce((a,b)=>a+b,0);
 let w=weight.map(v=>Math.max(min,total*v/sum));const over=w.reduce((a,b)=>a+b,0)-total;if(over>0){const free=w.map(v=>v-min),fs=free.reduce((a,b)=>a+b,0)||1;w=w.map((v,i)=>v-over*free[i]/fs);}return w;
}
const leadCell=(r,lead,names)=>{if(lead!=='workflow id')return [{text:get(r,lead),font:'F2',color:C.forest}];const id=get(r,'workflow id');
 return id?[{text:'Workflow '+id.replace(/^W/,''),caps:true},{text:names[id]||'',font:'F2',color:C.forest}]:[{text:'All workflows',font:'F2',color:C.forest}];};
// A reference section as one table: a row per record, the first column naming it. A value every row shares prints once
// above the table; more than four varying fields make a second table, so no column is too thin to read. Intake quotes
// print once under the table and the unknowns go in the confirm note, so nothing the record holds is dropped.
function fieldTable(L,s,names,{lead='workflow id',labels={},skip=[]}={}){
 const recs=s.records,keys=[];for(const r of recs)for(const f of r.fields)if(f.key!==lead&&!skip.includes(f.key)&&!keys.includes(f.key))keys.push(f.key);
 const label=k=>labels[k]||fieldLabel(k);
 const same=recs.length>1?keys.filter(k=>{const v=recs.map(r=>norm(get(r,k)));return v[0]&&v.every(x=>x===v[0]);}):[];
 if(same.length){L.need(110);L.caps(M,L.y-8,lead==='workflow id'?'The same for every workflow':'The same for every row',{color:C.forest});L.y-=16;for(const k of same)row(L,label(k),get(recs[0],k),{compact:true});L.y-=8;}
 const vary=keys.filter(k=>!same.includes(k)),leadW=lead==='workflow id'?104:112;
 for(let i=0;i<vary.length;i+=4){const part=vary.slice(i,i+4);
  const w=widths(CW-leadW,part.map(k=>recs.map(r=>get(r,k))));
  table(L,[{label:lead==='workflow id'?'Workflow':label(lead),w:leadW},...part.map((k,j)=>({label:label(k),w:w[j]}))],recs.map(r=>[leadCell(r,lead,names),...part.map(k=>[{text:get(r,k)}])]));}
 const quotes=[];for(const r of recs)for(const q of r.evidence)if(!quotes.includes(q))quotes.push(q);fromIntake(L,quotes);L.y-=6;
 confirmNote(L,recs.flatMap(r=>nonEmpty(r.unknowns).map(text=>({title:recs.length>1?(lead==='workflow id'?wfLabel(get(r,'workflow id'),names):get(r,lead))||null:null,text}))));
}
// "1. Do this. 2. Then that." becomes a numbered list; anything else stays prose.
function listItems(v){const marks=[...v.matchAll(/(?:^|\s)(\d{1,2})[.)]\s+/g)];if(marks.length<2||marks[0].index!==0||marks.some((m,i)=>Number(m[1])!==i+1))return null;return marks.map((m,i)=>v.slice(m.index+m[0].length,i+1<marks.length?marks[i+1].index:v.length).trim());}
// Buyer read of the p4 PDF on b4cdbc9 (11 Dec 2026, page 20): the TRADEOFF cell printed Buy, Configure, Build and Hybrid
// as one paragraph. A tradeoff written as options ("BUY: cost is ...; maintenance ...; ... CONFIGURE: ...") prints as one
// table row per option and one short column per criterion the writer weighed, with the chosen option (the record's
// RECOMMENDED pick) marked. A clause that names no criterion stays with the one before it, so no words are dropped; any
// other shape keeps the plain labelled row.
const CRITERIA=[['cost','Cost',/^cost\b/i],['upkeep','Upkeep',/^(?:maintenance|upkeep)\b/i],['privacy','Privacy',/^(?:privacy|security)\b/i],['fit','Fit',/^fit\b/i],['lockin','Lock-in',/^lock[- ]?in\b/i],['effort','Effort',/^effort\b/i]];
const CRITERION_LEAD=/^(?:cost|maintenance|upkeep|privacy and security|privacy|security|fit with (?:the )?existing systems|fit|lock[- ]?in|effort)\s+(?:(?:is|are|stays?)\s+)?/i;
export function tradeoffRows(value,approach=''){
 const opts=splitApproach(String(value||''));if(!opts)return null;const pick=(splitApproach(String(approach||''))||[]).find(o=>o.recommended)?.label;
 const rows=[];
 for(const o of opts){const cells={};let last=null;
  for(const raw of o.text.split(/;\s+/)){const clause=raw.trim();if(!clause)continue;const c=CRITERIA.find(([,,re])=>re.test(clause)),key=c?c[0]:last;if(!key)return null;
   const short=c?clause.replace(CRITERION_LEAD,''):clause,text=(short||clause).charAt(0).toUpperCase()+(short||clause).slice(1);
   cells[key]=cells[key]?cells[key]+'; '+text:text;last=key;}
  rows.push({label:o.label,chosen:o.recommended||o.label===pick,cells});}
 const used=CRITERIA.filter(([k])=>rows.some(r=>r.cells[k]));
 return used.length>=3?{rows,criteria:used.map(([k,label])=>({k,label}))}:null;
}
function tradeoffTable(L,value,approach){
 const t=tradeoffRows(value,approach);if(!t)return false;const leadW=66;
 L.need(60);L.y-=18+L.caps(M,L.y-8.5,'Tradeoff',{size:7.4,color:C.muted,spacing:0.7});
 const w=widths(CW-leadW,t.criteria.map(c=>t.rows.map(r=>r.cells[c.k]||'')),56);
 table(L,[{label:'Option',w:leadW},...t.criteria.map((c,i)=>({label:c.label,w:w[i]}))],t.rows.map(r=>[[{text:r.label,font:'F2',color:C.forest},...(r.chosen?[{text:'Chosen',caps:true,color:C.green,gap:3}]:[])],...t.criteria.map(c=>[{text:r.cells[c.k]||'—'}])]));
 L.y-=6;return true;
}
function options(L,value,label='Options considered',compact=false){
 const opts=splitApproach(value);if(!opts)return false;const ts=compact?9:9.6,tl=compact?12.4:13.6;
 L.need(40);L.y-=18+L.caps(M,L.y-8.5,label.replace(/\s*\/\s*/g,' / '),{size:7.4,color:C.muted,spacing:0.7});
 for(const o of opts){
  const draw=pad=>{const x=M+(o.recommended?pad:0),w=CW-(o.recommended?pad*2:0);L.need(28);L.text(x,L.y-10,o.label,{font:'F2',size:10,color:C.forest});if(o.recommended)L.caps(x+L.width(o.label,10)+10,L.y-9.5,'Recommended',{size:7,color:C.green});L.y-=compact?13:15;L.para(o.text.charAt(0).toUpperCase()+o.text.slice(1),{x,width:w,size:ts,leading:tl});};
  if(o.recommended)L.panel(draw,{fill:C.paleLime,pad:compact?8:10,bar:C.green});else{draw(0);L.y-=compact?5:8;}
 }
 L.rule(M,L.y+3,R,C.line,0.4);L.y-=8;return true;
}
const nonEmpty=xs=>xs.filter(u=>u&&!/^none\.?$/i.test(u.trim()));
function fromIntake(L,quotes,{x=M,width=CW}={}){for(const q of quotes){L.need(16);L.para('From your intake: “'+q+'”',{x,width,size:8.6,leading:12,font:'F4',color:C.muted});}}
const CONFIRM_STOP=new Set('the and for with that this from into onto over under before after during each every any all are was were will must need needs should can may not yet still confirm confirmed confirms assume assumes assumed assumption assumptions check checks checked verify verified verifies'.split(' '));
function confirmTokens(s){
 return new Set(String(s||'').toLowerCase().replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(w=>w.length>=3&&!CONFIRM_STOP.has(w)).map(w=>w.length>=6?w.replace(/(?:ings?|ies|es|ed|s)$/,'').replace(/i$/,'y'):w.length>=5?w.replace(/(?:ed|s)$/,''):w));
}
function nearDuplicateConfirm(a,b){
 if(a.norm===b.norm)return true;
 if(a.norm.length>=20&&b.norm.length>=20&&(a.norm.includes(b.norm)||b.norm.includes(a.norm)))return true;
 const sa=a.tokens,sb=b.tokens;if(sa.size<2||sb.size<2)return false;
 let inter=0;for(const t of sa)if(sb.has(t))inter++;
 const union=sa.size+sb.size-inter,minSize=Math.min(sa.size,sb.size);
 return (union>0&&inter/union>=0.40)||(minSize>=2&&inter/minSize>=0.65);
}
export function dedupeConfirmItems(items,{max=0}={}){
 const kept=[],byTitle=new Map();
 for(const it of items){
  if(!nonEmpty([it?.text]).length)continue;
  const key=it.title||'';
  const entry={it,norm:norm(it.text),tokens:confirmTokens(it.text)};
  const list=byTitle.get(key)||[];
  const dupIdx=list.findIndex(prev=>nearDuplicateConfirm(prev,entry));
  if(dupIdx>=0){
   if(entry.norm.length>list[dupIdx].norm.length){
    const ki=kept.indexOf(list[dupIdx].it);
    if(ki>=0)kept[ki]=it;
    list[dupIdx]=entry;
   }
   continue;
  }
  list.push(entry);byTitle.set(key,list);kept.push(it);
 }
 return max>0?kept.slice(0,max):kept;
}
function confirmNote(L,items,{max=0}={}){
 items=dedupeConfirmItems(items,{max});if(!items.length)return;
 // A short box is kept on one page (buyer read 10 Dec 2026: a box split across pages ran under the next section's header).
 const w=CW-28-12,h=40+items.reduce((t,it)=>t+(it.title?L.lines(it.title,w,8.6).length*12:0)+L.lines(it.text,w,9.4).length*13.2+4,0);
 // A long box (over about a third of a page) still flows across pages, so no page is left mostly blank before it.
 L.need(h<=220?h:60);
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
 const seen=new Set(),cols=[];
 for(const r of records){const w=(r.fields.find(f=>f.key==='window')?.value||'').trim();if(w&&seen.has(w))continue;if(w)seen.add(w);cols.push(r);if(cols.length>=3)break;}
 const labels=windowLabels(cols,L.start),gap=12,cw=(CW-gap*(cols.length-1))/cols.length,size=compact?8.8:9,lead=compact?12:12.6;
 // Whole sentences only (no cut-off text): as many as fit in max lines, at least the first one; the full text follows in the records.
 const whole=(s,max)=>{const out=[];for(const t of sentences(s)){const next=L.lines([...out,t].join(' '),cw-20,size);if(out.length&&next.length>max)break;out.push(t);}return L.lines(out.join(' '),cw-20,size);};
 const body=cols.map(r=>{const get=k=>r.fields.find(f=>f.key===k)?.value||'';
  const w=get('window').trim(),winRecs=w?records.filter(x=>(x.fields.find(f=>f.key==='window')?.value||'').trim()===w):[r];
  const owners=[],seenO=new Set();for(const x of winRecs){const o=(x.fields.find(f=>f.key==='owner')?.value||'').trim();if(o&&!seenO.has(o.toLowerCase())){seenO.add(o.toLowerCase());owners.push(o);}}
  const ownerLabel=owners.length===0?'':owners.length===1?'Owner: '+owners[0]:owners.length<=3?'Owners: '+owners.join(', '):'Owners: '+owners.slice(0,3).join(', ')+' and others';
  return {ownerLines:ownerLabel?L.lines(ownerLabel,cw-20,8.4):[],action:compact?[]:whole(get("action"),9),gate:compact?[]:whole(get("exit gate"),5)};});
 const h=compact?24+Math.max(14,...body.map(b=>b.ownerLines.length*11.2+4)):24+14+Math.max(...body.map(b=>(b.ownerLines.length?b.ownerLines.length*11.2+4:0)+b.action.length*lead+(b.gate.length?18+b.gate.length*lead:0)))+12;
 const titleH=title?(compact?18:22):0,room=h+titleH+(compact?14:20);if(onlyIfFits&&L.y-room<BOTTOM+reserve)return false;
 L.need(room);if(title&&!compact)L.y-=4;if(title){L.y-=titleH+L.caps(M,L.y-8,title,{color:C.forest});}const top=L.y;
 L.rule(M+6,top-6,R-6,C.green,1.2);
 cols.forEach((_,i)=>{const x=M+i*(cw+gap);L.circle(x+10,top-6,4.5,i===0?C.forest:C.green);if(!compact)L.rect(x,top-h,cw,h-16,C.oat);
  let y=compact?top-24:top-34;y-=14+L.caps(x+10,y,labels[i],{size:8,color:C.forest,spacing:1,width:cw-20});
  const b=body[i];if(b.ownerLines.length){for(const ol of b.ownerLines){L.text(x+10,y,ol,{font:'F4',size:8.4,color:C.muted});y-=11.2;}y-=3;}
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
// The chart's height as cashChart reserves it (0: no chart).
function chartHeight(model){const sc=model?.status==='ready'?model.scenarios:null;if(!sc?.length)return 0;
 return sc.every(s=>!s.year_one_total_cost_cents&&!s.annual_avoidable_cash_cents)?64:70+sc.length*44+26;}
function cashChart(L,model){
 const sc=model?.status==='ready'?model.scenarios:null;if(!sc?.length)return;
 if(sc.every(s=>!s.year_one_total_cost_cents&&!s.annual_avoidable_cash_cents)){
  L.need(64);
  L.panel(pad=>{
   L.text(M+pad,L.y-11,'Year one, in cash',{font:'F2',size:11,color:C.forest,actual:false});L.y-=20;
   const hrs=sc.map(s=>`${s.name.charAt(0).toUpperCase()+s.name.slice(1)}: ${Math.round(s.annual_freed_hours_hundredths/100).toLocaleString('en-US')} hrs/yr`).join('  ·  ');
   L.para(`$0 new software cost and $0 modeled cash savings in year one — all value in this plan comes from freed hours (${hrs}).`,{size:8.6,leading:12,color:C.ink,x:M+pad,w:CW-pad*2});
  },{fill:C.oat,stroke:C.line});
  L.y-=10;return;
 }
 const h=chartHeight(model);L.need(h);const top=L.y;
 L.panel(pad=>{
  L.text(M+pad,L.y-11,'Year one, in cash',{font:'F2',size:11,color:C.forest,actual:false});
  const hrsHead=L.solo?'Your hours freed a year':'Hours freed a year';
  L.text(R-pad-L.width(hrsHead,7.8),L.y-10,hrsHead,{font:'F2',size:7.8,color:C.muted,actual:false});L.y-=22;
  const lx=M+pad;L.rect(lx,L.y-8,9,7,C.forest);L.text(lx+13,L.y-7.5,'Cost: setup plus 12 months running',{size:7.8,color:C.muted,actual:false});
  const lx2=lx+170;L.rect(lx2,L.y-8,9,7,C.green);L.text(lx2+13,L.y-7.5,'Avoidable cash you estimated, year one',{size:7.8,color:C.muted,actual:false});L.y-=22;
  const max=Math.max(...sc.flatMap(s=>[s.year_one_total_cost_cents,s.annual_avoidable_cash_cents]),1),x0=M+pad+110,barW=CW-pad*2-110-150;
  for(const s of sc){const y=L.y;const name=s.name.charAt(0).toUpperCase()+s.name.slice(1);
   L.text(M+pad,y-12,name,{font:'F2',size:9.4,color:C.forest,actual:false});L.text(M+pad,y-24,s.realization_percent+'% realized',{size:7.8,color:C.muted,actual:false});
   const bar=(v,yy,color)=>{const w=Math.max(1.5,barW*v/max);L.rect(x0,yy,w,10,color);L.text(x0+w+6,yy+1.6,money(v),{size:8.2,color:C.ink,actual:false});};
   bar(s.year_one_total_cost_cents,y-14,C.forest);bar(s.annual_avoidable_cash_cents,y-27,C.green);
   const hrs=Math.round(s.annual_freed_hours_hundredths/100).toLocaleString('en-US');L.text(R-pad-L.width(hrs,13),y-22,hrs,{size:13,color:C.forest,actual:false});
   L.y-=44;}
  L.para(L.solo?'Estimates from the figures in your intake. Your time is valued separately and is not cash.':'Estimates from the figures in your intake. Freed time is valued separately and is not cash.',{x:M+pad,width:CW-pad*2,size:7.8,leading:10.5,font:'F4',color:C.muted,actual:false});
 },{fill:C.oat,pad:14});
}
// The scenario lines as one table: rows are the measures, columns the scenarios. Falls back to text if they differ.
// Buyer read 10 Dec 2026: "this case loses cash in year one" printed once per scenario, and a plan with no cash savings
// showed "-100.00%" ROI and "not reached" payback, which read as a loss. Shown instead (numbers unchanged): the plain-words
// line once under the table; with no avoidable cash at all, one line that the return is freed time, not cash, in place
// of the cash ROI, payback and net cash rows; and the avoidable cash rows marked as the buyer's own estimate.
const LOSS_LABEL='in plain words',NO_CASH_ROWS=['year-one cash roi','cash payback','monthly net cash','year-one net cash'];
const SCENARIO_LABELS={'monthly avoidable cash':'Monthly avoidable cash (your estimate)','annual avoidable cash':'Annual avoidable cash (your estimate)','year-one cash roi':'Year-one cash ROI (on your cash estimate)'};
// One wording for this note in the PDF and the stored block (wording 2); the PDF rounds to whole dollars.
const cashNote=(model,quote=false)=>scenarioCashNote(model,money,{quote:!!quote,bands:quote&&typeof quote==='object'?quote:null});
function scenarioTable(L,items,model,quote=false){
 const groups=[];let g=null;
 for(const it of items){if(it.kind==='scenario'){g={name:it.text,pairs:[]};groups.push(g);continue;}if(it.kind==='gap'){g=null;continue;}if(g){const line=it.kind==='pair'?it.label+': '+it.text:it.text;for(const piece of line.split(/;\s+|\.\s+(?=[A-Z][^:]{0,60}: )/)){const m=/^([^:]{2,60}): (.+?)\.?$/.exec(piece.trim());if(!m)return false;if(m[1].toLowerCase()!==LOSS_LABEL)g.pairs.push([m[1],m[2]]);}}}
 if(!groups.length)return false;
 const noCash=model?.status==='ready'&&model.scenarios.every(s=>!s.annual_avoidable_cash_cents);
 for(const x of groups)x.pairs=x.pairs.filter(p=>!(noCash&&NO_CASH_ROWS.includes(p[0].toLowerCase())));
 const labels=groups[0].pairs.map(p=>p[0].toLowerCase());
 if(groups.some(x=>x.pairs.length!==labels.length||x.pairs.some((p,i)=>p[0].toLowerCase()!==labels[i])))return false;
 const lw=170,cw=(CW-lw)/groups.length,size=8.8,lead=12;
 // The scenario names head the table again on each page it runs onto, so a row is never read without its columns.
 const head=()=>{const y=L.y;L.rule(M,y,R,C.forest,0.8);
  groups.forEach((x,i)=>{const segs=L.lines(x.name,cw-10,8.2);segs.forEach((s,j)=>L.text(M+lw+i*cw+6,y-11-j*10,s,{font:'F2',size:8.2,color:C.forest}));});
  L.y=y-11-Math.max(...groups.map(x=>L.lines(x.name,cw-10,8.2).length))*10-2;L.rule(M,L.y,R,C.line,0.5);L.y-=4;};
 L.need(60);head();
 labels.forEach((key,r)=>{const label=SCENARIO_LABELS[key]||groups[0].pairs[r][0];const cells=groups.map(x=>L.lines(x.pairs[r][1],cw-10,size));const ls=L.lines(label.charAt(0).toUpperCase()+label.slice(1),lw-10,size);const h=Math.max(ls.length,...cells.map(c=>c.length))*lead+6;if(L.y-h<BOTTOM){L.newPage();head();}const t=L.y;
  ls.forEach((s,j)=>L.text(M,t-size-j*lead,s,{size,color:C.muted}));cells.forEach((c,i)=>c.forEach((s,j)=>L.text(M+lw+i*cw+6,t-size-j*lead,s,{size})));L.y=t-h;L.rule(M,L.y+2,R,C.line,0.4);});
 const note=cashNote(model,quote);if(note){L.y-=6;L.para(note,{size:9.4,leading:13.4,color:C.forest});}
 L.y-=12;return true;
}
// The avoidable cash is the buyer's own figure: said where it first drives a cash claim (buyer read 10 Dec 2026: "remove
// an estimated $12,000.00 of cash spending a year" read as a saving the plan proved).
function cashSource(model){
 const base=model?.status==='ready'&&model.scenarios?.find(s=>s.name==='base');if(!base||!base.annual_avoidable_cash_cents)return '';
 return `The cash figure is your own estimate, not one this Blueprint has checked: ${base.realization_percent}% of the ${money(model.inputs.finance_avoidable_cash_month_usd)} a month you told us could be avoided.`;
}
const FIN_ROW_LABELS={'Potential avoidable cash spending':'Avoidable cash you entered'};
function financial(L,section,model,{quote=false}={}){
 const items=section.financial;const first=items.findIndex(i=>i.kind==='scenario');let last=-1;items.forEach((it,i)=>{if(it.kind==='scenario')last=i;});
 let end=last;if(last>=0){while(end+1<items.length&&items[end+1].kind!=='gap')end++;}
 const before=first<0?items:items.slice(0,first),scen=first<0?[]:items.slice(first,end+1),after=first<0?[]:items.slice(end+1);
 const lead=before.find(i=>i.kind==='text'&&/^In short/.test(i.text));
 if(lead){L.para(lead.text,{size:12,leading:17,color:C.forest});const src=cashSource(model);if(src){L.y-=2;L.para(src,{size:9.4,leading:13.4,font:'F4',color:C.muted});}L.y-=12;}
 // Buyer read 10 Dec 2026: the chart moved whole to the next page and left 40% of a page blank. When it does not fit
 // and more than a quarter of the page is left, the scenario table (which splits by row) fills the page first and the
 // chart follows it.
 const room=L.y-BOTTOM,chartLater=scen.length>0&&chartHeight(model)>room&&room>(TOP-BOTTOM)/4;
 if(!chartLater)cashChart(L,model);
 if(scen.length&&!scenarioTable(L,scen,model,quote)){const plain=/\s*In plain words: [^.]*\.?$/;flow(L,scen.map(i=>i.text&&plain.test(i.text)?{...i,text:i.text.replace(plain,'')}:i));const note=cashNote(model,quote);if(note)L.para(note,{size:9.4,leading:13.4,color:C.forest});}
 if(chartLater){L.y-=4;cashChart(L,model);L.y-=12;}
 L.need(60);L.caps(M,L.y-8,'How these figures were calculated',{color:C.forest});L.y-=20;
 // A wording-2 block carries the same note in cents; it is already said under the table, so it is not said twice.
 const blockNote=scenarioCashNote(model,undefined,{quote:!!quote,bands:quote&&typeof quote==='object'?quote:null});
 flow(L,[...before.filter(i=>i!==lead),...after.filter(i=>!blockNote||i.text!==blockNote)]);
}
// Financial items (pairs / text / scenario headings) or plain lines, laid out generically.
function flow(L,items){for(const it of items){if(it.kind==='gap'){L.y-=6;continue;}if(it.kind==='pair'){L.y-=2;row(L,it.label==='How it was calculated'?'Method':FIN_ROW_LABELS[it.label]||it.label,it.text);}else if(it.kind==='scenario'){L.need(40);L.para(it.text,{size:10.5,font:'F2',color:C.forest});}else{L.para(it.text,{size:9.4,leading:13.4});L.y-=6;}}}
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
  const l=cleanBuyerText(readableCitation(raw).replace(/ \| /g,' · ').replace(/\.;/g,';'));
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
function cover(L,{title,subtitle,preparedFor,date,sha,unsupported,corner='Private and confidential',isPersonal=false}){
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
 const scopeNoun=isPersonal?'household':'organization';
 for(const s of ['Financial figures are estimates based on your own inputs, not guaranteed savings.',`Private customer deliverable. Please do not share it outside your ${scopeNoun} without our permission.`]){L.text(M,b,s,{size:7.6,color:C.onDark,actual:false});b-=12;}
 b-=8;L.caps(M,b,'Integrity fingerprint (SHA-256)',{size:6.6,color:C.onDark,spacing:0.9});L.text(M,b-11,sha,{size:7.2,color:C.oat,actual:false});
}
function contentsPage(L,page,entries,more=false,{welcome=false}={}){
 const save=L.page,saveY=L.y;L.page=page;
 L.caps(M,TOP-8,more?'Contents, continued':'Contents');L.text(M,TOP-44,'What is inside',{size:24,color:C.forest,actual:false});
 let y=TOP-78;
 for(const e of entries){const p=String(e.page);
  if(/^\d+$/.test(e.eyebrow))L.text(M,y,e.eyebrow,{font:'F2',size:8,color:C.green,actual:false});L.text(M+34,y,e.title,{size:11,color:C.forest,actual:false});L.text(R-L.width(p,11),y,p,{size:11,color:C.forest,actual:false});
  L.rule(M,y-8,R,C.line,0.4);y-=23.5;}
 if(welcome&&y>BOTTOM+125){
  const pad=14,textW=CW-pad*2;
  const welcomeLines=L.lines('Thank you for trusting We Keep You Spry with your work. Start with Your answer on one page, then drop your companion AI setup file into your chat so your assistant can work directly from this Blueprint. Your Blueprint includes a complimentary 7-day revision window — write to '+CONTACT+' with any adjustments.',textW,9.4);
  const boxH=pad*2+16+welcomeLines.length*13.4+18;
  const boxTop=Math.min(y-16,BOTTOM+boxH+14);
  const boxBottom=boxTop-boxH;
  if(boxBottom>=BOTTOM){
   L.rect(M,boxBottom,CW,boxH,C.oat);
   L.rect(M,boxBottom,3,boxH,C.forest);
   let wy=boxTop-pad;
   L.caps(M+pad,wy-7,'Welcome',{size:7.4,color:C.forest,spacing:1.1});wy-=18;
   for(const seg of welcomeLines){L.text(M+pad,wy-9.4,seg,{size:9.4,color:C.ink,actual:false});wy-=13.4;}
   wy-=4;
   L.text(M+pad,wy-9.4,'— The We Keep You Spry Team',{font:'F2',size:9.4,color:C.forest,actual:false});
  }
 }
 L.page=save;L.y=saveY;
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
// Multi-line text (a drafted email, a checklist) arrives on one stored line with " ¶ " or "\n" markers, or real newlines.
const paragraphs=v=>String(v).split(/\s*¶\s*|\\n|\n/).map(t=>t.trim()).filter(Boolean);
const wfLabel=(id,names)=>id?'Workflow '+id.replace(/^W/,'')+(names[id]?' · '+names[id]:''):'';
const usd=v=>'$'+Math.round(v).toLocaleString('en-US');
const hoursText=h=>h>=10?String(Math.round(h)):n1(Math.round(h*10)/10);
// A letter or template, ready to copy. It starts with room for its first lines and breaks so its sign-off never sits
// alone on the next page (buyer read 10 Dec 2026: "Needed by day 21" and the signature alone on a near-empty page).
function copyPanel(L,label,value,{fill=C.oat}={}){
 const pad=12,size=9.6,lead=13.8,ops=[];
 for(const p of paragraphs(value)){const items=listItems(p);
  for(const t of items?items.map((it,i)=>(i+1)+'. '+it):[p])for(const seg of L.lines(t,CW-pad*2,size))ops.push({h:lead,draw:()=>L.text(M+pad,L.y-size,seg,{size})});
  if(ops.length)ops.at(-1).h+=5;}
 L.need(60);if(label){L.y-=16+L.caps(M,L.y-8.5,label,{size:7.4,color:C.muted,spacing:0.7});}
 L.panel(()=>flowLines(L,ops,3),{fill,pad,bar:C.green});
}
// Page 1: the one-page answer, every figure from pageOneFigures (the base case Financial scenarios prints).
function pageOne(L,{fig,answers,top,monday,title,contents,solo,isPersonal=false}){
 L.newPage();sectionOpen(L,title,{eyebrow:'Your answer on one page',dek:isPersonal?'Where to start, what personal time you get back, and what to do first.':'Where to start, what it is worth to you, and what to do on Monday.',contents,entry:'Your answer on one page'});
 if(top.length){L.caps(M,L.y-8,top.length===1?'Start with this workflow':'Start with these '+top.length+', in this order',{color:C.forest});L.y-=20;
  top.forEach((name,i)=>{L.need(28);const t=L.y;L.circle(M+10,t-10,10,C.forest);const k=String(i+1);L.text(M+10-L.width(k,10)/2,t-13.6,k,{font:'F2',size:10,color:C.oat,actual:false});L.para(name,{x:M+30,width:CW-30,size:12.5,leading:16.5,color:C.forest});L.y=Math.min(L.y,t-24)-6;});L.y-=8;}
 if(fig&&fig.personal){
  const cost=fig.nothing_to_buy?{value:'No new spending',unit:'',note:'Uses personal tools you already pay for.'}:fig.quote_needed&&fig.new_cost_month_usd===0?{value:'Quote needed',unit:'',note:'Add-on pricing awaits vendor quote; see Cost assumptions.'}:{value:usd(fig.new_cost_month_usd),unit:'a month',note:fig.new_cost_month_usd>0?'What this plan adds in personal subscriptions.':'Nothing new each month; any one-time setup is in Cost assumptions.'};
  // p8 (10 Dec 2026): the personal page leads with the hours back each week and the setup it gives, never a dollar line
  // ("$13 a month"); recurring personal spending it removes is named in a note only when there is some.
  const n=Number(fig.workflows_planned)||0,cut=fig.avoidable_cash_month_usd>0?' It also removes about '+usd(fig.avoidable_cash_month_usd)+' a month of personal spending.':'';
  const tiles=[
   {label:'Hours back each week',value:hoursText(fig.hours_week??Math.round(fig.hours_month*12/52*100)/100),unit:'hours',note:'Your own time back, estimated from the personal hours you entered.'+cut},
   {label:'Set up in this plan',value:String(n),unit:n===1?'workflow':'workflows',note:'Each one with its steps, settings and prompts, ready to do yourself.'},
   {label:'New cost each month',...cost}
  ];
  const gap=10,w=(CW-gap*2)/3,h=92;
  L.need(h+gap);const t=L.y;
  tiles.forEach((f,i)=>{const x=M+i*(w+gap);let size=f.unit?22:15;if(!f.unit&&L.width(f.value,size)>w-20)size=Math.max(11,Math.floor(size*(w-20)/L.width(f.value,size)*10)/10);L.rect(x,t-h,w,h,C.oat);L.rect(x,t-3,w,3,C.forest);L.caps(x+10,t-19,f.label,{size:6.8,color:C.forest,spacing:0.7,width:w-20});
   L.text(x+10,t-46,f.value,{size,color:C.forest});if(f.unit)L.text(x+13+L.width(f.value,size),t-46,f.unit,{font:'F3',size:10,color:C.muted});L.y=t-56;L.para(f.note,{x:x+10,width:w-20,size:8,leading:10.4,color:C.muted});});
  L.y=t-h-gap;
 }else if(fig){
  const rate=Number(answers?.finance_hourly_value_usd),covers=fig.payback_covers_usd,fee=1500,extra=Math.round(covers-fee);
  const cost=fig.nothing_to_buy?{value:'No new spending',unit:'',note:'Uses tools you already pay for.'}:fig.quote_needed&&fig.new_cost_month_usd===0?{value:'Quote needed',unit:'',note:'Add-on pricing awaits vendor quote; see Cost assumptions.'}:fig.quote_needed&&fig.new_cost_month_usd>0?{value:usd(fig.new_cost_month_usd)+' a month + quote needed',unit:'',note:'Priced subscriptions plus items awaiting vendor quote; see Cost assumptions.'}:{value:usd(fig.new_cost_month_usd),unit:'a month',note:fig.new_cost_month_usd>0?'What this plan adds in new subscriptions.':'Nothing new each month; any one-time setup is in Cost assumptions.'};
  // Buyer read 10 Dec 2026: a bare "Payback 4 weeks" here beside "Cash payback not reached" in Financial scenarios read
  // as a contradiction. This tile is the time-value payback and says so; the cash view is in Financial scenarios. Any
  // avoidable cash in it is named as the buyer's own figure, never as a saving the plan proved.
  const pct=Number(fig.realization_percent)||50,entered=Number(fig.avoidable_cash_entered_month_usd)||0;
  const cashNote=fig.avoidable_cash_month_usd>0?' plus '+usd(fig.avoidable_cash_month_usd)+'/mo of cash ('+pct+'% of the '+usd(entered)+'/mo you told us could be avoided)':'';
  // p4/p11 (10 Dec 2026): a quoted item is shown at its published planning band, as a range with the next step; never
  // "Pending quote". A quote with no band is sent back before delivery, so the last fallback still names what to do.
  const range=fig.payback_range_weeks,wk=n=>n==null?'not in year one':String(n),bandCost=fig.new_cost_month_range_usd;
  if(fig.quote_needed&&bandCost)Object.assign(cost,{value:bandCost[0]===bandCost[1]?usd(bandCost[0]):usd(bandCost[0])+'–'+usd(bandCost[1]),unit:'a month',note:'Includes the quoted items at their published planning band. Next step: ask each vendor in Cost assumptions for its quote.'});
  const pay=fig.quote_needed&&range?{value:range[0]===range[1]?wk(range[0]):wk(range[0])+'–'+wk(range[1]),unit:range[1]==null?'':'weeks',note:'At the low and high end of the quoted items\' planning band, for the freed hours to cover the $1,500 Blueprint fee and setup. Estimates, not guaranteed savings. Next step: get the vendor quotes and plan on the high end until then.'}
   :fig.quote_needed?{value:'After the quotes',unit:'',note:'Ask each vendor in Cost assumptions for its quote first; the payback is worked out from those prices.'}:fig.payback_weeks==null?{value:'Not in year one',unit:'',note:'The new running cost is more than the freed time is worth, so it does not pay back in year one. Cash figures: Financial scenarios.'}:{value:String(fig.payback_weeks),unit:fig.payback_weeks===1?'week':'weeks',note:'For the value of the freed hours'+cashNote+' to cover the $1,500 Blueprint fee'+(extra>0?' and '+usd(extra)+' of setup':'')+'. Time value, not cash in hand: the cash view is in Financial scenarios.'};
  // The hours are the plan's own estimate (the hours a week its workflows free, at the base realization), never "the
  // eligible hours you entered" when the plan frees fewer (buyer read 10 Dec 2026: 17 hours from 40 eligible a week).
  const ph=Number(fig.plan_hours_week),eh=Number(fig.eligible_hours_week),hn=v=>Number.isFinite(v)?String(Math.round(v*10)/10):'';
  // "1 hours" read as a typo (buyer read 10 Dec 2026 on 0d713fa): the unit agrees with the number.
  const hrsW=v=>{const t=hn(v);return t+(t==='1'?' hour':' hours');};
  const hoursNote=Number.isFinite(ph)&&Number.isFinite(eh)&&eh>0?(solo?'Your own hours. ':'')+(ph<eh?`The plan frees ${hrsW(ph)} a week of the ${hn(eh)} eligible hours you entered; to stay conservative it counts ${pct}% of that, ${hrsW(ph*pct/100)} a week.`:`To stay conservative it counts ${pct}% of the ${hrsW(eh)} a week you entered as eligible: ${hrsW(eh*pct/100)} a week.`):(solo?'Your own hours, from the hours you entered.':'From the hours you entered.');
  const tiles=[{label:'Hours back each month',value:hoursText(fig.hours_month),unit:'hours',note:hoursNote},
   {label:'What those hours are worth',value:usd(fig.value_month_usd),unit:'a month',note:(Number.isFinite(rate)&&rate>0?'At your '+usd(rate)+' an hour. ':'At your hourly value. ')+'Time, not cash.'},
   {label:'New cost each month',...cost},{label:fig.quote_needed?'Payback range':'Fee covered by freed time',...pay}];
  const gap=10,w=(CW-gap)/2;
  // Each row of tiles is as tall as its longest note, so no note runs out of its tile.
  for(let r=0;r<2;r++){const h=Math.max(84,...tiles.slice(r*2,r*2+2).map(f=>56+L.lines(f.note,w-24,8.2).length*10.6+8));L.need(h+gap);const t=L.y;tiles.slice(r*2,r*2+2).forEach((f,i)=>{const x=M+i*(w+gap);let size=f.unit?24:17;if(!f.unit&&L.width(f.value,size)>w-24)size=Math.max(11.5,Math.floor(size*(w-24)/L.width(f.value,size)*10)/10);L.rect(x,t-h,w,h,C.oat);L.rect(x,t-3,w,3,C.forest);L.caps(x+12,t-19,f.label,{color:C.forest,width:w-24});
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
 s.records.forEach((r,i)=>{if(i)L.need(260);const id=get(r,'workflow id');if(id){L.y-=16+L.caps(M,L.y-8,wfLabel(id,names));}
  L.para(KIND_TITLE[get(r,'deliverable kind').toLowerCase()]||'Ready to use',{size:13,leading:17,font:'F2',color:C.forest});L.y-=4;L.rule(M,L.y+2,R,C.forest,0.8);L.y-=8;
  if(get(r,'deliverable'))copyPanel(L,'Copy this',get(r,'deliverable'));
  if(get(r,'prompt'))copyPanel(L,'The prompt to paste into your AI',get(r,'prompt'),{fill:C.paleLime});
  if(get(r,'example input'))row(L,'Example input',get(r,'example input'));
  if(get(r,'expected output'))row(L,'What it returns',get(r,'expected output'));
  for(const f of r.fields)if(!['workflow id','deliverable kind','deliverable','prompt','example input','expected output'].includes(f.key))row(L,fieldLabel(f.key),f.value);
  fromIntake(L,r.evidence);L.y-=14;for(const t of nonEmpty(r.unknowns))notes.push({title:wfLabel(id,names)||null,text:t});});
 confirmNote(L,notes);void solo;
}
const SITUATION={tonight:'Tonight',privacy_guard:'Personal & household privacy guard',firewall:'Personal vs. business firewall',portfolio:'Across your ventures',sequencing:'In what order, and why',monday_90_minutes:'Monday, the first 90 minutes',team_note:'A note to your team, ready to send',approval_request:'The approval request, ready to send',unit_sequencing:'Cross-unit lighthouse sequencing',exec_sponsor_memo:'Executive sponsor memo, ready to send',dept_head_brief:'Department head alignment brief, ready to send',eval:'How to test it',cost_per_run:'Cost per run, worked out',flow:'How it flows',security_arch_gate:'Security & architecture gate checklist',value_thesis:'Value-creation thesis & board summary',portco_100_day:'100-day portfolio company plan',repeatability:'Cross-portfolio repeatability playbook',sponsor_pitch:'Pitch to your sponsor, ready to send',zero_budget_pilot:'Two-week zero-budget proof pilot',it_precheck:'IT & security pre-check, ready to send',decision:'A decision only you can make',assumptions:'What we assumed'};
const READY_TO_SEND=new Set(['team_note','approval_request','exec_sponsor_memo','dept_head_brief','sponsor_pitch','it_precheck']);
function flowDiagram(L,body){
 const parts=body.split(/\s*(?:→|->)\s*/).map(t=>t.trim()).filter(Boolean);if(parts.length<3||parts.length>6||parts.some(p=>p.length>220))return false;
 const compact=parts.length>=5||parts.some(p=>p.length>90),size=compact?8.2:8.8,lead=compact?11:12;
 const gap=14,bw=(CW-gap*(parts.length-1))/parts.length,segs=parts.map(p=>L.lines(p,bw-12,size)),h=Math.max(...segs.map(s=>s.length))*lead+18;L.need(h+10);const t=L.y;
 parts.forEach((_,i)=>{const x=M+i*(bw+gap);L.rect(x,t-h,bw,h,i===parts.length-1?C.paleLime:C.oat);L.rect(x,t-3,bw,3,C.forest);segs[i].forEach((s,j)=>L.text(x+6,t-17-j*lead,s,{size}));
  if(i<parts.length-1){const ax=x+bw+2,ay=t-h/2;L.rule(ax,ay,ax+gap-6,C.green,1.2);L.text(ax+gap-8,ay-3.4,'›',{font:'F2',size:10,color:C.green,actual:false});}});
 L.y=t-h-12;return true;
}
// The case for whoever says yes (p7 champion and p4 functional read, 10 Dec 2026): a champion with no budget and a
// functional lead who needs sign-off each get one page, straight after page 1, that they can forward as it is: the
// figures from page 1, the order of work, and the ready-to-send pitch or approval request (printed here, not twice).
const CASE_KIND={champion:['sponsor_pitch','Make the case to your VP','For your VP','What your VP needs to say yes, on one page. Forward it as it is.'],
 functional:['approval_request','Ask for approval','For your approver','What your approver needs to say yes, on one page. Forward it as it is.']};
function casePage(L,{family,sections,fig,top,contents}){
 const spec=CASE_KIND[family];if(!spec)return null;
 const sit=sections.find(s=>s.heading==='For your situation'),r=sit?.records.find(x=>get(x,'kind')===spec[0]);
 if(!r||!get(r,'body'))return null;
 L.newPage();sectionOpen(L,spec[1],{eyebrow:spec[2],dek:spec[3],contents,entry:spec[1]});
 if(fig&&!fig.personal){
  const lines=[['Hours back each month',hoursText(fig.hours_month)+' hours'],['What those hours are worth',usd(fig.value_month_usd)+' a month in freed time']];
  const band=fig.new_cost_month_range_usd;
  lines.push(['New cost each month',fig.nothing_to_buy?'No new spending':fig.quote_needed&&band?usd(band[0])+(band[1]!==band[0]?'–'+usd(band[1]):'')+' a month (planning band; quotes to confirm)':usd(fig.new_cost_month_usd)+' a month']);
  if(fig.payback_weeks!=null&&!fig.quote_needed)lines.push(['Pays back in',fig.payback_weeks+' weeks of freed time']);
  for(const [k,v] of lines)row(L,k,v);L.y-=6;
 }
 if(top.length){L.caps(M,L.y-8,'The order of work',{color:C.forest});L.y-=18;top.forEach((name,i)=>{L.para((i+1)+'. '+name,{x:M+10,width:CW-10,size:10,leading:14});});L.y-=8;}
 L.y-=16+L.caps(M,L.y-8,SITUATION[spec[0]]||spec[1]);
 const title=get(r,'title');if(title){L.para(title,{size:12.5,leading:16.5,font:'F2',color:C.forest});L.y-=6;}
 copyPanel(L,'',get(r,'body'));
 r.printedOnCasePage=true;L.y=BOTTOM;return r;
}
function situation(L,s,eyebrow,contents,names={}){
 sectionOpen(L,s.heading,{eyebrow,dek:'What this plan means for how you work, written for your situation.',contents});
 for(const r of s.records){if(r.printedOnCasePage)continue;const kind=get(r,'kind'),title=namedWorkflowLead(get(r,'title'),names),body=get(r,'body');L.need(90);
  const eyebrowLabel=kind==='tonight'&&/\bchecklist\b/i.test(title)?'Checklist':(SITUATION[kind]||fieldLabel(kind.replaceAll('_',' ')));
  L.y-=16+L.caps(M,L.y-8,eyebrowLabel);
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
// A line that opens with a workflow code ("W1: the Reviewer adds…") opens with that workflow's name instead, or with
// nothing when the plan has one workflow (buyer read 10 Dec 2026: every week row began "W1:").
export function namedWorkflowLead(text,names={}){
 const m=/^\s*(W\d+)\s*:\s*/.exec(String(text));if(!m)return text;
 const rest=String(text).slice(m[0].length),one=Object.keys(names).length===1,name=names[m[1]];
 if(one||!name)return one?rest.charAt(0).toUpperCase()+rest.slice(1):'Workflow '+m[1].slice(1)+': '+rest;
 return name+': '+rest;
}
// A workflow code inside a sentence ("and W1 has passed four cycles") reads as the workflow's name, or "Workflow 1" when
// the name is too long to sit in a sentence (buyer read 10 Dec 2026: "W1" mid-sentence in the skip list). A line that
// opens with the code is left to namedWorkflowLead; the workflow id field and the buyer's quoted intake stay as stored.
const PROSE_NAME_MAX=48;
// A name that ends in the word the text puts after the code ("W1 checklist rows" for "... to the bid checklist") is not
// doubled ("checklist checklist rows", same buyer read).
export function namedWorkflowCodes(text,names={}){
 return String(text).replace(/\bW(\d{1,2})\b(\s+[A-Za-z][\w-]*)?/g,(all0,n,next='',at,all)=>{
  const code='W'+n;
  if(!all.slice(0,at).trim()&&/^\s*:/.test(all.slice(at+code.length)))return all0;
  const name=names[code],out=name&&name.length<=PROSE_NAME_MAX?name:'Workflow '+n;
  return next&&next.trim().toLowerCase()===out.split(/\s+/).pop().toLowerCase()?out:out+next;});
}
// The date a tool's data rule was checked prints as that ("(rule checked 11 December 2026)"), never as a bare date that
// reads as a deadline ("before the first live bid (11 December 2026)", same buyer read).
export function checkedDates(text){return String(text).replace(/\((\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4})\)/g,'(rule checked $1)');}
function workflowCodesInProse(sections,names){
 for(const s of sections)for(const r of s.records||[]){
  for(const f of r.fields)if(f.key!=='workflow id')f.value=namedWorkflowCodes(f.value,names);
  if(s.heading==='Security and permissions')for(const f of r.fields)if(f.key==='tool data rules')f.value=checkedDates(f.value);
  r.unknowns=r.unknowns.map(t=>namedWorkflowCodes(t,names));}
}
function fiveWeeks(L,s,eyebrow,contents,start,names={}){
 sectionOpen(L,s.heading,{eyebrow,dek:'Week by week, sized to the hours you said you have.',contents});
 const lw=130;
 s.records.forEach((r,i)=>{const k=Number(get(r,'week'))||i+1,label=start!=null?weekLabel(start,k):'Week '+k,acts=paragraphs(get(r,'actions')).map(a=>namedWorkflowLead(a,names));
  const segs=acts.flatMap(a=>L.lines(a,CW-lw,9.8));L.need(Math.min(segs.length,4)*14+40);const t=L.y;
  L.text(M,t-11,label,{font:'F2',size:10.5,color:C.forest,actual:false});if(label!=='Week '+k)L.text(M,t-25,'Week '+k,{size:8.2,color:C.muted,actual:false});
  L.y=t;for(const a of acts){L.para(a,{x:M+lw,width:CW-lw,size:9.8,leading:14});L.y-=2;}
  const hVal=get(r,'hours');const meta=[hVal?hVal+(/^\d+(\.\d+)?$/.test(hVal)?(Number(hVal)===1?' hour':' hours'):''):'',get(r,'owner')?'Owner: '+get(r,'owner'):''].filter(Boolean).join('  ·  ');
  if(meta){L.para(meta,{x:M+lw,width:CW-lw,size:8.4,leading:12,font:'F4',color:C.muted});}
  L.y=Math.min(L.y,t-32)-6;L.rule(M,L.y+2,R,C.line,0.4);L.y-=8;});
}
// One block per workflow in place of seven overlapping sections (buyer read 6 Dec 2026). Every field of every record is
// printed, once: a value already printed for that workflow is not printed again. Exports keep every record as stored.
export const MERGED=Object.freeze(['Workflow inventory','Architecture','Automation inventory','AI workforce blueprint','Build specifications','Implementation options','Technology alternatives','Acceptance and rollback']);
export const MERGED_TITLE='How each workflow runs';
// Prioritized opportunities prints as one ranked table (rank, workflow, outcome, hours a week, effort); the rest of each
// record (why this rank, baseline, owner, what it needs first, done when, fallback) prints in that workflow's block.
export const RANKED='Prioritized opportunities';
const RANKED_TABLE=['workflow id','outcome','hours week','effort'];
const RANK=/^Rank (\d+) of (\d+)\b[:.,]?\s*/;
const GROUPS=[
 ['Why it ranks here',[[RANKED,['priority','baseline','dependency','owner']]]],
// The install path comes straight after the rank (p2 owner read, 10 Dec 2026: the main read is how to build it, in order).
 ['Building it',[['Implementation options',['approach','scope','exclusion','tradeoff']],['Build specifications',['system','steps','dependency','owner','acceptance','failure path','rollback']]]],
 ['What it handles',[['Workflow inventory',['trigger','inputs','outputs','tools','frequency','bottleneck']]]],
 ['How it runs',[['Architecture',['components','data flow']],['Automation inventory',['trigger','automation','human gate','fallback']],['AI workforce blueprint',['role','ai work','duties']]]],
 ['Limits and who checks',[['Architecture',['access boundary','failure path']],['AI workforce blueprint',['permissions','prohibited actions','supervisor','escalation']]]],
 ['How you know it works',[[RANKED,['acceptance','fallback']],['Acceptance and rollback',['test','expected','baseline this week','check at 30 days','failure action','rollback','stop rule','owner']]]],
 ['Other tools we weighed',[['Technology alternatives',['option','alternative','tradeoff','verification']]]],
];
const MERGED_LABELS={[RANKED+'/priority']:'Why this rank',[RANKED+'/dependency']:'Needs first',[RANKED+'/acceptance']:'Done when',[RANKED+'/fallback']:'If it falls short','Acceptance and rollback/test':'Acceptance test','Acceptance and rollback/expected':'Expected result','Acceptance and rollback/failure action':'If the test fails','Acceptance and rollback/owner':'Test owner','Automation inventory/trigger':'What starts the automation','Automation inventory/fallback':'Fallback','AI workforce blueprint/role':'AI role','AI workforce blueprint/ai work':'What the AI does','Build specifications/failure path':'If the build fails','Build specifications/owner':'Build owner','Build specifications/dependency':'Depends on','Technology alternatives/tradeoff':'Tradeoff of the alternative','Technology alternatives/verification':'Checked','Implementation options/tradeoff':'Tradeoff'};
const norm=v=>String(v).toLowerCase().replace(/\s+/g,' ').replace(/[.;]+$/,'').trim();
const blockValue=(heading,r,key)=>{const v=get(r,key);return heading===RANKED&&key==='priority'?v.replace(RANK,''):v;};
function rankedTable(L,s,names,eyebrow,contents){
 sectionOpen(L,s.heading,{eyebrow,dek:dekFor(s.heading),contents});
 const has=k=>s.records.some(r=>get(r,k));
 const cols=[{label:'Rank',w:40},{label:'Workflow',w:0},...[['outcome','Outcome'],['hours week','Hours a week'],['effort','Effort']].filter(([k])=>has(k)).map(([k,label])=>({k,label,w:k==='hours week'?74:0}))];
 const free=CW-cols.reduce((n,c)=>n+c.w,0),flex=cols.filter(c=>!c.w),w=widths(free,flex.map(c=>s.records.map(r=>c.k?get(r,c.k):names[get(r,'workflow id')]||'')),90);flex.forEach((c,i)=>{c.w=w[i];});
 table(L,cols,s.records.map((r,i)=>{const m=RANK.exec(get(r,'priority'));return [[{text:m?m[1]:String(i+1),font:'F2',color:C.forest}],leadCell(r,'workflow id',names),...cols.slice(2).map(c=>[{text:get(r,c.k)}])];}));
 L.para((s.records.length>1?'Why each one ranks where it does, and how you will know it worked, is in its block under ':'How you will know it worked is under ')+MERGED_TITLE+'.',{size:8.6,leading:12,font:'F4',color:C.muted});L.y-=8;
}
// Reference sections printed as one compact table each (the first column names the row).
const TABLES=Object.freeze({'Current technology':{lead:'tool'},'Cost assumptions':{lead:'workflow id'},'Security and permissions':{lead:'workflow id'},'Learning curriculum':{lead:'skill'},'Ownership transfer':{lead:'asset'}});
const tableFits=s=>{const t=TABLES[s.heading];return !!t&&s.records.length>1&&(t.lead==='workflow id'||s.records.every(r=>get(r,t.lead)));};
// The 30/60/90 roadmap as one table: a row per workflow, a column per window (dated), each cell the action and its exit
// gate. An owner or dependency the three windows share prints once, under the workflow's name. Any other shape (a
// window that is not a day number, two records for one window) keeps the record layout: returns false.
const RM_KEYS=['workflow id','window','action','owner','dependency','exit gate'];
function roadmapTable(L,s,names,eyebrow,contents){
 const ids=[],wins=[];for(const r of s.records){const id=get(r,'workflow id'),w=get(r,'window').trim();if(!ids.includes(id))ids.push(id);if(!wins.includes(w))wins.push(w);}
 if(!wins.length||wins.length>3||!wins.every(w=>/^\d{1,3}$/.test(w)))return false;wins.sort((a,b)=>a-b);
 const at=(id,w)=>s.records.filter(r=>get(r,'workflow id')===id&&get(r,'window').trim()===w);if(ids.some(id=>wins.some(w=>at(id,w).length>1)))return false;
 const labels=windowLabels(wins.map(w=>({fields:[{key:'window',value:w}]})),L.start);
 const leadW=104,cw=(CW-leadW)/wins.length,muted=C.muted;
 const rows=ids.map(id=>{const rs=wins.map(w=>at(id,w)[0]),present=rs.filter(Boolean);
  const shared=k=>present.length>1&&present.every(r=>norm(get(r,k))===norm(get(present[0],k)))&&get(present[0],k)?get(present[0],k):'';
  const owner=shared('owner'),dep=shared('dependency'),lead=leadCell({fields:[{key:'workflow id',value:id}]},'workflow id',names);
  if(owner)lead.push({text:'Owner: '+owner,color:muted,gap:4});if(dep)lead.push({text:'Needs: '+dep,color:muted,gap:4});
  return [lead,...rs.map(r=>r?[{text:get(r,'action')},{text:'Done when',caps:true,gap:5},{text:get(r,'exit gate')},
   ...(owner?[]:[{text:get(r,'owner')&&'Owner: '+get(r,'owner'),color:muted,gap:4}]),...(dep?[]:[{text:get(r,'dependency')&&'Needs: '+get(r,'dependency'),color:muted,gap:4}]),
   ...r.fields.filter(f=>!RM_KEYS.includes(f.key)).map(f=>({text:fieldLabel(f.key)+': '+f.value,gap:4}))]:[{text:'Nothing planned in this window.',color:muted}])];});
 const first=rows.length?Math.max(...rows[0].map((cell,i)=>cellLines(L,cell,(i?cw:leadW)-T_PAD*2).reduce((n,l)=>n+l.h,0)+8)):0;
 sectionOpen(L,s.heading,{eyebrow,dek:'Each workflow across the first three months: what happens in each window and the gate that closes it.',contents,keep:110+first});
 table(L,[{label:'Workflow',w:leadW},...labels.map(l=>({label:l,w:cw}))],rows);
 const quotes=[];for(const r of s.records)for(const q of r.evidence)if(!quotes.includes(q))quotes.push(q);fromIntake(L,quotes);L.y-=6;
 confirmNote(L,s.records.flatMap((r,i)=>nonEmpty(r.unknowns).map(text=>({title:(wfLabel(get(r,'workflow id'),names)||'')+' · '+labels[wins.indexOf(get(r,'window').trim())],text}))));
 return true;
}
// The prompt library, grouped by workflow. A prompt Finished work already prints in full is not printed again: one line
// points to its page (buyer bar, 6 Dec 2026: each fact once).
function promptLibrary(L,s,names,eyebrow,contents,finished,solo){
 sectionOpen(L,s.heading,{eyebrow,dek:dekFor(s.heading,solo),contents});
 const fw=(finished?.records||[]).map(r=>norm(get(r,'prompt'))).filter(Boolean),quotes=[],notes=[];let last;
 s.records.forEach(r=>{const id=get(r,'workflow id'),purpose=get(r,'purpose'),prompt=get(r,'prompt'),p=norm(prompt),dup=!!p&&fw.some(x=>x===p||x.includes(p)||p.includes(x));
  if(id!==last){L.need(80);L.y-=2;if(id){L.y-=15+L.caps(M,L.y-8,wfLabel(id,names),{color:C.green});}last=id;}
  L.need(70);if(purpose){L.para(purpose,{size:10.6,leading:14.2,font:'F2',color:C.forest});L.y-=3;}
  if(dup){L.need(16);L.text(M,L.y-9,'The prompt is written out in Finished work above, ready to paste.',{font:'F4',size:9,color:C.muted,actual:false});L.y-=15;}
  else if(prompt)L.panel(pad=>L.para(prompt,{x:M+pad,width:CW-pad*2,size:9.2,leading:12.8,color:C.forest}),{fill:C.oat,pad:10,bar:C.green});
  for(const f of r.fields)if(!['workflow id','purpose','prompt'].includes(f.key))row(L,fieldLabel(f.key),f.value,{compact:true});
  const q=r.evidence.filter(x=>!quotes.includes(x));quotes.push(...q);fromIntake(L,q);L.y-=10;
  for(const t of nonEmpty(r.unknowns))notes.push({title:purpose||wfLabel(id,names)||null,text:t});});
 confirmNote(L,notes);
}
function workflowsBlock(L,sections,names,eyebrow,contents){
 const parts=MERGED.map(h=>sections.find(s=>s.heading===h)).filter(s=>s?.records.length);if(!parts.length)return;
 const ranked=sections.find(s=>s.heading===RANKED);if(ranked?.records.length)parts.unshift(ranked);
 const ids=[];for(const s of parts)for(const r of s.records){const id=get(r,'workflow id')||'';if(!ids.includes(id))ids.push(id);}
 L.need(SECTION_ROOM);sectionOpen(L,MERGED_TITLE,{eyebrow,dek:'Each workflow in one place: why it ranks there, how it runs, its limits, its build and how you know it works.',contents});
 // A value every workflow shares (one stop rule for all five) prints once here, not in each block.
 const SKIP=['workflow id','name','unknowns'],hoist=[];
 if(ids.length>1)for(const s of parts){const keys=[...new Set(s.records.flatMap(r=>r.fields.map(f=>f.key)))].filter(k=>!SKIP.includes(k)&&!(s===ranked&&RANKED_TABLE.includes(k)));
  for(const k of keys){const vals=ids.map(id=>{const rs=s.records.filter(r=>(get(r,'workflow id')||'')===id);return rs.length===1?blockValue(s.heading,rs[0],k):'';});
   if(vals[0]&&vals.every(v=>norm(v)===norm(vals[0])))hoist.push({heading:s.heading,key:k,value:vals[0]});}}
 if(hoist.length){L.caps(M,L.y-8,'The same for every workflow',{color:C.forest});L.y-=15;const once=new Set();
  for(const h of hoist){if(once.has(norm(h.value)))continue;once.add(norm(h.value));if(h.key==='approach'&&options(L,h.value,'Options considered',true))continue;row(L,MERGED_LABELS[h.heading+'/'+h.key]||fieldLabel(h.key),h.value,{compact:true});}L.y-=10;}
 ids.forEach((id,n)=>{
  if(n||hoist.length)L.need(160);const recs=parts.map(s=>({s,rs:s.records.filter(r=>(get(r,'workflow id')||'')===id)}));
  const title=names[id]||(id?'Workflow '+id.replace(/^W/,''):'Across all workflows');if(id){L.caps(M,L.y-8,'Workflow '+id.replace(/^W/,''));L.y-=14;}
  L.para(title,{size:13,leading:17,font:'F2',color:C.forest});L.y-=3;L.rule(M,L.y+2,R,C.forest,0.8);L.y-=6;
  // The ranked table already shows the outcome, hours and effort: they are not printed again here.
  const seen=new Set([norm(title),...hoist.map(h=>norm(h.value))]),done=new Set(),seenLabels=new Set(),quotes=[],notes=[],seenNotes=new Set();
  for(const r of recs.find(x=>x.s===ranked)?.rs||[])for(const k of RANKED_TABLE){done.add(RANKED+'/'+r.n+'/'+k);if(k!=='workflow id'&&get(r,k))seen.add(norm(get(r,k)));}
  const print=(heading,r,key)=>{let v=blockValue(heading,r,key);done.add(heading+'/'+r.n+'/'+key);if(!v)return;const k=norm(v);if(seen.has(k))return;
   const label=MERGED_LABELS[heading+'/'+key]||fieldLabel(key);
   if(key==='rollback'&&seenLabels.has('rollback'))return;
   seen.add(k);if(key==='rollback')seenLabels.add('rollback');
   if(label==='Why this rank')v=v.charAt(0).toUpperCase()+v.slice(1);
   if(key==='approach'&&options(L,v,'Options considered',true))return;if(key==='tradeoff'&&tradeoffTable(L,v,get(r,'approach')))return;row(L,label,v,{compact:true});};
  const fresh=(h,r,k)=>{const v=blockValue(h,r,k);return v&&!seen.has(norm(v))&&!done.has(h+'/'+r.n+'/'+k)&&!(k==='rollback'&&seenLabels.has('rollback'));};
  for(const [group,list] of GROUPS){const has=list.some(([h,keys])=>recs.find(x=>x.s.heading===h)?.rs.some(r=>keys.some(k=>fresh(h,r,k))));if(!has)continue;
   L.need(50);L.y-=2;L.y-=15+L.caps(M,L.y-8,group,{color:C.green});
   for(const [h,keys] of list)for(const r of recs.find(x=>x.s.heading===h)?.rs||[])for(const k of keys)print(h,r,k);}
  // Anything a section adds beyond the groups above is still printed (never dropped).
  const addNote=u=>{const nk=norm(u);if(!nk||seenNotes.has(nk))return;seenNotes.add(nk);notes.push(u);};
  for(const {s,rs} of recs)for(const r of rs){for(const f of r.fields)if(!['workflow id','name','unknowns'].includes(f.key)&&!done.has(s.heading+'/'+r.n+'/'+f.key))print(s.heading,r,f.key);
   if(get(r,'unknowns'))addNote(get(r,'unknowns'));for(const q of r.evidence)if(!quotes.includes(q))quotes.push(q);for(const u of nonEmpty(r.unknowns))addNote(u);}
  fromIntake(L,quotes);L.y-=4;confirmNote(L,nonEmpty(notes).map(text=>({text})),{max:6});L.y-=8;
 });
}

// ---- The document ----
const DEFAULT_TITLE='SPRY AI Blueprint';
// complimentary: true = a TEST100 order, false = a paid order, null = unknown (a failed order read prints the TEST100 line: the legal text wins).
export function pdfExport(data,{documentTitle=DEFAULT_TITLE,sectionHeadings=new Set(),preparedFor='',sampleLabel='',answers=null,complimentary=null}={}){
 const L=new Layout(),sha=data.report_sha256,contents=[],solo=soloBuyer(answers),isPersonal=buyerFamily(answers||{})==='personal';L.solo=solo;
 const customerText=data.report+'\n'+(data.proposal||'')+'\n'+(data.owner_notes||'');
 // A company name the standard PDF fonts cannot draw (CJK, emoji) would print as [U+...] codes on the cover, so the
 // cover says "Your organization" instead. The internal scope label ("Department transformation") is never printed: it
 // is our intake's category, not the buyer's words (her read of the sample, 5 Dec 2026).
 const rawNamed=(typeof preparedFor==='string'&&preparedFor.trim())||pageOneBusiness(answers||{},'').business||'';
 const named=rawNamed.slice(0,160),company=unsupportedPdfCodepoints(named).length?'':named;
 const blueprint=documentTitle===DEFAULT_TITLE?parseBlueprint(data.report,{firstStepEarly:true}):null;
 // Page 1's figures come from the stored fields (cost fields still name "source E<n>"), so they are read before the
 // citations are reworded. A model that cannot be read is "not priced" on page 1, never a guessed figure.
 let fig=null;if(blueprint&&answers&&typeof answers==='object'){try{fig=pageOneFigures(answers,storedSections(blueprint.sections));}catch{fig=null;}}
 // Evidence IDs anywhere in a section read as the appendix's source numbers (buyerSourceCitations).
 if(blueprint){
  const rawTexts=new Map(blueprint.sections.filter(s=>!s.appendix).map(s=>[s,sectionRawText(s)]));
  citeDeep(blueprint.sections,data.report);
  cleanBuyerSections(blueprint.sections);
  workflowCodesInProse(blueprint.sections,blueprint.workflowNames);
  enrichAppendixUsedFor(blueprint.sections,rawTexts,data.report);
 }
 cover(L,{title:documentTitle,subtitle:blueprint?'What to do, what it is worth, and when.':'',preparedFor:company||(isPersonal?'Personal Blueprint':'Your organization'),date:plainDate(data.published_at),sha,unsupported:unsupportedPdfCodepoints(customerText).length>0,isPersonal,...(sampleLabel?{corner:sampleLabel}:{})});
 if(blueprint){
  const {sections,workflowNames}=blueprint,at=h=>sections.find(s=>s.heading===h);let appendixSection=null;
  const summary=at('Executive summary'),wins=at('Three quick wins'),roadmap=at('30/60/90 roadmap'),ranked=at('Prioritized opportunities');
  L.start=weekOne(data.published_at);
  // Page 1 (buyer bar, 6 Dec 2026): for a buyer's own Blueprint (their intake in hand), before every other section.
  const page1=!!(answers&&typeof answers==='object'&&ranked?.records.length);
  if(page1){
   const top=fig?.top?.length?fig.top.map((t,i)=>t.name||workflowNames[t.id]||'Workflow '+(i+1)):ranked.records.slice(0,3).map((r,i)=>workflowNames[get(r,'workflow id')]||'Workflow '+(i+1));
   const monday=fig?.first_monday||get(summary?.records[0]||{fields:[]},'first monday')||(wins?.records[0]?get(wins.records[0],'action'):'');
   pageOne(L,{fig,answers,top,monday,title:fig?.business||(typeof answers.business_name==='string'&&answers.business_name.trim())||company||'Your answer on one page',contents,solo,isPersonal});
   L.y=BOTTOM; // page 1 stands alone
   casePage(L,{family:buyerFamily(answers),sections,fig,top,contents});
  }
  // Reading order: finished work first, then their situation, the summary, the skip list and the five weeks, then the
  // reference sections in their stored order, with the seven per-workflow sections as one block.
  const order=[],used=new Set();
  for(const h of ['Finished work','For your situation','Executive summary','What we would skip','First five weeks']){const s=at(h);if(s){order.push(s);used.add(s);}}
  let merged=false;for(const s of sections){if(used.has(s))continue;if(MERGED.includes(s.heading)){if(!merged&&MERGED.some(h=>at(h)?.records.length)){merged=true;order.push(MERGED_TITLE);}continue;}order.push(s);}
  let n=0;const num=()=>String(++n).padStart(2,'0');
  const block=MERGED.some(h=>at(h)?.records.length),inline={wins:false};
  for(const s of order){
   if(s===MERGED_TITLE){workflowsBlock(L,sections,workflowNames,num(),contents);continue;}
   if(s.appendix){appendixSection=s;continue;}
   if(!s.records.length&&!s.financial)continue; // an absent or empty section prints nothing, never a bare heading
   if(s===wins&&inline.wins)continue; // all three quick wins print with "Your first step this week"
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
    if(wins?.records.length){firstStep(L,wins,contents,workflowNames);inline.wins=true;}
    continue;
   }
   // A section opens on the page in hand when a third of it is left (240 pt: title, dek and a first record), so a short
   // section never leaves the page before it half empty (buyer read 6 Dec 2026: page 9 was half empty).
   L.need(SECTION_ROOM);
   if(s.heading==='Finished work'){finishedWork(L,s,workflowNames,eyebrow,contents,solo);continue;}
   if(s.heading==='For your situation'){situation(L,s,eyebrow,contents,workflowNames);continue;}
   if(s.heading==='What we would skip'){skipList(L,s,eyebrow,contents);continue;}
   if(s.heading==='First five weeks'){fiveWeeks(L,s,eyebrow,contents,L.start,workflowNames);if(data.owner_notes){ownerNote(L,data,contents);inline.ownerNote=true;}continue;}
   if(s===ranked&&block){rankedTable(L,s,workflowNames,eyebrow,contents);continue;}
   if(s===roadmap&&roadmapTable(L,s,workflowNames,eyebrow,contents))continue;
   if(s.heading==='Personalized prompt library'){promptLibrary(L,s,workflowNames,eyebrow,contents,at('Finished work'),solo);continue;}
   if(tableFits(s)){sectionOpen(L,s.heading,{eyebrow,dek:dekFor(s.heading,solo),contents});fieldTable(L,s,workflowNames,TABLES[s.heading]);continue;}
   sectionOpen(L,s.heading,{eyebrow,dek:dekFor(s.heading,solo),contents});
   if(s.financial){financial(L,s,data.financial_model,{quote:fig?.quote_needed?(fig.quote_bands||true):false});}
   if(s===roadmap&&s.records.length>=2){timeline(L,s.records);L.y-=4;}
   const notes=[];for(const r of s.records){const out=record(L,r,s,workflowNames);for(const t of out.unknowns)notes.push({title:s.records.length>1?out.title:null,text:t});}
   confirmNote(L,notes);
  }
  // The AI handoff is its own download; the PDF says what it is and how to use it on one page, never reprints it.
  if(data.llm_handoff)handoffPage(L,contents,solo);
  if(data.owner_notes&&!inline.ownerNote)ownerNote(L,data,contents);
  if(appendixSection)appendix(L,appendixSection,contents);
  const selfPaced=isPersonal||(solo&&!(data.financial_model?.scenarios?.[1]?.year_one_total_cost_cents>0));
  closing(L,contents,{proposal:!!data.proposal,isPersonal,selfPaced});
  // The optional proposal is last, after every page of value (buyer bar, 6 Dec 2026: no upsell before value is shown).
  if(data.proposal){L.newPage();proposalPages(L,data,contents,{refs:true});}
  if(documentTitle===DEFAULT_TITLE)legalBackPage(L,contents,{complimentary});
 }else{
  L.newPage();const heads=new Set(sectionHeadings);
  textFlow(L,data.report,{headings:heads,contents});
  if(data.llm_handoff)handoffPage(L,contents,solo);
  extras(L,data,contents);
 }
 // Contents go in after the cover once every page is placed: 26 entries a page; none for a document with one heading.
 const per=26,k=contents.length>=2?Math.ceil(contents.length/per):0;
 if(k){for(const e of contents)e.page+=k;const pages=Array.from({length:k},()=>({cmds:[],kind:'contents',running:''}));L.pages.splice(1,0,...pages);pages.forEach((p,i)=>contentsPage(L,p,contents.slice(i*per,(i+1)*per),i>0,{welcome:i===k-1&&documentTitle===DEFAULT_TITLE}));}
 for(const f of L.later)f();
 L.finishPanels();headerFooter(L,{sha,label:(documentTitle===DEFAULT_TITLE?'SPRY AI Blueprint':'SPRY AI Blueprint · companion document')+(sampleLabel?' · '+sampleLabel:'')});
 return serialize(L.pages,documentTitle);
}
function firstStep(L,wins,contents,names){
 const r=wins.records[0],get=k=>r.fields.find(f=>f.key===k)?.value||'';
 // A summary that ran a few lines over (its confirm note) is followed on that page, never left alone on it (buyer
 // read 6 Dec 2026: page 4 held one box).
 partBreak(L);sectionOpen(L,'Your first step this week',{eyebrow:'Start here',dek:'The first of your three quick wins, step by step. The other two follow.',contents,entry:'Your first step this week'});
 const wf=get('workflow id');if(wf){L.y-=20+L.caps(M,L.y-8,'Workflow '+wf.replace(/^W/,'')+(names[wf]?' · '+names[wf]:''),{color:C.green});}
 L.para(get('action'),{size:18,leading:23,color:C.forest});L.y-=14;
 const steps=stepItems(get('steps'));
 L.caps(M,L.y-8,'Steps',{color:C.forest});L.y-=20;
 steps.forEach((s,i)=>{L.need(30);const top=L.y;L.circle(M+9,top-9,9,C.forest);const k=String(i+1);L.text(M+9-L.width(k,9)/2,top-12.2,k,{font:'F2',size:9,color:C.oat,actual:false});L.para(s,{x:M+28,width:CW-28,size:10.4,leading:14.8});L.y=Math.min(L.y,top-22)-8;});
 L.y-=8;const w=(CW-14)/2,top=L.y;let low=top;
 [['What you will have',get('output')],['How you know it worked',get('verification')]].forEach(([label,v],i)=>{if(!v)return;L.y=top;const x=M+i*(w+14);L.rule(x,top,x+w,C.forest,0.8);L.caps(x,top-14,label,{color:C.forest});L.y=top-24;L.para(v,{x,width:w,size:9.8,leading:14});low=Math.min(low,L.y);});
 L.y=low-12;
 for(const f of r.fields)if(!['workflow id','action','steps','output','verification'].includes(f.key))row(L,fieldLabel(f.key),f.value);
 fromIntake(L,r.evidence);L.y-=6;confirmNote(L,nonEmpty(r.unknowns).map(text=>({text})));
 // Quick wins 2 and 3 follow in full here, so the three wins print once, near the front (buyer bar, 6 Dec 2026).
 const rest=wins.records.slice(1),quotes=[...r.evidence];
 if(rest.length){L.need(110);L.y-=4;L.caps(M,L.y-8,'Then, quick win'+(rest.length===1?' 2':'s 2 and 3'),{color:C.forest});L.y-=18;
  rest.forEach((x,i)=>{const of=k=>x.fields.find(f=>f.key===k)?.value||'',wf=of('workflow id');L.need(90);L.y-=14+L.caps(M,L.y-8,'Quick win '+(i+2)+(wf?'  ·  '+wfLabel(wf,names):''),{color:C.green});
   L.para(of('action'),{size:11.5,leading:15.5,font:'F2',color:C.forest});L.y-=4;
   for(const f of x.fields)if(!['workflow id','action'].includes(f.key))row(L,fieldLabel(f.key),f.value,{compact:true});
   fromIntake(L,x.evidence.filter(q=>!quotes.includes(q)));quotes.push(...x.evidence);L.y-=6;confirmNote(L,nonEmpty(x.unknowns).map(text=>({text})));L.y-=6;});}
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
function handoffPage(L,contents,solo=false){
 // Buyer read 10 Dec 2026: kept whole (520pt), the page could not follow a short tail of the part before, so that tail
 // sat alone on a page. The opening (title, file, three assistants) is kept together and follows the tail; the second
 // half keeps its heading with its first rows and may run onto the next page.
 partBreak(L);L.need(300);
 sectionOpen(L,'Your AI handoff file',{eyebrow:'Bring your own AI',dek:'One file that lets your own AI assistant work from this Blueprint.',contents});
 L.para(`In your Blueprint workspace, choose “Download your AI handoff and setup files”. You get a zip: open START-HERE.md first. It has step-by-step set-up for ChatGPT, Claude, Gemini, Codex and Cursor (web, desktop or terminal), this Blueprint’s workflows, steps, boundaries and acceptance checks in a form an AI assistant can follow, and ready-made setup files, so nothing has to be retyped from this PDF.`,{size:10,leading:14.2});L.y-=8;
 for(const [label,text] of [['ChatGPT','Follow 1-set-up/chatgpt-web.md: make a Project, paste its instructions file, and add everything-in-one.txt.'],['Claude','Follow 1-set-up/claude-web.md: make a Project, paste CLAUDE.md into its instructions, and add everything-in-one.txt.'],['Gemini','Follow 1-set-up/gemini-web.md: upload the ready-made skill from 2-paste-in/gemini-skill.']])row(L,label,text,{compact:true});
 L.y-=6;L.rule(M,L.y+2,R,C.line,0.5);L.y-=14;
 L.need(120);L.caps(M,L.y-8,'How your AI works with you',{color:C.forest});L.y-=18;
 L.para('Built into the handoff file so you do not have to manage your assistant by hand:',{size:9.4,leading:13.4,color:C.muted});L.y-=6;
 for(const [label,text] of [
  ['Opening interview',`Your AI opens with a short setup interview once: which parts to switch on, whether real records may come in, and ${solo?'how you review every draft yourself':'who signs off each workflow'}.`],
  ['Your rules',`One list of boundaries naming when each rule applies and ${solo?'what you check':'who checks it'}. Any correction you give is added to the list on the spot.`],
  ['Status line','Every answer ends with one mark: what only you can do, what is waiting on your yes, or what is done.'],
  ['Task sheets',`One 5-line sheet per workflow (status, next step, ${solo?'last result':'owner, last result'}, open question). Say “status” to see them all.`],
  ['Where we left off','When a chat gets long, say “wrap up” or “handoff” for a 6-line note to start the next chat without repeating setup.'],
  ['Five-step routine','Brief, Make, Check, Release, Prove — a fresh-chat check before anything is used, and “done” only once the real result is seen.']
 ])row(L,label,text,{compact:true});
 L.y-=4;L.para('Before you add the file, check your AI provider’s data settings: the file quotes your own intake answers.',{size:9,leading:12.8,color:C.muted});L.y-=8;
}
function closing(L,contents,{proposal=false,isPersonal=false,selfPaced=false}={}){
 // The closing page stands alone unless the page before holds under about six lines.
 partBreak(L,110);L.need(340);sectionOpen(L,'What happens next',{eyebrow:'Next',dek:selfPaced?'Where to start, who to ask, and how to put this Blueprint to work at your own pace.':'Where to start, who to ask, and how our team can help you put it in place.',contents});
 const steps=[
  ['Start with your first step','The first of your three quick wins is set out step by step near the front of this Blueprint, with how you will know it worked.'],
  ['Ask us anything in this Blueprint','Email '+CONTACT+'. Our team will answer your questions about any section, figure or source.'],
  selfPaced
   ?['Use your AI handoff file at your own pace','Download your AI handoff zip from your workspace, open START-HERE.md and set it up in your '+(isPersonal?'personal ':'')+'AI chat (ChatGPT, Claude, or Gemini). Follow the opening interview and put one workflow in place at a time, at your own pace, with no coding required.']
   :['Have our team install it','If you want us to build it with you, the $1,500 you paid for this Blueprint can count toward the $10,000 30-day installation for eligible customers, under the installation agreement. Write to '+CONTACT+' to start.'],
 ];
 let ref=null,credit=null;
 steps.forEach(([title,text],i)=>{L.need(60);const top=L.y;L.circle(M+11,top-11,11,C.forest);const k=String(i+1);L.text(M+11-L.width(k,10)/2,top-14.6,k,{font:'F2',size:10,color:C.oat,actual:false});
  L.para(title,{x:M+34,width:CW-34,size:13,leading:17,font:'F2',color:C.forest});L.y-=2;L.para(text,{x:M+34,width:CW-34,size:10.6,leading:15.4});
  if(i===0){ref={page:L.page,y:L.y};L.y-=14;}// The credit line belongs under "Have our team install it", never under the self-paced handoff step (buyer read 10 Dec 2026).
  if(i===2&&proposal&&!selfPaced){credit={page:L.page,y:L.y};L.y-=14;}L.y=Math.min(L.y,top-26)-16;});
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
  const alias=n=>{if(contents.some(c=>c.title===n))return n;const to=MERGED.includes(n)?MERGED_TITLE:n==='Three quick wins'?'Your first step this week':n;return contents.some(c=>c.title===to)?to:n;};
  text=text.replace(/\(([^()]+)\)/g,(all,inner)=>{const names=[...new Set(inner.split(', ').map(alias))];const pages=names.map(n=>contents.find(c=>c.title===n&&c.title!==PROPOSAL_TITLE));if(pages.some(p=>!p))return all;return '('+names.map((n,i)=>n+', page '+(pages[i].page+k)).join('; ')+')';});}
 textFlow(L,cleanBuyerText(text));
}
function ownerNote(L,data,contents){L.need(160);sectionOpen(L,'A note from our team',{eyebrow:'Personal memo',dek:'Direct guidance from our team for your Blueprint.',contents});L.panel(pad=>{for(const l of cleanBuyerText(buyerSourceCitations(data.owner_notes,data.report)).split('\n'))l?L.para(l,{x:M+pad,width:CW-pad*2,size:10.2,leading:14.8}):L.y-=7;},{fill:C.oat,pad:14,bar:C.forest});}
function legalBackPage(L,contents,{complimentary=null}={}){
 L.newPage();
 sectionOpen(L,'Important notices, disclosures & privacy',{eyebrow:'Notices',dek:'Redwood Reserve Holdings LLC d/b/a Spry Labs (We Keep You Spry)  ·  '+CONTACT,contents});
 const blocks=[
  ['1. Governing agreement, liability & dispute resolution.','This Blueprint is a standalone planning deliverable prepared solely for the named customer\u2019s internal use, relying exclusively on customer-provided facts and public sources (not a live audit). It is governed by the versioned SPRY AI Blueprint Agreement accepted at checkout \u2014 including Tennessee law, a mandatory 30-day informal cure notice, remote binding individual arbitration (AAA, class-action & jury waiver, 30-day opt-out, Shelby County venue if opted out), a 12-month claim deadline, customer indemnification for unauthorized/regulated data or misuse, and a cap limited to net fees actually received and retained by Spry Labs less non-refundable payment-processing and third-party pass-through costs (sole remedy: free cure/revision or refund of such net fees, indirect damages excluded, subject to non-waivable statutory rights) \u2014 which controls over this notice and wekeepyouspry.com/terms. Any implementation proposal or credit reference is non-binding until signed. Spry Labs retains its underlying methods, templates, and trademarks; no resale, white-labeling, or public redistribution without written consent.'],
  ['2. Estimates, vendor independence & as-of date.','Time savings, costs, payback, and financial scenarios are planning estimates modeled from your inputs \u2014 not guarantees of ROI, savings, revenue, or uptime. Third-party tools are listed independently; We Keep You Spry receives no undisclosed commissions or referral fees for recommendations here. Vendor pricing, features, and laws change rapidly; this Blueprint speaks only as of its cover date with no duty to update. Verify all vendor terms directly before buying.'],
  ['3. No professional advice & human oversight.','This Blueprint is operational planning \u2014 not legal, tax, accounting, investment, medical/clinical, security-audit, or HR/employment advice. Before deploying third-party AI tools in regulated or high-stakes decisions (hiring, credit, medical, legal, or financial), obtain specialist review and maintain accountable human-in-the-loop oversight.'],
  ['4. Privacy, retention & your tool governance.','We never sell your data. We delete your intake answers 7 days after delivery and your files 14 days after the latest delivery (later while a legal hold, payment dispute or revision is open; sooner on request to '+CONTACT+') and keep only a record of your order with no intake answers or Blueprint text, for tax and legal claims; orders delivered before Policy '+POLICY_VERSION+' keep their terms (wekeepyouspry.com/privacy). '+PROVIDER_SENTENCE+' When adopting third-party AI tools, you remain responsible for vendor privacy settings, access controls, backups, and required compliance agreements (HIPAA BAAs, PCI, GLBA, FERPA, DPAs, client NDAs).'],
  ['5. Revisions, defects & refunds.','Under Policy '+POLICY_VERSION+' (wekeepyouspry.com/refund-policy), cancellations within 24 hours of purchase before delivery are refunded $1,450 ($1,500 less a flat $50 administrative and workspace-provisioning fee); personalized Blueprints are otherwise non-refundable. Email '+CONTACT+' within 7 calendar days of delivery for a free revision on submitted workflows (up to 15 planned), or within 14 calendar days for free cure (or refund if uncured) of a material omission, access failure, or We Keep You Spry-caused error. '+REMEDY_SENTENCE+(complimentary===false?'':' Complimentary (TEST100) Blueprints carry no refund or $1,500 credit.')+' Statutory rights remain unaffected.'],
  ['6. No third-party reliance.','Prepared exclusively for the named customer. No investor, LP, lender, board, or other recipient of a forwarded copy may rely on this Blueprint; Redwood Reserve Holdings LLC d/b/a Spry Labs owes no duty of care to third parties.'],
 ];
 for(const [lead,body] of blocks){
  L.para(lead,{size:8.9,leading:11.8,font:'F2',color:C.forest});
  L.y-=1;
  L.para(body,{size:8.6,leading:11.6,color:C.ink});
  L.y-=6;
 }
}
function extras(L,data,contents){if(data.proposal)proposalPages(L,data,contents);if(data.owner_notes)ownerNote(L,data,contents);}

