// Every AI read outside the five draft purposes is in the owner's usage record; a ledger write never stops a read; only
// counts are written. Recorded replies and stubs only: nothing leaves the machine, no spend.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {recordedRead,withReadLedger} from '../server/read-ledger.mjs';
import {confirmWords,readToolNames} from '../server/tool-name-reader.mjs';
import {billedRead} from '../server/price-reader.mjs';
import {tick,tradePreStep} from '../server/automation.mjs';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';

const KEY='g'.repeat(32),JOB={id:'22222222-2222-4222-8222-222222222222',lease_id:'l1',kind:'assessment_draft',dedupe_key:'draft-v2:x',attempts:1};
const ROW='44444444-4444-4444-8444-444444444444';
const billed={GEMINI_API_KEY:KEY,SPRY_GEMINI_PAID_KEY_SHA256:createHash('sha256').update(KEY).digest('hex')};
const env={...billed,AI:{run:async()=>({response:'["Marco"]',usage:{prompt_tokens:200,completion_tokens:30}})}};
const answers={industry:'Heating and air conditioning',tools:'quickbooks online (QBO)',workflows:'Dana Reyes books calls and Marco chases invoices',constraints:'none'};
const products=['QuickBooks Online'],contactNames=async()=>['Dana Reyes'];
const geminiReply=text=>Response.json({candidates:[{content:{parts:[{text}]}}],usageMetadata:{promptTokenCount:400,candidatesTokenCount:50,thoughtsTokenCount:25}});
const answerFor=body=>{const s=body.systemInstruction.parts[0].text;
 return /flagged words/.test(s)?'{"items":[{"id":1,"false_alarm":true}]}':'{"tools":[{"written":"QBO","product":"QuickBooks Online"}]}';};
const real=globalThis.fetch,logs=[],quiet=[console.error,console.warn,console.log];
console.error=console.warn=console.log=(...a)=>logs.push(a.join(' '));
globalThis.fetch=async(url,o)=>geminiReply(answerFor(JSON.parse(o.body)));

// A database stub: reserve and record answer as told; every RPC is kept.
const database=({reserve=()=>ROW,record=()=>true,other=()=>[]}={})=>{const seen=[];const call=async(path,method,body)=>{const name=path.split('/').pop().split('?')[0];seen.push({name,body});
 if(name==='spry_reserve_read_usage')return reserve(body);if(name==='spry_record_assessment_usage')return record(body);return other(name,body);};
 return {seen,call,reserved:()=>seen.filter(x=>x.name==='spry_reserve_read_usage').map(x=>x.body),recorded:()=>seen.filter(x=>x.name==='spry_record_assessment_usage').map(x=>x.body)};};
const wordItem=[{kind:'product',word:'Pilot',text:'Dana Reyes will Pilot the first batch.'}];

try{
 // 1. The word check and its name check, then the tool name read: provider, model, purpose, tokens, the draft.
 let d=database();
 assert.deepEqual(await confirmWords(withReadLedger(env,d.call,JOB),wordItem,{contactNames}),[true]);
 assert.deepEqual(d.reserved().map(r=>[r.p_provider,r.p_purpose,r.p_model,r.p_output,r.p_job]),
  [['cloudflare','name_check','@cf/openai/gpt-oss-120b',4000,JOB.id],['gemini','word_check','gemini-2.5-flash',8192,JOB.id]]);
 for(const r of d.reserved())assert.ok(Number.isSafeInteger(r.p_input)&&r.p_input>1024,'the input bound is the bytes sent');
 assert.deepEqual(d.recorded(),[{p_id:ROW,p_state:'received',p_input:200,p_output:30},{p_id:ROW,p_state:'received',p_input:400,p_output:75}],'thinking tokens are billed output');
 // Only counts: no name, no answer word and no tool reaches the record.
 assert.doesNotMatch(JSON.stringify(d.seen),/Dana|Reyes|Marco|Pilot|QBO|invoices/i);
 for(const r of d.reserved())assert.deepEqual(Object.keys(r).sort(),['p_input','p_job','p_model','p_output','p_provider','p_purpose']);
 d=database();
 assert.equal((await readToolNames(withReadLedger(env,d.call,JOB),answers,{products,contactNames}))[0].product,'QuickBooks Online');
 assert.deepEqual(d.reserved().map(r=>r.p_purpose),['name_check','tool_name_read']);
 assert.doesNotMatch(JSON.stringify(d.seen),/Dana|Reyes|Marco|QBO|invoices/i);

 // 2. The price wording read and the vendor page check share one call site; each keeps its own name.
 d=database();globalThis.fetch=async()=>geminiReply('{"pages":[]}');
 await billedRead(withReadLedger(env,d.call,JOB),'prompt',[{id:0,text:'x'}]);
 await billedRead(withReadLedger(env,d.call,JOB),'prompt',[{id:0,text:'x'}],'vendor_page_check');
 assert.deepEqual(d.reserved().map(r=>r.p_purpose),['price_read','vendor_page_check']);
 assert.equal(d.recorded().length,2);

 // 3. No draft in hand (no ledger): the read runs and nothing is written.
 assert.equal(withReadLedger(env,null,JOB),env);assert.equal(withReadLedger(env,d.call,null),env);
 d=database();await billedRead(env,'prompt',[]);assert.equal(d.seen.length,0);

 // 4. The record cannot be written (the .sql file not applied, a refusal, a lost record): the answer is still used, the
 // failure is named in the log, and nothing is written twice.
 for(const [why,opts,records] of [
  ['function missing',{reserve:()=>{throw new Error('Provider request failed (404).');}},0],
  ['reservation refused',{reserve:()=>null},0],
  ['record lost',{record:()=>{throw new Error('network down');}},1],
  ['record refused',{record:()=>false},1]]){
  d=database(opts);logs.length=0;globalThis.fetch=async()=>geminiReply('{"pages":[1]}');
  assert.deepEqual((await billedRead(withReadLedger(env,d.call,JOB),'prompt',[])).reply,{pages:[1]},why);
  assert.equal(d.reserved().length,1,why);assert.equal(d.recorded().length,records,why);
  assert.ok(logs.some(l=>/^READ_USAGE_NOT_RECORDED price_read spry_/.test(l)),why);
 }
 // 5. A database that never answers holds a read for the wait and no longer.
 for(const opts of [{reserve:()=>new Promise(()=>{})},{record:()=>new Promise(()=>{})}]){
  d=database(opts);let sent=0,guard;
  const out=await Promise.race([recordedRead(withReadLedger(env,d.call,JOB),{provider:'gemini',purpose:'price_read',model:'m',request:'r',maxOutputTokens:10},async()=>{sent++;return {ok:1};},20),
   new Promise(r=>{guard=setTimeout(()=>r('held'),2000);})]);
  clearTimeout(guard);
  assert.deepEqual(out,{ok:1});assert.equal(sent,1);
 }
 // 6. A failed call is still written: nothing billed for an HTTP error from Gemini, the reserved bound otherwise.
 for(const [provider,error,want] of [['gemini','Provider request failed (500).',['received',0,0]],['gemini','This operation was aborted',['uncertain',null,null]],['cloudflare','name check timed out',['uncertain',null,null]]]){
  d=database();
  await assert.rejects(recordedRead(withReadLedger(env,d.call,JOB),{provider,purpose:'price_read',model:'m',request:'r',maxOutputTokens:10},async()=>{throw new Error(error);}),{message:error});
  assert.deepEqual(d.recorded().map(r=>[r.p_state,r.p_input,r.p_output]),[want],provider+' '+error);
 }
 d=database();await recordedRead(withReadLedger(env,d.call,JOB),{provider:'gemini',purpose:'price_read',model:'m',request:'r',maxOutputTokens:10},async()=>({}));
 assert.deepEqual(d.recorded().map(r=>r.p_state),['uncertain'],'a reply with no usage keeps the reserved bound');

 // 7. The real worker: the figure check in the trade step, and the reads of the research step on a claimed draft job.
 {const URL1='https://www.industry-stats.org/report';
  const row={kind:'benchmark',claim:'Missed visits fall 38%',source_url:URL1,verified:true,jurisdiction:'US'};
  const saved={trade_research:{lanes:{main:{rows:[row],refused:[],ran:true}},tries:1,retry_due:false}};
  const steps={get:k=>saved[k],put:async(k,sha,doc)=>{saved[k]=doc;return true;}};
  globalThis.fetch=async(url,o)=>String(url).includes('dns-query')?Response.json({Status:0,Answer:[{type:1,data:'93.184.216.34'}]})
   :String(url)===URL1?new Response('Across the trade, missed visits fall 38% with reminders.',{headers:{'content-type':'text/plain'}})
   :geminiReply('{"rows":[{"id":0,"quote":"missed visits fall 38%"}]}');
  d=database();
  await tradePreStep(env,d.call,{client_id:'c1',answers:{}},JOB,steps,'sha');
  assert.deepEqual(d.reserved().map(r=>[r.p_purpose,r.p_job]),[['figure_check',JOB.id]]);}
 {d=database({other:name=>{
   if(name==='spry_claim_job')return [{...JOB}];
   if(name==='spry_begin_assessment_job')return {id:'11111111-1111-4111-8111-111111111111',job_id:JOB.id,client_id:'33333333-3333-4333-8333-333333333333',answers};
   if(name==='spry_contacts')return [{name:'Dana Reyes'}];
   if(name==='spry_writer_checkpoint')return {};
   if(name==='spry_save_writer_step')return true;
   if(name==='spry_save_assessment_research')return ROW;
   return [];}});
  globalThis.fetch=async(url,o)=>/generativelanguage/.test(String(url))&&o?.body?geminiReply(answerFor(JSON.parse(o.body))):Promise.reject(new Error('no network in this test'));
  await tick(env,d.call).catch(()=>{});
  const reads=d.reserved();
  for(const purpose of ['name_check','tool_name_read'])assert.ok(reads.some(r=>r.p_purpose===purpose&&r.p_job===JOB.id),purpose+' on the claimed job: '+JSON.stringify(reads.map(r=>r.p_purpose)));}
}finally{globalThis.fetch=real;[console.error,console.warn,console.log]=quiet;}

// 8. The database side: additive, service role only, no call allowance, the read purposes and only those, applied by
// --migrate with its smoke fixture and probe.
const sql=readFileSync(new URL('../supabase/read-usage-ledger.sql',import.meta.url),'utf8').replace(/--.*$/gm,'');
assert.doesNotMatch(sql,/\b(drop|delete|truncate|alter)\b/i,'additive only');
assert.match(sql,/security invoker/i);assert.doesNotMatch(sql,/security definer/i);
assert.match(sql,/revoke all on function public\.spry_reserve_read_usage\(text,text,text,bigint,bigint,uuid\) from public,anon,authenticated;/i);
assert.deepEqual([...sql.matchAll(/grant\s+[^;]+;/gi)].map(m=>m[0].replace(/\s+/g,' ').toLowerCase()),['grant execute on function public.spry_reserve_read_usage(text,text,text,bigint,bigint,uuid) to service_role;']);
assert.doesNotMatch(sql,/ai_calls/i,'a read never counts against the draft call allowance');
assert.doesNotMatch(sql,/spry_ai_budget/i,'a budget never refuses a read that is being made');
const allowed=sql.match(/p_purpose not in\s*\(([^)]*)\)/i)[1].match(/[a-z_]+/g).sort();
assert.deepEqual(allowed,['figure_check','name_check','price_read','tool_name_read','vendor_page_check','word_check']);
assert.match(sql,/insert into public\.spry_schema_version\(migration\) values\('read-usage-ledger'\)\s*on conflict/i);
assert.ok(additiveMigrations.some(m=>m[0]==='read_usage_ledger'&&m[1]==='read-usage-ledger.sql'));
assert.ok(smokeFixtures.includes('read-usage-ledger-smoke.sql'));
assert.match(schemaProbeSQL,/migration='read-usage-ledger'\) as read_usage_ledger/);

console.log('read usage ledger: every read recorded under its own purpose, no allowance used, a lost write never stops a read. ok');
