import assert from 'node:assert/strict';
// The Blueprint PDF a $1,500 buyer opens (redesign 5 Dec 2026): a cover, a contents page whose numbers are right, a
// one-page executive summary with estimate-labelled figures, a first-step page from Three quick wins, no raw field
// labels, every customer line still present, and the real customer route naming the buyer's company on the cover.
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure,schema} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {researchAppendix} from '../server/assessment-research.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {pdfExport,exportResponse,NOT_QUOTED} from '../server/assessment-exports.mjs';
import {MERGED,MERGED_TITLE} from '../server/assessment-pdf.mjs';
import {hash} from '../server/commercial.mjs';

import {pdfPages,actualText as actual} from './pdf-read.mjs';

// ---- A complete canonical Blueprint built by the same server renderers that write published text ----
const ready={...answersFixture,automation_scope:'department',finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'2000',finance_setup_usd:'10000',finance_recurring_usd:'500'};
const doc=structureFixture(ready);
for(const r of doc.sections['Implementation options'])r.approach='BUY: No product evaluated; CONFIGURE: Filter view in existing Sheets; BUILD: A scheduled script; HYBRID: Configure now, script after the 90-day gate. RECOMMENDED: CONFIGURE';
// Sources as the research step numbers them (E1, E2, E3 in fetch order); the text cites E2 first (Cost assumptions comes
// before Technology alternatives), E1 later, and never E3, which the appendix therefore leaves out.
doc.sections['Cost assumptions'][0].setup_cost='E2: $40 one-time setup';
doc.sections['Technology alternatives'][0].verification='E1: Creates Gmail drafts';
const evidence=[{id:'E1',product:'Example Sheets add-on',source_url:'https://example.com/pricing',checked_at:'2026-12-01T00:00:00Z',evidence_hash:'a'.repeat(64),price_lines:[],capability_lines:['Creates Gmail drafts']},
 {id:'E2',product:'Example Forms tool',source_url:'https://forms.example.com/pricing',checked_at:'2026-12-02T00:00:00Z',evidence_hash:'b'.repeat(64),price_lines:['$40 one-time setup'],capability_lines:['Builds intake forms']},
 {id:'E3',product:'Uncited Vendor',source_url:'https://uncited.example.com/',checked_at:'2026-12-02T00:00:00Z',evidence_hash:'c'.repeat(64),price_lines:['$9 per month'],capability_lines:[]}];
const report=attachFinancialModel(renderStructure(doc),ready,{draft:true})+researchAppendix(evidence,doc.sections);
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
// The seven per-workflow sections print as one block, "How each workflow runs" (elevation, 6 Dec 2026).
// The three quick wins print with the first step, near the front (elevation, 6 Dec 2026: each fact once).
for(const h of new Set(schema.filter(s=>!s.optional&&s.since<=1||doc.sections[s.heading]).map(s=>MERGED.includes(s.heading)?MERGED_TITLE:s.heading==='Three quick wins'?'Your first step this week':s.heading))){const n=expectEntry(h);assert.ok(pages[n-1].includes(h),`${h} opens on page ${n}`);}
for(const h of MERGED)assert.ok(!listed.includes(h),'not listed on its own: '+h);
const firstStep=expectEntry('Your first step this week');
const sourcesAt=expectEntry('Appendix: Sources we checked');assert.ok(pages[sourcesAt-1].includes('Sources we checked'));

// Executive summary: one page, with three headline figures each labelled as an estimate.
const exec=expectEntry('Executive summary');
assert.equal(pages[exec-1].filter(t=>t==='ESTIMATE · BASE CASE').length,3,'three estimate-labelled figures');
assert.ok(/estimates[\s\S]{0,80}not\s+a\s+forecast/i.test(pages[exec-1].join(' ')),'figures carry the estimate caveat');assert.doesNotMatch(pages[exec-1].join(' '),/payback/i,'no payback figure on the summary');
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
 if(k==='window')continue; // printed as its dated column ("7 DEC – 5 JAN 2027")
 if(heading==='Prioritized opportunities'&&k==='priority')value=value.replace(/^Rank \d+ of \d+: /,''); // the rank is the table's first column
 if(/^Unknown( pending.*)?$/.test(value))value=NOT_QUOTED;
 if(/^E\d: /.test(value))value=value.replace(/^E\d: /,'');
 assert.ok(shown.includes(value.toLowerCase().replace(/\s+/g,' ')),`${heading} ${k} missing: ${value.slice(0,60)}`);}
const block=/--- SPRY FINANCIAL MODEL v1 ---\n([\s\S]*?)\n--- END/.exec(report)[1];
for(const m of block.matchAll(/-?\$[\d,]+\.\d{2}|-?\d[\d,]*(?:\.\d+)?%|[\d,]+ hours/g))assert.ok(shown.includes(m[0].toLowerCase()),'financial figure missing: '+m[0]);

// Drawn graphics: the 30/60/90 timeline and the cash chart are on their sections' pages.
// Windows read as real dates from the Blueprint date (5 Dec 2026, so day 1 is Monday 7 Dec), never "Days 1–30".
const roadmap=expectEntry('30/60/90 roadmap');assert.ok(['7 DEC – 5 JAN 2027','6 JAN – 4 FEB 2027','5 FEB – 6 MAR 2027'].every(l=>pages[roadmap-1].includes(l)),'timeline drawn with dates: '+pages[roadmap-1].filter(t=>/ – /.test(t)).join(' | '));assert.ok(!/\bDays? 1\b/i.test(all.join('\n')),'no "Day 1"');
// A new order (wording 4, frozen v7 design): the money section has no scenario chart and no payback anywhere in the PDF.
const fin=expectEntry('Costs and capacity');assert.ok(![pages[fin-1],pages[fin]].some(p=>p.includes('Year one, in cash')),'no scenario cash chart');// A payback FIGURE or tile (notice 2's disclaimer wording moves with the P6 notices rewrite; see the PR's Not built).
{const t=all.join('\n'),m=/.{0,80}(?:pays? back in|payback range|fee covered|cash payback|payback[^.\n]{0,40}\d|\d[^.\n]{0,40}(?:to pay back|payback)|pays? for itself).{0,40}/i.exec(t);assert.equal(m,null,'no payback figure anywhere in a new PDF: '+(m&&m[0]));}

// A failed or missing model: no figures and no chart are invented; the document still renders.
const noModel=pdfPages(pdfExport({...data,financial_model:null}));
assert.ok(!noModel.flat().includes('ESTIMATE · BASE CASE')&&!noModel.flat().includes('Year one, in cash'),'no model, no figures');
// The cover never prints our internal scope label (her read of the sample, 5 Dec 2026); without a company it says
// "Your organization", never a blank.
assert.ok(!all[0].includes('Department transformation'),'no scope label under the company');
{const c=pdfPages(pdfExport(data))[0];assert.ok(c.includes('Your organization')&&!c.includes('Department transformation'),'no company: "Your organization", no scope label');}
// A company name the standard fonts cannot draw never prints as [U+...] codes on the cover.
{const c=pdfPages(pdfExport(data,{preparedFor:'株式会社テスト 😀'}))[0];assert.ok(!c.some(t=>/\[U\+/.test(t))&&c.includes('Your organization'),'unsupported company name: "Your organization" on the cover');}
// Cut-off text never appears in the 30/60/90 graphic (whole sentences only; the full text follows in the records).
assert.ok(!all.join('\n').includes('…'),'no cut-off text with an ellipsis');
// A value that runs onto the next page: the next row follows it there (review of 94c7c0f: a stale page offset
// pushed the next row onto a fresh page, leaving a page with one line on it).
let checked=0;for(let k=20;k<=60;k++){const n=200,filler=Array.from({length:k},(_,i)=>'Filler paragraph '+i+' of plain text.').join('\n');
 const pg=pdfPages(pdfExport({...data,financial_model:null,report:'Long value\n'+filler+'\nnote: '+'word '.repeat(n).trim()+'\nowner: FinalOwnerMarker '+'more '.repeat(40).trim()}));
 const firstWord=pg.findIndex(p=>p.some(t=>/^word\b/.test(t))),lastWord=pg.findLastIndex(p=>p.some(t=>/^word\b/.test(t))),marker=pg.findIndex(p=>p.some(t=>t.startsWith('FinalOwnerMarker')));
 const tail=pg[lastWord].filter(t=>/^word\b/.test(t)).length;checked+=firstWord<lastWord&&tail<=10?1:0;
 if(firstWord<lastWord&&tail<=10)assert.ok(marker===lastWord,`${n} words: next row on the page where the long value ends (value ends p${lastWord+1}, next row p${marker+1})`);}
assert.ok(checked>=2,'the sweep produced values that cross a page');
// Text that is not a structured Blueprint (one heading) gets no empty contents page, and still ends with the notices.
const legacy=pdfPages(pdfExport({...data,report:'An old report line.',financial_model:null}));
{const c=legacy.find(p=>p.includes('CONTENTS'));assert.ok(!c||c.includes('Important notices, disclosures & privacy'),'no empty contents page');assert.ok(legacy.flat().includes('An old report line.')&&legacy.findIndex(p=>p[0]==='NOTICES')>legacy.findIndex(p=>p.includes('An old report line.')),'an unparsed report still ends with the never-relax line and the notices (v7 R4)');}

// The real customer route: the cover names the company from the buyer's own contact row; a failed read only drops it.
{const {onRequest}=await import('../functions/api/funnel/[[path]].js');
 const client='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222';
 const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'fixture-service-key'};
 const pub={report,report_sha256:sha,published_at:data.published_at,proposal:''};let contacts='ok',contactQuery=null;const original=globalThis.fetch;
 try{
  globalThis.fetch=async(url,opts)=>{const u=new URL(url),p=u.pathname;if(p.endsWith('/rpc/spry_restore_gate'))return Response.json({state:'clean'});if(p.endsWith('/rpc/spry_record_download'))return Response.json({downloads:1});if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});if(p.endsWith('/spry_founders'))return Response.json([]);if(p.endsWith('/spry_memberships'))return Response.json([{client_id:client,user_id:user}]);if(p.endsWith('/spry_clients'))return Response.json([{id:client,service_tier:'assessment'}]);if(p.endsWith('/spry_assessments'))return Response.json([{client_id:client,status:'published',answers:ready}]);if(p.endsWith('/spry_assessment_publications'))return Response.json([pub]);
   if(p.endsWith('/spry_contacts')){contactQuery=u.searchParams;if(contacts==='down')return new Response('upstream down',{status:503});return Response.json([{company:'Route Fixture Co'}]);}throw Error('Unexpected '+p);};
  const run=format=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment/export?'+new URLSearchParams({client,format}),{headers:{Authorization:'Bearer mock.jwt.value'}}),env,params:{path:['assessment','export']}});
  let r=await run('pdf');assert.equal(r.status,200);let cover=pdfPages(await r.arrayBuffer())[0];
  assert.ok(cover.includes('Route Fixture Co'),'route puts the buyer company on the cover');assert.equal(contactQuery.get('client_id'),'eq.'+client,'contact read is the signed-in workspace only');
  contacts='down';r=await run('pdf');assert.equal(r.status,200,'a failed contact read never blocks the download');cover=pdfPages(await r.arrayBuffer())[0];
  assert.ok(!cover.includes('Route Fixture Co')&&cover.includes('Your organization'),'failed read: "Your organization" on the cover');
  contactQuery=null;r=await run('json');assert.equal(r.status,200);assert.equal(contactQuery,null,'no contact read for formats without a cover');
  // Decision-packet PDFs must stay byte-identical to their re-derivation from the JSON export (e2e p1-decision-artifacts), so no company there.
  contactQuery=null;await run('decision-zip');assert.equal(contactQuery,null,'decision packet never reads the company');
 }finally{globalThis.fetch=original;}}

// ---- The end of the document (her read of the sample, 5 Dec 2026: "what is this last page e3 its confusing") ----
// Run through the real export route, which adds the implementation handoff, exactly as a buyer downloads it.
const routeBytes=Buffer.from(await (await exportResponse({report,published_at:data.published_at,proposal:''},ready,'pdf',{preparedFor:'Fixture Holdings LLC'})).arrayBuffer());
const routePages=pdfPages(routeBytes);assert.ok(routePages.length>pages.length,'the route PDF adds the one AI handoff page');
for(const [name,b,pg] of [['direct',bytes,pages],['route',routeBytes,routePages]]){
 const text=pg.map(p=>p.join('\n')).join('\n')+'\n'+actual(b);
 // No evidence ID and no internal wording anywhere a buyer reads.
 assert.ok(!/\bE\d+\b/.test(text),name+': an evidence ID (E1, E2...) is printed: '+(text.match(/.{0,40}\bE\d+\b.{0,40}/)||[''])[0]);
 for(const w of [/cached public vendor/i,/capability fragments/i,/scope\/eligibility/i,/research evidence/i,/pricing fragments/i,/Uncited Vendor/])assert.ok(!w.test(text),name+': internal wording printed: '+w);
 // Sources numbered 1..N in the order the text first cites them, and the body uses the same numbers.
 const s=pg.findIndex(p=>p.includes('Sources we checked')&&p.includes('APPENDIX'));assert.ok(s>0,name+': sources page');const src=pg.slice(s).flat();
 const one=src.indexOf('1. Example Forms tool'),two=src.indexOf('2. Example Sheets add-on');assert.ok(one>=0&&two>one,name+': sources numbered from 1 in first-citation order');
 assert.ok(src.includes('https://forms.example.com/pricing')&&src.includes('December 1, 2026'),name+': source 1 link and date checked (Central time)');
 assert.ok(src.includes('$40 one-time setup')&&!src.some(l=>/Not listed/i.test(l))&&src.filter(l=>/^PRICE ON THE PAGE|^Price on the page/i.test(l)).length===1,name+': the price a page showed; a page with no price has no price row (never "Not listed")');
 assert.ok(/The setup cost “\$40 one-time setup” \(Cost assumptions\)\./.test(src.join(' ')),name+': what source 1 was used for');
 assert.ok(/Confirming that Example Sheets add-on offers “Creates Gmail drafts”/.test(src.join(' ')),name+': what source 2 was used for');
 const body=actual(b);
 assert.ok(body.includes('$40 one-time setup (Example Forms tool public pricing page, source 1)'),name+': body cites source 1 by number');
 assert.ok(body.includes('Example Sheets add-on lists “Creates Gmail drafts” on its public page (source 2).'),name+': body cites source 2 by number');
 // The closing page says what happens next; the notices section (design v7 R4: 11 notices) follows on its own pages, last
 // (and a never-relax page first when the Blueprint has no security section to carry it).
 const legalAt=pg.findIndex((p,i)=>i>1&&p.includes('Important notices, disclosures & privacy')),relaxAt=pg.findIndex((p,i)=>i>1&&i<legalAt&&p.includes('Never relax'));
 assert.ok(legalAt>2,name+': a notices section');const closeAt=(relaxAt>0&&relaxAt===legalAt-1?relaxAt:legalAt)-1;
 const last=pg[closeAt].join(' '),notices=pg.slice(legalAt).map(p=>p.join(' ')).join(' ');
 for(const w of ['What happens next','hello@wekeepyouspry.com','$1,500','$10,000 30-day installation for eligible customers','45-minute call'])assert.ok(last.includes(w),name+': closing page says '+w);
 for(const w of ['Important notices, disclosures & privacy','Redwood Reserve Holdings LLC','1. What this is.','6. No third-party reliance.','11. Version, Blueprint ID and contact.'])assert.ok(notices.includes(w),name+': notices say '+w);
 const step=Number(pg[1][pg[1].indexOf('Your first step this week')+1]);assert.ok(step>2&&pg[step-1].includes('Your first step this week')&&last.includes(`Your first step this week: page ${step}.`),name+': closing page points at the first step');
 // No page carries only a few lines (the cover aside): a page held only "What this does not do", then an orphaned note.
 pg.forEach((p,i)=>{if(i===0)return;const content=p.slice(0,p.findLastIndex(t=>t.startsWith('SPRY AI BLUEPRINT')));assert.ok(content.length>=6,`${name}: page ${i+1} of ${pg.length} holds only ${content.length} lines: ${content.join(' | ').slice(0,120)}`);});
}
// Wherever the sources land: their title stays with the first source, the closing page stands alone, and no page holds
// only a few lines. A sweep of owner-note lengths (printed just before the sources) moves where they start.
{let crossed=0;for(let k=0;k<=44;k+=2){const pg=pdfPages(pdfExport({...data,owner_notes:Array.from({length:k},(_,i)=>'Note line '+i+'.').join('\n')}));
 const at=pg.findIndex(p=>p.includes('Sources we checked')&&p.includes('APPENDIX'));assert.ok(pg[at].includes('1. Example Forms tool'),`${k} notes: the sources title sits apart from source 1`);
 const legal=pg.findIndex((p,i)=>i>1&&p[0]==='NOTICES'),before=pg[legal-1][0]==='SECURITY'?legal-2:legal-1;
 assert.ok(legal>2&&pg.slice(legal).every(p=>!p.includes('NEXT')),`${k} notes: the notices start on their own page and run to the end`);
 assert.equal(pg[before][0],'NEXT',`${k} notes: the closing page does not stand alone`);if(at!==pg.findIndex(p=>p.some(t=>t.startsWith('Note line'))))crossed++;
 pg.forEach((p,i)=>{if(i)assert.ok(p.slice(0,p.findLastIndex(t=>t.startsWith('SPRY AI BLUEPRINT'))).length>=6,`${k} notes: page ${i+1} holds only a few lines`);});}
 assert.ok(crossed>=3,'the sweep moved the sources onto other pages');}
// The handoff's fixed text speaks to an owner (coordinator read of the sample, 5 Dec 2026): no internal wording, and
// each label's value starts with a capital. Read in the handoff file itself: the PDF no longer reprints it.
{const t=await (await exportResponse({report,published_at:data.published_at,proposal:''},ready,'llm-handoff')).text();for(const w of ['venture tenants','Codex, review diffs'])assert.ok(!t.includes(w),'internal handoff wording printed: '+w);
 const cp=t.split('\n').filter(l=>/^(Approval c|C)heckpoint: /.test(l));assert.ok(cp.length&&cp.every(l=>/^[^:]+: [A-Z]/.test(l)),'approval checkpoint starts with a capital');}
// Wording: customer copy never says how a Blueprint is made.
// "AI writes" means making-of wording only about the Blueprint itself; the pinned never-relax line "no AI writes that
// change" (F1 item 1) is a safety rule for the buyer's own tools and must print.
assert.ok(!/AI calls|generated by AI|AI writes (?:your|this|the) (?:Blueprint|plan|report)|AI QA/i.test(routePages.flat().join(' ')),'no wording about how the Blueprint is made');

// Speed: the p0-quality child has a time limit; a full Blueprint must lay out quickly.
{const t=performance.now();for(let i=0;i<5;i++)pdfExport(data);assert.ok((performance.now()-t)/5<400,'PDF layout under 400 ms');}
console.log(`BLUEPRINT_PDF_DESIGN_PASS ${pages.length} pages: cover, contents, one-page summary, first step, no raw labels, nothing dropped, route company`);
