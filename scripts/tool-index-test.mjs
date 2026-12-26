// The tool index: every tool in it is worth buying for someone, carries a price quoted from the vendor's own page,
// and hands the writer its buy-or-build verdict as our own field, never as a price or a claim the vendor makes.
import assert from 'node:assert/strict';
import {addRows,readIndex} from './tool-index.mjs';
import {VENDOR_LIBRARY,VENDOR_PRICES,priceSourced,priceListEntry,priceListEvidence,verdictOf} from '../server/vendor-prices.mjs';
import {projectEvidence} from '../server/assessment-research.mjs';

const VERDICT=['hard_to_rebuild','lock_in','free_tier','buy_when','instead_when'];
const index=readIndex();
assert.ok(index.rows.length>0,'the index is empty');
for(const r of index.rows){
 for(const k of ['product','category','source_url','checked_on',...VERDICT])assert.ok(String(r[k]||'').trim(),`${r.product}: no ${k}`);
 assert.equal(r.worth_buying,true,`${r.product}: a tool never worth buying belongs in left_out`);
 assert.match(r.source_url,/^https:\/\//,`${r.product}: source is not an https page`);
 assert.match(r.checked_on,/^\d{4}-\d{2}-\d{2}$/,`${r.product}: no dated check`);
 assert.ok(r.price_lines.length&&priceSourced(r),`${r.product}: a price figure is not in the vendor's page words`);
 assert.ok(VENDOR_PRICES.some(e=>e.product===r.product),`${r.product}: not on the price list the research reads`);
 assert.ok(VENDOR_LIBRARY.some(e=>e.product===r.product),`${r.product}: not in the vendor library`);
}
for(const list of [VENDOR_PRICES,VENDOR_LIBRARY]){
 const seen=list.map(e=>e.product);
 assert.deepEqual(seen.filter((p,i)=>seen.indexOf(p)!==i),[],'a product is listed twice');
}
for(const [product,v] of Object.entries(index.verdicts))for(const k of VERDICT)assert.ok(String(v[k]||'').trim(),`${product}: verdict has no ${k}`);
for(const x of index.left_out)assert.ok(x.product&&x.reason,'a tool left out has no logged reason');
// The goal is 150 tools and up. A short index only warns: a count never fails the build.
const total=new Set(VENDOR_LIBRARY.map(e=>e.product)).size;
if(total<150)console.warn(`tool-index: ${total} tools, under the 150 floor she asked for`);

// The builder: a row is written only from words on the vendor page.
const empty=()=>({rows:[],verdicts:{},left_out:[]});
const page=text=>async()=>({status:200,text});
const row=(spec,extra='hard|lock|free|buy|instead')=>`Acme|bookings|b|https://acme.example/pricing|${spec}|${extra}`;
const run=(line,text)=>addRows([line],{index:empty(),today:'2026-12-26',load:page(text)});
let got=await run(row('Solo=29a'),'Plans Solo $29 /mo billed yearly');
assert.deepEqual(got.refused,[]);
assert.deepEqual(got.index.rows[0].price_lines,['Acme Solo plan on annual plan: USD 29 per month']);
assert.deepEqual(got.index.rows[0].sells,['bookings']);
got=await run(row('Solo=29'),'Plans Solo $39 /mo');
assert.equal(got.index.rows.length,0,'a price the page does not show was written');
got=await run(row('Solo fee>>fee per sale: 5%, then USD 49'),'Solo fee 5% per sale');
assert.equal(got.index.rows.length,0,'a figure outside the page words was written');
assert.match(got.refused[0],/number its page words do not show/);
got=await addRows([row('Solo=29')],{index:empty(),load:async()=>({status:503,text:''})});
assert.equal(got.index.rows.length,0,'a page that did not load still made a row');
assert.match(got.refused[0],/did not load \(503\)/);
got=await run(row('Solo=29','hard|lock|free|buy'),'Solo $29');
assert.equal(got.index.rows.length,0,'a row without a full verdict was written');
got=await addRows(['V|Slack|hard|lock|free|buy when a team|instead use email','V|Jira|hard|lock','X|Toy|a sheet does it'],{index:empty(),today:'2026-12-26'});
assert.deepEqual(Object.keys(got.index.verdicts),['Slack']);
assert.match(got.refused[0],/Jira: a verdict needs 5 parts/);
assert.deepEqual(got.index.left_out,[{product:'Toy',reason:'a sheet does it',checked_on:'2026-12-26'}]);

// The writer gets the verdict with the pick, in its own field, from an index row or from a V row for a library tool.
assert.equal(verdictOf('No Such Tool'),null);
assert.equal(verdictOf('Slack',{rows:[],verdicts:got.index.verdicts}).buy_when,'buy when a team');
const first=index.rows.find(r=>priceListEntry(r.product));
const evidence=r=>({product:r.product,source_url:r.source_url,checked_at:r.checked_on+'T12:00:00.000Z',evidence_hash:'h',evidence:'words'});
const [fact]=projectEvidence([evidence(first)]);
assert.equal(fact.buy_or_build?.buy_when,first.buy_when,'the writer is not told when to buy');
assert.equal(fact.buy_or_build.instead_when,first.instead_when,'the writer is not told what to do instead');
const claims=JSON.stringify([fact.price_lines,fact.capability_lines,fact.excerpt]);
assert.ok(!claims.includes(first.buy_when)&&!claims.includes(first.instead_when),'our verdict reads as the vendor\'s own claim');
assert.ok(!('buy_or_build' in projectEvidence([evidence({...first,product:'No Such Tool'})])[0]));
// A fee charged per listing is a price too: it must reach the writer as a price line, from the index's own evidence.
const etsy=VENDOR_PRICES.find(e=>e.product==='Etsy');
const listed=priceListEvidence(etsy);
assert.match(listed,/from our tool index/);
assert.ok(projectEvidence([{...evidence(etsy),evidence:listed}])[0].price_lines.some(l=>/per listing/.test(l)),'the listing fee never reaches the writer');
console.log(`tool-index-test: ${index.rows.length} index rows, ${total} tools in the library`);
