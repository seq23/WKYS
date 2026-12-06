import assert from 'node:assert/strict';
// The Blueprint PDF a $1,500 buyer opens (redesign 5 Dec 2026): a cover, a contents page whose numbers are right, a
// one-page executive summary with estimate-labelled figures, a first-step page from Three quick wins, no raw field
// labels, every customer line still present, and the real customer route naming the buyer's company on the cover.
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure,schema} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {researchAppendix} from '../server/assessment-research.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {pdfExport,exportResponse} from '../server/assessment-exports.mjs';
import {hash} from '../server/commercial.mjs';

import {pdfPages,actualText as actual} from './pdf-read.mjs';

// ---- A complete canonical Blueprint built by the same server renderers that write published text ----
const ready={...answersFixture,automation_scope:'department',finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'2000',finance_setup_usd:'10000',finance_recurring_usd:'500'};
const doc=structureFixture(ready);
for(const r of doc.sections['Implementation options'])r.approach='BUY: No product evaluated; CONFIGURE: Filter view in existing Sheets; BUILD: A scheduled script; HYBRID: Configure now, script after the 90-day gate. RECOMMENDED: CONFIGURE';
const evidence=[{id:'E1',product:'Example Sheets add-on',source_url:'https://example.com/pricing',checked_at:'2026-12-01T00:00:00Z',evidence_hash:'a'.repeat(64),price_lines:['$12 per user per month'],capability_lines:['Creates Gmail drafts']}];
const report=attachFinancialModel(renderStructure(doc),ready,{draft:true})+researchAppendix(evidence);
const sha=await hash(report),model=calculateFinancialModel(ready);
const data={report,report_sha256:sha,published_at:'2026-12-06T02:30:00Z',proposal:'',financial_model:model};
const bytes=pdfExport(data,{preparedFor:'Fixture Holdings LLC'}),pages=pdfPages(bytes),all=pages.map(p=>p.join('\n'));

// Cover: title, who it is for, the date in words (published 02:30 UTC on the 6th is still 5 December in Central time).
assert.ok(pages.length>=10,'a full Blueprint runs to many pages');
assert.ok(all[0].includes('SPRY AI Blueprint')&&all[0].includes('PREPARED FOR')&&all[0].includes('Fixture Holdings LLC'),'cover names the buyer');
assert.ok(all[0].includes('December 5, 2026'),'cover date in plain words');
assert.ok(!all.some(t=>/\d{4}-\d{2}-\d{2}T\d{2}:/.test(t)),'no ISO timestamp anywhere a buyer reads');
assert.ok(all[0].includes(sha),'cover carries the full integrity fingerprint');
pages.slice(1).forEach((p,i)=>{assert.ok(p.includes('Private  ·  Fingerprint '+sha.slice(0,12)),'footer fingerprint p'+(i+2));assert.ok(p.includes(`Page ${i+2} of ${pages.length}`),'page numbers p'+(i+2));});

// Contents: every section listed, and every listed page is where that section really opens.
assert.ok(all[1].includes('CONTENTS'),'page 2 is the contents');
const listed=pages[1];
const expectEntry=(title)=>{const i=listed.indexOf(title);assert.ok(i>=0,'contents lists '+title);const n=Number(listed[i+1]);assert.ok(Number.isInteger(n)&&n>2,'page number for '+title);return n;};
for(const s of schema){const n=expectEntry(s.heading);assert.ok(pages[n-1].includes(s.heading),`${s.heading} opens on page ${n}`);}
const firstStep=expectEntry('Your first step this week');
const handoff=expectEntry('Appendix: Research evidence');assert.ok(pages[handoff-1].includes('Research evidence'));

// Executive summary: one page, with three headline figures each labelled as an estimate.
const exec=expectEntry('Executive summary');
assert.equal(pages[exec-1].filter(t=>t==='ESTIMATE · BASE CASE').length,3,'three estimate-labelled figures');
assert.ok(/not\s+guaranteed\s+savings/.test(pages[exec-1].join(' ')),'figures carry the estimate caveat');
assert.ok(pages[exec].includes('Your first step this week'),'the summary fits on one page; the first step follows it');

// First step: the first quick win, with its steps.
const win1=doc.sections['Three quick wins'][0];
assert.ok(all[firstStep-1].includes('Your first step this week')&&actual(bytes).includes(win1.action),'first-step page from quick win 1');
assert.ok(all[firstStep-1].includes('STEPS')&&all[firstStep-1].includes('HOW YOU KNOW IT WORKED'),'first-step page lays out steps and the check');

// No raw field labels: no "n. X record", no "field_name: value", no "Intake evidence (" or "Unknowns / assumptions:".
const fieldNames=[...new Set(schema.flatMap(s=>s.fields.map(f=>f.replaceAll('_',' '))))];
for(const t of all.join('\n').split('\n')){
 assert.ok(!/^\d+\. .+ record$/.test(t),'raw record label: '+t);
 assert.ok(!/^Intake evidence \(|^Unknowns \/ assumptions:/.test(t),'raw label: '+t);
 for(const f of fieldNames)assert.ok(!t.startsWith(f+': '),'raw field label: '+t);
}
assert.ok(all.some(t=>t.includes('WHAT WE STILL NEED TO CONFIRM')),'unknowns become a confirm note');
assert.ok(!/SPRY FINANCIAL MODEL|SHA-256: a{64}/.test(all.join('\n')+actual(bytes)),'audit lines never print');

// Nothing dropped: every value, quote, unknown and financial figure of the canonical text is in the PDF.
const shown=actual(bytes).toLowerCase();
for(const [heading,rows] of Object.entries(doc.sections))for(const r of rows)for(const [k,v] of Object.entries(r)){if(k==='fact_key'||k==='workflow_id')continue;
 let value=k==='fact_quote'?'From your intake: “'+v+'”':String(v);if(k==='approach')value=value.split(/[.;] |: /).filter(x=>!/^(BUY|CONFIGURE|BUILD|HYBRID|RECOMMENDED)$/.test(x))[0];
 if(k==='window')continue; // printed as its "Days 1–30" title
 if(/^Unknown( pending.*)?$/.test(value))value='Not yet quoted by a vendor';
 if(/^E\d: /.test(value))value=value.replace(/^E\d: /,'');
 assert.ok(shown.includes(value.toLowerCase().replace(/\s+/g,' ')),`${heading} ${k} missing: ${value.slice(0,60)}`);}
const block=/--- SPRY FINANCIAL MODEL v1 ---\n([\s\S]*?)\n--- END/.exec(report)[1];
for(const m of block.matchAll(/-?\$[\d,]+\.\d{2}|-?\d[\d,]*(?:\.\d+)?%|[\d,]+ hours/g))assert.ok(shown.includes(m[0].toLowerCase()),'financial figure missing: '+m[0]);

// Drawn graphics: the 30/60/90 timeline and the cash chart are on their sections' pages.
const roadmap=expectEntry('30/60/90 roadmap');assert.ok(['DAYS 1–30','DAYS 31–60','DAYS 61–90'].every(l=>pages[roadmap-1].includes(l)),'timeline drawn');
const fin=expectEntry('Financial scenarios');assert.ok([pages[fin-1],pages[fin]].some(p=>p.includes('Year one, in cash')&&p.includes('Staff hours freed a year')),'cash chart drawn with its section');

// A failed or missing model: no figures and no chart are invented; the document still renders.
const noModel=pdfPages(pdfExport({...data,financial_model:null}));
assert.ok(!noModel.flat().includes('ESTIMATE · BASE CASE')&&!noModel.flat().includes('Year one, in cash'),'no model, no figures');
// Without a company the cover names the scope, never a blank.
assert.ok(pdfPages(pdfExport(data))[0].includes('Department transformation'),'scope fallback on the cover');
// A company name the standard fonts cannot draw never prints as [U+...] codes on the cover: the scope goes there.
{const c=pdfPages(pdfExport(data,{preparedFor:'株式会社テスト 😀'}))[0];assert.ok(!c.some(t=>/\[U\+/.test(t))&&c.includes('Department transformation'),'unsupported company name: scope on the cover');}
// Cut-off text never appears in the 30/60/90 graphic (whole sentences only; the full text follows in the records).
assert.ok(!all.join('\n').includes('…'),'no cut-off text with an ellipsis');
// A value that runs onto the next page: the next row follows it there (review of 94c7c0f: a stale page offset
// pushed the next row onto a fresh page, leaving a page with one line on it).
let checked=0;for(let k=20;k<=60;k++){const n=110,filler=Array.from({length:k},(_,i)=>'Filler paragraph '+i+' of plain text.').join('\n');
 const pg=pdfPages(pdfExport({...data,financial_model:null,report:'Long value\n'+filler+'\nnote: '+'word '.repeat(n).trim()+'\nowner: FinalOwnerMarker '+'more '.repeat(40).trim()}));
 const firstWord=pg.findIndex(p=>p.some(t=>/^word\b/.test(t))),lastWord=pg.findLastIndex(p=>p.some(t=>/^word\b/.test(t))),marker=pg.findIndex(p=>p.some(t=>t.startsWith('FinalOwnerMarker')));
 const tail=pg[lastWord].filter(t=>/^word\b/.test(t)).length;checked+=firstWord<lastWord&&tail<=10?1:0;
 if(firstWord<lastWord&&tail<=10)assert.ok(marker===lastWord,`${n} words: next row on the page where the long value ends (value ends p${lastWord+1}, next row p${marker+1})`);}
assert.ok(checked>=2,'the sweep produced values that cross a page');
// Text that is not a Blueprint (one heading) gets no empty contents page.
const legacy=pdfPages(pdfExport({...data,report:'An old report line.',financial_model:null}));
assert.ok(!legacy.flat().includes('CONTENTS')&&legacy.length===2,'no empty contents page');

// The real customer route: the cover names the company from the buyer's own contact row; a failed read only drops it.
{const {onRequest}=await import('../functions/api/funnel/[[path]].js');
 const client='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222';
 const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'fixture-service-key'};
 const pub={report,report_sha256:sha,published_at:data.published_at,proposal:''};let contacts='ok',contactQuery=null;const original=globalThis.fetch;
 try{
  globalThis.fetch=async(url,opts)=>{const u=new URL(url),p=u.pathname;if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});if(p.endsWith('/spry_founders'))return Response.json([]);if(p.endsWith('/spry_memberships'))return Response.json([{client_id:client,user_id:user}]);if(p.endsWith('/spry_clients'))return Response.json([{id:client,service_tier:'assessment'}]);if(p.endsWith('/spry_assessments'))return Response.json([{client_id:client,status:'published',answers:ready}]);if(p.endsWith('/spry_assessment_publications'))return Response.json([pub]);
   if(p.endsWith('/spry_contacts')){contactQuery=u.searchParams;if(contacts==='down')return new Response('upstream down',{status:503});return Response.json([{company:'Route Fixture Co'}]);}throw Error('Unexpected '+p);};
  const run=format=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment/export?'+new URLSearchParams({client,format}),{headers:{Authorization:'Bearer mock.jwt.value'}}),env,params:{path:['assessment','export']}});
  let r=await run('pdf');assert.equal(r.status,200);let cover=pdfPages(await r.arrayBuffer())[0];
  assert.ok(cover.includes('Route Fixture Co'),'route puts the buyer company on the cover');assert.equal(contactQuery.get('client_id'),'eq.'+client,'contact read is the signed-in workspace only');
  contacts='down';r=await run('pdf');assert.equal(r.status,200,'a failed contact read never blocks the download');cover=pdfPages(await r.arrayBuffer())[0];
  assert.ok(!cover.includes('Route Fixture Co')&&cover.includes('Department transformation'),'failed read: scope on the cover');
  contactQuery=null;r=await run('json');assert.equal(r.status,200);assert.equal(contactQuery,null,'no contact read for formats without a cover');
  // Decision-packet PDFs must stay byte-identical to their re-derivation from the JSON export (e2e p1-decision-artifacts), so no company there.
  contactQuery=null;await run('decision-zip');assert.equal(contactQuery,null,'decision packet never reads the company');
 }finally{globalThis.fetch=original;}}

// Speed: the p0-quality child has a time limit; a full Blueprint must lay out quickly.
{const t=performance.now();for(let i=0;i<5;i++)pdfExport(data);assert.ok((performance.now()-t)/5<400,'PDF layout under 400 ms');}
console.log(`BLUEPRINT_PDF_DESIGN_PASS ${pages.length} pages: cover, contents, one-page summary, first step, no raw labels, nothing dropped, route company`);
