// Behaviour of a tool we have no record of (her ask 26 Dec 2026: the AI may suggest something better within the
// guardrails). Only a pick the live search confirmed on the vendor's own page becomes a record the writer can cite and
// the totals can count. Gemini is mocked; nothing here spends.
import assert from 'node:assert/strict';
import {liveToolResearch} from '../server/live-tool-research.mjs';
import {liveToolRows,withLiveTools} from '../server/live-tool-evidence.mjs';
import {projectEvidence,validateEvidenceIndex,costCitation,publicationResearch,researchAppendix,durableAssessmentResearch} from '../server/assessment-research.mjs';
import {planCostFromRows} from '../server/assessment-financial.mjs';
import {liveToolRules,analysisNote,advancedDraft} from '../server/automation.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {structureFixtureV3,writerReply,isEditorRepair,NO_EDITS} from './assessment-structure-fixture.mjs';
import {parseReview,reviewRules,TOOL_CHECK,REVIEW_VERSION,REVIEW_FINDINGS_MAX} from '../server/assessment-review.mjs';
import {keyFingerprint} from '../server/client-text-lanes.mjs';

const NOW=Date.parse('2026-12-06T18:00:00.000Z');
const TEST_KEY='AIzaSyTestPaidKeyForUnitTestsOnly123456';
const PAID={GEMINI_API_KEY:TEST_KEY,SPRY_GEMINI_PAID_KEY_SHA256:await keyFingerprint(TEST_KEY),AI:{run:async()=>({response:'[]'})}};
const ANSWERS={tools:'Google Calendar',workflows:'Booking sessions and reminding clients'};
const realFetch=globalThis.fetch;

const outside={job:'booking',pick:'Fitbooker',why:'built for coaches',price:'USD 29 a month',source_url:'https://fitbooker.com/pricing?utm=x#plans',
 status:'live',phone_app:true,business_data_controls:'',does:['online booking for sessions','text reminders to clients'],
 price_usd:29,price_unit:'month',per_seat:false,plan:'Pro',closest_listed:'Calendly',beats_listed:'it charges per coach rather than per booking page',
 is_estimate:false,privacy_default:'Check terms',compared:[]};
// The mocked research model: the search call returns `reply` and the sites it opened, the planner call one booking job.
function gemini(reply,grounded){
 const body=(text,chunks)=>new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]},...(chunks?{groundingMetadata:{groundingChunks:chunks}}:{})}]}),{status:200,headers:{'Content-Type':'application/json'}});
 return async(url,init)=>JSON.parse(init.body).tools
  ?body(JSON.stringify(reply),grounded.map(title=>({web:{title,uri:'https://'+title}})))
  :body(JSON.stringify([{job:'booking',category:'booking software',need:'take bookings and remind clients',candidates:[]}]));
}
// One live lookup: `reply` is the model's JSON, `grounded` the sites its search really opened.
async function research(reply,grounded=['fitbooker.com']){
 globalThis.fetch=gemini(reply,grounded);
 try{return await liveToolResearch(PAID,ANSWERS,NOW);}finally{globalThis.fetch=realFetch;}
}
const rowsFor=async(over={},grounded)=>liveToolRows((await research({...outside,...over},grounded)).items,NOW);

// 1. A confirmed outside pick becomes a record with today's price, the vendor's page and the date checked.
const [row,...more]=await rowsFor();
assert.ok(row,'a pick confirmed on the vendor page must become a record');
assert.equal(more.length,0);
assert.equal(row.product,'Fitbooker');
assert.equal(row.source_url,'https://fitbooker.com/pricing','tracking text is dropped from the source link');
assert.equal(row.checked_at,new Date(NOW).toISOString());
assert.equal(row.provenance.version,5);
assert.match(row.evidence,/checked live on 2026-12-06 on the vendor's page: https:\/\/fitbooker\.com\/pricing/);
assert.match(row.evidence,/Fitbooker Pro plan: USD 29 per month/);
assert.match(row.evidence,/vendor page says it offers online booking/,'what it does is stated only as the vendor page states it');
assert.match(row.evidence,/Fitbooker has a phone app\./);
assert.match(row.evidence,/synthetic data until the vendor's data settings page is checked/,'no confirmed data controls means synthetic data');

// 2. Anything short of a live product on the vendor's own page gets no record.
for(const [why,over,grounded] of [
 ['no source link',{source_url:''}],
 ['a review site is not the vendor',{source_url:'https://g2.com/products/fitbooker'},['g2.com']],
 ['the search never opened the vendor page',{},['example.com']],
 ['a waitlist',{status:'waitlist'}],
 ['a beta',{status:'beta'}],
 ['no reason it beats the closest listed option',{beats_listed:''}],
]){
 const found=await research({...outside,...over},grounded);
 assert.deepEqual(await liveToolRows(found.items,NOW),[],why);
 // The writer is told not to recommend switching to it, never that it was checked and confirmed.
 if(over.source_url!=='')assert.equal(found.notes.length,1,why);
 for(const note of found.notes)assert.match(note,/do not recommend/i,why);
}
// A tool on our own list is not held to the outside-pick proof.
{
 const own=await research({...outside,pick:'Calendly',source_url:'https://calendly.com/pricing'},['calendly.com']);
 assert.equal(own.notes.length,1);
 assert.doesNotMatch(own.notes[0],/not on our list|do not recommend/i);
}

// 3. Data controls and phone app are only what the live check found.
const [controlled]=await rowsFor({business_data_controls:'Business plan has a data processing agreement and no training on client records',phone_app:false});
assert.match(controlled.evidence,/business plan with data controls, as the vendor page states: Business plan has a data processing agreement/);
assert.doesNotMatch(controlled.evidence,/synthetic data/);
assert.match(controlled.evidence,/No phone app was confirmed for Fitbooker\./);
const [quoted]=await rowsFor({is_estimate:true,price:'about USD 29',price_usd:29});
assert.doesNotMatch(quoted.evidence,/USD/,'an estimate never becomes a countable price');

// 4. The record joins the research within the fifteen an order stores, one record per vendor site.
const items=(await research(outside)).items;
const listed=(n,type='dated_price_list',host=i=>`vendor${i}.com`)=>Array.from({length:n},(_,i)=>({product:'Vendor'+i,source_url:`https://${host(i)}/pricing`,provenance:{version:2,source_type:type}}));
const full=await withLiveTools(listed(15),items,NOW);
assert.equal(full.length,15);
assert.ok(full.some(r=>r.product==='Fitbooker'),'the outside pick is kept when the list is full');
assert.equal((await withLiveTools([{...listed(1)[0],product:'fitbooker'}],items,NOW)).length,1,'a tool already researched is not recorded twice');
const sameSite=type=>[{product:'Fit Suite',source_url:'https://fitbooker.com/suite',provenance:{version:2,source_type:type}}];
assert.deepEqual((await withLiveTools(sameSite('official_page'),items,NOW)).map(r=>r.product),['Fit Suite'],'a second record for one vendor site would stop publishing');
assert.equal((await withLiveTools(sameSite('dated_price_list'),items,NOW)).length,2,'our own price-list record does not block it');
const twin=[...items,{...items[0],pick:'Fitbooker Teams',source_url:'https://fitbooker.com/teams'}];
assert.equal((await withLiveTools([],twin,NOW)).length,1,'two outside picks from one vendor site give one record');

// 5. The writer and the checker are told the rules for an outside tool only when there is one.
assert.match(liveToolRules([row],[],''),/only equal/,'a tie goes to the listed tool');
assert.match(liveToolRules([row],[],''),/Beats/);
assert.match(liveToolRules([row],[],''),/needs IT approval/,'a division head is told it needs IT approval');
assert.match(liveToolRules([row],[],''),/only if the record says it has a phone app/);
assert.match(liveToolRules([row],[],''),/financial or regulated records go into it only if its record shows a business plan with data controls/);
assert.doesNotMatch(liveToolRules([{provenance:{version:2}}],[],''),/Live-checked records/);
assert.ok(reviewRules(ANSWERS,'2026-12-06').includes(TOOL_CHECK));
assert.match(TOOL_CHECK,/checked live on the vendor/,'the checker accepts a live-checked record with its source');

// 6. The earlier analysis pass is ideas only: nothing in it can be cited or added up.
const note=analysisNote('Try Fitbooker (E3) at USD 29 or $348 a year, about 30 dollars.');
assert.match(note,/^Unverified, not a source:/);
assert.doesNotMatch(note,/E3|USD|\$|29|348|30/);
assert.equal(analysisNote('   '),'');

// 7. A review with more than twelve findings is read, not refused, and the checker's own findings come first.
const findings=n=>Array.from({length:n},(_,i)=>({section:'Global',issue:`Problem number ${i+1} in the report body.`}));
const review=(list,extra={})=>JSON.stringify({version:REVIEW_VERSION,verdict:'fail',findings:list,...extra});
assert.equal(parseReview(review(findings(20))).findings.length,20);
assert.equal(parseReview(review(findings(REVIEW_FINDINGS_MAX))).findings.length,REVIEW_FINDINGS_MAX);
assert.throws(()=>parseReview(review(findings(REVIEW_FINDINGS_MAX+1))),/Invalid assessment review contract/);
const uses=[{id:'u1',amount:'USD 500',places:[{section:'Cost assumptions',workflow_id:'W1',field:'recurring_cost'}],sources:[{field:'budget',quote:'no more than 500'}]}];
const mixed=parseReview(review(findings(3),{money_uses:[{id:'u1',use:'other'}]}),{uses}).findings;
assert.equal(mixed.length,4);
assert.match(mixed[0].issue,/Problem number 1/);
assert.match(mixed[3].issue,/Money source check/);
const crowded=parseReview(review(findings(REVIEW_FINDINGS_MAX),{money_uses:[{id:'u1',use:'other'}]}),{uses}).findings;
assert.equal(crowded.length,REVIEW_FINDINGS_MAX);
assert.match(crowded.at(-1).issue,/Money source check/,'money that is actually wrong is never cut to make room');

// 6. The record holds up all the way: the writer's evidence index, a cited price, the total, publication and the appendix.
const merged=await withLiveTools([],items,NOW);
const evidence=projectEvidence(merged);
validateEvidenceIndex(evidence);
assert.deepEqual(evidence[0].provenance,{version:5,source_type:'live_tool_check',origin:'https://fitbooker.com',retrieval_provider:'gemini_grounded'});
assert.ok(evidence[0].price_lines.some(l=>l.includes('USD 29')),'the live price is a price line');
const doc={sections:{'Workflow inventory':[{workflow_id:'W1 booking',tools:'Fitbooker'}],'Technology alternatives':[{workflow_id:'W1 booking',option:'Fitbooker',alternative:'Calendly'}],Architecture:[{workflow_id:'W1 booking',components:'Fitbooker'}]}};
const cost={workflow_id:'W1 booking',setup_cost:'Unknown pending scope',recurring_cost:'USD 29 a month: Fitbooker Pro plan, source E1'};
assert.ok(costCitation(doc,cost,'recurring_cost',evidence),'the live price can be cited');
const total=planCostFromRows([{...cost,setup_cost:'None: uses tools you already pay for'}]);
assert.equal(total?.recurring_cents,2900,'the live price is in the monthly total');
const snapshot={id:'11111111-1111-4111-8111-111111111111',client_id:'22222222-2222-4222-8222-222222222222',source_records:merged};
const published=await publicationResearch(async()=>[snapshot],{client_id:snapshot.client_id,status:'draft',revision:1},NOW);
assert.equal(published.evidence[0].product,'Fitbooker','a stored live-checked record publishes');
const altered={...snapshot,source_records:[{...merged[0],provenance:{...merged[0].provenance,origin:'https://other.com'}}]};
await assert.rejects(publicationResearch(async()=>[altered],{client_id:snapshot.client_id,status:'draft',revision:1},NOW),/stale or altered/);
const elsewhere={...snapshot,source_records:[{...merged[0],source_url:'https://g2.com/products/fitbooker',provenance:{...merged[0].provenance,origin:'https://g2.com'}}]};
await assert.rejects(publicationResearch(async()=>[elsewhere],{client_id:snapshot.client_id,status:'draft',revision:1},NOW),/stale or altered/,'a record must point at the vendor\'s own site');
assert.match(researchAppendix(evidence,{'Technology alternatives':[{verification:'E1: Fitbooker'}]}),/checked live on the vendor's page on 2026-12-06; not on our own list/);

// 7. One product under two names is one record, and a record that would push the order past the stored size is left out.
const books=[{...items[0],pick:'QuickBooks',source_url:'https://quickbooks.com/pricing'}];
assert.equal((await withLiveTools([],books,NOW)).length,1);
assert.equal((await withLiveTools([{...listed(1)[0],product:'QuickBooks Online'}],books,NOW)).length,1,'the listed record for the same product wins');
const heavy=size=>listed(3).map(r=>({...r,evidence:'x'.repeat(size)}));
assert.equal((await withLiveTools(heavy(1000),items,NOW)).length,4);
assert.equal((await withLiveTools(heavy(33000),items,NOW)).length,3,'a snapshot over the database limit would stop a paid Blueprint');

// 8. Every finding the review keeps is carried, not only the first dozen: to the repair on a failed draft, to the
// founder's notes on a passing one (no editor round for small findings, her words 28 Dec 2026).
// What the repair was handed when the independent review answered `verdict`.
async function handedToRepair(verdict){
 const answers={goals:'Example',workflows:'Example weekly invoice workflow from rows',friction:'Example friction in approvals'},draft=structureFixtureV3(answers);
 const env=await jobEnv({SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fake'});
 let handed='',record=null;
 const h=await blueprintJob(env,messages=>{
  const system=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
  if(isEditorRepair(system)){handed=messages.filter(m=>m.role==='user').map(m=>JSON.stringify(m.content)).join('\n');return NO_EDITS;}
  return writerReply(draft,messages)??verdict;
 });
 try{await advancedDraft(env,{answers},[],h.call,h.job).then(out=>{record=JSON.parse(out.review);},()=>{});}finally{globalThis.fetch=realFetch;}
 return {handed,record};
}
{
 const {handed}=await handedToRepair(review(findings(20)));
 assert.match(handed,/Problem number 1 in the report/,'the repair ran');
 assert.match(handed,/Problem number 20 in the report/,'the twentieth finding reaches the repair');
 const classed=findings(20).map((f,i)=>({...f,class:i<10?'flag':'cleanup'}));
 const light=await handedToRepair(review(classed,{verdict:'pass'}));
 assert.equal(light.handed,'','a passing draft buys no editor round for small findings');
 const noted=JSON.stringify([light.record?.flagged,light.record?.cleanup]);
 assert.match(noted,/Problem number 1 in the report/,'the first note is kept');
 assert.match(noted,/Problem number 20 in the report/,'and the twentieth, on the record she reads');
}

// 8b. The research step saves the confirmed outside pick in the order's own snapshot.
{
 let saved=null;
 const call=async(path,method,body)=>{
  if(path.includes('spry_save_assessment_research')){saved=body.p_records;return '33333333-3333-4333-8333-333333333333';}
  return path.includes('spry_contacts')?[{name:'Example Person'}]:[];
 };
 globalThis.fetch=gemini(outside,['fitbooker.com']);
 try{await durableAssessmentResearch(PAID,call,{client_id:'22222222-2222-4222-8222-222222222222',answers:ANSWERS},{id:'11111111-1111-4111-8111-111111111111',lease_id:'44444444-4444-4444-8444-444444444444'},NOW);}finally{globalThis.fetch=realFetch;}
 assert.ok(saved?.some(r=>r.product==='Fitbooker'&&r.provenance.version===5),'the saved snapshot holds the live-checked record');
}

// 9. The search plan is told to look at the tools the buyer names, in their own words.
{
 let asked='';
 globalThis.fetch=async(url,init)=>{const request=JSON.parse(init.body);if(!request.tools)asked=request.systemInstruction.parts[0].text;
  return new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'[]'}]}}]}),{status:200,headers:{'Content-Type':'application/json'}});};
 try{await liveToolResearch(PAID,ANSWERS,NOW);}finally{globalThis.fetch=realFetch;}
 assert.match(asked,/buyer says they use[^.]{0,80}tried/i,'the planner reads the tools the buyer already names');
}

// A maker that trades at a longer address than its product's name: the search model must say the page is the maker's own
// AND the address must carry the name. Neither alone is enough, and the saved record still stands when it is read back.
const at=async(url,own_site,pick='Fitbooker')=>(await research({...outside,pick,source_url:url,...(own_site===undefined?{}:{own_site})},[new URL(url).hostname])).items;
for(const [why,url,said] of [
 ['the model says nothing','https://getfitbooker.com/pricing',undefined],
 ['the model says no','https://getfitbooker.com/pricing',false],
 ['a word is not a yes','https://getfitbooker.com/pricing','true'],
 ['a review host the model does not vouch for','https://fitbooker-reviews.com/pricing',false],
 ['an unrelated address the model vouches for','https://yardhelper.com/pricing',true],
]) assert.deepEqual(await liveToolRows(await at(url,said),NOW),[],why);
assert.equal((await liveToolRows(await at('https://getroute.com/pricing',true,'Route Planner Max'),NOW)).length,1,'a first word of four letters or more carries the name');
assert.deepEqual(await liveToolRows(await at('https://getfit.com/pricing',true,'Fit Planner Max'),NOW),[],'a three-letter first word does not');
const vouched=await withLiveTools([],await at('https://getfitbooker.com/pricing',true),NOW);
assert.equal(vouched.length,1,'the maker\'s own site at a longer address');
assert.equal(vouched[0].provenance.own_site,true);
const kept={id:'11111111-1111-4111-8111-111111111111',client_id:'22222222-2222-4222-8222-222222222222',source_records:JSON.parse(JSON.stringify(vouched))};
const reader=source_records=>publicationResearch(async()=>[{...kept,source_records}],{client_id:kept.client_id,status:'draft',revision:1},NOW);
const reread=await reader(kept.source_records);
assert.equal(reread.evidence[0].product,'Fitbooker','the saved record survives reload');
assert.equal(reread.evidence[0].provenance.own_site,true);
validateEvidenceIndex(reread.evidence);
const {own_site:dropped,...without}=vouched[0].provenance;
await assert.rejects(reader([{...vouched[0],provenance:without}]),/stale or altered/,'without the model\'s yes the longer address is not the vendor\'s');
await assert.rejects(reader([{...vouched[0],source_url:'https://yardhelper.com/pricing',provenance:{...vouched[0].provenance,origin:'https://yardhelper.com'}}]),/stale or altered/,'the yes never covers an unrelated address');
let system='';
globalThis.fetch=async(url,init)=>{const body=JSON.parse(init.body);if(body.tools)system=body.systemInstruction.parts[0].text;return gemini(outside,['fitbooker.com'])(url,init);};
try{await liveToolResearch(PAID,ANSWERS,NOW);}finally{globalThis.fetch=realFetch;}
assert.match(system,/"own_site": boolean, true only when source_url is on the site of the company that makes and sells the pick/,'the search model is asked');

console.log('Live tool evidence tests passed.');
