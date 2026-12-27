// Tier 2 live vendor price & privacy research tests (100% deterministic offline with mocked fetch).
import assert from 'node:assert/strict';
import {mock as clock} from 'node:test';
import {
 RUNAWAY_ALERT_AT,
 isIndexedTool,
 scrubText,
 intakeText,
 extractResearchTargets,
 validOfficialUrl,
 sanitizeText,
 parsePlan,
 parseJobResearch,
 formatLiveToolNote,
 liveToolResearch,
 vendorOwnSite
} from '../server/live-tool-research.mjs';
import {VENDOR_PRICES,QUOTE_ONLY_TOOLS,USAGE_BILLED_TOOLS} from '../server/vendor-prices.mjs';
import {keyFingerprint} from '../server/client-text-lanes.mjs';
import {durableAssessmentResearch,validateEvidenceIndex} from '../server/assessment-research.mjs';
import {alertResearchRunaway,resetAlertMemory} from '../server/concierge-alert.mjs';
import {NO_TRADE_TOOL} from '../server/live-tool-research.mjs';
import {BUYERS} from './replay/saved-drafts.mjs';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';

const NOW=Date.parse('2026-12-06T18:00:00.000Z');
const TODAY='2026-12-06';
const TEST_KEY='AIzaSyTestPaidKeyForUnitTestsOnly123456';
// WKYS's billed Gemini key: the activation writes its fingerprint to SPRY_GEMINI_PAID_KEY_SHA256 (server/client-text-lanes.mjs).
// The Workers AI name check finds nobody unless a case says otherwise.
const PAID={GEMINI_API_KEY:TEST_KEY,SPRY_GEMINI_PAID_KEY_SHA256:await keyFingerprint(TEST_KEY),AI:{run:async()=>({response:'[]'})}};

// 1. Tier 1 index coverage: every VENDOR_PRICES row, every quote-only and usage-billed name, and the aliases are indexed.
for(const entry of VENDOR_PRICES){
 assert.equal(isIndexedTool(entry.product),true,'VENDOR_PRICES tool indexed: '+entry.product);
}
for(const alias of [
 'Outlook','Excel','Gmail','Google Sheets','Notion','QuickBooks','QBO','Zendesk','ChatGPT','Claude',
 'Salesforce','ServiceTitan','Podium','Shopify Plus','Loop Returns','ServiceNow','NetSuite','Workday',
 'SAP ERP','Gong','Workato','Tray.io','Fivetran','Snowflake','BigQuery','Azure OpenAI','AWS Bedrock'
]){
 assert.equal(isIndexedTool(alias),true,'Tier 1 alias/band indexed: '+alias);
}
for(const n of [...QUOTE_ONLY_TOOLS,...USAGE_BILLED_TOOLS])assert.equal(isIndexedTool(n),true,'quote-only or usage-billed name indexed: '+n);
// Made-up names stand for a tool we do not list: a real one stops being an example the day the index adds it.
assert.equal(isIndexedTool('Taskwillow'),false);
assert.equal(isIndexedTool('Practice Harbor'),false);
assert.equal(isIndexedTool('Lexwillow'),false);
assert.equal(isIndexedTool('HoneyBook'),true);

// 2. Only names, email addresses and phone numbers leave the buyer's text; business facts stay.
{
 const facts=[
  '5,000 customers','1,000-5,000 orders a month','40 bookings a day','12 staff','$3,000 monthly budget',
  '$250,000-$500,000 revenue','account 12345678','4000 Instagram followers','since 2019-2026','Slack and QuickBooks'
 ];
 const line=facts.join('; ');
 const out=scrubText(`Dana Rivera: ${line}. Email dana@example.com or call (415) 555-0134, +44 20 7946 0958, 415.555.0188.`,['Dana Rivera']);
 for(const kept of facts)assert.ok(out.includes(kept),'business fact kept: '+kept);
 for(const gone of ['Dana','Rivera','@example.com','555-0134','7946','555.0188'])assert.ok(!out.includes(gone),'removed: '+gone);

 // A web address keeps only its host; a login, path or query (where a token sits) is never sent.
 const tok='abc123secretvalue',hex='0123456789abcdef'.repeat(2);
 const links=scrubText(`We book at https://app.example.com/i/${tok}?token=${tok}#${tok}, sync via postgres://admin:${tok}@db.example.net/x, also book.example.org/go?key=${tok} and key ${hex}.`);
 assert.ok(!links.includes(tok)&&!links.includes(hex),'credential removed: '+links);
 for(const kept of ['app.example.com','db.example.net','book.example.org','We book at','sync via'])assert.ok(links.includes(kept),'business fact kept: '+kept);

 const intake=intakeText({
  contact_name:'Dana Rivera',email:'dana@example.com',phone:'415 555 0134',
  business_name:'Riverbend Fitness',
  workflows:'Dana Rivera bills 300 members by hand',
  team:{size:12}
 });
 assert.ok(intake.includes('business_name: Riverbend Fitness'),'business name kept');
 assert.ok(intake.includes('300 members'),'count kept');
 assert.ok(intake.includes('team.size: 12'),'nested number kept');
 for(const gone of ['Dana','Rivera','@example.com','0134'])assert.ok(!intake.includes(gone),'contact field or name removed: '+gone);
}

// 3. Fallback targets (only used when no model can plan): unlisted tools and allowlisted categories, no count cap.
{
 const indexedOnly=extractResearchTargets({tools:'Google Workspace, Slack, QuickBooks Online, ChatGPT Business'});
 assert.deepEqual(indexedOnly,{tools:[],intents:[],total:0});

 // Made-up names: a real one stops being "unlisted" the day the tool index gains it.
 const many=extractResearchTargets({tools:'Zorbflow, Quillbase, Nimbletrack, Vexaboard, Harbinly, Plodwise, Tessellar, Mardocket'});
 assert.ok(many.tools.length>4,'no four-tool cap: '+many.tools.join(', '));
 assert.equal(many.total,many.tools.length+many.intents.length);

 const dirty=JSON.stringify(extractResearchTargets({
  tools:'Taskwillow (ops@example.com), call 415-555-0134, sk-proj-AbCdEf1234567890',
  software_environment:'https://app.dubsado.com/x?token=abc123secretvalue',
  workflows:'We need property management software; reach bob@private.org'
 }));
 for(const forbidden of ['@example.com','@private.org','555-0134','sk-proj','abc123secretvalue']){
  assert.ok(!dirty.includes(forbidden),'PII/secret must never enter research targets: '+forbidden);
 }
}

// 4. URL, markup and model-reply validation.
{
 assert.equal(validOfficialUrl('https://clickup.com/pricing'),'https://clickup.com/pricing');
 assert.equal(validOfficialUrl('https://www.clio.com/pricing/'),'https://www.clio.com/pricing/');
 for(const badUrl of [
  'http://clickup.com/pricing',
  'javascript:alert(1)',
  'https://127.0.0.1/pricing',
  'https://localhost/pricing',
  'https://vendor.example/pricing',
  'https://vendor.internal/pricing',
  'https://xn--fake.com/pricing',
  'https://user:pass@clickup.com/pricing',
  'https://clickup.com:8443/pricing',
  'https://clickup.com/pricing<script>'
 ]){
  assert.equal(validOfficialUrl(badUrl),null,'Bad URL rejected: '+badUrl);
 }
 assert.equal(sanitizeText('<b>Taskwillow</b><script>alert(1)</script>\u0000\u200b Pro',80),'Taskwillow Pro');

 const plan=parsePlan('```json\n'+JSON.stringify([
  {job:'<b>Sell memberships</b>',category:'paid community platform',need:'300 members',candidates:['Whop','Skool','Kajabi']},
  {job:'Sell memberships',category:'paid community platform'},
  {category:'e-signature'},
  {need:'no job or category'},
  null
 ])+'\n```');
 assert.equal(plan.length,2,'duplicates and empty rows dropped');
 assert.deepEqual(plan[0],{job:'Sell memberships',category:'paid community platform',need:'300 members',candidates:['Whop','Skool','Kajabi']});
 assert.equal(plan[1].job,'e-signature');
 assert.equal(parsePlan(JSON.stringify(Array.from({length:30},(_,i)=>({job:'job '+i})))).length,30,'no count cap on the plan');
 assert.deepEqual(parsePlan('I cannot help with that'),[]);

 const row={
  job:'Sell memberships',pick:'<b>Whop</b>',why:'Takes payment and hosts the course<script>evil()</script>',
  price:'3% per sale',source_url:'https://whop.com/pricing',is_estimate:false,privacy_default:'Check the terms\u0007',
  checked_date:'1999-01-01',
  compared:[
   {product:'Skool',price:'$99/month',source_url:'https://www.skool.com/pricing',why_not:'monthly fee'},
   {product:'Kajabi',price:'$149/month',source_url:'http://insecure.com',why_not:'costs more'},
   {product:'Circle'},{product:'Fourth'}
  ]
 };
 const item=parseJobResearch(JSON.stringify(row),TODAY);
 assert.equal(item.pick,'Whop');
 assert.equal(item.checked_date,TODAY,'our date, never the model\'s');
 assert.equal(item.compared.length,3);
 assert.equal(item.compared[1].source_url,null,'bad comparison URL never printed');
 const note=formatLiveToolNote(item);
 for(const part of ['Sell memberships: Whop (live-checked 2026-12-06, public pricing','https://whop.com/pricing','Pricing: 3% per sale','Compared: Skool ($99/month; https://www.skool.com/pricing): monthly fee'])assert.ok(note.includes(part),part);
 assert.ok(!/[<>]|insecure\.com/.test(note));
 assert.ok(formatLiveToolNote(parseJobResearch(JSON.stringify({...row,is_estimate:'no'}),TODAY)).includes('planning estimate'),'anything but false is an estimate');
 assert.equal(parseJobResearch(JSON.stringify({...row,source_url:'http://insecure.com'}),TODAY),null,'unsourced pick dropped');
 assert.equal(parseJobResearch(JSON.stringify({...row,pick:''}),TODAY),null);
 assert.equal(parseJobResearch('no json here',TODAY),null);
}

// 5. Mocked fetch: the plan call, the grounded job calls, fail-closed behaviors and the durable research wiring.
const realFetch=globalThis.fetch;
const reply=text=>new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'thinking',thought:true},{text}]}}]}),{status:200,headers:{'Content-Type':'application/json'}});
const jobReply=(job,extra={})=>JSON.stringify({job,pick:'Whop',why:'fits',price:'3% per sale',source_url:'https://whop.com/pricing',is_estimate:false,privacy_default:'Check terms',compared:[],...extra});
let sent=[];
// planner: a function returning a Response for the call without tools. lookup: the same for a grounded call.
function mock({planner,lookup=(user)=>reply(jobReply(/Job: (.*)/.exec(user)[1]))}){
 sent=[];
 globalThis.fetch=async(url,init)=>{
  const body=JSON.parse(init.body);
  const user=body.contents[0].parts[0].text;
  sent.push({url:String(url),headers:init.headers,body,user,raw:init.body,ground:!!body.tools});
  return body.tools?lookup(user):planner(user);
 };
}
const planOf=jobs=>()=>reply(JSON.stringify(jobs));
const jobsNamed=n=>Array.from({length:n},(_,i)=>({job:'job '+i,category:'category '+i,need:'n',candidates:[]}));

try{
 // 5a. Refused before any request exists: no key, switched off, a key that is not WKYS's billed key, nothing to send.
 {
  mock({planner:planOf(jobsNamed(1))});
  const answers={tools:'Taskwillow',workflows:'Selling memberships'};
  for(const env of [{},{...PAID,SPRY_LIVE_TOOL_RESEARCH:'false'},{GEMINI_API_KEY:TEST_KEY},{...PAID,GEMINI_API_KEY:'AIzaSyFreeKeyThatMayTrainOnText000000'}]){
   const out=await liveToolResearch(env,answers,NOW);
   assert.deepEqual(out.notes,[]);
   assert.equal(out.targets.planned,'none');
  }
  assert.deepEqual((await liveToolResearch(PAID,{},NOW)).notes,[]);
  assert.equal(sent.length,0,'no request was made');
 }

 // 5b. Every workflow is researched, also when every named tool is already indexed; any category, no cap.
 {
  const jobs=[{job:'Sell a monthly membership',category:'paid community platform',need:'Fitness coach with 4000 followers and 300 members',candidates:['Whop','Skool']},...jobsNamed(11)];
  mock({planner:planOf(jobs)});
  const out=await liveToolResearch(PAID,{
   contact_name:'Dana Rivera',email:'dana@example.com',phone:'(415) 555-0134',
   tools:'Google Workspace, Slack',
   workflows:'Dana Rivera wants to sell a monthly membership to 300 members on a $3,000 budget; account 12345678; dana@example.com; signup at https://app.example.com/?token=abc123secretvalue'
  },NOW);
  assert.equal(out.targets.planned,'model');
  assert.equal(out.items.length,12,'every job looked up, no cap');
  assert.equal(out.notes.length,12);
  assert.equal(sent.filter(s=>!s.ground).length,1,'one planning call');
  assert.equal(sent.filter(s=>s.ground).length,12);
  assert.ok(sent.filter(s=>s.ground).every(s=>s.body.tools[0].google_search),'lookups use Google Search');
  assert.ok(sent.some(s=>s.ground&&s.user.includes('Category: paid community platform')&&s.user.includes('4000 followers and 300 members')&&s.user.includes('Whop, Skool')),'the model\'s own category, the buyer facts and candidates reach the lookup');
  const plan=sent[0].user;
  for(const kept of ['300 members','$3,000 budget','account 12345678','Google Workspace, Slack'])assert.ok(plan.includes(kept),'kept: '+kept);
  for(const s of sent){
   for(const gone of ['Dana','Rivera','@example.com','555-0134','abc123secretvalue'])assert.ok(!s.raw.includes(gone),'never sent: '+gone);
   assert.ok(!s.url.includes(TEST_KEY),'key never in the URL');
   assert.equal(s.headers['x-goog-api-key'],TEST_KEY);
   assert.ok(s.url.includes('generativelanguage.googleapis.com'));
  }
 }

 // 5b2. A word group is set aside only by an explicit entry whose sentence the buyer really wrote.
 {
  const answers={workflows:'We count inventory of donated coats by hand. We never email anyone.'};
  const rows=[
   {not_needed:'online store and inventory',quote:'We count inventory of  donated coats by hand.'},
   {not_needed:'email and newsletters',quote:'We send nothing by post'},
   {not_needed:'email and newsletters'},
   {not_needed:'everything',quote:'We never email anyone.'},
   {job:'note',not_needed:'CRM and sales',quote:'we never email anyone.'}
  ];
  mock({planner:planOf([...jobsNamed(2),...rows])});
  const out=await liveToolResearch(PAID,answers,NOW);
  assert.equal(out.targets.jobs.length,2,'a set-aside entry is not a job');
  assert.deepEqual(out.set_aside.map(a=>a.group),['online store and inventory','CRM and sales'],'no sentence, an invented one or an unknown group is not a reading');
  assert.ok(sent[0].raw.includes('online store and inventory'),'the planner is told the groups');
  mock({planner:planOf(rows.slice(0,1))});
  const alone=await liveToolResearch(PAID,answers,NOW);
  assert.equal(alone.targets.planned,'fallback');
  assert.deepEqual(alone.set_aside,[],'a reply with no jobs is not read at all');
 }

 // 5c. A name the planner writes back is removed before the lookup.
 {
  mock({planner:planOf([{job:'Booking',category:'scheduling',need:'Dana Rivera takes 40 bookings a day, call 415-555-0134',candidates:[]}])});
  await liveToolResearch(PAID,{workflows:'Booking'},NOW,{buyerNames:['Dana Rivera']});
  const lookup=sent.find(s=>s.ground).user;
  assert.ok(lookup.includes('40 bookings a day'));
  assert.ok(!/Dana|Rivera|555-0134/.test(lookup));
 }

 // 5c2. A person the stored records do not hold is found on Workers AI and never reaches Gemini, plan or fallback.
 {
  const answers={tools:'Taskwillow, Marisol Vega',workflows:'My client Marisol Vega books 40 sessions; text Marisol reminders'};
  for(const planner of [planOf([{job:'Booking',category:'scheduling',need:'Marisol Vega books 40 sessions',candidates:[]}]),()=>new Response('down',{status:500})]){
   const read=[];
   const AI={run:async(model,input)=>{read.push(input.messages.at(-1).content);return {response:'["Marisol Vega","Marisol"]'};}};
   mock({planner});
   await liveToolResearch({...PAID,AI},answers,NOW);
   assert.ok(read[0].includes('Marisol Vega'),'the name check reads the intake');
   assert.ok(sent.some(s=>s.ground),'lookups ran');
   for(const s of sent)assert.ok(!/Marisol|Vega/.test(s.raw),'never sent');
  }
 }

 // 5c3. No name check (no binding, an error, no answer, an unreadable one): no buyer text goes to Gemini, only category words.
 {
  const answers={tools:'Taskwillow',workflows:'Marisol Vega needs property management software'};
  const bad=[undefined,{run:async()=>{throw new Error('down');}},{run:async()=>({})},{run:async()=>({response:'no names here'})},{run:async()=>({response:'[{"name":"Marisol"}]'})}];
  // A hung model: the clock is moved past the wait.
  bad.push({run:()=>{setImmediate(()=>clock.timers.tick(61000));return new Promise(()=>{});}});
  for(const AI of bad){
   if(AI===bad.at(-1))clock.timers.enable({apis:['setTimeout']});
   mock({planner:planOf(jobsNamed(1))});
   const out=await liveToolResearch({...PAID,AI},answers,NOW);
   assert.equal(out.targets.planned,'categories');
   assert.deepEqual(out.targets.jobs,['property management software']);
   assert.equal(out.items.length,1);
   assert.ok(sent.every(s=>s.ground),'no planning call');
   for(const s of sent)assert.ok(!/Marisol|Vega|Taskwillow/.test(s.raw),'no buyer text');
  }
  clock.timers.reset();
 }

 // 5d. No model plan: the word-list fallback still looks up the named tool and the category. Failures give no notes.
 {
  const answers={tools:'Taskwillow',workflows:'We need property management software'};
  for(const planner of [
   ()=>new Response('quota',{status:429}),
   ()=>new Response('down',{status:500}),
   ()=>{throw new TypeError('fetch failed');},
   ()=>reply('not json'),
   ()=>reply('[]')
  ]){
   mock({planner});
   const out=await liveToolResearch(PAID,answers,NOW);
   assert.equal(out.targets.planned,'fallback');
   assert.ok(out.targets.jobs.includes('Taskwillow'));
   assert.ok(out.targets.jobs.includes('property management software'));
   assert.equal(out.items.length,out.targets.jobs.length);
  }
  for(const lookup of [
   ()=>new Response('quota',{status:429}),
   ()=>new Response('down',{status:500}),
   ()=>{throw new TypeError('fetch failed');},
   ()=>reply('not json'),
   ()=>reply(jobReply('x',{source_url:'http://insecure.com'}))
  ]){
   mock({planner:planOf(jobsNamed(2)),lookup});
   const out=await liveToolResearch(PAID,answers,NOW);
   assert.deepEqual(out.items,[]);
   assert.deepEqual(out.notes,[]);
  }
 }

 // 5e. The runaway number only alerts: every job is still looked up, also when the alert itself fails.
 {
  for(const [count,alerts] of [[RUNAWAY_ALERT_AT,0],[RUNAWAY_ALERT_AT+1,1]]){
   for(const fails of [false,true]){
    const calls=[];
    mock({planner:planOf(jobsNamed(count))});
    const out=await liveToolResearch(PAID,{workflows:'many'},NOW,{onRunaway:async n=>{calls.push(n);if(fails)throw new Error('mail down');}});
    assert.equal(out.items.length,count,'nothing cut at '+count);
    assert.deepEqual(calls,alerts?[count]:[]);
   }
  }
  resetAlertMemory();
  const mails=[];
  const env={SPRY_RESEND_KEY:'re_test_only',SPRY_EMAIL_FROM:'from@example.com',SPRY_URGENT_ALERT_TO:'to@example.com'};
  const send=async(url,init)=>{mails.push(JSON.parse(init.body));return {ok:true,status:200,json:async()=>({id:'x'})};};
  await alertResearchRunaway(env,61,{now:new Date(NOW),send});
  await alertResearchRunaway(env,70,{now:new Date(NOW),send});
  assert.equal(mails.length,1,'at most one alert a day');
  assert.ok(mails[0].subject.includes('61')&&mails[0].subject.includes('nothing stopped'));
 }

 // 5f. Through durableAssessmentResearch: the stored buyer name is masked, E1-E3 evidence is untouched.
 {
  const job={id:'44444444-4444-4444-8444-444444444444',lease_id:'55555555-5555-4555-8555-555555555555'};
  const assessment={client_id:'66666666-6666-4666-8666-666666666666',answers:{tools:'Google Workspace, Practice Harbor',workflows:'Dana Rivera drafts client proposals and follow-ups'}};
  let saved=null,unreadable=false,asked=[];
  const call=async(path,method,body)=>{
   asked.push(path);
   if(path.endsWith('/rpc/spry_save_assessment_research')){saved=body.p_records;return '33333333-3333-4333-8333-333333333333';}
   if(path.includes('spry_contacts')){if(unreadable)throw new Error('database down');return [{name:'Dana Rivera'}];}
   return [];
  };
  mock({planner:planOf([{job:'Proposals',category:'client management',need:'proposals',candidates:['Practice Harbor']}]),lookup:()=>reply(jobReply('Proposals',{pick:'Practice Harbor',source_url:'https://practiceharbor.io/pricing'}))});
  const out=await durableAssessmentResearch({...PAID},call,assessment,job,NOW);
  validateEvidenceIndex(out.evidence);
  assert.ok(out.evidence.length>=1&&out.evidence.length<=15,'every evidence row intact');
  assert.ok(!saved.some(r=>r.product==='Practice Harbor'),'Live tool notes do not pollute E1-E3 snapshot records');
  assert.equal(out.live_tool_notes.length,1);
  assert.ok(out.live_tool_notes[0].includes('Practice Harbor (live-checked 2026-12-06'));
  assert.ok(asked.some(p=>p.includes('spry_contacts')&&p.includes(assessment.client_id)),'the buyer\'s own stored name is read');
  assert.ok(sent.length&&sent.every(s=>!/Dana|Rivera/.test(s.raw)),'stored name never sent');

  // An index-only tool the research model names (no scrape rule reads it) reaches E1-E3 and the saved snapshot.
  const booking={client_id:assessment.client_id,answers:{tools:'Instagram, Venmo',workflows:'Clients message to book sessions'}};
  mock({planner:planOf([{job:'Booking',category:'scheduling',need:'booking',candidates:['Calendly']}]),lookup:()=>reply(jobReply('Booking',{pick:'TrueCoach',compared:[{product:'Trainerize',price:'USD 25 a month',why:'also fits'}]}))});
  const later=Date.parse(VENDOR_PRICES.find(e=>e.product==='Calendly').checked_at)+86400000;
  const booked=await durableAssessmentResearch({...PAID},call,booking,job,later);
  const cal=booked.evidence.find(e=>e.product==='Calendly');
  assert.ok(cal&&cal.price_lines.length&&cal.buy_or_build&&cal.data_handling,'Calendly reaches the writer with price, verdict and data handling');
  assert.ok(saved.some(r=>r.product==='Calendly'),'and is in the saved snapshot');
  const live=await liveToolResearch({...PAID},booking.answers,NOW);
  assert.deepEqual([...live.named].sort(),['Calendly','Trainerize','TrueCoach'],'the pick, the candidates and the compared tools are all named');

  unreadable=true;
  mock({planner:planOf(jobsNamed(1))});
  const blind=await durableAssessmentResearch({...PAID},call,assessment,job,NOW);
  assert.deepEqual(blind.live_tool_notes,[]);
  assert.equal(sent.length,0,'no buyer text leaves when the name to remove cannot be read');
 }

 // 10. The model writes the search query for this buyer's trade; one that holds a name, email or phone never leaves.
 {
  const job=(job,query)=>({job,category:'software',need:'n',candidates:[],query});
  mock({planner:planOf([
   job('Scheduling','lawn care crew scheduling software for landscaping companies'),
   job('Estimates','estimate software Dana Rivera landscaping'),
   job('Invoices','landscaping invoicing owner@example.com'),
   job('Calls','landscaping call answering (415) 555-0134'),
  ])});
  const out=await liveToolResearch(PAID,{workflows:'Scheduling crews'},NOW,{buyerNames:['Dana Rivera']});
  assert.deepEqual(out.queries,['lawn care crew scheduling software for landscaping companies']);
  const looked=sent.filter(s=>s.ground);
  assert.equal(looked.length,4,'the job is still looked up, only its query is dropped');
  assert.ok(looked.some(s=>s.user.includes('Search for: lawn care crew scheduling software for landscaping companies')));
  assert.equal(looked.filter(s=>s.user.includes('Search for:')).length,1);
  assert.ok(looked.every(s=>!/Dana|Rivera|owner@|555-0134/.test(s.raw)));
  assert.match(sent.find(s=>!s.ground).raw,/naming the kind of business/,'the planner is asked for the query');
 }

 // 11. A pick made for the trade, or a plain statement that none was confirmed: for each of the eleven buyer types.
 for(const [n,buyer] of BUYERS.entries()){
  const answers=profileAnswers(profileById(buyer)),fitted=n%2===0;
  mock({planner:planOf(jobsNamed(2)),lookup:user=>{const j=/Job: (.*)/.exec(user)[1];return reply(jobReply(j,{pick:'Calendly',source_url:'https://calendly.com/pricing',trade_fit:fitted&&j==='job 1'}));}});
  const out=await liveToolResearch(PAID,answers,NOW);
  assert.equal(out.items.length,2,buyer);
  assert.equal(out.notes.includes(NO_TRADE_TOOL),!fitted,buyer+': '+(fitted?'a fitted tool is listed':'says none was confirmed'));
 }
 // A trade tool that may not be recommended does not count as one.
 {
  mock({planner:planOf(jobsNamed(1)),lookup:()=>reply(jobReply('job 0',{pick:'Lawnloft',source_url:'https://lawnloft-reviews.com/pricing',trade_fit:true}))});
  const out=await liveToolResearch(PAID,{workflows:'Mowing'},NOW);
  assert.equal(out.items[0].confirmed,false);
  assert.ok(out.notes.includes(NO_TRADE_TOOL));
 }
 // No claim either way when nothing was judged: the lookups failed, the model left the field out, or no model planned.
 {
  const answers={workflows:'Mowing'};
  for(const [planner,lookup] of [
   [planOf(jobsNamed(2)),()=>new Response('down',{status:503})],
   [planOf(jobsNamed(2)),user=>reply(jobReply(/Job: (.*)/.exec(user)[1]))],
   [()=>new Response('down',{status:503}),user=>reply(jobReply(/Job: (.*)/.exec(user)[1],{trade_fit:false}))],
  ]){
   mock({planner,lookup});
   const out=await liveToolResearch(PAID,{...answers,tools:'Taskwillow'},NOW);
   assert.ok(!out.notes.includes(NO_TRADE_TOOL));
  }
 }

 // 12. The one discovery search uses the model's query; with no model it falls back to the fixed one.
 {
  const searched=[];
  const call=async(path,method,body)=>{
   if(path.endsWith('/rpc/spry_save_assessment_research'))return '33333333-3333-4333-8333-333333333333';
   if(path.includes('spry_commercial_settings'))return [{research_enabled:true}];
   if(path.endsWith('/rpc/spry_reserve_assessment_provider'))return '66666666-6666-4666-8666-666666666666';
   if(path.endsWith('/rpc/spry_record_assessment_usage'))return true;
   return [];
  };
  const a={client_id:'11111111-1111-4111-8111-111111111111',answers:{workflows:'Scheduling lawn crews and drafting estimates'}};
  const job={id:'44444444-4444-4444-8444-444444444444',lease_id:'55555555-5555-4555-8555-555555555555'};
  job.reserved_microusd=0;
  const env={...PAID,SPRY_COMMERCIAL_ENABLED:'true',SPRY_BRAVE_KEY:'brave-mock'};
  const run=async planner=>{
   searched.length=0;
   mock({planner});
   const model=globalThis.fetch;
   globalThis.fetch=async(url,init)=>{
    if(String(url).includes('brave')){searched.push(new URL(url).searchParams.get('q'));return Response.json({web:{results:[]}});}
    return model(url,init);
   };
   await durableAssessmentResearch(env,call,a,job,NOW);
  };
  await run(planOf([{job:'Scheduling',category:'field service',need:'n',candidates:[],query:'scheduling software for landscaping companies'}]));
  assert.deepEqual(searched,['scheduling software for landscaping companies'],'one search, the model\'s own words');
  const {discoveryPlan}=await import('../server/assessment-research.mjs');
  const fixed=discoveryPlan(a.answers).query;
  assert.ok(fixed,'this buyer matches a fixed query');
  await run(()=>new Response('down',{status:503}));
  assert.deepEqual(searched,[fixed],'model down: the fixed query');
 }
}finally{
 globalThis.fetch=realFetch;
}
// A host that only contains the product's name is a third party until its page is judged.
for(const host of ['fitbooker.com','app.fitbooker.com','fitbooker.co.uk','fit-booker.io'])assert.equal(vendorOwnSite(host,'Fitbooker'),true,host);
for(const host of ['fitbooker.reviews.example.com','fitbooker-reviews.com','bestfitbooker.com','fitbooker.com.evil.io','fitbooker.github.io'])assert.equal(vendorOwnSite(host,'Fitbooker'),false,host);
assert.equal(vendorOwnSite('fieldroute.com','Field Route Pro'),false);assert.equal(vendorOwnSite('fieldroutepro.com','Field Route Pro'),true);
console.log('Live tool research tests passed: plan by model, every job, no cap, runaway alert only, names/emails/phones removed, fail closed, word-list fallback.');
