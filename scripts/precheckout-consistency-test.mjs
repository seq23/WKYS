import assert from 'node:assert/strict';
// Before checkout opens (6 Dec 2026): what the purchase page promises is what the agreement and the refund policy say,
// every customer contact path names one address (hello@), and the Blueprint PDF reads like a finished document:
// sources numbered in the order a reader meets them, one-sentence "Used for" lines, the right running head, and the
// credit worded as the FAQ words it. Run after `npm run build` (reads public/).
import {readFile} from 'node:fs/promises';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {researchAppendix} from '../server/assessment-research.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {pdfExport} from '../server/assessment-exports.mjs';
import {parseBlueprint} from '../assets/blueprint-view.js';
import {contractLibrary,POLICY_VERSION,PRIOR_POLICY_VERSION} from '../server/contract-library.mjs';
import {pdfPages} from './pdf-read.mjs';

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

// ---- 3. The PDF ----
const ready={...answersFixture,automation_scope:'department',finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'2000',finance_setup_usd:'10000',finance_recurring_usd:'500'};
const evidence=[{id:'E1',product:'Vendor Alpha',source_url:'https://alpha.example.com/pricing',checked_at:'2026-12-01T00:00:00Z',evidence_hash:'a'.repeat(64),price_lines:[],capability_lines:['Drafts invoices']},
 {id:'E2',product:'Vendor Beta',source_url:'https://beta.example.com/pricing',checked_at:'2026-12-02T00:00:00Z',evidence_hash:'b'.repeat(64),price_lines:['$40 one-time setup'],capability_lines:['Builds intake forms']}];
const build=(noteLines=0)=>{
 const doc=structureFixture(ready);
 // Stored order cites Beta first (Cost assumptions comes before Three quick wins), but the PDF prints the first quick
 // win on page 4, before Cost assumptions: Alpha is the first source a PDF reader meets.
 doc.sections['Cost assumptions'][0].setup_cost='E2: $40 one-time setup';
 doc.sections['Technology alternatives'][0].verification='E2: Builds intake forms';
 doc.sections['Three quick wins'][0].verification='E1: Drafts invoices';
 const report=attachFinancialModel(renderStructure(doc),ready,{draft:true})+researchAppendix(evidence,doc.sections);
 return {report,pages:pdfPages(pdfExport({report,report_sha256:'f'.repeat(64),published_at:'2026-12-06T02:30:00Z',proposal:'',financial_model:calculateFinancialModel(ready),...(noteLines?{owner_notes:'One more line of the note from our team.\n'.repeat(noteLines).trim()}:{})}))};
};
const {report,pages}=build(),all=pages.map(p=>p.join(' ')).join(' ').replace(/\s+/g,' ');
const firstPage=pages.find(p=>p.includes('Your first step this week')&&p.some(s=>/^steps$/i.test(s)));const first=firstPage.join(' ').replace(/\s+/g,' ');
assert.match(first,/Vendor Alpha lists .Drafts invoices. on its public page \(source 1\)/,'page 4 cites its source as 1');
assert.doesNotMatch(first,/source 2/,'page 4 never prints source 2 before source 1');
assert.ok(all.indexOf('1. Vendor Alpha')>0&&all.indexOf('1. Vendor Alpha')<all.indexOf('2. Vendor Beta'),'appendix numbers Alpha 1, Beta 2');
// The web workspace shows the stored order, where Beta is met first.
const web=parseBlueprint(report).sections.find(s=>s.appendix).appendix.map(a=>a.title);
assert.deepEqual(web,['1. Vendor Beta','2. Vendor Alpha'],'web view keeps stored order');
assert.match(all,/Confirming that Vendor Beta offers .Builds intake forms.; the setup cost .\$40 one-time setup./,'"Used for" is one sentence: lower case after the semicolon');
assert.doesNotMatch(all,/; The (setup|running) cost/,'no capital after a semicolon');
assert.match(all,/the \$1,500 you paid for this Blueprint can count toward the \$10,000 30-day installation for eligible customers/,'closing page words the credit as the FAQ does');
assert.doesNotMatch(all,/Blueprint counts toward the/,'never an unconditional credit');
// Running head: a page that holds a short tail of the part before (the owner's note; the PDF no longer reprints the AI
// handoff) and then opens the sources is headed "Sources we checked".
const head=p=>p[p.lastIndexOf('SPRY AI BLUEPRINT')+1];
let tails=0;
for(let n=1;n<=40;n++){const ps=build(n).pages;for(const p of ps){const at=p.indexOf('Sources we checked');if(at<0||p[0]==='APPENDIX'||p.indexOf('APPENDIX')<0||p.indexOf('APPENDIX')>6)continue;tails++;assert.equal(head(p),'Sources we checked',`note of ${n} lines: running head on the sources page`);}}
assert.ok(tails>0,'the short-tail case was produced (the check is not empty)');
console.log(`PRECHECKOUT_CONSISTENCY_PASS revision in agreement+policy+page+FAQ, hello@ on ${9} paths, sources in print order, ${tails} short-tail running heads`);
