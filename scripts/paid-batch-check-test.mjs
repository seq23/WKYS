// The paid batch check (scripts/paid-batch-check.mjs) reads real result and output files. Each buyer type here gets a
// whole run folder (a report the publication checks admit, its workbook, kit, reviews and hashes); then one thing is
// broken at a time. No network, no model.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,truncateSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkBatch} from './paid-batch-check.mjs';
import {profileAnswers,releaseProfiles} from './activation/p0-quality-profiles.mjs';
import {structureFixtureV3} from './assessment-structure-fixture.mjs';
import {parseStructure,renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {storedZip} from '../server/assessment-exports.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex'),BUILD='a'.repeat(64),top=mkdtempSync(join(tmpdir(),'wkys-batch-check-'));
const runId=(id,k=0)=>sha(id+k).slice(0,24);
function writeRun(root,id,{k=0,startedAt='2026-12-14T10:00:00.000Z',...over}={}){
 const answers=profileAnswers(releaseProfiles.find(p=>p.id===id)),run=runId(id,k),dir=join(root,id+(k?'-'+k:'')),out=join(dir,'quality-'+run);mkdirSync(out,{recursive:true});
 const doc=structureFixtureV3(answers);doc.sections['Workflow inventory'][0].fact_quote=answers.workflows.slice(0,40).trim();doc.sections['Workflow inventory'][0].name='TEST workflow';
 const report=attachFinancialModel(renderStructure(parseStructure(JSON.stringify(doc).replace(/\bW[23]\b/g,'W1'),answers)),answers,{draft:true}),hash=sha(report),zip=Buffer.from(storedZip({'a.txt':'TEST'}));
 const put=(name,v)=>{const b=Buffer.isBuffer(v)?v:Buffer.from(JSON.stringify(v));writeFileSync(join(out,name),b);return sha(b);};
 const qualityArtifacts={intakeSha256:put('intake.json',answers),researchSha256:put('research.json',[]),usageSha256:put('usage.json',[]),reviewsSha256:put('reviews.json',[{id:'r1',purpose:'draft_review',report_sha256:hash,verdict:{version:1,verdict:'pass',findings:[]}}]),
  exports:{json:{sha256:put('blueprint.json',{report,report_sha256:hash})},'plan-tracker':{sha256:put('plan-tracker.xlsx',zip)},'handoff-zip':{sha256:put('kit.zip',zip)}}};
 writeFileSync(join(dir,`payment-${run}.json`),JSON.stringify({runId:run,profileId:id,state:'passed',generation:'passed',aiMode:'live_paid',sourceSha256:BUILD,startedAt,steps:[{name:'generation',status:'passed',report_hash:hash}],qualityArtifacts,...over}));
 return {dir,out,receipt:join(dir,`payment-${run}.json`)};
}
try{
 const good=join(top,'good');for(const p of releaseProfiles)writeRun(good,p.id);
 {const r=checkBatch(good);assert.equal(r.exit,0,r.lines.join('\n'));assert.equal(r.passed,11);assert.equal(r.lines.at(-1),'11 of 11 buyer types passed on build aaaaaaaaaaaa');assert.equal(checkBatch(good,{source:BUILD}).exit,0);}
 const ID='buyer-owner',run=runId(ID),out=d=>join(d,ID,'quality-'+run),receipt=d=>join(d,ID,`payment-${run}.json`);
 let n=0;const broken=(change,why,opts)=>{const d=join(top,'b'+n++);cpSync(good,d,{recursive:true});change(d);const r=checkBatch(d,opts),said=r.lines.join('\n');assert.equal(r.exit,1,said);assert.match(said,why);return r;};
 const edit=(file,f)=>writeFileSync(file,JSON.stringify(f(JSON.parse(readFileSync(file)))));
 // A result file that is missing, empty or cut off is never a pass.
 assert.equal(broken(d=>rmSync(join(d,ID),{recursive:true}),/MISSING buyer-owner: no result/).passed,10);
 broken(d=>truncateSync(receipt(d),0),/MISSING buyer-owner[\s\S]*the result file is empty or cut off/);
 broken(d=>truncateSync(receipt(d),200),/the result file is empty or cut off/);
 assert.equal(broken(d=>writeFileSync(join(d,ID,`payment-${'0'.repeat(24)}.json`),''),/the result file is empty or cut off/).passed,11,'eleven passes beside an unreadable result are not a clean batch');
 broken(d=>edit(receipt(d),r=>({...r,state:'failed',failure:{phase:'actual_fulfillment',message:'Blueprint job not done: failed QA_UNSAFE_TEXT'}})),/HELD buyer-owner: run failed: actual_fulfillment: .*QA_UNSAFE_TEXT/);
 broken(d=>edit(receipt(d),r=>({...r,aiMode:'replay'})),/HELD buyer-owner: AI mode is replay, not a paid run/);
 // Every output file: gone, empty, cut off.
 for(const f of ['intake.json','research.json','usage.json','reviews.json','blueprint.json','plan-tracker.xlsx','kit.zip']){
  broken(d=>unlinkSync(join(out(d),f)),new RegExp(`HELD buyer-owner: ${f} is missing`));
  broken(d=>truncateSync(join(out(d),f),0),new RegExp(`HELD buyer-owner: ${f} is empty`));
  broken(d=>writeFileSync(join(out(d),f),readFileSync(join(out(d),f)).subarray(0,-1)),new RegExp(`HELD buyer-owner: ${f} is not the file the result recorded`));}
 // A file swapped together with its recorded hash is still judged by what it says.
 const swap=(d,name,key,f)=>{const p=join(out(d),name),b=Buffer.from(JSON.stringify(f(JSON.parse(readFileSync(p)))));writeFileSync(p,b);edit(receipt(d),r=>{if(key==='json')r.qualityArtifacts.exports.json.sha256=sha(b);else r.qualityArtifacts[key]=sha(b);return r;});};
 broken(d=>swap(d,'reviews.json','reviewsSha256',v=>v.map(x=>({...x,verdict:{version:1,verdict:'fail',findings:[{section:'Global',issue:'A real contradiction.'}]}}))),/no independent review passed this exact report/);
 broken(d=>swap(d,'reviews.json','reviewsSha256',v=>v.map(x=>({...x,report_sha256:'b'.repeat(64)}))),/no independent review passed this exact report/);
 broken(d=>swap(d,'reviews.json','reviewsSha256',()=>[]),/no independent review passed this exact report/);
 broken(d=>swap(d,'intake.json','intakeSha256',()=>profileAnswers(releaseProfiles.find(p=>p.id==='buyer-solo'))),/not this buyer type's intake/);
 broken(d=>swap(d,'blueprint.json','json',v=>({...v,report:v.report+' '})),/does not match its own hash/);
 broken(d=>{const t='Not a Blueprint.';swap(d,'blueprint.json','json',()=>({report:t,report_sha256:sha(t)}));},/not the one the run published/);
 broken(d=>{const t='Not a Blueprint.';swap(d,'blueprint.json','json',()=>({report:t,report_sha256:sha(t)}));edit(receipt(d),r=>({...r,steps:[{status:'passed',report_hash:sha(t)}]}));},/refused by the publication checks/);
 // The latest attempt counts, a pass before a failure does not; one build for the batch, and the one asked for.
 broken(d=>writeRun(d,ID,{k:1,startedAt:'2026-12-14T12:00:00.000Z',state:'failed'}),/HELD buyer-owner: run failed/);
 broken(d=>edit(receipt(d),r=>({...r,sourceSha256:'c'.repeat(64)})),/the buyers ran on 2 different builds/);
 broken(()=>{},/ran on another build than the one asked for/,{source:'d'.repeat(64)});
 // A typed pass line is not read, and no result at all is never a pass, nor exit 0.
 const typed=join(top,'typed');mkdirSync(typed);writeFileSync(join(typed,'batch.log'),'PAID BATCH PASS 1234567 11/11\n');
 const cli=(...a)=>spawnSync(process.execPath,['scripts/paid-batch-check.mjs',...a],{encoding:'utf8'});
 assert.equal(cli(typed).status,2);assert.match(cli(typed).stdout,/NO RESULTS/);assert.equal(cli(join(top,'nowhere')).status,2);assert.equal(cli().status,2);assert.equal(cli(good,'--source','x').status,2);
 assert.equal(cli(good+'/').status,0);
 console.log('paid-batch-check-test: ok');
}finally{rmSync(top,{recursive:true,force:true});}
