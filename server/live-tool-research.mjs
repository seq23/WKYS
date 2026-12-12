// Tier 2 live vendor price & privacy research via paid Gemini API with Google Search grounding.
// Tier 1 (VENDOR_PRICES + QUOTE_ONLY_TOOLS + USAGE_BILLED_TOOLS) handles our 53 indexed tools at zero cost and latency.
// Tier 2 runs only for unlisted customer tools or explicit software-recommendation intents,
// sends ONLY sanitized tool names or allowlisted category phrases (never raw customer text/PII),
// and fails closed (empty result) when GEMINI_API_KEY is not WKYS's billed key (server/client-text-lanes.mjs)
// or any error occurs.
import {remote} from './funnel.mjs';
import {assertClientTextRoute} from './client-text-lanes.mjs';
import {VENDOR_PRICES,QUOTE_ONLY_TOOLS,USAGE_BILLED_TOOLS} from './vendor-prices.mjs';

export const MAX_LIVE_TOOLS=4;
export const DEFAULT_LIVE_RESEARCH_MODEL='gemini-2.5-flash';
const LIVE_TIMEOUT_MS=20000;

const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9.+ ]+/g,' ').replace(/\s+/g,' ').trim();

// Build Tier 1 indexed tool set from VENDOR_PRICES + the quote-only and usage-billed names + common aliases.
const INDEXED_ALIASES=[
 'chatgpt','claude','openai','anthropic','perplexity','copilot','github','cursor','fathom','fireflies',
 'microsoft 365','office 365','m365','o365','outlook','excel','word','powerpoint','teams','sharepoint','onedrive',
 'google workspace','gmail','google sheets','google docs','google drive','google calendar','google meet','looker studio',
 'slack','notion','airtable','asana','monday','monday.com','linear','jira','atlassian',
 'hubspot','pipedrive','apollo','apollo.io','klaviyo','beehiiv','circle','circle.so',
 'zendesk','intercom','freshdesk','freshworks','gorgias',
 'quickbooks','quickbooks online','qbo','xero','dext','bill','bill.com',
 'jobber','housecall pro','ringcentral',
 'zapier','make','make.com','n8n','power automate','power platform',
 'power bi','coupler','coupler.io','supermetrics',
 'salesforce','einstein','agentforce','servicetitan','podium','shopify','shopify plus','loop returns',
 'servicenow','now assist','netsuite','workday','sap','sap erp','gong','workato','tray','tray.io',
 'fivetran','snowflake','bigquery','azure openai','aws bedrock','anthropic api','openai api'
];

const INDEXED_SET=(()=>{
 const set=new Set(INDEXED_ALIASES.map(norm));
 for(const e of VENDOR_PRICES){
  const n=norm(e.product);
  set.add(n);
  set.add(n.replace(/\s+(?:business|pro|plus|team|online|copilot|enterprise)$/,'').trim());
 }
 for(const name of [...QUOTE_ONLY_TOOLS,...USAGE_BILLED_TOOLS])set.add(norm(name));
 return set;
})();

export function isIndexedTool(name){
 const n=norm(name);
 if(!n)return false;
 if(INDEXED_SET.has(n))return true;
 const stripped=n.replace(/\s+(?:crm|erp|ai|pro|plus|team|business|enterprise|online|cloud|app|suite|platform|software|desktop|free|paid)$/,'').trim();
 return !!stripped&&INDEXED_SET.has(stripped);
}

// Generic non-tool nouns/phrases that must never be researched as a vendor.
const GENERIC_WORDS=new Set([
 'email','emails','mail','inbox','spreadsheet','spreadsheets','sheet','sheets','calendar','calendars',
 'phone','phones','mobile','laptop','desktop','computer','mac','macos','windows','pc','iphone','ipad','android','ios',
 'browser','chrome','safari','firefox','edge','pdf','pdfs','csv','csvs','doc','docs','document','documents',
 'note','notes','chat','messaging','meeting','meetings','call','calls','video','voice','sms','text',
 'task','tasks','project','projects','report','reports','reporting','dashboard','dashboards','portal','portals',
 'invoice','invoices','invoicing','billing','accounting','bookkeeping','payroll','finance','tax','taxes','receipts',
 'crm','erp','hr','it','ai','api','apis','web','app','apps','software','tool','tools','system','systems',
 'platform','platforms','suite','plan','plans','subscription','subscriptions','license','licenses',
 'free','paid','monthly','annual','custom','internal','legacy','manual','paper','pen','none','other','various','etc',
 'database','databases','server','servers','cloud','website','websites','store','shop','inventory','shipping',
 'workflow','workflows','automation','automations','integration','integrations','connector','connectors',
 'data','file','files','folder','folders','drive','storage','backup','security','privacy','compliance',
 'client','clients','customer','customers','vendor','vendors','team','staff','office','home','personal','business',
 'key','keys','api key','password','token','secret','account','accounts','admin','user','users','member','members'
]);

// Known non-indexed SaaS products we can safely recognize even inside prose (workflows / customer_notes).
const KNOWN_UNLISTED_SAAS=new Set([
 'clickup','trello','basecamp','smartsheet','wrike','coda','confluence','miro','figma','canva','loom',
 'docusign','pandadoc','hellosign','dropbox sign','signwell','adobe sign','acrobat',
 'calendly','acuity','savvycal','cal.com','chili piper',
 'honeybook','dubsado','17hats','bonsai','ignition','karbon','taxdome','canopy',
 'freshbooks','wave','sage','sage intacct','gusto','rippling','bamboohr','deel','adp','paychex','expensify','ramp','brex','divvy','mercury','relay',
 'stripe','square','toast','clover','lightspeed','mindbody','vagaro','zenoti','janeapp','simplepractice','athenahealth','dentrix','epic','drchrono',
 'clio','mycase','smokeball','practicepanther','filevine','netdocuments','imanage',
 'appfolio','buildium','yardi','realpage','entrata','procore','buildertrend','coconstruct','fieldwire','planGrid','plangrid',
 'cin7','katana','fishbowl','shipstation','shipbob','easypost','aftership','woocommerce','bigcommerce','magento','webflow','squarespace','wix',
 'mailchimp','activecampaign','convertkit','kit','constant contact','brevo','sendgrid','postmark','mailgun','customer.io',
 'zoho','zoho crm','zoho books','close','copper','attio','folk','affinity','keap','gohighlevel','highlevel','follow up boss','kvcore','lofty','dotloop','skyslope',
 'help scout','front','crisp','tidio','kustomer','gladly','dialpad','aircall','openphone','nextiva','vonage','twilio','zoom','zoominfo','clay','instantly','smartlead','outreach','salesloft',
 'bullhorn','greenhouse','lever','ashby','workable','jobadder','loxo','crelate',
 'tableau','metabase','mode','sigma','domo','looker','airbyte','dbt','segment','mixpanel','amplitude','posthog','hotjar',
 'dropbox','box','sharefile','egnyte','typeform','jotform','tally','surveymonkey','fillout',
 'retool','bubble','glide','softr','webflow','vercel','netlify','render','railway','heroku','datadog','sentry','vanta','drata','carta','odoo','kajabi','teachable','thinkific','skool','patreon','substack'
]);

// Allowlisted sanitized workflow-category intents for software recommendation requests.
const RECOMMENDATION_INTENTS=[
 {rx:/\b(?:legal|law firm|attorney|matter management|case management)\b/i,intent:'legal practice management software'},
 {rx:/\b(?:medical|clinic|patient|therapy|therapist|dental|ehr|emr|hipaa)\b/i,intent:'medical or therapy practice EHR software'},
 {rx:/\b(?:property management|landlord|tenant|lease|rental|hoa)\b/i,intent:'property management software'},
 {rx:/\b(?:construction|contractor|jobsite|subcontractor|rfi|blueprint takeoff)\b/i,intent:'construction project management software'},
 {rx:/\b(?:field service|dispatch|technician|hvac|plumbing|electrical|home service)\b/i,intent:'field service dispatch and scheduling software'},
 {rx:/\b(?:inventory|warehouse|wms|fulfillment|shipping|3pl|ecommerce|e-commerce)\b/i,intent:'ecommerce inventory and shipping software'},
 {rx:/\b(?:recruiting|applicant|ats|hiring|candidate|talent)\b/i,intent:'recruiting and applicant tracking software'},
 {rx:/\b(?:payroll|hr|human resources|benefits|onboarding employees|pto)\b/i,intent:'HR and payroll software'},
 {rx:/\b(?:e-?sign|esignature|electronic signature|contract|proposal)\b/i,intent:'electronic signature and contract software'},
 {rx:/\b(?:client portal|client onboarding|retainer|freelance)\b/i,intent:'client portal and onboarding software'},
 {rx:/\b(?:scheduling|appointment|booking|calendar booking)\b/i,intent:'appointment scheduling software'},
 {rx:/\b(?:accounting|bookkeeping|expense|ap\/ar|accounts payable|invoicing)\b/i,intent:'accounting and expense management software'},
 {rx:/\b(?:newsletter|email marketing|drip campaign|marketing automation)\b/i,intent:'email marketing and newsletter software'},
 {rx:/\b(?:bi\b|business intelligence|analytics|reporting dashboard|data warehouse)\b/i,intent:'business intelligence and analytics software'},
 {rx:/\b(?:helpdesk|help desk|support ticket|shared inbox|customer support)\b/i,intent:'customer support and shared inbox software'},
 {rx:/\b(?:crm|sales pipeline|lead tracking|deal tracking)\b/i,intent:'CRM and sales pipeline software'},
 {rx:/\b(?:project management|task management|kanban|sprint)\b/i,intent:'project and task management software'},
 {rx:/\b(?:workflow automation|automate|integration|connect apps)\b/i,intent:'workflow automation software'}
];

const RECOMMEND_TRIGGER=/\b(?:recommend|find|suggest|choose|pick|compare|best|looking for|need a|need an|evaluate|replace|alternative to|switch from|what software|which software|what tool|which tool)\b/i;

function stripPii(text){
 if(typeof text!=='string')return '';
 return text
  // Secrets / API keys / tokens
  .replace(/\b(?:sk|pk|rk|ghp|gho|glpat|xoxb|xoxp|AKIA|AIza)[A-Za-z0-9._-]{8,}\b/g,' ')
  .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,' ')
  .replace(/\b[a-f0-9]{24,}\b/gi,' ')
  // Emails & URLs
  .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,' ')
  .replace(/https?:\/\/\S+/gi,' ')
  // SSNs, phone numbers, long numeric IDs, currency amounts
  .replace(/\b\d{3}-\d{2}-\d{4}\b/g,' ')
  .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g,' ')
  .replace(/\b\d{6,}\b/g,' ')
  .replace(/[$€£¥]\s*\d[\d,.]*/g,' ');
}

function cleanCandidate(raw){
 let s=String(raw||'').replace(/[<>\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
 // Strip leading filler phrases
 s=s.replace(/^(?:we\s+(?:use|run|have|are\s+using|currently\s+use)|currently\s+(?:using|on|in)|using|our|the|my|a|an|mainly|mostly|also|some|like|such\s+as|including|moving\s+to|migrating\s+(?:from|to)|replacing|switching\s+(?:from|to)|trying|testing|paid|free)\s+/i,'');
 // Repeat once for chained fillers like "we currently use ..."
 s=s.replace(/^(?:we\s+(?:use|run|have)|currently\s+(?:using|on)|using|our|the|my|a|an|mainly|mostly|also|like|such\s+as|including)\s+/i,'');
 // Strip trailing usage clauses ("Gusto for payroll", "ClickUp to track tasks", "Clio (legacy)")
 s=s.replace(/\s+(?:for|to|in|on|with|at|as|which|that|where)\b.*$/i,'');
 s=s.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.+]+$/g,'').trim();
 return s;
}

function validToolToken(s){
 if(!s||s.length<2||s.length>40)return false;
 if(!/^[A-Za-z][A-Za-z0-9.+& -]{1,39}$/.test(s))return false;
 const words=s.split(/\s+/);
 if(words.length>3)return false;
 const n=norm(s);
 if(!n||GENERIC_WORDS.has(n))return false;
 if(words.every(w=>GENERIC_WORDS.has(w.toLowerCase())))return false;
 // Reject purely numeric/date-like or sentence fragments with common verbs
 if(/\b(?:is|are|was|were|have|has|had|want|need|would|could|should|will|can|not|no|yes|every|each|all|about|from|into|over|under|between)\b/i.test(s))return false;
 return true;
}

function isCamelOrDomainTool(s){
 return /\.[a-z]{2,4}$/i.test(s)||/[a-z][A-Z]/.test(s);
}

export function extractResearchTargets(answers={}){
 const tools=[],seen=new Set();
 const addTool=candidate=>{
  if(tools.length>=MAX_LIVE_TOOLS)return;
  const cleaned=cleanCandidate(candidate);
  if(!validToolToken(cleaned)||isIndexedTool(cleaned))return;
  const key=norm(cleaned);
  if(seen.has(key))return;
  seen.add(key);
  tools.push(cleaned);
 };

 // 1. Structured tool lists: `tools` and `software_environment`
 for(const field of ['tools','software_environment']){
  const sanitized=stripPii(answers?.[field]);
  if(!sanitized)continue;
  for(const chunk of sanitized.split(/[,;\n/|•()]+|\s+(?:and|&|plus)\s+|\s+-\s+/i)){
   addTool(chunk);
  }
 }

 // 2. Prose fields: `workflows` and `customer_notes` — strict extraction only (known SaaS, CamelCase, or .io/.ai/.so/.app/.com domains)
 const prose=[stripPii(answers?.workflows),stripPii(answers?.customer_notes)].filter(Boolean).join('\n');
 if(prose&&tools.length<MAX_LIVE_TOOLS){
  // Check multi-word and single-word known unlisted SaaS products
  for(const known of KNOWN_UNLISTED_SAAS){
   if(tools.length>=MAX_LIVE_TOOLS)break;
   const rx=new RegExp('(?<![A-Za-z0-9])'+known.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![A-Za-z0-9])','i');
   const m=rx.exec(prose);
   if(m)addTool(m[0]);
  }
  // Check CamelCase or SaaS-domain tokens (e.g. "ClickUp", "PandaDoc", "Cal.com", "Linear.app")
  for(const m of prose.matchAll(/\b([A-Za-z][A-Za-z0-9]*(?:[A-Z][a-z0-9]+|\.(?:io|ai|so|app|com|co|hq)))\b/g)){
   if(tools.length>=MAX_LIVE_TOOLS)break;
   const tok=m[1];
   if(isCamelOrDomainTool(tok))addTool(tok);
  }
 }

 // 3. Explicit software recommendation / discovery intents (bounded allowlisted category strings only)
 const intents=[],seenIntents=new Set();
 const intentSource=[stripPii(answers?.tools),stripPii(answers?.software_environment),stripPii(answers?.workflows),stripPii(answers?.customer_notes)].filter(Boolean).join('\n');
 if(intentSource&&RECOMMEND_TRIGGER.test(intentSource)){
  for(const {rx,intent} of RECOMMENDATION_INTENTS){
   if(tools.length+intents.length>=MAX_LIVE_TOOLS)break;
   if(rx.test(intentSource)&&!seenIntents.has(intent)){
    seenIntents.add(intent);
    intents.push(intent);
   }
  }
 }

 return {tools,intents,total:tools.length+intents.length};
}

export function sanitizeText(raw,maxLen=300){
 if(typeof raw!=='string')return '';
 const cleaned=raw
  .replace(/<script[\s\S]*?<\/script>/gi,' ')
  .replace(/<style[\s\S]*?<\/style>/gi,' ')
  .replace(/<[^>]*>/g,' ')
  .replace(/[<>]/g,' ')
  .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u2028\u2029]/gu,' ')
  .replace(/\s+/g,' ')
  .trim();
 return cleaned.slice(0,maxLen).trim();
}

export function validOfficialUrl(raw){
 if(typeof raw!=='string')return null;
 const s=raw.trim();
 if(s.length<12||s.length>2048||/[\\\s\u0000-\u001f<>]/u.test(s)||!/^https:\/\//i.test(s))return null;
 const authority=s.slice(8).split(/[/?#]/,1)[0];
 if(!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(authority))return null;
 if(authority.split('.').some(x=>x.length>63||/^xn--/i.test(x)))return null;
 if(/(?:^|\.)(?:localhost|local|internal|test|invalid|example|onion|lan|home|arpa)$/i.test(authority))return null;
 let u;
 try{u=new URL(s);}catch{return null;}
 if(u.protocol!=='https:'||u.hostname!==authority.toLowerCase()||u.username||u.password||u.port)return null;
 return u.href;
}

function extractJsonArray(raw){
 if(typeof raw!=='string')return null;
 let text=raw.trim();
 const fence=/^```(?:json)?[ \t]*\n([\s\S]*?)\n```[ \t]*$/i.exec(text);
 if(fence)text=fence[1].trim();
 try{const v=JSON.parse(text);if(Array.isArray(v))return v;}catch{}
 const start=text.indexOf('['),end=text.lastIndexOf(']');
 if(start!==-1&&end>start){
  try{const v=JSON.parse(text.slice(start,end+1));if(Array.isArray(v))return v;}catch{}
 }
 return null;
}

export function parseLiveToolResponse(rawText,checkedDate){
 const arr=extractJsonArray(rawText);
 if(!Array.isArray(arr))return [];
 const out=[],seen=new Set();
 for(const item of arr){
  if(out.length>=MAX_LIVE_TOOLS)break;
  if(!item||typeof item!=='object'||Array.isArray(item))continue;
  if(typeof item.is_estimate!=='boolean')continue;
  const product=sanitizeText(item.product,80);
  const official_url=validOfficialUrl(item.official_url);
  const pricing_summary=sanitizeText(item.pricing_summary,300);
  const privacy_default=sanitizeText(item.privacy_default,300);
  if(product.length<2||!official_url||pricing_summary.length<3||privacy_default.length<3)continue;
  if(/javascript:/i.test(pricing_summary)||/javascript:/i.test(privacy_default))continue;
  const key=norm(product);
  if(!key||seen.has(key))continue;
  seen.add(key);
  out.push({product,official_url,pricing_summary,is_estimate:item.is_estimate,privacy_default,checked_date:checkedDate});
 }
 return out;
}

export function formatLiveToolNote(item){
 const kind=item.is_estimate?'planning estimate — confirm vendor quote':'public pricing — confirm plan before buying';
 return `${item.product} (live-checked ${item.checked_date}, ${kind}; ${item.official_url}): Pricing: ${item.pricing_summary}. Privacy default: ${item.privacy_default}.`;
}

export async function liveToolResearch(env,answers,now=Date.now()){
 const today=new Date(now).toISOString().slice(0,10);
 const empty=(targets={tools:[],intents:[],total:0})=>({items:[],notes:[],checked_date:today,targets});
 if(!env||env.SPRY_LIVE_TOOL_RESEARCH==='false')return empty();
 const key=typeof env.GEMINI_API_KEY==='string'?env.GEMINI_API_KEY.trim():'';
 if(key.length<20)return empty();
 const targets=extractResearchTargets(answers);
 if(targets.total===0)return empty(targets);
 // Tool names come from the client's intake: only WKYS's billed Gemini key may carry them.
 try{await assertClientTextRoute({provider:'gemini',key},env);}catch{return empty(targets);}

 const model=typeof env.SPRY_LIVE_RESEARCH_MODEL==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{1,119}$/.test(env.SPRY_LIVE_RESEARCH_MODEL.trim())
  ?env.SPRY_LIVE_RESEARCH_MODEL.trim():DEFAULT_LIVE_RESEARCH_MODEL;

 const systemText=[
  'You are a software pricing and data-privacy researcher.',
  'Use Google Search to verify official current USD pricing and default AI/model-training data privacy policies on each vendor\'s official website.',
  'Return ONLY a valid JSON array (no markdown fences, no commentary) of at most '+MAX_LIVE_TOOLS+' objects with exact keys:',
  '[{"product":"string","official_url":"https://...","pricing_summary":"concise USD pricing from the page, or quote only when the vendor publishes no price","is_estimate":false,"privacy_default":"concise default data-training/privacy policy","checked_date":"'+today+'"}]',
  'Rules: official_url must be the vendor\'s official https:// pricing or product page; set is_estimate=true if the vendor requires a custom quote or has no single public list price; never include HTML, markdown, or unverified claims.'
 ].join(' ');

 const userParts=[];
 if(targets.tools.length)userParts.push('Research official pricing and default data-training privacy policy for these tools: '+targets.tools.join(', ')+'.');
 if(targets.intents.length)userParts.push('Recommend and research 1-2 leading official business tools for: '+targets.intents.join('; ')+'.');
 userParts.push('Today is '+today+'. Return at most '+MAX_LIVE_TOOLS+' total items as a JSON array.');

 try{
  const data=await remote(
   'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',
   {
    method:'POST',
    headers:{'x-goog-api-key':key,'Content-Type':'application/json'},
    body:JSON.stringify({
     systemInstruction:{parts:[{text:systemText}]},
     contents:[{role:'user',parts:[{text:userParts.join(' ')}]}],
     tools:[{google_search:{}}],
     generationConfig:{maxOutputTokens:2048,temperature:0.1}
    })
   },
   LIVE_TIMEOUT_MS
  );
  const parts=data?.candidates?.[0]?.content?.parts;
  const text=Array.isArray(parts)?parts.filter(p=>typeof p?.text==='string'&&p.thought!==true).map(p=>p.text).join(''):'';
  const items=parseLiveToolResponse(text,today);
  return {items,notes:items.map(formatLiveToolNote),checked_date:today,targets};
 }catch{
  // Fail closed: live research is supplemental and must never break Blueprint generation.
  return empty(targets);
 }
}
