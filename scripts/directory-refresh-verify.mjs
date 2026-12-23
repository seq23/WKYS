#!/usr/bin/env node
// Verifies the monthly directory refresh run (the Claude run on the Mac at night, data/directory-refresh/PROMPT.md).
//   node scripts/directory-refresh-verify.mjs --issue issue.md [--base-ref origin/main] [--today 2027-01-16] [--live]
// It reads the month's issue (what scripts/directory-monthly-check.mjs found) and the branch's change to
// site/directory-data.mjs and server/vendor-prices.mjs, and refuses a run that did not do what the issue asked.
// Rule 0: the run cannot pass while changing nothing.
//   NAMED STOP [REFRESH_CHANGED_NOTHING]   (exit 1) the issue listed findings and the branch changed no link, price or page
//   NAMED STOP [REFRESH_LINK_STILL_THERE]  (exit 1) a dead or moved link the issue listed is still in the directory
//   NAMED STOP [REFRESH_HOME_PAGE_LINK]    (exit 1) a deep link was "fixed" by pointing at the vendor's front page
//   NAMED STOP [REFRESH_PRICE_NOT_REREAD]  (exit 1) a price the issue listed has an unchanged row
//   NAMED STOP [REFRESH_PRICE_UNDATED]     (exit 1) a changed price row has no source link or is not dated today
//   NAMED STOP [REFRESH_PAGE_NOT_READY]    (exit 1) a new one-pager lacks steps, sources, or a plain-words line for a tool
//   NAMED STOP [REFRESH_TOO_MANY_PAGES]    (exit 1) more than MAX_NEW_PAGES new one-pagers in one pull request
//   NAMED STOP [REFRESH_REMOVED_PAGE]      (exit 1) a one-pager was deleted (retire, never delete)
//   NAMED STOP [REFRESH_UNASKED_CHANGES]   (exit 1) the branch changed things although the issue listed nothing
//   NAMED STOP [REFRESH_CHECK_NOT_CLEAN]   (exit 1) --live: the monthly check still finds problems in the branch's data
// A month whose issue lists nothing and whose branch changes nothing is a quiet month: OUTPUT 0, exit 0 (floor 0: nothing to fix).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';

export const MAX_NEW_PAGES=5;
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');

// What the issue lists. The issue is the monthly check's refresh page: its line-by-line block and its tick boxes.
export function parseFindings(text){
 const moved=new Set(),dead=new Set(),prices=new Set(),proposals=[];
 for(const raw of String(text||'').split('\n')){
  const line=raw.trim();let m;
  if((m=line.match(/^MOVED: (https?:\/\/\S+)/)))moved.add(m[1]);
  else if((m=line.match(/^DEAD LINK: (https?:\/\/\S+)/)))dead.add(m[1]);
  else if((m=line.match(/^PRICE (?:NEEDS A HAND READ|DRIFT): (.+?) \(/)))prices.add(m[1]);
  else if((m=line.match(/^- \[ \] "([^"]+)"/)))proposals.push(m[1]);
 }
 return {moved:[...moved],dead:[...dead],prices:[...prices],proposals};
}

const linksOf=entries=>{const s=new Set();for(const e of entries)for(const [,u] of [...(e.tools||[]),...(e.sources||[])])s.add(u);return s;};
const parts=u=>{try{const x=new URL(u);return {host:x.hostname.replace(/^www\./,''),deep:x.pathname.replace(/\/+$/,'')!==''||x.search!==''};}catch{return {host:'',deep:false};}};
// The text of one price row: from its `{product:'X'` to the next row. A row that changed has different text.
export function rowText(src,product){
 const a=src.indexOf(`product:'${product}'`);if(a<0)return null;
 const b=src.indexOf('{product:',a+10);
 return src.slice(a,b<0?src.length:b).trim();
}

// The day a row says it was read: a literal date, or the dated constant (const D23='2026-12-23T...') the row names.
export function rowDate(src,row){
 const m=row.match(/checked_at:(?:'(\d{4}-\d\d-\d\d)[^']*'|(\w+))/);
 if(!m)return null;
 if(m[1])return m[1];
 const c=src.match(new RegExp(`const ${m[2]}='(\\d{4}-\\d\\d-\\d\\d)`));
 return c?c[1]:null;
}

export function verifyRefresh({issueText,before,after,beforePrices,afterPrices,today}){
 const f=parseFindings(issueText);
 const fixable=f.moved.length+f.dead.length+f.prices.length;
 const lines=[],stop=(name,why)=>{lines.push(`NAMED STOP [${name}]: ${why}`);return {code:1,lines};};
 const bySlug=es=>new Map(es.map(e=>[e.slug,e]));
 const b=bySlug(before.entries),a=bySlug(after.entries);
 const added=[...a.keys()].filter(s=>!b.has(s)),removed=[...b.keys()].filter(s=>!a.has(s));
 const beforeLinks=linksOf(before.entries),afterLinks=linksOf(after.entries);
 const addedLinks=[...afterLinks].filter(u=>!beforeLinks.has(u)),removedLinks=[...beforeLinks].filter(u=>!afterLinks.has(u));
 const changedSlugs=[...a.keys()].filter(s=>b.has(s)&&JSON.stringify(a.get(s))!==JSON.stringify(b.get(s)));
 const pricesChanged=beforePrices!==afterPrices;
 const changed=added.length||removed.length||changedSlugs.length||pricesChanged||JSON.stringify(before.glossary)!==JSON.stringify(after.glossary);
 const unfixed=f.moved.concat(f.dead).filter(u=>afterLinks.has(u));

 if(removed.length)return stop('REFRESH_REMOVED_PAGE',`one-pager(s) deleted: ${removed.join(', ')}; a page that is wrong is rewritten or retired, never deleted`);
 if(!fixable&&!f.proposals.length){
  if(changed)return stop('REFRESH_UNASKED_CHANGES',`the issue listed no dead or moved link, no price and no proposed search, but the branch changed the directory`);
  lines.push('OUTPUT 0 directory changes','QUIET_MONTH: the issue listed nothing to fix and nothing to write; the branch changed nothing');
  return {code:0,lines};
 }
 if(fixable&&!pricesChanged&&!changedSlugs.length&&!added.length)
  return stop('REFRESH_CHANGED_NOTHING',`the issue listed ${f.moved.length} moved link(s), ${f.dead.length} dead link(s) and ${f.prices.length} price(s) to read, and the branch changed no link, price or one-pager`);
 if(unfixed.length)return stop('REFRESH_LINK_STILL_THERE',`${unfixed.length} listed link(s) still in the directory: ${unfixed.slice(0,5).join(' ')}`);
 const homes=addedLinks.filter(u=>{const n=parts(u);return !n.deep&&removedLinks.some(r=>{const o=parts(r);return o.host===n.host&&o.deep;});});
 if(homes.length)return stop('REFRESH_HOME_PAGE_LINK',`a deep page was replaced by the vendor's front page: ${homes.join(' ')}; point at the real page`);
 const stale=f.prices.filter(p=>{const x=rowText(beforePrices,p),y=rowText(afterPrices,p);return !y||x===y;});
 if(stale.length)return stop('REFRESH_PRICE_NOT_REREAD',`price row(s) the issue listed are unchanged or missing: ${stale.join(', ')}; read the vendor page and date the row`);
 const rowsNow=[...beforePrices.matchAll(/product:'([^']+)'/g)].map(m=>m[1]);
 const undated=rowsNow.filter(p=>{const x=rowText(beforePrices,p),y=rowText(afterPrices,p);return y&&x!==y&&(!/source_url:'https:\/\/[^']+'/.test(y)||rowDate(afterPrices,y)!==today);});
 if(undated.length)return stop('REFRESH_PRICE_UNDATED',`changed price row(s) with no https source_url or not dated ${today}: ${undated.join(', ')}`);
 if(added.length>MAX_NEW_PAGES)return stop('REFRESH_TOO_MANY_PAGES',`${added.length} new one-pagers in one pull request (cap ${MAX_NEW_PAGES}); the rest wait for next month`);
 const terms=new Set((after.glossary||[]).map(g=>String(g.term||g[0]||'').toLowerCase()));
 const notReady=[];
 for(const s of added){const e=a.get(s);const why=[];
  if(!Array.isArray(e.steps)||e.steps.length<3)why.push('fewer than 3 steps');
  if(!Array.isArray(e.sources)||e.sources.length<2)why.push('fewer than 2 sources');
  for(const [n,u] of [...(e.tools||[]),...(e.sources||[])])if(!/^https:\/\//.test(u))why.push(`${n} link is not https`);
  for(const [n] of (e.tools||[]))if(![...terms].some(t=>t&&(t===n.toLowerCase()||t.includes(n.toLowerCase())||n.toLowerCase().includes(t))))why.push(`${n} has no plain-words glossary line`);
  if(why.length)notReady.push(`${s}: ${why.join('; ')}`);}
 if(notReady.length)return stop('REFRESH_PAGE_NOT_READY',notReady.join(' | '));
 const n=f.moved.length+f.dead.length+f.prices.length+added.length;
 lines.push(`OUTPUT ${n} directory changes (${f.moved.length+f.dead.length} links fixed, ${f.prices.length} prices re-read, ${added.length} one-pagers added)`);
 lines.push(`REFRESH_OK: every listed link is gone or replaced by its real page, every listed price row is re-dated, ${added.length} new one-pager(s) are complete`);
 return {code:0,lines};
}

async function loadAt(file){const mod=await import(pathToFileURL(file).href);return {entries:mod.ENTRIES,glossary:mod.GLOSSARY};}
const arg=(argv,k,d)=>{const i=argv.indexOf(k);return i>=0&&argv[i+1]?argv[i+1]:d;};

export async function main(argv){
 const issueFile=arg(argv,'--issue');
 const say=l=>console.log(l);
 if(!issueFile||!fs.existsSync(issueFile)||!fs.readFileSync(issueFile,'utf8').trim()){
  say(`NAMED STOP [REFRESH_NO_ISSUE]: the month's issue page is missing or empty (${issueFile||'no --issue given'}); the run has nothing to act on`);return 1;}
 const baseRef=arg(argv,'--base-ref','origin/main');
 const today=arg(argv,'--today',new Date().toISOString().slice(0,10));
 const show=p=>execFileSync('git',['show',`${baseRef}:${p}`],{cwd:ROOT,encoding:'utf8',maxBuffer:20000000});
 let beforeData,beforePrices;
 try{beforeData=show('site/directory-data.mjs');beforePrices=show('server/vendor-prices.mjs');}
 catch(e){say(`NAMED STOP [REFRESH_NO_BASE]: cannot read ${baseRef} (${String(e.message).split('\n')[0]}); fetch it and rerun`);return 1;}
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dir-refresh-'));
 const bf=path.join(tmp,'before-directory-data.mjs');fs.writeFileSync(bf,beforeData);
 const r=verifyRefresh({issueText:fs.readFileSync(issueFile,'utf8'),before:await loadAt(bf),after:await loadAt(path.join(ROOT,'site/directory-data.mjs')),
  beforePrices,afterPrices:fs.readFileSync(path.join(ROOT,'server/vendor-prices.mjs'),'utf8'),today});
 fs.rmSync(tmp,{recursive:true,force:true});
 for(const l of r.lines)say(l);
 if(r.code===0&&argv.includes('--live')){
  const {main:check}=await import('./directory-monthly-check.mjs');
  const c=await check([]);
  if(c!==0){say(`NAMED STOP [REFRESH_CHECK_NOT_CLEAN]: the monthly check on the branch's data exited ${c}`);return 1;}
 }
 return r.code;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exitCode=await main(process.argv.slice(2));
