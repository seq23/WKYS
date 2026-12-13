import assert from 'node:assert/strict';
// Policy version 2026-12-12-v6 (frozen v7 design PD65-PD72, PD145, PD148, IF45; counsel panel, personal counsel last),
// v7 (US-only billing, health clause) and v8 (figures wording in the advisory clause, proven backup row on the privacy page).
// One policy version, cited the same everywhere, and every legal surface says what the deletion code does
// (supabase/retention-v7.sql: answers 7 days; supabase/file-deletion-v7.sql: files 14 days after the latest delivery,
// holds, disputes and revisions wait, early delete on request). Safety and legal lines are pinned word for word; the
// rest is judged by meaning. Run after `npm run build` (reads public/).
import {readFileSync,existsSync} from 'node:fs';
import {contractLibrary,POLICY_VERSION,PRIOR_POLICY_VERSION,REVISION_SENTENCE,REMEDY_SENTENCE,PROVIDER_SENTENCE} from '../server/contract-library.mjs';
import {CHECKOUT} from '../site/trust-blocks.mjs';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {pdfExport} from '../server/assessment-pdf.mjs';
import {pdfPages} from './pdf-read.mjs';

const read=p=>readFileSync(p,'utf8');
const text=html=>html.replace(/<\/?(strong|a|em|b|span|code)\b[^>]*>/g,'').replace(/<[^>]*>/g,' ').replace(/&#39;|&rsquo;|’/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ');
const doc=k=>contractLibrary.find(d=>d.kind===k).body;
const agreement=doc('assessment'),privacyRecord=doc('privacy-policy'),consent=doc('ai-consent');
const privacy=text(read('public/privacy.html')),terms=text(read('public/terms.html')),refund=text(read('public/refund-policy.html'));
const it=text(read('public/for-your-it-and-security-team.html'));

// ---- 1. Pinned word for word (V25): PD67's revision and remedy sentences, PD145's provider sentence ----
assert.equal(REVISION_SENTENCE,'Ask within 7 days of delivery; on day 7 we delete our working copy of your answers and can no longer make free changes. We still fix errors for 14 days (see below).');
assert.equal(REMEDY_SENTENCE,'We delete our working copy of your answers on day 7; the copy inside your download files is deleted with them on day 14. To fix an error after day 7, send us the your-answers.json from your files.');
assert.equal(PROVIDER_SENTENCE,'Our AI providers keep inputs for a limited period stated in their terms, listed with dates on our privacy page (longer if their safety systems flag an input or a law or court requires it), and do not train on them; we cannot delete their copies early.');
const s3=refund.slice(refund.indexOf('3. Free revision'),refund.indexOf('4. Non-delivery'));
assert.ok(s3.length>100,'refund policy has a section 3');
assert.ok(s3.includes(REVISION_SENTENCE),'refund section 3: PD67 revision sentence');
assert.ok(s3.includes(REMEDY_SENTENCE),'refund section 3: V25 remedy sentence');
assert.ok(s3.indexOf(REVISION_SENTENCE)<s3.indexOf(REMEDY_SENTENCE),'"see below" points at the remedy sentence that follows');
for(const [name,body] of [['agreement',agreement]])for(const line of [REVISION_SENTENCE,REMEDY_SENTENCE])assert.ok(body.includes(line),name+': '+line.slice(0,30));
for(const [name,body] of [['privacy page',privacy],['IT page',it],['agreement',agreement],['privacy record',privacyRecord],['AI consent',consent]])assert.ok(body.includes(PROVIDER_SENTENCE),name+': PD145 provider sentence');

// ---- 2. One policy version: the refund page, the agreement, the PDF notice and the activation step move together ----
assert.match(POLICY_VERSION,/^2026-12-12-v8$/);
assert.ok(refund.includes('Policy version: '+POLICY_VERSION),'refund page cites the current version');
assert.ok(agreement.includes('POLICY '+POLICY_VERSION),'agreement cites the current version');
assert.ok(!agreement.includes(PRIOR_POLICY_VERSION),'agreement no longer cites the old version');
const activation=read('scripts/activation/shared-wkys.mjs');
assert.match(activation,/'POLICY '\+POLICY_VERSION/,'activation publishes only a library text citing the current version');
assert.ok(!/2026-12-07-v5/.test(activation),'activation names no stale version');
// Older acceptances stay readable: the replaced refund page is kept, unchanged under its banner, and not indexed.
const V5='2026-12-07-v5',v5raw=read('public/refund-policy-'+V5+'.html'),v5=text(v5raw);
assert.ok(v5.includes('Policy version: '+V5+'.')&&v5.includes('Free revision within one week of delivery'),'v5 kept as published');
assert.ok(v5.includes('A purchase accepted under version '+V5+' keeps these terms'),'v5 banner says its buyers keep it');
assert.match(v5raw,/<meta name="robots" content="noindex/);
assert.ok(read('public/refund-policy.html').includes('href="/refund-policy-'+V5+'"'),'current policy links v5');
const v6raw=read('public/refund-policy-'+PRIOR_POLICY_VERSION+'.html'),v6=text(v6raw);
assert.ok(v6.includes('Policy version: '+PRIOR_POLICY_VERSION+'.')&&v6.includes(REVISION_SENTENCE),'v6 kept as published');
assert.ok(v6.includes('A purchase accepted under version '+PRIOR_POLICY_VERSION+' keeps these terms'),'v6 banner says its buyers keep it');
assert.match(v6raw,/<meta name="robots" content="noindex/);
assert.ok(read('public/refund-policy.html').includes('href="/refund-policy-'+PRIOR_POLICY_VERSION+'"'),'current policy links v6');
assert.ok(existsSync('public/terms-2026-12-12-v3.html')&&read('public/terms.html').includes('href="/terms-2026-12-12-v3"'),'replaced website terms v3 kept and linked');
assert.ok(existsSync('public/terms-2026-12-07-v2.html')&&read('public/terms.html').includes('href="/terms-2026-12-07-v2"'),'replaced website terms kept and linked');

// ---- 3. The PDF notices (real render): design v7 R4's 11 notices from server/line-sets.mjs (word for word there) ----
const ready={...answersFixture,automation_scope:'department',finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'2000',finance_setup_usd:'10000',finance_recurring_usd:'500'};
const pages=pdfPages(pdfExport({report:attachFinancialModel(renderStructure(structureFixture(ready)),ready,{draft:true}),report_sha256:'f'.repeat(64),published_at:'2026-12-12T02:30:00Z',proposal:'',financial_model:calculateFinancialModel(ready)}));
const flatPages=pages.map(p=>p.join(' ').replace(/\s+/g,' ')),at=flatPages.findIndex(p=>p.includes('1. What this is.'));
assert.ok(at>=0,'the notices page prints');
const notices=flatPages.slice(at).join(' ');
assert.ok(notices.includes('standalone planning deliverable')&&!/advisory deliverable/i.test(notices),'notice 1: planning deliverable');
{const {line}=await import('../server/line-sets.mjs');const n4=line('notice_4').replace('{N}','7');
 assert.ok(notices.includes(n4),'notice 4: the v7 privacy and deletion notice, word for word (7-day answers, 14-day download, no-content record)');}
// ---- 4. Every surface says what the deletion code does (meaning, not phrasing) ----
const surfaces=[['privacy page',privacy],['agreement',agreement],['privacy record',privacyRecord],['AI consent',consent]];
for(const [name,t] of surfaces){
 assert.match(t,/(intake answers|answers)[^.]*7 days after delivery/i,name+': answers deleted 7 days after delivery');
 assert.match(t,/14 days after the latest delivery/i,name+': files deleted 14 days after the latest delivery');
 assert.match(t,/legal hold/i,name+': a legal hold makes deletion wait');
 assert.match(t,/(payment )?dispute/i,name+': an open dispute makes deletion wait');
 assert.match(t,/(sooner|earlier)/i,name+': early delete on request');
 assert.match(t,/record of (your|the) order,? with no intake answers/i,name+': what is kept has no contents');
 assert.match(t,/before (this version|policy version|Policy )/i,name+': older orders keep their terms');
 // Counsel limits (PD70, PD149): a backup period only in the proven privacy row (v8, asserted below), no unbuilt
 // 7-year deletion, no absolute claims.
 assert.doesNotMatch(t,/backups? (roll off|expire) within \d|within \{N\}/i,name+': no backup-window number');
 assert.doesNotMatch(t,/(record|order|we keep|we delete)[^.]{0,80}\b(7|seven) years/i,name+': no 7-year deletion promise for our record (no job deletes it); a provider\'s own published period may name years');
 assert.doesNotMatch(t,/nothing is kept|keep nothing|zero retention|zero data|deleted (immediately|instantly)|all data is gone/i,name+': no absolute claim');
}
// v8: the privacy page's backup row says what the backup and drill runs prove (ours, encrypted, about a week, deletions
// re-applied on restore); the agreement's figures are the customer's own, never financial scenarios (frozen v7 design V4/R4).
assert.match(privacy,/encrypted backup[^.]*our (own )?(private )?storage/i,'privacy v8: our own encrypted backup');
assert.match(privacy,/backup is deleted automatically[^.]*(about a week|within 7 days)/i,'privacy v8: each backup deleted in about a week');
assert.match(privacy,/restored copy[^.]*(deleted)[^.]*(erased|deleted) [^.]*again/i,'privacy v8: deletions re-applied before a restored copy is used');
for(const d of contractLibrary)assert.doesNotMatch(d.body,/financial scenarios/i,d.kind+': no financial scenarios in the agreement (v8)');
assert.match(agreement,/figures built from the customer's own answers are decision-support materials/,'agreement v8: figures are the customer\'s own, decision-support only');
for(const [name,t] of [['privacy page',privacy],['agreement',agreement]]){
 assert.match(t,/fingerprint/i,name+': file fingerprints kept');
 assert.match(t,/(terms (you|the customer) accepted|accepted terms)/i,name+': accepted terms kept');
 assert.match(t,/approval/i,name+': approval records kept');
 assert.match(t,/(Stripe|payment processor)/i,name+': payment records stay with the processor');
 assert.match(t,/running Blueprint job|revision in progress/i,name+': a revision in progress makes deletion wait');
}
assert.match(privacy,/90 days after delivery, and the delivered Blueprint stays in the private workspace until the customer asks/,'privacy: older orders keep what they were told');
assert.match(privacy,/Parents may describe their children to plan family tasks; we use them only for the Blueprint and delete them when the download window closes\./,'privacy: PD72 parent line');
assert.match(privacy,/Business and household details you describe are handled under the same terms/,'privacy: one set of terms for both lanes');
assert.match(privacy,/Checked [0-9]{1,2} [A-Z][a-z]+ 20[0-9]{2}/,'privacy: providers listed with dates (PD145)');
assert.match(terms,/7 days of delivery[\s\S]*14 days[\s\S]*Privacy Notice/,'terms: the windows with the privacy link');
assert.match(refund,/14 days after the latest delivery/,'refund: the download window');

// ---- 5. IF45 terms in the agreement (pinned: legal lines) ----
for(const line of [
 'You must be 18 or older to buy or use a Blueprint.',
 'The Blueprint is written for businesses and people in the United States.',
 'When a fund pays, the portfolio company is the Customer and the fund is the payer and a permitted user; the person accepting confirms authority for both, and both are bound by this Agreement, including its cap and dispute terms.',
 "Customer will also defend and indemnify SPRY against third-party claims arising from Customer's use, adaptation or sending of any template, script, message, page or dashboard in a deliverable, and from Customer's own communications and marketing, including texts, calls, emails, ads, review requests, website content and automated replies, whether or not drafted from a Blueprint template, and from Customer's decisions about any person, except to the extent the claim is caused by SPRY's breach of this Agreement, negligence or willful misconduct.",
 "Customer will also defend and indemnify SPRY against third-party claims arising from Customer's own use, adaptation or sending of any template, script, message, page or dashboard in a deliverable, except to the extent the claim is caused by SPRY's breach of this Agreement, negligence or willful misconduct. For a customer buying for personal or household use, this indemnity applies only to claims arising from messages the customer sends to other people and from the customer's redistribution of the deliverable, and only to the extent applicable law allows.",
 'Customer confirms it has not relied on any statement that is not written in this Agreement or the delivered Blueprint, including statements on the website or by the Ask Alex assistant.',
 'Using these templates to deliver your services to your own clients is use for your own business; reselling, redistributing or white-labelling the Blueprint or kit to them is not.',
 "Approval confirms the Blueprint is complete and fits the customer's answers; it is not a legal, tax, financial, technical or other professional review.",
])assert.ok(agreement.includes(line),'agreement: '+line.slice(0,50));
assert.match(agreement,/standalone planning deliverable/);assert.doesNotMatch(agreement,/advisory deliverable|independently reviewed|independent-review/i,'agreement: no advisory deliverable or independent-review claim');
assert.doesNotMatch(consent,/independent-review/i,'consent: quality-check providers, not independent review');
assert.match(agreement,/requested within 30 days of delivery/,'agreement: the call window');
assert.match(agreement,/personal or household use arbitrates under the AAA Consumer Arbitration Rules/,'agreement: consumer rules for consumers');
assert.match(agreement,/25 or more similar demands[^.]*batches/,'agreement: mass-arbitration batching');
assert.match(agreement,/12-month claim deadline applies to business customers only/,'agreement: 12-month limit for business only');
assert.match(agreement,/"My company": the named company is the Customer, and the person accepting confirms they are authorised to approve this purchase/,'agreement: the company buyer is the Customer, with authority');
assert.match(terms,/personalized planning deliverable/);assert.doesNotMatch(terms+refund,/advisory deliverable|advisory design and decision document/i,'pages: no advisory product wording');
assert.match(terms,/18 or older/);assert.match(terms,/authorised to approve the purchase/);

// ---- 6. The checkout cap sentence matches the agreement's cap (settled: net fees kept, less processing and pass-through) ----
assert.equal(CHECKOUT.cap,'As the Blueprint agreement says, our total liability for this order is capped at the net fees we actually receive and keep for it, less card-processing fees and third-party pass-through costs, and indirect or consequential losses are excluded, except where the law does not allow it.');
assert.match(agreement,/will not exceed the net fees actually received and retained by SPRY under that order[^.]*less non-refundable payment-processing fees and third-party pass-through costs/,'the cap clause the sentence summarises (unchanged)');
assert.match(agreement,/neither party is liable to the other for special, incidental, punitive, indirect or consequential damages/,'the exclusion the sentence names');
for(const p of ['ai-opportunity-assessment','assessment-start','faq'])assert.doesNotMatch(text(read('public/'+p+'.html')),/7 years|seven years/i,p+': no 7-year deletion promise in the data line');
for(const p of ['ai-opportunity-assessment','assessment-start'])assert.ok(text(read('public/'+p+'.html')).includes(text(CHECKOUT.cap)),p+': the cap sentence prints at checkout');

// ---- 7. The IT page names no AI vendor (how a Blueprint is made stays off public copy); the privacy notice does ----
// The site-wide Ask Alex consent line (Cloudflare Workers AI) is the chat's own consent, not how a Blueprint is made.
const who=it.slice(it.indexOf('WHO PROCESSES THE INTAKE'),it.indexOf('WHEN IT IS DELETED'));
assert.ok(who.length>200,'IT page: the processors section');
assert.match(who,/paid-tier AI providers/,'IT page: AI processing is disclosed');
assert.doesNotMatch(who,/Anthropic|OpenAI|Gemini|Claude|Workers AI/,'IT page names no AI vendor for the intake');
for(const v of ['Anthropic','OpenAI','Gemini','Cloudflare'])assert.ok(privacy.includes(v),'privacy notice lists '+v);

console.log(`POLICY_V7_PASS version ${POLICY_VERSION} on refund page, agreement, PDF notice and activation; V25 and PD145 lines pinned on ${surfaces.length} surfaces; deletion meaning matches the code; IF45 terms; cap sentence matches the agreement`);
