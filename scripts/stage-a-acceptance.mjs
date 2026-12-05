// Local evidence runner; invokes existing test scripts with a stripped environment. Run in a network-isolated test environment. Does not itself deploy or apply migrations.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,relative} from 'node:path';
const root=process.cwd();
const sha=b=>createHash('sha256').update(b).digest('hex');
function inventory(dir){
 return readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>{
  const p=join(dir,e.name);
  if(['.git','node_modules','__pycache__'].includes(e.name)||e.name==='stage-a-receipt.json')return [];
  if(e.isSymbolicLink())throw Error('Unexpected symlink: '+relative(root,p));
  return e.isDirectory()?inventory(p):[[relative(root,p),sha(readFileSync(p))]];
 });
}
const before=Object.fromEntries(inventory(root));
const scripts=['checkout-isolation-test','funnel-test','customer-journey-test','assessment-financial-test','assessment-structure-test','assessment-research-test','assessment-qa-test','assessment-review-test','assessment-job-recovery-test','assessment-export-test','assessment-exception-test','assessment-cost-reconciliation-test','concierge-test','cal-reconcile-test','launch-test'];
const execute=process.argv.includes('--run-local');
const commercialStatus={source:'partial',local:execute?'pending':'not_run',external:'queued',release:'not_authorized'};
const checks=scripts.map(name=>{
 const path='scripts/'+name+'.mjs';
 if(!before[path])return {path,status:'missing'};
 if(!execute)return {path,status:'not_run'};
 const result=spawnSync(process.execPath,[path],{cwd:root,timeout:20000,encoding:'utf8',maxBuffer:1024*1024,env:{PATH:process.env.PATH,HOME:process.env.HOME||'',NODE_ENV:'test',TZ:'UTC'}});
 return {path,status:result.status===0&&!result.error?'passed':'failed',exitCode:result.status,signal:result.signal,outputHash:sha(String(result.stdout||'')+String(result.stderr||'')),error:result.error?.code||null};
});
const after=Object.fromEntries(inventory(root));
const unchanged=JSON.stringify(before)===JSON.stringify(after);
commercialStatus.local=!execute?'not_run':unchanged&&checks.every(c=>c.status==='passed')?'passed':'failed';
const receipt={schema:1,commercialStatus,localScope:'P0 commercial source remains partial; selected Stage A regression scripts only; not full P0 acceptance',createdAt:new Date().toISOString(),sourceHash:sha(JSON.stringify(before)),sourceUnchanged:unchanged,checks,sql:{status:'not_run',fixtures:Object.keys(before).filter(n=>n.endsWith('-smoke.sql'))},browser:{status:'not_run'},hosted:{status:'not_run'},provider:{status:'not_run'},journeys:{direct:'not_run',optionalPresales:'not_run'},releaseEligible:false,reason:'Local evidence cannot establish integrated commercial acceptance.'};
writeFileSync('stage-a-receipt.json',JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt,null,2));
if(!unchanged||checks.some(c=>['missing','failed'].includes(c.status)))process.exitCode=1;
