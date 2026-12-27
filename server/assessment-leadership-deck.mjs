// Dependency-free, editable PowerPoint slides: text boxes, tables and filled panels only, no external
// relationships, scripts, images, macros, or embedded customer files.
// A slide group is {title, blocks, foot?}. A block is {bullets}, {note}, {cards}, {table} or {callout}. Blocks flow down
// the slide and break to a continuation slide between bullets or table rows. Nothing is ever cut.
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const P='http://schemas.openxmlformats.org/presentationml/2006/main';
const A='http://schemas.openxmlformats.org/drawingml/2006/main';
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL='http://schemas.openxmlformats.org/package/2006/relationships';
const x=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'\ufffd').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const relations=items=>XML+`<Relationships xmlns="${REL}">${items.map(([id,type,target])=>`<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const pRoot=`xmlns:p="${P}" xmlns:a="${A}" xmlns:r="${R}"`;
const emptyTree='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const clrMap='<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/>';
const override='<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
const emu=n=>Math.round(n*914400);
const INK='233C3A',DARK='18302F',BRAND='185B55',SOFT='EEF4F1',MUTED='4B716E',GOLD='C39C62',WHITE='FFFFFF';
// Line widths from Arial's own character widths (thousandths of the type size), grapheme by grapheme; never discard text.
// The breaks are written into the file, so a viewer never shrinks the type to make a long line fit.
const ARIAL=[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const NARROW={'\u2013':556,'\u2018':222,'\u2019':222,'\u201c':333,'\u201d':333,'\u2022':350,'\u00b7':278};
const glyph=c=>ARIAL[c.charCodeAt(0)-32]??NARROW[c]??(/[\u00c0-\u024f]/.test(c)?722:1000);
function wrap(s,limit){const chars=[...String(s)],out=[];let start=0;while(start<chars.length){let end=start,lastSpace=-1,w=0;while(end<chars.length&&w+glyph(chars[end])<=limit){w+=glyph(chars[end]);if(chars[end]===' '||chars[end]==='-')lastSpace=end;end++;}if(end<chars.length&&chars[end]!==' '&&lastSpace>start)end=lastSpace+1;out.push(chars.slice(start,end).join('').trimEnd());start=end;while(chars[start]===' ')start++;}return out.length?out:[''];}
const segmenter=new Intl.Segmenter('en',{granularity:'sentence'});
export const sentences=s=>[...segmenter.segment(String(s))].map(v=>v.segment.trim()).filter(Boolean);
// The width of a line of this many inches at this size, in the same thousandths (4% spare for a viewer's substitute font),
// and the height that many lines take, in inches.
const fit=(width,size)=>width*72/size*960;
const tall=(lines,size)=>lines*(size+5)/72;
const LEFT=0.65,WIDE=12,TOP=1.55,BOTTOM=6.45,GAP=0.16;
// Type sizes from the largest down: a slide takes the largest that needs no more slides than the smallest would, so
// short text fills the page. Points and panels never go under 18; only table cells step down to save a slide.
const SIZES=[[24,18,24,16],[22,18,22,16],[20,18,20,15],[18,18,18,15],[18,16,18,15],[18,14,18,15],[18,13,18,15]].map(([bullet,cell,call,note])=>({bullet,cell,call,note}));
// More points than this on one slide reads as a wall of text, even when every line fits (docs/AI-LIMITS.md).
const POINTS=12;

// ---- shapes ----
const run=(s,size,color,bold)=>`<a:r><a:rPr lang="en-US" sz="${size*100}" b="${bold?1:0}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>${x(s)}</a:t></a:r>`;
function para(lines,size,color,{bold=false,bullet=false,after=0}={}){
 const br=`<a:br><a:rPr lang="en-US" sz="${size*100}"/></a:br>`;
 return `<a:p><a:pPr${bullet?' marL="228600" indent="-228600"':''}><a:lnSpc><a:spcPts val="${(size+5)*100}"/></a:lnSpc><a:spcAft><a:spcPts val="${after*100}"/></a:spcAft>${bullet?`<a:buClr><a:srgbClr val="${BRAND}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="&#8226;"/>`:'<a:buNone/>'}</a:pPr>${[].concat(lines).map(l=>run(l,size,color,bold)).join(br)}<a:endParaRPr lang="en-US" sz="${size*100}"/></a:p>`;
}
function box(id,name,xx,yy,w,h,paras,fill=''){return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${x(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${emu(xx)}" y="${emu(yy)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill?`<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>`:'<a:noFill/>'}<a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paras||'<a:p/>'}</p:txBody></p:sp>`;}
const edge=(tag,color)=>color?`<a:${tag} w="9525"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:${tag}>`:`<a:${tag} w="0"><a:noFill/></a:${tag}>`;
const cell=(lines,color,fill,bold,size)=>`<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(lines,size,color,{bold})}</a:txBody><a:tcPr marL="${emu(0.1)}" marR="${emu(0.1)}" marT="${emu(0.06)}" marB="${emu(0.06)}">${edge('lnL')}${edge('lnR')}${edge('lnT','C9D8D4')}${edge('lnB','C9D8D4')}<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill></a:tcPr></a:tc>`;
function table(id,yy,widths,head,rows,size){
 const tr=(r,color,fill,bold)=>`<a:tr h="${emu(r.h)}">${r.cells.map((c,i)=>cell(c,color,fill,bold||(i===0&&widths.length>1),size)).join('')}</a:tr>`;
 const height=head.h+rows.reduce((a,r)=>a+r.h,0),total=widths.reduce((a,w)=>a+w,0);
 return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${emu(LEFT)}" y="${emu(yy)}"/><a:ext cx="${emu(total)}" cy="${emu(height)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${widths.map(w=>`<a:gridCol w="${emu(w)}"/>`).join('')}</a:tblGrid>${tr(head,WHITE,BRAND,true)}${rows.map((r,i)=>tr(r,INK,i%2?SOFT:WHITE,false)).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}

// ---- layout: every block becomes pieces with a height; a page takes pieces until the next one would pass the foot ----
const room=BOTTOM-TOP;
function measureRow(cells,widths,size,bold=false){
 // Column 0 of a table is drawn bold (table()), so it is measured bold: otherwise the viewer breaks a word the measure
 // thought fitted ("month-" / "end close checklist").
 const wrapped=cells.map((c,i)=>wrap(c,fit(widths[i]-0.2,size)*(bold||(i===0&&widths.length>1)?0.92:1)));
 return {cells:wrapped,h:tall(Math.max(...wrapped.map(l=>l.length)),size)+0.14};
}
// A row taller than a slide continues in the next row, broken between the lines of its cells.
function splitRow(row,max,size){
 const per=Math.max(1,Math.floor((max-0.14)*72/(size+5))),n=Math.ceil(Math.max(...row.cells.map(c=>c.length))/per);
 return Array.from({length:n},(_,k)=>{const cells=row.cells.map(c=>c.slice(k*per,(k+1)*per));return {cells:cells.map(c=>c.length?c:['']),h:tall(Math.max(...cells.map(c=>c.length)),size)+0.14};});
}
// A column is never narrower than its longest word, or than its header set on two lines; the room comes from the
// columns that have it to spare ("Hours a week" printed as "Hour / s a / week" in a 0.9 inch column).
function unbroken(head,rows,widths,size){
 const long=s=>[...s].reduce((a,c)=>a+glyph(c),0),word=s=>Math.max(...String(s).split(/\s+|(?<=-)/).map(long));
 const two=s=>{const w=String(s).split(' ');return Math.min(...w.map((_,i)=>Math.max(long(w.slice(0,i+1).join(' ')),long(w.slice(i+1).join(' ')))));};
 const need=widths.map((_,i)=>Math.max(two(head[i])/0.92,...rows.map(r=>word(r[i])/(i===0&&widths.length>1?0.92:1)))*size/(72*960)+0.21);
 const short=widths.reduce((a,w,i)=>a+Math.max(0,need[i]-w),0),spare=widths.reduce((a,w,i)=>a+Math.max(0,w-need[i]),0);
 return !short||short>spare?widths:widths.map((w,i)=>w<need[i]?need[i]:w-(w-need[i])*short/spare);
}
function pieces(block,sizes){
 if(block.bullets||block.note){
  const bullet=!!block.bullets,size=bullet?sizes.bullet:sizes.note;
  return [].concat(block.bullets||block.note).filter(Boolean).flatMap(text=>{
   const lines=wrap(text,fit(WIDE-(bullet?0.25:0),size)),per=Math.floor(room*72/(size+5));
   const parts=[];for(let i=0;i<lines.length;i+=per)parts.push(lines.slice(i,i+per));
   return parts.map(l=>({kind:bullet?'bullet':'note',size,lines:l,h:tall(l.length,size)+(bullet?0.11:0.04)}));});
 }
 if(block.cards){
  const cards=block.cards,per=Math.min(4,cards.length),w=(WIDE-GAP*(per-1))/per,rows=[];
  for(let i=0;i<cards.length;i+=per){
   const set=cards.slice(i,i+per).map(c=>({...c,unit:wrap(c.small,fit(w-0.3,13)),lines:wrap(c.text,fit(w-0.3,16)*0.92)}));
   const under=Math.max(...set.map(c=>c.unit.length))-1;
   rows.push({kind:'cards',cards:set,w,under:tall(under,13),h:1.25+tall(under,13)+tall(Math.max(...set.map(c=>c.lines.length)),16)+GAP});
  }
  return rows;
 }
 if(block.callout){
  const {label,text}=block.callout,size=sizes.call,lines=[].concat(text).flatMap(t=>wrap(t,fit(WIDE-0.35,size)));
  const per=Math.floor((room-tall(1,14)-0.24-GAP)*72/(size+5)),parts=[];
  for(let i=0;i<lines.length;i+=per)parts.push(lines.slice(i,i+per));
  return parts.map(l=>({kind:'callout',size,label,lines:l,h:tall(1,14)+tall(l.length,size)+0.24+GAP}));
 }
 const {head,rows}=block.table,size=sizes.cell,widths=unbroken(head,rows,block.table.widths,size),top=measureRow(head,widths,size,true);
 return rows.flatMap(r=>splitRow(measureRow(r,widths,size),room-top.h,size)).map(row=>({kind:'row',size,widths,head:top,row,h:row.h}));
}
// `slides` shares a list of points evenly over that many slides instead of filling each to the brim.
function paginate(lists,limit,slides=0){
 const pages=[];let page=[],used=0,points=0,left=lists.flat().filter(p=>p.kind==='bullet').length;
 const turn=()=>{if(page.length)pages.push(page);page=[];used=0;points=0;};
 for(const list of lists){
  list.forEach((p,i)=>{
   // A table's header prints above its first row on every slide it reaches.
   const opens=p.kind==='row'&&(!i||!page.length),gap=opens&&!i?GAP:0;
   let need=p.h+(opens?p.head.h+gap:0);
   const most=slides>pages.length?Math.min(POINTS,Math.ceil((left+points)/(slides-pages.length))):POINTS;
   if(used+need>limit||(p.kind==='bullet'&&points>=most)){turn();need=p.h+(p.kind==='row'?p.head.h:0);}
   if(p.kind==='bullet'){points++;left--;}
   page.push({...p,opens:p.kind==='row'&&(!i||!page.length)});used+=need;
  });
 }
 turn();return pages;
}
// The fewest slides first, then the lowest page height that still needs no more, so a continuation slide never holds
// one stray line while the slide before it is full.
function layout(blocks){
 const tiers=SIZES.map(sizes=>blocks.map(b=>pieces(b,sizes))),counts=tiers.map(t=>paginate(t,room).length),count=Math.min(...counts),lists=tiers[counts.indexOf(count)];
 let low=0,high=room;
 if(count>1)for(let i=0;i<20;i++){const mid=(low+high)/2;if(paginate(lists,mid).length>count)low=mid;else high=mid;}
 const even=lists.flat().every(p=>p.kind==='bullet')?paginate(lists,high,count):null;
 return even?.length===count?even:paginate(lists,high);
}
export function leadershipSlides(packet){
 return packet.slides.flatMap(group=>{
  const pages=layout(group.blocks);
  return pages.map((items,i)=>({title:pages.length>1?`${group.title} (${i+1} of ${pages.length})`:group.title,items,foot:i===pages.length-1?group.foot||'':''}));
 });
}
function body(items){
 let id=4,y=TOP,out='';
 for(let i=0;i<items.length;i++){
  const p=items[i];
  if(p.kind==='bullet'||p.kind==='note'){
   let paras='',h=0;
   for(;i<items.length&&items[i].kind===p.kind;i++){paras+=para(items[i].lines,items[i].size,p.kind==='bullet'?INK:MUTED,{bullet:p.kind==='bullet',after:p.kind==='bullet'?8:3});h+=items[i].h;}
   i--;out+=box(id++,p.kind==='bullet'?'Points':'Note',LEFT,y,WIDE,h,paras);y+=h+0.04;
  }else if(p.kind==='cards'){
   p.cards.forEach((c,k)=>{const xx=LEFT+k*(p.w+GAP),h=p.h-GAP;
    out+=box(id++,'Card',xx,y,p.w,h,'',WHITE)+box(id++,'Card bar',xx,y,p.w,0.07,'',BRAND)
     +box(id++,'Card figure',xx+0.18,y+0.22,p.w-0.3,0.6,para(c.big,36,BRAND,{bold:true}))
     +box(id++,'Card unit',xx+0.18,y+0.83,p.w-0.3,0.3+p.under,para(c.unit,13,MUTED))
     +box(id++,'Card name',xx+0.18,y+1.2+p.under,p.w-0.3,h-1.25-p.under,para(c.lines,16,DARK,{bold:true}));});
   y+=p.h;
  }else if(p.kind==='callout'){
   const h=p.h-GAP;
   out+=box(id++,'Panel',LEFT,y,WIDE,h,'',SOFT)+box(id++,'Panel bar',LEFT,y,0.08,h,'',GOLD)
    +box(id++,'Panel text',LEFT+0.25,y+0.1,WIDE-0.35,h-0.1,para(p.label,14,BRAND,{bold:true})+para(p.lines,p.size,DARK));
   y+=p.h;
  }else{
   const rows=[p.row];
   while(i+1<items.length&&items[i+1].kind==='row'&&!items[i+1].opens)rows.push(items[++i].row);
   out+=table(id++,y,p.widths,p.head,rows,p.size);y+=p.head.h+rows.reduce((a,r)=>a+r.h,0)+GAP;
  }
 }
 return out;
}
const themeColors={dk1:'18302F',lt1:'FFFFFF',dk2:'233C3A',lt2:'EEF4F1',accent1:'185B55',accent2:'C39C62',accent3:'4B716E',accent4:'657B7A',accent5:'A0B7B3',accent6:'6C6151',hlink:'185B55',folHlink:'6C6151'};
const solid='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
const theme=XML+`<a:theme xmlns:a="${A}" name="SPRY"><a:themeElements><a:clrScheme name="SPRY">${Object.entries(themeColors).map(([k,v])=>`<a:${k}><a:srgbClr val="${v}"/></a:${k}>`).join('')}</a:clrScheme><a:fontScheme name="Arial"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="SPRY"><a:fillStyleLst>${solid.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${[6350,12700,19050].map(w=>`<a:ln w="${w}">${solid}<a:prstDash val="solid"/></a:ln>`).join('')}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${solid.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
// The cover: who the plan is for, the period it covers, the date it was published and the one figure the plan already
// carries, on the brand's dark ground. A fact the report does not hold is left out.
function cover({name,period,published,id,figure},total){
 let n=2,y=1.0,out='';
 const put=(box_,text,size,color,bold,gap=0.12)=>{if(!text)return;const lines=wrap(text,fit(WIDE,size)*(bold?0.92:1)),h=tall(lines.length,size);out+=box(n++,box_,LEFT,y,WIDE,h,para(lines,size,color,{bold}));y+=h+gap;};
 put('Brand','SPRY',14,GOLD,true,0.7);
 put('Prepared for',name&&'Prepared for',18,GOLD,false,0.02);
 put('Title',name||'AI plan',44,WHITE,true,0.3);
 put('Period',period,26,WHITE,false,0.5);
 if(figure){out+=box(n++,'Figure bar',LEFT,y,1.4,0.05,'',GOLD);y+=0.25;put('Figure',figure,24,WHITE,true,0.4);}
 out+=box(n++,'Date',LEFT,6.4,WIDE,0.3,para([published,id].filter(Boolean).join('  |  '),14,'A0B7B3'));
 out+=box(n++,'Provenance',LEFT,6.92,WIDE,0.3,para(`Review and redact before sharing  |  1/${total}`,11,'A0B7B3'));
 return out;
}
export function leadershipDeck(packet,zip){const slides=leadershipSlides(packet);const first=packet.cover?1:0,total=slides.length+first;const base='application/vnd.openxmlformats-officedocument.';const files={
 '[Content_Types].xml':XML+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="${base}presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${base}presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${base}presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="${base}theme+xml"/>${Array.from({length:total},(_,i)=>`<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="${base}presentationml.slide+xml"/>`).join('')}</Types>`,
 '_rels/.rels':relations([['rId1','officeDocument','ppt/presentation.xml']]),
 'ppt/presentation.xml':XML+`<p:presentation ${pRoot}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${Array.from({length:total},(_,i)=>`<p:sldId id="${256+i}" r:id="rId${i+2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
 'ppt/_rels/presentation.xml.rels':relations([['rId1','slideMaster','slideMasters/slideMaster1.xml'],...Array.from({length:total},(_,i)=>[`rId${i+2}`,'slide',`slides/slide${i+1}.xml`])]),
 'ppt/slideMasters/slideMaster1.xml':XML+`<p:sldMaster ${pRoot}><p:cSld name="SPRY"><p:spTree>${emptyTree}</p:spTree></p:cSld>${clrMap}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
 'ppt/slideMasters/_rels/slideMaster1.xml.rels':relations([['rId1','slideLayout','../slideLayouts/slideLayout1.xml'],['rId2','theme','../theme/theme1.xml']]),
 'ppt/slideLayouts/slideLayout1.xml':XML+`<p:sldLayout ${pRoot} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${emptyTree}</p:spTree></p:cSld>${override}</p:sldLayout>`,
 'ppt/slideLayouts/_rels/slideLayout1.xml.rels':relations([['rId1','slideMaster','../slideMasters/slideMaster1.xml']]),
 'ppt/theme/theme1.xml':theme};
 // A title too long for one line prints smaller, so it never crowds the first line under it.
 slides.forEach((s,at)=>{const i=at+first;const size=wrap(s.title,fit(WIDE,26)*0.92).length>1?22:26,title=wrap(s.title,fit(WIDE,size)*0.92);
  files[`ppt/slides/slide${i+1}.xml`]=XML+`<p:sld ${pRoot}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="F7FAF8"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${emptyTree}${box(2,'Brand',LEFT,0.26,WIDE,0.3,para(packet.header,13,BRAND,{bold:true}))}${box(3,'Title',LEFT,title.length>1?0.6:0.82,WIDE,1.05,para(title,size,DARK,{bold:true}))}${body(s.items)}${s.foot?box(90,'Foot',LEFT,6.47,WIDE,0.3,para(s.foot,13,BRAND,{bold:true})):''}${box(91,'Provenance',LEFT,6.92,WIDE,0.3,para(`Review and redact before sharing  |  ${i+1}/${total}`,11,MUTED))}</p:spTree></p:cSld>${override}</p:sld>`;
  files[`ppt/slides/_rels/slide${i+1}.xml.rels`]=relations([['rId1','slideLayout','../slideLayouts/slideLayout1.xml']]);});
 if(first){files[`ppt/slides/slide1.xml`]=XML+`<p:sld ${pRoot}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${DARK}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${emptyTree}${cover(packet.cover,total)}</p:spTree></p:cSld>${override}</p:sld>`;
  files[`ppt/slides/_rels/slide1.xml.rels`]=relations([['rId1','slideLayout','../slideLayouts/slideLayout1.xml']]);}
 return zip(files);}
