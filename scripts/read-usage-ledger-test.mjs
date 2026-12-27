// Every AI read outside the five draft purposes is in the owner's usage record; a ledger write never stops a read; only
// counts are written. Recorded replies and stubs only: nothing leaves the machine, no spend.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {recordedRead,withReadLedger,withClientReadLedger} from '../server/read-ledger.mjs';
import {runIntakeCoach,callCoachProvider} from '../server/intake-coach.mjs';
import {runTradeStep} from '../server/trade-route.mjs';
import {researchLane} from '../server/trade-research.mjs';
import {liveToolResearch} from '../server/live-tool-research.mjs';
import {keyFingerprint,PAID_GEMINI_FINGERPRINT} from '../server/client-text-lanes.mjs';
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
 if(name==='spry_reserve_read_usage'||name==='spry_reserve_client_read_usage')return reserve(body);if(name==='spry_record_read_usage')return record(body);return other(name,body,method);};
 const of=n=>seen.filter(x=>x.name===n).map(x=>x.body);
 return {seen,call,reserved:()=>of('spry_reserve_read_usage'),clientReserved:()=>of('spry_reserve_client_read_usage'),recorded:()=>of('spry_record_read_usage')};};
const wordItem=[{kind:'product',word:'Pilot',text:'Dana Reyes will Pilot the first batch.'}];

try{
 // 1. The word check and its name check, then the tool name read: provider, model, purpose, tokens, the draft.
 let d=database();
 assert.deepEqual(await confirmWords(withReadLedger(env,d.call,JOB),wordItem,{contactNames}),[true]);
 assert.deepEqual(d.reserved().map(r=>[r.p_provider,r.p_purpose,r.p_model,r.p_output,r.p_job]),
  [['cloudflare','name_check','@cf/openai/gpt-oss-120b',4000,JOB.id],['gemini','word_check','gemini-2.5-flash',8192,JOB.id]]);
 for(const r of d.reserved())assert.ok(Number.isSafeInteger(r.p_input)&&r.p_input>1024,'the input bound is the bytes sent');
 assert.deepEqual(d.recorded(),[{p_id:ROW,p_state:'received',p_input:200,p_output:30,p_searches:0},{p_id:ROW,p_state:'received',p_input:400,p_output:75,p_searches:0}],'thinking tokens are billed output');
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

 // 8. The trade research search: its own purpose, the draft, the billed tokens and each different search it ran.
 const paid={...billed,SPRY_GEMINI_PAID_KEY_SHA256:await keyFingerprint(KEY)};
 const grounded=(queries=['bail bond licence texas','bail bond licence texas','',' ','surety rules'])=>Response.json({candidates:[{content:{parts:[{text:'[]'}]},groundingMetadata:{webSearchQueries:queries}}],usageMetadata:{promptTokenCount:300,candidatesTokenCount:40,thoughtsTokenCount:10}});
 const lane=(d,fetcher)=>researchLane(withReadLedger(paid,d.call,JOB),{noun:'bail bonds',state:'TX',consented:true},{fetcher,log:()=>{}});
 d=database();
 assert.equal((await lane(d,async()=>grounded())).ran,true);
 assert.deepEqual(d.reserved().map(r=>[r.p_provider,r.p_purpose,r.p_model,r.p_output,r.p_job]),[['gemini','trade_research','gemini-2.5-flash',4096,JOB.id]]);
 assert.ok(d.reserved()[0].p_input>1024);
 assert.deepEqual(d.recorded(),[{p_id:ROW,p_state:'received',p_input:300,p_output:50,p_searches:2}],'two different search lines, each billed once');
 assert.doesNotMatch(JSON.stringify(d.seen),/bail|surety|texas/i);
 // An HTTP error is billed nothing and keeps its retry reason; a dropped line stays at the reserved bound.
 d=database();
 assert.equal((await lane(d,async()=>new Response('{}',{status:503}))).reason,'provider 503');
 assert.deepEqual(d.recorded().map(r=>[r.p_state,r.p_input,r.p_output,r.p_searches]),[['received',0,0,0]]);
 d=database();
 assert.equal((await lane(d,async()=>{throw new Error('socket closed');})).reason,'provider unreachable');
 assert.deepEqual(d.recorded().map(r=>[r.p_state,r.p_input]),[['uncertain',null]]);
 // A record that cannot be written never costs the research.
 d=database({reserve:()=>{throw new Error('Provider request failed (404).');}});
 assert.equal((await lane(d,async()=>grounded())).ran,true);
 // The draft's own pre-step, with no lane handed in, is what writes it.
 {const steps={get:()=>null,put:async()=>true};
  d=database({other:name=>name==='spry_trade_sets'?[{block:'main',attempt:1,state:'ready',normaliser:{trade_noun:'bail bonds',search_allowed:true}}]:[]});
  globalThis.fetch=async url=>String(url).includes('generativelanguage')?grounded():Promise.reject(new Error('no network in this test'));
  await tradePreStep(paid,d.call,{client_id:'c1',ai_consent_at:'2026-12-27T00:00:00Z',answers:{}},JOB,steps,'sha');
  assert.ok(d.reserved().some(r=>r.p_purpose==='trade_research'&&r.p_job===JOB.id),JSON.stringify(d.seen.map(x=>x.name)));}

 // 9. The intake coach, with no draft job: the workspace's row, whichever provider answers, and nothing anyone typed.
 const CLIENT='33333333-3333-4333-8333-333333333333',SAID='My shop is Hollister Plumbing and Dana runs dispatch';
 const answer=JSON.stringify({reply:'Say more about dispatch.',suggested_draft:'',target_question_key:null,follow_up_questions:[]});
 const aiEnv={AI:{run:async()=>({response:answer,usage:{prompt_tokens:500,completion_tokens:80}})}};
 const workspace=(opts={})=>database({...opts,other:name=>name==='spry_memberships'?[{user_id:'u1'}]:name==='spry_clients'?[{id:CLIENT,service_tier:'assessment'}]:name==='spry_assessments'?[{client_id:CLIENT,status:'intake',answers:{}}]:[]});
 const coach=(d,e=aiEnv,fetcher)=>runIntakeCoach({env:e,user:{id:'u1'},userCall:d.call,call:d.call,body:{client_id:CLIENT,messages:[{role:'user',content:SAID}]},...(fetcher?{fetcher}:{})});
 d=workspace();
 assert.equal((await coach(d)).reply,'Say more about dispatch.');
 assert.deepEqual(d.clientReserved().map(r=>[r.p_provider,r.p_purpose,r.p_model,r.p_client]),[['cloudflare','intake_coach','@cf/openai/gpt-oss-120b',CLIENT]]);
 assert.deepEqual(Object.keys(d.clientReserved()[0]).sort(),['p_client','p_input','p_model','p_output','p_provider','p_purpose']);
 assert.ok(d.clientReserved()[0].p_output>=1&&d.clientReserved()[0].p_input>1024);
 assert.equal(d.reserved().length,0,'no draft job, no draft row');
 assert.deepEqual(d.recorded(),[{p_id:ROW,p_state:'received',p_input:500,p_output:80,p_searches:0}]);
 assert.doesNotMatch(JSON.stringify([d.clientReserved(),d.recorded()]),/Hollister|Dana|dispatch/i);
 for(const opts of [{reserve:()=>{throw new Error('Provider request failed (404).');}},{reserve:()=>null},{record:()=>{throw new Error('network down');}}]){
  d=workspace(opts);logs.length=0;
  assert.equal((await coach(d)).reply,'Say more about dispatch.');
  assert.ok(logs.some(l=>/^READ_USAGE_NOT_RECORDED intake_coach spry_/.test(l)),logs.join('|'));
 }
 // The buyer is waiting: a database that never answers holds each write for 1.5 s, not 5.
 {d=workspace({reserve:()=>new Promise(()=>{})});const began=Date.now();
  assert.equal((await coach(d)).reply,'Say more about dispatch.');
  const took=Date.now()-began;assert.ok(took>=1400&&took<3500,'held '+took);}
 // The HTTP providers: their own billed tokens; a Gemini error is billed nothing, an Anthropic one stays at the bound.
 const asked={system:'s',messages:[{role:'user',content:SAID}],maxTokens:100};
 for(const [provider,model,reply,want] of [
  ['anthropic','claude-sonnet-4-6',()=>Response.json({content:[{type:'text',text:'{}'}],usage:{input_tokens:70,output_tokens:9}}),['received',70,9]],
  ['gemini','gemini-2.5-flash',()=>Response.json({candidates:[{content:{parts:[{text:'{}'}]}}],usageMetadata:{promptTokenCount:60,candidatesTokenCount:8}}),['received',60,8]],
  ['gemini','gemini-2.5-flash',()=>Response.json({error:{message:'overloaded'}},{status:503}),['received',0,0]],
  ['gemini','gemini-2.5-flash',()=>Response.json({error:{message:'free_tier'}},{status:400}),['received',0,0]],
  ['anthropic','claude-sonnet-4-6',()=>Response.json({},{status:529}),['uncertain',null,null]]]){
  d=database();
  await callCoachProvider({provider,key:'k',model},{...asked,meter:withClientReadLedger({},d.call,CLIENT)},async()=>reply()).catch(e=>assert.ok(e.status>=429,String(e.status)));
  assert.equal(d.clientReserved().length,1,provider);
  assert.deepEqual(d.recorded().map(r=>[r.p_state,r.p_input,r.p_output]),[want],provider+' '+want);
 }
 d=database();await callCoachProvider({provider:'openai',model:'m'},{...asked,meter:withClientReadLedger({},d.call,CLIENT)}).catch(()=>{});
 assert.equal(d.seen.length,0,'a route that is never called writes nothing');

 // 10. The trade question step: both of its calls, on the workspace.
 {d=database({other:(name,body,method)=>name==='spry_trade_sets'?(method==='POST'?[{id:'set-1'}]:method==='PATCH'?null:[]):[]});
  const anth={ANTHROPIC_API_KEY:'sk-ant-'+'a'.repeat(40)};
  await runTradeStep({env:anth,call:d.call,clientId:CLIENT,assessment:{status:'intake',answers:{intake_version:2,v2:{c1:'owner',c1b:'other',c1b_line:'bail bonds',o1_size:'s2_5'}}},body:{block:'main',tap:true},
   fetcher:async()=>Response.json({content:[{type:'text',text:'{"trade_noun":"bail bonds"}'}],usage:{input_tokens:90,output_tokens:20}}),log:()=>{}});
  assert.deepEqual(d.clientReserved().map(r=>[r.p_provider,r.p_purpose,r.p_client]),[['anthropic','trade_step',CLIENT],['anthropic','trade_step',CLIENT]]);
  assert.deepEqual(d.recorded().map(r=>[r.p_input,r.p_output]),[[90,20],[90,20]]);
  assert.doesNotMatch(JSON.stringify([d.clientReserved(),d.recorded()]),/bail/i);}
 // LIVE. The live tool research: the name check, the plan and one row for each lookup, under the draft, with the
 // searches Google ran. A lookup is a separate bill from the plan.
 const BUYER={tools:'Taskwillow',workflows:'Dana Reyes sends Marco the invoices by hand every Friday'};
 const planned=JSON.stringify([{job:'send invoices',category:'accounting',need:'',candidates:['QuickBooks']},{job:'take bookings',category:'scheduling',need:'',candidates:[]}]);
 const looked=job=>JSON.stringify({job,pick:'Whop',why:'fits',price:'3% per sale',source_url:'https://whop.com/pricing',is_estimate:false,privacy_default:'Check terms',compared:[]});
 let lookups=0;
 const researchFetch=async(url,o)=>{
  const body=JSON.parse(o.body),user=body.contents[0].parts[0].text,ground=!!body.tools;
  if(ground)lookups++;
  return Response.json({candidates:[{content:{parts:[{text:ground?looked(/Job: (.*)/.exec(user)[1]):planned}]},...(ground?{groundingMetadata:{webSearchQueries:['one','two','two']}}:{})}],usageMetadata:{promptTokenCount:ground?900:100,candidatesTokenCount:ground?60:40}});
 };
 const research={...billed,SPRY_GEMINI_PAID_KEY_SHA256:await keyFingerprint(KEY),AI:{run:async()=>({response:'[]',usage:{prompt_tokens:7,completion_tokens:3}})}};
 globalThis.fetch=researchFetch;
 const plain=await liveToolResearch(research,BUYER);
 assert.equal(plain.targets.planned,'model');assert.equal(plain.items.length,2);assert.equal(lookups,2);
 d=database();lookups=0;
 const written=await liveToolResearch(withReadLedger(research,d.call,JOB),BUYER);
 assert.deepEqual(written,plain,'recording changes nothing the research answers');
 assert.deepEqual(d.reserved().map(r=>[r.p_provider,r.p_purpose,r.p_model,r.p_output,r.p_job]),
  [['cloudflare','research_name_check','@cf/openai/gpt-oss-120b',4000,JOB.id],['gemini','tool_research_plan','gemini-2.5-flash',16384,JOB.id],
   ['gemini','tool_research_search','gemini-2.5-flash',8192,JOB.id],['gemini','tool_research_search','gemini-2.5-flash',8192,JOB.id]]);
 for(const r of d.reserved())assert.ok(Number.isSafeInteger(r.p_input)&&r.p_input>1024);
 assert.deepEqual(d.recorded().map(r=>[r.p_state,r.p_input,r.p_output,r.p_searches]),[['received',7,3,0],['received',100,40,0],['received',900,60,2],['received',900,60,2]],'each search counted once');
 assert.doesNotMatch(JSON.stringify(d.seen),/Dana|Reyes|Marco|Taskwillow|invoices|Friday/i,'no buyer text reaches the record');
 // A ledger that is down, refuses or loses the receipt never stops research, and the loss is logged by name.
 for(const opts of [{reserve:()=>{throw new Error('Provider request failed (404).');}},{reserve:()=>null},{record:()=>{throw new Error('network down');}}]){
  d=database(opts);logs.length=0;
  assert.deepEqual(await liveToolResearch(withReadLedger(research,d.call,JOB),BUYER),plain);
  for(const purpose of ['research_name_check','tool_research_plan','tool_research_search'])
   assert.ok(logs.some(l=>l.startsWith('READ_USAGE_NOT_RECORDED '+purpose+' spry_')),purpose+': '+logs.join('|'));
 }
 // A provider that fails still fails as it did, and the row says what is known: a Gemini HTTP error is not billed.
 d=database();globalThis.fetch=async()=>new Response('{}',{status:500});
 const failed=await liveToolResearch(withReadLedger(research,d.call,JOB),BUYER);
 assert.equal(failed.targets.planned,'fallback');
 assert.ok(d.recorded().length>1);
 for(const r of d.recorded().slice(1))assert.deepEqual([r.p_state,r.p_input,r.p_output],['received',0,0]);
 // The name check's own time limit starts with the model call, not with the ledger write before it.
 {const {mock}=await import('node:test');
  const slow=database({reserve:()=>new Promise(()=>{})});let called=false;
  globalThis.fetch=researchFetch;
  mock.timers.enable({apis:['setTimeout']});
  const settle=async()=>{for(let i=0;i<50;i++)await new Promise(r=>setImmediate(r));};
  const env2=withReadLedger({...research,AI:{run:()=>{called=true;return new Promise(()=>{});}}},slow.call,JOB);
  let done=false;const running=liveToolResearch(env2,BUYER).then(out=>{done=true;return out;});
  await settle();assert.equal(called,false);
  mock.timers.tick(5000);await settle();assert.equal(called,true,'the write is given up after 5 s and the check is sent');
  mock.timers.tick(59999);await settle();assert.equal(done,false,'the check still has its full 60 s');
  for(let i=0;i<20&&!done;i++){mock.timers.tick(5000);await settle();}
  assert.equal((await running).targets.planned,'categories','no name check: only the category words are looked up');
  mock.timers.reset();
 }
}finally{globalThis.fetch=real;[console.error,console.warn,console.log]=quiet;}

// 11. The database side: additive, service role only, no call allowance, the read purposes and only those, applied by
// --migrate with its smoke fixture and probe.
const sql=readFileSync(new URL('../supabase/read-usage-ledger.sql',import.meta.url),'utf8').replace(/--.*$/gm,'');
assert.doesNotMatch(sql,/\b(drop|delete|truncate|alter)\b/i,'additive only');
assert.equal([...sql.matchAll(/security invoker/gi)].length,3);assert.doesNotMatch(sql,/security definer/i);
const signatures=['spry_read_price(text)','spry_reserve_read_usage(text,text,text,bigint,bigint,uuid)','spry_reserve_client_read_usage(text,text,text,bigint,bigint,uuid)','spry_record_read_usage(uuid,text,bigint,bigint,bigint)'];
assert.deepEqual([...sql.matchAll(/revoke\s+[^;]+;/gi)].map(m=>m[0].replace(/\s+/g,' ').toLowerCase()),signatures.map(s=>'revoke all on function public.'+s+' from public,anon,authenticated;'));
assert.deepEqual([...sql.matchAll(/grant\s+[^;]+;/gi)].map(m=>m[0].replace(/\s+/g,' ').toLowerCase()),signatures.map(s=>'grant execute on function public.'+s+' to service_role;'));
assert.doesNotMatch(sql,/ai_calls/i,'a read never counts against the draft call allowance');
// The budget row is only locked, in the same order as the other receipt function: no budget refuses or changes a read.
assert.deepEqual([...sql.matchAll(/[^;\n]*spry_ai_budget[^;\n]*/gi)].map(m=>m[0].trim()),['perform 1 from public.spry_ai_budget where id for update']);
const purposes=fn=>sql.slice(sql.indexOf('function public.'+fn+'(')).match(/purpose not in\s*\(([^)]*)\)/i)[1].match(/[a-z_]+/g).sort();
const job=['figure_check','name_check','price_read','research_name_check','tool_name_read','tool_research_plan','tool_research_search','trade_research','vendor_page_check','word_check'],client=['intake_coach','trade_step'];
assert.deepEqual(purposes('spry_reserve_read_usage'),job);
assert.deepEqual(purposes('spry_reserve_client_read_usage'),client);
assert.deepEqual(purposes('spry_record_read_usage'),[...job,...client].sort(),'the receipt writes read rows only');
// The two reads that may search hold the searches until the provider says how many it ran.
assert.match(sql,/when p_purpose in \('trade_research','tool_research_search'\) then 5\*14000000 else 0 end/);
assert.match(sql,/insert into public\.spry_schema_version\(migration\) values\('read-usage-ledger'\)\s*on conflict/i);
assert.ok(additiveMigrations.some(m=>m[0]==='read_usage_ledger'&&m[1]==='read-usage-ledger.sql'));
assert.ok(smokeFixtures.includes('read-usage-ledger-smoke.sql'));
assert.match(schemaProbeSQL,/migration='read-usage-ledger'\) as read_usage_ledger/);

console.log('read usage ledger: every read recorded under its own purpose, no allowance used, a lost write never stops a read. ok');
