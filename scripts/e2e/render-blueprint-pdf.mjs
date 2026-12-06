#!/usr/bin/env node
// Renders blueprint-<id>.pdf beside each blueprint-<id>.md of a paid TEST run folder, through the real export path
// with the run's own TEST profile answers (payment-<id>.json profileId), so the read gate's BUYER READ line is
// written from the PDF a buyer would get; the AI handoff (.txt, with its setup files) is written beside it. No network, no paid call.
// Usage: node scripts/e2e/render-blueprint-pdf.mjs <run dir> [...]
import {readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {exportResponse} from '../../server/assessment-exports.mjs';
import {profileAnswers,profileById} from '../activation/p0-quality-profiles.mjs';
import {pdfPageCount} from './read-gate.mjs';
const dirs=process.argv.slice(2);if(!dirs.length){console.error('usage: render-blueprint-pdf.mjs <run dir> [...]');process.exit(2);}
let made=0;
for(const dir of dirs)for(const f of readdirSync(dir).filter(f=>/^blueprint-.*\.md$/.test(f))){
 const id=f.slice(10,-3),receipt=join(dir,`payment-${id}.json`);
 if(!existsSync(receipt)){console.error(`NAMED STOP NO_RECEIPT: ${receipt} missing; cannot know the TEST profile`);process.exit(2);}
 const r=JSON.parse(readFileSync(receipt,'utf8')),answers=profileAnswers(profileById(r.profileId));
 const res=await exportResponse({report:readFileSync(join(dir,f),'utf8'),published_at:r.finishedAt||r.startedAt,proposal:''},answers,'pdf');
 if(res.status!==200){console.error(`NAMED STOP EXPORT_FAILED ${f}: ${res.status}`);process.exit(2);}
 const pdf=Buffer.from(await res.arrayBuffer());writeFileSync(join(dir,`blueprint-${id}.pdf`),pdf,{mode:0o600});made++;
 // The buyer's own-AI handoff with its setup files, exactly as downloaded, for the reader who pastes it into their AI.
 // A report that no longer parses as structured (an older money block) has no handoff: said, never silent.
 const h=await exportResponse({report:readFileSync(join(dir,f),'utf8'),published_at:r.finishedAt||r.startedAt,proposal:''},answers,'llm-handoff').catch(e=>({status:e.status||500}));
 if(h.status===200)writeFileSync(join(dir,`blueprint-${id}-handoff.txt`),await h.text(),{mode:0o600});else console.error(`NO HANDOFF for ${f}: ${h.status}`);
 console.log(`blueprint-${id}.pdf: ${pdfPageCount(pdf)} pages`);
}
if(!made){console.error('NAMED STOP NO_BLUEPRINT: no blueprint-*.md in '+dirs.join(' '));process.exit(2);}
