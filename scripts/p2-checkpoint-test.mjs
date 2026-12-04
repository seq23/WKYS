import assert from 'node:assert/strict';
import {mkdtemp,cp,mkdir,writeFile,readFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {capture,restore,importBundle,applyEntries,allowed,validateState} from './p2-checkpoint.mjs';
import {stage,digest} from './p2-admission.mjs';
import {runPipeline} from './p2-content-pipeline.mjs';
import {update} from './p2-observations.mjs';
import {importDiscovery,mergeDiscovery,queryContext} from './p2-discovery-import.mjs';
const root=await mkdtemp(join(tmpdir(),'wkys-p2-checkpoint-')),dir=join(root,'data/acquisition');
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const put=(path,v)=>writeFile(join(root,path),JSON.stringify(v,null,2)+'\n');
const cli=resolve('scripts/p2-checkpoint.mjs');
const invoke=(...args)=>execFileSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',env:{...process.env,SPRY_ACQUISITION_CHECKPOINT_APPROVED:'true'}}).trim();
try{
 await mkdir(dir,{recursive:true});await mkdir(join(root,'server'));for(const f of ['pilot-assets.json','sources.json'])await cp('scripts/fixtures/p2/'+f,join(dir,f));await cp('search-loop.config.json',join(root,'search-loop.config.json'));
 await put('data/acquisition/accepted.json',{schema:1,pages:[]});await put('data/acquisition/observation-ledger.json',{schema:1,receipts:[]});await put('data/acquisition/pipeline-state.json',{schema:1,attempts:{}});await stage(root);await update(root,null);
 git('init','-b','main');git('config','user.email','fixture@example.invalid');git('config','user.name','Synthetic fixture');git('add','.');git('commit','-m','Fixture baseline');const base=git('rev-parse','HEAD');await validateState(root,base);
 const criteria=['scope','distinctness','source_support','financial_consistency','privacy','safety','commercial_accuracy','usefulness'];
 const chat=async r=>({ok:true,model:'fixture/independent:free',answer:JSON.stringify({outcome:'pass',criteria:Object.fromEntries(criteria.map(k=>[k,'pass'])),reasons:Object.fromEntries(criteria.map(k=>[k,'Synthetic fixture only for '+k])),source_checks:r.input.source_records.map(s=>({id:s.id,outcome:'supported',reason:'Synthetic review fixture only.'}))})});
 const observed={schema:'search-loop-targets-v1',site:'wekeepyouspry.com',targets:[{query:'AI assessment for CFO during headcount freeze in manufacturing',priority:true,signals:{gsc_position:15,private:'not retained'},company:'not retained'}],strengthen:[]};
 const d=importDiscovery(observed,observed.site);assert.equal(d.items[0].context.dimensions.roles.value,'cfo');assert.equal(d.items[0].context.dimensions.industries.value,'manufacturing');assert.equal(d.items[0].context.dimensions.triggers.value,'headcount');assert.equal(d.items[0].context.buyer_authority,null);assert.deepEqual(d.items[0].evidence,{priority_topic:true,gsc_position:15});assert.equal(queryContext('CFO and COO AI roadmap').dimensions.roles.value,'unknown');assert.equal(mergeDiscovery({schema:1,items:[]},d).items.length,1);assert.equal(mergeDiscovery({schema:1,items:d.items},null).items.length,1);
 await runPipeline(root,{chat,now:new Date('2026-12-02T12:00:00Z'),allowAcceptance:true,maxCalls:3,maxAccepted:1,discovery:observed});await update(root,null);
 const bundle=await capture(root,base,null);assert(bundle.entries.length>0);assert(bundle.entries.every(e=>allowed(e.path)));assert.equal((await validateState(root,base)).newAccepted,1);
 const checkpointFile=join(tmpdir(),`wkys-checkpoint-${process.pid}.json`);await writeFile(checkpointFile,JSON.stringify(bundle));
 try{
  assert.throws(()=>execFileSync(process.execPath,[cli,'commit',checkpointFile],{cwd:root,stdio:'pipe',env:{...process.env,SPRY_ACQUISITION_CHECKPOINT_APPROVED:'false'}}));
  const result=JSON.parse(invoke('commit',checkpointFile));assert.equal(result.newAccepted,1);assert.equal(git('rev-parse','HEAD'),base);const checkpoint=result.commit;git('update-ref','refs/remotes/origin/work/wkys-acquisition-checkpoint',checkpoint);git('reset','--hard',base);git('clean','-fd');
  assert((await restore(root,base,checkpoint))>0);assert.equal((await validateState(root,base)).newAccepted,1);assert.equal(await restore(root,base,checkpoint),0);
  // Resume persisted review state, and prove the new checkpoint retains its predecessor.
  await runPipeline(root,{chat,now:new Date('2026-12-03T12:00:00Z'),allowAcceptance:true,maxCalls:3,maxAccepted:1});await update(root,null);const second=await capture(root,base,checkpoint);await writeFile(checkpointFile,JSON.stringify(second));const next=JSON.parse(invoke('commit',checkpointFile));assert.equal(next.newAccepted,2);assert.equal(git('show','-s','--format=%P',next.commit),base+' '+checkpoint);
  git('reset','--hard',base);git('clean','-fd');assert.equal((await importBundle(root,bundle,base,null)).newAccepted,1);
  await assert.rejects(importBundle(root,{...bundle,base:'0'.repeat(40)},base,null),/Stale/);
  const e=bundle.entries[0];await assert.rejects(applyEntries(root,[{...e,path:'server/checkout.mjs'}]),/Invalid checkpoint/);await assert.rejects(applyEntries(root,[{...e,path:'../bad'}]),/Invalid checkpoint/);await assert.rejects(applyEntries(root,[{...e,bytes:Buffer.from('bad').toString('base64')}]),/bytes mismatch/);
  await assert.rejects(applyEntries(root,[e,e]),/Invalid checkpoint/);
  await writeFile(join(root,'data/acquisition/accepted.json'),'{}');await assert.rejects(restore(root,base,checkpoint),/conflicts with canonical source/);
  git('reset','--hard',base);git('clean','-fd');await symlink('/tmp',join(root,'questions'));await assert.rejects(applyEntries(root,bundle.entries.filter(e=>e.path.startsWith('questions/'))),/Unsafe checkpoint parent/);await rm(join(root,'questions'));
  await writeFile(join(root,'search-loop.config.json'),'{}');await assert.rejects(capture(root,base,null),/Protected path changed/);
 }finally{await rm(checkpointFile,{force:true});}
}finally{await rm(root,{recursive:true,force:true});}
console.log('P2 durable checkpoint fixtures PASS: isolated git history, exact base, resumable queue, independent acceptance, protected paths, hash conflicts, no main writes, stale/duplicate/tamper/symlink rejection. No remote operation.');
