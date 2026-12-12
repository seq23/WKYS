// Tier 2 live vendor price & privacy research tests (100% deterministic offline with mocked fetch).
import assert from 'node:assert/strict';
import {
 MAX_LIVE_TOOLS,
 isIndexedTool,
 extractResearchTargets,
 validOfficialUrl,
 sanitizeText,
 parseLiveToolResponse,
 formatLiveToolNote,
 liveToolResearch
} from '../server/live-tool-research.mjs';
import {VENDOR_PRICES,QUOTE_ONLY_TOOLS,USAGE_BILLED_TOOLS} from '../server/vendor-prices.mjs';
import {keyFingerprint} from '../server/client-text-lanes.mjs';
import {durableAssessmentResearch,validateEvidenceIndex} from '../server/assessment-research.mjs';

const NOW=Date.parse('2026-12-06T18:00:00.000Z');
const TODAY='2026-12-06';
const TEST_KEY='AIzaSyTestPaidKeyForUnitTestsOnly123456';
// WKYS's billed Gemini key: the activation writes its fingerprint to SPRY_GEMINI_PAID_KEY_SHA256 (server/client-text-lanes.mjs).
const PAID={GEMINI_API_KEY:TEST_KEY,SPRY_GEMINI_PAID_KEY_SHA256:await keyFingerprint(TEST_KEY)};

// 1. Tier 1 index coverage: every VENDOR_PRICES row, every quote-only and usage-billed name, and the aliases are skipped.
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
for(const e of VENDOR_PRICES)assert.equal(isIndexedTool(e.product),true,'Tier 1 library row indexed: '+e.product);
for(const n of [...QUOTE_ONLY_TOOLS,...USAGE_BILLED_TOOLS])assert.equal(isIndexedTool(n),true,'quote-only or usage-billed name indexed: '+n);
assert.equal(isIndexedTool('ClickUp'),false);
assert.equal(isIndexedTool('Dubsado'),false);
assert.equal(isIndexedTool('Clio'),false);
assert.equal(isIndexedTool('HoneyBook'),true);

// 2. Unlisted tool detection + skipping already-indexed tools + 4-tool cap.
{
 const indexedOnly=extractResearchTargets({
  tools:'Google Workspace, Slack, QuickBooks Online, ChatGPT Business, Salesforce, ServiceTitan',
  software_environment:'Outlook, Excel, Podium, NetSuite',
  workflows:'Drafting client replies in Gmail and updating Salesforce deals',
  customer_notes:'Keep everything in Microsoft 365 and Power BI'
 });
 assert.deepEqual(indexedOnly,{tools:[],intents:[],total:0},'Indexed-only stack produces zero Tier 2 targets');

 const mixed=extractResearchTargets({
  tools:'We use ClickUp, Google Workspace, Dubsado, Slack, and Gusto for payroll',
  software_environment:'QuickBooks Online, PandaDoc',
  workflows:'Track legal matters in Clio and send agreements via DocuSign',
  customer_notes:'Also evaluating Basecamp'
 });
 assert.equal(mixed.tools.length,MAX_LIVE_TOOLS,'Bounded to at most 4 unlisted tools');
 assert.deepEqual(mixed.tools,['ClickUp','Dubsado','Gusto','PandaDoc']);
 assert.ok(!mixed.tools.some(isIndexedTool),'No indexed tool enters Tier 2');

 // Software recommendation intent detection for uncovered workflow
 const rec=extractResearchTargets({
  tools:'Google Workspace and Slack',
  workflows:'Managing leases and tenant maintenance requests',
  customer_notes:'Please recommend software for property management and electronic signature contracts.'
 });
 assert.deepEqual(rec.tools,[]);
 assert.deepEqual(rec.intents,['property management software','electronic signature and contract software']);
 assert.equal(rec.total,2);
}

// 3. Privacy boundary: no raw PII, client names, emails, phones, SSNs, or secrets leave the server.
{
 const dirtyAnswers={
  tools:'ClickUp, email john.doe@acmelaw.com, phone (555) 867-5309, key sk-proj-99887766554433221100',
  software_environment:'Dubsado, https://internal.acmelaw.local/secret?token=abc123',
  workflows:'Prepare engagement letter in Clio for client Sarah Jenkins (SSN 123-45-6789) billing $4,500',
  customer_notes:'Recommend software for legal practice management. Private note about patient Bob Smith at bob@private.org.'
 };
 const targets=extractResearchTargets(dirtyAnswers);
 const serialized=JSON.stringify(targets);
 assert.ok(targets.tools.includes('ClickUp'));
 assert.ok(targets.tools.includes('Dubsado'));
 assert.ok(targets.tools.includes('Clio'));
 assert.ok(targets.intents.includes('legal practice management software'));
 for(const forbidden of [
  'john.doe','acmelaw','555','867','5309','sk-proj','internal.acmelaw','token=abc',
  'Sarah','Jenkins','123-45-6789','4,500','Bob','Smith','bob@private'
 ]){
  assert.ok(!serialized.includes(forbidden),'PII/secret must never enter research targets: '+forbidden);
 }
}

// 4. URL and XSS / markup validation.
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

 assert.equal(sanitizeText('<b>ClickUp</b><script>alert(1)</script>\u0000\u200b Pro',80),'ClickUp Pro');

 const parsed=parseLiveToolResponse(JSON.stringify([
  {
   product:'<b>ClickUp</b>',
   official_url:'https://clickup.com/pricing',
   pricing_summary:'Unlimited $7/user/month, Business $12/user/month billed annually<script>evil()</script>',
   is_estimate:false,
   privacy_default:'Commercial workspaces do not train third-party AI models by default\u0007',
   checked_date:'1999-01-01'
  },
  {
   product:'BadUrlTool',
   official_url:'http://insecure.com/pricing',
   pricing_summary:'$10/month',
   is_estimate:false,
   privacy_default:'Does not train'
  },
  {
   product:'BadEstimateType',
   official_url:'https://good.com/pricing',
   pricing_summary:'$10/month',
   is_estimate:'no',
   privacy_default:'Does not train'
  },
  {
   product:'<script>alert(1)</script>',
   official_url:'https://xss.com/pricing',
   pricing_summary:'$10/month',
   is_estimate:false,
   privacy_default:'Does not train'
  },
  {
   product:'ClickUp', // duplicate product ignored
   official_url:'https://clickup.com/other',
   pricing_summary:'$99/month',
   is_estimate:false,
   privacy_default:'Duplicate'
  }
 ]),TODAY);

 assert.equal(parsed.length,1);
 assert.deepEqual(parsed[0],{
  product:'ClickUp',
  official_url:'https://clickup.com/pricing',
  pricing_summary:'Unlimited $7/user/month, Business $12/user/month billed annually',
  is_estimate:false,
  privacy_default:'Commercial workspaces do not train third-party AI models by default',
  checked_date:TODAY
 });
 const note=formatLiveToolNote(parsed[0]);
 assert.ok(note.includes('ClickUp (live-checked 2026-12-06, public pricing'));
 assert.ok(note.includes('https://clickup.com/pricing'));
 assert.ok(!/[<>]/.test(note));
}

// 5. Mocked fetch tests: Gemini grounded request, fail-closed behaviors, and durableAssessmentResearch wiring.
const realFetch=globalThis.fetch;
try{
 // 5a. No key -> fail closed, 0 fetch calls
 {
  let calls=0;
  globalThis.fetch=async()=>{calls++;throw new Error('fetch should not be called');};
  const r1=await liveToolResearch({},{tools:'ClickUp, Dubsado'},NOW);
  assert.equal(calls,0);
  assert.deepEqual(r1.items,[]);
  assert.deepEqual(r1.notes,[]);

  // Disabled via env flag -> fail closed, 0 fetch calls
  const r2=await liveToolResearch({...PAID,SPRY_LIVE_TOOL_RESEARCH:'false'},{tools:'ClickUp'},NOW);
  assert.equal(calls,0);
  assert.deepEqual(r2.items,[]);

  // Indexed-only tools -> 0 fetch calls even with key
  const r3=await liveToolResearch({...PAID},{tools:'Google Workspace, Slack, Salesforce'},NOW);
  assert.equal(calls,0);
  assert.deepEqual(r3.items,[]);

  // private-data-routes: tool names from a client's intake never reach a Gemini key that is not WKYS's billed key
  // (a free-tier pool key, or no fingerprint recorded): 0 fetch calls, empty result.
  for(const env of [{GEMINI_API_KEY:TEST_KEY},{GEMINI_API_KEY:'AIzaSyFreeTierPoolKeySimulated12345678',SPRY_GEMINI_PAID_KEY_SHA256:PAID.SPRY_GEMINI_PAID_KEY_SHA256}]){
   const r4=await liveToolResearch(env,{tools:'ClickUp, Dubsado'},NOW);
   assert.equal(calls,0,'no request reaches a non-billed Gemini key');
   assert.deepEqual(r4.items,[]);
  }
 }

 // 5b. Valid grounded Gemini response (with markdown fence + thought part + privacy verification)
 {
  let calls=0,capturedUrl='',capturedHeaders=null,capturedBody=null;
  globalThis.fetch=async(url,opts)=>{
   calls++;
   capturedUrl=String(url);
   capturedHeaders=opts.headers;
   capturedBody=JSON.parse(opts.body);
   return new Response(JSON.stringify({
    candidates:[{
     finishReason:'STOP',
     content:{
      parts:[
       {thought:true,text:'Internal search reasoning'},
       {text:'```json\n'+JSON.stringify([
        {
         product:'ClickUp',
         official_url:'https://clickup.com/pricing',
         pricing_summary:'Unlimited $7/user/month, Business $12/user/month billed annually',
         is_estimate:false,
         privacy_default:'Workspace data is not used to train third-party AI models by default',
         checked_date:TODAY
        },
        {
         product:'Clio',
         official_url:'https://www.clio.com/pricing/',
         pricing_summary:'EasyStart $49/user/month, Essentials $89/user/month billed annually',
         is_estimate:false,
         privacy_default:'Commercial legal workspaces isolate tenant data and exclude it from public model training',
         checked_date:TODAY
        }
       ])+'\n```'}
      ]
     }
    }]
   }),{status:200,headers:{'Content-Type':'application/json'}});
  };

  const res=await liveToolResearch({...PAID},{
   tools:'ClickUp, Google Workspace, email jane@clientfirm.com',
   workflows:'Track client Sarah Jenkins case in Clio for $5,000 retainer'
  },NOW);

  assert.equal(calls,1,'Exactly 1 Gemini request per Blueprint');
  assert.ok(capturedUrl.startsWith('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'));
  assert.ok(!capturedUrl.includes(TEST_KEY),'API key must never be in URL');
  assert.equal(capturedHeaders['x-goog-api-key'],TEST_KEY);
  assert.deepEqual(capturedBody.tools,[{google_search:{}}],'Must enable Google Search grounding');
  const promptStr=JSON.stringify(capturedBody);
  assert.ok(promptStr.includes('ClickUp')&&promptStr.includes('Clio'));
  assert.ok(!promptStr.includes('jane@clientfirm.com')&&!promptStr.includes('Sarah Jenkins')&&!promptStr.includes('5,000'),'No PII sent to Gemini');
  assert.equal(res.items.length,2);
  assert.equal(res.notes.length,2);
  assert.ok(res.notes[0].includes('live-checked 2026-12-06'));
  assert.ok(res.notes[1].includes('https://www.clio.com/pricing/'));
 }

 // 5c. Fail closed on Gemini 429 free_tier refusal, 500 error, network failure, and bad JSON
 for(const mock of [
  async()=>new Response(JSON.stringify({error:{code:429,message:'Quota exceeded for generate_content_free_tier_requests'}}),{status:429}),
  async()=>new Response('Internal Server Error',{status:500}),
  async()=>{throw new TypeError('network down');},
  async()=>new Response(JSON.stringify({candidates:[{content:{parts:[{text:'not valid json at all'}]}}]}),{status:200})
 ]){
  globalThis.fetch=mock;
  const r=await liveToolResearch({...PAID},{tools:'ClickUp'},NOW);
  assert.deepEqual(r.items,[]);
  assert.deepEqual(r.notes,[]);
 }

 // 5d. Integration with durableAssessmentResearch: live_tool_notes returned while E1-E3 evidence stays intact
 {
  globalThis.fetch=async()=>new Response(JSON.stringify({
   candidates:[{
    finishReason:'STOP',
    content:{
     parts:[{text:JSON.stringify([{
      product:'Dubsado',
      official_url:'https://www.dubsado.com/pricing',
      pricing_summary:'Starter $20/month, Premier $40/month billed annually',
      is_estimate:false,
      privacy_default:'Check Dubsado privacy settings; commercial client records are isolated per workspace',
      checked_date:TODAY
     }])}]
    }
   }]
  }),{status:200,headers:{'Content-Type':'application/json'}});

  let saved=null;
  const call=async(path,method,body)=>{
   if(path.endsWith('/rpc/spry_save_assessment_research')){saved=body.p_records;return '33333333-3333-4333-8333-333333333333';}
   return [];
  };
  const out=await durableAssessmentResearch(
   {...PAID},
   call,
   {answers:{tools:'Google Workspace, Dubsado',workflows:'Drafting client proposals and follow-ups'}},
   {id:'44444444-4444-4444-8444-444444444444',lease_id:'55555555-5555-4555-8555-555555555555'},
   NOW
  );
  validateEvidenceIndex(out.evidence);
  assert.ok(out.evidence.length>=1&&out.evidence.length<=3,'E1-E3 evidence intact');
  assert.ok(!saved.some(r=>r.product==='Dubsado'),'Live tool notes do not pollute E1-E3 snapshot records');
  assert.equal(out.live_tool_notes.length,1);
  assert.ok(out.live_tool_notes[0].includes('Dubsado (live-checked 2026-12-06'));
 }
}finally{
 globalThis.fetch=realFetch;
}

console.log('Tier 2 live tool research tests passed: unlisted detection, Tier 1 skip, PII boundary, URL/XSS validation, Gemini grounding, fail-closed, and durableAssessmentResearch wiring.');
