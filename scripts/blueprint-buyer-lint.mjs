// Free automated Buyer PDF + Handoff linter: catches every deterministic buyer-bar defect locally for $0.00 before spending on a paid round.
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

function pdfText(pdfPath){
 try{return execFileSync('pdftotext',[pdfPath,'-'],{encoding:'utf8',maxBuffer:20*1024*1024});}
 catch{
  // Fallback: extract printable ASCII/latin1 text from PDF stream if pdftotext unavailable
  const raw=readFileSync(pdfPath,'latin1');
  return [...raw.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)].map(m=>m[1].replace(/\\([()\\])/g,'$1')).join(' ');
 }
}

export function lintBlueprintDir(dir,{expectNamedCover=true}={}){
 const pdfPath=join(dir,'blueprint.pdf'),handoffPath=join(dir,'handoff.txt');
 const errs=[];
 if(!existsSync(pdfPath))return ['MISSING blueprint.pdf'];
 if(!existsSync(handoffPath))return ['MISSING handoff.txt'];
 const pdf=pdfText(pdfPath);
 const handoff=readFileSync(handoffPath,'utf8');

 // 1. Zero pilcrows in PDF or handoff
 if(/¶|\xb6/.test(pdf))errs.push('PDF contains literal pilcrow (¶)');
 if(/¶/.test(handoff))errs.push('Handoff contains literal pilcrow (¶)');

 // 2. Zero leaked internal section names or pipeline jargon in PDF
 const banned=[
  [/\bTechnology alternatives\b/,'PDF leaks internal heading "Technology alternatives"'],
  [/\bImplementation options\b/,'PDF leaks internal heading "Implementation options"'],
  [/not in the supplied evidence|not on a supplied list/i,'PDF leaks pipeline jargon ("not in the supplied evidence/list")'],
  [/held as evidence source\b/i,'PDF leaks pipeline jargon ("held as evidence source")'],
  [/Finished work,\s*page 4\b/i,'PDF has hardcoded "Finished work, page 4" pointer'],
  [/Separate venture scenarios are unavailable in this mode/i,'PDF has contradictory multi-venture disclaimer']
 ];
 for(const [rx,msg] of banned)if(rx.test(pdf))errs.push(msg);

 // 3. Named cover check
 if(expectNamedCover&&/PREPARED FOR\s+Your organization/i.test(pdf))errs.push('PDF cover falls back to generic "Your organization"');

 // 4. Appendix "not cited in the text" false label when sources ARE cited
 if(/\bsource\s+[123]\b/i.test(pdf)&&/Checked for this Blueprint;\s*not cited in the text/i.test(pdf)){
  errs.push('PDF Appendix says "not cited in the text" even though sources are cited');
 }

 // 5. Handoff checks: no double periods, has READY-MADE SETUP FILES blocks, no all-zero SHA
 if(/\.\.\s+Revisit when:/i.test(handoff))errs.push('Handoff has double period (".. Revisit when:")');
 if(!/READY-MADE SETUP FILES/i.test(handoff)||!/CLAUDE\.md/i.test(handoff)||!/AGENTS\.md/i.test(handoff)){
  errs.push('Handoff missing READY-MADE SETUP FILES blocks');
 }
 if(/0{64}/.test(handoff)||/0{64}/.test(pdf))errs.push('All-zero SHA-256 fingerprint');

 return errs;
}

if(process.argv[1]&&process.argv[1].endsWith('blueprint-buyer-lint.mjs')){
 const dirs=process.argv.slice(2);
 if(!dirs.length){console.error('Usage: node scripts/blueprint-buyer-lint.mjs <dir1> [dir2 ...]');process.exit(2);}
 let failed=0;
 for(const d of dirs){
  const errs=lintBlueprintDir(d);
  console.log((errs.length?'FAIL':'PASS'),d,errs.length?'\n  - '+errs.join('\n  - '):'');
  if(errs.length)failed++;
 }
 process.exit(failed?1:0);
}
