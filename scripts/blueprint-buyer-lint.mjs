// Free automated Buyer PDF + Handoff linter: catches every deterministic buyer-bar defect locally for $0.00 before spending on a paid round.
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

import {buyerFamily} from '../server/assessment-structure.mjs';

function pdfText(pdfPath){
 try{return execFileSync('pdftotext',[pdfPath,'-'],{encoding:'utf8',maxBuffer:20*1024*1024});}
 catch{
  // Fallback: extract printable ASCII/latin1 text from PDF stream if pdftotext unavailable
  const raw=readFileSync(pdfPath,'latin1');
  return [...raw.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)].map(m=>m[1].replace(/\\([()\\])/g,'$1')).join(' ');
 }
}

export function lintBlueprintDir(dir,opts={}){
 const pdfPath=join(dir,'blueprint.pdf'),handoffPath=join(dir,'handoff.txt');
 if(!existsSync(pdfPath))return ['MISSING blueprint.pdf'];
 if(!existsSync(handoffPath))return ['MISSING handoff.txt'];
 return lintBlueprintText(pdfText(pdfPath),readFileSync(handoffPath,'utf8'),opts);
}
// pdf: the text a buyer reads (a printed PDF's text, or both volumes' text from their HTML, scripts/volume-text.mjs).
export function lintBlueprintText(pdf,handoff,{expectNamedCover=true,family=null,answers=null}={}){
 const errs=[];
 const resolvedFamily=family||(answers?buyerFamily(answers):null);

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

 // 6. Family-specific P2 checks
 if(resolvedFamily==='personal'){
  // Her ruling 27 Dec 2026 ("no everyone sees it you never know who needs it"): the household sees the one offer too, once,
  // in plain words. It is never left out, never repeated, and never worded as a business "installation".
  if((pdf.match(/\$10,000/g)||[]).length!==1)errs.push('Personal PDF must carry the $10,000 build-it-with-you offer exactly once');
  if(/30-day installation/i.test(pdf))errs.push('Personal PDF says "30-day installation"');
  if(/\b(?:KPIs?|SLAs?|stakeholders?|vendor management|EBITDA|headcount|staff time|hourly wage)\b/i.test(pdf))errs.push('Personal PDF contains corporate jargon');
  if(/What those hours are worth|At your hourly value|To cover the \$1,500 Blueprint fee/i.test(pdf)||/\bPAYBACK\b/.test(pdf))errs.push('Personal PDF monetizes personal hours or shows Payback');
  if(/outside your organization/i.test(pdf))errs.push('Personal PDF cover says "outside your organization" instead of "outside your household"');
  if(/YOUR SETUP\s*[—–-]\s*BUSINESS FACTS/i.test(handoff))errs.push('Personal handoff says "YOUR SETUP — BUSINESS FACTS"');
  if(!/YOUR SETUP\s*[—–-]\s*PERSONAL FACTS/i.test(handoff))errs.push('Personal handoff missing "YOUR SETUP — PERSONAL FACTS"');
 }
 if(resolvedFamily==='combined'){
  if(!/PERSONAL VS\.?\s*BUSINESS FIREWALL/i.test(pdf))errs.push('Combined PDF missing "PERSONAL VS. BUSINESS FIREWALL"');
 }
 if(resolvedFamily==='pe'){
  if(/\b(?:limited partners?|carried interest|fund IRR|capital calls?|vintage year)\b/i.test(pdf+'\n'+handoff))errs.push('PE deliverable leaks LP/fund terms');
  if(!/100-DAY PORTFOLIO COMPANY PLAN/i.test(pdf))errs.push('PE PDF missing "100-DAY PORTFOLIO COMPANY PLAN"');
 }
 if(resolvedFamily==='champion'){
  for(const [rx,label] of [[/PITCH TO YOUR SPONSOR/i,'PITCH TO YOUR SPONSOR'],[/TWO-WEEK ZERO-BUDGET PROOF PILOT/i,'TWO-WEEK ZERO-BUDGET PROOF PILOT'],[/IT\s*&\s*SECURITY PRE-CHECK/i,'IT & SECURITY PRE-CHECK']]){
   if(!rx.test(pdf))errs.push(`Champion PDF missing "${label}"`);
  }
 }
 if(resolvedFamily==='division'){
  for(const [rx,label] of [[/CROSS-UNIT LIGHTHOUSE SEQUENCING/i,'CROSS-UNIT LIGHTHOUSE SEQUENCING'],[/EXECUTIVE SPONSOR MEMO/i,'EXECUTIVE SPONSOR MEMO'],[/DEPARTMENT HEAD ALIGNMENT BRIEF/i,'DEPARTMENT HEAD ALIGNMENT BRIEF']]){
   if(!rx.test(pdf))errs.push(`Division PDF missing "${label}"`);
  }
 }
 if(resolvedFamily==='technology'){
  for(const [rx,label] of [[/HOW TO TEST IT/i,'HOW TO TEST IT'],[/COST PER RUN, WORKED OUT/i,'COST PER RUN, WORKED OUT'],[/HOW IT FLOWS/i,'HOW IT FLOWS'],[/SECURITY\s*&\s*ARCHITECTURE GATE CHECKLIST/i,'SECURITY & ARCHITECTURE GATE CHECKLIST']]){
   if(!rx.test(pdf))errs.push(`Technology PDF missing "${label}"`);
  }
  for(const [rx,label] of [[/\bSSO\b/,'SSO'],[/\bRBAC\b/,'RBAC'],[/\bresidency\b/i,'residency'],[/\baudit\b/i,'audit log'],[/\brollback\b/i,'rollback']]){
   if(!rx.test(pdf))errs.push(`Technology PDF missing "${label}" coverage`);
  }
  if(/\bwhat is an llm\b/i.test(pdf))errs.push('Technology PDF contains generic "what is an LLM" fluff');
 }

 // 7. Esther Dyson agent_preferences wiring in handoff when supplied
 if(typeof answers?.agent_preferences==='string'&&answers.agent_preferences.trim()){
  const pref=answers.agent_preferences.trim();
  const frag=pref.slice(0,Math.min(28,pref.length));
  if(!/Tools vs\. agents and existing personas/i.test(handoff)||!handoff.includes(frag)){
   errs.push('Handoff missing supplied agent_preferences');
  }
 }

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
