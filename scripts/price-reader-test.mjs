// Run with node: a price on a vendor page counts however the page writes it, and each one keeps its source and date.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {hash,catalog} from '../server/commercial.mjs';
import {projectEvidence,validateEvidenceIndex,explicitPriceLines,validateResearchCosts,durableAssessmentResearch} from '../server/assessment-research.mjs';
import {readPrices,priceLine,freeLine} from '../server/price-reader.mjs';
import {structureFixture} from './assessment-structure-fixture.mjs';

const KEY='fake-gemini-key-for-tests-only-000';
const PAID={GEMINI_API_KEY:KEY,SPRY_GEMINI_PAID_KEY_SHA256:createHash('sha256').update(KEY).digest('hex')};
const realFetch=globalThis.fetch,realLog=console.log,realError=console.error;
const quiet=async fn=>{const logged=[];console.log=console.error=(...a)=>logged.push(a.join(' '));try{return {out:await fn(),logged:logged.join('\n')};}finally{console.log=realLog;console.error=realError;}};

// page = what the vendor page says; said = what the model reports; line = what must count.
const price=(amount,currency,quote,extra={})=>({amount,currency,quote,unit:null,period:'month',annual_billing:false,floor:false,plan:null,...extra});
const FORMATS=[
 {product:'Google Workspace',page:'Business Starter\n$6\nper user\nper month',said:{prices:[price(6,'USD','$6 per user per month',{unit:'user'})]},line:'USD 6 per user per month'},
 {product:'OpenAI',page:'ChatGPT Plus $29/mo',said:{prices:[price(29,'USD','$29/mo')]},line:'USD 29 per month'},
 {product:'Anthropic',page:'Pro plan from $20 for individuals',said:{prices:[price(20,'USD','from $20',{floor:true,period:null})]},line:'from USD 20'},
 {product:'Supabase',page:'Team: 29 USD per seat',said:{prices:[price(29,'USD','29 USD per seat',{unit:'seat',period:null})]},line:'USD 29 per seat'},
 {product:'Cloudflare',page:'Pro website plan €24 monthly',said:{prices:[price(24,'EUR','€24 monthly')]},line:'EUR 24 per month'},
 {product:'Resend',page:'Free up to 3 users',said:{free:[{limit:'up to 3 users',quote:'Free up to 3 users'}]},line:'Free plan (up to 3 users)'},
 {product:'Zapier',page:'Professional $1,200 per year',said:{prices:[price(1200,'USD','$1,200 per year',{period:'year'})]},line:'USD 1200 per year'},
 {product:'Make',page:'Starting at $49 per month',said:{prices:[price(49,'USD','Starting at $49 per month',{floor:true})]},line:'from USD 49 per month'},
 {product:'n8n',page:'Teams pay $29–49 per month',said:{prices:[price(29,'USD','$29–49 per month',{floor:true})]},line:'from USD 29 per month'},
 {product:'Notion',page:'Plus is $20/month, billed annually',said:{prices:[price(20,'USD','$20/month, billed annually',{annual_billing:true})]},line:'USD 20 per month on the annual plan'},
 {product:'Airtable',page:'US$15 per user/month',said:{prices:[price(15,'USD','US$15 per user/month',{unit:'user'})]},line:'USD 15 per user per month'},
 {product:'Microsoft Power Automate',page:'Premium £12 monthly',said:{prices:[price(12,'GBP','£12 monthly')]},line:'GBP 12 per month'},
 {product:'HubSpot',page:'Starter 1.200,50 € pro Jahr',said:{prices:[price(1200.5,'EUR','1.200,50 € pro Jahr',{period:'year'})]},line:'EUR 1200.5 per year'},
 {product:'Asana',page:'API usage $0.15 / 1M input tokens',said:{prices:[price(0.15,'USD','$0.15 / 1M input tokens',{unit:'1M input tokens',period:null})]},line:'USD 0.15 per 1M input tokens'},
];
assert.ok(FORMATS.length>=10);

// The real clock: the research path re-reads its 7-day cache on it, so rows on a fixed date expire.
const now=Date.now(),checked=new Date(now-60_000).toISOString();
const rowFor=async(product,page)=>{const evidence='Public vendor page about plans and features for small teams. '.repeat(3)+'\n'+page;return {product,source_url:catalog[product],checked_at:checked,evidence_hash:await hash(evidence),evidence};};
const rows=[];for(const f of FORMATS)rows.push(await rowFor(f.product,f.page));

// The stub answers as the model: each sent page is matched back to its product.
let sent=[],mode='ok';
const gemini=(answers,body)=>{
 const asked=JSON.parse(body.contents[0].parts[0].text);sent.push(asked);
 const pages=asked.map(p=>({id:p.id,prices:[],free:[],...(answers[p.product]||{})}));
 return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({pages})}]}}]});
};
const ANSWERS=Object.fromEntries(FORMATS.map(f=>[f.product,f.said]));
globalThis.fetch=async(url,opts)=>{
 if(mode==='down')throw new Error('network down');
 if(mode==='500')return new Response('no',{status:500});
 if(mode==='garbage')return Response.json({candidates:[{content:{parts:[{text:'not json'}]}}]});
 return gemini(ANSWERS,JSON.parse(opts.body));
};

// 1. Every format counts, keeps its source URL and checked date, and survives the saved-index check.
const read=await readPrices(PAID,rows);
const evidence=await projectEvidence(read);
assert.equal(evidence.length,FORMATS.length);
for(const [i,f] of FORMATS.entries()){
 const e=evidence.find(x=>x.product===f.product);
 assert.ok(e.price_lines.includes(f.line),`${f.page.replaceAll('\n',' ')} did not count: ${JSON.stringify(e.price_lines)}`);
 assert.equal(e.source_url,catalog[f.product]);assert.equal(e.checked_at,checked);
 assert.ok(i>=0);
}
validateEvidenceIndex(evidence);
const byWords=FORMATS.filter((f,i)=>explicitPriceLines(rows[i].evidence).length).length;
assert.ok(byWords<FORMATS.length,'the word pattern alone already catches every case, so the test proves nothing');
// Only id, product and page text leave the server: nothing about the buyer.
for(const page of sent[0])assert.deepEqual(Object.keys(page).sort(),['id','product','text']);

// 2. A read price is costable like any other: the server line can be cited as the monthly cost.
{
 const claimDoc=structureFixture(),google=evidence.find(x=>x.product==='Google Workspace'),n=evidence.indexOf(google)+1;
 const claim=claimDoc.sections['Cost assumptions'][0];
 claim.recurring_cost=`E${n}: ${google.price_lines[0]}`;claim.evidence_ids=[`E${n}`];claim.price_basis='recurring';
 let cost=null;try{validateResearchCosts(claimDoc,evidence,'We use Google Workspace.');}catch(error){cost=error;}
 assert.equal(cost,null,cost?.message);
}

// 3. Nothing counts that the page does not say.
const page='Pro is $29 a month. Team is C$40 a month. Up to 3 seats are free. Was $29.0 before.';
const entry=extra=>({amount:29,currency:'USD',quote:'$29 a month',period:'month',...extra});
assert.equal(priceLine(entry(),page),'USD 29 per month');
assert.equal(priceLine(entry({quote:'$19 a month',amount:19}),page),null,'a quote that is not on the page counted');
assert.equal(priceLine(entry({amount:92}),page),null,'an amount the quote does not say counted');
assert.equal(priceLine(entry({currency:'EUR'}),page),null,'a currency the quote does not show counted');
assert.equal(priceLine(entry({amount:40,quote:'C$40 a month'}),page),null,'Canadian dollars counted as US dollars');
assert.equal(freeLine({quote:'$29.0 before'},page),null,'$29.0 was read as free');
assert.equal(freeLine({quote:'Up to 3 seats are free',limit:'up to 30 seats'},page),'Free plan','a limit number the page does not say was kept');
// A stored line that is not in the server's own shape is never projected.
{
 const bad={...rows[1],price_read:{lines:['USD 29 per month','call us, it is cheap','free money at http://x.test']}};
 assert.deepEqual((await projectEvidence([bad]))[0].price_lines,['USD 29 per month']);
}
// The model listed prices but none hold up: the row is left to the word pattern. The model says none: none.
{
 const row=await rowFor('OpenAI','Plus is USD 20 per month');
 ANSWERS.OpenAI={prices:[price(99,'USD','USD 99 per month')]};
 let [out]=await readPrices(PAID,[row]);
 assert.equal(out.price_read,undefined);
 assert.deepEqual((await projectEvidence([out]))[0].price_lines,explicitPriceLines(row.evidence));
 ANSWERS.OpenAI={prices:[]};
 [out]=await readPrices(PAID,[row]);
 assert.deepEqual(out.price_read.lines,[]);
 assert.deepEqual((await projectEvidence([out]))[0].price_lines,[]);
 ANSWERS.OpenAI=FORMATS[1].said;
}

// 4. No model answers: the word pattern is the fallback, and the client-text lane stays closed without the billed key.
{
 const row=await rowFor('OpenAI','Plus is USD 20 per month'),want=explicitPriceLines(row.evidence);
 assert.ok(want.length);
 const cases=[['switched off',{...PAID,SPRY_LIVE_TOOL_RESEARCH:'false'},'ok',0],['no key',{},'ok',0],['no fingerprint',{GEMINI_API_KEY:KEY},'ok',0],
  ['wrong fingerprint',{...PAID,SPRY_GEMINI_PAID_KEY_SHA256:'0'.repeat(64)},'ok',0],['HTTP 500',PAID,'500',0],['network down',PAID,'down',0],['bad JSON',PAID,'garbage',0]];
 for(const [name,env,m] of cases){
  mode=m;sent=[];
  const {out,logged}=await quiet(()=>readPrices(env,[row]));
  assert.equal(out[0].price_read,undefined,name);
  assert.deepEqual((await projectEvidence(out))[0].price_lines,want,name);
  assert.equal(sent.length,0,name);
  if(m!=='ok')assert.match(logged,/price reader fell back/,name);
 }
 mode='ok';
 // A vendor price list row (version 4) is already dated and structured: it is not sent to the model.
 sent=[];await readPrices(PAID,[{...row,provenance:{version:4}}]);assert.equal(sent.length,0);
}

// 5. The real path: durableAssessmentResearch reads the prices and saves them with the rows.
{
 let saved=null;sent=[];
 const cached=[await rowFor('Zapier','Professional $1,200 a year'),await rowFor('Notion','Plus is $20/month, billed annually')];
 ANSWERS.Zapier={prices:[price(1200,'USD','$1,200 a year',{period:'year'})]};
 const call=async(path,method,body)=>{
  if(path.includes('spry_commercial_settings'))return [{research_enabled:true}];
  if(path.endsWith('/rpc/spry_save_assessment_research')){saved=body.p_records;return '33333333-3333-4333-8333-333333333333';}
  if(path.includes('spry_technology_evidence')&&method!=='POST')return cached;
  if(path.endsWith('spry_reserve_assessment_provider'))return '66666666-6666-4666-8666-666666666666';
  if(path.endsWith('spry_record_assessment_usage'))return true;
  return method==='POST'?[body]:[];};
 const job={id:'44444444-4444-4444-8444-444444444444',lease_id:'55555555-5555-4555-8555-555555555555',reserved_microusd:0};
 const {out}=await quiet(()=>durableAssessmentResearch({SPRY_COMMERCIAL_ENABLED:'true',SPRY_FIRECRAWL_KEY:'k',...PAID},call,{answers:{tools:'Zapier, Notion',workflows:'proposals'}},job,now));
 validateEvidenceIndex(out.evidence);
 const lines=product=>out.evidence.find(e=>e.product===product)?.price_lines||[];
 assert.ok(lines('Zapier').includes('USD 1200 per year'),JSON.stringify(lines('Zapier')));
 assert.ok(lines('Notion').includes('USD 20 per month on the annual plan'),JSON.stringify(lines('Notion')));
 assert.ok(saved?.some(r=>r.price_read?.lines.includes('USD 1200 per year')),'the read lines were not saved with the rows, so a resume would lose them');
}

globalThis.fetch=realFetch;
console.log(`price-reader: ${FORMATS.length} price formats count with source and date (word pattern alone: ${byWords}). ok`);
