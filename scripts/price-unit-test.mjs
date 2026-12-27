// How a price is billed is read by meaning, never by a list of unit words (her ask 26 Dec 2026: "it doesnt matter how its
// written all of those example answers should suffice"). A vendor's new unit word is kept and labelled, never dropped.
// Gemini is mocked; nothing here spends.
import assert from 'node:assert/strict';
import {priceBasis,explicitPriceLines,projectEvidence,validateEvidenceIndex,costCitation} from '../server/assessment-research.mjs';
import {priceOf,computePlan,planFindings,planPrompt} from '../server/blueprint-plan.mjs';
import {liveToolResearch} from '../server/live-tool-research.mjs';
import {liveToolRows,withLiveTools} from '../server/live-tool-evidence.mjs';
import {keyFingerprint} from '../server/client-text-lanes.mjs';

// 1. Real units, plus one nobody has named ("glorp"): each is a recurring price with its own label.
const UNITS=['outcome','resolution','conversation','credit','task','minute','seat','user','location','message','booking','invoice','document','1M tokens','glorp'];
const COUNTED={seat:'per_seat',user:'per_seat',resolution:'per_run',conversation:'per_run',credit:'per_run',task:'per_run',minute:'per_run',message:'per_run'};
for(const unit of UNITS){
 const line=`Fin: USD 0.99 per ${unit}`;
 assert.equal(priceBasis(line),'recurring',line);
 assert.deepEqual(explicitPriceLines(line),[line],line+' is kept as a price line');
 const p=priceOf(line);
 assert.equal(p.usd_month,0.99,line);
 assert.equal(p.basis,COUNTED[unit]||'per_unit',line);
 if(p.basis==='per_unit')assert.equal(p.unit,unit.toLowerCase(),line+' keeps its label');
}
assert.equal(priceOf('Plan: USD 49 per month per location').unit,'location');
assert.equal(priceOf('Plan: USD 49 per business per month').basis,'flat','one subscription is not a counted unit');
assert.equal(priceBasis('Setup fee USD 50 per location'),'setup');
assert.equal(priceBasis('Fee USD 50 as per the order form'),null,'"as per" is not a unit');

// 2. A usage price can be cited as a recurring cost; a yearly one still cannot.
const doc={sections:{'Workflow inventory':[{workflow_id:'W1 support',tools:'Fin'}],'Technology alternatives':[{workflow_id:'W1 support',option:'Fin',alternative:'Zendesk'}],Architecture:[{workflow_id:'W1 support',components:'Fin'}]}};
const cost={workflow_id:'W1 support',setup_cost:'Unknown pending scope',recurring_cost:'USD 99 a month: Fin at about 100 outcomes, source E1'};
const cite=line=>costCitation(doc,cost,'recurring_cost',[{id:'E1',product:'Fin',provenance:{version:5},price_lines:[line]}]);
assert.equal(cite('Fin: USD 0.99 per outcome')?.fragment,'Fin: USD 0.99 per outcome');
assert.equal(cite('Fin: USD 0.99 per year'),null);

// 3. The planner model says what the unit counts; the words are only the fallback; an unnamed count is asked for, not dropped.
const answers={buyer_family:'owner',goals:'Reply fast',workflows:'Support replies, about 140 a month',tools:'none'};
const computedFor=(line,tool={})=>{
 const plan={workflows:[{id:'W1',name:'Support replies',volume:{count:140,per:'month',source:'stated',quote:'about 140 a month'},minutes_per_item:{value:10,source:'estimate'},steps:[],limits:[],avoidable:[],
  tools:[{product:'Fin',plan:'Pro',evidence_id:'E1',price_line:line,...tool}]}],skipped:[],people:[],limits:[],avoidable:[],data_settings:[]};
 const c=computePlan(plan,answers,[{id:'E1',product:'Fin',price_lines:[line]}],'2026-12-26');
 return {cost:c.workflows[0].tools[0],c,findings:planFindings(plan,c,answers)};
};
const perMonth=items=>Math.round(items*52/12*100)/100;
const unknown=computedFor('Fin: USD 0.99 per outcome');
assert.equal(unknown.cost.basis,'per_unit');assert.equal(unknown.cost.unit,'outcome');assert.equal(unknown.cost.unit_usd,0.99);
assert.equal(unknown.cost.usd_month,null,'no count yet: the total is unknown, never zero or one unit');
assert.ok(unknown.findings.some(f=>f.check==='costs'&&/bills per outcome/.test(f.issue)));
const items=computedFor('Fin: USD 0.99 per outcome',{billed_for:'work_items',runs_per_item:1}).cost;
assert.equal(items.basis,'per_run');assert.ok(items.usd_month>30&&items.usd_month<perMonth(140),'counted from the work the buyer stated, got '+items.usd_month);
assert.deepEqual([computedFor('Fin: USD 2 per outcome',{billed_for:'other',units_month:200}).cost.usd_month],[400]);
assert.equal(computedFor('Fin: USD 40 per location',{billed_for:'account'}).cost.usd_month,40);
assert.equal(computedFor('Fin: USD 5 per request',{billed_for:'people',seats:3}).cost.usd_month,15,'the model reads before the word list');
assert.equal(computedFor('Fin: USD 25 per user per month',{billed_for:'account',seats:4}).cost.usd_month,100,'a counted unit is never flattened');
assert.equal(computedFor('Fin: USD 25 per user per month',{billed_for:'constructor',seats:4}).cost.usd_month,100);
assert.match(planPrompt(answers,[],'2026-12-26'),/billed_for/);

// 4. The live tool search keeps a usage price in the vendor's own unit, all the way to a record the writer can cite.
const TEST_KEY='AIzaSyTestPaidKeyForUnitTestsOnly123456';
const PAID={GEMINI_API_KEY:TEST_KEY,SPRY_GEMINI_PAID_KEY_SHA256:await keyFingerprint(TEST_KEY),AI:{run:async()=>({response:'[]'})}};
const NOW=Date.parse('2026-12-06T18:00:00.000Z'),realFetch=globalThis.fetch;
const pick={job:'support',pick:'Fitbooker',why:'built for coaches',price:'USD 0.99 per outcome',source_url:'https://fitbooker.com/pricing',status:'live',phone_app:true,
 business_data_controls:'',does:['answers client questions'],price_usd:0.99,price_unit:'per Outcome',per_seat:false,plan:'Pro',closest_listed:'Intercom',beats_listed:'it charges only when it answers',
 is_estimate:false,privacy_default:'Check terms',compared:[]};
const body=(text,chunks)=>new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]},...(chunks?{groundingMetadata:{groundingChunks:chunks}}:{})}]}),{status:200,headers:{'Content-Type':'application/json'}});
async function rowsFor(over){
 let asked='';
 globalThis.fetch=async(url,init)=>{const sent=JSON.parse(init.body);if(!sent.tools)return body(JSON.stringify([{job:'support',category:'support software',need:'answer clients',candidates:[]}]));
  asked=String(init.body);return body(JSON.stringify({...pick,...over}),[{web:{title:'fitbooker.com',uri:'https://fitbooker.com'}}]);};
 try{const found=await liveToolResearch(PAID,{tools:'Google Calendar',workflows:'Answering client questions'},NOW);return {asked,found};}finally{globalThis.fetch=realFetch;}
}
for(const [price_unit,basis] of [['per Outcome','per outcome'],['location','per location'],['1M tokens','per 1m tokens'],['yearly','per year'],['one-time','one-time']]){
 const {asked,found}=await rowsFor({price_unit});
 assert.match(asked,/the one thing billed/,'the search model is told to name the unit');
 const rows=await liveToolRows(found.items,NOW);
 const evidence=projectEvidence(await withLiveTools([],found.items,NOW));
 assert.equal(rows.length,1,price_unit);
 validateEvidenceIndex(evidence);
 assert.ok(evidence[0].price_lines.some(l=>l.includes('USD 0.99 '+basis)),`${price_unit} -> ${JSON.stringify(evidence[0].price_lines)}`);
}
console.log(`price unit tests passed (${UNITS.length} units)`);
