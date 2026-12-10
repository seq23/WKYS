// Reads the PDFs server/assessment-pdf.mjs writes (uncompressed content streams): the shown strings of each page, in
// drawing order, and the ActualText of customer lines. For tests and the sample-preview generator only.
const win=new Map([...`€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ`].map((c,i)=>[[128,130,131,132,133,134,135,136,137,138,139,140,142,145,146,147,148,149,150,151,152,153,154,155,156,158,159][i],c]));
const literal=s=>s.replace(/\\([0-7]{3}|[()\\])/g,(_,e)=>e.length===3?(n=>win.get(n)||String.fromCharCode(n))(parseInt(e,8)):e);
export function pdfPages(buf){
 const src=Buffer.from(buf).toString('latin1');
 return [...src.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(m=>[...m[1].matchAll(/\(((?:[^\\)]|\\.)*)\) Tj/g)].map(t=>literal(t[1])));
}
export const actualText=buf=>[...Buffer.from(buf).toString('latin1').matchAll(/ActualText <FEFF([0-9A-F]*)>/g)].map(m=>(m[1].match(/.{4}/g)||[]).map(h=>String.fromCharCode(parseInt(h,16))).join('')).join(' ').replace(/\s+/g,' ');
// How far down each page its body reaches, 0 (empty) to 1 (to the footer line): the lowest text baseline or filled box
// between the running head and the footer. Measures blank pages and short tails, the way a reader sees them.
export function pageDepths(buf,{top=712,bottom=78}={}){
 const src=Buffer.from(buf).toString('latin1');
 return [...src.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(m=>{let low=top;
  for(const t of m[1].matchAll(/([\d.-]+) ([\d.-]+) Td /g)){const y=Number(t[2]);if(y>=bottom&&y<=top+12)low=Math.min(low,y);}
  for(const r of m[1].matchAll(/([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) re f/g)){const y=Number(r[2]);if(y>=bottom-4&&y<=top)low=Math.min(low,y);}
  return Math.max(0,Math.min(1,(top-low)/(top-bottom)));});
}
