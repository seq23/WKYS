import assert from 'node:assert/strict';
// Before checkout opens (6 Dec 2026): what the purchase page promises is what the agreement and the refund policy say,
// every customer contact path names one address (hello@), and the Blueprint PDF reads like a finished document:
// sources numbered in the order a reader meets them, one-sentence "Used for" lines, the right running head, and the
// credit worded as the FAQ words it. Run after `npm run build` (reads public/).
import {readFile} from 'node:fs/promises';
import {volumeText} from './volume-text.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
import {contractLibrary,POLICY_VERSION,PRIOR_POLICY_VERSION} from '../server/contract-library.mjs';

const read=p=>readFile(p,'utf8');
const text=html=>html.replace(/<\/?(strong|a|em|b|span)\b[^>]*>/g,'').replace(/<[^>]*>/g,' ').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ');

// ---- 1. The one guarantee, word for word, in every place a buyer reads terms ----
const PROMISE="If anything in your Blueprint is unclear or doesn't fit your business";
const agreement=contractLibrary.find(d=>d.kind==='assessment').body;
assert.match(agreement,/FREE REVISION\. If anything in the delivered Blueprint is unclear or does not fit the customer's business, the customer may say so by email to hello@wekeepyouspry\.com within seven calendar days \(one week\) after delivery, and SPRY will revise the Blueprint at no charge; delivery means the day the Blueprint is published in the customer's private workspace\./,'agreement: free revision with its start point');
assert.match(agreement,/It does not plan additional workflows: workflows the Blueprint lists by rank without a full plan \(a Blueprint plans at most 15 workflows in full\) are covered only by a separately purchased Blueprint\./,'agreement: over-15 workflows are not a revision');
assert.ok(agreement.includes('POLICY '+POLICY_VERSION),'agreement cites the policy version that carries the 24-hour pre-delivery refund and free revision');
assert.doesNotMatch(agreement,/Cal\.com/,'agreement: the call is requested by email, never only through a scheduler that may be off');
const policy=text(await read('public/refund-policy.html'));
assert.ok(policy.includes(PROMISE+', tell us and we revise it free, within one week.'),'policy: the owner sentence');
assert.ok(policy.includes('The week starts the day your Blueprint is delivered to your private workspace'),'policy: start point');
assert.ok(policy.includes('a Blueprint plans at most 15 workflows in full, and any workflows it lists by rank beyond those need a separate Blueprint'),'policy: over-15 excluded');
assert.ok(policy.includes('Policy version: '+POLICY_VERSION),'policy: the version the agreement cites');
// Additive: the replaced versions stay readable, unchanged below their banners.
const v5=await read('public/refund-policy-2026-12-07-v5.html');
assert.ok(text(v5).includes('Policy version: 2026-12-07-v5. It updates the 24-hour pre-delivery Blueprint cancellation refund'),'v5 kept as published');
assert.ok(text(v5).includes('The Blueprint is an advisory design and decision document'),'v5 is not rewritten');
assert.match(v5,/<meta name="robots" content="noindex/,'the replaced v5 version is not indexed');
const v2=await read('public/refund-policy-2026-12-01-v2.html');
assert.ok(text(v2).includes('Policy version: 2026-12-01-v2. These are the published standard refund terms'),'v2 kept as published');
assert.ok(!text(v2).includes('Free revision within one week'),'v2 is not rewritten');
assert.match(v2,/<meta name="robots" content="noindex/,'the replaced v2 version is not indexed');
const v3=await read('public/refund-policy-2026-12-06-v3.html');
assert.ok(text(v3).includes('Policy version: 2026-12-06-v3. It adds the free revision'),'v3 kept as published');
assert.ok(text(v3).includes('Before substantive work starts: You may request cancellation and a full refund'),'v3 is not rewritten');
assert.match(v3,/<meta name="robots" content="noindex/,'the replaced v3 version is not indexed');
const v4=await read('public/refund-policy-2026-12-06-v4.html');
assert.ok(text(v4).includes('Policy version: 2026-12-06-v4. It updates the Blueprint cancellation window'),'v4 kept as published');
assert.ok(text(v4).includes('Within 24 hours of purchase (before delivery): You may request cancellation and a full refund'),'v4 is not rewritten');
assert.match(v4,/<meta name="robots" content="noindex/,'the replaced v4 version is not indexed');
const rawPolicy=await read('public/refund-policy.html');
assert.ok(rawPolicy.includes('href="/refund-policy-'+PRIOR_POLICY_VERSION+'"'),'current policy links the replaced v6 version');
assert.ok(rawPolicy.includes('href="/refund-policy-2026-12-07-v5"'),'current policy links the replaced v5 version');
assert.ok(rawPolicy.includes('href="/refund-policy-2026-12-06-v4"'),'current policy links the replaced v4 version');
assert.ok(rawPolicy.includes('href="/refund-policy-2026-12-06-v3"'),'current policy links the replaced v3 version');
assert.ok(rawPolicy.includes('href="/refund-policy-2026-12-01-v2"'),'current policy links the replaced v2 version');
const buy=text(await read('public/ai-opportunity-assessment.html'));
assert.ok(buy.includes('Refund terms: Cancel within 24 hours of purchase (before delivery) for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee).'),'purchase page: refund line');
assert.ok(agreement.includes('may be canceled within 24 hours of purchase, provided the Blueprint has not yet been delivered, for a $1,450 refund (the $1,500 Blueprint fee less a flat $50 administrative and workspace-provisioning fee)'),'agreement: the same refund point');
assert.ok(policy.includes('Within 24 hours of purchase (before delivery): You may request cancellation within 24 hours of purchase, provided your Blueprint has not yet been delivered, for a $1,450 refund (the $1,500 Blueprint fee less a flat $50 administrative and workspace-provisioning fee).'),'policy: the same refund point');
assert.ok(buy.includes(PROMISE+', we revise it free within one week of delivery.'),'purchase page quiet refund note carries the revision and its start');
assert.ok(!buy.includes('Cal.com'),'purchase page: the call is asked for by email');
const faq=text(await read('public/faq.html'));
assert.ok(faq.includes('Cancel within 24 hours of purchase (before delivery) for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee).'),'FAQ refund answer carries the 24-hour rule');
assert.ok(faq.includes(PROMISE+', tell us within one week of delivery and we revise it free.'),'FAQ refund answer carries the revision');
const siteTerms=text(await read('public/terms.html'));
assert.ok(siteTerms.includes('cancellation within 24 hours of purchase (before delivery) receives a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee)'),'Website terms carry the 24-hour rule');

// ---- 2. One contact address on every customer path ----
for(const f of ['public/assessment-return.html','public/client.html','public/assets/marketing-preferences.js','public/assets/funnel-client.js','supabase/auth-email/invite.html','supabase/auth-email/magic-link.html','server/launch.mjs','server/fulfillment.mjs','server/automation.mjs']){
 const s=await read(f);assert.ok(!s.includes('concierge@'),f+' still names concierge@');assert.ok(s.includes('hello@wekeepyouspry.com'),f+' names hello@');}
for(const f of ['server/launch.mjs','server/fulfillment.mjs','server/commercial.mjs','server/automation.mjs'])
 assert.match(await read(f),/from:env\.SPRY_EMAIL_FROM,reply_to:REPLY_TO,to:\[(contact\.email|recipient\.email|to|c\.email)\]/,f+': customer replies go to hello@');
assert.equal((await import('../server/contact.mjs')).REPLY_TO,'hello@wekeepyouspry.com');
assert.ok((await read('public/assets/funnel-client.js')).includes("a.booking_url?'Optional: request a 45-minute consultation")&&(await read('public/assets/funnel-client.js')).includes('Ask for it at hello@wekeepyouspry.com.'),'workspace: with no scheduler the call is asked for by email, as the PDF says');

// ---- 3. The volumes (P6: the old PDF and its sources appendix are retired) ----
// Neither volume words the installation credit as unconditional.
const {pub:vpub,answers:vans}=await fixturePublication(),vol=await volumeText(vpub,vans);
for(const [n,t] of [['blueprint',vol.blueprint],['workbook',vol.workbook]]){assert.ok(t.length>5000,n+' volume read');assert.doesNotMatch(t,/Blueprint counts toward the/,n+': never an unconditional credit');}
console.log(`PRECHECKOUT_CONSISTENCY_PASS revision in agreement+policy+page+FAQ, hello@ on ${9} paths, no unconditional credit in either volume`);
