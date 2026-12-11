import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {paidAIGate,ALLOW_VALUE,MAX_CALLS,MAX_USD} from './e2e/paid-ai-gate.mjs';
import {replayFetcher} from './e2e/ai-replay.mjs';
import {overviewPrompt,partPrompt,overviewSections,PART_SECTIONS,checkOverview,checkPart} from '../server/blueprint-writer.mjs';
import {planPrompt,parsePlan,computePlan,planFindings} from '../server/blueprint-plan.mjs';
import {anthropicMessageFromStream} from '../server/ai-providers.mjs';

// No network: fake vendors count what would have been sent.
const dir=mkdtempSync(join(tmpdir(),'wkys-paid-ai-gate-'));
const CLAUDE='https://api.anthropic.com/v1/messages',GEMINI='https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-pro-preview:generateContent',OPENAI='https://api.openai.com/v1/chat/completions';
const claudeBody=(extra={})=>JSON.stringify({model:'claude-opus-5-5',max_tokens:6000,messages:[{role:'user',content:'x'}],...extra});
const geminiBody=JSON.stringify({contents:[{role:'user',parts:[{text:'x'}]}],generationConfig:{maxOutputTokens:6000}});
const openaiBody=JSON.stringify({model:'gpt-4.1-mini',max_completion_tokens:6000,messages:[{role:'user',content:'x'}]});
const KEY='sk-ant-fixture-secret-never-logged-1234567890';
try{
 let sent=0;
 const vendor=(data,status=200)=>async()=>{sent++;return Response.json(data,{status});};
 const claudeOK={stop_reason:'end_turn',usage:{input_tokens:1000,output_tokens:2000,cache_creation_input_tokens:0,cache_read_input_tokens:0}};
 // Switch OFF (missing, empty, near-miss, the old OpenAI value) = named stop before any call.
 for(const allow of [undefined,'','true','1',ALLOW_VALUE.toLowerCase(),ALLOW_VALUE+' ','PAID_OPENAI_TEST_CALLS_MAX_10'])
  assert.throws(()=>paidAIGate({allow,logPath:join(dir,'off.jsonl'),runId:'r',fetcher:vendor(claudeOK)}),e=>e.code==='PAID_AI_SWITCH_OFF');
 assert.equal(sent,0,'switch off: nothing sent');assert.equal(existsSync(join(dir,'off.jsonl')),false);
 assert.throws(()=>paidAIGate({allow:ALLOW_VALUE,logPath:'relative.jsonl',runId:'r',fetcher:vendor({})}),e=>e.code==='PAID_AI_LOG_MISSING');
 assert.throws(()=>paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'x.jsonl'),runId:'r',fetcher:vendor({}),max:MAX_CALLS+1}),e=>e.code==='PAID_AI_CAP_INVALID');
 assert.throws(()=>paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'x.jsonl'),runId:'r',fetcher:vendor({}),maxUsd:MAX_USD+0.01}),e=>e.code==='PAID_AI_CAP_INVALID');

 // G1 call cap across vendors: 14 calls go out (mixed Claude/Gemini/OpenAI), call 15 is refused unsent.
 {sent=0;const log=join(dir,'cap.jsonl');
  const fake=async(input)=>{sent++;const u=String(input);return Response.json(u.includes('anthropic')?claudeOK:u.includes('googleapis')?{candidates:[{finishReason:'STOP'}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:50,thoughtsTokenCount:25}}:{choices:[{finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:10}});};
  const g=paidAIGate({allow:ALLOW_VALUE,logPath:log,runId:'cap',fetcher:fake});
  const plan=[[CLAUDE,claudeBody({key:KEY})],[GEMINI,geminiBody],[OPENAI,openaiBody]];
  for(let i=0;i<MAX_CALLS;i++){const [u,b]=plan[i%3];await g.fetch(u,{method:'POST',body:b});}
  await assert.rejects(g.fetch(GEMINI,{method:'POST',body:geminiBody}),e=>e.code==='PAID_AI_CALL_CAP');
  assert.equal(sent,MAX_CALLS,'11th call never sent');const s=g.summary();assert.equal(s.calls,MAX_CALLS);assert.equal(s.refused,1);
  assert.deepEqual(Object.keys(s.byVendor).sort(),['anthropic','gemini','openai']);
  const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);assert.equal(rows.length,MAX_CALLS+1);
  const gem=rows.find(r=>r.vendor==='gemini');assert.equal(gem.completion_tokens,75,'Gemini thinking tokens are billed output');assert.equal(gem.model,'gemini-3.1-pro-preview');
  const cl=rows.find(r=>r.vendor==='anthropic');assert.equal(cl.usd,+(1000*4/1e6+2000*20/1e6).toFixed(4));assert.equal(cl.stop_reason,'end_turn');
  assert.ok(!readFileSync(log,'utf8').includes(KEY)&&!readFileSync(log,'utf8').includes('"x"'),'no keys or prompt text in the log');}

 // G2 dollar cap: a call whose worst case would pass $22 is refused before it is sent.
 {sent=0;const g=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'usd.jsonl'),runId:'usd',fetcher:vendor({stop_reason:'end_turn',usage:{input_tokens:500000,output_tokens:6000}})});
  // each call: ~500 KB body; actual $2.12, worst case ~$2.62 (bytes x $4/M x 1.25 + 6000 x $20/M); after 10 calls ($21.20) call 11 would pass $22.
  const big=claudeBody({pad:'p'.repeat(500000)});
  let ok=0;for(let i=0;i<MAX_CALLS;i++){try{await g.fetch(CLAUDE,{method:'POST',body:big});ok++;}catch(e){assert.equal(e.code,'PAID_AI_USD_CAP');break;}}
  assert.equal(MAX_USD,22,'$15 + 10 writer calls x $0.64 (32,000 more output tokens at $20 per million), rounded up');assert.ok(ok<MAX_CALLS,'the dollar cap, not the call cap, stopped the run');
  assert.equal(ok,10);assert.equal(sent,10);assert.ok(g.summary().usd<=MAX_USD);}

 // G3 unknown usage is charged at its worst case, never as free; a network failure too.
 {const g=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'unknown.jsonl'),runId:'u',fetcher:vendor({stop_reason:'end_turn'})});
  await g.fetch(CLAUDE,{method:'POST',body:claudeBody()});const s=g.summary();assert.equal(s.unknownUsage,1);assert.ok(s.usd>=6000*20/1e6,'unknown usage charged at worst case');
  const row=JSON.parse(readFileSync(join(dir,'unknown.jsonl'),'utf8'));assert.equal(row.prompt_tokens,null);assert.equal(row.usd,null);assert.ok(row.charged_worst_usd>0);
  const down=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'down.jsonl'),runId:'d',fetcher:async()=>{throw new TypeError('fetch failed');}});
  await assert.rejects(down.fetch(CLAUDE,{method:'POST',body:claudeBody()}));assert.equal(down.summary().failed,1);assert.ok(down.summary().usd>0);}
 // G3c paid TEST p10/p11 (10 Dec 2026): a provider refusal keeps the provider's own error type and message (never a key),
 // and a network failure keeps its cause; the 400 the batch could not explain is readable from the log alone.
 {const refusal={type:'error',error:{type:'invalid_request_error',message:'Your credit balance is too low to access the Anthropic API. Key '+KEY+' was used.'}};
  const g=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'refused.jsonl'),runId:'x',fetcher:vendor(refusal,400)});
  await g.fetch(CLAUDE,{method:'POST',body:claudeBody()});const text=readFileSync(join(dir,'refused.jsonl'),'utf8'),row=JSON.parse(text);
  assert.equal(row.status,400);assert.equal(row.provider_error.type,'invalid_request_error');assert.match(row.provider_error.message,/^Your credit balance is too low/);
  assert.ok(!text.includes(KEY)&&!text.includes('fixture-secret'),'the key is never saved');
  const gm=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'refused-g.jsonl'),runId:'y',fetcher:vendor({error:{code:400,status:'FAILED_PRECONDITION',message:'Billing is not enabled'}},400)});
  await gm.fetch(GEMINI,{method:'POST',body:geminiBody});assert.deepEqual(JSON.parse(readFileSync(join(dir,'refused-g.jsonl'),'utf8')).provider_error,{type:'FAILED_PRECONDITION',message:'Billing is not enabled'});
  const net=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'net.jsonl'),runId:'z',fetcher:async()=>{throw new TypeError('fetch failed',{cause:Object.assign(new Error('read ECONNRESET'),{code:'ECONNRESET'})});}});
  await assert.rejects(net.fetch(GEMINI,{method:'POST',body:geminiBody}));assert.deepEqual(JSON.parse(readFileSync(join(dir,'net.jsonl'),'utf8')).provider_error,{type:'ECONNRESET',message:'fetch failed: read ECONNRESET'});}

 // G3d paid TEST p10 on 0d713fa (10 Dec 2026), call 3: HTTP 200, empty, charged its worst case, cause never saved. An
 // 'error' event inside a 200 stream is now logged as provider_error (type and message, key scrubbed, at most 300
 // characters), counted as failed and still charged at its worst case; a malformed error event is 'unreadable', never silent.
 {const sseOf=events=>async()=>new Response(events.map(e=>typeof e==='string'?e:'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''),{status:200,headers:{'Content-Type':'text/event-stream'}});
  const start=[{type:'message_start',message:{usage:{input_tokens:1000,output_tokens:1}}},{type:'content_block_start',index:0,content_block:{type:'thinking',thinking:''}}];
  const g=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'sse-err.jsonl'),runId:'e',fetcher:sseOf([...start,{type:'error',error:{type:'overloaded_error',message:'Overloaded (request used key '+KEY+') '+'x'.repeat(400)}}])});
  await g.fetch(CLAUDE,{method:'POST',body:claudeBody({stream:true,max_tokens:96000})});
  const text=readFileSync(join(dir,'sse-err.jsonl'),'utf8'),row=JSON.parse(text);
  assert.equal(row.status,200);assert.equal(row.provider_error.type,'overloaded_error');assert.match(row.provider_error.message,/^Overloaded \(request used key \[redacted\]\)/);
  assert.ok(row.provider_error.message.length<=300,'cut to 300 characters');assert.ok(!text.includes(KEY)&&!text.includes('fixture-secret'),'the key is never saved');
  assert.ok(row.charged_worst_usd>0,'an errored stream is still charged at its worst case');const s=g.summary();assert.equal(s.failed,1);assert.equal(s.unknownUsage,1);
  const bad=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'sse-bad.jsonl'),runId:'b',fetcher:sseOf([...start,'event: error\ndata: {not json\n\n'])});
  await bad.fetch(CLAUDE,{method:'POST',body:claudeBody({stream:true,max_tokens:96000})});assert.deepEqual(JSON.parse(readFileSync(join(dir,'sse-bad.jsonl'),'utf8')).provider_error,{type:'unreadable',message:''});assert.equal(bad.summary().failed,1);}

 // G3b a streamed Claude reply (text/event-stream, as the writer streams) is read for its real usage and text,
 // never charged at worst case as if usage were unknown; and the replay fixture answers a streamed request the same way.
 {const events=[{type:'message_start',message:{usage:{input_tokens:1000,output_tokens:1}}},{type:'content_block_start',index:0,content_block:{type:'text',text:''}},{type:'content_block_delta',index:0,delta:{type:'text_delta',text:'{"ok":true}'}},{type:'message_delta',delta:{stop_reason:'end_turn'},usage:{output_tokens:2000}},{type:'message_stop'}];
  const sse=async()=>new Response(events.map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''),{status:200,headers:{'Content-Type':'text/event-stream'}});
  const g=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'sse.jsonl'),runId:'s',fetcher:sse});
  const r=await g.fetch(CLAUDE,{method:'POST',body:claudeBody({stream:true,max_tokens:32000})});assert.match(await r.text(),/text_delta/,'caller still gets the stream');
  const s=g.summary();assert.equal(s.unknownUsage,0,'streamed usage read, not unknown');assert.equal(s.prompt_tokens,1000);assert.equal(s.completion_tokens,2000);assert.equal(s.usd,+((1000*4+2000*20)/1e6).toFixed(4));
  const row=JSON.parse(readFileSync(join(dir,'sse.jsonl'),'utf8'));assert.equal(row.stop_reason,'end_turn');assert.equal(row.provider_error,undefined,'a clean stream logs no error');assert.equal(s.failed,0);assert.equal(row.text_chars,11);assert.equal(row.shape.json_ok,true);
  const fixtures=join(process.cwd(),'scripts/e2e/fixtures/ai-replay');const replay=replayFetcher(fixtures);
  const rs=await replay(CLAUDE,{method:'POST',body:claudeBody({stream:true})});assert.match(rs.headers.get('content-type'),/event-stream/);
  const m=anthropicMessageFromStream(await rs.text());assert.equal(m.content[0].text,readFileSync(join(fixtures,'claude-blueprint-v4.json'),'utf8'));
  // Decide first (11 Dec 2026): the plan call gets a plan that passes the plan checks, the overview call no per-workflow
  // section, a workflow call only its own workflows' rows; each passes its own writer check.
  {const ask=(system,user='{}')=>replay(CLAUDE,{method:'POST',body:JSON.stringify({...JSON.parse(claudeBody()),system,messages:[{role:'user',content:user}]})}).then(r=>r.json()).then(j=>j.content[0].text);
   const answers=JSON.parse(readFileSync(join(fixtures,'intake-answers.json'),'utf8')),today='2026-12-06';
   const plan=parsePlan(await ask(planPrompt(answers,[],today),JSON.stringify({answers})));assert.deepEqual(plan.workflows.map(w=>w.id),['W1','W2','W3']);
   assert.deepEqual(planFindings(plan,computePlan(plan,answers,[],today),answers),[],'the replayed plan is clean, so CI never spends plan fix calls');
   const overview=JSON.parse(await ask(overviewPrompt(['W1','W2','W3'],'owner',false,today)));assert.deepEqual(Object.keys(overview.sections).sort(),overviewSections(3).sort(),'overview slice');assert.ok(PART_SECTIONS.every(h=>!overview.sections[h]));
   const part=JSON.parse(await ask(partPrompt(['W2'],3,today)));assert.deepEqual(Object.keys(part.sections),[...PART_SECTIONS]);assert.ok(Object.values(part.sections).every(rows=>rows.length&&rows.every(r=>r.workflow_id==='W2')),'part slice holds only W2');
   checkOverview(JSON.stringify(overview),['W1','W2','W3'],answers);checkPart(JSON.stringify(part),['W2'],3);}assert.equal(m.usage.output_tokens,9226);assert.equal(m.stop_reason,'end_turn');
  const rj=await replay(CLAUDE,{method:'POST',body:claudeBody()});assert.equal((await rj.json()).usage.input_tokens,3431,'unstreamed request still answered as JSON');}

 // G4 unbounded or unpriced requests are refused unsent.
 {sent=0;const g=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'bound.jsonl'),runId:'b',fetcher:vendor(claudeOK)});
  await assert.rejects(g.fetch(CLAUDE,{method:'POST',body:JSON.stringify({model:'claude-opus-5-5',messages:[]})}),e=>e.code==='PAID_AI_UNBOUNDED');
  await assert.rejects(g.fetch(CLAUDE,{method:'POST',body:claudeBody({model:'claude-unpriced'})}),e=>e.code==='PAID_AI_MODEL_UNPRICED');
  await assert.rejects(g.fetch('https://example.com/v1',{method:'POST',body:'{}'}),e=>e.code==='PAID_AI_VENDOR_UNKNOWN');
  assert.equal(sent,0);}

 // G5 a Gemini free-tier key stops the run by name.
 {const g=paidAIGate({allow:ALLOW_VALUE,logPath:join(dir,'free.jsonl'),runId:'f',fetcher:vendor({error:{code:429,message:'Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0',status:'RESOURCE_EXHAUSTED'}},429)});
  await assert.rejects(g.fetch(GEMINI,{method:'POST',body:geminiBody}),e=>e.code==='GEMINI_FREE_TIER');}

 // The acceptance runner with --fulfillment and the switch OFF stops by name before touching anything.
 const env={PATH:process.env.PATH,HOME:process.env.HOME};
 const r=spawnSync(process.execPath,['scripts/p0-local-payment-acceptance.mjs','--run','--fulfillment'],{encoding:'utf8',env});
 assert.notEqual(r.status,0);assert.match(r.stdout+r.stderr,/PAID_AI_SWITCH_OFF/,'runner names the stop');
}finally{rmSync(dir,{recursive:true,force:true});}
console.log('Paid AI gate: switch off = named stop, nothing sent; 14 calls and $22 per run across Claude, Gemini and OpenAI (refused unsent); worst-case charge for unknown usage; streamed Claude usage read (replay streams too); Gemini thinking billed; free-tier Gemini stops the run; no keys or prompts logged.');
