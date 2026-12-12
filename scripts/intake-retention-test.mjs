import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {retentionSweep} from '../server/retention.mjs';
import {parse,query,census} from './intake-retention.mjs';

// 1. Scheduled retention sweep: intake then files; logs each census, handles not_due and dry-run, refuses bad receipts.
{
 const logs=[],calls=[];
 const files=(body)=>({state:'done',dry_run:body.p_dry_run,checked:9,deleted:1,waiting:2,old_terms:3});
 const rpc=async(path,method,body)=>{assert.equal(method,'POST');calls.push(path);
  if(path==='/rest/v1/rpc/spry_purge_files')return files(body);
  assert.equal(path,'/rest/v1/rpc/spry_purge_intake');return {state:'done',dry_run:body.p_dry_run,checked:12,deleted:2,waiting:1,revisions_deleted:3,revisions_kept:4};};
 assert.equal(await retentionSweep(rpc,{dryRun:false,log:l=>logs.push(l)}),'done');
 assert.match(logs[0],/WKYS_RETENTION 2 deleted, 12 checked/);
 assert.match(logs[1],/WKYS_FILE_DELETION 1 deleted, 9 checked, 2 waiting, 3 on earlier terms/);
 assert.deepEqual(calls,['/rest/v1/rpc/spry_purge_intake','/rest/v1/rpc/spry_purge_files']);
 assert.equal(await retentionSweep(rpc,{dryRun:true,log:l=>logs.push(l)}),'done');
 assert.match(logs[2],/WKYS_RETENTION dry-run 2 deleted, 12 checked/);
 assert.match(logs[3],/WKYS_FILE_DELETION dry-run 1 deleted/);
 const notDue=async()=>({state:'not_due'});
 assert.equal(await retentionSweep(notDue,{log:l=>logs.push(l)}),'not_due');
 assert.equal(logs.length,4,'not_due logs nothing');
 // Intake not due still runs the file sweep.
 const filesOnly=async(path,m,body)=>path.endsWith('spry_purge_files')?files(body):{state:'not_due'};
 assert.equal(await retentionSweep(filesOnly,{log:l=>logs.push(l)}),'done');
 assert.match(logs[4],/WKYS_FILE_DELETION 1 deleted/);
 const bad=async()=>({state:'done',checked:-1});
 await assert.rejects(retentionSweep(bad,{log:()=>{}}),/RETENTION_BAD_RECEIPT/);
 // A file receipt with a missing or broken count is refused, never logged as done.
 for(const broken of [{state:'done',checked:1,deleted:1,waiting:0},{state:'done',checked:1,deleted:'1',waiting:0,old_terms:0},null,{state:'failed'}]){
  const r=async(path)=>path.endsWith('spry_purge_files')?broken:{state:'not_due'};
  await assert.rejects(retentionSweep(r,{log:()=>{}}),/RETENTION_BAD_RECEIPT/);
 }
 // A failed network read is a failure, never done.
 await assert.rejects(retentionSweep(async(path)=>{if(path.endsWith('spry_purge_files'))throw Error('network down');return {state:'not_due'};},{log:()=>{}}),/network down/);
 { // Not migrated yet: a 404 on spry_purge_files is reported, never a failed tick; any other error still fails.
  const logs=[];const missing=Object.assign(Error('not found'),{status:404});
  assert.equal(await retentionSweep(async(path)=>{if(path.endsWith('spry_purge_files'))throw missing;return {state:'not_due'};},{log:l=>logs.push(l)}),'not_due');
  assert.ok(logs.some(l=>l.startsWith('WKYS_FILE_DELETION_NOT_MIGRATED')),'the missing migration is said out loud');
  // The real database caller wraps the 404 as a 502 'Provider request failed (404).': the same missing function.
  const wrapped=Object.assign(Error('Provider request failed (404).'),{status:502});const logs2=[];
  assert.equal(await retentionSweep(async(path)=>{if(path.endsWith('spry_purge_files'))throw wrapped;return {state:'not_due'};},{log:l=>logs2.push(l)}),'not_due');
  assert.ok(logs2.some(l=>l.startsWith('WKYS_FILE_DELETION_NOT_MIGRATED')),'the wrapped 404 is the missing migration too');
  await assert.rejects(retentionSweep(async(path)=>{if(path.endsWith('spry_purge_files'))throw Object.assign(Error('Provider request failed (500).'),{status:502});return {state:'not_due'};},{log:()=>{}}),/500/);
  await assert.rejects(retentionSweep(async(path)=>{if(path.endsWith('spry_purge_files'))throw Object.assign(Error('boom'),{status:500});return {state:'not_due'};},{log:()=>{}}),/boom/);
 }
}

// 2. Operator CLI parser, SQL query builder and census formatting.
{
 assert.deepEqual(parse(['--dry-run']),{dry:true,client:null,email:null});
 assert.deepEqual(parse(['--email','Buyer@Example.com']),{dry:false,client:null,email:'buyer@example.com'});
 const id='a0000000-0000-4000-8000-00000000000a';
 assert.deepEqual(parse(['--client',id,'--dry-run']),{dry:true,client:id,email:null});
 assert.throws(()=>parse([]),/SWEEP_RUNS_ON_SCHEDULE_USE_DRY_RUN/);
 assert.throws(()=>parse(['--email','not-an-email']),/BAD_EMAIL/);
 assert.throws(()=>parse(['--client','not-a-uuid']),/BAD_CLIENT/);
 assert.throws(()=>parse(['--email','a@b.com','--client',id]),/USAGE/);
 assert.match(query({dry:true,client:null,email:null}),/spry_purge_intake\(null,true\)/);
 assert.match(query({dry:false,client:id,email:null}),new RegExp(`spry_purge_intake\\('${id}'::uuid,false\\)`));
 assert.match(query({dry:false,client:null,email:'a@b.com'}),/spry_retention_client\('a@b\.com'\)/);
 assert.match(census({state:'done',checked:1,deleted:1,waiting:0,revisions_deleted:2,revisions_kept:1},{dry:false,client:null,email:'a@b.com'}),/OUTPUT 1 deleted, 1 checked/);
}

// 3. Public copy promises match what the code does, and never say how a Blueprint is made.
{
 // The offer page and the FAQ print the shared data sentences (site/trust-blocks.mjs), so read the built pages.
 const assess=readFileSync('public/ai-opportunity-assessment.html','utf8');
 const faq=readFileSync('public/faq.html','utf8');
 const privacy=readFileSync('privacy.html','utf8');
 const doc=readFileSync('docs/PRIVACY-RETENTION.md','utf8');
 assert.ok(assess.includes('Your information stays private'),'before-you-pay box carries privacy promise');
 for(const [name,html] of [['ai-opportunity-assessment',assess],['faq',faq]]){
  // supabase/retention-v7.sql: new orders' intake answers go 7 days after delivery; earlier deliveries keep 90.
  assert.match(html,/intake answers 7 days after delivery/i,name+' states the 7-day intake deletion');
  assert.match(html,/earlier orders keep the terms they were given/i,name+' keeps earlier orders on the terms they were told');
  assert.match(html,/never sell/i,name+' states never sold');
  assert.match(html,/train.*AI|AI.*train|train models/i,name+' states no AI training');
  // supabase/file-deletion-v7.sql: the files go 14 days after the latest delivery, so the privacyBlock switch is on.
  assert.match(html,/download for 14 days, then we delete them/i,name+' states the day-14 file deletion');
  assert.doesNotMatch(html,/Blueprint stays in your private workspace/i,name+' no longer says the delivered Blueprint is kept until asked');
 }
 assert.match(privacy,/intake answers and our AI working copies:<\/strong> deleted 7 days after delivery/i,'privacy.html states the 7-day window for new orders (policy v6)');
 assert.match(privacy,/before policy version [^<]*keep what they were told: intake answers and AI working copies are deleted 90 days after delivery/i,'privacy.html keeps the 90 days for orders delivered before the change');
 assert.match(privacy,/never sell/i,'privacy.html states never sold');
 assert.match(privacy,/train.*AI|AI.*train|train models/i,'privacy.html states no AI training');
 assert.match(privacy,/14 days after the latest delivery, then deleted/i,'privacy.html states the 14-day file deletion for new orders (policy v6)');
 assert.ok(!privacy.includes('do not assume all providers follow the same data policies'),'old disclaimer replaced in privacy.html');
 for(const p of ['Anthropic','OpenAI','Google Gemini','Cloudflare Workers AI'])assert.ok(doc.includes(p),'provider check covers '+p);
}

console.log('INTAKE_RETENTION_PASS scheduled sweep, operator CLI, public privacy promise copy and dated provider check ok');
