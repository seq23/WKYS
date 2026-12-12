#!/usr/bin/env node
// Quarterly vendor check for server/vendor-prices.mjs (design v7 PD23: the 90-day re-check rides this quarterly job).
// Two kinds of row fail it:
//   - VENDOR_RECHECK_DUE: a row past PRINT_MAX_AGE_DAYS (180) or with no readable date. A Blueprint already prints no
//     price for it, so it needs re-checking: `node scripts/vendor-library.mjs recheck` re-dates the rows it confirms.
//   - VENDOR_PRICES_REFRESH_NEEDED: a row past PRICE_LIST_MAX_AGE_DAYS (95) or within 10 days of it.
// Rule 0: zero rows read is NAMED STOP [VENDOR_PRICES_EMPTY]; the exit code comes from the counts, never from whether
// the report printed, so finding stale rows can never end green.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {VENDOR_PRICES,PRICE_LIST_MAX_AGE_DAYS,PRINT_MAX_AGE_DAYS} from '../server/vendor-prices.mjs';

const DAY_MS=86400000;
const asOfMs=e=>typeof e?.checked_at==='string'&&/^\d{4}-\d{2}-\d{2}/.test(e.checked_at)?Date.parse(e.checked_at):NaN;

export function freshness(rows=VENDOR_PRICES,now=Date.now()){
 const list=Array.isArray(rows)?rows:[];
 const recheck=[],stale=[],aging=[],warnDays=PRICE_LIST_MAX_AGE_DAYS-10;
 for(const e of list){
  const t=asOfMs(e),name=String(e?.product||'(unnamed row)');
  if(!Number.isFinite(t)||t>now){recheck.push(`${name} (no readable past date)`);continue;}
  const age=Math.floor((now-t)/DAY_MS);
  if(age>PRINT_MAX_AGE_DAYS)recheck.push(`${name} (${age}d old)`);
  else if(age>PRICE_LIST_MAX_AGE_DAYS)stale.push(`${name} (${age}d old)`);
  else if(age>=warnDays)aging.push(`${name} (${age}d old)`);
 }
 const lines=[`OUTPUT ${list.length} vendor rows read`];
 let code=0;
 if(!list.length){lines.push('NAMED STOP [VENDOR_PRICES_EMPTY]: the vendor library has no rows, so nothing was checked');code=2;}
 if(recheck.length){
  lines.push(`NAMED STOP [VENDOR_RECHECK_DUE]: ${recheck.length} row(s) past ${PRINT_MAX_AGE_DAYS}d print no price until re-dated (run node scripts/vendor-library.mjs recheck): ${recheck.join(', ')}`);
  code=code||1;
 }
 if(stale.length||aging.length){
  lines.push(`VENDOR_PRICES_REFRESH_NEEDED: ${stale.length} stale, ${aging.length} within 10d of quarterly expiry (${PRICE_LIST_MAX_AGE_DAYS}d): ${[...stale,...aging].join(', ')}`);
  code=code||1;
 }
 if(!code)lines.push(`VENDOR_PRICES_FRESH: ${list.length} tools checked, all under ${warnDays}d old (quarterly cap ${PRICE_LIST_MAX_AGE_DAYS}d, print cap ${PRINT_MAX_AGE_DAYS}d).`);
 return {code,recheck,stale,aging,lines};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const r=freshness();
 for(const l of r.lines)(r.code?console.error:console.log)(l);
 if(process.env.GITHUB_STEP_SUMMARY){
  try{fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,`## Vendor prices check\n\n${r.lines.map(l=>`- ${l}`).join('\n')}\n`);}
  catch(err){console.error(`step summary not written: ${err.message}`);}
 }
 process.exit(r.code);
}
