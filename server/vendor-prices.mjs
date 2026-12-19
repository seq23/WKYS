// Dated vendor price & privacy index across all 11 WKYS buyer types (checked late 2026, refreshed quarterly).
// Published list prices go into VENDOR_PRICES (admitted as priced evidence while under PRICE_LIST_MAX_AGE_DAYS old).
// Custom/enterprise tools with no public list price are QUOTE_ONLY_TOOLS: printed as priced on request, never a figure.
import LIBRARY from '../data/vendor-library.json' with {type:'json'};
import {line} from './line-sets.mjs';
export const PRICE_LIST_MAX_AGE_DAYS=95;
export const PRICE_LIST_MAX_AGE_MS=PRICE_LIST_MAX_AGE_DAYS*86400000;
const D='2026-12-06T12:00:00.000Z';
// Who dated a row (PD23 checked_by): rows read by hand on the vendor page say so; the library script stamps its own name
// (scripts/vendor-library.mjs) when it confirms a page still carries a row's page_words.
const BY='read on the vendor pricing page';

const HAND_ROWS=Object.freeze([
 // --- 1. AI Assistants & APIs ---
 {product:'ChatGPT Business',category:'ai',source_url:'https://help.openai.com/en/articles/8792828-what-is-chatgpt-business',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Annual plan: $20 per user per month, billed annually','Monthly plan: $25 per user per month'],
  price_lines:['ChatGPT Business standard seat on the annual plan: USD 20 per user per month','ChatGPT Business standard seat on the monthly plan: USD 25 per user per month']},
 {product:'Claude Team',category:'ai',source_url:'https://claude.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['$20 Per seat / month if billed annually. $25 if billed monthly.'],
  price_lines:['Claude Team standard seat on the annual plan: USD 20 per seat per month','Claude Team standard seat on the monthly plan: USD 25 per seat per month']},
 {product:'Google Workspace',category:'productivity',source_url:'https://workspace.google.com/pricing.html',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Mar 20, 2027 - Onwards For all users $7.00 (Starter)','$14.00 (Standard)','$22.00 (Plus)','Price is per user/month'],
  price_lines:['Google Workspace Business Starter: USD 7 per user per month','Google Workspace Business Standard: USD 14 per user per month','Google Workspace Business Plus: USD 22 per user per month'],
  note:'The page also shows half price for all users between 20 Dec 2026 and 20 Mar 2027; the regular prices above are used here.'},
 {product:'ChatGPT Plus',category:'ai',source_url:'https://openai.com/chatgpt/pricing/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Plus $20 / month'],
  price_lines:['ChatGPT Plus individual plan: USD 20 per user per month']},
 {product:'Claude Pro',category:'ai',source_url:'https://claude.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Pro $20 / month'],
  price_lines:['Claude Pro individual plan: USD 20 per user per month']},
 {product:'Microsoft 365 Copilot',category:'ai',source_url:'https://www.microsoft.com/en-us/microsoft-365/copilot/copilot-for-work',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['$30.00 user/month with an annual subscription'],
  price_lines:['Microsoft 365 Copilot add-on on annual commitment: USD 30 per user per month']},
 // Read in the open page on 14 Dec 2026 (the price tables load by script; a plain fetch of the page shows none). The page
 // has two Anthropic tables: "Global Cross-region Inference" (USD 2.00 and 10.00, may run outside the US) and "Geo and
 // In-region Cross-region Inference". The second is used: a buyer with a US-only data rule can use only that one.
 // token_price: the same two figures, typed, for the cost of one run (server/decided-fills.mjs).
 {product:'AWS Bedrock',category:'ai',source_url:'https://aws.amazon.com/bedrock/pricing/',checked_at:'2026-12-14T13:30:00.000Z',checked_by:BY,paid_relationship:false,
  page_words:['Anthropic: On-Demand and Batch pricing, Geo and In-region Cross-region Inference, Region: US East (Ohio)','Price per 1M input tokens | Price per 1M output tokens','Claude Sonnet 5.5 $2.20 $11.00'],
  price_lines:['AWS Bedrock Claude Sonnet 5.5 on demand, geo and in-region inference in US East (Ohio), input: USD 2.20 per 1M tokens','AWS Bedrock Claude Sonnet 5.5 on demand, geo and in-region inference in US East (Ohio), output: USD 11.00 per 1M tokens'],
  token_price:Object.freeze({names:Object.freeze(['AWS Bedrock','Amazon Bedrock']),model:'Claude Sonnet 5.5',terms:'on demand, geo and in-region inference in US East (Ohio)',input_usd:2.2,output_usd:11}),
  note:'Bedrock bills by use, per token, with no seat fee. Each model and region has its own price on the page.'},
 {product:'Perplexity Pro',category:'ai',source_url:'https://www.perplexity.ai/pro',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Pro $20/month','Enterprise Pro $40/seat/month'],
  price_lines:['Perplexity Pro individual plan: USD 20 per user per month','Perplexity Enterprise Pro seat: USD 40 per seat per month']},
 {product:'GitHub Copilot',category:'ai',source_url:'https://github.com/features/copilot/plans',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Pro $10 per month','Business $19 per user/month','Enterprise $39 per user/month'],
  price_lines:['GitHub Copilot Business seat: USD 19 per user per month','GitHub Copilot Enterprise seat: USD 39 per user per month']},
 {product:'Cursor',category:'ai',source_url:'https://www.cursor.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Pro $20/month','Business $40/user/month'],
  price_lines:['Cursor Pro seat: USD 20 per user per month','Cursor Business seat: USD 40 per user per month']},
 {product:'Fathom',category:'ai',source_url:'https://fathom.video/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Premium $15/user/month billed annually','Team Edition $19/user/month billed annually'],
  price_lines:['Fathom Premium meeting notes on annual plan: USD 15 per user per month','Fathom Team Edition on annual plan: USD 19 per user per month']},
 {product:'Fireflies.ai',category:'ai',source_url:'https://fireflies.ai/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Pro $10/seat/month billed annually','Business $19/seat/month billed annually'],
  price_lines:['Fireflies Pro seat on annual plan: USD 10 per seat per month','Fireflies Business seat on annual plan: USD 19 per seat per month']},

 // --- 2. Productivity & Collaboration ---
 {product:'Microsoft 365',category:'productivity',source_url:'https://www.microsoft.com/en-us/microsoft-365/business/compare-all-microsoft-365-business-products',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Business Standard $12.50 user/month','Business Premium $22.00 user/month','Enterprise E3 $36.00 user/month'],
  price_lines:['Microsoft 365 Business Standard: USD 12.50 per user per month','Microsoft 365 Business Premium: USD 22 per user per month','Microsoft 365 E3 enterprise seat: USD 36 per user per month']},
 {product:'Slack',category:'productivity',source_url:'https://slack.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Pro $7.25/user/month billed annually','Business+ $12.50/user/month billed annually','Slack AI add-on $10/user/month'],
  price_lines:['Slack Pro on annual plan: USD 7.25 per user per month','Slack Business+ on annual plan: USD 12.50 per user per month','Slack AI add-on: USD 10 per user per month']},
 {product:'Notion Business',category:'productivity',source_url:'https://www.notion.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Plus $10 per member/month billed annually','Business $20 per member/month billed annually'],
  price_lines:['Notion Plus plan on annual plan: USD 10 per member per month','Notion Business plan including Notion AI on annual plan: USD 20 per member per month']},
 {product:'Airtable',category:'productivity',source_url:'https://www.airtable.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Team $20/seat/month billed annually','Business $45/seat/month billed annually'],
  price_lines:['Airtable Team seat on annual plan: USD 20 per seat per month','Airtable Business seat on annual plan: USD 45 per seat per month']},
 {product:'Asana',category:'productivity',source_url:'https://asana.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Starter $10.99/user/month billed annually','Advanced $24.99/user/month billed annually'],
  price_lines:['Asana Starter seat on annual plan: USD 10.99 per user per month','Asana Advanced seat on annual plan: USD 24.99 per user per month']},
 {product:'Monday.com',category:'productivity',source_url:'https://monday.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Standard $12/seat/month billed annually','Pro $19/seat/month billed annually'],
  price_lines:['Monday.com Standard seat on annual plan: USD 12 per seat per month','Monday.com Pro seat on annual plan: USD 19 per seat per month']},
 {product:'Linear',category:'productivity',source_url:'https://linear.app/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Basic $8/user/month billed annually','Business $14/user/month billed annually'],
  price_lines:['Linear Basic seat on annual plan: USD 8 per user per month','Linear Business seat on annual plan: USD 14 per user per month']},
 {product:'Jira',category:'productivity',source_url:'https://www.atlassian.com/software/jira/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Standard $7.53/user/month','Premium $13.53/user/month'],
  price_lines:['Jira Standard seat: USD 7.53 per user per month','Jira Premium seat: USD 13.53 per user per month']},
 {product:'Jira Service Management',category:'productivity',source_url:'https://www.atlassian.com/software/jira/service-management/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Standard $19.04/agent/month','Premium $47.82/agent/month'],
  price_lines:['Jira Service Management Standard seat: USD 19.04 per user per month','Jira Service Management Premium seat: USD 47.82 per user per month']},
 {product:'Confluence',category:'productivity',source_url:'https://www.atlassian.com/software/confluence/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Standard $5.16/user/month','Premium $9.73/user/month'],
  price_lines:['Confluence Standard seat: USD 5.16 per user per month','Confluence Premium seat: USD 9.73 per user per month']},
 {product:'Adobe Acrobat',category:'productivity',source_url:'https://www.adobe.com/acrobat/pricing.html',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Acrobat Standard $12.99/mo','Acrobat Pro $19.99/mo'],
  price_lines:['Adobe Acrobat Standard seat on annual plan: USD 12.99 per user per month','Adobe Acrobat Pro seat on annual plan: USD 19.99 per user per month']},
 {product:'GitHub Enterprise',category:'productivity',source_url:'https://github.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Enterprise $21 per user/month'],
  price_lines:['GitHub Enterprise Cloud seat: USD 21 per user per month']},
 {product:'Okta',category:'productivity',source_url:'https://www.okta.com/pricing/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Single Sign-On $2/user/month','Adaptive MFA $6/user/month'],
  price_lines:['Okta Workforce Identity SSO seat: USD 2 per user per month','Okta Adaptive MFA seat: USD 6 per user per month']},
 {product:'PagerDuty',category:'productivity',source_url:'https://www.pagerduty.com/pricing/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Professional $21/user/month billed annually','Business $41/user/month billed annually'],
  price_lines:['PagerDuty Professional seat on annual plan: USD 21 per user per month','PagerDuty Business seat on annual plan: USD 41 per user per month']},

 // --- 3. CRM, Sales & Marketing ---
 {product:'HubSpot',category:'crm',source_url:'https://www.hubspot.com/pricing/crm',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Starter $15/seat/month billed annually','Sales Hub Professional $90/seat/month billed annually'],
  price_lines:['HubSpot Starter seat on annual plan: USD 15 per seat per month','HubSpot Sales Hub Professional seat on annual plan: USD 90 per seat per month']},
 {product:'Pipedrive',category:'crm',source_url:'https://www.pipedrive.com/en/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Essential $14/seat/month billed annually','Advanced $39/seat/month billed annually','Professional $49/seat/month billed annually'],
  price_lines:['Pipedrive Essential seat on annual plan: USD 14 per seat per month','Pipedrive Professional seat on annual plan: USD 49 per seat per month']},
 {product:'Apollo.io',category:'crm',source_url:'https://www.apollo.io/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Basic $49/user/month billed annually','Professional $79/user/month billed annually'],
  price_lines:['Apollo Basic seat on annual plan: USD 49 per user per month','Apollo Professional seat on annual plan: USD 79 per user per month']},
 {product:'Klaviyo',category:'crm',source_url:'https://www.klaviyo.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Email plan starting at $20/month for up to 500 contacts','$45/month for up to 1,500 contacts'],
  price_lines:['Klaviyo Email starter tier (500 contacts): USD 20 per month','Klaviyo Email growth tier (1500 contacts): USD 45 per month']},
 {product:'Beehiiv',category:'crm',source_url:'https://www.beehiiv.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Scale $39/month billed annually','Max $99/month billed annually'],
  price_lines:['Beehiiv Scale newsletter plan on annual plan: USD 39 per month','Beehiiv Max plan on annual plan: USD 99 per month']},
 {product:'Circle',category:'crm',source_url:'https://circle.so/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Professional $89/month billed annually','Business $199/month billed annually'],
  price_lines:['Circle Professional community plan on annual plan: USD 89 per month','Circle Business plan on annual plan: USD 199 per month']},
 {product:'HoneyBook',category:'crm',source_url:'https://www.honeybook.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Starter $29/month billed annually','Essentials $49/month billed annually','Premium $109/month billed annually'],
  price_lines:['HoneyBook Starter plan on annual plan: USD 29 per month','HoneyBook Essentials plan on annual plan: USD 49 per month','HoneyBook Premium plan on annual plan: USD 109 per month']},

 // --- 4. Support & E-commerce ---
 {product:'Zendesk Copilot',category:'support',source_url:'https://www.zendesk.com/pricing/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Suite Professional $115 per agent/month billed annually','Copilot add-on $50 per agent/month billed annually'],
  price_lines:['Zendesk Copilot add-on on annual plan: USD 50 per agent per month','Zendesk Suite Professional seat on annual plan: USD 115 per agent per month']},
 {product:'Intercom',category:'support',source_url:'https://www.intercom.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Essential $29/seat/month billed annually','Advanced $85/seat/month billed annually','Fin AI Agent $0.99 per resolution'],
  price_lines:['Intercom Essential seat on annual plan: USD 29 per seat per month','Intercom Advanced seat on annual plan: USD 85 per seat per month','Intercom Fin AI Agent: USD 0.99 per transaction']},
 {product:'Freshdesk',category:'support',source_url:'https://www.freshworks.com/freshdesk/pricing/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Growth $15/agent/month billed annually','Pro $49/agent/month billed annually','Freddy AI Copilot add-on $29/agent/month'],
  price_lines:['Freshdesk Pro seat on annual plan: USD 49 per agent per month','Freshdesk Freddy AI Copilot add-on: USD 29 per agent per month']},
 {product:'Gorgias',category:'support',source_url:'https://www.gorgias.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Starter $10/month (50 tickets)','Basic $50/month (300 tickets)','Pro $300/month (2,000 tickets)'],
  price_lines:['Gorgias Basic helpdesk plan (300 tickets): USD 50 per month','Gorgias Pro helpdesk plan (2000 tickets): USD 300 per month']},

 // --- 5. Finance & Bookkeeping ---
 {product:'QuickBooks Online',category:'finance',source_url:'https://quickbooks.intuit.com/pricing/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Simple Start $35/month','Essentials $65/month','Plus $99/month'],
  price_lines:['QuickBooks Online Essentials: USD 65 per month','QuickBooks Online Plus: USD 99 per month']},
 {product:'Xero',category:'finance',source_url:'https://www.xero.com/us/pricing-plans/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Early $20/month','Growing $47/month','Established $80/month'],
  price_lines:['Xero Growing plan: USD 47 per month','Xero Established plan: USD 80 per month']},
 {product:'Dext',category:'finance',source_url:'https://dext.com/us/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Business plans starting at $24/month'],
  price_lines:['Dext Business receipt capture starter tier: USD 24 per month']},
 {product:'Bill.com',category:'finance',source_url:'https://www.bill.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Essentials $45/user/month','Team $55/user/month','Corporate $79/user/month'],
  price_lines:['Bill.com Team AP/AR seat: USD 55 per user per month','Bill.com Corporate seat: USD 79 per user per month']},

 // --- 6. Field Service & Vertical Ops ---
 {product:'Jobber',category:'vertical',source_url:'https://www.getjobber.com/pricing/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Core $29/month billed annually','Connect $119/month billed annually','Grow $249/month billed annually'],
  price_lines:['Jobber Connect field service plan on annual plan: USD 119 per month','Jobber Grow plan on annual plan: USD 249 per month']},
 {product:'Housecall Pro',category:'vertical',source_url:'https://www.housecallpro.com/pricing/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Basic $59/month billed annually','Essentials $149/month billed annually'],
  price_lines:['Housecall Pro Basic plan on annual plan: USD 59 per month','Housecall Pro Essentials plan on annual plan: USD 149 per month']},
 {product:'RingCentral',category:'vertical',source_url:'https://www.ringcentral.com/office/plansandpricing.html',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Core $20/user/month billed annually','Advanced $25/user/month billed annually'],
  price_lines:['RingCentral Core phone/SMS seat on annual plan: USD 20 per user per month','RingCentral Advanced seat on annual plan: USD 25 per user per month']},

 // --- 7. Automation & Integration ---
 {product:'Zapier',category:'automation',source_url:'https://zapier.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Professional starting at $19.99/month billed annually','Team starting at $69/month billed annually'],
  price_lines:['Zapier Professional starter tier on annual plan: USD 19.99 per month','Zapier Team tier on annual plan: USD 69 per month']},
 {product:'Make',category:'automation',source_url:'https://www.make.com/en/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Core $9/month billed annually','Pro $16/month billed annually','Teams $29/month billed annually'],
  price_lines:['Make Pro automation tier on annual plan: USD 16 per month','Make Teams automation tier on annual plan: USD 29 per month']},
 {product:'n8n',category:'automation',source_url:'https://n8n.io/pricing/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Starter $20/month billed annually','Pro $50/month billed annually'],
  price_lines:['n8n Cloud Starter on annual plan: USD 20 per month','n8n Cloud Pro on annual plan: USD 50 per month']},
 {product:'Microsoft Power Automate',category:'automation',source_url:'https://www.microsoft.com/en-us/power-platform/products/power-automate/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Power Automate Premium $15/user/month'],
  price_lines:['Microsoft Power Automate Premium seat: USD 15 per user per month']},

 // --- 8. BI & Data Connectors ---
 {product:'Power BI Pro',category:'bi',source_url:'https://www.microsoft.com/en-us/power-platform/products/power-bi/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Power BI Pro $14/user/month','Power BI Premium Per User $24/user/month'],
  price_lines:['Microsoft Power BI Pro seat: USD 14 per user per month','Microsoft Power BI Premium Per User seat: USD 24 per user per month']},
 {product:'Coupler.io',category:'bi',source_url:'https://www.coupler.io/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Starter $49/month billed annually','Active $99/month billed annually'],
  price_lines:['Coupler.io Starter Looker Studio connector on annual plan: USD 49 per month','Coupler.io Active Looker Studio connector on annual plan: USD 99 per month']},
 {product:'Supermetrics',category:'bi',source_url:'https://supermetrics.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Starter $29/month billed annually','Growth $159/month billed annually'],
  price_lines:['Supermetrics Starter connector on annual plan: USD 29 per month','Supermetrics Growth connector on annual plan: USD 159 per month']}
]);

// The imported library (data/vendor-library.json, written by scripts/vendor-library-import.mjs from researched rows,
// each quote re-read on its page). VENDOR_PRICES is every row admitted as research evidence; VENDOR_LIBRARY is every row
// a Blueprint may print from (priced, quote-only, or facts only), read through datedRow() and vendorFact().
// A row with no sourced price, no quote-only finding and no sourced fact says nothing a Blueprint may print: left out.
const says=r=>r.price_lines.length>0||r.quote_only===true||Object.values(r.facts||{}).some(Boolean);
const IMPORTED=Object.freeze(LIBRARY.rows.filter(says).map(r=>Object.freeze({...r})));
const priced=IMPORTED.filter(r=>r.price_lines.length),ready=new Set(priced.filter(r=>r.research_evidence===true).map(r=>r.product));
export const VENDOR_PRICES=Object.freeze([...HAND_ROWS.filter(e=>!ready.has(e.product)),...priced.filter(r=>ready.has(r.product))]);
// The newest row of a product wins: imported priced rows first, then the hand rows they do not replace, then rows with
// no price (quote-only, or facts only) for products the hand list does not hold.
export const VENDOR_LIBRARY=Object.freeze([...priced,...HAND_ROWS.filter(e=>!priced.some(r=>r.product===e.product)),
 ...IMPORTED.filter(r=>!r.price_lines.length&&!HAND_ROWS.some(e=>e.product===r.product))]);

// Tools that publish no list price (design v7, p1b quote-only line, counsel 12 Dec 2026): a Blueprint prints them as
// "priced on request" (line-sets vendor_quote_only), never a price, a band or a range. The 13 planning bands that
// carried guessed figures here are retired. A dated library row with quote_only (VENDOR_LIBRARY) joins this list by code.
export const QUOTE_ONLY_TOOLS=Object.freeze(['Salesforce Einstein','Agentforce','ServiceTitan','Podium','Shopify Plus','Loop Returns','ServiceNow Now Assist','NetSuite','Workday','SAP ERP','Gong','Workato','Tray.io','McLeod TMS','Procore','Slack Enterprise Grid']);
// Usage-billed platforms: the cost depends on the buyer's volume, so no figure prints unless a dated, sourced row and the
// buyer's own volume give one (PD3, PD23).
export const USAGE_BILLED_TOOLS=Object.freeze(['Fivetran','Snowflake','BigQuery','Azure OpenAI','AWS Bedrock','Anthropic API','OpenAI API']);
export const quoteOnlyNames=(library=VENDOR_LIBRARY)=>[...new Set([...QUOTE_ONLY_TOOLS,...library.filter(r=>r?.quote_only===true).map(r=>r.product)])];

// Dated tool privacy & model-training defaults (checked late 2026).
export const TOOL_PRIVACY_CHECKED_AT='late 2026';
export const TOOL_PRIVACY=Object.freeze([
 'ChatGPT Plus (checked late 2026): trains on chats by default; switch off in Settings -> Data controls -> Improve the model for everyone (turn OFF).',
 'ChatGPT Business / Enterprise (checked late 2026): does not train on business workspace inputs by default (Admin workspace settings).',
 'Claude Pro (checked late 2026): check Settings -> Privacy -> Help improve Claude (turn OFF to keep chats out of training).',
 'Claude Team / Enterprise / API (checked late 2026): commercial terms exclude inputs and outputs from model training by default.',
 'Google Workspace with Gemini (checked late 2026): Workspace commercial plans do not use customer data to train foundation models by default.',
 'Microsoft 365 Copilot (checked late 2026): enterprise data protection — prompts and tenant data are not used to train foundation models.',
 'Azure OpenAI Service / AWS Bedrock (checked late 2026): prompts and completions are not used to train foundation models under enterprise terms (BAA available for HIPAA/PHI).',
 'Zendesk AI / Copilot (checked late 2026): does not train public foundation models on customer tickets by default; confirm AI toggles in Admin Center -> AI settings.',
 'Intercom Fin / Freshdesk Freddy / Gorgias AI (checked late 2026): commercial helpdesk tiers isolate tenant ticket data and do not train shared foundation models on customer tickets by default (confirm workspace AI settings).',
 'Slack AI / Notion AI / HubSpot AI (checked late 2026): commercial workspace plans do not train third-party foundation models on customer workspace data by default (confirm Admin AI settings).',
 'ServiceNow / Now Assist (checked late 2026): enterprise tenant data stays inside the customer instance and is not used to train shared foundation models by default (confirm Now Assist opt-in settings with Admin).',
 'Apple Mail / Calendar / Notes (iCloud) (checked late 2026): personal Apple/iCloud data stays in the user\'s Apple account; never connect third-party scraping tools without explicit review.',
 'Zapier / Make / n8n / Power Automate / Coupler.io / Supermetrics (checked late 2026): workflow and reporting pipelines do not train AI models on transferred records; restrict API tokens to least-privilege scopes.'
]);

const day=iso=>iso.slice(0,10);
// The evidence text of one entry: what a reader of the Blueprint appendix and the writer both see.
export function priceListEvidence(e){
 return [`${e.product} prices, from our quarterly price list (checked late 2026, ${day(e.checked_at)}) on the vendor's public pricing page: ${e.source_url}`,
  ...e.price_lines,`The page's own words: ${e.page_words.join(' | ')}`,...(e.evidence||[]).map(x=>`Also on ${x.url}: ${x.page_words.join(' | ')}`),...(e.note?[e.note]:[]),'Prices exclude tax. Confirm the plan and seat count with the vendor before buying.'].join('\n');
}
// Pack names for the same product (data/packs/*.json software lists) -> the library's product name.
const PRODUCT_ALIASES=Object.freeze({Notion:'Notion Business',QuickBooks:'QuickBooks Online',Zendesk:'Zendesk Copilot',ProShop:'ProShop ERP','Global Shop':'Global Shop Solutions',RentManager:'Rent Manager','E2 Shoptech':'E2 Shoptech (ECI E2 MFG)','Infor CloudSuite Distribution':'Infor CloudSuite Distribution (SX.e)'});
// The plain names a listed product is also known by in a plan (Notion for Notion Business): the same row, never another.
export const otherNamesOf=product=>Object.keys(PRODUCT_ALIASES).filter(k=>PRODUCT_ALIASES[k]===product);
export function priceListEntry(product){const name=PRODUCT_ALIASES[product]||product;return VENDOR_PRICES.find(e=>e.product===name&&priceSourced(e))||null;}
// The per-token prices among the evidence supplied to one order: only a row of this dated list (its page and date are the
// row's own), never a scraped line. Typed, so code works out the cost of one run and no model multiplies.
export const tokenPrices=evidence=>(Array.isArray(evidence)?evidence:[]).flatMap(e=>{const row=e?.provenance?.source_type==='dated_price_list'?priceListEntry(e.product):null;
 return row?.token_price&&row.source_url===e.source_url&&Date.parse(row.checked_at)===Date.parse(e.checked_at)?[{product:row.product,checked_at:e.checked_at,...row.token_price}]:[];});
export const fresh=(e,now)=>Date.parse(e.checked_at)<=now&&Date.parse(e.checked_at)>now-PRICE_LIST_MAX_AGE_MS;

// ---- The dated vendor library (design v7 PD23, A4, V17) ----
// A row's checked_at is its "as of" date. What a Blueprint may print about a tool comes only through vendorFact():
// - a row with no valid date, no source page, no checked_by, a date in the future, or a paid relationship is never
//   picked (PD23; A4 paid_relationship must be false for any row printed);
// - a picked row older than PRINT_MAX_AGE_DAYS prints the tool name and "check your plan for {feature}", no price,
//   and raises a digest flag;
// - "to confirm" is an internal library status and never appears in customer copy.
export const PRINT_MAX_AGE_DAYS=180;
const DAY_MS=86400000;
const asOfMs=e=>typeof e?.checked_at==='string'&&/^\d{4}-\d{2}-\d{2}/.test(e.checked_at)?Date.parse(e.checked_at):NaN;
export function datedRow(product,now=Date.now(),rows=VENDOR_LIBRARY){
 const name=PRODUCT_ALIASES[product]||product,e=rows.find(r=>r.product===name);
 if(!e)return null;
 const t=asOfMs(e);
 if(!Number.isFinite(t)||t>now)return null;
 if(!/^https:\/\//.test(e.source_url||'')||!String(e.checked_by||'').trim())return null;
 if(e.paid_relationship!==false)return null;
 return e;
}
const monthYear=ms=>new Date(ms).toLocaleString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
// A price is sourced only when every number in every price line (the product's own name aside) is a number in a quote
// read on the row's pages (page_words and evidence). A row failing this prints no price anywhere (vendorFact,
// priceListEntry), so a figure with no page behind it never reaches a Blueprint.
const numbers=s=>[...String(s).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(m=>Number(m[0].replace(/,(?=\d{3}\b)/g,'').replace(/,$/,''))).filter(Number.isFinite);
export function priceSourced(e){
 const lines=Array.isArray(e?.price_lines)?e.price_lines:[];if(!lines.length||e.quote_only===true)return false;
 const quoted=new Set([...(e.page_words||[]),...(e.evidence||[]).flatMap(x=>x.page_words||[])].flatMap(numbers));
 const own=new Set(numbers(e.product));
 return lines.every(l=>numbers(l).filter(n=>!own.has(n)).every(n=>quoted.has(n)));
}
// One customer-facing fact about a tool. Returns {product, text, priced, as_of, digest}: digest is null when the row
// printed in full, else the internal reason for the founder digest (never shown to the buyer).
export function vendorFact(product,{now=Date.now(),feature='this feature',rows=VENDOR_LIBRARY,seats=null,plan=null,short=false}={}){
 const name=String(product||'').trim(),fallback=`${name}: check your plan for ${feature}.`;
 const e=datedRow(name,now,rows);
 if(!e)return {product:name,text:fallback,priced:false,quote_only:false,as_of:null,digest:`${name}: no dated library row, so no price or feature claim printed`};
 const t=asOfMs(e),age=Math.floor((now-t)/DAY_MS),asOf=monthYear(t);
 if(age>PRINT_MAX_AGE_DAYS)return {product:e.product,text:fallback,priced:false,quote_only:false,as_of:null,digest:`${e.product}: library row is ${age} days old (over ${PRINT_MAX_AGE_DAYS}), price withheld until it is re-dated`};
 // A quote-only row prints no figure, ever, even if a price line slipped into the row.
 if(e.quote_only===true)return {product:e.product,text:`${quoteOnlyLine(e,{seats,plan,short})} (as of ${asOf})`,priced:false,quote_only:true,as_of:asOf,digest:null};
 const lines=priceSourced(e)?e.price_lines.map(l=>`${l} (as of ${asOf})`):[];
 return {product:e.product,text:lines.length?lines.join('\n'):`${e.product} (as of ${asOf}).`,priced:lines.length>0,quote_only:false,as_of:asOf,digest:null};
}
// The quote-only line (vendor_quote_only, or _short) for one row: the vendor's name, the buyer's seat count and the plan
// or modules the card uses; "the [Vendor] partner that serves your area" only for vendors that sell through partners.
export function quoteOnlyLine(e,{seats=null,plan=null,short=false}={}){
 const vendor=String(e?.product||'').trim();if(!vendor)throw new TypeError('quoteOnlyLine needs a vendor row');
 const n=Number.isInteger(seats)&&seats>0?seats:null;
 let t=line(short?'vendor_quote_only_short':'vendor_quote_only');
 if(e.sells_through_partners!==true)t=t.replace(/ \(or the \[Vendor\] partner that serves your area\)/,'');
 t=t.replaceAll('[Vendor]',vendor).replace('[N] users',n?`${n} ${n===1?'user':'users'}`:'the number of users you need')
  .replace('[plan or modules]',String(plan||'').trim()||'the plan or modules you need');
 return t;
}

// The writer-side check (design v7: quote-only tools print no invented figure): a sentence that names a tool priced on
// request beside a currency amount, a band or a range is a finding for that call's rewrite. Code reads structure only:
// a tool name and a figure in one sentence; whether the figure belongs to the tool is not judged, so the rewrite is
// asked to move or drop it. Cost assumptions cost fields have their own shape check (assessment-financial costFieldIssue).
// A spreadsheet cell reference ($O$1) is not money, and a tool's name written as a formula (WORKDAY(...), the Google Sheets
// date function) is not the tool (free run 18 Dec 2026: two Blueprints held over a WORKDAY formula). Names match as written.
// A limit is not a price (6b re-run 19 Dec 2026, functional: code's own access sentence "role without refunds over USD 100,
// ... in Loop Returns" held the Blueprint through three repairs no edit could reach). An amount right after over, under,
// above, below, up to, more than, less than, at least or exceeding is a threshold, unless a billing period or seat follows it.
const AMOUNT=/(?:(?<![A-Za-z])\$|\bUSD\s?)\d[\d,]*(?:\.\d+)?/gi;
const LIMIT_BEFORE=/\b(?:over|under|above|below|up to|more than|less than|at least|exceeding|beyond)\s*$/i;
const BILLED_AFTER=/^\s*(?:\/|a |an |per |each )?\s*(?:mo|month|year|yr|annum|seat|user|licen[cs]e|member)\b|^\s*(?:monthly|yearly|annually)\b/i;
const priceNear=s=>{if(/\bplanning band\b/i.test(s))return true;for(const m of s.matchAll(AMOUNT)){const before=s.slice(0,m.index),after=s.slice(m.index+m[0].length);if(!LIMIT_BEFORE.test(before)||BILLED_AFTER.test(after))return true;}return false;};
const escRe=v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function quoteOnlyFindings(sections,names=quoteOnlyNames()){
 const res=names.map(n=>[n,new RegExp('\\b'+escRe(n)+'\\b(?!\\s*\\()')]),out=[];
 for(const [section,rows] of Object.entries(sections||{}))for(const r of Array.isArray(rows)?rows:[])if(r&&typeof r==='object')for(const [k,v] of Object.entries(r)){
  if(typeof v!=='string'||(section==='Cost assumptions'&&(k==='setup_cost'||k==='recurring_cost')))continue;
  for(const s of v.split(/(?<=[.;!?])\s+|\n+/))for(const [n,re] of res)if(re.test(s)&&priceNear(s)){out.push({section,issue:`${r.workflow_id?r.workflow_id+' ':''}${k} prints a figure beside ${n}, which publishes no price: write that ${n} is priced on request (ask ${n} for a written quote) and give no price, band or range for it.`});break;}
 }
 return out;
}
