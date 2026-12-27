// Dependency-free, editable PowerPoint slides; plain text only, no external
// relationships, scripts, images, macros, or embedded customer files.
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
const line=(s,size,color,bold=false)=>`<a:p><a:pPr><a:lnSpc><a:spcPts val="${(size+6)*100}"/></a:lnSpc><a:spcAft><a:spcPts val="0"/></a:spcAft></a:pPr><a:r><a:rPr lang="en-US" sz="${size*100}" b="${bold?1:0}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>${x(s)}</a:t></a:r><a:endParaRPr lang="en-US" sz="${size*100}"/></a:p>`;
function box(id,name,xx,yy,w,h,lines,size,color,bold=false){return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${x(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${emu(xx)}" y="${emu(yy)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"/><a:lstStyle/>${lines.map(s=>line(s,size,color,bold)).join('')}</p:txBody></p:sp>`;}
// Bound line widths conservatively using grapheme clusters and conservative
// per-character advances; never discard text. Explicit line breaks avoid an
// automatic font-size reduction that would make slides unreadable.
function wrap(s,limit=48){const chars=[...String(s)],out=[];const width=c=>/[\x20-\x7e]/.test(c)?(/[MW@%]/.test(c)?1.3:/[ilI.,:;!|' ]/.test(c)?0.45:0.85):1.45;let start=0;while(start<chars.length){let end=start,lastSpace=-1,w=0;while(end<chars.length&&w+width(chars[end])<=limit){w+=width(chars[end]);if(chars[end]===' ')lastSpace=end;end++;}if(end<chars.length&&lastSpace>start)end=lastSpace+1;out.push(chars.slice(start,end).join('').trimEnd());start=end;}return out.length?out:[''];}
const segmenter=new Intl.Segmenter('en',{granularity:'sentence'});
export const sentences=s=>[...segmenter.segment(String(s))].map(v=>v.segment);
// Twelve lines of 20 point text fit a slide.
const ROWS=12,WIDTH=64;
// A block is one paragraph, or several that stay together. A block that fits a slide is never split; a longer one is
// split between sentences, so no slide opens or closes in the middle of one.
function paginate(blocks){
 const pages=[];let page=[];
 const turn=()=>{if(page.length)pages.push(page);page=[];};
 const put=lines=>{if(page.length+lines.length>ROWS)turn();for(const l of lines){if(page.length===ROWS)turn();page.push(l);}};
 for(const block of blocks){
  const paras=[].concat(block),lines=paras.flatMap(p=>wrap(p,WIDTH));
  if(lines.length<=ROWS){put(lines);continue;}
  for(const p of paras){
   let chunk='';
   for(const s of sentences(p)){
    if(page.length+wrap((chunk+s).trim(),WIDTH).length<=ROWS){chunk+=s;continue;}
    if(chunk)put(wrap(chunk.trim(),WIDTH));
    turn();chunk=s;
   }
   if(chunk)put(wrap(chunk.trim(),WIDTH));
  }
 }
 turn();return pages;
}
export function leadershipSlides(packet){
 const slides=[];
 for(const group of packet.slides){
  let blocks=group.lines;
  if(group.summary){blocks=[group.lines[0]];for(const b of group.lines.slice(1))if(paginate([...blocks,b]).length<=2)blocks.push(b);}
  // A group that needs a second page only because of the workflow names prints their numbers (the names are on
  // "Plan at a glance").
  let pages=paginate(blocks);
  if(group.short&&pages.length>1&&paginate(group.short).length<pages.length)pages=paginate(group.short);
  pages.forEach((lines,i)=>slides.push({title:pages.length>1?`${group.title} (${i+1} of ${pages.length})`:group.title,lines}));
 }
 return slides;
}
const themeColors={dk1:'18302F',lt1:'FFFFFF',dk2:'233C3A',lt2:'EEF4F1',accent1:'185B55',accent2:'C39C62',accent3:'4B716E',accent4:'657B7A',accent5:'A0B7B3',accent6:'6C6151',hlink:'185B55',folHlink:'6C6151'};
const solid='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
const theme=XML+`<a:theme xmlns:a="${A}" name="SPRY"><a:themeElements><a:clrScheme name="SPRY">${Object.entries(themeColors).map(([k,v])=>`<a:${k}><a:srgbClr val="${v}"/></a:${k}>`).join('')}</a:clrScheme><a:fontScheme name="Arial"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="SPRY"><a:fillStyleLst>${solid.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${[6350,12700,19050].map(w=>`<a:ln w="${w}">${solid}<a:prstDash val="solid"/></a:ln>`).join('')}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${solid.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
export function leadershipDeck(packet,zip){const slides=leadershipSlides(packet);const base='application/vnd.openxmlformats-officedocument.';const files={
 '[Content_Types].xml':XML+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="${base}presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${base}presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${base}presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="${base}theme+xml"/>${slides.map((_,i)=>`<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="${base}presentationml.slide+xml"/>`).join('')}</Types>`,
 '_rels/.rels':relations([['rId1','officeDocument','ppt/presentation.xml']]),
 'ppt/presentation.xml':XML+`<p:presentation ${pRoot}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_,i)=>`<p:sldId id="${256+i}" r:id="rId${i+2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
 'ppt/_rels/presentation.xml.rels':relations([['rId1','slideMaster','slideMasters/slideMaster1.xml'],...slides.map((_,i)=>[`rId${i+2}`,'slide',`slides/slide${i+1}.xml`])]),
 'ppt/slideMasters/slideMaster1.xml':XML+`<p:sldMaster ${pRoot}><p:cSld name="SPRY"><p:spTree>${emptyTree}</p:spTree></p:cSld>${clrMap}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
 'ppt/slideMasters/_rels/slideMaster1.xml.rels':relations([['rId1','slideLayout','../slideLayouts/slideLayout1.xml'],['rId2','theme','../theme/theme1.xml']]),
 'ppt/slideLayouts/slideLayout1.xml':XML+`<p:sldLayout ${pRoot} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${emptyTree}</p:spTree></p:cSld>${override}</p:sldLayout>`,
 'ppt/slideLayouts/_rels/slideLayout1.xml.rels':relations([['rId1','slideMaster','../slideMasters/slideMaster1.xml']]),
 'ppt/theme/theme1.xml':theme};
 slides.forEach((s,i)=>{files[`ppt/slides/slide${i+1}.xml`]=XML+`<p:sld ${pRoot}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="F7FAF8"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${emptyTree}${box(2,'Brand',0.65,0.28,12,0.4,[packet.header],14,'185B55',true)}${box(3,'Title',0.65,0.82,12,1.12,wrap(s.title,40),27,'18302F',true)}${box(4,'Content',0.65,2.02,12,4.6,s.lines,20,'233C3A')}${box(5,'Provenance',0.65,6.83,12,0.35,[`Review and redact before sharing  |  ${i+1}/${slides.length}`],12,'4B716E')}</p:spTree></p:cSld>${override}</p:sld>`;files[`ppt/slides/_rels/slide${i+1}.xml.rels`]=relations([['rId1','slideLayout','../slideLayouts/slideLayout1.xml']]);});return zip(files);}
