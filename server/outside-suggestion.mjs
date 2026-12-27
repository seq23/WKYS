// A tool the client does not already use may be suggested, but only when code can quote its source. The model names a
// product and, at most, a page; every price, date and description printed comes from the dated price list or from the
// vendor's own page, never from the model. No source means the suggestion is dropped, with the reason kept.
import {officialURL,discoveredVendor,explicitPriceLines,explicitCapabilityLines} from './assessment-research.mjs';
import {priceListEntry,fresh} from './vendor-prices.mjs';

// Three keeps a reply readable; a reply longer than a short list is a new tool audit, not an answer.
export const MAX_SUGGESTIONS=3;
const PAGE_BYTES=600000,PAGE_MS=10000;
export const OUTSIDE_HEADING='Tools to check';
export const OUTSIDE_NOTE='Suggestions outside the tools you named. Each line is quoted from the vendor page shown, with the date it was checked. Not part of the plan, costs or totals above.';

const one=s=>String(s??'').replace(/\s+/g,' ').trim();
const day=t=>new Date(t).toISOString().slice(0,10);
const usable=s=>s.length>0&&s.length<=600&&!/https?:|www\./i.test(s);

function fromPriceList(product,entry,now){
 if(!fresh(entry,now))return {reason:'STALE_PRICE_LIST'};
 const price_lines=entry.price_lines.map(one).filter(usable),says=(entry.page_words||[]).map(one).filter(usable);
 if(!price_lines.length)return {reason:'NO_PRICE_ON_PAGE'};
 return {item:{product:entry.product||product,url:entry.source_url,checked:day(Date.parse(entry.checked_at)),price_lines,says}};
}

const pageText=html=>html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi,' ').replace(/<\/?(p|div|li|tr|h\d|br|section|ul|ol|table)\b[^>]*>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/[ \t]+/g,' ');

// A vendor page is read only where the owner has switched model-chosen destinations on (the same switch the research
// pass obeys). One plain request, no redirect followed, no paid retrieval.
async function fromVendorPage(product,url,env,deps,now){
 if(env?.SPRY_DYNAMIC_VENDOR_RETRIEVAL_ENABLED!=='true')return {reason:'RETRIEVAL_OFF'};
 const u=officialURL(url);if(!u)return {reason:'NOT_AN_OFFICIAL_PAGE'};
 let html;
 try{
  const r=await (deps.fetch||fetch)(u.href,{redirect:'manual',signal:AbortSignal.timeout(PAGE_MS)});
  if(r.status!==200)return {reason:'PAGE_UNREADABLE'};
  html=(await r.text()).slice(0,PAGE_BYTES);
 }catch{return {reason:'PAGE_UNREADABLE'};}
 const title=one(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
 const vendor=discoveredVendor({url:u.href,title});
 if(!vendor||vendor.product.toLowerCase()!==product.toLowerCase())return {reason:'NOT_AN_OFFICIAL_PAGE'};
 const text=pageText(html),price_lines=explicitPriceLines(text).map(one).filter(usable).slice(0,3);
 if(!price_lines.length)return {reason:'NO_PRICE_ON_PAGE'};
 return {item:{product:vendor.product,url:u.href,checked:day(now),price_lines,says:explicitCapabilityLines(text).map(one).filter(usable).slice(0,2)}};
}

export async function verifySuggestions(raw,env,deps={},now=Date.now()){
 const kept=[],dropped=[],seen=new Set();
 for(const s of Array.isArray(raw)?raw:[]){
  const product=one(s?.product).slice(0,80);
  if(!product||seen.has(product.toLowerCase()))continue;
  seen.add(product.toLowerCase());
  if(kept.length>=MAX_SUGGESTIONS){dropped.push({product,reason:'OVER_LIMIT'});continue;}
  const entry=priceListEntry(product);
  let out=entry?fromPriceList(product,entry,now):null;
  if(!out?.item&&s?.url)out=await fromVendorPage(product,String(s.url),env,deps,now);
  if(out?.item)kept.push(out.item);else dropped.push({product,reason:out?.reason||'NO_SOURCE'});
 }
 return {kept,dropped};
}

// The block is written by code and sits after the whole report, so the plan's own text, costs and appendix are unchanged.
export function outsideBlock(list){
 if(!list?.length)return '';
 return '\n\n'+OUTSIDE_HEADING+'\n'+OUTSIDE_NOTE+'\n'+list.map(x=>['',x.product+' (suggestion)','Source: '+x.url,'Checked: '+x.checked,...x.price_lines.map(l=>'Price: '+l),...x.says.map(l=>'The page says: '+l)].join('\n')).join('\n')+'\n';
}

// Splits a stored report back into the verified body and its suggestions. A block that does not re-render to exactly
// the same text was edited by hand or by a model, and is refused.
export function splitOutside(report){
 const text=String(report??''),at=text.lastIndexOf('\n\n'+OUTSIDE_HEADING+'\n'+OUTSIDE_NOTE+'\n');
 if(at<0)return {body:text,list:[]};
 const tail=text.slice(at),refuse=()=>{throw new Error('OUTSIDE_SUGGESTIONS_CHANGED');};
 const list=tail.slice(('\n\n'+OUTSIDE_HEADING+'\n'+OUTSIDE_NOTE+'\n').length).trim().split(/\n\n/).map(part=>{
  const [head,...rows]=part.trim().split('\n'),value=p=>rows.filter(r=>r.startsWith(p)).map(r=>r.slice(p.length));
  const item={product:head.replace(/ \(suggestion\)$/,''),url:value('Source: ')[0],checked:value('Checked: ')[0],price_lines:value('Price: '),says:value('The page says: ')};
  if(!/^https:\/\//.test(item.url||'')||!/^\d{4}-\d{2}-\d{2}$/.test(item.checked||'')||!item.price_lines.length)refuse();
  return item;
 });
 if(outsideBlock(list)!==tail)refuse();
 return {body:text.slice(0,at),list};
}
