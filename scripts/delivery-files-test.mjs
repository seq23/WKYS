import assert from 'node:assert/strict';
// P6 (design v7 PD87, PD66; Codex P1 on #150): one list per buyer type says which files they get. The portal and the
// founder cockpit draw their buttons from it, and the download route refuses any format not on it, so no button can ask
// for a file the buyer does not get (the retired formats answered 410 from buttons still on the page).
import {readFileSync} from 'node:fs';
import {deliveryFiles,exportResponse,EXPORT_MIME,RETIRED_FORMATS} from '../server/assessment-exports.mjs';
import {fixturePublication,fixtureAnswers} from './render-fixture-data.mjs';
import {captureRender} from './volume-text.mjs';
import {coverName} from '../server/assessment-financial.mjs';

const formats=a=>deliveryFiles(a).map(f=>f.format);
const BUYERS={solo:{...fixtureAnswers,buyer_family:'owner',team_size:'1'},owner:fixtureAnswers,multi_venture:{...fixtureAnswers,buyer_family:'multi_venture'},
 functional:{...fixtureAnswers,buyer_family:'functional'},division:{...fixtureAnswers,buyer_family:'division'},ai_leader:{...fixtureAnswers,buyer_family:'ai_leader'},
 technology:{...fixtureAnswers,buyer_family:'technology'},pe:{...fixtureAnswers,buyer_family:'pe'},champion:{...fixtureAnswers,buyer_family:'champion'},
 combined:{...fixtureAnswers,buyer_family:'combined'},individual:{...fixtureAnswers,automation_scope:'personal',buyer_family:'individual'}};

// Every list holds known, current formats only, each once, with a label a person reads.
for(const [who,a] of Object.entries(BUYERS)){const l=deliveryFiles(a);
 assert.equal(new Set(formats(a)).size,l.length,who+': each file once');
 for(const f of l){assert.ok(Object.hasOwn(EXPORT_MIME,f.format),who+': known format '+f.format);assert.ok(!RETIRED_FORMATS.includes(f.format),who+': no retired format');assert.ok(f.label&&f.label.length>3,who+': labelled');}
 for(const must of ['blueprint-pdf','workbook-pdf','handoff-zip','plan-tracker'])assert.ok(formats(a).includes(must),who+' gets '+must);}
// PD87: every business buyer gets the slides; individuals never.
for(const [who,a] of Object.entries(BUYERS))assert.equal(formats(a).includes('leadership-slides'),who!=='individual',who+': slides for every business buyer, never an individual');
// Combined buyers: each lane's own Workbook, kit and tracker; nobody else gets a personal-lane file.
for(const [who,a] of Object.entries(BUYERS))for(const p of ['personal-workbook-pdf','kit-personal','plan-tracker-personal'])assert.equal(formats(a).includes(p),who==='combined',who+': '+p);

// The route serves every file on the buyer's list and refuses every current format that is not on it.
for(const who of ['owner','individual','combined']){const a=BUYERS[who];const {pub}=await fixturePublication({answers:a,mutate:d=>{const o=d.sections['Prioritized opportunities'];(who==='individual'?o:who==='combined'?o.slice(-1):[]).forEach(r=>{r.hours_week='2 personal';});return d;}});const mine=formats(a);
 for(const format of Object.keys(EXPORT_MIME)){
  if(mine.includes(format)){const r=await exportResponse(pub,a,format,{render:captureRender()});assert.equal(r.status,200,`${who} ${format} is served`);}
  else await assert.rejects(exportResponse(pub,a,format,{render:captureRender()}),e=>e.status===404,`${who} ${format} is refused (not on the list)`);}}

// The portal and the cockpit draw their buttons from delivery_files and name no export format themselves.
for(const file of ['assets/funnel-client.js','assets/blueprint-founder.js']){const src=readFileSync(new URL('../'+file,import.meta.url),'utf8');
 assert.match(src,/delivery_files/,file+' reads delivery_files');
 for(const f of RETIRED_FORMATS)assert.ok(!new RegExp(`(?:format[:=]\\s*|\\?)['"]?${f}['"&]|\\[['"]${f}['"],`).test(src),`${file} asks for no retired format: ${f}`);
 assert.ok(!/makeExportBtn\(['"]|\[\[['"](?:pdf|xlsx|json|handoff-zip)['"],/.test(src),file+': no download button with a format of its own');}

// GET assessment hands the portal the published buyer's list (none once the files are deleted, tested beside the route
// in assessment-export-test), and the founder detail the candidate's.
{const route=readFileSync(new URL('../functions/api/funnel/[[path]].js',import.meta.url),'utf8');assert.match(route,/delivery_files:[^,]*deliveryFiles\(a\.answers\)/,'GET assessment returns delivery_files');
 const founder=readFileSync(new URL('../server/blueprint-founder.mjs',import.meta.url),'utf8');assert.match(founder,/delivery_files:deliveryFiles\(d\.intake/,'founder detail returns delivery_files');}
// Item 41 (founder walk): the tracker and slides are named for the buyer's company like the setup kit, not generic.
{const cd=async(format,a,preparedFor)=>{const {pub}=await fixturePublication({answers:a});return (await exportResponse(pub,a,format,{preparedFor})).headers.get('Content-Disposition');};
 assert.equal(await cd('plan-tracker',BUYERS.owner,'Cypress Air Comfort'),'attachment; filename="SPRY-Plan-Tracker-Cypress-Air-Comfort.xlsx"');
 assert.equal(await cd('leadership-slides',BUYERS.owner,'Cypress Air Comfort'),'attachment; filename="SPRY-Leadership-Slides-Cypress-Air-Comfort.pptx"');
 assert.equal(await cd('plan-tracker',BUYERS.combined,'Cypress Air Comfort'),'attachment; filename="SPRY-Plan-Tracker-Business-Cypress-Air-Comfort.xlsx"');
 assert.equal(await cd('plan-tracker-personal',BUYERS.combined,'Cypress Air Comfort'),'attachment; filename="SPRY-Plan-Tracker-Personal-Cypress-Air-Comfort.xlsx"');
 assert.equal(await cd('plan-tracker',BUYERS.owner,''),'attachment; filename="SPRY-Plan-Tracker-Blueprint.xlsx"','no company: still a SPRY name');
 assert.equal(await cd('leadership-slides',BUYERS.owner,'../"evil\r\nX: y"'),'attachment; filename="SPRY-Leadership-Slides-evil-X-y.pptx"','a hostile company name cannot break the header');}
// Item 40: the cover name is the intake's business name, then the company typed at checkout ("TEST" never beats it); '' when neither.
{assert.equal(coverName({business_name:' Cypress Air Comfort '},'TEST'),'Cypress Air Comfort');assert.equal(coverName({},'Acme LLC'),'Acme LLC');
 assert.equal(coverName({business_scope:'Brightline Studio: a design studio'},''),'','a name guessed out of free text is never put on a cover');assert.equal(coverName(null,''),'');assert.equal(coverName(undefined,undefined),'');
 const route=readFileSync(new URL('../functions/api/funnel/[[path]].js',import.meta.url),'utf8');assert.match(route,/const preparedFor=enteredName\(a\.answers\)\|\|storedName\(pub\?\.export_json\)\|\|coverName\(a\.answers,contact\?\.company\)/,'the export route uses the cover-name order (typed name, then the name stored at publication, then the company)');
 for(const f of ['plan-tracker','plan-tracker-personal','leadership-slides'])assert.ok(route.includes("'"+f+"'"),'the route reads the company for '+f);}
console.log('DELIVERY_FILES_TEST_PASS: one list per buyer type (slides for every business buyer, none for individuals; personal-lane files only for combined); the route serves exactly the list; the portal and cockpit draw from it');
// A combined buyer's single setup file is one per side (paid run 11: one file mixed studio and home work, and the
// buyer loads it into a shared project). Each names itself for its side and carries none of the other side's workflows.
{const a=BUYERS.combined;const {pub}=await fixturePublication({answers:a,mutate:d=>{d.sections['Prioritized opportunities'].slice(-1).forEach(r=>{r.hours_week='2 personal';});return d;}});
 const rows=pub.export_json.sections['Prioritized opportunities'],own=rows.slice(-1)[0].workflow_id,studio=rows.slice(0,-1).map(r=>r.workflow_id);
 const get=async f=>{const r=await exportResponse(pub,a,f,{render:captureRender()});return {name:r.headers.get('Content-Disposition'),text:await r.text()};};
 const b=await get('llm-handoff'),p=await get('llm-handoff-personal'),said=(t,id)=>new RegExp(`(^|[^A-Za-z0-9])${id}([^A-Za-z0-9]|$)`).test(t);
 assert.equal(b.name,'attachment; filename="SPRY-LLM-implementation-handoff-business.txt"');assert.equal(p.name,'attachment; filename="SPRY-LLM-implementation-handoff-personal.txt"');
 assert.ok(!said(b.text,own),'the business setup file carries no personal workflow');assert.ok(said(p.text,own),'the personal setup file carries the personal workflow');
 for(const id of studio){assert.ok(said(b.text,id),'the business setup file carries '+id);assert.ok(!said(p.text,id),'the personal setup file carries no business workflow '+id);}
 for(const x of [b,p])assert.ok(!x.text.includes('SPRY-LLM-implementation-handoff.txt'),'neither file calls itself the old one-file name');
 assert.equal(deliveryFiles(BUYERS.owner).find(f=>f.format==='llm-handoff').label,'Single setup file (.txt)');
 const route=readFileSync(new URL('../functions/api/funnel/[[path]].js',import.meta.url),'utf8');assert.ok(route.includes("'llm-handoff-personal'"),'the route reads the company for the personal setup file');}
