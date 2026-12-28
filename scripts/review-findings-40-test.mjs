// The stored review keeps every finding the review allows (40), on a database with supabase/review-findings-40.sql and on
// one without it; the migration is additive and pinned by its schema_version row.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HttpError} from '../server/funnel.mjs';
import {FULL,OLD,fitFindings,fitReview,fitVerdict,jsonbText} from '../server/review-storage.mjs';
import {REVIEW_FINDINGS_MAX,parseReview,reviewReport} from '../server/assessment-review.mjs';
import {answersFixture} from './assessment-structure-fixture.mjs';
import {AssessmentJobError,executeAssessmentJob} from '../server/assessment-jobs.mjs';
import {withStructure} from '../server/blueprint-buyer-read.mjs';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';

const bytes=v=>new TextEncoder().encode(jsonbText(v)).length;
const many=Array.from({length:40},(_,i)=>({section:'Section '+(i+1),issue:'Finding '+(i+1)+': '+'the section states a pass bar the plan rules do not hold. '.repeat(12)}));
assert.equal(REVIEW_FINDINGS_MAX,FULL.max,'storage holds as many as the review allows');
// The proposal check is asked for as many findings as storage holds, not the old 12.
{let asked='';await reviewReport(async messages=>{asked=messages[0].content;return JSON.stringify({version:1,verdict:'pass',findings:[]});},answersFixture,'Exact report',[],{body:'Proposal text',approved:true},'proposal');assert.ok(asked.includes('Fail with 1–40 findings'),'the proposal review may report up to 40');}
assert.equal(fitFindings(many).length,40);assert.deepEqual(fitFindings(many),many,'nothing is cut under the new limits');
assert.equal(withStructure({version:1,verdict:'fail',findings:many.slice(0,30)},{findings:many.slice(30)}).findings.length,40,'code findings are not dropped when merged');
// Every flag and cleanup note the checker sends reaches the stored review: more than the old 12 of each.
{const notes=(cls,n)=>Array.from({length:n},(_,i)=>({section:'Global',class:cls,issue:'The '+cls+' note number '+(i+1)+' stands as written.'}));
 const v=parseReview(JSON.stringify({version:1,verdict:'pass',findings:[...notes('flag',20),...notes('cleanup',18)]}));
 assert.equal(v.flagged.length,20,'every flag is kept');assert.equal(v.cleanup.length,18,'every cleanup note is kept');}
const review=JSON.stringify({version:1,verdict:'fail',findings:many,repairs:3});
assert.ok(review.length>OLD.chars);assert.equal(fitReview(review),review,'the review text is kept whole');
{const huge=many.map(f=>({...f,issue:f.issue.repeat(30)}));const f=fitFindings(huge);assert.equal(f.length,40);assert.ok(bytes(f)<=FULL.bytes,'even over the new limit every finding is kept, shortened');
 const t=fitReview(JSON.stringify({verdict:'fail',findings:huge}));assert.ok(t.length<=FULL.chars&&JSON.parse(t).findings.length===40);
 const v=fitVerdict({version:1,verdict:'fail',findings:many,money_flagged:[{section:'A',issue:'x'.repeat(20000)}]},OLD);assert.ok(v.findings.length===12&&bytes(v)<=OLD.bytes&&v.verdict==='fail');}

// The held draft's finish: a database without the migration answers 400 and gets the cut copy; with it, one call, whole.
const job={id:'11111111-1111-4111-8111-111111111111',lease_id:'22222222-2222-4222-8222-222222222222'};
const report='Synthetic Blueprint report line for the storage test. '.repeat(4);
async function finish(migrated,{findings=many,text=review,fail=null}={}){
 const sent=[];
 const call=async(path,method,body)=>{
  if(path.endsWith('/spry_begin_assessment_job'))return {answers:{}};
  if(path.endsWith('/spry_finish_assessment_job')){sent.push(body);
   if(fail)throw new HttpError(502,fail);
   if(!migrated&&(body.p_findings.length>12||bytes(body.p_findings)>16000||body.p_review.length>16000))throw new HttpError(502,'Provider request failed (400).');
   return 'failed';}
  throw Error('unexpected '+path);
 };
 const result=await executeAssessmentJob({},call,job,async()=>{throw new AssessmentJobError('REVIEW_UNRESOLVED','Founder resolution required.',{findings,report,review:text,structured:{sections:{}}});});
 return {sent,result};
}
{const {sent}=await finish(true);assert.equal(sent.length,1);assert.equal(sent[0].p_findings.length,40);assert.equal(JSON.parse(sent[0].p_review).findings.length,40,'the founder sees every flag');}
{const {sent,result}=await finish(false);assert.equal(result.state,'failed');assert.equal(sent.length,2,'refused once, then sent cut');
 assert.equal(sent[1].p_findings.length,12);assert.ok(bytes(sent[1].p_findings)<=16000&&sent[1].p_review.length<=16000);assert.equal(sent[1].p_report,report,'the draft is still saved');assert.equal(sent[1].p_code,'REVIEW_UNRESOLVED');}
// A failure that is not the database's refusal is never answered by cutting findings; nor is a refusal within the old limits.
await assert.rejects(finish(true,{fail:'Provider request failed (503).'}),/503/);
{let n=0;await assert.rejects(executeAssessmentJob({},async path=>{if(path.endsWith('/spry_begin_assessment_job'))return {answers:{}};n++;throw new HttpError(502,'Provider request failed (400).');},job,async()=>{throw new AssessmentJobError('REVIEW_UNRESOLVED','x',{findings:many.slice(0,2),report,review:'{"verdict":"fail"}',structured:{sections:{}}});}),/400/);assert.equal(n,1,'no second send when nothing was over the old limits');}

const sql=readFileSync(new URL('../supabase/review-findings-40.sql',import.meta.url),'utf8'),code=sql.replace(/--[^\n]*/g,'');
assert.match(code,/^\s*begin;/,'one transaction');assert.match(code,/commit;\s*$/);
assert.match(code,/insert into public\.spry_schema_version\(migration\) values\('review-findings-40'\) on conflict do nothing;/,'schema_version row');
assert.doesNotMatch(code,/\bdrop\s+(?:table|column|function|index|policy|trigger)\b|\btruncate\b|\brename\b|\bdelete\s+from\b|\bupdate\s+public\./i,'no data or object removed');
assert.deepEqual([...code.matchAll(/drop constraint if exists (\w+)/g)].map(m=>m[1]),['spry_assessment_reviews_verdict_check','spry_assessment_exceptions_details_check'],'the only drops are the two checks it replaces');
for(const name of ['spry_assessment_reviews_verdict_check','spry_assessment_exceptions_details_check'])assert.ok(code.includes('add constraint '+name+' check('),name+' is added back wider');
assert.ok(Number(code.match(/octet_length\(details::text\)<=(\d+)\)/)?.[1])>FULL.bytes,'the exception record holds every finding the review may keep');
assert.match(code,new RegExp(`octet_length\\(verdict::text\\)<=${FULL.bytes}\\)`));
for(const n of [`>${FULL.max}`,`>${FULL.bytes}`,`>${FULL.chars}`,`between 2 and ${FULL.chars}`])assert.ok(code.includes(n),'database limit '+n+' matches server/review-storage.mjs');
assert.ok(additiveMigrations.some(m=>m[1]==='review-findings-40.sql')&&smokeFixtures.includes('review-findings-40-smoke.sql')&&schemaProbeSQL.includes(' as review_findings_40'),'registered for CI and activation');
console.log('Review storage: 40 findings kept with the migration, cut to the old limits only when the database refuses, migration additive and pinned');

// What the repair rounds could not finish reaches the founder's flags, and survives the storage cut (read, 28 Dec 2026).
{const {reviewFlags,leftOutNotes}=await import('../assets/held-findings.js'),sha='a'.repeat(64);
 const ai={report_sha256:sha,sections_left_unrepaired:[{sections:['Learning curriculum'],issue:'two pass bars'}],edits_left_out:[{stage:'repair',at:'Build specifications#2',field:'steps',why:'UNSAFE_CLAIM'},{stage:'desk',at:'decisions#W1',field:'access',why:'refused in code'}]};
 const flags=reviewFlags({ai_review:JSON.stringify(ai),export_json:{report_sha256:sha}});
 assert.deepEqual(flags.map(f=>f.section),['Learning curriculum'],'a left-out correction never locks approval by itself');
 assert.match(flags[0].issue,/Still out of step after the repair rounds: two pass bars/);
 const notes=leftOutNotes({ai_review:JSON.stringify(ai),export_json:{report_sha256:sha}});
 assert.deepEqual(notes.map(n=>n.where),['Build specifications','Decided record']);
 assert.match(notes[0].text,/A correction to Build specifications#2 steps was left out by a check, so the earlier text stands: UNSAFE_CLAIM/);
 assert.deepEqual(leftOutNotes({ai_review:JSON.stringify(ai),export_json:{report_sha256:'b'.repeat(64)}}),[],'another report\'s notes are not shown');
 const big={...ai,edits_left_out:Array.from({length:20},(_,i)=>({stage:'repair',at:'Architecture#'+(i+1),field:'data_flow',why:'w'.repeat(200)})),sections_left_unrepaired:Array.from({length:9},(_,i)=>({sections:['Architecture'],issue:'open '+i+' '+'x'.repeat(300)}))};
 const cut=JSON.parse(fitReview(JSON.stringify({verdict:'pass',findings:[],...big}),{...FULL,chars:3000}));
 assert.equal(cut.edits_left_out.length,8);assert.equal(cut.edits_left_out.at(-1).at,'Architecture#20','the latest are kept');
 assert.equal(cut.edits_left_out[0].why.length,80);assert.equal(cut.sections_left_unrepaired.length,5);}
console.log('Review record: open sections reach the founder flags, lost corrections are notes, and both fit storage');
