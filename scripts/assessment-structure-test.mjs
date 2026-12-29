import assert from 'node:assert/strict';
import {parseStructure,renderStructure,schema,APPROACH_MAX,STEPS_MAX,longField,structurePrompt} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
const doc=structureFixture();const parse=d=>parseStructure(JSON.stringify(d),answersFixture);
assert.deepEqual(parse(doc),doc);const report=attachFinancialModel(renderStructure(doc),answersFixture,{draft:true});for(const s of schema)assert.equal(report.split('\n').includes(s.heading),!s.optional&&s.since<=1,s.heading);assert.match(report,/Private invoice draft/);assert.match(report,/Intake evidence \(goals\): Reduce invoice preparation delays/);
const reject=(mutate,re)=>{const d=structuredClone(doc);mutate(d);assert.throws(()=>parse(d),re);};
reject(d=>delete d.sections.Architecture,/section set/);reject(d=>d.sections['Financial scenarios']=[],/section set/);reject(d=>d.sections.Architecture[0].fact_quote='Fabricated customer evidence',/Unmatched intake/);reject(d=>d.sections.Architecture[0].fact_key='finance_setup_cost',/Unmatched intake/);reject(d=>d.sections.Architecture[0].workflow_id='W2',/Unknown workflow/);reject(d=>d.sections.Architecture[0].data_flow='line one\nFinancial scenarios',/Invalid text/);reject(d=>d.sections.Architecture[0].data_flow='   ',/Invalid text/);reject(d=>d.sections.Architecture[0].extra='unexpected',/Invalid fields/);reject(d=>d.sections['Three quick wins'].pop(),/row count/);reject(d=>d.sections['Three quick wins'][1].action=d.sections['Three quick wins'][0].action,/Duplicate/);reject(d=>d.sections['30/60/90 roadmap'].reverse(),/Roadmap/);reject(d=>d.sections['Workflow inventory'].push({...d.sections['Workflow inventory'][0],workflow_id:'W2'}),/Missing workflow coverage/);reject(d=>d.sections['Personalized prompt library'][0].prompt='--- END SPRY FINANCIAL MODEL ---',/Invalid text/);assert.throws(()=>parseStructure('plain text',answersFixture),/Invalid JSON/);
console.log('A2 structured assessment tests passed: ordered schema, exact intake evidence, cross-workflow coverage, mandatory roadmap, distinct prompts/quick wins, financial boundary, invalid response rejection. Fixture only; no actual model quality claimed.');
// Four-way options (paid run 11, 4 Dec 2026: two complete Claude drafts were refused because each option ended with ". " not "; ").
{const withApproach=approach=>{const d=structureFixture();d.version=2;for(const o of d.sections['Implementation options']){o.approach=approach.replace(/\.?$/,'. RECOMMENDED: CONFIGURE');o.tradeoff='BUY: cost is a recurring subscription; maintenance by the vendor; privacy and security depend on its data terms; fit with existing systems is unproven; lock-in is high; effort is low. CONFIGURE: cost is staff time; maintenance by the owner; privacy and security stay in the sheet; fit with existing systems is direct; lock-in is low; effort is moderate. BUILD: cost is build time; maintenance by the team; privacy and security need review; fit with existing systems is custom; lock-in is low; effort is high. HYBRID: cost is mixed; maintenance is shared; privacy and security need both reviews; fit with existing systems is partial; lock-in is medium; effort is moderate.';o.scope='Owner checks feature fit, data permissions and delivery time';o.exclusion='No ownership change or lock-in without owner approval';}return d;};
 const ok=['BUY: no verified product exists, so fit and vendor price are not yet verified. CONFIGURE: a filter view in the existing sheet is feasible. BUILD: a script is possible but adds upkeep and review. HYBRID: configured export plus a manual fallback.',
  'BUY: a dedicated tool could import rows but needs vendor verification; not recommended now. CONFIGURE: validation formulas inside the existing workspace. BUILD: a timed script that adds maintenance. HYBRID: formulas now and a read-only script later.',
  'BUY: Existing software fits the basic workflow; CONFIGURE: Adapt approved settings in current software; BUILD: Bespoke private generator requires owner controls; HYBRID: Combine existing spreadsheet with custom review queue'];
 for(const a of ok)assert.equal(parse(withApproach(a)).version,2,'good four-way refused: '+a.slice(0,60));
 // Generous writer ceilings (her ruling 6 Dec 2026: no petty text caps; reasonable margin of error): 1200/1600/2000
 // are accepted, and only well above the generous ceiling (fieldMax + 1) is refused.
 {const CAP=1200;
  const fitted=ok[0].replace('feasible.','feasible '+'x'.repeat(CAP-ok[0].length-'. RECOMMENDED: CONFIGURE'.length)+'.');
  assert.equal(withApproach(fitted).sections['Implementation options'][0].approach.length,CAP);
  assert.equal(parse(withApproach(fitted)).version,2,'a 1200-character approach must be accepted');
  const d=withApproach(ok[0]);d.sections['Implementation options'][0].tradeoff='t'.repeat(4001);assert.throws(()=>parse(d),/Too long: Implementation options \/ tradeoff/,'tradeoff over generous ceiling refused');const e=withApproach(ok[0]);e.sections['Implementation options'][0].scope='s'.repeat(2501);assert.throws(()=>parse(e),/Too long: Implementation options \/ scope/,'other fields over generous ceiling refused');}
 // Paid TEST p2 on b7eb069 (5 Dec 2026): the repair's 1,232-character setup steps were refused and the Blueprint lost.
 {const d=withApproach(ok[0]),b=d.sections['Build specifications'][0];
  b.steps='s'.repeat(1232);assert.equal(parse(d).version,2,'the 1,232-character repair steps must be accepted');
  b.steps='s'.repeat(1600);assert.equal(parse(d).version,2,'1600 accepted');
  // Paid TEST p2 on cb5a8e3: a 739-character plain-words Executive summary strategy was refused at 600.
  {const e=withApproach(ok[0]);e.sections['Executive summary'][0].strategy='Each week the reviewer stops matching by hand. '.repeat(16).trim();assert.equal(parse(e).version,2,'a 739-character Executive summary strategy is accepted');}
  // 6b re-run 19 Dec 2026: the editor's full sheet build (formulas, tabs, column map) ran 3,990 characters and was refused.
  b.steps='s'.repeat(3990);assert.equal(parse(d).version,2,'a 3,990-character full build is accepted');
  // 27 Dec 2026: code prints a tested sheet's tabs and formulas in this field (up to 5,200 characters, server/sheet-designs.mjs) on top of the writer's 8,000.
  b.steps='s'.repeat(13201);assert.throws(()=>parse(d),/Too long: Build specifications \/ steps/,'steps past the broken-output ceiling refused (a note: a founder flag after its tries)');
  const e=withApproach(ok[0]);e.sections['Implementation options'][0].approach=ok[0]+' '+'x'.repeat(3000);assert.throws(()=>parse(e),/Too long: Implementation options \/ approach/,'approach over generous ceiling refused');}
 // Paid TEST p1/p2 on b7eb069: the writer is told freed time is measured in the pilot (never 'no savings are calculated')
 // and that names it proposes for the build are labelled proposed.
 {const p=structurePrompt();assert.match(p,/the hours or cash a pilot actually frees are measured in the pilot/);assert.match(p,/never write that no savings are calculated/);assert.match(p,/labelled as proposed and confirmed by the named owner/);}
 // Paid run 11: a plan said a monthly cost written only in the buyer's own words was 'carried in Costs and capacity'.
 // The writer is told what that block holds, and the reviewer is told to find the claim.
 {assert.match(structurePrompt(),/never say it is carried, counted or shown in Costs and capacity/);
  const {reviewRules}=await import('../server/assessment-review.mjs');assert.match(reviewRules({}),/says a figure is carried, counted or shown in Costs and capacity, when that block does not show it/);}
 const bad=[ok[0].replace('HYBRID:','ALTERNATIVE:'),ok[0].replace('BUILD:','Build:'),
  'CONFIGURE: a filter view in the existing sheet is feasible. BUY: no verified product exists, so fit is unknown. BUILD: a script is possible but adds upkeep. HYBRID: configured export plus a manual fallback.',
  ok[0].replace(/BUILD: [^.]*\./,'BUILD: maybe.'),ok[0]+' BUY: a second buy option repeated here.',
  'We could BUY: a tool that fits the workflow and CONFIGURE: settings in the sheet, BUILD: a script with upkeep, HYBRID: export plus manual fallback'];
 for(const a of bad)assert.throws(()=>parse(withApproach(a)),/Four-way/,'bad four-way accepted: '+a.slice(0,60));}
// Paid run 11's second draft named "pricing" and "current skills" and was refused by a narrow keyword list. Since the
// 19415e7 batch (5 Dec 2026: owner QA refused a tradeoff whose BUILD and HYBRID parts never weighed fit or security) the
// tradeoff is four labelled parts and each must touch every criterion, but in plain words: synonyms like these pass.
{const d=structureFixture();d.version=2;for(const o of d.sections['Implementation options']){o.approach='BUY: an accounting tool might fit, but pricing and requirements are unverified. CONFIGURE: a template tab with lookups is feasible with current skills. BUILD: a PDF script is feasible but needs testing. HYBRID: use the template now, add the script after approval. RECOMMENDED: HYBRID';o.tradeoff='BUY: pricing is unverified; upkeep by the vendor; security and private client data need its terms; fit with existing sheets unproven; vendor owns the data; setup needs few skills. CONFIGURE: no new fee; upkeep is light; security stays in the account and private rows stay put; fits existing tabs; the owner owns it; current skills suffice. BUILD: spend is build hours; updates fall on the team; security review and confidential rows; integrates by script; we own it; skills needed. HYBRID: subscription later; support is shared; security and privacy both reviewed; connects to existing sheets; ownership is split; hours are moderate.';o.scope='Template tab and approval column.';o.exclusion='No automatic sending.';}
 assert.equal(parse(d).version,2,'reasoned four-way in plain words refused by the criteria check');}
// Semantic tradeoff criteria and "cost unknown" wording are judged by Gemini independent review, not English keyword regexes.
{const d=structureFixture();d.version=2;for(const o of d.sections['Implementation options']){o.approach='BUY: an accounting tool might fit, but pricing is unverified. CONFIGURE: a template tab with lookups is feasible. BUILD: a PDF script is feasible but needs testing. HYBRID: use the template now, add the script later. RECOMMENDED: HYBRID';o.tradeoff='BUY: subscription tool. CONFIGURE: sheet setup. BUILD: custom script. HYBRID: sheet plus script.';}
 assert.equal(parse(d).version,2,'tradeoff prose without keyword regexes is admitted');
 const u=structuredClone(d);u.sections['Implementation options'][0].unknowns_or_assumptions='Upfront and recurring cost for every option is unknown';assert.equal(parse(u).version,2,'cost unknown prose is admitted at deterministic structure parse');}
// 5 Dec 2026 (paid TEST run 10): build steps are one-time setup (they become the proposal deliverables); every option is weighed.
{const {structurePrompt:sp}=await import('../server/assessment-structure.mjs');const t=sp();
 if(!/one-time setup and configuration actions only/.test(t)||!/recurring operating work .* is never a build step/.test(t)||!/weighs every one of BUY, CONFIGURE, BUILD and HYBRID/.test(t))throw new Error('writer rules for build steps and option tradeoffs missing');}
// 5 Dec 2026 (paid TEST run 12): the writer listed "current hours spent" as unknown though the intake gave 120 hours a week.
{const {structurePrompt:sp}=await import('../server/assessment-structure.mjs');if(!/Never list as unknown, missing or not supplied any figure the customer entered in the intake/.test(sp()))throw new Error('writer rule for customer-entered figures missing');}
// 5 Dec 2026 (paid TEST run 13): the tradeoff weighs four options on six factors, so it gets the approach field's 1200; prompts follow the data flow.
{const m=await import('../server/assessment-structure.mjs');const t=m.structurePrompt();
 if(!/a Build specifications steps field, a Personalized prompt library prompt field and an Executive summary strategy, at most 1000 each; an Implementation options tradeoff, which weighs all four, at most 2000/.test(t)||!/at most 500 characters/.test(t)||!/A prompt never contradicts how Architecture and Automation inventory say data moves/.test(t))throw new Error('tradeoff room or prompt data-flow rule missing');}
{ // 5 Dec 2026: the writer is shown the figures the customer typed, so it never calls them unknown.
  const {customerFigures,structurePrompt}=await import('../server/assessment-structure.mjs');
  const f=customerFigures({finance_total_hours_week:'12',finance_eligible_hours_week:'6.5',finance_setup_usd:'',finance_recurring_usd:'abc',goals:'x'});
  if(JSON.stringify(f)!==JSON.stringify({'total scoped hours per week':'12','eligible hours per week':'6.5'}))throw new Error('customerFigures: '+JSON.stringify(f));
  if(!/customer_figures holds the ones they typed/.test(structurePrompt()))throw new Error('writer prompt must name customer_figures');
  const auto=(await import('node:fs')).readFileSync(new URL('../server/automation.mjs',import.meta.url),'utf8');
  if(!/customer_figures:customerFigures\(a\.answers\)/.test(auto))throw new Error('the writer input must carry customer_figures');
  const rev=(await import('node:fs')).readFileSync(new URL('../server/assessment-review.mjs',import.meta.url),'utf8');
  if(!/calls a figure the customer entered/.test(rev))throw new Error('the reviewer must flag entered figures called unknown');
}
{ // 5 Dec 2026 full read: no summary said whether the return is staff time or cash.
  const {financialVerdict}=await import('../server/assessment-financial.mjs');
  const M=await import('./activation/p0-quality-profiles.mjs');
  const v=financialVerdict(M.profileAnswers(M.profileById('midmarket-finance')));
  // Changed 6 Dec 2026 (money fix): the writer sees this before it prices the plan, so it no longer claims the cost is not recovered.
  if(v!=='base case: the main return is freed staff time (capacity value, not cash); no cash spending is removed; the cost is what Cost assumptions prices; never say whether or when it is recovered or paid back'||/\$|\d/.test(v))throw new Error('financialVerdict must name the kind of return in words, no figures: '+v);
  if(/loses|loss/.test(v))throw new Error('a time return is never called a loss');
  if(!/financial_result/.test((await import('../server/assessment-structure.mjs')).structurePrompt()))throw new Error('writer prompt must use financial_result');
  const auto=(await import('node:fs')).readFileSync(new URL('../server/automation.mjs',import.meta.url),'utf8');
  if(!/financial_result:financialVerdict\(a\.answers\)/.test(auto))throw new Error('the writer input must carry financial_result');
}
{ // What the customer reads in the PDF: no money-block delimiters or hashes; citations say where they were seen.
  const {readableField}=await import('../server/blueprint-html.mjs');
  if(readableField('verification','E3: Standard sync integrations')!=='seen on a vendor’s public page: “Standard sync integrations”')throw new Error('citation wording: no evidence ID');
  if(readableField('verification','IT confirms access')!=='IT confirms access')throw new Error('plain verification must stay unchanged');
  // Behaviour, not source shape (P6 volumes, 12 Dec 2026): the money block's audit lines never print in a volume.
  const {volumeText}=await import('./volume-text.mjs'),{fixturePublication}=await import('./render-fixture-data.mjs');
  const {pub:vp,answers:va}=await fixturePublication(),vt=await volumeText(vp,va);
  if(!/--- SPRY FINANCIAL MODEL/.test(vp.report))throw new Error('fixture lost its audit lines: the check below proves nothing');
  for(const k of ['blueprint','workbook'])if(/SPRY FINANCIAL MODEL|^SHA-256: /m.test(vt[k]))throw new Error('the '+k+' volume must hide audit lines');
  if(!vt.blueprint.includes('Method: calculated from the estimates'))throw new Error('the money block itself still prints');
  const re=/^--- (END )?SPRY FINANCIAL MODEL|^(Corroboration )?SHA-256: /;
  for(const l of ['--- SPRY FINANCIAL MODEL v1 ---','--- END SPRY FINANCIAL MODEL ---','SHA-256: abc'])if(!re.test(l))throw new Error('hidden: '+l);
}
{ // The money section opens with the plain verdict: staff time first, then cash, never "loss" (5 Dec 2026). // legacy wording 3: stored published blocks only
  const F=await import('../server/assessment-financial.mjs');const M=await import('./activation/p0-quality-profiles.mjs');
  const l=F.renderFinancialModel(M.profileAnswers(M.profileById('midmarket-finance')),{wording:3}).split('\n')[3];
  if(l!=='In short (base case): this would free an estimated 2,080 hours a year, worth an estimated $156,000.00 at your hourly value (not cash); it would remove no cash spending, so its year-one cost of $7,000.00 would not be recovered in cash and the case rests on the time it would free.')throw new Error('headline: '+l);
}
{ // Paid TEST batch on 76d8e89 (FTC lens): no payback claim the numbers do not make, and hours read as a person writes them.
  const F=await import('../server/assessment-financial.mjs');const M=await import('./activation/p0-quality-profiles.mjs');
  const base=M.profileAnswers(M.profileById('midmarket-finance'));const head=a=>F.renderFinancialModel(a,{wording:3}).split('\n')[3];
  const small=head({...base,finance_eligible_hours_week:'2',finance_hourly_value_usd:'20'});
  assert.match(small,/worth an estimated \$1,040\.00 .*year-one cost of \$7,000\.00 would not be recovered in cash\.$/);assert.doesNotMatch(small,/paid back/,'time worth $1,040 never "pays back" a $7,000 cost');
  // Review note (5 Dec 2026): time worth less than the cost states both plainly and recommends nothing.
  assert.doesNotMatch(small,/case rests|carries the case/,'time worth $1,040 never "carries the case" for a $7,000 cost');
  // Changed 6 Dec 2026 (money fix): the writer's verdict comes before the plan is priced, so the time-versus-cost call is made
  // only by the money block, from the plan's own costs.
  assert.doesNotMatch(F.financialVerdict({...base,finance_eligible_hours_week:'2',finance_hourly_value_usd:'20'}),/worth less than the cost|not recovered/);
  assert.match(F.renderFinancialModel({...base,finance_eligible_hours_week:'2',finance_hourly_value_usd:'20'},{wording:3}),/the plan does not pay for itself in year one/);
  // Every figure is the customer's estimate: the headline never states savings as fact.
  for(const l of [small,head(base)])assert.match(l,/^In short \(base case\): this would free an estimated [\d,]+ hours a year, worth an estimated \$/);
  // A $0 cost is never "not recovered" (review note, 5 Dec 2026).
  const free=head({...base,finance_setup_usd:'0',finance_recurring_usd:'0'});
  assert.match(free,/it would remove no cash spending, and no year-one cost was entered\.$/);assert.doesNotMatch(free,/\$0\.00|not recovered/);
  assert.match(head({...base,finance_setup_usd:'0',finance_recurring_usd:'0',finance_avoidable_cash_month_usd:'100'}),/remove an estimated \$600\.00 of cash spending a year, and no year-one cost was entered\.$/);
  assert.equal(F.financialVerdict({...base,finance_setup_usd:'0',finance_recurring_usd:'0'}),'base case: the main return is freed staff time (capacity value, not cash); no cash spending is removed; the cost is what Cost assumptions prices; never say whether or when it is recovered or paid back','changed 6 Dec 2026 (money fix): the verdict never states the cost');
  const loss=head({...base,finance_avoidable_cash_month_usd:'100'});
  assert.match(loss,/which would not cover the year-one cost/);assert.doesNotMatch(loss,/not yet/,'negative monthly net cash never covers the cost later');
  const model=F.renderFinancialModel(M.profileAnswers(M.profileById('manufacturing-operations')),{wording:3});
  assert.match(model,/Annual freed capacity: 3,120 hours;/);assert.match(model,/Total scoped workload: 480 hours\/week/);assert.doesNotMatch(model,/\d\.00 hours/);
  // A new order (wording 4) never prints a payback, ROI or pay-for-itself verdict for the same answers.
  for(const a of [base,{...base,finance_eligible_hours_week:'2',finance_hourly_value_usd:'20'},{...base,finance_avoidable_cash_month_usd:'100'}])assert.doesNotMatch(F.renderFinancialModel(a),/payback|\bROI\b|pays? for itself|recovered in cash|cover the year-one cost/i);
}
// 5 Dec 2026 batch on 69f4258: a filled-in library prompt grew to 695 characters on repair and failed the 600 cap.
assert.equal(longField('Personalized prompt library','prompt'),true,'library prompts get the long-field limit');
assert.equal(longField('Personalized prompt library','purpose'),false,'other library fields keep 600');
assert.match(structurePrompt(),/a Personalized prompt library prompt field and an Executive summary strategy, at most 1000 each/,'writer is told the strategy limit');
assert.equal(longField('Executive summary','outcome'),false,'other summary fields keep 600');
// Paid TEST batch on 19415e7 (5 Dec 2026): the research appendix printed raw pricing-table rows and "cost unknown".
{const {researchAppendix}=await import('../server/assessment-research.mjs');const a=researchAppendix([{id:'E1',product:'X',source_url:'https://x.test',checked_at:'t',evidence_hash:'h',price_lines:[],capability_lines:['Compare all Workspace features','| ### Custom email | _check_ |','Standard sync integrations']}],{t:[{verification:'E1: Standard sync integrations'}]});
 assert.doesNotMatch(a,/_check_|\| ###|Compare all|cost unknown/,'appendix shows no table junk and never says cost unknown');assert.match(a,/Standard sync integrations/,'readable capability kept');assert.match(a,/No vendor price verified/);
 // Paid TEST batch on 76d8e89: only evidence the Blueprint cites is printed; an uncited vendor page never appears.
 const two=[{id:'E1',product:'QuickBooks',source_url:'https://q.test',checked_at:'t',evidence_hash:'h',price_lines:[],capability_lines:[]},{id:'E2',product:'Airtable',source_url:'https://a.test',checked_at:'t',evidence_hash:'h',price_lines:[],capability_lines:['Standard sync integrations']}];
 const cited=researchAppendix(two,{'Technology alternatives':[{verification:'E2: Standard sync integrations'}]});assert.match(cited,/E2 — Airtable/);assert.doesNotMatch(cited,/QuickBooks/,'an uncited vendor is not printed');
 assert.doesNotMatch(researchAppendix(two,{'Cost assumptions':[{setup_cost:'Unknown'}]}),/QuickBooks|Airtable/,'nothing cited, nothing listed');}
// Build step doer wording is judged by Gemini independent review, not a prose regex.
{const d=structureFixture();d.sections['Build specifications'][0].steps='1. The reviewer creates the template tab with the columns listed';assert.equal(parse(d).version,1,'build steps prose is admitted at deterministic structure parse');}
// Paid TEST batch on 76d8e89: p3 handed ownership over from an unnamed "builder"; p2's 60-day row went live on approved
// records while quoting "synthetic summaries only". The writer is told both rules in words (a model reads meaning).
{const {structurePrompt}=await import('../server/assessment-structure.mjs');const p=structurePrompt();
 assert.match(p,/Ownership transfer moves each asset from the intake role that set it up to the owner the intake names; it never introduces a builder, consultant, vendor or anyone the intake does not name\./);
 assert.match(p,/fact_quote \(exact contiguous substring of that answer, 3–240 characters, that supports the record and never says the opposite of it/);}
// Read of the paid TEST batch on e064df1 (5 Dec 2026). p3 sent redacted invoice rows to the AI (and p5 approved backlog
// rows) while the intake data answer said "synthetic summaries only"; all five Blueprints repeated the prompt's own stock
// phrase "staff time carries the case"; p1 cited a page link ("Compare all Workspace features") as a capability; every
// Cost assumptions card read "Setup cost: Unknown" to a buyer who had typed a budget.
{const {structurePrompt}=await import('../server/assessment-structure.mjs');const p=structurePrompt();
 assert.match(p,/Whatever limit the intake data answer puts on data \(for example synthetic summaries only, redacted fields, no personal data\), every prompt input boundary, Architecture data flow and AI workforce duty keeps to it: an AI tool never receives more than that answer allows/,'writer keeps the customer data limit');
 assert.doesNotMatch(p,/carries the case/,'the writer is never handed a stock phrase to repeat');
 assert.match(p,/the payoff is the staff time it frees, said in your own plain words for this business/);
 const review=(await import('node:fs')).readFileSync(new URL('../server/assessment-review.mjs',import.meta.url),'utf8');
 assert.match(review,/Flag as a finding any prompt, data flow or AI duty that gives an AI tool more data than the intake data answer allows/,'the independent review checks the data limit');
 const {explicitCapabilityLines,validateEvidenceIndex}=await import('../server/assessment-research.mjs');
 const page='Compare all Workspace features\nStandard sync integrations included\n| ### Custom email | _check_ |';
 assert.deepEqual(explicitCapabilityLines(page),['Standard sync integrations included'],'page furniture is never offered as a capability');
 assert.throws(()=>validateEvidenceIndex([{id:'E1',product:'Google Workspace',source_url:'https://workspace.google.com/pricing.html',checked_at:'2026-12-06T00:21:31Z',evidence_hash:'c'.repeat(64),price_lines:[],capability_lines:['Compare all Workspace features']}]),/fragments/,'a stored page link is refused as a capability');
 const {readableField}=await import('../server/blueprint-html.mjs'),{NOT_QUOTED}=await import('../assets/blueprint-view.js');
 for(const k of ['setup_cost','recurring_cost'])assert.equal(readableField(k,'Unknown'),NOT_QUOTED,'volume: '+k);
 {const c=readableField('setup_cost','E1: $10 one-time setup');assert.ok(c.includes('$10 one-time setup')&&!/\bE1\b/.test(c),'a cited price keeps its figure and loses its evidence ID: '+c);}
 assert.equal(readableField('unknowns_or_assumptions','Unknown'),'Unknown','other fields untouched');}
// Read of the paid TEST batch on 8d0188c (5 Dec 2026). p1 and p5 named the Google Workspace pricing page observation in
// prose without its evidence ID, so the appendix (cited evidence only) never showed it; p3 cited a plan's audience line
// ("For teams and departments who need ...") as the capability behind a sync option; p2 and p4 each had one sentence
// that did not parse ("before any leave it", "hours ... coming back for following up").
{const {structurePrompt}=await import('../server/assessment-structure.mjs');const p=structurePrompt();
 assert.match(p,/A research page or an observation of one is named only in Cost assumptions or Technology alternatives, with its evidence ID in the same record/,'writer names a page only with its evidence ID');
 assert.match(p,/cite the fragment that names the capability the alternative relies on \(for a sync option, the sync line\), never a line that only says who a plan is for/,'writer cites the capability, not a plan audience line');
 const {VOICE}=await import('../server/automation.mjs');
 assert.match(VOICE,/Reread every sentence before returning: each is complete, grammatical and clear on the first reading/,'writer rereads every sentence');
 const review=(await import('node:fs')).readFileSync(new URL('../server/assessment-review.mjs',import.meta.url),'utf8');
 assert.match(review,/Flag as a finding any record in Cost assumptions or Technology alternatives that names a research or vendor pricing page, or an observation of one, without the evidence ID of that page/,'the independent review flags a page named without its ID');}
// Read of the paid TEST batch on ddf341c (5 Dec 2026; 4 of 4 buyer reads "worth $1,500: no"). All four called
// de-identified real weekly rows "synthetic"; p1/p3/p5 disagreed across sections on who owns or edits a tab or by which
// day a gate falls; p3 told the AI to state that no invoice was paid; every PDF printed "Not yet quoted" beside a modeled
// cost; the financial block said "Nothing was assumed" above stated assumptions and printed a ventures warning for one plant.
{const {structurePrompt}=await import('../server/assessment-structure.mjs');const p=structurePrompt();
 assert.match(p,/rows or summaries made from real records, even with names and identifiers removed, are de-identified, never synthetic/,'writer: real-derived data is never synthetic');
 assert.match(p,/When the intake data answer allows synthetic data only, no AI tool receives anything made from real records, de-identified or not/,'writer: synthetic-only limit keeps real-derived data from the AI');
 assert.match(p,/check across every section that each role, owner, access right, edit right, day number, decision day, cycle count, seat count and setup-hours figure agrees/,'writer: cross-section consistency check');
 assert.match(p,/no prompt asks the AI to state or confirm a fact its input does not contain/,'writer: no prompt asks for facts not in its input');
 // Coordinator read of the redesigned sample PDF (5 Dec 2026): "AI tools receive synthetic summaries only" is jargon to an owner, and the strategy paragraph was a dense run-on.
 assert.match(p,/The Executive summary is for the owner, in plain words: it never uses the words synthetic or de-identified \(say made-up practice examples, never your real records/,'writer: plain words in the Executive summary');
 // Buyer read of the on-cb5a8e3 p1 writer output: "no captured plan price", "a dated public observation", "not stated in the intake" (about ten times) and "1 of 1" read as process talk.
 assert.match(p,/Every field is written to the owner, never about how this plan was assembled: call the intake your answers \(never the intake, scoped hours or 1 of 1\), call a vendor page the vendor's public page checked on its date \(never a captured price or an observation\)/,'writer: owner words, not process words');
 assert.match(p,/its strategy opens with the plain outcome for the owner \(what changes for whom each week\), then says how in short sentences of at most 25 words/,'writer: strategy opens with the outcome, short sentences');
 const review=(await import('node:fs')).readFileSync(new URL('../server/assessment-review.mjs',import.meta.url),'utf8');
 assert.match(review,/Flag as a finding any record that calls data synthetic when it is made from real records/,'review flags real-derived data called synthetic');
 assert.match(review,/every contradiction between sections, including role, owner, access or edit right, who creates or types what, seat count, day number, decision day, how many live cycles/,'review flags cross-section disagreement');
 const {readableField}=await import('../server/blueprint-html.mjs');
 assert.match(readableField('setup_cost','Unknown'),/costs and capacity figures use the budget you entered/,'an unquoted cost says where the modeled cost comes from');
 }
console.log('ddf341c batch-read rules: PASS');
// The writer is told to weigh the trade's own products and to hand the trade's named law to counsel (PE buyer read, 27 Dec 2026).
{const p=(await import('../server/assessment-structure.mjs')).structurePrompt();
 assert.match(p,/software made for it/,'trade products are weighed');
 assert.match(p,/as a question for their counsel/,'the trade law goes to counsel');}
// A PE buyer read found the COO holding Full control from the start and being granted it again in weeks 10 to 13,
// and left out of week 1's access steps though they need the file in week 4: the writer is told one access story.
assert.match(structurePrompt(),/before the week they need it/,'access is granted before it is needed');
assert.match(structurePrompt(),/never grants access an earlier step already gave/,'access is granted once');
