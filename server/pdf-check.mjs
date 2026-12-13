// The checks every rendered Blueprint PDF passes before it is handed out (frozen design v7 PD86): fonts are only the two
// embedded families (no /Type1 or /Type3 font, no font without its embedded file), the outline holds exactly one
// bookmark per section and card, and the file is tagged with a document language. Read with pdf-lib, so object streams
// and compressed cross-reference tables are parsed the way a viewer parses them. An empty list is the only pass; a file
// that cannot be read is a finding, never a pass.
import {PDFDocument,PDFName,PDFDict,PDFArray,PDFRef} from 'pdf-lib';
import {FONT_FAMILIES} from './blueprint-html.mjs';

// The options both renderers pass to page.pdf (render/worker.mjs and scripts/render-fixture.mjs).
export const PDF_OPTIONS=Object.freeze({format:'Letter',printBackground:true,preferCSSPageSize:true,outline:true,tagged:true,timeout:60000});
const ALLOWED=Object.values(FONT_FAMILIES).map(f=>f.replace(/\s+/g,''));

const n=k=>PDFName.of(k);
const nameOf=v=>v instanceof PDFName?v.decodeText():v?.toString?.().replace(/^\//,'')??'';

// Every font dictionary in the file, followed from the page resources and the object table alike.
function fontDicts(doc){
 const out=[];
 for(const [,obj] of doc.context.enumerateIndirectObjects())if(obj instanceof PDFDict&&nameOf(obj.get(n('Type')))==='Font')out.push(obj);
 // One finding per kind and font, however many times it repeats.
 return [...new Map(out.map(f=>[f.id+'|'+f.issue,f])).values()];
}
function embedded(doc,font){
 const sub=nameOf(font.get(n('Subtype')));
 let target=font;
 if(sub==='Type0'){const d=doc.context.lookup(font.get(n('DescendantFonts')));target=d instanceof PDFArray?doc.context.lookup(d.get(0)):null;}
 const fd=target&&doc.context.lookup(target.get(n('FontDescriptor')));
 return fd instanceof PDFDict&&['FontFile','FontFile2','FontFile3'].some(k=>fd.has(n(k)));
}
// The number of outline items, children included. A loop in the Next/First chain is a finding, not a hang.
function outlineCount(doc){
 const outlines=doc.context.lookup(doc.catalog.get(n('Outlines')));
 if(!(outlines instanceof PDFDict))return 0;
 const seen=new Set();let count=0;
 const walk=ref=>{while(ref instanceof PDFRef){const key=ref.toString();if(seen.has(key))throw new Error('outline loop');seen.add(key);const item=doc.context.lookup(ref);if(!(item instanceof PDFDict))return;count++;walk(item.get(n('First')));ref=item.get(n('Next'));}};
 walk(outlines.get(n('First')));
 return count;
}

export async function pdfFindings(bytes,{bookmarks}={}){
 const out=[];
 let doc;
 try{doc=await PDFDocument.load(bytes,{updateMetadata:false,throwOnInvalidObject:true});}
 catch(e){return [{id:'unreadable',issue:'the PDF could not be read: '+String(e?.message||e).slice(0,120)}];}
 const fonts=fontDicts(doc);
 if(!fonts.length)out.push({id:'no_fonts',issue:'the PDF names no font (an empty render)'});
 for(const f of fonts){
  const sub=nameOf(f.get(n('Subtype'))),base=nameOf(f.get(n('BaseFont'))).replace(/^[A-Z]{6}\+/,'');
  if(sub==='Type1'||sub==='MMType1'){out.push({id:'type1_font',issue:`a /Type1 font is in the PDF (${base||'unnamed'})`});continue;}
  if(sub==='Type3'){out.push({id:'type3_font',issue:'a /Type3 (drawn glyph) font is in the PDF: a character fell outside the embedded families'});continue;}
  if(!embedded(doc,f))out.push({id:'font_not_embedded',issue:`font ${base||'unnamed'} is not embedded`});
  if(!ALLOWED.some(a=>base.replace(/[\s-]/g,'').startsWith(a)))out.push({id:'foreign_font',issue:`font ${base||'unnamed'} is not one of ${Object.values(FONT_FAMILIES).join(' or ')}`});
 }
 let count=null;
 try{count=outlineCount(doc);}catch(e){out.push({id:'outline_unreadable',issue:String(e.message)});}
 if(count!=null&&!(Number.isInteger(bookmarks)&&count===bookmarks))out.push({id:'bookmark_count',issue:`the outline has ${count} bookmarks; sections + cards = ${bookmarks}`});
 const mark=doc.context.lookup(doc.catalog.get(n('MarkInfo')));
 if(!doc.catalog.has(n('StructTreeRoot'))||!(mark instanceof PDFDict)||String(mark.get(n('Marked')))!=='true')out.push({id:'untagged',issue:'the PDF is not tagged'});
 if(!doc.catalog.has(n('Lang')))out.push({id:'no_language',issue:'the PDF sets no document language'});
 // One finding per kind and font, however many times it repeats.
 return [...new Map(out.map(f=>[f.id+'|'+f.issue,f])).values()];
}
