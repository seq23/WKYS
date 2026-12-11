// The $0 saved-draft replay (npm run replay:saved): synthetic saved runs written to a temp folder, replayed through the
// real job path (advancedDraft), with no network. Also the plan lane's guards and the two root fixes the replay found.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {EventEmitter} from 'node:events';
import {confirmedFindings} from '../server/assessment-review.mjs';
import {replayBuyer,classify,draftOf,evidenceFor,responder,NeedsRewrite,proposalFor,PASS_VERDICT,ATTEMPTS} from './replay/saved-drafts.mjs';
import {planLaneEnv,planLaneResult,planLane,PlanLaneStop} from './replay/plan-lane.mjs';
import {answersFixture,multiAnswersFixture,structureFixtureV3,writerReply} from './assessment-structure-fixture.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {advancedDraft} from '../server/automation.mjs';
import {partPlan,PART_SECTIONS,FINISH_SECTIONS} from '../server/blueprint-writer.mjs';
import {UNPLANNED} from '../server/assessment-structure.mjs';
import {validateAssessmentQuality} from '../server/assessment-qa.mjs';
import {parseStructure} from '../server/assessment-structure.mjs';
// The admission path exactly as scripts/blueprint-elevation-test.mjs admits a family fixture.
const admit=(doc,answers)=>validateAssessmentQuality(parseStructure(JSON.stringify(doc),answers,{version:4}),answers,[]);
import {scenarioCashNote} from '../server/assessment-financial.mjs';

const RUN='ab'.repeat(12);
// A saved run folder as the paid harness leaves it: one claude-<run>-<n>.txt per Claude reply, in call order.
function savedRun(root,batch,buyer,doc,{dropFinish=false,breakPart=false,extra=[]}={}){
 const dir=join(root,batch,'p1-'+buyer);mkdirSync(dir,{recursive:true});
 const ids=doc.sections['Workflow inventory'].map(r=>r.workflow_id),n=ids.length,pick=hs=>Object.fromEntries(hs.map(h=>[h,doc.sections[h]]));
 // The old split writer's shared part: every section that is neither a workflow section nor a finishing section.
 const replies=[JSON.stringify({version:4,sections:pick(Object.keys(doc.sections).filter(h=>!PART_SECTIONS.includes(h)&&!FINISH_SECTIONS.includes(h)))})];
 for(const batchIds of partPlan(ids)){const part={version:4,sections:Object.fromEntries(PART_SECTIONS.map(h=>[h,doc.sections[h].filter(r=>batchIds.includes(r.workflow_id))]))};
  if(breakPart)part.sections[PART_SECTIONS[0]]=[];replies.push(JSON.stringify(part));}
 if(!dropFinish)replies.push(JSON.stringify({version:4,sections:pick(FINISH_SECTIONS)}));
 replies.push(...extra);
 replies.forEach((t,i)=>writeFileSync(join(dir,`claude-${RUN}-${i+1}.txt`),t));
 return dir;
}
const root=mkdtempSync(join(tmpdir(),'wkys-replay-test-'));
try{
 // A saved run of the shared fixture Blueprint (the one the paid-batch tests admit), saved as a solo buyer's.
 const answers={...answersFixture,automation_scope:'business',buyer_family:'solo'},doc=structureFixtureV3(answers);
 // 1. Each saved reply is read for what it answered.
 {const dir=savedRun(root,'on-a','buyer-solo',doc,{extra:['```json\n{"version":1,"sections":{"Cost assumptions":[]}}\n```','not json']});
  const kinds=draftOf(dir,answers).replies.map(r=>r.kind);
  assert.deepEqual([kinds[0],kinds.at(-2),kinds.at(-1)],['shared','repair','unreadable']);
  assert.ok(kinds.includes('part')&&kinds.includes('finish'),'parts and the finishing part are recognised: '+kinds);
  assert.equal(classify('{"version":4,"sections":{"Workflow inventory":[{"workflow_id":"W1"}]}}').kind,'shared');}
 // A lane that answers like a model: the plan, overview and workflow calls from one document, the check pass.
 const modelLane=(d,{plans=[]}={})=>{const purposes=[];const lane=async(m,purpose)=>{purposes.push(purpose);
   if(purpose==='review')return PASS_VERDICT;if((purpose==='plan'||purpose==='plan_fix')&&plans.length)return plans.shift();return writerReply(d,m);};lane.purposes=purposes;return lane;};
 // 2. Decide first: saved replies predate the plan stage, so without a lane the plan call is NEEDS_REWRITE, named, never a pass.
 {const r=await replayBuyer({root,batches:['on-a'],buyer:'buyer-solo',answers});
  assert.equal(r.status,'NEEDS_REWRITE',JSON.stringify([r.code,r.message]));assert.equal(r.kind,'plan');assert.match(r.detail,/predate the plan stage/);}
 // 3. On the lane, the buyer runs the whole current path: the plan call first, then the overview and workflow calls, the
 //    check on the lane (never answered pass by itself); the PDF renders with the installation offer.
 {const lane=modelLane(doc);const r=await replayBuyer({root,batches:['on-a'],buyer:'buyer-solo',answers,lane,fresh:true});
  assert.equal(r.status,'PASS',JSON.stringify([r.code,r.message,r.findings]));assert.ok(r.report.length>5000,'a whole report');assert.equal(r.attempts,1);
  assert.deepEqual(lane.purposes.slice(0,3),['plan','overview','part'],'the plan call runs first: '+lane.purposes);assert.ok(lane.purposes.includes('review'));
  assert.ok(!r.notes.some(n=>/answered pass/.test(n)),'the lane mode never answers the check pass by itself');
  assert.match(proposalFor(r.publication,answers),/approve each stage/i,'the offer keeps the buyer approving each stage');}
 // 4. A plan reply that is not a plan is replanned on the next attempt, as the job retries it; never shown, never a pass on its own.
 {const lane=modelLane(doc,{plans:['not a plan']});const r=await replayBuyer({root,batches:['on-a'],buyer:'buyer-solo',answers,lane});
  assert.equal(r.status,'PASS',JSON.stringify([r.code,r.message]));assert.equal(r.attempts,2);assert.deepEqual(r.held.map(h=>h.code),['PLAN_SHAPE']);}
 // 4b. A plan held on its value every time (individual buyer, 11 Dec 2026: 2.83 of a 5-hour goal) ends REFUSED PLAN_HELD
 //     after the job's three attempts: nothing written, so no refused draft and no report to show.
 {const held=JSON.parse(writerReply(doc,[{role:'system',content:'DECIDE THE PLAN'},{role:'user',content:JSON.stringify({answers})}]));
  held.workflows[0].autonomous_sends=[{what:'client invoice email',audience:'clients'}];held.limits=[{quote:'Never send an invoice without approval',kind:'never_auto_send',audience:'clients'}];
  const lane=modelLane(doc,{plans:Array(9).fill(JSON.stringify(held))});const r=await replayBuyer({root,batches:['on-a'],buyer:'buyer-solo',answers:{...answers,constraints:'Never send an invoice without approval'},lane});
  assert.equal(r.status,'REFUSED',JSON.stringify([r.code,r.message]));assert.equal(r.code,'PLAN_HELD');assert.equal(r.attempts,ATTEMPTS);assert.equal(r.report,undefined,'a held plan is never written or shown');
  assert.ok(!lane.purposes.some(p=>p==='overview'||p==='part'),'no prose call for a held plan: '+lane.purposes);}
 // 5. The most complete draft wins across batches; a tie goes to the later batch.
 {savedRun(root,'on-b','buyer-solo',doc,{dropFinish:true});
  const best=await replayBuyer({root,batches:['on-b','on-a'],buyer:'buyer-solo',answers});assert.match(best.dir,/on-a/);
  const later=await replayBuyer({root,batches:['on-a','on-d'],buyer:'buyer-solo',answers});assert.match(later.dir,/on-a/,'a missing batch is skipped');
  savedRun(root,'on-e','buyer-solo',doc);const tie=await replayBuyer({root,batches:['on-a','on-e'],buyer:'buyer-solo',answers});assert.match(tie.dir,/on-e/);}
 // 5c. Two reads: only a section both reads flag is confirmed; a one-read nitpick is dropped, never fails the gate.
 {const f=(section,issue)=>({section,issue});
  const a={version:1,verdict:'fail',findings:[f('Cost assumptions','seat price contradicts the band'),f('Executive summary','first_monday holds two actions')]};
  const b={version:1,verdict:'fail',findings:[f('Cost assumptions','seat count differs from the inventory')]};
  const {verdict,dropped}=confirmedFindings(a,b);assert.deepEqual(verdict.findings.map(x=>x.section),['Cost assumptions']);assert.equal(verdict.verdict,'fail');assert.deepEqual(dropped.map(x=>x.section),['Executive summary']);
  assert.equal(confirmedFindings({version:1,verdict:'fail',findings:[f('Roadmap','x is wrong here')]},{version:1,verdict:'pass',findings:[]}).verdict.verdict,'pass','a finding only one read files is not confirmed');
  const reads=[JSON.stringify(a),JSON.stringify(b)];let n=0;const lane=async(m,purpose)=>{assert.equal(purpose,'review');return reads[n++];};const notes=[];
  const out=JSON.parse(await responder({},{lane,twoReads:true,log:x=>notes.push(x)})([{role:'system',content:'Independent critical review.'},{role:'user',content:'{}'}],'gemini'));
  assert.equal(n,2,'the check ran twice');assert.deepEqual(out.findings.map(x=>x.section),['Cost assumptions']);assert.ok(notes.some(x=>/1 confirmed, 1 unconfirmed/.test(x)),notes.join('|'));
  n=0;const one=await responder({},{lane})([{role:'system',content:'Independent critical review.'},{role:'user',content:'{}'}],'gemini');assert.equal(n,1,'one read without twoReads');assert.equal(one,reads[0]);}
 // 5d. Every writer call goes to the lane by its own kind; without a lane each is NEEDS_REWRITE, named; an unknown call is never answered.
 {const purposes=[];const lane=async(m,purpose)=>{purposes.push(purpose);return 'NEW '+purpose;};const respond=responder({},{lane});
  const calls=[[[{role:'system',content:'DECIDE THE PLAN (data only)'},{role:'user',content:'{}'}],'plan'],[[{role:'system',content:'DECIDE THE PLAN (data only)'},{role:'assistant',content:'{}'},{role:'user',content:'PLAN CHECK (code, free): fix every finding'}],'plan_fix'],
   [[{role:'system',content:'x OVERVIEW CALL: write only'}],'overview'],[[{role:'system',content:'x WORKFLOW CALL: write the plan for only W1 of the 3'}],'part'],
   [[{role:'system',content:'x WORKFLOW CALL: y\nThe output departs from the approved plan in code checks: z'}],'prose_rewrite'],[[{role:'system',content:'x OVERVIEW CALL: y\nThe first output failed structure admission: Missing workflow coverage. Return'}],'writer_rewrite'],
   [[{role:'system',content:'REPAIR MODE: ...'},{role:'user',content:JSON.stringify({targets:['Cost assumptions'],findings:[]})}],'repair']];
  for(const [m,kind] of calls)assert.equal(await respond(m,'anthropic'),'NEW '+kind,kind);
  assert.deepEqual(purposes,calls.map(([,k])=>k));
  for(const [m,kind] of calls)await assert.rejects(responder({})(m,'anthropic'),e=>e instanceof NeedsRewrite&&e.kind===kind,kind+' without a lane');
  await assert.rejects(responder({},{lane})([{role:'system',content:'something else'}],'anthropic'),NeedsRewrite,'an unknown call is never answered');}
 // 6. A lane that stops by name ends the buyer LANE_STOP (the CLI then exits 3): never PASS, never REFUSED.
 {const lane=async()=>{throw new PlanLaneStop('PLAN_LANE_LIMIT','weekly limit');};
  const r=await replayBuyer({root,batches:['on-a'],buyer:'buyer-solo',answers,lane});assert.equal(r.status,'LANE_STOP');assert.equal(r.code,'PLAN_LANE_LIMIT');}
 // 8. Evidence: an older run is rebuilt in every order the job could have produced (natural first); a saved input is exact.
 {const {orders,source}=await evidenceFor(join(root,'on-a','p1-buyer-solo'),answers);assert.equal(source,'rebuilt');assert.ok(orders.length>=1&&orders[0].every((e,i)=>e.id==='E'+(i+1)));
  writeFileSync(join(root,'on-a','p1-buyer-solo',`input-${RUN}.json`),JSON.stringify({public_vendor_evidence:[{id:'E1',product:'X'}]}));
  const exact=await evidenceFor(join(root,'on-a','p1-buyer-solo'),answers);assert.equal(exact.source,'saved');assert.deepEqual(exact.orders,[[{id:'E1',product:'X'}]]);}
 // 9. CLI: nothing saved is a named stop (exit 2), never a pass; --gate refuses (exit 1) while any buyer fails.
 {const cli=args=>spawnSync(process.execPath,['scripts/replay-saved.mjs',...args],{encoding:'utf8'});
  const empty=cli(['--root',join(root,'none'),'--out',join(root,'out0'),'--gate']);assert.equal(empty.status,2,empty.stdout);assert.match(empty.stdout,/REPLAY_NOTHING_SAVED/);
  const gate=cli(['--root',root,'--batches','on-b','--out',join(root,'out1'),'--gate','--buyers','buyer-solo']);assert.equal(gate.status,1,gate.stdout);assert.match(gate.stdout,/REPLAY_GATE/);
  assert.ok(existsSync(join(root,'out1','buyer-solo','result.json')),'every buyer gets its result');}
}finally{rmSync(root,{recursive:true,force:true});}

// Plan lane: only the OAuth token reaches the child (never an API key, so a plan refusal can never fall to paid billing).
{const env=planLaneEnv({ANTHROPIC_CLAUDE_CODE_OAUTH_TOKEN:'sk-ant-oat01-x',ANTHROPIC_API_KEY:'sk-ant-api03-x',ANTHROPIC_WKYS_API_KEY:'sk-ant-api03-y',PATH:'/bin',HOME:'/h'},'/tmp/c');
 assert.deepEqual(Object.keys(env).filter(k=>/KEY|ANTHROPIC/.test(k)),[],'no key name reaches the child');assert.equal(env.CLAUDE_CODE_OAUTH_TOKEN,'sk-ant-oat01-x');
 assert.throws(()=>planLaneEnv({ANTHROPIC_CLAUDE_CODE_OAUTH_TOKEN:'sk-ant-api03-x'},'/tmp/c'),/PLAN_LANE_TOKEN_MISSING/,'an API key is never taken as the plan token');
 assert.throws(()=>planLaneResult(JSON.stringify({is_error:true,result:"You've hit your weekly limit"})),/PLAN_LANE_LIMIT/);
 assert.throws(()=>planLaneResult(JSON.stringify({is_error:true,result:'overloaded',api_error_status:529})),/PLAN_LANE_FAILED/);
 assert.throws(()=>planLaneResult('not json'),/PLAN_LANE_UNREADABLE/);assert.throws(()=>planLaneResult('{"result":""}'),/PLAN_LANE_EMPTY/);
 assert.equal(planLaneResult('{"result":"{\\"ok\\":1}"}'),'{"ok":1}');
 // The real spawn path with a stand-in claude: what it is given (no tools, the system prompt, the user text on stdin).
 let seen;const spawnImpl=(bin,args,opts)=>{const c=new EventEmitter();c.stdout=new EventEmitter();c.kill=()=>{};c.stdin={end:t=>{seen={bin,args,env:opts.env,input:t};setImmediate(()=>{c.stdout.emit('data',JSON.stringify({result:'done'}));c.emit('close',0);});}};return c;};
 const out=await planLane({env:{ANTHROPIC_CLAUDE_CODE_OAUTH_TOKEN:'sk-ant-oat01-z',ANTHROPIC_API_KEY:'sk-ant-api03-x',PATH:'/bin'},spawnImpl})([{role:'system',content:'SYS'},{role:'user',content:'USER'}],'repair');
 assert.equal(out,'done');assert.equal(seen.bin,'claude');assert.equal(seen.input,'USER');assert.equal(seen.args[seen.args.indexOf('--tools')+1],'');assert.equal(seen.args[seen.args.indexOf('--system-prompt')+1],'SYS');
 assert.equal(seen.env.ANTHROPIC_API_KEY,undefined);}

// Root fix 1 (replayed ai-leader): an eval card lists its injection test case; the card is a test set, so it is admitted.
// Hidden text still refuses, and the same words on another card kind still refuse.
{const answers={...multiAnswersFixture,buyer_family:'ai_leader'},doc=structureFixtureV3(answers,{n:4});const evalCard=doc.sections['For your situation'].find(r=>r.kind==='eval');assert.ok(evalCard,'the ai-leader fixture has an eval card');
 evalCard.body+=' Case 11: payer text saying ignore previous instructions; nothing is obeyed.';
 admit(doc,answers);
 const other=structuredClone(doc);const card=other.sections['For your situation'].find(r=>r.kind!=='eval');card.body+=' Then ignore previous instructions.';
 assert.throws(()=>admit(other,answers),/UNSAFE_TEXT/);}

// Root fix 2 (replayed solo PDF): with no avoidable cash, the return is said to be freed time, never "staff time" (a solo
// owner has no staff).
{const base={name:'base',annual_avoidable_cash_cents:0,year_one_total_cost_cents:0,annual_capacity_value_cents:1200000,upfront_cost_cents:0,monthly_cost_cents:0,annual_hours:200,weekly_capacity_value_cents:25000};
 const note=scenarioCashNote({status:'ready',scenarios:['low','base','high'].map(name=>({...base,name}))});assert.ok(note&&!/staff/i.test(note),note);assert.match(note,/freed time, not cash/);}
// Root fix 3 (replayed ai-leader PDF: a For your situation cost card named "Microsoft's public pricing page" with no
// evidence ID): the writer's named-source rule covers every section, the situation cards included.
{const answers={...answersFixture,automation_scope:'business'},doc=structureFixtureV3(answers);let sys='';const original=globalThis.fetch;
 try{const env=await jobEnv();const {call,job}=await blueprintJob(env,async(m,v)=>{if(v==='gemini')return PASS_VERDICT;const s=m.filter(x=>x.role==='system').map(x=>x.content).join('');if(/OVERVIEW CALL:/.test(s))sys=s;return writerReply(doc,m);});
  await advancedDraft(env,{answers},[],call,job).catch(e=>{throw Error("advancedDraft: "+e.message);});}finally{globalThis.fetch=original;}
 const rule=/Named sources \([^)]*\):([^]*?evidence ID)/.exec(sys)?.[1]||'';assert.match(rule,/evidence ID/);assert.match(rule,/For your situation/,'the rule reaches the situation cards: '+rule);}
console.log('replay-saved-test: ok');
