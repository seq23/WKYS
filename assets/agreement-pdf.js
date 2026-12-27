// The published purchase agreement as a PDF the founder can send with an invoice. Exact stored text, plain pages,
// no library: Helvetica is built into every PDF reader, and its widths are measured with the browser's own font.
const W=612,H=792,M=64,SIZE=10.5,LEAD=15;
const canvasMeasure=()=>{const c=document.createElement('canvas').getContext('2d');c.font='100px Helvetica, Arial, sans-serif';return t=>c.measureText(t).width/100;};
// Helvetica's built-in encoding covers Latin letters plus these; anything else is refused, never swapped or dropped.
const EXTRA={'—':0x97,'–':0x96,'‘':0x91,'’':0x92,'“':0x93,'”':0x94,'•':0x95,'…':0x85,'€':0x80,'™':0x99};
const codes=t=>[...t].map(ch=>{const n=ch.codePointAt(0);if(EXTRA[ch])return EXTRA[ch];if((n>=32&&n<=126)||(n>=160&&n<=255))return n;throw Error('The agreement has a character this PDF cannot show. Use "View exact published text" instead.');});
const hex=t=>'<'+codes(t).map(n=>n.toString(16).padStart(2,'0')).join('')+'>';
export function wrap(text,width,measure){
 const out=[];
 for(const para of text.replace(/\r\n?/g,'\n').replace(/\t/g,' ').split('\n')){
  let line='';
  for(let word of para.split(' ')){
   const next=line?line+' '+word:word;
   if(measure(next)<=width){line=next;continue;}
   if(line)out.push(line);
   while(measure(word)>width){let n=word.length-1;while(n>1&&measure(word.slice(0,n))>width)n--;out.push(word.slice(0,n));word=word.slice(n);}
   line=word;
  }
  out.push(line);
 }
 return out;
}
export function agreementPdf({body,version,title='SPRY AI Blueprint Agreement'},measure=canvasMeasure()){
 const lines=wrap(body,(W-2*M)/SIZE,measure),per=Math.floor((H-2*M-LEAD)/LEAD),pages=[];
 for(let i=0;i<lines.length;i+=per)pages.push(lines.slice(i,i+per));
 const objs=['<</Type/Catalog/Pages 2 0 R/Lang(en-US)>>','','<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'],kids=[];
 pages.forEach((page,i)=>{
  const text=page.map(l=>l?hex(l)+' Tj T*':'T*').join('\n');
  const stream='BT /F1 '+SIZE+' Tf '+LEAD+' TL '+M+' '+(H-M)+' Td\n'+text+'\nET\nBT /F1 8 Tf '+M+' '+(M-24)+' Td '+hex(title+', version '+version+', page '+(i+1)+' of '+pages.length)+' Tj ET';
  objs.push('<</Length '+stream.length+'>>\nstream\n'+stream+'\nendstream');
  objs.push('<</Type/Page/Parent 2 0 R/MediaBox[0 0 '+W+' '+H+']/Resources<</Font<</F1 3 0 R>>>>/Contents '+objs.length+' 0 R>>');
  kids.push(objs.length+' 0 R');
 });
 objs[1]='<</Type/Pages/Count '+pages.length+'/Kids['+kids.join(' ')+']>>';
 let out='%PDF-1.4\n';const at=[];
 objs.forEach((o,i)=>{at.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});
 const x=out.length;
 out+='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+at.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<</Size '+(objs.length+1)+'/Root 1 0 R>>\nstartxref\n'+x+'\n%%EOF\n';
 return new TextEncoder().encode(out);
}
