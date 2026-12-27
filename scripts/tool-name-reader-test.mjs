// The buyer's tools count however they are written: a model reads them, with names masked; the word match is the fallback.
// Replayed model replies, no network, no spend.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {durableAssessmentResearch,selectedVendors,LEFT_OUT_RULES} from '../server/assessment-research.mjs';
import {readToolNames} from '../server/tool-name-reader.mjs';

const answers={industry:'Heating and air conditioning, two vans',tools:'quickbooks online (QBO), gogle workspace and HOUSECALLPRO. Zapeir now and then',
 workflows:'Dana Reyes books calls by phone and Marco chases invoices',constraints:'We dropped Slack last year'};
const key='g'.repeat(32),products=['QuickBooks Online','Google Workspace','Housecall Pro','Zapier','Slack','Make'];
const reply=text=>new Response(JSON.stringify({candidates:[{content:{parts:[{text:'```json\n'+text+'\n```'}]}}]}),{headers:{'content-type':'application/json'}});
const said=JSON.stringify({tools:[{written:'QBO',product:'QuickBooks Online'},{written:'gogle workspace',product:'Google Workspace'},{written:'HOUSECALLPRO',product:'Housecall Pro'},{written:'Zapeir',product:'Zapier',plan_named:false},
 {written:'xero',product:'Slack'},{written:'QBO',product:'Not A Product'}]});
const billed={GEMINI_API_KEY:key,SPRY_GEMINI_PAID_KEY_SHA256:createHash('sha256').update(key).digest('hex')};
const env={...billed,AI:{run:async()=>({response:'["Marco"]'})}};
const sent=[],real=globalThis.fetch;let answer=said;
globalThis.fetch=async(url,o)=>{sent.push(JSON.parse(o.body));return reply(answer);};
const quiet=console.error;console.error=()=>{};
const contactNames=async()=>['Dana Reyes'];
try{
 const found=await readToolNames(env,{...answers},{products,contactNames});
 assert.deepEqual(found.map(t=>t.product),['QuickBooks Online','Google Workspace','Housecall Pro','Zapier'],'lower case, a typo, a short name and capitals all resolve; a product the buyer never wrote and one off the list do not count');
 const body=sent[0].contents[0].parts[0].text;
 assert(!/Dana|Reyes|Marco/.test(body),'no person name reaches the model, stored or named in the answers');
 assert(/quickbooks online/.test(body),'the buyer’s own words reach the model');

 // Every way the read cannot happen ends in null, so the word match runs.
 sent.length=0;
 assert.equal(await readToolNames({...env,GEMINI_API_KEY:''},answers,{products,contactNames}),null,'no key');
 assert.equal(await readToolNames({...env,SPRY_LIVE_TOOL_RESEARCH:'false'},answers,{products,contactNames}),null,'switched off');
 assert.equal(await readToolNames({...env,AI:{run:async()=>{throw new Error('down');}}},answers,{products,contactNames}),null,'no name check, nothing sent');
 assert.equal(await readToolNames(env,answers,{products,contactNames:async()=>{throw new Error('unreadable');}}),null,'contact unreadable, nothing sent');
 assert.equal(await readToolNames({...env,SPRY_GEMINI_PAID_KEY_SHA256:'0'.repeat(64)},answers,{products,contactNames}),null,'the key is not the billed one, nothing sent');
 assert.equal(sent.length,0,'none of those reached the model');
 for(const bad of ['not json','{"tools":"none"}','{"tools":[{"written":"salesforce","product":"Slack"}]}']){answer=bad;assert.equal(await readToolNames(env,answers,{products,contactNames}),null,bad);}
 answer='{"tools":[]}';assert.equal(await readToolNames(env,answers,{products,contactNames}),null,'an empty list is not a reading: the word match answers');
}finally{globalThis.fetch=real;console.error=quiet;}

// The word match alone (the fallback) misses these spellings and still reads the plain ones.
assert.deepEqual(selectedVendors({industry:'plumbing',tools:'QBO and gogle workspace'}),[],'fallback: no such words');
assert.deepEqual(selectedVendors({industry:'plumbing',tools:'QuickBooks'}),['QuickBooks'],'fallback still reads a plain name');

// A model-read plan and meeting tool steer the personal-plan and note-taker rules, however they were typed.
const solo={automation_scope:'personal',industry:'my own week',tools:'the paid gpt one, plus zooom',workflows:'',constraints:''};
const gpt=plan_named=>[{written:'gpt',product:'ChatGPT Business',name:'ChatGPT Business',plan_named}];
assert.deepEqual(selectedVendors(solo,gpt(false)),['ChatGPT Plus'],'no plan named: one person gets the personal plan');
assert.deepEqual(selectedVendors(solo,gpt(true)),['ChatGPT Business'],'the plan they named is kept');
const meeting={industry:'consulting',tools:'we meet on zooom',workflows:'write up every call as meeting notes',constraints:''};
// Note takers reach a plan only by the buyer's own words, so the rule is asked directly: all five are listed, none named.
const takers=read=>LEFT_OUT_RULES['A separate AI note-taker when your meeting tool already summarises'](meeting,[],new Set(),read);
assert(takers([{written:'zooom',product:'Zoom',name:'Zoom'}]).includes('Fathom'),'their meeting tool already summarises, however it was typed');
assert.deepEqual(takers([]),[],'the reader found no meeting tool: note takers stay');
assert.deepEqual(takers(null),[],'fallback: the misspelling is no word match');

// The real route: the durable research run prices the tools the model read, under the names the catalog knows.
const store=async(model,extra={})=>{
 const call=async path=>{
  if(path.includes('spry_jobs'))return [{last_error:''}];
  if(path.includes('spry_contacts'))return [{name:'Dana Reyes'}];
  if(path.includes('spry_save_assessment_research'))return '44444444-4444-4444-8444-444444444444';
  return [];
 };
 globalThis.fetch=async(url,init)=>reply(typeof model==='function'?model(JSON.parse(init?.body||'{}').systemInstruction?.parts?.[0]?.text||''):model);
 const log=[console.warn,console.log,console.error];console.warn=console.log=console.error=()=>{};
 try{return await durableAssessmentResearch({...billed,AI:{run:async()=>({response:'[]'})}},call,
  {id:'11111111-1111-4111-8111-111111111111',job_id:'22222222-2222-4222-8222-222222222222',client_id:'33333333-3333-4333-8333-333333333333',answers:{industry:'Candle studio',tools:'QBO and HOUSECALLPRO, plus clickup.com',workflows:'Orders come in by message and get copied by hand',constraints:'',automation_scope:'business',...extra}},new Date('2026-12-26T12:00:00Z'));}
 finally{globalThis.fetch=real;[console.warn,console.log,console.error]=log;}
};
const result=await store('{"tools":[{"written":"QBO","product":"QuickBooks Online"},{"written":"HOUSECALLPRO","product":"Housecall Pro"}]}');
const titles=[...new Set(result.rows.map(r=>r.product))];
for(const name of ['QuickBooks Online','Housecall Pro'])assert(titles.includes(name),`the ${name} price row is in the research (${titles.join(', ')})`);

// The same route: a kind of software the research planner set aside with the buyer's sentence is not priced.
const coats={tools:'',workflows:'We count inventory of donated coats by hand'};
const planner=aside=>system=>system.startsWith('You plan software research')?JSON.stringify([{job:'Track coats',candidates:[]},...aside]):'{"tools":[]}';
const priced=async aside=>(await store(planner(aside),coats)).rows.map(r=>r.product);
assert((await priced([])).includes('Shopify'),'with no entry about the group the word still brings store software in');
assert(!(await priced([{not_needed:'online store and inventory',quote:coats.workflows}])).includes('Shopify'),'set aside with their sentence, the research run prices no store software');

console.log('tool names read in any spelling; names masked; word match is the fallback. ok');
