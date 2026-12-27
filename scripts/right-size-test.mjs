// Every file a buyer opens fits the size of their business: a business of one is never briefed as a team, a larger
// buyer keeps what fits them, and no file prints machine text. Through the real publication export on the recorded
// intakes; no model.
import assert from 'node:assert/strict';
import {structureFixtureV3} from './assessment-structure-fixture.mjs';
import {intakeAnswers} from './free-run-v7.mjs';
import {attachFinancialModel,financialInputSnapshot,withPlanFromSections} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {renderStructure} from '../server/assessment-structure.mjs';
import {publicationExport,exportResponse,deliveryFiles} from '../server/assessment-exports.mjs';
import {readFileSync} from 'node:fs';
import {hash} from '../server/commercial.mjs';
import {soloBuyer} from '../server/buyer-voice.mjs';
import {personalIds} from '../server/blueprint-lanes.mjs';
import {trackerRows,planTracker,slideGroups,leadershipSlidesFile} from '../server/plan-tracker.mjs';
import {leadershipSlides,leadershipDeck} from '../server/assessment-leadership-deck.mjs';
import {storedZip} from '../server/assessment-exports.mjs';
import {readStoredZip} from './activation/p1-decision-artifacts.mjs';

async function publication(buyer,{change=d=>d,amend=a=>a}={}){
 const answers=amend(intakeAnswers(buyer)),doc=change(structureFixtureV3(answers,{n:4}));
 const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}),sha=await hash(report),money=withPlanFromSections(answers,doc.sections);
 const pub={report,report_sha256:sha,published_at:'2026-12-12T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:sha,sections:doc.sections,financial_model:calculateFinancialModel(money),financial_inputs:financialInputSnapshot(money),evidence:[]}};
 return {pub,answers,data:await publicationExport(pub,answers),sha};
}
const unzip=b=>Object.fromEntries([...readStoredZip(new Uint8Array(b))].map(([n,v])=>[n,Buffer.from(v).toString('utf8')]));
const slideTexts=files=>Object.keys(files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).map(n=>[...files[n].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m=>m[1]).join(' '));
const blockOf=(groups,title,kind)=>groups.find(g=>g.title===title)?.blocks.find(b=>b[kind])?.[kind];
const said=g=>JSON.stringify(g.blocks);
const owners=(who,list)=>d=>{d.sections['Prioritized opportunities'].forEach((r,i)=>{r.owner=list[i]||who;});return d;};

// 1. A business of one: no owner column, no owner on a slide, no leadership briefing, and its own words for the yes.
{const p=await publication('buyer-solo',{change:owners('You',[])});
 assert.equal(soloBuyer(p.answers),true);
 const t=trackerRows(p.data,p.answers);
 assert.ok(!t.plan[0].includes('Owner role'),'solo tracker has no owner column');
 assert.ok(t.plan[0].includes('Check before it goes out'),'solo tracker head');
 assert.ok(!t.waiting[0].includes('Who switches it on'),'solo waiting sheet has no who column');
 const files=unzip(await planTracker(p.data,p.answers)),book=files['xl/workbook.xml'];
 assert.match(book,/name="What it waits on"/);assert.doesNotMatch(book,/Waiting on others/);
 const widths=[...files['xl/worksheets/sheet1.xml'].matchAll(/<col [^>]*width="(\d+)"/g)].map(m=>Number(m[1]));
 assert.ok(widths[t.plan[0].indexOf('Refresh')]>=widths[t.plan[0].indexOf('Workflow')],'the refresh column is wide enough to read');
 // A real weekly rhythm runs to a few hundred characters: its row is still a few lines tall (points, at 16 a line).
 const long=structuredClone(p.data);long.sections['Workflow card'].forEach(c=>{c.rhythm='Each working day you file receipts and send replies. '.repeat(6).trim();});
 const sheet=unzip(await planTracker(long,p.answers))['xl/worksheets/sheet1.xml'];
 const heights=[...sheet.matchAll(/<row r="(\d+)" ht="(\d+)"/g)].filter(m=>m[1]!=='1').map(m=>Number(m[2]));
 assert.ok(heights.length&&Math.max(...heights)<=140,`a tracker row is a few lines tall: ${Math.max(...heights)} points`);
 const deck=slideTexts(unzip(leadershipSlidesFile(p.data,p.answers)));
 assert.ok(deck.length>3,'slides rendered');
 for(const s of deck){assert.doesNotMatch(s,/PRIVATE DECISION BRIEF|owner: |Who says yes/);assert.ok(!s.includes(p.sha.slice(0,16)),'no source code on a slide');}
 assert.ok(deck.some(s=>s.includes('YOUR PLAN')&&s.includes('Your yes comes first')));
 assert.ok(!blockOf(slideGroups(p.data,p.answers),'Plan at a glance','table').head.includes('Owner'),'a business of one has no owner column on a slide');}

// 2. A sole owner whose plan names a second person (an outside accountant) keeps the column: nothing true is cut.
{const p=await publication('buyer-solo',{change:owners('You',['Your accountant'])});
 assert.ok(trackerRows(p.data,p.answers).plan[0].includes('Owner role'));
 const glance=blockOf(slideGroups(p.data,p.answers),'Plan at a glance','table');
 assert.equal(glance.rows[0][glance.head.indexOf('Owner')],'Your accountant');}

// 3. A firm keeps its owners and its private decision brief, and so does a firm of two.
for(const [buyer,amend] of [['buyer-owner',a=>a],['buyer-solo',a=>({...a,buyer_family:'owner',automation_scope:'business',team:'me and one assistant'})]]){
 const p=await publication(buyer,{amend,change:owners('Office manager',[])});
 assert.equal(soloBuyer(p.answers),false,buyer);
 assert.ok(trackerRows(p.data,p.answers).plan[0].includes('Owner role'),buyer);
 const deck=slideTexts(unzip(leadershipSlidesFile(p.data,p.answers)));
 assert.ok(deck.some(s=>s.includes('PRIVATE DECISION BRIEF')&&s.includes('Owner')&&s.includes('Office manager')),buyer);
 assert.ok(deck.some(s=>s.includes('Who says yes')),buyer);}

// 4. The go-live date is the plan's own, and a wait is never said twice.
{const p=await publication('buyer-solo',{change:d=>{d.sections['Prioritized opportunities'][0].effort='About 4 hours of setup, live in week of Mon 4 Jan 2027 (week 3).';return d;}});
 const id=p.data.sections['Prioritized opportunities'][0].workflow_id;p.pub.export_json.decisions={workflows:[{workflow_id:id,go_live_week:3}]};
 const file=unzip(await (await exportResponse(p.pub,p.answers,'plan-tracker',{})).arrayBuffer());
 assert.ok(file['xl/worksheets/sheet1.xml'].includes('Week of Mon 4 Jan 2027 (week 3)'),'the downloaded tracker carries the go-live date');}
{const p=await publication('buyer-solo');
 const [first]=p.data.sections['Prioritized opportunities'],id=first.workflow_id;
 first.effort='About 4 hours of setup, live in week of Mon 4 Jan 2027 (week 3).';first.dependency='Access to the shared inbox.';
 p.data.decisions={...p.data.decisions,workflows:[{workflow_id:id,go_live_week:3}]};
 p.data.sections['30/60/90 roadmap']=[{workflow_id:id,window:'30',dependency:'Access to the shared inbox'},{workflow_id:id,window:'31-60',dependency:'none'},{workflow_id:id,window:'61-90',dependency:'A month of sent invoices.'}];
 const t=trackerRows(p.data,p.answers);
 assert.equal(t.plan[1][t.plan[0].indexOf('Go-live date')],'Week of Mon 4 Jan 2027 (week 3)');
 const rows=t.waiting.filter(r=>r[0].startsWith(id+' '));
 assert.equal(rows.length,1,'one waiting row per workflow');
 assert.deepEqual(rows[0].slice(1,4),['Access to the shared inbox.','','A month of sent invoices.']);}

// 5. A slide never opens or closes in the middle of a sentence, nothing is cut, and a shared roadmap sentence prints once.
{const lines=Array.from({length:40},(_,i)=>`Sentence number ${i+1} fits one line of the slide.`);
 const pages=leadershipSlides({slides:[{title:'Long',blocks:[{bullets:lines}]}]}),held=pages.map(p=>p.items.map(i=>i.lines.join(' ')));
 assert.ok(pages.length>1);assert.deepEqual(held.flat(),lines,'every bullet is on a slide, whole and in order');
 const sizes=held.map(h=>h.length);assert.ok(Math.max(...sizes)-Math.min(...sizes)<=1,`no slide holds a stray remainder: ${sizes}`);
 // The type takes the largest size that costs no extra slide, and never goes under 18 pt.
 const deck=bullets=>leadershipSlides({slides:[{title:'Sizes',blocks:[{bullets}]}]});
 const long=n=>Array.from({length:n},(_,i)=>`Sentence number ${i+1} runs on past the end of the first line of the slide, so that it takes a second line, as most real points do.`);
 assert.deepEqual(deck(lines.slice(0,3)).map(s=>s.items[0].size),[24],'three short points print large');
 assert.deepEqual(deck(long(6)).map(s=>s.items[0].size),[20],'the size steps back down only when the slide needs it');
 assert.ok(deck(long(12)).every(s=>s.items.every(i=>i.size>=18)),'never under 18 pt');
 // Eleven short points that fit at 18 pt stay on one slide; thirteen read as a wall of text: two slides, shared evenly.
 assert.equal(deck(lines.slice(0,11)).length,1);
 assert.deepEqual(deck(lines.slice(0,13)).map(s=>s.items.length),[7,6]);
 assert.equal(leadershipSlides({slides:[{title:'Seven points',blocks:[{bullets:lines.slice(0,7)}]}]}).length,1);
 // A title too long for one line prints smaller, clear of the body under it.
 const heading=title=>unzip(leadershipDeck({header:'SPRY',slides:[{title,blocks:[{bullets:lines.slice(0,3)}]}]},storedZip))['ppt/slides/slide1.xml'].split('name="Title"')[1].split('</p:sp>')[0].match(/sz="(\d+)"/)[1];
 assert.equal(heading('Plan at a glance'),'2600');
 assert.equal(heading('First 30 days: W1 — Weekly KPI and variance pack for the COO and board'),'2200');
 const p=await publication('buyer-owner');
 p.data.sections['30/60/90 roadmap']=p.data.sections['Prioritized opportunities'].map((r,i)=>({workflow_id:r.workflow_id,window:'30',action:`Step ${i+1} is set up. Then it is tried once.`,exit_gate:`Result ${i+1} is checked. The owner records it every Friday.`}));
 const month=slideGroups(p.data,p.answers).filter(g=>g.title.startsWith('First 30 days')),text=month.map(said).join('\n');
 assert.equal(text.split('The owner records it every Friday.').length-1,1,'shared sentence printed once');
 for(let i=1;i<=4;i++){assert.ok(text.includes(`Step ${i} is set up.`),'the first 30 days lists what to do');assert.ok(text.includes(`Result ${i} is checked.`),'every row keeps its own check');}
 p.data.sections['30/60/90 roadmap'].push({workflow_id:p.data.sections['Prioritized opportunities'][0].workflow_id,window:'90',action:'Do the next step.',exit_gate:'Checked on Saturday 27 March 2027. The next step is checked.'});
 const titles=slideGroups(p.data,p.answers).map(g=>g.title);
 assert.ok(titles.includes('Done by day 60 and day 90'));
 assert.ok(blockOf(slideGroups(p.data,p.answers),'Done by day 60 and day 90','table').head[2].includes('27 March 2027'),'a plain check date heads its column');
 // A date that also says why it moved is said above the table, never as a paragraph in a column heading.
 p.data.sections['30/60/90 roadmap'].at(-1).exit_gate='Checked on Monday 19 April 2027, moved from Saturday 27 March 2027 because the busy season runs through it. The next step is checked.';
 const moved=slideGroups(p.data,p.answers);
 assert.equal(blockOf(moved,'Done by day 60 and day 90','table').head[2],'By day 90');
 assert.match(blockOf(moved,'Done by day 60 and day 90','callout').text.join(' '),/Day 90: checked Monday 19 April 2027, moved from/);}

// 5b. Every buyer is offered the $10,000 build, on the plan page and on a closing slide of its own.
for(const buyer of ['buyer-solo','buyer-owner','buyer-pe']){
 const p=await publication(buyer),groups=slideGroups(p.data,p.answers),close=groups.at(-1);
 assert.equal(close.title,'Rather have it built with you?',buyer);
 assert.match(said(close),/\$10,000/,buyer);assert.match(said(close),/hello@wekeepyouspry\.com/,buyer);
 assert.match(groups.find(g=>g.title==='Your plan on one page').foot,/\$10,000/,buyer);}

// 5c. A long hyphenated word on a card breaks at its hyphen, and no paragraph mark is printed.
{const card={big:'2',small:'hours back a week · live in week 2',text:'W2 — Month-end uncategorised-transaction requests'};
 const xml=unzip(leadershipDeck({header:'SPRY',slides:[{title:'Cards',blocks:[{cards:[card,card,card,card]}]}]},storedZip))['ppt/slides/slide1.xml'];
 assert.match(xml,/<a:t>uncategorised-<\/a:t>/);
 const p=await publication('buyer-owner');
 p.data.sections['Sponsor memo']=[{memo:'Pilot one workflow.¶No new tool.',metric_case:'Days to close drop from 9 to 5.¶Read it monthly.'}];
 const memo=slideGroups(p.data,p.answers).slice(0,2);
 assert.doesNotMatch(memo.map(said).join(' '),/[¶¦]/);assert.deepEqual(memo[1].blocks[0].bullets,['Pilot one workflow.','No new tool.']);}

// 6. The kit and the download list are sized too: no team sign-off, team deck or multi-team price for one person.
for(const [buyer,one] of [['buyer-solo',true],['buyer-owner',false]]){
 const p=await publication(buyer);
 const get=async f=>exportResponse(p.pub,p.answers,f,{});
 const kit=Object.fromEntries([...readStoredZip(new Uint8Array(await (await get('handoff-zip')).arrayBuffer()))].map(([n,v])=>[n,Buffer.from(v).toString('utf8')]));
 const setup=kit['YOUR-SETUP.md'],all=Object.values(kit).join('\n'),single=await (await get('llm-handoff')).text();
 assert.ok(setup.includes('Our 30-day plan is $10,000'),buyer);assert.equal(setup.includes('$25,000'),!one,buyer+' multi-team price');
 assert.equal(single.includes('The owner signs off every workflow.'),one,buyer);assert.equal(single.includes('Who signs off: W1'),!one,buyer);
 assert.equal(/its (own )?owner signs/.test(single),!one,buyer+' a sole owner is not a second person');
 assert.equal(/(its (own )?|, )owner signs/.test(all),!one,buyer+' the start prompts too');assert.equal(all.includes('I sign it off'),one&&p.data.sections['Workflow inventory'].length>1,buyer);
 assert.ok(all.includes('until you, or whoever is named for that workflow, says yes'),buyer);
 const slides=await get('leadership-slides'),label=deliveryFiles(p.answers).find(x=>x.format==='leadership-slides').label;
 assert.equal(label,one?'Plan slides (.pptx)':'Leadership slides (.pptx)');
 assert.ok(slides.headers.get('Content-Disposition').includes(one?'SPRY-Plan-Slides-':'SPRY-Leadership-Slides-'),buyer);}
assert.match(readFileSync(new URL('../assets/funnel-client.js',import.meta.url),'utf8'),/deck\.label\.replace/,'the portal note names the file as the list does');

// 7. A tested spreadsheet design ships as a real file in the kit, named as the plan names it, and the workflow says to open
// it. A sheet with no design ships no file and holds nothing.
{const p=await publication('buyer-owner');
 const [w1,w2]=p.data.sections['Workflow inventory'].map(r=>r.workflow_id);
 const sheet={file:'Claims log',design:{use:'clock-log',item:'Claim',day_start:'09:00',day_end:'17:00',holidays:['2027-01-01'],target_hours:8,stops_at:'drafted'}};
 p.pub.export_json.decisions={workflows:[{workflow_id:w1,sheet},{workflow_id:w2,sheet:{file:'Own sheet'}},{workflow_id:'W99',sheet:{...sheet,file:'Not in this kit'}}]};
 const kit=await readStoredZip(new Uint8Array(await (await exportResponse(p.pub,p.answers,'handoff-zip',{})).arrayBuffer()));
 assert.deepEqual([...kit.keys()].filter(n=>n.endsWith('.xlsx')),['workflows/Claims log.xlsx']);
 assert.equal(Buffer.from(kit.get('workflows/Claims log.xlsx')).subarray(0,2).toString(),'PK');
 const doc=[...kit.keys()].find(n=>n.startsWith(`workflows/${w1}-`));
 assert.ok(Buffer.from(kit.get(doc)).toString('utf8').includes('Open Claims log.xlsx, already built'),'the workflow says to open it');
 const other=[...kit.keys()].find(n=>n.startsWith(`workflows/${w2}-`));
 assert.ok(!Buffer.from(kit.get(other)).toString('utf8').includes('already built'));
 const {designFor}=await import('../server/sheet-designs.mjs');
 assert.ok(designFor(sheet).text.startsWith('Open Claims log.xlsx, already built, in the workflows folder of your setup kit. Open it in the spreadsheet app'),'the plan step says open it first');
 // The file ships built, so the plan prints no second build to type in: two builds of one sheet disagreed.
 assert.doesNotMatch(designFor(sheet).text,/build it by hand|Build Claims log with|(^|¶ )=[A-Z]+\(/,'no typed build beside the ready-made file');}
// 7b. Two workflows with one sheet name: two files, and the plan, the workflow file and the kit name the same one.
{const p=await publication('buyer-owner');
 const [w1,w2]=p.data.sections['Workflow inventory'].map(r=>r.workflow_id);
 const sheet={file:'Claims log',design:{use:'clock-log',item:'Claim',day_start:'09:00',day_end:'17:00',holidays:['2027-01-01'],target_hours:8,stops_at:'drafted'}};
 const row=workflow_id=>({workflow_id,sheet,owner:'Owner',setup_hours:1,go_live_week:2,hours_now:3,hours_freed:2,client_text_tool:'the plan tool'});
 const decisions={workflows:[row(w1),row(w2)]};
 p.pub.export_json.decisions=decisions;
 const kit=await readStoredZip(new Uint8Array(await (await exportResponse(p.pub,p.answers,'handoff-zip',{})).arrayBuffer()));
 const second=`Claims log (${w2}).xlsx`;
 assert.deepEqual([...kit.keys()].filter(n=>n.endsWith('.xlsx')),['workflows/Claims log.xlsx',`workflows/${second}`]);
 const {applyFills}=await import('../server/decided-fills.mjs');
 const outcome=applyFills({'Executive summary':[{outcome:''}]},{decisions,planned:[],today:'2026-12-14',data:null})['Executive summary'][0].outcome;
 assert.ok(outcome.endsWith('Each workflow is measured against its own starting count.'),outcome);
 assert.doesNotMatch(outcome,/Prioritized opportunities/,'no section a slide reader cannot see');
 const steps=applyFills({'Build specifications':[{workflow_id:w1,steps:''},{workflow_id:w2,steps:''}]},{decisions,planned:[],today:'2026-12-14',data:null})['Build specifications'].map(r=>r.steps);
 for(const [i,id,name] of [[0,w1,'Claims log.xlsx'],[1,w2,second]]){
  assert.ok(steps[i].includes(`Open ${name}, already built`),`the plan names ${name}`);
  const doc=Buffer.from(kit.get([...kit.keys()].find(n=>n.startsWith(`workflows/${id}-`)))).toString('utf8');
  assert.deepEqual([...doc.matchAll(/Open (Claims log[^,]*\.xlsx), already built/g)].map(m=>m[1]).filter(n=>n!==name),[],`${id}'s file names only its own sheet`);
  assert.ok(doc.includes(`Open ${name}, already built`),`${id}'s file names ${name}`);
 }}
// A cell address in a spreadsheet is not a mention of a personal workflow with the same letters.
{const {businessLeaks}=await import('../server/blueprint-lanes.mjs');
 const ctx={data:{sections:{'Prioritized opportunities':[{workflow_id:'W2',hours_week:'3 personal'}]}}};
 const book=body=>({'workflows/Claims log.xlsx':new TextEncoder().encode(body)});
 assert.equal(personalIds(ctx.data.sections).has('W2'),true,'the fixture has a personal workflow');
 assert.deepEqual(businessLeaks(book('<c r="W2" s="0"><f>W2+1</f></c>'),ctx),[]);
 assert.equal(businessLeaks(book('<c r="A1" t="inlineStr"><is><t xml:space="preserve">see W2</t></is></c>'),ctx).length,1);}

// The first column of a table is drawn bold, so it breaks where the bold header over it would break.
{const words='Month-end close checklist and missing items request for each client in both books'.split(' ');
 for(let n=2;n<=words.length;n++)for(const width of [1.6,2,2.4,2.8,3.2]){const t=words.slice(0,n).join(' ');
  const row=leadershipSlides({slides:[{title:'T',blocks:[{table:{head:[t,'What'],widths:[width,8],rows:[[t,'x']]}}]}]})[0].items.find(i=>i.kind==='row');
  assert.deepEqual(row.row.cells[0],row.head.cells[0],`column one is measured bold: ${t} at ${width}`);}}
// No column is narrower than its longest word, so no word breaks mid-way; the room comes from the other columns.
{const head=['Workflow','Owner','Hours a week','Goes live','Number to watch'],widths=[3.0,1.7,0.9,2.4,4.0];
 const [slide]=leadershipSlides({slides:[{title:'Plan at a glance',blocks:[{table:{head,widths,rows:[['Month-end close','Bookkeeper','8','Week 3','Share ready by Monday']]}}]}]});
 const [first]=slide.items;
 assert.deepEqual(first.head.cells.map(l=>l.join(' ')),head,'every header prints its words whole');
 assert.ok(first.head.cells[2].length<=2,'the hours column is wide enough for its longest word');
 assert.ok(Math.abs(first.widths.reduce((a,w)=>a+w,0)-12)<1e-9,'the table keeps its width');}
// A word that fills its line exactly stays on it, and the next line starts with no space.
{const head=['Workflow','approx Hours','a week Hours'];
 const [slide]=leadershipSlides({slides:[{title:'Exact',blocks:[{table:{head,widths:[10,1,1],rows:[['Close','8','8']]}}]}]});
 assert.deepEqual(slide.items[0].head.cells,[['Workflow'],['approx','Hours'],['a week','Hours']]);}
console.log('RIGHT_SIZE_TEST_PASS');
