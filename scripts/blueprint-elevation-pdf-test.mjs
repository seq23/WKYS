import assert from 'node:assert/strict';
// The $1,500 bar for the Blueprint PDF (buyer read of 6 Dec 2026, ~/Work/wkys-test-blueprints/buyer-pov-elevation.md):
// page 1 answers the question, finished work comes before the reference sections, the seven per-workflow sections print
// as one block with each fact once, real dates instead of "Day 1", the proposal last, and every export still works when
// a Blueprint carries the new sections. One fixture per buyer family (scripts/blueprint-elevation-fixture.mjs).
import {familyFixture,FAMILIES} from './blueprint-elevation-fixture.mjs';
import {pdfExport,weekOne,weekLabel,MERGED,MERGED_TITLE,dedupeConfirmItems,cleanBuyerText} from '../server/assessment-pdf.mjs';
import {workbookExport} from '../server/assessment-exports.mjs';
import {decisionDocuments,documentText} from '../server/assessment-decision.mjs';
import {leadershipDeck} from '../server/assessment-leadership-deck.mjs';
import {storedZip} from '../server/assessment-exports.mjs';
import {pageOneFigures,pageOneBusiness} from '../server/assessment-financial.mjs';
import {implementationProposal,customerProposalText} from '../server/implementation-proposal.mjs';
import {pdfPages,actualText as actual} from './pdf-read.mjs';

const flat=pg=>pg.map(p=>p.join(' ')).join(' ').replace(/\s+/g,' ');
const entry=(pg,title)=>{const i=pg[1].indexOf(title);return i<0?null:Number(pg[1][i+1]);};
async function render(family,opts={},extra={}){const f=await familyFixture(family,opts);
 const proposal=customerProposalText(implementationProposal({format:'structured',report_sha256:f.data.report_sha256,sections:f.doc.sections}),{customerOwner:'the owner'});
 const b=pdfExport({...f.data,proposal,llm_handoff:'Implementation Handoff',...extra},{preparedFor:f.answers.business_name,answers:f.answers});return {...f,b,pg:pdfPages(b),text:actual(b)};}

// ---- 3. Dense and each fact once (buyer bar, 6 Dec 2026: "shorter and denser beats longer") ----
// One render with a fact two sections share and a library prompt Finished work already prints in full.
{const shared='When a plumber closes a job ticket on the tablet';
 const f=await familyFixture('owner',{cost:'priced',mutate:d=>{d.sections['Workflow inventory'][0].trigger=d.sections['Automation inventory'][0].trigger=shared;d.sections['Personalized prompt library'][0].prompt=d.sections['Finished work'][0].prompt;}});
 const b=pdfExport(f.data,{answers:f.answers}),pg=pdfPages(b),text=actual(b),S=f.doc.sections;
 const count=(x)=>text.split(x).length-1,pagesOf=h=>{const c=pg[1],at=entry(pg,h),starts=c.map((x,i)=>/^\d+$/.test(c[i+1]||'')&&!/^\d+$/.test(x)&&x!=='What is inside'?Number(c[i+1]):0),next=starts.filter(n=>n>at).sort((x,y)=>x-y)[0]||pg.length+1;return pg.slice(at-1,next-1);},through=h=>{const ps=pagesOf(h);return pg.slice(entry(pg,h)-1,entry(pg,h)+ps.length);};
 const once=(v,what)=>assert.equal(count(v),1,what+' prints once: '+String(v).slice(0,60));
 // 3a. The seven per-workflow sections and Acceptance and rollback print as one block per workflow.
 const at=entry(pg,MERGED_TITLE);assert.ok(at,'contents lists '+MERGED_TITLE);for(const h of [...MERGED,'Acceptance and rollback'])assert.equal(entry(pg,h),null,'not printed on its own: '+h);
 assert.ok(MERGED.includes('Acceptance and rollback'),'Acceptance and rollback folds into the block');
 once(shared,'a fact two sections share');assert.ok(text.includes(S['Build specifications'][0].rollback),'a fact one section holds is printed');
 for(const w of S['Workflow inventory'])assert.ok(flat(pagesOf(MERGED_TITLE)).includes(w.name),'a block per workflow: '+w.name);
 for(const h of MERGED)for(const row of S[h])for(const [k,v] of Object.entries(row)){if(['fact_key','fact_quote','workflow_id','approach','unknowns_or_assumptions'].includes(k))continue;assert.ok(text.toLowerCase().includes(String(v).toLowerCase()),`${h} ${k} dropped`);}
 // Each Acceptance field once in the whole PDF: a value all five workflows share prints once, above the blocks.
 for(const k of ['test','expected','failure_action','rollback','baseline_this_week','check_at_30_days','stop_rule'])for(const r of S['Acceptance and rollback'])once(r[k],'Acceptance '+k);
 assert.ok(flat(pagesOf(MERGED_TITLE)).includes('THE SAME FOR EVERY WORKFLOW')&&flat(pagesOf(MERGED_TITLE)).includes('STOP RULE'),'shared stop rule above the blocks');
 // 3b. Prioritized opportunities: one ranked table; the rest of each record in its workflow's block.
 const ranked=pagesOf('Prioritized opportunities'),rt=flat(ranked);
 for(const l of ['RANK','WORKFLOW','OUTCOME','HOURS A WEEK','EFFORT'])assert.ok(ranked[0].includes(l),'ranked table header: '+l);
 assert.ok(!/BASELINE|FALLBACK|WHY THIS RANK/.test(rt),'the ranked table holds only rank, workflow, outcome, hours and effort');
 // From the ranked table on (the summary's own outcome may use the same words as rank 1's).
 const fromRanked=text.slice(text.indexOf('Where to start, in order, and how you will know it worked.'));
 for(const r of S['Prioritized opportunities']){for(const k of ['outcome','effort']){const exp=S['Prioritized opportunities'].filter(x=>x[k].includes(r[k])).length;assert.equal(fromRanked.split(r[k]).length-1,exp,k+' prints once from the ranked table on');}
  for(const k of ['baseline','acceptance'])if(r[k]){once(r[k],'opportunity '+k);assert.ok(!rt.includes(r[k].slice(0,30)),k+' is in the block, not the table');}}
 // 3c. The 30/60/90 roadmap: one table (a row per workflow, a column per dated window), not a record per window.
 const road=pagesOf('30/60/90 roadmap');assert.ok(road.length<S['30/60/90 roadmap'].length/3,'roadmap pages '+road.length+' for '+S['30/60/90 roadmap'].length+' records');
 for(const l of ['7 DEC – 5 JAN 2027','6 JAN – 4 FEB 2027','5 FEB – 6 MAR 2027'])assert.ok(road[0].includes(l),'dated window column: '+l);
 const rf=road.flat();assert.ok(!rf.includes('7 Dec – 5 Jan 2027')&&!rf.includes('EXIT GATE'),'never a record per window (a dated title, an EXIT GATE row)');
 assert.equal(rf.filter(x=>x==='DONE WHEN').length,S['30/60/90 roadmap'].length,'one cell per window record, each with its gate');
 for(const r of S['30/60/90 roadmap']){once(r.action,'roadmap action');once(r.exit_gate,'exit gate');}
 // 3d. Prompt library: a prompt Finished work prints is not reprinted; one line points to it.
 const lib=text.slice(text.indexOf('Prompts written for your workflows'));assert.ok(text.includes(S['Finished work'][0].prompt)&&!lib.includes(S['Finished work'][0].prompt),'the Finished work prompt is not reprinted in the library');const fw=entry(pg,'Finished work');
 assert.ok(flat(pagesOf('Personalized prompt library')).includes('The prompt is written out in Finished work above, ready to paste.'),'pointer to Finished work');
 for(const r of S['Personalized prompt library'].slice(1))assert.ok(text.includes(r.prompt),'other prompts printed');
 // 3e. Security, Cost, Learning, Ownership and Current technology are tables: a field label heads a column once a page.
 for(const [h,label,lead] of [['Security and permissions','DATA CLASS','WORKFLOW'],['Cost assumptions','SETUP COST','WORKFLOW'],['Learning curriculum','EXERCISE','SKILL'],['Ownership transfer','REVOCATION','ASSET'],['Current technology','GAP','TOOL']]){
  const ps=pagesOf(h);assert.ok(ps[0].includes(lead),h+': first column '+lead);const n=ps.flat().filter(x=>x===label).length;assert.ok(n>=1&&n<=ps.length,`${h}: ${label} heads a column (${n} on ${ps.length} pages)`);}
 const sec=flat(pagesOf('Security and permissions'));assert.ok(sec.includes('THE SAME FOR EVERY WORKFLOW'),'a value every workflow shares sits above the table');once(S['Security and permissions'][0].tool_data_rules,'tool data rules');
 // 3f. The three quick wins print once, with the first step near the front; no separate Three quick wins section.
 assert.equal(entry(pg,'Three quick wins'),null,'no second quick wins section');const step=through('Your first step this week');
 for(const r of S['Three quick wins']){once(r.action,'quick win');assert.ok(flat(step).includes(r.action.slice(0,40)),'quick win in the first-step section');}
 assert.ok(flat(step).includes('QUICK WIN 2')&&flat(step).includes('QUICK WIN 3'),'quick wins 2 and 3 follow the first');}

// ---- 1. Page 1 = the one-page answer, figures from pageOneFigures ----
{const r=await render('owner',{cost:'priced'}),fig=pageOneFigures(r.answers,r.doc.sections),p1=r.pg[2],t=p1.join(' ');
 assert.ok(fig&&!fig.nothing_to_buy&&fig.new_cost_month_usd>0,'owner fixture is priced');
 assert.equal(entry(r.pg,'Your answer on one page'),3,'page 1 after the cover and contents');
 assert.ok(p1.includes('Brightside Plumbing & Heating'),'business name');
 const names=r.doc.sections['Prioritized opportunities'].slice(0,3).map(o=>r.doc.sections['Workflow inventory'].find(w=>w.workflow_id===o.workflow_id).name);
 assert.ok(names.every(n=>p1.includes(n))&&p1.indexOf(names[0])<p1.indexOf(names[1])&&p1.indexOf(names[1])<p1.indexOf(names[2]),'top 3 ranked: '+names);
 assert.ok(!p1.includes(r.doc.sections['Workflow inventory'][3].name),'only the top 3');
 const hours=fig.hours_month>=10?String(Math.round(fig.hours_month)):String(Math.round(fig.hours_month*10)/10);
 assert.ok(p1.includes(hours)&&p1.includes('$'+fig.value_month_usd.toLocaleString('en-US'))&&t.includes('At your $42 an hour'),'hours back and their worth at their rate');
 assert.ok(p1.includes('$'+fig.new_cost_month_usd.toLocaleString('en-US'))&&!t.includes('No new spending'),'new cost a month');
 // Frozen v7 design: no payback, fee-covered or weeks figure on page 1.
 assert.ok(fig.payback_weeks===undefined&&!/payback|fee covered|Blueprint\s+fee|\d+\s+weeks?\b/i.test(t),'page 1 states no payback: '+t);
 assert.ok(t.includes('FIRST THING MONDAY')&&r.text.includes(r.doc.sections['Executive summary'][0].first_monday),'first thing Monday from first_monday');
 // Equal to the money section: the same base case Financial scenarios prints (annual capacity value / 12).
 const base=r.data.financial_model.scenarios.find(s=>s.name==='base');assert.equal(fig.value_month_usd,Math.round(base.annual_capacity_value_cents/1200),'page 1 equals Financial scenarios');
 assert.ok(r.pg[3][0]==='01'||r.pg[3].includes('Finished work'),'page 1 stands alone; Finished work opens the next page');
 assert.ok(!r.pg[3].includes('HOURS BACK EACH MONTH'),'page 1 fits one page');
 // The summary does not print the figures again.
 const exec=entry(r.pg,'Executive summary');assert.ok(!r.pg[exec-1].includes('ESTIMATE · BASE CASE'),'figures are not repeated in the summary');}
{const r=await render('solo'),t=r.pg[2].join(' ');
 assert.ok(t.includes('No new spending')&&t.includes('Uses tools you already pay for.'),'nothing to buy: no-new-spending tile');
 assert.ok(t.includes('Your own hours')&&!/team/i.test(t),'solo page 1 never says team');}
{const r=await render('owner',{cost:'loss'}),t=r.pg[2].join(' ');
 assert.equal(pageOneFigures(r.answers,r.doc.sections).payback_weeks,undefined);
 assert.ok(!/pay back|payback|Not in year one/i.test(t),'a costly plan gets no payback verdict either: its costs and hours only');}
{const r=await render('functional',{firstMonday:false}),t=r.pg[2].join(' ');
 assert.ok(t.includes('FIRST THING MONDAY')&&r.pg[2].some(x=>r.doc.sections['Three quick wins'][0].action.startsWith(x.trim())),'no first_monday: the first quick win\'s action');}
// A model that cannot be read is "not priced", never a figure; a request without the buyer's intake prints no page 1.
{const r=await render('owner',{cost:'priced'});const broken={...r.answers,finance_hourly_value_usd:'not a number'};
 const pg=pdfPages(pdfExport(r.data,{answers:broken}));assert.ok(pg[2].join(' ').replace(/\s+/g,' ').includes('gives no hours or dollars')&&pg[2].includes('Brightside Plumbing & Heating')&&!pg[2].includes('HOURS BACK EACH MONTH'),'unreadable model: no figures');
 const none=pdfPages(pdfExport(r.data));assert.equal(entry(none,'Your answer on one page'),null,'no intake, no page 1');}

// ---- 2. Finished work early, then For your situation; skip list; dated five weeks; new Security/Acceptance fields ----
{const r=await render('functional'),order=['Your answer on one page','Finished work','For your situation','Executive summary','What we would skip','First five weeks','Current technology'].map(h=>entry(r.pg,h));
 assert.ok(order.every(Boolean)&&order.every((p,i)=>!i||p>=order[i-1]),'reading order: '+order);
 for(const w of r.doc.sections['Finished work'])for(const k of ['deliverable','prompt','example_input','expected_output'])for(const piece of w[k].split('\\n'))assert.ok(r.text.includes(piece),`finished work ${k} printed in full`);
 const fw=r.pg[entry(r.pg,'Finished work')-1].join(' ');assert.ok(fw.includes('COPY THIS')&&fw.includes('THE PROMPT TO PASTE INTO YOUR AI')&&fw.includes('EXAMPLE INPUT')&&fw.includes('WHAT IT RETURNS'),'finished work laid out');
 for(const s of r.doc.sections['For your situation'])assert.ok(r.text.includes(s.body),'situation '+s.kind);
 assert.ok(flat(r.pg).includes('THE APPROVAL REQUEST, READY TO SEND')&&flat(r.pg).includes('MONDAY, THE FIRST 90 MINUTES'),'functional kinds titled');
 for(const s of r.doc.sections['What we would skip'])assert.ok(r.text.includes(s.item)&&r.text.includes(s.revisit_when),'skip item');
 const weeks=r.pg[entry(r.pg,'First five weeks')-1].concat(r.pg[entry(r.pg,'First five weeks')]);
 for(const l of ['Week of Mon 7 Dec','Week of Mon 14 Dec','Week of Mon 21 Dec','Week of Mon 28 Dec','Week of Mon 4 Jan 2027'])assert.ok(weeks.includes(l),'dated week: '+l);
 assert.ok(!/\bDay 1\b|\bDays 1\b/i.test(flat(r.pg)),'never "Day 1"');
 for(const l of ['TOOL DATA RULES','HUMAN REVIEW','BASELINE THIS WEEK','CHECK AT 30 DAYS','STOP RULE'])assert.ok(flat(r.pg).includes(l),'new field printed: '+l);
 assert.ok(r.text.includes(r.doc.sections['Acceptance and rollback'][0].stop_rule)&&r.text.includes(r.doc.sections['Security and permissions'][0].tool_data_rules),'new field values');}
// Week 1 is the first Monday on or after the Blueprint's Central-time date, across a clock change and a year end.
{const lab=p=>weekLabel(weekOne(p),1);
 assert.equal(lab('2026-12-06T02:30:00Z'),'Week of Mon 7 Dec','Saturday evening in Central');
 assert.equal(lab('2026-12-07T03:00:00Z'),'Week of Mon 7 Dec','Sunday 21:00 Central (Monday in UTC) is still Monday 7 Dec');
 assert.equal(lab('2026-12-07T15:00:00Z'),'Week of Mon 7 Dec','a Monday is its own week');
 assert.equal(lab('2026-12-08T15:00:00Z'),'Week of Mon 14 Dec','a Tuesday starts the next Monday');
 assert.equal(lab('2026-11-01T12:00:00Z'),'Week of Mon 2 Nov','the clock-change Sunday');
 assert.equal(weekLabel(weekOne('2026-03-07T12:00:00Z'),2),'Week of Mon 16 Mar','across the spring clock change');
 assert.equal(weekLabel(weekOne('2026-12-28T15:00:00Z'),2),'Week of Mon 4 Jan 2027','a new year names its year');
 assert.equal(weekOne('not a date'),null);assert.equal(weekOne(undefined),null);}
// Absent sections (an old Blueprint) print nothing: no empty heading.
{const r=await render('owner',{withNew:false}),t=flat(r.pg);for(const h of ['Finished work','For your situation','What we would skip','First five weeks','TOOL DATA RULES','STOP RULE'])assert.ok(!t.includes(h),'absent section prints nothing: '+h);}

// ---- 4. The proposal is after closing/value and followed by the notices section (11 notices, v7 R4) ----
{const r=await render('ai_leader'),p=entry(r.pg,'Implementation proposal (optional)'),close=entry(r.pg,'What happens next'),legal=entry(r.pg,'Important notices, disclosures & privacy');
 assert.ok(close&&p>close&&p>entry(r.pg,'Your AI handoff file'),'proposal after the closing page and every value page');
 assert.ok(legal&&legal>p&&legal-p<=2,'proposal at most 2 pages before the notices');
 assert.ok(r.pg.slice(legal-1).every(pg=>!pg.includes('Implementation proposal (optional)')||pg===r.pg[legal-1])&&r.pg.at(-1).join(' ').includes('11. Version, Blueprint ID and contact.'),'the 11 notices run from their own page to the last page (design v7 R4)');
 assert.ok(r.pg[1].indexOf('Important notices, disclosures & privacy')===r.pg[1].findLastIndex(x=>/[A-Za-z]/.test(x)&&!/Fingerprint|^Page /.test(x)&&x!=='SPRY AI BLUEPRINT'),'last contents entry');}

// ---- 5. Exports keep every record and do not break on the new sections ----
{const f=await familyFixture('multi_venture');const data={...f.data,format:'structured',sections:f.doc.sections,evidence:[],proposal:''};
 const xlsx=Buffer.from(workbookExport(data)).toString('utf8');
 assert.ok(!/Approved/.test(Buffer.from(workbookExport({...data,proposal:'Fit: optional.'})).toString('utf8')),'the workbook never calls the proposal Approved');
 for(const h of ['Finished work','For your situation','What we would skip','First five weeks'])assert.ok(xlsx.includes(h),'workbook row for '+h);
 assert.ok(xlsx.includes('Build the investor update once, switch it per venture')&&xlsx.includes('Count the minutes each item takes this week'),'workbook keeps new fields');
 const packet=decisionDocuments(data);assert.ok(packet.documents.length>0);for(const d of packet.documents){const t=documentText(packet,d);assert.ok(t.length>0);assert.ok(pdfExport({...data,report:t,proposal:'',llm_handoff:''},{documentTitle:d.title,sectionHeadings:new Set(d.groups.map(g=>g.title))}).length>1000,'decision PDF '+d.id);}
 const deck=leadershipDeck(packet,storedZip);assert.ok(deck.length>1000,'leadership deck');
 const json=JSON.parse(JSON.stringify(data));assert.equal(json.sections['Finished work'].length,3,'structured JSON keeps Finished work');}

// ---- 6. Every buyer family: renders, no repeated section, no evidence codes, voice ----
const counts={};
for(const fam of FAMILIES){const r=await render(fam,{cost:fam==='owner'?'priced':'none'}),t=flat(r.pg);counts[fam]=r.pg.length;
 const titles=r.pg[1].filter((x,i,a)=>/^\d+$/.test(a[i+1]||'')&&!/^\d+$/.test(x)&&x!=='What is inside');assert.equal(new Set(titles).size,titles.length,fam+': a section listed twice');
 assert.ok(!/\bE\d+\b/.test(t+r.text),fam+': an evidence code is printed');
 assert.ok(!/\b(leverage|streamline|seamless|unlock|game-changer)\b/i.test(t),fam+': a banned word');assert.ok(!/\bApproved\b/.test(t),fam+': Approved');
 if(fam==='solo')assert.ok(!/\byour team\b|\bTEAM ROLES\b/i.test(t),'solo: team');
 assert.ok(entry(r.pg,'Finished work')&&entry(r.pg,'For your situation'),fam+': new sections');
 if(fam==='ai_leader')assert.ok(t.includes('HOW IT FLOWS')&&t.includes('Coder checks and edits'),'ai_leader: flow diagram');}
const big=Object.entries(counts).filter(([f,n])=>f!=='solo'&&n>28);
if(big.length)console.warn('WARN page count above the ~28 target (warning only, no size test): '+big.map(([f,n])=>f+' '+n).join(', '));

// ---- 7. Round 4 fixes: zero literal pilcrows in Finished work PDF, dedupe confirm bullets, timeline multi-owner, Technology alternatives display ----
{const f=await familyFixture('owner',{cost:'priced',mutate:d=>{
  d.sections['Finished work'][0].example_input='Ticket #401 ¶ Customer: Alex ¶ Issue: No cooling in upstairs zone';
  d.sections['Finished work'][0].expected_output='Subject: We received your request ¶ Hi Alex, ¶ We have your upstairs cooling request and will confirm a tech window shortly.';
  d.sections['30/60/90 roadmap'][0].owner='Customer service rep';
  d.sections['30/60/90 roadmap'][1].owner='Office manager';
  d.sections['30/60/90 roadmap'][2].owner='Service manager';
  d.sections['30/60/90 roadmap'][3].owner='Install manager';
 }});
 const b=pdfExport(f.data,{preparedFor:'Ridgeway Heating & Air',answers:f.answers}),pg=pdfPages(b),text=actual(b);
 assert.ok(!text.includes('¶')&&!flat(pg).includes('¶'),'zero literal pilcrows anywhere in rendered PDF');
 for(const piece of ['Ticket #401','Customer: Alex','Issue: No cooling in upstairs zone','Subject: We received your request','Hi Alex,'])assert.ok(text.includes(piece),'split pilcrow line printed: '+piece);
 const execPage=pg[entry(pg,'Executive summary')-1].join(' ').replace(/\s+/g,' ');
 assert.ok(execPage.includes('Owners: Customer service rep, Office manager, Service manager and others'),'timeline lists distinct owners for multi-workflow window: '+execPage);
 const deduped=dedupeConfirmItems([
  {text:'Confirm whether the Office manager holds admin access to ChatGPT Business.'},
  {text:'Office manager admin access to ChatGPT Business still needs to be confirmed.'},
  {text:'Verify whether ServiceTitan export includes callback tags.'},
  {text:'ServiceTitan export callback tags must be verified before pilot.'},
  {text:'Check Podium saved-reply character limits.'},
  {text:'Confirm Install manager seat count.'},
  {text:'Verify weekly KPI spreadsheet tab names.'},
  {text:'Confirm technician job-note training date.'},
  {text:'Verify parts reorder threshold with Owner.'}
 ],{max:6});
 assert.equal(deduped.length,6,'near-duplicate confirm bullets collapsed and capped at 6');
 assert.ok(deduped.some(x=>x.text.includes('Office manager'))&&deduped.filter(x=>x.text.includes('Office manager')).length===1,'duplicate Office manager confirm bullet removed');
 assert.ok(deduped.filter(x=>x.text.includes('ServiceTitan')).length===1,'duplicate ServiceTitan confirm bullet removed');}

// ---- 8. Round 5 fixes: Appendix USED FOR, global display mapping, ASCII -> 5-box flow, Quote-needed combo, multi-venture cover, solo checklist eyebrow, tighter dedupe ----
{
 // 8a. Appendix USED FOR lists actual customer-facing section names for source E1 / source 1 citations, never "not cited in the text."
 const f=await familyFixture('owner',{cost:'priced',mutate:d=>{
  d.sections['Technology alternatives'][0].unknowns_or_assumptions='Confirm ChatGPT Business seat count held as evidence source E1; Implementation options and Technology alternatives note custom integration is not in the supplied evidence.';
 }});
 const b=pdfExport(f.data,{preparedFor:'Brightside Plumbing & Heating',answers:f.answers}),pg=pdfPages(b),text=actual(b),all=flat(pg)+' '+text;
 const appPage=pg[entry(pg,'Appendix: Sources we checked')-1].join(' ').replace(/\s+/g,' ');
 assert.ok(!/not cited in the text/i.test(appPage),'Appendix never says "not cited in the text" when cited: '+appPage);
 assert.ok(appPage.includes('Cost assumptions')&&appPage.includes('Other tools we weighed'),'Appendix USED FOR lists citing customer-facing sections: '+appPage);
 // 8b. Global buyer-text sanitization
 assert.equal(cleanBuyerText('See Technology alternatives and Implementation options; price not in the supplied evidence and held as evidence source E1.'),'See Other tools we weighed and Options we weighed; price not yet verified and listed in source E1.');
 assert.ok(!/not in the supplied evidence|held as evidence source/i.test(all),'pipeline jargon scrubbed globally from PDF');
 assert.ok(all.includes('listed in source 1')&&all.includes('not yet verified'),'jargon replaced cleanly');
 // 8c. Page 1 with a priced tool plus a quote-only tool (design v7, p1b): "$49 a month + priced on request", no range.
 const fq=await familyFixture('owner',{cost:'priced',mutate:d=>{
  d.sections['Cost assumptions'].forEach((r,i)=>{
   r.recurring_cost=i===0?'USD 49 a month: 1 Coupler.io Starter plan, source E1':i===1?'Quote needed: ServiceTitan integration add-on for 2 technicians (priced on request)':'None: uses tools you already pay for';
  });
 }});
 const bq=pdfExport(fq.data,{preparedFor:'Brightside Plumbing & Heating',answers:fq.answers}),p1q=pdfPages(bq)[2].join(' ').replace(/\s+/g,' ');
 assert.ok(p1q.includes('$49 a month + priced on request'),'Page 1 shows "$49 a month + priced on request" when priced + quote-only: '+p1q);
 // A buyer is never left at "pending quote" (10 Dec 2026) and a quote-only tool never prints a figure, band or range.
 assert.ok(!p1q.includes('Pending quote')&&/ask each vendor/i.test(p1q)&&!/payback|After the quotes|planning band|\$549/i.test(p1q),'Page 1 names the next step, with no range for the quote-only tool: '+p1q);
 // A draft that still carries a band is refused at the cost shape, so it never prints (assessment-financial costFieldIssue).
 const fb=await familyFixture('owner',{cost:'priced',mutate:d=>{
  d.sections['Cost assumptions'].forEach((r,i)=>{
   r.recurring_cost=i===0?'USD 49 a month: 1 Coupler.io Starter plan, source E1':i===1?'Quote needed: ServiceTitan integration add-on for 2 technicians (planning band USD 500–1,000 a month)':'None: uses tools you already pay for';
  });
 }});
 const p1b=pdfPages(pdfExport(fb.data,{preparedFor:'Brightside Plumbing & Heating',answers:fb.answers}))[2].join(' ').replace(/\s+/g,' ');
 assert.ok(!p1b.includes('$549–$1,049')&&!/\$500|planning band/i.test(p1b),'a band on a quote-only tool never reaches page 1: '+p1b);
 // 8d. Multi-venture cover name combines both ventures
 assert.deepEqual(pageOneBusiness({automation_scope:'multi_venture',venture_1:'Loop Labs: B2B SaaS analytics',venture_2:'Fieldnote: boutique research consultancy'}),{business:'Loop Labs & Fieldnote',business_source:'venture_1 & venture_2 answers'});
 // 8e. Solo 2nd tonight card with "checklist" in title gets CHECKLIST eyebrow
 const fs=await familyFixture('solo',{mutate:d=>{
  d.sections['For your situation'].push({kind:'tonight',title:'Month-end close checklist',body:'1. Export bank feed ¶ 2. Reconcile uncategorized items ¶ 3. Review P&L variance.',fact_key:'workflows',fact_quote:d.sections['For your situation'][0].fact_quote,unknowns_or_assumptions:'None.'});
 }});
 const bs=pdfExport(fs.data,{answers:fs.answers}),sitFlat=flat(pdfPages(bs));
 assert.ok(sitFlat.includes('CHECKLIST')&&sitFlat.includes('Month-end close checklist'),'solo checklist card gets CHECKLIST eyebrow');
 // 8f. Flow diagram with ASCII -> and 5 longer steps (>90 chars) still renders as 5 boxes (with › arrows)
 const fa=await familyFixture('ai_leader',{mutate:d=>{
  const fl=d.sections['For your situation'].find(r=>r.kind==='flow');
  fl.body='Denied claim in Epic work queue (Biller) -> Biller pastes denial reason, cleared claim fields and policy excerpt into Copilot in Word, made-up cases until the Privacy officer and CISO clear it -> Copilot fills the appeal template and marks [BILLER CHECK] -> Biller checks each fact against Epic, edits, signs -> Biller sends via the current payer channel and logs minutes';
 }});
 const ba=pdfExport(fa.data,{answers:fa.answers}),faFlat=flat(pdfPages(ba));
 assert.ok((faFlat.match(/›/g)||[]).length>=4,'5-step ASCII -> flow with >90-char steps renders as visual box diagram');
 // 8g. Tighter dedupeConfirmItems collapses 65%+ subset overlap and keeps the richer bullet
 const sub=dedupeConfirmItems([
  {text:'Confirm ServiceTitan callback tags.'},
  {text:'Confirm whether ServiceTitan callback tags export cleanly into the weekly sheet before pilot.'}
 ]);
 assert.equal(sub.length,1,'subset-overlapping confirm bullet collapsed');
 assert.ok(sub[0].text.includes('weekly sheet'),'richer confirm bullet kept');
}
console.log('BLUEPRINT_ELEVATION_PASS page 1 answer, finished work first, one block per workflow, dated weeks, proposal last, exports with new sections; pages '+Object.entries(counts).map(([f,n])=>f+' '+n).join(', '));
