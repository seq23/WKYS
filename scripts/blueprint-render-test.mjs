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
import {ROW_TEXT} from '../server/money-keep.mjs';

const {data,answers,pub}=await fixturePublication();
const vols=blueprintVolumes(data,{answers,preparedFor:'Brightline Studio (TEST)'});
const cards=data.sections[CARD],frames=framesFor(data,answers);
const text=html=>html.replace(/<style>[\s\S]*?<\/style>/,'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
assert.ok(cards.length>=4,'fixture has several cards');

// A heading set larger than the body gives itself a line at least as tall: the body's 15pt line cut the top off "Contents" (28 Dec 2026).
{const css=vols.blueprint.html.match(/<style>([\s\S]*?)<\/style>/)[1],big=[...css.matchAll(/([^{}]*\.display)\{([^}]*font-size:([\d.]+)pt[^}]*)\}/g)];
 assert.ok(big.length>=2,'the cover title and the Contents heading are both read');
 for(const [,rule,body,size] of big)assert.ok(Number(body.match(/line-height:([\d.]+)pt/)?.[1]||0)>=Number(size),`${rule.trim()} is taller than its line`);}

// R1 every section with rows prints in a volume, every card prints in both, each card with all its code frames.
for(const [h,rows] of Object.entries(data.sections)){if(h===CARD||!rows.length)continue;
 const all=[...vols.blueprint.outline,...vols.workbook.outline].map(o=>o.id);
 assert.ok(all.some(id=>id.endsWith(h.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''))),'section never prints: '+h);}
for(const v of ['blueprint','workbook'])assert.equal(vols[v].outline.filter(o=>o.kind==='card').length,cards.length,v+' prints every card');
const wb=text(vols.workbook.html),bp=text(vols.blueprint.html);
// Who says yes stands once, near the front, from the plan's decided approver, never the person who runs the work.
assert.equal((vols.blueprint.html.match(/class="callout approval who-says-yes"/g)||[]).length,1);
assert.match(bp,/Where these pages say “the Approver”, this is who that is\./);
{const d2={...data,decisions:{workflows:[{workflow_id:data.sections['Workflow inventory'][0].workflow_id,owner:'Analyst',approver:'Portco CFO or COO'}]}};
 const b2=text(blueprintVolumes(d2,{answers,preparedFor:'Brightline Studio (TEST)'}).blueprint.html);assert.match(b2,/W1 [\s\S]{1,90}?: Portco CFO or COO/);assert.doesNotMatch(b2,/: Analyst\b/);}
{const [a,b]=data.sections['Workflow inventory'].map(w=>w.workflow_id),d3={...data,decisions:{workflows:[{workflow_id:a,approver:'COO'},{workflow_id:b,approver:'Office manager'}]}};
 assert.match(text(blueprintVolumes(d3,{answers,preparedFor:'Brightline Studio (TEST)'}).blueprint.html),/it means the person named below for that piece of work\./,'two approvers: "the Approver" is not one person');}
cards.forEach((c,i)=>{const f=frames[i];
 for(const t of [f.lens,f.stop,f.approval.line,...numberedSteps(c).map(s=>s.replace(/^\d+\.\s/,''))])assert.ok(wb.includes(t),`workbook card ${c.workflow_id} lacks: ${t.slice(0,60)}`);
 if(f.per_card_line){assert.ok(wb.includes(f.per_card_line),'per-card line on the full card');assert.ok(bp.includes(f.per_card_line),'per-card line in the summary box');}
 for(const t of [f.lens,f.approval.line])assert.ok(bp.includes(t),'summary box lacks a frame: '+t.slice(0,40));});
assert.ok(frames.some(f=>f.per_card_line),'fixture exercises the R4b per-card line');
// A published report stores its frames: its approval sentence prints word for word, however new ones are written.
{const old=frames.map(f=>({...f,approval:{...f.approval,line:'Team leads approves before any step goes ahead that touches: Messages to customers.'}}));
 const kept=blueprintVolumes({...data,card_frames:old},{answers,preparedFor:'Brightline Studio (TEST)'});
 for(const v of ['blueprint','workbook'])assert.ok(text(kept[v].html).includes(old[0].approval.line),v+' rewrote a published approval sentence');}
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

// R11 and the settled installation offer, her ruling 27 Dec 2026 ("no everyone sees it you never know who needs it"): every
// buyer type ends on the one offer, in words that fit them, and reads one line about it under the first five weeks. The
// $1,500 credit is only ever named to a paid order that paid the full price (contract-library: one verified $1,500 credit,
// $8,500 to pay, "if eligible"); a discounted order is told no amount, and a free or unread order is told of no credit.
{const {shownText}=await import('../server/render-records.mjs');
 const {legacyProjection}=await import('../assets/intake-v2.js');
 const {BUYERS}=await import('./replay/saved-drafts.mjs');
// The fixture's growth moves belong to its own buyer's pack, so they are left out when other buyers read this data.
 const {GROWTH}=await import('../server/growth-parts.mjs');const noGrowth={...data,growth_frames:undefined,sections:{...data.sections,[GROWTH]:[]}};
 const read=(a,opts={})=>{const v=blueprintVolumes(noGrowth,{answers:a,...opts});return {v,t:shownText(v.blueprint.html),w:shownText(v.workbook.html)};};
 const end=t=>t.slice(t.lastIndexOf('Your next step'),t.indexOf('Important notices',t.lastIndexOf('Your next step')));
 const times=(t,s)=>t.split(s).length-1;
 const GAS_LINE="check them against your gas utility's guidance and your local code";
 const WEEKS_LINE='See “Your next step” at the end of this Blueprint.';
 // Which wording each of the 11 buyer types reads.
 const FIT={solo:/without spending your evenings building it\. We train you to run it, and you own every file and account\./,
  owner:/Your team learns to run it in two recorded training sessions, and your business owns every file and account\./,
  inside:/your company owns every file and account\. Need a yes from someone else\? Forward them this page/,pe:/The price covers this one company; each other company is scoped and priced on its own/,
  household:/Know someone who runs a business\? Pass this page on to them\./};
 const KIND={'buyer-solo':'solo','buyer-owner':'owner','buyer-multi-venture':'owner','buyer-functional':'inside','buyer-ai-leader':'inside',
  'buyer-pe':'pe','buyer-champion':'inside','buyer-individual':'household','buyer-combined':'owner','buyer-division':'inside','buyer-technology':'inside'};
 assert.deepEqual(Object.keys(KIND).sort(),[...BUYERS].sort(),'every buyer type has an expected wording');
 for(const b of BUYERS){
  const {v2}=JSON.parse(readFileSync(new URL(`./fixtures/intake-v2/${b}-v2.json`,import.meta.url)));
  const {v,t,w}=read({...legacyProjection(v2),v2},{complimentary:false,paidCents:150000}),e=end(t),home=KIND[b]==='household';
  assert.match(e,/Rather have it built with you\? The SPRY AI Transformation: our team [^.]*on a 30-day schedule\./,b+': the offer closes the Blueprint');
  assert.match(e,/Price: \$10,000\. If you are eligible, the \$1,500 (?:you )?paid for this Blueprint counts toward it, which leaves \$8,500 to pay\./,b+': price, credit, what is left');
  assert.match(e,/To say yes, email hello@wekeepyouspry\.com with the subject “Build it with me”/,b+': how to say yes');
  assert.match(e,/nothing is binding until you sign a separate agreement/,b);
  assert.match(e,/45-minute call[^.]*within 30 days of delivery/,b+': the 30-day call');
  for(const [kind,re] of Object.entries(FIT))assert.equal(re.test(e),kind===KIND[b],`${b}: ${kind} wording`);
  if(home)assert.doesNotMatch(e,/your team|kickoff|acceptance tests|with this company/i,b+': no business jargon');
  const weeks=t.slice(t.indexOf('You can do every step above yourself.'));
  assert.ok(weeks.startsWith(`You can do every step above yourself. Rather have our team ${home?'set it up':'build it'} with you? ${WEEKS_LINE}`),b+': the line under the first five weeks');
  assert.equal(times(t,WEEKS_LINE),1,b+': said once there');
  assert.equal(times(t,'SPRY AI Transformation'),1,b+': the offer is named once');
  assert.doesNotMatch(e,/installation/i,b+': one name for one thing');
  assert.equal(v.blueprint.outline.filter(x=>x.title==='Your next step').length,1,b+': one closing page');
  assert.doesNotMatch(w,/Rather have|SPRY AI Transformation|\$10,000 30-day/,b+': the Workbook carries no offer');
  // A free or sample run has no Blueprint ID and no payment: no file names the test code or a missing ID.
  for(const complimentary of [true,null,false]){const x=read({...legacyProjection(v2),v2},{complimentary,paidCents:complimentary===false?150000:null}),doc=x.t+' '+x.w;
   assert.doesNotMatch(doc,/TEST100|not assigned/i,`${b} complimentary=${complimentary}: no test code, no missing-ID line`);
   assert.equal(/A complimentary Blueprint carries no refund or \$1,500 credit\./.test(doc),complimentary===true,`${b} complimentary=${complimentary}: the free-order money line prints only on an order read as complimentary, never on a sample`);}
  // Notice 7 by trade: new Blueprints only (wording_edition); a published one keeps every word. Individuals have their own line.
  const seven=d=>{const x=blueprintVolumes(d,{answers:{...legacyProjection(v2),v2}});return shownText(x.blueprint.html)+' '+shownText(x.workbook.html);};
  const fresh=seven({...noGrowth,wording_edition:2}),old=seven(noGrowth),local=['buyer-solo','buyer-pe','buyer-champion','buyer-division'].includes(b);
  assert.equal(fresh.includes('check them against your local code'),!home&&local,`${b}: new Blueprint, local-code wording`);
  assert.equal(fresh.includes(GAS_LINE),!home&&!local,`${b}: new Blueprint, full wording`);
  assert.equal(old.includes(GAS_LINE),!home,`${b}: a published Blueprint keeps the full line`);
  // Money rows: the newer rules are for new Blueprints; a published fund buyer still downloads the rows it was sent.
  if(b==='buyer-pe'){assert.doesNotMatch(fresh,/SCORE/,'new fund Blueprint: no small-business help row');
   assert.match(old,/SCORE/,'published Blueprint keeps its help row');assert.match(old,/Google Business Profile/,'published Blueprint keeps its accounts row');
   assert.ok(old.includes(ROW_TEXT.deposit_check),'published Blueprint keeps its deposit row');assert.ok(!fresh.includes(ROW_TEXT.deposit_check),'new fund Blueprint: no deposit row');}
  // The tighter page layout (no near-empty pages) is for new Blueprints only.
  for(const [edition,tight] of [[2,true],[undefined,false]]){const x=blueprintVolumes({...noGrowth,wording_edition:edition},{answers:{...legacyProjection(v2),v2}});
   for(const [name,html] of [['Blueprint',x.blueprint.html],['Workbook',x.workbook.html]])assert.equal(/<body class="e2">/.test(html),tight,`${b}: ${name} edition ${edition} layout`);
   // The short Finished work list shares its page: the rule is there, and the section it lets flow is the next one.
   const after=x.blueprint.html.split('id="blueprint-finished-work"')[1];
   if(after){assert.ok(x.blueprint.html.includes('.e2 #blueprint-finished-work+.section{break-before:auto'),`${b}: Finished work shares its page`);
    assert.match(after,/<\/section><section class="section" id="blueprint-plan-at-a-glance">/,`${b}: Plan at a glance follows Finished work`);}}}
 // Credit branches. The words around the price are the whole claim.
 const price=a=>{const e=end(read(answers,a).t);assert.match(e,/SPRY AI Transformation/,'the offer shows whatever the order says');return e.slice(e.indexOf('Price:'),e.indexOf('To say yes'));};
 assert.match(price({complimentary:false,paidCents:150000}),/\$1,500 you paid for this Blueprint counts toward it, which leaves \$8,500 to pay\./);
 for(const paidCents of [140000,135000,null]){const p=price({complimentary:false,paidCents});
  assert.match(p,/^Price: \$10,000\. If you are eligible, what you paid for this Blueprint can count toward it\.\s*$/,'discounted ('+paidCents+'): no amount promised');}
 for(const o of [{complimentary:true,paidCents:150000},{complimentary:true},{complimentary:null,paidCents:150000},{}])
  assert.match(price(o),/^Price: \$10,000\.\s*$/,'free or unread order: no credit claim '+JSON.stringify(o));
 // The buyer quotes a Blueprint ID only when there is one: an older order or a preview is never asked for it.
 const say=d=>{const e=end(shownText(blueprintVolumes(d,{answers,complimentary:false,paidCents:150000}).blueprint.html));return e.slice(e.indexOf('To say yes'),e.indexOf('We confirm'));};
 assert.match(say({...noGrowth,blueprint_id:'BP-2222-2222-2222'}),/“Build it with me” and your Blueprint ID, BP-2222-2222-2222\.\s*$/);
 for(const d of [{...noGrowth,blueprint_id:undefined},{...noGrowth,preview:true}])assert.match(say(d),/“Build it with me”\.\s*$/,'no ID, none asked for');
 // A publication saved with no cards and no first five weeks still prints, with the offer and no empty list or heading.
 const bare={...noGrowth,sections:{...noGrowth.sections,[CARD]:[],'First five weeks':[]}};
 const old=shownText(blueprintVolumes(bare,{answers,complimentary:false,paidCents:150000}).blueprint.html);
 assert.match(end(old),/SPRY AI Transformation/);assert.doesNotMatch(old,/starting from:|You can do every step above yourself/);}
console.log('blueprint-render-test: every buyer offer and credit branches ok');
// Public WKYS copy never says how a Blueprint is made (carried over from the deleted old-PDF test, #152). The pinned
// never-relax line "no AI writes that change" is a safety rule for the buyer's own tools and must still print.
{const {shownText}=await import('../server/render-records.mjs');
 const shown=['blueprint','workbook'].map(k=>shownText(vols[k].html)).join(' ');
 assert.ok(shown.length>1000,'volumes rendered');
 assert.doesNotMatch(shown,/AI calls|generated by AI|AI writes (?:your|this|the) (?:Blueprint|plan|report)|AI QA/i,'no wording about how the Blueprint is made');}
console.log('blueprint-render-test: no making-of wording ok');
