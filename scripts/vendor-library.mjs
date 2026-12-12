#!/usr/bin/env node
// The dated vendor library job (design v7 PD23, V17). Two modes:
//   node scripts/vendor-library.mjs coverage [--strict]
//     For every industry pack, which of its top 5 systems have a dated library row a Blueprint may print. A pack that
//     outreach targets with no dated row fails its TEST render (PD23); --strict exits 2 (VENDOR_LIBRARY_UNDATED).
//   node scripts/vendor-library.mjs recheck [--out <file>]
//     Re-reads every row's vendor page and checks each of its page_words is still there. A row is "confirmed" only
//     when the page loaded and every word matched; a failed fetch is "unknown", never confirmed. Confirmed rows may be
//     re-dated (checked_at, checked_by 'scripts/vendor-library.mjs'); the rest age out and stop printing a price at
//     PRINT_MAX_AGE_DAYS. Exits 1 when nothing could be confirmed (VENDOR_RECHECK_NOTHING_CONFIRMED).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {VENDOR_PRICES,datedRow} from '../server/vendor-prices.mjs';

const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
// PD23: the packs outreach targets first; the PE overlay is read through its sector pack.
export const OUTREACH_PACKS=Object.freeze(['home_services','property_mgmt','insurance','distribution','manufacturing','accounting']);
export const TOP_N=5;
export const toolName=s=>String(s).replace(/\s*\(.*$/,'').trim();
export function loadPackFiles(dir=path.join(ROOT,'data','packs')){
 return fs.readdirSync(dir).filter(f=>/^[a-z][a-z_]*\.json$/.test(f)).map(f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')));
}
export function coverage(packs,now=Date.now(),rows=VENDOR_PRICES){
 return packs.filter(p=>Array.isArray(p.software)).map(p=>{
  const top=p.software.slice(0,TOP_N).map(toolName).filter(Boolean);
  const dated=top.filter(t=>datedRow(t,now,rows));
  return {id:p.id,top,dated,undated:top.filter(t=>!dated.includes(t)),outreach:OUTREACH_PACKS.includes(p.id)};
 });
}
const norm=s=>String(s).replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').toLowerCase();
export async function recheck(rows=VENDOR_PRICES,{fetchImpl=fetch,now=Date.now(),timeoutMs=15000}={}){
 const out=[];
 for(const e of rows){
  let status='unknown',missing=[],reason='';
  try{
   const res=await fetchImpl(e.source_url,{signal:AbortSignal.timeout(timeoutMs),headers:{'user-agent':'vendor-price-check'}});
   if(!res||!res.ok){reason=`HTTP ${res?.status??'no response'}`;}
   else{const page=norm(await res.text());missing=(e.page_words||[]).filter(w=>!page.includes(norm(w)));
    if(!(e.page_words||[]).length)reason='row has no page_words to check';
    else status=missing.length?'drifted':'confirmed';}
  }catch(err){reason=String(err?.name||err);}
  out.push({product:e.product,source_url:e.source_url,status,missing,reason,...(status==='confirmed'?{checked_at:new Date(now).toISOString(),checked_by:'scripts/vendor-library.mjs'}:{})});
 }
 return out;
}
async function main(argv){
 const [mode,...rest]=argv;
 if(mode==='coverage'){
  const rep=coverage(loadPackFiles());
  for(const r of rep)console.log(`${r.outreach?'*':' '} ${r.id}: ${r.dated.length}/${r.top.length} dated${r.undated.length?` — no dated row: ${r.undated.join(', ')}`:''}`);
  const failing=rep.filter(r=>r.outreach&&!r.dated.length);
  if(failing.length){console.error(`VENDOR_LIBRARY_UNDATED: ${failing.length} outreach pack(s) with no dated row in their top ${TOP_N}: ${failing.map(r=>r.id).join(', ')}`);if(rest.includes('--strict'))return 2;}
  return 0;
 }
 if(mode==='recheck'){
  const rep=await recheck();const n=s=>rep.filter(r=>r.status===s).length;
  for(const r of rep.filter(r=>r.status!=='confirmed'))console.log(`${r.status}: ${r.product}${r.missing.length?` (page no longer shows: ${r.missing.join(' | ')})`:''}${r.reason?` (${r.reason})`:''}`);
  const i=rest.indexOf('--out');if(i>=0&&rest[i+1])fs.writeFileSync(rest[i+1],JSON.stringify(rep,null,1)+'\n');
  console.log(`VENDOR_RECHECK: ${n('confirmed')} confirmed, ${n('drifted')} drifted, ${n('unknown')} unknown of ${rep.length}`);
  if(!n('confirmed')){console.error('VENDOR_RECHECK_NOTHING_CONFIRMED');return 1;}
  return 0;
 }
 console.error('usage: vendor-library.mjs coverage [--strict] | recheck [--out <file>]');return 64;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exitCode=await main(process.argv.slice(2));
