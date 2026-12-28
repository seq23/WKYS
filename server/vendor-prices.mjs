// Dated vendor price & privacy index across all 11 WKYS buyer types (checked late 2026, refreshed quarterly).
// Published list prices go into VENDOR_PRICES (admitted as priced evidence while under PRICE_LIST_MAX_AGE_DAYS old).
// Custom/enterprise tools with no public list price are QUOTE_ONLY_TOOLS: printed as priced on request, never a figure.
import LIBRARY from '../data/vendor-library.json' with {type:'json'};
import TOOL_INDEX from '../data/tool-index.json' with {type:'json'};
import {line} from './line-sets.mjs';
// The tool index's "not worth buying" verdicts; assessment-research.mjs turns them into what a plan never lists.
export const LEFT_OUT=Object.freeze(TOOL_INDEX.left_out);
export const PRICE_LIST_MAX_AGE_DAYS=95;
export const PRICE_LIST_MAX_AGE_MS=PRICE_LIST_MAX_AGE_DAYS*86400000;
const D='2026-12-06T12:00:00.000Z';
const D22='2026-12-22T12:00:00.000Z'; // rows re-read on the vendor's own page on 22 Dec 2026 (price recheck)
// Who dated a row (PD23 checked_by): rows read by hand on the vendor page say so; the library script stamps its own name
// (scripts/vendor-library.mjs) when it confirms a page still carries a row's page_words.
const BY='read on the vendor pricing page';

const HAND_ROWS=Object.freeze([
 // --- 1. AI Assistants & APIs ---
 {product:'ChatGPT Business',category:'ai',source_url:'https://help.openai.com/en/articles/8792828-what-is-chatgpt-business',checked_at:'2026-12-27T00:00:00.000Z',listed_since:D,checked_by:BY,paid_relationship:false,
  page_words:['You can start a new ChatGPT Business workspace with 1 paid Standard or Premium seat','$25 per user per month if billed monthly and $20 per user per month if billed annually'],
  price_lines:['ChatGPT Business standard seat on the annual plan: USD 20 per user per month','ChatGPT Business standard seat on the monthly plan: USD 25 per user per month'],
  note:'Seats: a new workspace can start with 1 paid seat. Seats are billed monthly or annually, as the buyer chooses.'},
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
  page_words:['$20 if billed monthly'],
  price_lines:['Claude Pro individual plan: USD 20 per user per month']},
 {product:'Microsoft 365 Copilot',category:'ai',source_url:'https://www.microsoft.com/en-us/microsoft-365/copilot/copilot-for-work',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['$30.00 user/month with an annual subscription'],
  price_lines:['Microsoft 365 Copilot add-on on annual commitment: USD 30 per user per month']},
 // Read in the open page on 14 Dec 2026 and again on 22 Dec 2026 (the price tables load by script; a plain fetch of the page shows none). The page
 // has two Anthropic tables: "Global Cross-region Inference" (USD 2.00 and 10.00, may run outside the US) and "Geo and
 // In-region Cross-region Inference". The second is used: a buyer with a US-only data rule can use only that one.
 // token_price: the same two figures, typed, for the cost of one run (server/decided-fills.mjs).
 {product:'AWS Bedrock',category:'ai',source_url:'https://aws.amazon.com/bedrock/pricing/',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Anthropic: On-Demand and Batch pricing, Geo and In-region Cross-region Inference, Region: US East (Ohio)','Price per 1M input tokens | Price per 1M output tokens','Claude Sonnet 5.5 $2.20 $11.00'],
  price_lines:['AWS Bedrock Claude Sonnet 5.5 on demand, geo and in-region inference in US East (Ohio), input: USD 2.20 per 1M tokens','AWS Bedrock Claude Sonnet 5.5 on demand, geo and in-region inference in US East (Ohio), output: USD 11.00 per 1M tokens'],
  token_price:Object.freeze({names:Object.freeze(['AWS Bedrock','Amazon Bedrock']),model:'Claude Sonnet 5.5',terms:'on demand, geo and in-region inference in US East (Ohio)',input_usd:2.2,output_usd:11}),
  note:'Bedrock bills by use, per token, with no seat fee. Each model and region has its own price on the page.'},
 {product:'Perplexity Pro',category:'ai',source_url:'https://www.perplexity.ai/pro',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Pro $17 /month when billed annually','Enterprise Pro starts at $40/month or $400/year per seat'],
  price_lines:['Perplexity Pro individual plan on annual plan: USD 17 per user per month','Perplexity Enterprise Pro seat: USD 40 per seat per month']},
 {product:'GitHub Copilot',category:'ai',source_url:'https://github.com/features/copilot/plans',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Pro $10 per month','Business $19 per user/month','Enterprise $39 per user/month'],
  price_lines:['GitHub Copilot Business seat: USD 19 per user per month','GitHub Copilot Enterprise seat: USD 39 per user per month']},
 {product:'Cursor',category:'ai',source_url:'https://www.cursor.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Pro $20/month','Business $40/user/month'],
  price_lines:['Cursor Pro seat: USD 20 per user per month','Cursor Business seat: USD 40 per user per month']},
 {product:'Fathom',category:'ai',source_url:'https://www.fathom.ai/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Premium $16 /month per user billed annually, $20 billed monthly','Team $15 /month per user billed annually, $19 billed monthly, 2 user minimum','Business $25 /month per user billed annually, $34 billed monthly, 2 user minimum'],
  price_lines:['Fathom Premium meeting notes on annual plan: USD 16 per user per month','Fathom Team Edition on annual plan: USD 15 per user per month, 2 user minimum','Fathom Business on annual plan: USD 25 per user per month, 2 user minimum']},
 {product:'Fireflies.ai',category:'ai',source_url:'https://fireflies.ai/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Pro $10/seat/month billed annually','Business $19/seat/month billed annually'],
  price_lines:['Fireflies Pro seat on annual plan: USD 10 per seat per month','Fireflies Business seat on annual plan: USD 19 per seat per month']},

 // --- 2. Productivity & Collaboration ---
 {product:'Microsoft 365',category:'productivity',source_url:'https://www.microsoft.com/en-us/microsoft-365/business/compare-all-microsoft-365-business-products',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Business Standard $12.50 user/month','Business Premium $22.00 user/month','Enterprise E3 $36.00 user/month'],
  price_lines:['Microsoft 365 Business Standard: USD 12.50 per user per month','Microsoft 365 Business Premium: USD 22 per user per month','Microsoft 365 E3 enterprise seat: USD 36 per user per month']},
 {product:'Slack',category:'productivity',source_url:'https://slack.com/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Pro: $7.25 USD per user / month, when paying annually','Business+: $15 USD per user / month, when paying annually'],
  price_lines:['Slack Pro on annual plan: USD 7.25 per user per month','Slack Business+ on annual plan: USD 15 per user per month']},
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
 {product:'Linear',category:'productivity',source_url:'https://linear.app/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Basic $10 per user/month Billed yearly','Business $16 per user/month Billed yearly'],
  price_lines:['Linear Basic seat on annual plan: USD 10 per user per month','Linear Business seat on annual plan: USD 16 per user per month']},
 {product:'Jira',category:'productivity',source_url:'https://www.atlassian.com/software/jira/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Standard $9.70 per user / month, Bill me Monthly, 12 users','Premium $19.60 per user / month, Bill me Monthly, 12 users','Standard $1,450 per year, Bill me Annually, 11-15 users','Premium $2,950 per year, Bill me Annually, 11-15 users'],
  price_lines:['Jira Standard seat on monthly billing at 12 users: USD 9.70 per user per month (the per-user price changes with the number of users)','Jira Premium seat on monthly billing at 12 users: USD 19.60 per user per month','Jira Standard on annual plan for 11 to 15 users: USD 1450 per year in total','Jira Premium on annual plan for 11 to 15 users: USD 2950 per year in total']},
 {product:'Jira Service Management',category:'productivity',source_url:'https://www.atlassian.com/collections/service/pricing?bundle=jira-service-management',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Standard $26.90 per agent / month, Bill me Monthly, 5 agents','Premium $61.60 per agent / month, Bill me Monthly, 5 agents','Standard $1,350 per year, Bill me Annually, 4-5 agents','Premium $3,100 per year, Bill me Annually, 4-5 agents'],
  price_lines:['Jira Service Management Standard on monthly billing at 5 agents: USD 26.90 per agent per month (the per-agent price changes with the number of agents)','Jira Service Management Premium on monthly billing at 5 agents: USD 61.60 per agent per month','Jira Service Management Standard on annual plan for 4 to 5 agents: USD 1350 per year in total','Jira Service Management Premium on annual plan for 4 to 5 agents: USD 3100 per year in total']},
 {product:'Confluence',category:'productivity',source_url:'https://www.atlassian.com/software/confluence/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Standard $7.15 per user / month, Bill me Monthly, 12 users','Premium $14.10 per user / month, Bill me Monthly, 12 users','Standard $1,050 per year, Bill me Annually, 11-15 users','Premium $2,100 per year, Bill me Annually, 11-15 users'],
  price_lines:['Confluence Standard seat on monthly billing at 12 users: USD 7.15 per user per month (the per-user price changes with the number of users)','Confluence Premium seat on monthly billing at 12 users: USD 14.10 per user per month','Confluence Standard on annual plan for 11 to 15 users: USD 1050 per year in total','Confluence Premium on annual plan for 11 to 15 users: USD 2100 per year in total']},
 {product:'Adobe Acrobat',category:'productivity',source_url:'https://www.adobe.com/acrobat/pricing.html',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Individuals: Standard US$14.99/mo, Pro US$19.99/mo (annual, billed monthly)','Teams per license: Standard US$16.99/mo, Pro US$23.99/mo'],
  price_lines:['Adobe Acrobat Standard for one person on annual plan billed monthly: USD 14.99 per month','Adobe Acrobat Pro for one person on annual plan billed monthly: USD 19.99 per month','Adobe Acrobat Standard for teams on annual plan billed monthly: USD 16.99 per license per month','Adobe Acrobat Pro for teams on annual plan billed monthly: USD 23.99 per license per month']},
 {product:'GitHub Enterprise',category:'productivity',source_url:'https://github.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Enterprise $21 per user/month'],
  price_lines:['GitHub Enterprise Cloud seat: USD 21 per user per month']},
 {product:'Okta',category:'productivity',source_url:'https://www.okta.com/pricing/',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Starter $6 per user/month, billed annually','Core Essentials $14 per user/month, billed annually','Essentials $17 per user/month, billed annually','$1,500 annual contract minimum'],
  price_lines:['Okta Workforce Identity Starter suite (includes single sign-on) on annual plan: USD 6 per user per month','Okta Workforce Identity Core Essentials suite on annual plan: USD 14 per user per month','Okta Workforce Identity Essentials suite (includes Adaptive MFA) on annual plan: USD 17 per user per month','Okta contract minimum on annual plan: USD 1500 per year','Okta Adaptive MFA as an add-on to the Starter suite: no price on the page, quote needed']},
 {product:'PagerDuty',category:'productivity',source_url:'https://www.pagerduty.com/pricing/',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Professional: $25 per user/month monthly, $21 per user/month annual'],
  price_lines:['PagerDuty Professional seat on annual plan: USD 21 per user per month','PagerDuty Professional seat on monthly billing: USD 25 per user per month'],
  note:'PagerDuty no longer lists a Business per-user price; the page now sells platform tiers by the year and Ultimate by quote.'},

 // --- 3. CRM, Sales & Marketing ---
 {product:'HubSpot',category:'crm',source_url:'https://www.hubspot.com/pricing/sales',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Starter: Starts at $7/mo/seat, regular $20/mo/seat; discounts available for new customers only','Professional: Starts at $90/mo/seat'],
  price_lines:['HubSpot Starter seat: USD 20 per seat per month (the regular price, not the new-customer offer; billing period not stated on the page)','HubSpot Sales Hub Professional seat on annual plan: USD 90 per seat per month']},
 {product:'Pipedrive',category:'crm',source_url:'https://www.pipedrive.com/en/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Lite US$14 per seat per month billed annually','Growth US$39 per seat per month billed annually','Premium US$59 per seat per month billed annually','Ultimate US$79 per seat per month billed annually'],
  price_lines:['Pipedrive Lite seat (Essential is now called Lite) on annual plan: USD 14 per seat per month','Pipedrive Growth seat on annual plan: USD 39 per seat per month','Pipedrive Premium seat on annual plan: USD 59 per seat per month','Pipedrive Ultimate seat on annual plan: USD 79 per seat per month']},
 {product:'Apollo.io',category:'crm',source_url:'https://www.apollo.io/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Basic $49/user/month billed annually','Professional $79/user/month billed annually'],
  price_lines:['Apollo Basic seat on annual plan: USD 49 per user per month','Apollo Professional seat on annual plan: USD 79 per user per month']},
 {product:'Klaviyo',category:'crm',source_url:'https://www.klaviyo.com/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Email plan starting at $20/month for up to 500 contacts','$45/month for up to 1,500 contacts'],
  price_lines:['Klaviyo Email starter tier (500 contacts): USD 20 per month','Klaviyo Email growth tier (1500 contacts): USD 45 per month']},
 {product:'Beehiiv',category:'crm',source_url:'https://www.beehiiv.com/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Lite $49/mo billed annually, $59 monthly, up to 1,000 subscribers','Pro $95/mo billed annually, $109 monthly, up to 1,000 subscribers'],
  price_lines:['Beehiiv Lite plan for 1000 subscribers or fewer on annual plan: USD 49 per month','Beehiiv Pro plan for 1000 subscribers or fewer on annual plan: USD 95 per month','Beehiiv Lite plan for 1000 subscribers or fewer on monthly billing: USD 59 per month','Beehiiv Pro plan for 1000 subscribers or fewer on monthly billing: USD 109 per month']},
 {product:'Circle',category:'crm',source_url:'https://circle.so/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Professional $89/month billed annually','Business $199/month billed annually'],
  price_lines:['Circle Professional community plan on annual plan: USD 89 per month','Circle Business plan on annual plan: USD 199 per month']},
 {product:'HoneyBook',category:'crm',source_url:'https://www.honeybook.com/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Billed yearly: Starter $36 (now $30, 15% off)','Essentials $59 (now $38, 35% off)','Premium $129 (now $83, 35% off)'],
  price_lines:['HoneyBook Starter plan on annual plan: USD 36 per month (regular price, before the current sale)','HoneyBook Essentials plan on annual plan: USD 59 per month (regular price, before the current sale)','HoneyBook Premium plan on annual plan: USD 129 per month (regular price, before the current sale)']},

 // --- 4. Support & E-commerce ---
 {product:'Zendesk Copilot',category:'support',source_url:'https://www.zendesk.com/pricing/',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Suite Professional $115 per agent/month billed annually','Copilot add-on $50 per agent/month billed annually'],
  price_lines:['Zendesk Copilot add-on on annual plan: USD 50 per agent per month','Zendesk Suite Professional seat on annual plan: USD 115 per agent per month']},
 {product:'Intercom',category:'support',source_url:'https://www.intercom.com/pricing',checked_at:'2026-12-27T02:38:00.000Z',checked_by:BY,paid_relationship:false,
  page_words:['Pay annually','Intercom helpdesk $29 $19 per seat/mo New customers save 35%','Intercom helpdesk $85 per seat/mo','Intercom helpdesk $132 per seat/mo','Fin AI Agent $0.99 per outcome'],
  price_lines:['Intercom Essential seat on annual plan: USD 29 per seat per month','Intercom Advanced seat on annual plan: USD 85 per seat per month','Intercom Expert seat on annual plan: USD 132 per seat per month','Intercom Fin AI Agent: USD 0.99 per outcome','Intercom Essential offer for new customers, not the list price: USD 19 per seat/mo, new customers save 35%']},
 {product:'Freshdesk',category:'support',source_url:'https://www.freshworks.com/freshdesk/pricing/',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Pro: $55/agent/month, billed annually','Freddy AI Copilot $29 /agent/month'],
  price_lines:['Freshdesk Pro seat on annual plan: USD 55 per agent per month','Freshdesk Freddy AI Copilot add-on: USD 29 per agent per month']},
 {product:'Gorgias',category:'support',source_url:'https://www.gorgias.com/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Starter $10/month (50 tickets)','Basic $50/month (300 tickets)','Pro $300/month (2,000 tickets)'],
  price_lines:['Gorgias Basic helpdesk plan (300 tickets): USD 50 per month','Gorgias Pro helpdesk plan (2000 tickets): USD 300 per month']},

 // --- 5. Finance & Bookkeeping ---
 {product:'QuickBooks Online',category:'finance',source_url:'https://quickbooks.intuit.com/pricing/',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Essentials $42.50/mo, 50% off for 3 months, original price $85','Plus $70/mo, 50% off for 3 months, original price $140'],
  price_lines:['QuickBooks Online Essentials: USD 85 per month (regular price, not the 50% offer for the first 3 months)','QuickBooks Online Plus: USD 140 per month (regular price, not the 50% offer for the first 3 months)']},
 {product:'Xero',category:'finance',source_url:'https://www.xero.com/us/pricing-plans/',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Growing usually $59 per month','Established then $97 per month'],
  price_lines:['Xero Growing plan: USD 59 per month (regular price, not the new-customer introductory offer)','Xero Established plan: USD 97 per month (regular price, not the new-customer introductory offer)']},
 {product:'Dext',category:'finance',source_url:'https://dext.com/us/business/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Annual $25.21 Per Month, $302.50 billed annually','Monthly $31.50 Per Month USD, Excludes Tax','250 Documents, 5 Users'],
  price_lines:['Dext Business at 250 documents and 5 users on annual plan: USD 25.21 per month','Dext Business at 250 documents and 5 users on monthly billing: USD 31.50 per month']},
 {product:'Bill.com',category:'finance',source_url:'https://www.bill.com/product/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Team $65 user/month','Corporate $89 user/month'],
  price_lines:['Bill.com Team AP/AR seat: USD 65 per user per month (billing period not stated on the page)','Bill.com Corporate seat: USD 89 per user per month (billing period not stated on the page)']},

 // --- 6. Field Service & Vertical Ops ---
 {product:'Jobber',category:'vertical',source_url:'https://www.getjobber.com/pricing/',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Connect: $75/mo billed annually for 12 months, then $99/mo billed annually, 1 user','Grow: $112/mo billed annually for 12 months, then $149/mo billed annually, 1 user'],
  price_lines:['Jobber Connect field service plan on annual plan: USD 99 per month for 1 user (the regular price after the first 12 months)','Jobber Grow plan on annual plan: USD 149 per month for 1 user (the regular price after the first 12 months)']},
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
 {product:'Make',category:'automation',source_url:'https://www.make.com/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Pro $21/mo billed annually, $28 billed monthly, 10,000 credits per month','Teams $38/mo billed annually, $51 billed monthly, 10,000 credits per month'],
  price_lines:['Make Pro automation tier at 10000 credits per month on annual plan: USD 21 per month','Make Teams automation tier at 10000 credits per month on annual plan: USD 38 per month','Make Pro automation tier at 10000 credits per month on monthly billing: USD 28 per month','Make Teams automation tier at 10000 credits per month on monthly billing: USD 51 per month']},
 {product:'n8n',category:'automation',source_url:'https://n8n.io/pricing/',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Starter $20/month billed annually','Pro $50/month billed annually'],
  price_lines:['n8n Cloud Starter on annual plan: USD 20 per month','n8n Cloud Pro on annual plan: USD 50 per month']},
 {product:'Microsoft Power Automate',category:'automation',source_url:'https://www.microsoft.com/en-us/power-platform/products/power-automate/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Power Automate Premium $15/user/month'],
  price_lines:['Microsoft Power Automate Premium seat: USD 15 per user per month']},

 // --- 8. BI & Data Connectors ---
 {product:'Power BI Pro',category:'bi',source_url:'https://www.microsoft.com/en-us/power-platform/products/power-bi/pricing',checked_at:D,checked_by:BY,paid_relationship:false,
  page_words:['Power BI Pro $14/user/month','Power BI Premium Per User $24/user/month'],
  price_lines:['Microsoft Power BI Pro seat: USD 14 per user per month','Microsoft Power BI Premium Per User seat: USD 24 per user per month']},
 {product:'Coupler.io',category:'bi',source_url:'https://www.coupler.io/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Starter $24/month billed annually ($32 monthly)','Active $99/month billed annually ($132 monthly)'],
  price_lines:['Coupler.io Starter plan (Looker Studio is a destination on every plan) on annual plan: USD 24 per month','Coupler.io Active plan (Looker Studio is a destination on every plan) on annual plan: USD 99 per month']},
 {product:'Supermetrics',category:'bi',source_url:'https://supermetrics.com/pricing',checked_at:D22,checked_by:BY,paid_relationship:false,
  page_words:['Starter From $59 monthly / $44 yearly','Growth From $222 monthly / $177 yearly'],
  price_lines:['Supermetrics Starter on annual plan, entry price (the page marks it as a starting price): USD 44 per month','Supermetrics Growth on annual plan, entry price (the page marks it as a starting price): USD 177 per month','Supermetrics Starter on monthly billing, entry price: USD 59 per month','Supermetrics Growth on monthly billing, entry price: USD 222 per month']}
]);

// The imported library (data/vendor-library.json, written by scripts/vendor-library-import.mjs from researched rows,
// each quote re-read on its page). VENDOR_PRICES is every row admitted as research evidence; VENDOR_LIBRARY is every row
// a Blueprint may print from (priced, quote-only, or facts only), read through datedRow() and vendorFact().
// A row with no sourced price, no quote-only finding and no sourced fact says nothing a Blueprint may print: left out.
const says=r=>r.price_lines.length>0||r.quote_only===true||Object.values(r.facts||{}).some(Boolean);
const IMPORTED=Object.freeze(LIBRARY.rows.filter(says).map(r=>Object.freeze({...r})));
const priced=IMPORTED.filter(r=>r.price_lines.length),ready=new Set(priced.filter(r=>r.research_evidence===true).map(r=>r.product));
const READ=[...HAND_ROWS.filter(e=>!ready.has(e.product)),...priced.filter(r=>ready.has(r.product))];
// The tool index (data/tool-index.json, written by scripts/tool-index.mjs): tools worth buying, each price read on the
// vendor's own page on checked_on. A product the library already holds keeps its library row and takes only a verdict.
const HELD=new Set([...IMPORTED,...HAND_ROWS].map(r=>r.product));
const INDEXED=Object.freeze(TOOL_INDEX.rows.filter(r=>!HELD.has(r.product)).map(r=>Object.freeze({...r,checked_at:r.checked_on+'T00:00:00.000Z',checked_by:'WKYS tool index',paid_relationship:false,research_evidence:true})));
export const VENDOR_PRICES=Object.freeze([...READ,...INDEXED.filter(r=>r.quote_only!==true)]);
// Buy, or configure/build instead: the verdict on one tool, from its V row or its own index row.
export function verdictOf(product,index=TOOL_INDEX){const v=index.verdicts?.[product]||index.rows.find(r=>r.product===product);
 return v?.buy_when?{buy_when:v.buy_when,instead_when:v.instead_when,hard_to_rebuild:v.hard_to_rebuild,lock_in:v.lock_in,free_tier:v.free_tier}:null;}
// Where a tool keeps the buyer's data, whether it trains on it, how it comes out and single sign-on: only what the
// vendor's own page says, and a part no page stated is said to be unstated, never filled in.
export const HANDLING=Object.freeze(['residency','training','export','sso']);
export function dataHandlingOf(product,index=TOOL_INDEX){const d=index.data_handling?.[product];if(!d)return null;
 return {checked_on:d.checked_on,...Object.fromEntries(HANDLING.map(k=>[k,d[k]?{vendor_says:d[k].says,source_url:d[k].source_url}:'not stated on the vendor page we read']))};}
// The newest row of a product wins: imported priced rows first, then the hand rows they do not replace, then rows with
// no price (quote-only, or facts only) for products the hand list does not hold.
export const VENDOR_LIBRARY=Object.freeze([...priced,...HAND_ROWS.filter(e=>!priced.some(r=>r.product===e.product)),
 ...IMPORTED.filter(r=>!r.price_lines.length&&!HAND_ROWS.some(e=>e.product===r.product)),...INDEXED]);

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
 if(e.quote_only===true)return [`${e.product}, from our tool index (checked late 2026, ${day(e.checked_at)}) on the vendor's public page: ${e.source_url}`,
  `${e.product} shows no price on that page: it is quoted on request. Give no figure, band or range for it.`,`The page's own words: ${e.page_words.join(' | ')}`,'Ask the vendor for a written quote before buying.'].join('\n');
 return [`${e.product} prices, from our ${e.checked_by==='WKYS tool index'?'tool index':'quarterly price list'} (checked late 2026, ${day(e.checked_at)}) on the vendor's public page: ${e.source_url}`,
  ...e.price_lines,`The page's own words: ${e.page_words.join(' | ')}`,...(e.evidence||[]).map(x=>`Also on ${x.url}: ${x.page_words.join(' | ')}`),...(e.note?[e.note]:[]),'Prices exclude tax. Confirm the plan and seat count with the vendor before buying.'].join('\n');
}
// Pack names for the same product (data/packs/*.json software lists) -> the library's product name.
const PRODUCT_ALIASES=Object.freeze({Notion:'Notion Business',QuickBooks:'QuickBooks Online',Zendesk:'Zendesk Copilot',ProShop:'ProShop ERP','Global Shop':'Global Shop Solutions',RentManager:'Rent Manager','E2 Shoptech':'E2 Shoptech (ECI E2 MFG)','Infor CloudSuite Distribution':'Infor CloudSuite Distribution (SX.e)'});
// The plain names a listed product is also known by in a plan (Notion for Notion Business): the same row, never another.
export const otherNamesOf=product=>Object.keys(PRODUCT_ALIASES).filter(k=>PRODUCT_ALIASES[k]===product);
export function priceListEntry(product){const name=PRODUCT_ALIASES[product]||product;return VENDOR_PRICES.find(e=>e.product===name&&priceSourced(e))||null;}
// What research may look up by name: every priced row, and a tool-index row priced on request (no figure to print).
export const LISTABLE=Object.freeze([...VENDOR_PRICES,...INDEXED.filter(r=>r.quote_only===true)]);
export function listEntry(product){const name=PRODUCT_ALIASES[product]||product;return priceListEntry(product)||LISTABLE.find(e=>e.quote_only===true&&e.product===name)||null;}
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
  for(const s of v.split(/(?<=[.;!?])\s+|\n+/))for(const [n,re] of res)if(re.test(s)&&priceNear(s)){out.push({section,issue:`${r.workflow_id?r.workflow_id+' ':''}${k} prints a figure beside ${n}, which publishes no price: write that ${n} is priced on request (ask ${n} for a written quote) and give no price, band or range for it.`,red:true});break;}
 }
 return out;
}
// A tool the dated list prices is never printed as "not priced" or "price not verified" (a buyer's read, 26 Dec 2026).
// Code checks this exactly: the claim's own clause names the tool, or, in the four-option tradeoff, the clause names
// none and the same BUY:/CONFIGURE:/BUILD:/HYBRID: part of that workflow's record does.
const UNPRICED=/\b(?:not (?:been |yet )?priced|unpriced|(?:price|pricing)\b[^.;:,]{0,30}?\b(?:not (?:yet )?(?:verified|known|confirmed|checked|available)|unverified|unknown))\b/i;
const OPTION_PART=/\b(BUY|CONFIGURE|BUILD|HYBRID):/g;
const optionParts=text=>{const t=String(text||''),at=[...t.matchAll(OPTION_PART)];return at.map((m,i)=>({label:m[1],start:m.index,text:t.slice(m.index,at[i+1]?.index??t.length)}));};
const currentlyPriced=(rows,now)=>rows.filter(r=>datedRow(r.product,now,rows)===r&&priceSourced(r)&&now-asOfMs(r)<=PRINT_MAX_AGE_DAYS*DAY_MS);
export function priceClaimFindings(sections,now=Date.now(),rows=VENDOR_LIBRARY){
 // "Make" is also an English word: it counts as the product only when it is not opening a sentence or a part.
 const res=currentlyPriced(rows,now).flatMap(r=>[r.product,...otherNamesOf(r.product)].map(n=>[n,new RegExp((n==='Make'?'(?<!^|[.;:!?]\\s)':'')+'\\b'+escRe(n)+'\\b')]));
 const named=text=>res.find(([,re])=>re.test(text))?.[0],out=[];
 for(const [section,list] of Object.entries(sections||{}))for(const r of Array.isArray(list)?list:[])if(r&&typeof r==='object')for(const [k,v] of Object.entries(r)){
  if(typeof v!=='string')continue;
  for(const clause of v.matchAll(/(?:[^.;!?\n]|[.;!?](?!\s))+/g)){
   if(!UNPRICED.test(clause[0]))continue;
   let name=named(clause[0]);
   if(!name&&(k==='tradeoff'||k==='approach')){const label=optionParts(v).filter(p=>p.start<=clause.index+clause[0].search(UNPRICED)).at(-1)?.label;
    if(label)name=named(['approach','tradeoff'].flatMap(f=>optionParts(r[f]).filter(p=>p.label===label).map(p=>p.text)).join(' '));}
   if(name){out.push({section,issue:`${r.workflow_id?r.workflow_id+' ':''}${k} says a price is missing or not verified where ${name} is meant, and the dated price list prices ${name}: drop that claim. Its price belongs in Cost assumptions; here say what the choice adds or costs without calling the price unknown.`});break;}
  }
 }
 return out;
}
