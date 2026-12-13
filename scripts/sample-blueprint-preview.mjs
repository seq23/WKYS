#!/usr/bin/env node
// Builds the public page-by-page preview of a fictional TEST Blueprint (/sample-blueprint-manufacturing) from the two
// volumes of the frozen design (design decision 7; audit 5 item 1): a free run's TEST Blueprint (scripts/free-run-v7.mjs,
// status pass) re-rendered with today's template through the render Worker's own request handling
// (scripts/replay/local-render.mjs). Run locally (needs poppler's pdftoppm/pdftotext and cwebp):
//   node scripts/sample-blueprint-preview.mjs <free-run buyer dir> [--pdf <dir to keep both full PDFs, never the repo>]
// Writes, and the repo commits:
//   assets/sample-blueprint-manufacturing/blueprint-NN.webp  the Blueprint's first read (pages 1-6), readable
//   assets/sample-blueprint-manufacturing/<vol>-NN.png       every other page of both volumes at 40 px wide: under one
//                                                           pixel per letter, so the words are gone from the file itself
//   data/sample-blueprint-manufacturing.json                 page list, readable-page text and probe hashes of the
//                                                           blurred pages' word runs (scripts/sample-preview-test.mjs)
// The full PDFs and the blurred pages' text never enter the repo or public/.
import {readFileSync,writeFileSync,mkdirSync,rmSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {LINES} from '../server/line-sets.mjs';
import {intakeAnswers} from './free-run-v7.mjs';
import {localRender} from './replay/local-render.mjs';
import {probeHashes} from './sample-preview-probes.mjs';

const argv=process.argv.slice(2),dir=argv[0],pdfOut=argv.includes('--pdf')?argv[argv.indexOf('--pdf')+1]:null;
if(!dir||dir.startsWith('--'))throw Error('usage: node scripts/sample-blueprint-preview.mjs <free-run buyer dir> [--pdf <dir>]');
const slug='sample-blueprint-manufacturing',assetDir=`assets/${slug}`,BLUR_WIDTH=40,FIRST_READ=6;
// The fictional company as the page names it (the TEST intake's own company is invented; the page says so plainly).
const SAMPLE_OF='packaging manufacturer',PREPARED_FOR='a fictional packaging manufacturer (sample)';
const result=JSON.parse(readFileSync(join(dir,'result.json'),'utf8'));
if(result.status!=='pass')throw Error(`SAMPLE_NOT_PASSED: ${result.buyer} is ${result.status}; only a Blueprint that passed every check is shown`);
const jsonFile=result.files.find(f=>f.format==='json')?.name;
if(!jsonFile)throw Error('SAMPLE_NO_DATA: the free run saved no Blueprint data (json) for '+result.buyer);
// preview:true prints "assigned at publication" for the Blueprint ID: a sample has no order behind it.
const data={...JSON.parse(readFileSync(join(dir,jsonFile),'utf8')),preview:true},answers=intakeAnswers(result.buyer);
const vols=blueprintVolumes(data,{answers,preparedFor:PREPARED_FOR}),render=localRender();
const tmp=mkdtempSync(join(tmpdir(),'wkys-sample-'));
rmSync(assetDir,{recursive:true,force:true});mkdirSync(assetDir,{recursive:true});
const list=[],blurredText=[],readableText=[];
try{
 for(const volume of ['blueprint','workbook']){
  const res=await render.fetch('https://blueprint-render.internal/pdf',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({html:vols[volume].html,bookmarks:vols[volume].outline.length})});
  if(!res.ok)throw Error(`SAMPLE_RENDER_REFUSED ${volume} ${res.status} ${await res.text()}`);
  const pdfPath=join(tmp,volume+'.pdf');writeFileSync(pdfPath,Buffer.from(await res.arrayBuffer()));
  if(pdfOut){mkdirSync(pdfOut,{recursive:true});writeFileSync(join(pdfOut,volume+'.pdf'),readFileSync(pdfPath),{mode:0o600});}
  const count=+/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo',[pdfPath],{encoding:'utf8'}))[1];
  const titles=vols[volume].outline.filter(o=>o.kind==='section').map(o=>o.title);
  let last='';
  for(let n=1;n<=count;n++){
   const text=execFileSync('pdftotext',['-f',String(n),'-l',String(n),'-layout',pdfPath,'-'],{encoding:'utf8'});
   const lines=text.split('\n').map(l=>l.trim().replace(/\s{2,}/g,'  ')).filter(Boolean);
   // A page's title: the first section title it opens with (its first lines), else the section it continues.
   const head=lines.slice(0,4).join(' ');const title=n===1?'Cover':titles.find(t=>head.includes(t))||(n===2?'Contents':last);last=title;
   const p={volume,n,title,readable:volume==='blueprint'&&n<=FIRST_READ},name=`${volume}-${String(n).padStart(2,'0')}`;
   if(p.readable){const base=join(tmp,name);
    execFileSync('pdftoppm',['-png','-singlefile','-scale-to-x','1224','-scale-to-y','-1','-f',String(n),'-l',String(n),pdfPath,base]);
    execFileSync('cwebp',['-quiet','-lossless',base+'.png','-o',join(assetDir,name+'.webp')]);
    Object.assign(p,{image:`/${assetDir}/${name}.webp`,width:1224,height:1584,text:lines.filter(l=>!/^(READ|PLAN|DO)?\s*\d+$/.test(l))});readableText.push(text);}
   else{execFileSync('pdftoppm',['-png','-singlefile','-scale-to-x',String(BLUR_WIDTH),'-scale-to-y','-1','-f',String(n),'-l',String(n),pdfPath,join(assetDir,name)]);
    Object.assign(p,{image:`/${assetDir}/${name}.png`,width:BLUR_WIDTH,height:Math.round(BLUR_WIDTH*792/612)});blurredText.push(text);}
   list.push(p);
  }
 }
}finally{rmSync(tmp,{recursive:true,force:true});}
// Runs already public by design are no probe: the readable pages, the served workspace script and every pinned line
// (notices, safety and money lines print on many public pages word for word).
const publicText=[...readableText,readFileSync('assets/blueprint-view.js','utf8'),...LINES.map(l=>l.text)].join(' ');
const manifest={slug,path:'/'+slug,sample_of:SAMPLE_OF,generated_from:`fictional TEST Blueprint (${result.buyer} intake), free run ${data.published_at?.slice(0,10)||''}, two volumes`,
 page_count:list.length,volumes:{blueprint:list.filter(p=>p.volume==='blueprint').length,workbook:list.filter(p=>p.volume==='workbook').length},
 blur_width:BLUR_WIDTH,pages:list,probes:probeHashes(blurredText,publicText)};
writeFileSync(`data/${slug}.json`,JSON.stringify(manifest,null,1)+'\n');
// The live-parity gate lists every served file by name.
const parity=JSON.parse(readFileSync('data/live-parity.json','utf8'));const why=`Fictional sample Blueprint preview, two volumes page by page (frozen design decision 7); generated by scripts/sample-blueprint-preview.mjs.`;
parity.allowNew=[...parity.allowNew.filter(a=>!a.path.startsWith('/'+assetDir+'/')&&a.path!=='/'+slug),{path:'/'+slug,why},...list.map(p=>({path:p.image,why}))];
writeFileSync('data/live-parity.json',JSON.stringify(parity,null,2)+'\n');
console.log(`SAMPLE_PREVIEW ${manifest.volumes.blueprint}+${manifest.volumes.workbook} pages, ${list.filter(p=>p.readable).length} readable, ${manifest.probes.length} probes`);
