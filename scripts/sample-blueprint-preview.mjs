#!/usr/bin/env node
// Builds the public page-by-page preview of a fictional TEST Blueprint (/sample-blueprint-manufacturing) from the
// rendered PDF, through the real export path. Run locally (needs poppler's pdftoppm/pdftotext and cwebp):
//   node scripts/sample-blueprint-preview.mjs <TEST run dir with blueprint-*.md> [--pdf <where to save the full PDF>]
// Writes, and the repo commits:
//   assets/sample-blueprint-manufacturing/page-NN.webp  readable pages (cover, contents, summary, first step, top opportunity)
//   assets/sample-blueprint-manufacturing/page-NN.png   every other page at 40 px wide: under one pixel per letter, so
//                                                      the words are gone from the file itself, not hidden by CSS
//   data/sample-blueprint-manufacturing.json            page list, titles, readable-page text and probe hashes of the
//                                                      later pages' word runs (scripts/sample-preview-test.mjs)
// The full PDF and the later pages' text never enter the repo or public/.
import {readFileSync,readdirSync,writeFileSync,mkdirSync,rmSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {exportResponse,publicationExport} from '../server/assessment-exports.mjs';
import {renderFinancialModel} from '../server/assessment-financial.mjs';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';
import {pdfPages} from './pdf-read.mjs';
import {probeHashes} from './sample-preview-probes.mjs';

const dir=process.argv[2];const pdfOut=process.argv.includes('--pdf')?process.argv[process.argv.indexOf('--pdf')+1]:null;
if(!dir)throw Error('usage: node scripts/sample-blueprint-preview.mjs <TEST run dir> [--pdf out.pdf]');
const slug='sample-blueprint-manufacturing',assetDir=`assets/${slug}`,BLUR_WIDTH=40;
const answers=profileAnswers(profileById('manufacturing-operations'));
// The money block is server-owned text rendered from the intake. A stored TEST report written before a wording change
// to that block no longer matches it and would export as plain text (no figures, no handoff), so the sample shows the
// block as the server renders it today. It must still export as a structured Blueprint, or nothing is written.
const stored=readFileSync(join(dir,readdirSync(dir).find(f=>/^blueprint-.*\.md$/.test(f))),'utf8');
const report=stored.replace(/^Financial scenarios\n--- SPRY FINANCIAL MODEL v1 ---\n[\s\S]*?\n--- END SPRY FINANCIAL MODEL ---$/m,()=>renderFinancialModel(answers));
const format=(await publicationExport({report,published_at:'2026-12-05T15:00:00Z',proposal:''},answers)).format;
if(format==='legacy_text')throw Error('SAMPLE_NOT_STRUCTURED: the TEST report no longer exports as a structured Blueprint');
const r=await exportResponse({report,published_at:'2026-12-05T15:00:00Z',proposal:''},answers,'pdf',{preparedFor:'A fictional 420-person manufacturer',sampleLabel:'Fictional sample'});
if(r.status!==200)throw Error('export failed '+r.status);
const pdf=Buffer.from(await r.arrayBuffer());
const tmp=mkdtempSync(join(tmpdir(),'wkys-sample-'));const pdfPath=join(tmp,'sample.pdf');writeFileSync(pdfPath,pdf);
if(pdfOut)writeFileSync(pdfOut,pdf);
const pages=pdfPages(pdf),label='SPRY AI BLUEPRINT · FICTIONAL SAMPLE';
// The public sample never shows a page with only a few lines on it (the cover aside).
pages.forEach((items,i)=>{const n=items.slice(0,items.lastIndexOf(label)).length;if(i>0&&n<6)throw Error(`SAMPLE_SHORT_PAGE: page ${i+1} holds ${n} lines`);});
const titleOf=(items,i)=>{if(i===0)return 'Cover';const at=items.indexOf(label);const t=items[at+1];return t&&!/^Private  ·/.test(t)?t:(i===1?'Contents':'');};
let lastTitle='';const list=pages.map((items,i)=>{const t=titleOf(items,i)||lastTitle;lastTitle=t;return {n:i+1,title:t};});
// Readable: cover, contents, the executive summary and first step, the page where the top opportunity opens, and the
// closing "What happens next" page (the same terms the site states: hello@, the installation credit, the optional call).
const topOpportunity=list.find(p=>p.title==='Prioritized opportunities')?.n;
for(const p of list)p.readable=p.n<=2||['Executive summary','Your first step this week','What happens next'].includes(p.title)||p.n===topOpportunity;
rmSync(assetDir,{recursive:true,force:true});mkdirSync(assetDir,{recursive:true});
const text=n=>execFileSync('pdftotext',['-f',String(n),'-l',String(n),'-layout',pdfPath,'-'],{encoding:'utf8'});
for(const p of list){
 const base=join(tmp,'p'+p.n),name=`page-${String(p.n).padStart(2,'0')}`;
 if(p.readable){execFileSync('pdftoppm',['-png','-singlefile','-scale-to-x','1224','-scale-to-y','-1','-f',String(p.n),'-l',String(p.n),pdfPath,base]);execFileSync('cwebp',['-quiet','-lossless',base+'.png','-o',join(assetDir,name+'.webp')]);p.image=`/${assetDir}/${name}.webp`;p.width=1224;p.height=1584;
  p.text=text(p.n).split('\n').map(l=>l.trim().replace(/\s{2,}/g,'  ')).filter(Boolean).filter(l=>!/^SPRY AI BLUEPRINT|^Private\s+·|^Page \d+ of \d+$/.test(l));}
 else{execFileSync('pdftoppm',['-png','-singlefile','-scale-to-x',String(BLUR_WIDTH),'-scale-to-y','-1','-f',String(p.n),'-l',String(p.n),pdfPath,join(assetDir,name)]);p.image=`/${assetDir}/${name}.png`;p.width=BLUR_WIDTH;p.height=Math.round(BLUR_WIDTH*792/612);}
}
const readableText=list.filter(p=>p.readable).map(p=>pages[p.n-1].join(' ')).join(' ');
// Fixed wording the served workspace script already carries (the Sources note) is public anyway, so it is no probe.
const laterText=list.filter(p=>!p.readable).map(p=>pages[p.n-1].join(' '));
const manifest={slug,path:'/'+slug,generated_from:'fictional TEST Blueprint (manufacturing-operations profile), 5 Dec 2026',page_count:pages.length,blur_width:BLUR_WIDTH,pages:list,probes:probeHashes(laterText,readableText+' '+readFileSync('assets/blueprint-view.js','utf8'))};
writeFileSync(`data/${slug}.json`,JSON.stringify(manifest,null,1)+'\n');
// The live-parity gate lists every new served file by name.
const parity=JSON.parse(readFileSync('data/live-parity.json','utf8'));const why=`Fictional sample Blueprint preview, page by page (her ask 5 Dec 2026: "build the blurred preview from it"); generated by scripts/sample-blueprint-preview.mjs.`;
parity.allowNew=[...parity.allowNew.filter(a=>!a.path.startsWith('/'+assetDir+'/')&&a.path!=='/'+slug),{path:'/'+slug,why},...list.map(p=>({path:p.image,why}))];
writeFileSync('data/live-parity.json',JSON.stringify(parity,null,2)+'\n');
rmSync(tmp,{recursive:true,force:true});
console.log(`SAMPLE_PREVIEW ${pages.length} pages, ${list.filter(p=>p.readable).length} readable (${list.filter(p=>p.readable).map(p=>p.n).join(',')}), ${manifest.probes.length} probes`);
