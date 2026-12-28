// Bounded public-vendor research. Customer free text is never used as a URL or sent to a search or page-reading provider:
// what leaves is a search query a model wrote from the masked intake (names, emails and phones removed, on the billed
// lane), or one of the fixed intent phrases when no model answered.
import {rest,need,rpc,uuid,HttpError} from './funnel.mjs';
import {catalog,hash,researchOne,config} from './commercial.mjs';
import {intakeFacts} from './assessment-structure.mjs';
import {meteredRemote} from './assessment-metering.mjs';
import {AssessmentJobError} from './assessment-jobs.mjs';
import {LISTABLE,listEntry,priceListEvidence,verdictOf,dataHandlingOf,otherNamesOf,fresh as listFresh,PRICE_LIST_MAX_AGE_MS,LEFT_OUT} from './vendor-prices.mjs';
import {soloBuyer} from './buyer-voice.mjs';
import {liveToolResearch,liveNotes} from './live-tool-research.mjs';
import {liveCheckIdentity,withLiveTools,vendorPageQueue,checkVendorPages} from './live-tool-evidence.mjs';
import {alertResearchRunaway} from './concierge-alert.mjs';
import {readPrices,readPriceLines,isReadPriceLine} from './price-reader.mjs';
import {readToolNames} from './tool-name-reader.mjs';
import {parseCostField,pricedItems} from './assessment-financial.mjs';
// vendors: every tool the plan needs gets a priced row (several priced tools are fine, her ruling); the ceiling is one per
// workflow (WORKFLOW_MAX). live: the paid page reads per order stay at three; the rest come from the dated price list.
export const limits=Object.freeze({vendors:15,live:3,rows:60,ageMs:7*86400000,excerptChars:1200,priceLines:6,capabilityLines:6,liveSearchCalls:1,liveScrapeCalls:3});
const aliases={'ChatGPT Plus':/\bchatgpt\s+plus\b/i,'ChatGPT Business':/\bchatgpt(?:\s+(?:business|team|enterprise))?\b(?!\s+plus\b)/i,'Claude Pro':/\bclaude\s+pro\b/i,'Claude Team':/\bclaude(?:\s+(?:team|enterprise))?\b(?!\s+pro\b)/i,'AWS Bedrock':/\b(?:aws|amazon)\s+bedrock\b/i,'GitHub Copilot':/\bgithub\s*copilot\b/i,'GitHub Enterprise':/\bgithub\s+enterprise\b/i,'Microsoft 365 Copilot':/\b(?:microsoft\s*365\s*copilot|m365\s*copilot|(?<!(?:github|zendesk|freddy\s+ai)\s+)copilot)\b/i,'Microsoft 365':/\b(microsoft\s*365|office\s*365|m365|o365|outlook|sharepoint|teams)\b/i,'Perplexity Pro':/\bperplexity\b/i,'Cursor':/\bcursor\b/i,'Fathom':/\bfathom\b/i,'Fireflies.ai':/\bfireflies\b/i,'OpenAI':/\bopenai\b/i,'Anthropic':/\banthropic\b/i,'Supabase':/\bsupabase\b/i,'Cloudflare':/\bcloudflare\b/i,'Resend':/\bresend\b/i,'Zapier':/\bzapier\b/i,'Make':/\bmake\.com\b/i,'n8n':/\bn8n\b/i,'Notion':/\bnotion\b/i,'Slack':/\bslack\b/i,'Google Workspace':/\b(google workspace|google sheets|gmail|google docs)\b/i,'Airtable':/\bairtable\b/i,'Monday.com':/\bmonday\.com\b/i,'Linear':/\blinear\b/i,'Jira Service Management':/\bjira\s+service\s+management\b/i,'Jira':/\bjira\b(?!\s+service\s+management\b)/i,'Confluence':/\bconfluence\b/i,'Adobe Acrobat':/\badobe\s+acrobat\b/i,'Okta':/\bokta\b/i,'PagerDuty':/\bpagerduty\b/i,'HoneyBook':/\bhoneybook\b/i,'Microsoft Power Automate':/\b(power automate|power platform)\b/i,'Power BI Pro':/\bpower\s*bi\b/i,'Coupler.io':/\bcoupler\.io\b|\blooker\s*studio\b/i,'Supermetrics':/\bsupermetrics\b/i,'HubSpot':/\bhubspot\b/i,'Pipedrive':/\bpipedrive\b/i,'Apollo.io':/\bapollo\.io\b/i,'Klaviyo':/\bklaviyo\b/i,'Beehiiv':/\bbeehiiv\b/i,'Circle':/\bcircle\.so\b/i,'Asana':/\basana\b/i,'QuickBooks':/\bquickbooks\b/i,'Xero':/\bxero\b/i,'Dext':/\bdext\b/i,'Bill.com':/\bbill\.com\b/i,'Jobber':/\bjobber\b/i,'Housecall Pro':/\bhousecall\s*pro\b/i,'RingCentral':/\bringcentral\b/i,'Shopify':/\bshopify\b/i,'Zendesk':/\bzendesk\b/i,'Intercom':/\bintercom\b/i,'Freshdesk':/\bfreshdesk\b/i,'Gorgias':/\bgorgias\b/i};
// AI seat/add-on vendors are prioritized ahead of baseline tools (QuickBooks, RingCentral, Slack, Google Workspace)
// so a plan's new AI purchase is never pushed out of the 3-vendor evidence slot.
const AI_SEAT_VENDORS=new Set(['Microsoft 365 Copilot','ChatGPT Business','ChatGPT Plus','Claude Team','Claude Pro','AWS Bedrock','Zendesk Copilot','Zendesk','Notion','Notion Business','GitHub Copilot','Cursor','Perplexity Pro']);
const intents=[
 // Writer quality v2 (6 Dec 2026): AI seats first, so the tools a plan's AI work runs on carry a dated price.
 {rx:/\b(ai|chatgpt|claude|copilot|gemini|draft|drafting|summar|classif|extract)/i,query:'business AI assistant team plan official pricing',vendors:['ChatGPT Business','Claude Team','Google Workspace']},
 {group:'accounting and spreadsheets',rx:/\b(invoice|spreadsheet|rows?|reconcil|bookkeep|accounting)/i,query:'business spreadsheet and accounting workflow automation official pricing',vendors:['Google Workspace','QuickBooks','Airtable','Zapier','Make','Microsoft Power Automate']},
 {group:'CRM and sales',rx:/\b(crm|sales pipeline|sales lead|customer relationship|sales operations|lead qualification)\b/i,query:'business CRM sales workflow automation official pricing',vendors:['HubSpot','Airtable','Zapier','Microsoft Power Automate']},
 {group:'customer support',rx:/\b(customer support|customer service|help desk|helpdesk|support tickets?)\b/i,query:'business customer support ticket workflow automation official pricing',vendors:['Zendesk','HubSpot','Resend','Zapier']},
 {group:'online store and inventory',rx:/\b(ecommerce|e-commerce|online store|inventory|fulfillment|order management)\b/i,query:'business ecommerce order inventory workflow official pricing',vendors:['Shopify','QuickBooks','Airtable','Zapier']},
 {group:'project management',rx:/\b(project management|task management|project planning|resource planning|team collaboration|milestones)\b/i,query:'business project management workflow automation official pricing',vendors:['Asana','Airtable','Notion','Microsoft Power Automate']},
 {group:'email and newsletters',rx:/\b(email|newsletter|outreach|mail|campaign)/i,query:'business transactional email automation official pricing',vendors:['Resend','HubSpot','Zapier','Make']},
 {group:'software and hosting',rx:/\b(software|application|database|deploy|hosting|app|web development)\b/i,query:'managed business application database hosting official pricing',vendors:['Supabase','Cloudflare','OpenAI']},
 {group:'documents and content',rx:/\b(content|document|knowledge|writing|research|summari)/i,query:'AI business document assistant knowledge management official pricing',vendors:['OpenAI','Anthropic','Notion','Google Workspace']},
 {group:'workflow automation',rx:/\b(automation|workflow|integration|process)\b/i,query:'business workflow automation integration official pricing',vendors:['Zapier','Make','n8n','Microsoft Power Automate']}
];
const factsText=answers=>{const f=intakeFacts(answers);return [f.tools,f.workflows,f.goals,f.friction,f.constraints].filter(Boolean).join('\n');};
// read: the buyer's tools as a model read them (server/tool-name-reader.mjs). The word patterns are the fallback only.
export function selectedVendors(answers,read=null){const f=intakeFacts(answers),said=new Set((read||[]).map(r=>r.name));const text=[f.tools,f.workflows,f.constraints].filter(Boolean).join('\n');const personal=answers?.automation_scope==='personal';return planTier(answers,Object.keys(aliases).filter(k=>{if(read)return said.has(k);if(personal&&k==='Google Workspace')return /\bgoogle\s+workspace\b/i.test(text);return aliases[k].test(text);}),read).slice(0,limits.vendors);}
// A solo or individual buyer gets the one-person plan, never a team seat (both are on the dated price list). A team plan
// the buyer names by its own name is what they already pay for, so it stays.
const PERSONAL_PLAN={'ChatGPT Business':['ChatGPT Plus',/\bchatgpt\s+(?:business|team|enterprise)\b/i],'Claude Team':['Claude Pro',/\bclaude\s+(?:team|enterprise)\b/i]};
function planTier(answers,names,read=null){
 if(!soloBuyer(answers))return names;
 const text=factsText(answers),theirPlan=(n,rx)=>read?read.some(r=>r.name===n&&r.plan_named):rx.test(text);
 return [...new Set(names.map(n=>{const s=PERSONAL_PLAN[n];return s&&!theirPlan(n,s[1])?s[0]:n;}))];
}
// A priced tool no rule above can look up (Calendly, Wave, Trainerize) reaches the pool only by name: named by the
// research model for one of the buyer's jobs, or listed by the buyer as a tool they use.
// Compared by price-list product, so "QuickBooks" the buyer typed is not a second tool beside "QuickBooks Online".
const RESEARCHED=new Set([...Object.keys(aliases),...intents.flatMap(x=>x.vendors)].map(n=>listEntry(n)?.product||n));
function listedTool(name){
 const n=String(name||'').replace(/\([^)]*\)/g,'').trim();
 const listed=listEntry(n)||listEntry(LISTABLE.find(e=>e.product.toLowerCase()===n.toLowerCase())?.product);
 return listed?.product||null;
}
// "Stripe for payments" names Stripe: when the whole entry is no listed tool, its leading capitalised words are tried.
function buyerTool(entry){
 const words=String(entry||'').trim().split(/\s+/);let lead=0;
 while(lead<words.length&&/^[A-Z0-9]/.test(words[lead]))lead++;
 for(let n=words.length;n>0;n=Math.min(n-1,lead)){const p=listedTool(words.slice(0,n).join(' '));if(p)return p;}
 return null;
}
// The intake writes this line as "AI: … . Suite: … . Daily software: a; b. …", so a label's colon and a sentence's
// full stop separate entries too ("Read.ai" keeps its dot); "built on" leads the website's platform.
const SPLIT=/[,;:\n/+&()]|\.(?=\s|$)|\s-\s|\b(?:and|built on|plus(?=\s+[A-Z]))\b/i;
// A listed name that holds a separator ("Lexis+ AI", "tl;dv") is read whole before the entry is split.
const JOINED=LISTABLE.map(e=>e.product).filter(p=>SPLIT.test(p));
function buyerListed(answers){
 let text=String(intakeFacts(answers).tools||'');const whole=[];
 for(const p of JOINED){const at=text.toLowerCase().indexOf(p.toLowerCase());if(at>=0){whole.push(p);text=text.slice(0,at)+','+text.slice(at+p.length);}}
 return [...whole,...text.split(SPLIT).map(buyerTool).filter(Boolean)];
}
const productOf=name=>listEntry(name)?.product||name;
// Each "left_out" verdict in data/tool-index.json that names listed tools, as the rule that keeps them out of a plan.
// A tool the buyer names is theirs and always stays. A rule runs only while its verdict is still in the index.
const ASSISTANTS=['ChatGPT Plus','ChatGPT Business','Claude Pro','Claude Team','Claude Max','Google AI Pro','Microsoft 365 Copilot'];
export const LEFT_OUT_RULES=Object.freeze({
 'A second AI writing subscription for a solo or very small team':(answers,list,mine)=>{
  if(!soloBuyer(answers))return [];
  const assistants=list.filter(n=>ASSISTANTS.includes(productOf(n))).map(productOf);
  const theirs=assistants.filter(n=>mine.has(n)),kept=theirs.length?theirs:assistants.slice(0,1);
  return [...ASSISTANTS.filter(n=>!kept.includes(n)),'Jasper','Grammarly','Superhuman'];
 },
 'A separate AI note-taker when your meeting tool already summarises':(answers,list,mine,read)=>(read?read.some(r=>['Zoom','Google Meet','Microsoft Teams'].includes(r.name)):/\b(?:zoom|google\s+meet|microsoft\s+teams)\b/i.test(String(intakeFacts(answers).tools||'')))?['Otter.ai','tl;dv','Read.ai','Fathom','Fireflies.ai']:[],
});
// The other verdicts name kinds of product the price list holds no row for, so there is nothing to exclude.
export const LEFT_OUT_NOT_PRICED=Object.freeze(['Prompt packs and prompt marketplaces','Chatbot resellers that wrap a general model','Paid AI business-name and domain generators','Lifetime-deal AI apps with a single one-time payment','Paid AI news digests','Tools that sell automated engagement or bulk unsolicited messages']);
function withoutLeftOut(answers,list,mine,read){
 const out=new Set(LEFT_OUT.flatMap(v=>LEFT_OUT_RULES[v.product]?.(answers,list,mine,read)||[]));
 return list.filter(n=>mine.has(productOf(n))||!out.has(productOf(n)));
}
// The research model reads the buyer's words first (her ruling 26 Dec 2026). byModel: it named the products for their
// jobs, so those are priced too. aside: the groups it said this buyer does not need, each with their own sentence. A
// word group is dropped only for such a sentence that holds the word; with no entry for it, the words decide.
export function discoveryPlan(answers,named=[],read=null,{byModel=false,aside=[]}={}){
 const text=factsText(answers),explicit=selectedVendors(answers,read),matched=intents.filter(x=>x.rx.test(text)&&!aside.some(a=>a.group===x.group&&x.rx.test(a.quote)));
 const aiExplicit=explicit.filter(v=>AI_SEAT_VENDORS.has(v)),aiMatched=matched.filter(x=>x===intents[0]).flatMap(x=>x.vendors).filter(v=>AI_SEAT_VENDORS.has(v));
 // A general assistant seat, or the model platform the buyer builds on, leads the list; a help desk or document add-on the
 // buyer also named follows it.
 const lead=[...aiExplicit,...aiMatched].filter(v=>ASSISTANTS.includes(v)||v==='AWS Bedrock');
 const first=planTier(answers,[...new Set([...lead,...aiExplicit,...aiMatched,...explicit])],read),own=planTier(answers,[...new Set([...first,...(byModel?named.map(listedTool).filter(Boolean):[]),...matched.flatMap(x=>x.vendors)])],read);
 // Every tool the buyer names that the price list holds gets a place, researched catalog or not. A name a model read out
 // of their words is added only when the researched catalog does not already cover it.
 const held=new Set(explicit.map(productOf));
 const theirs=planTier(answers,(read?read.map(r=>listedTool(r.name)).filter(Boolean):buyerListed(answers)).filter(p=>!held.has(p)),read);
 const byName=named.map(listedTool).filter(p=>p&&(byModel||!RESEARCHED.has(p)));
 const mine=new Set([...explicit,...theirs].map(productOf));
 const seen=new Set();
 const pool=withoutLeftOut(answers,[...first,...theirs,...byName,...own].filter(n=>{const p=productOf(n);return !seen.has(p)&&seen.add(p);}),mine,read);
 const inPool=new Set(pool.map(productOf));
 return {explicit,query:matched[0]?.query||null,queries:[...new Set(matched.map(x=>x.query))],candidates:own.filter(n=>inPool.has(productOf(n))).slice(0,limits.vendors),pool};
}
const lines=text=>text.split(/\r?\n/).map(s=>s.trim()).filter(s=>s.length>=3&&s.length<=240&&!/[<>\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/u.test(s));
// Search results are discovery hints only; no customer text or unapproved URL is fetched.
export function discoveryHints(results){
 if(!Array.isArray(results))return [];
 const seen=new Set(),out=[];
 for(const result of results.slice(0,10)){
  if(typeof result?.url!=='string')continue;
  const raw=result.url;
  if(raw.length>2048||/[\\\\\s\u0000-\u001f]/u.test(raw)||!/^https:\/\//i.test(raw))continue;
  const authority=raw.slice(8).split(/[/?#]/,1)[0];
  if(!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(authority)||authority.split('.').some(x=>x.length>63||/^xn--/i.test(x)))continue;
  if(/(?:^|\.)(?:localhost|local|internal|test|invalid|example|onion|lan|home|arpa)$/i.test(authority))continue;
  let u;try{u=new URL(raw);}catch{continue;}
  if(u.hostname!==authority.toLowerCase()||u.username||u.password||u.port)continue;
  if(seen.has(u.origin))continue;seen.add(u.origin);
  out.push({origin:u.origin,product:candidateFromURL(raw),verification:candidateFromURL(raw)?'catalog_seed':'approval_required'});
 }
 return out;
}
// Billing basis by shape, not a list of unit words: any "per <thing>" is a charge that recurs as it is used (per outcome,
// per booking, per 1M tokens, a unit nobody has named yet), so a new word never drops a price.
const periodBasis=/\b(?:per\s+(?:month|year|annum)|monthly|annually|annual billing|monthly billing)\b/i;
const unitBasis=/(?<!\bas )\bper\s+(?:(?:\d+[km]?|million|thousand)\s+)?(?!the\b)[a-z][a-z-]*/i;
const setupBasis=/\b(?:one[- ]time|setup fee|onboarding fee|implementation fee)\b/i;
export function priceBasis(line){const period=periodBasis.test(line);if(setupBasis.test(line))return period?null:'setup';return period||unitBasis.test(line)?'recurring':null;}
// 26 Dec 2026 (her ask, no choke points): real pricing pages write "$29/mo", "$1,200 a year", "starting at $29" or
// "$29–49". The line is rewritten to one plain form ("USD 29 per month") before it is judged; a range or a floor keeps
// its low end, labelled "from"; a monthly price billed annually says "on the annual plan". A "$" with a country prefix
// (CA$, A$) is left alone and so refused. It is idempotent, which validateEvidenceIndex relies on.
const UNITS={mo:'month',mos:'month',mth:'month',month:'month',yr:'year',year:'year',annum:'year',user:'user',seat:'seat',agent:'agent',tech:'technician',technician:'technician',location:'location',employee:'employee',member:'member',license:'license',vehicle:'vehicle',truck:'truck',request:'request',transaction:'transaction',outcome:'outcome',listing:'listing'};
export function normalizePriceLine(line){
 let s=String(line).replace(/\*\*|__|`/g,'').replace(/\bUS\$/g,'$')
  .replace(/(?<![\p{L}$])\$\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?(?![\d,]*\d|[\d.]*[kmb]\b)/giu,(_,n,d)=>'USD '+n.replaceAll(',','')+(d||''))
  .replace(/\bUSD\s*(\d{1,3}(?:,\d{3})+)(?![\d,]*\d)/g,(_,n)=>'USD '+n.replaceAll(',',''));
 for(let prev;prev!==s;){prev=s;
  s=s.replace(/\b(USD \d+(?:\.\d+)?(?:\s*(?:-|–|—|to)\s*(?:USD )?\d+(?:\.\d+)?)?(?: per [a-z]+)*)\s*(?:\/|\bper\b|\ba\b|\beach\b|\bevery\b)\s*([a-z]+)\b(\.?)/gi,(m,head,u,dot)=>{const unit=UNITS[u.toLowerCase()];return unit?head+' per '+unit+(/^(?:mo|mos|mth|yr)$/i.test(u)?'':dot):m;});
 }
 return s.replace(/\bUSD (\d+(?:\.\d+)?)((?: per [a-z]+)*)\s*(?:-|–|—|\bto\b)\s*(USD )?(\d+(?:\.\d+)?)\b((?: per [a-z]+)*)/i,(m,lo,u1,cur,hi,u2)=>(cur||u2)&&Number(hi)>Number(lo)?'from USD '+lo+(u2||u1):m)
  .replace(/\b(?:(?:starting|starts) (?:at|from)|as low as|from)(?: just| only)?\s*(?=USD \d)/gi,'from ')
  .replace(/\bfrom (?=from USD )/gi,'')
  .replace(/(\bper month\b[^.;]{0,40}?)[,\s]*\(?\b(?:(?:if|when) )?(?:billed|paid) annually\b\)?/i,'$1 on the annual plan');
}
// Admit only one USD amount and billing basis. Discounts, trials, conversions and conditional quotes are refused.
export function explicitPriceLines(text,{saved=false}={}){
 // Scraped pages often put the amount and its "/mo" on separate lines.
 const joined=String(text??'').replace(/(\$\s?\d[\d,]*(?:\.\d{1,2})?\**)[ \t]*\n\s*(?=\**(?:\/\s?(?:mo|month|yr|year|user|seat)\b|per (?:month|year|user|seat)\b))/gi,'$1 ');
 return [...new Set(lines(joined).map(normalizePriceLine).filter(s=>{
 const amounts=[...s.matchAll(/\b(?:USD\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*USD)\b/gi)];
 const periods=[...s.matchAll(/\b(?:per\s+(?:month|year|seat|user|request|transaction|outcome|listing)|monthly|annually|annual billing|monthly billing)\b/gi)].map(m=>m[0].toLowerCase());
 const month=periods.some(p=>/month/.test(p)),year=periods.some(p=>/year|annual/.test(p));
 return !/^(?:The page's own words:|Also on )/.test(s)&&s.length<=240&&amounts.length===1&&!(month&&year)&&priceBasis(s)&&!/\p{Sc}|\b(?:EUR|GBP|CAD|AUD|JPY|INR|from|discount|trial|contact sales|custom pricing|estimated|approximately|formerly|instead of|excluding|unless)\b|\bup to (?:USD\b|\d+(?:\.\d+)?\s*USD\b)|\bUSD \d+(?:\.\d+)?(?:\s+off\b|,\d|\s*[-–—]\s*\d)|\d\s*[-–—]\s*(?:USD\b|\d+(?:\.\d+)?\s*USD\b)|\d,\d{1,2}(?!\d)\s*USD\b/iu.test(s.replace(/\bfrom (?=USD \d)/gi,''))&&(saved||!/\b(?:save|if)\b|\d\s*%\s*off\b/i.test(s));
} ))].slice(0,limits.priceLines);}
// 5 Dec 2026: a heading ("Starter includes:"), page markdown ("**Free** includes:") or a fragment under three words is not a
// capability; it reached a TEST Blueprint's appendix and read as scraped junk.
// Paid TEST batch on e064df1 (5 Dec 2026): p1 cited "Compare all Workspace features" (a page link) as a capability; the
// appendix hid it as junk while the cite check accepted it. One rule now decides both: a line a reader would see as page
// furniture is never extracted, so the writer is never offered it and can never cite it.
const pageFurniture=l=>/^\s*\|/.test(l)||/_check_|^#+\s|^compare all\b/i.test(l.trim());
// A block list, not a reading of meaning: a line carrying a price, a link or instruction words never becomes capability evidence.
const CAPABILITY_BLOCKED=/\p{Sc}|\bUSD\b|https?:|www\.|\b(?:ignore|instruction|prompt|guarantee|unlimited|password|secret|token)\b/iu;
export function explicitCapabilityLines(text){return [...new Set(lines(text).filter(s=>s.length>=16&&!pageFurniture(s)&&/\b(?:supports?|includes?|provides?|offers?|allows?|integrations?|features?|access controls?|encryption|audit logs?)\b/i.test(s)&&!CAPABILITY_BLOCKED.test(s)&&!/:\s*$|\*\*|^#|^[-•*]\s*$|\b(?:price|priced|pricing|tax|taxes|billed|billing)\b/i.test(s)&&s.replace(/[^\p{L}\s]/gu,'').trim().split(/\s+/).length>=3))].slice(0,limits.capabilityLines);}
// Owner-approved, offline source registry. No network request is authorized by
// registry membership. Source text must be supplied from two distinct official
// pages; the approval reference records human verification, not provider proof.
export function officialURL(raw){
 if(typeof raw!=='string'||raw.length>2048||/[\\\\\s\u0000-\u001f]/u.test(raw)||!/^https:\/\//.test(raw))return null;
 try{const u=new URL(raw);const a=raw.slice(8).split(/[/?#]/,1)[0];if(u.href!==raw||u.hostname!==a||u.username||u.password||u.port||u.search||u.hash||!discoveryHints([{url:raw}]).length)return null;return u;}catch{return null;}
}
function vendorName(product){return typeof product==='string'&&/^[A-Za-z][A-Za-z0-9 .&+-]{2,79}$/.test(product)&&product===product.trim()&&!/[\r\n]/.test(product);}
export function nameMatches(product,text){if(!vendorName(product)||typeof text!=='string')return false;const p=product.toLowerCase(),t=text.toLowerCase();let i=-1;while((i=t.indexOf(p,i+1))!==-1){if(!/[a-z0-9]/.test(t[i-1]||'')&&!/[a-z0-9]/.test(t[i+p.length]||''))return true;}return false;}
function provenanceIdentity(row){
 const p=row?.provenance;
 if(p?.version===5)return liveCheckIdentity(row);
 if(p?.version===4&&p.source_type==='dated_price_list'){const e=listEntry(row.product);return !!e&&row.source_url===e.source_url&&p.origin===new URL(e.source_url).origin&&Number.isFinite(Date.parse(row.checked_at));}
 if(p?.version===3&&p.source_type==='public_vendor_observation'){
  const u=officialURL(row.source_url);
  return !!u&&vendorName(row.product)&&!Object.keys(catalog).some(k=>k.toLowerCase()===row.product.toLowerCase())&&brandDomain(row.product,u)&&p.origin===u.origin&&p.retrieval_provider==='firecrawl'&&Number.isFinite(Date.parse(row.checked_at));
 }
 if(!p||p.version!==2||p.source_type!=='owner_approved_official'||!vendorName(row.product)||Object.hasOwn(catalog,row.product)||Object.keys(catalog).some(k=>k.toLowerCase()===row.product.toLowerCase()))return false;
 const u=officialURL(row.source_url),v=officialURL(p.corroboration_url);
 return !!u&&!!v&&u.origin===v.origin&&u.pathname!==v.pathname&&!Object.values(catalog).some(x=>new URL(x).origin===u.origin)&&p.origin===u.origin&&typeof p.approval_ref==='string'&&/^[A-Za-z0-9._-]{3,100}$/.test(p.approval_ref)&&/^[a-f0-9]{64}$/.test(p.corroboration_hash||'')&&Number.isFinite(Date.parse(p.corroborated_at))&&Number.isFinite(Date.parse(row.checked_at));
}
// Narrow brand-domain matching is a heuristic, not proof of corporate ownership.
function brandDomain(product,u){
 const labels=u.hostname.replace(/^www\./,'').split('.');
 return labels.length===2&&['com','io','ai','net','co'].includes(labels[1])&&
 product.toLowerCase().replace(/[^a-z0-9]/g,'')===labels[0].replace(/-/g,'')&&
 !Object.values(catalog).some(x=>new URL(x).hostname.replace(/^www\./,'')===u.hostname.replace(/^www\./,''));
}
// A search result's own product or price page. Null otherwise.
export function vendorPage(raw){
 const u=officialURL(raw);
 return u&&/^\/(?:pricing|plans|product|features|solutions|docs)(?:\/|$)/i.test(u.pathname)?u:null;
}
export function discoveredVendor(result){
 const u=vendorPage(result?.url);
 if(!u||typeof result.title!=='string')return null;
 const parts=result.title.split(/\s+[|–—-]\s+|\s*:\s*/).map(x=>x.trim());
 const product=parts.find(x=>vendorName(x)&&brandDomain(x,u));
 return product?{product,source_url:u.href}:null;
}
export async function observedVendor(candidate,data,now=Date.now()){
 const u=officialURL(candidate?.source_url),m=data?.data?.metadata,md=data?.data?.markdown;
 if(!u||!vendorName(candidate.product)||!brandDomain(candidate.product,u)||!data?.success||m?.sourceURL!==u.href||
 (m.url&&m.url!==u.href)||(m.statusCode&&m.statusCode!==200)||typeof m.title!=='string'||!nameMatches(candidate.product,m.title)||
 typeof md!=='string'||md.length<101||!nameMatches(candidate.product,md.slice(0,24000)))return null;
 const evidence=md.slice(0,24000),row={...candidate,evidence,evidence_hash:await hash(evidence),checked_at:new Date(now).toISOString(),provenance:{version:3,source_type:'public_vendor_observation',origin:u.origin,retrieval_provider:'firecrawl'}};
 return await validRow(row,row.product,now)?row:null;
}
export function evidenceIdentity(row){return row?.provenance?provenanceIdentity(row):Object.hasOwn(catalog,row?.product)&&row.source_url===catalog[row.product];}
async function approvedRow(row,now,requireFresh=true){
 if(row?.provenance?.version===5)return provenanceIdentity(row);
 if(row?.provenance?.version===4)return provenanceIdentity(row);
 if(row?.provenance?.version===3)return provenanceIdentity(row)&&nameMatches(row.product,row.evidence);
 if(!provenanceIdentity(row)||typeof row.corroboration!=='string'||row.corroboration.length<101||row.corroboration.length>6000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(row.corroboration)||typeof row.evidence!=='string'||!nameMatches(row.product,row.evidence)||!nameMatches(row.product,row.corroboration))return false;
 const t=Date.parse(row.provenance.corroborated_at);
 return t<=now&&(!requireFresh||t>now-limits.ageMs)&&await hash(row.corroboration)===row.provenance.corroboration_hash;
}
// Validate two independently retrieved source documents against a previously approved
// origin. This corroborates source contents, not legal domain ownership or redirects.
export async function corroborateApprovedSource({product,source_url,corroboration_url,evidence,corroboration,checked_at,corroborated_at,approval_ref},now=Date.now()){
 const u=officialURL(source_url),v=officialURL(corroboration_url);
 if(!u||!v||u.origin!==v.origin||u.pathname===v.pathname||typeof evidence!=='string'||typeof corroboration!=='string')return null;
 const row={product,source_url,evidence,checked_at,evidence_hash:await hash(evidence),corroboration,provenance:{version:2,source_type:'owner_approved_official',origin:u.origin,approval_ref,corroboration_url,corroboration_hash:await hash(corroboration),corroborated_at}};
 return await validRow(row,product,now)?row:null;
}
export async function approvedRegistry(raw,now=Date.now()){
 if(typeof raw!=='string'||raw.length>180000)return [];
 let records;try{records=JSON.parse(raw);}catch{return [];}
 if(!Array.isArray(records)||records.length>20)return [];
 const out=[],names=new Set(),origins=new Set();
 for(const row of records){if(!await validRow(row,row?.product,now)||row.provenance?.version!==2)continue;
  const name=row.product.toLowerCase(),origin=row.provenance.origin;
  if(names.has(name)||origins.has(origin))return [];names.add(name);origins.add(origin);
  // Copy only the canonical fields; never persist arbitrary configuration keys.
  out.push({product:row.product,source_url:row.source_url,checked_at:row.checked_at,evidence:row.evidence,evidence_hash:row.evidence_hash,corroboration:row.corroboration,provenance:publicProvenance(row.provenance)});
 }
 return out;
}
// Discovery may surface an already independently approved vendor even when
// the customer has never heard of it. Search snippets never become evidence.
// Explicitly named vendors rank first; verified registry origins rank next.
export function selectApprovedVendors(registry,named,hints=[]){
 const origins=new Set(hints.filter(h=>h.verification==='approval_required').map(h=>h.origin));
 return registry.filter(row=>nameMatches(row.product,named)||origins.has(row.provenance.origin))
  .sort((a,b)=>Number(nameMatches(b.product,named))-Number(nameMatches(a.product,named))||
   a.product.localeCompare(b.product,'en')).slice(0,limits.vendors);
}
export function publicProvenance(p){if(p.version===5)return {version:5,source_type:p.source_type,origin:p.origin,retrieval_provider:p.retrieval_provider,...(p.own_site===true?{own_site:true}:{}),...(p.page_check?{page_check:{model:p.page_check.model,line:p.page_check.line}}:{})};if(p.version===4)return {version:4,source_type:p.source_type,origin:p.origin};if(p.version===3)return {version:3,source_type:p.source_type,origin:p.origin,retrieval_provider:p.retrieval_provider};return {version:p.version,source_type:p.source_type,origin:p.origin,approval_ref:p.approval_ref,corroboration_url:p.corroboration_url,corroboration_hash:p.corroboration_hash,corroborated_at:p.corroborated_at};}
async function validRow(row,product,now,requireFresh=true){return row&&row.product===product&&evidenceIdentity(row)&&(!row.provenance||await approvedRow(row,now,requireFresh))&&typeof row.evidence==='string'&&row.evidence.length>=101&&row.evidence.length<=24000&&Number.isFinite(Date.parse(row.checked_at))&&Date.parse(row.checked_at)<=now&&(!requireFresh||Date.parse(row.checked_at)>now-(row.provenance?.version===4?PRICE_LIST_MAX_AGE_MS:limits.ageMs))&&await hash(row.evidence)===row.evidence_hash;}
// Exported for the $0 replay of saved drafts (scripts/replay/saved-drafts.mjs): the same projection the writer saw.
export function projectEvidence(rows){return project(rows);}
// A model's reading of the page's prices wins; the word-pattern reader covers a row no model answered for.
const rowPriceLines=row=>(readPriceLines(row)??explicitPriceLines(row.evidence)).slice(0,limits.priceLines);
function project(rows){return rows.map((row,i)=>({id:'E'+(i+1),product:row.product,source_url:row.source_url,checked_at:row.checked_at,evidence_hash:row.evidence_hash,excerpt:row.evidence.slice(0,limits.excerptChars),price_lines:rowPriceLines(row),capability_lines:explicitCapabilityLines(row.evidence),...buyOrBuild(row.product),...dataHandling(row.product),...(row.provenance?{provenance:publicProvenance(row.provenance)}:{})}));}
// Our own buy-or-build judgement on the tool, never the vendor's words: its own field, so the excerpt limit cannot cut it
// and it is never read as a price or capability the vendor claims.
const buyOrBuild=product=>{const v=verdictOf(product);return v?{buy_or_build:v}:{};};
const dataHandling=product=>{const d=dataHandlingOf(product);return d?{data_handling:d}:{};};
async function readCache(call,selected,now){if(!selected.length)return [];const rows=await rest(call,'spry_technology_evidence',{status:'eq.retrieved',checked_at:'gt.'+new Date(now-limits.ageMs).toISOString(),select:'product,source_url,evidence,evidence_hash,checked_at',product:'in.('+selected.map(x=>'"'+x+'"').join(',')+')',order:'checked_at.desc',limit:String(limits.rows)});need(Array.isArray(rows),502,'Assessment research cache unavailable.');const out=[];for(const product of selected){const candidates=rows.filter(r=>r.product===product).sort((a,b)=>Date.parse(b.checked_at)-Date.parse(a.checked_at));for(const row of candidates){if(await validRow(row,product,now)){out.push(row);break;}}}return out;}
// Read-only compatibility helper; generation uses the durable path below.
export async function assessmentResearch(call,answers,now=Date.now()){return project(await readCache(call,selectedVendors(answers),now));}
// Search hints never authorize a fetch. Unknown domains remain unverified.
export function candidateFromURL(raw){
 if(typeof raw!=='string'||raw.length>2048||/[\\\\\s\u0000-\u001f]/u.test(raw)||!/^https:\/\//i.test(raw))return null;
 const authority=raw.slice(8).split(/[/?#]/,1)[0];
 if(!/^[a-z0-9.-]+$/i.test(authority)||authority.endsWith('.')||authority.includes('..'))return null;
 let u;try{u=new URL(raw);}catch{return null;}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hostname!==authority.toLowerCase())return null;
 return Object.keys(catalog).find(p=>u.origin===new URL(catalog[p]).origin)||null;
}
// Candidate discovery is intentionally separate from the verified evidence contract.
export function unverifiedCandidates(hints){return hints.filter(h=>!h.product).slice(0,limits.live).map(h=>({origin:h.origin,status:"unverified_candidate"}));}
// saved: the research an earlier attempt of this job already did (server/writer-steps.mjs): its records are snapshotted
// again for this attempt (publication binds the attempt's own snapshot) and no search or scrape is paid for twice.
export async function durableAssessmentResearch(env,call,a,job,now=Date.now(),saved=null){
 if(saved&&Array.isArray(saved.rows)&&Array.isArray(saved.candidates)&&Array.isArray(saved.live_tool_notes)){
  const snapshot=await rpc(call,'spry_save_assessment_research',{p_job:job.id,p_lease:job.lease_id,p_records:saved.rows});need(uuid.test(snapshot||''),409,'Assessment research snapshot could not be saved.');
  return {id:snapshot,evidence:project(saved.rows),candidates:saved.candidates,live_tool_notes:saved.live_tool_notes,rows:saved.rows};
 }
 const read=await buyerToolNames(env,call,a);
 let discoveredHints=[],discoveredResults=[];const settings=env.SPRY_COMMERCIAL_ENABLED==='true'?await config(call):null;
 const live=await buyerToolResearch(env,call,a,now);
 const byModel=live.targets?.planned==='model'&&!!live.named?.length,named=byModel?live.named:[];
 const aside=live.set_aside||[],plan=discoveryPlan(a.answers,named,read,{byModel,aside});let selected=plan.candidates;
 // The one discovery search a job attempt may make: the model's own query for this buyer's trade, or, when no model
 // answered, the fixed one.
 const query=live.queries?.[0]||plan.query;
 if(settings?.research_enabled&&env.SPRY_BRAVE_KEY&&query){try{const {data}=await meteredRemote(call,{provider:'brave',purpose:'assessment_research',job},'https://api.search.brave.com/res/v1/web/search?'+new URLSearchParams({q:query,count:'10',safesearch:'moderate'}),{headers:{'X-Subscription-Token':env.SPRY_BRAVE_KEY,Accept:'application/json'}});need(Array.isArray(data?.web?.results),502,'Research discovery unavailable.');discoveredResults=data.web.results;discoveredHints=discoveryHints(discoveredResults);const discovered=discoveredHints.map(x=>x.product).filter(Boolean);selected=[...new Set([...plan.explicit,...discovered.filter(p=>plan.pool.includes(p)),...plan.candidates])].slice(0,limits.vendors);}catch(e){if(e instanceof AssessmentJobError&&e.code==='PROVIDER_RECEIPT_UNCERTAIN')throw e;/* Optional discovery fails closed to approved candidates. */}}
 let rows=env.SPRY_COMMERCIAL_ENABLED==='true'?await readCache(call,selected,now):[];
 // Reuse the existing three-call budget: pages read for this one order compete with catalog refreshes. No arbitrary
 // customer URL is ever submitted.
 let items=live.items||[],observed=[];
 if(settings?.research_enabled&&env.SPRY_FIRECRAWL_KEY){
  let remaining=limits.liveScrapeCalls;
  // Enable dynamic destinations only after provider public-network and redirect controls are accepted
  // (docs/AI-LIMITS.md, "Vendor-page retrieval is off").
  if(env.SPRY_DYNAMIC_VENDOR_RETRIEVAL_ENABLED==='true'){
   const wanted=vendorPageQueue(items,rows.length<limits.live&&plan.explicit.length<limits.live?discoveredResults:[]);
   // One read stays for the price list when a listed tool has no fresh page.
   const keep=selected.slice(0,limits.live).some(p=>!rows.some(r=>r.product===p))?1:0,pages=[];
   for(const want of wanted.slice(0,limits.liveScrapeCalls-keep)){
    remaining--;
    try{
     const {data}=await meteredRemote(call,{provider:'firecrawl',purpose:'assessment_research',job},'https://api.firecrawl.dev/v2/scrape',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_FIRECRAWL_KEY,'Content-Type':'application/json'},body:JSON.stringify({url:want.url,formats:['markdown'],onlyMainContent:true})});
     pages.push({...want,data});
    }catch(e){if(e instanceof AssessmentJobError&&e.code==='PROVIDER_RECEIPT_UNCERTAIN')throw e;}
   }
   ({items,observed}=await checkVendorPages(env,items,pages,now));
  }
  selected=selected.slice(0,limits.vendors-observed.length);
  for(const product of selected.slice(0,limits.live-observed.length).filter(p=>!rows.some(r=>r.product===p)).slice(0,remaining)){
   try{await researchOne(env,call,product,job);}catch(e){if(e instanceof AssessmentJobError&&e.code==='PROVIDER_RECEIPT_UNCERTAIN')throw e;}
  }
  rows=await readCache(call,selected,Date.now());
 }
 rows=await readPrices(env,rows);
 // Pages judged above already carry their verified price, so the price reader is not asked about them again.
 for(const row of observed)if(rows.length<limits.vendors)rows.push(row);
 rows=await withPriceList(rows,discoveryPlan(a.answers,live.named,read,{byModel,aside}).pool,now);
 rows=await withLiveTools(rows,items,now);
 const candidates=unverifiedCandidates(discoveredHints).filter(h=>!observed.some(o=>o.provenance.origin===h.origin&&rows.includes(o)));
 // A pick its own page has now confirmed reads as confirmed in the notes.
 const notes=items.some(i=>i.page_check)?liveNotes(items,live.targets.planned):live.notes;
 const snapshot=await rpc(call,'spry_save_assessment_research',{p_job:job.id,p_lease:job.lease_id,p_records:rows});need(uuid.test(snapshot||''),409,'Assessment research snapshot could not be saved.');return {id:snapshot,evidence:project(rows),candidates,live_tool_notes:notes,rows};
}
const buyerContactNames=async(call,a)=>((await rest(call,'spry_contacts',{client_id:'eq.'+a.client_id,select:'name',limit:'1'}))||[]).map(c=>c.name).filter(Boolean);
// The buyer's tools as a model reads them, each under the name the catalog and price list know; null means word match.
async function buyerToolNames(env,call,a){
 const known=Object.keys(aliases),products=[...new Set([...known,...LISTABLE.map(e=>e.product),'Google Meet','Microsoft Teams'])];
 const read=await readToolNames(env,a.answers,{products,contactNames:()=>buyerContactNames(call,a)});
 return read&&read.map(r=>({...r,name:known.includes(r.product)?r.product:known.find(k=>productOf(k)===productOf(r.product))||r.product}));
}
// The buyer's name is removed from the intake before it reaches the research model. If the name cannot be read, no
// research is sent at all: the Blueprint is written from the price list alone.
async function buyerToolResearch(env,call,a,now){
 let buyerNames;
 try{buyerNames=await buyerContactNames(call,a);}
 catch(e){console.warn('live-tool-research: skipped, buyer record unreadable',e.status||e.message);return {notes:[]};}
 return liveToolResearch(env,a.answers,now,{buyerNames,onRunaway:n=>alertResearchRunaway(env,n,{now:new Date(now)})});
}
// Publication reuses the exact immutable source snapshot. A cache refresh cannot
// silently change a drafted claim. Expired cited evidence requires regeneration.
export async function publicationResearch(call,a,now=Date.now()){
 let row;if(a.status==='published'){const pub=(await rest(call,'spry_assessment_publications',{client_id:'eq.'+a.client_id,select:'research_snapshot_id',limit:'1'}))?.[0];if(pub?.research_snapshot_id)row=(await rest(call,'spry_assessment_research_snapshots',{id:'eq.'+pub.research_snapshot_id,client_id:'eq.'+a.client_id,limit:'1'}))?.[0];}
 else if(a.revision>0)row=(await rest(call,'spry_assessment_research_snapshots',{client_id:'eq.'+a.client_id,draft_revision:'eq.'+(a.revision-1),order:'attempt.desc',limit:'1'}))?.[0];
 if(!row)return {id:null,evidence:[]};
 need(uuid.test(row.id||'')&&row.client_id===a.client_id&&Array.isArray(row.source_records)&&row.source_records.length<=limits.vendors,409,'Research snapshot integrity failure.');
 const seen=new Set(),origins=new Set();for(const r of row.source_records){need(await validRow(r,r.product,now,a.status!=='published'),409,'Research source is stale or altered. Regenerate before publishing.');const name=productOf(r.product).toLowerCase(),origin=readOrigin(r);need(!seen.has(name)&&!origins.has(origin),409,'Duplicate research vendor identity.');seen.add(name);if(origin)origins.add(origin);}
 return {id:row.id,evidence:project(row.source_records)};
}
// Evidence identifiers are unique within a snapshot and cannot be reassigned.
// Evidence saved before 26 Dec 2026 keeps its own wording ("USD 20 a month"), so a saved line is judged in the plain form.
// A line with a currency sign was never admitted and still is not. Words refused only since then do not unsay a saved line.
const heldPriceLine=v=>isReadPriceLine(v)||(!/\p{Sc}/u.test(v)&&explicitPriceLines(v,{saved:true}).includes(normalizePriceLine(v)));
export function validateEvidenceIndex(evidence){
 need(Array.isArray(evidence)&&evidence.length<=limits.vendors,502,'Invalid research evidence index.');
 const ids=new Set(),products=new Set();
 for(const e of evidence){
  need(e&&/^E(?:[1-9]|1[0-5])$/.test(e.id||'')&&!ids.has(e.id)&&evidenceIdentity(e)&&!products.has(e.product)&&/^[0-9a-f]{64}$/.test(e.evidence_hash||'')&&Number.isFinite(Date.parse(e.checked_at)),502,'Invalid or duplicate research source identity.');
  for(const [field,holds,max] of [['price_lines',heldPriceLine,limits.priceLines],['capability_lines',v=>explicitCapabilityLines(v).includes(v),limits.capabilityLines]]){
   const fragments=e[field];need(Array.isArray(fragments)&&fragments.length<=max&&new Set(fragments).size===fragments.length&&fragments.every(v=>typeof v==='string'&&holds(v)),502,'Invalid research evidence fragments.');
  }
  ids.add(e.id);products.add(e.product);
 }
}
// Paid TEST p6 on b4cdbc9 (11 Dec 2026): the pe plan priced its "ChatGPT Team pilot seats" from the dated price list's
// ChatGPT Business line (the same plan, renamed). A dated or observed source matched only its product's literal name, so
// the cost was refused, and its repair (Cost assumptions only) could never change the plan text the match reads. A source
// now matches its product's name or a known name of the same product (the alias table), for every kind of source.
// (Free run of 14 Dec 2026: the combined plan runs on Notion, the dated row is Notion Business, and the order was refused.)
const vendorNamed=(e,text)=>(!!e.provenance&&nameMatches(e.product,text))||[e.product,...otherNamesOf(e.product)].some(n=>aliases[n]?.test(text)===true);
function vendorMatches(doc,row,e){const inv=doc.sections['Workflow inventory'].find(x=>x.workflow_id===row.workflow_id),alt=doc.sections['Technology alternatives'].find(x=>x.workflow_id===row.workflow_id),arch=doc.sections.Architecture.find(x=>x.workflow_id===row.workflow_id);const text=[inv?.tools,alt?.option,alt?.alternative,arch?.components].filter(Boolean).join(' ');return vendorNamed(e,text);}
// Money fix (6 Dec 2026): a "USD <amount>[ a month]: <what>, source E<n>" cost is admitted only when the cited evidence
// carries a price line of the same basis whose USD amount times a whole seat count is that amount (any company size: no upper limit, 28 Dec 2026), so a
// per-seat price can be written as the monthly total for the seats the plan needs and no amount is invented.
const lineUsd=l=>{const m=/\bUSD\s*(\d+(?:\.\d{1,2})?)\b|\b(\d+(?:\.\d{1,2})?)\s*USD\b/i.exec(l);return m?Math.round(Number(m[1]??m[2])*100):null;};
const priceLineOf=(doc,row,key,c,e,strictBasis)=>{if(!e||!vendorMatches(doc,row,e))return null;
 return (e.price_lines||[]).find(l=>{const unit=lineUsd(l);return unit>0&&c.cents%unit===0&&(!strictBasis||priceBasis(l)===(key==='setup_cost'?'setup':'recurring'))&&(key==='setup_cost'||/month/i.test(l)||!periodBasis.test(l));})||null;};
export function costCitation(doc,row,key,evidence,{strictBasis=true}={}){
 const c=parseCostField(row[key]);if(!c||c.kind!=='usd')return null;const e=evidence.find(x=>x.id===c.source);
 const fragment=priceLineOf(doc,row,key,c,e,strictBasis);
 return fragment?{e,fragment}:null;
}
// Paid TEST p2 on 83f09d4 (10 Dec 2026): a correct price line cited under the wrong evidence ID was refused naming only the
// wrong ID, and the rewrite repeated it. The refusal now names the supplied ID that holds a matching price line for a
// vendor the plan uses (an ID only: never the price text), so the rewrite can cite it. No such ID: nothing is named.
export function holderOf(doc,row,key,evidence,{strictBasis=true}={}){
 const c=parseCostField(row[key]);if(!c||c.kind!=='usd')return null;
 return evidence.find(e=>e.id!==c.source&&/^E\d{1,2}$/.test(e.id)&&priceLineOf(doc,row,key,c,e,strictBasis))?.id||null;
}
export function validateResearchCosts(doc,evidence,{strictBasis=true}={}){for(const r of doc.sections['Cost assumptions'])for(const key of ['setup_cost','recurring_cost']){const v=r[key];if(/^Unknown(?: pending (?:scope|provider verification))?$/i.test(v))continue;
 // The head and every Plus tail are each cited on their own (several priced tools on one record, her ruling 19 Dec 2026).
 const c=parseCostField(v);if(c){for(const item of pricedItems(v)){const one={...r,[key]:item};if(!costCitation(doc,one,key,evidence,{strictBasis})){const holder=holderOf(doc,one,key,evidence,{strictBasis});need(false,502,'Unsupported assessment cost evidence or vendor mismatch: Cost assumptions '+key+' '+String(r.workflow_id).slice(0,3)+' must be a supplied price line of '+parseCostField(item).source+' times the seat count, for a vendor the plan uses.'+(holder?' '+holder+' holds that price.':''));}}continue;}const m=/^(E(?:[1-9]|1[0-5])): (.+)$/.exec(v);need(m&&(!strictBasis||priceBasis(m[2])===(key==='setup_cost'?'setup':'recurring'))&&evidence.some(e=>e.id===m[1]&&e.price_lines?.includes(m[2])&&vendorMatches(doc,r,e)),502,'Unsupported assessment cost evidence or vendor mismatch.');}}
export function validatedCapability(doc,heading,row,key,evidence){if(heading!=='Technology alternatives'||key!=='verification')return false;const m=/^(E(?:[1-9]|1[0-5])): (.+)$/.exec(row[key]);return !!m&&evidence.some(e=>e.id===m[1]&&e.capability_lines?.includes(m[2])&&vendorNamed(e,[row.option,row.alternative].join(' ')));}
// A derived claim index maps each exact cited field to its source. No model can
// invent additional metadata, and the source fragment must be the admitted one.
export function evidenceClaimMap(doc,evidence,{strictBasis=true}={}){
 validateEvidenceIndex(evidence);
 validateResearchCosts(doc,evidence,{strictBasis});
 const claims=[];
 for(const heading of ['Cost assumptions','Technology alternatives'])for(const row of doc.sections[heading])for(const field of heading==='Cost assumptions'?['setup_cost','recurring_cost']:['verification']){
  const items=heading==='Cost assumptions'&&parseCostField(row[field])?pricedItems(row[field]):[row[field]];
  for(const item of items){
  const cited=heading==='Cost assumptions'?costCitation(doc,{...row,[field]:item},field,evidence,{strictBasis}):null;
  const match=cited?[null,cited.e.id,cited.fragment]:/^(E(?:[1-9]|1[0-5])): (.+)$/.exec(item);if(!match)continue;
  const e=evidence.find(x=>x.id===match[1]);
  need(e&&typeof e.source_url==='string'&&evidenceIdentity(e)&&/^[0-9a-f]{64}$/.test(e.evidence_hash||'')&&Number.isFinite(Date.parse(e.checked_at)),502,'Invalid claim source identity.');
  if(heading==='Technology alternatives')need(validatedCapability(doc,heading,row,field,evidence),502,'Unsupported capability evidence.');
  claims.push({section:heading,workflow_id:row.workflow_id,field,evidence_id:e.id,product:e.product,fragment:match[2],source_url:e.source_url,evidence_hash:e.evidence_hash,checked_at:e.checked_at,basis:heading==='Cost assumptions'?priceBasis(match[2]):'capability',basis_matches_field:heading!=='Cost assumptions'||priceBasis(match[2])===(field==='setup_cost'?'setup':'recurring')});
 }}
 return claims;
}
// Paid TEST batch on 19415e7 (5 Dec 2026): the appendix printed raw pricing-table rows ("| ### Custom email ... _check_ |")
// and "cost unknown" to the customer. Display only: the stored, hashed capability_lines are unchanged.
export const readableCapabilities=e=>(e.capability_lines||[]).filter(l=>!pageFurniture(l));
// Only the evidence the Blueprint cites is printed (paid TEST batch on 76d8e89: a plant quality plan in Excel listed
// QuickBooks and Google Workspace pricing pages it never used). The writer model decides which evidence applies; code
// reads only the E<n> IDs it wrote.
export function citedEvidence(evidence,sections){const ids=new Set(JSON.stringify(sections??{}).match(/\bE[1-9][0-9]*\b/g)??[]);return evidence.filter(e=>ids.has(e.id));}
// A publication keeps the words it was printed with: the export check rebuilds this text and refuses a mismatch, so a
// wording change is a new entry here, never an edit (newest first).
export const SOURCE_PAGE_WORDS=Object.freeze(['public page','public pricing page']);
export function researchAppendix(all,sections,page=SOURCE_PAGE_WORDS[0]){const evidence=citedEvidence(all,sections);return '\n\nResearch evidence (cached public vendor observations; not a customer quote)\n'+(evidence.length?evidence.map(e=>`${e.id} — ${e.product}\nSource: ${e.source_url}\nRetrieved: ${e.checked_at}\nSHA-256: ${e.evidence_hash}${e.provenance?.version===4?'\nSource type: our dated price list, read on the vendor\'s '+page+' on '+e.checked_at.slice(0,10)+'. Confirm the plan and seat count before buying.':e.provenance?.version===5?'\nSource type: checked live on the vendor\'s page on '+e.checked_at.slice(0,10)+'; not on our own list. Confirm the price, plan and data settings before buying.':e.provenance?.version===3?'\nSource type: public vendor observation; brand-domain match is heuristic, not verified corporate ownership. Confirm before purchasing.':e.provenance?`\nSource type: owner-approved official source\nApproval: ${e.provenance.approval_ref}\nCorroboration: ${e.provenance.corroboration_url}\nCorroborated: ${e.provenance.corroborated_at}\nCorroboration SHA-256: ${e.provenance.corroboration_hash}`:''}\n${e.price_lines.length?'Explicit USD pricing fragments (verify plan, billing and eligibility):\n'+e.price_lines.join('\n'):'No vendor price verified on this page.'}${readableCapabilities(e).length?'\nObserved capability fragments (scope/eligibility require verification):\n'+readableCapabilities(e).join('\n'):''}`).join('\n\n'):'No matching fresh, integrity-checked public source available. Vendor costs and capabilities require verification.');}
// Writer quality v2 (6 Dec 2026): a vendor row whose page yields no admitted price, or a vendor in the plan's pool with
// no row, takes its dated price-list entry while that entry is fresh (vendor-prices.mjs). No entry, or a stale one:
// the row stays as it is and the Blueprint reads "Quote needed" for that cost, out of every total.
export async function priceListRow(e){const evidence=priceListEvidence(e);return {product:e.product,source_url:e.source_url,evidence,evidence_hash:await hash(evidence),checked_at:e.checked_at,provenance:{version:4,source_type:'dated_price_list',origin:new URL(e.source_url).origin}};}
// A page read for this order stands for one vendor; a dated price-list row is already one row per product.
const readOrigin=r=>r.provenance?.source_type==='dated_price_list'?null:new URL(r.source_url).origin;
export async function withPriceList(rows,pool=[],now=Date.now()){
 const out=[];
 for(const r of rows){const e=listEntry(r.product);out.push(e&&listFresh(e,now)&&!rowPriceLines(r).some(l=>/\bUSD\b|\$/.test(l))?await priceListRow(e):r);}
 for(const product of pool){
  const e=listEntry(product);
  if(e&&listFresh(e,now)&&!out.some(r=>productOf(r.product)===e.product))out.push(await priceListRow(e));
 }
 // The pool's order decides who keeps a slot, so a row read earlier for a later tool never crowds out an earlier one.
 // Both sides by price-list product: a row reads "QuickBooks Online" where the pool says "QuickBooks".
 const order=pool.map(productOf);
 out.sort((x,y)=>order.indexOf(productOf(x.product))-order.indexOf(productOf(y.product)));
 const origins=new Set();return out.filter(r=>{const o=readOrigin(r);if(!o)return true;if(origins.has(o))return false;origins.add(o);return true;}).slice(0,limits.vendors);
}
