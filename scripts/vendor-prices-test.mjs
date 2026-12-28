// Dated vendor price list (writer quality v2, item 3, 6 Dec 2026): a real price with its page and date, or "Quote needed".
import assert from 'node:assert/strict';
import {VENDOR_PRICES,PRICE_LIST_MAX_AGE_DAYS,priceListEvidence,quoteOnlyFindings} from '../server/vendor-prices.mjs';
import {limits,durableAssessmentResearch,withPriceList,priceListRow,explicitPriceLines,priceBasis,evidenceIdentity,validateEvidenceIndex,publicProvenance,explicitCapabilityLines,researchAppendix,publicationResearch,discoveryPlan,projectEvidence} from '../server/assessment-research.mjs';

// now: the day after the newest row was read (the imported library rows are newer than the hand rows).
const day=86400000,listed=Date.parse(VENDOR_PRICES.find(e=>e.product==='Claude Team').checked_at),now=Math.max(...VENDOR_PRICES.map(e=>Date.parse(e.checked_at)))+day;
// V1 every entry's price lines are admitted by the same extractor research uses, each a recurring price, and the page
// words are kept beside them so a reader can check the transcription.
for(const e of VENDOR_PRICES){
 const admitted=explicitPriceLines(priceListEvidence(e));
 assert.deepEqual(admitted,e.price_lines.filter((l,i)=>(i<3||/USD\s?\d/.test(l))&&!/not the list price/.test(l)).slice(0,limits.priceLines),e.product+': every listed price line is admitted');
 for(const l of admitted)assert.equal(priceBasis(l),'recurring',l);
 assert.ok(e.page_words.every(w=>priceListEvidence(e).includes(w)),e.product+': page words printed');
 assert.ok(/^https:\/\//.test(e.source_url)&&Number.isFinite(Date.parse(e.checked_at)),e.product+': page and date');
}
assert.equal(PRICE_LIST_MAX_AGE_DAYS,95);
// A tool-index price is dated by the day it was read, so it may be printed from the first minute of that day. Stamped at
// noon, 213 tools read on 27 Dec 2026 printed no price for twelve hours and failed the vendor check on main.
const indexRows=VENDOR_PRICES.filter(e=>e.checked_by==='WKYS tool index');
assert.ok(indexRows.length>100,'the tool index is in the price list');
for(const e of indexRows)assert.equal(e.checked_at,e.checked_on+'T00:00:00.000Z',e.product+': printable from the start of the day it was read');
// V2 no rows: every listed vendor in the pool fills the evidence (no three-row cap), each with a unique origin and a valid index.
const pool=['ChatGPT Business','Claude Team','Google Workspace','Zapier'];
const rows=await withPriceList([],pool,now);
assert.deepEqual(rows.map(r=>r.product),pool);
const index=rows.map((r,i)=>({id:'E'+(i+1),product:r.product,source_url:r.source_url,checked_at:r.checked_at,evidence_hash:r.evidence_hash,price_lines:explicitPriceLines(r.evidence),capability_lines:explicitCapabilityLines(r.evidence),provenance:publicProvenance(r.provenance)}));
validateEvidenceIndex(index);
assert.ok(index.every(e=>e.price_lines.length>0&&e.capability_lines.length===0),'prices, and no page furniture read as a capability');
// V3 stale: past PRICE_LIST_MAX_AGE_DAYS (quarterly, 95 days) the entry is ignored; under it is still used.
assert.deepEqual(await withPriceList([],pool.filter(p=>p!=='ChatGPT Business'),listed+(PRICE_LIST_MAX_AGE_DAYS+1)*day),[],'a stale list adds nothing');
assert.equal((await withPriceList([],['Claude Team'],listed+(PRICE_LIST_MAX_AGE_DAYS-1)*day)).length,1,'within quarterly window is still used');
// V4 a scraped page with no admitted price is replaced by its entry; one with an admitted price is kept as scraped.
const scraped={product:'Google Workspace',source_url:'https://workspace.google.com/pricing.html',evidence:'Business Standard: contact sales for pricing\n'+'x'.repeat(120),evidence_hash:'0'.repeat(64),checked_at:new Date(now).toISOString()};
assert.equal((await withPriceList([scraped],[],now))[0].provenance?.source_type,'dated_price_list','no admitted price: the dated entry');
assert.equal((await withPriceList([{...scraped,evidence:'Business Standard $14 per user per month\\n'+'x'.repeat(120)}],[],now))[0].provenance?.source_type,undefined,'a $ price on the live page counts and is kept as scraped');
const priced={...scraped,evidence:'Business Standard: USD 14 per user per month\n'+'x'.repeat(120)};
assert.equal(await withPriceList([priced],[],now).then(r=>r[0]),priced,'an admitted scraped price is kept');
// V5 identity: a row that changes the page or names a vendor not on the list is not price-list evidence.
assert.ok(evidenceIdentity(rows[0]));
assert.ok(!evidenceIdentity({...rows[0],source_url:'https://openai.com/chatgpt/pricing/'}),'another page is refused');
assert.ok(!evidenceIdentity({...rows[0],product:'Copilot Business'}),'an unlisted vendor is refused');
// V6 the appendix says where the price came from and when.
assert.match(researchAppendix(index,{x:'E1'}),/Source type: our dated price list, read on the vendor's public page on 2026-12-27/);
// V7 publication re-checks the stored snapshot: fresh is served, stale asks for regeneration, an altered row is refused.
const snapshot=at=>async(path)=>path.includes('spry_assessment_research_snapshots')?[{id:'11111111-1111-4111-8111-111111111111',client_id:'22222222-2222-4222-8222-222222222222',source_records:rows}]:[];
const a={status:'review',revision:1,client_id:'22222222-2222-4222-8222-222222222222'};
assert.equal((await publicationResearch(snapshot(),a,now)).evidence.length,pool.length);
assert.equal((await publicationResearch(snapshot(),a,now+20*day)).evidence.length,pool.length,'a 20-day-old list entry is still fresh (the 7-day page cache rule does not apply)');
await assert.rejects(publicationResearch(snapshot(),a,listed+(PRICE_LIST_MAX_AGE_DAYS+1)*day),/stale or altered/);
await assert.rejects(publicationResearch(async p=>p.includes('snapshots')?[{id:'11111111-1111-4111-8111-111111111111',client_id:a.client_id,source_records:[{...rows[0],evidence:rows[0].evidence.replace('USD 20','USD 2')}]}]:[],a,now),/stale or altered/);
// V8 AI seat vendors are prioritized ahead of baseline tools when AI work is present.
assert.deepEqual(discoveryPlan({tools:'Outlook and Excel',workflows:'Drafting replies to client emails'}).pool.slice(0,3),['ChatGPT Business','Claude Team','Microsoft 365']);
// V9 the durable research path (the one a paid Blueprint runs) saves and returns the dated prices.
{let saved=null;const call=async(path,method,body)=>{if(path.endsWith('/rpc/spry_save_assessment_research')){saved=body.p_records;return '33333333-3333-4333-8333-333333333333';}return [];};
 const out=await durableAssessmentResearch({},call,{answers:{tools:'Outlook and Excel',workflows:'Drafting replies to client emails'}},{id:'44444444-4444-4444-8444-444444444444',lease_id:'55555555-5555-4555-8555-555555555555'},now);
 assert.deepEqual(saved.map(r=>r.product),['ChatGPT Business','Claude Team','Microsoft 365','Google Workspace','HubSpot','Zapier','Make'],'the snapshot saves the dated rows');
 assert.ok(out.evidence.every(e=>e.price_lines.length&&e.provenance?.source_type==='dated_price_list'),'the writer is given their price lines');}
// V10 Round 5: baseline tools never push the AI seats down, and "Copilot" matches Microsoft 365 Copilot (excluding GitHub Copilot).
{const ownerPlan=discoveryPlan({tools:'Google Workspace, QuickBooks Online, RingCentral',workflows:'Drafting customer follow-up emails and summarizing service calls'});
 assert.deepEqual(ownerPlan.candidates.slice(0,3),['ChatGPT Business','Claude Team','Google Workspace'],'AI seats stay ahead of baseline tools');
 assert.ok(['QuickBooks','RingCentral'].every(p=>ownerPlan.candidates.includes(p)),'and every tool the buyer named is still researched');
 const copilotPlan=discoveryPlan({tools:'Microsoft 365, Teams, Power BI, Copilot',workflows:'Drafting appeal letters in Word'});
 assert.equal(copilotPlan.candidates[0],'Microsoft 365 Copilot','bare Copilot matches Microsoft 365 Copilot first');
 const ghPlan=discoveryPlan({tools:'GitHub Copilot and Slack',workflows:'Code review assistance'});
 assert.ok(ghPlan.explicit.includes('GitHub Copilot')&&!ghPlan.explicit.includes('Microsoft 365 Copilot'),'GitHub Copilot does not falsely match Microsoft 365 Copilot');}
// V11 index-only tools (no scrape rule, no intent list): named by the research model or listed by the buyer, their price,
// verdict and data handling reach the writer. A coach with a booking problem gets Calendly; plain list words get nothing.
{const coach={tools:'Instagram, Venmo, Google Calendar',workflows:'Clients message to book sessions and I invoice them by hand'};
 const written=async(answers,named)=>projectEvidence(await withPriceList([],discoveryPlan(answers,named).pool,now));
 const cal=(await written(coach,['Calendly (free plan)','Not A Listed Tool'])).find(e=>e.product==='Calendly');
 assert.ok(cal,'a tool the research model named reaches the evidence');
 assert.ok(cal.price_lines.length&&cal.buy_or_build&&cal.data_handling,'with its price, verdict and data handling');
 assert.ok(!(await written(coach)).some(e=>e.product==='Calendly'),'nobody named it: not added');
 assert.ok((await written({...coach,tools:'calendly, Venmo'})).some(e=>e.product==='Calendly'),'a tool the buyer lists, any capitals');
 assert.ok(!(await written({...coach,tools:'Venmo',workflows:'I wave new clients in at the front door'})).some(e=>e.product==='Wave'),'a plain word in a sentence is not a listed tool');
 // The AI seats keep the first two slots; a cached page for a later tool does not crowd the named one out.
 const drafting={tools:'Outlook and Excel',workflows:'Drafting replies to client emails'},plan=discoveryPlan(drafting,['Calendly']);
 assert.deepEqual((await written(drafting,['Calendly'])).map(e=>e.product),['ChatGPT Business','Claude Team','Microsoft 365','Calendly','Google Workspace','HubSpot','Zapier','Make']);
 const cached=await priceListRow(VENDOR_PRICES.find(e=>e.product==='Microsoft 365'));
 assert.deepEqual((await withPriceList([cached],plan.pool,now)).map(r=>r.product),['ChatGPT Business','Claude Team','Microsoft 365','Calendly','Google Workspace','HubSpot','Zapier','Make']);
 assert.deepEqual(plan.candidates,discoveryPlan(drafting).candidates,'pages scraped are unchanged');
 // A tool whose price-list name is longer ("QuickBooks Online") keeps its place in the order and is not added twice.
 assert.deepEqual((await withPriceList([],['AWS Bedrock','QuickBooks','Notion'],now)).map(r=>r.product),['AWS Bedrock','QuickBooks Online','Notion Business']);
 assert.ok(!discoveryPlan({tools:'QuickBooks'}).pool.includes('QuickBooks Online'),'a researched tool is not a second one by its price-list name');}
assert.equal((await priceListRow(VENDOR_PRICES[1])).provenance.version,4);
console.log(`Vendor price list: ${VENDOR_PRICES.length} dated entries admitted as evidence while under ${PRICE_LIST_MAX_AGE_DAYS} days old; stale, altered or unlisted rows refused.`);

// A WORKDAY() formula and a $O$1 cell are not the Workday product and not money (free run of 18 Dec 2026: two Blueprints
// held on "Workday publishes no price" over =WORKDAY(B2,5) beside $O$1); the product beside a real figure still is.
{const row=t=>({'Build specifications':[{workflow_id:'W5',steps:t}]});
 assert.deepEqual(quoteOnlyFindings(row('Due date: =WORKDAY(B2,5) using the holiday list in $O$1:$O$12.'),['Workday']),[],'a formula and a cell are not the product or money');
 assert.equal(quoteOnlyFindings(row('Workday costs about $40 a seat.'),['Workday']).length,1,'the product beside a figure is still found');
 assert.deepEqual(quoteOnlyFindings(row('Use the workday count, about $40 of time.'),['Workday']),[],'names match as written: an ordinary lower-case word is not the product');
 console.log('quote-only names: formulas and cells are not products or money');}

// A limit is not a price (6b re-run 19 Dec 2026, functional: "role without refunds over USD 100, ... in Loop Returns",
// a code-written access sentence, held the Blueprint). A figure billed per period or seat after a limit word still is.
{const row=t=>({'Build specifications':[{workflow_id:'W2',steps:t}]}),L=['Loop Returns'];
 assert.deepEqual(quoteOnlyFindings(row('IT gives Support agents role without refunds over USD 100, name confirmed by IT in Loop Returns.'),L),[],'a refund limit is not a price');
 assert.deepEqual(quoteOnlyFindings(row('Orders above $500 wait for the COO in Loop Returns.'),L),[],'an approval threshold is not a price');
 assert.equal(quoteOnlyFindings(row('Loop Returns costs over $500 a month.'),L).length,1,'a billed figure after a limit word is a price');
 assert.equal(quoteOnlyFindings(row('Loop Returns is USD 155 per month.'),L).length,1,'a plain price is found');
 assert.equal(quoteOnlyFindings(row('Refunds over USD 100 go to a lead; Loop Returns runs about $2,000.'),L).length,1,'one real figure in the sentence is enough');
 console.log('quote-only: limits are not prices');}
// The dated seat line is the vendor's own (27 Dec 2026): a finished Blueprint said no seat minimum was shown.
{const row=VENDOR_PRICES.find(e=>e.product==='ChatGPT Business'&&e.page_words);assert.ok(row,'ChatGPT Business carries the vendor page words');
 assert.match(row.page_words.join(' '),/with 1 paid Standard or Premium seat/);assert.match(row.note,/a new workspace can start with 1 paid seat/);}
