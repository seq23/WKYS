#!/usr/bin/env node
// Quarterly freshness check for server/vendor-prices.mjs. Exits non-zero if any entry is within 10 days of expiring
// (or already past PRICE_LIST_MAX_AGE_DAYS = 95 days), so the quarterly GitHub Action alerts before any entry goes stale.
import {VENDOR_PRICES,PRICE_LIST_MAX_AGE_DAYS} from '../server/vendor-prices.mjs';

const now=Date.now(),warnDays=PRICE_LIST_MAX_AGE_DAYS-10,dayMs=86400000;
const stale=[],aging=[];
for(const e of VENDOR_PRICES){
 const age=Math.floor((now-Date.parse(e.checked_at))/dayMs);
 if(age>PRICE_LIST_MAX_AGE_DAYS)stale.push(`${e.product} (${age}d old)`);
 else if(age>=warnDays)aging.push(`${e.product} (${age}d old)`);
}
if(stale.length||aging.length){
 console.error(`VENDOR_PRICES_REFRESH_NEEDED: ${stale.length} stale, ${aging.length} within 10d of quarterly expiry (${PRICE_LIST_MAX_AGE_DAYS}d): ${[...stale,...aging].join(', ')}`);
 process.exit(1);
}
console.log(`VENDOR_PRICES_FRESH: ${VENDOR_PRICES.length} tools checked, all under ${warnDays}d old (quarterly cap ${PRICE_LIST_MAX_AGE_DAYS}d).`);
