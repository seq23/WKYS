// Dated vendor price list (writer quality v2, item 3, 6 Dec 2026). Five fresh buyer reads of the paid TEST batches saw
// "Unknown" beside every vendor cost: pricing pages write "$20", and research admits only a single "USD 20" line with
// one billing basis, so no scraped page ever yielded a price. Each entry here is the vendor's own pricing page, the
// date it was checked, the page's words, and the same price written in the one form research admits. A Blueprint
// uses an entry only while it is at most PRICE_LIST_MAX_AGE_DAYS old; after that the cost reads "Quote needed" and stays
// out of every total. Re-check a page and move its checked_at only after reading the live page that day.
export const PRICE_LIST_MAX_AGE_DAYS=95;
export const PRICE_LIST_MAX_AGE_MS=PRICE_LIST_MAX_AGE_DAYS*86400000;
export const VENDOR_PRICES=Object.freeze([
 {product:'ChatGPT Business',source_url:'https://help.openai.com/en/articles/8792828-what-is-chatgpt-business',checked_at:'2026-12-06T12:00:00.000Z',
  page_words:['Annual plan: $20 per user per month, billed annually','Monthly plan: $25 per user per month'],
  price_lines:['ChatGPT Business standard seat on the annual plan: USD 20 per user per month','ChatGPT Business standard seat on the monthly plan: USD 25 per user per month']},
 {product:'Claude Team',source_url:'https://claude.com/pricing',checked_at:'2026-12-06T12:00:00.000Z',
  page_words:['$20 Per seat / month if billed annually. $25 if billed monthly.'],
  price_lines:['Claude Team standard seat on the annual plan: USD 20 per seat per month','Claude Team standard seat on the monthly plan: USD 25 per seat per month']},
 {product:'Google Workspace',source_url:'https://workspace.google.com/pricing.html',checked_at:'2026-12-06T12:00:00.000Z',
  page_words:['Mar 20, 2027 - Onwards For all users $7.00 (Starter)','$14.00 (Standard)','$22.00 (Plus)','Price is per user/month'],
  price_lines:['Google Workspace Business Starter: USD 7 per user per month','Google Workspace Business Standard: USD 14 per user per month','Google Workspace Business Plus: USD 22 per user per month'],
  note:'The page also shows half price for all users between 20 Dec 2026 and 20 Mar 2027; the regular prices above are used here.'},
 {product:'ChatGPT Plus',source_url:'https://openai.com/chatgpt/pricing/',checked_at:'2026-12-06T12:00:00.000Z',
  page_words:['Plus $20 / month'],
  price_lines:['ChatGPT Plus individual plan: USD 20 per user per month']},
 {product:'Claude Pro',source_url:'https://claude.com/pricing',checked_at:'2026-12-06T12:00:00.000Z',
  page_words:['Pro $20 / month'],
  price_lines:['Claude Pro individual plan: USD 20 per user per month']},
 {product:'Microsoft 365 Copilot',source_url:'https://www.microsoft.com/en-us/microsoft-365/copilot/copilot-for-work',checked_at:'2026-12-06T12:00:00.000Z',
  page_words:['$30.00 user/month with an annual subscription'],
  price_lines:['Microsoft 365 Copilot add-on on annual commitment: USD 30 per user per month']},
 {product:'Zendesk Copilot',source_url:'https://www.zendesk.com/pricing/',checked_at:'2026-12-06T12:00:00.000Z',
  page_words:['Copilot add-on $50 per agent/month billed annually'],
  price_lines:['Zendesk Copilot add-on on annual plan: USD 50 per agent per month']},
 {product:'Coupler.io',source_url:'https://www.coupler.io/pricing',checked_at:'2026-12-06T12:00:00.000Z',
  page_words:['Starter $49/month billed annually','Active $99/month billed annually'],
  price_lines:['Coupler.io Starter Looker Studio connector on annual plan: USD 49 per month','Coupler.io Active Looker Studio connector on annual plan: USD 99 per month']},
 {product:'Notion Business',source_url:'https://www.notion.com/pricing',checked_at:'2026-12-06T12:00:00.000Z',
  page_words:['Business $20 per member / month billed annually'],
  price_lines:['Notion Business plan including Notion AI on annual plan: USD 20 per member per month']},
 {product:'Zapier',source_url:'https://zapier.com/pricing',checked_at:'2026-12-06T12:00:00.000Z',
  page_words:['Professional starting at $19.99/month billed annually'],
  price_lines:['Zapier Professional starter tier on annual plan: USD 19.99 per month']}
]);

// Dated tool privacy & model-training defaults (checked 6 Dec 2026). Passed to the Blueprint writer so Security and
// permissions tool_data_rules states verified settings instead of telling the buyer "not yet checked".
export const TOOL_PRIVACY_CHECKED_AT='late 2026';
export const TOOL_PRIVACY=Object.freeze([
 'ChatGPT Plus (checked late 2026): trains on chats by default; switch off in Settings -> Data controls -> Improve the model for everyone (turn OFF).',
 'ChatGPT Business / Enterprise (checked late 2026): does not train on business workspace inputs by default (Admin workspace settings).',
 'Claude Pro (checked late 2026): check Settings -> Privacy -> Help improve Claude (turn OFF to keep chats out of training).',
 'Claude Team / Enterprise / API (checked late 2026): commercial terms exclude inputs and outputs from model training by default.',
 'Google Workspace with Gemini (checked late 2026): Workspace commercial plans do not use customer data to train foundation models by default.',
 'Microsoft 365 Copilot (checked late 2026): enterprise data protection — prompts and tenant data are not used to train foundation models.',
 'Azure OpenAI Service (checked late 2026): prompts and completions are not used to train foundation models under Azure Product Terms (BAA available for HIPAA/PHI).',
 'Zendesk AI / Copilot (checked late 2026): does not train public foundation models on customer tickets by default; confirm AI toggles in Admin Center -> AI settings.',
 'Notion AI (checked late 2026): does not train third-party foundation models on workspace content by default (Settings -> Notion AI).',
 'Coupler.io / Looker Studio connectors (checked late 2026): read-only reporting pipeline; no AI model training on transferred rows.'
]);
const day=iso=>iso.slice(0,10);
// The evidence text of one entry: what a reader of the Blueprint appendix and the writer both see.
export function priceListEvidence(e){
 return [`${e.product} prices, from our dated price list. Checked on ${day(e.checked_at)} on the vendor's public pricing page: ${e.source_url}`,
  ...e.price_lines,`The page's own words: ${e.page_words.join(' | ')}`,...(e.note?[e.note]:[]),'Prices exclude tax. Confirm the plan and seat count with the vendor before buying.'].join('\n');
}
export function priceListEntry(product){return VENDOR_PRICES.find(e=>e.product===product)||null;}
export const fresh=(e,now)=>Date.parse(e.checked_at)<=now&&Date.parse(e.checked_at)>now-PRICE_LIST_MAX_AGE_MS;
