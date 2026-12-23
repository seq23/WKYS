import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {contractLibrary,POLICY_VERSION} from '../server/contract-library.mjs';
import {PAGES} from '../site/data.mjs';
import {readdir} from 'node:fs/promises';
import {refundFacts} from '../assets/offer-facts.js';
import {refundFigureProblems} from './lib/refund-figures.mjs';
const read=path=>readFile(path,'utf8');
const policy=await read('public/refund-policy.html');
assert(PAGES.some(p=>p.path==='/refund-policy'));
for(const phrase of [POLICY_VERSION,'Free revision within one week (7 days) of delivery','Within 24 hours of purchase (before delivery)','$1,450 refund','$50 administrative and workspace-provisioning fee','14 calendar days','Non-delivery','Complimentary Blueprints','Transformation and Partnership','non-waivable','hello@wekeepyouspry.com'])assert(policy.includes(phrase),`Policy missing ${phrase}`);
// Risk brain 10 Nov 2026 and her yes 4 Dec 2026: never a test or discount code printed on a customer page.
assert(!/TEST\d+/i.test(policy),'Policy prints a test discount code');
assert(!/no refunds on anything|unconditionally non-refundable|all sales final regardless/.test(policy));
const buy=await read('public/blueprint.html');
assert(buy.includes('href="/refund-policy"'), 'Checkout must expose policy');
assert(/type="checkbox" name="terms" required/.test(buy),'Checkout needs affirmative acceptance');
assert(buy.indexOf('href="/refund-policy"')<buy.indexOf('name="terms"'),'Refund disclosure must precede acceptance');
const faq=await read('public/faq.html');assert(faq.includes('Can I get a refund for a Blueprint?'));assert(faq.includes('/refund-policy'));
const terms=contractLibrary.find(d=>d.kind==='assessment');assert(terms?.body.includes('POLICY '+POLICY_VERSION));
for(const kind of ['website-terms','customer-msa','implementation-sow','private-engagement-sow'])assert(contractLibrary.find(d=>d.kind===kind)?.body.includes('IMPLEMENTATION TERMINATION AND REFUNDS') || kind==='website-terms'&&contractLibrary.find(d=>d.kind===kind)?.body.includes('BLUEPRINT REFUNDS'));
const refundFooter=await read('public/index.html');assert(refundFooter.includes('href="/refund-policy"'),'No global policy footer link');
assert(refundFooter.includes('Spry Labs. All rights reserved.'),'Global footer must include a rights-reserved notice');
const js=await read('assets/assessment-start.js');assert(js.includes("#readiness-result [name=\"discount_code\"]"),'Discount must read from the displayed result step');
// ONE refund constant: every built page states the refund exactly as assets/offer-facts.js refundFacts does (the pages that cannot
// use a build token are checked here, so none can drift). It must find the figures on several pages, never pass on none.
{let found=0;const bad=[];for(const f of (await readdir('public')).filter(n=>n.endsWith('.html'))){const r=refundFigureProblems(await read('public/'+f),refundFacts);found+=r.found;for(const b of r.bad)bad.push(f+': '+b);}
 assert.deepEqual(bad,[],'a page states a refund figure that is not the refund constant');assert(found>=20,'the refund figures were not found on the built pages ('+found+')');}
console.log('P1.7 refund policy, checkout notice, versioned draft and navigation: PASS');
