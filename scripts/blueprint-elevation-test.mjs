import assert from 'node:assert/strict';
// The $1,500 bar for the Blueprint PDF (buyer read of 6 Dec 2026, ~/Work/wkys-test-blueprints/buyer-pov-elevation.md):
// page 1 answers the question, finished work comes before the reference sections, the seven per-workflow sections print
// as one block with each fact once, real dates instead of "Day 1", the proposal last, and every export still works when
// a Blueprint carries the new sections. One fixture per buyer family (scripts/blueprint-elevation-fixture.mjs).
import {familyFixture,FAMILIES} from './blueprint-elevation-fixture.mjs';
import {pdfExport,weekOne,weekLabel,MERGED,MERGED_TITLE} from '../server/assessment-pdf.mjs';
import {workbookExport} from '../server/assessment-exports.mjs';
import {decisionDocuments,documentText} from '../server/assessment-decision.mjs';
import {leadershipDeck} from '../server/assessment-leadership-deck.mjs';
import {storedZip} from '../server/assessment-exports.mjs';
import {pageOneFigures} from '../server/assessment-financial.mjs';
import {implementationProposal,customerProposalText} from '../server/implementation-proposal.mjs';
import {pdfPages,actualText as actual} from './pdf-read.mjs';

const flat=pg=>pg.map(p=>p.join(' ')).join(' ').replace(/\s+/g,' ');
const entry=(pg,title)=>{const i=pg[1].indexOf(title);return i<0?null:Number(pg[1][i+1]);};
async function render(family,opts={},extra={}){const f=await familyFixture(family,opts);
 const proposal=customerProposalText(implementationProposal({format:'structured',report_sha256:f.data.report_sha256,sections:f.doc.sections}),{customerOwner:'the owner'});
 const b=pdfExport({...f.data,proposal,llm_handoff:'Implementation Handoff',...extra},{preparedFor:f.answers.business_name,answers:f.answers});return {...f,b,pg:pdfPages(b),text:actual(b)};}

// ---- 3. One "How each workflow runs" block per workflow, each fact once ----
{const f=await familyFixture('owner',{cost:'priced'});
 // The same fact in two sections (trigger) and a fact only one section holds.
 f.doc.sections['Workflow inventory'][0].trigger=f.doc.sections['Automation inventory'][0].trigger='When a plumber closes a job ticket on the tablet';
 const shared=f.doc.sections['Workflow inventory'][0].trigger,only=f.doc.sections['Build specifications'][0].rollback;
 const {renderStructure}=await import('../server/assessment-structure.mjs');const {attachFinancialModel}=await import('../server/assessment-financial.mjs');
 const report=attachFinancialModel(renderStructure(f.doc),f.answers,{draft:true});const b=pdfExport({...f.data,report},{answers:f.answers}),pg=pdfPages(b),text=actual(b);
 const at=entry(pg,MERGED_TITLE);assert.ok(at,'contents lists '+MERGED_TITLE);for(const h of MERGED)assert.equal(entry(pg,h),null,'not printed on its own: '+h);
 const count=(s,x)=>s.split(x).length-1;assert.equal(count(text,shared),1,'a fact two sections share prints once');assert.ok(text.includes(only),'a fact one section holds is printed');
 for(const w of f.doc.sections['Workflow inventory'])assert.ok(flat(pg.slice(at-1)).includes(w.name),'a block per workflow: '+w.name);
 for(const h of MERGED)for(const row of f.doc.sections[h])for(const [k,v] of Object.entries(row)){if(['fact_key','workflow_id','approach'].includes(k))continue;assert.ok(text.includes(k==='fact_quote'?v:v)||text.toLowerCase().includes(String(v).toLowerCase()),`${h} ${k} dropped`);}}

// ---- 1. Page 1 = the one-page answer, figures from pageOneFigures ----
{const r=await render('owner',{cost:'priced'}),fig=pageOneFigures(r.answers,r.doc.sections),p1=r.pg[2],t=p1.join(' ');
 assert.ok(fig&&fig.payback_weeks>0&&!fig.nothing_to_buy,'owner fixture is priced and pays back');
 assert.equal(entry(r.pg,'Your answer on one page'),3,'page 1 after the cover and contents');
 assert.ok(p1.includes('Brightside Plumbing & Heating'),'business name');
 const names=r.doc.sections['Prioritized opportunities'].slice(0,3).map(o=>r.doc.sections['Workflow inventory'].find(w=>w.workflow_id===o.workflow_id).name);
 assert.ok(names.every(n=>p1.includes(n))&&p1.indexOf(names[0])<p1.indexOf(names[1])&&p1.indexOf(names[1])<p1.indexOf(names[2]),'top 3 ranked: '+names);
 assert.ok(!p1.includes(r.doc.sections['Workflow inventory'][3].name),'only the top 3');
 const hours=fig.hours_month>=10?String(Math.round(fig.hours_month)):String(Math.round(fig.hours_month*10)/10);
 assert.ok(p1.includes(hours)&&p1.includes('$'+fig.value_month_usd.toLocaleString('en-US'))&&t.includes('At your $42 an hour'),'hours back and their worth at their rate');
 assert.ok(p1.includes('$'+fig.new_cost_month_usd.toLocaleString('en-US'))&&!t.includes('No new spending'),'new cost a month');
 assert.ok(p1.includes(String(fig.payback_weeks))&&/To cover the \$1,500 Blueprint fee and \$1,500 of setup/.test(t),'payback in weeks against $1,500 plus the plan setup: '+t);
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
 assert.equal(pageOneFigures(r.answers,r.doc.sections).payback_weeks,null);
 assert.ok(t.includes('Not in year one')&&t.includes('does not pay back in year one'),'no payback said plainly');}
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

// ---- 4. The proposal is last and short ----
{const r=await render('ai_leader'),p=entry(r.pg,'Implementation proposal (optional)'),close=entry(r.pg,'What happens next');
 assert.ok(close&&p>close&&p>entry(r.pg,'Your AI handoff file'),'proposal after the closing page and every value page');assert.ok(r.pg.length-p+1<=2,'proposal at most 2 pages');
 assert.ok(r.pg[1].indexOf('Implementation proposal (optional)')===r.pg[1].findLastIndex(x=>/[A-Za-z]/.test(x)&&!/Fingerprint|^Page /.test(x)&&x!=='SPRY AI BLUEPRINT'),'last contents entry');}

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
console.log('BLUEPRINT_ELEVATION_PASS page 1 answer, finished work first, one block per workflow, dated weeks, proposal last, exports with new sections; pages '+Object.entries(counts).map(([f,n])=>f+' '+n).join(', '));
