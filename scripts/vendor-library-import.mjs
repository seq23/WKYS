#!/usr/bin/env node
// Imports researched vendor rows into the dated vendor library (design v7 PD23, V17) after re-reading every quoted page.
//   node scripts/vendor-library-import.mjs <research.json> [--pass <later pass.json>]... [--pages <cache dir>] [--out data/vendor-library.json]
// Each quote ("page words") is looked for on the page it is credited to, word for word (case, spacing, curly quotes and
// HTML entities aside; "..." in a quote marks a cut, and each piece must appear in order). Only what is found is imported
// as sourced:
// - a price is sourced only when every USD figure of every price line is a $ figure inside a quote found on the page;
//   otherwise the row prints no price at all (vendorFact falls back to "check your plan");
// - a row is quote-only only when the research says the vendor publishes no price ("quote-only: ...");
// - native_ai, api_on_plan and automation_allowed are sourced only when their page loaded and showed the quote for them;
// - anything else stays unsourced and is listed under failed_quotes / unsourced, never guessed.
// A page that could not be read is never a match. The pure part (importRow) is tested in vendor-library-test.mjs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {pageHas,norm} from './vendor-library.mjs';
import {priceSourced} from '../server/vendor-prices.mjs';
import {explicitPriceLines,priceBasis} from '../server/assessment-research.mjs';

const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
export const FACT_FIELDS=Object.freeze(['native_ai','api_on_plan','automation_allowed']);
// The other V17/PD128/PD134 facts a row may carry, and the source keys the research files them under. Sourced only when
// their page loaded and showed at least one of the row's quotes.
export const EXTRA_FACTS=Object.freeze({limit:['limit','limits'],free_runs_month:['free_runs_month','automation','limits'],suite_includes:['suite'],training_default:['training_default']});
// The copy expert's rule (p1b copy, 12 Dec 2026): "the [Vendor] partner that serves your area" only for vendors that
// sell through partners.
const PARTNER_SELLERS=/^(Epicor|Infor|Acumatica|Applied)\b/;
// Stale-row corrections the coordinator named (P1b brief, 12 Dec 2026), applied before the re-check so they are verified
// like every other line: the research's Microsoft 365 row replaces the library's 'Microsoft 365' row (Business Standard
// USD 14.00, was 12.50; Premium USD 22.00), with the no-Copilot plans first; TaxDome is priced per client with 20 seats
// included, and its Extended API is quote-only ("Get pricing"), never the USD 100 that belongs to Managed Client Care.
export const RENAME=Object.freeze({'Microsoft 365 Business Standard with Copilot':'Microsoft 365'});
export const FIXES=Object.freeze({
 'Microsoft 365':{price_lines:['Microsoft 365 Business Standard (no Copilot): USD 14 per user per month, paid yearly',
  'Microsoft 365 Business Premium (no Copilot): USD 22 per user per month, paid yearly',
  'Microsoft 365 Business Standard (no Copilot) on a monthly subscription: USD 16.80 per user per month',
  'Microsoft 365 Business Premium (no Copilot) on a monthly subscription: USD 26.40 per user per month',
  'Microsoft 365 Business Basic: USD 7 per user per month, paid yearly','Microsoft 365 Business Standard with Copilot: USD 23.50 per user per month, paid yearly',
  'Microsoft 365 Business Premium with Copilot: USD 32 per user per month, paid yearly']},
 TaxDome:{price_lines:['TaxDome single plan with 20 seats included (pricing starts at 150 active clients): USD 1500 per year, billed annually',
  'TaxDome single plan, per active client: USD 0.83 per client per month',
  'TaxDome AI add-on (includes MCP and API): USD 200 per month for the whole team'],
  quote_only_parts:[{name:'Extended API',words:'Extended API Connect TaxDome to your own tools and internal systems with our public API ... Get pricing'}]},
 // Pass 3 corrections (vendor follow-up brief, 12 Dec 2026). n8n: a US read of the page shows USD $20 and $50, not EUR.
 // Zapier: the monthly figures show only behind the Pay monthly toggle, which a page read never sees, so only the yearly
 // view's figures are kept (price lines and the first-paid fact alike). HawkSoft: "Included in your HawkSoft subscription"
 // is about HawkLink, a browser extension, not the API, so it never backs the API or automation facts.
 'n8n Cloud':{price_lines:['n8n Cloud Starter: USD 20 per month, billed annually, 2.5K workflow executions',
  'n8n Cloud Pro: USD 50 per month, billed annually'],
  free_runs_month:{free:0,unit:'executions',note:'no free cloud tier; trial of 1,000 executions; self-hosted Community edition on GitHub (price not stated)',first_paid:'Starter USD 20/mo billed annually, 2.5K executions'},
  note:'A US read of the pricing page shows USD $20 and $50 (pass 3, 12 Dec 2026).'},
 Zapier:{price_lines:['Zapier Free: USD 0 per month, 100 tasks','Zapier Professional: from USD 19.99 per month on the yearly plan, 750 tasks',
  'Zapier Team: from USD 69 per month on the yearly plan, 2,000 tasks'],
  free_runs_month:{free:100,unit:'tasks',first_paid:'Professional 750 tasks, from USD 19.99/mo on the yearly plan'}},
 HawkSoft:{drop_page_words:['HawkLink: Included in your HawkSoft subscription.','bindable quotes instead of ballpark estimates. Included in your HawkSoft subscription.']},
});
// One research pass applied to the file before it: each "fixed" entry swaps the quote that failed for the exact page
// string, wherever the row carries it (page_words or a pass2 entry); "unsourced" entries leave the failing quote in, so it
// stays listed under failed_quotes. The pass's rows are added (or replace a row of the same product). A fixed entry
// whose quote is not in its row is returned under missed, never skipped quietly.
// A failed quote listed with a "..." cut matches the row's full quote it was cut from.
const quoteKey=s=>norm(s).replace(/[\u2010-\u2013]/g,'-');
const sameQuote=(w,failed)=>typeof w==='string'&&(quoteKey(w)===quoteKey(failed)||(/\.\.\.|\u2026/.test(failed)&&pageHas(quoteKey(w),quoteKey(failed))));
export function applyPass(base,pass){
 const rows=structuredClone(Array.isArray(base?.rows)?base.rows:[]),missed=[];let applied=0;
 for(const f of Array.isArray(pass?.fixes)?pass.fixes:[]){
  if(f.status!=='fixed')continue;
  const r=rows.find(x=>x.product===f.vendor);
  if(!r||typeof f.exact_page_string!=='string'||!f.exact_page_string.trim()||typeof f.failed_words!=='string'){missed.push({vendor:f.vendor,field:f.field,failed_words:f.failed_words,why:r?'no exact page string':'no row for this vendor'});continue;}
  const swap=v=>Array.isArray(v)?v.map(w=>sameQuote(w,f.failed_words)?(hit++,f.exact_page_string):w):sameQuote(v,f.failed_words)?(hit++,f.exact_page_string):v;
  let hit=0;r.page_words=swap(r.page_words);for(const p of Array.isArray(r.pass2)?r.pass2:[])if(p.page_words!=null)p.page_words=swap(p.page_words);
  if(hit)applied++;else missed.push({vendor:f.vendor,field:f.field,failed_words:f.failed_words,why:'the failed quote is not in the row'});
 }
 for(const n of Array.isArray(pass?.rows)?pass.rows:[]){const i=rows.findIndex(x=>x.product===n.product);if(i>=0)rows[i]=structuredClone(n);else rows.push(structuredClone(n));}
 return {research:{...base,generated:pass?.generated||base?.generated,rows},applied,missed};
}
const wordsOf=v=>Array.isArray(v)?v:typeof v==='string'&&v?[v]:[];
const urlOk=u=>typeof u==='string'&&/^https:\/\//.test(u);
const dollars=s=>[...String(s).matchAll(/\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/g)].map(m=>Number(m[1].replaceAll(',','')+'.'+(m[2]||'0')));
const usd=s=>[...String(s).matchAll(/USD\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/g)].map(m=>Number(m[1].replaceAll(',','')+'.'+(m[2]||'0')));
// The printable part of a researched value: clauses saying "unsourced" are internal and dropped.
export const printable=v=>String(v||'').split(/;\s*/).filter(c=>c&&!/unsourced|to confirm/i.test(c)).join('; ').trim();

// One researched row + the text of its pages ({url: text|null}) -> {row, failed, unsourced}.
export function importRow(raw,pages,{read='2026-12-12'}={}){
 const product=RENAME[raw.product]||raw.product,fix=FIXES[product]||{},{quote_only_parts:_q,drop_page_words:drop=[],...over}=fix;
 const keep=v=>Array.isArray(v)?v.filter(w=>!drop.includes(w)):drop.includes(v)?[]:v;
 const r={...raw,product,...over,page_words:keep(raw.page_words),pass2:Array.isArray(raw.pass2)?raw.pass2.map(p=>p.page_words==null?p:{...p,page_words:keep(p.page_words)}):raw.pass2};
 const failed=[],unsourced=[],src=r.sources||{},pass2=Array.isArray(r.pass2)?r.pass2:[];
 const text=u=>urlOk(u)&&typeof pages[u]==='string'?pages[u]:null;
 const urls=[...new Set([r.source_url,...Object.values(src),...pass2.map(p=>p.url)].filter(urlOk))];
 // Where each quote was found (first page that shows it).
 const foundAt=new Map();
 for(const w of wordsOf(r.page_words)){const u=urls.find(u=>text(u)!=null&&pageHas(text(u),w));if(u)foundAt.set(w,u);
  else failed.push({product:r.product,field:'page_words',url:urls.filter(u=>text(u)!=null).join(' ')||r.source_url,words:w,reason:urls.some(u=>text(u)!=null)?'not on the page':'page could not be read'});}
 for(const p of pass2)for(const w of wordsOf(p.page_words))if(!foundAt.has(w)){
  if(urlOk(p.url)&&text(p.url)!=null&&pageHas(text(p.url),w))foundAt.set(w,p.url);
  else if(!failed.some(f=>f.words===w))failed.push({product:r.product,field:p.field,url:p.url,words:w,reason:text(p.url)!=null?'not on the page':'page could not be read'});}
 const quotesOn=u=>[...foundAt].filter(([,at])=>at===u).map(([w])=>w);
 // Price: every USD figure of every price line must be a $ figure in a found quote, and every other number in it
 // (seats, minimums, clients) a number in a found quote.
 const shown=new Set([...foundAt.keys()].flatMap(dollars));
 const lines=wordsOf(r.price_lines);
 const priceOk=lines.length>0&&lines.every(l=>usd(l).length>0&&usd(l).every(n=>shown.has(n)))&&priceSourced({product:r.product,price_lines:lines,page_words:[...foundAt.keys()]});
 const quoteOnly=!lines.length&&pass2.some(p=>/price/.test(p.field||'')&&p.status==='unsourced'&&/^quote-only/i.test(p.why||''));
 if(lines.length&&!priceOk)unsourced.push({field:'price',why:'a price line has a figure that no quote found on the page shows'});
 else if(!lines.length)unsourced.push({field:'price',why:quoteOnly?'quote-only: the vendor publishes no price':'no price researched'});
 // Price pages: where the quotes behind the price lines were found.
 const priceWords=[...foundAt.keys()].filter(w=>dollars(w).some(n=>lines.some(l=>usd(l).includes(n))));
 const priceUrl=priceOk?(foundAt.get(priceWords[0])||r.source_url):null;
 const facts={};
 for(const f of FACT_FIELDS){
  const value=printable(r[f]),u=src[f]||src.all||null;
  if(!value||/^unsourced/i.test(String(r[f]||''))){facts[f]=null;unsourced.push({field:f,why:'no vendor page read states it'});continue;}
  if(!urlOk(u)){facts[f]=null;unsourced.push({field:f,why:'no source page named for it'});continue;}
  const own=pass2.filter(p=>p.field===f||String(p.field||'').split('+').includes(f)).flatMap(p=>wordsOf(p.page_words));
  const words=own.length?own.filter(w=>foundAt.get(w)===u||(text(u)!=null&&pageHas(text(u),w))):quotesOn(u);
  if(!words.length||(own.length&&words.length<own.length)){facts[f]=null;unsourced.push({field:f,why:text(u)==null?'its page could not be read':'its quote is not on the page'});continue;}
  facts[f]={value,source_url:u,page_words:words};
 }
 for(const [f,keys] of Object.entries(EXTRA_FACTS)){
  if(r[f]==null)continue;
  const u=keys.map(k=>src[k]).find(urlOk)||src.all||null,words=urlOk(u)?quotesOn(u):[];
  const value=typeof r[f]==='object'?Object.fromEntries(Object.entries(r[f]).map(([k,v])=>[k,printable(v)]).filter(([,v])=>v)):printable(r[f]);
  if(!words.length||!value||(typeof value==='object'&&!Object.keys(value).length)){unsourced.push({field:f,why:urlOk(u)?(text(u)==null?'its page could not be read':'no quote found on its page'):'no source page named for it'});continue;}
  facts[f]={value,source_url:u,page_words:words};
 }
 const sourceUrl=priceUrl||r.source_url;
 const row={product:r.product,category:r.category,pack:r.pack,source_url:sourceUrl,checked_at:`${read}T12:00:00.000Z`,
  checked_by:'scripts/vendor-library-import.mjs (each quote re-read on its page)',paid_relationship:r.paid_relationship===false?false:true,
  page_words:quotesOn(sourceUrl),price_lines:priceOk?lines:[],quote_only:quoteOnly,sells_through_partners:PARTNER_SELLERS.test(r.product),
  // Quotes found on other pages of the same row, so the recheck job reads them too.
  evidence:urls.filter(u=>u!==sourceUrl).map(u=>({url:u,page_words:quotesOn(u)})).filter(e=>e.page_words.length),
  facts};
 // A part of a priced plan the vendor sells only on request, kept only when its own quote was found.
 const parts=(fix.quote_only_parts||[]).filter(q=>foundAt.has(q.words)).map(q=>q.name);
 if(parts.length)row.quote_only_parts=parts;
 // Research evidence (VENDOR_PRICES) takes only rows whose every price line the research extractor admits as one
 // recurring USD price; the others still print through vendorFact, with their conditions, but are not research evidence.
 row.research_evidence=priceOk&&lines.every(l=>{const a=explicitPriceLines(l);return a.length===1&&priceBasis(a[0])==='recurring';});
 // The researcher's note is internal (dated sources, SUSPECTED items): kept for the record, never printed (priceListEvidence
 // prints only a hand row's note).
 if(r.note)row.research_note=String(r.note);
 return {row,failed,unsourced};
}

// Page text, as a reader sees it: a real browser first (scripts, styles and templates removed; hidden plan toggles
// kept), then a plain fetch. Cached by URL hash so a re-run reads the same copy. A page that fails both is null.
async function readPages(urls,cacheDir){
 fs.mkdirSync(cacheDir,{recursive:true});
 const file=u=>path.join(cacheDir,crypto.createHash('sha256').update(u).digest('hex').slice(0,24)+'.txt');
 const out={},todo=[];
 for(const u of urls){if(fs.existsSync(file(u))){const t=fs.readFileSync(file(u),'utf8');out[u]=t.startsWith('\u0000FAILED')?null:t;}else todo.push(u);}
 if(!todo.length)return out;
 const {chromium}=await import('playwright');
 const browser=await chromium.launch();
 const ctx=await browser.newContext({userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',locale:'en-US'});
 for(const u of todo){
  let t=null;
  try{const page=await ctx.newPage();const res=await page.goto(u,{waitUntil:'domcontentloaded',timeout:45000});
   await page.waitForTimeout(3500);
   if(res&&res.status()<400)t=await page.evaluate(()=>{const b=document.body.cloneNode(true);b.querySelectorAll('script,style,noscript,template').forEach(n=>n.remove());return document.body.innerText+'\n'+b.textContent;});
   await page.close();}catch{}
  if(!t||t.length<200){try{const r=await fetch(u,{signal:AbortSignal.timeout(20000),headers:{'user-agent':'vendor-price-check'}});
   if(r.ok){const h=await r.text();t=(t||'')+'\n'+h.replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi,' ');}}catch{}}
  out[u]=t&&t.length>=200?t:null;
  fs.writeFileSync(file(u),out[u]??'\u0000FAILED');
  process.stderr.write(`${out[u]?'read':'FAILED'} ${u}\n`);
 }
 await browser.close();
 return out;
}

async function main(argv){
 const [input,...rest]=argv;const opt=k=>{const i=rest.indexOf(k);return i>=0?rest[i+1]:null;};
 if(!input){console.error('usage: vendor-library-import.mjs <research.json> [--pass <file>]... [--pages <dir>] [--out <file>]');return 64;}
 let research=JSON.parse(fs.readFileSync(input,'utf8'));const from=[path.basename(input)];
 for(let i=0;i<rest.length;i++)if(rest[i]==='--pass'&&rest[i+1]){
  const x=applyPass(research,JSON.parse(fs.readFileSync(rest[i+1],'utf8')));
  if(x.missed.length){console.error(`VENDOR_IMPORT_PASS_MISSED: ${x.missed.length} fixed quote(s) of ${path.basename(rest[i+1])} not applied: ${x.missed.map(m=>`${m.vendor} ${m.field} (${m.why})`).join('; ')}`);return 3;}
  research=x.research;from.push(path.basename(rest[i+1]));console.error(`pass ${path.basename(rest[i+1])}: ${x.applied} quote(s) replaced, ${research.rows.length} rows`);}
 const read=String(research.generated||'').slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(read)){console.error('VENDOR_IMPORT_NO_DATE: the research file has no generated date');return 2;}
 const urls=[...new Set(research.rows.flatMap(r=>[r.source_url,...Object.values(r.sources||{}),...(r.pass2||[]).map(p=>p.url)]).filter(urlOk))];
 const pages=await readPages(urls,opt('--pages')||path.join(ROOT,'.vendor-pages'));
 const rows=[],failed=[],unsourced=[];
 for(const r of research.rows){const x=importRow(r,pages,{read});rows.push(x.row);failed.push(...x.failed);unsourced.push(...x.unsourced.map(u=>({product:r.product,...u})));}
 const out={read,checked_by:'scripts/vendor-library-import.mjs',from:from.join(' + '),rows,failed_quotes:failed,unsourced};
 fs.writeFileSync(opt('--out')||path.join(ROOT,'data','vendor-library.json'),JSON.stringify(out,null,1)+'\n');
 const n=(f)=>rows.filter(f).length;
 console.log(`VENDOR_IMPORT: ${rows.length} rows; priced ${n(r=>r.price_lines.length)}, quote-only ${n(r=>r.quote_only)}; facts sourced ${rows.reduce((a,r)=>a+FACT_FIELDS.filter(f=>r.facts[f]).length,0)} of ${rows.length*3}; quotes failed ${failed.length}; pages unread ${urls.filter(u=>pages[u]==null).length} of ${urls.length}`);
 if(!rows.some(r=>r.price_lines.length||FACT_FIELDS.some(f=>r.facts[f]))){console.error('VENDOR_IMPORT_NOTHING_SOURCED');return 1;}
 return 0;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exitCode=await main(process.argv.slice(2));
export {norm};
