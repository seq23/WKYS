import assert from 'node:assert/strict';
// The public page-by-page sample (/sample-blueprint-manufacturing): the real page count, a fictional company said
// plainly, the first pages readable, every later page blurred in the served FILE itself (40 px wide, so no letter
// survives), no PDF and no run of 10+ words from a blurred page anywhere in public/. Run after npm run build.
import {readFile,readdir,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {leaks,probeHashes,runs} from './sample-preview-probes.mjs';

const m=JSON.parse(await readFile('data/sample-blueprint-manufacturing.json','utf8'));
const html=await readFile('public/sample-blueprint-manufacturing.html','utf8');
assert.equal(m.pages.length,m.page_count,'manifest lists every page');
assert.ok(m.page_count>=20,'a whole Blueprint, not an excerpt');

// The page says what it is, and the real total.
assert.match(html,/fictional 420-person manufacturer/i);
assert.match(html,/Fictional company, invented figures\. Not a real customer, not a real result and not a promise of savings\./);
assert.ok(html.includes(`the full ${m.page_count}-page document`),'states the real page count');
assert.equal((html.match(/class="pdfp-page /g)||[]).length,m.page_count,'every page shown');
for(const p of m.pages)assert.ok(html.includes(`Page ${p.n} of ${m.page_count}</span> ${p.title.replace(/&/g,'&amp;')}`),'page '+p.n+' captioned with its section');
assert.doesNotMatch(html,/AI QA|written by (an )?AI|Claude|Gemini|GPT-|model writes/i,'public copy never says how a Blueprint is made');

// Readable: cover, contents, executive summary, first step and the top opportunity; nothing else.
const readable=m.pages.filter(p=>p.readable);
assert.deepEqual(readable.slice(0,2).map(p=>p.title),['Cover','Contents']);
for(const t of ['Executive summary','Your first step this week','Prioritized opportunities','What happens next'])assert.ok(readable.some(p=>p.title===t),'readable: '+t);
assert.equal(m.pages.at(-1).title,'What happens next','the document closes on what happens next');
assert.ok(readable.length<=6,'only the opening pages are readable');
// Every page the copy calls "shown in full" is in the full-size list, never in the blurred grid.
const [open,grid]=html.split('class="pdfp-pages pdfp-grid"');
for(const p of readable){assert.ok(open.includes(`src="${p.image}" width="${p.width}"`),'page '+p.n+' shown full size');assert.ok(!grid.includes(p.image),'page '+p.n+' not in the blurred grid');}

// Blurred in the file: each later page is a PNG at most 48 px wide (one pixel is wider than a line of 10 pt text).
for(const p of m.pages.filter(p=>!p.readable)){
 assert.match(p.image,/\.png$/);const b=await readFile('public'+p.image);
 assert.equal(b.subarray(1,4).toString(),'PNG','page '+p.n+' is a PNG');
 const w=b.readUInt32BE(16),h=b.readUInt32BE(20);
 assert.ok(w<=48&&h<=64,`page ${p.n} image ${w}x${h} px could hold readable text`);
 assert.ok(!html.includes(`src="${p.image}" width="1224"`),'no full-size later page');
}
for(const p of readable)await stat('public'+p.image);

// No PDF anywhere public, and no 10+ word run of a blurred page in any served text file.
async function walk(d){const out=[];for(const e of await readdir(d,{withFileTypes:true})){const f=join(d,e.name);if(e.isDirectory())out.push(...await walk(f));else out.push(f);}return out;}
const files=await walk('public');
assert.deepEqual(files.filter(f=>/\.pdf$/i.test(f)),[],'no PDF is served');
assert.ok(m.probes.length>=500,'probes cover the blurred pages');
let scanned=0;for(const f of files.filter(f=>/\.(html|js|css|json|txt|xml|md|svg)$/i.test(f))){const found=leaks(await readFile(f,'utf8'),m.probes);scanned++;assert.deepEqual(found,[],`${f} serves blurred-page text`);}
assert.ok(scanned>=100,'scanned the built site');
// The probe check itself catches a copied run and ignores text shared with readable pages.
{const later='The reviewer reconciles every flagged row against the approved inspection record before the manager decides.';const probes=probeHashes([later],'cover text only');
 assert.ok(leaks('<p>'+later+'</p>',probes).length>0,'a copied run is caught');assert.equal(leaks('<p>cover text only</p>',probes).length,0);
 assert.equal(probeHashes([later],later).length,0,'runs shown on readable pages are not probes');assert.ok(runs(later).length>3);}

// Her ruling (6 Dec 2026): do not link a whole page-by-page Blueprint from the public previews index or Blueprint page;
// /sample-blueprint is the main preview landing page.
for(const page of ['public/sample-blueprint.html','public/ai-opportunity-assessment.html'])assert.ok(!(await readFile(page,'utf8')).includes('href="/sample-blueprint-manufacturing"'),page+' does not link the whole-Blueprint sample');
console.log(`SAMPLE_PREVIEW_PASS ${m.page_count} pages, ${readable.length} readable, ${m.page_count-readable.length} blurred at the file, ${scanned} public files clean`);
