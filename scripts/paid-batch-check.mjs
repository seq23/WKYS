#!/usr/bin/env node
// Did a paid TEST batch write a complete Blueprint for every buyer type? Read from what the runs left on disk, never from
// a line someone typed (nightly check on PR 87, 14 Dec 2026: the old check counted "PAID BATCH PASS" lines in a task sheet).
// A buyer passes only when its latest result file (payment-<run>.json, written by scripts/p0-local-payment-acceptance.mjs)
// says the paid run passed AND its output files are there, whole, and the ones the result recorded:
//   the buyer's own intake; the report, its hash the published one, admitted again by the publication checks; the workbook
//   and the kit, readable; the independent review that passed that exact report.
// Everything else is HELD with its reason; a buyer with no result is MISSING. One build for the whole batch.
// Reads only: no network, no model, no key.
//   node scripts/paid-batch-check.mjs <batch folder> [--source <sha256 of the build that was tested>]
// Exit 0: all buyer types passed. Exit 1: a buyer is held or missing, or the builds differ. Exit 2: no result at all.
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import {ACCEPTANCE_EXPORTS} from './activation/p0-quality-rubric.mjs';
import {profileAnswers,releaseProfiles} from './activation/p0-quality-profiles.mjs';
import {readStoredZip} from './activation/p1-decision-artifacts.mjs';
import {projectEvidence} from '../server/assessment-research.mjs';
import {publicationDetails} from '../server/assessment-qa.mjs';
import {parseReview} from '../server/assessment-review.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex'),hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const held=why=>{throw Object.assign(Error(why),{held:true});};
const INDEPENDENT=new Set(['draft_review','repair_review']);
function bytes(dir,name,expected){
 let b;try{if(!lstatSync(join(dir,name)).isFile())throw 0;b=readFileSync(join(dir,name));}catch{held(name+' is missing');}
 if(!b.length)held(name+' is empty');
 if(!hex(expected)||sha(b)!==expected)held(name+' is not the file the result recorded (cut off or changed)');
 return b;
}
// The reason this run is not a pass, or null. r: the parsed result file; dir: the folder it lies in.
export function runProblem(r,dir){
 try{
  if(r.state!=='passed'||r.generation!=='passed')held(`run ${r.state||'has no state'}`+(r.failure?`: ${r.failure.phase||'?'}: ${String(r.failure.message||r.failure.type||'no reason recorded').replace(/\s+/g,' ').slice(0,300)}`:''));
  if(r.aiMode!=='live_paid')held(`AI mode is ${r.aiMode||'not recorded'}, not a paid run`);
  const profile=releaseProfiles.find(p=>p.id===r.profileId),a=r.qualityArtifacts||{},out=join(dir,'quality-'+r.runId);
  const read=(name,expected)=>{const b=bytes(out,name,expected);try{return JSON.parse(b);}catch{held(name+' is not readable JSON');}};
  const answers=read('intake.json',a.intakeSha256);
  if(!isDeepStrictEqual(answers,profileAnswers(profile)))held('intake.json is not this buyer type\'s intake');
  const sources=read('research.json',a.researchSha256),reviews=read('reviews.json',a.reviewsSha256);read('usage.json',a.usageSha256);
  const files=Object.fromEntries(ACCEPTANCE_EXPORTS.map(([format,name])=>[format,bytes(out,name,a.exports?.[format]?.sha256)]));
  for(const [format,name] of ACCEPTANCE_EXPORTS)if(format!=='json'){let parts=0;try{parts=readStoredZip(files[format]).size;}catch{}if(!parts)held(name+' does not open');}
  let doc;try{doc=JSON.parse(files.json);}catch{held('blueprint.json is not readable JSON');}
  if(typeof doc.report!=='string'||!doc.report||sha(doc.report)!==doc.report_sha256)held('the report does not match its own hash');
  if(!(r.steps||[]).some(s=>s?.status==='passed'&&s.report_hash===doc.report_sha256))held('the report is not the one the run published');
  try{publicationDetails(doc.report,answers,projectEvidence(sources));}catch(e){held('the report is refused by the publication checks: '+String(e.message).slice(0,200));}
  const passed=v=>{try{return parseReview(JSON.stringify(v.verdict)).verdict==='pass';}catch{return false;}};
  if(!Array.isArray(reviews)||!reviews.some(v=>INDEPENDENT.has(v?.purpose)&&v.report_sha256===doc.report_sha256&&passed(v)))held('no independent review passed this exact report');
  return null;
 }catch(e){return e.held?e.message:'result could not be checked: '+String(e.message).slice(0,200);}
}
// Every result file in the batch folder or one folder down, newest run last. An unreadable one is kept, with no buyer.
export function results(root){
 const dirs=[root,...readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>join(root,d.name))],out=[];
 for(const dir of dirs)for(const n of readdirSync(dir).filter(n=>/^payment-[a-f0-9]{24}\.json$/.test(n))){
  let r=null;try{r=JSON.parse(readFileSync(join(dir,n)));}catch{}
  out.push({file:join(dir,n),dir,r:r&&typeof r==='object'?r:null});}
 return out.sort((a,b)=>String(a.r?.startedAt||'').localeCompare(String(b.r?.startedAt||'')));
}
export function checkBatch(root,{source=null}={}){
 let all;try{all=results(root);}catch{return {exit:2,lines:['NO RESULTS: the batch folder cannot be read'],passed:0};}
 if(!all.length)return {exit:2,lines:['NO RESULTS: no paid run left a result file here'],passed:0};
 const lines=[],broken=all.filter(x=>!x.r),builds=new Set();let passed=0;
 for(const {id} of releaseProfiles){
  const mine=all.filter(x=>x.r?.profileId===id),last=mine.at(-1);
  if(!last){lines.push(`MISSING ${id}: no result`);continue;}
  builds.add(last.r.sourceSha256);
  const why=!hex(last.r.sourceSha256)?'no build recorded':source&&last.r.sourceSha256!==source?'ran on another build than the one asked for':runProblem(last.r,last.dir);
  if(!why)passed++;lines.push(why?`HELD ${id}: ${why}`:`PASS ${id}: run ${last.r.runId}`+(mine.length>1?` (attempt ${mine.length})`:''));
 }
 for(const x of broken)lines.push(`HELD ${x.file.slice(root.length+1)}: the result file is empty or cut off`);
 if(builds.size>1)lines.push(`HELD batch: the buyers ran on ${builds.size} different builds`);
 const total=releaseProfiles.length,ok=passed===total&&!broken.length&&builds.size===1;
 lines.push(`${passed} of ${total} buyer types passed`+(builds.size===1?` on build ${String([...builds][0]).slice(0,12)}`:''));
 return {exit:ok?0:1,lines,passed};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [root,flag,source]=process.argv.slice(2);
 if(!root||flag!==undefined&&(flag!=='--source'||!hex(source))){console.error('Use: paid-batch-check.mjs <batch folder> [--source <sha256>]');process.exit(2);}
 const {exit,lines}=checkBatch(root.replace(/\/+$/,''),{source:source||null});console.log(lines.join('\n'));process.exit(exit);
}
