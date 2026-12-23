#!/usr/bin/env node
// Monthly check of the free AI workflow directory (site/directory-data.mjs): every one-pager's tool and source links
// and the prices behind the tools it names, plus a short list of searches the directory does not cover yet.
//   node scripts/directory-monthly-check.mjs [--out report.md]
// Rule 0: the check cannot pass while reading nothing.
//   NAMED STOP [DIRECTORY_EMPTY]          (exit 2) fewer than MIN_ENTRIES one-pagers or MIN_LINKS links were read
//   NAMED STOP [LINKS_NOT_VERIFIED]       (exit 75) too many links could not be fetched (403, 429, 5xx, timeout): unknown, never ok
//   NAMED STOP [DIRECTORY_PROBLEMS]       (exit 1) dead links, or a price nobody read by hand lately and today's page did not confirm
// Proposals (searches with no one-pager) never change the exit code: they are a list for a person to read.
// Free lanes only: plain fetches of public pages, no model, no paid API.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {ENTRIES} from '../site/directory-data.mjs';
import {VENDOR_LIBRARY,datedRow} from '../server/vendor-prices.mjs';
import {recheck,toolName} from './vendor-library.mjs';

const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const DAY_MS=86400000;
export const MIN_ENTRIES=40;           // the directory has 43; fewer read means the file or the import broke
export const MIN_LINKS=50;             // 63 distinct links today
export const MAX_UNKNOWN_SHARE=0.25;   // more than this many links we could not fetch: the run proves nothing
export const PRICE_READ_MAX_AGE_DAYS=45; // a price is trusted when read by hand within this many days, or confirmed by today's page
export const DEMAND_MAX_AGE_DAYS=45;   // search data older than this is flagged in the proposals
const UA='Mozilla/5.0 (compatible; wkys-directory-check; +https://wekeepyouspry.com)';

export function collectLinks(entries){
 const by=new Map();
 for(const e of entries)for(const [kind,list] of [['tool',e.tools||[]],['source',e.sources||[]]])
  for(const [name,url] of list){const l=by.get(url)||{url,name,uses:[]};l.uses.push(`${e.slug} (${kind})`);by.set(url,l);}
 return [...by.values()];
}
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'');}catch{return '';}};
// ok = 2xx. moved = it loaded, but on another site or sent from a deep page to the front page. dead = 404/410 (the page is gone).
// unknown = everything else (403/429 bot walls, 5xx, timeouts, no network): never counted as ok.
export function classify(url,res){
 if(!res)return {status:'unknown',detail:'no response'};
 const code=res.status;
 if(code===404||code===410)return {status:'dead',detail:`HTTP ${code}`};
 if(!(code>=200&&code<300))return {status:'unknown',detail:`HTTP ${code}`};
 const final=res.url||url;
 if(host(final)&&host(final)!==host(url))return {status:'moved',detail:`now ${final}`};
 try{const a=new URL(url),b=new URL(final);if(a.pathname.length>1&&b.pathname==='/')return {status:'moved',detail:`now ${final}`};}catch{}
 return {status:'ok',detail:`HTTP ${code}`};
}
export async function checkLinks(links,{fetchImpl=fetch,timeoutMs=15000,concurrency=6}={}){
 const out=new Array(links.length);let next=0;
 const one=async l=>{
  let r;
  for(let attempt=0;attempt<2;attempt++){
   try{const res=await fetchImpl(l.url,{redirect:'follow',signal:AbortSignal.timeout(timeoutMs),headers:{'user-agent':UA,accept:'text/html,*/*'}});r=classify(l.url,res);}
   catch(err){r={status:'unknown',detail:String(err?.name||err)};}
   if(r.status!=='unknown')break;
  }
  return {...l,...r};
 };
 await Promise.all(Array.from({length:Math.min(concurrency,links.length)||1},async()=>{for(;;){const i=next++;if(i>=links.length)return;out[i]=await one(links[i]);}}));
 return out;
}

// Which one-pager tools have a dated price row, and is that price trusted today?
// trusted = read by hand within PRICE_READ_MAX_AGE_DAYS (checked_by is not the fetch script), or confirmed by today's page fetch.
export function priceReport(entries,{now=Date.now(),rows=VENDOR_LIBRARY,confirmed=new Set()}={}){
 const byProduct=new Map();
 for(const e of entries)for(const [name] of e.tools||[]){
  const row=datedRow(name,now,rows)||datedRow(toolName(name),now,rows);
  if(!row)continue;
  const l=byProduct.get(row.product)||{product:row.product,row,pages:[]};l.pages.push(e.slug);byProduct.set(row.product,l);
 }
 const tracked=[...byProduct.values()].map(l=>{
  const age=Math.floor((now-Date.parse(l.row.checked_at))/DAY_MS);
  const hasPrice=Array.isArray(l.row.price_lines)&&l.row.price_lines.length>0;
  const trusted=!hasPrice||age<=PRICE_READ_MAX_AGE_DAYS||confirmed.has(l.product);
  return {product:l.product,age,hasPrice,trusted,source_url:l.row.source_url,pages:[...new Set(l.pages)]};
 });
 return {tracked,untracked:[...new Set(entries.flatMap(e=>(e.tools||[]).map(t=>t[0])))].filter(n=>!(datedRow(n,now,rows)||datedRow(toolName(n),now,rows)))};
}

// Proposals: searches people make (Search Console queries and the search loop's own targets) that no one-pager looks like it answers.
// A reading aid only: word overlap ranks them for a person; it never decides what a search meant and never publishes anything.
const STOP=new Set('a an the and or of for to in on with my your is are do does what how best vs near me it i we you ai small business'.split(' '));
const words=s=>String(s).toLowerCase().replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(w=>w&&!STOP.has(w));
export function proposals({targets,gsc,entries,now=Date.now(),max=10}){
 const covered=entries.map(e=>({slug:e.slug||'',set:new Set(words([e.title,e.summary,...(e.tools||[]).map(t=>t[0])].join(' ')))}));
 const pool=new Map();
 for(const t of targets?.targets||[])if(t?.query)pool.set(t.query,{query:t.query,demand:Number(t.score)||0,from:'search-loop target'});
 for(const q of gsc?.queries||[]){const k=q?.keys?.[0];if(k)pool.set(k,{query:k,demand:Number(q.impressions)||0,from:'Search Console'});}
 const notes=[];
 for(const [name,d] of [['targets.json',targets?.generated_at],['gsc_truth.json',gsc?.collected_at]]){
  const t=Date.parse(d);
  if(!Number.isFinite(t))notes.push(`${name}: no readable date, proposals may be old`);
  else if(now-t>DEMAND_MAX_AGE_DAYS*DAY_MS)notes.push(`${name}: ${Math.floor((now-t)/DAY_MS)} days old, proposals may be old`);
 }
 const list=[...pool.values()].map(p=>{const w=new Set(words(p.query));let best=0,nearest='';for(const c of covered){let n=0;for(const x of w)if(c.set.has(x))n++;const o=w.size?n/w.size:0;if(o>best){best=o;nearest=c.slug;}}return {...p,overlap:best,nearest};})
  .filter(p=>p.overlap<0.5).sort((a,b)=>b.demand-a.demand).slice(0,max);
 return {list,examined:pool.size,notes};
}

export function summarize({entries,links,prices,props,confirmedCount=0,drift=[]}){
 const count=s=>links.filter(l=>l.status===s).length;
 const dead=links.filter(l=>l.status==='dead'),moved=links.filter(l=>l.status==='moved'),unknown=links.filter(l=>l.status==='unknown');
 const needRead=prices.tracked.filter(p=>!p.trusted);
 const lines=[`OUTPUT ${entries.length} one-pagers, ${links.length} links read, ${prices.tracked.length} tools with a dated price row`];
 let code=0;
 if(entries.length<MIN_ENTRIES||links.length<MIN_LINKS){
  lines.push(`NAMED STOP [DIRECTORY_EMPTY]: read ${entries.length} one-pagers and ${links.length} links (floor ${MIN_ENTRIES} and ${MIN_LINKS}); nothing was checked, fix the import and rerun`);
  return {code:2,lines,count};
 }
 lines.push(`LINKS: ${count('ok')} ok, ${moved.length} moved, ${dead.length} dead, ${unknown.length} unknown of ${links.length}`);
 if(unknown.length/links.length>MAX_UNKNOWN_SHARE){
  lines.push(`NAMED STOP [LINKS_NOT_VERIFIED]: ${unknown.length} of ${links.length} links could not be fetched (over ${MAX_UNKNOWN_SHARE*100}%), so the run proves nothing; rerun later or from another network`);
  return {code:75,lines,count};
 }
 if(dead.length)for(const l of dead)lines.push(`DEAD LINK: ${l.url} (${l.detail}) used by ${l.uses.join(', ')}`);
 for(const l of moved)lines.push(`MOVED: ${l.url} ${l.detail}; used by ${l.uses.join(', ')}`);
 for(const l of unknown)lines.push(`UNKNOWN (not counted as ok): ${l.url} (${l.detail})`);
 lines.push(`PRICES: ${prices.tracked.length-needRead.length} trusted (read by hand within ${PRICE_READ_MAX_AGE_DAYS} days or confirmed by today's page: ${confirmedCount}), ${needRead.length} need a hand read`);
 for(const p of needRead)lines.push(`PRICE NEEDS A HAND READ: ${p.product} (${p.age} days since read; today's page did not confirm it) ${p.source_url}; shown on ${p.pages.join(', ')}`);
 for(const d of drift)lines.push(`PRICE DRIFT: ${d.product} (today's vendor page no longer shows: ${(d.missing||[]).join(' | ')||'a quoted price'}) ${d.source_url}`);
 if(dead.length||needRead.length){lines.push(`NAMED STOP [DIRECTORY_PROBLEMS]: ${dead.length} dead link(s), ${needRead.length} price(s) to read by hand: fix the one-pagers or re-date the rows from the vendor page`);code=1;}
 if(props){
  lines.push(`PROPOSALS (for a person to read, nothing is published): ${props.list.length} of ${props.examined} searches have no one-pager that looks like an answer`);
  for(const p of props.list)lines.push(`  - "${p.query}" (${p.from}, demand ${p.demand})`);
  for(const n of props.notes)lines.push(`  note: ${n}`);
 }
 if(!code)lines.push(`DIRECTORY_CHECK_OK: ${entries.length} one-pagers, ${links.length} links, ${prices.tracked.length} tracked prices`);
 return {code,lines,count};
}

// The page the monthly issue carries: the whole report plus each proposed search as a box a person ticks.
// It proposes only. No one-pager is written or published by the job, and no price is changed by it.
export function refreshDoc({lines,props,date}){
 const day=new Date(date).toISOString().slice(0,10);
 const out=[`# Directory refresh ${day}`,'',
  'Written by `scripts/directory-monthly-check.mjs` (monthly, GitHub Actions). This page changes nothing live: it is the monthly record. Dead links, prices and proposed one-pagers are fixed in ONE pull request (by the monthly Claude refresh run once it is scheduled, `data/directory-refresh/schedule.json`, or by a builder); a person lands it.','',
  '## Proposed new one-pagers (searches no one-pager answers)',''];
 const list=props?.list||[];
 if(!list.length)out.push('None this month.');
 for(const p of list)out.push(`- [ ] "${p.query}" (${p.from}, demand ${p.demand}); nearest existing one-pager: ${p.nearest||'none'} (${Math.round((p.overlap||0)*100)}% of its words covered)`);
 for(const n of props?.notes||[])out.push('',`Note: ${n}`);
 out.push('','## The check, line by line','','```',...lines,'```','');
 return out.join('\n');
}

const readJson=f=>{try{return JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));}catch{return null;}};
export async function main(argv,{fetchImpl=fetch,now=Date.now()}={}){
 const links=collectLinks(ENTRIES);
 const checked=await checkLinks(links,{fetchImpl});
 const pre=priceReport(ENTRIES,{now});
 // Today's page confirms a row only when every quote it holds is still on the page (the same check as the quarterly recheck).
 const rowsToRead=VENDOR_LIBRARY.filter(r=>pre.tracked.some(t=>t.product===r.product&&!t.trusted));
 const reread=rowsToRead.length?await recheck(rowsToRead,{fetchImpl,now}):[];
 const confirmed=new Set(reread.filter(r=>r.status==='confirmed').map(r=>r.product));
 const prices=priceReport(ENTRIES,{now,confirmed});
 const props=proposals({targets:readJson('data/search-loop/targets.json'),gsc:readJson('data/search-loop/gsc_truth.json'),entries:ENTRIES,now});
 const drift=reread.filter(x=>x.status==='drifted');
 const r=summarize({entries:ENTRIES,links:checked,prices,props,confirmedCount:confirmed.size,drift});
 const out=r.lines.join('\n');
 console.log(out);
 const i=argv.indexOf('--out');if(i>=0&&argv[i+1])fs.writeFileSync(argv[i+1],'# Directory monthly check\n\n```\n'+out+'\n```\n');
 // The refresh page exists only when the check really read the directory and the web (exit 0 or 1): a stop (2, 75) writes none.
 const j=argv.indexOf('--refresh-md');
 if(j>=0&&argv[j+1]&&(r.code===0||r.code===1))fs.writeFileSync(argv[j+1],refreshDoc({lines:r.lines,props,date:now}));
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## Directory monthly check\n\n```\n'+out+'\n```\n');
 return r.code;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exitCode=await main(process.argv.slice(2));
