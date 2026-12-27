// The tool index: every tool in it is worth buying for someone, carries a price quoted from the vendor's own page,
// and hands the writer its buy-or-build verdict as our own field, never as a price or a claim the vendor makes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {addRows,readIndex,writeIndex} from './tool-index.mjs';
import {VENDOR_LIBRARY,VENDOR_PRICES,priceSourced,priceListEntry,priceListEvidence,verdictOf,dataHandlingOf,HANDLING} from '../server/vendor-prices.mjs';
import {projectEvidence} from '../server/assessment-research.mjs';
import {writeBlueprint} from '../server/blueprint-writer.mjs';
import {structureFixtureV3,writerReply,multiAnswersFixture} from './assessment-structure-fixture.mjs';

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
const empty=()=>({rows:[],verdicts:{},left_out:[],data_handling:{}});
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
got=await run(row('Solo is 29 a month>>USD 29 per month'),'Plans Solo $39 /mo');
assert.equal(got.index.rows.length,0,'quoted words the page does not say were written');
assert.match(got.refused[0],/page does not say/);
got=await run(row('$1,000 /yr billed annually>>Acme: USD 1,000 per year, billed annually'),'$1,000 /yr billed annually');
assert.equal(got.index.rows.length,0,'a price line the writer would never be given was written');
assert.match(got.refused[0],/the writer would not be given/);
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
// The whole writer: each call that writes a workflow (and so its Technology alternatives) is told how to use the
// verdict, in the same request that carries the rows' buy_when and instead_when.
const written=[],doc=structureFixtureV3(multiAnswersFixture,{n:3});
await writeBlueprint(async messages=>{written.push(messages);return writerReply(doc,messages);},' RULES',JSON.stringify({answers:multiAnswersFixture,public_vendor_evidence:[{id:'E1',...fact}]}));
const parts=written.filter(m=>/WORKFLOW PART/.test(m[0].content));
assert.ok(parts.length,'the writer made no workflow call');
for(const m of parts){
 assert.match(m[0].content,/buy_or_build[^]*Technology alternatives[^]*buy_when[^]*instead_when[^]*never make one up/,'a workflow call is not told to use the buying advice, or not told never to invent it');
 const [row]=JSON.parse(m.find(x=>x.role==='user').content).public_vendor_evidence;
 assert.deepEqual([row.buy_or_build.buy_when,row.buy_or_build.instead_when],[first.buy_when,first.instead_when],'the workflow call does not get the row\'s buying advice');
}
// A fee charged per listing is a price too: it must reach the writer as a price line, from the index's own evidence.
const etsy=VENDOR_PRICES.find(e=>e.product==='Etsy');
const listed=priceListEvidence(etsy);
assert.match(listed,/from our tool index/);
assert.ok(projectEvidence([{...evidence(etsy),evidence:listed}])[0].price_lines.some(l=>/per listing/.test(l)),'the listing fee never reaches the writer');
// Data handling: where a tool keeps data, training use, export and single sign-on. Each part is the vendor's own words
// plus what they mean, or nothing; a tool we could not read is listed by its absence, never filled in.
assert.ok(Object.keys(index.data_handling).length>0,'no tool has a data handling entry');
for(const [product,d] of Object.entries(index.data_handling)){
 assert.match(d.checked_on,/^\d{4}-\d{2}-\d{2}$/,`${product}: data handling has no dated check`);
 assert.ok(d.read.length&&d.read.every(u=>/^https:\/\//.test(u)),`${product}: data handling names no https page read`);
 for(const k of HANDLING){
  const c=d[k];
  if(c===null)continue;
  assert.ok(c?.says&&c.page_words,`${product}: ${k} has no page words`);
  assert.ok(d.read.includes(c.source_url),`${product}: ${k} cites a page that was not read`);
  assert.ok((c.says.match(/\d+/g)||[]).every(n=>c.page_words.includes(n)),`${product}: ${k} has a number its page words do not show`);
 }
}
const bare=[...new Set(index.rows.map(r=>r.product))].filter(p=>!index.data_handling[p]);
if(bare.length)console.warn(`tool-index: ${bare.length} index tools have no data handling read: ${bare.join(', ')}`);

const privacy='We store customer data in the United States. We do not use customer content to train models. You can export your data as CSV.';
const dline=(parts,url='https://acme.example/privacy')=>`D|Acme|${url}|${parts}`;
const good='store customer data in the United States>>Data is stored in the US|do not use customer content to train models>>Not used for training|export your data as CSV>>CSV export|-';
got=await run(dline(good),privacy);
assert.deepEqual(got.refused,[]);
const held=got.index.data_handling.Acme;
assert.equal(held.checked_on,'2026-12-26');
assert.deepEqual(held.read,['https://acme.example/privacy']);
assert.deepEqual(held.training,{says:'Not used for training',page_words:'do not use customer content to train models',source_url:'https://acme.example/privacy'});
assert.equal(held.sso,null,'a part the page did not state was filled');
// A second page fills only what the first left open.
const two=await addRows([dline('-|-|-|single sign-on on the Team plan>>SSO on the Team plan','https://acme.example/sso')],{index:got.index,today:'2026-12-26',load:page('We offer single sign-on on the Team plan.')});
assert.equal(two.index.data_handling.Acme.training.says,'Not used for training','a second page wiped an earlier part');
assert.equal(two.index.data_handling.Acme.sso.source_url,'https://acme.example/sso');
assert.deepEqual(two.index.data_handling.Acme.read,['https://acme.example/privacy','https://acme.example/sso']);
for(const [parts,why] of [
 ['never sold>>Never sold|-|-|-',/page does not say/],
 ['store customer data in the United States|-|-|-',/needs page words>>statement/],
 ['store customer data in the United States>>Kept 30 days in the US|-|-|-',/number its page words do not show/],
 ['-|-|-',/needs a url and 4 parts/],
]){
 got=await run(dline(parts),privacy);
 assert.deepEqual(got.index.data_handling,{},`written anyway: ${parts}`);
 assert.match(got.refused[0]||'',why);
}
got=await run(dline(good,'http://acme.example/privacy'),privacy);
assert.deepEqual(got.index.data_handling,{},'a page that is not https was cited');
got=await addRows([dline(good)],{index:empty(),load:async()=>({status:403,text:''})});
assert.deepEqual(got.index.data_handling,{},'a page that did not load still made a claim');
assert.match(got.refused[0],/did not load \(403\)/);

// The file keeps it, and the writer gets it in its own field, never as a price or a capability.
const tmp=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'tool-index-')),'index.json');
writeIndex(two.index,tmp);
assert.deepEqual(readIndex(tmp).data_handling,two.index.data_handling,'data handling is lost when the file is written');
assert.equal(dataHandlingOf('No Such Tool'),null);
const shaped=dataHandlingOf('Acme',two.index);
assert.equal(shaped.export.vendor_says,'CSV export');
const gap=dataHandlingOf('Acme',{data_handling:{Acme:{...held,residency:null}}});
assert.equal(gap.residency,'not stated on the vendor page we read');
const known=Object.keys(index.data_handling).find(p=>priceListEntry(p));
assert.ok(known,'no listed tool carries data handling to the writer');
const [told]=projectEvidence([evidence({product:known,source_url:index.data_handling[known].read[0],checked_on:index.data_handling[known].checked_on})]);
assert.deepEqual(told.data_handling,dataHandlingOf(known),'the writer is not told how the tool handles data');
const vendorClaims=JSON.stringify([told.price_lines,told.capability_lines,told.excerpt]);
for(const k of HANDLING)if(index.data_handling[known][k])assert.ok(!vendorClaims.includes(index.data_handling[known][k].says),`our ${k} note reads as the vendor's own words`);
console.log(`tool-index-test: ${index.rows.length} index rows, ${total} tools in the library`);
