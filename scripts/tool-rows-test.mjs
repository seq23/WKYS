// Tool rows in a Blueprint (her rulings, Dec 2026: every tool a plan needs gets a priced row, several priced tools are
// fine): the AI plan tier follows the buyer's size, a tool the buyer names gets its row, the price index's "left_out"
// verdicts keep those tools out, and the database takes as many rows as the research sends.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {discoveryPlan,durableAssessmentResearch,withPriceList,priceListRow,limits,LEFT_OUT_RULES,LEFT_OUT_NOT_PRICED} from '../server/assessment-research.mjs';
import {VENDOR_PRICES,LEFT_OUT,priceListEntry,fresh} from '../server/vendor-prices.mjs';
import {hash,catalog} from '../server/commercial.mjs';
import {releaseProfiles,profileAnswers} from './activation/p0-quality-profiles.mjs';
import {normalizeIntakeV2,legacyProjection} from '../assets/intake-v2.js';

const TEAM=['ChatGPT Business','Claude Team'];
const has=(pool,name)=>pool.includes(name);

// 1. One profile per buyer type: a solo or individual buyer is offered the personal plan, never a team seat.
assert.equal(releaseProfiles.length,11,'one profile per buyer type');
for(const p of releaseProfiles){
 const {pool}=discoveryPlan(profileAnswers(p));
 if(p.buyer==='solo'||p.buyer==='individual'){
  for(const t of TEAM)assert.ok(!has(pool,t),`${p.buyer}: offered the team plan ${t}`);
  assert.ok(has(pool,'ChatGPT Plus'),`${p.buyer}: no personal AI plan`);
 }else for(const t of TEAM)assert.ok(has(pool,t),`${p.buyer}: team plan ${t} missing`);
}
// A solo buyer who says they already pay for a team plan keeps it.
assert.ok(discoveryPlan({buyer_family:'solo',tools:'ChatGPT Team, Gmail',workflows:'Drafting client emails'}).pool.includes('ChatGPT Business'),'a named team plan was swapped');

// 2. No three-row limit: up to limits.vendors priced rows, kept in the pool's order.
assert.equal(limits.vendors,15);
const now=Math.max(...VENDOR_PRICES.map(e=>Date.parse(e.checked_at)))+86400000;
const priced=VENDOR_PRICES.filter(e=>priceListEntry(e.product)&&fresh(e,now));
assert.ok(priced.length>limits.vendors,'not enough priced tools to prove the upper bound');
const many=priced.slice(0,limits.vendors+5).map(e=>e.product);
const capped=await withPriceList([],many,now);
assert.deepEqual(capped.map(r=>r.product),many.slice(0,limits.vendors),'rows must be the first fifteen of the pool');
// The writer reads every row, so the largest fifteen must still fit the 100,000 bytes a research snapshot holds.
const sizes=(await Promise.all(priced.map(priceListRow))).map(r=>Buffer.byteLength(JSON.stringify(r))).sort((a,b)=>b-a);
const worst=sizes.slice(0,limits.vendors).reduce((a,b)=>a+b,0);
assert.ok(worst<=100000,`fifteen largest rows are ${worst} bytes, over the snapshot limit`);

// 3. The fitness coach: the payment tool and the coaching app she named each get a priced row.
const coach={buyer_family:'solo',tools:'Stripe for payments, Trainerize, Google Calendar, ChatGPT, Zorbly Scheduler',workflows:'Drafting client check-in messages and weekly programs'};
const rows=(await withPriceList([],discoveryPlan(coach).pool,now)).map(r=>r.product);
for(const tool of ['ChatGPT Plus','Stripe','Trainerize'])assert.ok(rows.includes(tool),`coach: no row for ${tool} in ${rows.join(', ')}`);
assert.ok(!rows.some(r=>/zorbly/i.test(r)),'a tool with no price-list entry got a row');
for(const t of TEAM)assert.ok(!rows.includes(t),`coach: team plan ${t}`);
// The same coach through the real intake: the form's own "AI: … . Suite: … . Daily software: …" line.
const saved=JSON.parse(fs.readFileSync(new URL('./fixtures/intake-v2/buyer-solo-coach-v2.json',import.meta.url))).v2;
const realRows=async v2=>(await withPriceList([],discoveryPlan(legacyProjection(normalizeIntakeV2(v2))).pool,now)).map(r=>r.product);
const real=await realRows(saved);
for(const tool of ['ChatGPT Plus','Google Workspace','Stripe','Trainerize'])assert.ok(real.includes(tool),`coach intake: no row for ${tool} in ${real.join(', ')}`);
// The first name after every label is read, and a dot inside a name is not a full stop.
const firsts=await realRows({...saved,c8:['claude_pro'],c10:[{tool:'Read.ai'},{tool:'Calendly'}],c19:'QuickBooks Online'});
for(const tool of ['Claude Pro','Read.ai','Calendly','QuickBooks Online'])assert.ok(firsts.includes(tool),`coach intake: no row for ${tool} in ${firsts.join(', ')}`);

// 4. "left_out" verdicts: every one is either a rule or a kind of product the price list holds nothing for.
const verdicts=LEFT_OUT.map(v=>v.product);
for(const v of verdicts)assert.ok(LEFT_OUT_RULES[v]||LEFT_OUT_NOT_PRICED.includes(v),`left_out verdict with no handling: ${v}`);
for(const v of [...Object.keys(LEFT_OUT_RULES),...LEFT_OUT_NOT_PRICED])assert.ok(verdicts.includes(v),`rule for a verdict the index no longer holds: ${v}`);
const solo={buyer_family:'solo',tools:'Zoom, Gmail',workflows:'Drafting client emails'};
const named=['Claude Pro','Jasper','Otter.ai','Calendly'];
const out=discoveryPlan(solo,named).pool;
assert.deepEqual(out.filter(n=>/^(?:ChatGPT|Claude) /.test(n)),['ChatGPT Plus'],'a solo buyer gets one AI writing subscription');
for(const tool of ['Jasper','Otter.ai'])assert.ok(!has(out,tool),`${tool} escaped its left_out verdict when a model named it`);
assert.ok(has(out,'Calendly'),'a model-named tool no verdict covers must stay');
assert.ok(has(discoveryPlan({...solo,tools:'Zoom, Gmail, Otter.ai'},named).pool,'Otter.ai'),'a tool the buyer already uses must stay');
const team=discoveryPlan({...solo,buyer_family:'owner'},named).pool;
assert.ok(has(team,'Jasper')&&!has(team,'Otter.ai'),'the writing-subscription verdict is for solo buyers, the note-taker one for any Zoom user');

// 5. The database takes as many rows as the research sends, and the acceptance run applies and smokes the change.
const sql=fs.readFileSync(new URL('../supabase/blueprint-tool-rows.sql',import.meta.url),'utf8');
assert.equal(Number(sql.match(/new_text constant text:='jsonb_array_length\(p_records\)>(\d+) '/)?.[1]),limits.vendors,'function cap differs from limits.vendors');
assert.equal(Number(sql.match(/'jsonb_array_length\(source_records\) <= (\d+)\)'\)\);/)?.[1]),limits.vendors,'table cap differs from limits.vendors');
const inventory=fs.readFileSync(new URL('./activation/acceptance-inventory.mjs',import.meta.url),'utf8');
for(const file of ['blueprint-tool-rows.sql','blueprint-tool-rows-smoke.sql'])assert.ok(inventory.includes(`"${file}"`),`${file} is not in the database acceptance run`);

// 6. The wider row cap buys no new paid call: with every row open, the research run still scrapes at most the same
// three pages (liveScrapeCalls). Each scrape is a metered, paid request.
{const scraped=[],realFetch=globalThis.fetch;
 globalThis.fetch=async(url,opts)=>{const target=JSON.parse(opts.body).url;scraped.push(target);return Response.json({success:true,data:{markdown:'Official pricing evidence '.repeat(12),metadata:{sourceURL:target}}});};
 const call=async(path,method,body)=>{
  if(path.includes('spry_commercial_settings'))return [{research_enabled:true}];
  if(path.endsWith('spry_reserve_assessment_provider'))return '66666666-6666-4666-8666-666666666666';
  if(path.endsWith('spry_record_assessment_usage'))return true;
  if(path.endsWith('spry_save_assessment_research'))return '33333333-3333-4333-8333-333333333333';
  return method==='POST'?[body]:[];};
 const answers=profileAnswers(releaseProfiles.find(p=>p.buyer==='solo'));
 assert.ok(discoveryPlan(answers).candidates.length>limits.live,'the case needs more rows than paid calls');
 await durableAssessmentResearch({SPRY_COMMERCIAL_ENABLED:'true',SPRY_FIRECRAWL_KEY:'k'},call,{answers},{id:'44444444-4444-4444-8444-444444444444',lease_id:'55555555-5555-4555-8555-555555555555',reserved_microusd:0},now);
 // Only the pages among the first limits.live candidates are bought, and only those the catalog has a page for.
 const front=discoveryPlan(answers).candidates.slice(0,limits.live).filter(p=>Object.hasOwn(catalog,p));
 assert.ok(front.length>=1&&front.length<=limits.liveScrapeCalls,'the case needs a page to buy and cache');
 assert.deepEqual(scraped,front.map(p=>catalog[p]),'paid scrapes differ from the pages at the front of the list');
 // Once those are cached, no paid call goes to a page further down the list.
 scraped.length=0;
 const evidence='Public vendor pricing description. '.repeat(5)+'\nPlan USD 20 per month';
 const cached=await Promise.all(front.map(async product=>({product,source_url:catalog[product],checked_at:new Date(now-1000).toISOString(),evidence,evidence_hash:await hash(evidence)})));
 await durableAssessmentResearch({SPRY_COMMERCIAL_ENABLED:'true',SPRY_FIRECRAWL_KEY:'k'},async(path,method,body)=>path.includes('spry_technology_evidence')&&method!=='POST'?cached:call(path,method,body),{answers},{id:'44444444-4444-4444-8444-444444444444',lease_id:'55555555-5555-4555-8555-555555555555',reserved_microusd:0},now);
 globalThis.fetch=realFetch;
 assert.equal(scraped.length,0,`paid for ${scraped.join(', ')} although the front of the list was cached`);}

console.log(`tool-rows: 11 buyer types, ${capped.length} row cap (worst ${worst} bytes), named tools, ${verdicts.length} left_out verdicts, SQL cap, scrape ceiling. ok`);
