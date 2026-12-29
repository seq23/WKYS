// The plan tracker and the leadership slides (frozen v7 design PD87, PD153), through the real export route on the
// hand-made TEST publication: one row per workflow with its approval point, no money model, a Waiting on others sheet;
// slides in fixed sections with unique titles for business buyers only; combined buyers split by lane.
import assert from 'node:assert/strict';
import {exportResponse} from '../server/assessment-exports.mjs';
import {TRACKER_BANS,plainGates,trackerRows,slideGroups} from '../server/plan-tracker.mjs';
import {TOGETHER} from '../server/plan-facts.mjs';
import {businessLeaks} from '../server/blueprint-lanes.mjs';
import {readStoredZip} from './activation/p1-decision-artifacts.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

const {pub,doc,answers,data}=await fixturePublication();
const text=b=>Object.fromEntries([...readStoredZip(new Uint8Array(b))].map(([n,v])=>[n,Buffer.from(v).toString('utf8')]));
const cells=xml=>[...xml.matchAll(/<t xml:space="preserve">([^<]*)<\/t>|<v>([^<]*)<\/v>/g)].map(m=>m[1]??m[2]);

// T1 the tracker: the route serves an xlsx named plan-tracker.xlsx; the Plan sheet has the PD87 columns and one row per
// workflow (full, in rank order, then ranked); each full row carries an approval point; no money model anywhere.
const res=await exportResponse(pub,answers,'plan-tracker',{});
assert.equal(res.status,200);assert.match(res.headers.get('Content-Disposition'),/filename="SPRY-Plan-Tracker-Blueprint\.xlsx"/);assert.match(res.headers.get('Cache-Control'),/private, no-store/);
const x=text(await res.arrayBuffer());
assert.match(x['xl/workbook.xml'],/name="Plan"[\s\S]*name="Waiting on others"/);
const plan=cells(x['xl/worksheets/sheet1.xml']);
for(const h of ['Rank','Workflow','Hours back each week','Approval point','Owner role','Go-live date','Status','Dashboard metric','Source report','Refresh'])assert.ok(plan.includes(h),'column '+h);
const opp=doc.sections['Prioritized opportunities'];
const rows=trackerRows(data,answers).plan.slice(1);
assert.equal(rows.length,opp.length+(doc.sections['Workflows we ranked but did not plan in detail']||[]).length,'one row per workflow');
opp.forEach((r,i)=>{assert.ok(rows[i][1].startsWith(r.workflow_id+' '),'rank order: '+r.workflow_id);assert.ok(rows[i][3].length>10&&rows[i][3]!=='Set before go-live','approval point per card: '+r.workflow_id);});
assert.equal(rows[0][1].split(' ')[0],opp[0].workflow_id,'the tracker opens on the top workflow');
for(const [n,t] of Object.entries(x))assert.doesNotMatch(t,TRACKER_BANS,'money model word in '+n);
assert.doesNotMatch(Object.values(x).join(''),/<f>/,'no formula cells');
// Individuals read "check before it acts" and "who" (PD87).
{const r=trackerRows(data,{...answers,buyer_family:'individual'}).plan[0];assert.ok(r.includes('Check before it acts')&&r.includes('Who'));}

// T2 the slides: the PD87 sections, unique titles, from the plan; none for an individual (409). A section that does
// not fit one slide continues on the next rather than shrinking into a wall of text.
const sres=await exportResponse(pub,answers,'leadership-slides',{});
assert.equal(sres.status,200);assert.match(sres.headers.get('Content-Disposition'),/SPRY-Leadership-Slides-Blueprint\.pptx/);
const p=text(await sres.arrayBuffer()),slides=Object.keys(p).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n));
const sections=[...new Set(slideGroups(data,answers).map(g=>g.title.replace(/^First 30 days.*/,'First 30 days')))];
for(const want of ['Your plan on one page','Plan at a glance','Who says yes','First 30 days','Rather have it built with you?'])assert.ok(sections.includes(want),'section '+want+' in '+sections);
assert.ok(slides.length>=sections.length,'every section has a slide');
const titles=slides.map(n=>[...p[n].matchAll(/name="Title"[\s\S]*?<\/p:sp>/g)][0][0].match(/<a:t>([^<]*)<\/a:t>/g).join(' '));
assert.equal(new Set(titles).size,titles.length,'unique slide titles');
for(const n of slides)assert.doesNotMatch(p[n],TRACKER_BANS,'money model word on a slide');
const named=doc.sections['Workflow inventory'].find(r=>r.workflow_id===opp[0].workflow_id).name,words=slides.flatMap(n=>[...p[n].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m=>m[1])).join(' ');
assert.ok(words.includes(named.split(/[&<>"']/)[0]),'the slides carry the plan by its plain names');
assert.doesNotMatch(words,/(?<![\w-])W\d(?![\w-])/,'no workflow code on a slide');
// The cover: the name, the months, the date it was published and page one's first figure, on the dark ground.
{const first=p['ppt/slides/slide1.xml'];
 assert.match(first,/<p:bg><p:bgPr><a:solidFill><a:srgbClr val="18302F"\/>/);
 for(const part of ['name="Prepared for"','name="Title"','name="Period"','name="Date"',`1/${slides.length}`])assert.ok(first.includes(part),'cover '+part);
 assert.match(first,/AI plan: [A-Z][a-z]+ \d{4}/);assert.match(first,/Published [A-Z][a-z]+ \d{1,2}, \d{4}/);
 assert.match(first,/name="Figure"[\s\S]*?<a:t>[\d.]+ h a week back/);assert.ok(!first.includes("Hours back:"),"the cover line says back once");
 assert.equal(first.includes('Blueprint ID'),!!data.blueprint_id&&data.preview!==true,'no Blueprint ID line without one');}
await assert.rejects(exportResponse(pub,{...answers,buyer_family:'individual'},'leadership-slides',{}),e=>e.status===404,'an individual is never offered or served the slides');
// A sponsor edition leads the slides with the sponsor's metric.
{const g=slideGroups({...data,sections:{...data.sections,'Sponsor memo':[{memo:'Memo text for the sponsor.',metric_case:'Days to close the month drop from 9 to 5.'}]}},answers);assert.equal(g[0].title,'The metric this plan moves');}

// T3 combined buyers: plan-tracker-business.xlsx and the slides carry no personal-lane workflow; plan-tracker-personal.xlsx
// carries only it; a buyer who is not combined has no personal tracker.
{const cA={...answers,buyer_family:'combined'};
 // The top-ranked workflow is the personal one, so it would lead every slide list if the lane split failed.
 const c=await fixturePublication({answers:cA,mutate:d=>{d.sections['Prioritized opportunities'][0].hours_week='2 personal';return d;}});
 const pid=c.doc.sections['Prioritized opportunities'][0].workflow_id,ctx={data:{sections:c.doc.sections},answers:cA};
 const b=await exportResponse(c.pub,cA,'plan-tracker',{});assert.match(b.headers.get('Content-Disposition'),/SPRY-Plan-Tracker-Business-Blueprint\.xlsx/);
 assert.deepEqual(businessLeaks(text(await b.arrayBuffer()),ctx),[],'business tracker clean');
 assert.deepEqual(businessLeaks(text(await (await exportResponse(c.pub,cA,'leadership-slides',{})).arrayBuffer()),ctx),[],'slides clean');
 const pr=await exportResponse(c.pub,cA,'plan-tracker-personal',{});assert.match(pr.headers.get('Content-Disposition'),/SPRY-Plan-Tracker-Personal-Blueprint\.xlsx/);
 const pc=cells(text(await pr.arrayBuffer())['xl/worksheets/sheet1.xml']).filter(v=>/^W\d+ — /.test(v));
 assert.deepEqual(pc.map(v=>v.split(' ')[0]),[pid],'personal tracker holds only the personal workflow');
 assert.ok(cells(text(await (await exportResponse(c.pub,cA,'plan-tracker-personal',{})).arrayBuffer())['xl/worksheets/sheet1.xml']).includes('Check before it acts'),'personal tracker speaks to a household');
 await assert.rejects(exportResponse(pub,answers,'plan-tracker-personal',{}),e=>e.status===404,'a business-only buyer gets no personal tracker');}
// Day 60 and day 90 held on one date are one slide with one column of what must be true, never two dated columns.
{const one=`${TOGETHER}Monday 19 April 2027, after tax season.`,d=structuredClone(data);
 for(const r of d.sections['30/60/90 roadmap'])if(String(r.window)!=='30')r.exit_gate=`${one} The day ${r.window} count holds.`;
 const g=slideGroups(d,answers).find(x=>x.title==='Done by day 60 and day 90'),all=JSON.stringify(g);
 assert.deepEqual(g.blocks.find(b=>b.table).table.head,['Workflow','What must be true'],all);
 assert.equal(g.blocks[0].callout.label,'When this is checked',all);
 assert.equal(all.split('Monday 19 April 2027').length-1,1,'the date prints once: '+all);
 assert.match(all,/The day 60 count holds\. The day 90 count holds\./,all);}
// Gate notation reads as a sentence; a workflow never waits on its own check; no waits says so.
assert.equal(plainGates('W1 window 30 gate passed'),'The Day 30 check for W1 has passed');
assert.equal(plainGates('Start once W2 window 60 exit gate is met'),'Start once the Day 60 check for W2 has passed');
{const d=structuredClone(data);
 for(const r of d.sections['Prioritized opportunities'])r.dependency='';
 for(const r of d.sections['Workflows we ranked but did not plan in detail']||[])r.dependency='';
 for(const r of d.sections['30/60/90 roadmap'])r.dependency=`${r.workflow_id} window 30 gate passed`;
 const none=trackerRows(d,answers).waiting;
 assert.deepEqual(none.slice(1).map(r=>r[0]),['Nothing: your plan lists no wait for any workflow.'],'a workflow\'s own check is not a wait: '+JSON.stringify(none));
 d.sections['30/60/90 roadmap'][0].dependency='W9 window 30 gate met';
 const other=JSON.stringify(trackerRows(d,answers).waiting);
 assert.match(other,/The Day 30 check for W9 has passed/,other);assert.doesNotMatch(other,/Nothing: your plan|window 30/,other);}
// The export route prints the same plain words in the files; the JSON record keeps what was saved.
{const g=await fixturePublication({mutate:d=>{for(const r of d.sections['30/60/90 roadmap'])r.exit_gate='W9 window 30 gate met';return d;}});
 const slidesText=Object.values(text(await (await exportResponse(g.pub,g.answers,'leadership-slides',{})).arrayBuffer())).join('');
 assert.match(slidesText,/The Day 30 check for W9 has passed/);assert.doesNotMatch(slidesText,/window 30 gate/);
 assert.match(await (await exportResponse(g.pub,g.answers,'json',{})).text(),/W9 window 30 gate met/);}
console.log('plan-tracker-test: ok');
