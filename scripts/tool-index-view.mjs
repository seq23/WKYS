#!/usr/bin/env node
// docs/tool-index.html: the tool index as a person reads it, by industry then job, then A to Z. An internal page:
// one self-contained file, no script, noindex, and not part of public/ (the build never copies docs/).
//   node scripts/tool-index-view.mjs           write docs/tool-index.html
//   node scripts/tool-index-view.mjs --check   exit 1 when the committed page differs from the data
// The rows come from data/tool-index.json; which industry a row sits under is the shard that holds it.
// scripts/tool-index-merge.mjs writes this page too, so a merge of the shards never leaves it behind.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {INDEX_FILE,SHARD_DIR,readIndex,readShards} from './tool-index.mjs';

export const VIEW_FILE=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../docs/tool-index.html');

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const byName=(a,b)=>a.localeCompare(b,'en',{sensitivity:'base'})||a.localeCompare(b,'en');
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const day=iso=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||'');return m&&MONTHS[m[2]-1]?`${+m[3]} ${MONTHS[m[2]-1]} ${m[1]}`:'date not recorded';};
// A shard's file name as a heading. Only names that plain capitals would get wrong are spelled out.
const LABELS={'ai-assistants':'AI assistants',msp:'MSP (IT services)','commerce-creator':'Commerce and creators',
 'finance-ops':'Finance operations','library-notes':'Library notes','sales-marketing':'Sales and marketing',
 'support-phone':'Support and phone','work-docs':'Work and documents','home-services':'Home services'};
const label=g=>LABELS[g]||g.charAt(0).toUpperCase()+g.slice(1).replaceAll('-',' ');
const jobLabel=c=>c?c.charAt(0).toUpperCase()+c.slice(1):'No job recorded';
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'x';
const letterOf=name=>{const c=name.normalize('NFD').charAt(0).toUpperCase();return c>='A'&&c<='Z'?c:'0-9';};
const count=(n,word)=>`${n} ${word}${n===1?'':'s'}`;

const prices=r=>r.quote_only===true?['price on request']:r.price_lines?.length?r.price_lines:['no price recorded'];
const priceHtml=r=>prices(r).map(p=>`<span class="p">${esc(p)}</span>`).join('');
const source=url=>{
 let u;try{u=new URL(url);}catch{return '<span>no price page recorded</span>';}
 return u.protocol==='https:'?`<a href="${esc(url)}" rel="noreferrer">Price page: ${esc(u.hostname.replace(/^www\./,''))}</a>`
  :'<span>no secure price page recorded</span>';
};
const advice=r=>(r.buy_when?`<p><b>Buy when</b> ${esc(r.buy_when)}</p>`:'')+(r.instead_when?`<p><b>Instead when</b> ${esc(r.instead_when)}</p>`:'');

const CSS=`:root{color-scheme:light dark;--ink:#14251e;--paper:#f6f4eb;--soft:#52605a;--rule:#cfcbb8;--link:#1d5c43}
@media (prefers-color-scheme:dark){:root{--ink:#eae8de;--paper:#121a16;--soft:#a7b3ac;--rule:#34423b;--link:#8fd1b0}}
*{box-sizing:border-box}
body{margin:0 auto;max-width:44rem;padding:1rem;background:var(--paper);color:var(--ink);font:1rem/1.45 Georgia,serif;overflow-wrap:anywhere}
h1{font-size:1.6rem;margin:.2rem 0}
h2{font-size:1.3rem;border-top:3px solid var(--ink);padding-top:.5rem;margin:2.5rem 0 .5rem}
h3{font-size:1.1rem;border-bottom:1px solid var(--rule);padding-bottom:.2rem;margin:1.5rem 0 .5rem}
h4{font-size:1rem;margin:0}
p{margin:.25rem 0}
a{color:var(--link)}
ul{list-style:none;margin:0;padding:0}
.links{display:flex;flex-wrap:wrap;gap:.4rem}
.links a{display:inline-block;min-width:2.75rem;min-height:2.75rem;padding:.6rem .7rem;border:1px solid var(--rule);border-radius:.4rem;text-align:center;text-decoration:none}
.t{padding:.7rem 0;border-bottom:1px solid var(--rule)}
.price{font-weight:bold}
.p{display:block;padding-left:.8rem;text-indent:-.8rem;margin-top:.15rem}
.meta,.soft{color:var(--soft);font-size:.9rem}
.meta a{display:inline-block;padding:.35rem 0}
.az li{padding:.55rem 0;border-bottom:1px solid var(--rule)}
.az a{font-weight:bold}
.top{font-size:.9rem;margin:.8rem 0}`;

export function render(index,shards){
 if(!index.rows.length)throw new Error('NAMED STOP [VIEW_EMPTY] the tool index holds no rows, so there is nothing to show');
 const groupOf=new Map();
 for(const {group,index:s} of shards)for(const r of s.rows)groupOf.set(r.product,group);
 const lost=index.rows.filter(r=>!groupOf.has(r.product)).map(r=>r.product);
 if(lost.length)throw new Error(`NAMED STOP [VIEW_NO_GROUP] no shard holds ${lost.join(', ')}: run node scripts/tool-index-merge.mjs`);

 const taken=new Set();
 const anchor=(prefix,name)=>{let id=`${prefix}-${slug(name)}`,n=2;while(taken.has(id))id=`${prefix}-${slug(name)}-${n++}`;taken.add(id);return id;};
 const groups=new Map(),az=[];
 for(const r of index.rows){
  const g=groupOf.get(r.product),jobs=groups.get(g)||groups.set(g,new Map()).get(g);
  (jobs.get(r.category||'')||jobs.set(r.category||'',[]).get(r.category||'')).push(r);
 }
 const sections=[],contents=[];
 for(const g of [...groups.keys()].sort((a,b)=>byName(label(a),label(b)))){
  const jobs=[...groups.get(g)].sort((a,b)=>byName(a[0],b[0]));
  const total=jobs.reduce((n,[,rows])=>n+rows.length,0),gid=anchor('g',g),jobLinks=[],blocks=[];
  for(const [job,rows] of jobs){
   const jid=anchor('j',`${g} ${job}`);
   jobLinks.push(`<a href="#${jid}">${esc(jobLabel(job))} (${rows.length})</a>`);
   blocks.push(`<h3 id="${jid}">${esc(jobLabel(job))}</h3>`);
   for(const r of [...rows].sort((a,b)=>byName(a.product,b.product))){
    const id=anchor('t',r.product);
    az.push({name:r.product,html:`<li><a href="#${id}">${esc(r.product)}</a>: ${esc(jobLabel(job))} <span class="soft">(${esc(label(g))})</span>${priceHtml(r)}<span class="soft">checked ${day(r.checked_on)}</span></li>`});
    blocks.push(`<article class="t" id="${id}"><h4>${esc(r.product)}</h4><p class="soft">${esc(jobLabel(job))}</p><p class="price">${priceHtml(r)}</p>${advice(r)}${r.free_tier?`<p><b>Free option</b> ${esc(r.free_tier)}</p>`:''}<p class="meta">Checked ${day(r.checked_on)}<br>${source(r.source_url)}</p></article>`);
   }
  }
  contents.push(`<a href="#${gid}">${esc(label(g))} (${total})</a>`);
  sections.push(`<section><h2 id="${gid}">${esc(label(g))} (${total})</h2><nav class="links" aria-label="Jobs in ${esc(label(g))}">${jobLinks.join('')}</nav>${blocks.join('\n')}<p class="top"><a href="#top">Back to the top</a></p></section>`);
 }

 // Tools the index judges but holds no price row for.
 const priced=new Set(index.rows.map(r=>r.product));
 const judged=Object.keys(index.verdicts||{}).filter(p=>!priced.has(p)).sort(byName).map(name=>{
  const id=anchor('v',name);
  az.push({name,html:`<li><a href="#${id}">${esc(name)}</a>: <span class="soft">buy-or-skip note only, no price row here</span></li>`});
  return `<article class="t" id="${id}"><h4>${esc(name)}</h4>${advice(index.verdicts[name])}</article>`;
 });

 az.sort((a,b)=>byName(a.name,b.name));
 const letters=new Map();
 for(const e of az){const l=letterOf(e.name);(letters.get(l)||letters.set(l,[]).get(l)).push(e.html);}
 const keys=[...letters.keys()].sort();
 const dates=index.rows.map(r=>r.checked_on).filter(Boolean).sort();
 const span=!dates.length?'date not recorded':dates[0]===dates.at(-1)?day(dates[0]):`${day(dates[0])} to ${day(dates.at(-1))}`;

 return `<!doctype html>
<!-- Written by scripts/tool-index-view.mjs from data/tool-index.json. Do not edit by hand. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Tool index (internal)</title>
<style>
${CSS}
</style>
</head>
<body>
<header id="top">
<h1>Tool index</h1>
<p>${count(index.rows.length,'tool')} with a price row, in ${count(groups.size,'industry group')}. Price rows checked ${span}.</p>
<p class="soft">This page shows the tool index only. The Blueprint's wider price library holds tools that are not listed here.</p>
</header>
<h2>By industry</h2>
<nav class="links" aria-label="Industry groups">${contents.join('')}</nav>
<p class="top"><a href="#az">All tools A to Z</a>${judged.length?` · <a href="#judged">${count(judged.length,'tool')} with a note and no price row</a>`:''}</p>
<main>
${sections.join('\n')}
${judged.length?`<section><h2 id="judged">A note, no price row (${judged.length})</h2>${judged.join('\n')}<p class="top"><a href="#top">Back to the top</a></p></section>`:''}
<section class="az">
<h2 id="az">A to Z (${az.length})</h2>
<nav class="links" aria-label="Jump to a letter">${keys.map(k=>`<a href="#l-${k}">${k}</a>`).join('')}</nav>
${keys.map(k=>`<h3 id="l-${k}">${k}</h3>\n<ul>${letters.get(k).join('\n')}</ul>\n<p class="top"><a href="#az">Back to the letters</a></p>`).join('\n')}
</section>
</main>
</body>
</html>
`;
}

export function view({dir=SHARD_DIR,file=INDEX_FILE,out=VIEW_FILE,check=false,log=console.log}={}){
 let index,html;
 try{index=readIndex(file);html=render(index,readShards(dir));}
 catch(e){log(e.message.startsWith('NAMED STOP')?e.message:`NAMED STOP [VIEW_UNREAD] ${e.message}`);return 1;}
 if(!check){fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,html);}
 else if(!fs.existsSync(out)||fs.readFileSync(out,'utf8')!==html){
  log('NAMED STOP [VIEW_STALE] docs/tool-index.html does not match the tool index: run node scripts/tool-index-view.mjs and commit it');return 1;
 }
 log(`OUTPUT ${index.rows.length} rows ${check?'match the page':'written to the page'}`);
 return 0;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exitCode=view({check:process.argv[2]==='--check'});
