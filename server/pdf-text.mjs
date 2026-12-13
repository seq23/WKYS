// The shown text of a PDF server/assessment-pdf.mjs writes (uncompressed content streams, WinAnsi strings): each page's
// strings in drawing order, joined by line breaks. Used at publication to read the notices a buyer will see
// (server/assessment-exports.mjs); scripts/pdf-read.mjs is the test-side copy with layout helpers.
const WIN=new Map([...`€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ`].map((c,i)=>[[128,130,131,132,133,134,135,136,137,138,139,140,142,145,146,147,148,149,150,151,152,153,154,155,156,158,159][i],c]));
const literal=s=>s.replace(/\\([0-7]{3}|[()\\])/g,(_,e)=>e.length===3?(n=>WIN.get(n)||String.fromCharCode(n))(parseInt(e,8)):e);
const latin1=bytes=>{const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);let out='';for(let i=0;i<b.length;i+=8192)out+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return out;};
export function pdfShownText(bytes){
 const src=typeof bytes==='string'?bytes:latin1(bytes);
 return [...src.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(m=>[...m[1].matchAll(/\(((?:[^\\)]|\\.)*)\) Tj/g)].map(t=>literal(t[1])).join('\n')).join('\n');
}
