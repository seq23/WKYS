// P6 renderer (frozen design v7 PD86, V1, R4c, R4): the HTML template, the PDF checks, the render Worker's request path
// and the export route, on the hand-made TEST publication. The committed fixture PDFs were printed by headless Chromium
// from this same template (scripts/render-fixture.mjs, never on a runner); if the template's outline changes they must
// be re-rendered, and R4 says so.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PDFDocument,StandardFonts} from 'pdf-lib';
import {blueprintVolumes,unplacedSections,framesFor,withFonts,FONT_FILES,FONTS_SLOT} from '../server/blueprint-html.mjs';
import {pdfFindings,PDF_OPTIONS} from '../server/pdf-check.mjs';
import {renderVolume,VOLUME_FILES} from '../server/blueprint-render.mjs';
import {renderRequest} from '../render/render-request.mjs';
import {exportResponse} from '../server/assessment-exports.mjs';
import {noticeFindings} from '../server/blueprint-notices.mjs';
import {CARD,numberedSteps} from '../server/card-parts.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

const {data,answers,pub}=await fixturePublication();
const vols=blueprintVolumes(data,{answers,preparedFor:'Brightline Studio (TEST)'});
const cards=data.sections[CARD],frames=framesFor(data,answers);
const text=html=>html.replace(/<style>[\s\S]*?<\/style>/,'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
assert.ok(cards.length>=4,'fixture has several cards');

// R1 every section with rows prints in a volume, every card prints in both, each card with all its code frames.
for(const [h,rows] of Object.entries(data.sections)){if(h===CARD||!rows.length)continue;
 const all=[...vols.blueprint.outline,...vols.workbook.outline].map(o=>o.id);
 assert.ok(all.some(id=>id.endsWith(h.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''))),'section never prints: '+h);}
for(const v of ['blueprint','workbook'])assert.equal(vols[v].outline.filter(o=>o.kind==='card').length,cards.length,v+' prints every card');
const wb=text(vols.workbook.html),bp=text(vols.blueprint.html);
cards.forEach((c,i)=>{const f=frames[i];
 for(const t of [f.lens,f.stop,f.approval.line,...numberedSteps(c).map(s=>s.replace(/^\d+\.\s/,''))])assert.ok(wb.includes(t),`workbook card ${c.workflow_id} lacks: ${t.slice(0,60)}`);
 if(f.per_card_line){assert.ok(wb.includes(f.per_card_line),'per-card line on the full card');assert.ok(bp.includes(f.per_card_line),'per-card line in the summary box');}
 for(const t of [f.lens,f.approval.line])assert.ok(bp.includes(t),'summary box lacks a frame: '+t.slice(0,40));});
assert.ok(frames.some(f=>f.per_card_line),'fixture exercises the R4b per-card line');
// The 11 notices and the never-relax lines, word for word, once, in order (R4).
assert.deepEqual(noticeFindings(bp,vols.notices),[]);
// The outline is exactly the headings: <h1> per section, <h2> per card or growth move, no other heading level.
for(const v of ['blueprint','workbook']){const h=vols[v].html;
 assert.equal((h.match(/<h1[ >]/g)||[]).length,vols[v].outline.filter(o=>o.kind==='section').length,v+' h1 = sections');
 assert.equal((h.match(/<h2[ >]/g)||[]).length,vols[v].outline.filter(o=>o.kind==='card'||o.kind==='move').length,v+' h2 = cards and growth moves');
 assert.ok(!/<h[3-6][ >]/.test(h),v+' has no other heading level (each would become a bookmark)');
 // Only the two embedded families are named; fonts arrive in the slot.
 const families=new Set([...h.matchAll(/font(?:-family)?:[^;}]*?"([^"]+)"/g)].map(m=>m[1]));
 assert.deepEqual([...families].sort(),['Instrument Serif','Inter'],v+' names only the embedded families');
 assert.ok(h.includes(FONTS_SLOT)&&!/font-family:\s*(serif|sans-serif|Arial|Helvetica)/i.test(h),v+' no system font fallback');}

// Buyer text is escaped: a card field carrying markup prints as text and never becomes an element Chromium would load.
{const evil='<img src=https://example.invalid/x onerror=alert(1)><script>fetch(1)</script>';
 const v=blueprintVolumes({...data,sections:{...data.sections,[CARD]:cards.map((c,i)=>i?c:{...c,strategy:evil+' '+c.strategy,one_number:evil})}},{answers,preparedFor:evil});
 for(const k of ['blueprint','workbook'])assert.ok(!/<img|<script/i.test(v[k].html)&&v[k].html.includes('&lt;script&gt;'),k+' escapes buyer text');}
// R2 a section the template has no place for is refused by name, never dropped.
assert.deepEqual(unplacedSections(data.sections),[]);
assert.throws(()=>blueprintVolumes({...data,sections:{...data.sections,'Unplanned section':[{x:'1'}]}},{answers}),/RENDER_SECTION_UNPLACED Unplanned section/);
// R3 stored frames that do not match the cards are refused; stored frames are used when present (intake may be deleted).
assert.throws(()=>framesFor({...data,card_frames:frames.slice(1)},answers),/RENDER_FRAMES_MISMATCH/);
assert.equal(framesFor({...data,card_frames:frames},{})[0].lens,frames[0].lens,'stored frames print with no answers');

// R4 the committed Chromium renders pass every check with this template's outline (re-render if the outline changed).
const fixture=n=>readFileSync(new URL(`./fixtures/render/${n}.pdf`,import.meta.url));
for(const v of ['blueprint','workbook']){const pdf=fixture(v);
 const f=await pdfFindings(pdf,{bookmarks:vols[v].outline.length});
 assert.deepEqual(f,[],`${v}.pdf: ${JSON.stringify(f)} (outline changed? run node scripts/render-fixture.mjs)`);
 // Bookmark count != sections + cards is refused.
 assert.ok((await pdfFindings(pdf,{bookmarks:vols[v].outline.length-1})).some(x=>x.id==='bookmark_count'),v+' wrong count refused');}
// R5 a /Type1 font is refused; so is an unembedded or foreign font, an untagged file and an unreadable one.
{const d=await PDFDocument.create();const p=d.addPage();p.drawText('TEST',{font:await d.embedFont(StandardFonts.Helvetica)});const bad=await d.save();
 const f=await pdfFindings(bad,{bookmarks:0});
 assert.ok(f.some(x=>x.id==='type1_font'),'Type1 refused');assert.ok(f.some(x=>x.id==='untagged'),'untagged refused');}
assert.deepEqual((await pdfFindings(new TextEncoder().encode('not a pdf'),{bookmarks:1})).map(x=>x.id),['unreadable']);
assert.ok((await pdfFindings(await (await PDFDocument.create()).save(),{bookmarks:0})).some(x=>x.id==='no_fonts'),'an empty render is refused');
assert.equal(PDF_OPTIONS.outline,true);assert.equal(PDF_OPTIONS.tagged,true);assert.equal(PDF_OPTIONS.format,'Letter');

// R6 the Worker's request path: a good print is returned; a bad one, a dead browser or no binding never is.
const fonts=()=>Object.fromEntries(Object.keys(FONT_FILES).map(k=>[k,'AA==']));
const req=body=>new Request('https://blueprint-render.internal/pdf',{method:'POST',body:JSON.stringify(body)});
// The fake page writes into the pdf() options as real puppeteer does, so frozen options fail here, not only in production
// (20 Dec 2026: "Cannot assign to read only property 'tagged'" broke every live print since 12 Dec).
const browserFor=(pdf,log=[])=>async()=>({newPage:async()=>({setJavaScriptEnabled:async v=>{(log.guards??=[]).push({js:v});},setRequestInterception:async v=>{(log.guards??=[]).push({intercept:v});},on:(ev,fn)=>{if(ev==='request')(log.guards??=[]).push({decide:u=>{let out;fn({url:()=>u,continue:()=>{out='continue';},abort:()=>{out='abort';}});return out;}});},setContent:async h=>log.push(h),evaluate:async()=>{},pdf:async o=>{o.tagged=o.tagged;log.push(o);return pdf;}}),close:async()=>log.push('closed')});
{const log=[];const r=await renderRequest(req({html:vols.blueprint.html,bookmarks:vols.blueprint.outline.length}),{BROWSER:{}},{launch:browserFor(fixture('blueprint'),log),fonts});
 assert.equal(r.status,200);assert.equal(r.headers.get('Content-Type'),'application/pdf');
 assert.ok(!log[0].includes(FONTS_SLOT)&&log[0].includes('@font-face'),'fonts injected');assert.deepEqual(log[1],PDF_OPTIONS);assert.equal(log.at(-1),'closed');}
{const r=await renderRequest(req({html:vols.blueprint.html,bookmarks:vols.blueprint.outline.length+1}),{BROWSER:{}},{launch:browserFor(fixture('blueprint')),fonts});
 assert.equal(r.status,422);assert.ok((await r.json()).findings.some(f=>f.id==='bookmark_count'));}
{const log=[];const r=await renderRequest(req({html:vols.blueprint.html,bookmarks:12}),{BROWSER:{}},{launch:async()=>{throw new Error('quota');},fonts});assert.equal(r.status,503);}
assert.equal((await renderRequest(req({html:vols.blueprint.html,bookmarks:12}),{},{launch:browserFor(fixture('blueprint')),fonts})).status,503);
assert.equal((await renderRequest(req({html:'<html>x</html>',bookmarks:12}),{BROWSER:{}},{launch:browserFor(fixture('blueprint')),fonts})).status,400);
assert.equal((await renderRequest(req({html:vols.blueprint.html,bookmarks:'12'}),{BROWSER:{}},{launch:browserFor(fixture('blueprint')),fonts})).status,400);
assert.equal((await renderRequest(new Request('https://x.internal/',{method:'GET'}),{BROWSER:{}},{launch:browserFor(fixture('blueprint')),fonts})).status,405);

// R7 the real export route serves both volumes through the binding, and refuses without it.
const binding=(status,body,ct='application/pdf')=>{const b={fetch:async(u,init)=>{binding.last=b.last=JSON.parse(init.body);return new Response(body,{status,headers:{'Content-Type':ct}});}};return b;};
for(const v of ['blueprint','workbook']){
 const res=await exportResponse(pub,answers,v+'-pdf',{preparedFor:'Brightline Studio (TEST)',render:binding(200,fixture(v))});
 assert.equal(res.status,200);assert.equal(res.headers.get('Content-Type'),'application/pdf');assert.match(res.headers.get('Content-Disposition'),new RegExp(VOLUME_FILES[v].replace('.pdf','-Brightline-Studio-TEST\\.pdf')),'each PDF carries the name the buyer entered, like the kit');
 assert.match(res.headers.get('Cache-Control'),/private, no-store/);assert.equal(binding.last.bookmarks,vols[v].outline.length,'the Worker is told the outline length');}
await assert.rejects(exportResponse(pub,answers,'blueprint-pdf',{}),e=>e.status===503,'no binding = 503');
await assert.rejects(renderVolume(binding(422,JSON.stringify({findings:[{id:'type1_font'}]}),'application/json'),data,'blueprint',{answers}),e=>e.status===500&&/type1_font/.test(e.message));
await assert.rejects(renderVolume(binding(200,'<html>oops</html>'.repeat(100),'text/html'),data,'blueprint',{answers}),e=>e.status===502,'not a PDF refused');
await assert.rejects(renderVolume({fetch:async()=>{throw new Error('down');}},data,'blueprint',{answers}),e=>e.status===503);
// A failing printer names its cause on the founder's private preview (detail) and stays plain for the buyer (20 Dec 2026).
{const down=()=>binding(503,JSON.stringify({error:'RENDER_UNAVAILABLE Browser time limit exceeded for today'}),'application/json');
await assert.rejects(renderVolume(down(),data,'blueprint',{answers,detail:true}),e=>e.status===503&&/Renderer said: RENDER_UNAVAILABLE Browser time limit/.test(e.message));
await assert.rejects(renderVolume(down(),data,'blueprint',{answers}),e=>e.status===503&&!/Renderer said/.test(e.message),'the buyer never sees the printer reason');}

// R7b combined buyers (PD87): the Workbook prints the business lane only; the Personal Workbook prints the personal lane
// only, under its own title; a buyer who is not combined has no Personal Workbook (409).
{const cA={...answers,buyer_family:'combined'};
 const c=await fixturePublication({answers:cA,mutate:d=>{d.sections['Prioritized opportunities'].at(-1).hours_week='2 personal';return d;}});
 const pid=c.doc.sections['Prioritized opportunities'].at(-1).workflow_id,cardId=v=>`id="${v}-card-${pid.toLowerCase()}"`;
 const wb=binding(200,fixture('workbook'));await exportResponse(c.pub,cA,'workbook-pdf',{render:wb});
 assert.ok(!wb.last.html.includes(`card-${pid.toLowerCase()}"`),'business Workbook carries no personal card');
 assert.match(wb.last.html,/<title>SPRY AI Blueprint Workbook<\/title>/);
 const pb=binding(200,fixture('workbook'));const pr=await exportResponse(c.pub,cA,'personal-workbook-pdf',{render:pb});
 assert.match(pr.headers.get('Content-Disposition'),/SPRY-AI-Personal-Workbook\.pdf/);
 assert.match(pb.last.html,/Your Personal Workbook/);
 const cards=[...pb.last.html.matchAll(/<article class="card" id="workbook-card-([a-z0-9-]+)"/g)].map(m=>m[1]);
 assert.deepEqual(cards,[pid.toLowerCase()],'Personal Workbook holds only the personal card');
 await assert.rejects(exportResponse(pub,answers,'personal-workbook-pdf',{render:binding(200,fixture('workbook'))}),e=>e.status===404,'a non-combined buyer gets no Personal Workbook');}

// R8 the Worker is private, has the Browser Rendering binding, ships both OFL licences, and CI deploys it on main.
const toml=readFileSync(new URL('../render/wrangler.toml',import.meta.url),'utf8');
assert.match(toml,/^workers_dev = false$/m);assert.match(toml,/^preview_urls = false$/m);assert.match(toml,/\[browser\]\nbinding = "BROWSER"/);
for(const f of [...Object.values(FONT_FILES),'OFL-Inter.txt','OFL-InstrumentSerif.txt'])assert.ok(readFileSync(new URL('../render/fonts/'+f,import.meta.url)).length>1000,'missing '+f);
const deploy=readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
assert.match(deploy,/wrangler@[\d.]+ deploy --config render\/wrangler\.toml/,'CI deploys the render Worker');
console.log('blueprint-render-test: ok');

// The print browser runs no script and fetches nothing but inline data (coordinator review of #142).
{const log=[];const {renderRequest}=await import('../render/render-request.mjs');
 await renderRequest(new Request('https://x/pdf',{method:'POST',body:JSON.stringify({html:'<!DOCTYPE html><style>/*@font-faces*/</style><p>x</p>',bookmarks:1})}),{BROWSER:{}},{launch:browserFor(new Uint8Array([37,80,68,70,45]),log),fonts:()=>({})});
 assert.ok(log.guards.some(e=>e?.js===false),'JavaScript is off in the print browser');
 assert.ok(log.guards.some(e=>e?.intercept===true),'requests are intercepted');
 const d=log.guards.find(e=>e?.decide).decide;
 assert.equal(d('https://evil.example/x.png'),'abort','a network request is refused');
 assert.equal(d('data:font/ttf;base64,AAAA'),'continue','inline fonts load');}

// R11 and the settled installation offer (coordinator decision, P6): the Blueprint ends with one closing line, before the
// notices. A paid order reads the $1,500 credit toward the $10,000 30-day installation and the free 45-minute call within
// 30 days of delivery; TEST100 or an unread order gets no credit claim; an individual gets the call only, no business offer.
{const {shownText}=await import('../server/render-records.mjs');const {line}=await import('../server/line-sets.mjs');
 const vol=(a,complimentary)=>{const v=blueprintVolumes(data,{answers:a,complimentary});return shownText(v.blueprint.html);};
 const end=t=>t.slice(t.lastIndexOf('Your next step'),t.indexOf('Important notices',t.lastIndexOf('Your next step')));
 const paid=end(vol(answers,false)),test100=end(vol(answers,true)),unread=end(vol(answers,null)),ind=end(vol({...answers,automation_scope:'personal',buyer_family:'individual'},false));
 assert.ok(paid.length>40,'the closing line sits just before the notices');
 assert.match(paid,/\$1,500 you paid for this Blueprint can count toward the \$10,000 30-day installation for eligible customers/);
 for(const t of [paid,test100,unread,ind])assert.match(t,/45-minute call[^.]*within 30 days of delivery/,'every Blueprint names the 30-day call');
 for(const t of [test100,unread])assert.doesNotMatch(t,/you paid|\$1,500/,'no credit claim without a paid order');
 assert.doesNotMatch(ind,/installation|\$10,000|\$1,500/,'an individual gets no business offer');
 const b=blueprintVolumes(data,{answers,complimentary:false});assert.equal(b.blueprint.outline.filter(e=>e.title==='Your next step').length,1,'one closing line per Blueprint');
 assert.equal(b.workbook.outline.some(e=>e.title==='Your next step'),false,'the Workbook carries no closing line');}
console.log('blueprint-render-test: closing line ok');
// Public WKYS copy never says how a Blueprint is made (carried over from the deleted old-PDF test, #152). The pinned
// never-relax line "no AI writes that change" is a safety rule for the buyer's own tools and must still print.
{const {shownText}=await import('../server/render-records.mjs');
 const shown=['blueprint','workbook'].map(k=>shownText(vols[k].html)).join(' ');
 assert.ok(shown.length>1000,'volumes rendered');
 assert.doesNotMatch(shown,/AI calls|generated by AI|AI writes (?:your|this|the) (?:Blueprint|plan|report)|AI QA/i,'no wording about how the Blueprint is made');}
console.log('blueprint-render-test: no making-of wording ok');
