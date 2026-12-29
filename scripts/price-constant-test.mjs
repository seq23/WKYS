// The $8,500 credited-upgrade balance lives in ONE server constant (server/prices.mjs). This fails when a
// second copy appears in server/ or functions/ code (850000, 8_500_00, '$8,500' or '8,500'), when the
// three prices stop adding up, and when a priced text (signed agreement wording, review prompt, contract
// library) changes by a single byte from what customers have already signed.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {ASSESSMENT_CREDIT_CENTS,IMPLEMENTATION_TOTAL_CENTS,UPGRADE_BALANCE_CENTS,usd} from '../server/prices.mjs';
import {implementationPrice} from '../server/implementation-signing.mjs';
import {contractLibrary} from '../server/contract-library.mjs';
import {reviewReport} from '../server/assessment-review.mjs';
import {ACCEPTANCE_TEST_AMOUNTS} from '../server/checkout-mode.mjs';

const root=new URL('..',import.meta.url).pathname;
const HOME='server/prices.mjs';
const literal=/\b850000\b|\b8_?500_?00\b|(?<![\d,])8,500(?!\d)/; // not the 278,500 in a font width table
// A comment is not a literal: whole-line // comments and ' // ...' tails (a URL has no space before //).
const code=s=>s.split('\n').map(l=>/^\s*\/\//.test(l)?'':l.replace(/\s\/\/\s.*$/,'')).join('\n');
const walk=d=>readdirSync(d).flatMap(n=>{const p=join(d,n);return statSync(p).isDirectory()?walk(p):/\.(mjs|js)$/.test(n)?[p]:[];});
export function strayCopies(files){return files.filter(f=>relative(root,f)!==HOME&&literal.test(code(readFileSync(f,'utf8')))).map(f=>relative(root,f));}

const files=[...walk(join(root,'server')),...walk(join(root,'functions'))];
assert.ok(files.length>=50,'the scan saw the server code ('+files.length+' files)');
assert.deepEqual(strayCopies(files),[],'a second copy of the $8,500 balance: use UPGRADE_BALANCE_CENTS from server/prices.mjs');
assert.equal(strayCopies([join(root,HOME)]).length,0);
assert.ok(literal.test(readFileSync(join(root,HOME),'utf8')),'the one home still holds the literal');
// The detector itself catches each written form.
for(const s of ['x===850000','x=8_500_00','"balance $8,500"','`USD 8,500`'])assert.ok(literal.test(code(s)),'detects '+s);
for(const s of ['// $8,500 in a comment','x=1; // 850000 here','https://a.example/8500','widths=[278,500,350]'])assert.ok(!literal.test(code(s)),'ignores '+s);

assert.equal(UPGRADE_BALANCE_CENTS,IMPLEMENTATION_TOTAL_CENTS-ASSESSMENT_CREDIT_CENTS,'upgrade = total less the Blueprint credit');
assert.equal(usd(UPGRADE_BALANCE_CENTS),'$8,500');
assert.deepEqual(ACCEPTANCE_TEST_AMOUNTS,[150000,850000,1000000]);
assert.deepEqual(implementationPrice({kind:'implementation',amount:850000}),{credit:150000,amount:850000,label:'SPRY AI Transformation (assessment credit applied)',agreement:'Implementation: $10,000 USD; paid assessment credit: $1,500 USD; balance: $8,500 USD.'});
// Byte-identical to the texts before the constant moved (sha256, first 16 hex).
const h=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
// Re-pinned 7 Dec 2026: Blueprint 24-hour pre-delivery cancellation refund updated to $1,450 ($1,500 less a flat $50
// administrative and workspace-provisioning fee, POLICY 2026-12-07-v5, Option 2 approved 7 Dec 2026); any other change to the library text still turns this red.
// Re-pinned 12 Dec 2026: POLICY 2026-12-12-v6 (frozen v7 design PD65-PD72, PD145, IF45: deletion windows, planning
// deliverable, team approval, Buying for, licence, template indemnity, Blueprint disputes); prices unchanged.
// Re-pinned 12 Dec 2026: POLICY 2026-12-12-v7 (PD31 US-only billing clause, PD91 health-information clause); prices unchanged.
// Re-pinned 12 Dec 2026: POLICY 2026-12-12-v8 (advisory clause names time, cost and capacity figures from the customer's own
// answers instead of financial scenarios; frozen v7 design V4/R4, notice 2); prices unchanged.
// Re-pinned 22 Dec 2026: POLICY 2026-12-22-v9 (her "yes privacy": the version string is the only change in the library text,
// checked by swapping it back to v8, which gives the v8 pin bf79edd040e71637); prices unchanged.
assert.equal(h(JSON.stringify(contractLibrary)),'a76fde095786ffac','contract library text unchanged');
assert.equal(h(JSON.stringify(implementationPrice({kind:'implementation',amount:1000000}))),'e2dab666fabbc652','direct price unchanged');
let system='';try{await reviewReport(async m=>{system=m[0].content;throw Error('captured');},{},{},[],null,'report','2026-12-10');}catch{}
// 10 Dec 2026 (buyer read of five paid TEST Blueprints, none worth $1,500): REVIEW_BAR names seven buyer-harming defects (AI that
// does no recurring work, hours with no arithmetic, the fuller contradiction list, section pointers, workflow codes, holiday weeks,
// repeated disclaimers) and the review receives the run-date CALENDAR; the pin uses a fixed run date.
// 5 Dec 2026: changed on purpose (Unknown vendor cost is not a budget contradiction; proposal findings use their own section; who builds — the customer team in the DIY report, SPRY in the done-for-you proposal — is the offer, not a contradiction).
// 5 Dec 2026 (read of the e064df1 batch): also flags an AI tool given more data than the intake data answer allows.
// 5 Dec 2026 (read of the 8d0188c batch): also flags a record that names a research page without its evidence ID.
// 5 Dec 2026 (read of the ddf341c batch): also flags real-derived data called synthetic, real-derived data sent under a synthetic-only limit, cross-section disagreements and prompts asking for facts not in their input.
// 6 Dec 2026 (writer quality v2, item 1): also flags AI work a formula, filter, lookup or dropdown could do with no model.
assert.match(system,/spreadsheet formula, filter, sort, lookup, dropdown, conditional format or date rule could do with no model/,'review refuses formula-shaped AI work');
// 10 Dec 2026 (paid read of p1 and p9 on 0d713fa): REVIEW_BAR items 8-12: assumed gender, one day with two numbers, a prompt
// worded two ways, value undersold, personal-lane hours pooled into business hours.
// 10 Dec 2026 (owner's rulings on what makes a Blueprint worth it): the internal BUYER READ (three readers, three questions, the readiness-sprint checklist, quality only, never the price) joins the review.
// 11 Dec 2026 (paid p2 on ab3ffb2): BOUNDARY_RULE: each tool's own data rule is a required safety rule, never repetition.
// 11 Dec 2026 (free replay, 10 of 11 refused on contradictions): the CALENDAR line carries the server-computed PLAN DATES
// (server/plan-facts.mjs calendarLine: day 1/7/14/30/45/60/90 and weeks 1-13), so the check judges dates against them.
// 11 Dec 2026 (checker flip-flop, champion pass then fail): polish a buyer is never stopped by (two small actions in one
// first-Monday entry, a tidier hours split, wording preferences) is never a finding; repeats and two-way prompts still are.
// 12 Dec 2026 (P4 step 6, design PD64 and PD81, plan ambiguity 6): the ONE-SHOT CHECK (a staged deliverable part is a
// finding, the adoption rhythm and outside clocks never are) and the PERSONAL DATA CHECK (one person's data or a hard
// identifier is a finding, a role or a count never is) join the review prompt.
assert.match(system,/ONE-SHOT CHECK[^]*PERSONAL DATA CHECK/,'PD64 and PD81 ride in the review prompt');
assert.match(system,/TOOL CHECK[^]*the buyer says they use Make and the draft says Zapier/,'20 Dec 2026: the TOOL CHECK rides in the review prompt');
assert.match(system,/what waits for the team[^]*differently from that sentence is a finding/,'20 Dec 2026: busy periods carry waits, and prose that contradicts the period sentence is a finding');
assert.match(system,/a second or different number to watch for one workflow[^]*is a flag naming the sentence/,'27 Dec 2026: a second number to watch is a flag the reviewing model raises');
// 28 Dec 2026, her ruling "we cant be petty if the ai diverges a little we have to flag for founder and move on":
assert.doesNotMatch(system,/always a finding|restated in other or shorter words|any other words naming that holiday are a finding|or is stated in other words/,'no blanket or wording-only rule is left in the review prompt');
assert.match(system,/Words that mean the same as a decided fact are never a finding/,'the checker reads meaning, not wording');
assert.match(system,/items \(4\), \(5\) and \(7\) are class cleanup/,'heading pointers, workflow codes and repeated disclaimers are notes');
assert.match(system,/if you cannot name both, it is not a hold/,'a hold names its harm and its step');
assert.equal(h(system),'3bcbce530da20d74','review prompt pinned (29 Dec 2026, paid run 11: a sentence saying a figure is shown in Costs and capacity, when that block does not show it, is a finding under the section that says it; nothing removed; 28 Dec 2026: wording-only differences are not findings, a hold names its harm and step; a legal gate finding is classed by what would run before the answer; the review also checks one legal gate per workflow and what it may hold, the decided record carrying legal_waits; nothing removed; 27 Dec 2026: one flag joins, a second or different number to watch for one workflow; nothing removed; 27 Dec 2026: one flag joins, a line giving the final yes to a job title or a name instead of the Approver; nothing removed; 27 Dec 2026: two flags join: a line telling the buyer a source does not show a fact, and a setup-hours figure that cannot hold its steps; nothing removed; 27 Dec 2026: the DECIDED FACTS CHECK carries the sentence that a check never falls on a weekend or holiday, with the day it moved to; nothing removed; 27 Dec 2026: the DECIDED FACTS CHECK gains the DATA RULE CHECK (no masking or redacting asked of the buyer, no real records into a sheet-only or disallowed tool, no anonymous or compliant promise); nothing removed; 27 Dec 2026: the BUILD WALK joins the review (each ranked workflow\'s build steps followed as the named person; holds only for private data exposed or records destroyed, else flags); nothing removed; 26 Dec 2026: TOOL CHECK adds (d), a product not on our list that the evidence records as checked live on the vendor\'s own page, and the fail line asks for one finding or more, most serious first, was 1-12 (the reader takes up to 40); nothing else removed; 25 Dec 2026: the BUYER READ adds reader (D), the buyer\'s own customer, for buyer types with customers; nothing removed; 23 Dec 2026: the cost rule also allows Billed by use for a tool billed by usage; nothing removed; 20 Dec 2026 later: busy-period waits and why in the DECIDED FACTS CHECK; 20 Dec 2026: TOOL CHECK added, a tool the buyer did not list is a finding the editor fixes; 19 Dec 2026 root fix: class hold is only the red list, money split three ways, several paid tools and a price within 25% are never findings; 18 Dec 2026 6b: the multi-venture scope line says a one-set money block is the buyer\'s own figure, and the cost rule names an upfront yearly charge; 18 Dec 2026, three levels: class hold only for real harm, class flag ships with a founder flag, cleanup as before; nothing else changed; 16 Dec 2026, v8 free-run fixes: DECIDED_CHECK treats blackouts from decided_facts.busy as grounded and the pinned aim disclaimer as never a finding; nothing removed; 16 Dec 2026, v8 T3: DECIDED_CHECK finds an if-then branch that is not a decisions plan_rules rule or is stated in other words; nothing removed; 16 Dec 2026, v8 D-N5: DECIDED_CHECK finds a tool given a kind of information its tool_data does not list, or a child or health detail in a consumer-plan example; nothing removed; 16 Dec 2026, v8 D-N2: DECIDED_CHECK finds a named rule restated in other words, or a rule, file or tab name decisions does not define; nothing removed; 16 Dec 2026, v8 D-N1: DECIDED_CHECK reads each workflow\'s sheet rules, and a formula or step that breaks one is a finding; 16 Dec 2026, v8 P7: Finished work has one record for each ranked workflow, in rank order, and a missing one is refused by code before review; 16 Dec 2026, v8 money: hours or money of different ventures are never added together or set against another venture\'s pool; 16 Dec 2026, v8 aim: each aim is code\'s one Aim sentence and client texts never promise a result; 16 Dec 2026, v8 calendar: holidays decided once by id, code prints each sentence; 16 Dec 2026, v8 T5: each finding is classed hold or cleanup, and only a hold finding holds the draft; 15 Dec 2026, classes A to G: DECIDED_CHECK also reads decisions messages and plan_rules, each venture\'s own approver and the holidays inside the plan, and the OUTCOME CHECK judges results and budget fits by meaning; nothing removed; 14 Dec 2026: DECIDED_CHECK also reads the one record of shared facts, decisions; nothing removed; 14 Dec 2026: the review also judges prose against the facts code writes, DECIDED_CHECK; nothing removed; 12 Dec 2026: P4 step 6 PD64 one-shot and PD81 personal data checks; 12 Dec 2026: P4 quote-only tools priced on request, planning bands retired; 12 Dec 2026: P2d section renamed Costs and capacity; 11 Dec 2026: polish is never a finding; 11 Dec 2026: plan dates computed by the server; 11 Dec 2026: tool data rules are not repetition; 10 Dec 2026: Finished work reach, top three only, read from FINISHED_REACH; 7 Dec 2026: REVIEW_BAR ai_leader/technology flow aligned to W1–W3 schema; 7 Dec 2026 Phase 2: buyer-calibrated report review + proposal-only split; 7 Dec 2026: 6 deferred buyer families + agent_preferences + safety_comfort + TOOL_PRIVACY in review; 6 Dec 2026 elevation: REVIEW_BAR, the $1,500 bar, in review and repair; 6 Dec 2026: flags formula-shaped AI work; 5 Dec 2026: freed time and proposed build names are not findings; flags entered figures called unknown, a summary that hides whether the return is time or cash, prompt-library configuration slots, data beyond the intake data limit, a research page named without its evidence ID, and, from the thick-Blueprint ruling, a named workflow with no plan, an unsupported ranking, a suggestion not from the buyer answers and a free offer in the ranked list)');
console.log(`Price constant: $8,500 only in ${HOME} (${files.length} server/functions files scanned); total - credit = balance; agreement, contract library and review prompt byte-identical`);
