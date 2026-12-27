// A suggested outside tool prints only what a source says; without a source it is dropped.
import assert from 'node:assert/strict';
import {verifySuggestions,outsideBlock,splitOutside,MAX_SUGGESTIONS} from '../server/outside-suggestion.mjs';
import {VENDOR_PRICES,priceSourced,fresh} from '../server/vendor-prices.mjs';

const listed=VENDOR_PRICES.filter(priceSourced);
assert.ok(listed.length>MAX_SUGGESTIONS,'the dated price list has sourced rows to test with');
const row=listed[0],now=Date.parse(row.checked_at)+86400000;
assert.ok(fresh(row,now));
const off={},on={SPRY_DYNAMIC_VENDOR_RETRIEVAL_ENABLED:'true'};
const noFetch={fetch:async()=>{throw new Error('the network was not to be used');}};

// From the dated list: the page, the date and the price come from the row, never from the model.
const a=await verifySuggestions([{product:row.product,url:'https://evil.example/pricing',price:'USD 1 per month'}],off,noFetch,now);
assert.equal(a.kept.length,1);
assert.equal(a.kept[0].url,row.source_url);
assert.equal(a.kept[0].checked,new Date(row.checked_at).toISOString().slice(0,10));
assert.ok(a.kept[0].price_lines.length);
assert.ok(!JSON.stringify(a.kept).includes('USD 1 per month'));

// No source, no suggestion.
const b=await verifySuggestions([{product:'Zzyzx Ledger'}],off,noFetch,now);
assert.deepEqual(b,{kept:[],dropped:[{product:'Zzyzx Ledger',reason:'NO_SOURCE'}]});
const stale=await verifySuggestions([{product:row.product}],off,noFetch,Date.parse(row.checked_at)+200*86400000);
assert.deepEqual(stale.kept,[]);
assert.equal(stale.dropped[0].reason,'STALE_PRICE_LIST');

// A vendor's own page, only where retrieval is switched on.
const page=(price,title='Zzyzx | Pricing')=>`<html><head><title>${title}</title></head><body><p>${price}</p><p>Zzyzx supports recurring invoices for small teams</p></body></html>`;
const serve=(body,status=200)=>({fetch:async()=>({status,text:async()=>body})});
const ask=[{product:'Zzyzx',url:'https://zzyzx.com/pricing'}];
const good=await verifySuggestions(ask,on,serve(page('Starter USD 19 per month')),now);
assert.equal(good.kept.length,1,JSON.stringify(good.dropped));
assert.deepEqual(good.kept[0].price_lines,['Starter USD 19 per month']);
assert.equal(good.kept[0].url,'https://zzyzx.com/pricing');
const reason=async(env,deps,raw=ask)=>{const r=await verifySuggestions(raw,env,deps,now);assert.deepEqual(r.kept,[]);return r.dropped[0].reason;};
assert.equal(await reason(off,noFetch),'RETRIEVAL_OFF');
assert.equal(await reason(on,serve(page('Starter USD 19 per month'),301)),'PAGE_UNREADABLE');
assert.equal(await reason(on,noFetch),'PAGE_UNREADABLE');
assert.equal(await reason(on,serve(page('Ask us for a quote'))),'NO_PRICE_ON_PAGE');
assert.equal(await reason(on,serve(page('Starter USD 19 per month','Another Shop | Pricing'))),'NOT_AN_OFFICIAL_PAGE');
assert.equal(await reason(on,serve(page('Starter USD 19 per month')),[{product:'Zzyzx',url:'http://zzyzx.com/pricing'}]),'NOT_AN_OFFICIAL_PAGE');

// The limit, and what is over it is recorded.
const many=await verifySuggestions(listed.slice(0,MAX_SUGGESTIONS+1).map(x=>({product:x.product})),off,noFetch,now);
assert.ok(many.kept.length<=MAX_SUGGESTIONS);
assert.equal(many.kept.length+many.dropped.length,MAX_SUGGESTIONS+1);

// The printed block is labelled, leaves the report body alone, and cannot be edited.
const body='Report body.\n\nResearch evidence (dated)\nLast entry\n';
const report=body+outsideBlock(good.kept);
assert.ok(report.includes('Zzyzx (suggestion)')&&report.includes('Source: https://zzyzx.com/pricing'));
assert.deepEqual(splitOutside(report),{body,list:good.kept});
assert.deepEqual(splitOutside(body),{body,list:[]});
assert.equal(outsideBlock([]),'');
assert.throws(()=>splitOutside(report+'We guarantee this saves money.\n'),/OUTSIDE_SUGGESTIONS_CHANGED/);
assert.throws(()=>splitOutside(report.replace('Source: https://zzyzx.com/pricing\n','')),/OUTSIDE_SUGGESTIONS_CHANGED/);
console.log('outside-suggestion-test: ok');
