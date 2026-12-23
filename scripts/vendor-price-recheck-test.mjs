// Price recheck of 22 Dec 2026: every third-party price below was re-read on the vendor's own page that day.
// This pins the corrected figures (in the order the rows print them), the date, the page and the billing label, so an old
// figure cannot come back unnoticed. Row-by-row sources and quotes are in the PR that made this check.
import assert from 'node:assert/strict';
import {VENDOR_LIBRARY,VENDOR_PRICES,priceSourced,priceListEntry,vendorFact} from '../server/vendor-prices.mjs';

const DATE='2026-12-22T12:00:00.000Z';
// product -> [source url, USD amounts in print order]
const PINS={
 'Slack':['https://slack.com/pricing',[7.25,15]],
 'Jira':['https://www.atlassian.com/software/jira/pricing',[9.7,19.6,1450,2950]],
 'Jira Service Management':['https://www.atlassian.com/collections/service/pricing?bundle=jira-service-management',[26.9,61.6,1350,3100]],
 'Confluence':['https://www.atlassian.com/software/confluence/pricing',[7.15,14.1,1050,2100]],
 'Fathom':['https://www.fathom.ai/pricing',[16,15,25]],
 'Jobber':['https://www.getjobber.com/pricing/',[99,149]],
 'Make':['https://www.make.com/pricing',[21,38,28,51]],
 'Xero':['https://www.xero.com/us/pricing-plans/',[59,97]],
 'Bill.com':['https://www.bill.com/product/pricing',[65,89]],
 'QuickBooks Online':['https://quickbooks.intuit.com/pricing/',[85,140]],
 'Perplexity Pro':['https://www.perplexity.ai/pro',[17,40]],
 'HubSpot':['https://www.hubspot.com/pricing/sales',[20,90]],
 'HoneyBook':['https://www.honeybook.com/pricing',[36,59,129]],
 'Pipedrive':['https://www.pipedrive.com/en/pricing',[14,39,59,79]],
 'Dext':['https://dext.com/us/business/pricing',[25.21,31.5]],
 'Adobe Acrobat':['https://www.adobe.com/acrobat/pricing.html',[14.99,19.99,16.99,23.99]],
 'Freshdesk':['https://www.freshworks.com/freshdesk/pricing/',[55,29]],
 'Coupler.io':['https://www.coupler.io/pricing',[24,99]],
 'Linear':['https://linear.app/pricing',[10,16]],
 'Okta':['https://www.okta.com/pricing/',[6,14,17,1500]],
 'Beehiiv':['https://www.beehiiv.com/pricing',[49,95,59,109]],
 'Supermetrics':['https://supermetrics.com/pricing',[44,177,59,222]],
 'PagerDuty':['https://www.pagerduty.com/pricing/',[21,25]],
 // re-read on 22 Dec with the same figures: only the date moves
 'Klaviyo':['https://www.klaviyo.com/pricing',[20,45]],
 'AWS Bedrock':['https://aws.amazon.com/bedrock/pricing/',[2.2,11]],
 'n8n':['https://n8n.io/pricing/',[20,50]],
};
const amounts=e=>e.price_lines.flatMap(l=>[...l.matchAll(/USD (\d[\d.]*)/g)].map(m=>Number(m[1])));
for(const [product,[url,want]] of Object.entries(PINS)){
 const e=VENDOR_LIBRARY.find(r=>r.product===product);
 assert.ok(e,product+': row exists');
 assert.equal(e.checked_at,DATE,product+': re-read on 22 Dec 2026');
 assert.equal(e.source_url,url,product+': page it was read on');
 assert.deepEqual(amounts(e),want,product+': printed figures');
 assert.ok(priceSourced(e),product+': every figure is in a quote read on the page');
 assert.ok(priceListEntry(product),product+': admitted as priced evidence');
}
// Billing is always labelled: each line names annual, monthly, a user tier, or says the page does not state it.
for(const product of Object.keys(PINS)){
 const e=VENDOR_LIBRARY.find(r=>r.product===product);
 if(['Klaviyo','AWS Bedrock','n8n'].includes(product))continue;
 for(const l of e.price_lines.filter(l=>/USD \d/.test(l)))assert.match(l,/annual|monthly billing|per month|per year|not stated/i,`${product}: ${l} has no billing label`);
}
// Seat minimums and tiers a buyer budgets with are stated.
const text=p=>VENDOR_LIBRARY.find(r=>r.product===p).price_lines.join('\n');
assert.match(text('Fathom'),/Team Edition[^\n]*2 user minimum/);
assert.match(text('Okta'),/contract minimum[^\n]*USD 1500 per year/);
assert.match(text('Okta'),/Adaptive MFA[^\n]*quote needed/);
assert.match(text('Jira'),/at 12 users/);
assert.match(text('Adobe Acrobat'),/for one person[^\n]*\n[^\n]*for one person[^\n]*\n[^\n]*for teams/,'individual lines before team lines, never mixed');
assert.match(text('Bill.com'),/billing period not stated/);
assert.match(text('Jobber'),/regular price after the first 12 months/);
// Figures the vendors no longer show must be gone from every price line.
const GONE={Slack:['12.50','Slack AI add-on'],Jira:['7.53','13.53'],'Jira Service Management':['19.04','47.82'],Confluence:['5.16','9.73'],Fathom:['USD 19 ','USD 15 per user per month$'],
 Okta:['Single Sign-On','SSO seat','Adaptive MFA seat','USD 2 ','USD 6 per user per month$'],PagerDuty:['USD 41','Business seat on annual'],Pipedrive:['Professional','USD 49'],Beehiiv:['Scale','Max plan','USD 39','USD 99'],
 'QuickBooks Online':['USD 65','USD 99'],Xero:['USD 47','USD 80'],Dext:['USD 24 '],'Bill.com':['USD 55','USD 79'],Jobber:['USD 119','USD 249'],Make:['USD 16 per','USD 29'],
 'Coupler.io':['USD 49'],Supermetrics:['USD 29 ','USD 159'],Linear:['USD 8 ','USD 14 '],HoneyBook:['USD 29 ','USD 49 ','USD 109'],HubSpot:['USD 15 '],Freshdesk:['USD 49'],'Adobe Acrobat':['12.99'],'Perplexity Pro':['USD 20 ']};
for(const [p,bad] of Object.entries(GONE))for(const b of bad)assert.ok(!new RegExp(b.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\\\$$/,'$')).test(text(p)),`${p}: stale "${b}" still printed`);
// The imported n8n Cloud row carries the same two figures, re-read the same day.
{const e=VENDOR_LIBRARY.find(r=>r.product==='n8n Cloud');assert.equal(e.checked_at,DATE);assert.deepEqual(amounts(e),[20,50]);assert.ok(priceSourced(e));}
// Rossum: its price page now redirects to Coupa with no price, so the figure is gone and the row is quote-only.
{const r=VENDOR_LIBRARY.find(e=>e.product==='Rossum');
 assert.equal(r.checked_at,DATE);assert.equal(r.quote_only,true);assert.deepEqual(r.price_lines,[]);
 assert.equal(priceListEntry('Rossum'),null,'Rossum is never priced evidence');
 assert.ok(!VENDOR_PRICES.some(e=>e.product==='Rossum'));
 const f=vendorFact('Rossum',{now:Date.parse('2026-12-23T12:00:00Z'),seats:12});
 assert.equal(f.quote_only,true);assert.doesNotMatch(f.text.replace(/\(as of [A-Z][a-z]+ \d{4}\)/,'').replace('12 users',''),/\$|USD|\d/,'no figure beside a quote-only tool');
 assert.ok(!JSON.stringify({p:r.page_words,l:r.price_lines,f:r.facts}).includes('18,000'),'the old figure is in no quote, price line or fact');
 assert.doesNotMatch(f.text,/18,?000/,'the old figure never prints');}
// Cursor was unreadable on 22 Dec (its pricing page redirects away): it keeps its 6 Dec date, never a false re-read.
assert.equal(VENDOR_LIBRARY.find(e=>e.product==='Cursor').checked_at,'2026-12-06T12:00:00.000Z','Cursor was not re-read, so it is not re-dated');
console.log('Vendor price recheck 22 Dec 2026: '+Object.keys(PINS).length+' rows pinned, Rossum quote-only, Cursor not re-read.');
