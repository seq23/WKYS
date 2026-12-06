// Paid TEST harness: the research a run used is real. A dated price-list row (server/vendor-prices.mjs) is evidence
// without a scrape, so only scraped rows need a call each (6 Dec 2026: a run whose tools were all on the list made
// 0 calls and was failed after its Blueprint was saved). At most 3 calls; at least one evidence row.
export function researchEvidenceOk(calls,evidence){
 if(!Number.isInteger(calls)||calls<0||calls>3||!Array.isArray(evidence)||evidence.length<1)return false;
 return evidence.filter(r=>r?.provenance?.source_type!=='dated_price_list').length<=calls;
}
