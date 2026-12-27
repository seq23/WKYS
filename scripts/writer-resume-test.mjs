// Writer resume and daily-cap wait (supabase/blueprint-writer-resume.sql, server/writer-steps.mjs). No paid model call:
// the provider is a counting fake, the database an in-memory fake of the four new RPCs (their SQL truth is proven by
// supabase/blueprint-writer-resume-smoke.sql in CI's database job).
import assert from 'node:assert/strict';
import {tick} from '../server/automation.mjs';
import {executeAssessmentJob,AssessmentJobError} from '../server/assessment-jobs.mjs';
import {pool} from '../server/blueprint-writer.mjs';
import {urgentEmail,plainReason} from '../server/blueprint-urgent.mjs';
import {durableAssessmentResearch} from '../server/assessment-research.mjs';
import {modelTimeout,encryptProviderKey} from '../server/ai-providers.mjs';
import {SCHEDULER_ABORT_MS,RUN_WINDOW_MS,WRITER_START_MS} from '../server/writer-steps.mjs';
import {BUSINESS_LANE_TIMEOUT_MS,execute} from '../scheduler/worker.mjs';
import {structureFixtureV3,writerReply,answersFixture,asEdits,isDeskRead,isEditorCall} from './assessment-structure-fixture.mjs';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';

const S=1000,T0=Date.UTC(2026,11,11,21,0,0);
const env={SPRY_AI_KEY:'fixture-long-token',SPRY_AI_MODEL:'fixture',SPRY_REVIEW_MODEL:'fixture-review'};
const doc=structureFixtureV3(answersFixture),pass={version:1,verdict:'pass',findings:[]};
const purposes=[],realNow=Date.now,realFetch=globalThis.fetch,realWarn=console.warn;
let clock=T0;Date.now=()=>clock;console.warn=()=>{};

// One draft job in an in-memory database: lease, attempts, saved steps, the daily-cap record and the pause bounds.
function harness({capRefusals=0,checkpoint='ok',save='ok',pause='db',analysisKey=null}={}){
 const db={attempts:0,lease:null,steps:{},savedAttempt:null,capBlocked:null,writerPauses:0,writerMs:0,held:false,capWaits:0,pauses:[],finishes:[],usage:[],reservations:0,capLeft:capRefusals};
 const call=async(path,method,b)=>{
  // analysisKey: the owner switched the optional research analysis on (a dashboard route with its own sealed key).
  if(path.startsWith('/rest/v1/spry_ai_model_roles?'))return analysisKey&&path.includes('research_analysis')?[{role:'research_analysis',provider:'openai',model:'fixture-analysis',enabled:true,input_rate:1,output_rate:1,version:1}]:[];
  if(analysisKey&&path.startsWith('/rest/v1/spry_ai_provider_keys?'))return [analysisKey];
  if(path.endsWith('/spry_scan_jobs'))return null;
  if(path.endsWith('/spry_claim_job')){db.attempts++;db.lease=crypto.randomUUID();return [{id:'11111111-1111-4111-8111-111111111111',reserved_microusd:0,lease_id:db.lease,kind:'assessment_draft',dedupe_key:'draft-v2:workspace',attempts:db.attempts}];}
  const leased=b&&b.p_lease===db.lease&&db.lease!==null;
  if(path.endsWith('/spry_begin_assessment_job'))return leased?{answers:answersFixture}:null;
  if(path.endsWith('/spry_writer_checkpoint')){if(checkpoint==='throw')throw new Error('Provider request failed (503).');if(checkpoint==='null'||!leased)return null;return JSON.parse(JSON.stringify(db.steps));}
  if(path.endsWith('/spry_save_writer_step')){if(save==='throw')throw new Error('network');if(save==='refuse'||!leased||!/^[0-9a-f]{64}$/.test(b.p_sha))return false;db.steps[b.p_key]={sha:b.p_sha,doc:JSON.parse(JSON.stringify(b.p_doc))};db.savedAttempt=db.attempts;return true;}
  if(path.endsWith('/spry_pause_assessment_job')){
   db.pauses.push(b.p_reason);if(pause==='throw')throw new Error('network');if(pause==='refused')return 'refused';if(!leased)return 'lease_lost';
   // The database holds the job (blueprint-writer-progress.sql) at the 20-pause loop guard, or when the run saved no new step; minutes of run time never hold it.
   if(b.p_reason==='WRITER_RESUME'&&db.savedAttempt===db.attempts&&db.writerPauses>=20){db.held=true;db.lease=null;return 'held';}
   const ok=b.p_reason==='WRITER_RESUME'?db.savedAttempt===db.attempts:b.p_reason==='AI_DAILY_CAP_WAIT'?db.capWaits<30&&db.capBlocked===db.attempts:false;
   if(!ok)return 'refused';if(b.p_reason==='WRITER_RESUME')db.writerPauses++;else db.capWaits++;db.lease=null;return 'queued';}
  if(path.endsWith('/spry_save_assessment_research'))return '55555555-5555-4555-8555-555555555555';
  if(path.endsWith('/spry_reserve_assessment_provider')){if(!leased)return null;if(db.capLeft>0){db.capLeft--;db.capBlocked=db.attempts;return null;}db.reservations++;purposes.push(b.p_purpose);return crypto.randomUUID();}
  if(path.endsWith('/spry_record_assessment_usage')){db.usage.push(b.p_state);return true;}
  if(path.endsWith('/spry_record_bound_publication_review'))return b.p_id;
  if(path.endsWith('/spry_finish_and_publish_assessment')){if(!leased)return 'lease_lost';db.finishes.push({p_outcome:'done',p_review:b.p_review});db.lease=null;return 'done';}
  if(path.endsWith('/spry_finish_assessment_job')){if(!leased)return 'lease_lost';if(b.p_outcome==='retry'&&b.p_code!=='MODEL_TRANSIENT')throw Object.assign(new Error('invalid automatic retry'),{status:400});db.finishes.push(b);db.lease=null;return b.p_outcome==='retry'?'queued':b.p_outcome;}
  throw Error(path);
 };
 return {db,call};
}
// The provider: counts each writer step by its prompt and moves the clock by how long that step takes.
function provider({took={},review=()=>pass,cut=null,desk=null,editorNotes=null,editorCut=null,sent=null}={}){
 const calls={shared:0,part:0,growth:0,finish:0,desk:0,review:0,repair:0};
 globalThis.fetch=async(u,o)=>{
  const messages=JSON.parse(o.body).messages,system=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
  // Which call this is comes from the purpose the database reserved it for (a finishing call is a 'generation_part').
  const purpose=purposes.shift(),kind={generation:'shared',repair:'repair',draft_review:'review',repair_review:'review'}[purpose]??(isDeskRead(system)?'desk':/FINISHING PART/.test(system)?'finish':/GROWTH PART/.test(system)?'growth':'part');
  if(sent)sent.push({purpose,text:messages.map(m=>m.content).join('\n')});
  if(purpose==='research_analysis')return Response.json({usage:{prompt_tokens:100,completion_tokens:50},choices:[{finish_reason:'stop',message:{content:'Also weigh Fitbooker at USD 29 (E3).'}}]});
  calls[kind]++;
  if(editorNotes&&isEditorCall(system)&&!/filed checker_findings/.test(system))editorNotes.push(JSON.parse(messages.find(m=>m.role==='user').content).desk_notes.length);
  if(cut===kind){const e=new Error('The operation was aborted.');e.name='AbortError';throw e;}
  // editorCut: the desk editor's reply reaches its output cap after that many seconds (finish_reason 'length').
  if(editorCut!=null&&isEditorCall(system)&&!/filed checker_findings/.test(system)){calls.editor=(calls.editor||0)+1;clock+=editorCut*S;return Response.json({usage:{prompt_tokens:100,completion_tokens:50},choices:[{finish_reason:'length',message:{content:'{"version":1,"edits":['}}]});}
  clock+=(typeof took[kind]==='function'?took[kind](calls[kind]):took[kind]??10)*S;
  // A review repair is the editor's: it changes one sentence of the flagged section, a different one each round.
  const content=desk&&kind==='desk'?desk():kind==='review'?JSON.stringify(review(calls.review)):kind==='repair'?asEdits(doc,{sections:{'Executive summary':doc.sections['Executive summary'].map(r=>({...r,strategy:r.strategy+' Round '+calls.repair+' is done.'}))}}):writerReply(doc,messages)??JSON.stringify(pass);
  return Response.json({usage:{prompt_tokens:100,completion_tokens:50},choices:[{finish_reason:'stop',message:{content}}]});
 };
 return calls;
}
const run=async(call)=>{const started=clock;const r=await tick(env,call,undefined,started);clock=started+SCHEDULER_ABORT_MS+60*S;return r;};

try{
 // The migration ships by the normal deploy path: listed, smoke-tested in CI and probed (richer limits still reads applied).
 assert.ok(additiveMigrations.some(([f,x])=>f==='blueprint_writer_resume'&&x==='blueprint-writer-resume.sql'),'writer resume migration is listed');
 assert.ok(smokeFixtures.includes('blueprint-writer-resume-smoke.sql')&&schemaProbeSQL.includes(' as blueprint_writer_resume,'));
 assert.ok(schemaProbeSQL.includes("pg_get_functiondef(to_regprocedure('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)')),'') ~ 'j\\.attempts<3[^\\n]* and j\\.ai_calls< ?(30|1000000)'")&&new RegExp('j\\.attempts<3[^\\n]* and j\\.ai_calls< ?(30|1000000)').test('if j.attempts<3+j.writer_pauses+j.cap_waits+j.free_tries+(case when is_free then 1 else 0 end) and j.ai_calls<30 then')&&new RegExp('j\\.attempts<3[^\\n]* and j\\.ai_calls< ?(30|1000000)').test('if j.attempts<3+j.writer_pauses+j.cap_waits+j.free_tries+(case when is_free then 1 else 0 end) and j.ai_calls< 1000000 then'),'richer-limits probe must accept the widened ceiling or the deploy re-applies it over this migration');
 // 0. The scheduler's abort and the run window are one number; a paused job ('queued') is no failed run.
 assert.equal(SCHEDULER_ABORT_MS,BUSINESS_LANE_TIMEOUT_MS,'server/writer-steps.mjs must match scheduler/worker.mjs');
 assert.ok(RUN_WINDOW_MS<SCHEDULER_ABORT_MS&&WRITER_START_MS<RUN_WINDOW_MS);
 const lane=await execute({SPRY_AUTOMATION_ORIGIN:'https://wekeepyouspry.com',SPRY_AUTOMATION_TOKEN:'x'.repeat(32)},async()=>Response.json({processed:true,state:'queued',paused:'WRITER_RESUME'}),'business');
 assert.equal(lane.state,'queued');
 // A call never outlives the run: its timeout is capped at the run's end.
 assert.equal(modelTimeout({provider:'anthropic',role:'blueprint_generation'},{lease_until:new Date(T0+900*S).toISOString(),window_until:new Date(T0+400*S).toISOString()},T0),400*S);
 assert.equal(modelTimeout({provider:'openai',role:'independent_review'},null,T0),300*S);

 // 1. A long write cut at the run window resumes from its saved steps: four runs (the desk readers start in their own), and the shared call, the part and the
 //    growth (v7 PD21) and finishing calls are each paid once (8 provider calls, as an uncut write), never a second shared call.
 {const {db,call}=harness(),calls=provider({took:{shared:500,part:500,finish:100}});
  const states=[];for(let i=0;i<4;i++)states.push((await run(call)).state);
  assert.deepEqual(states,['queued','queued','queued','done']);
  assert.deepEqual(db.pauses,Array(3).fill('WRITER_RESUME'));
  assert.deepEqual(calls,{shared:1,part:1,growth:1,finish:1,desk:3,review:1,repair:0},'each writer step paid once across the resumed runs');
  assert.equal(db.reservations,8);assert.equal(db.writerPauses,3);assert.equal(db.attempts,4);
  assert.ok(db.finishes.every(f=>f.p_outcome==='done'),'no attempt failed or retried');
  assert.ok(['plan_date','research','shared','growth','finish','draft:0'].every(k=>k in db.steps)&&Object.keys(db.steps).some(k=>k.startsWith('part:')));}

 // 1b. 70 desk notes (paid TEST 19 Dec 2026) go to the editor in batches; each editor call is writer-sized, so one fits a run:
 //     the draft and the notes still open are saved after each batch and the next run carries on, never batch 1 again.
 {const {db,call}=harness(),editorNotes=[],calls=provider({took:{part:n=>n>1?500:10},editorNotes,desk:()=>JSON.stringify({version:1,faults:Array.from({length:24},(_,i)=>({where:['Executive summary#1'],fault:'fault '+i,fix:'fix it'}))})});
  const states=[];for(let i=0;i<9&&states.at(-1)!=='done';i++)states.push((await run(call)).state);
  assert.equal(states.at(-1),'done',states.join(','));assert.equal(calls.desk,3,'the three reads are paid once');
  assert.deepEqual(editorNotes,[15,15,15,15,12],'each batch answered once, across runs: '+editorNotes);}
 // 2. A saved step is bound to its exact input: a different input hash is never reused (the shared call is paid again).
 {const {db,call}=harness(),calls=provider({took:{shared:500,part:500,finish:100}});
  await run(call);db.steps.shared.sha='0'.repeat(64);await run(call);
  assert.equal(calls.shared,2,'a step saved for another input is not reused');}

 // 3. A call the end of the run cuts is no provider failure: it pauses (WRITER_RESUME), its spend stays 'uncertain'.
 {const {db,call}=harness(),started=clock;provider({cut:'shared'});
  globalThis.fetch=(f=>async(u,o)=>{clock=started+RUN_WINDOW_MS-500;return f(u,o);})(globalThis.fetch);
  const r=await tick(env,call,undefined,started);
  assert.equal(r.state,'queued');assert.deepEqual(db.pauses,['WRITER_RESUME']);assert.deepEqual(db.usage,['uncertain']);
  assert.equal(db.finishes.length,0,'no retry spent');}

 // 4. The rolling daily AI budget refuses a call: the job waits (AI_DAILY_CAP_WAIT), then completes on a later run.
 {const {db,call}=harness({capRefusals:1}),calls=provider();
  const a=await run(call),b=await run(call);
  assert.equal(a.state,'queued');assert.equal(a.paused,'AI_DAILY_CAP_WAIT');assert.equal(b.state,'done');
  assert.deepEqual(db.pauses,['AI_DAILY_CAP_WAIT']);assert.equal(db.capWaits,1);
  assert.ok(db.finishes.every(f=>f.p_outcome==='done'),'a cap refusal never fails the job');
  assert.equal(calls.shared,1);}

 // 5. Bounds: a pause the database refuses (no record of the cap refusal, no saved progress, or past 6 writer pauses / 30
 //    cap waits) is an ordinary attempt: the cap refusal fails as before, the writer stop spends a retry.
 {const {db,call}=harness({capRefusals:1,pause:'refused'});provider();
  const r=await run(call);assert.equal(r.state,'failed');assert.equal(db.finishes.at(-1).p_code,'BUDGET_OR_LEASE_BLOCKED');}
 // 5b. At the 20-pause loop guard the job is HELD: no finish, so never failed and nothing reaches the client; the run
 //     reports it held, and the owner's alert says so. Minutes never hold a job that is still saving steps (progress, not time).
 for(const at of [{writerPauses:20}]){const {db,call}=harness();provider({took:{shared:500}});Object.assign(db,at);
  const r=await run(call);assert.equal(r.state,'held');assert.equal(r.held,'WRITER_CEILING');assert.equal(db.finishes.length,0,'a held job is never finished as failed or retried');assert.equal(db.held,true);}
 {const {db,call}=harness();provider({took:{shared:500}});db.writerMs=3600000-60000;
  const r=await run(call);assert.equal(r.state,'queued');assert.equal(r.paused,'WRITER_RESUME');assert.equal(db.held,false);}
 for(const ms of [3600000,3*3600000]){const {db,call}=harness();provider({took:{shared:500}});db.writerMs=ms;
  const r=await run(call);assert.equal(r.state,'queued','a run that saved a step resumes at '+ms+' ms of writing');assert.equal(r.paused,'WRITER_RESUME');assert.equal(db.held,false);}
 {const mail=urgentEmail({event:'held',error_code:'WRITER_CEILING',order_id:'abcdef12-0000'});
  assert.match(mail.subject,/held/);assert.doesNotMatch(mail.subject,/failed/);assert.match(plainReason({event:'held',error_code:'WRITER_CEILING'}),/not failed/);assert.doesNotMatch(plainReason({event:'held',error_code:'WRITER_CEILING'}),/60 minutes/);}
 {const mail=urgentEmail({event:'held',error_code:'AI_CALLS_CAP',order_id:'abcdef12-0000'});
  assert.match(mail.subject,/held/);assert.doesNotMatch(mail.subject,/failed/);
  assert.match(plainReason({event:'held',error_code:'AI_CALLS_CAP'}),/30 AI calls/);assert.doesNotMatch(plainReason({event:'held',error_code:'AI_CALLS_CAP'}),/60 minutes/);}
 {const {db,call}=harness();provider({took:{shared:500}});db.savedAttempt=-1;const save=call;
  const r=await tick(env,async(p,m,b)=>p.endsWith('/spry_save_writer_step')?false:save(p,m,b),undefined,clock);
  assert.equal(db.finishes.at(-1)?.p_outcome,'retry','no step saved: the pause is refused');}

 // 5c. An editor answer cut off at its cap ends the desk stage, saved (paid TEST 20 Dec 2026: the unsaved stage left the
 //     pause refused and the run spent one of the order's tries); the next run goes on to the check, never the editor again.
 {const {db,call}=harness(),calls=provider({took:{desk:300},editorCut:600,desk:()=>JSON.stringify({version:1,faults:[{where:['Executive summary#1'],fault:'vague',fix:'name the owner'}]})});
  const a1=await run(call);assert.equal(a1.state,'queued',JSON.stringify({a1,calls}));assert.equal(a1.paused,'WRITER_RESUME','the desk notes are saved, the editor waits');
  const a2=await run(call);assert.equal(a2.state,'queued',JSON.stringify({a2,calls,p:db.pauses,att:db.attempts}));assert.equal(a2.paused,'WRITER_RESUME','after the cut editor the check does not fit: the pause is accepted');
  assert.equal(calls.editor,1);assert.equal(db.steps['draft:0'].doc.edited,true,'the desk stage is saved as done');
  const a3=await run(call);assert.equal(a3.state,'done',JSON.stringify({a3,calls,pauses:db.pauses,fin:db.finishes.map(f=>f.p_code)}));assert.equal(calls.editor,1,'the editor is never paid for again');
  assert.ok(JSON.parse(db.finishes.at(-1).p_review).warnings?.includes('EDITOR_NOT_APPLIED'),'the review record names it');}

 // 6. Outage: an unreadable checkpoint ends the attempt before any paid call (retryable), never a silent full re-write.
 for(const checkpoint of ['throw','null']){const {db,call}=harness({checkpoint}),calls=provider();
  const r=await run(call);assert.equal(r.state,'queued');assert.equal(db.finishes.at(-1).p_code,'MODEL_TRANSIENT','the database takes an automatic retry only as MODEL_TRANSIENT');assert.equal(db.reservations,0);assert.equal(calls.shared,0);}
 // A refused or lost save never throws away paid work in hand: the write goes on and completes in the same run.
 for(const save of ['refuse','throw']){const {db,call}=harness({save}),calls=provider();
  const r=await run(call);assert.equal(r.state,'done');assert.equal(calls.shared,1);assert.deepEqual(db.steps,{});}
 // A pause request lost on the network falls through to the normal finish (never left running, never 'done').
 {const {db,call}=harness({capRefusals:1,pause:'throw'});provider();
  const r=await run(call);assert.equal(r.state,'failed');assert.equal(db.finishes.at(-1).p_code,'BUDGET_OR_LEASE_BLOCKED');}

 // 7. A review repair that does not fit in the run pauses the job; refused, the flagged draft reaches the founder as before.
 const failing=n=>n<=2?{version:1,verdict:'fail',findings:[{section:'Executive summary',issue:'Name who owns the intake step'}]}:pass;
 {const {db,call}=harness(),calls=provider({took:{shared:10,part:10,finish:10,review:n=>n===1?560:10},review:failing});
  const r=await run(call);assert.equal(r.state,'queued');assert.deepEqual(db.pauses,['WRITER_RESUME']);
  assert.deepEqual(calls,{shared:1,part:1,growth:1,finish:1,desk:3,review:1,repair:0},'paused at the repair, with no repair started');
  // The next run starts from the admitted draft (draft:0): no writer call again, a new review (its receipt binds this
  // attempt), the repair, its review, done.
  const next=await run(call);assert.equal(next.state,'done');assert.deepEqual(calls,{shared:1,part:1,growth:1,finish:1,desk:3,review:3,repair:1});
  assert.ok('draft:1' in db.steps,'the repaired draft is saved');}
 {const {db,call}=harness({pause:'refused'});provider({took:{shared:10,part:10,finish:10,review:n=>n===1?560:10},review:failing});
  const r=await run(call);assert.equal(r.state,'failed');const f=db.finishes.at(-1);
  assert.equal(f.p_code,'REVIEW_UNRESOLVED');assert.ok(f.p_report.length>=100,'flagged draft kept for the founder');assert.equal(JSON.parse(f.p_review).repair_error,'WRITER_RESUME');}
 // A repaired draft is saved (draft:1) before its review: a run that ends there resumes at the repaired draft, never
 // repeats the repair, and the published review counts the one repair.
 {const {db,call}=harness(),calls=provider({took:{shared:10,part:10,finish:10,review:10,repair:560},review:n=>n===1?failing(1):pass});
  const a=await run(call);assert.equal(a.state,'queued');assert.ok('draft:1' in db.steps);assert.deepEqual(calls,{shared:1,part:1,growth:1,finish:1,desk:3,review:1,repair:1});
  const b=await run(call);assert.equal(b.state,'done');assert.deepEqual(calls,{shared:1,part:1,growth:1,finish:1,desk:3,review:2,repair:1});
  assert.equal(JSON.parse(db.finishes.at(-1).p_review).repairs,1,'resumed at the repaired draft');}
 {const {db,call}=harness();
  const r=await executeAssessmentJob(env,call,(await call('/rest/v1/rpc/spry_claim_job'))[0],async()=>{throw new AssessmentJobError('REVIEW_UNRESOLVED','x',{report:'r'.repeat(120),review:'{}',pause:'toString'});});
  assert.equal(r.state,'failed');assert.deepEqual(db.pauses,[],'only our own pause codes ask the database');}

 // 9. Saved research is snapshotted again for the new attempt with no search, scrape or settings read (nothing paid twice).
 {const rows=[{product:'Fixture',source_url:'https://example.com/pricing',checked_at:'2026-12-11',evidence_hash:'a'.repeat(64),evidence:'Fixture pricing page text.'}],seen=[];globalThis.fetch=async()=>{throw Error('no provider call expected');};
  const r=await durableAssessmentResearch({SPRY_COMMERCIAL_ENABLED:'true',SPRY_BRAVE_KEY:'k',SPRY_FIRECRAWL_KEY:'k'},async(path,m,b)=>{seen.push(path);if(path.endsWith('/spry_save_assessment_research')){assert.deepEqual(b.p_records,rows);return '55555555-5555-4555-8555-555555555555';}throw Error(path);},{answers:answersFixture},{id:'j',lease_id:'l'},T0,{rows,candidates:[{name:'c'}],live_tool_notes:['n']});
  assert.deepEqual(seen,['/rest/v1/rpc/spry_save_assessment_research']);assert.deepEqual(r.candidates,[{name:'c'}]);assert.deepEqual(r.live_tool_notes,['n']);assert.deepEqual(r.rows,rows);}
 // 10. The analysis pass's own ideas reach the writer labelled, with no evidence ID and no amount it could use.
 {env.SPRY_PROVIDER_KEY_ENCRYPTION_SECRET='a'.repeat(64);const sealed=await encryptProviderKey(env,'fixture-analysis-key-000000'),sent=[];
  const {db,call}=harness({analysisKey:{...sealed,account_id:null}});provider({sent});
  assert.equal((await run(call)).state,'done');delete env.SPRY_PROVIDER_KEY_ENCRYPTION_SECRET;
  assert.equal(sent[0].purpose,'research_analysis');
  const writer=sent.slice(1).map(x=>x.text).join('\n');
  assert.match(writer,/Also weigh Fitbooker at a price to verify/,'the idea reaches the writer');
  assert.doesNotMatch(writer,/Fitbooker at USD 29|\(E3\)/,'no price or evidence ID from the analysis pass');
  assert.match(db.steps.analysis.doc,/^Unverified, not a source:/);}
 // 8. A failed part stops new parts but waits for the ones in flight, so a paid part finishes (and is saved).
 {let landed=false;
  await assert.rejects(pool([0,1,2],3,async i=>{if(i===0)throw writerStop();if(i===1){await new Promise(r=>setTimeout(r,20));landed=true;}return i;}),/fit/);
  assert.equal(landed,true,'a part in flight was dropped');}
 console.log('Writer resume PASS: a cut write resumes with each step paid once (8 calls over 4 runs), steps bound to their input, a run-cut call pauses, a daily-cap refusal waits then completes, refused pauses are ordinary attempts, failed checkpoint reads stop before any paid call, a repair that does not fit pauses, parts in flight are kept.');
}finally{Date.now=realNow;globalThis.fetch=realFetch;console.warn=realWarn;}
function writerStop(){return new AssessmentJobError('WRITER_RESUME','Writer step does not fit in this run.',{retryable:true});}
