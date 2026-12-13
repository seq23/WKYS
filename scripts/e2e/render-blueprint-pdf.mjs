#!/usr/bin/env node
// Renders the Blueprint volume as blueprint-<id>.pdf (and the Workbook as blueprint-<id>-workbook.pdf) beside each
// blueprint-<id>.md of a paid TEST run folder, through the real download route (exportResponse, the two volumes printed
// by the local stand-in of the render Worker, scripts/replay/local-render.mjs) with the run's own TEST profile answers
// (payment-<id>.json profileId), so the read gate's BUYER READ line is written from the volume a buyer would get; the AI
// handoff (.txt, with its setup files) is written beside it. No network, no paid call. TEST runs only, never a client's.
// Usage: node scripts/e2e/render-blueprint-pdf.mjs <run dir> [...]
import {readdirSync,readFileSync,writeFileSync,existsSync,copyFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {renderLLMHandoff} from '../../server/assessment-llm-handoff.mjs';
import {join,dirname} from 'node:path';
import {exportResponse} from '../../server/assessment-exports.mjs';
import {profileAnswers,profileById} from '../activation/p0-quality-profiles.mjs';
import {localRender} from '../replay/local-render.mjs';
import {pdfPageCount} from './read-gate.mjs';
const dirs=process.argv.slice(2);if(!dirs.length){console.error('usage: render-blueprint-pdf.mjs <run dir> [...]');process.exit(2);}
const render=localRender();
let made=0;
for(const dir of dirs)for(const f of readdirSync(dir).filter(f=>/^blueprint-.*\.md$/.test(f))){
 const id=f.slice(10,-3),receipt=join(dir,`payment-${id}.json`);
 if(!existsSync(receipt)){console.error(`NAMED STOP NO_RECEIPT: ${receipt} missing; cannot know the TEST profile`);process.exit(2);}
 const r=JSON.parse(readFileSync(receipt,'utf8')),answers=profileAnswers(profileById(r.profileId));
 // A finished paid run saved the real downloads in .wkys-acceptance/quality-<id>: use those, never a re-render from the
 // report text, which loses the structure (6 Dec 2026: a re-render overwrote a run's real PDF).
 const q=join(dirname(fileURLToPath(import.meta.url)),'../../.wkys-acceptance','quality-'+id);
 if(existsSync(join(q,'blueprint.json'))&&existsSync(join(q,'blueprint.pdf'))){const data=JSON.parse(readFileSync(join(q,'blueprint.json'),'utf8'));copyFileSync(join(q,'blueprint.pdf'),join(dir,`blueprint-${id}.pdf`));
  writeFileSync(join(dir,`blueprint-${id}-handoff.txt`),renderLLMHandoff(data,answers,{setupFiles:true}),{mode:0o600});made++;console.log(`blueprint-${id}.pdf: ${pdfPageCount(readFileSync(join(dir,`blueprint-${id}.pdf`)))} pages (the run's own download) + handoff`);continue;}
 const pub={report:readFileSync(join(dir,f),'utf8'),published_at:r.finishedAt||r.startedAt,proposal:''};
 let pages;
 try{
  for(const [format,name] of [['blueprint-pdf',`blueprint-${id}.pdf`],['workbook-pdf',`blueprint-${id}-workbook.pdf`]]){
   const pdf=Buffer.from(await (await exportResponse(pub,answers,format,{render})).arrayBuffer());writeFileSync(join(dir,name),pdf,{mode:0o600});
   if(format==='blueprint-pdf')pages=pdfPageCount(pdf);
  }
 }catch(e){console.error(`NAMED STOP EXPORT_FAILED ${f}: ${e.status||''} ${String(e.message||e).slice(0,200)}`);process.exit(2);}
 made++;
 // The buyer's own-AI handoff with its setup files, exactly as downloaded. A report that no longer parses as structured
 // (an older money block) has no handoff: said, never silent.
 const h=await exportResponse(pub,answers,'llm-handoff').catch(e=>({status:e.status||500}));
 if(h.status===200)writeFileSync(join(dir,`blueprint-${id}-handoff.txt`),await h.text(),{mode:0o600});else console.error(`NO HANDOFF for ${f}: ${h.status}`);
 console.log(`blueprint-${id}.pdf: ${pages} pages (+ the Workbook)`);
}
if(!made){console.error('NAMED STOP NO_BLUEPRINT: no blueprint-*.md in '+dirs.join(' '));process.exit(2);}
