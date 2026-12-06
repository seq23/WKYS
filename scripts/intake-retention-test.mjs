import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {retentionSweep} from '../server/retention.mjs';
import {parse,query,census} from './intake-retention.mjs';

// 1. Scheduled retention sweep: logs "N deleted, M checked", handles not_due and dry-run, refuses bad receipts.
{
 const logs=[];
 const rpc=async(path,method,body)=>{assert.equal(path,'/rest/v1/rpc/spry_purge_intake');assert.equal(method,'POST');return {state:'done',dry_run:body.p_dry_run,checked:12,deleted:2,waiting:1,revisions_deleted:3,revisions_kept:4};};
 assert.equal(await retentionSweep(rpc,{dryRun:false,log:l=>logs.push(l)}),'done');
 assert.match(logs[0],/WKYS_RETENTION 2 deleted, 12 checked/);
 assert.equal(await retentionSweep(rpc,{dryRun:true,log:l=>logs.push(l)}),'done');
 assert.match(logs[1],/WKYS_RETENTION dry-run 2 deleted, 12 checked/);
 const notDue=async()=>({state:'not_due'});
 assert.equal(await retentionSweep(notDue,{log:l=>logs.push(l)}),'not_due');
 assert.equal(logs.length,2,'not_due logs nothing');
 const bad=async()=>({state:'done',checked:-1});
 await assert.rejects(retentionSweep(bad,{log:()=>{}}),/RETENTION_BAD_RECEIPT/);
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
 const assess=readFileSync('ai-opportunity-assessment.html','utf8');
 const faq=readFileSync('faq.html','utf8');
 const privacy=readFileSync('privacy.html','utf8');
 const doc=readFileSync('docs/PRIVACY-RETENTION.md','utf8');
 assert.ok(assess.includes('Your information stays private'),'before-you-pay box carries privacy promise');
 for(const [name,html] of [['ai-opportunity-assessment.html',assess],['faq.html',faq],['privacy.html',privacy]]){
  assert.match(html,/90 days/i,name+' states 90-day deletion');
  assert.match(html,/never sell/i,name+' states never sold');
  assert.match(html,/train.*AI|AI.*train|train models/i,name+' states no AI training');
  assert.match(html,/stays in your private workspace until you ask/i,name+' states delivered Blueprint stays until asked');
 }
 assert.ok(!privacy.includes('do not assume all providers follow the same data policies'),'old disclaimer replaced in privacy.html');
 for(const p of ['Anthropic','OpenAI','Google Gemini','Cloudflare Workers AI'])assert.ok(doc.includes(p),'provider check covers '+p);
}

console.log('INTAKE_RETENTION_PASS scheduled sweep, operator CLI, public privacy promise copy and dated provider check ok');
