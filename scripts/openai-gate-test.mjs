import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {openAIGate,ALLOW_VALUE,MAX_CALLS} from './e2e/openai-gate.mjs';

// No network: a fake provider counts what would have been sent.
const dir=mkdtempSync(join(tmpdir(),'wkys-openai-gate-'));
try{
 let sent=0;
 const provider=(usage,status=200)=>async()=>{sent++;return Response.json(usage===undefined?{}:{usage},{status});};
 const body=JSON.stringify({model:'fixture-model'});
 // Switch OFF (missing, empty, near-miss, true) = named stop before any call.
 for(const allow of [undefined,'','true','1','YES',ALLOW_VALUE.toLowerCase(),ALLOW_VALUE+' '])
  assert.throws(()=>openAIGate({allow,logPath:join(dir,'off.jsonl'),runId:'r',fetcher:provider({prompt_tokens:1,completion_tokens:1})}),e=>e.code==='OPENAI_SWITCH_OFF');
 assert.equal(sent,0,'switch off: nothing sent');assert.equal(existsSync(join(dir,'off.jsonl')),false);
 assert.throws(()=>openAIGate({allow:ALLOW_VALUE,logPath:'relative.jsonl',runId:'r',fetcher:provider({})}),e=>e.code==='OPENAI_LOG_MISSING');
 assert.throws(()=>openAIGate({allow:ALLOW_VALUE,logPath:join(dir,'x.jsonl'),runId:'r',fetcher:provider({}),max:11}),e=>e.code==='OPENAI_CAP_INVALID');
 // Cap: exactly MAX_CALLS go out, call 11 is refused before it is sent, and so is every later one.
 const log=join(dir,'run.jsonl');const gate=openAIGate({allow:ALLOW_VALUE,logPath:log,runId:'run1',fetcher:provider({prompt_tokens:100,completion_tokens:20})});
 for(let i=0;i<MAX_CALLS;i++)assert.equal((await gate.fetch('https://api.openai.com/v1/chat/completions',{method:'POST',body})).status,200);
 assert.equal(sent,MAX_CALLS);
 for(let i=0;i<2;i++)await assert.rejects(gate.fetch('https://api.openai.com/v1/chat/completions',{method:'POST',body}),e=>e.code==='OPENAI_CALL_CAP');
 assert.equal(sent,MAX_CALLS,'call 11 and 12 never sent');
 assert.deepEqual(gate.summary(),{calls:10,refused:2,failed:0,prompt_tokens:1000,completion_tokens:200,unknownUsage:0,max:10});
 const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
 assert.equal(rows.length,12);assert.deepEqual(rows.slice(0,10).map(r=>r.n),[1,2,3,4,5,6,7,8,9,10]);
 assert.ok(rows.slice(0,10).every(r=>r.run==='run1'&&r.model==='fixture-model'&&r.status===200&&r.prompt_tokens===100&&r.completion_tokens===20));
 assert.ok(rows.slice(10).every(r=>r.refused===true));
 // Missing usage or a provider error is logged as unknown/failed, never as 0 tokens or success.
 const g2=openAIGate({allow:ALLOW_VALUE,logPath:join(dir,'unknown.jsonl'),runId:'run2',fetcher:provider(undefined,500)});
 await g2.fetch('https://api.openai.com/v1/chat/completions',{method:'POST',body});
 const s2=g2.summary();assert.equal(s2.unknownUsage,1);assert.equal(s2.failed,1);assert.equal(s2.prompt_tokens,0);
 assert.equal(JSON.parse(readFileSync(join(dir,'unknown.jsonl'),'utf8')).prompt_tokens,null);
 const g3=openAIGate({allow:ALLOW_VALUE,logPath:join(dir,'down.jsonl'),runId:'run3',fetcher:async()=>{throw new TypeError('fetch failed');}});
 await assert.rejects(g3.fetch('https://api.openai.com/v1/chat/completions',{method:'POST',body}));assert.equal(g3.summary().failed,1);
 // The acceptance runner with --fulfillment and the switch OFF stops by name before touching anything.
 const env={PATH:process.env.PATH,HOME:process.env.HOME};
 const r=spawnSync(process.execPath,['scripts/p0-local-payment-acceptance.mjs','--run','--fulfillment'],{encoding:'utf8',env});
 assert.notEqual(r.status,0);assert.match(r.stdout+r.stderr,/OPENAI_SWITCH_OFF/,'runner names the stop');
}finally{rmSync(dir,{recursive:true,force:true});}
console.log('OpenAI gate: switch off = named stop with nothing sent; 10 calls max per run (11th refused unsent); calls and tokens logged per run; unknown usage and failures never counted as success.');
