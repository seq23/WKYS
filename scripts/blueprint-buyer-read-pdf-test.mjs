import assert from 'node:assert/strict';
// The buyer read of the five paid TEST Blueprints (10 Dec 2026, ~/Work/wkys-test-blueprints/recovered-10dec): what the
// PDF renderer and the money labels got wrong, one check per finding (R1-R8). Meaning, not wording: each check reads
// the figures and what they are said to be, never a sentence as it is phrased today.
import {familyFixture} from './blueprint-elevation-fixture.mjs';
import {pdfExport,textWidth,stepItems,namedWorkflowLead,namedWorkflowCodes} from '../server/assessment-pdf.mjs';
import {pageOneFigures,renderFinancialModel,withPlanFromReport,FINANCIAL_WORDINGS} from '../server/assessment-financial.mjs';
import {pdfPages,actualText,pageDepths} from './pdf-read.mjs';

const R=552,FOOT='SPRY AI BLUEPRINT';
// ONLY=R4 runs one finding's checks (for its mutation proof); the suite runs them all.
const run=k=>!process.env.ONLY||process.env.ONLY===k;
const flat=p=>p.join(' ').replace(/\s+/g,' ');
async function render(family,opts={},data={}){const f=await familyFixture(family,opts);
 const b=pdfExport({...f.data,...data},{preparedFor:f.answers.business_name,answers:f.answers});return {...f,b,pg:pdfPages(b)};}
// A page's own strings, without the running head and footer drawn last.
const body=p=>{const i=p.lastIndexOf(FOOT);return i<0?p:p.slice(0,i);};
const finText=pg=>flat(pg.filter((p,i)=>i>1&&p.includes('Financial scenarios')).flat());
const count=(s,re)=>(s.match(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))||[]).length;

// ---- R1: page 1's payback is the time-value payback, never a bare "Payback" beside "Cash payback not reached" ----
if(run('R1')){const r=await render('owner',{cost:'priced'}),p1=flat(r.pg[2]),fig=pageOneFigures(r.answers,r.doc.sections);
 assert.ok(Number.isInteger(fig.payback_weeks)&&p1.includes(String(fig.payback_weeks)),'page 1 still shows the computed weeks');
 assert.ok(!r.pg[2].includes('PAYBACK'),'no bare PAYBACK tile');
 const label=r.pg[2].find(t=>/^[A-Z ]+$/.test(t)&&/FREED TIME/.test(t)),at=p1.indexOf(label||'\u0000'),note=p1.slice(at,at+400);
 assert.ok(label,'the tile says its payback comes from freed time');
 assert.ok(/not cash/i.test(note)&&/Financial scenarios/.test(note),'the tile note says it is time value and points to Financial scenarios for cash: '+note);}
// No avoidable cash: the scenarios say once that the return is staff time, never -100% ROI or "loses cash" per case.
// Both wordings of the stored money block: today's (wording 2) and a Blueprint published before it (wording 1, which
// printed "loses cash" and -100% per case); the PDF tells the same story for either.
const asPublished=(r,wording)=>wording===2?r:{...r,data:{...r.data,report:r.report.replace(/^Financial scenarios\n--- SPRY FINANCIAL MODEL v1 ---\n[\s\S]*?\n--- END SPRY FINANCIAL MODEL ---$/m,()=>renderFinancialModel(withPlanFromReport(r.answers,r.report),{wording}))}};
const reRender=r=>{const b=pdfExport(r.data,{preparedFor:r.answers.business_name,answers:r.answers});return {...r,b,pg:pdfPages(b)};};
for(const wording of FINANCIAL_WORDINGS)if(run('R1')){const r=reRender(asPublished(await render('owner',{cost:'priced',answers:{finance_avoidable_cash_month_usd:'0'}}),wording)),t=finText(r.pg);
 assert.ok(r.data.financial_model.scenarios.every(s=>s.year_one_cash_roi_basis_points===-10000),'fixture: the model\'s cash ROI is -100% in every case');
 if(wording===1)assert.equal(count(r.data.report,/loses cash/),3,'fixture: the old stored block says "loses cash" per case');
 assert.ok(!/-100(\.00)?%/.test(t)&&!/loses cash|not reached/i.test(t),'no -100% ROI, "not reached" payback or "loses cash" in the PDF');
 assert.equal(count(t,/freed time, not cash/i),1,'the return is said once to be freed time, not cash');
 assert.ok(!/Year-one cash ROI/.test(t),'no cash ROI row when there is no cash');
 assert.ok(/estimates?, not guarantee/i.test(flat(r.pg.flat()))||/not guaranteed/i.test(flat(r.pg.flat())),'the estimates-not-guarantees line stays');}
// Cash saved but less than the cost: the loss is said once, not once per scenario.
for(const wording of FINANCIAL_WORDINGS)if(run('R1')){const r=reRender(asPublished(await render('owner',{cost:'loss'}),wording)),t=finText(r.pg);
 assert.ok(r.data.financial_model.scenarios.every(s=>s.year_one_net_cash_cents<0),'fixture: every scenario is short of cash in year one');
 if(wording===1)assert.equal(count(r.data.report,/loses cash/),3,'fixture: the old stored block says "loses cash" per case');
 assert.ok(!/In plain words|loses cash/i.test(t),'the per-scenario "loses cash" line is not printed');
 assert.equal(count(t,/conservative, base and optimistic cases/i),1,'the shortfall is stated once, naming the cases');}

// ---- R2: the hours tile says the plan's own estimate out of the eligible hours entered ----
if(run('R2')){const r=await render('owner',{cost:'priced'}),fig=pageOneFigures(r.answers,r.doc.sections),p1=flat(r.pg[2]);
 assert.ok(fig.plan_hours_week<fig.eligible_hours_week,'fixture: the plan frees fewer hours than were entered');
 assert.ok(!/From the eligible hours you entered/i.test(p1),'never says the hours are the eligible hours entered');
 const note=p1.slice(p1.indexOf('HOURS BACK EACH MONTH'),p1.indexOf('WHAT THOSE HOURS'));
 assert.ok(note.includes(' '+fig.plan_hours_week+' ')&&note.includes(' '+fig.eligible_hours_week+' ')&&note.includes(fig.realization_percent+'%'),'the note names the plan hours, the eligible hours and the realization: '+note);}

if(run('R2')){const r=await render('owner',{cost:'priced',answers:{finance_eligible_hours_week:'1'}}),p1=flat(r.pg[2]),note=p1.slice(p1.indexOf('HOURS BACK EACH MONTH'),p1.indexOf('WHAT THOSE HOURS'));
 assert.ok(/\b1 hour\b/.test(note)&&!/\b1 hours\b/.test(note),'one hour reads "1 hour", never "1 hours": '+note);}

// ---- R3: avoidable cash that drives a cash claim is attributed to the buyer's own figure ----
if(run('R3')){const r=await render('owner',{cost:'priced'}),t=finText(r.pg),entered=Number(r.answers.finance_avoidable_cash_month_usd);
 assert.ok(entered>0&&/remove an estimated \$[\d,.]+ of cash spending/.test(t),'fixture: a cash claim is printed');
 const claim=t.indexOf('of cash spending a year'),src=new RegExp('\\$'+entered.toLocaleString('en-US')+'\\b[^.]*you told us').exec(t);
 assert.ok(src&&src.index>claim&&src.index-claim<400,'the cash claim is followed by the buyer\'s own monthly figure, said to be theirs');
 assert.ok(/your estimate/i.test(t),'the avoidable cash rows say they are the buyer\'s estimate');
 assert.ok(new RegExp('of the \\$'+entered.toLocaleString('en-US')+'/mo you told us').test(flat(r.pg[2])),'page 1 names the cash as the buyer\'s figure too');}

// ---- R4: small-caps labels never run past the right margin, at any length ----
if(run('R4')){const long='Prepare private adoption issues register for the regional exception checklist and the monthly controller sign-off';
 assert.ok(long.length>=110);
 const r=await render('owner',{cost:'priced',mutate:d=>{d.sections['Workflow inventory'][0].name=long;}});
 const raw=Buffer.from(r.b).toString('latin1'),ops=[...raw.matchAll(/BT \/(F\d) ([\d.]+) Tf ([\d.-]+) Tc [\d. ]+ rg ([\d.-]+) ([\d.-]+) Td \(((?:[^\\)]|\\.)*)\) Tj ET/g)];
 const un=s=>s.replace(/\\([()\\])/g,'$1').replace(/\\([0-7]{3})/g,(_,o)=>String.fromCharCode(parseInt(o,8)));
 let caps=0;for(const [,font,size,tc,x,,s] of ops){if(font!=='F2')continue;const text=un(s);if(/PREPARE PRIVATE/.test(text))caps++;
  assert.ok(Number(x)+textWidth(text,Number(size),Number(tc))<=R+1,`bold text runs past the right margin: "${text.slice(0,60)}" ends at ${(Number(x)+textWidth(text,Number(size),Number(tc))).toFixed(1)}`);}
 assert.ok(caps>=2,'the long name is printed as a small-caps label');
 assert.ok(flat(r.pg.flat()).includes('CONTROLLER SIGN-OFF'),'the end of the long label is printed, not cut');}

// ---- R5: a " | " divider prints as a clear separator, never a bar that reads as a capital I ----
if(run('R5')){const r=await render('owner',{cost:'priced',mutate:d=>{d.sections['Finished work'][0].deliverable='Paste this header row into A1: Exception type | Standard description | Note pattern';}});
 assert.ok(!r.pg.flat().some(t=>/(^|\s)\|(\s|$)/.test(t)),'no spaced bar is drawn');
 assert.ok(flat(r.pg.flat()).includes('Exception type · Standard description · Note pattern'),'the columns are split by a middle dot');
 assert.ok(actualText(r.b).includes('Exception type | Standard description'),'copied text keeps the original divider');}

// ---- R6: no stranded lines, no lone table header, short rows and short letters stay whole ----
// Rows: a short value never splits; a long one that crosses a page carries at least three lines each side.
if(run('R6')){let crossed=0;for(let k=20;k<=60;k++){const filler=Array.from({length:k},(_,i)=>'Filler paragraph '+i+' of plain text.').join('\n');
 const f=await familyFixture('owner');
 const pg=pdfPages(pdfExport({...f.data,financial_model:null,report:'Long value\n'+filler+'\nnote: '+'short '.repeat(85).trim()+'\nowner: '+'word '.repeat(200).trim()+'\nlast: EndMarker'}));
 const pages=re=>pg.map(p=>p.filter(t=>re.test(t)).length),s=pages(/^short\b/),w=pages(/^word\b/);
 assert.equal(s.filter(n=>n>0).length,1,`k=${k}: a short row is never split`);
 const on=w.map((n,i)=>[n,i]).filter(([n])=>n>0);if(on.length>1){crossed++;assert.ok(on.at(-1)[0]>=3&&on[0][0]>=3,`k=${k}: a split row keeps three lines each side (${on.map(x=>x[0])})`);}}
 assert.ok(crossed>=3,'the sweep produced long rows that cross a page');}
// A letter ready to copy never leaves its sign-off with under three lines of it.
if(run('R6')){let crossed=0;for(let k=0;k<=140;k+=5){const r=await render('functional',{mutate:d=>{const s=d.sections['For your situation'];
  s.find(x=>x.kind==='monday_90_minutes').body=Array.from({length:k},(_,i)=>'Step '+i+' of the morning.').join(' ')||'Start at nine.';
  s.find(x=>x.kind==='approval_request').body='brief '.repeat(90).trim()+' ¶ brief sign-off';
  s.find(x=>x.kind==='team_note').body=Array.from({length:8},()=>'memo '.repeat(45).trim()).join(' ¶ ')+' ¶ memo sign-off, Dana';}});
  const pages=re=>r.pg.map(p=>p.filter(t=>re.test(t)).length).map((n,i)=>[n,i]).filter(([n])=>n>0),b=pages(/^brief\b/),m=pages(/^memo\b/);
  if(b.length>1)assert.ok(b[0][0]>=3&&b.at(-1)[0]>=3,`k=${k}: a split short letter keeps three lines each side (${b.map(x=>x[0])})`);
  if(m.length>1){crossed++;assert.ok(m.at(-1)[0]>=3,`k=${k}: the sign-off page carries at least three lines of the letter (${m.map(x=>x[0])})`);}}
 assert.ok(crossed>=5,'the sweep produced letters that cross a page');}
// A table header never sits at a page foot with its first row on the next page.
if(run('R6')){let tried=0;for(let k=0;k<=42;k+=3){const r=await render('owner',{cost:'priced',mutate:d=>{
  d.sections['First five weeks'][4].actions='Check the 30-day number and decide what stays. '+Array.from({length:k},(_,i)=>'Note '+i+' on the week.').join(' ');
  d.sections['Current technology'][0].gap='gap '.repeat(150).trim();}});
  const bodies=r.pg.map(body);tried++;
  for(let i=2;i<bodies.length-1;i++){const a=bodies[i],b=bodies[i+1];for(let n=2;n<=6;n++){const tail=a.slice(-n),head=b.slice(0,n);
   assert.ok(!(tail.length===n&&tail.every(t=>/^[A-Z][A-Z /&-]+$/.test(t))&&tail.join('|')===head.join('|')),`k=${k}: page ${i+1} ends on a table header repeated on page ${i+2}: ${tail.join(' | ')}`);}}}
 assert.ok(tried>=10);}

// ---- R7: week rows name the workflow, never "W1:", and the week label prints once ----
if(run('R7'))assert.equal(namedWorkflowLead('W2: the Reviewer runs it',{W1:'Chase',W2:'Invoice batch'}),'Invoice batch: the Reviewer runs it');
if(run('R7'))assert.equal(namedWorkflowLead('W1: the Reviewer runs it',{W1:'Chase'}),'The Reviewer runs it','one workflow: the code is dropped');
if(run('R7'))assert.equal(namedWorkflowLead('Week rows count',{W1:'Chase'}),'Week rows count','no code: unchanged');
if(run('R7')){const r=await render('owner',{cost:'priced',mutate:d=>{for(const w of d.sections['First five weeks'])w.actions='W2: '+w.actions;}},{published_at:'PRIVATE REVIEW ONLY — NOT PUBLISHED'});
 const name=r.doc.sections['Workflow inventory'][1].name,weeks=r.pg.filter(p=>p.includes('First five weeks')&&p.some(t=>/^Week \d$/.test(t)));
 assert.ok(weeks.length,'the weeks page is found');const all=weeks.flat();
 assert.ok(!all.some(t=>/^W\d+:/.test(t)),'no week row starts with a workflow code');
 assert.ok(all.some(t=>t.startsWith(name+':')),'the week row names the workflow');
 assert.equal(all.filter(t=>t==='Week 1').length,1,'"Week 1" prints once');}
if(run('R7')){const r=await render('solo',{mutate:d=>{for(const w of d.sections['First five weeks'])w.actions='W1: '+w.actions;}});
 assert.ok(!r.pg.flat().some(t=>/^W1:/.test(t)),'one workflow: no code');}

// ---- R8: an inline numbered list stays with the sentence that introduces it, one item a line ----
if(run('R8')){const v='In the restricted workspace, create the Google Sheets file Backlog Review pilot (proposed name, the COO confirms). Add a tab named Checklist (proposed) and paste one line per row in column A: 1. Week rows count equals the restricted workspace count; 2. Row ID, Service line, Opened date, Status, Owner filled on every row; 3. Each MISMATCH row notes the source record checked; 4. COO review date.';
 const steps=stepItems(v);
 assert.equal(steps.length,2,'two steps: create the file, then add the tab with its lines');
 assert.ok(!steps.some(s=>/;\s*\d+\.$/.test(s)),'no step ends in a stray "; 2."');
 assert.deepEqual(steps[1].split('\n').slice(1).map(l=>l.match(/^(\d+)\. /)?.[1]),['1','2','3','4'],'the list items stay in order, one a line');
 assert.deepEqual(stepItems('1. Open it. 2. Paste it.'),['Open it.','Paste it.'],'a numbered value is still its list');
 assert.deepEqual(stepItems('Open the file. Paste the rows.'),['Open the file.','Paste the rows.'],'plain sentences are still steps');
 const r=await render('owner',{cost:'priced',mutate:d=>{d.sections['Three quick wins'][0].steps=v;}}),first=r.pg.filter(p=>p.includes('Your first step this week')).flat();
 assert.ok(!first.some(t=>/;\s*\d+\.$/.test(t.trim())),'the PDF has no step ending in a stray number');
 assert.ok(first.includes('1. Week rows count equals the restricted workspace count')&&first.includes('4. COO review date.'),'each list item is its own line');}

// ---- R9: the money section never leaves a page mostly blank because the chart moved whole to the next page ----
// Buyer read 10 Dec 2026: the section opened mid-page, the chart did not fit, and 40% of the page was left blank. Swept
// over where the section opens; the page that opens it (the "In short" line) is at least 70% full.
if(run('R9')){let late=0;for(let k=0;k<=56;k+=2){const r=await render('owner',{cost:'priced',mutate:d=>{d.sections['30/60/90 roadmap'].at(-1).unknowns_or_assumptions='note '.repeat(6*k+1).trim();}}),depth=pageDepths(r.b);
  const at=r.pg.findIndex(p=>p.some(t=>/^In short \(base case\)/.test(t)));assert.ok(at>1,`k=${k}: the money section is found`);
  const chartOn=r.pg.findIndex(p=>p.includes('Year one, in cash'));if(chartOn>at)late++;
  assert.ok(depth[at]>=0.7,`k=${k}: the page opening Financial scenarios is only ${Math.round(depth[at]*100)}% full`);
  const heads=r.pg.slice(at,at+3).map(p=>p.filter(t=>/^Conservative \(/.test(t)).length);assert.ok(heads.every(n=>n<=1),'the scenario columns head each page once');}
 assert.ok(late>=3,'the sweep produced openings where the chart could not fit after the lead');}

// ---- R10: no page carries only a short tail of a section before the AI handoff page ----
// Buyer read 10 Dec 2026: a 12-line tail (intake quotes and a confirm note) sat alone on a page, because the handoff
// page was kept whole and could not follow it. Swept over the tail's length. A part still opens a fresh page after a
// page about 40% full (partBreak's TAIL); a tail shorter than that is followed on its own page.
if(run('R10')){let tails=0;for(let k=0;k<=40;k+=2){const r=await render('owner',{cost:'priced',mutate:d=>{d.sections['Ownership transfer'].at(-1).unknowns_or_assumptions='note '.repeat(8*k+1).trim();}},{llm_handoff:'handoff'}),depth=pageDepths(r.b);
  const h=r.pg.findLastIndex(p=>p.includes('Your AI handoff file'));assert.ok(h>2,`k=${k}: the handoff page is found`);
  const opensPage=body(r.pg[h]).findIndex(t=>t==='Your AI handoff file')<=2;
  if(!opensPage)tails++;
  assert.ok(depth[h-1]>=0.38,`k=${k}: page ${h} before the handoff is only ${Math.round(depth[h-1]*100)}% full`);}
 assert.ok(tails>=3,'the sweep produced short tails the handoff follows on the same page');}

// ---- R11: prose names the workflow, never its code ----
if(run('R11')){const names={W1:'Month-end client chase',W2:'Weekly backlog review and private operating review checklist'};
 assert.equal(namedWorkflowCodes('IT confirms access and W1 has passed four cycles.',names),'IT confirms access and Month-end client chase has passed four cycles.');
 assert.equal(namedWorkflowCodes('After four weekly W2 cycles, decide.',names),'After four weekly Workflow 2 cycles, decide.','a name too long for a sentence reads as its number');
 assert.equal(namedWorkflowCodes('W1: the Reviewer runs it',names),'W1: the Reviewer runs it','a leading "W1:" is left to namedWorkflowLead');
 assert.equal(namedWorkflowCodes('Form W12 and AW1 stay',{}),'Form Workflow 12 and AW1 stay','only a whole code is read');
 const r=await render('owner',{cost:'priced',mutate:d=>{d.sections['What we would skip'][0].revisit_when='IT confirms integration access in writing and W1 has passed four weekly cycles.';d.sections['Prioritized opportunities'][0].unknowns_or_assumptions='Starts only after W2 is live.';}});
 const all=r.pg.slice(2).flat();
 assert.ok(!all.some(t=>/\bW\d+\b/.test(t)),'no workflow code is printed: '+all.filter(t=>/\bW\d+\b/.test(t)).slice(0,3).join(' | '));
 const name=r.doc.sections['Workflow inventory'][0].name;assert.ok(flat(all).includes('and '+name+' has passed four'),'the skip list names the workflow');}

// ---- R13: the "proposal shows the credit applied" line sits under "Have our team install it", never under the
// self-paced AI handoff step (buyer read 10 Dec 2026 on 0d713fa, solo p30). ----
if(run('R13')){const credit=/shows the credit applied/;
 const solo=await render('solo',{},{proposal:'Approved sample implementation scope.'}),soloAll=flat(solo.pg.flat());
 assert.ok(/at your own pace/.test(soloAll),'fixture: the solo closing is self-paced');
 assert.ok(!credit.test(soloAll),'self-paced closing: no credit line under the handoff step');
 const owner=await render('owner',{cost:'priced'},{proposal:'Approved sample implementation scope.'});
 assert.ok(credit.test(flat(owner.pg.flat())),'install closing: the credit line stays');}
// ---- R14: a "What we still need to confirm" box that fits on a page is never split across two (buyer read 10 Dec 2026
// on 0d713fa, solo p11-12 and p13-14: the split box ran under the next page's running header). ----
if(run('R14')){let checked=0;for(let k=0;k<=60;k+=3){const r=await render('owner',{cost:'priced',mutate:d=>{
  d.sections['Current technology'][0].gap='gap '.repeat(20+8*k).trim();
  d.sections['Security and permissions'].forEach((s,i)=>{s.unknowns_or_assumptions='Confirm item ZQ'+i+' with the owner before the pilot week starts.';});}});
  const n=r.doc.sections['Security and permissions'].length,where=i=>r.pg.findIndex(p=>p.join(' ').includes('ZQ'+i));
  const pages=Array.from({length:n},(_,i)=>where(i));if(pages.some(p=>p<0))continue;checked++;
  assert.ok(pages.every(p=>p===pages[0]),`k=${k}: the confirm box is split across pages ${pages.join(',')}`);}
 assert.ok(checked>=15,'fixture: the sweep rendered the confirm box ('+checked+')');}
// ---- R12: the money section and page 1 tell one payback story (buyer read 10 Dec 2026 on 0d713fa: page 1 "36 weeks",
// money page only "cash payback does not apply"). With no cash, the money section gives the same weeks as page 1's tile;
// with a vendor quote pending, it gives no weeks (page 1 says "Pending quote"). ----
if(run('R12'))for(const wording of FINANCIAL_WORDINGS){const r=reRender(asPublished(await render('owner',{cost:'priced',answers:{finance_avoidable_cash_month_usd:'0'}}),wording)),t=finText(r.pg),fig=pageOneFigures(r.answers,r.doc.sections);
 assert.ok(Number.isInteger(fig.payback_weeks),'fixture: page 1 has a weeks figure');
 const weeks=[...t.matchAll(/(\d+) weeks?\b/g)].map(m=>Number(m[1]));
 assert.ok(weeks.includes(fig.payback_weeks),'money section states page 1\'s '+fig.payback_weeks+' weeks (saw '+weeks.join(',')+')');
 assert.ok(flat(r.pg[2]).includes(String(fig.payback_weeks)),'page 1 shows the same weeks');}
if(run('R12')){const r=await render('owner',{cost:'priced',answers:{finance_avoidable_cash_month_usd:'0'},mutate:d=>{d.sections['Cost assumptions'][0].recurring_cost='Quote needed: enterprise add-on seats for the team';}}),t=finText(r.pg),fig=pageOneFigures(r.answers,r.doc.sections);
 assert.ok(fig.quote_needed,'fixture: a quote is pending');
 assert.ok(!/freed hours cover/i.test(t)&&/quote/i.test(t),'quote pending: the money section gives no payback weeks');}

// R13 (p2 owner read, 10 Dec 2026): each workflow's block gives how to build it straight after why it ranks, before
// what it handles: the main read is the install path, in rank order.
if(run('R13')){const r=await render('owner',{cost:'priced'}),t=flat(r.pg.slice(3).flat()).toLowerCase();
 const why=t.indexOf('why it ranks here'),build=t.indexOf('building it',why),handles=t.indexOf('what it handles',why);
 assert.ok(why>=0&&build>why&&handles>build,'install steps come right after the rank, before what it handles');}

// R14 (p7 champion, p4 functional, 10 Dec 2026): the buyer who needs someone else's yes gets one page right after page 1
// with page 1's figures, the order of work and the ready-to-send ask, printed once.
if(run('R14'))for(const [family,title] of [['champion','Make the case to your VP'],['functional','Ask for approval']]){
 const r=await render(family,{cost:'priced'}),at=r.pg.findIndex((p,i)=>i>2&&p.some(t=>t.toUpperCase()===title.toUpperCase()));
 assert.equal(at,3,family+': the case page follows page 1');
 const t=flat(body(r.pg[at])),fig=pageOneFigures(r.answers,r.doc.sections);
 assert.ok(fig&&t.includes('$'+Math.round(fig.value_month_usd).toLocaleString('en-US')),family+': the case page carries page 1\'s worth figure');
 const kind=family==='champion'?'sponsor_pitch':'approval_request',rec=r.doc.sections['For your situation'].find(x=>x.kind===kind),probe=String(rec?.body||'').slice(0,50);
 assert.ok(probe.length>20&&t.replace(/\s+/g,' ').includes(probe.replace(/\s+/g,' ').slice(0,30)),family+': the ready-to-send ask is on the page');
 assert.equal(count(flat(r.pg.slice(4).flat()),new RegExp(probe.slice(0,30).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))),0,family+': the ask is printed once');
}

console.log('blueprint buyer-read PDF checks passed');
